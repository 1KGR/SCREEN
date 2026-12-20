import { useEffect, useRef, useState } from "react";
import { Award, Flame, Pause, Play, Sparkles, Timer, Zap } from "lucide-react";
import { usePetReaction } from "./DrScreenplayPetDock";
import { playReelChime } from "../lib/cinemaSfx";
import {
  computeRetentionSummary,
  loadStudioPrefs,
  pickDirectorsSpark,
  saveStudioPrefs,
  subscribeStudioPrefs,
} from "../studio/retentionStore";

interface Props {
  wordCount: number;
  sceneCount: number;
  projectCount?: number;
  streakDays?: number;
}

export function WritingGamificationHud({
  wordCount,
  sceneCount,
  projectCount = 1,
  streakDays = 0,
}: Props) {
  const { triggerReaction } = usePetReaction();
  const [running, setRunning] = useState(true);
  const [prefs, setPrefs] = useState(() => loadStudioPrefs());
  const [seconds, setSeconds] = useState<number>(() => {
    const savedPrefs = loadStudioPrefs();
    if (savedPrefs.sessionSeconds > 0) return savedPrefs.sessionSeconds;
    try {
      const saved = window.localStorage.getItem("dr_writing_session_sec_v1");
      return saved ? Math.max(0, Number(saved) || 0) : 0;
    } catch {
      return 0;
    }
  });
  const [sparkText, setSparkText] = useState<string | null>(null);
  const [sparkSeed, setSparkSeed] = useState(0);
  const fired30Ref = useRef(false);

  useEffect(() => subscribeStudioPrefs(setPrefs), []);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSeconds((prev) => {
        const next = prev + 1;
        try {
          window.localStorage.setItem("dr_writing_session_sec_v1", String(next));
          if (next % 10 === 0) {
            saveStudioPrefs({ sessionSeconds: next });
          }
        } catch {
          // ignore
        }
        if (next === 1800 && !fired30Ref.current) {
          fired30Ref.current = true;
          playReelChime();
          triggerReaction("celebrate", "30-Minute Fire Mode unlocked! +150 XP!", 3500);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, triggerReaction]);

  const isFireMode = seconds >= 1800;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const formattedTime = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const summary = computeRetentionSummary({
    projectCount,
    totalScenes: sceneCount,
    allTimeWords: wordCount,
    todayWords: wordCount,
    streakDays,
    dailyGoal: prefs.dailyGoal,
    sessionSeconds: seconds,
  });

  const microQuest =
    wordCount < 150
      ? `Quest: Write ${150 - wordCount} more words (+50 XP)`
      : !isFireMode
        ? `Quest: ${Math.max(1, 30 - mins)}m to 30m Fire Streak (+150 XP)`
        : "Fire Mode Active! Lock 1 scene for +80 XP";

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/80 px-3 py-1.5 text-[11px]">
        {/* Live Writing Stopwatch + 30-Min Fire Animation */}
        <div className="flex items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono font-bold transition ${
              isFireMode
                ? "animate-pulse border-[var(--accent-coral)] bg-[var(--accent-coral)]/20 text-[var(--accent-coral)] shadow-[0_0_16px_rgba(224,90,79,0.45)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-pill)] text-[var(--accent-gold)]"
            }`}
            title="Write 30+ mins to ignite Fire Mode (+150 XP)"
          >
            {isFireMode ? (
              <Flame className="h-3.5 w-3.5 animate-bounce text-[var(--accent-coral)]" />
            ) : (
              <Timer className="h-3.5 w-3.5" />
            )}
            <span>{formattedTime}</span>
            {isFireMode && <span className="font-sans text-[10px] uppercase">ON FIRE!</span>}
          </div>
          <button
            type="button"
            onClick={() => setRunning((v) => !v)}
            aria-label={running ? "Pause Writing Timer" : "Resume Writing Timer"}
            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-pill)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
        </div>

        {/* Unified Writer Rank & XP Progress */}
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-gold)]">
            <Award className="h-3.5 w-3.5" />
            LVL {summary.level} · {summary.rankTitle} · {summary.xp} XP
          </span>
          <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-[var(--border-hairline)] sm:block">
            <div
              className="h-full rounded-full bg-[var(--accent-teal)] transition-all duration-500"
              style={{ width: `${summary.xpPct}%` }}
            />
          </div>
        </div>

        {/* Micro-Quest Pill + Director's Spark */}
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-teal)]/40 bg-[var(--accent-teal)]/10 px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--accent-teal)]">
            <Sparkles className="h-3 w-3" />
            {microQuest}
          </span>
          <button
            type="button"
            onClick={() => {
              const nextSeed = sparkSeed + 1;
              setSparkSeed(nextSeed);
              setSparkText(pickDirectorsSpark(nextSeed));
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--accent-gold)] hover:border-[var(--accent-gold)]"
          >
            <Zap className="h-3 w-3" />
            Spark
          </button>
        </div>
      </div>

      {sparkText && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--accent-gold)]/30 bg-[var(--accent-gold)]/10 px-3 py-1.5 text-[11px] text-[var(--accent-gold)]">
          <span>
            <strong className="mr-1.5">Director&apos;s Spark:</strong>
            {sparkText}
          </span>
          <button
            type="button"
            onClick={() => setSparkText(null)}
            className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}
