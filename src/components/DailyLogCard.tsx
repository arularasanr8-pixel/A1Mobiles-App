import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Calendar,
  Clock,
  ChevronRight,
  ChevronLeft,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Clock3,
  CalendarDays,
  X,
  Search,
  Filter,
  Flame,
  Sparkles,
  ChevronDown,
  Pencil,
  Check,
  RotateCcw,
  Loader2,
  Save,
  MoreVertical,
  Trash2
} from 'lucide-react';
import { doc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  time12To24Hour,
  time24To12Hour,
  timeStringToMinutes,
  calculateDurationFromTimes,
  getShopShiftConfig,
  isSundayDate
} from '../utils/attendanceUtils';
import { submitStaffLeaveRequest } from '../services/attendanceApprovalService';
import { isAdminRole } from '../utils/adminAttendanceHelpers';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

/**
 * Extracts { year, monthIndex (0-11) } from a DailyLogRecord.
 * Supports ISO "YYYY-MM-DD", formatted "DD Mon YYYY" (e.g., "08 Oct 2026"),
 * Timestamps, and Date objects.
 */
export const getRecordYearMonth = (log: DailyLogRecord): { year: number; monthIndex: number } | null => {
  // 1. Try rawDate first
  if (log.rawDate) {
    if (typeof log.rawDate === 'string') {
      const trimmed = log.rawDate.trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
        const parts = trimmed.split('-');
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        if (!isNaN(y) && !isNaN(m)) return { year: y, monthIndex: m };
      }
    }
    const d = new Date(log.rawDate);
    if (!isNaN(d.getTime())) {
      return { year: d.getFullYear(), monthIndex: d.getMonth() };
    }
  }

  // 2. Try date string
  if (log.date) {
    const trimmed = log.date.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      const parts = trimmed.split('-');
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      if (!isNaN(y) && !isNaN(m)) return { year: y, monthIndex: m };
    }

    // Match "DD Mon YYYY" e.g. "08 Oct 2026" or "8 Oct 2026"
    const matchFormatted = trimmed.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
    if (matchFormatted) {
      const mNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
      const mIdx = mNames.indexOf(matchFormatted[2].toLowerCase());
      const y = parseInt(matchFormatted[3], 10);
      if (mIdx !== -1 && !isNaN(y)) {
        return { year: y, monthIndex: mIdx };
      }
    }

    // Match "DD MMMM YYYY" e.g. "8 October 2026"
    const matchFull = trimmed.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    if (matchFull) {
      const fullNames = [
        'january', 'february', 'march', 'april', 'may', 'june',
        'july', 'august', 'september', 'october', 'november', 'december'
      ];
      const mIdx = fullNames.indexOf(matchFull[2].toLowerCase());
      const y = parseInt(matchFull[3], 10);
      if (mIdx !== -1 && !isNaN(y)) {
        return { year: y, monthIndex: mIdx };
      }
    }

    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) {
      return { year: d.getFullYear(), monthIndex: d.getMonth() };
    }
  }

  return null;
};

export interface DailyLogRecord {
  id: string;
  date: string;
  day: string;
  checkIn: string;
  checkOut: string;
  status: 'Present' | 'Working' | 'Completed' | 'Late' | 'Absent' | 'Leave' | string;
  workingHours: string;
  rawDate?: string;
}

interface DailyLogCardProps {
  logs?: DailyLogRecord[];
  onViewAll?: () => void;
  onSelectRecord?: (record: DailyLogRecord) => void;
  currentUser?: any;
  onUpdateRecord?: (
    recordId: string,
    updatedData: {
      checkIn: string;
      checkOut: string;
      status: string;
      workingHours: string;
      durationMins: number;
    }
  ) => Promise<void> | void;
  onDeleteRecord?: (recordId: string) => Promise<void> | void;
}

