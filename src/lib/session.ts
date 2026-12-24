import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";

export interface SessionData {
  userId?: string;
  pkceVerifier?: string;
  oauthState?: string;
  inviteCode?: string;
}

const SESSION_DAYS = 365;

function options(): SessionOptions {
  const password = process.env.SESSION_SECRET;
  if (!password || password.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return {
    password,
    cookieName: "crate_session",
    // Stay signed in for a year: re-signing in from an installed phone app is fiddly, especially on iPhone.
    ttl: SESSION_DAYS * 24 * 60 * 60,
    cookieOptions: { secure: process.env.NODE_ENV === "production", sameSite: "lax", httpOnly: true, maxAge: SESSION_DAYS * 24 * 60 * 60 - 60 },
  };
}

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), options());
}
