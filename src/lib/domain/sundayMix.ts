/**
 * The Sunday Mix: every Sunday evening (UK time) the week's best Crate drops and Hotlist finds
 * become one playlist, with a short recap. Nobody has to add anything; it's made from what the
 * group already shared.
 */
export const MIX_TIME_ZONE = "Europe/London";
/** Built from 6pm on Sunday, UK time. */
export const MIX_HOUR = 18;
export const MIX_MAX_TRACKS = 20;
/** Tracks taken from any one drop, so one album doesn't take over the mix. */
export const MIX_TRACKS_PER_DROP = 2;

function londonParts(d: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: MIX_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return { y: +parts.year, m: +parts.month, d: +parts.day, h: +parts.hour, min: +parts.minute, s: +parts.second, weekday: parts.weekday as string };
}

/** The instant of a UK wall-clock time (handles GMT and BST). */
function londonInstant(y: number, m: number, d: number): Date {
  const guess = new Date(Date.UTC(y, m - 1, d));
  const p = londonParts(guess);
  const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - guess.getTime();
  return new Date(guess.getTime() - offset);
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The UK week (Monday 00:00 to the next Monday 00:00) containing this moment. */
export function mixWeekOf(now: Date): { label: string; start: Date; end: Date } {
  const p = londonParts(now);
  const back = WEEKDAYS.indexOf(p.weekday);
  const monday = new Date(Date.UTC(p.y, p.m - 1, p.d - back));
  const next = new Date(Date.UTC(p.y, p.m - 1, p.d - back + 7));
  return {
    label: monday.toISOString().slice(0, 10),
    start: londonInstant(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate()),
    end: londonInstant(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()),
  };
}

/** True from 6pm UK time on Sunday until midnight. */
export function isMixDue(now: Date): boolean {
  const p = londonParts(now);
  return p.weekday === "Sun" && p.h >= MIX_HOUR;
}

export interface MixDrop {
  id: string;
  /** In order: the shared songs, or the album's tracks. */
  trackIds: readonly string[];
  /** Favourite tracks people picked, one entry per person. */
  favouriteTrackIds: readonly string[];
  score: number;
  sharedAt: Date;
}

export interface MixPick {
  trackId: string;
  confirmedAt: Date;
}

export type MixEntry = { trackId: string; source: "drop"; dropId: string } | { trackId: string; source: "hotlist" };

/**
 * Best-received drops first (then oldest first), up to 2 tracks each, favourites first. Then the
 * week's Hotlist finds. No repeats, at most 20 tracks.
 */
export function buildMix(drops: readonly MixDrop[], picks: readonly MixPick[]): MixEntry[] {
  const out: MixEntry[] = [];
  const seen = new Set<string>();
  const push = (e: MixEntry) => {
    if (out.length >= MIX_MAX_TRACKS || seen.has(e.trackId)) return;
    seen.add(e.trackId);
    out.push(e);
  };
  const ordered = [...drops].sort((a, b) => b.score - a.score || a.sharedAt.getTime() - b.sharedAt.getTime());
  for (const d of ordered) {
    const votes = new Map<string, number>();
    d.favouriteTrackIds.forEach((t) => votes.set(t, (votes.get(t) ?? 0) + 1));
    const favourites = [...votes.entries()].filter(([t]) => d.trackIds.includes(t)).sort((a, b) => b[1] - a[1]).map(([t]) => t);
    const chosen = [...new Set([...favourites, ...d.trackIds])].slice(0, MIX_TRACKS_PER_DROP);
    chosen.forEach((trackId) => push({ trackId, source: "drop", dropId: d.id }));
  }
  [...picks].sort((a, b) => a.confirmedAt.getTime() - b.confirmedAt.getTime()).forEach((p) => push({ trackId: p.trackId, source: "hotlist" }));
  return out;
}
