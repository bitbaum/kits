'use client';
import { useEffect } from 'react';

/**
 * The tab bar's compact state on scroll (0.13.1, `compactOnScroll`): going
 * down the page past the first 24px marks the bar `data-sk-compact`, going up
 * (or back near the top) takes it off. Moves of under 8px are ignored, so a
 * finger resting on the page does not flicker it. styles.css draws the state.
 */
export function TabBarScroll() {
  useEffect(() => {
    const bars = () => document.querySelectorAll<HTMLElement>('.sk-tabbar');
    for (const bar of bars()) bar.setAttribute('data-sk-compactable', '');
    let last = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      if (Math.abs(y - last) < 8 && y > 24) return;
      const compact = y > 24 && y > last;
      last = y;
      for (const bar of bars())
        if (compact) bar.setAttribute('data-sk-compact', '');
        else bar.removeAttribute('data-sk-compact');
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
