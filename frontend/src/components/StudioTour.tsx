import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";

interface TourStep {
  code: string;
  target?: string; // CSS data-tour attribute value; omit for centered welcome
  title: string;
  body: string;
  tip: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    code: "01",
    title: "Welcome to Dr.Screenplay",
    body: "A focused studio for screenwriters and directors—built for English, Tamil, and Tanglish from raw idea to shooting-ready bound script.",
    tip: "Follow this quick interactive tour—it moves straight to each real control.",
  },
  {
    code: "02",
    target: "dock-fresh",
    title: "Start Fresh (Guided Mode)",
    body: "Never written a screenplay? Click here to start clean with 1-click WGA scene starters, Beat Sheet templates, and inline coaching.",
    tip: "Switch to Director Mode anytime once you are comfortable.",
  },
  {
    code: "03",
    target: "dock-upload",
    title: "Upload Script or Story",
    body: "Drop any .pdf, .docx, .fdx, .fountain, or .txt file. Dr.Screenplay parses scenes, dialogue, and cast for review before creating the project.",
    tip: "Supports mixed English, Tamil, and Tanglish treatments.",
  },
  {
    code: "04",
    target: "dock-forge",
    title: "AI Story Forge",
    body: "Have just a 1-paragraph idea? Forge it into a structured scene breakdown and starter screenplay automatically.",
    tip: "Works offline with Ollama or with your Gemini API key.",
  },
  {
    code: "05",
    target: "hub-gamification",
    title: "XP, Streaks & Studio Customizer",
    body: "Track real writing momentum, Weekly Reel Sprint, Streak Shields, accent colors, and toggle between Guided Mode and Director Mode.",
    tip: "Your XP and Daily Goal stay synced across the entire studio.",
  },
  {
    code: "06",
    target: "hub-slates",
    title: "Your Production Slates & Folders",
    body: "Open any film here to enter Folio (Director's Desk Pinboard), DraftRoom, StoryPulse, WorldBook, OpticStage 3D, and VaultBind PDF export.",
    tip: "Try the Grid / Slate List / Desk Folders view switcher above your projects.",
  },
];

const STUDIO_STEPS: TourStep[] = [
  {
    code: "01",
    title: "Inside Your Production Studio",
    body: "Everything for your active film lives right here—from archival dossiers and guided drafting to pacing analytics and 3D camera blocking.",
    tip: "Follow the spotlight down the left rail to learn each studio tool.",
  },
  {
    code: "02",
    target: "rail-scriptation",
    title: "Folio · Director's Archive Desk",
    body: "Edit your Title Page, Logline & Treatment inside stacked archival folders, arrange cards on the Draggable Pinboard, or switch to SlateMarks & Annotations.",
    tip: "Try dragging & overlapping cards inside 03 Director's Desk Pinboard.",
  },
  {
    code: "03",
    target: "rail-writer",
    title: "DraftRoom · Guided Writing",
    body: "Write clean WGA-formatted scripts with the Left Scene/Cast Navigator, Beat Sheet Templates, 1-click Zero-to-Scene Starters, and manual session timer.",
    tip: "Highlight any word in Visual Blocks to send props or costumes straight to Breakdown.",
  },
  {
    code: "04",
    target: "rail-proofscript",
    title: "StoryPulse · Natural Pacing",
    body: "Inspect your story-dependent tension arc, real runtime estimate, flat spots, and run a multi-voice browser Table-Read.",
    tip: "Click any beat dot on the curve to inspect that scene's exact stats.",
  },
  {
    code: "05",
    target: "rail-bible",
    title: "WorldBook · Cast & Continuity",
    body: "Track OCR-normalized speaking characters, objectives, top-cast relationship graphs, and continuity props across every scene.",
    tip: "Camera cues like WIDE or POV are automatically filtered out.",
  },
  {
    code: "06",
    target: "rail-unlock",
    title: "Unlock Director Tools",
    body: "Ready for production? Toggle Director Mode to reveal DraftLedger (SHA-256 Seal), Report File, OpticStage 3D, ShotDeck & Kit, SlateMarks, and VaultBind PDF.",
    tip: "Switch back to Guided Mode anytime for a calmer writing workspace.",
  },
];

interface StudioTourProps {
  open: boolean;
  onClose: () => void;
  mode?: "hub" | "studio";
}

