import type { LensId } from './lenses.js';

/**
 * BENCHMARKS: what published sources call good, each one cited, never a verdict of our own.
 *
 * Every entry was read from the page or PDF it cites (December 2026). It
 * gives the figure as the source states it, a short verbatim quote, who
 * published it, when, and on what sample.
 *
 * HOW WELL IT FITS. A benchmark is only comparable when the source measures
 * the same thing the same way. `fit` says how close it is:
 *   - "same": same definition and period. The board may place the company's
 *     figure against the source's marks.
 *   - "close": same idea, small differences (a different window, ARR instead
 *     of MRR). The board places the figure but shows the difference.
 *   - "differs": a different definition or period (yearly against monthly,
 *     six months against 30 days, a contract level rather than a measure).
 *     Shown for context only; the figure is never placed against it.
 * `fitNote` says what differs.
 *
 * MARKS are thresholds in the figure's own unit, copied from the source,
 * never converted by us. Money benchmarks carry no marks: sources state them
 * in dollars or francs, while a company reports in its own currency.
 *
 * Sources often disagree (venture lenders on covenants, for one). Then all
 * of them are listed, and the disagreement shows.
 *
 * Product-neutral and in English: the quotes are the sources' own words.
 */

export type Fit = 'same' | 'close' | 'differs';

/** A threshold from the source. `atLeast`: the figure meets it at or above `value`; `atMost`: at or below. */
export type Mark = { label: string; value: number; dir: 'atLeast' | 'atMost' };

export type Benchmark = {
  metric: string;
  /** The readers it speaks to. Empty: any stage. */
  lenses: readonly LensId[];
  /** Which companies the figure describes. */
  segment: string;
  /** The figure as the source states it. */
  says: string;
  /** Verbatim from the source, when a short line states the figure. Left out where the figure sits in a table or chart. */
  quote?: string;
  /** The quote's language, when not English. */
  quoteLang?: string;
  source: {
    publisher: string;
    author?: string;
    url: string;
    date: string;
    sample?: string;
    /** Set when the figure was read in someone else's summary, not the original. */
    via?: string;
  };
  fit: Fit;
  fitNote?: string;
  marks?: readonly Mark[];
};

const SAAS_CAPITAL_GROWTH =
  'https://www.saas-capital.com/wp-content/uploads/2025/06/RB33WS5-2025-B2B-Benchmarking-Private-SaaS-Company-Growth-Rates.pdf';
const SAAS_CAPITAL_RETENTION =
  'https://www.saas-capital.com/wp-content/uploads/2025/09/RB32WS1-2025-B2B-SaaS-Retention-Benchmarks.pdf';
const BVP_2023 = 'https://www.bvp.com/atlas/state-of-the-cloud-2023';
const BVP_100M = 'https://www.bvp.com/atlas/scaling-to-100-million';
const DORA_2024 = 'https://services.google.com/fh/files/misc/2024_final_dora_report.pdf';
const FRESHWORKS_2024 =
  'https://www.freshworks.com/assets/resources/Customer_Service_Benchmark_Report_2024.pdf';
const SAAS_CAPITAL_SURVEY = '>1,000 private B2B SaaS companies, survey of Q1 2025';

