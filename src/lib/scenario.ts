import {
  ACQUISITION_DEBT_CAP,
  AFR_TERM_LABEL,
  SALT_CAP,
  SEC_7872_DE_MINIMIS,
  afrFloor,
  classifyAfrTerm,
  conformingLimit,
  getAfrMonth,
  giftFigures,
} from "./afr";
import {
  buildSchedule,
  grown,
  monthlyRateFrom,
  resolvePmiRate,
} from "./finance";
import type {
  ComplianceFlag,
  IncomeRequirement,
  Inputs,
  Property,
  Scenario,
  ScenarioResult,
  YearRow,
} from "./types";

export const SERIES_COLORS = [
  "var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)",
];

/* ── Income requirements ──────────────────────────────────────────────── */

/**
 * Housing-ratio test. The front-end ratio is PITIA ÷ gross monthly income —
 * principal, interest, taxes, insurance, HOA and mortgage insurance. 30% is the
 * conservative affordability line; 40% is roughly where conventional
 * underwriting stops treating housing cost alone as acceptable.
 */
export function incomeRequirement(
  monthlyPitia: number,
  grossAnnualIncome: number,
  otherMonthlyDebt: number,
): IncomeRequirement {
  const grossMonthly = grossAnnualIncome / 12;
  const grossAt30 = (monthlyPitia / 0.3) * 12;
  const grossAt40 = (monthlyPitia / 0.4) * 12;
  const grossAtBackEnd43 = ((monthlyPitia + otherMonthlyDebt) / 0.43) * 12;
  const actualFrontEndPct = grossMonthly > 0 ? (monthlyPitia / grossMonthly) * 100 : Infinity;
  const actualBackEndPct =
    grossMonthly > 0 ? ((monthlyPitia + otherMonthlyDebt) / grossMonthly) * 100 : Infinity;

  return {
    housingPayment: monthlyPitia,
    grossAt30,
    grossAt40,
    grossAtBackEnd43,
    actualFrontEndPct,
    actualBackEndPct,
    passes30: actualFrontEndPct <= 30,
    passes40: actualFrontEndPct <= 40,
    passesBackEnd: actualBackEndPct <= 43,
  };
}

/* ── Carrying costs by year ───────────────────────────────────────────── */

interface CarryYear {
  propertyTax: number;
  insurance: number;
  hoa: number;
  maintenance: number;
  utilities: number;
  rent: number;
  homeValueStart: number;
  homeValueEnd: number;
}

function carryingCosts(p: Property, year: number): CarryYear {
  const y = year - 1; // years of growth already applied at the start of this year

  const assessed = grown(
    (p.price * p.assessedPctOfPrice) / 100,
    p.growth.taxAssessment,
    y,
  );
  const propertyTax =
    p.taxMode === "rate"
      ? (Math.max(0, assessed - p.taxExemption) * p.taxRatePct) / 100
      : grown(p.taxAnnual, p.growth.taxAssessment, y);

  const baseHoa = grown(p.hoaMonthly * 12, p.growth.hoa, y);
  const assessmentMonthsThisYear = Math.max(
    0,
    Math.min(12, p.hoaSpecialAssessmentMonths - y * 12),
  );
  const hoa = baseHoa + p.hoaSpecialAssessmentMonthly * assessmentMonthsThisYear;

  return {
    propertyTax,
    insurance: grown(p.insuranceAnnual, p.growth.insurance, y),
    hoa,
    maintenance: grown((p.price * p.maintenancePctOfValue) / 100, p.growth.maintenance, y),
    utilities: p.extraUtilitiesMonthly * 12,
    rent: grown(p.rentMonthly * 12, p.growth.rent, y) + p.rentersInsuranceMonthly * 12,
    homeValueStart: grown(p.price, p.growth.appreciation, y),
    homeValueEnd: grown(p.price, p.growth.appreciation, year),
  };
}

/* ── Compliance checks ────────────────────────────────────────────────── */

