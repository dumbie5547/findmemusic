import { NextResponse, type NextRequest } from "next/server";
import { syncAll } from "@/lib/sync";

export const maxDuration = 60;

/**
 * Called every 30 minutes by the Vercel schedule in vercel.json. Vercel sends CRON_SECRET as a
 * bearer token on path schedules; anyone else gets a 401.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  return NextResponse.json(await syncAll());
}
