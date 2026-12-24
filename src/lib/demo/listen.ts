import { and, eq } from "drizzle-orm";
import { db, schema } from "../db";
import { DEMO_FRIENDS } from "./catalogue";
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
