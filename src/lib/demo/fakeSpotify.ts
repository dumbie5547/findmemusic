/**
 * A small stand-in for the Spotify Web API, used only in demo mode. It answers the same
 * endpoints the app calls, with the demo catalogue, and keeps each demo friend's playlists
 * and plays in a JSON file so they survive restarts of the dev server.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEMO_ALBUMS, DEMO_FRIENDS, DEMO_TRACKS, demoAlbum, type DemoAlbum, type DemoTrack } from "./catalogue";

interface State {
  playlists: Record<string, { owner: string; name: string; uris: string[] }>;
  plays: Record<string, { trackId: string; playedAt: string }[]>;
}

const g = globalThis as unknown as { __fakeSpotify?: State };

function statePath() {
  return process.env.DEMO_STATE_FILE ?? join(process.cwd(), ".demo-spotify.json");
}

function state(): State {
  if (!g.__fakeSpotify) {
    const path = statePath();
    g.__fakeSpotify = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : { playlists: {}, plays: {} };
  }
  return g.__fakeSpotify!;
}

function save() {
  writeFileSync(statePath(), JSON.stringify(state(), null, 1));
}

/** Forget everything the simulated Spotify holds (used by tests and the demo reset). */
export function resetFakeSpotify() {
  g.__fakeSpotify = { playlists: {}, plays: {} };
  save();
}

const artistsOf = (a: DemoAlbum) => [{ id: a.artistId, name: a.artistName }];

function albumSummary(a: DemoAlbum) {
  return { id: a.id, uri: `spotify:album:${a.id}`, name: a.name, release_date: a.releaseDate, images: [{ url: a.imageUrl }], artists: artistsOf(a) };
}

function trackJson(t: DemoTrack) {
  const a = demoAlbum(t.albumId)!;
  return { id: t.id, uri: `spotify:track:${t.id}`, name: t.name, duration_ms: t.durationMs, artists: artistsOf(a), album: albumSummary(a) };
}

function albumJson(a: DemoAlbum) {
  const items = a.trackIds.map((id) => DEMO_TRACKS.get(id)!).map((t) => ({ id: t.id, uri: `spotify:track:${t.id}`, name: t.name, duration_ms: t.durationMs }));
  return { ...albumSummary(a), tracks: { items, next: null } };
}

/** Pretend this friend just played these tracks, one after another (a millisecond apart, from now). */
export function fakePlay(friendId: string, trackIds: string[], now = Date.now()) {
  const plays = (state().plays[friendId] ??= []);
  trackIds.forEach((trackId, i) => {
    plays.push({ trackId, playedAt: new Date(now + i).toISOString() });
  });
  save();
}

