"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { fitMedia, formatBytes, formatDuration, type MessengerAttachment } from "../messenger.js";
import {
  IconArrowLeft,
  IconChevron,
  IconDownload,
  IconFile,
  IconPause,
  IconPlay,
  IconVideo,
  IconX,
} from "./icons.js";
import type { MessengerLabels } from "./messenger-labels.js";

/**
 * A face in the Messenger. A person is a circle, an agent a rounded square:
 * the shape says which before any word is read. Without a picture, a person
 * is their initials and an agent is `fallback` (the product's own mark, or
 * the package's).
 */
export function MessengerAvatar({
  name,
  src,
  agent = false,
  size = "md",
  online,
  fallback,
}: {
  name: string;
  src?: string | null;
  agent?: boolean;
  size?: "sm" | "md" | "lg";
  online?: boolean;
  fallback?: ReactNode;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toUpperCase();
  return (
    <span
      className={`ck-msgr-avatar ck-msgr-avatar-${size}${agent ? " ck-msgr-avatar-agent" : ""}`}
      aria-hidden="true"
    >
      {src && !broken ? (
        <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} />
      ) : (
        (fallback ?? initials)
      )}
      {online && <span className="ck-msgr-online" />}
    </span>
  );
}

/** How wide and tall a single picture may be drawn in a thread, in CSS pixels. */
const ONE_MAX = { width: 288, height: 360 };

function MediaTile({
  attachment,
  onOpen,
  labels,
  alone,
  more,
}: {
  attachment: MessengerAttachment;
  onOpen: () => void;
  labels: MessengerLabels;
  alone: boolean;
  /** "+3" over the last tile when there are more than fit. */
  more?: number;
}) {
  const [gone, setGone] = useState(false);
  const video = attachment.kind === "video";
  const picture = video ? attachment.posterUrl : attachment.url;
  const size = alone
    ? fitMedia(attachment.width, attachment.height, ONE_MAX.width, ONE_MAX.height)
    : null;
  return (
    <button
      type="button"
      className={`ck-msgr-media${alone ? " ck-msgr-media-one" : ""}`}
      style={
        size ? { width: size.width, aspectRatio: `${size.width} / ${size.height}` } : undefined
      }
      onClick={onOpen}
      aria-label={video ? labels.playVideo : labels.open.replace("{name}", attachment.name)}
    >
      {picture && !gone ? (
        <img
          src={picture}
          alt=""
          loading="lazy"
          decoding="async"
          width={size?.width}
          height={size?.height}
          onError={() => setGone(true)}
        />
      ) : (
        <span className="ck-msgr-media-blank">{video ? <IconVideo /> : <IconFile />}</span>
      )}
      {video && (
        <>
          <span className="ck-msgr-play">
            <IconPlay />
          </span>
          {attachment.durationMs !== undefined && (
            <span className="ck-msgr-duration">{formatDuration(attachment.durationMs)}</span>
          )}
        </>
      )}
      {more !== undefined && more > 0 && <span className="ck-msgr-more-media">+{more}</span>}
    </button>
  );
}

