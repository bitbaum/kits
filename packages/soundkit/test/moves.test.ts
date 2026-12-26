/**
 * What a DJ says, in five languages: each row begins with what it does, and has
 * English | German | French | Spanish | Portuguese after it. "-" is none of a
 * DJ's moves: it stays in its words.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  commandIn,
  endingIn,
  langOf,
  LANGS,
  moveIn,
  placeOf,
  readSay,
  saidIn,
  stepsIn,
  type Catalogue,
  type Step,
} from "@bitbaum/soundkit";

const rowsOf = (table: string) =>
  table
    .trim()
    .split("\n")
    .map((row) => row.split("|").map((c) => c.trim()))
    .flatMap(([want, ...said]) =>
      said.flatMap((s, i) => (s ? [{ want: want as string, s, lang: LANGS[i] as string }] : [])),
    );
/** Everything that is wrong at once, and not the first of it. */
const all = (table: string, got: (s: string, lang: string) => string) =>
  assert.deepEqual(
    rowsOf(table)
      .map((r) => ({ ...r, got: got(r.s, r.lang) }))
      .filter((r) => r.got !== r.want),
    [],
  );

const written = (s: Step) =>
  (s.on !== undefined ? `${s.on}:` : "") +
  (s.move
    ? Object.entries(s.move)
        .map(([k, v]) => (k === "do" ? v : `${k}=${typeof v === "object" ? v.n + v.of : v}`))
        .join(" ")
    : `"${s.words}"`);

test("moves: what is done to a record, how long, and to which of the two", () => {
  all(MOVES, (s, lang) => {
    const got = stepsIn(s, lang).map(written).join(" ; ");
    return got === `"${s}"` ? "-" : got;
  });
});

test("moves: what is a button as well does the same there", () => {
  for (const { want, s, lang } of rowsOf(MOVES))
    if (want !== "-" && commandIn(s, lang)) assert.match(want, /^(?:mute|ahead|behind)$/, s);
  assert.equal(moveIn("stop"), null);
  assert.equal(moveIn(""), null);
});

test("endings: when the music is to stop", () => {
  all(ENDINGS, (s, lang) => String(endingIn(s, lang) ?? "-"));
  // by the clock: it is half past nine in the evening
  const now = new Date(2026, 11, 26, 21, 30);
  all(CLOCKS, (s, lang) => String(endingIn(s, lang, now) ?? "-"));
  assert.equal(endingIn("stop at 11", "en", new Date(2026, 11, 26, 9, 0)), 120);
  assert.equal(endingIn("until midnight", "en", new Date(2026, 11, 26, 0, 0)), 24 * 60);
});

const NOTHING = { tracks: [], genres: [], regions: [], eras: [], moods: [], vibes: [] };
test("words: what is turned on a desk", () => {
  all(WORDS, (s, lang) => {
    const own = langOf(s, lang as (typeof LANGS)[number]);
    const said = readSay(s, NOTHING as unknown as Catalogue, {
      ...saidIn(own),
      lang: own,
      loaded: true,
    });
    const { want } = rowsOf(WORDS).find((r) => r.s === s && r.lang === lang)!;
    const asked = JSON.parse(want) as Record<string, unknown>;
    const got = (said.change ?? {}) as Record<string, unknown>;
    // more may come with it (the pitch with the speed); what is asked for has to be there
    const same = Object.entries(asked).every(([k, v]) =>
      typeof v === "number"
        ? Math.abs((got[k] as number) - v) < 0.011
        : JSON.stringify(got[k]) === JSON.stringify(v),
    );
    return same && !said.unknown.length ? want : JSON.stringify([got, said.unknown]);
  });
});

