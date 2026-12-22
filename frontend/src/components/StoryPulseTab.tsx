import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import type { DraftBlock } from '../studio/scriptCraftEngine';
import {
  buildStoryPulseMetrics,
  buildTableReadQueue,
} from '../studio/storyPulseEngine';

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
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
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
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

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

  // Build SVG Polyline for PulseArc (width 640, height 200)
  const svgCoords = points.map((p, idx) => {
    const x =
      points.length <= 1 ? 320 : 36 + (idx / (points.length - 1)) * 568;
    const y = 180 - (p.tension / 100) * 150;
    return { x, y, point: p };
  });
  const polylinePoints = svgCoords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <div className="min-h-screen bg-[#06080B] p-6 text-[#F2EFE9] space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1C222B] pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#38B2AC]">
            StoryPulse · Pacing &amp; Table-Read
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#F2EFE9]">
            Tension Arc ({points.length} Scenes · ~{totalMinutes} min runtime)
          </h2>
        </div>

        {/* Table-Read Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            disabled={queue.length === 0}
            className="inline-flex items-center gap-2 rounded-md bg-[#E5A93B] px-4 py-2 text-xs font-semibold text-[#06080B] disabled:opacity-40"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? 'Stop Table-Read' : 'Play Table-Read'}
          </button>
          {isPlaying && (
            <button
              type="button"
              onClick={stopRead}
              className="rounded-md border border-[#1C222B] bg-[#0C0F14] p-2 text-[#E05A4F]"
              title="Stop"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#1C222B] bg-[#0C0F14] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#8E98A8]">Avg Tension</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#E5A93B]">{avgTension}/100</div>
        </div>
        <div className="rounded-xl border border-[#1C222B] bg-[#0C0F14] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#8E98A8]">Est. Runtime</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#38B2AC]">{totalMinutes} min</div>
        </div>
        <div className="rounded-xl border border-[#1C222B] bg-[#0C0F14] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#8E98A8]">Flat Spots</div>
          <div className="mt-1 font-mono text-sm font-semibold text-[#E05A4F]">
            {flatScenes.length ? flatScenes.join(', ') : 'None — crisp pacing'}
          </div>
        </div>
      </div>

      {/* PulseArc SVG Tension Curve */}
      <section className="rounded-xl border border-[#1C222B] bg-[#0C0F14] p-5 space-y-3">
        <div className="flex items-center justify-between font-mono text-[11px] text-[#8E98A8]">
          <span>PULSEARC · SCENE-BY-SCENE TENSION CURVE</span>
          <span>PEAK ≥ 75 · FLAT &lt; 42</span>
        </div>

        <svg viewBox="0 0 640 205" className="w-full rounded-lg border border-[#1C222B] bg-[#070A0E]">
          {/* Horizontal Reference Lines */}
          {[40, 105, 170].map((y) => (
            <line key={y} x1="20" y1={y} x2="620" y2={y} stroke="#161C24" strokeDasharray="4 4" />
          ))}

          {svgCoords.length > 1 && (
            <polyline
              fill="none"
              stroke="#E5A93B"
              strokeWidth="2.5"
              points={polylinePoints}
            />
          )}

          {svgCoords.map((c, idx) => {
            const labelStep = Math.max(1, Math.ceil(svgCoords.length / 10));
            const tooCloseToEnd =
              idx !== svgCoords.length - 1 &&
              svgCoords.length > 10 &&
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
                  r={isSelected ? "7" : "5"}
                  fill={
                    c.point.pacingFlag === 'Peak'
                      ? '#E05A4F'
                      : c.point.pacingFlag === 'Flat Spot'
                      ? '#64748B'
                      : '#38B2AC'
                  }
                  stroke={isSelected ? "#E5A93B" : "#06080B"}
                  strokeWidth="2"
                />
                {showLabel && (
                  <text
                    x={c.x}
                    y="196"
                    textAnchor="middle"
                    fill="#8E98A8"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    SC {idx + 1}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {points[selectedIdx] && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1C222B] bg-[#070A0E] px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono font-bold text-[#E5A93B]">SC {points[selectedIdx].sceneNumber}</span>
              <span className="truncate font-medium text-[#F2EFE9]">{points[selectedIdx].slugline}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#8E98A8]">
              <span>Tension: <strong className="text-[#E5A93B]">{points[selectedIdx].tension}/100</strong></span>
              <span>{points[selectedIdx].wordCount} words</span>
              <span>~{points[selectedIdx].estMinutes} min</span>
              <span>Action {points[selectedIdx].actionRatio}%</span>
              <span className="rounded border border-[#1C222B] bg-[#0C0F14] px-2 py-0.5 text-[#38B2AC]">
                {points[selectedIdx].pacingFlag}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Active Table-Read Teleprompter Bar */}
      {activeCueIdx >= 0 && queue[activeCueIdx] && (
        <div className="flex items-start gap-3 rounded-xl border border-[#E5A93B]/40 bg-[#E5A93B]/10 p-4">
          <Volume2 className="mt-0.5 h-4 w-4 text-[#E5A93B]" />
          <div className="text-xs space-y-1">
            <div className="font-mono font-bold text-[#E5A93B]">
              NOW READING · {queue[activeCueIdx].speaker}
            </div>
            <p className="text-sm text-[#F2EFE9]">{queue[activeCueIdx].text}</p>
          </div>
        </div>
      )}
    </div>
  );
};
