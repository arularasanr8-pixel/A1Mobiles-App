import {
  canonicalizeStaffId,
  getStaffIdAliases,
  normalizeCanonicalBranch,
  resolveStaffDefaultAvatar,
} from '../context/RealtimeDataContext';
import type { StaffDirectoryRecord } from '../components/settings/SettingsSubpageShell';
import {
  calculateDurationFromTimes,
  LATE_THRESHOLD_MINUTES,
  timeStringToMinutes,
} from './attendanceUtils';

export type AdminAttendanceStatus =
  | 'Present'
  | 'Late'
  | 'Absent'
  | 'Leave'
  | 'Half Day';

export interface AdminStaffDailyRow {
  sNo: number;
  staffId: string;
  displayStaffId: string;
  staffName: string;
  designation: string;
  profileImage: string;
  branchId: 'main_branch' | 'branch_2';
  branchName: 'Koliyanur' | 'Valavanur';
  branchFullName: 'Koliyanur Branch' | 'Valavanur Branch';
  checkInDisplay: string;
  checkOutDisplay: string;
  workedDisplay: string;
  workedMinutes: number;
  status: AdminAttendanceStatus;
  hasCheckedIn: boolean;
  hasCheckedOut: boolean;
  rawRecord: any | null;
}

export interface BranchAttendanceSummary {
  branchId: 'main_branch' | 'branch_2';
  branchName: 'Koliyanur' | 'Valavanur';
  branchFullName: 'Koliyanur Branch' | 'Valavanur Branch';
  totalStaff: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  leaveCount: number;
  halfDayCount: number;
  attendedCount: number; // Present + Late + Half Day
  attendancePct: number;
}

export interface AdminAttendanceOverviewStats {
  totalStaff: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  leaveCount: number;
  halfDayCount: number;
  attendedCount: number;
  presentRatePct: number;
  onTimePct: number;
  latePct: number;
  absentPct: number;
  leavePct: number;
  koliyanur: BranchAttendanceSummary;
  valavanur: BranchAttendanceSummary;
}

export interface AdminStaffMonthlyRow {
  sNo: number;
  staffId: string;
  displayStaffId: string;
  staffName: string;
  designation: string;
  profileImage: string;
  branchId: 'main_branch' | 'branch_2';
  branchName: 'Koliyanur' | 'Valavanur';
  presentDays: number;
  lateDays: number;
  absentDays: number;
  leaveDays: number;
  halfDays: number;
  totalWorkedMinutes: number;
  totalWorkedDisplay: string;
  attendancePct: number;
}

/**
 * Strict Admin role detector.
 */
export function isAdminRole(user?: any): boolean {
  if (!user) return false;
  return String(user.role || '').toLowerCase().trim() === 'admin';
}

/**
 * Format local Date object to YYYY-MM-DD without UTC offset drift.
 */
export function toLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Format YYYY-MM-DD into "21 Nov 2026".
 */
export function formatIsoToShortDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '--';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  if (isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Extract canonical YYYY-MM-DD date string from any Firestore attendance record.
 */
export function extractAttendanceRecordIsoDate(rec: any): string {
  if (!rec) return '';

  // 1. Check explicit YYYY-MM-DD suffix in document ID (e.g. STF001_2026-11-21)
  const rawId = String(rec._docId || rec.id || '').trim();
  const idMatch = rawId.match(/(\d{4}-\d{2}-\d{2})$/);
  if (idMatch) return idMatch[1];

  const rawDate = rec.date || rec.attendanceDate || rec.createdAt || rec.timestamp;
  if (!rawDate) return '';

  if (typeof rawDate === 'object') {
    if (typeof rawDate.toDate === 'function') {
      try {
        const d = rawDate.toDate();
        if (d instanceof Date && !isNaN(d.getTime())) return toLocalIsoDate(d);
      } catch {
        // ignore
      }
    }
    if (typeof rawDate.seconds === 'number') {
      const d = new Date(rawDate.seconds * 1000);
      if (!isNaN(d.getTime())) return toLocalIsoDate(d);
    }
  }

  const str = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }

  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return toLocalIsoDate(parsed);
  }

  return '';
}

