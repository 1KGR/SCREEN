import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Aperture, BookMarked, Camera, Command, FileText, Ruler, Send, X } from "lucide-react";
import { api } from "../lib/api";
import type { SceneItem } from "../lib/types";

interface DpRecommendation {
  sensor_key: string;
  focal_length_mm: number;
  aperture_f: number;
  subject_distance_m: number;
  lighting_preset: "three_point" | "golden_hour" | "noir" | "neon";
  kelvin: number;
  aspect: "2.39:1" | "1.85:1" | "16:9";
  rationale: string;
}

interface Props {
  open: boolean;
  projectId: number;
  versionId: number;
  activeTab: string;
  activeScene: SceneItem | null;
  geminiKey: string;
  disabled: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onApplyDpPreset: (rec: DpRecommendation) => void;
  onJumpTab: (tab: "scriptation" | "writer" | "proofscript" | "bible" | "optics3d" | "shotlist") => void;
}

export function AiStudioDrawer({
  open,
  projectId,
  versionId,
  activeTab,
  activeScene,
  geminiKey,
  disabled,
  onClose,
  onRefresh,
  onApplyDpPreset,
  onJumpTab,
}: Props) {
  const { t } = useTranslation();
  const [moodPrompt, setMoodPrompt] = useState("");
  const [question, setQuestion] = useState("");
  const [storyPaste, setStoryPaste] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function runDpAdvisor() {
    setBusy(true);
    setStatusMsg("");
    try {
      const rec = await api.aiDpAdvisor(
        projectId,
        {
          scene_heading: activeScene?.heading ?? "",
          scene_body: activeScene?.body_text ?? "",
          mood_prompt: moodPrompt,
        },
        geminiKey || undefined,
      );
      onApplyDpPreset(rec);
      setReplyText(rec.rationale);
      setStatusMsg(`Applied ${rec.focal_length_mm}mm · f/${rec.aperture_f} · ${rec.lighting_preset}`);
      onJumpTab("optics3d");
    } finally {
      setBusy(false);
    }
  }

  async function runAutoLine() {
    if (!activeScene || disabled) return;
    setBusy(true);
    try {
      const lines = await api.aiAutoLine(versionId, activeScene.id);
      await onRefresh();
      setStatusMsg(`Added ${lines.length} coverage tramlines to Scene ${activeScene.scene_number}.`);
      onJumpTab("scriptation");
    } finally {
      setBusy(false);
    }
  }

  async function runAutoShots() {
    if (!activeScene || disabled) return;
    setBusy(true);
    try {
      const shots = await api.aiGenerateShots(versionId, activeScene.id);
      await onRefresh();
      setStatusMsg(`Created ${shots.length} Shot Cards for Scene ${activeScene.scene_number}.`);
      onJumpTab("shotlist");
    } catch (err) {
      setStatusMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function runAiBible() {
    setBusy(true);
    try {
      await api.aiEnrichBible(projectId);
      await onRefresh();
      setStatusMsg("Updated Visual Bible profiles.");
      onJumpTab("bible");
    } finally {
      setBusy(false);
    }
  }

  async function runStoryAppend() {
    if (!storyPaste.trim() || disabled) return;
    setBusy(true);
    try {
      const res = await api.draftAssist(storyPaste, "AI Scene Draft");
      await api.uploadVersion(projectId, { raw_text: res.draft_text, label: "AI Assistant Draft" });
      await onRefresh();
      setStoryPaste("");
      setStatusMsg("Created new screenplay draft.");
      onJumpTab("scriptation");
    } finally {
      setBusy(false);
    }
  }

  async function askCopilot(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setBusy(true);
    try {
      const res = await api.aiCopilot(
        projectId,
        { mode: "doctor_qa", scene_text: activeScene?.body_text ?? "", question: question.trim() },
        geminiKey || undefined,
      );
      setReplyText(res.reply);
      setQuestion("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="fixed top-0 right-0 bottom-0 z-50 flex w-96 max-w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Command className="h-4 w-4 text-[var(--accent-amber)]" />
          <div>
            <h3 className="text-sm font-semibold tracking-tight">{t("aiDrawer.title")}</h3>
            <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
              {activeTab} {activeScene ? `· Sc ${activeScene.scene_number}` : ""}
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close AI Studio Drawer" className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
        {statusMsg && (
          <div className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-primary)]">
            {statusMsg}
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {t("aiDrawer.quickTools")}
          </p>
          <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <button
              type="button"
              disabled={busy || disabled || !activeScene}
              onClick={runAutoLine}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left hover:bg-[var(--bg-elevated)] disabled:opacity-40"
            >
              <Ruler className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <span className="font-medium">{t("aiDrawer.autoLine")}</span>
            </button>

            <button
              type="button"
              disabled={busy || disabled || !activeScene}
              onClick={runAutoShots}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left hover:bg-[var(--bg-elevated)] disabled:opacity-40"
            >
              <Camera className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <span className="font-medium">{t("aiDrawer.autoShots")}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={runAiBible}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left hover:bg-[var(--bg-elevated)] disabled:opacity-40"
            >
              <BookMarked className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <span className="font-medium">{t("aiDrawer.autoBible")}</span>
            </button>
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            <Aperture className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
            {t("aiDrawer.dpAdvisor")}
          </span>
          <input
            value={moodPrompt}
            onChange={(e) => setMoodPrompt(e.target.value)}
            placeholder="Mood (e.g. tense noir night, golden hour)..."
            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 outline-none focus:border-[var(--border-strong)]"
          />
          <button
            type="button"
            disabled={busy}
            onClick={runDpAdvisor}
            className="pc-btn-primary w-full rounded-md py-2 text-xs"
          >
            {t("aiDrawer.applyDp")}
          </button>
        </div>

        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            <FileText className="h-3.5 w-3.5" />
            {t("aiDrawer.storyToScript")}
          </span>
          <textarea
            rows={3}
            value={storyPaste}
            onChange={(e) => setStoryPaste(e.target.value)}
            placeholder="Write or paste story prose (EN / தமிழ்)..."
            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 outline-none focus:border-[var(--border-strong)]"
          />
          <button
            type="button"
            disabled={busy || disabled || !storyPaste.trim()}
            onClick={runStoryAppend}
            className="w-full rounded-md border border-[var(--border-strong)] py-1.5 font-medium hover:bg-[var(--bg-elevated)] disabled:opacity-40"
          >
            Convert to Screenplay
          </button>
        </div>

        <form onSubmit={askCopilot} className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            CraftMind Mentor
          </span>
          <div className="flex gap-1.5">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about scene, lens, or pacing..."
              className="min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 outline-none focus:border-[var(--border-strong)]"
            />
            <button type="submit" disabled={busy} className="pc-btn-primary rounded-md px-3 py-1.5">
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>

        {replyText && (
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 leading-relaxed text-[var(--text-secondary)]">
            {replyText}
          </div>
        )}
      </div>
    </aside>
  );
}
