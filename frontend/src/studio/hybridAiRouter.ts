// src/studio/hybridAiRouter.ts

export type AiTaskKind =
  | 'punch-up-dialogue'
  | 'expand-beat'
  | 'fix-unfilmable'
  | 'director-coverage';

export interface HybridAiConfig {
  ollamaUrl: string; // default: http://localhost:11434
  ollamaModel: string; // default: dr-screenplay:latest
  geminiApiKey?: string;
  geminiModel?: string; // default: gemini-2.5-flash
}

export interface HybridAiResult {
  provider: 'ollama' | 'gemini' | 'offline-fallback';
  text: string;
}

const DEFAULT_CONFIG: HybridAiConfig = {
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'dr-screenplay:latest',
  geminiModel: 'gemini-2.5-flash',
};

const SYSTEM_RULES = `You are Dr.Screenplay AI Director.
Rules:
- Preserve natural spoken Tamil, Tanglish, or English slang without making it textbook or robotic.
- Write strictly filmable visual actions (what the camera sees and hears).
- Keep responses concise, practical, and formatted like a real screenplay.`;

function buildTaskPrompt(task: AiTaskKind, input: string, language: string): string {
  switch (task) {
    case 'punch-up-dialogue':
      return `Language: ${language}\nRewrite this dialogue with sharper subtext and natural rhythm (give 2 crisp options):\n\n${input}`;
    case 'expand-beat':
      return `Language: ${language}\nExpand this rough beat into a short, visual screenplay scene (Slugline + Action + 2-4 sharp Dialogue lines):\n\n${input}`;
    case 'fix-unfilmable':
      return `Language: ${language}\nRewrite this internal thought/action so a camera can film it through physical behavior, props, or silence:\n\n${input}`;
    case 'director-coverage':
      return `Suggest 3 practical camera setups (lens mm + shot size + movement) to shoot this scene beat:\n\n${input}`;
  }
}

export function loadAiConfig(): HybridAiConfig {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;
  try {
    const raw = window.localStorage.getItem('dr_screenplay_ai_config_v1');
    return raw ? { ...DEFAULT_CONFIG, ...JSON.parse(raw) } : DEFAULT_CONFIG;
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveAiConfig(cfg: Partial<HybridAiConfig>): HybridAiConfig {
  const merged = { ...loadAiConfig(), ...cfg };
  if (typeof window !== 'undefined') {
    window.localStorage.setItem('dr_screenplay_ai_config_v1', JSON.stringify(merged));
  }
  return merged;
}

async function tryOllama(prompt: string, cfg: HybridAiConfig): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${cfg.ollamaUrl.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.ollamaModel,
        prompt: `${SYSTEM_RULES}\n\n${prompt}`,
        stream: false,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { response?: string };
    return data.response?.trim() || null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function tryGemini(prompt: string, cfg: HybridAiConfig): Promise<string | null> {
  if (!cfg.geminiApiKey?.trim()) return null;
  try {
    const model = cfg.geminiModel || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      cfg.geminiApiKey.trim()
    )}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${SYSTEM_RULES}\n\n${prompt}` }] }],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
  } catch {
    return null;
  }
}

export async function runHybridAiTask(params: {
  task: AiTaskKind;
  input: string;
  language?: string;
}): Promise<HybridAiResult> {
  const cfg = loadAiConfig();
  const prompt = buildTaskPrompt(params.task, params.input, params.language || 'Tanglish');

  // 1. Local Ollama first (zero cost, private)
  const localOut = await tryOllama(prompt, cfg);
  if (localOut) return { provider: 'ollama', text: localOut };

  // 2. Gemini API fallback
  const cloudOut = await tryGemini(prompt, cfg);
  if (cloudOut) return { provider: 'gemini', text: cloudOut };

  // 3. Guaranteed Offline Fallback
  return {
    provider: 'offline-fallback',
    text:
      params.task === 'director-coverage'
        ? '1) 35mm Master Wide — establish geography & actor blocking.\n2) 50mm OTS — hold on the listener’s reaction.\n3) 85mm Close-Up — isolate the key prop or eye-line shift.'
        : 'AI engines offline. Start local Ollama (`ollama run dr-screenplay:latest`) or add a free Gemini API key in AI Setup to generate live rewrites.',
  };
}
