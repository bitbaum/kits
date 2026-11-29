/**
 * FIXTURE — a copy, not the source. Do not edit by hand, do not format.
 *
 * bitbaum/biaslens src/lib/config/rewrite-copy.ts at commit c3497b7
 * (2026-11-29), whole. BiasLens is MIT-licensed, copyright (c) 2026 Cato. One thing differs from the original, so the file stands
 * alone here: its two imports are replaced by the declarations below.
 * `localizeSpelling` is copied from the same commit's
 * src/lib/config/languages.ts; `OutputLanguage` and the three option types
 * are written out as the unions that file and rewrite-modes.ts derive.
 * test/biaslens-proof.test.js compares what this table says with what langkit
 * says from test/fixtures/biaslens/messages/*.json.
 */
export type OutputLanguage = 'en' | 'de' | 'de-CH' | 'fr';
type RewriteForm = 'rewrite' | 'response';
type RewriteLength = 'short' | 'full';
type VoiceKind = 'neutral' | 'perspective' | 'outlet' | 'person' | 'biaslens' | 'letter' | 'me';

/** Swiss orthography for generated (never quoted) text: "ss" and «guillemets». */
export function localizeSpelling(text: string, language: OutputLanguage): string {
  if (language !== 'de-CH') return text;
  return text.replace(/ß/g, 'ss').replace(/„([^„“”\n]*)[“”]/g, '«$1»');
}

/** Words of the rewrite studio and the labels every rewrite carries. */
export interface RewriteCopy {
  title: string;
  intro: string;
  formLabel: string;
  forms: Record<RewriteForm, string>;
  voiceLabel: string;
  voices: Record<VoiceKind, string>;
  lengthLabel: string;
  lengths: Record<RewriteLength, string>;
  axesLabel: string;
  outletLabel: string;
  personLabel: string;
  personPlaceholder: string;
  personHint: string;
  write: string;
  writing: string;
  requestFailed: string;
  stopWaiting: string;
  stoppingHint: string;
  optionsChanged: string;
  original: string;
  result: string;
  copy: string;
  copied: string;
  /** Link under a simulation: it is kept on that person's or outlet's profile. */
  onProfile: string;
  /** Why a simulated person's text says what it says. */
  notes: {
    title: string;
    hint: string;
    basis: Record<'assumed' | 'known' | 'article', string>;
    explain: Record<'assumed' | 'known' | 'article', string>;
    close: string;
    change: string;
    changeLabel: string;
    changePlaceholder: string;
    changeSubmit: string;
    corrected: string;
    none: string;
  };
  /** Who made a simulation: it is written in someone's voice by somebody. */
  by: {
    /** "AI Peter Thiel": how a simulated voice is named everywhere. */
    aiName: (name: string) => string;
    wrote: (author: string, voice: string) => string;
    brought: (author: string, voice: string) => string;
    anonymous: string;
    yours: (author: string) => string;
    signIn: string;
    signInLink: string;
    ask: (name: string) => string;
    asking: string;
  };
  /** What goes with a shared simulation's link: it must carry the label by itself. */
  shareText: (title: string, name: string, article: string) => string;
  /** Writing a simulation in the reader's own AI app, or by hand. */
  ownApp: {
    summary: string;
    intro: string;
    step1: string;
    copyPrompt: string;
    copied: string;
    openIn: (app: string) => string;
    step2: string;
    pasteLabel: string;
    pastePlaceholder: string;
    step3: string;
    publish: string;
    checking: string;
    refused: string;
    supplied: string;
  };
  /** Which model writes a simulated voice. */
  model: {
    free: string;
    own: (label: string) => string;
    add: string;
    change: string;
    wrote: (model: string) => string;
    weak: string;
  };
  /** Who else could answer the article. */
  others: {
    title: string;
    hint: string;
    mentioned: string;
    outside: string;
    ask: (name: string) => string;
  };
  send: string;
  again: string;
  facts: (kept: number, total: number) => string;
  changed: string;
  dropped: string;
  added: string;
  noAdded: string;
  pickPerson: string;
  omitted: string;
  evidence: (count: number) => string;
  investigationLabel: string;
  investigationHint: string;
  personErrors: Record<
    'not_found' | 'not_public_voice' | 'ambiguous' | 'lookup_failed' | 'opted_out',
    string
  >;
  labels: {
    neutral: string;
    perspective: (premises: string) => string;
    outlet: (name: string) => string;
    person: (name: string) => string;
    /** A simulation written outside BiasLens and pasted in. */
    personSupplied: (name: string) => string;
    biaslens: string;
    letter: string;
    me: string;
  };
}

