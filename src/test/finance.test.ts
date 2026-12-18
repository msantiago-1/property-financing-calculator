import { describe, expect, it } from "vitest";
import {
  balanceAfter,
  buildSchedule,
  effectiveAnnualRate,
  interestOnlyPayment,
  levelPayment,
  monthlyRateFrom,
  pmiRateFor,
} from "../lib/finance";
import { afrFloor, classifyAfrTerm, conformingLimit, getAfrMonth } from "../lib/afr";
import { computeScenario, incomeRequirement } from "../lib/scenario";
import { DEFAULT_PROPERTY, makeScenario } from "../lib/defaults";
import type { Inputs } from "../lib/types";

const near = (a: number, b: number, tol = 0.01) => expect(Math.abs(a - b)).toBeLessThan(tol);

describe("payment math", () => {
  it("matches the textbook level payment", () => {
    // $300,000 at 6.00% nominal, monthly compounding, 360 months = $1,798.65
    near(levelPayment(300_000, 0.06 / 12, 360), 1798.65, 0.01);
  });

  it("handles a zero rate as straight-line principal", () => {
    near(levelPayment(240_000, 0, 240), 1000);
  });

  it("interest-only payment is balance times the periodic rate", () => {
    near(interestOnlyPayment(500_000, 0.05 / 12), 2083.33);
  });

  it("closed-form balance agrees with the schedule after 60 payments", () => {
    const r = 0.0625 / 12;
    const pay = levelPayment(420_000, r, 360);
    const closed = balanceAfter(420_000, r, pay, 60);
    const sched = buildSchedule({
      loanAmount: 420_000, monthlyRate: r, termMonths: 360, ioMonths: 0,
      extraMonthlyPrincipal: 0, balloonMonths: 0, pmiAnnualPct: 0,
      pmiCancelLtv: 80, originalValue: 525_000,
    });
    near(closed, sched.rows[59].closingBalance, 0.5);
  });
});

describe("compounding conversion", () => {
  it("monthly compounding divides by 12", () => {
    near(monthlyRateFrom(4.81, "monthly"), 0.0481 / 12, 1e-12);
  });

  it("annual compounding is the geometric twelfth root", () => {
    const m = monthlyRateFrom(4.92, "annual");
    near(Math.pow(1 + m, 12) - 1, 0.0492, 1e-12);
  });

  it("semiannual 5.29% rounds back to the same effective annual rate", () => {
    const m = monthlyRateFrom(5.29, "semiannual");
    near(effectiveAnnualRate(m), (Math.pow(1 + 0.0529 / 2, 2) - 1) * 100, 1e-9);
  });

  it("a note that compounds annually costs less monthly than one that compounds monthly", () => {
    // Same quoted rate: annual compounding spreads the same growth over 12
    // periods, so the equivalent monthly periodic rate is lower.
    expect(monthlyRateFrom(5, "annual")).toBeLessThan(monthlyRateFrom(5, "monthly"));
  });
});

describe("AFR rules", () => {
  it("classifies the term per IRC 1274(d)", () => {
    expect(classifyAfrTerm(3)).toBe("short");
    expect(classifyAfrTerm(3.5)).toBe("mid");
    expect(classifyAfrTerm(9)).toBe("mid");
    expect(classifyAfrTerm(9.1)).toBe("long");
    expect(classifyAfrTerm(30)).toBe("long");
  });

  it("reads the December 2026 table exactly as published", () => {
    const m = getAfrMonth("2026-12");
    expect(m.ruling).toBe("Rev. Rul. 2026-24");
    expect(m.rates.short.annual).toBe(4.6);
    expect(m.rates.mid.annual).toBe(4.92);
    expect(m.rates.long.annual).toBe(5.36);
    expect(m.rates.long.monthly).toBe(5.23);
  });

  it("picks the floor by term and compounding column", () => {
    expect(afrFloor("2026-12", 30, "monthly")).toBe(5.23);
    expect(afrFloor("2026-12", 7, "monthly")).toBe(4.81);
    expect(afrFloor("2026-12", 2, "annual")).toBe(4.6);
  });
});

describe("conforming limits", () => {
  it("knows the 2027 baseline and ceiling", () => {
    expect(conformingLimit(1, false, 2027)).toBe(855_400);
    expect(conformingLimit(1, true, 2027)).toBe(1_283_100);
    expect(conformingLimit(4, false, 2027)).toBe(1_645_350);
  });
});

