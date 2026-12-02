/**
 * Finds the AAC sound track in an MP4, M4A or MOV file and lists where each encoded audio frame sits, without loading
 * the file. Only the index boxes and the audio frames are read, so a multi-gigabyte phone video costs a few MB of reads
 * per minute of sound. No DOM APIs here: the reader is a function, so Node tests can run it on bytes in memory.
 *
 * Supports ordinary files (sample tables in moov, at the start or the end) and fragmented files (moof boxes, as written
 * by screen recorders and browsers).
 */

/** Read `length` bytes at `offset` (fewer at the end of the file). */
export type Reader = (offset: number, length: number) => Promise<Uint8Array>;

export type Mp4ErrorCode = "not-mp4" | "no-audio" | "unsupported-codec" | "bad-file";

export class Mp4Error extends Error {
  readonly code: Mp4ErrorCode;
  constructor(code: Mp4ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface Mp4Audio {
  /** WebCodecs codec string, e.g. "mp4a.40.2" (AAC-LC). */
  codec: string;
  sampleRate: number;
  channels: number;
  /** AudioSpecificConfig, passed to the decoder as `description`. */
  description: Uint8Array;
  durationSeconds: number;
  frameCount: number;
  /** Total bytes of encoded audio, for progress. */
  audioBytes: number;
  /** Encoded frames in order, read in batches of neighbouring frames. */
  frames(): AsyncGenerator<{ data: Uint8Array; seconds: number; bytes: number }>;
}

const u16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const i32 = (b: Uint8Array, o: number) => u32(b, o) | 0;
const u64 = (b: Uint8Array, o: number) => u32(b, o) * 2 ** 32 + u32(b, o + 4);
const fourcc = (b: Uint8Array, o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

interface Box {
  type: string;
  /** Offset of the box (header included). */
  start: number;
  /** Offset of the payload. */
  body: number;
  end: number;
}

/** Child boxes inside a buffer region. */
function* boxes(b: Uint8Array, from: number, to: number): Generator<Box> {
  let o = from;
  while (o + 8 <= to) {
    let size = u32(b, o);
    let header = 8;
    if (size === 1) {
      if (o + 16 > to) return;
      size = u64(b, o + 8);
      header = 16;
    } else if (size === 0) size = to - o;
    if (size < header || o + size > to) return;
    yield { type: fourcc(b, o + 4), start: o, body: o + header, end: o + size };
    o += size;
  }
}

const child = (b: Uint8Array, parent: Box, type: string) => {
  for (const x of boxes(b, parent.body, parent.end)) if (x.type === type) return x;
  return undefined;
};
const path = (b: Uint8Array, parent: Box, ...types: string[]) => {
  let cur: Box | undefined = parent;
  for (const t of types) cur = cur && child(b, cur, t);
  return cur;
};

/** Top-level boxes of the file, read header by header (no payloads). */
async function topLevel(read: Reader, size: number): Promise<Box[]> {
  const out: Box[] = [];
  let o = 0;
  while (o + 8 <= size) {
    const h = await read(o, 16);
    let len = u32(h, 0);
    let header = 8;
    if (len === 1) {
      len = u64(h, 8);
      header = 16;
    } else if (len === 0) len = size - o;
    if (len < header) break;
    out.push({ type: fourcc(h, 4), start: o, body: o + header, end: Math.min(size, o + len) });
    o += len;
  }
  return out;
}

/** Reads an MPEG-4 descriptor's tag and size (size uses up to four 7-bit bytes). */
function descriptor(b: Uint8Array, o: number) {
  const tag = b[o++];
  let size = 0;
  for (let i = 0; i < 4; i++) {
    const v = b[o++];
    size = (size << 7) | (v & 0x7f);
    if (!(v & 0x80)) break;
  }
  return { tag, size, body: o };
}

/** The AudioSpecificConfig inside an esds box. */
function audioSpecificConfig(b: Uint8Array, esds: Box): Uint8Array | null {
  let o = esds.body + 4; // version and flags
  const es = descriptor(b, o);
  if (es.tag !== 3) return null;
  o = es.body + 2; // ES_ID
  const flags = b[o++];
  if (flags & 0x80) o += 2; // stream dependence
  if (flags & 0x40) o += 1 + b[o]; // URL
  if (flags & 0x20) o += 2; // OCR stream
  const dc = descriptor(b, o);
  if (dc.tag !== 4) return null;
  if (b[dc.body] !== 0x40 && b[dc.body] !== 0x66 && b[dc.body] !== 0x67) return null; // MPEG-4 or MPEG-2 AAC
  const dsi = descriptor(b, dc.body + 13);
  if (dsi.tag !== 5 || dsi.size === 0) return null;
  return b.slice(dsi.body, dsi.body + dsi.size);
}

const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

/** Object type, rate and channels from an AudioSpecificConfig (ISO 14496-3). */
export function parseAudioSpecificConfig(asc: Uint8Array) {
  let bit = 0;
  const bits = (n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++, bit++) v = (v << 1) | ((asc[bit >> 3] >> (7 - (bit & 7))) & 1);
    return v;
  };
  let objectType = bits(5);
  if (objectType === 31) objectType = 32 + bits(6);
  const rateIndex = bits(4);
  const sampleRate = rateIndex === 15 ? bits(24) : AAC_RATES[rateIndex] ?? 0;
  const channels = bits(4);
  return { objectType, sampleRate, channels };
}

interface Track {
  id: number;
  timescale: number;
  duration: number;
  entry: { type: string; channels: number; sampleRate: number; asc: Uint8Array | null };
  stbl: Box | undefined;
}

function audioTrack(m: Uint8Array, moov: Box): Track | null {
  for (const trak of boxes(m, moov.body, moov.end)) {
    if (trak.type !== "trak") continue;
    const hdlr = path(m, trak, "mdia", "hdlr");
    if (!hdlr || fourcc(m, hdlr.body + 8) !== "soun") continue;
    const tkhd = child(m, trak, "tkhd");
    const mdhd = path(m, trak, "mdia", "mdhd");
    if (!tkhd || !mdhd) continue;
    const id = m[tkhd.body] === 1 ? u32(m, tkhd.body + 20) : u32(m, tkhd.body + 12);
    const v1 = m[mdhd.body] === 1;
    const timescale = u32(m, mdhd.body + (v1 ? 20 : 12));
    const duration = v1 ? u64(m, mdhd.body + 24) : u32(m, mdhd.body + 16);
    const stbl = path(m, trak, "mdia", "minf", "stbl");
    const stsd = stbl && child(m, stbl, "stsd");
    if (!stsd) continue;
    const entry = [...boxes(m, stsd.body + 8, stsd.end)][0];
    if (!entry) continue;
    const e = entry.body;
    const version = u16(m, e + 8);
    const channels = u16(m, e + 16);
    const sampleRate = u32(m, e + 24) >>> 16;
    // Child boxes follow the fixed fields; QuickTime sound descriptions v1/v2 are longer, and MOV files may wrap
    // the esds in a "wave" box, so search for it rather than assume a position.
    let asc: Uint8Array | null = null;
    const childrenAt = e + (version === 1 ? 44 : version === 2 ? 64 : 28);
    for (let o = childrenAt; o + 8 <= entry.end; o++) {
      if (fourcc(m, o + 4) === "esds") {
        const size = u32(m, o);
        if (size >= 12 && o + size <= entry.end) asc = audioSpecificConfig(m, { type: "esds", start: o, body: o + 8, end: o + size });
        break;
      }
    }
    return { id, timescale, duration, entry: { type: entry.type, channels, sampleRate, asc }, stbl };
  }
  return null;
}

/** Sample offsets, sizes and times from an ordinary (non-fragmented) sample table. */
function sampleTable(m: Uint8Array, stbl: Box, timescale: number) {
  const stsz = child(m, stbl, "stsz");
  const stsc = child(m, stbl, "stsc");
  const stco = child(m, stbl, "stco");
  const co64 = child(m, stbl, "co64");
  const stts = child(m, stbl, "stts");
  if (!stsz || !stsc || !(stco || co64) || !stts) return null;
  const fixed = u32(m, stsz.body + 4);
  const count = u32(m, stsz.body + 8);
  const sizes = new Uint32Array(count);
  for (let i = 0; i < count; i++) sizes[i] = fixed || u32(m, stsz.body + 12 + i * 4);

  const chunkBox = (stco ?? co64)!;
  const chunks = u32(m, chunkBox.body + 4);
  const chunkOffset = (i: number) => (stco ? u32(m, stco.body + 8 + i * 4) : u64(m, co64!.body + 8 + i * 8));

  const offsets = new Float64Array(count);
  const stscCount = u32(m, stsc.body + 4);
  let sample = 0;
  for (let e = 0; e < stscCount && sample < count; e++) {
    const first = u32(m, stsc.body + 8 + e * 12) - 1;
    const per = u32(m, stsc.body + 12 + e * 12);
    const next = e + 1 < stscCount ? u32(m, stsc.body + 8 + (e + 1) * 12) - 1 : chunks;
    for (let c = first; c < next && sample < count; c++) {
      let o = chunkOffset(c);
      for (let k = 0; k < per && sample < count; k++, sample++) {
        offsets[sample] = o;
        o += sizes[sample];
      }
    }
  }

  const times = new Float64Array(count);
  const sttsCount = u32(m, stts.body + 4);
  let t = 0;
  let s = 0;
  for (let e = 0; e < sttsCount && s < count; e++) {
    const n = u32(m, stts.body + 8 + e * 8);
    const delta = u32(m, stts.body + 12 + e * 8);
    for (let k = 0; k < n && s < count; k++, s++) {
      times[s] = t / timescale;
      t += delta;
    }
  }
  return { offsets, sizes, times, count: Math.min(sample, count) };
}

/** Sample offsets, sizes and times from the moof boxes of a fragmented file. */
async function fragmentTable(read: Reader, top: Box[], m: Uint8Array, moov: Box, track: Track) {
  let defDuration = 0;
  let defSize = 0;
  const mvex = child(m, moov, "mvex");
  if (mvex) {
    for (const trex of boxes(m, mvex.body, mvex.end)) {
      if (trex.type === "trex" && u32(m, trex.body + 4) === track.id) {
        defDuration = u32(m, trex.body + 12);
        defSize = u32(m, trex.body + 16);
      }
    }
  }
  const offsets: number[] = [];
  const sizes: number[] = [];
  const times: number[] = [];
  let clock = 0;
  for (const moof of top) {
    if (moof.type !== "moof") continue;
    const b = await read(moof.start, moof.end - moof.start);
    const root: Box = { type: "moof", start: 0, body: 8, end: b.length };
    for (const traf of boxes(b, root.body, root.end)) {
      if (traf.type !== "traf") continue;
      const tfhd = child(b, traf, "tfhd");
      if (!tfhd || u32(b, tfhd.body + 4) !== track.id) continue;
      const flags = u32(b, tfhd.body) & 0xffffff;
      let o = tfhd.body + 8;
      let base = moof.start;
      if (flags & 0x01) {
        base = u64(b, o);
        o += 8;
      }
      if (flags & 0x02) o += 4;
      let duration = defDuration;
      let size = defSize;
      if (flags & 0x08) {
        duration = u32(b, o);
        o += 4;
      }
      if (flags & 0x10) size = u32(b, o);
      const tfdt = child(b, traf, "tfdt");
      if (tfdt) clock = b[tfdt.body] === 1 ? u64(b, tfdt.body + 4) : u32(b, tfdt.body + 4);
      let pos = base;
      for (const trun of boxes(b, traf.body, traf.end)) {
        if (trun.type !== "trun") continue;
        const tf = u32(b, trun.body) & 0xffffff;
        const n = u32(b, trun.body + 4);
        let p = trun.body + 8;
        if (tf & 0x01) {
          pos = base + i32(b, p);
          p += 4;
        }
        if (tf & 0x04) p += 4;
        for (let k = 0; k < n; k++) {
          let d = duration;
          let sz = size;
          if (tf & 0x100) {
            d = u32(b, p);
            p += 4;
          }
          if (tf & 0x200) {
            sz = u32(b, p);
            p += 4;
          }
          if (tf & 0x400) p += 4;
          if (tf & 0x800) p += 4;
          offsets.push(pos);
          sizes.push(sz);
          times.push(clock / track.timescale);
          pos += sz;
          clock += d;
        }
      }
    }
  }
  return {
    offsets: Float64Array.from(offsets),
    sizes: Uint32Array.from(sizes),
    times: Float64Array.from(times),
    count: offsets.length,
    end: clock / track.timescale,
  };
}

/** True when the file starts like an ISO media file (MP4, M4A, MOV). */
export async function isMp4(read: Reader): Promise<boolean> {
  const h = await read(0, 12);
  return h.length >= 8 && ["ftyp", "moov", "wide", "free", "mdat", "skip"].includes(fourcc(h, 4));
}

/** How the frames are read: window size, the largest gap of other data read through, and reads kept in flight. */
export interface ReadPlan {
  batchBytes?: number;
  maxGap?: number;
  prefetch?: number;
}

/** Locate the AAC sound track and plan its reads. Throws Mp4Error when there is nothing usable. */
export async function openMp4Audio(
  read: Reader,
  fileSize: number,
  { batchBytes = 4 << 20, maxGap = 256 << 10, prefetch = 4 }: ReadPlan = {},
): Promise<Mp4Audio> {
  const top = await topLevel(read, fileSize);
  const moovBox = top.find((x) => x.type === "moov");
  if (!moovBox) throw new Mp4Error(top.length ? "bad-file" : "not-mp4", "The file's index (moov) is missing; it may be incomplete.");
  const m = await read(moovBox.start, moovBox.end - moovBox.start);
  const moov: Box = { type: "moov", start: 0, body: moovBox.body - moovBox.start, end: m.length };
  const track = audioTrack(m, moov);
  if (!track) throw new Mp4Error("no-audio", "This file has no sound track.");
  if (track.entry.type !== "mp4a" || !track.entry.asc) {
    throw new Mp4Error("unsupported-codec", `The sound is stored as "${track.entry.type.trim()}", not AAC.`);
  }
  const asc = parseAudioSpecificConfig(track.entry.asc);

  // Fragmented files keep an empty sample table in moov and list the frames in moof boxes instead.
  let table = track.stbl ? sampleTable(m, track.stbl, track.timescale) : null;
  let duration = track.duration / track.timescale;
  if (!table || table.count === 0) {
    const frag = await fragmentTable(read, top, m, moov, track);
    table = frag;
    duration = frag.end;
  }
  if (!table || table.count === 0) throw new Mp4Error("no-audio", "The sound track is empty.");
  const { offsets, sizes, times, count } = table;
  let audioBytes = 0;
  for (let i = 0; i < count; i++) audioBytes += sizes[i];

  return {
    codec: `mp4a.40.${asc.objectType}`,
    sampleRate: asc.sampleRate || track.entry.sampleRate,
    channels: asc.channels || track.entry.channels,
    description: track.entry.asc,
    durationSeconds: duration || (count ? times[count - 1] : 0),
    frameCount: count,
    audioBytes,
    async *frames() {
      // Plan read windows: neighbouring frames, plus the video bytes between them when the gap is small. In a video
      // the sound is interleaved every few tens of kB, and one 4 MB read is far cheaper in a browser than hundreds of
      // tiny ones.
      const windows: Array<[number, number]> = [];
      let i = 0;
      while (i < count) {
        const start = offsets[i];
        let end = start + sizes[i];
        let j = i + 1;
        while (j < count && offsets[j] >= end && offsets[j] - end <= maxGap && offsets[j] + sizes[j] - start <= batchBytes) {
          end = offsets[j] + sizes[j];
          j++;
        }
        windows.push([i, j]);
        i = j;
      }
      const load = ([a, b]: [number, number]) => {
        const p = read(offsets[a], offsets[b - 1] + sizes[b - 1] - offsets[a]);
        p.catch(() => {}); // a read still in flight when the caller stops must not surface as unhandled
        return p;
      };
      // Keep a few reads in flight while the caller decodes.
      const queue: Promise<Uint8Array>[] = [];
      let next = 0;
      while (queue.length < prefetch && next < windows.length) queue.push(load(windows[next++]));
      for (const [a, b] of windows) {
        const buf = await queue.shift()!;
        if (next < windows.length) queue.push(load(windows[next++]));
        const base = offsets[a];
        for (let k = a; k < b; k++) {
          yield { data: buf.subarray(offsets[k] - base, offsets[k] - base + sizes[k]), seconds: times[k], bytes: sizes[k] };
        }
      }
    },
  };
}
