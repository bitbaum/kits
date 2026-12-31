/**
 * The roadmap and the changelog, read as one record.
 *
 * A roadmap says what is planned; a changelog says what shipped. Read apart,
 * nobody can answer the two questions a visitor actually has: "which change
 * delivered that milestone?" and "which milestone was this change for?".
 *
 * The link is one token, written in the markdown the author already keeps:
 *
 *   ROADMAP.md     - [x] Pay the crew from the event {#crew-pay}
 *   CHANGELOG.md   - Organizers pay each crew member in one click {#crew-pay}
 *
 * The same `{#id}` on a milestone and on a changelog line means "this line
 * delivered (or advanced) that milestone". On a goal heading
 * (`### Events, end to end {#events}`) it names the goal, and a changelog line
 * may cite the goal itself. Ids are lowercase kebab-case and start with a
 * letter, so `(#1240)` pull-request references are never mistaken for one.
 *
 * The token is the author's mark, and no reader's. It is taken out where the
 * record is read and kept as data beside the text: a goal and a milestone
 * carry their `id`, a changelog line its `refs`. Whoever prints a title or a
 * line prints what a person wrote, with nothing to strip. Until 0.20.0 the
 * token travelled inside the strings and every place that printed one had to
 * take it out; the place that forgot printed `{#room-words}` 205 times on one
 * public profile.
 *
 * A source that still sends the token inside its strings (an older fleet map,
 * a profile built by hand) is read as before: `linkDevelopment` takes the
 * token out of any string that has no id beside it, and `refsAsData` does the
 * same for whoever passes records on. Pure — no fetch, no React.
 */

import type { DevelopmentProfile } from "./development.js";
import type { ChangelogSection } from "./development-markdown.js";
import { slugify } from "./slug.js";

