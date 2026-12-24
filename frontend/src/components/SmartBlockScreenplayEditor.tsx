import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Sparkles, SplitSquareVertical, Wand2 } from "lucide-react";
import {
  blocksToFountain,
  parseFountainToBlocks,
  type ScreenplayBlock,
  type ScreenplayBlockType,
} from "../cinema/cinemaStudioEngine";
import { playTypewriterTick } from "../lib/cinemaSfx";

interface BreakdownTagPill {
  id?: number;
  name: string;
  category: string;
  color_hex: string;
}

const HIGHLIGHT_TAG_PALETTE: Array<{ category: string; color: string }> = [
  { category: "Props", color: "#eab308" },
  { category: "Wardrobe", color: "#f472b6" },
  { category: "VFX / Rain / Weather", color: "#38bdf8" },
  { category: "Vehicles", color: "#f59e0b" },
  { category: "Sound / Music", color: "#34d399" },
  { category: "Stunts / Action", color: "#ef4444" },
  { category: "Cast", color: "#a855f7" },
];

interface Props {
  value: string;
  onChange: (nextFountain: string) => void;
  characters: string[];
  locations: string[];
  zoomPct?: number;
  disabled?: boolean;
  breakdownTags?: BreakdownTagPill[];
  onTagSelection?: (text: string, category: string, colorHex: string, sceneIndex: number) => void;
  onSlashAiCommand?: (command: string, contextText: string, blockIndex: number) => Promise<string | null>;
}

const BLOCK_HELP: Record<string, string> = {
  slugline: "Starts a new scene heading: INT./EXT. LOCATION - DAY/NIGHT.",
  action: "Visual action — only what the camera sees & mic hears now.",
  character: "ALL-CAPS speaker cue placed right above dialogue.",
  parenthetical: "Short delivery tone inside brackets, e.g. (quietly).",
  dialogue: "Spoken line delivered by the character above.",
  transition: "Optional cut cue at scene end, e.g. CUT TO: or SMASH CUT TO:.",
};

const BLOCK_ORDER: ScreenplayBlockType[] = [
  "slugline",
  "action",
  "character",
  "parenthetical",
  "dialogue",
  "transition",
];

const NEXT_ON_ENTER: Record<ScreenplayBlockType, ScreenplayBlockType> = {
  slugline: "action",
  action: "action",
  character: "dialogue",
  parenthetical: "dialogue",
  dialogue: "action",
  transition: "slugline",
};

const BLOCK_LABELS: Record<ScreenplayBlockType, string> = {
  slugline: "SCENE",
  action: "ACTION",
  character: "CHAR",
  parenthetical: "PAREN",
  dialogue: "DIALOGUE",
  transition: "TRANS",
};

const BLOCK_PLACEHOLDERS: Record<ScreenplayBlockType, string> = {
  slugline: "INT. LOCATION - DAY",
  action: "Describe what the camera sees & mic hears in present tense...",
  character: "CHARACTER NAME",
  parenthetical: "(whispering)",
  dialogue: "Spoken dialogue...",
  transition: "CUT TO:",
};

const SLASH_COMMANDS = [
  { cmd: "/action", label: "Visual Action Beat", desc: "Write punchy camera-ready action here", prompt: "Write 2-3 lines of vivid present-tense visual action continuing this moment." },
  { cmd: "/dialogue", label: "Subtext Dialogue", desc: "Generate tense character exchange", prompt: "Write a sharp 4-line dialogue exchange with subtext for the characters here." },
  { cmd: "/subtext", label: "Tighten Subtext", desc: "Convert on-the-nose text into subtext", prompt: "Rewrite this line with subtext and physical action instead of explaining emotion." },
  { cmd: "/twist", label: "Add Scene Turn", desc: "Insert a dramatic reversal or hook", prompt: "Add a surprising dramatic turn or cliffhanger beat right after this moment." },
  { cmd: "/tanglish", label: "Native Tanglish Line", desc: "Natural spoken Tamil/Tanglish rhythm", prompt: "Rewrite or continue this moment in natural spoken Tanglish (no bookish Tamil)." },
];

const UNFILMABLE_RE = /\b(feels?|thinks?|knows?|realizes?|remembers?|wonders?|believes?|hopes?|decides?|suddenly)\b/i;

