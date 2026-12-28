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
  /** What is true: "MIT", 12, "0.3.0-preview". Or `values`, when more than one is. */
  value?: string | number;
  /**
   * Several values that are all true: "0.1" for the module and
   * "0.3.0-preview" for the image. A page may state any of them, and what a
   * program counts must be one of them. More than one needs `reason`.
   */
  values?: (string | number)[];
  /** Why more than one value is right. The check asks for it. */
  reason?: string;
  /** How a program counts it. The check fails when the count is not an allowed value. */
  counted?: Counted;
  /**
   * Patterns with one capture group, tried on every page: what a page says
   * the value is ("(\\w+) painted Worlds"). A number may be written as a word.
   */
  stated?: string[];
  /** Patterns that mean a page says otherwise ("licence is not (chosen|decided)"). */
  wrong?: string[];
  /**
   * Pages on which `stated` and `wrong` are not tried, as a glob or a file
   * name, each with its reason ("site/library.html": "names other people's
   * works and their versions"). The rest of the check still reads them.
   */
  notIn?: Record<string, string>;
}

export interface Claim {
  id: string;
  state: ClaimState;
  /** The sentence as a page has it. When given, some page must still say it. */
  say?: string;
  /** For `works` and `preview`: what shows it. At least one is needed for `works`. */
  proof?: {
    /** A test file that fails when the claim stops being true, or several: each must exist. */
    test?: string | string[];
    /** A file or folder that must exist: the code path a visitor uses. Or several. */
    path?: string | string[];
    /** An address that must answer (only probed with `--live`). */
    url?: string;
  };
  /**
   * The id of its roadmap item. `planned` and `idea` need one; whatever the
   * state, an id that is given must be on the roadmap.
   */
  roadmap?: string;
}

export interface MeasuredNumber {
  /** The words on the page: "less than one percent of one processor core". */
  say: string;
  /** Where and how it was measured. */
  where: string;
  /** The day, `YYYY-MM-DD`. */
  date: string;
  /**
   * How many days the figure may stand before it is measured again. Past
   * that, the check says how old it is. Without it a number never ages.
   */
  maxAgeDays?: number;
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
  /**
   * Tried on the tag; group 1 is the id of the claim the label is for. The
   * label must then wear that claim's state. For a label that links to no
   * roadmap item, which a "works" label rarely does.
   */
  claim?: string;
}

/** A roadmap that is drawn on an HTML page of the product's own. */
export interface RoadmapPage {
  /** The page, from the repository's root: "site/mission.html". */
  file: string;
  /**
   * Which ids on that page are roadmap items, as a pattern for the whole id:
   * "rm-[a-z0-9-]+". Each must be in the roadmap, and each roadmap item must
   * have one.
   */
  ids: string;
  /**
   * Tried on what follows an item's opening tag, up to the next item; group
   * 1 is its visible title ("^\\s*<span>([\\s\\S]*?)</span>"). When
   * given, an item the roadmap has words for must read exactly those words.
   */
  title?: string;
  /**
   * Matches every line of the roadmap from its opening tag on, whether or
   * not it has an id ("<li\\b[^>]*>\\s*<span>[^<]*</span>\\s*<span
   * class=\"st "). A line whose tag carries no item id is a finding: it is
   * on the page and cannot be in the list.
   */
  line?: string;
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
  /** Patterns for a measured figure, in place of the defaults (`DEFAULT_MEASURED`). */
  measured?: string[];
  /** Patterns for a measured figure beside the defaults (or beside `measured`): a product's own. */
  measuredAlso?: string[];
  /** Phrases a measured pattern catches that are no measurement, each with its reason. */
  notMeasured?: Record<string, string>;
  /**
   * Words that promise something not there yet ("coming soon", "kommt
   * bald"), as patterns, or as language → patterns to say which language a
   * finding is in. Each time a read page says one, it must stand in the
   * sentence (`say`) of a planned or idea claim, or on a label that links to
   * a roadmap item. Without this field nothing is looked for.
   */
  promiseWords?: string[] | Record<string, string[]>;
  /** Phrases a promise pattern catches that promise nothing, each with its reason. */
  notPromises?: Record<string, string>;
  /** A label without a roadmap link, by key, each with its reason. */
  exceptions?: Record<string, string>;
  /** The files to read, as globs from the repository's root. */
  pages?: string[];
  /**
   * Files `pages` matches that are not read, as a glob or a file name, each
   * with its reason ("site/log.html": "dated history, generated from the
   * changelog"). One without a reason, or that matches no file, is a finding.
   */
  notPages?: Record<string, string>;
  /** Default `ROADMAP.md`, when there is one. */
  roadmapFile?: string;
  /** The HTML page the roadmap is drawn on, to hold it to the roadmap item by item. */
  roadmapPage?: RoadmapPage;
}

