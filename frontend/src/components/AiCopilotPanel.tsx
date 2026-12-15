import { useEffect, useState } from "react";
import { Bot, Check, Send, Sparkles, Wand2, X } from "lucide-react";
import { api } from "../lib/api";
import { usePetReaction } from "./DrScreenplayPetDock";
import {
  blocksToFountain,
  parseFountainToBlocks,
  selectStyleExemplar,
} from "../cinema/cinemaStudioEngine";

interface Props {
  projectId: number;
  currentText: string;
  geminiKey: string;
  weakSpotTask?: { area: string; finding: string; fix: string } | null;
  onClearWeakSpot?: () => void;
  onApplyRewrite: (nextText: string) => void;
  disabled: boolean;
}

export function AiCopilotPanel({ projectId, currentText, geminiKey, weakSpotTask, onClearWeakSpot, onApplyRewrite, disabled }: Props) {
  const { triggerReaction } = usePetReaction();
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState("");
  const [engine, setEngine] = useState("");
  const [ragSummary, setRagSummary] = useState<{ characters: number; locations: number; beats: number } | null>(null);
  const [rewritePreview, setRewritePreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preserveNativeTone, setPreserveNativeTone] = useState(true);

  // 4-Option Co-Writer Studio state
  const [writerIdea, setWriterIdea] = useState("");
  const [coWriteData, setCoWriteData] = useState<{
    examples: string[];
    options: Array<{ id: string; title: string; angle: string; rewritten_scene: string }>;
    engine: string;
  } | null>(null);

  useEffect(() => {
    if (weakSpotTask) {
      api
        .coWriteOptions(projectId, {
          weak_area: weakSpotTask.area,
          finding: weakSpotTask.finding,
          user_idea: writerIdea,
          scene_text: currentText,
        })
        .then(setCoWriteData)
        .catch(() => {});
    }
  }, [weakSpotTask?.area, projectId]);

  async function runAction(mode: string, q = "") {
    setBusy(true);
    triggerReaction("thinking", "CraftMind is analyzing subtext & pacing...", 4000);
    const exemplar = selectStyleExemplar(currentText, preserveNativeTone);
    try {
      const res = await api.aiCopilot(
        projectId,
        {
          mode,
          scene_text: currentText,
          question: q,
          instruction: [
            `Style Guide (${exemplar.label}): ${exemplar.craftRule}`,
            preserveNativeTone
              ? "Preserve native Tamil/Tanglish slang, rhythm, and character voice; do NOT convert to formal bookish Tamil."
              : "",
          ]
            .filter(Boolean)
            .join(" "),
        },
        geminiKey || undefined,
      );
      setReply(res.reply);
      setEngine(res.engine);
      setRagSummary(res.rag_context ?? null);
      setRewritePreview(
        res.rewritten_text
          ? blocksToFountain(parseFountainToBlocks(res.rewritten_text))
          : null,
      );
      triggerReaction("idle", res.reply.slice(0, 110), 3200);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 text-xs">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[var(--accent-gold)]">
          <Bot className="h-4 w-4" />
          CraftMind Copilot
        </span>
        {engine && (
          <span className="text-[10px] text-[var(--accent-teal)]">
            {engine}
            {ragSummary ? ` · RAG ${ragSummary.characters}c/${ragSummary.beats}b` : ""}
          </span>
        )}
      </div>

      {/* 4-Option Co-Writer Flow when working on a Weak Spot */}
      {weakSpotTask && (
        <div className="space-y-2.5 rounded-xl border border-[var(--accent-amber)]/50 bg-amber-500/10 p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-amber)]">
                AI Co-Writer · {weakSpotTask.area}
              </span>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{weakSpotTask.finding}</p>
            </div>
            {onClearWeakSpot && (
              <button type="button" onClick={onClearWeakSpot} aria-label="Dismiss weak spot">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {coWriteData?.examples && (
            <div className="space-y-1 rounded bg-[var(--bg-canvas)] p-2 text-[10px] text-[var(--text-muted)]">
              <strong className="text-[var(--text-primary)]">Cinema Examples:</strong>
              {coWriteData.examples.map((ex, i) => (
                <p key={i}>• {ex}</p>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <input
              value={writerIdea}
              onChange={(e) => setWriterIdea(e.target.value)}
              placeholder="What's in your mind for this fix? (your vision)"
              className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  setCoWriteData(
                    await api.coWriteOptions(projectId, {
                      weak_area: weakSpotTask.area,
                      finding: weakSpotTask.finding,
                      user_idea: writerIdea,
                      scene_text: currentText,
                    }),
                  );
                } finally {
                  setBusy(false);
                }
              }}
              className="pc-btn-primary w-full rounded py-1.5 text-[11px] font-semibold"
            >
              {busy ? "Generating 4 Options..." : "Generate 4 Rewrite Options"}
            </button>
          </div>

          {coWriteData?.options && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold uppercase text-[var(--accent-sky)]">
                Pick 1 of 4 Options to Rewrite in Editor:
              </span>
              {coWriteData.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onApplyRewrite(opt.rewritten_scene);
                    setCoWriteData(null);
                    onClearWeakSpot?.();
                  }}
                  className="block w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2 text-left hover:border-[var(--accent-amber)] disabled:opacity-40"
                >
                  <strong className="text-[var(--accent-amber)]">{opt.title}</strong>
                  <p className="text-[10px] text-[var(--text-muted)]">{opt.angle}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("rewrite_subtext")}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-1.5 text-[var(--text-primary)] hover:border-[var(--accent-gold)] disabled:opacity-40"
        >
          <Wand2 className="h-3 w-3 text-[var(--accent-gold)]" />
          Tighten Subtext
        </button>
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("polish_dialogue")}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-1.5 text-[var(--text-primary)] hover:border-[var(--accent-gold)] disabled:opacity-40"
        >
          <Sparkles className="h-3 w-3 text-[var(--accent-teal)]" />
          Polish Dialogue
        </button>
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("show_dont_tell")}
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-1.5 text-[var(--text-primary)] hover:border-[var(--accent-gold)] disabled:opacity-40"
        >
          Show, Don't Tell
        </button>
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("escalate_tension")}
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-1.5 text-[var(--text-primary)] hover:border-[var(--accent-gold)] disabled:opacity-40"
        >
          Escalate Tension
        </button>
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("scene_turn")}
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-1.5 text-[var(--text-primary)] hover:border-[var(--accent-gold)] disabled:opacity-40"
        >
          Scene Turn Audit
        </button>
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("visual_punch")}
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-1.5 text-[var(--text-primary)] hover:border-[var(--accent-gold)] disabled:opacity-40"
        >
          Visual Verbs
        </button>
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("blocking_cue")}
          className="col-span-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-1.5 text-[var(--text-primary)] hover:border-[var(--accent-gold)] disabled:opacity-40"
        >
          Blocking &amp; Sound Cues
        </button>
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("translate_tamil")}
          className="rounded-lg border border-[var(--accent-teal)] bg-[var(--bg-pill)] px-2 py-1.5 font-medium text-[var(--accent-teal)] hover:opacity-85 disabled:opacity-40"
        >
          Adapt → தமிழ்
        </button>
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("translate_english")}
          className="rounded-lg border border-[var(--accent-teal)] bg-[var(--bg-pill)] px-2 py-1.5 font-medium text-[var(--accent-teal)] hover:opacity-85 disabled:opacity-40"
        >
          Adapt → English
        </button>
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("translate_tanglish_ta")}
          className="rounded-lg border border-[var(--accent-teal)] bg-[var(--bg-pill)] px-2 py-1.5 font-medium text-[var(--accent-teal)] hover:opacity-85 disabled:opacity-40"
        >
          Tanglish → தமிழ்
        </button>
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => runAction("translate_tanglish_en")}
          className="rounded-lg border border-[var(--accent-teal)] bg-[var(--bg-pill)] px-2 py-1.5 font-medium text-[var(--accent-teal)] hover:opacity-85 disabled:opacity-40"
        >
          Tanglish → English
        </button>
      </div>

      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
        <input
          type="checkbox"
          checked={preserveNativeTone}
          onChange={(e) => setPreserveNativeTone(e.target.checked)}
          className="accent-[var(--accent-teal)]"
        />
        <span>Preserve Native Tamil / Tanglish Slang (No Bookish Tone)</span>
      </label>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (question.trim()) runAction("doctor_qa", question.trim());
        }}
        className="flex gap-1.5"
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask CraftMind (pacing, stakes, character)..."
          className="min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1.5 text-[var(--accent-gold)] hover:border-[var(--accent-gold)]"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>

      {reply && (
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 leading-relaxed text-[var(--text-secondary)]">
          {reply}
        </div>
      )}

      {rewritePreview && (
        <div className="space-y-2 rounded-lg border border-[var(--accent-teal)]/50 bg-[var(--bg-canvas)] p-2.5">
          <p className="font-semibold text-[var(--accent-teal)]">Proposed Rewrite Preview</p>
          <pre className="font-screenplay max-h-40 overflow-y-auto whitespace-pre-wrap text-[11px] text-[var(--text-primary)]">
            {rewritePreview}
          </pre>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onApplyRewrite(rewritePreview);
              setRewritePreview(null);
              triggerReaction("celebrate", "Cut applied! Script pacing tightened.", 2400);
            }}
            className="pc-btn-primary inline-flex w-full items-center justify-center gap-1 rounded py-1.5 font-bold"
          >
            <Check className="h-3.5 w-3.5" />
            Apply Cut
          </button>
        </div>
      )}
    </div>
  );
}
