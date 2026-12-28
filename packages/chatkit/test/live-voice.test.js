// Live voice without a browser: the ticket a server hands out, the provider's
// messages read into signals and lines, the rules of the call, and the
// arithmetic of the sound.
//
// What each check is for: a key must never leave the server; the two
// providers are told the same thing in the two places they each expect it;
// the chat must hold what was said in the order it was said, although the
// provider reports the question after the answer has begun; no line may be
// lost when a transcript never comes or the call drops; and a call that is
// over stays over.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LIVE_VOICE_MANNER,
  LIVE_VOICE_OFF,
  LIVE_VOICE_PROVIDERS,
  LIVE_VOICE_RATE,
  LiveVoiceTicketError,
  createDownsampler,
  createLiveVoiceReader,
  createLiveVoiceTicket,
  liveVoiceReducer,
  liveVoiceSession,
  pcm16FromBase64,
  pcm16ToBase64,
  pickLiveVoiceModel,
} from "../dist/index.js";

const KEY = "sk-the-persons-own-key";

/** A provider that answers the token request once and remembers what it was asked. */
function provider(answer, status = 200) {
  const asked = [];
  const fetch = async (url, init) => {
    asked.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    return new Response(JSON.stringify(answer), { status });
  };
  return { asked, fetch };
}

test("a ticket: the key goes to the provider and nowhere else", async () => {
  const { asked, fetch } = provider({ value: "tok_1", expires_at: 1900000000 });
  const ticket = await createLiveVoiceTicket({
    provider: "xai",
    apiKey: KEY,
    instructions: "You are Ada.",
    fetch,
  });
  assert.equal(asked.length, 1);
  assert.equal(asked[0].url, "https://api.x.ai/v1/realtime/client_secrets");
  assert.equal(asked[0].headers.Authorization, `Bearer ${KEY}`);
  assert.deepEqual(asked[0].body, { expires_after: { seconds: 120 } });
  assert.equal(ticket.url, "wss://api.x.ai/v1/realtime?model=grok-voice-latest");
  assert.deepEqual(ticket.protocols, ["xai-client-secret.tok_1"]);
  assert.equal(ticket.expiresAt, 1900000000);
  assert.ok(!JSON.stringify(ticket).includes(KEY), "the ticket must not hold the key");
});

test("a ticket at OpenAI: the model is named to it, and the browser's token has its own form", async () => {
  const { asked, fetch } = provider({ value: "ek_9", expires_at: 5 });
  const ticket = await createLiveVoiceTicket({
    provider: "openai",
    apiKey: KEY,
    instructions: "x",
    model: "gpt-realtime-3",
    seconds: 5,
    fetch,
  });
  assert.equal(asked[0].url, "https://api.openai.com/v1/realtime/client_secrets");
  assert.deepEqual(asked[0].body, {
    // Never shorter than a slow phone needs to open the socket.
    expires_after: { anchor: "created_at", seconds: 30 },
    session: { type: "realtime", model: "gpt-realtime-3" },
  });
  assert.equal(ticket.url, "wss://api.openai.com/v1/realtime?model=gpt-realtime-3");
  assert.deepEqual(ticket.protocols, ["realtime", "openai-insecure-api-key.ek_9"]);
});

test("a ticket through another base, and a model name that is not one", async () => {
  const { asked, fetch } = provider({ client_secret: { value: "old_shape" } });
  const ticket = await createLiveVoiceTicket({
    provider: "xai",
    apiKey: KEY,
    instructions: "x",
    baseUrl: "http://localhost:9/v1/",
    model: "not a model; drop table",
    fetch,
  });
  assert.equal(asked[0].url, "http://localhost:9/v1/realtime/client_secrets");
  assert.equal(ticket.url, "ws://localhost:9/v1/realtime?model=grok-voice-latest");
  assert.deepEqual(ticket.protocols, ["xai-client-secret.old_shape"]);
});

test("why there is no ticket, by what the provider said; never with the key in it", async () => {
  const why = async (status, answer = {}) => {
    const { fetch } = provider(answer, status);
    return createLiveVoiceTicket({ provider: "xai", apiKey: KEY, instructions: "x", fetch }).then(
      () => null,
      (e) => e,
    );
  };
  for (const [status, problem] of [
    [401, "key"],
    [403, "key"],
    [402, "funds"],
    [429, "funds"],
    [500, "refused"],
  ]) {
    const error = await why(status, { error: `bad ${KEY}` });
    assert.ok(error instanceof LiveVoiceTicketError);
    assert.equal(error.problem, problem);
    assert.equal(error.status, status);
    assert.ok(!error.message.includes(KEY));
  }
  // A 200 with no token in it is a refusal too.
  assert.equal((await why(200, {})).problem, "refused");
  const down = await createLiveVoiceTicket({
    provider: "xai",
    apiKey: KEY,
    instructions: "x",
    fetch: async () => {
      throw new Error(`connect failed with ${KEY}`);
    },
  }).catch((e) => e);
  assert.equal(down.problem, "unreachable");
  assert.ok(!down.message.includes(KEY));
});

