import type { Compounding } from "./types";

/**
 * Applicable Federal Rates (IRC § 1274(d)) — Table 1 of the monthly revenue
 * ruling. These are the minimum interest rates a family note must charge to
 * avoid being treated as a below-market loan under § 7872.
 *
 * Values are annual nominal percents, quoted per compounding period exactly as
 * the IRS publishes them. Always use the column that matches how the note
 * actually compounds; a monthly-pay note uses the monthly column.
 *
 * Source: IRS Revenue Rulings (irs.gov/applicable-federal-rates).
 * Update with `npm run afr:check` or by hand — one block per month.
 */

export type AfrTerm = "short" | "mid" | "long";

export interface AfrRow {
  annual: number;
  semiannual: number;
  quarterly: number;
  monthly: number;
}

export interface AfrMonth {
  /** Sort key, e.g. "2026-12". */
  key: string;
  label: string;
  /** Revenue ruling that published these rates. */
  ruling: string;
  rates: Record<AfrTerm, AfrRow>;
}

export const AFR_TABLE: AfrMonth[] = [
  {
    key: "2026-12",
    label: "December 2026",
    ruling: "Rev. Rul. 2026-24",
    rates: {
      short: { annual: 4.6, semiannual: 4.55, quarterly: 4.52, monthly: 4.51 },
      mid: { annual: 4.92, semiannual: 4.86, quarterly: 4.83, monthly: 4.81 },
      long: { annual: 5.36, semiannual: 5.29, quarterly: 5.26, monthly: 5.23 },
    },
  },
];

export const LATEST_AFR_MONTH = AFR_TABLE[AFR_TABLE.length - 1].key;

export function getAfrMonth(key: string): AfrMonth {
  return AFR_TABLE.find((m) => m.key === key) ?? AFR_TABLE[AFR_TABLE.length - 1];
}

/**
 * § 1274(d)(1)(A) term classification:
 *   short-term  — not over 3 years
 *   mid-term    — over 3 years but not over 9 years
 *   long-term   — over 9 years
 *
 * For a term loan the relevant term is the note's stated maturity, so a 30-year
 * amortization with a 7-year balloon is a MID-term note, not long-term. Pass
 * the balloon maturity when there is one.
 */
export function classifyAfrTerm(termYears: number): AfrTerm {
  if (termYears <= 3) return "short";
  if (termYears <= 9) return "mid";
  return "long";
}

export function afrFloor(
  monthKey: string,
  termYears: number,
  compounding: Compounding,
): number {
  const month = getAfrMonth(monthKey);
  return month.rates[classifyAfrTerm(termYears)][compounding];
}

export const AFR_TERM_LABEL: Record<AfrTerm, string> = {
  short: "Short-term (≤ 3 yrs)",
  mid: "Mid-term (> 3 to 9 yrs)",
  long: "Long-term (> 9 yrs)",
};

/* ── Gift and estate tax figures (Rev. Proc. inflation adjustments) ───── */

export interface GiftYear {
  year: number;
  annualExclusion: number;
  basicExclusion: number;
}

export const GIFT_TAX: GiftYear[] = [
  { year: 2026, annualExclusion: 19_000, basicExclusion: 15_000_000 },
  { year: 2027, annualExclusion: 20_000, basicExclusion: 15_480_000 },
];

export function giftFigures(year: number): GiftYear {
  return (
    GIFT_TAX.find((g) => g.year === year) ?? GIFT_TAX[GIFT_TAX.length - 1]
  );
}

/**
 * § 7872(c)(2) de minimis exception: gift loans of $10,000 or less are exempt
 * from imputed interest, provided the proceeds are not used to buy or carry
 * income-producing assets. § 7872(d)(1) caps imputed interest on gift loans up
 * to $100,000 at the borrower's net investment income (zero if NII ≤ $1,000).
 */
export const SEC_7872_DE_MINIMIS = 10_000;
export const SEC_7872_NII_LIMIT = 100_000;

/* ── Conforming loan limits (FHFA, HERA formula) ──────────────────────── */

export interface LoanLimitYear {
  year: number;
  baseline: Record<1 | 2 | 3 | 4, number>;
  ceiling: Record<1 | 2 | 3 | 4, number>;
}

export const LOAN_LIMITS: LoanLimitYear[] = [
  {
    year: 2026,
    baseline: { 1: 832_750, 2: 1_066_250, 3: 1_288_800, 4: 1_601_750 },
    ceiling: { 1: 1_249_125, 2: 1_599_375, 3: 1_933_200, 4: 2_402_625 },
  },
  {
    year: 2027,
    baseline: { 1: 855_400, 2: 1_095_250, 3: 1_323_900, 4: 1_645_350 },
    ceiling: { 1: 1_283_100, 2: 1_642_875, 3: 1_985_850, 4: 2_468_025 },
  },
];

export const CURRENT_LIMIT_YEAR = 2027;

export function conformingLimit(
  units: 1 | 2 | 3 | 4,
  highCostArea: boolean,
  year = CURRENT_LIMIT_YEAR,
): number {
  const row = LOAN_LIMITS.find((l) => l.year === year) ?? LOAN_LIMITS[LOAN_LIMITS.length - 1];
  return highCostArea ? row.ceiling[units] : row.baseline[units];
}

/** Mortgage interest is deductible on acquisition debt up to this cap (§ 163(h)(3)(F)). */
export const ACQUISITION_DEBT_CAP = 750_000;
/** SALT deduction cap, 2025-2029 (OBBBA § 70120). Phases down above $500k MAGI. */
export const SALT_CAP = 40_000;
