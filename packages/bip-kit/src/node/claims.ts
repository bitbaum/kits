import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import {
  checkClaims,
  DEFAULT_LABELS,
  globToRegExp,
  placeInRegister,
  roadmapFromRegister,
  roadmapIndex,
  type ClaimsRegister,
  type Counted,
  type Finding,
  type RoadmapIndex,
} from "../claims.js";
import { linkDevelopment } from "../development-links.js";
import { developmentFromMarkdown } from "../development-markdown.js";

/**
 * The filesystem half of the claims check: read `claims.json`, the roadmap
 * and the pages it names, count what it says a program can count, and hand
 * all of it to `checkClaims`.
 *
 * Three answers, and the third matters as much as the first two: clean,
 * findings, or COULD NOT LOOK. A check that found no pages to read, or no
 * register, has not found the product truthful, and must never say so.
 */
export interface ClaimsRun {
  /** 0 clean, 1 findings, 2 could not look. */
  exit: 0 | 1 | 2;
  findings: Finding[];
  /** Why it could not look, when `exit` is 2. */
  problem?: string;
  /** How many files were read, and URL proofs skipped for want of `--live`. */
  pages: number;
  skippedUrls: number;
  /** How many files `pages` matched and `notPages` left out. */
  excluded: number;
}

export interface ClaimsRunOptions {
  /** The repository's root. Default: the working directory. */
  root?: string;
  /** The register, from the root. Default `claims.json`. */
  claims?: string;
  /** Probe `proof.url` addresses. Off by default: a check in `verify` uses no network. */
  live?: boolean;
  fetcher?: typeof fetch;
  /** The day numbers are aged against (`maxAgeDays`), `YYYY-MM-DD`. Default: today. */
  today?: string;
}

const SKIP = new Set(["node_modules", ".git", "dist", ".next"]);

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
}

/** The files the globs match, and the globs that match none. */
function filesFor(root: string, globs: string[]): { names: string[]; unmatched: string[] } {
  const all: string[] = [];
  walk(root, all);
  const names = all.map((path) => relative(root, path).split(sep).join("/"));
  const patterns = globs.map((glob) => ({ glob, re: globToRegExp(glob) }));
  return {
    names: names.filter((name) => patterns.some(({ re }) => re.test(name))).sort(),
    unmatched: patterns
      .filter(({ re }) => !names.some((name) => re.test(name)))
      .map(({ glob }) => glob),
  };
}

/**
 * The files to read once `notPages` is taken off, and what is wrong with
 * that list itself: an entry without its reason, or one that leaves out
 * nothing (the file is gone, or `pages` never matched it).
 */
export function withoutExcluded(
  names: string[],
  notPages: Record<string, string> = {},
  /** Where an entry stands in the register, for its finding: file and line. */
  place: (glob: string) => { file?: string; line?: number } = () => ({}),
): { names: string[]; excluded: string[]; findings: Finding[] } {
  const findings: Finding[] = [];
  const out = new Set<string>();
  for (const [glob, reason] of Object.entries(notPages)) {
    const re = globToRegExp(glob);
    const hit = names.filter((name) => re.test(name));
    for (const name of hit) out.add(name);
    if (typeof reason !== "string" || !reason.trim())
      findings.push({
        kind: "register",
        say: `the list leaves out ${glob} and gives no reason`,
        ...place(glob),
      });
    if (hit.length === 0)
      findings.push({
        kind: "exception-unused",
        say: `the list leaves out ${glob}, which is no file that "pages" names`,
        ...place(glob),
      });
  }
  return {
    names: names.filter((name) => !out.has(name)),
    excluded: names.filter((name) => out.has(name)),
    findings,
  };
}

function count(root: string, counted: Counted): string | number | null {
  try {
    if ("json" in counted) {
      let value: unknown = JSON.parse(readFileSync(join(root, counted.json.file), "utf8"));
      for (const key of counted.json.key.split("."))
        value = (value as Record<string, unknown> | null)?.[key];
      return typeof value === "string" || typeof value === "number" ? value : null;
    }
    if ("entries" in counted) {
      const match = counted.entries.match ? new RegExp(counted.entries.match) : null;
      return readdirSync(join(root, counted.entries.dir)).filter((n) => !match || match.test(n))
        .length;
    }
    if ("matches" in counted)
      return [
        ...readFileSync(join(root, counted.matches.file), "utf8").matchAll(
          new RegExp(counted.matches.pattern, "g"),
        ),
      ].length;
    return (
      new RegExp(counted.capture.pattern).exec(
        readFileSync(join(root, counted.capture.file), "utf8"),
      )?.[1] ?? null
    );
  } catch {
    return null;
  }
}

