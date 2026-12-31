/**
 * What people say about sound, in the languages of the apps.
 *
 * Nobody says "a low-pass filter at 400 hertz". They say "as if it came from
 * the next room", "au fond de la mer", "wie ein kaputter Roboter". Each row here
 * is one such picture and what it does to the sound. It is a plain table: it
 * answers at once, without a network, costs nothing, and a test holds it. What
 * is in no row, an app with a language model can have read into the same
 * `Touch`.
 *
 * A sentence is read in its own language, not in the page's: `langOf` finds it
 * from the words themselves. English words are understood in every language,
 * since that is how people talk about sound.
 */
import {
  counted,
  GRAMMAR,
  LEXICON,
  readWish,
  type Grammar,
  type Lexicon,
  type Wish,
} from "./ask.js";
import type { Catalogue } from "./catalogue.js";
import { usedValues } from "./filters.js";
import { meansIn, momentWords, NAMED } from "./moments.js";
import { folded } from "./letters.js";
import { DESK_WORDS } from "./desk-words.js";
import { laid, TOUCHES, type Touch, type TouchGrade, type TouchWords } from "./touch.js";

export const LANGS = ["en", "de", "fr", "es", "pt"] as const;
export type Lang = (typeof LANGS)[number];

/** As on a record: slower is lower. A little, properly, and as far as a giant. */
const slow = (semitones: number) => Math.pow(2, -semitones / 12);

