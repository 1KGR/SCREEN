import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  calculateSceneEighths,
  scanCrewElements,
  buildDirectionTeamPackHtml,
  type CrewCategory,
  type ScriptBlockItem,
  type SlateAnnotation,
} from "../studio/slateMarksEngine";
import { pushMonitorState } from "../studio/liveMonitorSync";

const CAT_COLORS: Record<CrewCategory, string> = {
  PROP: "#E5A93B",
  WARDROBE: "#A78BFA",
  SFX: "#38B2AC",
  VEHICLE: "#60A5FA",
  STUNT: "#E05A4F",
};

interface SlateMarksProWorkspaceProps {
  initialTitle?: string;
  initialBlocks?: ScriptBlockItem[];
}

export const SlateMarksProWorkspace: React.FC<SlateMarksProWorkspaceProps> = ({
  initialTitle,
  initialBlocks,
}) => {
  const [mode, setMode] = useState<"edit" | "slatemarks" | "pdf">("slatemarks");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<ScriptBlockItem[]>(() =>
    initialBlocks && initialBlocks.length > 0
      ? initialBlocks
      : [
          { id: "b1", kind: "slugline", text: "EXT. KOVIL COURTYARD - NIGHT", sceneNumber: "1" },
          {
            id: "b2",
            kind: "action",
            text: "Heavy rain pours. Dharun grips a rusted key under his black jacket. A temple bell rings.",
          },
          { id: "b3", kind: "character", text: "DHARUN" },
          {
            id: "b4",
            kind: "dialogue",
            text: "Car enga? Police siren kekkuthu, seekiram kelambanum.",
          },
        ]
  );

  const [annotations, setAnnotations] = useState<SlateAnnotation[]>([]);
  const [actorFilter, setActorFilter] = useState<string>("");
  const [directorNotes, setDirectorNotes] = useState(
    "35mm low angle on Dharun. Backlight the rain with tungsten rim."
  );
  const [penColor, setPenColor] = useState("#E5A93B");
  const [monitorCopied, setMonitorCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const syncToMonitor = useCallback(() => {
    const sketchDataUrl = canvasRef.current?.toDataURL("image/png") ?? "";
    void pushMonitorState({
      projectTitle: initialTitle?.trim() || "ACTIVE SCRIPT",
      draftLabel: "ON-SET LIVE",
      updatedAt: Date.now(),
      blocks,
      annotations,
      directorNotes,
      sketchDataUrl,
    });
  }, [blocks, annotations, directorNotes, initialTitle]);

  useEffect(() => {
    syncToMonitor();
  }, [syncToMonitor]);

  const eighths = useMemo(() => calculateSceneEighths(blocks), [blocks]);
  const characters = useMemo(
    () => Array.from(new Set(blocks.filter((b) => b.kind === "character").map((b) => b.text))),
    [blocks]
  );

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const r = canvas.getBoundingClientRect();
    drawingRef.current = true;
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(e.clientX - r.left, e.clientY - r.top);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const r = canvasRef.current.getBoundingClientRect();
    ctx.lineTo(e.clientX - r.left, e.clientY - r.top);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
    syncToMonitor();
  };

  const clearSketch = () => {
    const c = canvasRef.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    syncToMonitor();
  };

  const handleAutoScan = () => {
    setAnnotations(scanCrewElements(blocks));
  };

  const handleShareDirectionPack = () => {
    const sketchDataUrl = canvasRef.current?.toDataURL("image/png");
    const html = buildDirectionTeamPackHtml({
      projectTitle: "MANDAPAM",
      draftLabel: "BLUE REVISION · ON-SET",
      blocks,
      annotations,
      facingPage: { sceneNumber: "1", directorNotes, sketchDataUrl },
      highlightCharacter: actorFilter || undefined,
    });
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Direction_Team_Pack_Phone.html";
    a.click();
    URL.revokeObjectURL(url);
  };

  let activeChar = "";

  return (
    <div className="space-y-4 bg-[#06080B] p-4 text-[#F2EFE9]">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2530] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {(["edit", "slatemarks", "pdf"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                mode === m
                  ? "border-[#E5A93B] bg-[#E5A93B]/15 text-[#E5A93B]"
                  : "border-[#1E2530] bg-[#0C0F14] text-[#8E98A8]"
              }`}
            >
              {m === "edit" ? "Live Edit" : m === "slatemarks" ? "SlateMarks Freeze" : "PDF Markup"}
            </button>
          ))}
          <span className="ml-2 rounded border border-[#1E2530] bg-[#0C0F14] px-2.5 py-1 font-mono text-[11px] text-[#38B2AC]">
            {eighths.formatted} · ~{eighths.estimatedShootMins}m shoot
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoScan}
            className="rounded-md border border-[#38B2AC]/50 bg-[#38B2AC]/10 px-3 py-1.5 text-xs font-medium text-[#38B2AC]"
          >
            Auto-Scan Crew
          </button>

          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="rounded-md border border-[#1E2530] bg-[#0C0F14] px-2.5 py-1.5 text-xs text-[#F2EFE9]"
          >
            <option value="">Actor Sides: All</option>
            {characters.map((c) => (
              <option key={c} value={c}>
                Sides: {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              const url = `${window.location.origin}/?monitor=1`;
              void navigator.clipboard?.writeText(url);
              syncToMonitor();
              setMonitorCopied(true);
              window.setTimeout(() => setMonitorCopied(false), 2000);
            }}
            className="rounded-md border border-[#E5A93B]/50 bg-[#0C0F14] px-3 py-1.5 text-xs font-medium text-[#E5A93B] hover:bg-[#E5A93B]/15"
          >
            {monitorCopied ? "✓ Link Copied" : "Phone Monitor Link"}
          </button>

          <button
            type="button"
            onClick={handleShareDirectionPack}
            className="rounded-md bg-[#E5A93B] px-3.5 py-1.5 text-xs font-semibold text-[#06080B]"
          >
            Export Direction Team / Phone Pack
          </button>
        </div>
      </header>

      {/* Main Split: Left Script/PDF | Right Facing Page + Freehand Canvas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Pane */}
        <section className="rounded-xl border border-[#1E2530] bg-[#0C0F14] p-5 lg:col-span-7">
          {mode === "pdf" ? (
            <div className="space-y-3">
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setPdfUrl(URL.createObjectURL(f));
                }}
                className="text-xs text-[#8E98A8]"
              />
              {pdfUrl ? (
                <iframe
                  src={pdfUrl}
                  title="Uploaded Script PDF"
                  className="h-[520px] w-full rounded-lg border border-[#1E2530]"
                />
              ) : (
                <div className="flex h-[420px] items-center justify-center rounded-lg border border-dashed border-[#1E2530] text-xs text-[#667085]">
                  Upload any .pdf script to view &amp; pair with Director Facing Page
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 font-mono text-sm">
              {blocks.map((b) => {
                if (b.kind === "character") activeChar = b.text;
                const dimmed =
                  actorFilter &&
                  (b.kind === "character" || b.kind === "dialogue") &&
                  activeChar !== actorFilter;
                return (
                  <div
                    key={b.id}
                    className={`transition-opacity ${dimmed ? "opacity-30" : "opacity-100"} ${
                      b.kind === "slugline"
                        ? "font-bold text-[#E5A93B]"
                        : b.kind === "character"
                        ? "ml-[30%] font-bold"
                        : b.kind === "dialogue"
                        ? "ml-[18%] mr-[12%]"
                        : "text-[#CBD5E1]"
                    }`}
                  >
                    {mode === "edit" ? (
                      <input
                        value={b.text}
                        onChange={(e) =>
                          setBlocks((prev) =>
                            prev.map((x) => (x.id === b.id ? { ...x, text: e.target.value } : x))
                          )
                        }
                        className="w-full border-b border-transparent bg-transparent outline-none focus:border-[#E5A93B]/50"
                      />
                    ) : (
                      <span>{b.text}</span>
                    )}
                  </div>
                );
              })}

              {annotations.length > 0 && (
                <div className="mt-6 flex flex-wrap gap-1.5 border-t border-[#1E2530] pt-3">
                  {annotations.map((a) => (
                    <span
                      key={a.id}
                      style={{ borderColor: CAT_COLORS[a.category], color: CAT_COLORS[a.category] }}
                      className="rounded border px-2 py-0.5 text-[11px]"
                    >
                      {a.category}: {a.word}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right Pane: Scriptation-Style Facing Page + Freehand Blocking Sketch */}
        <aside className="space-y-3 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#E5A93B]">
              Facing Page · Director Blocking
            </span>
            <div className="flex items-center gap-1.5">
              {["#E5A93B", "#38B2AC", "#E05A4F", "#F2EFE9"].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPenColor(c)}
                  style={{ backgroundColor: c }}
                  className={`h-4 w-4 rounded-full ${penColor === c ? "ring-2 ring-white" : ""}`}
                />
              ))}
              <button
                type="button"
                onClick={clearSketch}
                className="ml-2 text-[11px] text-[#8E98A8] hover:text-white"
              >
                Clear
              </button>
            </div>
          </div>

          <textarea
            value={directorNotes}
            onChange={(e) => setDirectorNotes(e.target.value)}
            rows={4}
            placeholder="Lens notes, camera blocking, continuity reminders..."
            className="w-full rounded-lg border border-[#1E2530] bg-[#06080B] p-2.5 text-xs text-[#F2EFE9] outline-none"
          />

          <canvas
            ref={canvasRef}
            width={460}
            height={260}
            onPointerDown={startDraw}
            onPointerMove={moveDraw}
            onPointerUp={endDraw}
            onPointerLeave={endDraw}
            className="w-full cursor-crosshair touch-none rounded-lg border border-[#1E2530] bg-[#080B0F]"
          />
          <p className="text-[11px] text-[#667085]">
            Draw overhead camera blocking or shot frames directly. Exported automatically inside the Direction Team Phone Pack.
          </p>
        </aside>
      </div>
    </div>
  );
};

export default SlateMarksProWorkspace;
