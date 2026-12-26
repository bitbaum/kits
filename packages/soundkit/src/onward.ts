/**
 * "More", "a bit less", "that's too much", "the opposite", "again", "no, the
 * other one": what is said right after something was done, and means only that.
 * `onwardIn` hears it; `further` takes a change to the sound that far, and
 * `moveOnward` a move of the hand.
 */
import { kernel } from "./command.js";
import { calledIn, howMuch, lessOf } from "./degree.js";
import type { Ear } from "./ear.js";
import type { DeckMove, Length } from "./moves.js";
import { LANGS, langFrom, type Lang } from "./said.js";
import type { Touch } from "./touch.js";

/**
 * How much further, as a share of what was done: 1 is as much again, -0.5 half
 * of it back, -2 the other way, 0 as it is. Or once more; on the other record
 * and not on this one; there as well; that it is enough; simply "no"; or that
 * it was better before. What is too long or too short is what goes round, or
 * else what plays.
 */
export type Onward =
  number | "again" | "other" | "both" | "enough" | "no" | "back" | "shorter" | "longer";
type Row = readonly [en: string, de: string, fr: string, es: string, pt: string];

const SAID: readonly (readonly [Onward, Row])[] = [
  [
    1,
    [
      "more, some more, more than that, more of it, further, go further, take it further, not enough, that's not enough, still not enough, I want more, I need more, give me more, stronger, make it stronger, one notch more, push it, push it further",
      "mehr, mach mehr, gib mehr, gib mir mehr, ich will mehr, mehr davon, stärker, mach das stärker, noch weiter, nicht genug, das ist nicht genug, das ist noch nicht genug, das reicht nicht, reicht nicht, zu wenig, das ist zu wenig, eine Stufe mehr",
      "plus, plus que ça, davantage, encore davantage, va plus loin, plus loin, pas assez, ce n'est pas assez, c'est pas assez, ça ne suffit pas, ça suffit pas, j'en veux plus, encore plus de ça, un cran de plus, plus intense",
      "más, más que eso, dale más, ponle más, quiero más, más de eso, no es suficiente, no basta, eso no basta, es poco, muy poco, le falta, un punto más, más intenso",
      "mais, mais que isso, dá mais, quero mais, mais disso, não é suficiente, não basta, isso não basta, não chega, é pouco, muito pouco, tá pouco, mais intenso",
    ],
  ],
  [
    1.4,
    [
      "even more, more still, and more",
      "noch mehr, noch stärker",
      "encore plus, toujours plus, plus encore",
      "aún más, todavía más, más todavía, más aún",
      "ainda mais, mais ainda",
    ],
  ],
  [
    1.8,
    [
      "much more, a lot more, lots more, way more, far more, much stronger, as much as you can, all the way, full on, to the max, max",
      "viel mehr, deutlich mehr, sehr viel mehr, viel stärker, bis zum Anschlag, voll auf, ganz auf, volle Kanne, maximal",
      "beaucoup plus, bien plus, nettement plus, à fond, au maximum",
      "mucho más, muchísimo más, al máximo, a tope, a fondo",
      "muito mais, bem mais, ao máximo, no máximo, no talo",
    ],
  ],
  [
    0.5,
    [
      "a bit more, a little more, a little bit more, slightly more, a tad more, a touch more, a hair more, a bit further, a little further, a bit stronger",
      "ein bisschen mehr, bisschen mehr, etwas mehr, ein wenig mehr, noch ein bisschen, noch ein bisschen mehr, noch etwas, noch etwas mehr, noch ein wenig, einen Tick mehr, ein bisschen stärker, etwas stärker",
      "un peu plus, encore un peu, un peu plus encore, un petit peu plus, un poil plus, légèrement plus, un chouïa plus, un tout petit peu plus",
      "un poco más, un poquito más, algo más, otro poco, otro poquito, un pelín más",
      "um pouco mais, um pouquinho mais, mais um pouco, mais um pouquinho, um tiquinho mais, só mais um pouco",
    ],
  ],
  [
    -0.5,
    [
      "less, too much, that's too much, not so much, not that much, not as much, less than that, less of it, tone it down, dial it back, dial it down, ease off, weaker, more subtle, more subtly, one notch less, it is over the top, too strong",
      "weniger, mach weniger, weniger davon, zu viel, das ist zu viel, nicht so viel, nicht so stark, zu stark, das ist zu stark, schwächer, mach das schwächer, dezenter, subtiler, nimm etwas weg, eine Stufe weniger, übertreib nicht, das ist übertrieben",
      "moins, moins que ça, trop, c'est trop, c'en est trop, pas autant, pas autant que ça, pas tant, plus subtil, plus léger, un cran de moins, vas-y mollo, plus mollo, vas-y plus mollo, c'est exagéré",
      "menos, menos que eso, demasiado, es demasiado, eso es demasiado, no tanto, es mucho, más sutil, un punto menos, te pasaste, no te pases",
      "menos, menos que isso, demais, é demais, isso é demais, tá demais, não tanto, nem tanto, é muito, mais sutil, exagerou, tá exagerado",
    ],
  ],
  [
    -0.25,
    [
      "a bit less, a little less, a little bit less, slightly less, a tad less, a touch less, a hair less, a bit too much, a little too much",
      "etwas weniger, ein bisschen weniger, bisschen weniger, ein wenig weniger, einen Tick weniger, ein bisschen zu viel, etwas zu viel, ein bisschen schwächer",
      "un peu moins, un petit peu moins, un poil moins, légèrement moins, un peu trop, un chouïa moins",
      "un poco menos, un poquito menos, algo menos, un pelín menos",
      "um pouco menos, um pouquinho menos, um tiquinho menos, um pouco demais",
    ],
  ],
  [
    -0.75,
    [
      "much less, a lot less, way less, far less, way too much, far too much, much too much",
      "viel weniger, deutlich weniger, sehr viel weniger, viel zu viel, viel zu stark",
      "beaucoup moins, bien moins, nettement moins, beaucoup trop, bien trop",
      "mucho menos, muchísimo menos, muchísimo",
      "muito menos, bem menos",
    ],
  ],
  [
    -2,
    [
      "the opposite, do the opposite, quite the opposite, the other way, the other direction, the wrong way, wrong direction",
      "das Gegenteil, genau das Gegenteil, mach das Gegenteil, in die andere Richtung, andere Richtung, falsche Richtung",
      "le contraire, fais le contraire, tout le contraire, dans l'autre sens, l'autre sens, mauvaise direction",
      "lo contrario, haz lo contrario, todo lo contrario, al contrario, en el otro sentido",
      "o contrário, o oposto, faz o contrário, faça o contrário, no outro sentido",
    ],
  ],
  [
    0,
    [
      "keep it like that, leave it like that, leave it, leave it as it is, like that, just right, that is right, perfect like that, stay there, don't change it, don't change anything, don't touch it, don't touch anything, leave it alone",
      "lass das so, lass es so, so lassen, so bleibt's, so bleibt das, genau so, so ist es gut, so ist das gut, passt so, das passt so, so passt es, so passt das, perfekt so, bleib so, ändere nichts, nichts ändern, das nicht ändern, fass nichts an",
      "garde ça comme ça, laisse comme ça, laisse ça comme ça, c'est bon comme ça, c'est bien comme ça, comme ça c'est bien, comme ça c'est bon, comme ça, parfait comme ça, voilà, reste comme ça, ne change rien, change rien, ne touche à rien, touche à rien",
      "déjalo así, déjala así, así está bien, así, así mismo, así es perfecto, perfecto así, justo así, no cambies nada, no toques nada",
      "deixa assim, deixe assim, assim tá bom, assim está bom, tá bom assim, está bom assim, assim, assim mesmo, perfeito assim, não muda nada, não mude nada, não mexe em nada, não mexe mais",
    ],
  ],
  [
    "shorter",
    [
      "shorter, make it shorter, a bit shorter, a little shorter, much shorter, too long, it's too long, that's too long, much too long, way too long, a bit too long, not so long, not that long, not as long, half as long, half of it",
      "kürzer, mach es kürzer, ein bisschen kürzer, etwas kürzer, viel kürzer, zu lang, das ist zu lang, es ist zu lang, viel zu lang, etwas zu lang, nicht so lang, nicht so lange, halb so lang, die Hälfte",
      "plus court, plus courte, fais plus court, rends ça plus court, un peu plus court, beaucoup plus court, trop long, trop longue, c'est trop long, bien trop long, un peu trop long, pas si long, pas aussi long, moins long, moitié moins long, la moitié",
      "más corto, más corta, hazlo más corto, un poco más corto, mucho más corto, demasiado largo, es demasiado largo, muy largo, es muy largo, un poco largo, no tan largo, menos largo, la mitad de largo",
      "mais curto, mais curta, faz mais curto, um pouco mais curto, bem mais curto, longo demais, é longo demais, tá longo demais, muito longo, é muito longo, tá muito longo, não tão longo, menos longo, metade, a metade",
    ],
  ],
  [
    "longer",
    [
      "longer, make it longer, a bit longer, a little longer, much longer, too short, it's too short, that's too short, much too short, way too short, a bit too short, not long enough, longer than that, twice as long, double the length",
      "länger, mach es länger, ein bisschen länger, etwas länger, viel länger, zu kurz, das ist zu kurz, es ist zu kurz, viel zu kurz, etwas zu kurz, nicht lang genug, nicht lange genug, doppelt so lang, doppelt so lange",
      "plus long, plus longue, fais plus long, rends ça plus long, un peu plus long, beaucoup plus long, trop court, trop courte, c'est trop court, bien trop court, un peu trop court, pas assez long, pas assez longue, deux fois plus long",
      "más largo, más larga, hazlo más largo, un poco más largo, mucho más largo, demasiado corto, es demasiado corto, muy corto, es muy corto, un poco corto, no es lo bastante largo, el doble de largo",
      "mais longo, mais longa, faz mais longo, um pouco mais longo, bem mais longo, curto demais, é curto demais, tá curto demais, muito curto, é muito curto, tá muito curto, não é longo o bastante, o dobro",
    ],
  ],
  [
    "again",
    [
      "again, once more, one more time, another time, do it again, do that again, and again, the same again",
      "nochmal, noch mal, noch einmal, nochmals, mach das nochmal, mach das noch mal, mach das noch einmal, und nochmal, das Gleiche nochmal, das Gleiche noch mal",
      "encore, encore une fois, refais, refais ça, refais-le, une autre fois, la même chose encore",
      "otra vez, de nuevo, una vez más, hazlo otra vez, hazlo de nuevo, repítelo, lo mismo otra vez",
      "de novo, outra vez, mais uma vez, faz de novo, faz isso de novo, faz outra vez, o mesmo de novo",
    ],
  ],
  [
    "other",
    [
      "no the other one, no not this one the other one, not this one the other one, not this one but the other, I meant the other one, I mean the other one, wrong side, wrong record, wrong deck, on the other one, no on the other one, on the other one instead",
      "nein die andere, nein nicht die sondern die andere, nicht die sondern die andere, nicht diese sondern die andere, ich meinte die andere, ich meine die andere, falsche Seite, falsche Platte, auf der anderen, bei der anderen, nein auf der anderen, nein bei der anderen, nein das andere, ich meinte das andere",
      "non l'autre, pas celui-ci l'autre, pas celle-ci l'autre, je voulais dire l'autre, je parlais de l'autre, mauvais côté, mauvais disque, sur l'autre, non sur l'autre",
      "no el otro, no la otra, este no el otro, esta no la otra, quería decir el otro, quería decir la otra, me refería al otro, me refería a la otra, lado equivocado, en el otro, en la otra, no en el otro, no en la otra",
      "não o outro, não a outra, esse não o outro, essa não a outra, eu quis dizer o outro, eu quis dizer a outra, lado errado, no outro, na outra, não no outro, não na outra",
    ],
  ],
  [
    "both",
    [
      "the other one too, the other one as well, the other too, and the other one too, same for the other one, same on the other one, the same for the other one, the same on the other one, on both, on both of them, for both, do it to both, do that on both, do it on both, on the other one too, on the other one as well, on the other too, the other side too, the other side as well, on the other side too, on the other side as well, same on the other side, the same on the other side, do the same on the other side, do the same on the other one, do the same to the other one, do that on the other one too, do that to the other one too, same on the right, same on the left, the same on the right, the same on the left, on the right too, on the left too, on the right as well, on the left as well",
      "die andere auch, die andere genauso, die andere ebenso, und die andere auch, bei der anderen auch, auf der anderen auch, das Gleiche bei der anderen, das Gleiche auf der anderen, das andere auch, bei beiden, auf beiden, für beide, auf der anderen Seite auch, bei der anderen genauso, auf der anderen genauso, das Gleiche auf der anderen Seite, das Gleiche bei der anderen Seite, dasselbe auf der anderen Seite, dasselbe bei der anderen, dasselbe auf der anderen, mach das bei der anderen auch, mach das auf der anderen auch, mach das Gleiche bei der anderen, mach das Gleiche auf der anderen, das Gleiche rechts, das Gleiche links, dasselbe rechts, dasselbe links, rechts auch, links auch, mach das rechts auch, mach das links auch",
      "l'autre aussi, et l'autre aussi, pareil pour l'autre, pareil sur l'autre, la même chose sur l'autre, la même chose pour l'autre, sur les deux, pour les deux, sur l'autre aussi, de l'autre côté aussi, pareil de l'autre côté, la même chose de l'autre côté, fais pareil sur l'autre, fais pareil pour l'autre, fais pareil de l'autre côté, fais la même chose sur l'autre, pareil à droite, pareil à gauche, à droite aussi, à gauche aussi",
      "el otro también, la otra también, y el otro también, y la otra también, lo mismo en el otro, lo mismo en la otra, igual en el otro, en los dos, en ambos, para los dos, en el otro también, en la otra también, en el otro lado también, lo mismo en el otro lado, igual en la otra, igual en el otro lado, haz lo mismo en el otro, haz lo mismo en la otra, haz lo mismo en el otro lado, lo mismo a la derecha, lo mismo a la izquierda, a la derecha también, a la izquierda también",
      "o outro também, a outra também, e o outro também, e a outra também, o mesmo no outro, o mesmo na outra, igual no outro, nos dois, em ambos, para os dois, no outro também, na outra também, do outro lado também, o mesmo do outro lado, igual na outra, igual do outro lado, faz o mesmo no outro, faz o mesmo na outra, faz o mesmo do outro lado, o mesmo à direita, o mesmo à esquerda, na direita também, na esquerda também, à direita também, à esquerda também",
    ],
  ],
  [
    "no",
    [
      "no, nope, nah, no no, no no no, oh no, noo, not that, no not that, that's not it, no that's not it, I didn't want that, I don't want that, " +
        "that's not what I wanted, not what I wanted",
      "nein, nö, nee, nein nein, nein nein nein, oh nein, nicht das, nein nicht das, das ist es nicht, das wollte ich nicht, das will ich nicht",
      "non, nan, non non, non non non, oh non, pas ça, non pas ça, ce n'est pas ça, c'est pas ça, ce n'est pas ce que je voulais, " +
        "c'est pas ce que je voulais, je ne voulais pas ça, je voulais pas ça, je ne veux pas ça",
      "no, no no, no no no, que no, ay no, eso no, no eso no, no es eso, no no es eso, no es lo que quería, no era lo que quería, " +
        "no quería eso, no quiero eso",
      "não, nao, não não, não não não, ah não, isso não, não isso não, não é isso, não era isso, não foi isso, não era isso que eu queria, " +
        "não queria isso, não quero isso",
    ],
  ],
  [
    "back",
    [
      "not like that, no not like that, that's not what I meant, not what I meant, that's not what I said, I didn't mean that, I did not mean that, " +
        "I didn't say that, wrong, that's wrong, that was wrong, no that's wrong, it was better before, that was better before, better before, " +
        "it was better without, I liked it better before, you misunderstood, you got me wrong",
      "nicht so, nein nicht so, so nicht, nein so nicht, das meinte ich nicht, das meine ich nicht, das habe ich nicht gemeint, " +
        "so meinte ich das nicht, so war das nicht gemeint, das war nicht gemeint, das habe ich nicht gesagt, falsch, das ist falsch, das war falsch, " +
        "vorher war es besser, es war vorher besser, davor war es besser, ohne war es besser, falsch verstanden, du hast mich falsch verstanden, " +
        "missverstanden",
      "pas comme ça, non pas comme ça, ce n'est pas ce que je voulais dire, c'est pas ce que je voulais dire, ce n'est pas ce que j'ai dit, " +
        "j'ai pas dit ça, c'est faux, faux, c'était mieux avant, mieux avant, c'était mieux sans, tu as mal compris, vous avez mal compris, mal compris",
      "así no, no así no, no me refería a eso, no quería decir eso, no quise decir eso, no he dicho eso, no dije eso, incorrecto, " +
        "estaba mejor antes, antes estaba mejor, era mejor antes, mejor antes, estaba mejor sin eso, me has entendido mal, me entendiste mal",
      "assim não, não assim não, não foi isso que eu quis dizer, não quis dizer isso, não foi isso que eu disse, errado, está errado, tá errado, " +
        "isso está errado, antes estava melhor, estava melhor antes, era melhor antes, melhor antes, estava melhor sem isso, você entendeu errado, " +
        "você me entendeu errado",
    ],
  ],
  [
    "enough",
    [
      "enough, that's enough, that'll do, that will do, enough of that, stop doing that, cut it out",
      "genug, das reicht, es reicht, reicht, genug davon, Schluss damit, lass das, hör auf damit, hör damit auf",
      "assez, ça suffit, c'est assez, assez de ça",
      "basta, ya basta, suficiente, es suficiente, deja eso",
      "basta, já basta, chega, já chega, chega disso, já deu, para com isso",
    ],
  ],
];

