import { useEffect, useState } from "react";
import { Check, Eye, EyeOff, Film, GraduationCap, MessageSquare, Send, Sparkles, Wrench, X } from "lucide-react";
import { api } from "../lib/api";

interface Props {
  projectId: number | null;
  stage: string;
  sceneText: string;
  geminiKey: string;
  onApplyFix?: (fixedText: string) => void;
  onOpenMemoryModal?: () => void;
  onJumpStage?: (tab: "scriptation" | "writer" | "proofscript" | "reports") => void;
}

const PERSONA_OPTIONS: Array<{ id: string; label: string; badge: string; accent: string }> = [
  { id: "nerd_mentor", label: "Nerd Cinephile", badge: "Trivia & Lenses", accent: "#38bdf8" },
  { id: "strict_prof", label: "Strict Film Prof", badge: "No-Mercy Craft", accent: "#ef4444" },
  { id: "hype_director", label: "Hype Co-Director", badge: "Bold Energy", accent: "#f59e0b" },
  { id: "zen_doctor", label: "Zen Script Doctor", badge: "Subtext First", accent: "#34d399" },
  { id: "custom", label: "Custom Personality", badge: "Your Prompt", accent: "#a855f7" },
];

const JOURNEY_STEPS: Array<{ id: string; num: number; title: string; why: string; tab?: "writer" | "scriptation" | "proofscript" | "reports" }> = [
  { id: "hub", num: 1, title: "Concept & Style", why: "Pick Cinema Style & Language Mix first." },
  { id: "writer", num: 2, title: "Story Bible & Beats", why: "Lock Logline & Beat Sheet before pages.", tab: "writer" },
  { id: "scriptation", num: 3, title: "1st Draft & Folio", why: "Write visual scenes & mark blocking notes.", tab: "scriptation" },
  { id: "proofscript", num: 4, title: "StoryPulse Audit", why: "Check pacing, dialogue split & matrix.", tab: "proofscript" },
  { id: "reports", num: 5, title: "Bound Script & Pitch", why: "Export Creator/Producer PDFs & Bind.", tab: "reports" },
];

