import { and, desc, eq, gte, inArray, isNotNull, isNull } from "drizzle-orm";
import { db, schema } from "./db";
import { cacheTracks } from "./catalogue";
import { HOTLIST_MAX_OPEN, hotlistCandidates } from "./domain/hotlist";
import type { SpotifyClient } from "./spotify/client";

const DAY = 24 * 60 * 60 * 1000;
/** Suggestions nobody acted on fade out after this long. */
export const SUGGESTION_TTL_DAYS = 14;

/** Keeps a baseline of each person's top artists, refreshed at most daily, so old favourites aren't "new". */
export async function refreshTopArtists(userId: string, client: SpotifyClient, now: Date) {
  const [last] = await db
    .select({ at: schema.topItems.capturedAt })
    .from(schema.topItems)
    .where(eq(schema.topItems.userId, userId))
    .orderBy(desc(schema.topItems.capturedAt))
    .limit(1);
  if (last && now.getTime() - last.at.getTime() < DAY) return;
  const rows: (typeof schema.topItems.$inferInsert)[] = [];
  for (const range of ["short_term", "medium_term", "long_term"] as const) {
    const { items } = await client.topItems("artists", range);
    items.forEach((a, rank) => rows.push({ userId, kind: "artist", timeRange: range, rank, spotifyId: a.id, capturedAt: now }));
  }
  await db.transaction(async (tx) => {
    await tx.delete(schema.topItems).where(eq(schema.topItems.userId, userId));
    if (rows.length) await tx.insert(schema.topItems).values(rows);
  });
}

/** Track and artist ids already in this group's Crate: finds from the Crate aren't Hotlist material. */
async function crateIds(groupId: string) {
  const rows = await db
    .select({ spotifyId: schema.spotifyItems.spotifyId, kind: schema.spotifyItems.kind, trackIds: schema.spotifyItems.trackIds, artistIds: schema.spotifyItems.artistIds })
    .from(schema.recommendationItems)
    .innerJoin(schema.recommendations, eq(schema.recommendations.id, schema.recommendationItems.recommendationId))
    .innerJoin(schema.spotifyItems, eq(schema.spotifyItems.spotifyId, schema.recommendationItems.spotifyId))
    .where(eq(schema.recommendations.groupId, groupId));
  return {
    trackIds: rows.flatMap((r) => (r.kind === "album" ? (r.trackIds ?? []) : [r.spotifyId])),
    artistIds: rows.flatMap((r) => r.artistIds),
  };
}

/** Adds up to a few new suggestions for this person from their recent plays. Returns how many. */
export async function suggestHotlist(userId: string, groupId: string, client: SpotifyClient, now: Date) {
  const open = await db
    .select({ id: schema.hotlistPicks.id })
    .from(schema.hotlistPicks)
    .where(
      and(
        eq(schema.hotlistPicks.userId, userId),
        isNull(schema.hotlistPicks.confirmedAt),
        isNull(schema.hotlistPicks.dismissedAt),
        gte(schema.hotlistPicks.suggestedAt, new Date(now.getTime() - SUGGESTION_TTL_DAYS * DAY)),
      ),
    );
  const room = HOTLIST_MAX_OPEN - open.length;
  if (room <= 0) return 0;

  const [plays, top, mine, crate] = await Promise.all([
    db
      .select({ trackId: schema.listeningEvents.trackId, artistIds: schema.listeningEvents.artistIds, playedAt: schema.listeningEvents.playedAt })
      .from(schema.listeningEvents)
      .where(and(eq(schema.listeningEvents.userId, userId), gte(schema.listeningEvents.playedAt, new Date(now.getTime() - 365 * DAY)))),
    db.select({ id: schema.topItems.spotifyId }).from(schema.topItems).where(and(eq(schema.topItems.userId, userId), eq(schema.topItems.kind, "artist"))),
    db.select({ trackId: schema.hotlistPicks.trackId, artistId: schema.hotlistPicks.artistId }).from(schema.hotlistPicks).where(eq(schema.hotlistPicks.groupId, groupId)),
    crateIds(groupId),
  ]);

  const candidates = hotlistCandidates({
    plays,
    topArtistIds: top.map((t) => t.id),
    excludeTrackIds: [...mine.map((m) => m.trackId), ...crate.trackIds],
    excludeArtistIds: [...mine.flatMap((m) => (m.artistId ? [m.artistId] : [])), ...crate.artistIds],
    now,
    max: room,
  });
  if (!candidates.length) return 0;
  await cacheTracks(client, candidates.map((c) => c.trackId));
  await db.insert(schema.hotlistPicks).values(
    candidates.map((c) => ({ groupId, userId, trackId: c.trackId, artistId: c.artistId, suggestedAt: now, extra: { plays: c.plays } })),
  );
  return candidates.length;
}

