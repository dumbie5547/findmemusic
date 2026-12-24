import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "./db";
import { isReaction, type Reaction } from "./domain/feedback";
import { dropSize } from "./domain/size";

/** The drop, if this person is in its group. */
async function dropInViewersGroup(viewerId: string, recommendationId: string) {
  const [row] = await db
    .select({ rec: schema.recommendations })
    .from(schema.recommendations)
    .innerJoin(
      schema.groupMembers,
      and(eq(schema.groupMembers.groupId, schema.recommendations.groupId), eq(schema.groupMembers.userId, viewerId)),
    )
    .where(eq(schema.recommendations.id, recommendationId));
  return row?.rec ?? null;
}

/**
 * Each person has at most one "reaction row" per drop (no comment or voice note on it): it holds
 * their reaction and favourite track. Comments are separate rows.
 */
async function upsertReactionRow(userId: string, recommendationId: string, set: { reaction?: Reaction | null; favouriteTrackId?: string | null }) {
  const where = and(
    eq(schema.feedback.recommendationId, recommendationId),
    eq(schema.feedback.userId, userId),
    isNull(schema.feedback.comment),
    isNull(schema.feedback.voiceNoteId),
  );
  const [existing] = await db.select().from(schema.feedback).where(where);
  if (existing) await db.update(schema.feedback).set(set).where(eq(schema.feedback.id, existing.id));
  else await db.insert(schema.feedback).values({ recommendationId, userId, ...set });
}

export async function setReaction(userId: string, recommendationId: string, reaction: string | null) {
  if (reaction !== null && !isReaction(reaction)) return;
  if (!(await dropInViewersGroup(userId, recommendationId))) return;
  await upsertReactionRow(userId, recommendationId, { reaction });
}

export async function setFavourite(userId: string, recommendationId: string, trackId: string | null) {
  if (!(await dropInViewersGroup(userId, recommendationId))) return;
  await upsertReactionRow(userId, recommendationId, { favouriteTrackId: trackId });
}

export async function addComment(
  userId: string,
  recommendationId: string,
  comment: string,
  voice?: { data: Buffer; mimeType: string; seconds: number },
) {
  const text = comment.trim().slice(0, 1000);
  if (!text && !voice) return;
  if (!(await dropInViewersGroup(userId, recommendationId))) return;
  await db.transaction(async (tx) => {
    let voiceNoteId: string | undefined;
    if (voice) {
      const [note] = await tx
        .insert(schema.voiceNotes)
        .values({ ownerId: userId, storagePath: "db", mimeType: voice.mimeType, data: voice.data, durationSeconds: voice.seconds })
        .returning({ id: schema.voiceNotes.id });
      voiceNoteId = note.id;
    }
    await tx.insert(schema.feedback).values({ recommendationId, userId, comment: text || "", voiceNoteId });
  });
}

/** The manual fallback for "listened", for when Spotify didn't see it (another device, vinyl...). */
export async function markListened(userId: string, recommendationId: string, now = new Date()) {
  await db
    .update(schema.recipients)
    .set({ status: "listened", listenedAt: now, detectedBy: "manual" })
    .where(and(eq(schema.recipients.recommendationId, recommendationId), eq(schema.recipients.userId, userId)));
}

export async function setHeardBefore(userId: string, recommendationId: string, heardBefore: boolean) {
  await db
    .update(schema.recipients)
    .set({ heardBefore })
    .where(and(eq(schema.recipients.recommendationId, recommendationId), eq(schema.recipients.userId, userId)));
}

/** Reactions and comment counts per drop, for the feed. */
export async function feedbackSummary(recommendationIds: string[]) {
  if (!recommendationIds.length) return new Map<string, { reactions: Reaction[]; comments: number }>();
  const rows = await db
    .select({ recommendationId: schema.feedback.recommendationId, reaction: schema.feedback.reaction, comment: schema.feedback.comment, voiceNoteId: schema.feedback.voiceNoteId })
    .from(schema.feedback)
    .where(inArray(schema.feedback.recommendationId, recommendationIds));
  const out = new Map<string, { reactions: Reaction[]; comments: number }>();
  for (const id of recommendationIds) out.set(id, { reactions: [], comments: 0 });
  for (const r of rows) {
    const s = out.get(r.recommendationId)!;
    if (r.reaction) s.reactions.push(r.reaction);
    if (r.comment !== null || r.voiceNoteId) s.comments++;
  }
  return out;
}

