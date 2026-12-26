import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LANGS,
  STYLE_NAMES,
  bendOf,
  bent,
  changeByWords,
  commandIn,
  checkProject,
  compose,
  fullness,
  langOf,
  mannersFor,
  nextTake,
  projectFrom,
  readTouch,
  remix,
  retaken,
  saidIn,
  sectionAt,
  seeded,
  soundingIn,
  takesOf,
  transpose,
  withHit,
  withNote,
  type Heard,
  type Project,
  type Retake,
  type Role,
} from "@bitbaum/soundkit";

/** A recording of forty bars, a chord to a bar. */
function heardOf(seed: number, bpm = 80, metre: 3 | 4 = 4): Heard {
  const n = metre * 40;
  const chroma = Array.from({ length: n }, (_, i) => {
    const root = Math.floor(seeded(seed + Math.floor(i / metre)) * 12);
    return Array.from({ length: 12 }, (_, k) =>
      [0, 4, 7].includes((k - root + 12) % 12) ? 1 : seeded(i * 12 + k) * 0.3,
    );
  });
  return {
    seconds: (n * 60) / bpm,
    bpm,
    steady: 0.8,
    metre,
    downs: Array.from({ length: 40 }, (_, i) => i * metre),
    beats: Array.from({ length: n }, (_, i) => (i * 60) / bpm),
    chroma,
    low: chroma.map((c) => c.indexOf(1)),
    loud: chroma.map(() => 0.7),
    bass: chroma.map(() => 0.2),
    tonal: 0.9,
    punch: 0.4,
    key: { root: 0, minor: false },
    phrases: [0, 5, 11, 20].map((b) => ({ from: b * metre, beats: metre * 4, score: 1 })),
  };
}
const source = { id: "x", title: "X", credits: ["X, by Y. CC BY 4.0"] };
const from = (style: string, seed = 3) => {
  const heard = heardOf(seed);
  return (take: Retake) => remix({ heard, style, seed, source, ...take });
};
const invented = (style: string, seed = 5) => {
  const score = compose("Dark", { seed, seconds: 120 });
  return (take: Retake) => projectFrom(score, style, "Dark", take);
};
const of = (p: Project, role: Role) => p.tracks.filter((t) => t.role === role);
/** What it plays, whatever its clips are called. */
const plays = (x: unknown) =>
  JSON.stringify(x, (k, v) => (k === "id" && /^c/.test(String(v)) ? "" : v));

test("a version that is to be heard beside its recording stays in its key", () => {
  const heard = heardOf(4);
  let moved = 0;
  for (const style of STYLE_NAMES) {
    const as = remix({ heard, style, seed: 4, source });
    const beside = remix({ heard, style, seed: 4, source, shift: 0 });
    assert.equal(beside.key, "C major", style);
    if (as.key !== beside.key) moved++;
    // nothing else of it changes
    assert.deepEqual([beside.bpm, beside.beats], [as.bpm, as.beats], style);
    assert.equal(beside.tracks.length, as.tracks.length, style);
  }
  assert.ok(moved > 3, "left to themselves some manners sink a little");
});

test("a loop is rolled out where it sounds", () => {
  const p = from("deep house")({});
  const drums = of(p, "drums")[0]!;
  const clip = drums.clips[0]!;
  assert.equal(clip.kind, "drums");
  if (clip.kind !== "drums") return;
  const once = soundingIn(drums, clip.at, clip.at + clip.loop);
  assert.equal(once.length, clip.hits.length);
  if (clip.beats >= 2 * clip.loop) {
    const again = soundingIn(drums, clip.at + clip.loop, clip.at + 2 * clip.loop);
    assert.deepEqual(
      again.map((x) => [Math.round((x.at - clip.loop) * 1e4), x.drum]),
      once.map((x) => [Math.round(x.at * 1e4), x.drum]),
    );
  }
  assert.deepEqual(
    soundingIn(drums, clip.at, clip.at + 1).filter((x) => x.at < clip.at || x.at >= clip.at + 1),
    [],
  );
  const full = fullness(p);
  assert.equal(full.length, 96);
  assert.ok(Math.max(...full) === 1 && full[0]! < 0.9);
});

