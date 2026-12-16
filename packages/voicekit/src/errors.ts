export type VoicekitErrorCode =
  | "too-large"
  | "empty"
  | "not-configured"
  | "local-unavailable"
  | "transcription-failed"
  | "privacy-refused"
  | "extraction-failed"
  | "bad-request"
  | "busy"
  | "unauthorized";

const STATUS: Record<VoicekitErrorCode, number> = {
  "too-large": 413,
  empty: 400,
  "not-configured": 503,
  "local-unavailable": 503,
  "transcription-failed": 502,
  "privacy-refused": 403,
  "extraction-failed": 502,
  "bad-request": 400,
  busy: 429,
  unauthorized: 401,
};

export function isVoicekitErrorCode(value: unknown): value is VoicekitErrorCode {
  return typeof value === "string" && Object.hasOwn(STATUS, value);
}

/** A code and a status, never a sentence for the person: the app owns the words. */
export class VoicekitError extends Error {
  code: VoicekitErrorCode;
  status: number;

  constructor(code: VoicekitErrorCode, status?: number) {
    super(`voicekit: ${code}`);
    this.name = "VoicekitError";
    this.code = code;
    this.status = status ?? STATUS[code];
  }
}
