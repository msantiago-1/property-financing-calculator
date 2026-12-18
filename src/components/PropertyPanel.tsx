import { memo } from "react";
import type { Inputs, Property, Property as PropType } from "../lib/types";
import { exportComparisonCsv, exportJson, exportScheduleCsv } from "../lib/storage";

type FieldProps = {
  label: string;
  hint?: string;
  children: React.ReactNode;
  span?: 1 | 2;
};

const Field = memo(function Field({ label, hint, children, span = 1 }: FieldProps) {
  return (
    <div className={span === 2 ? "col-span-2" : ""}>
      <label className="text-[13px] text-text-2 block mb-1.5 font-medium">
        {label}
        {hint && (
          <span className="ml-1 text-text-3 font-normal" title={hint}>
            ⓘ
          </span>
        )}
      </label>
      {children}
    </div>
  );
});

function InputField({
  value,
  onChange,
  type = "text",
  className = "",
  suffix,
  placeholder,
  min,
  max,
  step,
}: {
  value: string | number;
  onChange: (v: string) => void;
  type?: string;
  className?: string;
  suffix?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <input
        type={type}
        className="field-input pr-[3.5ch]"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        min={min}
        max={max}
        step={step ?? undefined}
      />
      {suffix && (
        <span className="absolute right-3 text-text-3 text-[13px] pointer-events-none">
          {suffix}
        </span>
      )}
    </div>
  );
}

/* ── Sub-components ───────────────────────────────────────────────────── */

