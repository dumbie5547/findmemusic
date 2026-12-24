import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/session";

/** Invite link: remember the code, then sign in with Spotify. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const session = await getSession();
  session.inviteCode = (await params).code;
  await session.save();
  return NextResponse.redirect(new URL("/api/auth/login", req.nextUrl));
}
