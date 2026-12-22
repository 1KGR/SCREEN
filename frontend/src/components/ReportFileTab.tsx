import React, { useMemo } from 'react';
import { FileText, Printer } from 'lucide-react';
import type { DraftBlock } from '../studio/scriptCraftEngine';
import { analyzeStoryStructuresAndCritic } from '../studio/scriptCraftEngine';
import { buildStoryPulseMetrics } from '../studio/storyPulseEngine';
import { buildWorldBookCharacters } from '../studio/worldBookEngine';
import { evaluateScriptAcrossStructures } from '../studio/narrativeStructureLab';
import { CodeFirstDoctorPanel } from './CodeFirstDoctorPanel';

interface ReportFileTabProps {
  title: string;
  writer: string;
  genre: string;
  logline: string;
  blocks: DraftBlock[];
}

export const ReportFileTab: React.FC<ReportFileTabProps> = ({
  title,
  writer,
  genre,
  logline,
  blocks,
}) => {
  const critic = useMemo(() => analyzeStoryStructuresAndCritic(blocks), [blocks]);
  const pulse = useMemo(() => buildStoryPulseMetrics(blocks), [blocks]);
  const characters = useMemo(() => buildWorldBookCharacters(blocks), [blocks]);
  const structures = useMemo(() => evaluateScriptAcrossStructures(blocks), [blocks]);

  const topStructure = structures[0];
  const compositeScore = Math.round(
    (critic.audienceHookScore + critic.craftScore + (topStructure?.score ?? 60)) / 3
  );

  const studioGrade: 'RECOMMEND' | 'CONSIDER' | 'DEVELOP' =
    compositeScore >= 80 ? 'RECOMMEND' : compositeScore >= 62 ? 'CONSIDER' : 'DEVELOP';

  const handlePrintCoverage = () => {
    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${title} — Studio Script Coverage</title>
<style>
  @page { size: letter portrait; margin: 0.7in; }
  body { font-family: "IBM Plex Sans", Arial, sans-serif; color: #111; line-height: 1.45; font-size: 10.5pt; }
  .top { display: flex; justify-content: space-between; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 16px; }
  .grade { font-family: monospace; font-size: 14pt; font-weight: 700; border: 2px solid #111; padding: 4px 10px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 14px 0; }
  .box { border: 1px solid #ccc; padding: 8px; }
  .box small { display: block; color: #555; font-size: 8pt; text-transform: uppercase; }
  .box strong { font-family: monospace; font-size: 13pt; }
  h3 { font-size: 10pt; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1px solid #ddd; padding-bottom: 4px; margin-top: 18px; }
  ul { margin: 6px 0; padding-left: 18px; }
</style>
</head>
<body>
  <div class="top">
    <div>
      <div style="font-size:8.5pt;letter-spacing:0.14em;color:#555;">DR.SCREENPLAY · STUDIO COVERAGE REPORT</div>
      <h1 style="margin:4px 0 2px;font-size:18pt;">${title.toUpperCase()}</h1>
      <div style="font-size:9.5pt;color:#444;">By ${writer} · ${genre} · ${new Date().toISOString().slice(0, 10)}</div>
    </div>
    <div style="text-align:right;">
      <div class="grade">${studioGrade}</div>
      <div style="font-family:monospace;font-size:9pt;margin-top:4px;">SCORE: ${compositeScore}/100</div>
    </div>
  </div>

  <p><strong>LOGLINE:</strong> ${logline || '—'}</p>

  <div class="grid">
    <div class="box"><small>Est. Runtime</small><strong>~${pulse.totalMinutes} min</strong></div>
    <div class="box"><small>Scenes</small><strong>${pulse.points.length}</strong></div>
    <div class="box"><small>Speaking Cast</small><strong>${characters.length}</strong></div>
    <div class="box"><small>Best Structure</small><strong>${topStructure?.score ?? 0}/100</strong></div>
  </div>

  <h3>Cine Critic Verdict</h3>
  <p>${critic.overallVerdict}</p>

  <h3>Strengths</h3>
  <ul>${critic.strongSpots.map((s) => `<li>${s}</li>`).join('')}</ul>

  <h3>Development Notes</h3>
  <ul>${critic.weakSpots.map((w) => `<li>${w}</li>`).join('')}</ul>

  <h3>Structure Fit (${topStructure?.name ?? 'Linear'})</h3>
  <p>${topStructure?.directorSuggestion ?? ''}</p>
</body>
</html>`;

    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      window.setTimeout(() => win.print(), 250);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] p-6 text-[#F5F5F7] space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2C2E] pb-4">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-[#FDB833]">
            Report File · Executive Script Coverage
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#F5F5F7]">
            {title} — Producer Dossier
          </h2>
        </div>

        <button
          type="button"
          onClick={handlePrintCoverage}
          className="inline-flex items-center gap-2 rounded-md bg-[#FDB833] px-4 py-2 text-xs font-semibold text-[#0A0A0A] hover:brightness-110"
        >
          <Printer className="h-3.5 w-3.5" /> Print / Save Coverage PDF
        </button>
      </header>

      {/* Studio Grade Banner */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#2C2C2E] bg-[#161618] p-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 font-hud text-[11px] text-[#D4D4D8]">
            <FileText className="h-3.5 w-3.5" /> COMPOSITE COVERAGE SCORE
          </div>
          <p className="max-w-2xl text-sm text-[#CBD5E1]">{critic.overallVerdict}</p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="font-hud text-3xl font-bold text-[#FDB833]">{compositeScore}</div>
            <div className="font-hud text-[10px] text-[#8E98A8]">OUT OF 100</div>
          </div>
          <span
            className={`rounded-md border px-3.5 py-2 font-hud text-xs font-bold tracking-wider ${
              studioGrade === 'RECOMMEND'
                ? 'border-[#D4D4D8] bg-[#D4D4D8]/15 text-[#D4D4D8]'
                : studioGrade === 'CONSIDER'
                ? 'border-[#FDB833] bg-[#FDB833]/15 text-[#FDB833]'
                : 'border-[#E05A4F] bg-[#E05A4F]/15 text-[#E05A4F]'
            }`}
          >
            {studioGrade}
          </span>
        </div>
      </section>

      {/* 4 Telemetry Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Audience Hook', val: `${critic.audienceHookScore}/100` },
          { label: 'Screenplay Craft', val: `${critic.craftScore}/100` },
          { label: 'Est. Runtime', val: `~${pulse.totalMinutes} min` },
          { label: 'Verified Cast', val: `${characters.length} roles` },
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-4">
            <div className="text-[11px] uppercase tracking-wider text-[#8E98A8]">{m.label}</div>
            <div className="mt-1 font-hud text-xl font-bold text-[#F5F5F7]">{m.val}</div>
          </div>
        ))}
      </div>

      {/* Strengths & Development Notes */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-5 space-y-2">
          <h3 className="font-hud text-xs font-semibold uppercase tracking-wider text-[#D4D4D8]">
            What Works (Strengths)
          </h3>
          <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#CBD5E1]">
            {critic.strongSpots.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-5 space-y-2">
          <h3 className="font-hud text-xs font-semibold uppercase tracking-wider text-[#E05A4F]">
            Development Notes (Next Draft)
          </h3>
          <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#CBD5E1]">
            {critic.weakSpots.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </section>
      </div>

      {/* Deterministic Code-First Script Doctor (Zero AI Needed) */}
      <CodeFirstDoctorPanel blocks={blocks} scriptTitle={title} />
    </div>
  );
};
