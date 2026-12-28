// A live call, driven in a real browser with a real (fake-device) microphone
// and loudspeaker. The provider is played here: the test answers the
// ticket's WebSocket itself, in the provider's own messages.
//
//   pnpm run demo && node test/browser-live.mjs
//
// What each check is for: the session must be set up before any sound is
// sent; the microphone's sound must reach the provider in the form it takes
// (16-bit, 24 kHz, a tenth of a second a piece); the answer must be heard and
// its words shown; speaking over it must silence it at once and keep the
// rest of it from playing; what was said must land in the chat in the order
// it was said; and every way a call ends (End, no ticket, a refused
// microphone, a dropped line) must close the microphone and say why.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("..", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => {
  const path = normalize(join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const body = await readFile(path);
    res
      .writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" })
      .end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}/demo/live.html`;

let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Poll until true, or give up. */
async function until(test, ms = 6000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await test()) return true;
    await wait(40);
  }
  return false;
}

/** A tone as the provider sends sound: base64 of 16-bit PCM at 24 kHz. */
function tone(seconds) {
  const n = Math.round(24000 * seconds);
  const bytes = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    bytes.writeInt16LE(Math.round(Math.sin((i / 24000) * 330 * 2 * Math.PI) * 6000), i * 2);
  }
  return bytes.toString("base64");
}

const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
});

/**
 * A page whose provider is this test. `provider.got` is every message the
 * page sent, `provider.send` speaks as the provider, `provider.closed` says
 * the page hung up.
 */
async function open(query = "", { width = 390, answerSession = true } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: 800 },
    permissions: ["microphone"],
  });
  const page = await context.newPage();
  const provider = { got: [], sockets: 0, closed: false, send: () => {}, drop: () => {} };
  await page.routeWebSocket(/provider\.test\/v1\/realtime/, (ws) => {
    provider.sockets++;
    provider.url = ws.url();
    provider.send = (message) => ws.send(JSON.stringify(message));
    provider.drop = () => ws.close();
    ws.onClose(() => {
      provider.closed = true;
    });
    ws.onMessage((raw) => {
      const message = JSON.parse(String(raw));
      provider.got.push(message);
      if (message.type === "session.update" && answerSession) {
        provider.send({ type: "session.updated", session: message.session });
      }
    });
    provider.send({ type: "session.created", session: {} });
  });
  await page.addInitScript(() => {
    window.__tracks = [];
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      if (new URLSearchParams(location.search).get("mic") === "denied") {
        throw new DOMException("no", "NotAllowedError");
      }
      const s = await real(c);
      window.__tracks.push(...s.getTracks());
      return s;
    };
  });
  await page.goto(`${base}?${query}`);
  await page.getByRole("button", { name: "Talk", exact: true }).click();
  return { context, page, provider };
}
const live = (page) => page.locator(".ck-voicemode-body").getAttribute("data-live");
const becomes = (page, want, ms = 6000) =>
  page
    .waitForSelector(`.ck-voicemode-body[data-live="${want}"]`, { timeout: ms })
    .then(() => true)
    .catch(() => false);
const liveTracks = (page) =>
  page.evaluate(() => window.__tracks.filter((t) => t.readyState === "live").length);
const sound = (provider) => provider.got.filter((m) => m.type === "input_audio_buffer.append");
/** The chat's lines, as "who: words", in the order they stand in the thread. */
const thread = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".ck-turn-user, .ck-turn-answer")].map(
      (el) =>
        `${el.classList.contains("ck-turn-user") ? "user" : "assistant"}: ${el.querySelector(".ck-bubble, .ck-md, .ck-answer")?.textContent?.trim() ?? el.textContent.trim()}`,
    ),
  );

try {
  // ── The call opens, and the session is set up before any sound is sent ──
  {
    const { context, page, provider } = await open("", { answerSession: false });
    await until(() => provider.got.length > 0);
    check((await live(page)) === "connecting", "the call opens connecting");
    const first = provider.got[0];
    check(
      first?.type === "session.update" &&
        first.session.voice === "eve" &&
        first.session.turn_detection?.type === "server_vad" &&
        first.session.audio?.input?.format?.rate === 24000 &&
        /^You are Ada\./.test(first.session.instructions),
      "the first thing sent is the session: instructions, voice, turns, 24 kHz",
    );
    check(/model=demo-voice/.test(provider.url ?? ""), "the socket is the ticket's, model named");
    await wait(500);
    check(sound(provider).length === 0, "no sound is sent before the provider has the session");
    provider.send({ type: "session.updated", session: {} });
    check(await becomes(page, "listening"), "the session confirmed: listening");
    await until(() => sound(provider).length >= 4);
    const pieces = sound(provider);
    const sizes = new Set(pieces.map((m) => Buffer.from(m.audio, "base64").length));
    check(
      pieces.length >= 4,
      `the microphone's sound reaches the provider (${pieces.length} pieces)`,
    );
    check(
      sizes.size === 1 && sizes.has(4800),
      `each piece is a tenth of a second of 16-bit 24 kHz (${[...sizes]})`,
    );
    const loud = pieces.some((m) => {
      const b = Buffer.from(m.audio, "base64");
      for (let i = 0; i < b.length; i += 2) if (Math.abs(b.readInt16LE(i)) > 200) return true;
      return false;
    });
    check(loud, "the pieces hold sound, not silence (the fake device beeps)");
    check(
      (await page.locator(".ck-voicemode-status").textContent()) === "Listening. Just speak.",
      "the status says what to do: just speak",
    );
    const box = await page.locator(".ck-voicemode").boundingBox();
    check(box.width <= 390 && box.x >= 0, "the call fits a 390px screen");

    // ── A turn: heard, answered aloud, and both lines in the chat, in order ──
    provider.send({ type: "input_audio_buffer.speech_started" });
    provider.send({ type: "input_audio_buffer.speech_stopped" });
    provider.send({ type: "response.output_audio_transcript.delta", delta: "At " });
    provider.send({ type: "response.output_audio.delta", delta: tone(0.5) });
    provider.send({ type: "response.output_audio_transcript.delta", delta: "five." });
    provider.send({ type: "response.output_audio.delta", delta: tone(0.5) });
    check(await becomes(page, "speaking"), "the answer's sound starts: speaking");
    check(
      (await page.locator(".ck-voicemode-line").textContent()) === "At five.",
      "the answer's words are on screen while it is said",
    );
    provider.send({ type: "response.done", response: { status: "completed" } });
    // The question is written down late, after its answer: as providers do.
    provider.send({
      type: "conversation.item.input_audio_transcription.completed",
      transcript: "When is the report due?",
    });
    check(await becomes(page, "listening", 4000), "the sound is over: listening again, by itself");
    await until(async () => (await thread(page)).length === 2);
    const said = await thread(page);
    check(
      said.join(" | ") === "user: When is the report due? | assistant: At five.",
      `the chat holds the question, then the answer (${said.join(" | ")})`,
    );
    const kept = await page.evaluate(() =>
      window.__live.stored.map((m) => `${m.role}: ${m.content}`),
    );
    check(
      kept.join(" | ") === said.join(" | ") &&
        (await page.evaluate(() => window.__live.stored.every((m) => m.spoken === true))),
      "the store is handed both lines, marked as spoken",
    );
    const told = await page.evaluate(() => window.__live.lines.map((l) => `${l.role}: ${l.text}`));
    check(
      told.join(" | ") === said.join(" | "),
      "the product is told the same lines, for its own transcript",
    );

    // ── Speaking over the answer silences it, and keeps the rest from playing ──
    provider.send({ type: "response.output_audio_transcript.delta", delta: "A very long story" });
    provider.send({ type: "response.output_audio.delta", delta: tone(4) });
    check(await becomes(page, "speaking"), "a long answer: speaking");
    provider.send({ type: "input_audio_buffer.speech_started" });
    check(await becomes(page, "listening", 600), "the person speaks over it: listening at once");
    provider.send({ type: "response.output_audio.delta", delta: tone(2) });
    provider.send({ type: "response.output_audio_transcript.delta", delta: " that goes on" });
    await wait(400);
    check((await live(page)) === "listening", "what still arrives of the cut answer is not played");
    provider.send({ type: "response.done", response: { status: "cancelled" } });
    provider.send({ type: "input_audio_buffer.speech_stopped" });
    provider.send({
      type: "conversation.item.input_audio_transcription.completed",
      transcript: "Stop, shorter please.",
    });
    await until(async () => (await thread(page)).length === 4);
    const after = await thread(page);
    check(
      after[2]?.startsWith("assistant: A very long story") &&
        after[3] === "user: Stop, shorter please.",
      `the cut answer is kept as far as it got, before what cut it (${after.slice(2).join(" | ")})`,
    );
    check(
      await page.evaluate(() => window.__live.lines[2]?.cut === true),
      "the product is told the answer was cut",
    );

    // ── The next answer plays again; a press cuts in too, and tells the provider ──
    provider.send({ type: "response.output_audio.delta", delta: tone(4) });
    check(
      await becomes(page, "speaking"),
      "the next answer is played: the cut was for one answer only",
    );
    await page.locator(".ck-voicemode-orb").click();
    check(await becomes(page, "listening", 600), "a press while it speaks: listening at once");
    check(
      await until(() => provider.got.some((m) => m.type === "response.cancel"), 2000),
      "the provider is told to stop the answer",
    );
    provider.send({ type: "response.done", response: { status: "cancelled" } });

    // ── Mute: the microphone stays open and nothing of it is sent ──
    await page.locator(".ck-voicemode-orb").click();
    await page.getByText("Muted. Tap to be heard again.").waitFor({ timeout: 3000 });
    await wait(250);
    const before = sound(provider).length;
    await wait(600);
    check(sound(provider).length === before, "muted: no sound is sent");
    check(
      await page
        .locator(".ck-voicemode-ring")
        .evaluate((el) => getComputedStyle(el).animationName === "none"),
      "muted: the orb is still, so it does not look like listening",
    );
    check(
      (await page.locator(".ck-voicemode-orb").getAttribute("aria-pressed")) === "true",
      "the button says it is pressed, for a screen reader",
    );
    await page.locator(".ck-voicemode-orb").click();
    check(
      await until(() => sound(provider).length > before + 2, 3000),
      "unmuted: the sound flows again",
    );

    // ── End closes everything ──
    check((await liveTracks(page)) === 1, "one microphone is open during the call");
    await page.getByRole("button", { name: "End", exact: true }).last().click();
    check(await until(() => provider.closed, 3000), "End hangs up on the provider");
    check(
      await until(async () => (await liveTracks(page)) === 0, 3000),
      "End closes the microphone",
    );
    check(
      !(await page.locator("dialog.ck-voicemode").evaluate((d) => d.open)),
      "End closes the screen",
    );
    check((await thread(page)).length === 4, "the chat keeps what was said");
    await context.close();
  }

  // ── The provider never confirms the session: the call goes on after a moment ──
  {
    const { context, page, provider } = await open("", { answerSession: false });
    check(
      await becomes(page, "listening", 7000),
      "no confirmation: listening after a moment all the same",
    );
    check(await until(() => sound(provider).length > 0, 3000), "…and the sound flows");
    await context.close();
  }

  // ── No ticket: the product's own words, and nothing left open ──
  {
    const { context, page, provider } = await open("ticket=none");
    await page.locator(".ck-voicemode-reason").waitFor({ timeout: 5000 });
    check(
      (await page.locator(".ck-voicemode-reason").textContent()) ===
        "Add your own key to talk live.",
      "no ticket: the product's own words are shown",
    );
    check(provider.sockets === 0, "no ticket: no call is opened");
    check(
      await until(async () => (await liveTracks(page)) === 0, 3000),
      "no ticket: the microphone is closed again",
    );
    await page.getByRole("button", { name: "Talk again" }).click();
    await page.locator(".ck-voicemode-reason").waitFor({ timeout: 5000 });
    check(
      await page.evaluate(() => window.__live.asked === 2),
      "Talk again asks for a ticket again",
    );
    await context.close();
  }
  {
    const { context, page } = await open("ticket=fail");
    await page.locator(".ck-voicemode-reason").waitFor({ timeout: 5000 });
    check(
      (await page.locator(".ck-voicemode-reason").textContent()) ===
        "A live call is not set up here.",
      "a ticket that fails without words: a plain sentence, no error code",
    );
    await context.close();
  }

  // ── A refused microphone ──
  {
    const { context, page, provider } = await open("mic=denied");
    await page.locator(".ck-voicemode-reason").waitFor({ timeout: 5000 });
    check(
      /microphone could not be opened/.test(
        await page.locator(".ck-voicemode-reason").textContent(),
      ),
      "a refused microphone says so, and what to do",
    );
    await wait(300);
    check(provider.sockets === 0, "a refused microphone: no call is opened");
    await context.close();
  }

  // ── The line drops in the middle of a call ──
  {
    const { context, page, provider } = await open("");
    check(await becomes(page, "listening"), "a second call: listening");
    provider.send({ type: "response.output_audio_transcript.delta", delta: "Half an ans" });
    provider.send({ type: "response.output_audio.delta", delta: tone(3) });
    check(await becomes(page, "speaking"), "…and speaking");
    provider.drop();
    await page.locator(".ck-voicemode-reason").waitFor({ timeout: 5000 });
    check(
      (await page.locator(".ck-voicemode-reason").textContent()) === "The call dropped.",
      "a dropped line says so",
    );
    check(
      await until(async () => (await liveTracks(page)) === 0, 3000),
      "a dropped line closes the microphone",
    );
    await until(async () => (await thread(page)).length === 1);
    check(
      (await thread(page)).join() === "assistant: Half an ans",
      "what was said before the drop is in the chat",
    );
    await context.close();
  }

  // ── Nobody speaks: the call is not left open, for it costs by the minute ──
  {
    const { context, page, provider } = await open("idle=1500");
    check(await becomes(page, "listening"), "a quiet call: listening");
    check(
      (await page.locator(".ck-voicemode-note").textContent()) ===
        "On your own key, about 8 cents a minute.",
      "the call says whose key pays and about how much",
    );
    // Something said keeps it open past the limit…
    await wait(900);
    provider.send({ type: "input_audio_buffer.speech_started" });
    await wait(900);
    check((await live(page)) === "listening", "somebody spoke: the call stays open");
    // …and silence ends it.
    await page.locator(".ck-voicemode-reason").waitFor({ timeout: 5000 });
    check(
      (await page.locator(".ck-voicemode-reason").textContent()) ===
        "Nobody spoke for a while, so the call was ended.",
      "nobody speaks: the call ends, and says why",
    );
    check(await until(() => provider.closed, 3000), "…the provider is hung up on");
    check(
      await until(async () => (await liveTracks(page)) === 0, 3000),
      "…and the microphone is closed",
    );
    await context.close();
  }

  // ── The provider refuses the session ──
  {
    const { context, page, provider } = await open("", { answerSession: false });
    await until(() => provider.got.length > 0);
    provider.send({ type: "error", error: { code: "invalid_api_key", message: "no" } });
    await page.locator(".ck-voicemode-reason").waitFor({ timeout: 5000 });
    check(
      (await page.locator(".ck-voicemode-reason").textContent()) === "The call dropped.",
      "a fault before the call is on ends it, in words",
    );
    check(await until(() => provider.closed, 3000), "…and hangs up");
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failures === 0 ? "ALL PASS" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
