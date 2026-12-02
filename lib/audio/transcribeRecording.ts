import { isMp4, Mp4Error, openMp4Audio, type Reader } from "./mp4";
import {
  Downsampler,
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

export type Progress =
  | { phase: "reading"; video?: boolean; fraction?: number }
  | { phase: "transcribing"; done: number; total: number; seconds: number };

/** Finished parts, kept by the caller so pressing Transcribe again continues where a failed run stopped. */
export type PartCache = { key: string; texts: Map<number, string> };

const CONCURRENT_PARTS = 3;
const ATTEMPTS = 3;

/** Identifies one chosen file, so cached parts are never reused for a different recording. */
export const recordingKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

class StopError extends Error {}

const tooLong = (seconds: number) =>
  new StopError(
    `The recording is ${formatDuration(seconds)} long. Kindra handles up to ${formatDuration(MAX_RECORDING_SECONDS)}; split it into shorter files.`,
  );

/**
 * MP4, M4A and MOV: read only the sound track, in pieces, and decode it with WebCodecs. A phone video of several GB
 * never has to fit in memory; only the 16 kHz speech audio is kept (about 115 MB for an hour).
 * Returns null when this path can't be used here (not an MP4, no WebCodecs, or a sound format the browser can't
 * decode), so the caller can fall back to decoding the whole file.
 */
async function decodeMp4(
  file: File,
  signal: AbortSignal,
  onFraction: (f: number) => void,
): Promise<{ samples: Int16Array; seconds: number } | null> {
  const read: Reader = async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer());
  if (!(await isMp4(read))) return null;
  let audio;
  try {
    audio = await openMp4Audio(read, file.size);
  } catch (err) {
    if (err instanceof Mp4Error && err.code === "no-audio") throw new StopError("This video has no sound track, so there is nothing to transcribe.");
    return null;
  }
  if (audio.durationSeconds > MAX_RECORDING_SECONDS + 1) throw tooLong(audio.durationSeconds);
  if (typeof AudioDecoder === "undefined") return null;
  const config: AudioDecoderConfig = {
    codec: audio.codec,
    sampleRate: audio.sampleRate,
    numberOfChannels: audio.channels,
    description: audio.description,
  };
  if (!(await AudioDecoder.isConfigSupported(config).catch(() => ({ supported: false }))).supported) return null;

  const out = new Downsampler(PART_RATE);
  let failure: unknown = null;
  const decoder = new AudioDecoder({
    output: (data) => {
      try {
        const channels = Array.from({ length: data.numberOfChannels }, (_, c) => {
          const plane = new Float32Array(data.numberOfFrames);
          data.copyTo(plane, { planeIndex: c, format: "f32-planar" });
          return plane;
        });
        out.push(channels, data.sampleRate);
      } catch (err) {
        failure = err;
      } finally {
        data.close();
      }
    },
    error: (err) => {
      failure = err;
    },
  });
  decoder.configure(config);
  let readBytes = 0;
  let lastReport = 0;
  try {
    for await (const f of audio.frames()) {
      if (signal.aborted) throw signal.reason;
      if (failure) break;
      decoder.decode(new EncodedAudioChunk({ type: "key", timestamp: Math.round(f.seconds * 1e6), data: f.data }));
      readBytes += f.bytes;
      if (readBytes - lastReport > audio.audioBytes / 100) {
        lastReport = readBytes;
        onFraction(readBytes / audio.audioBytes);
      }
      // Keep the decoder's queue short so encoded frames don't pile up in memory.
      if (decoder.decodeQueueSize > 64) await new Promise((r) => decoder.addEventListener("dequeue", r, { once: true }));
    }
    if (!failure) await decoder.flush();
  } finally {
    if (decoder.state !== "closed") decoder.close();
  }
  if (signal.aborted) throw signal.reason;
  if (failure) throw new StopError("The sound in this file couldn't be decoded. Export it as MP4 (AAC) or M4A and try again.");
  return { samples: out.finish(), seconds: audio.durationSeconds };
}

/** Decode any format the browser can play, straight to 16 kHz (decodeAudioData resamples to the context's rate). */
async function decode(file: File): Promise<{ samples: Int16Array; seconds: number }> {
  if (file.size > MAX_RECORDING_BYTES) {
    throw new StopError(
      "The file is larger than 500 MB. Use MP4, M4A or MOV (read in pieces at any size), or split the recording into shorter files.",
    );
  }
  const ctx = new OfflineAudioContext({ numberOfChannels: 1, length: 1, sampleRate: PART_RATE });
  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new StopError("This browser couldn't read the recording. Try an MP3, M4A, MP4 or WAV file.");
  }
  if (buffer.duration > MAX_RECORDING_SECONDS) throw tooLong(buffer.duration);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  return { samples: mixToMono(channels), seconds: buffer.duration };
}

/** What is being recorded; it tunes the transcriber's hint (who is speaking, in what setting). */
export type RecordingKind = "conference" | "meeting";

async function sendPart(wav: Uint8Array<ArrayBuffer>, index: number, signal: AbortSignal, kind: RecordingKind, dictation: boolean): Promise<string> {
  let lastError = "Transcription failed.";
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const body = new FormData();
    body.append("audio", new Blob([wav], { type: "audio/wav" }), `part-${index + 1}.wav`);
    body.append("kind", kind);
    if (dictation) body.append("dictation", "1");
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
  {
    signal,
    onProgress,
    cache,
    kind = "conference",
    dictation = false,
  }: {
    signal: AbortSignal;
    onProgress: (p: Progress) => void;
    cache: PartCache;
    kind?: RecordingKind;
    /** One adviser speaking their notes (a voice note), rather than a recorded conversation. */
    dictation?: boolean;
  },
): Promise<string> {
  if (cache.key !== recordingKey(file)) {
    cache.key = recordingKey(file);
    cache.texts.clear();
  }
  const video = file.type.startsWith("video/") || /\.(mp4|mov|m4v)$/i.test(file.name);
  onProgress({ phase: "reading", video });
  const decoded =
    (await decodeMp4(file, signal, (fraction) => onProgress({ phase: "reading", video, fraction }))) ?? (await decode(file));
  const { samples, seconds } = decoded;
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
        const text = isSilent(slice, PART_RATE) ? "" : await sendPart(encodeWav(slice, PART_RATE), i, signal, kind, dictation);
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
