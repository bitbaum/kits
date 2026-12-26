/**
 * How much of it: "too sad", "less hectic", "not so dark", "not loud enough".
 * Whoever says so minds what plays, and wants it to go the other way: not
 * sadder but happier. `degreeIn` names what is wanted, in the words of the ear.
 */
import { folded } from "./letters.js";
import { langFrom, langOf, LANGS, saidIn, type Lang } from "./said.js";
import { hearTouch, listOf, type Touch } from "./touch.js";

/** What less of it is. */
const LESS_OF: Record<string, string> = {
  sadder: "happier",
  happier: "sadder",
  calmer: "wilder",
  wilder: "calmer",
  slower: "faster",
  faster: "slower",
  higher: "lower",
  lower: "higher",
  louder: "quieter",
  quieter: "louder",
  darker: "brighter",
  brighter: "darker",
  "more bass": "less bass",
  "with an echo": "no echo",
  "with reverb": "no reverb",
  distorted: "no distortion",
  "add a beat": "no beat",
  // out of tune, swirling, strange: whatever was done to it
  wobbly: "as it was",
  fuller: "emptier",
  emptier: "fuller",
  "make it longer": "make it shorter",
  "make it shorter": "make it longer",
};
/** What goes the other way: "happier" for "sadder"; null where nothing does. */
export const lessOf = (means: string): string | null => LESS_OF[means] ?? null;
/** Only music that is written in notes can have more or fewer of them; a record is made calmer, or gets a beat, or is another one. */
const ON_A_RECORD: Record<string, string> = {
  emptier: "calmer",
  fuller: "add a beat",
  "make it longer": "something long",
  "make it shorter": "something short",
};

type Row = readonly [en: string, de: string, fr: string, es: string, pt: string];
/**
 * What a sound can be too much of, by the name of what there would be more of.
 * First what may be a good thing, and is minded only where it is too much;
 * then what nobody says who likes it: "it's boring" is enough.
 */
