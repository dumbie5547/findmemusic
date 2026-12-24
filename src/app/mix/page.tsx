import Link from "next/link";
import { redirect } from "next/navigation";
import { currentMember } from "@/lib/member";
import { demoMode } from "@/lib/spotify/transport";
import { mixesFor, type MixRecap } from "@/lib/sundayMix";
import { AppHeader } from "../AppHeader";
import { demoBuildMixAction } from "../demoActions";

export const dynamic = "force-dynamic";

const weekName = (monday: string) =>
  `Week of ${new Date(`${monday}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function recapLine(r: MixRecap) {
  if (r.drops === 0 && r.finds === 0) return "A quiet week. Nothing new was shared, and that's fine.";
  const drops = r.drops ? `${plural(r.drops, "drop")} from ${andList(r.sharers)}` : "No drops";
  return `${drops}. ${plural(r.listens, "listen")} and ${plural(r.finds, "Hotlist find")} this week.`;
}

export default async function MixPage() {
  const member = await currentMember();
  if (!member) redirect("/");
  const mixes = await mixesFor(member.group.id);

  return (
    <main>
      <AppHeader title={member.group.name} current="/mix" />
      <p className="muted">
        Every Sunday at 6pm the week&apos;s best-loved drops and Hotlist finds become one playlist, &quot;Crate: Sunday
        Mix&quot;, in everyone&apos;s Spotify. Nobody has to add anything.
      </p>
      {demoMode() && (
        <section className="card demo">
          <strong>Demo mode.</strong> No need to wait for Sunday.
          <form action={demoBuildMixAction} style={{ marginTop: 8 }}>
            <button type="submit">Make this week&apos;s mix now</button>
          </form>
        </section>
      )}
      {mixes.length === 0 && <p className="muted">The first mix arrives on Sunday evening.</p>}
      {mixes.map((m, i) => (
        <section key={m.weekStart}>
          <h2>{i === 0 ? "This week's mix" : weekName(m.weekStart)}</h2>
          {i === 0 && <p className="muted">{weekName(m.weekStart)}</p>}
          <p>{recapLine(m.recap)}</p>
          {m.recap.top && (
            <p>
              Most loved:{" "}
              <Link href={`/drop/${m.recap.top.dropId}`}>
                <strong>{m.recap.top.title}</strong>
              </Link>{" "}
              from {m.recap.top.from}
              {m.recap.top.loved > 0 && <> ({plural(m.recap.top.loved, "person", "people")} loved it)</>}.
            </p>
          )}
          <ol className="mix">
            {m.tracks.map((t) => (
              <li key={t.trackId}>
                <strong>{t.track?.name ?? "Unknown track"}</strong> <span className="muted">{t.track?.artistNames.join(", ")}</span>
                <div className="muted">
                  {t.source === "drop" ? (
                    <Link href={`/drop/${t.dropId}`}>Dropped by {t.from}</Link>
                  ) : (
                    <Link href="/hotlist">Hotlist find from {t.from}</Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </main>
  );
}
