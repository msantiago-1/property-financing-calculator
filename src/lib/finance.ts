import type { AmortRow, Compounding, FicoBand, PmiConfig } from "./types";

/* ── Rate conversion ──────────────────────────────────────────────────── */

/**
 * Convert an annual nominal rate quoted at a given compounding frequency into
 * the equivalent monthly periodic rate used by the payment formula.
 *
 * This matters for family notes: the AFR is published per compounding period,
 * and a note that compounds annually at 5.36% is not the same as one that
 * compounds monthly at 5.36% / 12.
 */
export function monthlyRateFrom(annualPct: number, compounding: Compounding): number {
  const r = annualPct / 100;
  if (r === 0) return 0;
  switch (compounding) {
    case "monthly":
      return r / 12;
    case "quarterly":
      return Math.pow(1 + r / 4, 4 / 12) - 1;
    case "semiannual":
      return Math.pow(1 + r / 2, 2 / 12) - 1;
    case "annual":
      return Math.pow(1 + r, 1 / 12) - 1;
  }
}

/** Effective annual rate implied by a monthly periodic rate. */
export function effectiveAnnualRate(monthlyRate: number): number {
  return (Math.pow(1 + monthlyRate, 12) - 1) * 100;
}

/* ── Payments ─────────────────────────────────────────────────────────── */

/** Level principal-and-interest payment that fully amortizes `principal`. */
export function levelPayment(
  principal: number,
  monthlyRate: number,
  months: number,
): number {
  if (months <= 0) return 0;
  if (principal <= 0) return 0;
  if (monthlyRate === 0) return principal / months;
  return (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));
}

/** Interest-only payment on a balance. */
export function interestOnlyPayment(balance: number, monthlyRate: number): number {
  return balance * monthlyRate;
}

/** Remaining balance after `n` payments of `payment`. */
export function balanceAfter(
  principal: number,
  monthlyRate: number,
  payment: number,
  n: number,
): number {
  if (monthlyRate === 0) return Math.max(0, principal - payment * n);
  const growth = Math.pow(1 + monthlyRate, n);
  return Math.max(0, principal * growth - payment * ((growth - 1) / monthlyRate));
}

/* ── Private mortgage insurance ───────────────────────────────────────── */

/**
 * Representative borrower-paid monthly MI rate card: annual premium as a
 * percent of the ORIGINAL loan amount, by LTV band and credit score. Actual
 * rates come from the MI company's current card and vary with DTI, occupancy,
 * property type and coverage percentage, so treat these as a planning estimate
 * and override with a real quote when you have one.
 */
const PMI_CARD: Array<{ maxLtv: number; byFico: Record<FicoBand, number> }> = [
  {
    maxLtv: 85,
    byFico: {
      "760+": 0.19, "740-759": 0.22, "720-739": 0.25, "700-719": 0.3,
      "680-699": 0.38, "660-679": 0.52, "<660": 0.6,
    },
  },
  {
    maxLtv: 90,
    byFico: {
      "760+": 0.25, "740-759": 0.3, "720-739": 0.37, "700-719": 0.46,
      "680-699": 0.57, "660-679": 0.78, "<660": 0.95,
    },
  },
  {
    maxLtv: 95,
    byFico: {
      "760+": 0.31, "740-759": 0.4, "720-739": 0.52, "700-719": 0.63,
      "680-699": 0.78, "660-679": 1.0, "<660": 1.15,
    },
  },
  {
    maxLtv: 97,
    byFico: {
      "760+": 0.42, "740-759": 0.54, "720-739": 0.69, "700-719": 0.84,
      "680-699": 1.0, "660-679": 1.2, "<660": 1.35,
    },
  },
  {
    maxLtv: 200,
    byFico: {
      "760+": 0.55, "740-759": 0.7, "720-739": 0.85, "700-719": 1.0,
      "680-699": 1.2, "660-679": 1.45, "<660": 1.6,
    },
  },
];

export const FICO_BANDS: FicoBand[] = [
  "760+", "740-759", "720-739", "700-719", "680-699", "660-679", "<660",
];

/** Annual PMI rate (% of original loan amount) for an LTV and credit band. */
export function pmiRateFor(ltvPct: number, fico: FicoBand): number {
  if (ltvPct <= 80) return 0;
  const band = PMI_CARD.find((b) => ltvPct <= b.maxLtv) ?? PMI_CARD[PMI_CARD.length - 1];
  return band.byFico[fico];
}

export function resolvePmiRate(config: PmiConfig, ltvPct: number): number {
  if (config.mode === "none") return 0;
  if (ltvPct <= 80) return 0;
  if (config.mode === "manual") return config.ratePct;
  return pmiRateFor(ltvPct, config.fico);
}

/* ── Amortization ─────────────────────────────────────────────────────── */

export interface AmortOptions {
  loanAmount: number;
  monthlyRate: number;
  termMonths: number;
  /** Months of interest-only payments at the front of the loan. 0 = none. */
  ioMonths: number;
  /** Extra principal applied every month after the interest-only period. */
  extraMonthlyPrincipal: number;
  /** Balance is due in full at this month. 0 = no balloon. */
  balloonMonths: number;
  /** Annual PMI premium as a percent of the original loan amount. 0 = none. */
  pmiAnnualPct: number;
  /** LTV at which PMI ends: 80 (borrower request) or 78 (automatic). */
  pmiCancelLtv: number;
  /** Value PMI is measured against — the original purchase price. */
  originalValue: number;
}

