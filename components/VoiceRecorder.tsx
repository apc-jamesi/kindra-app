"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_RECORDING_SECONDS } from "@/lib/audio/parts";

/** Formats seconds as m:ss or h:mm:ss for the recording timer. */
const clock = (s: number) => {
  const t = Math.floor(s);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

/** The first recording format this browser supports: Opus in WebM (Chrome, Edge, Firefox) or AAC in MP4 (Safari). */
function pickMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

type State = "idle" | "asking" | "recording" | "paused";

/**
 * Records the adviser's voice in the browser (ADR 0007 addendum). When they stop, the recording is handed to the
 * caller as a File and transcribed like an upload; it stays in the browser's memory and is never stored.
 */
export default function VoiceRecorder({ disabled, onRecorded }: { disabled: boolean; onRecorded: (file: File, seconds: number) => void }) {
  const [state, setState] = useState<State>("idle");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const chunks = useRef<Blob[]>([]);
  const discard = useRef(false);
  const elapsed = useRef(0);
  const startedAt = useRef(0);
  const timer = useRef<number | null>(null);
  const frame = useRef<number | null>(null);

  const now = () => elapsed.current + (startedAt.current ? (performance.now() - startedAt.current) / 1000 : 0);

  function release() {
    if (timer.current) window.clearInterval(timer.current);
    if (frame.current) cancelAnimationFrame(frame.current);
    timer.current = frame.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    setLevel(0);
  }

  // Leaving the page while recording stops the microphone.
  useEffect(() => () => {
    discard.current = true;
    if (recorder.current?.state !== "inactive") recorder.current?.stop();
    release();
  }, []);

  async function start() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("This browser can't record audio. Use Chrome, Edge or Safari, or upload a file instead.");
      return;
    }
    setState("asking");
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      setError(
        name === "NotAllowedError"
          ? "Microphone access is blocked. Allow it from the microphone icon in the address bar, then try again."
          : name === "NotFoundError"
            ? "No microphone was found. Connect one, or upload a file instead."
            : "The microphone couldn't be started. Close other apps using it and try again.",
      );
      setState("idle");
      return;
    }
    stream.current = s;
    const mimeType = pickMimeType();
    const rec = new MediaRecorder(s, mimeType ? { mimeType, audioBitsPerSecond: 64_000 } : undefined);
    recorder.current = rec;
    chunks.current = [];
    discard.current = false;
    elapsed.current = 0;
    startedAt.current = performance.now();
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.current.push(e.data);
    };
    rec.onstop = () => {
      const total = now();
      startedAt.current = 0;
      release();
      setState("idle");
      setSeconds(0);
      if (discard.current) return;
      const type = rec.mimeType || mimeType || "audio/webm";
      const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
      const file = new File(chunks.current, `voice-note.${ext}`, { type });
      chunks.current = [];
      if (file.size && total >= 1) onRecorded(file, total);
      else setError("The recording was too short. Hold Record a little longer.");
    };
    rec.start(1000); // deliver data every second, so a long recording isn't one huge buffer at the end

    // Live level meter, so the adviser can see the microphone is picking them up.
    try {
      const ctx = new AudioContext();
      audioCtx.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(s).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      let last = 0;
      const tick = (t: number) => {
        if (t - last > 80) {
          last = t;
          analyser.getFloatTimeDomainData(data);
          let sum = 0;
          for (const v of data) sum += v * v;
          setLevel(Math.min(1, Math.sqrt(sum / data.length) * 6));
        }
        frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    } catch {
      /* the meter is a nicety; recording works without it */
    }

    timer.current = window.setInterval(() => {
      const t = now();
      setSeconds(t);
      if (t >= MAX_RECORDING_SECONDS) rec.stop();
    }, 250);
    setState("recording");
  }

  function pause() {
    recorder.current?.pause();
    elapsed.current = now();
    startedAt.current = 0;
    setState("paused");
  }

  function resume() {
    startedAt.current = performance.now();
    recorder.current?.resume();
    setState("recording");
  }

  function stop(keep: boolean) {
    discard.current = !keep;
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  }

  const live = state === "recording" || state === "paused";
  const bars = [0.15, 0.35, 0.55, 0.75, 0.9];

  return (
    <div className="space-y-2">
      {!live ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-gold" onClick={start} disabled={disabled || state === "asking"} aria-busy={state === "asking"}>
            <span aria-hidden>🎙</span> Record your voice
          </button>
          <span className="text-xs text-charcoal">
            {state === "asking" ? "Waiting for microphone permission…" : "Just talk about what happened. Kindra transcribes it when you stop."}
          </span>
        </div>
      ) : (
        <div className="animate-unfold space-y-3 border-t-2 border-t-terracotta pt-3" role="status" aria-live="polite">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
              {state === "recording" ? <span className="attention-dot" aria-hidden /> : <span className="size-2 rounded-full bg-charcoal/50" aria-hidden />}
              {state === "recording" ? "Recording" : "Paused"}
              <span className="font-display tabular-nums">{clock(seconds)}</span>
            </span>
            <span className="flex h-5 items-end gap-0.5" aria-hidden>
              {bars.map((b) => (
                <span
                  key={b}
                  className={`w-1.5 rounded-sm transition-[height,background-color] duration-100 ${state === "recording" && level >= b ? "bg-gold" : "bg-line"}`}
                  style={{ height: `${Math.round(30 + b * 70)}%` }}
                />
              ))}
            </span>
            <span className="sr-only">{state === "recording" ? "Recording in progress" : "Recording paused"}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {state === "recording" ? (
              <button type="button" className="btn-ghost" onClick={pause}>Pause</button>
            ) : (
              <button type="button" className="btn-ghost" onClick={resume}>Resume</button>
            )}
            <button type="button" className="btn-primary" onClick={() => stop(true)}>Stop and transcribe</button>
            <button type="button" className="text-xs font-semibold text-late-text underline-offset-4 hover:underline" onClick={() => stop(false)}>
              Discard
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-late-text" role="alert">{error}</p>}
    </div>
  );
}
