/**
 * What people say when they want music and do not say how it sounds: what it is
 * for ("cooking", "the gym"), where they are ("by the sea"), what the day is
 * like ("fog", "Christmas"), and names a catalogue may not have ("jazz", "like
 * Burial"). Each row says what is heard then, and the words for it in English,
 * German, French, Spanish and Portuguese.
 *
 * One row for all five, so that a moment that is added is added everywhere.
 * What is wanted is said with the catalogue's own words; one that a catalogue
 * does not have finds nothing there and harms nothing.
 */

import { folded } from "./letters.js";

/** What a word means for the choice of music. */
export type Means = {
  /** Vibes and moods with weights: the more of them a piece has, the better. */
  feel?: Record<string, number>;
  /** Vibes that would spoil it, with weights: nobody wants a lament at a wedding. */
  less?: Record<string, number>;
  /** Genres, instruments, regions, eras ("Baroque era") with weights: the best one a piece has counts. */
  kinds?: Record<string, number>;
  /** 0 (still) to 1 (stirring). */
  energy?: number;
  /** With a beat one can move to, or without. */
  beat?: boolean;
  /** Better without singing: for what needs the words in one's own head. */
  unsung?: true;
  /** The people it is by, where the word is a country: a word of each name. */
  by?: readonly string[];
  /** A name for what this catalogue may not have, as it is written: "Boards of Canada". The rest is what comes nearest. */
  name?: string;
  /** One of `STYLES`: how it would be made here, where its kinds of music do not say it. */
  manner?: string;
};

type Row = readonly [Means, string, string, string, string, string];

