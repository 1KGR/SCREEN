import { useTranslation } from "react-i18next";
import {
  ArrowUpRight,
  Circle,
  Eraser,
  Highlighter,
  Minus,
  MousePointer,
  PanelLeft,
  PanelRight,
  PanelTop,
  PenTool,
  Redo2,
  Save,
  Square,
  Stamp,
  StickyNote,
  Strikethrough,
  Type,
  Underline,
  Undo2,
  Waves,
} from "lucide-react";
import type { AnnotationLayer } from "../../lib/types";
import type { ScriptationTool, StampKind, ToolbarDock } from "./types";

interface Props {
  activeTool: ScriptationTool;
  activeColor: string;
  strokeWidth: number;
  opacity: number;
  activeStamp: StampKind;
  dock: ToolbarDock;
  activeLayer: AnnotationLayer | null;
  draftCount: number;
  canRedo: boolean;
  disabled: boolean;
  onSelectTool: (tool: ScriptationTool) => void;
  onChangeColor: (color: string) => void;
  onChangeWidth: (w: number) => void;
  onChangeOpacity: (op: number) => void;
  onChangeStamp: (stamp: StampKind) => void;
  onChangeDock: (dock: ToolbarDock) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveMarkup: () => void;
}

const TOOL_BUTTONS: Array<{ id: ScriptationTool; label: string; Icon: typeof PenTool }> = [
  { id: "select", label: "Select", Icon: MousePointer },
  { id: "text_highlight", label: "Highlight", Icon: Highlighter },
  { id: "underline", label: "Underline", Icon: Underline },
  { id: "squiggle", label: "Squiggle", Icon: Waves },
  { id: "strikethrough", label: "Strike", Icon: Strikethrough },
  { id: "sticky", label: "Sticky Note", Icon: StickyNote },
  { id: "textbox", label: "Text Box", Icon: Type },
  { id: "pen", label: "Pen", Icon: PenTool },
  { id: "marker", label: "Marker", Icon: Highlighter },
  { id: "arrow", label: "Arrow", Icon: ArrowUpRight },
  { id: "line", label: "Line", Icon: Minus },
  { id: "rect", label: "Box", Icon: Square },
  { id: "ellipse", label: "Circle", Icon: Circle },
  { id: "stamp", label: "Stamp", Icon: Stamp },
  { id: "eraser", label: "Eraser", Icon: Eraser },
];

const COLORS = ["#fbbf24", "#38bdf8", "#f472b6", "#34d399", "#ef4444", "#a78bfa", "#111827"];
const STAMPS: StampKind[] = ["CIRCLED", "VFX", "MOS", "RESHOOT", "OMITTED"];

export function AnnotationDock({
  activeTool,
  activeColor,
  strokeWidth,
  opacity,
  activeStamp,
  dock,
  activeLayer,
  draftCount,
  canRedo,
  disabled,
  onSelectTool,
  onChangeColor,
  onChangeWidth,
  onChangeOpacity,
  onChangeStamp,
  onChangeDock,
  onUndo,
  onRedo,
  onSaveMarkup,
}: Props) {
  const { t } = useTranslation();
  const isVertical = dock === "left" || dock === "right";

  return (
    <div
      className={`z-30 flex flex-col gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-2 shadow-2xl backdrop-blur ${
        isVertical
          ? `fixed top-24 ${dock === "left" ? "left-3" : "right-3"} max-h-[75vh] overflow-y-auto`
          : "mx-auto w-fit max-w-full"
      }`}
    >
      {/* Main Scriptation Annotation Tools Row / Column */}
      <div className={`flex flex-wrap items-center gap-1 ${isVertical ? "flex-col" : "justify-center"}`}>
        {TOOL_BUTTONS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            disabled={disabled && id !== "select"}
            title={label}
            aria-label={label}
            onClick={() => onSelectTool(id)}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40 ${
              activeTool === id
                ? "pc-btn-primary shadow"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            }`}
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}

        <div className={isVertical ? "my-1 h-px w-6 bg-[var(--border-subtle)]" : "mx-1 h-5 w-px bg-[var(--border-subtle)]"} />

        <button
          type="button"
          disabled={draftCount === 0}
          title="Undo"
          aria-label="Undo"
          onClick={onUndo}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] disabled:opacity-30"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          title="Redo"
          aria-label="Redo"
          onClick={onRedo}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] disabled:opacity-30"
        >
          <Redo2 className="h-4 w-4" />
        </button>

        {draftCount > 0 && (
          <button
            type="button"
            disabled={disabled}
            onClick={onSaveMarkup}
            className="pc-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs"
          >
            <Save className="h-3.5 w-3.5" />
            {!isVertical && `${t("scriptation.savePageMarkup")} (${draftCount})`}
          </button>
        )}

        {/* Dock Position Switcher */}
        <div className={isVertical ? "mt-1 flex flex-col gap-1" : "ml-1 flex items-center gap-0.5 border-l border-[var(--border-subtle)] pl-1.5"}>
          <button type="button" title="Dock Left" onClick={() => onChangeDock("left")} className={`rounded p-1 ${dock === "left" ? "text-[var(--accent-amber)]" : "text-[var(--text-muted)]"}`}>
            <PanelLeft className="h-3.5 w-3.5" />
          </button>
          <button type="button" title="Dock Top" onClick={() => onChangeDock("top")} className={`rounded p-1 ${dock === "top" ? "text-[var(--accent-amber)]" : "text-[var(--text-muted)]"}`}>
            <PanelTop className="h-3.5 w-3.5" />
          </button>
          <button type="button" title="Dock Right" onClick={() => onChangeDock("right")} className={`rounded p-1 ${dock === "right" ? "text-[var(--accent-amber)]" : "text-[var(--text-muted)]"}`}>
            <PanelRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Context-Sensitive Inspector Pill */}
      {activeTool !== "select" && !isVertical && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-t border-[var(--border-subtle)] pt-1.5 text-xs">
          {activeLayer && (
            <span className="inline-flex items-center gap-1.5 rounded bg-[var(--bg-canvas)] px-2 py-0.5 font-medium">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: activeLayer.color_hex }} />
              {activeLayer.name}
            </span>
          )}

          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                onClick={() => onChangeColor(c)}
                className={`h-4 w-4 rounded-full border ${activeColor === c ? "scale-125 border-white" : "border-black/40"}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          <div className="flex items-center gap-1">
            {[2, 4, 8, 12].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onChangeWidth(w)}
                className={`rounded px-1.5 py-0.5 ${strokeWidth === w ? "pc-btn-primary" : "border border-[var(--border-strong)]"}`}
              >
                {w}px
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {[0.35, 0.7, 1].map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => onChangeOpacity(op)}
                className={`rounded px-1.5 py-0.5 ${Math.abs(opacity - op) < 0.05 ? "pc-btn-primary" : "border border-[var(--border-strong)]"}`}
              >
                {Math.round(op * 100)}%
              </button>
            ))}
          </div>

          {activeTool === "stamp" && (
            <div className="flex items-center gap-1">
              {STAMPS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onChangeStamp(st)}
                  className={`rounded px-2 py-0.5 font-bold ${activeStamp === st ? "pc-btn-primary" : "border border-[var(--border-strong)]"}`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