export function fakePlaylistsOf(friendId: string) {
  return Object.entries(state().playlists)
    .filter(([, p]) => p.owner === friendId)
    .map(([id, p]) => ({ id, name: p.name, trackIds: p.uris.map((u) => u.split(":")[2]) }));
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const notFound = (what: string) => json({ error: { status: 404, message: `Not in the demo catalogue: ${what}` } }, 404);

function bodyOf(init: RequestInit): string {
  return typeof init.body === "string" ? init.body : init.body instanceof URLSearchParams ? init.body.toString() : "";
}

export async function handleFakeSpotify(url: string, init: RequestInit = {}): Promise<Response> {
  const u = new URL(url);
  const method = (init.method ?? "GET").toUpperCase();

  if (u.host === "accounts.spotify.com" && u.pathname === "/api/token" && method === "POST") {
    const form = new URLSearchParams(bodyOf(init));
    const friend =
      form.get("grant_type") === "authorization_code" ? form.get("code") : form.get("refresh_token")?.replace(/^refresh-/, "");
    if (!DEMO_FRIENDS.some((f) => f.id === friend)) return json({ error: "invalid_grant" }, 400);
    return json({ access_token: `access-${friend}`, refresh_token: `refresh-${friend}`, expires_in: 3600, scope: "demo" });
  }

  if (u.host !== "api.spotify.com") return notFound(u.host);
  const token = new Headers(init.headers).get("authorization")?.replace(/^Bearer access-/, "");
  const friend = DEMO_FRIENDS.find((f) => f.id === token);
  if (!friend) return json({ error: { status: 401, message: "Invalid access token" } }, 401);

  const path = u.pathname.replace(/^\/v1/, "");
  let m: RegExpExecArray | null;

  if (path === "/me") return json({ id: friend.id, display_name: friend.name, images: [] });
  if ((m = /^\/tracks\/(\w+)$/.exec(path))) {
    const t = DEMO_TRACKS.get(m[1]);
    return t ? json(trackJson(t)) : notFound(`track ${m[1]}`);
  }
  if ((m = /^\/albums\/(\w+)$/.exec(path))) {
    const a = demoAlbum(m[1]);
    return a ? json(albumJson(a)) : notFound(`album ${m[1]}`);
  }
  if ((m = /^\/artists\/(\w+)\/albums$/.exec(path))) {
    return json({ items: DEMO_ALBUMS.filter((a) => a.artistId === m![1]).map((a) => ({ id: a.id, name: a.name })) });
  }
  if (path === "/search") {
    // Supports plain text, or an artist filter taking the rest of the query (artist:Miles Davis).
    let q = (u.searchParams.get("q") ?? "").toLowerCase();
    const artistFilter = /artist:(.+)$/.exec(q)?.[1].replace(/"/g, "").trim();
    q = q.replace(/artist:.+$/, "").trim();
    const byArtist = (name: string) => !artistFilter || name.toLowerCase() === artistFilter;
    const albums = DEMO_ALBUMS.filter((a) => byArtist(a.artistName) && `${a.name} ${a.artistName}`.toLowerCase().includes(q)).slice(0, 10);
    const tracks = [...DEMO_TRACKS.values()]
      .filter((t) => byArtist(demoAlbum(t.albumId)!.artistName) && `${t.name} ${demoAlbum(t.albumId)!.artistName}`.toLowerCase().includes(q))
      .slice(0, 10);
    const artists = [...new Map(DEMO_ALBUMS.map((a) => [a.artistId, a])).values()]
      .filter((a) => a.artistName.toLowerCase().includes(q))
      .slice(0, 10)
      .map((a) => ({ id: a.artistId, name: a.artistName, images: [{ url: a.imageUrl }] }));
    return json({ albums: { items: albums.map(albumJson) }, tracks: { items: tracks.map(trackJson) }, artists: { items: artists } });
  }
  if (path === "/me/player/recently-played") {
    const after = Number(u.searchParams.get("after") ?? 0);
    const items = (state().plays[friend.id] ?? [])
      .filter((p) => Date.parse(p.playedAt) > after)
      .sort((a, b) => b.playedAt.localeCompare(a.playedAt))
      .slice(0, 50)
      .map((p) => ({ played_at: p.playedAt, track: trackJson(DEMO_TRACKS.get(p.trackId)!) }));
    return json({ items });
  }
  if (path.startsWith("/me/top/")) return json({ items: [] });
  if (path === "/me/playlists" && method === "GET") {
    const items = Object.entries(state().playlists)
      .filter(([, pl]) => pl.owner === friend.id)
      .map(([id, pl]) => ({ id, name: pl.name }));
    return json({ items, next: null });
  }
  if (path === "/me/playlists" && method === "POST") {
    const { name } = JSON.parse(bodyOf(init));
    const id = randomBytes(11).toString("hex").slice(0, 22);
    state().playlists[id] = { owner: friend.id, name, uris: [] };
    save();
    return json({ id }, 201);
  }
  if ((m = /^\/playlists\/(\w+)\/items$/.exec(path))) {
    const pl = state().playlists[m[1]];
    if (!pl || pl.owner !== friend.id) return json({ error: { status: 403, message: "Not your playlist" } }, 403);
    if (method === "GET") return json({ items: pl.uris.map((uri) => ({ item: { uri } })), next: null });
    const body = JSON.parse(bodyOf(init));
    if (method === "POST") pl.uris.push(...body.uris);
    if (method === "DELETE") {
      const gone = new Set(body.items.map((i: { uri: string }) => i.uri));
      pl.uris = pl.uris.filter((x) => !gone.has(x));
    }
    save();
    return json({ snapshot_id: randomBytes(4).toString("hex") }, 201);
  }
  return notFound(`${method} ${path}`);
}
