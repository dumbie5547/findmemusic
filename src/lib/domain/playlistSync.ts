/**
 * Works out what to change in a Spotify playlist the app manages, so it matches what it
 * should contain. Used for each person's "To listen" playlist and their copy of the Hotlist.
 * Pure: the caller fetches the current items and applies the result.
 */
export interface PlaylistDiff {
  add: string[];
  remove: string[];
}

export function diffPlaylist(current: readonly string[], desired: readonly string[]): PlaylistDiff {
  const have = new Set(current);
  const want = new Set(desired);
  return {
    // Keep the desired order for additions, and skip duplicates.
    add: [...want].filter((uri) => !have.has(uri)),
    remove: [...have].filter((uri) => !want.has(uri)),
  };
}

export interface ToListenItem {
  trackUris: readonly string[];
  status: "waiting" | "listened" | "later";
  sharedAt: Date;
}

/** Waiting drops, newest first, each expanded to its tracks. Listened and Later drops drop off. */
export function desiredToListen(items: readonly ToListenItem[]): string[] {
  return [...items]
    .filter((i) => i.status === "waiting")
    .sort((a, b) => b.sharedAt.getTime() - a.sharedAt.getTime())
    .flatMap((i) => i.trackUris);
}

export interface HotlistPick {
  trackUri: string;
  confirmedAt: Date;
}

export const HOTLIST_WINDOW_DAYS = 28;

/** Confirmed Hotlist picks from the last 4 weeks, newest first. */
export function desiredHotlist(picks: readonly HotlistPick[], now: Date): string[] {
  const cutoff = now.getTime() - HOTLIST_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  return [...picks]
    .filter((p) => p.confirmedAt.getTime() >= cutoff)
    .sort((a, b) => b.confirmedAt.getTime() - a.confirmedAt.getTime())
    .map((p) => p.trackUri);
}

/** A drop the recipient has left unplayed this long moves to their Later shelf. */
export const LATER_AFTER_DAYS = 28;

export function isDueForLater(sharedAt: Date, now: Date): boolean {
  return now.getTime() - sharedAt.getTime() >= LATER_AFTER_DAYS * 24 * 60 * 60 * 1000;
}
