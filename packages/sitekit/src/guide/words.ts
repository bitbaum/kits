/** Every word of the film, so a product can speak its own language and tone. */
export interface GuideWords {
  /** «Walkthrough Job coach» */
  title: (label: string) => string;
  progress: (label: string, step: number, count: number) => string;
  /** Above the task: «Your job» */
  task: string;
  lost: string;
  helps: string;
  /** Before the thing to try: «Try it:» */
  try: string;
  /** Hands the page over to do it: «Let me try». */
  tryNow: string;
  length: (count: number) => string;
  withSound: string;
  withoutSound: string;
  alone: string;
  next: string;
  finish: string;
  back: string;
  play: string;
  pause: string;
  resume: string;
  close: string;
  soundOn: string;
  soundOff: string;
}

/** A step is about seventeen seconds: the voice, the way there, a thing to try. */
const minutes = (steps: number) => Math.max(1, Math.round(steps / 3.5));

/** 1 шаг, 2 шага, 5 шагов. */
const russian = new Intl.PluralRules('ru');
const after = (count: number, one: string, few: string, many: string) =>
  `${count} ${{ one, few }[russian.select(count) as string] ?? many}`;

export const GUIDE_WORDS: Readonly<Record<'en' | 'de' | 'ru', GuideWords>> = {
  en: {
    title: (label) => `Walkthrough: ${label}`,
    progress: (label, step, count) => `${label} · ${step} of ${count}`,
    task: 'Your job',
    lost: 'What gets lost easily',
    helps: 'How it is easy here',
    try: 'Try it:',
    tryNow: 'Let me try',
    length: (count) =>
      `${count} steps, about ${minutes(count) === 1 ? 'a minute' : `${minutes(count)} minutes`}. Touch the page at any time to use it yourself.`,
    withSound: 'With sound',
    withoutSound: 'Without sound',
    alone: 'I would rather look around',
    next: 'Next',
    finish: 'Done',
    back: 'Back',
    play: 'Play',
    pause: 'Pause',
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
    try: 'Probieren Sie es aus:',
    tryNow: 'Selbst probieren',
    length: (count) =>
      `${count} Schritte, etwa ${minutes(count) === 1 ? 'eine Minute' : `${minutes(count)} Minuten`}. Tippen Sie jederzeit auf die Seite, um sie selbst zu benutzen.`,
    withSound: 'Mit Ton',
    withoutSound: 'Ohne Ton',
    alone: 'Lieber selbst umsehen',
    next: 'Weiter',
    finish: 'Fertig',
    back: 'Zurück',
    play: 'Abspielen',
    pause: 'Anhalten',
    resume: 'Zurück zum Rundgang',
    close: 'Rundgang schliessen',
    soundOn: 'Ton einschalten',
    soundOff: 'Ton ausschalten',
  },
  ru: {
    title: (label) => `Экскурсия: ${label}`,
    progress: (label, step, count) => `${label} · ${step} из ${count}`,
    task: 'Ваша работа',
    lost: 'Что легко теряется',
    helps: 'Как это просто здесь',
    try: 'Попробуйте:',
    tryNow: 'Попробовать',
    length: (count) =>
      `${after(count, 'шаг', 'шага', 'шагов')}, примерно ${minutes(count) === 1 ? 'минута' : after(minutes(count), 'минута', 'минуты', 'минут')}. Коснитесь страницы в любой момент, чтобы пользоваться ею.`,
    withSound: 'Со звуком',
    withoutSound: 'Без звука',
    alone: 'Посмотреть без экскурсии',
    next: 'Дальше',
    finish: 'Готово',
    back: 'Назад',
    play: 'Смотреть',
    pause: 'Пауза',
    resume: 'Вернуться к экскурсии',
    close: 'Закрыть экскурсию',
    soundOn: 'Включить звук',
    soundOff: 'Выключить звук',
  },
};
