'use client';
import { useEffect, type RefObject } from 'react';

/** How long a close-up may take to appear before the whole part is shown. */
const CLOSE_UP_PATIENCE = 0.7;
/** A part taller than the screen is walked down slowly, in pixels a second. */
const PAN_SPEED = 26;
const MARGIN = 8;

/** The part with this name. It can exist twice, for phone and desktop: the visible one. */
export function findSpot(name: string): Element | null {
  return (
    [...document.querySelectorAll(`[data-guide~="${name}"]`)].find(
      (element) => element.getClientRects().length > 0,
    ) ?? null
  );
}

const inWindow = (element: Element) => {
  const { top, bottom } = element.getBoundingClientRect();
  return top >= 0 && bottom <= window.innerHeight;
};

/** Whether the page can bring it into view, and the box it scrolls in, if any. */
function surroundings(element: Element) {
  let box: Element | null = null;
  for (let up: Element | null = element; up && up !== document.body; up = up.parentElement) {
    const style = getComputedStyle(up);
    // A side column that stays while the page scrolls is as good as fixed.
    const stays = style.position === 'sticky' && inWindow(element);
    if (style.position === 'fixed' || stays) return { fixed: true, box };
    if (!box && up !== element && /auto|scroll/.test(style.overflowY))
      box = up.scrollHeight > up.clientHeight ? up : null;
  }
  return { fixed: false, box };
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Shot {
  spot: string;
  /** Shown while the close-up is not there: somebody may have used the page. */
  whole: string;
  /** Walks down a part taller than the screen. Paused, it stands still. */
  walking: boolean;
}

/**
 * The camera: brings the part a line is about into the free room above the
 * words and lets the light glide there. It only looks and scrolls. The page's
 * own elements are never changed, which React would complain about while it is
 * still taking over the page.
 */
export function useCamera(
  shot: Shot | null,
  light: RefObject<HTMLElement | null>,
  /** An empty box from the lowest fixed header to the bottom of the window. */
  room: RefObject<HTMLElement | null>,
  words: RefObject<HTMLElement | null>,
) {
  const { spot, whole, walking } = shot ?? { spot: '', whole: '', walking: false };
  useEffect(() => {
    if (!spot) return;
    const still = calm();
    let element: Element | null = null;
    let fixed = false;
    let arrived = false;
    let pan = 0;
    let first = true;
    let waited = 0;
    let last = performance.now();
    let frame = 0;

    const follow = (now: number) => {
      frame = requestAnimationFrame(follow);
      const passed = Math.min((now - last) / 1000, 0.1);
      last = now;
      waited += passed;
      const lamp = light.current;
      if (!lamp || !room.current || !words.current) return;
      if (!element?.isConnected || element.getClientRects().length === 0) {
        element = findSpot(spot) ?? (waited > CLOSE_UP_PATIENCE ? findSpot(whole) : null);
        if (element) {
          const around = surroundings(element);
          fixed = around.fixed;
          if (around.box)
            element.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
        }
      }
      if (!element) {
        lamp.style.opacity = '0';
        return;
      }
      const top = room.current.getBoundingClientRect().top;
      const glass = words.current.getBoundingClientRect();
      const height = Math.max(glass.top - top - MARGIN * 2, 80);
      const part = element.getBoundingClientRect();
      const tall = part.height > height;

      if (!fixed) {
        if (tall && arrived && walking && !still)
          pan = Math.min(pan + PAN_SPEED * passed, part.height - height, height * 0.6);
        const inside = part.top >= top && part.bottom <= top + height;
        // Something that can be seen whole stays where it is. If the page shifts
        // while it loads, the camera goes after it.
        if (!tall) arrived = inside && (arrived || first);
        // Going on, or stopping, in the middle of a tall part stays where it is.
        if (first && tall && part.top <= top && part.bottom >= top + height) {
          arrived = true;
          pan = top - part.top;
        }
        first = false;
        const want = tall ? part.top - top - pan : part.top - top - (height - part.height) * 0.4;
        if (!arrived || tall) {
          const eased = want * (1 - Math.exp(-passed / 0.2));
          const by =
            still || Math.abs(want) < 1 ? want : Math.sign(want) * Math.max(1, Math.abs(eased));
          const before = window.scrollY;
          if (Math.abs(want) >= 1) window.scrollBy({ top: by, behavior: 'instant' });
          // There, or at the end of the page.
          if (Math.abs(want) < 1.5 || window.scrollY === before) arrived = true;
        }
      }

      const goal = element.getBoundingClientRect();
      // At the top of a page nothing lies under its header.
      const from = Math.max(goal.top - MARGIN, window.scrollY < 1 ? 0 : top - MARGIN);
      const to = Math.min(goal.bottom + MARGIN, top + height + MARGIN);
      const left = Math.max(goal.left - MARGIN, 4);
      const right = Math.min(goal.right + MARGIN, document.documentElement.clientWidth - 4);
      const seen = fixed || to - from > 24;
      // A part that fills the screen ends above the words, one beside them does not.
      const behind = left < glass.right && right > glass.left && goal.top < glass.top - 80;
      const end = goal.bottom + MARGIN / 2;
      const foot = behind ? Math.min(end, glass.top - MARGIN) : end;
      const target = fixed
        ? [left, goal.top - MARGIN / 2, right - left, foot - goal.top + MARGIN / 2]
        : [left, from, right - left, Math.max(to - from, 0)];
      const shown = lamp.style.opacity === '1';
      const now4 = shown && !still ? (lamp.dataset.at ?? '').split(' ').map(Number) : target;
      const share = 1 - Math.exp(-passed / 0.13);
      const next = target.map((goalAt, index) => {
        const at = now4[index] ?? goalAt;
        return Math.abs(goalAt - at) < 0.5 ? goalAt : at + (goalAt - at) * share;
      });
      lamp.style.opacity = seen ? '1' : '0';
      if (!seen) return;
      const at = next.map((n) => n.toFixed(1)).join(' ');
      if (at === lamp.dataset.at) return;
      lamp.dataset.at = at;
      lamp.style.transform = `translate(${next[0]}px, ${next[1]}px)`;
      lamp.style.width = `${next[2]}px`;
      lamp.style.height = `${next[3]}px`;
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [spot, whole, walking, light, room, words]);
}
