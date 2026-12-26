/**
 * What a DJ does with a hand, said in words: "loop this", "play it backwards",
 * "build it up", "go over to the other one", "back ten seconds", "from the
 * middle". And of which record it is said: "the left one slower". What it does
 * to the sound ("under water", "no bass") is a `Touch`, and what should be put
 * on is a `Find`; both are read by `readSay` from what is left.
 */
import { kernel } from "./command.js";
import type { WayOver } from "./desk.js";
import { folded } from "./letters.js";
import { LANGS, langFrom, langOf, saidIn, type Lang } from "./said.js";

/** So many beats or bars, or a time. */
export type Length = { n: number; of: "beats" | "bars" | "seconds" };
export type DeckMove =
  /** `last`: what was just heard, rather than what comes. */
  | { do: "loop"; long?: Length; last?: true }
  | { do: "unloop" | "shorter" | "longer" }
  /** Over to the other record, or to one of the two, and how long that takes. */
  | { do: "go"; way?: WayOver; to?: 0 | 1; long?: Length }
  | { do: "both" }
  | { do: "ahead" | "behind"; by?: Length }
  /** Seconds from the beginning, or a place in the piece; "in" is after the introduction. */
  | { do: "place"; at: number | "in" | "best" | "middle" | "end" }
  | { do: "backwards" | "forwards" | "scratch" }
  /** More and more, and then it breaks loose; or that at once. */
  | { do: "build"; long?: Length }
  | { do: "drop" }
  /** The two made to go together. */
  | { do: "fit" }
  /** The bass changes places, or the drums do: one gives them up, the other gets them. */
  | { do: "swap" | "swapDrums" }
  /** Another beat under it than the one there is (`anotherGroove`). */
  | { do: "groove" }
  /** The desk goes on mixing by itself, or leaves it to the hands again. */
  | { do: "pilot" | "hands" }
  /** What is mixed is kept as a recording, from here on or until here. */
  | { do: "record" | "unrecord" }
  | { do: "fade"; long?: Length }
  /** Silent while it runs on, and back; this one alone, the other silent; the drums alone. */
  | { do: "mute" | "unmute" | "only" | "drums" }
  /** A voice or an instrument alone, or without it: only the drums of a finished recording can be taken out. */
  | { do: "apart" }
  /** Whatever goes on by itself ends here: a scratch, a build-up, a loop, a fade, a going-over. */
  | { do: "enough" };

type Name =
  | Exclude<DeckMove["do"], "go" | "place" | "ahead" | "behind">
  | "last"
  | "go"
  | "cut"
  | "echo"
  | "filter"
  | "spin"
  | "rise"
  | "left"
  | "right"
  | "ahead"
  | "behind"
  | "start"
  | "in"
  | "best"
  | "middle"
  | "end"
  | "at";

/**
 * One row for each, in five languages, in the shortest form a sentence has
 * (`kernel`: "it" is also "this song" and "the track"). # is a length ("four
 * bars"), @ a time in the piece ("1:30").
 */