const en: RewriteCopy = {
  requestFailed: 'The rewrite could not be written. Check your connection and try again.',
  stopWaiting: 'Stop waiting',
  stoppingHint: 'Stopping the wait does not undo a rewrite already saved by the server.',
  optionsChanged: 'The source or options changed while writing. Your choices were kept. Try again.',

  investigationLabel: 'Evidence from an investigation (optional)',
  investigationHint:
    'Paste the link of a saved investigation. The rewrite may then cite its linked study findings, each marked [E1], [E2]…',
  omitted: 'What the original leaves out',
  evidence: (count) =>
    `Cites ${count} finding${count === 1 ? '' : 's'} from linked studies; each is marked in the text.`,
  title: 'Rewrite studio',
  intro:
    'The same facts, told another way — or an answer to the article. Every result says who wrote it: AI, from this article’s facts.',
  formLabel: 'What to write',
  forms: { rewrite: 'Rewrite the article', response: 'Write a response' },
  voiceLabel: 'In which voice',
  voices: {
    neutral: 'Neutral',
    perspective: 'From stated values',
    outlet: 'As an outlet',
    person: 'As a public figure',
    biaslens: 'BiasLens',
    letter: 'Letter to the editor',
    me: 'My reply',
  },
  lengthLabel: 'Length',
  lengths: { short: 'Short', full: 'Full' },
  axesLabel: 'Choose one or two value premises',
  outletLabel: 'Outlet',
  personLabel: 'Public figure',
  personPlaceholder: 'Full name, e.g. a columnist or politician',
  personHint:
    'Only people with a public body of work (checked on Wikidata). The text is labelled as a simulation they did not write.',
  write: 'Write it',
  writing: 'Writing…',
  original: 'Original',
  result: 'Rewrite',
  copy: 'Copy the text',
  copied: 'Copied',
  onProfile: 'Kept on their profile, next to their own work',
  notes: {
    title: 'Why it reads this way',
    hint: 'Tap a marked passage to see where the position comes from.',
    basis: { assumed: 'Assumed', known: 'From their record', article: 'From the article' },
    explain: {
      assumed:
        'Assumed by AI. They have not said this, as far as BiasLens knows. Why it was written:',
      known: 'The AI says this is on their public record. BiasLens has not checked the reference:',
      article: 'The article itself reports this of them:',
    },
    close: 'Close',
    change: 'Not their view? Change it',
    changeLabel: 'What would they hold instead?',
    changePlaceholder: 'In a sentence: the position they would take here',
    changeSubmit: 'Write it again with this change',
    corrected: 'Written again after a reader changed an assumed position.',
    none: 'No position in this text could be traced. Read it as assumed throughout.',
  },
  by: {
    aiName: (name) => `AI ${name}`,
    wrote: (author, voice) => `Asked for by ${author}. Written by AI in the voice of ${voice}.`,
    brought: (author, voice) =>
      `Brought by ${author}: written outside BiasLens, by them or their AI, in the voice of ${voice}.`,
    anonymous: 'Asked for by a reader who was not signed in.',
    yours: (author) => `Published with your name on it: ${author}.`,
    signIn: 'You are not signed in, so this is published without your name.',
    signInLink: 'Sign in to put your name on what you make',
    ask: (name) => `Write AI ${name}’s answer`,
    asking: 'Writing…',
  },
  shareText: (title, name, article) =>
    `“${title}”: how ${name} might answer “${article}”. An AI simulation, not written by ${name}.`,
  ownApp: {
    summary: 'Write it in your own AI app, or yourself',
    intro:
      'Already pay for ChatGPT, Claude or another assistant? Take BiasLens’s prompt there and bring the answer back. Or write the answer by hand. BiasLens formats it, checks it, marks where each position comes from and publishes it under the simulation label.',
    step1: '1. Copy the prompt',
    copyPrompt: 'Copy the prompt',
    copied: 'Copied. Paste it into your AI app.',
    openIn: (app) => `Open ${app}`,
    step2: '2. Paste the answer, or write it yourself',
    pasteLabel: 'The answer',
    pastePlaceholder: 'Paste what your AI app wrote, or write here',
    step3: '3. Publish',
    publish: 'Format, check and publish',
    checking: 'Checking…',
    refused: 'It cannot be published as it is. Change these passages and try again:',
    supplied: 'Written outside BiasLens and pasted here; checked before it was published.',
  },
  model: {
    free: 'Written by a free AI model. A stronger model sounds far more like the person.',
    own: (label) => `Written by your own model (${label}).`,
    add: 'Use your own model',
    change: 'Change',
    wrote: (model) => `Model: ${model}.`,
    weak: 'A free model: it answers the points but rarely sounds like the person.',
  },
  others: {
    title: 'Who else could answer?',
    hint: 'Suggested by AI from the article. Each answer is a labelled simulation.',
    mentioned: 'named in the article',
    outside: 'not in the article',
    ask: (name) => `Write ${name}’s answer`,
  },
  send: 'Send this with a reply',
  again: 'Write another',
  facts: (kept, total) => `${kept} of ${total} facts from the original kept.`,
  changed: 'Changed',
  dropped: 'Left out',
  added: 'Added — not in the original',
  noAdded: 'No facts were added that the original does not contain.',
  pickPerson: 'Which one do you mean?',
  personErrors: {
    not_found: 'No public figure with that name was found on Wikidata.',
    not_public_voice:
      'This person has no public body of work that BiasLens can simulate. Private people are never simulated.',
    ambiguous: 'Several public figures share that name.',
    lookup_failed: 'Wikidata could not be reached to check the name. Try again shortly.',
    opted_out: 'This person asked not to be simulated.',
  },
  labels: {
    neutral: 'Neutral version, written by AI from the same facts',
    perspective: (premises) => `Written by AI from these value premises: ${premises}`,
    outlet: (name) =>
      `Simulation · not written by ${name}. Written by AI from this article’s facts.`,
    person: (name) =>
      `Simulation · not written or approved by ${name}. Written by AI in the style of their public work, from this article’s facts.`,
    personSupplied: (name) =>
      `Simulation · not written or approved by ${name}. Written outside BiasLens, by a reader or their AI, and pasted here.`,
    biaslens: 'Response written by BiasLens AI',
    letter: 'Draft letter to the editor, written by AI',
    me: 'Draft reply written with BiasLens — edit it before you send it',
  },
};

