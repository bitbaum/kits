"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import {
  LIVE_VOICE_IDLE_MS,
  LIVE_VOICE_OFF,
  createLiveVoiceReader,
  liveVoiceReducer,
  type LiveVoiceLine,
  type LiveVoiceReader,
  type LiveVoiceState,
  type LiveVoiceTicket,
} from "../live-voice.js";
import {
  createLivePlayer,
  liveVoiceSupported,
  openLiveMic,
  type LiveMic,
  type LivePlayer,
} from "../live-audio.js";

/**
 * Thrown by `connect` when the product has no call to give, with words for
 * the person: "Add your own key to talk live." They are shown as they are.
 */
export class LiveVoiceUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LiveVoiceUnavailable";
  }
}

export type UseLiveVoiceOptions = {
  /**
   * Ask the product's server for a ticket (`createLiveVoiceTicket` there).
   * Reject with `LiveVoiceUnavailable` to say why there is none.
   */
  connect: (signal: AbortSignal) => Promise<LiveVoiceTicket>;
  /** A finished line of the call, in the order it was spoken: for the chat. */
  onLine?: (line: LiveVoiceLine) => void;
  /**
   * End the call when nobody has spoken for this long (`LIVE_VOICE_IDLE_MS`,
   * three minutes, by default). A provider bills an open call by the minute,
   * whether or not anything is said in it.
   */
  idleMs?: number;
};

export type LiveVoiceController = {
  /** False where this device has no microphone, loudspeaker or socket. */
  supported: boolean;
  state: LiveVoiceState;
  /** Open the call. Must run inside a tap: a browser opens a microphone only then. */
  start: () => void;
  end: () => void;
  /** The one big button. While it speaks: cut in. While it listens: mute, and unmute. */
  press: () => void;
};

/** If the provider never confirms the session, the call goes on after this long. */
const READY_GRACE_MS = 4000;

/**
 * A live call over a provider's speech model: the microphone stays open, the
 * answer is played as it comes, and speaking over it stops it. The rules are
 * `liveVoiceReducer`; the provider's messages are read by
 * `createLiveVoiceReader`; this joins them to a socket, a microphone and a
 * loudspeaker, and shuts all three when the call ends or the screen goes.
 */
