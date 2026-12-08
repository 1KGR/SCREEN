import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Lock, Printer, Sparkles, Trash2 } from "lucide-react";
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
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-xs)]"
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
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[var(--text-xs)] font-medium hover:bg-[var(--bg-elevated)]"
          >
            <Download className="h-3.5 w-3.5" />
            {t("shotlist.exportCsv")}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="pc-btn-primary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[var(--text-xs)]"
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
        </div>
      </div>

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
    </div>
  );
}
