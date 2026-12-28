/**
 * Which of the chat's words a product has not given.
 *
 * A label a product leaves out is drawn in this package's English, in every
 * language the product speaks: «Queue a message…» stood in Heidi's German
 * chat while an answer ran (seen live 2026-12-26), and each new label of a
 * release arrives the same way. Type-checking cannot see it: every label is
 * optional, so that a release never breaks a build.
 *
 * So a translated product asks, in one test:
 *
 *     const { missing, stale } = untranslatedLabels(
 *       { thread: threadLabels(t), app: appLabels(t), composer: composerLabels(t) },
 *       { thread: ["thoughtFor", "thought"] },   // never shown here, and why
 *     );
 *     assert.deepEqual(missing, {});
 *     assert.deepEqual(stale, {});
 *
 * `missing` names what would be said in English. `stale` names an entry of
 * the not-shown list that is given after all, or that this package no longer
 * has: the list stays as short as it is true.
 */
import { DEFAULT_ANSWER_ACTIONS_LABELS } from "./AnswerActions.js";
import { DEFAULT_ATTACH_MENU_LABELS } from "./AttachMenu.js";
import { DEFAULT_CHAT_APP_LABELS } from "./ChatApp.js";
import { DEFAULT_CODE_BLOCK_LABELS } from "./CodeBlock.js";
import { DEFAULT_COMMENT_THREAD_LABELS } from "./CommentThread.js";
import { DEFAULT_COMPOSER_LABELS } from "./Composer.js";
import { DEFAULT_DICTATION_FIELD_LABELS } from "./DictationField.js";
import { DEFAULT_MODEL_SHEET_LABELS } from "./ModelSheet.js";
import { DEFAULT_THREAD_LABELS } from "./Thread.js";
import { DEFAULT_VOICE_MODE_LABELS } from "./VoiceMode.js";
import { DEFAULT_LIVE_VOICE_LABELS } from "./LiveVoice.js";

/** Every part of the chat that has words, and the words it says by default. */
export const CHAT_LABEL_DEFAULTS = {
  thread: DEFAULT_THREAD_LABELS,
  app: DEFAULT_CHAT_APP_LABELS,
  composer: DEFAULT_COMPOSER_LABELS,
  field: DEFAULT_DICTATION_FIELD_LABELS,
  comments: DEFAULT_COMMENT_THREAD_LABELS,
  answerActions: DEFAULT_ANSWER_ACTIONS_LABELS,
  codeBlock: DEFAULT_CODE_BLOCK_LABELS,
  attachMenu: DEFAULT_ATTACH_MENU_LABELS,
  voiceMode: DEFAULT_VOICE_MODE_LABELS,
  liveVoice: DEFAULT_LIVE_VOICE_LABELS,
  modelSheet: DEFAULT_MODEL_SHEET_LABELS,
} as const;

export type ChatLabelPart = keyof typeof CHAT_LABEL_DEFAULTS;

export type LabelGaps = Partial<Record<ChatLabelPart, string[]>>;

const has = (labels: object, key: string): boolean => {
  const value = (labels as Record<string, unknown>)[key];
  return value !== undefined && value !== null && value !== "";
};

/**
 * For each part a product gives labels for: the labels it does not give
 * (`missing`), and the entries of `notShown` that are given or gone
 * (`stale`). Only parts with a finding appear, so both are `{}` when all is
 * well. A part the product does not use is simply left out of `given`.
 */
export function untranslatedLabels(
  given: Partial<Record<ChatLabelPart, object>>,
  notShown: Partial<Record<ChatLabelPart, readonly string[]>> = {},
): { missing: LabelGaps; stale: LabelGaps } {
  const missing: LabelGaps = {};
  const stale: LabelGaps = {};
  for (const part of Object.keys(given) as ChatLabelPart[]) {
    const defaults = CHAT_LABEL_DEFAULTS[part];
    const ours = given[part];
    if (!defaults || !ours) continue;
    const skipped = notShown[part] ?? [];
    const gaps = Object.keys(defaults).filter((key) => !has(ours, key) && !skipped.includes(key));
    if (gaps.length > 0) missing[part] = gaps;
    const old = skipped.filter((key) => has(ours, key) || !(key in defaults));
    if (old.length > 0) stale[part] = old;
  }
  for (const part of Object.keys(notShown) as ChatLabelPart[]) {
    if (!(part in given) && (notShown[part]?.length ?? 0) > 0) stale[part] = [...notShown[part]!];
  }
  return { missing, stale };
}
