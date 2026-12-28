'use client';
import { useState, type ReactNode } from 'react';
import { fill, type Lang } from '../../words.js';
import type { FormAction } from '../../react/shared.js';
import { CALL_FIELDS, CALL_OUTCOMES, type CallOutcome } from '../calls.js';
import type { CallGuide as Guide } from '../guide.js';
import { GROWTH_WORDS, type GrowthWords } from '../words.js';

export type CallGuideProps = {
  guide: Guide;
  /** The number to dial. Without one there is no call button: the guide is for practising. */
  phone?: { href: string; label: string };
  /** Records what came of the call; posts `CALL_FIELDS`. Without it there is no form. */
  save?: FormAction;
  /** Whom the call was with: posted as `CALL_FIELDS.id`. */
  id?: string;
  /** More hidden inputs the product's action needs. */
  hidden?: Record<string, string>;
  /** The product's own fields in place of the note: a note with a microphone, the address they gave. */
  fields?: ReactNode;
  /** The last call was just recorded. */
  saved?: boolean;
  lang?: Lang;
  words?: Partial<GrowthWords>;
};

/**
 * The guide to follow while somebody is on the line: one step at a time in
 * large type, what they may answer as buttons, the objections always one
 * press away, and at the end what came of it. Reading a page of script aloud
 * is what this replaces.
 */
export function CallGuide({
  guide,
  phone,
  save,
  id,
  hidden,
  fields,
  saved,
  lang = 'en',
  words,
}: CallGuideProps) {
  const w = { ...GROWTH_WORDS[lang], ...words };
  const [trail, setTrail] = useState<readonly number[]>([0]);
  const [answer, setAnswer] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<CallOutcome | null>(null);
  const at = trail[trail.length - 1] ?? 0;
  const step = guide.steps[at];
  const chosen = answer === null ? undefined : step?.answers?.[answer];
  const after = chosen?.then ? guide.steps.findIndex((s) => s.id === chosen.then) : at + 1;
  const more = !chosen?.outcome && after >= 0 && after < guide.steps.length;
  const go = (next: readonly number[]) => {
    setTrail(next);
    setAnswer(null);
  };
  if (!step) return null;
  return (
    <section className="adk-screen adk-call" lang={lang} data-adk="call-guide">
      {saved && (
        <p className="adk-notice" role="status" data-adk-notice="saved">
          {w.saved}
        </p>
      )}
      <p>
        <strong>{w.goal}:</strong> {guide.goal}
      </p>
      {guide.before && guide.before.length > 0 && (
        <details className="adk-details">
          <summary>{w.before}</summary>
          <ul className="adk-call-list">
            {guide.before.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
      {phone && (
        <p className="adk-row">
          <a href={phone.href} className="adk-button adk-primary">
            {fill(w.call, { phone: phone.label })}
          </a>
        </p>
      )}

      <div className="adk-card adk-card-now adk-call-step" data-adk-step={step.id}>
        <div aria-live="polite">
          <p className="adk-meta">
            {fill(w.step, { n: String(at + 1), of: String(guide.steps.length) })} · {step.title}
          </p>
          <p className="adk-call-say">{step.say}</p>
          {step.listen && (
            <p className="adk-secondary">
              {w.listen}: {step.listen}
            </p>
          )}
        </div>
        {step.answers && step.answers.length > 0 && (
          <fieldset className="adk-call-answers">
            <legend className="adk-secondary">{w.theySay}</legend>
            <div className="adk-row">
              {step.answers.map((a, i) => (
                <button
                  key={a.they}
                  type="button"
                  className="adk-button"
                  aria-pressed={answer === i}
                  onClick={() => {
                    setAnswer(i);
                    if (a.outcome) setOutcome(a.outcome);
                  }}
                >
                  {a.they}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <div aria-live="polite">
          {chosen && (
            <div data-adk-reply>
              <p className="adk-secondary adk-call-you">{w.youSay}</p>
              <p className="adk-call-say">{chosen.you}</p>
            </div>
          )}
        </div>
        <div className="adk-row adk-call-move">
          {trail.length > 1 && (
            <button type="button" className="adk-button" onClick={() => go(trail.slice(0, -1))}>
              {w.back}
            </button>
          )}
          {more ? (
            <button type="button" className="adk-button" onClick={() => go([...trail, after])}>
              {w.next}
            </button>
          ) : (
            trail.length > 1 && (
              <button type="button" className="adk-button" onClick={() => go([0])}>
                {w.again}
              </button>
            )
          )}
        </div>
      </div>

      <div className="adk-call-aside">
        <details className="adk-details" data-adk-objections>
          <summary>{w.objections}</summary>
          <dl className="adk-call-list">
            {guide.objections.map((o) => (
              <div key={o.they}>
                <dt className="adk-secondary">«{o.they}»</dt>
                <dd>{o.you}</dd>
              </div>
            ))}
          </dl>
        </details>
        <details className="adk-details">
          <summary>{w.voicemail}</summary>
          <p className="adk-quote">{guide.voicemail}</p>
        </details>
        {guide.never && guide.never.length > 0 && (
          <details className="adk-details">
            <summary>{w.never}</summary>
            <ul className="adk-call-list">
              {guide.never.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {save && (
        <form action={save} className="adk-form adk-block" data-adk-outcome>
          {Object.entries(hidden ?? {}).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          {id !== undefined && <input type="hidden" name={CALL_FIELDS.id} value={id} />}
          <fieldset>
            <legend className="adk-card-title">{w.after}</legend>
            <div className="adk-row">
              {CALL_OUTCOMES.map((o) => (
                <label key={o} className="adk-choice">
                  <input
                    type="radio"
                    name={CALL_FIELDS.outcome}
                    value={o}
                    required
                    checked={outcome === o}
                    onChange={() => setOutcome(o)}
                  />
                  <span>{w.outcomes[o]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {outcome === 'later' && (
            <label className="adk-set">
              <span className="adk-secondary">{w.until}</span>
              <input type="date" name={CALL_FIELDS.until} className="adk-input" />
            </label>
          )}
          <div className="adk-set">
            {fields ?? (
              <label>
                <span className="adk-secondary">{w.note}</span>
                <textarea
                  name={CALL_FIELDS.note}
                  maxLength={2000}
                  className="adk-field adk-call-note"
                />
              </label>
            )}
          </div>
          <button type="submit" className={phone ? 'adk-button' : 'adk-button adk-primary'}>
            {w.save}
          </button>
        </form>
      )}
    </section>
  );
}
