/**
 * Long recordings, prepared in the browser (no DOM APIs here, so the logic is testable in Node).
 *
 * Vercel accepts at most 4.5 MB per request, so a recording is decoded to 16 kHz mono speech audio and cut into parts
 * of at most two minutes (16-bit WAV: 32 kB per second, about 3.8 MB per part). Each part is cut at the quietest
 * moment near its end so words are not split. The parts are transcribed one by one and the text joined again.
 */

/** Speech-quality sample rate for transcription. */
export const PART_RATE = 16000;
/** Longest part: 120 s × 32 kB/s ≈ 3.84 MB of WAV, safely under the 4.5 MB request limit. */
export const MAX_PART_SECONDS = 120;
/** How far back from the 2-minute mark to look for a pause. */
export const SEARCH_SECONDS = 20;
/** Longest recording Kindra accepts (decoding happens in the browser's memory). */
export const MAX_RECORDING_SECONDS = 90 * 60;
/** Largest audio file (MP3, WAV, WebM) the browser loads whole. MP4, M4A and MOV are read in pieces, at any size. */
export const MAX_RECORDING_BYTES = 500 * 1024 * 1024;

const FRAME_SECONDS = 0.05;
/** A part whose loudest 50 ms frame stays below this level (about −44 dBFS) is treated as silence and skipped. */
const SILENCE_RMS = 200;

/**
 * Streams decoded audio (any rate, any channels) down to mono at `outRate`, averaging the input samples that fall in
 * each output sample's window: a simple low-pass that keeps speech clear without aliasing hiss.
 */
export class Downsampler {
  private readonly outRate: number;
  private chunks: Int16Array[] = [];
  private cur = new Int16Array(1 << 16);
  private fill = 0;
  private acc = 0;
  private n = 0;
  private pos = 0;
  private boundary = -1;
  private ratio = 0;

  constructor(outRate = PART_RATE) {
    this.outRate = outRate;
  }

  /** Seconds of output so far. */
  get seconds() {
    return (this.chunks.length * this.cur.length + this.fill) / this.outRate;
  }

  push(channels: Float32Array[], inRate: number) {
    if (this.boundary < 0 || this.ratio !== inRate / this.outRate) {
      this.ratio = inRate / this.outRate;
      this.boundary = this.pos + this.ratio;
    }
    const frames = channels[0]?.length ?? 0;
    const k = channels.length;
    for (let i = 0; i < frames; i++) {
      let v = 0;
      for (let c = 0; c < k; c++) v += channels[c][i];
      this.acc += v / k;
      this.n++;
      this.pos++;
      while (this.pos >= this.boundary) {
        this.emit(this.acc / this.n);
        this.acc = 0;
        this.n = 0;
        this.boundary += this.ratio;
      }
    }
  }

  private emit(v: number) {
    if (this.fill === this.cur.length) {
      this.chunks.push(this.cur);
      this.cur = new Int16Array(1 << 16);
      this.fill = 0;
    }
    this.cur[this.fill++] = v >= 1 ? 32767 : v <= -1 ? -32768 : Math.round(v * 32767);
  }

  finish(): Int16Array {
    if (this.n > 0) this.emit(this.acc / this.n);
    this.n = 0;
    const out = new Int16Array(this.chunks.length * this.cur.length + this.fill);
    let o = 0;
    for (const c of this.chunks) {
      out.set(c, o);
      o += c.length;
    }
    out.set(this.cur.subarray(0, this.fill), o);
    return out;
  }
}

/** Mix decoded channels (−1…1 floats) into one 16-bit channel. */
export function mixToMono(channels: Float32Array[]): Int16Array {
  const n = channels[0]?.length ?? 0;
  const out = new Int16Array(n);
  const k = channels.length;
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let c = 0; c < k; c++) v += channels[c][i];
    v /= k;
    out[i] = v >= 1 ? 32767 : v <= -1 ? -32768 : Math.round(v * 32767);
  }
  return out;
}

