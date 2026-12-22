import type { DraftBlock } from "./scriptCraftEngine";

export type DoctorSeverity = "critical" | "craft" | "polish";

export interface ScriptDoctorNote {
  id: string;
  category: "Unfilmable" | "Monologue" | "Action Block" | "Slugline" | "Structure" | "Balance";
  severity: DoctorSeverity;
  sceneRef: string;
  excerpt: string;
  issue: string;
  fixHint: string;
}

export interface StructureCheckpoint {
  label: string;
  targetWindow: string;
  detectedScene: string;
  status: "Present" | "Check" | "Missing";
  note: string;
}

export interface CodeFirstDoctorReport {
  craftScore: number; // 0-100 deterministic score
  sceneCount: number;
  totalWords: number;
  actionWords: number;
  dialogueWords: number;
  actionPct: number;
  dialoguePct: number;
  unfilmableCount: number;
  monologueCount: number;
  wallOfTextCount: number;
  sluglineIssueCount: number;
  checkpoints: StructureCheckpoint[];
  notes: ScriptDoctorNote[];
  summaryVerdict: string;
}

const UNFILMABLE_PATTERNS: RegExp[] = [
  /\b(thinks?|thought|thinking)\b/i,
  /\b(feels?|felt|feeling)\b/i,
  /\b(realizes?|realized)\b/i,
  /\b(remembers?|remembered)\b/i,
  /\b(decides?|decided)\b/i,
  /\b(hopes?|hoped|wonders?|wondered)\b/i,
  /\b(regrets?|regretted|fears?|feared)\b/i,
  /\b(knows?|knew)\s+(that|he|she|it|they)\b/i,
  /\b(wants?|wanted)\s+to\b/i,
  /\b(yochikkir\w*|ninaikkir\w*|purinjukitt\w*|manasukulla|varuthapadur\w*|payapadur\w*)\b/i,
];

const SLUG_PREFIX_RE = /^(INT\.|EXT\.|INT\/EXT\.|EXT\/INT\.|I\/E\.)\s+/i;
const SLUG_TIME_RE = /\b(DAY|NIGHT|MORNING|EVENING|DUSK|DAWN|CONTINUOUS|LATER|SAME|SUNSET|SUNRISE)\b/i;

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function clip(text: string, max = 96): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * 100% deterministic, zero-AI screenplay diagnostics engine built for real writers.
 * Works offline, instantaneously, across English, Tamil, and Tanglish drafts.
 */
