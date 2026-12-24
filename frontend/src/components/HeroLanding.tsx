import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, Layers, ShieldCheck } from 'lucide-react';
import { IdeaToScriptWizard, type WizardOutput } from './IdeaToScriptWizard';

interface HeroLandingProps {
  logoSrc?: string;
  onStartGuided?: () => void;
  onStartBlank?: () => void;
  onUploadExisting?: () => void;
  onCompleteWizard?: (result: WizardOutput) => void | Promise<void>;
  onReplayIntro?: () => void;
}

export const HeroLanding: React.FC<HeroLandingProps> = ({
  logoSrc = '/logo-dark.png',
  onStartGuided,
  onStartBlank,
  onUploadExisting,
  onCompleteWizard,
}) => {
  const [wizardOpen, setWizardOpen] = useState(false);

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between overflow-y-auto bg-[#06080B] text-[#F2EFE9] selection:bg-[#E5A93B] selection:text-[#06080B]">
      {/* Corporate Studio Top Bar */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between border-b border-[#181D25] px-6 py-4">
        <div className="flex items-center gap-3">
          <img
            src={logoSrc}
            alt="Dr.Screenplay"
            className="h-7 w-auto object-contain"
          />
          <span className="text-sm font-semibold tracking-tight text-[#F2EFE9]">
            Dr.Screenplay
          </span>
          <span className="hidden rounded border border-[#1C222B] bg-[#0C0F14] px-2 py-0.5 font-mono text-[10px] text-[#8E98A8] sm:inline-block">
            STUDIO SUITE
          </span>
        </div>

        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => {
              if (onUploadExisting) {
                onUploadExisting();
              } else {
                onStartBlank?.();
              }
            }}
            className="hidden text-xs font-medium text-[#8E98A8] transition hover:text-[#F2EFE9] sm:inline-block"
          >
            Import Script
          </button>
          <button
            type="button"
            onClick={onStartBlank}
            className="rounded-md bg-[#F2EFE9] px-4 py-1.5 text-xs font-semibold text-[#06080B] transition hover:bg-[#E5A93B]"
          >
            Enter Production Hub
          </button>
        </div>
      </header>

      {/* Single Clean Corporate Hero */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-start justify-center px-6 py-14">
        <div className="mb-5 inline-flex items-center gap-2 rounded-md border border-[#2C2C2E] bg-[#161618] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-[#FDB833]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Screenwriting · Breakdown · 3D Pre-Vis
        </div>

        <h1 className="font-hero-headline max-w-3xl text-4xl text-[#F2EFE9] sm:text-5xl lg:text-[3.5rem]">
          From first treatment to shooting script, in one unified studio.
        </h1>

        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-[#8E98A8] sm:text-base">
          Dr.Screenplay combines WGA-standard formatting in English, Tamil, and Tanglish with automated crew breakdowns, 3D camera blocking, and 6-part bound PDF production exports.
        </p>

        {/* Primary Corporate Actions */}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStartBlank}
            className="inline-flex items-center gap-2 rounded-md bg-[#E5A93B] px-5 py-2.5 text-sm font-semibold text-[#06080B] transition hover:brightness-110"
          >
            Open Production Hub
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (onCompleteWizard) {
                setWizardOpen(true);
              } else {
                onStartGuided?.();
              }
            }}
            className="rounded-md border border-[#232A35] bg-[#0C0F14] px-5 py-2.5 text-sm font-medium text-[#F2EFE9] transition hover:border-[#E5A93B]"
          >
            Start With an Idea
          </button>

          {onUploadExisting && (
            <button
              type="button"
              onClick={onUploadExisting}
              className="rounded-md border border-[#2C2C2E] px-5 py-2.5 text-sm font-medium text-[#A1A1AA] transition hover:border-[#FDB833] hover:text-[#F5F5F7]"
            >
              Upload Existing Script
            </button>
          )}
        </div>

        {/* Clean Architectural Feature Grid */}
        <div className="mt-14 grid w-full grid-cols-1 gap-4 border-t border-[#181D25] pt-8 sm:grid-cols-3">
          <div className="rounded-lg border border-[#1C222B] bg-[#0C0F14] p-5">
            <FileText className="h-4 w-4 text-[#E5A93B]" />
            <h2 className="mt-3 text-sm font-semibold text-[#F2EFE9]">
              WGA &amp; Multi-Language Drafting
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#8E98A8]">
              Write in Visual Blocks or Fountain with Action, Dialogue, V.O., Montage, and Song cues preserved across revisions.
            </p>
          </div>

          <div className="rounded-lg border border-[#1C222B] bg-[#0C0F14] p-5">
            <Layers className="h-4 w-4 text-[#FDB833]" />
            <h2 className="mt-3 text-sm font-semibold text-[#F2EFE9]">
              Pre-Production &amp; 3D Optics
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#8E98A8]">
              Extract cast and props into WorldBook, map 1/8th-page stripboards, and preview 24–85mm framing in OpticStage 3D.
            </p>
          </div>

          <div className="rounded-lg border border-[#1C222B] bg-[#0C0F14] p-5">
            <ShieldCheck className="h-4 w-4 text-[#E5A93B]" />
            <h2 className="mt-3 text-sm font-semibold text-[#F2EFE9]">
              VaultBind &amp; Authorship Seals
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#8E98A8]">
              Export .fountain, .fdx, or watermarked 6-part bound PDFs on Studio White, Blue, Pink, and Nolan Red stocks.
            </p>
          </div>
        </div>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl items-center justify-between border-t border-[#181D25] px-6 py-4 text-[11px] text-[#667085]">
        <span>Dr.Screenplay · Cinema Writing &amp; Pre-Production Suite</span>
        <span>English · Tamil · Tanglish</span>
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