const SAID: Record<Name, readonly [string, string, string, string, string]> = {
  loop: [
    "loop, loop it, loop on, loop here, loop this bit, loop this part, loop that bit, loop that part, make a loop, make it a loop, make a loop here, set a loop, put it in a loop, put it on loop, keep looping, hold this part, hold this bit, hold it here, repeat this part, repeat this bit, repeat that part, repeat that bit, round and round, go round and round, let it go round and round, make it go round and round, go in circles, let it go in circles, " +
      "loop #, loop it for #, loop for #, loop the next #, repeat #, repeat the next #, a loop of #, make a loop of #, a # loop, # loop, make a # loop",
    "loop, loopen, loop das, loope das, das loopen, loop an, loop hier, schleife, eine schleife, in schleife, als schleife, schleife an, in einer schleife, mach eine schleife, mach eine schleife daraus, mach daraus eine schleife, mach daraus einen loop, mach einen loop, mach einen loop daraus, wiederhole diese stelle, wiederhol diese stelle, wiederhole die stelle, diese stelle wiederholen, die stelle wiederholen, halte diese stelle, " +
      "loop #, loope #, # loopen, # wiederholen, wiederhole #, wiederhol #, schleife über #, schleife von #, eine schleife von #, loop über #, loop von #, ein loop von #, # loop, # schleife",
    "boucle, en boucle, mets en boucle, mets ça en boucle, mets-le en boucle, mets-la en boucle, passe en boucle, boucle ça, fais une boucle, fais une boucle ici, loop, répète ce passage, répète cette partie, " +
      "boucle #, boucle de #, boucle sur #, une boucle de #, fais une boucle de #, répète #, # en boucle",
    "bucle, en bucle, haz un bucle, haz un bucle aquí, ponlo en bucle, ponla en bucle, pon esto en bucle, loop, en loop, haz un loop, ponlo en loop, ponla en loop, pon esto en loop, repite esta parte, repite este trozo, repite este pedazo, " +
      "bucle de #, un bucle de #, haz un bucle de #, loop de #, un loop de #, haz un loop de #, repite #",
    "loop, em loop, faz um loop, faça um loop, faz um loop aqui, coloca em loop, coloca isso em loop, põe em loop, põe isso em loop, deixa em loop, bota em loop, bota isso em loop, repete essa parte, repete esta parte, repete esse trecho, repete este trecho, fica girando, fazer loop, " +
      "loop de #, um loop de #, faz um loop de #, faça um loop de #, repete #",
  ],
  last: [
    "loop the last #, loop last #, repeat the last #, repeat last #, the last # again, the last #, last #",
    "loop die letzten #, loope die letzten #, die letzten # loopen, wiederhole die letzten #, wiederhol die letzten #, die letzten # wiederholen, die letzten # nochmal, die letzten # noch mal, die letzten #",
    "boucle les dernières #, boucle sur les dernières #, boucle les derniers #, répète les dernières #, répète les derniers #, mets les dernières # en boucle, mets les derniers # en boucle, les dernières #, les derniers #, encore les dernières #",
    "repite los últimos #, repite las últimas #, bucle de los últimos #, haz un bucle de los últimos #, haz un bucle con los últimos #, loop de los últimos #, haz un loop de los últimos #, los últimos #, las últimas #",
    "repete os últimos #, repete as últimas #, loop dos últimos #, loop das últimas #, faz um loop dos últimos #, faz um loop das últimas #, os últimos #, as últimas #",
  ],
  unloop: [
    "stop the loop, stop looping, stop loop, end the loop, no loop, loop off, no more loop, no more looping, leave the loop, exit the loop, exit loop, out of the loop, get out of the loop, release the loop, let the loop go, unloop, let it run, let it run on",
    "loop aus, kein loop, kein loop mehr, loop stopp, loop stop, stopp den loop, stopp die schleife, beende den loop, loop beenden, schleife aus, keine schleife, keine schleife mehr, beende die schleife, schleife beenden, raus aus dem loop, raus aus der schleife, ohne loop, ohne schleife, lass es weiterlaufen, lass das weiterlaufen",
    "arrête la boucle, stop la boucle, plus de boucle, pas de boucle, sors de la boucle, fin de la boucle, sans boucle, sans la boucle, coupe la boucle, enlève la boucle, laisse continuer, arrête le loop",
    "para el bucle, quita el bucle, sin bucle, sin el bucle, fin del bucle, sal del bucle, termina el bucle, no más bucle, para el loop, quita el loop, sin loop, deja que siga",
    "para o loop, tira o loop, sem loop, sem o loop, fim do loop, sai do loop, acaba o loop, termina o loop, chega de loop, deixa rolar, deixa seguir",
  ],
  shorter: [
    "shorter loop, a shorter loop, half the loop, halve the loop, make the loop shorter, shorten the loop, loop shorter",
    "kürzerer loop, einen kürzeren loop, loop kürzer, mach den loop kürzer, loop halbieren, halbiere den loop, kürzere schleife, eine kürzere schleife, schleife kürzer, mach die schleife kürzer, halbiere die schleife",
    "boucle plus courte, une boucle plus courte, raccourcis la boucle, la boucle plus courte",
    "bucle más corto, un bucle más corto, acorta el bucle, el bucle más corto, loop más corto, un loop más corto",
    "loop mais curto, um loop mais curto, encurta o loop, o loop mais curto",
  ],
  longer: [
    "longer loop, a longer loop, double the loop, make the loop longer, lengthen the loop, loop longer",
    "längerer loop, einen längeren loop, loop länger, mach den loop länger, loop verdoppeln, verdopple den loop, längere schleife, eine längere schleife, schleife länger, mach die schleife länger, verdopple die schleife",
    "boucle plus longue, une boucle plus longue, allonge la boucle, rallonge la boucle, la boucle plus longue",
    "bucle más largo, un bucle más largo, alarga el bucle, el bucle más largo, loop más largo, un loop más largo",
    "loop mais longo, um loop mais longo, alonga o loop, aumenta o loop, o loop mais longo",
  ],
  go: [
    "mix in the next one, bring in the next one, blend in the next one, bring the next one in, mix the next one in, on to the next one, mix in the other, blend in the other, mix the other in, blend the other in, mix it in, blend it in, change to, switch to, move to, mix to, mix into, fade to, fade into, blend to, blend into, crossfade to, crossfade into, transition to, transition into, slide to, slide over, switch, go over, go across, go to the other, go over to the other, go over to the other side, go to the other side, go to the other record, switch to the other, change to the other, move to the other, move over to the other, change over, switch over, switch sides, switch records, the other, to the other, over to the other, mix over, mix over to the other, mix into the other, mix to the other, blend, blend over, blend into the other, blend to the other, crossfade, cross fade, crossfade to the other, crossfade into the other, crossfade it, fade over, fade over to the other, fade to the other, fade into the other, transition, make the transition, do the transition, transition to the other, transition into the other",
    "misch die nächste rein, misch das nächste rein, misch die nächste dazu, misch das nächste dazu, mix die nächste dazu, mix das nächste dazu, misch sie dazu, misch es dazu, misch ihn dazu, misch das dazu, misch sie rein, misch es rein, misch das rein, mix sie rein, mix es rein, blende sie ein, blende es ein, hol die nächste rein, misch den anderen rein, misch die andere rein, misch das andere rein, blende die andere ein, blende den anderen ein, geh über, geh zu, wechsel zu, wechsle zu, geh rüber, geh hinüber, rüber, rüber zum anderen, rüber zur anderen, geh zum anderen, geh zur anderen, geh zur anderen platte, wechsel, wechsle, wechseln, wechsel zum anderen, wechsle zum anderen, wechsel zur anderen, wechsle zur anderen, wechsel rüber, wechsle rüber, überblenden, blende über, blend über, blende rüber, blend rüber, zum anderen überblenden, blende zum anderen über, der andere, die andere, das andere, zum anderen, zur anderen, zur anderen platte, misch rüber, mix rüber, übergang, mach den übergang, mach einen übergang, crossfade",
    "mixe le suivant, mélange le suivant, mélange avec le suivant, fais entrer le suivant, amène le suivant, mixe-le, mixe-la, mélange-le, mélange-la, fais-le entrer, fais-la entrer, amène-le, amène-la, enchaîne avec le suivant, enchaîne sur le suivant, passe au suivant en fondu, passe sur, passe à, enchaîne sur, enchaîne avec, glisse vers, passe à l'autre, passer à l'autre, passe sur l'autre, va vers l'autre, va à l'autre, vers l'autre, à l'autre, l'autre, change de disque, passe à l'autre disque, fondu enchaîné, fais un fondu enchaîné, enchaîne, enchaîne avec l'autre, enchaîne sur l'autre, transition, fais la transition, fais une transition, glisse vers l'autre, mixe vers l'autre, crossfade",
    "mezcla la siguiente, mézclala, métela, mételo, mezcla esta, mete esta, mete la siguiente, mezcla el siguiente, entra con la siguiente, pasa a, pasa al, cambia a, cambia al, pasa al otro, pasa a la otra, pasa al otro lado, cambia al otro, cambia al otro disco, cambia a la otra pista, cambia al otro lado, cambia a la otra, cambia de disco, ve al otro, ve a la otra, el otro, la otra, al otro, a la otra, al otro disco, pasa al otro disco, transición, haz la transición, haz una transición, mezcla hacia el otro, mezcla con el otro, fundido cruzado, haz un fundido cruzado, crossfade",
    "mixa a próxima, mistura a próxima, mistura essa, mistura esta, mistura esse, mixa essa, mixa esta, mistura junto, coloca junto, entra com essa, entra com esta, entra com a próxima, mixa o próximo, passa para, passa pro, passa pra, muda para, muda pro, muda pra, passa para o outro, passa pro outro, passa para a outra, passa pra outra, passa para o outro lado, muda para o outro, muda para o outro disco, muda pro outro disco, vai para o outro disco, muda para o outro lado, muda pro outro, muda para a outra, muda pra outra, vai para o outro, vai pro outro, vai para a outra, vai pra outra, o outro, a outra, para o outro, pro outro, para a outra, pra outra, troca de disco, passa para o outro disco, transição, faz a transição, faz uma transição, mixa para o outro, mixa pro outro, crossfade",
  ],
  cut: [
    "cut to the other, cut over, cut over to the other, cut across, hard cut, make a hard cut, drop the other, drop the other in, drop in the other, slam in the other, slam the other in, throw the other in",
    "schneide rüber, schneid rüber, schnitt zum anderen, harter schnitt, hart rüber, hart zum anderen, cut zum anderen, cut",
    "coupe vers l'autre, coupe à l'autre, coupe franche, passe d'un coup à l'autre, lâche l'autre",
    "corta al otro, corta a la otra, corte, corte seco, corte directo, suelta el otro",
    "corta para o outro, corta pro outro, corta para a outra, corta pra outra, corte, corte seco, solta o outro",
  ],
  echo: [
    "echo out, go out with an echo, go over with an echo, go over with echo, leave with an echo, echo out to the other, go to the other with an echo",
    "mit echo raus, mit echo rüber, mit einem echo rüber, mit echo zum anderen, echo raus",
    "sors avec un écho, passe à l'autre avec un écho, passe à l'autre avec de l'écho, va vers l'autre avec un écho",
    "sal con eco, pasa al otro con eco, pasa al otro con un eco, cambia con eco",
    "sai com eco, passa para o outro com eco, passa pro outro com eco, muda com eco",
  ],
  filter: [
    "sweep over, sweep over to the other, filter over, filter into the other, go over with a filter, go over with a sweep, go over with a filter sweep",
    "mit filter rüber, mit dem filter rüber, mit einem filter rüber, filter rüber, mit filter zum anderen",
    "passe à l'autre avec un filtre, passe à l'autre avec le filtre, va vers l'autre avec un filtre",
    "pasa al otro con un filtro, pasa al otro con filtro, cambia con un filtro",
    "passa para o outro com um filtro, passa pro outro com um filtro, passa para o outro com filtro, muda com filtro",
  ],
  spin: [
    "spin back, spin it back, spinback, spin back into the other, do a spinback, throw it back, spin it out, backspin",
    "spinback, dreh zurück, dreh die platte zurück, zurückdrehen, die platte zurückdrehen, mit spinback rüber, wirf die platte zurück, backspin",
    "spinback, fais un spinback, fais tourner en arrière, backspin",
    "spinback, haz un spinback, gíralo hacia atrás, backspin",
    "spinback, faz um spinback, gira para trás, gira pra trás, backspin",
  ],
  rise: [
    "build up to the other, build up into the other, build it up and drop the other, build it up and go over, build it up to the other, build up and go over, build up and go to the other, build up and drop the other",
    "bau auf und geh rüber, bau es auf und geh rüber, aufbauen und rüber, mit steigerung rüber",
    "fais monter et passe à l'autre, monte et passe à l'autre",
    "sube la tensión y pasa al otro, haz una subida y pasa al otro",
    "aumenta a tensão e passa para o outro, faz uma subida e passa para o outro, faz uma subida e passa pro outro",
  ],
  left: [
    "fade to the left, crossfade to the left, slide to the left, go to the left, go over to the left, go left, over to the left, switch to the left, mix to the left",
    "nach links, geh nach links, rüber nach links, wechsel nach links, wechsle nach links, blende nach links, zum linken, zur linken, geh zur linken, geh zum linken",
    "vers la gauche, va à gauche, passe à gauche, glisse vers la gauche, passe à celui de gauche",
    "hacia la izquierda, ve a la izquierda, pasa a la izquierda, pasa al de la izquierda",
    "para a esquerda, pra esquerda, vai para a esquerda, vai pra esquerda, passa para a esquerda, passa pra esquerda, passa para o da esquerda",
  ],
  right: [
    "fade to the right, crossfade to the right, slide to the right, go to the right, go over to the right, go right, over to the right, switch to the right, mix to the right",
    "nach rechts, geh nach rechts, rüber nach rechts, wechsel nach rechts, wechsle nach rechts, blende nach rechts, zum rechten, zur rechten, geh zur rechten, geh zum rechten",
    "vers la droite, va à droite, passe à droite, glisse vers la droite, passe à celui de droite",
    "hacia la derecha, ve a la derecha, pasa a la derecha, pasa al de la derecha",
    "para a direita, pra direita, vai para a direita, vai pra direita, passa para a direita, passa pra direita, passa para o da direita",
  ],
  both: [
    "bring the other back, bring the other back in, let the other in, start the other too, play the other too, play the other as well, have both, both, both together, both at once, both at the same time, play both, play them both, play them together, play both together, let me hear both, hear both, bring in the other, bring the other in, add the other, mix them, mix both, mix them together, mix both together, the two together",
    "hol den anderen zurück, hol die andere zurück, hol das andere zurück, spiel den anderen dazu, spiel die andere dazu, spiel das andere dazu, start die andere dazu, beide, beide zusammen, beide gleichzeitig, beide auf einmal, beide an, spiel beide, spiel beide zusammen, spiel sie zusammen, hol den anderen dazu, hol die andere dazu, hol das andere dazu, den anderen dazu, die andere dazu, misch beide, misch die beiden, misch sie, mix beide, beide mischen, lass beide laufen",
    "ramène l'autre, joue l'autre aussi, lance l'autre aussi, remets l'autre, les deux, les deux ensemble, les deux à la fois, les deux en même temps, joue les deux, joue les deux ensemble, mets les deux, ajoute l'autre, fais entrer l'autre, mélange les deux, mixe les deux",
    "vuelve a traer el otro, toca también el otro, pon también el otro, pon el otro también, los dos, las dos, los dos juntos, las dos juntas, los dos a la vez, las dos a la vez, toca los dos, toca las dos, pon los dos, pon las dos, mezcla los dos, mezcla las dos, ambos, ambas, mete el otro, añade el otro, trae el otro",
    "traz o outro de volta, traz a outra de volta, toca o outro também, toca a outra também, os dois, as duas, os dois juntos, as duas juntas, os dois ao mesmo tempo, as duas ao mesmo tempo, toca os dois, toca as duas, mistura os dois, mistura as duas, mixa os dois, mixa as duas, ambos, ambas, traz o outro, traz a outra, coloca o outro junto",
  ],
  ahead: [
    "jump ahead, skip ahead, skip ahead a bit, jump ahead a bit, go ahead a bit, jump forward, skip forward, fast forward, go forward, move forward, further, a bit further, a little further, ahead, a bit ahead, further on, " +
      "jump #, jump ahead #, jump forward #, jump forward by #, skip #, skip ahead #, skip forward #, skip the next #, fast forward #, forward #, go forward #, # forward, # ahead, # further, # on",
    "vorspulen, spul vor, spring vor, geh vor, weiter vor, ein stück weiter, ein bisschen weiter, etwas weiter, weiter hinten, ein stück vor, " +
      "# vor, # weiter, # vorspulen, spring # vor, spring # weiter, spul # vor, geh # vor, überspringe #, überspring #, # überspringen",
    "avance rapide, avance un peu, avance, plus loin, un peu plus loin, " +
      "avance de #, avance #, saute #, # plus loin, # en avant, avance rapide de #",
    "adelanta, adelanta un poco, avanza, avanza un poco, más adelante, un poco más adelante, " +
      "adelanta #, avanza #, salta #, sáltate #, # adelante, # hacia adelante, # más adelante",
    "adianta, adianta um pouco, avança um pouco, mais à frente, um pouco mais à frente, mais para frente, mais pra frente, " +
      "avança #, adianta #, pula #, # para frente, # pra frente, # para a frente, # à frente",
  ],
  behind: [
    "jump back, skip back, jump backwards, rewind, rewind it, rewind a bit, go back a bit, go back a little, a bit back, a little back, back a bit, back a little, " +
      "back #, go back #, jump back #, jump back by #, skip back #, rewind #, # back, # earlier",
    "zurückspulen, spul zurück, spring zurück, ein bisschen zurück, etwas zurück, " +
      "# zurück, spring # zurück, spul # zurück, geh # zurück, # zurückspulen",
    "recule, recule un peu, reviens un peu en arrière, un peu en arrière, retour rapide, rembobine, rembobine un peu, " +
      "recule de #, recule #, reviens de #, reviens # en arrière, reviens en arrière de #, # en arrière, rembobine de #",
    "retrocede, retrocede un poco, un poco atrás, un poco hacia atrás, un poco más atrás, vuelve un poco atrás, rebobina, rebobina un poco, " +
      "retrocede #, vuelve # atrás, vuelve atrás #, # atrás, # hacia atrás, rebobina #",
    "retrocede, retrocede um pouco, volta um pouco, um pouco para trás, um pouco pra trás, um pouco atrás, rebobina, rebobina um pouco, " +
      "volta #, retrocede #, # para trás, # pra trás, # atrás, rebobina #",
  ],
  start: [
    "the intro, play the intro, play the intro again, the intro again, back to the intro, go to the intro, go to the start, go to the beginning, jump to the start, jump to the beginning",
    "das intro, spiel das intro, nochmal das intro, das intro nochmal, zurück zum intro, zum intro, geh zum anfang, spring zum anfang, zurück an den anfang",
    "l'intro, joue l'intro, encore l'intro, retour à l'intro, reviens à l'intro, va au début, retourne au début",
    "la intro, toca la intro, otra vez la intro, vuelve a la intro, ve al principio, ve al inicio",
    "a intro, toca a intro, a intro de novo, volta para a intro, volta pra intro, vai para o começo, vai pro começo, vai para o início",
  ],
  in: [
    "skip the intro, skip intro, jump over the intro, past the intro, jump past the intro, go past the intro, after the intro, jump to after the intro, skip the introduction, skip the beginning, skip the start, where the beat starts, where the beat comes in, when the beat comes in, go to where the beat comes in, jump to where the beat starts, jump to where it starts, get to the point",
    "intro überspringen, das intro überspringen, überspring das intro, überspringe das intro, nach dem intro, spring hinter das intro, hinter das intro, anfang überspringen, den anfang überspringen, überspring den anfang, überspringe den anfang, wo der beat kommt, wo der beat einsetzt, bis der beat kommt, spring dahin wo der beat kommt",
    "passe l'intro, saute l'intro, après l'intro, va après l'intro, passe l'introduction, saute l'introduction, saute le début, passe le début, là où le beat arrive, quand le beat arrive",
    "salta la intro, sáltate la intro, pasa la intro, después de la intro, salta la introducción, sáltate la introducción, salta el principio, sáltate el principio, donde entra el ritmo, donde entra el beat, cuando entra el ritmo",
    "pula a intro, pular a intro, depois da intro, pula a introdução, pula o começo, pula o início, onde entra a batida, quando entra a batida, onde entra o beat",
  ],
  mute: [
    "mute, mute it, silence it, no sound, make it silent, turn it down to zero, volume to zero, level to zero, take it out for a moment, cut the sound",
    "stumm, stumm schalten, stummschalten, schalte das stumm, schalt das stumm, mach das stumm, mach es stumm, auf stumm, mute, muten, kein ton, ton weg, ton aus",
    "muet, mets en sourdine, mets-le en sourdine, mets-la en sourdine, en sourdine, coupe le son, enlève le son, sans son, mute, silencieux",
    "silencia, siléncialo, silénciala, silenciar, sin sonido, quita el sonido, quítale el sonido, en silencio, mute, mutea, mutéalo",
    "silencia, silencie, silenciar, muta, mutar, muta isso, deixa mudo, no mudo, mudo, sem som, tira o som, corta o som, mute",
  ],
  unmute: [
    "unmute, unmute it, un-mute, un-mute it, un mute, sound on, sound back, sound back on, bring it back, bring it back in, bring it back up, volume back, volume back up",
    "nicht mehr stumm, stumm aus, ton an, ton wieder an, ton zurück, hol das zurück, hol es zurück, bring das zurück, wieder laut, unmute, lass das wieder hören",
    "remets le son, rends le son, le son revient, ramène-le, ramène-la, fais-le revenir, fais-la revenir, unmute",
    "devuelve el sonido, activa el sonido, con sonido, tráelo de vuelta, tráela de vuelta, que vuelva a sonar, quita el silencio, unmute",
    "volta o som, traz o som de volta, com som, ativa o som, traz de volta, traz isso de volta, tira do mudo, desmuta, unmute",
  ],
  only: [
    "solo, solo it, only it, just it, only this one, just this one",
    "solo, nur das, nur das hier, nur dieses, nur dieses hier, nur diese, nur diese hier",
    "solo, seulement celui-ci, seulement celle-ci, juste celui-ci, juste celle-ci, que celui-ci, que celle-ci, rien que celui-ci",
    "solo, solo este, solo esta, solo esto, solamente este, solamente esta",
    "solo, só este, só esta, só esse, só essa, só isso, somente este, somente esta, apenas este, apenas esta",
  ],
  drums: [
    "only the drums, just the drums, solo the drums, drums only, take out everything but the drums, take out everything except the drums, take everything out but the drums, take everything out except the drums, remove everything but the drums, remove everything except the drums, mute everything but the drums, mute everything except the drums, cut everything but the drums, cut everything except the drums, everything out but the drums, only the beat, just the beat, beat only, only the percussion, drum solo, a drum solo, drum break, a drum break",
    "nur das schlagzeug, nur schlagzeug, nur die drums, nimm alles raus ausser den drums, nimm alles raus ausser dem schlagzeug, nimm alles weg ausser den drums, nimm alles weg ausser dem schlagzeug, alles weg ausser den drums, alles weg ausser dem schlagzeug, alles stumm ausser den drums, alles stumm ausser dem schlagzeug, nur drums, nur der beat, nur beat, nur den beat, nur die trommeln, schlagzeugsolo, trommelsolo, drum solo, drum break",
    "seulement la batterie, que la batterie, juste la batterie, enlève tout sauf la batterie, coupe tout sauf la batterie, retire tout sauf la batterie, supprime tout sauf la batterie, rien que la batterie, seulement le beat, que le beat, juste le beat, solo de batterie",
    "solo la batería, quita todo menos la batería, saca todo menos la batería, elimina todo menos la batería, silencia todo menos la batería, solo el ritmo, solo el beat, solamente la batería, solo los tambores, solo de batería",
    "só a bateria, tira tudo menos a bateria, remove tudo menos a bateria, corta tudo menos a bateria, silencia tudo menos a bateria, só a batida, só o beat, somente a bateria, apenas a bateria, só os tambores, solo de bateria",
  ],
  swap: [
    "swap the bass, swap bass, swap the basses, swap basses, bass swap, a bass swap, do a bass swap, switch the bass, switch the basses, exchange the bass, exchange the basses, swap the lows, trade the bass, give the bass to the other",
    "bass tauschen, bässe tauschen, die bässe tauschen, den bass tauschen, tausch den bass, tausche den bass, tausch die bässe, tausche die bässe, bass wechseln, bässe wechseln, wechsle den bass, wechsle die bässe, basswechsel, basstausch, gib der anderen den bass",
    "échange les basses, échange la basse, échanger les basses, inverse les basses, inverse la basse, permute les basses, passe la basse à l'autre, passe les basses à l'autre",
    "intercambia los bajos, intercambia el bajo, intercambia los graves, cambia los bajos, cambia los graves, pasa el bajo al otro, pasa los graves al otro",
    "troca os graves, troca o grave, troca o baixo, troca os baixos, passa o grave para o outro, passa o grave pro outro, passa os graves para o outro",
  ],
  swapDrums: [
    "swap the drums, swap drums, swap the beats, swap beats, drum swap, a drum swap, do a drum swap, exchange the drums, exchange the beats, trade the drums, trade drums, give the drums to the other, give the drums to the other one, give the other one the drums",
    "drums tauschen, die drums tauschen, tausch die drums, tausche die drums, schlagzeug tauschen, das schlagzeug tauschen, tausch das schlagzeug, tausche das schlagzeug, beats tauschen, die beats tauschen, tausch die beats, tausche die beats, gib der anderen die drums, gib der anderen das schlagzeug",
    "échange les batteries, échange la batterie, échanger les batteries, échange les drums, échange les beats, inverse les batteries, inverse les beats, permute les batteries, passe la batterie à l'autre",
    "intercambia las baterías, intercambia la batería, intercambia los beats, intercambia los ritmos, cambia las baterías, pasa la batería al otro, pasa la batería a la otra",
    "troca as baterias, trocar as baterias, inverte as baterias, troca os beats, troca as batidas, passa a bateria para o outro, passa a bateria pro outro, passa a bateria para a outra",
  ],
  best: [
    "the best part, best part, from the best part, start at the best part, start from the best part, only the best part, just the best part, play the best part, play it from the best part, go to the best part, jump to the best part, skip to the best part, the good part, go to the good part, skip to the good part, the best bit, go to the best bit, skip to the best bit, the highlight, go to the highlight, jump to the highlight, the climax, go to the climax, jump to the climax, skip to the climax, the peak, go to the peak, the chorus, play the chorus, go to the chorus, jump to the chorus, skip to the chorus, go to the drop, jump to the drop, skip to the drop",
    "die beste stelle, ab der besten stelle, von der besten stelle an, fang bei der besten stelle an, nur die beste stelle, ab der schönsten stelle, nur die schönste stelle, ab dem refrain, ab dem drop, zur besten stelle, spiel die beste stelle, spring zur besten stelle, geh zur besten stelle, die schönste stelle, zur schönsten stelle, spring zur schönsten stelle, geh zur schönsten stelle, der höhepunkt, zum höhepunkt, spring zum höhepunkt, geh zum höhepunkt, der refrain, spiel den refrain, zum refrain, spring zum refrain, geh zum refrain, zum drop, spring zum drop",
    "le meilleur passage, à partir du meilleur passage, commence au meilleur passage, seulement le meilleur passage, juste le meilleur passage, à partir du refrain, joue le meilleur passage, au meilleur passage, va au meilleur passage, saute au meilleur passage, le meilleur moment, au meilleur moment, va au meilleur moment, le point culminant, au point culminant, va au point culminant, le refrain, joue le refrain, au refrain, va au refrain, saute au refrain, au drop, va au drop, saute au drop",
    "la mejor parte, desde la mejor parte, empieza por la mejor parte, empieza en la mejor parte, solo la mejor parte, desde el estribillo, pon la mejor parte, a la mejor parte, ve a la mejor parte, salta a la mejor parte, el mejor momento, ve al mejor momento, el clímax, al clímax, ve al clímax, el estribillo, pon el estribillo, al estribillo, ve al estribillo, salta al estribillo, ve al drop, salta al drop",
    "a melhor parte, da melhor parte, a partir da melhor parte, começa na melhor parte, começa pela melhor parte, só a melhor parte, a partir do refrão, do refrão, toca a melhor parte, vai para a melhor parte, vai pra melhor parte, pula para a melhor parte, pula pra melhor parte, o melhor momento, vai para o melhor momento, vai pro melhor momento, o clímax, vai para o clímax, vai pro clímax, o refrão, toca o refrão, vai para o refrão, vai pro refrão, pula para o refrão, pula pro refrão, vai pro drop, pula pro drop",
  ],
  middle: [
    "the middle, from the middle, in the middle, start from the middle, start in the middle, play it from the middle, play from the middle, go to the middle, jump to the middle, skip to the middle, halfway, go halfway, half way through, start half way through",
    "die mitte, von der mitte, ab der mitte, in die mitte, zur mitte, spiel das ab der mitte, spiel ab der mitte, spring in die mitte, spring zur mitte, geh in die mitte, geh zur mitte, fang in der mitte an, beginne in der mitte",
    "le milieu, au milieu, du milieu, depuis le milieu, à partir du milieu, va au milieu, saute au milieu, commence au milieu, joue à partir du milieu",
    "la mitad, a la mitad, desde la mitad, ve a la mitad, salta a la mitad, empieza por la mitad, empieza en la mitad, al medio, desde el medio, en el medio",
    "o meio, do meio, no meio, desde o meio, a partir do meio, vai para o meio, vai pro meio, pula para o meio, pula pro meio, começa do meio, começa no meio, toca do meio",
  ],
  end: [
    "the end, to the end, go to the end, jump to the end, skip to the end, the ending, play the ending, play the end, how does it end",
    "das ende, zum ende, ans ende, geh zum ende, geh ans ende, spring zum ende, spring ans ende, spiel das ende, der schluss, zum schluss, spiel den schluss, wie endet das, wie hört das auf",
    "la fin, à la fin, va à la fin, saute à la fin, joue la fin, comment ça finit, comment ça se termine",
    "el final, al final, ve al final, salta al final, pon el final, cómo termina, cómo acaba",
    "o final, o fim, para o final, para o fim, pro final, pro fim, vai para o final, vai pro final, vai para o fim, vai pro fim, pula para o final, pula pro final, toca o final, como termina, como acaba",
  ],
  at: [
    "@, to @, go to @, jump to @, skip to @, from @, at @, play from @, play it from @, start at @, start from @, start it at @, start it from @",
    "@, zu @, geh zu @, spring zu @, spring auf @, ab @, bei @, von @, spiel ab @, spiel das ab @, spiel das von @, spiel von @, starte bei @, starte ab @, fang bei @ an",
    "@, à @, à la @, va à @, va à la @, saute à @, saute à la @, à partir de la @, depuis la @, à partir de @, depuis @, joue à partir de @, commence à @, démarre à @",
    "@, a @, al @, ve a @, ve al @, salta a @, salta al @, desde el @, a partir del @, desde @, a partir de @, empieza en @, empieza desde @, pon desde @",
    "@, em @, no @, para @, para o @, vai para @, vai para o @, vai pro @, pula para o @, pula pro @, a partir do @, vai pra @, vai em @, pula para @, pula pra @, desde @, a partir de @, começa em @, começa a partir de @, toca a partir de @",
  ],
  backwards: [
    "backwards, backward, play it backwards, play backwards, run it backwards, make it go backwards, in reverse, reverse, reverse it, play it in reverse, the other way round, the other way around, turn it around",
    "rückwärts, spiel das rückwärts, spiel rückwärts, das rückwärts, lass das rückwärts laufen, rückwärts spielen, rückwärts abspielen, das rückwärts abspielen, andersrum, andersherum, umgekehrt, umdrehen, das umdrehen, alles umdrehen, dreh das um, dreh alles um, falsch herum, verkehrt herum",
    "à l'envers, joue ça à l'envers, joue-le à l'envers, joue à l'envers, mets ça à l'envers, mets-le à l'envers, passe ça à l'envers, inverse, inverse ça, inverse tout, retourne ça, en marche arrière",
    "al revés, ponlo al revés, ponla al revés, tócalo al revés, tócala al revés, toca al revés, reproduce al revés, reprodúcelo al revés, en reversa, invierte, inviértelo, invierte todo, dale la vuelta",
    "ao contrário, toca ao contrário, toca isso ao contrário, põe ao contrário, de trás para frente, de trás pra frente, de trás para a frente, toca isso de trás para frente, toca isso de trás pra frente, toca de trás para frente, toca de trás pra frente, invertido, inverte, inverte tudo, em reverso",
  ],
  forwards: [
    "forwards, forwards again, play it forwards, play forwards, not backwards, no longer backwards, the right way round, the right way around",
    "vorwärts, wieder vorwärts, spiel das vorwärts, spiel das wieder vorwärts, nicht rückwärts, nicht mehr rückwärts, richtig herum, wieder richtig herum, richtigrum",
    "à l'endroit, remets à l'endroit, remets-le à l'endroit, remets-la à l'endroit, remets ça à l'endroit, joue à l'endroit, plus à l'envers, pas à l'envers",
    "al derecho, ponlo al derecho, otra vez al derecho, ya no al revés, no al revés",
    "no sentido normal, no sentido certo, para frente de novo, pra frente de novo, não ao contrário, na direção certa",
  ],
  scratch: [
    "scratch, scratch it, do a scratch, make a scratch, scratching, scratch the record, some scratching, add a scratch",
    "scratch, scratchen, scratche, scratch das, scratche das, mach einen scratch, scratch die platte, kratz",
    "scratch, scratche, scratcher, scratche ça, fais un scratch, scratche le disque, scratcher le disque, faire un scratch",
    "scratch, haz un scratch, haz scratch, scratchea, rasca, rasca el disco, scratchear, rascar, hacer scratch",
    "scratch, faz um scratch, faz scratch, dá um scratch, arranha, arranha o disco, scratchar, arranhar, fazer scratch, fazer um scratch",
  ],
  build: [
    "build, build it up, build up, a build up, buildup, do a build up, make a build up, add a build up, build up the tension, build the tension, build tension, tension, more tension, raise the tension, riser, a riser, add a riser, build it up and drop it, build up and drop, build it up and drop, build up then drop, make it rise, get ready for the drop, " +
      "build up for #, build it up for #, a # build up, # build up",
    "aufbauen, bau auf, bau das auf, bau es auf, bau spannung auf, spannung aufbauen, spannung, mehr spannung, steigern, steigere das, steigerung, eine steigerung, mach eine steigerung, build up, buildup, mach einen build up, mach einen aufbau, " +
      "bau # auf, # aufbauen, steigerung über #",
    "fais monter, fais monter la tension, monte la tension, plus de tension, de la tension, montée, une montée, fais une montée, build up, fais un build up, " +
      "une montée de #, fais une montée de #, fais monter pendant #",
    "haz una subida, una subida, sube la tensión, más tensión, crea tensión, tensión, que suba, build up, haz un build up, " +
      "una subida de #, haz una subida de #",
    "faz uma subida, uma subida, aumenta a tensão, mais tensão, cria tensão, tensão, build up, faz um build up, " +
      "uma subida de #, faz uma subida de #",
  ],
  drop: [
    "drop, drop it, drop it now, drop it in, drop this in, drop this one in, drop it in now, slam it in, throw it in, the drop, do a drop, make a drop, add a drop, make it drop, let it drop, now drop, now drop it, let it kick in",
    "drop, hau sie rein, hau es rein, hau ihn rein, hau das rein, hau rein, wirf sie rein, wirf es rein, schmeiß sie rein, schmeiß es rein, mach einen drop, ein drop, einen drop, droppen, lass es droppen, lass das droppen, drop das",
    "drop, lance-le d'un coup, lance-la d'un coup, balance-le, balance-la, envoie-le, envoie-la, un drop, fais un drop, lâche le drop, lâche tout, fais tomber le drop",
    "drop, un drop, haz un drop, suelta el drop, suéltalo, suéltala, suelta esta, métela de golpe, mételo de golpe, lánzala, lánzalo",
    "drop, um drop, faz um drop, solta o drop, solta, solta essa, solta esta, solta esse, joga essa, joga esta, manda essa",
  ],
  fit: [
    "same key please, put them in the same key, put it in the same key, put both in the same key, make them the same key, make both the same key, make them the same speed, make both the same speed, make it the same speed, make them the same tempo, make both the same tempo, make it the same tempo, match their speed, match their tempo, match their keys, harmonic mix, harmonic mixing, mix in key, key match, get them in time, get them in sync, in sync, lock them, lock them together, lock the beats, make them fit, make it fit, make it fit better, make them fit better, make them match, make it match, match them, match it, match the other, match the beat, match the beats, match beats, match the speed, match the speeds, match the tempo, match the key, match the keys, match the notes, match the pitch, beatmatch, beat match, beat matching, sync, sync it, sync them, sync up, sync the beats, synchronize, synchronise, same speed, the same speed, same tempo, the same tempo, same key, the same key, in step, in tune, in time, tune it, tune them, bring them together, bring them in step, line them up, line up the beats, align them, align the beats, make them go together, make it go with the other, make them work together",
    "bring sie in die gleiche tonart, in die gleiche tonart, in der gleichen tonart, selbe tonart, die selbe tonart, dieselbe tonart, selbes tempo, dasselbe tempo, gleich schnell, beide gleich schnell, mach beide gleich schnell, mach sie gleich schnell, in den takt, bring sie in den takt, harmonisch mischen, mach sie passend, mach das passend, passend machen, pass das an, pass sie an, anpassen, mach dass das passt, mach dass sie passen, besser anpassen, gleiches tempo, das gleiche tempo, gleiche geschwindigkeit, die gleiche geschwindigkeit, gleiche tonart, die gleiche tonart, im gleichen takt, im takt, sync, synchronisieren, synchronisiere sie, synchronisiere das, takt angleichen, tempo angleichen, tonart angleichen, gleich das tempo an, gleich die tonart an, stimm sie ab, stimme sie ab, bring sie zusammen, beatmatching",
    "mets-les dans la même tonalité, dans la même tonalité, mets-les à la même vitesse, à la même vitesse, au même tempo, mets-les au même tempo, mets-les en rythme, mixage harmonique, cale les beats, accorde-les, accorde-le, accorde-la, synchronise, synchronise-les, synchronise-le, synchroniser, cale-les, cale-le, cale le tempo, cale les tempos, même tempo, le même tempo, même vitesse, la même vitesse, même tonalité, la même tonalité, même rythme, le même rythme, adapte-le, adapte-les, fais que ça colle, fais en sorte que ça colle, fais-les correspondre, fais-les aller ensemble, en rythme",
    "ponlos en la misma tonalidad, en la misma tonalidad, ponlos a la misma velocidad, a la misma velocidad, al mismo tempo, ponlos al mismo tempo, a tiempo, mezcla armónica, haz que encajen, haz que encaje, haz que encaje mejor, haz que encajen mejor, que encajen, sincroniza, sincronízalos, sincronízalas, sincronízalo, sincronizar, ajústalos, ajústalo, ajústalas, cuádralos, cuadra el ritmo, cuadra los ritmos, mismo tempo, el mismo tempo, misma velocidad, la misma velocidad, misma tonalidad, la misma tonalidad, mismo ritmo, el mismo ritmo",
    "deixa no mesmo tom, no mesmo tom, coloca no mesmo tom, na mesma velocidade, deixa na mesma velocidade, no mesmo tempo, mesma tonalidade, na mesma tonalidade, mixagem harmônica, faz combinar, faz combinarem, faz eles combinarem, faz elas combinarem, faz encaixar, faz eles encaixarem, sincroniza, sincroniza eles, sincroniza os dois, sincronizar, ajusta, ajusta os dois, alinha, alinha os dois, alinha as batidas, mesmo tempo, o mesmo tempo, mesma velocidade, a mesma velocidade, mesmo tom, o mesmo tom, mesmo ritmo, o mesmo ritmo",
  ],
  fade: [
    "fade out, fade it out, fade the music out, fade, fade away, let it fade, let it fade out, fade to silence, fade to nothing",
    "ausblenden, das ausblenden, blende aus, blend aus, blende das aus, blend das aus, ausklingen lassen, lass das ausklingen, lass es ausklingen, ausfaden, fade out, langsam ausgehen lassen",
    "fondu, un fondu, fais un fondu, fondu de sortie, fondu au silence, fade out, fais un fade out, termine en douceur, finis en douceur, éteins doucement, coupe doucement",
    "desvanece, desvanécelo, desvanécela, que se desvanezca, fundido, haz un fundido, fundido de salida, fade out, haz un fade out, termina suavemente, acaba suavemente, apaga poco a poco",
    "fade out, faz um fade out, termina suavemente, acaba suavemente, vai sumindo, vai diminuindo até sumir, desliga aos poucos, some aos poucos",
  ],
  groove: [
    "another beat, the drums are boring, these drums are boring, the beat is boring, this beat is boring, boring drums, boring beat, a different beat, different beat, a new beat, new beat, other beat, next beat, another groove, a different groove, next groove, new groove, another rhythm, a different rhythm, another drum beat, other drums, different drums, new drums, another drum pattern, another drum loop, change the beat, change the drums, change the groove, change the rhythm, change beat, change drums, switch the beat, switch the drums, switch the groove, switch up the beat, swap the beat, try another beat, give me another beat, put another beat under it, put another beat on it",
    "anderer beat, das schlagzeug ist langweilig, der beat ist langweilig, langweiliges schlagzeug, langweiliger beat, ein anderer beat, einen anderen beat, neuer beat, ein neuer beat, einen neuen beat, nächster beat, anderer groove, einen anderen groove, neuer groove, anderer rhythmus, einen anderen rhythmus, ein anderer rhythmus, anderes schlagzeug, ein anderes schlagzeug, neues schlagzeug, andere drums, neue drums, andere trommeln, wechsle den beat, wechsel den beat, tausch den beat, tausch den beat aus, tausch das schlagzeug aus, ändere den beat, mach einen anderen beat, leg einen anderen beat drunter, probier einen anderen beat",
    "un autre beat, la batterie est ennuyeuse, le beat est ennuyeux, le rythme est ennuyeux, autre beat, un nouveau beat, nouveau beat, un beat différent, beat suivant, un autre rythme, autre rythme, un nouveau rythme, un rythme différent, un autre groove, une autre batterie, autre batterie, une nouvelle batterie, d'autres percussions, change le beat, change de beat, change le rythme, change de rythme, change la batterie, change de batterie, change les percussions, mets un autre beat, mets un autre rythme, mets une autre batterie, essaie un autre beat",
    "otro beat, la batería es aburrida, el beat es aburrido, el ritmo es aburrido, un beat distinto, un beat diferente, un beat nuevo, siguiente beat, otro ritmo, un ritmo distinto, un ritmo diferente, un ritmo nuevo, otra batería, una batería distinta, una batería diferente, otra percusión, otro groove, cambia el beat, cambia de beat, cambia el ritmo, cambia de ritmo, cambia la batería, cambia de batería, cambia la percusión, pon otro beat, pon otro ritmo, pon otra batería, prueba otro beat, ponle otro ritmo",
    "outro beat, a bateria é chata, a bateria é sem graça, o beat é chato, a batida é chata, um beat diferente, um beat novo, próximo beat, outro ritmo, um ritmo diferente, um ritmo novo, outra batida, uma batida diferente, uma batida nova, próxima batida, outra bateria, uma bateria diferente, outra percussão, outro groove, muda o beat, muda a batida, muda o ritmo, muda a bateria, troca o beat, troca a batida, troca o ritmo, troca a bateria, bota outro beat, bota outra batida, coloca outro beat, coloca outra batida, tenta outro beat",
  ],
  pilot: [
    "mix by itself, mix by yourself, mix on your own, mix it for me, mix for me, you mix, you be the dj, be the dj, be my dj, dj for me, you dj, play dj, autopilot, autopilot on, automatic mix, automix, auto mix, take over, you take over, keep mixing, go on mixing",
    "misch von allein, misch allein, misch selbst, misch du, misch für mich, misch von selbst, mix von allein, mix selbst, mix du, mix für mich, sei der dj, sei du der dj, sei mein dj, spiel dj, mach du den dj, du bist der dj, autopilot, autopilot an, automatisch mischen, automix, übernimm, übernimm du, misch weiter",
    "mixe tout seul, mixe toi-même, mixe pour moi, mixe à ma place, fais le dj, sois le dj, sois mon dj, joue au dj, pilote automatique, mode automatique, mix automatique, automix, prends la main, prends le relais, à toi de mixer, continue à mixer",
    "mezcla solo, mezcla sola, mezcla tú, mezcla por mí, sé el dj, sé mi dj, haz de dj, haz tú de dj, piloto automático, modo automático, mezcla automática, automix, toma el control, encárgate tú, sigue mezclando",
    "mixa sozinho, mixa sozinha, mixa você, mixa por mim, mixa pra mim, seja o dj, seja meu dj, faz o dj, faz você o dj, vira o dj, piloto automático, modo automático, mix automático, mixagem automática, automix, assume, assume você, continua mixando",
  ],
  hands: [
    "i mix myself, let me mix, i'll mix, i will mix, i want to mix, i want to mix myself, my turn, i take over, i'll take over, let me take over, let me do it, hands off, autopilot off, stop the autopilot, stop mixing, stop mixing by itself, manual, manual mode",
    "ich mische selbst, lass mich mischen, ich mische, ich mixe selbst, lass mich mixen, ich will selbst mischen, ich bin dran, ich übernehme, ich übernehme wieder, lass mich ran, lass mich machen, hände weg, autopilot aus, autopilot stopp, hör auf zu mischen, manuell",
    "je mixe moi-même, laisse-moi mixer, je mixe, je veux mixer, je veux mixer moi-même, à moi, à mon tour, je reprends la main, je prends la main, je reprends, laisse-moi faire, arrête le pilote automatique, arrête de mixer, mode manuel, manuel",
    "mezclo yo, déjame mezclar, quiero mezclar yo, me toca, me toca a mí, ahora yo, yo me encargo, tomo el control, déjame a mí, quita el piloto automático, para el piloto automático, deja de mezclar, modo manual, manual",
    "eu mixo, deixa eu mixar, quero mixar, quero mixar eu, minha vez, agora eu, eu assumo, deixa comigo, tira o piloto automático, desliga o piloto automático, para de mixar, modo manual, manual",
  ],
  record: [
    "record, record it, record the mix, record my mix, record my set, record what i do, record what i play, start recording, start the recording, recording on, rec, tape it, tape the mix",
    "nimm auf, nimm das auf, nimm den mix auf, nimm mein set auf, nimm meinen mix auf, aufnehmen, das aufnehmen, aufnahme, aufnahme an, aufnahme starten, starte die aufnahme, starte aufnahme, rec, schneide mit, schneid mit, mitschneiden",
    "enregistre, enregistre le mix, enregistre mon mix, enregistre mon set, enregistre ce que je fais, enregistrer, lance l'enregistrement, démarre l'enregistrement, commence à enregistrer, rec",
    "graba, graba la mezcla, graba mi mezcla, graba mi set, graba lo que hago, grábalo, grabar, empieza a grabar, inicia la grabación, rec",
    "grava, grava o mix, grava meu mix, grava meu set, grava a mixagem, grava o que eu faço, gravar, começa a gravar, inicia a gravação, rec",
  ],
  unrecord: [
    "stop recording, stop the recording, end the recording, end recording, recording off, no more recording, finish recording, finish the recording",
    "aufnahme stoppen, stopp die aufnahme, stopp aufnahme, aufnahme stopp, aufnahme aus, beende die aufnahme, aufnahme beenden, nicht mehr aufnehmen, hör auf aufzunehmen",
    "arrête l'enregistrement, arrête d'enregistrer, stoppe l'enregistrement, coupe l'enregistrement, fin de l'enregistrement, termine l'enregistrement",
    "para la grabación, detén la grabación, deja de grabar, para de grabar, termina la grabación, fin de la grabación",
    "para a gravação, para de gravar, encerra a gravação, termina a gravação, desliga a gravação, fim da gravação",
  ],
  enough: [
    "stop scratching, stop scratching it, no more scratching, stop the scratch, stop the scratching, stop the build-up, stop building up, stop building it up, call off the build-up, cancel the build-up, stop fading, stop fading out, stop the fade, stop the transition, cancel the transition, don't go over yet, not yet, hold on",
    "hör auf zu scratchen, nicht mehr scratchen, kein Scratch mehr, stopp den Aufbau, brich den Aufbau ab, Aufbau abbrechen, nicht mehr aufbauen, nicht mehr ausblenden, Übergang abbrechen, brich den Übergang ab, noch nicht, noch nicht rübergehen",
    "arrête de scratcher, plus de scratch, arrête la montée, annule la montée, arrête le fondu, arrête la transition, annule la transition, pas encore, pas tout de suite",
    "deja de hacer scratch, para de hacer scratch, no más scratch, para la subida, cancela la subida, cancela la transición, para la transición, todavía no, aún no",
    "para de fazer scratch, chega de scratch, para a subida, cancela a subida, cancela a transição, para a transição, ainda não, para de subir",
  ],
  apart: [
    "only the vocals, only the voice, just the vocals, just the voice, isolate the vocals, isolate the voice, solo the vocals, solo the voice, without the vocals, without the voice, without the singing, remove the vocals, remove vocals, remove the voice, remove the singing, take out the vocals, take out the voice, take out the singing, take the vocals out, take the voice out, take away the vocals, take away the voice, mute the vocals, mute the voice, kill the vocals, drop the vocals, only the instrumental, just the instrumental, " +
      "only the piano, just the piano, solo the piano, isolate the piano, remove the piano, take out the piano, mute the piano, without the piano, only the strings, just the strings, remove the strings, take out the strings, only the guitar, remove the guitar, take out the guitar, only the violin, remove the violin, split it, split the stems, stems, separate the stems, separate the instruments",
    "nur die stimme, nur der gesang, ohne den gesang, ohne die stimme, gesang weg, stimme weg, nimm den gesang raus, nimm die stimme raus, entferne den gesang, entferne die stimme, gesang entfernen, stimme entfernen, nur das klavier, ohne das klavier, klavier weg, nimm das klavier raus, entferne das klavier, nur die streicher, ohne die streicher, nur die gitarre, ohne die gitarre, stems, trenne die instrumente",
    "que la voix, seulement la voix, juste la voix, uniquement la voix, sans la voix, sans le chant, enlève la voix, retire la voix, coupe la voix, supprime la voix, enlève le chant, seulement le piano, juste le piano, que le piano, sans le piano, enlève le piano, retire le piano, seulement les cordes, sans les cordes, sans la guitare, enlève la guitare, sépare les instruments, stems",
    "solo la voz, solo las voces, sin la voz, sin las voces, quita la voz, quita las voces, elimina la voz, elimina las voces, saca la voz, solo el piano, sin el piano, quita el piano, elimina el piano, solo las cuerdas, sin las cuerdas, sin la guitarra, quita la guitarra, separa los instrumentos, stems",
    "só a voz, só os vocais, apenas a voz, sem a voz, sem os vocais, tira a voz, tira o vocal, tira os vocais, remove a voz, remove os vocais, só o piano, sem o piano, tira o piano, remove o piano, só as cordas, sem as cordas, sem o violão, tira o violão, tira a guitarra, separa os instrumentos, stems",
  ],
};