test("places: after the introduction, where it is at its best, the middle, the end", () => {
  // quiet, then a long rise, a break, and all of it at once
  const wave = "aabbcc" + "ikklmmnnoopp".repeat(2) + "fffe" + "yzzyzzyzzyyz" + "mlkjihgf";
  const seconds = wave.length * 5;
  const known = { track: { sound: { wave, to: seconds } as never }, seconds };
  const step = (at: number) => Math.round(at / 5);
  assert.ok([5, 6, 7].includes(step(placeOf("in", known))));
  assert.ok([33, 34, 35].includes(step(placeOf("best", known))), "after the break");
  assert.equal(placeOf("middle", known), seconds / 2);
  assert.equal(placeOf("end", known), seconds - 30);
  // one that begins at once has no introduction, and where nothing is known the places are guesses
  assert.equal(
    placeOf("in", { ...known, track: { sound: { wave: "yzyz".repeat(8), to: 200 } as never } }),
    0,
  );
  assert.equal(placeOf("in", { seconds: 100 }), 0);
  assert.equal(placeOf("best", { seconds: 100 }), 40);
});

const MOVES = `
loop | loop this | loop das | mets ça en boucle | ponlo en bucle | coloca em loop
loop | please loop this bit | mach daraus eine Schleife | fais une boucle ici | repite este trozo | repete esse trecho
loop long=8bars | loop 8 bars | loop 8 Takte | boucle de 8 mesures | haz un bucle de 8 compases | faz um loop de 8 compassos
loop long=4beats | loop four beats | loop vier Schläge | boucle de quatre temps | bucle de cuatro tiempos | loop de quatro batidas
loop last=true long=4bars | loop the last four bars | die letzten vier Takte wiederholen | répète les quatre dernières mesures | repite los últimos cuatro compases | repete os últimos quatro compassos
loop last=true long=10seconds | repeat the last ten seconds | wiederhole die letzten 10 Sekunden | répète les 10 dernières secondes | repite los últimos 10 segundos | repete os últimos dez segundos
unloop | stop the loop | Schleife aus | arrête la boucle | quita el bucle | sai do loop
shorter | make the loop shorter | mach den Loop kürzer | raccourcis la boucle | acorta el bucle | encurta o loop
longer | a longer loop | längere Schleife | allonge la boucle | alarga el bucle | loop mais longo
go | go over to the other one | wechsle zum anderen | passe à l'autre | pasa al otro | passa para o outro
go | crossfade | überblenden | fondu enchaîné | haz la transición | faz a transição
go way=cut | cut to the other one | harter Schnitt | coupe franche | corte seco | corta para o outro
go way=echo | go over with an echo | mit Echo rüber | passe à l'autre avec un écho | pasa al otro con eco | passa pro outro com eco
go way=spin | spin it back | dreh die Platte zurück | fais un spinback | haz un spinback | faz um spinback
go to=1 | fade to the right | geh nach rechts | glisse vers la droite | pasa a la derecha | vai para a direita
go to=0 | go to the left one | zur linken | passe à gauche | pasa al de la izquierda | passa para o da esquerda
both | play both together | beide gleichzeitig | les deux en même temps | los dos a la vez | os dois ao mesmo tempo
ahead | skip ahead a bit | ein Stück weiter | avance un peu | avanza un poco | avança um pouco
ahead by=30seconds | skip 30 seconds | 30 Sekunden vor | avance de 30 secondes | avanza 30 segundos | avança 30 segundos
behind by=10seconds | go back ten seconds | 10 Sekunden zurück | reviens de dix secondes | retrocede diez segundos | volta dez segundos
behind by=4bars | 4 bars back | vier Takte zurück | recule de quatre mesures | vuelve cuatro compases atrás | volta quatro compassos
place at=best | skip to the best part | spring zur schönsten Stelle | va au refrain | ve a la mejor parte | vai pro refrão
place at=middle | start from the middle | ab der Mitte | à partir du milieu | desde la mitad | a partir do meio
place at=end | how does it end? | wie endet es? | comment ça finit ? | ¿cómo termina? | como termina?
place at=90 | go to 1:30 | spring zu 1:30 | va à 1:30 | ve a 1:30 | vai para 1:30
place at=120 | go to minute 2 | geh zu Minute 2 | va à la minute 2 | ve al minuto 2 | vai para o minuto 2
backwards | play it backwards | spiel es rückwärts | joue-le à l'envers | ponlo al revés | toca isso de trás para frente
forwards | forwards again | wieder vorwärts | remets-le à l'endroit | ponlo al derecho | para frente de novo
scratch | scratch it | scratch mal | fais un scratch | haz un scratch | faz um scratch
build | build it up | bau Spannung auf | fais monter la tension | sube la tensión | aumenta a tensão
build long=8bars | build it up for 8 bars | bau 8 Takte auf | une montée de 8 mesures | haz una subida de 8 compases | faz uma subida de 8 compassos
drop | drop it! | lass es droppen | lâche tout ! | suelta el drop | solta o drop
fit | make them fit better | mach, dass sie passen | cale-les | haz que encajen mejor | faz eles combinarem
fit | match the beats | gleiches Tempo | même tempo | sincronízalos | alinha as batidas
fade | fade it out | ausblenden | termine en douceur | que se desvanezca | vai sumindo
apart | take out the vocals | nimm den Gesang raus | enlève la voix | quita la voz | tira a voz
loop ; "add a beat" | loop this, then add a beat | loop das und dann add a beat
loop ; "add drum and bass" ; go | loop this, add drum and bass and go to the other one
0:"slower" | the left one slower
0:"plus lent" |  |  | plus lent à gauche
1:"más lento" |  |  |  | el de la derecha más lento
1:"mais lento" |  |  |  |  | o da direita mais lento
other:"make louder" | make the other one louder
other:"mach lauter" |  | mach die andere lauter
0:loop | loop the left one | loop links | boucle à gauche | haz un bucle en la izquierda | loop na esquerda
0:"echo" ; 1:"slower" | echo on the left and slower on the right
1:"mehr Echo" ; 0:"langsamer" |  | rechts mehr Echo, links langsamer
- | slower, with reverb | langsamer, mit Hall | plus lent, avec de la réverbération | más lento, con reverberación | mais lento, com reverb
- | drum and bass | etwas Ruhiges und Trauriges | piano et cordes | piano y cuerdas | piano e cordas
- | the right music for a rainy night | Musik zum Einschlafen | de la musique pour dormir | música para dormir | música para dormir
- | something for the end of the day | was Trauriges | quelque chose de doux | algo triste | algo triste
- | right now I feel sad | das rechte Mass | tout droit au coeur | todo derecho | toca direito
- | add a beat | mach einen Beat dazu | ajoute un beat | añade un ritmo | adiciona uma batida
- | drop the beat | ohne Beat | sans batterie | sin batería | sem bateria
- | another one | was anderes | autre chose | otra cosa | outra coisa
place at=best | from the best part | ab der besten Stelle | à partir du meilleur passage | desde la mejor parte | a partir da melhor parte
place at=best | just the best part | nur die schönste Stelle | seulement le meilleur passage | solo la mejor parte | só a melhor parte
go | mix it in | misch sie dazu | mixe-le | mézclala | mistura essa
go | mix in the next one | misch das Nächste dazu | mélange le suivant | mezcla la siguiente | mistura a próxima
drop | drop it in | hau sie rein | lance-le d'un coup | suéltala | solta essa
- | from side to side | von einer Seite zur anderen | d'un côté à l'autre | de un lado a otro | de um lado para o outro
- | pan it from left to right | von links nach rechts | de gauche à droite | de izquierda a derecha | da esquerda para a direita
mute | mute it | schalte es stumm | mets-le en sourdine | siléncialo | muta isso
unmute | bring it back | hol es zurück | ramène-le | tráelo de vuelta | traz de volta
1:mute | mute the right one | die rechte stumm | coupe le son à droite | silencia la derecha | silencia a direita
0:mute | mute the left | links stumm | mets la gauche en sourdine | silencia el de la izquierda | muta o da esquerda
other:mute | mute the other one | die andere stumm | coupe le son de l'autre | silencia el otro | silencia o outro
only | solo it | nur das hier | seulement celui-ci | solo este | só este
0:only | only the left one | nur die linke | que la gauche | solo la izquierda | só a esquerda
1:only | just the right | nur rechts | seulement la droite | solo la derecha | só a direita
drums | only the drums | nur das Schlagzeug | que la batterie | solo la batería | só a bateria
swap | swap the bass | tausch den Bass | échange les basses | intercambia los bajos | troca os graves
swap | swap basses | Bässe tauschen | inverse les basses | cambia los graves | troca o grave
place at=in | skip the intro | überspring das Intro | saute l'intro | salta la intro | pula a intro
place at=in | go to where the beat comes in | spring dahin, wo der Beat kommt | là où le beat arrive | donde entra el ritmo | onde entra a batida
place at=0 | play the intro again | nochmal das Intro | encore l'intro | otra vez la intro | a intro de novo
fit | put them in the same key | bring sie in die gleiche Tonart | mets-les dans la même tonalité | ponlos en la misma tonalidad | coloca no mesmo tom
fit | same key as the other | gleiche Tonart wie die andere | même tonalité que l'autre | la misma tonalidad que el otro | mesmo tom que o outro
fit | make both the same speed | mach beide gleich schnell | mets-les à la même vitesse | ponlos a la misma velocidad | deixa na mesma velocidade
fit | match the tempo of the other one
go | switch to the other record | wechsle zur anderen Platte | passe à l'autre disque | cambia al otro disco | muda para o outro disco
go | bring in the next one | hol die nächste rein | enchaîne avec le suivant | mete la siguiente | entra com a próxima
go long=16bars | go over slowly | geh langsam rüber | passe doucement à l'autre | pasa suavemente al otro | passa devagar para o outro
go long=8bars | go over in 8 bars | überblenden über 8 Takte | fondu enchaîné sur 8 mesures | transición de 8 compases | transição em 8 compassos
go long=10seconds | crossfade in 10 seconds | in 10 Sekunden überblenden | transition en 10 secondes | transición en 10 segundos | transição em 10 segundos
go to=1 long=16bars | slowly go to the right | langsam nach rechts | glisse doucement vers la droite | pasa lentamente a la derecha | vai devagar para a direita
fade long=16bars | fade it out slowly | langsam ausblenden |  | desvanece poco a poco
fade long=10seconds | fade out in ten seconds | in zehn Sekunden ausblenden | fondu de sortie en dix secondes | desvanece en diez segundos | fade out em dez segundos
build long=16bars | slowly build it up | bau langsam Spannung auf | fais monter la tension doucement | sube la tensión poco a poco | aumenta a tensão aos poucos
both | bring the other one back | hol die andere zurück | ramène l'autre | vuelve a traer el otro | traz o outro de volta
0:"louder" | more of the left one
1:"lauter" |  | mehr von der rechten
0:"quieter" | left one quieter
"make this one louder" | make this one louder than the other
0:"stop" | stop the left one
1:"pause" | pause the right one
- | only piano | nur Klavier | que du piano | solo piano | só piano
- | the next one, please | das nächste bitte | le suivant | la siguiente | a próxima
"sadder" | sadder than the other
"plus triste" |  |  | plus triste que l'autre
`;

