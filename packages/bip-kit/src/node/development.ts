import { readFileSync } from "node:fs";
import { join } from "node:path";
import { developmentFromMarkdown } from "../development-markdown.js";
import type { DevelopmentProfile } from "../development.js";

/**
 * A product's roadmap and changelog, read from the `ROADMAP.md` and
 * `CHANGELOG.md` it ships with. For a product whose repository is private: the
 * public fleet map cannot read those files, so the product itself is the only
 * place they can be published from. A missing file throws: it was left out of
 * the build (`outputFileTracingIncludes` in Next.js).
 */
export function readDevelopment(
  folder: string,
  product: { slug: string; name: string; what?: string | null },
): DevelopmentProfile {
  const read = (file: string) => readFileSync(join(folder, file), "utf8");
  return developmentFromMarkdown(product, {
    roadmap: read("ROADMAP.md"),
    changelog: read("CHANGELOG.md"),
  });
}
