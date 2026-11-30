import { createElement, type ComponentType, type ReactNode } from 'react';
import {
  backOfficeWords,
  formatDay,
  type LabelOverrides,
  type Lang,
  type Words,
} from '../words.js';

/**
 * The one framework seam. Screens that link take a `Link` component and
 * default to a plain anchor; a Next.js product passes `next/link`.
 */
export interface LinkProps {
  href: string;
  className?: string;
  'aria-current'?: 'page';
  children?: ReactNode;
}
export type LinkLike = ComponentType<LinkProps>;
export const DefaultLink: LinkLike = (props) => createElement('a', props);

/**
 * A function the product defined with `"use server"`, given to a form. The
 * package exports no server action of its own: it only renders
 * `<form action={…}>` with hidden inputs (`FIELDS`).
 */
export type FormAction = (form: FormData) => void | Promise<void>;

/** What every screen takes. */
export type ScreenProps = {
  /** The product's name, as the words say it. */
  product: string;
  /** The catalogue to use, and the `lang` the screen declares. Default `en`. */
  lang?: Lang;
  /** Any of the words, replaced. */
  labels?: LabelOverrides;
};

/** Screens that show a date. */
export type DateProps = {
  /** How a date (ISO) is written. Default: `formatDay` in `Europe/Zurich`. */
  formatDate?: (iso: string) => string;
};

export function wordsFor(props: ScreenProps): { lang: Lang; w: Words } {
  const lang = props.lang ?? 'en';
  return { lang, w: backOfficeWords(lang, props.product, props.labels) };
}

export const dayFor = (props: DateProps, lang: Lang) =>
  props.formatDate ?? ((iso: string) => formatDay(iso, lang));

export const classes = (...names: (string | false | null | undefined)[]) =>
  names.filter(Boolean).join(' ');
