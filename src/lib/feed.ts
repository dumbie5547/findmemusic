import { desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { dropSize } from "./domain/size";
import { feedbackSummary } from "./feedback";

export async function feedFor(groupId: string, limit = 50) {
  const recs = await db
    .select({
      id: schema.recommendations.id,
      kind: schema.recommendations.kind,
      reasonText: schema.recommendations.reasonText,
      voiceNoteId: schema.recommendations.voiceNoteId,
      totalDurationMs: schema.recommendations.totalDurationMs,
      createdAt: schema.recommendations.createdAt,
      from: schema.users.displayName,
      fromId: schema.recommendations.fromUserId,
    })
    .from(schema.recommendations)
    .innerJoin(schema.users, eq(schema.users.id, schema.recommendations.fromUserId))
    .where(eq(schema.recommendations.groupId, groupId))
    .orderBy(desc(schema.recommendations.createdAt))
    .limit(limit);
  if (!recs.length) return [];
  const ids = recs.map((r) => r.id);

  const [items, cats, recips, fb] = await Promise.all([
    db
      .select({
        recommendationId: schema.recommendationItems.recommendationId,
        position: schema.recommendationItems.position,
        spotifyId: schema.spotifyItems.spotifyId,
        kind: schema.spotifyItems.kind,
        name: schema.spotifyItems.name,
        artistNames: schema.spotifyItems.artistNames,
        imageUrl: schema.spotifyItems.imageUrl,
      })
      .from(schema.recommendationItems)
      .innerJoin(schema.spotifyItems, eq(schema.spotifyItems.spotifyId, schema.recommendationItems.spotifyId))
      .where(inArray(schema.recommendationItems.recommendationId, ids))
      .orderBy(schema.recommendationItems.position),
    db
      .select({ recommendationId: schema.recommendationCategories.recommendationId, name: schema.categories.name })
      .from(schema.recommendationCategories)
      .innerJoin(schema.categories, eq(schema.categories.id, schema.recommendationCategories.categoryId))
      .where(inArray(schema.recommendationCategories.recommendationId, ids)),
    db
      .select({
        recommendationId: schema.recipients.recommendationId,
        status: schema.recipients.status,
        name: schema.users.displayName,
      })
      .from(schema.recipients)
      .innerJoin(schema.users, eq(schema.users.id, schema.recipients.userId))
      .where(inArray(schema.recipients.recommendationId, ids)),
    feedbackSummary(ids),
  ]);

  return recs.map((r) => ({
    ...r,
    size: dropSize(r.totalDurationMs),
    items: items.filter((i) => i.recommendationId === r.id),
    categories: cats.filter((c) => c.recommendationId === r.id).map((c) => c.name),
    listened: recips.filter((x) => x.recommendationId === r.id && x.status === "listened").map((x) => x.name),
    reactions: fb.get(r.id)?.reactions ?? [],
    comments: fb.get(r.id)?.comments ?? 0,
    waiting: recips.filter((x) => x.recommendationId === r.id && x.status !== "listened").map((x) => x.name),
  }));
}
