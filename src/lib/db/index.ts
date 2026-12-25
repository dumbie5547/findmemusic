import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// prepare: false works with Supabase's transaction pooler. On Vercel each
// function instance keeps one connection; the pooler shares them out.
export const db = drizzle(
  postgres(url, { prepare: false, max: process.env.VERCEL ? 1 : 10 }),
  { schema },
);
export { schema };
