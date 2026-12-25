"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { newId } from "../conversations.js";
import {
  AGENT_PATIENCE_MS,
  reviveConversation,
  reactionOf,
  reviveMessage,
  toDate,
  tombstoneOf,
  withReaction,
  type MessengerAgent,
  type MessengerAttachment,
  type MessengerCard,
  type MessengerConversation,
  type MessengerEvent,
  type MessengerMessage,
  type MessengerQuote,
  type MessengerReaction,
  type MessengerTransport,
  failureText,
} from "../messenger.js";
import {
  initialMessengerState,
  messengerReducer,
  newestFromOthers,
  readMarkToSend,
  type MessengerState,
  type MessengerThreadState,
} from "../messenger-state.js";

export type MessengerInitial = {
  conversations: readonly MessengerConversation[];
  /** The newest page of the conversation given as `conversationId`. */
  thread?: { messages: readonly MessengerMessage[]; before: string | null };
};

export type UseMessengerOptions = {
  /** The id the viewer's own messages carry (`authorId`). */
  viewerId: string;
  transport: MessengerTransport;
  agents?: readonly MessengerAgent[];
  /**
   * The open conversation, when the app keeps it (in the URL, so a link and
   * the back button work). Leave it out and the Messenger keeps it itself.
   */
  conversationId?: string | null;
  onConversationChange?: (id: string | null) => void;
  /**
   * What the page already loaded on the server: shown at the first paint, with
   * no spinner in between. The transport is still asked once the browser has
   * taken over. Read once, when the Messenger starts.
   */
  initial?: MessengerInitial;
  /** How long an agent may take before the thread says it has not answered. */
  agentPatienceMs?: number;
};

export type MessengerController = {
  state: MessengerState;
  /** The open conversation, once the list (or a direct fetch) knows it. */
  open: MessengerConversation | null;
  thread: MessengerThreadState | null;
  select: (id: string | null) => void;
  reload: () => void;
  reloadThread: () => void;
  loadOlder: () => void;
  /** Send to the open conversation. Resolves once it is on its way: a message
   *  that then fails stays in the thread, marked, with its own Try again. */
  send: (
    body: string,
    attachments: readonly MessengerAttachment[],
    extra?: { replyTo?: MessengerQuote; card?: MessengerCard },
  ) => Promise<boolean>;
  /** Put the viewer's emoji on a message; the one they already have takes it
   *  off. Shown at once, taken back if the server refuses. */
  react: (message: MessengerMessage, emoji: string) => Promise<boolean>;
  retry: (message: MessengerMessage) => void;
  discard: (message: MessengerMessage) => void;
  edit: (message: MessengerMessage, body: string) => Promise<boolean>;
  /** Delete for everyone (the viewer's own message): a tombstone stays. */
  remove: (message: MessengerMessage) => Promise<boolean>;
  /** Delete for me: gone from the viewer's view only. */
  hide: (message: MessengerMessage) => Promise<boolean>;
  /** The viewer typed something (throttled here). */
  typed: () => void;
  /** The viewer is looking at the newest message: move their read mark. */
  seen: () => void;
  /** Whether the thread is at its end, so an arriving message is seen at once. */
  setFollowing: (following: boolean) => void;
  start: (personIds: readonly string[]) => Promise<boolean>;
  leave: (conversationId: string) => Promise<boolean>;
  setPinned: (conversationId: string, pinned: boolean) => Promise<boolean>;
  setMuted: (conversationId: string, muted: boolean) => Promise<boolean>;
  forward: (message: MessengerMessage, conversationIds: readonly string[]) => Promise<boolean>;
  dismissAgent: (agentId: string) => void;
};

/** How long "is typing" stays without being renewed. */
const TYPING_TTL_MS = 6_000;
/** The viewer's own typing is announced at most this often. */
const TYPING_EVERY_MS = 2_500;
/** A burst of read marks becomes one request. */
const READ_DEBOUNCE_MS = 400;
/** Coming back to the tab reloads at most this often. */
const REFRESH_EVERY_MS = 15_000;

