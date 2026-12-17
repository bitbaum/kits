import type { Stream, Unit } from './types.js';

/**
 * THE CATALOG: every figure the kit knows, what it is for, and what it needs.
 *
 * One catalog serves every reader. A founder running the week, a seed
 * investor, a Series A partner, a growth fund, a venture lender or bank, a
 * foundation: each reads a LENS (`lenses.ts`) that picks its headline figures
 * and the order of the domains, out of this one list. The figures themselves
 * are computed once, the same way for all of them.
 *
 * PROGRESSIVE BY TIER. `tier` 1 is what a reader of that domain looks at
 * first; 2 is the next question they ask; 3 is the detail behind it. A view
 * shows tier 1 and folds the rest away.
 *
 * HONEST ABOUT WHAT IS NOT KNOWN. `needs` names the fact streams a figure is
 * built from. A figure whose stream the app does not supply is "not
 * connected", shown apart with what would connect it, never as a zero.
 *
 * Words here are English and product-neutral; an app passes translations.
 */

export type Domain =
  | 'growth'
  | 'efficiency'
  | 'retention'
  | 'unit'
  | 'acquisition'
  | 'sales'
  | 'product'
  | 'ai'
  | 'reliability'
  | 'customers'
  | 'team'
  | 'capital';

export const DOMAINS: Record<Domain, { title: string; about: string }> = {
  growth: {
    title: 'Revenue and growth',
    about: 'How much comes in, how fast it grows, and how much of it repeats.',
  },
  efficiency: {
    title: 'Margin and burn',
    about:
      'What serving the product costs, what running the company costs, and how much growth each unit of burn buys.',
  },
  retention: {
    title: 'Retention',
    about: 'Whether paying customers stay, and whether they pay more or less over time.',
  },
  unit: { title: 'Unit economics', about: 'What a customer costs to win and what they are worth.' },
  acquisition: {
    title: 'Marketing and funnel',
    about: 'Where people come from and how many of them become customers.',
  },
  sales: {
    title: 'Sales pipeline',
    about: 'Deals with organisations: how many, how big, how often won, how long they take.',
  },
  product: {
    title: 'Engagement',
    about: 'Whether people use the product, come back, and form a habit.',
  },
  ai: { title: 'AI economics', about: 'What the AI models cost, per person and against revenue.' },
  reliability: {
    title: 'Reliability and engineering',
    about: 'Whether the product is up and fast, and how safely the team ships.',
  },
  customers: {
    title: 'Support and satisfaction',
    about: 'How quickly people get help and whether they would recommend the product.',
  },
  team: { title: 'Team', about: 'The people doing the work, and the revenue and burn per person.' },
  capital: {
    title: 'Cash and debt',
    about:
      "Money in the bank, how long it lasts, what is owed, and whether the lenders' conditions are met.",
  },
};

export type Definition = {
  id: string;
  domain: Domain;
  tier: 1 | 2 | 3;
  unit: Unit;
  /** Which way is good: a rise of an `up` figure is shown as good, of a `down` figure as bad. */
  better: 'up' | 'down' | 'none';
  needs: readonly Stream[];
  label: string;
  /** The formula in words, before any data: the computed figure states its own, with its months. */
  formula: string;
  /** Why a reader looks at it, in one sentence. */
  about: string;
};

const d = (
  id: string,
  domain: Domain,
  tier: 1 | 2 | 3,
  unit: Unit,
  better: Definition['better'],
  needs: readonly Stream[],
  label: string,
  formula: string,
  about: string,
): Definition => ({
  id,
  domain,
  tier,
  unit,
  better,
  needs,
  label,
  formula,
  about,
});

