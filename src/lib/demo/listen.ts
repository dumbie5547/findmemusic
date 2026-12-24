import { and, eq } from "drizzle-orm";
import { db, schema } from "../db";
import { DEMO_ALBUMS, DEMO_FRIENDS } from "./catalogue";
import { fakePlaylistsOf, fakePlay } from "./fakeSpotify";

/** Demo only: pretend this person played everything in their "Crate: To listen" playlist. */
export async function playToListen(userId: string) {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  const friend = DEMO_FRIENDS.find((f) => f.id === user?.spotifyUserId);
  if (!friend) throw new Error("Only demo friends can use this.");
  const [row] = await db
    .select()
    .from(schema.playlists)
    .where(and(eq(schema.playlists.userId, userId), eq(schema.playlists.kind, "to_listen")));
  const playlist = fakePlaylistsOf(friend.id).find((p) => p.id === row?.spotifyPlaylistId);
  if (playlist?.trackIds.length) fakePlay(friend.id, playlist.trackIds);
  return playlist?.trackIds.length ?? 0;
}

/**
 * Demo only: this person discovers an artist nobody has shared yet and plays them a few times,
 * so the next sync has something new to suggest for the Hotlist.
 */
export async function playSomethingNew(userId: string) {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  const friend = DEMO_FRIENDS.find((f) => f.id === user?.spotifyUserId);
  if (!friend) throw new Error("Only demo friends can use this.");
  const heard = await db.select({ artistIds: schema.listeningEvents.artistIds }).from(schema.listeningEvents).where(eq(schema.listeningEvents.userId, userId));
  const shared = await db.select({ artistIds: schema.spotifyItems.artistIds }).from(schema.spotifyItems);
  const picked = await db.select({ artistId: schema.hotlistPicks.artistId }).from(schema.hotlistPicks);
  const skip = new Set([...heard.flatMap((h) => h.artistIds), ...shared.flatMap((s) => s.artistIds), ...picked.map((p) => p.artistId)]);
  const album = DEMO_ALBUMS.find((a) => !skip.has(a.artistId));
  if (!album) return null;
  const [first, second] = album.trackIds;
  fakePlay(friend.id, [first, second, first]);
  return album.artistName;
}