function isValidTimeVal(val?: any): boolean {
  if (!val) return false;
  const s = String(val).trim();
  if (!s) return false;
  const lower = s.toLowerCase();
  return (
    s !== '--' &&
    s !== '--:--' &&
    s !== '--:-- --' &&
    lower !== 'n/a' &&
    lower !== 'missing' &&
    lower !== 'none'
  );
}

/**
 * Filter active non-admin staff from the live Firestore staff directory,
 * sorted cleanly by canonical staff ID.
 */
export function getActiveStaffList(staffDirectory: StaffDirectoryRecord[]): StaffDirectoryRecord[] {
  return (staffDirectory || [])
    .filter((s) => {
      if (!s) return false;
      if (String(s.role || '').toLowerCase() === 'admin') return false;
      const cid = canonicalizeStaffId(s.staffId || s.id);
      if (cid === 'ADM001' || cid === 'ADMIN001') return false;
      if (s.status === false) return false;
      return true;
    })
    .sort((a, b) => {
      const idA = canonicalizeStaffId(a.staffId || a.id);
      const idB = canonicalizeStaffId(b.staffId || b.id);
      return idA.localeCompare(idB, undefined, { numeric: true });
    });
}

function matchRecordToStaff(rec: any, staff: StaffDirectoryRecord): boolean {
  const canonicalId = canonicalizeStaffId(staff.staffId || staff.id);
  const aliases = new Set(
    [
      canonicalId,
      staff.staffId,
      staff.id,
      ...getStaffIdAliases(canonicalId),
      ...getStaffIdAliases(staff.staffId || ''),
    ]
      .filter(Boolean)
      .map((x) => String(x).trim().toUpperCase())
  );

  const recCandidates = [
    rec.employeeId,
    rec.staffId,
    rec.userId,
    canonicalizeStaffId(rec.employeeId || rec.staffId || ''),
  ]
    .filter(Boolean)
    .map((x) => String(x).trim().toUpperCase());

  if (recCandidates.some((c) => aliases.has(c))) {
    return true;
  }

  // Fallback check on doc ID prefix like "STF001_2026-11-21"
  const docIdUpper = String(rec._docId || rec.id || '').trim().toUpperCase();
  if (docIdUpper) {
    const prefix = docIdUpper.split('_')[0];
    if (prefix && aliases.has(canonicalizeStaffId(prefix))) {
      return true;
    }
  }

  // Fallback check by exact staff name match
  const recName = String(rec.employeeName || rec.staffName || rec.name || '')
    .trim()
    .toLowerCase();
  const staffName = String(staff.name || '').trim().toLowerCase();
  if (recName && staffName && recName === staffName) {
    return true;
  }

  return false;
}

function formatDisplayStaffCode(canonicalId: string): string {
  const upper = String(canonicalId || '').trim().toUpperCase();
  if (/^STF00(\d+)$/.test(upper)) {
    return upper.replace(/^STF00/, 'staff00');
  }
  return upper.toLowerCase();
}

function formatShortDesignation(designation?: string): string {
  const raw = String(designation || '').trim();
  if (!raw) return 'Staff';
  const lower = raw.toLowerCase();
  if (lower.includes('sales') && lower.includes('service')) return 'Sales & Service';
  if (lower.includes('sales')) return 'Sales';
  if (lower.includes('service') || lower.includes('tech') || lower.includes('repair')) return 'Service';
  return raw;
}

/**
 * Build live per-staff attendance rows for any selected date (YYYY-MM-DD).
 */
