import type { Lang } from '../words.js';

/** The Products screen's words. `{n}`, `{of}` and `{names}` are filled per line. */
const de = {
  title: 'Alle Produkte',
  lead: 'Wie viele Leute jedes Produkt nutzen, was es einbringt und ob es läuft. Du und dein Team sind nicht mitgezählt.',
  none: 'Hier ist noch kein Produkt eingetragen.',
  accounts: 'Konten',
  accountsWhy: 'Wer zwei Produkte nutzt, zählt zweimal.',
  joined: 'Neu in 30 Tagen',
  active: 'Aktiv in 30 Tagen',
  paying: 'Zahlende',
  mrr: 'Einnahmen pro Monat',
  from: 'aus {n} von {of} Produkten',
  unknown: 'Nicht erfasst',
  allUp: 'Alle Produkte laufen.',
  down: 'Hier stimmt etwas nicht: {names}.',
  noAnswer: 'Keine Antwort von: {names}.',
  up: 'Läuft',
  isDown: 'Meldet ein Problem',
  silent: 'Antwortet nicht',
  off: 'Zahlen noch nicht verbunden',
  unreadable: 'Die Zahlen liessen sich nicht lesen',
};
export type ProductsWords = typeof de;

const en: ProductsWords = {
  title: 'All products',
  lead: 'How many people use each product, what it brings in and whether it works. You and your team are not counted.',
  none: 'No product is listed here yet.',
  accounts: 'Accounts',
  accountsWhy: 'Somebody who uses two products counts twice.',
  joined: 'New in 30 days',
  active: 'Active in 30 days',
  paying: 'Paying',
  mrr: 'Income per month',
  from: 'from {n} of {of} products',
  unknown: 'Not recorded',
  allUp: 'Every product is up.',
  down: 'Something is wrong here: {names}.',
  noAnswer: 'No answer from: {names}.',
  up: 'Up',
  isDown: 'Reports a problem',
  silent: 'Does not answer',
  off: 'Figures not connected yet',
  unreadable: 'The figures could not be read',
};

export const PRODUCTS_WORDS: Record<Lang, ProductsWords> = { de, en };