export const BENCHMARKS: readonly Benchmark[] = [
  // ── Revenue and growth ────────────────────────────────────────────────
  {
    metric: 'mrrGrowth',
    lenses: ['seed'],
    segment: 'Companies in a Y Combinator batch',
    says: '5–7% a week is good; 10% a week is exceptional; 1% a week means the company has not yet figured out what it is doing.',
    quote:
      "A good growth rate during YC is 5-7% a week. If you can hit 10% a week you're doing exceptionally well.",
    source: {
      publisher: 'paulgraham.com',
      author: 'Paul Graham',
      url: 'https://paulgraham.com/growth.html',
      date: '2012-09',
    },
    fit: 'differs',
    fitNote:
      'Weekly growth, not monthly. Revenue first; active users for companies that do not charge yet.',
  },
  {
    metric: 'mrrGrowth',
    lenses: ['seed'],
    segment: "B2B SaaS raising a seed round (one US investor's guidance)",
    says: '15–20% month-over-month growth in the key metric.',
    quote: '15 percent to 20 percent MoM growth',
    source: {
      publisher: 'CRV',
      url: 'https://www.crv.com/content/what-seed-investors-look-for',
      date: '2026-03-01',
    },
    fit: 'close',
    fitNote: '"The key metric" may be revenue or usage; here it is MRR.',
    marks: [{ label: "CRV's seed range", value: 15, dir: 'atLeast' }],
  },
  {
    metric: 'yoyGrowth',
    lenses: ['seed', 'seriesA'],
    segment: 'Private B2B SaaS under $1M ARR, growth in 2024',
    says: 'Median 40%; top quarter 100%; top tenth 400%. Lowest quarter 20%.',
    quote:
      'a $2 million SaaS company needs to be growing more than 50% year-over-year to be in the top 25% of its peers',
    source: {
      publisher: 'SaaS Capital',
      url: SAAS_CAPITAL_GROWTH,
      date: '2025-06',
      sample: SAAS_CAPITAL_SURVEY,
    },
    fit: 'close',
    fitNote:
      "Annual revenue growth; here MRR against MRR a year before. Percentiles read from the report's chart labels.",
    marks: [
      { label: "SaaS Capital's median (<$1M ARR)", value: 40, dir: 'atLeast' },
      { label: "SaaS Capital's top quarter (<$1M ARR)", value: 100, dir: 'atLeast' },
    ],
  },
  {
    metric: 'yoyGrowth',
    lenses: ['seriesA'],
    segment: 'Private B2B SaaS with $1–3M ARR, growth in 2024',
    says: 'Median 28%; top quarter 50%; top tenth 132%. Lowest quarter 14%.',
    quote:
      'a $2 million SaaS company needs to be growing more than 50% year-over-year to be in the top 25% of its peers',
    source: {
      publisher: 'SaaS Capital',
      url: SAAS_CAPITAL_GROWTH,
      date: '2025-06',
      sample: SAAS_CAPITAL_SURVEY,
    },
    fit: 'close',
    fitNote: 'Annual revenue growth; here MRR against MRR a year before.',
    marks: [
      { label: "SaaS Capital's median ($1–3M ARR)", value: 28, dir: 'atLeast' },
      { label: "SaaS Capital's top quarter ($1–3M ARR)", value: 50, dir: 'atLeast' },
    ],
  },
  {
    metric: 'yoyGrowth',
    lenses: ['seriesA', 'growth'],
    segment: 'Private B2B SaaS with $3–5M, $5–10M and over $20M ARR, growth in 2024',
    says: 'Medians 24%, 24% and 20%; top quarters 40%, 42% and 31%.',
    quote: 'whereas that bar is 31% growth for a company with $20 million of ARR',
    source: {
      publisher: 'SaaS Capital',
      url: SAAS_CAPITAL_GROWTH,
      date: '2025-06',
      sample: SAAS_CAPITAL_SURVEY,
    },
    fit: 'close',
    fitNote: 'Annual revenue growth; here MRR against MRR a year before.',
  },
  {
    metric: 'yoyGrowth',
    lenses: ['seriesA', 'growth'],
    segment: "Cloud companies (Bessemer's good, better, best)",
    says: '75%+ good, 100%+ better, 125%+ best. Bessemer notes the bars shift with stage and customer segment.',
    quote: '75%+ (good), 100%+ (better), 125%+ (best)',
    source: { publisher: 'Bessemer Venture Partners', url: BVP_2023, date: '2023-04-11' },
    fit: 'close',
    fitNote: 'Revenue or ARR growth; here MRR against MRR a year before.',
    marks: [
      { label: "Bessemer's good", value: 75, dir: 'atLeast' },
      { label: "Bessemer's better", value: 100, dir: 'atLeast' },
      { label: "Bessemer's best", value: 125, dir: 'atLeast' },
    ],
  },
  {
    metric: 'yoyGrowth',
    lenses: ['seriesA'],
    segment: "Bessemer's cloud portfolio with $1–10M ARR, 2010 to mid-2021",
    says: "Top performers 230%+; median 165%. Bessemer's own portfolio, largely from boom years.",
    quote: 'Top-performing cloud companies with $1 to $10MM of ARR have ARR growth rates of 230%+',
    source: {
      publisher: 'Bessemer Venture Partners',
      author: "Mary D'Onofrio, Ethan Ding",
      url: BVP_100M,
      date: '2021-09-21',
      sample: 'Bessemer cloud portfolio, "not a random sample"',
    },
    fit: 'close',
    fitNote: 'ARR growth; here MRR against MRR a year before. A portfolio, not a market sample.',
  },
  {
    metric: 'yoyGrowth',
    lenses: ['lender'],
    segment: 'Companies seeking a UBS growth credit (Switzerland)',
    says: 'At least CHF 1M revenue, growing 25% a year, break-even within 1–2 years.',
    quote:
      'Minimum annual commercial client revenues of CHF 1m, growth of +25% per annum, break-even within the next 1-2 years',
    source: {
      publisher: 'UBS Switzerland',
      url: 'https://www.ubs.com/ch/en/services/corporates/finance/growth-advisory.html',
      date: 'undated page, read 2026-12',
    },
    fit: 'close',
    fitNote: 'Revenue growth; here MRR against MRR a year before.',
    marks: [{ label: "UBS's growth-credit minimum", value: 25, dir: 'atLeast' }],
  },
  {
    metric: 'arr',
    lenses: ['seed'],
    segment: "B2B SaaS raising a seed round (one US investor's guidance)",
    says: 'Stronger seed rounds come at $500K to $1M or more in ARR.',
    quote: '$500,000 to $1 million or more',
    source: {
      publisher: 'CRV',
      url: 'https://www.crv.com/content/what-seed-investors-look-for',
      date: '2026-03-01',
    },
    fit: 'same',
  },
  {
    metric: 'arr',
    lenses: ['seriesA'],
    segment: "SaaS raising a Series A (Point Nine Capital's 2023 survey, Europe)",
    says: 'Most companies raise a Series A at about $1–5M ARR.',
    quote: 'most companies, when raising A, are at around $1–$5M ARR',
    source: {
      publisher: 'Point Nine Capital',
      author: 'Christoph Janz',
      url: 'https://www.saastr.com/the-latest-2023-napkin-reveal-what-it-takes-to-raise-capital-with-christoph-janz-general-partner-of-point-nine-capitalvideo-podcast',
      date: '2023',
      via: "SaaStr's write-up; Point Nine's own post did not open",
    },
    fit: 'same',
  },
  {
    metric: 'arr',
    lenses: ['lender'],
    segment: 'Revenue-based financing from Lighter Capital',
    says: 'Eligible from $200K ARR or $15K MRR, with at least 5 paying customers.',
    quote:
      'At least $200K in annual recurring revenue (ARR), or $15K monthly recurring revenue (MRR)',
    source: {
      publisher: 'Lighter Capital',
      url: 'https://www.lightercapital.com/_functions/llms_full',
      date: 'undated page, read 2026-12',
    },
    fit: 'same',
  },
  {
    metric: 'mrr',
    lenses: ['lender'],
    segment: 'Growth lending from Lendity (Switzerland)',
    says: 'Eligible from CHF 50,000 MRR.',
    quote:
      'companies that generate monthly recurring revenues of at least CHF 50,000 are eligible for the growth fund.',
    source: {
      publisher: 'Startupticker.ch',
      url: 'https://www.startupticker.ch/en/news/lendity-growth-picks-up-speed',
      date: '2024-01-25',
    },
    fit: 'same',
  },
  {
    metric: 'topCustomerShare',
    lenses: ['lender'],
    segment: "Recurring-revenue financing (Mercury's eligibility guide)",
    says: 'No single customer above roughly 15–20% of MRR.',
    quote:
      'No single customer accounts for more than 15-20% of your MRR, since high revenue concentration increases the lender’s risk (and yours)',
    source: {
      publisher: 'Mercury',
      url: 'https://mercury.com/blog/recurring-revenue-financing-101',
      date: '2022-03-14, updated 2026-04-23',
    },
    fit: 'same',
    marks: [
      { label: "Mercury's upper bound", value: 20, dir: 'atMost' },
      { label: "Mercury's stricter bound", value: 15, dir: 'atMost' },
    ],
  },

  // ── Margin and burn ───────────────────────────────────────────────────
  {
    metric: 'grossMargin',
    lenses: ['seriesA', 'growth'],
    segment: 'Private B2B SaaS, software licence revenue',
    says: 'Gross margins on SaaS licence revenue are generally 80% to 85%.',
    quote: 'are generally 80% to 85%',
    source: {
      publisher: 'SaaS Capital',
      url: 'https://www.saas-capital.com/blog-posts/what-should-be-included-in-cogs-for-my-saas-business/',
      date: '2024-10-03',
    },
    fit: 'close',
    fitNote: 'Licence revenue only, services excluded; here all revenue.',
    marks: [{ label: "SaaS Capital's usual range", value: 80, dir: 'atLeast' }],
  },
  {
    metric: 'grossMargin',
    lenses: ['seriesA', 'growth'],
    segment: 'Private SaaS by AI spend (KeyBanc and Sapphire survey, 2025 data)',
    says: '78% median gross margin where AI spend is under 2% of revenue; 66% where it is over 5%.',
    quote:
      'Companies spending more than 5% of revenue on AI reported a median gross margin of 66% in 2025, compared with 78% for those spending less than 2%.',
    source: {
      publisher: 'KeyBanc Capital Markets and Sapphire Ventures',
      url: 'https://finviz.com/news/422721/ai-native-software-companies-lead-on-growth-but-stronger-economics-have-not-yet-followed',
      date: '2026-11-13',
      via: 'press release as carried by Finviz',
    },
    fit: 'same',
  },
  {
    metric: 'grossMargin',
    lenses: ['seed', 'seriesA'],
    segment: 'AI start-ups growing fast but steadily (Bessemer\'s "Shooting Stars")',
    says: 'About 60% average gross margin. The fastest ("Supernovas") average about 25%, often below zero.',
    quote:
      'On average, these AI Supernovas have only 25% gross margins, often trading distribution for profit in the short term.',
    source: {
      publisher: 'Bessemer Venture Partners',
      url: 'https://www.bvp.com/atlas/the-state-of-ai-2025',
      date: '2025-08-13',
      sample: "20 AI start-ups, Bessemer's portfolio and beyond",
    },
    fit: 'same',
    marks: [{ label: 'Bessemer\'s AI "Shooting Star" average', value: 60, dir: 'atLeast' }],
  },
  {
    metric: 'grossMargin',
    lenses: ['lender'],
    segment: "Recurring-revenue financing (Mercury's eligibility guide)",
    says: 'Gross margin above 60%.',
    quote:
      'Gross margins are above 60%, so you can absorb the financing costs and still invest in growth.',
    source: {
      publisher: 'Mercury',
      url: 'https://mercury.com/blog/recurring-revenue-financing-101',
      date: '2022-03-14, updated 2026-04-23',
    },
    fit: 'same',
    marks: [{ label: "Mercury's eligibility line", value: 60, dir: 'atLeast' }],
  },
  {
    metric: 'burnMultiple',
    lenses: ['seed', 'seriesA', 'growth'],
    segment: "Venture-backed start-ups, any stage (David Sacks's rule of thumb)",
    says: 'Under 1× amazing; 1–1.5× great; 1.5–2× good; 2–3× suspect; over 3× bad.',
    quote: 'For venture-stage startups, these are reasonably good rules of thumb:',
    source: {
      publisher: 'Craft Ventures',
      author: 'David Sacks',
      url: 'https://sacks.substack.com/p/the-burn-multiple-51a7e43cb200',
      date: '2020-04-23',
    },
    fit: 'same',
    fitNote:
      'net burn ÷ net new ARR, which Sacks says works over a month, quarter or year. His table is an image on the page.',
    marks: [
      { label: 'Sacks\'s "suspect"', value: 3, dir: 'atMost' },
      { label: 'Sacks\'s "good"', value: 2, dir: 'atMost' },
      { label: 'Sacks\'s "great"', value: 1.5, dir: 'atMost' },
      { label: 'Sacks\'s "amazing"', value: 1, dir: 'atMost' },
    ],
  },
  {
    metric: 'burnMultiple',
    lenses: ['seed', 'seriesA'],
    segment: "Seed against after Series A (Sacks's illustration)",
    says: 'A seed company might sit at 3× because it just started selling; after the Series A, perhaps 2×.',
    quote:
      'a seed stage company might have a Burn Multiple of 3 because it just started selling… After the Series A, it might drop to 2.',
    source: {
      publisher: 'Craft Ventures',
      author: 'David Sacks',
      url: 'https://sacks.substack.com/p/the-burn-multiple-51a7e43cb200',
      date: '2020-04-23',
    },
    fit: 'same',
  },
  {
    metric: 'burnMultiple',
    lenses: ['seed', 'seriesA', 'growth'],
    segment: 'Several hundred SaaS companies by ARR (Scale Venture Partners)',
    says: '$0–1M ARR averages 3.4×; $25–50M ARR 1.4×; the whole set about 1.6×.',
    quote: 'companies with $0M – $1M ARR have a Burn Multiple of 3.4',
    source: {
      publisher: 'Scale Venture Partners',
      author: 'Edi Danalache',
      url: 'https://www.scalevp.com/blog/benchmarking-saas-growth-and-burn',
      date: '2022-07-11',
      sample: 'several hundred SaaS companies, private and public',
    },
    fit: 'differs',
    fitNote: 'Uses accounting operating loss, not cash burn.',
  },
  {
    metric: 'ruleOf40',
    lenses: ['growth'],
    segment: 'Healthy SaaS companies (the original rule)',
    says: 'Growth rate plus profit should add up to 40% or more.',
    quote: 'The 40% rule is that your growth rate + your profit should add up to 40%.',
    source: {
      publisher: 'Feld Thoughts',
      author: 'Brad Feld',
      url: 'https://feld.com/archives/2015/02/rule-40-healthy-saas-company/',
      date: '2015-02-03',
    },
    fit: 'close',
    fitNote:
      'Feld prefers EBITDA margin as the profit; here operating margin. Others (ICONIQ, Bessemer) use free-cash-flow margin.',
    marks: [{ label: 'the Rule of 40', value: 40, dir: 'atLeast' }],
  },
  {
    metric: 'ruleOf40',
    lenses: ['seriesA', 'growth'],
    segment: 'Private-equity-owned software companies by revenue',
    says: 'Share that beat the Rule of 40: 9% under $30M revenue, 22% at $30–80M, 26% above $80M.',
    quote:
      'More than a quarter of companies (26%) with more than $80 million in revenue beat the Rule of 40.',
    source: {
      publisher: 'BCG',
      url: 'https://www.bcg.com/publications/2025/rule-of-40-lessons-from-top-performers-software',
      date: '2025-05-20',
      sample: '107 software companies owned by private equity',
    },
    fit: 'close',
    fitNote: 'Annual revenue growth + EBITDA margin; here MRR growth + operating margin.',
  },
  {
    metric: 'magicNumber',
    lenses: ['seriesA', 'growth'],
    segment: 'SaaS, any stage (the original definition)',
    says: 'Above 1× a compelling investment; 0.5–1× likely to reach break-even, inefficiently; below 0.5× the model is not figured out.',
    quote: "a result below .5x is a company that still has not figured out it's model",
    source: {
      publisher: 'Scale Venture Partners',
      author: "Rory O'Driscoll",
      url: 'https://www.scalevp.com/blog/magic-number-math',
      date: '2010-04-20',
    },
    fit: 'differs',
    fitNote:
      'Divides by sales and marketing; here marketing only, which reads higher. Add sales cost before comparing.',
  },
  {
    metric: 'operatingMargin',
    lenses: ['seriesA', 'growth'],
    segment: "Bessemer's cloud portfolio by ARR",
    says: 'Free-cash-flow margin, medians: −167% at $1–10M ARR, −75% at $10–25M, −62% at $25–50M, about −35% above $100M.',
    quote: 'Net Retentions of 145%+, Gross Margins of 85%+, and FCF margins of -65%+.',
    source: {
      publisher: 'Bessemer Venture Partners',
      author: "Mary D'Onofrio, Ethan Ding",
      url: BVP_100M,
      date: '2021-09-21',
      sample: 'Bessemer cloud portfolio, "not a random sample"',
    },
    fit: 'differs',
    fitNote: 'Free cash flow ÷ revenue, not operating margin.',
  },

  // ── Retention ─────────────────────────────────────────────────────────
  {
    metric: 'logoChurn',
    lenses: ['seed', 'seriesA'],
    segment: 'Consumer subscription products (ProfitWell data)',
    says: 'Monthly customer churn of 3–5% is good; under 2% is great.',
    quote: 'For B2C SaaS: Between 3% and 5% monthly churn is GOOD, and less than 2% is GREAT',
    source: {
      publisher: "Lenny's Newsletter",
      author: 'Lenny Rachitsky',
      url: 'https://www.lennysnewsletter.com/p/what-is-good-monthly-churn',
      date: '2022-02-08',
      sample: 'about 13,000 SaaS companies',
    },
    fit: 'close',
    fitNote: 'Monthly churn; here averaged over three months.',
    marks: [
      { label: 'Lenny\'s "good" (consumer)', value: 5, dir: 'atMost' },
      { label: 'Lenny\'s "great" (consumer)', value: 2, dir: 'atMost' },
    ],
  },
  {
    metric: 'logoChurn',
    lenses: ['seed', 'seriesA'],
    segment: 'Software for small and mid-sized businesses (ProfitWell data)',
    says: 'Monthly customer churn of 2.5–5% is good; under 1.5% is great. Enterprise: 1–2% good, under 0.5% great.',
    quote: 'Between 2.5% and 5% is GOOD, and less than 1.5% is GREAT',
    source: {
      publisher: "Lenny's Newsletter",
      author: 'Lenny Rachitsky',
      url: 'https://www.lennysnewsletter.com/p/what-is-good-monthly-churn',
      date: '2022-02-08',
      sample: 'about 13,000 SaaS companies',
    },
    fit: 'close',
    fitNote: 'Monthly churn; here averaged over three months.',
    marks: [
      { label: 'Lenny\'s "good" (SMB)', value: 5, dir: 'atMost' },
      { label: 'Lenny\'s "great" (SMB)', value: 1.5, dir: 'atMost' },
    ],
  },
  {
    metric: 'logoChurn',
    lenses: ['growth'],
    segment: 'Cloud companies, yearly customer retention',
    says: 'Yearly customer retention above 85% good, above 90% better, 95%+ best.',
    quote: '>85% (good), >90% (better), 95%+ (best)',
    source: { publisher: 'Bessemer Venture Partners', url: BVP_2023, date: '2023-04-11' },
    fit: 'differs',
    fitNote: 'Yearly retention; here monthly churn.',
  },
  {
    metric: 'revenueChurn',
    lenses: ['seriesA'],
    segment: "SaaS (David Skok's metrics guide)",
    says: 'Net revenue churn above 2% a month means something is wrong.',
    quote:
      'If your Net Revenue Churn is high (above 2% per month) it is an indicator that there is something wrong in your business.',
    source: {
      publisher: 'For Entrepreneurs',
      author: 'David Skok',
      url: 'https://www.forentrepreneurs.com/saas-metrics-2/',
      date: 'about 2013, updated 2016',
    },
    fit: 'close',
    fitNote: 'Net of expansion; here gross (churn and contraction only), which reads higher.',
    marks: [{ label: "Skok's warning line", value: 2, dir: 'atMost' }],
  },
  {
    metric: 'revenueChurn',
    lenses: ['lender'],
    segment: "Recurring-revenue financing (Mercury's eligibility guide)",
    says: 'Monthly churn below 5%, ideally below 3% for B2B SaaS.',
    quote: 'Monthly churn is below 5% (ideally below 3% for B2B SaaS).',
    source: {
      publisher: 'Mercury',
      url: 'https://mercury.com/blog/recurring-revenue-financing-101',
      date: '2022-03-14, updated 2026-04-23',
    },
    fit: 'close',
    fitNote: 'Mercury does not say whether it means customers or revenue.',
    marks: [
      { label: "Mercury's eligibility line", value: 5, dir: 'atMost' },
      { label: "Mercury's B2B ideal", value: 3, dir: 'atMost' },
    ],
  },
  {
    metric: 'grr',
    lenses: ['seriesA', 'growth', 'lender'],
    segment: 'Private B2B SaaS with $1M ARR or more',
    says: 'Median yearly gross retention 91%; at least 90% is "table stakes".',
    quote:
      'Across all SaaS companies, the 2025 median net retention is 101% and the median gross retention is 91%.',
    source: {
      publisher: 'SaaS Capital',
      url: SAAS_CAPITAL_RETENTION,
      date: '2025-09',
      sample: SAAS_CAPITAL_SURVEY,
    },
    fit: 'differs',
    fitNote: 'Yearly; here one month. A month at 99% compounds to about 89% a year.',
  },
  {
    metric: 'nrr',
    lenses: ['seriesA', 'growth'],
    segment: 'Private B2B SaaS with $1M ARR or more',
    says: 'Median yearly net retention 101%.',
    quote:
      'Across all SaaS companies, the 2025 median net retention is 101% and the median gross retention is 91%.',
    source: {
      publisher: 'SaaS Capital',
      url: SAAS_CAPITAL_RETENTION,
      date: '2025-09',
      sample: SAAS_CAPITAL_SURVEY,
    },
    fit: 'differs',
    fitNote: 'Yearly; here one month.',
  },
  {
    metric: 'nrr',
    lenses: ['seriesA', 'growth'],
    segment: "Cloud companies (Bessemer's good, better, best)",
    says: 'Yearly net retention 100% good, 110% better, 120%+ best.',
    quote: '100% (good), 110% (better), 120+% (best)',
    source: { publisher: 'Bessemer Venture Partners', url: BVP_2023, date: '2023-04-11' },
    fit: 'differs',
    fitNote: 'Yearly; here one month.',
  },
  {
    metric: 'quickRatio',
    lenses: ['seriesA'],
    segment: "SaaS (Mamoon Hamid's investing bar)",
    says: 'A quick ratio of 4 shows growth healthy enough to invest.',
    quote:
      'Hamid says that a SaaS Quick Ratio of 4 indicates a healthy-enough growth rate for him to invest.',
    source: {
      publisher: 'ChartMogul',
      author: 'citing Mamoon Hamid',
      url: 'https://chartmogul.com/blog/saas-quick-ratio/',
      date: '2016-03-09',
    },
    fit: 'same',
    marks: [{ label: "Hamid's investing bar", value: 4, dir: 'atLeast' }],
  },
  {
    metric: 'refundRate',
    lenses: [],
    segment: 'Subscription apps in the app stores',
    says: 'Most categories refund 3–4%.',
    quote: 'Most categories cluster between 3-4% refund rate.',
    source: {
      publisher: 'RevenueCat',
      url: 'https://www.revenuecat.com/state-of-subscription-apps/',
      date: '2026',
      sample: '115,000+ apps',
    },
    fit: 'close',
    fitNote: 'App-store refunds; RevenueCat does not say over what window.',
  },

  // ── Unit economics ────────────────────────────────────────────────────
  {
    metric: 'payback',
    lenses: ['seriesA', 'growth'],
    segment: "Cloud companies (Bessemer's good, better, best)",
    says: '12–18 months good, 6–12 better, under 6 best.',
    quote: '12-18 months (good), 6-12 months (better), 0-6 months (best)',
    source: { publisher: 'Bessemer Venture Partners', url: BVP_2023, date: '2023-04-11' },
    fit: 'same',
    marks: [
      { label: "Bessemer's good", value: 18, dir: 'atMost' },
      { label: "Bessemer's better", value: 12, dir: 'atMost' },
      { label: "Bessemer's best", value: 6, dir: 'atMost' },
    ],
  },
  {
    metric: 'payback',
    lenses: ['seriesA', 'growth'],
    segment: 'Cloud companies by customer size',
    says: 'Target under 12 months selling to small businesses, under 18 to mid-market, under 24 to enterprises.',
    quote:
      'For cloud companies selling into SMB-focused accounts, you should target CAC payback <12 months',
    source: { publisher: 'Bessemer Venture Partners', url: BVP_100M, date: '2021-09-21' },
    fit: 'same',
  },
  {
    metric: 'ltvToCac',
    lenses: ['seriesA', 'growth'],
    segment: 'SaaS',
    says: 'Invest in acquisition from 3× (Bessemer); the best reach 7–8× (Skok).',
    quote: 'We recommend investing in customer acquisition when CLTV / CACs are 3x+',
    source: { publisher: 'Bessemer Venture Partners', url: BVP_100M, date: '2021-09-21' },
    fit: 'close',
    fitNote:
      'Lifetime value is computed many ways; here gross profit per customer ÷ monthly churn.',
    marks: [{ label: "Bessemer's investing line", value: 3, dir: 'atLeast' }],
  },

  // ── Marketing and funnel ──────────────────────────────────────────────
  {
    metric: 'conversion',
    lenses: ['seed', 'seriesA'],
    segment: 'Self-serve software with a free plan or trial',
    says: 'Free plan: 3–5% good, 6–8% great. Free trial: 8–12% good, 15–25% great.',
    quote: '3%-5% is a GOOD conversion rate for a freemium self-serve product',
    source: {
      publisher: "Lenny's Newsletter",
      author: 'Lenny Rachitsky, Kyle Poyar',
      url: 'https://www.lennysnewsletter.com/p/what-is-a-good-free-to-paid-conversion',
      date: '2023-08-01',
      sample: '1,000+ products',
    },
    fit: 'differs',
    fitNote: 'Conversion within six months; here within 30 days.',
  },
  {
    metric: 'conversion',
    lenses: ['seed'],
    segment: 'Subscription apps: download to paid by day 35',
    says: 'Education apps on iOS median 3.1%; all apps worldwide 2.0%.',
    quote:
      'Health & Fitness leads on iOS at 3.5% median, followed closely by Education (3.1%) and Business (3.0%).',
    source: {
      publisher: 'RevenueCat',
      url: 'https://www.revenuecat.com/state-of-subscription-apps/',
      date: '2026',
      sample: '115,000+ apps',
    },
    fit: 'differs',
    fitNote:
      'Counts from the download; here from the sign-up, which is later in the funnel and converts higher.',
  },

  // ── Engagement ────────────────────────────────────────────────────────
  {
    metric: 'stickiness',
    lenses: ['seed', 'seriesA'],
    segment: 'Apps (Andrew Chen)',
    says: 'Over 20% is said to be good; 50%+ world class.',
    quote: 'Usually apps over 20% are said to be good, and 50%+ is world class.',
    source: {
      publisher: 'andrewchen.com',
      author: 'Andrew Chen',
      url: 'https://andrewchen.com/dau-mau-is-an-important-metric-but-heres-where-it-fails/',
      date: 'undated',
    },
    fit: 'same',
    marks: [
      { label: 'Chen\'s "good"', value: 20, dir: 'atLeast' },
      { label: 'Chen\'s "world class"', value: 50, dir: 'atLeast' },
    ],
  },
  {
    metric: 'stickiness',
    lenses: ['seed', 'seriesA'],
    segment: 'Duolingo, Q1 2025 (one public language app)',
    says: "46.6M daily ÷ 130.2M monthly active users ≈ 35.8%. The division is ours; both counts are Duolingo's.",
    quote:
      'DAUs are defined as unique users who engage with our Duolingo App or the learning section of our website each calendar day.',
    source: {
      publisher: 'Duolingo shareholder letter',
      url: 'https://www.sec.gov/Archives/edgar/data/1562088/000156208825000098/q1fy25duolingo3-31x25share.htm',
      date: 'Q1 2025',
    },
    fit: 'close',
    fitNote: 'Quarterly averages; here 30 days.',
  },
  {
    metric: 'activation',
    lenses: ['seed'],
    segment: 'Software products, self-reported',
    says: 'Median activation 25%, average 34%; SaaS median 30%.',
    quote: 'the median activation rate is 25%',
    source: {
      publisher: "Lenny's Newsletter",
      author: 'Lenny Rachitsky, Yuriy Timen',
      url: 'https://www.lennysnewsletter.com/p/what-is-a-good-activation-rate',
      date: '2022-10-25',
      sample: '500+ responses',
    },
    fit: 'differs',
    fitNote: 'Each company defines activation its own way; here two active days in the first week.',
  },
  {
    metric: 'returnNextMonth',
    lenses: ['seed'],
    segment: 'User retention after six months',
    says: 'Consumer software ~40% good, ~70% great; SMB software ~60% / ~80%; enterprise ~70% / ~90%.',
    quote: 'Consumer SaaS: ~40% is GOOD, ~70% is GREAT',
    source: {
      publisher: "Lenny's Newsletter",
      author: 'Lenny Rachitsky, Casey Winters',
      url: 'https://www.lennysnewsletter.com/p/what-is-good-retention-issue-29',
      date: '2020-06-09',
    },
    fit: 'differs',
    fitNote: 'Six months after start; here the next month.',
  },
  {
    metric: 'peopleServed',
    lenses: ['grantor'],
    segment: 'Grant-making foundations in Switzerland (their governance code)',
    says: 'Count the output (people reached), but outcome, the change it makes, is what counts and is harder to measure.',
    quote: 'Der Outcome ist deutlich schwieriger zu messen … Er ist es aber, der zählt.',
    quoteLang: 'de',
    source: {
      publisher: 'SwissFoundations',
      url: 'https://www.swissfoundations.ch/wp-content/uploads/2021/06/9783727277931.pdf',
      date: '2021',
    },
    fit: 'differs',
    fitNote:
      'Guidance, not a figure: people served is an output; a funder will also ask for an outcome.',
  },

  // ── AI economics ──────────────────────────────────────────────────────
  {
    metric: 'aiCostShare',
    lenses: ['seriesA', 'growth'],
    segment: 'AI start-ups before large language models (founder interviews)',
    says: 'AI companies often spend 25% or more of revenue on cloud resources.',
    source: {
      publisher: 'Andreessen Horowitz',
      url: 'https://a16z.com/the-new-business-of-ai-and-how-its-different-from-traditional-software/',
      date: '2020-02-16',
      sample: 'several founder interviews',
    },
    fit: 'differs',
    fitNote: 'All cloud spend, not model calls alone; anecdotal and from 2020.',
  },
  {
    metric: 'aiCostShare',
    lenses: ['seriesA', 'growth'],
    segment: 'Private B2B SaaS, hosting cost (a baseline without AI)',
    says: 'Median hosting spend 5% of ARR.',
    source: {
      publisher: 'SaaS Capital',
      url: 'https://www.saas-capital.com/blog-posts/spending-benchmarks-for-private-b2b-saas-companies/',
      date: '2026-06-10',
      sample: '1,000+ private B2B SaaS companies, March 2026',
    },
    fit: 'differs',
    fitNote: 'Hosting, not AI models: what serving software cost before models were part of it.',
  },

  // ── Reliability and engineering ───────────────────────────────────────
  {
    metric: 'deployFrequency',
    lenses: ['seriesA', 'growth'],
    segment: 'Software teams surveyed by DORA, 2024',
    says: 'Elite: on demand, several a day (19% of teams). High: daily to weekly (22%). Medium: weekly to monthly (35%). Low: monthly to every six months (25%).',
    quote: 'Deployment frequency: how often application changes are deployed to production.',
    source: {
      publisher: 'Google Cloud, DORA',
      url: DORA_2024,
      date: '2024',
      sample: 'nearly 3,000 professionals, self-reported',
    },
    fit: 'close',
    fitNote: 'Answered in buckets by survey; here counted per week.',
  },
  {
    metric: 'changeFailure',
    lenses: ['seriesA', 'growth'],
    segment: 'Software teams surveyed by DORA, 2024',
    says: 'Elite 5%, high 20%, medium 10%, low 40%. Clusters form on all four measures together, so medium can beat high on this one.',
    quote:
      'Change fail rate: the percentage of deployments that cause failures in production, requiring hotfixes or rollbacks.',
    source: {
      publisher: 'Google Cloud, DORA',
      url: DORA_2024,
      date: '2024',
      sample: 'nearly 3,000 professionals, self-reported',
    },
    fit: 'close',
    fitNote: 'Same definition; DORA gives no window, here 90 days.',
  },
  {
    metric: 'mttr',
    lenses: ['seriesA', 'growth'],
    segment: 'Software teams surveyed by DORA, 2024',
    says: 'Recovery from a failed deployment: elite under an hour; high and medium under a day; low one week to one month.',
    quote:
      'Failed deployment recovery time: the time it takes to recover from a failed deployment.',
    source: {
      publisher: 'Google Cloud, DORA',
      url: DORA_2024,
      date: '2024',
      sample: 'nearly 3,000 professionals, self-reported',
    },
    fit: 'differs',
    fitNote: 'Failed deployments only; here every incident.',
  },
  {
    metric: 'availability',
    lenses: [],
    segment: "Google's Site Reliability Engineering guidance",
    says: 'Availability as the request success rate. 99.99% allows 52.56 minutes down a year; 100% is probably never the right target.',
    quote: 'we define availability in terms of the request success rate',
    source: {
      publisher: 'Google, Site Reliability Engineering',
      url: 'https://sre.google/sre-book/embracing-risk/',
      date: '2016',
    },
    fit: 'same',
    fitNote: 'Guidance with examples, not a survey of what companies reach.',
  },
  {
    metric: 'availability',
    lenses: [],
    segment: "A large cloud's contract level (Amazon EC2, per region)",
    says: 'At least 99.99% monthly uptime per region; 99.5% for a single instance. Below that, service credits.',
    quote:
      'make Amazon EC2 available for each AWS region with a Monthly Uptime Percentage of at least 99.99%',
    source: {
      publisher: 'Amazon Web Services',
      url: 'https://aws.amazon.com/compute/sla/',
      date: '2022-05-25',
    },
    fit: 'differs',
    fitNote: 'A contract promise of uptime, not a measure of requests served.',
  },
  {
    metric: 'p95',
    lenses: [],
    segment: 'Web pages, time to first byte (Google)',
    says: '0.8 seconds or less is good; over 1.8 seconds is poor; judged at the 75th percentile of page loads.',
    quote:
      'Good TTFB values are 0.8 seconds or less, and poor values are greater than 1.8 seconds.',
    source: {
      publisher: 'Google, web.dev',
      url: 'https://web.dev/articles/ttfb',
      date: 'read 2026-12',
    },
    fit: 'differs',
    fitNote:
      'Measured in the browser with network time, at the 75th percentile; here server time at the 95th, slowest day.',
  },
  {
    metric: 'p95',
    lenses: [],
    segment: 'How people perceive waiting (Jakob Nielsen)',
    says: '0.1 second feels instant; 1 second keeps the flow of thought; 10 seconds is the limit of attention.',
    source: {
      publisher: 'Nielsen Norman Group',
      author: 'Jakob Nielsen',
      url: 'https://www.nngroup.com/articles/response-times-3-important-limits/',
      date: '1993',
    },
    fit: 'differs',
    fitNote: 'Limits of perception, not a server benchmark.',
  },

  // ── Support and satisfaction ──────────────────────────────────────────
  {
    metric: 'firstReply',
    lenses: [],
    segment: 'Freshworks customers with 1–250 employees, tickets',
    says: 'Median first response 2 h 22 min; the best fifth 18 min. Chat: 55 s median.',
    source: {
      publisher: 'Freshworks',
      url: FRESHWORKS_2024,
      date: 'data Jan 2023 – Apr 2024',
      sample: '17,000+ accounts, 19M tickets',
    },
    fit: 'close',
    fitNote: 'Business hours; here clock hours, which read longer over nights and weekends.',
  },
  {
    metric: 'firstReply',
    lenses: [],
    segment: 'What customers expect by e-mail (compiled by Zendesk)',
    says: 'E-mail: 12 hours or less good, 4 hours better, 1 hour best.',
    source: {
      publisher: 'Zendesk',
      url: 'https://www.zendesk.com/blog/first-reply-time/',
      date: 'updated 2026-01-15',
    },
    fit: 'close',
    fitNote: 'Expectations compiled from several third parties, not measured replies.',
    marks: [
      { label: 'Zendesk\'s "good"', value: 12, dir: 'atMost' },
      { label: 'Zendesk\'s "better"', value: 4, dir: 'atMost' },
      { label: 'Zendesk\'s "best"', value: 1, dir: 'atMost' },
    ],
  },
  {
    metric: 'nps',
    lenses: [],
    segment: 'SaaS companies surveying with Survicate, 2026',
    says: 'SaaS: lowest quarter 6, median 33, top quarter 49. Education (8 companies only): 17 / 43 / 67.',
    source: {
      publisher: 'Survicate',
      url: 'https://survicate.com/nps-benchmarks/',
      date: '2026',
      sample: '76 SaaS companies, 387 surveys',
    },
    fit: 'same',
    marks: [
      { label: "Survicate's SaaS median", value: 33, dir: 'atLeast' },
      { label: "Survicate's SaaS top quarter", value: 49, dir: 'atLeast' },
    ],
  },
  {
    metric: 'nps',
    lenses: [],
    segment: 'B2B software companies surveying with Retently',
    says: 'Average 41 for B2B software and SaaS; industries range from 26 to 68.',
    quote: 'B2B Software & SaaS companies which enjoy a convincing average NPS of 41',
    source: {
      publisher: 'Retently',
      url: 'https://www.retently.com/blog/good-net-promoter-score/',
      date: '2026-04-15',
      sample: 'industries with more than 10 Retently clients',
    },
    fit: 'same',
  },

  // ── Team ──────────────────────────────────────────────────────────────
  {
    metric: 'arrPerFte',
    lenses: ['seriesA', 'growth'],
    segment: 'Private SaaS, 2026 survey',
    says: 'Median $141,125 per full-time person; $109,644 at $1–3M ARR.',
    quote: 'median ARR per full-time equivalent (FTE)',
    source: {
      publisher: 'SaaS Capital',
      url: 'https://www.saas-capital.com/blog-posts/revenue-per-employee-benchmarks-for-private-saas-companies/',
      date: '2026-07-30',
      sample: '1,000+ companies, March 2026',
    },
    fit: 'close',
    fitNote: 'US dollars; SaaS Capital does not say whether contractors count.',
  },

  // ── Cash and debt ─────────────────────────────────────────────────────
  {
    metric: 'runway',
    lenses: ['lender'],
    segment: 'Venture debt from First Citizens (formerly SVB)',
    says: 'Lenders expect at least 12 months of runway without the loan; the debt should add about 6.',
    quote:
      'most lenders expect you to have at least 12 months of organic runway in addition to the debt.',
    source: {
      publisher: 'First Citizens Bank',
      url: 'https://innovation.firstcitizens.com/business-banking/lending/venture-debt',
      date: 'undated page, read 2026-12',
    },
    fit: 'close',
    fitNote: 'Runway without the loan; here cash includes any loan drawn.',
    marks: [{ label: "First Citizens' lending line", value: 12, dir: 'atLeast' }],
  },
  {
    metric: 'runway',
    lenses: ['seed', 'seriesA'],
    segment: "Start-ups after raising (one US investor's guidance)",
    says: 'A round should fund 18–24 months; start raising with 12–18 months left.',
    quote: 'A round should fund 18 to 24 months of post-close runway',
    source: {
      publisher: 'CRV',
      url: 'https://www.crv.com/content/startup-runway',
      date: '2026-08-18',
    },
    fit: 'same',
    marks: [
      { label: 'CRV\'s "start raising" line', value: 12, dir: 'atLeast' },
      { label: "CRV's post-round minimum", value: 18, dir: 'atLeast' },
    ],
  },
  {
    metric: 'runway',
    lenses: ['seed'],
    segment: 'US start-ups, seed to Series A (Carta data)',
    says: 'Median time from seed to Series A: 664 days (about 22 months) in Q3 2026, down from 869 in early 2025.',
    quote:
      'Median time from seed to Series A was 664 days in Q3 2026, down from a peak of 869 in early 2025.',
    source: {
      publisher: 'Carta',
      url: 'https://www.saastr.com/5-interesting-learnings-from-cartas-q3-2026-data-100b-raised-in-six-months-21-fewer-deals-and-1-in-3-series-a-rounds-is-a-bridge/',
      date: 'Q3 2026',
      via: "SaaStr's write-up; Carta's pages did not open",
    },
    fit: 'differs',
    fitNote: 'Time between rounds, not runway: how long the money may need to last.',
  },
  {
    metric: 'runway',
    lenses: ['seed', 'lender'],
    segment: 'Start-ups running out of money (Y Combinator)',
    says: 'Under 2 months is the point of no return.',
    quote: '<2 months is the point of no return',
    source: {
      publisher: 'Y Combinator',
      author: 'Dalton Caldwell',
      url: 'https://www.ycombinator.com/blog/advice-startups-running-out-of-money',
      date: '2015-01-22',
    },
    fit: 'same',
    marks: [{ label: "YC's point of no return", value: 2, dir: 'atLeast' }],
  },
  {
    metric: 'debt',
    lenses: ['lender'],
    segment: 'Venture debt size (lenders and advisers disagree on the range)',
    says: '20–40% of the last equity round (First Citizens); 20–35% (Kruze); 20–50% (Mercury).',
    quote:
      'A common range of venture debt is 20-40% of your last equity round or 6-8% of your post-money valuation.',
    source: {
      publisher: 'First Citizens Bank',
      url: 'https://innovation.firstcitizens.com/business-banking/lending/venture-debt',
      date: 'undated page, read 2026-12',
    },
    fit: 'differs',
    fitNote: 'Relative to the last equity round, which the kit does not know.',
  },
  {
    metric: 'debtService',
    lenses: ['lender'],
    segment: 'Venture debt (First Citizens)',
    says: 'Keep debt service below 25% of net monthly burn.',
    quote: 'consider keeping debt service below 25%',
    source: {
      publisher: 'First Citizens Bank',
      author: 'Dax Williamson',
      url: 'https://innovation.firstcitizens.com/business-growth/access-to-capital/right-amount-of-venture-debt',
      date: '2023-09-22',
    },
    fit: 'differs',
    fitNote: 'A share of net burn; here the amount. Divide by net burn to compare.',
  },
  {
    metric: 'covenantHeadroom',
    lenses: ['lender'],
    segment: 'Debt covenants (RBCx)',
    says: 'A liquidity-to-burn covenant usually requires at least 3–6 months of runway; cure periods 30–60 days.',
    quote:
      'a liquidity to cash burn covenant will usually require at least three to six months of cash runway',
    source: {
      publisher: 'RBCx (Royal Bank of Canada)',
      url: 'https://www.rbcx.com/ideas/startup-insights/understanding-debt-covenants-and-how-they-can-affect-startups/',
      date: '2023-12-14',
    },
    fit: 'differs',
    fitNote: 'What covenants require, not how much headroom companies keep.',
  },
  {
    metric: 'covenantHeadroom',
    lenses: ['lender'],
    segment: 'Venture debt without covenants (First Citizens; WTI)',
    says: 'Some lenders set none: First Citizens says venture debt typically has no covenants; WTI says it sets no financial covenants and no minimum cash.',
    quote: "Venture debt typically doesn't come with covenants",
    source: {
      publisher: 'First Citizens Bank',
      author: 'Alicia Fuller',
      url: 'https://innovation.firstcitizens.com/startup-insights/venture-debt/when-to-raise-venture-debt',
      date: 'undated page, read 2026-12',
    },
    fit: 'differs',
    fitNote: 'Lenders differ: Kruze, Blakes and RBCx describe covenants as common.',
  },
  {
    metric: 'selfFunding',
    lenses: ['grantor'],
    segment: 'US non-profits (Candid)',
    says: 'Earned income is 71% of all non-profit revenue (2022); 51% of 3,888 surveyed non-profits earn any.',
    quote: 'earned income accounted for 71% of total nonprofit revenue',
    source: {
      publisher: 'Candid',
      author: 'Stephanie Wormington',
      url: 'https://candid.org/blogs/diversifying-revenue-sources-where-nonprofits-find-funding/',
      date: '2026-04-07',
    },
    fit: 'differs',
    fitNote:
      'A share of revenue across the sector, skewed by large earners; here revenue ÷ costs of one company.',
  },
  {
    metric: 'selfFunding',
    lenses: ['grantor'],
    segment: 'Innosuisse start-up innovation projects (Switzerland)',
    says: 'Innosuisse covers at most 70% of direct project costs; the start-up pays at least 30% itself. Eligible: under 50 FTE, at most 5 years old.',
    quote: 'Your start-up pays at least 30 per cent of the costs itself as its own contribution.',
    source: {
      publisher: 'Innosuisse',
      url: 'https://www.innosuisse.admin.ch/en/start-up-innovation-projects',
      date: 'read 2026-12',
    },
    fit: 'differs',
    fitNote: "Own share of one project's costs, not of the company's.",
  },
];

