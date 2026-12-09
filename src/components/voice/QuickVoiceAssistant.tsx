import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Sparkles,
  AlertTriangle,
  RotateCcw,
  Loader2,
  MicOff,
  CheckCircle2,
} from 'lucide-react';
import { useSmartVoiceRecorder } from '../../hooks/useSmartVoiceRecorder';
import {
  ConfirmedSaleVoicePayload,
  ConfirmedServiceVoicePayload,
  ExistingSaleFormSnapshot,
  ExistingServiceFormSnapshot,
  ParsedSaleVoiceResult,
  ParsedServiceVoiceResult,
  SmartVoiceCommand,
  VoiceEntryMode,
  VoiceLanguageHint,
  detectPureControlCommand,
  matchExistingCustomers,
  normalizeMobileDigits,
} from '../../services/voice/voiceTypes';
import {
  matchSingleSaleProduct,
  parseSalesVoiceInput,
} from '../../services/voice/SalesVoiceParser';
import { parseServiceVoiceInput } from '../../services/voice/ServiceVoiceParser';
import { VoiceRecordingButton } from './VoiceRecordingButton';
import { VoiceWaveform } from './VoiceWaveform';
import { VoiceTranscript } from './VoiceTranscript';
import { VoiceConfirmationPreview } from './VoiceConfirmationPreview';

type AssistantStage = 'listening' | 'processing' | 'preview' | 'error';

export interface QuickVoiceAssistantProps {
  mode: VoiceEntryMode;
  isOpen: boolean;
  onClose: () => void;
  realProducts?: any[];
  existingCustomers?: any[];
  availableBrands?: string[];
  popularModels?: Record<string, string[]>;
  commonProblems?: string[];
  existingSaleSnapshot?: ExistingSaleFormSnapshot;
  existingServiceSnapshot?: ExistingServiceFormSnapshot;
  onConfirmSale?: (payload: ConfirmedSaleVoicePayload) => void;
  onConfirmService?: (payload: ConfirmedServiceVoicePayload) => void;
}

const LANGUAGE_OPTIONS: Array<{ value: VoiceLanguageHint; label: string }> = [
  { value: 'mixed', label: 'தமிழ் + EN' },
  { value: 'ta-IN', label: 'தமிழ்' },
  { value: 'en-IN', label: 'English' },
];

function getVoiceErrorTitle(code: string | undefined, mode: VoiceEntryMode): string {
  switch (code) {
    case 'EMPTY_SPEECH':
      return 'Empty Transcript / No Speech';
    case 'SPEECH_RECOGNITION_FAILED':
      return 'Speech Recognition Failed';
    case 'NETWORK_ERROR':
    case 'SERVER_UNREACHABLE':
      return 'Backend Connection Failed';
    case 'API_KEY_MISSING':
    case 'API_KEY_INVALID':
      return 'Gemini API Credentials Error';
    case 'MODEL_NOT_FOUND':
      return 'Gemini Model Unavailable';
    case 'RATE_LIMITED':
      return 'Gemini API Busy (Rate Limit)';
    case 'INVALID_JSON':
      return 'Invalid AI JSON Response';
    case 'MISSING_SALE_DETAILS':
      return 'Missing Sales Information';
    case 'MISSING_SERVICE_DETAILS':
      return 'Missing Service Information';
    case 'GEMINI_API_ERROR':
      return 'Gemini API Failure';
    default:
      return mode === 'sale' ? 'Sales Voice Extraction Failed' : 'Service Voice Extraction Failed';
  }
}

/**
 * A1 MOBILES Quick AI Voice Entry Assistant (QUICK VOICE ONLY — Single Recording).
 * - User speaks all available details in one recording (Tamil, English, or Tanglish).
 * - Hybrid MediaRecorder + Gemini AI Audio Transcription + Structured Extraction + Live Captions.
 * - Supports Smart Voice Commands (control + targeted field updates).
 * - Always releases microphone cleanly on close, unmount, or background interruption.
 * - NEVER auto-saves to Firestore.
 */
