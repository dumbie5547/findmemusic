/**
 * End-to-end check of the Crate loop against a real Postgres and a fake Spotify:
 * drop an album, a friend plays half of it, the sync marks it listened and keeps
 * their To listen playlist in step. Runs only when TEST_DATABASE_URL is set.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;

run("crate loop", () => {
  let db: typeof import("@/lib/db").db;
  let schema: typeof import("@/lib/db").schema;
  const playlistItems = new Map<string, string[]>();
  let plays: { played_at: string; track: unknown }[] = [];

  const album = {
    id: "ALBUM00000000000000001",
    uri: "spotify:album:ALBUM00000000000000001",
    name: "Lahai",
    release_date: "2023-10-06",
    images: [{ url: "https://i.scdn.co/x" }],
    artists: [{ id: "ARTIST0000000000000001", name: "Sampha" }],
    tracks: {
      next: null,
      items: [1, 2, 3, 4].map((n) => ({ id: `TRACK00000000000000000${n}`, uri: `spotify:track:TRACK00000000000000000${n}`, duration_ms: 600_000, name: `T${n}` })),
    },
  };
  const trackObj = (n: number) => ({
    id: `TRACK00000000000000000${n}`,
    uri: `spotify:track:TRACK00000000000000000${n}`,
    name: `T${n}`,
    duration_ms: 600_000,
    artists: album.artists,
    album: { id: album.id, name: album.name, images: album.images, release_date: album.release_date },
  });

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.TOKEN_KEY = randomBytes(32).toString("base64");
    process.env.SPOTIFY_CLIENT_ID = "cid";
    process.env.SPOTIFY_REDIRECT_URI = "http://127.0.0.1:3000/api/auth/callback";
    vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
      const u = new URL(input);
      const method = init.method ?? "GET";
      const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
      if (u.pathname === `/v1/albums/${album.id}`) return json(album);
      if (u.pathname === "/v1/me/player/recently-played") return json({ items: plays });
      if (u.pathname.startsWith("/v1/me/top/")) return json({ items: [] });
      if (u.pathname === "/v1/me/playlists" && method === "POST") {
        const id = `PL${playlistItems.size}`;
        playlistItems.set(id, []);
        return json({ id });
      }
      const m = /^\/v1\/playlists\/([^/]+)\/items$/.exec(u.pathname);
      if (m) {
        const list = playlistItems.get(m[1])!;
        if (method === "GET") return json({ items: list.map((uri) => ({ item: { uri } })), next: null });
        const body = JSON.parse(String(init.body));
        if (method === "POST") list.push(...body.uris);
        if (method === "DELETE") {
          const gone = new Set(body.items.map((i: { uri: string }) => i.uri));
          playlistItems.set(m[1], list.filter((x) => !gone.has(x)));
        }
        return json({ snapshot_id: "s" }, 201);
      }
      return json({ error: { status: 404, message: `unmocked ${method} ${u.pathname}` } }, 404);
    });
    ({ db, schema } = await import("@/lib/db"));
    await db.execute(
      "truncate users, groups, spotify_items, recommendations, listening_events, hotlist_picks restart identity cascade" as never,
    );
  });

  afterAll(() => vi.unstubAllGlobals());

  it("drops an album, detects a half listen and keeps To listen in sync", async () => {
    const { encrypt } = await import("@/lib/crypto");
    const { joinOrCreate } = await import("@/lib/groups");
    const { createDrop } = await import("@/lib/drops");
    const { syncAll } = await import("@/lib/sync");
    const { feedFor } = await import("@/lib/feed");

    const [sasha, max] = await db
      .insert(schema.users)
      .values([
        { spotifyUserId: "sasha", displayName: "Sasha" },
        { spotifyUserId: "max", displayName: "Max" },
      ])
      .returning();
    for (const u of [sasha, max]) {
      await db.insert(schema.spotifyTokens).values({
        userId: u.id,
        refreshTokenEnc: encrypt("r"),
        accessToken: "a",
        expiresAt: new Date(Date.now() + 3_600_000),
        scopes: "x",
      });
    }
    await joinOrCreate(sasha.id);
    const [group] = await db.select().from(schema.groups);
    await joinOrCreate(max.id, group.inviteCode);
    const cats = await db.select().from(schema.categories);
    expect(cats.map((c) => c.name)).toContain("Glasto Lineup");

    const bad = await createDrop({ userId: sasha.id, groupId: group.id, links: ["https://example.com"], categoryIds: [] });
    expect(bad.ok).toBe(false);

    const res = await createDrop({
      userId: sasha.id,
      groupId: group.id,
      links: [`https://open.spotify.com/album/${album.id}?si=abc`],
      reasonText: "Glasto lineup",
      categoryIds: [cats.find((c) => c.name === "Glasto Lineup")!.id],
    });
    expect(res.ok).toBe(true);

    // First sync: nothing played yet, so all 4 tracks go into Max's To listen playlist.
    await syncAll();
    const maxPl = await db.select().from(schema.playlists).where((await import("drizzle-orm")).eq(schema.playlists.userId, max.id));
    const toListen = maxPl.find((p) => p.kind === "to_listen")!;
    expect(playlistItems.get(toListen.spotifyPlaylistId)).toHaveLength(4);

    // Max plays 2 of 4 tracks: half an album counts, and the playlist empties.
    const later = Date.now() + 60_000;
    plays = [1, 2].map((n) => ({ played_at: new Date(later + n * 1000).toISOString(), track: trackObj(n) }));
    const report = await syncAll(new Date(later + 10_000));
    expect(report.failures).toEqual([]);
    expect(playlistItems.get(toListen.spotifyPlaylistId)).toHaveLength(0);

    const [drop] = await feedFor(group.id);
    expect(drop.size).toBe("full");
    expect(drop.listened).toEqual(["Max"]);
    expect(drop.categories).toEqual(["Glasto Lineup"]);
  });
});