const tables = new Map<Lang, Map<string, Onward>>();
const wordsIn = (lang: Lang) => {
  let t = tables.get(lang);
  if (!t) {
    tables.set(lang, (t = new Map()));
    for (const [by, row] of SAID)
      for (const said of (row[LANGS.indexOf(lang)] as string).split(",").map(kernel))
        if (said && !t.has(said)) t.set(said, by);
  }
  return t;
};
/** Everything that is said so in one language. */
export const onwardWords = (lang: Lang): string[] =>
  SAID.map(([, row]) => row[LANGS.indexOf(lang)] as string);

/** What "more", "a bit less" or "again" wants of what was done last; `null` where more than that was said. */
export function onwardIn(text: string, lang = "en"): Onward | null {
  const said = kernel(text);
  const own = langFrom(lang);
  for (const l of said ? [own, ...LANGS.filter((x) => x !== own)] : []) {
    const by = wordsIn(l).get(said);
    if (by !== undefined) return by;
  }
  return null;
}

const round = (v: number) => Math.round(v * 1000) / 1000;
/** Between 0 and 1, or -1 and 1: "more" goes about half of what is left, "less" never past nothing. */
function on(v: number, by: number): number {
  const size = Math.abs(v);
  if (by <= -1) return round(-Math.sign(v) * Math.min(0.6, size));
  const next = by > 0 ? size + (1 - size) * Math.min(0.95, 0.45 * by) : size * (1 + by);
  return round(Math.sign(v) * next);
}
/** An echo has no opposite: it goes. */
const off = (v: number, by: number) => Math.max(0, on(v, by));
const each = <T extends Partial<Record<string, number>>>(o: T, by: number): T =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, off(v as number, by)])) as T;

