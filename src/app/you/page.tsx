import { eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { compareWith, groupmates } from "@/lib/compare";
import { db, schema } from "@/lib/db";
import { currentMember } from "@/lib/member";
import { spotifyUrl } from "@/lib/spotify/links";
import { AppHeader } from "../AppHeader";
import { areaAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function YouPage({ searchParams }: { searchParams: Promise<{ with?: string }> }) {
  const member = await currentMember();
  if (!member) redirect("/");
  const { with: withId } = await searchParams;
  const [[me], mates] = await Promise.all([db.select().from(schema.users).where(eq(schema.users.id, member.userId)), groupmates(member.userId, member.group.id)]);
  const otherId = withId ?? mates[0]?.id;
  const c = otherId ? await compareWith(member.userId, otherId) : null;

  return (
    <main>
      <AppHeader title={member.group.name} current="/you" />

      <h2>Compare your listening</h2>
      <p className="muted">From what the app has seen you play since you joined. It gets better week by week.</p>
      <div className="chips">
        {mates.map((m) => (
          <Link key={m.id} href={`/you?with=${m.id}`} className="chip" aria-current={m.id === otherId ? "true" : undefined}>
            {m.name}
          </Link>
        ))}
      </div>
      {c && (
        <>
          <h3>You play, {c.other} never has</h3>
          {c.onlyMine.length ? (
            <ul className="plain">
              {c.onlyMine.map((a) => (
                <li key={a.artistId}>
                  <strong>{a.name}</strong> <span className="muted">· {a.plays} plays</span>{" "}
                  {a.trackId && (
                    <Link className="button small quiet" href={`/?links=${encodeURIComponent(spotifyUrl({ kind: "track", id: a.trackId }))}#links`}>
                      Drop {a.trackName ? `“${a.trackName}”` : "a song"}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing yet.</p>
          )}
          <h3>{c.other} plays, you never have</h3>
          {c.onlyTheirs.length ? (
            <ul className="plain">
              {c.onlyTheirs.map((a) => (
                <li key={a.artistId}>
                  <strong>{a.name}</strong> <span className="muted">· {a.plays} plays</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing yet.</p>
          )}
          {c.shared.length > 0 && (
            <>
              <h3>You both play</h3>
              <p>{c.shared.map((a) => a.name).join(", ")}</p>
            </>
          )}
        </>
      )}

      <h2>Your area</h2>
      <p className="muted">For suggesting gigs near you, which comes later once the app knows your taste. Only the group sees it.</p>
      <form action={areaAction} className="card">
        <label htmlFor="homeArea">Town or postcode area</label>
        <input id="homeArea" type="text" name="homeArea" defaultValue={me?.homeArea ?? ""} placeholder="Bristol" />
        <label htmlFor="radius">How far you&apos;d travel for a gig (km)</label>
        <input id="radius" type="number" name="radius" min={1} max={500} defaultValue={me?.gigRadiusKm ?? 30} />
        <p>
          <button className="small" type="submit">
            Save
          </button>
        </p>
      </form>
    </main>
  );
}
