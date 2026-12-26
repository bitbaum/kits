"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Fragment, useEffect, useRef, useState } from "react";
import { Markdown, defaultRenderLink } from "./Markdown.js";
import { useClipboard, useStickToBottom } from "./hooks.js";
import { BranchNavigator } from "./AgentPrimitives.js";
import { DictationField } from "./DictationField.js";
import { dropReplyLabel, extractReplies } from "../replies.js";
import { DEFAULT_WAITING_LABELS, STILL_WORKING_AFTER_MS, waitingLabel } from "../waiting.js";
import { AnswerActions, DEFAULT_ANSWER_ACTIONS_LABELS, } from "./AnswerActions.js";
import { IconArrowDown, IconCheck, IconChevron, IconCopy, IconFile, IconPencil, IconRetry, IconSwap, IconX, IconStop, } from "./icons.js";
/** "3m 38s", "42s", "1h 02m" — the ChatGPT app's unit words, so a product
 *  translating the labels still gets one shape. */
export function formatThinkingDuration(ms) {
    const s = Math.max(1, Math.round(ms / 1000));
    if (s < 60)
        return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60)
        return `${m}m ${String(s % 60).padStart(2, "0")}s`;
    return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}
export const DEFAULT_THREAD_LABELS = {
    ...DEFAULT_ANSWER_ACTIONS_LABELS,
    thoughtFor: "Thought for {time}",
    thought: "What it did",
    thinking: "Thinking",
    working: DEFAULT_WAITING_LABELS.working,
    stillWorking: DEFAULT_WAITING_LABELS.stillWorking,
    stopped: "Stopped. Send it again to retry.",
    unanswered: "This was not answered. The page closed or the answer stopped before it was done.",
    jump: "Jump to the latest message",
    failed: "That did not go through.",
    loading: "Loading conversation",
    replies: "Suggested replies",
    agent: "Agent",
    onBehalfOf: "for {name}",
    copyCode: "Copy code",
    code: "Code",
    edit: "Edit",
    editSend: "Send",
    editCancel: "Cancel",
    versions: "Versions",
    previousVersion: "Previous version",
    nextVersion: "Next version",
};
function Versions({ message, onVersion, labels, }) {
    const all = message.versions ?? [];
    if (!onVersion || all.length < 2)
        return null;
    return (_jsx(BranchNavigator, { index: Math.max(0, all.indexOf(message.id)), total: all.length, onChange: (i) => onVersion(all[i]), labels: {
            versions: labels.versions ?? "Versions",
            previous: labels.previousVersion ?? "Previous version",
            next: labels.nextVersion ?? "Next version",
        } }));
}
/** What stands under the person's own words: Copy, Edit, and the other versions. */
function QuestionActions({ message, onEdit, onVersion, labels, }) {
    const { copied, copy } = useClipboard();
    const said = copied ? labels.copied : labels.copy;
    return (_jsxs("div", { className: "ck-turn-actions ck-question-actions", children: [_jsx(Versions, { message: message, onVersion: onVersion, labels: labels }), _jsx("button", { type: "button", className: "ck-action ck-action-icon", onClick: () => copy(message.content), "aria-label": said, title: said, children: copied ? _jsx(IconCheck, {}) : _jsx(IconCopy, {}) }), onEdit && (_jsx("button", { type: "button", className: "ck-action ck-action-icon", onClick: onEdit, "aria-label": labels.edit, title: labels.edit, children: _jsx(IconPencil, {}) }))] }));
}
/** The person's message, open for other words. Escape leaves it as it was. */
function QuestionEditor({ text, onSend, onCancel, labels, }) {
    const [draft, setDraft] = useState(text);
    const field = useRef(null);
    useEffect(() => field.current?.focus(), []);
    const words = draft.trim();
    const send = () => {
        if (words)
            onSend(words);
    };
    return (_jsxs("div", { className: "ck-edit", children: [_jsx(DictationField, { handleRef: field, multiline: true, rows: 2, value: draft, onValueChange: setDraft, ariaLabel: labels.edit, onSubmit: send, onKeyDown: (e) => {
                    if (e.key !== "Escape")
                        return;
                    e.preventDefault();
                    e.stopPropagation();
                    onCancel();
                } }), _jsxs("div", { className: "ck-edit-row", children: [_jsx("button", { type: "button", className: "ck-edit-cancel", onClick: onCancel, children: labels.editCancel }), _jsx("button", { type: "button", className: "ck-edit-send", onClick: send, disabled: !words, children: labels.editSend })] })] }));
}
/**
 * One turn. The asymmetry is deliberate: the person's own words get a pill —
 * a short aside they already know — and the answer gets the full column with
 * no box, because it is the thing being READ. Copy is on every answer; Retry
 * only on the last one, unless the product keeps versions (`onVersion`): then
 * a fork loses nothing.
 */
