import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Activity, Award, CheckCircle2, Compass, Copy, FileText, Flame, ShieldCheck, Sparkles, Users, Wrench } from "lucide-react";
import { api, type StoryMentorReport } from "../lib/api";
import type { ProofScriptAnalysis, ScreenplayVersion } from "../lib/types";
import { Deep20SectionView } from "./StoryPulseCharts";
import { usePetReaction } from "./DrScreenplayPetDock";

interface Props {
  projectId: number;
  version: ScreenplayVersion;
  onWorkOnWeakSpot?: (area: string, finding: string, fix: string) => void;
}

export function ProofScriptAnalyzer({ projectId, version, onWorkOnWeakSpot }: Props) {
  const { t } = useTranslation();
  const { triggerReaction } = usePetReaction();
  const [roastMode, setRoastMode] = useState(false);
  const [report, setReport] = useState<ProofScriptAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [pulseTab, setPulseTab] = useState<"overview" | "characters" | "locations" | "matrix">("overview");
  const [pitch, setPitch] = useState<{
    title: string;
    director: string;
    logline: string;
    hook: string;
    synopsis: string;
    protagonist_arc: string;
    visual_tone: string;
    budget_fit: string;
    engine: string;
  } | null>(null);
  const [pitchBusy, setPitchBusy] = useState(false);
  const [mentorReport, setMentorReport] = useState<StoryMentorReport | null>(null);
  const [mentorBusy, setMentorBusy] = useState(false);
  const [cinemaLab, setCinemaLab] = useState<Awaited<ReturnType<typeof api.generateCinemaLab>> | null>(null);
  const [forgeBusy, setForgeBusy] = useState(false);
  const [forgeResult, setForgeResult] = useState<Awaited<ReturnType<typeof api.runStoryForge>> | null>(null);

  async function runAnalysis(roast: boolean) {
    setLoading(true);
    setRoastMode(roast);
    triggerReaction("thinking", roast ? "Running Roast Mode critique..." : "Auditing StoryPulse coverage...", 3500);
    try {
      const data = await api.analyzeScript(projectId, { version_id: version.id, roast_mode: roast });
      setReport(data);
      triggerReaction("celebrate", `StoryPulse ready — Structure ${data.scores.structure}/100!`, 2800);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runAnalysis(false).catch(() => {});
    api.generateStoryMentor(projectId).then(setMentorReport).catch(() => {});
    api.generateCinemaLab(projectId).then(setCinemaLab).catch(() => {});
  }, [projectId, version.id]);

  return (
    <div className="space-y-5">
      {/* Story Forge 4-Agent Tree-of-Thought Reasoning Panel */}
      {forgeResult && (
        <div className="space-y-4 rounded-2xl border border-[var(--accent-teal)]/50 bg-[var(--bg-panel)] p-5 text-xs shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-teal)]">
                4-AGENT STORY REASONING ENGINE · {forgeResult.engine}
              </span>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {forgeResult.pitch_package.title} — Pitch Readiness: {forgeResult.pitch_package.pitch_readiness_score}/100
              </h3>
            </div>
            <span className="rounded-full border border-[var(--accent-gold)]/50 bg-[var(--bg-pill)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-gold)]">
              {forgeResult.pitch_package.target_scene_target}
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {forgeResult.reasoning_trace.map((step) => (
              <div key={step.agent} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                <p className="font-bold text-[var(--accent-gold)]">{step.agent}</p>
                <p className="text-[10px] text-[var(--text-secondary)]">{step.role}</p>
                <ul className="mt-2 space-y-1 text-[11px] text-[var(--text-primary)]/90">
                  {step.findings.map((f, i) => (
                    <li key={i}>• {f}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Tree-of-Thought Scene Branches (Scored &amp; Ranked)
            </p>
            <div className="grid gap-3 md:grid-cols-3">
              {forgeResult.branches.map((br) => {
                const isWinner = br.id === forgeResult.winning_branch.id;
                return (
                  <div
                    key={br.id}
                    className={`flex flex-col justify-between rounded-xl border p-3 ${
                      isWinner
                        ? "border-[var(--accent-gold)] bg-[var(--bg-pill)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--text-primary)]">{br.label}</span>
                        <span className="rounded bg-[var(--accent-teal)]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--accent-teal)]">
                          {br.scores.overall}/100
                        </span>
                      </div>
                      <pre className="font-screenplay mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap text-[11px] text-[var(--text-secondary)]">
                        {br.fountain_scene}
                      </pre>
                    </div>
                    {onWorkOnWeakSpot && (
                      <button
                        type="button"
                        onClick={() =>
                          onWorkOnWeakSpot(
                            `Story Forge · ${br.label}`,
                            `Tension ${br.scores.tension} · Visual ${br.scores.visual} · Subtext ${br.scores.subtext}`,
                            br.fountain_scene,
                          )
                        }
                        className="mt-3 w-full rounded-lg border border-[var(--accent-gold)]/60 py-1.5 text-[11px] font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold)]/10"
                      >
                        Send Branch to DraftRoom →
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Editorial 2-Column Report Hero Card (Poster + Dual Score Pill CRAFT | MARKET) */}
      <div className="pc-cinema-backdrop grid gap-6 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-xl md:grid-cols-12">
        <div className="md:col-span-3">
          <div className="flex aspect-[2/3] flex-col justify-between rounded-xl border border-[var(--border-strong)] bg-gradient-to-b from-[#1a1d26] to-[#0d0e11] p-4 shadow-xl">
            <span className="self-start rounded-full border border-[var(--accent-amber)]/50 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-amber)]">
              v{version.version_number} · {version.revision_color}
            </span>
            <div className="space-y-1">
              <p className="font-screenplay text-[11px] uppercase tracking-widest text-[var(--text-muted)]">DR.SCREENPLAY</p>
              <h3 className="text-lg font-bold leading-tight text-white">StoryPulse Coverage</h3>
            </div>
            {report && (
              <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-[var(--text-secondary)]">
                <span>{report.metrics.total_scenes} Scenes</span>
                <span>~{report.metrics.estimated_runtime_min} min</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-4 md:col-span-9">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--accent-amber)]">
              {mentorReport ? `${mentorReport.craft_tier.badge.toUpperCase()} · STORYPULSE` : "STORYPULSE COVERAGE"}
            </span>
            <h2 className="font-cinema mt-1 text-2xl font-bold tracking-tight">{t("proofscript.title")}</h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{t("proofscript.subtitle")}</p>

            {/* Dual Score Pill Card: CRAFT | MARKET */}
            <div className="mt-4 inline-flex items-center divide-x divide-[var(--border-strong)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-3 shadow">
              <div className="pr-6 text-center">
                <p className="text-3xl font-extrabold tabular-nums text-[var(--accent-amber)]">
                  {mentorReport ? mentorReport.craft_tier.craft_score : (report?.scores.structure ?? 85)}
                </p>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">CRAFT</span>
              </div>
              <div className="pl-6 text-center">
                <p className="text-3xl font-extrabold tabular-nums text-[var(--accent-amber)]">
                  {mentorReport ? mentorReport.craft_tier.market_score : (report?.scores.ott_fit ?? 88)}
                </p>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">MARKET</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => runAnalysis(false)}
              className="pc-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
            >
              <Activity className="h-3.5 w-3.5" />
              {t("proofscript.runAnalysis")}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => runAnalysis(true)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium ${
                roastMode
                  ? "pc-btn-danger"
                  : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-red-400"
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              {t("proofscript.roastButton")}
            </button>
            <button
              type="button"
              disabled={pitchBusy}
              onClick={async () => {
                setPitchBusy(true);
                try {
                  const res = await api.generatePitchDeck(projectId);
                  setPitch(res);
                } finally {
                  setPitchBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-amber)]"
            >
              <FileText className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
              {pitchBusy ? "Building Pitch..." : "1-Page Pitch Deck"}
            </button>
            <button
              type="button"
              disabled={mentorBusy}
              onClick={async () => {
                setMentorBusy(true);
                try {
                  setMentorReport(await api.generateStoryMentor(projectId));
                } finally {
                  setMentorBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-amber)]/50 bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-medium text-[var(--accent-amber)] hover:bg-[var(--bg-elevated)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {mentorBusy ? "Coaching..." : "Story Mentor & Critic"}
            </button>
            <button
              type="button"
              disabled={forgeBusy}
              onClick={async () => {
                setForgeBusy(true);
                triggerReaction("thinking", "Running 4-Agent Tree-of-Thought Story Forge...", 4000);
                try {
                  const res = await api.runStoryForge(projectId, {
                    raw_input: version.raw_text || "Develop core story into full screenplay",
                  });
                  setForgeResult(res);
                  triggerReaction("celebrate", `Story Forge ready (${res.pitch_package.pitch_readiness_score}/100)!`, 2600);
                } finally {
                  setForgeBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-teal)]/60 bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-teal)] hover:bg-[var(--accent-teal)]/10"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {forgeBusy ? "4-Agent Thinking..." : "Story Forge (4-Agent ToT)"}
            </button>
          </div>
        </div>
      </div>

      {report && (
        <>
          {/* Single Hairline-Divided Coverage Score Strip */}
          <div className="grid grid-cols-2 divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:grid-cols-7 sm:divide-x sm:divide-y-0">
            {[
              { label: t("proofscript.overallScore"), val: `${report.scores.overall}/100`, accent: "text-[var(--accent-amber)]" },
              { label: t("proofscript.structureScore"), val: `${report.scores.structure}/100`, accent: "text-[var(--text-primary)]" },
              { label: t("proofscript.dialogueScore"), val: `${report.scores.dialogue}/100`, accent: "text-[var(--text-primary)]" },
              { label: t("proofscript.showDontTell"), val: `${report.scores.show_dont_tell ?? 85}/100`, accent: "text-[var(--text-primary)]" },
              {
                label: t("proofscript.actionBalance"),
                val: `${report.metrics.action_pct ?? 55}/${report.metrics.dialogue_pct ?? 45}%`,
                accent: "text-[var(--accent-sky)]",
              },
              { label: t("proofscript.ottFit"), val: `${report.scores.ott_fit}/100`, accent: "text-[var(--text-primary)]" },
              { label: t("proofscript.budgetScope"), val: report.budget_tier, accent: "text-[var(--text-secondary)]" },
            ].map((card) => (
              <div key={card.label} className="p-4">
                <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{card.label}</span>
                <p className={`mt-1 text-lg font-semibold tabular-nums ${card.accent}`}>{card.val}</p>
              </div>
            ))}
          </div>

          {/* StoryPulse Sub-Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["overview", "Overview"],
                ["characters", "Characters"],
                ["locations", "Locations"],
                ["matrix", "Character Matrix"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPulseTab(id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  pulseTab === id
                    ? "pc-btn-primary"
                    : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-amber)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {pulseTab === "locations" && (() => {
            const raw = version.raw_text || "";
            const headingLines = raw
              .split("\n")
              .map((l) => l.trim())
              .filter((l) => /^(?:\d+[A-Za-z]?\s+)?(?:INT\.?|EXT\.?|INT\/EXT\.?)\b/i.test(l));
            const locMap = new Map<string, number>();
            for (const h of headingLines) {
              const clean = h.replace(/^\d+[A-Za-z]?\s+/, "").replace(/\s+-\s+(DAY|NIGHT|MORNING|EVENING|DAWN|DUSK).*$/i, "").trim();
              locMap.set(clean, (locMap.get(clean) ?? 0) + 1);
            }
            const locRows = Array.from(locMap.entries()).sort((a, b) => b[1] - a[1]);
            return (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Unique Locations ({locRows.length})
                </h3>
                {locRows.length === 0 ? (
                  <p className="text-[var(--text-muted)]">No scene headings detected in this draft yet.</p>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {locRows.map(([loc, count]) => (
                      <div key={loc} className="flex items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5">
                        <span className="font-screenplay font-semibold">{loc}</span>
                        <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--accent-amber)]">
                          {count} sc
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {pulseTab === "matrix" && (() => {
            const raw = version.raw_text || "";
            const chunks = raw.split(/\n(?=(?:\d+\s+)?(?:INT\.|EXT\.|INT\/EXT\.))/i).filter((c) => c.trim());
            const names = report.characters.slice(0, 8).map((c) => c.name.toUpperCase());
            const matrix: Record<string, Record<string, number>> = {};
            for (const a of names) {
              matrix[a] = {};
              for (const b of names) matrix[a][b] = 0;
            }
            for (const ch of chunks) {
              const upper = ch.toUpperCase();
              const present = names.filter((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(upper));
              for (const a of present) {
                for (const b of present) {
                  matrix[a][b] += 1;
                }
              }
            }
            return (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Character Co-Occurrence Matrix (Shared Scenes)
                </h3>
                {names.length === 0 ? (
                  <p className="text-[var(--text-muted)]">No characters detected yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left tabular-nums">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                          <th className="py-2 pr-3">Character</th>
                          {names.map((n) => (
                            <th key={n} className="px-2 py-2 text-center font-medium">{n}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {names.map((row) => (
                          <tr key={row}>
                            <td className="py-2 pr-3 font-semibold">{row}</td>
                            {names.map((col) => (
                              <td
                                key={col}
                                className={`px-2 py-2 text-center ${
                                  row === col
                                    ? "bg-[var(--bg-elevated)] font-bold text-[var(--accent-amber)]"
                                    : matrix[row][col] > 0
                                      ? "text-emerald-300"
                                      : "text-[var(--text-muted)]"
                                }`}
                              >
                                {matrix[row][col]}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}

          {roastMode && report.roast_notes.length > 0 && (
            <div className="rounded-lg border border-red-900/50 bg-red-950/20 p-4">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-red-400">
                <Flame className="h-3.5 w-3.5" />
                {t("proofscript.roastHeading")}
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-[var(--text-primary)]">
                {report.roast_notes.map((note, idx) => (
                  <li key={idx} className="border-l-2 border-red-500/60 pl-3 py-0.5">
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Development Notes & Digital Script Registration */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t("proofscript.devNotes")}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-primary)]">{report.ai_development_note}</p>

              <h4 className="mt-5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t("proofscript.pacingTitle")}
              </h4>
              <ul className="mt-2 divide-y divide-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                {report.pacing_notes.map((p, idx) => (
                  <li key={idx} className="py-2">
                    {p}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-5">
              <div>
                <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <ShieldCheck className="h-4 w-4 text-[var(--accent-emerald)]" />
                  {t("proofscript.certificateTitle")}
                </h3>
                <div className="mt-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px] break-all text-[var(--text-secondary)]">
                  {report.certificate.sha256}
                </div>
                <p className="mt-2 text-[11px] tabular-nums text-[var(--text-muted)]">
                  {report.certificate.registered_utc} · {report.certificate.engine}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(report.certificate.sha256);
                    setCopiedHash(true);
                    setTimeout(() => setCopiedHash(false), 2000);
                  }}
                  className="flex-1 rounded-md border border-[var(--border-strong)] py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                >
                  {copiedHash ? "Copied SHA-256" : "Copy SHA-256"}
                </button>
                <a
                  href={api.sealCertificateUrl(projectId)}
                  target="_blank"
                  rel="noreferrer"
                  className="pc-btn-primary inline-flex flex-1 items-center justify-center rounded-md px-3 py-2 text-xs font-medium"
                >
                  Download Seal PDF
                </a>
              </div>
            </div>
          </div>

          {/* Time of Day & Scene Length Distribution */}
          {(() => {
            const raw = version.raw_text || "";
            const chunks = raw.split(/\n(?=(?:\d+\s+)?(?:INT\.|EXT\.|INT\/EXT\.))/i).filter((c) => c.trim());
            const totalSc = Math.max(1, report.metrics.total_scenes || chunks.length);
            const nightCount = report.metrics.night_scenes ?? 0;
            const dayCount = Math.max(0, totalSc - nightCount);
            let shortCount = 0;
            let medCount = 0;
            let longCount = 0;
            for (const ch of chunks) {
              const wc = ch.trim().split(/\s+/).filter(Boolean).length;
              if (wc < 200) shortCount += 1;
              else if (wc <= 600) medCount += 1;
              else longCount += 1;
            }
            const distTotal = Math.max(1, shortCount + medCount + longCount);
            return (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Time of Day Breakdown
                  </h3>
                  <div className="space-y-2.5">
                    {[
                      { label: "DAY", count: dayCount, pct: Math.round((dayCount / totalSc) * 100), color: "var(--accent-amber)" },
                      { label: "NIGHT", count: nightCount, pct: Math.round((nightCount / totalSc) * 100), color: "var(--accent-sky)" },
                    ].map((row) => (
                      <div key={row.label} className="flex items-center gap-3">
                        <span className="w-16 font-semibold text-[var(--text-secondary)]">{row.label}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                          <div className="h-full rounded-full" style={{ width: `${row.pct}%`, backgroundColor: row.color }} />
                        </div>
                        <span className="w-16 text-right tabular-nums text-[var(--text-muted)]">
                          {row.count} ({row.pct}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Scene Length Distribution
                  </h3>
                  <div className="space-y-2.5">
                    {[
                      { label: "Short (<200w)", count: shortCount, pct: Math.round((shortCount / distTotal) * 100), color: "#34d399" },
                      { label: "Medium (200-600w)", count: medCount, pct: Math.round((medCount / distTotal) * 100), color: "var(--accent-amber)" },
                      { label: "Long (600+w)", count: longCount, pct: Math.round((longCount / distTotal) * 100), color: "#fb7185" },
                    ].map((row) => (
                      <div key={row.label} className="flex items-center gap-3">
                        <span className="w-32 font-semibold text-[var(--text-secondary)]">{row.label}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                          <div className="h-full rounded-full" style={{ width: `${row.pct}%`, backgroundColor: row.color }} />
                        </div>
                        <span className="w-16 text-right tabular-nums text-[var(--text-muted)]">
                          {row.count} ({row.pct}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 3-Act Beat Placement */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t("proofscript.beatPlacement")}
            </h3>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {report.beats.map((b, i) => (
                <div key={i} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {b.act} · {b.beat_name}
                    </span>
                    <span className="tabular-nums text-[var(--text-muted)]">{b.target_pct}%</span>
                  </div>
                  <p className="font-screenplay mt-1.5 text-[var(--accent-amber)]">
                    Sc {b.scene_number}: {b.scene_heading}
                  </p>
                  <p className="mt-1 text-[var(--text-muted)]">{b.diagnostic}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Character Arc & Voice Matrix */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Users className="h-3.5 w-3.5" />
              {t("proofscript.characterMatrix")}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Character</th>
                    <th className="py-2 pr-4 font-medium">Scenes</th>
                    <th className="py-2 pr-4 font-medium">Dialogue Share</th>
                    <th className="py-2 pr-4 font-medium">Distinctiveness</th>
                    <th className="py-2 font-medium">Arc Diagnostic</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {report.characters.map((ch) => (
                    <tr key={ch.name}>
                      <td className="py-2.5 pr-4 font-semibold">{ch.name}</td>
                      <td className="py-2.5 pr-4">{ch.scenes_count}</td>
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                            <div
                              className="h-full"
                              style={{ width: `${Math.min(100, ch.dialogue_share_pct)}%`, backgroundColor: "var(--accent-amber)" }}
                            />
                          </div>
                          <span>{ch.dialogue_share_pct}%</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">{ch.voice_distinctiveness}%</td>
                      <td className="py-2.5 text-[var(--text-secondary)]">{ch.arc_note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {pitch && (
            <div className="space-y-3 rounded-lg border border-[var(--accent-amber)]/40 bg-[var(--bg-surface)] p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <div>
                  <h3 className="text-sm font-bold text-[var(--accent-amber)]">
                    Producer 1-Page Pitch Sheet — {pitch.title}
                  </h3>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {pitch.director ? `Director: ${pitch.director} · ` : ""}Engine: {pitch.engine}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    navigator.clipboard?.writeText(
                      `${pitch.title}\nLogline: ${pitch.logline}\nHook: ${pitch.hook}\nSynopsis: ${pitch.synopsis}\nArc: ${pitch.protagonist_arc}\nVisual Tone: ${pitch.visual_tone}\nBudget Fit: ${pitch.budget_fit}`,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] px-2.5 py-1 hover:border-[var(--accent-amber)]"
                >
                  <Copy className="h-3 w-3" />
                  Copy Pitch
                </button>
              </div>
              <p><strong className="text-[var(--text-muted)]">Logline:</strong> {pitch.logline}</p>
              <p><strong className="text-[var(--text-muted)]">Hook:</strong> {pitch.hook}</p>
              <p><strong className="text-[var(--text-muted)]">Synopsis:</strong> {pitch.synopsis}</p>
              <div className="grid gap-3 pt-1 sm:grid-cols-3">
                <div className="rounded bg-[var(--bg-canvas)] p-3">
                  <span className="font-semibold text-[var(--accent-amber)]">Protagonist Arc</span>
                  <p className="mt-1 text-[var(--text-secondary)]">{pitch.protagonist_arc}</p>
                </div>
                <div className="rounded bg-[var(--bg-canvas)] p-3">
                  <span className="font-semibold text-[var(--accent-sky)]">Visual Tone</span>
                  <p className="mt-1 text-[var(--text-secondary)]">{pitch.visual_tone}</p>
                </div>
                <div className="rounded bg-[var(--bg-canvas)] p-3">
                  <span className="font-semibold text-[var(--text-primary)]">Budget &amp; Market Fit</span>
                  <p className="mt-1 text-[var(--text-secondary)]">{pitch.budget_fit}</p>
                </div>
              </div>
            </div>
          )}

          {cinemaLab && (
            <div className="space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <h3 className="text-sm font-bold text-[var(--accent-sky)]">
                  CinemaLab — Dream Cast, Box Office &amp; OTT Predictor
                </h3>
                <span className="rounded-full bg-[var(--bg-canvas)] px-3 py-0.5 text-[11px] font-semibold text-[var(--accent-amber)]">
                  {cinemaLab.box_office_tier}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {cinemaLab.dream_cast.map((dc) => (
                  <div key={dc.character} className="rounded bg-[var(--bg-canvas)] p-3">
                    <span className="font-bold text-[var(--accent-amber)]">{dc.character}</span>
                    <p className="mt-0.5 font-medium text-[var(--text-primary)]">{dc.archetype}</p>
                    <p className="mt-0.5 text-[var(--text-muted)]">{dc.casting_note}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                <span>
                  <strong className="text-[var(--text-muted)]">Target Platforms:</strong>{" "}
                  {cinemaLab.ott_platforms.join(" · ")}
                </span>
                <span className="text-[var(--text-secondary)]">{cinemaLab.interval_block_note}</span>
              </div>
            </div>
          )}

          {mentorReport && (
            <div className="space-y-4">
              {/* Craft & Market Verdict Banner */}
              <div className="grid gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs md:grid-cols-12">
                <div className="space-y-1.5 md:col-span-5">
                  <span className="inline-block rounded-full border border-[var(--accent-amber)]/50 bg-amber-500/10 px-3 py-0.5 text-[11px] font-bold text-[var(--accent-amber)]">
                    {mentorReport.craft_tier.badge}
                  </span>
                  <div className="flex items-center gap-4 pt-1">
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)]">Craft Score</span>
                      <p className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
                        {mentorReport.craft_tier.craft_score}/100
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)]">Market / OTT Fit</span>
                      <p className="text-lg font-bold tabular-nums text-[var(--accent-sky)]">
                        {mentorReport.craft_tier.market_score}/100
                      </p>
                    </div>
                  </div>
                  <p className="text-[var(--text-secondary)]">{mentorReport.craft_tier.commercial_note}</p>
                </div>

                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3 md:col-span-7 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                  <span className="font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Conflict &amp; Antagonist Ecosystem
                  </span>
                  <p><strong className="text-[var(--accent-amber)]">Core Goal:</strong> {mentorReport.conflict_ecosystem.core_goal}</p>
                  <p><strong className="text-[var(--accent-sky)]">Ticking Clock:</strong> {mentorReport.conflict_ecosystem.ticking_clock}</p>
                  <p>
                    <strong className="text-[var(--text-primary)]">Opposition Layers:</strong>{" "}
                    {mentorReport.conflict_ecosystem.opposition_layers.join(" · ")}
                  </p>
                  <p className="text-[var(--text-muted)]">{mentorReport.conflict_ecosystem.payoff_earned_note}</p>
                </div>
              </div>

              {/* Scene-by-Scene Tension & Pacing Curve */}
              {mentorReport.pacing_curve.length > 0 && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Scene-by-Scene Tension &amp; Pacing Wave
                    </h3>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Tracks escalation peaks vs. breathing room across {mentorReport.pacing_curve.length} scenes
                    </span>
                  </div>
                  <svg viewBox="0 0 600 120" className="h-28 w-full rounded bg-[var(--bg-canvas)] p-1">
                    {(() => {
                      const pts = mentorReport.pacing_curve;
                      const stepX = pts.length > 1 ? 540 / (pts.length - 1) : 0;
                      const coords = pts.map((p, i) => ({
                        x: pts.length > 1 ? 30 + i * stepX : 300,
                        y: 100 - (p.tension * 0.75),
                        p,
                      }));
                      const poly = coords.map((c) => `${c.x},${c.y}`).join(" ");
                      return (
                        <>
                          <line x1="25" y1="25" x2="575" y2="25" stroke="#262932" strokeDasharray="3 3" />
                          <line x1="25" y1="62" x2="575" y2="62" stroke="#262932" strokeDasharray="3 3" />
                          {coords.length > 1 && (
                            <polyline fill="none" stroke="#d99b26" strokeWidth="2.5" points={poly} />
                          )}
                          {coords.map((c, idx) => (
                            <g key={idx}>
                              <circle cx={c.x} cy={c.y} r="4.5" fill={c.p.tension >= 80 ? "#ef4444" : "#38bdf8"} />
                              <text x={c.x} y="114" textAnchor="middle" fill="#8b92a1" fontSize="9">
                                Sc {c.p.scene_number}
                              </text>
                              <text x={c.x} y={c.y - 8} textAnchor="middle" fill="#e5e7eb" fontSize="8.5">
                                {c.p.tension}%
                              </text>
                            </g>
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                </div>
              )}

              {/* Structure Match & Teaching Card */}
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                  <div>
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--accent-amber)]">
                      <Compass className="h-4 w-4" />
                      Structure Match: {mentorReport.structure_match.framework}
                    </h3>
                    <p className="mt-1 text-[var(--text-secondary)]">{mentorReport.structure_match.why}</p>
                  </div>
                  <span className="rounded-full border border-[var(--accent-amber)]/40 bg-[var(--bg-canvas)] px-3 py-1 font-bold tabular-nums text-[var(--accent-amber)]">
                    {mentorReport.structure_match.match_pct}% Match
                  </span>
                </div>
                <div className="mt-3">
                  <span className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    How to Elevate Your Story to Full {mentorReport.structure_match.framework}:
                  </span>
                  <ul className="mt-1.5 space-y-1 text-[var(--text-primary)]">
                    {mentorReport.structure_match.how_to_elevate.map((tip, i) => (
                      <li key={i} className="border-l-2 border-[var(--accent-amber)]/60 pl-3 py-0.5">
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Strengths vs Needs Work */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-emerald-500/30 bg-[var(--bg-surface)] p-4 text-xs">
                  <h3 className="mb-2.5 inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Where Your Story Is Strong
                  </h3>
                  <div className="space-y-2">
                    {mentorReport.strengths.map((st, idx) => (
                      <div key={idx} className="rounded bg-[var(--bg-canvas)] p-2.5">
                        <span className="font-semibold text-[var(--text-primary)]">{st.area}</span>
                        <p className="mt-0.5 text-[var(--text-secondary)]">{st.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-amber-500/30 bg-[var(--bg-surface)] p-4 text-xs">
                  <h3 className="mb-2.5 inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[var(--accent-amber)]">
                    <Wrench className="h-3.5 w-3.5" />
                    Where to Work &amp; How to Fix
                  </h3>
                  <div className="space-y-2">
                    {mentorReport.needs_work.map((nw, idx) => (
                      <div key={idx} className="rounded bg-[var(--bg-canvas)] p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">{nw.area}</span>
                          {onWorkOnWeakSpot && (
                            <button
                              type="button"
                              onClick={() => onWorkOnWeakSpot(nw.area, nw.finding, nw.how_to_fix)}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-amber)]/50 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent-amber)] hover:bg-amber-500/20"
                            >
                              <Sparkles className="h-3 w-3" />
                              AI — Work On This
                            </button>
                          )}
                        </div>
                        <p className="mt-0.5 text-[var(--text-muted)]">{nw.finding}</p>
                        <p className="mt-1 text-[var(--accent-sky)]">Fix: {nw.how_to_fix}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Beat-by-Beat Coaching Guide */}
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
                <h3 className="mb-3 font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Beat Sheet Coaching — What You Have &amp; What Each Beat Needs
                </h3>
                <div className="space-y-2">
                  {mentorReport.beat_coaching.map((bc, idx) => (
                    <div key={idx} className="flex flex-wrap items-start justify-between gap-2 rounded bg-[var(--bg-canvas)] p-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">{bc.beat}</span>
                          <span className="font-screenplay text-[11px] text-[var(--accent-amber)]">{bc.current_scene}</span>
                        </div>
                        <p className="mt-1 text-[var(--text-secondary)]">{bc.lesson}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          bc.status === "Strong"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : bc.status === "Missing"
                              ? "bg-red-500/20 text-red-300"
                              : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {bc.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Cine Critic Report */}
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                  <div>
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                      <Award className="h-4 w-4 text-[var(--accent-amber)]" />
                      Cine Critic Report — {mentorReport.critic_report.headline}
                    </h3>
                    <span className="text-[11px] text-[var(--text-muted)]">Engine: {mentorReport.critic_report.engine}</span>
                  </div>
                  <span className="rounded-full bg-[var(--bg-canvas)] px-3 py-1 font-bold text-[var(--accent-amber)]">
                    {mentorReport.critic_report.verdict_stars}
                  </span>
                </div>
                <p className="mt-3 leading-relaxed text-[var(--text-primary)]">{mentorReport.critic_report.review_body}</p>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  <div className="rounded bg-[var(--bg-canvas)] p-2.5">
                    <span className="font-semibold text-[var(--accent-amber)]">Theme</span>
                    <p className="mt-0.5 text-[var(--text-secondary)]">{mentorReport.critic_report.theme_note}</p>
                  </div>
                  <div className="rounded bg-[var(--bg-canvas)] p-2.5">
                    <span className="font-semibold text-[var(--accent-sky)]">Audience Hook</span>
                    <p className="mt-0.5 text-[var(--text-secondary)]">{mentorReport.critic_report.audience_hook}</p>
                  </div>
                  <div className="rounded bg-[var(--bg-canvas)] p-2.5">
                    <span className="font-semibold text-[var(--text-primary)]">Directorial / Visual Value</span>
                    <p className="mt-0.5 text-[var(--text-secondary)]">{mentorReport.critic_report.visual_potential}</p>
                  </div>
                </div>
                <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5">
                  <span className="font-semibold text-[var(--text-muted)]">Recommended Next Steps:</span>
                  <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[var(--text-secondary)]">
                    {mentorReport.action_plan.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          )}

          {mentorReport && <Deep20SectionView report={mentorReport} />}
        </>
      )}
    </div>
  );
}
