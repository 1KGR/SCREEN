import { useState } from "react";
import { ChevronLeft, ChevronRight, Disc, Highlighter, MousePointer, PenTool, Stamp, StickyNote } from "lucide-react";
import type { ScriptationTool } from "./types";

interface Props {
  activeTool: ScriptationTool;
  activeColor: string;
  canPrev: boolean;
  canNext: boolean;
  onSelectTool: (t: ScriptationTool) => void;
  onSelectColor: (c: string) => void;
  onPrevPage: () => void;
  onNextPage: () => void;
}

const DIAL_TOOLS: Array<{ id: ScriptationTool; label: string; Icon: typeof PenTool }> = [
  { id: "select", label: "Select", Icon: MousePointer },
  { id: "pen", label: "Pen", Icon: PenTool },
  { id: "marker", label: "Marker", Icon: Highlighter },
  { id: "sticky", label: "Sticky", Icon: StickyNote },
  { id: "stamp", label: "Stamp", Icon: Stamp },
];

const DIAL_COLORS = ["#fbbf24", "#38bdf8", "#f472b6", "#34d399", "#ef4444"];

export function RadialDial({
  activeTool,
  activeColor,
  canPrev,
  canNext,
  onSelectTool,
  onSelectColor,
  onPrevPage,
  onNextPage,
}: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed right-5 bottom-20 z-30 flex flex-col items-end gap-2">
      {open && (
        <div className="w-56 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-3 shadow-2xl backdrop-blur">
          <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <span>CraftWheel</span>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={!canPrev}
                onClick={onPrevPage}
                aria-label="Previous page"
                className="rounded border border-[var(--border-strong)] p-1 disabled:opacity-30"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={!canNext}
                onClick={onNextPage}
                aria-label="Next page"
                className="rounded border border-[var(--border-strong)] p-1 disabled:opacity-30"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1">
            {DIAL_TOOLS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                title={label}
                onClick={() => onSelectTool(id)}
                className={`flex flex-col items-center gap-0.5 rounded-lg p-1.5 text-[10px] ${
                  activeTool === id ? "pc-btn-primary" : "bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
            {DIAL_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Dial color ${c}`}
                onClick={() => onSelectColor(c)}
                className={`h-5 w-5 rounded-full border ${activeColor === c ? "scale-125 border-white" : "border-black/40"}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        title="CraftWheel"
        aria-label="CraftWheel"
        onClick={() => setOpen((v) => !v)}
        className={`flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-strong)] shadow-xl transition ${
          open ? "pc-btn-primary" : "bg-[var(--bg-surface)] text-[var(--accent-amber)] hover:bg-[var(--bg-elevated)]"
        }`}
      >
        <Disc className="h-5 w-5" />
      </button>
    </div>
  );
}
