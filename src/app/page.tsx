import { eq } from "drizzle-orm";
import Link from "next/link";
import { REACTION_EMOJI, reactionCounts } from "@/lib/domain/feedback";
import { db, schema } from "@/lib/db";
import { DROP_SIZE_LABEL } from "@/lib/domain/size";
import { feedFor } from "@/lib/feed";
import { groupFor } from "@/lib/groups";
import { getSession } from "@/lib/session";
import { demoMode } from "@/lib/spotify/transport";
import { DemoPanel } from "./DemoPanel";
import { AppHeader } from "./AppHeader";
import { DropForm } from "./DropForm";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string; links?: string }> }) {
  const { userId } = await getSession();
  const { error, links } = await searchParams;

  if (!userId) {
    return (
      <main>
        <h1>findmemusic</h1>
        <p>Share music with your mates, with a reason. Whatever they drop lands in your Spotify, and you listen when you like.</p>
        <p>
          <a className="button" href="/api/auth/login">
            {demoMode() ? "Try the demo" : "Sign in with Spotify"}
          </a>
        </p>
        {demoMode() && <p className="muted">Demo mode: Spotify is simulated, and you pick one of four demo friends.</p>}
        {error && <p className="error">Sign-in didn&apos;t work ({error}). Try again.</p>}
      </main>
    );
  }

  const group = await groupFor(userId);
  if (!group) {
    return (
      <main>
        <h1>findmemusic</h1>
        <p>You&apos;re signed in, but not in a group yet. Ask a friend for the invite link.</p>
      </main>
    );
  }

  const [categories, feed] = await Promise.all([
    db
      .select({ id: schema.categories.id, name: schema.categories.name })
      .from(schema.categories)
      .where(eq(schema.categories.groupId, group.id)),
    feedFor(group.id),
  ]);

  return (
    <main>
      <AppHeader title={group.name} current="/" />
      <p className="muted">
        Invite link: <code>/join/{group.inviteCode}</code>. Your picks from others are in the &quot;Crate: To listen&quot;
        playlist in Spotify.
      </p>

      {demoMode() && <DemoPanel userId={userId} />}

      <DropForm categories={categories} defaultLinks={links} />

      <h2>In the Crate</h2>
      {feed.length === 0 && <p className="muted">Nothing yet. Drop the first one.</p>}
      {feed.map((d) => {
        const first = d.items[0];
        const title = d.kind === "album" ? first?.name : d.items.map((i) => i.name).join(", ");
        return (
          <article key={d.id} className="card drop">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {first?.imageUrl ? <img src={first.imageUrl} alt="" /> : <div />}
            <div>
              <div className="size">{DROP_SIZE_LABEL[d.size]}</div>
              <strong>
                <Link href={`/drop/${d.id}`}>{title}</Link>
              </strong>
              <div className="muted">{first?.artistNames.join(", ")}</div>
              <div className="chips">
                {d.categories.map((c) => (
                  <span key={c} className="chip">
                    {c}
                  </span>
                ))}
              </div>
              {d.reasonText && <p style={{ margin: "4px 0" }}>&ldquo;{d.reasonText}&rdquo;</p>}
              {d.voiceNoteId && <audio className="voice-note" controls preload="none" src={`/api/voice/${d.voiceNoteId}`} />}
              <div className="muted">
                From {d.from}
                {d.listened.length > 0 && <> · Listened: {d.listened.join(", ")}</>}
                {d.waiting.length > 0 && <> · Waiting: {d.waiting.join(", ")}</>}
              </div>
              <div className="row muted">
                {reactionCounts(d.reactions).map((c) => (
                  <span key={c.reaction}>
                    {REACTION_EMOJI[c.reaction]} {c.count}
                  </span>
                ))}
                <Link href={`/drop/${d.id}`}>{d.comments ? `💬 ${d.comments}` : "React or comment"}</Link>
              </div>
            </div>
          </article>
        );
      })}
    </main>
  );
}
