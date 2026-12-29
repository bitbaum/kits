'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { currentStep, voiceName, type GuideSet, type GuideStep } from './index.js';
import { setGuide, useGuide } from './state.js';
import { GUIDE_WORDS, type GuideWords } from './words.js';

/** How long to wait for a part of the page that is still loading. */
const SPOT_PATIENCE_MS = 8000;

/**
 * Brings the part a step is about into view, once it is there. It is only
 * looked at, never changed: marking an element while React is still taking
 * over the page makes React complain and loses the mark. The ring is a rule in
 * a `<style>` element instead.
 */
function useSpot(name: string | null) {
  useEffect(() => {
    if (!name) return;
    let found: Element | null = null;
    const find = () => {
      if (found?.isConnected) return;
      // The same thing can exist twice, for phone and desktop: take the visible one.
      found =
        [...document.querySelectorAll(`[data-guide="${name}"]`)].find(
          (element) => element.getClientRects().length > 0,
        ) ?? null;
      found?.scrollIntoView({ block: 'start' });
    };
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = window.setTimeout(() => observer.disconnect(), SPOT_PATIENCE_MS);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [name]);
}

/**
 * Plays a step's voice. A browser may refuse sound on a fresh page until
 * somebody taps; then the text is still there and the button plays it.
 */
function useVoice(src: string | null) {
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (!src) return;
    const voice = new Audio(src);
    audio.current = voice;
    voice.play().catch(() => undefined);
    return () => {
      voice.pause();
      audio.current = null;
    };
  }, [src]);
  return () => {
    if (!audio.current) return;
    audio.current.currentTime = 0;
    audio.current.play().catch(() => undefined);
  };
}

const ICONS = {
  sound: 'M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
  mute: 'M11 5 6 9H3v6h3l5 4zM16 9.5l5 5M21 9.5l-5 5',
  close: 'M6 6l12 12M18 6 6 18',
} as const;

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="sk-guide-glyph">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** The product's own button classes; the defaults are in `guide.css`. */
export interface GuideClasses {
  card?: string;
  primary?: string;
  secondary?: string;
  quiet?: string;
}

export interface GuideCardProps {
  guides: GuideSet;
  /** The guide to offer here; an opened one keeps running on every page. */
  offer: string;
  /** What a guide is called: «Job coach». */
  label: (id: string) => string;
  /** Whether this page, seen as this side, is the step's page. */
  isHere: (step: GuideStep) => boolean;
  /** Take the reader to a step that is not on this page. */
  go: (step: GuideStep) => void;
  /** Folder of the recordings, `/demo-voice`. Without it there is no sound. */
  voice?: string;
  words?: GuideWords;
  /** After the last step: a question, the next thing to do. */
  end?: (id: string, close: () => void) => ReactNode;
  classes?: GuideClasses;
  lang?: string;
}

/**
 * The card beside the real product, never over it. Everything stays usable,
 * and whoever wanders off finds one button back.
 */
