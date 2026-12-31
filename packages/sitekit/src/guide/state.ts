'use client';
import { useSyncExternalStore } from 'react';
import type { GuideRun } from './index.js';

/**
 * Where a visitor is in a walkthrough. Kept in the tab, because changing sides
 * may load a new page as somebody else; gone when the tab closes.
 */
export interface GuideState {
  run: GuideRun | null;
  sound: boolean;
  /** Playing, standing still, or out of the way while somebody uses the page. */
  mode: 'play' | 'hold' | 'look';
  /** Guides already finished, so none is offered twice. */
  seen: string[];
  /** Closed once: never offered again by itself. */
  quiet: boolean;
}

const KEY = 'sitekit-guide';
const START: GuideState = { run: null, sound: false, mode: 'play', seen: [], quiet: false };
const listeners = new Set<() => void>();
let raw: string | null = null;
let parsed: GuideState = START;

function read(): GuideState {
  let stored: string | null;
  try {
    stored = window.sessionStorage.getItem(KEY);
  } catch {
    return parsed; // No storage: the walkthrough lasts until the next page load.
  }
  if (stored !== raw) {
    raw = stored;
    try {
      parsed = stored ? { ...START, ...(JSON.parse(stored) as Partial<GuideState>) } : START;
    } catch {
      parsed = START;
    }
  }
  return parsed;
}

export function setGuide(change: Partial<GuideState>): void {
  parsed = { ...read(), ...change };
  try {
    raw = JSON.stringify(parsed);
    window.sessionStorage.setItem(KEY, raw);
  } catch {
    raw = null;
  }
  for (const listener of listeners) listener();
}

/** Open a guide at its beginning, for a «Show me around» button. */
export function openGuide(id: string): void {
  setGuide({ run: { id, step: -1 }, mode: 'play', quiet: false });
}

const KNOWN = 'sitekit-guide-known';

/** Guides closed or finished on this device, on another day too (`remember`). */
export function knownGuides(): readonly string[] {
  try {
    return (window.localStorage.getItem(KNOWN) ?? '').split(' ').filter(Boolean);
  } catch {
    return [];
  }
}

export function rememberGuide(id: string): void {
  const known = knownGuides();
  if (known.includes(id)) return;
  try {
    window.localStorage.setItem(KNOWN, [...known, id].join(' '));
  } catch {
    // No storage: it is offered again another day.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Null while the server renders: a walkthrough never flashes up before we know. */
export function useGuide(): GuideState | null {
  return useSyncExternalStore<GuideState | null>(subscribe, read, () => null);
}
