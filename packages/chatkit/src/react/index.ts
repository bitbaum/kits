/**
 * @bitbaum/chatkit/react — the chat every product uses.
 *
 *   import { Composer, ChatThread, ChatStarters } from "@bitbaum/chatkit/react";
 *   import "@bitbaum/chatkit/styles.css";
 *
 * Behaviour is fixed here and identical everywhere; the look follows the
 * app's tokens through `--ck-*` variables (see styles.css).
 */
export { Composer, DEFAULT_COMPOSER_LABELS } from "./Composer.js";
export type {
  ComposerProps,
  ComposerLabels,
  ComposerLabelOverrides,
  ComposerVoice,
  ComposerHandle,
} from "./Composer.js";
export {
  ChatThread,
  ChatMessage,
  ChatReplies,
  ChatStarters,
  starterParts,
  ThinkingRow,
  ThreadDivider,
  formatThinkingDuration,
  DEFAULT_THREAD_LABELS,
} from "./Thread.js";
export type {
  ChatMessageData,
  ChatFailure,
  ChatFailureAction,
  AnotherAnswer,
  FooterInfo,
  MessageChip,
  ChatSpeaker,
  LiveTurn,
  Starter,
  Thinking,
  ThinkingStep,
  ThreadLabels,
} from "./Thread.js";
export { DictationField, DEFAULT_DICTATION_FIELD_LABELS } from "./DictationField.js";
export type {
  DictationFieldProps,
  DictationFieldLabels,
  DictationFieldInputProps,
  DictationFieldHandle,
  DictationFieldElement,
  DictationFieldEvent,
  ImproveRun,
} from "./DictationField.js";
export {
  CommentThread,
  CommentRefused,
  commentFailure,
  DEFAULT_COMMENT_THREAD_LABELS,
} from "./CommentThread.js";
export type {
  CommentItem,
  CommentTransport,
  CommentThreadProps,
  CommentThreadLabels,
} from "./CommentThread.js";
export { ChatScreen } from "./Screen.js";
export { Markdown, SourcesRow, defaultRenderLink, defaultRenderCitation } from "./Markdown.js";
export { CodeBlock, DEFAULT_CODE_BLOCK_LABELS } from "./CodeBlock.js";
export type { CodeBlockLabels } from "./CodeBlock.js";
export { AnswerActions, DEFAULT_ANSWER_ACTIONS_LABELS } from "./AnswerActions.js";
export type { AnswerActionsLabels } from "./AnswerActions.js";
export { useSpeech } from "./use-speech.js";
export { useVoiceMode } from "./use-voice-mode.js";
export type { UseVoiceModeOptions, VoiceModeController } from "./use-voice-mode.js";
export { VoiceMode, DEFAULT_VOICE_MODE_LABELS } from "./VoiceMode.js";
export type { VoiceModeProps, VoiceModeLabels } from "./VoiceMode.js";
export { useLiveVoice, LiveVoiceUnavailable } from "./use-live-voice.js";
export type { UseLiveVoiceOptions, LiveVoiceController } from "./use-live-voice.js";
export { LiveVoice, DEFAULT_LIVE_VOICE_LABELS } from "./LiveVoice.js";
export type { LiveVoiceProps, LiveVoiceLabels } from "./LiveVoice.js";
export type { SpeechController } from "./use-speech.js";
export { Sheet, prefersSheet } from "./Sheet.js";
export { ChatCorner, CORNER_PANEL_QUERY } from "./ChatCorner.js";
export type { ChatCornerProps } from "./ChatCorner.js";
export { ModelSheet, ModelPicker, ModelChip, DEFAULT_MODEL_SHEET_LABELS } from "./ModelSheet.js";
export { AiMarket, DEFAULT_AI_MARKET_LABELS, moneyWords, smallMoney } from "./AiMarket.js";
export type {
  AiMarketLabels,
  AiMarketProps,
  MarketAccount,
  MarketBalance,
  MarketOffer,
} from "./AiMarket.js";
export { ProviderAppLimit } from "./ProviderAppLimit.js";
export type { ProviderAppLimitProps } from "./ProviderAppLimit.js";
export { ProviderConnections } from "./ProviderConnections.js";
export type { ProviderConnection, ProviderConnectionsProps } from "./ProviderConnections.js";
export type {
  ModelSheetLabels,
  ModelPickerProps,
  ModelFacts,
  ModelVendor,
  ModelChoice,
  ModelCheck,
  ModelPlan,
} from "./ModelSheet.js";
export {
  useModelOptions,
  modelChoiceStore,
  modelChoiceFields,
  ModelNudge,
} from "./use-model-options.js";
export type { ModelOptions, StoredModelChoice } from "./use-model-options.js";
export type { CitationMap, RenderLink, RenderCitation, RenderSources } from "./Markdown.js";
export { useDictation } from "./use-dictation.js";
export type { DictationController, DictationStatus, UseDictationOptions } from "./use-dictation.js";
export { AttachMenu, DEFAULT_ATTACH_MENU_LABELS } from "./AttachMenu.js";
export type { AttachExtra, AttachMenuLabels } from "./AttachMenu.js";
export { useAttachments, readAttachmentFile, readAttachmentFiles } from "./use-attachments.js";
export type { AttachmentsController, ReadAttachment } from "./use-attachments.js";
export { useClipboard, useStickToBottom, useViewportHeight, useAutoGrow } from "./hooks.js";
export { RichAnswerBlock, ChartTableFigure } from "./RichBlock.js";
export { RichRenderersContext, useRichRenderers } from "./renderers.js";
export type { RichRenderers } from "./renderers.js";
export { ChatApp, DEFAULT_CHAT_APP_LABELS, takeDeepLink } from "./ChatApp.js";
export {
  CHAT_LABEL_DEFAULTS,
  untranslatedLabels,
  type ChatLabelPart,
  type LabelGaps,
} from "./label-audit.js";
export type {
  ChatAppProps,
  ChatAppLabels,
  ChatAppHandle,
  ChatAppFooterInfo,
  ChatListState,
  InitialMessage,
} from "./ChatApp.js";
export { ChatHistory } from "./ChatHistory.js";
export type { ChatHistoryProps } from "./ChatHistory.js";
export {
  useChatApp,
  isTemporaryId,
  ChatTurnError,
  chatTurnFailure,
  turnFailureError,
} from "./use-chat-app.js";
export {
  ToolTimeline,
  ReasoningBlock,
  ScreenSuggestionCard,
  ApprovalCard,
  ContextMeter,
  ModelEscalationBar,
  ContextPills,
  BranchNavigator,
} from "./AgentPrimitives.js";
export {
  ScreenContextProvider,
  useScreenContext,
  useReportScreenContext,
  ChatDock,
} from "./ChatDock.js";
export type { ChatDockTurn, ChatDockReply, ChatDockProps } from "./ChatDock.js";
export type {
  ChatTransport,
  ChatTurn,
  ChatTurnResult,
  ChatAppController,
  ChatAppProblem,
  SendOptions,
  UseChatAppOptions,
} from "./use-chat-app.js";
