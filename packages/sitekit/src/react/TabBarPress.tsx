'use client';
import { useEffect } from 'react';

/** How long a pressed tab waits for its page before the bar says again where the reader is. */
const PATIENCE = 8000;

/** One listener for the page, however many bars it has. */
let bars = 0;
let stop: (() => void) | undefined;

function listen(): () => void {
  let timer = 0;
  let arrival: MutationObserver | undefined;
  const clear = () => {
    window.clearTimeout(timer);
    arrival?.disconnect();
    arrival = undefined;
    for (const el of document.querySelectorAll('[data-sk-pressed], [data-sk-pressing]')) {
      el.removeAttribute('data-sk-pressed');
      el.removeAttribute('data-sk-pressing');
    }
  };
  const onClick = (event: MouseEvent) => {
    // With a key held or another button the page opens beside this one:
    // nothing here is on its way.
    const beside = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (event.button !== 0 || beside) return;
    const tab = event.target instanceof Element ? event.target.closest('a.sk-tab') : null;
    const bar = tab?.closest('.sk-tabbar');
    if (!tab || !bar) return;
    if (tab.getAttribute('aria-current') === 'page') return;
    if (tab.getAttribute('target') === '_blank') return;
    clear();
    const from = bar.querySelector('.sk-tab[aria-current="page"]');
    tab.setAttribute('data-sk-pressed', '');
    bar.setAttribute('data-sk-pressing', '');
    // The page has arrived when the bar names another tab as the current
    // one, or when the pressed tab is no longer in it (a bar drawn afresh).
    arrival = new MutationObserver(() => {
      const moved = bar.querySelector('.sk-tab[aria-current="page"]') !== from;
      if (moved || !bar.contains(tab)) clear();
    });
    arrival.observe(bar, {
      attributes: true,
      attributeFilter: ['aria-current'],
      childList: true,
      subtree: true,
    });
    timer = window.setTimeout(clear, PATIENCE);
  };
  document.addEventListener('click', onClick);
  window.addEventListener('pageshow', clear);
  return () => {
    clear();
    document.removeEventListener('click', onClick);
    window.removeEventListener('pageshow', clear);
  };
}

/**
 * A tapped tab answers at once (0.18). Until the next page arrives, the tab a
 * finger pressed is drawn as the current one and the one being left as any
 * other: a page can take a second to come, and a bar that shows nothing in
 * that second reads as a tap that missed, so it is tapped again.
 *
 * Drawn from the DOM, like the keyboard and the scroll states, so the bar
 * stays a server component and works with any Link. A plain click on a link
 * tab that is not the current one marks it `data-sk-pressed` and its bar
 * `data-sk-pressing`. The marks come off when the bar names another tab as
 * the current one (the page arrived), after eight seconds (it did not), and
 * when the page is shown again from the back-forward cache. `aria-current`
 * itself is never touched: it says where the reader is, not where they are
 * going.
 */
export function TabBarPress() {
  useEffect(() => {
    if (bars++ === 0) stop = listen();
    return () => {
      if (--bars === 0) stop?.();
    };
  }, []);
  return null;
}
