"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { fitMedia, formatBytes, formatDuration } from "../messenger.js";
import { IconArrowLeft, IconChevron, IconDownload, IconFile, IconPause, IconPlay, IconVideo, IconX, } from "./icons.js";
/**
 * A face in the Messenger. A person is a circle, an agent a rounded square:
 * the shape says which before any word is read. Without a picture, a person
 * is their initials and an agent is `fallback` (the product's own mark, or
 * the package's).
 */
export function MessengerAvatar({ name, src, agent = false, size = "md", online, fallback, }) {
    const [broken, setBroken] = useState(false);
    useEffect(() => setBroken(false), [src]);
    const initials = name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => Array.from(word)[0] ?? "")
        .join("")
        .toUpperCase();
    return (_jsxs("span", { className: `ck-msgr-avatar ck-msgr-avatar-${size}${agent ? " ck-msgr-avatar-agent" : ""}`, "aria-hidden": "true", children: [src && !broken ? (_jsx("img", { src: src, alt: "", loading: "lazy", decoding: "async", onError: () => setBroken(true) })) : ((fallback ?? initials)), online && _jsx("span", { className: "ck-msgr-online" })] }));
}
/** How wide and tall a single picture may be drawn in a thread, in CSS pixels. */
const ONE_MAX = { width: 288, height: 360 };
function MediaTile({ attachment, onOpen, labels, alone, more, }) {
    const [gone, setGone] = useState(false);
    const video = attachment.kind === "video";
    const picture = video ? attachment.posterUrl : attachment.url;
    const size = alone
        ? fitMedia(attachment.width, attachment.height, ONE_MAX.width, ONE_MAX.height)
        : null;
    return (_jsxs("button", { type: "button", className: `ck-msgr-media${alone ? " ck-msgr-media-one" : ""}`, style: size ? { width: size.width, aspectRatio: `${size.width} / ${size.height}` } : undefined, onClick: onOpen, "aria-label": video ? labels.playVideo : labels.open.replace("{name}", attachment.name), children: [picture && !gone ? (_jsx("img", { src: picture, alt: "", loading: "lazy", decoding: "async", width: size?.width, height: size?.height, onError: () => setGone(true) })) : (_jsx("span", { className: "ck-msgr-media-blank", children: video ? _jsx(IconVideo, {}) : _jsx(IconFile, {}) })), video && (_jsxs(_Fragment, { children: [_jsx("span", { className: "ck-msgr-play", children: _jsx(IconPlay, {}) }), attachment.durationMs !== undefined && (_jsx("span", { className: "ck-msgr-duration", children: formatDuration(attachment.durationMs) }))] })), more !== undefined && more > 0 && _jsxs("span", { className: "ck-msgr-more-media", children: ["+", more] })] }));
}
function FileRow({ attachment, labels, }) {
    return (_jsxs("a", { className: "ck-msgr-file", href: attachment.downloadUrl ?? attachment.url, 
        // Never opened in place: a file from storage is not the app's page.
        download: attachment.name, target: "_blank", rel: "noopener noreferrer", "aria-label": `${labels.download}: ${attachment.name}`, children: [_jsx("span", { className: "ck-msgr-file-icon", children: _jsx(IconFile, {}) }), _jsxs("span", { className: "ck-msgr-file-text", children: [_jsx("span", { className: "ck-truncate", children: attachment.name }), _jsx("small", { children: formatBytes(attachment.bytes) })] }), _jsx("span", { className: "ck-msgr-file-get", children: _jsx(IconDownload, {}) })] }));
}
/** The playback speeds a voice note offers, in turn. */
export const VOICE_SPEEDS = [1, 1.5, 2];
/** Only one voice plays at a time: starting one pauses the one before. */
let playing = null;
/**
 * A recording on a message: play, where it is, how long, how fast. The
 * browser's own audio control is a different size and colour in every
 * browser, needs no less than 300px to be usable, and on a phone hides the
 * length until it is played; this is one row, the same everywhere.
 *
 * Nothing is loaded until Play: a thread of fifty voice notes costs nothing
 * to open.
 */
/** Transcripts already read in this page, by attachment: asked for once. */
const transcripts = new Map();
/**
 * "Show text" under a voice message: its words, asked for when tapped (the
 * app makes them once and keeps them), shown under the player, hidden again
 * with one more tap.
 */
