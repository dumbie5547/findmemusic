import { redirect } from "next/navigation";
import { hotlistFor } from "@/lib/hotlist";
import { currentMember } from "@/lib/member";
import { demoMode } from "@/lib/spotify/transport";
import { AppHeader } from "../AppHeader";
import { DemoHotlistPanel } from "../DemoPanel";
import { dismissPickAction, sharePickAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function HotlistPage() {
  const member = await currentMember();
  if (!member) redirect("/");
  const { suggestions, picks } = await hotlistFor(member.group.id, member.userId);

  return (
    <main>
      <AppHeader title={member.group.name} current="/hotlist" />
      <p className="muted">
        New music people in the group have found lately. It&apos;s in everyone&apos;s &quot;Crate: Hotlist&quot; playlist
        in Spotify, and songs fall off after 4 weeks.
      </p>

      {demoMode() && <DemoHotlistPanel userId={member.userId} />}

      {suggestions.length > 0 && (
        <>
          <h2>New to you lately</h2>
          <p className="muted">Spotted from your plays. Only you can see these until you share one.</p>
          {suggestions.map((s) => (
            <article key={s.id} className="card">
              <div className="track">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {s.track?.imageUrl ? <img src={s.track.imageUrl} alt="" /> : <div />}
                <div>
                  <strong>{s.track?.name ?? s.trackId}</strong>
                  <div className="muted">
                    {s.track?.artistNames.join(", ")} · played {(s.extra as { plays?: number } | null)?.plays ?? "a few"} times this week
                  </div>
                </div>
              </div>
              <form action={sharePickAction}>
                <input type="hidden" name="pickId" value={s.id} />
                <input type="text" name="reason" placeholder="Why it's good (optional)" aria-label="Why it's good" />
                <div className="row" style={{ marginTop: 8 }}>
                  <button className="small" type="submit">
                    Add to the Hotlist
                  </button>
                  <button className="small quiet" type="submit" formAction={dismissPickAction}>
                    Not this one
                  </button>
                </div>
              </form>
            </article>
          ))}
        </>
      )}

      <h2>The Hotlist</h2>
      {picks.length === 0 && <p className="muted">Nothing yet. When the app spots something new in your plays, it&apos;ll ask here.</p>}
      {picks.map((p) => (
        <article key={p.id} className="card track">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.track?.imageUrl ? <img src={p.track.imageUrl} alt="" /> : <div />}
          <div>
            <strong>{p.track?.name ?? p.trackId}</strong>
            <div className="muted">{p.track?.artistNames.join(", ")}</div>
            {p.reason && <div>&ldquo;{p.reason}&rdquo;</div>}
            <div className="muted">Found by {p.fromId === member.userId ? "you" : p.from}</div>
          </div>
        </article>
      ))}
    </main>
  );
}