const byMetric = new Map<string, Benchmark[]>();
for (const b of BENCHMARKS) byMetric.set(b.metric, [...(byMetric.get(b.metric) ?? []), b]);

/** Benchmarks for a figure: those that speak to this reader first, then those for any stage, then the rest. */
export function benchmarksFor(
  metric: string,
  lens?: LensId,
): { forReader: Benchmark[]; others: Benchmark[] } {
  const all = byMetric.get(metric) ?? [];
  if (!lens || lens === 'everything' || lens === 'operate') return { forReader: all, others: [] };
  const forReader = all.filter((b) => b.lenses.length === 0 || b.lenses.includes(lens));
  return { forReader, others: all.filter((b) => !forReader.includes(b)) };
}

/**
 * Where a value stands against one benchmark's marks, in the source's own
 * words: the strictest mark it meets, and the first it does not. Null when
 * the benchmark does not fit closely enough to place anything against it.
 */
export function placeOf(
  value: number | null,
  b: Benchmark,
): { meets: Mark | null; short: Mark | null } | null {
  if (value === null || !Number.isFinite(value) || b.fit === 'differs' || !b.marks?.length)
    return null;
  const meetsMark = (m: Mark) => (m.dir === 'atLeast' ? value >= m.value : value <= m.value);
  // Order from loosest to strictest.
  const ordered = [...b.marks].sort((a, c) =>
    a.dir === 'atLeast' ? a.value - c.value : c.value - a.value,
  );
  let meets: Mark | null = null;
  let short: Mark | null = null;
  for (const m of ordered) {
    if (meetsMark(m)) meets = m;
    else if (!short) short = m;
  }
  return { meets, short };
}