function PropertySection({
  title,
  value,
  onChange,
}: {
  title: string;
  value: PropType;
  onChange: (patch: Partial<PropType>) => void;
}) {
  const set = (patch: Partial<PropType>) => onChange(patch);

  return (
    <div className="card p-5">
      <h2 className="text-[20px] font-semibold mb-4">{title}</h2>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4">
        <Field label="Purchase price">
          <InputField
            value={value.price}
            onChange={(v) => set({ price: Number(v) })}
            type="number"
            suffix="$"
            placeholder="525,000"
          />
        </Field>
        <Field label="Closing costs">
          <InputField
            value={value.closingCostPct}
            onChange={(v) => set({ closingCostPct: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>

        <Field label="Property tax" span={2}>
          <div className="flex gap-3">
            <div className="flex-1">
              <select
                className="field-input"
                value={value.taxMode}
                onChange={(e) => set({ taxMode: e.target.value as "rate" | "amount" })}
              >
                <option value="rate">As % of assessed value</option>
                <option value="amount">Flat annual amount</option>
              </select>
            </div>
            {value.taxMode === "rate" ? (
              <InputField
                value={value.taxRatePct}
                onChange={(v) => set({ taxRatePct: Number(v) })}
                type="number"
                suffix="%"
                step={0.01}
              />
            ) : (
              <InputField
                value={value.taxAnnual}
                onChange={(v) => set({ taxAnnual: Number(v) })}
                type="number"
                suffix="$"
                placeholder="4,462"
              />
            )}
          </div>
        </Field>
        <Field label="Assessed as % of price" hint="DC assesses near 100%">
          <InputField
            value={value.assessedPctOfPrice}
            onChange={(v) => set({ assessedPctOfPrice: Number(v) })}
            type="number"
            suffix="%"
            step={1}
          />
        </Field>
        <Field label="Owner-occupant exemption" hint="Subtracted from assessed value">
          <InputField
            value={value.taxExemption}
            onChange={(v) => set({ taxExemption: Number(v) })}
            type="number"
            suffix="$"
          />
        </Field>

        <Field label="Annual insurance" hint="HO-6 / homeowners">
          <InputField
            value={value.insuranceAnnual}
            onChange={(v) => set({ insuranceAnnual: Number(v) })}
            type="number"
            suffix="$"
            placeholder="900"
          />
        </Field>
        <Field label="HOA / condo fee">
          <InputField
            value={value.hoaMonthly}
            onChange={(v) => set({ hoaMonthly: Number(v) })}
            type="number"
            suffix="$/mo"
            placeholder="525"
          />
        </Field>
        <Field label="Special assessment" hint="Added to monthly HOA, runs for N months">
          <InputField
            value={value.hoaSpecialAssessmentMonthly}
            onChange={(v) => set({ hoaSpecialAssessmentMonthly: Number(v) })}
            type="number"
            suffix="$/mo"
          />
        </Field>
        <Field label="Special assessment runs" hint="In months (0 = never)">
          <InputField
            value={value.hoaSpecialAssessmentMonths}
            onChange={(v) => set({ hoaSpecialAssessmentMonths: Number(v) })}
            type="number"
            step={1}
          />
        </Field>
      </div>
    </div>
  );
}

function IncomeSection({
  value,
  onChange,
}: {
  value: Pick<PropType, "rentMonthly" | "rentersInsuranceMonthly" | "grossIncomeAnnual" | "otherMonthlyDebt">;
  onChange: (patch: Partial<PropType>) => void;
}) {
  const set = (patch: Partial<PropType>) => onChange(patch);

  return (
    <div className="card p-5">
      <h2 className="text-[20px] font-semibold mb-4">Income &amp; Rent</h2>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4">
        <Field label="Gross annual income">
          <InputField
            value={value.grossIncomeAnnual}
            onChange={(v) => set({ grossIncomeAnnual: Number(v) })}
            type="number"
            suffix="$"
            placeholder="110,000"
          />
        </Field>
        <Field label="Other monthly debt" hint="Cars, student loans, cards for the back-end ratio">
          <InputField
            value={value.otherMonthlyDebt}
            onChange={(v) => set({ otherMonthlyDebt: Number(v) })}
            type="number"
            suffix="$"
            placeholder="450"
          />
        </Field>
        <Field label="Market rent (comparable unit)">
          <InputField
            value={value.rentMonthly}
            onChange={(v) => set({ rentMonthly: Number(v) })}
            type="number"
            suffix="$/mo"
            placeholder="2,600"
          />
        </Field>
        <Field label="Renter's insurance" hint="HO-6 renter policy">
          <InputField
            value={value.rentersInsuranceMonthly}
            onChange={(v) => set({ rentersInsuranceMonthly: Number(v) })}
            type="number"
            suffix="$/mo"
            placeholder="18"
          />
        </Field>
      </div>
    </div>
  );
}

function SettingsSection({
  value,
  onChange,
}: {
  value: Pick<
    PropType,
    "sellingCostPct" | "horizonYears" | "units" | "highCostArea"
  > & {
    maintenancePctOfValue: number;
    extraUtilitiesMonthly: number;
  };
  onChange: (patch: Partial<PropType>) => void;
}) {
  const set = (patch: Partial<PropType>) => onChange(patch);

  return (
    <div className="card p-5">
      <h2 className="text-[20px] font-semibold mb-4">Analysis Settings</h2>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4">
        <Field label="Time horizon" hint="Years to analyze">
          <InputField
            value={value.horizonYears}
            onChange={(v) => set({ horizonYears: Number(v) })}
            type="number"
            step={1}
            suffix="yr"
            placeholder="10"
          />
        </Field>
        <Field label="Units (sets the CLL tier)">
          <select
            className="field-input"
            value={value.units}
            onChange={(e) => set({ units: Number(e.target.value) as 1 | 2 | 3 | 4 })}
          >
            <option value={1}>1 unit</option>
            <option value={2}>2 units</option>
            <option value={3}>3 units</option>
            <option value={4}>4 units</option>
          </select>
        </Field>
        <Field label="High-cost area" hint="Uses the CLL ceiling, ~2.5% higher">
          <label className="field-input flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="w-[18px] h-[18px] accent-accent"
              checked={value.highCostArea}
              onChange={(e) => set({ highCostArea: e.target.checked })}
            />
            <span className="text-[15px]">Yes</span>
          </label>
        </Field>
        <Field label="Selling costs" hint="Realtor commissions, transfer taxes, misc.">
          <InputField
            value={value.sellingCostPct}
            onChange={(v) => set({ sellingCostPct: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>
        <Field label="Maintenance / capex" hint="Annual % of home value">
          <InputField
            value={value.maintenancePctOfValue}
            onChange={(v) => set({ maintenancePctOfValue: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>
        <Field label="Extra utilities (owner only)" hint="What a renter would pay">
          <InputField
            value={value.extraUtilitiesMonthly}
            onChange={(v) => set({ extraUtilitiesMonthly: Number(v) })}
            type="number"
            suffix="$/mo"
          />
        </Field>
      </div>
    </div>
  );
}

function GrowthSection({
  value,
  onChange,
}: {
  value: PropType["growth"];
  onChange: (growth: PropType["growth"]) => void;
}) {
  const set = (patch: Partial<PropType["growth"]>) =>
    onChange({ ...value, ...patch });

  return (
    <div className="card p-5">
      <h2 className="text-[20px] font-semibold mb-4">Growth Rates</h2>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4">
        <Field label="Home price appreciation">
          <InputField
            value={value.appreciation}
            onChange={(v) => set({ appreciation: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>
        <Field label="HOA / condo increase">
          <InputField
            value={value.hoa}
            onChange={(v) => set({ hoa: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>
        <Field label="Property assessment increase">
          <InputField
            value={value.taxAssessment}
            onChange={(v) => set({ taxAssessment: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>
        <Field label="Insurance increase">
          <InputField
            value={value.insurance}
            onChange={(v) => set({ insurance: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>
        <Field label="Market rent increase">
          <InputField
            value={value.rent}
            onChange={(v) => set({ rent: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>
        <Field label="Income increase">
          <InputField
            value={value.income}
            onChange={(v) => set({ income: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>
        <Field label="Investment return" hint="Renter's portfolio return">
          <InputField
            value={value.investment}
            onChange={(v) => set({ investment: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>
        <Field label="Maintenance increase">
          <InputField
            value={value.maintenance}
            onChange={(v) => set({ maintenance: Number(v) })}
            type="number"
            suffix="%"
            step={0.1}
          />
        </Field>
      </div>
    </div>
  );
}

/* ── Tax assumptions section ──────────────────────────────────────────── */

function TaxSection({
  value,
  onChange,
}: {
  value: PropType["tax"];
  onChange: (tax: PropType["tax"]) => void;
}) {
  const set = (patch: Partial<PropType["tax"]>) =>
    onChange({ ...value, ...patch });

  return (
    <div className="card p-5">
      <h2 className="text-[20px] font-semibold mb-4">Tax Assumptions</h2>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4">
        <Field label="After-tax figures" span={2}>
          <label className="field-input flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="w-[18px] h-[18px] accent-accent"
              checked={value.applyDeductions}
              onChange={(e) => set({ applyDeductions: e.target.checked })}
            />
            <span className="text-[15px]">Show after-tax costs (itemizing benefit)</span>
          </label>
        </Field>
        {value.applyDeductions && (
          <>
            <Field label="Marginal tax rate" hint="Federal + state combined">
              <InputField
                value={value.marginalRatePct}
                onChange={(v) => set({ marginalRatePct: Number(v) })}
                type="number"
                suffix="%"
                step={0.5}
              />
            </Field>
            <Field label="Standard deduction" hint="Based on filing status">
              <InputField
                value={value.standardDeduction}
                onChange={(v) => set({ standardDeduction: Number(v) })}
                type="number"
                suffix="$"
                placeholder="16,100"
              />
            </Field>
            <Field label="Other itemized deductions" hint="Charity, state taxes not in property tax">
              <InputField
                value={value.otherItemized}
                onChange={(v) => set({ otherItemized: Number(v) })}
                type="number"
                suffix="$"
                placeholder="0"
              />
            </Field>
          </>
        )}
      </div>
    </div>
  );
}

/* ── Export buttons ────────────────────────────────────────────────────── */

function ExportPanel({
  results,
  propertyLabel,
}: {
  results: ReturnType<typeof computeAll>;
  propertyLabel: string;
}) {
  if (!results.length) return null;

  return (
    <div className="card p-5 flex flex-wrap gap-3 mt-6">
      <span className="text-[15px] font-medium text-text-2 self-center">Export:</span>
      <button
        className="link-action"
        onClick={() => exportJson({ property: DEFAULT_INPUTS.property, scenarios: [] })}
      >
        Full deal JSON
      </button>
      <button
        className="link-action"
        onClick={() => exportComparisonCsv(results, propertyLabel)}
      >
        Comparison CSV
      </button>
      {results.map((r) => (
        <button
          key={r.scenario.id}
          className="link-action"
          onClick={() => exportScheduleCsv(r)}
        >
          {r.scenario.name} schedule CSV
        </button>
      ))}
    </div>
  );
}

/* ── Main component ───────────────────────────────────────────────────── */

export default function PropertyPanel({
  value,
  onChange,
}: {
  value: Inputs;
  onChange: (inputs: Inputs) => void;
}) {
  const setProperty = (patch: Partial<PropType>) =>
    onChange({ ...value, property: { ...value.property, ...patch } });
  const setGrowth = (growth: PropType["growth"]) =>
    onChange({
      ...value,
      property: { ...value.property, growth: { ...value.property.growth, ...growth } },
    });
  const setTax = (tax: PropType["tax"]) =>
    onChange({
      ...value,
      property: { ...value.property, tax: { ...value.property.tax, ...tax } },
    });
  const setScenario = (idx: number, patch: Partial<Inputs["scenarios"][0]>) => {
    const scenarios = [...value.scenarios];
    scenarios[idx] = { ...scenarios[idx], ...patch };
    onChange({ ...value, scenarios });
  };

  return (
    <div className="space-y-5">
      <PropertySection value={value.property} onChange={setProperty} />
      <IncomeSection value={value.property} onChange={setProperty} />
      <SettingsSection value={value.property} onChange={setProperty} />
      <GrowthSection value={value.property.growth} onChange={setGrowth} />
      <TaxSection value={value.property.tax} onChange={setTax} />

      <ExportPanel results={computeAll(value)} propertyLabel={value.property.label} />
    </div>
  );
}
