import type { SpotifyRef } from "../spotify/links";

export const MAX_SONGS = 5;

export type DropShape =
  | { ok: true; kind: "album"; albumId: string }
  | { ok: true; kind: "songs"; trackIds: string[] }
  | { ok: false; error: string };

/**
 * A drop is one album, or 1 to 5 songs. Whether several songs share an artist is checked
 * later, once the tracks are fetched (see songsShareArtist).
 */
export function dropShape(refs: readonly SpotifyRef[]): DropShape {
  if (refs.length === 0) return { ok: false, error: "Paste a Spotify link to a song or an album." };
  if (refs.some((r) => r.kind === "artist")) {
    return { ok: false, error: "Pick an album or some songs by the artist, not the artist page." };
  }
  const albums = refs.filter((r) => r.kind === "album");
  if (albums.length > 0) {
    if (refs.length > 1) return { ok: false, error: "Share an album on its own, or pick songs instead." };
    return { ok: true, kind: "album", albumId: albums[0].id };
  }
  const trackIds = [...new Set(refs.map((r) => r.id))];
  if (trackIds.length > MAX_SONGS) return { ok: false, error: `Up to ${MAX_SONGS} songs at a time.` };
  return { ok: true, kind: "songs", trackIds };
}

/** Several songs in one drop must share at least one artist ("a few songs by one artist"). */
export function songsShareArtist(tracks: readonly { artistIds: readonly string[] }[]): boolean {
  if (tracks.length <= 1) return true;
  const [first, ...rest] = tracks;
  return first.artistIds.some((a) => rest.every((t) => t.artistIds.includes(a)));
}
