"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { ScreenContextSnapshot, ScreenSuggestionItem } from "../agent-ui.js";
import { ModelEscalationBar, ScreenSuggestionCard } from "./AgentPrimitives.js";

type ScreenContextStore = {
  snapshot: ScreenContextSnapshot | null;
  setSnapshot: (next: ScreenContextSnapshot | null) => void;
};

const ScreenCtx = createContext<ScreenContextStore>({
  snapshot: null,
  setSnapshot: () => {},
});

/** Wrap an app once so any screen can publish its live state to ChatDock. */
export function ScreenContextProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<ScreenContextSnapshot | null>(null);
  return <ScreenCtx.Provider value={{ snapshot, setSnapshot }}>{children}</ScreenCtx.Provider>;
}

/** Read the currently active screen snapshot inside ChatDock or a composer. */
export function useScreenContext(): ScreenContextSnapshot | null {
  return useContext(ScreenCtx).snapshot;
}

/** Publish the current screen's route, title, entity, and summary to ChatDock. */
export function useReportScreenContext(snapshot: ScreenContextSnapshot | null): void {
  const { setSnapshot } = useContext(ScreenCtx);
  const route = snapshot?.route;
  const title = snapshot?.title;
  const entity = snapshot?.entity;
  const summary = snapshot?.summary;
  useEffect(() => {
    if (!route) {
      setSnapshot(null);
      return;
    }
    setSnapshot({ route, title, entity, summary });
    return () => setSnapshot(null);
  }, [route, title, entity, summary, setSnapshot]);
}

export interface ChatDockTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestions?: readonly ScreenSuggestionItem[];
  modelLabel?: string;
  tier?: "small" | "standard" | "frontier";
}

export interface ChatDockReply {
  content: string;
  suggestions?: readonly ScreenSuggestionItem[];
  modelLabel?: string;
  tier?: "small" | "standard" | "frontier";
}

export interface ChatDockProps {
  /** Assistant display name (e.g. "Loki", "Tlonix", "OrangeCat"). */
  name?: string;
  /** Initial suggested questions shown when the dock is empty. */
  starters?: readonly string[];
  /** Send handler receiving text, history, and live ScreenContextSnapshot. */
  onSend: (input: {
    text: string;
    history: readonly ChatDockTurn[];
    screen: ScreenContextSnapshot | null;
    escalate?: boolean;
  }) => Promise<ChatDockReply>;
  /** Navigate when the user clicks a suggested screen card. */
  onNavigate?: (item: ScreenSuggestionItem) => void;
  /** Promote this conversation into the app's full-screen chat workspace. */
  onExpandWorkspace?: (turns: readonly ChatDockTurn[]) => void;
  /** Optional explicit screen snapshot override (defaults to ScreenContextProvider). */
  screen?: ScreenContextSnapshot | null;
  /** Keyboard toggle (default: Cmd/Ctrl + .). */
  hotkey?: boolean;
}

/**
 * Omnipresent contextual assistant dock available on every screen of every
 * Bitbaum product. Opens via Cmd/Ctrl+. or the calm corner trigger, reads
 * live screen context, proactively suggests the right screen, and supports
 * 1-click weak-to-frontier model escalation.
 */
export function ChatDock({
  name = "Assistant",
  starters = [],
  onSend,
  onNavigate,
  onExpandWorkspace,
  screen: explicitScreen,
  hotkey = true,
}: ChatDockProps) {
  const ctxScreen = useScreenContext();
  const screen = explicitScreen ?? ctxScreen;
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<ChatDockTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!hotkey) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ".") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hotkey, open]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  const sendMessage = useCallback(
    async (text: string, escalate = false) => {
      const clean = text.trim();
      if (!clean || busy) return;
      setBusy(true);
      setError(null);
      const nextHistory: ChatDockTurn[] = escalate
        ? turns
        : [...turns, { id: `u-${Date.now()}`, role: "user", content: clean }];
      if (!escalate) {
        setTurns(nextHistory);
        setDraft("");
      }
      try {
        const reply = await onSend({
          text: clean,
          history: nextHistory,
          screen,
          escalate,
        });
        setTurns((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: reply.content,
            suggestions: reply.suggestions,
            modelLabel: reply.modelLabel,
            tier: reply.tier,
          },
        ]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not reach assistant.");
      } finally {
        setBusy(false);
      }
    },
    [busy, onSend, screen, turns],
  );

  const lastUserMessage = [...turns].reverse().find((t) => t.role === "user")?.content ?? "";

  if (!open) {
    return (
      <button
        type="button"
        className="ck-dock-trigger"
        onClick={() => setOpen(true)}
        aria-label={`Ask ${name} (Ctrl+.)`}
        title={`Ask ${name} (Ctrl+.)`}
      >
        <span className="ck-dock-trigger-dot" aria-hidden="true" />
        <span>Ask {name}</span>
        <kbd className="ck-dock-kbd">Ctrl+.</kbd>
      </button>
    );
  }

  return (
    <aside className="ck-dock" role="dialog" aria-label={`${name} assistant`}>
      <header className="ck-dock-header">
        <div className="ck-dock-title-group">
          <span className="ck-dock-title">{name}</span>
          {screen && (
            <span className="ck-dock-screen-chip" title={screen.route}>
              @{screen.title || screen.route}
            </span>
          )}
        </div>
        <div className="ck-dock-header-actions">
          {onExpandWorkspace && (
            <button
              type="button"
              className="ck-dock-icon-btn"
              onClick={() => onExpandWorkspace(turns)}
              title="Open in full workspace"
            >
              ↗
            </button>
          )}
          <button
            type="button"
            className="ck-dock-icon-btn"
            onClick={() => setOpen(false)}
            aria-label="Close assistant"
          >
            ×
          </button>
        </div>
      </header>

      <div className="ck-dock-body">
        {turns.length === 0 ? (
          <div className="ck-dock-empty">
            <p className="ck-dock-empty-lead">
              Ask anything about {screen?.title ? `"${screen.title}"` : "this app"} — or where to go
              next.
            </p>
            {starters.length > 0 && (
              <div className="ck-dock-starters">
                {starters.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="ck-dock-starter"
                    onClick={() => void sendMessage(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="ck-dock-turns">
            {turns.map((turn) => (
              <div key={turn.id} className="ck-dock-turn" data-role={turn.role}>
                <div className="ck-dock-bubble">{turn.content}</div>
                {turn.suggestions && turn.suggestions.length > 0 && (
                  <ScreenSuggestionCard suggestions={turn.suggestions} onNavigate={onNavigate} />
                )}
                {turn.role === "assistant" && turn.modelLabel && turn.tier && (
                  <ModelEscalationBar
                    modelLabel={turn.modelLabel}
                    tier={turn.tier}
                    escalating={busy}
                    onEscalate={
                      lastUserMessage ? () => void sendMessage(lastUserMessage, true) : undefined
                    }
                  />
                )}
              </div>
            ))}
            {busy && <div className="ck-dock-thinking">Thinking…</div>}
          </div>
        )}
        {error && (
          <p className="ck-dock-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <form
        className="ck-dock-composer"
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(draft);
        }}
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void sendMessage(draft);
            }
          }}
          placeholder={`Ask ${name}…`}
          aria-label={`Message ${name}`}
          className="ck-dock-input"
        />
        <button type="submit" className="ck-dock-send" disabled={busy || !draft.trim()}>
          Send
        </button>
      </form>
    </aside>
  );
}
