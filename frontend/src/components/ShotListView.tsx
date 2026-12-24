import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Camera, Download, LayoutGrid, List, Lock, Printer, Sparkles, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import type { SceneItem, ShotCard } from "../lib/types";

interface Props {
  versionId: number;
  scenes: SceneItem[];
  shots: ShotCard[];
  onRefresh: () => Promise<void>;
  onSetLock: boolean;
  isCurrentVersion: boolean;
}

export function ShotListView({ versionId, scenes, shots, onRefresh, onSetLock, isCurrentVersion }: Props) {
  const { t } = useTranslation();
  const [aiSceneId, setAiSceneId] = useState<number>(scenes[0]?.id ?? 0);
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");

  const gearSummary = useMemo(() => {
    const bodies = new Set<string>();
    const lenses = new Set<string>();
    for (const sh of shots) {
      bodies.add(sh.camera_body);
      lenses.add(`${sh.focal_length_mm}mm`);
    }
    return { bodies: Array.from(bodies), lenses: Array.from(lenses) };
  }, [shots]);

  function exportCsv() {
    const header = ["Scene", "Shot", "Size", "Camera", "Focal(mm)", "T-Stop", "Dist(m)", "Sharp Zone", "Description"];
    const rows = shots.map((sh) => [
      sh.scene_number ?? "",
      sh.shot_number,
      sh.shot_size,
      sh.camera_body,
      sh.focal_length_mm,
      sh.aperture_f,
      sh.subject_distance_m,
      sh.optics ? `${sh.optics.near_limit_m}m-${sh.optics.far_limit_m ?? "inf"}m` : "",
      `"${(sh.description || "").replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dr_screenplay_shotlist.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <h2 className="text-[var(--text-xl)] font-semibold tracking-tight">{t("shotlist.title")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          {scenes.length > 0 && isCurrentVersion && !onSetLock && (
            <>
              <select
                value={aiSceneId || scenes[0]?.id || ""}
                onChange={(e) => setAiSceneId(Number(e.target.value))}
                className="min-w-[230px] max-w-[320px] truncate rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 pr-6 text-[var(--text-xs)]"
              >
                {scenes.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    Sc {sc.scene_number}: {sc.heading}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const target = aiSceneId || scenes[0]?.id;
                  if (!target) return;
                  setBusy(true);
                  try {
                    await api.aiGenerateShots(versionId, target);
                    await onRefresh();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[var(--text-xs)] font-medium hover:bg-[var(--bg-elevated)]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                {t("aiDrawer.autoShots")}
              </button>
            </>
          )}
          <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium ${viewMode === "cards" ? "bg-[var(--accent-gold)] text-[#0A0D12]" : "text-[var(--text-secondary)]"}`}
            >
              <LayoutGrid className="h-3 w-3" /> Storyboard
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium ${viewMode === "table" ? "bg-[var(--accent-gold)] text-[#0A0D12]" : "text-[var(--text-secondary)]"}`}
            >
              <List className="h-3 w-3" /> Table
            </button>
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[var(--text-xs)] font-medium hover:bg-[var(--bg-elevated)]"
          >
            <Download className="h-3.5 w-3.5" />
            {t("shotlist.exportCsv")}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="pc-btn-primary inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-[var(--text-xs)]"
          >
            <Printer className="h-3.5 w-3.5" />
            {t("shotlist.print")}
          </button>
        </div>
      </div>

      {/* Auto-Compiled Gear Kit */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <h3 className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          {t("shotlist.gearSummary")}
        </h3>
        <div className="mt-2 flex flex-wrap gap-2 text-[var(--text-xs)] tabular-nums">
          {gearSummary.bodies.length === 0 && gearSummary.lenses.length === 0 ? (
            <span className="text-[var(--text-muted)]">
              No camera bodies or prime lenses compiled yet — add shots below to auto-build your rental kit.
            </span>
          ) : (
            <>
              {gearSummary.bodies.map((b) => (
                <span key={b} className="rounded bg-[var(--bg-elevated)] px-2.5 py-1 font-medium text-[var(--text-primary)]">
                  {b}
                </span>
              ))}
              {gearSummary.lenses.map((l) => (
                <span key={l} className="rounded border border-[var(--border-subtle)] px-2.5 py-1 font-medium text-[var(--text-secondary)]">
                  {l} Prime
                </span>
              ))}
            </>
          )}
        </div>
      </div>

      {shots.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <Camera className="mb-3 h-9 w-9 text-[var(--accent-gold)]" />
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">No shots planned yet</h3>
          <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">
            Generate a starter shot list (Wide, Medium, Close-Up + lens kit) from your scenes, or block shots in OpticStage 3D.
          </p>
          {scenes.length > 0 && isCurrentVersion && !onSetLock && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const target = aiSceneId || scenes[0]?.id;
                if (!target) return;
                setBusy(true);
                try {
                  await api.aiGenerateShots(versionId, target);
                  await onRefresh();
                } finally {
                  setBusy(false);
                }
              }}
              className="pc-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {busy ? "Generating Shots..." : "Auto-Generate Starter Shots"}
            </button>
          )}
        </div>
      ) : viewMode === "cards" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shots.map((sh) => {
            const sizeScale =
              /CU|ECU|MCU/i.test(sh.shot_size) ? "scale-125" : /WS|ELS|WIDE/i.test(sh.shot_size) ? "scale-75" : "scale-100";
            return (
              <div
                key={sh.id}
                className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] transition hover:border-[var(--accent-gold)]"
              >
                {/* 16:9 Viewfinder Storyboard Frame */}
                <div className="relative aspect-video bg-gradient-to-br from-[#0D131D] via-[#090C11] to-[#151821] p-3">
                  {/* Rule of Thirds Grid */}
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-20">
                    <div className="border-r border-b border-[var(--accent-gold)]" />
                    <div className="border-r border-b border-[var(--accent-gold)]" />
                    <div className="border-b border-[var(--accent-gold)]" />
                    <div className="border-r border-b border-[var(--accent-gold)]" />
                    <div className="border-r border-b border-[var(--accent-gold)]" />
                    <div className="border-b border-[var(--accent-gold)]" />
                  </div>
                  {/* Framing Silhouette */}
                  <div className={`flex h-full items-center justify-center ${sizeScale}`}>
                    <div className="flex flex-col items-center gap-1 rounded-lg border border-[var(--accent-gold)]/40 bg-[var(--accent-gold)]/10 px-4 py-2 text-center">
                      <Camera className="h-4 w-4 text-[var(--accent-gold)]" />
                      <span className="text-[10px] font-bold tracking-widest text-[var(--accent-gold)]">{sh.shot_size}</span>
                    </div>
                  </div>
                  <span className="absolute left-2.5 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-gold)]">
                    SC {sh.scene_number} · {sh.shot_number}
                  </span>
                  <span className="absolute right-2.5 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-teal)]">
                    {sh.focal_length_mm}mm · f/{sh.aperture_f}
                  </span>
                  {sh.optics && (
                    <span className="absolute bottom-2 left-2.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-emerald-300">
                      DoF: {sh.optics.near_limit_m}m–{sh.optics.far_limit_m ?? "∞"}m
                    </span>
                  )}
                </div>
                <div className="space-y-1.5 p-3 text-xs">
                  <div className="flex items-center justify-between font-semibold text-[var(--text-primary)]">
                    <span>{sh.camera_body}</span>
                    {!onSetLock && isCurrentVersion && !sh.scene_locked && (
                      <button
                        type="button"
                        aria-label={`Delete shot ${sh.shot_number}`}
                        onClick={() => api.deleteShot(sh.id).then(onRefresh)}
                        className="text-[var(--text-muted)] hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="line-clamp-2 text-[11px] text-[var(--text-secondary)]">{sh.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
      <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <table className="w-full text-left text-[var(--text-xs)] tabular-nums">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3">Scene / Shot</th>
              <th className="px-4 py-3">{t("shotlist.cameraBody")}</th>
              <th className="px-4 py-3">{t("shotlist.lens")}</th>
              <th className="px-4 py-3">{t("shotlist.aperture")}</th>
              <th className="px-4 py-3">{t("shotlist.dofRange")}</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {shots.map((sh) => (
              <tr key={sh.id} className="hover:bg-[var(--bg-elevated)]/40">
                <td className="px-4 py-3 font-semibold">
                  Sc {sh.scene_number} · {sh.shot_number} ({sh.shot_size})
                  {sh.scene_locked ? <Lock className="ml-1.5 inline h-3 w-3 text-amber-400" /> : null}
                </td>
                <td className="px-4 py-3">{sh.camera_body}</td>
                <td className="px-4 py-3">{sh.focal_length_mm}mm</td>
                <td className="px-4 py-3">f/{sh.aperture_f}</td>
                <td className="px-4 py-3 text-emerald-300">
                  {sh.optics ? `${sh.optics.near_limit_m}m – ${sh.optics.far_limit_m ?? "∞"}m` : "—"}
                </td>
                <td className="px-4 py-3 text-[var(--text-secondary)]">{sh.description}</td>
                <td className="px-4 py-3 text-right">
                  {!onSetLock && isCurrentVersion && !sh.scene_locked && (
                    <button
                      type="button"
                      aria-label={`Delete shot ${sh.shot_number}`}
                      onClick={() => api.deleteShot(sh.id).then(onRefresh)}
                      className="text-[var(--text-muted)] hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}
