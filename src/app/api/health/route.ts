import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { setupProblems } from "@/lib/domain/setupCheck";

export const dynamic = "force-dynamic";

/** Setup check for going live: lists what's missing by name, never values. */
export async function GET() {
  const problems = setupProblems(process.env);
  let database = "not checked";
  if (process.env.DATABASE_URL) {
    try {
      const { db } = await import("@/lib/db");
      await db.execute(sql`select 1 from users limit 1`);
      database = "ok";
    } catch {
      database = "can't reach it, or tables are missing (check the build log for the migration step)";
      problems.push("database not ready");
    }
  }
  return NextResponse.json(
    { ok: problems.length === 0, problems, database },
    { status: problems.length ? 503 : 200 },
  );
}
