import { and, eq, gt, inArray, or } from "drizzle-orm";
import { db, schema } from "./db";
import { sinceLastVisit } from "./domain/sinceLastVisit";

/**
 * What happened since this person last opened the Crate, then marks now as seen. The first
 * visit only records the time.
 */
export async function catchUp(userId: string, groupId: string, now = new Date()) {
  const where = and(eq(schema.groupMembers.userId, userId), eq(schema.groupMembers.groupId, groupId));
  const [member] = await db.select({ lastSeenAt: schema.groupMembers.lastSeenAt }).from(schema.groupMembers).where(where);
  await db.update(schema.groupMembers).set({ lastSeenAt: now }).where(where);
  const since = member?.lastSeenAt;
  if (!since) return null;

  const recs = await db
    .select({ id: schema.recommendations.id, kind: schema.recommendations.kind, fromId: schema.recommendations.fromUserId, from: schema.users.displayName, createdAt: schema.recommendations.createdAt })
    .from(schema.recommendations)
    .innerJoin(schema.users, eq(schema.users.id, schema.recommendations.fromUserId))
    .where(and(eq(schema.recommendations.groupId, groupId), or(gt(schema.recommendations.createdAt, since), eq(schema.recommendations.fromUserId, userId))));
  if (!recs.length) return null;
  const ids = recs.map((r) => r.id);
  const [items, fb] = await Promise.all([
    db
      .select({ recommendationId: schema.recommendationItems.recommendationId, name: schema.spotifyItems.name })
      .from(schema.recommendationItems)
      .innerJoin(schema.spotifyItems, eq(schema.spotifyItems.spotifyId, schema.recommendationItems.spotifyId))
      .where(inArray(schema.recommendationItems.recommendationId, ids))
      .orderBy(schema.recommendationItems.position),
    db
      .select({ dropId: schema.feedback.recommendationId, userId: schema.feedback.userId, user: schema.users.displayName, reaction: schema.feedback.reaction, comment: schema.feedback.comment, voiceNoteId: schema.feedback.voiceNoteId, createdAt: schema.feedback.createdAt })
      .from(schema.feedback)
      .innerJoin(schema.users, eq(schema.users.id, schema.feedback.userId))
      .where(and(inArray(schema.feedback.recommendationId, ids), gt(schema.feedback.createdAt, since))),
  ]);
  return sinceLastVisit({
    me: userId,
    since,
    drops: recs.map((r) => {
      const names = items.filter((i) => i.recommendationId === r.id).map((i) => i.name);
      return { ...r, title: r.kind === "album" ? (names[0] ?? "") : names.join(", ") };
    }),
    feedback: fb.map((f) => ({ ...f, hasComment: !!f.comment || !!f.voiceNoteId })),
  });
}