const REF = /\s*\{#([a-z][a-z0-9-]{0,63})\}/g;

/** A line of record text with its `{#id}` tokens taken out. */
export function readRefs(text: string): { text: string; refs: string[] } {
  const refs = [...text.matchAll(REF)].map((m) => m[1]);
  return { text: refs.length ? text.replace(REF, "").trim() : text, refs: [...new Set(refs)] };
}

/**
 * The same for a line of markdown, before it is made plain text. A token
 * inside a code span (`` `{#id}` ``) is a sentence about the convention, not a
 * mark, and stays.
 */
export function readMarkdownRefs(md: string): { text: string; refs: string[] } {
  const refs: string[] = [];
  const text = md
    .split(/(`[^`]*`)/)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(REF, (_token, id: string) => {
            refs.push(id);
            return "";
          }),
    )
    .join("");
  return { text: refs.length ? text.trim() : md, refs: [...new Set(refs)] };
}

type RecordStep = string | { title: string; done: boolean; id?: string | null };

/**
 * Records whose strings may still carry `{#id}` tokens → the same records with
 * every token taken out of the text and kept beside it: `id` on a goal and on
 * a milestone, `refs` on a changelog entry (one list for each line of `done`)
 * and on each item of its sections. Every other field is passed on untouched.
 *
 * For whoever hands records to somebody else: a map other sites read, an API,
 * a feed. What already carries its ids as data is left as it is, so calling it
 * twice changes nothing. A milestone written as a bare string has no place
 * for an id and is left alone.
 */
export function refsAsData<
  G extends {
    title: string;
    id?: string | null;
    line?: string | null;
    milestones?: readonly RecordStep[] | null;
  },
  C extends { done: string; refs?: string[][]; sections?: ChangelogSection[] },
>(records: {
  roadmap: readonly G[];
  changelog: readonly C[];
}): { roadmap: (G & { id: string | null })[]; changelog: (C & { refs: string[][] })[] } {
  const step = (m: RecordStep): RecordStep => {
    if (typeof m === "string" || m.id !== undefined) return m;
    const read = readRefs(m.title);
    return { ...m, title: read.text, id: read.refs[0] ?? null };
  };
  return {
    roadmap: records.roadmap.map((goal) => {
      const given: string | null | undefined = goal.id;
      const head = given === undefined ? readRefs(goal.title) : null;
      const id: string | null = head ? (head.refs[0] ?? null) : (given ?? null);
      return {
        ...goal,
        title: head ? head.text : goal.title,
        id,
        ...(head && typeof goal.line === "string" ? { line: readRefs(goal.line).text } : {}),
        ...(goal.milestones ? { milestones: goal.milestones.map(step) } : {}),
      };
    }),
    changelog: records.changelog.map((entry) => {
      const sections = entry.sections?.map((section) => ({
        ...section,
        items: section.items.map((item) =>
          item.refs
            ? item
            : {
                lead: (item.lead && readRefs(item.lead).text) || null,
                text: readRefs(item.text).text,
                refs: readRefs([item.lead, item.text].filter(Boolean).join(" ")).refs,
              },
        ),
      }));
      if (entry.refs) return { ...entry, refs: entry.refs, ...(sections ? { sections } : {}) };
      // One list for each line, also for a line that cites nothing: the two
      // are read side by side.
      const lines = entry.done.split("\n").map(readRefs);
      return {
        ...entry,
        done: lines.map((line) => line.text).join("\n"),
        refs: lines.map((line) => line.refs),
        ...(sections ? { sections } : {}),
      };
    }),
  };
}

export type JourneyPhase = "shipped" | "now" | "next" | "later";

const PHASES: { phase: JourneyPhase; matches: string[] }[] = [
  { phase: "now", matches: ["in progress", "active", "doing"] },
  { phase: "next", matches: ["planned", "next", "soon"] },
  { phase: "later", matches: ["later", "someday", "future"] },
  { phase: "shipped", matches: ["done", "shipped", "delivered"] },
];

/** The map's status words (from ROADMAP.md's `##` buckets) → where on the road. */
export function phaseOf(status: string | null): JourneyPhase {
  const s = (status ?? "").trim().toLowerCase();
  return PHASES.find((p) => p.matches.includes(s))?.phase ?? "next";
}

/** One changelog line, as cited from the roadmap. */
export interface ChangeRef {
  date: string;
  /** The changelog entry's anchor (`change-2026-10-07`). */
  anchor: string;
  line: string;
}

export interface LinkedStep {
  id: string | null;
  /** `step-<id>` when the milestone has an id; nothing to link to otherwise. */
  anchor: string | null;
  title: string;
  /** Null for a legacy text step, which carries no tick. */
  done: boolean | null;
  /** The changelog lines that cite it, oldest first. */
  deliveredIn: ChangeRef[];
}

export interface LinkedGoal {
  id: string | null;
  /** `goal-<id>`, or `goal-<slug of the title>` when it has no id. */
  anchor: string;
  title: string;
  status: string | null;
  phase: JourneyPhase;
  targetDate: string | null;
  source: string | null;
  steps: LinkedStep[];
  /** Ticked steps, and steps that carry a tick either way. */
  done: number;
  countable: number;
  /** Counts only ticked steps; null when there is nothing to count. */
  percent: number | null;
  nextStep: string | null;
  /** Every changelog line citing the goal or any of its steps, oldest first. */
  deliveredIn: ChangeRef[];
  /** First and last day the changelog shows work on it. */
  firstDate: string | null;
  lastDate: string | null;
}

/** What a changelog line advanced on the roadmap. */
export interface Advance {
  goal: string;
  goalAnchor: string;
  /** Null when the line cites the goal itself. */
  step: string | null;
  stepAnchor: string | null;
  done: boolean | null;
}

export interface LinkedChangeLine {
  text: string;
  /** The bold words `text` opens with, or null: the change in short. */
  lead: string | null;
  /** The `###` heading it stands under ("Added", "Fixed"), or null. */
  heading: string | null;
  advances: Advance[];
}

export interface LinkedChange {
  date: string;
  anchor: string;
  lines: LinkedChangeLine[];
}

export interface LinkedDevelopment {
  goals: LinkedGoal[];
  /** Newest first, as a changelog reads. */
  changes: LinkedChange[];
  /** Ids cited in the changelog that no goal or milestone declares — a typo, or a renamed id. */
  danglingRefs: string[];
  /** Milestones ticked done that no changelog line cites — shipped without a record, or not yet linked. */
  unrecordedSteps: { goal: string; step: string }[];
  journey: {
    shipped: LinkedGoal[];
    now: LinkedGoal[];
    next: LinkedGoal[];
    later: LinkedGoal[];
    /** Across goals still on the road. */
    stepsDone: number;
    stepsTotal: number;
    percentShipped: number;
  };
}

export const changeAnchor = (date: string, n = 0): string =>
  n ? `change-${date}-${n + 1}` : `change-${date}`;

const byDate = (a: ChangeRef, b: ChangeRef) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

/** Read a development profile's roadmap and changelog as one linked record. */
export function linkDevelopment(profile: DevelopmentProfile): LinkedDevelopment {
  const goals: LinkedGoal[] = [];
  const byId = new Map<string, { goal: LinkedGoal; step: LinkedStep | null }>();
  const usedAnchors = new Set<string>();

  for (const item of profile.roadmap) {
    // An id beside the title means the title is a reader's text already.
    const head =
      item.id === undefined
        ? readRefs(item.title)
        : { text: item.title, refs: item.id ? [item.id] : [] };
    const id = head.refs[0] ?? null;
    let anchor = `goal-${id ?? (slugify(head.text) || "item")}`;
    for (let n = 2; usedAnchors.has(anchor); n++) anchor = `goal-${id ?? slugify(head.text)}-${n}`;
    usedAnchors.add(anchor);

    const steps: LinkedStep[] = item.milestones.map((m) => {
      const read =
        typeof m === "string"
          ? readRefs(m)
          : m.id === undefined
            ? readRefs(m.title)
            : { text: m.title, refs: m.id ? [m.id] : [] };
      const stepId = read.refs[0] ?? null;
      return {
        id: stepId,
        anchor: stepId ? `step-${stepId}` : null,
        title: read.text,
        done: typeof m === "string" ? null : m.done,
        deliveredIn: [],
      };
    });
    const phase = phaseOf(item.status);
    const countable = steps.filter((s) => s.done !== null).length;
    const done = steps.filter((s) => s.done === true).length;
    const goal: LinkedGoal = {
      id,
      anchor,
      title: head.text,
      status: item.status,
      phase,
      targetDate: item.targetDate,
      source: item.source ?? null,
      steps,
      done,
      countable,
      percent:
        phase === "shipped"
          ? 100
          : countable > 0
            ? Math.round((done / countable) * 100)
            : (item.progress ?? null),
      nextStep: steps.find((s) => s.done !== true)?.title ?? null,
      deliveredIn: [],
      firstDate: null,
      lastDate: null,
    };
    goals.push(goal);
    if (id && !byId.has(id)) byId.set(id, { goal, step: null });
    for (const step of steps) {
      if (step.id && !byId.has(step.id)) byId.set(step.id, { goal, step });
    }
  }

  const dangling = new Set<string>();
  const seenDates = new Map<string, number>();
  const changes: LinkedChange[] = [...profile.changelog]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .map((entry) => {
      const n = seenDates.get(entry.date) ?? 0;
      seenDates.set(entry.date, n + 1);
      const anchor = changeAnchor(entry.date, n);
      // Refs beside a line mean the line is a reader's text already; without
      // them the token is still inside it.
      const written = entry.sections
        ? entry.sections.flatMap(({ heading, items }) =>
            items.map(({ lead, text, refs }) => {
              const raw = [lead, text].filter(Boolean).join(" ");
              return {
                heading,
                lead: lead && (refs ? lead : readRefs(lead).text),
                read: refs ? { text: raw, refs } : readRefs(raw),
              };
            }),
          )
        : entry.done
            .split("\n")
            .map((l, i) => {
              const raw = l.trim();
              return {
                heading: null,
                lead: null,
                read: entry.refs ? { text: raw, refs: entry.refs[i] ?? [] } : readRefs(raw),
              };
            })
            .filter(({ read }) => read.text || read.refs.length);
      const lines = written.map(({ heading, lead, read }) => {
        const advances: Advance[] = [];
        for (const ref of read.refs) {
          const hit = byId.get(ref);
          if (!hit) {
            dangling.add(ref);
            continue;
          }
          const cite = { date: entry.date, anchor, line: read.text };
          (hit.step ?? hit.goal).deliveredIn.push(cite);
          if (hit.step) hit.goal.deliveredIn.push(cite);
          advances.push({
            goal: hit.goal.title,
            goalAnchor: hit.goal.anchor,
            step: hit.step?.title ?? null,
            stepAnchor: hit.step?.anchor ?? null,
            done: hit.step ? hit.step.done : null,
          });
        }
        return {
          text: read.text,
          lead: lead && read.text.startsWith(lead) ? lead : null,
          heading,
          advances,
        };
      });
      return { date: entry.date, anchor, lines };
    });

  const unrecordedSteps: LinkedDevelopment["unrecordedSteps"] = [];
  for (const goal of goals) {
    goal.deliveredIn.sort(byDate);
    for (const step of goal.steps) {
      step.deliveredIn.sort(byDate);
      if (step.done === true && step.deliveredIn.length === 0) {
        unrecordedSteps.push({ goal: goal.title, step: step.title });
      }
    }
    goal.firstDate = goal.deliveredIn[0]?.date ?? null;
    goal.lastDate = goal.deliveredIn.at(-1)?.date ?? null;
  }

  const on = (p: JourneyPhase) => goals.filter((g) => g.phase === p);
  const road = goals.filter((g) => g.phase !== "shipped");
  const shipped = on("shipped");
  return {
    goals,
    changes,
    danglingRefs: [...dangling].sort(),
    unrecordedSteps,
    journey: {
      shipped,
      now: on("now"),
      next: on("next"),
      later: on("later"),
      stepsDone: road.reduce((n, g) => n + g.done, 0),
      stepsTotal: road.reduce((n, g) => n + g.countable, 0),
      percentShipped: goals.length ? Math.round((shipped.length / goals.length) * 100) : 0,
    },
  };
}