test("the session: both are told the same, each in its own places", () => {
  const xai = liveVoiceSession("xai", { instructions: " You are Ada. ", language: "de-CH" });
  assert.ok(xai.instructions.startsWith("You are Ada."));
  assert.ok(xai.instructions.endsWith(LIVE_VOICE_MANNER));
  assert.equal(xai.voice, LIVE_VOICE_PROVIDERS.xai.voice);
  assert.deepEqual(xai.turn_detection, { type: "server_vad" });
  assert.deepEqual(xai.audio.input.format, { type: "audio/pcm", rate: LIVE_VOICE_RATE });
  assert.deepEqual(xai.audio.input.transcription, { language_hint: "de" });
  assert.deepEqual(xai.audio.output.format, { type: "audio/pcm", rate: LIVE_VOICE_RATE });

  const openai = liveVoiceSession("openai", { instructions: "You are Ada.", voice: "cedar" });
  assert.equal(openai.type, "realtime");
  assert.equal(openai.audio.output.voice, "cedar");
  assert.deepEqual(openai.audio.input.turn_detection, { type: "server_vad" });
  // Without a transcription model OpenAI keeps the person's words to itself.
  assert.deepEqual(openai.audio.input.transcription, { model: "gpt-transcribe" });
  assert.equal(openai.voice, undefined);
  // No language known: the provider is left to hear which it is.
  assert.equal(liveVoiceSession("xai", { instructions: "x" }).audio.input.transcription, undefined);
  assert.equal(
    liveVoiceSession("openai", { instructions: "x", language: "English" }).audio.input.transcription
      .language,
    "en",
  );
});

test("the model comes from the provider's own list", () => {
  assert.equal(
    pickLiveVoiceModel("xai", ["grok-4", "grok-voice-2.0", "grok-voice-3.0", "grok-voice-latest"]),
    "grok-voice-latest",
  );
  assert.equal(pickLiveVoiceModel("xai", ["grok-voice-2.0", "grok-voice-3.0"]), "grok-voice-3.0");
  assert.equal(
    pickLiveVoiceModel("openai", [
      "gpt-5",
      "gpt-realtime",
      "gpt-realtime-1.5",
      "gpt-realtime-2.1",
      "gpt-realtime-2.1-mini",
      "gpt-realtime-2",
      "gpt-realtime-whisper",
      "gpt-realtime-2025-08-28",
    ]),
    "gpt-realtime-2.1",
  );
  // Only a small one on this key: better than none.
  assert.equal(pickLiveVoiceModel("openai", ["gpt-realtime-2.1-mini"]), "gpt-realtime-2.1-mini");
  assert.equal(pickLiveVoiceModel("openai", ["gpt-5", 7, null, "grok-voice-3.0"]), null);
  assert.equal(pickLiveVoiceModel("xai", []), null);
});

/** Read a list of provider messages; return the signals without the sound. */
const read = (messages, reader = createLiveVoiceReader()) =>
  messages.flatMap((m) => reader.read(m)).filter((s) => s.type !== "audio");
const lines = (signals) =>
  signals.filter((s) => s.type === "line").map((s) => `${s.line.role}: ${s.line.text}`);

const heard = (transcript) => ({
  type: "conversation.item.input_audio_transcription.completed",
  transcript,
});
const part = (delta) => ({ type: "response.output_audio_transcript.delta", delta });
const done = (status = "completed") => ({ type: "response.done", response: { status } });

test("the question comes before its answer, though it arrives after it began", () => {
  const signals = read([
    { type: "session.created" },
    { type: "session.updated" },
    { type: "input_audio_buffer.speech_started" },
    { type: "input_audio_buffer.speech_stopped" },
    { type: "input_audio_buffer.committed" },
    part("At "),
    part("five."),
    done(),
    heard(" When is the report due? "),
  ]);
  assert.deepEqual(lines(signals), ["user: When is the report due?", "assistant: At five."]);
  assert.equal(signals[0].type, "ready");
  assert.deepEqual(
    signals.filter((s) => s.type === "saying").map((s) => s.text),
    ["At ", "At five."],
  );
});