export async function runClaimsCheck(options: ClaimsRunOptions = {}): Promise<ClaimsRun> {
  const root = options.root ?? process.cwd();
  const file = options.claims ?? "claims.json";
  const blind = (problem: string): ClaimsRun => ({
    exit: 2,
    findings: [],
    problem,
    pages: 0,
    skippedUrls: 0,
    excluded: 0,
  });

  let register: ClaimsRegister;
  let text: string;
  try {
    text = readFileSync(join(root, file), "utf8");
    register = JSON.parse(text) as ClaimsRegister;
  } catch (error) {
    return blind(`${file} could not be read: ${(error as Error).message}`);
  }
  // A finding about the list itself names the list, and the line of the entry when it is found.
  const place = (...needles: string[]) => {
    const [, line] = placeInRegister(file, text, ...needles);
    return { file, ...(line ? { line } : {}) };
  };
  const quoted = (value: string) => JSON.stringify(value);
  if (!register.pages?.length) return blind(`${file} names no pages to read ("pages")`);
  const { names: matched, unmatched } = filesFor(root, register.pages);
  if (matched.length === 0) return blind(`no file matches ${register.pages.join(", ")}`);
  const kept = withoutExcluded(matched, register.notPages, (glob) => place(`${quoted(glob)}:`));
  const names = kept.names;
  if (names.length === 0)
    return blind(`"notPages" leaves out every file that ${register.pages.join(", ")} matches`);
  const pages = Object.fromEntries(
    names.map((name) => [name, readFileSync(join(root, name), "utf8")]),
  );

  let roadmap: RoadmapIndex | null = null;
  if (register.roadmap)
    roadmap = roadmapFromRegister(register.roadmap, (register.labels ?? DEFAULT_LABELS).kinds);
  else {
    const roadmapFile = register.roadmapFile ?? "ROADMAP.md";
    if (existsSync(join(root, roadmapFile)))
      roadmap = roadmapIndex(
        linkDevelopment(
          developmentFromMarkdown(
            { slug: "product", name: "product" },
            { roadmap: readFileSync(join(root, roadmapFile), "utf8"), changelog: "" },
          ),
        ),
      );
    else if (register.roadmapFile) return blind(`${roadmapFile} is not there`);
  }

  const counted: Record<string, string | number | null> = {};
  for (const [key, fact] of Object.entries(register.facts ?? {}))
    if (fact.counted) counted[key] = count(root, fact.counted);

  // The roadmap page is read even when it is not among the pages (or is left out of them).
  let roadmapPage: string | undefined;
  const drawn = register.roadmapPage?.file;
  if (drawn && !(drawn in pages)) {
    if (!existsSync(join(root, drawn))) return blind(`${drawn}, the roadmap page, is not there`);
    roadmapPage = readFileSync(join(root, drawn), "utf8");
  }

  const findings: Finding[] = [
    // One of several entries that matches nothing was passed over: the rest
    // were read, and nobody learned that a page had moved (Heidi, 2026-12-28).
    ...unmatched.map((glob) => ({
      kind: "register" as const,
      say: `"pages" names ${glob}, which matches no file`,
      ...place(quoted(glob)),
    })),
    ...kept.findings,
    ...checkClaims({
      register,
      roadmap,
      pages,
      exists: (path) => existsSync(join(root, path)),
      counted,
      registerFile: file,
      registerText: text,
      ...(options.today ? { today: options.today } : {}),
      ...(roadmapPage === undefined ? {} : { roadmapPage }),
    }),
  ];

  let skippedUrls = 0;
  for (const claim of register.claims ?? []) {
    const url = claim.proof?.url;
    if (!url || claim.state === "planned" || claim.state === "idea") continue;
    const here = place(`"id": ${quoted(claim.id)}`, `"id":${quoted(claim.id)}`, quoted(claim.id));
    if (!options.live) {
      skippedUrls++;
      continue;
    }
    try {
      const response = await (options.fetcher ?? fetch)(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok)
        findings.push({
          kind: "proof-gone",
          say: `${claim.say ? `"${claim.say}"` : claim.id} is said to work; ${url} answered ${response.status}`,
          ...here,
        });
    } catch {
      findings.push({
        kind: "proof-gone",
        say: `${claim.say ? `"${claim.say}"` : claim.id} is said to work; ${url} did not answer`,
        ...here,
      });
    }
  }

  return {
    exit: findings.length ? 1 : 0,
    findings,
    pages: names.length,
    skippedUrls,
    excluded: kept.excluded.length,
  };
}
