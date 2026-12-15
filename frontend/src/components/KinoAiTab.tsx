import { useEffect, useRef, useState } from "react";
import {
  Check,
  Cpu,
  Download,
  FilePlus2,
  MessageSquarePlus,
  PanelLeft,
  Paperclip,
  Printer,
  Send,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import { DR_SCREENPLAY_PETS, usePetReaction } from "./DrScreenplayPetDock";
import {
  blocksToFdxXml,
  blocksToFountain,
  buildBoundScriptHtml,
  parseFountainToBlocks,
  triggerFileDownload,
} from "../cinema/cinemaStudioEngine";
import { parseRawTreatment } from "../utils/treatmentParser";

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

interface AiMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  engine?: string;
  attachmentName?: string;
  artifactScript?: string | null;
  applied?: boolean;
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: number;
  messages: AiMessage[];
}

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

const STARTER_PROMPTS = [
  "Convert my entire treatment / script into proper WGA Fountain format",
  "Create a tense new scene with sharp Tamil/Tanglish subtext",
  "Critique my opening scene and rewrite it with stronger visual action",
  "Build a complete ready-to-pitch screenplay scene sequence",
];

function createEmptyThread(): ChatThread {
  return {
    id: `thread-${Date.now()}`,
    title: "New Cinema AI Session",
    updatedAt: Date.now(),
    messages: [
      {
        id: "welcome",
        role: "assistant",
        text: "I'm **Dr.Screenplay AI** — your cinema co-writer & script doctor. Paste a story, attach a `.txt` / `.docx` / `.pdf` / `.fdx` file, or tell me what scene to build. Every script I generate includes 1-click **Apply to DraftRoom**, **White & Nolan Red PDF**, **`.fdx`**, and **`.fountain`** exports.",
        engine: "dr-screenplay-ai",
      },
    ],
  };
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
  onDismissIssue,
  onApplyFix,
  onOpenMemoryModal,
  onJumpStage,
}: Props) {
  const { selectedPet, setSelectedPetId, triggerReaction } = usePetReaction();
  const storageKey = `dr_screenplay_ai_threads_${projectId ?? "global"}_v1`;

  const [threads, setThreads] = useState<ChatThread[]>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatThread[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [createEmptyThread()];
  });

  const [activeThreadId, setActiveThreadId] = useState<string>(() => threads[0]?.id ?? "");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [watchdogOpen, setWatchdogOpen] = useState(false);
  const [engineLabel, setEngineLabel] = useState("Auto Hybrid (Ollama / Gemini)");
  const [input, setInput] = useState("");
  const [attachedFile, setAttachedFile] = useState<{ name: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0];

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(threads.slice(0, 12)));
    } catch {
      // ignore
    }
  }, [threads, storageKey]);

  useEffect(() => {
    api
      .getAiEngineStatus()
      .then((st) => setEngineLabel(st.active_engine))
      .catch(() => {});
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages.length]);

  async function handleAttachFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    try {
      if (/\.(txt|md|fountain)$/i.test(file.name)) {
        const txt = await file.text();
        setAttachedFile({ name: file.name, text: txt.trim() });
      } else {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/api/ai/extract-file", { method: "POST", body: form });
        if (!res.ok) throw new Error(`Upload failed (${res.status})`);
        const data = (await res.json()) as { filename: string; text: string };
        setAttachedFile({ name: data.filename, text: data.text });
      }
    } catch (err) {
      appendMessage({
        id: `err-${Date.now()}`,
        role: "assistant",
        text: `Could not read file: ${(err as Error).message}`,
      });
    } finally {
      setBusy(false);
    }
  }

  function appendMessage(msg: AiMessage) {
    setThreads((prev) =>
      prev.map((th) =>
        th.id === activeThread.id
          ? {
              ...th,
              updatedAt: Date.now(),
              title:
                th.messages.length <= 1 && msg.role === "user"
                  ? msg.text.slice(0, 34)
                  : th.title,
              messages: [...th.messages, msg],
            }
          : th,
      ),
    );
  }

  async function handleSend(promptText: string) {
    const cleanPrompt = promptText.trim();
    if ((!cleanPrompt && !attachedFile) || busy) return;

    const userDisplay = cleanPrompt || `Format and convert attached file: ${attachedFile?.name}`;
    const combinedContext = attachedFile
      ? `${attachedFile.text}\n\nUSER INSTRUCTION: ${userDisplay}`
      : sceneText;

    appendMessage({
      id: `u-${Date.now()}`,
      role: "user",
      text: userDisplay,
      attachmentName: attachedFile?.name,
    });
    setInput("");
    const currentAttachment = attachedFile;
    setAttachedFile(null);
    setBusy(true);
    triggerReaction("thinking", `${selectedPet.name} is drafting your screenplay response...`, 4000);

    try {
      const wantsScriptBuild =
        Boolean(currentAttachment) ||
        /\b(convert|format|entire script|full script|create|write|scene|rewrite|treatment|pdf|fountain|fdx)\b/i.test(
          userDisplay,
        );

      if (projectId && wantsScriptBuild) {
        const res = await api.runAiDirector(
          projectId,
          {
            command: userDisplay,
            script_text: combinedContext,
            preserve_native_tone: true,
          },
          geminiKey || undefined,
        );
        const sanitized = res.generated_text
          ? blocksToFountain(parseFountainToBlocks(res.generated_text))
          : null;

        appendMessage({
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          engine: res.engine,
          artifactScript: sanitized,
        });
        triggerReaction("celebrate", "Script artifact ready to apply or download!", 2400);
      } else {
        const res = await api.petCoach(
          {
            stage,
            persona,
            custom_prompt: customPrompt,
            project_id: projectId,
            scene_text: (combinedContext || "").slice(0, 1800),
            user_question: userDisplay,
          },
          geminiKey,
        );
        appendMessage({
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          engine: res.engine,
        });
        triggerReaction("idle", res.reply.slice(0, 100), 2600);
      }
    } catch (err) {
      appendMessage({
        id: `e-${Date.now()}`,
        role: "assistant",
        text: `Error: ${(err as Error).message}`,
      });
    } finally {
      setBusy(false);
    }
  }

  function exportArtifactPdf(scriptBody: string, stock: "nolan-red" | "white") {
    const parsed = parseRawTreatment(scriptBody);
    const title = (projectTitle || parsed.title || "DR SCREENPLAY DRAFT").toUpperCase();
    const html = buildBoundScriptHtml({
      title,
      writtenBy: "Screenwriter",
      directedBy: "Director",
      draftLabel: stock === "nolan-red" ? "Nolan Red Anti-Leak" : "Master Draft",
      revisionStock: stock,
      watermarkText: stock === "nolan-red" ? "CONFIDENTIAL — DR.SCREENPLAY STUDIO" : "",
      logline: parsed.loglineGuess || "Generated inside Dr.Screenplay AI Workspace.",
      synopsis: parsed.scenes.slice(0, 4).map((s) => s.treatmentText).join("\n"),
      characters: [],
      scenes:
        parsed.scenes.length > 0
          ? parsed.scenes.map((s) => ({
              id: s.id,
              sceneNumber: String(s.sceneNumber),
              slugline: s.normalizedSlugline,
              summary: s.treatmentText.split("\n")[0] || s.normalizedSlugline,
              scriptText: `${s.normalizedSlugline}\n\n${s.treatmentText}`,
              estimatedMinutes: s.estimatedMinutes,
            }))
          : [
              {
                id: "s1",
                sceneNumber: "1",
                slugline: "INT. SCREENPLAY DRAFT - NIGHT",
                summary: "Generated script",
                scriptText: scriptBody,
                estimatedMinutes: 2,
              },
            ],
    });
    const win = window.open("", "_blank");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      setTimeout(() => win.print(), 350);
    }
  }

  return (
    <div className="flex h-[calc(100vh-5.5rem)] min-h-[600px] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-2xl">
      {/* Slim Collapsible ChatGPT-Style History Rail */}
      {sidebarOpen && (
        <aside className="flex w-60 shrink-0 flex-col justify-between border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3 text-xs">
          <div className="space-y-3 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                const fresh = createEmptyThread();
                setThreads((prev) => [fresh, ...prev]);
                setActiveThreadId(fresh.id);
              }}
              className="pc-btn-primary flex w-full items-center justify-center gap-1.5 rounded-lg py-2 font-semibold"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              New AI Chat
            </button>

            <div className="space-y-1">
              <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Recent Sessions
              </p>
              {threads.map((th) => {
                const active = th.id === activeThread.id;
                return (
                  <div
                    key={th.id}
                    className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 transition ${
                      active
                        ? "bg-[var(--bg-pill)] text-[var(--accent-gold)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-pill)]/60 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveThreadId(th.id)}
                      className="min-w-0 flex-1 truncate text-left font-medium"
                    >
                      {th.title}
                    </button>
                    {threads.length > 1 && (
                      <button
                        type="button"
                        aria-label="Delete thread"
                        onClick={() => {
                          setThreads((prev) => {
                            const next = prev.filter((x) => x.id !== th.id);
                            if (active && next[0]) setActiveThreadId(next[0].id);
                            return next;
                          });
                        }}
                        className="opacity-0 group-hover:opacity-100 hover:text-[var(--accent-coral)]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {issues.length > 0 && (
              <div className="rounded-xl border border-[var(--accent-coral)]/40 bg-[var(--accent-coral)]/10 p-2.5">
                <button
                  type="button"
                  onClick={() => setWatchdogOpen((v) => !v)}
                  className="flex w-full items-center justify-between font-semibold text-[var(--accent-coral)]"
                >
                  <span className="inline-flex items-center gap-1">
                    <Wrench className="h-3.5 w-3.5" />
                    Watchdog ({issues.length})
                  </span>
                  <span>{watchdogOpen ? "▴" : "▾"}</span>
                </button>
                {watchdogOpen && (
                  <div className="mt-2 space-y-2">
                    {issues.map((iss) => (
                      <div key={iss.id} className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
                        <p className="font-semibold text-[var(--text-primary)]">{iss.title}</p>
                        <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">{iss.why_it_matters}</p>
                        <div className="mt-1.5 flex gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              handleSend(`Fix this issue in my script: ${iss.title} — ${iss.why_it_matters}`)
                            }
                            className="rounded bg-[var(--accent-gold)] px-2 py-0.5 text-[10px] font-bold text-[#06080B]"
                          >
                            Fix with AI
                          </button>
                          <button
                            type="button"
                            onClick={() => onDismissIssue(iss.id)}
                            className="rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[10px]"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5">
            {onOpenMemoryModal && (
              <button
                type="button"
                onClick={onOpenMemoryModal}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-3 py-1.5 text-left font-medium text-[var(--text-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--text-primary)]"
              >
                Memory &amp; Cinema Vault
              </button>
            )}
            {onJumpStage && (
              <button
                type="button"
                onClick={() => onJumpStage("writer")}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-left font-medium text-[var(--accent-teal)] hover:border-[var(--accent-teal)]"
              >
                Open DraftRoom →
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Main ChatGPT / Gemini / Groq Center Workspace */}
      <main className="flex min-w-0 flex-1 flex-col justify-between bg-[var(--bg-panel)]">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle AI History Sidebar"
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-[var(--text-primary)]">
                Dr.Screenplay AI {projectTitle ? `· ${projectTitle}` : ""}
              </h1>
              <p className="text-[10px] text-[var(--text-secondary)]">
                Story → Formatted WGA Script → Downloadable PDF / FDX / Fountain
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Compact Companion Switcher */}
            <div className="hidden items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-pill)] p-0.5 sm:inline-flex">
              {DR_SCREENPLAY_PETS.map((pet) => (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => setSelectedPetId(pet.id)}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition ${
                    pet.id === selectedPet.id
                      ? "bg-[var(--accent-gold)] text-[#06080B]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {pet.name}
                </button>
              ))}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-3 py-1 text-[11px] text-[var(--accent-teal)]">
              <Cpu className="h-3.5 w-3.5" />
              {engineLabel}
            </span>
          </div>
        </header>

        {/* Scrollable Chat Stream */}
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="mx-auto max-w-3xl space-y-5">
            {activeThread.messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[88%] space-y-2.5 rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                    m.role === "user"
                      ? "border border-[var(--accent-gold)]/40 bg-[var(--accent-gold)]/15 text-[var(--text-primary)]"
                      : "w-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-bold uppercase tracking-wider text-[var(--accent-gold)]">
                      {m.role === "user" ? "You" : `${selectedPet.name} · Dr.Screenplay AI`}
                    </span>
                    {m.engine && <span className="text-[var(--accent-teal)]">{m.engine}</span>}
                  </div>

                  {m.attachmentName && (
                    <div className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-teal)]/40 bg-[var(--accent-teal)]/10 px-2 py-0.5 text-[10px] text-[var(--accent-teal)]">
                      <Paperclip className="h-3 w-3" /> {m.attachmentName}
                    </div>
                  )}

                  <p className="whitespace-pre-wrap">{m.text}</p>

                  {/* Inline Downloadable Script Artifact Card */}
                  {m.artifactScript && (
                    <div className="mt-2 space-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent-gold)]">
                          <Sparkles className="h-3.5 w-3.5" />
                          Formatted Screenplay Artifact (WGA Fountain)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {onApplyFix && (
                            <button
                              type="button"
                              onClick={() => {
                                onApplyFix(m.artifactScript!);
                                setThreads((prev) =>
                                  prev.map((th) =>
                                    th.id === activeThread.id
                                      ? {
                                          ...th,
                                          messages: th.messages.map((x) =>
                                            x.id === m.id ? { ...x, applied: true } : x,
                                          ),
                                        }
                                      : th,
                                  ),
                                );
                              }}
                              className="pc-btn-primary inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10px] font-bold"
                            >
                              {m.applied ? <Check className="h-3 w-3" /> : <FilePlus2 className="h-3 w-3" />}
                              {m.applied ? "Applied to DraftRoom" : "Apply to DraftRoom"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => exportArtifactPdf(m.artifactScript!, "white")}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1 text-[10px] font-semibold hover:border-[var(--accent-gold)]"
                          >
                            <Printer className="h-3 w-3 text-[var(--accent-gold)]" />
                            PDF (White)
                          </button>
                          <button
                            type="button"
                            onClick={() => exportArtifactPdf(m.artifactScript!, "nolan-red")}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-coral)]/50 bg-[var(--accent-coral)]/10 px-2.5 py-1 text-[10px] font-semibold text-[var(--accent-coral)] hover:bg-[var(--accent-coral)]/20"
                          >
                            <Printer className="h-3 w-3" />
                            Nolan Red PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const xml = blocksToFdxXml(
                                parseFountainToBlocks(m.artifactScript!),
                                projectTitle || "DR_SCREENPLAY",
                              );
                              triggerFileDownload(xml, `${(projectTitle || "script").replace(/\s+/g, "_")}.fdx`, "application/xml");
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-1 text-[10px] font-semibold text-[var(--accent-teal)] hover:border-[var(--accent-teal)]"
                          >
                            <Download className="h-3 w-3" /> .fdx
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerFileDownload(
                                m.artifactScript!,
                                `${(projectTitle || "script").replace(/\s+/g, "_")}.fountain`,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-1 text-[10px] font-semibold hover:border-[var(--accent-gold)]"
                          >
                            <Download className="h-3 w-3" /> .fountain
                          </button>
                        </div>
                      </div>
                      <pre className="font-screenplay max-h-56 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-[var(--text-primary)]">
                        {m.artifactScript}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={scrollEndRef} />
          </div>
        </div>

        {/* Bottom ChatGPT-Style Composer */}
        <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/80 px-4 py-3 pr-24 sm:pr-44">
          <div className="mx-auto max-w-3xl space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={busy}
                  onClick={() => handleSend(q)}
                  className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1 text-[10px] text-[var(--text-secondary)] transition hover:border-[var(--accent-gold)] hover:text-[var(--text-primary)] disabled:opacity-40"
                >
                  {q}
                </button>
              ))}
            </div>

            {attachedFile && (
              <div className="flex items-center justify-between rounded-lg border border-[var(--accent-teal)]/50 bg-[var(--accent-teal)]/10 px-3 py-1.5 text-[11px]">
                <span className="font-medium text-[var(--accent-teal)]">
                  Attached: {attachedFile.name} ({attachedFile.text.length} chars)
                </span>
                <button type="button" onClick={() => setAttachedFile(null)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend(input);
              }}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2 focus-within:border-[var(--accent-gold)]"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.fountain,.fdx,.docx,.pdf"
                className="hidden"
                onChange={(e) => handleAttachFile(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                disabled={busy}
                title="Attach .txt, .docx, .pdf, or .fdx"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] p-2 text-[var(--text-secondary)] hover:border-[var(--accent-teal)] hover:text-[var(--accent-teal)]"
              >
                <Paperclip className="h-4 w-4" />
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={busy}
                placeholder="Ask Dr.Screenplay AI anything — format entire script, create a scene, or attach a treatment..."
                className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none"
              />
              <button
                type="submit"
                disabled={busy || (!input.trim() && !attachedFile)}
                className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
                {busy ? "Thinking..." : "Send"}
              </button>
            </form>
          </div>
        </footer>
      </main>
    </div>
  );
}
