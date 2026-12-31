/**
 * @bitbaum/bip-kit/source — a text and the place its facts are kept.
 *
 * An app has a text (a profile, a product page) and a source (a public GitHub
 * repository, a website, an entry of a register). This says what in the text
 * no longer matches the source, field by field, old beside new, and a person
 * decides. Nothing here writes a text by itself or saves one.
 *
 * Everything named in this file also runs in a browser. Reading and the
 * fingerprint are `@bitbaum/bip-kit/source/server`.
 */
export type {
  Ask,
  ProfileText,
  Proposal,
  Proposed,
  ProposedText,
  ReadAllResult,
  ReadResult,
  SourcePart,
  SourceReading,
  SourceRef,
} from "./types.js";
export { parseSource, sourceAddress, sourceLabel, type Listing } from "./parse.js";
export { partsOf, readableMarkdown, readSource, readSources, type SourceReaders } from "./read.js";
export {
  identifiersIn,
  onlyShown,
  proposalPrompt,
  propose,
  readProposal,
  shownParts,
  weigh,
} from "./propose.js";
export { sameAddress, sourceState, type SourceRecord, type SourceState } from "./state.js";
