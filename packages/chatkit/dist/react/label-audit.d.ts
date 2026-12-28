/** Every part of the chat that has words, and the words it says by default. */
export declare const CHAT_LABEL_DEFAULTS: {
    readonly thread: import("./Thread.js").ThreadLabels;
    readonly app: import("./ChatApp.js").ChatAppLabels;
    readonly composer: import("./Composer.js").ComposerLabels;
    readonly field: import("./DictationField.js").DictationFieldLabels;
    readonly comments: import("./CommentThread.js").CommentThreadLabels;
    readonly answerActions: import("./AnswerActions.js").AnswerActionsLabels;
    readonly codeBlock: import("./CodeBlock.js").CodeBlockLabels;
    readonly attachMenu: import("./AttachMenu.js").AttachMenuLabels;
    readonly voiceMode: import("./VoiceMode.js").VoiceModeLabels;
    readonly liveVoice: import("./LiveVoice.js").LiveVoiceLabels;
    readonly modelSheet: import("./ModelSheet.js").ModelSheetLabels;
};
export type ChatLabelPart = keyof typeof CHAT_LABEL_DEFAULTS;
export type LabelGaps = Partial<Record<ChatLabelPart, string[]>>;
/**
 * For each part a product gives labels for: the labels it does not give
 * (`missing`), and the entries of `notShown` that are given or gone
 * (`stale`). Only parts with a finding appear, so both are `{}` when all is
 * well. A part the product does not use is simply left out of `given`.
 */
export declare function untranslatedLabels(given: Partial<Record<ChatLabelPart, object>>, notShown?: Partial<Record<ChatLabelPart, readonly string[]>>): {
    missing: LabelGaps;
    stale: LabelGaps;
};
//# sourceMappingURL=label-audit.d.ts.map