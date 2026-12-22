import React, { useMemo, useState } from 'react';
import { CheckCircle2, GitCompare, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import type { DraftBlock } from '../studio/scriptCraftEngine';
import {
  computeScriptSealHash,
  diffDraftBlocks,
  type DraftSnapshot,
  type RevisionColor,
} from '../studio/draftLedgerEngine';

interface DraftLedgerTabProps {
  projectTitle: string;
  author: string;
  currentBlocks: DraftBlock[];
  onRestoreSnapshot: (blocks: DraftBlock[]) => void;
}

const REVISION_COLORS: Array<{ color: RevisionColor; dot: string }> = [
  { color: 'White', dot: '#F5F5F7' },
  { color: 'Blue', dot: '#60A5FA' },
  { color: 'Pink', dot: '#F472B6' },
  { color: 'Yellow', dot: '#FACC15' },
  { color: 'Green', dot: '#4ADE80' },
];

export const DraftLedgerTab: React.FC<DraftLedgerTabProps> = ({
  projectTitle,
  author,
  currentBlocks,
  onRestoreSnapshot,
}) => {
  const [snapshots, setSnapshots] = useState<DraftSnapshot[]>([]);
  const [selectedColor, setSelectedColor] = useState<RevisionColor>('Blue');
  const [commitNote, setCommitNote] = useState('');
  const [compareId, setCompareId] = useState<string>('');
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyStatus, setVerifyStatus] = useState<'idle' | 'match' | 'mismatch'>('idle');

  const handleLockSnapshot = async () => {
    const sealHash = await computeScriptSealHash(projectTitle, author, currentBlocks);
    const nextNum = snapshots.length + 1;
    const snap: DraftSnapshot = {
      id: `snap-${Date.now()}`,
      versionLabel: `v${nextNum} · ${selectedColor}`,
      color: selectedColor,
      createdAt: Date.now(),
      note: commitNote.trim() || `Locked ${selectedColor} revision`,
      sealHash,
      blocks: currentBlocks,
    };
    setSnapshots((prev) => [snap, ...prev]);
    setCompareId(snap.id);
    setCommitNote('');
  };

  const handleVerifySeal = async () => {
    const currentHash = await computeScriptSealHash(projectTitle, author, currentBlocks);
    const target = verifyInput.trim().toLowerCase();
    if (!target) return;
    setVerifyStatus(currentHash.toLowerCase() === target ? 'match' : 'mismatch');
  };

  const compareSnap = snapshots.find((s) => s.id === compareId) ?? snapshots[0];
  const diff = useMemo(
    () => (compareSnap ? diffDraftBlocks(compareSnap.blocks, currentBlocks) : null),
    [compareSnap, currentBlocks]
  );

  return (
    <div className="min-h-screen bg-[#0A0A0A] p-6 text-[#F5F5F7] space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2C2E] pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#FDB833]">
            DraftLedger · Revisions &amp; Authorship Seal
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#F5F5F7]">
            {projectTitle} ({snapshots.length} Locked Drafts)
          </h2>
        </div>

        {/* Lock New Revision Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedColor}
            onChange={(e) => setSelectedColor(e.target.value as RevisionColor)}
            className="rounded-md border border-[#2C2C2E] bg-[#161618] px-2.5 py-1.5 text-xs text-[#F5F5F7]"
          >
            {REVISION_COLORS.map((r) => (
              <option key={r.color} value={r.color}>
                {r.color} Draft
              </option>
            ))}
          </select>
          <input
            value={commitNote}
            onChange={(e) => setCommitNote(e.target.value)}
            placeholder="Revision note (e.g. Climax tightened)..."
            className="w-56 rounded-md border border-[#2C2C2E] bg-[#161618] px-3 py-1.5 text-xs outline-none focus:border-[#FDB833]"
          />
          <button
            type="button"
            onClick={() => void handleLockSnapshot()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#FDB833] px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A]"
          >
            <Lock className="h-3.5 w-3.5" /> Lock &amp; Seal Draft
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Revision Timeline + Seal Verifier */}
        <aside className="lg:col-span-5 space-y-4">
          <section className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#8E98A8]">
              Locked Draft History
            </div>
            {snapshots.length === 0 ? (
              <p className="text-xs text-[#525D6E]">
                Lock your first draft to generate a SHA-256 Proof-of-Authorship Seal and enable diff comparison.
              </p>
            ) : (
              <div className="space-y-2">
                {snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    onClick={() => setCompareId(snap.id)}
                    className={`cursor-pointer rounded-lg border p-3 text-xs transition ${
                      compareSnap?.id === snap.id
                        ? 'border-[#FDB833] bg-[#FDB833]/10'
                        : 'border-[#2C2C2E] bg-[#0A0A0A]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#FDB833]">
                        {snap.versionLabel}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRestoreSnapshot(snap.blocks);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-[#D4D4D8] hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" /> Restore
                      </button>
                    </div>
                    <p className="mt-1 text-[#CBD5E1]">{snap.note}</p>
                    <div className="mt-2 truncate font-mono text-[10px] text-[#525D6E]">
                      SHA-256: {snap.sealHash}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Verify Seal Box */}
          <section className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-2.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#D4D4D8]">
              <ShieldCheck className="h-4 w-4" /> Verify Authorship Seal
            </div>
            <div className="flex gap-2">
              <input
                value={verifyInput}
                onChange={(e) => {
                  setVerifyInput(e.target.value);
                  setVerifyStatus('idle');
                }}
                placeholder="Paste SHA-256 seal hash..."
                className="flex-1 rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5 font-mono text-[11px] outline-none focus:border-[#D4D4D8]"
              />
              <button
                type="button"
                onClick={() => void handleVerifySeal()}
                className="rounded border border-[#D4D4D8]/60 bg-[#D4D4D8]/10 px-3 py-1.5 text-xs font-medium text-[#D4D4D8]"
              >
                Verify
              </button>
            </div>
            {verifyStatus === 'match' && (
              <p className="flex items-center gap-1.5 text-[#D4D4D8]">
                <CheckCircle2 className="h-3.5 w-3.5" /> Exact match — script is unaltered since sealing.
              </p>
            )}
            {verifyStatus === 'mismatch' && (
              <p className="text-[#E05A4F]">
                Hash mismatch — current draft has been modified since this seal was generated.
              </p>
            )}
          </section>
        </aside>

        {/* Right: Line-by-Line Revision Diff Viewer */}
        <section className="lg:col-span-7 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#2C2C2E] pb-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#F5F5F7]">
              <GitCompare className="h-4 w-4 text-[#FDB833]" />
              {compareSnap
                ? `Diff: ${compareSnap.versionLabel} → Current Working Draft`
                : 'Revision Diff Viewer'}
            </span>
            {diff && (
              <span className="font-mono text-[11px]">
                <span className="text-[#D4D4D8]">+{diff.addedCount} added</span>
                {' · '}
                <span className="text-[#E05A4F]">-{diff.removedCount} removed</span>
              </span>
            )}
          </div>

          {!diff ? (
            <div className="py-12 text-center text-xs text-[#525D6E]">
              Lock a snapshot on the left, then edit your script in DraftRoom to inspect exact line-by-line changes here.
            </div>
          ) : (
            <div className="max-h-[460px] space-y-1.5 overflow-y-auto font-mono text-xs">
              {diff.lines.map((line, idx) => (
                <div
                  key={idx}
                  className={`rounded px-3 py-1.5 ${
                    line.status === 'added'
                      ? 'border-l-2 border-[#D4D4D8] bg-[#D4D4D8]/10 text-[#E2E8F0]'
                      : line.status === 'removed'
                      ? 'border-l-2 border-[#E05A4F] bg-[#E05A4F]/10 text-[#FCA5A5] line-through'
                      : 'text-[#8E98A8]'
                  }`}
                >
                  <span className="mr-2 opacity-60">
                    {line.status === 'added' ? '+' : line.status === 'removed' ? '-' : ' '}
                  </span>
                  {line.text}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
