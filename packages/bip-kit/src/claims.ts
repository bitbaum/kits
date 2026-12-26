/**
 * The claims register, and the check that a product's pages say what it says.
 *
 * A sentence about a product is one of four things: it works, it is a
 * preview, it is planned, or it is an idea. Works means something checks it;
 * planned and idea mean it links to its item on the roadmap. On 2026-12-26 an
 * inspection of six products found 63 sentences that were neither: pages that
 * said "planned" for things long built, counts typed by hand and gone stale,
 * and about a hundred "planned" labels of which one linked to the roadmap.
 * Nobody had lied. A sentence lives in six places and the code changes in one.
 *
 * So a product keeps ONE list (`claims.json`) and this check fails when a
 * page, the roadmap or the repository says otherwise. Pure: it is handed the
 * register, the roadmap and the page texts, and returns findings, each a
 * sentence a person can read. `node/claims-cli.ts` (`bip-claims check`) reads
 * the files and calls it.
 */

import type { LinkedDevelopment } from "./development-links.js";

export type ClaimState = "works" | "preview" | "planned" | "idea";

/** How a program arrives at a fact's value, read by `bip-claims check`. */
export type Counted =
  /** A key of a JSON file: `{ "json": { "file": "package.json", "key": "license" } }`. */
  | { json: { file: string; key: string } }
  /** How many entries a folder has, optionally only those matching a pattern. */
  | { entries: { dir: string; match?: string } }
  /** How often a pattern occurs in a file. */
  | { matches: { file: string; pattern: string } }
  /** The first capture group of a pattern in a file. */
  | { capture: { file: string; pattern: string } };

export interface Fact {
  /** What is true: "MIT", 12, "0.3.0-preview". */
  value: string | number;
  /** How a program counts it. The check fails when the count differs from `value`. */
  counted?: Counted;
  /**
   * Patterns with one capture group, tried on every page: what a page says
   * the value is ("(\\w+) painted Worlds"). A number may be written as a word.
   */
  stated?: string[];
  /** Patterns that mean a page says otherwise ("licence is not (chosen|decided)"). */
  wrong?: string[];
}

export interface Claim {
  id: string;
  state: ClaimState;
  /** The sentence as a page has it. When given, some page must still say it. */
  say?: string;
  /** For `works` and `preview`: what shows it. At least one is needed for `works`. */
  proof?: {
    /** A test file that fails when the claim stops being true. */
    test?: string;
    /** A file or folder that must exist: the code path a visitor uses. */
    path?: string;
    /** An address that must answer (only probed with `--live`). */
    url?: string;
  };
  /** For `planned` and `idea`: the id of its roadmap item. */
  roadmap?: string;
}

export interface MeasuredNumber {
  /** The words on the page: "less than one percent of one processor core". */
  say: string;
  /** Where and how it was measured. */
  where: string;
  /** The day, `YYYY-MM-DD`. */
  date: string;
}

export interface LabelRule {
  /** Matches a status label's opening tag; group 1 is the label's kind. */
  tag: string;
  /** Kind → state: `{ "today": "works", "plan": "planned" }`. A kind not listed is a finding. */
  kinds: Record<string, ClaimState>;
  /** Tried on the tag; group 1 is the roadmap id it links to. */
  link: string;
  /** Tried on the tag; group 1 names an entry of `exceptions`. */
  exception?: string;
}

export interface ClaimsRegister {
  /** What this file is, for whoever opens it. */
  about?: string;
  facts?: Record<string, Fact>;
  claims?: Claim[];
  numbers?: MeasuredNumber[];
  /**
   * The roadmap, when it is not a `ROADMAP.md`: id → state (and the line's
   * words). A product with a `ROADMAP.md` leaves this out; its `{#id}` items
   * are read through bip-kit.
   */
  roadmap?: Record<string, { state: string; text?: string }>;
  /** Where the status labels are in the pages. Default: `StatusLabel`'s own markup. */
  labels?: LabelRule;
  /** Patterns for a measured figure. Default: `DEFAULT_MEASURED`. */
  measured?: string[];
  /** Phrases a measured pattern catches that are no measurement, each with its reason. */
  notMeasured?: Record<string, string>;
  /** A label without a roadmap link, by key, each with its reason. */
  exceptions?: Record<string, string>;
  /** The files to read, as globs from the repository's root. */
  pages?: string[];
  /** Default `ROADMAP.md`, when there is one. */
  roadmapFile?: string;
}

