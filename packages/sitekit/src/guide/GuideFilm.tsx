'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { currentStep, voiceName, type GuideSet, type GuideStep } from './index.js';
import { beatsOf, type Beat } from './film.js';
import { useCamera } from './camera.js';
import { useProjector } from './projector.js';
import { knownGuides, rememberGuide, setGuide, useGuide } from './state.js';
import { GUIDE_WORDS, type GuideWords } from './words.js';

const ICONS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  play: 'M8 5.5v13l10.5-6.5z',
  pause: 'M8.5 6v12M15.5 6v12',
  sound: 'M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
  mute: 'M11 5 6 9H3v6h3l5 4zM16 9.5l5 5M21 9.5l-5 5',
  close: 'M6 6l12 12M18 6 6 18',
} as const;

function IconButton({
  icon,
  label,
  onPress,
  pressed,
}: {
  icon: keyof typeof ICONS;
  label: string;
  onPress: () => void;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={label}
      aria-pressed={pressed}
      className="sk-film-icon"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={ICONS[icon]} />
      </svg>
    </button>
  );
}

/** A line whose words light up while they are said; read out as one sentence. */
function Line({ beat, seconds, tryWord }: { beat: Beat; seconds: number; tryWord: string }) {
  const words = beat.say.split(' ');
  // Never slower than somebody reads, and done well before the line is over.
  const pace = Math.min(0.16, (seconds * 0.7) / words.length);
  return (
    <p aria-live="polite" className={`sk-film-line sk-film-line--${beat.kind}`}>
      {beat.kind === 'try' && <strong>{tryWord} </strong>}
      {words.map((word, index) => (
        <span key={index} style={{ animationDelay: `${(index * pace).toFixed(2)}s` }}>
          {word}{' '}
        </span>
      ))}
    </p>
  );
}

/** The product's own button classes, for the card at the end. */
export interface GuideClasses {
  card?: string;
  primary?: string;
}

export interface GuideFilmProps {
  guides: GuideSet;
  /** The guide to offer here; an opened one keeps running on every page. */
  offer: string;
  /** What a guide, or a side a step is shown as, is called: «Job coach». */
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
  /**
   * For people who come back every day: a guide they closed or finished is not
   * offered again on this device. Without it, a new tab offers it again, as a
   * demo should.
   */
  remember?: boolean;
}

const NOTHING: readonly Beat[] = [];

/**
 * The walkthrough as a film of the real product: the page moves to the part a
 * sentence is about, that part stays bright, and the words stand on dark glass
 * below, one sentence at a time. Nothing is a picture: whoever touches the page
 * has it to themselves at once, and one button brings the film back.
 */
