import React, { useEffect, useMemo, useState } from "react";
import { ShieldCheck, Users } from "lucide-react";
import type { DraftBlock } from "../studio/scriptCraftEngine";
import type { SlateAnnotation } from "../studio/slateMarksEngine";
import {
  buildContinuityMatrix,
  buildWorldBookCharacters,
  type CharacterProfile,
} from "../studio/worldBookEngine";

interface WorldBookTabProps {
  projectId?: number;
  blocks: DraftBlock[];
  annotations: SlateAnnotation[];
  onProfilesChange?: (profiles: CharacterProfile[]) => void;
}

export const WorldBookTab: React.FC<WorldBookTabProps> = ({
  projectId,
  blocks,
  annotations,
  onProfilesChange,
}) => {
  const extracted = useMemo(() => buildWorldBookCharacters(blocks), [blocks]);
  const storageKey = projectId ? `dr_screenplay_worldbook_v1:${projectId}` : null;

  const [overrides, setOverrides] = useState<Record<string, Partial<CharacterProfile>>>(() => {
    if (!storageKey || typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, Partial<CharacterProfile>>) : {};
    } catch {
      return {};
    }
  });
  const [view, setView] = useState<"characters" | "timeline" | "continuity">("characters");

  const characters = useMemo(
    () => extracted.map((c) => ({ ...c, ...(overrides[c.id] ?? {}) })),
    [extracted, overrides]
  );

  useEffect(() => {
    if (storageKey && typeof window !== "undefined") {
      window.localStorage.setItem(storageKey, JSON.stringify(overrides));
    }
    onProfilesChange?.(characters);
  }, [characters, overrides, storageKey, onProfilesChange]);

  const continuity = useMemo(
    () => buildContinuityMatrix(blocks, annotations),
    [blocks, annotations]
  );

  const updateField = (id: string, field: keyof CharacterProfile, value: string) => {
    setOverrides((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? {}), [field]: value },
    }));
  };

  return (
    <div className="space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6 text-[#F5F5F7]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#D4D4D8]">
            WorldBook · Bible &amp; Continuity
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#F5F5F7]">
            Verified Cast ({characters.length}) &amp; Scene Continuity
          </h2>
        </div>

        <div className="flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setView("characters")}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 ${
              view === "characters"
                ? "bg-[#FDB833] font-semibold text-[#0A0A0A]"
                : "text-[#8E98A8]"
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Character Bible
          </button>
          <button
            type="button"
            onClick={() => setView("timeline")}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 ${
              view === "timeline"
                ? "bg-[#FDB833] font-semibold text-[#0A0A0A]"
                : "text-[#8E98A8]"
            }`}
          >
            Presence Timeline
          </button>
          <button
            type="button"
            onClick={() => setView("continuity")}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 ${
              view === "continuity"
                ? "bg-[#FDB833] font-semibold text-[#0A0A0A]"
                : "text-[#8E98A8]"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Continuity Matrix ({continuity.rows.length})
          </button>
        </div>
      </header>

      {view === "timeline" ? (
        <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#D4D4D8]">
              Top Cast Scene Presence Timeline
            </span>
            <span className="font-mono text-[10px] text-[#8E98A8]">
              {continuity.allScenes.length} Total Scenes
            </span>
          </div>
          {characters.slice(0, 10).map((c) => {
            const totalSc = Math.max(1, continuity.allScenes.length);
            return (
              <div key={c.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#F5F5F7]">{c.name}</span>
                  <span className="font-mono text-[10px] text-[#8E98A8]">
                    {c.scenesAppeared.length} sc · {c.dialogueCount} lines
                  </span>
                </div>
                <div className="relative flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                  {c.scenesAppeared.map((scNo) => {
                    const idx = Math.max(0, continuity.allScenes.indexOf(scNo));
                    const leftPct = (idx / totalSc) * 100;
                    const widthPct = Math.max(2, (1 / totalSc) * 100);
                    return (
                      <span
                        key={scNo}
                        title={`SC ${scNo}`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className="absolute top-0 bottom-0 rounded-sm bg-[#FDB833]"
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
          {characters.length === 0 && (
            <p className="py-6 text-center text-xs text-[#667085]">
              Add dialogue scenes in DraftRoom to map your character presence timeline.
            </p>
          )}
        </div>
      ) : view === "characters" ? (
        characters.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-hairline)] p-10 text-center text-xs text-[#667085]">
            No speaking characters detected yet. Add dialogue in DraftRoom (e.g., &quot;Dharun: Nee yen vandha?&quot;) to auto-build your Character Bible.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {characters.map((c) => (
              <div
                key={c.id}
                className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
              >
                <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
                  <div>
                    <h3 className="font-mono text-base font-bold text-[#FDB833]">{c.name}</h3>
                    <div className="mt-0.5 font-mono text-[11px] text-[#8E98A8]">
                      {c.dialogueCount} lines · Scenes: {c.scenesAppeared.map((s) => `SC ${s}`).join(", ")}
                    </div>
                  </div>
                  <select
                    value={c.role}
                    onChange={(e) => updateField(c.id, "role", e.target.value)}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[#D4D4D8]"
                  >
                    {(["Protagonist", "Antagonist", "Supporting", "Ensemble"] as const).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <p className="rounded bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[11px] italic text-[#CBD5E1]">
                  &ldquo;{c.sampleLine}&rdquo;
                </p>

                <div className="grid grid-cols-1 gap-2 text-xs">
                  <input
                    value={c.objective}
                    onChange={(e) => updateField(c.id, "objective", e.target.value)}
                    placeholder="Core Objective (What do they desperately want?)"
                    className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 outline-none focus:border-[#FDB833]"
                  />
                  <input
                    value={c.flawOrSecret}
                    onChange={(e) => updateField(c.id, "flawOrSecret", e.target.value)}
                    placeholder="Flaw / Hidden Secret (What holds them back?)"
                    className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 outline-none focus:border-[#FDB833]"
                  />
                  <input
                    value={c.castingNote}
                    onChange={(e) => updateField(c.id, "castingNote", e.target.value)}
                    placeholder="Casting / Look / Voice Reference"
                    className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 outline-none focus:border-[#FDB833]"
                  />
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {continuity.rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#667085]">
              Highlight props, wardrobe, or vehicles in SlateMarks (or click Auto-Scan Crew) to populate your scene-by-scene Continuity Matrix.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] bg-[#10141C] font-mono text-[10px] uppercase text-[#8E98A8]">
                <tr>
                  <th className="px-4 py-3">Element</th>
                  <th className="px-4 py-3">Dept</th>
                  {continuity.allScenes.map((sc) => (
                    <th key={sc} className="px-3 py-3 text-center">
                      SC {sc}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2C2C2E]/60">
                {continuity.rows.map((row) => (
                  <tr key={`${row.category}-${row.item}`}>
                    <td className="px-4 py-2.5 font-medium capitalize text-[#F5F5F7]">
                      {row.item}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-[#D4D4D8]">
                      {row.category}
                    </td>
                    {continuity.allScenes.map((sc) => (
                      <td key={sc} className="px-3 py-2.5 text-center">
                        {row.scenes.includes(sc) ? (
                          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#FDB833]" />
                        ) : (
                          <span className="text-[#2A3240]">·</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};

export default WorldBookTab;