const MOMENTS: readonly Row[] = [
  // ---- to move
  [
    {
      feel: { Playful: 1 },
      kinds: { House: 1, Techno: 0.9, "Drum & Bass": 0.8, Dubstep: 0.6 },
      energy: 0.8,
      beat: true,
    },
    "dance, dancing, danceable, dancefloor, dance floor, party, house party, parties, partying, club, clubbing, rave, raving, festival, new year, new year's eve, friday night, saturday night, going out, go out, night out, out tonight, on the town, bangers, banger",
    "tanzen, tanze, tanzbar, tanzmusik, tanzfläche, party, partys, feiern, klub, silvester, neujahr, freitagabend, samstagabend, abtanzen, ausgehen, weggehen, ausgang, club",
    "danser, danse, dansant, dansante, piste de danse, fête, faire la fête, nouvel an, boîte de nuit, boîte, vendredi soir, samedi soir, sort ce soir, sortir ce soir, club",
    "bailar, baile, bailable, pista de baile, fiesta, fiestas, discoteca, año nuevo, nochevieja, viernes noche, sábado noche, salir de noche, salir esta noche, de marcha, club",
    "dançar, dança, dançante, pista de dança, festa, festas, boate, discoteca, ano novo, sexta à noite, sábado à noite, sair à noite, sair hoje, noitada, balada, clube, club",
  ],
  [
    {
      feel: { Passionate: 0.8, Playful: 0.5 },
      kinds: { "Drum & Bass": 1, Techno: 0.9, Dubstep: 0.7, House: 0.7 },
      energy: 0.95,
      beat: true,
    },
    "gym, workout, work out, working out, training, exercise, exercising, fitness, sport, sports, run, running, jog, jogging, cycling, boxing, lifting, weights, cardio, sweat, marathon",
    "fitnessstudio, fitness, training, trainieren, workout, sport, laufen, joggen, rennen, radfahren, boxen, krafttraining, schwitzen, marathon",
    "salle de sport, sport, entraînement, entraîner, m'entraîner, musculation, courir, course, jogging, footing, vélo, boxe, fitness, transpirer, marathon",
    "gimnasio, deporte, entrenar, entrenamiento, entreno, correr, ejercicio, ciclismo, bicicleta, boxeo, pesas, sudar, fitness, maratón",
    "academia, ginásio, esporte, desporto, treinar, treino, correr, corrida, exercício, malhar, malhação, ciclismo, bicicleta, boxe, suar, fitness, maratona",
  ],
  [
    {
      feel: { Night: 0.6, Vast: 0.5, Dreamlike: 0.4 },
      kinds: { Electronic: 1, IDM: 1, House: 0.8 },
      energy: 0.55,
      beat: true,
    },
    "drive, driving, road, road trip, car, motorway, highway, motorbike, motorcycle, truck, night drive",
    "autofahren, autofahrt, fahren, fahrt, auto, autobahn, landstraße, roadtrip, motorrad, nachtfahrt, autoreise",
    "conduire, voiture, en voiture, route, autoroute, rouler, moto, trajet, trajets, longue route",
    "conducir, coche, carretera, autopista, manejar, moto, en carretera, viaje en coche, viaje por carretera",
    "dirigir, conduzir, carro, estrada, rodovia, autoestrada, moto, viagem de carro",
  ],
  [
    {
      feel: { Serene: 0.5, Morning: 0.5, Playful: 0.4, Dreamlike: 0.3 },
      less: { Dark: 0.8, Melancholic: 0.5 },
      energy: 0.4,
    },
    "walk, walking, stroll, strolling, wander",
    "spaziergang, spazieren, spazierengehen, bummeln",
    "balade, promenade, promener, me promener, marche, marcher",
    "paseo, pasear, caminar, caminata, andar",
    "passeio, passear, caminhar, caminhada, andar",
  ],
  [
    {
      feel: { Playful: 1, Passionate: 0.4 },
      less: { Dark: 0.7, Melancholic: 1, Sacred: 1 },
      energy: 0.75,
      beat: true,
    },
    "cleaning, clean, clean up, clean the house, clean my house, tidy, tidying, housework, chores, shower, upbeat, motivation, motivated, motivate, excited, get moving, dishes, wash the dishes, washing the dishes, washing up, laundry, ironing, vacuuming, pump me up, pumped, hype, hyped, energize, energizing",
    "putzen, aufräumen, haushalt, dusche, duschen, motivation, motiviert, motivieren, begeistert, geschirr, geschirr spülen, abwasch, abwaschen, wäsche, bügeln, staubsaugen, hausarbeit, schwung, in schwung, aufputschen",
    "ménage, ranger, nettoyer, douche, motivation, motivé, motivée, motiver, entraînant, entraînante, vaisselle, lessive, repassage, repasser, aspirateur, pêche, la pêche, patate, booster",
    "limpiar, limpieza, ordenar, ducha, motivación, motivado, motivada, motivar, platos, lavar los platos, fregar, colada, planchar, aspiradora, anímame, subidón",
    "limpar, limpeza, faxina, arrumar, chuveiro, motivação, motivado, motivada, animar, lavar a louça, lavar louça, lavar roupa, passar roupa, aspirador, me anima, anima, empolgado, empolgante",
  ],
  [
    {
      feel: { Dark: 0.6, Psychedelic: 0.7 },
      kinds: { Electronic: 1, IDM: 1, Dubstep: 0.9 },
      energy: 0.7,
      beat: true,
    },
    "gaming, game, games, gamer, video game, video games, boss fight",
    "zocken, gaming, videospiel, videospiele, computerspiel, computerspiele",
    "jeu vidéo, jeux vidéo, gaming",
    "videojuego, videojuegos, gaming",
    "videogame, videogames, jogo, jogos, jogar",
  ],

  // ---- for the head
  [
    { feel: { Serene: 0.7, Deep: 0.6 }, less: { Dark: 0.4 }, energy: 0.35, unsung: true },
    "focus, focused, focusing, concentrate, concentrating, concentration, productive, productivity",
    "konzentrieren, konzentration, konzentriert, fokus, fokussiert, produktiv",
    "concentrer, me concentrer, concentration, productif, productive",
    "concentrarme, concentrarse, concentrar, concentración, enfocarme, productivo, productiva",
    "concentrar, me concentrar, concentração, foco, focar, produtivo, produtiva",
  ],
  [
    {
      feel: { Serene: 0.7, Deep: 0.4 },
      less: { Dark: 0.6, Melancholic: 0.4 },
      energy: 0.4,
      unsung: true,
    },
    "work, working, office, desk",
    "arbeit, arbeiten, büro, schreibtisch",
    "travail, travailler, bureau",
    "trabajo, trabajar, oficina",
    "trabalho, trabalhar, escritório",
  ],
  [
    {
      feel: { Serene: 0.5, Deep: 0.6, Psychedelic: 0.3 },
      kinds: { Ambient: 1, IDM: 0.9, Electronic: 0.8 },
      energy: 0.45,
      unsung: true,
    },
    "coding, code, programming, hacking, debugging",
    "programmieren, coden, programmierung",
    "coder, programmer, programmation",
    "programar, programación",
    "programar, programação",
  ],
  [
    { feel: { Serene: 0.8, Deep: 0.4 }, less: { Dark: 0.6 }, energy: 0.3, unsung: true },
    "study, studying, homework, exam, exams, learn, learning, read, reading, book, books, writing, write, chess, playing chess, puzzle, puzzles, crossword, sudoku",
    "lernen, hausaufgaben, prüfung, prüfungen, lesen, buch, bücher, schreiben, schach, schach spielen, puzzle, kreuzworträtsel, sudoku",
    "étudier, réviser, révisions, devoirs, examen, examens, lire, lecture, livre, livres, écrire, échecs, jouer aux échecs, puzzle, mots croisés, sudoku",
    "estudiar, estudio, deberes, tareas, examen, exámenes, leer, lectura, libro, libros, escribir, ajedrez, jugar al ajedrez, puzle, crucigrama, sudoku",
    "estudar, estudo, tarefas, exame, prova, provas, ler, leitura, livro, livros, escrever, xadrez, jogar xadrez, quebra-cabeça, palavras cruzadas, sudoku",
  ],
  [
    { feel: { Serene: 0.7, Deep: 0.6 }, energy: 0.3 },
    "think, thinking, reflect, reflecting, contemplate, contemplation, ponder",
    "denken, nachdenken, grübeln, besinnung",
    "penser, réfléchir, réflexion, contempler, contemplation",
    "pensar, reflexionar, reflexión, contemplar, contemplación",
    "pensar, refletir, reflexão, contemplar, contemplação",
  ],
  [
    { feel: { Dreamlike: 0.9, Psychedelic: 0.4, Serene: 0.4 }, energy: 0.35 },
    "paint, painting, draw, drawing, creative, creativity, poetry, poem",
    "malen, zeichnen, kreativ, kreativität, gedicht, gedichte, basteln",
    "peindre, peinture, dessiner, dessin, créatif, créative, créativité, poésie, poème",
    "pintar, pintura, dibujar, dibujo, creativo, creativa, creatividad, poesía, poema",
    "pintar, pintura, desenhar, desenho, criativo, criativa, criatividade, poesia, poema",
  ],

  // ---- at home, at table, in bed
  [
    {
      feel: { Playful: 1, Morning: 0.4 },
      less: { Dark: 1, Melancholic: 0.8, Sacred: 0.6 },
      energy: 0.5,
    },
    "cook, cooking, kitchen, bake, baking, lunch, barbecue, bbq",
    "kochen, küche, backen, mittagessen, grillen",
    "cuisiner, cuisine, déjeuner, barbecue",
    "cocinar, cocina, hornear, almuerzo, barbacoa",
    "cozinhar, cozinha, assar, almoço, churrasco",
  ],
  [
    {
      feel: { Tender: 1, Serene: 0.6, Night: 0.5 },
      less: { Dark: 1, Psychedelic: 0.5 },
      energy: 0.3,
    },
    "dinner, supper, candlelight, candle, candles, guests, friends, family, parents, mother, mum, mom, father, dad, sister, brother, wife, husband, girlfriend, boyfriend, daughter, grandma, grandmother, grandpa, restaurant, wine, cocktail, cocktails, date, fireplace, fire, campfire, cosy, cozy",
    "abendessen, essen, kerzenlicht, kerze, kerzen, gäste, freunde, freunden, familie, eltern, mutter, mama, vater, papa, schwester, bruder, tochter, sohn, freundin, oma, opa, großeltern, restaurant, wein, cocktail, cocktails, date, kamin, feuer, lagerfeuer, gemütlich",
    "dîner, chandelles, chandelle, bougie, bougies, invités, amis, famille, parents, mère, maman, père, papa, sœur, frère, copine, copain, mamie, papi, grand-mère, restaurant, vin, cocktail, apéro, apéritif, cheminée, feu, feu de camp, rendez-vous, douillet, chaleureux",
    "cena, cenar, velas, vela, invitados, amigos, familia, madre, mamá, padre, papá, hermana, hermano, hija, hijo, abuela, abuelo, abuelos, restaurante, vino, cóctel, chimenea, fuego, hoguera, cita, acogedor, acogedora",
    "jantar, velas, vela, convidados, amigos, família, mãe, mamãe, pai, papai, irmã, irmão, namorada, namorado, filha, filho, avó, avô, restaurante, vinho, coquetel, lareira, fogo, fogueira, encontro, aconchegante",
  ],
  [
    {
      feel: { Morning: 1, Playful: 0.4, Tender: 0.4 },
      less: { Dark: 1, Melancholic: 0.7 },
      energy: 0.35,
    },
    "breakfast, brunch, coffee, cafe, sunday, sunday morning, alarm clock",
    "frühstück, brunch, kaffee, café, sonntag, sonntagmorgen, wecker",
    "petit déjeuner, brunch, café, dimanche, dimanche matin",
    "desayuno, desayunar, brunch, café, domingo, despertador",
    "café da manhã, pequeno almoço, brunch, café, domingo, despertador",
  ],
  [
    { feel: { Serene: 1, Tender: 0.6 }, less: { Dark: 0.8 }, energy: 0.15 },
    "tea, home, the house, my house, sofa, couch, blanket, cuddle, cuddling, massage, spa, bath, bathtub, bubble bath, sauna, recover, recovery, rest, resting, sick, ill, headache, hangover, unwind, tired, stressed, stress, anxious, anxiety, background, background music, afternoon, nervous, end of the day, after work, long day",
    "tee, zuhause, daheim, heimat, sofa, decke, kuscheln, massage, badewanne, sauna, erholen, erholung, ausruhen, krank, kopfschmerzen, abschalten, müde, gestresst, stress, nervös, ängstlich, hintergrund, hintergrundmusik, feierabend, nachmittag, nach der arbeit, ende des tages",
    "un thé, du thé, à la maison, la maison, canapé, couverture, câlin, câlins, massage, bain, sauna, récupérer, reposer, repos, malade, mal de tête, fatigué, fatiguée, stressé, stressée, stress, anxieux, anxieuse, arrière-plan, fond sonore, après-midi, nerveux, nerveuse, fin de journée, fin de la journée, après le travail",
    "un té, en casa, el hogar, hogar, sofá, manta, mimos, masaje, baño, bañera, sauna, recuperarme, descansar, descanso, enfermo, enferma, dolor de cabeza, cansado, cansada, estresado, estresada, estrés, ansioso, ansiosa, ansiedad, de fondo, tarde, nervioso, nerviosa, final del día, fin del día, después del trabajo",
    "chá, em casa, o lar, lar, sofá, cobertor, abraço, massagem, banho, banheira, sauna, recuperar, descansar, descanso, doente, dor de cabeça, cansado, cansada, estressado, estressada, estresse, stress, ansioso, ansiosa, ansiedade, de fundo, tarde, nervoso, nervosa, fim do dia, final do dia, depois do trabalho",
  ],
  [
    {
      feel: { Serene: 0.9, Dreamlike: 0.8 },
      less: { Dark: 0.6, Sacred: 0.4 },
      kinds: { Ambient: 1, IDM: 0.7, Electronic: 0.8 },
      energy: 0.3,
    },
    "chill, chilling, chilled, chillout, chill out, lounge, mellow, laid back, easy listening",
    "chillen, chillig, gechillt, chillout, lounge, locker, runterkommen",
    "chill, chiller, posé, lounge, détente, me détendre, se détendre, décompresser, décrocher",
    "chill, chillout, lounge, relajo, desconectar, desconexión, relajarme, relajarse",
    "chill, chillout, lounge, desligar, desacelerar, me desligar, descontrair",
  ],
  [
    {
      feel: { Serene: 1, Sacred: 0.5, Vast: 0.4 },
      less: { Dark: 1, Passionate: 0.6 },
      kinds: { Ambient: 1, World: 0.8, "Early music": 0.6 },
      energy: 0.1,
    },
    "yoga, stretching, breathe, breathing, mindfulness, mindful, zen, tai chi, pilates, meditate, meditating, meditation",
    "yoga, dehnen, atmen, atmung, achtsamkeit, zen, pilates, meditieren, meditation",
    "yoga, étirements, respirer, respiration, pleine conscience, zen, pilates, méditer, méditation",
    "yoga, estiramientos, respirar, respiración, atención plena, zen, pilates, meditar, meditación",
    "ioga, yoga, alongamento, respirar, respiração, atenção plena, zen, pilates, meditar, meditação",
  ],
  [
    {
      feel: { Tender: 1, Serene: 1, Night: 0.6 },
      less: { Dark: 1, Passionate: 0.6, Psychedelic: 0.5 },
      energy: 0.05,
    },
    "lullaby, lullabies, baby, babies, bedtime, nap, insomnia, not sleep, goodnight, good night",
    "schlaflied, schlaflieder, wiegenlied, baby, babys, schlafenszeit, mittagsschlaf, schlaflos, schlaflosigkeit, nicht schlafen, gute nacht",
    "berceuse, berceuses, bébé, sieste, insomnie, pas dormir, pas à dormir, bonne nuit",
    "nana, canción de cuna, bebé, siesta, insomnio, no puedo dormir, no dormir, buenas noches",
    "canção de ninar, ninar, bebê, bebé, soneca, sesta, insônia, insónia, não consigo dormir, não dormir, boa noite",
  ],

  // ---- days that are not like others
  [
    {
      feel: { Playful: 1, Morning: 0.5, Tender: 0.3 },
      less: { Dark: 1, Melancholic: 1 },
      energy: 0.6,
    },
    "birthday, celebrate, celebrating, celebration, graduation, congratulations, good mood, great mood, feel good, uplifting, cheer me up",
    "geburtstag, feier, jubiläum, glückwunsch, gute laune, gute stimmung, aufheitern, aufmuntern",
    "anniversaire, fêter, célébrer, célébration, félicitations, bonne humeur, remonter le moral",
    "cumpleaños, celebrar, celebración, aniversario, felicidades, buen humor, animarme",
    "aniversário, festejar, celebrar, celebração, comemorar, parabéns, bom humor, me animar",
  ],
  [
    {
      feel: { Tender: 1, Passionate: 0.5, Morning: 0.5, Sacred: 0.3 },
      less: { Dark: 1, Melancholic: 1, Psychedelic: 0.6 },
      energy: 0.35,
    },
    "wedding, marriage, bride, ceremony, engagement, anniversary",
    "hochzeit, trauung, braut, zeremonie, verlobung, jahrestag",
    "mariage, mariée, cérémonie, fiançailles",
    "boda, novia, ceremonia",
    "casamento, noiva, cerimônia, cerimónia, noivado",
  ],
  [
    {
      feel: { Melancholic: 1, Sacred: 0.9, Tender: 0.3 },
      less: { Playful: 1, Psychedelic: 0.5 },
      energy: 0.2,
    },
    "funeral, mourning, mourn, farewell, goodbye, death, died, loss, cemetery, remembrance",
    "beerdigung, trauerfeier, trauer, trauern, abschied, tod, gestorben, verlust, friedhof, gedenken",
    "enterrement, funérailles, obsèques, deuil, adieu, mort, perte, cimetière",
    "funeral, entierro, duelo, luto, despedida, adiós, muerte, pérdida, cementerio",
    "funeral, enterro, luto, despedida, adeus, morte, perda, cemitério",
  ],
  [
    {
      feel: { Tender: 1, Sacred: 0.7, Dreamlike: 0.6, Morning: 0.4, Playful: 0.3 },
      less: { Dark: 1, Melancholic: 0.8, Passionate: 0.5 },
      kinds: {
        celesta: 1,
        Baroque: 0.9,
        choir: 0.8,
        Choral: 0.8,
        harp: 0.7,
        "string orchestra": 0.6,
      },
      energy: 0.35,
    },
    "christmas, xmas, advent, christmas eve, easter, christmas songs, christmas carols, carols",
    "weihnachten, weihnacht, weihnachtlich, heiligabend, advent, ostern, weihnachtslied, weihnachtslieder, weihnachtsmusik",
    "noël, avent, pâques, chants de noël",
    "navidad, navideño, navideña, nochebuena, adviento, pascua, villancico, villancicos",
    "natal, natalino, natalina, véspera de natal, advento, páscoa, músicas de natal, canções de natal",
  ],
  [
    {
      feel: { Playful: 1, Dreamlike: 0.7, Morning: 0.3 },
      less: { Dark: 1, Melancholic: 0.6, Passionate: 0.3 },
      energy: 0.45,
    },
    "kids, kid, child, children, toddler, cat, cats, kitten, dog, dogs, puppy, fairy tale, fairy, fairies, magic, magical, enchanted, circus",
    "kinder, kinderlied, katze, katzen, hund, hunde, märchen, märchenhaft, fee, feen, magie, magisch, zauber, zauberhaft, verzaubert, zirkus",
    "enfants, enfant, chat, chats, chien, chiens, conte, conte de fées, fée, fées, magie, magique, enchanté, enchantée, cirque",
    "niños, niño, niña, gato, gata, perro, perros, cuento, cuento de hadas, hada, hadas, magia, mágico, mágica, encantado, circo",
    "crianças, criança, gato, gata, cachorro, cão, conto de fadas, fada, fadas, magia, mágico, mágica, encantado, circo",
  ],

  // ---- where one is, and the weather there
  [
    {
      feel: { Dreamlike: 0.8, Serene: 0.7, Vast: 0.6 },
      less: { Dark: 0.5, Passionate: 0.4 },
      energy: 0.2,
    },
    "snow, snowy, snowing, snowfall, ice, icy, frost, frozen, arctic, northern lights",
    "schnee, verschneit, schneien, eis, eisig, frost, gefroren, arktis, nordlicht, nordlichter, polarlicht",
    "neige, enneigé, enneigée, glace, gel, glacé, arctique, aurore boréale",
    "nieve, nevada, nevar, hielo, helado, helada, ártico, aurora boreal",
    "neve, nevar, gelo, gelado, gelada, ártico, aurora boreal",
  ],
  [
    { feel: { Deep: 0.8, Night: 0.6, Melancholic: 0.4 }, energy: 0.3 },
    "winter, wintry, cold, colder",
    "winter, winterlich, kalt, kälte, kälter, frostig",
    "hiver, hivernal, froid, froide",
    "invierno, invernal, frío, fría",
    "inverno, invernal, frio, fria",
  ],
  [
    {
      feel: { Morning: 1, Playful: 0.6, Tender: 0.4 },
      less: { Dark: 1, Melancholic: 0.8 },
      energy: 0.4,
    },
    "spring, springtime, blossom",
    "frühling, frühlingshaft, blüte",
    "printemps, printanier, floraison",
    "primavera, primaveral, floración",
    "primavera, primaveril, floração",
  ],
  [
    {
      feel: { Morning: 1, Playful: 0.45, Vast: 0.3 },
      less: { Dark: 1, Melancholic: 1, Sacred: 0.5 },
      energy: 0.45,
    },
    "summer, summery, sun, sunny, sunshine, beach, island, tropical, pool",
    "sommer, sommerlich, sonne, sonnig, sonnenschein, strand, insel, tropisch, freibad",
    "été, estival, estivale, soleil, ensoleillé, ensoleillée, plage, île, tropical, piscine",
    "verano, veraniego, veraniega, sol, soleado, soleada, playa, isla, tropical, piscina",
    "verão, sol, ensolarado, ensolarada, praia, ilha, tropical, piscina",
  ],
  [
    { feel: { Rain: 0.8, Melancholic: 0.8, Tender: 0.3 }, energy: 0.3 },
    "autumn, fall leaves, november, grey, gray",
    "herbst, herbstlich, november, grau",
    "automne, automnal, automnale, novembre, gris",
    "otoño, otoñal, noviembre, gris",
    "outono, outonal, novembro, cinza",
  ],
  [
    { feel: { Rain: 1, Melancholic: 0.4, Dreamlike: 0.4, Tender: 0.3 }, energy: 0.3 },
    "rain, rainy, raining, raindrops, drizzle",
    "regen, regnerisch, regnet, regentropfen, nieselregen",
    "pluie, pluvieux, pluvieuse, pleut, gouttes de pluie",
    "lluvia, lluvioso, lluviosa, llueve, llovizna",
    "chuva, chuvoso, chuvosa, chovendo, garoa",
  ],
  [
    { feel: { Dreamlike: 0.9, Tender: 0.6, Night: 0.6 }, energy: 0.3 },
    "sunset, sundown, dusk, twilight, golden hour",
    "sonnenuntergang, dämmerung, abenddämmerung, abendrot",
    "coucher de soleil, crépuscule",
    "atardecer, puesta de sol, anochecer, crepúsculo, ocaso",
    "pôr do sol, entardecer, anoitecer, crepúsculo",
  ],
  [
    { feel: { Vast: 1, Serene: 0.7, Dreamlike: 0.6 }, energy: 0.25 },
    "sea, ocean, waves, water, lake, river, waterfall, coast, sailing, seaside, shore",
    "meer, ozean, wellen, wasser, fluss, wasserfall, küste, segeln, meeresrauschen, nordsee, ostsee, hafen, see",
    "mer, océan, vagues, eau, lac, rivière, cascade, voile, bord de mer, littoral, rivage",
    "mar, océano, olas, agua, lago, río, costa, navegar, orilla, orilla del mar, litoral",
    "mar, oceano, ondas, água, lago, rio, costa, navegar, beira-mar, à beira-mar, litoral",
  ],
  [
    { feel: { Serene: 0.9, Morning: 0.8, Dreamlike: 0.5 }, less: { Dark: 0.8 }, energy: 0.25 },
    "forest, woods, tree, trees, nature, garden, gardening, flowers, flower, birds, bird, meadow, countryside, picnic, park",
    "wald, bäume, natur, garten, gartenarbeit, gärtnern, blumen, vögel, vogel, wiese, picknick, park",
    "forêt, bois, arbres, nature, jardin, fleurs, oiseaux, prairie, campagne, pique-nique, parc",
    "bosque, árboles, naturaleza, jardín, flores, pájaros, pradera, picnic, parque",
    "floresta, bosque, árvores, natureza, jardim, flores, pássaros, piquenique, parque",
  ],
  [
    { feel: { Vast: 1, Morning: 0.5 }, energy: 0.4 },
    "mountain, mountains, hike, hiking, climb, climbing, summit, alps, hills",
    "berg, berge, wandern, wanderung, klettern, gipfel, alpen",
    "montagne, montagnes, randonnée, grimper, sommet, alpes",
    "montaña, montañas, senderismo, escalar, cumbre, alpes, sierra",
    "montanha, montanhas, trilha, escalar, cume, serra, alpes",
  ],
  [
    { feel: { Vast: 0.9, Dreamlike: 0.7 }, energy: 0.4 },
    "travel, travelling, traveling, trip, journey, train, plane, flight, flying, airport, wanderlust, adventure, holiday, holidays, vacation",
    "reise, reisen, unterwegs, zug, zugfahrt, flugzeug, flug, fliegen, flughafen, fernweh, abenteuer, urlaub, ferien",
    "voyage, voyager, train, avion, vol, voler, aéroport, aventure, vacances",
    "viaje, viajar, tren, avión, vuelo, volar, aeropuerto, aventura, vacaciones",
    "viagem, viajar, trem, comboio, avião, voo, voar, aeroporto, aventura, férias",
  ],
  [
    {
      feel: { Vast: 1, Dreamlike: 0.8, Night: 0.6 },
      kinds: { Ambient: 1, Electronic: 0.9, IDM: 0.8, Piano: 0.6 },
      energy: 0.3,
    },
    "space, outer space, cosmos, cosmic, stars, starry, moon, galaxy, universe, planet, planets, astronaut, stargazing, milky way",
    "weltraum, weltall, kosmos, kosmisch, sterne, sternenhimmel, mond, galaxie, universum, planet, planeten, astronaut, milchstraße",
    "espace, cosmos, cosmique, étoiles, étoilé, étoilée, lune, galaxie, univers, planète, planètes, astronaute, voie lactée",
    "espacio, cosmos, cósmico, cósmica, estrellas, estrellado, estrellada, luna, galaxia, universo, planeta, planetas, astronauta, vía láctea",
    "espaço, cosmos, cósmico, cósmica, estrelas, estrelado, estrelada, lua, galáxia, universo, planeta, planetas, astronauta, via láctea",
  ],
  [
    { feel: { Dreamlike: 1, Vast: 0.6, Rain: 0.4 }, energy: 0.2 },
    "cloud, clouds, cloudy, fog, foggy, mist, misty, sky, wind, windy, breeze",
    "wolken, wolke, bewölkt, nebel, neblig, dunst, himmel, wind, windig, brise",
    "nuage, nuages, nuageux, brouillard, brume, brumeux, ciel, vent, brise",
    "nube, nubes, nublado, niebla, bruma, viento, brisa, cielo",
    "nuvem, nuvens, nublado, neblina, névoa, vento, brisa, céu",
  ],
  [
    {
      feel: { Dark: 1, Passionate: 0.9, Rain: 0.5 },
      less: { Sacred: 0.7, Serene: 1, Melancholic: 0.7 },
      energy: 0.75,
    },
    "storm, stormy, thunder, thunderstorm, lightning",
    "sturm, stürmisch, gewitter, donner, blitz",
    "orage, orageux, tempête, tonnerre, foudre",
    "tormenta, tempestad, trueno, relámpago",
    "tempestade, tormenta, trovão, relâmpago",
  ],
  [
    { feel: { Vast: 1, Psychedelic: 0.6 }, kinds: { World: 1, Ambient: 0.9 }, energy: 0.3 },
    "desert, dunes, oasis",
    "wüste, dünen, oase",
    "désert, dunes, oasis",
    "desierto, dunas, oasis",
    "deserto, dunas, oásis",
  ],
  [
    {
      feel: { Night: 0.9, Dark: 0.4 },
      kinds: { Electronic: 1, Techno: 0.9, IDM: 0.9 },
      energy: 0.6,
    },
    "city, urban, street, streets, neon, downtown, subway, skyline, berlin",
    "stadt, urban, straßen, neon, u-bahn, großstadt, berlin",
    "ville, urbain, urbaine, rue, rues, néon, métro, berlin",
    "ciudad, urbano, urbana, calle, calles, neón, metro, berlín",
    "cidade, urbano, urbana, rua, ruas, neon, metrô, berlim",
  ],
  [
    {
      feel: { Dark: 0.6, Deep: 0.6, Night: 0.5 },
      less: { Playful: 0.4, Sacred: 0.6 },
      kinds: { Techno: 1, House: 0.8, Dubstep: 0.8, "Drum & Bass": 0.7 },
      energy: 0.7,
      beat: true,
    },
    "underground, warehouse, basement, strobe, after hours, afterparty",
    "untergrund, underground, lagerhalle, stroboskop, afterhour, afterparty",
    "underground, souterrain, souterraine, entrepôt, stroboscope",
    "underground, subterráneo, subterránea, sótano, estroboscópica",
    "underground, subterrâneo, subterrânea, porão, galpão, estroboscópica",
  ],
  // clubs, and what they are known for
  [
    {
      feel: { Dark: 0.8, Deep: 0.5, Night: 0.5 },
      less: { Playful: 0.4, Sacred: 0.6 },
      kinds: { Techno: 1, House: 0.6, "Drum & Bass": 0.5 },
      energy: 0.8,
      beat: true,
    },
    "bunker, berghain, tresor, industrial hall, power station",
    "bunker, berghain, tresor, industriehalle, fabrikhalle",
    "bunker, berghain, tresor, hangar, usine, friche industrielle",
    "búnker, berghain, tresor, nave industrial, fábrica",
    "bunker, berghain, tresor, fábrica, armazém",
  ],
  [
    {
      feel: { Deep: 0.6, Dark: 0.4, Playful: 0.4 },
      kinds: { "Drum & Bass": 1, Dubstep: 0.95 },
      energy: 0.85,
      beat: true,
    },
    "sound system, soundsystem, bass night, bass music, jungle night",
    "soundsystem, bassmusik, bassnacht, jungle nacht",
    "sound system, bass music, soirée bass",
    "sound system, bass music, noche de bass",
    "sound system, bass music, noite de bass",
  ],
  [
    {
      feel: { Playful: 0.8, Morning: 0.4 },
      less: { Dark: 0.6, Melancholic: 0.5, Sacred: 0.6 },
      kinds: { House: 1, Electronic: 0.8, Techno: 0.5, IDM: 0.4 },
      energy: 0.6,
      beat: true,
    },
    "rooftop, roof terrace, terrace, beach club, beach party, pool party, open air, ibiza, hacienda, panorama bar",
    "dachterrasse, terrasse, rooftop, beach club, strandparty, strandfest, poolparty, open air, ibiza, hacienda, panorama bar",
    "rooftop, toit, toit-terrasse, terrasse, beach club, plage privée, pool party, plein air, ibiza, hacienda, panorama bar",
    "azotea, terraza, rooftop, beach club, fiesta en la playa, pool party, aire libre, ibiza, hacienda, panorama bar",
    "rooftop, terraço, laje, beach club, festa na praia, pool party, ar livre, ibiza, hacienda, panorama bar",
  ],
  [
    {
      feel: { Serene: 0.6, Dreamlike: 0.7, Night: 0.3 },
      less: { Dark: 0.6, Passionate: 0.3, Sacred: 0.5 },
      kinds: { Electronic: 1, IDM: 0.8, Ambient: 0.8, House: 0.7 },
      energy: 0.4,
    },
    "bar, beach bar, hotel bar, cocktail bar, wine bar, sundowner, café del mar, balearic, hotel, lobby, shop, boutique, coffee shop",
    "bar, strandbar, hotelbar, cocktailbar, weinbar, sundowner, café del mar, balearisch, hotel, lobby, laden, boutique, geschäft",
    "bar, bar de plage, bar d'hôtel, bar à cocktails, bar à vin, café del mar, hôtel, lobby, magasin, boutique",
    "bar, chiringuito, bar de playa, bar de hotel, coctelería, café del mar, balear, hotel, vestíbulo, tienda, boutique",
    "bar, bar de praia, quiosque, bar de hotel, bar de vinhos, café del mar, hotel, saguão, loja, boutique",
  ],
  [
    {
      feel: { Vast: 0.6, Dreamlike: 0.7, Deep: 0.4 },
      less: { Playful: 0.3, Passionate: 0.4 },
      kinds: { Ambient: 1, IDM: 0.8, Electronic: 0.6, Piano: 0.3 },
      energy: 0.25,
      unsung: true,
    },
    "gallery, vernissage, exhibition, art show, museum, installation",
    "galerie, vernissage, ausstellung, museum, kunstausstellung, installation",
    "galerie, vernissage, exposition, expo, musée, installation",
    "galería, inauguración, exposición, museo, instalación",
    "galeria, vernissage, exposição, museu, instalação",
  ],
  [
    { feel: { Night: 1, Dark: 0.8, Melancholic: 0.4 }, less: { Playful: 0.6 }, energy: 0.35 },
    "film noir, noir, detective, detectives, spy, spies, secret agent, smoky, smoky bar",
    "film noir, detektiv, detektive, spion, spione, geheimagent, verraucht, verrauchte bar",
    "film noir, détective, détectives, espion, espionnage, agent secret, enfumé, bar enfumé",
    "cine negro, detective, detectives, espía, espías, agente secreto, bar lleno de humo",
    "film noir, filme noir, cinema noir, noir, detetive, detetives, espião, agente secreto, bar enfumaçado",
  ],
  [
    { feel: { Sacred: 1, Vast: 0.4 }, kinds: { choir: 1, organ: 1, Choral: 1 }, energy: 0.3 },
    "church, pray, praying, cathedral, temple, monastery, monk, monks, angel, angels, heaven, heavenly, god, divine",
    "kirche, beten, kathedrale, tempel, kloster, mönche, engel, himmlisch, gott, göttlich",
    "église, cathédrale, temple, monastère, moines, ange, anges, paradis, dieu, divin",
    "iglesia, rezar, catedral, templo, monasterio, monjes, ángel, ángeles, dios, divino",
    "igreja, rezar, orar, catedral, templo, mosteiro, monges, anjo, anjos, deus, divino",
  ],

  // ---- what one feels, in other words than the catalogue's
  [
    {
      feel: { Tender: 0.9, Passionate: 0.8, Night: 0.3 },
      less: { Dark: 0.7, Psychedelic: 0.4, Sacred: 0.4 },
      energy: 0.35,
    },
    "love, making love, sex, romantic, romance, in love, slow dance, slow dancing, sexy, sensual, kiss, kissing, intimate, lovers, valentine, valentine's day, falling in love, fall in love, crush, honeymoon, date night",
    "liebe, sex, liebeslied, romantisch, romantik, sexy, sinnlich, kuss, küssen, intim, verführerisch, valentinstag, verliebt, verlieben, flitterwochen",
    "amour, sexe, romantique, sexy, sensuel, sensuelle, baiser, intime, amants, séduction, saint-valentin, amoureux, amoureuse, tomber amoureux, lune de miel",
    "amor, romántico, romántica, sexy, sensual, beso, besos, íntimo, íntima, amantes, san valentín, enamorado, enamorada, enamorados, enamorarme, luna de miel",
    "amor, romântico, romântica, sexy, sensual, beijo, beijos, íntimo, íntima, amantes, dia dos namorados, apaixonado, apaixonada, apaixonados, apaixonar, lua de mel",
  ],
  [
    { feel: { Dreamlike: 1, Vast: 0.8, Psychedelic: 0.4 }, energy: 0.25 },
    "disappear, get lost, get lost in, lose myself, escape, drift away, float away, daydream, daydreaming",
    "verschwinden, verlieren, abtauchen, wegdriften, tagträumen, tagtraum",
    "disparaître, m'évader, évader, évasion, me perdre, rêvasser",
    "desaparecer, perderme, escapar, evadirme, evasión, soñar despierto",
    "desaparecer, sumir, me perder, fugir, escapar, sonhar acordado",
  ],
  [
    {
      feel: { Passionate: 1, Playful: 0.7, Vast: 0.5 },
      less: { Serene: 0.6, Melancholic: 0.5 },
      energy: 0.85,
    },
    "euphoric, euphoria, ecstatic, ecstasy, thrilling, adrenaline",
    "euphorisch, euphorie, ekstatisch, ekstase, berauschend, adrenalin",
    "euphorique, euphorie, extatique, extase, grisant, grisante, adrénaline",
    "eufórico, eufórica, euforia, extático, extática, éxtasis, adrenalina",
    "eufórico, eufórica, euforia, extático, extática, êxtase, adrenalina",
  ],
  [
    { feel: { Tender: 0.6, Playful: 0.5, Dreamlike: 0.3 }, less: { Dark: 0.3 }, energy: 0.45 },
    "melodic, melodious, catchy",
    "melodisch, eingängig, ohrwurm",
    "mélodique, mélodieux, mélodieuse, entêtant, entêtante",
    "melódico, melódica, melodioso, melodiosa, pegadizo, pegadiza",
    "melódico, melódica, melodioso, melodiosa, chiclete",
  ],
  [
    {
      feel: { Tender: 0.8, Dreamlike: 0.6, Passionate: 0.4, Serene: 0.4 },
      less: { Dark: 0.4, Psychedelic: 0.3 },
      energy: 0.35,
    },
    "beautiful, beauty, lovely, gorgeous, breathtaking, sublime, touching, goosebumps",
    "schön, schöne, schönes, schönen, wunderschön, bezaubernd, berührend, ergreifend, atemberaubend, gänsehaut",
    "beau, belle, beaux, belles, beauté, magnifique, sublime, émouvant, émouvante, bouleversant, bouleversante, touchant, touchante, frissons",
    "bonito, bonita, hermoso, hermosa, bello, bella, precioso, preciosa, belleza, conmovedor, conmovedora, emotivo, emotiva, piel de gallina",
    "bonito, bonita, lindo, linda, belo, bela, beleza, maravilhoso, maravilhosa, comovente, tocante, arrepios",
  ],
  [
    { feel: { Melancholic: 1, Passionate: 0.5, Tender: 0.4 }, energy: 0.25 },
    "cry, crying, tears, weep, depressed, broken, heartbroken, heartbreak, break up, breakup, broke up, broken up, breaking up, dumped, divorce, hurt, miss you, missing you, alone, loneliness, solitude, homesick, regret, sorrow, pain, miss her, miss him, i miss",
    "weinen, tränen, deprimiert, gebrochenes herz, liebeskummer, trennung, schluss gemacht, getrennt, verlassen, scheidung, verletzt, vermisse, vermissen, allein, alleine, einsamkeit, heimweh, reue, kummer, schmerz, fehlt mir, fehlst mir",
    "pleurer, larmes, déprimé, déprimée, cœur brisé, rupture, rompu, quitté, quittée, séparation, divorce, blessé, blessée, tu me manques, seul, seule, solitude, regret, chagrin, douleur, me manque, me manques, manque",
    "llorar, lágrimas, deprimido, deprimida, corazón roto, ruptura, rompimos, roto, separación, divorcio, herido, herida, echo de menos, desamor, soledad, nostalgia, pena, dolor, la extraño, lo extraño, te extraño",
    "chorar, lágrimas, deprimido, deprimida, coração partido, terminamos, terminei, separação, divórcio, ferido, ferida, sinto falta, sozinho, sozinha, solidão, desilusão, desilusão amorosa, saudades, mágoa, dor, sinto falta dela, sinto falta dele, sinto falta de você",
  ],
  [
    { feel: { Melancholic: 0.8, Tender: 0.7, Dreamlike: 0.4 }, energy: 0.3 },
    "nostalgia, memories, memory, childhood, remember, remembering, past, yesterday",
    "nostalgie, nostalgisch, erinnerungen, erinnerung, kindheit, früher, vergangenheit",
    "souvenirs, souvenir, enfance, autrefois, temps passé",
    "recuerdos, recuerdo, infancia, antaño, pasado",
    "lembranças, lembrança, memórias, infância, antigamente, passado",
  ],
  [
    {
      feel: { Passionate: 1, Dark: 0.9 },
      less: { Serene: 1, Sacred: 0.7, Tender: 0.7 },
      kinds: { Dubstep: 1, orchestra: 0.8 },
      energy: 0.85,
    },
    "angry, anger, rage, furious, fury, aggressive, aggression, brutal, violent, hard, harder, heavy, revenge, war, battle, fight",
    "wütend, wut, zornig, zorn, aggressiv, aggression, brutal, hart, härter, heftig, rache, krieg, kampf, schlacht, schwer, wuchtig, wucht",
    "en colère, colère, furieux, furieuse, rage, agressif, agressive, brutal, violent, violente, dur, guerre, bataille, combat, vengeance, lourd, lourde",
    "enfadado, enfadada, enojado, enojada, furioso, furiosa, ira, rabia, agresivo, agresiva, brutal, violento, violenta, duro, dura, guerra, batalla, venganza, pesado, pesada",
    "zangado, zangada, raiva, furioso, furiosa, ira, agressivo, agressiva, brutal, violento, violenta, pesado, pesada, guerra, batalha, vingança",
  ],
  [
    {
      feel: { Morning: 0.9, Playful: 0.8, Vast: 0.4 },
      less: { Dark: 1, Melancholic: 0.8 },
      energy: 0.55,
    },
    "hope, hopeful, joy, joyous, optimistic, positive, inspire, inspiring, inspiration, inspired, freedom, free, smile, laugh, victory, triumph, triumphant, proud, confident, confidence",
    "hoffnung, hoffnungsvoll, optimistisch, positiv, inspirierend, inspiration, freiheit, frei, lächeln, lachen, sieg, triumph, stolz, selbstbewusst",
    "espoir, optimiste, positif, positive, inspirant, inspirante, inspiration, liberté, libre, sourire, rire, victoire, triomphe, fier, fière",
    "esperanza, optimista, positivo, positiva, inspirador, inspiradora, inspiración, libertad, libre, sonrisa, reír, victoria, triunfo, orgulloso, orgullosa",
    "esperança, otimista, positivo, positiva, inspirador, inspiradora, inspiração, liberdade, livre, sorriso, rir, vitória, triunfo, orgulhoso, orgulhosa",
  ],
  [
    {
      feel: { Vast: 1, Passionate: 0.8 },
      kinds: { orchestra: 1, organ: 0.8, "string orchestra": 0.7 },
      energy: 0.55,
    },
    "heroic, hero, heroes, anthem, courage, brave, strength, majestic, royal, king, noble, monumental, powerful, dramatic, drama, cinematic, film, movie, movies, soundtrack, soundtracks, trailer, orchestral",
    "heldenhaft, held, helden, heldin, hymne, mut, mutig, selbstvertrauen, kraft, stärke, majestätisch, königlich, monumental, gewaltig, mächtig, dramatisch, drama, filmisch, film, filmmusik, soundtrack, kino, trailer, orchestral",
    "héroïque, héros, hymne, courage, courageux, courageuse, confiance, force, majestueux, majestueuse, royal, royale, monumental, puissant, puissante, dramatique, drame, film, musique de film, bande originale, bande-son, cinéma, orchestral",
    "heroico, heroica, héroe, héroes, himno, valor, valiente, coraje, confianza, fuerza, majestuoso, majestuosa, monumental, poderoso, poderosa, dramático, dramática, drama, película, banda sonora, cine, orquestal",
    "heroico, heroica, herói, heróis, hino, coragem, corajoso, corajosa, confiança, força, majestoso, majestosa, monumental, poderoso, poderosa, dramático, dramática, drama, filme, trilha sonora, banda sonora, cinema, orquestral",
  ],
  [
    {
      feel: { Dark: 1, Psychedelic: 0.6 },
      less: { Tender: 1, Serene: 0.7 },
      kinds: { organ: 1, orchestra: 0.9, Dubstep: 0.8, Techno: 0.7, choir: 0.6 },
      energy: 0.45,
    },
    "halloween, horror, scary, creepy, spooky, eerie, sinister, evil, ghost, ghosts, haunted, nightmare, vampire, witch, fear, tension, tense, suspense, thriller, crime",
    "halloween, horror, gruselig, schaurig, gespenstisch, böse, geister, albtraum, alptraum, vampir, hexe, angst, spannung, spannend, krimi, thriller, angespannt, spannungsvoll",
    "halloween, horreur, effrayant, effrayante, peur, angoissant, angoissante, angoisse, maléfique, fantôme, fantômes, hanté, cauchemar, vampire, sorcière, tension, suspense, thriller, polar, tendu, tendue",
    "halloween, horror, terror, miedo, aterrador, escalofriante, siniestro, siniestra, fantasma, fantasmas, pesadilla, vampiro, bruja, tensión, suspense, suspenso, thriller",
    "halloween, horror, terror, medo, assustador, assustadora, arrepiante, sinistro, sinistra, fantasma, fantasmas, pesadelo, vampiro, bruxa, tensão, suspense, thriller",
  ],
  [
    {
      feel: { Dark: 1, Vast: 0.9, Passionate: 0.5 },
      less: { Tender: 0.7 },
      energy: 0.5,
      manner: "night drive cinema",
    },
    "end of the world, apocalypse, apocalyptic, doom, doomsday",
    "ende der welt, weltuntergang, apokalypse, apokalyptisch, endzeit",
    "fin du monde, apocalypse, apocalyptique",
    "fin del mundo, apocalipsis, apocalíptico, apocalíptica",
    "fim do mundo, apocalipse, apocalíptico, apocalíptica",
  ],
  [
    {
      feel: { Psychedelic: 0.8, Night: 0.5, Dark: 0.4 },
      kinds: { IDM: 1, Techno: 0.9, Electronic: 0.8 },
      energy: 0.6,
    },
    "robot, robots, cyborg, the future, future, futuristic, cyberpunk, science fiction, sci-fi",
    "roboter, cyborg, zukunft, futuristisch, cyberpunk, science-fiction",
    "robot, robots, cyborg, futur, futuriste, cyberpunk, science-fiction",
    "robot, robots, cíborg, futuro, futurista, ciberpunk, ciencia ficción",
    "robô, robôs, ciborgue, futuro, futurista, cyberpunk, ficção científica",
  ],
  [
    { feel: { Psychedelic: 0.9, Sacred: 0.7, Dark: 0.3 }, energy: 0.35 },
    "mystic, mystical, ritual, shaman, esoteric, occult, ancient, tribal",
    "mystisch, ritual, schamane, esoterisch, uralt",
    "mystique, rituel, chaman, ésotérique, tribal",
    "místico, mística, ritual, chamán, esotérico, ancestral, tribal",
    "místico, mística, ritual, xamã, esotérico, ancestral, tribal",
  ],
  [
    {
      feel: { Psychedelic: 1, Dreamlike: 0.5 },
      kinds: { IDM: 1, Ambient: 0.7, World: 0.7 },
      energy: 0.45,
    },
    "stoned, weed, lsd, tripping, hallucination, kaleidoscope, alien, aliens, crazy, insane, wild, absurd, experimental, avant-garde, unusual, complex, mind-bending, chaotic, chaos, frantic, frenetic",
    "bekifft, kiffen, lsd, halluzination, kaleidoskop, außerirdisch, aliens, verrückt, irre, wild, absurd, experimentell, avantgarde, ungewöhnlich, komplex, irrsinnig, schräg, chaotisch, chaos, hektisch, wirr",
    "défoncé, défoncée, lsd, hallucination, extraterrestre, fou, folle, sauvage, absurde, expérimental, expérimentale, avant-garde, bizarre, insolite, complexe, hallucinant, hallucinante, planer, chaotique, chaos, frénétique",
    "colocado, lsd, alucinación, extraterrestre, loco, loca, salvaje, absurdo, experimental, vanguardia, inusual, insólito, complejo, compleja, alucinante, alucinado, caótico, caótica, caos, frenético",
    "chapado, lsd, alucinação, extraterrestre, louco, louca, selvagem, absurdo, experimental, vanguarda, incomum, insólito, complexo, complexa, alucinante, viajante, esquisito, esquisita, caótico, caótica, caos, frenético",
  ],
  [
    { feel: { Serene: 0.8, Deep: 0.6 }, energy: 0.1 },
    "minimal, minimalist, simple, sparse, empty, emptiness, silence, silent, pure",
    "minimal, minimalistisch, schlicht, leer, leere, stille, pur",
    "minimal, minimaliste, vide, silence, silencieux, silencieuse, épuré, épurée, pur, pure",
    "minimal, minimalista, sencillo, sencilla, simple, vacío, silencio, silencioso, silenciosa, puro, pura",
    "minimal, minimalista, simples, vazio, silêncio, silencioso, silenciosa, puro, pura",
  ],
  [
    { feel: { Playful: 1, Psychedelic: 0.5 }, energy: 0.6 },
    "bored, boring, fun, funny, silly, quirky, cheeky, adventurous",
    "gelangweilt, langweilig, langeweile, witzig, spaß, albern, frech",
    "ennui, ennuie, ennuyeux, drôle, amusant, amusante, marrant, rigolo",
    "aburrido, aburrida, aburrimiento, me aburro, gracioso, graciosa",
    "entediado, entediada, tédio, engraçado, engraçada",
  ],
  [
    {
      feel: { Serene: 0.7, Tender: 0.7 },
      less: { Dark: 0.6, Psychedelic: 0.4 },
      kinds: { Classical: 1, Piano: 1, harp: 1 },
      energy: 0.3,
    },
    "elegant, graceful, refined, classy, delicate, fragile",
    "elegant, anmutig, edel, zerbrechlich, filigran, fein",
    "élégant, élégante, raffiné, raffinée, délicat, délicate, fragile",
    "elegante, refinado, refinada, delicada, frágil",
    "elegante, refinado, refinada, frágil",
  ],

  // ---- what says nothing about music, though one of its words does
  [
    {},
    "i love, i'd love, we love, love to",
    "ich liebe, wir lieben",
    "j'aime, j'adore, j'aimerais",
    "me encanta, amo",
    "eu amo, adoro",
  ],

  // ---- what plays
  [
    { beat: true },
    "beat, beats, drum, drums, percussion, groove, grooves, groovy, rhythm, rhythmic",
    "beat, beats, schlagzeug, trommeln, percussion, groove, rhythmus, rhythmisch",
    "beat, beats, batterie, percussions, groove, rythme, rythmé, rythmée",
    "beat, beats, batería, percusión, groove, ritmo, rítmico, rítmica",
    "beat, beats, bateria, percussão, batida, batidas, groove, ritmo, rítmico, rítmica",
  ],
  [
    { kinds: { Dubstep: 1, "Drum & Bass": 1, Techno: 0.7 }, energy: 0.7, beat: true },
    "bass, heavy bass, subwoofer, deep bass",
    "bass, bässe, subwoofer, tiefer bass",
    "basse, basses, grosses basses, basses profondes",
    "graves, bajos potentes, bajos, bajo profundo, bajo pesado, bajo potente, mucho bajo",
    "graves, grave, subgrave, graves profundos, baixo pesado, baixo forte, baixão",
  ],
  [
    { energy: 0.9 },
    "loud, louder, turn it up, full volume",
    "laut, lauter, aufdrehen",
    "bruyant, bruyante, plus fort, à fond, fort, forte",
    "ruidoso, ruidosa, más fuerte, a todo volumen, fuerte, fuertes",
    "barulhento, barulhenta, mais alto, volume máximo, alto",
  ],
  [
    { kinds: { voice: 1, Opera: 1, choir: 0.8, Choral: 0.8 } },
    "singing, singer, vocals, vocal, voices, sung, lyrics, woman singing, man singing, female voice, male voice, female vocals, male vocals, female singer, male singer",
    "gesungen, sänger, sängerin, stimmen, gesungene, frauenstimme, männerstimme",
    "chanté, chantée, chanteur, chanteuse, voix de femme, voix d'homme",
    "cantado, cantada, cantante, voces, voz de mujer, voz de hombre, voz femenina, voz masculina",
    "cantado, cantada, cantor, cantora, vozes, voz de mulher, voz de homem, voz feminina, voz masculina",
  ],
  [
    {
      kinds: {
        "string orchestra": 1,
        "string quartet": 1,
        violin: 0.8,
        cello: 0.8,
        viola: 0.8,
      },
    },
    "strings, string music",
    "streicher, streichmusik, streichquartett, streichorchester",
    "cordes, instruments à cordes",
    "cuerdas, instrumentos de cuerda",
    "cordas, instrumentos de corda",
  ],
  [
    { kinds: { "bamboo flute": 1, shakuhachi: 0.9, "low whistle": 0.9 } },
    "flute, flutes",
    "flöte, flöten, querflöte",
    "flûte, flûtes",
    "flauta, flautas",
    "flauta, flautas",
  ],
  [
    { kinds: { "Medieval era": 1, "Renaissance era": 1, "Baroque era": 0.8 } },
    "old music, very old music, early music, ancient music, centuries old",
    "alte musik, sehr alte musik, jahrhundertealt, frühe musik",
    "musique ancienne, musiques anciennes, musique très ancienne",
    "música antigua, música muy antigua, músicas antiguas",
    "música antiga, música muito antiga, músicas antigas",
  ],
  [
    { kinds: { "Renaissance era": 1 } },
    "16th century, sixteenth century, 1500s",
    "16 jahrhundert",
    "xvie siècle, 16e siècle",
    "siglo xvi",
    "século xvi",
  ],
  [
    { kinds: { "Baroque era": 1 } },
    "17th century, seventeenth century, 1600s",
    "17 jahrhundert, barock, barockmusik",
    "xviie siècle, 17e siècle",
    "siglo xvii, barroco, barroca",
    "século xvii, barroco, barroca",
  ],
  [
    { kinds: { "Baroque era": 1, "Classical era": 1 } },
    "18th century, eighteenth century, 1700s",
    "18 jahrhundert",
    "xviiie siècle, 18e siècle",
    "siglo xviii",
    "século xviii",
  ],
  [
    { kinds: { "Romantic era": 1 } },
    "19th century, nineteenth century, 1800s, romantic era, romantic period",
    "19 jahrhundert",
    "xixe siècle, 19e siècle, romantisme",
    "siglo xix, romanticismo",
    "século xix, romantismo",
  ],
  [
    { kinds: { "Modern era": 1 } },
    "20th century, twentieth century, 1900s, impressionism, impressionist",
    "20 jahrhundert, impressionismus",
    "xxe siècle, 20e siècle, impressionnisme",
    "siglo xx, impresionismo",
    "século xx, impressionismo",
  ],
  [
    { by: ["debussy", "satie", "ravel", "saens"] },
    "french, france, paris",
    "französisch, frankreich, paris",
    "français, française, france, paris",
    "francés, francesa, francia, parís",
    "francês, francesa, frança, paris",
  ],
  [
    { by: ["bach", "beethoven", "brahms", "mendelssohn", "schumann", "pachelbel", "handel"] },
    "german, germany",
    "deutsch, deutschland",
    "allemand, allemande, allemagne",
    "alemán, alemana, alemania",
    "alemão, alemã, alemanha",
  ],
  [
    { by: ["mozart", "haydn", "schubert", "mahler", "beethoven"] },
    "austrian, austria, vienna, viennese",
    "österreichisch, österreich, wien",
    "autrichien, autrichienne, autriche, vienne",
    "austriaco, austriaca, austria, viena",
    "austríaco, austríaca, áustria, viena",
  ],
  [
    { by: ["vivaldi", "gesualdo", "monteverdi", "marcello"] },
    "italian, italy, venice, rome",
    "italienisch, italien, venedig, rom",
    "italien, italienne, italie, venise, rome",
    "italiano, italiana, italia, venecia, roma",
    "italiano, italiana, itália, veneza, roma",
  ],
  [
    { by: ["chopin"] },
    "polish, poland",
    "polnisch, polen",
    "polonais, polonaise, pologne",
    "polaco, polaca, polonia",
    "polonês, polonesa, polônia",
  ],
  [
    { by: ["grieg"] },
    "norwegian, norway, nordic, scandinavian, scandinavia",
    "norwegisch, norwegen, nordisch, skandinavisch, skandinavien",
    "norvégien, norvégienne, norvège, nordique, scandinave, scandinavie",
    "noruego, noruega, nórdico, nórdica, escandinavo, escandinavia",
    "norueguês, noruega, nórdico, nórdica, escandinavo, escandinávia",
  ],
  [
    { by: ["dvorak"] },
    "czech, bohemian, prague",
    "tschechisch, böhmisch, prag",
    "tchèque, prague",
    "checo, checa, praga",
    "tcheco, tcheca, praga",
  ],
  [
    { by: ["purcell", "tallis", "elgar"] },
    "english, england, british, britain, london",
    "englisch, england, britisch, london",
    "anglais, anglaise, angleterre, britannique, londres",
    "inglés, inglesa, inglaterra, británico, londres",
    "inglês, inglesa, inglaterra, britânico, londres",
  ],
  [
    { kinds: { Electronic: 1, IDM: 1, Ambient: 0.6 } },
    "electronica, electro music",
    "elektro, elektronische musik",
    "musique électro",
    "electrónica suave",
    "eletrônica suave",
  ],
];

