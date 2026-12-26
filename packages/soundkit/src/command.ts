/**
 * A button somebody says instead of pressing it: "stop", "next one, please",
 * "I love this song", "what is this?". Only where that is all they said;
 * everything else is a wish (`aimOf`, `readSay`, `changeByWords`).
 */
import { folded } from "./letters.js";
import { LANGS, langFrom, type Lang } from "./said.js";

export type Command =
  | "play"
  | "stop"
  | "undo"
  | "redo"
  | "save"
  /** The piece after this one, the one before it, this one from its start. */
  | "next"
  | "back"
  | "again"
  /** What somebody thinks of what plays: a favourite, or never again. */
  | "love"
  | "never"
  /** Others that are like what plays. */
  | "like"
  /** Into a playlist. */
  | "keep"
  | "louder"
  | "quieter"
  /** What it is that plays, and who made it. */
  | "what";

/**
 * One row for each, in five languages. A sentence is put in its shortest form
 * before it is looked up, and so is this list (`kernel`): "this" stands for
 * "this song" and "it", "the next" also for "the next one, please".
 */
const WORDS: Record<Command, readonly [string, string, string, string, string]> = {
  play: [
    "play, play it, play some, start, start it, go, press play, let me hear it, let's hear it, listen, resume, continue, go on, keep going, keep playing, play on, unpause",
    "spiel, spiel es, spiel ab, spiel was, abspielen, los, start, starte, lass hören, spiel weiter, mach weiter, weiterspielen, weitermachen, fortsetzen",
    "joue, lecture, lance, démarre, fais écouter, écouter, reprends, reprendre, continue, continuer",
    "reproduce, reprodúcelo, empieza, dale, ponlo, quiero oírlo, sigue, sigue tocando, continúa, continuar, reanuda, reanudar",
    "toca, toque, começa, dá play, quero ouvir, continua, continue, continuar, retoma, retomar, segue",
  ],
  stop: [
    "stop, stop it, stop playing, pause, pause it, halt, silence, be quiet, turn off, turn it off, turn off the music, switch off, switch it off, music off, stop music, that's enough, enough",
    "stopp, stop, stopp das, pause, halt, halt das an, anhalten, aufhören, hör auf, ruhe, aus, das aus, musik aus, musik stopp, mach aus, mach das aus, mach musik aus, ausmachen, das ausmachen, ausschalten, das reicht, genug",
    "stop, pause, arrête, arrêter, arrête-toi, arrête ça, arrêter ça, silence, coupe, coupe la musique, coupe le son, éteins, éteins la musique, ça suffit",
    "para, parar, pausa, detén, detenlo, silencio, páralo, párala, para la música, apaga, apágalo, apágala, apaga la música, quita la música, basta, ya basta",
    "para, pare, parar, pausa, silêncio, para a música, pare a música, parar a música, desliga, desligar, desliga a música, tira a música, chega, basta",
  ],
  undo: [
    "undo, undo it, take it back, go back, one step back, back, revert, as before, like before, as it was before",
    "rückgängig, mach das rückgängig, zurück, geh zurück, ein schritt zurück, wie vorher, wie zuvor",
    "annule, annuler, annule ça, retour, reviens, reviens en arrière, comme avant",
    "deshacer, deshaz, deshazlo, atrás, vuelve atrás, como antes",
    "desfazer, desfaz, desfaça, volta, voltar, como antes",
  ],
  redo: [
    "redo, redo it, forward again",
    "wiederherstellen, wiederhole, doch wieder",
    "rétablir, refaire",
    "rehacer, rehaz",
    "refazer, refaz",
  ],
  save: [
    "save, save it, save the file, download, download it, export, export it",
    "speichern, speicher das, speichere das, sichern, herunterladen, lade das herunter, exportieren",
    "enregistre, enregistrer, enregistre ça, sauvegarde, sauvegarder, sauvegarde ça, télécharge, télécharger, exporter",
    "guarda, guardar, guárdalo, guárdala, guarda esto, descarga, descargar, descárgalo, descárgala, exportar",
    "salva, salvar, salve, salva isso, guarda, guardar, guarda isso, baixar, baixa, exportar",
  ],
  next: [
    "next, the next, play next, play the next, play me the next, go to the next, next up, skip, skip it, skip to the next, forward, move on, not this, boring, this is boring",
    "weiter, nächstes, nächster, nächste, das nächste, den nächsten, spiel das nächste, spiel den nächsten, geh zum nächsten, zum nächsten, überspringen, das überspringen, überspring das, spring weiter, skip, nicht das, das nicht, langweilig, das ist langweilig",
    "suivant, suivante, le suivant, la suivante, le morceau suivant, la chanson suivante, joue le suivant, joue la suivante, passe, passer, passe au suivant, passe à la suivante, passer au suivant, passer à la suivante, passe ça, saute, sauter, saute ça, pas ça, pas celle-là, pas celui-là, ennuyeux, c'est ennuyeux",
    "siguiente, la siguiente, el siguiente, la canción siguiente, pon la canción siguiente, pasa, pasar, pásala, pasa a la siguiente, pon la siguiente, toca la siguiente, salta, saltar, sáltala, salta esto, sáltate esto, sáltatela, esta no, aburrido, qué aburrido, es aburrido",
    "próxima, próximo, a próxima, o próximo, a música seguinte, toca a próxima, passa para a próxima, pula para a próxima, pula, pular, pule, pula isso, pular isso, avança, avançar, essa não, chato, que chato, é chato, isso é chato",
  ],
  back: [
    "previous, the previous, play the previous, go to the previous, go back to the previous, the last, last, play the last, the song before, the song before this, play the song before",
    "vorheriges, vorheriger, vorherige, das vorherige, den vorherigen, spiel das vorherige, spiel den vorherigen, voriges, das vorige, das davor, das letzte, spiel das letzte, ein lied zurück, eins zurück, zurück zum vorherigen",
    "précédent, précédente, le précédent, la précédente, joue le précédent, joue la précédente, remets la précédente, remets le précédent, reviens au précédent, reviens à la précédente, celle d'avant, celui d'avant, la chanson d'avant, le morceau d'avant, le morceau précédent, la chanson précédente, remets le morceau précédent, remets la chanson précédente, la dernière, le dernier",
    "anterior, la anterior, el anterior, la de antes, el de antes, la última, pon la anterior, toca la anterior, vuelve a la anterior, la canción anterior, pon la canción anterior, toca la canción anterior, vuelve a la canción anterior",
    "anterior, a anterior, o anterior, a de antes, a última, toca a anterior, volta para a anterior, volta pra anterior, a música anterior, toca a música anterior, volta para a música anterior, volta uma, volta uma música",
  ],
  again: [
    "again, play it again, hear it again, let me hear it again, I want to hear it again, more time, once more, repeat, repeat it, replay, replay it, from the beginning, from the start, from the top, play it from the beginning, play it from the start, back to the beginning, back to the start, start over, start it over, start again, start it again, restart, restart it",
    "nochmal, noch mal, noch einmal, nochmals, das nochmal, das noch mal, das noch einmal, spiel nochmal, spiel noch einmal, spiel das nochmal, spiel das noch mal, spiel das noch einmal, von vorne, von vorn, spiel das von vorne, spiel das von vorn, nochmal von vorne, nochmal von vorn, noch mal von vorne, noch mal von vorn, noch einmal von vorne, noch einmal von vorn, spiel das nochmal von vorne, spiel das nochmal von vorn, spiel das noch mal von vorne, spiel das noch einmal von vorne, von anfang an, spiel das von anfang an, zurück zum anfang, wiederholen, das wiederholen, neu starten",
    "encore, encore une fois, rejoue, rejouer, rejoue-la, rejoue-le, rejoue ça, remets-la, remets-le, remets ça, depuis le début, du début, au début, reprends au début, reviens au début, recommence, recommencer, répète, répéter",
    "otra vez, de nuevo, una vez más, repite, repetir, repítela, repítelo, repite esto, ponla otra vez, ponlo otra vez, pon esto otra vez, ponla de nuevo, ponlo de nuevo, pon esto de nuevo, tócala otra vez, toca esto otra vez, desde el principio, desde el comienzo, empieza de nuevo, vuelve a empezar, vuelve al principio",
    "de novo, outra vez, mais uma vez, repete, repetir, repita, repete isso, toca de novo, toque de novo, toca outra vez, toca isso de novo, toca isso outra vez, põe isso de novo, do começo, do início, desde o começo, desde o início, começa de novo, recomeça, recomeçar, volta ao começo, volta para o começo, volta ao início",
  ],
  love: [
    "I love it, love it, I like it, like it, this is great, this is good, this is beautiful, this is lovely, this is amazing, this is wonderful, this is nice, this is perfect, this is awesome, how beautiful, how lovely, heart it, add to favourites, add to favorites, add it to my favourites, add it to my favorites, add it to favourites, add it to favorites",
    "ich liebe das, das liebe ich, liebe ich, ich mag das, das mag ich, mag ich, gefällt mir, gefällt mir gut, das gefällt mir, das gefällt mir gut, mir gefällt das, das ist schön, das ist wunderschön, das ist toll, das ist gut, das ist super, das ist grossartig, das ist perfekt, wie schön, zu den favoriten",
    "j'aime, j'aime ça, j'adore, j'adore ça, ça me plaît, c'est beau, que c'est beau, c'est belle, c'est magnifique, c'est super, c'est génial, c'est parfait, c'est joli, ajoute aux favoris, ajoute ça aux favoris",
    "me gusta, me gusta esto, esto me gusta, me encanta, me encanta esto, esto me encanta, es preciosa, es precioso, es hermosa, es hermoso, es bonita, es bonito, es genial, es perfecta, qué bonito, qué bonita, qué lindo, qué linda, añadir a favoritos",
    "gosto, eu gosto, gosto disso, eu gosto disso, gostei, gostei disso, adoro, eu adoro, adorei, adoro isso, eu adoro isso, amo, eu amo, amei, amo isso, eu amo isso, que lindo, que linda, é lindo, é linda, isso é lindo, isso é linda, isso é perfeito, isso é bom, muito bom, adicionar aos favoritos",
  ],
  never: [
    "I don't like it, I do not like it, don't like it, I hate it, dislike, never again, never play it again, don't play it again, don't play it any more, don't play it anymore, not for me, this is not for me, this isn't for me, not my taste, not my thing, this is not my taste, this is not my thing, hide it, this is bad, this is awful, this is terrible",
    "gefällt mir nicht, das gefällt mir nicht, mir gefällt das nicht, mag ich nicht, das mag ich nicht, ich mag das nicht, ich hasse das, nie wieder, spiel das nie wieder, spiel das nicht mehr, nichts für mich, nicht für mich, das ist nichts für mich, das ist nicht für mich, nicht mein geschmack, das ist nicht mein geschmack, nicht mein ding, das ist nicht mein ding, das ist schlecht, das ist schrecklich",
    "je n'aime pas, je n'aime pas ça, j'aime pas, j'aime pas ça, je déteste, je déteste ça, ça ne me plaît pas, ça me plaît pas, plus jamais, plus jamais ça, ne joue plus ça, joue plus ça, pas pour moi, ce n'est pas pour moi, c'est pas pour moi, pas mon goût, ce n'est pas mon goût, c'est pas mon goût, pas mon truc, ce n'est pas mon truc, c'est pas mon truc, masquer, masque ça",
    "no me gusta, no me gusta nada, no me gusta esto, esto no me gusta, odio esto, la odio, lo odio, nunca más, no la pongas más, no lo pongas más, no pongas más esto, no es para mí, esto no es para mí, no es mi estilo, esto no es mi estilo, no es lo mío, ocultar, ocúltala, ocúltalo, oculta esto",
    "não gosto, eu não gosto, não gosto disso, eu não gosto disso, não gostei, não gostei disso, odeio, odeio isso, eu odeio isso, nunca mais, não toca mais isso, não toque mais isso, não é para mim, não é pra mim, isso não é para mim, isso não é pra mim, não é meu estilo, isso não é meu estilo, não é a minha praia, ocultar, esconder, esconde isso",
  ],
  keep: [
    "keep it, add it to a playlist, add it to my playlist, add to a playlist, add to playlist, add to my playlist, put it in a playlist, put it in my playlist, put it on a playlist, put it on my playlist",
    "behalten, behalte das, merken, merk dir das, auf eine playlist, in eine playlist, zu einer playlist, pack das auf eine playlist, pack das in eine playlist, setz das auf eine playlist, füg das zu einer playlist hinzu, füge das zu einer playlist hinzu, zur playlist hinzufügen, zu einer playlist hinzufügen, das zu einer playlist hinzufügen",
    "garde, garde ça, garde-la, garde-le, ajoute à une playlist, ajoute ça à une playlist, ajoute-la à une playlist, ajoute-le à une playlist, ajouter à une playlist, ajoute ça à ma playlist, mets-la dans une playlist, mets-le dans une playlist, mets ça dans une playlist, mets ça dans ma playlist",
    "añade esto a una lista, añádela a una lista, añádelo a una lista, añadir a una lista, agrega esto a una lista, agrégala a una lista, pon esto en una lista, ponla en una lista, ponlo en una lista, añade esto a una playlist, añádela a una playlist, añadir a una playlist, agrega esto a una playlist, agrégala a una playlist, pon esto en una playlist, ponla en una playlist",
    "adiciona a uma playlist, adiciona isso a uma playlist, adicionar a uma playlist, adicionar à playlist, coloca numa playlist, coloca isso numa playlist, bota isso numa playlist, põe isso numa playlist, coloca na playlist, coloca isso na playlist",
  ],
  louder: [
    "louder, make it louder, turn it up, turn up, turn up the volume, turn the volume up, volume up, more volume, too quiet, this is too quiet, I can't hear it, I can't hear anything",
    "lauter, mach das lauter, mach lauter, lauter machen, das lauter machen, dreh auf, dreh lauter, dreh das lauter, lautstärke hoch, zu leise, das ist zu leise, ich höre nichts",
    "plus fort, monte, monte le son, monte le volume, augmente le son, augmente le volume, mets plus fort, rends-le plus fort, pas assez fort, ce n'est pas assez fort, c'est pas assez fort, je n'entends rien",
    "más alto, más fuerte, sube el volumen, súbelo, súbele, subir el volumen, más volumen, hazlo más fuerte, ponlo más alto, ponlo más fuerte, no se oye, no se oye nada, está muy bajo, demasiado bajo",
    "mais alto, mais volume, aumenta o volume, aumentar o volume, aumenta o som, deixa mais alto, põe mais alto, não ouço nada, não tô ouvindo, muito baixo, está muito baixo, tá muito baixo",
  ],
  quieter: [
    "quieter, make it quieter, turn it down, turn down, turn down the volume, turn the volume down, volume down, less volume, not so loud, too loud, this is too loud",
    "leiser, mach das leiser, mach leiser, leiser machen, das leiser machen, dreh runter, dreh leiser, dreh das leiser, lautstärke runter, nicht so laut, zu laut, das ist zu laut",
    "moins fort, baisse, baisse le son, baisse le volume, mets moins fort, rends-le moins fort, pas si fort, trop fort, c'est trop fort",
    "más bajo, menos fuerte, baja el volumen, bájalo, bájale, bajar el volumen, menos volumen, ponlo más bajo, no tan alto, no tan fuerte, demasiado alto, demasiado fuerte, está demasiado alto, está demasiado fuerte, muy alto, está muy alto, está muy fuerte",
    "mais baixo, menos volume, abaixa o volume, abaixar o volume, abaixa o som, baixa o volume, baixa o som, deixa mais baixo, não tão alto, muito alto, está muito alto, tá muito alto, alto demais, está alto demais, tá alto demais",
  ],
  like: [
    "more like it, something like it, more of it, more of these, more of the same, similar, something similar, play something similar, similar songs, similar music, songs like it, music like it, sounds like it, same vibe, the same vibe, same style, same kind of music, in it style, stay in it style",
    "mehr davon, mehr wie das, mehr sowas, mehr so was, mehr in der art, etwas in der art, was in der art, sowas in der art, so was in der art, noch sowas, noch so was, noch so eins, ähnlich, ähnliches, etwas ähnliches, was ähnliches, ähnliche musik, ähnliche lieder, gleiche stimmung, die gleiche stimmung, gleicher stil, im gleichen stil, in dem stil",
    "encore comme ça, plus comme ça, quelque chose comme ça, encore du comme ça, dans le même genre, du même genre, dans le même style, du même style, similaire, quelque chose de similaire, un truc similaire, des morceaux similaires, musique similaire, pareil, même ambiance, la même ambiance, dans cette veine",
    "más así, más como esto, algo así, algo como esto, más de esto, más de lo mismo, parecido, parecida, algo parecido, similar, algo similar, música parecida, canciones parecidas, del mismo estilo, en el mismo estilo, en la misma línea",
    "mais assim, mais como isso, algo assim, algo como isso, mais disso, mais dessas, mais do mesmo, parecido, parecida, algo parecido, similar, algo similar, música parecida, músicas parecidas, do mesmo estilo, no mesmo estilo, na mesma linha",
  ],
  what: [
    "what is it, which is it, what is playing, which is playing, what is it playing, what is it called, what's the name, what's its name, what's the name of it, what's the title, what am I hearing, what am I listening to, who is it, who is playing, who is singing, who plays it, who sings it, who wrote it, who made it, who composed it, who is it by, who is the artist, who is the composer, who is the singer, tell me more, tell me about it, tell me more about it, more about it, about it",
    "was ist das, was für ein lied ist das, was ist das für ein lied, welches ist das, was läuft, was läuft da, was läuft hier, was läuft da für ein lied, was spielt, was spielt da, was höre ich, was höre ich da, was höre ich hier, wie heißt das, wie ist der name, wie ist der titel, wer ist das, wer spielt, wer spielt da, wer spielt das, wer singt, wer singt da, wer singt das, wer hat das geschrieben, wer hat das komponiert, wer hat das gemacht, von wem ist das, wer ist der künstler, wer ist der komponist, mehr darüber, erzähl mir mehr, erzähl mir mehr darüber, erzähl mir was darüber",
    "c'est quoi, c'est quoi ça, c'est quoi comme musique, qu'est-ce que c'est, qu'est-ce que c'est que ça, qu'est-ce qui passe, qu'est-ce qui joue, qu'est-ce que j'écoute, quel est ça, quelle est ça, quel est le titre, comment ça s'appelle, ça s'appelle comment, comment s'appelle ça, qui est-ce, c'est qui, qui joue, qui joue ça, qui chante, qui chante ça, qui a écrit ça, qui a composé ça, qui a fait ça, c'est de qui, de qui est-ce, de qui est ça, qui est l'artiste, qui est le compositeur, dis-m'en plus, en savoir plus",
    "qué es, qué es esto, cuál es esta, qué suena, qué está sonando, qué estoy escuchando, cómo se llama, cómo se llama esto, quién es, quién es este, quién toca, quién toca esto, quién canta, quién canta esto, quién la hizo, quién lo hizo, quién hizo esto, quién la compuso, quién lo compuso, quién compuso esto, de quién es, de quién es esto, quién es el artista, quién es el compositor, cuéntame más, dime más",
    "o que é, o que é isso, que é isso, o que está tocando, o que tá tocando, que está tocando, que tá tocando, o que estou ouvindo, que música é, qual é isso, qual é a música, como se chama, como se chama isso, qual é o nome disso, qual o nome disso, quem é, quem é esse, quem está tocando, quem tá tocando, quem toca, quem toca isso, quem canta, quem canta isso, quem fez, quem fez isso, quem compôs, quem compôs isso, de quem é, de quem é isso, quem é o artista, quem é o compositor, conta mais, me conta mais, fala mais",
  ],
};

