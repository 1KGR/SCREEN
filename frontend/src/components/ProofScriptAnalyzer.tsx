import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Activity, Flame, ShieldCheck, Users } from "lucide-react";
import { api } from "../lib/api";
import type { ProofScriptAnalysis, ScreenplayVersion } from "../lib/types";

interface Props {
  projectId: number;
  version: ScreenplayVersion;
}

export function ProofScriptAnalyzer({ projectId, version }: Props) {
  const { t } = useTranslation();
  const [roastMode, setRoastMode] = useState(false);
  const [report, setReport] = useState<ProofScriptAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  async function runAnalysis(roast: boolean) {
    setLoading(true);
    setRoastMode(roast);
    try {
      const data = await api.analyzeScript(projectId, { version_id: version.id, roast_mode: roast });
      setReport(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runAnalysis(false).catch(() => {});
  }, [projectId, version.id]);

  return (
    <div className="space-y-5">
      {/* Editorial Studio Coverage Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{t("proofscript.title")}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            v{version.version_number} · {version.revision_color} · {t("proofscript.subtitle")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => runAnalysis(false)}
            className="pc-btn-primary inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs"
          >
            <Activity className="h-3.5 w-3.5" />
            {t("proofscript.runAnalysis")}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => runAnalysis(true)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium ${
              roastMode
                ? "pc-btn-danger"
                : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-red-400"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            {t("proofscript.roastButton")}
          </button>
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
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(report.certificate.sha256);
                  setCopiedHash(true);
                  setTimeout(() => setCopiedHash(false), 2000);
                }}
                className="mt-4 rounded-md border border-[var(--border-strong)] py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              >
                {copiedHash ? "Copied SHA-256" : "Copy SHA-256 Fingerprint"}
              </button>
            </div>
          </div>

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
        </>
      )}
    </div>
  );
}
