// The visual check: every chart on one page, in light and dark, drawn from
// Substrata's own data (research/series.json, research/usgs-mcs.json and
// config/substrata-events.ts, copied here with their sources so the package
// stays standalone). `pnpm run demo` builds demo/dist/; open demo/index.html.
// test/browser.mjs opens it at 320, 390 and 1280 and runs the audit.
import { createRoot } from "react-dom/client";
import {
  BarChart,
  ColumnChart,
  DoughnutChart,
  LineChart,
  Meter,
  RaceChart,
  ShareBars,
  Sparkline,
  StatTiles,
  Timeline,
} from "../src/react/index.js";

// GE Vernova quarterly earnings releases (SEC 8-K Ex.99), read by Substrata:
// period, backlog GW, slot reservations GW, filing, quarter.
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

const backlog = GEV.map(([x, y, , n, q]) => ({ x, y, href: href(n, q) }));
const slots = GEV.map(([x, , y, n, q]) => ({ x, y, href: href(n, q) }));

// USGS Mineral Commodity Summaries 2026, gallium: world low-purity
// production, kilograms of gallium content. 2025 estimated.
const GALLIUM = [
  {
    label: "China",
    value: 900000,
    share: 0.99,
    href: "https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-gallium.pdf",
    estimated: true,
  },
  { label: "Russia", value: 6000, share: 0.0067, estimated: true },
  { label: "Japan", value: 3000, share: 0.0033, estimated: true },
  {
    label: "United States",
    value: 0,
    share: 0,
    note: "No primary production; recovery from scrap only.",
  },
  { label: "Other countries", value: null, share: 0 },
];

// Events on Substrata's bottlenecks (config/substrata-events.ts).
const EVENTS = [
  {
    date: "2025-12-03",
    label: "Coherent adds 300 mm capability to its silicon carbide platform.",
    tone: "up",
    kind: "capacity",
  },
  {
    date: "2026-03-27",
    label: "The European Commission opens a safeguard investigation into GOES imports.",
    tone: "down",
    kind: "policy",
  },
  {
    date: "2026-04-15",
    label: "Samsung weighs moving legacy memory packaging to Vietnam.",
    tone: "up",
    kind: "capacity",
  },
  {
    date: "2026-06-30",
    label: "The Quartz Corp restructures its US operations.",
    tone: "neutral",
    kind: "filing",
  },
  {
    date: "2026-07-17",
    label: "SK Siltron is liquidating SK Siltron CSS, its US silicon carbide wafer subsidiary.",
    tone: "down",
    kind: "capacity",
  },
  {
    date: "2026-07-28",
    label: "Shanghai Electric wins its first overseas heavy-duty gas turbine order.",
    tone: "up",
    kind: "milestone",
  },
  {
    date: "2026-08-27",
    label: "Tokuyama opens a polysilicon factory in Vietnam.",
    tone: "up",
    kind: "capacity",
  },
  {
    date: "2026-09-05",
    label: "Wacker's 600-worker Charleston polysilicon plant may close.",
    tone: "down",
    kind: "capacity",
  },
  {
    date: "2026-09-10",
    label: "The EU adds ALD equipment for molybdenum and ruthenium to its dual-use list.",
    tone: "down",
    kind: "policy",
  },
  {
    date: "2026-09-14",
    label: "Samsung's HBM4 passes Nvidia qualification.",
    tone: "up",
    kind: "milestone",
  },
] as const;

// Illustrative only, not a quote: a year of weekday closes from a fixed
// sequence, so the dense chart is the same on every run.
const CLOSES = (() => {
  const out: { x: string; y: number }[] = [];
  let y = 120;
  for (let d = Date.UTC(2025, 9, 27), i = 0; d <= Date.UTC(2026, 9, 27); d += 86_400_000) {
    const day = new Date(d).getUTCDay();
    if (day === 0 || day === 6) continue;
    y = Math.max(40, y + Math.sin(i * 0.37) * 2.1 + Math.cos(i * 0.11) * 1.4 + 0.18);
    out.push({ x: new Date(d).toISOString().slice(0, 10), y: Number(y.toFixed(2)) });
    i++;
  }
  return out;
})();

