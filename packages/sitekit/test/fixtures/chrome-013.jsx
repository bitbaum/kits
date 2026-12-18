// The pages test/chrome-013-browser.test.js drives, chosen by window.show(name, arg).
import React from 'react';
import { createRoot } from 'react-dom/client';
import { SiteMasthead, SiteFooter } from '@bitbaum/sitekit/react';

const h = React.createElement;
const mark = h(
  'svg',
  { viewBox: '0 0 10 10', 'aria-hidden': true },
  h('rect', { width: 10, height: 10 }),
);
const brand = (name) => h(React.Fragment, null, mark, h('span', { className: 'name' }, name));
const locales = ['en', 'de', 'fr', 'ru'].map((code, i) => ({
  href: `/${code}/write`,
  label: code.toUpperCase() + ' language',
  hreflang: code,
  current: i === 0,
}));
const page = h('main', { id: 'main' }, h('div', { style: { height: '1600px' } }, 'Content'));

const described = (label, path) => ({
  label,
  href: `/${path}`,
  covers: [path],
  items: [
    { path, label: `${label} overview`, description: `What ${label} is for.` },
    { path: `${path}/more`, label: `More ${label}`, description: 'A longer read.' },
  ],
});

// 1, 2: BiasLens with four languages and Sign in.
const biaslens = (style = 'links', extra = {}) =>
  h(SiteMasthead, {
    appearance: 'application',
    menuStyle: style,
    chrome: { name: 'BiasLens', tagline: '', footerNote: '' },
    brand: brand('BiasLens'),
    currentPath: 'write',
    navItems: [
      { path: 'write', label: 'Write' },
      { path: 'investigations', label: 'Investigations' },
      { path: 'sources', label: 'Sources' },
    ],
    navGroups:
      style === 'flat'
        ? undefined
        : [
            {
              label: 'Main',
              primary: true,
              items: [
                { path: 'write', label: 'Write' },
                { path: 'investigations', label: 'Investigations' },
              ],
            },
            { label: 'More', items: [{ path: 'sources', label: 'Sources' }] },
          ],
    locales,
    actions: h('a', { href: '/signin' }, 'Sign in'),
    ...extra,
  });

const solon = (extra = {}) =>
  h(SiteMasthead, {
    appearance: 'application',
    menuStyle: 'panels',
    chrome: { name: 'Solon', tagline: '', footerNote: '' },
    currentPath: 'act/more',
    navItems: [],
    navGroups: [
      { label: 'Start', primary: true, items: [{ path: '', label: 'Home' }] },
      {
        ...described('Act', 'act'),
        featured: {
          href: '/act/now',
          label: 'Act now',
          image: {
            src: '/img/1600.svg',
            srcSet: '/img/400.svg 400w, /img/1600.svg 1600w',
            sizes: '400px',
          },
        },
      },
      described('Library', 'library'),
      { ...described('Wide only', 'wideonly'), narrow: false },
      { ...described('Sheet only', 'sheetonly'), wide: false },
    ],
    actions: h('a', { id: 'hire', href: '/hire' }, 'Hire'),
    ...extra,
  });

const footerGroups = Array.from({ length: 9 }, (_, i) => ({
  label: `Group ${i + 1}`,
  links: [
    { href: `/g${i}/a`, label: 'First' },
    { href: `/g${i}/b`, label: 'Second' },
  ],
}));

const scenarios = {
  biaslens: (style) => h(React.Fragment, null, biaslens(style), page),
  measure: (mode) =>
    h(
      React.Fragment,
      null,
      biaslens('links', {
        locales: undefined,
        barActionsNarrow: mode,
        leading: h('button', { type: 'button', 'aria-label': 'Sidebar' }, '≡'),
        actions: h('button', { id: 'theme', type: 'button', 'aria-label': 'Theme' }, '◐'),
      }),
      page,
    ),
  sheetActions: () =>
    h(
      React.Fragment,
      null,
      biaslens('links', {
        locales: undefined,
        actions: h('button', { id: 'bar-control', type: 'button' }, 'Theme ▾'),
        sheetActions: h(
          'div',
          { id: 'sheet-list' },
          h('a', { href: '/theme/light' }, 'Light'),
          h('a', { href: '/theme/dark' }, 'Dark'),
        ),
      }),
      page,
    ),
  solon: (extra) => h(React.Fragment, null, solon(extra), page),
  search: (style) =>
    h(
      React.Fragment,
      null,
      biaslens(style, {
        locales: undefined,
        search: h('input', { id: 'q', type: 'search', 'aria-label': 'Search', size: 12 }),
      }),
      page,
    ),
  footer: () =>
    h(SiteFooter, {
      appearance: 'application',
      chrome: { name: 'Solon', tagline: '', footerNote: 'A note.' },
      groups: footerGroups,
      brandColumn: true,
      footerColumns: 5,
    }),
};

const root = createRoot(document.getElementById('root'));
window.show = (name, arg) => root.render(scenarios[name](arg));