function familyFlags(
  s: Scenario,
  p: Property,
  loanAmount: number,
  ratePct: number,
  floorPct: number,
): ComplianceFlag[] {
  const flags: ComplianceFlag[] = [];
  const month = getAfrMonth(s.afrMonth);
  const noteTermYears = s.balloonMonths > 0 ? s.balloonMonths / 12 : s.termYears;
  const term = classifyAfrTerm(noteTermYears);
  const gift = giftFigures(2027);

  if (ratePct + 1e-9 < floorPct) {
    const forgone = loanAmount * ((floorPct - ratePct) / 100);
    flags.push({
      level: "fail",
      title: `Below-market loan — rate is under the ${floorPct.toFixed(2)}% AFR floor`,
      detail:
        `At ${ratePct.toFixed(2)}% the note is below the ${AFR_TERM_LABEL[term].toLowerCase()} ` +
        `AFR for ${month.label} (${s.compounding} compounding). The IRS treats roughly ` +
        `$${Math.round(forgone).toLocaleString()} of forgone interest in year one as a gift from ` +
        `the lender to the borrower and as interest income to the lender, even though no cash moves. ` +
        (loanAmount <= SEC_7872_DE_MINIMIS
          ? "This loan is at or under the $10,000 de minimis exception, so no interest is imputed."
          : "The $10,000 de minimis exception does not reach a loan this size."),
      cite: "IRC § 7872(a), (c)(2)",
    });
  } else {
    flags.push({
      level: "ok",
      title: `Rate clears the AFR floor (${floorPct.toFixed(2)}%)`,
      detail:
        `${ratePct.toFixed(2)}% meets or beats the ${AFR_TERM_LABEL[term].toLowerCase()} AFR for ` +
        `${month.label} at ${s.compounding} compounding (${month.ruling}). No interest is imputed ` +
        `under § 7872. Lock the rate on the date the note is executed — the AFR for a term loan is ` +
        `fixed at origination and later months do not matter.`,
      cite: `IRC § 1274(d); ${month.ruling}`,
    });
  }

  if (s.balloonMonths > 0 && s.balloonMonths / 12 <= 3 && s.termYears > 3) {
    flags.push({
      level: "warn",
      title: "Balloon maturity sets the AFR term, not the amortization",
      detail:
        `This note amortizes over ${s.termYears} years but matures in ` +
        `${(s.balloonMonths / 12).toFixed(1)} years, so the ${AFR_TERM_LABEL[term].toLowerCase()} ` +
        `AFR applies. Using the long-term AFR here would overstate the floor; using short-term on a ` +
        `long note would understate it.`,
      cite: "IRC § 1274(d)(1)(A)",
    });
  }

  flags.push({
    level: "warn",
    title: "Record a deed of trust or the interest is not deductible",
    detail:
      "Interest on a family loan is only deductible as qualified residence interest if the debt is " +
      "secured by a recorded lien on the home. An unsecured IOU between relatives produces taxable " +
      "interest income for the lender and no deduction for the borrower. Record the security " +
      "instrument in the land records at closing.",
    cite: "IRC § 163(h)(3); Treas. Reg. § 1.163-10T(o)",
  });

  flags.push({
    level: "warn",
    title: "Lender reports the interest as income every year",
    detail:
      "The relative receiving payments reports the interest on Schedule B. The borrower claims the " +
      "deduction on Schedule A line 8b with the lender's name, address and TIN, since no Form 1098 " +
      "is issued. Keep a payment log — the IRS position is that an undocumented 'loan' between " +
      "relatives is a gift.",
    cite: "IRC § 61(a)(4); Sch. A instructions",
  });

  if (s.downPaymentIsGift && s.downPaymentPct > 0) {
    const giftAmount = (p.price * s.downPaymentPct) / 100;
    const donors = Math.ceil(giftAmount / (gift.annualExclusion * 2)) || 1;
    flags.push({
      level: giftAmount > gift.annualExclusion * 2 ? "warn" : "ok",
      title: `Down payment is a $${Math.round(giftAmount).toLocaleString()} gift`,
      detail:
        `Two parents can give $${(gift.annualExclusion * 2).toLocaleString()} per recipient per ` +
        `year (${gift.year} annual exclusion, $${gift.annualExclusion.toLocaleString()} each) with no ` +
        `return required. ` +
        (giftAmount > gift.annualExclusion * 2
          ? `This gift exceeds that, so file Form 709 and apply the excess against the ` +
            `$${(gift.basicExclusion / 1e6).toFixed(2)}M lifetime basic exclusion — paperwork, not tax, ` +
            `unless the lifetime amount is exhausted. Spreading it over ${donors} calendar years, or ` +
            `splitting it between donors and spouses, avoids the filing.`
          : `This gift fits inside the annual exclusion, so no Form 709 is required.`),
      cite: `IRC §§ 2503(b), 2010(c); Rev. Proc. for ${gift.year}`,
    });
    flags.push({
      level: "warn",
      title: "A gifted down payment needs a gift letter if any institutional lender is involved",
      detail:
        "Conventional underwriting requires a signed gift letter stating the funds are not repayable, " +
        "plus evidence of the donor's withdrawal and the borrower's deposit. If repayment is expected, " +
        "it is a loan and must be counted in the DTI.",
      cite: "Fannie Mae Selling Guide B3-4.3-04",
    });
  }

  flags.push({
    level: "ok",
    title: "No PMI, no lender fees, no appraisal on a family note",
    detail:
      "A private note skips mortgage insurance regardless of LTV, along with origination points, " +
      "lender title requirements and rate-lock pressure. Still buy an owner's title policy and get an " +
      "independent valuation — the lender protection they replace is the relative's money at risk.",
  });

  flags.push({
    level: "warn",
    title: "Write the note before money moves, and plan the default case",
    detail:
      "A promissory note should state principal, rate, compounding, payment amount and date, " +
      "maturity, prepayment terms, late fees and remedies. Decide in advance what happens on death " +
      "(does the balance get forgiven by will, which is a bequest, or does it pass to the estate?) and " +
      "on default, because foreclosing on a relative is the scenario nobody plans for.",
  });

  return flags;
}

