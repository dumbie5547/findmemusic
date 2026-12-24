import { notFound, redirect } from "next/navigation";
import { REACTION_EMOJI, REACTION_LABEL, REACTIONS } from "@/lib/domain/feedback";
import { DROP_SIZE_LABEL } from "@/lib/domain/size";
import { dropDetail } from "@/lib/feedback";
import { currentMember } from "@/lib/member";
import { spotifyUrl } from "@/lib/spotify/links";
import { demoMode } from "@/lib/spotify/transport";
import { AppHeader } from "../../AppHeader";
import { CommentForm } from "./CommentForm";
import { favouriteAction, heardBeforeAction, listenedAction, reactAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function DropPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await currentMember();
  if (!member) redirect("/");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await dropDetail(member.userId, id);
  if (!d) notFound();
  const first = d.items[0];
  const title = d.rec.kind === "album" ? first?.name : d.items.map((i) => i.name).join(", ");
  const hidden = <input type="hidden" name="recommendationId" value={d.rec.id} />;

  return (
    <main>
      <AppHeader title={member.group.name} current="/" />
      <article className="card drop">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {first?.imageUrl ? <img src={first.imageUrl} alt="" /> : <div />}
        <div>
          <div className="size">{DROP_SIZE_LABEL[d.size]}</div>
          <strong>{title}</strong>
          <div className="muted">{first?.artistNames.join(", ")}</div>
          <div className="chips">
            {d.categories.map((c) => (
              <span key={c} className="chip">
                {c}
              </span>
            ))}
          </div>
          {d.rec.reasonText && <p style={{ margin: "4px 0" }}>&ldquo;{d.rec.reasonText}&rdquo;</p>}
          {d.rec.voiceNoteId && <audio className="voice-note" controls preload="none" src={`/api/voice/${d.rec.voiceNoteId}`} />}
          <div className="muted">From {d.isMine ? "you" : d.from}</div>
          {first && !demoMode() && (
            <a href={spotifyUrl({ kind: first.kind, id: first.spotifyId })} target="_blank" rel="noreferrer">
              Open in Spotify
            </a>
          )}
        </div>
      </article>

      <h2>Who&apos;s listened</h2>
      <ul className="plain">
        {d.recipients.map((r) => (
          <li key={r.userId}>
            {r.userId === member.userId ? "You" : r.name}:{" "}
            {r.status === "listened" ? (r.detectedBy === "manual" ? "listened (ticked)" : "listened") : r.status === "later" ? "saved for later" : "not yet"}
            {r.heardBefore ? ", had heard it before" : ""}
          </li>
        ))}
      </ul>
      {d.me && (
        <div className="row">
          {d.me.status !== "listened" && (
            <form action={listenedAction}>
              {hidden}
              <button className="small quiet" type="submit" title="For when Spotify didn't catch it, like a listen on another app">
                I&apos;ve listened
              </button>
            </form>
          )}
          <form action={heardBeforeAction}>
            {hidden}
            <input type="hidden" name="heardBefore" value={d.me.heardBefore ? "no" : "yes"} />
            <button className="small quiet" type="submit">
              {d.me.heardBefore ? "Actually, it was new to me" : "I'd heard it before"}
            </button>
          </form>
        </div>
      )}

      {!d.isMine && (
        <>
          <h2>Your reaction</h2>
          <div className="row">
            {REACTIONS.map((r) => (
              <form key={r} action={reactAction}>
                {hidden}
                <input type="hidden" name="reaction" value={d.myReaction === r ? "none" : r} />
                <button className={`small ${d.myReaction === r ? "" : "quiet"}`} type="submit" aria-pressed={d.myReaction === r}>
                  {REACTION_EMOJI[r]} {REACTION_LABEL[r]}
                </button>
              </form>
            ))}
          </div>
          {d.tracks.length > 1 && (
            <form action={favouriteAction} className="row" style={{ marginTop: 8 }}>
              {hidden}
              <label htmlFor="fav" style={{ margin: 0 }}>
                Favourite track
              </label>
              <select id="fav" name="trackId" key={d.myFavourite ?? "none"} defaultValue={d.myFavourite ?? ""}>
                <option value="">None picked</option>
                {d.tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button className="small quiet" type="submit">
                Save
              </button>
            </form>
          )}
        </>
      )}

      {d.reactions.length > 0 && (
        <>
          <h2>Reactions</h2>
          <ul className="plain">
            {d.reactions.map((r, i) => (
              <li key={i}>
                {REACTION_EMOJI[r.reaction]} {r.name}: {REACTION_LABEL[r.reaction].toLowerCase()}
                {r.favourite && <>, favourite track &ldquo;{r.favourite}&rdquo;</>}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>Chat</h2>
      {d.comments.length === 0 && <p className="muted">No comments yet.</p>}
      {d.comments.map((c) => (
        <div key={c.id} className="card">
          <strong>{c.name}</strong>
          {c.comment && <p style={{ margin: "4px 0", whiteSpace: "pre-wrap" }}>{c.comment}</p>}
          {c.voiceNoteId && <audio className="voice-note" controls preload="none" src={`/api/voice/${c.voiceNoteId}`} />}
        </div>
      ))}
      <CommentForm recommendationId={d.rec.id} />
    </main>
  );
}
