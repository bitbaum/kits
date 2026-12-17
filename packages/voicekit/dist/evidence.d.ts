/** The guard against invented values: a quote has to be in the transcript. */
/** Whether `quote` occurs in `transcript`, ignoring case and spacing, within a few typos. */
export declare function quoteOccurs(quote: string, transcript: string): boolean;
/** Whether a name or place shares at least one word with its own quote. */
export declare function valueBackedBy(value: string, quote: string): boolean;
//# sourceMappingURL=evidence.d.ts.map