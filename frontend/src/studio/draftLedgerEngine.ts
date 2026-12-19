// src/studio/draftLedgerEngine.ts
import type { DraftBlock } from './scriptCraftEngine';

export type RevisionColor = 'White' | 'Blue' | 'Pink' | 'Yellow' | 'Green';

export interface DraftSnapshot {
  id: string;
  versionLabel: string; // e.g., "v1 · White"
  color: RevisionColor;
  createdAt: number;
  note: string;
  sealHash: string; // SHA-256 hex digest
  blocks: DraftBlock[];
}

export interface DiffLine {
  status: 'same' | 'added' | 'removed';
  kind: DraftBlock['kind'];
  text: string;
}

/**
 * Computes a deterministic SHA-256 Proof-of-Authorship Seal for a screenplay draft.
 * Runs 100% locally via Web Crypto API.
 */
export async function computeScriptSealHash(
  title: string,
  author: string,
  blocks: DraftBlock[]
): Promise<string> {
  const canonical = JSON.stringify({
    title: title.trim().toUpperCase(),
    author: author.trim(),
    script: blocks.map((b) => `${b.kind}:${b.text.trim()}`),
  });

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(canonical);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Lightweight fallback hash for non-HTTPS local test environments
  let hash = 0;
  for (let i = 0; i < canonical.length; i++) {
    hash = (hash << 5) - hash + canonical.charCodeAt(i);
    hash |= 0;
  }
  return `local-${Math.abs(hash).toString(16).padStart(12, '0')}`;
}

/**
 * Computes a clean line-by-line diff between an older snapshot and the current draft.
 */
export function diffDraftBlocks(
  oldBlocks: DraftBlock[],
  newBlocks: DraftBlock[]
): { lines: DiffLine[]; addedCount: number; removedCount: number } {
  const oldSet = new Set(oldBlocks.map((b) => `${b.kind}::${b.text.trim()}`));
  const newSet = new Set(newBlocks.map((b) => `${b.kind}::${b.text.trim()}`));

  const lines: DiffLine[] = [];
  let addedCount = 0;
  let removedCount = 0;

  for (const b of oldBlocks) {
    const key = `${b.kind}::${b.text.trim()}`;
    if (!newSet.has(key)) {
      lines.push({ status: 'removed', kind: b.kind, text: b.text });
      removedCount += 1;
    }
  }

  for (const b of newBlocks) {
    const key = `${b.kind}::${b.text.trim()}`;
    if (!oldSet.has(key)) {
      lines.push({ status: 'added', kind: b.kind, text: b.text });
      addedCount += 1;
    } else {
      lines.push({ status: 'same', kind: b.kind, text: b.text });
    }
  }

  return { lines, addedCount, removedCount };
}
