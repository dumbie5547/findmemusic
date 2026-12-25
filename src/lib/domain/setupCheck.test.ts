import { describe, expect, it } from "vitest";
import { setupProblems } from "./setupCheck";

const good = {
  DATABASE_URL: "postgresql://postgres.ref:pw@aws-0-eu-west-2.pooler.supabase.com:6543/postgres",
  SPOTIFY_CLIENT_ID: "abc",
  SPOTIFY_REDIRECT_URI: "https://findmemusic.vercel.app/api/auth/callback",
  SESSION_SECRET: "x".repeat(44),
  TOKEN_KEY: Buffer.alloc(32, 7).toString("base64"),
  CRON_SECRET: "y".repeat(44),
  VERCEL: "1",
  VERCEL_ENV: "production",
};

describe("setupProblems", () => {
  it("is happy with a complete setup", () => {
    expect(setupProblems(good)).toEqual([]);
  });
  it("names missing settings without values", () => {
    expect(setupProblems({ ...good, TOKEN_KEY: "", CRON_SECRET: undefined })).toEqual([
      "TOKEN_KEY is missing",
      "CRON_SECRET is missing",
    ]);
  });
  it("catches the usual mistakes", () => {
    const p = setupProblems({
      ...good,
      DEMO_MODE: "1",
      TOKEN_KEY: "short",
      SESSION_SECRET: "short",
      SPOTIFY_REDIRECT_URI: "http://127.0.0.1:3000/api/auth/callback",
      DATABASE_URL: good.DATABASE_URL.replace(":6543", ":5432"),
    });
    expect(p).toHaveLength(5);
  });
});
