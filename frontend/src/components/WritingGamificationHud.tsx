import { useEffect, useRef, useState } from "react";
import { Award, Flame, Sparkles, X, Zap } from "lucide-react";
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

/**
 * Non-intrusive game-style floating toast popup.
 * Replaces the old permanent HUD strip so DraftRoom stays focused & calm,
 * popping in briefly only when the writer hits a real milestone or taps Level/Spark.
 */
export function WritingGamificationHud({
  wordCount,
  sceneCount,
  projectCount = 1,
  streakDays = 0,
}: Props) {
  const { triggerReaction } = usePetReaction();
  const [prefs, setPrefs] = useState(() => loadStudioPrefs());
  const [toast, setToast] = useState<{ title: string; detail: string; kind: "milestone" | "fire" | "spark" } | null>(null);
  const [sparkSeed, setSparkSeed] = useState(0);
  const fired30Ref = useRef(false);
  const celebratedRef = useRef<{ p1: boolean; p2: boolean; sc1: boolean; level: number }>({
    p1: wordCount >= 250,
    p2: wordCount >= 500,
    sc1: sceneCount >= 1,
    level: computeRetentionSummary({
      projectCount,
      totalScenes: sceneCount,
      allTimeWords: wordCount,
      todayWords: wordCount,
      streakDays,
      dailyGoal: loadStudioPrefs().dailyGoal,
      sessionSeconds: loadStudioPrefs().sessionSeconds || 0,
    }).level,
  });

  useEffect(() => subscribeStudioPrefs(setPrefs), []);

  const summary = computeRetentionSummary({
    projectCount,
    totalScenes: sceneCount,
    allTimeWords: wordCount,
    todayWords: wordCount,
    streakDays,
    dailyGoal: prefs.dailyGoal,
    sessionSeconds: prefs.sessionSeconds || 0,
  });

  useEffect(() => {
    let nextToast: typeof toast = null;
    if (summary.level > celebratedRef.current.level) {
      celebratedRef.current.level = summary.level;
      nextToast = {
        kind: "milestone",
        title: `LVL ${summary.level} UNLOCKED · ${summary.rankTitle}`,
        detail: `${summary.xp} XP · ${summary.xpIntoLevel}/500 to next level`,
      };
    } else if (wordCount >= 500 && !celebratedRef.current.p2) {
      celebratedRef.current.p2 = true;
      nextToast = {
        kind: "milestone",
        title: "Page 2 Complete · +150 XP",
        detail: "500 words hit — daily writing goal crushed!",
      };
    } else if (wordCount >= 250 && !celebratedRef.current.p1) {
      celebratedRef.current.p1 = true;
      nextToast = {
        kind: "milestone",
        title: "Page 1 Complete · +80 XP",
        detail: "250 words on the page. Keep the momentum!",
      };
    } else if (sceneCount >= 1 && !celebratedRef.current.sc1) {
      celebratedRef.current.sc1 = true;
      nextToast = {
        kind: "milestone",
        title: "First Scene Locked · +50 XP",
        detail: "Your story now has a live world.",
      };
    }
    if (!nextToast) return;
    setToast(nextToast);
    playReelChime();
    const t = window.setTimeout(() => setToast(null), 4800);
    return () => window.clearTimeout(t);
  }, [wordCount, sceneCount, summary.level, summary.rankTitle, summary.xp, summary.xpIntoLevel]);

  const seconds = prefs.sessionSeconds || 0;
  useEffect(() => {
    if (seconds >= 1800 && !fired30Ref.current) {
      fired30Ref.current = true;
      playReelChime();
      triggerReaction("celebrate", "30-Minute Fire Mode unlocked! +150 XP!", 3500);
      setToast({
        kind: "fire",
        title: "30m Fire Streak · +150 XP",
        detail: "Half an hour of uninterrupted writing!",
      });
    }
  }, [seconds, triggerReaction]);

  // Allow any button in DraftRoom to summon a Director's Spark popup via custom event
  useEffect(() => {
    const onSpark = () => {
      setSparkSeed((s) => {
        const next = s + 1;
        setToast({
          kind: "spark",
          title: `Director's Spark · LVL ${summary.level}`,
          detail: pickDirectorsSpark(next),
        });
        return next;
      });
    };
    window.addEventListener("dr-screenplay-spark", onSpark);
    return () => window.removeEventListener("dr-screenplay-spark", onSpark);
  }, [summary.level, sparkSeed]);

  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-5 z-50 w-[300px] max-w-[calc(100vw-2.5rem)] rounded-xl border border-[#FDB833]/55 bg-[#161618]/95 p-3.5 text-[#F5F5F7] shadow-[0_12px_40px_rgba(0,0,0,0.65),0_0_18px_rgba(253,184,51,0.18)] backdrop-blur-md transition-all"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#FDB833]/40 bg-[#FDB833]/15 text-[#FDB833]">
            {toast.kind === "fire" ? (
              <Flame className="h-4 w-4" />
            ) : toast.kind === "spark" ? (
              <Zap className="h-4 w-4" />
            ) : (
              <Award className="h-4 w-4" />
            )}
          </span>
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#FDB833]">
              {toast.title}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-[#D4D4D8]">{toast.detail}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setToast(null)}
          aria-label="Dismiss popup"
          className="rounded p-0.5 text-[#71717A] transition hover:text-[#F5F5F7]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#2C2C2E] pt-2">
        <span className="inline-flex items-center gap-1 font-mono text-[9.5px] text-[#A1A1AA]">
          <Sparkles className="h-2.5 w-2.5 text-[#FDB833]" />
          LVL {summary.level} · {summary.xp} XP
        </span>
        <div className="h-1.5 w-24 overflow-hidden rounded-full border border-[#2C2C2E] bg-[#0A0A0A]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#B87D14] via-[#FDB833] to-[#FFE19C] transition-all duration-300"
            style={{ width: `${Math.max(8, summary.xpPct)}%` }}
          />
        </div>
      </div>
    </div>
  );
}
