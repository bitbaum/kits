// The fixture behind demo/field.html and test/browser-field.mjs: DictationField
// (one line and many, with writing help) and CommentThread, the way an app
// would mount them. The "model" is a stub so the test is deterministic.
import { StrictMode, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Controller, useForm } from "react-hook-form";
import {
  CommentThread,
  DictationField,
  useAttachments,
  type CommentItem,
  type DictationFieldHandle,
} from "../src/react/index.js";
import type { Attachment } from "../src/index.js";
import { applyHostileHost } from "./hostile-host.js";

// `?host=hostile`: the fields inside a product's own base styles.
applyHostileHost();

const SEED: CommentItem[] = [
  { id: "c1", author: "Ana", body: "First!", createdAt: "2026-11-05T10:00:00Z" },
  {
    id: "c2",
    author: "Ben",
    body: "A longer one\nwith a break.",
    createdAt: "2026-11-05T11:30:00Z",
  },
];

function Fixture() {
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  let n = 100;
  return (
    <div style={{ display: "grid", gap: 24, maxWidth: 640, margin: "0 auto", padding: 16 }}>
      <DictationField
        label="Title"
        value={title}
        onValueChange={setTitle}
        multiline={false}
        placeholder="Say it in one line"
        voice={{ transcribeUrl: "/api/transcribe" }}
      />
      <DictationField
        label="Note"
        value={note}
        onValueChange={setNote}
        placeholder="Write, or press the microphone"
        voice={{ transcribeUrl: "/api/transcribe" }}
        hint={<span data-testid="count">{note.length} characters</span>}
        improve={{
          suggestions: ["Make it tighter", "Fix the grammar"],
          run: async (text, instruction) => {
            await new Promise((r) => setTimeout(r, 60));
            if (/fail/i.test(instruction)) return null;
            return `${text} [${instruction}]`;
          },
        }}
      />
      <CommentThread
        comments={SEED}
        viewer={{ name: "Cy" }}
        voice={{ transcribeUrl: "/api/transcribe" }}
        canRemove={(c) => c.author === "Cy"}
        transport={{
          post: async (text) => {
            if (text.includes("boom")) throw new Error("refused");
            return {
              id: `c${n++}`,
              author: "Cy",
              body: text,
              createdAt: new Date("2026-11-05T12:00:00Z"),
            };
          },
          remove: async (id) => {
            if (id === "c-never") throw new Error("refused");
          },
        }}
      />
      <CommentThread
        comments={[]}
        viewer={null}
        signInHref="/sign-in"
        transport={{ post: async () => SEED[0]! }}
      />
    </div>
  );
}

// The form fixture behind demo/field-form.html: DictationField the way a form
// uses it — an inline editor that saves on blur and submits on Cmd/Ctrl+Enter,
// a one-line title with a name and an error, inside a native <form>. Every
// callback writes to window.__log so the browser test can count them.
declare global {
  interface Window {
    __log: string[];
    __suppressEnter?: boolean;
  }
}
window.__log = [];
const log = (entry: string) => window.__log.push(entry);

function FormFixture() {
  const [note, setNote] = useState("");
  const [title, setTitle] = useState("");
  const [tried, setTried] = useState(false);
  return (
    <div style={{ display: "grid", gap: 24, maxWidth: 640, margin: "0 auto", padding: 16 }}>
      <DictationField
        label="Note"
        id="note"
        value={note}
        onValueChange={setNote}
        voice={{ transcribeUrl: "/api/transcribe" }}
        improve={{
          suggestions: ["Make it tighter"],
          run: async (t, what) => {
            // "slow": longer than a press explains a lost focus (field-focus.ts).
            if (/slow/.test(what)) await new Promise((r) => setTimeout(r, 1500));
            return /slow/.test(what) ? `${t} [${what}]` : t;
          },
        }}
        onFocus={() => log("focus:note")}
        onBlur={() => log(`blur:note:${note}`)}
        onSubmit={() => log(`submit:note:${note}`)}
        onKeyDown={(e) => {
          if (e.key === "Escape") log("cancel:note");
          if (window.__suppressEnter && e.key === "Enter") e.preventDefault();
        }}
      />
      <form
        id="native"
        onSubmit={(e) => {
          e.preventDefault();
          log("native-submit");
        }}
      >
        <DictationField
          label="Title"
          id="title"
          name="title"
          multiline={false}
          value={title}
          onValueChange={setTitle}
          voice={{ transcribeUrl: "/api/transcribe" }}
          hint="One line, said or typed."
          error={tried && !title.trim() ? "A title is needed before this can be saved." : null}
          onSubmit={() => {
            setTried(true);
            log(`submit:title:${title}`);
          }}
          inputProps={{ autoComplete: "off", "data-testid": "title" }}
        />
      </form>
      <button type="button" id="elsewhere" style={{ minHeight: 44 }}>
        Elsewhere
      </button>
    </div>
  );
}

// The attach fixture behind demo/field-attach.html: a quick-add line (a to-do
// "Add a task") and a note, each with the paperclip, the way an app adds it —
// the app owns the staged files (`useAttachments`), sends them with its own
// submit and clears them after. What was "sent" lands in window.__added.
declare global {
  interface Window {
    __added: { text: string; files: Attachment[] }[];
    __handled: string[];
  }
}
window.__added = [];
window.__handled = [];

