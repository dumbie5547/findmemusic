"use client";

import { useEffect, useRef, useState } from "react";

const MAX_SECONDS = 60;

/**
 * Records a voice note of up to a minute and puts it in the surrounding form as a file named
 * "voice", with its length in "voiceSeconds". Browsers record webm (Chrome, Android) or mp4 (iPhone).
 */
export function VoiceRecorder({ resetKey }: { resetKey?: unknown }) {
  const [state, setState] = useState<"idle" | "recording" | "done" | "unsupported">("idle");
  const [seconds, setSeconds] = useState(0);
  const [url, setUrl] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const started = useRef(0);

  useEffect(() => {
    if (typeof window !== "undefined" && !("MediaRecorder" in window)) setState("unsupported");
  }, []);

  useEffect(() => {
    // The parent form was submitted: forget the old note.
    setState((s) => (s === "unsupported" ? s : "idle"));
    setUrl(undefined);
    setSeconds(0);
    if (fileInput.current) fileInput.current.value = "";
  }, [resetKey]);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timer.current) clearInterval(timer.current);
        const type = (rec.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(chunks, { type });
        const file = new File([blob], `voice.${type.includes("mp4") ? "m4a" : "webm"}`, { type });
        const dt = new DataTransfer();
        dt.items.add(file);
        if (fileInput.current) fileInput.current.files = dt.files;
        setSeconds(Math.max(1, Math.round((Date.now() - started.current) / 1000)));
        setUrl(URL.createObjectURL(blob));
        setState("done");
      };
      recorder.current = rec;
      started.current = Date.now();
      rec.start();
      setState("recording");
      setSeconds(0);
      timer.current = setInterval(() => {
        const s = Math.round((Date.now() - started.current) / 1000);
        setSeconds(s);
        if (s >= MAX_SECONDS) rec.stop();
      }, 250);
    } catch {
      setState("unsupported");
    }
  }

  function clear() {
    setUrl(undefined);
    setState("idle");
    if (fileInput.current) fileInput.current.value = "";
  }

  return (
    <div className="voice">
      <input ref={fileInput} type="file" name="voice" accept="audio/*" hidden />
      <input type="hidden" name="voiceSeconds" value={seconds} />
      {state === "idle" && (
        <button type="button" className="small quiet" onClick={start}>
          🎙 Record a voice note
        </button>
      )}
      {state === "recording" && (
        <button type="button" className="small" onClick={() => recorder.current?.stop()}>
          ■ Stop ({seconds}s of {MAX_SECONDS}s)
        </button>
      )}
      {state === "done" && url && (
        <div className="row">
          <audio controls src={url} />
          <button type="button" className="small quiet" onClick={clear}>
            Remove
          </button>
        </div>
      )}
      {state === "unsupported" && <span className="muted">Voice notes need microphone access in this browser.</span>}
    </div>
  );
}