export function buildDailyStaffAttendanceRows(
  staffDirectory: StaffDirectoryRecord[],
  attendanceRecords: any[],
  targetIsoDate: string
): AdminStaffDailyRow[] {
  const activeStaff = getActiveStaffList(staffDirectory);
  const dateRecords = (attendanceRecords || []).filter(
    (rec) => extractAttendanceRecordIsoDate(rec) === targetIsoDate
  );

  return activeStaff.map((staff, idx) => {
    const canonicalId = canonicalizeStaffId(staff.staffId || staff.id);
    const matched =
      dateRecords.find((rec) => matchRecordToStaff(rec, staff)) || null;

    const normBranch = normalizeCanonicalBranch(
      matched?.branch || staff.branch || 'main_branch'
    );
    const branchId: 'main_branch' | 'branch_2' =
      normBranch === 'branch_2' ? 'branch_2' : 'main_branch';
    const branchName: 'Koliyanur' | 'Valavanur' =
      branchId === 'branch_2' ? 'Valavanur' : 'Koliyanur';
    const branchFullName: 'Koliyanur Branch' | 'Valavanur Branch' =
      branchId === 'branch_2' ? 'Valavanur Branch' : 'Koliyanur Branch';

    const rawCheckIn = matched?.checkInTime || matched?.checkIn || '';
    const rawCheckOut = matched?.checkOutTime || matched?.checkOut || '';
    const hasCheckedIn = isValidTimeVal(rawCheckIn);
    const hasCheckedOut = isValidTimeVal(rawCheckOut);

    const checkInDisplay = hasCheckedIn ? String(rawCheckIn).trim() : '--';
    const checkOutDisplay = hasCheckedOut ? String(rawCheckOut).trim() : '--';

    // Determine status strictly from live Firestore record & check-in time rules
    const rawStatus = String(matched?.status || '').trim().toLowerCase();
    let status: AdminAttendanceStatus = 'Absent';

    if (!matched) {
      status = 'Absent';
    } else if (rawStatus.includes('leave')) {
      status = 'Leave';
    } else if (rawStatus.includes('half')) {
      status = 'Half Day';
    } else if (rawStatus.includes('absent') && !hasCheckedIn) {
      status = 'Absent';
    } else if (hasCheckedIn) {
      const inMins = timeStringToMinutes(checkInDisplay);
      if (rawStatus.includes('late') || (inMins !== null && inMins > LATE_THRESHOLD_MINUTES)) {
        status = 'Late';
      } else {
        status = 'Present';
      }
    } else if (rawStatus.includes('present') || rawStatus.includes('completed')) {
      status = 'Present';
    } else if (rawStatus.includes('late')) {
      status = 'Late';
    } else {
      status = 'Absent';
    }

    // Calculate worked duration cleanly
    let workedMinutes = 0;
    let workedDisplay = '--';

    if (status === 'Leave' || status === 'Absent') {
      workedMinutes = 0;
      workedDisplay = '--';
    } else if (hasCheckedIn && hasCheckedOut) {
      if (
        matched?.checkInTimestamp &&
        matched?.checkOutTimestamp &&
        Number(matched.checkOutTimestamp) > Number(matched.checkInTimestamp)
      ) {
        workedMinutes = Math.floor(
          (Number(matched.checkOutTimestamp) - Number(matched.checkInTimestamp)) / 60000
        );
        const h = Math.floor(workedMinutes / 60);
        const m = workedMinutes % 60;
        workedDisplay = `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
      } else {
        const calc = calculateDurationFromTimes(checkInDisplay, checkOutDisplay);
        workedMinutes = calc.durationMins;
        workedDisplay = calc.workingHours;
      }
    } else if (hasCheckedIn && !hasCheckedOut) {
      // Live elapsed time if viewing today, otherwise "--"
      const todayIso = toLocalIsoDate(new Date());
      if (targetIsoDate === todayIso) {
        const now = new Date();
        const nowMins = now.getHours() * 60 + now.getMinutes();
        const inMins = timeStringToMinutes(checkInDisplay);
        if (inMins !== null && nowMins >= inMins) {
          workedMinutes = nowMins - inMins;
          const h = Math.floor(workedMinutes / 60);
          const m = workedMinutes % 60;
          workedDisplay = `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
        } else {
          workedDisplay = 'Live';
        }
      } else {
        workedDisplay = '--';
      }
    }

    return {
      sNo: idx + 1,
      staffId: canonicalId,
      displayStaffId: formatDisplayStaffCode(canonicalId),
      staffName: staff.name || canonicalId,
      designation: formatShortDesignation(staff.designation),
      profileImage:
        staff.profileImage || resolveStaffDefaultAvatar(canonicalId || staff.name, 'staff'),
      branchId,
      branchName,
      branchFullName,
      checkInDisplay,
      checkOutDisplay,
      workedDisplay,
      workedMinutes,
      status,
      hasCheckedIn,
      hasCheckedOut,
      rawRecord: matched,
    };
  });
}

