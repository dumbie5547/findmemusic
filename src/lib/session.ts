import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";

export interface SessionData {
  userId?: string;
  pkceVerifier?: string;
  oauthState?: string;
  inviteCode?: string;
}

function options(): SessionOptions {
  const password = process.env.SESSION_SECRET;
  if (!password || password.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return {
    password,
    cookieName: "crate_session",
    cookieOptions: { secure: process.env.NODE_ENV === "production", sameSite: "lax", httpOnly: true },
  };
}

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), options());
}
