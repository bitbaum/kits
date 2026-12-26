/**
 * What a chat says while no word of the answer has arrived.
 *
 * Three dots and "Working on it" are true for the first seconds. After that
 * they read as a page that hung: a free model that is rationed, or a turn
 * that walks to its second or third model, takes 20 to 40 seconds, and a
 * person who is told nothing leaves or sends the question again. So the line
 * changes once, to say the wait is known and the answer is still coming.
 *
 * One sentence, in every product: nobody words this themselves. An app that
 * knows what the turn is doing says so with `LiveTurn.status`, and that
 * always wins over both lines here.
 */
/** After this long without a word, the waiting line changes. */
export declare const STILL_WORKING_AFTER_MS = 8000;
export type WaitingLabels = {
    working: string;
    stillWorking: string;
};
export declare const DEFAULT_WAITING_LABELS: WaitingLabels;
/**
 * The slow line for a product's labels. A product that translated `working`
 * and has no `stillWorking` yet keeps its own line: an English sentence in a
 * German chat is worse than a line that does not change.
 */
export declare function stillWorkingFor(labels: Partial<WaitingLabels>): string;
/** Whether a turn that began `waitedMs` ago has been quiet long enough to say so. */
export declare const isSlowTurn: (waitedMs: number, afterMs?: number) => boolean;
/** The line beside the dots: the app's own status, else ours by how long it has been. */
export declare function waitingLabel(waitedMs: number, labels?: Partial<WaitingLabels>, status?: string | null, afterMs?: number): string;
//# sourceMappingURL=waiting.d.ts.map