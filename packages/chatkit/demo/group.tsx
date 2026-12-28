import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { localConversationStore } from "../src/index.js";
import { ChatApp, type ChatTransport } from "../src/react/index.js";

const VOICES = [
  { id: "ada", name: "Ada" },
  { id: "ben", name: "Ben" },
  { id: "cy", name: "Cy" },
];
const store = localConversationStore({ key: "ck-demo-group" });
const ROOM = "ck-demo-group-room";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Seen = { text: string; retry: boolean; answered: string[]; history: number };
const seen: Seen[] = [];
(window as unknown as { __groupTurns: Seen[] }).__groupTurns = seen;

/**
 * A group of three: every message is answered by each voice in turn, as its
 * own message. "ben fails" makes the second voice fail last (Retry then asks
 * only the ones who have not answered); "nobody" ends the turn with no answer;
 * "plain" answers the old way, with one returned string.
 */
const transport: ChatTransport = async ({
  text,
  update,
  answer,
  retry,
  answered,
  history,
  signal,
}) => {
  seen.push({
    text,
    retry,
    answered: answered.map((m) => m.speaker?.name ?? "?"),
    history: history.length,
  });
  if (text.includes("plain")) return `One voice: ${text}`;
  if (text.includes("nobody")) return;
  // Stopped after the only voice asked had answered: a retry finds nothing to add.
  if (text.includes("only ada") && retry) return;
  const has = new Set(answered.map((m) => m.speaker?.id));
  const order = text.includes("only ada")
    ? [VOICES[0]]
    : text.includes("ben fails") && !retry
      ? [VOICES[0], VOICES[1]]
      : VOICES;
  for (const voice of order.filter((v) => !has.has(v.id))) {
    update({ speaker: voice, status: `${voice.name} is writing` });
    await wait(60);
    update({ speaker: voice, text: `${voice.name} half` });
    await wait(60);
    if (voice.id === "ben" && text.includes("ben fails") && !retry) {
      answer({
        content: "",
        failed: true,
        failure: { message: "Ben could not answer." },
        speaker: voice,
      });
      continue;
    }
    answer({ content: `${voice.name} says: ${text}`, speaker: voice });
  }
  // The round hangs after its last voice, as a dropped connection would leave it.
  if (text.includes("only ada")) {
    await new Promise<void>((_, reject) =>
      signal.addEventListener("abort", () => reject(new DOMException("stopped", "AbortError"))),
    );
  }
};

/** The page `test/browser-group.mjs` drives. */
function Group() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const kept = localStorage.getItem(ROOM);
    if (kept) return setId(kept);
    void store.create({ title: "Three voices" }).then((row) => {
      localStorage.setItem(ROOM, row.id);
      setId(row.id);
    });
  }, []);
  if (!id) return null;
  return (
    <div style={{ height: "100dvh" }}>
      <ChatApp
        single
        fill="parent"
        name="Three voices"
        store={store}
        conversationId={id}
        rememberKey={null}
        transport={transport}
        thread={{ showSpeakers: true }}
      />
    </div>
  );
}

export function mountGroupFixture() {
  const el = document.getElementById("group-fixture");
  if (el) createRoot(el).render(<Group />);
}