/** What it does, and how that is said: English, German, French, Spanish, Portuguese. English words that `TOUCHES` has are not said again. */
const PICTURES: readonly (readonly [Touch, string, string, string, string, string])[] = [
  [
    { tone: -0.7, effects: { space: 0.4 } },
    "under the sea, under the ocean, bottom of the sea, bottom of the ocean, in the sea, in the ocean, in the water, sea, ocean, submarine, aquarium, fish tank, diving, drowning, swimming pool, bathtub",
    "unter wasser, unterwasser, im wasser, am meeresgrund, meeresgrund, im meer, am meer, meer, ozean, u-boot, aquarium, tauchen, taucht, ertrinkt, schwimmbad, badewanne",
    "sous l'eau, dans l'eau, sous la mer, fond de la mer, fond de l'océan, dans la mer, mer, océan, sous-marin, aquarium, piscine, baignoire",
    "bajo el agua, debajo del agua, en el agua, bajo el mar, fondo del mar, en el mar, mar, océano, submarino, submarina, acuario, piscina, bañera",
    "debaixo d'água, debaixo de água, debaixo da água, embaixo d'água, embaixo da água, na água, fundo do mar, no mar, mar, oceano, submarino, submarina, aquário, piscina, banheira",
  ],
  [
    { tone: -0.6 },
    "next door, next room, the room next door, through a wall, through the wall, through the walls, behind a wall, behind the wall, behind a door, behind the door, behind closed doors, from outside, outside the club, neighbour, neighbours, neighbor, neighbors, under a blanket, under a pillow, in a box",
    "gedämpft, dumpf, dumpfer, nebenan, nebenzimmer, nachbarzimmer, nebenraum, zimmer nebenan, durch die wand, durch eine wand, hinter der wand, hinter der tür, hinter einer tür, von draussen, vor dem club, nachbar, nachbarn, unter einer decke",
    "étouffé, étouffée, sourd, d'à côté, pièce à côté, chambre à côté, pièce d'à côté, pièce voisine, derrière la porte, derrière une porte, derrière le mur, derrière un mur, à travers le mur, à travers un mur, de dehors, voisin, voisins, sous une couverture",
    "amortiguado, amortiguada, apagado, apagada, de al lado, habitación al lado, cuarto al lado, habitación de al lado, cuarto de al lado, detrás de la puerta, detrás de una puerta, detrás de la pared, través de la pared, desde fuera, vecino, vecinos, bajo una manta, través de una pared, detrás de una pared",
    "abafado, abafada, do lado, quarto ao lado, sala ao lado, atrás da porta, atrás de uma porta, atrás da parede, através da parede, de fora, vizinho, vizinhos, debaixo do cobertor, através de uma parede, atrás de uma parede, abafa, abafar",
  ],
  [
    { tone: -0.35 },
    "gloomier, less bright, dimmer, shadowy, muddier, murkier, make it muddy, make it murky",
    "dunkler, düsterer, finsterer, weniger hell, matschiger, trüber, mach es matschig, mach das matschig, mach es trüb",
    "plus sombre, plus foncé, plus foncée, plus boueux, plus trouble, rends ça boueux, rends-le boueux",
    "más oscuro, más oscura, más sombrío, más sombría, más turbio, más turbia, hazlo turbio, hazlo más turbio",
    "mais escuro, mais escura, mais sombrio, mais sombria, mais turvo, mais turva, deixa turvo, deixa mais turvo",
  ],
  [
    { tone: -0.2 },
    "warm, cosier, cozier, rounder, less sharp, less harsh",
    "warm, wärmer, gemütlicher, runder, weniger scharf, weicher",
    "plus chaud, plus chaude, plus chaleureux, plus chaleureuse, plus rond, plus ronde",
    "más cálido, más cálida, más redondo, más redonda",
    "mais quente, mais redondo, mais redonda, mais macio",
  ],
  [
    { tone: 0.25 },
    "bright, clear, clearer, sunnier, sunny, sunshine, shiny, shinier, sparkling, crisp, crisper, lighter, fresher",
    "hell, heller, klar, klarer, sonnig, sonniger, sonnenschein, glänzend, funkelnd, glitzernd, frischer",
    "plus clair, plus claire, plus brillant, plus brillante, ensoleillé, lumineux, plus lumineux, étincelant, scintillant",
    "más brillante, más claro, más clara, soleado, luminoso, más luminoso, reluciente",
    "mais brilhante, mais claro, mais clara, ensolarado, luminoso, mais luminoso, reluzente",
  ],
  [
    { tone: 0.3, effects: { space: 0.4 } },
    "icy, ice, frozen, crystal, glassy, cold, colder",
    "eisig, eis, gefroren, kristall, kristallklar, gläsern, kalt, kälter",
    "glacé, glacée, glace, gelé, gelée, cristal, cristallin, froid, plus froid",
    "helado, helada, hielo, congelado, cristal, cristalino, frío, más frío",
    "gelado, gelada, gelo, congelado, cristal, cristalino, frio, mais frio",
  ],
  [
    { tone: 0.5, effects: { drive: 0.35 } },
    "old radio, phone, phone call, on the phone, telephone filter, phone filter, radio filter, telephone effect, megaphone, walkie-talkie, transistor, gramophone, old film, old movie, black and white, twenties, 1920s",
    "radio, altes radio, alten radio, telefon, am telefon, telefonfilter, telefoneffekt, radiofilter, megafon, funkgerät, grammophon, grammofon, alter film, alten film, schwarz-weiss",
    "radio, vieille radio, téléphone, au téléphone, filtre téléphone, effet téléphone, filtre radio, effet radio, mégaphone, talkie-walkie, gramophone, vieux film, noir et blanc",
    "radio, radio vieja, vieja radio, radio antigua, teléfono, por teléfono, filtro de teléfono, efecto teléfono, filtro de radio, efecto radio, megáfono, gramófono, película antigua, película vieja, blanco y negro",
    "rádio, rádio antigo, rádio velho, telefone, no telefone, ao telefone, filtro de telefone, efeito telefone, filtro de rádio, efeito rádio, megafone, gramofone, filme antigo, preto e branco",
  ],
  [
    { tone: -0.2, effects: { drive: 0.3 }, wow: 0.35 },
    "tape, old tape, cassette, vinyl, old record, old vinyl, old, older, worn, worn out, faded, vintage, retro",
    "tonband, altes band, kassette, vinyl, alte platte, alten platte, schallplatte, alt, alte, alter, altes, alten, altem, älter, abgenutzt, verblasst, retro",
    "bande, vieille bande, cassette, vinyle, vieux disque, vieux vinyle, vieux, vieille, vieil, ancien, ancienne, usé, usée, délavé, rétro",
    "cinta, cinta vieja, casete, cassette, vinilo, disco viejo, disco antiguo, viejo, vieja, antiguo, antigua, gastado, gastada, desteñido, retro",
    "fita, fita velha, fita antiga, cassete, vinil, disco velho, disco antigo, velho, velha, antigo, antiga, gasto, gasta, desbotado, retrô",
  ],
  [
    { effects: { drive: 0.6 } },
    "dirtier, gritty, grittier, rough, rougher, raw, saturated, overdriven, scratchy",
    "verzerren, verzerr, verzerrt, verzerrter, verzerrung, dreckig, dreckiger, schmutzig, schmutziger, rau, rauer, kratzig",
    "saturer, sature, saturé, saturée, saturation, distorsion, disto, de la disto, distordu, distordue, sale, plus sale, rugueux, rugueuse, râpeux",
    "distorsionar, distorsiona, distorsionado, distorsionada, distorsión, sucio, sucia, más sucio, más sucia, áspero, áspera, rasposo",
    "distorcer, distorce, distorça, distorcido, distorcida, distorção, sujo, suja, mais sujo, mais suja, áspero, áspera",
  ],
  [
    { effects: { drive: 0.85 } },
    "fuzzy, grunge, metal, heavy metal, brutal, aggressive, angry, angrier, furious, harsh, harder, evil, destroy, destroyed, wreck, wrecked, ruin, ruined, explode, exploding, explosion, on fire, burning, industrial, chainsaw, screaming",
    "metal, heavy metal, brutal, aggressiv, aggressiver, wütend, zornig, böse, hart, härter, zerstöre, zerstör, zerstört, explosion, explodiert, brennt, brennend, in flammen, industrial, kreissäge, kettensäge, schreit, schreiend",
    "métal, heavy metal, brutal, brutale, agressif, agressive, colère, en colère, énervé, furieux, furieuse, méchant, plus dur, détruis, détruit, détruire, explose, explosion, en feu, brûle, industriel, tronçonneuse, hurle",
    "metal, heavy metal, brutal, agresivo, agresiva, furioso, furiosa, enfadado, enfadada, enojado, enojada, malvado, más duro, más dura, destruye, destruido, destruida, destruir, explota, explosión, en llamas, ardiendo, industrial, motosierra, grita",
    "metal, heavy metal, brutal, agressivo, agressiva, furioso, furiosa, irritado, irritada, raivoso, raivosa, malvado, mais duro, mais pesado, destrói, destrua, destruído, destruir, explode, explosão, em chamas, pegando fogo, industrial, motosserra, grita",
  ],
  [
    { effects: { echo: 0.6 } },
    "echoing, repeating",
    "echo, echos, verzögerung, delay, hallt nach",
    "écho, échos, delay",
    "eco, ecos, delay",
    "eco, ecos, delay",
  ],
  [
    { effects: { echo: 0.6, space: 0.5 } },
    "mountain, mountains, in the mountains, canyon, valley",
    "berge, bergen, in den bergen, schlucht, tal",
    "montagne, montagnes, en montagne, canyon, vallée",
    "montaña, montañas, en la montaña, cañón, valle",
    "montanha, montanhas, na montanha, cânion, vale",
  ],
  // drums and bass that are felt: louder drums, or some where there are none
  [
    { drums: 0.3, low: 0.4, effects: { drive: 0.2 } },
    "punchy, punchier, make it punchy, make it punchier, make it more punchy, more punch, more oomph, make it bang, make it slap, make it hit, hit harder, hits harder, make it knock",
    "mehr druck, druckvoll, druckvoller, wuchtig, wuchtiger, mehr wumms, mehr bums, mehr punch, knackig, knackiger, mach es knackiger, soll knallen, muss knallen, lass es knallen",
    "plus de punch, donne du punch, du punch, percutant, plus percutant, plus de patate, ça doit taper, que ça tape, que ça cogne",
    "más pegada, con más pegada, dale más pegada, más punch, contundente, más contundente, que pegue, que pegue fuerte, que retumbe",
    "mais pegada, com mais pegada, dá mais pegada, mais punch, mais impacto, impactante, mais pancada, bate mais forte, batendo forte",
  ],
  [
    { effects: { space: 0.6 } },
    "bigger room, big room, large room, roomier, wet, more wet, make it wetter, soaking wet, washy, washed out",
    "raum, hall, nachhall, grosser raum, grossen raum, hallig, halliger, räumlich, räumlicher",
    "espace, réverbération, réverb, réverbe, reverb, grande salle, grande pièce",
    "espacio, reverberación, reverb, sala grande, habitación grande",
    "espaço, reverberação, reverb, sala grande",
  ],
  [
    { effects: { space: 0.8 } },
    "cave, tunnel, stadium, arena, hall, concert hall, monastery, temple, far away, from far away, from afar, distant, distance, in the distance, heaven, heavenly, angels, angelic, infinite",
    "riesig, kathedrale, dom, kirche, höhle, tunnel, stadion, arena, halle, konzertsaal, kloster, tempel, weit weg, von weit weg, von weitem, in der ferne, aus der ferne, fern, himmlisch, im himmel, engel, unendlich",
    "énorme, immense, cathédrale, église, grotte, caverne, tunnel, stade, arène, salle de concert, monastère, temple, loin, au loin, de loin, très loin, lointain, lointaine, paradis, ange, anges, infini",
    "enorme, inmenso, inmensa, catedral, iglesia, cueva, caverna, túnel, estadio, sala de conciertos, monasterio, templo, lejos, a lo lejos, desde lejos, lejano, lejana, celestial, cielo, ángel, ángeles, infinito",
    "enorme, imenso, imensa, catedral, igreja, caverna, gruta, túnel, estádio, sala de concerto, mosteiro, templo, longe, ao longe, de longe, distante, celestial, céu, anjo, anjos, infinito",
  ],
  [
    { effects: { space: 0.7, echo: 0.5 } },
    "outer space, spaceship, space station, universe, galaxy, stars, moon, on the moon, astronaut, weightless, alien, aliens, ufo",
    "weltall, im weltall, weltraum, im weltraum, universum, galaxie, sterne, sternen, mond, auf dem mond, astronaut, schwerelos, raumschiff, ausserirdisch, ausserirdische, ufo",
    "dans l'espace, univers, galaxie, étoiles, lune, sur la lune, astronaute, apesanteur, vaisseau spatial, extraterrestre, extraterrestres, ovni",
    "espacio exterior, en el espacio, universo, galaxia, estrellas, luna, en la luna, astronauta, ingravidez, nave espacial, extraterrestre, extraterrestres, ovni",
    "espaço sideral, no espaço, universo, galáxia, estrelas, lua, na lua, astronauta, sem gravidade, nave espacial, extraterrestre, alienígena, alienígenas, óvni",
  ],
  [
    { effects: { echo: 0.5, space: 0.5 } },
    "dreamier, more dreamy, ghost, ghosts, ghostly, haunted, spooky, creepy, magic, magical, fog, foggy, mist, misty, clouds, cloudy, ethereal, floaty, wider, wide",
    "verträumter, geist, geister, gespenst, gespenstisch, spuk, gruselig, gruseliger, magisch, zauberhaft, nebel, neblig, nebliger, wolken, schwebend, breit, breiter, mach es breit, mach es breiter",
    "plus rêveur, plus rêveuse, fantôme, fantômes, fantomatique, hanté, hantée, magique, brouillard, brume, brumeux, nuage, nuages, flottant, éthéré, large, plus large, élargis, élargis le son",
    "más soñador, más soñadora, fantasma, fantasmas, fantasmal, embrujado, embrujada, mágico, mágica, niebla, neblina, nube, nubes, flotando, etéreo, más ancho, más amplio",
    "mais sonhador, mais sonhadora, fantasma, fantasmas, assombrado, assombrada, mágico, mágica, neblina, névoa, nuvem, nuvens, flutuando, etéreo, amplo, mais amplo, mais largo, deixa mais largo, abre o som",
  ],
  [
    { effects: { echo: 0, space: 0 } },
    "dry, drier, closer, close up, intimate, no effects",
    "trocken, trockener, näher, ganz nah, intim",
    "sec, sèche, plus sec, plus près, intime",
    "seco, seca, más seco, más cerca, íntimo, íntima",
    "seco, seca, mais seco, mais perto, íntimo, íntima",
  ],
  [
    { pads: { chop: 0.4 }, effects: { drive: 0.45 }, tone: 0.15 },
    "robot, robots, robotic, android, machine, machines, computer, digital, 8-bit, 8 bit, bitcrushed, game boy, gameboy, video game, arcade",
    "roboter, robotern, maschine, maschinen, computer, digital, digitaler, videospiel",
    "robot, robots, robotique, machine, machines, ordinateur, numérique, digital, jeu vidéo",
    "robot, robots, robótico, máquina, máquinas, ordenador, computadora, digital, videojuego",
    "robô, robôs, robótico, máquina, máquinas, computador, digital, videogame",
  ],
  [
    { pads: { stutter: 0.6 } },
    "stutters, broken, glitch, glitches, glitchy, faulty, malfunction, malfunctioning, stuck, skipping, short circuit",
    "stottern, stotternd, stotter, stottert, kaputt, kaputter, kaputte, kaputtes, kaputten, defekt, glitch, hängt, springt, kurzschluss",
    "bégayer, bégaie, bégaiement, cassé, cassée, en panne, bug, bugué, glitch, rayé, rayée, court-circuit",
    "tartamudeo, tartamudear, tartamudea, roto, rota, averiado, averiada, glitch, atascado, atascada, rayado, cortocircuito",
    "gaguejar, gaguejando, gagueja, quebrado, quebrada, estragado, com defeito, glitch, travado, travada, riscado, curto-circuito",
  ],
  [
    { pads: { chop: 0.6 } },
    "chopping, gated, train, engine, helicopter, strobe, flicker, flickering",
    "zerhackt, zerhacken, zerhack, abgehackt, zug, eisenbahn, motor, hubschrauber, stroboskop, flackert, flackernd",
    "haché, hachée, hacher, découpé, découpée, saccadé, saccadée, train, moteur, hélicoptère, stroboscope, clignote, clignotant",
    "troceado, trocear, cortado, entrecortado, tren, motor, helicóptero, estroboscopio, parpadea, parpadeante, trocea, corta en pedazos, córtala en pedazos, córtalo en pedazos, en pedazos",
    "picotado, picotar, cortado, entrecortado, trem, comboio, motor, helicóptero, estroboscópio, piscando, picota, corta em pedaços, em pedaços",
  ],
  [
    { rate: slow(3), vinyl: true },
    "slow, more slowly, slow motion, in slow motion, less speed, reduce the speed, lower the speed, lower the tempo, tempo down",
    "langsamer, langsam, verlangsamt, verlangsamen, zeitlupe, in zeitlupe, verlangsame, brems, bremse, brems ab, brems es ab, brems das ab, abbremsen, tempo runter, tempo raus, weniger tempo, reduzier das tempo",
    "plus lent, plus lente, lent, lente, lentement, plus lentement, ralenti, ralentie, ralentir, ralentis, au ralenti, moins de vitesse, baisse la vitesse, réduis la vitesse, baisse le tempo",
    "más lento, más lenta, lento, lenta, ralentizado, ralentizada, más despacio, despacio, cámara lenta, a cámara lenta, ralentiza, ralentizar, frena, menos velocidad, baja la velocidad, reduce la velocidad, baja el ritmo, baja el tempo",
    "mais lento, mais lenta, lento, lenta, desacelerado, desacelerada, mais devagar, devagar, câmera lenta, em câmera lenta, desacelera, desacelere, desacelerar, menos velocidade, baixa a velocidade, abaixa a velocidade, reduz a velocidade, diminui a velocidade, diminui o ritmo",
  ],
  [
    { rate: slow(1.4), vinyl: true, tone: -0.2 },
    "sleepier, sleepy, lazier, lazy, calmer, chill, chilled, chiller, chilled out, mellow, laid back, laid-back, drowsy, lullaby, more relaxed, to sleep, for sleeping",
    "ruhiger, schläfriger, schläfrig, entspannter, gemütlich, träge, schlaflied, zum einschlafen, zum schlafen, gechillt, chillig, chilliger",
    "plus calme, plus tranquille, plus détendu, plus détendue, endormi, endormie, paresseux, paresseuse, berceuse, pour dormir",
    "más tranquilo, más tranquila, más calmado, más relajado, más relajada, perezoso, somnoliento, nana, para dormir",
    "mais calmo, mais calma, mais tranquilo, mais tranquila, mais relaxado, mais relaxada, preguiçoso, sonolento, canção de ninar, para dormir",
  ],
  [
    { rate: slow(2), vinyl: true, tone: -0.35, effects: { space: 0.6 }, wow: 0.4 },
    "scary, scarier, terrifying, frightening, horror, horror film, horror movie, nightmare, evil, sinister, menacing, threatening",
    "unheimlich, unheimlicher, beängstigend, horror, horrorfilm, albtraum, alptraum, böse, düster, düsterer, bedrohlich",
    "effrayant, effrayante, terrifiant, terrifiante, horreur, film d'horreur, cauchemar, sinistre, menaçant, menaçante, inquiétant, inquiétante",
    "aterrador, aterradora, terrorífico, terrorífica, terror, película de terror, pesadilla, siniestro, siniestra, amenazante, inquietante",
    "assustador, assustadora, aterrorizante, terror, filme de terror, pesadelo, sinistro, sinistra, ameaçador, ameaçadora, inquietante",
  ],
  [
    { rate: slow(1.8), vinyl: true, effects: { echo: 0.45 }, wow: 0.6 },
    "drunk, dizzy, wobbly, wobble, seasick, melt, melting, melted, warped, syrupy, underslept",
    "betrunken, besoffen, schwindlig, schwindelig, leiert, leiernd, schmilzt, geschmolzen, wackelig, leiern, eiert, eiern",
    "ivre, soûl, saoul, bourré, étourdi, fondu, fondue, fondre, tordu, tordue",
    "borracho, borracha, mareado, mareada, derretido, derretida, derretir, torcido",
    "bêbado, bêbada, tonto, tonta, derretido, derretida, derreter, torto",
  ],
  [
    { rate: slow(5), vinyl: true, low: 0.3 },
    "giant, monster, demon, demonic, whale, elephant, dinosaur",
    "riese, riesen, monster, dämon, dämonisch, wal, elefant, dinosaurier",
    "géant, géante, monstre, démon, démoniaque, baleine, éléphant, dinosaure",
    "gigante, monstruo, demonio, demoníaco, ballena, elefante, dinosaurio",
    "gigante, monstro, demônio, demoníaco, baleia, elefante, dinossauro",
  ],
  [
    { rate: 1 / slow(3), vinyl: true },
    "fast, quick, quicker, hurry, hyper, nightcore, livelier, more energy, more energetic, more speed, increase the speed, raise the tempo, tempo up",
    "schneller, schnell, beschleunigt, beschleunigen, beeil dich, lebhafter, flotter, mehr energie, energischer, mehr tempo, tempo rauf, tempo hoch, erhöh das tempo",
    "plus rapide, plus vite, vite, rapide, accéléré, accélérée, accélérer, accélère, plus vif, plus vive, plus d'énergie, plus de vitesse, augmente la vitesse, monte le tempo",
    "más rápido, más rápida, rápido, rápida, acelerado, acelerada, acelera, más vivo, más animado, más energía, más velocidad, sube la velocidad, aumenta la velocidad, sube el ritmo, sube el tempo",
    "mais rápido, mais rápida, rápido, rápida, acelerado, acelerada, acelera, mais vivo, mais animado, mais energia, mais velocidade, aumenta a velocidade, sobe o ritmo, aumenta o ritmo",
  ],
  [
    { rate: 1 / slow(5), vinyl: true },
    "chipmunk, chipmunks, cartoon, toy, tiny, mouse",
    "zeichentrick, spielzeug, winzig, maus, micky maus",
    "dessin animé, jouet, minuscule, souris",
    "dibujos animados, juguete, diminuto, ratón, ardilla",
    "desenho animado, brinquedo, minúsculo, rato, esquilo",
  ],
  [
    { semitones: 1 },
    "up a note, a note up, a note higher, pitch up",
    "höher, einen ton höher",
    "plus aigu, plus aiguë, plus haut, plus haute",
    "más agudo, más aguda",
    "mais agudo, mais aguda",
  ],
  [
    { semitones: -1 },
    "down a note, a note down, a note lower, pitch down",
    "tiefer, einen ton tiefer",
    "plus grave, plus bas, plus basse",
    "más grave",
    "mais grave",
  ],
  [
    { semitones: 12 },
    "octave up, an octave up, one octave up, octave higher, an octave higher, one octave higher",
    "oktave höher, eine oktave höher, oktave hoch, eine oktave hoch, oktave rauf, eine oktave rauf",
    "octave plus haut, une octave plus haut, octave au-dessus, une octave au-dessus",
    "octava más arriba, una octava más arriba, octava arriba, una octava arriba, octava más alta, una octava más alta",
    "oitava acima, uma oitava acima, oitava mais alta, uma oitava mais alta",
  ],
  [
    { semitones: -12 },
    "octave down, an octave down, one octave down, octave lower, an octave lower, one octave lower",
    "oktave tiefer, eine oktave tiefer, oktave runter, eine oktave runter",
    "octave plus bas, une octave plus bas, octave en dessous, une octave en dessous",
    "octava más abajo, una octava más abajo, octava abajo, una octava abajo, octava más baja, una octava más baja",
    "oitava abaixo, uma oitava abaixo, oitava mais baixa, uma oitava mais baixa",
  ],
  [
    { level: 0.3 },
    "loud, turn it up, turn up, crank it up, pump it up, pump up the volume",
    "lauter, laut, aufdrehen, dreh auf",
    "plus fort, plus forte, monte le son",
    "más fuerte, más alto, más alta, sube el volumen",
    "mais alto, mais alta, mais forte, aumenta o volume",
  ],
  [
    { level: -0.3 },
    "quiet, turn it down, turn down",
    "leiser, leise, dreh runter",
    "moins fort, moins forte, baisse le son",
    "más bajo, más baja, menos fuerte, baja el volumen",
    "mais baixo, mais baixa, menos forte, abaixa o volume",
  ],
  [
    { level: -0.25, tone: -0.2 },
    "soft, softly, gentler, more gentle, more gently, whisper, whispered, whispering, for the baby",
    "sanfter, zarter, flüstern, flüsternd, geflüstert, fürs baby",
    "plus doux, plus douce, doucement, murmure, murmuré, chuchoté, chuchote",
    "más suave, suavemente, susurro, susurrado, susurra",
    "mais suave, suavemente, sussurro, sussurrado, sussurra",
  ],
  [
    { low: 0.6 },
    "more low end, more low frequencies, raise the low frequencies, boost the low frequencies, deeper, boomy, boomier, thunder, earthquake, rumble, rumbling, turn up the bass, turn the bass up, bass up, boost the bass, bass boost, bass boosted",
    "mehr bass, mehr bässe, wummert, wummernd, donner, erdbeben, dreh den bass auf, bass aufdrehen, mehr tiefen",
    "plus de basse, plus de basses, tonnerre, tremblement de terre, grondement, monte la basse, monte les basses, booste les basses",
    "más graves, más bajos, más profundo, trueno, truenos, terremoto, sube los graves, sube el bajo, sube los bajos",
    "mais graves, mais baixos, mais profundo, trovão, trovões, terremoto, aumenta o grave, aumenta os graves, aumenta o baixo",
  ],
  [
    { low: -0.6 },
    "thinner bass, less low end",
    "weniger bass, weniger bässe",
    "moins de basse, moins de basses",
    "menos bajo, menos bajos, menos graves",
    "menos baixo, menos baixos, menos graves",
  ],
  [
    { bass: false, low: -1 },
    "bass off, bass out, low cut, lowcut, low-cut, bass cut",
    "low cut, lowcut, kein bass, keine bässe, ohne bass, ohne den bass",
    "coupe-bas, sans basse, sans basses, sans la basse, sans les basses, pas de basse, pas de basses, enlève la basse, enlève les basses, retire les basses, coupe la basse, coupe les basses",
    "corte de graves, sin bajo, sin bajos, sin el bajo, sin graves, quita el bajo, quita los bajos, quita los graves",
    "corte de graves, sem baixo, sem o baixo, sem graves, tira o baixo, tira o grave, tira os graves",
  ],
  [
    { bass: true },
    "bassline",
    "bass, basslinie",
    "basse, ligne de basse",
    "bajo, línea de bajo",
    "baixo, linha de baixo",
  ],
  // "all but the drums" is no wish for drums
  [
    { beat: false },
    "only the melody, just the melody, isolate the melody, solo the melody, everything but the drums, everything except the drums, everything but the beat, all but the drums, all except the drums, all but the beat",
    "nur die melodie, alles ausser dem schlagzeug, alles ausser den drums, alles ausser schlagzeug, alles ausser drums, alles ausser dem beat, alles ohne schlagzeug",
    "seulement la mélodie, juste la mélodie, que la mélodie, tout sauf la batterie, tout sauf les percussions, tout sauf le beat",
    "solo la melodía, solamente la melodía, todo menos la batería, todo salvo la batería, todo excepto la batería, todo menos el ritmo",
    "só a melodia, apenas a melodia, tudo menos a bateria, tudo exceto a bateria, tudo menos a batida",
  ],
  [
    { beat: true },
    "drumbeat",
    "beat, beats, schlagzeug, drums, rhythmus, trommel, trommeln",
    "beat, beats, batterie, rythme, percussions, tambour, tambours",
    "beat, beats, batería, ritmo, percusión, tambor, tambores",
    "beat, beats, bateria, ritmo, batida, percussão, tambor, tambores",
  ],
  [
    { drums: 0.3 },
    "more drums, more of the drums, more beat, more of the beat, more rhythm, more percussion, drums up, beat up, turn the drums up, turn up the drums, turn the beat up, turn up the beat, can't hear the drums, can't hear the beat",
    "mehr schlagzeug, mehr drums, mehr beat, mehr rhythmus, mehr trommeln, schlagzeug hoch, drums hoch, beat hoch, dreh das schlagzeug auf, dreh die drums auf, dreh den beat auf, hört den beat nicht, hört den beat kaum, höre den beat nicht, höre den beat kaum, hört das schlagzeug nicht, hört das schlagzeug kaum, höre das schlagzeug nicht, höre das schlagzeug kaum, hört die drums nicht, hört die drums kaum, höre die drums nicht, höre die drums kaum",
    "plus de batterie, plus de beat, plus de rythme, plus de percussions, plus de tambours, monte la batterie, monte le beat, monte les percussions",
    "más batería, más beat, más ritmo, más percusión, más tambores, sube la batería, sube el beat, sube los tambores, sube la percusión, no se oye la batería, no se oye el beat, no se oye el ritmo, batería baja, batería está baja, beat está bajo, batería muy baja, ritmo está bajo",
    "mais bateria, mais beat, mais ritmo, mais batida, mais percussão, mais tambores, sobe a bateria, sobe a batida, sobe o beat, aumenta a bateria, aumenta a batida, aumenta o beat, não ouço a bateria, não ouço a batida, bateria baixa, bateria está baixa, bateria tá baixa, beat está baixo, beat tá baixo, batida está baixa, batida tá baixa, bateria muito baixa",
  ],
  [
    { drums: -0.3 },
    "less drums, fewer drums, less of the drums, less beat, less of the beat, less rhythm, less percussion, drums down, beat down, turn the drums down, turn down the drums, turn the beat down, turn down the beat, softer drums, softer beat",
    "weniger schlagzeug, weniger drums, weniger beat, weniger rhythmus, weniger trommeln, schlagzeug runter, drums runter, beat runter, dreh das schlagzeug runter, dreh die drums runter, dreh den beat runter",
    "moins de batterie, moins de beat, moins de rythme, moins de percussions, moins de tambours, baisse la batterie, baisse le beat, baisse les percussions",
    "menos batería, menos beat, menos ritmo, menos percusión, menos tambores, baja la batería, baja el beat, baja los tambores, baja la percusión",
    "menos bateria, menos beat, menos ritmo, menos batida, menos percussão, menos tambores, abaixa a bateria, abaixa a batida, abaixa o beat, baixa a bateria, baixa a batida, baixa o beat, diminui a bateria",
  ],
  [
    { beat: "house" },
    "party, dance, danceable, dancefloor, dance floor, disco, clubby, in a club, to dance to",
    "party, tanzen, zum tanzen, tanzbar, tanzbarer, tanzfläche, disco, disko, im club",
    "fête, danser, pour danser, dansant, dansante, piste de danse, boîte de nuit, discothèque, disco, en club",
    "fiesta, bailar, para bailar, bailable, pista de baile, discoteca, música disco, ritmo disco, beat disco",
    "festa, dançar, para dançar, dançante, pista de dança, discoteca, música disco, ritmo disco, batida disco, beat disco",
  ],
  [
    { beat: "techno" },
    "rave, warehouse, bunker",
    "rave, bunker, lagerhalle",
    "rave, entrepôt",
    "rave, almacén",
    "rave, galpão",
  ],
  [
    { beat: "heartbeat" },
    "a heartbeat, beating heart",
    "herzschlag, puls, pulsierend",
    "battement de cœur, battements de cœur, cœur qui bat, pouls",
    "latido, latidos, pulso",
    "batimento, batimentos, pulso",
  ],
  // too much of a thing is less of it
  [
    { tone: 0.25 },
    "too dull, too muffled",
    "zu dunkel, zu dumpf, zu düster",
    "trop sombre, trop sourd, trop étouffé",
    "demasiado oscuro, demasiado oscura, demasiado apagado",
    "escuro demais, escura demais, abafado demais",
  ],
  [
    { tone: -0.3 },
    "too sharp, too shrill, too thin",
    "zu hell, zu scharf, zu schrill, zu dünn",
    "trop clair, trop claire, trop brillant, trop brillante, trop strident",
    "demasiado brillante, demasiado claro, demasiado clara, demasiado estridente",
    "brilhante demais, claro demais, clara demais, estridente demais",
  ],
  [
    { rate: slow(3), vinyl: true },
    "too quick, not so fast, not that fast, not so quick",
    "zu schnell, nicht so schnell, nicht ganz so schnell",
    "trop rapide, trop vite, pas si vite, pas aussi vite, moins vite",
    "demasiado rápido, demasiado rápida, no tan rápido, no tan rápida, menos rápido",
    "rápido demais, rápida demais, não tão rápido, não tão rápida, menos rápido",
  ],
  [
    { rate: 1 / slow(3), vinyl: true },
    "not so slow, not that slow",
    "zu langsam, nicht so langsam, nicht ganz so langsam",
    "trop lent, trop lente, trop lentement, pas si lent, pas si lentement, moins lent",
    "demasiado lento, demasiado lenta, demasiado despacio, no tan lento, no tan lenta, no tan despacio",
    "lento demais, lenta demais, devagar demais, não tão lento, não tão lenta, não tão devagar",
  ],
  [
    { level: -0.3 },
    "",
    "zu laut",
    "trop fort, trop forte",
    "demasiado fuerte, demasiado alto, demasiado alta, muy fuerte, muy alto, muy alta",
    "alto demais, alta demais, forte demais, muito alto, muito alta, muito forte",
  ],
  [
    { level: 0.3 },
    "too soft, not loud enough, can't hear, cannot hear, can barely hear, can hardly hear",
    "zu leise, nicht laut genug, hört man nicht, hört man kaum, nicht zu hören, kaum zu hören",
    "trop faible, pas assez fort, pas assez forte, on n'entend pas, on entend pas, on n'entend plus, on n'entend presque pas",
    "demasiado flojo, demasiado suave, no se oye, no se escucha, casi no se oye, apenas se oye, muy bajo, muy baja",
    "fraco demais, suave demais, não ouço, não escuto, mal ouço, não dá para ouvir, não dá pra ouvir, muito baixo, muito baixa",
  ],
  [
    { semitones: -1 },
    "too high",
    "zu hoch",
    "trop aigu, trop aiguë, trop haut",
    "demasiado agudo, demasiado aguda",
    "agudo demais, aguda demais",
  ],
  [
    { semitones: 1 },
    "too low, too deep",
    "zu tief",
    "trop grave, trop bas",
    "demasiado grave",
    "grave demais",
  ],
  [
    { low: -0.6 },
    "too bassy, too boomy",
    "zu viel bass, zu viele bässe, zu basslastig",
    "trop de basse, trop de basses",
    "demasiado bajo, demasiados bajos, demasiados graves",
    "baixo demais, graves demais",
  ],
  [
    { effects: { echo: -0.5 } },
    "too much echo",
    "zu viel echo",
    "trop d'écho",
    "demasiado eco",
    "eco demais",
  ],
  [
    { effects: { space: -0.5 } },
    "too much reverb, too much space",
    "zu viel hall, zu viel raum, zu hallig",
    "trop de réverbe, trop de réverb, trop de réverbération",
    "demasiada reverb, demasiada reverberación",
    "reverb demais, reverberação demais",
  ],
  [
    { effects: { drive: -0.5 } },
    "too dirty, too distorted, too harsh, too rough, too much distortion",
    "zu dreckig, zu schmutzig, zu verzerrt, zu rau, zu viel verzerrung",
    "trop sale, trop saturé, trop saturée, trop de distorsion",
    "demasiado sucio, demasiado distorsionado, demasiada distorsión",
    "sujo demais, distorcido demais, distorção demais",
  ],
  [
    { reset: true },
    "normal, back to normal, as it was, as before, like before, cleaner, clean it, clean it up, clean up the sound, whole record, the whole record, the full record, whole track, the whole track, full track, the full track, whole song, the whole song, full song, the full song, the whole piece, all of it again",
    "original, zurücksetzen, sauber, normal, wieder normal, wie es war, wie vorher, wie zuvor, wie am anfang, ohne effekte, die ganze platte, wieder die ganze platte, das ganze stück, wieder das ganze stück, der ganze track, den ganzen track, das ganze lied, wieder das ganze lied, die ganze aufnahme",
    "original, réinitialiser, réinitialise, propre, nettoie, nettoie-le, nettoie ça, nettoie le son, normal, comme avant, comme c'était, comme au début, sans effets, sans effet, tout le disque, le disque entier, de nouveau tout le disque, tout le morceau, le morceau entier, de nouveau tout le morceau, tout le titre, le titre entier, de nouveau tout",
    "original, restablecer, restablece, limpio, limpia, límpialo, limpia el sonido, normal, como antes, como estaba, como era, sin efectos, todo el disco, el disco entero, todo el tema, el tema entero, toda la pieza, la pieza entera, toda la canción, la canción entera",
    "original, redefinir, redefine, limpo, limpa, limpa isso, limpa o som, normal, como antes, como estava, como era, sem efeitos, o disco inteiro, o disco todo, a faixa inteira, a faixa toda, a música inteira, a música toda, a peça inteira, a peça toda",
  ],
];

