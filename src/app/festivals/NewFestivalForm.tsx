"use client";

import { useActionState } from "react";
import { createFestivalAction, type FestivalFormState } from "./actions";

export function NewFestivalForm() {
  const [state, action, pending] = useActionState<FestivalFormState, FormData>(createFestivalAction, {});
  return (
    <form action={action} className="card">
      <label htmlFor="fname">Festival</label>
      <input id="fname" type="text" name="name" required placeholder="Green Man 2027" />
      <div className="row">
        <div style={{ flex: 1 }}>
          <label htmlFor="startsOn">First day</label>
          <input id="startsOn" type="date" name="startsOn" />
        </div>
        <div style={{ flex: 2 }}>
          <label htmlFor="place">Where</label>
          <input id="place" type="text" name="place" placeholder="Brecon Beacons" />
        </div>
      </div>
      <label htmlFor="lineup">Lineup</label>
      <textarea id="lineup" name="lineup" placeholder="Paste the lineup: one act per line, or separated by commas. You can add more later." />
      <button type="submit" disabled={pending}>
        {pending ? "Matching the lineup to Spotify…" : "Add festival"}
      </button>
      {state.error && <p className="error">{state.error}</p>}
    </form>
  );
}
