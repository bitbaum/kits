/** A fake Evig server on a random loopback port, and a fake Groq inside fetch. */
import { after, before, beforeEach, test, mock } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { createIntakeHandler } from "./handler.ts";
import { aiKitLlm } from "./llm.ts";
import { localHealth } from "./local.ts";
import { transcribe, type TranscribeOptions } from "./transcribe.ts";

const SPOKEN = "Gestern hat ein Mann mein Velo genommen.";

let server: Server;
let localUrl = "";
let localText = SPOKEN;
let localStatus = 200;
let localRequests: { url: string; body: string }[] = [];
let outside: string[] = [];
let groqStatus = 200;
let gate: Promise<void> = Promise.resolve();
const printed: string[] = [];

before(async () => {
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    mock.method(console, method, (...args: unknown[]) => printed.push(args.join(" ")));
  }
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      void gate.then(() => {
        localRequests.push({ url: req.url!, body: Buffer.concat(chunks).toString("latin1") });
        res.writeHead(localStatus, { "content-type": "application/json" });
        res.end(
          JSON.stringify(
            req.url === "/health"
              ? { status: "ok", model: "base", device: "cpu" }
              : {
                  text: localText,
                  language: "de",
                  language_probability: 0.98,
                  duration_audio: 3.2,
                  duration_processing: 1,
                  model: "base",
                },
          ),
        );
      });
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  localUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

after(() => server.close());

beforeEach(() => {
  localText = SPOKEN;
  localStatus = 200;
  localRequests = [];
  outside = [];
  groqStatus = 200;
});

/** Loopback goes to the fake server; anything else is recorded and faked. */
const fetchImpl: typeof fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  if (new URL(url).hostname === "127.0.0.1") return fetch(input, init);
  outside.push(url);
  if (groqStatus !== 200) return new Response("down", { status: groqStatus });
  return Response.json(
    url.includes("/audio/transcriptions")
      ? { text: "Aus der Wolke." }
      : { choices: [{ message: { content: "{}" } }] },
  );
};

const audio = () => new Blob([new Uint8Array(100)], { type: "audio/webm" });
const env = { GROQ_API_KEY: "test-not-a-key" };
const run = (more: Partial<TranscribeOptions> = {}) =>
  transcribe({ audio: audio(), kind: "request", env, localUrl, fetchImpl, ...more });

test("standard: Groq first, and the local server is not touched", async () => {
  const out = await run();
  assert.equal(out.engine, "groq");
  assert.equal(out.model, "whisper-large-v3-turbo");
  assert.equal(out.privacy, "standard");
  assert.equal(out.verbatim, false);
  assert.equal(localRequests.length, 0);
});

test("standard: Groq down or not configured falls back to the local server", async () => {
  groqStatus = 500;
  assert.equal((await run()).engine, "local");
  assert.ok(outside.length >= 1);
  outside = [];
  assert.equal((await run({ env: {} })).engine, "local");
  assert.equal(outside.length, 0);
});

test("the local server gets Evig's protocol: language and audio, never a model", async () => {
  const out = await run({ engine: "local" });
  assert.equal(localRequests[0]!.url, "/transcribe?language=de");
  assert.match(localRequests[0]!.body, /name="audio"; filename="take.webm"/);
  assert.doesNotMatch(localRequests[0]!.body, /name="model"/);
  assert.deepEqual(
    [out.text, out.lang, out.langProbability, out.audioSeconds, out.model],
    [SPOKEN, "de", 0.98, 3.2, "base"],
  );
});

test("local-only kinds reach loopback and nothing else", async () => {
  for (const kind of ["police_report", "complaint", "appeal", undefined]) {
    const out = await run({ kind });
    assert.equal(out.engine, "local");
    assert.equal(out.privacy, "local-only");
  }
  assert.deepEqual(outside, []);
});

test("consent on screen lets a local-only kind use Groq", async () => {
  const out = await run({ kind: "police_report", consent: { externalProcessing: true } });
  assert.equal(out.engine, "groq");
  assert.equal(out.privacyReason, "consent");
});

test("local-only with the server down is local-unavailable, with no fallback", async () => {
  await assert.rejects(run({ kind: "appeal", localUrl: "http://127.0.0.1:1" }), {
    code: "local-unavailable",
    status: 503,
  });
  assert.deepEqual(outside, []);
});

test("local-only refuses a forced Groq engine", async () => {
  await assert.rejects(run({ kind: "appeal", engine: "groq" }), {
    code: "privacy-refused",
    status: 403,
  });
  assert.deepEqual(outside, []);
});

test("a local URL that is not loopback is refused before anything is sent", async () => {
  for (const url of [
    "http://10.0.0.1:5111",
    "http://example.com",
    "http://127.0.0.1.example.com",
    "http://localhost@example.com",
    "file:///tmp/x",
    "nonsense",
  ]) {
    await assert.rejects(run({ localUrl: url }), { code: "privacy-refused" }, url);
  }
  await assert.rejects(run({ localUrl: undefined, env: { VOICEKIT_LOCAL_URL: "http://a.ch" } }), {
    code: "privacy-refused",
  });
  assert.deepEqual(outside, []);
});

test("size and emptiness are checked before any network", async () => {
  await assert.rejects(run({ maxBytes: 10 }), { code: "too-large", status: 413 });
  await assert.rejects(run({ audio: new Blob([]) }), { code: "empty", status: 400 });
  await assert.rejects(run({ lang: "de&model=large-v3" as "de" }), { code: "bad-request" });
  assert.deepEqual([outside.length, localRequests.length], [0, 0]);
});

