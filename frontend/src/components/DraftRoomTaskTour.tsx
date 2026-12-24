import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Circle, Compass, X } from "lucide-react";

interface DraftRoomTaskTourProps {
  projectId: number;
  scriptText: string;
  hasTitlePage: boolean;
  visitedHelper: boolean;
  open: boolean;
  onClose: () => void;
}

export const DRAFTROOM_TOUR_KEY = (projectId: number) =>
  `dr_screenplay_draft_tour_done_v1:${projectId}`;

export function DraftRoomTaskTour({
  projectId,
  scriptText,
  hasTitlePage,
  visitedHelper,
  open,
  onClose,
}: DraftRoomTaskTourProps) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (open) setDismissed(false);
  }, [open]);

  const tasks = useMemo(() => {
    const lines = scriptText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    const hasScene = lines.some((l) => /^(?:\d+\s+)?(?:INT\.?\/EXT\.?|I\/E\.?|INT\.?|EXT\.?)\b/i.test(l));
    const hasAction = lines.some(
      (l) =>
        l.length >= 16 &&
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
        !/^(?:INT\.?|EXT\.?|I\/E\.?|CUT TO:|SMASH CUT TO:|DISSOLVE TO:|MATCH CUT TO:|TITLE:|AUTHOR:|CREDIT:)\b/.test(l)
    );
    const hasTone = lines.some((l) => /^\([^)]{2,40}\)$/.test(l));
    const hasDialogue = hasChar && lines.length >= 4;

    return [
      { id: "title", label: "Add Title Page", hint: "Click '+ Title Page' above the sheet", done: hasTitlePage || /^Title:/im.test(scriptText) },
      { id: "scene", label: "Write Scene Heading", hint: "Start with INT. or EXT. LOCATION - DAY/NIGHT", done: hasScene },
      { id: "action", label: "Write Visual Action", hint: "Describe what the camera sees in present tense", done: hasAction },
      {
        id: "dialogue",
        label: "Character · Tone · Dialogue",
        hint: "ALL-CAPS NAME, optional (tone), spoken line",
        done: hasChar && (hasTone || hasDialogue),
      },
      { id: "helper", label: "Try Craft Check or AI Director", hint: "Click Craft or AI Director on the top bar", done: visitedHelper },
    ];
  }, [scriptText, hasTitlePage, visitedHelper]);

  const doneCount = tasks.filter((t) => t.done).length;
  const allDone = doneCount === tasks.length;

  useEffect(() => {
    if (!allDone) return;
    try {
      window.localStorage.setItem(DRAFTROOM_TOUR_KEY(projectId), "1");
    } catch {
      // ignore
    }
  }, [allDone, projectId]);

  if (!open || dismissed) return null;

  const handleSkip = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DRAFTROOM_TOUR_KEY(projectId), "1");
    } catch {
      // ignore
    }
    onClose();
  };

  return (
    <aside
      aria-label="DraftRoom Guided Task Tour"
      className="fixed right-4 bottom-16 z-40 w-[290px] max-w-[calc(100vw-2rem)] rounded-xl border border-[#FDB833]/45 bg-[#161618]/96 p-3.5 text-[#F5F5F7] shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-[#2C2C2E] pb-2">
        <div className="flex items-center gap-1.5">
          <Compass className="h-3.5 w-3.5 text-[#FDB833]" />
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#FDB833]">
            DraftRoom Tour · {doneCount}/{tasks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={handleSkip}
          aria-label="Skip DraftRoom tour"
          className="rounded p-0.5 text-[#71717A] transition hover:text-[#F5F5F7]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#0A0A0A]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#B87D14] via-[#FDB833] to-[#FFE19C] transition-all duration-300"
          style={{ width: `${Math.round((doneCount / tasks.length) * 100)}%` }}
        />
      </div>

      <ul className="mt-2.5 space-y-1.5">
        {tasks.map((task) => (
          <li
            key={task.id}
            className={`flex items-start gap-2 rounded-lg border px-2 py-1.5 text-[11px] transition ${
              task.done
                ? "border-[#FDB833]/30 bg-[#FDB833]/8 text-[#A1A1AA]"
                : "border-[#2C2C2E] bg-[#0A0A0A] text-[#F5F5F7]"
            }`}
          >
            {task.done ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FDB833]" />
            ) : (
              <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#52525B]" />
            )}
            <div className="min-w-0">
              <div className={`font-semibold ${task.done ? "line-through opacity-75" : ""}`}>
                {task.label}
              </div>
              {!task.done && (
                <div className="text-[10px] leading-snug text-[#A1A1AA]">{task.hint}</div>
              )}
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-2.5 flex items-center justify-between border-t border-[#2C2C2E] pt-2 text-[10.5px]">
        <button
          type="button"
          onClick={handleSkip}
          className="text-[#A1A1AA] transition hover:text-[#F5F5F7]"
        >
          {allDone ? "Close" : "Skip"}
        </button>
        {allDone && (
          <span className="font-mono text-[10px] font-bold text-[#FDB833]">
            All Tasks Done!
          </span>
        )}
      </div>
    </aside>
  );
}
