"use client";

import { useRef, useState } from "react";
import DraftingProgress from "./DraftingProgress";
import VoiceRecorder from "./VoiceRecorder";
import { formatDuration, MAX_RECORDING_SECONDS } from "@/lib/audio/parts";
import { transcribeRecording, type PartCache, type Progress, type RecordingKind } from "@/lib/audio/transcribeRecording";
import type { SourceType } from "@/lib/types";

export interface Sample {
  id: string;
  title: string;
  format: string;
  text: string;
}

interface Props {
  /** What is being written up: tunes the labels and the transcriber's hint. */
  kind: RecordingKind;
  samples: Sample[];
  aiMode: "openai" | "sample";
  /** Text to start the notes box with (for example the meeting paragraphs behind a mention). */
  initialNotes?: string;
  drafting: boolean;
  /** Something else is in progress in the parent (drafting or saving): inputs stay usable, buttons wait. */
  locked: boolean;
  error: string | null;
  setError: (e: string | null) => void;
  onGenerate: (text: string, source: SourceType) => void;
  onManual: (text: string) => void;
}

/**
 * Step 1 of both wizards (student case report and homeroom meeting): written notes, a recording or video to
 * transcribe in the browser (ADR 0007), or a fictional sample. The parent drafts from the text this hands back.
 */
