# Changelog

## 0.46.0 — 2026-12-31

**A set that goes somewhere.** "A little more techno", said while a set plays, used
to mean the next record. Now it is a place the set walks to.

- **A heading** (`headingFor`, `headingBy`). From a wish ("techno", "like Satie",
  "something calm") or from a steer ("darker", "much calmer") comes a `Heading`: for
  every piece how near it is to that place, 0 to 1, by whether it answers the wish,
  then by what kind of music it is, then by how it sounds. A piece that does not
  answer the wish is never quite there (0.8 at most). `by: 0.5` is "a little": half
  of what is left from the record that plays.
- **The DJ takes steps** (`DjOptions.heading`, `DjChoice.nears`). `chooseNext` likes
  a record that is a stride nearer (a quarter of the way) and likes a leap no better
  than a stride; beyond a stride and a half the leap pays. On the way every record
  is a step, taken over a seam that holds where there is one, and the set may leave
  its kind of music for it. Once there, it stays. Everything else it weighs is as it
  was: how well two records follow, a jolt in how awake it is, a record bent out of
  its speed. Without a heading nothing changes.
- **The way there** (`wayThere`, `hasArrived`): the records the DJ would play until
  it has arrived, to show somebody before it happens. On Klangy's catalogue of 205,
  from Satie's first Gymnopédie to techno is three records, through a piano piece
  called ambient and an electronic one without a hard beat; no record is bent by
  more than 6% and no step in how awake it is exceeds 0.2.
- `followersOf`: every piece that may follow one, each as well as it would. A set
  that is going somewhere looks at all of them and not at the dozen that fit best.

## 0.45.0 — 2026-12-31

**For a page in a language without word lists: Russian, Japanese, Chinese.**

- **A key is called by its name there.** `keyCalled` knew English, German, French,
  Spanish and Portuguese, and gave a page in any other language the English name.
  Now "ля минор", "ми-бемоль мажор", "イ短調", "変ホ長調", "A小调", "降E大调".
- **What such a page offers to press is understood** (`writtenBy`, `hasWords`). The
  word lists that read a sentence are still five languages (`LANGS`). A page in
  another one hands over its own messages, English to its language, and gets a
  function that reads "дождливая ночь" as the "a rainy night" it was written as. What
  the page did not write comes back unchanged, for a model to read.

## 0.44.0 — 2026-12-31

**What a play says depends on when it was left, and on whether anybody listened.**
Three things from reading what large services have counted.

- **A leaving counts by when it happened** (`leftBy`). Until now only an early
  leaving counted against a piece, and a late one not at all: the wrong way round.
  About a quarter of all plays are skipped within five seconds and half before the
  end (Lamere 2014; Montecchio et al., PLOS ONE 2020), so leaving in the first half
  minute (`SOON`) says "not this, not now" and counts 0.3; after a real listen it
  counts fully; where more than half was heard, half. `HeardBefore.left` is a sum
  of those and no longer a whole number; what was kept before reads as it was.
- **What ran beside sleep is not remembered.** `TasteStore.played` takes `aside`:
  a piece that played to its end while somebody fell asleep is not a piece they
  love.
- **A piece that was heard a dozen times rests.** On one streaming service
  listening on rose with each hearing of a new track up to about twelve, and fell
  after (Sguerra et al., RecSys 2022). In `offers` a piece heard fewer than five
  times is news again after two days, up to twelve times (`WORN`) after six as
  before, and from then on after three weeks (`restDays`).

**And the DJ moves a record's notes by one semitone at most** (`NOTES_MOST`; it was
three). In 1,557 recorded DJ mixes 2.5 plays in 100 were moved to another key at all
(Kim et al., ISMIR 2020). Counted on sets the DJ plays by itself (592 changes): before,
22 of 434 changes with two records sounding were moved, 8 of them by three semitones;
now 20 of 428, none by more than one. Where one semitone is not enough, `chooseNext`
takes another record. `FitOptions.most` still lets a hand ask for more.

## 0.43.0 — 2026-12-31

**The DJ does what real mixes show: it bends records less, and repeats the plain way over.**
Both follow from reading what has been measured, and both were counted on sets the
DJ plays by itself from 74 records with a steady beat (592 changes).

- **Less bending.** In 1,557 recorded DJ mixes, 86 plays in 100 were within 5% of the
  record's own speed (Kim et al., ISMIR 2020). `chooseNext` had 74 in 100 there. A record
  made faster or slower now pays from 3% on, twice as much as before, and it is 86 in
  100 (99.8 within 10%). A few more changes come one after the other instead of in step
  (149 of 592, before 127).
- **By the book the plain way is gone again.** `waysOver` took a half off any way that
  was gone last, so a set by the book went swap, filter, swap, filter. A surprise pleases
  where the listener felt sure of what was coming (Cheung et al., Current Biology 2019;
  untested on records): now the same way is gone up to three times (`RUN`), and then
  another one is due. A set that plays around (`play` from 0.4) goes no way twice, as
  before. `waysFor` reads the last three ways.

## 0.42.1 — 2026-12-31

**A steady beat with drums in it is not music to fall asleep to.** `restOf`
counted a beat only by how hard its strokes are, so drum and bass with soft
drums passed for restful (one such record was among the 24 restful ones of 185).
A beat that is counted (`steady`) and has drums in it (`Sound.drums`) now takes
up to 0.35 away, in full from a drum share of 0.4: listeners rate music with a
clearer pulse as keeping awake (Kirk et al. 2025). Music without a counted beat,
and a beat without drums, are rated as before.

## 0.42.0 — 2026-12-31

**A record comes in on the first bar of one of its own phrases, and breaks
loose as the other one is gone.** `fitOver` chose where the new record begins
among all its bars, by how loud it is there and how its notes stand to the
other's. Of 37 pairs of beat records that the DJ lays over each other, the new
one began on the first bar of one of its eight-bar phrases in 16: in the others
its own changes fell into the middle of the other one's phrases, which is heard
as chance. A record with chapters (`chaptersOf`) now begins only on such a bar,
and not in its way out: 37 of 37.

New option `beats`: how long the way over lasts. With it a place counts for
more where a full part of the new record begins on the very beat the way over
ends on, most where it breaks loose there; what leads up to it has to be there,
no break of its own may lie on the way, and a place that would leave it alone
in a break or in its way in counts for less. `Fit.lands` says what was hit:
`"drop"`, `"full"` or `null`. On the same pairs it lands in 8 of 37 (before:
none, and nothing aimed), and in 36 of 37 the new record is in a full part when
it is left alone.

Music without a steady beat has no chapters, and for it nothing changes.

## 0.41.2 — 2026-12-31

**The player keeps a jump that is asked for before the file is there.**
`seek()` right after `pick()` or `next()` was lost: the place was only looked at
when the file was asked for, and by then nobody had named one. So "play this
record from its second chapter" began at the beginning unless the record was
playing already. Now the place is taken when the file's length is known,
whoever named it and whenever.

## 0.41.1 — 2026-12-31

**Listening together: a skip is heard at once.** `catchUp` took a listener in
the middle of a piece for one who is "a moment behind at the seam" whenever
somebody had just skipped to the next piece, and left them there for the first
seconds of it. Being a moment apart now counts only where it can be true: in the
last seconds of the one piece and the first of the other. `Whereabouts` says how
long the piece before is (`beforeSeconds`).

## 0.41.0 — 2026-12-31

**Listening together.** `together.ts`: what a room of listeners agrees on, and
where its music is at any moment. Nothing in it knows a network.

