import { and, arrayOverlaps, eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { compareListening } from "./domain/compare";

async function inSameGroup(a: string, b: string) {
  const rows = await db.select().from(schema.groupMembers).where(inArray(schema.groupMembers.userId, [a, b]));
  const groupsA = new Set(rows.filter((r) => r.userId === a).map((r) => r.groupId));
  return rows.some((r) => r.userId === b && groupsA.has(r.groupId));
}

async function playsOf(userId: string) {
  const rows = await db.select({ trackId: schema.listeningEvents.trackId, artistIds: schema.listeningEvents.artistIds }).from(schema.listeningEvents).where(eq(schema.listeningEvents.userId, userId));
  const byArtist = new Map<string, number>();
  const trackByArtist = new Map<string, Map<string, number>>();
  for (const r of rows) {
    for (const a of r.artistIds) {
      byArtist.set(a, (byArtist.get(a) ?? 0) + 1);
      const t = trackByArtist.get(a) ?? new Map<string, number>();
      t.set(r.trackId, (t.get(r.trackId) ?? 0) + 1);
      trackByArtist.set(a, t);
    }
  }
  const topTrack = (artistId: string) => [...(trackByArtist.get(artistId) ?? new Map())].sort((x, y) => y[1] - x[1])[0]?.[0];
  return { byArtist, topTrack };
}

/** Artists one of you plays and the other has never played, plus the ones you share. */
export async function compareWith(viewerId: string, otherId: string) {
  if (viewerId === otherId || !(await inSameGroup(viewerId, otherId))) return null;
  const [me, them, [other]] = await Promise.all([playsOf(viewerId), playsOf(otherId), db.select().from(schema.users).where(eq(schema.users.id, otherId))]);
  const c = compareListening(me.byArtist, them.byArtist);
  const artistIds = [...c.onlyMine, ...c.onlyTheirs, ...c.shared].map((x) => x.artistId);
  const trackIds = c.onlyMine.map((x) => me.topTrack(x.artistId)).filter((x): x is string => !!x);
  const items = artistIds.length
    ? await db.select({ spotifyId: schema.spotifyItems.spotifyId, name: schema.spotifyItems.name, artistIds: schema.spotifyItems.artistIds, artistNames: schema.spotifyItems.artistNames }).from(schema.spotifyItems).where(and(eq(schema.spotifyItems.kind, "track"), arrayOverlaps(schema.spotifyItems.artistIds, artistIds)))
    : [];
  const artistName = (id: string) => {
    const it = items.find((i) => i.artistIds.includes(id));
    return it ? it.artistNames[it.artistIds.indexOf(id)] : "Unknown artist";
  };
  return {
    other: other.displayName,
    onlyMine: c.onlyMine.map((x) => {
      const trackId = me.topTrack(x.artistId);
      return { ...x, name: artistName(x.artistId), trackId, trackName: items.find((i) => i.spotifyId === trackId)?.name };
    }),
    onlyTheirs: c.onlyTheirs.map((x) => ({ ...x, name: artistName(x.artistId) })),
    shared: c.shared.map((x) => ({ ...x, name: artistName(x.artistId) })),
    trackIds,
  };
}

export async function groupmates(userId: string, groupId: string) {
  return db
    .select({ id: schema.users.id, name: schema.users.displayName })
    .from(schema.groupMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
    .where(and(eq(schema.groupMembers.groupId, groupId)))
    .then((rows) => rows.filter((r) => r.id !== userId));
}

/** Where someone lives, for nearby gig suggestions later. Free text, plus how far they'd travel. */
export async function updateArea(userId: string, homeArea: string, radiusKm: number | null) {
  await db
    .update(schema.users)
    .set({ homeArea: homeArea.trim().slice(0, 80) || null, gigRadiusKm: radiusKm && radiusKm > 0 ? Math.min(500, Math.round(radiusKm)) : null })
    .where(eq(schema.users.id, userId));
}
