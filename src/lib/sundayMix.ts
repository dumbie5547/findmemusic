import { and, desc, eq, gte, inArray, isNotNull, lt } from "drizzle-orm";
import { db, schema } from "./db";
import { isReaction, reactionScore } from "./domain/feedback";
import { buildMix, mixWeekOf, type MixEntry } from "./domain/sundayMix";

export interface MixRecap {
  drops: number;
  sharers: string[];
  listens: number;
  finds: number;
  top?: { dropId: string; title: string; from: string; loved: number };
}

/**
 * Builds this week's mix for a group if it doesn't exist yet. `force` rebuilds it (the demo
 * uses this to skip waiting for Sunday).
 */
export async function buildWeeklyMix(groupId: string, now: Date, force = false) {
  const week = mixWeekOf(now);
  const [existing] = await db
    .select({ id: schema.sundayMixes.id })
    .from(schema.sundayMixes)
    .where(and(eq(schema.sundayMixes.groupId, groupId), eq(schema.sundayMixes.weekStart, week.label)));
  if (existing && !force) return null;

  const inWeek = (col: typeof schema.recommendations.createdAt) => and(gte(col, week.start), lt(col, week.end));
  const recs = await db
    .select({ id: schema.recommendations.id, kind: schema.recommendations.kind, createdAt: schema.recommendations.createdAt, from: schema.users.displayName })
    .from(schema.recommendations)
    .innerJoin(schema.users, eq(schema.users.id, schema.recommendations.fromUserId))
    .where(and(eq(schema.recommendations.groupId, groupId), inWeek(schema.recommendations.createdAt)));
  const ids = recs.map((r) => r.id);

  const [items, fb, listens, picks] = await Promise.all([
    ids.length
      ? db
          .select({ recommendationId: schema.recommendationItems.recommendationId, spotifyId: schema.spotifyItems.spotifyId, kind: schema.spotifyItems.kind, name: schema.spotifyItems.name, trackIds: schema.spotifyItems.trackIds })
          .from(schema.recommendationItems)
          .innerJoin(schema.spotifyItems, eq(schema.spotifyItems.spotifyId, schema.recommendationItems.spotifyId))
          .where(inArray(schema.recommendationItems.recommendationId, ids))
          .orderBy(schema.recommendationItems.position)
      : [],
    ids.length
      ? db
          .select({ recommendationId: schema.feedback.recommendationId, reaction: schema.feedback.reaction, favouriteTrackId: schema.feedback.favouriteTrackId })
          .from(schema.feedback)
          .where(inArray(schema.feedback.recommendationId, ids))
      : [],
    db
      .select({ id: schema.recipients.recommendationId })
      .from(schema.recipients)
      .innerJoin(schema.recommendations, eq(schema.recommendations.id, schema.recipients.recommendationId))
      .where(and(eq(schema.recommendations.groupId, groupId), eq(schema.recipients.status, "listened"), gte(schema.recipients.listenedAt, week.start), lt(schema.recipients.listenedAt, week.end))),
    db
      .select({ trackId: schema.hotlistPicks.trackId, confirmedAt: schema.hotlistPicks.confirmedAt })
      .from(schema.hotlistPicks)
      .where(and(eq(schema.hotlistPicks.groupId, groupId), isNotNull(schema.hotlistPicks.confirmedAt), gte(schema.hotlistPicks.confirmedAt, week.start), lt(schema.hotlistPicks.confirmedAt, week.end))),
  ]);

  const drops = recs.map((r) => {
    const its = items.filter((i) => i.recommendationId === r.id);
    const reactions = fb.filter((f) => f.recommendationId === r.id).map((f) => f.reaction).filter(isReaction);
    return {
      id: r.id,
      trackIds: r.kind === "album" ? (its[0]?.trackIds ?? []) : its.map((i) => i.spotifyId),
      favouriteTrackIds: fb.filter((f) => f.recommendationId === r.id && f.favouriteTrackId).map((f) => f.favouriteTrackId!),
      score: reactionScore(reactions),
      loved: reactions.filter((x) => x === "loved").length,
      sharedAt: r.createdAt,
      title: r.kind === "album" ? (its[0]?.name ?? "") : its.map((i) => i.name).join(", "),
      from: r.from,
    };
  });
  const entries = buildMix(drops, picks.map((p) => ({ trackId: p.trackId, confirmedAt: p.confirmedAt! })));
  const best = [...drops].sort((a, b) => b.score - a.score)[0];
  const recap: MixRecap = {
    drops: drops.length,
    sharers: [...new Set(drops.map((d) => d.from))],
    listens: listens.length,
    finds: picks.length,
    top: best && best.score > 0 ? { dropId: best.id, title: best.title, from: best.from, loved: best.loved } : undefined,
  };

  const values = { groupId, weekStart: week.label, entries, recap, builtAt: now };
  if (existing) await db.update(schema.sundayMixes).set(values).where(eq(schema.sundayMixes.id, existing.id));
  else await db.insert(schema.sundayMixes).values(values).onConflictDoNothing();
  return entries;
}

export async function latestMix(groupId: string) {
  const [mix] = await db.select().from(schema.sundayMixes).where(eq(schema.sundayMixes.groupId, groupId)).orderBy(desc(schema.sundayMixes.weekStart)).limit(1);
  return mix ? { ...mix, entries: mix.entries as MixEntry[], recap: mix.recap as MixRecap } : null;
}

/** Recent mixes with the track details and who shared each track. */
export async function mixesFor(groupId: string, limit = 4) {
  const mixes = await db.select().from(schema.sundayMixes).where(eq(schema.sundayMixes.groupId, groupId)).orderBy(desc(schema.sundayMixes.weekStart)).limit(limit);
  const entries = mixes.flatMap((m) => m.entries as MixEntry[]);
  const trackIds = [...new Set(entries.map((e) => e.trackId))];
  const dropIds = [...new Set(entries.flatMap((e) => (e.source === "drop" ? [e.dropId] : [])))];
  const [tracks, drops, finds] = await Promise.all([
    trackIds.length ? db.select().from(schema.spotifyItems).where(inArray(schema.spotifyItems.spotifyId, trackIds)) : [],
    dropIds.length
      ? db.select({ id: schema.recommendations.id, from: schema.users.displayName }).from(schema.recommendations).innerJoin(schema.users, eq(schema.users.id, schema.recommendations.fromUserId)).where(inArray(schema.recommendations.id, dropIds))
      : [],
    trackIds.length
      ? db.select({ trackId: schema.hotlistPicks.trackId, from: schema.users.displayName }).from(schema.hotlistPicks).innerJoin(schema.users, eq(schema.users.id, schema.hotlistPicks.userId)).where(and(eq(schema.hotlistPicks.groupId, groupId), inArray(schema.hotlistPicks.trackId, trackIds)))
      : [],
  ]);
  return mixes.map((m) => ({
    weekStart: m.weekStart,
    recap: m.recap as MixRecap,
    tracks: (m.entries as MixEntry[]).map((e) => ({
      ...e,
      track: tracks.find((t) => t.spotifyId === e.trackId),
      from: e.source === "drop" ? drops.find((d) => d.id === e.dropId)?.from : finds.find((f) => f.trackId === e.trackId)?.from,
    })),
  }));
}
