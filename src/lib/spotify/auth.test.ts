import { describe, expect, it } from "vitest";
import { authorizeUrl, challengeFor } from "./auth";

describe("PKCE", () => {
  it("matches the RFC 7636 example challenge", () => {
    expect(challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });

  it("builds an authorize URL with S256 and the needed scopes", () => {
    const url = new URL(
      authorizeUrl({ clientId: "cid", redirectUri: "http://127.0.0.1:3000/api/auth/callback", verifier: "v", state: "s" }),
    );
    expect(url.origin).toBe("https://accounts.spotify.com");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("scope")).toContain("user-read-recently-played");
    expect(url.searchParams.get("state")).toBe("s");
  });
});
