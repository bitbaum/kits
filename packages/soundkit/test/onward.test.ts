/**
 * What is said right after something was done: "more", "a bit less", "the
 * opposite", "again", "no, the other one", and what is not wanted ("stop
 * scratching", "don't loop it"), in five languages. And the drums beside a
 * record, which are as loud as somebody says, whatever the record does.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyTouchToDeck,
  commandIn,
  createDeck,
  createDesk,
  defineCatalogue,
  earFrom,
  further,
  insteadIn,
  LANGS,
  moveIn,
  moveOnward,
  onwardIn,
  onwardWords,
  plainly,
  readSay,
  saidIn,
  sayOnward,
  type Beat,
  type Plain,
  type Strip,
  type Touch,
} from "@bitbaum/soundkit";
import { EAR } from "@bitbaum/soundkit/ear";

const ear = earFrom(EAR);

const cat = defineCatalogue({
  tracks: [
    {
      id: "n",
      file: "n.mp3",
      title: "Nocturne",
      composer: "Chopin",
      performer: "Somebody",
      licence: { id: "CC0 1.0" },
      seconds: 200,
      source: "https://example.org/",
      mood: "Dark",
      region: "Europe",
      era: "Romantic",
      vocals: false,
      genres: ["Piano"],
    },
  ],
  moods: ["Dark"],
  genres: ["Piano"],
  regions: ["Europe"],
  eras: ["Romantic"],
});
/** Everything that is wrong at once: rows of what it should be, and how it is said in five languages. */
const all = (table: string, got: (s: string, lang: string) => unknown) => {
  const wrong = table
    .trim()
    .split("\n")
    .map((row) => row.split("|").map((c) => c.trim()))
    .flatMap(([want, ...said]) =>
      said
        .map((s, i) => ({ s, want, got: String(got(s, LANGS[i] as string)) }))
        .filter((r) => r.got !== r.want),
    );
  assert.deepEqual(wrong, []);
};

test("onward: how much further, in five languages", () => {
  all(
    `
    1      | more               | mehr                | plus               | más                 | mais
    1      | not enough!        | das reicht nicht    | pas assez          | no es suficiente    | não basta
    1.4    | even more          | noch mehr           | encore plus        | todavía más         | ainda mais
    1.8    | way more           | viel mehr           | beaucoup plus      | mucho más           | muito mais
    0.5    | a bit more, please | noch ein bisschen   | encore un peu      | un poquito más      | mais um pouco
    -0.5   | that's too much    | das ist zu viel     | c'est trop         | es demasiado        | é demais
    -0.5   | not so much        | nicht so viel       | pas autant         | no tanto            | não tanto
    -0.25  | a little less      | ein bisschen weniger | un peu moins      | un poco menos       | um pouco menos
    -0.75  | much less          | viel weniger        | beaucoup moins     | mucho menos         | muito menos
    -2     | the opposite       | das Gegenteil       | le contraire       | lo contrario        | o contrário
    0      | leave it like that | lass das so         | laisse comme ça    | déjalo así          | deixa assim
    again  | once more          | noch einmal         | encore une fois    | otra vez            | mais uma vez
    other  | no, the other one  | nein, die andere    | non, l'autre       | no, la otra         | não, a outra
    both   | the other one too  | die andere auch     | l'autre aussi      | la otra también     | a outra também
    both   | same on the right  | das Gleiche rechts  | pareil à droite    | lo mismo a la derecha | o mesmo à direita
    both   | on the other one too | bei der anderen auch | sur l'autre aussi | en el otro también | no outro também
    shorter | too long          | zu lang             | trop long          | demasiado largo     | longo demais
    shorter | not that long     | nicht so lang       | pas si long        | no tan largo        | não tão longo
    longer | longer             | länger              | plus long          | más largo           | mais longo
    longer | that's too short   | das ist zu kurz     | c'est trop court   | es muy corto        | é curto demais
    enough | that's enough      | das reicht          | ça suffit          | ya basta            | já chega
    no     | no                 | nein                | non                | no                  | não
    no     | no, not that       | nein, nicht das     | non, pas ça        | no, eso no          | não, isso não
    no     | that's not it      | das ist es nicht    | ce n'est pas ça    | no es eso           | não é isso
    back   | it was better before | vorher war es besser | c'était mieux avant | estaba mejor antes | antes estava melhor
    back   | that's not what I meant | das meinte ich nicht | ce n'est pas ce que je voulais dire | no me refería a eso | não foi isso que eu quis dizer
    back   | no, not like that  | nein, nicht so      | non, pas comme ça  | no, así no          | não, assim não
    null   | this one           | dieses              | celle-ci           | esta                | essa
    null   | that               | das                 | ça                 | eso                 | isso
    null   | more echo          | mehr Echo           | plus d'écho        | más eco             | mais eco
    null   | something sad      | etwas Trauriges     | quelque chose de triste | algo triste    | algo triste
    `,
    onwardIn,
  );
  assert.equal(onwardIn(""), null);
  // what stands in the lists is found again, and means one thing
  for (const lang of LANGS)
    for (const row of onwardWords(lang))
      for (const said of row.split(",")) assert.notEqual(onwardIn(said, lang), null, said);
});

