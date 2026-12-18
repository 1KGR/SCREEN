import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Bookmark, Lock, StickyNote, X } from "lucide-react";
import { REVISION_COLOR_HEX } from "../../lib/optics";
import type { AnnotationItem, SceneItem, ScreenplayVersion } from "../../lib/types";
import { PdfPageViewer } from "./PdfPageViewer";
import type {
  LayerDrawingGroup,
  PageAnnotationObject,
  PaperAppearance,
  ScriptationTool,
  StampKind,
} from "./types";

interface Props {
  scene: SceneItem;
  version: ScreenplayVersion;
  annotations: AnnotationItem[];
  savedDrawings: LayerDrawingGroup[];
  draftObjects: PageAnnotationObject[];
  activeTool: ScriptationTool;
  activeColor: string;
  strokeWidth: number;
  opacity: number;
  activeStamp: StampKind;
  highlightChar: string;
  rehearsalLineIdx: number | null;
  appearance: PaperAppearance;
  isBookmarked: boolean;
  disabled: boolean;
  pdfMode?: boolean;
  pdfPageNumber?: number;
  onPdfTotalPages?: (n: number) => void;
  onToggleChrome: () => void;
  onSelectLineAnchor: (lineText: string, lineIdx: number) => void;
  onAddDraftObject: (obj: PageAnnotationObject) => void;
  onUpdateDraftObject: (id: string, patch: Partial<PageAnnotationObject>) => void;
  onRemoveObjectAt: (x: number, y: number) => void;
  onDeleteLining?: (annotationId: number) => void;
}

const PAPER_STYLES: Record<PaperAppearance, { bg: string; text: string; cue: string; border: string }> = {
  day: {
    bg: "#ffffff",
    text: "#18181b",
    cue: "#111827",
    border: "#d4d4d8",
  },
  sepia: {
    bg: "#f7f0df",
    text: "#2c241b",
    cue: "#1f1811",
    border: "#d6c8ad",
  },
  night: {
    bg: "#171a21",
    text: "#e5e7eb",
    cue: "#fbbf24",
    border: "#2d3544",
  },
};

