"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef } from "react";
import { plainTextForSpeech } from "../speech.js";
import { IconX } from "./icons.js";
import { useLiveVoice } from "./use-live-voice.js";
export const DEFAULT_LIVE_VOICE_LABELS = {
    title: "Talk",
    connecting: "Connecting…",
    listening: "Listening. Just speak.",
    muted: "Muted. Tap to be heard again.",
    speaking: "Speak over it, or tap, to cut in.",
    pressConnecting: "Connecting",
    pressListening: "Mute my microphone",
    pressMuted: "Unmute my microphone",
    pressSpeaking: "Stop and listen to me",
    end: "End",
    again: "Talk again",
    ended: {
        microphone: "The microphone could not be opened. Allow it for this page and try again.",
        unavailable: "A live call is not set up here.",
        connection: "The call dropped.",
        idle: "Nobody spoke for a while, so the call was ended.",
    },
};
/**
 * A live call, full screen: the same screen as `VoiceMode`, so a product's
 * two ways of talking look like one. Open it from a tap; closing it shuts
 * the microphone, the voice and the connection.
 */
export function LiveVoice({ open, onClose, name, note, labels: given, ...opts }) {
    const labels = {
        ...DEFAULT_LIVE_VOICE_LABELS,
        ...given,
        ended: { ...DEFAULT_LIVE_VOICE_LABELS.ended, ...given?.ended },
    };
    const call = useLiveVoice(opts);
    const ref = useRef(null);
    const { start, end, state } = call;
    useEffect(() => {
        const d = ref.current;
        if (!d)
            return;
        if (open && !d.open && typeof d.showModal === "function") {
            d.showModal();
            start();
        }
        else if (!open && d.open) {
            end();
            d.close();
        }
    }, [open, start, end]);
    const { phase, muted } = state;
    // The orb moves as it does in voice mode: still while it waits, alive while it hears or speaks.
    const look = phase === "connecting" ? "thinking" : phase;
    const status = phase === "connecting"
        ? labels.connecting
        : phase === "speaking"
            ? labels.speaking
            : muted
                ? labels.muted
                : labels.listening;
    const line = phase === "speaking"
        ? plainTextForSpeech(state.answer)
        : phase === "listening"
            ? state.said
            : "";
    const reason = state.ended && state.ended !== "ended" ? state.reason || labels.ended[state.ended] : null;
    return (_jsxs("dialog", { ref: ref, className: "ck-voicemode ck-livevoice", "aria-label": name ? `${labels.title}: ${name}` : labels.title, onClose: () => {
            end();
            onClose();
        }, children: [_jsxs("div", { className: "ck-voicemode-top", children: [_jsx("span", { className: "ck-voicemode-name", children: name ?? labels.title }), _jsx("button", { type: "button", className: "ck-icon-btn", "aria-label": labels.end, onClick: onClose, children: _jsx(IconX, {}) })] }), _jsx("div", { className: "ck-voicemode-body", "data-phase": look, "data-live": phase, "data-muted": muted || undefined, children: phase === "off" ? (_jsxs(_Fragment, { children: [reason && (_jsx("p", { className: "ck-voicemode-reason", role: "status", children: reason })), _jsx("button", { type: "button", className: "ck-voicemode-again", onClick: start, children: labels.again })] })) : (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "ck-voicemode-orb", "data-phase": look, "data-muted": (muted && phase === "listening") || undefined, disabled: phase === "connecting", "aria-pressed": phase === "listening" ? muted : undefined, "aria-label": phase === "connecting"
                                ? labels.pressConnecting
                                : phase === "speaking"
                                    ? labels.pressSpeaking
                                    : muted
                                        ? labels.pressMuted
                                        : labels.pressListening, onClick: call.press, children: _jsx("span", { className: "ck-voicemode-ring", "aria-hidden": "true" }) }), _jsx("p", { className: "ck-voicemode-status", role: "status", children: status }), line && (_jsx("p", { className: "ck-voicemode-line", "data-phase": look, children: line }))] })) }), _jsxs("div", { className: "ck-voicemode-foot", children: [note && _jsx("p", { className: "ck-voicemode-note", children: note }), _jsx("button", { type: "button", className: "ck-voicemode-end", onClick: onClose, children: labels.end })] })] }));
}
//# sourceMappingURL=LiveVoice.js.map