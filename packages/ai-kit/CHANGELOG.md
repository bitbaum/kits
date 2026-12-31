# Changelog

This retrospective record was added on 2026-10-27 from the immutable sources
linked below. Git commit dates are source dates, not inferred npm publication
dates. A GitHub release does not itself establish npm publication.
Application adoption and deployment evidence are tracked separately.

## 1.50.0 — 2026-12-31

- **A model is priced by its id alone: `priceOfModel(id)` and `costOfUsage(id, tokens)`.** `priceOf` wants the vendor and the id as the list spells it, which is what a call through the kit has. An agent's transcript has neither: it says `claude-opus-5-6-20261201`, a catalogue says `anthropic/claude-opus-5.6`, a tool adds `[1m]`. Loki priced such ids from a table of its own, by a part of the id: every `claude-sonnet-5…` at $3 and $15 and every `claude-opus-5…` at $5 and $25 per million tokens, where the page says $2 and $10 for Sonnet 5, 5.5 and 5.6 and $4 and $20 for Opus 5.5 and 5.6. Now the whole id has to be a model of `PRICE_LIST`: a vendor prefix, a dated snapshot, a window size in brackets and dots for hyphens are read through, a longer or newer id is not priced by its neighbour, and a variant after a colon is not priced. `null` is "not priced".
- **Claude's rows carry the prompt cache's prices** (`cacheRead`, `cacheWrite` for the cache kept five minutes, `cacheWrite1h` for the one kept an hour), typed from the table of the page of 31 December. A read is a tenth of the input price on the earlier models, a twentieth on Opus and Sonnet 5.5 and 5.6 and a fortieth on Fable 5.2, so one share for every model overstates what an agent's run cost by two to four times on the tokens it uses most. `costOfUsage` counts each kind at its own price, and answers `null` when the model used a kind its row has no price for. `costOf` and the usage log's `costUSD` are unchanged.
- **Seven earlier Claude models are in the list**, read from the same page that day, their ids from the vendor's status page, which has them as active: Opus 5 ($5 and $25), Sonnet 5 ($2 and $10; the page says the rise to $3 and $15 announced for 1 September «will not occur»), Opus 4.8, 4.7 and 4.6 ($5 and $25), Sonnet 4.6 ($3 and $15) and Haiku 4.5 ($1 and $5). None is cheaper than Haiku 5.5 or dearer than Fable 5.2, so what the market says a question costs with a Claude key stays as it was. Fable 5.1 and 5 are left out for that reason, Opus 4.5 because it leaves on 22 January 2027.

## 1.49.1 — 2026-12-31

- **The prices were read again on 31 December, each page as it is that day.** The fleet's daily check had ended red since mid December: the rows of 15 November were older than the 45 days it allows. All four pages were opened and every row that names one was compared. Per million tokens, in and out:
  - **Gemini 3.8 Flash and 3.6 Flash: $1.50 and $7.50**, from $0.75 and $3.75. The page says the old price holds «through December 31, 2026» and the new one starts on 1 January 2027. The list has the new one: no product has this version before that day.
  - **Gemini Carbon: $4 and $20**, from $2 and $10. That is the rise of 1 December, which the list named in a comment and did not make.
  - **`gemini-4-argon` left the list.** Google's price page no longer has it; its deprecations page says requests to it are answered by `gemini-4-carbon`, at Carbon's rates, since 15 December. A call that still names it is counted as unpriced, and it is no longer offered beside the others. **New: `gemini-4-neon` ($3 and $15) and `gemini-helium` ($1.50 and $7.50)**, which the page lists now.
  - **`grok-build-0.1` left the list**: xAI's release notes say it reached its end of life on 19 November. Grok 4.7, 4.6, 4.5 and 4.3 cost what they did. xAI moved its pages, so their source is now `docs.grok.com/developers/models`, where the old address sends a reader.
  - **Unchanged**: OpenAI's embedding model and its eleven chat models, Claude's six models, and the line of Gemini's free tier in the market. Their day moved because they were compared, not because they were due.
  - In the market, one question with a Google key now costs from $0.015 to $0.04, where the list said $0.0075 to $0.0208; with an xAI key from $0.011, where it said $0.0088.
- **A page has one day.** On 28 December two pages were opened for their new models, and the rows already there kept the day of 15 November, compared with nothing. A test now refuses two days for one page, and `prices.ts` says how a page is read again: open it, compare every row that names it, only then move the day; a model the page no longer lists leaves the list.

## 1.49.0 — 2026-12-31