export type FindingKind =
  | "planned-without-roadmap"
  | "roadmap-disagrees"
  | "proof-gone"
  | "claim-not-on-page"
  | "label-without-link"
  | "label-unknown"
  | "label-state-differs"
  | "roadmap-page-differs"
  | "fact-differs"
  | "number-unlisted"
  | "number-incomplete"
  | "number-old"
  | "promise-unlisted"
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

/**
 * The roadmap as the check needs it: is an item there, and has it shipped.
 * `state` is its exact state, when the roadmap says it in one of the four
 * words or in a label's kind; a label that points at the item must wear it.
 */
export type RoadmapIndex = Record<string, { shipped: boolean; title: string; state?: ClaimState }>;

const STATES: readonly string[] = ["works", "preview", "planned", "idea"];

/** The label markup `StatusLabel` draws; a product with its own markup sets `labels`. */
export const DEFAULT_LABELS: LabelRule = {
  tag: '<(?:a|span)\\b[^>]*\\bdata-status="([a-z-]+)"[^>]*>',
  kinds: { works: "works", preview: "preview", planned: "planned", idea: "idea" },
  link: '\\bdata-roadmap="([a-z][a-z0-9-]*)"',
  exception: '\\bdata-why="([a-z0-9-]+)"',
  claim: '\\bdata-claim="([a-z][a-z0-9-]*)"',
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
export function plainText(source: string): {
  text: string;
  lineAt: (index: number) => number;
  /** Where in the source a character of the text is. */
  offsetAt: (index: number) => number;
} {
  let text = "";
  const lines: number[] = [];
  const offsets: number[] = [];
  let at = 0;
  let line = 1;
  let inTag = false;
  let space = true;
  for (const ch of source) {
    const here = at;
    at += ch.length;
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
        offsets.push(here);
        space = true;
      }
      continue;
    }
    text += ch;
    // One entry for each UTF-16 unit, as the text is indexed.
    for (let unit = 0; unit < ch.length; unit++) {
      lines.push(line);
      offsets.push(here);
    }
    space = false;
  }
  return {
    text,
    lineAt: (index) => lines[Math.min(index, lines.length - 1)] ?? 1,
    offsetAt: (index) => offsets[Math.min(index, offsets.length - 1)] ?? 0,
  };
}

/**
 * Where `phrase` stands in `text` as a whole figure. "= 500" is not in
 * "= 5000", nor "65%" in "165%" or in "1.65%": an end of the phrase that is a
 * digit may not run on into another digit, nor into a point or comma and a
 * digit. A figure that gained a digit was still found as the old one
 * (Heidi, 2026-12-28).
 */
export function wholeOccurrences(text: string, phrase: string): number[] {
  const out: number[] = [];
  if (!phrase) return out;
  const head = /^\d/.test(phrase);
  const tail = /\d$/.test(phrase);
  for (let i = text.indexOf(phrase); i >= 0; i = text.indexOf(phrase, i + 1)) {
    if (head && /\d[.,]?$/.test(text.slice(Math.max(0, i - 2), i))) continue;
    const after = i + phrase.length;
    if (tail && /^[.,]?\d/.test(text.slice(after, after + 2))) continue;
    out.push(i);
  }
  return out;
}

/**
 * Where something is in the register's own text: its file, and the line of
 * the first of `needles` that is found there. Nothing without a file.
 */
