import { LATEST_AFR_MONTH } from "./afr";
import type { Inputs, Property, Scenario } from "./types";

let seq = 0;
export const newId = (): string => `s${Date.now().toString(36)}${(seq++).toString(36)}`;

export const DEFAULT_PROPERTY: Property = {
  label: "Washington DC condo",
  price: 525_000,

  closingCostPct: 3.0,

  taxMode: "rate",
  taxRatePct: 0.85,
  taxAnnual: 4_462,
  assessedPctOfPrice: 100,
  taxExemption: 0,

  insuranceAnnual: 900,
  hoaMonthly: 525,
  hoaSpecialAssessmentMonthly: 0,
  hoaSpecialAssessmentMonths: 0,

  maintenancePctOfValue: 0.5,
  extraUtilitiesMonthly: 60,

  rentMonthly: 2_600,
  rentersInsuranceMonthly: 18,

  grossIncomeAnnual: 110_000,
  otherMonthlyDebt: 450,

  sellingCostPct: 7.0,
  horizonYears: 10,

  units: 1,
  highCostArea: true,

  growth: {
    appreciation: 3.0,
    hoa: 4.0,
    taxAssessment: 3.0,
    insurance: 5.0,
    rent: 3.5,
    income: 3.0,
    investment: 6.0,
    maintenance: 3.0,
  },

  tax: {
    applyDeductions: false,
    marginalRatePct: 32,
    standardDeduction: 16_100,
    otherItemized: 0,
  },
};

const BASE_SCENARIO: Omit<Scenario, "id" | "name" | "colorIndex"> = {
  kind: "traditional",
  enabled: true,
  downPaymentPct: 20,
  downPaymentIsGift: false,
  termYears: 30,
  paymentType: "pi",
  ioMonths: 120,
  balloonMonths: 0,
  rateMode: "manual",
  ratePct: 6.25,
  afrMonth: LATEST_AFR_MONTH,
  afrMultiple: 1,
  compounding: "monthly",
  pointsPct: 0,
  originationFees: 1_500,
  pmi: {
    mode: "auto",
    ratePct: 0.55,
    fico: "760+",
    cancelAtLtv: 80,
    upfrontPct: 0,
  },
  extraMonthlyPrincipal: 0,
};

export function makeScenario(partial: Partial<Scenario> = {}): Scenario {
  return {
    ...BASE_SCENARIO,
    id: newId(),
    name: "New scenario",
    colorIndex: 0,
    ...partial,
  };
}

/** Named starting points, so a fresh session is one click from a comparison. */
export const PRESETS: Array<{ key: string; label: string; build: () => Scenario }> = [
  {
    key: "conv20",
    label: "Conventional, 20% down",
    build: () =>
      makeScenario({ name: "Conventional 20% down", downPaymentPct: 20, colorIndex: 0 }),
  },
  {
    key: "conv5",
    label: "Conventional, 5% down + PMI",
    build: () =>
      makeScenario({
        name: "Conventional 5% down",
        downPaymentPct: 5,
        ratePct: 6.5,
        colorIndex: 3,
      }),
  },
  {
    key: "conv3",
    label: "Conventional 97, 3% down",
    build: () =>
      makeScenario({
        name: "Conventional 97",
        downPaymentPct: 3,
        ratePct: 6.625,
        colorIndex: 5,
      }),
  },
  {
    key: "fam100",
    label: "Family note, 100% LTV at AFR",
    build: () =>
      makeScenario({
        name: "Family 100% at AFR",
        kind: "family",
        downPaymentPct: 0,
        rateMode: "afr",
        afrMultiple: 1,
        compounding: "monthly",
        originationFees: 0,
        pmi: { ...BASE_SCENARIO.pmi, mode: "none" },
        colorIndex: 1,
      }),
  },
  {
    key: "famIo",
    label: "Family note, interest-only 10 yrs",
    build: () =>
      makeScenario({
        name: "Family IO 10 yrs",
        kind: "family",
        downPaymentPct: 0,
        paymentType: "io",
        ioMonths: 120,
        rateMode: "afr",
        originationFees: 0,
        pmi: { ...BASE_SCENARIO.pmi, mode: "none" },
        colorIndex: 2,
      }),
  },
  {
    key: "famBalloon",
    label: "Family note, 30/7 balloon",
    build: () =>
      makeScenario({
        name: "Family 30/7 balloon",
        kind: "family",
        downPaymentPct: 0,
        balloonMonths: 84,
        rateMode: "afr",
        originationFees: 0,
        pmi: { ...BASE_SCENARIO.pmi, mode: "none" },
        colorIndex: 4,
      }),
  },
  {
    key: "convIo",
    label: "Conventional interest-only",
    build: () =>
      makeScenario({
        name: "Conventional IO 10 yrs",
        paymentType: "io",
        ioMonths: 120,
        ratePct: 7.0,
        colorIndex: 4,
      }),
  },
];

export const DEFAULT_INPUTS: Inputs = {
  property: DEFAULT_PROPERTY,
  scenarios: [
    PRESETS[0].build(),
    PRESETS[1].build(),
    PRESETS[3].build(),
    PRESETS[4].build(),
  ],
};