- **A silent link gets company (`hedgeMs`).** `walkWithBudget` and `runTurn` asked one link at a time, each for its whole limit: live on Heidi on 2026-12-31 two free links that never said a word cost 20 s each before a third was asked, and the reader got «could not answer». With `hedgeMs` set (`HEDGE_MS`, 4 s, is a good value) a link that has not called `alive()` by then is joined by the next one, at most two at a time; the first to speak leads, the other is aborted through the new `signal` (the attempt's fourth argument, `TurnAttempt.signal` in `runTurn`) and is not benched for it. A failure before anyone speaks still starts the next link at once. Off by default: it is only right for an attempt that reports its first word, passes `signal` on and shows nothing before then. Without `hedgeMs` nothing changes.

## 1.48.1 — 2026-12-28

- **A turn that asked nobody says so in its message.** `TurnUnanswered` took the text of `ChainExhaustedError`, which for a call without failures reads «every provider is missing its key». That is true of a server without any link and of nothing else: a call that stepped back (`deferred`), found every link at its limit (`crowded`) or could not stay with its model (`gone`) was logged as a missing key, and sent whoever read the log looking for one. The message now names what happened and, when a refusal said, when the first link is back. `reason` and `retryAt` are unchanged, and they stay what code should read.

## 1.48.0 — 2026-12-28

- **`ask()` remembers a failed link for its limits only, unless told otherwise.** 1.47.0 kept everything in the one memory: a link that answered empty, did not answer within `timeoutMs` or failed sat out for the next caller, the product's chat included. That is right between calls that are alike and wrong for a short check: one that asks for 40 tokens gets an empty answer from a model that thinks first, and that would bench the model for ten minutes and more for the chat, where it may be the only one good enough for a task. By default `ask` now keeps what is true whatever is asked next (the wait a rate limit named, the day's free requests being spent, an output limit a refusal named, a model that is gone), which is what a bare `complete()` with a cooldown did. `remember: "faults"` keeps the rest too, and then an answer forgives it. A product that relied on 1.47.0 says `remember: "faults"`.
- **`TurnMemory.limited(link, error)`**: `failed` without the bench.

## 1.47.0 — 2026-12-28

- **`ask()`: one answer through one door, and every call says who asks, what for and whether a person is waiting.** `complete()` was never told any of the three, so each product put its own cooldown around it and none could step back for another, on a free key all of them share. `ask` is `complete()` with `app`, `feature` and `priority` required, planned by the owner of a turn: a link that just refused, answered empty or timed out is left out by the next call, whichever part of the product makes it; a `background` call asks no link that is refusing here or in another app on the machine, and ends as `deferred`. The order of the links stays the product's own, every link is asked for the whole length, and the spend rules are the walk's. A reader's own key is asked whatever the deployment's link of the same name just did. It throws `TurnUnanswered` (a `ChainExhaustedError`) with `crowded`, `deferred` or `failed`.
- **The usage log says which calls nobody waited for**: `background: true` on a line, from `ask`, or from the new `background` option of `complete()`, `completeStream()` and `transcribe()`, where it is a label and nothing else.
- **`planTurn` and `runTurn` take `keepOrder`**: a link is left out or asked, never moved. `TurnMemory.served` takes `null` for an answer read whole, so a long answer does not make a link read as slow.

## 1.46.1 — 2026-12-28

- **`alternatives` offers no second plan to somebody who is signed in.** With a tool that does not say on which plan it is, the company's plans were offered as if the person had none.

## 1.46.0 — 2026-12-28

- **`@bitbaum/ai-kit/market`: what a person has, what it costs, what else would do, and how to get it.** The package knew keys and prices per token; it knew nothing of the plans people pay for, the API money some plans bring along, or what is free. Now:
  - `AI_OFFERS`: free tiers, plans and keys, each with its price, the page it was read on and the day; `staleOffers` names those due to be read again;
  - `reach` says from the company's own terms whether another program may use a plan (a sign-in, only the company's own tool, only programs it named, or nothing said);
  - `aiAccounts` puts together what a person has: `claudePlanWord` and `codexPlanWord` read the plan from what the tools say about their sign-in, one word and nothing else. Where a word means several plans ("pro" at ChatGPT), `couldBe` has them all and `plan` stays empty;
  - `readBalance` asks a company about one key where it answers (OpenRouter, DeepSeek) and gives the page where it does not;
  - `alternatives` lists what a person does not have and the product may use, by what it costs. There is no field by which a company could stand higher;
  - `costOfWork` prices the same work at every model with a known price; `typicalCost` says what one question costs at one company, and keys are ordered by it.
