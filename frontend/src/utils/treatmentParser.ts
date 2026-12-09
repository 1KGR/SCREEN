export interface ParsedSceneBlock {
  id: string;
  sceneNumber: number;
  rawSlugline: string;
  normalizedSlugline: string;
  timeOfDay: "DAY" | "NIGHT" | "MORNING" | "EVENING" | "DUSK" | "DAWN" | "CONTINUOUS";
  languageHint: "en" | "ta" | "tanglish";
  treatmentText: string;
  characters: string[];
  estimatedMinutes: number;
  confidence: "high" | "medium" | "low";
}

export interface TreatmentParseResult {
  title: string;
  loglineGuess: string;
  scenes: ParsedSceneBlock[];
  warnings: string[];
}

const SCENE_HEADER_PATTERNS: RegExp[] = [
  /^(?:SC(?:ENE)?\s*#?\s*\d+[\s.:-]*)/i,
  /^(?:காட்சி\s*\d+[\s.:-]*)/i,
  /^(?:\d{1,3}[\s.)\-]+)(?=(?:INT\.?|EXT\.?|I\/E\.?|SC\b|காட்சி\b))/i,
  /^(?:INT\.?|EXT\.?|I\/E\.?)\s+.+/i,
  /^(?:DAY\s+\d+(?:\s*(?:TO|-|–)\s*DAY\s*\d+)?)\s*[:.-]?\s*$/i,
];

const LOCATION_KEYWORDS = [
  "KOVIL", "TEMPLE", "BAR", "HOUSE", "HOME", "STREET", "ROAD", "HOSPITAL",
  "CAR", "ROOM", "OFFICE", "STATION", "BEACH", "FOREST", "MANDAPAM", "TERRACE",
  "KITCHEN", "COLLEGE", "POLICE", "COURT", "BOOTH",
];

const TAMIL_CHAR_REGEX = /[\u0B80-\u0BFF]/;
const TANGLISH_MARKERS =
  /\b(pannuraan|pannuraa|solraar|solraan|irukkaan|irukkaa|vandhu|vanthu|pothu|kitta|veedu|maapla|ponnu|paathu|kekkuraan|illa|aagum)\b/i;

function detectLanguage(text: string): "en" | "ta" | "tanglish" {
  if (TAMIL_CHAR_REGEX.test(text)) return "ta";
  if (TANGLISH_MARKERS.test(text)) return "tanglish";
  return "en";
}

function detectTimeOfDay(text: string): ParsedSceneBlock["timeOfDay"] {
  const upper = text.toUpperCase();
  if (/\b(NIGHT|IRAVU|RATHRI|இரவு)\b/.test(upper)) return "NIGHT";
  if (/\b(MORNING|KAALAI|காலை)\b/.test(upper)) return "MORNING";
  if (/\b(EVENING|MAALAI|மாலை)\b/.test(upper)) return "EVENING";
  if (/\b(DUSK|SANDHI|அந்தி)\b/.test(upper)) return "DUSK";
  if (/\b(DAWN|VIDIYAL|விடியல்)\b/.test(upper)) return "DAWN";
  if (/\b(CONT|CONTINUOUS|THODARCHI)\b/.test(upper)) return "CONTINUOUS";
  return "DAY";
}

function isSceneBoundaryLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 140) return false;

  if (/^(TITLE\s*:|LOGLINE\s*:|SYNOPSIS\s*:|AUTHOR\s*:)/i.test(trimmed)) {
    return false;
  }

  return SCENE_HEADER_PATTERNS.some((rx) => rx.test(trimmed));
}

function normalizeToSlugline(
  rawHeader: string,
  bodySample: string,
  sceneIndex: number,
  tod: ParsedSceneBlock["timeOfDay"]
): string {
  const cleaned = rawHeader
    .replace(/^(?:SC(?:ENE)?\s*#?\s*\d+[\s.:-]*)/i, "")
    .replace(/^(?:\d{1,3}[\s.)\-]+)/, "")
    .trim();

  if (/^(INT\.?|EXT\.?|I\/E\.?)\b/i.test(cleaned)) {
    const hasTod = /\b(DAY|NIGHT|MORNING|EVENING|DUSK|DAWN|CONTINUOUS)\b/i.test(cleaned);
    return hasTod ? cleaned.toUpperCase() : `${cleaned.toUpperCase()} - ${tod}`;
  }

  const upperBody = bodySample.toUpperCase();
  const matchedLoc = LOCATION_KEYWORDS.find((kw) => upperBody.includes(kw));
  const prefix = /\b(EXT|OUTSIDE|KOVIL|STREET|ROAD|BEACH)\b/i.test(
    `${cleaned} ${matchedLoc ?? ""}`
  )
    ? "EXT."
    : "INT.";

  const place = cleaned || matchedLoc || `SCENE ${sceneIndex}`;
  return `${prefix} ${place.toUpperCase()} - ${tod}`;
}

function extractLikelyCharacters(text: string): string[] {
  const blacklist = new Set([
    "INT", "EXT", "DAY", "NIGHT", "MORNING", "EVENING", "DUSK", "DAWN",
    "CUT", "MATCH", "SMASH", "SCENE", "SC", "TITLE", "TREATMENT", "ACT",
    "THE", "AND", "WITH", "FROM", "INTO", "OVER", "UNDER", "NEAR",
  ]);

  const found = new Map<string, number>();

  const capMatches = text.match(/\b[A-Z][A-Z0-9_]{1,17}\b/g) || [];
  for (const raw of capMatches) {
    if (blacklist.has(raw) || /^\d+$/.test(raw)) continue;
    found.set(raw, (found.get(raw) ?? 0) + 1);
  }

  const nameMatches =
    text.match(
      /\b([A-Z][a-z]{2,14})\s+(?:pesa|solraar|solraan|paakkuraan|paakkuraa|vandhu|vanthu|nadakkuraan|nadakkuraa|says|asks|looks|walks|turns)\b/g
    ) || [];
  for (const phrase of nameMatches) {
    const name = phrase.split(/\s+/)[0].toUpperCase();
    if (!blacklist.has(name)) {
      found.set(name, (found.get(name) ?? 0) + 2);
    }
  }

  return Array.from(found.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name]) => name);
}

