# Changelog

## 0.1.0

First version, private.

- `transcribe`: Groq through ai-kit, then the local faster-whisper server;
  local server only for local-only calls.
- Privacy per filing kind, fail closed, with on-screen consent.
- `extractFields`: who / what / when / where with an evidence guard; rules for
  "when" in German, English, French, Italian, Russian and Spanish.
- `createIntakeHandler`, `createRecorder`, `sendRecording`, `PRIVACY_NOTE`.
