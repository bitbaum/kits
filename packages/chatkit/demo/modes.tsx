import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Composer } from "../src/react/index.js";

const TWO = [
  { id: "translate", label: "Translate", hint: "Say what a text means" },
  { id: "talk", label: "Talk", hint: "Practise a conversation" },
];
const MANY = [
  ...TWO,
  { id: "explain", label: "Explain the grammar" },
  { id: "correct", label: "Correct my text" },
  { id: "word", label: "A word a day" },
];

/**
 * A composer that asks how it should answer (`modes`): heidi's «Translate»
 * and «Talk». The page `test/browser-modes.mjs` drives. No other demo page
 * has modes, which is how they stayed 32px high while every other control of
 * the box was checked to be a thumb's size.
 */
function Modes({ many = false }: { many?: boolean }) {
  const [mode, setMode] = useState("translate");
  return (
    <Composer
      onSend={() => {}}
      placeholder="Write or speak"
      modes={many ? MANY : TWO}
      mode={mode}
      onModeChange={setMode}
    />
  );
}

export function mountModesFixture() {
  for (const [id, many] of [
    ["modes-two", false],
    ["modes-many", true],
  ] as const) {
    const el = document.getElementById(id);
    if (el) createRoot(el).render(<Modes many={many} />);
  }
}