export function ChatMessage({ message, onRetry, another, renderLink = defaultRenderLink, showSpeaker = true, footer, last = false, onReply, speaker, share, onFeedback, renderers, onEdit, onVersion, labels = DEFAULT_THREAD_LABELS, }) {
    const [editing, setEditing] = useState(false);
    if (message.role === "user") {
        return (_jsxs("div", { className: editing ? "ck-turn ck-turn-user ck-turn-editing" : "ck-turn ck-turn-user", children: [((message.attachments && message.attachments.length > 0) ||
                    (message.chips && message.chips.length > 0)) && (_jsxs("div", { className: "ck-turn-files", children: [message.attachments?.map((a, i) => a.kind === "image" && a.previewUrl ? (_jsx("img", { src: a.previewUrl, alt: a.name, className: "ck-attach-thumb" }, i)) : (_jsxs("span", { className: "ck-attach-file", children: [_jsx(IconFile, {}), _jsx("span", { className: "ck-truncate", children: a.name })] }, i))), message.chips?.map((c, i) => c.href ? (_jsxs("a", { href: c.href, className: "ck-attach-file ck-turn-chip", children: [_jsx(IconFile, {}), _jsx("span", { className: "ck-truncate", children: c.label })] }, `c${i}`)) : (_jsxs("span", { className: "ck-attach-file ck-turn-chip", children: [_jsx(IconFile, {}), _jsx("span", { className: "ck-truncate", children: c.label })] }, `c${i}`)))] })), editing && onEdit ? (_jsx(QuestionEditor, { text: message.content, labels: labels, onCancel: () => setEditing(false), onSend: (text) => {
                        setEditing(false);
                        if (text !== message.content)
                            onEdit(text);
                    } })) : (message.content && _jsx("div", { className: "ck-bubble", children: message.content })), !editing && message.content && (onEdit || (onVersion && message.versions)) && (_jsx(QuestionActions, { message: message, onEdit: onEdit && (() => setEditing(true)), onVersion: onVersion, labels: labels }))] }));
    }
    const parsed = extractReplies(message.content);
    const replies = message.replies ?? parsed.replies;
    // Replies handed in by the app still get no heading drawn over them.
    if (message.replies && message.replies.length > 0)
        parsed.text = dropReplyLabel(parsed.text);
    const cls = ["ck-turn", "ck-turn-answer"];
    if (message.speaker?.id)
        cls.push(`ck-from-${message.speaker.id}`);
    // A failed turn and the latest answer never hide their buttons: Retry after
    // a failure is the one thing the reader needs, and a hover it cannot do on
    // a phone must not stand between them.
    if (last || message.failed)
        cls.push("ck-turn-pinned");
    if (message.failed)
        cls.push("ck-turn-failed");
    return (_jsxs("div", { className: cls.join(" "), children: [showSpeaker && message.speaker && _jsx(SpeakerLine, { speaker: message.speaker, labels: labels }), message.thinking && _jsx(ThinkingRow, { thinking: message.thinking, labels: labels }), message.failed ? (_jsx("p", { className: "ck-failed", role: "status", "data-ck-failure": message.failure?.kind, children: message.failure?.message || message.content || labels.failed })) : (_jsx(Markdown, { text: parsed.text, citations: message.citations, renderLink: renderLink, onReply: last ? onReply : undefined, renderers: renderers, alertLabels: labels.alerts, codeLabels: codeLabels(labels) })), footer, message.failed ? ((message.failure?.action || another || (onRetry && message.failure?.retry !== false)) && (_jsxs("div", { className: "ck-turn-actions", children: [message.failure?.action && (_jsx("a", { className: "ck-action ck-failure-action", href: message.failure.action.href, children: message.failure.action.label })), onRetry && message.failure?.retry !== false && (_jsxs("button", { type: "button", className: "ck-action", onClick: onRetry, children: [_jsx(IconRetry, {}), _jsx("span", { children: labels.retry })] })), another && _jsx(Another, { message: message, another: another, labels: labels })] }))) : (_jsxs(AnswerActions, { text: parsed.text, onRetry: onRetry, speaker: speaker, share: share, labels: labels, messageId: message.id, onFeedback: onFeedback, children: [_jsx(Versions, { message: message, onVersion: onVersion, labels: labels }), another && _jsx(Another, { message: message, another: another, labels: labels })] })), last && onReply && !message.failed && replies.length > 0 && (_jsx(ChatReplies, { replies: replies, onPick: onReply, label: labels.replies }))] }));
}
/** "Ask another AI" in the row under an answer, and who wrote this one. */
function Another({ message, another, labels, }) {
    const [open, setOpen] = useState(false);
    const choices = another.choices(message);
    const by = message.failed ? null : another.by?.(message);
    return (_jsxs(_Fragment, { children: [choices.length > 0 && (_jsxs("button", { type: "button", className: "ck-action", "aria-expanded": open, onClick: () => setOpen(!open), children: [_jsx(IconSwap, {}), _jsx("span", { children: labels.another ?? "Ask another AI" })] })), by && _jsx("span", { className: "ck-another-by", children: by }), open && choices.length > 0 && (_jsxs("div", { className: "ck-another", role: "group", "aria-label": labels.another ?? "Ask another AI", children: [_jsx("span", { children: labels.anotherAsk ?? "Ask" }), choices.map((c) => (_jsx("button", { type: "button", className: "ck-another-choice", onClick: () => {
                            setOpen(false);
                            another.onAsk(message, c.id);
                        }, children: c.label }, c.id))), _jsx("button", { type: "button", className: "ck-action", "aria-label": labels.anotherClose ?? "Close", title: labels.anotherClose ?? "Close", onClick: () => setOpen(false), children: _jsx(IconX, {}) })] }))] }));
}
const codeLabels = (l) => ({
    ...(l.copyCode ? { copyCode: l.copyCode } : {}),
    ...(l.code ? { code: l.code } : {}),
    copied: l.copied,
});
/** Who is speaking: the name, an "Agent" mark, and whom it works for. */
function SpeakerLine({ speaker, labels }) {
    const agent = speaker.kind === "agent";
    return (_jsxs("span", { className: agent ? "ck-speaker ck-speaker-agent" : "ck-speaker", children: [speaker.name, agent && (_jsx("span", { className: "ck-speaker-kind", children: labels.agent ?? DEFAULT_THREAD_LABELS.agent })), speaker.onBehalfOf && (_jsxs("span", { className: "ck-speaker-for", children: [" · ", (labels.onBehalfOf ?? DEFAULT_THREAD_LABELS.onBehalfOf ?? "for {name}").replace("{name}", speaker.onBehalfOf)] }))] }));
}
/**
 * The replies under an answer. Exported for apps that render their own
 * thread, so the buttons look and behave the same in every product.
 */