function buildBranchSummary(
  branchId: 'main_branch' | 'branch_2',
  rows: AdminStaffDailyRow[]
): BranchAttendanceSummary {
  const branchRows = rows.filter((r) => r.branchId === branchId);
  const totalStaff = branchRows.length;
  const presentCount = branchRows.filter((r) => r.status === 'Present').length;
  const lateCount = branchRows.filter((r) => r.status === 'Late').length;
  const halfDayCount = branchRows.filter((r) => r.status === 'Half Day').length;
  const leaveCount = branchRows.filter((r) => r.status === 'Leave').length;
  const absentCount = branchRows.filter((r) => r.status === 'Absent').length;
  const attendedCount = presentCount + lateCount + halfDayCount;
  const attendancePct = totalStaff > 0 ? Math.round((attendedCount / totalStaff) * 100) : 0;

  return {
    branchId,
    branchName: branchId === 'branch_2' ? 'Valavanur' : 'Koliyanur',
    branchFullName: branchId === 'branch_2' ? 'Valavanur Branch' : 'Koliyanur Branch',
    totalStaff,
    presentCount,
    lateCount,
    absentCount,
    leaveCount,
    halfDayCount,
    attendedCount,
    attendancePct,
  };
}

/**
 * Compute overview KPIs, percentages, and Koliyanur / Valavanur branch summaries.
 */
export function computeAttendanceOverviewStats(
  rows: AdminStaffDailyRow[]
): AdminAttendanceOverviewStats {
  const totalStaff = rows.length;
  const presentCount = rows.filter((r) => r.status === 'Present').length;
  const lateCount = rows.filter((r) => r.status === 'Late').length;
  const halfDayCount = rows.filter((r) => r.status === 'Half Day').length;
  const leaveCount = rows.filter((r) => r.status === 'Leave').length;
  const absentCount = rows.filter((r) => r.status === 'Absent').length;
  const attendedCount = presentCount + lateCount + halfDayCount;

  const pct = (count: number) => (totalStaff > 0 ? Math.round((count / totalStaff) * 100) : 0);

  return {
    totalStaff,
    presentCount,
    lateCount,
    absentCount,
    leaveCount,
    halfDayCount,
    attendedCount,
    presentRatePct: pct(attendedCount),
    onTimePct: pct(presentCount),
    latePct: pct(lateCount),
    absentPct: pct(absentCount),
    leavePct: pct(leaveCount),
    koliyanur: buildBranchSummary('main_branch', rows),
    valavanur: buildBranchSummary('branch_2', rows),
  };
}

/**
 * Compute monthly attendance summary per staff member for the selected YYYY-MM prefix.
 */
