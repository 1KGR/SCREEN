import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Bookmark,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Layers,
  Lock,
  Merge,
  Pencil,
  Plus,
  RotateCcw,
  Ruler,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../../lib/api";
import { REVISION_COLOR_HEX } from "../../lib/optics";
import type {
  AnnotationItem,
  AnnotationLayer,
  CharacterItem,
  SceneItem,
  ScreenplayVersion,
} from "../../lib/types";

export type SidebarKind = "fileBrowser" | "layers" | "lining" | "outline" | null;

interface Props {
  openSidebar: SidebarKind;
  projectId: number;
  projectTitle: string;
  versions: ScreenplayVersion[];
  activeVersion: ScreenplayVersion;
  scenes: SceneItem[];
  activeScene: SceneItem | null;
  characters: CharacterItem[];
  layers: AnnotationLayer[];
  activeLayerId: number;
  annotations: AnnotationItem[];
  bookmarkedSceneIds: Set<number>;
  disabled: boolean;
  onClose: () => void;
  onBackToHub: () => void;
  onSwitchVersion: (versionId: number) => Promise<void>;
  onSelectScene: (sceneId: number) => void;
  onSelectLayer: (layerId: number) => void;
  onRefresh: () => Promise<void>;
}

export function ScriptationSidebars({
  openSidebar,
  projectId,
  projectTitle,
  versions,
  activeVersion,
  scenes,
  activeScene,
  characters,
  layers,
  activeLayerId,
  annotations,
  bookmarkedSceneIds,
  disabled,
  onClose,
  onBackToHub,
  onSwitchVersion,
  onSelectScene,
  onSelectLayer,
  onRefresh,
}: Props) {
  const { t } = useTranslation();
  const [newLayerName, setNewLayerName] = useState("");
  const [showArchive, setShowArchive] = useState(false);
  const [onlyBookmarks, setOnlyBookmarks] = useState(false);

  // Scriptation Automated Lining form state
  const [slateNum, setSlateNum] = useState("1A");
  const [cameraLabel, setCameraLabel] = useState("WS Master");
  const [lineColor, setLineColor] = useState("#38bdf8");
  const [offCameraSquiggle, setOffCameraSquiggle] = useState(false);
  const [targetLineAnchor, setTargetLineAnchor] = useState("");

  if (!openSidebar) return null;

  const isLeft = openSidebar === "fileBrowser" || openSidebar === "outline";
  const archived = annotations.filter((a) => a.status === "deleted_archive");
  const currentSceneLinings = annotations.filter(
    (a) => a.kind === "lining" && a.scene_id === activeScene?.id && a.status !== "deleted_archive",
  );

  async function handleCreateLayer(e: React.FormEvent) {
    e.preventDefault();
    if (!newLayerName.trim() || disabled) return;
    await api.createLayer(projectId, { name: newLayerName, role: "custom", color_hex: "#a78bfa" });
    setNewLayerName("");
    await onRefresh();
  }

  async function handleMoveLayer(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= layers.length) return;
    await Promise.all([
      api.updateLayer(layers[idx].id, { sort_order: target }),
      api.updateLayer(layers[target].id, { sort_order: idx }),
    ]);
    await onRefresh();
  }

  async function handleGenerateLining(e: React.FormEvent) {
    e.preventDefault();
    if (!activeScene || disabled) return;
    // Use existing DP / Lining layer or active layer
    const liningLayer =
      layers.find((l) => l.role === "dp" || l.name.toLowerCase().includes("lining")) ?? layers[0];
    if (!liningLayer) return;

    const label = `${slateNum.trim()} ${cameraLabel.trim()}${offCameraSquiggle ? " (Off)" : ""}`;
    await api.createAnnotation({
      version_id: activeVersion.id,
      scene_id: activeScene.id,
      layer_id: liningLayer.id,
      kind: "lining",
      anchor_text: targetLineAnchor.trim(),
      note_text: `Slate ${slateNum} · ${cameraLabel}`,
      color_hex: lineColor,
      lining_label: label,
    });
    setTargetLineAnchor("");
    await onRefresh();
  }

  return (
    <div
      onClick={onClose}
      className={`fixed inset-0 z-50 flex bg-black/50 backdrop-blur-[2px] ${
        isLeft ? "justify-start" : "justify-end"
      }`}
    >
    <aside
      onClick={(e) => e.stopPropagation()}
      className={`h-full w-80 overflow-y-auto border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl ${
        isLeft ? "border-r" : "border-l"
      }`}
    >
      {/* FILE BROWSER SIDEBAR */}
      {openSidebar === "fileBrowser" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <h3 className="inline-flex items-center gap-2 text-sm font-bold">
              <FolderOpen className="h-4 w-4 text-[var(--accent-amber)]" />
              {t("scriptation.fileBrowser")}
            </h3>
            <button type="button" onClick={onClose} aria-label="Close sidebar">
              <X className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onBackToHub}
            className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-2 text-left text-xs font-semibold hover:bg-[var(--bg-elevated)]"
          >
            ← {t("app.backToHub")}
          </button>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {projectTitle} · Drafts
            </p>
            <div className="space-y-1.5">
              {versions.map((v) => {
                const hex = REVISION_COLOR_HEX[v.revision_color] ?? "#f8fafc";
                const active = v.id === activeVersion.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onSwitchVersion(v.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${
                      active
                        ? "border-[var(--accent-amber)] bg-[var(--bg-elevated)] font-semibold"
                        : "border-transparent hover:bg-[var(--bg-elevated)]/60"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: hex }} />
                      v{v.version_number} {v.revision_color} — {v.label}
                    </span>
                    {v.is_current ? <span className="text-[10px] text-emerald-400">LIVE</span> : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* LAYERS SIDEBAR */}
      {openSidebar === "layers" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <h3 className="inline-flex items-center gap-2 text-sm font-bold">
              <Layers className="h-4 w-4 text-[var(--accent-amber)]" />
              {t("scriptation.layers")}
            </h3>
            <button type="button" onClick={onClose} aria-label="Close sidebar">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            {layers.map((layer, idx) => {
              const isActive = layer.id === activeLayerId;
              return (
                <div
                  key={layer.id}
                  className={`flex items-center justify-between gap-1 rounded-lg border px-2.5 py-2 text-xs ${
                    isActive ? "border-[var(--accent-amber)] bg-[var(--bg-elevated)]" : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectLayer(layer.id)}
                    className={`flex min-w-0 flex-1 items-center gap-2 text-left ${isActive ? "font-bold" : ""}`}
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: layer.color_hex }} />
                    <span className="truncate">{layer.name}</span>
                    {isActive && <Pencil className="h-3 w-3 shrink-0 text-[var(--accent-amber)]" />}
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <input
                      type="color"
                      aria-label={`Color for ${layer.name}`}
                      value={layer.color_hex}
                      onChange={(e) => api.updateLayer(layer.id, { color_hex: e.target.value }).then(onRefresh)}
                      className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <button type="button" disabled={idx === 0} onClick={() => handleMoveLayer(idx, -1)} className="disabled:opacity-30">
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button type="button" disabled={idx === layers.length - 1} onClick={() => handleMoveLayer(idx, 1)} className="disabled:opacity-30">
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    {layers.length > 1 && (
                      <button
                        type="button"
                        title={t("scriptation.mergeLayer")}
                        onClick={() => {
                          const target = layers.find((l) => l.id !== layer.id);
                          if (target) api.mergeLayers(projectId, layer.id, target.id).then(onRefresh);
                        }}
                        className="hover:text-amber-300"
                      >
                        <Merge className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => api.updateLayer(layer.id, { is_visible: !layer.is_visible }).then(onRefresh)}
                    >
                      {layer.is_visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 opacity-40" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleCreateLayer} className="flex gap-1.5">
            <input
              value={newLayerName}
              onChange={(e) => setNewLayerName(e.target.value)}
              placeholder={t("scriptation.layerName")}
              disabled={disabled}
              className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
            />
            <button type="submit" disabled={disabled} className="pc-btn-primary rounded-lg px-2.5 py-1.5 text-xs">
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <button
              type="button"
              onClick={() => setShowArchive((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-sky)] hover:underline"
            >
              <Archive className="h-3.5 w-3.5" />
              {t("scriptation.deletedArchive")} ({archived.length})
            </button>
            {showArchive && (
              <div className="mt-2 space-y-2">
                {archived.map((a) => (
                  <div key={a.id} className="rounded border border-dashed border-[var(--border-strong)] p-2 text-xs">
                    <p className="text-[var(--text-muted)]">{a.original_scene_heading}</p>
                    <p className="mt-0.5">{a.note_text || a.anchor_text}</p>
                    {!disabled && activeScene && (
                      <button
                        type="button"
                        onClick={() =>
                          api.updateAnnotation(a.id, { status: "active", scene_id: activeScene.id }).then(onRefresh)
                        }
                        className="mt-1 inline-flex items-center gap-1 text-[var(--accent-sky)] hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {t("scriptation.restoreBtn")}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* AUTOMATED LINING SIDEBAR */}
      {openSidebar === "lining" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <h3 className="inline-flex items-center gap-2 text-sm font-bold">
              <Ruler className="h-4 w-4 text-[var(--accent-sky)]" />
              {t("scriptation.liningToolkit")}
            </h3>
            <button type="button" onClick={onClose} aria-label="Close sidebar">
              <X className="h-4 w-4" />
            </button>
          </div>

          {activeScene && (
            <div className="rounded-lg bg-[var(--bg-canvas)] p-2.5 text-xs">
              <span className="font-semibold text-[var(--accent-amber)]">Scene {activeScene.scene_number}</span>
              <p className="font-screenplay mt-0.5 truncate">{activeScene.heading}</p>
              {characters.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {characters.map((c) => (
                    <span key={c.id} className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px]">
                      {c.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleGenerateLining} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[var(--text-muted)]">Slate #</span>
                <input
                  value={slateNum}
                  onChange={(e) => setSlateNum(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1.5"
                />
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Angle / Shot</span>
                <input
                  value={cameraLabel}
                  onChange={(e) => setCameraLabel(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1.5"
                />
              </label>
            </div>

            <div>
              <span className="text-[var(--text-muted)]">Line Color</span>
              <div className="mt-1 flex gap-1.5">
                {["#38bdf8", "#f59e0b", "#34d399", "#f472b6", "#ef4444"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setLineColor(c)}
                    className={`h-5 w-5 rounded-full border ${lineColor === c ? "scale-110 border-white" : "border-black/40"}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2">
              <input
                type="checkbox"
                checked={offCameraSquiggle}
                onChange={(e) => setOffCameraSquiggle(e.target.checked)}
              />
              <span>Off-Camera Dialogue (Squiggle Line)</span>
            </label>

            <input
              value={targetLineAnchor}
              onChange={(e) => setTargetLineAnchor(e.target.value)}
              placeholder="Optional anchor line..."
              className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
            />

            <button type="submit" disabled={disabled || !activeScene} className="pc-btn-primary w-full rounded-lg py-2 font-semibold">
              {t("scriptation.generateTramline")}
            </button>
          </form>

          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
            <p className="text-xs font-semibold text-[var(--text-muted)]">
              Active Scene Tramlines ({currentSceneLinings.length})
            </p>
            {currentSceneLinings.map((ln) => (
              <div key={ln.id} className="flex items-center justify-between rounded bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs">
                <span className="inline-flex items-center gap-2 font-semibold" style={{ color: ln.color_hex }}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ln.color_hex }} />
                  {ln.lining_label}
                </span>
                {!disabled && (
                  <button type="button" onClick={() => api.archiveAnnotation(ln.id).then(onRefresh)} className="text-[var(--text-muted)] hover:text-red-400">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* OUTLINE & BOOKMARKS SIDEBAR */}
      {openSidebar === "outline" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <h3 className="text-sm font-bold">{t("scriptation.outlineBookmarks")}</h3>
            <button type="button" onClick={onClose} aria-label="Close sidebar">
              <X className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setOnlyBookmarks((v) => !v)}
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              onlyBookmarks ? "pc-btn-primary" : "border-[var(--border-strong)]"
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            {onlyBookmarks ? "Showing Bookmarked Only" : "Filter Bookmarks"} ({bookmarkedSceneIds.size})
          </button>

          <div className="space-y-1.5">
            {scenes
              .filter((sc) => !onlyBookmarks || bookmarkedSceneIds.has(sc.id))
              .map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onSelectScene(sc.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs ${
                    sc.id === activeScene?.id
                      ? "border-[var(--accent-amber)] bg-[var(--bg-elevated)] font-semibold"
                      : "border-transparent hover:bg-[var(--bg-elevated)]/60"
                  }`}
                >
                  <span className="truncate">
                    {sc.scene_number}. {sc.heading}
                  </span>
                  <span className="flex items-center gap-1">
                    {bookmarkedSceneIds.has(sc.id) && <Bookmark className="h-3 w-3 fill-red-500 text-red-500" />}
                    {sc.is_locked ? <Lock className="h-3 w-3 text-amber-400" /> : null}
                  </span>
                </button>
              ))}
          </div>
        </div>
      )}
    </aside>
    </div>
  );
}
