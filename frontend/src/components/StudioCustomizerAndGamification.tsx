import React, { useEffect, useRef, useState } from "react";
import {
  Award,
  CheckCircle2,
  Compass,
  Flame,
  Palette,
  Play,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import {
  ACCENT_PRESETS,
  applyStudioAccentCss,
  computeRetentionSummary,
  loadStudioPrefs,
  pickDirectorsSpark,
  saveStudioPrefs,
  subscribeStudioPrefs,
  type StudioAccentId,
  type StudioPrefs,
} from "../studio/retentionStore";

export type { StudioAccentId };

interface Props {
  projectCount: number;
  totalScenes: number;
  todayWords: number;
  weekWords?: number;
  allTimeWords: number;
  streakDays: number;
  onDailyGoalChange?: (goal: number) => void;
  onColumnsChange?: (cols: 2 | 3) => void;
  onResumeProject?: (projectId: number) => void;
}

export const StudioCustomizerAndGamification: React.FC<Props> = ({
  projectCount,
  totalScenes,
  todayWords,
  weekWords = 0,
  allTimeWords,
  streakDays,
  onDailyGoalChange,
  onColumnsChange,
  onResumeProject,
}) => {
  const [prefs, setPrefs] = useState<StudioPrefs>(() => loadStudioPrefs());
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [sparkSeed, setSparkSeed] = useState(0);
  const [sparkOpen, setSparkOpen] = useState(false);
  const customizerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (customizerOpen) {
      customizerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [customizerOpen]);

  useEffect(() => {
    applyStudioAccentCss(prefs.accent);
    onDailyGoalChange?.(prefs.dailyGoal);
    onColumnsChange?.(prefs.cardColumns);
  }, [prefs.accent, prefs.dailyGoal, prefs.cardColumns, onDailyGoalChange, onColumnsChange]);

  useEffect(() => subscribeStudioPrefs(setPrefs), []);

  const updatePrefs = (patch: Partial<StudioPrefs>) => {
    const next = saveStudioPrefs(patch);
    setPrefs(next);
  };

  const summary = computeRetentionSummary({
    projectCount,
    totalScenes,
    allTimeWords,
    todayWords,
    streakDays,
    dailyGoal: prefs.dailyGoal,
    sessionSeconds: prefs.sessionSeconds,
  });

  const quests = [
    {
      id: "slate",
      label: "Create First Slate",
      done: projectCount >= 1,
      reward: "+120 XP",
    },
    {
      id: "feature",
      label: "Build 30+ Scenes",
      done: totalScenes >= 30,
      reward: "+250 XP",
    },
    {
      id: "daily",
      label: `Hit ${prefs.dailyGoal} Words Today`,
      done: todayWords >= prefs.dailyGoal,
      reward: "+150 XP",
    },
  ];

  const badges = [
    { id: "first", label: "First Slate", unlocked: projectCount >= 1, hint: "Create or import 1 project" },
    { id: "feature50", label: "50-Scene Feature", unlocked: totalScenes >= 50, hint: "Reach 50+ total scenes" },
    { id: "streak", label: "Rolling Streak", unlocked: streakDays >= 1, hint: "Write on consecutive days" },
    { id: "scribe", label: "1K Words", unlocked: allTimeWords >= 1000, hint: "Write 1,000+ studio words" },
  ];

  return (
    <section className="mb-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      {/* Top Row: Unified Rank + XP + Streak Shield + Guided/Director Mode + Customizer */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            <span className="font-cinema text-xs font-bold text-[var(--text-primary)]">
              LVL {summary.level} · {summary.rankTitle}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="h-2 w-28 overflow-hidden rounded-full border border-[#2C2C2E] bg-[#0A0A0A]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#B87D14] via-[#FDB833] to-[#FFE19C] shadow-[0_0_10px_rgba(253,184,51,0.32)] transition-all duration-300"
                style={{ width: `${Math.max(6, summary.xpPct)}%` }}
              />
            </div>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {summary.xp} XP ({summary.xpIntoLevel}/500)
            </span>
          </div>

          <div className="hidden items-center gap-1.5 rounded-full border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1 text-[10px] text-[#A1A1AA] sm:inline-flex">
            <Target className="h-3 w-3 text-[#FDB833]" />
            Daily Goal: {summary.goalPct}%
          </div>

          <div
            title="Protects your writing streak if you miss 1 day"
            className="hidden items-center gap-1 rounded-full border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1 text-[10px] text-[#A1A1AA] md:inline-flex"
          >
            <Shield className="h-3 w-3 text-[#FDB833]" />
            {prefs.streakShields} Streak Shield
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Guided Writer vs Pro Director Progressive Disclosure Toggle */}
          <button
            type="button"
            onClick={() => updatePrefs({ guidedMode: !prefs.guidedMode })}
            title="Guided Mode simplifies toolbars and coaches beginners; Director Mode unlocks all pro tools"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              prefs.guidedMode
                ? "border-[#F5F5F7]/40 bg-[#F5F5F7]/10 text-[#F5F5F7]"
                : "border-[var(--accent-gold)]/60 bg-[var(--accent-gold)]/12 text-[var(--accent-gold)]"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            {prefs.guidedMode ? "Guided Mode" : "Director Mode"}
          </button>

          {/* Variable Reward: Director's Spark */}
          <button
            type="button"
            onClick={() => {
              setSparkSeed((s) => s + 1);
              setSparkOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)]"
          >
            <Zap className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            Director&apos;s Spark
          </button>

          {/* Customize Studio Toggle */}
          <button
            type="button"
            onClick={() => setCustomizerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              customizerOpen
                ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--text-primary)]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Customize Studio
          </button>
        </div>
      </div>

      {/* Continue Your Scene Hook + Variable Spark Banner */}
      {(prefs.lastScene || sparkOpen) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
          {prefs.lastScene && onResumeProject ? (
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-gold)]">
                Continue Scene {Math.max(1, Number(prefs.lastScene.sceneNumber) || 1)}
              </span>
              <span className="font-medium text-[var(--text-primary)] truncate max-w-[320px]">
                {prefs.lastScene.projectTitle} — {prefs.lastScene.slugline}
              </span>
              <button
                type="button"
                onClick={() => onResumeProject(prefs.lastScene!.projectId)}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-gold)] px-2.5 py-1 text-[11px] font-semibold text-[#0B0D12] hover:opacity-90"
              >
                <Play className="h-3 w-3" />
                Resume
              </button>
            </div>
          ) : (
            <div />
          )}

          {sparkOpen && (
            <div className="flex items-center gap-2 text-[11px] text-[var(--accent-gold)]">
              <Zap className="h-3.5 w-3.5 shrink-0" />
              <span>{pickDirectorsSpark(sparkSeed)}</span>
              <button
                type="button"
                onClick={() => setSparkOpen(false)}
                className="ml-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}

      {/* Quests & Badges Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          {quests.map((q) => (
            <span
              key={q.id}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 ${
                q.done
                  ? "border-[#FDB833]/40 bg-[#FDB833]/10 text-[#FDB833]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
              }`}
            >
              <CheckCircle2 className="h-3 w-3" />
              <span>{q.label}</span>
              <span className="font-mono text-[9px] opacity-80">{q.reward}</span>
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {badges.map((b) => (
            <span
              key={b.id}
              title={`${b.label}: ${b.hint}`}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                b.unlocked
                  ? "border-[var(--accent-gold)]/60 bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] opacity-50"
              }`}
            >
              {b.id === "streak" ? <Flame className="h-2.5 w-2.5" /> : <Award className="h-2.5 w-2.5" />}
              {b.label}
            </span>
          ))}
        </div>
      </div>

      {/* Original Weekly Reel Sprint Progress */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-gold)]">
            Weekly Reel Sprint
          </span>
          <span className="text-[var(--text-muted)]">
            {weekWords.toLocaleString()} / 2,500 script words this 7-day shoot cycle
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-28 overflow-hidden rounded-full border border-[#2C2C2E] bg-[#0A0A0A]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#B87D14] via-[#FDB833] to-[#FFE19C] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.round((weekWords / 2500) * 100))}%` }}
            />
          </div>
          <span className="font-mono text-[10px] text-[var(--accent-gold)]">
            {Math.min(100, Math.round((weekWords / 2500) * 100))}%
          </span>
        </div>
      </div>

      {/* Interactive Studio Customizer Drawer */}
      {customizerOpen && (
        <div
          ref={customizerRef}
          className="grid gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-3"
        >
          {/* 1. Accent Color Picker (clean 2x2 grid so pills never wrap awkwardly) */}
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <Palette className="h-3.5 w-3.5 text-[var(--accent-gold)]" /> Studio Accent Color
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(ACCENT_PRESETS) as StudioAccentId[]).map((id) => {
                const p = ACCENT_PRESETS[id];
                const active = prefs.accent === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updatePrefs({ accent: id })}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] transition ${
                      active
                        ? "border-[var(--text-primary)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.hex }} />
                    <span className="truncate">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Daily Word Target */}
          <div className="space-y-2">
            <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Daily Writing Target
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[250, 500, 1000, 1500].map((goal) => (
                <button
                  key={goal}
                  type="button"
                  onClick={() => updatePrefs({ dailyGoal: goal })}
                  className={`rounded-md border px-2.5 py-1.5 font-mono text-[11px] transition ${
                    prefs.dailyGoal === goal
                      ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {goal} w
                </button>
              ))}
            </div>
          </div>

          {/* 3. Slate Grid Layout */}
          <div className="space-y-2">
            <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Slate Grid Density
            </span>
            <div className="flex flex-wrap gap-2">
              {([3, 2] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() => updatePrefs({ cardColumns: cols })}
                  className={`rounded-md border px-3 py-1.5 text-[11px] transition ${
                    prefs.cardColumns === cols
                      ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {cols === 3 ? "Compact (3 Cols)" : "Wide (2 Cols)"}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
