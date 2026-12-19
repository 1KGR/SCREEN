import React, { useEffect, useMemo, useState } from "react";
import { Flame, HelpCircle, Redo2, Undo2 } from "lucide-react";
import {
  analyzeStoryStructuresAndCritic,
  createHistory,
  extractAutoCompleteMemory,
  pushHistory,
  redoHistory,
  scanCraftNudges,
  smartParseQuickInput,
  undoHistory,
  type DraftBlock,
  type HistoryStack,
} from "../studio/scriptCraftEngine";

const BASICS_GUIDE = [
  { term: "Story", plain: "What happens overall — who wants what, and what stops them." },
  { term: "Scene", plain: "One moment in one place & time (e.g., EXT. KOVIL - NIGHT)." },
  { term: "Structure", plain: "The order of highs, twists, and the climax so audiences never get bored." },
  { term: "Screenplay", plain: "The blueprint for camera & actors — only what we SEE (Action) and HEAR (Dialogue)." },
];

export const GuidedDraftStudio: React.FC = () => {
  const [title, setTitle] = useState("MANDAPAM");
  const [writer, setWriter] = useState("KGR");
  const [activeTab, setActiveTab] = useState<"write" | "critic">("write");
  const [showBasics, setShowBasics] = useState(false);

  const [history, setHistory] = useState<HistoryStack<DraftBlock[]>>(() =>
    createHistory<DraftBlock[]>([
      { id: "init-1", kind: "slugline", text: "EXT. KOVIL COURTYARD - NIGHT", sceneNumber: "1" },
      {
        id: "init-2",
        kind: "action",
        text: "Rain hits the stone steps. Dharun waits by the brass lamp, gripping an unopened letter.",
        sceneNumber: "1",
      },
    ])
  );

  const blocks = history.present;
  const [quickInput, setQuickInput] = useState("");

  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [streakDays] = useState(5);
  const [previewFireMode, setPreviewFireMode] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setSessionSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        setHistory((h) => undoHistory(h));
      } else if (
        (e.key.toLowerCase() === "z" && e.shiftKey) ||
        e.key.toLowerCase() === "y"
      ) {
        e.preventDefault();
        setHistory((h) => redoHistory(h));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isFireMode = previewFireMode || sessionSeconds >= 1800;
  const mins = String(Math.floor(sessionSeconds / 60)).padStart(2, "0");
  const secs = String(sessionSeconds % 60).padStart(2, "0");

  const commitBlocks = (next: DraftBlock[]) => setHistory((h) => pushHistory(h, next));

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = smartParseQuickInput(quickInput, blocks);
    if (parsed.length === 0) return;
    commitBlocks([...blocks, ...parsed]);
    setQuickInput("");
  };

  const updateBlockText = (id: string, text: string) => {
    commitBlocks(blocks.map((b) => (b.id === id ? { ...b, text } : b)));
  };

  const deleteBlock = (id: string) => {
    commitBlocks(blocks.filter((b) => b.id !== id));
  };

  const memory = useMemo(() => extractAutoCompleteMemory(blocks), [blocks]);
  const nudges = useMemo(() => scanCraftNudges(blocks), [blocks]);
  const criticReport = useMemo(() => analyzeStoryStructuresAndCritic(blocks), [blocks]);

  const liveCoachPrompt = useMemo(() => {
    if (!title.trim()) {
      return "Step 1 (Title Page): Give your film a working title at the top left.";
    }
    if (!blocks.some((b) => b.kind === "slugline")) {
      return 'Step 2 (Start Scene 1): Type where & when the scene happens — e.g. "EXT. KOVIL - NIGHT".';
    }
    if (!blocks.some((b) => b.kind === "action")) {
      return "Step 3 (Action): Describe what the camera SEES first in 1–2 short lines.";
    }
    if (!blocks.some((b) => b.kind === "dialogue")) {
      return 'Step 4 (Dialogue): Type "Dharun: Nee yen vandha?" — we auto-format Character & Dialogue for you.';
    }
    return 'Step 5 (Build Momentum): Add Scene 2 or open "Structure & Critic" to see which film structure fits your story best.';
  }, [title, blocks]);

  return (
    <div className="space-y-4 rounded-2xl border border-[#1E2530] bg-[#06080B] p-5 text-[#F2EFE9]">
      <header
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors ${
          isFireMode ? "border-[#E5A93B] bg-[#141009]" : "border-[#1E2530] bg-[#0C0F14]"
        }`}
      >
        <div className="flex items-center gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="UNTITLED FILM"
            style={{ fontFamily: '"Fraunces", Georgia, serif' }}
            className="w-44 border-b border-transparent bg-transparent text-lg font-medium text-[#E5A93B] outline-none focus:border-[#E5A93B]"
          />
          <span className="text-xs text-[#667085]">by</span>
          <input
            value={writer}
            onChange={(e) => setWriter(e.target.value)}
            className="w-24 bg-transparent text-xs text-[#CBD5E1] outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHistory((h) => undoHistory(h))}
            disabled={history.past.length === 0}
            title="Undo (Ctrl+Z)"
            className="inline-flex items-center gap-1 rounded border border-[#1E2530] bg-[#06080B] px-2.5 py-1.5 text-xs text-[#CBD5E1] hover:border-[#E5A93B] disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            type="button"
            onClick={() => setHistory((h) => redoHistory(h))}
            disabled={history.future.length === 0}
            title="Redo (Ctrl+Y)"
            className="inline-flex items-center gap-1 rounded border border-[#1E2530] bg-[#06080B] px-2.5 py-1.5 text-xs text-[#CBD5E1] hover:border-[#E5A93B] disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" /> Redo
          </button>

          <button
            type="button"
            onClick={() => setPreviewFireMode((v) => !v)}
            title="30+ mins writing unlocks Fire Mode (click to preview)"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs transition ${
              isFireMode
                ? "animate-pulse border-[#E5A93B] bg-[#E5A93B]/20 text-[#E5A93B]"
                : "border-[#1E2530] bg-[#06080B] text-[#8E98A8]"
            }`}
          >
            <Flame className={`h-3.5 w-3.5 ${isFireMode ? "fill-[#E5A93B] text-[#E05A4F]" : ""}`} />
            <span>
              {mins}:{secs}
            </span>
            <span className="text-[10px] opacity-80">· {streakDays}d</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBasics((v) => !v)}
            className="inline-flex items-center gap-1 rounded border border-[#1E2530] px-2.5 py-1.5 text-xs text-[#38B2AC]"
          >
            <HelpCircle className="h-3.5 w-3.5" /> Basics
          </button>

          <div className="flex rounded-md border border-[#1E2530] bg-[#06080B] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("write")}
              className={`rounded px-3 py-1 ${
                activeTab === "write" ? "bg-[#E5A93B] font-semibold text-[#06080B]" : "text-[#8E98A8]"
              }`}
            >
              DraftRoom
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("critic")}
              className={`rounded px-3 py-1 ${
                activeTab === "critic" ? "bg-[#E5A93B] font-semibold text-[#06080B]" : "text-[#8E98A8]"
              }`}
            >
              Structure &amp; Critic
            </button>
          </div>
        </div>
      </header>

      {showBasics && (
        <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-4 sm:grid-cols-4">
          {BASICS_GUIDE.map((g) => (
            <div key={g.term} className="rounded-lg border border-[#1E2530]/70 bg-[#06080B] p-3">
              <div className="text-xs font-semibold text-[#E5A93B]">{g.term}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">{g.plain}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between rounded-lg border border-[#38B2AC]/35 bg-[#38B2AC]/10 px-4 py-2 text-xs text-[#E2E8F0]">
        <span>{liveCoachPrompt}</span>
        <span className="hidden font-mono text-[10px] text-[#38B2AC] sm:inline">
          {blocks.length} blocks · Ctrl+Z Undo Ready
        </span>
      </div>

      {activeTab === "write" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <div className="min-h-[420px] space-y-2.5 rounded-xl border border-[#1E2530] bg-[#0B0E13] p-6 font-mono text-sm">
              {blocks.map((b) => (
                <div key={b.id} className="group flex items-start gap-2">
                  <input
                    value={b.text}
                    onChange={(e) => updateBlockText(b.id, e.target.value)}
                    className={`flex-1 border-b border-transparent bg-transparent outline-none focus:border-[#E5A93B]/40 ${
                      b.kind === "slugline"
                        ? "pt-2 font-bold text-[#E5A93B]"
                        : b.kind === "character"
                        ? "ml-[30%] pt-2 font-bold text-[#F2EFE9]"
                        : b.kind === "dialogue"
                        ? "ml-[18%] mr-[12%] text-[#DCE2EC]"
                        : b.kind === "transition"
                        ? "text-right font-bold text-[#8E98A8]"
                        : "text-[#CBD5E1]"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => deleteBlock(b.id)}
                    className="text-xs text-[#667085] opacity-0 hover:text-[#E05A4F] group-hover:opacity-100"
                    title="Delete line (Undoable with Ctrl+Z)"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleQuickAdd} className="space-y-2">
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {memory.characters.slice(0, 4).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setQuickInput(`${c}: `)}
                    className="rounded border border-[#1E2530] bg-[#0C0F14] px-2 py-0.5 text-[#E5A93B] hover:border-[#E5A93B]"
                  >
                    + {c}:
                  </button>
                ))}
                {memory.locations.slice(0, 2).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setQuickInput(loc)}
                    className="rounded border border-[#1E2530] bg-[#0C0F14] px-2 py-0.5 text-[#38B2AC]"
                  >
                    + {loc}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  placeholder='Type "EXT. STREET - NIGHT", normal Action, or "Dharun: Dialogue"...'
                  className="flex-1 rounded-lg border border-[#1E2530] bg-[#0C0F14] px-4 py-2.5 text-xs outline-none focus:border-[#E5A93B]"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#E5A93B] px-5 py-2.5 text-xs font-semibold text-[#06080B]"
                >
                  Add Line
                </button>
              </div>
            </form>
          </div>

          <aside className="space-y-3 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-4 lg:col-span-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E5A93B]">
              Live Script Doctor ({nudges.length})
            </h3>
            {nudges.length === 0 ? (
              <p className="text-xs text-[#667085]">
                Clean cinematic writing so far — every action line is filmable and crisp.
              </p>
            ) : (
              nudges.map((n, idx) => (
                <div
                  key={`${n.blockId}-${idx}`}
                  className="space-y-1 rounded-lg border border-[#E05A4F]/40 bg-[#E05A4F]/10 p-3 text-xs"
                >
                  <div className="font-semibold text-[#E05A4F]">
                    {n.severity === "warn" ? "Unfilmable Thought" : "Pacing Tip"}
                  </div>
                  <p className="text-[#CBD5E1]">{n.message}</p>
                </div>
              ))
            )}
          </aside>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-[#E5A93B]/40 bg-[#0C0F14] p-4 md:col-span-2">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#E5A93B]">
                Cine Critic Verdict
              </div>
              <p className="mt-2 text-sm text-[#F2EFE9]">{criticReport.overallVerdict}</p>
              <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div>
                  <div className="font-semibold text-[#38B2AC]">Where It&apos;s Strong</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#CBD5E1]">
                    {criticReport.strongSpots.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-[#E05A4F]">Where To Work More</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#CBD5E1]">
                    {criticReport.weakSpots.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-center gap-3 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-4">
              <div>
                <div className="text-[11px] text-[#8E98A8]">Audience Hook</div>
                <div className="font-mono text-2xl font-bold text-[#E5A93B]">
                  {criticReport.audienceHookScore}/100
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8E98A8]">Screenplay Craft</div>
                <div className="font-mono text-2xl font-bold text-[#38B2AC]">
                  {criticReport.craftScore}/100
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {criticReport.structureScores.map((st) => (
              <div
                key={st.id}
                className={`space-y-2 rounded-xl border p-4 ${
                  st.id === criticReport.recommendedStructureId
                    ? "border-[#E5A93B] bg-[#E5A93B]/5"
                    : "border-[#1E2530] bg-[#0C0F14]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-[#F2EFE9]">{st.name}</h4>
                  <span className="font-mono text-sm font-bold text-[#E5A93B]">{st.score}/100</span>
                </div>
                <p className="text-[11px] text-[#8E98A8]">{st.bestFor}</p>
                <div className="text-xs text-[#38B2AC]">Matched: {st.matchedBeats.join(" · ")}</div>
                {st.missingBeats.length > 0 && (
                  <div className="text-xs text-[#E05A4F]">
                    Missing: {st.missingBeats.join(" · ")}
                  </div>
                )}
                <p className="border-t border-[#1E2530] pt-2 text-xs text-[#CBD5E1]">
                  <strong>How to fit this structure:</strong> {st.howToUpgrade}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default GuidedDraftStudio;
