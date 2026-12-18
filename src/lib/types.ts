/**
 * Domain types for the property financing calculator.
 *
 * Design rule: everything the user can change lives in `Inputs` (Property +
 * Scenario[]), everything derived lives in `scenario.ts`. Nothing in `lib/`
 * touches React, so the whole model is testable with vitest.
 */

export type Compounding = "annual" | "semiannual" | "quarterly" | "monthly";

/** Which financing structure a scenario represents. */
export type LoanKind = "traditional" | "family";

/** Payment structure for the note. */
export type PaymentType = "pi" | "io";

/** How the note rate is determined. */
export type RateMode = "manual" | "afr";

/** How property tax is entered. */
export type TaxMode = "rate" | "amount";

export type FicoBand = "760+" | "740-759" | "720-739" | "700-719" | "680-699" | "660-679" | "<660";

export interface PmiConfig {
  /** auto = table lookup by LTV × FICO; manual = use ratePct; none = suppress. */
  mode: "auto" | "manual" | "none";
  /** Annual premium as a percent of the original loan amount. Used when mode = manual. */
  ratePct: number;
  fico: FicoBand;
  /**
   * LTV at which coverage ends.
   *  80 = borrower-requested cancellation (HPA § 4902(a)) on the original
   *       amortization schedule.
   *  78 = automatic termination (HPA § 4902(b)).
   */
  cancelAtLtv: 80 | 78;
  /** Single up-front premium instead of monthly, as a % of the loan amount. */
  upfrontPct: number;
}

export interface Scenario {
  id: string;
  name: string;
  kind: LoanKind;
  /** Index into the scenario colour series (0-5). */
  colorIndex: number;
  enabled: boolean;

  /** Down payment as a percent of purchase price. 0 for a 100% LTV family note. */
  downPaymentPct: number;
  /** Family notes only: the down payment (if any) is a cash gift, not buyer savings. */
  downPaymentIsGift: boolean;

  termYears: number;
  paymentType: PaymentType;
  /** Length of the interest-only period, in months. Applies when paymentType = "io". */
  ioMonths: number;
  /**
   * Balloon maturity in months. 0 = none. After this month the remaining
   * balance is due in full — common on intrafamily notes written with a long
   * amortization but a short term.
   */
  balloonMonths: number;

  rateMode: RateMode;
  /** Note rate, annual nominal percent. Used when rateMode = "manual". */
  ratePct: number;
  /** AFR table month key, e.g. "2026-12". Used when rateMode = "afr". */
  afrMonth: string;
  /** Multiple of the AFR to charge: 1.0 = exactly the AFR floor, 1.1 = 110%, etc. */
  afrMultiple: number;
  /** Compounding period the note specifies — must match the AFR column used. */
  compounding: Compounding;

  /** Discount points paid at closing, as a percent of the loan amount. */
  pointsPct: number;
  /** Lender/origination fees in dollars (traditional loans). */
  originationFees: number;

  pmi: PmiConfig;

  /** Voluntary extra principal each month. */
  extraMonthlyPrincipal: number;
}

export interface GrowthRates {
  /** Annual home price appreciation. */
  appreciation: number;
  /** Annual HOA / condo fee increase. */
  hoa: number;
  /** Annual growth in the assessed value used for property tax. */
  taxAssessment: number;
  /** Annual homeowners / condo HO-6 insurance increase. */
  insurance: number;
  /** Annual market rent increase. */
  rent: number;
  /** Annual increase in the buyer's gross income. */
  income: number;
  /** After-tax return the renter earns on invested cash. */
  investment: number;
  /** Annual increase in maintenance and capex spend. */
  maintenance: number;
}

export interface Property {
  label: string;
  price: number;

  /** Buyer-side closing costs as a percent of price (title, transfer, escrows). */
  closingCostPct: number;

  taxMode: TaxMode;
  /** Annual property tax rate as a percent of assessed value. */
  taxRatePct: number;
  /** Flat annual property tax, used when taxMode = "amount". */
  taxAnnual: number;
  /** Assessed value as a percent of purchase price (DC assesses near 100%). */
  assessedPctOfPrice: number;
  /** Homestead / owner-occupant deduction subtracted from assessed value. */
  taxExemption: number;

  /** Annual homeowners or HO-6 condo insurance premium. */
  insuranceAnnual: number;
  /** Monthly HOA or condo fee. */
  hoaMonthly: number;
  /** Special assessment added to the HOA fee, in dollars per month. */
  hoaSpecialAssessmentMonthly: number;
  /** Months the special assessment runs. */
  hoaSpecialAssessmentMonths: number;

  /** Annual maintenance + capex reserve as a percent of home value. */
  maintenancePctOfValue: number;
  /** Owner-paid monthly utilities a renter would not pay. */
  extraUtilitiesMonthly: number;

  /** Current market rent for the comparable unit the buyer would otherwise rent. */
  rentMonthly: number;
  /** Renter's insurance, monthly. */
  rentersInsuranceMonthly: number;

