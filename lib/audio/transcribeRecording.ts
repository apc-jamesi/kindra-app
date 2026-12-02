import {
  encodeWav,
  formatDuration,
  isSilent,
  MAX_RECORDING_BYTES,
  MAX_RECORDING_SECONDS,
  mixToMono,
  PART_RATE,
  planParts,
  toTranscript,
} from "./parts";

export type Progress = { phase: "reading" } | { phase: "transcribing"; done: number; total: number; seconds: number };

/** Finished parts, kept by the caller so pressing Transcribe again continues where a failed run stopped. */
export type PartCache = { key: string; texts: Map<number, string> };

const CONCURRENT_PARTS = 3;
const ATTEMPTS = 3;

/** Identifies one chosen file, so cached parts are never reused for a different recording. */
export const recordingKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

class StopError extends Error {}

/** Decode any format the browser can play, straight to 16 kHz (decodeAudioData resamples to the context's rate). */
async function decode(file: File): Promise<{ samples: Int16Array; seconds: number }> {
  const ctx = new OfflineAudioContext({ numberOfChannels: 1, length: 1, sampleRate: PART_RATE });
  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new StopError("This browser couldn't read the recording. Try an MP3, M4A or WAV file.");
  }
  if (buffer.duration > MAX_RECORDING_SECONDS) {
    throw new StopError(
      `The recording is ${formatDuration(buffer.duration)} long. Kindra handles up to ${formatDuration(MAX_RECORDING_SECONDS)}; split it into shorter files.`,
    );
  }
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  return { samples: mixToMono(channels), seconds: buffer.duration };
}

async function sendPart(wav: Uint8Array<ArrayBuffer>, index: number, signal: AbortSignal): Promise<string> {
  let lastError = "Transcription failed.";
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const body = new FormData();
    body.append("audio", new Blob([wav], { type: "audio/wav" }), `part-${index + 1}.wav`);
    let res: Response;
    try {
      res = await fetch("/api/transcribe", { method: "POST", body, signal });
    } catch (err) {
      if (signal.aborted) throw err;
      lastError = "The connection dropped.";
      await wait(attempt * 1500, signal);
      continue;
    }
    const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
    if (res.ok) return data.text ?? "";
    lastError = data.error ?? (res.status === 413 ? "A part was too large to upload." : `The server answered ${res.status}.`);
    // Sign-in, configuration and bad-file errors won't fix themselves; rate limits and server errors might.
    if (res.status < 500 && res.status !== 408 && res.status !== 429) throw new StopError(lastError);
    await wait(attempt * 1500, signal);
  }
  throw new StopError(lastError);
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const t = window.setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (window.clearTimeout(t), reject(signal.reason)), { once: true });
  });
}

/**
 * Transcribe a recording of any length up to MAX_RECORDING_SECONDS: decode it in the browser, cut it into parts under
 * Vercel's request limit, send three at a time, and join the text. Nothing is stored; finished parts stay in `cache`.
 */
export async function transcribeRecording(
  file: File,
  { signal, onProgress, cache }: { signal: AbortSignal; onProgress: (p: Progress) => void; cache: PartCache },
): Promise<string> {
  if (file.size > MAX_RECORDING_BYTES) {
    throw new StopError("The file is larger than 500 MB. Save the recording as MP3 or M4A, or split it into shorter files.");
  }
  if (cache.key !== recordingKey(file)) {
    cache.key = recordingKey(file);
    cache.texts.clear();
  }
  onProgress({ phase: "reading" });
  const { samples, seconds } = await decode(file);
  if (signal.aborted) throw signal.reason;
  const parts = planParts(samples, PART_RATE);
  const total = parts.length;
  const report = () => onProgress({ phase: "transcribing", done: cache.texts.size, total, seconds });
  report();

  let next = 0;
  let failed = false;
  const worker = async () => {
    // After one part fails for good, the others finish what they are sending but start nothing new.
    while (!failed && next < total) {
      const i = next++;
      if (cache.texts.has(i)) continue;
      const slice = samples.subarray(parts[i][0], parts[i][1]);
      try {
        const text = isSilent(slice, PART_RATE) ? "" : await sendPart(encodeWav(slice, PART_RATE), i, signal);
        cache.texts.set(i, text);
      } catch (err) {
        failed = true;
        throw err;
      }
      report();
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(CONCURRENT_PARTS, total) }, worker));
  } catch (err) {
    if (signal.aborted) throw err;
    const first = parts.findIndex((_, i) => !cache.texts.has(i));
    const where = total > 1 && first >= 0 ? `Part ${first + 1} of ${total} wasn't transcribed. ` : "";
    const reason = err instanceof Error ? err.message : "Transcription failed.";
    throw new StopError(`${where}${reason}${total > 1 && cache.texts.size ? " Press Transcribe again to continue from there." : ""}`);
  }
  return toTranscript(parts.map((_, i) => cache.texts.get(i) ?? ""));
}
