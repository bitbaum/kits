import test from "node:test";
import assert from "node:assert/strict";
import {
  createBeat,
  createDeck,
  createMixer,
  applyTouch,
  readTouch,
  anotherGroove,
  driveCurve,
  evenGroove,
  grooveBass,
  grooveFor,
  grooveHit,
  inThree,
  nearestStep,
  stepAt,
  tapTempo,
  tempoFor,
  DRUMS,
  GIVES,
  GROOVES,
  STEPS,
  drumSounds,
  fuller,
  joins,
  kitFor,
  TICKS,
  type AudioLike,
  type Cue,
  type Drum,
  type Groove,
  type Track,
} from "@bitbaum/soundkit";
import { EVEN } from "../dist/beat.js";

const g = (n: string) => GROOVES[n] as Groove;

/** An audio context that writes down what was started and when. */
function fakeCtx() {
  const started: { kind: string; at: number; hz?: number; long?: number }[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
  });
  const node = (kind: string) => {
    const n = {
      kind,
      type: "",
      gain: param(),
      frequency: param(),
      Q: param(),
      buffer: null as { length: number } | null,
      connect: (to: unknown) => to,
      start(at: number) {
        started.push({
          kind,
          at,
          hz: n.frequency.value,
          ...(n.buffer ? { long: n.buffer.length } : {}),
        });
      },
      stop() {},
    };
    return n;
  };
  const ctx = {
    currentTime: 0,
    sampleRate: 100,
    createGain: () => node("gain"),
    createOscillator: () => node("osc"),
    createBiquadFilter: () => node("filter"),
    createBufferSource: () => node("noise"),
    createBuffer: (_c: number, n: number) => ({
      length: n,
      getChannelData: () => new Float32Array(n),
    }),
  };
  return { ctx: ctx as unknown as BaseAudioContext & { currentTime: number }, started };
}
/** The moments a drum of a groove's kit was struck: each is known by how long it rings. */
const strikesOf = (started: { at: number; long?: number }[], groove: string, drum: Drum) => {
  const long = drumSounds(kitFor(groove), 100)[drum].length;
  return started.filter((s) => s.long === long).map((s) => s.at);
};
function machine() {
  const { ctx, started } = fakeCtx();
  let tick = () => {};
  const beat = createBeat({
    ctx,
    to: {} as AudioNode,
    ahead: () => 0.1,
    every: (fn) => {
      tick = fn;
      return () => (tick = () => {});
    },
  });
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 50); i++) {
      (ctx as { currentTime: number }).currentTime += 0.02;
      tick();
    }
  };
  return { beat, ctx, started, run };
}

test("grooves: every line is one bar or two, and of known signs", () => {
  for (const [name, x] of Object.entries(GROOVES)) {
    for (const [d, line] of Object.entries(x.drums)) {
      assert.ok([16, 32].includes(line.length), `${name} ${d}: ${line.length}`);
      assert.match(line, /^[xo.-]+$/, `${name} ${d}`);
      assert.ok((DRUMS as readonly string[]).includes(d));
    }
    assert.ok([16, 32].includes(x.bass.length), `${name} bass: ${x.bass.length}`);
    assert.match(x.bass, /^[058_.]+$/, name);
    assert.ok(x.bpm >= x.range[0] && x.bpm <= x.range[1], name);
  }
  assert.equal(grooveHit(g("house"), "kick", 20), 1);
  assert.deepEqual(grooveBass(g("drum and bass"), 0), { semitones: 0, steps: 6 });
  assert.equal(grooveBass(g("drum and bass"), 1), null);
});

test("grooves in three: the one and the last beat of a bar stay where they are", () => {
  for (const [name, x] of Object.entries(GROOVES)) {
    const w = inThree(x);
    for (const [d, line] of Object.entries(w.drums)) {
      assert.ok([12, 24].includes(line.length), `${name} ${d}: ${line.length}`);
      const four = x.drums[d as keyof typeof x.drums] as string;
      for (let bar = 0; bar < line.length / 12; bar++) {
        assert.equal(line.slice(bar * 12, bar * 12 + 4), four.slice(bar * 16, bar * 16 + 4));
        assert.equal(
          line.slice(bar * 12 + 8, bar * 12 + 12),
          four.slice(bar * 16 + 12, bar * 16 + 16),
        );
      }
    }
    assert.ok([12, 24].includes(w.bass.length), `${name} bass`);
    assert.equal(w.bpm, x.bpm);
    assert.equal(inThree(x), w, "made once");
  }
});

