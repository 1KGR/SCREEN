import React, { useEffect, useMemo, useState } from "react";
import {
  buildAutoStripboard,
  buildCallSheetHtml,
  STRIP_COLORS,
  type StripboardScene,
} from "../studio/stripboardEngine";
import type { ScriptBlockItem, SlateAnnotation } from "../studio/slateMarksEngine";

interface ShotDeckStripboardProps {
  projectTitle?: string;
  director?: string;
  blocks: ScriptBlockItem[];
  annotations: SlateAnnotation[];
}

export const ShotDeckStripboard: React.FC<ShotDeckStripboardProps> = ({
  projectTitle = "MANDAPAM",
  director = "KGR",
  blocks,
  annotations,
}) => {
  const initialStrips = useMemo(
    () => buildAutoStripboard(blocks, annotations),
    [blocks, annotations]
  );
  const [strips, setStrips] = useState<StripboardScene[]>(initialStrips);
  const [callTime, setCallTime] = useState("06:00 AM");

  useEffect(() => {
    setStrips(initialStrips);
  }, [initialStrips]);

  const days = useMemo(
    () => Array.from(new Set(strips.map((s) => s.shootDay))).sort((a, b) => a - b),
    [strips]
  );

  const moveStripDay = (id: string, delta: number) => {
    setStrips((prev) =>
      prev.map((s) => (s.id === id ? { ...s, shootDay: Math.max(1, s.shootDay + delta) } : s))
    );
  };

  const downloadCallSheet = (day: number) => {
    const html = buildCallSheetHtml({ projectTitle, shootDay: day, callTime, director, strips });
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectTitle.replace(/\s+/g, "_")}_Day${day}_CallSheet.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 rounded-2xl border border-[#1E2530] bg-[#06080B] p-6 text-[#F2EFE9]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2530] pb-4">
        <div>
          <h2 className="text-lg font-semibold text-[#E5A93B]">ShotDeck · 1st AD Stripboard</h2>
          <p className="text-xs text-[#8E98A8]">
            Auto-grouped by location &amp; Day/Night to minimize company moves.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#8E98A8]">Crew Call:</span>
          <input
            value={callTime}
            onChange={(e) => setCallTime(e.target.value)}
            className="w-24 rounded border border-[#1E2530] bg-[#0C0F14] px-2 py-1 text-xs text-[#F2EFE9]"
          />
        </div>
      </header>

      {days.length === 0 ? (
        <p className="text-xs text-[#8E98A8]">Add at least one scene heading to generate stripboard days.</p>
      ) : (
        <div className="space-y-6">
          {days.map((day) => {
            const dayStrips = strips.filter((s) => s.shootDay === day);
            const totalMins = dayStrips.reduce((sum, s) => sum + s.estimatedShootMins, 0);

            return (
              <section key={day} className="space-y-3 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="rounded bg-[#E5A93B] px-2.5 py-0.5 text-xs font-bold text-[#06080B]">
                      SHOOT DAY {day}
                    </span>
                    <span className="font-mono text-xs text-[#8E98A8]">
                      {dayStrips.length} scenes · ~{(totalMins / 60).toFixed(1)} hrs est.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadCallSheet(day)}
                    className="rounded-md border border-[#FDB833]/55 bg-[#FDB833]/10 px-3 py-1 text-xs font-medium text-[#FDB833] hover:bg-[#FDB833]/18"
                  >
                    Export Day {day} Call Sheet
                  </button>
                </div>

                <div className="space-y-2">
                  {dayStrips.map((strip) => {
                    const palette = STRIP_COLORS[strip.colorKey];
                    return (
                      <div
                        key={strip.id}
                        style={{
                          backgroundColor: palette.bg,
                          borderColor: palette.border,
                          color: palette.text,
                        }}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono font-bold">SC {strip.sceneNumber}</span>
                          <span className="font-semibold">{strip.slugline}</span>
                          <span className="rounded bg-black/10 px-1.5 py-0.5 font-mono text-[10px]">
                            {strip.eighthsFormatted}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {strip.cast.length > 0 && (
                            <span className="text-[11px] opacity-80">
                              Cast: {strip.cast.join(", ")}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => moveStripDay(strip.id, -1)}
                            disabled={strip.shootDay === 1}
                            className="rounded bg-black/15 px-2 py-0.5 text-[10px] font-semibold disabled:opacity-30"
                          >
                            ← Day
                          </button>
                          <button
                            type="button"
                            onClick={() => moveStripDay(strip.id, 1)}
                            className="rounded bg-black/15 px-2 py-0.5 text-[10px] font-semibold"
                          >
                            Day →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ShotDeckStripboard;
