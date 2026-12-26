import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ChatApp, ChatCorner } from "../src/react/index.js";

/** The page `test/browser-corner.mjs` drives. */
function Corner() {
  const [open, setOpen] = useState(false);
  return (
    <ChatCorner open={open} onOpenChange={setOpen} label="Ask the demo">
      <ChatApp
        fill="parent"
        railQuery="not all"
        transport={async ({ text }) => `You said: ${text}`}
      />
    </ChatCorner>
  );
}

export function mountCornerFixture() {
  const el = document.getElementById("corner-fixture");
  if (el) createRoot(el).render(<Corner />);
}
