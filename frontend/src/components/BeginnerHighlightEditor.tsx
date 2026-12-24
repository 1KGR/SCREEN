import React, { useMemo, useState } from "react";
import { blocksToFountain, parseFountainToBlocks, type ScreenplayBlock } from "../cinema/cinemaStudioEngine";
import { scanCrewElements, type CrewCategory, type ScriptBlockItem } from "../studio/slateMarksEngine";
import type { BreakdownElement } from "../lib/types";

export type TagCategory = "Props" | "Wardrobe" | "Sound / Music" | "Vehicles" | "Stunts / Action";

interface Props {
  value: string;
  onChange: (nextFountain: string) => void;
  breakdownTags: BreakdownElement[];
  onTagWord: (word: string, category: string, colorHex: string, sceneIndex: number) => Promise<void>;
  onRemoveTag?: (tagId: number) => Promise<void>;
  disabled?: boolean;
}

const CATEGORY_META: Record<TagCategory, { label: string; color: string; bg: string }> = {
  Props: { label: "Prop", color: "#E5A93B", bg: "rgba(229,169,59,0.22)" },
  Wardrobe: { label: "Wardrobe", color: "#A78BFA", bg: "rgba(167,139,250,0.22)" },
  "Sound / Music": { label: "Sound / SFX", color: "#38B2AC", bg: "rgba(56,178,172,0.22)" },
  Vehicles: { label: "Vehicles / Loc", color: "#60A5FA", bg: "rgba(96,165,250,0.22)" },
  "Stunts / Action": { label: "Stunt / Action", color: "#E05A4F", bg: "rgba(224,90,79,0.22)" },
};

