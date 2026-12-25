/**
 * Thin Spotify Web API client. Only endpoints available to Personal-tier apps
 * (as of the February 2026 changes) are used: no batch "get several", no /users/{id},
 * no recommendations. See the plan doc's Spotify section.
 */
import { SPOTIFY_API as API, spotifyFetch } from "./transport";

export class SpotifyError extends Error {
  constructor(
    public status: number,
    public reason: string | undefined,
    message: string,
  ) {
    super(message);
  }
  /** 429 with reason QUOTA_EXCEEDED means the shared quota is spent, not a short rate limit. */
  get quotaExceeded() {
    return this.status === 429 && this.reason === "QUOTA_EXCEEDED";
  }
}

export class SpotifyClient {
  constructor(private accessToken: string) {}

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await spotifyFetch(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.accessToken}`, "Content-Type": "application/json", ...init.headers },
    });
    if (res.status === 204) return undefined as T;
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new SpotifyError(res.status, body?.error?.reason ?? body?.reason, JSON.stringify(body));
    return body as T;
  }

  me() {
    return this.call<{ id: string; display_name: string | null; images?: { url: string }[] }>("/me");
  }

  track(id: string) {
    return this.call<SpotifyTrack>(`/tracks/${id}`);
  }

  album(id: string) {
    return this.call<SpotifyAlbum>(`/albums/${id}`);
  }

  artistAlbums(id: string) {
    return this.call<{ items: { id: string; name: string }[] }>(`/artists/${id}/albums?include_groups=album,single&limit=20`);
  }

  /** Spotify caps search at 10 results per request for Personal-tier apps. */
  search(q: string, type: "track" | "album" | "artist") {
    const params = new URLSearchParams({ q, type, limit: "10" });
    return this.call<{
      tracks?: { items: SpotifyTrack[] };
      albums?: { items: SpotifyAlbum[] };
      artists?: { items: { id: string; name: string; images?: { url: string }[] }[] };
    }>(`/search?${params}`);
  }

  recentlyPlayed(afterMs?: number) {
    const params = new URLSearchParams({ limit: "50" });
    if (afterMs) params.set("after", String(afterMs));
    return this.call<{ items: { played_at: string; track: SpotifyTrack }[] }>(`/me/player/recently-played?${params}`);
  }

  topItems(type: "artists" | "tracks", timeRange: "short_term" | "medium_term" | "long_term") {
    return this.call<{ items: { id: string }[] }>(`/me/top/${type}?time_range=${timeRange}&limit=50`);
  }

  /** The first 50 of the user's playlists: enough to find one the app made. */
  myPlaylists() {
    return this.call<{ items: ({ id: string; name: string } | null)[] }>("/me/playlists?limit=50");
  }

  createPlaylist(name: string, description: string) {
    return this.call<{ id: string }>("/me/playlists", {
      method: "POST",
      body: JSON.stringify({ name, description, public: false }),
    });
  }

  async playlistItemUris(playlistId: string): Promise<string[]> {
    const uris: string[] = [];
    let path: string | null = `/playlists/${playlistId}/items?limit=100`;
    while (path) {
      const page: { items: { item?: { uri: string }; track?: { uri: string } }[]; next: string | null } =
        await this.call(path);
      for (const i of page.items) {
        const uri = i.item?.uri ?? i.track?.uri;
        if (uri) uris.push(uri);
      }
      path = page.next ? page.next.replace(API, "") : null;
    }
    return uris;
  }

  async addItems(playlistId: string, uris: string[]) {
    for (let i = 0; i < uris.length; i += 100) {
      await this.call(`/playlists/${playlistId}/items`, {
        method: "POST",
        body: JSON.stringify({ uris: uris.slice(i, i + 100) }),
      });
    }
  }

  async removeItems(playlistId: string, uris: string[]) {
    for (let i = 0; i < uris.length; i += 100) {
      await this.call(`/playlists/${playlistId}/items`, {
        method: "DELETE",
        body: JSON.stringify({ items: uris.slice(i, i + 100).map((uri) => ({ uri })) }),
      });
    }
  }
}

export interface SpotifyTrack {
  id: string;
  uri: string;
  name: string;
  duration_ms: number;
  artists: { id: string; name: string }[];
  album: { id: string; name: string; images: { url: string }[]; release_date: string };
}

export interface SpotifyAlbum {
  id: string;
  uri: string;
  name: string;
  release_date: string;
  images: { url: string }[];
  artists: { id: string; name: string }[];
  tracks: { items: { id: string; uri: string; duration_ms: number; name: string }[]; next: string | null };
}
