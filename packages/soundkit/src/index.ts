/**
 * soundkit — music a product may host, played well.
 *
 * A catalogue as data (what each recording is, who made it, the licence and
 * the page it was read on, mood/genre/region/era/vocals tags), a licence check
 * that refuses NonCommercial and NoDerivatives, a seed of the day so a draw is
 * the same for everyone today, a queue that does not repeat until everything
 * has played, filters through listkit, the credits file generated from the
 * catalogue, and a framework-free controller for one audio element.
 *
 * What it leaves to the app: buttons, words, layout, and the odds (the hour,
 * the weather, the page on screen).
 */
export {
  parseLicence,
  hostable,
  licenceUrl,
  needsAttribution,
  type Licence,
  type LicenceFamily,
  type ParsedLicence,
  type Hostable,
} from "./licence.js";
export {
  checkCatalogue,
  defineCatalogue,
  trackById,
  byline,
  REGIONS,
  ERAS,
  type Catalogue,
  type Track,
  type Problem,
} from "./catalogue.js";
export { seeded, dayNumber, drawSeed, weightedIndex, dailyOrder } from "./order.js";
export {
  initialQueue,
  draw,
  following,
  next,
  pick,
  surprise,
  begin,
  hide,
  unhide,
  like,
  PLAYED_LIMIT,
  LIKED_WEIGHT,
  type QueueState,
  type DrawOptions,
} from "./queue.js";
export {
  FACETS,
  musicSpec,
  cleanSelection,
  isNarrowed,
  selectTracks,
  allowedBy,
  selectionCounts,
  toggle,
  usedValues,
  type Selection,
} from "./filters.js";
export { creditBlock, creditsText, type CreditsOptions } from "./credits.js";
export {
  createPlayer,
  type Player,
  type PlayerOptions,
  type PlayerEvent,
  type AudioLike,
  type StorageLike,
} from "./player.js";
