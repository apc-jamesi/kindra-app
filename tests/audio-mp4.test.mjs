// Unit tests for the MP4 sound-track reader (lib/audio/mp4.ts) and the streaming downsampler (lib/audio/parts.ts).
// The MP4 files are built byte by byte here, so the tests need no fixtures.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isMp4, Mp4Error, openMp4Audio, parseAudioSpecificConfig } from "../lib/audio/mp4.ts";
import { Downsampler } from "../lib/audio/parts.ts";

const cat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) (out.set(p, o), (o += p.length));
  return out;
};
const u8 = (...v) => Uint8Array.from(v);
const u16 = (v) => u8(v >> 8, v & 255);
const u32 = (v) => u8((v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255);
const u64 = (v) => cat(u32(Math.floor(v / 2 ** 32)), u32(v >>> 0));
const ascii = (s) => Uint8Array.from([...s].map((c) => c.charCodeAt(0)));
const box = (type, ...body) => {
  const payload = cat(...body);
  return cat(u32(8 + payload.length), ascii(type), payload);
};
const full = (type, version, flags, ...body) => box(type, u8(version), u8((flags >> 16) & 255, (flags >> 8) & 255, flags & 255), ...body);

// AAC-LC, 44.1 kHz, stereo: object type 2, rate index 4, channel configuration 2.
const ASC = u8(0x12, 0x10);
const esds = full(
  "esds", 0, 0,
  u8(3, 25), u16(1), u8(0), // ES_Descriptor
  u8(4, 17), u8(0x40, 0x15), u8(0, 0, 0), u32(128000), u32(128000), // DecoderConfigDescriptor
  u8(5, 2), ASC, // DecoderSpecificInfo
  u8(6, 1, 2), // SLConfigDescriptor
);
const mp4a = box("mp4a", new Uint8Array(6), u16(1), u16(0), new Uint8Array(6), u16(2), u16(16), u16(0), u16(0), u32(44100 * 65536), esds);

function trak({ id, handler, stbl, timescale = 44100, duration = 0 }) {
  return box(
    "trak",
    full("tkhd", 0, 3, u32(0), u32(0), u32(id), new Uint8Array(68)),
    box(
      "mdia",
      full("mdhd", 0, 0, u32(0), u32(0), u32(timescale), u32(duration), u32(0)),
      full("hdlr", 0, 0, u32(0), ascii(handler), new Uint8Array(12), u8(0)),
      box("minf", box("stbl", ...stbl)),
    ),
  );
}

const reader = (bytes) => async (offset, length) => bytes.slice(offset, offset + length);
const frames = (n, size, seed) => Array.from({ length: n }, (_, i) => Uint8Array.from({ length: size + i }, (_, k) => (seed + i * 7 + k) & 255));

test("an ordinary MP4 with the index at the end: finds the sound track behind a video track and reads every frame", async () => {
  const audio = frames(5, 20, 1);
  const videoJunk = new Uint8Array(300).fill(0xee);
  // mdat layout: [video][audio 0,1,2][video][audio 3,4]
  const ftyp = box("ftyp", ascii("isom"), u32(512), ascii("isommp42"));
  const mdatBody = cat(videoJunk, audio[0], audio[1], audio[2], videoJunk, audio[3], audio[4]);
  const mdat = box("mdat", mdatBody);
  const chunk1 = ftyp.length + 8 + videoJunk.length;
  const chunk2 = chunk1 + audio[0].length + audio[1].length + audio[2].length + videoJunk.length;
  const audioStbl = [
    full("stsd", 0, 0, u32(1), mp4a),
    full("stts", 0, 0, u32(1), u32(5), u32(1024)),
    full("stsc", 0, 0, u32(2), u32(1), u32(3), u32(1), u32(2), u32(2), u32(1)),
    full("stsz", 0, 0, u32(0), u32(5), ...audio.map((a) => u32(a.length))),
    full("stco", 0, 0, u32(2), u32(chunk1), u32(chunk2)),
  ];
  const videoStbl = [full("stsd", 0, 0, u32(0)), full("stsz", 0, 0, u32(0), u32(0))];
  const moov = box(
    "moov",
    full("mvhd", 0, 0, new Uint8Array(96)),
    trak({ id: 1, handler: "vide", stbl: videoStbl }),
    trak({ id: 2, handler: "soun", stbl: audioStbl, duration: 5 * 1024 }),
  );
  const file = cat(ftyp, mdat, moov);

  assert.equal(await isMp4(reader(file)), true);
  const a = await openMp4Audio(reader(file), file.length, { batchBytes: 64, maxGap: 0, prefetch: 2 });
  assert.equal(a.codec, "mp4a.40.2");
  assert.equal(a.sampleRate, 44100);
  assert.equal(a.channels, 2);
  assert.deepEqual([...a.description], [0x12, 0x10]);
  assert.equal(a.frameCount, 5);
  assert.ok(Math.abs(a.durationSeconds - (5 * 1024) / 44100) < 1e-9);
  const got = [];
  for await (const f of a.frames()) got.push(f);
  assert.deepEqual(got.map((f) => [...f.data]), audio.map((x) => [...x]), "exact frame bytes, in order");
  assert.deepEqual(got.map((f) => +f.seconds.toFixed(6)), [0, 1, 2, 3, 4].map((i) => +((i * 1024) / 44100).toFixed(6)));
});

test("with default reads, frames on both sides of a small video gap come from one read", async () => {
  const audio = frames(4, 30, 9);
  const gap = new Uint8Array(1000).fill(0xaa);
  const ftyp = box("ftyp", ascii("isom"), u32(512), ascii("isommp42"));
  const mdat = box("mdat", audio[0], audio[1], gap, audio[2], audio[3]);
  const c1 = ftyp.length + 8;
  const c2 = c1 + audio[0].length + audio[1].length + gap.length;
  const stbl = [
    full("stsd", 0, 0, u32(1), mp4a),
    full("stts", 0, 0, u32(1), u32(4), u32(1024)),
    full("stsc", 0, 0, u32(1), u32(1), u32(2), u32(1)),
    full("stsz", 0, 0, u32(0), u32(4), ...audio.map((x) => u32(x.length))),
    full("stco", 0, 0, u32(2), u32(c1), u32(c2)),
  ];
  const file = cat(ftyp, mdat, box("moov", trak({ id: 1, handler: "soun", stbl, duration: 4096 })));
  const a = await openMp4Audio(reader(file), file.length);
  const reads = [];
  const counting = async (o, l) => (reads.push([o, l]), file.slice(o, o + l));
  const b = await openMp4Audio(counting, file.length);
  reads.length = 0;
  const got = [];
  for await (const f of b.frames()) got.push([...f.data]);
  assert.deepEqual(got, audio.map((x) => [...x]));
  assert.equal(reads.length, 1, "one read covers both chunks and the gap");
  assert.equal(a.frameCount, 4);
});

test("a fragmented MP4 (moof boxes): reads every frame across fragments", async () => {
  const audio = frames(5, 16, 50);
  const emptyStbl = [
    full("stsd", 0, 0, u32(1), mp4a),
    full("stts", 0, 0, u32(0)),
    full("stsc", 0, 0, u32(0)),
    full("stsz", 0, 0, u32(0), u32(0)),
    full("stco", 0, 0, u32(0)),
  ];
  const moov = box(
    "moov",
    full("mvhd", 0, 0, new Uint8Array(96)),
    trak({ id: 1, handler: "soun", stbl: emptyStbl }),
    box("mvex", full("trex", 0, 0, u32(1), u32(1), u32(1024), u32(0), u32(0))),
  );
  const fragment = (seq, start, list) => {
    const build = (dataOffset) =>
      box(
        "moof",
        full("mfhd", 0, 0, u32(seq)),
        box(
          "traf",
          full("tfhd", 0, 0x020000, u32(1)),
          full("tfdt", 1, 0, u64(start)),
          full("trun", 0, 0x000201, u32(list.length), u32(dataOffset), ...list.map((f) => u32(f.length))),
        ),
      );
    const moof = build(build(0).length + 8);
    return cat(moof, box("mdat", ...list));
  };
  const file = cat(box("ftyp", ascii("iso5"), u32(0)), moov, fragment(1, 0, audio.slice(0, 3)), fragment(2, 3 * 1024, audio.slice(3)));

  const a = await openMp4Audio(reader(file), file.length);
  assert.equal(a.frameCount, 5);
  assert.ok(Math.abs(a.durationSeconds - (5 * 1024) / 44100) < 1e-9);
  const got = [];
  for await (const f of a.frames()) got.push(f);
  assert.deepEqual(got.map((f) => [...f.data]), audio.map((x) => [...x]));
  assert.equal(+got[3].seconds.toFixed(6), +((3 * 1024) / 44100).toFixed(6), "fragment start time from tfdt");
});

test("a video with no sound track says so", async () => {
  const moov = box("moov", trak({ id: 1, handler: "vide", stbl: [full("stsd", 0, 0, u32(0))] }));
  const file = cat(box("ftyp", ascii("isom"), u32(0)), moov);
  await assert.rejects(openMp4Audio(reader(file), file.length), (e) => e instanceof Mp4Error && e.code === "no-audio");
});

test("other formats are not mistaken for MP4", async () => {
  assert.equal(await isMp4(reader(cat(ascii("RIFF"), u32(100), ascii("WAVEfmt ")))), false);
  assert.equal(await isMp4(reader(cat(ascii("ID3"), new Uint8Array(20)))), false);
});

test("AudioSpecificConfig: object type, rate and channels", () => {
  assert.deepEqual(parseAudioSpecificConfig(u8(0x12, 0x10)), { objectType: 2, sampleRate: 44100, channels: 2 });
  assert.deepEqual(parseAudioSpecificConfig(u8(0x11, 0x90)), { objectType: 2, sampleRate: 48000, channels: 2 });
  assert.deepEqual(parseAudioSpecificConfig(u8(0x14, 0x08)), { objectType: 2, sampleRate: 16000, channels: 1 });
});

test("the downsampler turns 48 kHz stereo into 16 kHz mono of the right length and level", () => {
  const d = new Downsampler(16000);
  const second = (v) => Float32Array.from({ length: 48000 }, () => v);
  for (let i = 0; i < 3; i++) d.push([second(0.5), second(0.5)], 48000); // in pieces, as decoders deliver it
  const out = d.finish();
  assert.ok(Math.abs(out.length - 48000) <= 1, `${out.length} samples for 3 s`);
  assert.ok(out.every((v) => Math.abs(v - 16384) <= 1), "level kept");
});

test("the downsampler handles 44.1 kHz and keeps a 200 Hz tone", () => {
  const d = new Downsampler(16000);
  const tone = Float32Array.from({ length: 44100 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 200 * i) / 44100));
  d.push([tone], 44100);
  const out = d.finish();
  assert.ok(Math.abs(out.length - 16000) <= 1, `${out.length} samples for 1 s`);
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(peak > 15500 && peak < 16500, `peak ${peak} close to half scale`);
});
