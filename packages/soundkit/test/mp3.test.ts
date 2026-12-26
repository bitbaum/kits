import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cutMp3,
  mapMp3,
  mp3Of,
  mp3Seconds,
  packMp3,
  seeded,
  unpackMp3,
  type Mp3Map,
} from "@bitbaum/soundkit";

/**
 * MP3s that say in every frame which one it is, and a decoder that makes of
 * each what a real one would make of real ones: it is late by what the encoder
 * put before the music, by 529 samples more, and needs the frames before one to
 * hear it rightly. So it can be checked to the sample what a stretch gives.
 */
const RATE = 44100;
const EACH = 1152;
const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
/** A frame leans on so many before it. */
const LEANS = 9;
const long = (kbps: number, pad: number) => Math.floor((144000 * kbps) / RATE) + pad;

/** `gap`: the silence before and after the music, as an encoder says it; without it the file says nothing of itself. */
function made(frames: number, o: { gap?: [number, number]; name?: boolean } = {}): Uint8Array {
  const out: number[] = [];
  const say = (text: string) => out.push(...[...text].map((x) => x.charCodeAt(0)));
  const word = (n: number) =>
    out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  if (o.name) {
    // the name of the piece before it: 300 bytes
    say("ID3");
    out.push(3, 0, 0, 0, 0, 2, 44);
    for (let k = 0; k < 300; k++) out.push(k % 251);
  }
  const head = (at: number, pad: number) => (0xfffb0000 | (at << 12) | (pad << 9)) >>> 0;
  if (o.gap) {
    const from = out.length;
    word(head(5, 0));
    for (let k = 0; k < 32; k++) out.push(0);
    say("Xing");
    word(15);
    word(frames);
    word(0);
    for (let k = 0; k < 104; k++) out.push(0);
    say("LAME3.100");
    while (out.length < from + 36 + 141) out.push(0);
    const n = (o.gap[0] << 12) | o.gap[1];
    out.push((n >>> 16) & 255, (n >>> 8) & 255, n & 255);
    while (out.length < from + long(64, 0)) out.push(0);
  }
  for (let k = 0; k < frames; k++) {
    const at = 3 + Math.floor(seeded(k + 1) * 9);
    const pad = seeded(k + 501) < 0.5 ? 1 : 0;
    const from = out.length;
    word(head(at, pad));
    word(k);
    while (out.length < from + long(KBPS[at] as number, pad)) out.push(0);
  }
  if (o.name) say("TAG and the name once more");
  return Uint8Array.from(out);
}
/** What the music is at a second. */
const music = (t: number) => Math.sin(t * 700);

/** What a browser makes of such a file at `rate`. Where it did not have the frames before one, it hears nothing it can say. */
function decoded(file: Uint8Array, rate: number): Float32Array {
  const map = mapMp3(file) as Mp3Map;
  const view = new DataView(file.buffer, file.byteOffset);
  const numbers: number[] = [];
  for (let p = map.at[0] as number; numbers.length < map.frames;) {
    numbers.push(view.getUint32(p + 4));
    const head = view.getUint32(p);
    p += long(KBPS[(head >>> 12) & 15] as number, (head >>> 9) & 1);
  }
  const first = numbers[0] as number;
  numbers.forEach((n, k) => assert.equal(n, first + k, "frame after frame"));
  // what the file says of itself is taken off its beginning
  const late = map.gap ? map.gap[0] + 529 : 0;
  const n = Math.floor(
    ((map.frames * EACH - (map.gap ? map.gap[0] + map.gap[1] : 0)) * rate) / RATE,
  );
  const whole = GAP[0] + 529; // so late the whole file is, whatever this stretch says
  return Float32Array.from({ length: n }, (_, k) => {
    const coded = (k * RATE) / rate + late; // sample of what the frames hold
    if (first && coded < (LEANS + 1) * EACH) return NaN;
    return music((first * EACH + coded - whole) / RATE);
  });
}
const GAP: [number, number] = [576, 1234];

