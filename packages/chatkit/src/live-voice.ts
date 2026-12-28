/**
 * Live voice: a spoken conversation with nothing to press. The microphone
 * stays open, the answer starts while the person's last word still hangs in
 * the air, and speaking over it stops it.
 *
 * Voice mode (voice-mode.ts) takes turns: listen, write it down, ask the
 * chat, read the answer. That works on any chat and costs almost nothing,
 * and it feels like a walkie-talkie. Live voice hands the sound itself to a
 * speech model at a provider. It is the provider that hears, answers and
 * decides when a turn is over, so what is here is small: the ticket a server
 * hands a browser, the provider's messages read into a handful of events,
 * and the rules of the call as one pure function. No socket, no microphone
 * and no loudspeaker: those are live-audio.ts and the hook, and everything
 * in this file runs in Node.
 *
 * Two providers speak the protocol read here (the "Realtime" one, over a
 * WebSocket): xAI and OpenAI. They differ in where a session setting sits
 * and in how a browser shows its token; that is all `LIVE_VOICE_PROVIDERS`
 * and the two session builders hold.
 *
 * Whose key pays is the product's decision, made on its server:
 * `createLiveVoiceTicket` takes a key and never sends it to a browser. The
 * browser gets a token that opens one call and is dead minutes later.
 */

export type LiveVoiceProvider = "xai" | "openai";

/** The sample rate both ways: 16-bit mono PCM, as both providers take by default. */
export const LIVE_VOICE_RATE = 24000;

/** What a product's server hands the browser to open one call. */
export type LiveVoiceTicket = {
  provider: LiveVoiceProvider;
  /** The provider's WebSocket, model named in it. */
  url: string;
  /** WebSocket subprotocols: how a browser shows the short-lived token. */
  protocols: string[];
  /** The session as the provider is told on connect: instructions, voice, formats. */
  session: Record<string, unknown>;
  /** Unix seconds after which the token opens nothing. */
  expiresAt?: number;
};

type ProviderFacts = {
  /** The REST base, as the provider's chat API has it. */
  base: string;
  /** Used when the product names none and the provider's list gives none. */
  model: string;
  voice: string;
  /** Rough price a minute in US cents, for words on screen; null where it is by the token. */
  centsPerMinute: number | null;
  protocols: (token: string) => string[];
};

export const LIVE_VOICE_PROVIDERS: Record<LiveVoiceProvider, ProviderFacts> = {
  xai: {
    base: "https://api.x.ai/v1",
    model: "grok-voice-latest",
    voice: "eve",
    centsPerMinute: 8,
    protocols: (token) => [`xai-client-secret.${token}`],
  },
  openai: {
    base: "https://api.openai.com/v1",
    model: "gpt-realtime-2.1",
    voice: "marin",
    centsPerMinute: null,
    protocols: (token) => ["realtime", `openai-insecure-api-key.${token}`],
  },
};

/** A model id as providers write them. */
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;

/** The numbers in a model id, for "which is newer": "gpt-realtime-2.1" → [2, 1]. */
function versionOf(id: string): number[] {
  return (id.match(/\d+/g) ?? []).map(Number);
}

function newer(a: string, b: string): number {
  const x = versionOf(a);
  const y = versionOf(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (y[i] ?? -1) - (x[i] ?? -1);
    if (d !== 0) return d;
  }
  return a.length - b.length;
}

/**
 * The speech model to call, out of the provider's own list of model ids for
 * this key (`GET /models`). A list kept here would be wrong the week it is
 * written; the provider's is not. Takes the provider's "latest" name where
 * it has one, else the newest full-size model, and null when the list holds
 * no speech model (the caller then uses the default and lets the call say).
 */
export function pickLiveVoiceModel(
  provider: LiveVoiceProvider,
  ids: readonly unknown[],
): string | null {
  const speech = provider === "xai" ? /^grok-voice/ : /^gpt-realtime/;
  const lesser = /mini|nano|preview|whisper|transcri|translate|tts|\d{4}-\d{2}-\d{2}/;
  const mine = ids.filter(
    (id): id is string => typeof id === "string" && MODEL_ID.test(id) && speech.test(id),
  );
  const latest = mine.find((id) => /-latest$/.test(id));
  if (latest) return latest;
  const full = mine.filter((id) => !lesser.test(id));
  return [...(full.length ? full : mine)].sort(newer)[0] ?? null;
}

export type LiveVoiceSessionOptions = {
  /** Who the voice is and how it should speak: the chat's own instructions. */
  instructions: string;
  voice?: string;
  /** The language the person speaks, when known ("de", "en"); the provider guesses otherwise. */
  language?: string;
};

