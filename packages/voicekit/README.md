# @bitbaum/voicekit

A person speaks; you get a transcript plus **who / what / when / where**, in
German, English, French, Italian, Russian and Spanish. It is for "speak a
report, get fields". The text box with a microphone stays chatkit's
(`Composer`, `DictationField`).

## The rule everything follows

**Nothing is made up, and nothing leaves the server without a reason you can
name.** A field nobody said is `null` and listed in `missing`. A value needs a
quote from the transcript. A date comes from rules reading the speaker's words,
never from a model. A police report, complaint or appeal stays on the server
unless the person opts in on screen.

## Install

Private until a first npm publish: use it from the kits workspace
(`"@bitbaum/voicekit": "workspace:^"`) or pin it from git. `dist/` is committed.

The Groq speech leg and the model step need `@bitbaum/ai-kit` >= 1.37 (optional
peer). The local speech server needs nothing.

## Example

```ts
import { createIntakeHandler } from "@bitbaum/voicekit/server"; // the route
import { createRecorder, sendRecording } from "@bitbaum/voicekit/client"; // the page

export const POST = createIntakeHandler({ authorize, app: "SOLON" });

const recorder = createRecorder();
await recorder.start(); // the person presses "record"
const audio = await recorder.stop(); // ...and "stop"
const { transcript, fields } = await sendRecording({
  audio,
  endpoint: "/api/intake/voice",
  locale: "de-CH",
  kind: "police_report",
  extract: true,
  consent: { externalProcessing: tickedOnScreen },
});
```

Show the transcript and let the person correct it before anything is submitted.
Swiss German comes back as Standard German (`transcript.verbatim` is `false`).

## Entry points

| Import | What is in it | Runs in |
|---|---|---|
| `@bitbaum/voicekit` | types, `extractFields`, `extractWhenByRules`, `resolvePrivacy`, `PRIVACY_NOTE`, `quoteOccurs`, `VoicekitError` | anywhere |
| `@bitbaum/voicekit/server` | `transcribe`, `createIntakeHandler`, `localHealth`, `aiKitLlm` | a Node route |
| `@bitbaum/voicekit/client` | `createRecorder`, `sendRecording` | the browser |

## A route with auth and a rate limit (Solon)

The handler has no auth, same-origin check or rate limit of its own.
`signedInUser` stands for the app's own lookup (in Solon: `isSameOrigin`, then
`resolveActor`).

```ts
import { slidingWindow } from "@bitbaum/limitkit";
import { createIntakeHandler } from "@bitbaum/voicekit/server";

const limiter = slidingWindow({ limit: 10, windowMs: 10 * 60_000 });

export const POST = createIntakeHandler({
  app: "SOLON",
  authorize: async (req) => {
    const userId = await signedInUser(req);
    if (!userId) return { ok: false, status: 401 };
    if (!limiter.check(`voice:${userId}`).allowed) return { ok: false, status: 429 };
    return { ok: true, userId };
  },
});
```

The request is multipart: `audio`, `locale`, and optionally `kind`,
`extract=1`, `consent=1`. The answer is `{ transcript, fields? }`. An error is a
status and `{ code }`, never a sentence.

| Code | Status | Meaning |
|---|---|---|
| `empty` | 400 | no audio |
| `bad-request` | 400 (405 for a wrong method) | not a readable form |
| `unauthorized` | 401 or 403 | `authorize` said no |
| `privacy-refused` | 403 | Groq forced for a local-only call, or a local URL that is not loopback |
| `too-large` | 413 | over `maxBytes` (8 MiB) |
| `busy` | 429 | the rate limit, or the local queue is full |
| `transcription-failed` | 502 | the engines failed |
| `extraction-failed` | 502 | even the rules could not run |
| `not-configured` | 503 | Groq forced without a key |
| `local-unavailable` | 503 | the local server is down |

A route made for one kind can set `schema: { kind: "police_report" }`. A form
that sends another kind does not loosen it.

## Privacy

| Kind | Default | With the person's consent |
|---|---|---|
| `police_report`, `complaint`, `appeal` | local-only | standard |
| no kind | local-only | standard |
| `request`, `law_proposal`, any other | standard | standard |

The table of kinds is open: a misspelt kind such as `police-report` is "any
other". Set `policy: { fallback: "local-only" }` if unknown kinds must stay local.

- **standard**: audio goes to Groq (`whisper-large-v3-turbo`), and to the local
  server if Groq fails or has no key. The transcript may go to the ai-kit free
  chain (Groq, OpenRouter) for the fields.
- **local-only**: audio goes to the local server on loopback and nowhere else.
  If it is down, the call fails with `local-unavailable`. Fields come from
  rules, which fill **only "when"**; ask the person for the rest.
- **Consent** is `consent.externalProcessing === true`, set from a choice made
  on screen for this take. An explicit `privacy: "local-only"` beats it.
- **Override per kind** with `policy: { byKind: { request: "local-only" } }`.
- **No audio retention.** Nothing is written to disk and the kit logs engine,
  model, size, time, outcome and mode, never text. The one exception is the
  `retainAudio` hook, off unless you pass it.
- Put `PRIVACY_NOTE[lang][mode]` in your privacy text. The `fr`, `it`, `ru` and
  `es` wording is machine-drafted: have a person read it first.

## Fields

`extractFields` uses a model only when the privacy is `standard` and an `llm`
is given; otherwise rules. Without a `privacy` argument it follows
`schema.kind`, and without a kind it is local-only.

Rules give `when` only when it is unambiguous: `"YYYY-MM-DD"` for a day, a full
timestamp with offset for a time or part of day (morning 08:00, noon 12:00,
afternoon 15:00, evening 18:00, night 22:00; zone `Europe/Zurich`). A weekday
is the last past one, confidence 0.6 at most. Two different days or "next
Monday" give the words and no date; a range of times keeps only the day.

## Operator note: the local speech server

Evig's faster-whisper server, `127.0.0.1:5111` (`VOICEKIT_LOCAL_URL` overrides,
loopback only).

- It has no authentication; loopback is the only protection.
- It holds one global model. voicekit never sends `?model=`, runs one call at a
  time and lets three wait. That queue is per process, not across apps.
- An app in a container cannot reach the host's loopback.
- The first call after a quiet spell is slow (timeout 60 s).

**Solon** is on `@bitbaum/ai-kit` ^1.33.0 and needs >= 1.37 for the Groq leg.

## Not in 0.1

No React component, no storage, no geocoding, no word timings, no guessing of
who or where by rules, no spelled-out numbers ("halb acht") in rules mode, no
"tomorrow". Silence artefacts are recognised from ai-kit's list, which covers
German and English phrases.
