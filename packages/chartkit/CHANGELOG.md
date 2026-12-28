# Changelog

## 0.10.3

A `BarChart`'s label wraps onto a second line instead of ending in "…". On a
phone the label column holds about fifteen letters, so "Road accidents with
people hurt" read "Road accidents wi…", and the full name was only in `title`,
which a finger cannot reach. Found on Skif's page about Zürich. Nothing to
change in an app.

## 0.10.2

The first release of what 0.10.1 describes: npm refused 0.10.1, so it never
reached the registry. Nothing else changed.

## 0.10.1

The last period label of a `ColumnChart` stays inside the plot. It was meant to
be held at the right edge, but `safe center` falls back to the side the text
direction starts from, not to the flex direction's: on a phone the last label
ran past the screen and the page scrolled sideways. Found by adminkit's browser
check at 320px, which keeps it.

## 0.10.0

Measured against Datawrapper, Observable Plot and the FT's and the Economist's
charts, chartkit's ranked bars read as a list of hairlines with their numbers
far away at the right edge, and no chart could say what it shows before the
reader worked it out. On 2026-12-07 the owner called a published article's
chart "terrible" and asked for the best. This release:

- **A headline on every chart.** `title` (the finding: "Bavaria has more
  people than Switzerland") and `subtitle` (what is measured) above the
  drawing, on `BarChart`, `ColumnChart`, `LineChart` and `RaceChart`. A chart
  with a title may leave `caption` empty: the caption is then the source
  alone, or nothing, and the table behind the chart is named by the title.
- **`BarChart`: the value at the end of its bar.** Every bar leaves room for
  the widest value of its chart, counted from the text on the server, so the
  number sits where the eye already is and never leaves the figure; all bars
  keep one scale. Bars are 18px, not 12px.
- **`BarChart`: several highlights, the rest stepped back.** `highlight`
  takes a label or a list; when any row is highlighted, the others are drawn
  in a muted ink and their labels and values greyed, so the subject is seen
  first.
- **`RaceChart`, new: ranked bars through time.** Each period's rows ranked
  largest first, sliding to their new places as the periods play, the period
  large behind them, one scale for every frame. Drawn on the server at the
  latest period; plays once when half of it is in view, unless the reader
  prefers less motion; play/pause and a period slider always; every value of
  every period in the table.
- **Chart labels in the body face**, with tabular figures, instead of the
  monospace face. Column ticks stay monospace: their fit is planned from it.

Changed rendering: a `BarChart` fill is sized by `--ck-ratio` (its share of
the largest bar) instead of an inline `width`, and its value sits inside the
row's track.

## 0.9.0

Additions only; every existing prop and default behaves as before.

- **`@bitbaum/chartkit/explore`: `LineExplorer`, a chart the reader works.**
  The reader switches series off and on (never the last), narrows the
  periods, and switches between the figures and the change since the first
  period shown. The drawing is `LineChart`, so the marks, links and table are
  the same on the server and after every change. The view (`hidden`, `from`,
  `to`, `mode`) is plain data: an app passes `initial` from its URL and keeps
  it there through `onViewChange`, so what a reader set up is a link.
  `defaultView` is the app's own start (a series kept off until asked for):
  what Reset returns to and what counts as unchanged. Every
  control is a 44px target, and every word comes from the app (`texts`).
- **`LineChart` `numbers`.** Shows the table of values to everyone behind a
  disclosure ("Show the numbers"), each value a link to the page it came from.
  Left out, the table stays for screen readers only, as before.
- **Table cells can be links** (`TableCell = string | number | { text, href }`).
  Only a table on the page renders the link; the hidden one stays text, so it
  adds no invisible keyboard stops.
- **`LineSeries.colour`** (1–6) keeps a series' colour when others are hidden.
  Core: `seriesColour`.

## 0.8.0

Additions only; every existing prop and default behaves as before.

- **`LineChart` `yDomain`.** `{ min, max, step? }` fixes the value axis: a
  1–5 rating reads on 1–5 with ticks 1, 2, 3, 4, 5 whatever the data, not on
  the data's own rounded range. Wins over `yFrom`; a value or band outside
  widens the axis by whole steps. Core: `fixedScale`.

## 0.7.0

Additions only; every existing prop and default behaves as before.

- **`LineChart` ticks for any span.** A dated axis now ticks on days, weeks
  (Mondays), months or years — at most five, the coarsest step that still
  gives three, the year on the first label and on the first of each new year.
  A 30-day daily series (1–27 Oct) is labelled "5 Oct 2026, 12 Oct, 19 Oct,
  26 Oct"; before, it had no date label at all. An axis is never bare: a span
  no step ticks inside is labelled at its ends, and a numeric axis with one
  value names it. (A month-tick span also no longer skips its first month.)
- **`ColumnChart` thins labels instead of cutting them.** Period labels are
  printed whole; when the plot is too narrow, every n-th steps back, planned
  on the server per band of plot width and applied by a container query on
  the axis. The 8-character cut is gone: at 390px twelve years read
  "2015 2017 … 2025" rather than "20…", and months "Jan 2025 May 2025 …"
  rather than "J…". Only a label wider than the whole plot is shortened.
  Core: `columnLabelStep`, `columnLabelPlan`, `labelWidth`,
  `COLUMN_AXIS_WIDTHS`.
- **`Meter` `tone` and `showValue`.** `tone`: `accent` (default), `neutral`,
  `positive`, `warning`, `negative`, by token. `showValue={false}` hides the
  printed number; it stays in `aria-valuenow`, the name and the title.
- **`Sparkline` gaps and tones.** `y: null` breaks the line (a lone value is
  a dot) instead of being drawn as zero; a point's `tone` colours its dot.
  Dots, the end dot included, are now drawn as round-capped strokes, so they
  render as filled dots in a stretched SVG (the end dot used to show as a
  thin ring). Types: `SparkPoint`, `ChartTone`.
- Demo and browser checks: a month of days, twelve years and twelve months of
  columns, a toned meter and a sparkline with gaps, at 320–1440px in light and
  dark, in English and de-CH.

## 0.5.0

- App-defined reference intervals in LineChart, including exact accessible bounds.
- Optional stacked ColumnChart with separate positive/negative totals and missing-value preservation.
- DoughnutChart with token colours, localized exact-value tables, source links and zero-total handling.

## 0.4.0

- Line/column charts and timelines accept an explicit locale for dates, numbers, axes, tooltips and accessible tables. Product dictionaries supply translated period, preliminary and timeline headings. Existing English output stays unchanged when omitted; dates use UTC.

## 0.3.0

- **`LineChart` `markers`** — `"all"` (default, unchanged) | `"none"` |
  `"ends"` | `"auto"`. `auto` drops the dots above 60 points on a series, so a
  year of daily closes reads as a line rather than ~250 beads; `ends` keeps
  only each series' last value. Hidden values stay reachable: each is a
  full-height strip of the plot (the strips tile it edge to edge), and hover or
  keyboard focus shows its dot, a hairline cursor and its value.
- **`LineChart` `area`** — a light fill under each line in the series' token
  colour (`color-mix` of `--ck-series-*`, never a hex).
- Core: `areaPath`, `hitColumns`, `resolveMarkers`, `AUTO_MARKER_LIMIT`,
  type `LineMarkers`.
- Browser check now runs at 1440px too, and checks the dense chart at 390 and
  1440px: no dots drawn, strips tile the plot, hover/focus shows the value on
  screen.

## 0.2.0

- `ShareBars` `otherLabel`; `ColumnChart` for values by period.
