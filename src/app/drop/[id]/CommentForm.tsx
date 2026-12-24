"use client";

import { useActionState } from "react";
import { VoiceRecorder } from "../../VoiceRecorder";
import { commentAction, type CommentState } from "./actions";

export function CommentForm({ recommendationId }: { recommendationId: string }) {
  const [state, action, pending] = useActionState<CommentState, FormData>(commentAction, {});
  return (
    <form action={action} className="card">
      <input type="hidden" name="recommendationId" value={recommendationId} />
      <label htmlFor="comment">Say something</label>
      <textarea id="comment" name="comment" placeholder="What did you think? Favourite bit?" />
      <VoiceRecorder resetKey={state.okAt} />
      <button type="submit" className="small" disabled={pending}>
        {pending ? "Sending…" : "Send"}
      </button>
      {state.error && <p className="error">{state.error}</p>}
    </form>
  );
}
