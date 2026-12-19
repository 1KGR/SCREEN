import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import { IdeaToScriptWizard, type WizardOutput } from "./IdeaToScriptWizard";

interface HeroLandingProps {
  logoSrc?: string;
  onStartGuided?: () => void;
  onCompleteWizard?: (result: WizardOutput) => void | Promise<void>;
  onStartBlank?: () => void;
  onReplayIntro?: () => void;
}

export const HeroLanding: React.FC<HeroLandingProps> = ({
  logoSrc = "/logo-dark.png",
  onStartGuided,
  onCompleteWizard,
  onStartBlank,
  onReplayIntro,
}) => {
  const [wizardOpen, setWizardOpen] = useState(false);
  return (
    <div className="fixed inset-0 z-40 flex min-h-screen flex-col justify-between overflow-y-auto bg-[#06080B] text-[#F2EFE9] selection:bg-[#E5A93B] selection:text-[#06080B]">
      {/* Minimal Top Navigation */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between border-b border-[#181D25] px-6 py-5">
        <div className="flex items-center gap-3">
          <img
            src={logoSrc}
            alt="Dr.Screenplay"
            className="h-7 w-auto rounded object-contain"
          />
          <span className="text-sm font-medium tracking-wide text-[#F2EFE9]">
            Dr.Screenplay
          </span>
        </div>

        <nav className="hidden items-center gap-8 text-xs text-[#8E98A8] md:flex">
          <span>Write</span>
          <span>Analyze</span>
          <span>Direct</span>
          {onReplayIntro && (
            <button
              type="button"
              onClick={onReplayIntro}
              className="text-xs text-[#8E98A8] transition hover:text-[#E5A93B]"
            >
              ▶ Intro
            </button>
          )}
        </nav>

        <button
          type="button"
          onClick={onStartBlank}
          className="text-xs font-medium text-[#E5A93B] transition hover:text-[#F2EFE9]"
        >
          Open Studio
        </button>
      </header>

      {/* Center Editorial Hero */}
      <main className="viewfinder-frame mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <img
          src={logoSrc}
          alt="Dr.Screenplay Logo"
          draggable={false}
          className="mb-10 h-28 w-auto select-none rounded-xl object-contain sm:h-36"
        />

        <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.24em] text-[#8E98A8]">
          Cinema Pre-Production Studio
        </p>

        <h1
          style={{ fontFamily: '"Fraunces", Georgia, serif' }}
          className="max-w-2xl text-4xl font-normal leading-[1.12] tracking-tight text-[#F2EFE9] sm:text-6xl"
        >
          Turn a raw story idea into a shooting script.
        </h1>

        <p className="mt-6 max-w-lg text-sm leading-relaxed text-[#8E98A8] sm:text-base">
          Write naturally in English, Tamil, or Tanglish. Structure scenes, highlight props for your crew, and export a studio-ready bound script—even on your first film.
        </p>

        {/* Clear Split CTA for Beginners & Pros */}
        <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row">
          <button
            type="button"
            onClick={() => {
              if (onCompleteWizard) {
                setWizardOpen(true);
              } else {
                onStartGuided?.();
              }
            }}
            className="inline-flex items-center gap-2.5 rounded-md bg-[#F2EFE9] px-6 py-3 text-sm font-medium text-[#06080B] transition hover:bg-[#E5A93B]"
          >
            Start With an Idea
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onStartBlank}
            className="rounded-md border border-[#232A35] px-6 py-3 text-sm font-medium text-[#C6CEDB] transition hover:border-[#8E98A8] hover:text-[#F2EFE9]"
          >
            Open Blank Script
          </button>
        </div>
      </main>

      {/* Quiet Editorial Footer Strip */}
      <footer className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 border-t border-[#181D25] px-6 py-6 text-left text-xs text-[#8E98A8] sm:grid-cols-3">
        <div>
          <div className="font-medium text-[#F2EFE9]">01 · Guided Writing</div>
          <p className="mt-1 text-[#667085]">
            Type dialogue naturally. Auto-formats action, characters, and scene headings.
          </p>
        </div>
        <div>
          <div className="font-medium text-[#F2EFE9]">02 · Highlight-to-Crew</div>
          <p className="mt-1 text-[#667085]">
            Color-tag props, wardrobe, and SFX straight on the page into live shoot lists.
          </p>
        </div>
        <div>
          <div className="font-medium text-[#F2EFE9]">03 · Bound Script Export</div>
          <p className="mt-1 text-[#667085]">
            Export .fountain, .fdx, and 6-part bound PDFs with studio revision paper stocks.
          </p>
        </div>
      </footer>

      {wizardOpen && (
        <IdeaToScriptWizard
          onCancel={() => setWizardOpen(false)}
          onComplete={(res) => {
            setWizardOpen(false);
            void onCompleteWizard?.(res);
          }}
        />
      )}
    </div>
  );
};

export default HeroLanding;