export type FindingKind =
  | "planned-without-roadmap"
  | "roadmap-disagrees"
  | "proof-gone"
  | "claim-not-on-page"
  | "label-without-link"
  | "label-unknown"
  | "fact-differs"
  | "number-unlisted"
  | "number-incomplete"
  | "exception-unused"
  | "register";

export interface Finding {
  kind: FindingKind;
  /** The page or file it was found in, when there is one. */
  file?: string;
  line?: number;
  /** One sentence, for a person. */
  say: string;
}

/** The roadmap as the check needs it: is an item there, and has it shipped. */
export type RoadmapIndex = Record<string, { shipped: boolean; title: string }>;

/** The label markup `StatusLabel` draws; a product with its own markup sets `labels`. */
export const DEFAULT_LABELS: LabelRule = {
  tag: '<(?:a|span)\\b[^>]*\\bdata-status="([a-z-]+)"[^>]*>',
  kinds: { works: "works", preview: "preview", planned: "planned", idea: "idea" },
  link: '\\bdata-roadmap="([a-z][a-z0-9-]*)"',
  exception: '\\bdata-why="([a-z0-9-]+)"',
};

/**
 * A measured figure: a share, a time, a speed-up. Wide on purpose; a product
 * lists what is no measurement in `notMeasured`, with the reason.
 */
export const DEFAULT_MEASURED = [
  "\\b\\d[\\d.,]*\\s?(?:%|percent)(?!\\w)",
  "\\b\\d[\\d.,]*\\s?(?:ms|milliseconds|seconds)\\b",
  "\\b\\d[\\d.,]*\\s?(?:x|×|times) (?:faster|smaller|cheaper)\\b",
];

const WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty",
];

/** "Twelve" and "12" are the same value; anything else is compared as written. */
function same(said: string, value: string | number): boolean {
  const word = WORDS.indexOf(said.toLowerCase());
  const a = word >= 0 ? String(word) : said;
  return a === String(value) || a.toLowerCase() === String(value).toLowerCase();
}

/**
 * A page without its tags, and the line of the source each character came
 * from. Whitespace is one space, so a sentence broken over lines is found.
 */
export function plainText(source: string): { text: string; lineAt: (index: number) => number } {
  let text = "";
  const lines: number[] = [];
  let line = 1;
  let inTag = false;
  let space = true;
  for (const ch of source) {
    if (ch === "\n") line++;
    if (inTag) {
      if (ch === ">") inTag = false;
      continue;
    }
    if (ch === "<") {
      inTag = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (!space) {
        text += " ";
        lines.push(line);
        space = true;
      }
      continue;
    }
    text += ch;
    lines.push(line);
    space = false;
  }
  return { text, lineAt: (index) => lines[Math.min(index, lines.length - 1)] ?? 1 };
}

const lineOf = (source: string, index: number) => source.slice(0, index).split("\n").length;

/** The roadmap of a `ROADMAP.md`, by the `{#id}` of each goal and step. */
export function roadmapIndex(linked: LinkedDevelopment): RoadmapIndex {
  const index: RoadmapIndex = {};
  for (const goal of linked.goals) {
    if (goal.id) index[goal.id] = { shipped: goal.phase === "shipped", title: goal.title };
    for (const step of goal.steps)
      if (step.id)
        index[step.id] = {
          shipped: step.done === true || (step.done === null && goal.phase === "shipped"),
          title: step.title,
        };
  }
  return index;
}

/** The roadmap a register carries itself. */
export function roadmapFromRegister(roadmap: NonNullable<ClaimsRegister["roadmap"]>): RoadmapIndex {
  const shipped = new Set(["works", "today", "shipped", "done"]);
  return Object.fromEntries(
    Object.entries(roadmap).map(([id, item]) => [
      id,
      { shipped: shipped.has(item.state), title: item.text ?? id },
    ]),
  );
}