// Illustrative only: 27 daily values, 1–27 October 2026. The short range
// that once drew no date label at all.
const OCTOBER = Array.from({ length: 27 }, (_, i) => ({
  x: `2026-10-${String(i + 1).padStart(2, "0")}`,
  y: 40 + ((i * 7) % 11) + i / 3,
}));

// Illustrative only: twelve years and twelve months of counts, the periods
// that once read "20…" and "J…" on a phone.
const YEARS = Array.from({ length: 12 }, (_, i) => ({
  x: String(2015 + i),
  y: 20 + ((i * 5) % 9),
}));
const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  x: `2025-${String(i + 1).padStart(2, "0")}`,
  y: 3 + ((i * 3) % 7),
}));

// Illustrative only: a fortnight of days, three unrecorded, coloured by how they went.
const DAYS = [3, 4, null, 2, null, 4, 5, null, 3, 1, 4, 5, 2, 5].map((y, i) => ({
  x: `2026-10-${String(i + 1).padStart(2, "0")}`,
  y,
  tone:
    y === null
      ? undefined
      : y >= 4
        ? ("positive" as const)
        : y <= 2
          ? ("negative" as const)
          : undefined,
}));

function Demo() {
  const locale = new URLSearchParams(location.search).get("locale") ?? undefined;
  const localized = { locale, periodLabel: locale ? "Zeitraum" : undefined };
  return (
    <>
      <section>
        <h2>StatTiles — the corpus in four numbers</h2>
        <StatTiles
          caption="The corpus in numbers"
          tiles={[
            { label: "Bottlenecks mapped", value: 33, href: "#" },
            { label: "Maker rows sourced", value: "61/90", href: "#" },
            { label: "Rules tracked", value: 24, href: "#" },
            { label: "Possible fixes", value: 18, href: "#" },
          ]}
        />
      </section>
      <section>
        <h2>LineChart — one series, every point a link</h2>
        <LineChart
          {...localized}
          preliminaryLabel={locale ? "vorläufig" : undefined}
          series={[{ id: "backlog", label: "Gas Power equipment backlog", points: backlog }]}
          unit="GW"
          caption="GE Vernova Gas Power equipment backlog (firm orders), GW, Q1 2025 to Q2 2026. Source: GE Vernova earnings releases."
        />
      </section>
      <section>
        <h2>LineChart — a year of daily closes, markers="auto" and area</h2>
        <LineChart
          {...localized}
          preliminaryLabel={locale ? "vorläufig" : undefined}
          series={[{ id: "close", label: "Close", points: CLOSES }]}
          unit="USD"
          yFrom="data"
          markers="auto"
          area
          height={240}
          caption="Illustrative daily closes over one year, USD (generated, not a quote)."
        />
      </section>
      <section>
        <h2>LineChart — a month of days</h2>
        <LineChart
          {...localized}
          series={[{ id: "october", label: "Daily value", points: OCTOBER }]}
          markers="none"
          caption="Illustrative daily values, 1 to 27 October 2026 (generated, not a measurement)."
        />
      </section>
      <section>
        <h2>LineChart — two series on shared axes, from zero</h2>
        <LineChart
          {...localized}
          preliminaryLabel={locale ? "vorläufig" : undefined}
          series={[
            { id: "backlog", label: "Backlog (firm orders)", points: backlog },
            { id: "slots", label: "Slot reservation agreements", points: slots },
          ]}
          unit="GW"
          yFrom="zero"
          caption="GE Vernova gas turbine backlog beside slot reservations not yet in it, GW, quarterly."
        />
      </section>
      <section>
        <h2>BarChart — a headline, several rows highlighted, the rest stepped back</h2>
        <BarChart
          rows={[
            { label: "Liechtenstein", value: 0.04 },
            { label: "South Tyrol", value: 0.54 },
            { label: "Luxembourg", value: 0.67 },
            { label: "Liguria", value: 1.5 },
            { label: "Basque Country", value: 2.2 },
            { label: "Veneto", value: 4.9 },
            { label: "Denmark", value: 6.0 },
            { label: "Catalonia", value: 8.0 },
            { label: "Switzerland", value: 9.0 },
            { label: "Lombardy", value: 10.0 },
            { label: "Bavaria", value: 13.4 },
          ]}
          unit="million"
          highlight={["Veneto", "Lombardy", "Bavaria", "Catalonia"]}
          title="Bavaria has more people than Switzerland"
          subtitle="Population, millions, about 2024, rounded"
          caption="Rounded estimates from each national statistics office, about 2024."
        />
      </section>
      <section>
        <h2>RaceChart — ranked bars through time</h2>
        <RaceChart
          frames={["2000", "2005", "2010", "2015", "2020", "2025"].map((period, i) => ({
            period,
            rows: [
              { label: "Alpha", value: 10 + i * 1 },
              { label: "Bravo", value: 14 - i * 1.5 },
              { label: "Charlie", value: 4 + i * 2.4 },
              { label: "Delta", value: 8 + (i % 2) * 3 },
              { label: "Echo", value: i < 2 ? null : 2 + i * 1.8 },
            ],
          }))}
          highlight="Charlie"
          title="Charlie passes everyone"
          subtitle="Illustrative values, 2000–2025"
          caption="Generated values, not a measurement."
        />
      </section>
      <section>
        <h2>BarChart — ranked, with a null and an estimate</h2>
        <BarChart
          rows={GALLIUM}
          unit="kg"
          highlight="China"
          caption="Low-purity primary gallium production by country, 2025 (estimated), kilograms of gallium content. USGS Mineral Commodity Summaries 2026."
        />
      </section>
      <section>
        <h2>Ordinal bars — localized satisfaction scale (sample data)</h2>
        <BarChart
          rows={[
            { label: "Unzufrieden", value: 2, tone: "negative" },
            { label: "Neutral", value: 8, tone: "warning" },
            { label: "Zufrieden", value: 4, tone: "positive" },
          ]}
          order="input"
          locale="de-CH"
          labels={{
            row: "Stufe",
            value: "Anzahl",
            share: "Anteil",
            note: "Hinweis",
            estimated: "geschätzt",
          }}
          max={14}
          caption="Zufriedenheit — Beispieldaten, keine gemessenen Ergebnisse."
        />
      </section>
      <section>
        <h2>ShareBars — one bar, a legend</h2>
        <ShareBars
          rows={[
            { label: "China", share: 0.99, href: "#" },
            { label: "Russia", share: 0.0067 },
            { label: "Japan", share: 0.0033 },
          ]}
          caption="Share of world low-purity gallium production, 2025 (estimated). USGS."
        />
        <ShareBars
          rows={[
            { label: "Taiwan Semiconductor Manufacturing Company", share: 0.62 },
            { label: "Samsung", share: 0.13 },
            { label: "SMIC", share: 0.06 },
            { label: "UMC", share: 0.05 },
          ]}
          other={0.14}
          caption="Foundry revenue share, Q1 2026 (illustrative shapes for the layout check, not a finding)."
        />
        <ShareBars
          rows={[
            { label: "BlackRock", share: 0.0743 },
            { label: "Vanguard Capital Management", share: 0.0731 },
            { label: "Directors and executive officers as a group", share: 0.035 },
          ]}
          other={0.8176}
          otherLabel="Others, each below 5%"
          caption="A remainder that says what it is (illustrative shapes for the layout check, not a finding)."
        />
      </section>
      <section>
        <h2>ColumnChart — periods in order, a loss below zero</h2>
        <ColumnChart
          {...localized}
          series={[
            {
              id: "revenue",
              label: "Revenue",
              points: [
                { x: "FY2021", y: 16.7 },
                { x: "FY2022", y: 26.9 },
                { x: "FY2023", y: 27 },
                { x: "FY2024", y: 60.9 },
                { x: "FY2025", y: 130.5 },
              ],
            },
            {
              id: "net",
              label: "Net income",
              points: [
                { x: "FY2021", y: -1.2 },
                { x: "FY2022", y: 9.8 },
                { x: "FY2023", y: null },
                { x: "FY2024", y: 29.8 },
                { x: "FY2025", y: 72.9 },
              ],
            },
          ]}
          unit="USD bn"
          caption="Annual revenue and net income (illustrative shapes for the layout check, not a finding)."
        />
      </section>
      <section>
        <h2>ColumnChart — twelve years and twelve months, thinned on a phone</h2>
        <ColumnChart
          {...localized}
          series={[{ id: "years", label: "Count", points: YEARS }]}
          caption="Illustrative counts by year, 2015 to 2026 (generated, not a finding)."
        />
        <ColumnChart
          {...localized}
          series={[{ id: "months", label: "Count", points: MONTHS }]}
          caption="Illustrative counts by month, 2025 (generated, not a finding)."
        />
      </section>
      <section>
        <h2>Timeline — events in lanes</h2>
        <Timeline
          locale={locale}
          tableLabels={locale ? { date: "Datum", event: "Ereignis", effect: "Wirkung" } : undefined}
          events={[...EVENTS]}
          caption="Events on Substrata's bottlenecks, December 2025 to September 2026. Green moved a bottleneck looser, red tighter."
        />
      </section>
      <section>
        <h2>Reference interval — illustrative, not clinical advice</h2>
        <LineChart
          {...localized}
          series={[
            {
              id: "example",
              label: "Value",
              points: [
                { x: 1, y: 12 },
                { x: 2, y: 15 },
              ],
            },
          ]}
          caption="Illustrative reference interval"
          referenceBands={[{ from: 10, to: 20, label: "Reference interval" }]}
        />
      </section>
      <section>
        <h2>Stacked columns — positive and negative totals</h2>
        <ColumnChart
          {...localized}
          stacked
          caption="Illustrative stacked values"
          series={[
            {
              id: "a",
              label: "A",
              points: [
                { x: "2025-03", y: 2 },
                { x: "2025-04", y: -2 },
              ],
            },
            {
              id: "b",
              label: "B",
              points: [
                { x: "2025-03", y: 4 },
                { x: "2025-04", y: -4 },
              ],
            },
          ]}
        />
      </section>
      <section>
        <h2>Doughnut — values and links</h2>
        <DoughnutChart
          locale={locale}
          labelHeading={locale ? "Kategorie" : "Category"}
          valueHeading={locale ? "Wert" : "Value"}
          caption="Illustrative costs, not real tenant data"
          unit="CHF"
          rows={[
            { label: "Feed", value: 75, href: "#demo" },
            { label: "Care", value: 25 },
          ]}
        />
        <DoughnutChart caption="No recorded costs" rows={[{ label: "None", value: 0 }]} />
      </section>
      <section>
        <h2>Sparkline and Meter — inline</h2>
        <p className="inline">
          <span>
            Backlog <Sparkline points={backlog} label="Backlog over six quarters" /> +83%
          </span>
          <span>
            Severity <Meter value={12} max={12} label="Severity" href="#" />
          </span>
          <span>
            Severity <Meter value={7} max={12} label="Severity" />
          </span>
          <span>
            Risk 3/10 <Meter value={3} max={10} label="Risk" tone="negative" showValue={false} />
          </span>
          <span>
            Fortnight{" "}
            <Sparkline
              points={DAYS}
              label="A fortnight of days, three unrecorded: six good, three bad (illustrative)"
            />
          </span>
        </p>
      </section>
    </>
  );
}

createRoot(document.getElementById("demo")!).render(<Demo />);
