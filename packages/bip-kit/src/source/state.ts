/** What is remembered about a profile and its source. */
export interface SourceRecord {
  sourceUrl: string;
  /** Of the text when somebody last said the profile matches it. */
  confirmedFingerprint: string | null;
  confirmedAt: string | null;
  /** Of the text when it was last read. */
  readFingerprint: string | null;
}

export type SourceState =
  /** Nobody has compared the profile with this source yet. */
  | { state: "unconfirmed" }
  | { state: "confirmed"; at: string }
  /** The source was read again since, and says something else. */
  | { state: "changed"; at: string };

/** Where the profile stands. A record of another source says nothing about this one. Pure. */
export function sourceState(record: SourceRecord | null, sourceUrl: string): SourceState {
  if (
    !record?.confirmedAt ||
    !record.confirmedFingerprint ||
    !sameAddress(record.sourceUrl, sourceUrl)
  ) {
    return { state: "unconfirmed" };
  }
  const changed =
    record.readFingerprint !== null && record.readFingerprint !== record.confirmedFingerprint;
  return { state: changed ? "changed" : "confirmed", at: record.confirmedAt };
}

export function sameAddress(a: string, b: string): boolean {
  const plain = (url: string) => url.trim().replace(/\/+$/, "");
  return plain(a) === plain(b);
}
