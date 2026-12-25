/**
 * The message for "Tell the group": a nudge for the group chat when you drop something, in your
 * own voice. No counts, no "you haven't listened yet".
 */
export function dropShareText(d: { title: string; artist?: string; reason?: string | null; categories: string[] }): string {
  const what = d.artist && d.artist !== d.title ? `${d.title} by ${d.artist}` : d.title;
  const why = d.reason?.trim() ? `: "${d.reason.trim()}"` : d.categories.length ? ` (${d.categories[0]})` : "";
  return `Just dropped ${what} in the Crate${why}. It's in your "Crate: To listen" playlist.`;
}
