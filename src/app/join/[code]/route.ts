import type { NextRequest } from "next/server";
import { redirectTo } from "@/lib/redirect";
import { getSession } from "@/lib/session";

/** Invite link: remember the code, then sign in with Spotify. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const session = await getSession();
  session.inviteCode = (await params).code;
  await session.save();
  return redirectTo("/api/auth/login");
}
