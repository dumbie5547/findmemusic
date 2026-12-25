/**
 * "The Story": the group's year in music, worked out from what the app already knows. It is
 * about why people shared and who introduced whom to what, never about who shared least.
 * Pure: the caller loads the rows, this does the counting.
 */
import { reactionScore, type Reaction } from "./feedback";

export interface StoryInput {
  members: { id: string; name: string }[];
  drops: {
    id: string;
    fromId: string;
    title: string;
    artistIds: string[];
    artistName: string;
    imageUrl?: string | null;
    kind: "songs" | "album";
    sharedAt: Date;
    reasonText: string | null;
    categories: string[];
    hasVoice: boolean;
    durationMs: number;
  }[];
  recipients: { dropId: string; userId: string; status: "waiting" | "listened" | "later"; listenedAt: Date | null; heardBefore: boolean | null }[];
  reactions: { dropId: string; userId: string; reaction: Reaction }[];
  comments: { dropId: string; userId: string; hasVoice: boolean }[];
  plays: { userId: string; artistIds: string[]; playedAt: Date }[];
  topArtists: { userId: string; artistId: string }[];
  finds: { userId: string; confirmedAt: Date }[];
  start: Date;
  end: Date;
}

export interface Introduction {
  fromId: string;
  toId: string;
  artistId: string;
  artistName: string;
  dropId: string;
  /** Plays of that artist by the person introduced, after they first listened. */
  laterPlays: number;
}

export const PERSONAS = {
  scout: { title: "The Scout", line: "introduced the most new artists" },
  crowdPleaser: { title: "The Crowd-Pleaser", line: "got the most love for their drops" },
  narrator: { title: "The Narrator", line: "told us why, out loud, most often" },
  digger: { title: "The Digger", line: "dug up the most Hotlist finds" },
  chatterbox: { title: "The Chatterbox", line: "kept the conversation going" },
  openEars: { title: "Open Ears", line: "listened to the most drops" },
} as const;
export type Persona = keyof typeof PERSONAS;

const inWindow = (d: Date, s: Date, e: Date) => d >= s && d < e;

/** Who introduced whom: the listener played the drop and had never played that artist before it. */
export function introductions(input: StoryInput): Introduction[] {
  const known = new Map<string, Set<string>>();
  const knows = (userId: string) => known.get(userId) ?? known.set(userId, new Set()).get(userId)!;
  for (const t of input.topArtists) knows(t.userId).add(t.artistId);
  const out: Introduction[] = [];
  const seen = new Set<string>();
  const drops = [...input.drops].filter((d) => inWindow(d.sharedAt, input.start, input.end)).sort((a, b) => a.sharedAt.getTime() - b.sharedAt.getTime());
  for (const d of drops) {
    const artist = d.artistIds[0];
    if (!artist) continue;
    for (const r of input.recipients.filter((x) => x.dropId === d.id && x.status === "listened" && x.heardBefore !== true)) {
      const key = `${r.userId}:${artist}`;
      if (seen.has(key) || knows(r.userId).has(artist)) continue;
      const before = input.plays.some((p) => p.userId === r.userId && p.playedAt < d.sharedAt && p.artistIds.includes(artist));
      if (before) continue;
      seen.add(key);
      const since = r.listenedAt ?? d.sharedAt;
      const laterPlays = input.plays.filter((p) => p.userId === r.userId && p.playedAt > since && p.artistIds.includes(artist)).length;
      out.push({ fromId: d.fromId, toId: r.userId, artistId: artist, artistName: d.artistName, dropId: d.id, laterPlays });
    }
  }
  return out;
}

/** Gives each person their own positive title, strongest claim first. Everyone gets one. */
export function assignPersonas(scores: Record<Persona, Record<string, number>>, memberIds: string[]): Record<string, Persona> {
  const claims = (Object.keys(scores) as Persona[])
    .flatMap((p) => memberIds.map((id) => ({ p, id, score: scores[p][id] ?? 0 })))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || a.p.localeCompare(b.p) || a.id.localeCompare(b.id));
  const out: Record<string, Persona> = {};
  const used = new Set<Persona>();
  for (const c of claims) {
    if (out[c.id] || used.has(c.p)) continue;
    out[c.id] = c.p;
    used.add(c.p);
  }
  for (const id of memberIds) out[id] ??= "openEars";
  return out;
}

