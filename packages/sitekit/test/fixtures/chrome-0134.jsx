// The page test/chrome-0134-browser.test.js drives: heidi's phone bar,
// server-rendered and hydrated late, with a late font and an account control
// that changes after mount. The query string sets the delays.
import React, { useEffect, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { SiteMasthead } from '@bitbaum/sitekit/react';

const h = React.createElement;
const params = new URLSearchParams(window.location.search);
const hydrateAfter = Number(params.get('hydrate') ?? 0);
const changeAfter = Number(params.get('change') ?? 0);
// collapseAt from the query: 1024 (heidi), 1280, or the default.
const collapseAt = params.get('collapse') ? Number(params.get('collapse')) : undefined;
// fit=1: solon's bar instead, two fixed-width actions that fit a phone row.
const fit = params.get('fit') === '1';
// menu=: the Menu button's label (two words can wrap where one cannot).
const menuLabel = params.get('menu') || 'Menu';
// from=: menuLabelFrom (0.13.5).
const menuLabelFrom = params.get('from') ? Number(params.get('from')) : undefined;
// locales=1 (0.13.6): heidi's language switch, in the bar only when wide.
const withLocales = params.get('locales') === '1';
const localeProps = withLocales
  ? {
      locales: [
        { href: '/fr/chat', label: 'Français', hreflang: 'fr', current: true },
        { href: '/de/chat', label: 'Deutsch', hreflang: 'de' },
        { href: '/it/chat', label: 'Italiano', hreflang: 'it' },
      ],
      localesLabel: 'Langue',
      localeCodes: true,
      barLocales: 'wide',
      barLocalesStyle: 'switch',
    }
  : {};

// What the page measured, and when (read by the test).
window.__samples = [];
window.__events = [];
const sample = (label) => {
  const row = document.querySelector('.sk-masthead-row');
  const edge = row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight);
  const rights = Array.from(row.children)
    .filter((el) => el.getClientRects().length)
    .map((el) => el.getBoundingClientRect().right);
  window.__samples.push({
    label,
    over: Math.max(...rights) - edge,
    page: document.documentElement.scrollWidth,
  });
};
// After an event, measure once the page has had four frames to settle,
// unless another event came in the meantime (then that one measures).
const settle = (label) => {
  window.__events.push(label);
  const count = window.__events.length;
  let frames = 4;
  const next = () => {
    if (window.__events.length !== count) return;
    if (frames-- > 0) requestAnimationFrame(next);
    else sample(`${label} settled`);
  };
  requestAnimationFrame(next);
};
window.__settle = settle;
document.fonts.addEventListener('loadingdone', () => settle('font'));

// The account control resolves after mount, wider, with a badge.
function Account() {
  const [known, setKnown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setKnown(true);
      requestAnimationFrame(() => settle('change'));
    }, changeAfter);
    return () => clearTimeout(timer);
  }, []);
  return h(
    'a',
    { id: 'account', href: '/fr/compte' },
    known ? 'Mon compte' : 'Compte',
    known ? h('span', { className: 'badge' }, ' 3') : null,
  );
}

const mark = h(
  'svg',
  { viewBox: '0 0 10 10', width: 30, height: 30, 'aria-hidden': true },
  h('rect', { width: 10, height: 10 }),
);
const App = () =>
  h(SiteMasthead, {
    appearance: 'application',
    menuStyle: 'panels',
    chrome: { name: 'Heidi', tagline: '', footerNote: '' },
    // solon's bar shows the mark alone on a phone.
    brand: fit
      ? mark
      : h(
          React.Fragment,
          null,
          mark,
          h('span', { style: { display: 'inline-block', width: '54px' } }, 'Heidi'),
        ),
    brandShrink: false,
    currentPath: 'fr/chat',
    basePath: 'fr',
    collapseAt,
    barActionsNarrow: 'measure',
    navItems: [
      { path: 'chat', label: 'Chat', order: 0 },
      { path: 'orgs', label: 'Pour les organisations', order: 4 },
    ],
    navGroups: [
      {
        label: 'Apprendre',
        covers: ['learn'],
        order: 1,
        items: [
          { path: 'learn/situations', label: 'Situations', description: 'De vraies phrases.' },
        ],
      },
      {
        label: "S'exercer",
        covers: ['practice'],
        order: 2,
        items: [{ path: 'practice/speak', label: 'Parler', description: 'Le dire.' }],
      },
    ],
    menuLabel,
    menuLabelFrom,
    ...localeProps,
    // fit: solon's Sign in and Theme, fixed widths. Otherwise heidi's phone
    // bar: the door for organisations and the account.
    actions: fit
      ? h(
          React.Fragment,
          null,
          h('a', { id: 'signin', href: '/signin', style: { width: '64px', padding: 0 } }, 'In'),
          h(
            'button',
            { id: 'theme', type: 'button', style: { width: '44px', height: '44px' } },
            'T',
          ),
        )
      : h(
          React.Fragment,
          null,
          h('a', { id: 'orgs', href: '/fr/organisations' }, 'Pour les organisations'),
          h(Account),
        ),
  });

const root = document.getElementById('root');
root.innerHTML = renderToString(h(App));
sample('server');
if (params.get('hydrate') !== 'never')
  setTimeout(() => {
    sample('before hydration');
    hydrateRoot(root, h(App));
    requestAnimationFrame(() => settle('hydrate'));
  }, hydrateAfter);