test("forced engines report their own failures", async () => {
  await assert.rejects(run({ engine: "groq", env: {} }), { code: "not-configured" });
  groqStatus = 500;
  await assert.rejects(run({ engine: "groq" }), { code: "transcription-failed" });
  localStatus = 500;
  await assert.rejects(run({ engine: "local" }), { code: "transcription-failed" });
});

test("a silence artefact becomes an empty transcript", async () => {
  localText = "Untertitelung des ZDF, 2020";
  assert.equal((await run({ engine: "local" })).text, "");
});

test("audio is handed to retainAudio only when one is given", async () => {
  const kept: unknown[] = [];
  await run({ engine: "local" });
  await run({
    engine: "local",
    retainAudio: async (_audio, meta) => {
      kept.push(meta);
    },
  });
  assert.deepEqual(kept, [{ engine: "local", bytes: 100 }]);
});

test("one local call runs, three wait, the next is busy", async () => {
  let open!: () => void;
  gate = new Promise((done) => (open = done));
  const calls = Array.from({ length: 4 }, () => run({ engine: "local" }));
  await assert.rejects(run({ engine: "local" }), { code: "busy", status: 429 });
  open();
  assert.equal((await Promise.all(calls)).length, 4);
  assert.equal((await run({ engine: "local" })).engine, "local");
});

test("localHealth reads /health and refuses other hosts", async () => {
  assert.deepEqual(await localHealth({ localUrl }), { ok: true, model: "base" });
  assert.deepEqual(await localHealth({ localUrl: "http://127.0.0.1:1" }), { ok: false });
  await assert.rejects(localHealth({ localUrl: "http://example.com" }), {
    code: "privacy-refused",
  });
});

const handler = (config: Partial<Parameters<typeof createIntakeHandler>[0]> = {}) =>
  createIntakeHandler({
    authorize: async () => ({ ok: true, userId: "u1" }),
    now: () => new Date("2026-12-16T10:00:00+01:00"),
    transcribe: { env, localUrl, fetchImpl },
    ...config,
  });

function post(fields: Record<string, string>, file: Blob | null = audio()) {
  const form = new FormData();
  if (file) form.set("audio", file, "take.webm");
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return new Request("http://app.test/api/intake/voice", { method: "POST", body: form });
}

test("handler: a police report stays on the box, even with a model configured", async () => {
  const llm = async () => assert.fail("the model was called");
  const res = await handler({ llm })(
    post({ locale: "de-CH", kind: "police_report", extract: "1", consent: "true" }),
  );
  const body = (await res.json()) as {
    transcript: { engine: string };
    fields: { raw: { mode: string }; when: { iso: string } };
  };
  assert.equal(res.status, 200);
  assert.equal(body.transcript.engine, "local");
  assert.equal(body.fields.raw.mode, "rules");
  assert.equal(body.fields.when.iso, "2026-12-15");
  assert.deepEqual(outside, []);
});

test("handler: consent=1 and a request kind use Groq and the model", async () => {
  let calls = 0;
  const llm = async () => {
    calls += 1;
    return { text: "{}" };
  };
  for (const fields of [{ kind: "appeal", consent: "1" }, { kind: "request" }] as Record<
    string,
    string
  >[]) {
    const res = await handler({ llm })(post({ locale: "de", extract: "1", ...fields }));
    const { transcript } = (await res.json()) as { transcript: { engine: string } };
    assert.equal(transcript.engine, "groq");
  }
  assert.equal(calls, 2);
});

test("handler: the form cannot loosen a route built for a local-only kind", async () => {
  const res = await handler({ schema: { kind: "police_report" } })(
    post({ locale: "de", kind: "request" }),
  );
  const { transcript } = (await res.json()) as { transcript: { privacy: string } };
  assert.equal(transcript.privacy, "local-only");
  assert.deepEqual(outside, []);
});

test("handler: errors are a code and a status, nothing else", async () => {
  const check = async (res: Response, status: number, code: string) => {
    assert.equal(res.status, status);
    assert.deepEqual(await res.json(), { code });
  };
  const deny = (status: 401 | 403 | 429) =>
    handler({ authorize: async () => ({ ok: false, status }) })(post({}));
  await check(await deny(401), 401, "unauthorized");
  await check(await deny(429), 429, "busy");
  await check(await handler()(post({}, null)), 400, "empty");
  await check(await handler()(new Request("http://app.test/x")), 405, "bad-request");
  await check(
    await handler()(new Request("http://app.test/x", { method: "POST", body: "hello" })),
    400,
    "bad-request",
  );
  const small = handler({ transcribe: { maxBytes: 10, localUrl, fetchImpl } });
  await check(await small(post({}, new Blob([new Uint8Array(70_000)]))), 413, "too-large");
});

test("aiKitLlm calls the free chain, and says so when no key is set", async () => {
  const ask = { system: "s", user: "u", maxTokens: 400 };
  await assert.rejects(aiKitLlm({ env: {} })(ask), { code: "not-configured" });
  const real = globalThis.fetch;
  mock.method(globalThis, "fetch", fetchImpl);
  try {
    const out = await aiKitLlm({ env })(ask);
    assert.equal(out.text, "{}");
    assert.match(out.link!, /^groq\//);
  } finally {
    globalThis.fetch = real;
  }
});

test("no transcript reaches the console", () => {
  assert.ok(printed.some((line) => line.includes("[voicekit]")));
  for (const line of printed) assert.doesNotMatch(line, /Velo|Mann|Wolke|ZDF/);
});