export function ChatReplies({ replies, onPick, label = DEFAULT_THREAD_LABELS.replies, disabled = false, }) {
    if (replies.length === 0)
        return null;
    return (_jsx("div", { className: "ck-replies", role: "group", "aria-label": label, children: replies.map((r, i) => (_jsx("button", { type: "button", className: i === 0 ? "ck-reply ck-reply-lead" : "ck-reply", disabled: disabled, onClick: () => onPick(r), children: r }, r))) }));
}
/**
 * The dots and one line while no word has arrived. The line changes once,
 * after `STILL_WORKING_AFTER_MS`, so a slow answer does not read as a page
 * that hung (`waiting.ts`). Mounted per live turn: the clock starts with it.
 */
function LiveWaiting({ status, since, labels, }) {
    const [slow, setSlow] = useState(false);
    // The clock is read in the effect, never while rendering: the server and
    // the first paint agree on the first line whatever the time is.
    useEffect(() => {
        const waited = since === undefined ? 0 : Date.now() - since;
        const timer = setTimeout(() => setSlow(true), Math.max(0, STILL_WORKING_AFTER_MS - waited));
        return () => clearTimeout(timer);
    }, [since]);
    return (_jsxs("p", { className: "ck-live", role: "status", "aria-live": "polite", "data-ck-waiting": slow ? "slow" : "new", children: [_jsxs("span", { className: "ck-dots", "aria-hidden": true, children: [_jsx("span", {}), _jsx("span", {}), _jsx("span", {})] }), waitingLabel(slow ? STILL_WORKING_AFTER_MS : 0, {
                working: labels.working,
                ...(labels.stillWorking ? { stillWorking: labels.stillWorking } : {}),
            }, status)] }));
}
/**
 * "Thought for 3m 38s ›" above an answer, opening to the steps; while a turn
 * runs, the same row open with the steps arriving and the newest one marked.
 */
