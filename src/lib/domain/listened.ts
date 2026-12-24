/**
 * Decides whether a recipient has listened to a drop, from plays the app has stored.
 * A song or a bundle of songs counts once every song in it has been played; an album
 * counts once at least half of its tracks have been played (plan assumption, tunable).
 */
export interface DropForListening {
  kind: "songs" | "album";
  /** For songs: the shared track ids. For an album: every track id on the album. */
  trackIds: readonly string[];
  /** Plays before this time do not count (the moment the drop was shared). */
  sharedAt: Date;
}

export interface Play {
  trackId: string;
  playedAt: Date;
}

export const ALBUM_SHARE_NEEDED = 0.5;

export function hasListened(drop: DropForListening, plays: readonly Play[]): boolean {
  if (drop.trackIds.length === 0) return false;
  const wanted = new Set(drop.trackIds);
  const heard = new Set(
    plays.filter((p) => p.playedAt >= drop.sharedAt && wanted.has(p.trackId)).map((p) => p.trackId),
  );
  if (drop.kind === "songs") return heard.size === wanted.size;
  return heard.size / wanted.size >= ALBUM_SHARE_NEEDED;
}
