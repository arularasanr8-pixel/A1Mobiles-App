import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  Zap,
  Store,
  Users,
  Search,
  CheckCircle2,
  XCircle,
  BarChart2,
  Clock,
  LogOut,
  BarChart3,
  List,
  ChevronLeft,
  ChevronRight,
  Check,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { UserProfile } from '../App';
import {
  useRealtimeData,
  normalizeCanonicalBranch,
  canonicalizeStaffId,
} from '../context/RealtimeDataContext';
import {
  timeStringToMinutes,
  LATE_THRESHOLD_MINUTES,
  ABSENT_THRESHOLD_MINUTES,
  getShopShiftConfig,
} from '../utils/attendanceUtils';
import { getCanonicalStaffKey } from '../utils/serviceLifecycle';
import {
  getStaffCutout,
  StaffDirectoryRecord,
} from './settings/SettingsSubpageShell';
import { SyncStatusBadge } from './SyncStatusBadge';

const logoUrl = '/logo.png';

export type AttendanceReportPeriodMode = 'Daily' | 'Custom' | 'Monthly' | 'Yearly';
export type AttendanceQuickFilterMode = 'Today' | 'Yesterday' | 'This Week' | 'This Month' | null;
export type AttendanceDetailsTabMode = 'list' | 'staff' | 'branch' | 'summary';
export type CanonicalAttendanceStatus =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Half Day'
  | 'Leave';

interface AttendanceReportsPageProps {
  onBack: () => void;
  currentUser?: UserProfile | null;
  initialBranch?: 'all' | 'main_branch' | 'branch_2' | string;
  attendanceRecords?: any[];
  setStatusMessage?: (msg: string | null) => void;
}

interface NormalizedAttendanceRow {
  id: string;
  isoDate: string; // YYYY-MM-DD
  displayDate: string; // DD MMM YYYY
  staffKey: string;
  staffId: string;
  staffName: string;
  profileImage: string;
  branchId: 'main_branch' | 'branch_2';
  branchLabel: 'Koliyanur' | 'Valavanur';
  checkInDisplay: string;
  checkOutDisplay: string;
  workHrsColon: string; // e.g. "10:00" or "00:00"
  workHrsText: string; // e.g. "10h 00m"
  durationMins: number;
  status: CanonicalAttendanceStatus;
  isPresent: boolean; // true for Present, Late, Half Day
  isAbsent: boolean;
  isOnTime: boolean;
  isLateIn: boolean;
  isEarlyOut: boolean;
  isHalfDay: boolean;
  isLeave: boolean;
}

// Helper: Extract YYYY-MM-DD from any attendance record date field
function extractAttendanceIsoDate(rec: any): string {
  if (!rec) return '';

  // 1. Check ID suffix like "STF001_2026-11-28"
  const rawId = String(rec.id || '').trim();
  const idMatch = rawId.match(/(\d{4}-\d{2}-\d{2})$/);
  if (idMatch) return idMatch[1];

  const rawDate = rec.date || rec.attendanceDate || rec.createdAt || rec.timestamp;
  if (!rawDate) return '';

  if (typeof rawDate === 'object') {
    if (typeof rawDate.toDate === 'function') {
      try {
        const d = rawDate.toDate();
        if (!isNaN(d.getTime())) return d.toLocaleDateString('en-CA');
      } catch {
        // ignore
      }
    }
    if (typeof rawDate.seconds === 'number') {
      const d = new Date(rawDate.seconds * 1000);
      if (!isNaN(d.getTime())) return d.toLocaleDateString('en-CA');
    }
  }

  const str = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    const day = String(parseInt(dmy[1], 10)).padStart(2, '0');
    const month = String(parseInt(dmy[2], 10)).padStart(2, '0');
    const yr = dmy[3];
    return `${yr}-${month}-${day}`;
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('en-CA');
  }
  return '';
}

// Helper: Format YYYY-MM-DD -> "28 Nov 2026"
function formatDisplayDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '-';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1);
  if (isNaN(dateObj.getTime())) return isoDate;
  const day = String(d).padStart(2, '0');
  const monthShort = dateObj.toLocaleDateString('en-US', { month: 'short' });
  return `${day} ${monthShort} ${y}`;
}

// Helper: Format YYYY-MM-DD -> "28 Nov"
function formatShortDayMonth(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1);
  if (isNaN(dateObj.getTime())) return isoDate;
  const day = String(d).padStart(2, '0');
  const monthShort = dateObj.toLocaleDateString('en-US', { month: 'short' });
  return `${day} ${monthShort}`;
}

