/** The pack's and definition sheet's words (`pack.tsx`), apart from it so an app's dictionary can import them without React. */
export type PackWords = {
  preparedFor: (reader: string) => string;
  asOf: (date: string) => string;
  definitionsOf: (version: string) => string;
  print: string;
  tiesTitle: string;
  tiesAll: (n: number) => string;
  tiesFail: (failed: number, n: number) => string;
  tiesLead: string;
  headlineTitle: string;
  figure: string;
  value: string;
  change: string;
  basis: string;
  cases: string;
  notConnected: string;
  covenantsTitle: string;
  covenantsLead: string;
  lender: string;
  test: { minCash: string; minRunwayMonths: string; minMrr: string };
  threshold: string;
  actual: string;
  headroom: string;
  status: { pass: string; breach: string; unknown: string };
  inputs: string;
  definitionUsed: string;
  statementsTitle: string;
  definitionsTitle: string;
  definitionsLead: string;
  formula: string;
  departs: string;
  changesTitle: string;
  domainOf: string;
};

export const PACK_ENGLISH: PackWords = {
  preparedFor: (reader) => `Prepared for: ${reader}`,
  asOf: (date) => `As of ${date}`,
  definitionsOf: (version) => `Definitions of ${version}`,
  print: 'Print or save as PDF',
  tiesTitle: 'Checked before sending',
  tiesAll: (n) =>
    `All ${n} figures that are stated twice, or that one statement implies from another, tie.`,
  tiesFail: (failed, n) => `${failed} of ${n} checks do not tie. Do not send until they do.`,
  tiesLead:
    "Each figure is recomputed from the statements and compared: ARR against MRR, every month's MRR bridge, headline revenue, burn and margin against the P&L, runway against cash and burn.",
  headlineTitle: 'The figures this reader looks at first',
  figure: 'Figure',
  value: 'Value',
  change: 'vs. month before',
  basis: 'Basis',
  cases: 'Cases',
  notConnected: 'not measured',
  covenantsTitle: 'Covenants, with the working',
  covenantsLead:
    'Every covenant entered with the loans, the figure tested, its inputs, the threshold and the headroom. Headroom is (actual − threshold) ÷ threshold; below zero is a breach.',
  lender: 'Lender',
  test: { minCash: 'Minimum cash', minRunwayMonths: 'Minimum runway', minMrr: 'Minimum MRR' },
  threshold: 'Threshold',
  actual: 'Actual',
  headroom: 'Headroom',
  status: { pass: 'Met', breach: 'Breached', unknown: 'Cannot be tested' },
  inputs: 'Inputs',
  definitionUsed: 'Definition used',
  statementsTitle: 'Statements',
  definitionsTitle: 'Definitions',
  definitionsLead:
    'How every figure in this pack is computed, and where it departs from common usage. Changes are dated and listed below.',
  formula: 'How it is computed',
  departs: 'Departs from common usage',
  changesTitle: 'Changes to the definitions',
  domainOf: 'Area',
};