describe("PMI", () => {
  it("is zero at or below 80% LTV", () => {
    expect(pmiRateFor(80, "760+")).toBe(0);
    expect(pmiRateFor(79.9, "<660")).toBe(0);
  });

  it("rises with LTV and falls with credit score", () => {
    expect(pmiRateFor(95, "760+")).toBeLessThan(pmiRateFor(95, "680-699"));
    expect(pmiRateFor(85, "760+")).toBeLessThan(pmiRateFor(95, "760+"));
  });

  it("charges premiums on the original loan amount and cancels at 80% LTV", () => {
    const r = 0.065 / 12;
    const loan = 498_750; // 95% of 525,000
    const res = buildSchedule({
      loanAmount: loan, monthlyRate: r, termMonths: 360, ioMonths: 0,
      extraMonthlyPrincipal: 0, balloonMonths: 0, pmiAnnualPct: 0.31,
      pmiCancelLtv: 80, originalValue: 525_000,
    });
    near(res.rows[0].pmi, (0.0031 * loan) / 12, 0.01);
    expect(res.pmiEndsMonth).not.toBeNull();
    // Coverage ends once the balance crosses 80% of the original price.
    const end = res.rows[res.pmiEndsMonth! - 1];
    expect(end.closingBalance / 525_000).toBeLessThanOrEqual(0.8 + 1e-9);
    expect(res.rows[res.pmiEndsMonth!].pmi).toBe(0);
  });

  it("automatic termination at 78% ignores extra principal, borrower request at 80% does not", () => {
    const common = {
      loanAmount: 498_750, monthlyRate: 0.065 / 12, termMonths: 360, ioMonths: 0,
      extraMonthlyPrincipal: 1_000, balloonMonths: 0, pmiAnnualPct: 0.31,
      originalValue: 525_000,
    };
    const request = buildSchedule({ ...common, pmiCancelLtv: 80 });
    const auto = buildSchedule({ ...common, pmiCancelLtv: 78 });
    expect(request.pmiEndsMonth!).toBeLessThan(auto.pmiEndsMonth!);
  });

  it("terminates at the midpoint of the term even if the LTV never gets there", () => {
    const res = buildSchedule({
      loanAmount: 400_000, monthlyRate: 0.07 / 12, termMonths: 360, ioMonths: 360,
      extraMonthlyPrincipal: 0, balloonMonths: 0, pmiAnnualPct: 0.5,
      pmiCancelLtv: 80, originalValue: 420_000,
    });
    expect(res.pmiEndsMonth).toBe(180);
  });
});

describe("interest-only schedules", () => {
  const r = 0.0481 / 12;
  const res = buildSchedule({
    loanAmount: 525_000, monthlyRate: r, termMonths: 360, ioMonths: 120,
    extraMonthlyPrincipal: 0, balloonMonths: 0, pmiAnnualPct: 0,
    pmiCancelLtv: 80, originalValue: 525_000,
  });

  it("pays no principal during the IO period", () => {
    const ioRows = res.rows.slice(0, 120);
    expect(ioRows.every((row) => row.principal === 0)).toBe(true);
    near(res.rows[119].closingBalance, 525_000, 0.01);
  });

  it("recasts to amortize the full balance over the remaining term", () => {
    near(res.recastPayment!, levelPayment(525_000, r, 240), 0.01);
    expect(res.recastPayment!).toBeGreaterThan(res.basePayment);
  });

  it("retires the loan exactly at the end of the term", () => {
    expect(res.rows.length).toBe(360);
    near(res.rows[359].closingBalance, 0, 0.01);
  });

  it("costs more total interest than amortizing from day one", () => {
    const pi = buildSchedule({
      loanAmount: 525_000, monthlyRate: r, termMonths: 360, ioMonths: 0,
      extraMonthlyPrincipal: 0, balloonMonths: 0, pmiAnnualPct: 0,
      pmiCancelLtv: 80, originalValue: 525_000,
    });
    expect(res.totalInterest).toBeGreaterThan(pi.totalInterest);
  });
});

describe("balloon notes", () => {
  it("stops the schedule at maturity and reports the amount due", () => {
    const res = buildSchedule({
      loanAmount: 525_000, monthlyRate: 0.0481 / 12, termMonths: 360, ioMonths: 0,
      extraMonthlyPrincipal: 0, balloonMonths: 84, pmiAnnualPct: 0,
      pmiCancelLtv: 80, originalValue: 525_000,
    });
    expect(res.rows.length).toBe(84);
    const last = res.rows[83];
    expect(last.balloonDue).toBeDefined();
    near(last.balloonDue!, last.closingBalance, 0.01);
    expect(last.closingBalance).toBeGreaterThan(450_000);
  });
});

describe("extra principal", () => {
  it("shortens the term and cuts total interest", () => {
    const base = {
      loanAmount: 420_000, monthlyRate: 0.0625 / 12, termMonths: 360, ioMonths: 0,
      balloonMonths: 0, pmiAnnualPct: 0, pmiCancelLtv: 80 as const, originalValue: 525_000,
    };
    const plain = buildSchedule({ ...base, extraMonthlyPrincipal: 0 });
    const extra = buildSchedule({ ...base, extraMonthlyPrincipal: 500 });
    expect(extra.rows.length).toBeLessThan(plain.rows.length);
    expect(extra.totalInterest).toBeLessThan(plain.totalInterest);
    near(extra.rows[extra.rows.length - 1].closingBalance, 0, 0.01);
  });
});

