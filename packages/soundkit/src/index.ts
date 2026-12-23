/**
 * soundkit — music a product may host, played well.
 *
 * A catalogue as data (what each recording is, who made it, the licence and
 * the page it was read on, mood/genre/region/era/vocals tags), a licence check
 * that refuses NonCommercial and NoDerivatives, a seed of the day so a draw is
 * the same for everyone today, a queue that does not repeat until everything
 * has played, filters through listkit, the credits file generated from the
 * catalogue, a framework-free controller for one audio element, and two decks
 * that blend one piece into the next, by hand or by themselves.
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
  VIBES,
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
  LENGTHS,
  lengthOf,
  instrumentsOf,
  musicSpec,
  cleanSelection,
  isNarrowed,
  selectTracks,
  findTracks,
  allowedBy,
  selectionCounts,
  toggle,
  usedValues,
  type Selection,
} from "./filters.js";
export { parseKey, camelot, keyDistance, type Key } from "./keys.js";
export {
  likeness,
  similarTracks,
  mixCost,
  planMix,
  blendSeconds,
  handBlendSeconds,
  transition,
  equalPower,
  type MixPlanOptions,
  type Transition,
} from "./mix.js";
export {
  createBeat,
  DRUMS,
  GROOVES,
  STEPS,
  grooveHit,
  grooveBass,
  grooveFor,
  stepAt,
  nearestStep,
  tempoFor,
  tapTempo,
  type Beat,
  type BeatEvent,
  type BeatOptions,
  type Drum,
  type Groove,
} from "./beat.js";
export {
  readTouch,
  applyTouch,
  tuneBeat,
  isEmptyTouch,
  TOUCHES,
  type Touch,
  type TouchWords,
  type ReadTouch,
} from "./touch.js";
export {
  createMixer,
  webAudioDeck,
  webStrip,
  type Strip,
  type Band,
  driveCurve,
  EFFECTS,
  type Effect,
  type Mixer,
  type MixerOptions,
  type MixerEvent,
  type DeckState,
  type DeckOutput,
} from "./mixer.js";
export {
  compose,
  checkScore,
  playScore,
  renderScore,
  scoreSeconds,
  toWav,
  FEELINGS,
  VOICES,
  type ComposeOptions,
  type Note,
  type Score,
  type Voice,
} from "./compose.js";
export {
  tasteStore,
  opinions,
  recommender,
  placeFor,
  bestOrder,
  type Taste,
  type TasteStore,
  type HeardBefore,
  type Verdicts,
  type Offer,
  type OfferReason,
  type OfferOptions,
  type Recommender,
} from "./taste.js";
export { withSound, soundDistance, energyOf, waveOf, type Sound, type Sounds } from "./sound.js";
export {
  readWish,
  answerWish,
  wishScore,
  isEmptyWish,
  LEXICON,
  type Wish,
  type Arc,
  type Lexicon,
} from "./ask.js";
export {
  orderSet,
  makeSet,
  playlistStore,
  moveItem,
  setToParams,
  setFromParams,
  artistsOf,
  slug,
  type Playlist,
  type MadeSet,
  type Artist,
} from "./playlist.js";
export { steadyFrame } from "./frame.js";
export { creditBlock, creditsText, type CreditsOptions } from "./credits.js";
export {
  createPlayer,
  type Player,
  type PlayerOptions,
  type PlayerEvent,
  type AudioLike,
  type StorageLike,
} from "./player.js";
export { fft, warp, cloud, resample, even, type TimeMap } from "./dsp.js";
export { hear, keyOf, type Heard } from "./hear.js";
export {
  checkProject,
  projectSeconds,
  withTrack,
  withClip,
  clipOf,
  splitClip,
  moveClip,
  sizeClip,
  doubleClip,
  takes,
  addTrack,
  transpose,
  cutBeats,
  repeatBeats,
  valueAt,
  quantise,
  startHistory,
  did,
  undone,
  redone,
  freshId,
  KNOBS,
  PLAIN,
  INSTRUMENTS,
  NAMES,
  KITS,
  LIMITS,
  type Project,
  type StudioTrack,
  type StudioNote,
  type Clip,
  type SoundClip,
  type Hit,
  type Recipe,
  type Section,
  type Role,
  type Knob,
  type Fx,
  type Move,
  type Instrument,
  type Kit,
  type History,
} from "./project.js";
export { STYLES, STYLE_NAMES, type Style } from "./styles.js";
export {
  remix,
  projectFrom,
  readIdea,
  changeByWords,
  creditsFor,
  type Idea,
  type RemixOptions,
  type Changed,
} from "./remix.js";
export { drumSounds, noiseSound } from "./kit.js";
export {
  makeSound,
  soundKey,
  openStage,
  renderProject,
  sound,
  type Stage,
  type Sounds as StudioSounds,
  type Samples,
} from "./stage.js";
export {
  matcher,
  smoothOrder,
  layerOver,
  clashOf,
  notesApart,
  WEIGHTS,
  type Matcher,
  type Following,
  type Reason,
  type Layer,
} from "./match.js";
export { packHeard, unpackHeard, type PackedHeard } from "./hear.js";
export {
  createStudio,
  layDown,
  addRecording,
  emptyTake,
  thinned,
  type Studio,
  type StudioOptions,
  type StudioState,
  type Take,
} from "./studio.js";
export {
  gridOf,
  evenGrid,
  beatAt,
  secondsAt,
  tempoAt,
  snap,
  jump,
  loopAt,
  inLoop,
  syncRate,
  phaseShift,
  barOf,
  type Grid,
} from "./grid.js";
export {
  CONTROLS,
  isControl,
  readMidi,
  midiSource,
  midiSteps,
  stepsOf,
  midiMap,
  KEYS,
  keyMove,
  keyFor,
  type KeyMap,
  type Control,
  type ControlKind,
  type DeckControl,
  type ControlMove,
  type MidiMessage,
  type MidiMap,
  type Binding,
  type Bindings,
  type Steps,
} from "./controls.js";
export {
  createDeck,
  HOT_CUES,
  SLOWEST,
  FASTEST,
  SYNC_MOST,
  type Deck,
  type DeckNow,
  type DeckOptions,
  type StretchLike,
  type StretchOrder,
} from "./deck.js";
export {
  createDesk,
  WAYS_OVER,
  type Desk,
  type DeskNow,
  type DeskOptions,
  type DeskEvent,
  type Going,
  type WayOver,
} from "./desk.js";