/** The other names above, as what they are. */
const AS: Partial<Record<Name, DeckMove>> = {
  last: { do: "loop", last: true },
  cut: { do: "go", way: "cut" },
  echo: { do: "go", way: "echo" },
  filter: { do: "go", way: "filter" },
  spin: { do: "go", way: "spin" },
  rise: { do: "go", way: "rise" },
  left: { do: "go", to: 0 },
  right: { do: "go", to: 1 },
  start: { do: "place", at: 0 },
  in: { do: "place", at: "in" },
  best: { do: "place", at: "best" },
  middle: { do: "place", at: "middle" },
  end: { do: "place", at: "end" },
};

const UNITS: readonly (readonly [Length["of"], number, string])[] = [
  ["bars", 1, "bars?|measures?|takt(?:e|en|s)?|mesures?|compas(?:es|os)?|compassos?"],
  [
    "beats",
    1,
    "beats?|counts?|schlag(?:e|en)?|zahlzeit(?:en)?|temps|battements?|tiempos?|pulsos?|tempos|batidas?",
  ],
  ["seconds", 60, "minut[eo]s?|minuten|minut(?:inh|it)os?|mins?"],
  ["seconds", 1, "seconde?s?|secs?|sekunden?|sek|segundos?|segund(?:inh|it)os?|seg|s"],
];
/** Without the beats: "a few beats" may be drums. */
const FEW = UNITS.filter(([of]) => of !== "beats")
  .map(([, , unit]) => unit)
  .join("|");