test("a map says in which byte which frame is, and survives being one short line", () => {
  const file = made(700, { gap: GAP, name: true });
  const map = mapMp3(file) as Mp3Map;
  assert.equal(map.rate, RATE);
  assert.equal(map.channels, 2);
  assert.equal(map.size, file.length);
  assert.equal(map.frames, 700);
  assert.deepEqual(map.gap, GAP);
  assert.equal(map.at.length, Math.ceil(700 / 49) + 1);
  const view = new DataView(file.buffer);
  map.at.slice(0, -1).forEach((p, i) => {
    assert.equal(view.getUint32(p) >>> 21, 0x7ff);
    assert.equal(view.getUint32(p + 4), 49 * i);
  });
  assert.equal(mp3Seconds(map), (700 * EACH - GAP[0] - GAP[1]) / RATE);
  assert.deepEqual(unpackMp3(packMp3(map)), map);
  assert.ok(packMp3(map).length < 120);
  const bare = mapMp3(made(60)) as Mp3Map;
  assert.equal(bare.gap, null);
  assert.deepEqual(unpackMp3(packMp3(bare)), bare);
});

test("what is no MP3, or changes on the way, has no map, and one that was cut off ends sooner", () => {
  assert.equal(mapMp3(new Uint8Array(2000)), null);
  assert.equal(
    mapMp3(Uint8Array.from("RIFF....WAVEfmt ".split("").map((x) => x.charCodeAt(0)))),
    null,
  );
  assert.equal(mapMp3(new Uint8Array(0)), null);
  assert.equal(unpackMp3("no map"), null);
  const file = made(120, { gap: GAP });
  const cut = mapMp3(file.subarray(0, file.length - 40)) as Mp3Map;
  assert.equal(cut.frames, 119);
  const odd = file.slice();
  const map = mapMp3(file) as Mp3Map;
  odd[map.at[1] as number] = 0;
  assert.equal(mapMp3(odd), null, "something in it that is no frame");
  const other = file.slice();
  other[(map.at[1] as number) + 2] = ((other[(map.at[1] as number) + 2] as number) & 0xf3) | 4;
  assert.equal(mapMp3(other), null, "another sample rate from there on");
});

test("a stretch of it gives what the whole has there, to the sample, at 44.1 and at 48 kHz", () => {
  const file = made(900, { gap: GAP, name: true });
  const map = unpackMp3(packMp3(mapMp3(file) as Mp3Map)) as Mp3Map;
  const seconds = mp3Seconds(map);
  for (const rate of [44100, 48000]) {
    const whole = decoded(file, rate);
    assert.ok(Math.abs((whole[rate] as number) - music(1)) < 1e-6);
    for (let k = 0; k < 40; k++) {
      const from = k === 0 ? 0 : Math.floor(seeded(k + 40) * (seconds - 4) * rate);
      const to =
        k === 1
          ? Math.floor(seconds * rate)
          : from + Math.floor((0.02 + 3 * seeded(k + 90)) * rate);
      const cut = cutMp3(map, rate, from, to);
      const [a, z] = cut.bytes;
      assert.ok(
        a >= 0 && z <= file.length && z - a < ((to - from) / rate) * 40000 + 90000,
        "no more than it takes",
      );
      const part = decoded(new Uint8Array(mp3Of(map, cut, file.subarray(a, z))), rate);
      const is = part.subarray(cut.skip, cut.skip + to - from);
      assert.equal(is.length, to - from);
      let off = 0;
      is.forEach((v, i) => (off = Math.max(off, Math.abs(v - (whole[from + i] as number)))));
      assert.ok(off < 1e-5, `${rate}: ${from} to ${to} is off by ${off}`);
    }
  }
});

test("a stretch says the same of itself as the whole file, and that the silence is only before it", () => {
  const file = made(300, { gap: GAP });
  const map = mapMp3(file) as Mp3Map;
  const cut = cutMp3(map, RATE, 100000, 200000);
  const part = mapMp3(new Uint8Array(mp3Of(map, cut, file.subarray(...cut.bytes)))) as Mp3Map;
  assert.deepEqual(part.gap, [GAP[0], 0]);
  assert.equal(part.frames, cut.frames);
  // where the file says nothing, nothing is put before it
  const bare = made(300);
  const m = mapMp3(bare) as Mp3Map;
  const c = cutMp3(m, RATE, 100000, 200000);
  assert.deepEqual(new Uint8Array(mp3Of(m, c, bare.subarray(...c.bytes))), bare.slice(...c.bytes));
});
