import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import {
  checkClaims,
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
}

export interface ClaimsRunOptions {
  /** The repository's root. Default: the working directory. */
  root?: string;
  /** The register, from the root. Default `claims.json`. */
  claims?: string;
  /** Probe `proof.url` addresses. Off by default: a check in `verify` uses no network. */
  live?: boolean;
  fetcher?: typeof fetch;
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

function filesFor(root: string, globs: string[]): string[] {
  const all: string[] = [];
  walk(root, all);
  const names = all.map((path) => relative(root, path).split(sep).join("/"));
  const patterns = globs.map(globToRegExp);
  return names.filter((name) => patterns.some((re) => re.test(name))).sort();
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
  });

  let register: ClaimsRegister;
  try {
    register = JSON.parse(readFileSync(join(root, file), "utf8")) as ClaimsRegister;
  } catch (error) {
    return blind(`${file} could not be read: ${(error as Error).message}`);
  }
  if (!register.pages?.length) return blind(`${file} names no pages to read ("pages")`);
  const names = filesFor(root, register.pages);
  if (names.length === 0) return blind(`no file matches ${register.pages.join(", ")}`);
  const pages = Object.fromEntries(
    names.map((name) => [name, readFileSync(join(root, name), "utf8")]),
  );

  let roadmap: RoadmapIndex | null = null;
  if (register.roadmap) roadmap = roadmapFromRegister(register.roadmap);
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

  const findings = checkClaims({
    register,
    roadmap,
    pages,
    exists: (path) => existsSync(join(root, path)),
    counted,
  });

  let skippedUrls = 0;
  for (const claim of register.claims ?? []) {
    const url = claim.proof?.url;
    if (!url || claim.state === "planned" || claim.state === "idea") continue;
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
        });
    } catch {
      findings.push({
        kind: "proof-gone",
        say: `${claim.say ? `"${claim.say}"` : claim.id} is said to work; ${url} did not answer`,
      });
    }
  }

  return { exit: findings.length ? 1 : 0, findings, pages: names.length, skippedUrls };
}
