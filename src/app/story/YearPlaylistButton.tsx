"use client";

import { useActionState } from "react";
import { yearPlaylistAction, type YearPlaylistState } from "./actions";

/** Puts the year's drops, best loved first, into a playlist in your own Spotify. */
export function YearPlaylistButton({ year }: { year: number }) {
  const [state, action, pending] = useActionState<YearPlaylistState, FormData>(yearPlaylistAction, {});
  return (
    <form action={action} onClick={(e) => e.stopPropagation()} className="story-playlist">
      <input type="hidden" name="year" value={year} />
      <button type="submit" disabled={pending}>
        {pending ? "Making it…" : state.done ? "Refresh the playlist" : `Make our ${year} playlist`}
      </button>
      <p className="story-small" aria-live="polite">
        {state.done
          ? `Done: ${state.done} tracks in "Crate: Our ${year}" in your Spotify.`
          : state.error ?? "The year's drops, best loved first, in your own Spotify."}
      </p>
    </form>
  );
}