export function ThinkingRow({ thinking, live = false, labels = DEFAULT_THREAD_LABELS, }) {
    const steps = thinking.steps ?? [];
    if (!live && steps.length === 0 && !thinking.summary && thinking.durationMs === undefined)
        return null;
    const title = live
        ? labels.thinking
        : thinking.durationMs !== undefined
            ? labels.thoughtFor.replace("{time}", formatThinkingDuration(thinking.durationMs))
            : labels.thought;
    const body = steps.length > 0 || thinking.summary ? (_jsxs("div", { className: "ck-thinking-body", children: [thinking.summary && _jsx("p", { children: thinking.summary }), steps.length > 0 && (_jsx("ol", { className: "ck-thinking-steps", children: steps.map((step, i) => (_jsxs("li", { className: live && i === steps.length - 1 ? "ck-thinking-now" : undefined, children: [_jsx("span", { children: step.label }), step.detail && _jsx("small", { children: step.detail })] }, i))) }))] })) : null;
    if (live)
        return (_jsxs("div", { className: "ck-thinking ck-thinking-live", role: "status", "aria-live": "polite", children: [_jsxs("span", { className: "ck-thinking-title", children: [_jsxs("span", { className: "ck-dots", "aria-hidden": true, children: [_jsx("span", {}), _jsx("span", {}), _jsx("span", {})] }), title] }), body] }));
    if (!body)
        return (_jsx("p", { className: "ck-thinking", children: _jsx("span", { className: "ck-thinking-title", children: title }) }));
    return (_jsxs("details", { className: "ck-thinking", children: [_jsxs("summary", { className: "ck-thinking-title", children: [title, _jsx(IconChevron, {})] }), body] }));
}
/**
 * The conversation. Follows new tokens only while the reader is at the
 * bottom, with a button back down once they are not; a turn in flight can be
 * stopped from where it is being written.
 */