- A `Room` is five values: the pieces, which of them played, from which
  second, since when by a clock all share, and whether it plays.
  `whereabouts(room, seconds, now)` is where that is now. Every listener works
  it out alone, so nobody has to tell the others that a piece has ended.
- `catchUp(where, mine)` is what one listener has to do to be there (another
  piece, another second, play or stand still), or null. Up to 0.6 seconds apart
  is there. So is a moment ahead or behind where one piece ends and the next
  begins: a recording is seldom as long to the second as its catalogue says.
- `roomOf(ids, mine, now, was)`: one listener did something, and what they hear
  is the room from now. A piece that was not in the room is put in after the
  one that played.
- `clockApart(sent, theirs, received)` sets a listener's clock by one answer.
- `cleanRoom(value)` for whoever keeps rooms and must not trust what arrives.

## 0.40.0 — 2026-12-31

**A playlist for somebody.** `giftIn` reads from a sentence that it is a
present ("for my friend Anna", "für meine Mutter", "pour mon frère", "for
her"), for whom, and what is left to say how it should sound; `asGift` makes
the wish of it.

- Whom it is for is not what it should sound like. "For my friend Anna" used
  to look for a performer called Anna.
- The occasion says why, not how. "A heartfelt New Year message" used to be
  read as a New Year's party: house, techno, drum and bass.
- Where no mood is named, a present is warm (tender, serene); where a word of
  warmth is said, it is tender whatever else it is.
- Only what is sure is a present: a bare name after "for" is not ("something
  for Berghain", "Für Elise", "music for airports").

## 0.39.0 — 2026-12-31

**The chapters of a record.** `chaptersOf` reads from what was heard of a
record with a steady beat how it is built: where it is still coming in, where
it plays full, where it takes most of itself away in the middle, where it
goes, eight bars at a time, and where it breaks loose (`drop`, `dropsOf`).
`chapterAt` says which one plays at a second. A DJ reads the same off the
picture of a record before playing it. Nothing is said of music without a
steady beat. On Klangy's 54 records with one, 53 have more than one chapter;
the one that has not plays full from its first bar to its last.

**A few words with a playlist.** `dedicationToHash` and `dedicationFromHash`
carry for whom a playlist is, from whom and what is said with it in the part
of a link after `#`, which no server is sent: what one person writes to
another is not in anybody's logs. Tidied and cut to length both ways; plain
text, for the page to escape.

## 0.38.1 — 2026-12-31

- A beat grid is often a sixteenth or an eighth off the drum it was found
  from. `barBeatOf` now turns the pattern to where the drums fall, so that what
  is kept can be shown as it sounds: the bass drum of a techno record on the
  four beats, not between them. `barKind` and `floorOf` read both the same.

## 0.38.0 — 2026-12-31

**The drums of a bar.** A new measurement, and the first one that says how a
record moves and not only how fast: where in the sixteen steps of its bar the
low drum strikes, where the snare, where the high ones (`barBeatOf`, kept as 48
characters in `sound.bar`).

- `barKind`: four on the floor, a backbeat, half time, or none of these;
  `floorOf`: how much the low drum stands on all four beats, 0 to 1. Both read
  the same whichever beat the bar is taken to begin on, and with a grid a
  sixteenth off.
- Measured on Klangy's 52 records that run on a grid: house 0.62 and 0.73,
  six of eight techno records "four", nine of ten drum and bass records 0 (the
  tenth is four on the floor at 120 whatever it is called), seven of nine
  dubstep records below 0.05. What did not work, and is not in here: comparing
  whole patterns step by step. Two techno records came out no more alike than
  a techno and a dubstep record (median 0.62 against 0.64).
- `chooseNext` pays for a bar that moves otherwise (as much as an energy step
  of a fifth too many), and says "bar" first among its reasons where both
  stand on the floor. A record that was never measured is neither helped nor
  held back. Free to roam from a techno record, the set now plays six records
  that stand on the floor before its first half-time one; it was three.

## 0.37.0 — 2026-12-28

**A going-over waits while everything is paused.** In Klangy, pausing in the
middle of a transition let the transition run on with nobody hearing it, and
pressing play left both records playing on top of each other for good.

- `desk.hold()`: everything stands still, and a going-over waits where it is.
  It goes on from there by itself as soon as a record plays again
  (`desk.release()` says so by hand).

## 0.36.0 — 2026-12-28

**By the book, unless asked.** Heard in Klangy: "when the DJ is playing around
with effects it is way too random and makes things worse… these should make
sense, be deliberate, have reasons behind them, not overdo them, be done with
taste."

- `PLAY` is 0: without a word from whoever listens, nothing is done to a
  record, and a way over is one nobody notices.
- By the book only three ways are gone: the basses change hands, the old one
  sinks away, and two clocks part in an echo (or melt, or end). A build-up
  asks for `play` 0.3, a cut or drums-then-music for 0.4, a brake for 0.5, a
  spin-back for 0.6 (`least` in `ways.ts`).
- `tricksFor` does one thing in a whole record when a set is playful (0.4): at
  the place where the record gets quieter by the most, its last stroke rings.
  Only wild (0.75) is it more, and then never in two phrases that follow each
  other. A turn of loudness has to be 3 dB, not 2.

## 0.35.0 — 2026-12-28

**A set stays with its kind, and takes small steps.** Played by itself from a
techno record, the DJ changed the kind of music four times in ten records and
jolted the room three times: every fourth record was dubstep or drum and bass.

- Staying with the kind of music that plays is now the rule, as long as there
  is any of it: `keep: false` lets a set roam, and a surprise (`aim: "turns"`)
  may always. Going back to a kind the set was in one of its last three records
  is not a change (`crosses` stays empty).
- A step in how awake the next record is beyond 0.15 is paid for, and so is a
  record that would have to run more than 6% faster or slower. A set still
  breathes, in steps of a tenth and not a fifth.
- Measured on Klangy's 185 pieces, ten records from one techno record: 4 changes
  of kind and 3 jolts before, 1 and 1 now; from a drum and bass record 2 and 3
  before, 1 and 0 now.

## 0.34.0 — 2026-12-28

**A DJ that has more than one idea.** There were eight ways from one record to
the next, chosen by a few lines of code; a set breathed whether one wanted it to
or not; and techno became dubstep without a word.

- `ways.ts`: the ways over as one table, eleven of them. Each says what it
  needs, what speaks for it, and for what kind of change. `waysFor` lists all
  that can be gone, the best first; `wayOver` takes the first, as before.
- Three new ways, which `desk.go` carries out. `stems`: the drums change hands
  on the bar and the music half way, so there are never two drummers and never
  two harmonies. `chase`: for two bars it is the one on this beat and the other
  on the next. `brake`: the old record runs down like one whose power is cut,
  and the new one begins in the silence.
- `DjOptions.play`, 0 to 1: how much is done for the fun of it. `tricksFor`
  says what to do to a record while it plays, and where: only at places where
  its loudness turns, or where nothing has changed for sixteen bars.
- `DjOptions.level` holds the room at one level; `keep` keeps to the kind of
  music that plays. `DjChoice.crosses` and `crossing(a, b)` name a change of
  kind, so that an app can say it before it happens.
- `DjPlan.ways`: other ways to the same record.
- `asksDj(text, lang)`: whether the DJ is asked about its own work ("why?",
  "what was that?", "what comes next?"), in five languages, so that an app can
  answer from the plan itself.

## 0.33.0 — 2026-12-28

**What kind of music a piece is counts before whether its notes agree.** A duduk
improvisation was offered as a tune over drum and bass, because its notes agreed
and nothing asked what it is.

- `kinOf(a, b)`: how near two pieces are in what they are, 0–1: the kind of music
  most, then what plays it, then when it is from. Ambient stands between the
  families. Of somebody's own file, how alike they sound stands in for it.
- `partnersFor` and `partnerOf` weigh every offer beside a piece by it, and below
  `KIN_LEAST` a piece is not offered beside another at all. A beat under a still
  piece is the one thing that need not be of its kind.
- The turn nobody expects is now one that can be followed: another kind of music
  that has something in common, not the piece furthest away in every way.
- `PartnerOptions.kin`: another catalogue says it its own way.

## 0.32.0 — 2026-12-28

Sound that does not break.

- New: `soundCount(context)` reads what a browser counts about its own sound, and
  `soundBreaks(before, now)` says whether it is breaking up: more than two in a hundred of it
  missing. Measured on a busy laptop: two records in step with speed and pitch apart lost 8 to
  25 in a hundred of their sound; the same two as real records run, the pitch going with the
  speed, lost 0.1. So a page that sees breaks calls `setKeylock(false)`.
- `deck.sync(other, bars, most)` takes how far a record may be sped up or slowed down to follow.
  Without key lock that is `SYNC_REAL`, eight in a hundred, and nobody is drawn along beat by
  beat: a record whose pitch goes with its speed is another piece at 15 in a hundred.
- Fixed: a record that is to give only its drums came in whole, as it was recorded, wherever
  its drums were not taken out yet. It is silent there now.

## 0.31.0 — 2026-12-28

A whole set for a place and an hour, and what somebody says to a DJ.

- New: `planNight(catalogue, words, { matcher, minutes, shape })` plans "an hour-long DJ set
  for a techno club": which records, in which order, how long each stays, how one goes into
  the next and why. Its shape is one of `opens`, `peaks`, `closes` and `night`. `nightIn`
  tells whether a sentence asks for a set, in five languages.
- New: `whoMixes` ("you do it", "let me mix"), `isYes`, `isQuestion`, and `plainlyPut`, which
  takes the courtesy off a wish ("could you play …, please?").
- New words for places: a bunker, a rooftop, a beach bar, a gallery, a sound system, and
  a few clubs everybody knows.
- `leaveAt` takes `stay`: how long a record is to be heard.

## 0.30.0 — 2026-12-28

The head of a DJ, and its reasons.

- New: `djPlan(track, heard, pool, { matcher, before })` decides what comes next, where to
  leave the record that plays, how to go over and which effect to use on the way, and gives
  the reason for each of them, and what it does to whoever listens (`lifts`, `rests`,
  `flows`, `turns`).
- New: its parts by themselves: `aimAfter` (where a set wants to go after what was heard),
  `chooseNext`, `wayOver`, `leaveAt`, `touchFor`, and `howOver` for a record somebody chose.

## 0.29.0 — 2026-12-28

Drums that fit the recording they are laid under.

- New: `planUnder(track, heard)` decides which drums, how fast, where they come in, how many
  of them play where, how loud, and on what note their bass stands, and says why
  (`UnderPlan.why`). `beat.setGuide` lets the drum machine ask it at every step.
- New: `Heard.trust` says along a recording where its beats are surely known, and
  `Heard.thirds` that each beat is counted in threes. `trustOf` measures only these again.
- Changed: the drum machine plays the kits of `drumSounds`, one for each groove, in place of
  bare oscillators; no two strokes in a row are alike, and soft ones are duller.
- Changed: every groove was measured again as it leaves the page. Under a piano they
  came out 8 dB louder than it, and are now behind it.
- New: `setFull`, `setRoom`, `setDirt` and `setThirds` on the drum machine.

## 0.28.0 — 2026-12-28

Music to fall asleep to does not wake.

- New: `suddenOf(data, rate)` measures how far the sounds of a recording stand out from what
  was there before, and how fast they come: that, more than loudness or tempo, is what wakes
  people. Kept as `Sound.sudden`.
- New: `restOf(track)`, 0 to 1: how well one can fall asleep to it. Sudden sounds count most,
  then a beat, a growing loudness, a voice, much that happens, and glare. `RESTFUL` is where
  it begins.
- Changed: a wish for sleep (`isForSleep`) is answered by that, in the five languages. What
  wakes is left out, the set begins with its liveliest piece and ends with its stillest, and
  it is rather short than filled up with something that wakes. Somebody who names a composer
  or an instrument still gets them.

## 0.27.0 — 2026-12-28

What cannot sound together is no longer laid over each other.

- Changed: `fitOver` says what of the new record is heard (`Fit.comes`): all of it, only its
  drums, in front, quietly below, or `after`. Two clocks at once and two full harmonies at
  once were noise, whatever their notes said. How loud each is comes from how loud both are
  over the next seconds. `fitOver` takes `drums` with each record in place of `apart`.
- Changed: `partnersFor` offers `beat`, `ground`, `tune`, `step`, `next` and `turn`, each
  with what `comes` of it. Three that sound alike are one offer, and only what keeps time
  is offered as a beat (`beatIn`).
- New: `desk.go(deck, { apart: true })`: the old record has gone when the new one begins.
- New: a deck can be synced to the drum machine: somebody's playing is drawn along its beat.
  `tempoFor(groove, tempo, GIVES)` finds a tempo both can keep.
- New: beats in three, for waltzes and nocturnes: `beat.setMetre(3)`, `inThree`.
- New: "dubstep version of Für Elise à la Burial" is made like Burial, with the drums of
  dubstep, in any order and in the five languages. One of the two was lost.
- New: `Sound.tempo`, `Sound.hard` and `Sound.metre`: the beat of somebody's playing where
  it is known, how hard it strikes, and whether it goes in three.
- Changed: the drum machine is as loud as a record evened to -20 LUFS, whatever the groove
  (`evenGroove`). They were 1 to 6 dB louder, and "downtempo" twice as loud as "dub".
- Changed: `grooveFor` puts house under a record of 128 beats a minute, not trip hop at 64.
- Fixed: drums come in where all of them play, not at an opening that has none yet.
- Fixed: where one note is as long as the next, `hear` could count every third of a piece in
  fours or every second of triplets: Bach's first prelude at 74 instead of 55, the
  "Moonlight" at 81 instead of 53. `returnsOf` asks where the music comes round again.

## 0.26.0 — 2026-12-28

A record sounds as it was recorded, and two of them keep one time.

- New: `createRecord`, with `@bitbaum/soundkit/record-worklet`, plays the recordings of a
  desk. What nobody has changed is played sample by sample; another speed or pitch comes
  from a stretcher of its own that keeps strokes whole and chords in tune. It starts, jumps
  and loops on the very sample, takes a recording in parts, and has the hand for scratching
  in it. Nothing else is needed any more to play one (README, "At any speed").
- New: somebody's playing is drawn along a beat. `deck.sync` bends each of their beats so
  that it falls on one of the other record's; a machine's beat comes in at their tempo and
  leads from there on. `keepsTime`, `isEven`, `evened`, `KNOWN`, and the type `Leader`.
- New: `Heard.sure`, how surely the beats are where it strikes, and `Heard.hard`, how far
  its strokes rise. Without `sure` a grid counts as before.
- Fixed: the grid of some electronic pieces lay up to 35 ms late, where a bass drum is
  loudest and not where it is struck. Beside another beat that is one stumbling over the
  other. Beats of somebody's playing lie on their strokes now as well.
- `desk.fit` can take a record's music out as it takes out its drums (`Made.music`).

## 0.25.0 — 2026-12-26

Somebody's own files are music like any other.

- New: `readTags` reads what a file says of itself (title, artist, album, genre, tempo, key,
  picture) from a few kilobytes of it: MP3, M4A, FLAC, Ogg, Opus, WAV, AIFF. `nameOfFile`
  takes the names from "Artist - Title.mp3".
- New: `measure`, `scaleOf` and `soundOf` make a `Sound` of a recording, in a page or a
  worker. A catalogue is measured once and keeps its scale, and a file that is not of it can
  stand beside it: `partnersFor`, `matcher` and `fitOver` take both.
- New: "something calm from my music", "was passt aus meiner Sammlung", "algo mío". `readSay`
  gives `find.mine`, and `answerFind` with `own` answers from there. `ofMine` is the reader.
  "I want to make my own music" is `make` for `aimOf`; it was a search.
- New: `player.also(tracks)`: these can be picked, liked and set in a row beside the
  catalogue, and never come by chance. A visit that was left in one of them goes on with it.
- New: `packRim` and `unpackRim` (an outline in one short line), `drumsAt` (where to listen
  for drums).
- Better: an MP3 with several tags, with padding, with something behind its end, or with the
  other kind of header (VBRI) has a map as well, and so have those at 8 to 24 kHz.
- Better: `hear` takes 40 % of the time it took, and `tuneOf` half of it.
- `parseKey` reads the numbers of the wheel: "8A" and "1m" are A minor.
- A piece that nobody has described counts neither for nor against another, and pieces whose
  maker is not known are not taken for one artist.

## 0.24.0 — 2026-12-26

A press is answered at once.

- New: an MP3 is heard before all of it is there, from anywhere in it. `mapMp3` reads a file
  once, `cutMp3` says which bytes hold the samples that are wanted, `mp3Of` makes of them a
  file for `decodeAudioData`. What comes out is what the whole file has there, to the sample.
- New: `studio.set(project, { from })` is done when there is what sounds in the first seconds
  from that beat on; the rest is made while it plays. `soundsInTime` is the order.
- New: `takesFrom` says which seconds of a recording a sound is made from, and `makeSound`
  takes just those (`Samples.from`).
- Better: the key of a piece. It is right for about nine recordings in ten (89 %, tried on
  recordings with known scores that it was not set by); it was for two in three. `keysOf`
  ranks all 24, `clearKey` gives one only where it is clear, and `Sound.key` keeps it: the
  bass under a record plays in it (`keyOfTrack`).
- Better: a held sound is made in a third of the time.
- "The whole record again" and "the full track", in five languages: as it was, after "only
  the drums".


## 0.23.0 — 2026-12-26

The drums of a recording, and everything else in it, apart.

- New: `drumsOf` takes the drums out of a finished recording, part by part and without a
  model; the rest is the recording less these. `drumShare` measures how much of it is drums
  (`Sound.drums`), `hasDrums` says whether that is enough. `@bitbaum/soundkit/split` holds just
  this, for a worker.
- New on the desk: `a.drums`, `a.music` and the switches `a.cutDrums`, `a.cutMusic` (keys 5
  and T, 6 and Y; the same for `b`). A tap stays, a hold lasts as long as the hand. The page
  is told in `onApart`; `desk.apart(deck)` is what is heard now.
- New: `desk.swapDrums()`, and "swap the drums" in five languages. In a slow going-over the
  drums change hands in one stroke, half way.
- New: two that walk in different steps can be heard together. `fitOver` with `apart` lets the
  new one leave its drums behind until the other has gone (`Made.drums`).
- "No drums", "only the drums", "louder drums" and "techno drums" go for the drums in the
  recording where it has some: `applyTouchToDeck` with `drums: true`. "Everything but the
  drums" and "only the melody" are understood as well.
- `press` and `release` of a pad, and every `ControlMove`, take `ago`: the seconds since the
  hand really moved. On a busy page a tap could turn into a hold.
- For your own `Made`: it has a fifth number, `drums`.

## 0.22.0 — 2026-12-26

A sentence goes on from the one before.

- New: `settled` reads a sentence against what a deck has now. "Darker", "more bass", "more
  echo" said twice went nowhere the second time; now each goes further, and never past the end.
  "Less echo" leaves some of it (it took it off), "a little echo" and "echo 30 %" are so much,
  however much there was, and "less bass" after "more bass" is about as it was. In a piece
  written in notes "no echo" is none as well (`no echo` in `Did.what`); it was a step less.
- New: what follows. `onwardIn` hears "a bit more", "too much", "the opposite", "the same on
  the other one", "no, not that", "it was better before", "shorter"; `further`, `moveOnward`
  and `sayOnward` do it for a sound, a move and a piece written in notes. `insteadIn` is "no,
  slower". "Stop scratching", "don't loop it any more" and "enough" end a move.
- New: complaints. "This is far too slow", "ça manque de basse", "das Schlagzeug nervt" go the
  other way, and by as much as they say. `degreeIn` reads them.
- New: music goes on from what plays. `steerIn`, `steered`, and `makeSet` with `beside`:
  "something calmer", "etwas dunkler", "even stranger".
- New: pumping. "Make it pump" and "sidechain it": the music steps back at every kick of the
  drums beside it (`beat.setPump`, `Touch.pump`).
- New: the drums' own loudness (`Touch.drums`, "louder drums"); three questions in `commandIn`
  ("facts", "why", "help"); short and long pieces (`wish.must.length`); "…, then stop";
  `keyCalled` says keys as people call them in five languages.
- New: a part of what plays, while something plays. "The bass is too loud", "less drums" and
  "make this song slower" change it, for `aimOf` and `plainly` alike; they looked for other
  music, or began to write a new song. "Music with more bass" still looks for some.
- Fixed: nothing does its opposite. "I can't hear the echo", "je peux vivre sans écho", "apaga
  la batería" and "the echo has to go" are heard as what they ask for. Every effect, wanted and
  unwanted, in fifty ways and five languages: of 1,470 sentences 245 did the opposite, now none.
- Fixed: a sentence is read at once. One with words that nobody knows looked through all the
  titles time and again, up to six seconds long. On average it is 6 ms now; it was 190. Needs
  `@bitbaum/searchkit` 0.2.5.
- Understood as well: turning a thing down or up, per cent of an effect, "the echo is too
  loud", high and low cut, a telephone filter, more words for the speed. French "plus de" is
  more of it, and "marre de la batterie" is none.
- For your own `TouchWords`: "less" and "down" are grades of their own beside "no", and an
  effect below 0 in a `Touch` is a share less of what is there.

## 0.21.0 — 2026-12-26

It understands what is meant, however it is said, and still without asking anybody.

- New: an ear. `earFrom(EAR)` hears which of a hundred things a sentence means, in five
  languages at once: 100 KB, a fifth of a millisecond, no network. The numbers are an entry of
  their own, `@bitbaum/soundkit/ear`, so a page can load them when somebody begins to write.
- New: `plainly` says a sentence once more in words the rest of the package is sure of:
  "crank up the tension" is "build it up", "hol mich zum Refrain" is "the best part". What the
  lists understand stays as it was said. Two things in one breath come back as two; how long,
  how much, when and which record are taken from the words. Of the sentences the lists alone
  did right 21 to 49 in 100, it is now 85, measured on 1,900 it never saw.
- Understood as well: slips of the finger ("lautr", "srcatch"), figures ("+15 s", "2x",
  "-6 dB", "150 % speed"), lengths nobody counts ("a few seconds", "anderthalb Takte", "une
  dizaine de secondes"), decimals.
- New moves: `groove` (another beat; `anotherGroove` says which), `pilot` and `hands` (mix by
  itself, or by hand), `record` and `unrecord`. New button: `like`, "more like this".
- "Not so fast" is slower, not at its own speed. "Take the drums out" is about what plays.
  "Plus d'écho du tout" is none. French "passe" is not the past any more and "celle" no cello;
  Spanish "disco" is a record, unless it is "música disco"; "gas" is no kind of techno.

## 0.20.0 — 2026-12-26

What a DJ says and does: in one sentence, by hand, or on a controller.

- New: `stepsIn` takes a sentence apart into what a hand does (`moveIn`: "loop four bars",
  "play it backwards", "build it up", "go over to the other one", "from the best part",
  "swap the bass") and what is said about the sound, and hears which of two records is meant.
  Five languages, tested sentence by sentence. `placeOf` finds the places in a piece.
- New: a build-up and a drop. `desk.build(deck)` thins a record out, catches its last beats in
  shorter and shorter loops, holds its breath for a beat and drops it on the bar;
  `desk.go(1, { style: "rise" })` drops the other one instead. `createRiser` is the noise and
  the drums that climb with it: give the desk `onRise`. On a controller it is `buildUp`, on the keyboard B.
- New: `MOTIONS`, three effects that move by themselves: `swirl` (a phaser), `sway` (from side
  to side, a round in eight beats) and `wobble` (a tape that was left in the sun). A `Strip` of
  your own needs `motion(name, amount)`; `webStrip` has it.
- New: `desk.swapBass()`, and going over in so many seconds.
- New: `endingIn` reads when the music is to stop: "in 20 minutes", "at midnight", "after this
  one", "until I fall asleep". `player.pause(ms)` goes out slowly, `player.stopAfter(true)`
  makes the piece that plays the last one.
- Understood of a record: phaser, flanger, 8D, out of tune, no high notes, less middle, low
  pass, tremolo, half speed. "Half speed" is half of its own, however it was bent before.
- In the studio, "a slow tango" said to an open piece is a tango and slower; it was only
  slower. "A slow song", "a sad piano piece", "a beat" are something new, whatever is open,
  and "un tango lent" no longer finds a waltz because "lent" is in its title. "Build it up"
  is a drop, "add a flanger" no longer Diabolical Danger Dan.

## 0.19.0 — 2026-12-26

What people say while they listen is done, in place of a search for music called so.

- `commandIn` knows nine more buttons: `next`, `back`, `again`, `love`, `never`, `keep`,
  `louder`, `quieter`, `what`. "Skip this one", "Was läuft da?", "j'adore ce morceau", "no me
  gusta". "Song", "Lied", "morceau" are read over, so "the next" is also "the next song", and
  so are courtesies and missing apostrophes. In Make, new words may mean a button now: go on
  where your app has none for it.
- `aimOf` answers `add` for whatever changes the sound of what plays: "slowed and reverb",
  "make it slower", "like through a wall", "turn up the bass"; and for another record beside
  it: "mix it with Satie", "what goes with this?". A word that is a kind of music too stays a
  wish for that music: "under water", "slower", "darker".
- New: `player.volume()` and `player.setVolume(v)`, for this visit.
- "An octave lower" is an octave, not a note. "Turn up the bass" is more bass, not all of it
  louder. More words in German, French, Spanish and Portuguese for slower, muffled, in
  pieces, more bass and no bass.
- "Alto" no longer stops the music: in Portuguese it is "loud".
- Fixed: a record put on where the one before was slowed down could not be slowed down
  itself: the pad was lit and nothing happened.

## 0.18.0 — 2026-12-26

What is said where music is found is taken as it is meant, and more of it is understood.

- `aimOf` has a fifth answer, `add`: something laid over what plays ("add a beat", "give it
  some echo", "leg ein Schlagzeug drunter"). "Techno", "with a beat" and "I want to dance"
  are music to be found, also while something plays.
- New: `player.cue()` draws the piece the first press will play, so that a button can name
  it. Without it the draw is made by `play()`, as before.
- Understood in five languages: being in love, something beautiful, wake me up, euphoric,
  a place to disappear in, underground, film noir, old music, from Africa, Japanese,
  hypnotic, ethereal, melodic, tense, only strings, faster, the saddest, and more.
- "A slow waltz", "a sad nocturne": a kind of piece beside a feeling finds those pieces, the
  ones that feel like it first.
- "Put on some techno" is another record, no longer a beat under this one.
- "Techno-Club", "Klavier-Musik", "donne-moi": a word with a hyphen is read as its parts.
- Fixed: "só piano" is Portuguese. A word with an accent is hardly English.

## 0.17.0 — 2026-12-26

New music is written after recordings: it goes from chord to chord as they do, and its
tune comes back, is led on, and closes.

- New: `habitsOf` counts the formula of a recording, small enough to keep for a whole
  library; `standsOut` says what is unlike the rest in somebody's music, `waysOf`
  gives the chords that carry it and the ways between them on the circle of fifths,
  `chordsHeard` the chords as they go by and `chordName` what a sheet calls them.
- New: `compose({ after })` writes with those chances. Counted against 76 old recordings
  in 22 ways, 36% of what it does lies outside what nine in ten of them do; without
  them it was 64%, and any one recording has 20%. The tune is silent in 18% of the bars
  instead of 42%.
- New: `learnFrom` chooses the recordings for a feeling, a manner and a number, and
  `mannerAfter` the feeling and the manner for some recordings.
- New: `compose({ style, metre, tune, minor })`: the groove and the metre of a manner, pieces
  in three, another tune over the same chords, and a minor key or a major one.
- New music for a machine is laid out as its manner is, line by line (`Score.lines`): the
  tune, the drop, a break with held chords, and a hiss that swells before the drums come
  back. The manner's own bass and chords play under it.
- `readBrief` says whose music the new one is to move like (`after`): "something like
  Satie", "a new piece like Für Elise", "something similar".
- New: `aimOf` tells, where music is found, whether a sentence is a search (`find`), wants
  something that has to be made first (`make`: "write me a song", "Für Elise as a
  tango"), wants what plays made anew (`remake`: "make it a tango") or takes whatever
  comes (`any`: "surprise me").
- `readBrief` answers `any` where somebody wants something and does not say what:
  "surprise me", "write me a song", "I don't know". "Make me a beat" and "make a techno
  track" are new music where nothing is open.
- "Write a lullaby", "compose a waltz", "write a Chopin nocturne": what somebody asks
  to be written is new music, in the manner its form has here (a hymn for a choir, a
  toccata for the organ), and no longer the old piece with that word in its title. A key is
  kept (`minor`: "in C minor", "in Dur"), and so is what is said beside it ("slow").
- A song can be about more things, in five languages: loneliness, one's mother, a hero,
  peace, home, robots, the end of the world. What says nothing here comes back in
  `any` as `unknown`.
- Fixed: "something like Scott Buckley" is one person, not everybody called Scott.
- Fixed: "another piece" with a piece open made another take of its recording; it is
  another piece, as it was in the other languages.

## 0.16.0 — 2026-12-25

A piece can be heard while it is still being made, so a version of a record comes
in beside it after a few seconds, not when all of it is done.

- New: `renderAlong` hands a project over as sound part by part. The first part is
  made alone and is there at once; the rest follows while it sounds, two parts at a
  time. How loud it is going to be is found by listening ahead to its fullest
  passage at a low rate.
- New: `soundsFor` makes every sound of a project where no studio is open.
- New: `hear(…, { bpm })` for what was made here: its beats are known and not
  looked for, so an opening without a beat is heard right too.
- New: `remix({ shift: 0 })` keeps a version in the key of its recording, to be heard
  beside it. Left out, the manner and the seed decide as before.
- New: `readVersion` tells whether it was said as being like somebody (`like`): on an
  empty side "like Satie" may be a wish for another piece.
- Fixed: `readVersion` finds the version wherever it stands in the sentence:
  "slower, add a beat, as a tango".
- Fixed: `readVersion` threw an error for a manner with a hyphen in its name ("as
  lo-fi").
- Fixed: the words of a title are the title's. "Music for Piano, Koto and Tape" was
  another piece on a piano, and "like Gymnopédie No. 1" a version of whatever has a
  "No. 1". Now that is Satie's way of writing.
- Fixed: "minimal music" is no longer "minimal", nor a "jazz cellar" somebody whose
  name begins so: the longer name is meant. "In a techno mood" names no piece.
- Changed: every drum has one panner for all its hits; every hit had one of its own.

## 0.15.0 — 2026-12-25

As if Satie had written it: a piece keeps its tune and its harmony, and is played
the way somebody else would have played it.

- New: `tuneOf` reads the tune of a recording, note by note, on the beats that
  `hear` found. `packHeard` keeps it (`a`, three letters a note).
- New: eighteen manners that are played by hand, not by a machine: a slow waltz,
  running lines, a night piano, slow triplets, a sonatina, water and light, great
  bells, a storm of strings, evening strings, a dark and a still choir, a music
  box, circles, a jazz trio, ragtime, tango, an evening guitar, a church organ.
  `remix` and `projectFrom` make them like the others; `byHand` tells them apart;
  `STYLES[x].after` names the composer one comes nearest to.
- New: twelve instruments that are worked out from how they sound, with no
  sample: felt, piano, harpsichord, music box, harp, guitar, double bass, strings,
  violin, choir, organ, accordion. A note is made once and kept.
- New: `readBrief` is what a sentence in a studio wants: a piece in a manner
  ("Für Elise as if Satie had written it"), new music ("something dark, as a
  tango"), or a change of what is open ("for strings", "no drums, slower").
- New: `readVersion` tells, beside a record, whether the same piece is wished for in
  another manner ("make it a tango", "a techno version") or something else
  ("something like Satie", "a techno beat").
- New: being like somebody is understood in five languages ("like Chopin", "in
  Debussy's style", "auf der Gitarre gespielt", "comme si Bach l'avait écrit").
  For an artist nobody has written down, it is what most of their music is.
- New: a famous piece answers to the names it has elsewhere ("Lettre à Élise",
  "Hymne à la joie", "Para Elisa", "Bergkönig").
- New: `handsOf` is what the hands do in a manner, for a picture of it.
- New: a groove for jazz.
- Changed: "jazz", "gospel", "flamenco", "neoclassical" bring a manner that is
  played by hand; jazz was lo-fi beats.
- Changed: "add a guitar", "with strings", "add a cello" bring that instrument.
  They were pads. `did` has the instrument in the person's own word (`words`).
- Changed: `changeByWords` takes the catalogue's tracks as its fourth argument, for
  the names of its artists.
- Fixed: an added seventh or ninth keeps clear of every note of the tune.
- Fixed: "hello" was taken for a cello.

## 0.14.0 — 2026-12-25

People say what they want music for, not how it sounds. Now that is understood.

- New: moments. More than 500 words in each of the five languages for what
  somebody is doing ("cooking", "the gym", "I can't sleep"), where they are ("by
  the sea", "in the city"), what the day is like ("fog", "Christmas"), how they
  are ("heartbroken", "angry") and what century or country they mean. Before, all of
  these were unknown words, and unknown words gave the first pieces of the
  catalogue: "party" played a Gymnopédie. One row holds the five languages of a
  moment, so none can be added to one alone.
- New: names for what a catalogue does not have. "Jazz", "lo-fi", "like Burial",
  "Einaudi" find what comes nearest, and `wish.absent` has the name, so that an
  app says "there is no jazz here" and does not pretend.
- New: a title is found inside a sentence and in other languages ("Clair de
  lune", "Beethoven's fifth", "die vier Jahreszeiten", "Mondscheinsonate"):
  `wish.titles`. It leads the set, and what sounds like it follows.
- New: `tracksCalled` has the pieces that are called what somebody types, and none
  for a sentence about the sound, so one box can take a name and a wish.
- New: `lexiconFor` adds the names a page has for a catalogue's instruments,
  genres, regions, eras and feelings, where nobody knew the word yet.
- New: `styleFor` has the manner in which to make something for a wish: "jazz" as
  lo-fi beats, the gym as liquid drum and bass. A name may bring its own
  (`wish.manner`).
- New: "like Satie" goes on with what sounds like Satie (`wish.akin`); "like
  Chopin, but electronic" is what sounds nearest to Chopin among the electronic.
- New in a `Wish`: `beat` and `bpm` ("beats to relax", "174 bpm"), `kinds` (one
  good genre or instrument is enough), `less` (what would spoil it: no lament at
  a wedding), `unsung` (better without singing, for reading or writing).
- Changed: a set is as long as was asked for. When the answers run out, what
  comes nearest follows (`answerWish().more`), and `makeSet().own` says how many
  are answers. The first piece is the best answer, and answers that are equally
  good change places from day to day.
- Changed: how much happens in a piece counts for more where a wish is far from
  the middle, for sleeping or for running.
- Fixed: "nocturne by Chopin" among results, "groovy" and "more drive" on a
  record that plays, and "œ" in a wish.
- Under the hood: finding a piece by its name is one module (`names.ts`) for
  wishes and for remixes, and letters are folded in one place (`letters.ts`).

## 0.13.0 — 2026-12-25

The play button means what it says.

- Fixed: a pause counts from the press, not from the end of the fade, and play
  pressed while it fades takes it back. Before, that press was lost.
- Fixed: a piece that would not load went on saying it plays. Now `playing()` is
  false, `failed()` says why, "error" comes once, and `play()` asks for the file
  again and goes on where it had stopped.
- Fixed: the fade-out of the piece before could stop a slow next one, and a load
  broken off by the next piece counted as an error.
- Fixed: a set stopped at the first piece that would not load. One that comes by
  itself is now passed over; one chosen by hand is not.
- New: `waiting()`: told to play, and the file is still on its way.

## 0.12.0 — 2026-12-25

A map of all the music, and sentences that are not read backwards.

- New: `atlasOf` gives every recording a place on a round field: its feeling
  says which way from the middle, how lively it is how far out. Neighbours sound
  alike, every one can be pointed at with a finger, and `around` makes a set of
  the piece that was touched and what lies next to it. `listenInAt` is the
  second from which a few seconds say most about a piece.
- Fixed: a wish in German, French, Spanish or Portuguese lost its "no": "ohne
  Klavier" gave nothing but piano and "sans chant" gave singing. Refusals, "but"
  and "or", "half an hour", "to fall asleep" and "faster and faster" are now read
  in all five languages, and a test holds 75 sentences to their English ones
  (`Grammar`; a `Lexicon` brings its own, or is read with the English one).
- Fixed: "drum and bass" was never understood, in no language, because the
  catalogue writes it with an "&".
- New: "wide", "endless", "for thinking", "sleeping" and their like in the other
  languages; German compounds ("Regennacht", "Winterabend"); French words behind
  an apostrophe ("l'orgue").

## 0.11.1 — 2026-12-24

The same wish does the same in all five languages. A test holds about 280
sentences in German, French, Spanish and Portuguese to their English ones.

- Fixed: "zu schnell", "trop vite", "demasiado rápido" and "rápido demais" made
  a record faster, or did nothing; now they slow it down. The same for too slow,
  too loud, too dark, too bright and too much echo or bass.
- Fixed: "louder" and "darker" next to a part ("lauteres Schlagzeug", "batería
  más fuerte", "piano plus sombre") were painted over it once; now they turn its
  knob, and turn it further when they are said again.
- Fixed: words that are a part in one language and not in another: "bajo el
  agua" is no bass, "mais alto" no viola, "la pièce d'à côté" no recording, and
  "eco no baixo" puts an echo on the bass instead of taking it off.
- Fixed: "Schlagzeug aus" turns the drums off, where it had turned them on.
- New: words are known with their endings ("dunkleres", "saturées",
  "distorsiónalo", "Nachtmusik"), French ones behind an apostrophe ("plus
  d'écho"), and numbers in every language ("trois demi-tons plus bas").
  `bare(text, lang)` does it for a sentence that goes to `readWish`.
- New: "etwas Dunkleres", "algo más oscuro" and "algo mais lento" ask for
  another piece on a deck that plays; "sadder" alone is about the one that plays
  (`Said.mores`).
- "Distort it" is heard now: it goes nearly twice as far as "dirtier". "Darker
  like in a cave" does both, "it should sound old" is an old tape, and "fuller"
  is a bigger room when every part plays already.

## 0.11.0 — 2026-12-24

A track that can be touched: seen as a record, bent with one point, changed one
part at a time, and by saying so in five languages.

- New: `soundingIn` gives what a part sounds between two beats with its loops
  rolled out, `fullness` how full a track is from beginning to end: what a
  screen needs to draw it as a record. `withHit` and `withNote` put a drum or a
  note where a hand pressed, in every section that plays the same, or take it
  away.
- New: one point bends a whole track (`bent`, `bendOf`): left is dark, right is
  bright, up is a dream, down is dirt. It lies on top of the knobs
  (`Project.bend`), changes none of them, and keeps the track as loud as it was.
- New: one part in another take. `nextTake` says which manner and which turn is
  next for the drums, the bass, the chords, the tune, the noise, the held sound
  or the recording, `mannersFor` which manners suit a part, and `retaken` puts
  that part into the track and leaves every other as it is. What a hand has set
  on it stays. `remix` and `projectFrom` take a `Retake`.
- New: dubstep, a fourteenth manner, with a groove of its own and a bass that
  wobbles in time (`wobble`).
- New: `saidIn(lang)` has the everyday words for sound in English, German,
  French, Spanish and Portuguese, for `readTouch`, `readSay` and `readWish`: no
  app has to bring them any more. `langOf` tells which of them a sentence is in,
  whatever language the page has.
- `readSay` knows a title when it is typed exactly (`find.title`), "another one"
  and "what fits?" (`find.any`), "make it dreamy" and "like Boards of Canada" on
  a record that plays, and which thing a "not", a "little" or an "off" belongs
  to. A record can waver (`Touch.wow`), and `touchOf` gives a manner as something
  to do to a record.
- `changeByWords` understands what `readTouch` does ("as if it came from under
  the sea"), feelings ("sadder"), a part as another manner has it ("drums like
  jungle"), "another bass", "add bells", "with rain", "drums and bass off",
  "everything but the piano" and "something else"; one drum by itself ("no
  hi-hats", "add claps"), a key ("in D minor"), a break, a drop, "heavier",
  "simpler" and "backwards". It says so in `again` and `other`, and names what
  it did not know in `unknown`.
- Changed: `did` of `changeByWords` is now one object for each thing done, with
  the parts it was done to: `{ what: "without", parts: ["hat"] }`.
- New: `commandIn` tells a button that is said instead of pressed: "stop",
  "undo that, please", "speichern".
- New: `readSay` says whether a piece is wanted beside this one ("mix it with
  Satie", "what goes with this?") or in its place ("something else"), in
  `find.where`.
- New: `noteName`, `writtenKey`, `inKey` and `intoKey`: a note as its key writes
  it, a key as it is printed, and the nearest note that fits.
- Fixed: "mais escuro" was cut in two at "mais", so no Portuguese comparison
  worked.

## 0.10.0 — 2026-12-24

What fits on top of what, by which criteria, and what to change so that it does.

- New: `fitOver(playing, heard)` compares two recordings second by second: do
  their notes rub, do their beats run together, is there room for both basses
  and voices. It says how they stand as recorded and what to do about it: how
  many semitones to move the new one, how fast to run it, where to start it,
  what to turn down on either side. `desk.fit(made)` turns it down, and leaves
  the hand's own knobs alone.
- New: `partnersFor(tracks, playing)` answers "what goes with this?" for a whole
  catalogue at once, in five kinds: a `beat` for a piece without one, a `tune`
  over one that has it, the same `step`, something `alike`, a `turn` nobody
  expects. `partnerOf` says the same about one piece.
- New: `readSay` reads one sentence for a deck: is another piece meant
  ("something slow with a beat", "Satie", "something slower") or a change to
  what is on it ("under water, with a little echo", "make this song darker")?
  `answerFind` finds the pieces, `applyTouchToDeck` carries the change out. An
  app brings the words of other languages, also the small ones ("ohne", "un
  peu"), as `TouchWords`, `asks` and `points`.
- New: `desk.pads`, eight things to do to a record with one press: `echo`,
  `distort`, `water`, `room`, `radio`, `chop`, `stutter`, `slow`. A tap stays, a
  hold lasts as long as the hand.
- New: `desk.join` brings a waiting deck in beside the one that plays, on its
  next bar. `desk.go` waits for the bar too, and has two more ways over:
  `blend`, the best slow one for these two, and `spin`, the old record thrown
  backwards. `onOver` says when the other deck is free.
- New: decks stay in step by themselves (`deck.follow`, called by `desk.tick`),
  start on a given moment (`start`), repeat a short piece while it is held
  (`roll`) and can be pulled down like a record (`drag`). `beat.align` keeps
  the drums in step with what plays.
- New: `pulseOf` tells a machine's beat from a person's and gives its tempo to
  a hundredth. `hear` uses it, and `Heard` and `Sound` have `steady`, `tonal`,
  `punch`, `low` and `notes`. What was called steady before was not: a nocturne
  got 0.8, and techno was sometimes heard at half its speed. **Measure a
  catalogue again.**
- Changed: `packHeard` writes less for a machine's beat. Files written by
  earlier versions are read as before; earlier versions cannot read new ones.
- Changed: `KEYS` is laid out like a DJ's controller: eight pads to a hand, the
  play key and what moves the record below them. The arrows slide the fader,
  with Shift they go over. Shift and a key of the upper row is a place to come
  back to, put there by the first press; `KeyMap` has no `"set"` any more.
- Changed: `region` and `vocals` of a `Track` may be left out when no page says.
  A piece without `vocals` is not offered as instrumental.
- `readWish` knows a word in another form ("verträumtes", "oscura").

## 0.9.0 — 2026-12-23

A desk to mix on by hand: with the keyboard, a pointer or a MIDI controller.

- New: `createDeck` plays a recording the way a DJ plays one. It starts on a
  beat, jumps by beats, holds a loop and halves or doubles it, keeps a cue and
  eight places to come back to, runs faster or slower with or without changing
  the pitch, and falls into step with another deck (`sync`): a waiting deck in
  step starts on the other one's beat whenever the hand comes down. It makes no
  sound itself; it tells a stretcher (`StretchLike`, for instance Signalsmith
  Stretch in an AudioWorklet) what to play and when, a little ahead, so that
  nothing is heard twice or skipped.
- New: `createDesk` is two decks, a channel each and the fader between them,
  with one door (`move`) for every hand. `go(to)` goes over to the other deck
  in time, over a number of bars, in one of `WAYS_OVER`: a fade, the basses
  swapped half way, a filter, the old one left in its echo, a cut. While it
  records, everything done is written down with its time (`log`).
- New: `CONTROLS` names everything on the desk once. `KEYS` and `keyMove` are a
  keyboard for two hands, deck A under the left and deck B under the right, by
  where the keys are and not what is printed on them. `midiMap` learns any
  controller by touching it, tells faders from endless knobs, has a shift
  layer and does not let a fader make the screen's control leap.
- New: `gridOf`, `evenGrid`, `beatAt`, `secondsAt`, `tempoAt`, `snap`, `jump`,
  `loopAt`, `syncRate`, `phaseShift`: the arithmetic of beats, for recordings
  whose tempo is not constant too.
- New: `findTracks(catalogue, typed, selection?)` finds what was meant, the
  best first, with `@bitbaum/searchkit`: a slip of the finger, the beginning of
  a word while it is typed, "Gymnopedie" for "Gymnopédie". A title counts for
  more than a composer, a composer for more than a player or an instrument.
- New: `webStrip` is a deck's channel for any source of sound, with an
  equaliser of three bands that can take a band away entirely, and a way to
  headphones from before the fader. `webAudioDeck` is now built on it.

## 0.8.0 — 2026-12-23

- New: `Sound.ear`, what a music model heard, as a few whole numbers. When two
  pieces have it, it decides how alike they sound (`soundDistance`), and so what
  follows, what fits a playlist and what is offered. On 138 recordings, the ten
  nearest name the genre of a piece with 0.95 instead of 0.63 (0.5 is chance)
  and its feeling with 0.69 instead of 0.56. Without it nothing changes.

## 0.7.0 — 2026-12-23

- New: `tasteStore` remembers on the device what was heard to the end, left
  early, asked for and kept; `recommender(tracks)` makes offers from it, with a
  reason for each, for a listener, a piece or a whole playlist, from "what I
  know I like" to "surprise me" (`adventure`). `odds` steers a player's draw.
- New: `placeFor` finds where a piece disturbs a list least; `bestOrder` puts a
  list in the order in which its pieces follow each other best.
- `playlistStore` can `rename`, `add` at a place, `copy`, `move`, `undo` and
  `reload`.
- `makeSet` takes `odds`, so that a set from words leans to the listener's taste;
  another `take` brings other pieces, not only another order.

## 0.6.1 — 2026-12-23

- `readIdea` hears more: two pieces joined with "together", ordinals, kinds of
  work and filler words in German, French, Spanish and Portuguese, and "the
  fifth sonata" when only a fifth symphony is here (taken, and `unsure`).
- `renderProject` makes a long piece in up to four stretches at the same time
  (`atOnce`), handed over without a click.

## 0.6.0 — 2026-12-23

- New: a studio. `readIdea("remix the fifth sonata as faded tape", tracks)` finds
  the piece and the manner, `hear` finds beats, bars, harmony, key and phrases in
  a recording, `remix` writes a whole arrangement that agrees with it, as a
  `Project`: tracks, clips, notes, drums, effects, their moves and the credits,
  plain data. Thirteen manners (`STYLES`), and `over` for two recordings in one.
- New: `projectFrom` turns a `compose` score into the same kind of project;
  `changeByWords(project, "no drums, slower, more echo on the bass")`.
- New: `createStudio` plays a project while it is changed, loops a part, records
  drums, notes and knob moves by hand (`layDown`, `addRecording`); `renderProject`
  gives a file through the same strips, rooms and master, whole or by track.
- New: `matcher(tracks)`: what goes well after a piece and why, by twelve note
  strengths at the seam, colour, character, pace and loudness, each ranked within
  the catalogue; `layerOver`: where and how far moved one recording fits over
  another. `makeSet` and `orderSet` take its `cost`, and now improve the whole
  order (`smoothOrder`), not only each next step.
- New: `toWav(buffer, { title, comment })` writes name and credits into the file.
- New: `packHeard` / `unpackHeard`: about 20 bytes a beat, to hear once and keep.

## 0.5.0 — 2026-12-23

- New: `compose(feeling, { seed })`: a new piece for each of the ten feelings of
  `VIBES`, by rules and a seed: chords that move by small steps, a two-bar idea
  that comes back, parts that enter and leave, drums when the feeling (or the
  caller) wants them. The result is a `Score`, plain data within bounds.
- New: `checkScore` for a score written by somebody else (a language model),
  `playScore` for any audio context, `renderScore` and `toWav` for a file.

## 0.4.0 — 2026-12-23

- New: `createBeat`, drums over a piece. Nine grooves (drum and bass, jungle,
  breakbeat, house, techno, hip hop, trip hop, dub, heartbeat) with a bass on the
  root and fifth of the piece's key, every sound synthesised; it follows a
  measured beat when the groove can keep it. `hit` and `record` make a loop of
  what a person plays, each stroke on its nearest step.
- New: `readTouch` / `applyTouch`: "add drum and bass beats, slower, with a
  little echo", understood without a model. A language model can fill the same
  `Touch`.
- New: effects on a deck (`setEffect`: drive, echo, space) and `setVinyl`, pitch
  that goes with the speed.
- Changed: a deck's speed goes from 0.7 to 1.3 (was 0.9–1.1).

## 0.3.0 — 2026-12-23

- New: `makeSet(catalogue, "something melancholic for a rainy night, no singing,
an hour")`: a set in order, from plain words, with no model and no network.
  `readWish` and `answerWish` are its two halves; a language model can fill in
  the same `Wish`.
- New: measurements. `withSound` joins an analysis file to the catalogue;
  `likeness`, `similarTracks` and `planMix` then also hear what is alike, and a
  seam is judged by the key a piece ends in and the key the next begins in.
- New: `transition`: a composed piece is left to end, then a breath of quiet;
  ambient pieces in near keys drift together for up to 14 seconds; clashing keys,
  great jumps and two voices are never laid over each other.
- New: `player.setList` plays a set in its order, across page loads, then goes
  on by chance; `player.previous`.
- New: `playlistStore`, sets in a link, `artistsOf`, `mixer.setList`.
- Changed: `blendSeconds` is 0 where a breath is better.

## 0.2.0 — 2026-12-23

- New: vibes. A catalogue may declare `vibes` (`VIBES` offers ten that fit any
  art) and a track any number of them, apart from its one mood.
- New: filters by vibe, instrument and length; the search also reads the work,
  region, era, genres and vibes. `usedValues` lists the new ones.
- New: a track's `key`, `similarTracks`, and mixing: `planMix`, `blendSeconds`,
  `createMixer` (two decks, a crossfader, tone and speed, and a mode that mixes
  by itself), `webAudioDeck`.
- Fixed: a fade waited for an animation frame, which browsers withhold from a
  hidden tab, so a piece that began in the background stayed silent until the
  page was looked at. Fades now run on `steadyFrame`.

## 0.1.0 — 2026-12-20

- First version, extracted from the Tlonix site's player (`js/music.js` in the
  site's design source): the seed of the day, the weighted no-repeat draw and
  the hand-picked order, with the draws unchanged (a test replays the site's
  old arithmetic).
- New: the catalogue schema with declared vocabularies and `checkCatalogue`;
  `hostable`, which refuses NC, ND, unnamed licences and an unexplained public
  domain; filters through listkit facets (mood, genre, region, era,
  instrumental); `creditsText`; the listener's `hide` and `like`;
  `createPlayer`, a framework-free controller for one audio element.