function traditionalFlags(
  s: Scenario,
  p: Property,
  loanAmount: number,
  ltv: number,
  pmiRate: number,
  pmiEndsMonth: number | null,
): ComplianceFlag[] {
  const flags: ComplianceFlag[] = [];
  const limit = conformingLimit(p.units, p.highCostArea);

  if (loanAmount > limit) {
    flags.push({
      level: "warn",
      title: "Loan exceeds the conforming limit — this is a jumbo",
      detail:
        `$${Math.round(loanAmount).toLocaleString()} is above the ${p.units}-unit ` +
        `${p.highCostArea ? "high-cost-area ceiling" : "baseline limit"} of ` +
        `$${limit.toLocaleString()} for 2027. Expect tighter reserves (often 6-12 months), a larger ` +
        `down payment and portfolio pricing rather than agency pricing.`,
      cite: "FHFA 2027 conforming loan limits",
    });
  }

  if (ltv > 97) {
    flags.push({
      level: "fail",
      title: "Above 97% LTV there is no conventional product",
      detail:
        `${ltv.toFixed(1)}% LTV exceeds the 97% maximum for a conventional purchase. The remaining ` +
        `options are FHA at 96.5%, VA or USDA at 100% for eligible borrowers, or a family note — which ` +
        `is exactly why the family column in this comparison exists.`,
      cite: "Fannie Mae Selling Guide B2-1.5-02",
    });
  } else if (ltv > 95) {
    flags.push({
      level: "warn",
      title: "97% LTV is a first-time-buyer product",
      detail:
        "Conventional 97 requires at least one borrower to be a first-time buyer (no ownership " +
        "interest in a principal residence in the prior three years) on a one-unit principal residence, " +
        "or use of HomeReady / Home Possible with income limits.",
      cite: "Fannie Mae Selling Guide B5-6",
    });
  }

  if (pmiRate > 0) {
    const monthly = (pmiRate / 100 * loanAmount) / 12;
    flags.push({
      level: "warn",
      title: `PMI applies at ${ltv.toFixed(1)}% LTV — about $${Math.round(monthly).toLocaleString()}/mo`,
      detail:
        `Borrower-paid monthly mortgage insurance runs at roughly ${pmiRate.toFixed(2)}% of the ` +
        `original loan amount per year. You can request cancellation at 80% LTV with a good payment ` +
        `history (the servicer may require an appraisal), and the servicer must terminate it ` +
        `automatically at 78% on the original amortization schedule. ` +
        (pmiEndsMonth
          ? `On these inputs it falls off around month ${pmiEndsMonth} (year ${Math.ceil(pmiEndsMonth / 12)}).`
          : "On these inputs it runs to the midpoint of the term."),
      cite: "Homeowners Protection Act, 12 U.S.C. § 4902",
    });
  } else if (ltv > 80 && s.pmi.mode === "none") {
    flags.push({
      level: "warn",
      title: "PMI suppressed above 80% LTV",
      detail:
        "You've turned mortgage insurance off while borrowing more than 80% of value. That only " +
        "reflects reality with lender-paid MI (priced into a higher rate) or a piggyback second. " +
        "Otherwise the comparison understates this scenario's cost.",
    });
  } else {
    flags.push({
      level: "ok",
      title: "No mortgage insurance at 80% LTV or below",
      detail: "20% down avoids PMI entirely on a conventional loan.",
    });
  }

  if (s.paymentType === "io") {
    flags.push({
      level: "warn",
      title: "Interest-only loans are non-QM and are qualified at the recast payment",
      detail:
        "An interest-only mortgage fails the qualified-mortgage definition, so pricing is worse and " +
        "the lender underwrites you at the fully-amortizing payment that starts after the IO period, " +
        "not at the low initial payment. Check the recast row in the income table.",
      cite: "12 C.F.R. § 1026.43(e)(2)(i)",
    });
  }

  if (loanAmount > ACQUISITION_DEBT_CAP) {
    flags.push({
      level: "warn",
      title: "Interest above $750,000 of acquisition debt is not deductible",
      detail:
        `Only the interest attributable to the first $${ACQUISITION_DEBT_CAP.toLocaleString()} of ` +
        `acquisition debt is deductible, so about ` +
        `${((ACQUISITION_DEBT_CAP / loanAmount) * 100).toFixed(0)}% of this loan's interest qualifies.`,
      cite: "IRC § 163(h)(3)(F)",
    });
  }

  return flags;
}

