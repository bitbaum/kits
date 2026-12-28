/** Every word of the card, so a product can speak its own language and tone. */
export interface GuideWords {
  /** «Walkthrough Job coach» */
  title: (label: string) => string;
  progress: (label: string, step: number, count: number) => string;
  /** Above the task: «Your job» */
  task: string;
  lost: string;
  helps: string;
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

export const GUIDE_WORDS: Readonly<Record<'en' | 'de', GuideWords>> = {
  en: {
    title: (label) => `Walkthrough: ${label}`,
    progress: (label, step, count) => `${label} · ${step} of ${count}`,
    task: 'Your job',
    lost: 'What gets lost easily',
    helps: 'How it is easy here',
    length: (count) => `${count} steps, about a minute. You can click on by yourself at any time.`,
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
    length: (count) =>
      `${count} Schritte, etwa eine Minute. Sie können jederzeit selbst weiterklicken.`,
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
