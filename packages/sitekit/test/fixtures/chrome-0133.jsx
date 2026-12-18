// The pages test/chrome-0133-browser.test.js drives (0.13.2's, and more), chosen by window.show(name, arg).
import React from 'react';
import { createRoot } from 'react-dom/client';
import { SiteMasthead, SiteFooter, SiteTabBar, SiteAction } from '@bitbaum/sitekit/react';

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
  {
    path: 'dashboard/cat',
    label: 'Cat',
    icon: h(
      'svg',
      { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor' },
      h('path', { id: 'cat-path', d: 'M4 4h16v16H4z', strokeWidth: 1.5 }),
    ),
  },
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
  {
    path: 'messages',
    label: 'Chat',
    icon: '✉',
    badge: h('b', { id: 'dot' }, '•'),
    badgeLabel: 'new messages',
  },
];

// Shaped like heidi's header (heidi-before/result.json): locale-prefixed
// paths, Chat | Lernen Üben Zusammen as card panels | Für Organisationen,
// Pläne, Über Heidi; a grouped language switch with a globe and appearance.
const icon = (d) => h('svg', { viewBox: '0 0 20 20', 'aria-hidden': true }, h('path', { d }));
const NoPrefetch = (props) => h('a', { ...props, 'data-prefetch': 'false' });
const heidiLocales = [
  ['gsw', 'Schwiizerdütsch', 'dialect'],
  ['de', 'Deutsch', 'national'],
  ['fr', 'Français', 'national'],
  ['it', 'Italiano', 'national'],
  ['rm', 'Rumantsch', 'national'],
  ['en', 'English', 'more'],
  ['ru', 'Русский', 'more'],
].map(([code, label, group]) => ({
  href: `/${code}/learn/dialects`,
  label,
  hreflang: code,
  group,
  current: code === 'de',
  data: { 'data-locale': code },
}));
const learnItems = [
  'situations',
  'customs',
  'reading',
  'grammar',
  'dialects',
  'words',
  'languages',
].map((path, i) => ({
  path: `learn/${path}`,
  label: path[0].toUpperCase() + path.slice(1),
  description: `What ${path} is for.`,
  icon: icon(`M${2 + i} 2h10v16H${2 + i}z`),
}));
const heidi = (extra = {}) =>
  h(SiteMasthead, {
    appearance: 'application',
    menuStyle: 'panels',
    chrome: { name: 'Heidi', tagline: '', footerNote: '' },
    brand: brand(50, 'Heidi'),
    Link: NoPrefetch,
    currentPath: 'de/learn/dialects',
    navItems: [
      { path: 'chat', label: 'Chat', order: 1 },
      { path: 'orgs', label: 'Für Organisationen', order: 5, data: { 'data-nav-orgs': '' } },
      { path: 'plans', label: 'Pläne', order: 6, match: 'prefix' },
      { path: 'about', label: 'Über Heidi', order: 7 },
    ],
    navGroups: [
      {
        label: 'Lernen',
        covers: ['learn'],
        order: 2,
        separatorBefore: true,
        data: { 'data-menu-learn': '' },
        items: [...learnItems, { path: 'learn/dialects/bern', label: 'Bärndütsch', level: 2 }],
        extra: h('p', { id: 'dialect-row' }, 'Züridütsch · Bärndütsch · Baseldytsch'),
      },
      {
        label: 'Üben',
        covers: ['practice'],
        match: 'exact',
        order: 3,
        items: [
          { path: 'practice/speak', label: 'Sprechen', description: 'Selber sagen.' },
          { path: 'practice/drills', label: 'Übungen', description: 'Kurze Übungen.' },
        ],
      },
      {
        label: 'Zusammen',
        covers: ['together'],
        order: 4,
        items: [{ path: 'together/table', label: 'Stammtisch', description: 'Der Tisch.' }],
      },
    ],
    locales: heidiLocales,
    localeGroupLabels: { dialect: 'Dialekt', national: 'Landessprachen', more: 'Weitere' },
    localesExtra: h(
      'div',
      { id: 'appearance' },
      h('button', { type: 'button' }, 'Hell'),
      h('button', { type: 'button' }, 'Dunkel'),
    ),
    localesIcon: h(
      'svg',
      { id: 'globe', viewBox: '0 0 10 10' },
      h('circle', { cx: 5, cy: 5, r: 4 }),
    ),
    localesLabel: 'Sprache',
    barLocales: 'wide',
    localesFold: true,
    onLocaleChoose: (locale) => sessionStorage.setItem('chosen', locale.hreflang),
    panelLayout: 'cards',
    hoverOpen: 'switch',
    sheetCurrent: 'dot',
    menuLabel: 'Menü',
    closeLabel: 'Schliessen',
    openLabel: 'Menü schliessen',
    ...extra,
  });

