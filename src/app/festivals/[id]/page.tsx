import { notFound, redirect } from "next/navigation";
import { festivalView } from "@/lib/festivals";
import { formatDay } from "@/lib/format";
import { currentMember } from "@/lib/member";
import { AppHeader } from "../../AppHeader";
import { addActsAction, festivalPlaylistAction, goingAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function FestivalPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await currentMember();
  if (!member) redirect("/");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const v = await festivalView(id, member.userId);
  if (!v) notFound();
  const hidden = <input type="hidden" name="festivalId" value={id} />;
  const unmatched = v.rest.filter((r) => !r.matched);

  return (
    <main>
      <AppHeader title={member.group.name} current="/festivals" />
      <h2 style={{ marginTop: 12 }}>{v.festival.name}</h2>
      <div className="muted">{[formatDay(v.festival.startsOn), v.festival.place].filter(Boolean).join(" · ")}</div>
      <p className="muted">Going: {v.going.length ? v.going.join(", ") : "nobody yet"}</p>
      <div className="row">
        <form action={goingAction}>
          {hidden}
          <input type="hidden" name="going" value={v.imGoing ? "no" : "yes"} />
          <button className={`small ${v.imGoing ? "quiet" : ""}`} type="submit">
            {v.imGoing ? "Not going any more" : "I'm going"}
          </button>
        </form>
        <form action={festivalPlaylistAction}>
          {hidden}
          <button className="small" type="submit">
            {v.hasPlaylist ? "Refresh my lineup playlist" : "Put a lineup playlist in my Spotify"}
          </button>
        </form>
      </div>
      <p className="muted">The playlist has two songs from each act you don&apos;t know yet, starting with the ones your friends rate.</p>

      <h2>Acts you already like</h2>
      {v.yours.length ? (
        <ul className="plain">
          {v.yours.map((a) => (
            <li key={a.name}>{a.name}</li>
          ))}
        </ul>
      ) : (
        <p className="muted">None yet from your plays. That changes as the app sees what you listen to.</p>
      )}

      <h2>Your friends rate these</h2>
      {v.friends.length ? (
        <ul className="plain">
          {v.friends.map((a) => (
            <li key={a.name}>
              <strong>{a.name}</strong> <span className="muted">· {a.fans.join(", ")}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nobody in the group has played these acts yet.</p>
      )}

      <h2>New to all of you</h2>
      <ul className="plain">
        {v.rest
          .filter((r) => r.matched)
          .map((a) => (
            <li key={a.name}>{a.name}</li>
          ))}
      </ul>
      {unmatched.length > 0 && (
        <p className="muted">Couldn&apos;t find on Spotify (check the spelling): {unmatched.map((u) => u.name).join(", ")}</p>
      )}

      <details>
        <summary>Add more acts</summary>
        <form action={addActsAction} className="card">
          {hidden}
          <textarea name="lineup" placeholder="One act per line, or separated by commas" required />
          <button className="small" type="submit">
            Add to the lineup
          </button>
        </form>
      </details>
    </main>
  );
}