export function ScriptPaperCanvas({
  scene,
  version,
  annotations,
  savedDrawings,
  draftObjects,
  activeTool,
  activeColor,
  strokeWidth,
  opacity,
  activeStamp,
  highlightChar,
  rehearsalLineIdx,
  appearance,
  isBookmarked,
  disabled,
  pdfMode = false,
  pdfPageNumber = 1,
  onPdfTotalPages,
  onToggleChrome,
  onSelectLineAnchor,
  onAddDraftObject,
  onUpdateDraftObject,
  onRemoveObjectAt,
  onDeleteLining,
}: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasRootRef = useRef<HTMLDivElement | null>(null);
  const [drawingObj, setDrawingObj] = useState<PageAnnotationObject | null>(null);
  const [openStickyId, setOpenStickyId] = useState<string | null>(null);

  useEffect(() => {
    if (rehearsalLineIdx === null || !canvasRootRef.current) return;
    const activeEl = canvasRootRef.current.querySelector('[data-rehearsal-active="true"]');
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [rehearsalLineIdx]);

  const paper = PAPER_STYLES[appearance];
  const revHex = REVISION_COLOR_HEX[version.revision_color] ?? "#f8fafc";
  const SOLID_REV_TINT: Record<string, string> = {
    White: paper.bg,
    Blue: "#eef6ff",
    Pink: "#fdf2f8",
    Yellow: "#fefce8",
    Green: "#f0fdf4",
    Goldenrod: "#fffbeb",
    Buff: "#faf4ea",
    Salmon: "#fff1f2",
    Cherry: "#ffe4e6",
  };
  const pageTint =
    appearance === "night"
      ? paper.bg
      : (SOLID_REV_TINT[version.revision_color] ?? paper.bg);

  const lines = useMemo(() => {
    let speaker = "";
    return scene.body_text.split("\n").map((raw, idx) => {
      const trimmed = raw.trim();
      const isParen = trimmed.startsWith("(") && trimmed.endsWith(")");
      const isHeading = /^(?:(?:SC|SCENE)\s*\.?\s*\d+[A-Za-z]?\s*[:.\-–]?\s*)?(?:INT\.?|EXT\.?|I\/E\.?)\b/i.test(trimmed);
      const isTrans = !isHeading && /^(?:WE\s+)?(?:FADE|CUT TO|DISSOLVE|SMASH CUT|MATCH CUT|IRIS\s)/i.test(trimmed);
      const isCue =
        !isHeading &&
        !isParen &&
        !isTrans &&
        /^[A-Z][A-Z0-9\s.'()-]{1,28}$/.test(trimmed) &&
        !/\b(?:INT\.?|EXT\.?|DAY|NIGHT|EVENING|MORNING|MONTAGE)\b/i.test(trimmed);
      if (isCue) speaker = trimmed;
      const isDialogue = Boolean(speaker && !isCue && !isTrans && !isHeading && trimmed);
      if (!trimmed || isHeading || isTrans) speaker = "";
      const isCharMatch = Boolean(
        highlightChar && isDialogue && speaker.includes(highlightChar.toUpperCase()),
      );
      return { raw, trimmed, idx, isHeading, isCue, isParen, isTrans, isDialogue, isCharMatch };
    });
  }, [scene.body_text, highlightChar]);

  const liningAnnotations = useMemo(
    () => annotations.filter((a) => a.kind === "lining" && a.status !== "deleted_archive"),
    [annotations],
  );

  const textAnnotations = useMemo(
    () => annotations.filter((a) => a.kind !== "pen" && a.kind !== "lining" && a.status !== "deleted_archive"),
    [annotations],
  );

  const allOverlayObjects = useMemo(
    () => [
      ...savedDrawings.flatMap((g) => g.objects),
      ...draftObjects,
      ...(drawingObj ? [drawingObj] : []),
    ],
    [savedDrawings, draftObjects, drawingObj],
  );

  function toSvgPoint(e: React.PointerEvent<SVGSVGElement>): { x: number; y: number } {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    return {
      x: Number((((e.clientX - rect.left) / rect.width) * 700).toFixed(1)),
      y: Number((((e.clientY - rect.top) / rect.height) * 900).toFixed(1)),
    };
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (disabled || activeTool === "select") return;
    const pt = toSvgPoint(e);

    if (activeTool === "eraser") {
      onRemoveObjectAt(pt.x, pt.y);
      return;
    }

    if (activeTool === "sticky") {
      const id = `sticky-${Date.now()}`;
      onAddDraftObject({
        id,
        tool: "sticky",
        color: "#fde047",
        width: 2,
        opacity: 1,
        points: [pt],
        text: "Director note...",
      });
      setOpenStickyId(id);
      return;
    }

    if (activeTool === "textbox") {
      const id = `tb-${Date.now()}`;
      onAddDraftObject({
        id,
        tool: "textbox",
        color: activeColor,
        width: 2,
        opacity: 1,
        points: [pt],
        text: "Callout text",
      });
      return;
    }

    if (activeTool === "stamp") {
      onAddDraftObject({
        id: `stamp-${Date.now()}`,
        tool: "stamp",
        color: activeColor,
        width: 2,
        opacity: 0.9,
        points: [pt],
        stamp: activeStamp,
      });
      return;
    }

    const w = activeTool === "marker" || activeTool === "text_highlight" ? Math.max(14, strokeWidth * 3) : strokeWidth;
    const op = activeTool === "marker" || activeTool === "text_highlight" ? 0.34 : opacity;
    setDrawingObj({
      id: `obj-${Date.now()}`,
      tool: activeTool,
      color: activeColor,
      width: w,
      opacity: op,
      points: [pt],
    });
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!drawingObj || disabled) return;
    const pt = toSvgPoint(e);
    const keepTwo =
      drawingObj.tool === "arrow" ||
      drawingObj.tool === "line" ||
      drawingObj.tool === "rect" ||
      drawingObj.tool === "ellipse" ||
      drawingObj.tool === "underline" ||
      drawingObj.tool === "strikethrough";
    setDrawingObj((prev) =>
      prev
        ? {
            ...prev,
            points: keepTwo ? [prev.points[0], pt] : [...prev.points, pt],
          }
        : null,
    );
  }

  function handlePointerUp() {
    if (!drawingObj) return;
    if (drawingObj.points.length >= 2) {
      onAddDraftObject(drawingObj);
    }
    setDrawingObj(null);
  }

  function buildSquigglePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const steps = Math.max(4, Math.floor(len / 8));
    const nx = -dy / Math.max(1, len);
    const ny = dx / Math.max(1, len);
    let d = `M ${a.x} ${a.y}`;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const amp = i % 2 === 0 ? 3 : -3;
      d += ` L ${(a.x + dx * t + nx * amp).toFixed(1)} ${(a.y + dy * t + ny * amp).toFixed(1)}`;
    }
    return d;
  }

  return (
    <div
      className="relative mx-auto w-full max-w-[720px] min-h-[860px] overflow-hidden rounded-sm border shadow-2xl transition-colors"
      style={{
        backgroundColor: pageTint,
        color: paper.text,
        borderColor: paper.border,
      }}
      onClick={(e) => {
        if (activeTool === "select" && e.target === e.currentTarget) {
          onToggleChrome();
        }
      }}
    >
      {/* Top US-Letter Script Header */}
      <div className="flex items-center justify-between px-12 pt-8 pb-4 text-xs font-mono opacity-75">
        <div className="flex items-center gap-2">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full border border-black/30"
            style={{ backgroundColor: revHex }}
          />
          <span className="uppercase tracking-wider">
            {version.revision_color} Rev. (v{version.version_number})
          </span>
          {scene.is_locked ? (
            <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-600 font-semibold">
              <Lock className="h-3 w-3" /> LOCKED
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {isBookmarked && <Bookmark className="h-4 w-4 fill-red-500 text-red-500" />}
          <span>{scene.scene_number}.</span>
        </div>
      </div>

      {/* Script Body + Automated Scriptation Tramlines (or Rendered Real PDF Page) */}
      {pdfMode && version.pdf_path ? (
        <div className="relative px-4 pb-6">
          <PdfPageViewer
            pdfUrl={`/api/versions/${version.id}/pdf`}
            pageNumber={pdfPageNumber}
            onNumPages={onPdfTotalPages}
          />
        </div>
      ) : (
      <div className={`relative pb-16 pr-12 ${liningAnnotations.length > 0 ? "pl-32" : "pl-14"}`}>
        {/* Automated Script Supervisor Lining Tramlines Column (Clamped to left margin) */}
        {liningAnnotations.length > 0 && (
          <div className="absolute top-11 bottom-6 left-2 flex max-w-[116px] gap-1 overflow-hidden">
            {liningAnnotations.slice(0, 3).map((ln) => {
              const isSquiggle = ln.lining_label.toLowerCase().includes("off");
              return (
                <div key={ln.id} className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => onDeleteLining?.(ln.id)}
                    className="pointer-events-auto mb-1 max-w-[40px] truncate rounded px-1 py-0.5 text-[8px] font-bold text-white shadow transition hover:opacity-80"
                    style={{ backgroundColor: ln.color_hex }}
                    title={`${ln.lining_label || "1A"} — Click to remove line`}
                  >
                    {ln.lining_label || "1A"} ×
                  </button>
                  <svg width="10" height="680" className="pointer-events-none overflow-visible">
                    {isSquiggle ? (
                      <path
                        d={Array.from({ length: 68 }, (_, k) => `${k === 0 ? "M" : "L"} ${k % 2 === 0 ? 2 : 8} ${k * 10}`).join(" ")}
                        fill="none"
                        stroke={ln.color_hex}
                        strokeWidth="2.2"
                      />
                    ) : (
                      <line x1="5" y1="0" x2="5" y2="680" stroke={ln.color_hex} strokeWidth="2.5" />
                    )}
                  </svg>
                </div>
              );
            })}
          </div>
        )}

        {/* Scene Heading */}
        <h2 className="font-screenplay mb-5 text-sm font-bold uppercase tracking-wide">
          {scene.scene_number} {scene.heading}
        </h2>

        {/* Formatted Screenplay Lines */}
        <div ref={canvasRootRef} className="font-screenplay space-y-1 text-[13.5px] leading-[1.55]">
          {lines.map(({ raw, trimmed, idx, isHeading, isCue, isParen, isTrans, isDialogue, isCharMatch }) => {
            const matchedNote = textAnnotations.find(
              (a) => a.anchor_text && trimmed && trimmed.toLowerCase().includes(a.anchor_text.trim().toLowerCase()),
            );
            const isSpeaking = rehearsalLineIdx === idx;

            return (
              <div
                key={idx}
                data-rehearsal-active={isSpeaking ? "true" : undefined}
                onClick={() => trimmed && activeTool === "select" && onSelectLineAnchor(trimmed, idx)}
                className={`relative rounded px-1 transition ${
                  isHeading
                    ? "mt-4 mb-1 font-bold uppercase tracking-wide"
                    : isCue
                      ? "mx-auto mt-3 w-3/5 text-center font-bold tracking-wider"
                      : isParen
                        ? "mx-auto w-1/2 pl-6 italic"
                        : isDialogue
                          ? "mx-auto w-[68%]"
                          : isTrans
                            ? "text-right font-semibold uppercase"
                            : ""
                } ${isSpeaking ? "ring-2 ring-emerald-500 bg-emerald-500/20" : ""}`}
                style={{
                  color: isCue ? paper.cue : paper.text,
                  backgroundColor: matchedNote
                    ? `${matchedNote.color_hex}33`
                    : isCharMatch
                      ? "rgba(250, 204, 21, 0.35)"
                      : undefined,
                }}
              >
                {raw || "\u00A0"}
                {matchedNote && (
                  <span
                    title={matchedNote.note_text || matchedNote.anchor_text}
                    className="ml-2 inline-flex items-center gap-0.5 rounded px-1 py-0.5 align-middle text-[10px] font-sans font-semibold"
                    style={{ backgroundColor: matchedNote.color_hex, color: "#0b0e14" }}
                  >
                    <StickyNote className="h-2.5 w-2.5" />
                    {matchedNote.status === "changed" && <AlertCircle className="h-2.5 w-2.5 text-red-700" />}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* Interactive SVG Annotation Layer directly over the script sheet */}
      <svg
        ref={svgRef}
        viewBox="0 0 700 900"
        preserveAspectRatio="none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`absolute inset-0 h-full w-full touch-none ${
          activeTool === "select" || disabled ? "pointer-events-none" : "pointer-events-auto cursor-crosshair"
        }`}
      >
        <defs>
          <marker id="scriptation-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="context-stroke" />
          </marker>
        </defs>

        {allOverlayObjects.map((obj) => {
          if (obj.points.length === 0) return null;
          const p0 = obj.points[0];
          const p1 = obj.points[obj.points.length - 1];

          if (obj.tool === "pen" || obj.tool === "marker" || obj.tool === "text_highlight") {
            const d = obj.points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
            return (
              <path
                key={obj.id}
                d={d}
                fill="none"
                stroke={obj.color}
                strokeWidth={obj.width}
                strokeOpacity={obj.opacity}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          }

          if (obj.tool === "underline" || obj.tool === "strikethrough") {
            return (
              <line
                key={obj.id}
                x1={p0.x}
                y1={p0.y}
                x2={p1.x}
                y2={p0.y}
                stroke={obj.color}
                strokeWidth={obj.width}
                strokeOpacity={obj.opacity}
              />
            );
          }

          if (obj.tool === "squiggle") {
            return (
              <path
                key={obj.id}
                d={buildSquigglePath(p0, p1)}
                fill="none"
                stroke={obj.color}
                strokeWidth={obj.width}
                strokeOpacity={obj.opacity}
              />
            );
          }

          if (obj.tool === "line") {
            return (
              <line
                key={obj.id}
                x1={p0.x}
                y1={p0.y}
                x2={p1.x}
                y2={p1.y}
                stroke={obj.color}
                strokeWidth={obj.width}
                strokeOpacity={obj.opacity}
              />
            );
          }

          if (obj.tool === "arrow") {
            return (
              <line
                key={obj.id}
                x1={p0.x}
                y1={p0.y}
                x2={p1.x}
                y2={p1.y}
                stroke={obj.color}
                strokeWidth={obj.width}
                strokeOpacity={obj.opacity}
                markerEnd="url(#scriptation-arrow)"
              />
            );
          }

          if (obj.tool === "rect") {
            return (
              <rect
                key={obj.id}
                x={Math.min(p0.x, p1.x)}
                y={Math.min(p0.y, p1.y)}
                width={Math.abs(p1.x - p0.x)}
                height={Math.abs(p1.y - p0.y)}
                fill="none"
                stroke={obj.color}
                strokeWidth={obj.width}
                strokeOpacity={obj.opacity}
              />
            );
          }

          if (obj.tool === "ellipse") {
            return (
              <ellipse
                key={obj.id}
                cx={(p0.x + p1.x) / 2}
                cy={(p0.y + p1.y) / 2}
                rx={Math.abs(p1.x - p0.x) / 2}
                ry={Math.abs(p1.y - p0.y) / 2}
                fill="none"
                stroke={obj.color}
                strokeWidth={obj.width}
                strokeOpacity={obj.opacity}
              />
            );
          }

          if (obj.tool === "stamp") {
            return (
              <g key={obj.id} transform={`translate(${p0.x - 42}, ${p0.y - 14}) rotate(-6 42 14)`}>
                <rect width="84" height="28" rx="4" fill="none" stroke={obj.color} strokeWidth="2.5" />
                <text
                  x="42"
                  y="18"
                  textAnchor="middle"
                  fill={obj.color}
                  fontSize="12"
                  fontWeight="bold"
                  fontFamily="sans-serif"
                >
                  {obj.stamp || "CIRCLED"}
                </text>
              </g>
            );
          }

          return null;
        })}
      </svg>

      {/* Interactive HTML Layer for Collapsible Sticky Note Pins & Editable Text Boxes */}
      <div className="pointer-events-none absolute inset-0">
        {allOverlayObjects
          .filter((o) => o.tool === "sticky" || o.tool === "textbox")
          .map((obj) => {
            const pt = obj.points[0];
            if (!pt) return null;
            const leftPct = `${(pt.x / 700) * 100}%`;
            const topPct = `${(pt.y / 900) * 100}%`;

            if (obj.tool === "textbox") {
              return (
                <div
                  key={obj.id}
                  style={{ left: leftPct, top: topPct, borderColor: obj.color }}
                  className="pointer-events-auto absolute -translate-y-1/2 rounded border bg-white/90 px-2 py-1 text-xs font-sans text-zinc-900 shadow"
                >
                  <input
                    value={obj.text ?? ""}
                    disabled={disabled}
                    onChange={(e) => onUpdateDraftObject(obj.id, { text: e.target.value })}
                    className="w-36 bg-transparent outline-none"
                  />
                </div>
              );
            }

            const isOpen = openStickyId === obj.id;
            return (
              <div key={obj.id} style={{ left: leftPct, top: topPct }} className="pointer-events-auto absolute z-20">
                <button
                  type="button"
                  onClick={() => setOpenStickyId(isOpen ? null : obj.id)}
                  title={obj.text}
                  className="flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border border-amber-600/60 bg-amber-300 text-amber-950 shadow-md hover:scale-110"
                >
                  <StickyNote className="h-4 w-4" />
                </button>
                {isOpen && (
                  <div className="mt-1 w-56 rounded-lg border border-amber-500/60 bg-amber-100 p-2 text-xs text-zinc-900 shadow-xl">
                    <div className="mb-1 flex items-center justify-between font-semibold">
                      <span>Sticky Note</span>
                      <button type="button" onClick={() => setOpenStickyId(null)}>
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      disabled={disabled}
                      value={obj.text ?? ""}
                      onChange={(e) => onUpdateDraftObject(obj.id, { text: e.target.value })}
                      className="w-full rounded border border-amber-400/70 bg-white/80 p-1.5 text-xs outline-none"
                    />
                  </div>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
}
