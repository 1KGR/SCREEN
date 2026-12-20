// src/studio/retentionStore.ts

export type StudioAccentId = "gold" | "teal" | "crimson" | "cobalt";

export interface LastEditedScene {
  projectId: number;
  projectTitle: string;
  sceneNumber: string;
  slugline: string;
  updatedAt: number;
}

export interface StudioPrefs {
  accent: StudioAccentId;
  dailyGoal: number;
  cardColumns: 2 | 3;
  guidedMode: boolean;
  streakShields: number;
  sessionSeconds: number;
  lastScene?: LastEditedScene | null;
}

export const ACCENT_PRESETS: Record<
  StudioAccentId,
  { label: string; hex: string; soft: string }
> = {
  gold: { label: "Cinema Gold", hex: "#E5A93B", soft: "rgba(229, 169, 59, 0.14)" },
  teal: { label: "Optical Teal", hex: "#38B2AC", soft: "rgba(56, 178, 172, 0.14)" },
  crimson: { label: "Nolan Crimson", hex: "#E05A4F", soft: "rgba(224, 90, 79, 0.14)" },
  cobalt: { label: "Cobalt Slate", hex: "#60A5FA", soft: "rgba(96, 165, 250, 0.14)" },
};

const PREFS_KEY = "dr_screenplay_studio_prefs_v1";
const RETENTION_EVENT = "dr-screenplay-retention-change";

const DEFAULT_PREFS: StudioPrefs = {
  accent: "gold",
  dailyGoal: 500,
  cardColumns: 3,
  guidedMode: true,
  streakShields: 1,
  sessionSeconds: 0,
  lastScene: null,
};

export function loadStudioPrefs(): StudioPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveStudioPrefs(patch: Partial<StudioPrefs>): StudioPrefs {
  const next = { ...loadStudioPrefs(), ...patch };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(RETENTION_EVENT, { detail: next }));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function subscribeStudioPrefs(cb: (prefs: StudioPrefs) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb(loadStudioPrefs());
  window.addEventListener(RETENTION_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(RETENTION_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function applyStudioAccentCss(accent: StudioAccentId) {
  if (typeof document === "undefined") return;
  const preset = ACCENT_PRESETS[accent] ?? ACCENT_PRESETS.gold;
  document.documentElement.style.setProperty("--accent-gold", preset.hex);
  document.documentElement.style.setProperty("--accent-amber", preset.hex);
  document.documentElement.style.setProperty("--btn-primary-bg", preset.hex);
}

export interface RetentionSummary {
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpPct: number;
  rankTitle: string;
  dailyGoal: number;
  goalPct: number;
}

export function computeRetentionSummary(input: {
  projectCount: number;
  totalScenes: number;
  allTimeWords: number;
  todayWords: number;
  streakDays: number;
  dailyGoal: number;
  sessionSeconds?: number;
}): RetentionSummary {
  const sessionBonus = Math.floor((input.sessionSeconds ?? 0) / 60) * 3;
  const xp =
    Math.max(0, input.projectCount) * 120 +
    Math.max(0, input.totalScenes) * 25 +
    Math.floor(Math.max(0, input.allTimeWords) / 20) +
    Math.max(0, input.streakDays) * 80 +
    sessionBonus;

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

  const dailyGoal = Math.max(100, input.dailyGoal || 500);
  const goalPct = Math.min(100, Math.round((Math.max(0, input.todayWords) / dailyGoal) * 100));

  return { xp, level, xpIntoLevel, xpPct, rankTitle, dailyGoal, goalPct };
}

const DIRECTORS_SPARKS = [
  "Subtext Twist: Make your protagonist hide a physical object in their pocket before speaking.",
  "Cut-First Rule: Delete the first 2 lines of dialogue—start the scene mid-action instead.",
  "Sound Hook: Introduce an off-screen sound (phone buzz, temple bell, distant siren) before anyone speaks.",
  "Obstacle Flip: Give the listener a secret reason to say 'No' to whatever the hero asks.",
  "Visual Reveal: Show the character's stress through a prop (shaking keys, spilling tea) — zero dialogue.",
  "Tanglish Rhythm: Keep the line under 8 words. Real people interrupt each other under pressure.",
];

export function pickDirectorsSpark(seedIndex?: number): string {
  const idx =
    typeof seedIndex === "number"
      ? Math.abs(seedIndex) % DIRECTORS_SPARKS.length
      : Math.floor(Math.random() * DIRECTORS_SPARKS.length);
  return DIRECTORS_SPARKS[idx];
}