function frameRms(samples: Int16Array, from: number, to: number): number {
  let sum = 0;
  for (let i = from; i < to; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

/**
 * Split a recording into [start, end) sample ranges of at most `maxSeconds`. A part that would run past the limit ends
 * in the quietest 50 ms frame of its last `searchSeconds`.
 */
export function planParts(
  samples: Int16Array,
  rate: number,
  maxSeconds = MAX_PART_SECONDS,
  searchSeconds = SEARCH_SECONDS,
): Array<[number, number]> {
  const max = Math.floor(maxSeconds * rate);
  const search = Math.min(Math.floor(searchSeconds * rate), max - 1);
  const frame = Math.max(1, Math.floor(FRAME_SECONDS * rate));
  const parts: Array<[number, number]> = [];
  let start = 0;
  while (start < samples.length) {
    if (samples.length - start <= max) {
      parts.push([start, samples.length]);
      break;
    }
    const limit = start + max;
    let cut = limit;
    let quietest = Infinity;
    for (let f = limit - frame; f >= limit - search; f -= frame) {
      const rms = frameRms(samples, f, f + frame);
      if (rms < quietest) {
        quietest = rms;
        cut = f + Math.floor(frame / 2);
      }
    }
    parts.push([start, cut]);
    start = cut;
  }
  return parts;
}

/** True when nothing in the part is louder than background hiss (so it is not worth sending). */
export function isSilent(samples: Int16Array, rate: number): boolean {
  const frame = Math.max(1, Math.floor(FRAME_SECONDS * rate));
  for (let f = 0; f < samples.length; f += frame) {
    if (frameRms(samples, f, Math.min(samples.length, f + frame)) >= SILENCE_RMS) return false;
  }
  return true;
}

/** A 16-bit PCM mono WAV file. */
export function encodeWav(samples: Int16Array, rate: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(bytes.buffer);
  const text = (at: number, s: string) => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true); // fmt chunk size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); // bytes per second
  v.setUint16(32, 2, true); // block align
  v.setUint16(34, 16, true); // bits per sample
  text(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, samples[i], true);
  return bytes;
}

const ENDS_SENTENCE = /[.!?…]["'”’)\]]*$/;

/** Group sentences into paragraphs of about `target` characters, optionally ending one after each question. */
function group(text: string, target: number, breakOnQuestions: boolean): string[] {
  const sentences = text.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)\s*/g) ?? [text];
  const lines: string[] = [];
  let cur = "";
  const push = () => {
    if (cur.trim()) lines.push(cur.trim());
    cur = "";
  };
  for (const s of sentences) {
    // A run-on with no punctuation: break it at a space so no paragraph gets unreasonably long.
    let rest = s;
    while (rest.length > 1500) {
      const at = rest.lastIndexOf(" ", 1500);
      const cutAt = at > 0 ? at : 1500;
      cur += rest.slice(0, cutAt);
      push();
      rest = rest.slice(cutAt).trimStart();
    }
    cur += rest;
    const isQuestion = /\?["'”’)\]]*\s*$/.test(rest);
    if (cur.length >= target || (breakOnQuestions && isQuestion && cur.trim().length >= 40)) push();
  }
  push();
  return lines;
}

/**
 * Join the parts' text and lay it out as paragraphs, one per line (Kindra numbers each line as a source paragraph).
 * When the transcriber already broke the text into turns (it usually does when the voice changes), those breaks are
 * kept and only very long turns are split. Otherwise a paragraph ends after a question (often where the speaker
 * changes) or at about `target` characters. A sentence cut at a part boundary is joined back together.
 */
export function toTranscript(parts: string[], target = 400): string {
  const lines: string[] = [];
  for (const raw of parts) {
    const text = raw.trim();
    if (!text) continue;
    const hasTurns = text.includes("\n");
    const paragraphs = hasTurns ? text.split(/\s*\n\s*/).filter(Boolean) : [text];
    let first = true;
    for (const p of paragraphs) {
      for (const line of group(p.replace(/\s+/g, " "), hasTurns ? target * 2 : target, !hasTurns)) {
        // Only a part's first line can continue the previous part's unfinished sentence.
        const prev = lines.at(-1);
        if (first && prev !== undefined && !ENDS_SENTENCE.test(prev)) lines[lines.length - 1] = `${prev} ${line}`;
        else lines.push(line);
        first = false;
      }
    }
  }
  return lines.join("\n");
}

/** Readable length, for progress text: "58 min" or "45 s". */
export const formatDuration = (seconds: number) =>
  seconds >= 90 ? `${Math.round(seconds / 60)} min` : `${Math.max(1, Math.round(seconds))} s`;