const de: RewriteCopy = {
  requestFailed:
    'Die Neufassung konnte nicht geschrieben werden. Prüfe deine Verbindung und versuche es erneut.',
  stopWaiting: 'Nicht weiter warten',
  stoppingHint:
    'Das Beenden des Wartens macht eine bereits auf dem Server gespeicherte Neufassung nicht rückgängig.',
  optionsChanged:
    'Quelle oder Optionen haben sich während des Schreibens geändert. Deine Auswahl bleibt erhalten. Versuche es erneut.',

  investigationLabel: 'Belege aus einer Untersuchung (optional)',
  investigationHint:
    'Link einer gespeicherten Untersuchung einfügen. Die Fassung darf dann deren verknüpfte Studienbefunde zitieren, jeweils markiert [E1], [E2]…',
  omitted: 'Was das Original weglässt',
  evidence: (count) =>
    `Zitiert ${count} Befund${count === 1 ? '' : 'e'} aus verknüpften Studien; jeder ist im Text markiert.`,
  title: 'Umschreib-Studio',
  intro:
    'Dieselben Fakten, anders erzählt – oder eine Antwort auf den Artikel. Jedes Ergebnis sagt, wer es schrieb: KI, aus den Fakten dieses Artikels.',
  formLabel: 'Was schreiben',
  forms: { rewrite: 'Artikel umschreiben', response: 'Antwort schreiben' },
  voiceLabel: 'In welcher Stimme',
  voices: {
    neutral: 'Neutral',
    perspective: 'Aus genannten Werten',
    outlet: 'Wie ein Medium',
    person: 'Wie eine öffentliche Person',
    biaslens: 'BiasLens',
    letter: 'Leserbrief',
    me: 'Meine Antwort',
  },
  lengthLabel: 'Länge',
  lengths: { short: 'Kurz', full: 'Lang' },
  axesLabel: 'Eine oder zwei Wertehaltungen wählen',
  outletLabel: 'Medium',
  personLabel: 'Öffentliche Person',
  personPlaceholder: 'Voller Name, z. B. eine Kolumnistin oder ein Politiker',
  personHint:
    'Nur Personen mit öffentlichem Werk (auf Wikidata geprüft). Der Text ist als Simulation gekennzeichnet, die sie nicht geschrieben haben.',
  write: 'Schreiben',
  writing: 'Wird geschrieben…',
  original: 'Original',
  result: 'Umschrieben',
  copy: 'Text kopieren',
  copied: 'Kopiert',
  onProfile: 'Steht im Profil, neben den eigenen Werken',
  notes: {
    title: 'Warum es so geschrieben ist',
    hint: 'Tippe auf eine markierte Stelle, um zu sehen, woher die Position kommt.',
    basis: {
      assumed: 'Angenommen',
      known: 'Aus dem öffentlichen Werk',
      article: 'Aus dem Artikel',
    },
    explain: {
      assumed:
        'Von der KI angenommen. Soweit BiasLens weiß, hat die Person das nicht gesagt. Darum steht es hier:',
      known: 'Laut KI öffentlich belegt. BiasLens hat die Angabe nicht geprüft:',
      article: 'Der Artikel selbst schreibt ihr das zu:',
    },
    close: 'Schließen',
    change: 'Nicht ihre Sicht? Ändern',
    changeLabel: 'Was würde sie stattdessen vertreten?',
    changePlaceholder: 'In einem Satz: die Position, die sie hier einnähme',
    changeSubmit: 'Mit dieser Änderung neu schreiben',
    corrected: 'Neu geschrieben, nachdem jemand eine angenommene Position geändert hat.',
    none: 'Keine Position in diesem Text ließ sich zuordnen. Lies ihn durchgehend als angenommen.',
  },
  by: {
    aiName: (name) => `KI-${name}`,
    wrote: (author, voice) =>
      `Angefragt von ${author}. Von KI in der Stimme von ${voice} geschrieben.`,
    brought: (author, voice) =>
      `Eingebracht von ${author}: außerhalb von BiasLens geschrieben, selbst oder mit eigener KI, in der Stimme von ${voice}.`,
    anonymous: 'Angefragt von einer Leserin oder einem Leser ohne Anmeldung.',
    yours: (author) => `Mit deinem Namen veröffentlicht: ${author}.`,
    signIn: 'Du bist nicht angemeldet, darum erscheint das ohne deinen Namen.',
    signInLink: 'Anmelden, damit dein Name dabeisteht',
    ask: (name) => `Antwort von KI-${name} schreiben`,
    asking: 'Wird geschrieben…',
  },
  shareText: (title, name, article) =>
    `«${title}»: Wie ${name} auf «${article}» antworten könnte. Eine KI-Simulation, nicht von ${name} geschrieben.`,
  ownApp: {
    summary: 'In deiner eigenen KI-App schreiben, oder selbst',
    intro:
      'Du zahlst schon für ChatGPT, Claude oder einen anderen Assistenten? Nimm den Prompt von BiasLens mit und bring die Antwort zurück. Oder schreib die Antwort von Hand. BiasLens formatiert sie, prüft sie, markiert, woher jede Position kommt, und veröffentlicht sie mit dem Simulations-Hinweis.',
    step1: '1. Prompt kopieren',
    copyPrompt: 'Prompt kopieren',
    copied: 'Kopiert. Füge ihn in deine KI-App ein.',
    openIn: (app) => `${app} öffnen`,
    step2: '2. Antwort einfügen oder selbst schreiben',
    pasteLabel: 'Die Antwort',
    pastePlaceholder: 'Füge ein, was deine KI-App geschrieben hat, oder schreib hier',
    step3: '3. Veröffentlichen',
    publish: 'Formatieren, prüfen und veröffentlichen',
    checking: 'Wird geprüft…',
    refused: 'So kann es nicht veröffentlicht werden. Ändere diese Stellen und versuch es erneut:',
    supplied:
      'Außerhalb von BiasLens geschrieben und hier eingefügt; vor der Veröffentlichung geprüft.',
  },
  model: {
    free: 'Von einem kostenlosen KI-Modell geschrieben. Ein stärkeres Modell klingt deutlich mehr nach der Person.',
    own: (label) => `Von deinem eigenen Modell geschrieben (${label}).`,
    add: 'Eigenes Modell verwenden',
    change: 'Ändern',
    wrote: (model) => `Modell: ${model}.`,
    weak: 'Ein kostenloses Modell: Es beantwortet die Punkte, klingt aber selten nach der Person.',
  },
  others: {
    title: 'Wer könnte noch antworten?',
    hint: 'Von der KI aus dem Artikel vorgeschlagen. Jede Antwort ist eine gekennzeichnete Simulation.',
    mentioned: 'im Artikel genannt',
    outside: 'nicht im Artikel',
    ask: (name) => `Antwort von ${name} schreiben`,
  },
  send: 'Mit einer Antwort senden',
  again: 'Noch eine Version',
  facts: (kept, total) => `${kept} von ${total} Fakten aus dem Original übernommen.`,
  changed: 'Verändert',
  dropped: 'Weggelassen',
  added: 'Hinzugefügt – nicht im Original',
  noAdded: 'Es wurden keine Fakten hinzugefügt, die das Original nicht enthält.',
  pickPerson: 'Welche Person meinen Sie?',
  personErrors: {
    not_found: 'Auf Wikidata wurde keine öffentliche Person mit diesem Namen gefunden.',
    not_public_voice:
      'Diese Person hat kein öffentliches Werk, das BiasLens simulieren kann. Privatpersonen werden nie simuliert.',
    ambiguous: 'Mehrere öffentliche Personen tragen diesen Namen.',
    lookup_failed:
      'Wikidata war nicht erreichbar, um den Namen zu prüfen. Bitte gleich nochmals versuchen.',
    opted_out: 'Diese Person hat gebeten, nicht simuliert zu werden.',
  },
  labels: {
    neutral: 'Neutrale Fassung, von KI aus denselben Fakten geschrieben',
    perspective: (premises) => `Von KI aus diesen Wertehaltungen geschrieben: ${premises}`,
    outlet: (name) =>
      `Simulation · nicht von ${name} geschrieben. Von KI aus den Fakten dieses Artikels verfasst.`,
    person: (name) =>
      `Simulation · nicht von ${name} geschrieben oder freigegeben. Von KI im Stil des öffentlichen Werks verfasst, aus den Fakten dieses Artikels.`,
    personSupplied: (name) =>
      `Simulation · nicht von ${name} geschrieben oder freigegeben. Außerhalb von BiasLens verfasst, von einer Leserin, einem Leser oder deren KI, und hier eingefügt.`,
    biaslens: 'Antwort von BiasLens-KI',
    letter: 'Entwurf eines Leserbriefs, von KI geschrieben',
    me: 'Entwurf mit BiasLens geschrieben – vor dem Senden bearbeiten',
  },
};

