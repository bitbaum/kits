'use client';
import { useEffect } from 'react';

/**
 * The navigation is one row that scrolls; this brings the screen somebody is
 * on into view when the page opens. Without JavaScript the row still works:
 * it starts at Overview.
 */
export function NavScroll() {
  useEffect(() => {
    for (const row of document.querySelectorAll<HTMLElement>('.adk-nav')) {
      const current = row.querySelector<HTMLElement>('[aria-current="page"]');
      if (!current) continue;
      const left = current.offsetLeft - (row.clientWidth - current.offsetWidth) / 2;
      row.scrollLeft = Math.max(0, left);
    }
  }, []);
  return null;
}
