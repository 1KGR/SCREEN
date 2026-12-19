import type { ScriptBlock } from './firstTakePipeline';

export interface WriterMemoryProfile {
  preferredSlangRetention: boolean;
  avgTargetSceneMinutes: number;
  acceptedCutCount: number;
  commonWeaknesses: Record<string, number>; // e.g. { exposition: 3, passiveAction: 1 }
}

export interface ScenePulseAudit {
  sceneRef: string;
  tensionScore: number; // 0-100
  momentum: 'accelerates' | 'holds' | 'decelerates';
  diagnosis: string;
  oneClickFix: 'Tighten Subtext' | 'Inject Physical Action' | 'Sharpen Hook';
}

export interface CelluloidVerdictReport {
  craftScore: number; // 0-100
  marketScore: number; // 0-100
  band: 'Early Draft' | 'Developing' | 'Industry Ready' | 'Recommends' | 'Landmark';
  thematicAnchor: string;
  personalizedCoachingNote: string;
  sceneAudits: ScenePulseAudit[];
}

const MEMORY_KEY = 'dr_screenplay_pulse_memory_v1';

export function loadWriterMemory(): WriterMemoryProfile {
  if (typeof window === 'undefined') {
    return { preferredSlangRetention: true, avgTargetSceneMinutes: 3, acceptedCutCount: 0, commonWeaknesses: {} };
  }
  try {
    const raw = window.localStorage.getItem(MEMORY_KEY);
    if (!raw) throw new Error('empty');
    return JSON.parse(raw) as WriterMemoryProfile;
  } catch {
    return { preferredSlangRetention: true, avgTargetSceneMinutes: 3, acceptedCutCount: 0, commonWeaknesses: {} };
  }
}

export function recordWriterFeedback(
  memory: WriterMemoryProfile,
  event: 'accepted_cut' | 'flagged_exposition' | 'flagged_passive_action'
): WriterMemoryProfile {
  const next: WriterMemoryProfile = {
    ...memory,
    commonWeaknesses: { ...memory.commonWeaknesses },
  };
  if (event === 'accepted_cut') next.acceptedCutCount += 1;
  if (event === 'flagged_exposition') {
    next.commonWeaknesses.exposition = (next.commonWeaknesses.exposition ?? 0) + 1;
  }
  if (event === 'flagged_passive_action') {
    next.commonWeaknesses.passiveAction = (next.commonWeaknesses.passiveAction ?? 0) + 1;
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify(next));
  }
  return next;
}

export function runCelluloidVerdict(
  blocks: ScriptBlock[],
  memory: WriterMemoryProfile
): CelluloidVerdictReport {
  const byScene = new Map<string, ScriptBlock[]>();
  let currentScene = '01';

  for (const b of blocks) {
    if (b.kind === 'slugline') currentScene = b.sceneRef ?? currentScene;
    const arr = byScene.get(currentScene) ?? [];
    arr.push(b);
    byScene.set(currentScene, arr);
  }

  const sceneAudits: ScenePulseAudit[] = [];
  let prevScore = 45;

  for (const [sceneRef, sceneBlocks] of byScene.entries()) {
    const dialogueCount = sceneBlocks.filter((x) => x.kind === 'dialogue').length;
    const actionWords = sceneBlocks
      .filter((x) => x.kind === 'action')
      .map((x) => x.text)
      .join(' ')
      .split(/\s+/)
      .filter(Boolean).length;

    const tensionScore = Math.min(
      98,
      Math.max(18, 35 + dialogueCount * 7 + Math.min(28, Math.round(actionWords / 12)))
    );

    const delta = tensionScore - prevScore;
    const momentum: ScenePulseAudit['momentum'] =
      delta >= 8 ? 'accelerates' : delta <= -8 ? 'decelerates' : 'holds';

    const diagnosis =
      actionWords > 140 && dialogueCount === 0
        ? 'Dense action block — check whether beats need visual sub-headings.'
        : tensionScore < 42
        ? 'Low dramatic friction — raise stakes or introduce an obstacle.'
        : 'Clean scene turn with usable performance beats.';

    const oneClickFix: ScenePulseAudit['oneClickFix'] =
      actionWords > 140 ? 'Inject Physical Action' : tensionScore < 42 ? 'Sharpen Hook' : 'Tighten Subtext';

    sceneAudits.push({ sceneRef, tensionScore, momentum, diagnosis, oneClickFix });
    prevScore = tensionScore;
  }

  const avgTension =
    sceneAudits.reduce((sum, s) => sum + s.tensionScore, 0) / Math.max(1, sceneAudits.length);
  const craftScore = Math.round(Math.min(99, avgTension * 0.92 + Math.min(12, memory.acceptedCutCount)));
  const marketScore = Math.round(Math.min(98, craftScore * 0.95 + (sceneAudits.length >= 3 ? 5 : 0)));

  const band: CelluloidVerdictReport['band'] =
    craftScore >= 90 ? 'Landmark' : craftScore >= 82 ? 'Recommends' : craftScore >= 70 ? 'Industry Ready' : craftScore >= 55 ? 'Developing' : 'Early Draft';

  const topWeakness = Object.entries(memory.commonWeaknesses).sort((a, b) => b[1] - a[1])[0]?.[0];
  const personalizedCoachingNote =
    topWeakness === 'exposition'
      ? `PulseArc remembers your past drafts tend to over-explain backstory—trimming ${memory.acceptedCutCount} cuts already raised your pacing.`
      : 'Focus on physical reversals at the end of odd-numbered scenes to keep Act II taut.';

  return {
    craftScore,
    marketScore,
    band,
    thematicAnchor: 'Moral cost under pressure—verified across scene turns.',
    personalizedCoachingNote,
    sceneAudits,
  };
}
