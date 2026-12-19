import {
  buildBatchSceneScriptPrompt,
  buildCinemaSystemPrompt,
  CinemaStyleId,
  parseFountainToBlocks,
  sanitizeScreenplayBlocks,
  SceneInput,
  ScreenplayBlock,
  selectStyleExemplar,
} from '../cinema/cinemaStudioEngine';

export type AiProviderId = 'gemini' | 'ollama' | 'odysseus';

export interface StudioAiConfig {
  geminiApiKey?: string;
  geminiModel?: string; // e.g., 'gemini-2.5-flash'
  ollamaBaseUrl?: string; // e.g., 'http://127.0.0.1:11434'
  ollamaModel?: string; // e.g., 'dr-screenplay-pro:7b'
  odysseusBaseUrl?: string; // optional self-hosted workspace proxy
  providerOrder?: AiProviderId[];
  preserveNativeSlang?: boolean;
  requestTimeoutMs?: number;
}

export interface BatchScriptResult {
  providerUsed: AiProviderId | 'deterministic-fallback';
  blocks: ScreenplayBlock[];
  warnings: string[];
  latencyMs: number;
}

export interface CompletenessAudit {
  isHalfDone: boolean;
  totalScenes: number;
  emptyOrStubScenes: string[];
  missingSluglineScenes: string[];
  characterLeakWarnings: string[];
  readinessScore: number; // 0-100
}

const SLUG_LEAK_RX =
  /^(SC(?:ENE)?\s*\d+|INT\.?|EXT\.?|I\/E\.?|DAY\s+\d+|NIGHT|MONTAGE|TREATMENT)\b/i;

function extractJsonArray<T>(raw: string): T[] | null {
  const cleaned = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  cfg: StudioAiConfig
): Promise<string> {
  if (!cfg.geminiApiKey) throw new Error('GEMINI_KEY_MISSING');
  const model = cfg.geminiModel || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    cfg.geminiApiKey
  )}`;

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.45, maxOutputTokens: 4096 },
      }),
    },
    cfg.requestTimeoutMs ?? 25000
  );

  if (!res.ok) {
    throw new Error(`GEMINI_HTTP_${res.status}`);
  }
  const data = await res.json();
  const text =
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text ?? '')
      .join('\n') ?? '';
  if (!text.trim()) throw new Error('GEMINI_EMPTY_RESPONSE');
  return text;
}

async function callOllama(
  systemPrompt: string,
  userPrompt: string,
  cfg: StudioAiConfig
): Promise<string> {
  const base = (cfg.ollamaBaseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const model = cfg.ollamaModel || 'dr-screenplay-pro:7b';
  const res = await fetchWithTimeout(
    `${base}/api/chat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        options: { temperature: 0.4 },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    },
    cfg.requestTimeoutMs ?? 45000
  );

  if (!res.ok) throw new Error(`OLLAMA_HTTP_${res.status}`);
  const data = await res.json();
  const text = data?.message?.content ?? '';
  if (!text.trim()) throw new Error('OLLAMA_EMPTY_RESPONSE');
  return text;
}

