import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Bookmark, Columns2, LayoutGrid, Lock, Moon, Plus, Settings, Sun, Unlock, X } from "lucide-react";
import { REVISION_COLOR_HEX } from "../../lib/optics";
import type { SceneItem, ScreenplayVersion } from "../../lib/types";
import type { PageViewMode, PaperAppearance, ThumbnailMode } from "./types";

interface SettingsModalProps {
  open: boolean;
  appearance: PaperAppearance;
  pageMode: PageViewMode;
  thumbnailMode: ThumbnailMode;
  language: string;
  onSetLock: boolean;
  onChangeAppearance: (a: PaperAppearance) => void;
  onChangePageMode: (m: PageViewMode) => void;
  onChangeThumbnailMode: (t: ThumbnailMode) => void;
  onToggleLanguage: () => void;
  onToggleOnSetLock: () => void;
  onClose: () => void;
}

export function ScriptationSettingsModal({
  open,
  appearance,
  pageMode,
  thumbnailMode,
  language,
  onSetLock,
  onChangeAppearance,
  onChangePageMode,
  onChangeThumbnailMode,
  onToggleLanguage,
  onToggleOnSetLock,
  onClose,
}: SettingsModalProps) {
  const { t } = useTranslation();
  const [section, setSection] = useState<"appearance" | "general" | "safety">("appearance");

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Internal Left Sidebar (matches Scriptation Settings modal) */}
        <div className="w-48 border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
          <div className="mb-4 flex items-center gap-2 text-sm font-bold">
            <Settings className="h-4 w-4 text-[var(--accent-amber)]" />
            {t("scriptation.settingsTitle")}
          </div>
          <div className="space-y-1 text-xs">
            {(
              [
                ["appearance", t("scriptation.settingsAppearance")],
                ["general", t("scriptation.settingsGeneral")],
                ["safety", t("scriptation.settingsSafety")],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`w-full rounded-lg px-3 py-2 text-left font-medium ${
                  section === id ? "pc-btn-primary" : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold capitalize">{section}</h3>
            <button type="button" onClick={onClose} aria-label="Close settings">
              <X className="h-4 w-4" />
            </button>
          </div>

          {section === "appearance" && (
            <div className="space-y-4 text-xs">
              <div>
                <p className="mb-2 font-semibold text-[var(--text-muted)]">Paper Appearance</p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["day", "Day (White)", Sun, "#ffffff", "#18181b"],
                      ["sepia", "Sepia", Sun, "#f7f0df", "#2c241b"],
                      ["night", "Night", Moon, "#171a21", "#f1f5f9"],
                    ] as const
                  ).map(([id, label, Icon, bg, fg]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangeAppearance(id)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 font-semibold ${
                        appearance === id ? "ring-2 ring-amber-400" : ""
                      }`}
                      style={{ backgroundColor: bg, color: fg, borderColor: "#475569" }}
                    >
                      <Icon className="h-4 w-4" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === "general" && (
            <div className="space-y-4 text-xs">
              <div>
                <p className="mb-2 font-semibold text-[var(--text-muted)]">Page Mode</p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["single", t("scriptation.viewSingle")],
                      ["spread", t("scriptation.viewSpread")],
                      ["reader", t("scriptation.viewReader")],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangePageMode(id)}
                      className={`rounded-lg border px-3 py-2 font-semibold ${
                        pageMode === id ? "pc-btn-primary" : "border-[var(--border-strong)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 font-semibold text-[var(--text-muted)]">Thumbnails Bar</p>
                <div className="grid grid-cols-3 gap-2">
                  {(["floating", "docked", "none"] as const).map((tm) => (
                    <button
                      key={tm}
                      type="button"
                      onClick={() => onChangeThumbnailMode(tm)}
                      className={`rounded-lg border px-3 py-2 font-semibold capitalize ${
                        thumbnailMode === tm ? "pc-btn-primary" : "border-[var(--border-strong)]"
                      }`}
                    >
                      {tm}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 font-semibold text-[var(--text-muted)]">Language</p>
                <button
                  type="button"
                  onClick={onToggleLanguage}
                  className="rounded-lg border border-[var(--border-strong)] px-4 py-2 font-semibold"
                >
                  {language === "ta" ? "தமிழ் (Switch to English)" : "English (தமிழுக்கு மாற்று)"}
                </button>
              </div>
            </div>
          )}

          {section === "safety" && (
            <div className="space-y-3 text-xs">
              <p className="text-[var(--text-secondary)]">{t("app.onSetLockHint")}</p>
              <button
                type="button"
                onClick={onToggleOnSetLock}
                className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 font-semibold ${
                  onSetLock ? "border-amber-500 bg-amber-500/20 text-amber-300" : "border-[var(--border-strong)]"
                }`}
              >
                {onSetLock ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                {onSetLock ? t("app.onSetLockOn") : t("app.onSetLockOff")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface PageManagerModalProps {
  open: boolean;
  scenes: SceneItem[];
  version: ScreenplayVersion;
  bookmarkedIds: Set<number>;
  pageMode: PageViewMode;
  onSelectPage: (sceneId: number, enableSpread?: boolean) => void;
  onClose: () => void;
}

export function PageManagerModal({
  open,
  scenes,
  version,
  bookmarkedIds,
  onSelectPage,
  onClose,
}: PageManagerModalProps) {
  const { t } = useTranslation();
  if (!open) return null;

  const revHex = REVISION_COLOR_HEX[version.revision_color] ?? "#f8fafc";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="max-h-[85vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-5 w-5 text-[var(--accent-amber)]" />
            <h2 className="text-lg font-bold">{t("scriptation.pageManager")}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close page manager">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {scenes.map((sc) => (
            <div
              key={sc.id}
              className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
              style={{ borderTopWidth: 5, borderTopColor: revHex }}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectPage(sc.id, false);
                  onClose();
                }}
                className="text-left"
              >
                <div className="flex items-center justify-between text-xs font-bold text-[var(--accent-sky)]">
                  <span>Page {sc.scene_number}</span>
                  {bookmarkedIds.has(sc.id) && <Bookmark className="h-3.5 w-3.5 fill-red-500 text-red-500" />}
                </div>
                <p className="font-screenplay mt-1 line-clamp-2 text-xs font-semibold">{sc.heading}</p>
                <p className="font-screenplay mt-1 line-clamp-3 text-[11px] text-[var(--text-muted)]">
                  {sc.body_text}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectPage(sc.id, true);
                  onClose();
                }}
                className="mt-3 inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--border-strong)] py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              >
                <Columns2 className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                <Plus className="h-3 w-3" />
                {t("scriptation.addFacingSpread")}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