export function placeInRegister(
  file: string | undefined,
  text: string | undefined,
  ...needles: string[]
): [file?: string, line?: number] {
  if (!file) return [];
  for (const needle of needles) {
    const at = needle ? (text?.indexOf(needle) ?? -1) : -1;
    if (at >= 0) return [file, text!.slice(0, at).split("\n").length];
  }
  return [file];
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

/**
 * The roadmap a register carries itself. An item's state is exact when it is
 * one of the four words, or a label kind (`kinds`: "today" → works); any
 * other word ("shipped", "later") only says whether it has shipped.
 */
export function roadmapFromRegister(
  roadmap: NonNullable<ClaimsRegister["roadmap"]>,
  kinds: Record<string, ClaimState> = {},
): RoadmapIndex {
  const shipped = new Set(["works", "today", "shipped", "done"]);
  return Object.fromEntries(
    Object.entries(roadmap).map(([id, item]) => {
      const state = STATES.includes(item.state)
        ? (item.state as ClaimState)
        : Object.hasOwn(kinds, item.state)
          ? kinds[item.state]
          : undefined;
      return [
        id,
        {
          shipped: state ? state === "works" : shipped.has(item.state),
          title: item.text ?? id,
          ...(state ? { state } : {}),
        },
      ];
    }),
  );
}

/** A page's comments blanked out, line for line: what is in them is not on the page. */
const withoutComments = (source: string) =>
  source.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, " "));

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** A title as a reader sees it: no tags, entities as their characters, one space between words. */
function visible(html: string): string {
  return plainText(html)
    .text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, name: string) => {
      if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? all;
      const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/[\s\u00a0]+/g, " ")
    .trim();
}

/** Every element with an id, in the order of the page. */
const ELEMENT_WITH_ID = /<[a-zA-Z][\w-]*\b[^>]*?\sid\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/g;

/** The values a fact allows: `value`, `values`, or both, each once. */
function allowedValues(fact: Fact): (string | number)[] {
  const all = [...(fact.value === undefined ? [] : [fact.value]), ...(fact.values ?? [])];
  return all.filter((v, i) => all.findIndex((w) => String(w) === String(v)) === i);
}

/** `site/*.html`, `content/**\/*.md`: `*` stays inside a folder, `**` crosses them. */
export function globToRegExp(glob: string): RegExp {
  const body = glob
    .split("/")
    .map((part) =>
      part === "**"
        ? "(?:.*/)?"
        : part.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*") + "/",
    )
    .join("")
    .replace(/\/$/, "");
  return new RegExp(`^${body}$`);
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
  /** The text of `register.roadmapPage.file`, when it is not among `pages`. */
  roadmapPage?: string;
  /**
   * The register's own file name, and its text: a finding about the list
   * itself then names that file, and the line when the entry is found in it.
   */
  registerFile?: string;
  registerText?: string;
  /** The day numbers are aged against (`maxAgeDays`), `YYYY-MM-DD`. Default: today. */
  today?: string;
}

