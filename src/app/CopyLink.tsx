"use client";

import { useState } from "react";

/** The group's invite link with a copy button (or the phone's share sheet where there is one). */
export function CopyLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: "Join our Crate", url });
      else {
        await navigator.clipboard.writeText(url);
        setDone(true);
      }
    } catch {
      /* The person closed the share sheet. */
    }
  }
  return (
    <span className="row">
      <code className="invite">{url}</code>
      <button type="button" className="small quiet" onClick={share}>
        {done ? "Copied" : "Share invite"}
      </button>
    </span>
  );
}
