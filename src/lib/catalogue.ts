import { inArray } from "drizzle-orm";
import { db, schema } from "./db";
import type { SpotifyAlbum, SpotifyClient, SpotifyTrack } from "./spotify/client";

type Item = typeof schema.spotifyItems.$inferInsert;

function trackRow(t: SpotifyTrack): Item {
  return {
    spotifyId: t.id,
    kind: "track",
    name: t.name,
    artistNames: t.artists.map((a) => a.name),
    artistIds: t.artists.map((a) => a.id),
    imageUrl: t.album.images[0]?.url,
    durationMs: t.duration_ms,
    releaseDate: t.album.release_date,
  };
}

function albumRow(a: SpotifyAlbum): Item {
  return {
    spotifyId: a.id,
    kind: "album",
    name: a.name,
    artistNames: a.artists.map((x) => x.name),
    artistIds: a.artists.map((x) => x.id),
    imageUrl: a.images[0]?.url,
    durationMs: a.tracks.items.reduce((s, t) => s + t.duration_ms, 0),
    releaseDate: a.release_date,
    trackIds: a.tracks.items.map((t) => t.id),
  };
}

/** Caches tracks Spotify already sent us (for example in recently played), with no extra calls. */
export async function rememberTracks(tracks: SpotifyTrack[]) {
  const unique = [...new Map(tracks.map((t) => [t.id, t])).values()];
  await upsert(unique.map(trackRow));
}

async function upsert(rows: Item[]) {
  for (const row of rows) {
    await db
      .insert(schema.spotifyItems)
      .values(row)
      .onConflictDoUpdate({ target: schema.spotifyItems.spotifyId, set: { ...row, fetchedAt: new Date() } });
  }
}

/** Fetches tracks one at a time (batch lookups are not available to Personal-tier apps) and caches them. */
export async function cacheTracks(client: SpotifyClient, ids: string[]) {
  const have = ids.length
    ? await db.select().from(schema.spotifyItems).where(inArray(schema.spotifyItems.spotifyId, ids))
    : [];
  const missing = ids.filter((id) => !have.some((h) => h.spotifyId === id));
  const fetched = [];
  for (const id of missing) fetched.push(trackRow(await client.track(id)));
  await upsert(fetched);
  const all = [...have, ...fetched];
  return ids.map((id) => all.find((r) => r.spotifyId === id)!);
}

/** Albums over 50 tracks are cut at the first page; rare enough for now. */
export async function cacheAlbum(client: SpotifyClient, id: string) {
  const album = await client.album(id);
  const row = albumRow(album);
  // Cache the album's tracks too, so people can pick a favourite and plays can be named.
  const tracks: Item[] = album.tracks.items.map((t) => ({
    spotifyId: t.id,
    kind: "track",
    name: t.name,
    artistNames: album.artists.map((a) => a.name),
    artistIds: album.artists.map((a) => a.id),
    imageUrl: album.images[0]?.url,
    durationMs: t.duration_ms,
    releaseDate: album.release_date,
  }));
  await upsert([row, ...tracks]);
  return row;
}