/** What is wrong; nothing when the pages, the roadmap and the repository agree with the register. */
export function checkClaims({
  register,
  roadmap,
  pages,
  exists,
  counted = {},
  roadmapPage,
  registerFile,
  registerText,
  today,
}: CheckInput): Finding[] {
  const found: Finding[] = [];
  const add = (kind: FindingKind, say: string, file?: string, line?: number) =>
    found.push({ kind, say, ...(file ? { file } : {}), ...(line ? { line } : {}) });
  // Where an entry of the list is, for a finding that is about the list itself.
  const listed = (...needles: string[]) => placeInRegister(registerFile, registerText, ...needles);
  const quoted = (value: string) => JSON.stringify(value);
  const keyed = (key: string) => [`${quoted(key)}:`, `${quoted(key)} :`];
  const claimAt = (id: string) => listed(`"id": ${quoted(id)}`, `"id":${quoted(id)}`, quoted(id));
  const several = (value: string | string[] | undefined) =>
    value === undefined ? [] : Array.isArray(value) ? value : [value];
  const texts = Object.entries(pages).map(([file, source]) => ({
    file,
    source,
    ...plainText(source),
  }));

  // The claims: planned links to the roadmap, works has something that shows it.
  const seenIds = new Set<string>();
  for (const claim of register.claims ?? []) {
    const name = claim.say ? `"${claim.say}"` : claim.id;
    const here = claimAt(claim.id);
    if (seenIds.has(claim.id))
      add("register", `the claim ${claim.id} is in the list twice`, ...here);
    seenIds.add(claim.id);
    if (claim.state === "planned" || claim.state === "idea") {
      const word = claim.state === "planned" ? "planned" : "an idea";
      if (!claim.roadmap)
        add("planned-without-roadmap", `${name} is ${word}, and names no roadmap item`, ...here);
      else if (!roadmap?.[claim.roadmap])
        add(
          "planned-without-roadmap",
          `${name} is ${word} and points at "${claim.roadmap}", which is not on the roadmap`,
          ...here,
        );
      else if (roadmap[claim.roadmap].shipped)
        add(
          "roadmap-disagrees",
          `${name} is ${word} in the list, but the roadmap says "${roadmap[claim.roadmap].title}" has shipped`,
          ...here,
        );
    } else {
      const proof = claim.proof ?? {};
      const files = [...several(proof.test), ...several(proof.path)].filter(Boolean);
      if (claim.state === "works" && files.length === 0 && !proof.url)
        add("proof-gone", `${name} is said to work, and nothing is named that shows it`, ...here);
      for (const path of files)
        if (!exists(path))
          add("proof-gone", `${name} is said to work; its proof, ${path}, is gone`, path);
      // An id that is given is on the roadmap, whatever the state: a preview
      // that pointed at no item was passed over (Heidi, 2026-12-28).
      if (claim.roadmap) {
        const item = roadmap?.[claim.roadmap];
        if (!item)
          add(
            "roadmap-disagrees",
            `${name} points at "${claim.roadmap}", which is not on the roadmap`,
            ...here,
          );
        else if (claim.state === "works" && !item.shipped)
          add(
            "roadmap-disagrees",
            `${name} works in the list, but the roadmap has "${item.title}" as not shipped yet`,
            ...here,
          );
      }
    }
    if (claim.say && !texts.some((t) => t.text.includes(claim.say!)))
      add("claim-not-on-page", `no page says ${name} any more; the list still has it`, ...here);
  }

  // The facts: what a program counts, and what the pages state.
  for (const [key, fact] of Object.entries(register.facts ?? {})) {
    const values = allowedValues(fact);
    const value = values.join(" or ");
    const here = listed(...keyed(key));
    if (values.length === 0) {
      add("register", `${key}: the list gives it no value`, ...here);
      continue;
    }
    if (values.length > 1 && !(fact.reason ?? "").trim())
      add(
        "register",
        `${key}: the list allows ${value}, and gives no reason why more than one is right`,
        ...here,
      );
    if (key in counted && !values.some((v) => String(counted[key]) === String(v)))
      add(
        "fact-differs",
        counted[key] === null
          ? `${key}: the list says ${value}, and it could not be counted`
          : `${key}: the list says ${value}, the repository has ${counted[key]}`,
        ...here,
      );
    // The pages this fact is not looked for on, each for a reason it gives.
    const spared = new Set<string>();
    for (const [glob, reason] of Object.entries(fact.notIn ?? {})) {
      const re = globToRegExp(glob);
      const hit = texts.filter((t) => re.test(t.file));
      for (const t of hit) spared.add(t.file);
      if (typeof reason !== "string" || !reason.trim())
        add(
          "register",
          `${key}: the list leaves out ${glob} and gives no reason`,
          ...listed(...keyed(glob)),
        );
      if (hit.length === 0)
        add(
          "exception-unused",
          `${key}: the list leaves out ${glob}, which is no page that is read`,
          ...listed(...keyed(glob)),
        );
    }
    const read = texts.filter((t) => !spared.has(t.file));
    for (const pattern of fact.stated ?? []) {
      const re = regex(pattern, "gi");
      if (!re) {
        add(
          "register",
          `${key}: the pattern ${pattern} cannot be read`,
          ...listed(quoted(pattern)),
        );
        continue;
      }
      for (const t of read)
        for (const hit of t.text.matchAll(re))
          if (hit[1] !== undefined && !values.some((v) => same(hit[1], v)))
            add(
              "fact-differs",
              `says "${hit[0]}"; the list says ${key} is ${value}`,
              t.file,
              t.lineAt(hit.index),
            );
    }
    for (const pattern of fact.wrong ?? []) {
      const re = regex(pattern, "gi");
      if (!re) {
        add(
          "register",
          `${key}: the pattern ${pattern} cannot be read`,
          ...listed(quoted(pattern)),
        );
        continue;
      }
      for (const t of read)
        for (const hit of t.text.matchAll(re))
          add(
            "fact-differs",
            `says "${hit[0]}"; the list says ${key} is ${value}`,
            t.file,
            t.lineAt(hit.index),
          );
    }
  }

  // The numbers: a measured figure stands on a page only when the list has it.
  const numbers = register.numbers ?? [];
  const day = today ?? new Date().toISOString().slice(0, 10);
  // A phrase covers a place only where it stands as a whole figure.
  const within = (text: string, phrases: string[], at: number) =>
    phrases.some((phrase) =>
      wholeOccurrences(text, phrase).some((i) => i <= at && at < i + phrase.length),
    );
  for (const n of numbers) {
    const here = listed(quoted(n.say));
    const dated = /^\d{4}-\d{2}-\d{2}$/.test(n.date ?? "");
    if ((n.where ?? "").trim().length < 10)
      add("number-incomplete", `the number "${n.say}" does not say where it was measured`, ...here);
    if (!dated)
      add("number-incomplete", `the number "${n.say}" has no day it was measured`, ...here);
    if (!texts.some((t) => wholeOccurrences(t.text, n.say).length > 0))
      add("number-incomplete", `the list has the number "${n.say}", which no page says`, ...here);
    if (n.maxAgeDays !== undefined && dated) {
      const age = Math.round(
        (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${n.date}T00:00:00Z`)) / 86_400_000,
      );
      if (!(n.maxAgeDays >= 0) || Number.isNaN(age))
        add("register", `the number "${n.say}": maxAgeDays is a number of days`, ...here);
      else if (age > n.maxAgeDays)
        add(
          "number-old",
          `the number "${n.say}" was measured on ${n.date}, ${age} days ago; the list lets it stand ${n.maxAgeDays} days`,
          ...here,
        );
    }
  }
  const allowed = Object.keys(register.notMeasured ?? {});
  for (const pattern of [
    ...(register.measured ?? DEFAULT_MEASURED),
    ...(register.measuredAlso ?? []),
  ]) {
    const re = regex(pattern, "gi");
    if (!re) {
      add("register", `the pattern ${pattern} cannot be read`, ...listed(quoted(pattern)));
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
  const ofClaim = rule.claim ? regex(rule.claim, "") : null;
  const usedExceptions = new Set<string>();
  // Where a label that links to a roadmap item stands in a page's source:
  // its tag and its words. A promise word there is a linked one.
  const linkedLabels = new Map<string, [from: number, to: number][]>();
  // The exact state a label must wear: that of the claims that name its
  // roadmap item, or else the item's own, when the roadmap says it exactly.
  const claimStates = new Map<string, ClaimState>();
  const statesAt = new Map<string, Set<ClaimState>>();
  for (const claim of register.claims ?? []) {
    claimStates.set(claim.id, claim.state);
    if (claim.roadmap)
      statesAt.set(claim.roadmap, (statesAt.get(claim.roadmap) ?? new Set()).add(claim.state));
  }
  const exactAt = (id: string): Set<ClaimState> | null =>
    statesAt.get(id) ?? (roadmap?.[id]?.state ? new Set([roadmap[id].state!]) : null);
  if (!tag || !link || (rule.claim && !ofClaim))
    add("register", "the label patterns cannot be read", ...listed(...keyed("labels")));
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
        const claimId = ofClaim?.exec(hit[0])?.[1];
        if (claimId) {
          const said = claimStates.get(claimId);
          if (!said)
            add(
              "label-unknown",
              `a label names the claim "${claimId}", which the list does not have`,
              t.file,
              at,
            );
          else if (said !== state)
            add(
              "label-state-differs",
              `a "${kind}" label says ${state} for the claim "${claimId}", which the list has as ${said}`,
              t.file,
              at,
            );
        }
        const to = link.exec(hit[0])?.[1];
        if (to) {
          const item = roadmap?.[to];
          if (item) {
            const end = hit.index + hit[0].length;
            const words = t.source.indexOf("<", end);
            linkedLabels.set(t.file, [
              ...(linkedLabels.get(t.file) ?? []),
              [hit.index, words < 0 ? t.source.length : words],
            ]);
          }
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
          else if (!claimId && exactAt(to) && !exactAt(to)!.has(state))
            add(
              "label-state-differs",
              `a "${kind}" label says ${state} for "${item.title}", which the list has as ${[...exactAt(to)!].join(" or ")}`,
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
      add(
        "exception-unused",
        `the list has the exception "${key}", which no page uses`,
        ...listed(...keyed(key)),
      );

  // The promise words: "coming soon" stands only where a planned claim or a
  // linked label says what is coming. Looked for only when the list asks.
  if (register.promiseWords) {
    const byLanguage = Array.isArray(register.promiseWords)
      ? { "": register.promiseWords }
      : register.promiseWords;
    const promised = (register.claims ?? [])
      .filter((claim) => (claim.state === "planned" || claim.state === "idea") && claim.say)
      .map((claim) => claim.say!);
    const noPromise = Object.keys(register.notPromises ?? {});
    for (const [language, patterns] of Object.entries(byLanguage))
      for (const pattern of patterns ?? []) {
        const re = regex(pattern, "gi");
        if (!re) {
          add("register", `the pattern ${pattern} cannot be read`, ...listed(quoted(pattern)));
          continue;
        }
        for (const t of texts)
          for (const hit of t.text.matchAll(re)) {
            if (!hit[0]) continue;
            if (within(t.text, promised, hit.index) || within(t.text, noPromise, hit.index))
              continue;
            const at = t.offsetAt(hit.index);
            if (linkedLabels.get(t.file)?.some(([from, to]) => from <= at && at < to)) continue;
            add(
              "promise-unlisted",
              `says "${hit[0]}"${language ? ` (${language})` : ""}, a promise that is in no planned claim's sentence and on no label that links to a roadmap item`,
              t.file,
              t.lineAt(hit.index),
            );
          }
      }
  }

  // The roadmap on an HTML page: item for item what the roadmap has, no more and no less.
  const drawn = register.roadmapPage;
  if (drawn) {
    const source = roadmapPage ?? pages[drawn.file];
    const ids = drawn.ids ? regex(`^(?:${drawn.ids})$`, "") : null;
    const title = drawn.title ? regex(drawn.title, "") : null;
    const everyLine = drawn.line ? regex(drawn.line, "g") : null;
    if (!drawn.file || !ids)
      add(
        "register",
        "roadmapPage needs the page (file) and a pattern for its item ids (ids)",
        ...listed(...keyed("roadmapPage")),
      );
    else if (drawn.title && !title)
      add(
        "register",
        `roadmapPage: the pattern ${drawn.title} cannot be read`,
        ...listed(quoted(drawn.title)),
      );
    else if (drawn.line && !everyLine)
      add(
        "register",
        `roadmapPage: the pattern ${drawn.line} cannot be read`,
        ...listed(quoted(drawn.line)),
      );
    else if (source === undefined)
      add("register", `the roadmap page ${drawn.file} was not read`, drawn.file);
    else if (!roadmap)
      add(
        "register",
        `${drawn.file} is named as the roadmap page, and there is no roadmap to hold it to`,
        ...listed(...keyed("roadmapPage")),
      );
    else {
      const html = withoutComments(source);
      const items = [...html.matchAll(ELEMENT_WITH_ID)]
        .map((hit) => ({
          id: hit[1] ?? hit[2] ?? "",
          at: hit.index,
          end: hit.index + hit[0].length,
        }))
        .filter((item) => ids.test(item.id));
      const seen = new Set<string>();
      items.forEach((item, i) => {
        const line = lineOf(html, item.at);
        if (seen.has(item.id)) {
          add("roadmap-page-differs", `has the roadmap item "${item.id}" twice`, drawn.file, line);
          return;
        }
        seen.add(item.id);
        if (!roadmap[item.id]) {
          add(
            "roadmap-page-differs",
            `has the roadmap item "${item.id}", which the roadmap in the list does not have`,
            drawn.file,
            line,
          );
          return;
        }
        // The words the roadmap has for it; a register's item may carry none.
        const words = register.roadmap ? register.roadmap[item.id]?.text : roadmap[item.id].title;
        if (!title || words === undefined) return;
        const said = title.exec(html.slice(item.end, items[i + 1]?.at ?? html.length))?.[1];
        if (said === undefined)
          add(
            "roadmap-page-differs",
            `the title of the roadmap item "${item.id}" was not found`,
            drawn.file,
            line,
          );
        else if (visible(said) !== words.replace(/[\s\u00a0]+/g, " ").trim())
          add(
            "roadmap-page-differs",
            `"${item.id}" reads "${visible(said)}"; the list has "${words}"`,
            drawn.file,
            line,
          );
      });
      for (const hit of everyLine ? html.matchAll(everyLine) : []) {
        const opening = hit[0].slice(0, hit[0].indexOf(">") + 1);
        const id = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(opening);
        if (!id || !ids.test(id[1] ?? id[2] ?? ""))
          add(
            "roadmap-page-differs",
            "a line of the roadmap has no id, so it cannot be in the list",
            drawn.file,
            lineOf(html, hit.index),
          );
      }
      for (const [id, item] of Object.entries(roadmap))
        if (!seen.has(id))
          add(
            "roadmap-page-differs",
            item.title === id
              ? `the roadmap item "${id}" is not on the page: no element has that id`
              : `the roadmap item "${id}" ("${item.title}") is not on the page: no element has that id`,
            drawn.file,
          );
    }
  }

  return found;
}

/** One finding as a line: `site/install.html:235  says "…"`. */
export function findingLine(finding: Finding): string {
  const where = finding.file ? `${finding.file}${finding.line ? `:${finding.line}` : ""}  ` : "";
  return `${where}${finding.say}`;
}
