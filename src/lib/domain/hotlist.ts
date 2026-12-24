/**
 * Spots music that is new to someone, from the plays the app has stored, so the Hotlist can
 * suggest it. Nothing is shared until the person taps yes; this only proposes.
 *
 * "New" means none of the track's artists turned up in their plays before the window, or in
 * their Spotify top artists. An artist counts as a real find once they've been played at least
 * MIN_PLAYS times in the window (one song on repeat, or a few different songs).
 */
export interface StoredPlay {
  trackId: string;
  artistIds: readonly string[];
  playedAt: Date;
}

export interface HotlistCandidate {
  trackId: string;
  artistId: string;
  plays: number;
}

export const HOTLIST_LOOKBACK_DAYS = 7;
export const HOTLIST_MIN_PLAYS = 2;
/** Open suggestions per person at once. Low pressure: a few, not a feed. */
export const HOTLIST_MAX_OPEN = 3;

export function hotlistCandidates(opts: {
  plays: readonly StoredPlay[];
  topArtistIds: readonly string[];
  /** Tracks and artists not to suggest: already suggested to this person, or shared in the Crate. */
  excludeTrackIds: readonly string[];
  excludeArtistIds: readonly string[];
  now: Date;
  max?: number;
}): HotlistCandidate[] {
  const windowStart = opts.now.getTime() - HOTLIST_LOOKBACK_DAYS * 24 * 60 * 60 * 1000;
  const known = new Set(opts.topArtistIds);
  for (const p of opts.plays) if (p.playedAt.getTime() < windowStart) p.artistIds.forEach((a) => known.add(a));
  const skipTracks = new Set(opts.excludeTrackIds);
  const skipArtists = new Set(opts.excludeArtistIds);

  const byArtist = new Map<string, { total: number; last: number; tracks: Map<string, number> }>();
  for (const p of opts.plays) {
    const t = p.playedAt.getTime();
    if (t < windowStart || t > opts.now.getTime()) continue;
    if (p.artistIds.length === 0 || p.artistIds.some((a) => known.has(a))) continue;
    const artist = p.artistIds[0];
    if (skipArtists.has(artist)) continue;
    const entry = byArtist.get(artist) ?? { total: 0, last: 0, tracks: new Map() };
    entry.total++;
    entry.last = Math.max(entry.last, t);
    entry.tracks.set(p.trackId, (entry.tracks.get(p.trackId) ?? 0) + 1);
    byArtist.set(artist, entry);
  }

  return [...byArtist.entries()]
    .filter(([, e]) => e.total >= HOTLIST_MIN_PLAYS)
    .sort(([, a], [, b]) => b.total - a.total || b.last - a.last)
    .flatMap(([artistId, e]) => {
      const best = [...e.tracks.entries()].filter(([id]) => !skipTracks.has(id)).sort((a, b) => b[1] - a[1])[0];
      return best ? [{ trackId: best[0], artistId, plays: e.total }] : [];
    })
    .slice(0, opts.max ?? HOTLIST_MAX_OPEN);
}
