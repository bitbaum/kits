'use client';
import { useEffect } from 'react';

/**
 * Hides the tab bar while the on-screen keyboard is open (0.12): the bar would
 * otherwise ride up on the keyboard and cover the field being typed in. The
 * keyboard is read as the visual viewport losing more than 150px of the layout
 * viewport (scaled back, so a pinch zoom does not count) while a text field
 * has focus.
 */
export function TabBarKeyboard() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const editable = (el: Element | null) =>
      el instanceof HTMLElement &&
      (el.isContentEditable ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement ||
        (el instanceof HTMLInputElement &&
          !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file'].includes(
            el.type,
          )));
    const check = () => {
      const lost = window.innerHeight - viewport.height * viewport.scale;
      const open = lost > 150 && editable(document.activeElement);
      for (const bar of document.querySelectorAll<HTMLElement>('.sk-tabbar'))
        if (open) bar.setAttribute('data-sk-keyboard', '');
        else bar.removeAttribute('data-sk-keyboard');
    };
    viewport.addEventListener('resize', check);
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', check);
    check();
    return () => {
      viewport.removeEventListener('resize', check);
      document.removeEventListener('focusin', check);
      document.removeEventListener('focusout', check);
    };
  }, []);
  return null;
}
