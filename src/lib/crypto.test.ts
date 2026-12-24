import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "./crypto";

describe("token encryption", () => {
  const k = randomBytes(32);
  it("round-trips", () => expect(decrypt(encrypt("refresh-token", k), k)).toBe("refresh-token"));
  it("uses a fresh IV each time", () => expect(encrypt("x", k)).not.toBe(encrypt("x", k)));
  it("rejects a tampered token", () => {
    const sealed = encrypt("refresh-token", k);
    const [iv, tag] = sealed.split(".");
    expect(() => decrypt(`${iv}.${tag}.AAAA`, k)).toThrow();
  });
});
