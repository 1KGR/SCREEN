import React, { useState } from 'react';
import { Settings2, Sparkles } from 'lucide-react';
import {
  loadAiConfig,
  runHybridAiTask,
  saveAiConfig,
  type AiTaskKind,
} from '../studio/hybridAiRouter';

interface AiDirectorSidekickProps {
  selectedText: string;
  language?: string;
  onInsertText?: (text: string) => void;
}

const TASKS: Array<{ id: AiTaskKind; label: string }> = [
  { id: 'punch-up-dialogue', label: 'Punch Up Dialogue' },
  { id: 'expand-beat', label: 'Expand Beat → Scene' },
  { id: 'fix-unfilmable', label: 'Make Visual / Filmable' },
  { id: 'director-coverage', label: '3-Shot Coverage' },
];

export const AiDirectorSidekick: React.FC<AiDirectorSidekickProps> = ({
  selectedText,
  language = 'Tanglish',
  onInsertText,
}) => {
  const [input, setInput] = useState(selectedText);
  const [loading, setLoading] = useState(false);
  const [provider, setProvider] = useState<string>('');
  const [output, setOutput] = useState<string>('');
  const [showSetup, setShowSetup] = useState(false);
  const [cfg, setCfg] = useState(() => loadAiConfig());

  React.useEffect(() => {
    if (selectedText) setInput(selectedText);
  }, [selectedText]);

  const runTask = async (task: AiTaskKind) => {
    const text = input.trim();
    if (!text) return;
    setLoading(true);
    const res = await runHybridAiTask({ task, input: text, language });
    setProvider(res.provider);
    setOutput(res.text);
    setLoading(false);
  };

  return (
    <aside className="rounded-xl border border-[#1C222B] bg-[#0C0F14] p-4 text-[#F2EFE9] space-y-3">
      <div className="flex items-center justify-between border-b border-[#1C222B] pb-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E5A93B]">
          <Sparkles className="h-3.5 w-3.5" /> AI Director
        </div>
        <button
          type="button"
          onClick={() => setShowSetup((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] text-[#8E98A8] hover:text-[#F2EFE9]"
        >
          <Settings2 className="h-3.5 w-3.5" /> Setup
        </button>
      </div>

      {showSetup && (
        <div className="rounded-lg border border-[#1C222B] bg-[#06080B] p-3 space-y-2 text-xs">
          <input
            value={cfg.ollamaModel}
            onChange={(e) => setCfg(saveAiConfig({ ollamaModel: e.target.value }))}
            placeholder="Ollama model (dr-screenplay:latest)"
            className="w-full rounded border border-[#1C222B] bg-[#0C0F14] px-2.5 py-1.5 font-mono text-[11px]"
          />
          <input
            type="password"
            value={cfg.geminiApiKey || ''}
            onChange={(e) => setCfg(saveAiConfig({ geminiApiKey: e.target.value }))}
            placeholder="Optional Gemini API Key (fallback)"
            className="w-full rounded border border-[#1C222B] bg-[#0C0F14] px-2.5 py-1.5 font-mono text-[11px]"
          />
        </div>
      )}

      <textarea
        rows={3}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="Paste or select a dialogue, rough beat, or action line..."
        className="w-full rounded-lg border border-[#1C222B] bg-[#06080B] p-2.5 text-xs outline-none focus:border-[#E5A93B]"
      />

      <div className="grid grid-cols-2 gap-1.5">
        {TASKS.map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={loading || !input.trim()}
            onClick={() => void runTask(t.id)}
            className="rounded-md border border-[#1C222B] bg-[#06080B] px-2.5 py-1.5 text-[11px] text-[#CBD5E1] hover:border-[#E5A93B] disabled:opacity-40"
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && <p className="font-mono text-[11px] text-[#38B2AC]">Thinking...</p>}

      {output && !loading && (
        <div className="rounded-lg border border-[#1C222B] bg-[#06080B] p-3 space-y-2">
          <div className="flex items-center justify-between font-mono text-[10px] text-[#38B2AC]">
            <span>ENGINE: {provider.toUpperCase()}</span>
            {onInsertText && (
              <button
                type="button"
                onClick={() => onInsertText(output)}
                className="text-[#E5A93B] hover:underline"
              >
                + Insert into Script
              </button>
            )}
          </div>
          <pre className="whitespace-pre-wrap font-mono text-xs text-[#E2E8F0]">{output}</pre>
        </div>
      )}
    </aside>
  );
};