test("onward: a change to the sound goes further, and never past its end", () => {
  const go = (last: Touch, by: number) => further(last, by)?.touch ?? null;
  assert.deepEqual(go({ effects: { echo: 0.6 } }, 1), { effects: { echo: 0.78 } });
  assert.deepEqual(go({ effects: { echo: 0.6 } }, -0.5), { effects: { echo: 0.3 } });
  assert.deepEqual(go({ effects: { echo: 0.6 } }, -2), { effects: { echo: 0 } }, "no echo");
  assert.deepEqual(go({ low: -0.6 }, 1), { low: -0.78 });
  assert.deepEqual(go({ low: -0.6 }, -2), { low: 0.6 }, "less bass, and more of it");
  assert.equal(go({ low: -1 }, 1), null, "no bass is as little as there is");
  assert.deepEqual(go({ tone: -0.7 }, -0.75), { tone: -0.175, pads: { water: 0 } });
  // what is said from where it is goes on from there
  assert.deepEqual(go({ level: 0.3 }, 1), { level: 0.3 });
  assert.deepEqual(go({ level: 0.3 }, -0.5), { level: -0.15 });
  assert.deepEqual(go({ level: 0.3 }, -2), { level: -0.6 }, "as far below as it was above");
  assert.deepEqual(go({ semitones: 2 }, 0.5), { semitones: 1 });
  assert.deepEqual(go({ semitones: 1 }, -0.25), { semitones: -1 }, "a note is the least there is");
  // drums that were put under it: more of them are louder ones
  assert.deepEqual(go({ beat: "house" }, 1), { drums: 0.3 });
  assert.deepEqual(go({ beat: "house" }, -2), { beat: false });
  assert.deepEqual(go({ beat: false }, -2), { beat: true });
  assert.equal(go({ reset: true }, 1), null);
  assert.equal(go({ effects: { echo: 0.6 } }, 0), null, "as it is");
  // on and on, and it stays within what there is
  for (const start of [{ effects: { echo: 0.6 } }, { tone: 0.35 }, { swirl: 0.6 }] as Touch[]) {
    let at: Touch | undefined = start;
    let was = 0;
    for (let i = 0; at && i < 12; i++) {
      at = further(at, 1)?.last;
      const v = Math.abs(at?.effects?.echo ?? at?.tone ?? at?.swirl ?? 1);
      assert.ok(v >= was && v <= 1, `${v}`);
      was = v;
    }
    assert.ok(was > 0.95);
  }
  // "more", "too much", "more": each goes on from the one before
  const more = further({ level: 0.3 }, 1) ?? assert.fail();
  const less = further(more.last, -0.5) ?? assert.fail();
  assert.equal(less.touch.level, -0.15);
  const back = further(more.last, -2) ?? assert.fail();
  assert.equal(further(back.last, 1)?.touch.level, -0.3, "more of the opposite");
});

