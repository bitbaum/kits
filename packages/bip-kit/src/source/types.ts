/**
 * Keeping a written profile true to the place it describes: read the source,
 * say what in the text no longer matches, remember what was read.
 *
 * This folder knows nothing of the app around it: no database, no framework,
 * no model provider. The app hands in how a website is fetched and which model
 * is asked. Written in OrangeCat for its project pages (2026-12-31) and moved
 * here unchanged, so that a second product does not write it again.
 */

/** Where a profile's facts come from. */
export type SourceRef =
  | { kind: "github"; url: string; repo: string }
  /** A page of a register that also answers as data (Loki's project pages). */
  | { kind: "listing"; url: string; listing: string; slug: string }
  | { kind: "website"; url: string };

/**
 * A part of what was read that a reader would name: the README, the
 * repository's own description, a website. A change is traced to one of them.
 */
export interface SourcePart {
  /** The part in a few words, as it is said to a person: "the repository's README". */
  what: string;
  text: string;
}

/** What was read, as plain text. */
export interface SourceReading {
  ref: SourceRef;
  /** All of it as one text: what the fingerprint is taken of. */
  text: string;
  /** The same in its parts. Without them the whole text is one part. */
  parts?: SourcePart[];
}

export type ReadResult =
  | { ok: true; reading: SourceReading }
  /** `message` is said to a person. */
  | { ok: false; message: string };

/** One text of the profile that may be compared with the source. */
export interface ProfileText {
  name: string;
  label: string;
  /** What belongs in this field, for the model. */
  about: string;
  maxLength: number;
  /** What the profile says now; '' when it says nothing. */
  current: string;
}

/**
 * A proposed text. Everything in it that a person is shown is either the
 * proposal itself, words found in the source, words of their own text, or
 * made by code. A model's remarks about its own work never travel: one read
 * "Description contains facts not in source_text." under a proposal (seen
 * 2026-12-31), which is a note for the program, not for a reader.
 */
export interface ProposedText {
  name: string;
  label: string;
  current: string;
  proposed: string;
  /** The part of the source it comes from, in a few words. Worked out by code. */
  from: string;
  /** Words of that part, only when they were found in it. */
  quote: string | null;
  /** Sentences of the current text the proposal no longer says. Empty when it keeps them all. */
  drops: string[];
}

export interface Proposal {
  changes: ProposedText[];
  /**
   * Labels of proposals left out: too long, saying something the source does
   * not show, or dropping most of what the profile says.
   */
  leftOut: string[];
}

/**
 * The app's own model call. It is handed the question and answers the model's
 * reply: its text, or the JSON already parsed. Null when no model answered.
 */
export type Ask = (question: { system: string; user: string }) => Promise<unknown>;

/** What `propose` answers. */
export type Proposed =
  | ({ ok: true } & Proposal)
  /** `no-answer`: no model answered. `not-an-answer`: one did, and it was no proposal. */
  | { ok: false; reason: "no-answer" | "not-an-answer" };

/** One or two sources read as one: the union is the facts. */
export type ReadAllResult =
  | {
      ok: true;
      /** Everything that answered. */
      reading: SourceReading;
      /** The first source by itself, as it was read before a second one was added. */
      alone: SourceReading;
      /** What was read, and what did not answer. */
      read: SourceRef[];
      notRead: SourceRef[];
    }
  | { ok: false; message: string };
