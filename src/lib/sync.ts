import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db, schema } from "./db";
import { rememberTracks } from "./catalogue";
import { hasListened } from "./domain/listened";
import { desiredHotlist, desiredToListen, diffPlaylist, isDueForLater } from "./domain/playlistSync";
import type { SpotifyClient } from "./spotify/client";
import { SpotifyError } from "./spotify/client";
import { clientFor } from "./spotify/tokens";
import { refreshTopArtists, suggestHotlist } from "./hotlist";
import { isMixDue } from "./domain/sundayMix";
import { buildWeeklyMix, latestMix } from "./sundayMix";

const PLAYLIST_NAMES = {
  to_listen: { name: "Crate: To listen", description: "Picks from the group you haven't played yet. Kept up to date by the Crate." },
  hotlist: { name: "Crate: Hotlist", description: "New music the group is into right now. Kept up to date by the Crate." },
  sunday_mix: { name: "Crate: Sunday Mix", description: "The week's best drops and finds, made every Sunday evening." },
} as const;

/** Stores new plays since the last one we saw. Spotify only returns the last 50. */
async function pullPlays(userId: string, client: SpotifyClient) {
  const [last] = await db
    .select({ playedAt: schema.listeningEvents.playedAt })
    .from(schema.listeningEvents)
    .where(eq(schema.listeningEvents.userId, userId))
    .orderBy(desc(schema.listeningEvents.playedAt))
    .limit(1);
  const { items } = await client.recentlyPlayed(last ? last.playedAt.getTime() : undefined);
  if (!items.length) return 0;
  await rememberTracks(items.map((i) => i.track));
  await db
    .insert(schema.listeningEvents)
    .values(
      items.map((i) => ({
        userId,
        trackId: i.track.id,
        albumId: i.track.album.id,
        artistIds: i.track.artists.map((a) => a.id),
        playedAt: new Date(i.played_at),
      })),
    )
    .onConflictDoNothing();
  return items.length;
}

/** Marks waiting drops as listened from stored plays, and shelves old ones as Later. */
async function updateStatuses(userId: string, now: Date) {
  const waiting = await db
    .select({
      recommendationId: schema.recipients.recommendationId,
      kind: schema.recommendations.kind,
      sharedAt: schema.recommendations.createdAt,
    })
    .from(schema.recipients)
    .innerJoin(schema.recommendations, eq(schema.recommendations.id, schema.recipients.recommendationId))
    .where(and(eq(schema.recipients.userId, userId), eq(schema.recipients.status, "waiting")));
  if (!waiting.length) return;

  const trackIdsByRec = await trackIdsFor(waiting.map((w) => w.recommendationId));
  const allTracks = [...new Set([...trackIdsByRec.values()].flat())];
  const plays = allTracks.length
    ? await db
        .select({ trackId: schema.listeningEvents.trackId, playedAt: schema.listeningEvents.playedAt })
        .from(schema.listeningEvents)
        .where(and(eq(schema.listeningEvents.userId, userId), inArray(schema.listeningEvents.trackId, allTracks)))
    : [];

  for (const w of waiting) {
    const trackIds = trackIdsByRec.get(w.recommendationId) ?? [];
    const where = and(eq(schema.recipients.recommendationId, w.recommendationId), eq(schema.recipients.userId, userId));
    if (hasListened({ kind: w.kind, trackIds, sharedAt: w.sharedAt }, plays)) {
      await db.update(schema.recipients).set({ status: "listened", listenedAt: now, detectedBy: "spotify" }).where(where);
    } else if (isDueForLater(w.sharedAt, now)) {
      await db.update(schema.recipients).set({ status: "later" }).where(where);
    }
  }
}

/** Track ids for each drop: the songs, or every track on the album. */
async function trackIdsFor(recommendationIds: string[]): Promise<Map<string, string[]>> {
  const rows = await db
    .select({
      recommendationId: schema.recommendationItems.recommendationId,
      position: schema.recommendationItems.position,
      spotifyId: schema.spotifyItems.spotifyId,
      kind: schema.spotifyItems.kind,
      trackIds: schema.spotifyItems.trackIds,
    })
    .from(schema.recommendationItems)
    .innerJoin(schema.spotifyItems, eq(schema.spotifyItems.spotifyId, schema.recommendationItems.spotifyId))
    .where(inArray(schema.recommendationItems.recommendationId, recommendationIds))
    .orderBy(schema.recommendationItems.position);
  const out = new Map<string, string[]>();
  for (const r of rows) {
    const ids = r.kind === "album" ? (r.trackIds ?? []) : [r.spotifyId];
    out.set(r.recommendationId, [...(out.get(r.recommendationId) ?? []), ...ids]);
  }
  return out;
}