test("onward: a move of the hand once more, further, or the other way", () => {
  const ten = { n: 10, of: "seconds" } as const;
  assert.deepEqual(moveOnward({ do: "scratch" }, "again"), { do: "scratch" });
  assert.deepEqual(moveOnward({ do: "loop" }, "shorter"), { do: "shorter" });
  assert.deepEqual(moveOnward({ do: "shorter" }, "longer"), { do: "longer" });
  assert.equal(moveOnward({ do: "scratch" }, "shorter"), null, "nothing goes round");
  assert.equal(moveOnward({ do: "backwards" }, "again"), null, "it runs backwards already");
  assert.deepEqual(moveOnward({ do: "ahead", by: ten }, 1), { do: "ahead", by: ten });
  assert.deepEqual(moveOnward({ do: "ahead", by: ten }, 0.5), {
    do: "ahead",
    by: { n: 5, of: "seconds" },
  });
  assert.deepEqual(moveOnward({ do: "ahead", by: ten }, -0.5), {
    do: "behind",
    by: { n: 5, of: "seconds" },
  });
  assert.deepEqual(moveOnward({ do: "behind" }, -2), {
    do: "ahead",
    by: { n: 20, of: "seconds" },
  });
  assert.deepEqual(moveOnward({ do: "loop" }, 1), { do: "longer" });
  assert.deepEqual(moveOnward({ do: "loop" }, -0.5), { do: "shorter" });
  assert.deepEqual(moveOnward({ do: "loop" }, -2), { do: "unloop" });
  assert.deepEqual(moveOnward({ do: "backwards" }, -2), { do: "forwards" });
  assert.deepEqual(moveOnward({ do: "groove" }, 1), { do: "groove" });
  assert.equal(moveOnward({ do: "backwards" }, 1), null);
  assert.equal(moveOnward({ do: "scratch" }, 0), null);
  assert.equal(moveOnward({ do: "fit" }, -2), null);
});

test("onward: a sentence said to music that is written in notes, said once more", () => {
  const say = (words: string, by: number, lang = "en") => {
    const r = sayOnward(words, by, { ear, lang });
    return r && `${r.back ? "back, then " : ""}${r.words}`;
  };
  assert.equal(say("sadder", 1), "sadder");
  assert.equal(say("langsamer", 0.5, "de"), "ein bisschen langsamer");
  assert.equal(say("plus triste", 1.8, "fr"), "beaucoup plus triste");
  assert.equal(say("sadder", -0.5), "back, then a little sadder");
  assert.equal(say("sadder", -2), "back, then make it happier");
  assert.equal(say("mach es dunkler", -2, "de"), "back, then make it brighter");
  assert.equal(say("plus d'écho", -2, "fr"), "back, then no echo");
  assert.equal(say("add strings", -2), "back, then ");
  assert.equal(say("sadder", 0), null);
});

test("onward: what is not wanted ends, and does not begin", () => {
  all(
    `
    enough   | stop scratching          | hör auf zu scratchen     | arrête de scratcher      | deja de rascar           | para de arranhar
    enough   | stop building it up      | hör auf aufzubauen       | arrête la montée         | para la subida           | para a subida
    enough   | don't fade it out        | nicht ausblenden         | pas de fondu             | no hagas un fundido      | não faz fade out
    unloop   | don't loop it            | loop das nicht           | ne boucle pas ça         | no más loop              | não repete essa parte
    unloop   | stop looping this part   | keine Schleife           | arrête la boucle         | sin bucle                | sem loop
    forwards | don't play it backwards  | spiel es nicht rückwärts | ne joue pas ça à l'envers | no toca al revés        | não toca ao contrário
    unmute   | don't mute it            | mach das nicht stumm     | ne coupe pas le son      | no lo silencies          | não silencia isso
    unrecord | don't record this        | nimm das nicht auf       | n'enregistre pas         | no grabes esto           | não grava isso
    hands    | stop mixing by yourself  | misch nicht mehr selbst  | arrête de mixer tout seul | deja de mezclar solo    | para de mixar sozinho
    `,
    // what the lists do not know in every form is for the ear
    (s, lang) => {
      const [{ words, lang: of }] = plainly(s, cat, { ear, lang, loaded: true }) as [Plain];
      return moveIn(words, of)?.do;
    },
  );
  // "no, loop it" puts something right: it is wanted
  assert.equal(insteadIn("no, loop it"), "loop it");
  assert.equal(insteadIn("nein, langsamer"), "langsamer");
  assert.equal(insteadIn("no drums"), null);
  const plain = (s: string, lang: string) =>
    plainly(s, cat, { lang, loaded: true })
      .map((p) => p.words)
      .join("; ");
  assert.equal(plain("no, loop it", "en"), "loop it");
  assert.equal(plain("non, plus lent", "fr"), "plus lent");
  // "don't stop" and "never play this again" are what they always were
  assert.equal(moveIn("don't stop"), null);
  assert.equal(moveIn("never play this again"), null);
});
test("onward: a change that is not wanted is taken off", () => {
  const change = (s: string, lang = "en") =>
    readSay(s, cat, { ...saidIn(lang as "en"), lang: lang as "en", loaded: true }).change;
  assert.deepEqual(change("don't add a beat"), { beat: false });
  assert.deepEqual(change("no more echo"), { effects: { echo: 0 } });
  assert.equal(change("don't slow it down")?.rate, 1);
  assert.equal(change("nicht langsamer", "de")?.rate, 1);
  assert.deepEqual(change("without drums, but with echo"), { beat: false, effects: { echo: 0.6 } });
});