test("a hand puts a drum into the beat, wherever the beat is the same, and takes it out again", () => {
  const p = from("deep house")({});
  const drums = of(p, "drums")[0]!;
  const beat = drums.clips[1]!.at + 1.25;
  assert.ok(!soundingIn(drums, beat - 0.1, beat + 0.1).some((x) => x.drum === "tom"));
  const put = withHit(p, "drums", beat + 0.04, "tom")!;
  assert.equal(put.on, true);
  assert.deepEqual(checkProject(put.project), []);
  const now = of(put.project, "drums")[0]!;
  const toms = soundingIn(now, 0, p.beats).filter((x) => x.drum === "tom").length;
  const loop = drums.clips[1]!.beats / (drums.clips[1] as { loop: number }).loop;
  assert.ok(toms > loop, `${toms} toms, though the section turns only ${loop} times`);
  const gone = withHit(put.project, "drums", beat, "tom")!;
  assert.equal(gone.on, false);
  assert.equal(plays(of(gone.project, "drums")), plays(drums && [drums]));
  assert.equal(withHit(p, "bass", 4, "tom"), null, "a bass has no drums");
});

test("a note goes in where a hand presses, and a silent part is heard again", () => {
  const p = from("faded tape")({});
  const quiet: Project = {
    ...p,
    tracks: p.tracks.map((t) => (t.role === "bass" ? { ...t, mute: true } : t)),
  };
  const at = of(p, "bass")[0]!.clips[0]!.at + 2.1;
  const put = withNote(quiet, "bass", at, 45)!;
  assert.equal(put.on, true);
  assert.equal(of(put.project, "bass")[0]!.mute, false);
  assert.ok(soundingIn(of(put.project, "bass")[0]!, at - 0.3, at + 0.3).some((x) => x.note === 45));
  assert.equal(withNote(put.project, "bass", at, 45)!.on, false);
  assert.equal(p.sections[sectionAt(p, at)]!.at <= at, true);
});

test("one point bends the whole and leaves every knob where it was", () => {
  const p = from("faded tape")({});
  const q = bent(p, { x: -0.6, y: 3 });
  assert.deepEqual(bendOf(q), { x: -0.6, y: 1 });
  assert.equal(q.tracks, p.tracks);
  assert.equal(q.master, p.master);
  assert.deepEqual(checkProject(q), []);
  assert.deepEqual(bent(q, { x: 0.01, y: -0.01 }), p, "in the middle it is as it was made");
  assert.ok(checkProject({ ...p, bend: { x: 7, y: 0 } }).length > 0);
});

test("one part in another take: that part is another, everything else is what it was", () => {
  for (const style of STYLE_NAMES)
    for (const make of [from(style), invented(style)]) {
      let p = make({});
      for (const role of ["drums", "bass", "chords", "lead", "noise", "cloud"] as const)
        for (let i = 0; i < 3; i++) {
          if (role === "cloud" && !p.from) continue;
          const q = retaken(p, [role], nextTake(p, role), make);
          const what = `${style}, ${p.from ? "a recording" : "invented"}, ${role} ${i}`;
          assert.deepEqual(checkProject(q), [], what);
          assert.ok(of(q, role).length > 0, `${what}: it is there`);
          assert.notEqual(plays(of(q, role)), plays(of(p, role)), `${what}: it is another`);
          for (const t of p.tracks) if (t.role !== role) assert.ok(q.tracks.includes(t), what);
          p = q;
        }
      const all = takesOf(p);
      const again = make(all);
      for (const role of ["drums", "bass", "chords", "lead"] as const)
        assert.equal(plays(of(again, role)), plays(of(p, role)), `${style}: made again as it is`);
    }
});

test("what a hand has set on a part stays when the part is another", () => {
  const make = from("faded tape");
  const p = make({});
  const set: Project = transpose(
    {
      ...p,
      bpm: p.bpm + 5,
      tracks: p.tracks.map((t) =>
        t.role === "bass" ? { ...t, gain: t.gain * 0.5, pan: 0.3, mute: true } : t,
      ),
    },
    3,
  );
  const q = retaken(set, ["bass"], nextTake(set, "bass"), make);
  const [was, now] = [of(set, "bass")[0]!, of(q, "bass")[0]!];
  assert.equal(now.pan, 0.3);
  assert.equal(now.mute, false, "who asks for another bass wants to hear it");
  assert.ok(Math.abs(now.gain / now.made! - was.gain / was.made!) < 1e-6);
  assert.equal(q.key, set.key);
  assert.equal(q.bpm, set.bpm);
  // in the key it was moved to: the same take without the moving is three lower
  const plain = retaken(p, ["bass"], nextTake(p, "bass"), make);
  const notes = (x: Project) =>
    of(x, "bass")[0]!.clips.flatMap((c) => (c.kind === "notes" ? c.notes.map((n) => n.note) : []));
  assert.deepEqual(
    notes(q),
    notes(plain).map((n) => n + 3),
  );
});

