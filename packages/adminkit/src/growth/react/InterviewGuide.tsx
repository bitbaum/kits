'use client';
import { useEffect, useRef, useState } from 'react';
import type { FormAction } from '../../react/shared.js';
import { fill, type Lang } from '../../words.js';
import {
  HELPS,
  INTERVIEW_FIELDS,
  MAX_NOTE,
  type InterviewGuide as Guide,
  type Said,
} from '../interviews.js';
import { GROWTH_WORDS, type GrowthWords } from '../words.js';

export type InterviewGuideProps = {
  guide: Guide;
  /** Keeps what they said; posts `INTERVIEW_FIELDS`. */
  save: FormAction;
  /** Whom the conversation is with. */
  id: string;
  /** Names this conversation in the browser: what was typed survives a reload until the tab closes. */
  draft?: string;
  lang?: Lang;
  words?: Partial<GrowthWords>;
};

/**
 * Followed during a conversation, on a phone or a laptop on the table: one
 * part at a time, what to ask, a place for what they say, and the button that
 * opens the demo. Every part stays one press away, because people do not
 * answer in order.
 */
export function InterviewGuide({
  guide,
  save,
  id,
  draft,
  lang = 'en',
  words,
}: InterviewGuideProps) {
  const w = { ...GROWTH_WORDS[lang], ...words };
  const [at, setAt] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const key = draft ? `adk-interview:${draft}` : null;

  useEffect(() => {
    if (!key || !form.current) return;
    for (const [name, value] of Object.entries(kept(key))) {
      const field = form.current.elements.namedItem(name);
      if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement)
        field.value ||= value;
    }
  }, [key]);

  const keep = () => {
    if (!key || !form.current) return;
    const typed = [...form.current.querySelectorAll<HTMLTextAreaElement>('textarea')]
      .filter((field) => field.value)
      .map((field) => [field.name, field.value]);
    try {
      sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(typed)));
    } catch {
      // A browser that keeps nothing: the text is still in the form.
    }
  };

  const last = at === guide.parts.length - 1;
  return (
    <section className="adk-screen adk-call adk-interview" lang={lang} data-adk="interview-guide">
      <p>
        <strong>{w.goal}:</strong> {guide.goal}
      </p>
      {guide.before && guide.before.length > 0 && (
        <Lines title={w.beforeTalk} lines={guide.before} />
      )}
      <form ref={form} action={save} onInput={keep} className="adk-block">
        <input type="hidden" name={INTERVIEW_FIELDS.id} value={id} />
        <div className="adk-row" role="group" aria-label={w.parts}>
          {guide.parts.map((part, i) => (
            <button
              key={part.id}
              type="button"
              className="adk-button"
              aria-pressed={i === at}
              onClick={() => setAt(i)}
            >
              {part.title}
            </button>
          ))}
        </div>
        {guide.parts.map((part, i) => (
          <div
            key={part.id}
            hidden={i !== at}
            className="adk-card adk-card-now adk-call-step"
            data-adk-part={part.id}
          >
            <p className="adk-meta">
              {fill(w.part, { n: String(i + 1), of: String(guide.parts.length) })} · {part.title}
              {part.minutes ? ` · ${fill(w.minutes, { n: String(part.minutes) })}` : ''}
            </p>
            <p className="adk-call-say">{part.say}</p>
            {part.show && (
              <p className="adk-row adk-call-move">
                <a
                  href={part.show.href}
                  target="_blank"
                  rel="noreferrer"
                  className="adk-button adk-primary"
                >
                  {part.show.label}
                </a>
              </p>
            )}
            {part.ask && part.ask.length > 0 && (
              <ul className="adk-call-list adk-interview-ask">
                {part.ask.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            )}
            {part.listen && (
              <p className="adk-secondary">
                {w.listen}: {part.listen}
              </p>
            )}
            <label className="adk-set adk-interview-note">
              <span className="adk-secondary">{w.said}</span>
              <textarea
                name={INTERVIEW_FIELDS.note(part.id)}
                maxLength={MAX_NOTE}
                className="adk-field adk-call-note"
              />
            </label>
          </div>
        ))}
        <div hidden={!last}>
          <fieldset className="adk-set">
            <legend className="adk-card-title">{w.wouldHelp}</legend>
            <div className="adk-row">
              {HELPS.map((value) => (
                <label key={value} className="adk-choice">
                  <input type="radio" name={INTERVIEW_FIELDS.helps} value={value} />
                  <span>{w.helps[value]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="adk-set adk-interview-note">
            <span className="adk-secondary">{w.agreed}</span>
            <textarea
              name={INTERVIEW_FIELDS.next}
              maxLength={MAX_NOTE}
              className="adk-field adk-call-note"
            />
          </label>
        </div>
        <div className="adk-row adk-call-move">
          {at > 0 && (
            <button type="button" className="adk-button" onClick={() => setAt(at - 1)}>
              {w.back}
            </button>
          )}
          {last ? (
            <button type="submit" className="adk-button adk-primary">
              {w.save}
            </button>
          ) : (
            <button type="button" className="adk-button" onClick={() => setAt(at + 1)}>
              {w.next}
            </button>
          )}
        </div>
      </form>
      {guide.never && guide.never.length > 0 && <Lines title={w.never} lines={guide.never} />}
    </section>
  );
}

function Lines({ title, lines }: { title: string; lines: readonly string[] }) {
  return (
    <details className="adk-details">
      <summary>{title}</summary>
      <ul className="adk-call-list">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}

function kept(key: string): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

/** What everybody said, question by question (`whatTheySaid`). */
export function WhatTheySaid({ said, lang = 'en' }: { said: readonly Said[]; lang?: Lang }) {
  return (
    <section className="adk-screen" lang={lang} data-adk="what-they-said">
      <ol className="adk-cards adk-path">
        {said.map((part) => (
          <li key={part.part} className="adk-card" data-adk-said={part.part}>
            <p className="adk-card-title">{part.title}</p>
            {part.said.map(({ who, text }, i) => (
              <figure key={i} className="adk-said">
                <blockquote className="adk-quote adk-user">{text}</blockquote>
                <figcaption className="adk-meta">{who}</figcaption>
              </figure>
            ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
