import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, X, ShieldAlert, Barcode as BarcodeIcon, FileText, User, Phone, MapPin, Calendar, Building, DollarSign, Settings } from 'lucide-react';

const CODE39_MAP: Record<string, string> = {
  '0': '101001101101',
  '1': '110100101011',
  '2': '101100101011',
  '3': '110110010101',
  '4': '101001101011',
  '5': '110100110101',
  '6': '101100110101',
  '7': '101001011011',
  '8': '110100101101',
  '9': '101100101101',
  'A': '110101001011',
  'B': '101101001011',
  'C': '110110100101',
  'D': '101011001011',
  'E': '110101100101',
  'F': '101101100101',
  'G': '101010011011',
  'H': '110101001101',
  'I': '101101001101',
  'J': '101011001101',
  'K': '110101010011',
  'L': '101101010011',
  'M': '110110101001',
  'N': '101011010011',
  'O': '110101101001',
  'P': '101101101001',
  'Q': '101010110011',
  'R': '110101011001',
  'S': '101101011001',
  'T': '101011011001',
  'U': '110010101011',
  'V': '100110101011',
  'W': '110011010101',
  'X': '100101101011',
  'Y': '110010110101',
  'Z': '100110110101',
  '-': '100101011011',
  '.': '110010101101',
  ' ': '100110101101',
  '*': '100101101101', // start/stop
};

interface BarcodeProps {
  value: string;
  type: 'invoice' | 'service';
  data?: {
    customerName?: string;
    mobile?: string;
    branch?: string;
    date?: string;
    status?: string;
    price?: number;
    issue?: string;
    items?: Array<{ name: string; qty: number; price: number }>;
  };
}

