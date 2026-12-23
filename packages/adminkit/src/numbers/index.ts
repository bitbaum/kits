import type { AppScreen } from '../screens.js';
import { NUMBERS_WORDS } from './words.js';

export {
  dayOf,
  plusDays,
  usageReport,
  type Compared,
  type Person,
  type Share,
  type UsageFacts,
  type UsageReport,
  type Use,
} from './usage.js';
export { NUMBERS_WORDS, type NumbersWords } from './words.js';

/** The Numbers screen for `defineBackOffice({ screens: [numbersScreen(product)] })`. Admins only: it can name people. */
export function numbersScreen(product: string): AppScreen {
  const lead = (words: { lead: string }) => words.lead.replace('{product}', product);
  return {
    id: 'numbers',
    title: { de: NUMBERS_WORDS.de.title, en: NUMBERS_WORDS.en.title },
    lead: { de: lead(NUMBERS_WORDS.de), en: lead(NUMBERS_WORDS.en) },
    adminOnly: true,
  };
}
