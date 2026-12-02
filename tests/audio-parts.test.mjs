// Unit tests for long-recording preparation (lib/audio/parts.ts). Node runs the TypeScript directly (type stripping).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  encodeWav,
  isSilent,
  MAX_PART_SECONDS,
  mixToMono,
  PART_RATE,
  planParts,
  toTranscript,
} from "../lib/audio/parts.ts";

/** "Speech": a 200 Hz tone at about a third of full scale, with optional pauses (silence) at given seconds. */
function speech(seconds, pauses = [], rate = PART_RATE) {
  const s = new Int16Array(Math.round(seconds * rate));
  for (let i = 0; i < s.length; i++) s[i] = Math.round(10000 * Math.sin((2 * Math.PI * 200 * i) / rate));
  for (const [from, to] of pauses) s.fill(0, Math.round(from * rate), Math.round(to * rate));
  return s;
}

test("a one-hour recording becomes parts under Vercel's 4.5 MB request limit", () => {
  const samples = speech(60 * 60);
  const parts = planParts(samples, PART_RATE);
  assert.equal(parts[0][0], 0);
  assert.equal(parts.at(-1)[1], samples.length);
  for (let i = 1; i < parts.length; i++) assert.equal(parts[i][0], parts[i - 1][1], "parts are contiguous");
  for (const [a, b] of parts) {
    assert.ok(b - a <= MAX_PART_SECONDS * PART_RATE, "no part is longer than two minutes");
    const wavBytes = 44 + (b - a) * 2;
    assert.ok(wavBytes < 4_000_000, `part of ${wavBytes} bytes stays under 4 MB, leaving room for the upload envelope`);
  }
  assert.ok(parts.length >= 30 && parts.length <= 40, `${parts.length} parts for an hour`);
});

test("parts end in a pause near the two-minute mark, not mid-word", () => {
  const samples = speech(300, [[110, 110.6], [230, 230.5]]);
  const parts = planParts(samples, PART_RATE);
  const firstCut = parts[0][1] / PART_RATE;
  assert.ok(firstCut >= 110 && firstCut <= 110.6, `first cut at ${firstCut.toFixed(2)} s falls inside the pause`);
  const secondCut = parts[1][1] / PART_RATE;
  assert.ok(secondCut >= 230 && secondCut <= 230.5, `second cut at ${secondCut.toFixed(2)} s falls inside the pause`);
});

test("a short recording is one part", () => {
  const samples = speech(45);
  assert.deepEqual(planParts(samples, PART_RATE), [[0, samples.length]]);
});

test("silence is detected so it is not sent", () => {
  assert.equal(isSilent(new Int16Array(PART_RATE * 5), PART_RATE), true);
  const hiss = Int16Array.from({ length: PART_RATE * 5 }, (_, i) => (i % 2 ? 40 : -40));
  assert.equal(isSilent(hiss, PART_RATE), true, "faint hiss counts as silence");
  assert.equal(isSilent(speech(5), PART_RATE), false);
  assert.equal(isSilent(speech(5, [[0, 4.9]]), PART_RATE), false, "a moment of speech is enough");
});

test("stereo is mixed to mono and clipped to 16-bit", () => {
  const out = mixToMono([Float32Array.from([1, 0.5, -1, 2]), Float32Array.from([1, -0.5, -1, 2])]);
  assert.deepEqual([...out], [32767, 0, -32768, 32767]);
});

test("the WAV header describes 16 kHz mono 16-bit PCM", () => {
  const wav = encodeWav(Int16Array.from([0, 1000, -1000]), PART_RATE);
  const v = new DataView(wav.buffer);
  const str = (at, n) => String.fromCharCode(...wav.slice(at, at + n));
  assert.equal(str(0, 4), "RIFF");
  assert.equal(str(8, 4), "WAVE");
  assert.equal(v.getUint16(22, true), 1, "mono");
  assert.equal(v.getUint32(24, true), 16000, "sample rate");
  assert.equal(v.getUint16(34, true), 16, "bits per sample");
  assert.equal(v.getUint32(40, true), 6, "data bytes");
  assert.equal(v.getInt16(46, true), 1000);
  assert.equal(wav.length, 50);
});

test("text without line breaks is laid out as paragraphs, breaking after questions", () => {
  const t = toTranscript([
    "Good afternoon. I noticed you missed three deadlines this month. Is something going on? Yes, ma'am. I help at my aunt's store after class.",
    "",
    "Okay. Can you finish the worksheets by Friday? Yes, I can.",
  ]);
  assert.deepEqual(t.split("\n"), [
    "Good afternoon. I noticed you missed three deadlines this month. Is something going on?",
    "Yes, ma'am. I help at my aunt's store after class.",
    "Okay. Can you finish the worksheets by Friday?",
    "Yes, I can.",
  ]);
});

test("the transcriber's own turn breaks are kept, one paragraph per turn", () => {
  const t = toTranscript([
    "Good afternoon. How have you been this week?\n\nI'm okay, ma'am. A little tired.\n\nI noticed you missed three deadlines. Is something going on?",
  ]);
  assert.deepEqual(t.split("\n"), [
    "Good afternoon. How have you been this week?",
    "I'm okay, ma'am. A little tired.",
    "I noticed you missed three deadlines. Is something going on?",
  ]);
});

test("a sentence cut at a part boundary is joined back together", () => {
  const t = toTranscript(["I have been helping at my aunt's store after class, so I get home", "late and I can't finish my worksheets.\n\nI see."]);
  assert.deepEqual(t.split("\n"), [
    "I have been helping at my aunt's store after class, so I get home late and I can't finish my worksheets.",
    "I see.",
  ]);
});

test("long speech without questions is split into paragraphs of about 400 characters", () => {
  const sentence = "The student described the week in detail and the adviser listened carefully. ";
  const lines = toTranscript([sentence.repeat(40)]).split("\n");
  assert.ok(lines.length >= 6);
  for (const l of lines) assert.ok(l.length < 600, `paragraph of ${l.length} characters`);
});

test("a run-on with no punctuation is still broken up", () => {
  const lines = toTranscript(["word ".repeat(1000)]).split("\n");
  assert.ok(lines.length >= 4);
  for (const l of lines) assert.ok(l.length <= 1500);
});

test("empty parts give an empty transcript", () => {
  assert.equal(toTranscript(["", "  "]), "");
});