export default function SourceInput({ kind, samples, aiMode, initialNotes = "", drafting, locked, error, setError, onGenerate, onManual }: Props) {
  const [tab, setTab] = useState<"written" | "audio" | "sample">("written");
  const [notes, setNotes] = useState(initialNotes);
  const [audio, setAudio] = useState<File | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  /** Long recordings are sent in parts; this drives the progress line and keeps finished parts so Transcribe can continue after a failure. */
  const [progress, setProgress] = useState<Progress | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribedNote, setTranscribedNote] = useState<string | null>(null);
  /** Playback of the last voice note; an object URL in this browser only. */
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const partCache = useRef<PartCache>({ key: "", texts: new Map() });
  const abortRef = useRef<AbortController | null>(null);

  const text = tab === "audio" ? transcript ?? "" : notes;
  const source: SourceType = tab === "written" ? "written" : "audio";
  const busy = locked || transcribing;
  const meeting = kind === "meeting";

  /**
   * Transcribes an uploaded file, or a voice note just recorded. A voice note is added after any transcript already
   * there, so an adviser can record in several goes ("and another thing…").
   */
  async function transcribe(file: File | null = audio, voiceNote = false) {
    if (!file) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setTranscribing(true);
    setError(null);
    setTranscribedNote(null);
    try {
      let seconds = 0;
      const result = await transcribeRecording(file, {
        signal: controller.signal,
        cache: partCache.current,
        kind,
        dictation: voiceNote,
        onProgress: (p) => {
          if (p.phase === "transcribing") seconds = p.seconds;
          setProgress(p);
        },
      });
      setTranscript((t) => (voiceNote && t?.trim() && result ? `${t.trimEnd()}\n${result}` : result || (voiceNote ? t ?? "" : result)));
      setTranscribedNote(
        result
          ? `Transcribed ${formatDuration(seconds)} of ${voiceNote ? "your voice note" : "audio"}.${voiceNote ? " Record again to add more." : ""}`
          : "No speech was found in this recording.",
      );
    } catch (err) {
      if (controller.signal.aborted) {
        setError("Transcription stopped. Parts already done are kept; Transcribe continues from there.");
      } else {
        setError(err instanceof Error ? err.message : "Transcription failed.");
      }
      setTranscript((t) => t ?? "");
    } finally {
      abortRef.current = null;
      setProgress(null);
      setTranscribing(false);
    }
  }

  return (
    <div className="card space-y-4">
      <div role="tablist" className="flex gap-6 border-b border-line text-sm">
        {(
          [
            ["written", "Written notes"],
            ["audio", "Record or upload"],
            ["sample", "Sample transcripts"],
          ] as const
        ).map(([t, label]) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={`-mb-px border-b-2 pb-2.5 font-semibold transition-colors duration-150 ${tab === t ? "border-brand text-ink" : "border-transparent text-charcoal hover:text-ink"}`}
            onClick={() => {
              setTab(t);
              setError(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "written" && (
        <div>
          <label className="label" htmlFor="notes">
            {meeting ? "Meeting notes or transcript (Taglish is fine; one paragraph per line)" : "Notes or written case report (Taglish is fine; one paragraph per line)"}
          </label>
          <textarea
            id="notes"
            className="field min-h-64 font-mono"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={meeting ? "Announcements: …\nConcerns raised: …\nNapagkasunduan: …" : "Conference with … \nNapagkasunduan: …"}
          />
        </div>
      )}

      {tab === "sample" && (
        <div className="space-y-2">
          <p className="text-sm text-charcoal">Fictional samples for demos. They load into the notes box, where you can edit them.</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {samples.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="card-link w-full rounded-md border border-line bg-white p-3 text-left"
                  onClick={() => {
                    setNotes(s.text);
                    setTab("written");
                  }}
                >
                  <span className="block font-semibold">{s.title}</span>
                  <span className="text-xs text-charcoal">{s.format}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "audio" && (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="label">Speak instead of typing</p>
            <VoiceRecorder
              disabled={busy}
              onRecorded={(file) => {
                setVoiceUrl((old) => {
                  if (old) URL.revokeObjectURL(old);
                  return URL.createObjectURL(file);
                });
                void transcribe(file, true);
              }}
            />
            {voiceUrl && !transcribing && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-charcoal">
                <span>Your last voice note (stays in this browser):</span>
                <audio controls src={voiceUrl} className="h-8 max-w-full" aria-label="Play back your last voice note" />
              </div>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-charcoal" aria-hidden>
            <span className="h-px flex-1 bg-line" />
            or upload a file
            <span className="h-px flex-1 bg-line" />
          </div>
          <div>
            <label className="label" htmlFor="audio">
              Recording or video (MP4, MOV, M4A, MP3, WAV · up to {formatDuration(MAX_RECORDING_SECONDS)} · never stored)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                id="audio"
                type="file"
                accept="audio/*,video/mp4,video/quicktime,.mp4,.m4v,.mov,.m4a,.mp3,.wav,.webm"
                className="text-sm"
                disabled={transcribing}
                onChange={(e) => {
                  setAudio(e.target.files?.[0] ?? null);
                  setTranscript(null);
                  setTranscribedNote(null);
                  setError(null);
                }}
              />
              <button type="button" className="btn-ghost" aria-busy={transcribing} disabled={!audio || busy} onClick={() => void transcribe(audio)}>
                {transcribing ? "Transcribing…" : "Transcribe"}
              </button>
            </div>
            <p className="mt-2 text-xs text-charcoal">
              Confirm the recording-consent process before recording any real {meeting ? "meeting" : "conference"}.
            </p>
            {transcribing && progress && (
              <div className="animate-unfold mt-4 space-y-2 border-t-2 border-t-gold pt-3" role="status" aria-live="polite">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <p className="text-ink">
                    {progress.phase === "reading" ? (
                      <>
                        {progress.video ? "Taking the sound from the video" : "Reading the recording"} in your browser…
                        {progress.fraction !== undefined && <span className="text-charcoal tabular-nums"> {Math.round(progress.fraction * 100)}%</span>}
                      </>
                    ) : (
                      <>
                        Transcribing: {progress.done} of {progress.total} part{progress.total === 1 ? "" : "s"} done
                        <span className="text-charcoal"> · {formatDuration(progress.seconds)} recording</span>
                      </>
                    )}
                  </p>
                  <button type="button" className="text-xs font-semibold text-brand underline-offset-4 hover:underline" onClick={() => abortRef.current?.abort()}>
                    Cancel
                  </button>
                </div>
                {progress.phase === "reading" && progress.fraction === undefined ? (
                  <div className="load-sweep" aria-hidden />
                ) : (
                  <div className="h-1 overflow-hidden rounded-full bg-line" aria-hidden>
                    <div
                      className="h-full bg-gold transition-[width] duration-500 ease-out"
                      style={{ width: `${Math.round((progress.phase === "reading" ? progress.fraction ?? 0 : progress.done / progress.total) * 100)}%` }}
                    />
                  </div>
                )}
              </div>
            )}
            {transcribedNote && !transcribing && <p className="animate-fade mt-2 text-xs text-ok-text">{transcribedNote}</p>}
            {aiMode === "sample" && (
              <p className="mt-1 text-xs text-warn-text">Sample mode: transcription needs an OpenAI key. You can type or paste the transcript below.</p>
            )}
          </div>
          {(transcript !== null || aiMode === "sample") && (
            <div>
              <label className="label" htmlFor="transcript">Transcript: correct names and details before drafting</label>
              <textarea id="transcript" className="field min-h-64 font-mono" value={transcript ?? ""} onChange={(e) => setTranscript(e.target.value)} />
            </div>
          )}
        </div>
      )}

      <p className="rounded-md bg-canvas p-3 text-xs text-charcoal">
        🔒 Before drafting, Kindra replaces student names, nicknames, ID numbers and phone numbers with placeholders such as
        [STUDENT_1]. The AI never sees who the students are.
      </p>

      {drafting && <DraftingProgress what={meeting ? "summary" : "report"} />}

      {error && (
        <div className="animate-unfold rounded-md border border-late-text/30 bg-late-bg p-3 text-sm text-late-text">
          <p>{error}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn-ghost" onClick={() => onGenerate(text, source)} disabled={!text.trim() || busy}>
              Retry
            </button>
            <button type="button" className="btn-ghost" onClick={() => onManual(text)}>
              {meeting ? "Write the summary manually" : "Complete the report manually"}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={() => onManual(text)}>
          Write manually
        </button>
        <button
          type="button"
          className="btn-primary"
          aria-busy={drafting}
          disabled={!text.trim() || busy || tab === "sample"}
          onClick={() => onGenerate(text, source)}
        >
          {drafting ? "Drafting…" : "Generate draft →"}
        </button>
      </div>
    </div>
  );
}