  /** Buyer's gross household income, annual. */
  grossIncomeAnnual: number;
  /** Other monthly debt payments (cars, student loans, cards) for the back-end ratio. */
  otherMonthlyDebt: number;

  /** Selling costs at exit as a percent of sale price. */
  sellingCostPct: number;
  /** Analysis horizon in years. */
  horizonYears: number;

  /** Number of units (sets the conforming loan limit tier). */
  units: 1 | 2 | 3 | 4;
  /** High-cost-area county (DC, SF, NYC...) — uses the CLL ceiling. */
  highCostArea: boolean;

  growth: GrowthRates;
  tax: TaxAssumptions;
}

export interface TaxAssumptions {
  /** Show after-tax figures alongside pre-tax ones. */
  applyDeductions: boolean;
  /** Combined federal + state marginal rate, percent. */
  marginalRatePct: number;
  /** Standard deduction for the filing status, used to size the itemizing benefit. */
  standardDeduction: number;
  /** Other itemized deductions already in hand (charity etc.). */
  otherItemized: number;
}

export interface Inputs {
  property: Property;
  scenarios: Scenario[];
}

/* ── Derived ──────────────────────────────────────────────────────────── */

export interface AmortRow {
  month: number;
  /** 1-based calendar year of the loan. */
  year: number;
  openingBalance: number;
  payment: number;
  interest: number;
  principal: number;
  extraPrincipal: number;
  pmi: number;
  closingBalance: number;
  /** Scheduled LTV against the original purchase price. */
  ltvOriginal: number;
  cumulativeInterest: number;
  cumulativePrincipal: number;
  cumulativePmi: number;
  /** Set on the balloon maturity month. */
  balloonDue?: number;
}

export interface YearRow {
  year: number;
  /** Projected home value at the end of the year. */
  homeValue: number;
  endingBalance: number;
  equity: number;

  interest: number;
  principal: number;
  pmi: number;
  propertyTax: number;
  insurance: number;
  hoa: number;
  maintenance: number;
  utilities: number;

  /** Debt service only (P&I or interest-only payment). */
  debtService: number;
  /** Debt service + tax + insurance + HOA — the lender's qualifying payment. */
  pitia: number;
  /** Everything the owner actually pays out in the year. */
  totalOutflow: number;
  /** Outflow excluding principal — the true cost of owning. */
  costOfOwning: number;
  /** Income tax saving from itemizing mortgage interest + property tax. */
  taxBenefit: number;

  rent: number;
  /** Monthly figures for display. */
  monthly: {
    debtService: number;
    pitia: number;
    allIn: number;
    rent: number;
  };
}

export interface IncomeRequirement {
  /** Monthly PITIA used as the numerator. */
  housingPayment: number;
  /** Gross annual income needed at a 30% front-end ratio. */
  grossAt30: number;
  /** Gross annual income needed at a 40% front-end ratio. */
  grossAt40: number;
  /** Gross annual income needed so that housing + other debt stays under 43%. */
  grossAtBackEnd43: number;
  /** The buyer's actual front-end ratio at their stated income. */
  actualFrontEndPct: number;
  /** The buyer's actual back-end (total debt) ratio. */
  actualBackEndPct: number;
  passes30: boolean;
  passes40: boolean;
  passesBackEnd: boolean;
}

export interface ComplianceFlag {
  level: "ok" | "warn" | "fail";
  title: string;
  detail: string;
  /** Statutory or program citation, where one exists. */
  cite?: string;
}

export interface ScenarioResult {
  scenario: Scenario;
  color: string;

  loanAmount: number;
  downPayment: number;
  ltv: number;
  /** Nominal annual note rate actually used, percent. */
  ratePct: number;
  /** Effective monthly periodic rate, after converting from the note's compounding. */
  monthlyRate: number;
  /** The AFR floor that applies to this note's term and compounding, percent. */
  afrFloorPct: number | null;

  cashToClose: number;
  closingCosts: number;
  points: number;
  upfrontPmi: number;

  /** First scheduled payment, principal + interest (or interest only). */
  basePayment: number;
  /** Payment after an interest-only period recasts. */
  recastPayment: number | null;
  firstMonthPmi: number;

  schedule: AmortRow[];
  years: YearRow[];

  totalInterest: number;
  totalPmi: number;
  /** Months PMI is charged. */
  pmiMonths: number;
  /** Month PMI drops off (1-based), null if never charged. */
  pmiEndsMonth: number | null;

  /** Balance remaining at the balloon or at the analysis horizon. */
  balanceAtHorizon: number;
  /** Interest paid through the analysis horizon only. */
  interestToHorizon: number;

  income: IncomeRequirement;
  /** Income test against the payment after an interest-only period recasts. */
  incomeAtRecast: IncomeRequirement | null;
  flags: ComplianceFlag[];

  /** Net worth if the buyer owns, at the horizon, after selling costs. */
  netPositionOwn: number;
  /** Net worth if the buyer rents and invests the difference, at the horizon. */
  netPositionRent: number;
  /** First year where owning beats renting on net position; null if never. */
  breakevenYear: number | null;
}