// orangecat's phone sheet: Product as the primary group with its heading,
// the account actions pinned at the foot, enough groups to scroll.
const ocSheet = (extra = {}) =>
  h(SiteMasthead, {
    appearance: 'application',
    menuStyle: 'panels',
    chrome: { name: 'OrangeCat', tagline: '', footerNote: '' },
    brand: brand(110, 'OrangeCat'),
    currentPath: 'pricing',
    navItems: [{ path: 'pricing', label: 'Pricing' }],
    navGroups: [
      {
        label: 'Product',
        primary: true,
        items: [
          { path: 'product/wallets', label: 'Wallets' },
          { path: 'product/projects', label: 'Projects' },
        ],
      },
      ...['About', 'Ecosystem', 'Community', 'Learn', 'Legal'].map((label) => ({
        label,
        items: Array.from({ length: 4 }, (_, i) => ({
          path: `${label.toLowerCase()}/${i}`,
          label: `${label} ${i + 1}`,
          // `divided` (0.13.6): a divider before About 3.
          dividerBefore: Boolean(extra.divided && label === 'About' && i === 2) || undefined,
        })),
      })),
    ],
    actions: h(
      React.Fragment,
      null,
      h('a', { id: 'login', href: '/login' }, 'Log in'),
      h('a', { id: 'start', href: '/start' }, 'Get started'),
    ),
    ...extra,
  });

// heidi in French (0.13.2, items 10–16): the bar holds at 1024 (collapseAt),
// «Pour les organisations» folds first, «Tarifs» next, «Accueil» only from
// showFrom; one globe in the bar; the appearance and a footer in the sheet.
const heidiFr = (extra = {}) =>
  heidi({
    collapseAt: 1024,
    basePath: 'de',
    navItems: [
      { path: '', label: 'Accueil', order: 0, showFrom: 1500, data: { 'data-nav-home': '' } },
      { path: 'chat', label: 'Chat', order: 1 },
      {
        path: 'orgs',
        label: 'Pour les organisations',
        order: 5,
        foldPriority: 1,
        separatorBefore: true,
        data: { 'data-nav-orgs': '' },
      },
      { path: 'plans', label: 'Tarifs', order: 6, foldPriority: 2 },
      { path: 'about', label: 'À propos', order: 7 },
    ],
    barLocalesStyle: 'switch',
    localeCodes: true,
    localeCurrent: 'filled',
    sheetFooter: h('p', { id: 'sheet-foot' }, 'Heidi · 2026'),
    ...extra,
  });

