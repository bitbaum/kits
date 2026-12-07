/** The eval task file: JSONL, one task per line. */
import { readFileSync } from "node:fs";

import type { ChatMessage } from "../complete.js";

export interface EvalTask {
  /** Folder name too: `[A-Za-z0-9._-]+`, not starting with `_` or `.`. */
  id: string;
  /** Handed to the target adapter untouched. */
  input?: unknown;
  /** With no target: sent as the one user message (with `system`, when given). */
  prompt?: string;
  system?: string;
  /** With no target: sent as is. Wins over `prompt`. */
  messages?: ChatMessage[];
  maxTokens?: number;
  lang?: string;
  meta?: unknown;
}

export class EvalUsageError extends Error {
  override name = "EvalUsageError";
}

export const TASK_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Parse JSONL task text. Throws `EvalUsageError` naming the line on bad JSON, a missing, invalid or duplicate id. */
export function parseTasks(text: string, source = "tasks"): EvalTask[] {
  const tasks: EvalTask[] = [];
  const seen = new Set<string>();
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const where = `${source}:${i + 1}`;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new EvalUsageError(`${where}: not valid JSON`);
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new EvalUsageError(`${where}: each line must be a JSON object`);
    }
    const task = value as EvalTask;
    if (typeof task.id !== "string" || !task.id) {
      throw new EvalUsageError(`${where}: missing "id"`);
    }
    if (!TASK_ID.test(task.id) || task.id === "KEY.json" || task.id === "spend.json") {
      throw new EvalUsageError(
        `${where}: id ${JSON.stringify(task.id)} must match [A-Za-z0-9._-]+ and start with a letter or digit (it names a folder)`,
      );
    }
    if (seen.has(task.id)) throw new EvalUsageError(`${where}: duplicate id ${task.id}`);
    if (task.messages !== undefined && !Array.isArray(task.messages)) {
      throw new EvalUsageError(`${where}: "messages" must be an array`);
    }
    if (
      task.maxTokens !== undefined &&
      (!Number.isInteger(task.maxTokens) || (task.maxTokens as number) <= 0)
    ) {
      throw new EvalUsageError(`${where}: "maxTokens" must be a positive integer`);
    }
    seen.add(task.id);
    tasks.push(task);
  });
  if (tasks.length === 0) throw new EvalUsageError(`${source}: no tasks`);
  return tasks;
}

export function loadTasks(path: string): EvalTask[] {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new EvalUsageError(`cannot read task file ${path}`);
  }
  return parseTasks(text, path);
}

/** The messages a task sends when there is no target adapter. */
export function taskMessages(task: EvalTask): ChatMessage[] {
  if (task.messages?.length) return task.messages;
  if (typeof task.prompt === "string") {
    return [
      ...(task.system ? [{ role: "system" as const, content: task.system }] : []),
      { role: "user" as const, content: task.prompt },
    ];
  }
  throw new EvalUsageError(
    `task ${task.id}: with no --target it needs "messages" or "prompt"`,
  );
}
