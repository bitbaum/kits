// The page test/chrome-018-browser.test.js drives: a tab bar whose links stay
// in the page, as a client router's do, so the test says when the next page
// has arrived: window.show(currentPath, currentStyle, under). `under` puts
// every tab under another path, which draws the bar's tabs afresh.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { SiteTabBar } from '@bitbaum/sitekit/react';

const h = React.createElement;
const mark = h(
  'svg',
  { viewBox: '0 0 10 10', 'aria-hidden': true },
  h('rect', { width: 10, height: 10 }),
);
// A router's Link: the click is its own, and no document is loaded.
const Link = ({ href, children, ...rest }) =>
  h('a', { href, ...rest, onClick: (event) => event.preventDefault() }, children);

const bar = (currentPath, currentStyle, under = '') =>
  h(SiteTabBar, {
    currentPath,
    currentStyle,
    Link,
    items: [
      { path: `${under}dashboard`, label: 'Home', icon: mark },
      { path: `${under}cat`, label: 'Cat', icon: mark },
      { path: `${under}desk`, label: 'Desk', icon: mark },
      { label: 'Create', icon: mark, onSelect: () => {} },
    ],
  });

const root = createRoot(document.getElementById('root'));
window.show = (currentPath, currentStyle, under) =>
  root.render(bar(currentPath, currentStyle, under));
