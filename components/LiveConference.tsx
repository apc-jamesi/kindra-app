"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Live conference session. The browser records short audio segments; each finished segment is sent to
 * /api/transcribe and its text appears in the transcript as soon as it returns. Audio is never stored.
 * The parent receives the transcript text and whether it is ready to become a report.
 */
const SEGMENT_MS = 12_000;
const MIN_BYTES = 4_000; // skip near-empty segments (silence)
// Loudness (RMS of the microphone signal, 0 to 1) a segment must reach to be sent for transcription.
// Quiet segments are dropped because speech models tend to invent words for silence and background noise.
const SPEECH_RMS = 0.02;

export interface LiveUpdate {
  text: string;
  ready: boolean;
  startedAt: string | null;
}

interface Props {
  students: { id: string; name: string; section: string }[];
  studentId: string;
  onStudentChange: (id: string) => void;
  aiMode: "openai" | "sample";
  onUpdate: (u: LiveUpdate) => void;
}

interface Segment {
  seq: number;
  at: number; // ms since the session started
  text: string;
}

type Status = "idle" | "recording" | "finishing" | "ended";

const clock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
const extFor = (mime: string) => (mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm");

export default function LiveConference({ students, studentId, onStudentChange, aiMode, onUpdate }: Props) {
  const [status, setStatus] = useState<Status>("idle");
  const [consent, setConsent] = useState(false);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [pending, setPending] = useState(0);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordingRef = useRef(false);
  const seqRef = useRef(0);
  const startMsRef = useRef(0);
  const pendingRef = useRef(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);

  function finalize() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    analyserRef.current = null;
    setStatus("ended");
  }

  function enqueue(blob: Blob, seq: number, at: number, ext: string) {
    if (blob.size < MIN_BYTES) return;
    pendingRef.current += 1;
    setPending(pendingRef.current);
    const body = new FormData();
    body.append("audio", new File([blob], `segment-${seq}.${ext}`, { type: blob.type }));
    fetch("/api/transcribe", { method: "POST", body })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Transcription failed.");
        return String(data.text ?? "");
      })
      .then((text) => {
        if (text.trim()) setSegments((xs) => [...xs, { seq, at, text: text.trim() }]);
      })
      .catch((err: Error) => setError(`Part of the conversation (${clock(Math.floor(at / 1000))}) could not be transcribed: ${err.message}`))
      .finally(() => {
        pendingRef.current -= 1;
        setPending(pendingRef.current);
      });
  }

  // Records one segment; when it stops, sends it for transcription and starts the next one if still live.
  function recordSegment() {
    const stream = streamRef.current;
    if (!stream) return;
    const seq = seqRef.current++;
    const at = Date.now() - startMsRef.current;
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream);
    recorderRef.current = rec;
    // Track the loudest level in this segment. If the meter is unavailable, every segment is sent.
    const analyser = analyserRef.current;
    const buf = new Float32Array(analyser?.fftSize ?? 2048);
    let loudest = analyser ? 0 : Infinity;
    const meter = setInterval(() => {
      if (!analyser) return;
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      loudest = Math.max(loudest, Math.sqrt(sum / buf.length));
    }, 100);
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.onstop = () => {
      clearInterval(meter);
      const mime = rec.mimeType || "audio/webm";
      if (loudest >= SPEECH_RMS) enqueue(new Blob(chunks, { type: mime }), seq, at, extFor(mime));
      if (recordingRef.current) recordSegment();
      else finalize();
    };
    rec.start();
    timerRef.current = setTimeout(() => {
      if (rec.state === "recording") rec.stop();
    }, SEGMENT_MS);
  }

  async function start() {
    if (status === "ended" && segments.length && !window.confirm("Start a new session? The current transcript will be cleared.")) return;
    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("Microphone access was blocked. Allow the microphone for this site, then try again.");
      return;
    }
    streamRef.current = stream;
    try {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      ctx.createMediaStreamSource(stream).connect(analyser);
      ctxRef.current = ctx;
      analyserRef.current = analyser;
    } catch {
      analyserRef.current = null; // no meter: every segment is sent
    }
    const now = Date.now();
    startMsRef.current = now;
    seqRef.current = 0;
    recordingRef.current = true;
    setSegments([]);
    setElapsed(0);
    setStartedAt(new Date(now).toISOString());
    setStatus("recording");
    recordSegment();
  }

  function end() {
    recordingRef.current = false;
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatus("finishing");
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
    else finalize();
  }

  // Keep the elapsed clock ticking while recording.
  useEffect(() => {
    if (status !== "recording") return;
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startMsRef.current) / 1000)), 1000);
    return () => clearInterval(id);
  }, [status]);

  // Warn before leaving the page during a session, since the transcript lives only on this page.
  useEffect(() => {
    if (status !== "recording" && status !== "finishing") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  // Stop the microphone if this component goes away.
  useEffect(
    () => () => {
      recordingRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      const rec = recorderRef.current;
      if (rec && rec.state !== "inactive") rec.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      ctxRef.current?.close().catch(() => {});
    },
    [],
  );

  const text = segments
    .slice()
    .sort((a, b) => a.seq - b.seq)
    .map((s) => s.text)
    .join("\n");
  const ready = status === "ended" && pending === 0 && text.trim().length > 0;

  // Report the transcript up to the wizard. onUpdate is a stable state setter, so this does not loop.
  useEffect(() => {
    onUpdate({ text, ready, startedAt });
  }, [text, ready, startedAt, onUpdate]);

  const chosen = students.find((s) => s.id === studentId);
  const idle = status === "idle" || status === "ended";
  const canStart = aiMode === "openai" && Boolean(studentId) && consent && idle;

  return (
    <div className="card space-y-4">
      <div>
        <h2 className="text-lg font-bold">Live conference</h2>
        <p className="text-sm text-charcoal">
          Start a session, let the conversation run, then end it. The transcript appears as the conversation goes on. When
          the session ends, create the report from it.
        </p>
      </div>

      <div>
        <label className="label" htmlFor="live-student">Student *</label>
        <select
          id="live-student"
          className="field"
          value={studentId}
          disabled={!idle || status === "ended"}
          onChange={(e) => onStudentChange(e.target.value)}
        >
          <option value="">Choose one student…</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>{s.name} · {s.section}</option>
          ))}
        </select>
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1 accent-brand"
          checked={consent}
          disabled={!idle}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>Everyone in the conference knows it is being recorded and has agreed to it.</span>
      </label>

      <div className="flex flex-wrap items-center gap-3">
        {status !== "recording" && status !== "finishing" && (
          <button type="button" className="btn-primary" disabled={!canStart} onClick={start}>
            {status === "ended" ? "Start a new session" : "Start session"}
          </button>
        )}
        {status === "recording" && (
          <button type="button" className="btn-ghost" onClick={end}>End session</button>
        )}
        {status === "recording" && (
          <span className="flex items-center gap-2 text-sm font-semibold text-late-text" role="status">
            <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-late-text" aria-hidden="true" />
            Recording · {clock(elapsed)}
          </span>
        )}
        {status === "finishing" && <span className="text-sm text-charcoal">Ending session…</span>}
        {status === "ended" && pending === 0 && (
          <span className="text-sm text-charcoal">Session ended{ready ? ". Transcript ready." : "."}</span>
        )}
        {pending > 0 && <span className="text-sm text-charcoal">Transcribing {pending} part{pending > 1 ? "s" : ""}…</span>}
        {chosen && idle && status === "idle" && <span className="text-xs text-charcoal">Conference with {chosen.name}</span>}
      </div>

      {aiMode === "sample" && (
        <p className="text-xs text-warn-text">Live transcription needs OPENAI_API_KEY in .env.local.</p>
      )}
      {error && (
        <div className="rounded-md border border-late-text/30 bg-late-bg p-3 text-sm text-late-text">{error}</div>
      )}

      <div>
        <p className="label">Live transcript</p>
        <div className="max-h-80 min-h-32 space-y-2 overflow-y-auto rounded-md bg-canvas p-3 text-sm" aria-live="polite">
          {segments.length === 0 && (
            <p className="text-charcoal">
              {status === "recording" ? "Listening… text appears about every 12 seconds." : "The transcript will appear here."}
            </p>
          )}
          {segments
            .slice()
            .sort((a, b) => a.seq - b.seq)
            .map((s) => (
              <p key={s.seq}>
                <span className="mr-2 font-mono text-xs text-charcoal">{clock(Math.floor(s.at / 1000))}</span>
                {s.text}
              </p>
            ))}
        </div>
        <p className="mt-2 text-xs text-charcoal">Audio is never stored. Only the text is kept for the report.</p>
      </div>
    </div>
  );
}
