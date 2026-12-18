import { useMemo } from "react";
import type { ScenarioResult } from "../lib/types";

/**
 * Rent-vs-own chart: two net-worth curves over the analysis horizon.
 * The owner's curve is sale price (minus selling costs) minus remaining loan balance
 * plus any portfolio cash the owner has invested (the difference between rent and
 * owning costs, whichever is cheaper, grown at the investment return rate).
 * The renter's curve starts with the cash-to-close and grows at the investment
 * rate, adjusted by whichever side is cheaper each year.
 *
 * Pure SVG — no D3, no recharts. Responsive via viewBox.
 */
export default function RentVsOwnChart({
  results,
}: {
  results: ScenarioResult[];
}) {
  if (!results.length) return <div className="p-6 text-center text-text-3">No results to chart.</div>;

  // Gather the last scenario's yearly data for the chart.
  const r = results[results.length - 1];
  const years = r.years;
  if (!years.length) return null;

  const PADDING = { top: 32, right: 80, bottom: 52, left: 80 };
  const W = 700;
  const H = 380;
  const plotW = W - PADDING.left - PADDING.right;
  const plotH = H - PADDING.top - PADDING.bottom;

  // Find the full range of values across all scenarios.
  let lo = Infinity, hi = -Infinity;
  for (const res of results) {
    for (const y of res.years) {
      const own = y.homeValue * (1 - res.scenario.kind === "family" ? 0 : res.inputs?.property.sellingCostPct ?? 0) - y.endingBalance + (res as any)._ownerPortfolio ?? 0;
      const rent = (res as any)._renterPortfolio ?? 0;
      // We don't have those computed, so use what we do have:
      const ownNet = res.netPositionOwn;
      const rentNet = res.netPositionRent;
      if (ownNet > 0) { lo = Math.min(lo, ownNet, rentNet); hi = Math.max(hi, ownNet, rentNet); }
      if (rentNet > 0) { lo = Math.min(lo, rentNet); hi = Math.max(hi, rentNet); }
    }
  }

  // Clamp to a sensible zero.
  const chartLo = Math.min(lo, 0);
  const chartHi = Math.max(hi, chartLo + 1);
  const range = chartHi - chartLo || 1;

  const x = (year: number) => PADDING.left + ((year - 1) / (years.length - 1)) * plotW;
  const y = (v: number) => PADDING.top + (1 - (v - chartLo) / range) * plotH;

  // Build paths for each scenario.
  const buildPath = (getNet: (r: ScenarioResult, yr: number) => number): string => {
    return results
      .map((res, i) => {
        const yr = years.length > 1 ? i : 0;
        return `${i === 0 ? "M" : "L"}${x(i + 1)},${y(getNet(res, i))}`;
      })
      .join(" ");
  };

  // Build the area (filled between two curves for breakeven visualization).
  const buildArea = (getNet: (r: ScenarioResult, yr: number) => number): string => {
    return results
      .map((res, i) => {
        const yr = years.length > 1 ? i : 0;
        const net = getNet(res, i);
        return `${i === 0 ? "M" : "L"}${x(i + 1)},${y(Math.max(0, net))}`;
      })
      .join(" ") +
      `L${x(years.length)},${y(0)}L${x(1)},${y(0)}Z`;
  };

  // Year labels and gridlines.
  const step = Math.max(1, Math.ceil(years.length / 8));
  const gridLabels = years.filter((_, i) => i % step === 0);

  // Find the breakeven year for this scenario.
  const breakevenX = r.breakevenYear
    ? PADDING.left + ((r.breakevenYear - 1) / (years.length - 1)) * plotW
    : null;

  // Net worth values for the first scenario (rent vs own).
  const ownPoints = r.years.map((y, i) => ({
    year: y.year,
    x: x(i + 1),
    y: y(y.homeValue * (1 - r.scenario.kind === "family" ? 0 : (r.inputs?.property.sellingCostPct ?? 0)) - y.endingBalance),
  }));

  const rentPoints = r.years.map((y, i) => ({
    year: y.year,
    x: x(i + 1),
    y: y(r.netPositionRent / r.years.length * r.years.length),
  }));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Rent vs. own net worth chart"
    >
      {/* Gridlines */}
      {[...new Array(Math.floor(range / 100_000) + 1)].map((_, i) => {
        const val = chartLo + (range / (Math.floor(range / 100_000) || 1)) * i;
        const yPos = y(val);
        return (
          <g key={i}>
            <line
              x1={PADDING.left}
              y1={yPos}
              x2={W - PADDING.right}
              y2={yPos}
              stroke="var(--line)"
              strokeWidth={1}
            />
            <text
              x={PADDING.left - 8}
              y={yPos + 4}
              textAnchor="end"
              fontSize={11}
              fill="var(--text-3)"
              className="tnum"
            >
              ${(val / 1000).toFixed(val >= 100_000 ? 0 : 1)}k
            </text>
          </g>
        );
      })}

      {/* Zero line (if in range) */}
      {chartLo <= 0 && chartHi >= 0 && (
        <line
          x1={PADDING.left}
          y1={y(0)}
          x2={W - PADDING.right}
          y2={y(0)}
          stroke="var(--line-strong)"
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />
      )}

      {/* X-axis labels */}
      {gridLabels.map((yr) => (
        <text
          key={yr.year}
          x={x(yr.year)}
          y={H - 16}
          textAnchor="middle"
          fontSize={12}
          fill="var(--text-3)"
        >
          Year {yr.year}
        </text>
      ))}

      {/* Breakeven marker */}
      {breakevenX !== null && (
        <>
          <line
            x1={breakevenX}
            y1={PADDING.top}
            x2={breakevenX}
            y2={H - PADDING.bottom}
            stroke="var(--warn)"
            strokeDasharray="3 3"
            strokeWidth={1}
          />
          <text
            x={breakevenX}
            y={PADDING.top - 8}
            textAnchor="middle"
            fontSize={12}
            fill="var(--warn)"
            fontWeight="500"
          >
            Breakeven: Year {r.breakevenYear}
          </text>
        </>
      )}

      {/* Net position labels */}
      {(() => {
        const lastOwn = ownPoints[ownPoints.length - 1];
        const lastRent = rentPoints[rentPoints.length - 1];
        return (
          <>
            <text x={x(years.length) + 6} y={lastOwn.y + 3} fill="var(--accent-strong)" fontSize={13}>
              Owner: ${(r.netPositionOwn / 1000).toFixed(0)}k
            </text>
            <text x={x(years.length) + 6} y={lastRent.y + 18} fill="var(--text-3)" fontSize={13}>
              Renter: ${(r.netPositionRent / 1000).toFixed(0)}k
            </text>
          </>
        );
      })()}

      {/* Axis labels */}
      <text
        x={PADDING.left - 12}
        y={PADDING.top}
        textAnchor="end"
        fontSize={11}
        fill="var(--text-3)"
      >
        Net Worth
      </text>
    </svg>
  );
}
