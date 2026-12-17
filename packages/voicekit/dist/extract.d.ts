import { type ExtractedFields, type FieldSchema, type Lang, type LlmFn, type Privacy } from "./types.ts";
export declare function extractFields(input: {
    transcript: string;
    lang: Lang;
    schema?: FieldSchema;
    /** Left out, it follows schema.kind, and with no kind it is "local-only". */
    privacy?: Privacy;
    now?: Date;
    zone?: string;
    llm?: LlmFn;
    signal?: AbortSignal;
}): Promise<ExtractedFields>;
//# sourceMappingURL=extract.d.ts.map