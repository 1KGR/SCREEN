import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Sparkles } from "lucide-react";
import type { ScriptBlockItem } from "../studio/slateMarksEngine";

export interface WizardOutput {
  title: string;
  genre: string;
  language: "English" | "Tamil" | "Tanglish";
  logline: string;
  blocks: ScriptBlockItem[];
}

interface IdeaToScriptWizardProps {
  onComplete: (result: WizardOutput) => void;
  onCancel: () => void;
}

const GENRES = ["Thriller", "Drama", "Horror", "Action", "Romance", "Comedy"];
const LANGUAGES: Array<"English" | "Tamil" | "Tanglish"> = ["Tanglish", "Tamil", "English"];

/**
 * Deterministic 5-scene starter scaffold so beginners never hit a blank page
 * even when offline or before running Ollama/Gemini expansion.
 */
function buildStarterScript(data: {
  title: string;
  genre: string;
  language: "English" | "Tamil" | "Tanglish";
  heroName: string;
  heroGoal: string;
  problem: string;
  climax: string;
  setting: string;
}): WizardOutput {
  const hero = (data.heroName.trim() || "HERO").toUpperCase();
  const setting = (data.setting.trim() || "CITY STREET").toUpperCase();
  const title = data.title.trim() || "UNTITLED STORY";

  const logline = `When ${data.problem.trim() || "everything goes wrong"}, ${
    data.heroName.trim() || "our protagonist"
  } must ${data.heroGoal.trim() || "fight for survival"} before it is too late.`;

  const blocks: ScriptBlockItem[] = [
    { id: "w-1", kind: "slugline", text: `EXT. ${setting} - DAY`, sceneNumber: "1" },
    {
      id: "w-2",
      kind: "action",
      text: `We meet ${hero} in their normal world. Right away, we see what they want most: ${
        data.heroGoal.trim() || "a way out."
      }`,
      sceneNumber: "1",
    },
    { id: "w-3", kind: "character", text: hero, sceneNumber: "1" },
    {
      id: "w-4",
      kind: "dialogue",
      text:
        data.language === "Tanglish"
          ? "Intha oru vaati sariyaa nadantha podhum..."
          : data.language === "Tamil"
          ? "இந்த ஒரு முறை சரியா நடந்தா போதும்..."
          : "If this works just once, everything changes.",
      sceneNumber: "1",
    },
    { id: "w-5", kind: "slugline", text: `INT. ${setting} - EVENING`, sceneNumber: "2" },
    {
      id: "w-6",
      kind: "action",
      text: `Everything shifts when trouble arrives: ${
        data.problem.trim() || "an unexpected obstacle blocks the path."
      }`,
      sceneNumber: "2",
    },
    { id: "w-7", kind: "slugline", text: "INT. SAFE HOUSE / CORRIDOR - NIGHT", sceneNumber: "3" },
    {
      id: "w-8",
      kind: "action",
      text: `${hero} tries a quick fix, but the stakes double. Someone is watching from the shadows.`,
      sceneNumber: "3",
    },
    { id: "w-9", kind: "slugline", text: `EXT. ${setting} - NIGHT`, sceneNumber: "4" },
    {
      id: "w-10",
      kind: "action",
      text: `Cornered and out of options, ${hero} realizes they cannot run anymore.`,
      sceneNumber: "4",
    },
    { id: "w-11", kind: "slugline", text: `EXT. ${setting} - DAWN`, sceneNumber: "5" },
    {
      id: "w-12",
      kind: "action",
      text: `Final confrontation: ${
        data.climax.trim() || `${hero} faces the threat head-on and changes forever.`
      }`,
      sceneNumber: "5",
    },
  ];

  return { title, genre: data.genre, language: data.language, logline, blocks };
}

