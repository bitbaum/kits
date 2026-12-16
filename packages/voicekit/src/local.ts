/** Evig's faster-whisper server: loopback only, one call at a time. */
import { VoicekitError } from "./errors.ts";

const DEFAULT_LOCAL_URL = "http://127.0.0.1:5111";
const LOOPBACK = new Set(["127.0.0.1", "[::1]", "localhost"]);
const MAX_QUEUE = 3;

export function localBase(
  localUrl: string | undefined,
  env: Record<string, string | undefined>,
): URL {
  let url: URL;
  try {
    url = new URL(localUrl ?? env.VOICEKIT_LOCAL_URL ?? DEFAULT_LOCAL_URL);
  } catch {
    throw new VoicekitError("privacy-refused");
  }
  const http = url.protocol === "http:" || url.protocol === "https:";
  if (!http || !LOOPBACK.has(url.hostname) || url.username || url.password) {
    throw new VoicekitError("privacy-refused");
  }
  return url;
}

let running = false;
const waiting: (() => void)[] = [];

/** The server holds one global model, so calls go one by one; at most three wait. */
export async function oneAtATime<T>(work: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (running) {
    if (waiting.length >= MAX_QUEUE) throw new VoicekitError("busy");
    await new Promise<void>((resolve, reject) => {
      const go = () => {
        signal?.removeEventListener("abort", stop);
        resolve();
      };
      const stop = () => {
        waiting.splice(waiting.indexOf(go), 1);
        reject(new VoicekitError("transcription-failed"));
      };
      if (signal?.aborted) return reject(new VoicekitError("transcription-failed"));
      waiting.push(go);
      signal?.addEventListener("abort", stop, { once: true });
    });
  }
  running = true;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    // Still "running" while the next one is woken, so a newcomer cannot jump in.
    if (next) next();
    else running = false;
  }
}

export interface LocalResult {
  text: string;
  language: string;
  language_probability?: number;
  duration_audio?: number;
  model: string;
}

export async function localTranscribe(input: {
  base: URL;
  audio: Blob;
  filename: string;
  language: string;
  timeoutMs: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<LocalResult> {
  const url = new URL("/transcribe", input.base);
  // Only the language. A ?model= parameter would load another model into the server.
  url.searchParams.set("language", input.language);
  const form = new FormData();
  form.set("audio", input.audio, input.filename);
  const timeout = AbortSignal.timeout(input.timeoutMs);
  let res: Response;
  try {
    res = await (input.fetchImpl ?? fetch)(url.href, {
      method: "POST",
      body: form,
      // A redirect could carry the audio off the box.
      redirect: "error",
      signal: input.signal ? AbortSignal.any([input.signal, timeout]) : timeout,
    });
  } catch {
    throw new VoicekitError("local-unavailable");
  }
  if (!res.ok) throw new VoicekitError("transcription-failed");
  const body = (await res.json().catch(() => null)) as Partial<LocalResult> | null;
  if (!body || typeof body.text !== "string") throw new VoicekitError("transcription-failed");
  return {
    ...body,
    text: body.text,
    language: typeof body.language === "string" ? body.language : input.language,
    model: typeof body.model === "string" ? body.model : "unknown",
  };
}

export async function localHealth(
  options: { localUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<{ ok: boolean; model?: string }> {
  const url = new URL("/health", localBase(options.localUrl, process.env));
  try {
    const res = await (options.fetchImpl ?? fetch)(url.href, {
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    const body = (await res.json()) as { status?: unknown; model?: unknown };
    const ok = res.ok && body.status === "ok";
    return typeof body.model === "string" ? { ok, model: body.model } : { ok };
  } catch {
    return { ok: false };
  }
}
