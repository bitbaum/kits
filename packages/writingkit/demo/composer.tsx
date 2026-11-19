// The fixture behind demo/composer.html and test/browser.mjs: the composer the
// way an app mounts it, with stub transports so the checks are deterministic.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ArticleComposer, PileComposer, type PileResult } from "../src/react/index.js";
import { ArticleChart } from "../src/react/ArticleChart.js";

const params = new URLSearchParams(location.search);
const signedIn = params.get("anon") === null;
const published: unknown[] = [];
(window as unknown as { published: unknown[] }).published = published;

/**
 * AI-first: the pile, then the composed article opens in ArticleComposer.
 * The stub compose echoes what it got so the browser test can see it.
 */
function PileFixture() {
  const [article, setArticle] = useState<PileResult | null>(null);
  if (article) return <Fixture initial={article} />;
  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: 16 }}>
      <PileComposer
        voice={{ transcribeUrl: "/api/transcribe" }}
        onComposed={setArticle}
        transport={{
          uploadImage: async (file) => {
            if (/huge/.test(file.name)) throw new Error("the picture is over 10 MB. Use a smaller one.");
            return { src: `https://example.org/${file.name}` };
          },
          compose: async (items) => {
            await new Promise((r) => setTimeout(r, 60));
            const text = items.find((i) => i.kind === "text");
            if (text && "text" in text && /fail/.test(text.text))
              return { problem: "No model answered. Try again in a moment." };
            return {
              title: "Composed title",
              body: `Composed from ${items.length} item(s): ${items.map((i) => i.kind).join(", ")}`,
            };
          },
        }}
      />
    </div>
  );
}

function Fixture({ initial }: { initial?: { title: string; body: string } }) {
  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: 16 }}>
      <ArticleComposer
        initial={initial}
        draftKey={initial ? "demo:draft:pile:u1" : "demo:draft:new:u1"}
        anonymousDraftKey="demo:draft:new:anon"
        signedIn={signedIn}
        signInHref="/sign-in"
        authorName="Ana"
        renderChart={(chart) => <ArticleChart chart={chart} />}
        voice={{ transcribeUrl: "/api/transcribe" }}
        photos={(pick) => (
          <button
            type="button"
            className="wk-btn"
            onClick={() =>
              pick({
                alt: "A dam",
                src: "https://example.org/dam.jpg",
                credit: "Ann",
                license: "CC BY",
              })
            }
          >
            Use the dam photo
          </button>
        )}
        extraActions={
          <a className="wk-btn" href="/cancel">
            Cancel
          </a>
        }
        transport={{
          assist: async (req) => {
            await new Promise((r) => setTimeout(r, 60));
            if (/fail/i.test(req.instruction)) return null;
            if (req.mode === "draft")
              return {
                title: "Drafted title",
                body: `Drafted from: ${req.instruction}`,
              };
            return {
              title: `${req.title} (new)`,
              body: `${req.body} [${req.instruction}]`,
            };
          },
          publish: async (status, content) => {
            if (/boom/.test(content.body)) throw new Error("offline");
            if (/short/.test(content.body))
              return { problems: ["The article is too short."] };
            published.push({ status, ...content });
          },
        }}
      />
    </div>
  );
}

createRoot(document.getElementById("composer-fixture")!).render(
  params.has("pile") ? <PileFixture /> : <Fixture />,
);