function VoiceText({ attachment, labels, transcribe, }) {
    const [state, setState] = useState("hidden");
    const [text, setText] = useState(transcripts.get(attachment.id) ?? "");
    const [problem, setProblem] = useState("");
    const show = async () => {
        if (state === "shown") {
            setState("hidden");
            return;
        }
        const known = transcripts.get(attachment.id);
        if (known !== undefined) {
            setText(known);
            setState("shown");
            return;
        }
        setState("loading");
        try {
            const words = (await transcribe(attachment)).trim();
            transcripts.set(attachment.id, words);
            setText(words);
            setState("shown");
        }
        catch (error) {
            const said = error?.userMessage;
            setProblem(typeof said === "string" && said ? said : labels.voiceTextFailed);
            setState("failed");
        }
    };
    return (_jsxs("div", { className: "ck-msgr-note-text", children: [_jsx("button", { type: "button", className: "ck-msgr-note-text-toggle", onClick: () => void show(), disabled: state === "loading", "aria-expanded": state === "shown", children: state === "loading"
                    ? labels.voiceTextLoading
                    : state === "shown"
                        ? labels.voiceTextHide
                        : labels.voiceTextShow }), state === "shown" && _jsx("p", { className: "ck-msgr-note-words", children: text || labels.voiceTextEmpty }), state === "failed" && _jsx("p", { className: "ck-msgr-problem", children: problem })] }));
}
export function VoiceNote({ attachment, labels, transcribe, }) {
    const player = _jsx(VoicePlayer, { attachment: attachment, labels: labels });
    if (!transcribe)
        return player;
    return (_jsxs("div", { className: "ck-msgr-note-wrap", children: [player, _jsx(VoiceText, { attachment: attachment, labels: labels, transcribe: transcribe })] }));
}
function VoicePlayer({ attachment, labels, }) {
    const audio = useRef(null);
    const [on, setOn] = useState(false);
    const [at, setAt] = useState(0);
    const [length, setLength] = useState(attachment.durationMs);
    const [speed, setSpeed] = useState(1);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const el = audio.current;
        return () => {
            if (el && playing === el)
                playing = null;
            el?.pause();
        };
    }, []);
    const toggle = async () => {
        const el = audio.current;
        if (!el)
            return;
        if (!el.paused) {
            el.pause();
            return;
        }
        if (playing && playing !== el)
            playing.pause();
        playing = el;
        el.playbackRate = speed;
        try {
            setFailed(false);
            await el.play();
        }
        catch {
            setFailed(true);
        }
    };
    const total = length ?? 0;
    const shown = on || at > 0 ? at : total;
    return (_jsxs("div", { className: "ck-msgr-note", "data-playing": on ? "true" : undefined, children: [_jsx("audio", { ref: audio, preload: "none", src: attachment.url, onPlay: () => setOn(true), onPause: () => setOn(false), onEnded: () => {
                    setOn(false);
                    setAt(0);
                    if (audio.current)
                        audio.current.currentTime = 0;
                }, onTimeUpdate: (e) => setAt(Math.round(e.currentTarget.currentTime * 1000)), onLoadedMetadata: (e) => {
                    const d = e.currentTarget.duration;
                    if (Number.isFinite(d) && d > 0)
                        setLength(Math.round(d * 1000));
                }, onError: () => {
                    setOn(false);
                    setFailed(true);
                } }), _jsx("button", { type: "button", className: "ck-msgr-note-play", onClick: () => void toggle(), "aria-label": on ? labels.voicePause : labels.voicePlay, title: on ? labels.voicePause : labels.voicePlay, children: on ? _jsx(IconPause, {}) : _jsx(IconPlay, {}) }), _jsx("input", { type: "range", className: "ck-msgr-note-track", min: 0, max: Math.max(total, 1), step: 100, value: Math.min(at, total || at), disabled: !total, "aria-label": labels.voicePosition, "aria-valuetext": `${formatDuration(at)} / ${formatDuration(total)}`, onChange: (e) => {
                    const ms = Number(e.target.value);
                    setAt(ms);
                    if (audio.current)
                        audio.current.currentTime = ms / 1000;
                }, style: { ["--ck-note-at"]: total ? `${(at / total) * 100}%` : "0%" } }), _jsx("span", { className: "ck-msgr-note-time", children: failed ? labels.voiceUnplayable : formatDuration(shown) }), _jsxs("button", { type: "button", className: "ck-msgr-note-speed", onClick: () => {
                    const next = VOICE_SPEEDS[(VOICE_SPEEDS.indexOf(speed) + 1) % VOICE_SPEEDS.length];
                    setSpeed(next);
                    if (audio.current)
                        audio.current.playbackRate = next;
                }, "aria-label": labels.voiceSpeed.replace("{speed}", String(speed)), title: labels.voiceSpeed.replace("{speed}", String(speed)), children: [speed, "\u00D7"] })] }));
}
/** At most this many pictures are drawn on a message; the rest are "+n". */
const GRID_MAX = 4;
/**
 * What was sent with a message: pictures and films as tiles (one large, more
 * as a grid) that open in the viewer, a recording as a player, anything else
 * as a row that downloads. A film is drawn as its still and loads nothing
 * until it is opened.
 */
