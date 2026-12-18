// The pages test/chrome-012-browser.test.js drives: one per scenario, chosen
// by window.show(name). Each item of 0.12 is named where its fixture is.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { SiteMasthead, SiteFooter, SiteTabBar } from '@bitbaum/sitekit/react';

const h = React.createElement;
const chrome = { name: 'Example', tagline: '', footerNote: 'A note.' };
const locales = [
  { href: '/en/pricing', label: 'English', hreflang: 'en', current: true },
  { href: '/de/pricing', label: 'Deutsch', hreflang: 'de' },
];
const groups = [
  {
    label: 'Main',
    primary: true,
    chevron: true,
    items: [
      { path: 'why', label: 'Why' },
      { path: 'pricing', label: 'Pricing' },
    ],
  },
  {
    label: 'Product',
    items: [
      { path: 'how', label: 'How it works' },
      { path: 'pricing', label: 'Pricing again' },
    ],
  },
  {
    label: 'Company',
    items: [
      { path: 'about', label: 'About' },
      { path: 'support', label: 'Report a problem', data: { 'data-report': 'nav' } },
    ],
  },
];
const longPage = h(
  'main',
  { id: 'main' },
  h('p', null, h('a', { id: 'content-link', href: '#target' }, 'Jump')),
  h('div', { style: { height: '2400px' } }, 'Long content'),
  h('h2', { id: 'target', tabIndex: -1 }, 'Target'),
  h('div', { style: { height: '1200px' } }),
);
const footer = (extra = {}) =>
  h(SiteFooter, {
    appearance: 'application',
    chrome,
    currentPath: 'pricing',
    locales,
    groups: [
      {
        label: 'Product',
        links: [
          { href: '/pricing', label: 'Pricing' },
          { href: '/pricing', label: 'Plans' },
          { href: '/how', label: 'How it works' },
          { href: '/docs', label: 'Docs' },
        ],
      },
      {
        label: 'Company',
        links: [
          { href: '/about', label: 'About' },
          { href: '/support', label: 'Report a problem', data: { 'data-report': 'footer' } },
        ],
      },
      {
        label: 'Legal',
        links: [
          { href: '/terms', label: 'Terms' },
          { href: '/privacy', label: 'Privacy' },
        ],
      },
    ],
    ...extra,
  });

const masthead = (extra = {}) =>
  h(SiteMasthead, {
    appearance: 'application',
    menuStyle: 'links',
    chrome,
    mainId: 'main',
    currentPath: 'pricing',
    navItems: [
      { path: 'why', label: 'Why' },
      { path: 'pricing', label: 'Pricing' },
      { path: 'pricing', label: 'Pricing twice' },
    ],
    navGroups: groups,
    actions: h('a', { id: 'signin', href: '/signin' }, 'Sign in'),
    locales,
    backCloses: true,
    ...extra,
  });

const german = [
  {
    label: 'Sicherheitsleitfäden',
    href: '/leitfaeden',
    covers: ['leitfaeden'],
    items: [{ path: 'leitfaeden', label: 'Alle Leitfäden' }],
  },
  {
    label: 'Notfallvorsorgeplanung',
    href: '/vorsorge',
    items: [{ path: 'vorsorge', label: 'Vorsorge' }],
  },
  {
    label: 'Gemeinschaftsunterstützung',
    href: '/gemeinschaft',
    items: [{ path: 'gemeinschaft', label: 'Gemeinschaft' }],
  },
  {
    label: 'Versicherungsangelegenheiten',
    href: '/versicherung',
    items: [{ path: 'versicherung', label: 'Versicherung' }],
  },
  {
    label: 'Häufig gestellte Fragen',
    href: '/fragen',
    items: [{ path: 'fragen', label: 'Fragen' }],
  },
  {
    label: 'Weiterbildungsangebote',
    href: '/weiterbildung',
    items: [{ path: 'weiterbildung', label: 'Weiterbildung' }],
  },
];

const panels = (extra = {}) =>
  masthead({
    menuStyle: 'panels',
    hoverOpen: true,
    navItems: [
      { path: 'pricing', label: 'Pricing' },
      { path: 'blog', label: 'Blog' },
    ],
    navGroups: [
      {
        label: 'Act',
        href: '/act',
        blurb: 'What to do now.',
        items: [{ path: 'act', label: 'Checklists' }],
        featured: { href: '/act/now', label: 'Act now' },
      },
      { label: 'Library', href: '/library', items: [{ path: 'library', label: 'Fields' }] },
      { label: 'About', href: '/about', items: [{ path: 'about', label: 'Team' }] },
    ],
    ...extra,
  });

const tabs = [
  { path: '', label: 'Home', icon: '⌂' },
  {
    path: 'messages',
    label: 'Chat',
    icon: '✉',
    badge: 3,
    badgeLabel: '3 unread',
    covers: ['inbox'],
  },
  {
    onSelect: () => (window.composed = (window.composed ?? 0) + 1),
    label: 'Write',
    icon: '+',
    raised: true,
  },
  { path: 'people', label: 'People', icon: '☺' },
  { path: 'me', label: 'Me', icon: '◎' },
];