test("a part that is not there comes in, and stays when others change", () => {
  const make = from("ambient drift");
  const p = make({});
  assert.equal(of(p, "drums").length, 0);
  const q = retaken(p, ["drums"], nextTake(p, "drums"), make);
  assert.ok(of(q, "drums")[0]!.clips.length >= 3);
  const r = retaken(q, ["bass"], nextTake(q, "bass"), make);
  assert.equal(of(r, "drums")[0], of(q, "drums")[0]);
  const list = mannersFor(p, "drums");
  assert.ok(list.length > 3 && new Set(list).size === list.length);
});

/** language | sentence | what it did, or the manner it made of it. */
const SAID = `
en|as if it came from under the sea|picture
en|make it dreamy|picture
en|slower and sadder with rain|slower picture with
en|drums and bass off|without
en|mute everything except the piano|only
en|jungle drums, no bass|like without
en|another bass|another
en|keep the piano, but change the drums|with another
en|add bells|with
en|make it techno|=dub techno
en|make it dubstep|=dubstep
en|not so dark|less darker
en|something else|else
en|another version|other
en|no hi-hats and more kick|without more
en|add claps|with
en|hats like garage|like
en|only the kick and the bass|only
en|bring everything back|all
en|everything back to normal|reset
en|drop the beat|with
en|too much bass|less
en|the drums are too loud, too slow|less faster
en|half time|slower
en|140|tempo
en|slow it down to 90|tempo
en|in F# minor|key
en|two semitones down|lower
en|groovier and heavier|swing more
en|make it simpler|without
en|add a drop and a break|drop break
en|play it backwards|backwards
en|a dreamy piano|picture
de|Schlagzeug wie Jungle|like
de|ohne Schlagzeug und mit Regen|without with
de|mehr Hall auf dem Klavier|space
de|mach Techno daraus|=dub techno
de|alles außer dem Klavier weg|only
de|keine Hi-Hats|without
de|in cis-Moll|key
de|zu schnell|slower
de|alles wieder an|all
fr|enlève la batterie|without
fr|une autre basse|another
fr|comme dans une grotte|picture
fr|tout sauf le piano|without
fr|coupe tout sauf le piano|only
fr|trop de basse|less
fr|en la mineur|key
es|quita la batería|without
es|hazlo más lento y sin bajo|slower without
es|como una película de terror|picture slower
es|demasiado rápido|slower
es|al revés|backwards
pt|tira a bateria|without
pt|mais escuro e mais lento|darker slower
pt|só o piano|only
pt|traz tudo de volta|all
`;

test("what somebody says about a track in their own words happens to it", () => {
  const p = from("faded tape")({});
  for (const line of SAID.trim().split("\n")) {
    const [lang, text, does] = line.split("|") as [string, string, string];
    // the page may be in another language than the sentence
    for (const page of [lang, "en"]) {
      const c = changeByWords(p, text, page);
      const what = `${lang} on ${page}: ${text}`;
      assert.deepEqual(checkProject(c.project), [], what);
      if (does.startsWith("=")) assert.equal(c.style, does.slice(1), what);
      else assert.equal(c.did.map((d) => d.what).join(" "), does, what);
      assert.deepEqual(c.unknown, [], what);
    }
  }
  // "tune" is no part here, and what stands as it is wished has been understood
  const off = changeByWords(p, "out of tune");
  assert.deepEqual([off.did[0]?.by, off.project.tracks.some((t) => t.mute)], [["wobble"], false]);
  const as = changeByWords(p, "open the filter");
  assert.deepEqual([as.did, as.unknown, as.project], [[], [], p]);
  const lost = changeByWords(p, "make it sound expensive");
  assert.deepEqual([lost.did, lost.unknown], [[], ["expensive"]]);
  assert.equal(lost.project, p);
  const jungle = changeByWords(p, "drums like jungle");
  const q = retaken(jungle.project, jungle.again!.roles, jungle.again!.take, from("faded tape"));
  assert.equal(of(q, "drums")[0]!.as, "jungle");
  assert.deepEqual(jungle.did, [{ what: "like", parts: ["drums"], style: "jungle" }]);
  const under = changeByWords(p, "the drums and the bass under water").did;
  assert.deepEqual(under, [
    { what: "picture", words: "under water", by: ["darker", "space"], parts: ["drums", "bass"] },
  ]);
  const only = changeByWords(p, "just the piano, under water");
  assert.ok(only.project.tracks.every((t) => t.mute !== (t.role === "original")));
});

