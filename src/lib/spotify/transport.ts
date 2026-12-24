/**
 * Every call to Spotify goes through here. In demo mode (DEMO_MODE=1) requests are answered
 * in-process by a simulated Spotify, so the app can be tried without a Spotify app or account.
 */
export const SPOTIFY_API = "https://api.spotify.com/v1";
export const SPOTIFY_ACCOUNTS = "https://accounts.spotify.com";

export function demoMode(): boolean {
  if (process.env.DEMO_MODE !== "1") return false;
  // Demo sign-in lets anyone pick a user, so it must never run on the live site.
  if (process.env.VERCEL_ENV === "production") throw new Error("DEMO_MODE must not be set in production");
  return true;
}

export async function spotifyFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (demoMode()) {
    const { handleFakeSpotify } = await import("../demo/fakeSpotify");
    return handleFakeSpotify(url, init);
  }
  return fetch(url, init);
}
