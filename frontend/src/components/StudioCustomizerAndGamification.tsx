import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, Flame, Palette, SlidersHorizontal, Sparkles, Target } from "lucide-react";

export type StudioAccentId = "gold" | "teal" | "crimson" | "cobalt";

interface StudioPrefs {
  accent: StudioAccentId;
  dailyGoal: number;
  cardColumns: 2 | 3;
}

const ACCENT_PRESETS: Record<
  StudioAccentId,
  { label: string; hex: string; soft: string }
> = {
  gold: { label: "Cinema Gold", hex: "#E5A93B", soft: "rgba(229, 169, 59, 0.14)" },
  teal: { label: "Optical Teal", hex: "#38B2AC", soft: "rgba(56, 178, 172, 0.14)" },
  crimson: { label: "Nolan Crimson", hex: "#E05A4F", soft: "rgba(224, 90, 79, 0.14)" },
  cobalt: { label: "Cobalt Slate", hex: "#60A5FA", soft: "rgba(96, 165, 250, 0.14)" },
};

const PREFS_KEY = "dr_screenplay_studio_prefs_v1";

function loadPrefs(): StudioPrefs {
  if (typeof window === "undefined") return { accent: "gold", dailyGoal: 500, cardColumns: 3 };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { accent: "gold", dailyGoal: 500, cardColumns: 3 };
    return { accent: "gold", dailyGoal: 500, cardColumns: 3, ...JSON.parse(raw) };
  } catch {
    return { accent: "gold", dailyGoal: 500, cardColumns: 3 };
  }
}

function applyAccentCss(accent: StudioAccentId) {
  if (typeof document === "undefined") return;
  const preset = ACCENT_PRESETS[accent] ?? ACCENT_PRESETS.gold;
  document.documentElement.style.setProperty("--accent-gold", preset.hex);
  document.documentElement.style.setProperty("--accent-amber", preset.hex);
  document.documentElement.style.setProperty("--btn-primary-bg", preset.hex);
}

interface Props {
  projectCount: number;
  totalScenes: number;
  todayWords: number;
  allTimeWords: number;
  streakDays: number;
  onDailyGoalChange?: (goal: number) => void;
  onColumnsChange?: (cols: 2 | 3) => void;
}

export const StudioCustomizerAndGamification: React.FC<Props> = ({
  projectCount,
  totalScenes,
  todayWords,
  allTimeWords,
  streakDays,
  onDailyGoalChange,
  onColumnsChange,
}) => {
  const [prefs, setPrefs] = useState<StudioPrefs>(() => loadPrefs());
  const [customizerOpen, setCustomizerOpen] = useState(false);

  useEffect(() => {
    applyAccentCss(prefs.accent);
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
    onDailyGoalChange?.(prefs.dailyGoal);
    onColumnsChange?.(prefs.cardColumns);
  }, [prefs, onDailyGoalChange, onColumnsChange]);

  // Director XP & Rank calculation
  const xp = projectCount * 120 + totalScenes * 25 + Math.floor(allTimeWords / 20) + streakDays * 80;
  const level = Math.max(1, Math.floor(xp / 500) + 1);
  const xpIntoLevel = xp % 500;
  const xpPct = Math.min(100, Math.round((xpIntoLevel / 500) * 100));

  const rankTitle =
    level >= 8
      ? "Auteur Director"
      : level >= 5
      ? "Showrunner"
      : level >= 3
      ? "Assistant Director"
      : "First-Time Storyteller";

  const goalPct = Math.min(100, Math.round((todayWords / Math.max(1, prefs.dailyGoal)) * 100));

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Director Rank & XP Progress */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            <span className="font-cinema text-xs font-bold text-[var(--text-primary)]">
              LVL {level} · {rankTitle}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="h-2 w-32 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#38B2AC] to-[var(--accent-gold)] transition-all duration-300"
                style={{ width: `${Math.max(6, xpPct)}%` }}
              />
            </div>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {xp} XP ({xpIntoLevel}/500)
            </span>
          </div>

          <div className="hidden items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[10px] text-[var(--accent-teal)] sm:inline-flex">
            <Target className="h-3 w-3" />
            Daily Goal: {goalPct}%
          </div>
        </div>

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

      {/* Quests & Badges Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          {quests.map((q) => (
            <span
              key={q.id}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 ${
                q.done
                  ? "border-[#38B2AC]/50 bg-[#38B2AC]/10 text-[#38B2AC]"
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

      {/* Interactive Studio Customizer Drawer */}
      {customizerOpen && (
        <div className="grid gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-3">
          {/* 1. Accent Color Picker */}
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <Palette className="h-3.5 w-3.5 text-[var(--accent-gold)]" /> Studio Accent Color
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(ACCENT_PRESETS) as StudioAccentId[]).map((id) => {
                const p = ACCENT_PRESETS[id];
                const active = prefs.accent === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPrefs((prev) => ({ ...prev, accent: id }))}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] transition ${
                      active
                        ? "border-[var(--text-primary)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.hex }} />
                    {p.label}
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
                  onClick={() => setPrefs((prev) => ({ ...prev, dailyGoal: goal }))}
                  className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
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
            <div className="flex gap-2">
              {([3, 2] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() => setPrefs((prev) => ({ ...prev, cardColumns: cols }))}
                  className={`rounded-md border px-3 py-1 text-[11px] transition ${
                    prefs.cardColumns === cols
                      ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {cols === 3 ? "Compact (3 Columns)" : "Wide Cards (2 Columns)"}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
