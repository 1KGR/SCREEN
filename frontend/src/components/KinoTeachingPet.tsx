import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Maximize2, Move } from "lucide-react";
import { Kino3DMascot } from "./Kino3DMascot";
import { KINO_PERSONAS, type KinoIssue } from "./KinoAiTab";

interface Props {
  persona: string;
  hidden: boolean;
  issues: KinoIssue[];
  stageTip: string;
  onToggleHidden: (nextHidden: boolean) => void;
  onOpenKinoTab: () => void;
}

export function KinoTeachingPet({
  persona,
  hidden,
  issues,
  stageTip,
  onToggleHidden,
  onOpenKinoTab,
}: Props) {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    try {
      const raw = localStorage.getItem("dr_kino_pos");
      if (raw) {
        const parsed = JSON.parse(raw) as { x: number; y: number };
        if (typeof parsed.x === "number" && typeof parsed.y === "number") return parsed;
      }
    } catch {
      // ignore
    }
    return {
      x: typeof window !== "undefined" ? Math.max(24, window.innerWidth - 120) : 1120,
      y: typeof window !== "undefined" ? Math.max(80, window.innerHeight - 130) : 600,
    };
  });

  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);
  const leaveTimer = useRef<number | null>(null);
  const dragOffset = useRef<{ dx: number; dy: number; moved: boolean }>({ dx: 0, dy: 0, moved: false });

  useEffect(() => {
    function onMove(ev: PointerEvent) {
      if (!dragging) return;
      dragOffset.current.moved = true;
      const maxX = Math.max(20, window.innerWidth - 100);
      const maxY = Math.max(20, window.innerHeight - 100);
      const nextX = Math.min(maxX, Math.max(12, ev.clientX - dragOffset.current.dx));
      const nextY = Math.min(maxY, Math.max(12, ev.clientY - dragOffset.current.dy));
      setPos({ x: nextX, y: nextY });
    }
    function onUp() {
      if (!dragging) return;
      setDragging(false);
      try {
        localStorage.setItem("dr_kino_pos", JSON.stringify(pos));
      } catch {
        // ignore
      }
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging, pos]);

  const activePersona = KINO_PERSONAS.find((p) => p.id === persona) ?? KINO_PERSONAS[0];

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => onToggleHidden(false)}
        className="fixed bottom-4 right-4 z-50 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-xl hover:border-[var(--accent-amber)]"
      >
        <Eye className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
        Show Kino Pet
      </button>
    );
  }

  const cloudHeadline = issues.length > 0 ? `${issues.length} Craft Alert: ${issues[0].title}` : stageTip;

  function handleMouseEnter() {
    if (leaveTimer.current) {
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
    }
    if (!dragging) setHovered(true);
  }

  function handleMouseLeave() {
    if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => {
      setHovered(false);
    }, 220);
  }

  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="fixed z-50 flex flex-col items-end gap-2 select-none"
    >
      {/* STORY CLOUD: Hidden by default; pops up ONLY on hover; click opens full Kino AI Tab */}
      {hovered && !dragging && (
        <div
          className={`w-[270px] rounded-2xl border p-3 text-left text-[11px] shadow-2xl backdrop-blur-md ${
            issues.length > 0
              ? "border-amber-400/70 bg-amber-950/95 text-amber-100"
              : "border-[var(--border-strong)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)]"
          }`}
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: activePersona.accent }}>
              Kino · {activePersona.label}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Open Kino AI Tab"
                onClick={() => {
                  setHovered(false);
                  onOpenKinoTab();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-amber)] hover:border-[var(--accent-amber)]"
                title="Expand into Kino AI Tab"
              >
                <Maximize2 className="h-2.5 w-2.5" />
                Open Kino AI
              </button>
              <button
                type="button"
                aria-label="Hide Kino Pet"
                onClick={() => {
                  setHovered(false);
                  onToggleHidden(true);
                }}
                className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="Hide Pet"
              >
                <EyeOff className="h-3 w-3" />
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setHovered(false);
              onOpenKinoTab();
            }}
            className="line-clamp-3 w-full text-left font-medium hover:underline"
          >
            {cloudHeadline}
          </button>
        </div>
      )}

      {/* DRAGGABLE 3D KINO MASCOT + PULSING NOTIFICATION BADGE */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Drag or Click 3D Kino Pet"
        onPointerDown={(e) => {
          dragOffset.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, moved: false };
          setDragging(true);
          setHovered(false);
        }}
        onClick={() => {
          if (!dragOffset.current.moved) {
            onOpenKinoTab();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onOpenKinoTab();
        }}
        className={`relative flex cursor-grab items-center justify-center rounded-full border-2 bg-[var(--bg-surface)]/90 p-1 shadow-2xl transition active:cursor-grabbing ${
          dragging ? "scale-105" : "hover:scale-105"
        }`}
        style={{ borderColor: activePersona.accent }}
        title="Hover to preview Story Cloud · Click to open Kino AI · Drag to move"
      >
        <Kino3DMascot accentHex={activePersona.accent} alertCount={issues.length} dragging={dragging} size={78} />
        <span className="absolute -bottom-1 right-0 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-muted)]">
          <Move className="h-2.5 w-2.5" />
        </span>
        {/* Pulsing Notification Badge (shows alert count or '!' tip indicator at rest) */}
        <span
          className={`absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-black shadow ${
            issues.length > 0 ? "animate-pulse bg-amber-400" : "bg-sky-400"
          }`}
        >
          {issues.length > 0 ? issues.length : "!"}
        </span>
      </div>
    </div>
  );
}
