import test from "node:test";
import assert from "node:assert/strict";
import {
  compose,
  checkScore,
  scoreSeconds,
  toWav,
  parseKey,
  FEELINGS,
  VIBES,
  type Score,
} from "@bitbaum/soundkit";

test("every feeling composes, within bounds, for many seeds", () => {
  assert.deepEqual([...FEELINGS].sort(), [...VIBES].sort());
  for (const f of FEELINGS)
    for (let seed = 1; seed <= 40; seed++) {
      const s = compose(f, { seed });
      assert.deepEqual(checkScore(s), [], `${f} ${seed}`);
      assert.ok(parseKey(s.key), s.key);
      assert.ok(
        s.lead.length > 8 && s.pad.length > 20,
        `${f} ${seed}: ${s.lead.length} ${s.pad.length}`,
      );
      const len = scoreSeconds(s);
      assert.ok(len > 80 && len < 260, `${f} ${seed}: ${len}`);
    }
});

test("the same feeling and seed are the same piece; another seed is another", () => {
  assert.deepEqual(compose("Tender", { seed: 7 }), compose("Tender", { seed: 7 }));
  assert.notDeepEqual(compose("Tender", { seed: 7 }).lead, compose("Tender", { seed: 8 }).lead);
});

test("it stays in one scale, and chords move by small steps", () => {
  for (const f of FEELINGS)
    for (let seed = 1; seed <= 10; seed++) {
      const s = compose(f, { seed });
      const used = new Set([...s.pad, ...s.lead, ...s.bass].map((n) => n.note % 12));
      assert.ok(used.size <= 7, `${f} ${seed}: ${used.size} notes`);
      const chords = new Map<number, number[]>();
      for (const n of s.pad) chords.set(n.at, [...(chords.get(n.at) ?? []), n.note]);
      const list = [...chords.values()];
      const low = list.map((c) => Math.min(...c));
      low
        .slice(1)
        .forEach((x, i) =>
          assert.ok(Math.abs(x - (low[i] as number)) <= 9, `${f} ${seed}: ${low}`),
        );
    }
});

test("the melody has an idea that comes back", () => {
  const s = compose("Melancholic", { seed: 3 });
  const rhythm = (bar: number) =>
    s.lead
      .filter((n) => n.at >= bar * 4 && n.at < bar * 4 + 8)
      .map((n) => n.at - bar * 4)
      .join();
  assert.ok(rhythm(8));
  assert.equal(rhythm(8), rhythm(10));
});

test("drums when asked, none when refused, and a wrong name is refused", () => {
  assert.equal(compose("Serene", { groove: "drum and bass" }).drums?.groove, "drum and bass");
  assert.ok(compose("Serene", { groove: "drum and bass" }).bpm >= 160);
  for (let seed = 1; seed < 20; seed++)
    assert.equal(compose("Playful", { seed, groove: false }).drums, null);
  assert.throws(() => compose("Serene", { groove: "polka" }));
  assert.throws(() => compose("Bored"));
});

test("a score from outside is checked", () => {
  const s = compose("Dark");
  assert.ok(checkScore({ ...s, bpm: 9000 }).length);
  assert.ok(checkScore({ ...s, voice: "scream" } as unknown as Score).length);
  assert.ok(checkScore({ ...s, lead: [{ at: 0, beats: 1, note: 300, loud: 1 }] }).length);
  assert.ok(checkScore({ ...s, drums: { groove: "constructor", from: 0, to: 1 } }).length);
});

test("a WAV file says what it holds", () => {
  const w = toWav({
    length: 3,
    sampleRate: 8000,
    numberOfChannels: 1,
    getChannelData: () => new Float32Array([0, 1, -2]),
  });
  assert.equal(w.length, 50);
  assert.equal(String.fromCharCode(...w.slice(0, 4)), "RIFF");
  const v = new DataView(w.buffer);
  assert.deepEqual(
    [v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true)],
    [0, 32767, -32767],
  );
});
