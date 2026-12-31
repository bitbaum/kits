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
  tracksCalled,
  allowedBy,
  selectionCounts,
  toggle,
  usedValues,
  type Selection,
} from "./filters.js";
export {
  mapMp3,
  mp3Seconds,
  packMp3,
  unpackMp3,
  cutMp3,
  mp3Of,
  type Mp3Map,
  type Mp3Cut,
} from "./mp3.js";
export {
  parseKey,
  camelot,
  keyDistance,
  noteName,
  writtenKey,
  keyCalled,
  inKey,
  intoKey,
  type Key,
} from "./keys.js";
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
  inThree,
  grooveBass,
  grooveFor,
  anotherGroove,
  stepAt,
  nearestStep,
  tempoFor,
  GIVES,
  tapTempo,
  type Beat,
  type BeatEvent,
  type BeatOptions,
  type Drum,
  type Groove,
  evenGroove,
  kitFor,
  fuller,
  joins,
  TICKS,
  BEAT_LEVEL,
} from "./beat.js";
export {
  planUnder,
  rootsOf,
  trustIn,
  type Cue,
  type Part as UnderPart,
  type UnderPlan,
  type UnderWhy,
} from "./under.js";
export { folded } from "./letters.js";
export {
  readTouch,
  applyTouch,
  applyTouchToDeck,
  settled,
  tuneBeat,
  isEmptyTouch,
  laid,
  touchOf,
  TOUCHES,
  type Touch,
  type TouchGrade,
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
  MOTIONS,
  type Motion,
  type Effect,
  type Mixer,
  type MixerOptions,
  type MixerEvent,
  type DeckState,
  type DeckOutput,
} from "./mixer.js";
export {
  chordName,
  chordsHeard,
  habitsOf,
  learnFrom,
  onCircle,
  standsOut,
  TRAIT_NAMES,
  waysOf,
  type Habits,
  type Spot,
  type Standing,
  type Trait,
  type Ways,
} from "./habits.js";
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
  leftBy,
  restDays,
  SOON,
  WORN,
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
export { steerIn, steered, steerOnward, furtherThan, type Steer } from "./steer.js";
export {
  withSound,
  soundDistance,
  energyOf,
  beatIn,
  hasDrums,
  keyOfTrack,
  waveOf,
  type Sound,
  type Sounds,
} from "./sound.js";
export { drumsAt, drumsOf, drumShare, SPLIT_PART, SPLIT_REACH, SPLIT_STEP } from "./split.js";
export {
  readWish,
  answerWish,
  wishScore,
  hasBeat,
  isEmptyWish,
  isForSleep,
  type Answer,
  LEXICON,
  GRAMMAR,
  type Wish,
  type Arc,
  type Lexicon,
  type Grammar,
} from "./ask.js";
export {
  orderSet,
  makeSet,
  playlistStore,
  moveItem,
  setToParams,
  setFromParams,
  dedicationToHash,
  dedicationFromHash,
  type Dedication,
  artistsOf,
  slug,
  type Playlist,
  type MadeSet,
  type Artist,
} from "./playlist.js";
export { atlasOf, listenInAt, FEELING_RING, type Atlas, type Place, type Sector } from "./atlas.js";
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
export {
  measure,
  packRim,
  scaleOf,
  soundOf,
  unpackRim,
  type Measured,
  type Scale,
} from "./measure.js";
export { ofMine, type OfMine } from "./mine.js";
export { nameOfFile, readTags, type ReadBytes, type Tags } from "./tags.js";
export { clearKey, hear, keyOf, keysOf, trustOf, type Heard, type TuneNote } from "./hear.js";
export { tuneOf, packTune, unpackTune } from "./tune.js";
export { pulseOf, EVEN, type Pulse } from "./pulse.js";
export {
  fitOver,
  beatsOf,
  comesAs,
  isSoft,
  notesOf,
  notesScore,
  rubOf,
  AGREE,
  AS_IT_IS,
  LOCKS,
  RUBS,
  SOFT,
  type BeatFit,
  type Comes,
  type Fit,
  type FitOptions,
  type Made,
  type NotesFit,
  type PlayingNow,
  type RoomFit,
  type Side,
  type Time,
} from "./fit.js";
export {
  followersOf,
  partnersFor,
  crossing,
  kinOf,
  KIN_LEAST,
  partnerOf,
  type Partner,
  type PartnerKind,
  type PartnerOptions,
} from "./partners.js";
export {
  readSay,
  answerFind,
  ADDS,
  ASKS,
  BESIDES,
  INSTEADS,
  OFFERS,
  POINTS,
  TURNS,
  type Find,
  type Say,
  type SayOptions,
  type Than,
} from "./say.js";
export {
  LANGS,
  langFrom,
  langOf,
  hasWords,
  writtenBy,
  bare,
  saidIn,
  lexiconFor,
  type Lang,
  type Said,
} from "./said.js";
export { commandIn, type Command } from "./command.js";
export { endingIn, SLEEPY, type Ending } from "./ending.js";
export { RESTFUL, restOf, suddenOf } from "./rest.js";
export { chapterAt, chaptersOf, dropsOf, type Chapter, type ChapterKind } from "./chapters.js";
export { asGift, giftIn, type GiftAsk } from "./gift.js";
export {
  BAR_STEPS,
  barBeatOf,
  barFit,
  barKind,
  barsAlike,
  floorOf,
  packBarBeat,
  unpackBarBeat,
  type BarBeat,
  type BarKind,
} from "./barbeat.js";
export { placeOf, type Known, type Moment } from "./places.js";
export { createRiser, strikes, type Climb, type Riser } from "./riser.js";
export { moveIn, stepsIn, type DeckMove, type Length, type Step } from "./moves.js";
export { earFrom, type Ear, type EarNumbers } from "./ear.js";
export { plainly, insteadIn, type Plain, type PlainOptions } from "./plainly.js";
export { degreeIn, type Degree, type DegreeOptions } from "./degree.js";
export {
  onwardIn,
  onwardWords,
  further,
  moveOnward,
  sayOnward,
  type Done,
  type Onward,
} from "./onward.js";
export { PADS, TAP, createPads, type Held, type Pad, type Pads, type PadsOptions } from "./pads.js";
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
export { STYLES, STYLE_NAMES, byHand, type Style } from "./styles.js";
export { handsOf } from "./cover.js";
export {
  mannerAfter,
  readBrief,
  readVersion,
  type Brief,
  type BriefOptions,
  type Version,
  aimOf,
  type Aim,
} from "./brief.js";
export { readIdea, styleFor, type Idea } from "./idea.js";
export { remix, projectFrom, creditsFor, mannersFor, nextTake, retaken, takesOf } from "./remix.js";
export type { RemixOptions, Retake } from "./writing.js";
export { changeByWords, SOUND_WORDS, type Changed, type Did } from "./change.js";
export { bendOf, bent, type Bend } from "./bend.js";
export {
  fullness,
  sectionAt,
  soundingIn,
  withHit,
  withNote,
  type Put,
  type Sounding,
} from "./wheel.js";
export { drumSounds, noiseSound } from "./kit.js";
export {
  makeSound,
  takesFrom,
  soundsInTime,
  soundKey,
  openStage,
  renderAlong,
  renderProject,
  soundsFor,
  type Part,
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
  evened,
  isEven,
  keepsTime,
  KNOWN,
  beatAt,
  secondsAt,
  tempoAt,
  snap,
  jump,
  loopAt,
  inLoop,
  syncRate,
  phaseShift,
  phaseOff,
  nextBar,
  timesOf,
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
  SYNC_REAL,
  type Deck,
  type DeckNow,
  type DeckOptions,
  type Leader,
  type StretchLike,
  type StretchOrder,
} from "./deck.js";
export { createRecord, RECORD, RECORD_AHEAD, type RecordNode } from "./record-node.js";
export { soundBreaks, soundCount, STEADY_LOOK, STEADY_MOST, type SoundCount } from "./steady.js";
export type { HandNow, HandOrder } from "./record.js";
export {
  createDesk,
  WAYS_OVER,
  type Desk,
  type DeskNow,
  type DeskOptions,
  type DeskEvent,
  type Going,
  type GoHow,
  type Building,
  type WayOver,
} from "./desk.js";
export {
  PLAY,
  aimAfter,
  chooseNext,
  djPlan,
  howOver,
  inStep,
  leaveAt,
  touchFor,
  tricksFor,
  wayCase,
  wayOver,
  waysFor,
  waysOver,
  type DjTrick,
  type WayCase,
  type WayOffer,
  type DjBecause,
  type DjChoice,
  type DjFeel,
  type DjLeave,
  type DjOptions,
  type DjPlan,
  type DjTouch,
  type DjWay,
  type DjWayWhy,
} from "./dj.js";
export {
  ARRIVED,
  STRIDE,
  hasArrived,
  headingBy,
  headingFor,
  wayThere,
  type Heading,
} from "./heading.js";
export {
  NIGHT,
  nightIn,
  planNight,
  type Night,
  type NightBrief,
  type NightOptions,
  type NightShape,
  type NightStop,
} from "./night.js";
export {
  asksDj,
  isQuestion,
  isYes,
  plainlyPut,
  whoMixes,
  type AsksDj,
  type WhoMixes,
} from "./talk.js";
export {
  catchUp,
  cleanRoom,
  clockApart,
  roomOf,
  ROOM_PIECES,
  whereabouts,
  type CatchUp,
  type Listening,
  type Room,
  type Whereabouts,
} from "./together.js";
