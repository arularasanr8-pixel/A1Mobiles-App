import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  X,
  Flashlight,
  FlashlightOff,
  Camera,
  RefreshCw,
  AlertCircle,
  Scan,
  Keyboard,
  Upload,
  CheckCircle,
  ShieldAlert,
} from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { validateServiceBarcode } from '../services/serviceLookup';

interface ServiceScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBarcodeDetected: (serviceId: string) => void;
}

export const ServiceScannerModal: React.FC<ServiceScannerModalProps> = ({
  isOpen,
  onClose,
  onBarcodeDetected,
}) => {
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isManualInput, setIsManualInput] = useState(false);
  const [manualId, setManualId] = useState('');
  const [invalidBarcodeMessage, setInvalidBarcodeMessage] = useState<string | null>(null);
  const [isScanningActive, setIsScanningActive] = useState(false);
  const [isProcessingScan, setIsProcessingScan] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerContainerId = 'a1-mobiles-barcode-scanner-viewport';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Play crisp scanner beep feedback audio
  const playBeepSound = () => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        const audioCtx = new AudioContextClass();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1750, audioCtx.currentTime); // Crisp scanner tone
        gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.09);
      }
    } catch {
      // Audio playback permission fallback
    }
  };

  // Process and validate detected barcode
  const handleDecodedText = (decodedText: string) => {
    if (isProcessingScan) return;
    setIsProcessingScan(true);

    const cleanRaw = String(decodedText || '').trim();
    playBeepSound();

    // Section 18: Duplicate scan protection - Stop scanner immediately
    stopScanner();

    // Section 4: Service ID Validation
    const validation = validateServiceBarcode(cleanRaw);

    if (validation.isValid) {
      setInvalidBarcodeMessage(null);
      onBarcodeDetected(validation.serviceId);
    } else {
      setInvalidBarcodeMessage(validation.error || 'Please scan a valid A1 MOBILES service barcode.');
      setIsProcessingScan(false);
    }
  };

  // Initialize and start camera scanner
  const startScanner = async () => {
    try {
      setScannerError(null);
      setInvalidBarcodeMessage(null);
      setIsProcessingScan(false);

      // Clean up previous instance if any
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            await scannerRef.current.stop();
          }
          await scannerRef.current.clear();
        } catch {
          // Ignore cleanup errors
        }
      }

      // Check if container element is in DOM
      const element = document.getElementById(scannerContainerId);
      if (!element) {
        setTimeout(startScanner, 150);
        return;
      }

      const supportedFormats = [
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.CODE_39,
        Html5QrcodeSupportedFormats.CODE_93,
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E,
        Html5QrcodeSupportedFormats.QR_CODE,
      ];

      const html5QrCode = new Html5Qrcode(scannerContainerId, {
        formatsToSupport: supportedFormats,
        verbose: false,
      });

      scannerRef.current = html5QrCode;

      const config = {
        fps: 15,
        qrbox: { width: 280, height: 180 },
        aspectRatio: 1.0,
      };

      await html5QrCode.start(
        { facingMode: facingMode },
        config,
        (decodedText) => {
          handleDecodedText(decodedText);
        },
        () => {
          // Frame scan in progress (no-op)
        }
      );

      setIsScanningActive(true);
    } catch (err: any) {
      console.warn('Camera scanner initialization error:', err);
      setIsScanningActive(false);
      const errMsg = err?.name === 'NotAllowedError'
        ? 'Camera permission denied. Please allow camera access in your browser or Android settings.'
        : 'Unable to access device camera. You can also type the Service ID manually or upload a barcode image.';
      setScannerError(errMsg);
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch {
        // Ignore stop errors
      }
      scannerRef.current = null;
      setIsScanningActive(false);
      setIsTorchOn(false);
    }
  };

  // Toggle torch / flashlight if supported
  const toggleTorch = async () => {
    if (scannerRef.current && scannerRef.current.isScanning) {
      try {
        const nextTorch = !isTorchOn;
        await scannerRef.current.applyVideoConstraints({
          advanced: [{ torch: nextTorch } as any],
        });
        setIsTorchOn(nextTorch);
      } catch {
        console.warn('Torch not supported on this device/camera.');
      }
    }
  };

  // Toggle camera front/back
  const switchCamera = async () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    await stopScanner();
    setTimeout(() => {
      startScanner();
    }, 200);
  };

  // Handle image file scan
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsProcessingScan(true);
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode(scannerContainerId, { verbose: false });
      }
      const result = await scannerRef.current.scanFile(file, true);
      handleDecodedText(result);
    } catch (err: any) {
      setIsProcessingScan(false);
      setInvalidBarcodeMessage('Could not read a valid barcode from the selected image. Please try another image or scan directly with camera.');
    }
  };

  // Handle manual ID submission
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualId.trim()) return;

    const validation = validateServiceBarcode(manualId.trim());
    if (validation.isValid) {
      stopScanner();
      onBarcodeDetected(validation.serviceId);
    } else {
      setInvalidBarcodeMessage(validation.error || 'Please enter a valid A1 MOBILES Service ID (e.g. SRV260901).');
    }
  };

  // Lifecycle
  useEffect(() => {
    if (isOpen && !isManualInput) {
      const timer = setTimeout(() => {
        startScanner();
      }, 250);
      return () => {
        clearTimeout(timer);
        stopScanner();
      };
    } else {
      stopScanner();
    }
  }, [isOpen, isManualInput, facingMode]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[110] bg-slate-950 flex flex-col justify-between select-none overflow-hidden font-sans">
        {/* ========================================================= */}
        {/* TOP BAR: Back button + Title                              */}
        {/* ========================================================= */}
        <div className="w-full max-w-[400px] mx-auto px-4 py-3.5 flex items-center justify-between z-30 bg-slate-900/90 backdrop-blur-md border-b border-white/10 text-white">
          <button
            onClick={() => {
              stopScanner();
              onClose();
            }}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 active:scale-90 flex items-center justify-center text-white transition-all cursor-pointer"
            title="Back to Service List"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>

          <div className="text-center">
            <h2 className="text-[14.5px] font-black text-white tracking-tight leading-tight">
              Scan Service Barcode
            </h2>
            <p className="text-[10px] text-pink-400 font-semibold tracking-wider uppercase">
              A1 MOBILES SCANNER
            </p>
          </div>

          {/* Quick toggle between Camera and Manual input */}
          <button
            onClick={() => {
              setIsManualInput((prev) => !prev);
              setInvalidBarcodeMessage(null);
            }}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 active:scale-90 flex items-center justify-center text-white transition-all cursor-pointer"
            title={isManualInput ? 'Switch to Camera' : 'Type Service ID'}
          >
            {isManualInput ? <Camera className="w-4.5 h-4.5 text-[#FF2D55]" /> : <Keyboard className="w-4.5 h-4.5" />}
          </button>
        </div>

        {/* ========================================================= */}
        {/* CENTER VIEWPORT: CAMERA OR MANUAL ENTRY                   */}
        {/* ========================================================= */}
        <div className="flex-1 w-full max-w-[400px] mx-auto relative flex flex-col items-center justify-center overflow-hidden">
          {!isManualInput ? (
            <>
              {/* Camera Video Mount Container */}
              <div
                id={scannerContainerId}
                className="w-full h-full absolute inset-0 bg-black flex items-center justify-center overflow-hidden"
              />

              {/* High-tech Dark Overlay with Viewfinder cutout */}
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center z-10">
                {/* Viewfinder Frame (Section 3) */}
                <div className="relative w-[280px] h-[190px] rounded-2xl flex flex-col items-center justify-between p-3 border-2 border-[#FF2D55]/90 shadow-[0_0_30px_rgba(255,45,85,0.4)]">
                  {/* Glowing Corner Accents */}
                  <div className="absolute -top-1.5 -left-1.5 w-6 h-6 border-t-3 border-l-3 border-[#FF2D55] rounded-tl-lg" />
                  <div className="absolute -top-1.5 -right-1.5 w-6 h-6 border-t-3 border-r-3 border-[#FF2D55] rounded-tr-lg" />
                  <div className="absolute -bottom-1.5 -left-1.5 w-6 h-6 border-b-3 border-l-3 border-[#FF2D55] rounded-bl-lg" />
                  <div className="absolute -bottom-1.5 -right-1.5 w-6 h-6 border-b-3 border-r-3 border-[#FF2D55] rounded-br-lg" />

                  {/* Animated Laser Scanning Line */}
                  <motion.div
                    animate={{ y: [0, 160, 0] }}
                    transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                    className="w-full h-[2.5px] bg-gradient-to-r from-transparent via-[#FF2D55] to-transparent shadow-[0_0_12px_#FF2D55]"
                  />

                  {/* Text Inside Frame (Section 3) */}
                  <div className="bg-black/65 backdrop-blur-md px-3 py-1 rounded-full border border-white/15">
                    <span className="text-[10.5px] font-bold text-white tracking-wide">
                      Place barcode inside the frame
                    </span>
                  </div>

                  {/* Bottom indicator inside frame */}
                  <div className="flex items-center gap-1.5 text-[9px] font-mono text-pink-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    <span>CODE_128 AUTO-DETECT</span>
                  </div>
                </div>

                {/* Text Below Frame (Section 3) */}
                <div className="mt-5 text-center px-6">
                  <p className="text-[12px] font-semibold text-slate-200 shadow-sm leading-snug">
                    Scan the Service ID barcode to view service details
                  </p>
                  <p className="text-[10px] text-slate-400 mt-1 font-mono">
                    Format: SRV260901 • Instant Firestore Search
                  </p>
                </div>
              </div>

              {/* Camera Scanner Controls (Torch, Switch Camera, Upload Image) */}
              <div className="absolute top-4 inset-x-0 flex items-center justify-center gap-3 z-20 pointer-events-auto">
                <button
                  type="button"
                  onClick={toggleTorch}
                  className={`px-3.5 py-1.5 rounded-full backdrop-blur-md border text-[11px] font-bold flex items-center gap-1.5 transition-all shadow-md active:scale-95 ${
                    isTorchOn
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-white/20 text-white border-white/30 hover:bg-white/30'
                  }`}
                >
                  {isTorchOn ? <Flashlight className="w-3.5 h-3.5" /> : <FlashlightOff className="w-3.5 h-3.5" />}
                  {isTorchOn ? 'Torch On' : 'Torch'}
                </button>

                <button
                  type="button"
                  onClick={switchCamera}
                  className="px-3.5 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white border border-white/30 text-[11px] font-bold flex items-center gap-1.5 backdrop-blur-md transition-all shadow-md active:scale-95"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Flip
                </button>

                <label className="px-3.5 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white border border-white/30 text-[11px] font-bold flex items-center gap-1.5 backdrop-blur-md transition-all shadow-md active:scale-95 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageUpload}
                  />
                </label>
              </div>

              {/* Error / Fallback display if Camera blocked */}
              {scannerError && (
                <div className="absolute inset-4 bg-slate-900/95 backdrop-blur-md rounded-2xl p-5 flex flex-col items-center justify-center text-center z-30 space-y-3 border border-white/10">
                  <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                  <h3 className="text-[14px] font-bold text-white">Camera Access</h3>
                  <p className="text-[11.5px] text-slate-300 max-w-[260px]">{scannerError}</p>
                  <div className="flex flex-col w-full gap-2 pt-2">
                    <button
                      onClick={() => startScanner()}
                      className="w-full py-2.5 bg-[#FF2D55] text-white rounded-xl text-[12px] font-bold shadow-md active:scale-95"
                    >
                      Retry Camera
                    </button>
                    <button
                      onClick={() => {
                        setScannerError(null);
                        setIsManualInput(true);
                      }}
                      className="w-full py-2.5 bg-white/15 text-white rounded-xl text-[12px] font-bold hover:bg-white/25 active:scale-95"
                    >
                      Enter Service ID Manually
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* MANUAL INPUT MODE FALLBACK */
            <div className="w-full h-full p-6 flex flex-col items-center justify-center bg-slate-900 text-white space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#FF2D55]/15 border border-[#FF2D55]/30 flex items-center justify-center text-[#FF2D55]">
                <Keyboard className="w-7 h-7" />
              </div>

              <div className="text-center">
                <h3 className="text-[16px] font-black text-white">Enter Service ID</h3>
                <p className="text-[11.5px] text-slate-400 mt-1">
                  Type the exact 6-digit Service ID (e.g. SRV260901)
                </p>
              </div>

              <form onSubmit={handleManualSubmit} className="w-full max-w-[300px] space-y-3">
                <div className="relative">
                  <input
                    type="text"
                    value={manualId}
                    onChange={(e) => setManualId(e.target.value.toUpperCase())}
                    placeholder="SRV260901"
                    className="w-full px-4 py-3.5 rounded-xl bg-slate-800 border-2 border-[#FF2D55]/60 text-white font-mono font-bold text-center text-lg tracking-widest uppercase focus:outline-none focus:border-[#FF2D55] shadow-inner"
                    autoFocus
                  />
                </div>

                <button
                  type="submit"
                  disabled={!manualId.trim()}
                  className="w-full py-3.5 bg-gradient-to-r from-[#FF2D55] to-[#E6005C] hover:from-[#E6005C] hover:to-[#CC0052] disabled:opacity-40 text-white font-bold rounded-xl text-[13px] shadow-[0_4px_14px_rgba(255,45,85,0.4)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle className="w-4.5 h-4.5" />
                  Search Service Details
                </button>

                <button
                  type="button"
                  onClick={() => setIsManualInput(false)}
                  className="w-full py-2.5 bg-white/10 hover:bg-white/20 text-slate-300 font-semibold rounded-xl text-[12px] active:scale-95 transition-all"
                >
                  Switch Back to Camera Scanner
                </button>
              </form>
            </div>
          )}
        </div>

        {/* ========================================================= */}
        {/* SECTION 4: INVALID BARCODE ERROR MODAL OVERLAY            */}
        {/* ========================================================= */}
        <AnimatePresence>
          {invalidBarcodeMessage && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="w-full max-w-[320px] bg-white rounded-[24px] p-5 text-center shadow-2xl border border-slate-100 text-slate-800 space-y-3.5"
              >
                <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 mx-auto flex items-center justify-center shadow-xs">
                  <ShieldAlert className="w-7 h-7" />
                </div>

                <div className="space-y-1">
                  <h3 className="text-[15.5px] font-black text-slate-900">
                    Invalid Service Barcode
                  </h3>
                  <p className="text-[12px] text-slate-600 leading-relaxed font-medium">
                    {invalidBarcodeMessage}
                  </p>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    onClick={() => {
                      setInvalidBarcodeMessage(null);
                      setIsProcessingScan(false);
                      startScanner();
                    }}
                    className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E6005C] text-white rounded-xl text-[12.5px] font-bold shadow-[0_4px_12px_rgba(255,45,85,0.3)] active:scale-95 transition-all cursor-pointer"
                  >
                    Scan Again
                  </button>

                  <button
                    onClick={() => {
                      setInvalidBarcodeMessage(null);
                      onClose();
                    }}
                    className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[12px] font-bold active:scale-95 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </AnimatePresence>
  );
};

export default ServiceScannerModal;
