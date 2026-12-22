import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";
import type { DraftBlock } from "../studio/scriptCraftEngine";
import { buildStoryPulseMetrics, buildTableReadQueue } from "../studio/storyPulseEngine";

interface StoryPulseTabProps {
  blocks: DraftBlock[];
}

export const StoryPulseTab: React.FC<StoryPulseTabProps> = ({ blocks }) => {
  const { points, totalMinutes, avgTension, flatScenes } = useMemo(
    () => buildStoryPulseMetrics(blocks),
    [blocks]
  );
  const queue = useMemo(() => buildTableReadQueue(blocks), [blocks]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [activeCueIdx, setActiveCueIdx] = useState<number>(-1);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const stopFlagRef = useRef(false);

  const stopRead = () => {
    stopFlagRef.current = true;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setActiveCueIdx(-1);
  };

  useEffect(() => () => stopRead(), []);

  const speakAt = (idx: number) => {
    if (stopFlagRef.current || idx >= queue.length) {
      setIsPlaying(false);
      setActiveCueIdx(-1);
      return;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    const cue = queue[idx];
    setActiveCueIdx(idx);
    const utter = new SpeechSynthesisUtterance(cue.text);
    utter.pitch = cue.pitch;
    utter.rate = cue.rate;
    utter.onend = () => {
      if (!stopFlagRef.current) speakAt(idx + 1);
    };
    window.speechSynthesis.speak(utter);
  };

  const togglePlay = () => {
    if (isPlaying) {
      stopRead();
      return;
    }
    if (queue.length === 0) return;
    stopFlagRef.current = false;
    setIsPlaying(true);
    speakAt(0);
  };

  // Smooth SVG coordinates (viewBox 720 x 210)
  const svgCoords = points.map((p, idx) => {
    const x = points.length <= 1 ? 360 : 32 + (idx / (points.length - 1)) * 656;
    const y = 176 - (p.tension / 100) * 144;
    return { x, y, point: p };
  });

  const linePath = svgCoords.reduce((acc, c, i) => {
    if (i === 0) return `M ${c.x} ${c.y}`;
    const prev = svgCoords[i - 1];
    const mx = (prev.x + c.x) / 2;
    return `${acc} C ${mx} ${prev.y}, ${mx} ${c.y}, ${c.x} ${c.y}`;
  }, "");

  const areaPath =
    svgCoords.length > 1
      ? `${linePath} L ${svgCoords[svgCoords.length - 1].x} 178 L ${svgCoords[0].x} 178 Z`
      : "";

  const peakCount = points.filter((p) => p.pacingFlag === "Peak").length;
  const activePoint = points[selectedIdx] ?? points[0];

  const avgActionRatio = points.length
    ? Math.round(points.reduce((s, p) => s + p.actionRatio, 0) / points.length)
    : 50;
  const act1Count = Math.max(0, Math.round(points.length * 0.25));
  const act3Count = Math.max(0, Math.round(points.length * 0.25));
  const act2Count = Math.max(0, points.length - act1Count - act3Count);
  const pacingVerdict =
    avgTension >= 65
      ? "High-Octane Thriller Arc"
      : avgActionRatio >= 70
      ? "Visual / Action-Driven"
      : avgActionRatio <= 35
      ? "Dialogue-Led Drama"
      : flatScenes.length >= Math.max(2, Math.round(points.length * 0.2))
      ? "Needs Midpoint Lift"
      : "Balanced Feature Arc";

  return (
    <div className="space-y-6 text-[#F2EFE9]">
      {/* Minimal Editorial Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#45A29E]">
            StoryPulse · Pacing &amp; Table-Read
          </p>
          <h2 className="mt-1 font-cinema text-xl font-bold tracking-tight text-[#F2EFE9]">
            Tension Arc
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            disabled={queue.length === 0}
            className="inline-flex items-center gap-2 rounded-md bg-[#E5A93B] px-3.5 py-1.5 text-xs font-semibold text-[#06080B] transition hover:brightness-105 disabled:opacity-40"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? "Stop Table-Read" : "Table-Read"}
          </button>
          {isPlaying && (
            <button
              type="button"
              onClick={stopRead}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[#D97757]"
              title="Stop"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Hairline Telemetry Strip (Clean, Zero Chunky Cards) */}
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-[var(--border-hairline)] pb-4 text-xs">
        <div>
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#8E98A8]">Scenes</span>
          <span className="font-mono text-lg font-semibold text-[#F2EFE9]">{points.length}</span>
        </div>
        <div>
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#8E98A8]">Est. Runtime</span>
          <span className="font-mono text-lg font-semibold text-[#45A29E]">{totalMinutes}m</span>
        </div>
        <div>
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#8E98A8]">Avg Tension</span>
          <span className="font-mono text-lg font-semibold text-[#E5A93B]">{avgTension}/100</span>
        </div>
        <div>
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#8E98A8]">Peak Beats</span>
          <span className="font-mono text-lg font-semibold text-[#D97757]">{peakCount}</span>
        </div>
        <div>
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#8E98A8]">Flat Spots</span>
          <span className="font-mono text-sm text-[#8E98A8]">
            {flatScenes.length ? flatScenes.slice(0, 4).join(", ") : "Crisp pacing"}
          </span>
        </div>
        <div>
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#8E98A8]">Verdict</span>
          <span className="font-mono text-sm font-semibold text-[var(--accent-gold)]">{pacingVerdict}</span>
        </div>
      </div>

      {/* 3-Act Structure & Action/Dialogue Balance */}
      {points.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#8E98A8]">
              <span>3-Act Distribution</span>
              <span>I: {act1Count} · II: {act2Count} · III: {act3Count}</span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <span style={{ width: `${(act1Count / Math.max(1, points.length)) * 100}%` }} className="bg-[#D4D4D8]" />
              <span style={{ width: `${(act2Count / Math.max(1, points.length)) * 100}%` }} className="bg-[var(--accent-gold)]" />
              <span style={{ width: `${(act3Count / Math.max(1, points.length)) * 100}%` }} className="bg-[#FF453A]" />
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#8E98A8]">
              <span>Action vs. Dialogue</span>
              <span>{avgActionRatio}% / {100 - avgActionRatio}%</span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <span style={{ width: `${avgActionRatio}%` }} className="bg-[var(--accent-gold)]" />
              <span style={{ width: `${100 - avgActionRatio}%` }} className="bg-[#D4D4D8]" />
            </div>
          </div>
        </div>
      )}

      {/* Smooth Bezier Area Tension Graph */}
      <section className="apple-rim rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#8E98A8]">
          <span>Scene-by-Scene Tension</span>
          <span>Click any beat to inspect</span>
        </div>

        <svg viewBox="0 0 720 210" className="w-full">
          <defs>
            <linearGradient id="pulseAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E5A93B" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#E5A93B" stopOpacity="0" />
            </linearGradient>
          </defs>

          {[42, 108, 176].map((y) => (
            <line key={y} x1="24" y1={y} x2="696" y2={y} stroke="#171C24" strokeWidth="1" />
          ))}

          {areaPath && <path d={areaPath} fill="url(#pulseAreaGrad)" />}
          {linePath && (
            <path d={linePath} fill="none" stroke="#E5A93B" strokeWidth="2" strokeLinecap="round" />
          )}

          {svgCoords.map((c, idx) => {
            const labelStep = Math.max(1, Math.ceil(svgCoords.length / 9));
            const tooCloseToEnd =
              idx !== svgCoords.length - 1 &&
              svgCoords.length > 9 &&
              svgCoords.length - 1 - idx < Math.max(2, Math.floor(labelStep * 0.7));
            const showLabel =
              idx === 0 || idx === svgCoords.length - 1 || (idx % labelStep === 0 && !tooCloseToEnd);
            const isSelected = selectedIdx === idx;
            return (
              <g
                key={`${c.point.sceneNumber}-${idx}`}
                onClick={() => setSelectedIdx(idx)}
                onMouseEnter={() => setSelectedIdx(idx)}
                className="cursor-pointer"
              >
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? "5.5" : "3"}
                  fill={
                    isSelected
                      ? "#E5A93B"
                      : c.point.pacingFlag === "Peak"
                      ? "#D97757"
                      : "#45A29E"
                  }
                  stroke="#0B0E13"
                  strokeWidth="1.5"
                />
                {showLabel && (
                  <text
                    x={c.x}
                    y="198"
                    textAnchor="middle"
                    fill="#6E7889"
                    fontSize="9.5"
                    fontFamily="monospace"
                  >
                    SC {idx + 1}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {activePoint && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="font-mono font-semibold text-[#E5A93B]">
                SC {activePoint.sceneNumber}
              </span>
              <span className="truncate font-script text-[#F2EFE9]">{activePoint.slugline}</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-[#8E98A8]">
              <span>Tension <strong className="text-[#E5A93B]">{activePoint.tension}</strong></span>
              <span>{activePoint.wordCount}w</span>
              <span>~{activePoint.estMinutes}m</span>
              <span>Action {activePoint.actionRatio}%</span>
              <span className="text-[#45A29E]">{activePoint.pacingFlag}</span>
            </div>
          </div>
        )}
      </section>

      {/* Active Table-Read Line */}
      {activeCueIdx >= 0 && queue[activeCueIdx] && (
        <div className="flex items-start gap-3 rounded-xl border border-[#E5A93B]/35 bg-[var(--bg-surface)] px-4 py-3 text-xs">
          <Volume2 className="mt-0.5 h-4 w-4 text-[#E5A93B]" />
          <div>
            <span className="font-mono text-[10px] uppercase text-[#E5A93B]">
              {queue[activeCueIdx].speaker}
            </span>
            <p className="mt-0.5 font-script text-[#F2EFE9]">{queue[activeCueIdx].text}</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default StoryPulseTab;
