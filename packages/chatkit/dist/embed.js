/**
 * @bitbaum/chatkit/embed — Zero-dependency drop-in Web Component (`<bitbaum-chat>`).
 *
 * Gives plain HTML / static / lightweight sites (like Tlonix) the exact same
 * omnipresent contextual chat dock, screen-suggestion cards, Ctrl+. hotkey,
 * and weak-to-frontier escalation UX as the full Next.js fleet — in two lines
 * of HTML, with zero React build step required.
 *
 * Usage:
 *   <script type="module" src="/chatkit-embed.js"></script>
 *   <bitbaum-chat
 *     name="Tlonix"
 *     endpoint="/api/chat"
 *     screens-url="/screens.json"
 *     starters="How do I install Tlonix?|What hardware works best?|Explain this page"
 *   ></bitbaum-chat>
 */
const EMBED_CSS = `
:host { all: initial; font-family: Inter, system-ui, -apple-system, sans-serif; color-scheme: dark; }
.trigger {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483000;
  display: inline-flex; align-items: center; gap: 8px;
  padding: 10px 14px; border-radius: 999px;
  background: rgba(18, 18, 22, 0.92); color: #f6f4ef;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(12px); cursor: pointer; font-size: 13px; font-weight: 500;
}
.trigger:hover { border-color: rgba(255, 255, 255, 0.28); }
.dot { width: 8px; height: 8px; border-radius: 999px; background: #e06b3a; }
.kbd { font-size: 11px; opacity: 0.55; padding: 1px 5px; border-radius: 4px; border: 1px solid rgba(255,255,255,0.16); }
.panel {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483000;
  width: min(400px, calc(100vw - 24px)); height: min(580px, calc(100vh - 32px));
  display: flex; flex-direction: column; overflow: hidden;
  border-radius: 16px; background: #121215; color: #f6f4ef;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55);
}
.head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 12px 14px; border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.title-wrap { display: flex; align-items: center; gap: 8px; min-width: 0; }
.title { font-size: 14px; font-weight: 600; }
.chip {
  font-size: 11px; color: #b9b5ad; background: rgba(255,255,255,0.06);
  padding: 2px 7px; border-radius: 999px; max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.close {
  background: transparent; border: 0; color: #b9b5ad; cursor: pointer;
  width: 28px; height: 28px; border-radius: 8px; font-size: 18px; line-height: 1;
}
.close:hover { background: rgba(255,255,255,0.08); color: #fff; }
.body { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.empty { color: #b9b5ad; font-size: 13px; line-height: 1.5; }
.starters { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
.starter {
  text-align: left; background: rgba(255,255,255,0.04); color: #f6f4ef;
  border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; padding: 9px 11px;
  cursor: pointer; font-size: 13px;
}
.starter:hover { background: rgba(255,255,255,0.08); }
.turn { display: flex; flex-direction: column; gap: 6px; }
.turn.user { align-items: flex-end; }
.bubble {
  max-width: 88%; padding: 9px 12px; border-radius: 12px; font-size: 13px; line-height: 1.5;
  white-space: pre-wrap; word-break: break-word;
}
.turn.user .bubble { background: #1e4273; color: #f6f8ff; }
.turn.assistant .bubble { background: rgba(255,255,255,0.05); color: #f6f4ef; }
.cards { display: flex; flex-direction: column; gap: 6px; width: 100%; }
.card {
  display: flex; flex-direction: column; gap: 2px; text-decoration: none;
  padding: 9px 11px; border-radius: 10px; background: rgba(224,107,58,0.10);
  border: 1px solid rgba(224,107,58,0.35); color: #f6f4ef;
}
.card:hover { background: rgba(224,107,58,0.18); }
.card-top { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; }
.card-reason { font-size: 12px; color: #c9c4bc; }
.meta { display: flex; align-items: center; gap: 8px; font-size: 11px; color: #9c978f; }
.escalate {
  background: transparent; border: 1px solid rgba(255,255,255,0.16); color: #f6f4ef;
  border-radius: 6px; padding: 2px 7px; font-size: 11px; cursor: pointer;
}
.escalate:hover { background: rgba(255,255,255,0.08); }
.form {
  display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid rgba(255,255,255,0.08);
  background: rgba(255,255,255,0.02);
}
.input {
  flex: 1; resize: none; background: rgba(255,255,255,0.05); color: #f6f4ef;
  border: 1px solid rgba(255,255,255,0.12); border-radius: 10px; padding: 8px 10px;
  font: inherit; font-size: 13px; outline: none;
}
.input:focus { border-color: #e06b3a; }
.send {
  background: #e06b3a; color: #fff; border: 0; border-radius: 10px; padding: 0 14px;
  font-size: 13px; font-weight: 600; cursor: pointer;
}
.send:disabled { opacity: 0.45; cursor: not-allowed; }
`;
function matchLocalScreens(screens, query) {
    const words = query
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 2);
    const current = typeof window !== "undefined" ? window.location.pathname : "";
    return screens
        .filter((s) => s.href !== current)
        .map((s) => {
        const hay = [s.id, s.label, s.whenToUse, ...(s.keywords ?? [])].join(" ").toLowerCase();
        const score = words.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0);
        return { s, score };
    })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 2)
        .map(({ s }) => ({ id: s.id, label: s.label, href: s.href, reason: s.whenToUse }));
}
export class BitbaumChatElement extends HTMLElement {
    root;
    open = false;
    busy = false;
    turns = [];
    screens = [];
    constructor() {
        super();
        this.root = this.attachShadow({ mode: "open" });
    }
    connectedCallback() {
        const screensUrl = this.getAttribute("screens-url");
        if (screensUrl) {
            fetch(screensUrl)
                .then((r) => (r.ok ? r.json() : []))
                .then((data) => {
                if (Array.isArray(data))
                    this.screens = data;
            })
                .catch(() => { });
        }
        window.addEventListener("keydown", this.onGlobalKey);
        this.render();
    }
    disconnectedCallback() {
        window.removeEventListener("keydown", this.onGlobalKey);
    }
    onGlobalKey = (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === ".") {
            e.preventDefault();
            this.open = !this.open;
            this.render();
        }
        else if (e.key === "Escape" && this.open) {
            this.open = false;
            this.render();
        }
    };
    pageSnapshot() {
        const h1 = document.querySelector("h1")?.textContent?.trim() || document.title;
        return {
            route: window.location.pathname,
            title: h1,
            summary: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "",
        };
    }
    async send(text, escalate = false) {
        const clean = text.trim();
        if (!clean || this.busy)
            return;
        this.busy = true;
        if (!escalate)
            this.turns.push({ role: "user", content: clean });
        this.render();
        const endpoint = this.getAttribute("endpoint") || "/api/chat";
        try {
            const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    message: clean,
                    history: this.turns.slice(-12).map((t) => ({ role: t.role, content: t.content })),
                    screen: this.pageSnapshot(),
                    escalate,
                }),
            });
            if (!res.ok)
                throw new Error(`HTTP ${res.status}`);
            const data = (await res.json());
            const suggestions = data.suggestions && data.suggestions.length > 0
                ? data.suggestions
                : matchLocalScreens(this.screens, clean);
            this.turns.push({
                role: "assistant",
                content: data.reply || data.content || "No answer returned.",
                suggestions,
                modelLabel: data.model,
                tier: data.tier,
            });
        }
        catch {
            const local = matchLocalScreens(this.screens, clean);
            this.turns.push({
                role: "assistant",
                content: local.length > 0
                    ? "The AI gateway is currently offline, but these pages match your question:"
                    : "The AI assistant is currently unreachable. Please try again in a moment.",
                suggestions: local,
            });
        }
        finally {
            this.busy = false;
            this.render();
        }
    }
    render() {
        const name = this.getAttribute("name") || "Assistant";
        const starters = (this.getAttribute("starters") || "")
            .split("|")
            .map((s) => s.trim())
            .filter(Boolean);
        const snap = this.pageSnapshot();
        this.root.innerHTML = "";
        const style = document.createElement("style");
        style.textContent = EMBED_CSS;
        this.root.appendChild(style);
        if (!this.open) {
            const btn = document.createElement("button");
            btn.className = "trigger";
            btn.type = "button";
            btn.innerHTML = `<span class="dot"></span><span>Ask ${escapeHtml(name)}</span><span class="kbd">Ctrl+.</span>`;
            btn.onclick = () => {
                this.open = true;
                this.render();
            };
            this.root.appendChild(btn);
            return;
        }
        const panel = document.createElement("aside");
        panel.className = "panel";
        const head = document.createElement("div");
        head.className = "head";
        head.innerHTML = `<div class="title-wrap"><span class="title">${escapeHtml(name)}</span><span class="chip">@${escapeHtml(snap.title || snap.route)}</span></div>`;
        const close = document.createElement("button");
        close.className = "close";
        close.type = "button";
        close.textContent = "×";
        close.setAttribute("aria-label", "Close");
        close.onclick = () => {
            this.open = false;
            this.render();
        };
        head.appendChild(close);
        panel.appendChild(head);
        const body = document.createElement("div");
        body.className = "body";
        if (this.turns.length === 0) {
            const empty = document.createElement("div");
            empty.className = "empty";
            empty.textContent = `Ask anything about ${snap.title || name} — I can also take you straight to the right page.`;
            body.appendChild(empty);
            if (starters.length > 0) {
                const list = document.createElement("div");
                list.className = "starters";
                for (const s of starters) {
                    const sb = document.createElement("button");
                    sb.type = "button";
                    sb.className = "starter";
                    sb.textContent = s;
                    sb.onclick = () => void this.send(s);
                    list.appendChild(sb);
                }
                body.appendChild(list);
            }
        }
        else {
            const lastUser = [...this.turns].reverse().find((t) => t.role === "user")?.content ?? "";
            for (const turn of this.turns) {
                const el = document.createElement("div");
                el.className = `turn ${turn.role}`;
                const bubble = document.createElement("div");
                bubble.className = "bubble";
                bubble.textContent = turn.content;
                el.appendChild(bubble);
                if (turn.suggestions && turn.suggestions.length > 0) {
                    const cards = document.createElement("div");
                    cards.className = "cards";
                    for (const item of turn.suggestions) {
                        const a = document.createElement("a");
                        a.className = "card";
                        a.href = item.href;
                        a.innerHTML = `<span class="card-top"><span>${escapeHtml(item.label)}</span><span>→</span></span><span class="card-reason">${escapeHtml(item.reason)}</span>`;
                        cards.appendChild(a);
                    }
                    el.appendChild(cards);
                }
                if (turn.role === "assistant" && turn.modelLabel) {
                    const meta = document.createElement("div");
                    meta.className = "meta";
                    const lbl = document.createElement("span");
                    lbl.textContent = turn.modelLabel;
                    meta.appendChild(lbl);
                    if (turn.tier && turn.tier !== "frontier" && lastUser) {
                        const esc = document.createElement("button");
                        esc.type = "button";
                        esc.className = "escalate";
                        esc.textContent = "Try Frontier ↗";
                        esc.onclick = () => void this.send(lastUser, true);
                        meta.appendChild(esc);
                    }
                    el.appendChild(meta);
                }
                body.appendChild(el);
            }
            if (this.busy) {
                const th = document.createElement("div");
                th.className = "empty";
                th.textContent = "Thinking…";
                body.appendChild(th);
            }
        }
        panel.appendChild(body);
        const form = document.createElement("form");
        form.className = "form";
        const input = document.createElement("textarea");
        input.className = "input";
        input.rows = 1;
        input.placeholder = `Ask ${name}…`;
        const sendBtn = document.createElement("button");
        sendBtn.className = "send";
        sendBtn.type = "submit";
        sendBtn.textContent = "Send";
        sendBtn.disabled = this.busy;
        input.onkeydown = (e) => {
            if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void this.send(input.value);
            }
        };
        form.onsubmit = (e) => {
            e.preventDefault();
            void this.send(input.value);
        };
        form.appendChild(input);
        form.appendChild(sendBtn);
        panel.appendChild(form);
        this.root.appendChild(panel);
        body.scrollTop = body.scrollHeight;
        setTimeout(() => input.focus(), 10);
    }
}
function escapeHtml(s) {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
if (typeof customElements !== "undefined" && !customElements.get("bitbaum-chat")) {
    customElements.define("bitbaum-chat", BitbaumChatElement);
}
//# sourceMappingURL=embed.js.map