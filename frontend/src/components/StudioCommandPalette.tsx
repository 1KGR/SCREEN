import React, { useEffect, useMemo, useState } from "react";
import { Command, Search } from "lucide-react";

export interface StudioActionItem {
  id: string;
  label: string;
  group: "Navigate" | "Write & Markup" | "Production" | "Export";
  shortcut?: string;
  run: () => void;
}

interface StudioCommandPaletteProps {
  actions: StudioActionItem[];
}

export const StudioCommandPalette: React.FC<StudioCommandPaletteProps> = ({ actions }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
        setQuery("");
        setSelectedIdx(0);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
    );
  }, [actions, query]);

  const execute = (item?: StudioActionItem) => {
    if (!item) return;
    setOpen(false);
    item.run();
  };

  if (!open) return null;

  return (
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-[14vh]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[#262F3D] bg-[#0C0F14]"
      >
        {/* Search Input */}
        <div className="flex items-center gap-2.5 border-b border-[#1C222B] px-4 py-3">
          <Search className="h-4 w-4 text-[#8E98A8]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                execute(filtered[selectedIdx]);
              }
            }}
            placeholder="Jump to tab, export script, run crew scan..."
            className="flex-1 bg-transparent text-sm text-[#F2EFE9] placeholder:text-[#525D6E] outline-none"
          />
          <span className="rounded border border-[#1C222B] px-1.5 py-0.5 font-mono text-[10px] text-[#8E98A8]">
            ESC
          </span>
        </div>

        {/* Results */}
        <div className="max-h-[320px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#525D6E]">No matching studio command.</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => execute(item)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                  idx === selectedIdx
                    ? "bg-[#E5A93B]/15 text-[#F2EFE9]"
                    : "text-[#CBD5E1] hover:bg-[#11161E]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#38B2AC]">
                    {item.group}
                  </span>
                  <span>{item.label}</span>
                </div>
                {item.shortcut && (
                  <span className="font-mono text-[10px] text-[#8E98A8]">{item.shortcut}</span>
                )}
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#1C222B] px-4 py-2 font-mono text-[10px] text-[#525D6E]">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3 w-3" /> Dr.Screenplay Quick Palette
          </span>
          <span>↑↓ Navigate · ↵ Run</span>
        </div>
      </div>
    </div>
  );
};

export default StudioCommandPalette;