function visible(): boolean {
  return typeof document === "undefined" || document.visibilityState === "visible";
}

/**
 * The Messenger's behaviour, without its markup: what is loaded when, what an
 * arriving message does, when the read mark moves, how a failed send is kept.
 * `Messenger` is this plus the screen; an app with its own screen uses this
 * and the pieces (`ConversationList`, `MessageThread`).
 */
export function useMessenger(options: UseMessengerOptions): MessengerController {
  const { viewerId, transport, conversationId, onConversationChange } = options;
  // Open from the first paint when the app says which: opened by an effect
  // alone, the server's page read "Choose a conversation" over a link to one.
  const [state, dispatch] = useReducer(messengerReducer, viewerId, (id) => {
    const { initial } = options;
    let start = initialMessengerState(id);
    if (initial) {
      const conversations = initial.conversations.map(reviveConversation);
      start = messengerReducer(start, { type: "list-loaded", conversations });
    }
    if (!conversationId) return start;
    start = messengerReducer(start, { type: "open", id: conversationId });
    if (!initial?.thread) return start;
    return messengerReducer(start, {
      type: "thread-loaded",
      id: conversationId,
      messages: initial.thread.messages.map(reviveMessage),
      before: initial.thread.before,
    });
  });

  // The latest of everything an async path may need, so nothing below closes
  // over a render that has since been replaced.
  const live = useRef({ state, transport, options });
  useEffect(() => {
    live.current = { state, transport, options };
  });
  const agents = options.agents;
  const agentList = useCallback(() => live.current.options.agents ?? [], []);
  const following = useRef(true);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // ── delivery ──
  // The viewer's device has the conversation up to `at`: the sender's second
  // tick. Once per newer message per conversation, never backwards.
  const deliveredUpTo = useRef(new Map<string, number>());
  const delivered = useCallback((conversationId: string, at: Date) => {
    const t = live.current.transport;
    if (!t.markDelivered) return;
    const when = at.getTime();
    if ((deliveredUpTo.current.get(conversationId) ?? 0) >= when) return;
    deliveredUpTo.current.set(conversationId, when);
    t.markDelivered(conversationId, at).catch(() => {
      // Try again with the next message; a missed tick is not worth a retry loop.
      if (deliveredUpTo.current.get(conversationId) === when) {
        deliveredUpTo.current.delete(conversationId);
      }
    });
  }, []);

  // ── loading ──
  const listRequest = useRef<AbortController | null>(null);
  const reload = useCallback(() => {
    listRequest.current?.abort();
    const request = new AbortController();
    listRequest.current = request;
    dispatch({ type: "list-loading" });
    live.current.transport
      .conversations({ signal: request.signal })
      .then((list) => {
        if (request.signal.aborted) return;
        const conversations = list.map(reviveConversation);
        dispatch({ type: "list-loaded", conversations });
        const me = live.current.state.viewerId;
        for (const c of conversations) {
          if (c.last && c.last.authorId !== me) delivered(c.id, c.last.createdAt);
        }
      })
      .catch(() => {
        if (!request.signal.aborted) dispatch({ type: "list-failed" });
      });
  }, [delivered]);

  const loadThread = useCallback(
    (id: string) => {
      // A thread already on screen is refreshed behind what is shown; only a
      // thread with nothing to show says it is loading.
      if (live.current.state.threads[id]?.status !== "ready") {
        dispatch({ type: "thread-loading", id });
      }
      live.current.transport
        .messages(id, {})
        .then((page) => {
          if (!mounted.current) return;
          const messages = page.messages.map(reviveMessage);
          dispatch({ type: "thread-loaded", id, messages, before: page.before });
          const me = live.current.state.viewerId;
          const newest = [...messages].reverse().find((m) => m.authorId !== me);
          if (newest) delivered(id, newest.createdAt);
        })
        .catch(() => {
          if (mounted.current) dispatch({ type: "thread-failed", id });
        });
    },
    [delivered],
  );

  const reloadThread = useCallback(() => {
    const id = live.current.state.openId;
    if (id) loadThread(id);
  }, [loadThread]);

  const loadOlder = useCallback(() => {
    const { state: now, transport: t } = live.current;
    const id = now.openId;
    const thread = id ? now.threads[id] : undefined;
    if (!id || !thread || thread.loadingOlder || thread.before === null) return;
    dispatch({ type: "older-loading", id });
    t.messages(id, { before: thread.before })
      .then((page) => {
        if (!mounted.current) return;
        dispatch({
          type: "older-loaded",
          id,
          messages: page.messages.map(reviveMessage),
          before: page.before,
        });
      })
      .catch(() => {
        if (mounted.current) dispatch({ type: "older-failed", id });
      });
  }, []);

  useEffect(() => {
    reload();
    return () => listRequest.current?.abort();
  }, [reload]);

  // ── which conversation is open ──
  const controlled = conversationId !== undefined;
  useEffect(() => {
    if (controlled) dispatch({ type: "open", id: conversationId ?? null });
  }, [controlled, conversationId]);

  const select = useCallback((id: string | null) => {
    const { options: o } = live.current;
    if (o.conversationId === undefined) dispatch({ type: "open", id });
    o.onConversationChange?.(id);
  }, []);
  void onConversationChange;

  const openId = state.openId;
  const openThread = openId ? state.threads[openId] : undefined;
  const openKnown = openId ? state.conversations.some((c) => c.id === openId) : false;

  // Opening a conversation loads its newest page — also one opened before:
  // what arrived while it was closed is not in what was kept.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!openId) {
      opened.current = null;
      return;
    }
    if (opened.current === openId) return;
    opened.current = openId;
    loadThread(openId);
  }, [openId, loadThread]);

  // A link to a conversation the list does not hold: fetch that one.
  const listReady = state.status === "ready";
  useEffect(() => {
    if (!openId || openKnown || !listReady) return;
    const fetchOne = live.current.transport.conversation;
    if (!fetchOne) return;
    const request = new AbortController();
    fetchOne(openId, { signal: request.signal })
      .then((c) => {
        if (!request.signal.aborted) {
          dispatch({ type: "conversation", conversation: reviveConversation(c) });
        }
      })
      .catch(() => undefined);
    return () => request.abort();
  }, [openId, openKnown, listReady]);

  // ── the read mark ──
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seen = useCallback(() => {
    // Deferred by a tick: the thread calls this from its own effect, which
    // runs before this hook has taken in the render that drew the messages.
    // Read then, the state is one render old — the conversation's badge was
    // cleared on screen and the server was never told (found by
    // test/browser-messenger.mjs).
    setTimeout(() => {
      if (!mounted.current || !visible()) return;
      const { state: now, transport: t } = live.current;
      const id = now.openId;
      const thread = id ? now.threads[id] : undefined;
      if (!id || !thread) return;
      const conversation = now.conversations.find((c) => c.id === id);
      const newest = newestFromOthers(thread.messages, now.viewerId);
      // Nothing of anybody else's is shown yet: nothing has been read.
      if (!newest) return;
      const moved = readMarkToSend(conversation, thread.messages, now.viewerId);
      // The mark is already there, and no badge says otherwise.
      if (!moved && !conversation?.unread) return;
      const at = moved ?? newest.createdAt;
      dispatch({ type: "read", conversationId: id, actorId: now.viewerId, at });
      if (!t.markRead) return;
      if (readTimer.current) clearTimeout(readTimer.current);
      readTimer.current = setTimeout(() => {
        // A mark that fails to save is sent again with the next message read.
        t.markRead?.(id, at).catch(() => undefined);
      }, READ_DEBOUNCE_MS);
    }, 0);
  }, []);

  const setFollowing = useCallback((next: boolean) => {
    following.current = next;
  }, []);

  // ── what happens elsewhere ──
  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const refreshAt = useRef(0);

  const onEvent = useCallback(
    (event: MessengerEvent) => {
      if (!mounted.current) return;
      const now = live.current.state;
      switch (event.type) {
        case "message": {
          const message = reviveMessage(event.message);
          const isOpen = now.openId === message.threadId;
          const isSeen = isOpen && visible() && following.current;
          dispatch({ type: "message", message, seen: isSeen, agents: agentList() });
          // A conversation the list has never heard of: somebody started it.
          if (!now.conversations.some((c) => c.id === message.threadId)) reload();
          if (message.authorId !== now.viewerId && !message.deletedAt) {
            delivered(message.threadId, message.createdAt);
          }
          if (isSeen && message.authorId !== now.viewerId) {
            // `seen` reads the state a tick later, when it holds the message.
            seen();
          }
          break;
        }
        case "message-removed":
        case "reactions":
          dispatch(event);
          break;
        case "read":
        case "delivered":
          dispatch({ ...event, at: toDate(event.at) });
          break;
        case "typing": {
          const key = `${event.conversationId}:${event.actorId}`;
          const timers = typingTimers.current;
          const running = timers.get(key);
          if (running) clearTimeout(running);
          timers.delete(key);
          dispatch(event);
          if (event.typing) {
            // Nobody types forever: a "stopped" that never arrives must not
            // leave the dots running.
            timers.set(
              key,
              setTimeout(() => {
                timers.delete(key);
                if (mounted.current) dispatch({ ...event, typing: false });
              }, TYPING_TTL_MS),
            );
          }
          break;
        }
        case "presence":
          dispatch(event);
          break;
        case "conversation":
          dispatch({ type: "conversation", conversation: reviveConversation(event.conversation) });
          break;
        case "conversation-removed":
          dispatch(event);
          if (now.openId === event.conversationId)
            live.current.options.onConversationChange?.(null);
          break;
        case "refresh":
          reload();
          reloadThread();
          break;
        case "connection":
          dispatch(event);
          if (event.state === "online" && now.connection !== "online") {
            // Whatever was missed while away.
            reload();
            reloadThread();
          }
          break;
      }
    },
    [agentList, reload, reloadThread, seen],
  );

  const subscribe = transport.subscribe;
  useEffect(() => {
    if (!subscribe) return;
    return subscribe({ conversationId: openId }, onEvent);
  }, [subscribe, openId, onEvent]);

  // Coming back to the tab: what arrived while it was hidden is loaded, and
  // what is on screen counts as read.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const back = () => {
      if (!visible()) return;
      const at = Date.now();
      if (at - refreshAt.current > REFRESH_EVERY_MS) {
        refreshAt.current = at;
        reload();
        reloadThread();
      }
      if (following.current) seen();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
    };
  }, [reload, reloadThread, seen]);

  // ── agents that were asked ──
  const patience = options.agentPatienceMs ?? AGENT_PATIENCE_MS;
  const agentTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = agentTimers.current;
    const waiting = new Set<string>();
    for (const [conversation, list] of Object.entries(state.awaited)) {
      for (const entry of list) {
        if (entry.state !== "thinking") continue;
        const key = `${conversation}:${entry.agentId}`;
        waiting.add(key);
        if (timers.has(key)) continue;
        timers.set(
          key,
          setTimeout(() => {
            timers.delete(key);
            if (mounted.current) {
              dispatch({
                type: "agent-quiet",
                conversationId: conversation,
                agentId: entry.agentId,
              });
            }
          }, patience),
        );
      }
    }
    for (const [key, timer] of timers) {
      if (waiting.has(key)) continue;
      clearTimeout(timer);
      timers.delete(key);
    }
  }, [state.awaited, patience]);

  useEffect(() => {
    const typing = typingTimers.current;
    const awaiting = agentTimers.current;
    return () => {
      for (const timer of typing.values()) clearTimeout(timer);
      for (const timer of awaiting.values()) clearTimeout(timer);
      if (readTimer.current) clearTimeout(readTimer.current);
      typing.clear();
      awaiting.clear();
    };
  }, []);

  // ── writing ──
  const deliver = useCallback(
    (message: MessengerMessage) => {
      const { transport: t } = live.current;
      const clientId = message.clientId ?? message.id;
      dispatch({
        type: "message",
        message: { ...message, clientId, delivery: "sending", failure: undefined },
        seen: true,
        agents: agentList(),
      });
      t.send(message.threadId, {
        clientId,
        body: message.body,
        attachments: message.attachments ?? [],
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        ...(message.card ? { card: message.card } : {}),
      })
        .then((stored) => {
          if (!mounted.current) return;
          dispatch({
            type: "message",
            // The stored row must carry the client id, or it would be drawn
            // beside the bubble it confirms.
            message: { ...reviveMessage(stored), clientId: stored.clientId ?? clientId },
            seen: true,
            agents: agentList(),
          });
        })
        .catch((error: unknown) => {
          if (mounted.current) {
            dispatch({
              type: "send-failed",
              conversationId: message.threadId,
              clientId,
              failure: failureText(error, "") || undefined,
            });
          }
        });
    },
    [agentList],
  );

  const lastTyped = useRef(0);
  const send = useCallback(
    async (
      body: string,
      attachments: readonly MessengerAttachment[],
      extra?: { replyTo?: MessengerQuote; card?: MessengerCard },
    ) => {
      const { state: now, transport: t } = live.current;
      const id = now.openId;
      if (!id) return false;
      const clientId = newId("m");
      lastTyped.current = 0;
      t.typing?.(id, false);
      deliver({
        id: clientId,
        clientId,
        threadId: id,
        authorId: now.viewerId,
        body,
        createdAt: new Date(),
        ...(attachments.length > 0 ? { attachments } : {}),
        ...(extra?.replyTo ? { replyTo: extra.replyTo } : {}),
        ...(extra?.card ? { card: extra.card } : {}),
      });
      return true;
    },
    [deliver],
  );

  const react = useCallback(async (message: MessengerMessage, emoji: string) => {
    const { state: now, transport: t } = live.current;
    if (!t.react) return false;
    const before = message.reactions ?? [];
    const next = reactionOf(before, now.viewerId) === emoji ? null : emoji;
    const change = (reactions: readonly MessengerReaction[]) =>
      dispatch({
        type: "reactions",
        conversationId: message.threadId,
        messageId: message.id,
        reactions,
      });
    change(withReaction(before, now.viewerId, next));
    try {
      await t.react(message, next);
      return true;
    } catch {
      if (mounted.current) change(before);
      return false;
    }
  }, []);

  const retry = useCallback(
    (message: MessengerMessage) => deliver({ ...message, createdAt: new Date() }),
    [deliver],
  );

  const discard = useCallback((message: MessengerMessage) => {
    dispatch({ type: "message-removed", conversationId: message.threadId, messageId: message.id });
  }, []);

  const edit = useCallback(
    async (message: MessengerMessage, body: string) => {
      const { transport: t } = live.current;
      if (!t.edit) return false;
      const settings = { seen: true, agents: agentList() };
      dispatch({
        type: "message",
        message: { ...message, body, editedAt: new Date() },
        ...settings,
      });
      try {
        const stored = await t.edit(message, body);
        dispatch({ type: "message", message: reviveMessage(stored), ...settings });
        return true;
      } catch {
        dispatch({ type: "message", message, ...settings });
        return false;
      }
    },
    [agentList],
  );

  /** Delete the viewer's own message for everyone: its place stays, saying so. */
  const remove = useCallback(
    async (message: MessengerMessage) => {
      const { transport: t } = live.current;
      if (!t.remove) return false;
      dispatch({ type: "message", message: tombstoneOf(message), seen: true, agents: agentList() });
      try {
        await t.remove(message);
        return true;
      } catch {
        dispatch({ type: "message", message, seen: true, agents: agentList() });
        return false;
      }
    },
    [agentList],
  );

  /** Take a message off the viewer's own view; everyone else keeps it. */
  const hide = useCallback(
    async (message: MessengerMessage) => {
      const { transport: t } = live.current;
      if (!t.hide) return false;
      dispatch({
        type: "message-removed",
        conversationId: message.threadId,
        messageId: message.id,
      });
      try {
        await t.hide(message);
        return true;
      } catch {
        dispatch({ type: "message", message, seen: true, agents: agentList() });
        return false;
      }
    },
    [agentList],
  );

  const typed = useCallback(() => {
    const { state: now, transport: t } = live.current;
    if (!now.openId || !t.typing) return;
    const at = Date.now();
    if (at - lastTyped.current < TYPING_EVERY_MS) return;
    lastTyped.current = at;
    t.typing(now.openId, true);
  }, []);

  const start = useCallback(
    async (personIds: readonly string[]) => {
      const { transport: t } = live.current;
      if (!t.open) return false;
      try {
        const conversation = reviveConversation(await t.open(personIds));
        dispatch({ type: "conversation", conversation });
        select(conversation.id);
        return true;
      } catch {
        return false;
      }
    },
    [select],
  );

  const leave = useCallback(async (id: string) => {
    const { transport: t, state: now, options: o } = live.current;
    if (!t.leave) return false;
    try {
      await t.leave([id]);
      const wasOpen = now.openId === id;
      dispatch({ type: "conversation-removed", conversationId: id });
      if (wasOpen) o.onConversationChange?.(null);
      return true;
    } catch {
      return false;
    }
  }, []);

  /** Pin or mute a conversation: shown at once, put back if the server refuses. */
  const setFlag = useCallback(async (id: string, flag: "pinned" | "muted", on: boolean) => {
    const { transport: t, state: now } = live.current;
    const call = flag === "pinned" ? t.pin : t.mute;
    const before = now.conversations.find((c) => c.id === id);
    if (!call || !before) return false;
    dispatch({ type: "conversation", conversation: { ...before, [flag]: on } });
    try {
      await call.call(t, id, on);
      return true;
    } catch {
      dispatch({ type: "conversation", conversation: before });
      return false;
    }
  }, []);
  const setPinned = useCallback((id: string, on: boolean) => setFlag(id, "pinned", on), [setFlag]);
  const setMuted = useCallback((id: string, on: boolean) => setFlag(id, "muted", on), [setFlag]);

  /** Send a copy of a message to these conversations; the list reloads to show them. */
  const forward = useCallback(
    async (message: MessengerMessage, conversationIds: readonly string[]) => {
      const { transport: t } = live.current;
      if (!t.forward || conversationIds.length === 0) return false;
      try {
        await t.forward(message, conversationIds);
        reload();
        return true;
      } catch {
        return false;
      }
    },
    [reload],
  );

  const dismissAgent = useCallback((agentId: string) => {
    const id = live.current.state.openId;
    if (id) dispatch({ type: "agent-dismissed", conversationId: id, agentId });
  }, []);

  const open = useMemo(
    () => (openId ? (state.conversations.find((c) => c.id === openId) ?? null) : null),
    [openId, state.conversations],
  );
  void agents;

  return {
    state,
    open,
    thread: openThread ?? null,
    select,
    reload,
    reloadThread,
    loadOlder,
    send,
    react,
    retry,
    discard,
    edit,
    remove,
    hide,
    typed,
    seen,
    setFollowing,
    start,
    leave,
    setPinned,
    setMuted,
    forward,
    dismissAgent,
  };
}
