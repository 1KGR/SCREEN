import { useState } from "react";
import { Award, BookOpen, CheckCircle2, Clapperboard, Layers, Sparkles } from "lucide-react";
import { api } from "../lib/api";
import { usePetReaction } from "./DrScreenplayPetDock";

interface Props {
  projectId: number;
  projectTitle?: string;
  scriptText: string;
  geminiKey: string;
  onAdoptStructure?: (frameworkId: string, frameworkName: string) => void;
}

export function CraftAndStructureLab({
  projectId,
  projectTitle = "Your Film",
  scriptText,
  geminiKey,
  onAdoptStructure,
}: Props) {
  const { triggerReaction } = usePetReaction();
  const [busy, setBusy] = useState(false);
  const [comparison, setComparison] = useState<Awaited<ReturnType<typeof api.compareStructures>> | null>(null);

  const firstHeading =
    scriptText
      .split("\n")
      .map((l) => l.trim())
      .find((l) => /^(?:\d+[A-Za-z]?\s+)?(?:INT\.?|EXT\.?|I\/E\.?)\b/i.test(l)) ??
    "INT. MANDAPAM CORRIDOR - NIGHT";

  const craftCards = [
    {
      title: "1. What is STORY?",
      badge: "The Soul & Premise",
      Icon: BookOpen,
      explain:
        "Story is WHAT happens emotionally — Who wants what, what stops them, and how they change by the end.",
      liveExample: `For ${projectTitle}: Your core conflict & character stakes before any camera angle exists.`,
    },
    {
      title: "2. What is a SCENE?",
      badge: "1 Time + 1 Location",
      Icon: Clapperboard,
      explain:
        "A scene is a single continuous dramatic unit in ONE place & time where a character's situation shifts.",
      liveExample: `Your example slugline: "${firstHeading}" — begins late, ends on a turn.`,
    },
    {
      title: "3. What is STRUCTURE?",
      badge: "The Architecture",
      Icon: Layers,
      explain:
        "Structure is the ORDER & RHYTHM you arrange scenes in (e.g. 3-Act, Save the Cat, Hero's Journey, or Non-Linear Interval).",
      liveExample: "Same story told in 3-Act vs Non-Linear Interval creates totally different suspense!",
    },
    {
      title: "4. What is a SCREENPLAY?",
      badge: "The Shooting Blueprint",
      Icon: Sparkles,
      explain:
        "Screenplay is the visual 12pt Courier blueprint (1 page ≈ 1 minute) containing ONLY what can be seen & heard.",
      liveExample: "Action (present tense) + ALL-CAPS CHARACTER + concise (parenthetical) + Dialogue.",
    },
  ];

  async function runCompare() {
    setBusy(true);
    triggerReaction("thinking", "Testing your story across 4 structures & scoring each...", 4000);
    try {
      const res = await api.compareStructures(projectId, scriptText, geminiKey);
      setComparison(res);
      triggerReaction("celebrate", `Best Structure: ${res.best_fit_name}!`, 2800);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Part A: Interactive Cinema School (Story vs Scene vs Structure vs Screenplay) */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 shadow-lg">
        <div className="mb-4">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-teal)]">
            INTERACTIVE CINEMA SCHOOL
          </span>
          <h2 className="font-cinema text-xl font-bold text-[var(--text-primary)]">
            Story vs. Scene vs. Structure vs. Screenplay
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Understand every layer of filmmaking using live examples from your own script.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {craftCards.map(({ title, badge, Icon, explain, liveExample }) => (
            <div
              key={title}
              className="flex flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Icon className="h-4 w-4 text-[var(--accent-gold)]" />
                  <span className="rounded-full bg-[var(--bg-pill)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-teal)]">
                    {badge}
                  </span>
                </div>
                <h3 className="mt-2.5 text-sm font-bold text-[var(--text-primary)]">{title}</h3>
                <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">{explain}</p>
              </div>
              <p className="mt-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2 text-[11px] text-[var(--accent-gold)]">
                {liveExample}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Part B: Multi-Structure Comparison & AI Scoring Arena */}
      <div className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-gold)]">
              MULTI-STRUCTURE AI ARENA
            </span>
            <h2 className="font-cinema text-xl font-bold text-[var(--text-primary)]">
              Confused Which Structure Fits Your Story Best? Let AI Score All 4.
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Tests your script on Save the Cat, Classic 3-Act, Hero's Journey, and Non-Linear / Tamil Interval — and scores every perspective (0–100).
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={runCompare}
            className="pc-btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold disabled:opacity-40"
          >
            <Award className="h-4 w-4" />
            {busy ? "Scoring 4 Structures..." : "Compare & Score All 4 Structures"}
          </button>
        </div>

        {comparison && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--accent-gold)]/50 bg-[var(--accent-gold)]/10 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold uppercase tracking-wider text-[var(--accent-gold)]">
                  Best-Fit Verdict: {comparison.best_fit_name} ({comparison.scene_count} scenes · {comparison.word_count} words)
                </span>
                <span className="text-[11px] text-[var(--accent-teal)]">Engine: {comparison.engine}</span>
              </div>
              <p className="mt-1.5 leading-relaxed text-[var(--text-primary)]">{comparison.verdict_summary}</p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {comparison.frameworks.map((fw, idx) => {
                const isWinner = fw.id === comparison.best_fit_id;
                return (
                  <div
                    key={fw.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-xs ${
                      isWinner
                        ? "border-[var(--accent-gold)] bg-[var(--bg-pill)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                            Rank #{idx + 1} · {fw.best_for}
                          </span>
                          <h3 className="text-base font-bold text-[var(--text-primary)]">{fw.name}</h3>
                        </div>
                        <span className="rounded-xl bg-[var(--accent-gold)] px-3 py-1 text-sm font-extrabold text-[#06080B]">
                          {fw.overall_score}/100
                        </span>
                      </div>

                      {/* 4 Perspective Bars */}
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {[
                          ["Pacing", fw.pacing_score],
                          ["Emotional Payoff", fw.emotional_payoff_score],
                          ["Commercial Hook", fw.commercial_hook_score],
                          ["Interval / Climax", fw.interval_climax_score],
                        ].map(([lbl, val]) => (
                          <div key={String(lbl)} className="rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2">
                            <div className="flex justify-between">
                              <span className="text-[var(--text-secondary)]">{lbl}</span>
                              <span className="font-bold text-[var(--accent-teal)]">{val}</span>
                            </div>
                            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--border-hairline)]">
                              <div className="h-full bg-[var(--accent-teal)]" style={{ width: `${val}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1 text-[11px]">
                        <p className="font-semibold text-[var(--accent-teal)]">Strengths:</p>
                        {fw.pros.map((p, i) => (
                          <p key={i} className="text-[var(--text-primary)]/90">• {p}</p>
                        ))}
                        <p className="pt-1 font-semibold text-[var(--accent-coral)]">Watch-Out:</p>
                        {fw.cons.map((c, i) => (
                          <p key={i} className="text-[var(--text-secondary)]">• {c}</p>
                        ))}
                        <p className="pt-1 text-[10.5px] italic text-[var(--accent-gold)]">
                          Director Tip: {fw.mapping_tip}
                        </p>
                      </div>
                    </div>

                    {onAdoptStructure && (
                      <button
                        type="button"
                        onClick={() => onAdoptStructure(fw.id, fw.name)}
                        className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-gold)]/60 py-1.5 font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold)]/15"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Adopt {fw.name} in Beat Board
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