const regex = (pattern: string, flags: string): RegExp | null => {
  try {
    return new RegExp(pattern, flags);
  } catch {
    return null;
  }
};

export interface CheckInput {
  register: ClaimsRegister;
  /** Null when the product has no roadmap to read: every planned claim is then a finding. */
  roadmap: RoadmapIndex | null;
  /** File name → its text (HTML, markdown, a message catalogue). */
  pages: Record<string, string>;
  /** Does this path exist in the repository. */
  exists: (path: string) => boolean;
  /** Fact name → what the program counted, for facts that have `counted`. */
  counted?: Record<string, string | number | null>;
}

/** What is wrong; nothing when the pages, the roadmap and the repository agree with the register. */
export function checkClaims({
  register,
  roadmap,
  pages,
  exists,
  counted = {},
}: CheckInput): Finding[] {
  const found: Finding[] = [];
  const add = (kind: FindingKind, say: string, file?: string, line?: number) =>
    found.push({ kind, say, ...(file ? { file } : {}), ...(line ? { line } : {}) });
  const texts = Object.entries(pages).map(([file, source]) => ({
    file,
    source,
    ...plainText(source),
  }));

  // The claims: planned links to the roadmap, works has something that shows it.
  const seenIds = new Set<string>();
  for (const claim of register.claims ?? []) {
    const name = claim.say ? `"${claim.say}"` : claim.id;
    if (seenIds.has(claim.id)) add("register", `the claim ${claim.id} is in the list twice`);
    seenIds.add(claim.id);
    if (claim.state === "planned" || claim.state === "idea") {
      const word = claim.state === "planned" ? "planned" : "an idea";
      if (!claim.roadmap)
        add("planned-without-roadmap", `${name} is ${word}, and names no roadmap item`);
      else if (!roadmap?.[claim.roadmap])
        add(
          "planned-without-roadmap",
          `${name} is ${word} and points at "${claim.roadmap}", which is not on the roadmap`,
        );
      else if (roadmap[claim.roadmap].shipped)
        add(
          "roadmap-disagrees",
          `${name} is ${word} in the list, but the roadmap says "${roadmap[claim.roadmap].title}" has shipped`,
        );
    } else {
      const proof = claim.proof ?? {};
      if (claim.state === "works" && !proof.test && !proof.path && !proof.url)
        add("proof-gone", `${name} is said to work, and nothing is named that shows it`);
      for (const path of [proof.test, proof.path])
        if (path && !exists(path))
          add("proof-gone", `${name} is said to work; its proof, ${path}, is gone`, path);
      if (claim.state === "works" && claim.roadmap) {
        const item = roadmap?.[claim.roadmap];
        if (!item)
          add(
            "roadmap-disagrees",
            `${name} points at "${claim.roadmap}", which is not on the roadmap`,
          );
        else if (!item.shipped)
          add(
            "roadmap-disagrees",
            `${name} works in the list, but the roadmap has "${item.title}" as not shipped yet`,
          );
      }
    }
    if (claim.say && !texts.some((t) => t.text.includes(claim.say!)))
      add("claim-not-on-page", `no page says ${name} any more; the list still has it`);
  }

  // The facts: what a program counts, and what the pages state.
  for (const [key, fact] of Object.entries(register.facts ?? {})) {
    if (key in counted && String(counted[key]) !== String(fact.value))
      add(
        "fact-differs",
        counted[key] === null
          ? `${key}: the list says ${fact.value}, and it could not be counted`
          : `${key}: the list says ${fact.value}, the repository has ${counted[key]}`,
      );
    for (const pattern of fact.stated ?? []) {
      const re = regex(pattern, "gi");
      if (!re) {
        add("register", `${key}: the pattern ${pattern} cannot be read`);
        continue;
      }
      for (const t of texts)
        for (const hit of t.text.matchAll(re))
          if (hit[1] !== undefined && !same(hit[1], fact.value))
            add(
              "fact-differs",
              `says "${hit[0]}"; the list says ${key} is ${fact.value}`,
              t.file,
              t.lineAt(hit.index),
            );
    }
    for (const pattern of fact.wrong ?? []) {
      const re = regex(pattern, "gi");
      if (!re) {
        add("register", `${key}: the pattern ${pattern} cannot be read`);
        continue;
      }
      for (const t of texts)
        for (const hit of t.text.matchAll(re))
          add(
            "fact-differs",
            `says "${hit[0]}"; the list says ${key} is ${fact.value}`,
            t.file,
            t.lineAt(hit.index),
          );
    }
  }

  // The numbers: a measured figure stands on a page only when the list has it.
  const numbers = register.numbers ?? [];
  for (const n of numbers) {
    if ((n.where ?? "").trim().length < 10)
      add("number-incomplete", `the number "${n.say}" does not say where it was measured`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date ?? ""))
      add("number-incomplete", `the number "${n.say}" has no day it was measured`);
    if (!texts.some((t) => t.text.includes(n.say)))
      add("number-incomplete", `the list has the number "${n.say}", which no page says`);
  }
  const allowed = Object.keys(register.notMeasured ?? {});
  const within = (text: string, phrases: string[], at: number) =>
    phrases.some((phrase) => {
      for (let i = text.indexOf(phrase); i >= 0; i = text.indexOf(phrase, i + 1))
        if (i <= at && at < i + phrase.length) return true;
      return false;
    });
  for (const pattern of register.measured ?? DEFAULT_MEASURED) {
    const re = regex(pattern, "gi");
    if (!re) {
      add("register", `the pattern ${pattern} cannot be read`);
      continue;
    }
    for (const t of texts)
      for (const hit of t.text.matchAll(re)) {
        if (
          within(
            t.text,
            numbers.map((n) => n.say),
            hit.index,
          ) ||
          within(t.text, allowed, hit.index)
        )
          continue;
        add(
          "number-unlisted",
          `says "${hit[0]}", a measured figure the list of numbers does not have`,
          t.file,
          t.lineAt(hit.index),
        );
      }
  }

  // The labels: "planned" on a page is a link to its roadmap item.
  const rule = register.labels ?? DEFAULT_LABELS;
  const tag = regex(rule.tag, "g");
  const link = regex(rule.link, "");
  const why = rule.exception ? regex(rule.exception, "") : null;
  const usedExceptions = new Set<string>();
  if (!tag || !link) add("register", "the label patterns cannot be read");
  else
    for (const t of texts)
      for (const hit of t.source.matchAll(tag)) {
        const kind = hit[1] ?? "";
        const state = rule.kinds[kind];
        const at = lineOf(t.source, hit.index);
        if (!state) {
          add(
            "label-unknown",
            `uses the label "${kind}", which the list does not have`,
            t.file,
            at,
          );
          continue;
        }
        const to = link.exec(hit[0])?.[1];
        if (to) {
          const item = roadmap?.[to];
          const planned = state === "planned" || state === "idea";
          if (!item)
            add(
              "label-without-link",
              `a label points at "${to}", which is not on the roadmap`,
              t.file,
              at,
            );
          else if (planned && item.shipped)
            add(
              "roadmap-disagrees",
              `a "${kind}" label points at "${item.title}", which the roadmap says has shipped`,
              t.file,
              at,
            );
          else if (state === "works" && !item.shipped)
            add(
              "roadmap-disagrees",
              `a "${kind}" label points at "${item.title}", which the roadmap has as not shipped yet`,
              t.file,
              at,
            );
        } else if (state === "planned" || state === "idea") {
          const reason = why?.exec(hit[0])?.[1];
          if (!reason)
            add(
              "label-without-link",
              `a "${kind}" label has no link to a roadmap item`,
              t.file,
              at,
            );
          else if (!register.exceptions?.[reason])
            add(
              "label-without-link",
              `a label gives the reason "${reason}", which the list does not have`,
              t.file,
              at,
            );
          else usedExceptions.add(reason);
        }
      }
  for (const key of Object.keys(register.exceptions ?? {}))
    if (!usedExceptions.has(key))
      add("exception-unused", `the list has the exception "${key}", which no page uses`);

  return found;
}

/** One finding as a line: `site/install.html:235  says "…"`. */
export function findingLine(finding: Finding): string {
  const where = finding.file ? `${finding.file}${finding.line ? `:${finding.line}` : ""}  ` : "";
  return `${where}${finding.say}`;
}
