/**
 * The screens of a back office (fleet AGENTS.md, "The back office"): five
 * that every product has, in one order, then the product's own. A product
 * adds screens after these; it does not rename or reorder them.
 */
import type { Lang } from './words.js';
import type { ManagerRole } from './people.js';

export const BUILT_IN_SCREENS = ['overview', 'inbox', 'people', 'health', 'money'] as const;
export type BuiltInScreenId = (typeof BUILT_IN_SCREENS)[number];

/** People and Money are for admins; staff work in the rest. */
const ADMIN_ONLY: readonly BuiltInScreenId[] = ['people', 'money'];

/** A screen the product adds after the five. */
export type AppScreen = {
  /** Its path under the back office (`quality` is `<base>/quality`): lower-case letters, digits and hyphens. */
  id: string;
  /** Its name in the navigation: one string, or one per language. */
  title: string | Partial<Record<Lang, string>>;
  /** One sentence under the title. */
  lead?: string | Partial<Record<Lang, string>>;
  adminOnly?: boolean;
};

export type Screen = {
  id: string;
  /** Under the back office's base path; the Overview is ``. */
  path: string;
  adminOnly: boolean;
  builtIn: boolean;
  /** Only on a product's own screen: the five take their names from the catalogue. */
  title?: AppScreen['title'];
  lead?: AppScreen['lead'];
};

export type BackOffice = {
  /** The product's name, as the words say it («Manage Heidi»). */
  product: string;
  /** Overview, Inbox, People, Health, Money, then the product's own. */
  screens: readonly Screen[];
};

/**
 * A product's back office: its name and its screens in order. Refuses a
 * screen of the product's that takes the place of one of the five, an id
 * twice, and an id that is not a plain path segment.
 */
export function defineBackOffice(config: {
  product: string;
  screens?: readonly AppScreen[];
}): BackOffice {
  const product = config.product.trim();
  if (!product) throw new Error('adminkit: a back office needs the product’s name');
  const screens: Screen[] = BUILT_IN_SCREENS.map((id) => ({
    id,
    path: id === 'overview' ? '' : id,
    adminOnly: ADMIN_ONLY.includes(id),
    builtIn: true,
  }));
  for (const own of config.screens ?? []) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(own.id))
      throw new Error(
        `adminkit: "${own.id}" is not a screen id (lower-case letters, digits, hyphens)`,
      );
    if (screens.some((s) => s.id === own.id))
      throw new Error(`adminkit: the screen "${own.id}" exists already`);
    screens.push({
      id: own.id,
      path: own.id,
      adminOnly: own.adminOnly === true,
      builtIn: false,
      title: own.title,
      ...(own.lead === undefined ? {} : { lead: own.lead }),
    });
  }
  return { product, screens };
}

/** The screens somebody with `role` gets, in order. Anything that is not a manager's role gets none. */
export function screensFor(office: BackOffice, role: unknown): Screen[] {
  if (role !== 'admin' && role !== 'staff') return [];
  return office.screens.filter((s) => !s.adminOnly || role === ('admin' satisfies ManagerRole));
}

/** May somebody with `role` open the screen `id`? The app answers a "no" with 404. */
export function mayOpen(office: BackOffice, id: string, role: unknown): boolean {
  return screensFor(office, role).some((s) => s.id === id);
}

/**
 * The screen a catch-all route (`manage/[[...screen]]`) was asked for: no
 * segment is the Overview, one is its id, anything longer is no screen (null).
 * `/manage/overview` is not a second address for the Overview.
 */
export function screenOf(segments: readonly string[] | undefined): string | null {
  if (!segments || segments.length === 0) return 'overview';
  const [id] = segments;
  return segments.length === 1 && id && id !== 'overview' ? id : null;
}
