import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { GitCompare, History, Printer, RotateCcw, Sparkles } from "lucide-react";
import { api } from "../lib/api";
import { REVISION_COLOR_HEX } from "../lib/optics";
import type { CompareResponse, ScreenplayVersion } from "../lib/types";
import { parseFountainToBlocks } from "../cinema/cinemaStudioEngine";
import {
  scanCrewElements,
  transferNotesAcrossRevisions,
  type ScriptBlockItem,
} from "../studio/slateMarksEngine";

interface Props {
  projectId: number;
  versions: ScreenplayVersion[];
  activeVersionId: number;
  onInspectVersion: (versionId: number) => void;
  onRestoreVersion: (versionId: number) => Promise<void>;
  onSetLock: boolean;
}

export function VersionsCompareView({
  projectId,
  versions,
  activeVersionId,
  onInspectVersion,
  onRestoreVersion,
  onSetLock,
}: Props) {
  const { t } = useTranslation();
  const [fromId, setFromId] = useState<number>(versions[1]?.id ?? versions[0]?.id ?? 0);
  const [toId, setToId] = useState<number>(versions[0]?.id ?? 0);
  const [compareMode, setCompareMode] = useState<"side" | "unified">("side");
  const [diff, setDiff] = useState<CompareResponse | null>(null);
  const [aiDiffSummary, setAiDiffSummary] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [transferSummary, setTransferSummary] = useState("");

  useEffect(() => {
    if (versions.length >= 2) {
      setFromId(versions[1].id);
      setToId(versions[0].id);
    } else if (versions.length === 1) {
      setFromId(versions[0].id);
      setToId(versions[0].id);
    }
  }, [versions]);

  useEffect(() => {
    if (!fromId || !toId) return;
    api.compareVersions(projectId, fromId, toId).then(setDiff).catch(() => setDiff(null));
  }, [projectId, fromId, toId]);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Version Timeline */}
      <div className="space-y-3 lg:col-span-4">
        <h2 className="inline-flex items-center gap-2 text-[var(--text-lg)] font-bold">
          <History className="h-5 w-5 text-[var(--accent-amber)]" />
          {t("versions.timeline")}
        </h2>
        <div className="space-y-2.5">
          {versions.map((v) => {
            const hex = REVISION_COLOR_HEX[v.revision_color] ?? "#f8fafc";
            const isSelected = v.id === activeVersionId;
            return (
              <div
                key={v.id}
                className={`rounded-xl border bg-[var(--bg-surface)] p-4 ${
                  isSelected ? "border-[var(--accent-amber)]" : "border-[var(--border-subtle)]"
                }`}
                style={{ borderLeftWidth: 6, borderLeftColor: hex }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[var(--text-sm)] font-bold">
                      v{v.version_number} · {v.revision_color}
                    </span>
                    <p className="text-[var(--text-xs)] text-[var(--text-muted)]">{v.label}</p>
                  </div>
                  {v.is_current ? (
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[var(--text-xs)] font-semibold text-emerald-300">
                      {t("versions.current")}
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 flex gap-3 text-[var(--text-xs)] text-[var(--text-secondary)]">
                  <span>{v.scene_count ?? 0} scenes</span>
                  <span>{v.locked_count ?? 0} locked</span>
                  <span>{v.annotation_count ?? 0} notes</span>
                  <span>{v.shot_count ?? 0} shots</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectVersion(v.id)}
                    className="rounded-lg border border-[var(--border-strong)] px-3 py-1 text-[var(--text-xs)] hover:bg-[var(--bg-elevated)]"
                  >
                    {t("versions.inspectVersion")}
                  </button>
                  {!v.is_current && (
                    <button
                      type="button"
                      disabled={onSetLock}
                      onClick={() => onRestoreVersion(v.id)}
                      className="pc-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[var(--text-xs)] disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t("versions.restoreUnlocked")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Scriptation Compare Scripts (Side-by-Side & Unified) */}
      <div className="space-y-4 lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="inline-flex items-center gap-2 text-[var(--text-lg)] font-bold">
            <GitCompare className="h-5 w-5 text-[var(--accent-sky)]" />
            {t("versions.compareTitle")}
          </h2>

          <div className="flex flex-wrap items-center gap-2 text-[var(--text-xs)]">
            <div className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setCompareMode("side")}
                className={`rounded px-2 py-1 font-medium ${compareMode === "side" ? "pc-btn-primary" : ""}`}
              >
                {t("versions.sideBySide")}
              </button>
              <button
                type="button"
                onClick={() => setCompareMode("unified")}
                className={`rounded px-2 py-1 font-medium ${compareMode === "unified" ? "pc-btn-primary" : ""}`}
              >
                {t("versions.unified")}
              </button>
            </div>

            <select
              aria-label={t("versions.fromVersion")}
              value={fromId}
              onChange={(e) => setFromId(Number(e.target.value))}
              className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.version_number} ({v.revision_color})
                </option>
              ))}
            </select>
            <span>→</span>
            <select
              aria-label={t("versions.toVersion")}
              value={toId}
              onChange={(e) => setToId(Number(e.target.value))}
              className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.version_number} ({v.revision_color})
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!diff || aiBusy}
              onClick={async () => {
                if (!diff) return;
                setAiBusy(true);
                try {
                  const res = await api.aiCopilot(projectId, {
                    mode: "doctor_qa",
                    scene_text: `Unchanged: ${diff.summary.unchanged}, Modified: ${diff.summary.modified}, Added: ${diff.summary.added}, Removed: ${diff.summary.removed}.`,
                    question: "Summarize the dramatic impact of these screenplay revision changes in 2 crisp sentences.",
                  });
                  setAiDiffSummary(res.reply);
                } finally {
                  setAiBusy(false);
                }
              }}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] px-2.5 py-1 hover:border-[var(--accent-amber)] disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
              {aiBusy ? "Summarizing..." : "CraftMind Diff Summary"}
            </button>

            <button
              type="button"
              disabled={!fromId || !toId || fromId === toId}
              onClick={() => {
                const fromVer = versions.find((v) => v.id === fromId);
                const toVer = versions.find((v) => v.id === toId);
                if (!fromVer || !toVer) return;
                const toItems = (txt: string, prefix: string): ScriptBlockItem[] =>
                  parseFountainToBlocks(txt).map((b, i) => ({
                    id: `${prefix}-${i}`,
                    kind: b.type,
                    text: b.text,
                  }));
                const oldBlocks = toItems(fromVer.raw_text || "", "old");
                const newBlocks = toItems(toVer.raw_text || "", "new");
                const oldNotes = scanCrewElements(oldBlocks);
                const result = transferNotesAcrossRevisions(oldBlocks, newBlocks, oldNotes);
                setTransferSummary(
                  `0-LLM Note Transfer (v${fromVer.version_number} → v${toVer.version_number}): ${result.transferred.length} crew tags/notes matched cleanly, ${result.orphanedCount} orphaned in deleted/rewritten lines.`
                );
              }}
              className="inline-flex items-center gap-1 rounded border border-[var(--accent-teal)]/50 bg-[var(--accent-teal)]/10 px-2.5 py-1 text-[var(--accent-teal)] hover:brightness-110 disabled:opacity-40"
            >
              Transfer Notes (0-LLM)
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] px-2 py-1"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {aiDiffSummary && (
          <div className="rounded-lg border border-[var(--accent-amber)]/40 bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
            <strong className="text-[var(--accent-amber)]">CraftMind Revision Summary:</strong> {aiDiffSummary}
          </div>
        )}
        {transferSummary && (
          <div className="rounded-lg border border-[var(--accent-teal)]/40 bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
            <strong className="text-[var(--accent-teal)]">SlateMarks Diff-Transfer:</strong> {transferSummary}
          </div>
        )}

        {diff && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 text-[var(--text-xs)]">
              <span className="rounded bg-[var(--bg-surface)] px-2.5 py-1">
                {t("versions.unchanged")}: {diff.summary.unchanged}
              </span>
              <span className="rounded bg-amber-500/20 px-2.5 py-1 text-amber-300">
                {t("versions.modified")}: {diff.summary.modified}
              </span>
              <span className="rounded bg-emerald-500/20 px-2.5 py-1 text-emerald-300">
                {t("versions.added")}: {diff.summary.added}
              </span>
              <span className="rounded bg-red-500/20 px-2.5 py-1 text-red-300">
                {t("versions.removed")}: {diff.summary.removed}
              </span>
            </div>

            {diff.scenes.map((sc, i) => (
              <div key={i} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-script)] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-screenplay text-[var(--text-sm)] font-bold">
                    {sc.heading_b || sc.heading_a}
                  </span>
                  <span className="rounded border border-[var(--border-strong)] px-2 py-0.5 text-[var(--text-xs)] uppercase">
                    {sc.status}
                  </span>
                </div>

                {compareMode === "side" ? (
                  <div className="font-screenplay grid gap-2 text-[var(--text-xs)] md:grid-cols-2">
                    <div className="space-y-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
                      <div className="mb-1 text-[var(--text-muted)] font-semibold">
                        v{diff.from_version.version_number} ({diff.from_version.revision_color})
                      </div>
                      {sc.hunks
                        .filter((h) => h.op !== "insert")
                        .map((h, hi) => (
                          <div
                            key={hi}
                            className={`rounded px-1.5 py-0.5 whitespace-pre-wrap ${
                              h.op === "delete" ? "bg-red-500/20 text-red-200 line-through" : "text-[var(--text-secondary)]"
                            }`}
                          >
                            {h.line || "\u00A0"}
                          </div>
                        ))}
                    </div>
                    <div className="space-y-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
                      <div className="mb-1 text-[var(--text-muted)] font-semibold">
                        v{diff.to_version.version_number} ({diff.to_version.revision_color})
                      </div>
                      {sc.hunks
                        .filter((h) => h.op !== "delete")
                        .map((h, hi) => (
                          <div
                            key={hi}
                            className={`rounded px-1.5 py-0.5 whitespace-pre-wrap ${
                              h.op === "insert" ? "bg-emerald-500/20 text-emerald-200" : "text-[var(--text-secondary)]"
                            }`}
                          >
                            {h.line || "\u00A0"}
                          </div>
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="font-screenplay space-y-0.5 text-[var(--text-xs)]">
                    {sc.hunks.map((h, hi) => (
                      <div
                        key={hi}
                        className={`rounded px-2 py-0.5 whitespace-pre-wrap ${
                          h.op === "insert"
                            ? "bg-emerald-500/20 text-emerald-200"
                            : h.op === "delete"
                              ? "bg-red-500/20 text-red-200 line-through"
                              : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {h.op === "insert" ? "+ " : h.op === "delete" ? "- " : "  "}
                        {h.line}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