export const QuickVoiceAssistant: React.FC<QuickVoiceAssistantProps> = ({
  mode,
  isOpen,
  onClose,
  realProducts = [],
  existingCustomers = [],
  availableBrands = [],
  popularModels = {},
  commonProblems = [],
  existingSaleSnapshot,
  existingServiceSnapshot,
  onConfirmSale,
  onConfirmService,
}) => {
  const [stage, setStage] = useState<AssistantStage>('listening');
  const [languageHint, setLanguageHint] = useState<VoiceLanguageHint>('mixed');
  const [recognizedTranscript, setRecognizedTranscript] = useState('');
  const [saleDraft, setSaleDraft] = useState<ParsedSaleVoiceResult | null>(null);
  const [serviceDraft, setServiceDraft] = useState<ParsedServiceVoiceResult | null>(null);
  const [errorTitle, setErrorTitle] = useState('Voice Input Error');
  const [errorDetail, setErrorDetail] = useState('');
  const [isCommandMode, setIsCommandMode] = useState(false);
  const [commandFeedback, setCommandFeedback] = useState<string | null>(null);

  const recorder = useSmartVoiceRecorder();
  const isMountedRef = useRef(true);
  const liveCommandHandledRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      recorder.cancelRecording();
    };
  }, []);

  const handleCloseClean = useCallback(() => {
    recorder.cancelRecording();
    setIsCommandMode(false);
    setCommandFeedback(null);
    onClose();
  }, [onClose, recorder]);

  // Always stop mic if app goes to background or tab switches (Android WebView safety)
  useEffect(() => {
    if (!isOpen) return;
    const onVisChange = () => {
      if (document.hidden && recorder.isRecording) {
        recorder.cancelRecording();
        setStage('error');
        setErrorTitle('Recording Interrupted');
        setErrorDetail('Microphone recording stopped because the app went to the background. Tap Retry to speak again.');
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [isOpen, recorder]);

  const beginFreshListening = useCallback(
    async (lang: VoiceLanguageHint = languageHint) => {
      liveCommandHandledRef.current = false;
      setIsCommandMode(false);
      setCommandFeedback(null);
      setErrorDetail('');
      setRecognizedTranscript('');
      setStage('listening');

      const started = await recorder.startRecording(lang);
      if (!started && isMountedRef.current) {
        setStage('error');
        setErrorTitle(
          recorder.errorCode === 'MIC_DENIED'
            ? 'Microphone Permission Denied'
            : recorder.errorCode === 'NO_MIC'
            ? 'No Microphone Detected'
            : 'Microphone Unavailable'
        );
        setErrorDetail(
          recorder.errorMessage ||
            'Please allow microphone access in your browser or Android App Settings and try again.'
        );
      }
    },
    [languageHint, recorder]
  );

  // Auto-start single recording when modal opens
  useEffect(() => {
    if (isOpen) {
      setSaleDraft(null);
      setServiceDraft(null);
      beginFreshListening(languageHint);
    } else {
      recorder.cancelRecording();
      setIsCommandMode(false);
      setCommandFeedback(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Apply a targeted Smart Voice Command to the existing preview draft
  const applyTargetedVoiceCommand = useCallback(
    (cmd: SmartVoiceCommand): boolean => {
      const val = String(cmd.targetValue || '').trim();

      if (cmd.action === 'cancel') {
        handleCloseClean();
        return true;
      }
      if (cmd.action === 'start_again' || cmd.action === 'retry' || cmd.action === 'repeat') {
        beginFreshListening(languageHint);
        return true;
      }

      if (mode === 'sale' && saleDraft) {
        if (cmd.action === 'change_customer_name' && val) {
          const { matches, bestMatch } = matchExistingCustomers(
            existingCustomers,
            val,
            saleDraft.customerMobile
          );
          setSaleDraft((prev) =>
            prev
              ? {
                  ...prev,
                  customerName: val,
                  matchedCustomers: matches,
                  matchedCustomer: bestMatch,
                }
              : prev
          );
          setCommandFeedback(`Updated customer name to "${val}"`);
          return true;
        }
        if (cmd.action === 'change_mobile' && val) {
          const digits = normalizeMobileDigits(val);
          const { matches, bestMatch } = matchExistingCustomers(
            existingCustomers,
            saleDraft.customerName,
            digits
          );
          setSaleDraft((prev) =>
            prev
              ? {
                  ...prev,
                  customerMobile: digits,
                  matchedCustomers: matches,
                  matchedCustomer: bestMatch,
                }
              : prev
          );
          setCommandFeedback(`Updated mobile number to ${digits}`);
          return true;
        }
        if (cmd.action === 'change_quantity' && val) {
          const qty = Math.max(1, parseInt(val.replace(/\D/g, ''), 10) || 1);
          setSaleDraft((prev) =>
            prev && prev.items.length > 0
              ? {
                  ...prev,
                  items: prev.items.map((it, i) => (i === 0 ? { ...it, quantity: qty } : it)),
                }
              : prev
          );
          setCommandFeedback(`Updated quantity to ${qty}`);
          return true;
        }
        if (cmd.action === 'change_price' && val) {
          const price = Math.max(0, parseFloat(val.replace(/[^0-9.]/g, '')) || 0);
          setSaleDraft((prev) =>
            prev && prev.items.length > 0
              ? {
                  ...prev,
                  items: prev.items.map((it, i) =>
                    i === 0 ? { ...it, unitPrice: price, spokenPrice: price } : it
                  ),
                }
              : prev
          );
          setCommandFeedback(`Updated sale price to ₹${price.toLocaleString('en-IN')}`);
          return true;
        }
        if (cmd.action === 'change_product' && val) {
          const matchRes = matchSingleSaleProduct(realProducts, { productName: val });
          const chosen = matchRes.exactMatch;
          setSaleDraft((prev) => {
            if (!prev) return prev;
            const updatedRow = {
              draftId: `voice-cmd-prod-${Date.now()}`,
              spokenName: val,
              spokenSku: '',
              spokenBrand: '',
              spokenModel: '',
              spokenPrice: 0,
              candidates: matchRes.candidates,
              needsManualSelection: matchRes.needsManualSelection,
              selectedProductId: chosen ? chosen.id : null,
              selectedMatch: chosen,
              quantity: prev.items[0]?.quantity || 1,
              unitPrice: chosen ? chosen.price : 0,
              itemDiscount: 0,
              showCatalogBrowser: false,
            };
            const rest = prev.items.slice(1);
            return { ...prev, items: [updatedRow, ...rest] };
          });
          setCommandFeedback(`Searched real stock for "${val}"`);
          return true;
        }
      }

      if (mode === 'service' && serviceDraft) {
        if (cmd.action === 'change_customer_name' && val) {
          const { matches, bestMatch } = matchExistingCustomers(
            existingCustomers,
            val,
            serviceDraft.customerMobile
          );
          setServiceDraft((prev) =>
            prev
              ? {
                  ...prev,
                  customerName: val,
                  matchedCustomers: matches,
                  matchedCustomer: bestMatch,
                }
              : prev
          );
          setCommandFeedback(`Updated customer name to "${val}"`);
          return true;
        }
        if (cmd.action === 'change_mobile' && val) {
          const digits = normalizeMobileDigits(val);
          const { matches, bestMatch } = matchExistingCustomers(
            existingCustomers,
            serviceDraft.customerName,
            digits
          );
          setServiceDraft((prev) =>
            prev
              ? {
                  ...prev,
                  customerMobile: digits,
                  matchedCustomers: matches,
                  matchedCustomer: bestMatch,
                }
              : prev
          );
          setCommandFeedback(`Updated mobile number to ${digits}`);
          return true;
        }
        if (cmd.action === 'change_problem' && val) {
          setServiceDraft((prev) => (prev ? { ...prev, problem: val } : prev));
          setCommandFeedback(`Updated complaint to "${val}"`);
          return true;
        }
        if (cmd.action === 'change_advance' && val) {
          const adv = Math.max(0, parseFloat(val.replace(/[^0-9.]/g, '')) || 0);
          setServiceDraft((prev) =>
            prev ? { ...prev, advanceAmount: adv > 0 ? String(adv) : '' } : prev
          );
          setCommandFeedback(`Updated advance amount to ₹${adv.toLocaleString('en-IN')}`);
          return true;
        }
        if (cmd.action === 'change_price' && val) {
          const est = Math.max(0, parseFloat(val.replace(/[^0-9.]/g, '')) || 0);
          setServiceDraft((prev) =>
            prev ? { ...prev, estimatedCost: est > 0 ? String(est) : '' } : prev
          );
          setCommandFeedback(`Updated estimated cost to ₹${est.toLocaleString('en-IN')}`);
          return true;
        }
      }

      return false;
    },
    [beginFreshListening, existingCustomers, handleCloseClean, languageHint, mode, realProducts, saleDraft, serviceDraft]
  );

  const runExtraction = useCallback(
    async (input: {
      audioBase64?: string;
      audioMimeType?: string;
      transcript?: string;
      forCommandOverlay?: boolean;
    }) => {
      if (!input.forCommandOverlay) {
        setStage('processing');
      }

      if (mode === 'sale') {
        const res = await parseSalesVoiceInput({
          audioBase64: input.audioBase64,
          audioMimeType: input.audioMimeType,
          transcript: input.transcript,
          languageHint,
          realProducts,
          existingCustomers,
          isCommandOnly: input.forCommandOverlay,
        });

        if (!isMountedRef.current) return;

        if (res.ok === false || !('result' in res)) {
          const errRes = res as { ok: false; code: string; error: string; transcript?: string };
          if (input.forCommandOverlay) {
            setCommandFeedback(errRes.error || 'Could not understand command. Try again.');
            return;
          }
          if (errRes.transcript) {
            setRecognizedTranscript(errRes.transcript);
          }
          setStage('error');
          setErrorTitle(getVoiceErrorTitle(errRes.code, 'sale'));
          setErrorDetail(errRes.error);
          return;
        }

        const cmd = res.result.voiceCommand;
        if (cmd && cmd.action !== 'none') {
          if (input.forCommandOverlay) {
            const applied = applyTargetedVoiceCommand(cmd);
            if (!applied) {
              setCommandFeedback('Command recognized, please review fields below.');
            }
            return;
          }
          if (cmd.action === 'cancel') {
            handleCloseClean();
            return;
          }
          if (cmd.action === 'start_again' || cmd.action === 'retry' || cmd.action === 'repeat') {
            beginFreshListening(languageHint);
            return;
          }
        }

        if (input.forCommandOverlay) {
          // Fallback: if user spoke a field update without explicit keyword, merge non-empty values cleanly
          setSaleDraft((prev) => {
            if (!prev) return res.result;
            return {
              ...prev,
              customerName: res.result.customerName || prev.customerName,
              customerMobile: res.result.customerMobile || prev.customerMobile,
              discount: res.result.discount > 0 ? res.result.discount : prev.discount,
              paymentMode: res.result.paymentMode || prev.paymentMode,
              remarks: res.result.remarks || prev.remarks,
            };
          });
          setCommandFeedback('Applied voice update');
          return;
        }

        setRecognizedTranscript(res.result.transcript);
        setSaleDraft(res.result);
        setStage('preview');
      } else {
        const res = await parseServiceVoiceInput({
          audioBase64: input.audioBase64,
          audioMimeType: input.audioMimeType,
          transcript: input.transcript,
          languageHint,
          existingCustomers,
          availableBrands,
          popularModels,
          commonProblems,
          isCommandOnly: input.forCommandOverlay,
        });

        if (!isMountedRef.current) return;

        if (res.ok === false || !('result' in res)) {
          const errRes = res as { ok: false; code: string; error: string; transcript?: string };
          if (input.forCommandOverlay) {
            setCommandFeedback(errRes.error || 'Could not understand command. Try again.');
            return;
          }
          if (errRes.transcript) {
            setRecognizedTranscript(errRes.transcript);
          }
          setStage('error');
          setErrorTitle(getVoiceErrorTitle(errRes.code, 'service'));
          setErrorDetail(errRes.error);
          return;
        }

        const cmd = res.result.voiceCommand;
        if (cmd && cmd.action !== 'none') {
          if (input.forCommandOverlay) {
            const applied = applyTargetedVoiceCommand(cmd);
            if (!applied) {
              setCommandFeedback('Command recognized, please review fields below.');
            }
            return;
          }
          if (cmd.action === 'cancel') {
            handleCloseClean();
            return;
          }
          if (cmd.action === 'start_again' || cmd.action === 'retry' || cmd.action === 'repeat') {
            beginFreshListening(languageHint);
            return;
          }
        }

        if (input.forCommandOverlay) {
          setServiceDraft((prev) => {
            if (!prev) return res.result;
            return {
              ...prev,
              customerName: res.result.customerName || prev.customerName,
              customerMobile: res.result.customerMobile || prev.customerMobile,
              brand: res.result.brand || prev.brand,
              model: res.result.model || prev.model,
              problem: res.result.problem || prev.problem,
              estimatedCost: res.result.estimatedCost || prev.estimatedCost,
              advanceAmount: res.result.advanceAmount || prev.advanceAmount,
              remarks: res.result.remarks || prev.remarks,
            };
          });
          setCommandFeedback('Applied voice update');
          return;
        }

        setRecognizedTranscript(res.result.transcript);
        setServiceDraft(res.result);
        setStage('preview');
      }
    },
    [
      applyTargetedVoiceCommand,
      availableBrands,
      beginFreshListening,
      commonProblems,
      existingCustomers,
      handleCloseClean,
      languageHint,
      mode,
      popularModels,
      realProducts,
    ]
  );

  const handleStopAndProcess = useCallback(async () => {
    const recResult = await recorder.stopRecording();
    if (!isMountedRef.current) return;

    const hasAudio = Boolean(recResult.audioBase64);
    const hasText = Boolean(recResult.liveTranscript);

    if ((!hasAudio && !hasText) || (!recResult.hadAudioSignal && !hasText && recResult.durationMs < 700)) {
      setStage('error');
      setErrorTitle('No Speech Detected');
      setErrorDetail(
        'We could not hear anything clearly. Tap Retry and speak all entry details near the microphone.'
      );
      return;
    }

    setRecognizedTranscript(recResult.liveTranscript);
    await runExtraction({
      audioBase64: recResult.audioBase64 || undefined,
      audioMimeType: recResult.audioMimeType || undefined,
      transcript: recResult.liveTranscript || undefined,
      forCommandOverlay: false,
    });
  }, [recorder, runExtraction]);

  // Listen for pure control commands during live captioning ("stop recording", "cancel", "start again")
  useEffect(() => {
    if (!isOpen || stage !== 'listening' || !recorder.isRecording || liveCommandHandledRef.current) {
      return;
    }
    const combined = [recorder.liveTranscript, recorder.interimTranscript].filter(Boolean).join(' ').trim();
    if (!combined) return;
    const pure = detectPureControlCommand(combined);
    if (!pure) return;

    liveCommandHandledRef.current = true;
    if (pure.action === 'cancel') {
      handleCloseClean();
    } else if (pure.action === 'start_again' || pure.action === 'retry') {
      beginFreshListening(languageHint);
    } else if (pure.action === 'stop_recording') {
      handleStopAndProcess();
    }
  }, [
    isOpen,
    stage,
    recorder.isRecording,
    recorder.liveTranscript,
    recorder.interimTranscript,
    handleCloseClean,
    beginFreshListening,
    languageHint,
    handleStopAndProcess,
  ]);

  // Targeted voice command mic inside Preview
  const handleToggleCommandMic = useCallback(async () => {
    if (isCommandMode && recorder.isRecording) {
      setIsCommandMode(false);
      setCommandFeedback('Processing voice command...');
      const recRes = await recorder.stopRecording();
      if (!recRes.audioBase64 && !recRes.liveTranscript) {
        setCommandFeedback('No command heard. Tap Command and speak clearly.');
        return;
      }
      await runExtraction({
        audioBase64: recRes.audioBase64 || undefined,
        audioMimeType: recRes.audioMimeType || undefined,
        transcript: recRes.liveTranscript || undefined,
        forCommandOverlay: true,
      });
    } else {
      setCommandFeedback('Speak command now...');
      setIsCommandMode(true);
      const ok = await recorder.startRecording(languageHint);
      if (!ok) {
        setIsCommandMode(false);
        setCommandFeedback(recorder.errorMessage || 'Microphone unavailable.');
      }
    }
  }, [isCommandMode, languageHint, recorder, runExtraction]);

  const handleLanguageChange = (nextLang: VoiceLanguageHint) => {
    setLanguageHint(nextLang);
    if (stage === 'listening') {
      beginFreshListening(nextLang);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'sale' ? 'Quick AI Voice Sales Entry' : 'Quick AI Voice Service Entry'}
    >
      <div className="w-full max-w-[416px] max-h-[90vh] flex flex-col rounded-[28px] bg-gradient-to-b from-[#FFF5F7]/96 via-[#FFF9FA]/96 to-white/96 backdrop-blur-2xl border border-white/95 shadow-[0_24px_60px_-12px_rgba(225,29,72,0.34),inset_0_2px_4px_rgba(255,255,255,1)] overflow-hidden">
        {/* Compact Header */}
        <div className="px-4 pt-3.5 pb-2.5 border-b border-rose-100/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-[12px] bg-gradient-to-br from-[#F43F5E] to-[#BE123C] text-white flex items-center justify-center shadow-[0_6px_14px_rgba(225,29,72,0.35)] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[13.5px] font-black text-slate-900 tracking-tight truncate">
                {mode === 'sale' ? 'Quick Voice — Sales Entry' : 'Quick Voice — Service Entry'}
              </h3>
              <p className="text-[10px] font-bold text-rose-600">
                Speak all details in one recording • தமிழ் / English / Tanglish
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseClean}
            aria-label="Close Voice Assistant"
            className="w-8 h-8 rounded-full bg-white/90 border border-rose-100 text-slate-500 hover:text-rose-700 flex items-center justify-center active:scale-90 transition-all shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Language Selector Strip (Listening & Error states) */}
        {(stage === 'listening' || stage === 'error') && (
          <div className="px-4 pt-2.5 flex items-center justify-center gap-1.5 shrink-0">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = languageHint === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleLanguageChange(opt.value)}
                  className={`px-3 py-1 rounded-xl text-[10.5px] font-extrabold transition-all border ${
                    active
                      ? 'bg-gradient-to-r from-rose-500 to-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-white/85 text-slate-600 border-rose-100 hover:border-rose-300'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Scrollable Modal Body */}
        <div className="px-4 py-3.5 overflow-y-auto flex-1">
          {/* STAGE 1: LISTENING */}
          {stage === 'listening' && (
            <div className="flex flex-col items-center space-y-3">
              <VoiceRecordingButton
                variant="orb"
                isRecording={recorder.isRecording}
                onClick={recorder.isRecording ? handleStopAndProcess : () => beginFreshListening(languageHint)}
              />

              <p className="text-[11px] font-bold text-slate-600 text-center">
                {recorder.isRecording
                  ? 'Tap Stop when done speaking (or say "Stop Recording")'
                  : 'Tap microphone to start speaking'}
              </p>

              <VoiceWaveform
                levels={recorder.waveformLevels}
                isActive={recorder.isRecording}
                durationSec={recorder.durationSec}
              />

              <VoiceTranscript
                mode={mode}
                liveTranscript={recorder.liveTranscript}
                interimTranscript={recorder.interimTranscript}
                isListening={recorder.isRecording}
              />

              <div className="w-full grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCloseClean}
                  className="py-2.5 rounded-[14px] bg-white/90 border border-slate-200 text-slate-600 text-[12px] font-extrabold active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleStopAndProcess}
                  disabled={!recorder.isRecording}
                  className="py-2.5 rounded-[14px] bg-gradient-to-r from-rose-500 to-rose-600 text-white text-[12px] font-black shadow-[0_8px_18px_-4px_rgba(225,29,72,0.45)] active:scale-95 disabled:opacity-40 flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Done Speaking
                </button>
              </div>
            </div>
          )}

          {/* STAGE 2: PROCESSING */}
          {stage === 'processing' && (
            <div className="py-7 flex flex-col items-center text-center space-y-3">
              <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-rose-50 to-pink-100 border border-rose-200 flex items-center justify-center shadow-inner">
                <Loader2 className="w-8 h-8 text-rose-600 animate-spin" />
              </div>
              <div className="space-y-1">
                <h4 className="text-[14px] font-black text-slate-900">
                  Understanding Tamil / English Speech...
                </h4>
                <p className="text-[11.5px] font-semibold text-slate-500 max-w-[300px]">
                  {mode === 'sale'
                    ? 'Extracting customer details, matching real inventory, quantities, prices & payment mode.'
                    : 'Extracting customer, device brand/model, complete complaint, estimate & advance.'}
                </p>
              </div>
              {recognizedTranscript && (
                <div className="w-full mt-2 rounded-2xl bg-white/80 border border-rose-100 p-2.5 text-left">
                  <p className="text-[10px] font-black uppercase text-slate-400 mb-0.5">Heard:</p>
                  <p className="text-[11.5px] font-semibold text-slate-700">{recognizedTranscript}</p>
                </div>
              )}
            </div>
          )}

          {/* STAGE 3: EDITABLE CONFIRMATION PREVIEW */}
          {stage === 'preview' && (
            <VoiceConfirmationPreview
              mode={mode}
              transcript={recognizedTranscript}
              saleDraft={saleDraft}
              serviceDraft={serviceDraft}
              onUpdateSaleDraft={(fn) => setSaleDraft((prev) => (prev ? fn(prev) : prev))}
              onUpdateServiceDraft={(fn) => setServiceDraft((prev) => (prev ? fn(prev) : prev))}
              realProducts={realProducts}
              availableBrands={availableBrands}
              popularModels={popularModels}
              existingSaleSnapshot={existingSaleSnapshot}
              existingServiceSnapshot={existingServiceSnapshot}
              isCommandListening={isCommandMode && recorder.isRecording}
              commandFeedback={commandFeedback}
              onToggleCommandMic={handleToggleCommandMic}
              onReParseTranscript={(edited) => {
                setRecognizedTranscript(edited);
                runExtraction({ transcript: edited, forCommandOverlay: false });
              }}
              onRetry={() => beginFreshListening(languageHint)}
              onCancel={handleCloseClean}
              onConfirmSale={(payload) => {
                onConfirmSale?.(payload);
                handleCloseClean();
              }}
              onConfirmService={(payload) => {
                onConfirmService?.(payload);
                handleCloseClean();
              }}
            />
          )}

          {/* STAGE 4: ERROR / PERMISSION / SILENCE */}
          {stage === 'error' && (
            <div className="py-5 flex flex-col items-center text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                {recorder.errorCode === 'MIC_DENIED' ? (
                  <MicOff className="w-7 h-7" />
                ) : (
                  <AlertTriangle className="w-7 h-7" />
                )}
              </div>
              <div className="space-y-1 max-w-[330px]">
                <h4 className="text-[14px] font-black text-slate-900">{errorTitle}</h4>
                <p className="text-[11.5px] font-semibold text-slate-600 leading-relaxed">
                  {errorDetail || 'Something went wrong while processing voice input. Please try again.'}
                </p>
              </div>
              {recognizedTranscript && (
                <div className="w-full text-left">
                  <VoiceTranscript
                    mode={mode}
                    liveTranscript={recognizedTranscript}
                    isListening={false}
                    editable={true}
                    onReParseTranscript={(edited) => {
                      setRecognizedTranscript(edited);
                      runExtraction({ transcript: edited, forCommandOverlay: false });
                    }}
                  />
                </div>
              )}
              <div className="w-full grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCloseClean}
                  className="py-2.5 rounded-[14px] bg-white border border-slate-200 text-slate-600 text-[12px] font-extrabold active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => beginFreshListening(languageHint)}
                  className="py-2.5 rounded-[14px] bg-gradient-to-r from-rose-500 to-rose-600 text-white text-[12px] font-black shadow-md active:scale-95 flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retry Voice
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
