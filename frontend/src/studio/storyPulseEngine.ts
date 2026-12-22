// src/studio/storyPulseEngine.ts
import type { DraftBlock } from './scriptCraftEngine';
import { extractSceneUnits } from './narrativeStructureLab';

export interface PulsePoint {
  sceneNumber: string;
  slugline: string;
  tension: number; // 0 - 100
  actionRatio: number; // 0 - 100
  wordCount: number;
  estMinutes: number;
  pacingFlag: 'Sharp' | 'Slow Burn' | 'Flat Spot' | 'Peak';
}

export interface TableReadCue {
  blockId: string;
  speaker: string;
  text: string;
  pitch: number;
  rate: number;
}

/**
 * Computes scene-by-scene tension, action/dialogue balance, and pacing flags
 * for the PulseArc graph.
 */
export function buildStoryPulseMetrics(blocks: DraftBlock[]): {
  points: PulsePoint[];
  totalMinutes: number;
  avgTension: number;
  flatScenes: string[];
} {
  const units = extractSceneUnits(blocks);
  let rawTotalMinutes = 0;

  const points: PulsePoint[] = units.map((u) => {
    const actionWords = u.blocks
      .filter((b) => b.kind === 'action')
      .reduce((s, b) => s + b.text.split(/\s+/).filter(Boolean).length, 0);
    const dialWords = u.blocks
      .filter((b) => b.kind === 'dialogue')
      .reduce((s, b) => s + b.text.split(/\s+/).filter(Boolean).length, 0);
    const wordCount = Math.max(1, actionWords + dialWords);
    const actionRatio = Math.round((actionWords / wordCount) * 100);
    // Natural screenplay pacing: ~210 action wpm, ~145 dialogue wpm (no artificial 0.4m/scene floor)
    const rawMins = Math.max(0.1, actionWords / 210 + dialWords / 145);
    rawTotalMinutes += rawMins;
    const estMinutes = Number(rawMins.toFixed(1));

    let pacingFlag: PulsePoint['pacingFlag'] = 'Sharp';
    if (u.tensionScore >= 72) pacingFlag = 'Peak';
    else if (u.tensionScore < 42 && wordCount > 55) pacingFlag = 'Flat Spot';
    else if (u.tensionScore < 48) pacingFlag = 'Slow Burn';

    return {
      sceneNumber: u.sceneNumber,
      slugline: u.slugline,
      tension: u.tensionScore,
      actionRatio,
      wordCount,
      estMinutes,
      pacingFlag,
    };
  });

  const totalMinutes = Number(rawTotalMinutes.toFixed(1));
  const avgTension = Math.round(
    points.reduce((sum, p) => sum + p.tension, 0) / Math.max(1, points.length)
  );
  const flatScenes = points
    .filter((p) => p.pacingFlag === 'Flat Spot')
    .map((p) => `SC ${p.sceneNumber}`);

  return { points, totalMinutes, avgTension, flatScenes };
}

/**
 * Converts DraftBlocks into a sequential Web Speech API Table-Read queue
 * with distinct pitch/rate profiles per character vs. Narrator.
 */
export function buildTableReadQueue(blocks: DraftBlock[]): TableReadCue[] {
  const cues: TableReadCue[] = [];
  const charPitchMap = new Map<string, number>();
  const pitchPool = [0.85, 1.15, 0.95, 1.25, 0.78, 1.08];
  let currentSpeaker = 'NARRATOR';

  for (const b of blocks) {
    if (b.kind === 'character') {
      currentSpeaker = b.text.replace(/\s*\([^)]+\)/g, '').trim().toUpperCase();
      if (!charPitchMap.has(currentSpeaker)) {
        charPitchMap.set(
          currentSpeaker,
          pitchPool[charPitchMap.size % pitchPool.length]
        );
      }
      continue;
    }

    if (b.kind === 'slugline') {
      currentSpeaker = 'NARRATOR';
      cues.push({
        blockId: b.id,
        speaker: 'SCENE',
        text: b.text,
        pitch: 0.92,
        rate: 1.02,
      });
      continue;
    }

    if (b.kind === 'action' || b.kind === 'transition') {
      currentSpeaker = 'NARRATOR';
      cues.push({
        blockId: b.id,
        speaker: 'NARRATOR',
        text: b.text,
        pitch: 1.0,
        rate: 1.05,
      });
      continue;
    }

    if (b.kind === 'dialogue') {
      cues.push({
        blockId: b.id,
        speaker: currentSpeaker,
        text: b.text,
        pitch: charPitchMap.get(currentSpeaker) ?? 1.0,
        rate: 0.98,
      });
    }
  }

  return cues;
}
