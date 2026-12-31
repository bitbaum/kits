import type { SourceRef } from "./types.js";

/** A register whose pages are read as data: `https://host/<path>/<slug>`. */
export interface Listing {
  name: string;
  origin: string;
  path: string;
}

const GITHUB_HOSTS = new Set(["github.com", "www.github.com"]);
const REPO_PART = /^[A-Za-z0-9_.-]+$/;

function segments(url: URL): string[] {
  return url.pathname.split("/").filter(Boolean);
}

/** What kind of source an address is, or null when it is no web address. Pure. */
export function parseSource(raw: string, listings: readonly Listing[] = []): SourceRef | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) {
    return null;
  }

  const parts = segments(url);
  if (GITHUB_HOSTS.has(url.hostname) && parts.length >= 2) {
    const owner = parts[0];
    const name = parts[1].replace(/\.git$/, "");
    const isName = (part: string) => REPO_PART.test(part) && !/^\.+$/.test(part);
    if (isName(owner) && isName(name)) {
      const repo = `${owner}/${name}`;
      return { kind: "github", url: `https://github.com/${repo}`, repo };
    }
  }

  for (const listing of listings) {
    const base = segments(new URL(listing.path, listing.origin));
    const slug = parts[base.length];
    const isEntry =
      url.origin === new URL(listing.origin).origin &&
      parts.length === base.length + 1 &&
      base.every((part, i) => part === parts[i]) &&
      REPO_PART.test(slug);
    if (isEntry) {
      const clean = new URL(`/${parts.join("/")}`, url.origin);
      return { kind: "listing", url: clean.href, listing: listing.name, slug };
    }
  }

  return { kind: "website", url: url.href };
}

/** What a reader is told the link is. */
export function sourceLabel(ref: SourceRef): string {
  switch (ref.kind) {
    case "github":
      return "GitHub repository";
    case "listing":
      return `${ref.listing} project`;
    case "website":
      return "Website";
  }
}

/** The address as a person reads it: no scheme, no trailing slash. */
export function sourceAddress(ref: SourceRef): string {
  return ref.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}