export function ChatThread({ messages, live = null, loading = false, stopped = false, unanswered = false, onStop, onRetry, another, onReply, onEdit, onVersion, renderLink = defaultRenderLink, renderFooter, renderBefore, readFromQuestion, showSpeakers, speaker, share, onFeedback, renderers, empty, children, labels: labelOverrides, }) {
    const labels = { ...DEFAULT_THREAD_LABELS, ...labelOverrides };
    const { scrollRef, endRef, following, pageScroll, onScroll, jumpToBottom } = useStickToBottom([messages.length, live?.text, live?.status, live?.steps?.length, stopped], messages.filter((message) => message.role === "user").length, readFromQuestion);
    if (loading) {
        return (_jsx("div", { className: "ck-thread-loading", role: "status", children: labels.loading }));
    }
    if (messages.length === 0 && !live && !stopped)
        return _jsx(_Fragment, { children: empty ?? null });
    const speakers = new Set([...messages.map((m) => m.speaker?.name), live?.speaker?.name].filter(Boolean));
    const named = showSpeakers ?? speakers.size > 1;
    const lastAnswer = [...messages].reverse().find((m) => m.role === "assistant");
    return (_jsxs("div", { className: "ck-thread-wrap", children: [_jsx("div", { ref: scrollRef, className: "ck-thread", onScroll: onScroll, children: _jsxs("div", { className: "ck-thread-inner", children: [messages.map((m, index) => (_jsxs(Fragment, { children: [renderBefore?.(m, { index, messages }) ?? null, _jsx(ChatMessage, { message: m, onRetry: onRetry && (onVersion || m.id === lastAnswer?.id) && !live
                                        ? () => onRetry(m)
                                        : undefined, another: (onVersion || m.id === lastAnswer?.id) && !live ? another : undefined, onEdit: onEdit && !live ? (text) => onEdit(m, text) : undefined, onVersion: live ? undefined : onVersion, renderLink: renderLink, showSpeaker: named, footer: renderFooter?.(m, { isLatest: m.id === lastAnswer?.id, index }), last: m.id === lastAnswer?.id, onReply: live || stopped ? undefined : onReply, speaker: speaker, share: share, onFeedback: onFeedback, renderers: renderers, labels: labels })] }, m.id))), live && (_jsxs("div", { className: "ck-turn ck-turn-answer", children: [named && live.speaker && _jsx(SpeakerLine, { speaker: live.speaker, labels: labels }), live.steps && live.steps.length > 0 && (_jsx(ThinkingRow, { thinking: { steps: live.steps }, live: true, labels: labels })), live.text ? (_jsx(Markdown, { text: extractReplies(live.text, { streaming: true }).text, renderLink: renderLink, renderers: renderers, alertLabels: labels.alerts, codeLabels: codeLabels(labels) })) : live.steps && live.steps.length > 0 ? null : (_jsx(LiveWaiting, { status: live.status, since: live.since, labels: labels })), onStop && (_jsxs("button", { type: "button", className: "ck-stop", onClick: onStop, children: [_jsx(IconStop, {}), labels.stop] }))] })), stopped && !live && (_jsx("p", { className: "ck-stopped", role: "status", children: labels.stopped })), unanswered && !stopped && !live && !loading && (_jsxs("div", { className: "ck-unanswered", role: "status", children: [_jsx("p", { children: labels.unanswered }), onRetry && (_jsxs("button", { type: "button", className: "ck-action", onClick: () => onRetry(), children: [_jsx(IconRetry, {}), _jsx("span", { children: labels.retry })] }))] })), children, _jsx("div", { ref: endRef })] }) }), !following && (_jsx("button", { type: "button", className: `ck-jump${pageScroll ? " ck-jump-page" : ""}`, onClick: jumpToBottom, "aria-label": labels.jump, title: labels.jump, children: _jsx(IconArrowDown, {}) }))] }));
}
/** What a starter shows, what it sends, and its language. */
export function starterParts(s) {
    if (typeof s === "string")
        return { label: s, prompt: s };
    const prompt = s.prompt ?? s.text ?? s.label ?? "";
    return { label: s.label ?? prompt, prompt, lang: s.lang };
}
/** The empty state that starts a conversation. It disappears once one has. */
export function ChatStarters({ starters, onPick, title, }) {
    return (_jsxs("div", { className: "ck-starters", children: [title && _jsx("div", { className: "ck-starters-title", children: title }), _jsx("div", { className: "ck-starters-list", children: starters.map((s, i) => {
                    const { label, prompt, lang } = starterParts(s);
                    return (_jsx("button", { type: "button", className: "ck-starter", lang: lang, onClick: () => onPick(prompt), children: label }, i));
                }) })] }));
}
/**
 * A thin rule with a word in it, between two turns: where the conversation
 * changed (a mode, a day, a participant). Quiet on purpose; it is read in
 * passing, not acted on. Put it in `renderBefore`, or after the last turn.
 */
export function ThreadDivider({ label }) {
    return (_jsx("p", { className: "ck-divider", role: "separator", "aria-label": label, children: _jsx("span", { "aria-hidden": true, children: label }) }));
}
//# sourceMappingURL=Thread.js.map