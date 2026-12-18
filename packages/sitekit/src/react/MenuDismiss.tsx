'use client';
import { useEffect } from 'react';

/**
 * Native details works without JS; this adds what a script can:
 *
 * - Escape, an outside click, following a link and navigating close a menu,
 *   and one menu is open at a time (0.10).
 * - Focus leaving an open menu closes it, as in the W3C APG
 *   disclosure-navigation example (0.12).
 * - The phone sheet (menuStyle 'links' and 'panels') is a modal while open: the
 *   rest of the page is inert, focus wraps inside it, and Back closes it
 *   instead of leaving the page, with no stray history entry left behind (0.12).
 * - The masthead's real bottom and height as CSS variables, so the sheet starts
 *   under a banner and anchors land below the sticky bar (0.12).
 * - A desktop row that does not fit collapses to the menu (0.12).
 * - Arrow keys move between section buttons; an opt-in hover opens panels (0.12).
 */

/** Menus already handled by a MenuDismiss: a page with two navs binds each once. */
const claimed = new WeakSet<HTMLDetailsElement>();
const SHEET_STATE = '__sitekitSheet';

const isSheet = (menu: HTMLDetailsElement) => menu.classList.contains('sk-grouped-menu--narrow');
const summaryOf = (menu: HTMLDetailsElement) => menu.querySelector<HTMLElement>(':scope > summary');
const shown = (el: Element) => el.getClientRects().length > 0;
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function MenuDismiss({
  currentPath,
  backCloses = false,
}: {
  currentPath: string;
  /**
   * Back closes the open phone sheet (0.12, C). Off by default: it adds a
   * history entry while the sheet is open and steps back before following a
   * link from it, which a client router (Next.js) also listens to. Turn it on
   * once checked on the product's real pages.
   */
  backCloses?: boolean;
}) {
  useEffect(() => {
    const menus = Array.from(
      document.querySelectorAll<HTMLDetailsElement>('[data-sitekit-menu]'),
    ).filter((menu) => !claimed.has(menu));
    if (menus.length === 0) return;
    for (const menu of menus) {
      claimed.add(menu);
      menu.open = false;
      // Script is here: the sheet's own close button can work.
      menu.setAttribute('data-sk-menu-js', '');
    }
    const cleanups: Array<() => void> = [];
    const on = <E extends Event>(
      target: EventTarget,
      type: string,
      listener: (event: E) => void,
      options?: boolean | AddEventListenerOptions,
    ) => {
      target.addEventListener(type, listener as EventListener, options);
      cleanups.push(() => target.removeEventListener(type, listener as EventListener, options));
    };
    const root = document.documentElement;
    const header = menus[0]?.closest<HTMLElement>('.sk-masthead') ?? null;

    // ── The masthead's measurements (J, K) ──────────────────────────────────
    const measureMasthead = () => {
      if (!header) return;
      const row = header.querySelector('.sk-masthead-row') ?? header;
      root.style.setProperty(
        '--sk-masthead-bottom',
        `${Math.max(0, row.getBoundingClientRect().bottom)}px`,
      );
      root.style.setProperty('--sk-masthead-height', `${header.getBoundingClientRect().height}px`);
    };
    // The width the page's scrollbar takes, while the page can still scroll:
    // the scroll lock pads it back so nothing shifts (A).
    const measureGap = () => {
      if (menus.some((menu) => menu.open && isSheet(menu))) return;
      root.style.setProperty('--sk-scrollbar-gap', `${window.innerWidth - root.clientWidth}px`);
    };

    // ── The modal phone sheet (A, C) ─────────────────────────────────────────
    let modal: HTMLDetailsElement | null = null;
    let inerted: HTMLElement[] = [];
    let ownEntry = false;
    let expectPop = false;
    let pendingClick: HTMLAnchorElement | null = null;
    let pendingTimer: ReturnType<typeof setTimeout> | undefined;
    let bypass = false;

    const activate = (menu: HTMLDetailsElement) => {
      if (modal === menu) return;
      modal = menu;
      measureMasthead();
      // Everything but the menu's own ancestors (and a pinned control, which
      // must never stop working) is inert while the sheet is open.
      let node: Element = menu;
      while (node.parentElement && node !== document.body) {
        for (const sibling of Array.from(node.parentElement.children)) {
          if (sibling === node || !(sibling instanceof HTMLElement)) continue;
          if (sibling.classList.contains('sk-pinned')) continue;
          if (/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(sibling.tagName) || sibling.inert) continue;
          sibling.inert = true;
          inerted.push(sibling);
        }
        node = node.parentElement;
      }
      if (!backCloses) return;
      const state: unknown = history.state;
      history.pushState(
        { ...(state && typeof state === 'object' ? state : {}), [SHEET_STATE]: true },
        '',
      );
      ownEntry = true;
    };
    const deactivate = (menu: HTMLDetailsElement) => {
      if (modal !== menu) return;
      modal = null;
      for (const el of inerted) el.inert = false;
      inerted = [];
      if (ownEntry && (history.state as Record<string, unknown> | null)?.[SHEET_STATE]) {
        // Closed some other way than Back: take our entry off again.
        ownEntry = false;
        expectPop = true;
        history.back();
      }
      ownEntry = false;
    };
    const followPending = () => {
      clearTimeout(pendingTimer);
      const link = pendingClick;
      pendingClick = null;
      if (modal) modal.open = false;
      if (!link) return;
      bypass = true;
      try {
        link.click();
      } finally {
        bypass = false;
      }
    };
    on<PopStateEvent>(window, 'popstate', () => {
      if (expectPop) {
        expectPop = false;
        return;
      }
      if (modal && !(history.state as Record<string, unknown> | null)?.[SHEET_STATE]) {
        ownEntry = false;
        if (pendingClick) followPending();
        else {
          modal.open = false;
        }
      }
    });
    // A link followed from the open sheet: take the sheet's entry off first,
    // then follow it, so Back from the next page returns here, not to a
    // closed sheet.
    on<MouseEvent>(
      document,
      'click',
      (event) => {
        if (bypass || !modal || !ownEntry) return;
        const link = (event.target as Element | null)?.closest?.('a[href]');
        if (!(link instanceof HTMLAnchorElement) || !modal.contains(link)) return;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return;
        if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        pendingClick = link;
        ownEntry = false;
        history.back();
        pendingTimer = setTimeout(followPending, 600);
      },
      true,
    );
    // Focus wraps inside the open sheet: its button and its links.
    on<KeyboardEvent>(document, 'keydown', (event) => {
      if (event.key !== 'Tab' || !modal) return;
      const summary = summaryOf(modal);
      // The pinned control (skif's emergency link) stays in the cycle: it is
      // never inert, so a keyboard must reach it too.
      const pinned = Array.from(
        modal
          .closest('.sk-masthead-row')
          ?.querySelectorAll<HTMLElement>(`.sk-pinned :is(${FOCUSABLE})`) ?? [],
      );
      const items = [
        ...pinned,
        ...(summary ? [summary] : []),
        ...Array.from(
          modal.querySelectorAll<HTMLElement>(`:scope > :not(summary) :is(${FOCUSABLE})`),
        ),
      ].filter((el) => shown(el) && !el.closest('[inert]'));
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      const inside = active instanceof HTMLElement && items.includes(active);
      if (!inside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      }
    });

    // ── Dismissal (0.10, B) ─────────────────────────────────────────────────
    on<KeyboardEvent>(document, 'keydown', (event) => {
      if (event.key !== 'Escape') return;
      for (const menu of menus)
        if (menu.open) {
          menu.open = false;
          summaryOf(menu)?.focus();
        }
    });
    on<PointerEvent>(document, 'pointerdown', (event) => {
      for (const menu of menus) if (!menu.contains(event.target as Node)) menu.open = false;
    });
    const hoverNav = menus[0]?.closest('.sk-masthead-row')?.querySelector('[data-sk-hover-open]');
    const hoverOpened = new WeakSet<HTMLDetailsElement>();
    let lastHoverClose = -Infinity;
    for (const menu of menus) {
      on<MouseEvent>(menu, 'click', (event) => {
        const target = event.target as Element;
        if (target.closest('a')) for (const other of menus) other.open = false;
        if (target.closest('[data-sitekit-close]')) {
          menu.open = false;
          summaryOf(menu)?.focus();
        }
      });
      on<FocusEvent>(menu, 'focusout', (event) => {
        const to = event.relatedTarget;
        if (!menu.open || !(to instanceof Node) || menu.contains(to)) return;
        if (menu === modal && to instanceof Element && to.closest('.sk-pinned')) return;
        // A host's own layer opened from inside the menu (an account dropdown
        // or dialog rendered in a portal) is still part of using the menu.
        if (
          to instanceof Element &&
          to.closest(
            '[role="menu"], [role="dialog"], [role="listbox"], [data-radix-popper-content-wrapper], [data-sk-menu-layer]',
          )
        )
          return;
        menu.open = false;
      });
      on(menu, 'toggle', () => {
        summaryOf(menu)?.setAttribute('aria-expanded', String(menu.open));
        if (menu.open) {
          // One open at a time: a section panel opened closes the others.
          for (const other of menus) if (other !== menu) other.open = false;
          if (isSheet(menu)) activate(menu);
        } else {
          if (hoverOpened.has(menu)) {
            hoverOpened.delete(menu);
            lastHoverClose = performance.now();
          }
          deactivate(menu);
        }
      });
      summaryOf(menu)?.setAttribute('aria-expanded', 'false');
      const summary = summaryOf(menu);
      if (summary) {
        on(summary, 'pointerdown', measureGap, true);
        on(summary, 'keydown', measureGap, true);
      }
    }

    // ── Section buttons: arrow keys (L) and hover (R) ───────────────────────
    for (const nav of new Set(
      menus.map((menu) => menu.parentElement).filter((el) => el?.classList.contains('sk-panels')),
    )) {
      if (!nav) continue;
      on<KeyboardEvent>(nav, 'keydown', (event) => {
        const buttons = Array.from(
          nav.querySelectorAll<HTMLElement>(':scope > details > summary'),
        ).filter(shown);
        const at = buttons.indexOf(document.activeElement as HTMLElement);
        if (at < 0 || buttons.length === 0) return;
        const rtl = getComputedStyle(nav).direction === 'rtl';
        let next: number;
        if (event.key === 'ArrowRight') next = rtl ? at - 1 : at + 1;
        else if (event.key === 'ArrowLeft') next = rtl ? at + 1 : at - 1;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = buttons.length - 1;
        else return;
        event.preventDefault();
        buttons[(next + buttons.length) % buttons.length]!.focus();
      });
    }
    if (hoverNav) {
      const panels = menus.filter((menu) => menu.parentElement === hoverNav);
      let openTimer: ReturnType<typeof setTimeout> | undefined;
      let closeTimer: ReturnType<typeof setTimeout> | undefined;
      for (const panel of panels) {
        on<PointerEvent>(panel, 'pointerenter', (event) => {
          if (event.pointerType !== 'mouse') return;
          clearTimeout(closeTimer);
          clearTimeout(openTimer);
          if (panel.open) return;
          const show = () => {
            hoverOpened.add(panel);
            panel.open = true;
          };
          // Moving from one open section to the next switches at once.
          const switching =
            panels.some((other) => other.open) || performance.now() - lastHoverClose < 300;
          if (switching) show();
          else openTimer = setTimeout(show, 200);
        });
        on<PointerEvent>(panel, 'pointerleave', (event) => {
          if (event.pointerType !== 'mouse') return;
          clearTimeout(openTimer);
          if (!panel.open || !hoverOpened.has(panel)) return;
          clearTimeout(closeTimer);
          closeTimer = setTimeout(() => {
            panel.open = false;
          }, 150);
        });
        // A click on a section the mouse already opened keeps it open (and
        // makes it stay when the mouse leaves) instead of closing it.
        const summary = summaryOf(panel);
        if (summary)
          on<MouseEvent>(summary, 'click', (event) => {
            if (panel.open && hoverOpened.has(panel)) {
              event.preventDefault();
              hoverOpened.delete(panel);
            }
          });
      }
      cleanups.push(() => {
        clearTimeout(openTimer);
        clearTimeout(closeTimer);
      });
    }

    // ── A row that does not fit collapses to the menu (M) ───────────────────
    const row = header?.querySelector<HTMLElement>('.sk-masthead-row');
    const bar = row?.querySelector<HTMLElement>(':scope > :is(.sk-desktop-nav--links, .sk-panels)');
    const canCollapse = Boolean(bar && menus.some(isSheet));
    let collapsedRow = 0;
    let collapsedNeed = 0;
    const fit = () => {
      if (!header || !row || !bar || !canCollapse) return;
      if (header.hasAttribute('data-sk-collapsed')) {
        if (row.clientWidth < collapsedRow + collapsedNeed) return;
        header.removeAttribute('data-sk-collapsed');
      }
      if (getComputedStyle(bar).display === 'none') return;
      const over = bar.scrollWidth - bar.clientWidth;
      if (over > 1) {
        collapsedRow = row.clientWidth;
        collapsedNeed = over;
        header.setAttribute('data-sk-collapsed', '');
      }
    };

    // ── Actions that do not fit move into the menu (Y) ──────────────────────
    // Measured, in every menu style: the brand's name gives up its room first
    // (styles.css); when the row still overflows, the actions leave the bar
    // for the menu, which repeats them, and come back once there is room.
    const actions = row?.querySelector<HTMLElement>(':scope > .sk-account-actions');
    let actionsRow = 0;
    let actionsNeed = 0;
    const overflow = () => {
      if (!row) return 0;
      const frame = row.getBoundingClientRect();
      const style = getComputedStyle(row);
      const rtl = style.direction === 'rtl';
      let over = 0;
      for (const child of Array.from(row.children)) {
        if (!shown(child)) continue;
        const r = child.getBoundingClientRect();
        over = Math.max(
          over,
          rtl
            ? frame.left + parseFloat(style.paddingLeft) - r.left
            : r.right - (frame.right - parseFloat(style.paddingRight)),
        );
      }
      return over;
    };
    const fitActions = () => {
      if (!header || !row || !actions) return;
      const holder = menus.some(
        (menu) => !menu.classList.contains('sk-locale-switch') && shown(menu),
      );
      if (header.hasAttribute('data-sk-actions-collapsed')) {
        if (holder && row.clientWidth < actionsRow + actionsNeed) return;
        header.removeAttribute('data-sk-actions-collapsed');
      }
      if (!holder) return;
      const over = overflow();
      if (over > 0.5) {
        actionsRow = row.clientWidth;
        actionsNeed = over;
        header.setAttribute('data-sk-actions-collapsed', '');
      }
    };

    const onResize = () => {
      fit();
      fitActions();
      measureMasthead();
      measureGap();
      // A sheet left open by a resize to a wide screen is closed, not left
      // hidden with the page inert behind it.
      if (modal && getComputedStyle(modal).display === 'none') modal.open = false;
    };
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measureMasthead();
      });
    };
    on(window, 'resize', onResize);
    on(window, 'scroll', onScroll, { passive: true });
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize);
      if (row) observer.observe(row);
      if (bar) observer.observe(bar);
      if (header) observer.observe(header);
      observer.observe(document.body);
    }
    void document.fonts?.ready.then(() => fit());
    onResize();

    return () => {
      for (const cleanup of cleanups) cleanup();
      observer?.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(pendingTimer);
      for (const el of inerted) el.inert = false;
      for (const menu of menus) claimed.delete(menu);
    };
  }, [currentPath, backCloses]);
  return null;
}