const SO: Record<string, readonly [Row, Row]> = {
  sadder: [
    [
      "sad|melancholic|melancholy|mournful|sentimental|tearful",
      "traurig|melancholisch|schwermutig|sentimental|ernst",
      "tristes?|melancoliques?|tristounet(?:te)?|serieu(?:x|se)",
      "tristes?|melancolic[oa]s?|seri[oa]",
      "tristes?|melancolic[oa]s?|tristonh[oa]|seri[oa]",
    ],
    [
      "depressing|gloomy|miserable|bleak|dreary",
      "deprimierend|depressiv|trostlos|trist|trubselig|weinerlich",
      "deprimante?s?|plombante?|larmoyante?|morose|cafardeu(?:x|se)",
      "deprimentes?|deprimid[oa]|lugubre",
      "deprimentes?|deprimid[oa]|depre|pra baixo",
    ],
  ],
  happier: [
    [
      "happy|cheerful|cheery|jolly|sunny|merry|upbeat|bouncy|sweet|cute|poppy|light",
      "frohlich|heiter|lustig|glucklich|munter|suss|poppig",
      "joyeu(?:x|se)s?|gaie?s?|heureu(?:x|se)s?|enjouee?|mignonn?e?|legere?",
      "alegres?|felic?e?s?z?|content[oa]|divertid[oa]|dulce",
      "alegres?|feliz(?:es)?|contente|divertid[oa]|fof[oa]|doce",
    ],
    [
      "cheesy|corny|silly|goofy|childish",
      "kitschig|albern|kindisch|schnulzig|susslich",
      "niaise?s?|mievres?|cucul|kitsch",
      "cursis?|empalagos[oa]|infantil",
      "brega|bob[oa]|infantil|piegas",
    ],
  ],
  calmer: [
    [
      "calm|mellow|relaxed|chill|chilled|peaceful|gentle|dreamy|soothing|sleepy",
      "ruhig|entspannt|sanft|zart|gemutlich|vertraumt|schlafrig|still",
      "calmes?|tranquilles?|dou(?:x|ce)s?|detendue?|reveu(?:r|se)|sages?|gentill?e?s?",
      "tranquil[oa]s?|calmad[oa]s?|relajad[oa]s?|sonador(?:a)?|calma",
      "calm[oa]s?|tranquil[oa]s?|relaxad[oa]s?|sonhador(?:a)?",
    ],
    [
      "boring|bored|lame|bland|tame|flat|tedious|monotonous|monotone|repetitive|lifeless|drowsy|harmless",
      "langweilig|lahm|brav|eintonig|monoton|einschlafernd|fade?|zahm|lasch|schlapp|ode|verschlafen|harmlos",
      "ennuyeu(?:x|se)s?|chiante?s?|mous?|molles?|plate?s?|monotones?|repetiti(?:f|ve)s?|endormie?s?|soporifiques?|fades?|planplan",
      "aburrid[oa]s?|sos[oa]s?|monoton[oa]s?|repetitiv[oa]s?|dormid[oa]s?|plan[oa]s?|pesad[oa] de aburrid[oa]",
      "chat[oa]s?|entediantes?|parad[oa]s?|mornos?|monoton[oa]s?|repetitiv[oa]s?|sonolent[oa]s?|sem graca|moles?",
    ],
  ],
  wilder: [
    [
      "wild|intense|energetic|hard|heavy|lively|exciting|dramatic|passionate",
      "wild|intensiv|energisch|hart|heftig|krass|lebhaft|dramatisch|leidenschaftlich",
      "sauvages?|intenses?|energiques?|dure?s?|lourde?s?|dramatiques?|passionnee?s?|vi(?:f|ve)s?",
      "salvajes?|intens[oa]s?|energic[oa]s?|dur[oa]s?|movid[oa]s?|animad[oa]s?|dramatic[oa]s?|cañer[oa]s?|caner[oa]s?",
      "selvage(?:m|ns)|intens[oa]s?|energic[oa]s?|dur[oa]s?|animad[oa]s?|dramatic[oa]s?|pesad[oa]s?",
    ],
    [
      "aggressive|hectic|frantic|nervous|restless|stressful|stressy|stressed|chaotic|agitated|manic|jumpy|violent|" +
        "overwhelming|exhausting|tiring|busy|frenetic|crazy|tense|full on|in my face",
      "aggressiv|hektisch|nervos|unruhig|stressig|chaotisch|aufgeregt|aufgedreht|anstrengend|brutal|gehetzt|verruckt|hibbelig|ubertrieben",
      "agressi(?:f|ve)s?|agitee?s?|nerveu(?:x|se)s?|stressante?s?|chaotiques?|excitee?s?|violente?s?|brutale?s?|fatigante?s?|bourrine?s?|speed|frenetiques?|dingues?|fous?|folles?",
      "agresiv[oa]s?|agitad[oa]s?|nervios[oa]s?|estresantes?|caotic[oa]s?|violent[oa]s?|acelerad[oa]s?|frenetic[oa]s?|brutal(?:es)?|agobiantes?|cansin[oa]s?|loc[oa]s?|pesad[oa]s?",
      "agressiv[oa]s?|agitad[oa]s?|nervos[oa]s?|estressantes?|caotic[oa]s?|violent[oa]s?|acelerad[oa]s?|frenetic[oa]s?|brutal|cansativ[oa]s?|louc[oa]s?|puxad[oa]s?",
    ],
  ],
  slower: [
    [
      "slow",
      "langsam",
      "lente?s?|lentement",
      "lent[oa]s?|despacio",
      "lent[oa]s?|devagar|vagaros[oa]",
    ],
    [
      "sluggish|dragging|draggy",
      "schleppend|trage|zah",
      "trainante?s?|poussi(?:f|ve)",
      "arrastrad[oa]",
      "arrastad[oa]s?",
    ],
  ],
  faster: [
    [
      "fast|quick",
      "schnell|flott|rasch",
      "rapides?|vite|rapidement",
      "rapid[oa]s?|deprisa",
      "rapid[oa]s?|depressa",
    ],
    ["rushed|hurried", "uberhastet", "precipitee?", "apresurad[oa]|atropellad[oa]", "apressad[oa]"],
  ],
  louder: [
    ["loud", "laut", "forte?s?", "fuertes?|alt[oa]s?", "alt[oa]s?|fortes?"],
    [
      "noisy|deafening|ear-splitting",
      "larmig|ohrenbetaubend",
      "bruyante?s?|assourdissante?s?",
      "ruidos[oa]s?|ensordecedor(?:a)?",
      "barulhent[oa]s?|ensurdecedor(?:a)?",
    ],
  ],
  quieter: [
    [
      "quiet|soft|silent",
      "leise",
      "faibles?|bas|discrete?s?",
      "baj[oa]s?|floj[oa]s?|suaves?",
      "baix[oa]s?|frac[oa]s?|suaves?",
    ],
    ["faint|barely audible", "kaum horbar", "a peine audible", "casi inaudible", "quase inaudivel"],
  ],
  "more bass": [
    [
      "bass|low end|lows",
      "bass|basse|tiefen",
      "basses?|graves?",
      "bajos?|graves?",
      "baixos?|graves?",
    ],
    ["", "bassig", "", "", ""],
  ],
  darker: [
    [
      "dark|deep|mysterious",
      "dunkel|finster|duster|geheimnisvoll",
      "sombres?|mysterieu(?:x|se)s?",
      "oscur[oa]s?|misterios[oa]s?",
      "escur[oa]s?|misterios[oa]s?",
    ],
    [
      "dull|muffled|muddy|murky|dim|creepy|scary|spooky|sinister|ominous",
      "dumpf|matschig|muffig|gruselig|unheimlich|bedrohlich|undeutlich",
      "sourde?s?|etouffee?s?|boueu(?:x|se)s?|troubles?|glauques?|lugubres?|flippante?s?|inquietante?s?|angoissante?s?",
      "apagad[oa]s?|sord[oa]s?|turbi[oa]s?|embarrad[oa]s?|tenebros[oa]s?|siniestr[oa]s?|inquietantes?",
      "abafad[oa]s?|turv[oa]s?|tenebros[oa]s?|sinistr[oa]s?|assustador(?:a)?",
    ],
  ],
  brighter: [
    [
      "bright|clear|cold",
      "hell|klar|kalt|kuhl",
      "claire?s?|brillante?s?|froide?s?",
      "brillantes?|clar[oa]s?|fri[oa]s?",
      "brilhantes?|clar[oa]s?|fri[oa]s?",
    ],
    [
      "sharp|shrill|thin|tinny|piercing|metallic|trebly|harsh|screechy",
      "scharf|schrill|dunn|blechern|spitz|grell|metallisch|schneidend|quietschig",
      "aigree?|stridente?s?|criarde?s?|percante?s?|metalliques?|grincante?s?|aigrelet(?:te)?",
      "estridentes?|chillon(?:a|es)?|metalic[oa]s?|punzantes?",
      "estridentes?|metalic[oa]s?|agud[oa] demais",
    ],
  ],
  distorted: [
    [
      "dirty|crunchy|fuzzy|gritty",
      "dreckig|schmutzig|rau",
      "sales?|rugueu(?:x|se)s?",
      "suci[oa]s?|asper[oa]s?",
      "suj[oa]s?|asper[oa]s?",
    ],
    [
      "distorted|scratchy|crackly|rough",
      "verzerrt|kratzig|ubersteuert",
      "saturee?s?|distordue?s?|gresillante?s?",
      "distorsionad[oa]s?|saturad[oa]s?",
      "distorcid[oa]s?|saturad[oa]s?",
    ],
  ],
  "with reverb": [
    ["distant|wet|roomy", "entfernt|hallig", "lointaine?s?", "lejan[oa]s?", "distantes?"],
    ["washed out|washy|reverby", "verhallt|verwaschen", "noyee?s?", "lavad[oa]", "embolad[oa]"],
  ],
  "with an echo": [
    ["echoey|echoing", "echoig", "", "", ""],
    ["", "", "", "", ""],
  ],
  wobbly: [
    [
      "weird|strange|odd|trippy|psychedelic|bizarre|experimental|abstract",
      "schrag|seltsam|komisch|psychedelisch|abgedreht|abgefahren|experimentell|abstrakt",
      "bizarres?|etranges?|psychedeliques?|perchee?s?|experimenta(?:l|ux|les?)|abstraite?s?",
      "rar[oa]s?|extran[oa]s?|psicodelic[oa]s?|experimental(?:es)?|abstract[oa]s?",
      "estranh[oa]s?|esquisit[oa]s?|psicodelic[oa]s?|experimenta(?:l|is)|abstrat[oa]s?",
    ],
    [
      "wobbly|out of tune|off key|off-key",
      "verstimmt|eierig|leiernd|wack(?:e)?lig",
      "faux|fausse|bancale?|tremblotante?",
      "desafinad[oa]|temblor?os[oa]",
      "desafinad[oa]|tremul[oa]|bamb[oa]",
    ],
  ],
  fuller: [
    [
      "full|dense|thick|complex",
      "voll|dicht|komplex",
      "dense?s?|riches?|complexes?",
      "llen[oa]s?|dens[oa]s?|complej[oa]s?",
      "chei[oa]s?|dens[oa]s?|complex[oa]s?",
    ],
    [
      "crowded|cluttered|overloaded",
      "uberladen|vollgestopft|uberfrachtet",
      "chargee?s?|surchargee?s?",
      "cargad[oa]s?|recargad[oa]s?",
      "carregad[oa]s?|poluid[oa]s?",
    ],
  ],
  emptier: [
    [
      "empty|simple|bare|sparse|minimal",
      "leer|einfach|simpel|schlicht|karg|minimalistisch",
      "vides?|simples?|nue?s?|maigres?|depouillee?s?",
      "vaci[oa]s?|simples?|sencill[oa]s?",
      "vazi[oa]s?|simples|pobres?",
    ],
    ["", "", "", "", ""],
  ],
  "make it longer": [
    ["long", "lang", "longue?s?|longs?", "larg[oa]s?", "long[oa]s?|comprid[oa]s?"],
    ["", "", "", "", ""],
  ],
  "make it shorter": [
    ["short", "kurz", "courte?s?", "cort[oa]s?", "curt[oa]s?"],
    ["", "", "", "", ""],
  ],
};