export default function Barcode({ value, type, data }: BarcodeProps) {
  const [showScanResult, setShowScanResult] = useState(false);
  const [isBeeping, setIsBeeping] = useState(false);

  const upperValue = value ? value.toUpperCase().trim() : '';
  
  // Format as Code 39
  const getCode39Pattern = () => {
    if (!upperValue) return '';
    const formatted = `*${upperValue}*`;
    let result = '';
    for (let i = 0; i < formatted.length; i++) {
      const char = formatted[i];
      const pattern = CODE39_MAP[char] || CODE39_MAP[' '];
      result += pattern + '0'; // Inter-character gap
    }
    return result;
  };

  const pattern = getCode39Pattern();
  const barWidth = 1.3;
  const height = 36;
  const svgWidth = pattern.length * barWidth;

  const handleBarcodeClick = () => {
    // Play virtual scan beep sound
    setIsBeeping(true);
    try {
      // Standard positive high pitch beep sound
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      oscillator.type = 'sine';
      oscillator.frequency.value = 1450; // crisp barcode beep
      gainNode.gain.setValueAtTime(0.12, audioCtx.currentTime);
      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.08); // short 80ms beep
    } catch (e) {
      console.log('Web Audio API not supported or blocked by browser gesture permissions.');
    }

    setTimeout(() => {
      setIsBeeping(false);
      setShowScanResult(true);
    }, 200);
  };

  const getBranchDisplayName = (code?: string) => {
    if (!code) return 'Koliyanur Branch';
    const lower = code.toLowerCase();
    if (lower === 'main_branch' || lower === 'koliyanur') return 'Koliyanur Branch';
    if (lower === 'branch_2' || lower === 'valavanur') return 'Valavanur Branch';
    return code;
  };

  return (
    <div className="flex flex-col items-center">
      {/* Barcode SVG Container */}
      <div 
        onClick={handleBarcodeClick}
        className={`p-2 bg-white/80 rounded-xl border border-neutral-200/40 shadow-xs hover:shadow-md cursor-pointer transition-all duration-300 relative group flex flex-col items-center select-none ${
          isBeeping ? 'scale-95 bg-emerald-50 border-emerald-500/30' : 'hover:scale-[1.02]'
        }`}
        title="Tap to scan & verify barcode"
      >
        {/* Holographic scanning laser line */}
        <div className="absolute inset-x-2 top-1/2 h-[1.5px] bg-red-500 opacity-0 group-hover:opacity-75 group-hover:animate-pulse transition-opacity pointer-events-none" />

        {pattern ? (
          <svg width={svgWidth > 220 ? 220 : svgWidth} height={height} viewBox={`0 0 ${svgWidth} ${height}`} preserveAspectRatio="none" className="bg-transparent overflow-visible">
            {pattern.split('').map((bit, idx) => {
              if (bit === '1') {
                return (
                  <rect
                    key={idx}
                    x={idx * barWidth}
                    y={0}
                    width={barWidth}
                    height={height}
                    fill="#111827"
                  />
                );
              }
              return null;
            })}
          </svg>
        ) : (
          <div className="h-9 w-32 bg-neutral-100 animate-pulse rounded-md" />
        )}

        <div className="flex items-center gap-1 mt-0.5 text-neutral-500 group-hover:text-neutral-900 transition-colors">
          <span className="text-[9px] font-mono font-black tracking-widest uppercase">
            {value || 'Generating...'}
          </span>
          <BarcodeIcon size={10} className="text-[#FF2D55]" />
        </div>

        {/* Floating Scan Help */}
        <span className="absolute -bottom-5 scale-0 group-hover:scale-100 bg-neutral-900 text-white text-[8px] font-black uppercase px-2 py-0.5 rounded-md transition-all duration-200 shadow-sm z-20 whitespace-nowrap">
          Click to Scan
        </span>
      </div>

      {/* SCAN RESULTS POPUP OVERLAY */}
      <AnimatePresence>
        {showScanResult && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-neutral-950/60 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white rounded-[32px] p-6 max-w-md w-full shadow-2xl border border-neutral-100 text-left overflow-hidden relative"
            >
              {/* Scan Beep Header Indicator */}
              <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 animate-pulse" />

              <div className="flex items-center justify-between pb-4 border-b border-neutral-100">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600">
                    <Check size={18} strokeWidth={3} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-neutral-900 leading-none">Barcode Decoded</h3>
                    <p className="text-[10px] text-neutral-400 font-extrabold uppercase mt-1 tracking-wider">1D Code 39 Standard Scan</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowScanResult(false)}
                  className="w-8 h-8 rounded-full bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/50 flex items-center justify-center text-neutral-500 hover:text-neutral-800 transition-all cursor-pointer"
                >
                  <X size={15} strokeWidth={2.5} />
                </button>
              </div>

              {/* LIVE DECODED DATA */}
              <div className="py-5 space-y-4">
                <div className="bg-[#FAFBFD] border border-neutral-100 rounded-2xl p-4 space-y-3">
                  <div className="flex justify-between items-center pb-2 border-b border-dashed border-neutral-200/60">
                    <span className="text-[9.5px] font-black text-neutral-400 uppercase tracking-wider">Scanned Value</span>
                    <span className="font-mono font-black text-[13px] text-emerald-600 bg-emerald-50 border border-emerald-200/40 px-2.5 py-0.5 rounded-lg">
                      {value}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[8px] font-bold text-neutral-400 uppercase block">Record Type</span>
                      <span className="text-[11px] font-black text-neutral-800 capitalize flex items-center gap-1 mt-0.5">
                        <FileText size={12} className="text-[#FF2D55]" />
                        {type === 'invoice' ? 'Invoice / Sale' : 'Service Request'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[8px] font-bold text-neutral-400 uppercase block">Generated Date</span>
                      <span className="text-[11px] font-black text-neutral-800 flex items-center gap-1 mt-0.5">
                        <Calendar size={12} className="text-neutral-500" />
                        {data?.date || new Date().toISOString().split('T')[0]}
                      </span>
                    </div>
                  </div>
                </div>

                {/* SCANNED METADATA */}
                <div className="space-y-3">
                  <h4 className="text-[9px] font-black uppercase tracking-widest text-neutral-400">Scanned Document Data</h4>
                  
                  <div className="space-y-2 text-xs font-bold text-neutral-700">
                    <div className="flex items-center justify-between p-2.5 bg-neutral-50/50 hover:bg-neutral-50 rounded-xl transition-all">
                      <span className="flex items-center gap-1.5 text-neutral-400">
                        <User size={13} className="text-neutral-500" /> Customer Name
                      </span>
                      <span className="text-neutral-800 font-black truncate max-w-[180px]">
                        {data?.customerName || 'Walk-in Customer'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between p-2.5 bg-neutral-50/50 hover:bg-neutral-50 rounded-xl transition-all">
                      <span className="flex items-center gap-1.5 text-neutral-400">
                        <Phone size={13} className="text-neutral-500" /> Mobile Number
                      </span>
                      <span className="text-neutral-800 font-black font-mono">
                        {data?.mobile || '9XXXXXXXXX'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between p-2.5 bg-neutral-50/50 hover:bg-neutral-50 rounded-xl transition-all">
                      <span className="flex items-center gap-1.5 text-neutral-400">
                        <Building size={13} className="text-neutral-500" /> Branch
                      </span>
                      <span className="text-neutral-800 font-black">
                        {getBranchDisplayName(data?.branch)}
                      </span>
                    </div>

                    {type === 'service' ? (
                      <div className="flex items-center justify-between p-2.5 bg-neutral-50/50 hover:bg-neutral-50 rounded-xl transition-all">
                        <span className="flex items-center gap-1.5 text-neutral-400">
                          <Settings size={13} className="text-neutral-500" /> Issue reported
                        </span>
                        <span className="text-neutral-800 font-black truncate max-w-[180px]">
                          {data?.issue || 'General Service / Maintenance'}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between p-2.5 bg-[#FFF0F4]/30 hover:bg-[#FFF0F4]/50 border border-pink-500/10 rounded-xl transition-all">
                        <span className="flex items-center gap-1.5 text-neutral-500">
                          <DollarSign size={13} className="text-[#FF2D55]" /> Total Amount
                        </span>
                        <span className="text-[#FF2D55] font-black font-mono text-sm leading-none">
                          ₹{data?.price || 0}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {type === 'invoice' && data?.items && data.items.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-[9px] font-black uppercase tracking-widest text-neutral-400">Product List</h4>
                    <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                      {data.items.map((item, index) => (
                        <div key={index} className="flex justify-between text-xs p-1.5 bg-neutral-50 rounded-lg font-bold">
                          <span className="text-neutral-600 truncate max-w-[180px]">{item.name}</span>
                          <span className="text-neutral-400">x{item.qty}</span>
                          <span className="text-neutral-800 font-black">₹{item.price}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Close Button */}
              <button
                onClick={() => setShowScanResult(false)}
                className="w-full py-3 bg-neutral-900 hover:bg-neutral-800 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all active:scale-95 cursor-pointer shadow-sm mt-2 text-center"
              >
                Done Scanning
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
