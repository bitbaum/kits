import type { Lang } from '../words.js';
import type { CallOutcome } from './calls.js';
import type { Helps } from './interviews.js';

/** The words of the phone guide, of a conversation with a demo and of the customer's path. Any of them can be replaced (`words`). */
export type GrowthWords = {
  goal: string;
  before: string;
  call: string;
  step: string;
  listen: string;
  theySay: string;
  youSay: string;
  next: string;
  back: string;
  objections: string;
  never: string;
  voicemail: string;
  after: string;
  outcomes: Record<CallOutcome, string>;
  note: string;
  until: string;
  save: string;
  saved: string;
  again: string;
  who: Record<'you' | 'them' | 'auto', string>;
  mail: string;
  /** The conversation (`InterviewGuide`). */
  beforeTalk: string;
  parts: string;
  part: string;
  minutes: string;
  said: string;
  wouldHelp: string;
  helps: Record<Helps, string>;
  agreed: string;
};

export const GROWTH_WORDS: Record<Lang, GrowthWords> = {
  de: {
    goal: 'Ziel',
    before: 'Bevor du anrufst',
    call: 'Anrufen: {phone}',
    step: 'Schritt {n} von {of}',
    listen: 'Achte auf',
    theySay: 'Was sagen sie?',
    youSay: 'Du sagst',
    next: 'Weiter',
    back: 'Zurück',
    objections: 'Wenn sie etwas anderes sagen',
    never: 'Nie sagen',
    voicemail: 'Niemand nimmt ab: auf den Beantworter',
    after: 'Was kam heraus?',
    outcomes: {
      meeting: 'Termin vereinbart',
      interested: 'Interessiert',
      info: 'Will eine E-Mail',
      later: 'Später wieder',
      referral: 'Jemand anderes ist zuständig',
      no: 'Kein Interesse',
      unreached: 'Niemand erreicht',
    },
    note: 'Notiz (freiwillig)',
    until: 'Wieder anrufen am',
    save: 'Festhalten',
    saved: 'Festgehalten.',
    again: 'Von vorne',
    who: { you: 'Du', them: 'Sie', auto: 'Automatisch' },
    mail: 'Die E-Mail lesen',
    beforeTalk: 'Vor dem Gespräch',
    parts: 'Teile des Gesprächs',
    part: 'Teil {n} von {of}',
    minutes: '{n} Min.',
    said: 'Was sagt die Person? Am besten wörtlich.',
    wouldHelp: 'Würde es im Alltag helfen?',
    helps: { yes: 'Ja', partly: 'Zum Teil', no: 'Nein' },
    agreed: 'Was habt ihr abgemacht?',
  },
  en: {
    goal: 'Goal',
    before: 'Before you call',
    call: 'Call {phone}',
    step: 'Step {n} of {of}',
    listen: 'Listen for',
    theySay: 'What do they say?',
    youSay: 'You say',
    next: 'Next',
    back: 'Back',
    objections: 'If they say something else',
    never: 'Never say',
    voicemail: 'Nobody answers: for the machine',
    after: 'What came of it?',
    outcomes: {
      meeting: 'Meeting agreed',
      interested: 'Interested',
      info: 'Wants an e-mail',
      later: 'Later',
      referral: 'Somebody else decides',
      no: 'Not interested',
      unreached: 'Nobody reached',
    },
    note: 'Note (optional)',
    until: 'Call again on',
    save: 'Save',
    saved: 'Saved.',
    again: 'Start again',
    who: { you: 'You', them: 'They', auto: 'By itself' },
    mail: 'Read the e-mail',
    beforeTalk: 'Before you talk',
    parts: 'Parts of the conversation',
    part: 'Part {n} of {of}',
    minutes: '{n} min',
    said: 'What do they say? In their words if you can.',
    wouldHelp: 'Would it help them at work?',
    helps: { yes: 'Yes', partly: 'Partly', no: 'No' },
    agreed: 'What did you agree?',
  },
};
