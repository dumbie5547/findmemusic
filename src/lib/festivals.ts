import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { diffPlaylist } from "./domain/playlistSync";
import { parseLineup, pickArtistMatch } from "./domain/lineup";
import type { SpotifyClient } from "./spotify/client";
import { clientFor } from "./spotify/tokens";

/** Tracks per act in the "getting to know" playlist, and the most acts it covers. */
const TRACKS_PER_ACT = 2;
const MAX_PLAYLIST_ACTS = 25;

async function festivalInGroup(festivalId: string, userId: string) {
  const [row] = await db
    .select({ f: schema.festivals })
    .from(schema.festivals)
    .innerJoin(schema.groupMembers, and(eq(schema.groupMembers.groupId, schema.festivals.groupId), eq(schema.groupMembers.userId, userId)))
    .where(eq(schema.festivals.id, festivalId));
  return row?.f ?? null;
}

/** Matches each act to a Spotify artist by exact name (one search per act). */
async function matchActs(client: SpotifyClient, names: string[]) {
  const out: { name: string; spotifyArtistId: string | null }[] = [];
  for (const name of names) {
    const { artists } = await client.search(name, "artist");
    out.push({ name, spotifyArtistId: pickArtistMatch(name, artists?.items ?? [])?.id ?? null });
  }
  return out;
}

export async function createFestival(input: { userId: string; groupId: string; name: string; startsOn?: string; place?: string; lineup: string }) {
  const name = input.name.trim().slice(0, 100);
  if (!name) return { ok: false as const, error: "Give the festival a name." };
  const acts = await matchActs(await clientFor(input.userId), parseLineup(input.lineup));
  const id = await db.transaction(async (tx) => {
    const [f] = await tx
      .insert(schema.festivals)
      .values({ groupId: input.groupId, name, startsOn: /^\d{4}-\d{2}-\d{2}$/.test(input.startsOn ?? "") ? input.startsOn! : null, place: input.place?.trim().slice(0, 100) || null, createdBy: input.userId })
      .returning({ id: schema.festivals.id });
    if (acts.length) await tx.insert(schema.festivalActs).values(acts.map((a, position) => ({ ...a, festivalId: f.id, position })));
    await tx.insert(schema.festivalMembers).values({ festivalId: f.id, userId: input.userId });
    return f.id;
  });
  return { ok: true as const, id };
}

/** Adds acts to the lineup, skipping ones already on it. */
export async function addActs(userId: string, festivalId: string, lineup: string) {
  if (!(await festivalInGroup(festivalId, userId))) return 0;
  const existing = await db.select().from(schema.festivalActs).where(eq(schema.festivalActs.festivalId, festivalId));
  const have = new Set(existing.map((a) => a.name.toLowerCase()));
  const names = parseLineup(lineup).filter((n) => !have.has(n.toLowerCase()));
  if (!names.length) return 0;
  const acts = await matchActs(await clientFor(userId), names);
  await db.insert(schema.festivalActs).values(acts.map((a, i) => ({ ...a, festivalId, position: existing.length + i })));
  return acts.length;
}

export async function setGoing(userId: string, festivalId: string, going: boolean) {
  if (!(await festivalInGroup(festivalId, userId))) return;
  if (going) await db.insert(schema.festivalMembers).values({ festivalId, userId }).onConflictDoNothing();
  else await db.delete(schema.festivalMembers).where(and(eq(schema.festivalMembers.festivalId, festivalId), eq(schema.festivalMembers.userId, userId)));
}

export async function festivalsFor(groupId: string, userId: string) {
  const rows = await db.select().from(schema.festivals).where(eq(schema.festivals.groupId, groupId)).orderBy(asc(schema.festivals.startsOn));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [members, acts] = await Promise.all([
    db
      .select({ festivalId: schema.festivalMembers.festivalId, userId: schema.festivalMembers.userId, name: schema.users.displayName })
      .from(schema.festivalMembers)
      .innerJoin(schema.users, eq(schema.users.id, schema.festivalMembers.userId))
      .where(inArray(schema.festivalMembers.festivalId, ids)),
    db.select({ festivalId: schema.festivalActs.festivalId }).from(schema.festivalActs).where(inArray(schema.festivalActs.festivalId, ids)),
  ]);
  return rows.map((f) => ({
    ...f,
    going: members.filter((m) => m.festivalId === f.id),
    imGoing: members.some((m) => m.festivalId === f.id && m.userId === userId),
    acts: acts.filter((a) => a.festivalId === f.id).length,
  }));
}

