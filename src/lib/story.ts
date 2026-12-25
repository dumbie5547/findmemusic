import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db, schema } from "./db";
import { isReaction, reactionScore } from "./domain/feedback";
import { diffPlaylist } from "./domain/playlistSync";
import { buildStory, yearPlaylistTracks } from "./domain/story";
import { clientFor } from "./spotify/tokens";

/**
 * Makes (or refreshes) "Crate: Our <year>" in the user's own Spotify: the year's drops, best
 * loved first. Found again by name, so tapping twice doesn't make a second playlist.
 */
export async function makeYearPlaylist(userId: string, groupId: string, year: number) {
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year + 1, 0, 1));
  const recs = (await db.select().from(schema.recommendations).where(eq(schema.recommendations.groupId, groupId))).filter(
    (r) => r.createdAt >= start && r.createdAt < end,
  );
  if (!recs.length) return 0;
  const ids = recs.map((r) => r.id);
  const [items, fb] = await Promise.all([
    db
      .select({ recommendationId: schema.recommendationItems.recommendationId, spotifyId: schema.spotifyItems.spotifyId, trackIds: schema.spotifyItems.trackIds })
      .from(schema.recommendationItems)
      .innerJoin(schema.spotifyItems, eq(schema.spotifyItems.spotifyId, schema.recommendationItems.spotifyId))
      .where(inArray(schema.recommendationItems.recommendationId, ids))
      .orderBy(schema.recommendationItems.position),
    db.select().from(schema.feedback).where(inArray(schema.feedback.recommendationId, ids)),
  ]);
  const trackIds = yearPlaylistTracks(
    recs.map((r) => {
      const its = items.filter((i) => i.recommendationId === r.id);
      const f = fb.filter((x) => x.recommendationId === r.id);
      return {
        kind: r.kind,
        trackIds: r.kind === "album" ? (its[0]?.trackIds ?? []) : its.map((i) => i.spotifyId),
        favouriteTrackIds: f.flatMap((x) => (x.favouriteTrackId ? [x.favouriteTrackId] : [])),
        score: reactionScore(f.map((x) => x.reaction).filter(isReaction)),
        sharedAt: r.createdAt,
      };
    }),
  );
  const uris = trackIds.map((id) => `spotify:track:${id}`);
  const client = await clientFor(userId);
  const name = `Crate: Our ${year}`;
  const found = (await client.myPlaylists()).items.find((p) => p?.name === name);
  const playlistId = found?.id ?? (await client.createPlaylist(name, `The group's ${year} in drops, best loved first. Made by the Crate.`)).id;
  const { add, remove } = diffPlaylist(await client.playlistItemUris(playlistId), uris);
  if (remove.length) await client.removeItems(playlistId, remove);
  if (add.length) await client.addItems(playlistId, add);
  return uris.length;
}

/** The group's story for a calendar year (UK new year is close enough to UTC for this). */
export async function storyFor(groupId: string, year: number) {
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year + 1, 0, 1));
  const members = await db
    .select({ id: schema.users.id, name: schema.users.displayName })
    .from(schema.groupMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
    .where(eq(schema.groupMembers.groupId, groupId));
  const memberIds = members.map((m) => m.id);
  const recs = await db.select().from(schema.recommendations).where(eq(schema.recommendations.groupId, groupId));
  const ids = recs.map((r) => r.id);
  const none = <T,>(): Promise<T[]> => Promise.resolve([]);

  const [items, cats, recips, fb, plays, tops, finds] = await Promise.all([
    ids.length
      ? db
          .select({ recommendationId: schema.recommendationItems.recommendationId, position: schema.recommendationItems.position, item: schema.spotifyItems })
          .from(schema.recommendationItems)
          .innerJoin(schema.spotifyItems, eq(schema.spotifyItems.spotifyId, schema.recommendationItems.spotifyId))
          .where(inArray(schema.recommendationItems.recommendationId, ids))
          .orderBy(schema.recommendationItems.position)
      : none<{ recommendationId: string; position: number; item: typeof schema.spotifyItems.$inferSelect }>(),
    ids.length
      ? db
          .select({ recommendationId: schema.recommendationCategories.recommendationId, name: schema.categories.name })
          .from(schema.recommendationCategories)
          .innerJoin(schema.categories, eq(schema.categories.id, schema.recommendationCategories.categoryId))
          .where(inArray(schema.recommendationCategories.recommendationId, ids))
      : none<{ recommendationId: string; name: string }>(),
    ids.length ? db.select().from(schema.recipients).where(inArray(schema.recipients.recommendationId, ids)) : none<typeof schema.recipients.$inferSelect>(),
    ids.length ? db.select().from(schema.feedback).where(inArray(schema.feedback.recommendationId, ids)) : none<typeof schema.feedback.$inferSelect>(),
    memberIds.length
      ? db.select({ userId: schema.listeningEvents.userId, artistIds: schema.listeningEvents.artistIds, playedAt: schema.listeningEvents.playedAt }).from(schema.listeningEvents).where(inArray(schema.listeningEvents.userId, memberIds))
      : none<{ userId: string; artistIds: string[]; playedAt: Date }>(),
    memberIds.length
      ? db.select({ userId: schema.topItems.userId, artistId: schema.topItems.spotifyId }).from(schema.topItems).where(and(inArray(schema.topItems.userId, memberIds), eq(schema.topItems.kind, "artist")))
      : none<{ userId: string; artistId: string }>(),
    db
      .select({ userId: schema.hotlistPicks.userId, confirmedAt: schema.hotlistPicks.confirmedAt })
      .from(schema.hotlistPicks)
      .where(and(eq(schema.hotlistPicks.groupId, groupId), isNotNull(schema.hotlistPicks.confirmedAt))),
  ]);

  return buildStory({
    members,
    drops: recs.map((r) => {
      const its = items.filter((i) => i.recommendationId === r.id).map((i) => i.item);
      return {
        id: r.id,
        fromId: r.fromUserId,
        title: r.kind === "album" ? (its[0]?.name ?? "") : its.map((i) => i.name).join(", "),
        artistIds: its[0]?.artistIds ?? [],
        artistName: its[0]?.artistNames[0] ?? "",
        imageUrl: its[0]?.imageUrl,
        kind: r.kind,
        sharedAt: r.createdAt,
        reasonText: r.reasonText,
        categories: cats.filter((c) => c.recommendationId === r.id).map((c) => c.name),
        hasVoice: !!r.voiceNoteId,
        durationMs: r.totalDurationMs,
      };
    }),
    recipients: recips.map((r) => ({ dropId: r.recommendationId, userId: r.userId, status: r.status, listenedAt: r.listenedAt, heardBefore: r.heardBefore })),
    reactions: fb.flatMap((f) => (isReaction(f.reaction) ? [{ dropId: f.recommendationId, userId: f.userId, reaction: f.reaction }] : [])),
    comments: fb.filter((f) => f.comment !== null || f.voiceNoteId).map((f) => ({ dropId: f.recommendationId, userId: f.userId, hasVoice: !!f.voiceNoteId })),
    plays,
    topArtists: tops,
    finds: finds.map((f) => ({ userId: f.userId, confirmedAt: f.confirmedAt! })),
    start,
    end,
  });
}