const LAST = "last|letzten?|dernieres?|derniers|ultim[oa]s";
const HALF = "half an?|half|(?:eine[rn]? )?halbe[nr]?|(?:une )?demi|media|meia|meio|medio";
/** Not a letter or a number before it, and none after. */
const alone = (x: string, flags = "u") =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${x})(?![\\p{L}\\p{N}])`, flags);
/** Numbers people say without counting, as figures: "a few", "une dizaine de", "anderthalb", "a bar and a half", "4er". */
const ABOUT: readonly (readonly [RegExp, string])[] = [
  [alone("(\\d+) 1[/⁄]2", "gu"), "$1.5"],
  [alone("1[/⁄]2", "gu"), "0.5"],
  [alone("1[/⁄]4|an? quarter(?: of an?)?|(?:eine[nrm]? )?viertel|un quart de", "gu"), "0.25"],
  [alone("(\\d+)er(?= (?:loop|schleife|takt))", "gu"), "$1 beats"],
  [alone("eineinhalb|anderthalb|one and a half", "gu"), "1.5"],
  [alone("zweieinhalb|two and a half", "gu"), "2.5"],
  [
    alone(
      "(?:an?|une?|una|uma?) (bar|beat|second|minute|mesure|temps|seconde|compas|segundo|minuto|compasso)" +
        " (?:and a half|et demie?|y medi[oa]|e mei[oa])",
      "gu",
    ),
    "1.5 $1",
  ],
  [alone("(?:an? )?couple(?: of)?", "gu"), "2"],
  [alone("(?:d ?'?)?(?:une )?dizaine de|(?:una )?decena de", "gu"), "10"],
  [
    alone("(?:an? |ein |une? |una |uma )?(?:dozen|dutzend|douzaine de|docena de|duzia de)", "gu"),
    "12",
  ],
  [alone("(?:d ?'?)?(?:une )?quinzaine de", "gu"), "15"],
  [alone("(?:d ?'?)?(?:une )?vingtaine de|(?:una )?veintena de", "gu"), "20"],
  [alone("(?:d ?'?)?(?:une )?trentaine de", "gu"), "30"],
  [
    alone(
      "(?:(?:a )?few|ein paar|einige|quelques|un[oa]s(?: cuant[oa]s| poc[oa]s)?|algun[oa]s|uns|umas|alguns|algumas)" +
        `(?= (?:${FEW})(?![\\p{L}]))`,
      "gu",
    ),
    "4",
  ],
];
const TIME = alone(
  "(?:(?:minute|minuto) )?(\\d{1,2}):(\\d\\d)(?: (?:min|minutes?|minuten|minutos))?",
);
const MOMENT = alone("(?:the )?(minute|minuto|second|sekunde|seconde|segundo) (\\d{1,3})");
/** "Slowly" and "quickly", said of what takes its time. */
const PACE: readonly (readonly [Length, RegExp])[] = [
  [
    { n: 16, of: "bars" },
    alone(
      "slowly|gradually|gently|smoothly|softly|bit by bit|langsam|allmahlich|sanft|sachte|nach und nach|lentement|doucement|progressivement|en douceur|petit a petit|lentamente|despacio|suavemente|poco a poco|gradualmente|devagar|aos poucos",
    ),
  ],
  [
    { n: 2, of: "bars" },
    alone(
      "quickly|quick|fast|schnell|rasch|zugig|vite|rapidement|rapido|rapidamente|deprisa|depressa",
    ),
  ],
];
const TAKES_TIME = new Set<DeckMove["do"]>(["go", "fade", "build"]);
/** Marks that go through `kernel` as words. */
const LONG = "0long";
const AT = "0at";
const IN_LENGTH = new RegExp(
  `(?:^| )(?:(?:in|over|for|within|during|uber|innert|wahrend|en|sur|pendant|durante|por|de|em|a) )?${LONG}(?: (?:lang|long))?(?= |$)`,
);

const units = new Map<Lang, (readonly [Length["of"], number, RegExp])[]>();
/** "Four bars", "half a minute", "the last bar": how a length is said in each unit; made once for each language. */
function unitsIn(lang: Lang) {
  let all = units.get(lang);
  if (!all) {
    const { numbers = {} } = saidIn(lang).lexicon.grammar ?? {};
    // "a beat" is one of them; "a batida" is the beat
    const counts = Object.keys(numbers).filter((w) => lang === "en" || !/^an?$/.test(w));
    const many = `(\\d+(?:[.,]\\d+)?) ?|(${HALF}) |(${counts.join("|")}) `;
    all = UNITS.map(([of, times, unit]) => [
      of,
      times,
      alone(`(?:(?:${many})(?:(${LAST}) )?|(${LAST}) )(?:${unit})`),
    ]);
    units.set(lang, all);
  }
  return all;
}
/** Lengths and times out of a sentence, with a mark where they stood. */
export function measured(text: string, lang: Lang): { line: string; long?: Length; at?: number } {
  const { numbers = {} } = saidIn(lang).lexicon.grammar ?? {};
  let long: Length | undefined;
  let at: number | undefined;
  let line = folded(text)
    .replace(/[\s-]+/g, " ")
    .replace(TIME, (_, m: string, s: string) => {
      at = Number(m) * 60 + Number(s);
      return AT;
    })
    .replace(MOMENT, (_, of: string, n: string) => {
      at ??= Number(n) * (of.startsWith("min") ? 60 : 1);
      return AT;
    });
  for (const [said, figure] of ABOUT) line = line.replace(said, figure);
  for (const [of, times, unit] of unitsIn(lang))
    line = line.replace(
      unit,
      (all, digits?: string, half?: string, word?: string, last?: string, one?: string) => {
        if (long) return all;
        const n = digits ? Number(digits.replace(",", ".")) : (numbers[word as string] ?? 1);
        long = { n: (half ? 0.5 : n) * times, of };
        return `${(last ?? one) ? `${last ?? one} ` : ""}${LONG}`;
      },
    );
  return { line: kernel(line), ...(long ? { long } : {}), ...(at === undefined ? {} : { at }) };
}

const known = new Map<Lang, Map<string, Name>>();
function rowsIn(lang: Lang): Map<string, Name> {
  const had = known.get(lang);
  if (had) return had;
  const all = new Map<string, Name>();
  for (const [name, row] of Object.entries(SAID) as [Name, (typeof SAID)[Name]][])
    for (const said of (row[LANGS.indexOf(lang)] as string).split(",")) {
      const k = kernel(said.replace("#", LONG).replace("@", AT));
      if (k && !all.has(k)) all.set(k, name);
    }
  known.set(lang, all);
  return all;
}

/** Everything a move of the hand is called in one language. */
export const moveWords = (lang: Lang): string[] =>
  Object.values(SAID).map((row) => row[LANGS.indexOf(lang)] as string);

/** "Go over slowly", "fade out in ten seconds": the same without how long, where that is of what takes time. */
function inTime(line: string, long: Length | undefined, rows: Map<string, Name>): DeckMove | null {
  const [pace, said] = PACE.find(([, x]) => x.test(line)) ?? [];
  const rest = long
    ? tidied(line.replace(IN_LENGTH, " "))
    : said
      ? tidied(line.replace(said, " "))
      : "";
  const name = rest ? rows.get(rest) : undefined;
  const move = name && ((AS[name] ?? { do: name }) as DeckMove);
  if (!move || !TAKES_TIME.has(move.do)) return null;
  return { ...move, long: long ?? pace } as DeckMove;
}

/** What says that something is not to be, before it and around it. */
const NOT: Record<Lang, readonly RegExp[]> = {
  en: [
    /^(?:please |can you |could you |will you |would you |just |ok |okay )*(?:stop|quit|don'?t|do not|no more|never|not|enough(?: of| with)?(?: the| that)?) (.+?)(?: any ?more| again| now| please| already)*$/,
  ],
  de: [
    /^(?:bitte |jetzt |und |ok )*hor(?:t|en sie)?(?: bitte| mal| jetzt| endlich)* auf(?: damit)?,? (?:(?:es|das|sie|ihn|die platte) )?(?:zu |mit (?:dem|der|den|diesem) )?(.+?)(?: bitte| jetzt)*$/,
    /^(?:bitte |jetzt )*hor(?: bitte| mal| jetzt| endlich)* mit (?:dem |der |den |diesem )?(.+?) auf(?: bitte)?$/,
    /^(?:bitte |jetzt )*(?:schluss|genug|stopp?)(?: mit)?(?: dem| der| den| das| die)? (.+?)(?: jetzt| bitte)*$/,
    /^(?:bitte |jetzt )*(?:keine?n?|nicht)(?: mehr)? (.+?)(?: mehr| bitte| jetzt)*$/,
    /^(.+?) nicht(?: mehr)?((?: (?!mehr).+)?)$/,
  ],
  fr: [
    /^(?:s'il te plait |stp |ok )*(?:arretez?|cessez?|stop)(?: de | d'| avec (?:le |la |les |l')?| le | la | les | l'| )(.+?)(?: maintenant| stp| s'il te plait)*$/,
    /^(?:ne |n')(.+?) (?:pas|plus)((?: .+)?)$/,
    /^(?:plus de |pas de |assez de |fini les? |fini la )(.+)$/,
    /^(\S+?) (?:pas|plus)((?: .+)?)$/,
  ],
  es: [
    /^(?:por favor |ya |ok )*(?:deja de|dejad de|para de|basta de|no mas|ya no|no|sin mas) (.+?)(?: mas| por favor| ahora)*$/,
  ],
  pt: [
    /^(?:por favor |ja |ok )*(?:para de|pare de|chega de|nao|sem mais|deixa de) (.+?)(?: mais| por favor| agora)*$/,
  ],
};
/** "Stop scratching it", "hör auf zu loopen", "ne joue pas à l'envers": what is not wanted, without the words that say so; null where nothing says so. */
export function unwanted(text: string, lang: Lang): string | null {
  // "no, loop it" wants it
  if (/^\s*\p{L}+\s*,/u.test(text)) return null;
  const s = tidied(folded(text).replace(/[.!?]+$/g, ""));
  for (const not of NOT[lang]) {
    const [, what, after = ""] = not.exec(s) ?? [];
    if (what) return tidied(what + after);
  }
  return null;
}
/** What ends each of them. */
const END_OF: Partial<Record<DeckMove["do"], DeckMove["do"]>> = {
  loop: "unloop",
  backwards: "forwards",
  mute: "unmute",
  drums: "unmute",
  only: "unmute",
  pilot: "hands",
  record: "unrecord",
  scratch: "enough",
  build: "enough",
  fade: "enough",
  go: "enough",
};
/** How a move is taken back that somebody does not want, or no longer; null where it has no end. */
export const endOf = (move: DeckMove): DeckMove | null => {
  const end = END_OF[move.do];
  return end ? ({ do: end } as DeckMove) : null;
};
/** "Looping it" is "loop it", "muting" is "mute". */
const DOING = /^([a-z]{2,}?)(?:([bdgmnprt])\2)?ing(?= |$)/;

/** What a hand would do, where that is all that was said; else null. */
export function moveIn(text: string, lang = "en"): DeckMove | null {
  const own = langFrom(lang);
  const wanted = moveWanted(text, own);
  if (wanted) return wanted;
  for (const l of [own, ...LANGS.filter((x) => x !== own)]) {
    const not = unwanted(text, l);
    if (!not) continue;
    const said = l === "en" ? ["$1$2", "$1$2e", "$1$2$2"].map((x) => not.replace(DOING, x)) : [];
    for (const what of new Set([not, ...said])) {
      const move = moveWanted(what, l);
      if (move) return endOf(move);
    }
  }
  return null;
}
function moveWanted(text: string, own: Lang): DeckMove | null {
  for (const l of [own, ...LANGS.filter((x) => x !== own)]) {
    const { line, long, at } = measured(text, l);
    const rows = rowsIn(l);
    const name = rows.get(line);
    if (!name) {
      const paced = inTime(line, long, rows);
      if (paced) return paced;
      continue;
    }
    if (name === "at") return { do: "place", at: at ?? 0 };
    if (name === "ahead" || name === "behind") return { do: name, ...(long ? { by: long } : {}) };
    return { ...(AS[name] ?? { do: name }), ...(long ? { long } : {}) } as DeckMove;
  }
  return null;
}

/** One thing that was said, and of which record: the left one (0), the right one, or the one it was not said to. */
export type Step = { on?: 0 | 1 | "other" } & (
  { move: DeckMove; words?: undefined } | { move?: undefined; words: string }
);

/** "From side to side", "de gauche à droite": there and back between the ears, and neither of the records. */
const ACROSS = new RegExp(
  "from (?:the )?(?:left|right) to|one side to the other|von (?:links|rechts) nach|von einer seite zur ander|" +
    "de (?:gauche|droite) à|d['’]un côté à l['’]autre|" +
    "de (?:la )?(?:izquierda|derecha) a|de un lado a(?:l)? otro|" +
    "d[ae] (?:esquerda|direita) (?:para|pra|à)|de um lado (?:para|pro|pra|ao)(?: o)? outro",
  "iu",
);
/** Which record is meant. "The right mood" is no record, and "right now" neither. */
const SIDES: Record<Lang, readonly [side: string, other: string]> = (() => {
  const en = "one|side|deck|record|track|song|piece|tune|channel";
  const de = "seite|platte|deck|stück|lied|track|spur|kanal";
  const fr = "disque|platine|morceau|piste|côté|titre|chanson";
  const es = "disco|plato|pista|canción|cancion|tema|lado";
  const pt = "disco|prato|faixa|música|musica|lado";
  return {
    en: [
      `(?:(?:on|for|of|in|to|with) )?the (left|right)(?:[ -]hand)?(?: (?:${en})| ?(?=$|[,.;:!?]|and |then ))|(left|right)(?: (?:${en}))? ?(?=:)|(left|right) (?:one|side|deck|record)`,
      `(?:(?:on|for|of|in|to|with) )?the other(?: (?:${en}))?`,
    ],
    de: [
      `(?:(?:(?:auf|bei|von|für|zu) )?(?:der|die|das|dem|den)|zur|zum|beim|vom|aufs) (link|recht)(?:e|en|er|es|em)(?: (?:${de}))?|(links|rechts)`,
      `(?:(?:(?:auf|bei|von|für|zu) )?(?:der|die|das|dem|den)|zur|zum|beim|vom|aufs) andere[nrsm]?(?: (?:${de}))?`,
    ],
    fr: [
      `(?:(?:sur|de|à|pour) )?(?:(?:le|la|celui|celle)(?: (?:${fr}))? )?(?:(?:de|à|sur) )?(?:la )?(gauche|droite)`,
      `(?:(?:sur|de|à|pour) )?l['’]autre(?: (?:${fr}))?`,
    ],
    es: [
      `(?:(?:a|en|de|al|del|para) )?(?:(?:el|la|lo)(?: (?:${es}))? )?(?:(?:de|a) )?(?:la )?(izquierda|derecha|izquierdo)`,
      `(?:(?:a|en|de|para) )?(?:el|la|al|del) otr[oa](?: (?:${es}))?`,
    ],
    pt: [
      `(?:(?:em|para|a) )?(?:(?:o|a|no|na|do|da)(?: (?:${pt}))? )?(?:(?:da|à|na|a) )?(esquerda|direita|esquerdo)`,
      `(?:(?:em|para) )?(?:o|a|no|na|do|da|ao|à) outr[oa](?: (?:${pt}))?`,
    ],
  };
})();
const LEFT = /^(?:left|link|gauche|izq|esq)/i;