test("a waltz: three beats to a bar, and a bar begins on a beat", () => {
  const { beat, ctx, started, run } = machine();
  beat.setGroove("trip hop");
  beat.setBpm(60);
  beat.setBass(false);
  assert.equal(beat.metre(), 4);
  beat.setMetre(3);
  assert.deepEqual(beat.grid().downs, [0, 3]);
  beat.start(1);
  run(13.5);
  // the noise of a snare and the click of a kick are both noises: the kick's tone falls from 160
  const kicks = () => strikesOf(started, "trip hop", "kick");
  const ones = kicks().filter((t) => Math.abs(((t - 1) % 3) - 0) < 1e-6);
  assert.deepEqual(ones, [1, 4, 7, 10, 13]);
  assert.ok(beat.step() < 24);
  // in the middle of a bar it goes on in four: every stroke still on the same beats, none of them twice
  const n = started.length;
  beat.setMetre(4);
  const from = ctx.currentTime;
  run(9);
  const after = kicks().filter((t) => t > from + 0.1);
  const first = after[0] as number;
  assert.ok(Math.abs(first - Math.round(first)) < 1e-6, `${first}`);
  assert.ok(first - from < 1.1 && after.includes(first + 4), `${after}`);
  const strokes = started.slice(n).map((s) => `${s.kind}${s.hz}${s.at.toFixed(4)}`);
  assert.equal(
    new Set(strokes.filter((s) => s.startsWith("osc"))).size,
    strokes.filter((s) => s.startsWith("osc")).length,
  );
});

test("played by hand in three: the round is six beats long", () => {
  const { beat, started, run } = machine();
  beat.setMetre(3);
  beat.setBpm(120); // a round is 3 seconds
  beat.record(true);
  run(2.8); // 2.75 into it: the last eighth, step 22
  beat.hit("snare");
  assert.equal(beat.mine().snare?.[22], 1);
  const noises = () => started.filter((s) => s.kind === "noise").length;
  run(2.9);
  assert.equal(noises(), 1);
  run(0.3);
  assert.equal(noises(), 2, "again after three seconds");
});

test("time: swing moves every second step, and a hand finds its step again", () => {
  assert.equal(stepAt(4, 120), 0.5);
  assert.ok(stepAt(1, 120, 0.6) > stepAt(1, 120));
  for (const swing of [0.5, 0.6])
    for (let s = 0; s < STEPS; s++)
      for (const off of [-0.03, 0, 0.03])
        assert.equal(nearestStep(stepAt(s, 90, swing) + off, 90, swing), s);
  assert.equal(nearestStep(stepAt(STEPS, 90) - 0.01, 90), 0, "just before the one is the one");
});

test("tempo: a piece's own beat when the groove can keep it, else the groove's", () => {
  assert.deepEqual(tempoFor(g("drum and bass"), 83), { bpm: 166, follows: true });
  assert.deepEqual(tempoFor(g("drum and bass"), 60), { bpm: 174, follows: false });
  assert.deepEqual(tempoFor(g("drum and bass")), { bpm: 174, follows: false });
  assert.deepEqual(tempoFor(g("trip hop"), 129), { bpm: 64.5, follows: true });
  assert.equal(grooveFor(null), "trip hop");
  assert.equal(tapTempo([0, 0.5, 1.01, 1.5, 2]), 120);
  assert.equal(tapTempo([0, 0.5]), null);
});

test("tempo: somebody who plays gives way a little, a machine's record does not", () => {
  assert.deepEqual(tempoFor(g("house"), 106), { bpm: 122, follows: false });
  assert.deepEqual(tempoFor(g("house"), 106, GIVES), { bpm: 112, follows: true });
  assert.equal(tempoFor(g("house"), 90, GIVES).follows, false, "but not as far as that");
  // the nearest way there: a waltz at 170 is counted at half, and stays as fast as it is
  assert.deepEqual(tempoFor(g("downtempo"), 170, GIVES), { bpm: 85, follows: true });
  const piece = (sound: object) => ({ sound }) as unknown as Track;
  for (let tempo = 40; tempo <= 200; tempo += 5) {
    const t = piece({ tempo });
    for (const name of [grooveFor(t), anotherGroove(grooveFor(t), t)])
      assert.ok(tempoFor(g(name), tempo, GIVES).follows, `${tempo}: ${name}`);
  }
  assert.equal(grooveFor(piece({ bpm: 90 })), "trip hop");
});