async function ensurePlaylist(userId: string, groupId: string, kind: keyof typeof PLAYLIST_NAMES, client: SpotifyClient) {
  const [existing] = await db
    .select()
    .from(schema.playlists)
    .where(and(eq(schema.playlists.userId, userId), eq(schema.playlists.groupId, groupId), eq(schema.playlists.kind, kind)));
  if (existing) return existing;
  const { name, description } = PLAYLIST_NAMES[kind];
  const created = await client.createPlaylist(name, description);
  const [row] = await db
    .insert(schema.playlists)
    .values({ userId, groupId, kind, spotifyPlaylistId: created.id })
    .returning();
  return row;
}

async function applyPlaylist(playlistRowId: string, spotifyPlaylistId: string, desired: string[], client: SpotifyClient) {
  const current = await client.playlistItemUris(spotifyPlaylistId);
  const { add, remove } = diffPlaylist(current, desired);
  if (remove.length) await client.removeItems(spotifyPlaylistId, remove);
  if (add.length) await client.addItems(spotifyPlaylistId, add);
  await db.update(schema.playlists).set({ lastSyncedAt: new Date() }).where(eq(schema.playlists.id, playlistRowId));
}

async function syncPlaylists(userId: string, groupId: string, client: SpotifyClient, now: Date) {
  const mine = await db
    .select({
      recommendationId: schema.recipients.recommendationId,
      status: schema.recipients.status,
      sharedAt: schema.recommendations.createdAt,
    })
    .from(schema.recipients)
    .innerJoin(schema.recommendations, eq(schema.recommendations.id, schema.recipients.recommendationId))
    .where(and(eq(schema.recipients.userId, userId), eq(schema.recommendations.groupId, groupId)));
  const tracks = await trackIdsFor(mine.filter((m) => m.status === "waiting").map((m) => m.recommendationId));
  const toListen = desiredToListen(
    mine.map((m) => ({
      status: m.status,
      sharedAt: m.sharedAt,
      trackUris: (tracks.get(m.recommendationId) ?? []).map((id) => `spotify:track:${id}`),
    })),
  );
  const tl = await ensurePlaylist(userId, groupId, "to_listen", client);
  await applyPlaylist(tl.id, tl.spotifyPlaylistId, toListen, client);

  const picks = await db
    .select({ trackId: schema.hotlistPicks.trackId, confirmedAt: schema.hotlistPicks.confirmedAt })
    .from(schema.hotlistPicks)
    .where(and(eq(schema.hotlistPicks.groupId, groupId), isNotNull(schema.hotlistPicks.confirmedAt)));
  const hotlist = desiredHotlist(
    picks.map((p) => ({ trackUri: `spotify:track:${p.trackId}`, confirmedAt: p.confirmedAt! })),
    now,
  );
  const hl = await ensurePlaylist(userId, groupId, "hotlist", client);
  await applyPlaylist(hl.id, hl.spotifyPlaylistId, hotlist, client);

  // The Sunday Mix playlist appears once the first mix exists, and always holds the latest one.
  const mix = await latestMix(groupId);
  if (mix) {
    const sm = await ensurePlaylist(userId, groupId, "sunday_mix", client);
    await applyPlaylist(sm.id, sm.spotifyPlaylistId, mix.entries.map((e) => `spotify:track:${e.trackId}`), client);
  }
}

/** One person's pass: plays, statuses, playlists, top artists, Hotlist suggestions. */
export async function syncMember(userId: string, groupId: string, now = new Date()) {
  const client = await clientFor(userId);
  const plays = await pullPlays(userId, client);
  await updateStatuses(userId, now);
  await syncPlaylists(userId, groupId, client, now);
  await refreshTopArtists(userId, client, now);
  const suggestions = await suggestHotlist(userId, groupId, client, now);
  return { plays, suggestions };
}

export interface SyncReport {
  users: number;
  plays: number;
  suggestions: number;
  failures: { userId: string; error: string }[];
  quotaExceeded: boolean;
}

/** One pass for every member. Run about every 30 minutes. */
export async function syncAll(now = new Date()): Promise<SyncReport> {
  const members = await db
    .select({ userId: schema.groupMembers.userId, groupId: schema.groupMembers.groupId })
    .from(schema.groupMembers);
  const report: SyncReport = { users: 0, plays: 0, suggestions: 0, failures: [], quotaExceeded: false };
  if (isMixDue(now)) {
    for (const groupId of new Set(members.map((m) => m.groupId))) await buildWeeklyMix(groupId, now);
  }
  for (const m of members) {
    try {
      const r = await syncMember(m.userId, m.groupId, now);
      report.plays += r.plays;
      report.suggestions += r.suggestions;
      report.users++;
    } catch (e) {
      if (e instanceof SpotifyError && e.quotaExceeded) {
        report.quotaExceeded = true;
        break; // The quota is shared across the account; stop and try next run.
      }
      report.failures.push({ userId: m.userId, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return report;
}
