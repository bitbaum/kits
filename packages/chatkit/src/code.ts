/**
 * Code in an answer, coloured. Not a grammar of any language: comments,
 * strings, numbers, the words most languages share and a name before "(" are
 * what the eye looks for, and they are read the same way in nearly all of
 * them. So it weighs nothing, never fails on a language it does not know, and
 * is right while the code is still being written.
 */
export type CodeToken = {
  kind: "text" | "comment" | "string" | "number" | "keyword" | "name" | "added" | "removed";
  text: string;
};

const KEYWORDS = new Set(
  (
    "abstract and as assert async await begin bool boolean break byte case catch char class const constexpr continue " +
    "crate debugger declare def default defer del delete do double elif else elsif end enum except export extends extern " +
    "false final finally float fn for foreach from func function global go goto if impl implements import in inherit " +
    "instanceof int interface is lambda let local long loop match mod module move mut namespace new nil none nonlocal not " +
    "null nullptr of or override package pass private protected pub public raise readonly rec ref register require rescue " +
    "return self short signed sizeof static string struct super switch template then this throw throws trait true try type " +
    "typedef typename typeof undefined union unless unsafe unsigned until use using val var virtual void volatile when " +
    "where while with yield fi done esac echo exit set select insert update create table drop alter join left right inner " +
    "outer on group by order having limit values into primary key"
  ).split(" "),
);
/** Where a word is a keyword in capitals too. */
const ANY_CASE = /^(sql|postgres|postgresql|mysql|sqlite|plsql|basic|vb)$/i;
const HASH_COMMENTS =
  /^(sh|bash|zsh|fish|shell|console|py|python|rb|ruby|pl|perl|r|yaml|yml|toml|ini|conf|nix|make|makefile|dockerfile|elixir|ex|julia|jl|nim|tcl|cmake|powershell|ps1|graphql|hcl|terraform|tf)$/i;
const DASH_COMMENTS = /^(sql|postgres|postgresql|mysql|sqlite|plsql|lua|haskell|hs|elm|ada|vhdl)$/i;
const SLASH_COMMENTS =
  /^(sh|bash|zsh|fish|shell|console|py|python|rb|ruby|yaml|yml|toml|ini|lua|haskell|hs|elm|sql)$/i;
const MARKUP = /^(html|xml|svg|vue|svelte|astro)$/i;
const PLAIN = /^(text|txt|plain|plaintext|log|output|markdown|md|csv|tsv)$/i;
/** Longer than this it is a file, not an example: shown as it is. */
const MOST = 40_000;

/** The pieces of `code`, in order; joined they are the code again, letter for letter. */
export function codeTokens(code: string, lang = ""): CodeToken[] {
  if (!code) return [];
  if (PLAIN.test(lang) || code.length > MOST) return [{ kind: "text", text: code }];
  if (/^(diff|patch)$/i.test(lang)) {
    return code.split(/(?<=\n)/).map((line) => ({
      kind: /^\+(?!\+\+ )/.test(line) ? "added" : /^-(?!-- )/.test(line) ? "removed" : "text",
      text: line,
    }));
  }
  const comments = [
    MARKUP.test(lang) ? "<!--[\\s\\S]*?(?:-->|$)" : "/\\*[\\s\\S]*?(?:\\*/|$)",
    ...(SLASH_COMMENTS.test(lang) || MARKUP.test(lang) || /^(css)$/i.test(lang)
      ? []
      : ["(?<![:\\w])//[^\\n]*"]),
    ...(HASH_COMMENTS.test(lang) || !lang ? ["(?<![^\\s;])#(?!\\w+;)[^\\n]*"] : []),
    ...(DASH_COMMENTS.test(lang) ? ["--[^\\n]*"] : []),
  ].join("|");
  const re = new RegExp(
    `(?<comment>${comments})` +
      // Three quotes, a template, then one line: a quote left open ends with its line.
      '|(?<string>"""[\\s\\S]*?(?:"""|$)|`(?:\\\\[\\s\\S]|[^`\\\\])*(?:`|$)' +
      "|\"(?:\\\\.|[^\"\\\\\\n])*\"?|(?<![\\p{L}\\p{N}])'(?:\\\\.|[^'\\\\\\n])*'?)" +
      "|(?<number>(?<![\\p{L}\\p{N}_])(?:0[xob][\\da-f_]+|\\d[\\d_]*(?:\\.\\d+)?(?:e[+-]?\\d+)?))" +
      "|(?<word>[\\p{L}_$][\\p{L}\\p{N}_$]*)",
    "giu",
  );
  const out: CodeToken[] = [];
  const push = (kind: CodeToken["kind"], text: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else if (text) out.push({ kind, text });
  };
  let at = 0;
  for (const m of code.matchAll(re)) {
    push("text", code.slice(at, m.index));
    at = m.index + m[0].length;
    const g = m.groups!;
    if (g.comment) push("comment", m[0]);
    else if (g.string) push("string", m[0]);
    else if (g.number) push("number", m[0]);
    else {
      const word = ANY_CASE.test(lang) ? m[0].toLowerCase() : m[0];
      const known =
        KEYWORDS.has(word) || (lang.startsWith("py") && /^(True|False|None)$/.test(word));
      push(
        known && !MARKUP.test(lang)
          ? "keyword"
          : /^\s?\(/.test(code.slice(at, at + 2))
            ? "name"
            : "text",
        m[0],
      );
    }
  }
  push("text", code.slice(at));
  return out;
}

const NAMES: Record<string, string> = {
  js: "JavaScript",
  javascript: "JavaScript",
  jsx: "JSX",
  ts: "TypeScript",
  typescript: "TypeScript",
  tsx: "TSX",
  py: "Python",
  python: "Python",
  rb: "Ruby",
  ruby: "Ruby",
  rs: "Rust",
  rust: "Rust",
  go: "Go",
  java: "Java",
  kt: "Kotlin",
  kotlin: "Kotlin",
  swift: "Swift",
  c: "C",
  cpp: "C++",
  "c++": "C++",
  cs: "C#",
  csharp: "C#",
  php: "PHP",
  sh: "Shell",
  bash: "Bash",
  zsh: "Zsh",
  shell: "Shell",
  console: "Terminal",
  powershell: "PowerShell",
  sql: "SQL",
  html: "HTML",
  css: "CSS",
  scss: "SCSS",
  xml: "XML",
  svg: "SVG",
  json: "JSON",
  yaml: "YAML",
  yml: "YAML",
  toml: "TOML",
  ini: "INI",
  nix: "Nix",
  lua: "Lua",
  r: "R",
  diff: "Diff",
  md: "Markdown",
  markdown: "Markdown",
  tex: "LaTeX",
  latex: "LaTeX",
  glsl: "GLSL",
  dockerfile: "Dockerfile",
  graphql: "GraphQL",
  haskell: "Haskell",
};
/** "ts" as people call it: "TypeScript". An unknown one stays as it was written. */
export function languageName(lang: string): string {
  const id = lang.trim().split(/[\s{:]/)[0] ?? "";
  return NAMES[id.toLowerCase()] ?? id;
}