test("questions: how fast, why, and what can be said", () => {
  all(
    `
    facts | how fast is this?       | wie schnell ist das?          | c'est quel tempo ?              | ¿qué tempo tiene?       | qual é o andamento?
    facts | what key is it in?      | in welcher Tonart ist das?    | c'est en quelle tonalité ?      | ¿en qué tonalidad está? | em que tom está?
    why   | why don't they fit?     | warum passen die nicht?       | pourquoi ça ne va pas ensemble ? | ¿por qué no encajan?   | por que não combinam?
    why   | do they go together?    | passen die zusammen?          | est-ce que ça va ensemble ?     | ¿van bien juntos?       | ficam bem juntos?
    help  | what can I say?         | was kann ich sagen?           | qu'est-ce que je peux dire ?    | ¿qué puedo decir?       | o que posso dizer?
    help  | I don't know what to do | ich weiß nicht, was ich machen soll | je ne sais pas quoi faire | no sé qué hacer         | não sei o que fazer
    undo  | never mind              | vergiss es                    | laisse tomber                   | olvídalo                | deixa pra lá
    undo  | don't do that           | mach das nicht                | ne fais pas ça                  | no hagas eso            | não faz isso
    love  | perfect!                | perfekt!                      | parfait !                       | ¡perfecto!              | perfeito!
    `,
    commandIn,
  );
});

test("the drums beside a record have a loudness of their own", () => {
  all(
    `
    0.3  | louder drums           | das Schlagzeug lauter       | la batterie plus fort       | más alta la batería       | a bateria mais alta
    0.3  | more drums             | mehr Schlagzeug             | plus de batterie            | más batería               | mais bateria
    0.3  | I can't hear the beat  | man hört den Beat nicht     | on n'entend pas la batterie | no se oye la batería      | não ouço a bateria
    -0.3 | the drums are too loud | das Schlagzeug ist zu laut  | la batterie est trop forte  | la batería está muy alta  | a bateria está muito alta
    -0.3 | turn the beat down     | dreh den Beat runter        | baisse la batterie          | baja la batería           | abaixa a batida
    `,
    (s, lang) => {
      const l = lang as "en";
      const { change } = readSay(s, cat, { ...saidIn(l), lang: l, loaded: true });
      return change && Object.keys(change).join() === "drums"
        ? change.drums
        : JSON.stringify(change);
    },
  );
  // "add drums, and louder" is louder all in all
  const { change } = readSay("add drums, louder", cat, {
    ...saidIn("en"),
    lang: "en",
    loaded: true,
  });
  assert.deepEqual(change, { beat: true, level: 0.3 });
});