export function buildMonthlyStaffSummaryRows(
  staffDirectory: StaffDirectoryRecord[],
  attendanceRecords: any[],
  yearMonthPrefix: string // "YYYY-MM"
): AdminStaffMonthlyRow[] {
  const activeStaff = getActiveStaffList(staffDirectory);
  const monthRecords = (attendanceRecords || []).filter((rec) => {
    const iso = extractAttendanceRecordIsoDate(rec);
    return iso.startsWith(yearMonthPrefix);
  });

  // Count elapsed days in month (up to today if current month)
  const [yStr, mStr] = yearMonthPrefix.split('-');
  const yr = Number(yStr);
  const mo = Number(mStr);
  const now = new Date();
  const isCurrentMonth = now.getFullYear() === yr && now.getMonth() + 1 === mo;
  const totalDaysInMonth = new Date(yr, mo, 0).getDate();
  const elapsedDays = isCurrentMonth ? now.getDate() : totalDaysInMonth;

  return activeStaff.map((staff, idx) => {
    const canonicalId = canonicalizeStaffId(staff.staffId || staff.id);
    const normBranch = normalizeCanonicalBranch(staff.branch || 'main_branch');
    const branchId: 'main_branch' | 'branch_2' =
      normBranch === 'branch_2' ? 'branch_2' : 'main_branch';

    // Deduplicate per date for this staff member
    const byDate = new Map<string, any>();
    monthRecords.forEach((rec) => {
      if (matchRecordToStaff(rec, staff)) {
        const d = extractAttendanceRecordIsoDate(rec);
        if (d) byDate.set(d, rec);
      }
    });

    let presentDays = 0;
    let lateDays = 0;
    let leaveDays = 0;
    let halfDays = 0;
    let explicitAbsentDays = 0;
    let totalWorkedMinutes = 0;

    byDate.forEach((rec) => {
      const rawStatus = String(rec.status || '').trim().toLowerCase();
      const rawIn = rec.checkInTime || rec.checkIn || '';
      const rawOut = rec.checkOutTime || rec.checkOut || '';
      const hasIn = isValidTimeVal(rawIn);
      const hasOut = isValidTimeVal(rawOut);

      if (rawStatus.includes('leave')) {
        leaveDays += 1;
      } else if (rawStatus.includes('half')) {
        halfDays += 1;
      } else if (rawStatus.includes('absent') && !hasIn) {
        explicitAbsentDays += 1;
      } else if (hasIn) {
        const inMins = timeStringToMinutes(String(rawIn));
        if (rawStatus.includes('late') || (inMins !== null && inMins > LATE_THRESHOLD_MINUTES)) {
          lateDays += 1;
        } else {
          presentDays += 1;
        }
      } else if (rawStatus.includes('present') || rawStatus.includes('completed')) {
        presentDays += 1;
      } else if (rawStatus.includes('late')) {
        lateDays += 1;
      } else {
        explicitAbsentDays += 1;
      }

      if (hasIn && hasOut) {
        const calc = calculateDurationFromTimes(String(rawIn), String(rawOut));
        totalWorkedMinutes += calc.durationMins;
      } else if (Number(rec.durationMins) > 0) {
        totalWorkedMinutes += Number(rec.durationMins);
      }
    });

    const recordedDays = presentDays + lateDays + halfDays + leaveDays + explicitAbsentDays;
    const unloggedAbsent = Math.max(0, elapsedDays - recordedDays);
    const absentDays = explicitAbsentDays + unloggedAbsent;
    const attendedDays = presentDays + lateDays + halfDays * 0.5;
    const attendancePct =
      elapsedDays > 0 ? Math.min(100, Math.round((attendedDays / elapsedDays) * 100)) : 0;

    const totalH = Math.floor(totalWorkedMinutes / 60);
    const totalM = totalWorkedMinutes % 60;
    const totalWorkedDisplay =
      totalWorkedMinutes > 0 ? `${totalH}h ${String(totalM).padStart(2, '0')}m` : '0h 00m';

    return {
      sNo: idx + 1,
      staffId: canonicalId,
      displayStaffId: formatDisplayStaffCode(canonicalId),
      staffName: staff.name || canonicalId,
      designation: formatShortDesignation(staff.designation),
      profileImage:
        staff.profileImage || resolveStaffDefaultAvatar(canonicalId || staff.name, 'staff'),
      branchId,
      branchName: branchId === 'branch_2' ? 'Valavanur' : 'Koliyanur',
      presentDays,
      lateDays,
      absentDays,
      leaveDays,
      halfDays,
      totalWorkedMinutes,
      totalWorkedDisplay,
      attendancePct,
    };
  });
}