/** What a feeling is called, by the catalogue's name for it: German, French, Spanish, Portuguese. English is in `LEXICON`. */
const FEELINGS: readonly (readonly [string, string, string, string, string])[] = [
  [
    "Passionate",
    "leidenschaftlich, leidenschaft, intensiv",
    "passionné, passionnée, passion, intense",
    "apasionado, apasionada, pasión, intenso, intensa",
    "paixão, intenso, intensa",
  ],
  [
    "Psychedelic",
    "psychedelisch, seltsam, abgedreht, hypnotisch, trippig, surreal",
    "psychédélique, étrange, planant, planante, hypnotique, surréaliste",
    "psicodélico, psicodélica, extraño, extraña, raro, rara, hipnótico, hipnótica, surrealista",
    "psicodélico, psicodélica, estranho, estranha, hipnótico, hipnótica, surreal",
  ],
  [
    "Dreamlike",
    "verträumt, traumhaft, träumerisch, traum, schwebend, ätherisch",
    "rêveur, rêveuse, onirique, rêve, rêver, rêverie, flottant, éthéré, éthérée, aérien, aérienne",
    "soñador, soñadora, onírico, onírica, sueño, flotante, etéreo, etérea",
    "sonhador, sonhadora, onírico, onírica, sonho, sonhar, flutuante, etéreo, etérea",
  ],
  [
    "Melancholic",
    "melancholisch, traurig, traurigkeit, sehnsucht, einsam",
    "mélancolique, triste, tristesse, nostalgie, nostalgique",
    "melancólico, melancólica, triste, tristeza, añoranza, nostálgico",
    "melancólico, melancólica, triste, tristeza, saudade, nostálgico",
  ],
  [
    "Tender",
    "zart, zärtlich, sanft, liebevoll",
    "tendre, doux, douce, chaud, chaude",
    "tierno, tierna, suave, dulce, cálido, cálida",
    "terno, terna, suave, delicado, doce, quente, caloroso, calorosa",
  ],
  [
    "Serene",
    "ruhig, ruhe, friedlich, frieden, still, entspannt, entspannen",
    "calme, paisible, paix, tranquille, tranquillité, relaxant, détendre, détendu",
    "calma, paz, tranquilo, tranquila, tranquilidad, relajante, relajar, relajado, sereno",
    "calmo, calma, paz, tranquilo, tranquila, tranquilidade, sossego, relaxante, relaxar, sereno",
  ],
  [
    "Sacred",
    "sakral, geistlich, heilig, gebet, spirituell",
    "sacré, sacrée, spirituel, spirituelle, prière",
    "sagrado, sagrada, espiritual, oración",
    "sagrado, sagrada, espiritual, oração",
  ],
  [
    "Vast",
    "weit, weite, endlos, unendlich, episch",
    "vaste, immense, infini, infinie, épique",
    "vasto, vasta, amplio, amplia, inmenso, inmensa, infinito, infinita, épico, épica",
    "vasto, vasta, amplo, ampla, imenso, imensa, infinito, infinita, épico, épica",
  ],
  [
    "Dark",
    "dunkel, düster, finster, unheimlich",
    "sombre, lugubre, inquiétant, inquiétante",
    "oscuro, oscura, sombrío, sombría, inquietante",
    "escuro, escura, sombrio, sombria, inquietante",
  ],
  [
    "Playful",
    "verspielt, fröhlich, lustig, heiter, freude, glücklich",
    "joueur, joueuse, joyeux, joyeuse, léger, légère, joie, gai, heureux",
    "juguetón, juguetona, alegre, ligero, ligera, alegría, feliz, divertido, divertida",
    "brincalhão, brincalhona, alegre, leve, alegria, feliz, divertido, divertida",
  ],
  [
    "Night",
    "nacht, nachts, nächtlich, abend, abends, mitternacht",
    "nuit, soir, soirée, nocturne, minuit",
    "noche, nocturno, nocturna, medianoche",
    "noite, noturno, noturna, meia-noite",
  ],
  [
    "Morning",
    "morgen, morgens, sonnenaufgang",
    "matin, aube, lever du soleil",
    "mañana, amanecer",
    "manhã, amanhecer",
  ],
  ["Deep", "tief", "profond, profonde", "profundo, profunda", "profundo, profunda"],
];
/** How much should happen, from 0 to 1. */
const ENERGY: readonly (readonly [number, string, string, string, string])[] = [
  [
    0.05,
    "schlafen, einschlafen, schläfrig",
    "dormir, sommeil, endormir, m'endormir, s'endormir",
    "dormir, dormirme",
    "dormir, sono",
  ],
  [
    0.2,
    "ruhig, still, leise, entspannt, langsam",
    "calme, tranquille, lent, lente, silencieux, silencieuse",
    "tranquilo, tranquila, calma, lento, lenta, silencioso, silenciosa",
    "calmo, calma, tranquilo, tranquila, lento, lenta, silencioso, silenciosa",
  ],
  [
    0.55,
    "fröhlich, lustig, heiter, glücklich",
    "joyeux, joyeuse, gai, heureux",
    "alegre, feliz, divertido, divertida",
    "alegre, feliz, divertido, divertida",
  ],
  [
    0.85,
    "lebhaft, energie, energisch, schnell",
    "vif, vive, énergie, énergique, rapide, vite",
    "animado, animada, energía, enérgico, enérgica, rápido, rápida",
    "animado, animada, energia, enérgico, enérgica, rápido, rápida",
  ],
];
/** Instruments and kinds of music, by the catalogue's name. */
const KINDS: readonly (readonly [string, string, string, string, string])[] = [
  ["piano", "klavier, flügel", "piano", "piano", "piano"],
  ["violin", "geige, violine", "violon", "violín", "violino"],
  ["cello", "violoncello", "violoncelle", "violonchelo, chelo", "violoncelo"],
  ["harp", "harfe", "harpe", "arpa", "harpa"],
  ["organ", "orgel", "orgue", "órgano", "órgão"],
  ["choir", "chor", "chœur, chorale", "coro", "coro, coral"],
  ["voice", "stimme, gesang", "voix, chant", "voz, canto", "voz, canto"],
  ["orchestra", "orchester", "orchestre", "orquesta", "orquestra"],
  ["synthesizer", "synthesizer", "synthé, synthétiseur", "sintetizador", "sintetizador"],
  ["Classical", "klassik, klassisch", "classique", "clásica, clásico", "clássica, clássico"],
  [
    "Electronic",
    "elektronisch, elektronik",
    "électronique",
    "electrónica, electrónico",
    "eletrônica, eletrônico",
  ],
];

