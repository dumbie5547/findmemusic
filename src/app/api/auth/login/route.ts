import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { authorizeUrl, config, newVerifier } from "@/lib/spotify/auth";
import { getSession } from "@/lib/session";

export async function GET() {
  const session = await getSession();
  session.pkceVerifier = newVerifier();
  session.oauthState = randomBytes(16).toString("base64url");
  await session.save();
  const { clientId, redirectUri } = config();
  return NextResponse.redirect(
    authorizeUrl({ clientId, redirectUri, verifier: session.pkceVerifier, state: session.oauthState }),
  );
}