export const BeginnerHighlightEditor: React.FC<Props> = ({
  value,
  onChange,
  breakdownTags,
  onTagWord,
  onRemoveTag,
  disabled = false,
}) => {
  const [draftInput, setDraftInput] = useState("");
  const [selectedWord, setSelectedWord] = useState<{ text: string; sceneIndex: number } | null>(null);
  const [busyTag, setBusyTag] = useState(false);

  const blocks = useMemo(() => {
    const parsed = parseFountainToBlocks(value);
    return parsed.length > 0
      ? parsed
      : ([
          { type: "slugline", text: "INT. OPENING LOCATION - DAY" },
          { type: "action", text: "Describe what the camera sees, or type Name: Dialogue below." },
        ] as ScreenplayBlock[]);
  }, [value]);

  // Auto-separates "Name: dialogue" for beginners without needing Tab shortcuts
  const handleAddLine = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    const raw = draftInput.trim();
    if (!raw) return;

    const nextBlocks = [...blocks];
    const dialogueMatch = raw.match(/^([A-Za-z\u0B80-\u0BFF\s]{2,24}):\s*(.+)$/);
    if (dialogueMatch) {
      const charName = dialogueMatch[1].trim().toUpperCase();
      const speech = dialogueMatch[2].trim();
      nextBlocks.push(
        { type: "character", text: charName },
        { type: "dialogue", text: speech },
      );
    } else if (/^(INT\.|EXT\.|I\/E\.)/i.test(raw)) {
      nextBlocks.push({ type: "slugline", text: raw.toUpperCase() });
    } else {
      nextBlocks.push({ type: "action", text: raw });
    }
    onChange(blocksToFountain(nextBlocks));
    setDraftInput("");
  };

  const captureSelection = (sceneIndex: number) => {
    const sel = window.getSelection()?.toString().trim();
    if (sel && sel.length >= 2 && sel.length <= 60) {
      setSelectedWord({ text: sel, sceneIndex });
    }
  };

  const handleAutoScanCrew = async () => {
    if (busyTag) return;
    setBusyTag(true);
    try {
      const mapped: ScriptBlockItem[] = blocks.map((b, i) => ({
        id: `blk-${i}`,
        kind: b.type,
        text: b.text,
      }));
      const scanned = scanCrewElements(mapped);
      const catMap: Record<CrewCategory, TagCategory> = {
        PROP: "Props",
        WARDROBE: "Wardrobe",
        SFX: "Sound / Music",
        VEHICLE: "Vehicles",
        STUNT: "Stunts / Action",
      };
      let sceneIdx = 0;
      const blockToScene = new Map<string, number>();
      blocks.forEach((b, i) => {
        if (b.type === "slugline" && i > 0) sceneIdx += 1;
        blockToScene.set(`blk-${i}`, sceneIdx);
      });
      for (const item of scanned) {
        const mappedCat = catMap[item.category];
        const exists = breakdownTags.some(
          (t) => t.name.toLowerCase() === item.word.toLowerCase() && t.category === mappedCat,
        );
        if (!exists) {
          await onTagWord(
            item.word,
            mappedCat,
            CATEGORY_META[mappedCat].color,
            blockToScene.get(item.blockId) ?? 0,
          );
        }
      }
    } finally {
      setBusyTag(false);
    }
  };

  const assignTag = async (category: TagCategory) => {
    if (!selectedWord || busyTag) return;
    const meta = CATEGORY_META[category];
    setBusyTag(true);
    try {
      await onTagWord(selectedWord.text, category, meta.color, selectedWord.sceneIndex);
      setSelectedWord(null);
      window.getSelection()?.removeAllRanges();
    } finally {
      setBusyTag(false);
    }
  };

  const renderHighlightedText = (text: string) => {
    if (breakdownTags.length === 0) return text;
    let parts: Array<string | React.ReactElement> = [text];
    breakdownTags.forEach((tag) => {
      if (!tag.name || tag.name.length < 2) return;
      const escaped = tag.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rx = new RegExp(`(${escaped})`, "gi");
      parts = parts.flatMap((part, idx) => {
        if (typeof part !== "string") return [part];
        const split = part.split(rx);
        return split.map((chunk, cIdx) =>
          chunk.toLowerCase() === tag.name.toLowerCase() ? (
            <mark
              key={`${tag.id}-${idx}-${cIdx}`}
              style={{
                backgroundColor: `${tag.color_hex}33`,
                color: tag.color_hex,
                borderBottom: `1px solid ${tag.color_hex}`,
              }}
              className="rounded px-1 py-0.5"
            >
              {chunk}
            </mark>
          ) : (
            chunk
          )
        );
      });
    });
    return parts;
  };

  let sceneCounter = 0;

  return (
    <div className="grid grid-cols-1 gap-5 p-6 pt-12 text-[#F2EFE9] lg:grid-cols-12">
      {/* Left: Beginner-Friendly Script Sheet */}
      <div className="space-y-4 lg:col-span-8">
        {/* Highlight Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E2530] bg-[#0C0F14] px-4 py-2.5">
          <span className="text-xs text-[#8E98A8]">
            {selectedWord
              ? `Tag "${selectedWord.text}" as:`
              : "Select any word in your script to highlight & auto-add to Crew List"}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(CATEGORY_META) as TagCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                disabled={!selectedWord || busyTag}
                onClick={() => void assignTag(cat)}
                style={{
                  borderColor: selectedWord ? CATEGORY_META[cat].color : "#1E2530",
                  color: selectedWord ? CATEGORY_META[cat].color : "#5A6372",
                }}
                className="rounded border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-40"
              >
                {CATEGORY_META[cat].label}
              </button>
            ))}
          </div>
        </div>

        {/* Script Page */}
        <div className="space-y-2.5 rounded-xl border border-[#1E2530] bg-[#0D1016] p-6 font-mono text-sm leading-relaxed">
          {blocks.map((line, idx) => {
            if (line.type === "slugline") sceneCounter += 1;
            const curSceneIdx = Math.max(0, sceneCounter - 1);
            return (
              <div
                key={idx}
                onMouseUp={() => captureSelection(curSceneIdx)}
                className={
                  line.type === "slugline"
                    ? "pt-2 font-bold tracking-wide text-[#E5A93B]"
                    : line.type === "character"
                    ? "ml-[32%] pt-2 font-bold text-[#F2EFE9]"
                    : line.type === "parenthetical"
                    ? "ml-[24%] italic text-[#8E98A8]"
                    : line.type === "dialogue"
                    ? "ml-[18%] mr-[14%] border-l-2 border-[#FDB833]/40 pl-3 text-[#F5F5F7]"
                    : line.type === "transition"
                    ? "text-right font-bold text-[#FDB833]"
                    : "text-[#C6CEDB]"
                }
              >
                {renderHighlightedText(line.text)}
              </div>
            );
          })}
        </div>

        {/* Zero-Friction Input Bar */}
        <form onSubmit={handleAddLine} className="flex gap-2">
          <input
            disabled={disabled}
            value={draftInput}
            onChange={(e) => setDraftInput(e.target.value)}
            placeholder='Type action normally, or "Dharun: Nee yen vandha?" for dialogue...'
            className="flex-1 rounded-lg border border-[#1E2530] bg-[#0C0F14] px-4 py-2.5 text-xs text-[#F2EFE9] placeholder:text-[#667085] outline-none focus:border-[#E5A93B]"
          />
          <button
            type="submit"
            disabled={disabled}
            className="rounded-lg bg-[#E5A93B] px-4 py-2.5 text-xs font-semibold text-[#06080B] disabled:opacity-50"
          >
            Add Beat
          </button>
        </form>
      </div>

      {/* Right: Live Auto-Populated Crew Breakdown List */}
      <aside className="space-y-4 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-4 lg:col-span-4">
        <div className="flex items-start justify-between gap-2 border-b border-[#1E2530] pb-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-[#F2EFE9]">
              Live Crew Breakdown
            </h3>
            <p className="text-[11px] text-[#8E98A8]">Auto-filled from your script highlights</p>
          </div>
          <button
            type="button"
            disabled={busyTag}
            onClick={() => void handleAutoScanCrew()}
            className="shrink-0 rounded border border-[#FDB833]/55 bg-[#FDB833]/12 px-2 py-1 text-[10px] font-semibold text-[#FDB833] hover:brightness-110 disabled:opacity-50"
          >
            ⚡ Auto-Scan
          </button>
        </div>

        {(Object.keys(CATEGORY_META) as TagCategory[]).map((cat) => {
          const items = breakdownTags.filter((t) => t.category === cat);
          return (
            <div key={cat} className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span style={{ color: CATEGORY_META[cat].color }}>{CATEGORY_META[cat].label}</span>
                <span className="text-[#667085]">{items.length}</span>
              </div>
              {items.length === 0 ? (
                <p className="text-[11px] text-[#4B5563]">None highlighted yet</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {items.map((item) => (
                    <span
                      key={item.id}
                      style={{
                        backgroundColor: CATEGORY_META[cat].bg,
                        color: CATEGORY_META[cat].color,
                      }}
                      className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px]"
                    >
                      {item.name}
                      {onRemoveTag && (
                        <button
                          type="button"
                          onClick={() => void onRemoveTag(item.id)}
                          className="opacity-70 hover:opacity-100"
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </aside>
    </div>
  );
};

export default BeginnerHighlightEditor;