/** "Louder than the other one", "in the same key as the other": of this one, beside that one. */
const BESIDE = "than|as|like|als|wie|que|qu'|do que|como|with|mit|avec|con|com";
/** "More of the left one" is a louder left one. */
const MORE: Record<Lang, readonly [more: string, less: string]> = {
  en: ["louder", "quieter"],
  de: ["lauter", "leiser"],
  fr: ["plus fort", "moins fort"],
  es: ["más alto", "más bajo"],
  pt: ["mais alto", "mais baixo"],
};
const ONLY =
  /^(?:just|only|nur|que|rien que|seulement|juste|uniquement|solo|sólo|solamente|só|so|somente|apenas)$/i;
const LOUDER = /^(?:more|mehr|plus|más|mas|mais)(?: (?:of|von|de))?$/i;
const QUIETER = /^(?:less|weniger|moins|menos)(?: (?:of|von|de))?$/i;

const tidied = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s:,]+|[\s:,]+$/g, "");
/** A sentence without the words that say which record is meant, and which. */
export function sideIn(said_: string, lang: Lang): { on?: 0 | 1 | "other"; rest: string } {
  const [side, other] = SIDES[lang];
  const tidy = tidied;
  if (ACROSS.test(said_)) return { rest: tidy(said_) };
  const text = said_.replace(alone(`(?:${BESIDE}) ?${other}`, "iu"), " ");
  const said = alone(side, "iu").exec(text);
  const which = said?.slice(1).find(Boolean);
  if (said && which)
    return { on: LEFT.test(which) ? 0 : 1, rest: tidy(text.replace(said[0], " ")) };
  const else_ = alone(other, "iu").exec(text);
  return else_ ? { on: "other", rest: tidy(text.replace(else_[0], " ")) } : { rest: tidy(text) };
}