test("a recording of somebody who plays is drawn along the drums", () => {
  const { beat, ctx, run } = machine();
  const beats: number[] = [];
  for (let t = 0.4, i = 0; t < 90; i++) {
    beats.push(t);
    t += 0.7 * (1 + 0.1 * Math.sin(i / 3.4));
  }
  const deck = createDeck({ stretch: { schedule() {} }, now: () => ctx.currentTime, ahead: 0.03 });
  const downs = beats.map((_, i) => i).filter((i) => i % 4 === 0);
  deck.loaded(90, { beats, downs, bpm: 60 / 0.7, steady: 0.1, sure: 0.97 });
  deck.play();
  run(5);
  beat.setGroove("trip hop", 60 / 0.7, GIVES);
  beat.start(ctx.currentTime + 0.4);
  assert.ok(deck.sync(beat, true));
  const off = () => {
    // the drums' quarter notes, and where the recording's beats are at that moment
    const beatOf = (beat.positionAt(ctx.currentTime) * beat.bpm()) / 60;
    const o = deck.state().beat - beatOf;
    return Math.abs(o - Math.round(o));
  };
  let worst = 0;
  for (let i = 0; i < 500; i++) {
    run(0.1);
    deck.follow();
    // another tempo in the middle: it goes along
    if (i === 260) beat.setBpm(80);
    if ((i > 60 && i < 260) || i > 320) worst = Math.max(worst, off());
  }
  assert.ok(worst < 0.06, `${worst}`);
  assert.ok(deck.drawn());
  beat.stop();
  assert.ok(!deck.drawn(), "without the drums it is left to itself");
});

test("the loop runs on the audio clock: a steady kick, four to the bar", () => {
  const { beat, started, run } = machine();
  beat.setGroove("house");
  beat.setBpm(120);
  beat.setBass(false);
  beat.start();
  run(8.2);
  const kicks = strikesOf(started, "house", "kick");
  assert.equal(kicks.length, 17);
  kicks.slice(1).forEach((t, i) => assert.ok(Math.abs(t - (kicks[i] as number) - 0.5) < 1e-9));
  beat.stop();
  const n = started.length;
  run(2);
  assert.equal(started.length, n);
  assert.equal(beat.step(), -1);
});

test("after a long sleep it goes on, without a burst of what was missed", () => {
  const { beat, ctx, started, run } = machine();
  beat.setGroove("techno");
  beat.start();
  run(1);
  const n = started.length;
  (ctx as { currentTime: number }).currentTime += 600;
  run(0.1);
  assert.ok(started.length - n < 12, String(started.length - n));
});

test("played by hand: put on the nearest step, heard once now and then every round", () => {
  const { beat, started, run } = machine();
  beat.setBpm(120); // a round is 4 seconds
  beat.record(true);
  run(0.55); // the loop began at 0.05
  beat.hit("snare"); // 0.5 into it: step 4
  assert.equal(beat.mine().snare?.[4], 1);
  const noises = () => started.filter((s) => s.kind === "noise").length;
  assert.equal(noises(), 1);
  run(3);
  assert.equal(noises(), 1);
  run(1.2);
  assert.equal(noises(), 2, "again in the next round");
  beat.undo();
  assert.equal(beat.hasMine(), false);
  run(4);
  assert.equal(noises(), 2);
});

test("struck a moment early, the step does not sound twice", () => {
  const { beat, started, run } = machine();
  beat.setBpm(60); // a sixteenth is 0.25
  beat.record(true);
  run(0.94); // 0.89 in: step 4 is at 1.0, and not planned yet
  beat.hit("snare");
  assert.equal(beat.mine().snare?.[4], 1);
  run(1);
  assert.equal(started.filter((s) => s.kind === "noise").length, 1);
});

test("words: grooves, effects, how much, and no", () => {
  const read = (s: string) => readTouch(s).touch;
  assert.deepEqual(read("add drum and bass beats"), { beat: "drum and bass" });
  assert.deepEqual(read("Let's add beats to this song"), { beat: true });
  assert.deepEqual(read("house at 126 bpm with echo"), {
    bpm: 126,
    beat: "house",
    effects: { echo: 0.6 },
  });
  // so much of it, whatever there was before
  assert.deepEqual(read("distort it a little"), { effects: { drive: 0.3 }, exact: true });
  assert.deepEqual(read("a little more distortion"), { effects: { drive: 0.3 } });
  assert.deepEqual(read("reverb 80%"), { effects: { space: 0.8 }, exact: true });
  assert.deepEqual(read("no beat, more space"), { beat: false, effects: { space: 0.6 } });
  assert.deepEqual(read("without bass"), { bass: false, low: -1 });
  assert.equal(read("slowed").vinyl, true);
  assert.deepEqual(readTouch("add bagpipes").unknown, ["bagpipes"]);
  assert.deepEqual(readTouch("schlagzeug dazu", { schlagzeug: { beat: true } }), {
    touch: { beat: true },
    unknown: ["dazu"],
  });
});

