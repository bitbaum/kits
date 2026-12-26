/**
 * A spoken turn over a chat that already exists: which words are the answer.
 *
 * Voice mode asks one thing of a chat: "send this and give me what came
 * back". A chat keeps a thread and a busy flag, not a promise per turn, so
 * the answer is read from the thread: the person's new message is found
 * (anything not known before the turn), and once the chat has stopped
 * working the answer is what the assistant said after it.
 *
 *   undefined  keep waiting (not in the thread yet, or still answering)
 *   null       the turn is over and nothing was said: the call ends, saying so
 *   string     the answer
 */
export type SpokenTurnMessage = {
    id: string;
    role: "user" | "assistant";
    content: string;
    failed?: boolean;
};
export declare function spokenAnswer(messages: readonly SpokenTurnMessage[], 
/** Ids of the messages that were there before the turn was sent. */
known: ReadonlySet<string>, 
/** The chat is still working on an answer (or has one queued). */
busy: boolean, 
/** The chat was seen working since the turn was sent. */
wasBusy: boolean): string | null | undefined;
//# sourceMappingURL=voice-turn.d.ts.map