/** Where one thing ends and the next begins. */
export const THEN =
  /(\s*[,;.!]+\s*(?:(?:and then|and|then|und dann|und|dann|et puis|et|puis|y luego|y|luego|e depois|e|depois)\s+)?|\s+(?:and then|and|then|und dann|und|dann|et puis|et|puis|y luego|y|luego|e depois|e|depois)\s+)/i;

function stepOf(text: string, lang: Lang): Step {
  const whole = moveIn(text, lang);
  if (whole) return { move: whole };
  const { on, rest } = sideIn(text, lang);
  if (!rest) return { words: text.trim() };
  const move = moveIn(rest, lang);
  if (on === undefined)
    return move ? { move } : { words: rest === tidied(text) ? text.trim() : rest };
  if (!move) {
    if (on !== "other" && ONLY.test(rest)) return { on, move: { do: "only" } };
    const [louder, quieter] = MORE[lang];
    return { on, words: LOUDER.test(rest) ? louder : QUIETER.test(rest) ? quieter : rest };
  }
  // what is done to both is said of neither
  if (move.do === "fit" || move.do === "both" || /^swap/.test(move.do)) return { move };
  if (move.do === "go") return { move: on === "other" ? move : { ...move, to: on } };
  return { on, move };
}

/**
 * What was said to a record, one thing after the other: "loop this, then add a
 * beat and go to the other one" is three. What is no move is left in its words,
 * together, for `readSay`.
 */
export function stepsIn(text: string, lang = "en"): Step[] {
  const l = langOf(text, langFrom(lang));
  const one = stepOf(text, l);
  if (one.move) return [one];
  const cut = text.split(THEN);
  const steps: Step[] = [];
  let between = "";
  cut.forEach((part, i) => {
    if (i % 2) return void (between = part);
    if (!part.trim()) return;
    const step = stepOf(part, l);
    const last = steps[steps.length - 1];
    // "drum and bass" was one thing, and so is "slower, with reverb"
    if (last?.words !== undefined && step.words !== undefined && step.on === undefined)
      last.words += between + step.words;
    else steps.push(step);
  });
  return steps.some((s) => s.move) || steps.length > 1 ? steps : [one];
}