/** Where music is from, by the catalogue's name for the region. English is in `LEXICON`. */
const PLACES: readonly (readonly [string, string, string, string, string])[] = [
  [
    "East Asia",
    "japan, japanisch, china, chinesisch, korea, koreanisch, asien, asiatisch, ostasien",
    "japon, japonais, japonaise, chine, chinois, chinoise, corée, coréen, coréenne, asie, asiatique",
    "japón, japonés, japonesa, china, chino, corea, coreano, coreana, asia, asiático, asiática",
    "japão, japonês, japonesa, china, chinês, chinesa, coreia, coreano, coreana, ásia, asiático, asiática",
  ],
  [
    "South Asia",
    "indien, indisch",
    "inde, indien, indienne",
    "india, indio",
    "índia, indiano, indiana",
  ],
  [
    "Sub-Saharan Africa",
    "afrika, afrikanisch, westafrika, mali",
    "afrique, africain, africaine, mali",
    "áfrica, africano, africana, malí",
    "áfrica, africano, africana, mali",
  ],
  [
    "Eastern Europe",
    "russland, russisch, ukraine, ukrainisch, osteuropa, osteuropäisch",
    "russie, russe, ukraine, ukrainien, ukrainienne, europe de l'est",
    "rusia, ruso, rusa, ucrania, ucraniano, ucraniana, europa del este",
    "rússia, russo, russa, ucrânia, ucraniano, ucraniana, leste europeu",
  ],
  [
    "Middle East",
    "persien, persisch, iran, iranisch, orient, orientalisch, arabisch, naher osten",
    "perse, persan, persane, iran, iranien, iranienne, orient, oriental, orientale, arabe, moyen-orient",
    "persia, persa, irán, iraní, oriental, árabe, oriente medio",
    "pérsia, persa, iraniano, iraniana, oriental, árabe, oriente médio",
  ],
  [
    "Southeast Asia",
    "indonesien, indonesisch, bali, balinesisch, gamelan",
    "indonésie, indonésien, indonésienne, bali, balinais, balinaise, gamelan",
    "indonesia, indonesio, bali, balinés, balinesa, gamelan",
    "indonésia, indonésio, bali, balinês, balinesa, gamelan",
  ],
];

/**
 * Small words: what turns the next one round or weighs it, what points, asks,
 * adds and wants a suggestion, what wants a second piece beside this one or
 * another in its place, what is "off" only at the end, and what says nothing
 * about sound.
 */
