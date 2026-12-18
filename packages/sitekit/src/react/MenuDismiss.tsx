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
    // 'switch' (0.13.1): a mouse never opens a panel from cold; while one is
    // open (by a click), resting on another section switches to it.
    if (hoverNav?.getAttribute('data-sk-hover-open') === 'switch') {
      const panels = menus.filter((menu) => menu.parentElement === hoverNav);
      for (const panel of panels)
        on<PointerEvent>(panel, 'pointerenter', (event) => {
          if (event.pointerType !== 'mouse' || panel.open) return;
          if (panels.some((other) => other.open)) panel.open = true;
        });
    } else if (hoverNav) {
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

    // ── A row that is short of room folds, in order (M, Y, 0.13) ────────────
    // Each pass starts from the whole row and folds one thing at a time while
    // anything still runs past the row's end: (a) the language row becomes the
    // compact switch, (b) the desktop links or panel buttons collapse to the
    // menu ('links', 'panels'), (c) the menu button drops its word to the icon
    // alone (0.13.1, menuLabelStyle 'auto'), (d) the actions move into the
    // menu, which repeats them, (e) only then does the brand's name shrink
    // (never with brandShrink false). A product's name never clips while
    // anything else can still fold. All in one task, so nothing paints in
    // between.
    const row = header?.querySelector<HTMLElement>('.sk-masthead-row');
    const bar = row?.querySelector<HTMLElement>(':scope > :is(.sk-desktop-nav--links, .sk-panels)');
    const canCollapse = Boolean(bar && menus.some(isSheet));
    // Re-read on every fold (0.13.3): a host may add or swap its actions late.
    let actions = row?.querySelector<HTMLElement>(':scope > .sk-account-actions');
    let localeRow = row?.querySelector<HTMLElement>(':scope > .sk-locale-row');
    let localeSwitch = row?.querySelector<HTMLElement>(':scope > .sk-locale-switch');
    const FOLDS = [
      'data-sk-locales-compact',
      'data-sk-locales-iconic',
      'data-sk-collapsed',
      'data-sk-menu-iconic',
      'data-sk-actions-collapsed',
      'data-sk-brand-shrink',
    ] as const;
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
      // Links or panel buttons squeezed inside their own box count too.
      if (bar && shown(bar)) over = Math.max(over, bar.scrollWidth - bar.clientWidth - 1);
      return over;
    };
    // The panel scrim takes clicks only where the host gave it a colour.
    if (header && getComputedStyle(header).getPropertyValue('--sk-panel-backdrop').trim())
      header.setAttribute('data-sk-backdrop', '');
    // Whether the row is showing its phone menu: languages kept for the wide
    // bar (barLocales 'wide') step out of it then.
    const narrow = () => {
      if (!header) return;
      const sheet = menus.find(isSheet);
      // The menu beside a bar that is still up (a fold by priority) is not it.
      if (sheet && shown(sheet) && !(bar && shown(bar))) header.setAttribute('data-sk-narrow', '');
      else header.removeAttribute('data-sk-narrow');
    };
    const fold = () => {
      if (!header || !row) return;
      actions = row.querySelector<HTMLElement>(':scope > .sk-account-actions');
      localeRow = row.querySelector<HTMLElement>(':scope > .sk-locale-row');
      localeSwitch = row.querySelector<HTMLElement>(':scope > .sk-locale-switch');
      header.setAttribute('data-sk-fold', '');
      for (const name of FOLDS) header.removeAttribute(name);
      header.removeAttribute('data-sk-partial');
      // The bar's entries and (0.13.3) the actions, the pinned control and the
      // search wrapped in SiteAction, all in one ranking.
      const foldable = [
        ...(bar
          ? Array.from(bar.querySelectorAll<HTMLElement>(':scope > [data-sk-fold-priority]'))
          : []),
        ...Array.from(
          row.querySelectorAll<HTMLElement>(
            ':scope > :is(.sk-account-actions, .sk-pinned, .sk-search) [data-sk-fold-priority]',
          ),
        ),
      ];
      for (const el of foldable) el.removeAttribute('data-sk-folded');
      narrow();
      // The switch can drop its code when it shows a globe; with a priority it
      // is ranked with the bar's entries while the bar is up.
      const switchIconic = () =>
        Boolean(
          localeSwitch && shown(localeSwitch) && localeSwitch.querySelector('.sk-locale-icon'),
        );
      const rankedLocales = () =>
        Boolean(
          canCollapse && bar && shown(bar) && localeSwitch?.hasAttribute('data-sk-iconic-priority'),
        );
      // A menu that can hold the actions must be on screen to take them.
      const holder = () =>
        menus.some((menu) => !menu.classList.contains('sk-locale-switch') && shown(menu));
      // A menu button with a word showing can drop it ('auto' only).
      const iconic = () =>
        !header.hasAttribute('data-sk-menu-label') &&
        menus.some((menu) => {
          const word = summaryOf(menu)?.querySelector('.sk-menu-word');
          return Boolean(word && shown(menu) && shown(word));
        });
      for (const name of FOLDS) {
        if (overflow() <= 0.5) return;
        // Before the whole bar collapses (0.13.2): its entries with a
        // foldPriority leave it one at a time, lowest first; the menu button
        // shows beside what is left.
        if (name === 'data-sk-collapsed' && canCollapse && bar && shown(bar)) {
          const order: Array<{ rank: number; at: number; step: () => boolean }> = foldable.map(
            (el, at) => ({
              at,
              rank: Number(el.getAttribute('data-sk-fold-priority')),
              step: () => {
                if (!shown(el)) return false;
                el.setAttribute('data-sk-folded', '');
                header.setAttribute('data-sk-partial', '');
                narrow();
                return true;
              },
            }),
          );
          // The switch's code (0.13.3, `localesFoldPriority`) takes its place among them.
          if (rankedLocales())
            order.push({
              at: -1,
              rank: Number(localeSwitch?.getAttribute('data-sk-iconic-priority')),
              step: () => {
                if (!switchIconic()) return false;
                header.setAttribute('data-sk-locales-iconic', '');
                return true;
              },
            });
          order.sort((a, b) => a.rank - b.rank || b.at - a.at);
          for (const { step } of order) {
            if (overflow() <= 0.5) return;
            step();
          }
          if (overflow() <= 0.5) return;
          // The bar collapses after all: what folded comes back (a control in
          // the actions has no other place), and the folds go on from there.
          for (const el of foldable) el.removeAttribute('data-sk-folded');
          header.removeAttribute('data-sk-partial');
        }
        if (name === 'data-sk-locales-compact' && !localeRow) continue;
        // 0.13.3: the language switch keeps its globe and drops its code.
        if (name === 'data-sk-locales-iconic' && (!switchIconic() || rankedLocales())) continue;
        if (name === 'data-sk-collapsed' && !(canCollapse && bar && shown(bar))) continue;
        if (name === 'data-sk-menu-iconic' && !iconic()) continue;
        if (name === 'data-sk-actions-collapsed' && !(actions && holder())) continue;
        if (name === 'data-sk-brand-shrink' && header.hasAttribute('data-sk-brand-fixed')) continue;
        header.setAttribute(name, '');
        if (name === 'data-sk-collapsed') narrow();
      }
    };

    const onResize = () => {
      fold();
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
    // 0.13.3: the row's own box rarely changes when something in it does (an
    // account control resolving late, a badge, a font), so every direct child
    // of the row and of the actions is watched too, and children coming and
    // going are, through a MutationObserver. All of it in one frame.
    let refold = 0;
    const schedule = () => {
      if (refold) return;
      refold = requestAnimationFrame(() => {
        refold = 0;
        onResize();
      });
    };
    let observer: ResizeObserver | undefined;
    let mutations: MutationObserver | undefined;
    const watch = () => {
      if (row && mutations)
        for (const holder of Array.from(
          row.querySelectorAll(':scope > :is(.sk-account-actions, .sk-pinned, .sk-search)'),
        ))
          mutations.observe(holder, { childList: true });
      if (!observer) return;
      observer.disconnect();
      if (row) observer.observe(row);
      if (bar) observer.observe(bar);
      if (header) observer.observe(header);
      observer.observe(document.body);
      if (!row) return;
      for (const child of Array.from(row.children)) observer.observe(child);
      for (const child of Array.from(
        row.querySelectorAll(':scope > :is(.sk-account-actions, .sk-pinned, .sk-search) > *'),
      ))
        observer.observe(child);
    };
    if (typeof ResizeObserver !== 'undefined') observer = new ResizeObserver(schedule);
    if (typeof MutationObserver !== 'undefined')
      mutations = new MutationObserver(() => {
        watch();
        schedule();
      });
    if (row && mutations) mutations.observe(row, { childList: true });
    watch();
    void document.fonts?.ready.then(() => fold());
    onResize();

    return () => {
      for (const cleanup of cleanups) cleanup();
      observer?.disconnect();
      mutations?.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(refold);
      clearTimeout(pendingTimer);
      for (const el of inerted) el.inert = false;
      for (const menu of menus) claimed.delete(menu);
    };
  }, [currentPath, backCloses]);
  return null;
}