export function KinoTeachingPet({
  projectId,
  stage,
  sceneText,
  geminiKey,
  onApplyFix,
  onOpenMemoryModal,
  onJumpStage,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [persona, setPersona] = useState("nerd_mentor");
  const [customPrompt, setCustomPrompt] = useState("");
  const [issues, setIssues] = useState<Array<{
    id: string;
    title: string;
    line_preview: string;
    why_it_matters: string;
    film_fact: string;
    prompt_question: string;
  }>>([]);
  const [stageTip, setStageTip] = useState("Click '+ New Project' or 'AI From Story' — I'll guide you step by step.");
  const [stageFact, setStageFact] = useState("Film Fact: Great screenplays show emotion through physical props & behavior.");

  // Interactive Fix Flow
  const [fixingIssueId, setFixingIssueId] = useState<string | null>(null);
  const [userThought, setUserThought] = useState("");
  const [fixResult, setFixResult] = useState<{ reply: string; suggested_fix: string; engine: string } | null>(null);

  // Live Chat
  const [chatInput, setChatInput] = useState("");
  const [chatReply, setChatReply] = useState<{ reply: string; engine: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.getPetSettings().then((s) => {
      setPersona(s.persona || "nerd_mentor");
      setCustomPrompt(s.custom_prompt || "");
      setHidden(Boolean(s.hidden));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      api
        .auditLiveCraft({ stage, scene_text: stage === "writer" ? sceneText : "", project_id: projectId })
        .then((res) => {
          setIssues(res.issues);
          setStageTip(res.stage_tip);
          setStageFact(res.stage_fact);
        })
        .catch(() => {});
    }, 900);
    return () => window.clearTimeout(id);
  }, [stage, sceneText, projectId]);

  const activePersona = PERSONA_OPTIONS.find((p) => p.id === persona) ?? PERSONA_OPTIONS[0];

  async function persistSettings(nextPersona: string, nextCustom: string, nextHidden: boolean) {
    setPersona(nextPersona);
    setCustomPrompt(nextCustom);
    setHidden(nextHidden);
    await api.savePetSettings({ persona: nextPersona, custom_prompt: nextCustom, hidden: nextHidden }).catch(() => {});
  }

  async function handleAskKino(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    setBusy(true);
    try {
      const res = await api.petCoach(
        {
          stage,
          persona,
          custom_prompt: customPrompt,
          project_id: projectId,
          scene_text: sceneText.slice(0, 1200),
          user_question: chatInput,
        },
        geminiKey,
      );
      setChatReply({ reply: res.reply, engine: res.engine });
      setChatInput("");
    } finally {
      setBusy(false);
    }
  }

  async function handleCoWriteFix(issue: (typeof issues)[number]) {
    setBusy(true);
    try {
      const res = await api.petCoach(
        {
          stage,
          persona,
          custom_prompt: customPrompt,
          project_id: projectId,
          scene_text: sceneText.slice(0, 1200),
          user_thought: userThought,
          mistake_title: issue.title,
          mistake_rule: issue.why_it_matters,
        },
        geminiKey,
      );
      setFixResult(res);
    } finally {
      setBusy(false);
    }
  }

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => persistSettings(persona, customPrompt, false)}
        className="fixed bottom-4 right-4 z-50 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-xl hover:border-[var(--accent-amber)]"
      >
        <Eye className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
        Show Kino Pet
      </button>
    );
  }

  const cloudHeadline = issues.length > 0 ? `${issues.length} Craft Alert: ${issues[0].title}` : stageTip;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      {/* EXPANDED AI TEACHING DOCK */}
      {expanded && (
        <div className="max-h-[82vh] w-[min(92vw,420px)] overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 text-xs shadow-2xl">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-7 w-7 items-center justify-center rounded-full font-bold text-black"
                style={{ backgroundColor: activePersona.accent }}
              >
                K
              </span>
              <div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Kino · AI Film-School Pet
                </h3>
                <span className="text-[10px] font-semibold" style={{ color: activePersona.accent }}>
                  {activePersona.label} · {activePersona.badge}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {onOpenMemoryModal && (
                <button
                  type="button"
                  onClick={onOpenMemoryModal}
                  className="rounded-lg border border-[var(--border-strong)] px-2 py-1 text-[10px] font-semibold hover:border-[var(--accent-sky)]"
                >
                  Memory &amp; Vault
                </button>
              )}
              <button
                type="button"
                aria-label="Hide Kino Pet"
                onClick={() => {
                  setExpanded(false);
                  persistSettings(persona, customPrompt, true);
                }}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                title="Hide Pet"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Collapse Kino"
                onClick={() => setExpanded(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Personality Selector + Custom Prompt */}
          <div className="mt-3 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Pet Character Mode
              </span>
              <select
                aria-label="Pet Personality"
                value={persona}
                onChange={(e) => persistSettings(e.target.value, customPrompt, false)}
                className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold"
              >
                {PERSONA_OPTIONS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            {persona === "custom" && (
              <div className="space-y-1.5">
                <textarea
                  rows={2}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Describe how Kino should behave (e.g. A blunt co-director who challenges weak ideas and pulls out my best thoughts)..."
                  className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => persistSettings("custom", customPrompt, false)}
                  className="rounded border border-[var(--border-strong)] px-2.5 py-1 text-[10px] font-semibold hover:border-[var(--accent-amber)]"
                >
                  Save Custom Persona
                </button>
              </div>
            )}
          </div>

          {/* Guided Film-School Journey */}
          <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-amber)]">
              <GraduationCap className="h-3.5 w-3.5" />
              Guided Filmmaker Journey
            </div>
            <div className="flex flex-wrap gap-1">
              {JOURNEY_STEPS.map((st) => {
                const active = st.id === stage;
                return (
                  <button
                    key={st.id}
                    type="button"
                    title={st.why}
                    onClick={() => st.tab && onJumpStage?.(st.tab)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      active
                        ? "bg-amber-500/20 text-[var(--accent-amber)] ring-1 ring-amber-500/50"
                        : "bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {st.num}. {st.title}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-primary)]">{stageTip}</p>
            <p className="mt-1 text-[10px] italic text-[var(--accent-sky)]">{stageFact}</p>
          </div>

          {/* Live Craft Watchdog (Mistakes + Interactive Fix) */}
          {issues.length > 0 && (
            <div className="mt-3 space-y-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                <Wrench className="h-3 w-3" />
                Live Craft Watchdog ({issues.length})
              </span>
              {issues.map((iss) => (
                <div key={iss.id} className="space-y-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <strong className="text-amber-200">{iss.title}</strong>
                  </div>
                  {iss.line_preview && (
                    <p className="font-screenplay rounded bg-black/30 px-2 py-1 text-[10px] text-[var(--text-secondary)]">
                      "{iss.line_preview}"
                    </p>
                  )}
                  <p className="text-[11px] text-[var(--text-primary)]">{iss.why_it_matters}</p>
                  <p className="text-[10px] text-[var(--accent-sky)]">{iss.film_fact}</p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setFixingIssueId(iss.id);
                        setFixResult(null);
                      }}
                      className="pc-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    >
                      <Sparkles className="h-3 w-3" />
                      Fix with Kino
                    </button>
                    <button
                      type="button"
                      onClick={() => setIssues((prev) => prev.filter((x) => x.id !== iss.id))}
                      className="rounded-lg border border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-semibold"
                    >
                      I'll Fix Myself
                    </button>
                  </div>

                  {fixingIssueId === iss.id && (
                    <div className="mt-2 space-y-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5">
                      <p className="font-semibold text-[var(--accent-amber)]">{iss.prompt_question}</p>
                      <input
                        value={userThought}
                        onChange={(e) => setUserThought(e.target.value)}
                        placeholder="Your idea / emotion / prop (optional)..."
                        className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCoWriteFix(iss)}
                        className="pc-btn-primary w-full rounded-lg py-1.5 font-semibold disabled:opacity-40"
                      >
                        {busy ? "Teaching & Writing..." : "Co-Write Fix with Kino"}
                      </button>
                      {fixResult && (
                        <div className="space-y-1.5 pt-1">
                          <p className="text-[11px] text-[var(--text-secondary)]">{fixResult.reply}</p>
                          {fixResult.suggested_fix && (
                            <>
                              <pre className="font-screenplay whitespace-pre-wrap rounded bg-[var(--bg-canvas)] p-2 text-[11px] text-emerald-200">
                                {fixResult.suggested_fix}
                              </pre>
                              {onApplyFix && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onApplyFix(fixResult.suggested_fix);
                                    setFixingIssueId(null);
                                    setFixResult(null);
                                  }}
                                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-emerald-600 py-1.5 font-semibold text-white hover:bg-emerald-500"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Apply Fix to DraftRoom
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Live Ask Kino Mentor Chat */}
          <form onSubmit={handleAskKino} className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <label className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <MessageSquare className="h-3 w-3 text-[var(--accent-sky)]" />
              Ask Kino Anything (Craft, Scenes, Lenses, Pitch)
            </label>
            <div className="flex gap-1.5">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask Kino (e.g. How do I build interval tension?)..."
                className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]"
              />
              <button
                type="submit"
                disabled={busy || !chatInput.trim()}
                className="pc-btn-primary inline-flex items-center rounded-lg px-3 py-1.5 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
            {chatReply && (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-[11px]">
                <p className="whitespace-pre-wrap text-[var(--text-primary)]">{chatReply.reply}</p>
                <span className="mt-1 block text-[9px] text-[var(--text-muted)]">Engine: {chatReply.engine}</span>
              </div>
            )}
          </form>
        </div>
      )}

      {/* STORY CLOUD + FLOATING MASCOT */}
      {!expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          onMouseEnter={() => setExpanded(true)}
          className={`max-w-[280px] rounded-2xl border px-3.5 py-2 text-left text-[11px] shadow-xl transition hover:scale-[1.02] ${
            issues.length > 0
              ? "border-amber-400/70 bg-amber-950/90 text-amber-100"
              : "border-[var(--border-strong)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)]"
          }`}
        >
          <span className="block text-[9px] font-bold uppercase tracking-wider text-[var(--accent-amber)]">
            Kino · {activePersona.label}
          </span>
          <span className="line-clamp-2 font-medium">{cloudHeadline}</span>
        </button>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Open Kino Teaching Pet"
          onClick={() => setExpanded((v) => !v)}
          className="group relative flex h-13 w-13 items-center justify-center rounded-full border-2 bg-[var(--bg-surface)] p-2 shadow-2xl transition hover:scale-105"
          style={{ borderColor: activePersona.accent }}
        >
          {/* Custom SVG Cinema Owl / Clapboard Mascot */}
          <svg viewBox="0 0 48 48" className="h-9 w-9" aria-hidden="true">
            <rect x="8" y="6" width="32" height="8" rx="2" fill={activePersona.accent} />
            <path d="M12 6 L18 14 M24 6 L30 14 M36 6 L40 12" stroke="#0b0d13" strokeWidth="2.5" />
            <circle cx="24" cy="29" r="14" fill="#181c28" stroke={activePersona.accent} strokeWidth="2" />
            <circle cx="19" cy="27" r="4" fill="#f8fafc" />
            <circle cx="29" cy="27" r="4" fill="#f8fafc" />
            <circle cx={persona === "strict_prof" ? 19 : 20} cy="27" r="2" fill="#0b0d13" />
            <circle cx={persona === "strict_prof" ? 29 : 30} cy="27" r="2" fill="#0b0d13" />
            <path d="M22 33 L24 36 L26 33 Z" fill="#f59e0b" />
          </svg>
          {issues.length > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-[10px] font-extrabold text-black">
              {issues.length}
            </span>
          )}
        </button>
        <span className="sr-only">
          <Film className="h-3 w-3" />
        </span>
      </div>
    </div>
  );
}