type Small = {
  no: string;
  less: string;
  down: string;
  off?: string;
  yes: string;
  little: string;
  lots: string;
  skip: string;
  asks: string;
  points: string;
  turns: string;
  adds: string;
  offers: string;
  besides: string;
  insteads: string;
};
const SMALL: Record<Lang, Small> = {
  en: {
    no: "no more, get rid of, switch off, turn off, hate, sick of, tired of, can't stand, can't take, can't bear, annoying, annoys, annoy, irritating, unbearable, horrible, awful, drives me crazy, drives me mad, drives me nuts, drive me crazy, drive me mad, drive me nuts, on my nerves, bothers, bother, disturbs, disturb, disturbing, distracting, distracts, has to go, have to go, must go, needs to go, need to go, should go, gotta go, nobody needs, no one needs, who needs, no need for, do without, live without, lose, cut, cut out, enough of, enough with",
    down: "down",
    less: "less, fewer, reduce, too much, too many, not so much, not so many, not that much, not as much, less of, tone down, dial back, cut back on, ease off, go easy on, too strong, too present, too prominent, too dominant, too intense",
    yes: "with, but, add, more, switch on, turn on, stronger, boost, raise, increase, not enough, too weak, too faint, too subtle, bring back",
    little: "a little, a little bit, a bit, a touch, a tad, slightly, somewhat, kind of, sort of",
    lots: "very, a lot, lots, lots of, a lot of, much, far, really, extremely, totally, completely, way, so much, super, fully",
    skip: "as, if, were, was, came, come, coming, comes, played, playing, plays, sounded, sounding, being, someone, somebody, from, inside, down, up, there, here, thing, one, please, could, can, you, he, she, they, whole, everything, all, now, just, so, too, than, for, by, or, should, feel, feels, hear, heard, sung, sing, we, are, am, got, get, go, going, bring, start, i'm, i'd, that's, there's, then, back, only, any, when, while, near, two, record, version, again, once again, what, which, how, well, good, best, else, right, left, maybe, bit, same, try, tries, give, tonight, getting, ready, simply, purely, solely, falling, move, notch, i'll, do, that, this, these, those, yes, much, its, our, your, their, whom, whose, where, why, even, yet, ever, always, both, each, few, such, own, will, shall, may, done, been, made, goes, take, quite, way, until, love, adore, miss, need, needs, missing, thanks",
    asks: "play, find, search, load, something, anything, another, other, next, piece, song, track, tune, music",
    points: "this, that, these, those, the, it, its, my",
    turns: "make, turn, more, get, let, let's",
    adds: "add, put, lay, on top, over it, over this, over that, underneath, along with, together with",
    offers:
      "fit, fits, fitting, goes with, go with, goes well, go well, suggest, suggestion, suggestions, recommend, recommendation, surprise me, whatever, should i, what now, you choose, you decide, choose, pick, idea, ideas, help, help me",
    besides:
      "second, a second, mix it, mix this, mix that, mix with, mixed with, blend, blend it, combine, combine it, alongside, next to, along with, together with, other side, other record",
    insteads: "another, other, next, else, instead, different, replace, swap, rather",
  },
  de: {
    no: "ohne, kein, keine, keinen, keiner, nicht, weg, raus, nicht mehr, nimm, hasse, hass, nervt, nerven, stört, stören, satt, unerträglich, schrecklich, furchtbar, auf die nerven, auf den geist, macht mich wahnsinnig, macht mich verrückt, machen mich wahnsinnig, gefällt mir nicht, gefallen mir nicht, muss gehen, überflüssig, niemand braucht, keiner braucht, wer braucht, hör auf mit, hört auf mit, genug, genug von, genug vom, schmeiß, schmeiss, wirf, entfernen, entferne, weglassen",
    down: "runter, herunter, runterdrehen, herunterdrehen",
    less: "weniger, zu viel, zu viele, nicht so viel, nicht so viele, nicht ganz so viel, reduzier, reduziere, verringer, verringere, zu stark, zu präsent, zu dominant, zu heftig, zu intensiv",
    off: "aus",
    yes: "mit, aber, doch, dazu, mehr, plus, stärker, kräftiger, erhöh, erhöhe, verstärk, verstärke, nicht genug, nicht genügend, zu schwach, zu dezent",
    little: "ein wenig, ein bisschen, bisschen, leicht, etwas, ein klein wenig, ein klein bisschen",
    lots: "sehr, stark, viel, richtig, kräftig, extrem, total, ganz, voll, super, viel viel",
    skip: "mach, mache, macht, machs, mach's, machen, lass, lasse, dreh, drehe, gib, leg, lege, füge, hinzu, hinzufügen, pack, tu, setz, stell, es, er, sie, wir, man, als, ob, wie, so, käme, kommt, kommen, komme, wäre, würde, klänge, klingt, klinge, klingen, klingend, tönt, gespielt, spielt, soll, sollte, könnte, kann, kannst, ist, sind, war, hat, haben, hätte, das, der, die, den, dem, des, ein, eine, einen, einem, einer, eines, aus, im, in, am, an, auf, zu, zum, zur, von, vom, bei, beim, für, durch, unter, über, hinter, und, oder, dann, noch, mal, einmal, bitte, mir, mich, ich, will, möchte, gern, gerne, hier, da, dort, dieses, diese, dieser, diesen, ihn, ihm, ihr, stück, lied, song, musik, klang, sound, ton, wenig, alles, ganze, ganzen, darunter, drunter, darüber, drüber, drauf, drin, jemand, sein, seinem, einfach, fast, wirklich, wieder, du, würdest, nur, jetzt, platte, version, fassung, wenn, gerade, nach, was, welche, welches, gut, besten, vielleicht, rechts, links, dafür, davon, bisschen, würde, noch einmal, eins, gleiche, selbe, versuch, versuche, probier, probiere, bin, bist, habe, hab, mag, brauche, etwas, heute, stimmung, sehr, ganz, mein, meine, meinen, meiner, uns, unser, unsere, nichts, alle, gute, guten, gutes, neu, neue, neues, lang, lange, langer, langes, langen, schauen, ansehen, gucken, sehen, hören, höre, anhören, passt, passend, passende, tag, tage, woche, wochenende, montag, dienstag, mittwoch, donnerstag, freitag, samstag, während, glas, tasse, haus, wohnung, fürs, ans, ins, aufs, übers, ums, mit einem, wo, wer, mehr, gehen, gehe, geht, geh, fertig, bereit, bloß, lediglich, ausschließlich, lieder, songs, stücke, bring, bringt, um, dein, deine, euer, nein, ja, wen, wann, warum, auch, immer, beide, jeder, jede, jedes, solche, eigene, wird, darf, muss, tun, tut, werden, nimm, ziemlich, ding, dinge, selbst, mag, fehlt, fehlen, brauche, brauchen, braucht, füg, müsste, dürfte, schalte, schalt, können, könnten, könnt",
    asks: "spiel, spiele, such, suche, finde, noch eins, noch eine, noch einer, noch einen, irgendwas, irgendetwas, etwas mit, etwas ohne, etwas von, etwas wie, etwas aus, etwas für, etwas zum, was mit, was von, was für, anderes, andere, anderen, nächstes, nächste, musik, lied, song, stück",
    points:
      "dieses, diese, diesen, dieser, das, die, den, der, dem, es, mein, meine, dies, ihn, sie",
    turns: "mach, mache, macht, machs, mach's, lass, mehr, soll",
    adds: "hinzu, hinzufügen, füge, dazu, darunter, drunter, darüber, drüber, obendrauf, leg, lege, füg",
    offers:
      "passt, passen, passend, passende, passendes, passt dazu, vorschlag, vorschläge, schlag, vor, empfiehl, empfehlung, überrasch, überrasche, überrasch mich, egal, wähl, wähle, such du aus, hilfe, hilf mir, idee, ideen, was jetzt, was soll, was nun, soll ich",
    besides:
      "zweites, zweite, zweiten, misch, mische, mischen, mix, mixe, kombiniere, kombinier, verbinde, zusammen mit, daneben, anderen seite, andere seite",
    insteads:
      "stattdessen, statt, noch eins, noch eine, noch einer, noch einen, anderes, andere, anderen, anderer, nächstes, nächste, nächsten, ersetze, ersetz, tausch, tausche, lieber",
  },
  fr: {
    off: "dehors",
    down: "baisse, baisser, baissez, descends",
    less: "moins, moins de, trop, trop de, pas tant de, pas autant de, réduis, réduire, réduisez, diminue, diminuer, trop présent, trop présente, trop marqué, trop marquée, trop intense",
    no: "sans, pas, pas de, pas du tout, plus du tout, non, déteste, marre de, gêne, gênent, agace, agacent, agaçant, agaçante, énervant, énervante, insupportable, insupportables, affreux, affreuse, m'énerve, m'énervent, me saoule, me rend fou, me rend folle, me rendent fou, sur les nerfs, tape sur les nerfs, me plaît pas, me plaisent pas, supporte plus, supporte pas, enlève, enlever, retire, retirer, coupe, aucun, aucune, plus aucun, plus aucune, dérange, dérangent, dérangeant, dégage, dégagez, vire, virer, virez, supprime, supprimer, supprimez, arrête, arrêter, arrêtez, assez de, assez du, passer de, personne n'a besoin, peux plus de, peux plus, en peux plus de",
    yes: "avec, mais, plus, plus de, plus d', remets, remettre, remonte, monte, monter, augmente, augmenter, pousse, renforce, pas assez, pas assez de, trop discret, trop discrète, active, activer, trop faible, trop faibles",
    // not "un peu plus": the "plus" belongs to what follows, "un peu plus sombre"
    little: "un peu, un peu de, légèrement, un petit peu, un brin",
    lots: "très, beaucoup, beaucoup de, beaucoup plus, beaucoup plus de, fortement, vraiment, extrêmement, bien plus, super",
    skip: "ajoute, ajouter, ajoutez, fais, fait, faire, faites, rends, rendre, rendez, mets, mettre, mettez, donne, donnez, laisse, comme, si, que, qui, quand, c'était, c'est, était, étaient, est, ce, ça, cela, ceci, cet, cette, ces, joué, jouée, joue, jouer, venait, vient, venant, sonne, sonner, sonnait, son, musique, morceau, chanson, pièce, piste, titre, le, la, les, l', un, une, des, du, de, d', à, au, aux, et, ou, en, en train de, dans, sur, sous, pour, par, chez, depuis, moi, me, je, tu, il, elle, on, nous, vous, te, plaît, s'il, s'il te plaît, s'il vous plaît, veux, voudrais, peux, pouvez, peu, tout, toute, entière, dessous, dessus, dedans, là, ici, quelqu'un, bien, fond, version, disque, encore, maintenant, juste, quoi, quel, quelle, qu'est-ce, est-ce, irait, à nouveau, encore une fois, peut-être, droite, gauche, quelque, chose, même, essaie, essaye, essayez, essayer, suis, ai, avons, besoin, envie, écouter, entendre, aujourd'hui, humeur, très, bon, bonne, bonnes, nouveau, nouvelle, long, longue, longs, longues, regarder, voir, entre, se, quelques, mes, ses, leur, votre, notre, bord, jour, journée, semaine, week-end, lundi, mardi, mercredi, jeudi, vendredi, samedi, pendant, verre, tasse, maison, arrive, aller, vais, va, vas, allons, allez, aller, sortir, prêt, prête, ce soir, seulement, uniquement, rien, rien que, simplement, musiques, chansons, morceaux, fin, réveille, réveillez, réveiller, reviens, revenir, retourne, retourner, ton, ta, tes, sont, oui, pourquoi, comment, alors, aussi, toujours, tous, chaque, peut, pourrait, doit, dois, ont, avait, être, met, prends, prenez, fois, eu, adore, manquent, devrait, devraient, doivent, pourrais, pouvons, peuvent",
    asks: "joue, jouez, trouve, trouvez, cherche, cherchez, quelque chose, autre, autre chose, suivant, suivante, musique, chanson, morceau",
    points: "ce, cette, cet, ces, le, la, les, mon, ma, ça",
    turns: "rends, rendre, rendez, fais, plus, encore plus",
    adds: "ajoute, ajouter, ajoutez, rajoute, par-dessus, dessus",
    offers:
      "va avec, vont avec, irait avec, irait bien, va bien, convient, suggère, suggestion, suggestions, propose, proposition, surprends-moi, n'importe quoi, choisis, choisissez, aide, aide-moi, idée, idées, et maintenant, mets quoi",
    besides:
      "deuxième, second, seconde, mélange, mélange-le, mélanger, mixe, mixer, combine, combiner, à côté, ensemble avec, l'autre côté",
    insteads:
      "à la place, plutôt, autre, autre chose, suivant, suivante, remplace, remplacer, différent",
  },
  es: {
    off: "fuera, afuera",
    down: "baja, bajar, bájale, baje",
    less: "menos, demasiado, demasiada, demasiados, demasiadas, no tanto, no tanta, reduce, reducir, disminuye, demasiado presente, muy presente, demasiado marcado, demasiado marcada",
    no: "sin, no, odio, harto de, harta de, molesta, molestan, fastidia, fastidian, irrita, irritan, insoportable, insoportables, horrible, me vuelve loco, me vuelve loca, me vuelven loco, de los nervios, no me gusta, no me gustan, no soporto, no aguanto, no aguanto más, quita, quitar, quítale, saca, sacar, ningún, ninguna, elimina, ya no, basta de, basta con, no más",
    yes: "con, pero, más, con más, falta, faltan, le falta, hace falta, muy débil, demasiado débil, muy flojo, demasiado flojo, muy floja",
    little: "un poco, un poco de, un poquito, ligeramente, algo",
    lots: "muy, mucho, mucha, mucho más, mucha más, bastante, extremadamente, totalmente, súper",
    skip: "sobre, acerca, añade, añadir, añádele, agrega, haz, hazlo, hazla, hacer, haga, que, suene, suena, sonar, sonara, sonido, como, si, cuando, el, la, los, las, lo, un, una, unos, unas, de, del, al, a, en, y, o, por, para, desde, dentro, debajo, encima, detrás, través, me, mi, te, tu, se, es, está, estuviera, estuviese, fuera, fuese, viniera, viene, venga, tocado, tocada, tocara, toca, quiero, quisiera, puedes, favor, por favor, esto, este, esta, eso, ese, esa, aquí, ahí, música, canción, pieza, tema, pon, ponle, ponlo, poner, dale, deja, poco, todo, toda, alguien, ser, sea, uno, ahora, versión, fondo, qué, cuál, bien, mejor, otra vez, de nuevo, quizás, derecha, izquierda, mismo, misma, prueba, intenta, probar, cosa, distinto, distinta, diferente, estoy, estamos, soy, tengo, necesito, ganas, escuchar, oír, hoy, muy, bueno, buena, nuevo, nueva, largo, larga, largos, largas, mirar, ver, entre, mis, su, sus, nuestro, nuestra, ánimo, humor, día, semana, fin, lunes, martes, miércoles, jueves, viernes, sábado, mientras, casa, copa, taza, vaso, salir, salgo, salimos, ir, voy, vas, vamos, listo, lista, solo, sólo, solamente, únicamente, junto, junta, juntos, simplemente, músicas, canciones, piezas, vuelve, volver, vuelva, vaya, trae, tráeme, pongo, añado, están, usted, vosotros, nosotros, ellos, ellas, era, eran, tan, quién, dónde, allí, entonces, aún, todavía, vez, también, siempre, todos, ambos, cada, tal, puede, puedo, podría, va, debe, hace, tiene, tenía, estar, toma, realmente, sí, encanta, encantan, gusta, gustan, quieres, debería, deberían, deben, tendría, tendrían, colocar, podemos, podríamos, podrías",
    asks: "toca, reproduce, busca, encuentra, algo, otra, otro, siguiente, música, canción, pieza",
    points: "este, esta, esto, ese, esa, el, la, lo, mi",
    turns: "haz, hazlo, hazla, ponlo, ponla, más, que suene",
    adds: "añade, añadir, añádele, agrega, ponle, encima, por encima",
    offers:
      "queda bien, quedaría bien, quede bien, va bien, vaya bien, iría bien, pega, pegue, encaja, encaje, sugiere, sugerencia, sugerencias, recomienda, sorpréndeme, cualquiera, cualquier cosa, elige, elige tú, ayuda, ayúdame, idea, ideas, qué pongo, qué añado, y ahora",
    besides:
      "segunda, segundo, mezcla, mézclalo, mézclala, mezclar, combina, combínalo, combínala, combinar, junto con, junto a, al lado, otro lado",
    insteads: "en lugar, en vez, otra, otro, siguiente, reemplaza, reemplazar, distinta, distinto",
  },
  pt: {
    off: "fora",
    down: "abaixa, abaixe, abaixar, baixa",
    less: "menos, demais, não tanto, não tanta, reduz, reduza, reduzir, diminui, diminua, presente demais, muito presente, marcado demais, marcada demais",
    no: "sem, não, odeio, incomoda, incomodam, irrita, irritam, irritante, irritantes, insuportável, chato, chata, horrível, me deixa louco, me deixa louca, me deixam louco, me dá nos nervos, não gosto de, não gosto do, não gosto da, não gosto dos, não aguento, não aguento mais, não suporto, tira, tire, tirar, nenhum, nenhuma, remove, remova, chega de, basta de, basta do, basta da, elimina, elimine, eliminar",
    // "no" is "in the" here
    yes: "com, mas, mais, com mais, no, na, nos, nas, falta, faltam, fraco demais, fraca demais, muito fraco, muito fraca",
    little: "um pouco, um pouco de, um pouquinho, levemente, ligeiramente",
    lots: "muito, muita, muito mais, muita mais, bastante, extremamente, totalmente, super",
    skip: "sobre, acerca, adiciona, adicione, adicionar, acrescenta, acrescente, faz, faça, fazer, que, soe, soa, soar, som, como, se, quando, o, a, os, as, um, uma, uns, umas, de, do, da, dos, das, ao, à, e, ou, em, por, pelo, pela, para, pra, num, numa, lo, la, desde, dentro, debaixo, embaixo, em cima, atrás, através, me, meu, minha, te, é, está, estivesse, fosse, viesse, vindo, vem, tocado, tocada, tocasse, toca, quero, queria, pode, favor, por favor, isto, isso, este, esta, esse, essa, aqui, aí, música, canção, peça, faixa, põe, ponha, pôr, coloca, coloque, deixa, deixe, dá, pouco, tudo, toda, todo, alguém, ser, seja, fundo, quarto, agora, versão, qual, bem, melhor, outra vez, de novo, novamente, talvez, direita, esquerda, algo, mesmo, mesma, tenta, tente, experimenta, experimente, coisa, estou, estamos, sou, tenho, preciso, vontade, escutar, ouvir, hoje, muito, muita, bom, boa, novo, nova, longo, longa, longos, longas, olhar, ver, entre, minhas, meus, seu, sua, nosso, nossa, humor, clima, dia, semana, fim, segunda, terça, quarta, quinta, sexta, sábado, enquanto, casa, taça, xícara, copo, sair, ir, vou, vai, vamos, indo, pronto, pronta, só, somente, apenas, unicamente, junto, junta, juntos, simplesmente, acorda, acorde, acordar, músicas, canções, peças, segunda-feira, terça-feira, quarta-feira, quinta-feira, sexta-feira, volta, volte, voltar, traz, traga, trazer, eu, ponho, estão, tá, tão, tava, você, ele, ela, eles, elas, nós, são, era, eram, sim, quem, onde, então, ainda, também, sempre, todos, ambos, cada, tal, posso, poderia, deve, tem, tinha, estar, toma, realmente, vez, amo, gosto, saudade, colocar, deveria, deveriam, devia, deviam, devem, botar, bota, podemos, poderíamos",
    asks: "toque, toca algo, toca uma, busque, busca, encontre, procura, procure, algo, outra, outro, próxima, música, canção, peça",
    points: "este, esta, isso, isto, esse, essa, o, a, meu, minha",
    turns: "faz, faça, deixa, deixe, torna, torne, mais",
    adds: "adiciona, adicione, adicionar, acrescenta, acrescente, por cima, em cima",
    offers:
      "combina, combine, combinaria, combinam, encaixa, encaixe, sugere, sugira, sugestão, sugestões, recomenda, recomende, surpreenda-me, me surpreenda, qualquer, qualquer coisa, escolha, escolhe, ajuda, me ajuda, ideia, ideias, que ponho, que coloco, e agora",
    besides:
      "segunda, segundo, mistura, misture, misturar, combinar com, combina com, combine com, junto com, ao lado, outro lado",
    insteads: "em vez, no lugar, outra, outro, próxima, próximo, substitui, substitua, diferente",
  },
};

