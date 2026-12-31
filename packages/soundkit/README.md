# @bitbaum/soundkit

Music a product may host, played well.

The Tlonix site plays music while people read: a catalogue of recordings, each
with its licence, a draw that follows the hour and the weather, a pill on every
page. A desktop companion will want the same catalogue ("play something calm"),
and so will the next site with a reading room. This package is the part they
share, extracted from the site's player (December 2026) with its draws
unchanged — a test replays the site's old arithmetic for 200 steps over 30
days and gets the same pieces.

No markup, no framework. One dependency: `@bitbaum/listkit`, for the filters.

```ts
import { defineCatalogue, createPlayer, creditsText, dayNumber } from "@bitbaum/soundkit";

const catalogue = defineCatalogue(await (await fetch("/data/music.json")).json()); // throws, naming every problem
const player = createPlayer({
  catalogue,
  audio: new Audio(),
  src: (t) => `/audio/${t.id}.mp3`,
  session: sessionStorage, // the piece and the second reached, across page loads
  local: localStorage, // the listener's narrowing, hidden and liked pieces
  weight: (t) => (isNight() && t.mood === "Night" ? 2.6 : 1), // the odds are the app's
});
player.subscribe(() => paint(player.track(), player.playing()));
player.setSelection({
  vibe: ["Passionate"],
  mood: ["Night"],
  region: ["East Asia"],
  instrumental: ["1"],
});
player.cue(); // draws the piece for this moment, so that the button can name it
player.setVolume(player.volume() + 0.15); // "louder": for this visit
await player.play(); // and the first press plays it
```

## What it decides

| Decision                                                                                                                                                                                                                                                                                                                                                | Why                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hostable means PD, CC0, CC BY or CC BY-SA** (`hostable`). NonCommercial and NoDerivatives are refused, and so is any licence the parser cannot name ("royalty free", "no copyright").                                                                                                                                                                 | The products that play music also sell services, so NC is out; every hosted file is re-encoded and faded, so ND is out.                                                                 |
| **Public domain must say why** (`licence.basis`). A CC licence must name its version or URL.                                                                                                                                                                                                                                                            | A composition and a recording are two rights; "Bach is old" covers one. CC BY 3.0 and 4.0 differ, and a credit must link the right deed.                                                |
| **The catalogue declares its vocabularies**, and every tag must be one of them (`checkCatalogue` lists every problem at once; `defineCatalogue` throws). `REGIONS` and `ERAS` are offered as defaults.                                                                                                                                                  | A filter must never offer a word no track has, and a typo must not hide a track from every filter. A reading site's "Rain" is not a radio station's, so moods and genres are the app's. |
| **A seed of the day, no `Math.random`** (`dayNumber`, `drawSeed`, `seeded`, `dailyOrder`).                                                                                                                                                                                                                                                              | Everyone hears the same draw today and a different one tomorrow: "today's music" is a fact a listener can share, and a test can pin it.                                                 |
| **Nothing repeats until the pool has played** (`draw`). The pool is what the listener allows minus what they hid; a narrowing that matches nothing falls back to everything.                                                                                                                                                                            | Each page player got one of these wrong on its own: a filter that silenced the player, a cycle that restarted on every filter change.                                                   |
| **Two meanings of "next"** (`next`): drawn by weighted chance, or — after a hand-picked piece — the next in the order the listener sees, until `surprise`.                                                                                                                                                                                              | Picking a piece is a statement; drawing over it is rude.                                                                                                                                |
| **The listener's verdicts** (`hide`, `like`): a hidden piece is never drawn again for them; a liked one is drawn twice as often. Kept in `local` storage.                                                                                                                                                                                               | The feedback path: a listener who dislikes a piece should not have to hear it again, and the catalogue's curator can ask what was hidden.                                               |
| **Filters are listkit facets** (`musicSpec`, `selectTracks`, `selectionCounts`, `toggle`, `cleanSelection`): vibe, mood, genre, region, era, instrument and length (any of the chosen), and `instrumental`.                                                                                                                                             | One filter model in the fleet: empty selection = everything, counts taken with the facet's own selection lifted, stored values from an older catalogue dropped.                         |
| **A vibe is not a mood** (`vibes`, `VIBES`). A mood says when a piece fits (Night, Rain); a vibe says what it is like (Passionate, Psychedelic). A piece has one mood and any number of vibes. `VIBES` is ten words that fit a book or a film as well as a madrigal, so one choice can cross between shelves; a catalogue may declare its own, or none. | Gesualdo at night and Gesualdo in the morning are the same Gesualdo.                                                                                                                    |
| **Credits are generated** (`creditsText`, `creditBlock`). A note beginning "Performed", "Played", "Sung" or "Licence:" replaces the generated line of that kind.                                                                                                                                                                                        | Hand-kept credits drift from the files beside them; a credit worded by hand on the day the licence was read survives.                                                                   |
| **A fade, not a click**: 1.2 s in to 0.7, 1.2 s out (`fadeMs`, `volume`). The position is saved every 4 s and on every change.                                                                                                                                                                                                                          | Sound that starts at full volume makes people close the tab.                                                                                                                            |
| **Fades run in a hidden tab too** (`steadyFrame`).                                                                                                                                                                                                                                                                                                      | Browsers stop `requestAnimationFrame` in the background, so the next piece used to start silent there until someone looked.                                                             |

## Drums and effects

```ts
const music = ctx.createGain(); // both decks go through it, so it can make room for each kick
music.connect(ctx.destination);
const mixer = createMixer({ audio, out: audio.map((a) => webAudioDeck(ctx, a, music)), src });
const beat = createBeat({ ctx, to: ctx.destination, duck: music.gain });

const { touch, unknown } = readTouch("add drum and bass beats, with a little echo");
applyTouch(touch, { mixer, deck: mixer.onAir(), beat });

beat.record(true); // from now on what is played goes round
beat.hit("kick"); // from a key, a pad, a MIDI note: the app's choice
```

The drums are oscillators and noise, so there is no sample to download or to
license. The bass uses only root and fifth, which are in a key whether it is
major or minor. A rubato piece has no beat to follow: the groove then keeps its
own tempo, and `tapTempo` and `restart` let a person set tempo and downbeat.

### Drums that fit

