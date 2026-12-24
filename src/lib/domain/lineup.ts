/**
 * Turns a pasted festival lineup into act names, and decides whether a Spotify search result is
 * really that act. Matching is strict on purpose: a wrong artist is worse than no artist, and
 * unmatched acts are still listed by name.
 */
const DAY_HEADER = /^(mon|tues|wednes|thurs|fri|satur|sun)day$|^(main|second|other|west|east|north|south)?\s*stage$|^lineup$|^line-up$/i;
export const MAX_ACTS = 150;

/**
 * One act per line, or separated by bullets. Commas only separate acts when the lineup is all on
 * a line or two, because some names have commas in them (Black Country, New Road).
 */
export function parseLineup(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).length;
  const splitter = lines >= 3 ? /\r?\n|•|·|\s\|\s/ : /\r?\n|,|•|·|\s\|\s/;
  for (const raw of text.split(splitter)) {
    const name = raw
      .replace(/^\s*(?:[-*–—]|\d+[.)])\s*/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!name || name.length > 80 || DAY_HEADER.test(name)) continue;
    const key = normaliseActName(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= MAX_ACTS) break;
  }
  return out;
}

/** Lower case, no accents or punctuation, "&" as "and", no leading "the". */
export function normaliseActName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^the /, "");
}

export interface ArtistResult {
  id: string;
  name: string;
}

/** The search result with exactly this name (after normalising), preferring Spotify's first. */
export function pickArtistMatch(actName: string, results: readonly ArtistResult[]): ArtistResult | null {
  const want = normaliseActName(actName);
  return results.find((r) => normaliseActName(r.name) === want) ?? null;
}
