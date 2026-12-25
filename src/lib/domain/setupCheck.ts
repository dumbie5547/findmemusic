/**
 * Which settings a live deployment still needs. Names only, never values, so
 * /api/health can show it to anyone during setup without leaking anything.
 */
export const REQUIRED_SETTINGS = [
  "DATABASE_URL",
  "SPOTIFY_CLIENT_ID",
  "SPOTIFY_REDIRECT_URI",
  "SESSION_SECRET",
  "TOKEN_KEY",
  "CRON_SECRET",
] as const;

export function setupProblems(env: Record<string, string | undefined>): string[] {
  const problems: string[] = REQUIRED_SETTINGS.filter((k) => !env[k]?.trim()).map(
    (k) => `${k} is missing`,
  );
  if (env.DEMO_MODE && env.VERCEL_ENV === "production") {
    problems.push("DEMO_MODE must not be set in production");
  }
  const key = env.TOKEN_KEY?.trim();
  if (key && Buffer.from(key, "base64").length !== 32) {
    problems.push("TOKEN_KEY must be 32 bytes, base64 (npm run keys makes one)");
  }
  if ((env.SESSION_SECRET?.trim().length ?? 32) < 32) {
    problems.push("SESSION_SECRET must be at least 32 characters");
  }
  const redirect = env.SPOTIFY_REDIRECT_URI?.trim();
  if (redirect && !/^https:\/\/[^/]+\/api\/auth\/callback$/.test(redirect) && env.VERCEL) {
    problems.push("SPOTIFY_REDIRECT_URI should look like https://<your-app>.vercel.app/api/auth/callback");
  }
  const db = env.DATABASE_URL?.trim();
  if (db && env.VERCEL && db.includes("pooler.supabase.com:5432")) {
    problems.push("DATABASE_URL should be Supabase's transaction pooler (port 6543), not 5432");
  }
  return problems;
}
