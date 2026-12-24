import { eq } from "drizzle-orm";
import { db, schema } from "../db";
import { decrypt, encrypt } from "../crypto";
import { refresh, type TokenResponse } from "./auth";
import { SpotifyClient } from "./client";

const SKEW_MS = 60_000;

export async function saveTokens(userId: string, t: TokenResponse, existingRefreshEnc?: string) {
  const refreshTokenEnc = t.refresh_token ? encrypt(t.refresh_token) : existingRefreshEnc;
  if (!refreshTokenEnc) throw new Error("Spotify returned no refresh token");
  const row = {
    userId,
    refreshTokenEnc,
    accessToken: t.access_token,
    expiresAt: new Date(Date.now() + t.expires_in * 1000),
    scopes: t.scope,
  };
  await db.insert(schema.spotifyTokens).values(row).onConflictDoUpdate({ target: schema.spotifyTokens.userId, set: row });
}

/** A client for this user, refreshing the access token first if it is about to expire. */
export async function clientFor(userId: string): Promise<SpotifyClient> {
  const [tok] = await db.select().from(schema.spotifyTokens).where(eq(schema.spotifyTokens.userId, userId));
  if (!tok) throw new Error(`No Spotify tokens for user ${userId}`);
  if (tok.accessToken && tok.expiresAt && tok.expiresAt.getTime() - SKEW_MS > Date.now()) {
    return new SpotifyClient(tok.accessToken);
  }
  const fresh = await refresh(decrypt(tok.refreshTokenEnc));
  await saveTokens(userId, fresh, tok.refreshTokenEnc);
  return new SpotifyClient(fresh.access_token);
}