/** What was done last, and what has become of it since. */
export type Done = Touch & {
  /** How fast it runs by now, "slower" and all the "more" and "less" since taken together. */
  paced?: number;
};
/**
 * A change taken further, or back: what is to be done to the record as it is
 * now, and what "more" goes on from the next time. Null where there is nothing
 * to be more of, or no more of it to be had.
 */
export function further(last: Done, by: number): { touch: Touch; last: Done } | null {
  const { effects, pads, rate, vinyl, tone, level, drums, semitones, bpm } = last;
  const touch: Touch = {};
  const next: Done = { ...last };
  if (effects) next.effects = touch.effects = each(effects, by);
  if (pads) next.pads = touch.pads = each(pads, by);
  for (const k of ["filter", "low", "mid", "high"] as const)
    if (last[k]) next[k] = touch[k] = on(last[k], by);
  for (const k of ["wow", "swirl", "sway", "pump"] as const)
    if (last[k]) next[k] = touch[k] = off(last[k], by);
  if (tone) {
    next.tone = touch.tone = on(tone, by);
    // so dark that it is under water is a pad of its own, and that has to go on the way back
    if (tone <= -0.55 && touch.tone > -0.55) touch.pads = { ...touch.pads, water: 0 };
  }
  if (rate !== undefined && rate !== 1) {
    const all = last.paced ?? rate;
    const gone = Math.abs(all - 1) < 0.01;
    // "less" goes no further than back to its own speed; the opposite as far the other way as it first went
    const less = rate < 1 ? Math.min(rate ** by, 1 / all) : Math.max(rate ** by, 1 / all);
    if (by <= -1) next.rate = 1 / rate;
    if (by > 0 || by <= -1 || !gone)
      touch.rate = by <= -1 ? 1 / (all * rate) : by > 0 ? rate ** (0.7 * by) : less;
    next.paced = all * (touch.rate ?? 1);
    if (vinyl !== undefined) touch.vinyl = vinyl;
  }
  // how loud and how high are said from where they are
  const from = (v: number) => (by <= -1 ? -2 * v : v * by);
  const turned = (v: number) => (by <= -1 ? -v : v);
  if (level) [touch.level, next.level] = [from(level), turned(level)];
  if (semitones) {
    const step = from(semitones);
    touch.semitones = Math.sign(step) * Math.max(1, Math.round(Math.abs(step)));
    next.semitones = turned(semitones);
  }
  if (bpm) next.bpm = touch.bpm = Math.round(bpm * (1 + 0.06 * Math.max(-1, by)));
  // drums that were asked for: more of them are louder ones, and their opposite is none
  const beat = !drums && !!last.beat && !Object.keys(touch).length;
  if (beat && by <= -1) next.beat = touch.beat = false;
  else if (drums || beat) [touch.drums, next.drums] = [from(drums ?? 0.3), turned(drums ?? 0.3)];
  if (last.beat === false && by <= -1) next.beat = touch.beat = true;
  const same = (a: unknown, b: unknown): boolean =>
    typeof a === "object" && a && b
      ? Object.entries(a).every(([k, v]) => same(v, (b as Record<string, unknown>)[k]))
      : a === b;
  const moves = level || semitones || drums || beat || touch.rate !== undefined;
  const nothing = !Object.keys(touch).some((k) => k !== "vinyl");
  return !by || nothing || (!moves && same(touch, last)) ? null : { touch, last: next };
}

