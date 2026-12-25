import React, { useEffect, useMemo, useState } from "react";
import { MapPin, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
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

export const CUSTOM_CHARS_KEY = (projectId: number) =>
  `dr_screenplay_custom_chars_v1:${projectId}`;
export const CUSTOM_LOCS_KEY = (projectId: number) =>
  `dr_screenplay_custom_locs_v1:${projectId}`;

export interface CustomLocationRecord {
  id: string;
  name: string;
  intExt: "INT." | "EXT." | "INT./EXT.";
  mood: string;
  notes: string;
}

export interface CustomCharacterRecord extends CharacterProfile {
  isCustom?: boolean;
  ageOrLook?: string;
  backstory?: string;
  voiceTone?: string;
}

export const WorldBookTab: React.FC<WorldBookTabProps> = ({
  projectId,
  blocks,
  annotations,
  onProfilesChange,
}) => {
  const extracted = useMemo(() => buildWorldBookCharacters(blocks), [blocks]);
  const storageKey = projectId ? `dr_screenplay_worldbook_v1:${projectId}` : null;
  const customKey = projectId ? CUSTOM_CHARS_KEY(projectId) : null;

  const [overrides, setOverrides] = useState<Record<string, Partial<CustomCharacterRecord>>>(() => {
    if (!storageKey || typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, Partial<CustomCharacterRecord>>) : {};
    } catch {
      return {};
    }
  });
  const [customChars, setCustomChars] = useState<CustomCharacterRecord[]>(() => {
    if (!customKey || typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(customKey);
      return raw ? (JSON.parse(raw) as CustomCharacterRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftRole, setDraftRole] = useState<CharacterProfile["role"]>("Supporting");
  const [draftAge, setDraftAge] = useState("");
  const [draftObjective, setDraftObjective] = useState("");
  const [draftFlaw, setDraftFlaw] = useState("");
  const [draftBackstory, setDraftBackstory] = useState("");
  const [draftVoice, setDraftVoice] = useState("");
  const [draftCasting, setDraftCasting] = useState("");
  const customLocKey = projectId ? CUSTOM_LOCS_KEY(projectId) : null;
  const [customLocs, setCustomLocs] = useState<CustomLocationRecord[]>(() => {
    if (!customLocKey || typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(customLocKey);
      return raw ? (JSON.parse(raw) as CustomLocationRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [locCreateOpen, setLocCreateOpen] = useState(false);
  const [locName, setLocName] = useState("");
  const [locIntExt, setLocIntExt] = useState<CustomLocationRecord["intExt"]>("INT.");
  const [locMood, setLocMood] = useState("");
  const [locNotes, setLocNotes] = useState("");
  const [view, setView] = useState<"characters" | "locations" | "timeline" | "continuity">("characters");

  useEffect(() => {
    if (!customLocKey || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(customLocKey, JSON.stringify(customLocs));
      window.dispatchEvent(new CustomEvent("dr-screenplay-locs-updated"));
    } catch {
      // ignore
    }
  }, [customLocs, customLocKey]);

  const handleCreateLocation = () => {
    const clean = locName.trim().toUpperCase();
    if (!clean) return;
    setCustomLocs((prev) => [
      {
        id: `loc-${clean.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`,
        name: clean,
        intExt: locIntExt,
        mood: locMood.trim(),
        notes: locNotes.trim(),
      },
      ...prev,
    ]);
    setLocName("");
    setLocMood("");
    setLocNotes("");
    setLocCreateOpen(false);
  };

  const characters = useMemo<CustomCharacterRecord[]>(() => {
    const merged: CustomCharacterRecord[] = extracted.map((c) => ({
      ...c,
      ...(overrides[c.id] ?? {}),
    }));
    const existingNames = new Set(merged.map((c) => c.name.toUpperCase()));
    for (const cc of customChars) {
      if (!existingNames.has(cc.name.toUpperCase())) {
        merged.unshift({ ...cc, ...(overrides[cc.id] ?? {}), isCustom: true });
      }
    }
    return merged;
  }, [extracted, customChars, overrides]);

  useEffect(() => {
    if (storageKey && typeof window !== "undefined") {
      window.localStorage.setItem(storageKey, JSON.stringify(overrides));
    }
    onProfilesChange?.(characters);
  }, [characters, overrides, storageKey, onProfilesChange]);

  useEffect(() => {
    if (!customKey || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(customKey, JSON.stringify(customChars));
      window.dispatchEvent(new CustomEvent("dr-screenplay-chars-updated"));
    } catch {
      // ignore
    }
  }, [customChars, customKey]);

  const handleCreateCharacter = () => {
    const cleanName = draftName.trim().toUpperCase();
    if (!cleanName) return;
    const id = `custom-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
    const newChar: CustomCharacterRecord = {
      id,
      name: cleanName,
      role: draftRole,
      dialogueCount: 0,
      scenesAppeared: [],
      sampleLine: draftVoice.trim() || "Created in WorldBook — click in DraftRoom to add dialogue.",
      objective: draftObjective.trim(),
      flawOrSecret: draftFlaw.trim(),
      castingNote: draftCasting.trim(),
      ageOrLook: draftAge.trim(),
      backstory: draftBackstory.trim(),
      voiceTone: draftVoice.trim(),
      isCustom: true,
    };
    setCustomChars((prev) => [newChar, ...prev]);
    setDraftName("");
    setDraftAge("");
    setDraftObjective("");
    setDraftFlaw("");
    setDraftBackstory("");
    setDraftVoice("");
    setDraftCasting("");
    setCreateOpen(false);
  };

  const handleDeleteCustom = (id: string) => {
    setCustomChars((prev) => prev.filter((c) => c.id !== id));
  };

  const continuity = useMemo(
    () => buildContinuityMatrix(blocks, annotations),
    [blocks, annotations]
  );

  const updateField = (id: string, field: keyof CustomCharacterRecord, value: string) => {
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
            onClick={() => setView("locations")}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 ${
              view === "locations"
                ? "bg-[#FDB833] font-semibold text-[#0A0A0A]"
                : "text-[#8E98A8]"
            }`}
          >
            <MapPin className="h-3.5 w-3.5" /> Locations ({customLocs.length})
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
          <button
            type="button"
            onClick={() => {
              setView("characters");
              setCreateOpen((v) => !v);
            }}
            className="ml-1 inline-flex items-center gap-1 rounded bg-[#FDB833] px-3 py-1.5 text-xs font-bold text-[#0A0A0A] transition hover:brightness-105"
          >
            <Plus className="h-3.5 w-3.5" /> New Character
          </button>
        </div>
      </header>

      {createOpen && (
        <div className="space-y-3 rounded-xl border border-[#FDB833]/50 bg-[#161618] p-4 text-xs shadow-xl">
          <div className="flex items-center justify-between border-b border-[#2C2C2E] pb-2">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#FDB833]">
              Build New Character Profile (Syncs Live to DraftRoom)
            </span>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="text-[11px] text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Character Name (e.g. VIKRAM)"
              className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 font-mono uppercase text-[#F5F5F7] placeholder:normal-case focus:border-[#FDB833] focus:outline-none"
            />
            <select
              value={draftRole}
              onChange={(e) => setDraftRole(e.target.value as CharacterProfile["role"])}
              className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[#F5F5F7] focus:border-[#FDB833] focus:outline-none"
            >
              {(["Protagonist", "Antagonist", "Supporting", "Ensemble"] as const).map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <input
              value={draftAge}
              onChange={(e) => setDraftAge(e.target.value)}
              placeholder="Age & Physical Look"
              className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[#F5F5F7] focus:border-[#FDB833] focus:outline-none"
            />
            <input
              value={draftObjective}
              onChange={(e) => setDraftObjective(e.target.value)}
              placeholder="Core Objective (What do they want?)"
              className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[#F5F5F7] focus:border-[#FDB833] focus:outline-none"
            />
            <input
              value={draftFlaw}
              onChange={(e) => setDraftFlaw(e.target.value)}
              placeholder="Flaw / Hidden Secret"
              className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[#F5F5F7] focus:border-[#FDB833] focus:outline-none"
            />
            <input
              value={draftVoice}
              onChange={(e) => setDraftVoice(e.target.value)}
              placeholder="Voice / Dialogue Tone (e.g. Dry Tanglish)"
              className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[#F5F5F7] focus:border-[#FDB833] focus:outline-none"
            />
            <input
              value={draftBackstory}
              onChange={(e) => setDraftBackstory(e.target.value)}
              placeholder="Backstory & Character Arc Summary..."
              className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[#F5F5F7] focus:border-[#FDB833] focus:outline-none sm:col-span-2"
            />
            <input
              value={draftCasting}
              onChange={(e) => setDraftCasting(e.target.value)}
              placeholder="Casting / Actor Reference"
              className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[#F5F5F7] focus:border-[#FDB833] focus:outline-none"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!draftName.trim()}
              onClick={handleCreateCharacter}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FDB833] px-4 py-1.5 text-xs font-bold text-[#0A0A0A] transition hover:brightness-105 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" /> Save to Bible &amp; Sync DraftRoom
            </button>
          </div>
        </div>
      )}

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
                    <div className="flex items-center gap-2">
                      <h3 className="font-mono text-base font-bold text-[#FDB833]">{c.name}</h3>
                      {c.isCustom && (
                        <span className="rounded-full border border-[#FDB833]/40 bg-[#FDB833]/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#FDB833]">
                          Custom
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#8E98A8]">
                      {c.isCustom
                        ? `${c.ageOrLook ? `${c.ageOrLook} · ` : ""}Ready in DraftRoom`
                        : `${c.dialogueCount} lines · Scenes: ${c.scenesAppeared.map((s) => `SC ${s}`).join(", ")}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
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
                  {c.isCustom && (
                    <button
                      type="button"
                      aria-label="Delete custom character"
                      onClick={() => handleDeleteCustom(c.id)}
                      className="rounded border border-[#2C2C2E] p-1 text-[#71717A] transition hover:border-[#FF453A] hover:text-[#FF453A]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  </div>
                </div>

                <p className="rounded bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[11px] italic text-[#CBD5E1]">
                  &ldquo;{c.sampleLine}&rdquo;
                </p>

                <div className="grid grid-cols-1 gap-2 text-xs">
                  <input
                    value={c.ageOrLook ?? ""}
                    onChange={(e) => updateField(c.id, "ageOrLook", e.target.value)}
                    placeholder="Age / Physical Look"
                    className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 outline-none focus:border-[#FDB833]"
                  />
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
                    value={c.voiceTone ?? ""}
                    onChange={(e) => updateField(c.id, "voiceTone", e.target.value)}
                    placeholder="Voice / Dialogue Tone (e.g. Crisp Tanglish, measured)"
                    className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 outline-none focus:border-[#FDB833]"
                  />
                  <textarea
                    rows={2}
                    value={c.backstory ?? ""}
                    onChange={(e) => updateField(c.id, "backstory", e.target.value)}
                    placeholder="Backstory & Character Arc Summary..."
                    className="w-full resize-none rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 outline-none focus:border-[#FDB833]"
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
      ) : view === "locations" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#FDB833]">
                Location Bible · Syncs Live to DraftRoom Chips
              </span>
              <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                Save recurring sets once here — they appear as clickable location chips on every scene heading.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLocCreateOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#FDB833] px-3 py-1.5 text-xs font-bold text-[#0A0A0A] transition hover:brightness-105"
            >
              <Plus className="h-3.5 w-3.5" /> New Location
            </button>
          </div>

          {locCreateOpen && (
            <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#FDB833]/50 bg-[#161618] p-4 text-xs sm:grid-cols-3">
              <input
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                placeholder="Location Name (e.g. KOVIL MANDAPAM)"
                className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 font-mono uppercase text-[#F5F5F7] placeholder:normal-case focus:border-[#FDB833] focus:outline-none"
              />
              <select
                value={locIntExt}
                onChange={(e) => setLocIntExt(e.target.value as CustomLocationRecord["intExt"])}
                className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[#F5F5F7] focus:border-[#FDB833] focus:outline-none"
              >
                <option value="INT.">INT.</option>
                <option value="EXT.">EXT.</option>
                <option value="INT./EXT.">INT./EXT.</option>
              </select>
              <input
                value={locMood}
                onChange={(e) => setLocMood(e.target.value)}
                placeholder="Lighting / Mood (e.g. Wet Sodium Night)"
                className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[#F5F5F7] focus:border-[#FDB833] focus:outline-none"
              />
              <input
                value={locNotes}
                onChange={(e) => setLocNotes(e.target.value)}
                placeholder="Key Props, Sound & Production Notes..."
                className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[#F5F5F7] focus:border-[#FDB833] focus:outline-none sm:col-span-2"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLocCreateOpen(false)}
                  className="rounded-lg border border-[#2C2C2E] px-3 py-1.5 text-[#A1A1AA] hover:text-[#F5F5F7]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!locName.trim()}
                  onClick={handleCreateLocation}
                  className="rounded-lg bg-[#FDB833] px-4 py-1.5 font-bold text-[#0A0A0A] hover:brightness-105 disabled:opacity-40"
                >
                  Save Location
                </button>
              </div>
            </div>
          )}

          {customLocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-hairline)] p-8 text-center text-xs text-[#667085]">
              No custom locations saved yet — click <strong className="text-[#FDB833]">+ New Location</strong> to add one.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {customLocs.map((loc) => (
                <div
                  key={loc.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-1.5 py-0.5 font-mono text-[9.5px] text-[#A1A1AA]">
                        {loc.intExt}
                      </span>
                      <h4 className="font-mono text-sm font-bold text-[#FDB833]">{loc.name}</h4>
                    </div>
                    {loc.mood && <p className="text-[11px] text-[#D4D4D8]">{loc.mood}</p>}
                    {loc.notes && <p className="text-[11px] text-[#8E98A8]">{loc.notes}</p>}
                  </div>
                  <button
                    type="button"
                    aria-label="Delete location"
                    onClick={() => setCustomLocs((prev) => prev.filter((l) => l.id !== loc.id))}
                    className="rounded border border-[#2C2C2E] p-1 text-[#71717A] transition hover:border-[#FF453A] hover:text-[#FF453A]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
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
