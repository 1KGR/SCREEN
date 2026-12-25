import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Compass, X } from "lucide-react";

interface DraftRoomTaskTourProps {
  projectId: number;
  scriptText: string;
  hasTitlePage: boolean;
  visitedHelper: boolean;
  open: boolean;
  onClose: () => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const DRAFTROOM_TOUR_KEY = (projectId: number) =>
  `dr_screenplay_draft_tour_done_v3:${projectId}`;

/**
 * 1-by-1 DraftRoom Spotlight Task Tour (mirrors the Home Page StudioTour).
 * Glides right beside each real DraftRoom control with a live spotlight ring,
 * animates a Rose Gold strike-through when completed, then moves to the next task.
 */
export function DraftRoomTaskTour({
  projectId,
  scriptText,
  hasTitlePage,
  visitedHelper,
  open,
  onClose,
}: DraftRoomTaskTourProps) {
  const [strikingId, setStrikingId] = useState<string | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [rect, setRect] = useState<TargetRect | null>(null);

  const tasks = useMemo(() => {
    const lines = scriptText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    const hasScene = lines.some((l) =>
      /^(?:\d+\s+)?(?:INT\.?\/EXT\.?|I\/E\.?|INT\.?|EXT\.?)\b/i.test(l)
    );
    const hasAction = lines.some(
      (l) =>
        l.length >= 14 &&
        !/^(?:\d+\s+)?(?:INT\.?|EXT\.?|I\/E\.?)\b/i.test(l) &&
        !/^[A-Z][A-Z0-9\s.'()-]{1,24}$/.test(l) &&
        !/^\(.+\)$/.test(l)
    );
    const hasChar = lines.some(
      (l) =>
        l.length >= 2 &&
        l.length <= 28 &&
        l === l.toUpperCase() &&
        /[A-Z]/.test(l) &&
        !/^(?:INT\.?|EXT\.?|I\/E\.?|CUT TO:|SMASH CUT TO:|DISSOLVE TO:|MATCH CUT TO:|TITLE:|AUTHOR:|CREDIT:)\b/.test(
          l
        )
    );
    const hasTone = lines.some((l) => /^\([^)]{2,40}\)$/.test(l));
    const hasDialogue = hasChar && lines.length >= 4;

    return [
      {
        id: "title",
        target: "title",
        label: "Add Title Page",
        hint: "Click here to set Movie Title, Writer & Director.",
        done: hasTitlePage || /^Title:/im.test(scriptText),
      },
      {
        id: "scene",
        target: "scene",
        label: "Write Scene Heading",
        hint: "Click + Scene to start INT./EXT. LOCATION - DAY/NIGHT.",
        done: hasScene,
      },
      {
        id: "action",
        target: "action",
        label: "Write Visual Action",
        hint: "Click + Action and describe what the camera sees.",
        done: hasAction,
      },
      {
        id: "dialogue",
        target: "dialogue",
        label: "Character · Tone · Dialogue",
        hint: "Click + Character, optional + Tone, then + Dialogue.",
        done: hasChar && (hasTone || hasDialogue),
      },
      {
        id: "helper",
        target: "helper",
        label: "Try Craft Check",
        hint: "Click Craft on the right to inspect pacing & dialogue.",
        done: visitedHelper,
      },
    ];
  }, [scriptText, hasTitlePage, visitedHelper]);

  const task = tasks[activeIdx] ?? tasks[0];

  // Track real target control position (scrolls smoothly + resizes cleanly)
  useEffect(() => {
    if (!open || !task?.target) {
      setRect(null);
      return;
    }
    const measure = () => {
      const el = document.querySelector(`[data-draft-tour="${task.target}"]`) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setRect({
        top: r.top - 5,
        left: r.left - 5,
        width: r.width + 10,
        height: r.height + 10,
      });
    };
    const scrollToTarget = () => {
      const el = document.querySelector(`[data-draft-tour="${task.target}"]`) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: "instant" as ScrollBehavior, block: "center", inline: "nearest" });
      }
      measure();
    };
    const t = window.setTimeout(scrollToTarget, 60);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, task?.target]);

  // Animate strike-through on completion -> advance to next incomplete task
  useEffect(() => {
    if (!open) return;
    const current = tasks[activeIdx];
    if (!current || !current.done) return;

    setStrikingId(current.id);
    const timer = window.setTimeout(() => {
      setStrikingId(null);
      const nextIncomplete = tasks.findIndex((t, idx) => idx > activeIdx && !t.done);
      const anyIncomplete = tasks.findIndex((t) => !t.done);
      if (nextIncomplete !== -1) {
        setActiveIdx(nextIncomplete);
      } else if (anyIncomplete !== -1) {
        setActiveIdx(anyIncomplete);
      } else {
        try {
          window.localStorage.setItem(DRAFTROOM_TOUR_KEY(projectId), "1");
        } catch {
          // ignore
        }
        onClose();
      }
    }, 680);
    return () => window.clearTimeout(timer);
  }, [tasks, activeIdx, open, projectId, onClose]);

  if (!open) return null;

  const isStriking = strikingId === task.id;
  const doneCount = tasks.filter((t) => t.done).length;

  const handleSkip = () => {
    try {
      window.localStorage.setItem(DRAFTROOM_TOUR_KEY(projectId), "1");
    } catch {
      // ignore
    }
    onClose();
  };

  // Position card smartly right beside or below the highlighted control
  const cardStyle: React.CSSProperties = rect
    ? (() => {
        const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
        const vh = typeof window !== "undefined" ? window.innerHeight : 800;
        const cardW = 290;
        const cardH = 148;
        const fitsRight = rect.left + rect.width + 14 + cardW < vw - 12;
        const left = fitsRight
          ? rect.left + rect.width + 14
          : Math.max(12, Math.min(vw - cardW - 12, rect.left));
        const top = fitsRight
          ? Math.max(12, Math.min(vh - cardH - 12, rect.top))
          : rect.top + rect.height + 12 + cardH < vh - 12
            ? rect.top + rect.height + 12
            : Math.max(12, rect.top - cardH - 12);
        return { position: "fixed", top, left, width: cardW };
      })()
    : {};

  return createPortal(
    <>
      {/* Live Spotlight Ring (pointer-events-none so you can click & type right inside it!) */}
      {rect && (
        <div
          aria-hidden="true"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
          className="pointer-events-none fixed z-[80] rounded-lg border-2 border-[#E6B098] shadow-[0_0_0_3px_rgba(230,176,152,0.18),0_0_20px_rgba(230,176,152,0.45)] transition-all duration-300 ease-out"
        />
      )}

      <aside
        aria-label="DraftRoom Guided Task"
        style={rect ? cardStyle : undefined}
        className={`z-[81] rounded-lg border border-[#E6B098]/55 bg-[#161618]/96 p-3.5 text-[#F5F5F7] shadow-[0_14px_38px_rgba(0,0,0,0.72)] backdrop-blur-md transition-all duration-300 ease-out ${
          rect ? "fixed" : "fixed right-5 bottom-16 w-[290px]"
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#2C2C2E] pb-1.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-[#E6B098]">
            <Compass className="h-3 w-3" />
            Step {Math.min(tasks.length, activeIdx + 1)} / {tasks.length}
          </span>
          <button
            type="button"
            onClick={handleSkip}
            aria-label="Skip guide"
            className="rounded p-0.5 text-[#71717A] transition hover:text-[#F5F5F7]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-2.5 flex items-start gap-2">
          <CheckCircle2
            className={`mt-0.5 h-4 w-4 shrink-0 transition-all duration-300 ${
              isStriking || task.done ? "scale-110 text-[#E6B098]" : "text-[#52525B]"
            }`}
          />
          <div className="min-w-0">
            <div
              className={`text-[12.5px] font-semibold transition-all duration-300 ${
                isStriking || task.done
                  ? "text-[#A1A1AA] line-through decoration-[#E6B098] decoration-2"
                  : "text-[#F5F5F7]"
              }`}
            >
              {task.label}
            </div>
            <p className="mt-0.5 text-[10.5px] leading-snug text-[#A1A1AA]">{task.hint}</p>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-[#2C2C2E] pt-1.5 text-[9.5px]">
          <button
            type="button"
            onClick={handleSkip}
            className="text-[#A1A1AA] transition hover:text-[#F5F5F7]"
          >
            Skip · Alt+G later
          </button>
          <div className="flex items-center gap-1">
            {tasks.map((t, idx) => (
              <span
                key={t.id}
                className={`h-1 rounded-full transition-all duration-300 ${
                  idx === activeIdx
                    ? "w-4 bg-[#E6B098]"
                    : t.done
                      ? "w-1.5 bg-[#E6B098]/50"
                      : "w-1.5 bg-[#2C2C2E]"
                }`}
              />
            ))}
          </div>
          <span className="font-mono text-[#71717A]">{doneCount}/{tasks.length}</span>
        </div>
      </aside>
    </>,
    document.body
  );
}