/** How often a drum is played in the whole piece, and how loud. */
const drum = (p: Project, which: string) =>
  of(p, "drums")
    .flatMap((t) => (t.mute ? [] : soundingIn(t, 0, p.beats)))
    .filter((x) => x.drum === which);

test("single drums by their names, a key by its name, and where the beat drops", () => {
  const p = from("deep house")({});
  const say = (text: string, q = p) => {
    const c = changeByWords(q, text);
    assert.deepEqual(checkProject(c.project), [], text);
    return c.project;
  };
  const loud = (x: { loud: number }[]) => x.reduce((n, h) => n + h.loud, 0) / x.length;
  assert.ok(drum(p, "hat").length > 0 && drum(p, "kick").length > 0);
  const bare = say("no hi-hats");
  assert.equal(drum(bare, "hat").length + drum(bare, "open").length, 0);
  assert.equal(drum(bare, "kick").length, drum(p, "kick").length);
  assert.ok(drum(say("add hats", bare), "hat").length > 8);
  assert.ok(loud(drum(say("quieter snare and claps"), "clap")) < loud(drum(p, "clap")));
  const toms = drum(say("add toms"), "tom");
  assert.ok(toms.length > 0 && toms.length < drum(p, "kick").length);
  const kick = say("only the kick and the bass");
  assert.deepEqual(
    kick.tracks.filter((t) => !t.mute).map((t) => t.role),
    ["bass", "drums"],
  );
  assert.equal(drum(kick, "hat").length, 0);
  const hats = say("no drums, but keep the hats");
  assert.ok(drum(hats, "hat").length > 0 && drum(hats, "kick").length === 0);
  const all = say("bring everything back", say("only the bass"));
  assert.ok(all.tracks.every((t) => !t.mute));

  // D minor has the notes of F major: a piece keeps its mode, and moves the shorter way
  assert.equal(say("in D minor", { ...p, key: "C major" }).key, "F major");
  // two wishes without a comma between them, and a way that is no key
  assert.equal(say("in F major slower", { ...p, key: "C major" }).key, "F major");
  assert.ok(say("in F major slower", { ...p, key: "C major" }).bpm < p.bpm);
  assert.equal(say("change it in a major way", { ...p, key: "C major" }).key, "C major");
  assert.equal(
    changeByWords({ ...p, key: "A minor" }, "in cis-Moll", "de").project.key,
    "C# minor",
  );
  assert.equal(changeByWords({ ...p, key: "A minor" }, "in h-Moll", "de").project.key, "B minor");
  assert.equal(say("make it a minor thing").key, p.key);

  // the beat goes for two bars, and is back
  const drop = say("add a drop");
  const gone = drum(p, "kick").length - drum(drop, "kick").length;
  assert.ok(gone > 0 && gone <= p.metre * 2);
  assert.equal(drop.beats, p.beats);
  assert.ok(drum(say("add a break"), "kick").length < drum(drop, "kick").length);
  assert.equal(drum(say("build it up"), "kick").length, drum(drop, "kick").length);
  const back = say("play it backwards");
  assert.ok(
    of(back, "original").every((t) => t.clips.every((c) => c.kind === "sound" && c.reverse)),
  );
});

test("less is a step, and none is none, however much there was", () => {
  const start = projectFrom(compose("Dark", { seed: 5, seconds: 60 }), "faded tape", "Dark", {});
  const say = (p: Project, words: string) => {
    const c = changeByWords(p, words, "en");
    return { p: c.project, did: c.did.map((d) => d.what) };
  };
  const echo = (p: Project) => p.tracks.find((t) => t.role === "chords")!.fx.echo;
  let { p } = say(start, "more echo");
  p = say(p, "more echo").p;
  const much = echo(p);
  const less = say(p, "less echo");
  assert.deepEqual(less.did, ["less echo"]);
  assert.ok(echo(less.p) > 0 && echo(less.p) < much);
  const none = say(p, "no echo");
  assert.deepEqual(none.did, ["no echo"]);
  assert.ok(none.p.tracks.every((t) => t.fx.echo === 0));
  // "not so dry" is a step the other way
  assert.deepEqual(say(p, "not so dry").did, ["less dry"]);
});

