import { useState } from "react";
import { DEFAULT_INPUTS } from "../lib/defaults";
import { importJson } from "../lib/storage";
import type { Inputs } from "../lib/types";
import PropertyPanel from "../components/PropertyPanel";
import ScenarioSummary from "../components/ScenarioSummary";
import ResultsPanel from "../components/ResultsPanel";
import { computeAll } from "../lib/scenario";
import { fmtUsd, fmtUsd2, fmtPct, fmtNum } from "../lib/format";

export default function App() {
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [tab, setTab] = useState<"comparison" | "schedule" | "charts" | "flags">("comparison");
  const [scheduleIdx, setScheduleIdx] = useState(0);

  const results = computeAll(inputs);

  return (
    <div className="min-h-[100svh] bg-bg">
      <header className="border-b border-line px-8 py-5 flex items-center justify-between max-w-[1200px] mx-auto">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight">Property Financing Calculator</h1>
          <p className="text-text-2 text-[15px] mt-1">
            Compare traditional mortgages against family notes side by side.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="link-action">
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                importJson(f).then((loaded) => setInputs(loaded)),
              }}
            />
            Import deal
          </label>
          <button
            className="link-action"
            onClick={() => setInputs(DEFAULT_INPUTS)}
          >
            Reset
          </button>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-4 py-6 flex gap-6">
        {/* Left: property inputs */}
        <div className="w-[340px] flex-shrink-0 overflow-y-auto scroll-pane pr-1">
          <PropertyPanel value={inputs} onChange={setInputs} />
        </div>

        {/* Middle: scenario summaries + right: results */}
        <div className="flex-1 min-w-0">
          <div className="grid grid-cols-2 gap-4 mb-8">
            {results.map((r, i) => (
              <ScenarioSummary key={r.scenario.id} result={r} idx={i} />
            ))}
          </div>

          {/* Results panel */}
          <div className="card overflow-hidden">
            <div className="flex border-b border-line">
              {([
                ["comparison", "Comparison"],
                ["schedule", "Schedule"],
                ["charts", "Rent vs Own"],
                ["flags", "Compliance"],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  className={`flex-1 py-3 text-[15px] font-medium text-center transition-colors duration-150 ${
                    tab === key
                      ? "text-accent border-b-2 border-accent"
                      : "text-text-2 hover:text-text"
                  }`}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div
              key={tab}
              style={{
                opacity: 1,
                transition: "opacity 180ms cubic-bezier(0.32, 0.72, 0, 1)",
              }}
            >
              <ResultsPanel
                results={results}
                tab={tab}
                scheduleIdx={scheduleIdx}
                onScheduleIdx={setScheduleIdx}
                inputs={inputs}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
