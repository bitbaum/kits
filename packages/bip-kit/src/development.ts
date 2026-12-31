import { refsAsData } from "./development-links.js";
import type { ChangelogSection } from "./development-markdown.js";

/**
 * Public development records: a projection of the remote fleet map, or, for a
 * private repository, of the product's own files (`development-markdown.ts`).
 * One or the other, never one as the fallback of the other.
 *
 * Every string here is what a reader sees. The `{#id}` an author puts on a
 * goal, a milestone or a changelog line is data beside the text (`id`,
 * `refs`), never part of it. A profile built by hand may leave the data out
 * and keep the token in the string: `linkDevelopment` reads that too.
 */
export interface DevelopmentProfile {
  slug: string;
  name: string;
  what: string | null;
  roadmap: {
    title: string;
    /** The goal's `{#id}`, null when it has none. Left out: the token is still in `title`. */
    id?: string | null;
    status: string | null;
    progress: number | null;
    targetDate: string | null;
    /** Legacy string rows and the fleet map's checked milestone records, each with its `{#id}`. */
    milestones: (string | { title: string; done: boolean; id?: string | null })[];
    source?: string | null;
  }[];
  changelog: {
    date: string;
    /** Every change as one line of plain text, joined by newlines. */
    done: string;
    /** The ids each line of `done` cites, one list for each line. Left out: the tokens are still in `done`. */
    refs?: string[][];
    /** The same lines under their `###` headings, with the bold words each opens with. */
    sections?: ChangelogSection[];
  }[];
}

const idOrNull = (value: unknown): value is string | null =>
  value === null || typeof value === "string";
const lineRefs = (value: unknown): value is string[][] =>
  Array.isArray(value) &&
  value.every((line) => Array.isArray(line) && line.every((id) => typeof id === "string"));

export function developmentProfileFromMap(value: unknown, slug: string): DevelopmentProfile | null {
  if (!value || typeof value !== "object" || !("projects" in value)) return null;
  const projects = value.projects;
  if (!Array.isArray(projects)) return null;
  const p = projects.find((entry) => entry?.slug === slug);
  if (!p || typeof p.name !== "string" || !Array.isArray(p.roadmap) || !Array.isArray(p.changelog))
    return null;
  if (
    !p.roadmap.every(
      (g: Record<string, unknown>) =>
        g &&
        typeof g.title === "string" &&
        Array.isArray(g.milestones) &&
        g.milestones.every(
          (m: unknown) =>
            typeof m === "string" ||
            (!!m &&
              typeof m === "object" &&
              "title" in m &&
              typeof m.title === "string" &&
              "done" in m &&
              typeof m.done === "boolean"),
        ) &&
        (g.source == null || typeof g.source === "string"),
    ) ||
    !p.changelog.every(
      (e: Record<string, unknown>) => e && typeof e.date === "string" && typeof e.done === "string",
    )
  )
    return null;
  // A map from before 0.20.0 sends the `{#id}` tokens inside its strings, a
  // newer one beside them. Either way the profile leaves here with the ids as
  // data, so a page that prints a title or a line prints no token.
  const roadmap: DevelopmentProfile["roadmap"] = p.roadmap.map(
    (g: DevelopmentProfile["roadmap"][number]) => ({
      title: g.title,
      ...(idOrNull(g.id) ? { id: g.id } : {}),
      status: typeof g.status === "string" ? g.status : null,
      progress:
        typeof g.progress === "number" && Number.isFinite(g.progress)
          ? Math.min(100, Math.max(0, g.progress))
          : null,
      targetDate: typeof g.targetDate === "string" ? g.targetDate : null,
      milestones: g.milestones.map((m) =>
        typeof m === "string"
          ? m
          : { title: m.title, done: m.done, ...(idOrNull(m.id) ? { id: m.id } : {}) },
      ),
      source: typeof g.source === "string" ? g.source : null,
    }),
  );
  const changelog: DevelopmentProfile["changelog"] = p.changelog.map(
    (e: DevelopmentProfile["changelog"][number]) => ({
      date: e.date,
      done: e.done,
      ...(lineRefs(e.refs) ? { refs: e.refs } : {}),
    }),
  );
  return {
    slug,
    name: p.name,
    what: typeof p.what === "string" ? p.what : null,
    ...refsAsData({ roadmap, changelog }),
  };
}

export async function loadDevelopmentProfile(
  mapUrl: string,
  slug: string,
  fetcher: typeof fetch = fetch,
): Promise<DevelopmentProfile | null> {
  try {
    const response = await fetcher(mapUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    return response.ok ? developmentProfileFromMap(await response.json(), slug) : null;
  } catch {
    return null;
  }
}
