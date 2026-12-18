import type { ScenarioResult } from "../lib/types";
import { fmtUsd, fmtUsd2, fmtPct, fmtNum, fmtCompact } from "../lib/format";
import RentVsOwnChart from "./charts/RentVsOwnChart";

/** One scenario card in the summary grid. */
export default function ScenarioSummary({
  result,
  idx,
}: {
  result: ScenarioResult;
  idx: number;
}) {
  const s = result.scenario;
  const colorStyle = { color: result.color };
  const y1 = result.years[0];
  const last = result.years[result.years.length - 1];

  const status = s.kind === "family"
    ? (s.rateMode === "afr" ? "at AFR" : `${result.ratePct.toFixed(2)}% manual`)
    : `${s.ratePct}%`;

  return (
    <div
      className="card overflow-hidden"
      style={{ borderLeftWidth: "4px", borderLeftColor: result.color }}
    >
      <div className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h3 className="text-[17px] font-semibold">{s.name}</h3>
            <p className="text-[13px] text-text-3 mt-0.5">
              {s.kind === "family" ? "Family note" : "Traditional mortgage"} · {s.paymentType === "io" ? "IO" : "P&I"}
              {s.balloonMonths > 0 && ` · ${s.balloonMonths / 12}yr balloon`}
            </p>
          </div>
          <div className="text-center flex-shrink-0" style={colorStyle}>
            <div className="text-[13px] font-medium text-text-3">LTV</div>
            <div className="text-[22px] font-semibold leading-none">{result.ltv.toFixed(0)}%</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-[15px]">
          <div>
            <span className="text-text-3 block text-[13px]">Cash to close</span>
            <span className="tnum font-medium">{fmtUsd(result.cashToClose)}</span>
          </div>
          <div>
            <span className="text-text-3 block text-[13px]">First payment</span>
            <span className="tnum font-medium">{fmtUsd2(result.basePayment)}/mo</span>
          </div>
          {result.recastPayment && (
            <div>
              <span className="text-text-3 block text-[13px]">After recast</span>
              <span className="tnum font-medium">{fmtUsd2(result.recastPayment)}/mo</span>
            </div>
          )}
          <div>
            <span className="text-text-3 block text-[13px]">Balance at horizon</span>
            <span className="tnum font-medium">{fmtUsd(result.balanceAtHorizon)}</span>
          </div>
          <div>
            <span className="text-text-3 block text-[13px]">Equity at {result.years.length}yr</span>
            <span className="tnum font-medium">{fmtUsd(last.equity)}</span>
          </div>
          <div>
            <span className="text-text-3 block text-[13px]">Breakeven vs rent</span>
            <span className="tnum font-medium">{result.breakevenYear ? `${result.breakevenYear} yr` : "never in horizon"}</span>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 text-[13px]">
          <span className="text-text-3">Front-end:</span>
          <span className={`font-medium ${result.income.passes30 ? "text-pos" : "text-neg"}`}>
            {result.income.actualFrontEndPct.toFixed(1)}%
          </span>
          <span className="text-text-3">back-end:</span>
          <span className={`font-medium ${result.income.passesBackEnd ? "text-pos" : "text-neg"}`}>
            {result.income.actualBackEndPct.toFixed(1)}%
          </span>
        </div>

        {result.flags.some((f) => f.level === "fail") && (
          <div className="mt-3 text-neg text-[13px] font-medium">
            ⚠ {result.flags.filter((f) => f.level === "fail").length} blocking issue(s)
          </div>
        )}
        {result.flags.some((f) => f.level === "warn") && !result.flags.some((f) => f.level === "fail") && (
          <div className="mt-3 text-warn text-[13px] font-medium">
            ⓘ {result.flags.filter((f) => f.level === "warn").length} warning(s)
          </div>
        )}
      </div>
    </div>
  );
}
