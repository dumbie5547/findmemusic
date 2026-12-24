/**
 * Compares two people's listening by artist, to find music one of you plays that the other
 * hasn't, which is the best place to look for something to drop.
 */
export interface ArtistPlays {
  artistId: string;
  plays: number;
}

export interface Comparison {
  onlyMine: ArtistPlays[];
  onlyTheirs: ArtistPlays[];
  shared: { artistId: string; mine: number; theirs: number }[];
}

/** An artist counts as "yours" from this many plays, so one shuffle accident doesn't. */
export const COMPARE_MIN_PLAYS = 2;

export function compareListening(mine: ReadonlyMap<string, number>, theirs: ReadonlyMap<string, number>, limit = 10): Comparison {
  const real = (m: ReadonlyMap<string, number>) => new Map([...m].filter(([, n]) => n >= COMPARE_MIN_PLAYS));
  const a = real(mine);
  const b = real(theirs);
  const byPlays = (x: ArtistPlays, y: ArtistPlays) => y.plays - x.plays;
  return {
    // "Only" means the other person has never played them at all, not just rarely.
    onlyMine: [...a].filter(([id]) => !theirs.has(id)).map(([artistId, plays]) => ({ artistId, plays })).sort(byPlays).slice(0, limit),
    onlyTheirs: [...b].filter(([id]) => !mine.has(id)).map(([artistId, plays]) => ({ artistId, plays })).sort(byPlays).slice(0, limit),
    shared: [...a]
      .filter(([id]) => b.has(id))
      .map(([artistId, n]) => ({ artistId, mine: n, theirs: b.get(artistId)! }))
      .sort((x, y) => y.mine + y.theirs - (x.mine + x.theirs))
      .slice(0, limit),
  };
}