function FileRow({
  attachment,
  labels,
}: {
  attachment: MessengerAttachment;
  labels: MessengerLabels;
}) {
  return (
    <a
      className="ck-msgr-file"
      href={attachment.downloadUrl ?? attachment.url}
      // Never opened in place: a file from storage is not the app's page.
      download={attachment.name}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${labels.download}: ${attachment.name}`}
    >
      <span className="ck-msgr-file-icon">
        <IconFile />
      </span>
      <span className="ck-msgr-file-text">
        <span className="ck-truncate">{attachment.name}</span>
        <small>{formatBytes(attachment.bytes)}</small>
      </span>
      <span className="ck-msgr-file-get">
        <IconDownload />
      </span>
    </a>
  );
}

/** The playback speeds a voice note offers, in turn. */
export const VOICE_SPEEDS = [1, 1.5, 2] as const;

/** Only one voice plays at a time: starting one pauses the one before. */
let playing: HTMLAudioElement | null = null;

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
const transcripts = new Map<string, string>();

/**
 * "Show text" under a voice message: its words, asked for when tapped (the
 * app makes them once and keeps them), shown under the player, hidden again
 * with one more tap.
 */
function VoiceText({
  attachment,
  labels,
  transcribe,
}: {
  attachment: MessengerAttachment;
  labels: MessengerLabels;
  transcribe: (attachment: MessengerAttachment) => Promise<string>;
}) {
  const [state, setState] = useState<"hidden" | "loading" | "shown" | "failed">("hidden");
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
    } catch (error) {
      const said = (error as { userMessage?: unknown })?.userMessage;
      setProblem(typeof said === "string" && said ? said : labels.voiceTextFailed);
      setState("failed");
    }
  };
  return (
    <div className="ck-msgr-note-text">
      <button
        type="button"
        className="ck-msgr-note-text-toggle"
        onClick={() => void show()}
        disabled={state === "loading"}
        aria-expanded={state === "shown"}
      >
        {state === "loading"
          ? labels.voiceTextLoading
          : state === "shown"
            ? labels.voiceTextHide
            : labels.voiceTextShow}
      </button>
      {state === "shown" && <p className="ck-msgr-note-words">{text || labels.voiceTextEmpty}</p>}
      {state === "failed" && <p className="ck-msgr-problem">{problem}</p>}
    </div>
  );
}

export function VoiceNote({
  attachment,
  labels,
  transcribe,
}: {
  attachment: MessengerAttachment;
  labels: MessengerLabels;
  /** The words of a voice message, made by the app: "Show text" appears with it. */
  transcribe?: (attachment: MessengerAttachment) => Promise<string>;
}) {
  const player = <VoicePlayer attachment={attachment} labels={labels} />;
  if (!transcribe) return player;
  return (
    <div className="ck-msgr-note-wrap">
      {player}
      <VoiceText attachment={attachment} labels={labels} transcribe={transcribe} />
    </div>
  );
}

function VoicePlayer({
  attachment,
  labels,
}: {
  attachment: MessengerAttachment;
  labels: MessengerLabels;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState<number | undefined>(attachment.durationMs);
  const [speed, setSpeed] = useState<(typeof VOICE_SPEEDS)[number]>(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = audio.current;
    return () => {
      if (el && playing === el) playing = null;
      el?.pause();
    };
  }, []);

  const toggle = async () => {
    const el = audio.current;
    if (!el) return;
    if (!el.paused) {
      el.pause();
      return;
    }
    if (playing && playing !== el) playing.pause();
    playing = el;
    el.playbackRate = speed;
    try {
      setFailed(false);
      await el.play();
    } catch {
      setFailed(true);
    }
  };

  const total = length ?? 0;
  const shown = on || at > 0 ? at : total;
  return (
    <div className="ck-msgr-note" data-playing={on ? "true" : undefined}>
      <audio
        ref={audio}
        preload="none"
        src={attachment.url}
        onPlay={() => setOn(true)}
        onPause={() => setOn(false)}
        onEnded={() => {
          setOn(false);
          setAt(0);
          if (audio.current) audio.current.currentTime = 0;
        }}
        onTimeUpdate={(e) => setAt(Math.round(e.currentTarget.currentTime * 1000))}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setLength(Math.round(d * 1000));
        }}
        onError={() => {
          setOn(false);
          setFailed(true);
        }}
      />
      <button
        type="button"
        className="ck-msgr-note-play"
        onClick={() => void toggle()}
        aria-label={on ? labels.voicePause : labels.voicePlay}
        title={on ? labels.voicePause : labels.voicePlay}
      >
        {on ? <IconPause /> : <IconPlay />}
      </button>
      <input
        type="range"
        className="ck-msgr-note-track"
        min={0}
        max={Math.max(total, 1)}
        step={100}
        value={Math.min(at, total || at)}
        disabled={!total}
        aria-label={labels.voicePosition}
        aria-valuetext={`${formatDuration(at)} / ${formatDuration(total)}`}
        onChange={(e) => {
          const ms = Number(e.target.value);
          setAt(ms);
          if (audio.current) audio.current.currentTime = ms / 1000;
        }}
        style={{ ["--ck-note-at" as string]: total ? `${(at / total) * 100}%` : "0%" }}
      />
      <span className="ck-msgr-note-time">
        {failed ? labels.voiceUnplayable : formatDuration(shown)}
      </span>
      <button
        type="button"
        className="ck-msgr-note-speed"
        onClick={() => {
          const next = VOICE_SPEEDS[(VOICE_SPEEDS.indexOf(speed) + 1) % VOICE_SPEEDS.length]!;
          setSpeed(next);
          if (audio.current) audio.current.playbackRate = next;
        }}
        aria-label={labels.voiceSpeed.replace("{speed}", String(speed))}
        title={labels.voiceSpeed.replace("{speed}", String(speed))}
      >
        {speed}×
      </button>
    </div>
  );
}

/** At most this many pictures are drawn on a message; the rest are "+n". */
const GRID_MAX = 4;

/**
 * What was sent with a message: pictures and films as tiles (one large, more
 * as a grid) that open in the viewer, a recording as a player, anything else
 * as a row that downloads. A film is drawn as its still and loads nothing
 * until it is opened.
 */
export function MessageAttachments({
  attachments,
  labels,
  caption,
  transcribe,
}: {
  attachments: readonly MessengerAttachment[];
  labels: MessengerLabels;
  /** Shown in the viewer under the picture: who sent it, and when. */
  caption?: string;
  /** The words of a voice message (`transport.transcribe`): "Show text". */
  transcribe?: (attachment: MessengerAttachment) => Promise<string>;
}) {
  const media = attachments.filter((a) => a.kind === "image" || a.kind === "video");
  const audio = attachments.filter((a) => a.kind === "audio");
  const files = attachments.filter((a) => a.kind === "file");
  const [viewing, setViewing] = useState<number | null>(null);
  const shown = media.slice(0, GRID_MAX);
  return (
    <div className="ck-msgr-attachments">
      {media.length > 0 && (
        <div
          className={media.length === 1 ? "ck-msgr-grid ck-msgr-grid-one" : "ck-msgr-grid"}
          data-count={Math.min(media.length, GRID_MAX)}
        >
          {shown.map((a, i) => (
            <MediaTile
              key={a.id}
              attachment={a}
              labels={labels}
              alone={media.length === 1}
              onOpen={() => setViewing(i)}
              more={i === GRID_MAX - 1 ? media.length - GRID_MAX : undefined}
            />
          ))}
        </div>
      )}
      {audio.map((a) => (
        <VoiceNote key={a.id} attachment={a} labels={labels} transcribe={transcribe} />
      ))}
      {files.map((a) => (
        <FileRow key={a.id} attachment={a} labels={labels} />
      ))}
      {viewing !== null && media[viewing] && (
        <MediaViewer
          media={media}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
          labels={labels}
          caption={caption}
        />
      )}
    </div>
  );
}

/**
 * A picture or a film, the whole screen. A native `<dialog>`: Escape, the
 * focus trap and focus coming back to the tile are the browser's. Left and
 * right move through what the message carried.
 */
export function MediaViewer({
  media,
  index,
  onIndex,
  onClose,
  labels,
  caption,
}: {
  media: readonly MessengerAttachment[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  labels: MessengerLabels;
  caption?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open && typeof d.showModal === "function") d.showModal();
  }, []);
  useEffect(() => setFailed(false), [index]);
  const current = media[index]!;
  const many = media.length > 1;
  const step = (by: number) => onIndex((index + by + media.length) % media.length);
  return (
    <dialog
      ref={ref}
      className="ck-msgr-viewer"
      aria-label={labels.viewer}
      onClose={onClose}
      onKeyDown={(e) => {
        if (!many) return;
        if (e.key === "ArrowLeft") step(-1);
        else if (e.key === "ArrowRight") step(1);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ck-msgr-viewer-bar">
        <button
          type="button"
          className="ck-msgr-viewer-btn"
          onClick={onClose}
          aria-label={labels.close}
          title={labels.close}
        >
          <IconX />
        </button>
        <span className="ck-msgr-viewer-title">
          <span className="ck-truncate">{caption ?? current.name}</span>
          {many && (
            <small>
              {labels.position
                .replace("{i}", String(index + 1))
                .replace("{n}", String(media.length))}
            </small>
          )}
        </span>
        <a
          className="ck-msgr-viewer-btn"
          href={current.downloadUrl ?? current.url}
          download={current.name}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={labels.download}
          title={labels.download}
        >
          <IconDownload />
        </a>
      </div>
      <div
        className="ck-msgr-viewer-stage"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {failed ? (
          <p className="ck-msgr-viewer-gone" role="status">
            {labels.unavailable}
          </p>
        ) : current.kind === "video" ? (
          <video
            key={current.id}
            src={current.url}
            poster={current.posterUrl}
            controls
            autoPlay
            playsInline
            onError={() => setFailed(true)}
          />
        ) : (
          <img
            key={current.id}
            src={current.url}
            alt={current.name}
            onError={() => setFailed(true)}
          />
        )}
      </div>
      {many && (
        <>
          <button
            type="button"
            className="ck-msgr-viewer-btn ck-msgr-viewer-prev"
            onClick={() => step(-1)}
            aria-label={labels.previous}
            title={labels.previous}
          >
            <IconArrowLeft />
          </button>
          <button
            type="button"
            className="ck-msgr-viewer-btn ck-msgr-viewer-next"
            onClick={() => step(1)}
            aria-label={labels.next}
            title={labels.next}
          >
            <IconChevron />
          </button>
        </>
      )}
    </dialog>
  );
}
