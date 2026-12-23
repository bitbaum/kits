'use client';
import { useEffect } from 'react';

/**
 * The navigation is one row that scrolls; this brings the screen somebody is
 * on into view when the page opens. Without JavaScript the row still works:
 * it starts at Overview. A product with its own frame puts `data-nav-scroll`
 * on its row and renders this beside it.
 */
export function NavScroll() {
  useEffect(() => {
    for (const row of document.querySelectorAll<HTMLElement>('.adk-nav, [data-nav-scroll]')) {
      const current = row.querySelector<HTMLElement>('[aria-current="page"]');
      if (!current) continue;
      const at = current.getBoundingClientRect().left - row.getBoundingClientRect().left;
      row.scrollLeft += at - (row.clientWidth - current.offsetWidth) / 2;
    }
  }, []);
  return null;
}