```ts
const plan = planUnder(track, heard); // heard: unpackHeard(…) or hear(…)
beat.setGroove(plan.groove, heard.bpm);
beat.setGuide((when) => plan.at(beatAt(deck.grid(), deck.positionAt(when)), begun));
plan.why; // "same time", "drawn", "floats" or "lost": say it to whoever listens
```

`plan.at(beat, begun)` says for each step how many of the drums play (`full`), how loud
(`loud`), on what note the bass stands (`root`, null for none) and whether they run towards
the next part (`fill`). Begun in the middle of a phrase, only what ticks is heard until the
next one begins (`allIn`). Soft passages get few drums and softer ones; where a player's beats
are not sure (`Heard.trust`) they wait; under a record that has drums they bring no bass.

What stands behind it, over 185 recordings: a bass that stays on the home note is not among
the four strongest notes of the moment in one beat of four, one that goes with the chord in
one of twenty-five. The loudness kept for each beat tells how loud a passage of sixteen beats
is to within 2 dB. `setFull`, `setLevel`, `setRoom` and `setDirt` are for a hand; in the
middle of `setFull` the plan is left as it is.

## The formula of a recording, and new music by it

```ts
// once, for the whole library: 0.7 KB each, to be kept in a file
const habits = Object.fromEntries(library.map((x) => [x.id, habitsOf(x.heard)]));

standsOut(hers, all); // [{ trait: "steps", more: true, own: 0.45, usual: 0.32, sure: 2.7 }, …]
waysOf(hers); // the chords that carry it and the ways between them, on the circle of fifths, for a picture
chordsHeard(heard); // [{ at: 0, chord: "0" }, { at: 2.1, chord: "5" }, …], to follow it there while it plays
chordName("5", { tonic: 7, minor: false }); // "C": what that is in G major

const like = learnFrom(catalogue.tracks, { feeling: "Melancholic", style: "slow waltz", seed: 3 });
const score = compose("Melancholic", {
  seed: 3,
  style: "slow waltz",
  after: like.map((t) => habits[t.id]),
});
// or the other way round: some recordings, and how new music after them is made
const { feeling, style } = mannerAfter(satie); // "Melancholic", "slow waltz"
const file = toWav(await renderScore(score, { progress: (p) => show(p) }));
```

`habitsOf` counts what can be counted in a recording: which chord follows which
from bar to bar, how far the tune steps, how much goes on in a bar. `standsOut`
says what is unlike the rest of a library, and `compose` writes new music that
moves so: the harmony is walked with those chances, backwards from where a line
has to end, and the tune is one short idea that comes back over other chords and
closes. No note of a recording is taken. `learnFrom` chooses the recordings: a
manner that is somebody's learns from theirs, a feeling from a handful that feel
so, another handful for every number.

What it is not: proof of who wrote something. Told apart by these numbers alone,
the right one of 17 composers comes first for one recording in six. They
describe the recordings they were counted in.

Rules and a seed, no model and no samples: it runs on the listener's machine,
and nobody else has a right in what comes out. Left without `after`, it writes
from rules alone, as before 0.17; the same feeling, manner and number are always
the same piece. A model can write or change the
`Score`; run `checkScore` on it before playing. A piece of two and a half
minutes takes 12 to 15 seconds to render on a busy laptop, 40 with
drums; `playScore` plays it at once instead.

## The studio

```ts
import { hear, makeSound, readIdea, remix, createStudio, renderProject } from "@bitbaum/soundkit";

const idea = readIdea("make a remix of the fifth sonata as faded tape", catalogue.tracks);
const heard = hear(channels, sampleRate); // a few seconds of arithmetic: do it in a worker, or keep it with packHeard
const project = remix({ heard, style: idea.style ?? "faded tape", seed: 1, source });

const studio = createStudio({ make: async (recipe, bpm) => makeSound(recipe, bpm, recording) });
await studio.set(project);
await studio.play();
await studio.set(changeByWords(project, "no drums, more echo").project); // heard at once
await studio.set(project, { from: 0 }); // or: ready once it has what sounds in the first seconds from beat 0; the rest joins in
const file = toWav(await renderProject(project, await studio.sounds()));
```

To play a piece before it is finished, take it part by part. The first one is made
alone, so it is there after a few seconds; the rest follows while it sounds:

```ts
const beside = remix({ heard, style: "tango", seed: 1, source, shift: 0 }); // in the key of its recording
const sounds = await soundsFor(beside, (recipe, bpm) => makeSound(recipe, bpm, recording));
for await (const { channels, rate, from, seconds } of renderAlong(beside, sounds)) {
  // `channels` begin at the second `from` of a piece that is `seconds` long
}
```

A `Project` is plain data and every change gives a new one, so undo is keeping the
old one (`startHistory`, `did`, `undone`, `redone`). The recording is not in it:
sounds are recipes (which seconds, at which pitch), so a project is a few
kilobytes and follows when tempo or key change. `checkProject` guards one that
came from a file or a model. `project.credits` has to be shown and saved with the
music: a remix of a BY-SA recording is BY-SA.

A person who has never made music needs to see it, touch it and say what they want:

```ts
soundingIn(track, from, from + 16); // what a part sounds in these four bars, loops rolled out: draw it as a ring
withHit(project, "drums", beat, "snare"); // a press on the ring: there it is, wherever the beat is the same
bent(project, { x: -0.5, y: 0.7 }); // one point for the whole: dark and dreamy; no knob is changed
const make = (take) => remix({ heard, style, seed, source, ...take });
retaken(project, ["bass"], nextTake(project, "bass"), make); // another bass, and only the bass
const c = changeByWords(project, "Schlagzeug wie Jungle, dunkler", "en"); // read in the sentence's own language
const now = c.again ? retaken(c.project, c.again.roles, c.again.take, make) : c.project;
c.did; // [{ what: "like", parts: ["drums"], style: "jungle" }, { what: "darker" }]: tell the person
commandIn("undo that, please"); // "undo": a button said instead of pressed, or null
commandIn("Was läuft da?"); // "what"; and "next", "back", "again", "love", "never", "keep", "louder", "quieter"
```

One sentence for all of it, and what to do with the answer:

