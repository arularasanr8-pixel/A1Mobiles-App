import React from 'react';
import { Mic, Square } from 'lucide-react';

interface VoiceRecordingButtonProps {
  variant: 'fab' | 'orb';
  isRecording?: boolean;
  disabled?: boolean;
  bottomOffsetClass?: string;
  label?: string;
  subLabel?: string;
  onClick: () => void;
}

/**
 * Reusable liquid-glass microphone trigger button matching A1 MOBILES red/pink & white theme.
 * - variant="fab": Floating Quick Voice button on Sales Entry & Service Entry pages
 * - variant="orb": Large animated recording orb inside the Quick Voice modal
 */
export const VoiceRecordingButton: React.FC<VoiceRecordingButtonProps> = ({
  variant,
  isRecording = false,
  disabled = false,
  bottomOffsetClass = 'bottom-[142px]',
  label = 'AI Voice',
  subLabel = 'தமிழ் • EN',
  onClick,
}) => {
  if (variant === 'fab') {
    return (
      <div
        className={`fixed left-1/2 -translate-x-1/2 w-full max-w-[430px] ${bottomOffsetClass} z-[55] px-4 flex justify-end pointer-events-none`}
      >
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label="Open Quick AI Voice Entry"
          title="Quick AI Voice Entry (Tamil / English / Tanglish)"
          className="pointer-events-auto group relative flex items-center gap-2 pl-2.5 pr-3.5 py-2 rounded-[22px] bg-white/85 backdrop-blur-2xl border border-white/95 shadow-[0_12px_28px_-6px_rgba(225,29,72,0.34),inset_0_2px_4px_rgba(255,255,255,1)] hover:shadow-[0_14px_32px_-4px_rgba(225,29,72,0.46)] active:scale-95 transition-all disabled:opacity-50"
        >
          <span className="relative flex items-center justify-center w-9 h-9 rounded-full bg-gradient-to-br from-[#F43F5E] via-[#E11D48] to-[#BE123C] text-white shadow-[0_6px_14px_rgba(225,29,72,0.42),inset_0_1.5px_2px_rgba(255,255,255,0.65)]">
            <span className="absolute inset-0 rounded-full bg-rose-400/40 animate-ping [animation-duration:2.6s]" />
            <Mic className="w-4 h-4 relative z-10 stroke-[2.4]" />
          </span>
          <span className="flex flex-col items-start leading-none">
            <span className="text-[11px] font-black tracking-tight text-rose-700">{label}</span>
            <span className="text-[9px] font-bold text-slate-500 mt-0.5">{subLabel}</span>
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex items-center justify-center my-2">
      {isRecording && (
        <>
          <span className="absolute w-28 h-28 rounded-full bg-rose-400/20 animate-ping [animation-duration:1.8s]" />
          <span className="absolute w-24 h-24 rounded-full bg-rose-500/20 animate-pulse" />
        </>
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={isRecording ? 'Stop Voice Recording' : 'Start Voice Recording'}
        className={`relative z-10 w-[82px] h-[82px] rounded-full flex flex-col items-center justify-center text-white transition-all active:scale-95 disabled:opacity-50 ${
          isRecording
            ? 'bg-gradient-to-br from-[#F43F5E] via-[#E11D48] to-[#9F1239] shadow-[0_14px_34px_-6px_rgba(225,29,72,0.62),inset_0_2px_4px_rgba(255,255,255,0.6)] ring-4 ring-rose-200/80'
            : 'bg-gradient-to-br from-[#FB7185] via-[#E11D48] to-[#BE123C] shadow-[0_12px_28px_-6px_rgba(225,29,72,0.48),inset_0_2px_4px_rgba(255,255,255,0.65)] hover:brightness-105'
        }`}
      >
        {isRecording ? (
          <>
            <Square className="w-6 h-6 fill-white stroke-white" />
            <span className="text-[9px] font-black uppercase tracking-wider mt-1">Stop</span>
          </>
        ) : (
          <>
            <Mic className="w-7 h-7 stroke-[2.3]" />
            <span className="text-[9px] font-black uppercase tracking-wider mt-1">Speak</span>
          </>
        )}
      </button>
    </div>
  );
};
