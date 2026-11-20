/**
 * A form a visitor sends to the site's owner.
 *
 * Plain HTML: `<form method="post">` to the host's endpoint, so it works with
 * no JavaScript and no client bundle. Hidden fields tell the endpoint which
 * page and which form this was; `website` is a honeypot a person never sees
 * (off-screen, not focusable, no autocomplete) and a bot fills in. After a
 * send the host redirects back with `?sent=<anchor>#<anchor>`, and the notice
 * renders in a live region.
 */
import type { SiteFormFieldName, SiteSection } from '../../schema.js';
import { Blurb, SectionBody, SectionHeading } from './Primitives.js';

export interface SiteFormsContext {
  /** Where every form on the page posts. */
  action: string;
  /** The anchor of the form that was just sent, if any. */
  sent?: string | null;
  /** The anchor and message of a form that could not be sent, if any. */
  error?: { anchor: string; message: string } | null;
  /** The page path, sent back so the host can find this form again. */
  page: string;
}

const INPUT: Record<
  SiteFormFieldName,
  {
    type: string;
    autoComplete: string;
    multiline?: boolean;
    inputMode?: 'email' | 'tel' | 'numeric';
  }
> = {
  name: { type: 'text', autoComplete: 'name' },
  email: { type: 'email', autoComplete: 'email', inputMode: 'email' },
  phone: { type: 'tel', autoComplete: 'tel', inputMode: 'tel' },
  message: { type: 'text', autoComplete: 'off', multiline: true },
  date: { type: 'date', autoComplete: 'off' },
  time: { type: 'time', autoComplete: 'off' },
  people: { type: 'number', autoComplete: 'off', inputMode: 'numeric' },
};

const FIELD =
  'mt-2 block w-full rounded-xl border border-strong bg-surface-raised px-4 py-3 text-base text-fg-primary outline-accent focus-visible:outline-2 focus-visible:outline-offset-2';

export function FormSection({
  section,
  index,
  forms,
}: {
  section: Extract<SiteSection, { kind: 'form' }>;
  index?: number;
  forms?: SiteFormsContext;
}) {
  const sent = forms?.sent === section.anchor;
  const error = forms?.error?.anchor === section.anchor ? forms.error.message : null;
  return (
    <section id={section.anchor} className="scroll-mt-24">
      {section.heading && <SectionHeading index={index}>{section.heading}</SectionHeading>}
      {section.blurb && <div className="sm:pl-10">{<Blurb>{section.blurb}</Blurb>}</div>}
      <SectionBody>
        <div role="status" aria-live="polite">
          {sent && (
            <p className="mb-6 rounded-xl border border-strong bg-surface-raised px-4 py-3 text-fg-primary">
              {section.sentText}
            </p>
          )}
          {error && (
            <p className="mb-6 rounded-xl border border-strong bg-surface-raised px-4 py-3 text-fg-primary">
              {error}
            </p>
          )}
        </div>
        {forms ? (
          <form method="post" action={forms.action} className="max-w-prose space-y-5">
            <input type="hidden" name="_page" value={forms.page} />
            <input type="hidden" name="_form" value={section.anchor} />
            <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px' }}>
              <label>
                Website
                <input type="text" name="website" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            {section.fields.map((field) => {
              const spec = INPUT[field.name];
              const id = `${section.anchor}-${field.name}`;
              return (
                <div key={field.name}>
                  <label htmlFor={id} className="block text-sm font-medium text-fg-primary">
                    {field.label}
                  </label>
                  {spec.multiline ? (
                    <textarea
                      id={id}
                      name={field.name}
                      required={field.required}
                      rows={6}
                      maxLength={5000}
                      className={FIELD}
                    />
                  ) : (
                    <input
                      id={id}
                      name={field.name}
                      type={spec.type}
                      inputMode={spec.inputMode}
                      autoComplete={spec.autoComplete}
                      required={field.required}
                      maxLength={300}
                      min={field.name === 'people' ? 1 : undefined}
                      max={field.name === 'people' ? 50 : undefined}
                      className={FIELD}
                    />
                  )}
                </div>
              );
            })}
            <p className="text-sm leading-relaxed text-fg-tertiary">{section.privacyNote}</p>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-accent px-6 py-2.5 text-sm font-medium text-surface-page hover:opacity-90"
            >
              {section.submitLabel}
            </button>
          </form>
        ) : (
          // A host that handles no forms renders the words, never a dead form.
          <p className="text-fg-secondary">{section.privacyNote}</p>
        )}
      </SectionBody>
    </section>
  );
}
