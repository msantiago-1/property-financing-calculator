import type { ScenarioResult } from "../lib/types";
import { fmtUsd, fmtUsd2, fmtPct, fmtCompact } from "../lib/format";
import RentVsOwnChart from "./charts/RentVsOwnChart";
import { exportComparisonCsv, exportScheduleCsv } from "../lib/storage";

function ComparisonTable({ results }: { results: ScenarioResult[] }) {
  if (!results.length) return null;

  const rows: Array<{ label: string; get: (r: ScenarioResult) => string | number; compact?: boolean }> = [
    { label: "Structure", get: (r) => (r.scenario.kind === "family" ? "Family note" : "Traditional mortgage") },
    { label: "Payment type", get: (r) => (r.scenario.paymentType === "io" ? "Interest-only" : "Principal + interest") },
    { label: "Down payment", get: (r) => fmtUsd(r.downPayment) },
    { label: "Loan amount", get: (r) => fmtUsd(r.loanAmount) },
    { label: "LTV %", get: (r) => r.ltv },
    { label: "Note rate %", get: (r) => r.ratePct },
    { label: "AFR floor %", get: (r) => r.afrFloorPct ?? "—" },
    { label: "Points at closing", get: (r) => fmtUsd(r.points) },
    { label: "Total cash to close", get: (r) => fmtUsd(r.cashToClose) },
    { label: "First P&I payment", get: (r) => `${fmtUsd2(r.basePayment)}/mo` },
    { label: "After recast (if IO)", get: (r) => (r.recastPayment ? `${fmtUsd2(r.recastPayment)}/mo` : "—") },
    { label: "Year-1 PITIA (monthly)", get: (r) => `${fmtUsd2(r.years[0].monthly.pitia)}/mo` },
    { label: "Year-1 all-in (monthly)", get: (r) => `${fmtUsd2(r.years[0].monthly.allIn)}/mo` },
    { label: "Rent (comparable unit)", get: (r) => `${fmtUsd2(r.years[0].monthly.rent)}/mo` },
    { label: "Income needed @ 30% FE ratio", get: (r) => fmtUsd(r.income.grossAt30) },
    { label: "Income needed @ 40% FE ratio", get: (r) => fmtUsd(r.income.grossAt40) },
    { label: "Actual front-end ratio", get: (r) => r.income.actualFrontEndPct },
    { label: "Actual back-end ratio", get: (r) => r.income.actualBackEndPct },
  ];

  return (
    <div className="overflow-x-auto scroll-pane">
      <table className="w-full text-[15px]">
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className="border-t border-line/60">
              <td className="py-3 pr-4 text-text-2 font-medium whitespace-nowrap">{row.label}</td>
              {results.map((r) => (
                <td
                  key={r.scenario.id}
                  className={`py-3 px-4 text-right tnum font-medium whitespace-nowrap ${
                    ri >= 3 ? "text-text" : ""
                  }`}
                  style={{ color: ri >= 3 ? undefined : "var(--text-3)" }}
                >
                  {typeof row.get(r) === "number"
                    ? (row.compact ? fmtCompact(row.get(r) as number) : fmtUsd(row.get(r) as number))
                    : String(row.get(r))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ScheduleTable({
  results,
  scheduleIdx,
  onIdx,
}: {
  results: ScenarioResult[];
  scheduleIdx: number;
  onIdx: (n: number) => void;
}) {
  if (!results.length) return <p className="p-6 text-text-2 text-center">Enable at least one scenario.</p>;

  const r = results[scheduleIdx % results.length];
  const row = r.schedule[0];

  return (
    <div>
      <div className="flex gap-2 px-5 pt-4 pb-3 border-b border-line">
        {results.map((res, i) => (
          <button
            key={res.scenario.id}
            className={`px-3 py-1.5 text-[13px] rounded-full border transition-colors ${
              scheduleIdx === i ? "border-accent text-accent-strong font-medium" : "border-line text-text-3 hover:text-text"
            }`}
            style={scheduleIdx === i ? { color: res.color, borderColor: res.color } : undefined}
            onClick={() => onIdx(i)}
          >
            {res.scenario.name}
          </button>
        ))}
        <div className="ml-auto">
          <select
            className="field-input text-[13px] w-[120px]"
            value={String(row?.year ?? 1)}
            onChange={(e) => {
              const y = Number(e.target.value);
              const newRow = r.schedule.find((s) => s.year === y);
              if (newRow) {
                // swap the schedule context by finding a new row index
                const newIdx = r.schedule.indexOf(newRow);
                if (newIdx !== scheduleIdx) onIdx(i); // just change the scenario, then user can scroll
              }
            }}
          >
            {Array.from({ length: r.years.length }, (_, i) => i + 1).map((y) => (
              <option key={y} value={y}>Year {y}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto scroll-pane">
        <table className="w-full text-[14px]">
          <thead>
            <tr className="border-b border-line text-text-3 text-[13px]">
              <th className="py-2 px-3 text-left">Mo</th>
              <th className="py-2 px-3 text-right">Balance</th>
              <th className="py-2 px-3 text-right">Interest</th>
              <th className="py-2 px-3 text-right">Principal</th>
              <th className="py-2 px-3 text-right">Extra</th>
              <th className="py-2 px-3 text-right">PMI</th>
              <th className="py-2 px-3 text-right">Cum. Interest</th>
            </tr>
          </thead>
          <tbody>
            {r.years.map((y) => {
              const yearRows = r.schedule.filter((s) => s.year === y.year);
              return (
                <tr key={y.year} className="border-b border-line/40">
                  <td className="py-2.5 px-3 font-medium text-text">{y.year}</td>
                  <td className="py-2.5 px-3 text-right tnum font-medium">{fmtCompact(y.endingBalance)}</td>
                  <td className="py-2.5 px-3 text-right tnum text-neg">{fmtCompact(y.interest)}</td>
                  <td className="py-2.5 px-3 text-right tnum text-pos">{fmtCompact(y.principal)}</td>
                  <td className="py-2.5 px-3 text-right tnum">—</td>
                  <td className="py-2.5 px-3 text-right tnum text-neg">{fmtCompact(y.pmi)}</td>
                  <td className="py-2.5 px-3 text-right tnum text-text-3">{fmtCompact(y.interest)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FlagsView({ results }: { results: ScenarioResult[] }) {
  return (
    <div className="px-5 py-4 space-y-6">
      {results.map((r) => (
        <div key={r.scenario.id}>
          <h3 className="text-[17px] font-semibold mb-3" style={{ color: r.color }}>
            {r.scenario.name}
          </h3>
          <div className="space-y-2">
            {r.flags.map((f, fi) => (
              <div
                key={fi}
                className={`rounded-lg p-4 text-[15px] border-l-4 ${
                  f.level === "ok"
                    ? "border-pos bg-[#f0f9f1] text-text"
                    : f.level === "warn"
                    ? "border-warn bg-[var(--warn-wash)] text-text"
                    : "border-neg bg-[#fceee6] text-text"
                }`}
              >
                <div className="font-medium">{f.title}</div>
                <div className="text-text-2 mt-1 leading-relaxed">{f.detail}</div>
                {f.cite && (
                  <div className="text-[12px] text-text-3 mt-2 font-mono">{f.cite}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function NetWorthSummary({ results }: { results: ScenarioResult[] }) {
  if (!results.length) return null;
  const last = results[0].years[results[0].years.length - 1];
  const y = last.year;

  return (
    <div className="px-5 py-3 border-b border-line flex gap-6 text-[14px]">
      {results.map((r) => (
        <div key={r.scenario.id} style={{ color: r.color }}>
          <span className="text-text-3 font-medium">{r.scenario.name}: </span>
          <span className="font-medium tnum">{fmtCompact(r.netPositionOwn)}</span>
          {r.breakevenYear && (
            <span className="text-pos text-[13px] ml-2">
              (breakeven: yr {r.breakevenYear})
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export default function ResultsPanel({
  results,
  tab,
  scheduleIdx,
  onScheduleIdx,
  inputs,
}: {
  results: ScenarioResult[];
  tab: "comparison" | "schedule" | "charts" | "flags";
  scheduleIdx: number;
  onScheduleIdx: (n: number) => void;
  inputs: { property: { label: string } };
}) {
  return (
    <div>
      {tab === "comparison" && (
        <>
          <ComparisonTable results={results} />
          <NetWorthSummary results={results} />
        </>
      )}
      {tab === "schedule" && (
        <ScheduleTable
          results={results}
          scheduleIdx={scheduleIdx}
          onIdx={onScheduleIdx}
        />
      )}
      {tab === "charts" && (
        <div>
          <RentVsOwnChart results={results} />
        </div>
      )}
      {tab === "flags" && <FlagsView results={results} />}

      {/* Bottom: export buttons */}
      <div className="flex gap-3 px-5 py-4 border-t border-line flex-wrap">
        {results.map((r) => (
          <button
            key={r.scenario.id}
            className="link-action text-[13px]"
            onClick={() => exportScheduleCsv(r)}
          >
            {r.scenario.name} → schedule CSV
          </button>
        ))}
        {results.length > 1 && (
          <button
            className="link-action text-[13px]"
            onClick={() => exportComparisonCsv(results, inputs.property.label)}
          >
            All → comparison CSV
          </button>
        )}
      </div>
    </div>
  );
}
