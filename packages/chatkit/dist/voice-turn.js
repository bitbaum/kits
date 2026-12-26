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
export function spokenAnswer(messages, 
/** Ids of the messages that were there before the turn was sent. */
known, 
/** The chat is still working on an answer (or has one queued). */
busy, 
/** The chat was seen working since the turn was sent. */
wasBusy) {
    let at = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
        const m = messages[i];
        if (m.role === "user" && !known.has(m.id)) {
            at = i;
            break;
        }
    }
    if (at < 0 || busy)
        return undefined;
    const after = messages.slice(at + 1).filter((m) => m.role === "assistant");
    const said = after.filter((m) => !m.failed && m.content.trim());
    if (said.length > 0)
        return said.map((m) => m.content.trim()).join("\n\n");
    // Sent and never seen working: the turn has not started yet.
    if (!wasBusy && !after.some((m) => m.failed))
        return undefined;
    return null;
}
//# sourceMappingURL=voice-turn.js.map