// heidi's real French bar (0.13.3, item 3). Widths measured on
// https://fragheidi.ch/fr with Playwright on 2026-12-18 at 1024, 1280 and
// 1440px (the same at all three but the account): the brand 96, Chat 44,
// a hairline 1 with 8px a side, Apprendre 100, S'exercer 95, Ensemble 92,
// «Pour les organisations» 158, «Offres» 53, «À propos d'Heidi» 125, 12px
// between entries; the language button (globe and FR) 55; Réglages 44 and
// «Se connecter» 123 (131 at 1024px), 8px apart and 8px after the language;
// 16px from the brand to the first entry. Here each entry carries its 12px
// as its own width (sitekit's bar has no gap between entries), the row gap
// is heidi's 16px, and the menu button, which the live bar never shows wide,
// is heidi's phone one, 76px. The row is 1088px from 1152px up, 32px a side
// (20px on a phone).
const HEIDI_BAR = `
.sk-masthead { --sk-width: 72rem; --sk-gutter: 2rem; --sk-nav-item-gap: 0px; --sk-masthead-gap: 16px;
  --sk-nav-separator-margin: 8px; --sk-tools-gap: 8px }
@media (max-width: 639.98px) { .sk-masthead { --sk-gutter: 1.25rem } }
@media (min-width: 640px) and (max-width: 1024px) {
  .sk-masthead-row > .sk-account-actions #account { width: 131px !important }
}
.sk-panels > * { flex-shrink: 0 }
.sk-panel > summary, .sk-panel-link { padding: 0 !important; justify-content: center; overflow: hidden }
[data-w] > summary, a[data-w] { width: var(--w) }
.sk-grouped-menu--narrow > summary { width: 76px; padding: 0; overflow: hidden }
.sk-locale-switch > summary { padding: 0 8px; gap: 0 }
.sk-locale-icon { display: inline-flex; width: 18px }
.sk-locale-current { display: inline-block; width: 21px; overflow: hidden }
.sk-locale-switch .sk-panel-chevron { display: none }
`;
// A live width plus the 12px between live entries.
const LIVE = { chat: 44, learn: 100, practice: 95, together: 92, orgs: 158, plans: 53, about: 125 };
const w = (key) => ({ 'data-w': '', 'data-width': key });
const heidiBar = (extra = {}) =>
  h(
    React.Fragment,
    null,
    h(
      'style',
      null,
      HEIDI_BAR +
        Object.entries(LIVE)
          .map(([key, n]) => `[data-width="${key}"] { --w: ${n + 12}px }`)
          .join('\n'),
    ),
    h(SiteMasthead, {
      appearance: 'application',
      menuStyle: 'panels',
      chrome: { name: 'Heidi', tagline: '', footerNote: '' },
      brand: brand(46, 'Heidi'),
      Link: NoPrefetch,
      basePath: 'fr',
      currentPath: 'fr/chat',
      collapseAt: 1024,
      panelLayout: 'cards',
      hoverOpen: 'switch',
      sheetCurrent: 'dot',
      navItems: [
        { path: 'chat', label: 'Chat', order: 0, data: w('chat') },
        {
          path: 'orgs',
          label: 'Pour les organisations',
          order: 4,
          foldPriority: 1,
          data: { ...w('orgs'), 'data-nav-orgs': '' },
        },
        { path: 'plans', label: 'Offres', order: 5, foldPriority: 2, data: w('plans') },
        { path: 'about', label: "À propos d'Heidi", order: 6, foldPriority: 3, data: w('about') },
      ],
      navGroups: [
        {
          label: 'Apprendre',
          covers: ['learn'],
          order: 1,
          separatorBefore: true,
          data: w('learn'),
          items: learnItems,
        },
        {
          label: "S'exercer",
          covers: ['practice'],
          order: 2,
          data: w('practice'),
          items: [{ path: 'practice/speak', label: 'Parler', description: 'Le dire.' }],
        },
        {
          label: 'Ensemble',
          covers: ['together'],
          order: 3,
          data: w('together'),
          items: [{ path: 'together/table', label: 'Stammtisch', description: 'La table.' }],
        },
      ],
      locales: heidiLocales.map((l) => ({
        ...l,
        href: l.href.replace('/learn/dialects', '/chat'),
        current: l.hreflang === 'fr',
      })),
      localeGroupLabels: { dialect: 'Dialecte', national: 'Langues nationales', more: 'Autres' },
      localesIcon: h(
        'svg',
        { id: 'globe', viewBox: '0 0 10 10', width: 18, height: 18 },
        h('circle', { cx: 5, cy: 5, r: 4 }),
      ),
      localesLabel: 'Langue',
      barLocales: 'wide',
      barLocalesStyle: 'switch',
      // The code goes only after the three entries that can fold.
      localesFoldPriority: 3.5,
      menuLabel: 'Menu',
      actions: h(
        'div',
        { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
        box(44, { id: 'settings', 'aria-label': 'Réglages' }, '⚙'),
        box(123, { id: 'account', href: '/fr/login' }, 'Se connecter'),
      ),
      sheetActionsPlacement: 'top',
      ...extra,
    }),
    page,
  );

const scenarios = {
  heidiBar,
  // heidi's phone bar (0.13.3, item 1): the brand never shrinks, the account
  // control stays while it fits and resolves late (#account grows).
  heidiPhone: (extra) =>
    heidiBar({
      brandShrink: false,
      barActionsNarrow: 'measure',
      actions: box(44, { id: 'account', href: '/fr/login' }, 'Se connecter'),
      ...extra,
    }),
  // solon with its Sign in as a SiteAction (0.13.3, item 4).
  solonAction: ({ signin = {}, ...extra } = {}) =>
    h(
      React.Fragment,
      null,
      h(
        'style',
        null,
        '.sk-panels > * { flex-shrink: 0 } .sk-panel > summary { width: 120px; padding: 0 !important; justify-content: center; overflow: hidden }',
      ),
      solon({
        collapseAt: 1024,
        pinned: h(SiteAction, signin, box(120, { id: 'signin', href: '/signin' }, 'SIGN IN')),
        ...extra,
      }),
      page,
    ),
  heidiFr: (extra) => h(React.Fragment, null, heidiFr(extra), page),
  ocSheet: (extra) => h(React.Fragment, null, ocSheet(extra), page),
  heidi: (extra) =>
    h(
      React.Fragment,
      null,
      heidi(extra),
      page,
      h(SiteFooter, {
        appearance: 'application',
        chrome: { name: 'Heidi', tagline: '', footerNote: 'Schweizerdeutsch verstehen.' },
        Link: NoPrefetch,
        groups: [7, 4, 2, 9].map((n, g) => ({
          label: `Group ${g + 1}`,
          links: Array.from({ length: n }, (_, i) => ({ href: `/f${g}/${i}`, label: `Link ${i}` })),
        })),
        footerNarrowFlow: extra?.footerNarrowFlow ?? 'column',
      }),
    ),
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
