/**
 * Every state a chat is in while there is no answer, or will be none: one
 * page, so a product's theme can be looked at against all of them at once
 * (`test/browser-states.mjs` does, at a phone's width, light and dark).
 *
 * A state missing here is a state some product words itself.
 */
import { createRoot } from "react-dom/client";
import {
  STILL_WORKING_AFTER_MS,
  turnFailureMessage,
  turnFailureRetries,
  type TurnFailureWire,
} from "../src/index.js";
import { ChatThread, type ChatMessageData, type LiveTurn } from "../src/react/index.js";

const asked: ChatMessageData = { id: "q", role: "user", content: "Was heisst «es Bitzeli»?" };
const now = Date.now();

const failed = (wire: TurnFailureWire): ChatMessageData => ({
  id: `f-${wire.kind}-${wire.retryAt ?? 0}`,
  role: "assistant",
  content: "",
  failed: true,
  failure: {
    message: turnFailureMessage(wire, {}, now),
    kind: wire.kind,
    ...(turnFailureRetries(wire) ? {} : { retry: false }),
  },
});

const STATES: { id: string; title: string; live?: LiveTurn; answer?: ChatMessageData }[] = [
  { id: "waiting", title: "Waiting, first seconds", live: {} },
  {
    id: "waiting-slow",
    title: "Waiting, after a while",
    live: { since: now - STILL_WORKING_AFTER_MS - 1 },
  },
  {
    id: "status",
    title: "The app says what it is doing",
    live: { status: "Reading the catalogue" },
  },
  {
    id: "steps",
    title: "Steps arriving",
    live: { steps: [{ label: "Looked up the word" }, { label: "Comparing with High German" }] },
  },
  {
    id: "streaming",
    title: "Words arriving",
    live: { text: "«Es Bitzeli» heisst «ein bisschen»" },
  },
  { id: "crowded", title: "Crowded, no time known", answer: failed({ kind: "crowded" }) },
  {
    id: "crowded-seconds",
    title: "Crowded, back in seconds",
    answer: failed({ kind: "crowded", retryAt: now + 40_000 }),
  },
  {
    id: "crowded-minutes",
    title: "Crowded, back in minutes",
    answer: failed({ kind: "crowded", retryAt: now + 12 * 60_000 }),
  },
  { id: "failed", title: "Failed", answer: failed({ kind: "failed" }) },
  { id: "gone", title: "The picked model is gone", answer: failed({ kind: "gone" }) },
];

function States() {
  return (
    <main className="states">
      {STATES.map((state) => (
        <section key={state.id} className="state" data-state={state.id}>
          <h2>{state.title}</h2>
          <ChatThread
            messages={state.answer ? [asked, state.answer] : [asked]}
            live={state.live ?? null}
            onRetry={() => {}}
          />
        </section>
      ))}
    </main>
  );
}

export function mountStatesFixture() {
  const root = document.getElementById("states-fixture");
  if (root) createRoot(root).render(<States />);
}