export const CATALOG: readonly Definition[] = [
  // ── Revenue and growth ────────────────────────────────────────────────────
  d(
    'mrr',
    'growth',
    1,
    'money',
    'up',
    ['payments'],
    'Monthly recurring revenue',
    'Recurring payments covering today, each per month it pays for.',
    'The size of the subscription business today.',
  ),
  d(
    'arr',
    'growth',
    1,
    'money',
    'up',
    ['payments'],
    'Annual run rate',
    'MRR × 12.',
    'The yardstick investors and lenders size a software company by.',
  ),
  d(
    'mrrGrowth',
    'growth',
    1,
    'percent',
    'up',
    ['payments'],
    'MRR growth, month on month',
    '(MRR at month end − at its start) ÷ MRR at its start.',
    'The pace of the business, month by month.',
  ),
  d(
    'cmgr3',
    'growth',
    2,
    'percent',
    'up',
    ['payments'],
    'Compounded monthly growth, 3 months',
    '(MRR now ÷ MRR three months earlier)^(1/3) − 1.',
    'Growth smoothed over a quarter, so one good month does not read as a trend.',
  ),
  d(
    'yoyGrowth',
    'growth',
    2,
    'percent',
    'up',
    ['payments'],
    'ARR growth, year on year',
    '(MRR at the last month end ÷ MRR a year earlier) − 1.',
    'The growth figure later-stage investors compare across companies.',
  ),
  d(
    'payingCustomers',
    'growth',
    1,
    'count',
    'up',
    ['payments'],
    'Paying customers',
    'Customers with a recurring payment covering today.',
    'How many people or organisations pay.',
  ),
  d(
    'arppu',
    'growth',
    2,
    'money',
    'up',
    ['payments'],
    'Revenue per paying customer (monthly)',
    'MRR ÷ paying customers.',
    'What a customer is worth a month; moves with pricing and plan mix.',
  ),
  d(
    'revenue',
    'growth',
    1,
    'money',
    'up',
    ['payments'],
    'Revenue',
    'Every payment spread over the time it pays for, in the last complete month.',
    'Recognised revenue, the top line of the profit and loss.',
  ),
  d(
    'recurringShare',
    'growth',
    2,
    'percent',
    'up',
    ['payments'],
    'Recurring share of revenue',
    'Revenue from subscriptions ÷ all revenue, last complete month.',
    'Recurring revenue is valued higher than one-time revenue.',
  ),
  d(
    'nonRecurringRevenue',
    'growth',
    3,
    'money',
    'none',
    ['payments'],
    'Non-recurring revenue',
    'One-time payments (passes, gifts, top-ups) in the last complete month.',
    'The part of revenue that does not repeat by itself.',
  ),
  d(
    'newMrr',
    'growth',
    2,
    'money',
    'up',
    ['payments'],
    'New MRR',
    'MRR from customers who had never paid before, last complete month.',
    'What acquisition added.',
  ),
  d(
    'expansionMrr',
    'growth',
    3,
    'money',
    'up',
    ['payments'],
    'Expansion MRR',
    'MRR added by customers who paid more than the month before.',
    'Growth from existing customers: upgrades and more seats.',
  ),
  d(
    'lostMrr',
    'growth',
    2,
    'money',
    'down',
    ['payments'],
    'Lost MRR',
    'MRR lost to cancellations and downgrades, last complete month.',
    'The leak the growth has to outrun.',
  ),
  d(
    'topCustomerShare',
    'growth',
    3,
    'percent',
    'down',
    ['payments'],
    "Largest customer's share of MRR",
    "The largest single customer's MRR ÷ all MRR.",
    'Concentration: lenders and investors discount revenue that hangs on one customer.',
  ),

  // ── Margin and burn ───────────────────────────────────────────────────────
  d(
    'grossMargin',
    'efficiency',
    1,
    'percent',
    'up',
    ['payments', 'costs'],
    'Gross margin',
    '(Revenue − cost of revenue) ÷ revenue, last complete month.',
    'How much of each unit of revenue is left after serving it.',
  ),
  d(
    'grossProfit',
    'efficiency',
    2,
    'money',
    'up',
    ['payments', 'costs'],
    'Gross profit',
    'Revenue − cost of revenue, last complete month.',
    'The money that pays for running and growing the company.',
  ),
  d(
    'cogs',
    'efficiency',
    2,
    'money',
    'down',
    ['costs'],
    'Cost of revenue',
    'AI models, payment fees, hosting and other costs of serving, last complete month.',
    'What serving the product costs.',
  ),
  d(
    'opex',
    'efficiency',
    2,
    'money',
    'down',
    ['costs'],
    'Operating costs',
    'Marketing, tools, people and other running costs, last complete month.',
    'What running and growing the company costs.',
  ),
  d(
    'operatingMargin',
    'efficiency',
    2,
    'percent',
    'up',
    ['payments', 'costs'],
    'Operating margin',
    '(Revenue − all costs) ÷ revenue, last complete month.',
    'Profit or loss as a share of revenue.',
  ),
  d(
    'netBurn',
    'efficiency',
    1,
    'money',
    'down',
    ['payments', 'costs'],
    'Net burn',
    'All costs − revenue, last complete month. Positive: cash going out.',
    'How fast the company spends money it does not earn.',
  ),
  d(
    'burnMultiple',
    'efficiency',
    1,
    'ratio',
    'down',
    ['payments', 'costs'],
    'Burn multiple',
    'Net burn over the last three complete months ÷ net new ARR over them.',
    'How much burn one unit of new annual revenue costs.',
  ),
  d(
    'ruleOf40',
    'efficiency',
    2,
    'percent',
    'up',
    ['payments', 'costs'],
    'Rule of 40',
    'MRR growth over a year + operating margin.',
    'Growth and profit together; read once a company has a year of revenue.',
  ),
  d(
    'magicNumber',
    'efficiency',
    3,
    'ratio',
    'up',
    ['payments', 'marketing'],
    'Sales efficiency (magic number)',
    'Net new ARR over the last three complete months ÷ marketing cost over the three before.',
    'How much new annual revenue each unit of marketing brings, a quarter later.',
  ),

  // ── Retention ─────────────────────────────────────────────────────────────
  d(
    'logoChurn',
    'retention',
    1,
    'percent',
    'down',
    ['payments'],
    'Customer churn (monthly)',
    "Customers paying at a month's start and not at its end ÷ those at its start, three months averaged.",
    'How many paying customers leave each month.',
  ),
  d(
    'revenueChurn',
    'retention',
    2,
    'percent',
    'down',
    ['payments'],
    'Revenue churn (monthly)',
    "(Churned + contracted MRR) ÷ MRR at the month's start, last complete month.",
    'The share of recurring revenue lost each month.',
  ),
  d(
    'grr',
    'retention',
    1,
    'percent',
    'up',
    ['payments'],
    'Gross revenue retention',
    '(Start MRR − contraction − churn) ÷ start MRR, last complete month.',
    'Revenue kept, before any upsell: the floor of the business.',
  ),
  d(
    'nrr',
    'retention',
    1,
    'percent',
    'up',
    ['payments'],
    'Net revenue retention',
    '(Start MRR + expansion − contraction − churn) ÷ start MRR, last complete month.',
    'Over 100% means existing customers grow revenue by themselves.',
  ),
  d(
    'quickRatio',
    'retention',
    2,
    'ratio',
    'up',
    ['payments'],
    'SaaS quick ratio',
    '(New + expansion + returning MRR) ÷ (contraction + churned MRR).',
    'MRR gained for every unit of MRR lost.',
  ),
  d(
    'refundRate',
    'retention',
    3,
    'percent',
    'down',
    ['payments'],
    'Refunds',
    'Refunded amounts ÷ amounts paid, last 90 days.',
    'Money given back: a sign of disappointed or mistaken buyers.',
  ),

  // ── Unit economics ────────────────────────────────────────────────────────
  d(
    'cac',
    'unit',
    1,
    'money',
    'down',
    ['payments', 'marketing'],
    'Customer acquisition cost',
    'Marketing cost ÷ new paying customers, last complete month.',
    'What one new paying customer costs to win.',
  ),
  d(
    'ltv',
    'unit',
    2,
    'money',
    'up',
    ['payments', 'costs'],
    'Customer lifetime value',
    'Revenue per paying customer × gross margin ÷ monthly churn.',
    'The gross profit a customer brings over their life.',
  ),
  d(
    'ltvToCac',
    'unit',
    1,
    'ratio',
    'up',
    ['payments', 'costs', 'marketing'],
    'LTV to CAC',
    'Lifetime value ÷ acquisition cost.',
    'Whether winning customers pays off.',
  ),
  d(
    'payback',
    'unit',
    1,
    'months',
    'down',
    ['payments', 'costs', 'marketing'],
    'CAC payback',
    'Acquisition cost ÷ (revenue per paying customer × gross margin).',
    'How many months a customer takes to repay what winning them cost.',
  ),

  // ── Marketing and funnel ──────────────────────────────────────────────────
  d(
    'visits',
    'acquisition',
    2,
    'count',
    'up',
    ['visits'],
    'Site visits',
    'Visits to the public site, last complete month.',
    'The top of the funnel.',
  ),
  d(
    'visitToSignup',
    'acquisition',
    1,
    'percent',
    'up',
    ['visits', 'signups'],
    'Visit to sign-up',
    'Sign-ups ÷ visits, last complete month.',
    'How well the site turns visitors into users.',
  ),
  d(
    'signups',
    'acquisition',
    1,
    'count',
    'up',
    ['signups'],
    'Sign-ups',
    'Accounts created in the last complete month.',
    'New people trying the product.',
  ),
  d(
    'conversion',
    'acquisition',
    1,
    'percent',
    'up',
    ['signups', 'payments'],
    'Sign-up to paying within 30 days',
    'Sign-ups of 30–60 days ago who paid within 30 days ÷ all of them.',
    'How well the product turns users into customers.',
  ),
  d(
    'marketingSpend',
    'acquisition',
    2,
    'money',
    'none',
    ['marketing'],
    'Marketing spend',
    'Marketing costs accrued in the last complete month.',
    'What was spent to be found.',
  ),
  d(
    'costPerSignup',
    'acquisition',
    2,
    'money',
    'down',
    ['marketing', 'signups'],
    'Cost per sign-up',
    'Marketing cost ÷ sign-ups, last complete month.',
    'What one new user costs, before they pay.',
  ),

  // ── Sales pipeline ────────────────────────────────────────────────────────
  d(
    'pipeline',
    'sales',
    1,
    'money',
    'up',
    ['deals'],
    'Open pipeline',
    'Yearly value of the deals still open.',
    'Revenue the sales team is working towards.',
  ),
  d(
    'winRate',
    'sales',
    1,
    'percent',
    'up',
    ['deals'],
    'Win rate',
    'Deals won ÷ deals closed, last 180 days.',
    'How often a closed deal is a won deal.',
  ),
  d(
    'salesCycle',
    'sales',
    2,
    'days',
    'down',
    ['deals'],
    'Sales cycle',
    'Median days from opening to winning, deals won in the last 180 days.',
    'How long an organisation takes to buy.',
  ),
  d(
    'dealSize',
    'sales',
    2,
    'money',
    'up',
    ['deals'],
    'Average deal size',
    'Average yearly value of deals won in the last 180 days.',
    'What one organisation is worth a year.',
  ),

  // ── Engagement ───────────────────────────────────────────────────────────────
  d(
    'mau',
    'product',
    1,
    'count',
    'up',
    ['activity'],
    'Monthly active people',
    'Distinct people active in the last 30 days.',
    'How many people use the product.',
  ),
  d(
    'wau',
    'product',
    2,
    'count',
    'up',
    ['activity'],
    'Weekly active people',
    'Distinct people active in the last 7 days.',
    'Activity this week.',
  ),
  d(
    'dau',
    'product',
    2,
    'count',
    'up',
    ['activity'],
    'Daily active people',
    'Distinct people active today (UTC).',
    'Activity today.',
  ),
  d(
    'stickiness',
    'product',
    1,
    'percent',
    'up',
    ['activity'],
    'Stickiness (DAU / MAU)',
    'Average daily active people over 30 days ÷ monthly active people.',
    'How much of a habit the product is.',
  ),
  d(
    'activation',
    'product',
    1,
    'percent',
    'up',
    ['signups', 'activity'],
    'Activation',
    'Sign-ups of 7–37 days ago active on two or more days in their first week ÷ all of them.',
    'Whether new people get far enough to come back.',
  ),
  d(
    'returnNextMonth',
    'product',
    1,
    'percent',
    'up',
    ['signups', 'activity'],
    'Back the next month',
    'People who started in the month before last and were active last month ÷ all who started then.',
    'Early retention, the figure seed investors ask for first.',
  ),
  d(
    'peopleServed',
    'product',
    2,
    'count',
    'up',
    ['activity'],
    'People served, 12 months',
    'Distinct people active in the last 365 days.',
    'Reach: how many people the product helped this year.',
  ),

  // ── AI economics ──────────────────────────────────────────────────────────
  d(
    'aiCostPerActive',
    'ai',
    1,
    'money',
    'down',
    ['costs', 'activity'],
    'AI cost per active person',
    'AI model cost last complete month ÷ people active that month.',
    "What one person's use of the models costs.",
  ),
  d(
    'aiCostShare',
    'ai',
    1,
    'percent',
    'down',
    ['costs', 'payments'],
    'AI cost, share of revenue',
    'AI model cost ÷ revenue, last complete month.',
    'Whether the models eat the margin.',
  ),
  d(
    'aiCost',
    'ai',
    2,
    'money',
    'down',
    ['costs'],
    'AI model cost',
    'AI model cost accrued in the last complete month.',
    'The bill for the models.',
  ),

  // ── Reliability and engineering ───────────────────────────────────────────
  d(
    'availability',
    'reliability',
    1,
    'percent',
    'up',
    ['service'],
    'Availability, 30 days',
    'Requests served without error ÷ all requests, last 30 days.',
    'Whether the product is there when people come.',
  ),
  d(
    'errorRate',
    'reliability',
    2,
    'percent',
    'down',
    ['service'],
    'Error rate, 30 days',
    'Failed requests ÷ all requests, last 30 days.',
    'How often something breaks.',
  ),
  d(
    'p95',
    'reliability',
    2,
    'ms',
    'down',
    ['service'],
    'Response time (95th percentile)',
    "The slowest day's 95th-percentile response time in the last 30 days.",
    'How slow the product is for the unlucky one in twenty.',
  ),
  d(
    'incidents',
    'reliability',
    1,
    'count',
    'down',
    ['incidents'],
    'Incidents, 30 days',
    'Outages and severe degradations that started in the last 30 days.',
    'How often the product fails visibly.',
  ),
  d(
    'mttr',
    'reliability',
    2,
    'hours',
    'down',
    ['incidents'],
    'Time to restore',
    "Median hours from an incident's start to its end, last 90 days.",
    'How fast the team recovers.',
  ),
  d(
    'deployFrequency',
    'reliability',
    1,
    'count',
    'up',
    ['deploys'],
    'Releases per week',
    'Releases to production over the last 28 days ÷ 4.',
    'How quickly the team ships improvements.',
  ),
  d(
    'changeFailure',
    'reliability',
    2,
    'percent',
    'down',
    ['deploys'],
    'Change failure rate',
    'Releases rolled back or hot-fixed ÷ all releases, last 90 days.',
    'How safely the team ships.',
  ),

  // ── Support and satisfaction ──────────────────────────────────────────────
  d(
    'nps',
    'customers',
    1,
    'score',
    'up',
    ['surveys'],
    'Net promoter score',
    'Share answering 9–10 − share answering 0–6, last 90 days, on −100 to 100.',
    'Whether people would recommend the product.',
  ),
  d(
    'firstReply',
    'customers',
    2,
    'hours',
    'down',
    ['tickets'],
    'First reply time',
    'Median hours to the first answer, requests of the last 30 days.',
    'How long someone waits for help.',
  ),
  d(
    'ticketsPerActive',
    'customers',
    3,
    'count',
    'down',
    ['tickets', 'activity'],
    'Requests per 100 active people',
    'Support requests in the last 30 days ÷ monthly active people × 100.',
    'How often people get stuck.',
  ),

  // ── Team ──────────────────────────────────────────────────────────────────
  d(
    'headcount',
    'team',
    1,
    'count',
    'none',
    ['headcount'],
    'Team (full-time equivalent)',
    'People working on the company today, in full-time equivalents.',
    'The size of the team.',
  ),
  d(
    'arrPerFte',
    'team',
    2,
    'money',
    'up',
    ['headcount', 'payments'],
    'ARR per person',
    'Annual run rate ÷ full-time equivalents.',
    'How much revenue each person on the team carries.',
  ),
  d(
    'burnPerFte',
    'team',
    3,
    'money',
    'down',
    ['headcount', 'payments', 'costs'],
    'Net burn per person',
    'Net burn of the last complete month ÷ full-time equivalents.',
    'What each person costs beyond what they bring in.',
  ),

  // ── Cash and debt ─────────────────────────────────────────────────────────
  d(
    'cash',
    'capital',
    1,
    'money',
    'up',
    ['cash'],
    'Cash',
    'The latest bank balance entered.',
    'What the company can spend.',
  ),
  d(
    'runway',
    'capital',
    1,
    'months',
    'up',
    ['cash', 'payments', 'costs'],
    'Runway',
    'Cash ÷ average net burn of the last three complete months.',
    "How long the money lasts at today's burn.",
  ),
  d(
    'selfFunding',
    'capital',
    2,
    'percent',
    'up',
    ['payments', 'costs'],
    'Self-funding',
    'Revenue ÷ all costs, last complete month.',
    'How much of its own costs the company already pays itself.',
  ),
  d(
    'debt',
    'capital',
    1,
    'money',
    'down',
    ['loans'],
    'Debt outstanding',
    'Sum of the latest balances of every loan.',
    'What is owed.',
  ),
  d(
    'cashToDebt',
    'capital',
    2,
    'ratio',
    'up',
    ['cash', 'loans'],
    'Cash to debt',
    'Cash ÷ debt outstanding.',
    'Whether the debt could be repaid from the bank today.',
  ),
  d(
    'debtService',
    'capital',
    2,
    'money',
    'down',
    ['loans'],
    'Debt service per month',
    'Interest and principal due each month, all loans.',
    'The fixed monthly cost of borrowing.',
  ),
  d(
    'dscr',
    'capital',
    3,
    'ratio',
    'up',
    ['loans', 'payments', 'costs'],
    'Debt service coverage',
    '(Revenue − all costs) of the last complete month ÷ monthly debt service.',
    'Whether operations pay the lenders; below 1, cash pays them.',
  ),
  d(
    'covenantHeadroom',
    'capital',
    1,
    'percent',
    'up',
    ['loans', 'cash', 'payments', 'costs'],
    'Covenant headroom',
    "The smallest margin above any lender's minimum (cash, runway, MRR), as a share of that minimum. Below zero: breached.",
    'How close the company is to breaking a loan condition.',
  ),
];

