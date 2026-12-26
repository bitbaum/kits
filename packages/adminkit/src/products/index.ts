import type { AppScreen } from '../screens.js';
import { PRODUCTS_WORDS } from './words.js';

export {
  answerMetrics,
  productMetrics,
  PRODUCT_METRICS_SCHEMA,
  type ProductMetrics,
} from './export.js';
export {
  figuresOf,
  readProducts,
  totalsOf,
  type ProductFigures,
  type ProductRow,
  type ProductSource,
  type ReadOptions,
  type Total,
} from './read.js';
export { PRODUCTS_WORDS, type ProductsWords } from './words.js';

/** The Products screen for `defineBackOffice({ screens: [productsScreen()] })`. Admins only. */
export function productsScreen(): AppScreen {
  return {
    id: 'products',
    title: { de: PRODUCTS_WORDS.de.title, en: PRODUCTS_WORDS.en.title },
    lead: { de: PRODUCTS_WORDS.de.lead, en: PRODUCTS_WORDS.en.lead },
    adminOnly: true,
  };
}