function lintBlock(block: ScreenplayBlock): { kind: "wall" | "unfilmable"; message: string } | null {
  if (block.type !== "action") return null;
  if (block.text.length > 260) {
    return { kind: "wall", message: "Action > 4 lines — split for 1pg/min pace" };
  }
  const m = block.text.match(UNFILMABLE_RE);
  if (m) {
    return { kind: "unfilmable", message: `Unfilmable/weak cue "${m[0]}" — show it visually` };
  }
  return null;
}

function autoSplitWallOfText(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [text];
  const chunks: string[] = [];
  let buf = "";
  for (const s of sentences) {
    if ((buf + " " + s).trim().length > 165 && buf.trim()) {
      chunks.push(buf.trim());
      buf = s.trim();
    } else {
      buf = (buf + " " + s).trim();
    }
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks.length > 0 ? chunks : [text];
}

export function SmartBlockScreenplayEditor({
  value,
  onChange,
  characters,
  locations,
  zoomPct = 100,
  disabled = false,
  breakdownTags = [],
  onTagSelection,
  onSlashAiCommand,
}: Props) {
  const [blocks, setBlocks] = useState<ScreenplayBlock[]>(() => {
    const parsed = parseFountainToBlocks(value);
    return parsed.length > 0 ? parsed : [{ type: "slugline", text: "INT. NEW SCENE - NIGHT" }, { type: "action", text: "" }];
  });
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [visibleCount, setVisibleCount] = useState<number>(180);
  const [slashBusy, setSlashBusy] = useState(false);

  // Deduplicate breakdown tags so repeated words across 50 scenes don't render 22x badges per block
  const uniqueBreakdownTags = useMemo(() => {
    const seen = new Set<string>();
    const result: BreakdownTagPill[] = [];
    for (const tag of breakdownTags) {
      if (!tag.name) continue;
      const key = `${(tag.category || "").toLowerCase()}::${tag.name.trim().toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(tag);
    }
    return result;
  }, [breakdownTags]);
  const [selectedHighlight, setSelectedHighlight] = useState<{
    text: string;
    blockIdx: number;
    sceneIndex: number;
  } | null>(null);
  const [tipDismissed, setTipDismissed] = useState(() => {
    try {
      return window.localStorage.getItem("dr_screenplay_crew_tip_dismissed_v1") === "1";
    } catch {
      return false;
    }
  });
  const lastEmittedRef = useRef<string>(value);
  const inputRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});

  // Sync from external changes (AI Director, Guided Coach, Reset, Load)
  useEffect(() => {
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    const parsed = parseFountainToBlocks(value);
    setBlocks(parsed.length > 0 ? parsed : [{ type: "slugline", text: "" }]);
  }, [value]);

  // Auto-size textareas: resize all on zoom/external load, or just active block on typing
  useEffect(() => {
    Object.values(inputRefs.current).forEach((el) => {
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    });
  }, [zoomPct, blocks.length, visibleCount]);

  useEffect(() => {
    const el = inputRefs.current[activeIdx];
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [blocks, activeIdx]);

  function commit(nextBlocks: ScreenplayBlock[], focusIndex?: number) {
    setBlocks(nextBlocks);
    const fountain = blocksToFountain(nextBlocks);
    lastEmittedRef.current = fountain;
    onChange(fountain);
    if (focusIndex !== undefined) {
      setActiveIdx(focusIndex);
      setTimeout(() => {
        const el = inputRefs.current[focusIndex];
        if (el) {
          el.focus();
          const len = el.value.length;
          el.setSelectionRange(len, len);
        }
      }, 0);
    }
  }

  function updateBlock(idx: number, patch: Partial<ScreenplayBlock>) {
    playTypewriterTick();
    const next = blocks.map((b, i) => (i === idx ? { ...b, ...patch } : b));
    commit(next);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>, idx: number) {
    const cur = blocks[idx];
    if (!cur) return;

    if (e.key === "Tab") {
      e.preventDefault();
      const nextType = BLOCK_ORDER[(BLOCK_ORDER.indexOf(cur.type) + 1) % BLOCK_ORDER.length];
      let nextText = cur.text;
      if (nextType === "character" || nextType === "slugline" || nextType === "transition") {
        nextText = nextText.toUpperCase();
      } else if (nextType === "parenthetical" && nextText && !nextText.startsWith("(")) {
        nextText = `(${nextText})`;
      }
      commit(
        blocks.map((b, i) => (i === idx ? { ...b, type: nextType, text: nextText } : b)),
        idx,
      );
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const nextType = NEXT_ON_ENTER[cur.type];
      const nextBlocks = [...blocks];
      // Ensure uppercase formatting on slugline/character when leaving them
      if (cur.type === "slugline" || cur.type === "character" || cur.type === "transition") {
        nextBlocks[idx] = { ...cur, text: cur.text.toUpperCase() };
      } else if (cur.type === "parenthetical" && cur.text.trim() && !cur.text.trim().startsWith("(")) {
        nextBlocks[idx] = { ...cur, text: `(${cur.text.trim()})` };
      }
      nextBlocks.splice(idx + 1, 0, { type: nextType, text: "" });
      commit(nextBlocks, idx + 1);
      return;
    }

    if (e.key === "Backspace" && cur.text === "" && blocks.length > 1) {
      e.preventDefault();
      const nextBlocks = blocks.filter((_, i) => i !== idx);
      commit(nextBlocks, Math.max(0, idx - 1));
    }
  }

  async function runSlashCommand(idx: number, prompt: string) {
    if (!onSlashAiCommand || slashBusy) return;
    setSlashBusy(true);
    try {
      const ctx = blocks
        .slice(Math.max(0, idx - 4), idx + 1)
        .map((b) => b.text)
        .join("\n");
      const generated = await onSlashAiCommand(prompt, ctx, idx);
      if (generated) {
        const inserted = parseFountainToBlocks(generated);
        const nextBlocks = [...blocks];
        nextBlocks.splice(idx, 1, ...inserted);
        commit(nextBlocks, Math.min(nextBlocks.length - 1, idx + inserted.length - 1));
      }
    } finally {
      setSlashBusy(false);
    }
  }

  // Unique clean character & location lists for 0ms autocomplete
  const cleanChars = useMemo(() => {
    const set = new Set<string>();
    for (const c of characters) {
      const up = c.trim().toUpperCase();
      if (up && !/\b(INT|EXT|SC|SCENE|DAY|NIGHT|MONTAGE|TREATMENT)\b/i.test(up)) set.add(up);
    }
    for (const b of blocks) {
      if (b.type === "character") {
        const cleaned = b.text.replace(/\s*\(.*?\)\s*/g, "").trim().toUpperCase();
        if (cleaned) set.add(cleaned);
      }
    }
    return Array.from(set).slice(0, 12);
  }, [characters, blocks]);

  const cleanLocs = useMemo(() => {
    const set = new Set<string>(locations.map((l) => l.toUpperCase()));
    for (const b of blocks) {
      if (b.type === "slugline") {
        const stripped = b.text.replace(/^(?:INT\.?\/EXT\.?|I\/E\.?|INT\.?|EXT\.?)\s*/i, "").replace(/\s*-\s*(DAY|NIGHT|DAWN|DUSK|EVENING|MORNING|CONTINUOUS).*$/i, "").trim();
        if (stripped) set.add(stripped);
      }
    }
    return Array.from(set).slice(0, 8);
  }, [locations, blocks]);

  let sceneCounter = 0;
  let lastSpeaker = "";

  return (
    <div
      className="font-screenplay relative space-y-1.5 px-8 py-8 sm:px-12"
      style={{ fontSize: `${Math.round(13.5 * (zoomPct / 100))}px` }}
    >
      {/* Active Element Indicator Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2 font-sans text-[11px] text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-1">
          {BLOCK_ORDER.map((bt) => {
            const isActive = blocks[activeIdx]?.type === bt;
            return (
              <div key={bt} className="group/tip relative">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    const cur = blocks[activeIdx];
                    if (!cur) return;
                    commit(
                      blocks.map((b, i) => (i === activeIdx ? { ...b, type: bt } : b)),
                      activeIdx,
                    );
                  }}
                  className={`rounded-lg px-2 py-0.5 text-[10px] font-bold tracking-wider transition-all duration-150 ${
                    isActive
                      ? "bg-[#FDB833] text-[#0A0A0A]"
                      : "bg-[var(--bg-pill)] text-[var(--text-secondary)] hover:text-[#F5F5F7]"
                  }`}
                >
                  {BLOCK_LABELS[bt]}
                </button>
                <div className="pointer-events-none absolute left-0 top-full z-40 mt-1.5 w-52 translate-y-1 rounded-xl border border-[#2C2C2E] bg-[#161618]/96 px-2.5 py-1.5 text-[10px] leading-snug text-[#D4D4D8] opacity-0 shadow-2xl backdrop-blur transition-all duration-150 group-hover/tip:translate-y-0 group-hover/tip:opacity-100">
                  <span className="block font-mono text-[9.5px] font-bold text-[#FDB833]">
                    {BLOCK_LABELS[bt]}
                  </span>
                  {BLOCK_HELP[bt] || "Screenplay block element."}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const next = [...blocks];
              next.splice(activeIdx + 1, 0, { type: "action", text: "" });
              commit(next, activeIdx + 1);
            }}
            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-gold)]"
          >
            + Action
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const next = [...blocks];
              next.splice(
                activeIdx + 1,
                0,
                { type: "character", text: "" },
                { type: "dialogue", text: "" },
              );
              commit(next, activeIdx + 1);
            }}
            className="rounded border border-[var(--accent-teal)]/50 bg-[var(--accent-teal)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-teal)] hover:brightness-110"
          >
            + Char &amp; Dialogue
          </button>
          <span className="hidden text-[10px] opacity-80 sm:inline">
            <kbd className="rounded bg-[var(--bg-pill)] px-1">Tab</kbd> cycle ·{" "}
            <kbd className="rounded bg-[var(--bg-pill)] px-1">/</kbd> AI
          </span>
        </div>
      </div>

      {/* Scriptation-Style Selection -> Color Highlight -> Auto Breakdown Bar */}
      {onTagSelection && (selectedHighlight || !tipDismissed) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2C2C2E] bg-[#0A0A0A]/80 px-2.5 py-1.5 font-sans text-[11px]">
          {selectedHighlight ? (
            <>
              <span className="text-[var(--text-primary)]">
                Highlight <strong className="text-[var(--accent-gold)]">&ldquo;{selectedHighlight.text}&rdquo;</strong> → Tag to Breakdown:
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {HIGHLIGHT_TAG_PALETTE.map((item) => (
                  <button
                    key={item.category}
                    type="button"
                    onClick={() => {
                      onTagSelection(
                        selectedHighlight.text,
                        item.category,
                        item.color,
                        selectedHighlight.sceneIndex,
                      );
                      setSelectedHighlight(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition hover:brightness-110"
                    style={{
                      borderColor: `${item.color}66`,
                      backgroundColor: `${item.color}1f`,
                      color: item.color,
                    }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.category.split(" / ")[0]}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedHighlight(null)}
                  className="ml-1 rounded px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Clear
                </button>
              </div>
            </>
          ) : (
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-[10px] text-[#A1A1AA]">
                <strong className="text-[#FDB833]">Crew Tag Tip:</strong> Highlight any word (e.g. a prop, vehicle, or costume) to color-tag it straight into your <strong>SceneBreakdown</strong> list.
              </span>
              <button
                type="button"
                aria-label="Dismiss Crew Tag Tip"
                onClick={() => {
                  setTipDismissed(true);
                  try {
                    window.localStorage.setItem("dr_screenplay_crew_tip_dismissed_v1", "1");
                  } catch {
                    // ignore
                  }
                }}
                className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-[#71717A] transition hover:bg-[#161618] hover:text-[#F5F5F7]"
              >
                ×
              </button>
            </div>
          )}
        </div>
      )}

      {/* True Visual WGA Block Stream (windowed for instant load on 100+ page features) */}
      {blocks.slice(0, visibleCount).map((block, idx) => {
        if (block.type === "slugline") {
          sceneCounter += 1;
          lastSpeaker = "";
        }
        let showContd = false;
        if (block.type === "character") {
          const base = block.text.replace(/\s*\(.*?\)\s*/g, "").trim().toUpperCase();
          if (base && base === lastSpeaker && !/CONT'D/i.test(block.text)) {
            showContd = true;
          }
          if (base) lastSpeaker = base;
        }

        const lint = lintBlock(block);
        const isActive = activeIdx === idx;
        const isSlash = isActive && block.text.trim().startsWith("/");

        const currentSceneIdx = Math.max(0, sceneCounter - 1);
        const matchedTags = uniqueBreakdownTags
          .filter((tag) => {
            const escaped = tag.name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            if (!escaped) return false;
            return new RegExp(`\\b${escaped}\\b`, "i").test(block.text);
          })
          .slice(0, 6);

        const layoutClass =
          block.type === "slugline"
            ? "mt-5 border-l-2 border-[var(--accent-gold)] bg-[var(--bg-pill)]/50 pl-3 pr-2 py-1.5 font-bold uppercase tracking-wide text-[var(--accent-gold)]"
            : block.type === "character"
              ? "mt-3 ml-[30%] mr-[18%] font-bold uppercase tracking-wider text-[var(--text-primary)]"
              : block.type === "parenthetical"
                ? "ml-[24%] mr-[22%] italic text-[var(--text-secondary)]"
                : block.type === "dialogue"
                  ? "ml-[14%] mr-[14%] border-l-2 border-[var(--accent-teal)]/35 pl-3 text-[var(--text-primary)]"
                  : block.type === "transition"
                    ? "mt-3 ml-[50%] text-right font-bold uppercase tracking-wide text-[var(--accent-teal)]"
                    : "text-[var(--text-primary)]";

        function captureSelection(el: HTMLTextAreaElement) {
          const start = el.selectionStart ?? 0;
          const end = el.selectionEnd ?? 0;
          if (end > start) {
            const snippet = el.value.slice(start, end).trim();
            if (snippet.length >= 2 && snippet.length <= 60) {
              setSelectedHighlight({ text: snippet, blockIdx: idx, sceneIndex: currentSceneIdx });
            }
          }
        }

        return (
          <div key={idx} className="group relative">
            {/* Scene Number Badge on Left Margin */}
            {block.type === "slugline" ? (
              <span className="pointer-events-none absolute -left-8 top-1.5 hidden w-6 text-right font-mono text-[10px] font-bold text-[var(--text-secondary)] sm:inline-block">
                {sceneCounter}
              </span>
            ) : (
              <span
                className={`pointer-events-none absolute -left-10 top-1 hidden w-8 text-right font-sans text-[8px] font-bold uppercase tracking-wider transition sm:inline-block ${
                  isActive ? "text-[var(--accent-gold)] opacity-90" : "text-[var(--text-muted)] opacity-0 group-hover:opacity-70"
                }`}
              >
                {BLOCK_LABELS[block.type]}
              </span>
            )}

            <div className="relative flex items-start gap-2">
              <textarea
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                rows={1}
                disabled={disabled}
                value={block.text}
                onFocus={() => setActiveIdx(idx)}
                onMouseUp={(e) => captureSelection(e.currentTarget)}
                onKeyUp={(e) => captureSelection(e.currentTarget)}
                onChange={(e) => updateBlock(idx, { text: e.target.value })}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                placeholder={BLOCK_PLACEHOLDERS[block.type]}
                className={`w-full resize-none overflow-hidden rounded bg-transparent leading-relaxed outline-none transition focus:bg-[var(--bg-pill)]/35 ${layoutClass}`}
              />
              {showContd && (
                <span className="shrink-0 self-center rounded bg-[var(--bg-pill)] px-1.5 py-0.5 font-sans text-[9px] font-bold text-[var(--accent-teal)]">
                  (CONT&apos;D)
                </span>
              )}
            </div>

            {/* Inline Scriptation Color-Tagged Crew Pills */}
            {matchedTags.length > 0 && (
              <div className={`mt-1 flex flex-wrap gap-1 font-sans ${block.type === "dialogue" ? "ml-[14%]" : ""}`}>
                {matchedTags.map((tag, tIdx) => (
                  <span
                    key={`${tag.name}-${tIdx}`}
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold"
                    style={{
                      borderColor: `${tag.color_hex}66`,
                      backgroundColor: `${tag.color_hex}20`,
                      color: tag.color_hex,
                    }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tag.color_hex }} />
                    {tag.name} · {tag.category.split(" / ")[0]}
                  </span>
                ))}
              </div>
            )}

            {/* Live Action/Pacing Lint Pill */}
            {lint && (
              <div className="mt-0.5 flex flex-wrap items-center gap-2 pl-1 font-sans text-[10px]">
                <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-coral)]/15 px-2 py-0.5 text-[var(--accent-coral)]">
                  <AlertTriangle className="h-3 w-3" /> {lint.message}
                </span>
                {lint.kind === "wall" && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts = autoSplitWallOfText(block.text);
                      if (parts.length > 1) {
                        const next = [...blocks];
                        next.splice(idx, 1, ...parts.map((p) => ({ type: "action" as const, text: p })));
                        commit(next, idx);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[var(--accent-gold)]/50 bg-[var(--bg-pill)] px-2 py-0.5 font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold)]/15"
                  >
                    <SplitSquareVertical className="h-3 w-3" /> Auto-Split Beats
                  </button>
                )}
              </div>
            )}

            {/* Inline Autocomplete for Characters */}
            {isActive && block.type === "character" && cleanChars.length > 0 && block.text.length < 18 && !isSlash && (
              <div className="mt-1 ml-[30%] flex flex-wrap gap-1 font-sans text-[10px]">
                {cleanChars
                  .filter((c) => !block.text.trim() || c.startsWith(block.text.trim().toUpperCase()))
                  .slice(0, 6)
                  .map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateBlock(idx, { text: c })}
                      className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-0.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-gold)]"
                    >
                      {c}
                    </button>
                  ))}
              </div>
            )}

            {/* Inline Autocomplete for Slugline Locations & Time */}
            {isActive && block.type === "slugline" && !isSlash && (
              <div className="mt-1 flex flex-wrap gap-1 pl-2 font-sans text-[10px]">
                {["INT.", "EXT.", "INT./EXT."].map((pfx) => (
                  <button
                    key={pfx}
                    type="button"
                    onClick={() => {
                      const rest = block.text.replace(/^(?:INT\.?\/EXT\.?|I\/E\.?|INT\.?|EXT\.?)\s*/i, "");
                      updateBlock(idx, { text: `${pfx} ${rest}`.trim() + " " });
                    }}
                    className="rounded border border-[var(--accent-gold)]/40 bg-[var(--bg-pill)] px-2 py-0.5 font-semibold text-[var(--accent-gold)]"
                  >
                    {pfx}
                  </button>
                ))}
                {cleanLocs.slice(0, 4).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      const pfx = /^(INT\.?\/EXT\.?|I\/E\.?|INT\.?|EXT\.?)/i.exec(block.text)?.[0] ?? "INT.";
                      updateBlock(idx, { text: `${pfx.toUpperCase()} ${loc} - NIGHT` });
                    }}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {loc}
                  </button>
                ))}
                {["- DAY", "- NIGHT", "- DAWN", "- EVENING"].map((tod) => (
                  <button
                    key={tod}
                    type="button"
                    onClick={() => {
                      const base = block.text.replace(/\s*-\s*(DAY|NIGHT|DAWN|DUSK|EVENING|MORNING|CONTINUOUS).*$/i, "").trim();
                      updateBlock(idx, { text: `${base || "INT. LOCATION"} ${tod}` });
                    }}
                    className="rounded border border-[var(--accent-teal)]/40 bg-[var(--bg-pill)] px-2 py-0.5 text-[var(--accent-teal)]"
                  >
                    {tod}
                  </button>
                ))}
              </div>
            )}

            {/* Inline '/' Slash AI Command Palette */}
            {isSlash && (
              <div className="mt-1.5 w-full max-w-md space-y-1 rounded-xl border border-[var(--accent-gold)]/60 bg-[var(--bg-panel)] p-2 font-sans text-xs shadow-2xl">
                <div className="flex items-center gap-1.5 px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-gold)]">
                  <Sparkles className="h-3 w-3" /> {slashBusy ? "Generating..." : "Slash AI Commands"}
                </div>
                {SLASH_COMMANDS.map((sc) => (
                  <button
                    key={sc.cmd}
                    type="button"
                    disabled={slashBusy}
                    onClick={() => runSlashCommand(idx, sc.prompt)}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-pill)]"
                  >
                    <span className="font-semibold text-[var(--accent-teal)]">
                      <Wand2 className="mr-1 inline h-3 w-3" />
                      {sc.cmd} · {sc.label}
                    </span>
                    <span className="text-[10px] text-[var(--text-secondary)]">{sc.desc}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {blocks.length > visibleCount && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-xs">
          <span className="text-[var(--text-secondary)]">
            Showing {visibleCount} of {blocks.length} script blocks for fast editing
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => Math.min(blocks.length, c + 250))}
              className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)]"
            >
              Load +250 Blocks
            </button>
            <button
              type="button"
              onClick={() => setVisibleCount(blocks.length)}
              className="rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Show All ({blocks.length})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
