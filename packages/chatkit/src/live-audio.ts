/**
 * The sound of a live call (live-voice.ts): a microphone that hands over
 * 16-bit mono PCM in small pieces, and a loudspeaker that plays such pieces
 * end to end and falls silent the moment it is told to.
 *
 * The arithmetic (making 48 kHz into 24 kHz, floats into 16-bit and back) is
 * pure and tested in Node. The two devices need a browser.
 */
import { LIVE_VOICE_RATE } from "./live-voice.js";

/* ── Arithmetic ────────────────────────────────────────────────────────── */

/**
 * Brings a stream of samples down to a lower rate, piece by piece. Each
 * output sample is the mean of the input samples it covers, which is also
 * the low-pass a voice needs. What is left over at the end of a piece is
 * carried into the next, so the pieces join without a click.
 */
export function createDownsampler(from: number, to: number): (input: Float32Array) => Float32Array {
  if (!(from > 0) || !(to > 0)) throw new Error("live audio: a rate must be positive");
  if (to >= from) return (input) => input;
  const step = from / to;
  let sum = 0;
  let count = 0;
  /** Where the next output sample ends, in input samples since the start. */
  let edge = step;
  let seen = 0;
  return (input) => {
    const out = new Float32Array(Math.ceil((input.length + count) / step) + 1);
    let n = 0;
    for (let i = 0; i < input.length; i++) {
      sum += input[i] as number;
      count++;
      seen++;
      if (seen >= edge) {
        out[n++] = sum / count;
        sum = 0;
        count = 0;
        edge += step;
      }
    }
    return out.subarray(0, n);
  };
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n =
      ((bytes[i] as number) << 16) | ((bytes[i + 1] as number) << 8) | (bytes[i + 2] as number);
    out += B64[n >> 18]! + B64[(n >> 12) & 63]! + B64[(n >> 6) & 63]! + B64[n & 63]!;
  }
  if (i + 1 === bytes.length) {
    const n = (bytes[i] as number) << 16;
    out += B64[n >> 18]! + B64[(n >> 12) & 63]! + "==";
  } else if (i + 2 === bytes.length) {
    const n = ((bytes[i] as number) << 16) | ((bytes[i + 1] as number) << 8);
    out += B64[n >> 18]! + B64[(n >> 12) & 63]! + B64[(n >> 6) & 63]! + "=";
  }
  return out;
}

const B64_AT: Record<string, number> = Object.fromEntries([...B64].map((c, i) => [c, i]));

function base64ToBytes(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, "");
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let n = 0;
  for (let i = 0; i + 1 < clean.length; i += 4) {
    const a = B64_AT[clean[i] as string] ?? 0;
    const b = B64_AT[clean[i + 1] as string] ?? 0;
    const c = B64_AT[clean[i + 2] as string];
    const d = B64_AT[clean[i + 3] as string];
    bytes[n++] = (a << 2) | (b >> 4);
    if (c !== undefined) bytes[n++] = ((b & 15) << 4) | (c >> 2);
    if (c !== undefined && d !== undefined) bytes[n++] = ((c & 3) << 6) | d;
  }
  return bytes.subarray(0, n);
}

/** Samples in -1…1 as base64 of 16-bit little-endian PCM. */
export function pcm16ToBase64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] as number));
    view.setInt16(i * 2, Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), true);
  }
  return bytesToBase64(bytes);
}

/** Base64 of 16-bit little-endian PCM as samples in -1…1. A stray last byte is dropped. */
export function pcm16FromBase64(text: string): Float32Array {
  const bytes = base64ToBytes(text);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const samples = new Float32Array(Math.floor(bytes.length / 2));
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 0x8000;
  return samples;
}

/* ── The microphone ────────────────────────────────────────────────────── */

type AudioCtor = typeof AudioContext;

function audioCtor(): AudioCtor | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext ??
    null
  );
}

/** True where a live call can run at all: a microphone, a loudspeaker and a socket. */
export function liveVoiceSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    !!audioCtor() &&
    typeof WebSocket !== "undefined"
  );
}

export type LiveMic = {
  /** Close the microphone. The browser's recording light goes out. */
  stop: () => void;
};

export type LiveMicOptions = {
  /** A piece of sound: base64 PCM16 at `rate`, about `pieceMs` long. */
  onPiece: (pcm: string) => void;
  /** The microphone ended by itself (unplugged, taken by a call). */
  onLost?: () => void;
  rate?: number;
  pieceMs?: number;
};

