/**
 * Demo mode end to end against a real Postgres: the seed builds a group with drops, a demo
 * friend "plays" their To listen playlist, and the sync marks the drops listened and empties it.
 * Runs only when TEST_DATABASE_URL is set.
 */
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;

run("demo mode", () => {
  const saved = { ...process.env };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.TOKEN_KEY = randomBytes(32).toString("base64");
    process.env.DEMO_MODE = "1";
    process.env.DEMO_STATE_FILE = join(mkdtempSync(join(tmpdir(), "demo-")), "state.json");
    delete process.env.SPOTIFY_CLIENT_ID;
    delete process.env.SPOTIFY_REDIRECT_URI;
    const { db } = await import("@/lib/db");
    await db.execute(
      "truncate users, groups, spotify_items, recommendations, listening_events, hotlist_picks restart identity cascade" as never,
    );
  });

  afterAll(() => {
    process.env = saved;
  });

  it("seeds a group and runs the listen loop on the simulated Spotify", async () => {
    const { eq } = await import("drizzle-orm");
    const { db, schema } = await import("@/lib/db");
    const { ensureDemoSeed } = await import("@/lib/demo/seed");
    const { playToListen } = await import("@/lib/demo/listen");
    const { fakePlaylistsOf } = await import("@/lib/demo/fakeSpotify");
    const { feedFor } = await import("@/lib/feed");
    const { syncAll } = await import("@/lib/sync");

    await Promise.all([ensureDemoSeed(), ensureDemoSeed()]);
    await ensureDemoSeed(); // a second visit changes nothing
    const users = await db.select().from(schema.users);
    expect(users).toHaveLength(4);
    const [group] = await db.select().from(schema.groups);
    let feed = await feedFor(group.id);
    expect(feed).toHaveLength(4);
    expect(feed.some((d) => d.listened.includes("Robin"))).toBe(true);

    const kit = users.find((u) => u.spotifyUserId === "demo-kit")!;
    const toListen = () => fakePlaylistsOf("demo-kit").find((p) => p.name === "Crate: To listen")!;
    expect(toListen().trackIds.length).toBeGreaterThan(0);

    expect(await playToListen(kit.id)).toBe(toListen().trackIds.length);
    const report = await syncAll(new Date(Date.now() + 5000));
    expect(report.failures).toEqual([]);
    expect(toListen().trackIds).toEqual([]);

    feed = await feedFor(group.id);
    const fromOthers = feed.filter((d) => d.from !== "Kit");
    expect(fromOthers.every((d) => d.listened.includes("Kit"))).toBe(true);
    const [row] = await db.select().from(schema.playlists).where(eq(schema.playlists.userId, kit.id));
    expect(row).toBeDefined();
  });
});