/** The small words of the others for `readWish`, without accents; the English ones are understood beside them. */
const GRAMMARS: Record<Exclude<Lang, "en">, Grammar> = {
  de: {
    no: "ohne|keine?[mnrs]?|nicht|nie|weniger",
    none: "ohne|keine?[mnrs]?|nicht",
    sung: "gesang|singen|stimmen?|sanger(?:in|innen)?|worte|texte?",
    but: "aber|sondern|doch",
    or: "oder|noch",
    hours: "stunden?|std",
    minutes: "minuten?",
    times: [
      ["(?:eine[rn]? )?viertelstunde", 15],
      ["(?:eine[rn]? )?halben? stunde", 30],
      ["(?:eine[rn]? )?dreiviertelstunde", 45],
      ["(?:eineinhalb|anderthalb) stunden", 90],
    ],
    numbers: counted(
      "ein 1, eine 1, einer 1, einen 1, zwei 2, drei 3, vier 4, funf 5, sechs 6, sieben 7, acht 8, neun 9, zehn 10, " +
        "funfzehn 15, zwanzig 20, dreissig 30, vierzig 40, funfundvierzig 45, " +
        "sechzig 60",
    ),
    rise:
      "immer (?:schneller|lauter|starker|wilder|lebhafter|heller|intensiver|mehr)|" +
      "auf(?:zu)?wachen|wach werden|(?:auf)?weck(?:e|en|t)?(?: (?:mich|uns))?(?: auf)?|(?:sich )?steiger(?:n|nd|t)|(?:sich )?aufbau(?:en|end|t)",
    fall:
      "immer (?:langsamer|ruhiger|leiser|sanfter|stiller|weniger)|(?:zum )?ein(?:zu)?schlafen|" +
      "(?:he)?r?unter(?:zu)?kommen|(?:zum )?ausklingen(?: lassen)?",
    wave: "auf und ab|wellen|reise",
    sleep: "schlaf",
    wake: "wach|weck",
    akin: "(?:so )?(?:ahnlich )?wie|a la|im stil(?:e)? (?:von|des|der)|erinnert an|richtung",
    length: {
      piece:
        "stucke?n?|lied(?:er|ern)?|songs?|titel|tracks?|musik|konzerte?|walzer|aufnahmen?|melodien?|nummern?|nocturnes?|praludi(?:um|en)|sonaten?|tanze?",
      some: "et?was|irgendwas|was",
      short: "kurz(?:er|est)?(?:e[mnrs]?)?",
      long: "lang(?:er)?(?:e[mnrs]?)?|langst(?:e[mnrs]?)",
      very: "sehr|ganz|recht|ziemlich|richtig|schon|ein bisschen|etwas|viel|noch",
      not: "(?:nicht|kein|keine|nichts) (?:so |zu |allzu |ganz so |sehr |all zu )?",
      under:
        "unter|weniger als|kurzer als|(?:nicht|nichts) (?:langer|mehr) als|hochstens|maximal|bis zu",
      over: "uber|mehr als|langer als|(?:nicht|nichts) (?:kurzer|weniger) als|mindestens|wenigstens",
      other:
        "und|fur|mit|zu|zum|von|auf|in|bei|fahrt|autofahrt|nacht|nachte|tage?|weg|reise|spaziergang|woche|flug|zugfahrt|abende?|winter|sommer|" +
        "strecke|arbeit|zeit|loops?|note|noten",
    },
  },
  fr: {
    no: "sans|pas|ni|aucune?|jamais|non|moins",
    none: "sans|pas|aucune?",
    sung: "chants?|chanter|chanteu(?:r|se)s?|voix|paroles",
    but: "mais",
    or: "ou",
    hours: "heures?",
    minutes: "minutes?",
    times: [
      ["trois quarts d'heure", 45],
      ["(?:un )?quart d'heure", 15],
      ["(?:une )?demi[- ]heure", 30],
      ["(?:une )?heure et demie", 90],
    ],
    numbers: counted(
      "un 1, une 1, deux 2, trois 3, quatre 4, cinq 5, six 6, sept 7, huit 8, neuf 9, dix 10, quinze 15, vingt 20, " +
        "trente 30, quarante 40, quarante-cinq 45, soixante 60",
    ),
    rise:
      "de plus en plus (?:vite|rapides?|forte?s?|intenses?|vi(?:f|ve)|energiques?|sauvages?)|" +
      "(?:me |se |m'|te )?reveil(?:l(?:er|ez|e|ant))?(?:-(?:moi|nous))?|qui montent?|monter en puissance",
    fall:
      "de plus en plus (?:calmes?|lente?s?|lentement|dou(?:x|ce|cement)|tranquilles?)|" +
      "(?:[mst]')?endormir|(?:me |se )?calmer|ralentir|qui s'eteint",
    wave: "vagues|voyage|des hauts et des bas",
    sleep: "dormir",
    wake: "reveil",
    akin: "comme|a la|dans le style d[eu]|fa[cç]on|a la maniere d[eu]|proche d[eu]|qui ressemble a",
    length: {
      piece:
        "morceaux?|chansons?|pieces?|titres?|musiques?|enregistrements?|pistes?|melodies?|valses?|nocturnes?|preludes?|sonates?|danses?|berceuses?",
      some: "quelque chose de|quelque chose|un truc|des trucs",
      short: "courte?s?|breve?s?|brefs?",
      long: "longs?|longues?",
      very: "tres|plus|assez|bien|vraiment|plutot|un peu|encore|beaucoup",
      not: "(?:pas|rien de) (?:trop |si |tres |aussi )?",
      under:
        "moins de|en dessous de|sous les|(?:pas|rien) (?:de )?plus (?:longs? |longues? )?(?:de|que)|au plus|maximum|jusqu'a",
      over: "plus de|au-dessus de|plus (?:longs?|longues?) que|au moins|minimum",
    },
  },
  es: {
    no: "sin|no|ningun|ninguna|nunca|ni|tampoco|menos",
    none: "sin|ningun|ninguna|no",
    sung: "cantos?|cantantes?|cantar|voz|voces|letras?|vocales|palabras?",
    but: "pero|sino",
    or: "o|u",
    hours: "horas?",
    minutes: "minutos?",
    times: [
      ["tres cuartos de hora", 45],
      ["(?:un )?cuarto de hora", 15],
      ["media hora", 30],
      ["(?:una )?hora y media", 90],
    ],
    numbers: counted(
      "un 1, una 1, dos 2, tres 3, cuatro 4, cinco 5, seis 6, siete 7, ocho 8, nueve 9, diez 10, quince 15, veinte 20, " +
        "treinta 30, cuarenta 40, cuarenta y cinco 45, sesenta 60",
    ),
    rise:
      "cada vez mas (?:rapid[oa]s?|fuertes?|intens[oa]s?|animad[oa]s?|salvajes?)|" +
      "desp(?:ert|iert)(?:ar|ando|a|e)(?:me|se|nos)?|me despierto|que (?:sube|suba)n?|ir subiendo",
    fall:
      "cada vez mas (?:lent[oa]s?|suaves?|tranquil[oa]s?|calmad[oa]s?|despacio)|dormir(?:me|se|nos)|" +
      "quedar(?:me|se) dormid[oa]|conciliar el sueno|calmar(?:me|se)|bajar el ritmo",
    wave: "altibajos|olas|viaje",
    sleep: "dormi|sueno",
    wake: "desp(?:ert|iert)",
    akin: "como|a la|al estilo de|parecid[oa]s? a|similar(?:es)? a|que recuerde a",
    length: {
      piece:
        "piezas?|cancion(?:es)?|temas?|musicas?|pistas?|grabacion(?:es)?|melodias?|vals(?:es)?|nocturnos?|preludios?|sonatas?|danzas?|nanas?",
      some: "algo|alguna cosa",
      short: "cort[oa]s?|cortit[oa]s?|breves?",
      long: "larg[oa]s?",
      very: "muy|mas|bastante|bien|un poco|algo|mucho",
      not: "(?:no|nada) (?:muy |tan |demasiado )?",
      under:
        "menos de|por debajo de|(?:no|nada) (?:mas|de mas) (?:larg[oa]s? )?(?:de|que)|como mucho|como maximo|maximo|hasta",
      over: "mas de|por encima de|mas larg[oa]s? (?:de|que)|al menos|por lo menos|como minimo|minimo",
    },
  },
  pt: {
    // "no" is "in the" here
    no: "sem|nao|nenhum|nenhuma|nunca|nem|menos",
    none: "sem|nenhum|nenhuma|nao",
    sung: "cantos?|canto(?:r|ra|res)|cantar|voz|vozes|letras?|vocais|palavras?",
    but: "mas|porem",
    or: "ou",
    hours: "horas?",
    minutes: "minutos?",
    times: [
      ["(?:um )?quarto de hora", 15],
      ["meia hora", 30],
      ["(?:uma )?hora e meia", 90],
    ],
    numbers: counted(
      "um 1, uma 1, dois 2, duas 2, tres 3, quatro 4, cinco 5, seis 6, sete 7, oito 8, nove 9, dez 10, quinze 15, " +
        "vinte 20, trinta 30, quarenta 40, quarenta e cinco 45, sessenta 60",
    ),
    rise:
      "cada vez mais (?:rapid[oa]s?|fortes?|intens[oa]s?|animad[oa]s?|selvage(?:m|ns))|" +
      "(?:me )?(?:acord|despert)(?:ar|ando|o|e|a)(?:-me)?|que (?:sob[ea]|suba)m?|ir subindo",
    fall:
      "cada vez mais (?:lent[oa]s?|suaves?|calm[oa]s?|tranquil[oa]s?|devagar)|adormecer|" +
      "pegar no sono|(?:me |se )?acalmar|diminuir o ritmo",
    wave: "altos e baixos|ondas|viagem",
    sleep: "dorm|sono",
    wake: "acord|despert",
    akin: "como|tipo|no estilo d[aeo]|parecid[oa]s? com|semelhantes? a|que lembre",
    length: {
      piece:
        "pecas?|musicas?|cancao|cancoes|faixas?|temas?|gravac(?:ao|oes)|melodias?|valsas?|noturnos?|preludios?|sonatas?|dancas?",
      some: "algo|alguma coisa",
      short: "curt[oa]s?|curtinh[oa]s?|breves?",
      long: "long[oa]s?|comprid[oa]s?|longuinh[oa]s?",
      very: "muito|mais|bem|bastante|um pouco|algo",
      not: "(?:nao|nada) (?:muito |tao |demasiado |tanto )?",
      under:
        "menos de|menos que|abaixo de|(?:nao|nada) mais (?:long[oa]s? )?(?:de|do que|que)|no maximo|maximo|ate",
      over: "mais de|mais que|acima de|mais long[oa]s? (?:de|do que|que)|pelo menos|no minimo|minimo",
    },
  },
};
/** A language's own small words with the English ones behind them. */
function grammarOf(lang: Lang): Grammar {
  if (lang === "en") return GRAMMAR;
  const own = GRAMMARS[lang];
  const both = (k: Exclude<keyof Grammar, "times" | "numbers">) =>
    [own[k], GRAMMAR[k]].filter(Boolean).join("|");
  // an English word that means something else in this language means that
  const no = (k: "no" | "none") => (lang === "pt" ? `${own[k]}|not|without` : both(k));
  return {
    no: no("no"),
    none: no("none"),
    sung: both("sung"),
    but: both("but"),
    or: both("or"),
    hours: both("hours"),
    minutes: both("minutes"),
    times: [...own.times, ...GRAMMAR.times],
    numbers: { ...GRAMMAR.numbers, ...own.numbers },
    rise: both("rise"),
    fall: both("fall"),
    wave: both("wave"),
    sleep: both("sleep"),
    wake: both("wake"),
    akin: both("akin"),
    ...(own.length && { length: own.length }),
  };
}

const list = (s: string) =>
  s
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);

/** Every word for what is done to a sound: as anybody says it, and as a DJ does. */
const SOUNDS = [...PICTURES, ...DESK_WORDS];

export type Said = {
  lang: Lang;
  /** For `readTouch` and `readSay`. */
  touches: TouchWords;
  /** "Sadder", "trauriger": more of a feeling, said in one word. */
  mores: string[];
  asks: string[];
  points: string[];
  turns: string[];
  adds: string[];
  offers: string[];
  besides: string[];
  insteads: string[];
  /** For `readWish`: what a piece should be like. */
  lexicon: Lexicon;
};

