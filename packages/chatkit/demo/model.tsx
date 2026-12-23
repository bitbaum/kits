// ModelPicker as a product's own page would place it, with a check that
// answers like a vendor: "good-…" keys work, the rest are refused.
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { ModelPicker, type ModelChoice } from "../src/react/index.js";

const vendors = [
  { id: "router", label: "OpenRouter", keyUrl: "https://example.org/keys", keyHint: "sk-or-…" },
  { id: "openai", label: "OpenAI", keyUrl: "https://example.org/openai" },
  { id: "anthropic", label: "Anthropic", keyUrl: "https://example.org/anthropic" },
  { id: "groq", label: "Groq", keyUrl: "https://example.org/groq" },
  { id: "mistral", label: "Mistral" },
  { id: "together", label: "Together AI" },
];
const models = ["lab/strong-1", ...Array.from({ length: 40 }, (_, i) => `lab/model-${i + 1}`)];

function Fixture() {
  const [current, setCurrent] = useState<ModelChoice | null>(null);
  const [asked, setAsked] = useState<string[]>([]);
  const [saves, setSaves] = useState<ModelChoice[]>([]);
  return (
    <main style={{ maxWidth: "40rem", margin: "0 auto", padding: "1rem" }}>
      <ModelPicker
        vendors={vendors}
        current={current}
        keyKept
        check={async (vendor, key) => {
          setAsked((a) => [...a, `${vendor}:${key}`]);
          if (key && !key.startsWith("good-")) return { ok: false, message: "invalid key" };
          return { ok: true, models, suggested: models[0] };
        }}
        onSave={(own) => {
          setSaves((s) => [...s, own]);
          setCurrent({ ...own, key: "" });
        }}
        onClear={() => setCurrent(null)}
        describe={(_, id) =>
          id === "lab/strong-1"
            ? { name: "Strong 1", note: "Thinks hardest.", facts: ["$2 in", "1M context"] }
            : undefined
        }
      />
      <output id="asked">{JSON.stringify(asked)}</output>
      <output id="saves">{JSON.stringify(saves)}</output>
    </main>
  );
}

export function mountModelFixture() {
  const root = document.getElementById("model-fixture");
  if (root) createRoot(root).render(<Fixture />);
}
