import { VoicekitError } from "./errors.ts";
import { extractFields } from "./extract.ts";
import { aiKitLlm } from "./llm.ts";
import { resolvePrivacy } from "./privacy.ts";
import { DEFAULT_MAX_BYTES, transcribe, type TranscribeOptions } from "./transcribe.ts";
import { LANGS, type FieldSchema, type Lang, type LlmFn, type PrivacyPolicy } from "./types.ts";

/** Room for the multipart boundaries and the text fields around the audio. */
const FORM_OVERHEAD = 64 * 1024;

export interface IntakeHandlerConfig {
  authorize: (
    req: Request,
  ) => Promise<{ ok: true; userId: string } | { ok: false; status: 401 | 403 | 429 }>;
  policy?: PrivacyPolicy;
  schema?: FieldSchema;
  now?: () => Date;
  zone?: string;
  /** Never used when the effective privacy is local-only. */
  llm?: LlmFn;
  /** ai-kit usage/budget app id, e.g. "SOLON". */
  app?: string;
  /** Server-side engine settings, passed through to transcribe(). */
  transcribe?: Pick<
    TranscribeOptions,
    "engine" | "maxBytes" | "timeoutMs" | "localUrl" | "env" | "fetchImpl" | "retainAudio"
  >;
}

/** The form, without ever buffering more than the cap. */
async function readForm(req: Request, maxBytes: number): Promise<FormData> {
  const limit = maxBytes + FORM_OVERHEAD;
  if (Number(req.headers.get("content-length") ?? 0) > limit) throw new VoicekitError("too-large");
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  if (req.body) {
    for await (const chunk of req.body) {
      total += chunk.byteLength;
      if (total > limit) throw new VoicekitError("too-large");
      chunks.push(new Uint8Array(chunk));
    }
  }
  try {
    const type = req.headers.get("content-type") ?? "";
    return await new Response(new Blob(chunks), { headers: { "content-type": type } }).formData();
  } catch {
    throw new VoicekitError("bad-request");
  }
}

function toLang(locale: string): Lang | "auto" {
  const primary = locale.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  if (!primary || primary === "gsw") return "de";
  return LANGS.find((l) => l === primary) ?? "auto";
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * POST multipart { audio, locale, kind?, extract?: "1", consent?: "1" }.
 * Same-origin checks and rate limits belong to authorize().
 */
export function createIntakeHandler(
  config: IntakeHandlerConfig,
): (req: Request) => Promise<Response> {
  return async (req) => {
    try {
      if (req.method !== "POST") return json({ code: "bad-request" }, 405);
      const auth = await config.authorize(req);
      if (!auth.ok) {
        return json({ code: auth.status === 429 ? "busy" : "unauthorized" }, auth.status);
      }
      const form = await readForm(req, config.transcribe?.maxBytes ?? DEFAULT_MAX_BYTES);
      const audio = form.get("audio");
      if (!(audio instanceof Blob)) throw new VoicekitError("empty");
      const text = (name: string) => {
        const value = form.get(name);
        return typeof value === "string" && value ? value : undefined;
      };
      const consent = { externalProcessing: text("consent") === "1" };
      const lang = toLang(text("locale") ?? "");
      const kind = text("kind") ?? config.schema?.kind;
      // The form cannot loosen what the route was built for: if the route's own
      // kind is local-only, another kind in the form does not change that.
      const routeStrict =
        !!config.schema?.kind &&
        resolvePrivacy({ kind: config.schema.kind, consent, policy: config.policy }).privacy ===
          "local-only";
      const transcript = await transcribe({
        ...config.transcribe,
        audio,
        filename: audio instanceof File && audio.name ? audio.name : undefined,
        lang,
        kind,
        consent,
        policy: config.policy,
        privacy: routeStrict ? "local-only" : undefined,
        app: config.app,
        signal: req.signal,
      });
      if (text("extract") !== "1") return json({ transcript });
      const heard = LANGS.find((l) => l === transcript.lang) ?? (lang === "auto" ? "de" : lang);
      const fields = await extractFields({
        transcript: transcript.text,
        lang: heard,
        schema: { ...config.schema, kind },
        privacy: transcript.privacy,
        now: config.now?.(),
        zone: config.zone,
        llm:
          transcript.privacy === "standard"
            ? (config.llm ?? aiKitLlm({ app: config.app, env: config.transcribe?.env }))
            : undefined,
        signal: req.signal,
      });
      return json({ transcript, fields });
    } catch (error) {
      if (error instanceof VoicekitError) return json({ code: error.code }, error.status);
      return json({ code: "transcription-failed" }, 502);
    }
  };
}