- **Prices read again on 28 December**: OpenAI's chat models, Claude Opus and Sonnet 5.6, DeepSeek.

## 1.45.0 — 2026-12-28

- **A free model can be kept for the app that needs it: `AI_RESERVED_MODELS`.** One free key serves every app on a machine and Groq counts its day per model, so the app with the longest prompts spent the strongest model's day for all of them, and the one app that needs that model (a course whose corrections only a model above its measured floor may write) found it empty by noon. A deployment can now say whose it is, in its shared env: `AI_RESERVED_MODELS="groq/openai/gpt-oss-120b=HEIDI"`. No other app's `usableChain` then holds that link, and the walk refuses it without a request when a caller hands it one anyway (a pinned model, a chain built by hand); the rest of their chains is unchanged. A reader's own key and a paid link are never bound. Read at call time. Unset, which is the default, nothing is kept and nothing changes. New exports: `reservations`, `reservedFor`, `mayAsk`, `RESERVED_MODELS_ENV`.

## 1.44.1 — 2026-12-26

- **`looksLikeSilence` knows five more captions.** "Merci.", "Grazie.", "Thank you for watching." and the subtitle community's credit in German and French: what Whisper writes over silence in French and Italian. They come from Skif's own copy of this list, which Skif now drops.

## 1.44.0 — 2026-12-26

- **`transcribe`: `onQuota` and `segments`.** A transcription now reports what the vendor disclosed about its limits, on an answer and on a refusal, the way `complete` does: speech draws on the same account as chat. `segments: true` asks for the vendor's segments (start, text, its estimate that nobody spoke) without the heavier word timings; they are on `raw`. Both are what kept Loki's own Whisper request alive beside the package's.

## 1.43.0 — 2026-12-25

- **`runTurn`: the turn has an owner.** Which link is asked first, how long each may take, what is remembered about one that just failed, and who steps back when the free allowance runs low were written in every product, so a fix reached one of them. Taken from Heidi's chat, once (`turn.ts`):
  - `planTurn` skips a link that is refusing or benched after an empty answer or a timeout, then orders by the caller's rating and by measured speed;
  - `walkWithBudget` gives each link its own limit and the turn one budget (40 s by default);
  - `TurnMemory` holds it per process (`sharedTurnMemory`) or is handed in;
  - `priority: "background"` never asks a link that is refusing, here or in another app on the same machine (read from the shared usage log), and ends as `deferred` without spending a request;
  - `within: "link"` keeps a person's pick from being replaced, and a pick that is not in the chain ends the turn as `gone` instead of falling open; `fatal` stops a retry after something already ran and holds nothing against the link;
  - a turn nobody answered throws `TurnUnanswered` with `crowded`, `deferred` or `failed`, and when to try again.
    Nothing existing changes: `complete()` and `completeStream()` are asked one link at a time from inside `attempt`.

## 1.42.0 — 2026-12-25

- **A short answer no longer comes back empty from a free OpenRouter model.** Those models think first, out of the same `max_tokens`, so a call asking for 120 or 300 tokens got a 200 with nothing in it and the link looked broken. `linkMaxTokens` now gives every `:free` model there at least 4000 (`FREE_THINKING_ROOM`); they are rationed by requests, not tokens. A provider's own cap still wins, other vendors are asked exactly as before, and an app changes nothing.

## 1.41.0 — 2026-12-24

- **A spent day of free OpenRouter requests is asked once, not on every call.** The account has 50 a day over all `:free` models and refused requests count, so every message on a full day took one more from every product. After «free-models-per-day» those models are skipped with that key until UTC midnight (`free-day.ts`); `onLinkFailure` still hears a daily 429. Nothing to change in an app. «per-day» is also read as a daily limit now, where only «per day» was.

## 1.40.2 — 2026-12-24

- **The free OpenRouter list is current again.** `cohere/north-mini-code:free` answers 404 and is removed. `z-ai/glm-5.3:free` and `prime-intellect/intellect-4:free` are added behind the two proven models. On a day Groq's daily allowance was spent, Solon had only two named models left, and both were queued or refusing.

## 1.40.1 — 2026-12-24

- **A deadline covers the whole reply.** `timeoutMs` stopped counting at the response headers. OpenRouter sends those at once and blanks while a free model waits its turn, so `complete()` hung on the first queued link and never reached the next (every text call on Solon, live). A deadline a caller sets now runs to the last byte; with none set, a reply that has begun gets two minutes.

