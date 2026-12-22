import React, { useMemo, useState } from "react";
import { AlertCircle, Check, CheckCircle2, Copy, Cpu, Printer, ShieldCheck } from "lucide-react";
import type { DraftBlock } from "../studio/scriptCraftEngine";
import {
  runCodeFirstScriptDoctor,
  type DoctorSeverity,
} from "../studio/codeFirstScriptDoctor";

interface CodeFirstDoctorPanelProps {
  blocks: DraftBlock[];
  scriptTitle?: string;
}

export const CodeFirstDoctorPanel: React.FC<CodeFirstDoctorPanelProps> = ({
  blocks,
  scriptTitle = "SCREENPLAY",
}) => {
  const report = useMemo(() => runCodeFirstScriptDoctor(blocks), [blocks]);
  const [filter, setFilter] = useState<"all" | DoctorSeverity>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyFixPrompt = (note: (typeof report.notes)[number]) => {
    const prompt = `Rewrite this ${note.category.toLowerCase()} line from ${note.sceneRef} so a camera can film it naturally (preserve Tamil/Tanglish/English tone):\n\n"${note.excerpt}"\n\nIssue: ${note.issue}\nDirection: ${note.fixHint}`;
    navigator.clipboard?.writeText(prompt);
    setCopiedId(note.id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const visibleNotes =
    filter === "all" ? report.notes : report.notes.filter((n) => n.severity === filter);

  const handlePrintDoctorSheet = () => {
    const safeTitle = scriptTitle.replace(/[<>&"]/g, "");
    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${safeTitle} — Script Doctor Revision Sheet</title>
<style>
  @page { size: letter portrait; margin: 0.65in; }
  body { font-family: "IBM Plex Sans", Arial, sans-serif; color: #111; font-size: 10pt; line-height: 1.45; }
  .head { display: flex; justify-content: space-between; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 14px; }
  .score { font-family: monospace; font-size: 18pt; font-weight: 700; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 12px 0; }
  .box { border: 1px solid #ccc; padding: 7px 9px; }
  .box small { display: block; font-size: 7.5pt; color: #555; text-transform: uppercase; }
  .box strong { font-family: monospace; font-size: 12pt; }
  h3 { font-size: 9.5pt; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1px solid #ddd; padding-bottom: 3px; margin-top: 16px; }
  .note { border-left: 3px solid #111; padding: 6px 10px; margin: 8px 0; page-break-inside: avoid; }
  .note.critical { border-left-color: #b91c1c; }
  .note.craft { border-left-color: #b45309; }
  .excerpt { font-family: "Courier New", monospace; font-size: 9pt; color: #333; margin: 3px 0; }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div style="font-size:8pt;letter-spacing:0.14em;color:#555;">DR.SCREENPLAY · CODE-FIRST SCRIPT DOCTOR (ZERO AI)</div>
      <h1 style="margin:3px 0 0;font-size:16pt;">${safeTitle.toUpperCase()} — REVISION SHEET</h1>
    </div>
    <div style="text-align:right;">
      <div class="score">${report.craftScore}/100</div>
      <div style="font-size:8pt;color:#555;">CRAFT SCORE</div>
    </div>
  </div>
  <p>${report.summaryVerdict}</p>
  <div class="grid">
    <div class="box"><small>Unfilmable</small><strong>${report.unfilmableCount}</strong></div>
    <div class="box"><small>Monologues</small><strong>${report.monologueCount}</strong></div>
    <div class="box"><small>Heavy Action</small><strong>${report.wallOfTextCount}</strong></div>
    <div class="box"><small>Action / Dial</small><strong>${report.actionPct}% / ${report.dialoguePct}%</strong></div>
  </div>
  <h3>Structure Checkpoints (${report.sceneCount} Scenes)</h3>
  <ul>
    ${report.checkpoints
      .map(
        (cp) =>
          `<li><strong>${cp.label}</strong> (${cp.targetWindow}) — Anchor: <code>${cp.detectedScene}</code> [${cp.status}]</li>`,
      )
      .join("")}
  </ul>
  <h3>Line-Level Revision Checklist (${report.notes.length})</h3>
  ${
    report.notes.length === 0
      ? "<p>No rule flags detected — clean screenplay craft.</p>"
      : report.notes
          .map(
            (n) => `<div class="note ${n.severity}">
              <div><strong>[${n.severity.toUpperCase()}] ${n.sceneRef} · ${n.category}</strong></div>
              <div class="excerpt">&ldquo;${n.excerpt.replace(/[<>&"]/g, "")}&rdquo;</div>
              <div>${n.issue}</div>
              <div><strong>Fix:</strong> ${n.fixHint}</div>
            </div>`,
          )
          .join("")
  }
</body>
</html>`;
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      window.setTimeout(() => win.print(), 250);
    }
  };

  return (
    <section className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-5 text-[#F5F5F7] space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2C2E] pb-3">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#D4D4D8]">
            <Cpu className="h-3.5 w-3.5 text-[#FDB833]" /> Code-First Script Doctor · Zero AI Needed
          </div>
          <p className="mt-1 text-xs text-[#A1A1AA]">{report.summaryVerdict}</p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handlePrintDoctorSheet}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-xs font-medium text-[#F5F5F7] transition hover:border-[#FDB833] hover:text-[#FDB833]"
          >
            <Printer className="h-3.5 w-3.5" /> Print Revision Sheet
          </button>
          <div className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3.5 py-2 text-right">
            <div className="font-mono text-2xl font-bold text-[#FDB833]">{report.craftScore}</div>
            <div className="font-mono text-[9px] uppercase tracking-wider text-[#A1A1AA]">
              Craft Score
            </div>
          </div>
        </div>
      </div>

      {/* Key Rule Counts + Visual vs Dialogue Ratio */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 font-mono">
        <div className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3">
          <div className="text-[10px] text-[#A1A1AA]">UNFILMABLE</div>
          <div className="mt-1 text-lg font-bold text-[#FF453A]">{report.unfilmableCount}</div>
        </div>
        <div className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3">
          <div className="text-[10px] text-[#A1A1AA]">MONOLOGUES</div>
          <div className="mt-1 text-lg font-bold text-[#FDB833]">{report.monologueCount}</div>
        </div>
        <div className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3">
          <div className="text-[10px] text-[#A1A1AA]">HEAVY ACTION</div>
          <div className="mt-1 text-lg font-bold text-[#D4D4D8]">{report.wallOfTextCount}</div>
        </div>
        <div className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3">
          <div className="text-[10px] text-[#A1A1AA]">SLUG ISSUES</div>
          <div className="mt-1 text-lg font-bold text-[#D4D4D8]">{report.sluglineIssueCount}</div>
        </div>
        <div className="col-span-2 rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3 sm:col-span-1">
          <div className="text-[10px] text-[#A1A1AA]">ACT / DIAL</div>
          <div className="mt-1 text-sm font-bold text-[#F5F5F7]">
            {report.actionPct}% / {report.dialoguePct}%
          </div>
          <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-[#161618]">
            <span style={{ width: `${report.actionPct}%` }} className="bg-[#FDB833]" />
            <span style={{ width: `${report.dialoguePct}%` }} className="bg-[#D4D4D8]" />
          </div>
        </div>
      </div>

      {/* Deterministic Structure Checkpoint Map */}
      <div className="space-y-2">
        <div className="font-mono text-[10px] uppercase tracking-wider text-[#A1A1AA]">
          Structure Checkpoints (Rule-Based · {report.sceneCount} Scenes)
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {report.checkpoints.map((cp) => (
            <div
              key={cp.label}
              className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                <span className="text-[#FDB833]">{cp.targetWindow}</span>
                <span
                  className={
                    cp.status === "Present"
                      ? "text-[#D4D4D8]"
                      : cp.status === "Check"
                      ? "text-[#FDB833]"
                      : "text-[#FF453A]"
                  }
                >
                  {cp.status.toUpperCase()}
                </span>
              </div>
              <div className="text-xs font-semibold text-[#F5F5F7]">{cp.label}</div>
              <div className="font-mono text-[10px] text-[#A1A1AA]">
                Anchor: {cp.detectedScene}
              </div>
              <p className="text-[11px] leading-relaxed text-[#A1A1AA]">{cp.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Line-Level Craft Notes */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#A1A1AA]">
            Actionable Craft Notes ({visibleNotes.length})
          </span>
          <div className="flex gap-1.5 font-mono text-[10px]">
            {(["all", "critical", "craft", "polish"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setFilter(lvl)}
                className={`rounded border px-2 py-0.5 uppercase transition ${
                  filter === lvl
                    ? "border-[#FDB833] bg-[#FDB833]/15 text-[#FDB833]"
                    : "border-[#2C2C2E] text-[#A1A1AA] hover:text-[#F5F5F7]"
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {visibleNotes.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-4 text-xs text-[#D4D4D8]">
            <CheckCircle2 className="h-4 w-4 text-[#FDB833]" />
            No {filter === "all" ? "" : `${filter} `}rule flags found in this draft — clean screenplay craft!
          </div>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {visibleNotes.map((note) => (
              <div
                key={note.id}
                className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3 space-y-1 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="inline-flex items-center gap-1.5">
                    {note.severity === "critical" ? (
                      <AlertCircle className="h-3.5 w-3.5 text-[#FF453A]" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5 text-[#FDB833]" />
                    )}
                    <span className="text-[#FDB833]">{note.sceneRef}</span>
                    <span className="text-[#A1A1AA]">· {note.category}</span>
                  </span>
                  <span
                    className={`uppercase ${
                      note.severity === "critical"
                        ? "text-[#FF453A]"
                        : note.severity === "craft"
                        ? "text-[#FDB833]"
                        : "text-[#A1A1AA]"
                    }`}
                  >
                    {note.severity}
                  </span>
                </div>
                <p className="font-script text-[11px] text-[#D4D4D8]">“{note.excerpt}”</p>
                <p className="text-[#F5F5F7]">{note.issue}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A1A1AA]">
                  <p>
                    <strong className="text-[#FDB833]">Fix:</strong> {note.fixHint}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopyFixPrompt(note)}
                    className="inline-flex items-center gap-1 rounded border border-[#2C2C2E] bg-[#161618] px-2 py-0.5 font-mono text-[10px] text-[#D4D4D8] transition hover:border-[#FDB833] hover:text-[#FDB833]"
                  >
                    {copiedId === note.id ? (
                      <>
                        <Check className="h-3 w-3 text-[#FDB833]" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy Fix Prompt
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
