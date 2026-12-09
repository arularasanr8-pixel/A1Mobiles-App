import { useState, useRef, useCallback, useEffect } from 'react';
import { VoiceLanguageHint } from '../services/smartVoiceService';

export type VoiceRecorderErrorCode =
  | 'MIC_DENIED'
  | 'NO_MIC'
  | 'MIC_BUSY'
  | 'UNSUPPORTED'
  | 'EMPTY_AUDIO'
  | 'UNKNOWN';

export interface VoiceRecordingResult {
  audioBase64: string;
  audioMimeType: string;
  liveTranscript: string;
  durationMs: number;
  hadAudioSignal: boolean;
}

export interface UseSmartVoiceRecorderReturn {
  isRecording: boolean;
  liveTranscript: string;
  interimTranscript: string;
  durationSec: number;
  waveformLevels: number[];
  errorCode: VoiceRecorderErrorCode | null;
  errorMessage: string | null;
  startRecording: (languageHint: VoiceLanguageHint) => Promise<boolean>;
  stopRecording: () => Promise<VoiceRecordingResult>;
  cancelRecording: () => void;
  clearError: () => void;
}

const WAVEFORM_BARS = 18;
const IDLE_WAVEFORM = Array.from({ length: WAVEFORM_BARS }, () => 0.12);