```ts
const b = readBrief("make it sound like Satie", catalogue, { project, lang: "en" });
// { do: "change", changed: { style: "slow waltz", … } }: remix the same piece in that style
// "Für Elise as a tango, slower" → { do: "piece", piece, style: "tango", also: "slower", … }
// "something dark with strings"  → { do: "new", feeling: "Dark", style, also: "with strings" }
// "write a waltz for my uncle Bob" → { do: "new", feeling: "Melancholic", style: "slow waltz", … }
// "write a song for my uncle Bob"  → { do: "any", unknown: ["uncle", "bob"] }: anything, or what a model makes of Bob
// "asdf"                         → { do: "nothing" }: an app may ask a model to say it again
```

Where music is looked for, a sentence may want some that is not there yet:

```ts
aimOf("a rainy night", catalogue); // "find": there is some, look for it
aimOf("write me a lullaby", catalogue); // "make": new music, whatever lullabies there are
aimOf("make it a tango", catalogue, { loaded: true }); // "remake": what plays, in another manner
aimOf("add a beat", catalogue, { loaded: true }); // "add": done to what plays, which goes on; also "slowed and reverb"
aimOf("surprise me", catalogue); // "any"
```

A manner is a machine's or a hand's (`byHand`). By hand, a piece keeps its own
tune and harmony, and its recording is heard from far away before and after. The
tune is read from the recording once and kept with the rest of what was heard:

```ts
const heard = hear(channels, sampleRate);
heard.tune = tuneOf(channels, sampleRate, heard); // three seconds for a piece of three minutes: in a worker, or once and kept
remix({ heard, style: "slow waltz", seed: 1, source }); // as if Satie had written it
```

