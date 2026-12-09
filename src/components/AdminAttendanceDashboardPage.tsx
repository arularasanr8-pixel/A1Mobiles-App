import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Search,
  Users,
  X,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { AppTopBar } from './AppTopBar';
import { AttendanceReportsPage } from './AttendanceReportsPage';
import {
  useRealtimeData,
  canonicalizeStaffId,
  normalizeCanonicalBranch,
  resolveStaffDefaultAvatar,
} from '../context/RealtimeDataContext';
import {
  approveAttendanceOrLeaveRequest,
  rejectAttendanceOrLeaveRequest,
} from '../services/attendanceApprovalService';
import {
  AdminAttendanceStatus,
  AdminStaffDailyRow,
  BranchAttendanceSummary,
  buildDailyStaffAttendanceRows,
  buildMonthlyStaffSummaryRows,
  computeAttendanceOverviewStats,
  formatIsoToShortDate,
  isAdminRole,
  toLocalIsoDate,
} from '../utils/adminAttendanceHelpers';

export interface AdminAttendanceDashboardPageProps {
  currentUser?: any;
  onBack?: () => void;
  onNavigate?: (tab: string) => void;
  unreadNotificationsCount?: number;
  attendanceRecords?: any[];
}

type AdminTabType = 'staff' | 'requests' | 'branch' | 'summary' | 'reports';
type BranchFilterType = 'all' | 'main_branch' | 'branch_2';
type StatusFilterType = 'All' | AdminAttendanceStatus;

const STATUS_STYLE_MAP: Record<
  AdminAttendanceStatus,
  { bg: string; text: string; border: string; iconBg: string; dot: string }
> = {
  Present: {
    bg: 'bg-emerald-50/95',
    text: 'text-emerald-800',
    border: 'border-emerald-200/80',
    iconBg: 'bg-emerald-500 text-white',
    dot: 'bg-emerald-500',
  },
  Late: {
    bg: 'bg-amber-50/95',
    text: 'text-amber-800',
    border: 'border-amber-200/80',
    iconBg: 'bg-amber-500 text-white',
    dot: 'bg-amber-500',
  },
  Absent: {
    bg: 'bg-rose-50/95',
    text: 'text-rose-800',
    border: 'border-rose-200/80',
    iconBg: 'bg-rose-500 text-white',
    dot: 'bg-rose-500',
  },
  Leave: {
    bg: 'bg-pink-50/95',
    text: 'text-pink-800',
    border: 'border-pink-200/80',
    iconBg: 'bg-pink-500 text-white',
    dot: 'bg-pink-500',
  },
  'Half Day': {
    bg: 'bg-purple-50/95',
    text: 'text-purple-800',
    border: 'border-purple-200/80',
    iconBg: 'bg-purple-500 text-white',
    dot: 'bg-purple-500',
  },
};