/** Everything the drop page shows, or null if the viewer isn't in the drop's group. */
export async function dropDetail(viewerId: string, recommendationId: string) {
  const rec = await dropInViewersGroup(viewerId, recommendationId);
  if (!rec) return null;
  const [from] = await db.select().from(schema.users).where(eq(schema.users.id, rec.fromUserId));
  const items = await db
    .select({ item: schema.spotifyItems })
    .from(schema.recommendationItems)
    .innerJoin(schema.spotifyItems, eq(schema.spotifyItems.spotifyId, schema.recommendationItems.spotifyId))
    .where(eq(schema.recommendationItems.recommendationId, recommendationId))
    .orderBy(asc(schema.recommendationItems.position));
  const trackIds = rec.kind === "album" ? (items[0]?.item.trackIds ?? []) : items.map((i) => i.item.spotifyId);
  const trackRows = trackIds.length ? await db.select().from(schema.spotifyItems).where(inArray(schema.spotifyItems.spotifyId, trackIds)) : [];
  const tracks = trackIds.map((id) => ({ id, name: trackRows.find((t) => t.spotifyId === id)?.name ?? "Unknown track" }));

  const [cats, recips, fb] = await Promise.all([
    db
      .select({ name: schema.categories.name })
      .from(schema.recommendationCategories)
      .innerJoin(schema.categories, eq(schema.categories.id, schema.recommendationCategories.categoryId))
      .where(eq(schema.recommendationCategories.recommendationId, recommendationId)),
    db
      .select({ userId: schema.recipients.userId, status: schema.recipients.status, detectedBy: schema.recipients.detectedBy, heardBefore: schema.recipients.heardBefore, name: schema.users.displayName })
      .from(schema.recipients)
      .innerJoin(schema.users, eq(schema.users.id, schema.recipients.userId))
      .where(eq(schema.recipients.recommendationId, recommendationId)),
    db
      .select({ f: schema.feedback, name: schema.users.displayName })
      .from(schema.feedback)
      .innerJoin(schema.users, eq(schema.users.id, schema.feedback.userId))
      .where(eq(schema.feedback.recommendationId, recommendationId))
      .orderBy(asc(schema.feedback.createdAt)),
  ]);

  const reactionRows = fb.filter((r) => r.f.comment === null && !r.f.voiceNoteId);
  const mine = reactionRows.find((r) => r.f.userId === viewerId)?.f;
  return {
    rec,
    from: from?.displayName ?? "Someone",
    isMine: rec.fromUserId === viewerId,
    size: dropSize(rec.totalDurationMs),
    items: items.map((i) => i.item),
    tracks,
    categories: cats.map((c) => c.name),
    recipients: recips,
    me: recips.find((r) => r.userId === viewerId) ?? null,
    myReaction: mine?.reaction ?? null,
    myFavourite: mine?.favouriteTrackId ?? null,
    reactions: reactionRows.filter((r) => r.f.reaction).map((r) => ({ name: r.name, reaction: r.f.reaction!, favourite: tracks.find((t) => t.id === r.f.favouriteTrackId)?.name })),
    favourites: reactionRows.filter((r) => r.f.favouriteTrackId).map((r) => ({ name: r.name, track: tracks.find((t) => t.id === r.f.favouriteTrackId)?.name })),
    comments: fb.filter((r) => r.f.comment !== null || r.f.voiceNoteId).map((r) => ({ id: r.f.id, name: r.name, comment: r.f.comment, voiceNoteId: r.f.voiceNoteId, createdAt: r.f.createdAt })),
  };
}

