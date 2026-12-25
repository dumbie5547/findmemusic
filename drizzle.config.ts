import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // Migrations use DIRECT_URL (Supabase session pooler, port 5432) when set,
  // because the app's DATABASE_URL is the transaction pooler (port 6543).
  dbCredentials: { url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "" },
});