export const BY_ID: ReadonlyMap<string, Definition> = new Map(CATALOG.map((x) => [x.id, x]));

/** What to connect, per stream: the sentence a view shows beside the figures waiting for it. */
export const STREAMS: Record<Stream, { title: string; connect: string }> = {
  payments: { title: 'Payments', connect: 'Pass every charge, with the period it pays for.' },
  costs: {
    title: 'Costs',
    connect: 'Record costs by category: cost of revenue and operating costs.',
  },
  marketing: {
    title: 'Marketing spend',
    connect: 'Record marketing costs (ideally by channel) on the costs page.',
  },
  cash: { title: 'Bank balance', connect: 'Enter the bank balance, at least once a month.' },
  signups: { title: 'Sign-ups', connect: 'Pass when each person started.' },
  activity: { title: 'Activity', connect: 'Pass a sign of use per person and day.' },
  visits: {
    title: 'Web analytics',
    connect: "Connect the site's visit counts (a privacy-friendly analytics tool).",
  },
  service: {
    title: 'Service health',
    connect:
      'Count requests, failures and response times per day (from the server logs or the host).',
  },
  incidents: {
    title: 'Incidents',
    connect: 'Record each outage with its start and end (a status page does this).',
  },
  deploys: {
    title: 'Releases',
    connect: 'Record each release to production, and whether it had to be undone.',
  },
  headcount: { title: 'Team', connect: 'Enter the team size in full-time equivalents.' },
  loans: {
    title: 'Loans',
    connect: 'Enter each loan: lender, balance, monthly payment and its covenants.',
  },
  deals: {
    title: 'Sales pipeline',
    connect: 'Connect the deals with organisations: opened, value, closed, won.',
  },
  tickets: {
    title: 'Support',
    connect: 'Connect the support inbox: when each request came and was first answered.',
  },
  surveys: {
    title: 'Surveys',
    connect: 'Ask "How likely are you to recommend us?" and pass the answers.',
  },
};