const fr: RewriteCopy = {
  requestFailed: 'La réécriture n’a pas pu être rédigée. Vérifiez votre connexion et réessayez.',
  stopWaiting: 'Arrêter d’attendre',
  stoppingHint: 'Arrêter d’attendre n’annule pas une réécriture déjà enregistrée sur le serveur.',
  optionsChanged:
    'La source ou les options ont changé pendant la rédaction. Vos choix sont conservés. Réessayez.',

  investigationLabel: 'Preuves d’une enquête (facultatif)',
  investigationHint:
    'Collez le lien d’une enquête enregistrée. La réécriture pourra citer ses résultats d’études liés, signalés [E1], [E2]…',
  omitted: 'Ce que l’original omet',
  evidence: (count) =>
    `Cite ${count} résultat${count === 1 ? '' : 's'} d’études liées ; chacun est signalé dans le texte.`,
  title: 'Atelier de réécriture',
  intro:
    'Les mêmes faits, racontés autrement — ou une réponse à l’article. Chaque résultat dit qui l’a écrit : une IA, à partir des faits de cet article.',
  formLabel: 'Quoi écrire',
  forms: { rewrite: 'Réécrire l’article', response: 'Écrire une réponse' },
  voiceLabel: 'Dans quelle voix',
  voices: {
    neutral: 'Neutre',
    perspective: 'À partir de valeurs',
    outlet: 'Comme un média',
    person: 'Comme une personnalité',
    biaslens: 'BiasLens',
    letter: 'Courrier des lecteurs',
    me: 'Ma réponse',
  },
  lengthLabel: 'Longueur',
  lengths: { short: 'Court', full: 'Long' },
  axesLabel: 'Choisissez une ou deux prémisses de valeur',
  outletLabel: 'Média',
  personLabel: 'Personnalité publique',
  personPlaceholder: 'Nom complet, p. ex. un chroniqueur ou une politicienne',
  personHint:
    'Seulement des personnes ayant une œuvre publique (vérifié sur Wikidata). Le texte est marqué comme une simulation qu’elles n’ont pas écrite.',
  write: 'Écrire',
  writing: 'Rédaction…',
  original: 'Original',
  result: 'Réécriture',
  copy: 'Copier le texte',
  copied: 'Copié',
  onProfile: 'Conservé sur le profil, à côté des œuvres réelles',
  notes: {
    title: 'Pourquoi c’est écrit ainsi',
    hint: 'Touchez un passage marqué pour voir d’où vient la position.',
    basis: { assumed: 'Supposé', known: 'De ses prises de position', article: 'De l’article' },
    explain: {
      assumed:
        'Supposé par l’IA. À la connaissance de BiasLens, la personne ne l’a pas dit. Pourquoi c’est écrit :',
      known: 'Selon l’IA, c’est une position publique. BiasLens n’a pas vérifié la référence :',
      article: 'L’article lui-même le lui attribue :',
    },
    close: 'Fermer',
    change: 'Pas son avis ? Modifier',
    changeLabel: 'Que défendrait-elle à la place ?',
    changePlaceholder: 'En une phrase : la position qu’elle prendrait ici',
    changeSubmit: 'Réécrire avec ce changement',
    corrected: 'Réécrit après qu’un lecteur a modifié une position supposée.',
    none: 'Aucune position de ce texte n’a pu être rattachée. À lire comme supposé d’un bout à l’autre.',
  },
  by: {
    aiName: (name) => `${name} (IA)`,
    wrote: (author, voice) => `Demandé par ${author}. Écrit par une IA dans la voix de ${voice}.`,
    brought: (author, voice) =>
      `Apporté par ${author} : écrit hors de BiasLens, par cette personne ou son IA, dans la voix de ${voice}.`,
    anonymous: 'Demandé par une personne non connectée.',
    yours: (author) => `Publié avec votre nom : ${author}.`,
    signIn: 'Vous n’êtes pas connecté : ceci est publié sans votre nom.',
    signInLink: 'Se connecter pour signer ce que vous faites',
    ask: (name) => `Écrire la réponse de ${name} (IA)`,
    asking: 'Rédaction…',
  },
  shareText: (title, name, article) =>
    `« ${title} » : comment ${name} pourrait répondre à « ${article} ». Une simulation par IA, non écrite par ${name}.`,
  ownApp: {
    summary: 'L’écrire dans votre propre app d’IA, ou vous-même',
    intro:
      'Vous payez déjà ChatGPT, Claude ou un autre assistant ? Emportez le prompt de BiasLens et rapportez la réponse. Ou écrivez-la à la main. BiasLens la met en forme, la vérifie, indique d’où vient chaque position et la publie sous l’étiquette de simulation.',
    step1: '1. Copier le prompt',
    copyPrompt: 'Copier le prompt',
    copied: 'Copié. Collez-le dans votre app d’IA.',
    openIn: (app) => `Ouvrir ${app}`,
    step2: '2. Coller la réponse, ou l’écrire vous-même',
    pasteLabel: 'La réponse',
    pastePlaceholder: 'Collez ce que votre app d’IA a écrit, ou écrivez ici',
    step3: '3. Publier',
    publish: 'Mettre en forme, vérifier et publier',
    checking: 'Vérification…',
    refused: 'Impossible de le publier tel quel. Modifiez ces passages et réessayez :',
    supplied: 'Écrit hors de BiasLens et collé ici ; vérifié avant publication.',
  },
  model: {
    free: 'Écrit par un modèle d’IA gratuit. Un modèle plus fort ressemble bien plus à la personne.',
    own: (label) => `Écrit par votre propre modèle (${label}).`,
    add: 'Utiliser votre propre modèle',
    change: 'Modifier',
    wrote: (model) => `Modèle : ${model}.`,
    weak: 'Un modèle gratuit : il répond aux points, mais ressemble rarement à la personne.',
  },
  others: {
    title: 'Qui d’autre pourrait répondre ?',
    hint: 'Suggéré par l’IA à partir de l’article. Chaque réponse est une simulation étiquetée.',
    mentioned: 'cité dans l’article',
    outside: 'absent de l’article',
    ask: (name) => `Écrire la réponse de ${name}`,
  },
  send: 'Envoyer avec une réponse',
  again: 'Une autre version',
  facts: (kept, total) => `${kept} faits sur ${total} de l’original conservés.`,
  changed: 'Modifiés',
  dropped: 'Omis',
  added: 'Ajoutés — absents de l’original',
  noAdded: 'Aucun fait absent de l’original n’a été ajouté.',
  pickPerson: 'De qui parlez-vous ?',
  personErrors: {
    not_found: 'Aucune personnalité publique de ce nom n’a été trouvée sur Wikidata.',
    not_public_voice:
      'Cette personne n’a pas d’œuvre publique que BiasLens puisse simuler. Les particuliers ne sont jamais simulés.',
    ambiguous: 'Plusieurs personnalités portent ce nom.',
    lookup_failed:
      'Wikidata n’a pas pu être joint pour vérifier le nom. Réessayez dans un instant.',
    opted_out: 'Cette personne a demandé à ne pas être simulée.',
  },
  labels: {
    neutral: 'Version neutre, écrite par une IA à partir des mêmes faits',
    perspective: (premises) => `Écrit par une IA à partir de ces prémisses : ${premises}`,
    outlet: (name) =>
      `Simulation · non écrit par ${name}. Rédigé par une IA à partir des faits de cet article.`,
    person: (name) =>
      `Simulation · ni écrit ni approuvé par ${name}. Rédigé par une IA dans le style de son œuvre publique, à partir des faits de cet article.`,
    personSupplied: (name) =>
      `Simulation · ni écrit ni approuvé par ${name}. Rédigé hors de BiasLens, par un lecteur ou son IA, et collé ici.`,
    biaslens: 'Réponse rédigée par l’IA de BiasLens',
    letter: 'Projet de courrier des lecteurs, rédigé par une IA',
    me: 'Brouillon rédigé avec BiasLens — à relire avant envoi',
  },
};

function swiss(copy: RewriteCopy): RewriteCopy {
  const walk = (value: unknown): unknown => {
    if (typeof value === 'string') return localizeSpelling(value, 'de-CH');
    if (typeof value === 'function') {
      const fn = value as (...args: unknown[]) => unknown;
      return (...args: unknown[]) => walk(fn(...args));
    }
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item)]));
    }
    return value;
  };
  return walk(copy) as RewriteCopy;
}

const COPY: Record<OutputLanguage, RewriteCopy> = { en, de, 'de-CH': swiss(de), fr };

export function rewriteCopy(language: OutputLanguage): RewriteCopy {
  return COPY[language];
}
