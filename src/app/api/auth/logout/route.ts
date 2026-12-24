import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/session";

export async function POST(req: NextRequest) {
  (await getSession()).destroy();
  return NextResponse.redirect(new URL("/", req.nextUrl), 303);
}
