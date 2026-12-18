import { DEFAULT_INPUTS, DEFAULT_PROPERTY, makeScenario } from "./defaults";
import type { Inputs, ScenarioResult } from "./types";

const DEALS_KEY = "pfc.deals.v1";
const CURRENT_KEY = "pfc.current.v1";

export interface SavedDeal {
  name: string;
  savedAt: string;
  inputs: Inputs;
}

/**
 * Inputs are merged over the defaults on load so that a saved file written by
 * an older version of the app still opens after new fields are added.
 */
export function hydrate(raw: unknown): Inputs {
  if (!raw || typeof raw !== "object") return DEFAULT_INPUTS;
  const obj = raw as Partial<Inputs>;
  const property = {
    ...DEFAULT_PROPERTY,
    ...(obj.property ?? {}),
    growth: { ...DEFAULT_PROPERTY.growth, ...(obj.property?.growth ?? {}) },
    tax: { ...DEFAULT_PROPERTY.tax, ...(obj.property?.tax ?? {}) },
  };
  const scenarios = (obj.scenarios ?? []).map((s) =>
    makeScenario({ ...s, pmi: { ...makeScenario().pmi, ...(s.pmi ?? {}) } }),
  );
  return {
    property,
    scenarios: scenarios.length ? scenarios : DEFAULT_INPUTS.scenarios,
  };
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private browsing or quota — the app still works, it just won't persist */
  }
}

export const loadCurrent = (): Inputs => hydrate(read<unknown>(CURRENT_KEY, null));
export const saveCurrent = (inputs: Inputs): void => write(CURRENT_KEY, inputs);

export const listDeals = (): SavedDeal[] => read<SavedDeal[]>(DEALS_KEY, []);

export function saveDeal(name: string, inputs: Inputs): SavedDeal[] {
  const deals = listDeals().filter((d) => d.name !== name);
  deals.unshift({ name, savedAt: new Date().toISOString(), inputs });
  write(DEALS_KEY, deals);
  return deals;
}

export function deleteDeal(name: string): SavedDeal[] {
  const deals = listDeals().filter((d) => d.name !== name);
  write(DEALS_KEY, deals);
  return deals;
}

/* ── File export / import ─────────────────────────────────────────────── */

function download(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const slug = (s: string): string =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "deal";

export function exportJson(inputs: Inputs): void {
  download(
    `${slug(inputs.property.label)}-financing.json`,
    JSON.stringify(inputs, null, 2),
    "application/json",
  );
}

export function importJson(file: File): Promise<Inputs> {
  return file.text().then((t) => hydrate(JSON.parse(t)));
}

const csvCell = (v: string | number): string =>
  typeof v === "number" ? v.toFixed(2) : `"${v.replace(/"/g, '""')}"`;

/** Full monthly amortization schedule for one scenario. */
export function exportScheduleCsv(result: ScenarioResult): void {
  const head = [
    "Month", "Year", "Opening balance", "Payment", "Interest", "Principal",
    "Extra principal", "PMI", "Closing balance", "LTV %", "Cumulative interest",
    "Cumulative principal", "Cumulative PMI",
  ];
  const lines = [head.join(",")];
  for (const r of result.schedule) {
    lines.push(
      [
        r.month, r.year, r.openingBalance, r.payment, r.interest, r.principal,
        r.extraPrincipal, r.pmi, r.closingBalance, r.ltvOriginal,
        r.cumulativeInterest, r.cumulativePrincipal, r.cumulativePmi,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  download(`${slug(result.scenario.name)}-schedule.csv`, lines.join("\n"), "text/csv");
}

/** Side-by-side summary of every scenario, one column per scenario. */
export function exportComparisonCsv(results: ScenarioResult[], label: string): void {
  const rows: Array<[string, (r: ScenarioResult) => string | number]> = [
    ["Structure", (r) => (r.scenario.kind === "family" ? "Family note" : "Traditional")],
    ["Payment type", (r) => (r.scenario.paymentType === "io" ? "Interest only" : "P&I")],
    ["Purchase price", (r) => r.downPayment + r.loanAmount],
    ["Down payment", (r) => r.downPayment],
    ["Loan amount", (r) => r.loanAmount],
    ["LTV %", (r) => r.ltv],
    ["Note rate %", (r) => r.ratePct],
    ["AFR floor %", (r) => r.afrFloorPct ?? ""],
    ["Term (years)", (r) => r.scenario.termYears],
    ["Cash to close", (r) => r.cashToClose],
    ["Initial P&I", (r) => r.basePayment],
    ["Payment after recast", (r) => r.recastPayment ?? ""],
    ["First-month PMI", (r) => r.firstMonthPmi],
    ["Monthly PITIA (yr 1)", (r) => r.income.housingPayment],
    ["All-in monthly (yr 1)", (r) => r.years[0].monthly.allIn],
    ["Income needed at 30%", (r) => r.income.grossAt30],
    ["Income needed at 40%", (r) => r.income.grossAt40],
    ["Front-end ratio %", (r) => r.income.actualFrontEndPct],
    ["Back-end ratio %", (r) => r.income.actualBackEndPct],
    ["Total interest (full term)", (r) => r.totalInterest],
    ["Total PMI", (r) => r.totalPmi],
    ["Balance at horizon", (r) => r.balanceAtHorizon],
    ["Equity at horizon", (r) => r.years[r.years.length - 1].equity],
    ["Net position owning", (r) => r.netPositionOwn],
    ["Net position renting", (r) => r.netPositionRent],
    ["Breakeven vs renting (yr)", (r) => r.breakevenYear ?? "none in horizon"],
  ];

  const lines = [["Metric", ...results.map((r) => r.scenario.name)].map(csvCell).join(",")];
  for (const [name, get] of rows) {
    lines.push([csvCell(name), ...results.map((r) => csvCell(get(r)))].join(","));
  }
  download(`${slug(label)}-comparison.csv`, lines.join("\n"), "text/csv");
}
