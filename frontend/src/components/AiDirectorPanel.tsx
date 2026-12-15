import { useState } from "react";
import { Check, Columns2, RotateCcw, Send, Sparkles, Wand2, X } from "lucide-react";
import { api } from "../lib/api";
import { usePetReaction } from "./DrScreenplayPetDock";

interface ChatTurn {
  id: string;
  role: "user" | "director";
  text: string;
  engine?: string;
  action?: string;
  generatedText?: string | null;
  applied?: boolean;
}

interface Props {
  projectId: number;
  scriptText: string;
  selectedSceneNumber?: string;
  geminiKey: string;
  disabled?: boolean;
  splitScreen: boolean;
  onToggleSplitScreen: () => void;
  onCloseSplit?: () => void;
  onInsertScene: (fountainScene: string) => void;
  onReplaceScript: (nextScript: string) => void;
  onUndoLastAiEdit?: () => void;
  canUndo?: boolean;
  onRefreshProject?: () => void;
}

const QUICK_COMMANDS = [
  "Convert my entire treatment into a proper WGA Fountain script",
  "Create the next scene with high dramatic tension and subtext",
  "Add a gripping cliffhanger scene before the interval",
  "Rewrite the active scene in sharp Tanglish dialogue without bookish Tamil",
];

export function AiDirectorPanel({
  projectId,
  scriptText,
  selectedSceneNumber = "",
  geminiKey,
  disabled = false,
  splitScreen,
  onToggleSplitScreen,
  onCloseSplit,
  onInsertScene,
  onReplaceScript,
  onUndoLastAiEdit,
  canUndo = false,
  onRefreshProject,
}: Props) {
  const { triggerReaction } = usePetReaction();
  const [command, setCommand] = useState("");
  const [busy, setBusy] = useState(false);
  const [autoApply, setAutoApply] = useState(true);
  const [preserveNativeTone, setPreserveNativeTone] = useState(true);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: "welcome",
      role: "director",
      text: "Tell me what to do on your script — e.g. 'Create Scene 3 where Dharun confronts Murugan in Tanglish', 'Convert entire treatment', or 'Add character Rasheed'. I will execute it directly.",
      engine: "ai-director",
    },
  ]);

  async function executeCommand(rawCmd: string) {
    const cmd = rawCmd.trim();
    if (!cmd || busy || disabled) return;

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: "user",
      text: cmd,
    };
    setTurns((prev) => [...prev, userTurn]);
    setCommand("");
    setBusy(true);
    triggerReaction("thinking", "AI Director is executing your instruction...", 4000);

    try {
      const res = await api.runAiDirector(
        projectId,
        {
          command: cmd,
          script_text: scriptText,
          selected_scene_number: selectedSceneNumber,
          preserve_native_tone: preserveNativeTone,
        },
        geminiKey || undefined,
      );

      let didApply = false;
      if (res.generated_text && autoApply) {
        if (res.action === "replace_script") {
          onReplaceScript(res.generated_text);
          didApply = true;
        } else {
          onInsertScene(res.generated_text);
          didApply = true;
        }
      }
      if (res.refresh_project) {
        onRefreshProject?.();
      }

      setTurns((prev) => [
        ...prev,
        {
          id: `d-${Date.now()}`,
          role: "director",
          text: res.reply,
          engine: res.engine,
          action: res.action,
          generatedText: res.generated_text,
          applied: didApply,
        },
      ]);
      triggerReaction("celebrate", didApply ? "Applied directly to your script!" : "Scene ready!", 2400);
    } catch (err) {
      setTurns((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "director",
          text: `Could not execute: ${(err as Error).message}`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full flex-col justify-between space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3.5 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" />
          <span className="font-bold uppercase tracking-wider text-[var(--accent-gold)]">
            AI Director
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {canUndo && onUndoLastAiEdit && (
            <button
              type="button"
              onClick={onUndoLastAiEdit}
              className="inline-flex items-center gap-1 rounded border border-[var(--accent-coral)]/50 bg-[var(--accent-coral)]/10 px-2 py-1 text-[10px] font-semibold text-[var(--accent-coral)] hover:bg-[var(--accent-coral)]/20"
            >
              <RotateCcw className="h-3 w-3" /> Undo AI
            </button>
          )}
          <button
            type="button"
            onClick={onToggleSplitScreen}
            title={splitScreen ? "Dock back to sidebar" : "Expand Split-Screen AI"}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-semibold transition ${
              splitScreen
                ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-pill)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Columns2 className="h-3 w-3" />
            {splitScreen ? "Split On" : "Split Screen"}
          </button>
          {splitScreen && onCloseSplit && (
            <button
              type="button"
              onClick={onCloseSplit}
              aria-label="Close Split Screen"
              className="rounded border border-[var(--border-hairline)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Command Chips */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_COMMANDS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={busy || disabled}
            onClick={() => executeCommand(q)}
            className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-gold)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <Wand2 className="mr-1 inline h-2.5 w-2.5 text-[var(--accent-teal)]" />
            {q.length > 34 ? `${q.slice(0, 34)}…` : q}
          </button>
        ))}
      </div>

      {/* Chat / Execution Feed */}
      <div className={`flex-1 space-y-2.5 overflow-y-auto pr-1 ${splitScreen ? "max-h-[460px]" : "max-h-72"}`}>
        {turns.map((turn) => (
          <div
            key={turn.id}
            className={`rounded-xl border p-2.5 ${
              turn.role === "user"
                ? "ml-4 border-[var(--accent-gold)]/40 bg-[var(--accent-gold)]/10 text-[var(--text-primary)]"
                : "mr-2 border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
            }`}
          >
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold uppercase tracking-wider text-[var(--accent-gold)]">
                {turn.role === "user" ? "You (Director)" : "AI Director"}
              </span>
              {turn.engine && <span className="text-[var(--accent-teal)]">{turn.engine}</span>}
            </div>
            <p className="mt-1 leading-relaxed text-[var(--text-primary)]">{turn.text}</p>
            {turn.generatedText && (
              <div className="mt-2 space-y-1.5">
                <pre className="font-screenplay max-h-36 overflow-y-auto whitespace-pre-wrap rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2 text-[10.5px] text-[var(--text-primary)]">
                  {turn.generatedText}
                </pre>
                {turn.applied ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--accent-teal)]">
                    <Check className="h-3 w-3" /> Applied to DraftRoom
                  </span>
                ) : (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        onInsertScene(turn.generatedText!);
                        setTurns((prev) =>
                          prev.map((t) => (t.id === turn.id ? { ...t, applied: true } : t)),
                        );
                      }}
                      className="pc-btn-primary rounded px-2.5 py-1 text-[10px] font-bold"
                    >
                      + Insert into Script
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        onReplaceScript(turn.generatedText!);
                        setTurns((prev) =>
                          prev.map((t) => (t.id === turn.id ? { ...t, applied: true } : t)),
                        );
                      }}
                      className="rounded border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1 text-[10px] font-semibold hover:border-[var(--accent-gold)]"
                    >
                      Replace Full Script
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Controls & Command Input */}
      <div className="space-y-2 border-t border-[var(--border-hairline)] pt-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[var(--text-secondary)]">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={autoApply}
              onChange={(e) => setAutoApply(e.target.checked)}
              className="accent-[var(--accent-gold)]"
            />
            <span>Auto-Apply Edits</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={preserveNativeTone}
              onChange={(e) => setPreserveNativeTone(e.target.checked)}
              className="accent-[var(--accent-teal)]"
            />
            <span>Keep Native Tamil/Tanglish</span>
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            executeCommand(command);
          }}
          className="flex gap-1.5"
        >
          <input
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            disabled={busy || disabled}
            placeholder="Command AI (e.g. Create Scene 3 with Dharun & Rasheed)..."
            className="min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-gold)]"
          />
          <button
            type="submit"
            disabled={busy || disabled || !command.trim()}
            className="pc-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-2 font-bold disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
