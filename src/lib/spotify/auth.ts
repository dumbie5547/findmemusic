import { createHash, randomBytes } from "node:crypto";

/** Authorization Code with PKCE. Tokens are only ever handled on the server. */
export const SCOPES = [
  "user-read-recently-played",
  "user-top-read",
  "playlist-read-private",
  "playlist-modify-private",
  "playlist-modify-public",
].join(" ");

import { SPOTIFY_ACCOUNTS as ACCOUNTS, demoMode, spotifyFetch } from "./transport";

export function config() {
  // Demo mode signs in against the simulated Spotify, so no real app is needed.
  const clientId = process.env.SPOTIFY_CLIENT_ID || (demoMode() ? "demo" : undefined);
  const redirectUri = process.env.SPOTIFY_REDIRECT_URI || (demoMode() ? "/api/auth/callback" : undefined);
  if (!clientId || !redirectUri) throw new Error("SPOTIFY_CLIENT_ID and SPOTIFY_REDIRECT_URI must be set");
  return { clientId, redirectUri };
}

export function newVerifier(): string {
  return randomBytes(48).toString("base64url");
}

export function challengeFor(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function authorizeUrl(opts: { clientId: string; redirectUri: string; verifier: string; state: string }): string {
  const params = new URLSearchParams({
    client_id: opts.clientId,
    response_type: "code",
    redirect_uri: opts.redirectUri,
    code_challenge_method: "S256",
    code_challenge: challengeFor(opts.verifier),
    scope: SCOPES,
    state: opts.state,
  });
  return `${demoMode() ? "/demo/sign-in" : `${ACCOUNTS}/authorize`}?${params}`;
}

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await spotifyFetch(`${ACCOUNTS}/api/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  if (!res.ok) throw new Error(`Spotify token request failed: ${res.status} ${await res.text()}`);
  return res.json();
}

export function exchangeCode(code: string, verifier: string): Promise<TokenResponse> {
  const { clientId, redirectUri } = config();
  return tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: verifier,
  });
}

/** Spotify may return a new refresh token; callers must store it if present. */
export function refresh(refreshToken: string): Promise<TokenResponse> {
  return tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: config().clientId });
}