test("ready is said once; the older event names are read too", () => {
  const reader = createLiveVoiceReader();
  assert.deepEqual(reader.read({ type: "session.updated" }), [{ type: "ready" }]);
  assert.deepEqual(reader.read({ type: "session.updated" }), []);
  const signals = [
    ...reader.read({ type: "response.audio.delta", delta: "AAAA" }),
    ...reader.read({ type: "response.audio_transcript.delta", delta: "Hello" }),
    ...reader.read({ type: "response.audio_transcript.done", transcript: "Hello there." }),
    ...reader.read(done()),
  ];
  assert.deepEqual(signals[0], { type: "audio", pcm: "AAAA" });
  assert.deepEqual(lines(signals), ["assistant: Hello there."]);
});

test("a transcript that never comes does not hold the answer back for good", () => {
  const reader = createLiveVoiceReader();
  const first = read([{ type: "input_audio_buffer.speech_stopped" }, part("Yes."), done()], reader);
  assert.deepEqual(lines(first), [], "held: the question may still come");
  // The person speaks again: the question before is lost by now.
  const next = read([{ type: "input_audio_buffer.speech_started" }], reader);
  assert.deepEqual(lines(next), ["assistant: Yes."]);
  assert.equal(next.at(-1).type, "speech");
});

test("a failed transcript, and an empty one, release the answer and add no line", () => {
  const failed = read([
    { type: "input_audio_buffer.speech_stopped" },
    part("Pardon?"),
    done(),
    { type: "conversation.item.input_audio_transcription.failed" },
  ]);
  assert.deepEqual(lines(failed), ["assistant: Pardon?"]);
  const empty = read([
    { type: "input_audio_buffer.speech_stopped" },
    part("Hm?"),
    done(),
    heard("  "),
  ]);
  assert.deepEqual(lines(empty), ["assistant: Hm?"]);
});

test("an answer that was spoken over is kept as far as it got, and marked", () => {
  const signals = read([part("The long "), part("story is"), done("cancelled")]);
  const line = signals.find((s) => s.type === "line").line;
  assert.deepEqual(line, { role: "assistant", text: "The long story is", cut: true });
});

test("a call that drops hands over what was said up to there", () => {
  const reader = createLiveVoiceReader();
  read(
    [{ type: "input_audio_buffer.speech_stopped" }, part("First."), done(), part("Half a")],
    reader,
  );
  assert.deepEqual(lines(reader.close()), ["assistant: First.", "assistant: Half a"]);
  // …and nothing twice.
  assert.deepEqual(reader.close(), []);
});

test("a fault is passed on with the provider's code; noise is ignored", () => {
  const reader = createLiveVoiceReader();
  assert.deepEqual(
    reader.read({ type: "error", error: { code: "invalid_event", message: "no" } }),
    [{ type: "fault", code: "invalid_event", message: "no" }],
  );
  assert.deepEqual(reader.read({ type: "error" }), [{ type: "fault", code: "error", message: "" }]);
  for (const junk of [null, 5, "x", {}, { type: 7 }, { type: "rate_limits.updated" }]) {
    assert.deepEqual(reader.read(junk), []);
  }
});

const run = (events, from = LIVE_VOICE_OFF) => events.reduce(liveVoiceReducer, from);

test("a call: connecting, then listening; sound makes it speaking, silence hands the floor back", () => {
  let s = run([{ type: "start" }]);
  assert.equal(s.phase, "connecting");
  // Nothing is heard or said before the call is on.
  assert.equal(run([{ type: "sound" }, { type: "saying", text: "x" }], s).phase, "connecting");
  s = run([{ type: "ready" }], s);
  assert.equal(s.phase, "listening");
  s = run([{ type: "heard", text: "hello" }, { type: "saying", text: "Hi" }, { type: "sound" }], s);
  assert.deepEqual([s.phase, s.said, s.answer], ["speaking", "hello", "Hi"]);
  assert.equal(run([{ type: "quiet" }], s).phase, "listening");
});

test("speaking over the answer takes the floor at once", () => {
  const speaking = run([
    { type: "start" },
    { type: "ready" },
    { type: "saying", text: "A long answer" },
    { type: "sound" },
  ]);
  const s = run([{ type: "speech" }], speaking);
  assert.deepEqual([s.phase, s.answer], ["listening", ""]);
});