// Helper: Load /logo.png as Data URL for jsPDF
function loadImageAsDataUrl(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 120;
          canvas.height = img.naturalHeight || 120;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

// Helper: Normalize display name (e.g. Logesh -> Lokesh to match reference UI)
function formatStaffDisplayName(staff: StaffDirectoryRecord): string {
  const lower = (staff.name || '').trim().toLowerCase();
  if (lower === 'logesh' || lower === 'lokesh') return 'Lokesh';
  if (lower === 'dinesh' || lower === 'dhinesh') return 'Dhinesh';
  if (lower === 'arul') return 'Arul';
  if (lower === 'krishna') return 'Krishna';
  return staff.name || 'Staff';
}

export const AttendanceReportsPage: React.FC<AttendanceReportsPageProps> = ({
  onBack,
  currentUser,
  initialBranch = 'all',
  attendanceRecords: propRecords,
  setStatusMessage,
}) => {
  const {
    attendanceRecords: rtAttendanceRecords,
    staffDirectory,
    branches,
    shopDetails,
  } = useRealtimeData();

  const rawAttendanceRecords =
    rtAttendanceRecords && rtAttendanceRecords.length > 0
      ? rtAttendanceRecords
      : propRecords || [];

  const isAdmin =
    currentUser?.role === 'admin' ||
    String(currentUser?.id || '').toLowerCase() === 'admin001' ||
    String(currentUser?.staffId || '').toLowerCase() === 'admin001' ||
    String(currentUser?.staffId || '').toLowerCase() === 'adm001';

  // Non-admin staff can only view their authorized branch
  const userLockedBranch = useMemo(() => {
    if (isAdmin) return null;
    return normalizeCanonicalBranch(currentUser?.branch || initialBranch);
  }, [isAdmin, currentUser?.branch, initialBranch]);

  // Eligible Staff Roster (active branch staff sorted STF001, STF002, STF003, STF004)
  const eligibleStaffRoster = useMemo(() => {
    const staffOnly = staffDirectory.filter(
      (s) => s.role !== 'admin' && s.status !== false
    );
    const list = staffOnly.length > 0 ? staffOnly : staffDirectory;
    return [...list].sort((a, b) =>
      canonicalizeStaffId(a.staffId).localeCompare(canonicalizeStaffId(b.staffId))
    );
  }, [staffDirectory]);

  // Index raw attendance records by `${staffKey}_${isoDate}` (deduplicating multiple writes per day)
  const deduplicatedRecordMap = useMemo(() => {
    const map = new Map<string, any>();

    rawAttendanceRecords.forEach((r) => {
      if (!r) return;
      const isoDate = extractAttendanceIsoDate(r);
      if (!isoDate) return;

      // Identify staff member
      const rawCandidates = [
        r.staffId,
        r.employeeId,
        r.userId,
        r.employeeName,
        r.staffName,
        r.name,
        typeof r.id === 'string' ? r.id.split('_')[0] : '',
      ];

      let staffKey = '';
      for (const c of rawCandidates) {
        const k = getCanonicalStaffKey(c);
        if (k) {
          staffKey = k;
          break;
        }
      }

      if (!staffKey) {
        const matched = eligibleStaffRoster.find((st) =>
          rawCandidates.some(
            (c) =>
              c &&
              ( canonicalizeStaffId(String(c)) === canonicalizeStaffId(st.staffId) ||
                String(c).toLowerCase().trim() === st.name.toLowerCase().trim() )
          )
        );
        if (matched) {
          staffKey =
            getCanonicalStaffKey(matched.name) ||
            getCanonicalStaffKey(matched.staffId) ||
            matched.staffId.toLowerCase();
        }
      }

      if (!staffKey) return;

      const compositeKey = `${staffKey}_${isoDate}`;
      const existing = map.get(compositeKey);
      if (!existing) {
        map.set(compositeKey, r);
      } else {
        // Prefer record that has checkOutTime or newer updatedAt
        const existingHasOut = Boolean(
          existing.checkOutTime || existing.checkOut
        );
        const currentHasOut = Boolean(r.checkOutTime || r.checkOut);
        if (currentHasOut && !existingHasOut) {
          map.set(compositeKey, r);
        } else {
          const tA = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
          const tB = r.updatedAt ? new Date(r.updatedAt).getTime() : 0;
          if (tB >= tA) {
            map.set(compositeKey, r);
          }
        }
      }
    });

    return map;
  }, [rawAttendanceRecords, eligibleStaffRoster]);

  const todayIso = useMemo(() => new Date().toLocaleDateString('en-CA'), []);

  // Filter States
  const [periodMode, setPeriodMode] = useState<AttendanceReportPeriodMode>('Daily');
  const [quickFilter, setQuickFilter] = useState<AttendanceQuickFilterMode>('Today');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [customFromDate, setCustomFromDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return d.toLocaleDateString('en-CA');
  });
  const [customToDate, setCustomToDate] = useState<string>(todayIso);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => todayIso.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState<string>(() => todayIso.slice(0, 4));

  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>(() => {
    if (userLockedBranch) return userLockedBranch;
    if (initialBranch && initialBranch !== 'all') return normalizeCanonicalBranch(initialBranch);
    return 'all';
  });
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all');
  const [detailsTab, setDetailsTab] = useState<AttendanceDetailsTabMode>('list');
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Dropdown popovers
  const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [isStaffDropdownOpen, setIsStaffDropdownOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    if (userLockedBranch) {
      setSelectedBranchFilter(userLockedBranch);
    }
  }, [userLockedBranch]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    periodMode,
    quickFilter,
    selectedDate,
    customFromDate,
    customToDate,
    selectedMonth,
    selectedYear,
    selectedBranchFilter,
    selectedStaffFilter,
    detailsTab,
  ]);

  // Available dates, months, years for pickers
  const availableDatesList = useMemo(() => {
    const set = new Set<string>([todayIso]);
    const now = new Date();
    for (let i = 1; i <= 14; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      set.add(d.toLocaleDateString('en-CA'));
    }
    rawAttendanceRecords.forEach((r) => {
      const iso = extractAttendanceIsoDate(r);
      if (iso) set.add(iso);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [rawAttendanceRecords, todayIso]);

  const availableMonthsList = useMemo(() => {
    const set = new Set<string>([todayIso.slice(0, 7)]);
    const now = new Date();
    for (let i = 1; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    rawAttendanceRecords.forEach((r) => {
      const iso = extractAttendanceIsoDate(r);
      if (iso && iso.length >= 7) set.add(iso.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [rawAttendanceRecords, todayIso]);

  const availableYearsList = useMemo(() => {
    const currentYr = Number(todayIso.slice(0, 4));
    const set = new Set<string>([
      String(currentYr),
      String(currentYr - 1),
      String(currentYr - 2),
    ]);
    rawAttendanceRecords.forEach((r) => {
      const iso = extractAttendanceIsoDate(r);
      if (iso && iso.length >= 4) set.add(iso.slice(0, 4));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [rawAttendanceRecords, todayIso]);

  // Filtered eligible staff based on Branch & Staff selectors
  const filteredEligibleStaff = useMemo(() => {
    return eligibleStaffRoster.filter((st) => {
      const stBranch = normalizeCanonicalBranch(st.branch);
      if (selectedBranchFilter !== 'all' && stBranch !== selectedBranchFilter) {
        return false;
      }
      if (selectedStaffFilter !== 'all') {
        if (
          canonicalizeStaffId(st.staffId) !== canonicalizeStaffId(selectedStaffFilter)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [eligibleStaffRoster, selectedBranchFilter, selectedStaffFilter]);

  // Staff dropdown options scoped by branch
  const staffDropdownOptions = useMemo(() => {
    return eligibleStaffRoster.filter((st) => {
      if (selectedBranchFilter !== 'all') {
        const stBranch = normalizeCanonicalBranch(st.branch);
        if (stBranch !== selectedBranchFilter) return false;
      }
      return true;
    });
  }, [eligibleStaffRoster, selectedBranchFilter]);

  // Evaluate a single staff member's attendance record on a specific YYYY-MM-DD date
  const evaluateStaffDayRecord = useMemo(() => {
    return (
      staff: StaffDirectoryRecord,
      isoDate: string
    ): NormalizedAttendanceRow | null => {
      const staffKey =
        getCanonicalStaffKey(staff.name) ||
        getCanonicalStaffKey(staff.staffId) ||
        staff.staffId.toLowerCase();
      const compositeKey = `${staffKey}_${isoDate}`;
      const rawRec = deduplicatedRecordMap.get(compositeKey);

      const branchNorm = normalizeCanonicalBranch(staff.branch);
      const branchId: 'main_branch' | 'branch_2' =
        branchNorm === 'branch_2' ? 'branch_2' : 'main_branch';
      const branchLabel: 'Koliyanur' | 'Valavanur' =
        branchId === 'branch_2' ? 'Valavanur' : 'Koliyanur';

      const displayStaffName = formatStaffDisplayName(staff);
      const profileImage = getStaffCutout({
        name: displayStaffName,
        staffId: staff.staffId,
        profileImage: staff.profileImage,
      });

      const shiftCfg = getShopShiftConfig(isoDate);

      if (rawRec) {
        const rawStatus = String(rawRec.status || rawRec.attendanceStatus || '')
          .trim()
          .toLowerCase();
        const rawCheckIn = String(rawRec.checkInTime || rawRec.checkIn || '').trim();
        const rawCheckOut = String(rawRec.checkOutTime || rawRec.checkOut || '').trim();

        const hasValidIn = Boolean(
          rawCheckIn &&
            rawCheckIn !== '--' &&
            rawCheckIn !== 'N/A' &&
            rawCheckIn !== '--:--' &&
            rawCheckIn !== '--:-- --' &&
            rawCheckIn.toLowerCase() !== 'missing'
        );
        const hasValidOut = Boolean(
          rawCheckOut &&
            rawCheckOut !== '--' &&
            rawCheckOut !== 'N/A' &&
            rawCheckOut !== '--:--' &&
            rawCheckOut !== '--:-- --' &&
            rawCheckOut.toLowerCase() !== 'missing'
        );

        const inMins = hasValidIn ? timeStringToMinutes(rawCheckIn) : null;
        const outMins = hasValidOut ? timeStringToMinutes(rawCheckOut) : null;

        // Calculate duration in minutes
        let durationMins = 0;
        if (inMins !== null && outMins !== null) {
          durationMins = outMins - inMins;
          if (durationMins < 0) durationMins += 24 * 60;
        } else if (
          rawRec.checkInTimestamp &&
          rawRec.checkOutTimestamp &&
          rawRec.checkOutTimestamp > rawRec.checkInTimestamp
        ) {
          durationMins = Math.floor(
            (rawRec.checkOutTimestamp - rawRec.checkInTimestamp) / 60000
          );
        } else if (typeof rawRec.durationMins === 'number' && rawRec.durationMins > 0) {
          durationMins = rawRec.durationMins;
        } else if (hasValidIn && !hasValidOut && isoDate === todayIso) {
          const now = new Date();
          const nowMins = now.getHours() * 60 + now.getMinutes();
          if (inMins !== null && nowMins > inMins) {
            durationMins = nowMins - inMins;
          }
        }

        const hrs = Math.floor(durationMins / 60);
        const mins = durationMins % 60;
        const workHrsColon =
          durationMins > 0
            ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
            : hasValidIn && !hasValidOut
            ? 'Working'
            : '00:00';
        const workHrsText =
          durationMins > 0
            ? `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`
            : hasValidIn && !hasValidOut
            ? 'Currently Working'
            : '00h 00m';

        // Leave check
        const isLeave = rawStatus === 'leave' || rawRec.isLeave === true;
        // Absent check
        const isAbsent =
          !isLeave &&
          (rawStatus === 'absent' || rawRec.isAbsent === true || (!hasValidIn && rawStatus !== 'present' && rawStatus !== 'completed' && rawStatus !== 'working' && rawStatus !== 'late' && rawStatus !== 'half day'));

        // Late In check (> 09:05 AM / 545 mins or explicit late flag)
        const isLateIn =
          !isLeave &&
          !isAbsent &&
          ((inMins !== null && inMins > LATE_THRESHOLD_MINUTES) ||
            rawStatus === 'late' ||
            rawRec.isLate === true);

        // On Time check
        const isOnTime = !isLeave && !isAbsent && !isLateIn;

        // Half Day check (explicit status or completed shift < half of target shift)
        const halfDayThresholdMins = shiftCfg.isSunday ? 150 : 300; // 2.5h Sun, 5h Mon-Sat
        const isHalfDay =
          !isLeave &&
          !isAbsent &&
          (rawStatus === 'half day' ||
            rawStatus === 'half_day' ||
            rawRec.isHalfDay === true ||
            (hasValidOut && durationMins > 0 && durationMins < halfDayThresholdMins));

        // Early Out check (checked out earlier than target shift window, but worked at least half day)
        const earlyOutCutoffMins = shiftCfg.isSunday ? 13 * 60 + 30 : 18 * 60 + 30; // 1:30 PM Sun, 6:30 PM Mon-Sat
        const isEarlyOut =
          !isLeave &&
          !isAbsent &&
          !isHalfDay &&
          (rawRec.isEarlyOut === true ||
            rawRec.earlyOut === true ||
            (hasValidOut && outMins !== null && outMins < earlyOutCutoffMins));

        let canonicalStatus: CanonicalAttendanceStatus = 'Present';
        if (isLeave) canonicalStatus = 'Leave';
        else if (isAbsent) canonicalStatus = 'Absent';
        else if (isHalfDay) canonicalStatus = 'Half Day';
        else if (isLateIn) canonicalStatus = 'Late';
        else canonicalStatus = 'Present';

        return {
          id: rawRec.id || compositeKey,
          isoDate,
          displayDate: formatDisplayDate(isoDate),
          staffKey,
          staffId: canonicalizeStaffId(staff.staffId),
          staffName: displayStaffName,
          profileImage,
          branchId,
          branchLabel,
          checkInDisplay: hasValidIn ? rawCheckIn : '--:--',
          checkOutDisplay: hasValidOut ? rawCheckOut : '--:--',
          workHrsColon,
          workHrsText,
          durationMins,
          status: canonicalStatus,
          isPresent: !isLeave && !isAbsent,
          isAbsent,
          isOnTime,
          isLateIn,
          isEarlyOut,
          isHalfDay,
          isLeave,
        };
      }

      // No Firestore record for this staff member on isoDate:
      // Do not mark future dates as absent.
      if (isoDate > todayIso) return null;

      // For today before 12:00 PM (ABSENT_THRESHOLD_MINUTES), only mark absent if another staff has already checked in or after 12 PM
      const now = new Date();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const isBeforeNoonToday = isoDate === todayIso && nowMins < ABSENT_THRESHOLD_MINUTES;

      return {
        id: compositeKey,
        isoDate,
        displayDate: formatDisplayDate(isoDate),
        staffKey,
        staffId: canonicalizeStaffId(staff.staffId),
        staffName: displayStaffName,
        profileImage,
        branchId,
        branchLabel,
        checkInDisplay: '--:--',
        checkOutDisplay: '--:--',
        workHrsColon: '00:00',
        workHrsText: '00h 00m',
        durationMins: 0,
        status: 'Absent',
        isPresent: false,
        isAbsent: !isBeforeNoonToday || true,
        isOnTime: false,
        isLateIn: false,
        isEarlyOut: false,
        isHalfDay: false,
        isLeave: false,
      };
    };
  }, [deduplicatedRecordMap, todayIso]);

  // Determine the active working dates within the selected Period
  const activeWorkingDates = useMemo(() => {
    if (periodMode === 'Daily') {
      return [selectedDate];
    }

    // Collect all dates that have at least one attendance record in Firestore
    const recordedDatesSet = new Set<string>();
    rawAttendanceRecords.forEach((r) => {
      const iso = extractAttendanceIsoDate(r);
      if (iso) recordedDatesSet.add(iso);
    });

    if (periodMode === 'Custom') {
      const start = customFromDate <= customToDate ? customFromDate : customToDate;
      const end = customFromDate <= customToDate ? customToDate : customFromDate;
      const dates: string[] = [];
      const [sy, sm, sd] = start.split('-').map(Number);
      const [ey, em, ed] = end.split('-').map(Number);
      const cur = new Date(sy, (sm || 1) - 1, sd || 1);
      const endDate = new Date(ey, (em || 1) - 1, ed || 1);

      while (cur <= endDate && dates.length < 366) {
        const iso = cur.toLocaleDateString('en-CA');
        if (iso <= todayIso && (recordedDatesSet.has(iso) || iso === todayIso)) {
          dates.push(iso);
        }
        cur.setDate(cur.getDate() + 1);
      }
      if (dates.length === 0) dates.push(end <= todayIso ? end : todayIso);
      return dates.sort((a, b) => b.localeCompare(a));
    }

    if (periodMode === 'Monthly') {
      const matched = Array.from(recordedDatesSet)
        .filter((d) => d.startsWith(selectedMonth) && d <= todayIso)
        .sort((a, b) => b.localeCompare(a));
      if (matched.length === 0) {
        if (selectedMonth === todayIso.slice(0, 7)) return [todayIso];
        return [`${selectedMonth}-01`];
      }
      return matched;
    }

    // Yearly
    const matched = Array.from(recordedDatesSet)
      .filter((d) => d.startsWith(selectedYear) && d <= todayIso)
      .sort((a, b) => b.localeCompare(a));
    if (matched.length === 0) {
      if (selectedYear === todayIso.slice(0, 4)) return [todayIso];
      return [`${selectedYear}-01-01`];
    }
    return matched;
  }, [
    periodMode,
    selectedDate,
    customFromDate,
    customToDate,
    selectedMonth,
    selectedYear,
    rawAttendanceRecords,
    todayIso,
  ]);

  // Build all evaluated attendance rows for the selected period, branch, and staff
  const periodAttendanceRows: NormalizedAttendanceRow[] = useMemo(() => {
    const rows: NormalizedAttendanceRow[] = [];

    activeWorkingDates.forEach((isoDate) => {
      filteredEligibleStaff.forEach((staff) => {
        const evaluated = evaluateStaffDayRecord(staff, isoDate);
        if (evaluated) {
          rows.push(evaluated);
        }
      });
    });

    // Sort by date descending, then Staff ID ascending (STF001, STF002, STF003, STF004)
    return rows.sort((a, b) => {
      if (a.isoDate !== b.isoDate) return b.isoDate.localeCompare(a.isoDate);
      return a.staffId.localeCompare(b.staffId);
    });
  }, [activeWorkingDates, filteredEligibleStaff, evaluateStaffDayRecord]);

  // Compute the 4 Main Summary Cards + 5 Additional Summary Cards
  const summaryStats = useMemo(() => {
    const totalStaff = filteredEligibleStaff.length;
    const totalEligibleSlots = periodAttendanceRows.length;

    let presentCount = 0;
    let absentCount = 0;
    let onTimeCount = 0;
    let lateInCount = 0;
    let earlyOutCount = 0;
    let halfDayCount = 0;
    let leaveCount = 0;

    periodAttendanceRows.forEach((row) => {
      if (row.isLeave) {
        leaveCount++;
      } else if (row.isPresent) {
        presentCount++;
        if (row.isOnTime) onTimeCount++;
        if (row.isLateIn) lateInCount++;
        if (row.isEarlyOut) earlyOutCount++;
        if (row.isHalfDay) halfDayCount++;
      } else {
        absentCount++;
      }
    });

    const denominator = Math.max(1, totalEligibleSlots - leaveCount);
    const attendancePct =
      totalEligibleSlots > 0
        ? Math.min(100, Math.round((presentCount / denominator) * 100))
        : 0;

    return {
      totalStaff,
      presentCount,
      absentCount,
      attendancePct,
      onTimeCount,
      lateInCount,
      earlyOutCount,
      halfDayCount,
      leaveCount,
    };
  }, [filteredEligibleStaff.length, periodAttendanceRows]);

  // Compute Last 7 Days Attendance Trend Bar Chart
  const trendChartData = useMemo(() => {
    let anchorIso = selectedDate || todayIso;
    if (periodMode === 'Custom') {
      anchorIso = customToDate || todayIso;
    } else if (periodMode === 'Monthly' && selectedMonth !== todayIso.slice(0, 7)) {
      anchorIso = activeWorkingDates[0] || `${selectedMonth}-28`;
    } else if (periodMode === 'Yearly' && selectedYear !== todayIso.slice(0, 4)) {
      anchorIso = activeWorkingDates[0] || `${selectedYear}-12-28`;
    }

    const [ay, am, ad] = anchorIso.split('-').map(Number);
    const anchorDate = new Date(ay, (am || 1) - 1, ad || 1);

    const bars: Array<{ label: string; isoDate: string; pct: number; present: number; total: number }> = [];
    const staffPool = filteredEligibleStaff;

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(anchorDate);
      d.setDate(anchorDate.getDate() - offset);
      const iso = d.toLocaleDateString('en-CA');

      let dayPresent = 0;
      let dayEligible = 0;

      staffPool.forEach((st) => {
        const rec = evaluateStaffDayRecord(st, iso);
        if (rec && !rec.isLeave) {
          dayEligible++;
          if (rec.isPresent) dayPresent++;
        }
      });

      const pct = dayEligible > 0 ? Math.round((dayPresent / dayEligible) * 100) : 0;
      bars.push({
        label: formatShortDayMonth(iso),
        isoDate: iso,
        pct,
        present: dayPresent,
        total: dayEligible,
      });
    }

    return bars;
  }, [
    selectedDate,
    todayIso,
    periodMode,
    customToDate,
    selectedMonth,
    selectedYear,
    activeWorkingDates,
    filteredEligibleStaff,
    evaluateStaffDayRecord,
  ]);

  // Compute Branch-Wise Attendance Donut & Legend Stats
  const branchWiseStats = useMemo(() => {
    const valavanurRows = periodAttendanceRows.filter((r) => r.branchId === 'branch_2');
    const koliyanurRows = periodAttendanceRows.filter((r) => r.branchId === 'main_branch');

    const valPresent = valavanurRows.filter((r) => r.isPresent).length;
    const valTotal = valavanurRows.length;

    const kolPresent = koliyanurRows.filter((r) => r.isPresent).length;
    const kolTotal = koliyanurRows.length;

    const totalPresentAll = valPresent + kolPresent;
    const totalSlotsAll = valTotal + kolTotal;

    const overallPct =
      totalSlotsAll > 0 ? Math.round((totalPresentAll / totalSlotsAll) * 100) : 0;

    // Share between branches (as shown in reference: Valavanur 50% (2/2), Koliyanur 50% (2/2))
    let valSharePct = 0;
    let kolSharePct = 0;
    if (totalPresentAll > 0) {
      valSharePct = Math.round((valPresent / totalPresentAll) * 100);
      kolSharePct = Math.max(0, 100 - valSharePct);
    } else if (totalSlotsAll > 0) {
      valSharePct = Math.round((valTotal / totalSlotsAll) * 100);
      kolSharePct = Math.max(0, 100 - valSharePct);
    }

    // Donut geometry
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    const valArcLen = (valSharePct / 100) * circumference;
    const kolArcLen = (kolSharePct / 100) * circumference;

    return {
      valPresent,
      valTotal,
      valSharePct,
      kolPresent,
      kolTotal,
      kolSharePct,
      overallPct,
      radius,
      circumference,
      valDashArray: `${valArcLen} ${circumference - valArcLen}`,
      kolDashArray: `${kolArcLen} ${circumference - kolArcLen}`,
      kolDashOffset: -valArcLen,
    };
  }, [periodAttendanceRows]);

  // Staff-Wise Aggregation for "Staff Wise" Tab & Excel
  const staffWiseSummaryRows = useMemo(() => {
    return filteredEligibleStaff.map((st, idx) => {
      const sId = canonicalizeStaffId(st.staffId);
      const rows = periodAttendanceRows.filter((r) => r.staffId === sId);
      const totalDays = rows.length;
      const present = rows.filter((r) => r.isPresent).length;
      const absent = rows.filter((r) => r.isAbsent && !r.isLeave).length;
      const onTime = rows.filter((r) => r.isOnTime).length;
      const late = rows.filter((r) => r.isLateIn).length;
      const earlyOut = rows.filter((r) => r.isEarlyOut).length;
      const halfDay = rows.filter((r) => r.isHalfDay).length;
      const leave = rows.filter((r) => r.isLeave).length;
      const totalMins = rows.reduce((s, r) => s + r.durationMins, 0);
      const totalHrs = `${Math.floor(totalMins / 60)}:${String(totalMins % 60).padStart(2, '0')}`;
      const attPct = totalDays > 0 ? Math.round((present / totalDays) * 100) : 0;

      const branchNorm = normalizeCanonicalBranch(st.branch);
      const branchLabel = branchNorm === 'branch_2' ? 'Valavanur' : 'Koliyanur';
      const displayName = formatStaffDisplayName(st);

      return {
        serial: idx + 1,
        staffId: sId,
        staffName: displayName,
        profileImage: getStaffCutout({
          name: displayName,
          staffId: sId,
          profileImage: st.profileImage,
        }),
        branchLabel,
        totalDays,
        present,
        absent,
        onTime,
        late,
        earlyOut,
        halfDay,
        leave,
        totalHrs,
        attPct,
      };
    });
  }, [filteredEligibleStaff, periodAttendanceRows]);

  // Branch-Wise Aggregation for "Branch Wise" Tab & Excel
  const branchWiseTableRows = useMemo(() => {
    const branchDefs: Array<{ id: 'branch_2' | 'main_branch'; name: string }> = [
      { id: 'branch_2', name: 'Valavanur Branch' },
      { id: 'main_branch', name: 'Koliyanur Branch' },
    ];

    return branchDefs
      .filter((b) => selectedBranchFilter === 'all' || selectedBranchFilter === b.id)
      .map((b) => {
        const bStaff = filteredEligibleStaff.filter(
          (st) => normalizeCanonicalBranch(st.branch) === b.id
        );
        const bRows = periodAttendanceRows.filter((r) => r.branchId === b.id);
        const present = bRows.filter((r) => r.isPresent).length;
        const absent = bRows.filter((r) => r.isAbsent && !r.isLeave).length;
        const late = bRows.filter((r) => r.isLateIn).length;
        const leave = bRows.filter((r) => r.isLeave).length;
        const pct = bRows.length > 0 ? Math.round((present / bRows.length) * 100) : 0;

        return {
          branchId: b.id,
          branchName: b.name,
          staffCount: bStaff.length,
          present,
          absent,
          late,
          leave,
          attendancePct: pct,
        };
      });
  }, [filteredEligibleStaff, periodAttendanceRows, selectedBranchFilter]);

  // Pagination for Attendance List (8 rows per page)
  const PAGE_SIZE = 8;
  const totalPages = Math.max(1, Math.ceil(periodAttendanceRows.length / PAGE_SIZE));
  const paginatedAttendanceRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return periodAttendanceRows.slice(start, start + PAGE_SIZE);
  }, [periodAttendanceRows, currentPage]);

  // Handle Quick Filter buttons
  const handleQuickFilterSelect = (qf: AttendanceQuickFilterMode) => {
    setQuickFilter(qf);
    const now = new Date();
    const todayStr = now.toLocaleDateString('en-CA');

    if (qf === 'Today') {
      setPeriodMode('Daily');
      setSelectedDate(todayStr);
    } else if (qf === 'Yesterday') {
      const y = new Date(now);
      y.setDate(now.getDate() - 1);
      setPeriodMode('Daily');
      setSelectedDate(y.toLocaleDateString('en-CA'));
    } else if (qf === 'This Week') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setPeriodMode('Custom');
      setCustomFromDate(start.toLocaleDateString('en-CA'));
      setCustomToDate(todayStr);
    } else if (qf === 'This Month') {
      setPeriodMode('Monthly');
      setSelectedMonth(todayStr.slice(0, 7));
    }
  };

  // Handle Period Tab buttons
  const handlePeriodTabSelect = (mode: AttendanceReportPeriodMode) => {
    setPeriodMode(mode);
    if (mode === 'Daily') {
      if (quickFilter !== 'Today' && quickFilter !== 'Yesterday') {
        setQuickFilter(selectedDate === todayIso ? 'Today' : null);
      }
    } else if (mode === 'Monthly') {
      setQuickFilter(selectedMonth === todayIso.slice(0, 7) ? 'This Month' : null);
    } else if (mode === 'Custom') {
      setQuickFilter('This Week');
    } else {
      setQuickFilter(null);
    }
  };

  const activePeriodLabel = useMemo(() => {
    if (periodMode === 'Daily') return formatDisplayDate(selectedDate);
    if (periodMode === 'Custom') {
      return `${formatDisplayDate(customFromDate)} - ${formatDisplayDate(customToDate)}`;
    }
    if (periodMode === 'Monthly') {
      const [y, m] = selectedMonth.split('-').map(Number);
      return new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      });
    }
    return `Year ${selectedYear}`;
  }, [periodMode, selectedDate, customFromDate, customToDate, selectedMonth, selectedYear]);

  const selectedBranchLabel = useMemo(() => {
    if (selectedBranchFilter === 'main_branch') return 'Koliyanur';
    if (selectedBranchFilter === 'branch_2') return 'Valavanur';
    return 'All Branches';
  }, [selectedBranchFilter]);

  const selectedBranchFullDetails = useMemo(() => {
    if (selectedBranchFilter === 'all') {
      return `${shopDetails.shopName || 'A1 MOBILES'} • All Branches (Valavanur & Koliyanur)`;
    }
    const found = branches.find((b) => b.id === selectedBranchFilter);
    return found
      ? `${found.name} (${found.code}) • ${found.address}`
      : selectedBranchFilter === 'branch_2'
      ? 'Valavanur Branch (Branch 2)'
      : 'Koliyanur Branch (Main)';
  }, [selectedBranchFilter, branches, shopDetails.shopName]);

  const selectedStaffLabel = useMemo(() => {
    if (selectedStaffFilter === 'all') return 'All Staff';
    const found = eligibleStaffRoster.find(
      (s) => canonicalizeStaffId(s.staffId) === canonicalizeStaffId(selectedStaffFilter)
    );
    return found ? formatStaffDisplayName(found) : selectedStaffFilter;
  }, [selectedStaffFilter, eligibleStaffRoster]);

  const handleGenerateReport = () => {
    setIsGenerating(true);
    setCurrentPage(1);
    setTimeout(() => {
      setIsGenerating(false);
      setStatusMessage?.(`Attendance Report updated for ${activePeriodLabel}`);
    }, 220);
  };

  // =========================================================
  // EXPORT 1: DOWNLOAD A4 PDF REPORT (ALL MATCHING RECORDS)
  // =========================================================
  const handleDownloadPDF = async () => {
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const logoDataUrl = await loadImageAsDataUrl(logoUrl);

      // Header Banner
      doc.setFillColor(211, 16, 39);
      doc.rect(0, 0, pageWidth, 36, 'F');

      if (logoDataUrl) {
        try {
          doc.setFillColor(255, 255, 255);
          doc.roundedRect(12, 6, 24, 24, 3, 3, 'F');
          doc.addImage(logoDataUrl, 'PNG', 13.5, 7.5, 21, 21);
        } catch {
          // ignore logo error
        }
      }

      const textStartX = logoDataUrl ? 40 : 14;
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.text(shopDetails.shopName || 'A1 MOBILES', textStartX, 14);

      doc.setFontSize(11.5);
      doc.text('OFFICIAL STAFF ATTENDANCE REPORT', textStartX, 21.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.text(
        `Generated: ${new Date().toLocaleString('en-IN')}   |   Period: ${periodMode} (${activePeriodLabel})`,
        textStartX,
        29
      );

      // Branch & Filter Metadata Box
      doc.setFillColor(255, 240, 245);
      doc.setDrawColor(244, 63, 110);
      doc.roundedRect(14, 41, pageWidth - 28, 16, 2, 2, 'FD');

      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(`Branch: ${selectedBranchFullDetails}`, 18, 47.5);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `Staff Filter: ${selectedStaffLabel}   |   Period: ${activePeriodLabel}   |   Attendance Rate: ${summaryStats.attendancePct}%`,
        18,
        53.5
      );

      // Main 4 Summary KPI Boxes
      const mainBoxes = [
        { label: 'Total Staff', value: String(summaryStats.totalStaff) },
        { label: 'Present', value: String(summaryStats.presentCount) },
        { label: 'Absent', value: String(summaryStats.absentCount) },
        { label: 'Attendance %', value: `${summaryStats.attendancePct}%` },
      ];
      const mBoxW = (pageWidth - 28 - 9) / 4;
      mainBoxes.forEach((mb, idx) => {
        const x = 14 + idx * (mBoxW + 3);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, 61, mBoxW, 16, 2, 2, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(100, 116, 139);
        doc.text(mb.label, x + 3.5, 67);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(mb.value, x + 3.5, 74);
      });

      // Secondary 5 Breakdown KPI Row
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(14, 80, pageWidth - 28, 12, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(`On Time: ${summaryStats.onTimeCount}`, 18, 87.5);
      doc.text(`Late In: ${summaryStats.lateInCount}`, 54, 87.5);
      doc.text(`Early Out: ${summaryStats.earlyOutCount}`, 90, 87.5);
      doc.text(`Half Day: ${summaryStats.halfDayCount}`, 128, 87.5);
      doc.text(`Leave: ${summaryStats.leaveCount}`, 164, 87.5);

      // 7-Day Attendance Trend Summary Bar
      doc.setFillColor(255, 250, 252);
      doc.setDrawColor(244, 63, 110);
      doc.roundedRect(14, 95, pageWidth - 28, 12, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(185, 8, 30);
      const trendText = trendChartData.map((b) => `${b.label}: ${b.pct}%`).join('  |  ');
      doc.text(`7-Day Trend:  ${trendText}`, 18, 102.5);

      // Attendance Table Header
      let yPos = 112;
      const drawTableHeader = (y: number) => {
        doc.setFillColor(185, 8, 30);
        doc.rect(14, y, pageWidth - 28, 8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.text('#', 16, y + 5.3);
        doc.text('Staff ID', 24, y + 5.3);
        doc.text('Staff Name', 45, y + 5.3);
        doc.text('Branch', 76, y + 5.3);
        doc.text('Date', 102, y + 5.3);
        doc.text('Check In', 126, y + 5.3);
        doc.text('Check Out', 147, y + 5.3);
        doc.text('Work Hrs', 168, y + 5.3);
        doc.text('Status', 184, y + 5.3);
      };

      drawTableHeader(yPos);
      yPos += 8;

      if (periodAttendanceRows.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        doc.text('No attendance records found for the selected filter criteria.', 16, yPos + 8);
        yPos += 16;
      } else {
        periodAttendanceRows.forEach((row, index) => {
          if (yPos > pageHeight - 24) {
            doc.addPage();
            yPos = 18;
            drawTableHeader(yPos);
            yPos += 8;
          }

          if (index % 2 === 0) {
            doc.setFillColor(255, 250, 252);
            doc.rect(14, yPos, pageWidth - 28, 7.2, 'F');
          }

          doc.setTextColor(30, 41, 59);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.text(String(index + 1), 16, yPos + 4.8);
          doc.text(row.staffId, 24, yPos + 4.8);
          doc.text(row.staffName, 45, yPos + 4.8);

          doc.setFont('helvetica', 'normal');
          doc.text(row.branchLabel, 76, yPos + 4.8);
          doc.text(row.displayDate, 102, yPos + 4.8);
          doc.text(row.checkInDisplay, 126, yPos + 4.8);
          doc.text(row.checkOutDisplay, 147, yPos + 4.8);

          doc.setFont('helvetica', 'bold');
          doc.text(row.workHrsColon, 168, yPos + 4.8);
          doc.text(row.status, 184, yPos + 4.8);

          yPos += 7.2;
        });
      }

      // Page Numbers
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(
          `A1 MOBILES Attendance Report • Page ${i} of ${pageCount}`,
          pageWidth / 2,
          pageHeight - 8,
          { align: 'center' }
        );
      }

      const cleanSlug = activePeriodLabel.replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`A1_Mobiles_Attendance_Report_${cleanSlug}.pdf`);
      setStatusMessage?.('Attendance Report PDF downloaded successfully');
    } catch (err) {
      console.error('Failed to generate Attendance PDF:', err);
      setStatusMessage?.('Could not generate Attendance PDF report');
    }
  };

  // =========================================================
  // EXPORT 2: DOWNLOAD MULTI-SHEET EXCEL (4 REQUIRED SHEETS)
  // =========================================================
  const handleDownloadExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: Attendance Summary
      const summarySheetData = [
        ['A1 MOBILES - STAFF ATTENDANCE REPORT'],
        ['Report Period Mode', periodMode],
        ['Selected Period', activePeriodLabel],
        ['Branch Filter', selectedBranchLabel],
        ['Staff Filter', selectedStaffLabel],
        ['Generated At', new Date().toLocaleString('en-IN')],
        [],
        ['Metric', 'Value'],
        ['Total Staff', summaryStats.totalStaff],
        ['Present', summaryStats.presentCount],
        ['Absent', summaryStats.absentCount],
        ['Attendance Percentage', `${summaryStats.attendancePct}%`],
        ['On Time', summaryStats.onTimeCount],
        ['Late In', summaryStats.lateInCount],
        ['Early Out', summaryStats.earlyOutCount],
        ['Half Day', summaryStats.halfDayCount],
        ['Leave', summaryStats.leaveCount],
      ];
      const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetData);
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Attendance Summary');

      // Sheet 2: Staff Wise Attendance
      const staffHeaders = [
        'S.No',
        'Staff ID',
        'Staff Name',
        'Branch',
        'Total Days',
        'Present',
        'Absent',
        'On Time',
        'Late In',
        'Early Out',
        'Half Day',
        'Leave',
        'Total Working Hrs',
        'Attendance %',
      ];
      const staffDataRows = staffWiseSummaryRows.map((s) => [
        s.serial,
        s.staffId,
        s.staffName,
        s.branchLabel,
        s.totalDays,
        s.present,
        s.absent,
        s.onTime,
        s.late,
        s.earlyOut,
        s.halfDay,
        s.leave,
        s.totalHrs,
        `${s.attPct}%`,
      ]);
      const wsStaff = XLSX.utils.aoa_to_sheet([staffHeaders, ...staffDataRows]);
      XLSX.utils.book_append_sheet(wb, wsStaff, 'Staff Wise Attendance');

      // Sheet 3: Branch Wise Attendance
      const branchHeaders = [
        'Branch Name',
        'Total Staff',
        'Present',
        'Absent',
        'Late In',
        'Leave',
        'Attendance %',
      ];
      const branchDataRows = branchWiseTableRows.map((b) => [
        b.branchName,
        b.staffCount,
        b.present,
        b.absent,
        b.late,
        b.leave,
        `${b.attendancePct}%`,
      ]);
      const wsBranch = XLSX.utils.aoa_to_sheet([branchHeaders, ...branchDataRows]);
      XLSX.utils.book_append_sheet(wb, wsBranch, 'Branch Wise Attendance');

      // Sheet 4: Attendance Transactions (All matching records)
      const txnHeaders = [
        'S.No',
        'Date',
        'Staff ID',
        'Staff Name',
        'Branch',
        'Check In',
        'Check Out',
        'Working Hours',
        'Attendance Status',
      ];
      const txnDataRows = periodAttendanceRows.map((r, i) => [
        i + 1,
        r.displayDate,
        r.staffId,
        r.staffName,
        r.branchLabel,
        r.checkInDisplay,
        r.checkOutDisplay,
        r.workHrsColon,
        r.status,
      ]);
      const wsTxns = XLSX.utils.aoa_to_sheet([txnHeaders, ...txnDataRows]);
      XLSX.utils.book_append_sheet(wb, wsTxns, 'Attendance Transactions');

      const cleanSlug = activePeriodLabel.replace(/[^a-zA-Z0-9]/g, '_');
      XLSX.writeFile(wb, `A1_Mobiles_Attendance_Report_${cleanSlug}.xlsx`);
      setStatusMessage?.('Attendance Report Excel (.xlsx) downloaded successfully');
    } catch (err) {
      console.error('Failed to generate Attendance Excel:', err);
      setStatusMessage?.('Could not generate Attendance Excel report');
    }
  };

  // Status badge helper matching exact colors requested:
  // Present – Green, Absent – Red, Late – Orange, Half Day – Purple, Leave – Blue
  const renderAttendanceStatusBadge = (status: CanonicalAttendanceStatus) => {
    if (status === 'Present') {
      return (
        <span className="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[9.5px] font-extrabold shadow-2xs">
          Present
        </span>
      );
    }
    if (status === 'Absent') {
      return (
        <span className="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] text-[9.5px] font-extrabold shadow-2xs">
          Absent
        </span>
      );
    }
    if (status === 'Late') {
      return (
        <span className="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full bg-[#FFEDD5] text-[#C2410C] text-[9.5px] font-extrabold shadow-2xs">
          Late
        </span>
      );
    }
    if (status === 'Half Day') {
      return (
        <span className="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full bg-[#F3E8FF] text-[#7E22CE] text-[9.5px] font-extrabold shadow-2xs">
          Half Day
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-[9.5px] font-extrabold shadow-2xs">
        Leave
      </span>
    );
  };

  return (
    <div
      id="attendance-reports-page-root"
      className="w-full min-h-screen bg-gradient-to-b from-[#FFEAF1] via-[#FFF2F6] to-[#FCEBF1] text-[#0F172A] select-none flex flex-col relative font-sans overflow-x-hidden"
    >
      {/* MAIN MOBILE CONTAINER */}
      <div className="w-full max-w-[430px] mx-auto pb-28 relative">
        {/* ========================================================= */}
        {/* 1. HEADER BANNER (EXACT REFERENCE REPLICA)                */}
        {/* ========================================================= */}
        <header
          id="attendance-reports-header"
          className="relative w-full h-[112px] bg-gradient-to-r from-[#D31027] via-[#E30613] to-[#F43F6E] overflow-hidden select-none"
        >
          <svg
            viewBox="0 0 430 112"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <linearGradient id="attReportsWaveLeft" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <stop offset="58%" stopColor="#FFD6E2" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#FF9BB8" stopOpacity="0.50" />
              </linearGradient>
              <linearGradient id="attReportsWaveMid" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#FF85A9" stopOpacity="0.05" />
              </linearGradient>
            </defs>
            <path
              d="M0,0 L158,0 C145,45 130,78 112,112 L0,112 Z"
              fill="url(#attReportsWaveLeft)"
            />
            <path
              d="M128,0 L235,0 C205,36 185,78 160,112 L96,112 C112,78 130,38 128,0 Z"
              fill="url(#attReportsWaveMid)"
            />
            <path
              d="M270,0 L430,0 L430,88 C365,72 320,38 270,0 Z"
              fill="rgba(255,255,255,0.14)"
            />
          </svg>

          <div className="relative z-10 flex items-center justify-between px-3 pt-3">
            {/* Left group: Back Button + Original A1 MOBILES Logo + Divider + Title */}
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={onBack}
                className="w-[38px] h-[38px] rounded-[13px] bg-white/90 hover:bg-white active:scale-95 transition-all shadow-[0_4px_14px_rgba(227,6,19,0.2)] border border-white flex items-center justify-center text-[#E30613] cursor-pointer shrink-0"
                title="Back to Attendance Dashboard"
                aria-label="Back to Attendance Dashboard"
              >
                <ArrowLeft size={19} strokeWidth={2.7} />
              </button>

              <img
                src={logoUrl}
                alt="A1 MOBILES"
                className="h-[46px] w-auto object-contain shrink-0 drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]"
              />

              <div className="w-[1.5px] h-9 bg-[#990014]/35 shrink-0 mx-0.5 rounded-full" />

              <div className="text-left min-w-0 flex-1">
                <h1 className="text-[19px] font-black text-white tracking-tight leading-none drop-shadow-[0_1px_4px_rgba(153,0,20,0.35)] truncate">
                  Attendance Reports
                </h1>
                <p className="text-[10px] font-medium text-white/95 mt-1 leading-tight tracking-tight truncate">
                  View and download staff attendance
                </p>
              </div>
            </div>

            {/* Right Icon: Calendar with Person Silhouette matching reference image */}
            <div className="shrink-0 pl-1">
              <div className="w-[42px] h-[42px] flex items-center justify-center text-white drop-shadow-[0_2px_6px_rgba(153,0,20,0.3)]">
                <svg
                  viewBox="0 0 40 40"
                  fill="none"
                  className="w-[38px] h-[38px]"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M23 34H8C5.79086 34 4 32.2091 4 30V11C4 8.79086 5.79086 7 8 7H28C30.2091 7 32 8.79086 32 11V20"
                    stroke="white"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <line
                    x1="11"
                    y1="4"
                    x2="11"
                    y2="9"
                    stroke="white"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <line
                    x1="25"
                    y1="4"
                    x2="25"
                    y2="9"
                    stroke="white"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <line x1="4" y1="14" x2="32" y2="14" stroke="white" strokeWidth="2.4" />
                  <rect x="9" y="18" width="3.5" height="3.5" rx="0.8" fill="white" />
                  <rect x="15.5" y="18" width="3.5" height="3.5" rx="0.8" fill="white" />
                  <rect x="22" y="18" width="3.5" height="3.5" rx="0.8" fill="white" />
                  <rect x="9" y="24.5" width="3.5" height="3.5" rx="0.8" fill="white" />
                  <rect x="15.5" y="24.5" width="3.5" height="3.5" rx="0.8" fill="white" />
                  <circle cx="30" cy="25" r="4" fill="white" />
                  <path
                    d="M23.5 35.5C23.5 32.1863 26.4101 29.5 30 29.5C33.5899 29.5 36.5 32.1863 36.5 35.5H23.5Z"
                    fill="white"
                  />
                </svg>
              </div>
            </div>
          </div>
        </header>

        {/* ========================================================= */}
        {/* MAIN CONTENT STACK                                        */}
        {/* ========================================================= */}
        <div className="px-2.5 -mt-[22px] relative z-20 space-y-2.5">
          {/* --------------------------------------------------------- */}
          {/* 2. REPORT PERIOD SELECTOR (Daily | Custom | Monthly | Yearly) */}
          {/* --------------------------------------------------------- */}
          <div
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-full bg-white/90 border border-white rounded-[20px] p-1.5 shadow-[0_8px_24px_rgba(227,6,19,0.09)] flex items-center justify-between"
          >
            {(['Daily', 'Custom', 'Monthly', 'Yearly'] as AttendanceReportPeriodMode[]).map(
              (mode, idx) => {
                const isActive = periodMode === mode;
                const prevMode = (['Daily', 'Custom', 'Monthly', 'Yearly'] as const)[idx - 1];
                return (
                  <React.Fragment key={mode}>
                    {idx > 0 && !isActive && periodMode !== prevMode && (
                      <div className="w-[1px] h-5 bg-rose-200/70 shrink-0" />
                    )}
                    <button
                      type="button"
                      onClick={() => handlePeriodTabSelect(mode)}
                      className={`flex-1 py-2 px-2 rounded-[14px] flex items-center justify-center gap-1.5 text-[11.5px] font-extrabold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white shadow-[0_4px_12px_rgba(227,6,19,0.32)]'
                          : 'text-[#1E293B] hover:bg-rose-50/70'
                      }`}
                    >
                      <Calendar
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? 'text-white' : 'text-[#E30613]'
                        }`}
                        strokeWidth={2.3}
                      />
                      <span>{mode}</span>
                    </button>
                  </React.Fragment>
                );
              }
            )}
          </div>

          {/* --------------------------------------------------------- */}
          {/* 3. DATE FILTER & BRANCH / STAFF FILTER CARD               */}
          {/* --------------------------------------------------------- */}
          <div
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-full bg-white/88 border border-white rounded-[22px] p-3 shadow-[0_10px_28px_rgba(227,6,19,0.08)] space-y-2.5"
          >
            {/* Top Row: Select Date | Quick Filter */}
            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-5 pr-2 border-r border-rose-200/60 relative">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#E30613]" strokeWidth={2.4} />
                  <span className="text-[11px] font-black text-[#880E1F] tracking-tight">
                    {periodMode === 'Custom'
                      ? 'Date Range'
                      : periodMode === 'Monthly'
                      ? 'Select Month'
                      : periodMode === 'Yearly'
                      ? 'Select Year'
                      : 'Select Date'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsDateDropdownOpen((prev) => !prev);
                    setIsBranchDropdownOpen(false);
                    setIsStaffDropdownOpen(false);
                  }}
                  className="w-full h-[32px] px-2.5 rounded-full bg-white border border-rose-200/80 shadow-[0_2px_8px_rgba(227,6,19,0.06)] flex items-center justify-between text-[11px] font-extrabold text-[#0F172A] hover:border-[#E30613]/50 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <Calendar className="w-3.5 h-3.5 text-[#E30613] shrink-0" strokeWidth={2.3} />
                    <span className="truncate">{activePeriodLabel}</span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0 ml-1" />
                </button>

                {isDateDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsDateDropdownOpen(false)}
                    />
                    <div className="absolute left-0 top-[60px] z-50 w-[250px] rounded-2xl bg-white/98 backdrop-blur-2xl border border-rose-200 shadow-[0_14px_35px_rgba(227,6,19,0.22)] p-3 space-y-2.5">
                      {periodMode === 'Daily' && (
                        <>
                          <div>
                            <label className="block text-[9.5px] font-black uppercase text-slate-500 mb-1">
                              Pick Exact Date
                            </label>
                            <input
                              type="date"
                              value={selectedDate}
                              onChange={(e) => {
                                if (e.target.value) {
                                  setSelectedDate(e.target.value);
                                  setQuickFilter(e.target.value === todayIso ? 'Today' : null);
                                  setIsDateDropdownOpen(false);
                                }
                              }}
                              className="w-full px-2.5 py-1.5 rounded-xl border border-rose-200 text-[11.5px] font-bold text-slate-800 focus:outline-none focus:border-[#E30613]"
                            />
                          </div>
                          <div className="max-h-40 overflow-y-auto space-y-1 pt-1 border-t border-rose-100">
                            <div className="text-[9px] font-black uppercase text-slate-400 px-1">
                              Recent Dates
                            </div>
                            {availableDatesList.slice(0, 10).map((iso) => (
                              <button
                                key={iso}
                                type="button"
                                onClick={() => {
                                  setSelectedDate(iso);
                                  setQuickFilter(iso === todayIso ? 'Today' : null);
                                  setIsDateDropdownOpen(false);
                                }}
                                className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                                  selectedDate === iso
                                    ? 'bg-rose-50 text-[#E30613]'
                                    : 'text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span>{formatDisplayDate(iso)}</span>
                                {selectedDate === iso && <Check className="w-3.5 h-3.5" />}
                              </button>
                            ))}
                          </div>
                        </>
                      )}

                      {periodMode === 'Custom' && (
                        <div className="space-y-2">
                          <div>
                            <label className="block text-[9.5px] font-black uppercase text-slate-500 mb-1">
                              From Date
                            </label>
                            <input
                              type="date"
                              value={customFromDate}
                              onChange={(e) => {
                                if (e.target.value) {
                                  setCustomFromDate(e.target.value);
                                  setQuickFilter(null);
                                }
                              }}
                              className="w-full px-2.5 py-1.5 rounded-xl border border-rose-200 text-[11.5px] font-bold text-slate-800"
                            />
                          </div>
                          <div>
                            <label className="block text-[9.5px] font-black uppercase text-slate-500 mb-1">
                              To Date
                            </label>
                            <input
                              type="date"
                              value={customToDate}
                              onChange={(e) => {
                                if (e.target.value) {
                                  setCustomToDate(e.target.value);
                                  setQuickFilter(null);
                                }
                              }}
                              className="w-full px-2.5 py-1.5 rounded-xl border border-rose-200 text-[11.5px] font-bold text-slate-800"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsDateDropdownOpen(false)}
                            className="w-full py-1.5 rounded-xl bg-[#E30613] text-white text-[11px] font-extrabold cursor-pointer"
                          >
                            Apply Range
                          </button>
                        </div>
                      )}

                      {periodMode === 'Monthly' && (
                        <div className="max-h-52 overflow-y-auto space-y-1">
                          <div className="text-[9.5px] font-black uppercase text-slate-400 px-1 mb-1">
                            Select Month
                          </div>
                          {availableMonthsList.map((ym) => {
                            const [y, m] = ym.split('-').map(Number);
                            const label = new Date(y, (m || 1) - 1, 1).toLocaleDateString(
                              'en-US',
                              { month: 'long', year: 'numeric' }
                            );
                            return (
                              <button
                                key={ym}
                                type="button"
                                onClick={() => {
                                  setSelectedMonth(ym);
                                  setQuickFilter(
                                    ym === todayIso.slice(0, 7) ? 'This Month' : null
                                  );
                                  setIsDateDropdownOpen(false);
                                }}
                                className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                                  selectedMonth === ym
                                    ? 'bg-rose-50 text-[#E30613]'
                                    : 'text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span>{label}</span>
                                {selectedMonth === ym && <Check className="w-3.5 h-3.5" />}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {periodMode === 'Yearly' && (
                        <div className="space-y-1">
                          <div className="text-[9.5px] font-black uppercase text-slate-400 px-1 mb-1">
                            Select Year
                          </div>
                          {availableYearsList.map((yr) => (
                            <button
                              key={yr}
                              type="button"
                              onClick={() => {
                                setSelectedYear(yr);
                                setIsDateDropdownOpen(false);
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                                selectedYear === yr
                                  ? 'bg-rose-50 text-[#E30613]'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span>Year {yr}</span>
                              {selectedYear === yr && <Check className="w-3.5 h-3.5" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Right: Quick Filter */}
              <div className="col-span-7 pl-0.5">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-[#E30613] fill-[#E30613]" />
                    <span className="text-[11px] font-black text-[#880E1F] tracking-tight">
                      Quick Filter
                    </span>
                  </div>
                  <SyncStatusBadge />
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {(['Today', 'Yesterday', 'This Week', 'This Month'] as const).map((qf) => {
                    const isSelected = quickFilter === qf;
                    return (
                      <button
                        key={qf}
                        type="button"
                        onClick={() => handleQuickFilterSelect(qf)}
                        className={`h-[30px] px-1 rounded-full text-[9.5px] font-extrabold tracking-tight transition-all cursor-pointer flex items-center justify-center whitespace-nowrap ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#F41F4E] to-[#C90822] text-white shadow-[0_3px_10px_rgba(227,6,19,0.28)]'
                            : 'bg-white/95 border border-rose-200/80 text-[#1E293B] hover:bg-rose-50/60'
                        }`}
                      >
                        {qf}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="h-[1px] w-full bg-rose-200/50" />

            {/* Bottom Row: Branch | Staff | Generate Report */}
            <div className="grid grid-cols-12 gap-2 items-end">
              {/* Branch Selector */}
              <div className="col-span-4 relative">
                <div className="flex items-center gap-1 mb-1">
                  <Store className="w-3.5 h-3.5 text-[#E30613]" strokeWidth={2.3} />
                  <span className="text-[11px] font-black text-[#880E1F] tracking-tight">
                    Branch
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (userLockedBranch) return;
                    setIsBranchDropdownOpen((prev) => !prev);
                    setIsDateDropdownOpen(false);
                    setIsStaffDropdownOpen(false);
                  }}
                  className={`w-full h-[32px] px-2.5 rounded-full bg-white border border-rose-200/80 shadow-[0_2px_8px_rgba(227,6,19,0.05)] flex items-center justify-between text-[10.5px] font-extrabold text-[#0F172A] ${
                    userLockedBranch
                      ? 'opacity-90 cursor-default'
                      : 'cursor-pointer hover:border-[#E30613]/50'
                  }`}
                >
                  <span className="truncate">{selectedBranchLabel}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0 ml-1" />
                </button>

                {isBranchDropdownOpen && !userLockedBranch && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsBranchDropdownOpen(false)}
                    />
                    <div className="absolute left-0 top-[56px] z-50 w-44 rounded-2xl bg-white/98 backdrop-blur-2xl border border-rose-200 shadow-[0_12px_28px_rgba(227,6,19,0.2)] p-1.5 space-y-0.5">
                      {[
                        { id: 'all', label: 'All Branches' },
                        { id: 'branch_2', label: 'Valavanur Branch' },
                        { id: 'main_branch', label: 'Koliyanur Branch' },
                      ].map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setSelectedBranchFilter(b.id);
                            setSelectedStaffFilter('all');
                            setIsBranchDropdownOpen(false);
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-xl text-left text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                            selectedBranchFilter === b.id
                              ? 'bg-rose-50 text-[#E30613]'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>{b.label}</span>
                          {selectedBranchFilter === b.id && <Check className="w-3.5 h-3.5" />}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Staff Selector */}
              <div className="col-span-4 relative border-l border-rose-200/60 pl-2">
                <div className="flex items-center gap-1 mb-1">
                  <Users className="w-3.5 h-3.5 text-[#E30613]" strokeWidth={2.3} />
                  <span className="text-[11px] font-black text-[#880E1F] tracking-tight">
                    Staff
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsStaffDropdownOpen((prev) => !prev);
                    setIsDateDropdownOpen(false);
                    setIsBranchDropdownOpen(false);
                  }}
                  className="w-full h-[32px] px-2.5 rounded-full bg-white border border-rose-200/80 shadow-[0_2px_8px_rgba(227,6,19,0.05)] flex items-center justify-between text-[10.5px] font-extrabold text-[#0F172A] cursor-pointer hover:border-[#E30613]/50"
                >
                  <span className="truncate">{selectedStaffLabel}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0 ml-1" />
                </button>

                {isStaffDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsStaffDropdownOpen(false)}
                    />
                    <div className="absolute left-0 top-[56px] z-50 w-44 max-h-56 overflow-y-auto rounded-2xl bg-white/98 backdrop-blur-2xl border border-rose-200 shadow-[0_12px_28px_rgba(227,6,19,0.2)] p-1.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStaffFilter('all');
                          setIsStaffDropdownOpen(false);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-xl text-left text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                          selectedStaffFilter === 'all'
                            ? 'bg-rose-50 text-[#E30613]'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>All Staff</span>
                        {selectedStaffFilter === 'all' && <Check className="w-3.5 h-3.5" />}
                      </button>
                      {staffDropdownOptions.map((st) => {
                        const isSel =
                          canonicalizeStaffId(selectedStaffFilter) ===
                          canonicalizeStaffId(st.staffId);
                        return (
                          <button
                            key={st.staffId}
                            type="button"
                            onClick={() => {
                              setSelectedStaffFilter(st.staffId);
                              setIsStaffDropdownOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-xl text-left text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                              isSel
                                ? 'bg-rose-50 text-[#E30613]'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">{formatStaffDisplayName(st)}</span>
                            {isSel && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Generate Report Button */}
              <div className="col-span-4">
                <button
                  type="button"
                  onClick={handleGenerateReport}
                  className={`w-full h-[35px] px-2.5 rounded-full bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white text-[10.5px] font-extrabold shadow-[0_5px_15px_rgba(227,6,19,0.35)] border border-white/40 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all ${
                    isGenerating ? 'opacity-80 scale-98' : ''
                  }`}
                >
                  <Search className="w-3.5 h-3.5 text-white shrink-0" strokeWidth={2.6} />
                  <span className="whitespace-nowrap">Generate Report</span>
                </button>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 4. FOUR MAIN ATTENDANCE SUMMARY CARDS (Row 1)             */}
          {/* --------------------------------------------------------- */}
          <div className="grid grid-cols-4 gap-2">
            {/* 1. Total Staff */}
            <div className="rounded-[18px] p-2 bg-gradient-to-br from-[#EEFCF0] via-[#E2FBE6] to-[#D2F7D9] border border-white shadow-[0_6px_16px_rgba(22,163,74,0.09)] flex items-center gap-1.5 min-w-0">
              <div className="w-[30px] h-[30px] rounded-full bg-[#DCFCE7] border border-white flex items-center justify-center text-[#16A34A] shrink-0 shadow-2xs">
                <Users className="w-4 h-4" strokeWidth={2.3} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-bold text-slate-700 leading-tight truncate">
                  Total Staff
                </div>
                <div className="text-[15px] font-black text-[#0F172A] tracking-tight leading-none mt-0.5 tabular-nums">
                  {summaryStats.totalStaff}
                </div>
              </div>
            </div>

            {/* 2. Present */}
            <div className="rounded-[18px] p-2 bg-gradient-to-br from-[#EEF5FF] via-[#E2EEFF] to-[#D4E5FF] border border-white shadow-[0_6px_16px_rgba(37,99,235,0.09)] flex items-center gap-1.5 min-w-0">
              <div className="w-[30px] h-[30px] rounded-full bg-[#DBEAFE] border border-white flex items-center justify-center text-[#2563EB] shrink-0 shadow-2xs">
                <CheckCircle2 className="w-4 h-4" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-bold text-slate-700 leading-tight truncate">
                  Present
                </div>
                <div className="text-[15px] font-black text-[#0F172A] tracking-tight leading-none mt-0.5 tabular-nums">
                  {summaryStats.presentCount}
                </div>
              </div>
            </div>

            {/* 3. Absent */}
            <div className="rounded-[18px] p-2 bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7] to-[#FDE68A]/75 border border-white shadow-[0_6px_16px_rgba(217,119,6,0.09)] flex items-center gap-1.5 min-w-0">
              <div className="w-[30px] h-[30px] rounded-full bg-[#FEF3C7] border border-white flex items-center justify-center text-[#D97706] shrink-0 shadow-2xs">
                <XCircle className="w-4 h-4" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-bold text-slate-700 leading-tight truncate">
                  Absent
                </div>
                <div className="text-[15px] font-black text-[#0F172A] tracking-tight leading-none mt-0.5 tabular-nums">
                  {summaryStats.absentCount}
                </div>
              </div>
            </div>

            {/* 4. Attendance Percentage */}
            <div className="rounded-[18px] p-2 bg-gradient-to-br from-[#F8F0FF] via-[#F1E4FF] to-[#E6D4FF] border border-white shadow-[0_6px_16px_rgba(147,51,234,0.09)] flex items-center gap-1.5 min-w-0">
              <div className="w-[30px] h-[30px] rounded-full bg-[#F3E8FF] border border-white flex items-center justify-center text-[#9333EA] shrink-0 shadow-2xs">
                <BarChart2 className="w-4 h-4" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-bold text-slate-700 leading-tight truncate">
                  Attendance
                </div>
                <div className="text-[14px] font-black text-[#0F172A] tracking-tight leading-none mt-0.5 tabular-nums">
                  {summaryStats.attendancePct}%
                </div>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 5. FIVE ADDITIONAL SUMMARY CARDS (Row 2)                  */}
          {/* --------------------------------------------------------- */}
          <div className="grid grid-cols-5 gap-1.5">
            {/* 1. On Time */}
            <div className="rounded-[16px] px-1.5 py-2 bg-gradient-to-br from-[#EEFCF0] via-[#E2FBE6] to-[#D2F7D9] border border-white shadow-2xs flex items-center gap-1 min-w-0">
              <div className="w-[24px] h-[24px] rounded-full bg-[#DCFCE7] border border-white flex items-center justify-center text-[#16A34A] shrink-0">
                <Clock className="w-3.5 h-3.5" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[8px] font-bold text-slate-700 leading-tight truncate">
                  On Time
                </div>
                <div className="text-[13px] font-black text-[#0F172A] leading-none mt-0.5 tabular-nums">
                  {summaryStats.onTimeCount}
                </div>
              </div>
            </div>

            {/* 2. Late In */}
            <div className="rounded-[16px] px-1.5 py-2 bg-gradient-to-br from-[#F8F0FF] via-[#F1E4FF] to-[#E6D4FF] border border-white shadow-2xs flex items-center gap-1 min-w-0">
              <div className="w-[24px] h-[24px] rounded-full bg-[#F3E8FF] border border-white flex items-center justify-center text-[#9333EA] shrink-0">
                <Clock className="w-3.5 h-3.5" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[8px] font-bold text-slate-700 leading-tight truncate">
                  Late In
                </div>
                <div className="text-[13px] font-black text-[#0F172A] leading-none mt-0.5 tabular-nums">
                  {summaryStats.lateInCount}
                </div>
              </div>
            </div>

            {/* 3. Early Out */}
            <div className="rounded-[16px] px-1.5 py-2 bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7] to-[#FDE68A]/75 border border-white shadow-2xs flex items-center gap-1 min-w-0">
              <div className="w-[24px] h-[24px] rounded-full bg-[#FEF3C7] border border-white flex items-center justify-center text-[#D97706] shrink-0">
                <LogOut className="w-3.5 h-3.5" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[8px] font-bold text-slate-700 leading-tight truncate">
                  Early Out
                </div>
                <div className="text-[13px] font-black text-[#0F172A] leading-none mt-0.5 tabular-nums">
                  {summaryStats.earlyOutCount}
                </div>
              </div>
            </div>

            {/* 4. Half Day */}
            <div className="rounded-[16px] px-1.5 py-2 bg-gradient-to-br from-[#FFF0F4] via-[#FFE2EB] to-[#FFD2DF] border border-white shadow-2xs flex items-center gap-1 min-w-0">
              <div className="w-[24px] h-[24px] rounded-full bg-[#FFE4EC] border border-white flex items-center justify-center text-[#E11D48] shrink-0">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="w-3.5 h-3.5"
                  stroke="currentColor"
                  strokeWidth="2.4"
                >
                  <circle cx="12" cy="12" r="9" />
                  <line x1="12" y1="3" x2="12" y2="21" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[8px] font-bold text-[#880E1F] leading-tight truncate">
                  Half Day
                </div>
                <div className="text-[13px] font-black text-[#0F172A] leading-none mt-0.5 tabular-nums">
                  {summaryStats.halfDayCount}
                </div>
              </div>
            </div>

            {/* 5. Leave */}
            <div className="rounded-[16px] px-1.5 py-2 bg-gradient-to-br from-[#EEF5FF] via-[#E2EEFF] to-[#D4E5FF] border border-white shadow-2xs flex items-center gap-1 min-w-0">
              <div className="w-[24px] h-[24px] rounded-full bg-[#DBEAFE] border border-white flex items-center justify-center text-[#2563EB] shrink-0">
                <Calendar className="w-3.5 h-3.5" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[8px] font-bold text-slate-700 leading-tight truncate">
                  Leave
                </div>
                <div className="text-[13px] font-black text-[#0F172A] leading-none mt-0.5 tabular-nums">
                  {summaryStats.leaveCount}
                </div>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 6. ATTENDANCE ANALYTICS (Trend 7 Days + Branch Wise Donut) */}
          {/* --------------------------------------------------------- */}
          <div className="grid grid-cols-12 gap-2.5">
            {/* Left Card: Attendance Trend (Last 7 Days) */}
            <div
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="col-span-6 bg-white/88 border border-white rounded-[22px] p-2.5 shadow-[0_8px_24px_rgba(227,6,19,0.08)] flex flex-col justify-between"
            >
              <div className="flex items-center gap-1.5 mb-2">
                <BarChart3 className="w-4 h-4 text-[#E30613] shrink-0" strokeWidth={2.5} />
                <h3 className="text-[10.5px] font-black text-[#7A0916] tracking-tight truncate">
                  Attendance Trend (Last 7 Days)
                </h3>
              </div>

              <div className="flex items-stretch h-[126px] pt-2">
                {/* Y-Axis Labels */}
                <div className="flex flex-col justify-between pr-1 pb-4 text-[7.5px] font-bold text-slate-600 text-right select-none tabular-nums">
                  <span>100%</span>
                  <span>80%</span>
                  <span>60%</span>
                  <span>40%</span>
                  <span>20%</span>
                  <span>0%</span>
                </div>

                {/* Bars Area */}
                <div className="flex-1 flex flex-col justify-end relative">
                  <div className="absolute inset-x-0 top-0 bottom-4 flex flex-col justify-between pointer-events-none">
                    {[0, 1, 2, 3, 4, 5].map((lineIdx) => (
                      <div
                        key={lineIdx}
                        className={`w-full h-[1px] ${
                          lineIdx === 5 ? 'bg-[#E30613]/40' : 'bg-rose-100/80'
                        }`}
                      />
                    ))}
                  </div>

                  {/* 7 Bars */}
                  <div className="relative z-10 grid grid-cols-7 gap-1 items-end h-full pb-4 pt-3">
                    {trendChartData.map((bar, idx) => {
                      const heightPct = bar.pct > 0 ? Math.max(12, bar.pct) : 4;
                      return (
                        <div
                          key={idx}
                          className="flex flex-col items-center justify-end h-full min-w-0"
                        >
                          <span className="text-[7px] font-black text-[#0F172A] leading-none mb-1 tracking-tighter tabular-nums">
                            {bar.pct}%
                          </span>
                          <div
                            style={{ height: `${heightPct}%` }}
                            className="w-full max-w-[18px] rounded-t-[4px] bg-gradient-to-b from-[#FF1E4E] via-[#FF6688] to-[#FFD6E2] shadow-[0_2px_6px_rgba(227,6,19,0.2)] transition-all duration-300"
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* X-Axis Labels */}
                  <div className="grid grid-cols-7 gap-0.5 pt-1">
                    {trendChartData.map((bar, idx) => (
                      <div
                        key={idx}
                        className="text-[6.8px] font-bold text-slate-700 text-center leading-none truncate"
                      >
                        {bar.label}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: Branch Wise Attendance Donut Chart */}
            <div
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="col-span-6 bg-white/88 border border-white rounded-[22px] p-2.5 shadow-[0_8px_24px_rgba(227,6,19,0.08)] flex flex-col justify-between"
            >
              <div className="flex items-center gap-1.5 mb-1">
                <Calendar className="w-4 h-4 text-[#E30613] shrink-0" strokeWidth={2.4} />
                <h3 className="text-[10.5px] font-black text-[#7A0916] tracking-tight truncate">
                  Branch Wise Attendance
                </h3>
              </div>

              <div className="flex items-center justify-between gap-2 my-auto py-1">
                {/* Donut SVG */}
                <div className="relative w-[92px] h-[92px] shrink-0 flex items-center justify-center">
                  <svg
                    viewBox="0 0 100 100"
                    className="w-full h-full -rotate-90 transform overflow-visible"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r={branchWiseStats.radius}
                      fill="transparent"
                      stroke="#F1F5F9"
                      strokeWidth="15"
                    />
                    {/* Valavanur Segment (Pink/Red) */}
                    {branchWiseStats.valSharePct > 0 && (
                      <circle
                        cx="50"
                        cy="50"
                        r={branchWiseStats.radius}
                        fill="transparent"
                        stroke="#F43F5E"
                        strokeWidth="15"
                        strokeDasharray={branchWiseStats.valDashArray}
                        strokeDashoffset={0}
                        className="transition-all duration-300"
                      />
                    )}
                    {/* Koliyanur Segment (Purple) */}
                    {branchWiseStats.kolSharePct > 0 && (
                      <circle
                        cx="50"
                        cy="50"
                        r={branchWiseStats.radius}
                        fill="transparent"
                        stroke="#9333EA"
                        strokeWidth="15"
                        strokeDasharray={branchWiseStats.kolDashArray}
                        strokeDashoffset={branchWiseStats.kolDashOffset}
                        className="transition-all duration-300"
                      />
                    )}
                  </svg>

                  {/* Center Users Icon + Overall % */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-1">
                    <Users className="w-3.5 h-3.5 text-[#9333EA] mb-0.5" strokeWidth={2.2} />
                    <span className="text-[12px] font-black text-[#0F172A] leading-none tabular-nums">
                      {branchWiseStats.overallPct}%
                    </span>
                    <span className="text-[7.5px] font-bold text-slate-600 mt-0.5 leading-none">
                      Overall
                    </span>
                  </div>
                </div>

                {/* Branch Breakdown Cards */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  {/* Valavanur */}
                  <div className="rounded-xl p-1.5 bg-white/90 border border-rose-100 shadow-2xs">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-[#F43F5E] shrink-0" />
                        <span className="text-[8.5px] font-bold text-slate-800 truncate">
                          Valavanur
                        </span>
                      </div>
                      <span className="text-[8.5px] font-black text-slate-900 tabular-nums">
                        {branchWiseStats.valSharePct}%
                      </span>
                    </div>
                    <div className="text-[8.5px] font-extrabold text-slate-700 pl-3 mt-0.5 tabular-nums">
                      ({branchWiseStats.valPresent} / {branchWiseStats.valTotal})
                    </div>
                  </div>

                  {/* Koliyanur */}
                  <div className="rounded-xl p-1.5 bg-white/90 border border-purple-100 shadow-2xs">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-[#9333EA] shrink-0" />
                        <span className="text-[8.5px] font-bold text-slate-800 truncate">
                          Koliyanur
                        </span>
                      </div>
                      <span className="text-[8.5px] font-black text-slate-900 tabular-nums">
                        {branchWiseStats.kolSharePct}%
                      </span>
                    </div>
                    <div className="text-[8.5px] font-extrabold text-slate-700 pl-3 mt-0.5 tabular-nums">
                      ({branchWiseStats.kolPresent} / {branchWiseStats.kolTotal})
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 7. ATTENDANCE DETAILS TABS (4 TABS)                       */}
          {/* --------------------------------------------------------- */}
          <div
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-full bg-white/90 border border-white rounded-[20px] p-1.5 shadow-[0_6px_20px_rgba(227,6,19,0.08)] flex items-center justify-between"
          >
            <button
              type="button"
              onClick={() => setDetailsTab('list')}
              className={`flex-1 py-2 px-1.5 rounded-[14px] flex items-center justify-center gap-1 text-[10px] font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                detailsTab === 'list'
                  ? 'bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white shadow-[0_4px_12px_rgba(227,6,19,0.3)]'
                  : 'text-[#1E293B] hover:bg-rose-50/70'
              }`}
            >
              <List
                className={`w-3.5 h-3.5 shrink-0 ${
                  detailsTab === 'list' ? 'text-white' : 'text-[#E30613]'
                }`}
                strokeWidth={2.5}
              />
              <span>Attendance List</span>
            </button>

            <button
              type="button"
              onClick={() => setDetailsTab('staff')}
              className={`flex-1 py-2 px-1.5 rounded-[14px] flex items-center justify-center gap-1 text-[10px] font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                detailsTab === 'staff'
                  ? 'bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white shadow-[0_4px_12px_rgba(227,6,19,0.3)]'
                  : 'text-[#1E293B] hover:bg-rose-50/70'
              }`}
            >
              <Users
                className={`w-3.5 h-3.5 shrink-0 ${
                  detailsTab === 'staff' ? 'text-white' : 'text-[#E30613]'
                }`}
                strokeWidth={2.4}
              />
              <span>Staff Wise</span>
            </button>

            <button
              type="button"
              onClick={() => setDetailsTab('branch')}
              className={`flex-1 py-2 px-1.5 rounded-[14px] flex items-center justify-center gap-1 text-[10px] font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                detailsTab === 'branch'
                  ? 'bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white shadow-[0_4px_12px_rgba(227,6,19,0.3)]'
                  : 'text-[#1E293B] hover:bg-rose-50/70'
              }`}
            >
              <Store
                className={`w-3.5 h-3.5 shrink-0 ${
                  detailsTab === 'branch' ? 'text-white' : 'text-[#E30613]'
                }`}
                strokeWidth={2.4}
              />
              <span>Branch Wise</span>
            </button>

            <button
              type="button"
              onClick={() => setDetailsTab('summary')}
              className={`flex-1 py-2 px-1.5 rounded-[14px] flex items-center justify-center gap-1 text-[10px] font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                detailsTab === 'summary'
                  ? 'bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white shadow-[0_4px_12px_rgba(227,6,19,0.3)]'
                  : 'text-[#1E293B] hover:bg-rose-50/70'
              }`}
            >
              <BarChart2
                className={`w-3.5 h-3.5 shrink-0 ${
                  detailsTab === 'summary' ? 'text-white' : 'text-[#E30613]'
                }`}
                strokeWidth={2.4}
              />
              <span>Summary</span>
            </button>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 8. ATTENDANCE TABLE CARD                                  */}
          {/* --------------------------------------------------------- */}
          <div
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-full bg-white/92 border border-white rounded-[22px] overflow-hidden shadow-[0_10px_28px_rgba(227,6,19,0.09)]"
          >
            {/* TAB 1: ATTENDANCE LIST (8 Columns matching Reference Image) */}
            {detailsTab === 'list' && (
              <div className="w-full overflow-x-auto no-scrollbar">
                <div className="min-w-[404px]">
                  {/* Crimson Header */}
                  <div className="grid grid-cols-24 items-center px-2 py-2.5 bg-gradient-to-r from-[#B8061C] via-[#CF0A24] to-[#A50519] text-white text-[9.5px] font-extrabold tracking-tight">
                    <div className="col-span-2 text-center">#</div>
                    <div className="col-span-3 text-left">Staff ID</div>
                    <div className="col-span-5 text-left pl-1">Staff Name</div>
                    <div className="col-span-3 text-left">Branch</div>
                    <div className="col-span-3 text-center">Check In</div>
                    <div className="col-span-3 text-center">Check Out</div>
                    <div className="col-span-2 text-center">Work Hrs</div>
                    <div className="col-span-3 text-center">Status</div>
                  </div>

                  {/* Table Body */}
                  <div className="divide-y divide-rose-100/90">
                    {paginatedAttendanceRows.length === 0 ? (
                      <div className="py-8 px-4 text-center">
                        <p className="text-[12px] font-extrabold text-slate-600">
                          No attendance records found for {activePeriodLabel}
                        </p>
                      </div>
                    ) : (
                      paginatedAttendanceRows.map((row, idx) => {
                        const serialNo = (currentPage - 1) * PAGE_SIZE + idx + 1;
                        return (
                          <div
                            key={`${row.id}_${idx}`}
                            className="grid grid-cols-24 items-center px-2 py-2.5 text-[9.5px] hover:bg-rose-50/40 transition-colors"
                          >
                            {/* # Serial Circle */}
                            <div className="col-span-2 flex justify-center">
                              <span className="w-5 h-5 rounded-full bg-[#FFD9E4] text-[#99081B] text-[9.5px] font-black flex items-center justify-center tabular-nums">
                                {serialNo}
                              </span>
                            </div>

                            {/* Staff ID */}
                            <div className="col-span-3 font-black text-[#0F172A] tracking-tight tabular-nums truncate">
                              {row.staffId}
                            </div>

                            {/* Staff Name + Circular Profile Photo */}
                            <div className="col-span-5 flex items-center gap-1.5 min-w-0 pl-0.5 pr-1">
                              <div className="w-7 h-7 rounded-full overflow-hidden bg-gradient-to-b from-[#FFE4E6] to-[#FECDD3] border border-white shadow-2xs shrink-0">
                                <img
                                  src={row.profileImage}
                                  alt={row.staffName}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover object-top"
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="font-black text-[#0F172A] truncate text-[10px] leading-tight">
                                  {row.staffName}
                                </div>
                                {periodMode !== 'Daily' && (
                                  <div className="text-[7.5px] font-semibold text-slate-500 leading-none mt-0.5">
                                    {row.displayDate}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Branch */}
                            <div className="col-span-3 font-semibold text-slate-700 truncate text-[9.5px]">
                              {row.branchLabel}
                            </div>

                            {/* Check In */}
                            <div className="col-span-3 text-center font-bold text-[#0F172A] tabular-nums text-[9px]">
                              {row.checkInDisplay}
                            </div>

                            {/* Check Out */}
                            <div className="col-span-3 text-center font-bold text-[#0F172A] tabular-nums text-[9px]">
                              {row.checkOutDisplay}
                            </div>

                            {/* Work Hrs */}
                            <div className="col-span-2 text-center font-black text-[#0F172A] tabular-nums text-[9.5px]">
                              {row.workHrsColon}
                            </div>

                            {/* Status */}
                            <div className="col-span-3 flex justify-center">
                              {renderAttendanceStatusBadge(row.status)}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: STAFF WISE */}
            {detailsTab === 'staff' && (
              <div>
                <div className="grid grid-cols-24 items-center px-2.5 py-2.5 bg-gradient-to-r from-[#B8061C] via-[#CF0A24] to-[#A50519] text-white text-[9.5px] font-extrabold tracking-tight">
                  <div className="col-span-3 text-left">ID</div>
                  <div className="col-span-6 text-left">Staff</div>
                  <div className="col-span-4 text-left">Branch</div>
                  <div className="col-span-2 text-center">Pres</div>
                  <div className="col-span-2 text-center">Abs</div>
                  <div className="col-span-2 text-center">Late</div>
                  <div className="col-span-2 text-center">Hrs</div>
                  <div className="col-span-3 text-right">Rate</div>
                </div>
                <div className="divide-y divide-rose-100/90">
                  {staffWiseSummaryRows.map((s) => (
                    <div
                      key={s.staffId}
                      className="grid grid-cols-24 items-center px-2.5 py-2.5 text-[9.5px] hover:bg-rose-50/40"
                    >
                      <div className="col-span-3 font-black text-[#0F172A] tabular-nums">
                        {s.staffId}
                      </div>
                      <div className="col-span-6 flex items-center gap-1.5 min-w-0 pr-1">
                        <img
                          src={s.profileImage}
                          alt={s.staffName}
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-cover object-top border border-rose-200 shrink-0"
                        />
                        <span className="font-black text-[#0F172A] truncate">
                          {s.staffName}
                        </span>
                      </div>
                      <div className="col-span-4 font-semibold text-slate-700 truncate">
                        {s.branchLabel}
                      </div>
                      <div className="col-span-2 text-center font-black text-[#16A34A] tabular-nums">
                        {s.present}
                      </div>
                      <div className="col-span-2 text-center font-bold text-[#E11D48] tabular-nums">
                        {s.absent}
                      </div>
                      <div className="col-span-2 text-center font-bold text-[#D97706] tabular-nums">
                        {s.late}
                      </div>
                      <div className="col-span-2 text-center font-bold text-slate-800 tabular-nums">
                        {s.totalHrs}
                      </div>
                      <div className="col-span-3 text-right font-black text-[#9333EA] tabular-nums">
                        {s.attPct}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: BRANCH WISE */}
            {detailsTab === 'branch' && (
              <div>
                <div className="grid grid-cols-12 items-center px-3 py-2.5 bg-gradient-to-r from-[#B8061C] via-[#CF0A24] to-[#A50519] text-white text-[10px] font-extrabold tracking-tight">
                  <div className="col-span-4 text-left">Branch</div>
                  <div className="col-span-2 text-center">Staff</div>
                  <div className="col-span-2 text-center">Present</div>
                  <div className="col-span-2 text-center">Absent</div>
                  <div className="col-span-2 text-right">Attendance</div>
                </div>
                <div className="divide-y divide-rose-100/90">
                  {branchWiseTableRows.map((b) => (
                    <div
                      key={b.branchId}
                      className="grid grid-cols-12 items-center px-3 py-3 text-[10.5px] hover:bg-rose-50/40"
                    >
                      <div className="col-span-4 font-black text-[#0F172A] truncate">
                        {b.branchName}
                      </div>
                      <div className="col-span-2 text-center font-extrabold text-slate-800 tabular-nums">
                        {b.staffCount}
                      </div>
                      <div className="col-span-2 text-center font-black text-[#16A34A] tabular-nums">
                        {b.present}
                      </div>
                      <div className="col-span-2 text-center font-bold text-[#E11D48] tabular-nums">
                        {b.absent}
                      </div>
                      <div className="col-span-2 text-right font-black text-[#9333EA] tabular-nums">
                        {b.attendancePct}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: SUMMARY */}
            {detailsTab === 'summary' && (
              <div>
                <div className="grid grid-cols-12 items-center px-3 py-2.5 bg-gradient-to-r from-[#B8061C] via-[#CF0A24] to-[#A50519] text-white text-[10px] font-extrabold tracking-tight">
                  <div className="col-span-7 text-left">Attendance Metric</div>
                  <div className="col-span-5 text-right">Count / Value</div>
                </div>
                <div className="divide-y divide-rose-100/90 text-[10.5px]">
                  {[
                    { label: 'Total Eligible Staff', val: String(summaryStats.totalStaff) },
                    { label: 'Present Count', val: String(summaryStats.presentCount) },
                    { label: 'Absent Count', val: String(summaryStats.absentCount) },
                    { label: 'Attendance Percentage', val: `${summaryStats.attendancePct}%` },
                    { label: 'On Time Check-Ins (≤ 09:05 AM)', val: String(summaryStats.onTimeCount) },
                    { label: 'Late Check-Ins (> 09:05 AM)', val: String(summaryStats.lateInCount) },
                    { label: 'Early Check-Outs', val: String(summaryStats.earlyOutCount) },
                    { label: 'Half Day Records', val: String(summaryStats.halfDayCount) },
                    { label: 'Approved Leaves', val: String(summaryStats.leaveCount) },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="grid grid-cols-12 items-center px-3 py-2.5 hover:bg-rose-50/40"
                    >
                      <div className="col-span-7 font-bold text-slate-700">{item.label}</div>
                      <div className="col-span-5 text-right font-black text-[#0F172A] tabular-nums">
                        {item.val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Pagination Footer for Attendance List */}
            {detailsTab === 'list' && totalPages > 1 && (
              <div className="flex items-center justify-between px-3 py-2 bg-rose-50/60 border-t border-rose-100 text-[10.5px] font-bold text-slate-700">
                <span>
                  Page {currentPage} of {totalPages} ({periodAttendanceRows.length} records)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="w-6 h-6 rounded-lg bg-white border border-rose-200 flex items-center justify-center text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="w-6 h-6 rounded-lg bg-white border border-rose-200 flex items-center justify-center text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* --------------------------------------------------------- */}
          {/* 9. DOWNLOAD SECTION (Download PDF | Download Excel)       */}
          {/* --------------------------------------------------------- */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            {/* Download PDF Button */}
            <button
              type="button"
              onClick={handleDownloadPDF}
              className="h-[46px] rounded-full bg-white hover:bg-rose-50/50 active:scale-98 border-[1.8px] border-[#E30613] shadow-[0_6px_18px_rgba(227,6,19,0.12)] flex items-center justify-center gap-2.5 cursor-pointer transition-all"
            >
              <div className="w-6 h-7 rounded-[5px] border-[1.8px] border-[#E30613] flex flex-col items-center justify-center bg-rose-50/60 shrink-0">
                <span className="text-[7px] font-black text-[#E30613] leading-none">PDF</span>
              </div>
              <span className="text-[14px] font-black text-[#B8061C] tracking-tight">
                Download PDF
              </span>
            </button>

            {/* Download Excel Button */}
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="h-[46px] rounded-full bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] hover:brightness-105 active:scale-98 border border-white/40 shadow-[0_8px_22px_rgba(227,6,19,0.32)] flex items-center justify-center gap-2.5 cursor-pointer transition-all text-white"
            >
              <div className="w-6 h-7 rounded-[5px] border-[1.8px] border-white flex flex-col items-center justify-center bg-white/15 shrink-0">
                <span className="text-[9px] font-black text-white leading-none">X</span>
              </div>
              <span className="text-[14px] font-black text-white tracking-tight">
                Download Excel
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
