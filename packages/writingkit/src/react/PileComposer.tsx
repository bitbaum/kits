"use client";

import { useMemo, useRef, useState, type ClipboardEvent } from "react";
import { DictationField, type ComposerVoice } from "@bitbaum/chatkit/react";

import { COMPOSE_LIMITS, splitPile, type FailedSource, type PileItem } from "../compose.js";

/**
 * AI-first writing: the writer throws everything in — typed or spoken thoughts,
 * a pasted chat, links, documents, pictures — and asks for the article. No
 * title first, no clicking through tools. The model call, the link reader and
 * the picture store belong to the app (`transport`); the pile, its checks and
 * the one primary action belong here, so every product writes the same way.
 *
 * The result goes to the app (`onComposed`), which opens it in
 * `ArticleComposer` for changes, previews and publishing.
 */

export interface PileResult {
  title: string;
  excerpt?: string;
  body: string;
  /** Links that could not be read, with why. */
  failed?: FailedSource[];
}

export interface PileTransport {
  /** Compose the article; resolve `{ problem }` to say what to do instead. */
  compose: (
    items: PileItem[],
    options: { signal: AbortSignal },
  ) => Promise<PileResult | { problem: string }>;
  /**
   * Store a picture; resolve its served address. Throw an Error whose message
   * says why (too large, wrong format) and it is shown to the writer.
   * Omit to accept no pictures.
   */
  uploadImage?: (file: File) => Promise<{ src: string; description?: string } | null>;
  /** Text of a PDF or other document the browser cannot read itself. */
  extractText?: (file: File) => Promise<string | null>;
}

export interface PileLabels {
  title: string;
  help: string;
  field: string;
  placeholder: string;
  add: string;
  links: string;
  remove: string;
  write: string;
  writing: string;
  cancel: string;
  needSomething: string;
  failed: string;
  unreadable: string;
  /** A picture that could not be stored, when the app gave no reason. */
  uploadFailed: string;
  tooMany: string;
}

export const DEFAULT_PILE_LABELS: PileLabels = {
  title: "Write with AI",
  help: "Throw in everything: thoughts, a pasted chat, links, documents, pictures. Speak if that is easier. The article is written for you; change what you like after.",
  field: "Your material",
  placeholder: "Type, paste or speak. Links are read.",
  add: "Add pictures or files",
  links: "Links to read",
  remove: "Remove",
  write: "Write the article",
  writing: "Writing your article…",
  cancel: "Cancel",
  needSomething: "Add some thoughts, links, documents or pictures first.",
  failed: "Something went wrong while writing. Your material is still here: try again.",
  unreadable:
    "could not be read here. Paste its text into the box instead, or attach it as a PDF.",
  uploadFailed: "could not be added. Try it again, or use a JPEG or PNG under 10 MB.",
  tooMany: "Only the first links are read; paste the text of the rest.",
};

type Attachment =
  | { id: number; kind: "image"; name: string; src: string; description?: string }
  | { id: number; kind: "document"; name: string; text: string };

const TEXT_TYPES = /^(text\/|application\/(json|xml|markdown))/;

export interface PileComposerProps {
  transport: PileTransport;
  onComposed: (result: PileResult) => void;
  /** The microphone; `false` hides it. */
  voice?: ComposerVoice | false;
  labels?: Partial<PileLabels>;
}

