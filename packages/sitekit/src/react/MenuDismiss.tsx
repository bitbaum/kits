'use client';
import { useEffect } from 'react';

/** Native details works without JS; this adds Escape, outside click and route dismissal. */
export function MenuDismiss({ currentPath }: { currentPath: string }) {
  useEffect(() => {
    const menus = Array.from(document.querySelectorAll<HTMLDetailsElement>('[data-sitekit-menu]'));
    for (const menu of menus) menu.open = false;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      for (const menu of menus)
        if (menu.open) {
          menu.open = false;
          menu.querySelector('summary')?.focus();
        }
    };
    const outside = (event: PointerEvent) => {
      for (const menu of menus) if (!menu.contains(event.target as Node)) menu.open = false;
    };
    const follow = (event: MouseEvent) => {
      if ((event.target as Element).closest('a')) for (const menu of menus) menu.open = false;
    };
    // One open at a time: a section panel opened closes the others.
    const only = (event: Event) => {
      const opened = event.currentTarget as HTMLDetailsElement;
      if (!opened.open) return;
      for (const menu of menus) if (menu !== opened) menu.open = false;
    };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', outside);
    for (const menu of menus) {
      menu.addEventListener('click', follow);
      menu.addEventListener('toggle', only);
    }
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', outside);
      for (const menu of menus) {
        menu.removeEventListener('click', follow);
        menu.removeEventListener('toggle', only);
      }
    };
  }, [currentPath]);
  return null;
}