/** Any of these, as whole words. */
export const words = (s: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`, "gu");
/** Said beside it, these change nothing. */
const POLITE = words(
  "please|now|right now|at the moment|just|ok|okay|hey|oh|(?:can|could|would|will) you|let us|lets|" +
    "bitte|jetzt|mal|gerade|eben|(?:kannst|konntest|wurdest) du|mir|" +
    "sil (?:te|vous) plait|maintenant|en ce moment|(?:peux|pourrais) tu|tu (?:peux|pourrais)|vous pouvez|" +
    "por favor|ahora|ahora mismo|puedes|podrias|agora|(?:voce )?(?:pode|poderia)|" +
    "thanks|thank you|danke|merci|gracias|obrigad[oa]|" +
    "pls|plz|pretty please|if you can|if possible|bro|bruh|dude|yo|bitteschon|biddeschon|wenns geht|alter|digga|ey|" +
    "stp|svp|sil te plait|si possible|si tu peux|porfa|porfis|si puedes|tio|pf|pfv|faz favor|por gentileza|se puder|cara|mano",
);
/** What it is called: these are read over, wherever they stand. */
const THING =
  "songs?|tracks?|pieces?|tunes?|one|lied|stuck|titel|nummer|chanson|morceau|titre|piste|cancion|tema|pieza|pista|musica|cancao|faixa";
/** What is meant is what plays, however it is pointed at. */
const IT = words(
  `(?:this|that|the) (?:${THING}|music)|this|that|` +
    `(?:d(?:as|ie|er|en|em)|dies(?:e[nmrs]?)?) (?:${THING}|musik)|das|den|dem|die|der|es|dies(?:e[nmrs]?)?|` +
    `(?:cette|cet|ce|la|le) (?:${THING}|musique)|cette|ca|cela|` +
    `(?:est[ae]|es[ae]|la|el) (?:${THING})|est[aeo]|es[aeo]|` +
    `d?ess[ae] (?:${THING})|d?est[ae] (?:${THING})|[ao] (?:musica|cancao|faixa)|d?ess[ae]|d?isso|d?isto`,
);
const THINGS = words(THING);
/** These say how much, not what. */
const WEIGHT = words(
  "really|so|very|a lot|much|quite|absolutely|a (?:little )?bit|a little|sehr|wirklich|echt|total|richtig|ganz|gar|viel|" +
    "etwas|ein (?:klein(?:es)? )?(?:bisschen|wenig)|beaucoup|bien|vraiment|tres|trop|un (?:petit )?peu|" +
    "mucho|muchisimo|muy|realmente|un poc[oa]|un poquito|muit[oa]|mesmo|um pouc[oa]|um pouquinho",
);
/** "What's", "whats": typed without the mark as often as with it. */
const IS = words("(what|who|that|it|which)s");
const CEST = words("cest");
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
/** What is left of a sentence: small letters, no marks, no courtesy, and "it" for "this song". */
export const kernel = (text: string): string =>
  tidy(
    tidy(
      folded(text)
        .replace(/'/g, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .replace(IS, "$1 is")
        .replace(CEST, "ca est")
        .replace(POLITE, " "),
    )
      .replace(IT, " it ")
      .replace(THINGS, " "),
  ).replace(/\bit(?: it)+\b/g, "it");

const known = new Map<Lang, Map<string, Command>>();
function wordsIn(lang: Lang): Map<string, Command> {
  const had = known.get(lang);
  if (had) return had;
  const all = new Map<string, Command>();
  for (const [command, row] of Object.entries(WORDS) as [Command, (typeof WORDS)[Command]][])
    for (const said of (row[LANGS.indexOf(lang)] as string).split(",").map(kernel))
      if (said && !all.has(said)) all.set(said, command);
  known.set(lang, all);
  return all;
}

/** Everything a button is called in one language. */
export const commandWords = (lang: Lang): string[] =>
  Object.values(WORDS).map((row) => row[LANGS.indexOf(lang)] as string);

/** "Undo that", "stopp bitte", "I love this song": the button somebody means; null when more than that was said. */
export function commandIn(text: string, lang = "en"): Command | null {
  const whole = kernel(text);
  const own = langFrom(lang);
  // "too loud" before "loud", and the page's own language before the others
  for (const said of new Set([whole, tidy(whole.replace(WEIGHT, " "))]))
    for (const l of said ? [own, ...LANGS.filter((x) => x !== own)] : []) {
      const command = wordsIn(l).get(said);
      if (command) return command;
    }
  return null;
}
