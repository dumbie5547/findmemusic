import type { NextRequest } from "next/server";
import { db, schema } from "@/lib/db";
import { groupFor, joinOrCreate } from "@/lib/groups";
import { syncMember } from "@/lib/sync";
import { exchangeCode } from "@/lib/spotify/auth";
import { SpotifyClient, SpotifyError } from "@/lib/spotify/client";
import { saveTokens } from "@/lib/spotify/tokens";
import { redirectTo } from "@/lib/redirect";
import { getSession } from "@/lib/session";

export async function GET(req: NextRequest) {
  const session = await getSession();
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");

  if (!code || !state || state !== session.oauthState || !session.pkceVerifier) {
    const error = req.nextUrl.searchParams.get("error") ?? "sign_in_failed";
    return redirectTo(`/?${new URLSearchParams({ error })}`);
  }

  let tokens: Awaited<ReturnType<typeof exchangeCode>>;
  let me: Awaited<ReturnType<SpotifyClient["me"]>>;
  try {
    tokens = await exchangeCode(code, session.pkceVerifier);
    me = await new SpotifyClient(tokens.access_token).me();
  } catch (e) {
    console.error("Sign-in failed", e);
    // A Spotify app on the Personal tier answers 403 for accounts not added in User Management.
    const error = e instanceof SpotifyError && e.status === 403 ? "not_on_list" : "sign_in_failed";
    return redirectTo(`/?${new URLSearchParams({ error })}`);
  }
  const profile = { spotifyUserId: me.id, displayName: me.display_name ?? me.id, avatarUrl: me.images?.[0]?.url };
  const [user] = await db
    .insert(schema.users)
    .values(profile)
    .onConflictDoUpdate({ target: schema.users.spotifyUserId, set: profile })
    .returning({ id: schema.users.id });

  await saveTokens(user.id, tokens);
  const joined = await joinOrCreate(user.id, session.inviteCode);
  if (joined === "joined" || joined === "created") {
    // Make their playlists now rather than at the next 30-minute sync. Sign-in shouldn't fail if Spotify is slow.
    const group = await groupFor(user.id);
    if (group) await syncMember(user.id, group.id).catch((e) => console.error("First sync failed", e));
  }

  session.userId = user.id;
  session.pkceVerifier = undefined;
  session.oauthState = undefined;
  session.inviteCode = undefined;
  await session.save();
  return redirectTo(joined === "invalid_invite" ? "/?invite=invalid" : joined === "joined" ? "/?welcome=1" : "/");
}