const LITTLE: Row = ["a little", "ein bisschen", "un peu", "un poco", "um pouco"];
const MUCH: Row = ["much", "viel", "beaucoup", "mucho", "muito"];
/**
 * For music that is written in notes, where a sentence is read once more from
 * how it is now: what to say to it for "more", "too much" or "the opposite" of
 * `words`. `back`: what they did has to be taken back first. Null where it stays
 * as it is; no words where taking it back is all there is to do.
 */
export function sayOnward(
  words: string,
  by: number,
  o: { lang?: string; ear?: Ear | null } = {},
): { words: string; lang: Lang; back: boolean } | null {
  const lang = langFrom(o.lang ?? "en");
  const at = LANGS.indexOf(lang);
  if (!by) return null;
  if (by <= -1) {
    const [best] = o.ear?.(words) ?? [];
    const means = calledIn(words, lang) ?? (best && best.sure > 0.5 ? best.means : "");
    const other = lessOf(means);
    return { words: other ? howMuch(other, "", "en") : "", lang: "en", back: true };
  }
  const much = by < 1 ? `${LITTLE[at]} ` : by > 1.5 ? `${MUCH[at]} ` : "";
  return { words: much + words, lang, back: by < 0 };
}

/** What can be done once more, just as it was. */
const ONCE_MORE = new Set<DeckMove["do"]>(
  "scratch, ahead, behind, shorter, longer, groove, build, drop, swap".split(", ") as never[],
);
const TURNED: Partial<Record<DeckMove["do"], DeckMove>> = {
  ahead: { do: "behind" },
  behind: { do: "ahead" },
  backwards: { do: "forwards" },
  forwards: { do: "backwards" },
  mute: { do: "unmute" },
  unmute: { do: "mute" },
  shorter: { do: "longer" },
  longer: { do: "shorter" },
  loop: { do: "unloop" },
  pilot: { do: "hands" },
  hands: { do: "pilot" },
  record: { do: "unrecord" },
};
/** So far a record jumps where nobody says how far. */
const JUMP: Length = { n: 10, of: "seconds" };

/** A move of the hand once more, further, or the other way; null where there is no such thing. */
export function moveOnward(move: DeckMove, by: Onward): DeckMove | null {
  if (by === "again") return ONCE_MORE.has(move.do) ? move : null;
  if (by === "shorter" || by === "longer")
    return /^(?:loop|shorter|longer)$/.test(move.do) ? { do: by } : null;
  if (typeof by !== "number" || !by) return null;
  if (move.do === "ahead" || move.do === "behind") {
    const to = by > 0 ? move.do : (TURNED[move.do] as DeckMove).do;
    if (Math.abs(by) === 1) return { ...move, do: to } as DeckMove;
    const { n, of } = move.by ?? JUMP;
    // twice as far back is where it would be, had it gone the other way
    return { do: to, by: { n: Math.max(1, Math.round(n * Math.abs(by))), of } } as DeckMove;
  }
  if (by <= -1) return TURNED[move.do] ?? null;
  if (move.do === "shorter" || move.do === "longer")
    return by > 0 ? move : (TURNED[move.do] as DeckMove);
  if (move.do === "loop") return { do: by > 0 ? "longer" : "shorter" };
  return by > 0 && ONCE_MORE.has(move.do) ? move : null;
}
