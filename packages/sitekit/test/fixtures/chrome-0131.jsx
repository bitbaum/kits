// The pages test/chrome-0131-browser.test.js drives, chosen by window.show(name, arg).
import React from 'react';
import { createRoot } from 'react-dom/client';
import { SiteMasthead, SiteFooter, SiteTabBar } from '@bitbaum/sitekit/react';

const h = React.createElement;
const mark = h(
  'svg',
  { viewBox: '0 0 10 10', 'aria-hidden': true },
  h('rect', { width: 10, height: 10 }),
);
// Fixed widths, so a fit is the same with every font: what is measured is
// sitekit's own part of the row (the menu button, the gaps, the folds).
const box = (width, props, text) =>
  h(
    props.href ? 'a' : 'button',
    {
      type: props.href ? undefined : 'button',
      ...props,
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${width}px`,
        minHeight: '44px',
        padding: 0,
        overflow: 'hidden',
        whiteSpace: 'nowrap',
      },
    },
    text,
  );
// solon's brand: a 28px mark and the name, as wide as sitekit's default 38px
// mark and a 70px name.
const brand = (width = 70, name = 'SOLON') =>
  h(
    React.Fragment,
    null,
    mark,
    h('span', { className: 'name', style: { display: 'inline-block', width: `${width}px` } }, name),
  );
const page = h('main', { id: 'main' }, h('div', { style: { height: '2400px' } }, 'Content'));

const described = (label, path, extra = {}) => ({
  label,
  href: `/${path}`,
  covers: [path],
  items: [
    { path, label: `${label} overview`, description: `What ${label} is for.` },
    { path: `${path}/more`, label: `More ${label}`, description: 'A longer read.' },
  ],
  ...extra,
});

// Shaped like solon's bar (navigation.tsx): the mark and name, Find (the
// search slot), Sign in (pinned), the theme (an action kept by measure) and
// the menu; panels, folded sections, the sheet's own actions first.
const solon = (extra = {}) =>
  h(SiteMasthead, {
    appearance: 'application',
    menuStyle: 'panels',
    chrome: { name: 'Solon', tagline: '', footerNote: '' },
    brand: brand(),
    currentPath: 'act/more',
    navItems: [],
    navGroups: [
      { label: 'Start', primary: true, items: [{ path: '', label: 'Home' }] },
      described('Act', 'act'),
      described('Library', 'library'),
      described('People', 'people'),
      described('Money', 'money'),
    ],
    search: box(48, { id: 'find', 'aria-label': 'Find' }, '⌕'),
    pinned: box(60, { id: 'signin', href: '/signin' }, 'SIGN IN'),
    actions: box(44, { id: 'theme', 'aria-label': 'Theme' }, '◐'),
    // The host's own disclosure in the sheet (solon's language list).
    sheetActions: h(
      React.Fragment,
      null,
      h('a', { id: 'hire', href: '/hire' }, 'Hire'),
      h('details', { id: 'host' }, h('summary', null, 'Language'), h('a', { href: '/de' }, 'DE')),
    ),
    sheetActionsPlacement: 'top',
    barActionsNarrow: 'measure',
    foldGroups: true,
    sheetClose: false,
    ...extra,
  });

const locales = [
  { href: '/en', label: 'English', hreflang: 'en', current: true },
  { href: '/de', label: 'Deutsch', hreflang: 'de' },
];

// Shaped like orangecat's: Product, Pricing, Blog, About, Ecosystem, the
// menu before the brand, a brand that never shrinks.
const orangecat = (extra = {}) =>
  h(SiteMasthead, {
    appearance: 'application',
    menuStyle: 'panels',
    chrome: { name: 'OrangeCat', tagline: '', footerNote: '' },
    brand: brand(110, 'OrangeCat'),
    currentPath: 'pricing',
    navItems: [
      { path: 'pricing', label: 'Pricing', order: 2 },
      { path: 'blog', label: 'Blog', order: 3 },
    ],
    navGroups: [
      described('Product', 'product', { order: 1 }),
      described('About', 'about', { order: 4 }),
      described('Ecosystem', 'ecosystem', { order: 5 }),
    ],
    actions: h(
      React.Fragment,
      null,
      box(70, { id: 'login', href: '/login' }, 'Log in'),
      box(80, { id: 'start', href: '/start' }, 'Get started'),
    ),
    menuPlacement: 'start',
    brandShrink: false,
    ...extra,
  });

const footerGroups = (n) =>
  Array.from({ length: n }, (_, i) => ({
    label: `Group ${i + 1}`,
    links: [
      { href: `/g${i}/a`, label: 'First' },
      { href: `/g${i}/b`, label: 'Second' },
    ],
  }));

const tabs = () => [
  { path: 'dashboard', label: 'Home', icon: '⌂', match: 'exact' },
  { path: 'dashboard/cat', label: 'Cat', icon: '◎' },
  {
    label: 'Create',
    icon: '+',
    raised: true,
    ref: (el) => {
      window.createTab = el;
    },
    onSelect: () => {
      window.created = (window.created ?? 0) + 1;
    },
  },
  { path: 'messages', label: 'Chat', icon: '✉' },
];

const scenarios = {
  solon: (extra) => h(React.Fragment, null, solon(extra), page),
  // solon's bar with the masthead's own language switch as well.
  solonLocales: (extra) => h(React.Fragment, null, solon({ locales, ...extra }), page),
  orangecat: (extra) => h(React.Fragment, null, orangecat(extra), page),
  footer: (extra = {}) =>
    h(SiteFooter, {
      appearance: 'application',
      chrome: { name: 'Solon', tagline: '', footerNote: 'A note.' },
      groups: footerGroups(4),
      brandColumn: true,
      footerColumns: 5,
      ...extra,
    }),
  tabbar: (extra = {}) =>
    h(
      React.Fragment,
      null,
      page,
      h(SiteTabBar, {
        items: tabs(),
        currentPath: window.location.pathname,
        compactOnScroll: true,
        className: 'app-mobile-nav',
        data: { 'data-fc-avoid': '' },
        ...extra,
      }),
    ),
};

const root = createRoot(document.getElementById('root'));
window.show = (name, arg) => root.render(scenarios[name](arg));
