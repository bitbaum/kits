/**
 * What a drafted message must be before a person is even shown it.
 *
 * The checks are good practice for a first mail to somebody who did not ask
 * for it, made mechanical so a template cannot drift out of them: a short subject, plain text, one link,
 * nothing that tracks the reader, short enough to read on a phone, and no
 * slot left unfilled. A draft that fails is not shown as ready: the owner
 * sees what is wrong with it instead.
 */

export type MailDraft = { subject: string; body: string };

export type DraftProblem =
  | 'subject-length' // two to six words
  | 'unfilled-slot' // a {placeholder} left in
  | 'no-link'
  | 'too-many-links'
  | 'too-long' // over `MAX_WORDS`
  | 'markup' // HTML, an image, a pixel
  | 'empty';

/** A first mail is read on a phone between two tasks. */
export const MAX_WORDS = 170;

const LINK = /https?:\/\/\S+/g;

export function problemsOf(
  draft: MailDraft,
  { needsLink = true }: { needsLink?: boolean } = {},
): DraftProblem[] {
  const problems: DraftProblem[] = [];
  const body = draft.body.trim();
  if (!body || !draft.subject.trim()) return ['empty'];
  const subjectWords = draft.subject.trim().split(/\s+/).length;
  if (subjectWords < 2 || subjectWords > 6) problems.push('subject-length');
  if (/\{[a-z][a-zA-Z]*\}/.test(draft.subject + body)) problems.push('unfilled-slot');
  const links = body.match(LINK) ?? [];
  if (needsLink && links.length === 0) problems.push('no-link');
  if (links.length > 1) problems.push('too-many-links');
  if (body.split(/\s+/).length > MAX_WORDS) problems.push('too-long');
  if (/<[a-z][^>]*>/i.test(body)) problems.push('markup');
  return problems;
}

/** `{name}` slots filled from `values`; an unknown slot stays visible so `problemsOf` catches it. */
export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{([a-z][a-zA-Z]*)\}/g, (whole, key: string) =>
    key in values ? values[key]! : whole,
  );
}
