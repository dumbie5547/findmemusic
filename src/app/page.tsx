import { and, count, eq } from "drizzle-orm";
import { headers } from "next/headers";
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
import { CopyLink } from "./CopyLink";
import { ShareDrop } from "./ShareDrop";
import { catchUp } from "@/lib/activity";
import { dropShareText } from "@/lib/domain/share";
import { DropForm } from "./DropForm";

const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; links?: string; invite?: string; welcome?: string }>;
}) {
  const { userId } = await getSession();
  const { error, links, invite, welcome } = await searchParams;

  if (!userId) {
    return (
      <main>
        <h1>findmemusic</h1>
        <p>Share music with your mates, with a reason. Whatever they drop lands in your Spotify, and you listen when you like.</p>
        <ul className="landing">
          <li><strong>Drop an album or a few songs</strong> with a line on why, a category, or a voice note.</li>
          <li><strong>It lands in your Spotify</strong> as &quot;Crate: To listen&quot;. Play it there and the app notices.</li>
          <li><strong>No streaks, no quota.</strong> One drop a month still counts. Unplayed ones move quietly to Later.</li>
        </ul>
        <p>
          <a className="button" href="/api/auth/login">
            {demoMode() ? "Try the demo" : "Sign in with Spotify"}
          </a>
        </p>
        {demoMode() && <p className="muted">Demo mode: Spotify is simulated, and you pick one of four demo friends.</p>}
        {error && (
          <p className="error">
            {error === "not_on_list"
              ? "Spotify said no: your account isn't on the app's list yet. Ask whoever runs the group to add the email of your Spotify account, then try again."
              : error === "access_denied"
                ? "You didn't allow access in Spotify. The app needs it to make your playlists. Try again when you're ready."
                : `Sign-in didn't work (${error}). Try again.`}
          </p>
        )}
      </main>
    );
  }

  const group = await groupFor(userId);
  if (!group) {
    return (
      <main>
        <h1>findmemusic</h1>
        {invite === "invalid" ? (
          <p>That invite link didn&apos;t work. It may be mistyped, or from another group. Ask whoever sent it for the link again.</p>
        ) : (
          <p>You&apos;re signed in, but not in a group yet. Ask a friend for the invite link.</p>
        )}
        <form action="/api/auth/logout" method="post">
          <button className="quiet small" type="submit">
            Sign out
          </button>
        </form>
      </main>
    );
  }

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const inviteUrl = `${proto}://${host}/join/${group.inviteCode}`;
  const [me] = await db
    .select({ joinedAt: schema.groupMembers.joinedAt })
    .from(schema.groupMembers)
    .where(and(eq(schema.groupMembers.userId, userId), eq(schema.groupMembers.groupId, group.id)));
  const [{ mine }] = await db.select({ mine: count() }).from(schema.recommendations).where(eq(schema.recommendations.fromUserId, userId));
  const isNew = welcome === "1" || (mine === 0 && !!me && Date.now() - me.joinedAt.getTime() < 14 * 24 * 60 * 60 * 1000);

  const [categories, feed, news] = await Promise.all([
    db
      .select({ id: schema.categories.id, name: schema.categories.name })
      .from(schema.categories)
      .where(eq(schema.categories.groupId, group.id)),
    feedFor(group.id),
    catchUp(userId, group.id),
  ]);

  return (
    <main>
      <AppHeader title={group.name} current="/" />
      {isNew && (
        <section className="card welcome">
          <strong>Welcome to the Crate.</strong>
          <ol>
            <li>What friends drop lands in a &quot;Crate: To listen&quot; playlist in your Spotify. Play it whenever suits.</li>
            <li>The app notices what you&apos;ve played, so there&apos;s nothing to tick off. Unplayed drops move to Later after 4 weeks.</li>
            <li>Drop something back: a song, a few songs or an album, with a reason.</li>
          </ol>
          <p className="muted">No quotas, no streaks. One drop a month is fine.</p>
        </section>
      )}
      <p className="muted">Picks from others are in the &quot;Crate: To listen&quot; playlist in your Spotify.</p>

      {news && (
        <section className="card news">
          <strong>Since you were last here</strong>
          <ul>
            {news.newDrops > 0 && (
              <li>
                {news.newDrops === 1 ? "A new drop" : `${news.newDrops} new drops`} from {andList(news.newFrom)}, waiting in your Spotify.
              </li>
            )}
            {news.onYours.map((o) => (
              <li key={o.dropId}>
                <Link href={`/drop/${o.dropId}`}>{o.title}</Link>:{" "}
                {[
                  o.loved.length ? `${andList(o.loved)} loved it` : "",
                  o.liked.length ? `${andList(o.liked)} liked it` : "",
                  o.commented.length ? `${andList(o.commented)} said something` : "",
                ]
                  .filter(Boolean)
                  .join(", ")}
              </li>
            ))}
          </ul>
        </section>
      )}

      {demoMode() && <DemoPanel userId={userId} />}

      {(new Date().getUTCMonth() === 11 || demoMode()) && (
        <Link href="/story" className="card story-teaser">
          <strong>Our {new Date().getUTCFullYear()} in music →</strong>
          <span className="muted">Who introduced whom to what, the most loved drop, and the one that stuck.</span>
        </Link>
      )}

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
                {d.fromId === userId && (
                  <ShareDrop
                    text={dropShareText({ title: title ?? "", artist: first?.artistNames[0], reason: d.reasonText, categories: d.categories })}
                    path={`/drop/${d.id}`}
                  />
                )}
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
      <h2>Invite a friend</h2>
      <p className="muted">Anyone with this link can join the group. Spotify also needs their email added to the app (up to 5 people).</p>
      <CopyLink url={inviteUrl} />
    </main>
  );
}