const StaffAvatar: React.FC<{ src: string; name: string }> = ({ src, name }) => {
  const [failed, setFailed] = useState(false);
  const initials = (name || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  if (!src || failed) {
    return (
      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#F43F5E] to-[#BE123C] text-white text-[10.5px] font-black flex items-center justify-center shrink-0 ring-2 ring-white shadow-xs">
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-8 h-8 rounded-full object-cover object-top bg-rose-50 shrink-0 ring-2 ring-white shadow-xs"
    />
  );
};

const StatusPillBadge: React.FC<{ status: AdminAttendanceStatus }> = ({ status }) => {
  const cfg = STATUS_STYLE_MAP[status] || STATUS_STYLE_MAP.Absent;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10.5px] font-extrabold leading-none whitespace-nowrap ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 ${cfg.iconBg}`}>
        {status === 'Present' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
        {status === 'Late' && <Clock className="w-2.5 h-2.5 stroke-[2.8]" />}
        {status === 'Absent' && <X className="w-2.5 h-2.5 stroke-[3]" />}
        {status === 'Leave' && <Calendar className="w-2 h-2 stroke-[2.6]" />}
        {status === 'Half Day' && <Clock className="w-2 h-2 stroke-[2.6]" />}
      </span>
      <span>{status}</span>
    </span>
  );
};

export default function AdminAttendanceDashboardPage(props: AdminAttendanceDashboardPageProps) {
  // Strict defensive role guard: never expose all-staff admin view to non-admin accounts
  if (!isAdminRole(props.currentUser)) {
    return null;
  }
  return <AdminAttendanceDashboardContent {...props} />;
}

function AdminAttendanceDashboardContent({
  currentUser,
  onBack,
  onNavigate,
  unreadNotificationsCount = 0,
  attendanceRecords: parentRecords,
}: AdminAttendanceDashboardPageProps) {
  const {
    staffDirectory,
    attendanceRecords: rtAttendanceRecords,
    leaveRequests,
    shopDetails,
  } = useRealtimeData();

  const liveAttendanceRecords =
    rtAttendanceRecords.length > 0 ? rtAttendanceRecords : parentRecords || [];

  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const [selectedIsoDate, setSelectedIsoDate] = useState<string>(() => toLocalIsoDate(new Date()));
  const [isDatePopoverOpen, setIsDatePopoverOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<AdminTabType>('staff');
  const [leaveFilterStatus, setLeaveFilterStatus] = useState<'All' | 'Pending' | 'Approved' | 'Rejected'>('All');
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);

  // Table Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [branchFilter, setBranchFilter] = useState<BranchFilterType>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterType>('All');

  // Branch View selected branch focus
  const [selectedBranchFocus, setSelectedBranchFocus] = useState<BranchFilterType>('all');

  // Monthly Summary Month Selector (YYYY-MM)
  const [summaryMonthYm, setSummaryMonthYm] = useState<string>(() =>
    toLocalIsoDate(new Date()).slice(0, 7)
  );

  // Sub-modals / Reports navigation
  const [isFullReportsOpen, setIsFullReportsOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2800);
  };

  // All leave requests sorted Pending first, then newest
  const allLeaveRequests = useMemo(() => {
    const list = (leaveRequests || []).filter(
      (r) => r.requestType === 'leave' || !r.requestType || r.requestedStatus === 'Leave'
    );
    const rank = (st?: string) => {
      const s = String(st || '').toLowerCase();
      if (s === 'pending') return 0;
      if (s === 'approved') return 1;
      return 2;
    };
    return [...list].sort((a, b) => {
      const rDiff = rank(a.status) - rank(b.status);
      if (rDiff !== 0) return rDiff;
      const ta = Number(a.createdAtMs) || (a.createdAt ? new Date(a.createdAt).getTime() : 0) || 0;
      const tb = Number(b.createdAtMs) || (b.createdAt ? new Date(b.createdAt).getTime() : 0) || 0;
      return tb - ta;
    });
  }, [leaveRequests]);

  const pendingLeaveRequests = useMemo(
    () => allLeaveRequests.filter((r) => String(r.status || '').toLowerCase() === 'pending'),
    [allLeaveRequests]
  );

  const filteredLeaveRequests = useMemo(() => {
    if (leaveFilterStatus === 'All') return allLeaveRequests;
    return allLeaveRequests.filter(
      (r) => String(r.status || '').toLowerCase() === leaveFilterStatus.toLowerCase()
    );
  }, [allLeaveRequests, leaveFilterStatus]);

  const handleApproveLeaveRequest = async (req: any) => {
    if (processingRequestId) return;
    setProcessingRequestId(req.id);
    try {
      await approveAttendanceOrLeaveRequest(req, currentUser);
      showToast(`Leave approved for ${req.employeeName || req.staffId}`);
    } catch (err) {
      console.error('Admin leave approval failed:', err);
      showToast('Failed to approve leave request');
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleRejectLeaveRequest = async (req: any) => {
    if (processingRequestId) return;
    setProcessingRequestId(req.id);
    try {
      await rejectAttendanceOrLeaveRequest(req, currentUser);
      showToast(`Leave declined for ${req.employeeName || req.staffId}`);
    } catch (err) {
      console.error('Admin leave rejection failed:', err);
      showToast('Failed to decline leave request');
    } finally {
      setProcessingRequestId(null);
    }
  };

  // Compute live daily staff attendance rows for selected date
  const dailyRows = useMemo(
    () => buildDailyStaffAttendanceRows(staffDirectory, liveAttendanceRecords, selectedIsoDate),
    [staffDirectory, liveAttendanceRecords, selectedIsoDate]
  );

  // Compute live overview stats, percentages & branch wise metrics
  const stats = useMemo(() => computeAttendanceOverviewStats(dailyRows), [dailyRows]);

  // Filtered staff rows for Staff Attendance tab
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dailyRows.filter((row) => {
      if (branchFilter !== 'all' && row.branchId !== branchFilter) return false;
      if (statusFilter !== 'All' && row.status !== statusFilter) return false;
      if (q) {
        const hay = `${row.displayStaffId} ${row.staffId} ${row.staffName} ${row.designation} ${row.branchName} ${row.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dailyRows, branchFilter, statusFilter, searchQuery]);

  // Monthly summary rows for Summary tab
  const monthlySummaryRows = useMemo(
    () => buildMonthlyStaffSummaryRows(staffDirectory, liveAttendanceRecords, summaryMonthYm),
    [staffDirectory, liveAttendanceRecords, summaryMonthYm]
  );

  const formattedSelectedDate = useMemo(
    () => formatIsoToShortDate(selectedIsoDate),
    [selectedIsoDate]
  );

  const isSelectedToday = selectedIsoDate === todayIso;

  const formattedSummaryMonth = useMemo(() => {
    const [y, m] = summaryMonthYm.split('-').map(Number);
    const d = new Date(y, (m || 1) - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [summaryMonthYm]);

  const shiftDateByDays = (delta: number) => {
    const [y, m, d] = selectedIsoDate.split('-').map(Number);
    const next = new Date(y, m - 1, d + delta, 12, 0, 0);
    setSelectedIsoDate(toLocalIsoDate(next));
  };

  const shiftSummaryMonth = (delta: number) => {
    const [y, m] = summaryMonthYm.split('-').map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    setSummaryMonthYm(
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
    );
  };

  // Real PDF Export using jsPDF
  const handleExportPdf = (mode: 'daily' | 'monthly') => {
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const shopTitle = shopDetails?.shopName || 'A1 MOBILES';

      pdf.setFillColor(225, 29, 72);
      pdf.rect(0, 0, 210, 24, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(16);
      pdf.text(`${shopTitle} — Admin Attendance Report`, 14, 12);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.text(
        mode === 'daily'
          ? `Date: ${formattedSelectedDate}  |  Total Staff: ${stats.totalStaff}  |  Present: ${stats.presentCount}  |  Late: ${stats.lateCount}  |  Absent: ${stats.absentCount}`
          : `Monthly Summary: ${formattedSummaryMonth}  |  Total Staff: ${monthlySummaryRows.length}`,
        14,
        19
      );

      let y = 34;
      pdf.setTextColor(15, 23, 42);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);

      if (mode === 'daily') {
        const headers = ['S.No', 'Staff ID', 'Staff Name', 'Branch', 'Check In', 'Check Out', 'Worked', 'Status'];
        const colX = [12, 24, 48, 86, 114, 138, 162, 182];
        pdf.setFillColor(255, 241, 242);
        pdf.rect(10, y - 5, 190, 8, 'F');
        headers.forEach((h, i) => pdf.text(h, colX[i], y));
        y += 8;

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9);
        dailyRows.forEach((row) => {
          if (y > 275) {
            pdf.addPage();
            y = 20;
          }
          pdf.text(String(row.sNo), colX[0], y);
          pdf.text(row.displayStaffId, colX[1], y);
          pdf.text(row.staffName.slice(0, 20), colX[2], y);
          pdf.text(row.branchName, colX[3], y);
          pdf.text(row.checkInDisplay, colX[4], y);
          pdf.text(row.checkOutDisplay, colX[5], y);
          pdf.text(row.workedDisplay, colX[6], y);
          pdf.text(row.status, colX[7], y);
          pdf.setDrawColor(241, 245, 249);
          pdf.line(10, y + 2.5, 200, y + 2.5);
          y += 8;
        });

        pdf.save(`A1_Mobiles_Attendance_${selectedIsoDate}.pdf`);
      } else {
        const headers = ['S.No', 'Staff ID', 'Name', 'Branch', 'Present', 'Late', 'Absent', 'Leave', 'Worked', 'Rate'];
        const colX = [12, 24, 46, 80, 106, 122, 136, 152, 166, 186];
        pdf.setFillColor(255, 241, 242);
        pdf.rect(10, y - 5, 190, 8, 'F');
        headers.forEach((h, i) => pdf.text(h, colX[i], y));
        y += 8;

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9);
        monthlySummaryRows.forEach((row) => {
          if (y > 275) {
            pdf.addPage();
            y = 20;
          }
          pdf.text(String(row.sNo), colX[0], y);
          pdf.text(row.displayStaffId, colX[1], y);
          pdf.text(row.staffName.slice(0, 18), colX[2], y);
          pdf.text(row.branchName, colX[3], y);
          pdf.text(String(row.presentDays), colX[4], y);
          pdf.text(String(row.lateDays), colX[5], y);
          pdf.text(String(row.absentDays), colX[6], y);
          pdf.text(String(row.leaveDays), colX[7], y);
          pdf.text(row.totalWorkedDisplay, colX[8], y);
          pdf.text(`${row.attendancePct}%`, colX[9], y);
          pdf.setDrawColor(241, 245, 249);
          pdf.line(10, y + 2.5, 200, y + 2.5);
          y += 8;
        });

        pdf.save(`A1_Mobiles_Monthly_Attendance_${summaryMonthYm}.pdf`);
      }

      setIsExportModalOpen(false);
      showToast('PDF Attendance Report downloaded');
    } catch (err) {
      console.error('Admin PDF export failed:', err);
      showToast('Could not generate PDF report');
    }
  };

  // Real Excel (.xlsx) Export using SheetJS
  const handleExportExcel = (mode: 'daily' | 'monthly') => {
    try {
      const wb = XLSX.utils.book_new();

      if (mode === 'daily') {
        const sheetData = dailyRows.map((row) => ({
          'S.No': row.sNo,
          'Staff ID': row.displayStaffId,
          'Staff Name': row.staffName,
          Department: row.designation,
          Branch: row.branchFullName,
          Date: formattedSelectedDate,
          'Check In': row.checkInDisplay,
          'Check Out': row.checkOutDisplay,
          'Worked Hours': row.workedDisplay,
          Status: row.status,
        }));
        const ws = XLSX.utils.json_to_sheet(sheetData);
        XLSX.utils.book_append_sheet(wb, ws, 'Daily Attendance');
        XLSX.writeFile(wb, `A1_Mobiles_Attendance_${selectedIsoDate}.xlsx`);
      } else {
        const sheetData = monthlySummaryRows.map((row) => ({
          'S.No': row.sNo,
          'Staff ID': row.displayStaffId,
          'Staff Name': row.staffName,
          Branch: row.branchName,
          Month: formattedSummaryMonth,
          Present: row.presentDays,
          Late: row.lateDays,
          Absent: row.absentDays,
          Leave: row.leaveDays,
          'Half Day': row.halfDays,
          'Total Worked': row.totalWorkedDisplay,
          'Attendance %': `${row.attendancePct}%`,
        }));
        const ws = XLSX.utils.json_to_sheet(sheetData);
        XLSX.utils.book_append_sheet(wb, ws, 'Monthly Summary');
        XLSX.writeFile(wb, `A1_Mobiles_Monthly_Attendance_${summaryMonthYm}.xlsx`);
      }

      setIsExportModalOpen(false);
      showToast('Excel Attendance Report downloaded');
    } catch (err) {
      console.error('Admin Excel export failed:', err);
      showToast('Could not generate Excel file');
    }
  };

  // Render full AttendanceReportsPage when Admin opens full Attendance Logs
  if (isFullReportsOpen) {
    return (
      <div className="w-full min-h-screen">
        <AttendanceReportsPage
          onBack={() => setIsFullReportsOpen(false)}
          currentUser={currentUser}
          initialBranch="all"
          attendanceRecords={liveAttendanceRecords}
        />
      </div>
    );
  }

  // Circular ring stroke geometry (Present Rate donut matching reference)
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference - (ringCircumference * Math.min(100, stats.presentRatePct)) / 100;

  const branchCardsToShow: BranchAttendanceSummary[] =
    selectedBranchFocus === 'main_branch'
      ? [stats.koliyanur]
      : selectedBranchFocus === 'branch_2'
      ? [stats.valavanur]
      : [stats.koliyanur, stats.valavanur];

  return (
    <div className="w-full max-w-[440px] mx-auto px-3 pt-3 pb-28 flex flex-col gap-3 select-none relative mt-[14px]">
      {/* Subtle Toast Feedback */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[140] px-4 py-2 rounded-full bg-slate-900/95 text-white text-[11.5px] font-bold shadow-xl border border-white/15 whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* ========================================================= */}
      {/* 1. TOP BAR (A1 MOBILES HEADER)                            */}
      {/* ========================================================= */}
      <AppTopBar
        title="Attendance Dashboard"
        onNavigate={(tab) => {
          if (tab === 'home' && onBack) {
            onBack();
          } else if (onNavigate) {
            onNavigate(tab);
          }
        }}
        unreadCount={unreadNotificationsCount}
        currentUser={currentUser}
      />

      {/* ========================================================= */}
      {/* 2. MAIN BLUSH LIQUID-GLASS ADMIN HERO WRAPPER             */}
      {/* ========================================================= */}
      <div
        style={{
          backdropFilter: 'blur(26px)',
          WebkitBackdropFilter: 'blur(26px)',
        }}
        className="rounded-[26px] p-3 bg-gradient-to-b from-white/85 via-[#FFF2F5]/82 to-[#FFE9EE]/78 border border-white/95 shadow-[0_18px_44px_rgba(225,29,72,0.14),0_4px_14px_rgba(15,23,42,0.05),inset_0_1.5px_2px_rgba(255,255,255,0.98)] space-y-3"
      >
        {/* HEADER: Icon + Attendance Dashboard + ADMIN Crown Badge + Date Selector */}
        <div className="flex items-center justify-between gap-2 relative">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-[14px] bg-gradient-to-br from-[#FF2A4B] via-[#E11D48] to-[#B91C1C] text-white flex items-center justify-center shrink-0 shadow-[0_8px_18px_rgba(225,29,72,0.34),inset_0_1.5px_2px_rgba(255,255,255,0.45)] border border-white/40">
              <Calendar className="w-5 h-5 stroke-[2.3]" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-[16px] font-black text-[#0F172A] tracking-tight leading-tight whitespace-nowrap">
                  Attendance Dashboard
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#E11D48] to-[#B91C1C] text-white text-[9px] font-black tracking-wider uppercase shadow-[0_2px_8px_rgba(225,29,72,0.35)] shrink-0">
                  <Crown className="w-2.5 h-2.5 text-amber-300 fill-amber-300" />
                  ADMIN
                </span>
              </div>
              <p className="text-[11px] font-semibold text-slate-600 leading-none mt-1 truncate">
                All Staff Attendance Overview
              </p>
            </div>
          </div>

          {/* Interactive Date Selector Pill */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsDatePopoverOpen((p) => !p)}
              className="h-9 px-2.5 rounded-[13px] bg-white/95 hover:bg-white border border-white shadow-[0_4px_14px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,1)] flex items-center gap-1.5 text-[11px] font-extrabold text-[#0F172A] cursor-pointer active:scale-95 transition-all"
              aria-label="Select Attendance Date"
            >
              <Calendar className="w-3.5 h-3.5 text-[#E11D48] shrink-0 stroke-[2.3]" />
              <span className="tabular-nums whitespace-nowrap">{formattedSelectedDate}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-150 shrink-0 ${
                  isDatePopoverOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isDatePopoverOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsDatePopoverOpen(false)}
                />
                <div className="absolute right-0 top-full mt-2 z-50 w-64 rounded-[20px] p-3 bg-white/98 backdrop-blur-2xl border border-rose-100 shadow-[0_18px_40px_rgba(15,23,42,0.18)] space-y-2.5">
                  <div className="flex items-center justify-between border-b border-rose-100 pb-1.5">
                    <span className="text-[11.5px] font-black text-[#0F172A] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#E11D48]" />
                      Select Attendance Date
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsDatePopoverOpen(false)}
                      className="w-5 h-5 rounded-full hover:bg-slate-100 text-slate-400 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => shiftDateByDays(-1)}
                      className="w-8 h-8 rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200/80 flex items-center justify-center text-slate-700 cursor-pointer"
                      title="Previous Day"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <input
                      type="date"
                      value={selectedIsoDate}
                      onChange={(e) => {
                        if (e.target.value) {
                          setSelectedIsoDate(e.target.value);
                          setIsDatePopoverOpen(false);
                        }
                      }}
                      className="flex-1 h-8 px-2 rounded-xl border border-slate-200 bg-white text-[11.5px] font-mono font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-rose-200"
                    />
                    <button
                      type="button"
                      onClick={() => shiftDateByDays(1)}
                      className="w-8 h-8 rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200/80 flex items-center justify-center text-slate-700 cursor-pointer"
                      title="Next Day"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIsoDate(todayIso);
                        setIsDatePopoverOpen(false);
                      }}
                      className={`py-1.5 rounded-xl text-[10.5px] font-extrabold cursor-pointer transition-colors ${
                        isSelectedToday
                          ? 'bg-[#E11D48] text-white'
                          : 'bg-slate-50 hover:bg-rose-50 text-slate-700 border border-slate-200/80'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const y = new Date();
                        y.setDate(y.getDate() - 1);
                        setSelectedIsoDate(toLocalIsoDate(y));
                        setIsDatePopoverOpen(false);
                      }}
                      className="py-1.5 rounded-xl text-[10.5px] font-extrabold bg-slate-50 hover:bg-rose-50 text-slate-700 border border-slate-200/80 cursor-pointer transition-colors"
                    >
                      Yesterday
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* ========================================================= */}
        {/* 3. 4 ATTENDANCE OVERVIEW CARDS (PASTEL FROSTED GLASS)     */}
        {/* ========================================================= */}
        <div className="grid grid-cols-4 gap-2">
          {/* Card 1: Total Staff */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter('All');
              setActiveTab('staff');
            }}
            className={`group relative overflow-hidden rounded-[18px] p-2.5 bg-gradient-to-br from-[#EFF6FF]/95 via-[#E0EEFF]/90 to-[#DBEAFE]/85 border shadow-[0_6px_16px_rgba(59,130,246,0.12),inset_0_1px_1px_rgba(255,255,255,0.95)] flex flex-col items-start justify-between gap-1.5 text-left cursor-pointer active:scale-95 transition-all ${
              statusFilter === 'All' && activeTab === 'staff'
                ? 'border-blue-400/90 ring-1 ring-blue-300/60'
                : 'border-white/95'
            }`}
          >
            {/* Realistic 3D Background Icon (50% opacity) — Glossy Staff Emblem */}
            <div aria-hidden="true" className="pointer-events-none select-none absolute -right-2 -bottom-2 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105">
              <svg className="w-[50px] h-[50px] drop-shadow-[0_3px_6px_rgba(37,99,235,0.28)]" viewBox="0 0 64 64" fill="none">
                <defs>
                  <radialGradient id="admAttStaffHead" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(27 18) rotate(50) scale(16)">
                    <stop offset="0%" stopColor="#E0F2FE" />
                    <stop offset="50%" stopColor="#60A5FA" />
                    <stop offset="100%" stopColor="#1D4ED8" />
                  </radialGradient>
                  <linearGradient id="admAttStaffBody" x1="12" y1="34" x2="50" y2="58" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#93C5FD" />
                    <stop offset="55%" stopColor="#3B82F6" />
                    <stop offset="100%" stopColor="#1E3A8A" />
                  </linearGradient>
                </defs>
                <circle cx="44" cy="24" r="7.5" fill="#93C5FD" stroke="#FFFFFF" strokeWidth="1.2" />
                <path d="M35 46C35 39.5 39.5 36 45 36C50.5 36 55 39.5 55 46V49H35V46Z" fill="#60A5FA" />
                <circle cx="29" cy="22" r="10" fill="url(#admAttStaffHead)" stroke="#FFFFFF" strokeWidth="1.4" />
                <path d="M13 51C13 42.5 20 37.5 29 37.5C38 37.5 45 42.5 45 51V54H13V51Z" fill="url(#admAttStaffBody)" stroke="#FFFFFF" strokeWidth="1.4" />
              </svg>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 w-full">
              <div className="w-7 h-7 rounded-full bg-blue-500/15 border border-blue-400/35 text-blue-600 flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5 stroke-[2.3]" />
              </div>
              <span className="text-[19px] font-black font-mono tabular-nums text-[#0F172A] leading-none">
                {stats.totalStaff}
              </span>
            </div>
            <span className="relative z-10 text-[10px] font-bold text-slate-700 leading-none truncate w-full">
              Total Staff
            </span>
          </button>

          {/* Card 2: Present */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter((prev) => (prev === 'Present' ? 'All' : 'Present'));
              setActiveTab('staff');
            }}
            className={`group relative overflow-hidden rounded-[18px] p-2.5 bg-gradient-to-br from-[#ECFDF5]/95 via-[#DCFCE7]/90 to-[#D1FAE5]/85 border shadow-[0_6px_16px_rgba(16,185,129,0.12),inset_0_1px_1px_rgba(255,255,255,0.95)] flex flex-col items-start justify-between gap-1.5 text-left cursor-pointer active:scale-95 transition-all ${
              statusFilter === 'Present'
                ? 'border-emerald-500 ring-1 ring-emerald-300/70'
                : 'border-white/95'
            }`}
          >
            {/* Realistic 3D Background Icon (50% opacity) — Glossy Emerald Shield Check */}
            <div aria-hidden="true" className="pointer-events-none select-none absolute -right-2 -bottom-2 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105">
              <svg className="w-[50px] h-[50px] drop-shadow-[0_3px_6px_rgba(16,185,129,0.28)]" viewBox="0 0 64 64" fill="none">
                <defs>
                  <radialGradient id="admAttPresentFace" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(26 20) rotate(50) scale(36)">
                    <stop offset="0%" stopColor="#ECFDF5" />
                    <stop offset="40%" stopColor="#6EE7B7" />
                    <stop offset="85%" stopColor="#10B981" />
                    <stop offset="100%" stopColor="#047857" />
                  </radialGradient>
                </defs>
                <path d="M32 7L51 14.5V30.5C51 43.2 42.7 52.8 32 57C21.3 52.8 13 43.2 13 30.5V14.5L32 7Z" fill="url(#admAttPresentFace)" stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
                <path d="M24 31.5L29.5 37L40.5 25.5" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 w-full">
              <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-[0_3px_8px_rgba(16,185,129,0.32)]">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
              <span className="text-[19px] font-black font-mono tabular-nums text-[#0F172A] leading-none">
                {stats.presentCount}
              </span>
            </div>
            <span className="relative z-10 text-[10px] font-bold text-slate-700 leading-none truncate w-full">
              Present
            </span>
          </button>

          {/* Card 3: Late */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter((prev) => (prev === 'Late' ? 'All' : 'Late'));
              setActiveTab('staff');
            }}
            className={`group relative overflow-hidden rounded-[18px] p-2.5 bg-gradient-to-br from-[#FFFBEB]/95 via-[#FEF3C7]/90 to-[#FDE68A]/75 border shadow-[0_6px_16px_rgba(245,158,11,0.14),inset_0_1px_1px_rgba(255,255,255,0.95)] flex flex-col items-start justify-between gap-1.5 text-left cursor-pointer active:scale-95 transition-all ${
              statusFilter === 'Late'
                ? 'border-amber-500 ring-1 ring-amber-300/70'
                : 'border-white/95'
            }`}
          >
            {/* Realistic 3D Background Icon (50% opacity) — Glossy Amber Stopwatch */}
            <div aria-hidden="true" className="pointer-events-none select-none absolute -right-2 -bottom-2 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105">
              <svg className="w-[50px] h-[50px] drop-shadow-[0_3px_6px_rgba(245,158,11,0.28)]" viewBox="0 0 64 64" fill="none">
                <defs>
                  <radialGradient id="admAttLateRim" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(26 22) rotate(50) scale(34)">
                    <stop offset="0%" stopColor="#FEF3C7" />
                    <stop offset="50%" stopColor="#FBBF24" />
                    <stop offset="100%" stopColor="#B45309" />
                  </radialGradient>
                </defs>
                <rect x="27" y="7" width="10" height="4.5" rx="2" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1" />
                <circle cx="32" cy="34" r="20" fill="url(#admAttLateRim)" stroke="#FFFFFF" strokeWidth="1.6" />
                <circle cx="32" cy="34" r="14.5" fill="#FFFBEB" />
                <path d="M32 25V34L39 38" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 w-full">
              <div className="w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-[0_3px_8px_rgba(245,158,11,0.32)]">
                <Clock className="w-3.5 h-3.5 stroke-[2.6]" />
              </div>
              <span className="text-[19px] font-black font-mono tabular-nums text-[#0F172A] leading-none">
                {stats.lateCount}
              </span>
            </div>
            <span className="relative z-10 text-[10px] font-bold text-slate-700 leading-none truncate w-full">
              Late
            </span>
          </button>

          {/* Card 4: Absent */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter((prev) => (prev === 'Absent' ? 'All' : 'Absent'));
              setActiveTab('staff');
            }}
            className={`group relative overflow-hidden rounded-[18px] p-2.5 bg-gradient-to-br from-[#FFF1F2]/95 via-[#FFE4E6]/90 to-[#FECDD3]/75 border shadow-[0_6px_16px_rgba(225,29,72,0.14),inset_0_1px_1px_rgba(255,255,255,0.95)] flex flex-col items-start justify-between gap-1.5 text-left cursor-pointer active:scale-95 transition-all ${
              statusFilter === 'Absent'
                ? 'border-rose-500 ring-1 ring-rose-300/70'
                : 'border-white/95'
            }`}
          >
            {/* Realistic 3D Background Icon (50% opacity) — Glossy Crimson Alert Disc */}
            <div aria-hidden="true" className="pointer-events-none select-none absolute -right-2 -bottom-2 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105">
              <svg className="w-[50px] h-[50px] drop-shadow-[0_3px_6px_rgba(225,29,72,0.28)]" viewBox="0 0 64 64" fill="none">
                <defs>
                  <radialGradient id="admAttAbsFace" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(26 22) rotate(50) scale(34)">
                    <stop offset="0%" stopColor="#FFE4E6" />
                    <stop offset="45%" stopColor="#FB7185" />
                    <stop offset="85%" stopColor="#E11D48" />
                    <stop offset="100%" stopColor="#881337" />
                  </radialGradient>
                </defs>
                <circle cx="32" cy="33" r="20" fill="url(#admAttAbsFace)" stroke="#FFFFFF" strokeWidth="1.6" />
                <path d="M25 26L39 40M39 26L25 40" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
              </svg>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 w-full">
              <div className="w-7 h-7 rounded-full bg-[#E11D48] text-white flex items-center justify-center shrink-0 shadow-[0_3px_8px_rgba(225,29,72,0.32)]">
                <X className="w-3.5 h-3.5 stroke-[3]" />
              </div>
              <span className="text-[19px] font-black font-mono tabular-nums text-[#0F172A] leading-none">
                {stats.absentCount}
              </span>
            </div>
            <span className="relative z-10 text-[10px] font-bold text-slate-700 leading-none truncate w-full">
              Absent
            </span>
          </button>
        </div>

        {/* ========================================================= */}
        {/* 3B. LIVE PENDING LEAVE APPROVAL BANNER                    */}
        {/* ========================================================= */}
        {pendingLeaveRequests.length > 0 && activeTab !== 'requests' && (
          <div className="rounded-[20px] p-3 bg-gradient-to-br from-amber-50/95 via-white/95 to-rose-50/90 border border-amber-200/90 shadow-[0_8px_22px_rgba(245,158,11,0.14)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                </span>
                <span className="text-[11.5px] font-black text-amber-950 truncate">
                  Pending Leave Requests ({pendingLeaveRequests.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('requests')}
                className="text-[10.5px] font-extrabold text-[#E11D48] hover:underline shrink-0 cursor-pointer"
              >
                View All
              </button>
            </div>

            <div className="space-y-1.5">
              {pendingLeaveRequests.slice(0, 2).map((req) => {
                const isBusy = processingRequestId === req.id;
                const staffMatch = staffDirectory.find(
                  (s) =>
                    canonicalizeStaffId(s.staffId || s.id) ===
                    canonicalizeStaffId(req.staffId || req.employeeId)
                );
                const avatar =
                  staffMatch?.profileImage ||
                  resolveStaffDefaultAvatar(req.employeeName || req.staffId);
                const branchLabel =
                  normalizeCanonicalBranch(req.branch) === 'branch_2' ? 'Valavanur' : 'Koliyanur';

                return (
                  <div
                    key={req.id}
                    className="rounded-[14px] p-2 bg-white/95 border border-amber-200/70 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <StaffAvatar src={avatar} name={req.employeeName || req.staffId} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11.5px] font-extrabold text-[#0F172A] truncate">
                          {req.employeeName || req.staffId}{' '}
                          <span className="text-[9.5px] font-semibold text-slate-400">
                            · {branchLabel}
                          </span>
                        </div>
                        <div className="text-[10px] font-bold text-amber-800 truncate">
                          {req.leaveType || 'Casual Leave'} · {formatIsoToShortDate(req.date)}
                        </div>
                        {(req.reason || req.leaveReason) && (
                          <div className="text-[9.5px] font-medium text-slate-500 truncate">
                            {req.reason || req.leaveReason}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleApproveLeaveRequest(req)}
                        className="h-7 px-2.5 rounded-[10px] bg-gradient-to-r from-emerald-500 to-emerald-600 hover:brightness-105 text-white text-[10px] font-black flex items-center gap-1 shadow-xs cursor-pointer active:scale-95 transition-all disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Check className="w-3 h-3 stroke-[3]" />
                        )}
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRejectLeaveRequest(req)}
                        className="h-7 w-7 rounded-[10px] bg-rose-50 hover:bg-rose-100 text-[#E11D48] border border-rose-200 flex items-center justify-center cursor-pointer active:scale-95 transition-all disabled:opacity-50"
                        title="Decline Leave Request"
                        aria-label="Decline Leave Request"
                      >
                        <X className="w-3.5 h-3.5 stroke-[2.8]" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 4. ATTENDANCE ANALYTICS CARD (DONUT + BREAKDOWN + BRANCH) */}
        {/* ========================================================= */}
        <div className="rounded-[22px] p-3 bg-white/90 border border-white shadow-[0_8px_24px_rgba(15,23,42,0.06),inset_0_1px_1px_rgba(255,255,255,0.98)] space-y-3">
          {/* Top Half: Circular Present Rate Gauge + Today's Breakdown */}
          <div className="flex items-center gap-3.5">
            {/* Circular Progress Chart */}
            <div className="relative w-[92px] h-[92px] shrink-0 flex items-center justify-center">
              <svg className="w-[92px] h-[92px]" viewBox="0 0 96 96" aria-hidden="true">
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="9.5"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="#16A34A"
                  strokeWidth="9.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  transform="rotate(-90 48 48)"
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
                <span className="text-[19px] font-black font-mono tabular-nums text-[#0F172A]">
                  {stats.presentRatePct}%
                </span>
                <span className="text-[8.5px] font-bold text-slate-500 mt-0.5">
                  Present Rate
                </span>
              </div>
            </div>

            {/* Breakdown List */}
            <div className="flex-1 min-w-0 space-y-1.5">
              <h2 className="text-[12.5px] font-black text-[#0F172A] tracking-tight">
                {isSelectedToday ? "Today's Attendance" : `${formattedSelectedDate}`}
              </h2>

              <div className="space-y-1 text-[11.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    Present
                  </span>
                  <span className="font-mono tabular-nums text-slate-800">
                    <strong className="font-black text-[#0F172A]">{stats.presentCount}</strong>{' '}
                    <span className="text-slate-500 text-[10.5px]">({stats.onTimePct}%)</span>
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    Late
                  </span>
                  <span className="font-mono tabular-nums text-slate-800">
                    <strong className="font-black text-[#0F172A]">{stats.lateCount}</strong>{' '}
                    <span className="text-slate-500 text-[10.5px]">({stats.latePct}%)</span>
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                    Absent
                  </span>
                  <span className="font-mono tabular-nums text-slate-800">
                    <strong className="font-black text-[#0F172A]">{stats.absentCount}</strong>{' '}
                    <span className="text-slate-500 text-[10.5px]">({stats.absentPct}%)</span>
                  </span>
                </div>

                {stats.leaveCount > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                      <span className="w-2 h-2 rounded-full bg-pink-500 shrink-0" />
                      Leave
                    </span>
                    <span className="font-mono tabular-nums text-slate-800">
                      <strong className="font-black text-[#0F172A]">{stats.leaveCount}</strong>{' '}
                      <span className="text-slate-500 text-[10.5px]">({stats.leavePct}%)</span>
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Hairline Divider */}
          <div className="border-t border-slate-100" />

          {/* Bottom Half: Branch Wise Attendance Pills */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11.5px] font-black text-[#0F172A] tracking-tight">
                Branch Wise Attendance
              </h3>
              <button
                type="button"
                onClick={() => {
                  setSelectedBranchFocus('all');
                  setActiveTab('branch');
                }}
                className="text-[10.5px] font-extrabold text-[#E11D48] hover:underline cursor-pointer"
              >
                Compare
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {/* Koliyanur Branch Pill */}
              <button
                type="button"
                onClick={() => {
                  setSelectedBranchFocus('main_branch');
                  setActiveTab('branch');
                }}
                className="rounded-full pl-2.5 pr-1.5 py-1.5 bg-gradient-to-r from-[#EEF2FF] to-[#F5F3FF] border border-indigo-100 flex items-center justify-between gap-1.5 cursor-pointer hover:brightness-[0.98] active:scale-[0.98] transition-all"
              >
                <span className="flex items-center gap-1 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0 stroke-[2.3]" />
                  <span className="text-[10.5px] font-extrabold text-indigo-950 truncate">
                    Koliyanur
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-black font-mono tabular-nums shrink-0">
                  {stats.koliyanur.attendedCount} / {stats.koliyanur.totalStaff}
                </span>
              </button>

              {/* Valavanur Branch Pill */}
              <button
                type="button"
                onClick={() => {
                  setSelectedBranchFocus('branch_2');
                  setActiveTab('branch');
                }}
                className="rounded-full pl-2.5 pr-1.5 py-1.5 bg-gradient-to-r from-[#FFF1F2] to-[#FCE7F3] border border-rose-100 flex items-center justify-between gap-1.5 cursor-pointer hover:brightness-[0.98] active:scale-[0.98] transition-all"
              >
                <span className="flex items-center gap-1 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-[#E11D48] shrink-0 stroke-[2.3]" />
                  <span className="text-[10.5px] font-extrabold text-rose-950 truncate">
                    Valavanur
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10.5px] font-black font-mono tabular-nums shrink-0">
                  {stats.valavanur.attendedCount} / {stats.valavanur.totalStaff}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 5. ADMIN NAVIGATION TABS                                  */}
        {/* ========================================================= */}
        <div
          className="grid grid-cols-5 gap-1"
          role="tablist"
          aria-label="Admin Attendance Sections"
        >
          {(
            [
              { id: 'staff', label: 'Staff', full: 'Staff Attendance', icon: Users },
              { id: 'requests', label: 'Leaves', full: 'Leave Requests', icon: CalendarCheck },
              { id: 'branch', label: 'Branch', full: 'Branch View', icon: MapPin },
              { id: 'summary', label: 'Summary', full: 'Summary', icon: BarChart3 },
              { id: 'reports', label: 'Reports', full: 'Reports', icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const showPendingDot = tab.id === 'requests' && pendingLeaveRequests.length > 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`relative h-10 px-1.5 rounded-[13px] flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-extrabold whitespace-nowrap transition-all duration-150 cursor-pointer active:scale-95 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#E11D48] via-[#DC143C] to-[#BE123C] text-white shadow-[0_6px_16px_rgba(225,29,72,0.35),inset_0_1px_1px_rgba(255,255,255,0.35)]'
                    : 'bg-white/90 hover:bg-white text-slate-700 border border-white shadow-[0_3px_10px_rgba(15,23,42,0.05)]'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 stroke-[2.3] ${
                    isActive ? 'text-white' : 'text-slate-600'
                  }`}
                />
                <span className="truncate leading-none">{tab.label}</span>
                {showPendingDot && (
                  <span
                    className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black flex items-center justify-center shadow-sm ${
                      isActive ? 'bg-amber-300 text-amber-950' : 'bg-[#E11D48] text-white'
                    }`}
                  >
                    {pendingLeaveRequests.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ========================================================= */}
        {/* 6. ACTIVE TAB CONTENT                                     */}
        {/* ========================================================= */}

        {/* TAB 1B: LEAVE APPROVAL REQUESTS MANAGEMENT */}
        {activeTab === 'requests' && (
          <div className="rounded-[22px] p-3.5 bg-white/95 border border-white shadow-[0_10px_28px_rgba(15,23,42,0.06)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[13.5px] font-black text-[#0F172A] tracking-tight">
                  Staff Leave Requests
                </h2>
                <p className="text-[10.5px] font-semibold text-slate-500">
                  Approve to confirm staff leave in attendance
                </p>
              </div>
              {pendingLeaveRequests.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-amber-800 text-[10px] font-black shrink-0">
                  {pendingLeaveRequests.length} Pending
                </span>
              )}
            </div>

            {/* Filter Pills */}
            <div className="grid grid-cols-4 gap-1.5">
              {(['All', 'Pending', 'Approved', 'Rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setLeaveFilterStatus(st)}
                  className={`py-1.5 rounded-xl text-[10.5px] font-extrabold transition-all cursor-pointer ${
                    leaveFilterStatus === st
                      ? 'bg-[#E11D48] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-rose-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {filteredLeaveRequests.length === 0 ? (
              <div className="py-8 text-center rounded-[16px] bg-slate-50/80 border border-slate-100 space-y-1">
                <CalendarCheck className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-[11.5px] font-bold text-slate-500">
                  No {leaveFilterStatus === 'All' ? '' : leaveFilterStatus.toLowerCase() + ' '}leave requests found.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredLeaveRequests.map((req) => {
                  const statusLower = String(req.status || 'Pending').toLowerCase();
                  const isPending = statusLower === 'pending';
                  const isApproved = statusLower === 'approved';
                  const isBusy = processingRequestId === req.id;
                  const staffMatch = staffDirectory.find(
                    (s) =>
                      canonicalizeStaffId(s.staffId || s.id) ===
                      canonicalizeStaffId(req.staffId || req.employeeId)
                  );
                  const avatar =
                    staffMatch?.profileImage ||
                    resolveStaffDefaultAvatar(req.employeeName || req.staffId);
                  const branchLabel =
                    normalizeCanonicalBranch(req.branch) === 'branch_2' ? 'Valavanur' : 'Koliyanur';

                  return (
                    <div
                      key={req.id}
                      className={`rounded-[16px] p-3 border space-y-2.5 transition-all ${
                        isPending
                          ? 'bg-amber-50/55 border-amber-200/80'
                          : isApproved
                          ? 'bg-emerald-50/40 border-emerald-200/70'
                          : 'bg-rose-50/35 border-rose-200/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <StaffAvatar src={avatar} name={req.employeeName || req.staffId} />
                          <div className="min-w-0">
                            <div className="text-[12px] font-extrabold text-[#0F172A] truncate">
                              {req.employeeName || req.staffId}{' '}
                              <span className="font-mono text-[10px] font-bold text-slate-400">
                                ({req.staffId || req.employeeId})
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 mt-0.5">
                              <span className="inline-flex items-center gap-0.5">
                                <MapPin className="w-3 h-3 text-[#E11D48]" />
                                {branchLabel}
                              </span>
                              <span>·</span>
                              <span className="font-mono font-bold text-[#0F172A]">
                                {formatIsoToShortDate(req.date)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase border shrink-0 ${
                            isPending
                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                              : isApproved
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-rose-100 text-[#E11D48] border-rose-300'
                          }`}
                        >
                          {req.status || 'Pending'}
                        </span>
                      </div>

                      <div className="rounded-xl bg-white/90 border border-slate-100 px-2.5 py-2 space-y-0.5">
                        <div className="text-[10.5px] font-extrabold text-slate-800">
                          {req.leaveType || 'Casual Leave'}
                        </div>
                        <div className="text-[10.5px] font-medium text-slate-600">
                          {req.reason || req.leaveReason || 'Personal Leave'}
                        </div>
                      </div>

                      {isPending ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApproveLeaveRequest(req)}
                            className="h-9 rounded-[12px] bg-gradient-to-r from-emerald-500 to-emerald-600 hover:brightness-105 text-white text-[11px] font-black flex items-center justify-center gap-1.5 shadow-[0_6px_14px_rgba(16,185,129,0.28)] cursor-pointer active:scale-95 transition-all disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            )}
                            <span>Approve Leave</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRejectLeaveRequest(req)}
                            className="h-9 rounded-[12px] bg-white hover:bg-rose-50 text-[#E11D48] border border-rose-200 text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5 stroke-[2.8]" />
                            <span>Decline</span>
                          </button>
                        </div>
                      ) : (
                        <div className="text-[10px] font-semibold text-slate-500 flex items-center justify-between">
                          <span>
                            {isApproved ? 'Approved' : 'Declined'} by{' '}
                            <strong className="text-slate-700">
                              {req.reviewedByName || 'Admin'}
                            </strong>
                          </span>
                          {isApproved && (
                            <span className="text-emerald-700 font-extrabold">
                              Synced to Attendance
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 1: STAFF ATTENDANCE TABLE */}
        {activeTab === 'staff' && (
          <div className="rounded-[22px] bg-white/95 border border-white shadow-[0_10px_28px_rgba(15,23,42,0.06)] overflow-hidden">
            {/* Table Card Header + Search */}
            <div className="p-3 space-y-2.5 border-b border-rose-100/70">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13.5px] font-black text-[#0F172A] tracking-tight truncate">
                  Staff Attendance{' '}
                  <span className="font-semibold text-slate-500">– {formattedSelectedDate}</span>
                </h2>
                <span className="text-[10.5px] font-mono font-bold text-slate-500 tabular-nums shrink-0">
                  {filteredRows.length}/{dailyRows.length}
                </span>
              </div>

              {/* Search Input */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Staff..."
                  className="w-full h-9 pl-8 pr-8 rounded-full bg-slate-50/90 border border-slate-200/80 text-[11.5px] font-semibold text-[#0F172A] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-200 focus:bg-white transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Compact Branch + Status Filter Controls */}
              <div className="flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <div className="inline-flex items-center gap-1 shrink-0">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'main_branch', label: 'Koliyanur' },
                      { id: 'branch_2', label: 'Valavanur' },
                    ] as const
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBranchFilter(b.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                        branchFilter === b.id
                          ? 'bg-[#0F172A] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center gap-1 shrink-0">
                  {(['All', 'Present', 'Late', 'Absent', 'Leave', 'Half Day'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                          statusFilter === st
                            ? 'bg-[#E11D48] text-white'
                            : 'bg-rose-50/80 text-slate-600 hover:bg-rose-100/70'
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* Responsive Scrollable Staff Attendance Table */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left">
                <thead>
                  <tr className="bg-gradient-to-r from-[#FFE4EA] via-[#FFF0F3] to-[#FFE4EA] text-[#0F172A] text-[10px] font-black tracking-wide">
                    <th className="py-2.5 pl-3 pr-1.5 w-10">S.No</th>
                    <th className="py-2.5 px-2">Staff Details</th>
                    <th className="py-2.5 px-2">Branch</th>
                    <th className="py-2.5 px-2">Check In</th>
                    <th className="py-2.5 px-2">Check Out</th>
                    <th className="py-2.5 px-2">Worked</th>
                    <th className="py-2.5 pl-2 pr-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px]">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 font-semibold">
                        No staff attendance records match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row: AdminStaffDailyRow, index: number) => (
                      <tr
                        key={row.staffId}
                        className="hover:bg-rose-50/35 transition-colors"
                      >
                        <td className="py-2.5 pl-3 pr-1.5 font-mono font-bold text-slate-600 tabular-nums">
                          {index + 1}
                        </td>

                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-2 min-w-[140px]">
                            <StaffAvatar src={row.profileImage} name={row.staffName} />
                            <div className="min-w-0">
                              <div className="text-[11.5px] font-extrabold text-[#0F172A] leading-tight truncate">
                                <span className="font-mono text-slate-600 font-bold">
                                  {row.displayStaffId}
                                </span>{' '}
                                – {row.staffName}
                              </div>
                              <div className="text-[10px] font-semibold text-slate-500 leading-tight mt-0.5 truncate">
                                {row.designation}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-2.5 px-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-extrabold whitespace-nowrap ${
                              row.branchId === 'main_branch'
                                ? 'bg-indigo-50 text-indigo-800 border border-indigo-100'
                                : 'bg-rose-50 text-rose-800 border border-rose-100'
                            }`}
                          >
                            <MapPin
                              className={`w-3 h-3 shrink-0 ${
                                row.branchId === 'main_branch'
                                  ? 'text-indigo-600'
                                  : 'text-[#E11D48]'
                              }`}
                            />
                            {row.branchName}
                          </span>
                        </td>

                        <td className="py-2.5 px-2">
                          {row.hasCheckedIn ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-800 font-mono text-[10px] font-bold tabular-nums whitespace-nowrap">
                              <LogIn className="w-3 h-3 text-emerald-600 shrink-0" />
                              {row.checkInDisplay}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono font-bold px-2">--</span>
                          )}
                        </td>

                        <td className="py-2.5 px-2">
                          {row.hasCheckedOut ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-800 font-mono text-[10px] font-bold tabular-nums whitespace-nowrap">
                              <LogOut className="w-3 h-3 text-emerald-600 shrink-0" />
                              {row.checkOutDisplay}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono font-bold px-2">--</span>
                          )}
                        </td>

                        <td className="py-2.5 px-2 font-mono font-extrabold text-[#0F172A] tabular-nums whitespace-nowrap text-[10.5px]">
                          {row.workedDisplay}
                        </td>

                        <td className="py-2.5 pl-2 pr-3 text-right">
                          <StatusPillBadge status={row.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: BRANCH WISE ATTENDANCE VIEW */}
        {activeTab === 'branch' && (
          <div className="space-y-3">
            {/* Branch Switcher */}
            <div className="flex items-center gap-1.5 bg-white/85 p-1 rounded-[15px] border border-white shadow-xs">
              {(
                [
                  { id: 'all', label: 'All Branches' },
                  { id: 'main_branch', label: 'Koliyanur Branch' },
                  { id: 'branch_2', label: 'Valavanur Branch' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedBranchFocus(opt.id)}
                  className={`flex-1 py-1.5 px-2 rounded-[11px] text-[10.5px] font-extrabold whitespace-nowrap cursor-pointer transition-all ${
                    selectedBranchFocus === opt.id
                      ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {branchCardsToShow.map((branch) => {
              const branchStaff = dailyRows.filter((r) => r.branchId === branch.branchId);
              const isKoliyanur = branch.branchId === 'main_branch';

              return (
                <div
                  key={branch.branchId}
                  className="rounded-[22px] p-3.5 bg-white/95 border border-white shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-3"
                >
                  {/* Branch Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 text-white shadow-sm ${
                          isKoliyanur
                            ? 'bg-gradient-to-br from-indigo-500 to-indigo-700'
                            : 'bg-gradient-to-br from-[#F43F5E] to-[#BE123C]'
                        }`}
                      >
                        <MapPin className="w-4 h-4 stroke-[2.3]" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[14px] font-black text-[#0F172A] leading-tight truncate">
                          {branch.branchFullName}
                        </h3>
                        <p className="text-[10.5px] font-semibold text-slate-500 mt-0.5">
                          {formattedSelectedDate} · {branch.totalStaff} Active Staff
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[18px] font-black font-mono tabular-nums text-[#0F172A] leading-none">
                        {branch.attendancePct}%
                      </div>
                      <div className="text-[9.5px] font-bold text-emerald-700 mt-0.5">
                        Attendance
                      </div>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isKoliyanur
                          ? 'bg-gradient-to-r from-indigo-500 to-emerald-500'
                          : 'bg-gradient-to-r from-[#E11D48] to-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, branch.attendancePct)}%` }}
                    />
                  </div>

                  {/* 4 Branch KPI Counters */}
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="rounded-xl py-2 bg-slate-50 border border-slate-100">
                      <div className="text-[14px] font-black font-mono tabular-nums text-[#0F172A]">
                        {branch.totalStaff}
                      </div>
                      <div className="text-[9.5px] font-bold text-slate-500">Total</div>
                    </div>
                    <div className="rounded-xl py-2 bg-emerald-50/80 border border-emerald-100">
                      <div className="text-[14px] font-black font-mono tabular-nums text-emerald-700">
                        {branch.presentCount}
                      </div>
                      <div className="text-[9.5px] font-bold text-emerald-700">Present</div>
                    </div>
                    <div className="rounded-xl py-2 bg-amber-50/80 border border-amber-100">
                      <div className="text-[14px] font-black font-mono tabular-nums text-amber-700">
                        {branch.lateCount}
                      </div>
                      <div className="text-[9.5px] font-bold text-amber-700">Late</div>
                    </div>
                    <div className="rounded-xl py-2 bg-rose-50/80 border border-rose-100">
                      <div className="text-[14px] font-black font-mono tabular-nums text-rose-700">
                        {branch.absentCount}
                      </div>
                      <div className="text-[9.5px] font-bold text-rose-700">Absent</div>
                    </div>
                  </div>

                  {/* Individual Staff List for this Branch */}
                  <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
                    {branchStaff.length === 0 ? (
                      <p className="py-4 text-center text-[11px] font-semibold text-slate-400">
                        No staff assigned to this branch.
                      </p>
                    ) : (
                      branchStaff.map((member) => (
                        <div
                          key={member.staffId}
                          className="py-2 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <StaffAvatar src={member.profileImage} name={member.staffName} />
                            <div className="min-w-0">
                              <div className="text-[11.5px] font-extrabold text-[#0F172A] truncate">
                                {member.staffName}{' '}
                                <span className="font-mono text-[10px] font-semibold text-slate-400">
                                  ({member.displayStaffId})
                                </span>
                              </div>
                              <div className="text-[10px] font-mono font-semibold text-slate-500 tabular-nums mt-0.5">
                                In: {member.checkInDisplay} · Out: {member.checkOutDisplay}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <StatusPillBadge status={member.status} />
                            <span className="text-[9.5px] font-mono font-bold text-slate-500 tabular-nums">
                              {member.workedDisplay}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: MONTHLY SUMMARY VIEW */}
        {activeTab === 'summary' && (
          <div className="rounded-[22px] p-3.5 bg-white/95 border border-white shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[13.5px] font-black text-[#0F172A] tracking-tight">
                  Staff Wise Monthly Summary
                </h2>
                <p className="text-[10.5px] font-semibold text-slate-500">
                  Live Firestore rollup across both branches
                </p>
              </div>

              <div className="flex items-center gap-1 bg-rose-50/80 border border-rose-100 rounded-xl p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => shiftSummaryMonth(-1)}
                  className="w-6 h-6 rounded-lg bg-white text-slate-700 hover:text-[#E11D48] flex items-center justify-center cursor-pointer"
                  title="Previous Month"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-[10.5px] font-extrabold text-[#0F172A] whitespace-nowrap">
                  {formattedSummaryMonth}
                </span>
                <button
                  type="button"
                  onClick={() => shiftSummaryMonth(1)}
                  className="w-6 h-6 rounded-lg bg-white text-slate-700 hover:text-[#E11D48] flex items-center justify-center cursor-pointer"
                  title="Next Month"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {monthlySummaryRows.map((row) => (
                <div
                  key={row.staffId}
                  className="rounded-[16px] p-3 bg-slate-50/75 border border-slate-100 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <StaffAvatar src={row.profileImage} name={row.staffName} />
                      <div className="min-w-0">
                        <div className="text-[12px] font-extrabold text-[#0F172A] truncate">
                          {row.displayStaffId} – {row.staffName}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-500">
                          {row.branchName} · Worked{' '}
                          <span className="font-mono font-bold text-slate-700">
                            {row.totalWorkedDisplay}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[15px] font-black font-mono tabular-nums text-[#E11D48]">
                        {row.attendancePct}%
                      </div>
                      <div className="text-[9px] font-bold text-slate-400">Rate</div>
                    </div>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#E11D48] to-emerald-500"
                      style={{ width: `${row.attendancePct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 font-mono tabular-nums pt-0.5">
                    <span className="text-emerald-700">Present: {row.presentDays}</span>
                    <span className="text-amber-700">Late: {row.lateDays}</span>
                    <span className="text-rose-700">Absent: {row.absentDays}</span>
                    <span className="text-pink-700">Leave: {row.leaveDays}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: REPORTS VIEW */}
        {activeTab === 'reports' && (
          <div className="rounded-[22px] p-3.5 bg-white/95 border border-white shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-3">
            <div>
              <h2 className="text-[14px] font-black text-[#0F172A] tracking-tight">
                Admin Attendance Reports
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                Generate live daily &amp; monthly reports across Koliyanur &amp; Valavanur
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setIsFullReportsOpen(true)}
                className="w-full p-3 rounded-[16px] bg-gradient-to-r from-[#FFF1F2] to-white border border-rose-200/80 flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F43F5E] to-[#BE123C] text-white flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-black text-[#0F172A] truncate">
                      Full Attendance Reports Console
                    </div>
                    <div className="text-[10.5px] font-semibold text-slate-500 truncate">
                      Daily, Custom, Monthly &amp; Yearly Analytics
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#E11D48] shrink-0" />
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleExportPdf('daily')}
                  className="p-3 rounded-[16px] bg-slate-50 hover:bg-rose-50/60 border border-slate-200/80 flex flex-col gap-1.5 text-left cursor-pointer active:scale-95 transition-all"
                >
                  <div className="w-8 h-8 rounded-xl bg-rose-100 text-[#E11D48] flex items-center justify-center">
                    <FileText className="w-4 h-4" />
                  </div>
                  <span className="text-[11.5px] font-extrabold text-[#0F172A]">Daily PDF</span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {formattedSelectedDate}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportExcel('daily')}
                  className="p-3 rounded-[16px] bg-slate-50 hover:bg-emerald-50/60 border border-slate-200/80 flex flex-col gap-1.5 text-left cursor-pointer active:scale-95 transition-all"
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <span className="text-[11.5px] font-extrabold text-[#0F172A]">Daily Excel</span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {formattedSelectedDate}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportPdf('monthly')}
                  className="p-3 rounded-[16px] bg-slate-50 hover:bg-indigo-50/60 border border-slate-200/80 flex flex-col gap-1.5 text-left cursor-pointer active:scale-95 transition-all"
                >
                  <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                    <Download className="w-4 h-4" />
                  </div>
                  <span className="text-[11.5px] font-extrabold text-[#0F172A]">Monthly PDF</span>
                  <span className="text-[10px] font-semibold text-slate-500 truncate">
                    {formattedSummaryMonth}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportExcel('monthly')}
                  className="p-3 rounded-[16px] bg-slate-50 hover:bg-blue-50/60 border border-slate-200/80 flex flex-col gap-1.5 text-left cursor-pointer active:scale-95 transition-all"
                >
                  <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <span className="text-[11.5px] font-extrabold text-[#0F172A]">Monthly Excel</span>
                  <span className="text-[10px] font-semibold text-slate-500 truncate">
                    {formattedSummaryMonth}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* 7. BOTTOM 4 QUICK ACTION CARDS (MATCHING REFERENCE)       */}
      {/* ========================================================= */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {/* Action 1: Attendance Logs */}
        <button
          type="button"
          onClick={() => setIsFullReportsOpen(true)}
          className="rounded-[20px] p-3 bg-white/90 hover:bg-white border border-white shadow-[0_8px_22px_rgba(244,114,182,0.14),0_2px_6px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-2.5 text-left cursor-pointer active:scale-95 transition-all"
        >
          <div className="w-9 h-9 rounded-[11px] bg-gradient-to-br from-[#FF2A4B] to-[#DC143C] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(225,29,72,0.3)]">
            <Calendar className="w-4 h-4 stroke-[2.3]" />
          </div>
          <div className="flex items-end justify-between gap-1">
            <span className="text-[12px] font-black text-[#0F172A] leading-tight">
              Attendance Logs
            </span>
            <ChevronRight className="w-4 h-4 text-[#E11D48] shrink-0" />
          </div>
        </button>

        {/* Action 2: Staff Wise Report */}
        <button
          type="button"
          onClick={() => setActiveTab('summary')}
          className="rounded-[20px] p-3 bg-white/90 hover:bg-white border border-white shadow-[0_8px_22px_rgba(139,92,246,0.14),0_2px_6px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-2.5 text-left cursor-pointer active:scale-95 transition-all"
        >
          <div className="w-9 h-9 rounded-[11px] bg-gradient-to-br from-[#A855F7] to-[#7C3AED] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(124,58,237,0.3)]">
            <Users className="w-4 h-4 stroke-[2.3]" />
          </div>
          <div className="flex items-end justify-between gap-1">
            <span className="text-[12px] font-black text-[#0F172A] leading-tight">
              Staff Wise Report
            </span>
            <ChevronRight className="w-4 h-4 text-purple-600 shrink-0" />
          </div>
        </button>

        {/* Action 3: Branch Wise Report */}
        <button
          type="button"
          onClick={() => {
            setSelectedBranchFocus('all');
            setActiveTab('branch');
          }}
          className="rounded-[20px] p-3 bg-white/90 hover:bg-white border border-white shadow-[0_8px_22px_rgba(16,185,129,0.14),0_2px_6px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-2.5 text-left cursor-pointer active:scale-95 transition-all"
        >
          <div className="w-9 h-9 rounded-[11px] bg-gradient-to-br from-[#22C55E] to-[#16A34A] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(22,163,74,0.3)]">
            <MapPin className="w-4 h-4 stroke-[2.3]" />
          </div>
          <div className="flex items-end justify-between gap-1">
            <span className="text-[12px] font-black text-[#0F172A] leading-tight">
              Branch Wise Report
            </span>
            <ChevronRight className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
        </button>

        {/* Action 4: Export (PDF / Excel) */}
        <button
          type="button"
          onClick={() => setIsExportModalOpen(true)}
          className="rounded-[20px] p-3 bg-white/90 hover:bg-white border border-white shadow-[0_8px_22px_rgba(59,130,246,0.14),0_2px_6px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-2.5 text-left cursor-pointer active:scale-95 transition-all"
        >
          <div className="w-9 h-9 rounded-[11px] bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(37,99,235,0.3)]">
            <Download className="w-4 h-4 stroke-[2.3]" />
          </div>
          <div className="flex items-end justify-between gap-1">
            <div>
              <div className="text-[12px] font-black text-[#0F172A] leading-tight">Export</div>
              <div className="text-[9.5px] font-semibold text-slate-500 leading-tight">
                (PDF / Excel)
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-blue-600 shrink-0" />
          </div>
        </button>
      </div>

      {/* ========================================================= */}
      {/* 8. EXPORT MODAL (PDF / EXCEL)                             */}
      {/* ========================================================= */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-xs"
            onClick={() => setIsExportModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-[340px] rounded-[24px] p-4 bg-white/98 backdrop-blur-2xl border border-white shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-black text-[#0F172A]">Export Attendance</h3>
                <p className="text-[11px] font-semibold text-slate-500">
                  Choose format for {formattedSelectedDate} or {formattedSummaryMonth}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleExportPdf('daily')}
                className="w-full py-2.5 px-3 rounded-2xl bg-rose-50 hover:bg-rose-100/80 border border-rose-200/80 flex items-center justify-between text-left cursor-pointer active:scale-[0.98] transition-all"
              >
                <span className="flex items-center gap-2 text-[12px] font-extrabold text-rose-900">
                  <FileText className="w-4 h-4 text-[#E11D48]" />
                  Daily Report (PDF)
                </span>
                <span className="text-[10px] font-mono font-bold text-rose-600">
                  {formattedSelectedDate}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleExportExcel('daily')}
                className="w-full py-2.5 px-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/80 flex items-center justify-between text-left cursor-pointer active:scale-[0.98] transition-all"
              >
                <span className="flex items-center gap-2 text-[12px] font-extrabold text-emerald-900">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  Daily Report (Excel .xlsx)
                </span>
                <span className="text-[10px] font-mono font-bold text-emerald-700">
                  {formattedSelectedDate}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleExportPdf('monthly')}
                className="w-full py-2.5 px-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100/80 border border-indigo-200/80 flex items-center justify-between text-left cursor-pointer active:scale-[0.98] transition-all"
              >
                <span className="flex items-center gap-2 text-[12px] font-extrabold text-indigo-900">
                  <Download className="w-4 h-4 text-indigo-600" />
                  Monthly Summary (PDF)
                </span>
                <span className="text-[10px] font-mono font-bold text-indigo-700">
                  {formattedSummaryMonth}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleExportExcel('monthly')}
                className="w-full py-2.5 px-3 rounded-2xl bg-blue-50 hover:bg-blue-100/80 border border-blue-200/80 flex items-center justify-between text-left cursor-pointer active:scale-[0.98] transition-all"
              >
                <span className="flex items-center gap-2 text-[12px] font-extrabold text-blue-900">
                  <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                  Monthly Summary (Excel .xlsx)
                </span>
                <span className="text-[10px] font-mono font-bold text-blue-700">
                  {formattedSummaryMonth}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
