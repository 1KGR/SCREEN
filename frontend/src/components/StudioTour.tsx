import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";

interface TourStep {
  code: string;
  title: string;
  body: string;
  tip: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    code: "01",
    title: "Welcome to Dr.Screenplay",
    body: "A focused studio for screenwriters and directors—supporting English, Tamil, and Tanglish from raw idea to shooting-ready bound script.",
    tip: "Start in Guided Mode for a clean writing desk, then unlock Director Tools whenever you are ready.",
  },
  {
    code: "02",
    title: "Start Fresh, Import, or Forge",
    body: "Use the 3-Card Creation Dock at the top of the Production Hub to start a guided script, upload .pdf/.docx/.fdx/.txt, or expand a 1-paragraph idea with AI Story Forge.",
    tip: "Your imported scripts are auto-structured into scenes and characters for review before creating.",
  },
  {
    code: "03",
    title: "Folio · Director's Archive Desk",
    body: "Manage your Title Page, Logline, and Treatment inside stacked archival folders—and arrange scene notes freely on the draggable Director's Desk Pinboard.",
    tip: "Switch to SlateMarks & Annotations anytime to line shots and tag crew props.",
  },
  {
    code: "04",
    title: "DraftRoom · Guided Writing",
    body: "Write with WGA formatting, 1-click Zero-to-Scene Starters, live Scene/Cast navigator, Beat Sheet Templates, and a manual session timer.",
    tip: "Highlight any word in Visual Blocks to send Props, Wardrobe, Vehicles, or Stunts straight to SceneBreakdown.",
  },
  {
    code: "05",
    title: "Analyze, Direct & Bind",
    body: "Check real story-dependent pacing in StoryPulse, verify cast in WorldBook, and unlock OpticStage 3D, ShotDeck & Kit, and VaultBind 6-Part PDF exports (including Nolan Red stock).",
    tip: "Press Ctrl+K anywhere to jump instantly between modules or replay this tour anytime.",
  },
];

interface StudioTourProps {
  open: boolean;
  onClose: () => void;
}

export const STUDIO_TOUR_KEY = "dr_screenplay_tour_done_v1";

export const StudioTour: React.FC<StudioTourProps> = ({ open, onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;

  const step = TOUR_STEPS[stepIdx];
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  const complete = () => {
    try {
      window.localStorage.setItem(STUDIO_TOUR_KEY, "1");
    } catch {
      // ignore
    }
    setStepIdx(0);
    onClose();
  };

  return (
    <div
      onClick={complete}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="apple-rim w-full max-w-md rounded-2xl border border-[#2C3545] bg-[#0B0E13] p-6 text-[#F2EFE9] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#1C222B] pb-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#E5A93B]">
              Studio Tour · {step.code} / 0{TOUR_STEPS.length}
            </span>
          </div>
          <button
            type="button"
            onClick={complete}
            aria-label="Skip tour"
            className="rounded p-1 text-[#8E98A8] transition hover:text-[#F2EFE9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="py-5 space-y-3">
          <h3 className="font-cinema text-lg font-bold tracking-tight text-[#F2EFE9]">
            {step.title}
          </h3>
          <p className="text-xs leading-relaxed text-[#CBD5E1]">{step.body}</p>
          <div className="rounded-lg border border-[#1C222B] bg-[#06080B] px-3 py-2 text-[11px] text-[#45A29E]">
            Tip: {step.tip}
          </div>
        </div>

        {/* Step Progress Dots */}
        <div className="mb-4 flex items-center justify-center gap-1.5">
          {TOUR_STEPS.map((s, idx) => (
            <span
              key={s.code}
              className={`h-1.5 rounded-full transition-all duration-200 ${
                idx === stepIdx ? "w-5 bg-[#E5A93B]" : "w-1.5 bg-[#252D3A]"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-[#1C222B] pt-4 text-xs">
          <button
            type="button"
            onClick={complete}
            className="text-[#8E98A8] transition hover:text-[#F2EFE9]"
          >
            Skip Tour
          </button>
          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-md border border-[#1C222B] bg-[#06080B] px-3 py-1.5 text-[#CBD5E1] hover:border-[#2C3545]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) complete();
                else setStepIdx((i) => i + 1);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-[#E5A93B] px-4 py-1.5 font-semibold text-[#06080B] transition hover:brightness-105"
            >
              {isLast ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Start Writing
                </>
              ) : (
                <>
                  Next <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
