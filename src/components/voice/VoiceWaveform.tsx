import React from 'react';

interface VoiceWaveformProps {
  levels: number[];
  isActive: boolean;
  durationSec?: number;
  compact?: boolean;
}

function formatDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/**
 * Reactive audio waveform driven by Web Audio AnalyserNode levels
 * styled in A1 MOBILES pink/red and white liquid glass.
 */
export const VoiceWaveform: React.FC<VoiceWaveformProps> = ({
  levels,
  isActive,
  durationSec = 0,
  compact = false,
}) => {
  const safeLevels = levels && levels.length > 0 ? levels : Array.from({ length: 18 }, () => 0.14);

  return (
    <div
      className={`w-full rounded-[18px] bg-white/75 backdrop-blur-xl border border-rose-100/90 shadow-[inset_0_1px_3px_rgba(255,255,255,0.9)] ${
        compact ? 'px-3 py-2' : 'px-4 py-3'
      }`}
    >
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full ${
              isActive ? 'bg-rose-600 animate-pulse shadow-[0_0_8px_rgba(225,29,72,0.8)]' : 'bg-slate-300'
            }`}
          />
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
            {isActive ? 'Listening — Speak All Details' : 'Audio Ready'}
          </span>
        </div>
        <span className="text-[11px] font-black tabular-nums text-slate-600">
          {formatDuration(durationSec)}
        </span>
      </div>

      <div
        className={`flex items-center justify-between gap-[3px] ${
          compact ? 'h-7' : 'h-11'
        }`}
        aria-hidden="true"
      >
        {safeLevels.map((lvl, idx) => {
          const pct = Math.round(Math.min(1, Math.max(0.12, lvl)) * 100);
          return (
            <span
              key={idx}
              style={{ height: `${isActive ? pct : 18}%` }}
              className={`flex-1 rounded-full transition-all duration-75 ${
                isActive
                  ? 'bg-gradient-to-t from-rose-600 via-pink-500 to-rose-300'
                  : 'bg-rose-200/80'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};