/** What stands around it and says nothing: "I find it a bit … for me". */
const AROUND: Record<Lang, string> = {
  en:
    "it|it's|its|this|that|that's|is|was|are|sounds?|feels?|seems?|gets?|be|i|find|think|guess|the|a|an|bit|little|tad|way|much|far|" +
    "just|kinda|kind|of|really|still|now|right|for|me|my|taste|ears|please|so|also|somehow|again|here|actually|quite|pretty|very|honestly|" +
    "song|track|tune|music|piece|sound|one|make|could|can|you|should|must|needs?|to|and|but|sorry|hey|oh|no|ok|okay",
  de:
    "es|das|dies|dieses|die|der|ist|war|sind|klingt|wirkt|finde?|ich|mir|mich|mein|meinen|geschmack|fur|viel|etwas|ein|bisschen|wenig|echt|ganz|" +
    "schon|irgendwie|doch|immer|noch|jetzt|hier|lied|song|musik|stuck|track|sound|klang|bitte|mach|mal|halt|eben|einfach|leider|ziemlich|" +
    "vielleicht|gerade|wird|konnte|sollte|sein|aber|und|ne|nee|nein|oh|hey|sehr|so|wirklich|total|voll|richtig|auch",
  fr:
    "c'est|c'etait|ce|ca|est|sonne|fait|parait|semble|cette|cet|le|la|les|morceau|musique|chanson|titre|son|un|une|peu|beaucoup|bien|vraiment|" +
    "encore|toujours|pour|moi|a|mon|gout|je|trouve|s'il|te|vous|plait|la|carrement|juste|maintenant|rends|rendez|mets|fais|faites|quand|meme|" +
    "tout|et|mais|non|oh|hey|tres|si|assez|hyper|super|franchement|l'|d'|de",
  es:
    "es|esta|esto|eso|este|suena|queda|la|el|lo|musica|cancion|tema|pieza|un|una|poco|poquito|mucho|muy|para|mi|gusto|me|parece|todavia|aun|por|favor|" +
    "ahora|hazlo|hazla|haz|ponlo|ponla|que|sea|suene|realmente|bastante|tan|y|pero|no|ay|oye|mas|bien",
  pt:
    "e|isso|isto|essa|esta|ta|ficou|soa|a|o|musica|peca|faixa|cancao|som|um|uma|pouco|pouquinho|muito|pra|para|mim|meu|gosto|acho|parece|ainda|por|favor|agora|" +
    "deixa|deixe|faz|faca|meio|bem|realmente|tao|ele|ela|mas|nao|ai|que|me|mais",
};

