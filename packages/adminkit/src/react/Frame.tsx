import type { ReactNode } from 'react';
import { officeHref } from '../actions.js';
import { screensFor, type BackOffice, type Screen } from '../screens.js';
import type { LabelOverrides, Lang, Words } from '../words.js';
import { NavScroll } from './NavScroll.js';
import { DefaultLink, wordsFor, type LinkLike } from './shared.js';

const pick = (text: Screen['title'], lang: Lang): string | undefined =>
  typeof text === 'string' ? text : (text?.[lang] ?? text?.en ?? text?.de);

const titleOf = (screen: Screen, lang: Lang, w: Words): string =>
  screen.builtIn
    ? w.screens[screen.id as keyof Words['screens']]
    : (pick(screen.title, lang) ?? screen.id);

const leadOf = (screen: Screen, lang: Lang, w: Words): string | undefined =>
  screen.builtIn ? w.leads[screen.id as keyof Words['leads']] : pick(screen.lead, lang);

export type BackOfficeFrameProps = {
  /** From `defineBackOffice`. */
  office: BackOffice;
  /** The id of the screen shown: `overview`, `inbox`, …, or one of the product's own. */
  current: string;
  /** The role of who is looking: an admin gets every screen, staff the ones not for admins only. */
  role: unknown;
  /** The path of the back office, without a slash at the end: `/de/manage`. */
  base: string;
  lang?: Lang;
  labels?: LabelOverrides;
  /** Replaces the sentence under the title. */
  lead?: string;
  Link?: LinkLike;
  children?: ReactNode;
};

/**
 * The frame of every back-office page: whose it is, the screen's name, one
 * sentence, the navigation, then the screen. It is not the gate: the product
 * answers 404 (`mayOpen`) before it renders this.
 */
export function BackOfficeFrame({
  office,
  current,
  role,
  base,
  lang = 'en',
  labels,
  lead,
  Link = DefaultLink,
  children,
}: BackOfficeFrameProps) {
  const { w } = wordsFor({ product: office.product, lang, labels });
  const screens = screensFor(office, role);
  const screen = office.screens.find((s) => s.id === current);
  const sentence = lead ?? (screen ? leadOf(screen, lang, w) : undefined);
  return (
    <div className="adk" lang={lang} data-adk-screen={current}>
      <header className="adk-head">
        <p className="adk-eyebrow">{w.eyebrow}</p>
        <h1 className="adk-title">{screen ? titleOf(screen, lang, w) : w.eyebrow}</h1>
        {sentence && <p className="adk-lead">{sentence}</p>}
      </header>
      {/* ONE ROW THAT SCROLLS, never pills wrapping into a box (fleet "One
          shape per kind"): six screens do not fit a phone. */}
      <nav className="adk-nav" aria-label={w.eyebrow}>
        <ul className="adk-nav-row">
          {screens.map((s) => (
            <li key={s.id}>
              <Link
                href={officeHref(base, s.path)}
                className="adk-nav-link"
                aria-current={s.id === current ? 'page' : undefined}
              >
                {titleOf(s, lang, w)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <NavScroll />
      <div className="adk-body">{children}</div>
    </div>
  );
}