/* ── Main engine ──────────────────────────────────────────────────────── */

export function computeScenario(inputs: Inputs, scenario: Scenario): ScenarioResult {
  const p = inputs.property;
  const s = scenario;

  const downPayment = (p.price * s.downPaymentPct) / 100;
  const loanAmount = Math.max(0, p.price - downPayment);
  const ltv = p.price > 0 ? (loanAmount / p.price) * 100 : 0;

  // ── Rate
  const noteTermYears = s.balloonMonths > 0 ? s.balloonMonths / 12 : s.termYears;
  const floorPct =
    s.kind === "family" ? afrFloor(s.afrMonth, noteTermYears, s.compounding) : null;
  const ratePct =
    s.kind === "family" && s.rateMode === "afr"
      ? (floorPct ?? 0) * s.afrMultiple
      : s.ratePct;
  const monthlyRate = monthlyRateFrom(ratePct, s.compounding);

  // ── Mortgage insurance (traditional only — a private lender does not buy MI)
  const pmiRate = s.kind === "traditional" ? resolvePmiRate(s.pmi, ltv) : 0;
  const upfrontPmi =
    s.kind === "traditional" && ltv > 80 && s.pmi.mode !== "none"
      ? (loanAmount * s.pmi.upfrontPct) / 100
      : 0;

  const termMonths = Math.round(s.termYears * 12);
  const amort = buildSchedule({
    loanAmount,
    monthlyRate,
    termMonths,
    ioMonths: s.paymentType === "io" ? s.ioMonths : 0,
    extraMonthlyPrincipal: s.extraMonthlyPrincipal,
    balloonMonths: s.balloonMonths,
    pmiAnnualPct: pmiRate,
    pmiCancelLtv: s.pmi.cancelAtLtv,
    originalValue: p.price,
  });

  // ── Cash to close
  const points = (loanAmount * s.pointsPct) / 100;
  const closingCosts =
    (p.price * p.closingCostPct) / 100 + (s.kind === "traditional" ? s.originationFees : 0);
  const cashToClose = downPayment + closingCosts + points + upfrontPmi;

  // ── Year-by-year roll-up
  const horizon = Math.max(1, Math.round(p.horizonYears));
  const years: YearRow[] = [];

  for (let y = 1; y <= horizon; y++) {
    const carry = carryingCosts(p, y);
    const monthsInYear = amort.rows.filter((r) => r.year === y);
    const interest = monthsInYear.reduce((a, r) => a + r.interest, 0);
    const principal = monthsInYear.reduce((a, r) => a + r.principal + r.extraPrincipal, 0);
    const pmi = monthsInYear.reduce((a, r) => a + r.pmi, 0);
    const debtService = interest + principal;
    const last = monthsInYear[monthsInYear.length - 1];
    const endingBalance = last ? last.closingBalance : 0;

    const pitia = debtService + pmi + carry.propertyTax + carry.insurance + carry.hoa;
    const totalOutflow = pitia + carry.maintenance + carry.utilities;

    // Simplified itemizing benefit: deductible mortgage interest (capped to the
    // first $750k of acquisition debt) plus property tax inside the SALT cap,
    // measured against the standard deduction.
    let taxBenefit = 0;
    if (p.tax.applyDeductions) {
      const deductibleShare = loanAmount > 0 ? Math.min(1, ACQUISITION_DEBT_CAP / loanAmount) : 0;
      const itemized =
        interest * deductibleShare +
        Math.min(carry.propertyTax, SALT_CAP) +
        p.tax.otherItemized;
      taxBenefit = Math.max(0, itemized - p.tax.standardDeduction) * (p.tax.marginalRatePct / 100);
    }

    const monthsCount = monthsInYear.length || 12;

    years.push({
      year: y,
      homeValue: carry.homeValueEnd,
      endingBalance,
      equity: carry.homeValueEnd - endingBalance,
      interest,
      principal,
      pmi,
      propertyTax: carry.propertyTax,
      insurance: carry.insurance,
      hoa: carry.hoa,
      maintenance: carry.maintenance,
      utilities: carry.utilities,
      debtService,
      pitia,
      totalOutflow,
      costOfOwning: totalOutflow - principal,
      taxBenefit,
      rent: carry.rent,
      monthly: {
        debtService: debtService / monthsCount,
        pitia: pitia / 12,
        allIn: totalOutflow / 12,
        rent: carry.rent / 12,
      },
    });
  }

  // ── Income tests, on the first scheduled payment
  const y1 = carryingCosts(p, 1);
  const monthlyEscrow = (y1.propertyTax + y1.insurance) / 12 + y1.hoa / 12;
  const firstMonthPmi = amort.rows[0]?.pmi ?? 0;
  const income = incomeRequirement(
    amort.basePayment + firstMonthPmi + monthlyEscrow,
    p.grossIncomeAnnual,
    p.otherMonthlyDebt,
  );
  const incomeAtRecast =
    amort.recastPayment !== null
      ? incomeRequirement(
          amort.recastPayment + firstMonthPmi + monthlyEscrow,
          grown(p.grossIncomeAnnual, p.growth.income, Math.floor(s.ioMonths / 12)),
          p.otherMonthlyDebt,
        )
      : null;

  // ── Rent vs own: both start with the same cash, the cheaper one invests the
  //    difference at the renter's investment return.
  let ownerPortfolio = 0;
  let renterPortfolio = cashToClose;
  let breakevenYear: number | null = null;
  const r = p.growth.investment / 100;

  for (const row of years) {
    const ownCost = row.totalOutflow - row.taxBenefit;
    const rentCost = row.rent;
    ownerPortfolio = ownerPortfolio * (1 + r) + Math.max(0, rentCost - ownCost);
    renterPortfolio = renterPortfolio * (1 + r) + Math.max(0, ownCost - rentCost);

    const saleNet = row.homeValue * (1 - p.sellingCostPct / 100) - row.endingBalance;
    const ownNet = saleNet + ownerPortfolio;
    if (breakevenYear === null && ownNet >= renterPortfolio) breakevenYear = row.year;
  }

  const lastYear = years[years.length - 1];
  const netPositionOwn =
    lastYear.homeValue * (1 - p.sellingCostPct / 100) - lastYear.endingBalance + ownerPortfolio;
  const netPositionRent = renterPortfolio;

  // ── Flags
  const flags =
    s.kind === "family"
      ? familyFlags(s, p, loanAmount, ratePct, floorPct ?? 0)
      : traditionalFlags(s, p, loanAmount, ltv, pmiRate, amort.pmiEndsMonth);

  if (s.balloonMonths > 0) {
    const balloonRow = amort.rows.find((row) => row.balloonDue !== undefined);
    if (balloonRow) {
      flags.unshift({
        level: "warn",
        title: `Balloon of $${Math.round(balloonRow.balloonDue!).toLocaleString()} due at month ${s.balloonMonths}`,
        detail:
          "The whole remaining balance comes due on that date. Plan the refinance, sale or renewal " +
          "now, and note that renewing at a new rate resets the AFR test on a family note.",
      });
    }
  }

  const horizonRow = years[Math.min(horizon, years.length) - 1];

  return {
    scenario: s,
    color: SERIES_COLORS[s.colorIndex % SERIES_COLORS.length],
    loanAmount,
    downPayment,
    ltv,
    ratePct,
    monthlyRate,
    afrFloorPct: floorPct,
    cashToClose,
    closingCosts,
    points,
    upfrontPmi,
    basePayment: amort.basePayment,
    recastPayment: amort.recastPayment,
    firstMonthPmi,
    schedule: amort.rows,
    years,
    totalInterest: amort.totalInterest,
    totalPmi: amort.totalPmi,
    pmiMonths: amort.pmiMonths,
    pmiEndsMonth: amort.pmiEndsMonth,
    balanceAtHorizon: horizonRow.endingBalance,
    interestToHorizon: years.reduce((a, row) => a + row.interest, 0),
    income,
    incomeAtRecast,
    flags,
    netPositionOwn,
    netPositionRent,
    breakevenYear,
  };
}

export function computeAll(inputs: Inputs): ScenarioResult[] {
  return inputs.scenarios
    .filter((s) => s.enabled)
    .map((s) => computeScenario(inputs, s));
}
