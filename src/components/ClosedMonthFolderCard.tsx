import React from 'react';
import { motion } from 'motion/react';
import { 
  FolderArchive, 
  FolderOpen, 
  ChevronRight, 
  CheckCircle2, 
  Sparkles,
  Calendar,
  Lock,
  Layers
} from 'lucide-react';

export interface ClosedMonthSummary {
  monthId: string; // 'YYYY-MM'
  label: string; // e.g. 'October 2026'
  shortLabel: string; // 'Oct 2026'
  totalServices: number;
  deliveredCount: number;
  readyInShopCount: number;
  pendingCount: number;
  failedInShopCount: number;
  returnCount: number;
  isClosed: boolean;
}

export interface ClosedMonthFolderCardProps {
  closedMonths: ClosedMonthSummary[];
  onOpenFolder: (monthId?: string) => void;
}

export const ClosedMonthFolderCard: React.FC<ClosedMonthFolderCardProps> = ({
  closedMonths,
  onOpenFolder,
}) => {
  const latestClosed = closedMonths[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
      className="relative rounded-[22px] p-3.5 bg-gradient-to-b from-amber-500/10 via-white/80 to-white/95 backdrop-blur-2xl border border-amber-200/80 shadow-[0_8px_24px_rgba(245,158,11,0.12),inset_0_1px_2px_rgba(255,255,255,0.95)] overflow-hidden select-none cursor-pointer group hover:border-amber-300 transition-all active:scale-[0.99]"
      onClick={() => onOpenFolder(latestClosed?.monthId)}
    >
      {/* Folder Tab Visual Cutout Glow at top right */}
      <div className="absolute -top-6 -right-6 w-24 h-24 bg-gradient-to-br from-amber-400/20 to-orange-400/10 rounded-full blur-xl pointer-events-none" />

      {/* Main Folder Header */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Animated 3D Folder Icon Badge */}
          <div className="relative w-11 h-11 rounded-[16px] bg-gradient-to-tr from-amber-500 to-amber-400 text-white flex items-center justify-center shadow-md shadow-amber-500/25 shrink-0 group-hover:scale-105 transition-transform">
            <FolderArchive size={22} strokeWidth={2.4} />
            <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-600 text-white border-2 border-white flex items-center justify-center text-[7.5px] font-black">
              ✓
            </div>
          </div>

          {/* Folder Title & Description */}
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[13px] font-black text-slate-800 tracking-tight flex items-center gap-1">
                <span>Closed Month</span>
                <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded-full bg-amber-100/90 text-amber-800 border border-amber-300/80">
                  Folder Archive
                </span>
              </span>
            </div>
            <p className="text-[10px] font-bold text-slate-500 truncate mt-0.5">
              முடிவடைந்த மாதங்களின் சர்வீஸ் டேலி & ஸ்டாப் விபரம்
            </p>
          </div>
        </div>

        {/* Action Button: Open Folder */}
        <div className="flex items-center gap-1 bg-amber-500 text-white hover:bg-amber-600 px-3 py-1.5 rounded-full text-[10.5px] font-black shadow-sm shadow-amber-500/30 transition-all shrink-0">
          <FolderOpen size={13} strokeWidth={2.6} />
          <span>Open Folder</span>
          <ChevronRight size={13} strokeWidth={2.8} />
        </div>
      </div>

      {/* Sub-Folders List Preview Chips */}
      {closedMonths.length > 0 ? (
        <div className="mt-3 pt-2.5 border-t border-amber-200/60 flex items-center gap-2 overflow-x-auto scrollbar-none">
          <span className="text-[9px] font-extrabold text-amber-900/80 uppercase tracking-wider shrink-0 flex items-center gap-1">
            <Layers size={11} strokeWidth={2.5} />
            Sub Folders:
          </span>

          {closedMonths.map((m) => (
            <button
              key={m.monthId}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenFolder(m.monthId);
              }}
              className="px-2.5 py-1 rounded-xl bg-white/90 hover:bg-amber-100/80 border border-amber-200/80 shadow-2xs flex items-center gap-1.5 text-[10.5px] font-extrabold text-slate-700 hover:text-amber-900 transition-all shrink-0 cursor-pointer"
            >
              <span className="text-amber-500 text-[12px]">📁</span>
              <span>{m.label}</span>
              <span className="text-[9px] font-mono font-black px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                {m.totalServices} Jobs
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-2.5 pt-2 border-t border-amber-200/60 text-[9.5px] font-bold text-slate-400">
          No previous closed months found yet. Current month is ongoing.
        </div>
      )}
    </motion.div>
  );
};
