import React, { useMemo, useState } from "react";
import {
  buildAutoBudgetFromStripboard,
  budgetToCsv,
  DEPARTMENT_LABELS,
  formatMoney,
  type BudgetCurrency,
  type BudgetDepartment,
  type BudgetLineItem,
} from "../studio/budgetEngine";
import type { StripboardScene } from "../studio/stripboardEngine";

interface ShootBudgetEstimatorProps {
  projectTitle?: string;
  strips: StripboardScene[];
}

export const ShootBudgetEstimator: React.FC<ShootBudgetEstimatorProps> = ({
  projectTitle = "MANDAPAM",
  strips,
}) => {
  const [currency, setCurrency] = useState<BudgetCurrency>("INR");
  const [contingencyPct, setContingencyPct] = useState(10);
  const [items, setItems] = useState<BudgetLineItem[]>(() =>
    buildAutoBudgetFromStripboard(strips, "INR")
  );

  const switchCurrency = (next: BudgetCurrency) => {
    setCurrency(next);
    setItems(buildAutoBudgetFromStripboard(strips, next));
  };

  const updateItem = (id: string, field: "quantity" | "rate", value: number) => {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, [field]: Math.max(0, value) } : i))
    );
  };

  const addCustomLine = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        department: "ART_PROPS_WARDROBE",
        label: "Custom Production Item",
        unit: "flat",
        quantity: 1,
        rate: currency === "INR" ? 2500 : 100,
      },
    ]);
  };

  const { subtotal, contingency, grandTotal } = useMemo(() => {
    const sub = items.reduce((acc, i) => acc + i.quantity * i.rate, 0);
    const cont = Math.round((sub * contingencyPct) / 100);
    return { subtotal: sub, contingency: cont, grandTotal: sub + cont };
  }, [items, contingencyPct]);

  const exportCsv = () => {
    const csv = budgetToCsv(items, contingencyPct, currency);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectTitle.replace(/\s+/g, "_")}_Shoot_Budget_${currency}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const departments = Object.keys(DEPARTMENT_LABELS) as BudgetDepartment[];

  return (
    <div className="space-y-6 rounded-2xl border border-[#1E2530] bg-[#06080B] p-6 text-[#F2EFE9]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2530] pb-4">
        <div>
          <h2 className="text-lg font-semibold text-[#E5A93B]">
            ShootBudget · Producer Line-Item Estimator
          </h2>
          <p className="text-xs text-[#8E98A8]">
            Auto-calculated from {strips.length} scheduled scenes. Edit any rate or quantity inline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-[#1E2530] bg-[#0C0F14] p-0.5 text-xs">
            {(["INR", "USD"] as BudgetCurrency[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => switchCurrency(c)}
                className={`rounded px-2.5 py-1 font-medium ${
                  currency === c ? "bg-[#E5A93B] text-[#06080B]" : "text-[#8E98A8]"
                }`}
              >
                {c === "INR" ? "₹ INR" : "$ USD"}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={addCustomLine}
            className="rounded-md border border-[#1E2530] bg-[#0C0F14] px-3 py-1.5 text-xs text-[#F2EFE9] hover:border-[#E5A93B]"
          >
            + Add Line
          </button>

          <button
            type="button"
            onClick={exportCsv}
            className="rounded-md bg-[#E5A93B] px-3.5 py-1.5 text-xs font-semibold text-[#06080B]"
          >
            Export Producer CSV
          </button>
        </div>
      </header>

      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#1E2530] bg-[#0C0F14] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#8E98A8]">Subtotal</div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#F2EFE9]">
            {formatMoney(subtotal, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E2530] bg-[#0C0F14] p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#8E98A8]">
            <span>Contingency</span>
            <input
              type="number"
              min={0}
              max={30}
              value={contingencyPct}
              onChange={(e) => setContingencyPct(Number(e.target.value) || 0)}
              className="w-12 rounded border border-[#2C2C2E] bg-[#0A0A0A] px-1.5 py-0.5 text-right text-xs text-[#FDB833]"
            />
          </div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#FDB833]">
            {formatMoney(contingency, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-[#E5A93B]/40 bg-[#E5A93B]/10 p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#E5A93B]">
            Estimated Grand Total
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#E5A93B]">
            {formatMoney(grandTotal, currency)}
          </div>
        </div>
      </div>

      {/* Department Tables */}
      <div className="space-y-4">
        {departments.map((dept) => {
          const deptItems = items.filter((i) => i.department === dept);
          if (deptItems.length === 0) return null;
          const deptTotal = deptItems.reduce((sum, i) => sum + i.quantity * i.rate, 0);

          return (
            <section
              key={dept}
              className="overflow-hidden rounded-xl border border-[#1E2530] bg-[#0C0F14]"
            >
              <div className="flex items-center justify-between border-b border-[#1E2530] bg-[#10141C] px-4 py-2.5 text-xs">
                <span className="font-semibold text-[#F2EFE9]">{DEPARTMENT_LABELS[dept]}</span>
                <span className="font-mono font-semibold text-[#E5A93B]">
                  {formatMoney(deptTotal, currency)}
                </span>
              </div>

              <div className="divide-y divide-[#1E2530]/60">
                {deptItems.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-12 items-center gap-2 px-4 py-2.5 text-xs"
                  >
                    <input
                      value={item.label}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, label: e.target.value } : x))
                        )
                      }
                      className="col-span-5 bg-transparent text-[#DCE2EC] outline-none focus:text-white"
                    />
                    <div className="col-span-2 flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        value={item.quantity}
                        onChange={(e) => updateItem(item.id, "quantity", Number(e.target.value))}
                        className="w-16 rounded border border-[#1E2530] bg-[#06080B] px-2 py-1 text-right font-mono"
                      />
                      <span className="text-[10px] text-[#667085]">{item.unit}</span>
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        min={0}
                        value={item.rate}
                        onChange={(e) => updateItem(item.id, "rate", Number(e.target.value))}
                        className="w-full rounded border border-[#1E2530] bg-[#06080B] px-2 py-1 text-right font-mono"
                      />
                    </div>
                    <div className="col-span-2 text-right font-mono font-semibold text-[#F2EFE9]">
                      {formatMoney(item.quantity * item.rate, currency)}
                    </div>
                    <div className="col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                        className="text-[#667085] hover:text-[#E05A4F]"
                        title="Remove line"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default ShootBudgetEstimator;
