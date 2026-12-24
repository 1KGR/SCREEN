import { useEffect, useRef, useState } from "react";
import { Award, Flame, Sparkles, Timer, Zap } from "lucide-react";
import { usePetReaction } from "./DrScreenplayPetDock";
import { playReelChime } from "../lib/cinemaSfx";
import {
  computeRetentionSummary,
  loadStudioPrefs,
  pickDirectorsSpark,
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
  const [prefs, setPrefs] = useState(() => loadStudioPrefs());
  const [sparkText, setSparkText] = useState<string | null>(null);
  const [sparkSeed, setSparkSeed] = useState(0);
  const [milestoneBanner, setMilestoneBanner] = useState<string | null>(null);
  const fired30Ref = useRef(false);
  const celebratedRef = useRef<{ p1: boolean; p2: boolean; sc1: boolean }>({
    p1: wordCount >= 250,
    p2: wordCount >= 500,
    sc1: sceneCount >= 1,
  });

  useEffect(() => subscribeStudioPrefs(setPrefs), []);

  useEffect(() => {
    let msg: string | null = null;
    if (wordCount >= 500 && !celebratedRef.current.p2) {
      celebratedRef.current.p2 = true;
      msg = "Page 2 Complete (500 words)! Daily Goal crushed!";
    } else if (wordCount >= 250 && !celebratedRef.current.p1) {
      celebratedRef.current.p1 = true;
      msg = "Page 1 Complete (250 words)! Keep the momentum!";
    } else if (sceneCount >= 1 && !celebratedRef.current.sc1) {
      celebratedRef.current.sc1 = true;
      msg = "First Scene Locked! Your story has a world.";
    }
    if (!msg) return;
    setMilestoneBanner(msg);
    playReelChime();
    const t = window.setTimeout(() => setMilestoneBanner(null), 4500);
    return () => window.clearTimeout(t);
  }, [wordCount, sceneCount]);

  // Single source of truth: mirrored from the top ● ON AIR project clock
  const seconds = prefs.sessionSeconds || 0;
  useEffect(() => {
    if (seconds >= 1800 && !fired30Ref.current) {
      fired30Ref.current = true;
      playReelChime();
      triggerReaction("celebrate", "30-Minute Fire Mode unlocked! +150 XP!", 3500);
    }
  }, [seconds, triggerReaction]);

  const isFireMode = seconds >= 1800;
  const mins = Math.floor(seconds / 60);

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
        {/* Synced with top ● ON AIR project clock */}
        <div className="flex items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${
              isFireMode
                ? "border-[var(--accent-coral)] bg-[var(--accent-coral)]/15 text-[var(--accent-coral)]"
                : "border-[#2C2C2E] bg-[#0A0A0A] text-[#A1A1AA]"
            }`}
            title="Synced to the top ● ON AIR project clock — click ON AIR to pause or resume"
          >
            {isFireMode ? (
              <Flame className="h-3 w-3 animate-bounce text-[var(--accent-coral)]" />
            ) : (
              <Timer className="h-3 w-3 text-[#FDB833]" />
            )}
            <span>{isFireMode ? "ON FIRE!" : "ON AIR Synced"}</span>
          </div>
        </div>

        {/* Unified Writer Rank & XP Progress + Live Scene Rhythm Ring */}
        <div className="flex items-center gap-2.5">
          {(() => {
            const rhythmPct = Math.min(100, Math.round(((wordCount % 250) / 250) * 100)) || (wordCount > 0 ? 100 : 8);
            const rhythmStage = rhythmPct >= 75 ? "Peak" : rhythmPct >= 35 ? "Turn" : "Setup";
            const dash = `${Math.round((rhythmPct / 100) * 44)} 44`;
            return (
              <div
                title={`Live Scene Rhythm: ${rhythmStage} (${rhythmPct}% of 250-word page beat)`}
                className="hidden items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-0.5 sm:inline-flex"
              >
                <svg className="h-3.5 w-3.5 -rotate-90" viewBox="0 0 18 18">
                  <circle cx="9" cy="9" r="7" fill="none" stroke="#1E2530" strokeWidth="2.2" />
                  <circle
                    cx="9"
                    cy="9"
                    r="7"
                    fill="none"
                    stroke={rhythmStage === "Peak" ? "#FDB833" : "#A1A1AA"}
                    strokeWidth="2.2"
                    strokeDasharray={dash}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="font-mono text-[9.5px] text-[var(--text-secondary)]">{rhythmStage}</span>
              </div>
            );
          })()}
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

      {milestoneBanner && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#FDB833]/40 bg-[#FDB833]/10 px-3 py-1.5 text-[11px] font-semibold text-[#FDB833]">
          <span>
            <Sparkles className="mr-1.5 inline h-3.5 w-3.5" />
            {milestoneBanner}
          </span>
          <button
            type="button"
            onClick={() => setMilestoneBanner(null)}
            className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            Dismiss
          </button>
        </div>
      )}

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