async function callOdysseus(
  systemPrompt: string,
  userPrompt: string,
  cfg: StudioAiConfig
): Promise<string> {
  if (!cfg.odysseusBaseUrl) throw new Error('ODYSSEUS_URL_MISSING');
  const base = cfg.odysseusBaseUrl.replace(/\/+$/, '');
  const res = await fetchWithTimeout(
    `${base}/v1/chat/completions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.4,
      }),
    },
    cfg.requestTimeoutMs ?? 30000
  );

  if (!res.ok) throw new Error(`ODYSSEUS_HTTP_${res.status}`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content ?? '';
  if (!text.trim()) throw new Error('ODYSSEUS_EMPTY_RESPONSE');
  return text;
}

/**
 * Generates formatted screenplay blocks for a batch of scenes with automatic
 * provider failover, schema repair, and zero-crash deterministic fallback.
 */
export async function generateBatchScreenplayBlocks(
  scenes: SceneInput[],
  cfg: StudioAiConfig,
  options?: {
    styleId?: CinemaStyleId;
    priorContextSummary?: string;
  }
): Promise<BatchScriptResult> {
  const started = performance.now();
  const warnings: string[] = [];

  const sampleText = scenes.map((s) => `${s.slugline} ${s.summary}`).join('\n');
  const exemplar = selectStyleExemplar(
    sampleText,
    cfg.preserveNativeSlang !== false
  );
  const systemPrompt = buildCinemaSystemPrompt({
    preserveNativeSlang: cfg.preserveNativeSlang !== false,
    styleId: options?.styleId ?? exemplar.id,
  });
  const userPrompt = buildBatchSceneScriptPrompt(
    scenes,
    options?.priorContextSummary
  );

  const order: AiProviderId[] = cfg.providerOrder ?? [
    'ollama',
    'gemini',
    'odysseus',
  ];

  for (const provider of order) {
    try {
      let rawText = '';
      if (provider === 'gemini') rawText = await callGemini(systemPrompt, userPrompt, cfg);
      if (provider === 'ollama') rawText = await callOllama(systemPrompt, userPrompt, cfg);
      if (provider === 'odysseus') {
        rawText = await callOdysseus(systemPrompt, userPrompt, cfg);
      }

      const jsonBlocks = extractJsonArray<ScreenplayBlock>(rawText);
      const parsed =
        jsonBlocks && jsonBlocks.length > 0
          ? jsonBlocks
          : parseFountainToBlocks(rawText);
      const sanitized = sanitizeScreenplayBlocks(parsed);

      if (sanitized.some((b) => b.type === 'slugline')) {
        return {
          providerUsed: provider,
          blocks: sanitized,
          warnings,
          latencyMs: Math.round(performance.now() - started),
        };
      }
      warnings.push(`${provider} returned unheaded draft; retrying next provider.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      warnings.push(`${provider} failed (${msg}).`);
    }
  }

  // Deterministic fallback keeps half-done scripts usable offline
  const fallbackBlocks: ScreenplayBlock[] = [];
  for (const sc of scenes) {
    fallbackBlocks.push({
      type: 'slugline',
      text: (sc.slugline || `INT. SCENE ${sc.sceneNumber} - DAY`).toUpperCase(),
      sceneNumber: sc.sceneNumber,
    });
    fallbackBlocks.push({
      type: 'action',
      text: sc.summary.trim() || '[DRAFT INCOMPLETE — EXPAND IN DRAFTROOM]',
      sceneNumber: sc.sceneNumber,
    });
  }

  warnings.push('Used deterministic studio fallback so draft remains editable.');
  return {
    providerUsed: 'deterministic-fallback',
    blocks: sanitizeScreenplayBlocks(fallbackBlocks),
    warnings,
    latencyMs: Math.round(performance.now() - started),
  };
}

/**
 * Audits real or half-done scripts for missing sluglines, stub scenes,
 * and WorldBook character-extraction leaks before Bound Script export.
 */
export function auditScriptCompleteness(
  scenes: SceneInput[],
  extractedCharacters: string[] = []
): CompletenessAudit {
  const emptyOrStubScenes: string[] = [];
  const missingSluglineScenes: string[] = [];
  let completeCount = 0;

  for (const sc of scenes) {
    const hasSlug = /^(INT\.?|EXT\.?|I\/E\.)\s+.+/i.test((sc.slugline || '').trim());
    if (!hasSlug) missingSluglineScenes.push(`SC ${sc.sceneNumber}`);

    const bodyLen = (sc.scriptText || sc.summary || '').trim().length;
    const hasDialogue =
      sc.blocks?.some((b) => b.type === 'dialogue') ??
      /\n[A-Z]{2,}\n/.test(sc.scriptText || '');

    if (bodyLen < 35) {
      emptyOrStubScenes.push(`SC ${sc.sceneNumber}`);
    } else if (hasSlug && hasDialogue) {
      completeCount += 1;
    } else {
      completeCount += 0.5;
    }
  }

  const characterLeakWarnings = extractedCharacters.filter((c) =>
    SLUG_LEAK_RX.test(c.trim())
  );

  const totalScenes = Math.max(1, scenes.length);
  const readinessScore = Math.round((completeCount / totalScenes) * 100);

  return {
    isHalfDone:
      scenes.length < 3 ||
      emptyOrStubScenes.length > 0 ||
      missingSluglineScenes.length > 0,
    totalScenes: scenes.length,
    emptyOrStubScenes,
    missingSluglineScenes,
    characterLeakWarnings,
    readinessScore,
  };
}