export const STUDIO_TOUR_KEY = "dr_screenplay_tour_done_v2";
export const IN_STUDIO_TOUR_KEY = "dr_screenplay_in_studio_tour_v1";

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const StudioTour: React.FC<StudioTourProps> = ({ open, onClose, mode = "hub" }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<TargetRect | null>(null);

  const steps = mode === "studio" ? STUDIO_STEPS : TOUR_STEPS;
  const storageKey = mode === "studio" ? IN_STUDIO_TOUR_KEY : STUDIO_TOUR_KEY;
  const step = steps[stepIdx] ?? steps[0];
  const isLast = stepIdx === steps.length - 1;

  useEffect(() => {
    if (!open) return;
    if (!step.target) {
      setRect(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(`[data-tour="${step.target}"]`) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const r = el.getBoundingClientRect();
      setRect({
        top: r.top - 6,
        left: r.left - 6,
        width: r.width + 12,
        height: r.height + 12,
      });
    };

    const t = window.setTimeout(measure, 120);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, step.target]);

  if (!open) return null;

  const complete = () => {
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // ignore
    }
    setStepIdx(0);
    setRect(null);
    onClose();
  };

  // Compute smart tooltip position right beside/below the highlighted element
  const tooltipStyle: React.CSSProperties = rect
    ? (() => {
        const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
        const vh = typeof window !== "undefined" ? window.innerHeight : 800;
        const cardW = 360;
        const cardH = 220;
        const spaceBelow = vh - (rect.top + rect.height);
        const top =
          spaceBelow >= cardH + 18
            ? rect.top + rect.height + 14
            : Math.max(16, rect.top - cardH - 14);
        const left = Math.max(16, Math.min(vw - cardW - 16, rect.left));
        return { position: "fixed", top, left, width: Math.min(cardW, vw - 32) };
      })()
    : {};

  return (
    <div className="fixed inset-0 z-[95] pointer-events-auto">
      {/* Calm dimming layer (clicking outside skips tour) */}
      <div
        onClick={complete}
        className="fixed inset-0 bg-black/60 backdrop-blur-[1px] transition-opacity duration-300"
      />

      {/* Live Spotlight Ring gliding to each real element */}
      {rect && (
        <div
          aria-hidden="true"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
          className="pointer-events-none fixed z-[96] rounded-xl border-2 border-[#E5A93B] shadow-[0_0_0_9999px_rgba(0,0,0,0.52),0_0_24px_rgba(229,169,59,0.45)] transition-all duration-300 ease-out"
        />
      )}

      {/* Transformable Guided Card */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={rect ? tooltipStyle : undefined}
        className={`apple-rim z-[97] rounded-2xl border border-[#E5A93B]/60 bg-[var(--bg-surface)] p-5 text-[#F2EFE9] shadow-2xl transition-all duration-300 ease-out ${
          rect
            ? "fixed"
            : "fixed left-1/2 top-1/2 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2"
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#E5A93B]">
            Guided Tour · {step.code} / 0{steps.length}
          </span>
          <button
            type="button"
            onClick={complete}
            aria-label="Skip tour"
            className="rounded p-1 text-[#8E98A8] transition hover:text-[#F2EFE9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="py-3.5 space-y-2">
          <h3 className="font-cinema text-base font-bold tracking-tight text-[#F2EFE9]">
            {step.title}
          </h3>
          <p className="text-xs leading-relaxed text-[#CBD5E1]">{step.body}</p>
          <p className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] text-[#45A29E]">
            {step.tip}
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-3 text-xs">
          <button
            type="button"
            onClick={complete}
            className="text-[#8E98A8] transition hover:text-[#F2EFE9]"
          >
            Skip
          </button>
          <div className="flex items-center gap-1.5">
            {steps.map((s, idx) => (
              <span
                key={s.code}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === stepIdx ? "w-4 bg-[#E5A93B]" : "w-1.5 bg-[#252D3A]"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[#CBD5E1] hover:border-[#2C3545]"
              >
                <ArrowLeft className="h-3 w-3" /> Back
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) complete();
                else setStepIdx((i) => i + 1);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-[#E5A93B] px-3 py-1 font-semibold text-[#06080B] transition hover:brightness-105"
            >
              {isLast ? (
                <>
                  <Check className="h-3 w-3" /> Done
                </>
              ) : (
                <>
                  Next <ArrowRight className="h-3 w-3" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
