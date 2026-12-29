/** Every word of the card, so a product can speak its own language and tone. */
export interface GuideWords {
  /** «Walkthrough Job coach» */
  title: (label: string) => string;
  progress: (label: string, step: number, count: number) => string;
  /** Above the task: «Your job» */
  task: string;
  lost: string;
  helps: string;
  /** Over the points: «What you see here». */
  look: string;
  /** On a phone: unfolds the points and the thing to try, and folds them again. */
  more: string;
  less: string;
  /** Before the thing to try: «Try it:» */
  try: string;
  length: (count: number) => string;
  withSound: string;
  withoutSound: string;
  alone: string;
  next: string;
  finish: string;
  back: string;
  again: string;
  resume: string;
  close: string;
  soundOn: string;
  soundOff: string;
}

/** Listening takes about twelve seconds a step. */
const minutes = (steps: number) => Math.max(1, Math.round(steps / 5));

export const GUIDE_WORDS: Readonly<Record<'en' | 'de', GuideWords>> = {
  en: {
    title: (label) => `Walkthrough: ${label}`,
    progress: (label, step, count) => `${label} · ${step} of ${count}`,
    task: 'Your job',
    lost: 'What gets lost easily',
    helps: 'How it is easy here',
    look: 'What you see here',
    more: 'More',
    less: 'Less',
    try: 'Try it:',
    length: (count) =>
      `${count} steps, about ${minutes(count) === 1 ? 'a minute' : `${minutes(count)} minutes`}. You can click on by yourself at any time.`,
    withSound: 'With sound',
    withoutSound: 'Without sound',
    alone: 'I would rather look around',
    next: 'Next',
    finish: 'Done',
    back: 'Back',
    again: 'Again',
    resume: 'Back to the walkthrough',
    close: 'Close the walkthrough',
    soundOn: 'Turn sound on',
    soundOff: 'Turn sound off',
  },
  de: {
    title: (label) => `Rundgang ${label}`,
    progress: (label, step, count) => `${label} · ${step} von ${count}`,
    task: 'Ihre Arbeit',
    lost: 'Was leicht verloren geht',
    helps: 'So ist es hier einfach',
    look: 'Das sehen Sie hier',
    more: 'Mehr',
    less: 'Weniger',
    try: 'Probieren Sie es aus:',
    length: (count) =>
      `${count} Schritte, etwa ${minutes(count) === 1 ? 'eine Minute' : `${minutes(count)} Minuten`}. Sie können jederzeit selbst weiterklicken.`,
    withSound: 'Mit Ton',
    withoutSound: 'Ohne Ton',
    alone: 'Lieber selbst umsehen',
    next: 'Weiter',
    finish: 'Fertig',
    back: 'Zurück',
    again: 'Nochmals',
    resume: 'Zurück zum Rundgang',
    close: 'Rundgang schliessen',
    soundOn: 'Ton einschalten',
    soundOff: 'Ton ausschalten',
  },
};
