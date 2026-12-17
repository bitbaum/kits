import type { Metric, Report } from './types.js';
import type { Ask } from './explain.js';

/**
 * "ASK A QUESTION": the owner types a question about the business; the
 * answer is ONE figure of the report, its history as a chart, and the
 * formula, basis and n it rests on.
 *
 * NO MODEL WRITES A NUMBER OR A QUERY. A question only picks a figure the
 * report already computed:
 *
 *  1. WORDS FIRST (`matchByWords`): the question's words against each
 *     figure's label and id. A clear winner is the answer, with no model call.
 *  2. THEN A MODEL, only if the words do not decide: it is shown the list of
 *     figures (id and label, no values) and may answer with one id from it or
 *     NONE. Anything that is not an id on the list is refused, and the next
 *     model is asked, up to `attempts`.
 *  3. Otherwise "not known", with the closest figures to pick from. Never a
 *     guess.
 *
 * The kit calls no model itself: the app hands it `ask`, as for `explain.ts`.
 */

export type AskAnswer =
  | { status: 'found'; metric: Metric; currency: string; via: 'words' | 'model'; model?: string }
  | { status: 'unknown'; suggestions: { id: string; label: string }[] };

const STOP = new Set([
  'the',
  'and',
  'for',
  'per',
  'how',
  'what',
  'was',
  'are',
  'our',
  'with',
  'this',
  'that',
  'month',
  'much',
  'many',
  'rate',
]);

const words = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));

/** Split a camelCase id into its words: `payingCustomers` → paying, customers. */
const idWords = (id: string) => words(id.replace(/([a-z])([A-Z])/g, '$1 $2'));

/** The figures ranked by how many of their label's and id's words the question holds, best first; ties keep the report's order. */
export function matchByWords(
  question: string,
  metrics: readonly Metric[],
): { metric: Metric; score: number }[] {
  const asked = new Set(words(question));
  const compact = question.toLowerCase().replace(/[^a-z0-9]/g, '');
  return metrics
    .map((metric, order) => {
      const own = new Set([...words(metric.label), ...idWords(metric.id)]);
      let score = 0;
      for (const w of own) if (asked.has(w)) score += 1;
      // The id or a short label written as it is ("MRR", "CAC", "ARPPU") is a strong match.
      if (compact.includes(metric.id.toLowerCase()) && metric.id.length >= 3) score += 2;
      return { metric, score, order };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map(({ metric, score }) => ({ metric, score }));
}

const listOf = (metrics: readonly Metric[]) =>
  metrics.map((m) => `${m.id} — ${m.label}`).join('\n');

export async function askMetric(
  question: string,
  report: Report,
  ask?: Ask,
  opts: { attempts?: number } = {},
): Promise<AskAnswer> {
  const metrics = Object.values(report.metrics);
  const byId = new Map(metrics.map((m) => [m.id, m]));
  const ranked = matchByWords(question, metrics);
  const found = (metric: Metric, via: 'words' | 'model', model?: string): AskAnswer => ({
    status: 'found',
    metric,
    currency: report.currency,
    via,
    ...(model ? { model } : {}),
  });
  if (ranked[0] && (ranked.length === 1 || ranked[0].score > ranked[1]!.score))
    return found(ranked[0].metric, 'words');

  if (ask && question.trim()) {
    const messages = [
      {
        role: 'system' as const,
        content:
          "You map a business owner's question to ONE figure from a fixed list. Reply with exactly one id from the list, and nothing else. If no figure on the list answers the question, reply NONE. Never invent an id.",
      },
      {
        role: 'user' as const,
        content: `Figures (id — label):\n${listOf(metrics)}\n\nQuestion: ${question.trim().slice(0, 500)}`,
      },
    ];
    const attempts = opts.attempts ?? 2;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        const { text, model } = await ask(messages, attempt);
        const reply = text.trim().replace(/^[`"'\s]+|[`"'.\s]+$/g, '');
        if (/^none$/i.test(reply)) break;
        const metric = byId.get(reply);
        if (metric) return found(metric, 'model', model);
      } catch {
        // No answer from this model: the next one is asked.
      }
    }
  }
  const suggestions = (ranked.length ? ranked.map((r) => r.metric) : metrics)
    .slice(0, 6)
    .map((m) => ({ id: m.id, label: m.label }));
  return { status: 'unknown', suggestions };
}