test("on a desk: the drums alone get louder, and whoever says 'faster' lets go of a held record", () => {
  const clock = { t: 0 };
  const decks = [0, 1].map(() => {
    const d = createDeck({ stretch: { schedule() {} }, now: () => clock.t });
    d.loaded(200, null);
    return d;
  }) as [ReturnType<typeof createDeck>, ReturnType<typeof createDeck>];
  const silent = new Proxy({}, { get: () => () => {} }) as Strip;
  const desk = createDesk({ decks, strips: [silent, silent], now: () => clock.t });
  const now = { on: false, level: 0.45, pump: 0, groove: null as string | null };
  const beat = {
    setBass() {},
    setKey() {},
    setBpm() {},
    playing: () => now.on,
    level: () => now.level,
    setLevel: (v: number) => void (now.level = v),
    pump: () => now.pump,
    setPump: (v: number) => void (now.pump = v),
    groove: () => now.groove,
    setGroove: (n: string) => void (now.groove = n),
    start: () => void (now.on = true),
    stop: () => void (now.on = false),
  } as unknown as Beat;
  const change = (t: Touch) =>
    applyTouchToDeck(t, { desk, decks, deck: 0, beat, piece: cat.tracks[0] ?? null });
  change({ drums: -0.3 });
  assert.equal(now.on, false, "there are none that could be quieter");
  change({ drums: 0.3 });
  assert.deepEqual([now.on, now.level], [true, 0.45], "there were none: now there are");
  change({ drums: 0.3 });
  assert.ok(now.level > 0.65 && now.level < 0.7);
  assert.equal(desk.value("a.level"), 1, "the record is as loud as it was");
  change({ drums: -0.3 });
  assert.ok(Math.abs(now.level - 0.45) < 0.01);
  change({ drums: 0.9 });
  assert.equal(now.level, 1);
  change({ reset: true });
  assert.deepEqual([now.on, now.level], [false, 0.45]);
  change({ pump: -0.5 });
  assert.equal(now.on, false, "less of nothing brings no drums");
  change({ pump: 0.8 });
  assert.deepEqual([now.on, now.pump], [true, 0.8], "what pumps needs a kick to pump with");
  change({ pump: -0.5 });
  assert.equal(now.pump, 0.4);
  change({ reset: true });
  assert.deepEqual([now.on, now.pump], [false, 0]);

  change({ rate: 0.84, vinyl: true });
  assert.ok(desk.pads.on(0).slow > 0);
  const slower = further({ rate: 0.84, vinyl: true }, 1) ?? assert.fail();
  const was = desk.pads.on(0).slow;
  change(slower.touch);
  assert.ok(desk.pads.on(0).slow > was, "slower still");
  change({ rate: 1 });
  change({ rate: 0.84, vinyl: true });
  change({ rate: 1.19, vinyl: true });
  assert.deepEqual([desk.pads.on(0).slow, decks[0].state().rate], [0, 1], "as fast as it was");
  change({ rate: 1.19, vinyl: true });
  assert.equal(decks[0].state().rate, 1.19);
  change({ rate: 1 });
  change({ rate: 0.84, vinyl: true });
  const other = further({ rate: 0.84, vinyl: true }, -2) ?? assert.fail();
  change(other.touch);
  assert.equal(desk.pads.on(0).slow, 0);
  assert.ok(Math.abs(decks[0].state().rate - 1.19) < 1e-3, "faster by as much");

  // "slower", "slower", "slower": every one of them is heard, also where a hand can hold it back no further
  const speed = () => {
    const { slow } = desk.pads.on(0);
    return decks[0].state().rate * (slow ? 0.9 - 0.2 * slow : 1);
  };
  const near = (is: number, why?: string) =>
    assert.ok(Math.abs(speed() - is) < 0.01, `${why ?? "its speed"}: ${speed()}, not ${is}`);
  const slow = { rate: 0.84, vinyl: true };
  change({ rate: 1 });
  for (const is of [0.84, 0.71, 0.59, 0.5]) {
    change(slow);
    near(is, "slower still");
  }
  change({ rate: 1.19, vinyl: true });
  near(0.59, "faster, and slower than it was made all the same");
  change({ rate: 1 });
  near(1);
  // faster, and then slower: as it was
  change({ rate: 1.19, vinyl: true });
  change(slow);
  assert.deepEqual([desk.pads.on(0).slow, decks[0].state().rate], [0, 1]);
  // "slower", "more", "too much": between the two; "less" ends where it began
  let at = further(slow, 1) ?? assert.fail();
  change(slow);
  change(at.touch);
  near(0.743);
  at = further(at.last, -0.5) ?? assert.fail();
  change(at.touch);
  near(0.81, "too much");
  for (let i = 0; i < 3; i++) {
    const less = further(at.last, -0.5);
    if (less) change((at = less).touch);
  }
  near(1, "less and less slow");
  assert.equal(further(at.last, -0.5), null, "nothing is left of it");
  // the opposite of all of that is as much faster as "faster" is
  change(slow);
  const more = further(slow, 1) ?? assert.fail();
  change(more.touch);
  change((further(more.last, -2) ?? assert.fail()).touch);
  near(1.19);
  change({ rate: 0.5 });
  assert.equal(decks[0].state().rate, 0.5, "half speed is half of its own");
});