function pickSupportedAudioMimeType(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {}
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Dual-engine voice recorder designed for both Desktop browsers and Capacitor Android WebView:
 * - Captures microphone audio via getUserMedia + MediaRecorder (reliable across Android WebView & noisy shops)
 * - Drives a real-time reactive waveform via Web Audio AnalyserNode
 * - Runs Web Speech API in parallel (when available) for instant live speech transcription preview
 */
export function useSmartVoiceRecorder(): UseSmartVoiceRecorderReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [durationSec, setDurationSec] = useState(0);
  const [waveformLevels, setWaveformLevels] = useState<number[]>(IDLE_WAVEFORM);
  const [errorCode, setErrorCode] = useState<VoiceRecorderErrorCode | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioMimeRef = useRef<string>('audio/webm');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const peakEnergyRef = useRef<number>(0);

  const recognitionRef = useRef<any>(null);
  const finalTranscriptRef = useRef<string>('');
  const interimTranscriptRef = useRef<string>('');
  const isStoppingRef = useRef<boolean>(false);

  const cleanupResources = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {}
      audioCtxRef.current = null;
      analyserRef.current = null;
    }
    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch {}
      mediaStreamRef.current = null;
    }
    setWaveformLevels(IDLE_WAVEFORM);
  }, []);

  useEffect(() => {
    return () => {
      cleanupResources();
    };
  }, [cleanupResources]);

  const clearError = useCallback(() => {
    setErrorCode(null);
    setErrorMessage(null);
  }, []);

  const startWaveformLoop = useCallback((stream: MediaStream) => {
    try {
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextCtor) return;
      const ctx = new AudioContextCtor();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / Math.max(1, dataArray.length) / 255;
        if (avg > peakEnergyRef.current) {
          peakEnergyRef.current = avg;
        }

        const step = Math.max(1, Math.floor(dataArray.length / WAVEFORM_BARS));
        const bars: number[] = [];
        for (let b = 0; b < WAVEFORM_BARS; b++) {
          const val = (dataArray[b * step] || 0) / 255;
          // Symmetrical gentle floor so waveform stays visually alive while speaking
          bars.push(Math.min(1, Math.max(0.12, val * 1.35)));
        }
        setWaveformLevels(bars);
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Fallback animated waveform if AudioContext is restricted
      let phase = 0;
      const fallbackTick = () => {
        phase += 0.14;
        const bars = Array.from({ length: WAVEFORM_BARS }, (_, i) =>
          Math.min(0.95, Math.max(0.16, 0.35 + Math.sin(phase + i * 0.55) * 0.25))
        );
        setWaveformLevels(bars);
        rafRef.current = requestAnimationFrame(fallbackTick);
      };
      rafRef.current = requestAnimationFrame(fallbackTick);
    }
  }, []);

  const startWebSpeechRecognition = useCallback((languageHint: VoiceLanguageHint) => {
    const SpeechRecCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecCtor) return false;

    try {
      const recognition = new SpeechRecCtor();
      recognition.lang = languageHint === 'ta-IN' ? 'ta-IN' : 'en-IN';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: any) => {
        let finalStr = '';
        let interimStr = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = String(res?.[0]?.transcript || '').trim();
          if (!text) continue;
          if (res.isFinal) {
            finalStr += (finalStr ? ' ' : '') + text;
          } else {
            interimStr += (interimStr ? ' ' : '') + text;
          }
        }
        finalTranscriptRef.current = finalStr;
        interimTranscriptRef.current = interimStr;
        setLiveTranscript(finalStr);
        setInterimTranscript(interimStr);
      };

      recognition.onerror = (event: any) => {
        // Non-fatal if MediaRecorder is capturing audio cleanly in parallel
        const err = String(event?.error || '');
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          if (!mediaRecorderRef.current) {
            setErrorCode('MIC_DENIED');
            setErrorMessage(
              'Microphone permission was denied. Please allow Microphone access in Android App Settings or Browser Site Settings.'
            );
          }
        }
      };

      recognition.onend = () => {
        // Auto-restart speech recognition on Android Chrome if still actively recording
        if (!isStoppingRef.current && mediaRecorderRef.current?.state === 'recording') {
          try {
            recognition.start();
          } catch {}
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      return true;
    } catch {
      return false;
    }
  }, []);

  const startRecording = useCallback(
    async (languageHint: VoiceLanguageHint): Promise<boolean> => {
      cleanupResources();
      setErrorCode(null);
      setErrorMessage(null);
      setLiveTranscript('');
      setInterimTranscript('');
      setDurationSec(0);
      finalTranscriptRef.current = '';
      interimTranscriptRef.current = '';
      audioChunksRef.current = [];
      peakEnergyRef.current = 0;
      isStoppingRef.current = false;

      const hasGetUserMedia =
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia);
      const hasSpeechRecognition =
        typeof window !== 'undefined' &&
        Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

      if (!hasGetUserMedia && !hasSpeechRecognition) {
        setErrorCode('UNSUPPORTED');
        setErrorMessage(
          'Voice capture is not supported in this browser/device. Please open in Chrome or the A1 Mobiles Android app.'
        );
        return false;
      }

      // 1. Try MediaRecorder capture (works across Android Capacitor WebView + Desktop + accurate mixed Tamil/English AI transcription)
      let mediaStarted = false;
      if (hasGetUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          mediaStreamRef.current = stream;

          const chosenMime = pickSupportedAudioMimeType();
          audioMimeRef.current = chosenMime || 'audio/webm';

          if (typeof MediaRecorder !== 'undefined') {
            let recorder: MediaRecorder;
            try {
              recorder = chosenMime
                ? new MediaRecorder(stream, { mimeType: chosenMime, audioBitsPerSecond: 24000 })
                : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
            } catch {
              recorder = chosenMime
                ? new MediaRecorder(stream, { mimeType: chosenMime })
                : new MediaRecorder(stream);
            }

            recorder.ondataavailable = (e: BlobEvent) => {
              if (e.data && e.data.size > 0) {
                audioChunksRef.current.push(e.data);
              }
            };

            mediaRecorderRef.current = recorder;
            recorder.start(250);
            mediaStarted = true;
          }

          startWaveformLoop(stream);
        } catch (err: any) {
          const name = String(err?.name || '');
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
            setErrorCode('MIC_DENIED');
            setErrorMessage(
              'Microphone permission denied. Please enable Microphone permission in your browser or Android App Settings and try again.'
            );
            return false;
          }
          if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
            setErrorCode('NO_MIC');
            setErrorMessage('No microphone detected on this device. Please connect or enable a microphone.');
            return false;
          }
          if (name === 'NotReadableError' || name === 'TrackStartError') {
            setErrorCode('MIC_BUSY');
            setErrorMessage('Microphone is currently in use by another app. Close other recording apps and try again.');
            return false;
          }
          // Fall back to Web Speech API only if available
          if (!hasSpeechRecognition) {
            setErrorCode('UNKNOWN');
            setErrorMessage('Could not access microphone. Please check permissions and try again.');
            return false;
          }
        }
      }

      // 2. Start live Web Speech API in parallel for instant live captions (non-blocking)
      const speechStarted = startWebSpeechRecognition(languageHint);

      if (!mediaStarted && !speechStarted) {
        cleanupResources();
        setErrorCode('UNSUPPORTED');
        setErrorMessage('Unable to start voice recording on this device. Please check microphone permissions.');
        return false;
      }

      startTimeRef.current = Date.now();
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setDurationSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 250);

      return true;
    },
    [cleanupResources, startWaveformLoop, startWebSpeechRecognition]
  );

  const stopRecording = useCallback(async (): Promise<VoiceRecordingResult> => {
    isStoppingRef.current = true;
    setIsRecording(false);

    const elapsed = startTimeRef.current ? Date.now() - startTimeRef.current : 0;

    // Stop speech recognition first to flush final transcript
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {}
    }

    // Stop MediaRecorder cleanly and await final data chunk
    let audioBase64 = '';
    const mimeType = audioMimeRef.current || 'audio/webm';

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        const rec = mediaRecorderRef.current;
        if (!rec) {
          resolve();
          return;
        }
        const safetyTimeout = window.setTimeout(() => resolve(), 1500);
        rec.onstop = () => {
          window.clearTimeout(safetyTimeout);
          resolve();
        };
        try {
          rec.stop();
        } catch {
          window.clearTimeout(safetyTimeout);
          resolve();
        }
      });
    }

    const chunks = audioChunksRef.current;
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];

    if (chunks.length > 0) {
      try {
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size > 400) {
          audioBase64 = await blobToBase64(blob);
        }
      } catch (err) {
        console.warn('Could not encode audio blob:', err);
      }
    }

    const combinedTranscript = [finalTranscriptRef.current, interimTranscriptRef.current]
      .filter(Boolean)
      .join(' ')
      .trim();

    const hadSignal = peakEnergyRef.current > 0.015 || combinedTranscript.length > 0;

    cleanupResources();

    return {
      audioBase64,
      audioMimeType: mimeType,
      liveTranscript: combinedTranscript,
      durationMs: elapsed,
      hadAudioSignal: hadSignal,
    };
  }, [cleanupResources]);

  const cancelRecording = useCallback(() => {
    isStoppingRef.current = true;
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {}
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    cleanupResources();
  }, [cleanupResources]);

  return {
    isRecording,
    liveTranscript,
    interimTranscript,
    durationSec,
    waveformLevels,
    errorCode,
    errorMessage,
    startRecording,
    stopRecording,
    cancelRecording,
    clearError,
  };
}