## 1.40.0 — 2026-12-24

- **A connected server's tools say whether they only read** (`@bitbaum/ai-kit/mcp`). `listTools()` dropped each tool's `title` and `annotations`, so a caller could not tell "see the agenda" from "publish the site" and had to guess by name. Both are passed on now; only real true/false hints, and a missing hint stays missing. For Virgil on Tlonix, which reads by itself and asks the person before anything else.

## 1.39.1 — 2026-12-23

- **Pictures reach Groq.** `freeChain()` declared every Groq model blind, so each picture went to the one OpenRouter model and failed with it (Libhaven's shelf photos, live). `qwen/qwen3.8-27b`, already in the chain, reads images; it is now named in `visionModels`. `check:vision` lets a reasoning model think before it answers.

## 1.39.0

- Add the server-side `@bitbaum/ai-kit/connections` API for app approvals, shared monthly USD limits, and usage reservations. A host provides authenticated identities, a credential vault, and a durable ledger.

## 1.37.1 — 2026-12-08

- **A retired free model removed from `freeChain`.** OpenRouter now answers `nvidia/nemotron-3-super-120b-a12b:free` with 404 "This model is unavailable for free"; every app still walked to it first on the OpenRouter link, spending a refusal per turn, and Loki's model menu offered it. The other four free links are unchanged.

## 1.37.0 — 2026-12-07

- **A paid plan on a key the vendor caps** (`@bitbaum/ai-kit/plan-keys`). The owner's rule: charge from day one, never be billed for a runaway model. `createPlanKey` makes one OpenRouter key per paid pass through the management API, with `limit` = what the pass includes, no calendar reset (a 30-day pass would get a second allowance on the 1st) and `expires_at` = the pass's end; OpenRouter refuses everything past either. `retirePlanKeys` switches off a reader's older keys in one app only (keys are named per app, since one account serves several). `planKeyRemaining` reads what is left from OpenRouter itself. `planFunding` compares the prepaid balance with every live plan key across apps, so a pass is never sold beyond the money behind it. `planChain` turns the reader's key into `chooseChain`'s `plan` links, the key living only in the returned env. `claudeCodeGatewayEnv` runs a coding agent on the same capped key through OpenRouter's Anthropic-compatible endpoint, the direct login emptied. Inert without a management key.
- **Wire rules** (`@bitbaum/ai-kit/wire`, also exported from the root). `wireModelId`: Anthropic's API answers a catalogue id written with a dot with a 404; `byokChain` now sends its own spelling. `refusesSampling`: current Claude models refuse any `temperature`; `complete()` and `completeStream()` now ask the same link once more without it instead of failing the link. Found on Loki's first real Anthropic key, where every Claude turn fell through to another vendor.

## 1.36.0 — 2026-12-07

- **Offline eval runner** (`ai-kit eval`, `@bitbaum/ai-kit/eval`). For the December frontier-model eval: an app's real prompt chain runs on the free chain and on Claude Sonnet/Opus, and the outputs are written blind for QA into the task sets as the devs wrote them. Loose task schema (only `id` required, everything else passed to the adapter); a per-app adapter calls the app's own functions through `ctx.complete` or `ctx.shim` (the app's chat-completions requests routed to the arm, tool calls translated for Claude); a fixed clock per task, scripted tool replay, a `--backstops` switch, and one record per task × arm in the shape Causius' grader reads. The Anthropic key comes from the environment or a root-only file and is never written anywhere; a hard $22 cap per app in `spend.json`, checked before every request with a pessimistic estimate under a lock. Grok is never used. Package `bin`: `ai-kit`.

## 1.35.0 — 2026-12-01

- **Brave search with the fleet's key name.** The fleet hands every app its Brave key as `BRAVE_API_KEY` (loki `scripts/hetzner/fleet-keys.conf`); `braveProvider` read only `BRAVE_SEARCH_API_KEY`, so a box holding the key never searched Brave. It now reads either, the longer name first.
- **`webSearchConfigured(env)`**: whether any backend `defaultProviders` reads is set. Solon had copied the list of variable names twice (its law and statistics research) and both copies missed `BRAVE_API_KEY`; an app asks this instead.

## 1.34.0 — 2026-12-01

- **A link can have its own output cap** (`Provider.maxOutputTokens`, by model id). Groq's free tier allows some models 1,000 output tokens a minute; asked for 1,500 in one answer, such a link is refused as too large and the walk moves on, so it never answers. With `maxOutputTokens: { "<model id>": 950 }` on its provider that link is asked for 950, in `complete` and `completeStream` alike. The caller's `maxTokens` stays the ceiling; the cap only lowers it, for that link; with no `maxTokens` a capped link still sends its cap. `linkMaxTokens(link, requested)` is the rule, exported.

## 1.33.0 — 2026-11-30

- **Which model answers one request, decided in one place** (`@bitbaum/ai-kit/choice`). Heidi offers a reader three ways to be answered (their own key, the model a pass buys, the free ones) and kept the rules for it in its own `lib/domain/model/`. Solon needed the same (owner, 2026-11-30: "We need to package this stuff. Those all should be options"). `chooseChain({ free, env, own, prefer, plan, entitled })` returns the chain, the env to call it with and `by: "own" | "plan" | "free"`: a reader's own key replaces everything and never falls through to the product's models; a plan holder gets the plan's links first with the free chain behind them; everybody else gets the free chain with their pick first. `readOwnKey` reads a key from a request against the closed vendor list, `preferFirst` and `pickableModels` never move or name a paid link, `redactKeys` removes key-shaped text, and `checkOwnKey(body)` is the whole of a product's "does this key work" route. The screen is `@bitbaum/chatkit` 0.48's `useModelOptions`.

## 1.32.0 — 2026-11-21

- **A brief is fitted, never refused; a refusal says what to change** (`input`). On 15 Nov 2026 a pasted chat (~1,500 characters) in OrangeCat's "What would you like to write about?" box answered "Invalid request": the route capped the topic at 300 characters and replied with the bare phrase. `fitPromptText(text, max = PROMPT_TEXT_MAX_CHARS)` keeps text whole when it fits (12,000 characters by default) and otherwise keeps its beginning and end around a marker saying how much was left out. `explainInputIssues(issuesOrZodError, { labels, input })` turns validation issues (zod v3/v4 or alike) into sentences naming the field, its length, the limit and the fix, and never returns a bare "Invalid request".

## 1.30.0

- **What the paid calls cost.** `PRICE_LIST` (`src/prices.ts`): USD per 1M tokens for the paid models the fleet may call (OpenAI embeddings, xAI Grok, Google Gemini, Anthropic Claude), each row naming the vendor page it was read from and the day (2026-11-15). `priceOf`, `costOf`. `summariseUsage` tallies gain `costUSD` (paid, platform-key, answered calls priced from their logged tokens) and `unpriced` (paid answered calls with no price or no token count: said, never counted as zero). Free vendors and a person's own key are never priced.

## 1.29.0

- **What a call was for.** `WalkOptions.feature` (and `CompleteOptions.feature`, with `CompleteOptions.app` now typed too) is written to the usage log beside the app; `summariseUsage` lists each app's `features`, busiest first. On 14 Nov 2026 Solon spent Groq's whole free day before 09:10 UTC with nobody using any app, and the log could say which app but not what for. A call that names nothing still counts for its app.

## 1.28.0

- **The usage log needs no per-app setup on a box.** 1.27.0 wrote only where `AI_USAGE_DIR` was exported, and apps whose launch script predates that variable wrote nothing: on 2026-11-13 the fleet picture listed two apps. `usageDir(env)` is `AI_USAGE_DIR` when set, otherwise `BOX_USAGE_DIR` (`/opt/fleet/ai-usage`) when that directory exists, otherwise none; `AI_USAGE_DIR=off` writes nowhere. `emitUsage` uses it. Both are exported.

## 1.27.0

- **One line per model call, for every app on a box** (`usage-log`). The chain walk reports each link it touches: the app, the vendor, the model, and whether it was served, failed at the vendor (status and kind) or refused by the spend rules (which rule), with tokens and time when known. Never a prompt, an answer or a key. With `AI_USAGE_DIR` set, each event is appended to `<dir>/<UTC day>.jsonl`; a box sets it once and every app writes there with no app code. `setUsageSink()` sends events elsewhere.
- `readUsageDay(dir, day)` and `summariseUsage(events)`: per vendor (its models, the apps that used it, the last failure) and per app (the vendors it used). "Could not look" is `null`, never an empty day.

## 1.26.0

- **Google is out of the free chain; it bills.** `freeChain()` put Google's Gemini API second on a fleet-wide `GEMINI_API_KEY`, described as a free per-project tier; the project had billing and the fleet spent about $567 on 10-11 Nov 2026 falling through to it. The default chain is Groq, then OpenRouter `:free`. `visionProviders()` loses the Google seat; the free vision left is OpenRouter's `:free` Gemma id, otherwise vision is unavailable.
- **Paid AI is off unless a feature opts in** (`spend`): `AI_PAID_DISABLED` is on when unset; `AI_PAID_OK` / `{PREFIX}_AI_PAID_OK` opts an app in. `usableChain()` drops paid providers (Google, xAI, Anthropic, OpenAI by host or key name, or `paid: true`) unless allowed; a reader's own key is unaffected.
- **Daily paid caps**, fleet (90 calls / 120,000 in / 60,000 out) and per app (`APP_DAILY_PAID`, aliases, unknown 1 / 800 / 400, no-AI apps 0), xAI 0 until opted in then 2 / 2,000 / 1,000, and a 5,000-call free loop guard. A reached cap throws `SpendLimitError` and never walks to another paid vendor.
- `@bitbaum/ai-kit/images`: every paid transport (including `"gemini"`) is gated the same way; `ownKey: true` for a person's own key.

- `@bitbaum/ai-kit/web` (1.25.0): keyless fallback backends for when every configured one is down. `gdeltProvider` (GDELT DOC 2.0 news search, paced to one request every five seconds per process) and `wikipediaProvider` (one Wikipedia edition), `keylessProviders()` and `withKeylessFallback(env)`. A provider may declare `coverage: "partial"`; a partial index answering empty never makes a search `nothing`. `defaultProviders` is unchanged.
- `@bitbaum/ai-kit/images`: one image-generation transport — OpenAI-style `/images/generations`, OpenRouter chat with image output, Gemini `generateContent`. Caller passes key and model; never throws. Replaces OrangeCat's app-local client (migration pending) and serves BiasLens.

## 1.22.0

- `@bitbaum/ai-kit/mcp`: an MCP client, the way a product's bots reach a connector. Streamable HTTP, a bearer token the caller holds, `initialize` once with the session id carried, `tools/list` and `tools/call`, and both response shapes the transport allows (a JSON body or an SSE stream) read the same way. `toolDefinitionsFrom` hands the server's tools back in the shape `complete()` takes. No OAuth flow (that is the product's, with its consent screen), no stdio, no resources or prompts until a caller needs them. First callers: OrangeCat's bots reaching Loki's `/api/mcp` as the person.

## 1.21.4

- [Tagged source `v1.21.4`](https://github.com/bitbaum/ai-kit/tree/f80949a7cce18f196d6a7740503c8d585bbb6b44)
- [Source commit](https://github.com/bitbaum/ai-kit/commit/f80949a7cce18f196d6a7740503c8d585bbb6b44), dated 2026-10-25.
- [GitHub release](https://github.com/bitbaum/ai-kit/releases/tag/v1.21.4), published 2026-10-25.

### Recorded release notes

#### What's Changed

- chore(deps): bump the minor-and-patch group across 1 directory with 5 updates by @dependabot[bot] in https://github.com/bitbaum/ai-kit/pull/83
- chore(deps-dev): bump the minor-and-patch group with 4 updates by @dependabot[bot] in https://github.com/bitbaum/ai-kit/pull/84
- feat(usage): what the budget numbers mean, defined once (1.21.0) by @catomean in https://github.com/bitbaum/ai-kit/pull/85
- ci(publish): a merged version bump publishes itself by @catomean in https://github.com/bitbaum/ai-kit/pull/86
- chore(deps-dev): bump the minor-and-patch group with 3 updates by @dependabot[bot] in https://github.com/bitbaum/ai-kit/pull/87
- ci: cut scheduled CI minutes (CI audit) by @catomean in https://github.com/bitbaum/ai-kit/pull/88
- Fix false private-network rejection of public article hosts by @catomean in https://github.com/bitbaum/ai-kit/pull/89
- Preserve citation destinations when reading articles by @catomean in https://github.com/bitbaum/ai-kit/pull/90
- Keep page navigation out of article analysis context by @catomean in https://github.com/bitbaum/ai-kit/pull/91
- chore(deps-dev): bump the minor-and-patch group with 2 updates by @dependabot[bot] in https://github.com/bitbaum/ai-kit/pull/92
- Fix fragmented and multiline SSE parsing by @catomean in https://github.com/bitbaum/ai-kit/pull/93
- chore: add the fleet package template files this repo is missing (git-release.yml, release.yml) by @catomean in https://github.com/bitbaum/ai-kit/pull/94

**Full Changelog**: https://github.com/bitbaum/ai-kit/compare/v1.20.1...v1.21.4
