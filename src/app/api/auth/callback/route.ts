import { NextResponse, type NextRequest } from "next/server";
import { db, schema } from "@/lib/db";
import { joinOrCreate } from "@/lib/groups";
import { exchangeCode } from "@/lib/spotify/auth";
import { SpotifyClient } from "@/lib/spotify/client";
import { saveTokens } from "@/lib/spotify/tokens";
import { getSession } from "@/lib/session";

export async function GET(req: NextRequest) {
  const session = await getSession();
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const home = new URL("/", req.nextUrl);

  if (!code || !state || state !== session.oauthState || !session.pkceVerifier) {
    home.searchParams.set("error", req.nextUrl.searchParams.get("error") ?? "sign_in_failed");
    return NextResponse.redirect(home);
  }

  const tokens = await exchangeCode(code, session.pkceVerifier);
  const me = await new SpotifyClient(tokens.access_token).me();
  const profile = { spotifyUserId: me.id, displayName: me.display_name ?? me.id, avatarUrl: me.images?.[0]?.url };
  const [user] = await db
    .insert(schema.users)
    .values(profile)
    .onConflictDoUpdate({ target: schema.users.spotifyUserId, set: profile })
    .returning({ id: schema.users.id });

  await saveTokens(user.id, tokens);
  await joinOrCreate(user.id, session.inviteCode);

  session.userId = user.id;
  session.pkceVerifier = undefined;
  session.oauthState = undefined;
  session.inviteCode = undefined;
  await session.save();
  return NextResponse.redirect(home);
}
