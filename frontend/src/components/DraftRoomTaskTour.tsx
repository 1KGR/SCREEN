import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Compass, X } from "lucide-react";

interface DraftRoomTaskTourProps {
  projectId: number;
  scriptText: string;
  hasTitlePage: boolean;
  visitedHelper: boolean;
  open: boolean;
  onClose: () => void;
}

export const DRAFTROOM_TOUR_KEY = (projectId: number) =>
  `dr_screenplay_draft_tour_done_v2:${projectId}`;

/**
 * 1-by-1 DraftRoom Guided Task Tour.
 * Shows only the CURRENT task (compact card near bottom-right),
 * animates a strike-through when completed, then advances cleanly to the next task.
 * Re-open anytime with Alt+G or from Studio Controls.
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
        label: "Add Title Page",
        hint: "Click '+ Title Page' above the sheet to add Title, Writer & Director.",
        done: hasTitlePage || /^Title:/im.test(scriptText),
      },
      {
        id: "scene",
        label: "Write Scene Heading",
        hint: "Use the left ADD SCENE builder (INT./EXT. → Location → DAY/NIGHT).",
        done: hasScene,
      },
      {
        id: "action",
        label: "Write Visual Action",
        hint: "Describe what the camera sees right now in present tense.",
        done: hasAction,
      },
      {
        id: "dialogue",
        label: "Character · Tone · Dialogue",
        hint: "Type ALL-CAPS NAME, optional (tone), and the spoken line.",
        done: hasChar && (hasTone || hasDialogue),
      },
      {
        id: "helper",
        label: "Try Craft or AI Director",
        hint: "Click Craft, Director, or Quick on the top DraftRoom row.",
        done: visitedHelper,
      },
    ];
  }, [scriptText, hasTitlePage, visitedHelper]);

  // Animate strike-through when the current task flips to done, then move to the next incomplete task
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

  const task = tasks[activeIdx] ?? tasks[0];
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

  return (
    <aside
      aria-label="DraftRoom Guided Task"
      className="fixed right-5 bottom-16 z-40 w-[310px] max-w-[calc(100vw-2.5rem)] rounded-xl border border-[#FDB833]/50 bg-[#161618]/96 p-4 text-[#F5F5F7] shadow-[0_16px_42px_rgba(0,0,0,0.7)] backdrop-blur-md transition-all duration-300"
    >
      <div className="flex items-center justify-between border-b border-[#2C2C2E] pb-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FDB833]">
          <Compass className="h-3.5 w-3.5" />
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

      <div className="mt-3 flex items-start gap-2.5">
        <CheckCircle2
          className={`mt-0.5 h-4 w-4 shrink-0 transition-all duration-300 ${
            isStriking || task.done
              ? "scale-110 text-[#FDB833]"
              : "text-[#52525B]"
          }`}
        />
        <div className="min-w-0">
          <div
            className={`text-[13px] font-semibold transition-all duration-300 ${
              isStriking || task.done
                ? "text-[#A1A1AA] line-through decoration-[#FDB833] decoration-2"
                : "text-[#F5F5F7]"
            }`}
          >
            {task.label}
          </div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[#A1A1AA]">
            {task.hint}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#2C2C2E] pt-2 text-[10px]">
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
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === activeIdx
                  ? "w-4 bg-[#FDB833]"
                  : t.done
                    ? "w-1.5 bg-[#FDB833]/50"
                    : "w-1.5 bg-[#2C2C2E]"
              }`}
            />
          ))}
        </div>
        <span className="font-mono text-[#71717A]">{doneCount}/{tasks.length}</span>
      </div>
    </aside>
  );
}
