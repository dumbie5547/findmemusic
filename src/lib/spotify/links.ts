export type SpotifyKind = "track" | "album" | "artist";

export interface SpotifyRef {
  kind: SpotifyKind;
  id: string;
}

const ID = /^[A-Za-z0-9]{22}$/;
const KINDS: readonly SpotifyKind[] = ["track", "album", "artist"];

/**
 * Parses a Spotify link or URI into its kind and id.
 * Accepts https://open.spotify.com/{kind}/{id}?si=..., locale-prefixed links
 * (open.spotify.com/intl-en/track/...), and spotify:{kind}:{id} URIs.
 * Returns null for anything else, including playlists and shortened spotify.link URLs.
 */
export function parseSpotifyLink(input: string): SpotifyRef | null {
  const text = input.trim();

  const uri = /^spotify:(track|album|artist):([A-Za-z0-9]+)$/.exec(text);
  if (uri) return ID.test(uri[2]) ? { kind: uri[1] as SpotifyKind, id: uri[2] } : null;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.hostname !== "open.spotify.com") return null;

  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0]?.startsWith("intl-")) parts.shift();
  const [kind, id] = parts;
  if (!KINDS.includes(kind as SpotifyKind) || !id || !ID.test(id)) return null;
  return { kind: kind as SpotifyKind, id };
}

export function spotifyUri(ref: SpotifyRef): string {
  return `spotify:${ref.kind}:${ref.id}`;
}

export function spotifyUrl(ref: SpotifyRef): string {
  return `https://open.spotify.com/${ref.kind}/${ref.id}`;
}