export function GuideCard({
  guides,
  offer,
  label: labelOf,
  isHere,
  go: goTo,
  voice,
  words: w = GUIDE_WORDS.en,
  end,
  classes = {},
  lang,
}: GuideCardProps) {
  const state = useGuide();
  // The step being opened; its page may take a moment, or be a full load.
  const [opening, setOpening] = useState<GuideStep | null>(null);
  // The step whose points are unfolded on a phone; the next one starts folded.
  const [unfolded, setUnfolded] = useState<GuideStep | null>(null);

  const offered = state && !state.run && !state.quiet && !state.seen.includes(offer);
  const run = state?.run ?? (offered ? { id: offer, step: -1 } : null);
  const guide = run ? guides[run.id] : undefined;
  const index = run && guide ? currentStep(guide, run.step, isHere) : -1;
  const step = guide?.steps[index];
  const here = step !== undefined && isHere(step);

  useSpot(here && step ? step.spot : null);
  const replay = useVoice(
    here && run && voice && state?.sound ? `${voice}/${voiceName(run.id, index)}.m4a` : null,
  );

  if (!state || !run || !guide) return null;
  const label = labelOf(run.id);
  const count = guide.steps.length;
  // Arrived: from here on, leaving the page is the reader's own choice.
  if (opening !== null && here) setOpening(null);
  const waiting = opening !== null && opening === step && !here;
  // Wandered off: a phone then keeps only the way back.
  const away = step !== undefined && !here && !waiting;
  const more = step !== undefined && unfolded === step;
  const extras = Boolean(step?.points?.length || step?.try);

  const show = (next: number, sound = state.sound) => {
    const target = guide.steps[next];
    setGuide({
      run: { id: run.id, step: next },
      sound,
      ...(target ? {} : { seen: [...state.seen, run.id] }),
    });
    if (!target || isHere(target)) return;
    setOpening(target);
    goTo(target);
  };
  const close = () => setGuide({ run: null, quiet: true });

  const primary = classes.primary ?? 'sk-guide-btn sk-guide-btn--primary';
  const secondary = classes.secondary ?? 'sk-guide-btn sk-guide-btn--secondary';
  const quiet = classes.quiet ?? 'sk-guide-btn';

  return (
    <aside
      data-testid="guide"
      aria-label={w.title(label)}
      lang={lang}
      className={`sk-guide ${away ? 'sk-guide--away' : ''} ${classes.card ?? ''}`}
    >
      {here && step && (
        <style>{`[data-guide="${step.spot}"] { outline: var(--sk-guide-ring, 3px solid currentColor); outline-offset: 6px; border-radius: var(--sk-guide-ring-radius, 0.75rem); }`}</style>
      )}
      <div className="sk-guide-head">
        <div className="sk-guide-heading">
          <p className="sk-guide-progress">
            {step ? w.progress(label, index + 1, count) : w.title(label)}
          </p>
          {step && (
            <p aria-live="polite" className="sk-guide-title">
              {step.task}
            </p>
          )}
        </div>
        {step && voice && (
          <button
            type="button"
            onClick={() => setGuide({ sound: !state.sound })}
            aria-pressed={state.sound}
            aria-label={state.sound ? w.soundOff : w.soundOn}
            className="sk-guide-icon"
          >
            <Icon name={state.sound ? 'sound' : 'mute'} />
          </button>
        )}
        <button type="button" onClick={close} aria-label={w.close} className="sk-guide-icon">
          <Icon name="close" />
        </button>
      </div>

      {step ? (
        <>
          <p aria-live="polite" className="sk-guide-text">
            {step.text}
          </p>
          {extras && (
            // Always there where there is room; on a phone the page matters more.
            <div className={`sk-guide-extras ${more ? 'sk-guide-extras--open' : ''}`}>
              {step.points && step.points.length > 0 && (
                <div className="sk-guide-look">
                  <p>{w.look}</p>
                  <ul>
                    {step.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                </div>
              )}
              {step.try && (
                <p className="sk-guide-try">
                  <strong>{w.try}</strong> {step.try}
                </p>
              )}
            </div>
          )}
          <div className="sk-guide-actions">
            {index > 0 && (
              <button
                type="button"
                onClick={() => show(index - 1)}
                aria-label={w.back}
                className={quiet}
              >
                <span aria-hidden="true">←</span>
              </button>
            )}
            {extras && !away && (
              <span className="sk-guide-narrow">
                <button
                  type="button"
                  aria-expanded={more}
                  onClick={() => setUnfolded(more ? null : step)}
                  className={quiet}
                >
                  {more ? w.less : w.more}
                </button>
              </span>
            )}
            {here && voice && state.sound && (
              <span className="sk-guide-roomy">
                <button type="button" onClick={replay} className={quiet}>
                  {w.again}
                </button>
              </span>
            )}
            {here || waiting ? (
              <button
                type="button"
                disabled={waiting}
                onClick={() => show(index + 1)}
                className={`${primary} sk-guide-next`}
              >
                {index + 1 < count ? w.next : w.finish}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => show(index)}
                className={`${primary} sk-guide-next`}
              >
                {w.resume}
              </button>
            )}
          </div>
        </>
      ) : index < 0 ? (
        <>
          <p className="sk-guide-title sk-guide-title--big">{guide.problem}</p>
          <p className="sk-guide-note sk-guide-roomy">{w.length(count)}</p>
          <div className="sk-guide-choice">
            {voice && (
              <button type="button" onClick={() => show(0, true)} className={primary}>
                {w.withSound}
              </button>
            )}
            <button
              type="button"
              onClick={() => show(0, false)}
              className={voice ? secondary : primary}
            >
              {voice ? w.withoutSound : w.next}
            </button>
          </div>
          {/* On a phone the cross in the corner says the same. */}
          <div className="sk-guide-roomy">
            <button type="button" onClick={close} className={`${quiet} sk-guide-wide`}>
              {w.alone}
            </button>
          </div>
        </>
      ) : end ? (
        end(run.id, close)
      ) : (
        <button type="button" onClick={close} className={`${primary} sk-guide-wide`}>
          {w.finish}
        </button>
      )}
    </aside>
  );
}
