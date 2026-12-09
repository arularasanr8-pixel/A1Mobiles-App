import React, { useState, useMemo, useCallback } from 'react';
import { doc, deleteDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { AppTopBar } from './AppTopBar';
import { AttendanceSummaryCards, AttendanceMetricItem } from './AttendanceSummaryCards';
import { AttendanceCalendarCard } from './AttendanceCalendarCard';
import { DailyLogCard, DailyLogRecord } from './DailyLogCard';
import { timeStringToMinutes } from '../utils/attendanceUtils';
import { useRealtimeData } from '../context/RealtimeDataContext';
import { AttendanceReportsPage } from './AttendanceReportsPage';
import AdminAttendanceDashboardPage from './AdminAttendanceDashboardPage';
import { isAdminRole, toLocalIsoDate } from '../utils/adminAttendanceHelpers';
import {
  submitStaffLeaveRequest,
  cancelStaffLeaveRequest,
} from '../services/attendanceApprovalService';

interface AttendanceDashboardPageProps {
  currentUser?: any;
  onBack?: () => void;
  onNavigate?: (tab: string) => void;
  unreadNotificationsCount?: number;
  attendanceRecords?: any[];
}

// Helper to format date string into "02 Sep 2026"
const formatDisplayDate = (dateVal?: any): string => {
  if (!dateVal) return '--';
  if (typeof dateVal === 'string' && /^\d{2}\s+[A-Za-z]{3}\s+\d{4}$/.test(dateVal.trim())) {
    return dateVal.trim();
  }
  try {
    let d: Date;
    if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) {
      const [y, m, day] = dateVal.trim().split('-').map(Number);
      d = new Date(y, m - 1, day);
    } else if (dateVal?.toDate && typeof dateVal.toDate === 'function') {
      d = dateVal.toDate();
    } else if (dateVal?.seconds) {
      d = new Date(dateVal.seconds * 1000);
    } else {
      d = new Date(dateVal);
    }
    if (isNaN(d.getTime())) return String(dateVal);
    const day = String(d.getDate()).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return String(dateVal);
  }
};

// Helper to format day name into "Wed"
const formatDisplayDay = (dateVal?: any): string => {
  if (!dateVal) return '';
  try {
    let d: Date;
    if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) {
      const [y, m, day] = dateVal.trim().split('-').map(Number);
      d = new Date(y, m - 1, day);
    } else if (dateVal?.toDate && typeof dateVal.toDate === 'function') {
      d = dateVal.toDate();
    } else if (dateVal?.seconds) {
      d = new Date(dateVal.seconds * 1000);
    } else {
      d = new Date(dateVal);
    }
    if (isNaN(d.getTime())) return '';
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[d.getDay()];
  } catch {
    return '';
  }
};

// Helper to calculate working duration text e.g. "09h 09m" or "Currently Working"
const calculateWorkingHoursText = (record: any): string => {
  if (!record) return '--';
  if (record.status === 'Leave') return '0h 00m';

  const checkIn = record.checkInTime || record.checkIn;
  const checkOut = record.checkOutTime || record.checkOut;
  const hasCheckOut = Boolean(
    checkOut &&
    checkOut !== 'N/A' &&
    checkOut !== '--' &&
    checkOut !== '--:--' &&
    checkOut !== '--:-- --' &&
    checkOut !== 'Missing'
  );

  if (!hasCheckOut) {
    if (checkIn && checkIn !== 'N/A' && checkIn !== '--') {
      return 'Currently Working';
    }
    return '--';
  }

  if (record.workingHours && record.workingHours !== 'Currently Working' && record.workingHours !== '0h 00m') {
    return record.workingHours;
  }

  // Parse time strings or timestamps
  if (record.checkInTimestamp && record.checkOutTimestamp && record.checkOutTimestamp > record.checkInTimestamp) {
    const diffMs = record.checkOutTimestamp - record.checkInTimestamp;
    const diffMins = Math.floor(diffMs / 60000);
    const hrs = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
  }

  // Fallback to parse time strings like "09:32 AM" and "06:41 PM"
  try {
    const parseMins = (tStr: string): number | null => {
      const match = tStr.trim().match(/^(\d{1,2}):(\d{2})(?:\s*([APap][Mm]))?$/);
      if (!match) return null;
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      const ampm = match[3]?.toUpperCase();
      if (ampm === 'PM' && h < 12) h += 12;
      if (ampm === 'AM' && h === 12) h = 0;
      return h * 60 + m;
    };
    const inM = parseMins(checkIn);
    const outM = parseMins(checkOut);
    if (inM !== null && outM !== null) {
      let diff = outM - inM;
      if (diff < 0) diff += 24 * 60;
      const hrs = Math.floor(diff / 60);
      const mins = diff % 60;
      return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
    }
  } catch {
    // fallback
  }

  return record.durationMins ? `${Math.floor(record.durationMins / 60)}h ${record.durationMins % 60}m` : '12h 00m';
};

