import { useState } from "react";
import { Award, CheckCircle2, GraduationCap, Lightbulb, Sparkles, X } from "lucide-react";
import { usePetReaction } from "./DrScreenplayPetDock";

interface Lesson {
  id: string;
  title: string;
  rule: string;
  badDraft: string;
  starter: string;
  modelAnswer: string;
  evaluate: (text: string) => { score: number; feedback: string };
}

const LESSONS: Lesson[] = [
  {
    id: "slugline",
    title: "1. Master Sluglines (Where & When)",
    rule: "Every scene starts with INT. or EXT., the LOCATION, and DAY/NIGHT — never 'SC 1' alone or prose.",
    badDraft: "Scene 1: Dharun is waiting outside a tea shop in the morning rain.",
    starter: "",
    modelAnswer: "EXT. TEA STALL - MORNING\n\nRain hammers the tin roof. DHARUN (25) pulls his collar tight.",
    evaluate: (txt) => {
      const s = txt.trim();
      const hasIE = /^(INT\.?|EXT\.?|INT\.?\/EXT\.?|I\/E\.?)\s+/im.test(s);
      const hasTod = /\b(DAY|NIGHT|MORNING|EVENING|DAWN|DUSK|CONTINUOUS)\b/i.test(s);
      const hasAction = s.split("\n").filter((l) => l.trim()).length >= 2;
      let score = 20;
      if (hasIE) score += 35;
      if (hasTod) score += 25;
      if (hasAction) score += 20;
      const feedback =
        score >= 85
          ? "Crisp! Camera knows exact interior/exterior, location, and time of day."
          : !hasIE
            ? "Start the first line with INT. or EXT. (e.g. EXT. TEA STALL - MORNING)."
            : !hasTod
              ? "Add time of day after a hyphen (- DAY, - NIGHT, - MORNING)."
              : "Add 1 short visual action line below the slugline.";
      return { score, feedback };
    },
  },
  {
    id: "show-dont-tell",
    title: "2. Show, Don't Tell (Filmable Action)",
    rule: "Cameras cannot film thoughts ('feels angry', 'remembers'). Replace feelings with visible behavior & sound.",
    badDraft: "Vikram feels angry about his brother and decides to never forgive him.",
    starter: "INT. HARBOUR CABIN - NIGHT\n\n",
    modelAnswer:
      "INT. HARBOUR CABIN - NIGHT\n\nVIKRAM slams his brass lighter onto the table. His thumb trembles as he sweeps his brother's framed photo face-down.",
    evaluate: (txt) => {
      const s = txt.trim();
      const hasForbidden = /\b(feels?|decides?|remembers?|realizes?|thinks?|hates?)\b/i.test(s);
      const hasWords = s.split(/\s+/).length >= 12;
      let score = 40;
      if (!hasForbidden) score += 35;
      if (hasWords) score += 25;
      const feedback = hasForbidden
        ? "Still telling! Remove words like 'feels / decides / remembers' and show a hand, prop, or glance instead."
        : !hasWords
          ? "Give the actor 1–2 concrete physical actions the camera can capture."
          : "Great visual writing — zero unfilmable thoughts!";
      return { score, feedback };
    },
  },
  {
    id: "subtext",
    title: "3. Subtext Over Exposition (EN / Tanglish)",
    rule: "Format Character Cue in ALL CAPS on its own line. Let characters dodge the real topic instead of explaining it.",
    badDraft: 'NIKITHA: "Dharun, I am angry because Murugan is watching us so leave right now."',
    starter: "NIKITHA\n",
    modelAnswer: "NIKITHA\n(glancing toward the pillar)\nTea aari pochu, Dharun. Veetuku po.",
    evaluate: (txt) => {
      const lines = txt.trim().split("\n").map((l) => l.trim()).filter(Boolean);
      const hasCue = lines.some((l) => /^[A-Z][A-Z0-9\s.'()-]{1,24}$/.test(l) && !l.includes(":"));
      const hasColon = txt.includes(":");
      const hasSpoken = lines.length >= 2;
      let score = 25;
      if (hasCue) score += 35;
      if (!hasColon) score += 20;
      if (hasSpoken) score += 20;
      const feedback = hasColon
        ? "Avoid 'NAME: dialogue'. Put CHARACTER NAME in ALL CAPS on its own line, then the spoken line below."
        : !hasCue
          ? "Put the speaker's name in ALL CAPS on line 1 (e.g. NIKITHA)."
          : !hasSpoken
            ? "Add the spoken dialogue line directly underneath the character name."
            : "Clean WGA cue & natural subtext!";
      return { score, feedback };
    },
  },
  {
    id: "scene-turn",
    title: "4. Scene Hook & Turn",
    rule: "Never end a scene flatly. Leave the audience with a tick, a doorway glance, or a new question.",
    badDraft: "They finished talking and walked home.",
    starter: "EXT. TEMPLE STEPS - DUSK\n\n",
    modelAnswer:
      "EXT. TEMPLE STEPS - DUSK\n\nNikitha walks away into the festival crowd. Dharun bends to pick up what she dropped — a torn train ticket dated tomorrow.",
    evaluate: (txt) => {
      const words = txt.trim().split(/\s+/).filter(Boolean).length;
      const score = words >= 18 ? 90 : words >= 10 ? 70 : 40;
      const feedback =
        score >= 90
          ? "Strong visual exit! Gives the next scene forward momentum."
          : "Add a crisp final visual beat or prop reveal so the reader wants the next scene.";
      return { score, feedback };
    },
  },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ScreenplayAcademyModal({ open, onClose }: Props) {
  const { triggerReaction } = usePetReaction();
  const [lessonIdx, setLessonIdx] = useState(0);
  const [draft, setDraft] = useState(LESSONS[0].starter);
  const [result, setResult] = useState<{ score: number; feedback: string } | null>(null);
  const [showModel, setShowModel] = useState(false);
  const [completed, setCompleted] = useState<string[]>([]);

  if (!open) return null;

  const lesson = LESSONS[lessonIdx];

  function selectLesson(idx: number) {
    setLessonIdx(idx);
    setDraft(LESSONS[idx].starter);
    setResult(null);
    setShowModel(false);
  }

  function handleCheck() {
    const res = lesson.evaluate(draft);
    setResult(res);
    if (res.score >= 80 && !completed.includes(lesson.id)) {
      setCompleted((prev) => [...prev, lesson.id]);
      triggerReaction("celebrate", `Lesson "${lesson.title}" passed (${res.score}/100)! +25 XP`, 2400);
    } else if (res.score >= 80) {
      triggerReaction("celebrate", `Great fix (${res.score}/100)!`, 1800);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-[var(--accent-gold)]" />
            <div>
              <h3 className="text-sm font-bold">Dr.Screenplay Film-School Academy</h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Learn screenwriting by fixing real weak beats ({completed.length}/{LESSONS.length} passed)
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Academy">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {LESSONS.map((l, idx) => {
            const done = completed.includes(l.id);
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => selectLesson(idx)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                  idx === lessonIdx
                    ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                }`}
              >
                {done && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                {l.title}
              </button>
            );
          })}
        </div>

        <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--accent-teal)]">
            <Lightbulb className="h-3.5 w-3.5" /> Craft Rule: {lesson.rule}
          </div>
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
            <strong>Fix this weak draft:</strong> {lesson.badDraft}
          </div>
        </div>

        <textarea
          rows={5}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Rewrite the scene in proper screenplay format here..."
          className="font-screenplay w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-xs focus:border-[var(--accent-gold)] focus:outline-none"
        />

        {result && (
          <div
            className={`flex items-start justify-between gap-3 rounded-xl border px-3 py-2.5 text-xs ${
              result.score >= 80
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                : "border-[var(--accent-gold)]/40 bg-[var(--accent-gold)]/10 text-[var(--text-primary)]"
            }`}
          >
            <div>
              <strong className="inline-flex items-center gap-1">
                <Award className="h-3.5 w-3.5" /> Score: {result.score}/100
              </strong>
              <p className="mt-0.5 text-[11px] opacity-90">{result.feedback}</p>
            </div>
          </div>
        )}

        {showModel && (
          <pre className="font-screenplay whitespace-pre-wrap rounded-xl border border-[var(--accent-teal)]/35 bg-[var(--bg-canvas)] p-3 text-[11px] text-[var(--accent-teal)]">
            {lesson.modelAnswer}
          </pre>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowModel((v) => !v)}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {showModel ? "Hide Example Answer" : "Show Example Answer"}
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCheck}
              className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold"
            >
              <Sparkles className="h-3.5 w-3.5" /> Check My Scene
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
