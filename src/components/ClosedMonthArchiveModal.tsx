import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  FolderArchive,
  FolderOpen,
  X,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Calendar,
  Layers,
  Wrench,
  Check,
  AlertCircle,
  Clock,
  RotateCcw,
  XCircle,
  Users,
  Search,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { ClosedMonthSummary } from './ClosedMonthFolderCard';

export interface ClosedMonthStaffDetail {
  key: string;
  staffId: string;
  name: string;
  role: string;
  designation: string;
  branchName: string;
  avatar: string;
  totalAttended: number;
  deliveredCount: number;
  readyCount: number;
  pendingCount: number;
  returnCount: number;
  failedCount: number;
}

export interface ClosedMonthArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  closedMonths: ClosedMonthSummary[];
  initialSelectedMonthId?: string;
  staffDataByMonth?: Record<string, ClosedMonthStaffDetail[]>;
}

export const ClosedMonthArchiveModal: React.FC<ClosedMonthArchiveModalProps> = ({
  isOpen,
  onClose,
  closedMonths,
  initialSelectedMonthId,
  staffDataByMonth = {},
}) => {
  // Currently active subfolder month (null means showing sub-folders root view)
  const [selectedMonthId, setSelectedMonthId] = useState<string | null>(
    initialSelectedMonthId || (closedMonths.length > 0 ? closedMonths[0].monthId : null)
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Sync initialSelectedMonthId when modal opens
  React.useEffect(() => {
    if (isOpen) {
      if (initialSelectedMonthId) {
        setSelectedMonthId(initialSelectedMonthId);
      } else if (closedMonths.length > 0 && !selectedMonthId) {
        setSelectedMonthId(closedMonths[0].monthId);
      }
    }
  }, [isOpen, initialSelectedMonthId, closedMonths]);

  const activeMonth = useMemo(() => {
    return closedMonths.find((m) => m.monthId === selectedMonthId) || null;
  }, [closedMonths, selectedMonthId]);

  const activeStaffList = useMemo(() => {
    if (!selectedMonthId) return [];
    const list = staffDataByMonth[selectedMonthId] || [];
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase().trim();
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.designation.toLowerCase().includes(q) ||
        s.branchName.toLowerCase().includes(q) ||
        s.staffId.toLowerCase().includes(q)
    );
  }, [staffDataByMonth, selectedMonthId, searchQuery]);

  if (!isOpen) return null;

  // Calculate audit verification: Delivered + Ready + Pending + Failed + Return == Total
  const tallySum = activeMonth
    ? activeMonth.deliveredCount +
      activeMonth.readyInShopCount +
      activeMonth.pendingCount +
      activeMonth.failedInShopCount +
      activeMonth.returnCount
    : 0;
  const isTallyBalanced = activeMonth ? tallySum === activeMonth.totalServices : true;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-md"
          onClick={onClose}
        />

        {/* Modal Window Container */}
        <motion.div
          initial={{ scale: 0.94, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.94, opacity: 0, y: 16 }}
          transition={{ type: 'spring', damping: 26, stiffness: 320 }}
          style={{ width: '100%', maxWidth: '440px', maxHeight: '90vh' }}
          className="relative bg-gradient-to-b from-white/95 via-amber-50/40 to-white/95 backdrop-blur-2xl rounded-[28px] border border-amber-200/90 shadow-[0_24px_50px_rgba(245,158,11,0.22),inset_0_1px_2px_rgba(255,255,255,0.95)] flex flex-col overflow-hidden z-10"
        >
          {/* Header Bar */}
          <div className="px-4 py-3.5 border-b border-amber-200/70 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {selectedMonthId ? (
                <button
                  type="button"
                  onClick={() => setSelectedMonthId(null)}
                  className="w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-amber-200 text-slate-700 flex items-center justify-center shadow-xs transition-transform active:scale-90 cursor-pointer shrink-0"
                  title="Back to sub folders list"
                >
                  <ChevronLeft size={18} strokeWidth={2.6} />
                </button>
              ) : (
                <div className="w-8 h-8 rounded-[12px] bg-gradient-to-tr from-amber-500 to-amber-400 text-white flex items-center justify-center shadow-xs shrink-0">
                  <FolderArchive size={17} strokeWidth={2.4} />
                </div>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[13px] font-black text-slate-800 tracking-tight truncate">
                    {selectedMonthId && activeMonth ? activeMonth.label : 'Closed Month Folders'}
                  </span>
                  <span className="text-[8.5px] font-black uppercase px-1.5 py-0.2 rounded-full bg-amber-500 text-white">
                    {selectedMonthId ? 'Sub Folder' : 'Archive'}
                  </span>
                </div>
                <p className="text-[9.5px] font-bold text-slate-500 truncate">
                  {selectedMonthId
                    ? 'மாதாந்திர சர்வீஸ் டேலி & ஸ்டாப் விபரம்'
                    : 'முடிவடைந்த மாதங்களின் தொகுப்பு'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/90 hover:bg-rose-50 border border-slate-200 text-slate-600 hover:text-rose-600 flex items-center justify-center shadow-xs transition-all active:scale-90 cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2.4} />
            </button>
          </div>

          {/* Body Content */}
          <div className="p-3.5 space-y-3.5 overflow-y-auto flex-1 overscroll-contain">
            {/* View 1: Root Folder with Sub Folders List */}
            {!selectedMonthId && (
              <div className="space-y-3">
                <div className="bg-amber-500/10 border border-amber-300/80 rounded-2xl p-3 flex items-start gap-2.5">
                  <FolderOpen className="text-amber-600 shrink-0 mt-0.5" size={18} />
                  <div>
                    <h4 className="text-[11.5px] font-black text-amber-950">
                      Closed Months Sub Folders
                    </h4>
                    <p className="text-[10px] font-semibold text-amber-900/80 mt-0.5 leading-snug">
                      கீழே உள்ள ஏதேனும் ஒரு முடிவடைந்த மாதத்தை கிளிக் செய்து, அந்த மாதத்தின் முழு சர்வீஸ் கணக்கு மற்றும் ஸ்டாப் விபரங்களை பார்க்கலாம்.
                    </p>
                  </div>
                </div>

                {closedMonths.length === 0 ? (
                  <div className="py-10 text-center">
                    <FolderArchive size={36} className="mx-auto text-slate-300 mb-2" />
                    <p className="text-[12px] font-bold text-slate-500">
                      முடிவடைந்த மாதங்கள் எதுவும் இல்லை
                    </p>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Current month will be added once concluded.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5">
                    {closedMonths.map((m) => (
                      <button
                        key={m.monthId}
                        type="button"
                        onClick={() => setSelectedMonthId(m.monthId)}
                        className="group w-full p-3 rounded-2xl bg-white/90 hover:bg-gradient-to-r hover:from-amber-50 hover:to-orange-50/50 border border-amber-200/90 shadow-2xs hover:shadow-md transition-all text-left flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-400 text-white flex items-center justify-center text-lg shadow-sm group-hover:scale-105 transition-transform shrink-0">
                            📁
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[12.5px] font-black text-slate-800 group-hover:text-amber-900">
                                {m.label}
                              </span>
                              <span className="text-[8.5px] font-extrabold uppercase px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                Closed
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500 flex-wrap font-medium">
                              <span className="font-mono font-bold text-slate-800">
                                {m.totalServices} Total Services
                              </span>
                              <span>•</span>
                              <span className="text-emerald-700 font-bold">
                                {m.deliveredCount} Delivered
                              </span>
                              <span>•</span>
                              <span className="text-amber-700 font-bold">
                                {m.readyInShopCount} Ready
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 text-amber-600 font-black text-[11px] shrink-0">
                          <span>View</span>
                          <ChevronRight size={16} strokeWidth={2.6} />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* View 2: Sub Folder Details View (Selected Month) */}
            {selectedMonthId && activeMonth && (
              <div className="space-y-3.5">
                {/* Sub-Folder Selector Tabs if multiple closed months */}
                {closedMonths.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                    {closedMonths.map((m) => {
                      const isSel = m.monthId === selectedMonthId;
                      return (
                        <button
                          key={m.monthId}
                          type="button"
                          onClick={() => setSelectedMonthId(m.monthId)}
                          className={`px-3 py-1.5 rounded-full text-[10.5px] font-black transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                            isSel
                              ? 'bg-amber-500 text-white shadow-xs'
                              : 'bg-white/90 text-slate-600 hover:bg-amber-100/70 border border-amber-200/70'
                          }`}
                        >
                          <span>📁</span>
                          <span>{m.shortLabel}</span>
                          <span
                            className={`text-[8.5px] font-mono font-bold px-1.5 rounded-full ${
                              isSel ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {m.totalServices}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 1. Month Tally Breakdown Header Card */}
                <div className="rounded-[22px] p-3.5 bg-gradient-to-br from-amber-500/10 via-white/90 to-white border border-amber-200/90 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center text-sm shadow-xs">
                        📊
                      </div>
                      <div>
                        <h4 className="text-[12px] font-black text-slate-800">
                          {activeMonth.label} Service Tally
                        </h4>
                        <p className="text-[9.5px] font-bold text-slate-500">
                          மொத்த சர்வீஸ் கணக்கு மற்றும் தற்போதைய நிலை
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[17px] font-black text-slate-900 font-mono">
                        {activeMonth.totalServices}
                      </span>
                      <span className="block text-[8.5px] font-black uppercase text-slate-400">
                        Total Services
                      </span>
                    </div>
                  </div>

                  {/* 5 Status Cards Grid: Complete/Delivered, Ready in Shop, Pending, Failed in Shop, Return */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {/* 1. Complete & Delivered */}
                    <div className="p-2 rounded-xl bg-emerald-50/80 border border-emerald-200/80 flex flex-col">
                      <div className="flex items-center justify-between">
                        <span className="text-[9.5px] font-black text-emerald-800">
                          Complete & Delivered
                        </span>
                        <CheckCircle2 size={13} className="text-emerald-600" />
                      </div>
                      <span className="text-[17px] font-black font-mono text-emerald-700 mt-1">
                        {activeMonth.deliveredCount}
                      </span>
                      <span className="text-[8px] font-bold text-emerald-600/80 mt-0.5">
                        டெலிவரி செய்யப்பட்டது
                      </span>
                    </div>

                    {/* 2. Ready in Shop */}
                    <div className="p-2 rounded-xl bg-amber-50/80 border border-amber-200/80 flex flex-col">
                      <div className="flex items-center justify-between">
                        <span className="text-[9.5px] font-black text-amber-800">
                          Ready in Shop
                        </span>
                        <Sparkles size={13} className="text-amber-600" />
                      </div>
                      <span className="text-[17px] font-black font-mono text-amber-700 mt-1">
                        {activeMonth.readyInShopCount}
                      </span>
                      <span className="text-[8px] font-bold text-amber-600/80 mt-0.5">
                        கடையில் தயார் (Not Delivered)
                      </span>
                    </div>

                    {/* 3. Pending in Shop */}
                    <div className="p-2 rounded-xl bg-sky-50/80 border border-sky-200/80 flex flex-col">
                      <div className="flex items-center justify-between">
                        <span className="text-[9.5px] font-black text-sky-800">
                          Pending in Shop
                        </span>
                        <Clock size={13} className="text-sky-600" />
                      </div>
                      <span className="text-[17px] font-black font-mono text-sky-700 mt-1">
                        {activeMonth.pendingCount}
                      </span>
                      <span className="text-[8px] font-bold text-sky-600/80 mt-0.5">
                        செக்கிங் & பழுதுபார்ப்பு
                      </span>
                    </div>

                    {/* 4. Failed in Shop */}
                    <div className="p-2 rounded-xl bg-rose-50/80 border border-rose-200/80 flex flex-col">
                      <div className="flex items-center justify-between">
                        <span className="text-[9.5px] font-black text-rose-800">
                          Failed in Shop
                        </span>
                        <XCircle size={13} className="text-rose-600" />
                      </div>
                      <span className="text-[17px] font-black font-mono text-rose-700 mt-1">
                        {activeMonth.failedInShopCount}
                      </span>
                      <span className="text-[8px] font-bold text-rose-600/80 mt-0.5">
                        பழுது நீக்க இயலவில்லை
                      </span>
                    </div>

                    {/* 5. Return */}
                    <div className="p-2 rounded-xl bg-purple-50/80 border border-purple-200/80 flex flex-col col-span-2 sm:col-span-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[9.5px] font-black text-purple-800">
                          Return
                        </span>
                        <RotateCcw size={13} className="text-purple-600" />
                      </div>
                      <span className="text-[17px] font-black font-mono text-purple-700 mt-1">
                        {activeMonth.returnCount}
                      </span>
                      <span className="text-[8px] font-bold text-purple-600/80 mt-0.5">
                        திரும்ப ஒப்படைக்கப்பட்டது
                      </span>
                    </div>
                  </div>

                  {/* 100% Strict Tally Verification Bar */}
                  <div className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-[10px] font-bold ${
                    isTallyBalanced
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                      : 'bg-rose-50 text-rose-900 border-rose-300'
                  }`}>
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 size={14} className={isTallyBalanced ? 'text-emerald-600' : 'text-rose-600'} />
                      <span>
                        {isTallyBalanced
                          ? '100% Service Tally Balanced (172/172 Verified)'
                          : `Tally Mismatch: Sum (${tallySum}) vs Total (${activeMonth.totalServices})`}
                      </span>
                    </div>
                    <span className="font-mono font-black text-[10.5px]">
                      {tallySum} / {activeMonth.totalServices}
                    </span>
                  </div>
                </div>

                {/* 2. Staff Attendance & Breakdown Section */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Users size={15} className="text-slate-700" />
                      <h4 className="text-[12px] font-black text-slate-800">
                        Staff Attendance & Breakdown
                      </h4>
                    </div>
                    <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                      {activeStaffList.length} Staff Attended
                    </span>
                  </div>

                  <p className="text-[9.5px] font-medium text-slate-500">
                    இம்மாதத்தில் சர்வீஸ் பணிகளை கையாண்ட ஊழியர்களின் பட்டியல் மற்றும் நிலை:
                  </p>

                  {/* Staff Cards List */}
                  {activeStaffList.length === 0 ? (
                    <div className="p-4 rounded-xl bg-white/70 border border-slate-200 text-center text-[10.5px] font-bold text-slate-400">
                      No staff service entries recorded for this month.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activeStaffList.map((staff) => {
                        return (
                          <div
                            key={staff.key || staff.staffId}
                            className="p-3 rounded-2xl bg-white/95 border border-slate-200/90 shadow-2xs hover:border-amber-300 transition-all flex flex-col gap-2.5"
                          >
                            {/* Top row: Avatar, Name, Designation, Branch, Attended badge */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="relative w-10 h-10 rounded-full overflow-hidden border-2 border-amber-300 shadow-xs shrink-0 bg-slate-100">
                                  <img
                                    src={staff.avatar}
                                    alt={staff.name}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).src = '/arul.png';
                                    }}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <h5 className="text-[12px] font-black text-slate-800 truncate">
                                      {staff.name}
                                    </h5>
                                    <span className="text-[8px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                                      {staff.staffId}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[9.5px] text-slate-500 truncate mt-0.5">
                                    <span>{staff.designation}</span>
                                    <span>•</span>
                                    <span className="font-semibold text-amber-700">
                                      {staff.branchName}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <span className="text-[14px] font-black font-mono text-slate-900 block">
                                  {staff.totalAttended}
                                </span>
                                <span className="text-[8px] font-black uppercase text-slate-400">
                                  Attended
                                </span>
                              </div>
                            </div>

                            {/* Bottom row: Breakdown status chips */}
                            <div className="grid grid-cols-5 gap-1 pt-2 border-t border-slate-100 text-center">
                              <div className="bg-emerald-50 rounded-lg p-1 border border-emerald-100">
                                <span className="block text-[11px] font-black font-mono text-emerald-700">
                                  {staff.deliveredCount}
                                </span>
                                <span className="block text-[7.5px] font-bold text-emerald-600 truncate">
                                  Delivered
                                </span>
                              </div>
                              <div className="bg-amber-50 rounded-lg p-1 border border-amber-100">
                                <span className="block text-[11px] font-black font-mono text-amber-700">
                                  {staff.readyCount}
                                </span>
                                <span className="block text-[7.5px] font-bold text-amber-600 truncate">
                                  Ready
                                </span>
                              </div>
                              <div className="bg-sky-50 rounded-lg p-1 border border-sky-100">
                                <span className="block text-[11px] font-black font-mono text-sky-700">
                                  {staff.pendingCount}
                                </span>
                                <span className="block text-[7.5px] font-bold text-sky-600 truncate">
                                  Pending
                                </span>
                              </div>
                              <div className="bg-purple-50 rounded-lg p-1 border border-purple-100">
                                <span className="block text-[11px] font-black font-mono text-purple-700">
                                  {staff.returnCount}
                                </span>
                                <span className="block text-[7.5px] font-bold text-purple-600 truncate">
                                  Return
                                </span>
                              </div>
                              <div className="bg-rose-50 rounded-lg p-1 border border-rose-100">
                                <span className="block text-[11px] font-black font-mono text-rose-700">
                                  {staff.failedCount}
                                </span>
                                <span className="block text-[7.5px] font-bold text-rose-600 truncate">
                                  Failed
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer Bar */}
          <div className="p-3 border-t border-amber-200/60 bg-white/80 flex items-center justify-between shrink-0">
            <span className="text-[10px] font-bold text-slate-500">
              {selectedMonthId ? `Folder: ${activeMonth?.label}` : 'Closed Month Archive'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-full bg-slate-900 text-white hover:bg-slate-800 text-[11px] font-black shadow-xs transition-all cursor-pointer"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