/**
 * WHERE A FIGURE DEPARTS FROM COMMON USAGE. Investors and lenders name
 * this as their first diligence problem: the same word, a different
 * calculation (docs/product/executive-portal-research-2026-12-14.md). Every
 * definition sheet and pack prints these beside the formula, so a reader
 * never has to guess.
 */
export const DEPARTURES: Record<string, string> = {
  mrr: 'Counts what is paid for today: a yearly plan as a twelfth a month; a contract not yet paid for is not counted.',
  arr: 'Run rate of recurring revenue only (MRR × 12). Not contracted ARR, and one-time revenue is left out; some companies call any revenue × 12 "ARR".',
  revenue:
    'Accrual: each payment spread over the period it pays for, not cash collected in the month.',
  grossMargin:
    'Cost of revenue is AI model calls, payment fees, hosting and other serving costs; people are counted in operating costs.',
  burnMultiple:
    'Net burn (costs − revenue, accrued) over three months, not accounting operating loss.',
  ruleOf40: 'Growth plus operating margin; others use EBITDA margin or free-cash-flow margin.',
  magicNumber:
    'Divides by marketing cost only; the usual definition divides by sales and marketing, so this reads higher.',
  logoChurn: 'Monthly, averaged over three months. Yearly churn is not twelve times this.',
  revenueChurn: 'Gross: churned and contracted MRR only; expansion is not netted off.',
  grr: 'One month, not the usual twelve. A month at 99% compounds to about 89% a year.',
  nrr: 'One month, not the usual twelve.',
  ltv: 'Gross profit per customer ÷ monthly churn, not discounted and not capped.',
  conversion: 'Paid within 30 days of signing up; many benchmarks count six months.',
  activation: "This kit's own definition: active on two or more days in the first week.",
  stickiness: 'Average daily active people over 30 days ÷ monthly active people.',
  runway: "At today's burn, assuming no growth; cash includes any loan drawn.",
  covenantHeadroom:
    "Uses this kit's cash, runway and MRR. A loan agreement may define them otherwise: compare the definitions in the pack with the agreement.",
};

/** The date of the definitions in force. Bumped with every entry in `DEFINITION_CHANGES`. */
export const DEFINITIONS_VERSION = '2026-12-14';

/** Every change to a published definition, newest first, so a reader is told rather than left to notice. */
export const DEFINITION_CHANGES: readonly {
  date: string;
  ids: readonly string[];
  change: string;
}[] = [{ date: '2026-12-14', ids: [], change: 'First published definitions.' }];
