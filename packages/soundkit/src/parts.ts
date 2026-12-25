/** What people call the parts of a piece, the drums, and who plays them, in five languages. */
import type { Drum } from "./beat.js";
import type { Role } from "./project.js";
import type { Lent } from "./remix.js";

/** A list of words as it is written down here. */
export const list = (s: string) => s.split(", ");

/** The parts, by what people call them. An instrument is in the recording, unless a part plays it. */
export const PARTS: readonly (readonly [Role, readonly string[]])[] = [
  [
    "drums",
    list(
      "drums, drum, beat, beats, percussion, rhythm, drum machine, schlagzeug, trommel, trommeln, batterie, rythme, tambour, tambours, bateria, ritmo, tambor, tambores, caja de ritmos",
    ),
  ],
  ["bass", list("bass, bassline, low end, basse, bajo, baixo")],
  [
    "chords",
    list("chords, chord, pads, pad, harmony, synths, synth, akkorde, accords, nappes, acordes"),
  ],
  [
    "lead",
    list(
      "melody, lead, tune, melodic, melodie, melodia, melodisch, melodischer, melodieux, melodico",
    ),
  ],
  [
    "original",
    list(
      "original, recording, sample, samples, piece, source, passage, piano, cello, violin, viola, voice, voices, singer, singing, choir, guitar, harp, organ, orchestra, " +
        "aufnahme, stelle, klavier, geige, violine, bratsche, stimme, stimmen, gesang, chor, gitarre, harfe, orgel, orchester, " +
        "enregistrement, extrait, violon, violoncelle, alto, voix, chant, choeur, guitare, harpe, orgue, orchestre, " +
        "grabacion, pasaje, violonchelo, chelo, voz, voces, canto, coro, guitarra, arpa, organo, orquesta, " +
        "gravacao, trecho, violino, violoncelo, vozes, violao, harpa, orgao, orquestra",
    ),
  ],
  [
    "noise",
    list(
      "noise, crackle, hiss, rain, vinyl, knistern, rauschen, craquement, bruit, ruido, chiado, estalos",
    ),
  ],
  ["cloud", list("cloud, drone, texture, wash, held sound, wolke, nuage, nube, nuvem")],
];
/** The drums one by one: "no hi-hats", "add claps". A hat is closed or open. */
export const KIT: readonly (readonly [readonly Drum[], readonly string[]])[] = [
  [
    ["kick"],
    list("kick, kicks, kick drum, kick drums, bass drum, bassdrum, grosse caisse, bombo, bumbo"),
  ],
  [["snare"], list("snare, snares, snare drum, caisse claire, caja, caixa")],
  [
    ["clap"],
    list(
      "clap, claps, clapping, handclap, handclaps, hand claps, klatschen, klatscher, claquement, claquements, palmas, palmada, palmadas",
    ),
  ],
  [
    ["hat", "open"],
    list(
      "hat, hats, hihat, hihats, hi hat, hi hats, hi-hat, hi-hats, charleston, charley, charles, chimbal, chimbales",
    ),
  ],
  [["tom"], list("tom, toms")],
  [["rim"], list("rim, rims, rimshot, rimshots, rim shot, rim shots")],
  [
    ["ride"],
    list("ride, rides, cymbal, cymbals, becken, cymbale, cymbales, platillo, platillos, prato"),
  ],
];
/** "Add bells", "strings": a part by who plays it, and the manner that has it so. */
export const PLAYED: readonly (readonly [Lent, string, readonly string[]])[] = [
  [
    "chords",
    "evening strings",
    list(
      "strings, violins, streicher, streichern, geigen, cordes, violons, cuerdas, violines, cordas, violinos",
    ),
  ],
  ["chords", "deep house", list("electric piano, rhodes, keys, keyboard, teclado")],
  ["chords", "dub techno", list("stab, stabs")],
  [
    "chords",
    "still choir",
    list("choir, choirs, voices, chor, stimmen, choeur, voix, coro, voces, coral, vozes"),
  ],
  ["chords", "church organ", list("organ, pipe organ, orgel, orgue, organo, orgao")],
  ["chords", "running lines", list("harpsichord, cembalo, clavecin, clavicembalo, clave, cravo")],
  ["chords", "water and light", list("harp, harps, harfe, harpe, arpa, harpa")],
  [
    "chords",
    "evening guitar",
    list("guitar, guitars, gitarre, gitarren, guitare, guitares, guitarra, guitarras, violao"),
  ],
  [
    "lead",
    "liquid drum and bass",
    list("bell, bells, chimes, glocken, glockenspiel, cloches, campanas, sinos"),
  ],
  ["lead", "melodic electronica", list("pluck, plucks, arp, arpeggio, arpeggios")],
  [
    "lead",
    "trip hop",
    list("flute, reed, clarinet, oboe, flote, klarinette, clarinette, hautbois, flauta, clarinete"),
  ],
  ["lead", "ambient drift", list("glass, glas, verre, cristal, vidro")],
  [
    "lead",
    "music box",
    list("music box, celesta, spieluhr, boite a musique, caja de musica, caixa de musica"),
  ],
  ["lead", "storm of strings", list("violin, fiddle, geige, violine, violon, violino")],
  [
    "lead",
    "tango",
    list("accordion, bandoneon, akkordeon, accordeon, acordeon, acordeao, concertina"),
  ],
  ["bass", "trip hop", list("sub, sub bass")],
  ["bass", "liquid drum and bass", list("growl, growling, growling bass, reese")],
  ["bass", "dubstep", list("wobble bass, wobbly bass, wobbling bass, wobble")],
  ["bass", "synthwave", list("synth bass, saw bass")],
  [
    "bass",
    "evening strings",
    list("cello, cellos, violoncello, violoncelle, violonchelo, violoncelo"),
  ],
  [
    "bass",
    "jazz trio",
    list(
      "double bass, upright bass, walking bass, kontrabass, contrebasse, contrabajo, contrabaixo",
    ),
  ],
];
export const NOISES: readonly (readonly ["rain" | "crackle" | "hiss", readonly string[]])[] = [
  ["rain", list("rain, regen, pluie, lluvia, chuva")],
  ["crackle", list("crackle, crackling, knistern, craquement, crepitar, estalos")],
  ["hiss", list("hiss, tape hiss, rauschen, souffle, siseo, chiado")],
];
const WORDS = new Set(
  [PARTS, KIT, PLAYED, NOISES]
    .flatMap((l) => l.flatMap((x) => x[x.length - 1] as readonly string[]))
    .flatMap((w) => w.split(" ")),
);
/** Is nothing said but parts and instruments: "strings", "a double bass"? The words are plain. */
export const onlyParts = (said: string): boolean =>
  /\S/.test(said) &&
  said.split(" ").every((w) => !w || WORDS.has(w) || WORDS.has(w.replace(/(?:en|n|s)$/, "")));
