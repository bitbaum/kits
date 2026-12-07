/**
 * `@bitbaum/ai-kit/eval`: the offline eval runner's programmatic API.
 * The CLI is `ai-kit eval` (src/cli.ts). See README "Offline eval runner".
 */
export {
  defineEvalTarget,
  runEval,
  pairName,
  isEvalModel,
  EVAL_MODELS,
  type EvalModel,
  type EvalContext,
  type EvalCompleteOptions,
  type EvalCompleteResult,
  type EvalTarget,
  type EvalTargetResult,
  type RunEvalOptions,
  type RunEvalResult,
} from "./run.js";
export { parseTasks, loadTasks, taskMessages, EvalUsageError, type EvalTask } from "./tasks.js";
export {
  loadEvalKey,
  parseEnvText,
  readEnvFile,
  EvalKeyError,
  EVAL_KEY_ENV,
  EVAL_KEY_DIR,
  type LoadEvalKeyOptions,
} from "./keys.js";
export {
  EvalBudget,
  BudgetExceededError,
  EVAL_CAP_USD,
  LOCK_STALE_MS,
  estimateInputTokens,
  pessimisticCost,
  withFileLock,
  type SpendFile,
  type SpendEntry,
  type Reservation,
} from "./budget.js";
export {
  anthropicCall,
  toAnthropicBody,
  AnthropicCallError,
  ANTHROPIC_URL,
  ANTHROPIC_VERSION,
  DEFAULT_EVAL_MAX_TOKENS,
  type AnthropicCallOptions,
  type AnthropicCallResult,
} from "./anthropic.js";
export { isGrokLink, evalFreeLinks, freeArmEnv } from "./free.js";
export { redact } from "./redact.js";
