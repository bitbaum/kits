/**
 * A sentence about the sound goes on from what the deck has now: "darker" said
 * twice is darker still, and "less echo" leaves some of it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyTouchToDeck,
  createDeck,
  createDesk,
  further,
  readSay,
  saidIn,
  settled,
  type Beat,
  type Catalogue,
  type Strip,
  type Touch,
} from "@bitbaum/soundkit";

const NOTHING = {
  tracks: [],
  genres: [],
  regions: [],
  eras: [],
  moods: [],
  vibes: [],
} as unknown as Catalogue;

/** A desk with a record on it, and the way from a sentence to its knobs. */
function deck() {
  const clock = { t: 0 };
  const decks = [0, 1].map(() => {
    const d = createDeck({ stretch: { schedule() {} }, now: () => clock.t });
    d.loaded(200, null);
    return d;
  }) as [ReturnType<typeof createDeck>, ReturnType<typeof createDeck>];
  const silent = new Proxy({}, { get: () => () => {} }) as Strip;
  const desk = createDesk({ decks, strips: [silent, silent], now: () => clock.t });
  const drums = { on: false, pump: 0 };
  const beat = {
    setBass() {},
    setKey() {},
    setBpm() {},
    setLevel() {},
    level: () => 0.45,
    playing: () => drums.on,
    pump: () => drums.pump,
    setPump: (v: number) => void (drums.pump = v),
    groove: () => null,
    setGroove() {},
    start: () => void (drums.on = true),
    stop: () => void (drums.on = false),
  } as unknown as Beat;
  const doing = (t: Touch): Touch => {
    applyTouchToDeck(t, { desk, decks, deck: 0, beat, piece: null });
    return t;
  };
  const say = (words: string): Touch => {
    const { change } = readSay(words, NOTHING, { ...saidIn("en"), loaded: true });
    return doing(settled(change ?? assert.fail(words), { desk, deck: 0, beat }));
  };
  const at = (what: "filter" | "low" | "high" | "wobble") => desk.value(`a.${what}`);
  return { say, doing, at, pads: () => desk.pads.on(0), drums };
}

test("more of the same goes on from there, and never past the end", () => {
  const d = deck();
  const heard = [0, 1, 2, 3, 4, 5].map(() => (d.say("darker"), d.at("filter")));
  heard.slice(1).forEach((v, i) => assert.ok(v < heard[i]!, `${v} after ${heard[i]}`));
  assert.ok(heard.every((v) => v >= -1));
  d.say("more bass");
  const once = d.at("low");
  d.say("more bass");
  assert.ok(d.at("low") > once && d.at("low") <= 1);
  d.say("more echo");
  const echo = d.pads().echo;
  d.say("more echo");
  assert.ok(d.pads().echo > echo && d.pads().echo <= 1);
});

test("less is less of what is there, and none only where somebody wants none", () => {
  const d = deck();
  d.say("less echo");
  assert.equal(d.pads().echo, 0, "there was none");
  d.say("with echo");
  const all = d.pads().echo;
  d.say("a bit less echo");
  const less = d.pads().echo;
  assert.ok(less > all / 2 && less < all);
  d.say("turn the echo down");
  assert.ok(d.pads().echo > 0 && d.pads().echo < less);
  d.say("the echo is too loud");
  d.say("less echo");
  assert.equal(d.pads().echo, 0, "so little that nobody would hear it");
  d.say("with echo");
  d.say("no echo");
  assert.equal(d.pads().echo, 0);
});

test("a little is a little, however much there was", () => {
  const d = deck();
  d.say("lots of echo");
  d.say("a little echo");
  assert.equal(d.pads().echo, 0.3);
  d.say("a little more echo");
  assert.ok(d.pads().echo > 0.3 && d.pads().echo < 0.6);
  d.say("echo at 80%");
  assert.equal(d.pads().echo, 0.8);
  d.say("echo at 20%");
  assert.equal(d.pads().echo, 0.2);
});

test("the other way is about as it was, and once more goes past it", () => {
  const d = deck();
  d.say("more bass");
  d.say("less bass");
  assert.equal(d.at("low"), 0);
  d.say("less bass");
  assert.ok(d.at("low") < -0.3);
  d.say("brighter");
  d.say("darker");
  assert.equal(d.at("filter"), 0);
});

test("brighter, for what lies under water, is nearer to the surface", () => {
  const d = deck();
  d.say("under water");
  const deep = d.pads().water;
  d.say("brighter");
  assert.ok(d.pads().water > 0 && d.pads().water < deep);
  assert.equal(d.at("filter"), 0);
});

test("what pumps asks for drums, and more of it goes on as everything does", () => {
  const d = deck();
  d.say("make it pump");
  assert.equal(d.drums.on, true);
  const much = d.drums.pump;
  d.say("less pumping");
  assert.ok(d.drums.pump > 0 && d.drums.pump < much);
  d.say("no sidechain");
  assert.equal(d.drums.pump, 0);
});

test("a bit more, too much and the opposite go on from what was settled", () => {
  const d = deck();
  const done = d.say("darker");
  const was = d.at("filter");
  const on = further(done, 0.5) ?? assert.fail();
  d.doing(on.touch);
  assert.ok(d.at("filter") < was);
  d.doing((further(done, -2) ?? assert.fail()).touch);
  assert.ok(d.at("filter") > 0);
  const echo = d.say("with echo");
  d.doing((further(echo, -0.5) ?? assert.fail()).touch);
  assert.ok(d.pads().echo > 0 && d.pads().echo < 0.6);
});