export function buildStory(input: StoryInput) {
  const { start, end } = input;
  const drops = input.drops.filter((d) => inWindow(d.sharedAt, start, end));
  const dropIds = new Set(drops.map((d) => d.id));
  const recips = input.recipients.filter((r) => dropIds.has(r.dropId));
  const listens = recips.filter((r) => r.status === "listened");
  const reactions = input.reactions.filter((r) => dropIds.has(r.dropId));
  const comments = input.comments.filter((c) => dropIds.has(c.dropId));
  const finds = input.finds.filter((f) => inWindow(f.confirmedAt, start, end));
  const intros = introductions(input);
  const name = (id: string) => input.members.find((m) => m.id === id)?.name ?? "Someone";

  const scoreOf = (dropId: string) => reactionScore(reactions.filter((r) => r.dropId === dropId).map((r) => r.reaction));
  const lovedBy = (dropId: string) => reactions.filter((r) => r.dropId === dropId && r.reaction === "loved").map((r) => name(r.userId));
  const ranked = [...drops].sort(
    (a, b) => scoreOf(b.id) - scoreOf(a.id) || listens.filter((l) => l.dropId === b.id).length - listens.filter((l) => l.dropId === a.id).length,
  );
  const top = ranked[0] && scoreOf(ranked[0].id) > 0 ? ranked[0] : undefined;

  const categoryCounts = new Map<string, number>();
  drops.forEach((d) => d.categories.forEach((c) => categoryCounts.set(c, (categoryCounts.get(c) ?? 0) + 1)));
  const reasons = [...categoryCounts].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([category, count]) => ({ category, count }));
  const quotes = ranked
    .filter((d) => d.reasonText && d.reasonText.length >= 12)
    .slice(0, 3)
    .map((d) => ({ text: d.reasonText!, from: name(d.fromId), title: d.title }));

  const stuck = [...intros].sort((a, b) => b.laterPlays - a.laterPlays)[0];

  const count = (pred: (id: string) => number) => Object.fromEntries(input.members.map((m) => [m.id, pred(m.id)]));
  const scores: Record<Persona, Record<string, number>> = {
    scout: count((id) => intros.filter((i) => i.fromId === id).length),
    crowdPleaser: count((id) => reactions.filter((r) => r.reaction === "loved" && drops.find((d) => d.id === r.dropId)?.fromId === id).length),
    narrator: count((id) => drops.filter((d) => d.fromId === id && d.hasVoice).length + comments.filter((c) => c.userId === id && c.hasVoice).length),
    digger: count((id) => finds.filter((f) => f.userId === id).length),
    chatterbox: count((id) => comments.filter((c) => c.userId === id).length),
    openEars: count((id) => listens.filter((l) => l.userId === id).length),
  };
  const personas = assignPersonas(scores, input.members.map((m) => m.id));

  const people = input.members.map((m) => {
    const mine = drops.filter((d) => d.fromId === m.id);
    const theirCats = new Map<string, number>();
    mine.forEach((d) => d.categories.forEach((c) => theirCats.set(c, (theirCats.get(c) ?? 0) + 1)));
    const fromWhom = new Map<string, number>();
    intros.filter((i) => i.toId === m.id).forEach((i) => fromWhom.set(i.fromId, (fromWhom.get(i.fromId) ?? 0) + 1));
    const bestDrop = [...mine].sort((a, b) => scoreOf(b.id) - scoreOf(a.id))[0];
    const persona = personas[m.id];
    return {
      id: m.id,
      name: m.name,
      persona,
      personaTitle: PERSONAS[persona].title,
      personaLine: PERSONAS[persona].line,
      drops: mine.length,
      listened: listens.filter((l) => l.userId === m.id).length,
      introduced: intros.filter((i) => i.fromId === m.id).map((i) => ({ to: name(i.toId), artist: i.artistName })),
      discovered: intros.filter((i) => i.toId === m.id).length,
      mostFrom: [...fromWhom].sort((a, b) => b[1] - a[1])[0] ? name([...fromWhom].sort((a, b) => b[1] - a[1])[0][0]) : null,
      lovesReceived: scores.crowdPleaser[m.id],
      favouriteReason: [...theirCats].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      bestDrop: bestDrop && scoreOf(bestDrop.id) > 0 ? { id: bestDrop.id, title: bestDrop.title, loved: lovedBy(bestDrop.id).length } : null,
    };
  });

  const links = new Map<string, number>();
  intros.forEach((i) => links.set(`${i.fromId}>${i.toId}`, (links.get(`${i.fromId}>${i.toId}`) ?? 0) + 1));

  return {
    totals: {
      drops: drops.length,
      songs: drops.filter((d) => d.kind === "songs").length,
      albums: drops.filter((d) => d.kind === "album").length,
      minutes: Math.round(drops.reduce((s, d) => s + d.durationMs, 0) / 60000),
      listens: listens.length,
      voiceNotes: drops.filter((d) => d.hasVoice).length + comments.filter((c) => c.hasVoice).length,
      comments: comments.length,
      loves: reactions.filter((r) => r.reaction === "loved").length,
      finds: finds.length,
      introductions: intros.length,
      sharers: new Set(drops.map((d) => d.fromId)).size,
    },
    reasons,
    quotes,
    top: top
      ? { id: top.id, title: top.title, artist: top.artistName, imageUrl: top.imageUrl ?? null, from: name(top.fromId), reason: top.reasonText, lovedBy: lovedBy(top.id), listens: listens.filter((l) => l.dropId === top.id).length }
      : null,
    stuck: stuck && stuck.laterPlays > 0 ? { from: name(stuck.fromId), to: name(stuck.toId), artist: stuck.artistName, plays: stuck.laterPlays } : null,
    links: [...links].map(([k, n]) => {
      const [from, to] = k.split(">");
      return { from, to, count: n };
    }),
    people,
  };
}

export type Story = ReturnType<typeof buildStory>;

export interface YearPlaylistDrop {
  kind: "album" | "tracks" | string;
  /** Album: all its tracks in order. Songs: the songs shared. */
  trackIds: string[];
  favouriteTrackIds: string[];
  score: number;
  sharedAt: Date;
}

/**
 * "Our year" playlist: the year's drops, best loved first. Songs go in as shared; an album
 * contributes the tracks friends picked as their favourite, or its first track if nobody did.
 * Ties keep the order they were shared in. Capped so it stays a listenable length.
 */
export function yearPlaylistTracks(drops: YearPlaylistDrop[], max = 60): string[] {
  const ordered = [...drops].sort((a, b) => b.score - a.score || a.sharedAt.getTime() - b.sharedAt.getTime());
  const out: string[] = [];
  for (const d of ordered) {
    const picks =
      d.kind === "album"
        ? d.favouriteTrackIds.length
          ? [...new Set(d.favouriteTrackIds)].filter((t) => d.trackIds.includes(t))
          : d.trackIds.slice(0, 1)
        : d.trackIds;
    for (const t of picks) if (!out.includes(t)) out.push(t);
    if (out.length >= max) return out.slice(0, max);
  }
  return out;
}
