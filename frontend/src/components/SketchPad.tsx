import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Eraser, PenTool, Save } from "lucide-react";

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  color: string;
  points: Point[];
}

interface Props {
  disabled: boolean;
  onSaveSketch: (dataUrl: string) => Promise<void>;
}

export function SketchPad({ disabled, onSaveSketch }: Props) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [strokeColor, setStrokeColor] = useState("#fbbf24");
  const [orientationPaused, setOrientationPaused] = useState(false);
  const lastAspectRef = useRef<"landscape" | "portrait">(
    typeof window !== "undefined" && window.innerWidth >= window.innerHeight ? "landscape" : "portrait",
  );

  const redraw = useCallback((list: Stroke[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle 16:9 rule-of-thirds guides
    ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(canvas.width / 3, 0);
    ctx.lineTo(canvas.width / 3, canvas.height);
    ctx.moveTo((canvas.width * 2) / 3, 0);
    ctx.lineTo((canvas.width * 2) / 3, canvas.height);
    ctx.moveTo(0, canvas.height / 3);
    ctx.lineTo(canvas.width, canvas.height / 3);
    ctx.moveTo(0, (canvas.height * 2) / 3);
    ctx.lineTo(canvas.width, (canvas.height * 2) / 3);
    ctx.stroke();

    for (const s of list) {
      if (s.points.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
    }
  }, []);

  useEffect(() => {
    redraw(strokes);
  }, [strokes, redraw]);

  // Orientation-change guard: preserve strokes in memory & pause save instead of clearing canvas
  useEffect(() => {
    function handleOrientationOrResize() {
      const nextAspect = window.innerWidth >= window.innerHeight ? "landscape" : "portrait";
      if (nextAspect !== lastAspectRef.current) {
        lastAspectRef.current = nextAspect;
        setDrawing(false);
        if (strokes.length > 0) {
          setOrientationPaused(true);
        }
      }
      redraw(strokes);
    }
    window.addEventListener("resize", handleOrientationOrResize);
    window.addEventListener("orientationchange", handleOrientationOrResize);
    return () => {
      window.removeEventListener("resize", handleOrientationOrResize);
      window.removeEventListener("orientationchange", handleOrientationOrResize);
    };
  }, [strokes, redraw]);

  function pointerCoords(e: React.PointerEvent<HTMLCanvasElement>): Point {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || orientationPaused) return;
    const pt = pointerCoords(e);
    setDrawing(true);
    setStrokes((prev) => [...prev, { color: strokeColor, points: [pt] }]);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing || disabled || orientationPaused) return;
    const pt = pointerCoords(e);
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      const last = next[next.length - 1];
      next[next.length - 1] = { ...last, points: [...last.points, pt] };
      return next;
    });
  }

  function handlePointerUp() {
    setDrawing(false);
  }

  async function handleSave() {
    if (!canvasRef.current || orientationPaused || strokes.length === 0) return;
    const dataUrl = canvasRef.current.toDataURL("image/png");
    await onSaveSketch(dataUrl);
    setStrokes([]);
  }

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[var(--text-xs)] font-semibold">
          <PenTool className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
          {t("scriptation.sketchPad")}
        </span>
        <div className="flex items-center gap-1.5">
          {["#fbbf24", "#38bdf8", "#f472b6", "#f8fafc"].map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Pen color ${c}`}
              onClick={() => setStrokeColor(c)}
              className={`h-4 w-4 rounded-full border ${strokeColor === c ? "border-white scale-110" : "border-black/40"}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      {orientationPaused && (
        <div className="mb-2 flex items-start justify-between gap-2 rounded-lg border border-amber-500/50 bg-amber-500/15 p-2 text-[var(--text-xs)] text-amber-200">
          <span className="inline-flex items-start gap-1.5">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t("scriptation.sketchOrientationPaused")}
          </span>
          <button
            type="button"
            onClick={() => setOrientationPaused(false)}
            className="pc-btn-primary shrink-0 rounded px-2 py-1 text-[var(--text-xs)]"
          >
            {t("scriptation.sketchResume")}
          </button>
        </div>
      )}

      <canvas
        ref={canvasRef}
        width={320}
        height={180}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`w-full touch-none rounded-lg border border-[var(--border-strong)] ${
          disabled || orientationPaused ? "cursor-not-allowed opacity-70" : "cursor-crosshair"
        }`}
      />

      <div className="mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={disabled || strokes.length === 0}
          onClick={() => setStrokes([])}
          className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] px-2.5 py-1 text-[var(--text-xs)] disabled:opacity-40"
        >
          <Eraser className="h-3.5 w-3.5" />
          {t("scriptation.sketchClear")}
        </button>
        <button
          type="button"
          disabled={disabled || orientationPaused || strokes.length === 0}
          onClick={handleSave}
          className="pc-btn-primary inline-flex items-center gap-1 rounded px-2.5 py-1 text-[var(--text-xs)] disabled:opacity-40"
        >
          <Save className="h-3.5 w-3.5" />
          {t("scriptation.sketchSave")}
        </button>
      </div>
    </div>
  );
}