test("a sentence that is only a button is that button", () => {
  const all =
    "stop=stop, undo that=undo, Rückgängig=undo, mach das rückgängig bitte=undo, arrête !=stop, deshacer=undo, volta=undo, play it now=play, save=save, no drums=, play the swan=, stop the drums=";
  for (const [text, does] of all.split(", ").map((x) => x.split("=")))
    assert.equal(commandIn(text!) ?? "", does, text);
  // what is said while one listens, in five languages a row, whatever the piece is called: a song, "ein Stück", "ce morceau"
  const heard = `
    next | Next song, please. | nächstes Lied bitte | chanson suivante | la siguiente canción | próxima música
    next | can you skip this one | überspring dieses Lied | tu peux passer à la suivante | sáltala | pode pular essa música
    next | boring | langweilig | ennuyeux | qué aburrido | que chato
    back | previous track | das Lied davor | remets le morceau précédent | pon la canción anterior | a música anterior
    again | can you play that again | spiel das Lied bitte noch mal | rejoue ce morceau | pon esta canción otra vez | toca essa música de novo
    again | from the beginning | noch mal von vorne | depuis le début | desde el principio | do começo
    love | I really love this song! | Das Stück gefällt mir sehr | j'adore ce morceau | me encanta esta canción | gosto muito dessa música
    love | that's beautiful | wie schön | cette chanson est belle | esta canción es preciosa | essa música é linda
    never | dont like this one | ich mag dieses Lied nicht | j'aime pas cette chanson | no me gusta | não gosto dessa música
    never | not my taste | das ist nichts für mich | c'est pas mon goût | no es mi estilo | não é meu estilo
    keep | add this song to a playlist | pack das auf eine Playlist | mets ça dans une playlist | ponla en una lista | coloca essa música numa playlist
    louder | a bit louder please | mach mal lauter | plus fort s'il te plaît | sube el volumen | aumenta o volume
    quieter | it's too loud | das ist mir zu laut | baisse un peu le son | está demasiado fuerte | tá alto demais
    stop | stop the music now | mach bitte die Musik aus | arrête la musique | apaga la música por favor | desliga a música
    like | more like this, please | mehr davon | encore comme ça | algo así | mais assim
    like | something like this song | etwas Ähnliches | dans le même genre | del mismo estilo | algo parecido
    what | What song is this? | Was läuft da gerade? | C'est quoi, ce morceau ? | ¿Qué canción es esta? | que música é essa?
    what | whats this called | wie heißt das Lied | comment s'appelle ce morceau | cómo se llama esta canción | qual o nome dessa música
    what | who wrote this | von wem ist das | qui a composé ça | quién compuso esto | quem compôs isso`;
  for (const row of heard.trim().split("\n")) {
    const [does, ...said] = row.split("|").map((x) => x.trim());
    for (const [i, text] of said.entries()) assert.equal(commandIn(text, LANGS[i]), does, text);
  }
  // more than the button is said, or something else altogether
  for (const text of [
    "a song",
    "something like Satie",
    "play a song I love",
    "don't stop",
    "louder drums",
    "the last waltz",
    "one",
    "please",
    "what goes with this",
    "toca algo",
    "quelque chose de beau",
    "die Nacht",
  ])
    assert.equal(commandIn(text), null, text);
});

test("a sentence is read in its own language, and a sound has a word in each", () => {
  assert.equal(langOf("sem batida", "en"), "pt");
  assert.equal(langOf("no beat", "pt-BR"), "en");
  assert.equal(langOf("wie unter Wasser", "fr"), "de");
  assert.equal(langOf("plus de basse", "en"), "fr");
  const sea = {
    en: "under water",
    de: "unter Wasser",
    fr: "sous l'eau",
    es: "bajo el agua",
    pt: "debaixo d'água",
  };
  for (const lang of LANGS) {
    const { touch } = readTouch(sea[lang], saidIn(lang).touches);
    assert.ok(touch.tone! < -0.4, `${lang}: ${sea[lang]}`);
  }
});