export function MessageAttachments({ attachments, labels, caption, transcribe, }) {
    const media = attachments.filter((a) => a.kind === "image" || a.kind === "video");
    const audio = attachments.filter((a) => a.kind === "audio");
    const files = attachments.filter((a) => a.kind === "file");
    const [viewing, setViewing] = useState(null);
    const shown = media.slice(0, GRID_MAX);
    return (_jsxs("div", { className: "ck-msgr-attachments", children: [media.length > 0 && (_jsx("div", { className: media.length === 1 ? "ck-msgr-grid ck-msgr-grid-one" : "ck-msgr-grid", "data-count": Math.min(media.length, GRID_MAX), children: shown.map((a, i) => (_jsx(MediaTile, { attachment: a, labels: labels, alone: media.length === 1, onOpen: () => setViewing(i), more: i === GRID_MAX - 1 ? media.length - GRID_MAX : undefined }, a.id))) })), audio.map((a) => (_jsx(VoiceNote, { attachment: a, labels: labels, transcribe: transcribe }, a.id))), files.map((a) => (_jsx(FileRow, { attachment: a, labels: labels }, a.id))), viewing !== null && media[viewing] && (_jsx(MediaViewer, { media: media, index: viewing, onIndex: setViewing, onClose: () => setViewing(null), labels: labels, caption: caption }))] }));
}
/**
 * A picture or a film, the whole screen. A native `<dialog>`: Escape, the
 * focus trap and focus coming back to the tile are the browser's. Left and
 * right move through what the message carried.
 */
export function MediaViewer({ media, index, onIndex, onClose, labels, caption, }) {
    const ref = useRef(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open && typeof d.showModal === "function")
            d.showModal();
    }, []);
    useEffect(() => setFailed(false), [index]);
    const current = media[index];
    const many = media.length > 1;
    const step = (by) => onIndex((index + by + media.length) % media.length);
    return (_jsxs("dialog", { ref: ref, className: "ck-msgr-viewer", "aria-label": labels.viewer, onClose: onClose, onKeyDown: (e) => {
            if (!many)
                return;
            if (e.key === "ArrowLeft")
                step(-1);
            else if (e.key === "ArrowRight")
                step(1);
        }, onClick: (e) => {
            if (e.target === e.currentTarget)
                onClose();
        }, children: [_jsxs("div", { className: "ck-msgr-viewer-bar", children: [_jsx("button", { type: "button", className: "ck-msgr-viewer-btn", onClick: onClose, "aria-label": labels.close, title: labels.close, children: _jsx(IconX, {}) }), _jsxs("span", { className: "ck-msgr-viewer-title", children: [_jsx("span", { className: "ck-truncate", children: caption ?? current.name }), many && (_jsx("small", { children: labels.position
                                    .replace("{i}", String(index + 1))
                                    .replace("{n}", String(media.length)) }))] }), _jsx("a", { className: "ck-msgr-viewer-btn", href: current.downloadUrl ?? current.url, download: current.name, target: "_blank", rel: "noopener noreferrer", "aria-label": labels.download, title: labels.download, children: _jsx(IconDownload, {}) })] }), _jsx("div", { className: "ck-msgr-viewer-stage", onClick: (e) => {
                    if (e.target === e.currentTarget)
                        onClose();
                }, children: failed ? (_jsx("p", { className: "ck-msgr-viewer-gone", role: "status", children: labels.unavailable })) : current.kind === "video" ? (_jsx("video", { src: current.url, poster: current.posterUrl, controls: true, autoPlay: true, playsInline: true, onError: () => setFailed(true) }, current.id)) : (_jsx("img", { src: current.url, alt: current.name, onError: () => setFailed(true) }, current.id)) }), many && (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "ck-msgr-viewer-btn ck-msgr-viewer-prev", onClick: () => step(-1), "aria-label": labels.previous, title: labels.previous, children: _jsx(IconArrowLeft, {}) }), _jsx("button", { type: "button", className: "ck-msgr-viewer-btn ck-msgr-viewer-next", onClick: () => step(1), "aria-label": labels.next, title: labels.next, children: _jsx(IconChevron, {}) })] }))] }));
}
//# sourceMappingURL=MessageAttachments.js.map