/** Spoken answers are short and have no markup; said once here, for every product. */
export const LIVE_VOICE_MANNER =
  "This is a spoken conversation. Answer the way a person speaks: short, plain sentences, " +
  "no lists, no headings, no markup, no links read aloud. Answer in the language you are spoken to in. " +
  "When you do not know something, say so.";

const PCM = { type: "audio/pcm", rate: LIVE_VOICE_RATE };

/** The first two letters of a language tag: "de-CH" → "de". */
function shortLanguage(language: string | undefined): string | null {
  const two = (language ?? "").trim().toLowerCase().slice(0, 2);
  return /^[a-z]{2}$/.test(two) ? two : null;
}

/** The session message for a provider. The two differ only in where a setting sits. */
export function liveVoiceSession(
  provider: LiveVoiceProvider,
  opts: LiveVoiceSessionOptions,
): Record<string, unknown> {
  const instructions = `${opts.instructions.trim()}\n\n${LIVE_VOICE_MANNER}`.trim();
  const voice = opts.voice || LIVE_VOICE_PROVIDERS[provider].voice;
  const language = shortLanguage(opts.language);
  const turns = { type: "server_vad" };
  if (provider === "xai") {
    return {
      instructions,
      voice,
      turn_detection: turns,
      audio: {
        input: {
          format: PCM,
          ...(language ? { transcription: { language_hint: language } } : {}),
        },
        output: { format: PCM },
      },
    };
  }
  return {
    type: "realtime",
    instructions,
    output_modalities: ["audio"],
    audio: {
      input: {
        format: PCM,
        turn_detection: turns,
        // Without this the provider keeps what the person said to itself,
        // and the chat would hold the answers with no questions.
        transcription: { model: "gpt-transcribe", ...(language ? { language } : {}) },
      },
      output: { format: PCM, voice },
    },
  };
}

/** Why a server could not get a ticket. Never carries the key. */
export type LiveVoiceTicketProblem =
  /** The provider does not take this key. */
  | "key"
  /** The key is fine and has no money or no quota left. */
  | "funds"
  /** The provider answered and said no for another reason. */
  | "refused"
  /** The provider did not answer. */
  | "unreachable";

export class LiveVoiceTicketError extends Error {
  readonly problem: LiveVoiceTicketProblem;
  readonly status: number | null;
  constructor(problem: LiveVoiceTicketProblem, status: number | null, detail?: string) {
    super(detail ? `live voice: ${problem} (${detail})` : `live voice: ${problem}`);
    this.name = "LiveVoiceTicketError";
    this.problem = problem;
    this.status = status;
  }
}

export type CreateLiveVoiceTicketOptions = LiveVoiceSessionOptions & {
  provider: LiveVoiceProvider;
  /** The key that pays for the call. Stays on the server. */
  apiKey: string;
  /** The speech model; `pickLiveVoiceModel` or the provider's default otherwise. */
  model?: string;
  /** How long the token can open a call, in seconds. Default 120: the call itself outlives it. */
  seconds?: number;
  /** The provider's REST base, where a product reaches it another way. */
  baseUrl?: string;
  fetch?: typeof fetch;
  signal?: AbortSignal;
};

/**
 * On the product's server: trade a key for a token that opens one call, and
 * say how the call is to be set up. The key goes to the provider and nowhere
 * else; what comes back is safe to hand to the person's browser.
 */
export async function createLiveVoiceTicket(
  opts: CreateLiveVoiceTicketOptions,
): Promise<LiveVoiceTicket> {
  const facts = LIVE_VOICE_PROVIDERS[opts.provider];
  const base = (opts.baseUrl ?? facts.base).replace(/\/+$/, "");
  const model = opts.model && MODEL_ID.test(opts.model) ? opts.model : facts.model;
  const seconds = Math.max(30, Math.min(600, Math.floor(opts.seconds ?? 120)));
  const doFetch = opts.fetch ?? fetch;
  const body =
    opts.provider === "openai"
      ? { expires_after: { anchor: "created_at", seconds }, session: { type: "realtime", model } }
      : { expires_after: { seconds } };

  let res: Response;
  try {
    res = await doFetch(`${base}/realtime/client_secrets`, {
      method: "POST",
      headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: opts.signal,
    });
  } catch {
    throw new LiveVoiceTicketError("unreachable", null);
  }
  if (!res.ok) {
    const problem: LiveVoiceTicketProblem =
      res.status === 401 || res.status === 403
        ? "key"
        : res.status === 402 || res.status === 429
          ? "funds"
          : "refused";
    throw new LiveVoiceTicketError(problem, res.status);
  }
  const json = (await res.json().catch(() => null)) as {
    value?: unknown;
    expires_at?: unknown;
    client_secret?: { value?: unknown; expires_at?: unknown };
  } | null;
  // Both providers answer `{ value, expires_at }`; an older shape nested it.
  const token = json?.value ?? json?.client_secret?.value;
  const expires = json?.expires_at ?? json?.client_secret?.expires_at;
  if (typeof token !== "string" || !token) {
    throw new LiveVoiceTicketError("refused", res.status, "no token in the answer");
  }
  const socket = new URL(`${base}/realtime`);
  socket.protocol = socket.protocol === "http:" ? "ws:" : "wss:";
  socket.searchParams.set("model", model);
  return {
    provider: opts.provider,
    url: socket.toString(),
    protocols: facts.protocols(token),
    session: liveVoiceSession(opts.provider, opts),
    ...(typeof expires === "number" ? { expiresAt: expires } : {}),
  };
}