test("mute is kept through a turn and forgotten by the next call", () => {
  let s = run([{ type: "start" }, { type: "ready" }, { type: "mute", muted: true }]);
  assert.equal(s.muted, true);
  s = run([{ type: "sound" }, { type: "quiet" }], s);
  assert.equal(s.muted, true);
  assert.equal(run([{ type: "end" }, { type: "start" }], s).muted, false);
});

test("a call that is over stays over, and says why", () => {
  const live = run([{ type: "start" }, { type: "ready" }]);
  const ended = run([{ type: "end" }], live);
  assert.deepEqual([ended.phase, ended.ended], ["off", "ended"]);
  for (const late of [{ type: "ready" }, { type: "sound" }, { type: "speech" }, { type: "end" }]) {
    assert.equal(run([late], ended), ended);
  }
  const refused = run([{ type: "problem", end: "unavailable", reason: "Add your own key." }], live);
  assert.deepEqual(
    [refused.phase, refused.ended, refused.reason],
    ["off", "unavailable", "Add your own key."],
  );
  // Silence ends a call that is on, like any other reason.
  assert.equal(run([{ type: "problem", end: "idle" }], live).ended, "idle");
  // The reason belongs to that call only.
  assert.equal(run([{ type: "start" }], refused).reason, "");
  assert.equal(
    run([{ type: "problem", end: "microphone" }], run([{ type: "start" }])).ended,
    "microphone",
  );
});

test("sound: 16-bit both ways, as any other program would write it", () => {
  const samples = new Float32Array([0, 0.5, -0.5, 1, -1, 2, -2, 0.25, 0.1]);
  const text = pcm16ToBase64(samples);
  const bytes = Buffer.from(text, "base64");
  assert.equal(bytes.length, samples.length * 2);
  assert.equal(bytes.readInt16LE(2), Math.round(0.5 * 0x7fff));
  assert.equal(bytes.readInt16LE(6), 0x7fff);
  assert.equal(bytes.readInt16LE(8), -0x8000);
  // Louder than full is full, not a wrap-around into the opposite sign.
  assert.equal(bytes.readInt16LE(10), 0x7fff);
  assert.equal(bytes.readInt16LE(12), -0x8000);
  const back = pcm16FromBase64(text);
  assert.equal(back.length, samples.length);
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(back[i] - samples[i]) < 0.0001);

  // Every length of padding, against Node's own base64.
  for (const n of [1, 2, 3, 4, 5, 7, 100]) {
    const noise = Float32Array.from({ length: n }, (_, i) => Math.sin(i * 1.7));
    const mine = pcm16ToBase64(noise);
    assert.equal(mine, Buffer.from(Buffer.from(mine, "base64")).toString("base64"));
    assert.equal(pcm16FromBase64(mine).length, n);
  }
  assert.equal(pcm16FromBase64("").length, 0);
  // A stray last byte is dropped, not read past the end.
  assert.equal(pcm16FromBase64(Buffer.from([1, 2, 3]).toString("base64")).length, 1);
});

test("sound: 48 kHz and 44.1 kHz become 24 kHz, and pieces join without a seam", () => {
  const second = (rate) =>
    Float32Array.from({ length: rate }, (_, i) => Math.sin((i / rate) * 440 * 2 * Math.PI));
  for (const rate of [48000, 44100]) {
    const whole = createDownsampler(rate, LIVE_VOICE_RATE)(second(rate));
    assert.ok(
      Math.abs(whole.length - LIVE_VOICE_RATE) <= 1,
      `${rate}: one second stays one second`,
    );
    // The same second in uneven pieces gives the same samples.
    const down = createDownsampler(rate, LIVE_VOICE_RATE);
    const input = second(rate);
    const pieces = [];
    for (let at = 0; at < input.length; at += 2048)
      pieces.push(...down(input.subarray(at, at + 2048)));
    assert.equal(pieces.length, whole.length);
    for (let i = 0; i < whole.length; i += 997) assert.ok(Math.abs(pieces[i] - whole[i]) < 1e-6);
    // Still the same tone: it crosses zero 880 times a second.
    let crossings = 0;
    for (let i = 1; i < whole.length; i++) if (whole[i - 1] < 0 !== whole[i] < 0) crossings++;
    assert.ok(Math.abs(crossings - 880) <= 2, `${rate}: ${crossings} crossings`);
  }
  // Nothing to do at the right rate already, and a rate that is none is refused.
  const same = new Float32Array([0.1, 0.2]);
  assert.equal(createDownsampler(24000, 24000)(same), same);
  assert.throws(() => createDownsampler(0, 24000));
});