const ENDINGS = `
20 | stop in 20 minutes | stopp in 20 Minuten | arrête dans 20 minutes | para en 20 minutos | para em 20 minutos
30 | stop in half an hour | in einer halben Stunde aufhören | arrête-toi dans une demi-heure | para en media hora | para em meia hora
20 | turn the music off in 20 minutes | mach die Musik in 20 Minuten aus | éteins la musique dans vingt minutes | apaga la música en veinte minutos | desliga a música daqui a 20 minutos
45 | please stop after 45 minutes | hör bitte nach 45 Minuten auf | arrête après 45 minutes | para después de 45 minutos | pare depois de 45 minutos
60 | stop in an hour | in einer Stunde ausschalten | arrête dans une heure | apágalo dentro de una hora | desliga em uma hora
90 | stop in an hour and a half | in anderthalb Stunden aus | coupe la musique dans une heure et demie | para en una hora y media | para em uma hora e meia
30 | set a sleep timer for 30 minutes | stell einen Schlaftimer auf 30 Minuten | mets un minuteur de 30 minutes | pon un temporizador de 30 minutos | coloca um temporizador de 30 minutos
15 | sleep timer 15 minutes | Timer 15 Minuten | minuteur 15 minutes | temporizador 15 minutos | timer de 15 minutos
20 | another 20 minutes | noch 20 Minuten | encore 20 minutes | otros 20 minutos | mais 20 minutos
20 | 20 more minutes | weitere 20 Minuten | 20 minutes de plus | 20 minutos más | por mais 20 minutos
30 | keep playing for 30 minutes | spiel noch 30 Minuten weiter | joue encore 30 minutes | sigue tocando 30 minutos más | continua por mais 30 minutos
piece | stop after this song | nach diesem Lied aufhören | arrête après ce morceau | para después de esta canción | para depois dessa música
piece | after this one, stop please | hör nach dem Stück auf | après cette chanson, arrête | después de esta canción, apaga la música | depois dessa música, desliga
piece | stop when this song is over | stopp, wenn das Lied zu Ende ist | arrête quand la chanson est finie | para cuando termine esta canción | para quando essa música acabar
piece | stop at the end of this song | am Ende aufhören | arrête à la fin du morceau | para al final de la canción | para no fim da música
piece | this one, and then stop | dieses noch und dann Schluss | celle-ci, puis stop | esta y luego para | essa e depois para
20 | play for 20 minutes, then stop | noch 20 Minuten, dann stopp | joue 20 minutes, puis arrête | para en 20 minutos | para em 20 minutos
never | don't stop | hör nicht auf | n'arrête pas | no pares | não para
never | cancel the timer | kein Timer | annule le minuteur | cancela el temporizador | cancela o temporizador
- | 20 minutes of calm | 20 Minuten Ruhe | 20 minutes de calme | 20 minutos de calma | 20 minutos de calma
- | half an hour of techno | eine halbe Stunde Techno | une demi-heure de techno | media hora de techno | meia hora de techno
- | stop | stopp | arrête | para | para
- | wake me up in 20 minutes | weck mich in 20 Minuten | réveille-moi dans 20 minutes | despiértame en 20 minutos | me acorda em 20 minutos
- | I want to sleep in 20 minutes | in 20 Minuten einschlafen | m'endormir en 20 minutes | dormirme en 20 minutos | adormecer em 20 minutos
- | pause for ten minutes | zehn Minuten Pause | une pause de dix minutes | una pausa de diez minutos | uma pausa de dez minutos
- | 90 minutes | 90 Minuten | 90 minutes | 90 minutos | 90 minutos
- | something for the end of the day | etwas für den Feierabend | pour la fin de la journée | para el final del día | para o fim do dia
- | play 20 minutes of Chopin | spiel 20 Minuten Chopin | joue 20 minutes de Chopin | toca 20 minutos de Chopin | toca 20 minutos de Chopin
- | after the rain | nach dem Regen | après la pluie | después de la lluvia | depois da chuva
`;