export async function confirmPick(userId: string, pickId: string, reason: string | undefined, now = new Date()) {
  await db
    .update(schema.hotlistPicks)
    .set({ confirmedAt: now, reason: reason?.trim().slice(0, 280) || null })
    .where(and(eq(schema.hotlistPicks.id, pickId), eq(schema.hotlistPicks.userId, userId), isNull(schema.hotlistPicks.confirmedAt)));
}

export async function dismissPick(userId: string, pickId: string, now = new Date()) {
  await db
    .update(schema.hotlistPicks)
    .set({ dismissedAt: now })
    .where(and(eq(schema.hotlistPicks.id, pickId), eq(schema.hotlistPicks.userId, userId), isNull(schema.hotlistPicks.confirmedAt)));
}

/** Your open suggestions, and the group's confirmed Hotlist (last 4 weeks), with track details. */
export async function hotlistFor(groupId: string, userId: string, now = new Date()) {
  const cols = {
    id: schema.hotlistPicks.id,
    trackId: schema.hotlistPicks.trackId,
    reason: schema.hotlistPicks.reason,
    confirmedAt: schema.hotlistPicks.confirmedAt,
    suggestedAt: schema.hotlistPicks.suggestedAt,
    extra: schema.hotlistPicks.extra,
    from: schema.users.displayName,
    fromId: schema.users.id,
  };
  const [suggestions, picks] = await Promise.all([
    db
      .select(cols)
      .from(schema.hotlistPicks)
      .innerJoin(schema.users, eq(schema.users.id, schema.hotlistPicks.userId))
      .where(
        and(
          eq(schema.hotlistPicks.groupId, groupId),
          eq(schema.hotlistPicks.userId, userId),
          isNull(schema.hotlistPicks.confirmedAt),
          isNull(schema.hotlistPicks.dismissedAt),
          gte(schema.hotlistPicks.suggestedAt, new Date(now.getTime() - SUGGESTION_TTL_DAYS * DAY)),
        ),
      )
      .orderBy(desc(schema.hotlistPicks.suggestedAt)),
    db
      .select(cols)
      .from(schema.hotlistPicks)
      .innerJoin(schema.users, eq(schema.users.id, schema.hotlistPicks.userId))
      .where(
        and(
          eq(schema.hotlistPicks.groupId, groupId),
          isNotNull(schema.hotlistPicks.confirmedAt),
          gte(schema.hotlistPicks.confirmedAt, new Date(now.getTime() - 28 * DAY)),
        ),
      )
      .orderBy(desc(schema.hotlistPicks.confirmedAt)),
  ]);
  const ids = [...new Set([...suggestions, ...picks].map((p) => p.trackId))];
  const tracks = ids.length ? await db.select().from(schema.spotifyItems).where(inArray(schema.spotifyItems.spotifyId, ids)) : [];
  const withTrack = <T extends { trackId: string }>(p: T) => ({ ...p, track: tracks.find((t) => t.spotifyId === p.trackId) });
  return { suggestions: suggestions.map(withTrack), picks: picks.map(withTrack) };
}