function AttachFixture() {
  const [task, setTask] = useState("");
  const [note, setNote] = useState("");
  const files = useAttachments();
  const noteFiles = useAttachments();
  // The composer's controls on a field (0.43): a handle to fill and submit it
  // from outside, and the app's own rows in the paperclip's sheet.
  const handle = useRef<DictationFieldHandle>(null);
  const [handled, setHandled] = useState("");
  const [picked, setPicked] = useState("");
  const add = () => {
    window.__added.push({ text: task, files: files.toWire() });
    setTask("");
    files.clear();
  };
  return (
    <div style={{ display: "grid", gap: 24, maxWidth: 640, margin: "0 auto", padding: 16 }}>
      <DictationField
        id="task"
        label="Add a task"
        value={task}
        onValueChange={setTask}
        multiline={false}
        voice={{ transcribeUrl: "/api/transcribe" }}
        attach
        attachments={files}
        onSubmit={add}
      />
      <button type="button" id="add" onClick={add} style={{ minHeight: 44 }}>
        Add
      </button>
      <DictationField
        id="attach-note"
        label="Note"
        value={note}
        onValueChange={setNote}
        voice={{ transcribeUrl: "/api/transcribe" }}
        attach={{ maxFiles: 2 }}
        attachments={noteFiles}
      />
      <DictationField
        id="handled"
        label="Handled"
        value={handled}
        onValueChange={setHandled}
        multiline={false}
        voice={{ transcribeUrl: "/api/transcribe" }}
        attachExtras={[{ id: "saved", label: "A saved note", onPick: () => setPicked("saved") }]}
        handleRef={handle}
        onSubmit={() => window.__handled.push(handled)}
      />
      <p id="picked">{picked}</p>
      <div style={{ display: "flex", gap: 8 }}>
        <button
          type="button"
          id="fill"
          onClick={() => handle.current?.setText("Filled from outside")}
          style={{ minHeight: 44 }}
        >
          Fill
        </button>
        <button
          type="button"
          id="press"
          onClick={() => void handle.current?.submit()}
          style={{ minHeight: 44 }}
        >
          Submit
        </button>
      </div>
      <DictationField
        id="plain"
        label="Plain"
        value=""
        onValueChange={() => {}}
        voice={{ transcribeUrl: "/api/transcribe" }}
      />
    </div>
  );
}

// The fixture behind demo/field-uncontrolled.html: the field with no state in
// the app. A native <form> that posts `defaultValue` + what was typed or said
// (FormData lands in window.__posted) and resets; and react-hook-form, both
// `{...register()}` and a `Controller`, whose submitted values land in
// window.__rhf.
declare global {
  interface Window {
    __posted: Record<string, string>[];
    __rhf: Record<string, string>[];
    __rhfBlurred: string[];
  }
}
window.__posted = [];
window.__rhf = [];
window.__rhfBlurred = [];

function UncontrolledFixture() {
  const { register, control, handleSubmit, reset, formState } = useForm({
    defaultValues: { bio: "Hello", summary: "Short" },
    mode: "onBlur",
  });
  const bio = register("bio", {
    required: "A bio is needed.",
    onBlur: () => window.__rhfBlurred.push("bio"),
  });
  return (
    <div style={{ display: "grid", gap: 24, maxWidth: 640, margin: "0 auto", padding: 16 }}>
      <form
        id="plain"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          window.__posted.push(Object.fromEntries([...data].map(([k, v]) => [k, String(v)])));
        }}
      >
        <DictationField
          label="Story"
          id="story"
          name="story"
          defaultValue="Once"
          voice={{ transcribeUrl: "/api/transcribe" }}
        />
        <button type="submit" id="plain-post" style={{ minHeight: 44 }}>
          Post
        </button>
        <button type="reset" id="plain-reset" style={{ minHeight: 44 }}>
          Reset
        </button>
      </form>
      <form id="rhf" onSubmit={handleSubmit((values) => window.__rhf.push({ ...values }))}>
        <DictationField
          label="Bio"
          id="bio"
          {...bio}
          error={formState.errors.bio?.message}
          voice={{ transcribeUrl: "/api/transcribe" }}
        />
        <Controller
          name="summary"
          control={control}
          render={({ field }) => (
            <DictationField
              label="Summary"
              id="summary"
              multiline={false}
              {...field}
              voice={{ transcribeUrl: "/api/transcribe" }}
            />
          )}
        />
        <button type="submit" id="rhf-save" style={{ minHeight: 44 }}>
          Save
        </button>
        <button type="button" id="rhf-reset" style={{ minHeight: 44 }} onClick={() => reset()}>
          Reset
        </button>
      </form>
    </div>
  );
}

export function mountFieldFixture() {
  const uncontrolled = document.getElementById("uncontrolled-fixture");
  if (uncontrolled)
    createRoot(uncontrolled).render(
      <StrictMode>
        <UncontrolledFixture />
      </StrictMode>,
    );
  const attach = document.getElementById("attach-fixture");
  if (attach) createRoot(attach).render(<AttachFixture />);
  const el = document.getElementById("field-fixture");
  if (el) createRoot(el).render(<Fixture />);
  const form = document.getElementById("form-fixture");
  // Strict Mode on purpose: the document listeners must clean up, and a held
  // blur must not be reported twice. field-form.html loads the development
  // bundle (demo-dev.js), where Strict Mode actually runs effects twice.
  if (form)
    createRoot(form).render(
      <StrictMode>
        <FormFixture />
      </StrictMode>,
    );
}