/** German: "traurig" is "trauriger", "dunkel" is "dunkler". */
const furtherOf = (w: string) => `${folded(w).replace(/([^aeiou])el$/, "$1l")}er`;

/**
 * Words that say nothing about music in this language, though they look like
 * one that does, here or in English: French "celle" is no cello, "passe" not
 * the past and "côté" no coast, Spanish "sea" is no sea and German "war" no
 * war; what lies on a deck is a "disco" in Spanish and Portuguese.
 */
const NOT_MUSIC: Record<Lang, string> = {
  en: "",
  de: "war, wars, wär, wäre, wider, spring, springt, weiter, rein, läuft",
  fr: "passe, passes, passer, passé, celle, celles, côté, côtés, parce, partie, parties, repasse, traîne, court",
  es: "sea, mando, manda, cuenta, plato, calla, disco, discos",
  pt: "joga, desliga, passada, tranca, disco, discos",
};
const unsaid = new Map<Lang, ReadonlySet<string>>();
const notMusic = (lang: Lang): ReadonlySet<string> => {
  let k = unsaid.get(lang);
  if (!k) unsaid.set(lang, (k = new Set(list(NOT_MUSIC[lang]).map(folded))));
  return k;
};

/** "Música disco" is music all the same. */
const KIND = /(?:m[uú]sica|ritmo|batida|beat|nu) $/i;
/** A sentence without those words: "rasca el disco" asks for no disco. */
export const onlyMusic = (text: string, lang: Lang): string =>
  text.replace(/\p{L}+/gu, (w, at: number) =>
    notMusic(lang).has(folded(w)) && !KIND.test(text.slice(0, at)) ? "" : w,
  );

const tables = new Map<Lang, Said>();
/** Everything that is said about sound in one of the languages, with the English words among it. */
export function saidIn(lang: Lang): Said {
  let t = tables.get(lang);
  if (t) return t;
  const touches: TouchWords = { ...TOUCHES };
  const put = (words: string, to: Touch | TouchGrade) => {
    for (const w of list(words)) touches[w] = to;
  };
  for (const row of SOUNDS) put(row[1], row[0]);
  const small = SMALL[lang];
  const grade = (from: Small) => {
    put(from.offers, "skip");
    // two words that ask only together stay two words
    put(
      list(from.asks)
        .filter((w) => !w.includes(" "))
        .join(","),
      "skip",
    );
    put(from.skip, "skip");
    put(from.no, "no");
    put(from.less, "less");
    put(from.down, "down");
    put(from.off ?? "", "off");
    put(from.yes, "yes");
    put(from.little, "little");
    put(from.lots, "lots");
  };
  if (lang !== "en") {
    // English small words first: those that mean something else in this language mean that
    grade(SMALL.en);
    grade(small);
    const at = LANGS.indexOf(lang) + 1;
    for (const row of SOUNDS) put(row[at] as string, row[0]);
  } else grade(small);
  type Which = "asks" | "points" | "turns" | "adds" | "offers" | "besides" | "insteads";
  const both = (k: Which) => [...new Set([...list(SMALL.en[k]), ...list(small[k])])];
  const lexicon: Lexicon = {
    ...structuredClone(LEXICON),
    // a word that means one thing here and another in English means what it does here
    means: { ...LEXICON.means, ...meansIn(lang) },
    grammar: grammarOf(lang),
  };
  const n = LANGS.indexOf(lang);
  const each = <T>(
    rows: readonly (readonly [T, ...string[]])[],
    by: (w: string, of: T) => void,
  ) => {
    if (n) for (const row of rows) for (const w of list(row[n] as string)) by(folded(w), row[0]);
  };
  // "sadder" is what "sad" is: English doubles, softens and adds, German adds
  const more = (w: string) => {
    if (w.endsWith("e")) return `${w}r`;
    if (w.endsWith("y")) return `${w.slice(0, -1)}ier`;
    return /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w) ? `${w}${w.slice(-1)}er` : `${w}er`;
  };
  const mores: string[] = [];
  const felt = (w: string, f: Lexicon["feel"][string]) => {
    if (lexicon.feel[w]) return;
    lexicon.feel[w] = f;
    mores.push(w);
  };
  /** "Sadder" is "saddest". */
  const best = (w: string) => `${more(w).slice(0, -1)}st`;
  for (const [w, f] of Object.entries(LEXICON.feel))
    if (/^[a-z]{3,9}$/.test(w)) {
      felt(more(w), f);
      lexicon.feel[best(w)] ??= f;
    }
  // a word on "-y" says how something is: "angrier", "stormier"
  for (const [w, m] of Object.entries(LEXICON.means ?? {}))
    if (m.feel && !m.name && /^[a-z]{3,8}y$/.test(w)) felt(more(w), m.feel);
  // "faster" is a pace as "fast" is
  for (const [w, e] of Object.entries(LEXICON.energy))
    for (const x of [more(w), best(w)]) if (!lexicon.feel[x]) lexicon.energy[x] ??= e;
  if (lang === "de") {
    for (const [v, words] of FEELINGS)
      // "dunkel" is "dunkler"
      for (const w of list(words)) felt(furtherOf(w), { [v]: 1 });
    for (const [e, words] of ENERGY)
      for (const w of list(words))
        if (!lexicon.feel[furtherOf(w)]) lexicon.energy[furtherOf(w)] ??= e;
  }
  // a word that English has too keeps what it says there: "suave" and "piano" are the same everywhere
  each(FEELINGS, (w, v) => (lexicon.feel[w] ??= { [v]: 1 }));
  each(ENERGY, (w, v) => {
    lexicon.energy[w] ??= v;
    // what is for sleeping is for the night, as in English
    if (v < 0.1) lexicon.feel[w] ??= { ...LEXICON.feel["sleep"] };
  });
  each(KINDS, (w, v) => (lexicon.must[w] ??= v));
  each(PLACES, (w, v) => (lexicon.must[w] ??= v));
  if (n)
    for (const k of [
      "skip",
      "yes",
      "asks",
      "points",
      "turns",
      "adds",
      "offers",
      "besides",
      "insteads",
      "little",
      "lots",
    ] as const)
      lexicon.skip.push(
        ...list(small[k])
          .filter((w) => !w.includes(" "))
          .map(folded),
      );
  for (const w of notMusic(lang)) {
    delete lexicon.feel[w];
    delete lexicon.energy[w];
    delete lexicon.must[w];
    delete lexicon.means?.[w];
    lexicon.skip.push(w);
    if (w.startsWith("disco")) put(w, "skip");
  }
  for (const k of ["offers", "besides", "insteads"] as const)
    lexicon.skip.push(...list(SMALL.en[k]).filter((w) => !w.includes(" ")));
  t = {
    lang,
    touches,
    mores,
    asks: both("asks"),
    points: both("points"),
    turns: both("turns"),
    adds: both("adds"),
    offers: both("offers"),
    besides: both("besides"),
    insteads: both("insteads"),
    lexicon,
  };
  tables.set(lang, t);
  return t;
}

/**
 * The same words for `readWish`, with the names of a catalogue as a page calls
 * them: `word("harpsichord")` is "Cembalo" on a German one. A feeling is added
 * only where nobody knew the word: rain is more than the mood that is called so.
 */
export function lexiconFor(cat: Catalogue, lang: Lang, word: (name: string) => string): Lexicon {
  const lex = structuredClone(saidIn(lang).lexicon);
  const used = usedValues(cat);
  for (const v of [...used.vibes, ...used.moods]) {
    const w = folded(word(v));
    if (!lex.means?.[w]) lex.feel[w] ??= { [v]: 1 };
  }
  for (const v of [...used.genres, ...used.instruments, ...used.regions, ...used.eras])
    lex.must[folded(word(v))] ??= v;
  return lex;
}