/* ── The provider's messages, read ─────────────────────────────────────── */

/** One finished line of a call, for the chat it belongs to. */
export type LiveVoiceLine = {
  role: "user" | "assistant";
  text: string;
  /** The person spoke over it: this is as far as it got. */
  cut?: boolean;
};

export type LiveVoiceSignal =
  /** The session is set up: the call is on. */
  | { type: "ready" }
  /** The person began to speak. Whatever is being said stops. */
  | { type: "speech" }
  /** A piece of the answer's sound: base64 PCM16 at `LIVE_VOICE_RATE`. */
  | { type: "audio"; pcm: string }
  /** The answer's words so far. */
  | { type: "saying"; text: string }
  /** The answer is complete; its sound may still be playing. */
  | { type: "said" }
  /** A line for the chat, in the order it was spoken. */
  | { type: "line"; line: LiveVoiceLine }
  /** The provider reports a fault. Most pass; one before `ready` ends the call. */
  | { type: "fault"; code: string; message: string };

export type LiveVoiceReader = {
  /** Read one message off the socket (the parsed JSON). */
  read: (message: unknown) => LiveVoiceSignal[];
  /** The socket closed: hand over whatever was still held back. */
  close: () => LiveVoiceSignal[];
};

/**
 * Reads the provider's stream into signals, and puts the lines in the order
 * they were spoken. That order is not the order they arrive in: what the
 * person said is written down on the side and often lands after the answer
 * to it has begun. An answer is therefore held until the question before it
 * is known, or known to be lost.
 */
export function createLiveVoiceReader(): LiveVoiceReader {
  let ready = false;
  /** Speech heard and not yet written down. */
  let awaited = 0;
  let saying = "";
  const held: LiveVoiceLine[] = [];

  const release = (): LiveVoiceSignal[] =>
    held.splice(0).map((line) => ({ type: "line" as const, line }));

  const answered = (cut: boolean): LiveVoiceSignal[] => {
    const text = saying.trim();
    saying = "";
    const out: LiveVoiceSignal[] = [{ type: "said" }];
    if (!text) return out;
    const line: LiveVoiceLine = { role: "assistant", text, ...(cut ? { cut: true } : {}) };
    if (awaited > 0) held.push(line);
    else out.push({ type: "line", line });
    return out;
  };

  const read = (message: unknown): LiveVoiceSignal[] => {
    const m = (message && typeof message === "object" ? message : {}) as Record<string, unknown>;
    const type = typeof m.type === "string" ? m.type : "";
    const text = (key: string) => (typeof m[key] === "string" ? (m[key] as string) : "");
    switch (type) {
      case "session.updated": {
        if (ready) return [];
        ready = true;
        return [{ type: "ready" }];
      }
      case "input_audio_buffer.speech_started": {
        // A new line begins. A line before it that was never written down
        // is lost by now: what was held for it goes out, so no answer is
        // kept back for the length of the call.
        awaited = 0;
        return [...release(), { type: "speech" }];
      }
      case "input_audio_buffer.speech_stopped":
      case "input_audio_buffer.committed": {
        // One of the two is enough to know a line is on its way.
        if (type === "input_audio_buffer.committed" && awaited > 0) return [];
        awaited++;
        return [];
      }
      case "conversation.item.input_audio_transcription.completed": {
        awaited = Math.max(0, awaited - 1);
        const said = text("transcript").trim();
        const out: LiveVoiceSignal[] = said
          ? [{ type: "line", line: { role: "user", text: said } }]
          : [];
        return awaited === 0 ? [...out, ...release()] : out;
      }
      case "conversation.item.input_audio_transcription.failed": {
        awaited = Math.max(0, awaited - 1);
        return awaited === 0 ? release() : [];
      }
      case "response.output_audio.delta":
      case "response.audio.delta": {
        const pcm = text("delta");
        return pcm ? [{ type: "audio", pcm }] : [];
      }
      case "response.output_audio_transcript.delta":
      case "response.audio_transcript.delta":
      case "response.output_text.delta":
      case "response.text.delta": {
        saying += text("delta");
        return saying ? [{ type: "saying", text: saying }] : [];
      }
      case "response.output_audio_transcript.done":
      case "response.audio_transcript.done": {
        // The whole of it, where the pieces were not all seen.
        const whole = text("transcript");
        if (whole.length > saying.length) saying = whole;
        return saying ? [{ type: "saying", text: saying }] : [];
      }
      case "response.done": {
        const response = (m.response ?? {}) as { status?: unknown };
        return answered(response.status === "cancelled");
      }
      case "error": {
        const error = (m.error && typeof m.error === "object" ? m.error : m) as Record<
          string,
          unknown
        >;
        return [
          {
            type: "fault",
            code: typeof error.code === "string" ? error.code : "error",
            message: typeof error.message === "string" ? error.message : "",
          },
        ];
      }
      default:
        return [];
    }
  };

  const close = (): LiveVoiceSignal[] => {
    const out = saying.trim() ? answered(true).filter((s) => s.type === "line") : [];
    awaited = 0;
    return [...release(), ...out];
  };

  return { read, close };
}

