import Link from "next/link";
import { redirect } from "next/navigation";
import { festivalsFor } from "@/lib/festivals";
import { formatDay } from "@/lib/format";
import { currentMember } from "@/lib/member";
import { AppHeader } from "../AppHeader";
import { goingAction } from "./actions";
import { NewFestivalForm } from "./NewFestivalForm";

export const dynamic = "force-dynamic";

export default async function FestivalsPage() {
  const member = await currentMember();
  if (!member) redirect("/");
  const festivals = await festivalsFor(member.group.id, member.userId);

  return (
    <main>
      <AppHeader title={member.group.name} current="/festivals" />
      <p className="muted">Add the festivals you&apos;re going to. Each one shows the acts you already like, the ones your friends rate, and a playlist to get to know the rest.</p>
      {festivals.map((f) => (
        <article key={f.id} className="card">
          <Link href={`/festivals/${f.id}`}>
            <strong>{f.name}</strong>
          </Link>
          <div className="muted">
            {[formatDay(f.startsOn), f.place, `${f.acts} acts`].filter(Boolean).join(" · ")}
          </div>
          <div className="muted">{f.going.length ? `Going: ${f.going.map((g) => (g.userId === member.userId ? "you" : g.name)).join(", ")}` : "Nobody's going yet"}</div>
          <form action={goingAction} style={{ marginTop: 6 }}>
            <input type="hidden" name="festivalId" value={f.id} />
            <input type="hidden" name="going" value={f.imGoing ? "no" : "yes"} />
            <button className={`small ${f.imGoing ? "quiet" : ""}`} type="submit">
              {f.imGoing ? "Not going any more" : "I'm going"}
            </button>
          </form>
        </article>
      ))}
      <h2>Add a festival</h2>
      <NewFestivalForm />
    </main>
  );
}