export function useLiveVoice(opts: UseLiveVoiceOptions): LiveVoiceController {
  const [state, dispatch] = useReducer(liveVoiceReducer, LIVE_VOICE_OFF);
  const stateRef = useRef(state);
  stateRef.current = state;
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  /** Which call this is: anything that comes back for an older one is dropped. */
  const call = useRef(0);
  const parts = useRef<{
    socket: WebSocket | null;
    mic: LiveMic | null;
    player: LivePlayer | null;
    reader: LiveVoiceReader | null;
    abort: AbortController | null;
    grace: ReturnType<typeof setTimeout> | null;
    watch: ReturnType<typeof setInterval> | null;
    /** When somebody last spoke, the person or the voice. */
    heardAt: number;
    /** The session is confirmed: sound may flow to the provider. */
    ready: boolean;
    /** An answer is under way. */
    answering: boolean;
    /** The answer under way was cut: what still arrives of it is not played. */
    dropping: boolean;
  }>({
    socket: null,
    mic: null,
    player: null,
    reader: null,
    abort: null,
    grace: null,
    watch: null,
    heardAt: 0,
    ready: false,
    answering: false,
    dropping: false,
  });

  const shut = useCallback(() => {
    const p = parts.current;
    if (p.grace) clearTimeout(p.grace);
    if (p.watch) clearInterval(p.watch);
    p.abort?.abort();
    p.mic?.stop();
    p.player?.close();
    const socket = p.socket;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      try {
        socket.close();
      } catch {
        // Never opened.
      }
    }
    // What the person and the voice said up to here still belongs in the chat.
    for (const signal of p.reader?.close() ?? []) {
      if (signal.type === "line") optsRef.current.onLine?.(signal.line);
    }
    parts.current = {
      socket: null,
      mic: null,
      player: null,
      reader: null,
      abort: null,
      grace: null,
      watch: null,
      heardAt: 0,
      ready: false,
      answering: false,
      dropping: false,
    };
  }, []);

  const end = useCallback(() => {
    call.current++;
    shut();
    dispatch({ type: "end" });
  }, [shut]);

  const start = useCallback(() => {
    const mine = ++call.current;
    shut();
    dispatch({ type: "start" });
    const alive = () => mine === call.current;
    const fail = (
      endedBy: "microphone" | "unavailable" | "connection" | "idle",
      reason?: string,
    ) => {
      if (!alive()) return;
      call.current++;
      shut();
      dispatch({ type: "problem", end: endedBy, reason });
    };
    const p = parts.current;
    p.abort = new AbortController();
    p.reader = createLiveVoiceReader();

    const send = (message: unknown) => {
      const socket = parts.current.socket;
      if (socket && socket.readyState === 1) socket.send(JSON.stringify(message));
    };
    const ready = () => {
      if (!alive() || parts.current.ready) return;
      parts.current.ready = true;
      dispatch({ type: "ready" });
      // From here the call costs. It is not left open when nobody speaks.
      const idle = Math.max(1000, optsRef.current.idleMs ?? LIVE_VOICE_IDLE_MS);
      parts.current.heardAt = Date.now();
      parts.current.watch = setInterval(
        () => {
          if (Date.now() - parts.current.heardAt >= idle) fail("idle");
        },
        Math.min(5000, idle / 4),
      );
    };

    // The loudspeaker and the microphone are opened here, inside the tap.
    try {
      p.player = createLivePlayer({
        onSound: () => alive() && dispatch({ type: "sound" }),
        onQuiet: () => alive() && dispatch({ type: "quiet" }),
      });
    } catch {
      fail("microphone");
      return;
    }
    const mic = openLiveMic({
      onPiece: (pcm) => {
        const now = parts.current;
        if (alive() && now.ready && !stateRef.current.muted) {
          send({ type: "input_audio_buffer.append", audio: pcm });
        }
      },
      onLost: () => fail("microphone"),
    });
    mic.then(
      (opened) => {
        if (alive()) parts.current.mic = opened;
        else opened.stop();
      },
      () => fail("microphone"),
    );

    const ticket = optsRef.current.connect(p.abort.signal);
    ticket.catch((error: unknown) => {
      fail("unavailable", error instanceof LiveVoiceUnavailable ? error.message : undefined);
    });

    void Promise.all([ticket, mic]).then(
      ([given]) => {
        if (!alive()) return;
        let socket: WebSocket;
        try {
          socket = new WebSocket(given.url, given.protocols);
        } catch {
          fail("connection");
          return;
        }
        parts.current.socket = socket;
        socket.onopen = () => {
          send({ type: "session.update", session: given.session });
          parts.current.grace = setTimeout(ready, READY_GRACE_MS);
        };
        socket.onmessage = (event) => {
          if (!alive() || typeof event.data !== "string") return;
          let message: unknown;
          try {
            message = JSON.parse(event.data);
          } catch {
            return;
          }
          const now = parts.current;
          for (const signal of now.reader?.read(message) ?? []) {
            // Anything said, by either side, keeps the call open.
            if (signal.type !== "ready" && signal.type !== "fault") now.heardAt = Date.now();
            switch (signal.type) {
              case "ready":
                ready();
                break;
              case "speech":
                // The person speaks: the voice stops, and the rest of its
                // answer, still on its way, is not played.
                if (now.answering) now.dropping = true;
                now.player?.stop();
                dispatch({ type: "speech" });
                break;
              case "audio":
                now.answering = true;
                if (!now.dropping) now.player?.play(signal.pcm);
                break;
              case "saying":
                now.answering = true;
                if (!now.dropping) dispatch({ type: "saying", text: signal.text });
                break;
              case "said":
                now.answering = false;
                now.dropping = false;
                break;
              case "line":
                if (signal.line.role === "user")
                  dispatch({ type: "heard", text: signal.line.text });
                optsRef.current.onLine?.(signal.line);
                break;
              case "fault":
                // After the call is on, a fault is the provider's remark on
                // one message; before, it is the call not starting.
                if (!now.ready) fail("connection");
                break;
            }
          }
        };
        socket.onclose = () => fail("connection");
        socket.onerror = () => fail("connection");
      },
      () => {
        // Each of the two has said why already.
      },
    );
  }, [shut]);

  const press = useCallback(() => {
    const now = stateRef.current;
    if (now.phase === "speaking") {
      const p = parts.current;
      if (p.answering) p.dropping = true;
      p.player?.stop();
      const socket = p.socket;
      if (socket && socket.readyState === 1)
        socket.send(JSON.stringify({ type: "response.cancel" }));
      dispatch({ type: "speech" });
    } else if (now.phase === "listening") {
      dispatch({ type: "mute", muted: !now.muted });
    }
  }, []);

  // A microphone that outlives its screen is the worst bug a chat can have.
  useEffect(
    () => () => {
      call.current++;
      shut();
    },
    [shut],
  );

  return { supported: liveVoiceSupported(), state, start, end, press };
}
