"use client";

import { useState } from "react";

/** "Tell the group": opens the phone's share sheet (WhatsApp and so on), or copies the message. */
export function ShareDrop({ text, path }: { text: string; path: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = `${location.origin}${path}`;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setCopied(true);
      }
    } catch {
      /* The person closed the share sheet. */
    }
  }
  return (
    <button type="button" className="small quiet" onClick={share}>
      {copied ? "Copied" : "Tell the group"}
    </button>
  );
}