describe("income requirements", () => {
  it("inverts the 30% and 40% front-end ratios", () => {
    const req = incomeRequirement(3_000, 120_000, 500);
    near(req.grossAt30, 120_000);
    near(req.grossAt40, 90_000);
    near(req.actualFrontEndPct, 30);
    expect(req.passes30).toBe(true);
    expect(req.passes40).toBe(true);
  });

  it("fails the 30% line when the payment is too big for the income", () => {
    const req = incomeRequirement(4_000, 100_000, 0);
    expect(req.passes30).toBe(false);
    expect(req.passes40).toBe(false);
    near(req.actualFrontEndPct, 48);
  });

  it("counts other debt only in the back-end ratio", () => {
    const req = incomeRequirement(2_500, 100_000, 900);
    near(req.actualFrontEndPct, 30);
    near(req.actualBackEndPct, 40.8);
    expect(req.passesBackEnd).toBe(true);
  });
});

describe("scenario engine", () => {
  const inputs = (s: Parameters<typeof makeScenario>[0]): Inputs => ({
    property: DEFAULT_PROPERTY,
    scenarios: [makeScenario(s)],
  });

  it("prices a family note off the AFR floor for its term", () => {
    const i = inputs({ kind: "family", downPaymentPct: 0, rateMode: "afr", termYears: 30 });
    const r = computeScenario(i, i.scenarios[0]);
    expect(r.ratePct).toBe(5.23); // long-term, monthly compounding, Dec 2026
    expect(r.afrFloorPct).toBe(5.23);
    expect(r.ltv).toBe(100);
    expect(r.totalPmi).toBe(0);
    expect(r.flags.some((f) => f.level === "ok" && f.title.includes("AFR floor"))).toBe(true);
  });

  it("uses the mid-term AFR when a balloon shortens the note", () => {
    const i = inputs({
      kind: "family", downPaymentPct: 0, rateMode: "afr", termYears: 30, balloonMonths: 84,
    });
    const r = computeScenario(i, i.scenarios[0]);
    expect(r.afrFloorPct).toBe(4.81); // mid-term, monthly
  });

  it("flags a below-AFR family note as a section 7872 gift loan", () => {
    const i = inputs({
      kind: "family", downPaymentPct: 0, rateMode: "manual", ratePct: 2, termYears: 30,
    });
    const r = computeScenario(i, i.scenarios[0]);
    const flag = r.flags.find((f) => f.level === "fail");
    expect(flag?.title).toContain("Below-market");
    expect(flag?.cite).toContain("7872");
  });

  it("charges PMI on a 5%-down conventional loan and not on 20% down", () => {
    const low = inputs({ downPaymentPct: 5 });
    const high = inputs({ downPaymentPct: 20 });
    expect(computeScenario(low, low.scenarios[0]).totalPmi).toBeGreaterThan(0);
    expect(computeScenario(high, high.scenarios[0]).totalPmi).toBe(0);
  });

  it("rejects conventional financing above 97% LTV", () => {
    const i = inputs({ downPaymentPct: 1 });
    const r = computeScenario(i, i.scenarios[0]);
    expect(r.flags.some((f) => f.level === "fail" && f.title.includes("97%"))).toBe(true);
  });

  it("grows HOA, taxes, insurance and rent at their own rates", () => {
    const i = inputs({});
    const r = computeScenario(i, i.scenarios[0]);
    const [y1, y2] = r.years;
    near(y2.hoa / y1.hoa, 1 + DEFAULT_PROPERTY.growth.hoa / 100, 1e-9);
    near(y2.insurance / y1.insurance, 1 + DEFAULT_PROPERTY.growth.insurance / 100, 1e-9);
    near(y2.propertyTax / y1.propertyTax, 1 + DEFAULT_PROPERTY.growth.taxAssessment / 100, 1e-9);
    near(y2.rent / y1.rent, 1 + DEFAULT_PROPERTY.growth.rent / 100, 0.01);
  });

  it("counts PITIA but not maintenance in the qualifying payment", () => {
    const i = inputs({ downPaymentPct: 20 });
    const r = computeScenario(i, i.scenarios[0]);
    const y1 = r.years[0];
    near(
      r.income.housingPayment,
      r.basePayment + (y1.propertyTax + y1.insurance + y1.hoa) / 12,
      0.02,
    );
    expect(y1.monthly.allIn).toBeGreaterThan(y1.monthly.pitia);
  });

  it("reports a separate income test for the post-IO recast payment", () => {
    const i = inputs({ paymentType: "io", ioMonths: 120 });
    const r = computeScenario(i, i.scenarios[0]);
    expect(r.incomeAtRecast).not.toBeNull();
    expect(r.incomeAtRecast!.housingPayment).toBeGreaterThan(r.income.housingPayment);
  });

  it("keeps every year of the horizon", () => {
    const i = inputs({});
    const r = computeScenario(i, i.scenarios[0]);
    expect(r.years.length).toBe(DEFAULT_PROPERTY.horizonYears);
    expect(r.years[r.years.length - 1].homeValue).toBeGreaterThan(DEFAULT_PROPERTY.price);
  });

  it("produces equity equal to value minus balance", () => {
    const i = inputs({ downPaymentPct: 20 });
    const r = computeScenario(i, i.scenarios[0]);
    for (const y of r.years) near(y.equity, y.homeValue - y.endingBalance, 0.01);
  });
});