/** Of music and people. A name is a name in all five languages. */
const NAMES: readonly (readonly [Means, string])[] = [
  [
    {
      feel: { Dreamlike: 0.7, Playful: 0.7, Night: 0.5 },
      kinds: { Piano: 1 },
      energy: 0.35,
      manner: "jazz trio",
    },
    "jazz, jazzy, jazzig, jazzístico, jazzística, swing, bebop, big band, bossa nova, Miles Davis, John Coltrane, Coltrane, Bill Evans, Chet Baker, Louis Armstrong, Duke Ellington, Keith Jarrett, Norah Jones",
  ],
  [
    { feel: { Playful: 1 }, kinds: { Piano: 1 }, energy: 0.55, manner: "ragtime" },
    "ragtime, stride piano, charleston, Scott Joplin, Joplin, Fats Waller",
  ],
  [
    { feel: { Melancholic: 1, Night: 0.8, Passionate: 0.6 }, energy: 0.35, manner: "trip hop" },
    "blues, bluesy, soul, soulful, r&b, rnb, motown, Amy Winehouse, Ray Charles, Nina Simone, Etta James, Adele, Billie Holiday",
  ],
  [
    {
      feel: { Sacred: 1, Passionate: 0.8 },
      kinds: { choir: 1 },
      energy: 0.5,
      manner: "still choir",
    },
    "gospel, spirituals",
  ],
  [
    {
      feel: { Playful: 1 },
      kinds: { House: 1, "Drum & Bass": 0.6, Techno: 0.5 },
      energy: 0.65,
      beat: true,
      manner: "deep house",
    },
    "funk, funky, disco, nu disco, boogie, Daft Punk, Jamiroquai, Bee Gees, Michael Jackson, Abba",
  ],
  [
    {
      feel: { Dark: 0.7, Night: 0.4 },
      kinds: { Dubstep: 1, "Drum & Bass": 0.7, IDM: 0.7 },
      energy: 0.45,
      beat: true,
      manner: "trip hop",
    },
    "hip hop, rap, trap, drill, grime, boom bap, phonk, Eminem, Drake, Kendrick Lamar, Kanye West, J Dilla, Snoop Dogg, 2Pac, Tupac",
  ],
  [
    {
      feel: { Dreamlike: 1, Serene: 0.7 },
      kinds: { Electronic: 1, IDM: 1, Ambient: 0.9 },
      energy: 0.3,
      beat: true,
      manner: "lo-fi beats",
    },
    "lo-fi, chillhop, lo-fi beats, lo-fi hip hop, study beats, Nujabes",
  ],
  [
    {
      feel: { Dreamlike: 0.8, Night: 0.8, Dark: 0.5 },
      kinds: { IDM: 1, Ambient: 0.8, Dubstep: 0.6 },
      energy: 0.4,
      beat: true,
      manner: "trip hop",
    },
    "trip hop, downtempo, Massive Attack, Portishead, Bonobo, Morcheeba, Thievery Corporation, Röyksopp, Moby, Zero 7, DJ Shadow, Nightmares on Wax",
  ],
  [
    {
      feel: { Passionate: 1, Dark: 0.5 },
      kinds: { "Drum & Bass": 1, Dubstep: 1, orchestra: 0.6 },
      energy: 0.8,
      manner: "synthwave",
    },
    "rock, hard rock, punk, grunge, indie, indie rock, garage rock, rock and roll, rock'n'roll, rock n roll, The Beatles, Beatles, Rolling Stones, Nirvana, Led Zeppelin, Coldplay, Foo Fighters, Red Hot Chili Peppers, Green Day, Linkin Park, Arctic Monkeys",
  ],
  [
    {
      feel: { Dark: 1, Passionate: 0.9 },
      kinds: { Dubstep: 1, "Drum & Bass": 0.7 },
      energy: 0.95,
      beat: true,
      manner: "broken machines",
    },
    "metal, heavy metal, death metal, black metal, hardcore, metalcore, industrial, Metallica, Rammstein, Iron Maiden, Slipknot, Black Sabbath, Nine Inch Nails",
  ],
  [
    {
      feel: { Psychedelic: 1, Dreamlike: 0.7, Vast: 0.5 },
      kinds: { Electronic: 1, IDM: 1, Ambient: 0.8 },
      energy: 0.45,
      manner: "night drive cinema",
    },
    "psychedelic rock, krautrock, prog rock, progressive rock, post rock, Pink Floyd, Tame Impala, Radiohead, Björk, King Crimson, Jimi Hendrix",
  ],
  [
    {
      feel: { Playful: 1, Passionate: 0.4 },
      kinds: { House: 1, Electronic: 0.6 },
      energy: 0.6,
      beat: true,
      manner: "synthwave",
    },
    "pop, pop music, charts, top 40, k-pop, schlager, Taylor Swift, Beyoncé, Rihanna, Lady Gaga, Madonna, Ed Sheeran, Justin Bieber, Dua Lipa, Billie Eilish, Ariana Grande, BTS, Blackpink",
  ],
  [
    {
      feel: { Tender: 1, Melancholic: 0.6 },
      kinds: { harp: 1, kora: 1, setar: 1, koto: 1, World: 0.8 },
      energy: 0.35,
      manner: "evening guitar",
    },
    "folk, folk music, country, country music, guitar, guitars, gitarre, guitare, guitarra, violão, cavaquinho, acoustic, akustisch, acoustique, acústico, acústica, singer-songwriter, bluegrass, fado, chanson française, ukulele, banjo, Bob Dylan, Johnny Cash, Leonard Cohen, Joni Mitchell, Bon Iver, Nick Drake",
  ],
  [
    {
      feel: { Melancholic: 0.6, Vast: 0.6 },
      kinds: { "low whistle": 1, harp: 0.7, World: 0.6 },
      energy: 0.3,
      manner: "ambient drift",
    },
    "celtic, irish, scottish, keltisch, irisch, celtique, irlandais, celta, irlandés, irlandês, Enya, Clannad, Loreena McKennitt",
  ],
  [
    {
      feel: { Playful: 0.7, Serene: 0.5 },
      kinds: { Dubstep: 1, House: 0.7, Electronic: 0.6 },
      energy: 0.45,
      beat: true,
      manner: "dub techno",
    },
    "reggae, ska, dancehall, dub, Bob Marley, Lee Perry, King Tubby",
  ],
  [
    {
      feel: { Playful: 1, Passionate: 0.7 },
      kinds: { House: 1, "Drum & Bass": 0.7, World: 0.5 },
      energy: 0.65,
      beat: true,
      manner: "deep house",
    },
    "latin, latino, latina, salsa, samba, reggaeton, reguetón, cumbia, merengue, bachata, mambo, mariachi, Shakira, Bad Bunny",
  ],
  [
    {
      feel: { Passionate: 1, Night: 0.6 },
      kinds: { violin: 1, cello: 0.9, "string quartet": 0.8 },
      energy: 0.5,
      manner: "tango",
    },
    "tango, milonga, Astor Piazzolla, Piazzolla, Carlos Gardel",
  ],
  [
    {
      feel: { Passionate: 1, Night: 0.5 },
      kinds: { setar: 1, sitar: 0.8, World: 0.8 },
      energy: 0.5,
      manner: "evening guitar",
    },
    "flamenco, spanish guitar, Paco de Lucía, Andrés Segovia, Tárrega",
  ],
  [
    {
      feel: { Playful: 0.9 },
      kinds: { "Sub-Saharan Africa": 1, House: 0.9 },
      energy: 0.6,
      manner: "deep house",
    },
    "afrobeat, afrobeats, afro house, amapiano, highlife, Fela Kuti, Ali Farka Touré, Toumani Diabaté",
  ],
  [
    {
      feel: { Vast: 0.8, Dreamlike: 0.5, Passionate: 0.5 },
      kinds: { Techno: 1, House: 0.9, Electronic: 0.7 },
      energy: 0.7,
      beat: true,
      manner: "melodic electronica",
    },
    "trance, psytrance, goa, eurodance, progressive house, melodic techno, Tiësto, Armin van Buuren, Paul van Dyk, Infected Mushroom, Deadmau5, Eric Prydz",
  ],
  [
    {
      feel: { Playful: 0.8, Passionate: 0.6 },
      kinds: { House: 1, Dubstep: 0.8, Techno: 0.7 },
      energy: 0.8,
      beat: true,
      manner: "deep house",
    },
    "edm, electro, electro house, big room, future bass, Avicii, David Guetta, Calvin Harris, Marshmello, Swedish House Mafia, Martin Garrix",
  ],
  [
    {
      feel: { Dark: 1, Psychedelic: 0.5 },
      kinds: { Techno: 1 },
      energy: 0.65,
      beat: true,
      manner: "dub techno",
    },
    "acid, acid techno, hard techno, minimal techno, Jeff Mills, Carl Cox, Charlotte de Witte, Amelie Lens, Richie Hawtin, Drexciya, Ben Klock, Adam Beyer, Nina Kraviz",
  ],
  [
    {
      feel: { Deep: 0.6, Dreamlike: 0.6, Dark: 0.5 },
      kinds: { Techno: 1, IDM: 0.6 },
      energy: 0.45,
      beat: true,
      manner: "dub techno",
    },
    "dub techno, deep techno, Basic Channel, Deepchord",
  ],
  [
    {
      feel: { Night: 1, Dark: 0.7, Rain: 0.3 },
      kinds: { Dubstep: 1, IDM: 0.7 },
      energy: 0.45,
      beat: true,
      manner: "night garage",
    },
    "garage, uk garage, 2-step, future garage, Burial, Jamie xx, The xx, Kode9, Mount Kimbie, James Blake, Four Tet",
  ],
  [
    {
      feel: { Dark: 1, Passionate: 0.7 },
      kinds: { Dubstep: 1 },
      energy: 0.7,
      beat: true,
      manner: "dubstep",
    },
    "brostep, Skrillex, Skream, Benga, Digital Mystikz, Excision, Rusko",
  ],
  [
    {
      feel: { Passionate: 0.8, Playful: 0.6 },
      kinds: { "Drum & Bass": 1 },
      energy: 0.8,
      beat: true,
      manner: "jungle",
    },
    "breakbeat, breakbeats, breakcore, big beat, neurofunk, Goldie, Roni Size, LTJ Bukem, Pendulum, Noisia, Andy C, Sub Focus, Netsky, High Contrast, The Prodigy, Prodigy, Chemical Brothers, Fatboy Slim, Squarepusher, Venetian Snares",
  ],
  [
    {
      feel: { Psychedelic: 1, Dreamlike: 0.6 },
      kinds: { IDM: 1 },
      energy: 0.5,
      manner: "broken machines",
    },
    "glitch, glitchy, glitchig, braindance, Aphex Twin, Autechre, Plaid, Arca, Flying Lotus, Amon Tobin, Jon Hopkins, Telefon Tel Aviv, Oneohtrix Point Never, Apparat, Moderat, Modeselektor, Mouse on Mars",
  ],
  [
    {
      feel: { Dreamlike: 1, Psychedelic: 0.5, Melancholic: 0.4 },
      kinds: { IDM: 1, Ambient: 0.8 },
      energy: 0.35,
      manner: "faded tape",
    },
    "hauntology, chillwave, Boards of Canada, Tycho, Ulrich Schnauss, Bibio",
  ],
  [
    {
      feel: { Night: 1, Dreamlike: 0.7, Vast: 0.5 },
      kinds: { Electronic: 1, IDM: 0.8 },
      energy: 0.5,
      beat: true,
      manner: "synthwave",
    },
    "synthwave, retrowave, vaporwave, synth pop, new wave, eighties, 80s, 1980s, achtziger, Kraftwerk, Jean-Michel Jarre, Vangelis, Tangerine Dream, Depeche Mode, Kavinsky, John Carpenter, Giorgio Moroder",
  ],
  [
    {
      feel: { Serene: 0.8, Vast: 0.8, Dreamlike: 0.6 },
      kinds: { Ambient: 1 },
      energy: 0.1,
      manner: "ambient drift",
    },
    "drone, new age, soundscape, soundscapes, Brian Eno, Stars of the Lid, Tim Hecker, William Basinski, Biosphere, Harold Budd, Hiroshi Yoshimura, Steve Roach, Sigur Rós",
  ],
  [
    {
      feel: { Tender: 0.9, Melancholic: 0.8, Dreamlike: 0.6 },
      kinds: { Piano: 1, Ambient: 0.7 },
      energy: 0.2,
      manner: "circles",
    },
    "neoclassical, modern classical, contemporary classical, neoklassik, Einaudi, Ludovico Einaudi, Yann Tiersen, Nils Frahm, Ólafur Arnalds, Max Richter, Yiruma, Hania Rani, Joep Beving, Jóhann Jóhannsson",
  ],
  [
    {
      feel: { Dreamlike: 0.7, Psychedelic: 0.7, Serene: 0.5 },
      kinds: { Ambient: 1, Piano: 0.9, gamelan: 1 },
      energy: 0.35,
      manner: "circles",
    },
    "minimal music, Philip Glass, Steve Reich, Terry Riley, Michael Nyman, John Cage",
  ],
  [
    { feel: { Sacred: 1, Serene: 0.9, Vast: 0.6 }, energy: 0.25, manner: "still choir" },
    "Arvo Pärt, John Tavener, Górecki, Eric Whitacre, Lauridsen",
  ],
  [
    {
      feel: { Vast: 1, Passionate: 0.7 },
      kinds: { orchestra: 1, Ambient: 0.6 },
      energy: 0.45,
      manner: "night drive cinema",
    },
    "Hans Zimmer, John Williams, Ennio Morricone, Morricone, Howard Shore, Ramin Djawadi, Joe Hisaishi, Lord of the Rings, Star Wars, Game of Thrones, Interstellar",
  ],
  [
    {
      feel: { Passionate: 1, Melancholic: 0.6 },
      kinds: { Piano: 1 },
      energy: 0.35,
      manner: "night piano",
    },
    "Liszt, Franz Liszt, Scriabin, Skrjabin, Fauré, Albéniz, Granados",
  ],
  [
    {
      feel: { Vast: 1, Passionate: 0.9, Dark: 0.4 },
      kinds: { orchestra: 1, "string quartet": 0.6 },
      energy: 0.5,
      manner: "evening strings",
    },
    "Wagner, Bruckner, Sibelius, Holst, Mussorgsky, Rimsky-Korsakov, Richard Strauss, Berlioz, Shostakovich, Schostakowitsch, Prokofiev, Prokofjew, Stravinsky, Strawinsky, Bartók",
  ],
  [
    {
      feel: { Passionate: 1, Tender: 0.6 },
      kinds: { Opera: 1, voice: 1 },
      energy: 0.4,
      manner: "evening strings",
    },
    "Verdi, Puccini, Rossini, Bizet, Pavarotti, Maria Callas, Andrea Bocelli, operetta",
  ],
  [
    {
      feel: { Serene: 0.8, Playful: 0.6 },
      kinds: { Baroque: 1 },
      energy: 0.4,
      manner: "running lines",
    },
    "Telemann, Corelli, Scarlatti, Couperin, Rameau, Albinoni, Lully",
  ],
  [
    {
      feel: { Sacred: 1, Melancholic: 0.5 },
      kinds: { Renaissance: 1, Medieval: 1, "Early music": 0.9 },
      energy: 0.3,
      manner: "still choir",
    },
    "gregorian, gregorian chant, gregorianik, Palestrina, Josquin, Hildegard von Bingen, William Byrd, Dowland, Allegri",
  ],
  [
    {
      feel: { Passionate: 0.8, Melancholic: 0.7 },
      kinds: { "Middle East": 1, Caucasus: 0.9, World: 0.6 },
      energy: 0.45,
      manner: "trip hop",
    },
    "arabic, arab, arabisch, arabe, árabe, oud, kurdish, klezmer, balkan, sufi",
  ],
  [
    { kinds: { "wind band": 1, duduk: 0.8 } },
    "trumpet, trompete, trompette, trompeta, brass, saxophone, saxophon, saxofón, saxofone, sax, clarinet, klarinette, clarinette, clarinete, oboe, hautbois, trombone, posaune, trombón",
  ],
];

