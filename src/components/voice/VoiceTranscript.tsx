import React, { useState, useEffect } from 'react';
import { MessageSquareText, Pencil, Sparkles, Check, X } from 'lucide-react';
import { VoiceEntryMode } from '../../services/voice/voiceTypes';

interface VoiceTranscriptProps {
  mode: VoiceEntryMode;
  liveTranscript: string;
  interimTranscript?: string;
  isListening: boolean;
  editable?: boolean;
  isReParsing?: boolean;
  onReParseTranscript?: (editedText: string) => void;
}

const SALE_EXAMPLE_HINT =
  'e.g. "அருள், 9876543210, Samsung A15 ஒரு பீஸ், 14500 ரூபாய், 500 discount, UPI"';
const SERVICE_EXAMPLE_HINT =
  'e.g. "Arul, 9876543210, Samsung A15 display broken and touch not working, advance 500, estimate 2500"';

/**
 * Live speech transcript viewer during recording and editable transcript re-parse panel in preview.
 */
export const VoiceTranscript: React.FC<VoiceTranscriptProps> = ({
  mode,
  liveTranscript,
  interimTranscript = '',
  isListening,
  editable = false,
  isReParsing = false,
  onReParseTranscript,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(liveTranscript);

  useEffect(() => {
    setDraftText(liveTranscript);
  }, [liveTranscript]);

  const hasText = Boolean(liveTranscript.trim() || interimTranscript.trim());

  const handleSubmitEdit = () => {
    const clean = draftText.trim();
    if (!clean || !onReParseTranscript) return;
    setIsEditing(false);
    onReParseTranscript(clean);
  };

  return (
    <div className="w-full rounded-[18px] bg-white/80 backdrop-blur-xl border border-white/95 shadow-[0_4px_16px_rgba(225,29,72,0.06),inset_0_1px_2px_rgba(255,255,255,1)] p-3">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5">
          <MessageSquareText className="w-3.5 h-3.5 text-rose-600" />
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-600">
            {isListening ? 'Live Transcription' : 'Recognized Speech'}
          </span>
        </div>

        {editable && !isListening && !isEditing && onReParseTranscript && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="flex items-center gap-1 text-[10px] font-extrabold text-rose-600 hover:text-rose-700 px-2 py-0.5 rounded-lg bg-rose-50/90 border border-rose-100 active:scale-95 transition-all"
          >
            <Pencil className="w-2.5 h-2.5" />
            Edit Text
          </button>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-2">
          <textarea
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            rows={3}
            placeholder="Edit recognized speech and re-extract fields..."
            className="w-full text-[12px] font-semibold text-slate-800 bg-white rounded-xl border border-rose-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-rose-400/40 resize-none"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDraftText(liveTranscript);
                setIsEditing(false);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200"
            >
              <X className="w-3 h-3" />
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmitEdit}
              disabled={!draftText.trim() || isReParsing}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-extrabold text-white bg-gradient-to-r from-rose-500 to-rose-600 shadow-sm active:scale-95 disabled:opacity-50"
            >
              <Sparkles className="w-3 h-3" />
              Re-Extract Fields
            </button>
          </div>
        </div>
      ) : hasText ? (
        <p className="text-[12.5px] font-semibold text-slate-800 leading-relaxed break-words">
          <span>{liveTranscript}</span>
          {interimTranscript ? (
            <span className="text-rose-500/85 italic">
              {liveTranscript ? ' ' : ''}
              {interimTranscript}
            </span>
          ) : null}
        </p>
      ) : (
        <div className="space-y-1">
          <p className="text-[11.5px] font-medium text-slate-500 leading-snug">
            {isListening
              ? 'Speak naturally in Tamil, English, or Tanglish — all details in one go.'
              : 'Transcript ready for review.'}
          </p>
          <p className="text-[10.5px] font-semibold text-rose-500/80 leading-snug">
            {mode === 'sale' ? SALE_EXAMPLE_HINT : SERVICE_EXAMPLE_HINT}
          </p>
        </div>
      )}
    </div>
  );
};
