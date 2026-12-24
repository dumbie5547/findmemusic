import { NextResponse, type NextRequest } from "next/server";
import { syncAll } from "@/lib/sync";

export const maxDuration = 60;

/** Called on a schedule (see .github/workflows/sync.yml) with the CRON_SECRET bearer token. */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  return NextResponse.json(await syncAll());
}
