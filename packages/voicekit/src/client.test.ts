/** Fake MediaRecorder and getUserMedia: the logic, without a browser. */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { createRecorder, sendRecording } from "./client.ts";

let stopped = 0;
let supported = ["audio/mp4"];

class FakeRecorder {
  static isTypeSupported = (type: string) => supported.includes(type);
  mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(_stream: unknown, options: { mimeType: string }) {
    this.mimeType = options.mimeType;
  }
  start() {}
  stop() {
    queueMicrotask(() => {
      this.ondataavailable?.({ data: new Blob(["take"]) });
      this.onstop?.();
    });
  }
}

function browser(getUserMedia: () => Promise<unknown>) {
  Object.defineProperty(globalThis, "navigator", {
    value: { mediaDevices: { getUserMedia } },
    configurable: true,
  });
  Object.assign(globalThis, { MediaRecorder: FakeRecorder });
}
const stream = () => ({ getTracks: () => [{ stop: () => (stopped += 1) }] });
const granted = () => browser(async () => stream());

afterEach(() => {
  stopped = 0;
  supported = ["audio/mp4"];
});

test("a take: first supported type, tracks stopped, a Blob back", async () => {
  granted();
  const recorder = createRecorder();
  const seen: string[] = [];
  recorder.subscribe((s) => seen.push(s.status));
  await recorder.start();
  const blob = await recorder.stop();
  assert.equal(blob.type, "audio/mp4");
  assert.equal(await blob.text(), "take");
  assert.equal(stopped, 1);
  assert.deepEqual(seen, ["asking", "recording", "stopped"]);
});

test("cancel discards the take and stops the microphone", async () => {
  granted();
  const recorder = createRecorder();
  await recorder.start();
  recorder.cancel();
  assert.equal(recorder.state().status, "idle");
  assert.equal(stopped, 1);
  await assert.rejects(recorder.stop(), { code: "empty" });
});

test("cancel while the permission prompt is open releases the microphone", async () => {
  let allow!: () => void;
  browser(() => new Promise((done) => (allow = () => done(stream()))));
  const recorder = createRecorder();
  const starting = recorder.start();
  recorder.cancel();
  allow();
  await starting;
  assert.equal(stopped, 1);
  assert.equal(recorder.state().status, "idle");
});

test("maxMs ends the take and keeps it", async () => {
  granted();
  const recorder = createRecorder({ maxMs: 50 });
  await recorder.start();
  await wait(180);
  assert.deepEqual(
    [recorder.state().status, recorder.state().problem, stopped],
    ["stopped", "too-long", 1],
  );
  assert.equal(await (await recorder.stop()).text(), "take");
});

test("a refused microphone and an unsupported browser are named", async () => {
  browser(async () => {
    throw new Error("denied");
  });
  const refused = createRecorder();
  await refused.start();
  assert.equal(refused.state().problem, "mic");
  supported = [];
  const unsupported = createRecorder();
  await unsupported.start();
  assert.equal(unsupported.state().problem, "unsupported");
});

test("sendRecording sends kind and consent only when given", async () => {
  const sent: FormData[] = [];
  const fetchImpl: typeof fetch = async (_url, init) => {
    sent.push(init!.body as FormData);
    return Response.json({ transcript: { text: "ok" } });
  };
  const audio = new Blob(["a"], { type: "audio/mp4" });
  const input = { audio, endpoint: "/api/intake/voice", locale: "de", fetchImpl };
  await sendRecording(input);
  await sendRecording({
    ...input,
    kind: "appeal",
    extract: true,
    consent: { externalProcessing: true },
  });
  await sendRecording({ ...input, consent: { externalProcessing: false } });
  const read = (form: FormData) => ["kind", "extract", "consent"].map((name) => form.get(name));
  assert.deepEqual(sent.map(read), [
    [null, null, null],
    ["appeal", "1", "1"],
    [null, null, null],
  ]);
  assert.equal((sent[0]!.get("audio") as File).name, "take.mp4");
});

test("sendRecording throws the server's code, or one for the status", async () => {
  const answer = (res: Response) =>
    sendRecording({
      audio: new Blob(["a"]),
      endpoint: "/x",
      locale: "de",
      fetchImpl: async () => res,
    });
  await assert.rejects(answer(Response.json({ code: "local-unavailable" }, { status: 503 })), {
    code: "local-unavailable",
    status: 503,
  });
  await assert.rejects(answer(new Response("<html>", { status: 413 })), { code: "too-large" });
  await assert.rejects(answer(Response.json({})), { code: "transcription-failed" });
});

test("stop then start at once: the first take survives and its track is stopped", async () => {
  granted();
  const recorder = createRecorder();
  await recorder.start();
  const first = recorder.stop();
  assert.equal(stopped, 1);
  const again = recorder.start();
  assert.equal(await (await first).text(), "take");
  await again;
  assert.equal(recorder.state().status, "recording");
  recorder.cancel();
  assert.equal(stopped, 2);
});
