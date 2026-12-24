import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { DEMO_ALBUMS, DEMO_FRIENDS, DEMO_TRACKS } from "@/lib/demo/catalogue";
import { fakePlaylistsOf } from "@/lib/demo/fakeSpotify";
import { demoListenAction, demoPlayNewAction, demoResetAction, demoSyncAction } from "./demoActions";

/** Shown only in demo mode: what "your Spotify" holds, links to paste, and buttons to move time on. */
export async function DemoPanel({ userId }: { userId: string }) {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  const friend = DEMO_FRIENDS.find((f) => f.id === user?.spotifyUserId);
  const [toListen] = await db
    .select()
    .from(schema.playlists)
    .where(and(eq(schema.playlists.userId, userId), eq(schema.playlists.kind, "to_listen")));
  const playlist = friend ? fakePlaylistsOf(friend.id).find((p) => p.id === toListen?.spotifyPlaylistId) : undefined;
  const songs = (playlist?.trackIds ?? []).map((id) => DEMO_TRACKS.get(id)?.name ?? id);

  return (
    <section className="card demo">
      <strong>Demo mode.</strong> Spotify is simulated, so nothing here touches a real account.
      <h3>Your Spotify: &quot;Crate: To listen&quot;</h3>
      {songs.length ? (
        <ol>
          {songs.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      ) : (
        <p className="muted">Empty. Nothing from friends is waiting for you.</p>
      )}
      <div className="chips">
        <form action={demoListenAction}>
          <button type="submit" disabled={!songs.length}>
            Pretend I played these
          </button>
        </form>
        <form action={demoSyncAction}>
          <button className="quiet" type="submit">
            Run the sync now
          </button>
        </form>
      </div>
      <p className="muted">The real app checks Spotify every 30 minutes. These buttons skip the wait.</p>
      <details>
        <summary>Links to paste into a drop</summary>
        <ul className="demo-links">
          {DEMO_ALBUMS.map((a) => (
            <li key={a.id}>
              {a.artistName}, <em>{a.name}</em>: <code>https://open.spotify.com/album/{a.id}</code>
              <ul>
                {a.trackIds.map((id) => (
                  <li key={id}>
                    {DEMO_TRACKS.get(id)!.name}: <code>https://open.spotify.com/track/{id}</code>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </details>
      <form action={demoResetAction} style={{ marginTop: 8 }}>
        <button className="small quiet" type="submit">
          Start the demo again from scratch
        </button>
      </form>
    </section>
  );
}

/** Demo box on the Hotlist page: your simulated Hotlist playlist, and a way to "find" new music. */
export async function DemoHotlistPanel({ userId }: { userId: string }) {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  const friend = DEMO_FRIENDS.find((f) => f.id === user?.spotifyUserId);
  const [row] = await db
    .select()
    .from(schema.playlists)
    .where(and(eq(schema.playlists.userId, userId), eq(schema.playlists.kind, "hotlist")));
  const playlist = friend ? fakePlaylistsOf(friend.id).find((p) => p.id === row?.spotifyPlaylistId) : undefined;
  const songs = (playlist?.trackIds ?? []).map((id) => DEMO_TRACKS.get(id)?.name ?? id);
  return (
    <section className="card demo">
      <strong>Demo mode.</strong>
      <h3>Your Spotify: &quot;Crate: Hotlist&quot;</h3>
      {songs.length ? (
        <ol>
          {songs.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      ) : (
        <p className="muted">Empty for now.</p>
      )}
      <div className="chips">
        <form action={demoPlayNewAction}>
          <button type="submit">Find something new and play it a few times</button>
        </form>
        <form action={demoSyncAction}>
          <button className="quiet" type="submit">
            Run the sync now
          </button>
        </form>
      </div>
      <p className="muted">After you share a find, the next sync adds it to everyone&apos;s Hotlist playlist.</p>
    </section>
  );
}
