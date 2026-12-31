# Changelog

## 0.71.2 — 2026-12-31 — the model chip reads as part of the header

- **`ModelChip` is written like the header it sits in.** It was the mono face in capitals, up to nine rem wide: «GPT-OSS-120B» read as a debug tag between the menu and the title, and on a phone it squeezed the conversation's title to three letters (seen on Heidi). It now uses the header's own face and case, is at most 8 rem wide (5.5 rem on a phone), and gives way before the title does. Styles only; no markup or prop changed.

## 0.71.1 — 2026-12-29 — a mode is a thumb's size

- **Fix: under a finger, a composer's `modes` are 44px high and 8px apart.** They were 32px high and 4px apart, the only control of the box under a thumb's size (seen on heidi's phone, where the two choose between translating and talking). Under a mouse they are the small pills they were. The rule is in the embedded sheet too, so a widget with modes gets it (10,973 of its 11,000 bytes).
- `demo/modes.html` and `test/browser-modes.mjs`: no demo page had modes, so the check that every control is a thumb's size never saw them.

## 0.71.0 — 2026-12-28 — the AI market in every language

- `AiMarketLabels.small` says a small amount in the product's language ("0,1 Rappen"); it was English in every product.
- **A source marker written as `【F2】` is a source.** The gpt-oss models write `【F5】【F2】` or `【F2†lines 1-4】`; it stood in the answer as raw text, with no sources (seen on tlonix.com). `parseInline` and `citedIds` read both ways now, and two markers in a row move behind the full stop together.

## 0.70.0 — 2026-12-28 — what AI you have, what it costs, and what else there is

- **`<AiMarket accounts offers>`**: one screen for the plans, keys, API money and balances a person has at AI companies, and for what they do not have, in the order of what it costs. It takes `aiAccounts` and `alternatives` from `@bitbaum/ai-kit/market` as they are.
- `onSignIn` and `onAddKey` put the way to get an offer on the offer itself; `more` adds a product's own lines to an account, such as what is left of a plan.
- An unread price is not drawn, an unknown plan is shown in the tool's own word, and where a company tells a balance to no program there is the link to its page.

## 0.69.0 — 2026-12-28 — a live call: the microphone stays open

Voice mode takes turns: speak, press, wait, listen. Other assistants let a person simply talk, and be interrupted. That takes a speech model at a provider, which costs by the minute, so it is something a product offers on a key it chooses: the person's own, or its own for a plan that pays for it.

- **`createLiveVoiceTicket({ provider, apiKey, instructions })`** on the product's server: trades a key for a token that opens one call and is dead two minutes later, and says how the call is set up. The key goes to the provider and nowhere else. `provider` is `"xai"` or `"openai"`; both speak the same protocol and differ only in where a setting sits and how a browser shows its token.
- **`pickLiveVoiceModel(provider, ids)`** takes the speech model from the provider's own list for that key, so no list of other companies' model names is kept here to go stale.
- **`<ChatApp talk={{ live: { connect } }} />`**: the Talk button opens a live call where the product offers one and the device can hold one, and voice mode otherwise. What is said lands in the open chat and its store, in the order it was said, although a provider reports the question after its answer has begun. `onLine` tells a server that keeps its own transcript.
- **`LiveVoice`**, the screen (the same one as voice mode); **`useLiveVoice`**, the call without it; `createLiveVoiceReader` and `liveVoiceReducer`, its rules, which run in Node.
- Speaking over the answer, or a press, silences it at once, and what still arrives of it is not played. A press while it listens mutes the microphone.
- A call ends in words, with the microphone closed: no ticket (`LiveVoiceUnavailable` carries the product's own sentence), a refused microphone, a dropped line, a provider that will not start. A session the provider never confirms goes on after four seconds.
- **A call is not left open.** A provider bills an open call by the minute whether or not anything is said, so a call in which nobody has spoken for three minutes ends and says so (`idleMs`). `note` puts a line under the call for whose key pays and about how much.
- The microphone's sound is brought to 24 kHz here (a graph forced to another rate than its microphone does not start in Firefox) and sent a tenth of a second at a time; the browser's echo cancelling is on, so the voice is not heard as the person.
- `useChatApp().say(role, text)`: a line that did not come through the transport. It is stored with `spoken: true`, so a store whose server writes the transport's turns itself, and so ignores `append`, knows which lines nothing else has saved.
- Checked in a real browser with a real (fake-device) microphone against a played provider (`test/browser-live.mjs`, `demo/live.html`), and in Node (`test/live-voice.test.js`). **Not checked against a provider itself**: that takes a key that pays, and the first real call is the product's to make.

## 0.68.0 — 2026-12-28 — several voices answer one message

A group of bots in OrangeCat could not sit on `ChatApp`: a transport resolves with one answer, and a group answers one message three times. So the group kept a chat frame of its own, without the chat list's manners, Retry, the queue or the Talk button, and every fix to `ChatApp` passed it by.

- **`turn.answer(message)`**: one finished answer while the turn goes on. Each is its own message in the thread, with its `speaker`, stored like any answer; the line being written starts again for the next voice. The transport resolves with the last answer or with nothing. One returned string still is one answer: nothing changes for a chat with one voice.
- **A voice that could not answer** is `answer({ content: "", failed: true, failure, speaker })`: its failed line stands under its own name and the others go on. A turn that ends on such a line offers "Try again"; one that ends with no answer at all is a failed turn, never silence.
- **`turn.retry` and `turn.answered`**: on "Try again" the transport is told so, and is given the answers the message already has. A group goes on from there: nobody answers twice. A retry that finds every voice already answered adds nothing, and is not a failure.
- **`<ChatApp single />`**: one conversation and no others. No chat list, no New chat, no Temporary chat, no rename or delete in the header (the product's own details screen has them). `conversationId` names the conversation.
- **`thread.showSpeakers`** on `ChatApp`, passed to `ChatThread`: say who speaks also while only one voice has answered yet.
- A half answer kept by Stop keeps the name of the voice that was writing it.
- Checked in a real browser at 390 and 1440 px (`test/browser-group.mjs`, `demo/group.html`): three voices under their names, still there after a reload, a failed voice and its retry, a turn nobody answered, and one returned string.

## 0.67.1 — 2026-12-26 — the corner is narrow on a wide screen too

- The chips of an answer's sources ran past the edge of the corner panel: they shrink to it now, and a source's number no longer breaks in two.
- **Numbered steps have their numbers, lists their dots.** A host with Tailwind's reset took them away, so "1. 2. 3." read as three loose lines.
- The chat's title is not drawn in the corner, where it had room for one word; the list of chats has it in full.

## 0.67.0 — 2026-12-26 — the assistant has one place: bottom right

Each product put its assistant somewhere else (a header icon in Solon, a bar in Heidi), and the shared dock was a second, poorer chat: no microphone, no files, no history, English only.

- **`<ChatCorner open onOpenChange label>`** around a `ChatApp`: a button in the bottom right corner, round on a phone and with its name from 48rem. The chat behind it is the whole screen on a phone and a panel beside the page, which stays usable, on a wide one. The chat is mounted on the first opening and kept, so it goes on while the reader moves between pages.
- The button leaves the screen while someone types on a touch screen, keeps clear of the home indicator, and carries `data-fc-avoid`. A product with a bottom bar sets `--ck-corner-lift`.
- `ChatDock` stays for who uses it; new work takes `ChatCorner`.
- Checked in a real browser at 390 and 1440 px (`test/browser-corner.mjs`).

## 0.66.0 — 2026-12-26 — every chat can be talked to, with one word

A bot's chat in OrangeCat had the voice button and the Cat's chat, one row above it in the same list, did not: each product mounted `VoiceMode` by hand, next to a chat it had built by hand, and a chat on `ChatApp` had nowhere to put it.

- **`<ChatApp talk />`**: a Talk button in the header opens `VoiceMode` over the open chat. What is spoken is an ordinary turn: sent by the product's transport, shown, stored, queued and answered like a typed one, and still there when the call ends. The microphone takes the composer's `voice` options, so `transcribeUrl` is set once. `talk={{ speaker, labels }}` gives a studio voice and a translated screen. A product writes no voice code.
- **`spokenAnswer(messages, known, busy, wasBusy)`**: the rule that reads the answer of a spoken turn from a thread, for a product that draws its own chat. A failed or empty answer ends the call with its reason, never a silent open microphone.
- **One new label**, `ChatAppLabels.talk` ("Talk"). It is drawn only with `talk`; a translated product gives it when it turns `talk` on (`untranslatedLabels` names it).
- Checked in a real browser with a microphone (`test/browser-voice.mjs`): the button is there, a spoken turn is answered by the chat's own transport and read aloud, both sides stand in the chat after the call, and a turn with no answer ends the call with words.

## 0.65.0 — 2026-12-26 — no word of the chat arrives in English unnoticed

- **`untranslatedLabels(given, notShown)`** (`@bitbaum/chatkit/react`): names every label a product does not give, by part (thread, app, composer, field, comments, answer actions, code block, attach menu, voice mode, model sheet). A label left out is drawn in this package's English in every language the product speaks, and every label is optional, so the type-checker cannot see it: «Queue a message…» stood in Heidi's German chat while an answer ran, and the first run of this check there found nine more. A translated product calls it in one test and fails on the next release that adds a label, until it is translated or listed as never shown; a list entry that is given after all, or gone, is reported too. `CHAT_LABEL_DEFAULTS` is the list of parts with their words.

## 0.64.0 — 2026-12-26 — a slow answer says it is still coming

- **The waiting line changes once.** Three dots and "Working on it" are true for the first seconds; a rationed free model or a turn that walks to its third model takes 20 to 40, and a page that says nothing reads as hung. After `STILL_WORKING_AFTER_MS` (8 s) without a word the thread says "Still working. This answer is taking longer than usual." (`ThreadLabels.stillWorking`, optional, so no product has to change). A product that translated `working` and has no `stillWorking` yet keeps its own line, so no English sentence appears in a translated chat. `LiveTurn.status` still wins: an app that knows what the turn is doing says that. `LiveTurn.since` gives the turn's start when the app knows it; without it the clock starts when the line appears. The rule is `waitingLabel` in `waiting.ts`, exported, so a product that draws its own thread says the same thing at the same time.
- **Crowded is a notice, not an error.** A failed turn's box carries its kind (`data-ck-failure`), and `crowded` and `deferred` are drawn on the raised surface without red: nobody did anything wrong and the answer is a wait. Red keeps meaning "this broke".
- **Try again reads as a control** on a failed turn (`ck-turn-failed`): it is the one thing the turn offers and was drawn as a footnote.
- **Every waiting and failure state on one page**: `demo/states.html`, checked in a real browser at 390 and 320 px, light and dark (`test/browser-states.mjs`): each state is drawn and says its sentence, the line changes for a quiet turn and not for a new one, seconds and minutes are said, "gone" offers no Try again, every button is a thumb's size, nothing scrolls sideways, no word is cut in two, and crowded is not drawn as an error.

## 0.63.0 — 2026-12-25 — a chat is named by what was wanted

- **`deriveTitle`** leaves out how people begin ("Hey, can you please help me", "Kannst du mir bitte", "Pouvez-vous m'aider à", …) and names a long message by its first sentence if that says something. In doubt the words stay as said: "Can you get sick from cold pizza?" is not touched. Chats that have a name keep it.

## 0.62.0 — 2026-12-25 — why nobody answered, in the same words everywhere

A full free allowance read "That did not go through" in every product, so people retried at once into the same wall; a product that said more said it in its own way.

- **`turnFailureResponse(error)`** for the route: reads what `@bitbaum/ai-kit` `runTurn` throws (`TurnUnanswered`) by its shape and answers with the kind (`crowded`, `failed`, `gone`, `deferred`), when to try again and `Retry-After`. Nothing a model said leaves the server.
- **`readTurnFailure(response)`** and **`turnFailureError(wire, labels)`** (`/react`) for the transport: the failed bubble says "Many people are asking right now. Try again in 9 seconds.", in seconds under a minute and minutes under an hour, and offers no Retry when the picked model is gone.
- **`TurnFailureLabels`**: five whole sentences a product translates; English by default.
- For a consumer: nothing changes until the route and the transport call these.

## 0.61.0 — 2026-12-25 — the messages are there at the first paint

AOZ's page had the messages on the server and still opened on a spinner, longest on the slow phones its readers have.

- **`Messenger` `initial`**: `{ conversations, thread: { messages, before } }`, what the page already loaded. It is drawn on the server; the transport is asked once the browser has taken over.
- **Fixed, right to left**: the back arrow points the right way, and a message in another script keeps its full stop at its own end.
- **Fixed**: somebody who only reads a conversation is not counted among its people.
- For a consumer: `initial` changes nothing unless you pass it.

## 0.60.1 — 2026-12-25 — no action of a chat is cut

- **Fixed: Pin · Rename · Delete under a chat** shared three equal cells, and a longer word ("Umbenennen") was cut. Each cell is now as wide as its word, and they wrap.

## 0.60.0 — 2026-12-25 — pinned chats, and another AI

Owner, 2026-12-25: the chat has one highest standard, and it is reached here, not in each product. Both were asked for on Virgil in Tlonix.

- **Pinned chats**: Pin in a row's "…" and in the header's menu, and a group "Pinned" on top. Offered only where the pin is kept: `localConversationStore` does, `httpConversationStore` with `pins: true` once the server takes `PATCH { pinned }`, your own store with a `pin` method. On a full device a pinned chat is the last to go.
- **`ChatThread` `another`**: "Ask another AI" beside Try again, on the same answers and under a failed one, with the name of the AI that wrote it. The product says who else there is and asks. Not in `ChatApp` yet: its stores keep one line of messages, and the first answer would be lost.
- For a consumer: `ChatApp` on `localConversationStore` offers pins at once. `ConversationGroupKey` has a fourth value, `"pinned"`, which only a pinned chat gets. New labels with English defaults, to translate: `pinned`, `pin`, `unpin` (`ChatApp`), `another`, `anotherAsk`, `anotherClose` (thread).

## 0.59.0 — 2026-12-25 — a page about one conversation

Owner, 2026-12-25, on AOZ: the messages between a pair were "atrociously bad". The box was this package's, the thread was the app's own: `Messenger` always came with its list, so a page with a single conversation was built by hand.

- **`Messenger` `list={false}`**: the conversation alone, at every width.
- **`onBack`**: where its arrow leads. Without it there is no arrow.
- **`notice`**: a line under the top bar that stays, for what everyone in the conversation should know.
- **Fixed: a link to a conversation opens on it from the first paint.** The server's page said "Choose a conversation" until the browser took over.
- For a consumer: nothing changes unless you pass one of them.

## 0.58.0 — 2026-12-25 — a chat in a box of another colour is readable

Found in Klangy: the help chat sits in a dark panel, the panel sets `--ck-raised` and `--ck-fg`, and what the person wrote was white on white.

- **Fixed: colours made of other colours follow the container.** `--ck-bubble`, `--ck-focus`, `--ck-accent-soft` and `--ck-danger-soft` were worked out once, on the root, so a container that set `--ck-raised` or `--ck-accent` kept the page's bubble and tints. They are now worked out where they are used.
- `test/styles.test.js` fails when a default on the root is made of another `--ck-*` one.
- For a consumer: setting any of the four works as before, on the root or on a container. Only a product whose own CSS _reads_ one of them without setting it has to give a fallback, as writingkit 0.6.1 does.

## 0.57.0 — 2026-12-24 — code, formulas, other words, and every version

Owner, 2026-12-24, on Virgil in Tlonix: the chat should work the way ChatGPT works, with any AI behind it. What was missing is missing in every chat, so it is here.

- **Code has a head**: the language by name, one press to copy exactly the code, and colours for comments, strings, numbers, keywords and calls (`CodeBlock`, `codeTokens`, `languageName`). No dependency; an unknown language and half-written code are fine. Colours come from the product's own; `--ck-code-keyword`, `-string`, `-number` and `-name` change them.
- **Formulas** (`$$ … $$`, `\[ … \]`, `\( … \)`) are found, and drawn by the app: `renderers.math(tex, { display })`. Without it the TeX is shown as written. A lone `$` stays money.
- **`ChatThread` `onEdit(message, text)`**: Copy and Edit under the person's own message, and a box in its place, with the microphone.
- **`ChatThread` `onVersion(id)`** with `ChatMessageData.versions`: "2 / 3" and the way to the others, on questions and answers. "Try again" is then on every answer, and `onRetry` is given the one it was pressed on.
- `BranchNavigator` takes `labels`.
- For a consumer: nothing has to change. Every block of code gets the new head. New labels with English defaults, to translate: `copyCode`, `code`, `edit`, `editSend`, `editCancel`, `versions`, `previousVersion`, `nextVersion`. `ChatApp` does not offer Edit and versions yet: its stores keep one line of messages.

## 0.56.0 — 2026-12-23 — choosing a model without a drop-down

Owner, 2026-12-23, on Virgil in Tlonix: picking a provider from a drop-down and then hunting for the key was the worst part, and nothing could be compared.

- **`ModelSheet`: the companies are all in sight**, as one choice; then "Get a key from …", then the field. The models a key can use are a list with the strongest first, and a search once there are more than eight.
- **`describe(vendor, model)`** (also on `useModelOptions`): what the product knows about a model, shown beside it: a name, a note, facts such as its price. The package invents none.
- **`ModelPicker`**: the same contents without the sheet, for a product's own page about models.
- **`keyKept`**: for a product that stores the key and never hands it back. The model can then be changed without pasting the key again; `check` and `onSave` get key "" for "the one you have".
- **A key one company accepted is no longer sent to the next one** when the reader changes the company.
- `test/browser-model.mjs`: the whole way in a real browser, at three widths, with a keyboard.
- For a consumer: every prop works as before. Four new labels (`getKeyFrom`, `keyKept`, `search`, `noMatch`) have English defaults: translate them. A product that set `getKey` and not `getKeyFrom` keeps its own words. The `<select>`s and their ids `ck-model-vendor` and `ck-model-model` are gone.

## 0.55.0 — 2026-12-23 — a long answer is read from its beginning

Found in Libhaven's adviser, whose answer is a few books with a reason for each: the thread followed to the end, so the reader saw the last book first.

- **`ChatThread` / `ChatApp thread` `readFromQuestion`**: following stops once the reader's question stands at the top, and the jump button offers the way down. Off unless given.
- **`deepLinkParam` works with a client-side router.** Next draws the new page before it changes the address, so a link from inside the app opened an empty box. The address is now read again once the list is in.
- `test/browser-app.mjs`: 10 new checks, at both widths.
- For a consumer: nothing breaks.

## 0.54.0 — 2026-12-23 — a recording can end when the person has finished

Owner, 2026-12-23, on Virgil in Tlonix: speak, and it gets done. Until now every recording lasted until a second press.

- **`useDictation` `endAfterPauseMs`** (and so `VoiceMode`'s `dictation`): the take ends once somebody spoke and was then quiet for that long. Off unless given. It is read while the take runs, so an app can hold it off (`null`) while a key is held down.
- It leans against cutting people off: nothing ends before speech was heard, a knock is not speech, and a room too loud to tell leaves the take to the person.
- `hearLevel`, `finishedSpeaking`, `levelOf`, `PAUSE_START`: the rules, pure.
- `test/pause.test.js`: 8 new tests; `browser-voice`: 4 new checks with a microphone that can be switched on and off.
- For a consumer: nothing changes unless the option is passed.

## 0.53.0 — 2026-12-23 — a message that was refused says why

- **Messenger**: when `transport.send` throws a `MessengerError` (or any error with `userMessage`), its sentence is shown under the message, as the transport's contract always said. Until now every refusal read "Not sent.", so "You are sending too fast" or "The two of you can no longer write to each other" never reached the person. Any other error still reads `labels.notSent`, and Try again clears the reason.
- `MessengerMessage.failure?: string`, set by the screen, never by a server.
- For a consumer: nothing breaks.

## 0.52.0

- Add reusable provider-access controls for the model picker and settings pages. Apps supply the current per-app grant, the approval callback, and an optional usage link.
- Add a monthly USD limit field for shared AI connections. Saving a limit is independent of approving a connection.

## 0.50.0 — 2026-12-01 — `thread.after` can be worked out from the messages

Wiring 0.49.0's divider into Heidi's full-screen chat: the "From here: Talk" line under the last turn depends on the messages, and an element built by the page goes stale when an answer arrives without the page rendering again.

- **`ChatApp` `thread.after`** also takes `(messages) => ReactNode`, called with the thread's messages on every render of the thread. An element still works as before.
- `test/render.test.js`: 1 new test.

## 0.49.0 — 2026-12-01 — something between turns: `renderBefore` and `ThreadDivider`

Owner, 2026-12-01, on Heidi: switching the chat between Translate and Talk changed nothing on screen, so nothing said that the next message would be answered instead of translated ("when I switch mode, the chat should elegantly show it"). Any product whose conversation changes character partway (a mode, a day, someone joining) needs the same mark.

- **`ChatThread` `renderBefore(message, { index, messages })`**: drawn before that message, null for nothing. `ChatApp` takes it as `thread.renderBefore`; `thread.after` already draws after the last turn.
- **`ThreadDivider({ label })`**: a thin rule with the word in it (`.ck-divider`, muted, small), `role="separator"`. Quiet on purpose: read in passing, not acted on. Its style is in the full `styles.css`, after the ChatApp boundary: the embedded sheet is at its transfer budget, and without the style the divider is a plain line of text.
- `test/render.test.js`: 1 new test (placement between the right turns, one separator, the style present).
- For a consumer: nothing changes unless `renderBefore` is passed.

## 0.48.0 — 2026-11-30 — every way to a model in one sheet, and one hook that wires it

Owner, 2026-11-30: "We need to package this stuff. Those all should be options": bring your own key, use the free models knowing the results are not those of a strong model, or pay the product for a stronger one. Heidi had the first two on screen and the third on a page of its own; Solon had none.

- **`ModelSheet` `plan`**: the product's own paid way to a stronger model, as the third choice. `{ href }` or `{ onOpen }` leads to where it is bought; `{ active: true }` says the reader holds it. Labels `planTitle`, `planBody`, `planAction`, `planActive`. A product that sells nothing passes no `plan` and the sheet does not mention one. What it costs is the product's page to say, not the sheet's.
- **`freeNote`** (optional label): one sentence under the free models on what a reader gives up with them. **`ownTitle`** (optional label): a heading above the key fields.
- **`useModelOptions({ storageKey, vendors })`**: the chip, the sheet, where the key is kept (this browser), the check call (`/api/model/check`), the free list (`/api/model/free`) and `fields()`, which a transport spreads into a request (`{ own }` or `{ prefer }`). The server side is `@bitbaum/ai-kit/choice` (`chooseChain`, `checkOwnKey`). `modelChoiceStore` and `modelChoiceFields` are the same store outside React.
- **`ModelNudge`** and the hook's `nudge(text, action)`: one line under an answer a free model wrote, with the button that opens the sheet. Null for a reader who already has a stronger model.
- `test/model-sheet.test.js`: 7 new tests.

## 0.47.0 — 2026-11-29 — `ChatApp` `expandable`: a chat in a page opens over the whole screen

Owner, 2026-11-29, on Solon's "ask the law" box in a place's page: "that window with the chat should be expandable to full screen, designed and working like our other such chats". Each product with a chat in a page (Solon, Substrata's portal, OrangeCat's panels) would otherwise build its own.

- **`expandable`** (with `fill="parent"`): a header button, before New chat, that opens the same chat over the whole screen and puts it back. Nothing is remounted, so the thread, a running answer and the words in the box stay. Open, it follows the visual viewport like `fill="viewport"` (the composer stays above a phone's keyboard) and the page behind does not scroll.
- **Escape** returns it to the page, after the innermost thing: an open sheet, menu or chat list takes the key first.
- **`onExpandedChange(expanded)`** for a product that wants to know.
- Labels `expand` ("Full screen") and `collapse` ("Back to the page"); the button is `aria-pressed` while open.
- Styles: `.ck-app-expanded` in the ChatApp section of `styles.css` (not in the embedded sheet). It is `position: fixed`, so an ancestor with a transform, a filter or `contain` would hold it in; `--ck-expanded-z` sets its layer (default 1000).
- `demo/app.html?embed=1` is a chat in a box in a long page; `test/browser-app.mjs` opens and closes it at 390px and 1440px (32 new checks: it covers the screen, the draft survives, the page behind is locked and released, Escape order, 44px targets, no cut words).
- For a consumer: nothing breaks; the option is off by default.

## 0.46.0 — 2026-11-26 — `ModelSheet` and `ModelChip`; a failed turn can carry its way on

Owner, 2026-11-26: Heidi's model picker, its header button and the "Get a pass" link under a spent allowance were built in the app. A second product offering its own key or an allowance would have built them again.

- **`ModelChip`**: the model button for a chat's header (`headerEnd`). There for everybody, not only once a key is connected: it says `label` ("Model") while the product's models answer and names the reader's own model when there is one.
- **`ModelSheet`**: the sheet that button opens. The product's vendor allowlist (ai-kit's `BYOK_VENDORS` has the shape), a link to where a key is made, a password field checked as it is pasted through the product's own `check` (normally a route around ai-kit's `probeByokKey`), the models that key reaches with the strongest preselected, and `freeModels`: what answers without a key, so the choice has two sides. It never sends a key anywhere itself and stores nothing; `onSave` hands the choice to the product. Every word is a label with an English default.
- **The free models as a choice.** With `onFreePick` (and `freePick`, the current one; `""` = automatic) the sheet's free models are a radio choice, "Automatic" first, so the reader can ask one first; `compareHref` links a page comparing them, `format` shows an id shorter. Without `onFreePick` they stay a list to read. Labels `pickTitle`, `pickHint`, `auto`, `autoHint`, `compare`.
- **`ModelChip` `picked`, `served`, `format`, `answeredBy`, `className`**: the button names the reader's own model, else the free model they picked (`data-model-chip="picked"`), else the model that wrote the last answer (title "Answered by …"), else `label`.
- **`ChatFailure.action` and `ChatFailure.retry`**: `new ChatTurnError(message, { kind, action: { label, href }, retry: false })` draws the way on (a `ck-action` link, outlined) beside Retry, and leaves Retry out where it cannot help (an allowance that resets tomorrow). An action is kept only for a same-site path or an `https:` link.
- Styles: `.ck-model-*` and the outline of `.ck-failure-action` are in the full `styles.css` (the embedded sheet is at its transfer budget; without it the link is still a full-size `ck-action`).
- For a consumer: nothing breaks; every addition is optional.

## 0.45.1 — 2026-11-21

- Published from GitLab to complete its trusted publishing (no npm login needed for releases from now on). No code change.

## 0.45.0 — `DictationField` with no state in the app: a native form, react-hook-form

Owner, 2026-11-15: anywhere a person types prose there is chatkit's microphone. Forms that post natively (server actions, `name` + `defaultValue`) or use react-hook-form could not take `DictationField` without becoming client state; most of the fleet's remaining hand-made textareas are such forms.

- **Uncontrolled mode.** `value` and `onValueChange` are now optional; new `defaultValue?: string`. Without `value` the text box keeps its own words, posts them under `name` with a native `<form>` or server action (typed and said alike), and a form reset puts `defaultValue` back. Something else writing the box (react-hook-form's `reset()`, autofill) is read back when focus enters the field, so a take appends to what is there.
- **react-hook-form.** `{...register("x")}` and a `Controller`'s `{...field}` spread straight on. New `onChange?(event: DictationFieldEvent)` — the real event for a keystroke, the same shape (`type`, `target`, `currentTarget`, the box already holding the new words) for the microphone, Improve, Undo, `handleRef.setText` and a form reset. `onBlur` now receives a blur-shaped `DictationFieldEvent` (a `() => void` handler is unaffected). `DictationField` is a `forwardRef` component: `ref` is the text box, the same element as `inputRef`, on every React the peer range allows.
- New exported types `DictationFieldElement`, `DictationFieldEvent`.
- `test/browser-field.mjs` drives `demo/field-uncontrolled.html`: a native form post and reset, and react-hook-form itself (register with validation on blur, Controller, `reset()`), each with words typed and said. react-hook-form is a dev dependency only.
- For a consumer: nothing breaks; every addition is optional. A controlled field renders exactly as before.

## 0.44.1 — `Messenger`: Info tells the truth about agents and order

- **Fix:** Info no longer lists an agent as "Not delivered yet" (an agent has a message the moment it is stored), and shows a separate "Delivered" line only when it came before the read.

## 0.44.0 — `Messenger`: "Show text" under a voice message

- New `transport.transcribe(attachment)`: with it, every voice message has "Show text" under its player. The words appear under it on a tap and hide on the next; they are asked for once per page (an `Error` with `userMessage` is shown as said, for a limit or a refusal). `VoiceNote` and `MessageAttachments` take `transcribe` for an app with its own arrangement.
- Labels: `voiceTextShow`, `voiceTextHide`, `voiceTextLoading`, `voiceTextEmpty`, `voiceTextFailed`.
- **Fix:** the styles of Info, "This message was deleted", the "edited" link (0.39), Forward and the pin and mute marks (0.42) were written into `styles/messenger.css`, which the build regenerates from `styles.css`, and so never shipped: those parts were drawn unstyled. They are in `styles.css` now, and `test/browser-messenger.mjs` checks the Info and Forward sheets are styled.
- For a consumer: nothing changes without `transcribe`; the player's markup is the same.

## 0.43.0 — One box: `Composer` and `DictationField` are two shapes of one implementation

Owner, 2026-11-15: one way a person types across every fleet app — the same microphone, the same paperclip, the same look, one implementation, so an agent building an app never picks between two half-equal things. The four steps 0.41 left in the README are done.

- **One frame.** A `TypingBox` (internal, `src/react/typing.tsx`) draws the voice bar, the box, the staged strip, the text, the tools row and the take's problem for both. `Composer` passes its modes, header, footer and send slot; `DictationField` its label, error, Improve and hint. The DOM and class names of both are unchanged.
- **One look for the tools.** The field's tools row is now the composer's (`ck-field-actions ck-tools`). **Visible change:** in a `DictationField` the paperclip and the microphone were bordered, filled circles; they are the composer's bare icons now (a recording microphone keeps its red). Nothing else moves. `test/browser-field.mjs` measures it at 390px, 320px dark and desktop.
- **One set of rules.** The frame and the text share their rules in `styles.css` (`.ck-field, .ck-composer`, `.ck-field-input, .ck-input`); the field's section keeps only its differences. The embedded sheet stays inside its 11,000-byte gzip budget (10,986).
- **One text hookup.** `useTypingText` (internal): the words, the latest-text ref and the microphone that appends to them (`appendTranscript`, `clipToMaxLength`), for both.
- **One submit key.** New `submitKeyAction(event, { shape, busy, locked })` → `"submit" | "block" | "type"` in `@bitbaum/chatkit` (types `TypingShape`, `SubmitKeyEvent`, `SubmitKeyAction`). Both boxes use it. Two small changes in the composer, from the field's rule: an Enter that confirms an IME composition on a browser that reports only `keyCode` 229 no longer sends, and Enter while a take is being recorded or transcribed no longer sends the half-typed draft (the take's words land first; press Enter again).
- **New `Composer` `attachments?: AttachmentsController`** — the staged files held by the app (`useAttachments`), as on `DictationField`. The composer still sends them with `onSend` and clears them after a send.
- **New `DictationField` `attachExtras?: readonly AttachExtra[]`** — the app's rows in the paperclip's sheet, as on `Composer`. Never on a read-only field.
- **New `DictationField` `handleRef?: Ref<DictationFieldHandle>`** — `setText` (kept within `maxLength`), `addFiles`, `focus`, `submit` (runs `onSubmit` with the submit key's checks). `DictationFieldHandle` is exported; `ComposerHandle` is now the same type.
- README: "One box" — what is shared, and the rule: `Composer` sends a message in a conversation; `DictationField` is every other place a person types.
- For a consumer: nothing breaks; every addition is optional. An app that themed the field's buttons through `.ck-field-actions .ck-icon-btn` keeps its override; drop it if it only copied the composer's look.

## 0.42.0 — `Messenger`: forward a message; pin and mute a conversation

- **Forward.** A message's actions offer Forward (new `transport.forward(message, conversationIds)`): a sheet of the viewer's conversations, searchable, up to five (`FORWARD_MAX`), and one Send. The copy carries `forwarded: true` and the thread marks it "Forwarded" (`ForwardSheet`).
- **Pin.** "Pin" / "Unpin" in a conversation's menu (new `transport.pin`). Pinned conversations stay at the top of the list (`sortByNewest` now orders `pinned` first), with a pin on the row.
- **Mute.** "Mute" / "Unmute" in the same menu (new `transport.mute`). A muted conversation shows a muted bell on its row and draws its unread count quietly; the app decides what muting stops (notifications).
- The conversation menu now appears when any of `leave`, `pin`, `mute` exists.
- Labels: `forward`, `forwardTitle`, `forwardSearch`, `forwardSend`, `forwardDone`, `forwardFailed`, `forwarded`, `pin`, `unpin`, `mute`, `unmute`, `pinned`, `muted`, `settingFailed`.
- For a consumer: nothing breaks; each feature appears when its transport method exists. Report `pinned` / `muted` on conversations for them to survive a reload.

## 0.41.0 — `DictationField` gets the composer's paperclip; one way a person types

Owner, 2026-11-15: one way a person types in the whole fleet — the same microphone, the same paperclip, the same paste — and a clear rule for which export to use. OrangeCat's to-do "Add a task" line had a microphone and no way to attach a photo, a file or a screenshot.

- **`DictationField` `attach?: boolean | AttachOptions`** — the composer's paperclip: the Camera · Photos · Files sheet, a pasted screenshot staged, a dropped file, previews with Remove, the same limits and notes, a recording picked as a file transcribed into the words. Off by default; never on a read-only field.
- **`DictationField` `attachments?: AttachmentsController`** — the app holds the staged files (`useAttachments`), reads them at its own submit (`toWire()`) and clears them after (`clear()`).
- New labels on `DictationFieldLabels`: `attach`, `attachMenu`, `remove`, `attachNotes` (the composer's, with the same defaults).
- **One implementation.** The paperclip's wiring (staging, `take`, paste, drop, recordings to the microphone's server leg), the staged strip, the microphone button and the microphone's and paperclip's default words moved out of `Composer` into one internal module (`src/react/typing.tsx`) that `Composer` and `DictationField` both use. `Composer`'s behaviour and public API are unchanged. What is still drawn twice, and the plan to make it one, is in the README ("One box, two shapes").
- README: which box — `Composer` sends a message in a conversation; `DictationField` is every other place a person types.
- `test/browser-field.mjs` on a new fixture (`demo/field-attach.html`) at 390px, 320px dark and desktop: off by default, the paperclip when on, a picked photo and a text file staged, a pasted screenshot staged, Remove, the app's submit reading the files and clearing them, 44px targets, nothing scrolling sideways. `test/render.test.js`: the field's paperclip renders the same inputs as the composer's, with the app's sources and labels.
- For a consumer: nothing changes until you pass `attach`. A field whose `inputProps.onPaste` is set keeps it; it runs before the paperclip's.

## 0.40.1 — one shape for a composer's tools; the one-line field keeps one box

Found on OrangeCat (owner's phone, 2026-11-15).

- **Fix:** in a framed `Composer`, Attach and the microphone were filled, bordered circles while the model chip beside them was a bare icon. They are bare icons now, the same as in the inline composer, and the Messenger's header keeps its own bare icons. Send keeps its fill; a recording microphone keeps its red. `test/browser.mjs` measures that every tool in the framed composer is unfilled.
- **Fix:** `DictationField`, the bug 0.39.1 fixed in the composer. A product that rounds every text `input` and rings every focused control drew a second box inside the field's frame. The field now has no rounding and no ring of its own. `test/browser-field.mjs` loads the field demo inside such a stylesheet (`?host=hostile`) and measures both fields. The shared hostile stylesheet now rounds text inputs too.
- For a consumer: remove any local override that hid this (OrangeCat's `.oc-planner .ck-field-input:focus`). Nothing else changes.

## 0.40.0 — `ChatApp`: the product can draw the chat list in its own sidebar

Asked for on OrangeCat (2026-11-15): with the Cat open, its Bots list and ChatApp's chat rail sat side by side, two lists taking half the screen. A product that already has a sidebar can now put the chats in it.

- **New:** `hostList` — no rail, no drawer and no Chats button; the chat fills the space. Default false: nothing changes for anyone who does not set it.
- **New:** `onListChange(list)` — `{ conversations, state, activeId, busyIds }` on every change (with or without `hostList`). Open and start chats through the handle (`openConversation`, `newChat`), which already existed. Rename and Delete stay in the header's "…" menu.
- `busyIds` arrives as a fresh Set only when its members change, so a host that keeps the list in state does not render in a loop.
- For a consumer: nothing to change.

## 0.39.1 — every `Composer` keeps one box inside a host's base styles

Found on OrangeCat (owner's phone, 2026-11-15), in the Cat chat.

- **Fix:** a product's stylesheet that rings every focused control (`*:focus-visible`) and rounds every `textarea` drew a second, rounded, ringed box inside the composer's own border. The Messenger was guarded; the plain `Composer` was not. The guard now sits on every composer's field (`.ck-input`: no radius; focused, no ring and no outline) and the Messenger's own copy is gone. `test/browser.mjs` loads the chat demo inside such a stylesheet (`?host=hostile`, now one shared demo helper) and measures the focused field.
- A redundant rule that gave the field an accent outline and then removed it is gone; the embedded sheet stays inside its 11,000-byte gzip budget (10,996).
- For a consumer: remove any local override that hid this (`.ck-msgr .ck-input`, `.ck-composer .ck-input`); nothing else changes.

## 0.39.0 — `Messenger`: delivered, read and when; delete for me or for everyone; edit history

- **Delivered is real.** A second grey tick once every other person's device has the message, from `lastDeliveredAt` on participants and a new `delivered` event. The Messenger reports the viewer's own deliveries through `transport.markDelivered(conversationId, at)`: when the list loads, when a thread loads and when a message arrives, once per newer message. An app that reports no delivery keeps one tick until read, as before (`deliveredToAll`, `withDelivered`).
- **Info.** A message's actions offer Info (new `transport.receipts`): each person, when it reached their device and when they read it, with the date when it was not today (`MessageInfo`, `receiptTime`). For an edited message, tapping "edited" or Info shows what it said before (new `transport.edits`).
- **Delete for me / for everyone.** "Delete for everyone" (`transport.remove`) now leaves the message's place in the thread, saying "You deleted this message" or "This message was deleted" (`deletedAt`, `tombstoneOf`), with nothing of what it said; it is not counted as new. "Delete for me" (new `transport.hide`) is offered on any message and removes it from the viewer's view only.
- Labels: `delivered`, `deleted`, `deletedByYou`, `hide`, `hideConfirm`, `info`, `infoTitle`, `readAt`, `deliveredAt`, `notDelivered`, `infoFailed`, `editHistory`, `editedUntil`; `remove` now reads "Delete for everyone".
- **Fix:** a sheet closed by the app (an action chosen) delivered its `close` event a moment later, and that late event shut the next sheet if one had opened in between (found by CI: Delete, then a long press on another message). A close event that arrives while the sheet is open again is ignored.
- For a consumer: nothing breaks. Each feature appears when its transport method exists. An app that removed a message from the thread on `remove` now shows a marker in its place, and should return deleted messages with `deletedAt` (and no words) so the marker survives a reload.

## 0.38.0 — `Messenger`: the Agent mark only under an agent; a message never drawn as nothing

Found on OrangeCat (owner's phone, 2026-11-15), a conversation with a person and the Cat.

- **Fix:** the top bar drew "Agent" and "Cat is in this conversation" under the PERSON's name, so it read "Penguin · Agent". The mark now appears only where the title is an agent (a conversation with only agents). With people here, the line says theirs first and the agent's presence in words: "@penguin · Cat is here" (`labels.agentHere` is now "{name} is here": the old "{name} is in this conversation" was cut off at 390px). `test/browser-messenger.mjs` checks that the top bar marks nobody as an agent under a person's name.
- **Fix:** a message with no words, no card and no files (its files never arrived, or are gone) was drawn as an empty row with only a time and a tick. It now says "This message could not be shown." (`labels.emptyMessage`, new, with a default).
- Demo: a photo whose size the sender's browser could not read is drawn in the 4:3 frame (measured: 288×216 at 390px).
- For a consumer: nothing to change. An app with its own full label set in another language adds `emptyMessage`.

## 0.37.0 — `Messenger`: voice messages people find, and that play everywhere

Owner, 2026-11-15: "sending a voice message doesn't really work." It was in the "+" sheet, under the paperclip, where nobody looks for it; the microphone in the box is dictation (speech into words), and sending a voice was a different thing in a different place.

- **The send slot records a voice message while the box is empty** (`Composer` `emptyAction`): a waveform where the arrow would be, beside the dictation microphone; type a word and it is Send again. A file in the tray keeps it Send.
- **Recorded in the box's place** (`VoiceBar`): Delete, a red dot with the time in whole seconds, Send. **One tap sends**: it stops, uploads and sends; while it uploads it is in the tray with its progress, and a failed upload stays there with Try again. The "+" sheet's Voice message records in the same place.
- **A voice note on a message** (`VoiceNote`) instead of the browser's own audio control: play and pause, a seek bar with a full-height target, the length shown before it is played, 1×/1.5×/2×, one note playing at a time, nothing loaded until Play. In the bubble's own colours.
- **Every phone plays it:** recorded as AAC in MP4 where the browser can (Chrome on Android, Safari), WebM/Opus otherwise (`voiceMimeType`). A WebM voice from Android may not play on an older iPhone; MP4 first is what avoids that.
- **Its length travels with it** (`uploads.add(files, { durationMs })`): Chrome reads back a recording's length as Infinity, so the note showed none.
- **Fix:** the timer rounded, showing "0:01" after half a second, and a take under 0.7 seconds was thrown away without a word, so a quick Send did nothing. The time counts whole seconds, the minimum is half a second, and a take too short to send says so.
- `useVoiceRecording` is the recording without markup; `VoiceRecorder` (the sheet) stays for apps with their own arrangement. The list calls a message of only a recording "Voice message".
- `test/browser-messenger.mjs`, with a fake microphone on a 390px phone: the slot's two roles, recording in place, one-tap send with its length, playback and speed, Delete and too-short, every microphone track closed, 44px targets, and the play button's contrast on both bubbles.

## 0.36.0 — `Messenger`: a message's actions by keyboard; alone with an agent

Found in OrangeCat's full-path review (2026-11-13): Edit and Delete could not be reached without a mouse, the Cat did not answer in a conversation with only the Cat, and such a conversation never showed "Read".

- **Fix:** the "…" beside a message was `display: none` until the message was hovered, so it could not take focus: Tab walked past every message. It is now hidden by opacity, takes focus, is a 44px target and stays on the screen at 390px. Enter opens the same sheet a long press and a right click open (Reply, Copy, Edit, Delete). `test/browser-messenger.mjs` does it with a keyboard alone, at 1280px and 390px.
- **Alone with an agent** (`soleAgent(conversation, viewerId, agents)`: one person, one agent) every message is for the agent. The empty conversation says "{name} answers every message here." (`labels.agentDirect`) in place of "Type @cat to bring Cat in", "Ask Cat" is not offered in the "+", and a message starts "Cat is thinking…" for a named agent without naming it. Whether the agent answers is the app's server: an app must answer every message there, not only a mention.
- **Read, for a message only an agent could read** (`receiptOf(conversation, message, agents)`): read once the agent's own `lastReadAt` is past the message. An app moves that mark when the agent answers (and sends the `read` event). Where a person can read the message, threadkit's `readState` decides as before.
- An agent that is awaited ("is thinking…") is no longer also shown typing.
- For a consumer: nothing to change to get the keyboard fix and the label. `labels.agentDirect` is new and has a default; an app with its own full label set in another language adds it.

## 0.35.0 — `Messenger`: search inside a conversation

- `transport.search(conversationId, query)` puts a search in the top bar. The sheet lists what the server found (who, when, up to three lines; an agent's answer as words, not markdown). Tapping a match closes the sheet, loads earlier pages until that message is there (up to 20), leads to it and marks it. A match further back than that says so.
- **Fix:** a search field (in "New", in the list, and here) took a host's focus ring on the input inside its pill, the same box inside a box as the composer had. Found by looking at the sheet under the hostile host stylesheet; measured there now.
- `test/browser-messenger.mjs`: search for a message that is not loaded, nothing found, the jump, 44px targets.

## 0.34.0 — `Messenger`: voice messages

Owner, 2026-11-13: the Messenger has to stand beside WhatsApp, Telegram and Signal. Speaking a message was the feature most missed: the box could take dictation (speech to words) but not a voice.

- **Voice message** in the box's "+", wherever the app can upload and its policy takes audio: one button to start, the same one to stop, then listen, and "Add to message" or "Record again". The take goes into the tray as a file like any other, so it is uploaded, shown and sent by what already sends a photo, and words can go with it.
- The microphone is open only while recording and is closed on every way out: stop, the take reaching five minutes (`VOICE_MESSAGE_MAX_MS`), the sheet closing. One request at a time, so a second tap cannot open a second microphone.
- WebM/Opus where the browser records it, MP4 on Safari (`voiceMimeType`); the file is called `voice-2026-11-13-2004.webm` (`voiceFileName`). `VoiceRecorder` and `canRecordVoice` are exported for an app with its own arrangement.
- `test/browser-messenger.mjs` records with a fake microphone on a 390px phone and counts every track opened: one while recording, none after stopping, none after closing the sheet mid-take.

## 0.33.0 — `Messenger`: "New" opens on suggestions, and an agent is offered as one

- `transport.suggestions()`: who to offer in "New" before anything is typed (the viewer's own agents, the people they wrote to last). The sheet shows them at once; typing replaces them with the search. Without the method the sheet opens on its hint, as before. Suggestions that cannot be read leave the hint and never an error: nothing was asked for that failed.
- A person of `kind: "agent"` in "New" says "Agent" under its name where a person shows a handle, so nobody picks a bot believing it is a person.

## 0.32.0 — A queued message keeps its conversation; an unanswered question says so

Measured on Loki's own chat on 2026-11-13: three quick messages in a new chat became three conversations, two queued messages vanished on reload, and a question whose answer died with the page showed nothing under it, with no way to ask again.

- **New, pure (`send-queue`):** `takeQueuedFor(queue, conversationId)` takes the next waiting message for the conversation whose turn just landed; `queuedFor` lists one conversation's; `storableQueue` / `serializeQueue` / `parseStoredQueue` keep the words across a reload (a message carrying files is not stored; a damaged store costs the queue, never the chat). For an app with its own chat state.
- **New: `unansweredTurn(messages, state)`** finds the person's last message when nothing is answering it. An optimistic or failed bubble is not one.
- **`ChatThread` takes `unanswered`**: it says "This was not answered…" (`labels.unanswered`) and, with `onRetry`, offers Try again. `ChatApp` passes it, so a reload mid-answer no longer leaves a dead end.

## 0.31.3 — Starters are one column at every width

- The empty chat's starters (`.ck-starters-list`) wrapped into a row of pills of different widths, so on a phone two short ones shared a line and a long one sat alone. The fleet rule "One shape per kind" says a row of choices is never wrapping pills (found in OrangeCat's UX audit, 2026-11-12, auth-firstrun#5). The list is now one column at every width and each `.ck-starter` is a full-width row, text on the left, still 44px tall. Every product's chat changes with it. Checked in `test/styles.test.js` and in `test/browser-app.mjs` at 390px and 1440px.

## 0.31.3 — The Messenger holds its shape inside a product's own styles

Owner, 2026-11-13, a phone screenshot of OrangeCat: "a Frankenstein element". The Messenger had been looked at in its own demo page, where no other stylesheet exists and every profile picture is square.

- **Fix:** a profile photo that is not square was drawn as a tall oval (36×60 in a 36px circle). A percentage height does not resolve inside the avatar's grid; the picture is now pinned to the circle.
- **Fix:** a host's focus ring (`*:focus-visible`) landed on the message field, a box inside the composer. The field has no ring of its own; the composer's border shows the focus.
- **Fix:** a host's minimum size for links (`a { min-height: 44px }`) made the name in the top bar a 44px row and pushed it off its subtitle. Links in a sentence, and the name, are text.
- **Fix:** a host's paragraph rules loosened an agent's answer against a person's. Paragraphs in a bubble take the bubble's line height.
- `demo/messenger.html?host=hostile` loads such a stylesheet and a 300×500 photo; `test/browser-messenger.mjs` measures all four on a 390px phone. The test fails on 0.31.2 in each place.

## 0.31.2 — `MessengerComposerAction` is exported

- 0.31.0 took an app's actions in `MessengerProps` but did not export their type from `@bitbaum/chatkit/messenger`, so an app could not type its own action list (found wiring OrangeCat's "Request money"). It is exported now.

## 0.31.1 — An action's amount sheet takes the app's note length

- `MessengerComposerAction.amount.noteMaxLength`: how long a note the app can keep (140 when not given), so the sheet never lets a person type a note the server would then refuse.

## 0.31.0 — `Messenger`: replies, reactions, and things of value in a conversation

Owner, 2026-11-13: the Messenger has to stand beside WhatsApp, Telegram and Signal, and carry any exchange: information, with or without an agent, and value (money, gifts).

- **Reply.** Every message offers Reply (long press, right click or "…"). The box says whom is being answered, the sent message carries one line of the original above it (`MessengerMessage.replyTo`, `MessengerDraft.replyTo`, `quoteOf`), and tapping that line leads to the original and marks it.
- **Reactions.** `transport.react(message, emoji | null)` switches them on: six emoji in the message's sheet, chips under the bubble with counts, a tap on a chip adds the same or takes yours off. One per person (`withReaction`, `reactionOf`). Shown at once, taken back if the server refuses; other people's arrive as a `reactions` event.
- **Cards.** `MessengerMessage.card` is something of value in the thread: a payment request, money sent, a gift, an offer. The app says what it is, for this reader (title, amount, note, status, the one thing they can do); the package draws every kind in one shape.
- **An app's own actions** (`actions`): "Request money", "Send a gift" in the box's "+", only in conversations they fit (`available`). An action with `amount` gets the package's one "how much?" sheet (a comma is a decimal point; no amount, no send) and then sends words, a card, or both.
- Tests: 3 more in `test/messenger.test.js`; `test/browser-messenger.mjs` drives reply, reactions, a card and an action on a 390px phone, 44px targets included.

## 0.30.0 — `VoiceMode`: talking with a chat, and a microphone that cannot be opened twice

Owner, 2026-11-13: Cat Bot has to be a complete equivalent of Grok Bot, which has a voice mode. The chat could take dictation and read an answer aloud, but not hold a spoken conversation.

- `VoiceMode` (the screen), `useVoiceMode` (the loop) and `voiceModeReducer` (the rules, pure): listening → thinking → speaking → listening. One big button: while listening it ends the person's turn (where the browser's own recogniser runs, a pause ends it by itself); while the answer is read it cuts in. The app passes `onTurn(text) => Promise<answer>` and, if it has one, a studio `speaker`; the microphone options are the composer's own.
- The microphone and the voice follow the phase and nothing else (`voiceModeWants`): never both open, neither open when the call is off. Two takes in a row with nothing in them close the call ("Nothing was heard"), and so do a failed transcription and an answer that never comes, each with its sentence and a "Talk again".
- **Fix, `useDictation`:** a second `start()` before the browser had handed the microphone over opened a second microphone and orphaned the first, whose track stayed live with nothing left to stop it (a double tap on the mic could do it). One request at a time now, and a take cancelled while the microphone was still opening closes it where it arrives.
- `test/voice-mode.test.js` (8, the rules in Node) and `test/browser-voice.mjs` (a real browser with a fake-device microphone, every opened track counted: the loop, cutting in, End, silence, no answer, a dead transcription, 390px and 320px). `demo/voice.html`.

## 0.29.0 — `Messenger`: people talking to people, and to the agents among them

Owner, 2026-11-12, looking at OrangeCat's direct messages on a phone: the Cat had answered in a conversation between two people and "it's hard to tell whether it was the cat or my friend"; nothing said an AI was taking part; "you scroll down and then the half screen is taken"; and nothing could be attached. That messenger was built in the app (about 8,700 lines), so none of it could be fixed for the next product either. This is the messenger as a package.

- `@bitbaum/chatkit/messenger`: `Messenger` (the whole screen), and its parts `useMessenger`, `ConversationList`, `MessageThread`, `MessageAttachments`. The app implements `MessengerTransport` — `conversations`, `messages`, `send`, and whatever else it can do (`upload`, `subscribe`, `markRead`, `typing`, `edit`, `remove`, `people`, `open`, `leave`). No database, websocket or storage in the package. `styles/messenger.css` is the embedded sheet plus the Messenger's section, without ChatApp.
- **An agent is told from a person three ways**: the shape of its face, an "Agent" mark with whom it answered for, an outlined bubble; the top bar says it is in the conversation; a message naming it shows "… is thinking" until it answers, and says so if it never does.
- **Files**: Camera · Photos · Videos · Files, checked against `@bitbaum/threadkit`'s attachment policy before an upload starts, photos shrunk in the browser, progress and Try again per file, pictures and films in a full-screen viewer, a film drawn as its still.
- **The thread**: runs, day lines, a "New" line, ticks from threadkit's `readState`, a failed message kept with Try again, earlier messages loaded above with the reader's place kept, one bubble per message however often it arrives.
- `Composer`: `layout="inline"` (one row: attach · words · microphone · send), `attachmentsAlone` (a message of only files needs no words), `attach.take` (the app takes the files; nothing is read into the page), `attach.accept`, a `"videos"` source, and files dropped onto the box. Defaults unchanged.
- The Messenger's state is one pure function (`messengerReducer`), so its rules are tests that run in Node (`test/messenger.test.js`, 35). `test/browser-messenger.mjs` drives `demo/messenger.html` at 390px, 320px dark and 1280px: the box at the bottom with nothing under it, the thread filling the rest, 16px, 44px targets, no cut words, and every flow above. It found two defects before any product did: a read mark that cleared the badge on screen without telling the server, and a page of history that pulled the reader to the end of the thread.
- New dependency: `@bitbaum/threadkit` (the rules: who may write, how messages merge; it has no dependencies of its own). threadkit 0.1.2 adds the attachment policy, the mention matcher and `readState`; it was merged and tagged on 2026-11-12 but its npm publish was refused (the workflow is not yet the package's trusted publisher), so those three are carried word for word in `src/thread-rules.ts`, with threadkit's own tests (`test/thread-rules.test.js`) and a check against the installed threadkit wherever it already has them. The file says when it goes.

## 0.28.1 — Dictation and Improve respect a field's `maxLength`

A dictated take or an Improve rewrite never leaves the field past its `maxLength`. The attribute only stops typing and pasting; a value set in code went straight past it (found reviewing Loki's converted fields, which set 300 and 1000). `clipToMaxLength(text, maxLength)` cuts at the limit, back to a whole word when one is near, and is exported.

## Unreleased — Your first message no longer pushes the composer off the screen

Found 2026-11-12 on bitbaum.orangecat.ch `/hire/` at 390x844: the contact box is a card holding a `ChatThread`, a receipt link and the `Composer`, mid-page. The thread is short, so the document owns the scroll. Sending the first message pinned the end of the thread to the bottom of the viewport, which scrolled the page UP by about 300px (5310 to 5026) and pushed the receipt and the composer below the fold, with focus still in the hidden text area. Following exists to bring a new turn into view; here it took the box out of view.

- When the document owns the scroll, following only moves the page down: when the end of the thread is already on screen, nothing moves. A thread that scrolls itself, or inside a scrolling panel, is unchanged, and the jump button still goes to the latest turn in either direction, because the reader asked.
- `--ck-follow-gap` (a length, default 0): set on the thread's wrapper or any ancestor, it leaves that much room under the latest turn when the page follows, so a composer under the thread stays in view (`--ck-follow-gap: 10rem`). The browser resolves the length, so rem, em, px and `calc()` all work; unset, negative or invalid is 0.
- The rule from the previous fix holds: while the document owns the scroll and the reader has sent nothing, nothing moves.
- Checked in `test/browser-scroll.mjs` on a new fixture (`demo/scroll.html?owner=page&greeting&below`, the box between 3,000px of page and 1,500px more) at 390 and 1280px: with the composer mid-screen the first message does not scroll the page up and the composer stays on screen; as the thread grows past the foot of the screen the page follows and stops with the thread's end at the bottom of the viewport, or 160px above it with `10rem`, 120px with `6em` at 20px, 90px with `90px`, and at the bottom again with an invalid value. Both checks fail on the code before this fix (the page went up 397px at 390px; with `10rem` the end sat at the bottom). The existing page, panel, ancestor, greeting, screen and missing-root cases pass unchanged.

## 0.28.0 — A refused comment says why

`CommentThread` always said "The comment could not be posted… try again" whatever the server answered, so a comment that was too short or over a rate limit was retried forever (seen on Substrata, 2026-11-12). A transport may now throw `new CommentRefused(words)` from `post` or `remove`; the thread shows those words. Any other error still shows `postFailed` / `removeFailed`, so a raw error or a server's English never reaches a reader by accident. `commentFailure(error, fallback)` is exported for apps that build their own box.

## Unreleased — You can see where you are typing

Found 2026-11-12 on bitbaum.orangecat.ch (`/`, `/hire/`, `/builders/`, `/loki/`): with keyboard focus in the composer's text area there was nothing to see. The text area drops its outline, and the only sign was the composer's 1px border stepping from 90% to 82% grey, 1.5:1 against the composer in light and 1.35:1 in dark with the design tokens, and the same colour focused and unfocused in a consumer's theme. In `ChatScreen`'s floating composer the border did not change at all. WCAG 2.4.7 asks for a visible focus indicator and 1.4.11 for 3:1 against what is next to it.

- While the composer holds focus its border takes `--ck-focus`, which defaults to the secondary ink (`--ck-fg-2`) and so follows the theme: 5.7:1 on the composer in light, 7.0:1 in dark, in every composer shape (comfortable, compact and `ChatScreen`'s dock). Still a 1px border and no ring, so a click into the box looks as quiet as before; the composer keeps its size.
- An app can set `--ck-focus` to its own colour, as with every `--ck-*` variable.
- Checked in `test/browser.mjs` on the demo and the full screen at 390 and 1280px, light and dark: Tab reaches the text area, the border changes, it contrasts at least 3:1 with the composer's own background (computed in the page), and the composer measures the same focused and unfocused. The test fails on 0.27.0.

## 0.27.0 — A form's text area can be `DictationField`: name, error, submit keys, a blur that waits for the words

Loki has 34 text areas made by hand, with no microphone, and they could not become `DictationField` because a form needs things the field did not pass through. Measured in Loki's source (36 text areas): `onKeyDown` 10 (Enter or Cmd+Enter submits, Escape cancels), `maxLength` 9, `id` 7, `autoFocus` 7, `disabled` 5, `onBlur` 2 and `onFocus` 1 (an inline editor saves when focus leaves), `name` 2 (a native form post), `spellCheck` 1, and forms that show a validation error on the field. All new props are optional; without them the markup and behaviour are unchanged, except that a `hint` is now linked to the field with `aria-describedby` and Enter in Improve's box applies the instruction (below).

- `name`, `autoFocus` and `readOnly`. A read-only field draws no microphone, no Improve and no Undo: nothing may change its text.
- `invalid` and `error`: `aria-invalid="true"`, the frame drawn in `--ck-danger` (light and dark), and the error in words under the field as `<p class="ck-field-error" role="alert">`, so colour is never the only sign. `error` implies `invalid`; an empty `error` (`""`, `0`) is none, so a valid field is never drawn as invalid with nothing said. Error and `hint` are linked to the field with `aria-describedby` (`<id>-error`, `<id>-hint`).
- `onSubmit`: the submit keys belong to the package, so a person meets the same ones in every app. Cmd+Enter or Ctrl+Enter in a text area, Enter in a one-line field; never while an IME composition is open, never while disabled or read-only, never while a take is recorded or transcribed. With `onSubmit` set, Enter in a one-line field never also runs the browser's form post (Shift+Enter, during a take, read-only), so a form is not sent mid-take without the words. `onKeyDown` runs first and can `preventDefault()` to stop it.
- `onFocus` and `onBlur` are the whole field's: moving between the text box, the microphone, Improve and its panel is not a blur, so pressing the microphone does not close an inline editor under the person's finger. Leaving while a take is recorded or transcribed is reported after the take's words have gone through `onValueChange`, so a host that unmounts on blur never loses what was said. Waiting for Improve, which disables its own box, is not a blur. A field the host unmounts while its blur is held reports none; its words still arrive. A tap on empty page is a blur; switching to another window or app is not.
- `inputProps` (`DictationFieldInputProps`): `spellCheck`, `autoComplete`, `autoCapitalize`, `inputMode`, `enterKeyHint`, `minLength`, `aria-*`, `data-*`, spread before the managed props so the field's own win.
- Enter in Improve's "What should change?" box now applies the instruction, instead of sending whatever form the field sits in.
- Checked in `test/browser-field.mjs` on a new form fixture (`demo/field-form.html`, a development build under Strict Mode) at 390px and desktop, light and dark: the submit keys, a composing Enter, a suppressed Enter, the microphone and a whole take without a blur, one blur to another element and one to empty page, a blur held until the words land, Improve applied from the keyboard while it works, Enter while listening and Shift+Enter sending no native form, the native form post, and the error seen in both themes with no control under 44px and no sideways scroll at 390 and 320px.

## Unreleased — A greeting on a page no longer takes the page

Found 2026-11-12 on bitbaum.orangecat.ch: `/hire/` and `/builders/` opened scrolled down to the contact box, past the headline and the prices (3,400px down at desktop width, 5,500px on a phone). The box is a `ChatThread` holding one greeting. A thread that short has no scroll of its own, so the document owned the scroll, and `useStickToBottom` pinned the document to the thread's end on mount.

- While the document owns the scroll and the reader has sent nothing, the thread does not move the page and shows no jump button. The reader's first message starts the following, as before. A conversation that already holds a turn from the reader still opens at its latest turn.
- Checked in `test/browser-scroll.mjs` on a new fixture (`demo/scroll.html?owner=page&greeting`, a greeting under 3,000px of page) at 390 and 1280px: the page opens at its top, a resize does not take it, the reader scrolls freely with no jump button, and the first message is followed. The test fails on 0.26.0.

## Unreleased — No microphone on a page that may not use one

A host that sends `Permissions-Policy: microphone=()` (the fleet's starter template, and orangecat.ch for a while) made every take fail with "blocked", a problem the person cannot fix, while every `Composer` and `DictationField` still drew the mic. `useDictation`'s `supported` is now false when the page's policy refuses the microphone, so the mic is not drawn. `microphoneAllowedByPolicy(document)` is exported for apps that draw their own. A browser without the policy API behaves as before. Found by the package audit of 2026-11-12; Loki's widget hand-rolled this check.

## Unreleased — Agents are members: an "Agent" mark and whom it works for

In a room where people and agents both answer, a reader has to know which is which and who answers for an agent's words. `ChatSpeaker` gains `kind: "agent" | "person"` (an agent gets a small "Agent" mark beside its name) and `onBehalfOf` (drawn as "Loki · for Georgy"). Both labels are translatable (`labels.agent`, `labels.onBehalfOf` with `{name}`), both optional, so existing apps are unchanged. The streaming turn shows the same line.

## Unreleased — `attach.sources`: a paperclip that offers only what the backend reads

Solon's chats read words and text files, not pictures, and had to switch attachments off entirely because the paperclip always offered Camera and Photos. `attach={{ sources: ["files"] }}` (on `Composer` and `ChatApp`'s `composer.attach`) draws only the listed sources, and a picture that arrives by paste or drop is refused with the `wrongType` note instead of being staged and dropped by the server. `acceptsImages(sources)` is exported. Default unchanged.

## Unreleased — A server's English never reaches a person in another language

Found 2026-11-10 on Solon's Russian page: the mic failed with the localized "voice input is unavailable" followed by the route's own "Sign in to dictate." Any app whose transcribe route answers in English showed English in every locale.

- `DictationProblem` gains `signIn` (401/403) and `busy` (429); 413 is `fileTooLarge`; everything else `unavailable`. The problem comes from the HTTP status (`problemForStatus`, `problemForTranscription`), and a custom `transcribe` may throw an error with a `status`. Each has an overridable label (`labels.dictation.signIn`, `.busy`; English defaults in `DEFAULT_DICTATION_MESSAGES`). `busy` can be retried like `unavailable`.
- The server's own sentence is no longer shown by default. `voice={{ showServerDetail: true }}` brings it back for a server whose text is localized.

## 0.23.0 — Any text box has the microphone; a thread of comments

Owner, 2026-11-06: every product installs the chat package and the text boxes people actually type in are still made by hand, with no microphone. A package that is installed and not used is no package. This release gives the other two shapes of "a person types words" a component, so there is nothing to build locally.

- `DictationField`: a labelled text area (or one line) with the composer's microphone — Web Speech, the recording fallback, the take shown with its timer and kept for a retry — appending to what is there; 16px text, 44px targets. Optional `improve={{ run, suggestions }}`: one tap on a suggestion, or say or type what to change; working, failure and **Undo** in words, the person's text untouched on failure. No model call and no prompt in chatkit: `run` is the app's.
- `CommentThread`: the conversation under anything. Oldest first, the box is `Composer` (mic, 16px, Enter sends), a `transport` the app implements (`post`, optional `remove`), optimistic removal rolled back with a message on failure, a refused post keeps the draft, comments shown as text with their line breaks, a sign-in link for a signed-out reader, times in a stated `timeZone` so server and browser markup agree.
- `VoiceBar` and `VoiceProblem` are now one implementation inside the package: `Composer` and `DictationField` draw the same take and the same failure line. `Composer` behaves as before (its existing browser checks pass unchanged).
- Styles for both are in `styles.css`, after the ChatApp boundary, so the embedded `styles/chat.css` keeps its size budget (10,464 bytes gzipped, unchanged).
- `test/browser-field.mjs`, on a new fixture page: a mic in every field and in the comment box at 390/320/1280px light and dark, 16px, no control under 44px, no sideways scroll, mic words appended to typed text, Improve in one tap, Undo, an improve failure that keeps the text and the instruction, a comment posted, listed, removed, and a refused one that keeps its draft.

## 0.22.1 — Back at the bottom by hand, the jump button goes; chips answer the question

- `REPLIES_INSTRUCTION`: when an answer ends on a question to the person, the replies are short answers to it, never the question repeated and not next steps. Found 2026-11-01 on Diplodoctor's live model: under four questions about a sore finger, the chips were "I have more info" and "Consult a doctor", and a tap answered nothing (2 of 9 chip sets were answers; 7 of 9 with this sentence added).

- A finger rocks back a pixel or two as it lifts. `useStickToBottom` read that last touchmove as "scrolling up" and paused following, so a reader who scrolled back down to the latest message by hand was left with the jump button sitting over the reply chips, and a tap on it did nothing: there was nowhere to jump to. Found 2026-11-01 in OrangeCat's Diplodoctor chat on Android. Where the gesture ends now decides: a touch that lifts at the very bottom (`isAtBottom`, 16px — far tighter than the follow threshold, so a deliberate small scroll up still pauses), or any downward scroll that arrives there (a fling running on after the finger lifted), is following again.
- Checked in `test/browser-scroll.mjs` on `ChatScreen` at 390px with real touch input: read up, come back down by hand with a 2px lift-off wobble, the button is gone; read up again, a TAP (not a scripted click) on the button lands at the latest message. The test fails on 0.22.0.

## 0.22.0 — The microphone listens until you press done, in every product

- With a server leg (`transcribe` or `transcribeUrl`) and no `prefer`, a press of the microphone now records until the person presses done, and the server transcribes. It used to start on the browser's recogniser, which on Android ends the take at the first pause whatever `continuous` says. Found 2026-11-01 in OrangeCat's bot chats: the composer there passed no `prefer`, so a person speaking to Causius was cut off after one or two seconds, while the Cat's composer (`prefer: "server"`) in the same app listened to the end. The same microphone now works the same way wherever it has a server leg. `prefer: "browser"` keeps the old order for an app that wants it; with no server leg nothing changes.
- `dictationLeg({ prefer, hasServer, canRecord, hasRecogniser, recogniserDead })` is the rule, exported and tested.

## 0.21.5 — A sheet taller than the screen scrolls inside it

- `Sheet` had no height cap (the native `<dialog>` cap is overridden so a bottom sheet can reach the edge), so a panel taller than the viewport grew past the top of the screen: OrangeCat's New bot sheet, a shelf of five bots over the name, shape and colour form, opened with its title, its close button and its first row cut off above the viewport on a phone and on a 900px desktop (found 2026-10-31). The dialog and its panel are now capped at the viewport and the panel scrolls, with its head in view and the page behind it not scrolling along. Checked in the browser test with a sheet made 3,000px tall.

## 0.21.4 — Any product's source handle is a chip

- Citation handles were read only as `[F1]` and `[D1]`. A product that numbers its sources by its own letter showed the bare handle in the answer, with no chip, no link and no sources row: Solon's law answers (`[L1]`, every answer since the law chat shipped), found 2026-10-31. Substrata had met the same limit and rewrites its `[W12]` to `[D12]` before display (`lib/chat/web-citations.ts`); that rewrite is no longer needed. A handle is now one or two capital letters and a number, the same pattern `speakableText` already dropped for Listen. Without a citation map, an answer is not grounded and `[A1]` is just words, so it is shown as written; in a grounded answer an unknown handle is still dropped.

## 0.21.3 — A bare reply array, with no fence, is still the replies

- `extractReplies` took the replies only from the fenced block the instruction asks for. A model that forgets the fence and ends its answer on the bare JSON array instead (`["Ask if notice was respected", "Consult a lawyer"]` as the last paragraph; Causius's answers in OrangeCat's companions home, 2026-10-30) showed that array as text in the bubble. A complete array of two to six short strings as the last paragraph is now read as the replies and taken out of the text, once the answer is complete; while streaming it is left alone, since it may still be growing, and an array inside an answer (data, code) is never touched.

## 0.21.1 — The footnote is a `div`, not a `p`

- `ChatScreen`'s `footnote` was wrapped in a `<p>`. A product that put a panel, a form or its own paragraph in it (Substrata's "Send evidence" and key panel) produced HTML a browser repairs while parsing, so React found a different tree in the browser than the server sent and threw hydration error #418 on every load of `/chat` (found 2026-10-27, reproduced in a development build: "In HTML, <p> cannot be a descendant of <p>"). The wrapper is now a `<div class="ck-screen-footnote">`; the class and its styles are unchanged, so a one-line footnote looks the same.

## 0.21.0 — `attach.readFile`: the app's own reading of a picked file

- The composer and `ChatApp` read images and text and refused every other file, so an app that reads PDFs (`@bitbaum/chatkit/pdf`) could not use the paperclip, paste, drop or `ChatAppHandle.send` for them without a bridge. `attach.readFile(file, { limits, notes, images, room, progress })` returns the attachments to stage (one file may become several), a note, or `undefined` to leave the file to chatkit.
- Files are read one at a time, so `images` and `room` count a file before it. `readAttachmentFiles` is the same for code outside the box.

## 0.20.1 — Files opens the file browser on Brave for Android too

- `ATTACH_SOURCE_INPUT.files` asks for documents (`FILES_ACCEPT`: PDF and text) instead of nothing. An empty `accept` means "anything"; Brave on Android answered it with Camera, Recorder and "Photos & Videos" and no file browser, so a PDF could not be picked at all (OrangeCat, 2026-10-27). `FILES_ACCEPT` is exported from `@bitbaum/chatkit/attach`.

## 0.20.0 — PDFs a person attaches

- `@bitbaum/chatkit/pdf`: `readPdf(file, { maxSheets, assetsUrl })` reads a PDF in the browser. A PDF with a text layer comes back as text with page markers; one without (slide images, scans) as pictures of its pages, four to a sheet. Found on OrangeCat 2026-10-27: a 17-slide investor deck with no text layer could not be shared with the Cat at all.
- `chatkit-copy-pdf-assets <dir>`: copies pdf.js's worker and decoders where the app serves static files. Without it, JPEG 2000 pages (macOS's compressed PDF export) draw blank.
- Pure helpers for tests and an app's own wording: `isPdfFile`, `isTextRich`, `joinPageTexts`, `planSheets`, `sheetName`.
- New dependency: `pdfjs-dist` (loaded only when a PDF is read).

## 0.19.0 — ChatApp: what the first four products could not do with it

From the adoption PRs' own lists (bitbaum/heidi#226, bitbaum/orangecat#1447,
bitbaum/solon#309, bitbaum/substrata#262). All additive; 0.18 props behave as
before.

- `ChatApp` takes a ref: `ChatAppHandle` — `send(text, attachments?, { newChat?, chips? })`, `fill(text, files?)`, `focus()`, `newChat()`, `openConversation(id)`. `send` reads `File`s like the paperclip and, if one cannot attach, sends nothing and fills the box with the reason instead.
- `initialMessage` (sent once, in a new chat, after the list loads; StrictMode-safe) and `deepLinkParam` (fills a new chat's box from `?q=` and takes it off the address; sent only with `deepLinkAutoSend`). The chat from before the reload is not reopened over either.
- Retry re-sends the failed turn's pictures and files, not only its words.
- A failure is per turn: throw `ChatTurnError(message, { kind })`; the bubble shows its message and keeps `ChatMessageData.failure`. Other errors still show the `failed` label, never their raw message, unless `failureMessage` maps them. `chatTurnFailure` is the rule, exported.
- `stopKeepsPartial` (default true) and, per turn, `turn.stopKeepsPartial(keep)`.
- `Starter` may be `{ text, label?, lang? }`, and every object starter takes `lang` (set on the button). `starterParts` exported.
- `historySlot` (under the chat list's search box) and `historyEmpty` (instead of "No chats yet").
- `Composer attachExtras` / `AttachMenu rows`: the product's rows under Camera · Photos · Files, one anatomy; with `attach: false` the sheet holds only them.
- `ChatMessageData.chips` on the person's message, from `chipsFor` (or `send(…, { chips })`), shown at once and kept with the message.
- `onTemporaryEnd(chatId)` when a temporary chat is left, the page is hidden or ChatApp unmounts; `turn.chatId` is the same id.
- `renderFooter(m, { isLatest, index })` in `ChatThread`; in ChatApp also `send` and `fill`.
- `thread.after`: content after the last turn, inside the thread.
- `Composer handleRef` (`ComposerHandle`: `setText`, `addFiles`, `focus`, `submit`), and `readAttachmentFile` — the one file reader the composer and `send` share.
- The live answer's Stop button is a 44px target (it was 36px).

Left to products, on purpose:

- Translated sets of ChatApp's own words (Solon): every label is a prop; a product owns its language files, and chatkit shipping five locales would be a second copy of each product's dictionary.
- Replies as `{ label, say }` (Heidi): chips whose label differs from their sentence are product UI; `renderFooter`'s `send` makes them one tap without changing the reply format every model is told to emit.
- The hidden server row for a temporary chat (OrangeCat): ChatApp says when the chat ends; what the product stored and how it deletes it stays the product's.
- Pinned chats, by-project lists, hands-free voice (Loki): not asked for by these four; still tracked in "Moving a product onto ChatApp".

## Earlier

- The scroll owner now handles DOM environments without `document.scrollingElement`; when a previously scrollable thread loses its scroll container, the stale listener is cleaned up safely instead of crashing. A browser regression fixture covers the transition after a prior owner was selected.
- `ChatApp` (`@bitbaum/chatkit/react`): the whole chat app — header, chat list (drawer on a phone, rail when wide), New chat, Temporary chat, titles, rename and delete, the open chat restored on reload, turns that keep running in the background, the queue, attachments on by default. Additive: `ChatScreen`, `Composer` and `ChatThread` are unchanged.
- `ConversationStore` with `localConversationStore` (device, versioned, never throws) and `httpConversationStore` (REST); `deriveTitle`, `groupConversations`, `filterConversations`, `formatConversationDate`, `pickRestored`, `copyConversations`.
- `ChatMessageData.attachments` draws what the person sent above their bubble; `Composer stagedPosition="above"` stages pictures above the text.
- `docs/fleet-chat-matrix.md`: every product's chat, side by side.

- Embedded conversations now let scroll gestures reach the actual page or ancestor scroller. Reading an older answer stays stable through status updates, arriving assistant turns and resizing; a new user message or the return-to-latest action resumes following. The same behavior is covered in page, panel and nested browser fixtures.
- Release verification installs the browser required by the package's own checks.
