/**
 * An animation frame that also comes in a hidden tab.
 *
 * Browsers stop `requestAnimationFrame` while a tab is in the background, which
 * is where music mostly plays: a fade in that waits for a frame leaves the next
 * piece silent until somebody looks at the page. Whichever comes first, the
 * frame or a short timer, runs the callback, once.
 */
export function steadyFrame(
  clock: () => number = () => performance.now(),
  waitMs = 100,
): (cb: (now: number) => void) => void {
  const g = globalThis as unknown as {
    requestAnimationFrame?: (cb: (n: number) => void) => unknown;
  };
  return (cb) => {
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      cb(clock());
    };
    const timer = setTimeout(run, g.requestAnimationFrame ? waitMs : 16);
    g.requestAnimationFrame?.(run);
  };
}