const scenarios = {
  links: () => h(React.Fragment, null, masthead(), longPage, footer()),
  linksPinned: () =>
    h(
      React.Fragment,
      null,
      masthead({ pinned: h('a', { id: 'sos', href: '/sos' }, 'SOS') }),
      longPage,
      footer(),
    ),
  search: (placement) =>
    h(
      React.Fragment,
      null,
      masthead({
        searchPlacement: placement,
        search: h('input', {
          id: 'q',
          type: 'search',
          'aria-label': 'Search',
          style: { width: '100%', minWidth: '6rem', minHeight: '40px' },
        }),
      }),
      longPage,
    ),
  dropdown: () => h(React.Fragment, null, masthead({ menuStyle: 'sheet' }), longPage),
  noBack: () => h(React.Fragment, null, masthead({ backCloses: false }), longPage),
  pinnedSheet: () =>
    h(
      React.Fragment,
      null,
      masthead({ pinned: h('a', { id: 'sos', href: '/sos' }, 'SOS'), locales: undefined }),
      longPage,
    ),
  panels: () =>
    h(
      React.Fragment,
      null,
      panels(),
      longPage,
      footer(),
      // A host layer rendered outside the menu (an account dropdown in a portal).
      h(
        'div',
        { role: 'menu', id: 'portal' },
        h('button', { id: 'portal-item', role: 'menuitem' }, 'Profile'),
      ),
    ),
  germanLinks: () =>
    h(
      React.Fragment,
      null,
      masthead({
        navItems: german.map((g) => ({ path: g.href.slice(1), label: g.label })),
      }),
      longPage,
    ),
  germanPanels: () =>
    h(React.Fragment, null, panels({ navItems: [], navGroups: german }), longPage),
  shortPanels: () =>
    h(
      React.Fragment,
      null,
      panels({
        navItems: [],
        navGroups: german.slice(0, 2).map((g) => ({ ...g, label: 'Kurz' + g.href.length })),
      }),
      longPage,
    ),
  collapse1024: () => h(React.Fragment, null, masthead({ collapseAt: 1024 }), longPage),
  collapse1280: () => h(React.Fragment, null, masthead({ collapseAt: 1280 }), longPage),
  footerColumns: () =>
    h(
      React.Fragment,
      null,
      masthead(),
      footer({
        brandColumn: true,
        inlineLastGroup: true,
        brandExtra: h('a', { id: 'social', href: 'https://example.org/' }, 'Social'),
      }),
    ),
  siblings: () => {
    const family = {
      externalInNewTab: true,
      sameTabHosts: ['orangecat.ch', '*.orangecat.ch'],
    };
    const outside = [
      { href: 'https://studio.orangecat.ch/', label: 'Studio' },
      { href: 'https://orangecat.ch/blog', label: 'Blog' },
      { href: 'https://example.org/', label: 'Elsewhere' },
      { href: 'https://notorangecat.ch/', label: 'Lookalike' },
    ];
    return h(
      React.Fragment,
      null,
      masthead({ ...family, navGroups: [...groups, { label: 'Family', items: outside }] }),
      footer({ ...family, groups: [{ label: 'Family', links: outside }] }),
    );
  },
  // Y: studio's bar (the fleet app template): Sign in and three language
  // links as actions, in each menu style.
  studio: (style = 'sheet') =>
    h(
      React.Fragment,
      null,
      h(SiteMasthead, {
        appearance: 'application',
        menuStyle: style,
        chrome: { name: 'Studio', tagline: '', footerNote: '' },
        // A mark and the name, as the template's brand: the mark keeps its size.
        brand: h(
          React.Fragment,
          null,
          h(
            'svg',
            { viewBox: '0 0 10 10', 'aria-hidden': true },
            h('rect', { width: 10, height: 10 }),
          ),
          'Studio',
        ),
        currentPath: 'write',
        navItems: [
          { path: 'write', label: 'Write' },
          { path: 'library', label: 'Library' },
        ],
        navGroups:
          style === 'flat'
            ? undefined
            : [
                {
                  label: 'Studio',
                  primary: true,
                  items: [
                    { path: 'write', label: 'Write' },
                    { path: 'library', label: 'Library' },
                  ],
                },
              ],
        actions: h(
          React.Fragment,
          null,
          h('a', { href: '/signin' }, 'Sign in'),
          ...['EN', 'DE', 'FR'].map((code) =>
            h(
              'a',
              { key: code, href: `/${code.toLowerCase()}`, hrefLang: code.toLowerCase() },
              code,
            ),
          ),
        ),
      }),
      longPage,
    ),
  studioLocales: () =>
    h(
      React.Fragment,
      null,
      h(SiteMasthead, {
        appearance: 'application',
        chrome: { name: 'Studio', tagline: '', footerNote: '' },
        currentPath: 'write',
        navItems: [{ path: 'write', label: 'Write' }],
        actions: h('a', { href: '/signin' }, 'Sign in'),
        locales: [
          { href: '/en/write', label: 'English', hreflang: 'en', current: true },
          { href: '/de/write', label: 'Deutsch', hreflang: 'de' },
          { href: '/fr/write', label: 'Français', hreflang: 'fr' },
        ],
      }),
      longPage,
    ),
  tabbar: (current = 'inbox/1') =>
    h(
      React.Fragment,
      null,
      h('input', { id: 'field', 'aria-label': 'Field' }),
      h(SiteTabBar, { currentPath: current, items: tabs }),
    ),
  tabbarPlain: () =>
    h(SiteTabBar, {
      currentPath: 'inbox/1',
      items: tabs.map((tab) =>
        tab.path === undefined
          ? { onSelect: tab.onSelect, label: tab.label, icon: tab.icon }
          : { path: tab.path, label: tab.label, icon: tab.icon, covers: tab.covers },
      ),
    }),
};

const root = createRoot(document.getElementById('root'));
window.show = (name, arg) => root.render(scenarios[name](arg));
