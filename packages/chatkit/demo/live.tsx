// The fixture behind demo/live.html and test/browser-live.mjs: a live call
// opened from ChatApp's own Talk button, the way a product mounts it. The
// microphone and the loudspeaker are real (the browser's fake device in the
// test); the provider is whatever answers the ticket's WebSocket, which the
// test plays itself. The page's URL steers the ticket:
//   ?ticket=none   the product has no call to give, and says why
//   ?ticket=fail   asking for a ticket fails with no words
//   ?idle=<ms>     the call ends after this long with nobody speaking
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
  liveVoiceSession,
  type ConversationStore,
  type LiveVoiceLine,
  type LiveVoiceTicket,
  type StoredMessage,
} from "../src/index.js";
import { ChatApp, LiveVoiceUnavailable } from "../src/react/index.js";
import { memoryConversationStore } from "../src/stores.js";

declare global {
  interface Window {
    __live: { lines: LiveVoiceLine[]; asked: number; stored: StoredMessage[] };
  }
}

// The store, with what it is asked to keep written down for the test.
const memory = memoryConversationStore();
const store: ConversationStore = {
  ...memory,
  append: async (id, message) => {
    window.__live.stored.push(message);
    await memory.append(id, message);
  },
};
export const LIVE_DEMO_URL = "wss://provider.test/v1/realtime?model=demo-voice";

function Fixture() {
  const q = new URLSearchParams(location.search);
  window.__live ??= { lines: [], asked: 0, stored: [] };
  const connect = async (): Promise<LiveVoiceTicket> => {
    window.__live.asked++;
    if (q.get("ticket") === "none") {
      throw new LiveVoiceUnavailable("Add your own key to talk live.");
    }
    if (q.get("ticket") === "fail") throw new Error("500");
    return {
      provider: "xai",
      url: LIVE_DEMO_URL,
      protocols: ["xai-client-secret.demo-token"],
      session: liveVoiceSession("xai", { instructions: "You are Ada." }),
    };
  };
  return (
    <div style={{ height: "100dvh", display: "flex" }}>
      <ChatApp
        name="Ada"
        store={store}
        rememberKey={null}
        transport={async ({ text }) => `Typed: ${text}`}
        talk={{
          live: {
            connect,
            onLine: (line) => window.__live.lines.push(line),
            idleMs: q.get("idle") ? Number(q.get("idle")) : undefined,
            note: "On your own key, about 8 cents a minute.",
          },
        }}
      />
    </div>
  );
}

export function mountLiveFixture() {
  const el = document.getElementById("live-fixture");
  if (!el) return;
  createRoot(el).render(
    <StrictMode>
      <Fixture />
    </StrictMode>,
  );
}