const CLOCKS = `
150 | stop at midnight | um Mitternacht aufhören | arrête à minuit | para a medianoche | para à meia-noite
150 | turn the music off at midnight | mach die Musik um Mitternacht aus | éteins la musique à minuit | apaga la música a medianoche | desliga a música à meia-noite
150 | play until midnight | spiel bis Mitternacht | joue jusqu'à minuit | toca hasta medianoche | toca até meia-noite
150 | until midnight | bis Mitternacht | jusqu'à minuit | hasta medianoche | até a meia-noite
90 | stop at 11 | um 11 aufhören | arrête à 11 h | para a las 11 | para às 11
90 | turn it off at 11 pm | um 23 Uhr ausschalten | éteins à 23 h | apágala a las 23:00 | desliga às 23h
105 | stop at 11:15 | stopp um 23:15 | arrête à 23h15 | para a las 23:15 | para às 23:15
90 | play until 11 | spiel bis elf | joue jusqu'à 23 heures | sigue tocando hasta las 11 | continua até as 11
90 | keep playing until 11 pm | spiel bis 23 Uhr weiter | continue jusqu'à 23 h | sigue hasta las once | toca até as onze
60 | stop at half past ten | um halb elf aufhören | arrête à 22 heures et demie | para a las diez y media | para às dez e meia
30 | sleep timer | Schlaftimer | minuteur | temporizador | temporizador
30 | set a sleep timer | stell einen Schlaftimer | mets un minuteur | pon un temporizador | coloca um temporizador
30 | until I fall asleep | bis ich einschlafe | jusqu'à ce que je m'endorme | hasta que me duerma | até eu dormir
30 | play until I'm asleep | spiel, bis ich eingeschlafen bin | joue jusqu'à ce que je dorme | toca hasta que me duerma | toca até eu adormecer
30 | stop when I'm asleep | hör auf, wenn ich eingeschlafen bin | arrête quand je dors | para cuando me duerma | para quando eu dormir
20 | only 20 more minutes | nur noch 20 Minuten | plus que 20 minutes | solo 20 minutos más | só mais 20 minutos
20 | 20 more minutes, then stop | noch 20 Minuten, dann aus | encore 20 minutes, puis arrête | 20 minutos más y luego para | mais 20 minutos e depois para
20 | fade out in 20 minutes | in 20 Minuten ausblenden | fondu dans 20 minutes
20 |  | in 20 Minuten ist Schluss | dans 20 minutes c'est fini
- | fade out in 10 seconds | in 10 Sekunden ausblenden
- | at the sea | am Meer | à la mer | en el mar | no mar
- | music for 11 pm | Musik für 23 Uhr
- | until the morning comes | bis zum Morgen | jusqu'au matin | hasta la mañana | até de manhã
- | 11 | elf | onze | once | onze
- | a rainy night at 3 am | eine Regennacht um 3 Uhr
- | go to 1:30 | zu 1:30 | va à 1:30 | ve a 1:30 | vai para 1:30
- | loop at 11
- | a las cinco de la tarde |  |  | a las cinco de la tarde
- | round midnight | um Mitternacht | à minuit | a medianoche | à meia-noite
`;