/** How many times each group member has played each artist, from stored plays and top artists. */
async function artistFamiliarity(groupId: string) {
  const members = await db
    .select({ userId: schema.groupMembers.userId, name: schema.users.displayName })
    .from(schema.groupMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
    .where(eq(schema.groupMembers.groupId, groupId));
  const ids = members.map((m) => m.userId);
  const [plays, tops] = await Promise.all([
    db.select({ userId: schema.listeningEvents.userId, artistIds: schema.listeningEvents.artistIds }).from(schema.listeningEvents).where(inArray(schema.listeningEvents.userId, ids)),
    db.select({ userId: schema.topItems.userId, spotifyId: schema.topItems.spotifyId }).from(schema.topItems).where(and(inArray(schema.topItems.userId, ids), eq(schema.topItems.kind, "artist"))),
  ]);
  const known = new Map<string, Map<string, number>>(); // userId -> artistId -> weight
  for (const m of members) known.set(m.userId, new Map());
  for (const p of plays) for (const a of p.artistIds) known.get(p.userId)!.set(a, (known.get(p.userId)!.get(a) ?? 0) + 1);
  // A top artist counts as well known even with no stored plays yet.
  for (const t of tops) known.get(t.userId)!.set(t.spotifyId, Math.max(known.get(t.userId)!.get(t.spotifyId) ?? 0, 5));
  return { members, known };
}

/** The festival page: acts you already like, acts your friends like that you don't, and the rest. */
export async function festivalView(festivalId: string, viewerId: string) {
  const festival = await festivalInGroup(festivalId, viewerId);
  if (!festival) return null;
  const [acts, going, { members, known }] = await Promise.all([
    db.select().from(schema.festivalActs).where(eq(schema.festivalActs.festivalId, festivalId)).orderBy(asc(schema.festivalActs.position)),
    db.select({ userId: schema.festivalMembers.userId, spotifyPlaylistId: schema.festivalMembers.spotifyPlaylistId }).from(schema.festivalMembers).where(eq(schema.festivalMembers.festivalId, festivalId)),
    artistFamiliarity(festival.groupId),
  ]);
  const mine = known.get(viewerId) ?? new Map();
  const goingIds = new Set(going.map((g) => g.userId));
  const yours: { name: string; plays: number }[] = [];
  const friends: { name: string; fans: string[] }[] = [];
  const rest: { name: string; matched: boolean }[] = [];
  for (const act of acts) {
    const a = act.spotifyArtistId;
    if (a && mine.get(a)) {
      yours.push({ name: act.name, plays: mine.get(a)! });
      continue;
    }
    const fans = a ? members.filter((m) => m.userId !== viewerId && known.get(m.userId)?.get(a)).map((m) => (goingIds.has(m.userId) ? `${m.name} (going)` : m.name)) : [];
    if (fans.length) friends.push({ name: act.name, fans });
    else rest.push({ name: act.name, matched: !!a });
  }
  yours.sort((x, y) => y.plays - x.plays);
  friends.sort((x, y) => y.fans.length - x.fans.length);
  return {
    festival,
    going: members.filter((m) => goingIds.has(m.userId)).map((m) => m.name),
    imGoing: goingIds.has(viewerId),
    hasPlaylist: !!going.find((g) => g.userId === viewerId)?.spotifyPlaylistId,
    yours,
    friends,
    rest,
  };
}

/**
 * Makes or refreshes the viewer's "getting to know the lineup" playlist: two songs from each act
 * they don't know yet, acts their friends like first. Spotify no longer offers "artist top
 * tracks" to apps like this, so it uses the first matching songs from search.
 */
export async function makeFestivalPlaylist(userId: string, festivalId: string) {
  const festival = await festivalInGroup(festivalId, userId);
  if (!festival) return 0;
  const view = await festivalView(festivalId, userId);
  if (!view) return 0;
  const acts = await db.select().from(schema.festivalActs).where(eq(schema.festivalActs.festivalId, festivalId));
  const order = [...view.friends.map((f) => f.name), ...view.rest.filter((r) => r.matched).map((r) => r.name)].slice(0, MAX_PLAYLIST_ACTS);
  const client = await clientFor(userId);
  const uris: string[] = [];
  for (const name of order) {
    const act = acts.find((a) => a.name === name);
    if (!act?.spotifyArtistId) continue;
    const { tracks } = await client.search(`artist:${act.name}`, "track"); // documented form: no quotes
    (tracks?.items ?? [])
      .filter((t) => t.artists.some((x) => x.id === act.spotifyArtistId))
      .slice(0, TRACKS_PER_ACT)
      .forEach((t) => uris.push(t.uri));
  }
  await db.insert(schema.festivalMembers).values({ festivalId, userId }).onConflictDoNothing();
  const [member] = await db.select().from(schema.festivalMembers).where(and(eq(schema.festivalMembers.festivalId, festivalId), eq(schema.festivalMembers.userId, userId)));
  let playlistId = member.spotifyPlaylistId;
  if (!playlistId) {
    playlistId = (await client.createPlaylist(`Crate: ${festival.name}`, `Getting to know the ${festival.name} lineup. Made by the Crate.`)).id;
    await db.update(schema.festivalMembers).set({ spotifyPlaylistId: playlistId }).where(and(eq(schema.festivalMembers.festivalId, festivalId), eq(schema.festivalMembers.userId, userId)));
  }
  const { add, remove } = diffPlaylist(await client.playlistItemUris(playlistId), uris);
  if (remove.length) await client.removeItems(playlistId, remove);
  if (add.length) await client.addItems(playlistId, add);
  return uris.length;
}
