export declare function localBase(localUrl: string | undefined, env: Record<string, string | undefined>): URL;
/** The server holds one global model, so calls go one by one; at most three wait. */
export declare function oneAtATime<T>(work: () => Promise<T>, signal?: AbortSignal): Promise<T>;
export interface LocalResult {
    text: string;
    language: string;
    language_probability?: number;
    duration_audio?: number;
    model: string;
}
export declare function localTranscribe(input: {
    base: URL;
    audio: Blob;
    filename: string;
    language: string;
    timeoutMs: number;
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
}): Promise<LocalResult>;
export declare function localHealth(options?: {
    localUrl?: string;
    fetchImpl?: typeof fetch;
}): Promise<{
    ok: boolean;
    model?: string;
}>;
//# sourceMappingURL=local.d.ts.map