test("a touch is carried out on the deck and its drums, and taken back", () => {
  const audio = (): AudioLike =>
    ({
      src: "",
      preload: "",
      volume: 1,
      currentTime: 0,
      duration: 100,
      paused: true,
      play: async () => {},
      pause() {},
      addEventListener() {},
    }) as unknown as AudioLike;
  const heard: [string, number][] = [];
  const out = { gain() {}, tone() {}, effect: (n: string, v: number) => void heard.push([n, v]) };
  const mixer = createMixer({ audio: [audio(), audio()], out: [out, out], src: (t) => t.id });
  const { beat } = machine();
  mixer.load(0, { id: "a", sound: { bpm: 83, motion: 0.2 }, key: "D minor" } as unknown as Track);
  applyTouch(readTouch("slowed drum and bass, distorted").touch, { mixer, deck: 0, beat });
  assert.equal(beat.playing(), true);
  assert.equal(beat.bpm(), 174, "83 slowed by three semitones no longer fits");
  assert.deepEqual(heard, [["drive", 0.6]]);
  assert.equal(mixer.deck(0).effects.drive, 0.6);
  assert.ok(Math.abs(mixer.deck(0).rate - 0.8409) < 1e-3);
  applyTouch({ reset: true }, { mixer, deck: 0, beat });
  assert.equal(beat.playing(), false);
  assert.deepEqual(mixer.deck(0).effects, { drive: 0, echo: 0, space: 0 });
  assert.equal(mixer.deck(0).rate, 1);
});

test("drive never goes past full scale and keeps its middle", () => {
  for (const a of [0.1, 0.5, 1]) {
    const c = driveCurve(a);
    assert.equal(c[512], 0);
    assert.ok(Math.max(...c) <= 1);
  }
});

test("beat: falls in with what plays, from its first stroke on", () => {
  const { beat, ctx, started, run } = machine();
  beat.setGroove("house", 122);
  beat.setBass(false);
  beat.start(1.5);
  run(1.3);
  assert.equal(started.length, 0, "it waits for its moment");
  run(0.5);
  assert.ok(Math.abs((started[0]?.at ?? 0) - 1.5) < 0.001);
  // the other one is a third of a bar away: it leaps there, and strikes nothing twice on the way
  const bar = 240 / 122;
  run(4);
  const before = started.length;
  beat.align(ctx.currentTime + 0.4);
  run(4);
  const kicks = strikesOf(started.slice(before), "house", "kick");
  const from = ctx.currentTime - 4 + 0.4;
  for (const k of kicks) {
    const off = (((k - from) % (bar / 4)) + bar / 4) % (bar / 4);
    assert.ok(Math.min(off, bar / 4 - off) < 0.002, `a kick at ${k}`);
  }
  assert.ok(kicks.length >= 7 && kicks.length <= 9, `${kicks.length} kicks`);
  // a hair beside it is made up a little at a time
  const at = ctx.currentTime + 3 * bar - ((ctx.currentTime - from) % bar) + 0.02;
  for (let i = 0; i < 12; i++) beat.align(at);
  run(0.5);
  const last = started.at(-1)?.at ?? 0;
  const eighth = bar / 16;
  const rest = (((last - at) % eighth) + eighth) % eighth;
  assert.ok(Math.min(rest, eighth - rest) < 0.012, `${rest}`);
});

test("grooves are as loud as each other: each one was measured", () => {
  for (const n of Object.keys(GROOVES)) {
    const v = evenGroove(n);
    assert.ok(v > 0.4 && v < 1.1, `${n}: ${v}`);
    assert.ok(n in EVEN, `${n} was never measured`);
  }
});

test("a guide says how many of them play, how loud, and on what note the bass stands", () => {
  const { beat, started, run } = machine();
  beat.setGroove("house");
  beat.setBpm(120);
  let cue: Cue = { full: TICKS, loud: 1, root: null, fill: false };
  beat.setGuide(() => cue);
  beat.start();
  run(3.8);
  assert.equal(strikesOf(started, "house", "kick").length, 0, "only what ticks");
  assert.ok(strikesOf(started, "house", "hat").length > 10);
  assert.equal(started.filter((s) => s.kind === "osc").length, 0, "no bass without a note for it");
  cue = { full: 1, loud: 1, root: 2, fill: false };
  run(4);
  assert.ok(strikesOf(started, "house", "kick").length >= 7);
  // D above the lowest F: 32.7 Hz, an octave and two half notes up
  const low = started.filter((s) => s.kind === "osc").map((s) => Math.round(s.hz ?? 0));
  assert.ok(low.includes(73), String(low));
  cue = { full: 0, loud: 1, root: null, fill: false };
  run(0.2);
  const n = started.length;
  run(3);
  assert.equal(started.length, n, "nothing where nobody can count");
});

test("the wheel for how many: the middle leaves the plan, the ends are all and only what ticks", () => {
  for (const planned of [0.2, 0.45, 0.75, 1]) {
    assert.equal(fuller(planned, 0.5), planned);
    assert.equal(fuller(planned, 1), 1);
    assert.equal(fuller(planned, 0), Math.min(planned, TICKS));
  }
  assert.equal(fuller(0, 0.3), 0);
  assert.ok(joins("hat", 1, TICKS) && !joins("kick", 1, TICKS) && !joins("snare", 0.28, 0.75));
});