`changeByWords` takes one drum by itself ("no hi-hats", "add claps"), a key ("in D
minor"), a tempo, a break, a drop, "heavier", "simpler", "backwards", and pictures
("as if it came from under the sea"). `did` names each thing with the parts it was done
to, and for a picture what it is made of (`by`); `unknown` is what it did not know. It
does nothing a model has to be asked for, so it answers at once and offline.

`takesFrom(recipe)` says which seconds of its recording a sound is made from. A few of
them are often enough to begin with, and `makeSound` takes just those: `{ channels, rate,
from }`, `from` being the second at which they begin.

"Dubstep like Burial" is a kind of music and somebody who makes it: the piece gets the
manner of the second and the drums of the first.

The studio does not take the recording apart: it stays whole, and is thinned by
filters where new parts need the room. Its beat is followed, not assumed: whether it is
counted in threes or fours is told by where its figures come round again. But a
very free performance can be misheard; `hear(…, { metre, key })` takes what is known, and
`{ bpm }` the tempo of something that was made here and begins on its first beat.

## What goes together

```ts
const m = matcher(catalogue.tracks); // needs `sound` on the tracks
m.after(track, 5); // [{ track, fit, because: ["notes", "step"], different? }]
makeSet(catalogue, words, { cost: m.cost });
layerOver(heardA, heardA.phrases[0], heardB); // { from, semitones, fit, clash }
```

## The catalogue

```jsonc
{
  "moods": ["Night", "Morning", "Rain", "Deep"],
  "vibes": ["Passionate", "Psychedelic", "Tender", "Vast"],
  "genres": ["Classical", "Piano", "World", "Ambient"],
  "regions": ["Europe", "East Asia", "Anywhere"],
  "eras": ["Romantic", "Traditional", "Contemporary"],
  "processing": "Re-encoded to MP3, loudness evened to -20 LUFS …",
  "tracks": [
    {
      "id": "tsuru-no-sugomori",
      "title": "Tsuru no Sugomori (Nesting Cranes)",
      "composer": "Traditional (Japanese), Kinko school",
      "performer": "…",
      "licence": { "id": "CC BY-SA 4.0" },
      "source": "https://commons.wikimedia.org/wiki/File:…",
      "checked": "2026-12-20",
      "seconds": 312,
      "mood": "Deep",
      "genres": ["World"],
      "region": "East Asia",
      "era": "Traditional",
      "instruments": ["shakuhachi"],
      "vibes": ["Tender", "Vast"],
      "key": "D minor",
      "vocals": false,
      "recorded": 2014,
      "loudness": { "lufs": -20, "truePeak": -1.5 },
    },
  ],
}
```

`id` is the file stem and the key every saved position and verdict refers to:
renaming one forgets it. `loudness` is measured on the hosted file; absent
means not normalised.

## The player

`createPlayer(options)` takes anything shaped like an audio element and like
Web Storage, so it runs under `node --test` as it runs on a page. It returns
`track`, `queue`, `selection`, `pool`, `playing`, `started`, `wasPlaying`,
`position`, `duration`, `play`, `pause`, `toggle`, `next`, `pick`, `surprise`,
`setSelection`, `seek`, `hide`, `unhide`, `like`, `subscribe` and `save`.
Events: `change` (anything a person would see), `time`, `loading`, `ready`,
`error`.

The queue functions (`initialQueue`, `draw`, `next`, `pick`, `begin`,
`surprise`, `hide`, `like`) are pure and usable without a player: a desktop
agent asked for "something calm" calls `selectTracks(catalogue, { mood:
["Night", "Deep"], instrumental: ["1"] })` and `draw` with today's day.

## Two decks

```ts
const ctx = new AudioContext();
const audio = [new Audio(), new Audio()] as const;
const mixer = createMixer({
  audio,
  out: [webAudioDeck(ctx, audio[0], ctx.destination), webAudioDeck(ctx, audio[1], ctx.destination)],
  src: (t) => `/audio/${t.id}.mp3`,
});
mixer.setPool(selectTracks(catalogue, { vibe: ["Dreamlike"] }));
mixer.setAuto(true); // it mixes by itself …
mixer.setFader(0.4); // … until a hand is on the fader
```

By hand: `load`, `play`, `pause`, `seek`, `setFader`, `setTone` (cut the highs
or the lows), `setRate` (speed, within 10 %), `blend`. By itself: `setAuto`.
The set is `planMix`: always on to the piece that follows best by key
(`keyDistance` on the wheel of fifths, `camelot` for the DJ's name of it), vibe,
genre, instruments and age, never twice, composers alternating.
`transition` lets a composed piece end, takes a breath of quiet and begins the
next, as in a concert; ambient pieces drift into each other for up to 14 seconds
when their keys are near. Two voices are never laid over one another. A piece loaded by hand goes before the
set; `setList` plays a playlist in its own order. `similarTracks` is "more like this".

It does not match beats; the desk below does. Stems are a later step. The decks need Web Audio
because iOS ignores an audio element's own `volume`.

Notes and keys for a hand that knows neither: `intoKey` moves a note to the nearest one
of the key, `noteName` calls it what the key calls it (G sharp in E major, A flat in F
minor), `writtenKey` spells a key as it is printed (D flat major, not C sharp major).

## A map of the music

```ts
const map = atlasOf(catalogue);
map.places; // [{ track, feel: "Dreamlike", x, y }]: a round field, its edge at 1
map.sectors; // [{ feel, from, to, count }]: which part of the ring is whose, in turns
map.near(x, y)[0]; // what a finger means
map.around(id, { minutes: 45 }); // that piece and its neighbours, in an order that flows
```

Which way a piece lies from the middle says what it feels like, how far out how
lively it is. The ten feelings go round in an order in which neighbours are alike
(`FEELING_RING`), and each has room for as much music as it has. A piece leans
towards its second feeling but stays with its first, and all of them make room
for each other. Numbers only: Klangy draws them as lights on a record.
`listenInAt(track)` is the second from which a few seconds say most about it.

## A set from words

```ts
const { tracks, wish, relaxed } = makeSet(cat, "sad piano for a rainy night, 40 minutes", { day });
mixer.setList(tracks);
```

`readWish` turns words into what must be so (an instrument, a region, no
singing), what it should feel like (weighted vibes and moods), what is refused,
how long, and how it should move (`rise`, `fall`, `wave`). `answerWish` finds the
pieces and says which demands it had to drop (`relaxed`). `orderSet` puts them
in an order that follows the arc and joins well. It is a word list, not a
language model: instant, offline, testable, and honest about words it does not
know (`wish.unknown`). An app with a model lets the model write the `Wish`.

Most people do not say how it should sound. They say what it is for, where they
are, or a name, and `moments.ts` has those words:

| said                             | read as                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| "for the gym", "I can't sleep"   | feelings, how much happens, `beat`; `kinds` of music, one of which is enough            |
| "a wedding", "Christmas"         | the same, and `less`: what would spoil it                                               |
| "studying", "writing"            | also `unsung`: better without singing                                                   |
| "jazz", "like Burial", "Einaudi" | what comes nearest here; the name is in `absent`, so say that there is none             |
| "Clair de lune", "Beethoven's 5th" | `titles`: that piece leads, and what sounds like it follows                           |
| "like Satie, but stranger"       | `akin`: theirs, and what is nearest to it by ear                                        |

A set is as long as was asked for. `own` says how many pieces, from the first,
are what was asked for; the rest is what comes nearest.

It is read in five languages. `langOf` finds the one a sentence is in, `bare`
takes the endings off, and `saidIn(lang).lexicon` has the words and the small
ones that decide everything (`Grammar`): "ohne", "sans", "sin" and "sem" refuse
what comes next.

```ts
const lang = langOf(words, "de");
makeSet(cat, bare(words, lang), { lexicon: saidIn(lang).lexicon });
```

`lexiconFor(cat, lang, word)` adds what the page calls the catalogue's own names:
with "Cembalo" for "harpsichord", "etwas mit Cembalo" is understood as well.

While one types, `tracksCalled(cat, words)` has the pieces that are called so,
and none for a sentence about the sound. So one box can take both, a name and a
wish.

## A desk to play by hand

`createMixer` mixes by itself. `createDesk` is for a person: two decks that
start on beats, loop, keep cues and fall into step, played with the keyboard, a
pointer or any MIDI controller.

```ts
import {
  createDeck,
  createDesk,
  createRecord,
  RECORD_AHEAD as ahead,
  webStrip,
  gridOf,
  keyMove,
  midiMap,
  readMidi,
} from "@bitbaum/soundkit";

// "@bitbaum/soundkit/record-worklet", made into one file by whatever bundles the page
await ctx.audioWorklet.addModule("/js/record-worklet.js");
const records = [createRecord(ctx), createRecord(ctx)];
const now = () => ctx.currentTime;
const decks = records.map((stretch) => createDeck({ stretch, now, ahead }));
const desk = createDesk({
  decks,
  strips: records.map((r) => webStrip(ctx, r.node, ctx.destination)),
  now,
});

records[0].layOut(left.length, left.length); // the decoded recording, in one part or in many
records[0].lay(0, [left, right]);
decks[0].loaded(seconds, gridOf(heard)); // `heard` from hear(): where its beats are

addEventListener("keydown", (e) => {
  const move = keyMove(e.code, true, e.shiftKey); // 1 plays A, 0 plays B, → goes over to B
  if (move && !e.repeat) desk.move(move);
});
const midi = midiMap(localStorage);
input.onmidimessage = (e) => {
  const message = readMidi(e.data);
  const move = message && midi.take(message); // midi.learn("a.play"), then touch a pad
  if (move) desk.move(move);
};
// call desk.tick() on every frame: it moves what takes time and keeps the decks in step
desk.pads.set(0, "water", 0.6); // eight things to do to a record: PADS
desk.set("a.swirl", 0.6); // and three that move by themselves: MOTIONS
desk.go(1, { style: "spin" }); // WAYS_OVER, on the next bar
desk.swapBass(); // one gives it up, the other gets it
```

A build-up and a drop: the record gets thinner and higher, its last beats go round
in shorter and shorter loops, a beat of silence, and on the bar it is all there again.

```ts
const riser = createRiser(ctx, ctx.destination); // noise that climbs, and drums that roll
createDesk({ ..., onRise: (climb) => (climb ? riser.start(climb) : riser.stop()) });
desk.build(0); // over four bars; again, or { bars: 0 }, calls it off
desk.go(1, { style: "rise" }); // the same, and it is the other record that drops
```

## At any speed

`createRecord` is a record on a turntable. It runs in the browser's sound thread, takes a
recording in parts (`layOut`, `lay`), begins, jumps and loops on the very sample, and has a
hand for scratching, turning it back and braking (`hand`). Its drums can be laid beside it
(`addDrums`), and then they and the rest have a loudness of their own (`setLoud`).

What nobody has changed is played as it was recorded, sample by sample. Speed and pitch that
go together, as on a real turntable, are read from the recording at another step. Only where
the two are to differ is the sound taken apart and put together again (a phase vocoder that
keeps strokes whole; `src/stretch.ts` says how). Held chords come out 0.0 cents off, with
everything that does not belong to them 40 dB below. On a laptop that takes 0.2 % of one
core untouched, 2 to 4 % at another speed and 4 to 7 % at another pitch. Tones that lie very
close together in the bass still beat a little.

## In one time

Two machines run in step once their speeds are equal: `deck.sync(other)`. Somebody who plays
hurries and lingers, and no one speed can keep them on a beat. Where their beats are surely
known (`keepsTime(grid)`: `Heard.sure` from 0.8 on) they are drawn along, each beat at the
speed that lets it fall on one of the other's. A machine never bends: beside somebody's
playing a beat comes in at the tempo they have there, and from then on it leads.

`Heard.hard` says how hard a recording strikes. Under 7 dB, as in a choir, nothing in it can
be heard falling out of time. `evened(grid)` is somebody's time with the stumbles smoothed.

## The drums apart

A finished recording can be taken apart into its drums and everything else in it,
so that one record can lend its beat to another.

```ts
import { drumsOf, drumShare, SPLIT_PART } from "@bitbaum/soundkit/split"; // all a worker needs

const [left, right] = drumsOf(channels, rate, at, at + SPLIT_PART); // three seconds of drums; the rest is the recording less these
drumShare(excerpt, rate); // 0 to 1; kept as `Sound.drums`, and hasDrums(track.sound) says if it is enough

createDesk({ ..., onApart: (deck, { drums, music }) => player[deck].loud(drums, music) }); // how loud each of the two is to be
desk.set("a.music", 0); // only its drums
desk.move({ control: "b.cutDrums", shift: false, down: true }); // out while a hand is on it; a tap stays
desk.swapDrums(); // one deck's drums stop, the other's go on
desk.apart(0); // { drums: 1, music: 0 }: what is heard now
fitOver({ heard: a, at }, { heard: b, drums: 0.6 }); // `drums`: they can be taken out of b, so they alone may come in
fitOver({ heard: a, at }, { heard: b }, { beats: 64 }).lands; // "drop": b breaks loose on the beat a way over of 64 beats ends on
applyTouchToDeck(change, { desk, decks, deck: 0, beat, piece, drums: true }); // "no drums" takes the recording's own out
```

A page that was busy passes `ago` with a move (the event's own time), so that a tap does
not turn into a hold. Parts fit together without a seam if they begin at multiples of
`SPLIT_STEP` and the recording is there for `SPLIT_REACH` on both sides.

There is no model behind it: what is short and wide in the spectrum is a hit, what is long
and narrow a tone. On twelve mixtures whose drums were known apart (five pieces written by
the studio, seven recordings with drums laid over them) the drums came out at 9.8 dB and
the rest at 13.7 dB, from -3.5 and 3.5 dB in the mixture (signal to distortion, mean). It
takes about 25 ms for a second of stereo on a laptop. It is good enough to mix with, not to
publish the drums by themselves: a hard-plucked string leaves a trace among them, and a
long cymbal stays with the music. The bass and the voice cannot be taken out like this.

## Sound that does not break

The thread that makes the sound has to be done with every 128 samples within three
thousandths of a second. Keeping the notes while the speed changes (key lock, `stretch`) is by
far the most that is asked of it: one tenth of a processor core for a record, in bursts, where
a record as it was recorded takes three thousandths. On a laptop with forty things to do for
eight cores, and a browser whose sound thread is an ordinary one, this was counted by the
browser itself (`AudioContext.playbackStats`) over 15 seconds:

| Two records in step               | Breaks | Sound missing |
| --------------------------------- | -----: | ------------: |
| with key lock, buffer 11 ms       |    112 |          8.0% |
| with key lock, buffer 21 ms       |    211 |         24.7% |
| with key lock, buffer 120 ms      |      5 |          4.0% |
| as real records run, buffer 11 ms |      1 |          0.1% |
| one record as recorded            |      1 |          0.1% |

A longer buffer does not mend it, since the thread needs more than it gets. So a page asks
once a second (`soundCount`, `soundBreaks`) and gives key lock up where the sound breaks:
`deck.setKeylock(false)`. A record then runs as a real one does, its pitch going with its
speed, which costs nothing. Without key lock a deck follows another by eight in a hundred at
most (`SYNC_REAL`) and nobody is drawn along beat by beat.

What is still to do: work out key lock ahead of time in a worker, so that the sound thread
only copies.

## Heard before all of it is here

A browser decodes a file as a whole, so four minutes of music have to come over the
network before their first second is heard. An MP3 can be taken in parts:

```ts
const line = packMp3(mapMp3(bytes)!); // once, where the file lies: about a kilobyte to keep beside it

const map = unpackMp3(line)!;
const cut = cutMp3(map, ctx.sampleRate, from, to); // the samples that are wanted, from anywhere in it
const some = await fetch(url, { headers: { range: `bytes=${cut.bytes[0]}-${cut.bytes[1] - 1}` } });
const sound = await ctx.decodeAudioData(mp3Of(map, cut, new Uint8Array(await some.arrayBuffer())));
sound.getChannelData(0).subarray(cut.skip, cut.skip + to - from); // what all of it has there, sample for sample
```

Three seconds are about 65 kB, and they can be taken from the middle, where a second record
comes in. Parts join without a seam. `mapMp3` gives null for what is no plain row of frames:
that has to be decoded as a whole. So has everything in a browser that takes another amount
off the beginning of a file: compare a few samples where two parts meet. `map.size` tells
whether the server still has the file that was mapped.

## Somebody's own music

A file from somebody's computer knows its name, and nothing else is said of it. It is
listened to once, and then it stands among the pieces of a catalogue: they are measured
on one scale.

```ts
const said = await readTags(file.size, async (from, to) =>
  new Uint8Array(await file.slice(from, to).arrayBuffer()),
); // { title, artist, album, genre, bpm, key, picture }: a few kilobytes are read
const { title, artist } = { ...nameOfFile(file.name), ...said }; // "Fanu - Lake.mp3" says it too

const heard = hear([mono], 22050);
const parts = drumsAt(seconds).map(([a, z]) => drumShare(stretch(a, z), 44100));
const sound = soundOf(heard, measure([mono], 22050, heard, Math.max(...parts)), scale);
const own = { id, title, composer: artist ?? "", genres: [], seconds, sound };

partnersFor(playing, [...catalogue.tracks, own]); // what goes with what plays
const { find } = readSay("something calm from my music", catalogue, { loaded: true });
if (find?.mine) answerFind(find, catalogue, { own: [own] }); // what sounds like the calm pieces of the catalogue
player.also([own]); // it can be picked and stand in a set, and never comes by chance
```

`scale` is `scaleOf` all the pieces of the catalogue, measured once and kept with it. What a
file feels like is not guessed: for that somebody has to say it (`vibes`). `readTags` reads
MP3, M4A, FLAC, Ogg, Opus, WAV and AIFF, and throws at nothing.

## Two at once: do they fit, and why

```ts
const fit = fitOver({ heard: a, at: decks[0].positionAt(now()) }, { heard: b, drums: 0.6 });
fit.comes; // "drums": only its drums are heard; also "whole", "over", "under" and "after"
fit.notes; // { is: "moved", semitones: 1, before: 0.42, after: 0.93 }: one semitone up and they agree
fit.beat; // { is: "drawn", rate: 0.93, bpm: 114, leads: 1 }: the first is drawn along the new one's beat
fit.room; // { is: "basses" }: one bass has to wait
decks[1].setRate(fit.beat.rate);
decks[1].setTranspose(fit.notes.semitones);
desk.fit(fit.make);
if (fit.comes === "after") desk.go(1, { from: fit.from, apart: true }); // one after the other
else desk.join(1, { from: fit.from }); // in on the next bar

partnersFor(playing, catalogue.tracks); // [{ kind: "beat", list: [{ track, comes: "drums", beat: "drawn", suits }] }, …]
```

Two rules decide. **One clock:** two machines walk in step; somebody's playing, where its
beats are known, is drawn along the machine's; soft music without strokes floats. Everything
else would be two clocks at once, and comes `after`. **One harmony in front:** of two full
harmonies only the drums of one are heard, or it lies quietly below. How far two harmonies
agree note by note did not foretell how rough they sound together, so they are not laid over
each other on that account.

Being alike is not the question here: a nocturne and a slow electronic beat have
nothing in common, and that is why they go together. `partnersFor` offers a `beat`, a
`ground` to lie below, a `tune` to lie over, a `step` that goes on, and what comes `next`,
never three that sound alike. `partnersFor` needs only `sound` on the tracks and answers for
the whole catalogue in milliseconds.

**What kind of music a piece is** counts before whether its notes agree. `kinOf(a, b)` says how
near two pieces are in what they are, 0–1: the kind of music most (drum and bass beside drum and
bass 1, beside techno 0.75, beside ambient 0.45, beside a piano nocturne 0), then what plays it,
then when it is from. Every offer beside a piece is weighed by it, and below `KIN_LEAST` nothing
is laid over anything: a duduk is not offered over drum and bass although its notes agree. A
beat under a still piece is the one thing that need not be of its kind, since that is what a
beat is for. The genres are those of Klangy's catalogue; another catalogue passes its own `kin`.

## What a DJ would do, and why

```ts
const plan = djPlan(track, heard, catalogue.tracks, { matcher: matcher(catalogue.tracks), before });
plan.next; // { track, feel: "lifts", because: ["together", "notes"] }: livelier, in one step, notes that agree
plan.leave; // { at: 128.4, why: "thins" }: where the music thins out and has room
plan.way; // { style: "bass", bars: 16, why: "swap" }: the basses change hands half way
plan.touch; // an effect on the old record just before it goes, or null
plan.others; // others that would do, each going somewhere else
```

The rules are few and stand in one file (`dj.ts`). A set breathes: after two pieces that lifted
comes one to rest on, after a rest it goes up again, and after a while of the same somewhere
else (`aimAfter`). A record is left where a phrase begins, best where it thins out, and what was
composed with an ending is left to end. Two beats are heard together only in one step; where
they have none in common, one leaves before the other comes. The same way over is not taken
twice in a row. Nothing in it makes a sound: an app carries the plan out, proposes it, or
explains it. `howOver` says how to go over to a record somebody chose.

### Eleven ways over, as a list

```ts
plan.ways; // other ways to the same record, the next best first
waysFor(a, b, fit, { play: 0.8 }); // [{ way: { style: "chase", bars: 2, why: "chase" }, value: 0.83 }, …]
```

The ways stand in one table (`ways.ts`): what each needs, what speaks for it anywhere, for what
kind of change, and in the case at hand. The one with the most in its favour is taken.

| why      | on the desk     | what happens                                                        | needs                    |
| -------- | --------------- | ------------------------------------------------------------------- | ------------------------ |
| `swap`   | `bass`, 16 bars | the basses change hands half way                                    | one step                 |
| `stems`  | `stems`, 16     | the drums change hands on the bar, the music half way               | one step, parts apart    |
| `climb`  | `rise`, 4       | the old one builds up and breaks loose into the new one             | one step                 |
| `sink`   | `filter`, 8     | the old one sinks away under the new one                            | one step                 |
| `hit`    | `cut`           | on the one of a bar the new one stands there                        | one step                 |
| `throw`  | `spin`          | thrown back                                                         | one step                 |
| `chase`  | `chase`, 2      | beat for beat the one, then the other                               | one step, `play` ≥ 0.4   |
| `trail`  | `echo`, 2       | the old one leaves in its own echo                                  | two clocks               |
| `brake`  | `brake`, a bar  | the old one runs down like a record whose power is cut              | two clocks               |
| `veil`   | `fade`, 8       | nothing is struck that could fall out of time                       | no beat to keep          |
| `breath` | `cut`           | it was composed to end, and is left to                              | no beat, an ending       |

`stems` is the way for two records that each have a harmony: there are never two drummers and
never two harmonies, so notes that would rub are never heard together. A desk that cannot take
a record apart says `cannot: ["stems"]`. `play` (0 by the book, 1 anything for the fun of it,
0.3 where nobody said) lets the surprising ways in.

### A level that is held, and a change of kind that is told

```ts
chooseNext(a, pool, { matcher, level: 0.6 }); // the room stays so awake: the set does not breathe
chooseNext(a, pool, { matcher }); // stays with this kind of music as long as there is any: that is the rule
chooseNext(a, pool, { matcher, keep: false }); // goes wherever it fits
plan.next.crosses; // { from: "Techno", to: "Dubstep" }: say it before it happens
```

### Playing with a record

By the book (`play` 0, the rule) a record is played as it was made and a way
over is one nobody notices. Everything below has to be asked for: `play` 0.4
does one thing in a whole record, where the music itself asks for it, and only
0.75 does more.

```ts
tricksFor(heard, { from, to: plan.leave.at, play: 0.5 });
// [{ at: 122.9, beats: 2, pad: "stutter", much: 0.6, why: "into" }, { at: 185.3, beats: 3, pad: "echo", why: "rings" }]
```

Nothing is done at random. Where a phrase is at least 2 dB louder than the one before, the
record stumbles into it; where it is as much quieter, its last stroke rings into the quiet;
where nothing changed for sixteen bars, it gets air. How often is for `play` to say, and never
two phrases in a row below 0.75.

`asksDj("what was that?", "en")` is `"did"`, `"why?"` is `"why"`, `"what comes next?"` is
`"next"`: a question about the DJ's own work is answered from the plan and from what was done,
not by a model that would have to guess.

### The drums of a bar

Two records at one speed can still not follow each other without the floor
noticing: a techno record strikes low on all four beats, a dubstep record once,
with one snare half a bar later. `barBeatOf` measures that from the recording
and the beats that are known of it; the catalogue keeps it as `sound.bar`.

```ts
const bar = barBeatOf(samples, 22050, heard); // null where it is not counted in four
track.sound.bar = packBarBeat(bar); // 48 characters

barKind(bar); // "four" | "back" | "half" | "free"
floorOf(bar); // 0 to 1: how much the low drum stands on all four beats
barsAlike(a, b); // { fit, kinds, floor }, or null where one was never measured
```

`chooseNext` uses it by itself, and gives `"bar"` as a reason where both stand
on the floor.

### The chapters of a record

How a record with a steady beat is built, read from what was heard of it, eight
bars at a time: the thin beginning to mix into, the place where it breaks loose,
the break in the middle, the thin end to mix out of.

```ts
const chapters = chaptersOf(heard);
// [{ kind: "intro", from: 0, to: 31, bars: 16, level: 0.44, drop: false },
//  { kind: "full", from: 31, to: 125, bars: 48, level: 0.98, drop: true }, …]
dropsOf(chapters); // the seconds where it breaks loose
chapterAt(chapters, 140); // the one that plays then
```

## A set for a place and an hour

```ts
const asked = nightIn("an hour-long DJ set for a techno club", "en"); // { words: "an hour for a techno club" }
const night = planNight(catalogue, asked.words, { matcher: matcher(catalogue.tracks) });
night.stops; // [{ track, at: 0, stays: 172 }, { track, at: 172, stays: 201, feel: "lifts", because: ["together", "notes"], way }, …]
night.shape; // "night": it climbs, is at its height two thirds of the way, and lands softly
```

A playlist answers a wish piece by piece; a set is one thing. Its records follow a curve of how
awake the floor should be (`NIGHT`), two beats that meet walk in one step, the tempo travels
slowly, and each stays only as long as it has something to say. Many orders grow side by side
and the best that fills the time is taken, so the hard changes are not left to the end. What is
not of the kind that was asked for has `own: false`, so an app can say so. Hand its `stays` to
`djPlan` as `stay` and the DJ keeps to it.

## One sentence for a deck

```ts
const words = saidIn(langOf(text, pageLanguage)); // English, German, French, Spanish, Portuguese
const said = readSay(text, catalogue, { loaded: true, ...words }); // "slower, with a little echo"
if (said.change) applyTouchToDeck(said.change, { desk, decks, deck: 0, beat, piece });
if (said.find) load(answerFind(said.find, catalogue, { beside: piece })[0]);
said.find?.where; // "beside": "mix it with Satie", "what fits?"; "instead": "something else"
said.unknown; // what it did not understand: ask the person, or a model
```

## What a DJ says

`readSay` reads what is said about the sound. What a hand does comes first:

```ts
stepsIn("loop four bars, then no bass on the right");
// [{ move: { do: "loop", long: { n: 4, of: "bars" } } }, { on: 1, words: "no bass" }]
moveIn("play it backwards"); // { do: "backwards" }; null for what is no such move
moveIn("go to the best part"); // { do: "place", at: "best" }
placeOf("best", { track, heard, seconds }); // and where that is, in seconds
```

Each step is a move or words for `readSay`, and `on` says which record is meant, where
that was said. `moves.ts` lists them all: loops, going over, both together, ahead and
back, places, backwards, a scratch, a build-up, a drop, the bass changing places, and more.

And when it should stop:

```ts
endingIn("stop in 20 minutes"); // 20
endingIn("play until midnight"); // the minutes that are left
endingIn("until I fall asleep"); // SLEEPY, half an hour
endingIn("stop after this one"); // "piece": player.stopAfter(true)
endingIn("don't stop"); // "never"
player.pause(20_000); // out over twenty seconds, for somebody who is nearly asleep
```

All of it in English, German, French, Spanish and Portuguese, without a model.

## To fall asleep to

What wakes is not how loud a sound is but how far and how fast it stands out from what was
there before. An analysis measures that once, and a wish for sleep is answered by it:

```ts
sound.sudden = suddenOf(samples, rate); // [about once a minute, at the worst moment], in dB
restOf(track); // 0 to 1; music to fall asleep to begins at RESTFUL
makeSet(cat, "I can't sleep", { minutes: 45 }); // the liveliest of them first, the stillest last
```

It is an estimate: how sounds wake people was studied with noise at night, not with music.
Whoever names a composer gets that composer.

## A playlist for somebody

A link carries a playlist (`setToParams`), and a few words with it:

```ts
const link = new URL("https://example.org/");
link.search = setToParams({ name: "", ids }).toString();
link.hash = dedicationToHash({ to: "Anna", from: "Cato", note: "Happy New Year." });

dedicationFromHash(location.hash); // { to, from, note } or null: plain text, escape it
```

The words are in the part after `#`, which a browser never sends to a server.

And the sentence somebody writes to have one made is read as what it is:

```ts
const gift = giftIn("a playlist for my friend Anna, she wrote me a heartfelt New Year message");
// { to: "Anna", words: "a playlist , she wrote me a heartfelt message" }
const wish = gift ? asGift(readWish(gift.words, catalogue), said) : readWish(said, catalogue);
makeSet(catalogue, said, { wish }); // warm, and no New Year's party
```

### Listening together

People in different places hear the same music at the same moment. A room is
five values that anybody may hold; where its music is, each listener works out
alone from them and a clock they share:

```ts
const room: Room = { ids, at: 0, from: 12, since: serverNow, playing: true };
const where = whereabouts(room, (id) => lengthOf(id), Date.now() + apart); // apart: clockApart(...)
const todo = catchUp(where, { id, position, playing }); // null: you are there
if (todo?.pick) player.pick(todo.pick);
// somebody skips: what they hear is the room from now, and it is sent to the others
send(roomOf(room.ids, { id, position, playing }, Date.now() + apart, room.at));
```

Nothing is sent while a room simply plays, and nobody has to say that a piece
has ended. The keeper of rooms takes what arrives through `cleanRoom` and
stamps `since` with its own clock.

## However it is said

A list knows the sentences somebody thought of. People say "crank up the tension", "hol
mich zum Refrain", "fais tourner ce passage". For those there is an ear: a small model
(100 KB, a fifth of a millisecond, no network) that has learned from 28,000 sentences in
the five languages which of a hundred things is meant.

```ts
import { earFrom, plainly } from "@bitbaum/soundkit";
const { EAR } = await import("@bitbaum/soundkit/ear"); // when somebody begins to write
const ear = earFrom(EAR);

plainly("crank up the tension", catalogue, { ear });
// [{ words: "build it up", lang: "en", means: "build it up", sure: 0.97 }]
plainly("hol mich zum Refrain und mach es lautr", catalogue, { ear, lang: "de" });
// [{ words: "the best part", … }, { words: "mach es lauter", lang: "de" }]
plainly("loop four bars", catalogue, { ear }); // [{ words: "loop four bars", lang: "en" }]: as it was
```

It gives back words that `commandIn`, `endingIn`, `stepsIn` and `readSay` are sure of, one
entry for each thing that was said, and those are read as before. What the lists understand
stays as it was said, and so does a wish for music. How long, how much, when and which
record are taken from the sentence; a slip of the finger ("lautr") and figures ("+15 s",
"2x", "-6 dB") are understood too. `sure` tells you when to ask first.

Of 1,900 sentences it never saw, 85 in 100 are done as they were meant, 8 are not
understood (ask a model, or the person), and 6 are taken for something else: say what was
done, and offer to undo it. `scripts/ear/` holds the sentences. Add some that went wrong,
then `pnpm build && node scripts/train-ear.mjs` teaches it anew in two minutes, without a
graphics card and without anything to install.

What somebody minds goes the other way: "this is far too slow" is `make it much faster`, "das
Echo nervt" takes it off.

## What somebody says next

Nobody says it all in one sentence. "Darker" is followed by "darker still", "a bit less",
"no, the other one".

```ts
const { change } = readSay("darker", catalogue, { ...saidIn("en"), loaded: true });
const done = settled(change, { desk, deck: 0, beat }); // { filter: -0.35 }; said once more, { filter: -0.555 }
applyTouchToDeck(done, { desk, decks, deck: 0, beat, piece }); // keep `done` for what comes next

onwardIn("a bit more, please"); // 0.5: so much further, and below 0 back
onwardIn("das ist zu viel", "de"); // -0.5
onwardIn("the opposite"); // -2
onwardIn("no, the other one"); // "other": the same on the other record
onwardIn("not that one"); // "no"
onwardIn("it was better before"); // "back"
further({ effects: { echo: 0.6 } }, 0.5); // { touch: { effects: { echo: 0.69 } }, … }
insteadIn("no, slower"); // "slower": take the last one back, then do this
moveOnward({ do: "loop", long: { n: 4, of: "bars" } }, "shorter"); // { do: "shorter" }
moveIn("stop scratching"); // { do: "enough" }
```

`settled` reads a sentence against what the deck has now. Said twice is further, and never past
the end. "Less echo" leaves some of it, "no echo" none, and "a little echo" is a little,
however much there was. "Less bass" after "more bass" is about as it was.

Music goes on in the same way, from the piece that plays:

```ts
const way = steerIn("a bit darker", catalogue); // { feel: { Dark: 1 }, by: 0.5 }
steered(way, playing, catalogue); // the pieces that lie that way, nearest first
makeSet(catalogue, "even calmer", { minutes: 30, beside: playing }); // a set that goes there
```

`changeByWords` has it for a piece written in notes: `sayOnward("sadder", -2)` is "make it
happier". `commandIn` knows three questions, "facts" ("how fast is this?"), "why" ("why don't
they fit?") and "help", and `keyCalled("F# minor", "de")` says a key as musicians there do:
"fis-Moll".

## What somebody likes

```ts
const taste = tasteStore(localStorage);
taste.played(track.id, { heard: 180, of: 200, day: dayNumber(new Date()) }); // when a piece ends or is left
const r = recommender(catalogue.tracks); // needs tags; better with `sound`
r.offers({ taste: taste.all(), liked, hidden, adventure: 0.35 }); // [{ track, because: "like", of }]
r.offers({ taste: taste.all(), with: playlistTracks }); // what this list is missing
```

It learns from one listener, on their device; `taste.forget()` empties it.

`playlistStore` keeps playlists on the device; `setToParams` and
`setFromParams` put one in a link. `artistsOf` lists everyone who wrote or plays.

## Measurements

A catalogue says what a person knows about a recording. `withSound(cat, sounds)`
adds what a machine measured (`Sound`: motion, brightness, range, timbre, `ear`, the
key of all of it, `clearKey`, and those it begins and ends in, a beat when there is one,
an outline to draw). The file is written with ffmpeg and `hear()` (see
`player/tools/music/analyse.mjs` in bitbaum/klangy). Everything works without it, a little
less well.

`keysOf` ranks the 24 keys. Of 64 recordings whose scores are known its first one is right
for 62; with its few numbers chosen on one half of them and tried on the other, for 89 %.

## What it leaves to the app

Buttons, words, layout and translations; the odds (`weight`: the hour, the
weather, the page on screen) and the words for why a piece was drawn
(`reason`); the Media Session metadata; where the files live (`src`); how the
files were prepared. A static site bundles it like listkit (see the Tlonix
site's `tools/vendor/build-kits.sh`).
