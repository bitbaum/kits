import type { ReactNode } from 'react';
import type { Guide, GuideStep } from './index.js';
import type { GuideWords } from './words.js';

/**
 * The same guide as a page: the reader's job as a numbered list, what gets
 * lost, and how the product helps. Works on the server, without a script.
 */
export function GuideSteps({
  guide,
  words: w,
  picture,
  below,
}: {
  guide: Guide;
  words: Pick<GuideWords, 'lost' | 'helps'>;
  /** A picture of the step, the product's own screen. */
  picture?: (step: GuideStep, index: number) => ReactNode;
  /** Under the text: a player for the voice, a link. */
  below?: (step: GuideStep, index: number) => ReactNode;
}) {
  return (
    <ol className="sk-guide-steps">
      {guide.steps.map((step, index) => (
        <li key={step.task} className="sk-guide-step">
          <div className="sk-guide-step-body">
            <span className="sk-guide-number" aria-hidden="true">
              {index + 1}
            </span>
            <h3 className="sk-guide-step-title">{step.task}</h3>
            <dl>
              {step.lost && (
                <div className="sk-guide-lost">
                  <dt>{w.lost}</dt>
                  <dd>{step.lost}</dd>
                </div>
              )}
              <div className="sk-guide-helps">
                <dt>{w.helps}</dt>
                <dd>{step.text}</dd>
                {step.points?.map((point) => (
                  <dd key={point} className="sk-guide-point">
                    {point}
                  </dd>
                ))}
              </div>
            </dl>
            {below?.(step, index)}
          </div>
          {picture && <div className="sk-guide-picture">{picture(step, index)}</div>}
        </li>
      ))}
    </ol>
  );
}