/** "Something less sad", "spiel was weniger Trauriges": around it stands that somebody wants to hear something. */
const ASKS: Record<Lang, string> = {
  en: "something|anything|play|put|on|give|i'd|i|want|would|like|need|let's|hear|have|got",
  de: "etwas|was|irgendwas|irgendetwas|spiel|spiele|ich|will|mochte|hatte|gern|gerne|brauche|lieber",
  fr: "quelque|chose|un truc|truc|joue|mets|je|veux|voudrais|j'aimerais|prefere",
  es: "algo|alguna|cosa|toca|pon|ponme|quiero|quisiera|prefiero|dame",
  pt: "algo|alguma|coisa|toca|toque|poe|quero|queria|prefiro|uma",
};
/** What says how much: what is meant stands where the group `x` is. "Yet" is more of what there is already. */
type Mark = readonly [way: "less" | "more" | "yet" | "bad" | "so", RegExp];
const mark = (way: Mark[0], s: string): Mark => [way, new RegExp(s, "u")];
const X = "(?<x>.+?)";
/** So it is now: whoever says that does not ask for it. */
const IS: Record<Lang, string> = {
  en: "(?:it's|it is|this is|that's|that is|is|are|sounds|feels|gets|getting)",
  de: "(?:ist|sind|klingt|wirkt|wird|finde? ich es|finde? ich das|find's)",
  fr: "(?:c'est|est|sonne|fait|parait|devient|je (?:le|la|trouve ca))",
  es: "(?:es|esta|suena|queda|parece)",
  pt: "(?:e|ta|esta|soa|ficou|parece)",
};
const MARKS: Record<Lang, readonly Mark[]> = {
  en: [
    mark("more", ` (?:not|isn't|aren't|doesn't sound) ${X} enough `),
    mark("more", ` (?:not enough|too little|too few|(?:lacks?|lacking|missing)) ${X} $`),
    mark("more", ` (?:not|isn't) (?:very|really|particularly) ${X} $`),
    mark("less", ` (?:not )?too (?:much |many )?${X} $`),
    mark("less", ` less ${X} $`),
    mark("less", ` (?:not|isn't) (?:quite )?(?:so|that|as) much ${X} $`),
    mark("so", ` (?:not|isn't) (?:quite )?(?:so|that|as) ${X} $`),
    mark(
      "less",
      ` ${IS.en} (?:a (?:little )?bit|a little|a tad|kind of|kinda|sort of|slightly|rather|somewhat) (?!more|less)${X} $`,
    ),
    mark("yet", `(?<! (?:the|no|not any|any)) (?:even )?more ${X} $`),
    mark("bad", `(?: ${IS.en}|^ (?:so|kinda|how)) ${X} $`),
  ],
  de: [
    mark("more", ` nicht ${X} genug `),
    mark("more", ` (?:zu wenig|nicht genug|nicht genugend|fehlt|fehlen) ${X} $`),
    mark("less", ` zu (?:viele? |doll )?${X} $`),
    mark("less", ` weniger ${X} $`),
    mark("less", ` nicht (?:mehr )?(?:ganz |gar )?(?:so|zu) (?:viel )?${X} $`),
    mark("more", ` (?:nicht|kaum) (?:sehr|besonders|wirklich) ${X} $`),
    mark(
      "less",
      ` ${IS.de} (?:mir )?(?:(?:ein )?bisschen|etwas|ein wenig|leicht|eher|recht) ${X} $`,
    ),
    mark("yet", ` (?:noch )?(?<x>\\p{L}+)er $`),
    mark("bad", `(?: ${IS.de}|^ (?:so|echt|voll|total|wie)) ${X} $`),
  ],
  fr: [
    mark("more", ` (?:pas assez|trop peu|manque|manque un peu) (?:de |d')?${X} $`),
    mark("less", ` (?:pas )?trop (?:de |d')?${X} $`),
    mark("less", ` moins (?:de |d')?${X} $`),
    mark("less", ` pas (?:si|aussi|tellement|autant) (?:de |d')?${X} $`),
    mark("more", ` pas (?:tres|vraiment|super) ${X} $`),
    mark("less", ` ${IS.fr} (?:un peu|un poil|plutot|legerement) (?!plus|moins)${X} $`),
    mark("yet", `(?<! l[ae]s?) plus (?!d'|de )${X} $`),
    mark("bad", `(?: ${IS.fr}|^ (?:si|hyper|que c'est)) ${X} $`),
  ],
  es: [
    mark("more", ` no (?:\\p{L}+ )?(?:lo )?(?:bastante|suficientemente|suficiente) ${X} $`),
    mark("more", ` (?:(?<!un )poc[oa]s?|falta|faltan|le falta) ${X} $`),
    mark("less", ` demasiad[oa]s? ${X} $`),
    mark("less", ` ${X} de mas $`),
    mark("less", ` menos ${X} $`),
    mark("less", ` no (?:\\p{L}+ )?(?:tan|tant[oa]s?) ${X} $`),
    mark("less", ` muy ${X} para mi `),
    mark("less", ` esta muy ${X} $`),
    mark("less", ` ${IS.es} (?:un poc[oa]|un poquito|algo|medio) (?!mas|menos)${X} $`),
    mark("more", ` no (?:\\p{L}+ )?(?:muy|realmente) ${X} $`),
    mark("yet", `(?<! (?:el|l[ao]s?)) mas ${X} $`),
    mark("bad", `(?: ${IS.es}(?= )|^ (?:que (?!sue|sea|est)|tan )) ?${X} $`),
  ],
  pt: [
    mark("more", ` nao (?:\\p{L}+ )?${X} o (?:bastante|suficiente) `),
    mark("more", ` (?:(?<!um )pouc[oa]s?|falta|faltam) ${X} $`),
    mark("less", ` ${X} (?:demais|de mais) `),
    mark("less", ` demasiad[oa]s? ${X} $`),
    mark("less", ` menos ${X} $`),
    mark("less", ` nao (?:\\p{L}+ )?(?:tao|tant[oa]s?) ${X} $`),
    mark("less", ` muito ${X} (?:pra|para) mim `),
    mark("less", ` (?:ta|esta) muito ${X} $`),
    mark("less", ` ${IS.pt} (?:um pouc[oa]|um pouquinho|meio|algo) (?!mais|menos)${X} $`),
    mark("more", ` nao (?:\\p{L}+ )?(?:muito|realmente) ${X} $`),
    mark("yet", `(?<! (?:[ao]s?)) mais ${X} $`),
    mark("bad", `(?: ${IS.pt}(?= )|^ (?:que (?!so[ea]|seja|fique|est)|tao )) ?${X} $`),
  ],
};
/** "Das ist sehr laut", "está muy alto": of these it is a complaint also without "too". */
const SAID_SO: Partial<Record<Lang, RegExp>> = {
  en: / (?:it's|it is|this is|that's|that is|sounds|gets) (?:so|very|really|pretty|quite|awfully) /u,
  de: / (?:es|das|musik|lied|stuck) (?:ist|klingt|wird) (?:so|sehr|ziemlich|echt|ganz schon|richtig|voll) /u,
  fr: / (?:c'est|ca sonne|ca fait) (?:si|tres|vraiment|assez|hyper|super) /u,
  es: / (?:es|esta|suena|queda) (?:muy|tan|bastante) /u,
  pt: / (?:e|ta|esta|soa|ficou) (?:muito|tao|bem) /u,
};
const MINDED = new Set([
  "louder",
  "quieter",
  "slower",
  "faster",
  "make it longer",
  "make it shorter",
]);

const NOUN = / (?:musique|morceau|chanson|musica|cancion|tema|pieza|faixa|cancao) ?$/u;

type Word = { means: string; bad: boolean };
const tables = new Map<Lang, readonly (readonly [RegExp, Word])[]>();
const wordsOf = (lang: Lang) => {
  let t = tables.get(lang);
  if (!t) {
    const at = LANGS.indexOf(lang);
    t = Object.entries(SO).flatMap(([means, [mild, bad]]) =>
      [mild, bad].flatMap((row, i) =>
        row[at]
          ? [
              [
                new RegExp(`^(?:${row[at]})${lang === "de" ? "(?:e[rsnm]?)?" : ""}$`, "u"),
                { means, bad: !!i },
              ] as const,
            ]
          : [],
      ),
    );
    tables.set(lang, t);
  }
  return t;
};
/** What more of a sound is called: `{ echo: 0.6 }` is "with an echo". */
function nameOf(t: Touch): string | null {
  const { echo, space, drive } = t.effects ?? {};
  if (t.low !== undefined) return t.low > 0 ? "more bass" : null;
  if (t.bass) return "more bass";
  if (t.beat) return "add a beat";
  if (echo && !space) return "with an echo";
  if (space && !t.tone && !t.rate) return "with reverb";
  if (drive && !t.tone) return "distorted";
  return null;
}

/** "Sadder", "make it darker", "with more echo": what such a change is called; null where it is none of them. */
export function calledIn(text: string, lang: Lang): string | null {
  for (const w of folded(text).match(/\p{L}+/gu) ?? []) {
    // "sunnier" is "sunny", "sadder" is "sad", "looser" is "loose"
    const base = [/ier$/, /(?<=([bdgmnpt]))\1er$/, /er$/, /r$/].map((x, i) =>
      w.replace(x, i ? "" : "y"),
    );
    for (const x of [w, ...base]) {
      const is = wordsOf(lang).find(([word]) => word.test(x));
      if (is) return is[1].means;
    }
  }
  return nameOf(hearTouch(text, saidIn(lang).touches).touch);
}

export type Degree = {
  /** What is wanted, in the words of the ear: "happier" for "too sad". */
  means: string;
  /** Does somebody mind how it is? "More hectic" only wants more of it. */
  minds: boolean;
  /** "Something less sad": that is other music, and not what plays. */
  asks?: true;
};
const WEAK =
  /(?<!\p{L})(?:weak|faint|feeble|subtle|schwach|dezent|faibles?|discrete?s?|debil(?:es)?|floj[oa]s?|frac[oa]s?|discret[oa]s?)(?!\p{L})/u;
export type DegreeOptions = {
  /** Is it an open piece in the studio? Then it can be made longer, and emptier. */
  studio?: boolean;
};

/** What somebody wants who says how much of it there is; `null` where nothing like that is said, or not only that. */
export function degreeIn(text: string, page: string, o: DegreeOptions = {}): Degree | null {
  if (/[,;:?]/.test(text.trim().replace(/[,;:?]+$/, ""))) return null;
  const own = langFrom(page);
  const s = ` ${folded(text)
    .replace(/[^\p{L}\p{N}' -]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
  for (const lang of new Set([langOf(text, own), own, "en" as const])) {
    const around = new RegExp(`(?<![\\p{L}'-])(?:${AROUND[lang]})(?![\\p{L}'-])`, "gu");
    const bare = (x: string) => x.replace(around, " ").replace(/\s+/g, " ").trim();
    const wanting = new RegExp(`(?<![\\p{L}'-])(?:${ASKS[lang]})(?![\\p{L}'-])`, "gu");
    for (const [way, re] of MARKS[lang]) {
      const m = re.exec(s);
      if (!m) continue;
      // nothing else may be said: "music for when I am too tired to think" is about something else
      const before = s.slice(0, m.index);
      if (bare(s.slice(m.index + m[0].length))) continue;
      const left = bare(before);
      const asks = !!left && way === "less" && !left.replace(wanting, "").trim();
      if (left && !asks) continue;
      // "la música más triste" is the saddest there is, and not this one made sadder
      if (way === "yet" && NOUN.test(before)) continue;
      const x = (m.groups?.["x"] ?? "").trim();
      const known = [x, bare(x)].flatMap((w) =>
        w
          ? wordsOf(lang)
              .filter(([r]) => r.test(w))
              .map(([, k]) => k)
          : [],
      );
      // Spanish "demasiado bajo" is too quiet, "poco bajo" too little bass and "menos bajo" less of it
      const bass = way === "more" ? / / : / menos /;
      const word =
        (bass.test(m[0]) && known.find((k) => k.means === "more bass")) || (known[0] as Word);
      // in the studio "too much bass" is about one of its parts; "more echo" and "not that beat" say more than how it is
      const only = !!word || o.studio || way === "yet" || way === "so";
      const sound = only ? null : nameOf(hearTouch(bare(x) || x, saidIn(lang).touches).touch);
      const named = word?.means ?? sound;
      if (!named) continue;
      // "the echo is too weak": there is to be more of it
      if (sound && way === "less" && WEAK.test(x)) return { means: sound, minds: true };
      if (way === "bad" && !word?.bad && !(SAID_SO[lang]?.test(s) && MINDED.has(named))) continue;
      const means = way === "more" || way === "yet" ? named : LESS_OF[named];
      if (!means) continue;
      const here = (!o.studio && ON_A_RECORD[means]) || means;
      return { means: here, minds: way !== "yet", ...(asks ? { asks } : {}) };
    }
  }
  return null;
}

/** How each of them is said, "~" being how much: so that it is about what plays, and no wish for other music. */
const SAID: Record<string, string> = {
  slower: "make it ~slower",
  faster: "make it ~faster",
  louder: "make it ~louder",
  quieter: "make it ~quieter",
  "more bass": "give it ~more bass",
  "less bass": "give it ~less bass",
  "no bass": "take the bass out",
  darker: "make it ~darker",
  brighter: "make it ~brighter",
  "under water": "put it under water",
  "with an echo": "~with an echo",
  "with reverb": "~with reverb",
  distorted: "~distorted",
  wobbly: "make it ~wobbly",
  swirling: "make it ~swirling",
  "from side to side": "put it ~from side to side",
  "chopped up": "~chopped up",
  stutter: "~stutter",
  "no beat": "take the beat out",
  happier: "make it happier",
  sadder: "make it sadder",
  calmer: "make it ~calmer",
  wilder: "give it ~more energy",
};

/** Less of what is there, and not none of it, where that was said. */
const LESS_SAID: Record<string, string> = {
  "no echo": "~less echo",
  "no reverb": "~less reverb",
  "no distortion": "~less distortion",
};

/** The words in `text` that say how much: "a little", "very", "less". */
function gradesIn(text: string, lang: Lang): unknown[] {
  const list = listOf(saidIn(lang).touches);
  const words = folded(text).match(/[\p{L}\p{N}'-]+/gu) ?? [];
  return words.flatMap((_, i) => [1, 2, 3].map((n) => list.get(words.slice(i, i + n).join(" "))));
}
/** "A little" or "much", where that was said. */
export function amount(text: string, lang: Lang): string {
  const grades = gradesIn(text, lang);
  return grades.includes("little") ? "a little " : grades.includes("lots") ? "much " : "";
}

/** "Make it much slower": a meaning in plain words, and how much of it was said in `text`. */
export function howMuch(means: string, text: string, lang: Lang): string {
  const so = gradesIn(text, lang).includes("less")
    ? (LESS_SAID[means] ?? SAID[means])
    : SAID[means];
  if (!so) return means;
  const share = /\d{1,2} ?(?:%|percent|prozent|pour ?cent|por ?cento|por ciento)/.exec(
    folded(text),
  );
  const by = share && (means === "slower" || means === "faster") ? `${parseInt(share[0])}% ` : "";
  return so.replace("~", by || amount(text, lang));
}
