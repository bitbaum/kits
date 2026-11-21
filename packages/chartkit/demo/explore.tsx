// The explorer, worked in a real browser by test/browser.mjs: series toggled,
// periods narrowed, change since the first period, the numbers shown with
// every value a link. Data: GE Vernova earnings releases, as in demo.tsx.
import { createRoot } from "react-dom/client";
import { LineExplorer, type ExploreView } from "../src/explore/index.js";

const GEV = [
  ["2025-03-31", 29, 21, "000199681025000072", "1q25"],
  ["2025-06-30", 29, 25, "000199681025000132", "2q25"],
  ["2025-09-30", 33, 29, "000199681025000159", "3q25"],
  ["2025-12-31", 40, 43, "000199681026000012", "4q25"],
  ["2026-03-31", 44, 56, "000199681026000063", "1q26"],
  ["2026-06-30", 53, 63, "000199681026000147", "2q26"],
] as const;
const href = (n: string, q: string) =>
  `https://www.sec.gov/Archives/edgar/data/1996810/${n}/gevpressrelease${q}.htm`;

const views: ExploreView[] = [];
(window as unknown as { views: ExploreView[] }).views = views;

createRoot(document.getElementById("demo")!).render(
  <section>
    <h2>LineExplorer — toggle, narrow, change since</h2>
    <LineExplorer
      series={[
        {
          id: "backlog",
          label: "Gas Power equipment backlog",
          points: GEV.map(([x, y, , n, q]) => ({ x, y, href: href(n, q) })),
        },
        {
          id: "slots",
          label: "Slot reservations",
          points: GEV.map(([x, , y, n, q]) => ({ x, y, href: href(n, q) })),
        },
      ]}
      unit="GW"
      yFrom="zero"
      caption="GE Vernova Gas Power backlog and slot reservations, GW. Source: GE Vernova earnings releases."
      numbers="Show the numbers"
      texts={{
        series: "Series",
        from: "From",
        to: "To",
        mode: "Show",
        value: "Figures",
        change: "Change since {period}",
        reset: "Reset",
        lastSeries: "At least one series stays on",
      }}
      onViewChange={(v) => views.push(v)}
    />
  </section>,
);
