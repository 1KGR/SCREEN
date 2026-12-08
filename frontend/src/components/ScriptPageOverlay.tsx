import { useCallback, useEffect, useRef, useState } from "react";

export type PageTool = "select" | "pen" | "highlighter" | "rect" | "arrow";

export interface PageStroke {
  tool: Exclude<PageTool, "select">;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

interface SavedLayerStrokes {
  annotationId: number;
  layerId: number;
  strokes: PageStroke[];
}

interface Props {
  activeTool: PageTool;
  activeColor: string;
  disabled: boolean;
  savedDrawings: SavedLayerStrokes[];
  draftStrokes: PageStroke[];
  onAddDraftStroke: (stroke: PageStroke) => void;
}

export function ScriptPageOverlay({
  activeTool,
  activeColor,
  disabled,
  savedDrawings,
  draftStrokes,
  onAddDraftStroke,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inProgress, setInProgress] = useState<PageStroke | null>(null);

  const drawStroke = useCallback((ctx: CanvasRenderingContext2D, s: PageStroke) => {
    if (s.points.length === 0) return;
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (s.tool === "highlighter") {
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 16;
    } else {
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = s.width;
    }

    if (s.tool === "pen" || s.tool === "highlighter") {
      if (s.points.length < 2) {
        ctx.restore();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
    } else if (s.tool === "rect" && s.points.length >= 2) {
      const a = s.points[0];
      const b = s.points[s.points.length - 1];
      ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    } else if (s.tool === "arrow" && s.points.length >= 2) {
      const a = s.points[0];
      const b = s.points[s.points.length - 1];
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const head = 12;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x - head * Math.cos(angle - Math.PI / 6), b.y - head * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - head * Math.cos(angle + Math.PI / 6), b.y - head * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    }
    ctx.restore();
  }, []);

  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const group of savedDrawings) {
      for (const s of group.strokes) {
        drawStroke(ctx, s);
      }
    }
    for (const s of draftStrokes) {
      drawStroke(ctx, s);
    }
    if (inProgress) {
      drawStroke(ctx, inProgress);
    }
  }, [savedDrawings, draftStrokes, inProgress, drawStroke]);

  useEffect(() => {
    redrawAll();
  }, [redrawAll]);

  function getPt(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || activeTool === "select") return;
    const pt = getPt(e);
    setInProgress({
      tool: activeTool,
      color: activeColor,
      width: activeTool === "highlighter" ? 16 : 2.5,
      points: [pt],
    });
  }

  function onMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!inProgress || disabled || activeTool === "select") return;
    const pt = getPt(e);
    setInProgress((prev) =>
      prev
        ? {
            ...prev,
            points: prev.tool === "rect" || prev.tool === "arrow" ? [prev.points[0], pt] : [...prev.points, pt],
          }
        : null,
    );
  }

  function onUp() {
    if (!inProgress) return;
    if (inProgress.points.length >= 2) {
      onAddDraftStroke(inProgress);
    }
    setInProgress(null);
  }

  return (
    <canvas
      ref={canvasRef}
      width={720}
      height={840}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerLeave={onUp}
      className={`absolute inset-0 h-full w-full touch-none ${
        activeTool === "select" || disabled ? "pointer-events-none" : "pointer-events-auto cursor-crosshair"
      }`}
    />
  );
}