/* ── The rules of the call ─────────────────────────────────────────────── */

export type LiveVoicePhase = "off" | "connecting" | "listening" | "speaking";

export type LiveVoiceEnd =
  /** The person ended it. */
  | "ended"
  /** The microphone could not be opened, or stopped. */
  | "microphone"
  /** The product's server gave no ticket: no key, no money, not allowed. */
  | "unavailable"
  /** The provider would not open the call, or dropped it. */
  | "connection"
  /** Nobody spoke for a while. A call costs by the minute, so it is not left open. */
  | "idle";

/** A call in which nobody speaks ends after this long, unless the product says otherwise. */
export const LIVE_VOICE_IDLE_MS = 3 * 60_000;

export type LiveVoiceState = {
  phase: LiveVoicePhase;
  /** Why the call is over, when it is. */
  ended: LiveVoiceEnd | null;
  /** The product's own words for why there is no call, when it gave any. */
  reason: string;
  /** What the person last said. */
  said: string;
  /** What is being said back. */
  answer: string;
  /** The microphone is open and nothing of it is sent. */
  muted: boolean;
};

export type LiveVoiceEvent =
  | { type: "start" }
  | { type: "ready" }
  /** The person began to speak. */
  | { type: "speech" }
  | { type: "heard"; text: string }
  | { type: "saying"; text: string }
  /** Sound of the answer started to play. */
  | { type: "sound" }
  /** The answer's sound has all been played, or was stopped. */
  | { type: "quiet" }
  | { type: "mute"; muted: boolean }
  | { type: "problem"; end: Exclude<LiveVoiceEnd, "ended">; reason?: string }
  | { type: "end" };

export const LIVE_VOICE_OFF: LiveVoiceState = {
  phase: "off",
  ended: null,
  reason: "",
  said: "",
  answer: "",
  muted: false,
};

export function liveVoiceReducer(state: LiveVoiceState, event: LiveVoiceEvent): LiveVoiceState {
  if (event.type === "start") return { ...LIVE_VOICE_OFF, phase: "connecting" };
  // A call that is over hears nothing more: a late message cannot reopen it.
  if (state.phase === "off") return state;
  switch (event.type) {
    case "end":
      return { ...LIVE_VOICE_OFF, ended: "ended" };
    case "problem":
      return { ...LIVE_VOICE_OFF, ended: event.end, reason: event.reason ?? "" };
    case "ready":
      return state.phase === "connecting" ? { ...state, phase: "listening" } : state;
    case "mute":
      return { ...state, muted: event.muted };
    default:
      break;
  }
  // Nothing is heard or said before the call is on.
  if (state.phase === "connecting") return state;
  switch (event.type) {
    case "speech":
      // Speaking over the answer takes the floor at once.
      return { ...state, phase: "listening", answer: "" };
    case "heard":
      return { ...state, said: event.text };
    case "saying":
      return { ...state, answer: event.text };
    case "sound":
      return { ...state, phase: "speaking" };
    case "quiet":
      return state.phase === "speaking" ? { ...state, phase: "listening" } : state;
    default:
      return state;
  }
}
