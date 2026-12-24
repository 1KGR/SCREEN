import { useState } from "react";
import { ArrowRight, CheckCircle2, Clapperboard, Sparkles, X } from "lucide-react";
import { api } from "../lib/api";
import { usePetReaction } from "./DrScreenplayPetDock";

interface Props {
  projectId: number;
  geminiKey: string;
  scriptText: string;
  onInsertSnippet: (snippet: string) => void;
  onPrependTitlePage: (title: string, director: string, logline: string) => void;
  onClose: () => void;
}

const STEPS = [
  { id: 1, title: "1. Title Page", hint: "Page 1 is always your Movie Title & Director credit." },
  { id: 2, title: "2. Scene", hint: "Start every scene with INT./EXT. LOCATION - DAY/NIGHT." },
  { id: 3, title: "3. Action", hint: "Write only what the camera sees & mic hears in present tense." },
  { id: 4, title: "4. Dialogue", hint: "ALL-CAPS CHARACTER on its own line, then spoken dialogue." },
  { id: 5, title: "5. Transition", hint: "Optional — right-aligned cue only when a cut changes mood or time." },
  { id: 6, title: "6. AI Co-Write", hint: "Describe your next idea in plain EN/Tamil/Tanglish — AI formats it!" },
];

export function GuidedScriptCoach({
  projectId,
  geminiKey,
  scriptText,
  onInsertSnippet,
  onPrependTitlePage,
  onClose,
}: Props) {
  const { triggerReaction } = usePetReaction();
  const [step, setStep] = useState(1);
  const [movieTitle, setMovieTitle] = useState("");
  const [directorName, setDirectorName] = useState("");
  const [loglineNote, setLoglineNote] = useState("");
  const [intExt, setIntExt] = useState<"INT." | "EXT.">("INT.");
  const [location, setLocation] = useState("TEA STALL");
  const [tod, setTod] = useState("NIGHT");
  const [actionLine, setActionLine] = useState("");
  const [charName, setCharName] = useState("ARJUN");
  const [paren, setParen] = useState("");
  const [dialogue, setDialogue] = useState("");
  const [aiIdea, setAiIdea] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-3 rounded-xl border border-[var(--accent-gold)]/50 bg-[var(--bg-panel)] p-4 text-xs shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <div className="flex items-center gap-2">
          <Clapperboard className="h-4 w-4 text-[var(--accent-gold)]" />
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-teal)]">
              FIRST-TIME DIRECTOR COACH
            </span>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {STEPS[step - 1]?.title} — {STEPS[step - 1]?.hint}
            </h3>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Guided Coach"
          className="rounded border border-[var(--border-hairline)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Step Pills */}
      <div className="flex flex-wrap gap-1.5">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition ${
              step === s.id
                ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                : step > s.id
                  ? "border-[var(--accent-teal)]/40 bg-[var(--accent-teal)]/10 text-[var(--accent-teal)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
            }`}
          >
            {step > s.id && <CheckCircle2 className="h-3 w-3" />}
            {s.title}
          </button>
        ))}
      </div>

      {/* Step 1: Title Page & Logline */}
      {step === 1 && (
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            value={movieTitle}
            onChange={(e) => setMovieTitle(e.target.value)}
            placeholder="Movie Title (e.g. MANDAPAM)"
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <input
            value={directorName}
            onChange={(e) => setDirectorName(e.target.value)}
            placeholder="Written & Directed by..."
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <input
            value={loglineNote}
            onChange={(e) => setLoglineNote(e.target.value)}
            placeholder="1-line Logline (for Page 2)"
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <div className="flex justify-end sm:col-span-3">
            <button
              type="button"
              onClick={() => {
                onPrependTitlePage(
                  movieTitle.trim() || "UNTITLED FEATURE",
                  directorName.trim() || "Director",
                  loglineNote.trim(),
                );
                triggerReaction("celebrate", "Title Page set! Now let's build Scene 1.", 2200);
                setStep(2);
              }}
              className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 font-bold"
            >
              Insert Title Page &amp; Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Scene 1 Heading */}
      {step === 2 && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={intExt}
            onChange={(e) => setIntExt(e.target.value as "INT." | "EXT.")}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-semibold"
          >
            <option value="INT.">INT. (Inside)</option>
            <option value="EXT.">EXT. (Outside)</option>
          </select>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location (e.g. KOVIL MARATHADI)"
            className="min-w-[180px] flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <select
            value={tod}
            onChange={(e) => setTod(e.target.value)}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-semibold"
          >
            <option value="DAY">DAY</option>
            <option value="NIGHT">NIGHT</option>
            <option value="DAWN">DAWN</option>
            <option value="EVENING">EVENING</option>
          </select>
          <button
            type="button"
            onClick={() => {
              onInsertSnippet(`\n\n${intExt} ${location.trim().toUpperCase() || "LOCATION"} - ${tod}\n\n`);
              triggerReaction("celebrate", "Scene heading locked! Now describe what the camera sees.", 2200);
              setStep(3);
            }}
            className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-bold"
          >
            Insert Scene Heading &amp; Next <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Step 3: Visual Action */}
      {step === 3 && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={actionLine}
            onChange={(e) => setActionLine(e.target.value)}
            placeholder="What do we SEE & HEAR? (e.g. Rain taps the skylight. Arjun slides a brass key across the table.)"
            className="min-w-[240px] flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <button
            type="button"
            onClick={() => {
              if (!actionLine.trim()) return;
              onInsertSnippet(`${actionLine.trim()}\n\n`);
              setActionLine("");
              triggerReaction("celebrate", "Action added! Now let's bring in Character & Dialogue.", 2200);
              setStep(4);
            }}
            className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-bold"
          >
            Insert Action &amp; Next <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Step 4: Character & Dialogue */}
      {step === 4 && (
        <div className="grid gap-2 sm:grid-cols-4">
          <input
            value={charName}
            onChange={(e) => setCharName(e.target.value)}
            placeholder="CHARACTER NAME"
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 uppercase"
          />
          <input
            value={paren}
            onChange={(e) => setParen(e.target.value)}
            placeholder="Tone e.g. whispering (optional)"
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <input
            value={dialogue}
            onChange={(e) => setDialogue(e.target.value)}
            placeholder="Spoken line (EN / Tamil / Tanglish)"
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 sm:col-span-2"
          />
          <div className="flex justify-end sm:col-span-4">
            <button
              type="button"
              onClick={() => {
                if (!dialogue.trim()) return;
                const pLine = paren.trim() ? `(${paren.trim().replace(/^\(|\)$/g, "")})\n` : "";
                onInsertSnippet(`${charName.trim().toUpperCase() || "CHARACTER"}\n${pLine}${dialogue.trim()}\n\n`);
                setDialogue("");
                setParen("");
                triggerReaction("celebrate", "Dialogue formatted! Want AI to continue the scene?", 2200);
                setStep(5);
              }}
              className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 font-bold"
            >
              Insert Dialogue &amp; Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Step 5: Transition Guide (Optional) */}
      {step === 5 && (
        <div className="space-y-2.5">
          <p className="text-[11px] leading-relaxed text-[#D4D4D8]">
            You do <span className="font-semibold text-[#FDB833]">not</span> need a transition after every scene — only place one at the <span className="font-semibold text-[#F5F5F7]">end of a scene</span> when the cut carries story meaning (shock, time jump, or visual match).
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {[
              { cue: "CUT TO:", note: "Crisp jump to the next location or beat." },
              { cue: "SMASH CUT TO:", note: "Sudden loud/shock contrast (silence → chaos)." },
              { cue: "MATCH CUT TO:", note: "Link two similar shapes, sounds, or actions." },
              { cue: "DISSOLVE TO:", note: "Soft transition showing passage of time." },
            ].map((t) => (
              <button
                key={t.cue}
                type="button"
                onClick={() => {
                  onInsertSnippet(`\n${t.cue}\n\n`);
                  triggerReaction("focus", `Added ${t.cue} — ready for the next scene!`, 2000);
                  setStep(6);
                }}
                className="flex items-start justify-between gap-2 rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-2.5 text-left transition hover:border-[#FDB833]"
              >
                <div>
                  <span className="block font-mono text-[11px] font-bold text-[#FDB833]">{t.cue}</span>
                  <span className="text-[10.5px] text-[#A1A1AA]">{t.note}</span>
                </div>
                <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#71717A]" />
              </button>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStep(6)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#2C2C2E] px-3 py-1.5 text-[11px] font-semibold text-[#D4D4D8] hover:border-[#FDB833] hover:text-[#FDB833]"
            >
              Skip Transition &amp; Co-Write with AI <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Step 6: AI Co-Write Next */}
      {step === 6 && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              {
                label: "Noir Thriller Opening",
                prompt: "Rainy midnight street opening where a quiet detective discovers a ringing burner phone inside a locked car.",
              },
              {
                label: "Rom-Com First Meet",
                prompt: "Two strangers accidentally swap phones at a crowded morning coffee shop and start arguing over a text notification.",
              },
              {
                label: "Tanglish Drama Scene",
                prompt: "Two old friends meet after 5 years outside a night tea stall in Chennai. Nostalgic yet tense Tanglish dialogue.",
              },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setAiIdea(chip.prompt)}
                className="rounded-full border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1 text-[10.5px] font-medium text-[#D4D4D8] transition hover:border-[#FDB833] hover:text-[#FDB833]"
              >
                + {chip.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
          <input
            value={aiIdea}
            onChange={(e) => setAiIdea(e.target.value)}
            placeholder="Describe what happens next in plain words (EN / Tamil / Tanglish)..."
            className="min-w-[240px] flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <button
            type="button"
            disabled={busy || !aiIdea.trim()}
            onClick={async () => {
              setBusy(true);
              triggerReaction("thinking", "Formatting your idea into a complete scene...", 3500);
              try {
                const res = await api.runAiDirector(
                  projectId,
                  { command: aiIdea, script_text: scriptText, preserve_native_tone: true },
                  geminiKey || undefined,
                );
                if (res.generated_text) {
                  onInsertSnippet(`\n\n${res.generated_text.trim()}\n`);
                  setAiIdea("");
                  triggerReaction("celebrate", "Scene added! Keep going!", 2400);
                }
              } finally {
                setBusy(false);
              }
            }}
            className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-bold disabled:opacity-40"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {busy ? "Writing Scene..." : "Write & Format with AI"}
          </button>
          </div>
        </div>
      )}
    </div>
  );
}