/**
 * Splits a raw pasted or uploaded treatment (.txt / .md / extracted text)
 * into structured scenes without losing narrative context.
 */
export function parseRawTreatment(rawInput: string): TreatmentParseResult {
  const warnings: string[] = [];
  const normalizedInput = rawInput.replace(/\r\n/g, "\n").trim();

  if (!normalizedInput) {
    return {
      title: "UNTITLED TREATMENT",
      loglineGuess: "",
      scenes: [],
      warnings: ["Treatment text is empty. Paste text or upload a readable file."],
    };
  }

  const lines = normalizedInput.split("\n");

  let title = "UNTITLED TREATMENT";
  let startLineIdx = 0;
  const firstNonEmpty = lines.findIndex((l) => l.trim().length > 0);
  if (firstNonEmpty !== -1) {
    const firstLine = lines[firstNonEmpty].trim();
    const titleMatch = firstLine.match(/^TITLE\s*:\s*(.+)$/i);
    if (titleMatch) {
      title = titleMatch[1].trim().toUpperCase();
      startLineIdx = firstNonEmpty + 1;
    } else if (
      firstLine.length <= 60 &&
      !isSceneBoundaryLine(firstLine) &&
      lines[firstNonEmpty + 1]?.trim() === ""
    ) {
      title = firstLine.toUpperCase();
      startLineIdx = firstNonEmpty + 2;
    }
  }

  interface RawChunk {
    header: string;
    bodyLines: string[];
    explicitHeader: boolean;
  }

  const chunks: RawChunk[] = [];
  let current: RawChunk | null = null;

  for (let i = startLineIdx; i < lines.length; i++) {
    const line = lines[i];
    if (isSceneBoundaryLine(line)) {
      if (current) chunks.push(current);
      current = {
        header: line.trim(),
        bodyLines: [],
        explicitHeader: true,
      };
    } else {
      if (!current) {
        current = {
          header: "",
          bodyLines: [],
          explicitHeader: false,
        };
      }
      current.bodyLines.push(line);
    }
  }
  if (current) chunks.push(current);

  let finalChunks = chunks;
  if (chunks.length === 1 && !chunks[0].explicitHeader) {
    warnings.push(
      "No explicit INT./EXT. or Scene numbers detected — split by story paragraphs. Review scene boundaries before creating project."
    );
    const paragraphs = normalizedInput
      .split(/\n\s*\n+/)
      .map((p) => p.trim())
      .filter(Boolean);

    finalChunks = paragraphs.map((para, idx) => ({
      header: `BEAT ${idx + 1}`,
      bodyLines: [para],
      explicitHeader: false,
    }));
  }

  const scenes: ParsedSceneBlock[] = finalChunks
    .map((chunk, idx) => {
      const bodyText = chunk.bodyLines.join("\n").trim();
      const combined = `${chunk.header}\n${bodyText}`.trim();
      if (!combined) return null;

      const wordCount = combined.split(/\s+/).filter(Boolean).length;
      const tod = detectTimeOfDay(combined);
      const lang = detectLanguage(combined);
      const slugline = normalizeToSlugline(chunk.header, bodyText, idx + 1, tod);
      const characters = extractLikelyCharacters(bodyText);
      const estimatedMinutes = Math.max(1, Math.round(wordCount / 150) || 1);

      const confidence: ParsedSceneBlock["confidence"] = chunk.explicitHeader
        ? "high"
        : wordCount >= 25
          ? "medium"
          : "low";

      return {
        id: `scene-${idx + 1}-${Date.now()}`,
        sceneNumber: idx + 1,
        rawSlugline: chunk.header || `Scene ${idx + 1}`,
        normalizedSlugline: slugline,
        timeOfDay: tod,
        languageHint: lang,
        treatmentText: bodyText || chunk.header,
        characters,
        estimatedMinutes,
        confidence,
      };
    })
    .filter((s): s is ParsedSceneBlock => s !== null);

  if (scenes.length === 0) {
    warnings.push("Could not isolate distinct scenes automatically.");
  }

  const firstPara = scenes[0]?.treatmentText.split(/\n+/)[0] ?? "";
  const loglineGuess = firstPara.slice(0, 180);

  return {
    title,
    loglineGuess,
    scenes,
    warnings,
  };
}

/**
 * Chunks parsed scenes into small batches (default 6 scenes) so Gemini/Ollama
 * can enrich/convert to Fountain without hitting token limits or corrupting JSON.
 */
export function chunkScenesForAi<T>(items: T[], batchSize = 6): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push(items.slice(i, i + batchSize));
  }
  return batches;
}
