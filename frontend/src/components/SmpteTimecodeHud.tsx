import React, { useEffect, useState } from 'react';

interface SmpteTimecodeHudProps {
  isTyping: boolean;
  streakDays?: number;
}

export const SmpteTimecodeHud: React.FC<SmpteTimecodeHudProps> = ({
  isTyping,
  streakDays = 1,
}) => {
  const [frames, setFrames] = useState(0);

  // 24 FPS cinema clock (ticks every ~41.6ms only while studio is open)
  useEffect(() => {
    const id = window.setInterval(() => setFrames((f) => f + 1), 42);
    return () => window.clearInterval(id);
  }, []);

  const totalSecs = Math.floor(frames / 24);
  const ff = String(frames % 24).padStart(2, '0');
  const ss = String(totalSecs % 60).padStart(2, '0');
  const mm = String(Math.floor(totalSecs / 60) % 60).padStart(2, '0');
  const hh = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
  const isFireMode = totalSecs >= 1800; // 30+ mins writing

  return (
    <div
      title={isFireMode ? '30m+ Fire Mode Active' : 'Live 24 FPS Writing Timecode'}
      className={`inline-flex items-center gap-2 rounded border px-2.5 py-1 font-hud text-[11px] tracking-wider transition-colors ${
        isFireMode
          ? 'border-[#E5A93B] bg-[#E5A93B]/10 text-[#E5A93B]'
          : 'border-[#1C222B] bg-[#06080B] text-[#8E98A8]'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full transition-all ${
          isTyping
            ? 'bg-[#E05A4F] shadow-[0_0_8px_#E05A4F]'
            : 'bg-[#334155]'
        }`}
      />
      <span>
        {hh}:{mm}:{ss}:{ff}
      </span>
      <span className="text-[9px] text-[#525D6E]">24FPS</span>
      <span className="border-l border-[#1C222B] pl-2 text-[10px] text-[#E5A93B]">
        {streakDays}D
      </span>
    </div>
  );
};