export default function AttendanceDashboardPage(props: AttendanceDashboardPageProps) {
  if (isAdminRole(props.currentUser)) {
    return <AdminAttendanceDashboardPage {...props} />;
  }
  return <StaffAttendanceDashboardPage {...props} />;
}

function StaffAttendanceDashboardPage({
  currentUser,
  onBack,
  onNavigate,
  unreadNotificationsCount = 1,
  attendanceRecords: parentRecords,
}: AttendanceDashboardPageProps) {
  const { attendanceRecords: rtAttendanceRecords, leaveRequests, syncError } = useRealtimeData();
  const liveRecords = rtAttendanceRecords.length > 0 ? rtAttendanceRecords : (parentRecords || []);

  // Staff Leave Request UI state
  const [isLeaveFormOpen, setIsLeaveFormOpen] = useState<boolean>(false);
  const [leaveDateInput, setLeaveDateInput] = useState<string>(() => toLocalIsoDate(new Date()));
  const [leaveTypeInput, setLeaveTypeInput] = useState<string>('Casual Leave');
  const [leaveReasonInput, setLeaveReasonInput] = useState<string>('');
  const [isSendingLeave, setIsSendingLeave] = useState<boolean>(false);
  const [cancellingLeaveId, setCancellingLeaveId] = useState<string | null>(null);
  const [leaveFeedback, setLeaveFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const myLeaveRequests = useMemo(() => {
    return (leaveRequests || []).filter(
      (r) => r.requestType === 'leave' || !r.requestType || r.requestedStatus === 'Leave'
    );
  }, [leaveRequests]);

  const handleSubmitStaffLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !leaveDateInput) return;
    setIsSendingLeave(true);
    setLeaveFeedback(null);
    try {
      await submitStaffLeaveRequest({
        currentUser,
        date: leaveDateInput,
        leaveType: leaveTypeInput,
        reason: leaveReasonInput.trim() || 'Personal Leave',
      });
      setIsLeaveFormOpen(false);
      setLeaveReasonInput('');
      setLeaveFeedback({ type: 'success', msg: 'Leave request sent to Admin for approval!' });
      window.setTimeout(() => setLeaveFeedback(null), 3500);
    } catch (err: any) {
      setLeaveFeedback({
        type: 'error',
        msg: err?.message || 'Could not send leave request.',
      });
    } finally {
      setIsSendingLeave(false);
    }
  };

  const handleCancelPendingLeave = async (reqId: string) => {
    if (cancellingLeaveId) return;
    setCancellingLeaveId(reqId);
    try {
      await cancelStaffLeaveRequest(reqId);
      setLeaveFeedback({ type: 'success', msg: 'Pending leave request cancelled.' });
      window.setTimeout(() => setLeaveFeedback(null), 2800);
    } catch (err: any) {
      setLeaveFeedback({ type: 'error', msg: 'Could not cancel request.' });
    } finally {
      setCancellingLeaveId(null);
    }
  };

  // Current active calendar/overview month filter (defaults to current actual month)
  const now = new Date();
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number>(() => now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(() => now.getFullYear());
  const [isAttendanceReportsOpen, setIsAttendanceReportsOpen] = useState<boolean>(false);

  const monthsList = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const shortMonths = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  // List of available months to select from (last 12 months)
  const availableMonths = useMemo(() => {
    const list: { monthIndex: number; year: number; label: string }[] = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mIdx = d.getMonth();
      const yr = d.getFullYear();
      list.push({
        monthIndex: mIdx,
        year: yr,
        label: `${monthsList[mIdx]} ${yr}`,
      });
    }
    return list;
  }, []);

  // Format month prefix for matching record dates "YYYY-MM"
  const selectedYearMonthPrefix = useMemo(() => {
    const mStr = String(selectedMonthIndex + 1).padStart(2, '0');
    return `${selectedYear}-${mStr}`;
  }, [selectedYear, selectedMonthIndex]);

  // Attendance records synced live from centralized RealtimeDataContext

  // User identifiers to match employee attendance records
  const userIdentifiers = useMemo(() => {
    return Array.from(
      new Set([
        (currentUser?.staffId || '').toUpperCase().trim(),
        (currentUser?.id || '').toUpperCase().trim(),
        (((currentUser as any)?.uid) || '').toUpperCase().trim(),
        (currentUser?.email ? currentUser.email.split('@')[0] : '').toUpperCase().trim(),
        (currentUser?.mobile || '').trim(),
        (currentUser?.name || '').toUpperCase().trim()
      ])
    ).filter(Boolean);
  }, [currentUser]);

  // Filter records belonging to current employee
  const myRecords = useMemo(() => {
    const list = liveRecords.filter((r) => {
      const recId = (r.id || '').toUpperCase().trim();
      const recEmpId = (r.employeeId || '').toUpperCase().trim();
      const recStaffId = (r.staffId || '').toUpperCase().trim();
      const recUserId = (r.userId || '').toUpperCase().trim();
      const recEmpName = (r.employeeName || '').toUpperCase().trim();

      return userIdentifiers.some((tok) =>
        tok && (
          recId.startsWith(`${tok}_`) ||
          recEmpId === tok ||
          recStaffId === tok ||
          recUserId === tok ||
          (tok.length > 2 && recEmpName === tok)
        )
      );
    });

    // If staff has matching records, use them. If admin and no user records matched, default to liveRecords
    if (list.length === 0 && currentUser?.role === 'admin') {
      return liveRecords;
    }
    return list;
  }, [liveRecords, userIdentifiers, currentUser?.role]);

  // Helper to test if a record belongs strictly to the selected month & year
  const isRecordInSelectedMonth = useCallback((record: any): boolean => {
    if (!record) return false;
    const rawVal = record.date || record.createdAt || record.timestamp;
    if (!rawVal) return false;

    // 1. If it's a Firestore Timestamp or object with seconds / toDate
    if (rawVal?.toDate && typeof rawVal.toDate === 'function') {
      try {
        const d = rawVal.toDate();
        return d.getMonth() === selectedMonthIndex && d.getFullYear() === selectedYear;
      } catch {
        // continue
      }
    }
    if (typeof rawVal === 'object' && typeof rawVal.seconds === 'number') {
      try {
        const d = new Date(rawVal.seconds * 1000);
        return d.getMonth() === selectedMonthIndex && d.getFullYear() === selectedYear;
      } catch {
        // continue
      }
    }

    const str = String(rawVal).trim();

    // 2. ISO "YYYY-MM-DD" or "YYYY-MM"
    const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})/);
    if (isoMatch) {
      const yr = parseInt(isoMatch[1], 10);
      const mIdx = parseInt(isoMatch[2], 10) - 1;
      return yr === selectedYear && mIdx === selectedMonthIndex;
    }

    // 3. Indian format "DD-MM-YYYY" or "DD/MM/YYYY"
    const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      const yr = parseInt(dmyMatch[3], 10);
      const mIdx = parseInt(dmyMatch[2], 10) - 1;
      return yr === selectedYear && mIdx === selectedMonthIndex;
    }

    // 4. "09 Oct 2026" or "9 October 2026"
    const currentMonthWord = shortMonths[selectedMonthIndex].toLowerCase();
    const fullMonthWord = monthsList[selectedMonthIndex].toLowerCase();
    const strLower = str.toLowerCase();
    const yearStr = String(selectedYear);

    if (
      (strLower.includes(currentMonthWord) || strLower.includes(fullMonthWord)) &&
      strLower.includes(yearStr)
    ) {
      return true;
    }

    // 5. JavaScript Date parsing fallback
    try {
      const d = new Date(str);
      if (!isNaN(d.getTime())) {
        return d.getMonth() === selectedMonthIndex && d.getFullYear() === selectedYear;
      }
    } catch {
      // ignore
    }

    return false;
  }, [selectedMonthIndex, selectedYear, shortMonths, monthsList]);

  // Calculate summary metrics for the selected month (Current month by default e.g. October)
  const summaryMetrics: AttendanceMetricItem[] = useMemo(() => {
    const targetPool = myRecords.length > 0 ? myRecords : liveRecords;
    // Filter strictly to the selected month! Previous months' data are excluded unless chosen by user.
    const monthRecords = targetPool.filter((r) => isRecordInSelectedMonth(r));

    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;
    let leaveCount = 0;

    monthRecords.forEach((r) => {
      const st = String(r.status || '').trim().toLowerCase();
      const rawIn = r.checkInTime || r.checkIn;
      const hasValidCheckIn = Boolean(
        rawIn &&
        rawIn !== '--' &&
        rawIn !== 'N/A' &&
        rawIn !== '--:--' &&
        rawIn !== '--:-- --' &&
        rawIn !== 'Missing'
      );

      if (st === 'leave' || r.isLeave === true) {
        leaveCount++;
      } else if (st === 'absent' || r.isAbsent === true) {
        absentCount++;
      } else if (hasValidCheckIn) {
        const inMins = timeStringToMinutes(rawIn);
        // 09:05 AM cutoff: <= 545 is Present, > 545 is Late
        const isLate = (inMins !== null && inMins > 545) || st === 'late' || r.isLate === true;
        if (isLate) {
          lateCount++;
        } else {
          presentCount++;
        }
      } else if (st === 'late' || r.isLate === true) {
        lateCount++;
      } else if (st === 'present' || st === 'working' || st === 'completed') {
        presentCount++;
      } else {
        absentCount++;
      }
    });

    // Check if today belongs to this selected month, and if past 12:00 PM without check-in, include in absentCount
    const isCurrentActualMonth = selectedMonthIndex === now.getMonth() && selectedYear === now.getFullYear();
    if (isCurrentActualMonth && now.getHours() >= 12) {
      const todayDateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const hasTodayRec = monthRecords.some((r) => r.date === todayDateStr || (r.id && r.id.endsWith(`_${todayDateStr}`)));
      if (!hasTodayRec) {
        absentCount++;
      }
    }

    return [
      {
        id: 'present',
        title: 'PRESENT',
        value: presentCount,
        changeText: `${presentCount} Days`,
        changeType: presentCount > 0 ? 'up' : 'neutral',
        accentColor: '#16A34A',
        bgColor: '#ECFDF5',
        borderColor: '#A7F3D0',
        iconType: 'present',
      },
      {
        id: 'absent',
        title: 'ABSENT',
        value: absentCount,
        changeText: `${absentCount} Days`,
        changeType: absentCount > 0 ? 'down' : 'neutral',
        accentColor: '#EA580C',
        bgColor: '#FFF7ED',
        borderColor: '#FFEDD5',
        iconType: 'absent',
      },
      {
        id: 'late',
        title: 'LATE',
        value: lateCount,
        changeText: `${lateCount} Days`,
        changeType: lateCount > 0 ? 'down' : 'neutral',
        accentColor: '#8B5CF6',
        bgColor: '#F5F3FF',
        borderColor: '#DDD6FE',
        iconType: 'late',
      },
      {
        id: 'leave',
        title: 'LEAVE',
        value: leaveCount,
        changeText: `${leaveCount} Days`,
        changeType: 'neutral',
        accentColor: '#EC4899',
        bgColor: '#FDF2F8',
        borderColor: '#FBCFE8',
        iconType: 'leave',
      },
    ];
  }, [myRecords, liveRecords, isRecordInSelectedMonth]);

  // Map employee's records to DailyLogRecord array
  const dailyLogs: DailyLogRecord[] = useMemo(() => {
    return myRecords.map((r) => {
      const checkIn = r.checkInTime || r.checkIn || '--';
      const checkOut = r.checkOutTime || r.checkOut || '--';
      const isLeave = r.status === 'Leave';
      const hasCheckOut = Boolean(
        checkOut &&
        checkOut !== 'N/A' &&
        checkOut !== '--' &&
        checkOut !== '--:--' &&
        checkOut !== '--:-- --' &&
        checkOut !== 'Missing'
      );

      const inMins = timeStringToMinutes(checkIn);
      const isLateCheckIn = inMins !== null && inMins > 545; // 09:05 AM threshold

      let statusDisplay: DailyLogRecord['status'] = 'Working';
      if (isLeave) {
        statusDisplay = 'Leave';
      } else if (r.status === 'Absent' || r.isAbsent === true) {
        statusDisplay = 'Absent';
      } else if (r.status === 'Late' || isLateCheckIn || r.isLate === true) {
        statusDisplay = 'Late';
      } else if (r.status === 'Completed' || hasCheckOut) {
        statusDisplay = 'Completed';
      } else if (r.status === 'Working' || (checkIn !== '--' && !hasCheckOut)) {
        statusDisplay = 'Working';
      } else {
        statusDisplay = 'Present';
      }

      const workingHours = calculateWorkingHoursText(r);

      return {
        id: r.id,
        date: formatDisplayDate(r.date),
        day: r.dayName || formatDisplayDay(r.date),
        checkIn: checkIn,
        checkOut: checkOut,
        status: statusDisplay,
        workingHours: workingHours,
        rawDate: r.date,
      };
    });
  }, [myRecords]);

  if (isAttendanceReportsOpen) {
    return (
      <AttendanceReportsPage
        onBack={() => setIsAttendanceReportsOpen(false)}
        currentUser={currentUser}
        attendanceRecords={liveRecords}
      />
    );
  }

  return (
    <div
      id="attendance-dashboard-view"
      className="min-h-screen w-full text-[#0F172A] font-sans antialiased py-3 sm:py-4 px-2 sm:px-3 select-none overflow-y-auto app-unified-bg bg-[#FFF0F5] flex flex-col items-center"
    >
      <div className="w-full max-w-[400px] mx-auto space-y-4 pt-2 px-1 sm:px-0 flex flex-col items-center">
        {/* ========================================================= */}
        {/* 1. TOP APP BAR (MATCHES HOME/SALES/SERVICE DASHBOARD)    */}
        {/* ========================================================= */}
        <AppTopBar
          title="Attendance Dashboard"
          currentUser={currentUser}
          unreadCount={unreadNotificationsCount}
          onNavigate={(tab) => {
            if (tab === 'menu') {
              onNavigate?.('menu');
            } else if (tab === 'notifications') {
              onNavigate?.('notifications');
            } else if (tab === 'profile') {
              onNavigate?.('profile');
            } else if (onBack) {
              onBack();
            }
          }}
        />

        {/* Sync Error Notice if any */}
        {syncError && (
          <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-[#E30613] text-[11px] font-bold text-center">
            {syncError}
          </div>
        )}

        {/* ========================================================= */}
        {/* 2. 4 ATTENDANCE SUMMARY CARDS (LIVE REAL-TIME COUNTS)     */}
        {/* ========================================================= */}
        <AttendanceSummaryCards
          metrics={summaryMetrics}
          selectedMonthName={monthsList[selectedMonthIndex]}
          selectedMonthIndex={selectedMonthIndex}
          selectedYear={selectedYear}
          isCurrentMonth={selectedMonthIndex === now.getMonth() && selectedYear === now.getFullYear()}
          currentMonthName={monthsList[now.getMonth()]}
          currentYear={now.getFullYear()}
          availableMonths={availableMonths}
          onSelectMonthYear={(mIdx, yr) => {
            setSelectedMonthIndex(mIdx);
            setSelectedYear(yr);
          }}
          onResetToCurrentMonth={() => {
            setSelectedMonthIndex(now.getMonth());
            setSelectedYear(now.getFullYear());
          }}
          onCardMenuClick={(id) => {
            console.log('Card menu clicked:', id);
          }}
        />

        {/* ATTENDANCE REPORTS Button Card (Red & Pink Liquid Glassmorphism) */}
        <button
          id="attendance-dashboard-reports-btn"
          type="button"
          onClick={() => setIsAttendanceReportsOpen(true)}
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="w-full rounded-[18px] p-3 bg-gradient-to-r from-[#FF1A75]/15 via-white/75 to-[#E30613]/15 border border-white/85 shadow-[0_8px_28px_rgba(255,45,85,0.18),0_2px_6px_rgba(0,0,0,0.03),inset_0_1px_2px_rgba(255,255,255,0.9)] flex items-center justify-between cursor-pointer active:scale-[0.98] hover:brightness-[1.02] transition-all duration-200 group text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-[#F41F4E] via-[#E30613] to-[#C90822] border border-white/80 shadow-[0_4px_14px_rgba(227,6,19,0.32)] flex items-center justify-center text-white shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-5 h-5"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="3" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
                <path d="M8 14h.01" />
                <path d="M12 14h.01" />
                <path d="M16 14h.01" />
                <path d="M8 18h.01" />
                <path d="M12 18h.01" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[13.5px] font-black text-[#99081B] tracking-tight leading-none">
                  ATTENDANCE REPORTS
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-100/90 border border-rose-200 text-[8.5px] font-extrabold text-[#E30613] uppercase tracking-wider">
                  Live Sync
                </span>
              </div>
              <p className="text-[10.5px] font-semibold text-slate-600 mt-1 leading-tight truncate">
                Daily, Monthly, Staff &amp; Branch Attendance • PDF &amp; Excel
              </p>
            </div>
          </div>

          <div className="w-8 h-8 rounded-full bg-gradient-to-r from-[#F41F4E] to-[#E30613] text-white shadow-[0_3px_10px_rgba(227,6,19,0.28)] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-4 h-4"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </div>
        </button>

        {/* ========================================================= */}
        {/* 2B. MY LEAVE REQUESTS & ADMIN APPROVAL STATUS             */}
        {/* ========================================================= */}
        <div
          style={{
            backdropFilter: 'blur(22px)',
            WebkitBackdropFilter: 'blur(22px)',
          }}
          className="w-full rounded-[22px] p-3.5 bg-white/75 border border-white/95 shadow-[0_10px_28px_rgba(255,45,85,0.10),inset_0_1px_1px_rgba(255,255,255,0.95)] space-y-2.5 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[13px] font-black text-[#0F172A] tracking-tight leading-tight">
                Leave Requests
              </h3>
              <p className="text-[10px] font-semibold text-slate-500 mt-0.5">
                Admin approval required to confirm leave
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setLeaveDateInput(toLocalIsoDate(new Date()));
                setIsLeaveFormOpen((prev) => !prev);
              }}
              className="h-8 px-3 rounded-[12px] bg-gradient-to-r from-[#FF2D55] to-[#E11D48] text-white text-[10.5px] font-black shadow-[0_5px_14px_rgba(225,29,72,0.28)] cursor-pointer active:scale-95 transition-all shrink-0"
            >
              {isLeaveFormOpen ? 'Close' : '+ Request Leave'}
            </button>
          </div>

          {leaveFeedback && (
            <div
              className={`px-3 py-2 rounded-xl text-[11px] font-bold border ${
                leaveFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-[#E11D48]'
              }`}
            >
              {leaveFeedback.msg}
            </div>
          )}

          {isLeaveFormOpen && (
            <form
              onSubmit={handleSubmitStaffLeave}
              className="rounded-[16px] p-3 bg-rose-50/55 border border-rose-100 space-y-2.5"
            >
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[9.5px] font-extrabold text-slate-600 uppercase mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={leaveDateInput}
                    onChange={(e) => setLeaveDateInput(e.target.value)}
                    required
                    className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-[11.5px] font-bold font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-rose-200"
                  />
                </div>
                <div>
                  <label className="block text-[9.5px] font-extrabold text-slate-600 uppercase mb-1">
                    Leave Type
                  </label>
                  <select
                    value={leaveTypeInput}
                    onChange={(e) => setLeaveTypeInput(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl bg-white border border-slate-200 text-[11.5px] font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-rose-200"
                  >
                    <option value="Casual Leave">Casual Leave</option>
                    <option value="Sick Leave">Sick Leave</option>
                    <option value="Emergency Leave">Emergency Leave</option>
                    <option value="Personal Leave">Personal Leave</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[9.5px] font-extrabold text-slate-600 uppercase mb-1">
                  Reason (Optional)
                </label>
                <input
                  type="text"
                  value={leaveReasonInput}
                  onChange={(e) => setLeaveReasonInput(e.target.value)}
                  maxLength={200}
                  placeholder="Reason for leave..."
                  className="w-full h-9 px-3 rounded-xl bg-white border border-slate-200 text-[11.5px] font-semibold text-[#0F172A] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-200"
                />
              </div>
              <button
                type="submit"
                disabled={isSendingLeave}
                className="w-full h-9 rounded-xl bg-gradient-to-r from-[#FF2D55] to-[#E11D48] text-white text-[11.5px] font-black shadow-sm cursor-pointer active:scale-[0.98] transition-all disabled:opacity-60"
              >
                {isSendingLeave ? 'Sending to Admin...' : 'Send Leave Request to Admin'}
              </button>
            </form>
          )}

          {myLeaveRequests.length === 0 ? (
            <div className="rounded-xl bg-slate-50/80 border border-slate-100 py-3 px-3 text-center text-[10.5px] font-semibold text-slate-400">
              No leave requests submitted yet.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-0.5">
              {myLeaveRequests.slice(0, 6).map((req) => {
                const stLower = String(req.status || 'Pending').toLowerCase();
                const isPending = stLower === 'pending';
                const isApproved = stLower === 'approved';
                return (
                  <div
                    key={req.id}
                    className="rounded-[14px] px-3 py-2 bg-white/90 border border-slate-100 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11.5px] font-extrabold text-[#0F172A]">
                          {req.leaveType || 'Casual Leave'}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-slate-500">
                          {formatDisplayDate(req.date)}
                        </span>
                      </div>
                      <p className="text-[10px] font-medium text-slate-500 truncate mt-0.5">
                        {req.reason || req.leaveReason || 'Personal Leave'}
                        {req.reviewedByName && !isPending ? ` · by ${req.reviewedByName}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                          isApproved
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : isPending
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-rose-50 text-[#E11D48] border-rose-200'
                        }`}
                      >
                        {isApproved ? 'Approved' : isPending ? 'Pending' : 'Declined'}
                      </span>
                      {isPending && (
                        <button
                          type="button"
                          disabled={cancellingLeaveId === req.id}
                          onClick={() => handleCancelPendingLeave(req.id)}
                          className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-[#E11D48] text-[9px] font-bold cursor-pointer transition-colors disabled:opacity-50"
                          title="Cancel pending request"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ========================================================= */}
        {/* 3. ATTENDANCE CALENDAR CARD (DYNAMIC MONTH & RECORDS)     */}
        {/* ========================================================= */}
        <AttendanceCalendarCard
          records={myRecords}
          currentUser={currentUser}
          selectedMonth={shortMonths[selectedMonthIndex]}
          selectedYear={selectedYear}
          onMonthChange={(mIdx, yr) => {
            setSelectedMonthIndex(mIdx);
            setSelectedYear(yr);
          }}
          onOpenDatePicker={() => {
            console.log('Date Picker triggered');
          }}
          onRecordUpdated={() => {
            // RealtimeDataContext onSnapshot automatically reflects attendance updates
          }}
        />

        {/* ========================================================= */}
        {/* 4. DAILY LOG CARD (LIVE LOGGED-IN EMPLOYEE ATTENDANCE)    */}
        {/* ========================================================= */}
        <DailyLogCard
          logs={dailyLogs}
          currentUser={currentUser}
          onViewAll={() => {
            console.log('View all daily logs clicked');
          }}
          onSelectRecord={(record) => {
            console.log('Daily log record selected:', record);
          }}
          onUpdateRecord={async (recordId, updatedData) => {
            if (recordId && updatedData) {
              try {
                await updateDoc(doc(db, 'attendance', recordId), updatedData);
              } catch (err) {
                console.error('Error updating attendance record in Firestore:', err);
              }
            }
          }}
          onDeleteRecord={async (recordId) => {
            if (recordId) {
              try {
                await deleteDoc(doc(db, 'attendance', recordId));
              } catch (err) {
                console.error('Error deleting document from Firestore:', err);
              }
            }
          }}
        />
      </div>

      {/* Bottom clearance spacing for the global bottom navigation bar */}
      <div className="w-full h-24 pb-8" />
    </div>
  );
}

