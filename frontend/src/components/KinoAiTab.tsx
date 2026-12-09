import { useEffect, useRef, useState } from "react";
import { Check, Cpu, GraduationCap, MessageSquare, Send, Sparkles, Wrench } from "lucide-react";
import { api } from "../lib/api";
import { DR_SCREENPLAY_PETS, Pet3DStage, usePetReaction } from "./DrScreenplayPetDock";

export interface KinoIssue {
  id: string;
  title: string;
  line_preview: string;
  why_it_matters: string;
  film_fact: string;
  prompt_question: string;
}

export const KINO_PERSONAS: Array<{ id: string; label: string; badge: string; accent: string }> = [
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

interface Props {
  projectId: number | null;
  projectTitle?: string;
  stage: string;
  sceneText: string;
  geminiKey: string;
  persona: string;
  customPrompt: string;
  issues: KinoIssue[];
  stageTip: string;
  stageFact: string;
  onChangePersona: (nextPersona: string, nextCustom: string) => void;
  onDismissIssue: (id: string) => void;
  onApplyFix?: (fixedText: string) => void;
  onOpenMemoryModal?: () => void;
  onJumpStage?: (tab: "scriptation" | "writer" | "proofscript" | "reports") => void;
}

export function KinoAiTab({
  projectId,
  projectTitle,
  stage,
  sceneText,
  geminiKey,
  persona,
  customPrompt,
  issues,
  stageTip,
  stageFact,
  onChangePersona,
  onDismissIssue,
  onApplyFix,
  onOpenMemoryModal,
  onJumpStage,
}: Props) {
  const { selectedPet, setSelectedPetId, reaction, triggerReaction } = usePetReaction();
  const petMouseRef = useRef({ x: 0, y: 0 });
  const [localCustom, setLocalCustom] = useState(customPrompt);
  const [engineLabel, setEngineLabel] = useState("Ollama (dr-screenplay:latest)");
  const [messages, setMessages] = useState<Array<{ role: "user" | "kino"; text: string; engine?: string }>>([
    {
      role: "kino",
      text: "Welcome to your dedicated Kino AI Studio! Ask me about any scene, character arc, Tamil/English dialogue subtext, lens choice, or StoryPulse weak spot — I'll teach the craft and pull out your best cinema instincts.",
      engine: "kino-mentor",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  // Interactive Mistake Fix
  const [fixingId, setFixingId] = useState<string | null>(null);
  const [userThought, setUserThought] = useState("");
  const [fixResult, setFixResult] = useState<{ reply: string; suggested_fix: string; engine: string } | null>(null);

  useEffect(() => {
    setLocalCustom(customPrompt);
  }, [customPrompt]);

  useEffect(() => {
    api.getAiEngineStatus().then((st) => setEngineLabel(st.active_engine)).catch(() => {});
  }, []);

  const activePersona = KINO_PERSONAS.find((p) => p.id === persona) ?? KINO_PERSONAS[0];

  async function sendQuestion(questionText: string) {
    const q = questionText.trim();
    if (!q || busy) return;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setInput("");
    setBusy(true);
    triggerReaction("thinking", `${selectedPet.name} is thinking through your scene...`, 3500);
    try {
      const res = await api.petCoach(
        {
          stage,
          persona,
          custom_prompt: localCustom,
          project_id: projectId,
          scene_text: sceneText.slice(0, 1400),
          user_question: q,
        },
        geminiKey,
      );
      setMessages((prev) => [...prev, { role: "kino", text: res.reply, engine: res.engine }]);
      triggerReaction("idle", res.reply.slice(0, 110), 2800);
    } finally {
      setBusy(false);
    }
  }

  async function handleCoWriteFix(iss: KinoIssue) {
    setBusy(true);
    triggerReaction("thinking", `${selectedPet.name} is crafting a fix...`, 3500);
    try {
      const res = await api.petCoach(
        {
          stage,
          persona,
          custom_prompt: localCustom,
          project_id: projectId,
          scene_text: sceneText.slice(0, 1400),
          user_thought: userThought,
          mistake_title: iss.title,
          mistake_rule: iss.why_it_matters,
        },
        geminiKey,
      );
      setFixResult(res);
      triggerReaction("celebrate", "Fix ready to preview!", 2200);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* LEFT PANEL: 3D Kino + Personality + Guided Journey */}
      <aside className="space-y-4 lg:col-span-4">
        <div className="flex flex-col items-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 text-center shadow-lg">
          <div className="h-44 w-full">
            <Pet3DStage
              pet={selectedPet}
              reaction={reaction}
              interactiveOrbit
              mouseTargetRef={petMouseRef}
            />
          </div>
          <h2 className="font-display mt-1 text-lg font-bold text-[var(--text-primary)]">
            {selectedPet.name} · {selectedPet.title}
          </h2>
          <span className="mt-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: `${activePersona.accent}22`, color: activePersona.accent }}>
            {activePersona.label} · {activePersona.badge}
          </span>
          {/* 4 Cinema Pet Switcher Pills */}
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {DR_SCREENPLAY_PETS.map((pet) => {
              const active = pet.id === selectedPet.id;
              return (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => {
                    setSelectedPetId(pet.id);
                    triggerReaction("celebrate", `${pet.name} joined your Kino AI room!`, 2400);
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-pill)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {pet.name}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {onOpenMemoryModal && (
              <button
                type="button"
                onClick={onOpenMemoryModal}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--accent-sky)]"
              >
                Memory &amp; Cinema Vault
              </button>
            )}
          </div>
        </div>

        {/* 5-Mode Personality Switcher */}
        <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Pet Character Mode
          </span>
          <select
            aria-label="Kino Tab Personality"
            value={persona}
            onChange={(e) => onChangePersona(e.target.value, localCustom)}
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-semibold"
          >
            {KINO_PERSONAS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} — {p.badge}
              </option>
            ))}
          </select>
          {persona === "custom" && (
            <div className="space-y-2 pt-1">
              <textarea
                rows={3}
                value={localCustom}
                onChange={(e) => setLocalCustom(e.target.value)}
                placeholder="Write how Kino should behave (e.g. A blunt co-director who challenges weak ideas and pulls out my best thoughts)..."
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2"
              />
              <button
                type="button"
                onClick={() => onChangePersona("custom", localCustom)}
                className="pc-btn-primary w-full rounded-lg py-1.5 font-semibold"
              >
                Save Custom Persona
              </button>
            </div>
          )}
        </div>

        {/* Guided 5-Step Journey */}
        <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-amber)]">
            <GraduationCap className="h-4 w-4" />
            Guided Filmmaker Journey
          </div>
          <div className="space-y-1.5">
            {JOURNEY_STEPS.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => st.tab && onJumpStage?.(st.tab)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition ${
                  st.id === stage
                    ? "border border-amber-500/40 bg-amber-500/10 text-[var(--accent-amber)]"
                    : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span className="font-semibold">
                  {st.num}. {st.title}
                </span>
                <span className="text-[10px] opacity-75">{st.why.slice(0, 26)}…</span>
              </button>
            ))}
          </div>
          <p className="pt-1 text-[11px] text-[var(--text-primary)]">{stageTip}</p>
          <p className="text-[11px] italic text-[var(--accent-sky)]">{stageFact}</p>
        </div>
      </aside>

      {/* MAIN WORKSPACE: ChatGPT-Style Cinema Mentor + Live Craft Watchdog */}
      <section className="flex flex-col justify-between space-y-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-amber)]">
              DEDICATED KINO AI WORKSPACE
            </span>
            <h1 className="font-cinema text-xl font-bold">
              {projectTitle ? `Coaching: ${projectTitle}` : "Dr.Screenplay Film-School Mentor"}
            </h1>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1 text-xs">
            <Cpu className="h-3.5 w-3.5 text-[var(--accent-sky)]" />
            {engineLabel}
          </span>
        </div>

        {/* Live Craft Watchdog Issues */}
        {issues.length > 0 && (
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
              <Wrench className="h-3.5 w-3.5" />
              Live Craft Watchdog ({issues.length})
            </span>
            {issues.map((iss) => (
              <div key={iss.id} className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs">
                <strong className="text-amber-200">{iss.title}</strong>
                {iss.line_preview && (
                  <p className="font-screenplay rounded bg-black/30 px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">
                    "{iss.line_preview}"
                  </p>
                )}
                <p className="text-[var(--text-primary)]">{iss.why_it_matters}</p>
                <p className="text-[11px] text-[var(--accent-sky)]">{iss.film_fact}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFixingId(iss.id);
                      setFixResult(null);
                    }}
                    className="pc-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Fix with Kino
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismissIssue(iss.id)}
                    className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 font-semibold"
                  >
                    I'll Fix Myself
                  </button>
                </div>
                {fixingId === iss.id && (
                  <div className="mt-2 space-y-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3">
                    <p className="font-semibold text-[var(--accent-amber)]">{iss.prompt_question}</p>
                    <input
                      value={userThought}
                      onChange={(e) => setUserThought(e.target.value)}
                      placeholder="Your idea / emotion / prop..."
                      className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCoWriteFix(iss)}
                      className="pc-btn-primary rounded-lg px-4 py-1.5 font-semibold disabled:opacity-40"
                    >
                      {busy ? "Teaching & Writing..." : "Co-Write Fix with Kino"}
                    </button>
                    {fixResult && (
                      <div className="space-y-2 pt-1">
                        <p className="text-[var(--text-secondary)]">{fixResult.reply}</p>
                        {fixResult.suggested_fix && (
                          <>
                            <pre className="font-screenplay whitespace-pre-wrap rounded bg-[var(--bg-surface)] p-2.5 text-emerald-200">
                              {fixResult.suggested_fix}
                            </pre>
                            {onApplyFix && (
                              <button
                                type="button"
                                onClick={() => {
                                  onApplyFix(fixResult.suggested_fix);
                                  setFixingId(null);
                                  setFixResult(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-500"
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

        {/* Multi-Turn Cinema Chat */}
        <div className="flex-1 space-y-3 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-xs" style={{ minHeight: 280, maxHeight: 420 }}>
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                  m.role === "user"
                    ? "bg-amber-500/20 text-[var(--text-primary)]"
                    : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                }`}
              >
                <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                {m.engine && <span className="mt-1 block text-[9px] text-[var(--text-muted)]">Engine: {m.engine}</span>}
              </div>
            </div>
          ))}
        </div>

        {/* Starter Prompts + Chat Input */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {[
              "Critique my opening scene and suggest 1 stronger visual turn",
              "How do I structure a killer Interval Block for this story?",
              "Recommend camera lens & lighting mood for my current scene",
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => sendQuestion(chip)}
                className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1 text-[var(--text-secondary)] hover:border-[var(--accent-amber)]"
              >
                {chip}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <MessageSquare className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Kino anything about your script, beats, characters, or pitch..."
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="pc-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              {busy ? "Thinking..." : "Ask Kino"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
