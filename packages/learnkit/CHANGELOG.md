# Changelog

## 0.1.0

- `distance`: `closenessOf`, `levelOf`, `sentenceLevel`, `ruleBehind`, `yardstickOf`, and `knowing` for the languages a learner knows besides the sibling. Carried over from Heidi (`lib/domain/vocabulary/distance.ts`) with its string helpers.
- `memory`: FSRS-5 scheduling on a plain card, carried over from Heidi (`lib/domain/practice/memory.ts`). `scheduleAnswer` takes `{ id }`; which kinds of question are scheduled at all stays the caller's decision.
