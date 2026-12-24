"use client";

import { useActionState, useEffect, useRef } from "react";
import { dropAction, type DropFormState } from "./actions";
import { VoiceRecorder } from "./VoiceRecorder";

export function DropForm({ categories, defaultLinks }: { categories: { id: string; name: string }[]; defaultLinks?: string }) {
  const [state, action, pending] = useActionState<DropFormState, FormData>(dropAction, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="card">
      <label htmlFor="links">Drop something</label>
      <textarea
        id="links"
        name="links"
        defaultValue={defaultLinks}
        required
        placeholder="Paste a Spotify link to an album, a song, or up to 5 songs by one artist (one per line)"
      />
      <label>Why?</label>
      <div className="chips">
        {categories.map((c) => (
          <label key={c.id} className="chip" style={{ fontWeight: 400, margin: 0 }}>
            <input type="checkbox" name="category" value={c.id} />
            {c.name}
          </label>
        ))}
      </div>
      <input type="text" name="reason" placeholder="A line on why (or pick a category, or record a voice note)" />
      <VoiceRecorder resetKey={state.okAt} />
      <p>
        <button type="submit" disabled={pending}>
          {pending ? "Dropping…" : "Drop it in the Crate"}
        </button>
      </p>
      {state.error && <p className="error">{state.error}</p>}
      {state.ok && <p className="muted">In the Crate. It&apos;ll show up in everyone&apos;s To listen playlist shortly.</p>}
    </form>
  );
}