const WORDS = `
{"rate":2} | double speed | doppelte geschwindigkeit | deux fois plus vite | el doble de rápido | o dobro da velocidade
{"rate":2} | play it twice as fast | spiel es doppelt so schnell | joue-le deux fois plus vite | ponlo al doble de velocidad | toca com o dobro da velocidade
{"rate":2} | make it double speed | mach es doppelt so schnell | double la vitesse | doble velocidad | duas vezes mais rápido
{"rate":0.5} | half speed | halbe geschwindigkeit | deux fois plus lent | la mitad de velocidad | metade da velocidade
{"rate":0.5} | play it at half speed | spiel es halb so schnell | joue-le deux fois plus lentement | a mitad de velocidad | na metade da velocidade
{"rate":1} | normal speed | normale geschwindigkeit | vitesse normale | velocidad normal | velocidade normal
{"rate":1} | back to normal speed | wieder normales tempo | reviens à la vitesse normale | vuelve a la velocidad normal | volta à velocidade normal
{"rate":1.1} | 10% faster | 10% schneller | 10 % plus vite | 10% más rápido | 10% mais rápido
{"rate":0.95} | 5 percent slower | 5 prozent langsamer | 5 pour cent plus lent | 5 por ciento más lento | 5 por cento mais lento
{"rate":1.08} | faster by 8 percent | um 8 prozent schneller | plus rapide de 8 % | un 8 % más rápido | uns 8% mais rápido
{"low":-1} | cut the bass | schneid den bass raus | coupe la basse | corta el bajo | corta o grave
{"low":-1} | kill the lows | bass raus | coupe les basses | quita los graves | tira os graves
{"low":-1} | no bass | kein bass | sans basse | sin bajo | sem baixo
{"low":-1} | take the bass out | nimm den bass raus | enlève les basses | saca los graves | tira o grave
{"low":0,"bass":true} | bring the bass back | bass wieder rein | remets les basses | devuelve los graves | traz o grave de volta
{"low":0,"bass":true} | bass back in | bring den bass zurück | ramène la basse | que vuelva el bajo | volta o grave
{"high":-1} | cut the highs | höhen raus | coupe les aigus | quita los agudos | tira os agudos
{"high":-1} | take the highs out | nimm die höhen raus | enlève les aigus | sin agudos | sem agudos
{"high":-1} | no treble | ohne höhen | sans les aigus | corta los agudos | corta os agudos
{"high":0} | highs back | höhen zurück | remets les aigus | devuelve los agudos | volta os agudos
{"high":0.5} | more treble | mehr höhen | plus d'aigus | más agudos | mais agudos
{"high":-0.5} | less treble | weniger höhen | moins d'aigus | menos agudos | menos agudos
{"mid":-1} | cut the mids | mitten raus | coupe les médiums | quita los medios | tira os médios
{"mid":0} | mids back | mitten zurück | remets les médiums | devuelve los medios | volta os médios
{"swirl":0.6} | phaser | phaser | phaser | phaser | phaser
{"swirl":0.6} | add a flanger | leg einen flanger drauf | ajoute un flanger | añade un flanger | coloca um flanger
{"swirl":0.6} | make it swirl | lass es wirbeln | fais-le tourbillonner | que haga remolinos | faz um redemoinho
{"swirl":0} | no phaser | ohne phaser | sans phaser | sin phaser | sem phaser
{"swirl":0} | turn off the flanger | flanger aus | enlève le flanger | quita el flanger | tira o flanger
{"sway":0.7} | pan it left to right | lass es von links nach rechts wandern | fais-le aller de gauche à droite | que vaya de izquierda a derecha | de esquerda para direita
{"sway":0.7} | side to side | hin und her | d'un côté à l'autre | de lado a lado | de um lado para o outro
{"sway":0.7} | make it 8d | mach es 8d | en 8d | ponlo en 8d | deixa em 8d
{"sway":0.7} | let it go around my head | lass es um meinen kopf kreisen | fais-le tourner autour de ma tête | que gire alrededor de mi cabeza | em volta da minha cabeça
{"wow":0.6} | out of tune | verstimmt | désaccordé | desafinado | desafinado
{"tone":-0.5} | filter it | filter drauf | ferme le filtre | cierra el filtro | fecha o filtro
{"tone":0} | open the filter | filter auf | ouvre le filtre | abre el filtro | abre o filtro
{"tone":-0.5} | low pass | tiefpass | passe-bas | paso bajo | passa-baixa
{"tone":0.45} | high pass | hochpass | passe-haut | paso alto | passa-alta
{"pads":{"chop":0.35}} | tremolo | tremolo | trémolo | trémolo | trêmolo
{"pads":{"chop":0.6}} | gate it | gate drauf | un gate | un gate | um gate
{"bpm":128} | make it 128 bpm | mach es 128 bpm | mets-le à 128 bpm | ponlo a 128 bpm | coloca em 128 bpm
{"wow":0.6,"swirl":0.6} | make it psychedelic | mach es psychedelisch | rends-le psychédélique | hazlo psicodélico | deixa psicodélico
{"sway":0.7} | from side to side | von Seite zu Seite | de gauche à droite | de un lado a otro | da esquerda para a direita
{"rate":0.5} | at half speed | mit halber Geschwindigkeit | à demi-vitesse | a media velocidad | à meia velocidade
{"rate":2} | double speed | doppelte Geschwindigkeit | vitesse double | velocidad doble | velocidade dobrada
`;