export interface AmortResult {
  rows: AmortRow[];
  /** Payment during the interest-only period (or the only payment if no IO). */
  basePayment: number;
  /** Fully-amortizing payment after an interest-only period recasts. */
  recastPayment: number | null;
  totalInterest: number;
  totalPmi: number;
  pmiMonths: number;
  pmiEndsMonth: number | null;
}

/**
 * Build a full monthly schedule.
 *
 * Interest-only handling: the note pays interest only for `ioMonths`, then
 * recasts to a level payment that amortizes the (unchanged) balance over the
 * remaining term. That is how an IO mortgage and a typical IO family note both
 * behave, and it is why the payment jumps at recast.
 *
 * PMI cancellation follows the Homeowners Protection Act:
 *   - borrower-requested cancellation at 80% LTV may count actual prepayments;
 *   - automatic termination at 78% LTV runs off the ORIGINAL amortization
 *     schedule, ignoring extra principal;
 *   - either way coverage ends no later than the midpoint of the amortization
 *     term (midpoint termination).
 */
export function buildSchedule(opts: AmortOptions): AmortResult {
  const {
    loanAmount, monthlyRate, termMonths, ioMonths, extraMonthlyPrincipal,
    balloonMonths, pmiAnnualPct, pmiCancelLtv, originalValue,
  } = opts;

  const rows: AmortRow[] = [];
  const io = Math.min(Math.max(0, Math.round(ioMonths)), termMonths);
  const monthlyPmi = (pmiAnnualPct / 100) * loanAmount / 12;
  const midpoint = Math.ceil(termMonths / 2);

  const basePayment =
    io > 0
      ? interestOnlyPayment(loanAmount, monthlyRate)
      : levelPayment(loanAmount, monthlyRate, termMonths);
  const recastPayment =
    io > 0 && io < termMonths
      ? levelPayment(loanAmount, monthlyRate, termMonths - io)
      : null;

  let balance = loanAmount;
  /** Balance with no extra principal — the HPA "original schedule". */
  let scheduled = loanAmount;
  let cumInterest = 0;
  let cumPrincipal = 0;
  let cumPmi = 0;
  let pmiMonths = 0;
  let pmiEndsMonth: number | null = null;
  let pmiActive = pmiAnnualPct > 0;

  const scheduledIoPay = interestOnlyPayment(loanAmount, monthlyRate);
  const scheduledAmortPay =
    io > 0 ? recastPayment ?? 0 : levelPayment(loanAmount, monthlyRate, termMonths);

  for (let m = 1; m <= termMonths && balance > 0.005; m++) {
    const opening = balance;
    const interest = opening * monthlyRate;

    const inIo = m <= io;
    const basePay = inIo
      ? interest
      : recastPayment ?? levelPayment(loanAmount, monthlyRate, termMonths);

    let principal = Math.min(Math.max(0, basePay - interest), opening);
    let extra = inIo ? 0 : Math.min(extraMonthlyPrincipal, opening - principal);
    // Final payment: never over-collect.
    if (principal + extra > opening) extra = Math.max(0, opening - principal);

    // PMI for this month, decided before the payment is applied.
    const pmiThisMonth = pmiActive ? monthlyPmi : 0;
    if (pmiThisMonth > 0) {
      pmiMonths++;
      cumPmi += pmiThisMonth;
    }

    balance = opening - principal - extra;
    cumInterest += interest;
    cumPrincipal += principal + extra;

    // Advance the no-prepayment schedule in parallel for HPA tests.
    const schedInterest = scheduled * monthlyRate;
    const schedPay = m <= io ? scheduledIoPay : scheduledAmortPay;
    scheduled = Math.max(0, scheduled - Math.max(0, schedPay - schedInterest));

    const row: AmortRow = {
      month: m,
      year: Math.ceil(m / 12),
      openingBalance: opening,
      payment: interest + principal + extra,
      interest,
      principal,
      extraPrincipal: extra,
      pmi: pmiThisMonth,
      closingBalance: balance,
      ltvOriginal: originalValue > 0 ? (balance / originalValue) * 100 : 0,
      cumulativeInterest: cumInterest,
      cumulativePrincipal: cumPrincipal,
      cumulativePmi: cumPmi,
    };

    if (balloonMonths > 0 && m === balloonMonths && balance > 0.005) {
      row.balloonDue = balance;
    }

    rows.push(row);

    // Decide whether PMI continues into the next month.
    if (pmiActive) {
      const testBalance = pmiCancelLtv === 78 ? scheduled : balance;
      const testLtv = originalValue > 0 ? (testBalance / originalValue) * 100 : 0;
      if (testLtv <= pmiCancelLtv || m >= midpoint) {
        pmiActive = false;
        pmiEndsMonth = m;
      }
    }

    if (row.balloonDue !== undefined) break;
  }

  return {
    rows,
    basePayment,
    recastPayment,
    totalInterest: cumInterest,
    totalPmi: cumPmi,
    pmiMonths,
    pmiEndsMonth,
  };
}

/* ── Small helpers ────────────────────────────────────────────────────── */

/** Value of `amount` grown at `annualPct` for `years` full years. */
export function grown(amount: number, annualPct: number, years: number): number {
  return amount * Math.pow(1 + annualPct / 100, years);
}

export function sum(ns: number[]): number {
  return ns.reduce((a, b) => a + b, 0);
}