export function GuideFilm({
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
  remember = false,
}: GuideFilmProps) {
  const state = useGuide();
  const film = useRef<HTMLElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLDivElement>(null);
  // The step being opened; its page may take a moment, or be a full load.
  const [opening, setOpening] = useState<GuideStep | null>(null);

  const offered =
    state &&
    !state.run &&
    !state.quiet &&
    !state.seen.includes(offer) &&
    !(remember && knownGuides().includes(offer));
  const run = state?.run ?? (offered ? { id: offer, step: -1 } : null);
  const guide = run ? guides[run.id] : undefined;
  const index = run && guide ? currentStep(guide, run.step, isHere) : -1;
  const step = guide?.steps[index];
  const here = step !== undefined && isHere(step);
  // Arrived: from here on, leaving the page is the reader's own choice.
  if (opening !== null && here) setOpening(null);
  const waiting = opening !== null && opening === step && !here;
  const mode = step && !here && !waiting ? 'look' : (state?.mode ?? 'play');
  const showing = here && mode !== 'look';

  const beats = useMemo(() => (step ? beatsOf(step) : NOTHING), [step]);
  const file = run && step ? voiceName(run.id, index) : '';

  const show = (next: number, sound = state?.sound ?? false) => {
    if (!state || !run || !guide) return;
    const target = guide.steps[next];
    if (!target && remember) rememberGuide(run.id);
    setGuide({
      run: { id: run.id, step: next },
      sound,
      mode: mode === 'look' ? 'play' : mode,
      ...(target ? {} : { seen: [...state.seen, run.id] }),
    });
    if (!target || isHere(target)) return;
    setOpening(target);
    goTo(target);
  };

  const scene = useProjector({
    key: `${file}`,
    beats,
    running: showing && mode === 'play',
    voice: voice && state?.sound && file ? { folder: voice, name: file } : null,
    onEnd: () => show(index + 1),
  });
  const beat = beats[scene.beat] ?? beats[0];
  useCamera(
    showing && step && beat
      ? { spot: beat.spot, whole: step.spot, walking: mode === 'play' }
      : null,
    light,
    room,
    glass,
  );

  // Whoever scrolls or presses something on the page wants the page.
  useEffect(() => {
    if (!showing) return;
    const look = (event: Event) => {
      // A wheel scrolls the page wherever the pointer rests; a finger on the words does not.
      const ours = event.target instanceof Node && film.current?.contains(event.target);
      if (ours && event.type !== 'wheel') return;
      setGuide({ mode: 'look' });
    };
    const events = ['pointerdown', 'wheel', 'touchmove'] as const;
    for (const name of events) window.addEventListener(name, look, { passive: true });
    return () => {
      for (const name of events) window.removeEventListener(name, look);
    };
  }, [showing]);

  if (!state || !run || !guide) return null;
  const count = guide.steps.length;
  const close = () => {
    if (remember) rememberGuide(run.id);
    setGuide({ run: null, quiet: true });
  };
  const tap = () => scene.unlock();
  const forward = () => {
    tap();
    if (scene.beat + 1 < beats.length) scene.jump(scene.beat + 1);
    else show(index + 1);
  };
  const back = () => {
    tap();
    if (scene.beat > 0) scene.jump(0);
    else show(Math.max(index - 1, 0));
  };
  const start = (sound: boolean) => {
    if (sound && voice) scene.unlock(`${voice}/${voiceName(run.id, 0)}.m4a`);
    setGuide({ mode: 'play' });
    show(0, sound);
  };

  // Each state has its own key: the camera writes on the light, and React would
  // otherwise reuse that element, styles and all, for the next state.
  if (step && mode === 'look')
    return (
      <aside
        key="look"
        data-testid="guide"
        aria-label={w.title(labelOf(run.id))}
        lang={lang}
        className="sk-film"
      >
        <div className="sk-film-glass sk-film-glass--small">
          <button
            type="button"
            className="sk-film-resume"
            onClick={() => {
              tap();
              setGuide({ mode: 'play' });
              if (!here) show(index);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={ICONS.play} />
            </svg>
            {w.resume}
          </button>
          <IconButton icon="close" label={w.close} onPress={close} />
        </div>
      </aside>
    );

  if (!step && index >= 0)
    return (
      <aside
        key="end"
        data-testid="guide"
        aria-label={w.title(labelOf(run.id))}
        lang={lang}
        className={`sk-guide ${classes.card ?? ''}`}
      >
        <div className="sk-guide-head">
          <p className="sk-guide-progress">{w.title(labelOf(run.id))}</p>
          <button type="button" onClick={close} aria-label={w.close} className="sk-guide-icon">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="sk-guide-glyph">
              <path d={ICONS.close} />
            </svg>
          </button>
        </div>
        {end?.(run.id, close) ?? (
          <button
            type="button"
            onClick={close}
            className={`${classes.primary ?? 'sk-guide-btn sk-guide-btn--primary'} sk-guide-wide`}
          >
            {w.finish}
          </button>
        )}
      </aside>
    );

  const speaking = state.sound && !scene.refused;
  // Where a story changes sides, the words say whose screen this is.
  const side = step?.as !== undefined && step.as !== run.id ? labelOf(step.as) : '';
  return (
    <aside
      key="film"
      ref={film}
      data-testid="guide"
      data-mode={mode}
      data-line={step ? scene.beat : undefined}
      data-opening={step ? undefined : ''}
      aria-label={w.title(labelOf(run.id))}
      lang={lang}
      className="sk-film sk-film--on"
    >
      {step && (
        <div ref={light} aria-hidden="true" className="sk-film-light" style={{ opacity: 0 }} />
      )}
      <div ref={room} aria-hidden="true" className="sk-film-room" />
      <div ref={glass} className="sk-film-glass">
        {step && beat ? (
          <>
            <div className="sk-film-progress" aria-hidden="true">
              {guide.steps.map((one, at) => (
                <span key={at} data-state={at < index ? 'seen' : at === index ? 'now' : 'next'}>
                  <i
                    style={
                      at === index
                        ? { transform: `scaleX(${(scene.beat + 1) / beats.length})` }
                        : undefined
                    }
                  />
                </span>
              ))}
            </div>
            <p className="sk-film-over">
              {w.progress(side || labelOf(run.id), index + 1, count)}
              {beat.kind !== 'task' && ` · ${step.task}`}
            </p>
            <Line
              key={`${file}-${scene.beat}`}
              beat={beat}
              seconds={scene.length}
              tryWord={w.try}
            />
            <div className="sk-film-buttons">
              <IconButton icon="back" label={w.back} onPress={back} />
              <IconButton
                icon={mode === 'play' ? 'pause' : 'play'}
                label={mode === 'play' ? w.pause : w.play}
                onPress={() => {
                  tap();
                  setGuide({ mode: mode === 'play' ? 'hold' : 'play' });
                }}
              />
              <IconButton
                icon="next"
                label={index + 1 === count && scene.beat + 1 === beats.length ? w.finish : w.next}
                onPress={forward}
              />
              {beat.kind === 'try' && (
                <button
                  type="button"
                  className="sk-film-try"
                  onClick={() => setGuide({ mode: 'look' })}
                >
                  {w.tryNow}
                </button>
              )}
              <span className="sk-film-gap" />
              {voice && (
                <IconButton
                  icon={speaking ? 'sound' : 'mute'}
                  label={speaking ? w.soundOff : w.soundOn}
                  pressed={speaking}
                  onPress={() => {
                    if (!speaking) scene.unlock(`${voice}/${file}.m4a`);
                    setGuide({ sound: !speaking });
                  }}
                />
              )}
              <IconButton icon="close" label={w.close} onPress={close} />
            </div>
          </>
        ) : (
          <>
            <p className="sk-film-over">{w.title(labelOf(run.id))}</p>
            <p className="sk-film-line">{guide.problem}</p>
            <p className="sk-film-note">{w.length(count)}</p>
            <div className="sk-film-choice">
              {voice && (
                <button type="button" onClick={() => start(true)} className="sk-film-start">
                  {w.withSound}
                </button>
              )}
              <button
                type="button"
                onClick={() => start(false)}
                className={voice ? 'sk-film-other' : 'sk-film-start'}
              >
                {voice ? w.withoutSound : w.next}
              </button>
              <span className="sk-film-gap" />
              <IconButton icon="close" label={w.alone} onPress={close} />
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
