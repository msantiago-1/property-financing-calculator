const currency0 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const currency2 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const plain0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const fmtUsd = (n: number): string =>
  Number.isFinite(n) ? currency0.format(Math.round(n)) : "—";

export const fmtUsd2 = (n: number): string =>
  Number.isFinite(n) ? currency2.format(n) : "—";

export const fmtNum = (n: number): string =>
  Number.isFinite(n) ? plain0.format(n) : "—";

export const fmtPct = (n: number, digits = 2): string =>
  Number.isFinite(n) ? `${n.toFixed(digits)}%` : "—";

/** Compact money for chart axes: $1.2M, $840k. */
export function fmtCompact(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}k`;
  return `${sign}$${Math.round(abs)}`;
}

export function fmtMonths(months: number): string {
  if (!Number.isFinite(months) || months <= 0) return "—";
  const y = Math.floor(months / 12);
  const m = Math.round(months % 12);
  if (y === 0) return `${m} mo`;
  if (m === 0) return `${y} yr`;
  return `${y} yr ${m} mo`;
}

export function fmtDelta(n: number, formatter: (v: number) => string = fmtUsd): string {
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) < 0.5) return "—";
  return `${n > 0 ? "+" : "−"}${formatter(Math.abs(n))}`;
}
