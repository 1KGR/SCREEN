import React, { useEffect, useMemo, useState } from "react";
import { fetchMonitorState, type LiveMonitorPayload } from "../studio/liveMonitorSync";
import { calculateSceneEighths, type CrewCategory } from "../studio/slateMarksEngine";

export const PhoneMonitorView: React.FC = () => {
  const [data, setData] = useState<LiveMonitorPayload | null>(null);
  const [tab, setTab] = useState<"script" | "crew" | "director">("script");
  const [actorFilter, setActorFilter] = useState("");

  useEffect(() => {
    let active = true;
    const poll = async () => {
      const next = await fetchMonitorState();
      if (active && next) setData(next);
    };
    void poll();
    const id = window.setInterval(() => void poll(), 1800);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const blocks = data?.blocks ?? [];
  const annotations = data?.annotations ?? [];
  const eighths = useMemo(() => calculateSceneEighths(blocks), [blocks]);
  const characters = useMemo(
    () => Array.from(new Set(blocks.filter((b) => b.kind === "character").map((b) => b.text))),
    [blocks]
  );

  let currentChar = "";

  return (
    <div className="min-h-screen bg-[#06080B] pb-10 text-[#F2EFE9]">
      {/* Sticky Top Status Bar */}
      <header className="sticky top-0 z-20 border-b border-[#1E2530] bg-[#06080B]/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#38B2AC]" />
              <span className="text-sm font-semibold text-[#E5A93B]">
                {data?.projectTitle || "Dr.Screenplay Monitor"}
              </span>
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-[#8E98A8]">
              {data?.draftLabel || "WAITING FOR LAPTOP"} · {eighths.formatted} (~{eighths.estimatedShootMins}m)
            </div>
          </div>
          {tab === "script" && characters.length > 0 && (
            <select
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="rounded border border-[#1E2530] bg-[#0C0F14] px-2 py-1 text-xs text-[#F2EFE9]"
            >
              <option value="">All Sides</option>
              {characters.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Mobile Tab Switcher */}
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          {(["script", "crew", "director"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md border py-1.5 text-xs font-medium ${
                tab === t
                  ? "border-[#E5A93B] bg-[#E5A93B]/15 text-[#E5A93B]"
                  : "border-[#1E2530] bg-[#0C0F14] text-[#8E98A8]"
              }`}
            >
              {t === "script" ? "Script" : t === "crew" ? `Crew (${annotations.length})` : "Director"}
            </button>
          ))}
        </div>
      </header>

      <main className="p-4">
        {tab === "script" && (
          <div className="space-y-3 font-mono text-sm leading-relaxed">
            {blocks.length === 0 ? (
              <p className="text-xs text-[#667085]">Waiting for active scene from laptop...</p>
            ) : (
              blocks.map((b) => {
                if (b.kind === "character") currentChar = b.text;
                const isSide =
                  actorFilter &&
                  (b.kind === "character" || b.kind === "dialogue") &&
                  currentChar === actorFilter;
                return (
                  <div
                    key={b.id}
                    className={`${isSide ? "rounded border-l-2 border-[#E5A93B] bg-[#E5A93B]/10 py-0.5 pl-2" : ""} ${
                      b.kind === "slugline"
                        ? "pt-2 font-bold text-[#E5A93B]"
                        : b.kind === "character"
                        ? "pl-12 pt-2 font-bold"
                        : b.kind === "dialogue"
                        ? "pl-6 pr-4 text-[#E2E8F0]"
                        : "text-[#CBD5E1]"
                    }`}
                  >
                    {b.text}
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === "crew" && (
          <div className="space-y-3">
            {(["PROP", "WARDROBE", "SFX", "VEHICLE", "STUNT"] as CrewCategory[]).map((cat) => {
              const items = Array.from(
                new Set(annotations.filter((a) => a.category === cat).map((a) => a.word))
              );
              return (
                <div key={cat} className="rounded-lg border border-[#1E2530] bg-[#0C0F14] p-3">
                  <div className="text-xs font-semibold text-[#38B2AC]">
                    {cat} ({items.length})
                  </div>
                  <p className="mt-1 text-xs text-[#CBD5E1]">
                    {items.length ? items.join(" · ") : "None tagged"}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {tab === "director" && (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#1E2530] bg-[#0C0F14] p-3">
              <div className="text-[11px] uppercase tracking-wider text-[#E5A93B]">
                Facing Page Notes
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-[#E2E8F0]">
                {data?.directorNotes || "No director notes yet."}
              </p>
            </div>
            {data?.sketchDataUrl && (
              <img
                src={data.sketchDataUrl}
                alt="Director Blocking Sketch"
                className="w-full rounded-lg border border-[#1E2530] bg-[#080B0F]"
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default PhoneMonitorView;
