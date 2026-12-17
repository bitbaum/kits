/**
 * The browser side, headless. Audio is a Blob in memory: no storage, no object
 * URL, and nothing is uploaded until the app calls sendRecording().
 */
import { isVoicekitErrorCode, VoicekitError, type VoicekitErrorCode } from "./errors.ts";
import type { Consent, ExtractedFields, IntakeKind, Transcript } from "./types.ts";

export { VoicekitError, type VoicekitErrorCode };

export interface RecorderState {
  status: "idle" | "asking" | "recording" | "stopped" | "error";
  ms: number;
  /** 0..1, for a meter. */
  level: number;
  problem?: "mic" | "unsupported" | "too-long";
}

export interface Recorder {
  state(): RecorderState;
  subscribe(fn: (s: RecorderState) => void): () => void;
  start(): Promise<void>;
  stop(): Promise<Blob>;
  cancel(): void;
}

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg"];
const TICK_MS = 100;

// The few browser shapes used here, so the package needs no DOM types.
interface Stream {
  getTracks(): { stop(): void }[];
}
interface MediaRec {
  mimeType: string;
  start(): void;
  stop(): void;
  ondataavailable: ((event: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
  onerror: (() => void) | null;
}
interface Analyser {
  fftSize: number;
  getByteTimeDomainData(data: Uint8Array): void;
}
interface Audio {
  createMediaStreamSource(stream: Stream): { connect(node: Analyser): void };
  createAnalyser(): Analyser;
  close(): Promise<void>;
}
interface Browser {
  navigator?: { mediaDevices?: { getUserMedia(c: { audio: boolean }): Promise<Stream> } };
  MediaRecorder?: {
    new (stream: Stream, options?: { mimeType: string }): MediaRec;
    isTypeSupported(type: string): boolean;
  };
  AudioContext?: new () => Audio;
}

export function createRecorder(opts: { maxMs?: number; mimeCandidates?: string[] } = {}): Recorder {
  const maxMs = opts.maxMs ?? 120_000;
  const listeners = new Set<(s: RecorderState) => void>();
  let state: RecorderState = { status: "idle", ms: 0, level: 0 };
  let recorder: MediaRec | null = null;
  let stream: Stream | null = null;
  let audio: Audio | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let take: Promise<Blob> | null = null;
  /** One per start(), so anything still in flight knows it was overtaken. */
  let session = 0;
  /** Takes up to this session were cancelled. */
  let discarded = 0;

  const set = (next: RecorderState) => {
    state = next;
    for (const fn of listeners) fn(state);
  };

  const release = () => {
    clearInterval(timer);
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
    void audio?.close().catch(() => {});
    audio = null;
  };

  const meter = (browser: Browser, source: Stream): (() => number) => {
    if (!browser.AudioContext) return () => 0;
    try {
      audio = new browser.AudioContext();
      const analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      audio.createMediaStreamSource(source).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      return () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        return Math.min(1, Math.sqrt(sum / data.length) * 3);
      };
    } catch {
      return () => 0;
    }
  };

  const finish = () => {
    clearInterval(timer);
    if (recorder && state.status === "recording") {
      set({ ...state, status: "stopped", level: 0 });
      recorder.stop();
      // Now, not in onstop: a new take may start before that fires.
      release();
    }
  };

  return {
    state: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    async start() {
      if (state.status === "asking" || state.status === "recording") return;
      const browser = globalThis as unknown as Browser;
      const devices = browser.navigator?.mediaDevices;
      const Rec = browser.MediaRecorder;
      const mimeType = (opts.mimeCandidates ?? MIME_CANDIDATES).find((t) =>
        Rec?.isTypeSupported(t),
      );
      if (!devices || !Rec || !mimeType) {
        set({ status: "error", ms: 0, level: 0, problem: "unsupported" });
        return;
      }
      const mine = ++session;
      take = null;
      set({ status: "asking", ms: 0, level: 0 });
      try {
        const got = await devices.getUserMedia({ audio: true });
        if (mine !== session) {
          for (const track of got.getTracks()) track.stop();
          return;
        }
        stream = got;
        const current = new Rec(got, { mimeType });
        const chunks: Blob[] = [];
        current.ondataavailable = (event) => {
          if (mine > discarded && event.data.size) chunks.push(event.data);
        };
        take = new Promise<Blob>((resolve, reject) => {
          current.onstop = () => {
            if (mine <= discarded) return reject(new VoicekitError("empty"));
            // The browser can end a take by itself (the microphone was unplugged).
            if (mine === session && state.status === "recording") {
              release();
              set({ ...state, status: "stopped", level: 0 });
            }
            resolve(new Blob(chunks, { type: current.mimeType || mimeType }));
          };
          current.onerror = () => {
            release();
            set({ status: "error", ms: state.ms, level: 0, problem: "mic" });
            reject(new VoicekitError("empty"));
          };
        });
        // A cancelled or failed take nobody asked for is not an unhandled error.
        take.catch(() => {});
        recorder = current;
        current.start();
        const level = meter(browser, got);
        const started = Date.now();
        set({ status: "recording", ms: 0, level: 0 });
        timer = setInterval(() => {
          const ms = Date.now() - started;
          if (ms >= maxMs) {
            set({ ...state, ms: maxMs, problem: "too-long" });
            finish();
          } else {
            set({ ...state, ms, level: level() });
          }
        }, TICK_MS);
      } catch {
        if (mine !== session) return;
        release();
        set({ status: "error", ms: 0, level: 0, problem: "mic" });
      }
    },

    stop() {
      if (!take) return Promise.reject(new VoicekitError("empty"));
      finish();
      return take;
    },

    cancel() {
      discarded = session;
      session += 1;
      const current = recorder;
      const wasRecording = state.status === "recording";
      recorder = null;
      take = null;
      release();
      if (current && wasRecording) {
        try {
          current.stop();
        } catch {
          // Already stopped by the browser.
        }
      }
      set({ status: "idle", ms: 0, level: 0 });
    },
  };
}

function codeFor(status: number): VoicekitErrorCode {
  if (status === 401 || status === 403) return "unauthorized";
  if (status === 413) return "too-large";
  if (status === 429) return "busy";
  return status >= 500 ? "transcription-failed" : "bad-request";
}

function extension(type: string): string {
  if (type.includes("mp4")) return "mp4";
  if (type.includes("ogg")) return "ogg";
  return "webm";
}

/** Upload one take to the app's own route. Call it from the person's own action. */
export async function sendRecording(input: {
  audio: Blob;
  endpoint: string;
  locale: string;
  kind?: IntakeKind;
  extract?: boolean;
  consent?: Consent;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<{ transcript: Transcript; fields?: ExtractedFields }> {
  const form = new FormData();
  form.set("audio", input.audio, `take.${extension(input.audio.type)}`);
  form.set("locale", input.locale);
  if (input.kind) form.set("kind", input.kind);
  if (input.extract) form.set("extract", "1");
  if (input.consent?.externalProcessing === true) form.set("consent", "1");
  const res = await (input.fetchImpl ?? fetch)(input.endpoint, {
    method: "POST",
    body: form,
    signal: input.signal,
  });
  const body = (await res.json().catch(() => null)) as {
    code?: unknown;
    transcript?: Transcript;
    fields?: ExtractedFields;
  } | null;
  if (!res.ok || !body?.transcript) {
    const code = isVoicekitErrorCode(body?.code) ? body.code : codeFor(res.ok ? 502 : res.status);
    throw new VoicekitError(code, res.ok ? 502 : res.status);
  }
  return body.fields
    ? { transcript: body.transcript, fields: body.fields }
    : { transcript: body.transcript };
}
