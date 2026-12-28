import { DefaultLink, type LinkLike } from '../../react/shared.js';
import type { Lang } from '../../words.js';
import type { PathStep } from '../guide.js';
import { GROWTH_WORDS, type GrowthWords } from '../words.js';

/** What a customer gets and sees, in order: who acts, the mail as it is sent, the page they open. */
export function CustomerPath({
  steps,
  lang = 'en',
  words,
  Link = DefaultLink,
}: {
  steps: readonly PathStep[];
  lang?: Lang;
  words?: Partial<GrowthWords>;
  Link?: LinkLike;
}) {
  const w = { ...GROWTH_WORDS[lang], ...words };
  return (
    <section className="adk-screen" lang={lang} data-adk="customer-path">
      <ol className="adk-cards adk-path">
        {steps.map((step) => (
          <li key={step.id} className="adk-card" data-adk-path={step.id}>
            <p className="adk-meta">
              {w.who[step.who]} · {step.when}
            </p>
            <p className="adk-card-title">{step.title}</p>
            {step.text && <p className="adk-secondary">{step.text}</p>}
            {step.mail && (
              <details className="adk-details">
                <summary>{w.mail}</summary>
                <div className="adk-quote adk-user">
                  <strong>{step.mail.subject}</strong>
                  {'\n\n'}
                  {step.mail.body}
                </div>
              </details>
            )}
            {step.link && (
              <p className="adk-row">
                <Link href={step.link.href} className="adk-button">
                  {step.link.label}
                </Link>
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
