/**
 * Which recordings a product may host.
 *
 * The rule is short and has no exceptions, because the products that play
 * music also sell services: public domain, CC0, CC BY and CC BY-SA are
 * hostable; anything NonCommercial or NoDerivatives is not, and neither is a
 * licence nobody can name ("royalty free", "no copyright", "free for personal
 * use"). A public-domain claim must say WHY it holds — the composition and the
 * recording are two different rights, and "Bach is old" covers only one.
 */

/** What a licence family permits a product with paid services to do. */
export type LicenceFamily = "pd" | "cc0" | "by" | "by-sa" | "nc" | "nd" | "unknown";

export type Licence = {
  /**
   * The licence as its source page states it, in any common spelling:
   * "CC BY 4.0", "CC-BY-SA-3.0", "cc-by-nc-4.0", "CC0", "public domain",
   * or the licence URL itself.
   */
  id: string;
  /** Where the licence text lives. Derived from `id` when omitted. */
  url?: string;
  /**
   * Required for public domain: why both the composition and this recording
   * are free ("US government work", "dedicated to the public domain by the
   * performer", "published 1912, term expired").
   */
  basis?: string;
  /** The attribution the licensor asks for, verbatim, when it differs from "composer, performer". */
  attribution?: string;
};

export type ParsedLicence = {
  family: LicenceFamily;
  /** "4.0", "3.0" … ; empty for PD and when the source names no version. */
  version: string;
  /** Short label for a credit line: "CC BY 4.0", "CC0 1.0", "Public domain". */
  label: string;
  /** The canonical deed, or "" when the family is unknown. */
  url: string;
};

export type Hostable = { ok: true; licence: ParsedLicence } | { ok: false; reason: string };

const CC = "https://creativecommons.org/";

/** Read a licence however a source page spells it. */
export function parseLicence(id: string): ParsedLicence {
  const raw = id.trim().toLowerCase();
  const s = raw
    .replace(/^https?:\/\/(www\.)?creativecommons\.org\//, "")
    .replace(/[_\s/]+/g, "-")
    .replace(/-+$/, "");
  const version = (s.match(/(\d\.\d)/) ?? [])[1] ?? "";

  if (/publicdomain-zero|^cc0|cc-zero/.test(s)) {
    const v = version || "1.0";
    return { family: "cc0", version: v, label: `CC0 ${v}`, url: `${CC}publicdomain/zero/${v}/` };
  }
  if (/publicdomain-mark|^pdm?$|^pd-|public-?domain/.test(s)) {
    return {
      family: "pd",
      version: "",
      label: "Public domain",
      url: `${CC}publicdomain/mark/1.0/`,
    };
  }
  const words = new Set(s.split("-"));
  if (words.has("by") || s.startsWith("attribution")) {
    if (words.has("nc") || s.includes("noncommercial"))
      return { family: "nc", version, label: `CC BY-NC ${version}`.trim(), url: "" };
    if (words.has("nd") || s.includes("noderiv"))
      return { family: "nd", version, label: `CC BY-ND ${version}`.trim(), url: "" };
    const sa = words.has("sa") || s.includes("sharealike");
    const label = `CC ${sa ? "BY-SA" : "BY"}${version ? ` ${version}` : ""}`;
    const url = version ? `${CC}licenses/${sa ? "by-sa" : "by"}/${version}/` : "";
    return { family: sa ? "by-sa" : "by", version, label, url };
  }
  return { family: "unknown", version: "", label: id.trim(), url: "" };
}

/**
 * May a product with paid services host this recording?
 *
 * Refuses NC, ND and unknown licences; refuses a CC licence without a version
 * (the deed cannot be linked, and CC 1.0–4.0 differ); refuses a public-domain
 * claim without a `basis`.
 */
export function hostable(licence: Licence): Hostable {
  const p = parseLicence(licence.id);
  switch (p.family) {
    case "nc":
      return {
        ok: false,
        reason: `${p.label}: NonCommercial cannot be hosted beside paid services`,
      };
    case "nd":
      return {
        ok: false,
        reason: `${p.label}: NoDerivatives forbids the re-encoding and fades every file gets`,
      };
    case "unknown":
      return {
        ok: false,
        reason: `"${licence.id}" is not a licence this package can read; only PD, CC0, CC BY and CC BY-SA are hostable`,
      };
    case "pd":
      if (!licence.basis?.trim())
        return {
          ok: false,
          reason: "public domain needs a basis: why the composition AND this recording are free",
        };
      return { ok: true, licence: p };
    case "by":
    case "by-sa":
      if (!p.version && !licence.url)
        return {
          ok: false,
          reason: `${p.label}: name the version (CC BY 3.0 and 4.0 differ) or give the licence URL`,
        };
      return { ok: true, licence: p };
    case "cc0":
      return { ok: true, licence: p };
  }
}

/** The deed to link beside a credit: the track's own URL first, then the canonical one. */
export function licenceUrl(licence: Licence): string {
  return licence.url || parseLicence(licence.id).url;
}

/** Does this licence oblige a credit line? (CC BY and BY-SA do; PD and CC0 do not, though crediting is kind.) */
export function needsAttribution(licence: Licence): boolean {
  const f = parseLicence(licence.id).family;
  return f === "by" || f === "by-sa";
}
