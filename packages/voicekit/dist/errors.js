const STATUS = {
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
export function isVoicekitErrorCode(value) {
    return typeof value === "string" && Object.hasOwn(STATUS, value);
}
/** A code and a status, never a sentence for the person: the app owns the words. */
export class VoicekitError extends Error {
    code;
    status;
    constructor(code, status) {
        super(`voicekit: ${code}`);
        this.name = "VoicekitError";
        this.code = code;
        this.status = status ?? STATUS[code];
    }
}
//# sourceMappingURL=errors.js.map