export const DailyLogCard: React.FC<DailyLogCardProps> = ({
  logs = [],
  onViewAll,
  onSelectRecord,
  currentUser,
  onUpdateRecord,
  onDeleteRecord,
}) => {
  const [selectedRecord, setSelectedRecord] = useState<DailyLogRecord | null>(null);
  const [showAllModal, setShowAllModal] = useState<boolean>(false);
  const [activeFilter, setActiveFilter] = useState<'All' | 'Present' | 'Late' | 'Leave' | 'Absent'>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeMenuRecordId, setActiveMenuRecordId] = useState<string | null>(null);
  const [deleteConfirmRecord, setDeleteConfirmRecord] = useState<DailyLogRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Current Calendar Month & Year State (Defaults to current calendar month e.g. October 2026, dynamic on rollover to Nov)
  const now = new Date();
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number>(() => now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(() => now.getFullYear());
  const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState<boolean>(false);
  const monthDropdownRef = useRef<HTMLDivElement>(null);

  // Close month dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        monthDropdownRef.current &&
        !monthDropdownRef.current.contains(event.target as Node)
      ) {
        setIsMonthDropdownOpen(false);
      }
    };
    if (isMonthDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMonthDropdownOpen]);

  // Keep synced when calendar month rolls over (e.g. October ends and November starts)
  useEffect(() => {
    const checkRollover = () => {
      const currentDate = new Date();
      // If current system month has progressed, update default view
      if (currentDate.getFullYear() !== now.getFullYear() || currentDate.getMonth() !== now.getMonth()) {
        setSelectedMonthIndex(currentDate.getMonth());
        setSelectedYear(currentDate.getFullYear());
      }
    };
    const timer = setInterval(checkRollover, 60000);
    return () => clearInterval(timer);
  }, []);

  // Filter logs strictly for the selected month and year
  const monthlyLogs = useMemo(() => {
    return logs.filter((log) => {
      const ym = getRecordYearMonth(log);
      if (!ym) return false;
      return ym.year === selectedYear && ym.monthIndex === selectedMonthIndex;
    });
  }, [logs, selectedYear, selectedMonthIndex]);

  // Count logs per month in selectedYear for dropdown badges
  const logsCountByMonth = useMemo(() => {
    const counts: Record<number, number> = {};
    for (let i = 0; i < 12; i++) counts[i] = 0;
    logs.forEach((log) => {
      const ym = getRecordYearMonth(log);
      if (ym && ym.year === selectedYear) {
        counts[ym.monthIndex] = (counts[ym.monthIndex] || 0) + 1;
      }
    });
    return counts;
  }, [logs, selectedYear]);

  // Quick navigation to previous month
  const handlePrevMonth = () => {
    if (selectedMonthIndex === 0) {
      setSelectedMonthIndex(11);
      setSelectedYear((prev) => prev - 1);
    } else {
      setSelectedMonthIndex((prev) => prev - 1);
    }
  };

  // Quick navigation to next month
  const handleNextMonth = () => {
    if (selectedMonthIndex === 11) {
      setSelectedMonthIndex(0);
      setSelectedYear((prev) => prev + 1);
    } else {
      setSelectedMonthIndex((prev) => prev + 1);
    }
  };

  // Editing state for Attendance Detail Modal
  const [isEditingTime, setIsEditingTime] = useState<boolean>(false);
  const [editCheckIn24, setEditCheckIn24] = useState<string>('09:00');
  const [editCheckOut24, setEditCheckOut24] = useState<string>('21:00');
  const [editStatus, setEditStatus] = useState<string>('Completed');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  // Sync edit state whenever selectedRecord changes
  useEffect(() => {
    if (selectedRecord) {
      setIsEditingTime(false);
      setSaveSuccessMsg(null);
      setEditError(null);

      const in24 = time12To24Hour(selectedRecord.checkIn, '09:00');
      setEditCheckIn24(in24);

      const hasOut = selectedRecord.checkOut && selectedRecord.checkOut !== '--' && selectedRecord.checkOut !== 'N/A';
      const out24 = hasOut ? time12To24Hour(selectedRecord.checkOut, '21:00') : '21:00';
      setEditCheckOut24(out24);

      setEditStatus(selectedRecord.status || 'Present');
    }
  }, [selectedRecord]);

  // Live computed duration in edit mode
  const previewCalculation = useMemo(() => {
    const formattedIn = time24To12Hour(editCheckIn24);
    const formattedOut = editCheckOut24 ? time24To12Hour(editCheckOut24) : null;
    return calculateDurationFromTimes(formattedIn, formattedOut);
  }, [editCheckIn24, editCheckOut24]);

  // Handle saving time and status changes
  const handleSaveTimeChanges = async () => {
    if (!selectedRecord) return;
    setIsSaving(true);
    setEditError(null);
    setSaveSuccessMsg(null);

    try {
      // Staff cannot directly self-mark Leave; send approval request to Admin
      if (!isAdminRole(currentUser) && editStatus === 'Leave') {
        await submitStaffLeaveRequest({
          currentUser,
          date: selectedRecord.rawDate || selectedRecord.date,
          dayName: selectedRecord.day,
          leaveType: 'Casual Leave',
          reason: 'Leave requested from daily attendance log',
        });

        setSaveSuccessMsg('Leave request sent to Admin for approval!');
        setTimeout(() => {
          setIsEditingTime(false);
          setSaveSuccessMsg(null);
        }, 1100);
        return;
      }

      const formattedIn = time24To12Hour(editCheckIn24);
      const formattedOut = editCheckOut24 ? time24To12Hour(editCheckOut24) : '--';
      const calc = calculateDurationFromTimes(formattedIn, formattedOut === '--' ? null : formattedOut);

      // Auto-determine status: <= 09:05 AM is Present, > 09:05 AM is Late
      let finalStatus = editStatus;
      if (editStatus !== 'Leave' && editStatus !== 'Absent') {
        const inMins = timeStringToMinutes(formattedIn);
        if (inMins !== null) {
          finalStatus = inMins > 545 ? 'Late' : 'Present';
        }
      }

      const updatedData = {
        checkIn: formattedIn,
        checkInTime: formattedIn,
        checkOut: formattedOut !== '--' ? formattedOut : null,
        checkOutTime: formattedOut !== '--' ? formattedOut : null,
        status: finalStatus,
        isLate: finalStatus === 'Late',
        isAbsent: finalStatus === 'Absent',
        isLeave: finalStatus === 'Leave',
        workingHours: calc.workingHours,
        durationMins: calc.durationMins,
        updatedAt: serverTimestamp(),
      };

      // 1. Update in Firestore if ID exists
      if (selectedRecord.id) {
        const docRef = doc(db, 'attendance', selectedRecord.id);
        await updateDoc(docRef, updatedData);
      }

      // 2. Call optional callback
      if (onUpdateRecord) {
        await onUpdateRecord(selectedRecord.id, {
          checkIn: formattedIn,
          checkOut: formattedOut !== '--' ? formattedOut : null,
          checkOutTime: formattedOut !== '--' ? formattedOut : null,
          status: finalStatus,
          workingHours: calc.workingHours,
          durationMins: calc.durationMins,
        });
      }

      // 3. Optimistic local update
      setSelectedRecord({
        ...selectedRecord,
        checkIn: formattedIn,
        checkOut: formattedOut,
        status: finalStatus,
        workingHours: calc.workingHours,
      });

      setSaveSuccessMsg('Punch times and status saved successfully!');
      setTimeout(() => {
        setIsEditingTime(false);
        setSaveSuccessMsg(null);
      }, 1100);
    } catch (err: any) {
      console.error('Error saving attendance time changes:', err);
      setEditError(err?.message || 'Failed to save changes. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Calculate summary metrics for the selected month
  const stats = useMemo(() => {
    let totalPresent = 0;
    let totalLate = 0;
    let totalLeave = 0;
    let totalAbsent = 0;
    let totalMinutes = 0;

    monthlyLogs.forEach((log) => {
      const s = log.status.toLowerCase();
      if (s === 'present' || s === 'completed' || s === 'working') totalPresent++;
      else if (s === 'late') totalLate++;
      else if (s === 'leave') totalLeave++;
      else if (s === 'absent') totalAbsent++;

      // Parse working hours string like "8h 30m" or "8.5 hrs"
      const match = log.workingHours.match(/(\d+)\s*h(?:ours?)?(?:\s*(\d+)\s*m)?/i);
      if (match) {
        const hrs = parseInt(match[1] || '0', 10);
        const mins = parseInt(match[2] || '0', 10);
        totalMinutes += hrs * 60 + mins;
      }
    });

    const totalHours = (totalMinutes / 60).toFixed(1);
    const avgHours = monthlyLogs.length > 0 ? (totalMinutes / 60 / monthlyLogs.length).toFixed(1) : '0';

    return {
      total: monthlyLogs.length,
      totalPresent,
      totalLate,
      totalLeave,
      totalAbsent,
      totalHours,
      avgHours,
    };
  }, [monthlyLogs]);

  // Filter logs for the card display (within selected month)
  const filteredLogs = useMemo(() => {
    return monthlyLogs.filter((log) => {
      if (activeFilter === 'All') return true;
      const s = log.status.toLowerCase();
      if (activeFilter === 'Present') return s === 'present' || s === 'completed' || s === 'working';
      if (activeFilter === 'Late') return s === 'late';
      if (activeFilter === 'Leave') return s === 'leave';
      if (activeFilter === 'Absent') return s === 'absent';
      return true;
    });
  }, [monthlyLogs, activeFilter]);

  // Search filtered logs for the "View All" modal (within selected month)
  const modalFilteredLogs = useMemo(() => {
    return monthlyLogs.filter((log) => {
      const matchesSearch =
        log.date.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.day.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.status.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.workingHours.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;
      if (activeFilter === 'All') return true;
      const s = log.status.toLowerCase();
      if (activeFilter === 'Present') return s === 'present' || s === 'completed' || s === 'working';
      if (activeFilter === 'Late') return s === 'late';
      if (activeFilter === 'Leave') return s === 'leave';
      if (activeFilter === 'Absent') return s === 'absent';
      return true;
    });
  }, [monthlyLogs, searchQuery, activeFilter]);

  // Parse hours percentage for progress bar based on shift target:
  // Sunday: 5h target (09:00 AM to 02:00 PM)
  // Mon - Sat: 12h target (09:00 AM to 09:00 PM)
  const getProgressPercentage = (workingHours: string, dayOrDate?: string) => {
    const match = workingHours.match(/(\d+)\s*h(?:ours?)?(?:\s*(\d+)\s*m)?/i);
    if (!match) return 0;
    const hrs = parseInt(match[1] || '0', 10);
    const mins = parseInt(match[2] || '0', 10);
    const totalHrs = hrs + mins / 60;
    const shift = getShopShiftConfig(dayOrDate);
    return Math.min(Math.round((totalHrs / shift.targetHours) * 100), 100);
  };

  const getStatusBadge = (status: DailyLogRecord['status']) => {
    switch (status) {
      case 'Working':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-sky-50 text-sky-600 border border-sky-200/80 shadow-2xs">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
            Working
          </span>
        );
      case 'Completed':
      case 'Present':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-600 border border-emerald-200/80 shadow-2xs">
            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500" />
            {status}
          </span>
        );
      case 'Late':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-50 text-amber-600 border border-amber-200/80 shadow-2xs">
            <Clock3 className="w-2.5 h-2.5 text-amber-500" />
            Late
          </span>
        );
      case 'Absent':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-rose-50 text-rose-600 border border-rose-200/80 shadow-2xs">
            <AlertCircle className="w-2.5 h-2.5 text-rose-500" />
            Absent
          </span>
        );
      case 'Leave':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-purple-50 text-purple-600 border border-purple-200/80 shadow-2xs">
            <Calendar className="w-2.5 h-2.5 text-purple-500" />
            Leave
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-50 text-slate-700 border border-slate-200/80 shadow-2xs">
            {status || 'Recorded'}
          </span>
        );
    }
  };

  const handleRowClick = (record: DailyLogRecord) => {
    setSelectedRecord(record);
    onSelectRecord?.(record);
  };

  return (
    <>
      <div
        id="daily-log-card"
        style={{
          width: '100%',
          maxWidth: '400px',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className="w-full max-w-[400px] mx-auto rounded-[24px] p-4 bg-white/70 backdrop-blur-2xl border border-white/90 shadow-[0_14px_36px_rgba(255,182,193,0.28),0_2px_8px_rgba(0,0,0,0.03),inset_0_1px_2px_rgba(255,255,255,0.95)] flex flex-col select-none relative overflow-hidden transition-all duration-300"
      >
        {/* Specular glass reflection top accent */}
        <div className="absolute top-0 left-0 right-0 h-10 bg-gradient-to-b from-white/80 to-transparent pointer-events-none rounded-t-[24px]" />

        {/* ========================================================= */}
        {/* 1. HEADER ROW: ICON + TITLE + MONTH SELECTOR + VIEW ALL   */}
        {/* ========================================================= */}
        <div className="flex items-center justify-between gap-1.5 mb-3 relative z-20">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-[#FF2D55] to-[#FF6482] text-white shadow-[0_4px_12px_rgba(255,45,85,0.32)] flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-[14px] font-black text-[#0F172A] tracking-tight leading-tight">
                  Daily Log
                </h3>

                {/* ========================================================= */}
                {/* MONTH SELECTOR PILL NEXT TO DAILY LOG                      */}
                {/* ========================================================= */}
                <div className="relative inline-block" ref={monthDropdownRef}>
                  <button
                    type="button"
                    id="btn-select-daily-log-month"
                    onClick={() => setIsMonthDropdownOpen((prev) => !prev)}
                    className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-pink-50/90 hover:bg-pink-100 text-[#FF2D55] border border-pink-200/90 shadow-2xs hover:shadow-xs active:scale-95 transition-all cursor-pointer"
                    title="Change Month"
                  >
                    <Calendar className="w-3 h-3 text-[#FF2D55]" />
                    <span>{MONTH_SHORT_NAMES[selectedMonthIndex]} {selectedYear}</span>
                    <ChevronDown
                      className={`w-3 h-3 text-[#FF2D55] transition-transform duration-200 ${
                        isMonthDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {/* LIQUID GLASS 12-MONTH PICKER DROPDOWN */}
                  {isMonthDropdownOpen && (
                    <div
                      style={{
                        backdropFilter: 'blur(28px)',
                        WebkitBackdropFilter: 'blur(28px)',
                      }}
                      className="absolute left-0 top-full mt-2 z-50 w-[270px] p-3 rounded-2xl bg-white/95 backdrop-blur-2xl border border-white shadow-[0_16px_40px_rgba(255,100,140,0.28),0_4px_12px_rgba(0,0,0,0.06)] animate-fade-in"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* Year Switcher Header */}
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-pink-100/80">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedYear((prev) => prev - 1)}
                            className="w-6 h-6 rounded-lg bg-pink-50 hover:bg-pink-100 text-[#FF2D55] flex items-center justify-center cursor-pointer transition-colors"
                            title="Previous Year"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-black text-[#0F172A] tracking-wide">
                            {selectedYear}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedYear((prev) => prev + 1)}
                            className="w-6 h-6 rounded-lg bg-pink-50 hover:bg-pink-100 text-[#FF2D55] flex items-center justify-center cursor-pointer transition-colors"
                            title="Next Year"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const today = new Date();
                              setSelectedMonthIndex(today.getMonth());
                              setSelectedYear(today.getFullYear());
                              setIsMonthDropdownOpen(false);
                            }}
                            className="px-2 py-0.5 rounded-lg text-[9px] font-black text-[#FF2D55] bg-pink-50 hover:bg-pink-100 transition-colors cursor-pointer"
                          >
                            This Month
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsMonthDropdownOpen(false)}
                            className="w-5 h-5 rounded-full text-slate-400 hover:text-slate-600 flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* 12 Months Grid */}
                      <div className="grid grid-cols-3 gap-1.5">
                        {MONTH_SHORT_NAMES.map((mName, idx) => {
                          const isSelected = selectedMonthIndex === idx;
                          const isCurrentCalendarMonth = now.getMonth() === idx && now.getFullYear() === selectedYear;
                          const countForMonth = logsCountByMonth[idx] || 0;

                          return (
                            <button
                              key={mName}
                              type="button"
                              onClick={() => {
                                setSelectedMonthIndex(idx);
                                setIsMonthDropdownOpen(false);
                              }}
                              className={`py-2 px-1 rounded-xl text-center flex flex-col items-center justify-center transition-all cursor-pointer border ${
                                isSelected
                                  ? 'bg-gradient-to-r from-[#FF2D55] to-[#FF4E7E] text-white border-transparent shadow-[0_4px_12px_rgba(255,45,85,0.32)] font-black scale-[1.02]'
                                  : isCurrentCalendarMonth
                                  ? 'bg-pink-50/80 text-[#FF2D55] border-pink-200/90 font-black hover:bg-pink-100'
                                  : 'bg-slate-50/70 hover:bg-white text-slate-700 border-slate-200/60 font-bold hover:border-pink-200'
                              }`}
                            >
                              <span className="text-[11px] leading-tight">{mName}</span>
                              <div className="flex items-center gap-1 mt-0.5">
                                {countForMonth > 0 ? (
                                  <span className={`text-[8.5px] px-1 rounded-full ${isSelected ? 'bg-white/25 text-white' : 'bg-pink-100 text-[#FF2D55] font-extrabold'}`}>
                                    {countForMonth} logs
                                  </span>
                                ) : (
                                  <span className={`text-[8.5px] ${isSelected ? 'text-white/70' : 'text-slate-400'}`}>
                                    0 logs
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-pink-50 text-[#FF2D55] border border-pink-200/60">
                  {monthlyLogs.length}
                </span>
              </div>
              <span className="text-[10px] font-semibold text-slate-500">
                {MONTH_NAMES[selectedMonthIndex]} {selectedYear} • {monthlyLogs.length} {monthlyLogs.length === 1 ? 'record' : 'records'}
              </span>
            </div>
          </div>

          {/* Quick Month Switcher Stepper + View All Button */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePrevMonth}
              title="Previous Month"
              className="w-6 h-6 rounded-lg bg-white/80 hover:bg-white text-slate-600 hover:text-[#FF2D55] border border-pink-100/80 shadow-2xs flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              title="Next Month"
              className="w-6 h-6 rounded-lg bg-white/80 hover:bg-white text-slate-600 hover:text-[#FF2D55] border border-pink-100/80 shadow-2xs flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            {/* View All Button */}
            <button
              type="button"
              id="btn-view-all-daily-logs"
              onClick={() => {
                setShowAllModal(true);
                onViewAll?.();
              }}
              className="flex items-center gap-0.5 px-2 py-1 rounded-xl bg-white/80 hover:bg-white text-[10.5px] font-black text-[#FF2D55] border border-pink-200/70 shadow-2xs hover:shadow-xs active:scale-95 transition-all cursor-pointer ml-0.5"
            >
              <span>View All</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 2. SUMMARY MICRO STRIP (CLEAN STATS GLANCE)               */}
        {/* ========================================================= */}
        {monthlyLogs.length > 0 && (
          <div className="grid grid-cols-3 gap-2 mb-3 relative z-10">
            {/* Stat 1: Total Hours */}
            <div className="bg-white/60 backdrop-blur-md border border-white/80 rounded-xl p-2 flex flex-col justify-between shadow-2xs">
              <div className="flex items-center gap-1 text-[9.5px] font-bold text-slate-500">
                <Clock className="w-3 h-3 text-[#FF2D55]" />
                <span>Total Hours</span>
              </div>
              <span className="text-[13px] font-black text-[#0F172A] mt-0.5 font-mono">
                {stats.totalHours}h
              </span>
            </div>

            {/* Stat 2: Present Days */}
            <div className="bg-white/60 backdrop-blur-md border border-white/80 rounded-xl p-2 flex flex-col justify-between shadow-2xs">
              <div className="flex items-center gap-1 text-[9.5px] font-bold text-slate-500">
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                <span>Present</span>
              </div>
              <span className="text-[13px] font-black text-[#0F172A] mt-0.5">
                {stats.totalPresent} <span className="text-[9.5px] font-normal text-slate-400">days</span>
              </span>
            </div>

            {/* Stat 3: Avg Daily */}
            <div className="bg-white/60 backdrop-blur-md border border-white/80 rounded-xl p-2 flex flex-col justify-between shadow-2xs">
              <div className="flex items-center gap-1 text-[9.5px] font-bold text-slate-500">
                <Flame className="w-3 h-3 text-amber-500" />
                <span>Avg Shift</span>
              </div>
              <span className="text-[13px] font-black text-[#0F172A] mt-0.5 font-mono">
                {stats.avgHours}h
              </span>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 3. FILTER CHIPS (CLEAN & MINIMAL)                         */}
        {/* ========================================================= */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 mb-2.5 no-scrollbar relative z-10">
          {(['All', 'Present', 'Late', 'Leave', 'Absent'] as const).map((filter) => {
            const isSelected = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`px-2.5 py-1 rounded-xl text-[10.5px] font-black whitespace-nowrap transition-all cursor-pointer border ${
                  isSelected
                    ? 'bg-gradient-to-r from-[#FF2D55] to-[#FF4E7E] text-white border-white/80 shadow-[0_2px_8px_rgba(255,45,85,0.3)] scale-[1.02]'
                    : 'bg-white/60 text-slate-600 border-white/80 hover:bg-white/90 hover:text-slate-900'
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>

        {/* ========================================================= */}
        {/* 4. LOG LIST: NEAT & CLEAN CARDLET ROWS                    */}
        {/* ========================================================= */}
        <div className="flex flex-col gap-2 relative z-10">
          {filteredLogs.length === 0 ? (
            <div className="py-7 text-center flex flex-col items-center justify-center px-4 bg-white/40 rounded-2xl border border-white/60">
              <div className="w-10 h-10 rounded-2xl bg-white/80 border border-pink-100/80 shadow-2xs flex items-center justify-center text-[#FF2D55] mb-2">
                <Calendar className="w-5 h-5" />
              </div>
              <span className="text-[12.5px] font-black text-[#0F172A]">
                No logs in {MONTH_NAMES[selectedMonthIndex]} {selectedYear}
              </span>
              <span className="text-[10px] font-medium text-slate-500 mt-0.5 max-w-[240px] leading-relaxed">
                {activeFilter !== 'All'
                  ? `No records matching "${activeFilter}" filter in this month.`
                  : `Daily punch records for ${MONTH_NAMES[selectedMonthIndex]} will appear here.`}
              </span>
              {(selectedMonthIndex !== now.getMonth() || selectedYear !== now.getFullYear()) && (
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    setSelectedMonthIndex(today.getMonth());
                    setSelectedYear(today.getFullYear());
                  }}
                  className="mt-2.5 px-3 py-1 rounded-xl text-[10px] font-black text-[#FF2D55] bg-pink-50 hover:bg-pink-100 border border-pink-200/80 shadow-2xs cursor-pointer transition-all active:scale-95"
                >
                  Switch to Current Month ({MONTH_SHORT_NAMES[now.getMonth()]})
                </button>
              )}
            </div>
          ) : (
            filteredLogs.slice(0, 5).map((record, idx) => {
              const shift = getShopShiftConfig(record.date || record.rawDate);
              const progressPct = getProgressPercentage(record.workingHours, record.date || record.rawDate);
              return (
                <div
                  key={`${(record as any)._docId || record.id || 'att'}-${idx}`}
                  id={`log-item-${record.id}`}
                  className="group bg-white/65 hover:bg-white/90 rounded-2xl p-2.5 border border-white/85 shadow-2xs hover:shadow-sm transition-all duration-200 flex flex-col gap-2 relative"
                >
                  {/* Top Row: Date Badge + Punch Times + Status + 3 Dots Menu */}
                  <div className="flex items-center justify-between gap-2">
                    {/* Left: Date Capsule */}
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className={`w-9 h-9 rounded-xl border flex flex-col items-center justify-center shrink-0 leading-none ${
                        shift.isSunday 
                          ? 'bg-amber-50/90 border-amber-200 text-amber-600' 
                          : 'bg-pink-50/80 border-pink-100 text-[#FF2D55]'
                      }`}>
                        <span className={`text-[8.5px] font-black uppercase tracking-wider ${shift.isSunday ? 'text-amber-500' : 'text-pink-400'}`}>
                          {record.day.slice(0, 3)}
                        </span>
                        <span className="text-[12px] font-black">
                          {record.date.split(' ')[0] || record.date}
                        </span>
                      </div>

                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-black text-[#0F172A]">
                            {record.date}
                          </span>
                          <span className="text-[9.5px] font-medium text-slate-400">
                            • {record.day}
                          </span>
                          {shift.isSunday && (
                            <span className="px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-800 text-[8px] font-black uppercase tracking-wider border border-amber-300/60">
                              Sunday (9am - 2pm)
                            </span>
                          )}
                        </div>

                        {/* Punch In / Out Indicators */}
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] font-bold text-slate-600">
                          <span className="inline-flex items-center gap-0.5 text-emerald-600">
                            <ArrowDownLeft className="w-3 h-3 text-emerald-500" />
                            {record.checkIn}
                          </span>
                          <span className="text-slate-300">|</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-600">
                            <ArrowUpRight className="w-3 h-3 text-amber-500" />
                            {record.checkOut}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Status Badge + 3 Dots Options Menu Button */}
                    <div className="flex items-center gap-1.5 shrink-0 relative">
                      {getStatusBadge(record.status)}

                      {/* 3 Dots Option Menu Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuRecordId(activeMenuRecordId === record.id ? null : record.id);
                        }}
                        className="w-7 h-7 rounded-lg bg-pink-50 hover:bg-pink-100 text-[#FF2D55] flex items-center justify-center transition-all cursor-pointer shadow-2xs border border-pink-200/60 active:scale-95"
                        title="Options (Edit/Delete)"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {/* Popup Menu */}
                      {activeMenuRecordId === record.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            backdropFilter: 'blur(24px)',
                            WebkitBackdropFilter: 'blur(24px)',
                          }}
                          className="absolute right-0 top-full mt-1 z-50 w-36 p-1.5 rounded-2xl bg-white/95 backdrop-blur-2xl border border-white shadow-[0_12px_32px_rgba(255,45,85,0.22),0_4px_12px_rgba(0,0,0,0.08)] flex flex-col gap-1 animate-fade-in"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMenuRecordId(null);
                              setSelectedRecord(record);
                              setIsEditingTime(true);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl hover:bg-pink-50 text-[#0F172A] hover:text-[#FF2D55] text-[11px] font-bold flex items-center gap-2 transition-colors cursor-pointer text-left"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#FF2D55]" />
                            <span>Edit Log</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMenuRecordId(null);
                              setDeleteConfirmRecord(record);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl hover:bg-rose-50 text-rose-600 text-[11px] font-bold flex items-center gap-2 transition-colors cursor-pointer text-left"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                            <span>Delete Log</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Row: Working Hours Progress Bar */}
                  {record.workingHours && record.workingHours !== '--' && (
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100/80">
                      <div className="flex items-center gap-1 text-[9.5px] font-bold text-slate-500">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>Shift Duration:</span>
                        <span className="font-mono font-black text-[#0F172A]">
                          {record.workingHours}
                        </span>
                        <span className="text-[8.5px] text-slate-400">
                          / {shift.targetHours}h
                        </span>
                      </div>

                      {/* Progress Bar against shift target */}
                      <div className="flex items-center gap-1.5 w-24">
                        <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              progressPct >= 100
                                ? 'bg-emerald-500'
                                : progressPct >= 70
                                ? 'bg-[#FF2D55]'
                                : 'bg-amber-400'
                            }`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <span className="text-[8.5px] font-bold text-slate-400 font-mono">
                          {progressPct}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Show View More Button if there are more than 5 logs */}
          {filteredLogs.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllModal(true)}
              className="w-full py-2 rounded-xl bg-white/50 hover:bg-white/80 border border-white/80 text-[11px] font-black text-[#FF2D55] flex items-center justify-center gap-1 transition-all cursor-pointer mt-1"
            >
              <span>View {filteredLogs.length - 5} More Records</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 5. RECORD DETAIL MODAL (CLEAN & INFORMATIVE POPUP)        */}
      {/* ========================================================= */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            style={{
              backdropFilter: 'blur(28px)',
              WebkitBackdropFilter: 'blur(28px)',
            }}
            className="w-full max-w-[340px] rounded-[24px] p-5 bg-white/95 backdrop-blur-2xl border border-white shadow-[0_20px_50px_rgba(0,0,0,0.2)] flex flex-col gap-4 relative animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-pink-50 text-[#FF2D55] flex items-center justify-center border border-pink-100">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-[13px] font-black text-[#0F172A]">
                    {isEditingTime ? 'Edit Attendance Times' : 'Attendance Detail'}
                  </h4>
                  <span className="text-[10px] font-semibold text-slate-400">
                    {selectedRecord.date} • {selectedRecord.day}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {!isEditingTime && (
                  <button
                    type="button"
                    onClick={() => setIsEditingTime(true)}
                    className="h-7 px-2.5 rounded-full bg-pink-50 hover:bg-pink-100 text-[#FF2D55] text-[11px] font-bold flex items-center gap-1 border border-pink-200/80 transition-colors cursor-pointer"
                    title="Change Check-in / Check-out Time"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Success or Error feedback banners */}
            {saveSuccessMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-2 animate-fade-in">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{saveSuccessMsg}</span>
              </div>
            )}
            {editError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2 animate-fade-in">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            {/* =================================================== */}
            {/* EDIT MODE FORM                                      */}
            {/* =================================================== */}
            {isEditingTime ? (
              <div className="flex flex-col gap-3">
                {/* Status Selector */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Attendance Status
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['Present', 'Completed', 'Late', 'Leave'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setEditStatus(st)}
                        className={`py-1.5 text-[10.5px] font-black rounded-lg border transition-all cursor-pointer ${
                          editStatus === st
                            ? 'bg-[#FF2D55] text-white border-[#FF2D55] shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Check In Time Field */}
                <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
                      <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Check-In Time</span>
                    </div>
                    <span className="text-[11px] font-black text-emerald-700 font-mono">
                      {time24To12Hour(editCheckIn24)}
                    </span>
                  </div>

                  <input
                    type="time"
                    value={editCheckIn24}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditCheckIn24(val);
                      if (editStatus !== 'Leave' && editStatus !== 'Absent') {
                        const mins = timeStringToMinutes(time24To12Hour(val));
                        if (mins !== null) {
                          setEditStatus(mins > 545 ? 'Late' : 'Present');
                        }
                      }
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-white border border-emerald-300 font-mono text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400 cursor-pointer"
                  />

                  {/* Quick Preset Buttons for Check In */}
                  <div className="flex items-center gap-1 pt-0.5">
                    <span className="text-[9px] font-semibold text-emerald-600 mr-1">Presets:</span>
                    {[
                      { label: '09:00 AM (Present)', val: '09:00' },
                      { label: '09:05 AM (Present)', val: '09:05' },
                      { label: '09:30 AM (Late)', val: '09:30' },
                      { label: '10:00 AM (Late)', val: '10:00' },
                    ].map((p) => (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => {
                          setEditCheckIn24(p.val);
                          if (editStatus !== 'Leave' && editStatus !== 'Absent') {
                            const mins = timeStringToMinutes(time24To12Hour(p.val));
                            if (mins !== null) {
                              setEditStatus(mins > 545 ? 'Late' : 'Present');
                            }
                          }
                        }}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-colors cursor-pointer ${
                          editCheckIn24 === p.val
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-100/70 text-emerald-700 hover:bg-emerald-200'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Check Out Time Field */}
                <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200/80 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
                      <ArrowUpRight className="w-3.5 h-3.5 text-amber-600" />
                      <span>Check-Out Time</span>
                    </div>
                    <span className="text-[11px] font-black text-amber-700 font-mono">
                      {editCheckOut24 ? time24To12Hour(editCheckOut24) : 'Pending punch'}
                    </span>
                  </div>

                  <input
                    type="time"
                    value={editCheckOut24}
                    onChange={(e) => setEditCheckOut24(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-white border border-amber-300 font-mono text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer"
                  />

                  {/* Quick Preset Buttons for Check Out */}
                  <div className="flex items-center gap-1 pt-0.5 flex-wrap">
                    <span className="text-[9px] font-semibold text-amber-600 mr-1">Presets:</span>
                    {getShopShiftConfig(selectedRecord?.date || selectedRecord?.rawDate).quickCheckOutPresets.map((p) => (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => setEditCheckOut24(p.val)}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-colors cursor-pointer ${
                          editCheckOut24 === p.val
                            ? 'bg-amber-600 text-white'
                            : 'bg-amber-100/70 text-amber-700 hover:bg-amber-200'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setEditCheckOut24('')}
                      className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer ml-auto"
                      title="Clear Checkout"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {/* Live Working Hours Calculation Preview */}
                <div className="p-2.5 rounded-xl bg-pink-50/80 border border-pink-200/70 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FF2D55]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Calculated Working Hours</span>
                  </div>
                  <span className="text-xs font-black text-[#FF2D55] font-mono">
                    {previewCalculation.workingHours}
                  </span>
                </div>

                {/* Edit Mode Actions */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingTime(false);
                      setEditError(null);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveTimeChanges}
                    disabled={isSaving}
                    className="flex-2 py-2.5 rounded-xl bg-gradient-to-r from-[#FF2D55] to-[#FF4E7E] text-white text-xs font-black shadow-[0_4px_12px_rgba(255,45,85,0.3)] hover:opacity-95 active:scale-98 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Changes</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              /* =================================================== */
              /* REGULAR VIEW MODE                                   */
              /* =================================================== */
              <>
                {/* Status & Summary */}
                <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
                  <span className="text-xs font-bold text-slate-600">Attendance Status</span>
                  {getStatusBadge(selectedRecord.status)}
                </div>

                {/* Punch Timestamps Breakdown */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-100 flex flex-col gap-1">
                    <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      <span>Check In Time</span>
                    </div>
                    <span className="text-[13px] font-black text-[#0F172A] font-mono">
                      {selectedRecord.checkIn}
                    </span>
                    <span className="text-[9px] font-medium text-emerald-600">
                      Punch Recorded
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-amber-50/60 border border-amber-100 flex flex-col gap-1">
                    <div className="flex items-center gap-1 text-[10px] font-bold text-amber-700">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Check Out Time</span>
                    </div>
                    <span className="text-[13px] font-black text-[#0F172A] font-mono">
                      {selectedRecord.checkOut}
                    </span>
                    <span className="text-[9px] font-medium text-amber-600">
                      {selectedRecord.checkOut !== '--' ? 'Shift Completed' : 'Pending punch'}
                    </span>
                  </div>
                </div>

                {/* Working Hours & Shift Performance */}
                {(() => {
                  const selShift = getShopShiftConfig(selectedRecord.date || selectedRecord.rawDate);
                  const selProgress = getProgressPercentage(selectedRecord.workingHours, selectedRecord.date || selectedRecord.rawDate);
                  return (
                    <div className="p-3.5 rounded-2xl bg-white border border-slate-100 shadow-2xs flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                          <Clock className="w-4 h-4 text-[#FF2D55]" />
                          <span>Total Worked</span>
                        </div>
                        <span className="text-sm font-black text-[#FF2D55] font-mono">
                          {selectedRecord.workingHours}
                        </span>
                      </div>

                      {/* Progress bar */}
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden mt-1">
                        <div
                          className="h-full bg-gradient-to-r from-[#FF2D55] to-[#FF6482] rounded-full"
                          style={{ width: `${selProgress}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[9.5px] font-semibold text-slate-400">
                        <span>Shop Shift: {selShift.shiftLabel}</span>
                        <span>{selProgress}% of shift</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Primary Action Buttons: Change Time, Delete Log & Close */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingTime(true)}
                      className="flex-1 py-2.5 rounded-xl bg-pink-50 hover:bg-pink-100/90 border border-pink-200 text-[#FF2D55] text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Change Times</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const targetRec = selectedRecord;
                        setSelectedRecord(null);
                        setDeleteConfirmRecord(targetRec);
                      }}
                      className="px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-xs font-black flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs"
                      title="Delete Attendance Entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedRecord(null)}
                    className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer text-center"
                  >
                    Close
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 6. DELETE CONFIRMATION POPUP MODAL                        */}
      {/* ========================================================= */}
      {deleteConfirmRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
          onClick={() => setDeleteConfirmRecord(null)}
        >
          <div
            style={{
              backdropFilter: 'blur(28px)',
              WebkitBackdropFilter: 'blur(28px)',
            }}
            className="w-full max-w-[330px] rounded-[24px] p-5 bg-white/95 border border-white shadow-2xl flex flex-col gap-3 relative.animate-scale-up text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto shadow-2xs">
              <Trash2 className="w-6 h-6" />
            </div>

            <div>
              <h4 className="text-sm font-black text-[#0F172A]">Delete Attendance Record?</h4>
              <p className="text-[11px] font-medium text-slate-500 mt-1 leading-relaxed">
                Are you sure you want to delete the entry for{' '}
                <span className="font-bold text-[#0F172A]">{deleteConfirmRecord.date}</span> ({deleteConfirmRecord.day})?
              </p>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-left text-[10.5px] font-bold text-slate-600 flex justify-between">
              <span>Check In: <span className="text-emerald-600">{deleteConfirmRecord.checkIn}</span></span>
              <span>Check Out: <span className="text-amber-600">{deleteConfirmRecord.checkOut}</span></span>
            </div>

            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirmRecord(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={async () => {
                  if (!deleteConfirmRecord) return;
                  setIsDeleting(true);
                  try {
                    if (deleteConfirmRecord.id) {
                      const docRef = doc(db, 'attendance', deleteConfirmRecord.id);
                      await deleteDoc(docRef);
                    }
                    if (onDeleteRecord) {
                      await onDeleteRecord(deleteConfirmRecord.id);
                    }
                    setDeleteConfirmRecord(null);
                  } catch (err) {
                    console.error('Error deleting attendance log:', err);
                  } finally {
                    setIsDeleting(false);
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-md transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Record</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 7. FULL "VIEW ALL" HISTORY MODAL                          */}
      {/* ========================================================= */}
      {showAllModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-sm animate-fade-in"
          onClick={() => setShowAllModal(false)}
        >
          <div
            style={{
              backdropFilter: 'blur(28px)',
              WebkitBackdropFilter: 'blur(28px)',
            }}
            className="w-full max-w-[390px] max-h-[85vh] rounded-[28px] p-4 bg-white/95 backdrop-blur-2xl border border-white shadow-2xl flex flex-col gap-3 relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#FF2D55] to-[#FF6482] text-white flex items-center justify-center">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-[#0F172A] flex items-center gap-1.5">
                    <span>Daily Logs</span>
                    <span className="text-[#FF2D55] font-extrabold">({MONTH_SHORT_NAMES[selectedMonthIndex]} {selectedYear})</span>
                  </h4>
                  <span className="text-[10px] font-semibold text-slate-400">
                    {modalFilteredLogs.length} records in {MONTH_NAMES[selectedMonthIndex]}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-[#FF2D55] flex items-center justify-center cursor-pointer transition-colors"
                  title="Previous Month"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-[#FF2D55] flex items-center justify-center cursor-pointer transition-colors"
                  title="Next Month"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowAllModal(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by date, day, or status..."
                className="w-full bg-slate-100/80 border border-slate-200/80 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder-slate-400 focus:outline-none focus:border-[#FF2D55] focus:bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {(['All', 'Present', 'Late', 'Leave', 'Absent'] as const).map((filter) => {
                const isSelected = activeFilter === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setActiveFilter(filter)}
                    className={`px-2.5 py-1 rounded-xl text-[10px] font-black whitespace-nowrap transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-[#FF2D55] text-white border-[#FF2D55] shadow-xs'
                        : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    {filter}
                  </button>
                );
              })}
            </div>

            {/* Scrollable Logs Container */}
            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1 max-h-[50vh]">
              {modalFilteredLogs.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-slate-400">
                  No matching attendance logs found.
                </div>
              ) : (
                modalFilteredLogs.map((record, idx) => (
                  <div
                    key={`${(record as any)._docId || record.id || 'att-modal'}-${idx}`}
                    className="p-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-100/90 border border-slate-200/60 flex items-center justify-between gap-2 transition-colors relative"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex flex-col items-center justify-center text-[#FF2D55] leading-none shrink-0">
                        <span className="text-[7.5px] font-black uppercase text-slate-400">
                          {record.day.slice(0, 3)}
                        </span>
                        <span className="text-[11px] font-black text-[#0F172A]">
                          {record.date.split(' ')[0] || record.date}
                        </span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11px] font-black text-[#0F172A]">
                          {record.date} ({record.day})
                        </span>
                        <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-slate-500">
                          <span className="text-emerald-600">In: {record.checkIn}</span>
                          <span>•</span>
                          <span className="text-amber-600">Out: {record.checkOut}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 relative">
                      <div className="flex flex-col items-end">
                        {getStatusBadge(record.status)}
                        <span className="text-[9px] font-mono font-bold text-slate-500 mt-0.5">
                          {record.workingHours}
                        </span>
                      </div>

                      {/* 3 Dots Option Menu Button inside Modal List */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuRecordId(activeMenuRecordId === record.id ? null : record.id);
                        }}
                        className="w-7 h-7 rounded-lg bg-pink-50 hover:bg-pink-100 text-[#FF2D55] flex items-center justify-center transition-all cursor-pointer shadow-2xs border border-pink-200/60 active:scale-95"
                        title="Options (Edit/Delete)"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {/* Popup Menu inside Modal List */}
                      {activeMenuRecordId === record.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            backdropFilter: 'blur(24px)',
                            WebkitBackdropFilter: 'blur(24px)',
                          }}
                          className="absolute right-0 top-full mt-1 z-50 w-36 p-1.5 rounded-2xl bg-white/95 backdrop-blur-2xl border border-white shadow-[0_12px_32px_rgba(255,45,85,0.22),0_4px_12px_rgba(0,0,0,0.08)] flex flex-col gap-1 animate-fade-in"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMenuRecordId(null);
                              setSelectedRecord(record);
                              setIsEditingTime(true);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl hover:bg-pink-50 text-[#0F172A] hover:text-[#FF2D55] text-[11px] font-bold flex items-center gap-2 transition-colors cursor-pointer text-left"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#FF2D55]" />
                            <span>Edit Log</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMenuRecordId(null);
                              setDeleteConfirmRecord(record);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl hover:bg-rose-50 text-rose-600 text-[11px] font-bold flex items-center gap-2 transition-colors cursor-pointer text-left"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                            <span>Delete Log</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

