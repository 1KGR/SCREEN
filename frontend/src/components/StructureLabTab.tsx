import React, { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Layers, Sparkles } from "lucide-react";
import type { DraftBlock } from "../studio/scriptCraftEngine";
import {
  applySimulatedStructureToBlocks,
  evaluateScriptAcrossStructures,
  type NarrativeStructureId,
} from "../studio/narrativeStructureLab";

interface StructureLabTabProps {
  blocks: DraftBlock[];
  onApplyOrder?: (newBlocks: DraftBlock[], structureName: string) => void;
}

export const StructureLabTab: React.FC<StructureLabTabProps> = ({ blocks, onApplyOrder }) => {
  const evaluations = useMemo(() => evaluateScriptAcrossStructures(blocks), [blocks]);
  const [selectedId, setSelectedId] = useState<NarrativeStructureId>(
    evaluations[0]?.id ?? "indian-interval"
  );
  const [filter, setFilter] = useState<"ALL" | "Linear" | "Non-Linear">("ALL");
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  const visibleList = evaluations.filter((e) => filter === "ALL" || e.category === filter);
  const active = evaluations.find((e) => e.id === selectedId) ?? evaluations[0];

  const handleApply = () => {
    if (!active || !onApplyOrder) return;
    const reordered = applySimulatedStructureToBlocks(blocks, active);
    onApplyOrder(reordered, active.name);
    setAppliedBanner(`Applied "${active.name}" order to DraftRoom (Ctrl+Z to undo anytime).`);
    window.setTimeout(() => setAppliedBanner(null), 4000);
  };

  return (
    <div className="space-y-5 rounded-2xl border border-[#1E2530] bg-[#06080B] p-6 text-[#F2EFE9]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2530] pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#38B2AC]">
            StructureLab · Linear vs Non-Linear Simulator
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#F2EFE9]">
            Test Your Script Across Proven Cinema Structures
          </h2>
        </div>

        <div className="flex rounded-md border border-[#1E2530] bg-[#0C0F14] p-0.5 text-xs">
          {(["ALL", "Linear", "Non-Linear"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded px-3 py-1 ${
                filter === f ? "bg-[#E5A93B] font-semibold text-[#06080B]" : "text-[#8E98A8]"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </header>

      {appliedBanner && (
        <div className="flex items-center gap-2 rounded-lg border border-[#38B2AC]/40 bg-[#38B2AC]/10 px-4 py-2.5 text-xs text-[#38B2AC]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{appliedBanner}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibleList.map((st) => {
          const isSelected = st.id === active?.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedId(st.id)}
              className={`rounded-xl border p-4 text-left transition ${
                isSelected
                  ? "border-[#E5A93B] bg-[#E5A93B]/10"
                  : "border-[#1E2530] bg-[#0C0F14] hover:border-[#334155]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="rounded border border-[#1E2530] bg-[#06080B] px-2 py-0.5 font-mono text-[10px] text-[#8E98A8]">
                  {st.category}
                </span>
                <span className="font-mono text-base font-bold text-[#E5A93B]">{st.score}/100</span>
              </div>
              <div className="mt-2 text-sm font-semibold text-[#F2EFE9]">{st.name}</div>
              <p className="mt-1 line-clamp-2 text-xs text-[#8E98A8]">{st.tagline}</p>
              <div className="mt-3 flex items-center justify-between text-[11px]">
                <span className="text-[#38B2AC]">{st.verdictBadge}</span>
                <span className="text-[#667085]">{st.famousExamples.slice(0, 2).join(", ")}</span>
              </div>
            </button>
          );
        })}
      </div>

      {active && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="space-y-4 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-5 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-[#1E2530] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#E5A93B]">{active.name}</h3>
                <p className="text-xs text-[#8E98A8]">
                  References: {active.famousExamples.join(" · ")}
                </p>
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl font-bold text-[#E5A93B]">{active.score}</div>
                <div className="text-[10px] text-[#667085]">FIT SCORE</div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold text-[#38B2AC]">Why It Works For Your Script</div>
              <ul className="list-disc space-y-1 pl-4 text-[#CBD5E1]">
                {active.whyItFits.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>

            {active.watchOut.length > 0 && (
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-[#E05A4F]">Watch Out</div>
                <ul className="list-disc space-y-1 pl-4 text-[#CBD5E1]">
                  {active.watchOut.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-lg border border-[#E5A93B]/30 bg-[#E5A93B]/5 p-3 text-xs text-[#E2E8F0]">
              <div className="flex items-center gap-1.5 font-semibold text-[#E5A93B]">
                <Sparkles className="h-3.5 w-3.5" /> Director&apos;s Note
              </div>
              <p className="mt-1 text-[#CBD5E1]">{active.directorSuggestion}</p>
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2530] pb-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F2EFE9]">
                <Layers className="h-4 w-4 text-[#38B2AC]" />
                Live Scene Order Preview ({active.simulatedOrder.length} Scenes)
              </div>
              {onApplyOrder && (
                <button
                  type="button"
                  onClick={handleApply}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#E5A93B] px-3.5 py-1.5 text-xs font-semibold text-[#06080B] hover:brightness-110"
                >
                  Apply This Order to DraftRoom
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="max-h-[380px] space-y-2.5 overflow-y-auto">
              {active.simulatedOrder.map((slot, idx) => (
                <div
                  key={`${slot.originalSceneNumber}-${idx}`}
                  className="rounded-lg border border-[#1E2530] bg-[#06080B] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#38B2AC]">
                      {idx + 1}. {slot.slotLabel}
                    </span>
                    <span className="font-mono text-[10px] text-[#667085]">
                      From SC {slot.originalSceneNumber}
                    </span>
                  </div>
                  <div className="mt-1 font-mono font-semibold text-[#E5A93B]">
                    {slot.slugline}
                  </div>
                  <p className="mt-1 text-[#94A3B8]">{slot.previewLine}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

export default StructureLabTab;