/**
 * Opens the microphone and hands over what it hears. Call it inside a tap:
 * a browser asks for the microphone only then.
 *
 * The browser's echo cancelling is asked for, so the voice answering through
 * the loudspeaker is not heard as the person speaking. The audio graph runs
 * at the device's own rate and is brought down here: a graph forced to
 * another rate than its microphone does not start in Firefox.
 */
export async function openLiveMic(opts: LiveMicOptions): Promise<LiveMic> {
  const Ctor = audioCtor();
  if (!Ctor || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("live audio: no microphone here");
  }
  const rate = opts.rate ?? LIVE_VOICE_RATE;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
  });
  const ctx = new Ctor();
  void ctx.resume().catch(() => {});
  const source = ctx.createMediaStreamSource(stream);
  // A script node, not a worklet: a worklet is a second script file, which a
  // package cannot ship past a page's content policy. For 40 ms of a voice
  // at a time the main thread is quick enough.
  const node = ctx.createScriptProcessor(2048, 1, 1);
  const down = createDownsampler(ctx.sampleRate, rate);
  const want = Math.max(1, Math.round((rate * (opts.pieceMs ?? 100)) / 1000));
  let kept = new Float32Array(0);
  let open = true;

  node.onaudioprocess = (event) => {
    if (!open) return;
    const fresh = down(event.inputBuffer.getChannelData(0));
    const all = new Float32Array(kept.length + fresh.length);
    all.set(kept);
    all.set(fresh, kept.length);
    let at = 0;
    for (; at + want <= all.length; at += want)
      opts.onPiece(pcm16ToBase64(all.subarray(at, at + want)));
    kept = all.slice(at);
  };
  // The node runs only while it leads somewhere; a silent gain keeps the
  // microphone out of the loudspeaker.
  const mute = ctx.createGain();
  mute.gain.value = 0;
  source.connect(node);
  node.connect(mute);
  mute.connect(ctx.destination);

  const stop = () => {
    if (!open) return;
    open = false;
    node.onaudioprocess = null;
    try {
      source.disconnect();
      node.disconnect();
      mute.disconnect();
    } catch {
      // Already apart.
    }
    for (const track of stream.getTracks()) track.stop();
    void ctx.close().catch(() => {});
  };
  for (const track of stream.getTracks()) {
    track.addEventListener("ended", () => {
      if (!open) return;
      stop();
      opts.onLost?.();
    });
  }
  return { stop };
}

/* ── The loudspeaker ───────────────────────────────────────────────────── */

export type LivePlayer = {
  /** Queue a piece (base64 PCM16) behind what is playing. */
  play: (pcm: string) => void;
  /** Fall silent now and forget what was queued. */
  stop: () => void;
  /** Stop and let the device go. */
  close: () => void;
};

export type LivePlayerOptions = {
  /** Sound started after silence. */
  onSound?: () => void;
  /** Everything queued has been played, or was stopped. */
  onQuiet?: () => void;
  rate?: number;
};

/**
 * Plays the pieces of an answer end to end. Make it inside a tap, or a phone
 * keeps it muted. `stop` is what makes speaking over an answer work: the
 * sound ends at once, not when the piece does.
 */
export function createLivePlayer(opts: LivePlayerOptions = {}): LivePlayer {
  const Ctor = audioCtor();
  if (!Ctor) throw new Error("live audio: no loudspeaker here");
  const rate = opts.rate ?? LIVE_VOICE_RATE;
  const ctx = new Ctor();
  void ctx.resume().catch(() => {});
  const playing = new Set<AudioBufferSourceNode>();
  /** When the last queued piece ends, on the context's clock. */
  let until = 0;
  let sounding = false;

  const quiet = () => {
    if (!sounding) return;
    sounding = false;
    opts.onQuiet?.();
  };

  const play = (pcm: string) => {
    const samples = pcm16FromBase64(pcm);
    if (samples.length === 0 || ctx.state === "closed") return;
    void ctx.resume().catch(() => {});
    const buffer = ctx.createBuffer(1, samples.length, rate);
    buffer.getChannelData(0).set(samples);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    // A hair of lead, so a piece that arrives late does not start in the past.
    const at = Math.max(until, ctx.currentTime + 0.03);
    source.start(at);
    until = at + buffer.duration;
    playing.add(source);
    source.onended = () => {
      playing.delete(source);
      if (playing.size === 0) quiet();
    };
    if (!sounding) {
      sounding = true;
      opts.onSound?.();
    }
  };

  const stop = () => {
    for (const source of playing) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Not started yet, or over already.
      }
    }
    playing.clear();
    until = 0;
    quiet();
  };

  return {
    play,
    stop,
    close: () => {
      stop();
      void ctx.close().catch(() => {});
    },
  };
}
