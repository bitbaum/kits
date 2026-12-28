"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { LiveVoiceEnd } from "../live-voice.js";
import { plainTextForSpeech } from "../speech.js";
import { IconX } from "./icons.js";
import { useLiveVoice, type UseLiveVoiceOptions } from "./use-live-voice.js";

export type LiveVoiceLabels = {
  title: string;
  /** Under the button, per state: what is happening and what a press does. */
  connecting: string;
  listening: string;
  muted: string;
  speaking: string;
  /** The big button's name for a screen reader. */
  pressConnecting: string;
  pressListening: string;
  pressMuted: string;
  pressSpeaking: string;
  end: string;
  again: string;
  /** Why the call is over. */
  ended: Record<Exclude<LiveVoiceEnd, "ended">, string>;
};

export const DEFAULT_LIVE_VOICE_LABELS: LiveVoiceLabels = {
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

export type LiveVoiceProps = UseLiveVoiceOptions & {
  open: boolean;
  onClose: () => void;
  /** Who is being talked to, shown above the button. */
  name?: string;
  /** A line under the call for its whole length: whose key pays, and about how much. */
  note?: ReactNode;
  labels?: Partial<LiveVoiceLabels>;
};

/**
 * A live call, full screen: the same screen as `VoiceMode`, so a product's
 * two ways of talking look like one. Open it from a tap; closing it shuts
 * the microphone, the voice and the connection.
 */
export function LiveVoice({ open, onClose, name, note, labels: given, ...opts }: LiveVoiceProps) {
  const labels = {
    ...DEFAULT_LIVE_VOICE_LABELS,
    ...given,
    ended: { ...DEFAULT_LIVE_VOICE_LABELS.ended, ...given?.ended },
  };
  const call = useLiveVoice(opts);
  const ref = useRef<HTMLDialogElement>(null);
  const { start, end, state } = call;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open && typeof d.showModal === "function") {
      d.showModal();
      start();
    } else if (!open && d.open) {
      end();
      d.close();
    }
  }, [open, start, end]);

  const { phase, muted } = state;
  // The orb moves as it does in voice mode: still while it waits, alive while it hears or speaks.
  const look = phase === "connecting" ? "thinking" : phase;
  const status =
    phase === "connecting"
      ? labels.connecting
      : phase === "speaking"
        ? labels.speaking
        : muted
          ? labels.muted
          : labels.listening;
  const line =
    phase === "speaking"
      ? plainTextForSpeech(state.answer)
      : phase === "listening"
        ? state.said
        : "";
  const reason =
    state.ended && state.ended !== "ended" ? state.reason || labels.ended[state.ended] : null;

  return (
    <dialog
      ref={ref}
      className="ck-voicemode ck-livevoice"
      aria-label={name ? `${labels.title}: ${name}` : labels.title}
      onClose={() => {
        end();
        onClose();
      }}
    >
      <div className="ck-voicemode-top">
        <span className="ck-voicemode-name">{name ?? labels.title}</span>
        <button type="button" className="ck-icon-btn" aria-label={labels.end} onClick={onClose}>
          <IconX />
        </button>
      </div>

      <div
        className="ck-voicemode-body"
        data-phase={look}
        data-live={phase}
        data-muted={muted || undefined}
      >
        {phase === "off" ? (
          <>
            {reason && (
              <p className="ck-voicemode-reason" role="status">
                {reason}
              </p>
            )}
            <button type="button" className="ck-voicemode-again" onClick={start}>
              {labels.again}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="ck-voicemode-orb"
              data-phase={look}
              data-muted={(muted && phase === "listening") || undefined}
              disabled={phase === "connecting"}
              aria-pressed={phase === "listening" ? muted : undefined}
              aria-label={
                phase === "connecting"
                  ? labels.pressConnecting
                  : phase === "speaking"
                    ? labels.pressSpeaking
                    : muted
                      ? labels.pressMuted
                      : labels.pressListening
              }
              onClick={call.press}
            >
              <span className="ck-voicemode-ring" aria-hidden="true" />
            </button>
            <p className="ck-voicemode-status" role="status">
              {status}
            </p>
            {line && (
              <p className="ck-voicemode-line" data-phase={look}>
                {line}
              </p>
            )}
          </>
        )}
      </div>

      <div className="ck-voicemode-foot">
        {note && <p className="ck-voicemode-note">{note}</p>}
        <button type="button" className="ck-voicemode-end" onClick={onClose}>
          {labels.end}
        </button>
      </div>
    </dialog>
  );
}