const each = (words: string) =>
  words
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);
/** "Lo-fi" is also "lofi" and "lo fi", "hip hop" also "hip-hop". */
const written = (w: string): string[] => {
  const s = folded(w);
  const parts = s.replace(/[&/]/g, " ").split(/[\s-]+/);
  if (parts.length === 1) return [s];
  const all = [parts.join(" "), parts.join("-")];
  return parts.length === 2 ? [...all, parts.join("")] : all;
};

/** The languages of a row, in its order. */
export const MOMENT_LANGS = ["en", "de", "fr", "es", "pt"] as const;
type MomentLang = (typeof MOMENT_LANGS)[number];

/** The words themselves, as they are written, of one language. */
export const momentWords = (lang: MomentLang): string[] =>
  MOMENTS.flatMap((row) => each(row[MOMENT_LANGS.indexOf(lang) + 1] as string));
/** Names of music and people, letter for letter as `readWish` meets them: they belong to no language and take no ending. */
export const NAMED: ReadonlySet<string> = new Set(
  NAMES.flatMap(([, names]) => each(names).flatMap(written)),
);

/** What the words of a language mean, with the names that are the same in all of them. The first row that has a word keeps it. */
export function meansIn(lang: MomentLang): Record<string, Means> {
  const out: Record<string, Means> = {};
  const at = MOMENT_LANGS.indexOf(lang) + 1;
  for (const row of MOMENTS)
    for (const w of each(row[at] as string)) for (const k of written(w)) out[k] ??= row[0];
  for (const [means, names] of NAMES)
    for (const name of each(names)) for (const k of written(name)) out[k] ??= { ...means, name };
  return out;
}