export const IdeaToScriptWizard: React.FC<IdeaToScriptWizardProps> = ({
  onComplete,
  onCancel,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("Thriller");
  const [language, setLanguage] = useState<"English" | "Tamil" | "Tanglish">("Tanglish");
  const [heroName, setHeroName] = useState("");
  const [setting, setSetting] = useState("");
  const [heroGoal, setHeroGoal] = useState("");
  const [problem, setProblem] = useState("");
  const [climax, setClimax] = useState("");

  const handleFinish = () => {
    const result = buildStarterScript({
      title,
      genre,
      language,
      heroName,
      heroGoal,
      problem,
      climax,
      setting,
    });
    onComplete(result);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-xl border border-[#1E2530] bg-[#0C0F14] p-6 text-[#F2EFE9] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E2530] pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#E5A93B]">
              Step {step} of 3 · No Jargon Mode
            </p>
            <h2 className="mt-1 text-lg font-medium">
              {step === 1 && "Who is your story about?"}
              {step === 2 && "What goes wrong?"}
              {step === 3 && "How do you imagine the climax?"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-xs text-[#8E98A8] hover:text-[#F2EFE9]"
          >
            Close
          </button>
        </div>

        {/* Step Content */}
        <div className="mt-5 space-y-4">
          {step === 1 && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#8E98A8]">Working Title</label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Mandapam"
                    className="w-full rounded-lg border border-[#1E2530] bg-[#06080B] px-3 py-2 text-sm outline-none focus:border-[#E5A93B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#8E98A8]">Main Character Name</label>
                  <input
                    value={heroName}
                    onChange={(e) => setHeroName(e.target.value)}
                    placeholder="e.g. Dharun"
                    className="w-full rounded-lg border border-[#1E2530] bg-[#06080B] px-3 py-2 text-sm outline-none focus:border-[#E5A93B]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#8E98A8]">
                  Where does the story mostly happen?
                </label>
                <input
                  value={setting}
                  onChange={(e) => setSetting(e.target.value)}
                  placeholder="e.g. Old Kovil & Wedding Hall in Coimbatore"
                  className="w-full rounded-lg border border-[#1E2530] bg-[#06080B] px-3 py-2 text-sm outline-none focus:border-[#E5A93B]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`rounded-md border px-3 py-1 text-xs ${
                      language === lang
                        ? "border-[#38B2AC] bg-[#38B2AC]/15 text-[#38B2AC]"
                        : "border-[#1E2530] text-[#8E98A8]"
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {GENRES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenre(g)}
                    className={`rounded-md border px-2.5 py-1 text-xs ${
                      genre === g
                        ? "border-[#E5A93B] bg-[#E5A93B]/15 text-[#E5A93B]"
                        : "border-[#1E2530] text-[#8E98A8]"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <label className="mb-1 block text-xs text-[#8E98A8]">
                  What does {heroName || "your hero"} desperately want?
                </label>
                <textarea
                  rows={3}
                  value={heroGoal}
                  onChange={(e) => setHeroGoal(e.target.value)}
                  placeholder="Write casually like telling a friend..."
                  className="w-full rounded-lg border border-[#1E2530] bg-[#06080B] p-3 text-sm outline-none focus:border-[#E5A93B]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#8E98A8]">
                  What problem or villain stops them?
                </label>
                <textarea
                  rows={3}
                  value={problem}
                  onChange={(e) => setProblem(e.target.value)}
                  placeholder="e.g. A hidden secret comes out on Day 1 before the wedding..."
                  className="w-full rounded-lg border border-[#1E2530] bg-[#06080B] p-3 text-sm outline-none focus:border-[#E5A93B]"
                />
              </div>
            </>
          )}

          {step === 3 && (
            <div>
              <label className="mb-1 block text-xs text-[#8E98A8]">
                What is the climax or final scene in your head? (Optional — you can change it later)
              </label>
              <textarea
                rows={5}
                value={climax}
                onChange={(e) => setClimax(e.target.value)}
                placeholder="e.g. Under the eclipse rain, Dharun reveals the truth..."
                className="w-full rounded-lg border border-[#1E2530] bg-[#06080B] p-3 text-sm outline-none focus:border-[#E5A93B]"
              />
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#38B2AC]">
                <Sparkles className="h-3.5 w-3.5" />
                We will build 5 formatted starter scenes you can immediately edit, highlight for crew, or expand with AI.
              </p>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="mt-6 flex items-center justify-between border-t border-[#1E2530] pt-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
              className="inline-flex items-center gap-1.5 text-xs text-[#8E98A8] hover:text-[#F2EFE9]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
          ) : (
            <span />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#F2EFE9] px-4 py-2 text-xs font-semibold text-[#06080B] hover:bg-[#E5A93B]"
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#E5A93B] px-5 py-2 text-xs font-semibold text-[#06080B] hover:brightness-110"
            >
              <Check className="h-3.5 w-3.5" /> Build My 5 Starter Scenes
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default IdeaToScriptWizard;