export function runCodeFirstScriptDoctor(blocks: DraftBlock[]): CodeFirstDoctorReport {
  const notes: ScriptDoctorNote[] = [];
  let currentScene = "1";
  let sceneCount = 0;
  let actionWords = 0;
  let dialogueWords = 0;
  let unfilmableCount = 0;
  let monologueCount = 0;
  let wallOfTextCount = 0;
  let sluglineIssueCount = 0;

  blocks.forEach((b, idx) => {
    const wc = wordCount(b.text);

    if (b.kind === "slugline") {
      sceneCount += 1;
      currentScene = b.sceneNumber || String(sceneCount);
      const hasPrefix = SLUG_PREFIX_RE.test(b.text.trim());
      const hasTime = SLUG_TIME_RE.test(b.text.trim());
      if (!hasPrefix || !hasTime) {
        sluglineIssueCount += 1;
        notes.push({
          id: `slug-${idx}`,
          category: "Slugline",
          severity: "polish",
          sceneRef: `SC ${currentScene}`,
          excerpt: clip(b.text, 72),
          issue: !hasPrefix
            ? "Missing INT. or EXT. location prefix."
            : "Missing time-of-day tag (DAY / NIGHT / CONTINUOUS).",
          fixHint: "Format as `INT. LOCATION - DAY` so scheduling & lighting crews read it cleanly.",
        });
      }
      return;
    }

    if (b.kind === "action") {
      actionWords += wc;

      // 1. Wall-of-text readability check (4+ lines in Courier Prime ≈ 65+ words)
      if (wc >= 65) {
        wallOfTextCount += 1;
        notes.push({
          id: `wall-${idx}`,
          category: "Action Block",
          severity: "craft",
          sceneRef: `SC ${currentScene}`,
          excerpt: clip(b.text),
          issue: `Heavy action block (${wc} words — over ~4 lines on a script page).`,
          fixHint: "Break into crisp 2–3 line visual beats so directors and actors scan faster.",
        });
      }

      // 2. Unfilmable internal-thought detection
      const matched = UNFILMABLE_PATTERNS.find((re) => re.test(b.text));
      if (matched) {
        unfilmableCount += 1;
        const m = b.text.match(matched)?.[0] ?? "internal thought";
        notes.push({
          id: `unfilm-${idx}`,
          category: "Unfilmable",
          severity: "critical",
          sceneRef: `SC ${currentScene}`,
          excerpt: clip(b.text),
          issue: `Unfilmable phrasing ("${m}") — cameras cannot photograph inner thoughts.`,
          fixHint: "Replace with physical action, eye-line, prop interaction, or silence.",
        });
      }
      return;
    }

    if (b.kind === "dialogue") {
      dialogueWords += wc;
      if (wc >= 55) {
        monologueCount += 1;
        notes.push({
          id: `mono-${idx}`,
          category: "Monologue",
          severity: "craft",
          sceneRef: `SC ${currentScene}`,
          excerpt: clip(b.text),
          issue: `Long uninterrupted dialogue (${wc} words).`,
          fixHint: "Insert a physical reaction beat or trim on-the-nose exposition for sharper rhythm.",
        });
      }
    }
  });

  const totalWords = actionWords + dialogueWords;
  const actionPct = totalWords > 0 ? Math.round((actionWords / totalWords) * 100) : 50;
  const dialoguePct = totalWords > 0 ? 100 - actionPct : 50;

  if (totalWords >= 180 && dialoguePct > 74) {
    notes.push({
      id: "balance-dial",
      category: "Balance",
      severity: "craft",
      sceneRef: "FULL DRAFT",
      excerpt: `Dialogue ${dialoguePct}% / Action ${actionPct}%`,
      issue: "Script leans dialogue-heavy (feels close to a radio play).",
      fixHint: "Convert 1–2 explanatory lines into silent visual storytelling or prop beats.",
    });
  } else if (totalWords >= 180 && actionPct > 86) {
    notes.push({
      id: "balance-act",
      category: "Balance",
      severity: "polish",
      sceneRef: "FULL DRAFT",
      excerpt: `Action ${actionPct}% / Dialogue ${dialoguePct}%`,
      issue: "Very sparse dialogue — great for thriller/horror, confirm it's intentional.",
      fixHint: "If dramatic tension needs voice, add 1 sharp subtext exchange per key turn.",
    });
  }

  // Deterministic Structure Checkpoint Map (Feature / Short-friendly ratios)
  const scAt = (ratio: number) =>
    sceneCount > 0 ? `SC ${Math.max(1, Math.min(sceneCount, Math.round(sceneCount * ratio)))}` : "—";

  const checkpoints: StructureCheckpoint[] = [
    {
      label: "Hook / Inciting Turn",
      targetWindow: "10% – 15%",
      detectedScene: sceneCount >= 3 ? scAt(0.12) : "—",
      status: sceneCount >= 3 ? "Present" : "Missing",
      note:
        sceneCount >= 3
          ? "Confirm the central problem disturbs the hero's normal world here."
          : "Add at least 3 scenes to anchor Act I setup & hook.",
    },
    {
      label: "Midpoint / Interval Bang",
      targetWindow: "45% – 55%",
      detectedScene: sceneCount >= 5 ? scAt(0.5) : "—",
      status: sceneCount >= 6 ? "Present" : sceneCount >= 4 ? "Check" : "Missing",
      note:
        sceneCount >= 5
          ? "Does this scene flip the stakes or reveal something irreversible?"
          : "Expand mid-act scenes to build toward a clear midpoint turn.",
    },
    {
      label: "All-Is-Lost / Low Point",
      targetWindow: "72% – 80%",
      detectedScene: sceneCount >= 6 ? scAt(0.76) : "—",
      status: sceneCount >= 6 ? "Present" : "Check",
      note: "Hero should face their highest cost right before the final choice.",
    },
    {
      label: "Climax & Resolution",
      targetWindow: "88% – 100%",
      detectedScene: sceneCount >= 4 ? scAt(0.95) : "—",
      status: sceneCount >= 4 ? "Present" : "Missing",
      note: "Ensure the climax answers the exact question posed in the opening hook.",
    },
  ];

  // Transparent, fair writer-first Craft Score
  let score = 92;
  score -= Math.min(24, unfilmableCount * 3);
  score -= Math.min(18, monologueCount * 4);
  score -= Math.min(16, wallOfTextCount * 3);
  score -= Math.min(12, sluglineIssueCount * 2);
  if (sceneCount < 3) score -= 12;
  if (totalWords >= 180 && dialoguePct > 74) score -= 6;
  const craftScore = Math.max(25, Math.min(98, Math.round(score)));

  // Sort Critical -> Craft -> Polish
  const order: Record<DoctorSeverity, number> = { critical: 0, craft: 1, polish: 2 };
  notes.sort((a, b) => order[a.severity] - order[b.severity]);

  const summaryVerdict =
    craftScore >= 85
      ? "Camera-ready page craft. Tighten minor polish notes and lock for table-read."
      : craftScore >= 68
      ? "Solid dramatic foundation. Clearing unfilmable & pacing flags will lift this draft sharply."
      : "Early structural draft. Fix unfilmable lines, action blocks, and sluglines before AI polish.";

  return {
    craftScore,
    sceneCount,
    totalWords,
    actionWords,
    dialogueWords,
    actionPct,
    dialoguePct,
    unfilmableCount,
    monologueCount,
    wallOfTextCount,
    sluglineIssueCount,
    checkpoints,
    notes: notes.slice(0, 18),
    summaryVerdict,
  };
}