/** A kind of music that is called the same everywhere: it says nothing about the language, and no word of it has an ending. */
const DRUM_AND_BASS = "\\bdrum (?:and|'?n'?|&) bass\\b";
/** How long: only to tell by them which language a sentence is in; `Grammar` reads them. */
const TIMES: Record<Lang, string> = {
  en: "minute, minutes, hour, hours, half",
  de: "minute, minuten, stunde, stunden, halbe",
  fr: "minute, minutes, heure, heures, demi-heure, demie",
  es: "minuto, minutos, hora, horas, media",
  pt: "minuto, minutos, hora, horas, meia",
};
const known = new Map<Lang, Set<string>>();
/** The words that belong to a language here, those inside a phrase too: "zimmer nebenan" is German also when only "zimmer" is there. */
export function wordsOf(lang: Lang): Set<string> {
  let k = known.get(lang);
  if (k) return k;
  k = new Set<string>();
  const at = LANGS.indexOf(lang) + 1;
  const all = [
    ...SOUNDS.map((r) => r[at] as string),
    ...(at > 1
      ? [...FEELINGS, ...ENERGY, ...KINDS, ...PLACES].map((r) => r[at - 1] as string)
      : []),
    ...(at === 1
      ? [
          ...Object.keys({ ...LEXICON.feel, ...LEXICON.energy }),
          ...KINDS.map((r) => r[0]),
          ...Object.keys(LEXICON.must).filter((w) => /^[a-z]+$/.test(w)),
          "and, of, to, at",
        ]
      : []),
    ...Object.values(SMALL[lang]),
    TIMES[lang],
    ...(lang === "en" ? [Object.keys(TOUCHES).join(",")] : []),
  ].flatMap(list);
  for (const w of all) for (const one of folded(w).split(/[\s']+/)) if (one) k.add(one);
  if (lang === "de")
    for (const [, words] of FEELINGS) for (const w of list(words)) k.add(furtherOf(w));
  known.set(lang, k);
  return k;
}

/** What a word ends with when it goes with another, or is more than one: "caves", "lauteres Schlagzeug", "des basses saturées", "tambores distorsionados", "acelérala". */
const ENDINGS: Record<Lang, readonly (readonly [RegExp, string])[]> = {
  en: [[/s$/, ""]],
  // "die schönste Musik"
  de: [
    [/e[smnr]?$/, ""],
    [/(?<=e)[smnr]$/, ""],
    [/(?<=\p{L}{4})ste[nrs]?$/u, ""],
  ],
  fr: [
    [/s$/, ""],
    [/es?$/, ""],
  ],
  es: [
    [/s$/, ""],
    [/iones$/, "ión"],
    [/as?$/, "o"],
    [/l[aeo]s?$/, ""],
  ],
  pt: [
    [/s$/, ""],
    [/ões$/, "ão"],
    [/as?$/, "o"],
  ],
};
/**
 * What somebody is doing, back to what it is called: "cocinando", "je cuisine"
 * and "ich koche" are "cocinar", "cuisiner" and "kochen". A form counts only
 * where that is a word of the language here, so a loose rule does no harm.
 */
const DOING: Record<Lang, readonly (readonly [RegExp, string])[]> = {
  en: [],
  de: [
    [/(?:e|st|t|end)$/, "en"],
    [/(?:le|elst|elt|elnd)$/, "eln"],
  ],
  fr: [
    [/(?:ant|e|ons|ez)$/, "er"],
    [/(?:ant|s|ons|ez)$/, "ir"],
    [/(?:ant|[sv]ant|s|[sv]ons|[sv]ez)$/, "re"],
  ],
  es: [
    [/(?:[aá]ndo|o|amos)(?:me|te|se|nos|l[aeo]s?)?$/, "ar"],
    [/(?:[iy][eé]ndo|o|emos)(?:me|te|se|nos|l[aeo]s?)?$/, "er"],
    [/(?:[iy][eé]ndo|o|imos)(?:me|te|se|nos|l[aeo]s?)?$/, "ir"],
  ],
  pt: [
    [/(?:ando|o|amos)(?:-(?:me|te|se|nos))?$/, "ar"],
    [/(?:endo|o|emos)(?:-(?:me|te|se|nos))?$/, "er"],
    [/(?:indo|o|imos)(?:-(?:me|te|se|nos))?$/, "ir"],
  ],
};
/** Those no rule finds, without their accents. */
const IRREGULAR: Record<Lang, Record<string, string>> = {
  en: {},
  de: { liest: "lesen", lauft: "laufen", fahrt: "fahren", isst: "essen", schlaft: "schlafen" },
  fr: { dors: "dormir", dort: "dormir", court: "courir", lis: "lire", lit: "lire" },
  es: { durmiendo: "dormir", duermo: "dormir", leo: "leer", conduzco: "conducir" },
  pt: { durmo: "dormir", leio: "ler", dirijo: "dirigir", conduzo: "conduzir" },
};
const moments = new Map<Lang, Set<string>>();
/** The words of occasions, places and weather, for what somebody wants to hear. */
function momentsOf(lang: Lang): Set<string> {
  let k = moments.get(lang);
  if (!k) {
    k = new Set(momentWords(lang).flatMap((w) => folded(w).split(/[\s']+/)));
    moments.set(lang, k);
  }
  return k;
}
/**
 * A word as it is known in a language, with such an ending or without; null
 * where it is not. Whoever brings words of their own (`also`) tells a track what
 * to do: there "silencia" is no form of "silencio".
 */
function knownAs(w: string, lang: Lang, also?: ReadonlySet<string>): string | null {
  if (NAMED.has(folded(w))) return null; // "blues" is not more than one "blue", and is no word of one language
  if (notMusic(lang).has(folded(w))) return w; // "calla" is no street
  const words = wordsOf(lang);
  const wished = also ?? momentsOf(lang);
  const known = (x: string) => words.has(folded(x)) || wished.has(folded(x));
  if (known(w)) return w;
  const low = w.toLowerCase();
  // "Techno-Club" is two words
  const joined = low.split("-");
  if (joined.length > 1 && joined.every((x) => x.length > 1 && known(x))) return joined.join(" ");
  // "Klaviermusik", "Regennacht", "Liebeslied", "Geigenmusik": both halves are words, an "s" or an "n" may join them
  if (lang === "de")
    for (let at = low.length - 4; at >= 4; at--) {
      const [a, b] = [low.slice(0, at), low.slice(at)];
      const first = [a, a.replace(/s$/, ""), a.replace(/n$/, "")].find(
        (x) => x.length > 3 && known(x),
      );
      if (first && known(b)) return `${first} ${b}`;
    }
  if (low.length > 3)
    for (const [end, by] of ENDINGS[lang]) {
      const stem = low.replace(end, by);
      // "dunkles" is "dunkel"
      for (const s of [stem, stem.replace(/([^aeiouäöü])l$/, "$1el")])
        if (s !== low && known(s)) return s;
    }
  const does = IRREGULAR[lang][folded(low)];
  if (does && known(does)) return does;
  if (low.length > 3)
    for (const [end, by] of DOING[lang]) {
      const s = low.replace(end, by);
      if (s !== low && known(s)) return s;
    }
  return null;
}
/** Is it a word that means something here, with one of its endings or without? */
export const isWordOf = (w: string, lang: Lang): boolean => knownAs(w, lang) !== null;
/** "Plus d'écho" is more of it, "plus d'écho du tout" is none. */
const NONE_AT_ALL = /(?<!\p{L})plus d(?:e |['’])(.+?) du tout(?!\p{L})/giu;
/** What plays has these, or they lie on it. */
const THINGS: Record<Exclude<Lang, "en">, string> = {
  de: "echos?|delay|hall|reverb|verzerrung|phaser|flanger|tremolo|filter|schlagzeug|drums|beat|trommeln|rhythmus|bass|bässe|höhen|mitten|tiefen",
  fr: "échos?|delay|réverbe?(?:ration)?|reverb|distorsion|phaser|flanger|trémolo|filtre|batterie|beat|rythme|percussions|tambours?|basses?|aigus|médiums|graves",
  es: "ecos?|delay|reverb(?:eración)?|distorsión|phaser|flanger|trémolo|filtro|batería|beat|ritmo|percusión|tambor(?:es)?|bajos?|agudos|medios|graves",
  pt: "ecos?|delay|reverb(?:eração)?|distorção|phaser|flanger|tremolo|filtro|bateria|beat|ritmo|batida|percussão|tambor(?:es)?|baixos?|agudos?|médios|graves?",
};
/**
 * What is said around such a thing, put in words that stand beside it: "ich
 * höre das Echo nicht" is an echo that is too quiet, "echo de menos el bajo" is
 * no echo, and "para la batería" is an end to the drums. # is the thing.
 */
const AROUND: Record<Exclude<Lang, "en">, readonly (readonly [string, string])[]> = {
  de: [
    [
      "hör(?:e|t|en)?(?: (?:ich|man|wir|den|die|das))* #(?: (?:gar|fast|überhaupt|jetzt|hier|noch))* (?:nicht|kaum)(?: (?:mehr|richtig|gut))?",
      "$1 zu leise",
    ],
    [
      "(?:kann|können)(?: (?:ich|man|wir|den|die|das))* #(?: (?:gar|fast))* (?:nicht|kaum)(?: (?:mehr|richtig|gut))* hören",
      "$1 zu leise",
    ],
    [
      "(?:bringe?|hole?)(?: (?:mir|uns|den|die|das))* (?!bass|bässe)#(?: bitte)?(?: wieder)? zurück",
      "mit $1",
    ],
  ],
  fr: [
    [
      "n['’]entend(?:s|ons)? (?:pas|plus|presque pas|presque plus)(?: bien)? (?:(?:la|le|les) |l['’])?#",
      "$1 trop faible",
    ],
    [
      "(?:(?:la|le|les) |l['’])?# (?:doit|doivent) (?:partir|dégager|disparaître|sauter)",
      "sans $1",
    ],
    ["fai(?:s|tes) (?:partir|disparaître|sauter) (?:(?:la|le|les) |l['’])#", "sans $1"],
    [
      "(?:il )?(?:me |nous )?manque (?:(?:un peu )?(?:de la|du|de|des) |(?:de )?l['’]|d['’])?#",
      "avec $1",
    ],
  ],
  es: [
    ["echo de menos (?:(?:el|la|los|las) )?#", "con $1"],
    [
      "no (?:se )?(?:oigo|oyen?|escucho|escuchan?)(?: (?:bien|casi|el|la|los|las))* #",
      "$1 muy bajo",
    ],
    ["^\\s*(?:para|fuera|fuera con)(?: (?:ya|el|la|los|las|es[ea]))+ #", "sin $1"],
    ["(?:corta|apaga|mata|borra|elimina)(?: (?:ya|el|la|los|las|es[ea]))+ #", "sin $1"],
    ["(?:(?:el|la|los|las) )?# (?:sobran?|tienen? que irse)", "sin $1"],
    ["nadie necesita (?:(?:el|la|los|las) )?#", "sin $1"],
    ["(?:puedo|podemos|podría|podríamos) vivir sin (?:(?:el|la|los|las) )?#", "sin $1"],
    ["(?:que )?(?:se )?(?:vaya|vayan|desaparezcan?) (?:el|la|los|las) #", "sin $1"],
    ["(?:activa|enciende) (?:(?:el|la|los|las) )?#", "con $1"],
    ["trae (?:(?:el|la|los|las) )?(?!(?:bajos?|graves)(?!\\p{L}))# de vuelta", "con $1"],
  ],
  pt: [
    [
      "não (?:se )?(?:ouço|ouve|escuto|consigo ouvir|dá (?:pra|para) ouvir)(?: (?:bem|direito|o|a|os|as))* #",
      "$1 muito baixo",
    ],
    ["^\\s*(?:p[aá]ra|fora|fora com)(?: (?:já|o|a|os|as|ess[ea]))+ #", "sem $1"],
    ["(?:corta|desliga|apaga|mata|elimina)(?: (?:já|o|a|os|as|ess[ea]))+ #", "sem $1"],
    ["(?:(?:o|a|os|as) )?# (?:sobram?|t[eê]m que (?:sair|ir|sumir)|está sobrando)", "sem $1"],
    ["ninguém precisa d(?:e|o|a|os|as) #", "sem $1"],
    ["(?:posso|podemos|dá (?:pra|para)) viver sem (?:(?:o|a|os|as) )?#", "sem $1"],
    ["(?:(?:o|a|os|as) )?# sum(?:a|am|ir|irem)", "sem $1"],
    [
      "(?:aumenta|reforça) (?:o|a|os|as) (?!(?:baixos?|graves?|bateria|beat|batida|ritmo)(?!\\p{L}))#",
      "mais $1",
    ],
    ["sinto falta d(?:e|o|a|os|as) #", "com $1"],
    ["(?:liga|ativa) (?:(?:o|a|os|as) )?#", "com $1"],
    ["traz (?:(?:o|a|os|as) )?(?!(?:baixos?|graves?)(?!\\p{L}))# de volta", "com $1"],
  ],
};
const arounds = new Map<Lang, (readonly [RegExp, string])[]>();
function beside(text: string, lang: Lang): string {
  if (lang === "en") return text;
  let rows = arounds.get(lang);
  if (!rows)
    arounds.set(
      lang,
      (rows = AROUND[lang].map(([from, to]) => [
        new RegExp(
          `(?<!\\p{L})${from.replace("#", `(${THINGS[lang]})(?!\\p{L})`)}(?!\\p{L})`,
          "giu",
        ),
        to,
      ])),
    );
  return rows.reduce((x, [from, to]) => x.replace(from, to), text);
}
/**
 * A sentence with those endings off, wherever a word is only known without:
 * here, or among the words of whoever asks (`also`). `readSay` and
 * `changeByWords` do it themselves; do it before `readWish` and `readTouch`.
 */
export const bare = (text: string, lang: Lang, also?: ReadonlySet<string>): string =>
  beside(text.normalize("NFC"), lang)
    .replace(NONE_AT_ALL, lang === "fr" ? "sans $1" : "$&")
    .replace(new RegExp(`${DRUM_AND_BASS}|\\p{L}+(?:-\\p{L}+)*`, "giu"), (w) => {
      if (w.includes(" ")) return w;
      const parts = () => w.split("-").map((x) => knownAs(x, lang, also) ?? x);
      return knownAs(w, lang, also) ?? (NAMED.has(folded(w)) ? w : parts().join("-"));
    });

/**
 * Which of the languages a sentence is in, by how many of its words are known
 * in each. What a language shares with English counts a little less for it, so
 * "no beat" is English on a Portuguese page and "sem beat" is Portuguese on an
 * English one; a word with an accent is hardly English. Where it is a tie, or
 * says nothing, it is the page's language.
 */
export function langOf(text: string, on = "en"): Lang {
  const page = langFrom(on);
  const said =
    text
      .normalize("NFC")
      .replace(new RegExp(DRUM_AND_BASS, "gi"), " ")
      .match(/[\p{L}\p{N}-]+/gu) ?? [];
  // "só" is not the English "so"
  const accented = (w: string) => /[^ -~]/.test(w);
  const english = wordsOf("en");
  let best = page;
  let most = 0;
  for (const lang of [page, ...LANGS.filter((l) => l !== page)]) {
    let n = 0;
    for (const w of said)
      if (knownAs(w, lang)) {
        if (lang === "en") n += accented(w) ? 0.5 : 1;
        else n += !accented(w) && english.has(folded(w)) ? 0.9 : 1;
      }
    if (n > most + 1e-6) {
      most = n;
      best = lang;
    }
  }
  return best;
}

/** "pt-BR" is "pt"; a language that is not here is read as English. */
export const langFrom = (tag: string): Lang =>
  LANGS.find((l) => tag.toLowerCase().split("-")[0] === l) ?? "en";

/** Whether a page's language has word lists of its own here. Where it has none, the English ones read a sentence. */
export const hasWords = (tag: string): boolean =>
  LANGS.some((l) => tag.toLowerCase().split("-")[0] === l);

/**
 * For a page in a language without word lists here (Russian, Japanese, Chinese):
 * what the page itself offers to press, "дождливая ночь", is read as the English it
 * was written in, "a rainy night". `messages` are the page's own: English -> its
 * language. What the page did not write comes back as it is, for a model to read.
 */
export function writtenBy(messages: Readonly<Record<string, string>>): (said: string) => string {
  const plain = (s: string) =>
    s
      .normalize("NFC")
      .trim()
      .toLowerCase()
      .replace(/[\s.!?。！？…]+$/u, "");
  const from = new Map<string, string>();
  for (const [english, own] of Object.entries(messages)) {
    const key = plain(own);
    const had = from.get(key);
    // two English texts became the same words: the one written small is the one somebody says ("calmer", not the heading "Calmer")
    if (had === undefined || (had !== had.toLowerCase() && english === english.toLowerCase()))
      from.set(key, english);
  }
  return (said) => from.get(plain(said)) ?? said;
}

/** What a feeling does to a record that plays, by the catalogue's names for it. */
const down = (semitones: number) => Math.pow(2, -semitones / 12);
const FELT: Record<string, Touch> = {
  Passionate: { effects: { drive: 0.25, space: 0.35 }, level: 0.15 },
  Psychedelic: {
    rate: down(1),
    vinyl: true,
    effects: { echo: 0.6, space: 0.4 },
    wow: 0.6,
    swirl: 0.6,
    sway: 0.35,
  },
  Dreamlike: { tone: -0.15, effects: { echo: 0.5, space: 0.6 } },
  Melancholic: { rate: down(2), vinyl: true, tone: -0.25, effects: { space: 0.4 } },
  Tender: { tone: -0.2, level: -0.15, effects: { space: 0.3 } },
  Serene: { rate: down(1.4), vinyl: true, tone: -0.2, effects: { space: 0.4 } },
  Sacred: { effects: { space: 0.8 } },
  Vast: { effects: { space: 0.8, echo: 0.35 } },
  Dark: { tone: -0.35, low: 0.3 },
  Playful: { rate: 1 / down(2), vinyl: true, tone: 0.2 },
  Night: { tone: -0.35, effects: { space: 0.5 } },
  Rain: { tone: -0.25, effects: { space: 0.4 } },
  Morning: { tone: 0.25, effects: { space: 0.3 } },
  Deep: { tone: -0.3, low: 0.4 },
};
/** The strongest feeling counts where two would do the same thing differently. */
export const feltAs = (feel: Wish["feel"]): Touch =>
  Object.entries(feel)
    .filter(([v, n]) => n >= 0.5 && Object.hasOwn(FELT, v))
    .sort((a, b) => a[1] - b[1])
    .reduce<Touch>((t, [v]) => laid(t, FELT[v] as Touch), {});

const NOTHING: Catalogue = {
  tracks: [],
  genres: [],
  regions: [],
  eras: [],
  moods: [],
  vibes: [],
} as unknown as Catalogue;
/** "Dreamy", "sadder": what a feeling in these words does to a sound, and which words said it. */
export function feltIn(
  words: readonly string[],
  lexicon: Lexicon,
): { touch: Touch; said: string[] } {
  const wish = readWish(words.join(" "), NOTHING, lexicon);
  // jazz is a kind of music, not a feeling: what comes nearest to it says nothing about this sound
  if (wish.absent) return { touch: {}, said: [] };
  const missed = new Set(wish.unknown.map(folded));
  return { touch: feltAs(wish.feel), said: words.filter((w) => !missed.has(folded(w))) };
}