export function PileComposer({
  transport,
  onComposed,
  voice = {},
  labels: custom,
}: PileComposerProps) {
  const labels = { ...DEFAULT_PILE_LABELS, ...custom };
  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const { urls, skippedUrls } = useMemo(() => splitPile(text), [text]);
  const accepts = [transport.uploadImage ? "image/*" : "", ".txt,.md,.csv,.json", transport.extractText ? ".pdf,application/pdf" : ""]
    .filter(Boolean)
    .join(",");

  async function addFiles(files: Iterable<File>) {
    setProblem(null);
    for (const file of files) {
      const id = nextId.current++;
      try {
        if (file.type.startsWith("image/") && transport.uploadImage) {
          const stored = await transport.uploadImage(file);
          if (!stored) throw new Error();
          setAttachments((a) => [...a, { id, kind: "image", name: file.name, ...stored }]);
        } else if (TEXT_TYPES.test(file.type) || /\.(txt|md|csv|json)$/i.test(file.name)) {
          setAttachments((a) => [...a, { id, kind: "document", name: file.name, text: "" }]);
          const content = await file.text();
          setAttachments((a) => a.map((x) => (x.id === id ? { ...x, text: content } : x)));
        } else if (transport.extractText) {
          const content = await transport.extractText(file);
          if (!content?.trim()) throw new Error();
          setAttachments((a) => [...a, { id, kind: "document", name: file.name, text: content }]);
        } else throw new Error();
      } catch (error) {
        setAttachments((a) => a.filter((x) => x.id !== id));
        const isImage = file.type.startsWith("image/") && transport.uploadImage;
        // The app's own reason (size, format) is the actionable one; ours is the fallback.
        const reason = error instanceof Error && error.message ? error.message : null;
        setProblem(
          isImage
            ? reason
              ? `${file.name}: ${reason}`
              : `${file.name} ${labels.uploadFailed}`
            : `${file.name} ${labels.unreadable}`,
        );
      }
    }
  }

  function onPaste(event: ClipboardEvent) {
    const files = [...event.clipboardData.files];
    if (files.length) {
      event.preventDefault();
      void addFiles(files);
    }
  }

  async function write() {
    const items: PileItem[] = [
      ...(text.trim() ? [{ kind: "text" as const, text }] : []),
      ...attachments.map((a): PileItem =>
        a.kind === "image"
          ? { kind: "image", src: a.src, description: a.description }
          : { kind: "document", name: a.name, text: a.text },
      ),
    ];
    if (!items.length) {
      setProblem(labels.needSomething);
      return;
    }
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setProblem(null);
    try {
      const result = await transport.compose(items, { signal: c.signal });
      if (c.signal.aborted) return;
      if ("problem" in result) setProblem(result.problem);
      else onComposed(result);
    } catch {
      if (!c.signal.aborted) setProblem(labels.failed);
    } finally {
      if (controller.current === c) {
        controller.current = null;
        setBusy(false);
      }
    }
  }

  function cancel() {
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
  }

  return (
    <div className="wk-composer wk-pile" onPaste={onPaste}>
      <div className="wk-panel">
        <h2 className="wk-panel-title">{labels.title}</h2>
        <p className="wk-meta">{labels.help}</p>
        <DictationField
          label={labels.field}
          className="wk-body"
          value={text}
          onValueChange={setText}
          rows={10}
          maxLength={COMPOSE_LIMITS.pile}
          placeholder={labels.placeholder}
          voice={voice}
          disabled={busy}
        />
        {urls.length > 0 && (
          <div className="wk-pile-group">
            <p className="wk-meta">{labels.links}</p>
            <ul className="wk-chips">
              {urls.map((u) => (
                <li key={u} className="wk-chip">
                  <span className="wk-chip-name">{u.replace(/^https?:\/\/(www\.)?/, "")}</span>
                </li>
              ))}
            </ul>
            {skippedUrls.length > 0 && <p className="wk-meta">{labels.tooMany}</p>}
          </div>
        )}
        {attachments.length > 0 && (
          <ul className="wk-chips">
            {attachments.map((a) => (
              <li key={a.id} className="wk-chip">
                {a.kind === "image" && <img src={a.src} alt="" className="wk-chip-thumb" />}
                <span className="wk-chip-name">{a.name}</span>
                <button
                  type="button"
                  className="wk-tool"
                  aria-label={`${labels.remove} ${a.name}`}
                  disabled={busy}
                  onClick={() => setAttachments((x) => x.filter((y) => y.id !== a.id))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          ref={fileInput}
          type="file"
          multiple
          accept={accepts}
          className="wk-sr"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void addFiles([...(e.currentTarget.files ?? [])]);
            e.currentTarget.value = "";
          }}
        />
        <button
          type="button"
          className="wk-btn"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
        >
          {labels.add}
        </button>
        {problem && (
          <p className="wk-problems" role="alert">
            {problem}
          </p>
        )}
        <div className="wk-actions-row">
          {busy ? (
            <>
              <p className="wk-meta" role="status">
                {labels.writing}
              </p>
              <button type="button" className="wk-btn" onClick={cancel}>
                {labels.cancel}
              </button>
            </>
          ) : (
            <button type="button" className="wk-btn wk-btn-primary wk-btn-wide" onClick={() => void write()}>
              {labels.write}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
