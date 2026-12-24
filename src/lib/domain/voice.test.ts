import { describe, expect, it } from "vitest";
import { checkVoiceFile } from "./voice";

describe("checkVoiceFile", () => {
  it("accepts Chrome and iPhone recordings", () => {
    expect(checkVoiceFile({ type: "audio/webm;codecs=opus", size: 50_000 })).toEqual({ ok: true, mimeType: "audio/webm" });
    expect(checkVoiceFile({ type: "audio/mp4", size: 50_000 })).toEqual({ ok: true, mimeType: "audio/mp4" });
  });
  it("rejects other files, empty files and long notes", () => {
    expect(checkVoiceFile({ type: "image/png", size: 10 }).ok).toBe(false);
    expect(checkVoiceFile({ type: "audio/webm", size: 0 }).ok).toBe(false);
    expect(checkVoiceFile({ type: "audio/webm", size: 2_000_000 }).ok).toBe(false);
  });
});
