import React, { useState, useEffect, useMemo, useId } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Menu, 
  Bell, 
  User, 
  Clock, 
  Activity, 
  Zap, 
  ChevronRight, 
  ChevronDown, 
  Wrench, 
  Package, 
  Users, 
  FileText, 
  Search, 
  Settings, 
  CheckCircle2, 
  AlertTriangle, 
  ShoppingCart, 
  UserPlus, 
  BarChart2, 
  Moon,
  Plus,
  PackagePlus,
  X,
  LogIn,
  LogOut,
  Coffee,
  Calendar,
  TrendingUp,
  RotateCcw,
  ArrowUpRight,
  Crown,
  MapPin,
  Check,
  Loader2,
  Banknote,
  Smartphone,
  Calculator
} from 'lucide-react';
import { Transaction, UserProfile } from '../App';
import { DailySummaryWidget } from './DailySummaryWidget';
import { getShopShiftConfig, timeStringToMinutes } from '../utils/attendanceUtils';
import { LiveRecentActivityTicker } from './LiveRecentActivityTicker';
import { NotificationPopup } from './NotificationPopup';
import { TopPerformerLeaderboard } from './TopPerformerLeaderboard';
import { SyncStatusBadge } from './SyncStatusBadge';
import { DayEndCashClosingPage } from './DayEndCashClosingPage';
import { AdminBranchSelector } from './AdminBranchSelector';
import {
  buildDailyStaffAttendanceRows,
  computeAttendanceOverviewStats,
  formatIsoToShortDate,
  isAdminRole,
  toLocalIsoDate,
} from '../utils/adminAttendanceHelpers';
import {
  useRealtimeData,
  canonicalizeStaffId,
  getStaffIdAliases,
  normalizeCanonicalBranch,
  resolveStaffDefaultAvatar,
} from '../context/RealtimeDataContext';
import {
  approveAttendanceOrLeaveRequest,
  rejectAttendanceOrLeaveRequest,
} from '../services/attendanceApprovalService';
import {
  getServiceReceivedDate,
  getServiceCurrentStatus,
  mergeTransactionsAndServiceJobs
} from '../utils/serviceLifecycle';
import {
  getReturnsDeductionForDate,
  getReturnsDeductionForMonth,
  getReturnsDeductionAllTime,
} from '../utils/salesReturnUtils';
import {
  computeDailyCashTally,
  getSuggestedOpeningCash,
  buildClosingDocId,
  normalizeClosingBranch,
  formatINR,
} from '../utils/cashClosingUtils';

function parseDateFlexible(raw: any): Date | null {
  if (!raw) return null;
  if (raw instanceof Date && !isNaN(raw.getTime())) return raw;
  if (typeof raw === 'object' && raw !== null) {
    if ('toDate' in raw && typeof raw.toDate === 'function') {
      try {
        const d = raw.toDate();
        if (!isNaN(d.getTime())) return d;
      } catch {}
    }
    if ('seconds' in raw && typeof raw.seconds === 'number') {
      const d = new Date(raw.seconds * 1000);
      if (!isNaN(d.getTime())) return d;
    }
  }
  if (typeof raw === 'string') {
    const clean = raw.trim().split('•')[0].trim();
    const ymd = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) {
      const d = new Date(parseInt(ymd[1], 10), parseInt(ymd[2], 10) - 1, parseInt(ymd[3], 10), 12, 0, 0);
      if (!isNaN(d.getTime())) return d;
    }
    const dmy = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10), 12, 0, 0);
      if (!isNaN(d.getTime())) return d;
    }
    const d = new Date(clean);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

function toLocalYMD(raw: any): string {
  const d = parseDateFlexible(raw);
  if (!d) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function normalizeBranchKey(b?: string): 'koliyanur' | 'valavanur' | 'all' {
  if (!b) return 'all';
  const s = String(b).toLowerCase().trim();
  if (s === 'all') return 'all';
  if (s.includes('valavanur') || s.includes('branch_2') || s === 'vln' || s.includes('branch 2')) return 'valavanur';
  if (s.includes('koliyanur') || s.includes('main') || s.includes('branch_1') || s === 'kly') return 'koliyanur';
  return 'all';
}

interface HomeDashboardViewProps {
  currentUser?: UserProfile | null;
  transactions?: Transaction[];
  products?: any[];
  customersList?: any[];
  selectedBranch?: 'all' | 'main_branch' | 'branch_2';
  setSelectedBranch?: (branch: 'all' | 'main_branch' | 'branch_2') => void;
  onNavigate?: (tab: string) => void;
  onOpenStaffPerformance?: (staffId?: string) => void;
  onOpenNewSale?: () => void;
  onOpenNewService?: () => void;
  onOpenQuickSearch?: () => void;
  onOpenCreateNeed?: () => void;
  onOpenAddStock?: () => void;
  onOpenAddCustomer?: () => void;
  onOpenCustomerModal?: () => void;
  onSelectService?: (service: Transaction) => void;
  onLogout?: () => void;
  attendanceStatus?: 'not-checked-in' | 'checked-in' | 'checked-out' | 'leave' | 'absent' | string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  elapsedMinutes?: number;
  totalWorkedMinutes?: number;
  handleCheckIn?: () => void;
  handleCheckOut?: () => void;
  handleLeave?: () => void;
  todaySalesValue?: number;
  salesTarget?: number;
  unreadCount?: number;
  attendanceRecords?: any[];
  notifications?: any[];
  onSelectNotification?: (id: string) => void;
}

// Helper to generate smooth flowing SVG sparkline curve paths based on real data array
function generateSmoothSparkline(values: number[], width = 34, height = 16): string {
  if (!values || values.length === 0) {
    return `M 2 ${height / 2} L ${width - 2} ${height / 2}`;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const paddingY = 2.5;
  const usableH = height - paddingY * 2;
  const stepX = (width - 4) / Math.max(1, values.length - 1);

  const points = values.map((val, idx) => {
    const x = 2 + idx * stepX;
    const y = height - paddingY - ((val - min) / range) * usableH;
    return { x, y };
  });

  if (points.length === 1) {
    return `M 2 ${height / 2} L ${width - 2} ${height / 2}`;
  }

  // Smooth bezier curve calculation
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  currentUser,
  transactions = [],
  products = [],
  customersList = [],
  selectedBranch = 'all',
  setSelectedBranch,
  onNavigate,
  onOpenStaffPerformance,
  onOpenNewSale,
  onOpenNewService,
  onOpenQuickSearch,
  onOpenCreateNeed,
  onOpenAddStock,
  onOpenAddCustomer,
  onSelectService,
  unreadCount = 1,
  attendanceStatus = 'not-checked-in',
  checkInTime,
  checkOutTime,
  elapsedMinutes,
  totalWorkedMinutes,
  handleCheckIn,
  handleCheckOut,
  handleLeave,
  todaySalesValue,
  attendanceRecords = [],
  notifications = [],
  onSelectNotification,
}) => {
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [isFabOpen, setIsFabOpen] = useState(false);
  const [isNotificationPopupOpen, setIsNotificationPopupOpen] = useState(false);
  const [isCashClosingOpen, setIsCashClosingOpen] = useState(false);
  const {
    rawServiceJobs,
    allMergedTransactions,
    staffDirectory,
    attendanceRecords: rtAttendanceRecords,
    leaveRequests,
    returnsList,
    paymentTransactions,
    expensesList,
    dayClosingsList,
  } = useRealtimeData();

  const [processingLeaveId, setProcessingLeaveId] = useState<string | null>(null);
  const [leaveActionNotice, setLeaveActionNotice] = useState<string | null>(null);

  const isAdminUser = isAdminRole(currentUser);

  const adminLiveAttendanceRecords = useMemo(
    () => (rtAttendanceRecords.length > 0 ? rtAttendanceRecords : attendanceRecords || []),
    [rtAttendanceRecords, attendanceRecords]
  );

  const adminTodayIso = toLocalIsoDate(currentTime);

  // Pending leave requests visible to Admin for 1-tap approval/rejection
  const pendingLeaveRequests = useMemo(() => {
    if (!isAdminUser) return [];
    return (leaveRequests || []).filter(
      (r) =>
        (r.requestType === 'leave' || !r.requestType || r.requestedStatus === 'Leave') &&
        String(r.status || '').toLowerCase() === 'pending'
    );
  }, [isAdminUser, leaveRequests]);

  // Current staff member's leave request for today (Pending / Approved / Rejected)
  const myTodayLeaveRequest = useMemo(() => {
    if (isAdminUser || !currentUser) return null;
    const myAliases = new Set(
      [
        ...getStaffIdAliases(currentUser.staffId || currentUser.id || ''),
        canonicalizeStaffId(currentUser.staffId || currentUser.id || ''),
        String(currentUser.id || '').toUpperCase().trim(),
        String(currentUser.staffId || '').toUpperCase().trim(),
      ].filter(Boolean)
    );
    return (
      (leaveRequests || []).find((r) => {
        const isLeaveReq =
          r.requestType === 'leave' || !r.requestType || r.requestedStatus === 'Leave';
        if (!isLeaveReq || r.date !== adminTodayIso) return false;
        const empId = String(r.employeeId || '').toUpperCase().trim();
        const stfId = String(r.staffId || '').toUpperCase().trim();
        return (
          myAliases.has(empId) ||
          myAliases.has(stfId) ||
          myAliases.has(canonicalizeStaffId(empId)) ||
          myAliases.has(canonicalizeStaffId(stfId))
        );
      }) || null
    );
  }, [isAdminUser, currentUser, leaveRequests, adminTodayIso]);

  const handleQuickApproveLeave = async (req: any) => {
    if (processingLeaveId) return;
    setProcessingLeaveId(req.id);
    try {
      await approveAttendanceOrLeaveRequest(req, currentUser);
      setLeaveActionNotice(`Approved leave for ${req.employeeName || req.staffId}`);
      window.setTimeout(() => setLeaveActionNotice(null), 3000);
    } catch (err) {
      console.error('Failed to approve leave:', err);
      setLeaveActionNotice('Could not approve leave request');
      window.setTimeout(() => setLeaveActionNotice(null), 3000);
    } finally {
      setProcessingLeaveId(null);
    }
  };

  const handleQuickRejectLeave = async (req: any) => {
    if (processingLeaveId) return;
    setProcessingLeaveId(req.id);
    try {
      await rejectAttendanceOrLeaveRequest(req, currentUser);
      setLeaveActionNotice(`Declined leave for ${req.employeeName || req.staffId}`);
      window.setTimeout(() => setLeaveActionNotice(null), 3000);
    } catch (err) {
      console.error('Failed to reject leave:', err);
      setLeaveActionNotice('Could not decline leave request');
      window.setTimeout(() => setLeaveActionNotice(null), 3000);
    } finally {
      setProcessingLeaveId(null);
    }
  };

  const adminDailyAttendanceRows = useMemo(() => {
    if (!isAdminUser) return [];
    return buildDailyStaffAttendanceRows(staffDirectory, adminLiveAttendanceRecords, adminTodayIso);
  }, [isAdminUser, staffDirectory, adminLiveAttendanceRecords, adminTodayIso]);

  const adminAttendanceStats = useMemo(
    () => computeAttendanceOverviewStats(adminDailyAttendanceRows),
    [adminDailyAttendanceRows]
  );

  // Branch-scoped transactions + service_jobs from centralized RealtimeDataContext
  const effectiveTransactions = useMemo(() => {
    const activeBranch =
      currentUser?.role !== 'admin' && currentUser?.branch
        ? normalizeCanonicalBranch(currentUser.branch)
        : normalizeCanonicalBranch(selectedBranch);

    const primaryList = allMergedTransactions.length > 0 ? allMergedTransactions : mergeTransactionsAndServiceJobs(transactions || [], rawServiceJobs || []);
    return primaryList.filter((t) => {
      if (activeBranch === 'all') return true;
      const tb = normalizeCanonicalBranch(t.branch);
      if (tb === 'all') return true;
      return tb === activeBranch;
    });
  }, [allMergedTransactions, transactions, rawServiceJobs, currentUser?.role, currentUser?.branch, selectedBranch]);

  // Close FAB menu on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFabOpen) {
        setIsFabOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFabOpen]);

  const handleFabAction = (actionFn?: () => void) => {
    setIsFabOpen(false);
    if (actionFn) {
      actionFn();
    }
  };

  // Real-time live clock ticking every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Format digital time: 08:24:15 AM
  const formattedTime = currentTime.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  // Format date: 23 Oct 2026, Friday
  const dayNumber = currentTime.getDate();
  const monthName = currentTime.toLocaleDateString('en-US', { month: 'short' });
  const yearNumber = currentTime.getFullYear();
  const formattedDate = `${dayNumber} ${monthName} ${yearNumber}`;
  const dayOfWeek = currentTime.toLocaleDateString('en-US', { weekday: 'long' });

  // Dynamic greeting, background image and night-mode styling based on time of day
  const currentHour = currentTime.getHours();

  // Evening after 6 o'clock (18:00) until morning 5:00 AM font color must change to white
  const isNight = currentHour >= 18 || currentHour < 5;

  let timeGreeting = 'Good Morning';
  let greetingEmoji = '☀️';
  let greetingBgImage = '/back.png';

  if (currentHour >= 5 && currentHour < 12) {
    // 5 AM to 12 PM: Morning sunrise
    timeGreeting = 'Good Morning';
    greetingEmoji = '☀️';
    greetingBgImage = '/back.png';
  } else if (currentHour >= 12 && currentHour < 17) {
    // 12 PM to 5 PM: Daytime blue sky
    timeGreeting = 'Good Afternoon';
    greetingEmoji = '🌤️';
    greetingBgImage = '/back2.png';
  } else if (currentHour >= 17 && currentHour < 18) {
    // 5 PM to 6 PM: Golden sunset
    timeGreeting = 'Good Evening';
    greetingEmoji = '🌅';
    greetingBgImage = '/back3.png';
  } else {
    // 6 PM to 5 AM: Starry night sky (white font color)
    timeGreeting = currentHour >= 21 || currentHour < 5 ? 'Good Night' : 'Good Evening';
    greetingEmoji = '🌙';
    greetingBgImage = '/back4.png';
  }

  const displayName = currentUser?.name ? currentUser.name.split(' ')[0] : 'Arul';
  const profileImg =
    currentUser?.profileImage ||
    resolveStaffDefaultAvatar(currentUser?.staffId || currentUser?.id || currentUser?.name, currentUser?.role);

  // Real-time Attendance Evaluation (strict time parsing rejects placeholders like "--", "N/A", "Working...")
  const isLeave = attendanceStatus === 'leave';
  const isAbsent = attendanceStatus === 'absent';
  const hasValidCheckIn = useMemo(
    () => !isLeave && !isAbsent && timeStringToMinutes(checkInTime) !== null,
    [checkInTime, isLeave, isAbsent]
  );
  const hasValidCheckOut = useMemo(
    () => !isLeave && !isAbsent && attendanceStatus !== 'checked-in' && timeStringToMinutes(checkOutTime) !== null,
    [checkOutTime, attendanceStatus, isLeave, isAbsent]
  );

  // Count user leaves taken
  const userLeaveDaysCount = useMemo(() => {
    if (!currentUser || !attendanceRecords || attendanceRecords.length === 0) return 0;
    const curStaffId = (currentUser.staffId || '').toUpperCase();
    const curId = (currentUser.id || '').toUpperCase();

    return attendanceRecords.filter((r) => {
      const empId = (r.employeeId || '').toUpperCase();
      const stfId = (r.staffId || '').toUpperCase();
      const isUser = empId === curStaffId || empId === curId || stfId === curStaffId || stfId === curId;
      return isUser && (r.status === 'Leave' || r.isLeave === true);
    }).length;
  }, [attendanceRecords, currentUser]);

  // Calculation for Attendance Working Hours (Round Progress Bar)
  const calculatedWorkedMinutes = useMemo(() => {
    if (hasValidCheckOut && totalWorkedMinutes && totalWorkedMinutes > 0) return totalWorkedMinutes;
    if (!hasValidCheckIn || !checkInTime) {
      if (elapsedMinutes && elapsedMinutes > 0) return elapsedMinutes;
      return 0;
    }
    
    try {
      const now = new Date();
      const timeMatch = checkInTime.match(/(\d+):(\d+)(?::(\d+))?\s*(AM|PM)?/i);
      if (!timeMatch) return 0;

      let hrs = parseInt(timeMatch[1], 10);
      const mins = parseInt(timeMatch[2], 10);
      const ampm = timeMatch[4];

      if (ampm) {
        if (ampm.toUpperCase() === 'PM' && hrs < 12) hrs += 12;
        if (ampm.toUpperCase() === 'AM' && hrs === 12) hrs = 0;
      }

      const checkInDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hrs, mins, 0);

      let end = now;
      if (hasValidCheckOut && checkOutTime) {
        const outMatch = checkOutTime.match(/(\d+):(\d+)(?::(\d+))?\s*(AM|PM)?/i);
        if (outMatch) {
          let outHrs = parseInt(outMatch[1], 10);
          const outMins = parseInt(outMatch[2], 10);
          const outAmpm = outMatch[4];
          if (outAmpm) {
            if (outAmpm.toUpperCase() === 'PM' && outHrs < 12) outHrs += 12;
            if (outAmpm.toUpperCase() === 'AM' && outHrs === 12) outHrs = 0;
          }
          end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), outHrs, outMins, 0);
        }
      }

      const diffMs = end.getTime() - checkInDate.getTime();
      if (diffMs > 0) {
        return Math.floor(diffMs / (1000 * 60));
      }
    } catch (e) {
      // fallback
    }
    return 0;
  }, [totalWorkedMinutes, elapsedMinutes, hasValidCheckIn, checkInTime, hasValidCheckOut, checkOutTime, currentTime]);

  const shopShift = useMemo(() => getShopShiftConfig(currentTime), [currentTime]);
  const standardShiftMinutes = shopShift.targetMinutes;
  const targetHoursLabel = `${shopShift.targetHours}h 00m`;

  const workHoursPercentage = useMemo(() => {
    if (!hasValidCheckIn || calculatedWorkedMinutes <= 0) return 0;
    return Math.min(100, Math.round((calculatedWorkedMinutes / standardShiftMinutes) * 100));
  }, [calculatedWorkedMinutes, hasValidCheckIn, standardShiftMinutes]);

  const attendanceRingGradId = useId();

  const formattedWorkedHours = useMemo(() => {
    if (!hasValidCheckIn || calculatedWorkedMinutes <= 0) return '0h 00m';
    const h = Math.floor(calculatedWorkedMinutes / 60);
    const m = calculatedWorkedMinutes % 60;
    return `${h}h ${m < 10 ? '0' : ''}${m}m`;
  }, [calculatedWorkedMinutes, hasValidCheckIn]);

  const remainingShiftLabel = useMemo(() => {
    if (isLeave) return 'Approved leave';
    if (isAbsent) return 'Marked absent';
    if (hasValidCheckOut) {
      return workHoursPercentage >= 100 ? 'Full shift logged' : 'Shift logged';
    }
    if (hasValidCheckIn) {
      const rem = Math.max(0, standardShiftMinutes - calculatedWorkedMinutes);
      if (rem <= 0) return 'Target reached';
      const h = Math.floor(rem / 60);
      const m = rem % 60;
      return `${h}h ${String(m).padStart(2, '0')}m left`;
    }
    return `${shopShift.startTime12} – ${shopShift.endTime12}`;
  }, [isLeave, isAbsent, hasValidCheckOut, hasValidCheckIn, workHoursPercentage, standardShiftMinutes, calculatedWorkedMinutes, shopShift]);

  // 1. Metric: Today's Sales (Real sum, no fake constant)
  const todayDatePrefix = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  type SummaryPeriod = 'All' | 'This Month' | 'Today';
  const [salesPeriod, setSalesPeriod] = useState<SummaryPeriod>('All');
  const [servicePeriod, setServicePeriod] = useState<SummaryPeriod>('All');

  const [selectedSummaryDate, setSelectedSummaryDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

  const isSelectedDateToday = selectedSummaryDate === todayDatePrefix;

  // Formatted date label for display matching reference "Nov 07, 2026"
  const formattedFullSummaryDate = useMemo(() => {
    try {
      const parts = selectedSummaryDate.split('-');
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
      }
    } catch {}
    return selectedSummaryDate;
  }, [selectedSummaryDate]);

  const currentMonthPrefix = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const targetSummaryDay = selectedSummaryDate || todayDatePrefix;
  const targetSummaryMonth = targetSummaryDay.slice(0, 7) || currentMonthPrefix;

  const isSalesRecord = (t: any): boolean => {
    const idUpper = String(t?.id || '').toUpperCase();
    const isInvoice = idUpper.startsWith('INV') || idUpper.startsWith('ORD') || idUpper.startsWith('SAL');
    const isExplicitService =
      t?.category === 'Service' ||
      idUpper.startsWith('SRV') ||
      idUpper.startsWith('JS') ||
      idUpper.startsWith('JOB') ||
      t?.type === 'service';
    const isSale = t?.type === 'sale' || t?.isSale || isInvoice || t?.category === 'Sales' || t?.category === 'Accessories';
    if (!isSale || (!t?.isSale && t?.type !== 'sale' && !isInvoice && isExplicitService)) return false;
    if (String(t?.status || '').toLowerCase() === 'cancelled') return false;
    return true;
  };

  const isServiceRecord = (t: any): boolean => {
    const idUpper = String(t?.id || '').toUpperCase();
    return (
      t?.category === 'Service' ||
      idUpper.startsWith('SRV') ||
      idUpper.startsWith('JS') ||
      idUpper.startsWith('JOB') ||
      t?.type === 'service'
    );
  };

  // Sales Summary Calculation (Strictly live real data, 0 when empty)
  const salesDisplayData = useMemo(() => {
    const allSalesTxns = effectiveTransactions.filter(isSalesRecord);

    const filteredTxns = allSalesTxns.filter((t) => {
      if (salesPeriod === 'All') return true;
      const tYMD = toLocalYMD(t.date) || toLocalYMD(t.createdAt) || toLocalYMD((t as any).receivedDate);
      if (!tYMD) return false;
      if (salesPeriod === 'Today') {
        return tYMD === targetSummaryDay;
      }
      if (salesPeriod === 'This Month') {
        return tYMD.startsWith(targetSummaryMonth);
      }
      return true;
    });

    const grossRevenue = filteredTxns.reduce(
      (acc, t) => acc + (Number(t.price ?? (t as any).grandTotal ?? (t as any).totalAmount ?? t.amount ?? (t as any).total) || 0),
      0
    );
    const periodReturnsDeduction =
      salesPeriod === 'Today'
        ? getReturnsDeductionForDate(returnsList, targetSummaryDay, selectedBranch || 'all', allSalesTxns)
        : salesPeriod === 'This Month'
        ? getReturnsDeductionForMonth(returnsList, targetSummaryMonth, selectedBranch || 'all', allSalesTxns)
        : getReturnsDeductionAllTime(returnsList, selectedBranch || 'all', allSalesTxns);
    const realRevenue = grossRevenue - periodReturnsDeduction;
    const realInvoices = filteredTxns.length;

    const realCustomersSet = new Set<string>();
    filteredTxns.forEach((t, idx) => {
      const rawPhone = String(t.customerMobile || (t as any).phone || (t as any).mobile || '').trim();
      const digits = rawPhone.replace(/\D/g, '');
      const rawName = String((t as any).customerName || (t as any).clientName || '').trim();
      const nameLower = rawName.toLowerCase();

      if (digits.length >= 6 && !/^0+$/.test(digits)) {
        realCustomersSet.add(`tel:${digits.slice(-10)}`);
      } else if (
        rawName &&
        nameLower !== 'n/a' &&
        nameLower !== '-' &&
        nameLower !== 'walk-in customer' &&
        nameLower !== 'walk-in' &&
        nameLower !== 'walkin'
      ) {
        realCustomersSet.add(`name:${nameLower}`);
      } else {
        realCustomersSet.add(`anon:${t.id || idx}`);
      }
    });
    const realCustomers = realCustomersSet.size;

    const realItemsSold = filteredTxns.reduce((acc, t) => {
      if (Array.isArray((t as any).items) && (t as any).items.length > 0) {
        const sumQty = (t as any).items.reduce((s: number, it: any) => s + (Number(it?.quantity ?? it?.qty ?? 1) || 1), 0);
        return acc + (sumQty > 0 ? sumQty : 1);
      }
      const qty = Number((t as any).quantity ?? (t as any).accessoryQty ?? (t as any).itemsCount ?? 1);
      return acc + (!isNaN(qty) && qty > 0 ? qty : 1);
    }, 0);

    const periodLabel =
      salesPeriod === 'All' ? 'All Time' : salesPeriod === 'This Month' ? 'This Month' : 'Today';

    return {
      revenue: realRevenue,
      invoices: realInvoices,
      customers: realCustomers,
      itemsSold: realItemsSold,
      periodLabel
    };
  }, [effectiveTransactions, salesPeriod, targetSummaryDay, targetSummaryMonth, returnsList, selectedBranch]);

  // Service Summary Calculation (Strictly live real data, 0 when empty, Done + Prog + Ret = Total)
  const serviceDisplayData = useMemo(() => {
    const allServiceTxns = effectiveTransactions.filter(isServiceRecord);

    const filteredTxns = allServiceTxns.filter((t) => {
      if (servicePeriod === 'All') return true;
      const d =
        getServiceReceivedDate(t) ||
        parseDateFlexible((t as any).receivedDate) ||
        parseDateFlexible(t.date) ||
        parseDateFlexible(t.createdAt);
      const tYMD = d ? toLocalYMD(d) : '';
      if (!tYMD) return false;
      if (servicePeriod === 'Today') {
        return tYMD === targetSummaryDay;
      }
      if (servicePeriod === 'This Month') {
        return tYMD.startsWith(targetSummaryMonth);
      }
      return true;
    });

    const realTotal = filteredTxns.length;
    let realCompleted = 0; // Done: Delivered
    let realInProgress = 0; // Prog: Received, Checking, Repairing, Ready
    let realReturned = 0; // Ret: Return, Failed

    filteredTxns.forEach((t) => {
      const norm = getServiceCurrentStatus(t);
      if (norm === 'Delivered') {
        realCompleted++;
      } else if (norm === 'Return' || norm === 'Failed') {
        realReturned++;
      } else {
        realInProgress++;
      }
    });

    const periodLabel =
      servicePeriod === 'All' ? 'All Time' : servicePeriod === 'This Month' ? 'This Month' : 'Today';

    return {
      totalService: realTotal,
      completed: realCompleted,
      inProgress: realInProgress,
      returned: realReturned,
      periodLabel
    };
  }, [effectiveTransactions, servicePeriod, targetSummaryDay, targetSummaryMonth]);

  const calculatedTodaySales = useMemo(() => {
    const allSales = effectiveTransactions.filter(isSalesRecord);
    const grossSum = allSales
      .filter((t) => {
        const tYMD = toLocalYMD(t.date) || toLocalYMD(t.createdAt) || toLocalYMD((t as any).receivedDate);
        return tYMD === todayDatePrefix;
      })
      .reduce((acc, t) => acc + (Number(t.price ?? (t as any).grandTotal ?? (t as any).totalAmount ?? t.amount ?? (t as any).total) || 0), 0);
    const todayReturns = getReturnsDeductionForDate(returnsList, todayDatePrefix, selectedBranch || 'all', allSales);
    return grossSum - todayReturns;
  }, [effectiveTransactions, todayDatePrefix, returnsList, selectedBranch]);

  // 7-day Sales Flowing Curve Values (strictly real net data after daily returns)
  const sales7DayTrend = useMemo(() => {
    const allSales = effectiveTransactions.filter(isSalesRecord);
    const days: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dayGross = allSales
        .filter((t) => {
          const tYMD = toLocalYMD(t.date) || toLocalYMD(t.createdAt) || toLocalYMD((t as any).receivedDate);
          return tYMD === dStr;
        })
        .reduce((acc, t) => acc + (Number(t.price ?? (t as any).grandTotal ?? (t as any).totalAmount ?? t.amount ?? (t as any).total) || 0), 0);
      const dayRet = getReturnsDeductionForDate(returnsList, dStr, selectedBranch || 'all', allSales);
      days.push(Math.max(0, dayGross - dayRet));
    }
    return days;
  }, [effectiveTransactions, returnsList, selectedBranch]);

  const salesSparklinePath = useMemo(() => {
    return generateSmoothSparkline(sales7DayTrend, 34, 16);
  }, [sales7DayTrend]);

  // 2. Metric: Today's Service Count (Real count)
  const calculatedTodayServices = useMemo(() => {
    return effectiveTransactions.filter((t) => {
      if (!isServiceRecord(t)) return false;
      const d = getServiceReceivedDate(t) || parseDateFlexible((t as any).receivedDate) || parseDateFlexible(t.date) || parseDateFlexible(t.createdAt);
      return d ? toLocalYMD(d) === todayDatePrefix : false;
    }).length;
  }, [effectiveTransactions, todayDatePrefix]);

  // 7-day Services Flowing Curve Values (strictly real data)
  const services7DayTrend = useMemo(() => {
    const days: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dayCount = effectiveTransactions.filter((t) => {
        if (!isServiceRecord(t)) return false;
        const dt = getServiceReceivedDate(t) || parseDateFlexible((t as any).receivedDate) || parseDateFlexible(t.date) || parseDateFlexible(t.createdAt);
        return dt ? toLocalYMD(dt) === dStr : false;
      }).length;
      days.push(dayCount);
    }
    return days;
  }, [effectiveTransactions]);

  const servicesSparklinePath = useMemo(() => {
    return generateSmoothSparkline(services7DayTrend, 34, 16);
  }, [services7DayTrend]);

  // 3. Metric: Total Stock Count (Real count)
  const calculatedTotalStock = useMemo(() => {
    if (products && products.length > 0) {
      return products.reduce((acc, p) => acc + (Number(p.stock ?? p.quantity ?? 0) || 0), 0);
    }
    return 0;
  }, [products]);

  // Stock Flowing Curve Values (strictly real data)
  const stockFlowTrend = useMemo(() => {
    if (products && products.length > 0) {
      const sample = products.slice(0, 7).map((p) => Number(p.stock ?? p.quantity ?? 0));
      while (sample.length < 7) {
        sample.push(sample[sample.length - 1] || 0);
      }
      return sample;
    }
    return [0, 0, 0, 0, 0, 0, 0];
  }, [products]);

  const stockSparklinePath = useMemo(() => {
    return generateSmoothSparkline(stockFlowTrend, 34, 16);
  }, [stockFlowTrend]);

  // 4. Metric: Total Customers Count (Real count)
  const calculatedTotalCustomers = useMemo(() => {
    if (customersList && customersList.length > 0) {
      return customersList.length;
    }
    const uniquePhones = new Set(
      effectiveTransactions
        .map((t) => t.customerMobile || (t as any).phone || (t as any).mobile)
        .filter(Boolean)
    );
    return uniquePhones.size;
  }, [customersList, effectiveTransactions]);

  // Customer Flowing Curve Values (strictly real data)
  const customerFlowTrend = useMemo(() => {
    const days: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dayCusts = effectiveTransactions.filter((t) => {
        const dt = getServiceReceivedDate(t) || parseDateFlexible((t as any).receivedDate) || parseDateFlexible(t.date) || parseDateFlexible(t.createdAt);
        return dt ? toLocalYMD(dt) === dStr : false;
      }).length;
      days.push(dayCusts);
    }
    return days;
  }, [effectiveTransactions]);

  const customersSparklinePath = useMemo(() => {
    return generateSmoothSparkline(customerFlowTrend, 34, 16);
  }, [customerFlowTrend]);

  // 5. Service Status Counts (Exact real counts from effectiveTransactions)
  const serviceCounts = useMemo(() => {
    const counts = {
      received: 0,
      checking: 0,
      repairing: 0,
      ready: 0,
      failed: 0,
      delivered: 0,
    };

    const serviceList = effectiveTransactions.filter(isServiceRecord);

    serviceList.forEach((t) => {
      const norm = getServiceCurrentStatus(t);
      if (norm === 'Delivered') counts.delivered++;
      else if (norm === 'Failed' || norm === 'Return') counts.failed++;
      else if (norm === 'Ready') counts.ready++;
      else if (norm === 'Repairing') counts.repairing++;
      else if (norm === 'Checking') counts.checking++;
      else counts.received++;
    });

    return counts;
  }, [effectiveTransactions]);

  // 6. Pending Alerts (Exact real counts)
  const pendingAlerts = useMemo(() => {
    const serviceList = effectiveTransactions.filter(isServiceRecord);

    const pendingServicesCount = serviceList.filter((t) => {
      const norm = getServiceCurrentStatus(t);
      return norm === 'Received' || norm === 'Checking' || norm === 'Repairing';
    }).length;

    const readyForPickupCount = serviceList.filter((t) => getServiceCurrentStatus(t) === 'Ready').length;

    const lowStockCount = (products || []).filter((p) => {
      const q = Number(p.stock ?? p.quantity ?? 0);
      return q <= 5;
    }).length;

    return {
      pendingServices: pendingServicesCount,
      readyForPickup: readyForPickupCount,
      lowStock: lowStockCount,
    };
  }, [effectiveTransactions, products]);

  // 7. Recent Service Entries (Populate with top 3 actual latest services from live transactions)
  // 7. Recent Service Entries (Populate with latest actual services from live transactions)
  const recentServiceEntries = useMemo(() => {
    const services = (transactions || [])
      .filter((t) => t.category === 'Service' || String(t.id).startsWith('SRV') || String(t.id).startsWith('JS') || t.type === 'service')
      .sort((a, b) => {
        const timeA = new Date((a as any).receivedDate || a.date || a.createdAt || 0).getTime();
        const timeB = new Date((b as any).receivedDate || b.date || b.createdAt || 0).getTime();
        return timeB - timeA;
      });

    return services.slice(0, 4).map((s, idx) => {
      const rawStatus = (s.status || (s as any).currentStatus || 'Received').trim();
      let badgeColor = 'bg-rose-100 text-[#FF2D55]';
      const sLower = rawStatus.toLowerCase();
      if (sLower.includes('check') || sLower.includes('inspect')) badgeColor = 'bg-[#FFF3D6] text-[#D97706]';
      else if (sLower.includes('repair') || sLower.includes('progress')) badgeColor = 'bg-[#F3E8FF] text-[#9333EA]';
      else if (sLower.includes('ready')) badgeColor = 'bg-[#DCFCE7] text-[#16A34A]';
      else if (sLower.includes('deliver')) badgeColor = 'bg-[#E0F2FE] text-[#0284C7]';
      else if (sLower.includes('fail') || sLower.includes('cancel')) badgeColor = 'bg-[#FFE4EC] text-[#E11D48]';

      const srvDate = s.date || (s as any).receivedDate || (s as any).createdAt || formattedDate;
      const cleanDate = srvDate.split(' ')[0];

      return {
        id: s.id || `SRV${261000 + idx}`,
        brandModel: `${s.brand || ''} ${s.model || 'Device'}`.trim() || 'Smartphone',
        customerName: s.customerName || (s as any).clientName || 'Walk-in Customer',
        customerMobile: s.customerMobile || (s as any).phone || (s as any).mobile || '',
        issue: (s as any).customerComplaint || (s as any).repairIssue || (s as any).issue || '',
        price: Number(s.price || (s as any).estimatedAmount || (s as any).amount || 0),
        date: cleanDate,
        status: rawStatus,
        badgeColor,
        raw: s,
      };
    });
  }, [transactions, formattedDate]);

  // Frosted Translucent Liquid Glass Card Style (identical to Date & Time widget on the Hero Card)
  const glassCardStyle: React.CSSProperties = {
    backdropFilter: 'blur(20px)',
    WebkitBackdropFilter: 'blur(20px)',
  };

  // Premium Translucent Liquid Glass Style for Business Summary Cards (40-60% opacity, 18px blur, 0.75 white border, soft ambient shadow & subtle inner highlight)
  const liquidGlassCardStyle: React.CSSProperties = {
    backgroundColor: 'rgba(255, 255, 255, 0.52)',
    backdropFilter: 'blur(18px)',
    WebkitBackdropFilter: 'blur(18px)',
    border: '1px solid rgba(255, 255, 255, 0.75)',
    boxShadow: '0 8px 24px rgba(255, 175, 195, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.85)',
  };

  const unifiedCardClass = "bg-white/60 hover:bg-white/75 backdrop-blur-xl border border-white/85 rounded-[18px] shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all";

  const homeCashClosingPreview = useMemo(() => {
    const activeDateISO = selectedSummaryDate || adminTodayIso;
    const mergedTxns = allMergedTransactions.length > 0 ? allMergedTransactions : transactions;
    const tally = computeDailyCashTally({
      dateISO: activeDateISO,
      selectedBranch: selectedBranch || 'all',
      transactions: mergedTxns,
      returnsList,
      expensesList,
      paymentTransactions,
    });
    const targetDocId = buildClosingDocId(selectedBranch || 'all', activeDateISO);
    const closedRecord =
      dayClosingsList.find(
        (c) =>
          c.id === targetDocId ||
          (c.dateISO === activeDateISO &&
            normalizeClosingBranch(c.branch) === normalizeClosingBranch(selectedBranch || 'all'))
      ) || null;
    const suggestedOpening = getSuggestedOpeningCash(dayClosingsList, activeDateISO, selectedBranch || 'all');
    const openingCash = closedRecord ? Number(closedRecord.openingCash) || 0 : suggestedOpening.amount;
    const expectedCash = Math.round(openingCash + tally.netCashMovement);
    return {
      dateISO: activeDateISO,
      expectedCash,
      netUpi: Math.round(tally.netUpi),
      cashExpenses: Math.round(tally.cashExpenses),
      cashRefunds: Math.round(tally.cashRefunds),
      closedRecord,
    };
  }, [
    selectedSummaryDate,
    adminTodayIso,
    selectedBranch,
    allMergedTransactions,
    transactions,
    returnsList,
    expensesList,
    paymentTransactions,
    dayClosingsList,
  ]);

  if (isCashClosingOpen) {
    return (
      <DayEndCashClosingPage
        onBack={() => setIsCashClosingOpen(false)}
        transactions={allMergedTransactions.length > 0 ? allMergedTransactions : transactions}
        currentUser={currentUser}
        initialBranch={
          selectedBranch === 'main_branch' || selectedBranch === 'branch_2' || selectedBranch === 'all'
            ? selectedBranch
            : 'all'
        }
        initialDateISO={selectedSummaryDate || adminTodayIso}
      />
    );
  }

  return (
    <div className="w-full min-h-screen bg-transparent select-none pb-36 pt-2 relative overflow-x-clip">
      {/* Ambient Liquid Glass Lighting Blobs - Gives all backdrop-blur cards rich colors and depth to blur through */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-10 -left-16 w-72 h-72 rounded-full bg-gradient-to-br from-pink-400/30 via-rose-300/25 to-pink-200/10 blur-[55px] animate-pulse" style={{ animationDuration: '8s' }} />
        <div className="absolute top-[32%] -right-16 w-80 h-80 rounded-full bg-gradient-to-tr from-purple-400/25 via-pink-300/20 to-sky-300/25 blur-[65px]" />
        <div className="absolute top-[58%] -left-14 w-76 h-76 rounded-full bg-gradient-to-br from-amber-300/25 via-rose-300/25 to-pink-400/20 blur-[60px]" />
        <div className="absolute bottom-16 right-0 w-88 h-88 rounded-full bg-gradient-to-t from-pink-400/30 via-rose-200/25 to-purple-300/20 blur-[70px]" />
      </div>

      <div className="w-full max-w-[400px] mx-auto px-2.5 sm:px-3 space-y-3 relative z-10 mt-2">
        
        {/* ========================================================= */}
        {/* 1. TOP HEADER                                             */}
        {/* ========================================================= */}
        <header className="flex items-center justify-between gap-2 pt-2 select-none">
          {/* Hamburger Menu Circular Button */}
          <button
            onClick={() => onNavigate?.('menu')}
            style={glassCardStyle}
            className="w-11 h-11 rounded-full bg-white/60 hover:bg-white/80 backdrop-blur-xl border border-white/85 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center text-[#1E2238] transition-all cursor-pointer active:scale-95 shrink-0"
            title="Menu"
            aria-label="Menu"
          >
            <Menu size={20} strokeWidth={2.4} />
          </button>

          {/* Centered A1 MOBILES Branding Stadium Pill */}
          <div 
            style={glassCardStyle}
            className="flex-1 max-w-[218px] h-11 rounded-full bg-white/60 hover:bg-white/80 backdrop-blur-xl border border-white/85 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col items-center justify-center px-3 sm:px-4 transition-all min-w-0"
          >
            <div className="flex items-center gap-1 leading-none">
              <span className="text-[17px] font-black text-[#FF1E56] tracking-tight">A1</span>
              <span className="text-[17px] font-black text-[#0F172A] tracking-tight">MOBILES</span>
            </div>
            <span className="text-[7.5px] font-extrabold tracking-[0.14em] text-slate-500 uppercase mt-0.5 leading-none">
              SALES | SERVICE | ACCESSORIES
            </span>
          </div>

          {/* Right Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Notification Bell with Badge and Floating Popup */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsNotificationPopupOpen((prev) => !prev)}
                style={glassCardStyle}
                className={`w-11 h-11 rounded-full backdrop-blur-xl border border-white/85 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center text-[#1E2238] relative transition-all cursor-pointer active:scale-95 shrink-0 ${
                  isNotificationPopupOpen ? 'bg-white/90 ring-2 ring-[#FF1E56]/40' : 'bg-white/60 hover:bg-white/80'
                }`}
                title="Notifications"
                aria-label="Notifications"
                aria-expanded={isNotificationPopupOpen}
              >
                <Bell size={19} strokeWidth={2.2} className={isNotificationPopupOpen ? 'text-[#FF1E56]' : 'text-[#1E2238]'} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 bg-[#FF1E56] text-white text-[10px] font-black rounded-full ring-2 ring-white flex items-center justify-center shadow-xs animate-in zoom-in-75">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Compact Floating Notification Popup */}
              <NotificationPopup
                isOpen={isNotificationPopupOpen}
                onClose={() => setIsNotificationPopupOpen(false)}
                notifications={notifications}
                unreadCount={unreadCount}
                currentUserId={currentUser?.id}
                currentStaffId={currentUser?.staffId}
                onSelectNotification={(notifId) => {
                  setIsNotificationPopupOpen(false);
                  if (onSelectNotification) {
                    onSelectNotification(notifId);
                  } else {
                    onNavigate?.('notifications');
                  }
                }}
                onViewAll={() => {
                  setIsNotificationPopupOpen(false);
                  onNavigate?.('notifications');
                }}
              />
            </div>

            {/* Profile Circular Button */}
            <button
              onClick={() => onNavigate?.('profile')}
              style={glassCardStyle}
              className="w-11 h-11 rounded-full bg-white/60 hover:bg-white/80 backdrop-blur-xl border border-white/85 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center text-[#FF1E56] transition-all cursor-pointer active:scale-95 shrink-0"
              title="Profile"
              aria-label="Profile"
            >
              <User size={20} strokeWidth={2.2} />
            </button>
          </div>
        </header>

        {/* ========================================================= */}
        {/* 2. GREETING HERO CARD (DYNAMIC CELESTIAL BACKGROUND & NIGHT MODE) */}
        {/* ========================================================= */}
        <div 
          className="w-full relative rounded-[26px] overflow-hidden border border-white/85 shadow-[0_12px_32px_rgba(255,175,195,0.35)] p-3.5 flex items-center justify-between min-h-[110px] select-none transition-all duration-700"
        >
          {/* Dynamic Celestial Time Background (back.png, back2.png, back3.png, back4.png) */}
          <div 
            className="absolute inset-0 bg-cover bg-center transition-all duration-700"
            style={{
              backgroundImage: `url('${greetingBgImage}')`,
              backgroundColor: isNight ? '#0F172A' : '#FFE5EC',
              marginLeft: '0px',
            }}
          />
          <div className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${
            isNight 
              ? 'bg-gradient-to-r from-black/45 via-black/20 to-black/35' 
              : 'bg-gradient-to-r from-white/20 via-transparent to-black/10'
          }`} />

          {/* Left: Cutout Avatar + Dynamic Greeting */}
          <div className="relative z-10 flex items-center gap-2.5 min-w-0 pr-1">
            <div 
              onClick={() => onNavigate?.('profile')}
              className="w-[58px] h-[58px] rounded-full border-2 border-white shadow-md overflow-hidden shrink-0 bg-rose-100 cursor-pointer active:scale-95 transition-transform"
            >
              <img 
                src={profileImg} 
                alt={displayName}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/arul.png';
                }}
              />
            </div>
            
            <div className="flex flex-col min-w-0 leading-tight">
              <div className={`flex items-center gap-1 text-[11px] font-bold drop-shadow-xs transition-colors duration-500 ${
                isNight ? 'text-white/95 drop-shadow-md' : 'text-slate-800'
              }`}>
                <span>{timeGreeting}</span>
                <span>{greetingEmoji}</span>
              </div>
              <div className={`flex items-center gap-1 text-[21px] font-black tracking-tight drop-shadow-xs truncate transition-colors duration-500 ${
                isNight ? 'text-white drop-shadow-md' : 'text-[#0F172A]'
              }`}>
                <span>{displayName}</span>
                <span className="shrink-0 text-[18px]">👋</span>
              </div>
              <div className={`flex items-center gap-1 text-[9.5px] font-semibold drop-shadow-xs mt-0.5 line-clamp-1 transition-colors duration-500 ${
                isNight ? 'text-white/85 drop-shadow-md' : 'text-slate-700'
              }`}>
                <span>Have a productive and wonderful day!</span>
                <span className="text-rose-500 shrink-0">❤️</span>
              </div>
            </div>
          </div>

          {/* Right: Frosted Translucent Glass Date & Time Widget (Benchmark Style) */}
          <div 
            style={glassCardStyle}
            className={`relative z-10 rounded-[18px] p-2.5 px-3 flex flex-col justify-center gap-1.5 shrink-0 min-w-[125px] transition-all duration-500 ${
            isNight 
              ? 'bg-slate-900/65 backdrop-blur-xl border border-white/25 shadow-lg' 
              : 'bg-white/60 hover:bg-white/75 backdrop-blur-xl border border-white/85 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.85)]'
          }`}>
            {/* Calendar Date Row */}
            <div className="flex items-center gap-2">
              <div className="text-[#FF1E56] shrink-0">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                  <line x1="16" y1="2" x2="16" y2="6"/>
                  <line x1="8" y1="2" x2="8" y2="6"/>
                  <line x1="3" y1="10" x2="21" y2="10"/>
                </svg>
              </div>
              <div className="flex flex-col leading-none">
                <span className={`text-[10.5px] font-black ${isNight ? 'text-white' : 'text-[#0F172A]'}`}>
                  {formattedDate}
                </span>
                <span className={`text-[9px] font-semibold mt-0.5 ${isNight ? 'text-slate-300' : 'text-slate-500'}`}>
                  {dayOfWeek}
                </span>
              </div>
            </div>

            {/* Live Clock Row */}
            <div className="flex items-center gap-2">
              <div className="text-[#FF1E56] shrink-0">
                <Clock size={16} strokeWidth={2.2} />
              </div>
              <div className="flex flex-col leading-none">
                <span className={`text-[10.5px] font-black font-mono ${isNight ? 'text-white' : 'text-[#0F172A]'}`}>
                  {formattedTime}
                </span>
                <SyncStatusBadge variant="hero" isNight={isNight} />
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 2B. LIVE RECENT ACTIVITY NEWS TICKER                      */}
        {/* ========================================================= */}
        <LiveRecentActivityTicker
          currentUser={currentUser}
          selectedBranch={selectedBranch}
          transactions={transactions}
          products={products}
          onNavigate={onNavigate}
          onSelectService={onSelectService}
        />

        {/* ========================================================= */}
        {/* 3. ADMIN ALL-STAFF ATTENDANCE SUMMARY OR STAFF ATTENDANCE */}
        {/* ========================================================= */}
        {isAdminUser ? (
          <section
            style={{
              marginBottom: '12px',
              ...glassCardStyle,
            }}
            className="w-full relative overflow-hidden rounded-[26px] bg-gradient-to-br from-white/84 via-white/68 to-rose-50/60 backdrop-blur-2xl border border-white/95 p-4 shadow-[0_16px_42px_rgba(244,114,182,0.18),0_4px_14px_rgba(15,23,42,0.06),inset_0_1.5px_2px_rgba(255,255,255,0.98)] transition-all duration-300 select-none text-left space-y-3"
            aria-label="Admin All Staff Attendance Summary"
          >
            {/* Specular Top Edge Rim */}
            <div className="pointer-events-none absolute inset-x-6 top-0 h-[1px] bg-gradient-to-r from-transparent via-white to-transparent" />
            <div className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-rose-300/20 blur-3xl" />

            {/* Header Row: Title + ADMIN badge + View Attendance CTA */}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-[13px] bg-gradient-to-br from-[#FF2D55] to-[#D90429] text-white flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(255,30,86,0.32),inset_0_1px_1px_rgba(255,255,255,0.45)]">
                  <Users size={16} strokeWidth={2.4} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[14px] font-black text-[#0F172A] tracking-tight leading-tight truncate">
                      All Staff Attendance
                    </h2>
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#E11D48] to-[#B91C1C] text-white text-[8px] font-black uppercase tracking-wider shrink-0">
                      <Crown size={8} className="text-amber-300 fill-amber-300" />
                      Admin
                    </span>
                  </div>
                  <p className="text-[10.5px] font-semibold text-slate-500 leading-none mt-0.5 truncate">
                    Live check-in &amp; check-out status today
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate?.('attendance')}
                className="min-h-[34px] px-3 rounded-[12px] bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white shadow-[0_6px_14px_rgba(225,29,72,0.3)] text-[10.5px] font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition-all"
              >
                <span>View Attendance</span>
                <ChevronRight size={13} strokeWidth={2.6} />
              </button>
            </div>

            {/* 4 Compact Summary KPIs: Total Staff, Present, Late, Absent */}
            <div className="relative z-10 grid grid-cols-4 gap-1.5">
              <div className="rounded-[14px] py-2 px-2 bg-blue-50/90 border border-blue-100/90 flex flex-col items-center">
                <span className="text-[16px] font-black font-mono tabular-nums text-[#0F172A] leading-none">
                  {adminAttendanceStats.totalStaff}
                </span>
                <span className="text-[9px] font-bold text-blue-700 mt-1 leading-none">
                  Total Staff
                </span>
              </div>
              <div className="rounded-[14px] py-2 px-2 bg-emerald-50/90 border border-emerald-100/90 flex flex-col items-center">
                <span className="text-[16px] font-black font-mono tabular-nums text-emerald-700 leading-none">
                  {adminAttendanceStats.presentCount}
                </span>
                <span className="text-[9px] font-bold text-emerald-700 mt-1 leading-none">
                  Present
                </span>
              </div>
              <div className="rounded-[14px] py-2 px-2 bg-amber-50/90 border border-amber-100/90 flex flex-col items-center">
                <span className="text-[16px] font-black font-mono tabular-nums text-amber-700 leading-none">
                  {adminAttendanceStats.lateCount}
                </span>
                <span className="text-[9px] font-bold text-amber-700 mt-1 leading-none">
                  Late
                </span>
              </div>
              <div className="rounded-[14px] py-2 px-2 bg-rose-50/90 border border-rose-100/90 flex flex-col items-center">
                <span className="text-[16px] font-black font-mono tabular-nums text-rose-700 leading-none">
                  {adminAttendanceStats.absentCount}
                </span>
                <span className="text-[9px] font-bold text-rose-700 mt-1 leading-none">
                  {adminAttendanceStats.leaveCount > 0
                    ? `Abs · ${adminAttendanceStats.leaveCount} Lv`
                    : 'Absent'}
                </span>
              </div>
            </div>

            {/* Pending Staff Leave Requests Panel (Admin 1-Tap Approve / Reject) */}
            {pendingLeaveRequests.length > 0 && (
              <div className="relative z-10 rounded-[18px] p-2.5 bg-gradient-to-br from-amber-50/95 via-white/95 to-rose-50/85 border border-amber-200/90 shadow-[0_6px_18px_rgba(245,158,11,0.14)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                    </span>
                    <span className="text-[11px] font-black text-amber-950 tracking-tight truncate">
                      Leave Approval Requests ({pendingLeaveRequests.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('attendance')}
                    className="text-[10px] font-extrabold text-[#E11D48] hover:underline shrink-0 cursor-pointer"
                  >
                    Manage All
                  </button>
                </div>

                {leaveActionNotice && (
                  <div className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold">
                    {leaveActionNotice}
                  </div>
                )}

                <div className="space-y-1.5">
                  {pendingLeaveRequests.slice(0, 3).map((req) => {
                    const isBusy = processingLeaveId === req.id;
                    const staffMatch = staffDirectory.find(
                      (s) =>
                        canonicalizeStaffId(s.staffId || s.id) ===
                        canonicalizeStaffId(req.staffId || req.employeeId)
                    );
                    const avatar =
                      staffMatch?.profileImage ||
                      resolveStaffDefaultAvatar(req.employeeName || req.staffId);
                    const branchLabel =
                      normalizeCanonicalBranch(req.branch) === 'branch_2'
                        ? 'Valavanur'
                        : 'Koliyanur';

                    return (
                      <div
                        key={req.id}
                        className="rounded-[14px] p-2 bg-white/95 border border-amber-200/60 flex items-center justify-between gap-2 shadow-2xs"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <img
                            src={avatar}
                            alt={req.employeeName || req.staffId}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover object-top bg-rose-50 ring-2 ring-amber-100 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-[11px] font-extrabold text-[#0F172A] truncate">
                                {req.employeeName || req.staffId}
                              </span>
                              <span className="text-[9px] font-bold text-slate-400 shrink-0">
                                · {branchLabel}
                              </span>
                            </div>
                            <div className="text-[9.5px] font-bold text-amber-800 truncate mt-0.5">
                              {req.leaveType || 'Casual Leave'} · {formatIsoToShortDate(req.date)}
                            </div>
                            {(req.reason || req.leaveReason) && (
                              <div className="text-[9px] font-medium text-slate-500 truncate">
                                {req.reason || req.leaveReason}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickApproveLeave(req)}
                            className="h-7 px-2 rounded-[10px] bg-gradient-to-r from-emerald-500 to-emerald-600 hover:brightness-105 text-white text-[9.5px] font-black flex items-center gap-0.5 shadow-xs cursor-pointer active:scale-95 transition-all disabled:opacity-50"
                            title="Approve Leave"
                          >
                            {isBusy ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : (
                              <Check size={11} strokeWidth={3} />
                            )}
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickRejectLeave(req)}
                            className="h-7 w-7 rounded-[10px] bg-rose-50 hover:bg-rose-100 text-[#E11D48] border border-rose-200 flex items-center justify-center cursor-pointer active:scale-95 transition-all disabled:opacity-50"
                            title="Decline Leave"
                            aria-label="Decline Leave"
                          >
                            <X size={12} strokeWidth={2.8} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* All Staff Live Check-In / Check-Out / Absent / Leave List */}
            <div className="relative z-10 rounded-[18px] bg-white/85 border border-white/95 divide-y divide-slate-100 overflow-hidden shadow-[inset_0_1px_1px_rgba(255,255,255,0.95)]">
              {adminDailyAttendanceRows.length === 0 ? (
                <div className="py-5 text-center text-[11px] font-semibold text-slate-400">
                  No active staff records found.
                </div>
              ) : (
                adminDailyAttendanceRows.map((row) => {
                  const hasPendingTodayLeave = pendingLeaveRequests.some(
                    (req) =>
                      req.date === adminTodayIso &&
                      canonicalizeStaffId(req.staffId || req.employeeId) ===
                        canonicalizeStaffId(row.staffId)
                  );
                  const statusColor =
                    row.status === 'Present'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                      : row.status === 'Late'
                      ? 'bg-amber-50 text-amber-700 border-amber-200/80'
                      : row.status === 'Leave'
                      ? 'bg-pink-50 text-pink-700 border-pink-200/80'
                      : row.status === 'Half Day'
                      ? 'bg-purple-50 text-purple-700 border-purple-200/80'
                      : hasPendingTodayLeave
                      ? 'bg-amber-50 text-amber-800 border-amber-300/90'
                      : 'bg-rose-50 text-rose-700 border-rose-200/80';

                  return (
                    <div
                      key={row.staffId}
                      onClick={() => onNavigate?.('attendance')}
                      className="px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-rose-50/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <img
                          src={row.profileImage}
                          alt={row.staffName}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover object-top bg-rose-50 ring-2 ring-white shadow-xs shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[11.5px] font-extrabold text-[#0F172A] leading-tight truncate">
                              {row.staffName}
                            </span>
                            <span className="text-[9px] font-bold text-slate-400 inline-flex items-center gap-0.5 shrink-0">
                              <MapPin size={8.5} className="text-[#E11D48]" />
                              {row.branchName}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono tabular-nums leading-none">
                            {row.status === 'Leave' ? (
                              <span className="font-sans font-bold text-pink-600">On Leave (Approved)</span>
                            ) : hasPendingTodayLeave ? (
                              <span className="font-sans font-bold text-amber-700">
                                Leave Requested · Pending Approval
                              </span>
                            ) : !row.hasCheckedIn ? (
                              <span className="font-sans font-bold text-rose-500">
                                Not Checked In
                              </span>
                            ) : (
                              <>
                                <span className="inline-flex items-center gap-0.5 text-emerald-700 font-bold">
                                  <LogIn size={9.5} className="text-emerald-600" />
                                  {row.checkInDisplay}
                                </span>
                                <span className="text-slate-300">·</span>
                                <span
                                  className={`inline-flex items-center gap-0.5 font-bold ${
                                    row.hasCheckedOut ? 'text-slate-700' : 'text-amber-600'
                                  }`}
                                >
                                  <LogOut size={9.5} />
                                  {row.hasCheckedOut ? row.checkOutDisplay : 'Working'}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded-full border text-[9.5px] font-extrabold leading-none whitespace-nowrap shrink-0 ${statusColor}`}
                      >
                        {row.status === 'Absent' && hasPendingTodayLeave ? 'Leave Req' : row.status}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        ) : (
        <section
          style={{
            marginBottom: '12px',
            ...glassCardStyle,
          }}
          className="w-full relative min-h-[229.295px] overflow-hidden rounded-[26px] bg-gradient-to-br from-white/75 via-white/58 to-rose-50/50 backdrop-blur-2xl border border-white/90 p-4 shadow-[0_16px_42px_rgba(244,114,182,0.18),0_4px_14px_rgba(15,23,42,0.06),inset_0_1.5px_2px_rgba(255,255,255,0.98)] transition-all duration-300 select-none text-left"
          aria-label="Staff Attendance Summary"
        >
          {/* Specular Top Edge Rim */}
          <div className="pointer-events-none absolute inset-x-6 top-0 h-[1px] bg-gradient-to-r from-transparent via-white to-transparent" />

          {/* Subtle State-Aware Ambient Radiance */}
          <div
            className={`pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full blur-3xl transition-colors duration-500 ${
              hasValidCheckOut
                ? 'bg-emerald-300/25'
                : hasValidCheckIn
                ? 'bg-emerald-400/25'
                : isLeave
                ? 'bg-indigo-300/25'
                : isAbsent
                ? 'bg-rose-400/25'
                : 'bg-rose-300/25'
            }`}
          />

          {/* Band 1: Header & Direct Navigation */}
          <div className="relative z-10 flex items-center justify-between gap-2 -mt-[9px]">
            <button
              type="button"
              onClick={() => onNavigate?.('attendance')}
              className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF1E56] rounded-xl"
            >
              <div className="w-9 h-9 rounded-[13px] bg-gradient-to-br from-[#FF2D55] to-[#D90429] text-white flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(255,30,86,0.32),inset_0_1px_1px_rgba(255,255,255,0.45)] group-hover:scale-105 transition-transform duration-200">
                <Clock size={16} strokeWidth={2.4} />
              </div>
              <div className="min-w-0">
                <h2 className="text-[14.5px] font-black text-[#0F172A] tracking-tight leading-tight group-hover:text-[#E6002A] transition-colors truncate">
                  Staff Attendance
                </h2>
                <div className="flex items-center gap-1.5 mt-0.5 text-[11px] leading-none">
                  <span
                    className={`inline-flex items-center gap-1.5 font-bold whitespace-nowrap ${
                      hasValidCheckOut
                        ? 'text-emerald-700'
                        : hasValidCheckIn
                        ? 'text-emerald-700'
                        : isLeave
                        ? 'text-indigo-700'
                        : myTodayLeaveRequest?.status === 'Pending'
                        ? 'text-amber-700'
                        : isAbsent
                        ? 'text-rose-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {hasValidCheckIn && !hasValidCheckOut && (
                      <span className="relative flex h-2 w-2 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                      </span>
                    )}
                    {!hasValidCheckIn && !isLeave && myTodayLeaveRequest?.status === 'Pending' && (
                      <span className="relative flex h-2 w-2 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                      </span>
                    )}
                    {hasValidCheckOut
                      ? 'Shift Completed'
                      : hasValidCheckIn
                      ? 'Active Shift'
                      : isLeave
                      ? 'Leave Approved'
                      : myTodayLeaveRequest?.status === 'Pending'
                      ? 'Leave Pending Admin'
                      : myTodayLeaveRequest?.status === 'Rejected'
                      ? 'Leave Declined'
                      : isAbsent
                      ? 'Absent'
                      : 'Not Checked In'}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="font-semibold text-slate-500 truncate">
                    {shopShift.isSunday ? '5h Sunday' : `${shopShift.targetHours}h Shift`}
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate?.('attendance')}
              className="min-h-[34px] px-3 rounded-[12px] bg-white/75 hover:bg-white text-[#E6002A] border border-white/95 shadow-[0_3px_10px_rgba(15,23,42,0.05),inset_0_1px_1px_rgba(255,255,255,0.95)] text-[11px] font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF1E56]"
              title="View full attendance history and logs"
            >
              <span>Logs</span>
              <ChevronRight size={13} strokeWidth={2.6} />
            </button>
          </div>

          {/* Band 2: Chronograph Progress Gauge + Live Hours & Punch Timeline */}
          <div className="relative z-10 flex items-center gap-4 py-3.5 mt-[3px] mb-3 border-y border-slate-900/[0.06]">
            {/* Precision Chronograph Progress Ring */}
            <div className="relative w-[84px] h-[84px] shrink-0 flex items-center justify-center">
              <svg className="w-[84px] h-[84px]" viewBox="0 0 92 92" aria-hidden="true">
                <defs>
                  <linearGradient id={attendanceRingGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                    {workHoursPercentage >= 100 || hasValidCheckOut ? (
                      <>
                        <stop offset="0%" stopColor="#059669" />
                        <stop offset="55%" stopColor="#10B981" />
                        <stop offset="100%" stopColor="#34D399" />
                      </>
                    ) : isLeave ? (
                      <>
                        <stop offset="0%" stopColor="#4F46E5" />
                        <stop offset="100%" stopColor="#8B5CF6" />
                      </>
                    ) : hasValidCheckIn ? (
                      <>
                        <stop offset="0%" stopColor="#FF1E56" />
                        <stop offset="55%" stopColor="#FF5F1F" />
                        <stop offset="100%" stopColor="#F59E0B" />
                      </>
                    ) : (
                      <>
                        <stop offset="0%" stopColor="#CBD5E1" />
                        <stop offset="100%" stopColor="#94A3B8" />
                      </>
                    )}
                  </linearGradient>
                </defs>

                {/* Subtle Outer Dial Ticks */}
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
                  const isCardinal = deg % 90 === 0;
                  return (
                    <line
                      key={deg}
                      x1="46"
                      y1={isCardinal ? '2.5' : '4'}
                      x2="46"
                      y2="6.5"
                      stroke={isCardinal ? 'rgba(15,23,42,0.22)' : 'rgba(15,23,42,0.10)'}
                      strokeWidth={isCardinal ? '1.5' : '1'}
                      strokeLinecap="round"
                      transform={`rotate(${deg} 46 46)`}
                    />
                  );
                })}

                {/* Inner Frosted Dial Plate */}
                <circle
                  cx="46"
                  cy="46"
                  r="27"
                  fill="rgba(255,255,255,0.68)"
                  stroke="rgba(255,255,255,0.95)"
                  strokeWidth="1"
                />

                {/* Track Ring */}
                <circle
                  cx="46"
                  cy="46"
                  r="34"
                  fill="none"
                  stroke="rgba(15,23,42,0.07)"
                  strokeWidth="6.5"
                />

                {/* Animated Progress Arc */}
                <circle
                  cx="46"
                  cy="46"
                  r="34"
                  fill="none"
                  stroke={`url(#${attendanceRingGradId})`}
                  strokeWidth="6.5"
                  strokeDasharray={213.63}
                  strokeDashoffset={213.63 - (213.63 * Math.min(100, workHoursPercentage)) / 100}
                  strokeLinecap="round"
                  transform="rotate(-90 46 46)"
                  className="transition-all duration-700 ease-out"
                />
              </svg>

              {/* Center Metric Readout */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none leading-none">
                <span className="text-[17px] font-black text-[#0F172A] tracking-tight tabular-nums font-mono">
                  {workHoursPercentage}%
                </span>
                <span className="text-[9px] font-bold text-slate-400 mt-0.5">
                  {hasValidCheckOut ? 'Done' : hasValidCheckIn ? 'Live' : isLeave ? 'Leave' : 'Shift'}
                </span>
              </div>
            </div>

            {/* Right Telemetry Column */}
            <div className="flex-1 min-w-0">
              {/* Top Row: Label + Remaining / Schedule */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                  Worked today
                </span>
                <span
                  className={`text-[11px] font-bold truncate tabular-nums ${
                    hasValidCheckIn && !hasValidCheckOut
                      ? 'text-[#E6002A]'
                      : hasValidCheckOut
                      ? 'text-emerald-700'
                      : 'text-slate-500'
                  }`}
                >
                  {remainingShiftLabel}
                </span>
              </div>

              {/* Hero Live Duration */}
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-[24px] font-black text-[#0F172A] tracking-tight leading-none font-mono tabular-nums">
                  {formattedWorkedHours}
                </span>
                <span className="text-[11.5px] font-bold text-slate-400 font-mono tabular-nums">
                  / {targetHoursLabel}
                </span>
              </div>

              {/* Precision Check-In -> Check-Out Timeline */}
              <div className="mt-3 pt-2.5 border-t border-slate-900/[0.06] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 leading-none">
                    Check in
                  </div>
                  <div
                    className={`text-[12px] font-extrabold font-mono tabular-nums mt-1 leading-none truncate ${
                      hasValidCheckIn ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {hasValidCheckIn ? checkInTime : '--:--'}
                  </div>
                </div>

                {/* Connecting Progress Hairline */}
                <div className="flex-1 flex items-center px-1 min-w-[36px]" aria-hidden="true">
                  <div className="relative w-full h-[3px] rounded-full bg-slate-900/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out ${
                        hasValidCheckOut || workHoursPercentage >= 100
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                          : hasValidCheckIn
                          ? 'bg-gradient-to-r from-emerald-500 via-amber-500 to-[#FF1E56]'
                          : 'bg-slate-300'
                      }`}
                      style={{ width: `${hasValidCheckOut ? 100 : Math.min(100, workHoursPercentage)}%` }}
                    />
                  </div>
                </div>

                <div className="min-w-0 text-right">
                  <div className="text-[10px] font-semibold text-slate-400 leading-none">
                    Check out
                  </div>
                  <div
                    className={`text-[12px] font-extrabold font-mono tabular-nums mt-1 leading-none truncate ${
                      hasValidCheckOut ? 'text-[#0F172A]' : 'text-slate-400'
                    }`}
                  >
                    {hasValidCheckOut ? checkOutTime : '--:--'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Band 3: Ergonomic Tactile Action Dock */}
          <div className="relative z-10 -mt-2 grid grid-cols-3 gap-2">
            {/* Action 1: Check-In */}
            <button
              type="button"
              onClick={handleCheckIn}
              disabled={hasValidCheckIn || isLeave || isAbsent}
              className={`min-h-[44px] px-2.5 rounded-[15px] flex items-center justify-center gap-1.5 text-[11.5px] font-extrabold tracking-tight whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                hasValidCheckIn
                  ? 'bg-emerald-500/[0.10] text-emerald-800 border border-emerald-500/25 cursor-default'
                  : isLeave || isAbsent
                  ? 'bg-slate-900/[0.04] text-slate-400 border border-slate-900/[0.06] cursor-not-allowed'
                  : 'bg-gradient-to-b from-[#10B981] to-[#059669] hover:brightness-105 text-white border border-emerald-400/40 shadow-[0_8px_18px_rgba(16,185,129,0.28),inset_0_1px_1px_rgba(255,255,255,0.45)] cursor-pointer active:scale-[0.97]'
              }`}
              title={hasValidCheckIn ? `Checked in at ${checkInTime}` : 'Tap to Check In'}
            >
              {hasValidCheckIn ? (
                <CheckCircle2 size={14} strokeWidth={2.5} className="shrink-0 text-emerald-600" />
              ) : (
                <LogIn size={14} strokeWidth={2.5} className="shrink-0" />
              )}
              <span className="truncate">
                {hasValidCheckIn ? 'Checked In' : 'Check In'}
              </span>
            </button>

            {/* Action 2: Check-Out */}
            <button
              type="button"
              onClick={handleCheckOut}
              disabled={!hasValidCheckIn || hasValidCheckOut || isLeave || isAbsent}
              className={`min-h-[44px] px-2.5 rounded-[15px] flex items-center justify-center gap-1.5 text-[11.5px] font-extrabold tracking-tight whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6002A] ${
                hasValidCheckOut
                  ? 'bg-slate-900/[0.06] text-slate-700 border border-slate-900/[0.10] cursor-default'
                  : hasValidCheckIn && !isLeave && !isAbsent
                  ? 'bg-gradient-to-b from-[#FF5F1F] to-[#E6002A] hover:brightness-105 text-white border border-rose-400/40 shadow-[0_8px_18px_rgba(230,0,42,0.28),inset_0_1px_1px_rgba(255,255,255,0.4)] cursor-pointer active:scale-[0.97]'
                  : 'bg-slate-900/[0.04] text-slate-400 border border-slate-900/[0.06] cursor-not-allowed'
              }`}
              title={hasValidCheckOut ? `Checked out at ${checkOutTime}` : (hasValidCheckIn ? 'Tap to Check Out' : 'Check in first')}
            >
              {hasValidCheckOut ? (
                <CheckCircle2 size={14} strokeWidth={2.5} className="shrink-0 text-emerald-600" />
              ) : (
                <LogOut size={14} strokeWidth={2.5} className="shrink-0" />
              )}
              <span className="truncate">
                {hasValidCheckOut ? 'Checked Out' : 'Check Out'}
              </span>
            </button>

            {/* Action 3: Leave Request (Requires Admin Approval) */}
            <button
              type="button"
              onClick={() => {
                if (!isLeave && myTodayLeaveRequest?.status === 'Pending') {
                  onNavigate?.('attendance');
                  return;
                }
                if (handleLeave) {
                  handleLeave();
                } else {
                  onNavigate?.('attendance');
                }
              }}
              disabled={hasValidCheckIn || isLeave}
              className={`min-h-[44px] px-2.5 rounded-[15px] flex items-center justify-center gap-1.5 text-[11.5px] font-extrabold tracking-tight whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                hasValidCheckIn
                  ? 'bg-slate-900/[0.04] text-slate-400 border border-slate-900/[0.06] cursor-not-allowed'
                  : isLeave
                  ? 'bg-emerald-500/15 text-emerald-800 border border-emerald-400/35 cursor-default'
                  : myTodayLeaveRequest?.status === 'Pending'
                  ? 'bg-amber-500/15 text-amber-800 border border-amber-400/45 shadow-2xs cursor-pointer hover:bg-amber-500/20'
                  : 'bg-white/80 hover:bg-white text-[#1E293B] border border-white/95 shadow-[0_4px_12px_rgba(15,23,42,0.06),inset_0_1px_1px_rgba(255,255,255,0.95)] cursor-pointer active:scale-[0.97]'
              }`}
              title={
                hasValidCheckIn
                  ? 'Not available once checked in'
                  : isLeave
                  ? 'Leave approved by Admin'
                  : myTodayLeaveRequest?.status === 'Pending'
                  ? 'Waiting for Admin approval — tap to view status'
                  : 'Request Leave (sends to Admin for approval)'
              }
            >
              {isLeave ? (
                <CheckCircle2 size={14} strokeWidth={2.5} className="shrink-0 text-emerald-600" />
              ) : myTodayLeaveRequest?.status === 'Pending' ? (
                <Clock size={14} strokeWidth={2.5} className="shrink-0 text-amber-600" />
              ) : (
                <Coffee
                  size={14}
                  strokeWidth={2.4}
                  className={`shrink-0 ${hasValidCheckIn ? 'text-slate-400' : 'text-indigo-600'}`}
                />
              )}
              <span className="truncate">
                {isLeave
                  ? 'Leave OK'
                  : myTodayLeaveRequest?.status === 'Pending'
                  ? 'Pending'
                  : 'Leave'}
              </span>
            </button>
          </div>
        </section>
        )}

        {/* ========================================================= */}
        {/* 4. BUSINESS SUMMARY CARDS (PREMIUM TRANSLUCENT LIQUID GLASS) */}
        {/* ========================================================= */}
        <section 
          className="w-full space-y-3 select-none"
          aria-label="Business Summary"
        >
          {/* Section Heading & Calendar Date Button */}
          <div className="flex items-center justify-between px-3 relative">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-[13px] bg-gradient-to-br from-[#DC143C] to-[#990822] border border-white/70 flex items-center justify-center text-white shadow-[0_6px_16px_-4px_rgba(220,20,60,0.45),inset_0_1px_1px_rgba(255,255,255,0.45)] shrink-0">
                <div className="flex items-end gap-[2.5px] h-3.5">
                  <span className="w-[3px] h-2 bg-white/80 rounded-full" />
                  <span className="w-[3px] h-3.5 bg-white rounded-full" />
                  <span className="w-[3px] h-2.5 bg-white/90 rounded-full" />
                </div>
              </div>
              <div>
                <h2 className="text-[17.5px] font-black text-[#0F172A] tracking-tight leading-tight">
                  Business Summary
                </h2>
                <p className="text-[11px] font-medium text-slate-500 leading-none mt-0.5">
                  Sales &amp; service performance
                </p>
              </div>
            </div>

            {/* Date Picker Button & Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsDatePickerOpen(prev => !prev)}
                className="px-3 py-1.5 rounded-[13px] bg-white/90 hover:bg-white backdrop-blur-xl border border-slate-200/80 shadow-[0_4px_14px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] text-slate-700 transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
                title="Select date to filter summary"
                aria-label="Filter Business Summary Date"
              >
                <Calendar size={13} className="text-[#DC143C] shrink-0" strokeWidth={2.2} />
                <span className="text-[11.5px] font-bold text-slate-800 tabular-nums whitespace-nowrap">
                  {formattedFullSummaryDate}
                </span>
                <ChevronDown size={12} className={`text-slate-400 transition-transform duration-200 shrink-0 ${isDatePickerOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Frosted Liquid Glass Date Picker Popover */}
              <AnimatePresence>
                {isDatePickerOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 6 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-full right-0 mt-2 z-40 w-64 rounded-[22px] p-3 space-y-2.5 bg-white/95 backdrop-blur-2xl border border-slate-200/80 shadow-[0_16px_36px_rgba(0,0,0,0.15)] select-none"
                  >
                    <div className="flex items-center justify-between border-b border-rose-100/70 pb-1.5">
                      <span className="text-[11px] font-black text-[#0F172A] flex items-center gap-1.5">
                        <Calendar size={13} className="text-[#E6002A]" />
                        <span>Filter Summary by Date</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsDatePickerOpen(false)}
                        className="w-5 h-5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X size={12} strokeWidth={2.4} />
                      </button>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">
                        Pick a Date
                      </label>
                      <input
                        type="date"
                        value={selectedSummaryDate}
                        onChange={(e) => {
                          if (e.target.value) {
                            setSelectedSummaryDate(e.target.value);
                            setIsDatePickerOpen(false);
                          }
                        }}
                        className="w-full bg-white border border-slate-200/90 rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold text-[#0F172A] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#E6002A]/30 cursor-pointer"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSummaryDate(todayDatePrefix);
                          setIsDatePickerOpen(false);
                        }}
                        className={`py-1.5 px-2 rounded-xl text-[10px] font-bold transition-all cursor-pointer ${
                          isSelectedDateToday 
                            ? 'bg-[#E6002A] text-white shadow-xs' 
                            : 'bg-white hover:bg-rose-50 text-slate-700 border border-slate-200/70'
                        }`}
                      >
                        Today
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const y = new Date();
                          y.setDate(y.getDate() - 1);
                          const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
                          setSelectedSummaryDate(yStr);
                          setIsDatePickerOpen(false);
                        }}
                        className="py-1.5 px-2 rounded-xl text-[10px] font-bold bg-white hover:bg-rose-50 text-slate-700 border border-slate-200/70 transition-all cursor-pointer"
                      >
                        Yesterday
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Admin-Only Branch Selection for Business Summary (Sales & Service) */}
          <AdminBranchSelector
            currentUser={currentUser}
            selectedBranch={selectedBranch}
            onSelectBranch={(b) => setSelectedBranch?.(b)}
            variant="compact"
            contextLabel="Branch"
          />

          {/* 1x2 Grid: Translucent Liquid Glass Sales & Service Summary Cards with Realistic 3D Background Icons */}
          <div className="grid grid-cols-2 gap-2.5 px-2.5">
            {/* Card 1: Sales Summary — Frosted Liquid Glass + Realistic 3D Background Icon (50% opacity) */}
            <div
              onClick={() => onNavigate?.('sales')}
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="rounded-[24px] bg-white/45 backdrop-blur-2xl border border-white/80 shadow-[0_10px_28px_-6px_rgba(225,29,72,0.16),0_2px_6px_rgba(0,0,0,0.03),inset_0_1px_2px_rgba(255,255,255,0.9)] p-3 relative overflow-hidden cursor-pointer select-none transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] group flex flex-col justify-between min-h-[196px]"
            >
              {/* Subtle top glass rim sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/90 to-transparent"
              />

              {/* Realistic 3D Background Watermark Icon (50% opacity) — Glossy 3D Shopping Bag & Rupee Coin */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute -right-2 top-[52px] z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
              >
                <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#FF1A75]/35 via-[#FB7185]/20 to-transparent blur-lg" />
                <svg
                  className="relative w-[104px] h-[104px] drop-shadow-[0_8px_14px_rgba(225,29,72,0.28)]"
                  viewBox="0 0 96 96"
                  fill="none"
                >
                  <defs>
                    <linearGradient id="bizSalesBagFront" x1="18" y1="26" x2="66" y2="78" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#FFE4EE" />
                      <stop offset="40%" stopColor="#FB7185" />
                      <stop offset="100%" stopColor="#BE123C" />
                    </linearGradient>
                    <linearGradient id="bizSalesBagSide" x1="58" y1="26" x2="78" y2="76" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#E11D48" />
                      <stop offset="100%" stopColor="#881337" />
                    </linearGradient>
                    <linearGradient id="bizSalesBagGloss" x1="20" y1="28" x2="52" y2="62" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="bizSalesBagHandle" x1="30" y1="10" x2="56" y2="32" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="100%" stopColor="#FDA4AF" />
                    </linearGradient>
                    <radialGradient id="bizSalesCoinFace" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(61 58) rotate(50) scale(22)">
                      <stop offset="0%" stopColor="#FEF3C7" />
                      <stop offset="42%" stopColor="#FBBF24" />
                      <stop offset="85%" stopColor="#F59E0B" />
                      <stop offset="100%" stopColor="#B45309" />
                    </radialGradient>
                  </defs>
                  {/* Soft Ground Shadow */}
                  <ellipse cx="48" cy="83" rx="28" ry="6" fill="#9F1239" fillOpacity="0.22" />
                  <g transform="rotate(-7 46 50)">
                    {/* Back Handle */}
                    <path d="M35 28V20.5C35 15.2 39.4 11 45 11C50.6 11 55 15.2 55 20.5V28" stroke="#9F1239" strokeWidth="3.6" strokeLinecap="round" />
                    {/* 3D Side Gusset */}
                    <path d="M61 27L72 31L74 72C74 74.5 72.2 76.5 69.8 77L61 79V27Z" fill="url(#bizSalesBagSide)" />
                    {/* 3D Front Bag Face */}
                    <path d="M22 27H61L63.5 73C63.5 76.3 60.8 79 57.5 79H25.5C22.2 79 19.5 76.3 19.5 73L22 27Z" fill="url(#bizSalesBagFront)" stroke="#FFFFFF" strokeWidth="1.5" />
                    {/* Diagonal Specular Glass Reflection */}
                    <path d="M24 29.5H48L34 75.5H25C22.8 75.5 21.6 73.8 21.8 71.5L24 29.5Z" fill="url(#bizSalesBagGloss)" />
                    {/* Top Fold Edge */}
                    <line x1="22" y1="33" x2="61" y2="33" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1.5" />
                    {/* Front 3D Rope Handle */}
                    <path d="M31 33V23C31 17 35.8 13 41.5 13C47.2 13 52 17 52 23V33" stroke="url(#bizSalesBagHandle)" strokeWidth="4" strokeLinecap="round" />
                    {/* Metallic Grommets */}
                    <circle cx="31" cy="34.5" r="2.6" fill="#FFFFFF" stroke="#BE123C" strokeWidth="1.1" />
                    <circle cx="52" cy="34.5" r="2.6" fill="#FFFFFF" stroke="#BE123C" strokeWidth="1.1" />
                    {/* Floating 3D Gold Rupee Coin Medallion */}
                    <circle cx="65.5" cy="64.5" r="15" fill="#78350F" fillOpacity="0.32" />
                    <circle cx="64" cy="63" r="15" fill="url(#bizSalesCoinFace)" stroke="#FFFFFF" strokeWidth="1.8" />
                    <circle cx="64" cy="63" r="11.5" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="2 2" />
                    {/* Embossed Rupee Symbol */}
                    <path
                      d="M59.5 57H69M59.5 61H68.2M61.2 57C64.5 57 66 58.6 66 61C66 63.4 64 65 60.4 65L67.2 71.2"
                      stroke="#92400E"
                      strokeOpacity="0.35"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      transform="translate(0.9 1)"
                    />
                    <path
                      d="M59.5 57H69M59.5 61H68.2M61.2 57C64.5 57 66 58.6 66 61C66 63.4 64 65 60.4 65L67.2 71.2"
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                  {/* Realistic Shine Sparkle */}
                  <path d="M78 18L79.8 22.2L84 24L79.8 25.8L78 30L76.2 25.8L72 24L76.2 22.2L78 18Z" fill="#FFFFFF" fillOpacity="0.92" />
                </svg>
              </div>

              {/* Top Row: Frosted Icon + Title + Action Arrow */}
              <div className="flex items-center justify-between gap-1.5 relative z-10">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-[10px] bg-white/85 border border-rose-100 flex items-center justify-center text-[#E11D48] shadow-[0_3px_10px_rgba(225,29,72,0.16)] backdrop-blur-md shrink-0">
                    <ShoppingCart size={13.5} strokeWidth={2.3} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[12.5px] font-extrabold text-[#0F172A] tracking-tight leading-tight truncate">
                      Sales
                    </h3>
                    <p className="text-[9.5px] font-semibold text-slate-500 leading-none mt-0.5 truncate">
                      Billing &amp; POS
                    </p>
                  </div>
                </div>
                <div className="w-6 h-6 rounded-full bg-white/80 border border-white/95 flex items-center justify-center text-[#E11D48] shadow-2xs group-hover:bg-rose-50 transition-colors shrink-0">
                  <ArrowUpRight size={13} strokeWidth={2.4} />
                </div>
              </div>

              {/* Interactive Period Segmented Control */}
              <div className="bg-rose-500/8 backdrop-blur-md rounded-[11px] p-[2.5px] flex items-center justify-between border border-white/80 relative z-10">
                {(['All', 'This Month', 'Today'] as const).map((period) => {
                  const isActive = salesPeriod === period;
                  const label = period === 'This Month' ? 'Month' : period;
                  return (
                    <button
                      key={period}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSalesPeriod(period);
                      }}
                      className={`flex-1 py-1 px-1 text-center text-[9.5px] rounded-[8.5px] transition-all duration-150 cursor-pointer active:scale-95 whitespace-nowrap ${
                        isActive
                          ? 'bg-gradient-to-r from-[#FF1A75] to-[#E11D48] text-white shadow-[0_3px_8px_rgba(225,29,72,0.28)] font-extrabold'
                          : 'text-slate-600 hover:text-slate-900 font-semibold'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Middle: Hero Revenue Metric */}
              <div className="flex items-end justify-between gap-1 relative z-10 py-1">
                <div className="min-w-0">
                  <span className="text-[9.5px] font-semibold text-slate-500 block leading-none">
                    Total Revenue
                  </span>
                  <div className="text-[18px] font-black text-[#E11D48] tracking-tight leading-tight mt-1 truncate font-mono tabular-nums drop-shadow-[0_1px_1px_rgba(255,255,255,0.9)]">
                    ₹{salesDisplayData.revenue.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Bottom Frosted White-Glass Metric Dock */}
              <div className="bg-white/75 backdrop-blur-md rounded-[14px] px-1.5 py-2 flex items-center justify-between border border-white/95 shadow-[0_4px_12px_-4px_rgba(15,23,42,0.08)] relative z-10 text-center">
                <div className="flex-1 flex flex-col items-center min-w-0">
                  <span className="text-[8.5px] font-semibold text-slate-400 leading-none truncate">
                    Invoices
                  </span>
                  <span className="text-[11px] font-black text-[#BE123C] leading-none mt-1 font-mono tabular-nums truncate">
                    {salesDisplayData.invoices.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="w-px h-5 bg-slate-200/85" />
                <div className="flex-1 flex flex-col items-center min-w-0">
                  <span className="text-[8.5px] font-semibold text-slate-400 leading-none truncate">
                    Clients
                  </span>
                  <span className="text-[11px] font-black text-slate-800 leading-none mt-1 font-mono tabular-nums truncate">
                    {salesDisplayData.customers.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="w-px h-5 bg-slate-200/85" />
                <div className="flex-1 flex flex-col items-center min-w-0">
                  <span className="text-[8.5px] font-semibold text-slate-400 leading-none truncate">
                    Sold
                  </span>
                  <span className="text-[11px] font-black text-amber-600 leading-none mt-1 font-mono tabular-nums truncate">
                    {salesDisplayData.itemsSold.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Card 2: Service Summary — Frosted Liquid Glass + Realistic 3D Background Icon (50% opacity) */}
            <div
              onClick={() => onNavigate?.('services')}
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="rounded-[24px] bg-white/45 backdrop-blur-2xl border border-white/80 shadow-[0_10px_28px_-6px_rgba(79,70,229,0.16),0_2px_6px_rgba(0,0,0,0.03),inset_0_1px_2px_rgba(255,255,255,0.9)] p-3 relative overflow-hidden cursor-pointer select-none transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] group flex flex-col justify-between min-h-[196px]"
            >
              {/* Subtle top glass rim sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/90 to-transparent"
              />

              {/* Realistic 3D Background Watermark Icon (50% opacity) — Glossy 3D Smartphone & Repair Wrench Medallion */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute -right-2 top-[52px] z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
              >
                <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#4F46E5]/35 via-[#818CF8]/22 to-transparent blur-lg" />
                <svg
                  className="relative w-[104px] h-[104px] drop-shadow-[0_8px_14px_rgba(79,70,229,0.28)]"
                  viewBox="0 0 96 96"
                  fill="none"
                >
                  <defs>
                    <linearGradient id="bizSrvPhoneEdge" x1="18" y1="12" x2="62" y2="82" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#818CF8" />
                      <stop offset="100%" stopColor="#312E81" />
                    </linearGradient>
                    <linearGradient id="bizSrvPhoneBody" x1="18" y1="10" x2="60" y2="78" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#EEF2FF" />
                      <stop offset="42%" stopColor="#818CF8" />
                      <stop offset="100%" stopColor="#4338CA" />
                    </linearGradient>
                    <linearGradient id="bizSrvPhoneScreen" x1="22" y1="18" x2="54" y2="68" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="55%" stopColor="#E0E7FF" />
                      <stop offset="100%" stopColor="#C7D2FE" />
                    </linearGradient>
                    <linearGradient id="bizSrvPhoneGloss" x1="22" y1="16" x2="48" y2="54" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </linearGradient>
                    <radialGradient id="bizSrvBadge" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(59 54) rotate(50) scale(24)">
                      <stop offset="0%" stopColor="#93C5FD" />
                      <stop offset="55%" stopColor="#4F46E5" />
                      <stop offset="100%" stopColor="#1E1B4B" />
                    </radialGradient>
                  </defs>
                  {/* Soft Ground Shadow */}
                  <ellipse cx="48" cy="83" rx="27" ry="6" fill="#312E81" fillOpacity="0.22" />
                  <g transform="rotate(-8 45 48)">
                    {/* 3D Extruded Smartphone Chassis Depth */}
                    <rect x="23.5" y="14" width="38" height="62" rx="10" fill="url(#bizSrvPhoneEdge)" />
                    {/* Main Glossy Smartphone Body */}
                    <rect x="20.5" y="11" width="38" height="62" rx="10" fill="url(#bizSrvPhoneBody)" stroke="#FFFFFF" strokeWidth="1.6" />
                    {/* Recessed Glass Screen */}
                    <rect x="24.5" y="17.5" width="30" height="48.5" rx="5.8" fill="url(#bizSrvPhoneScreen)" stroke="#A5B4FC" strokeWidth="1.1" />
                    {/* Dynamic Island Notch */}
                    <rect x="33.5" y="20" width="12" height="3" rx="1.5" fill="#4338CA" fillOpacity="0.55" />
                    {/* Diagonal Glass Specular Reflection */}
                    <path d="M25.5 18.5H45L30 57H25.5C24.9 57 24.5 56.5 24.5 56V19.5C24.5 18.9 24.9 18.5 25.5 18.5Z" fill="url(#bizSrvPhoneGloss)" />
                    {/* Subtle Diagnostic Bars on Screen */}
                    <rect x="29" y="31" width="14" height="3.2" rx="1.6" fill="#6366F1" fillOpacity="0.38" />
                    <rect x="29" y="37" width="20" height="3.2" rx="1.6" fill="#818CF8" fillOpacity="0.32" />
                    {/* Home Indicator */}
                    <rect x="34.5" y="68.5" width="10" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.88" />
                    {/* Floating 3D Glossy Repair Wrench Medallion */}
                    <circle cx="63.5" cy="59.5" r="16.5" fill="#1E1B4B" fillOpacity="0.34" />
                    <circle cx="62" cy="58" r="16.5" fill="url(#bizSrvBadge)" stroke="#FFFFFF" strokeWidth="2" />
                    {/* Embossed Metallic Wrench */}
                    <path
                      d="M67.8 52.2a5.8 5.8 0 0 0-7.4 7.4l-5.3 5.3a2 2 0 0 0 2.8 2.8l5.3-5.3a5.8 5.8 0 0 0 7.4-7.4l-2.9 2.9-2.8-2.8 2.9-2.9Z"
                      fill="#1E1B4B"
                      fillOpacity="0.38"
                      transform="translate(1 1.2)"
                    />
                    <path
                      d="M67.8 52.2a5.8 5.8 0 0 0-7.4 7.4l-5.3 5.3a2 2 0 0 0 2.8 2.8l5.3-5.3a5.8 5.8 0 0 0 7.4-7.4l-2.9 2.9-2.8-2.8 2.9-2.9Z"
                      fill="#FFFFFF"
                    />
                    {/* Gloss Arc on Medallion */}
                    <path d="M49.5 52.8C52 47 58 43.5 64.5 44.8C59 46.5 54.5 49.8 52 54.8L49.5 52.8Z" fill="#FFFFFF" fillOpacity="0.55" />
                  </g>
                  {/* Realistic Shine Sparkle */}
                  <path d="M78 18L79.8 22.2L84 24L79.8 25.8L78 30L76.2 25.8L72 24L76.2 22.2L78 18Z" fill="#FFFFFF" fillOpacity="0.92" />
                </svg>
              </div>

              {/* Top Row: Frosted Icon + Title + Action Arrow */}
              <div className="flex items-center justify-between gap-1.5 relative z-10">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-[10px] bg-white/85 border border-indigo-100 flex items-center justify-center text-[#4F46E5] shadow-[0_3px_10px_rgba(79,70,229,0.16)] backdrop-blur-md shrink-0">
                    <Wrench size={13.5} strokeWidth={2.3} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[12.5px] font-extrabold text-[#0F172A] tracking-tight leading-tight truncate">
                      Service
                    </h3>
                    <p className="text-[9.5px] font-semibold text-slate-500 leading-none mt-0.5 truncate">
                      Repair Desk
                    </p>
                  </div>
                </div>
                <div className="w-6 h-6 rounded-full bg-white/80 border border-white/95 flex items-center justify-center text-[#4F46E5] shadow-2xs group-hover:bg-indigo-50 transition-colors shrink-0">
                  <ArrowUpRight size={13} strokeWidth={2.4} />
                </div>
              </div>

              {/* Interactive Period Segmented Control */}
              <div className="bg-indigo-500/8 backdrop-blur-md rounded-[11px] p-[2.5px] flex items-center justify-between border border-white/80 relative z-10">
                {(['All', 'This Month', 'Today'] as const).map((period) => {
                  const isActive = servicePeriod === period;
                  const label = period === 'This Month' ? 'Month' : period;
                  return (
                    <button
                      key={period}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setServicePeriod(period);
                      }}
                      className={`flex-1 py-1 px-1 text-center text-[9.5px] rounded-[8.5px] transition-all duration-150 cursor-pointer active:scale-95 whitespace-nowrap ${
                        isActive
                          ? 'bg-gradient-to-r from-[#4F46E5] to-[#3730A3] text-white shadow-[0_3px_8px_rgba(79,70,229,0.28)] font-extrabold'
                          : 'text-slate-600 hover:text-slate-900 font-semibold'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Middle: Hero Jobs Metric */}
              <div className="flex items-end justify-between gap-1 relative z-10 py-1">
                <div className="min-w-0">
                  <span className="text-[9.5px] font-semibold text-slate-500 block leading-none">
                    Total Jobs
                  </span>
                  <div className="text-[19px] font-black text-[#3730A3] tracking-tight leading-tight mt-1 truncate font-mono tabular-nums drop-shadow-[0_1px_1px_rgba(255,255,255,0.9)]">
                    {serviceDisplayData.totalService.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Bottom Frosted White-Glass Metric Dock */}
              <div className="bg-white/75 backdrop-blur-md rounded-[14px] px-1.5 py-2 flex items-center justify-between border border-white/95 shadow-[0_4px_12px_-4px_rgba(15,23,42,0.08)] relative z-10 text-center">
                <div className="flex-1 flex flex-col items-center min-w-0">
                  <span className="text-[8.5px] font-semibold text-slate-400 leading-none truncate">
                    Done
                  </span>
                  <span className="text-[11px] font-black text-emerald-600 leading-none mt-1 font-mono tabular-nums truncate">
                    {serviceDisplayData.completed.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="w-px h-5 bg-slate-200/85" />
                <div className="flex-1 flex flex-col items-center min-w-0">
                  <span className="text-[8.5px] font-semibold text-slate-400 leading-none truncate">
                    Active
                  </span>
                  <span className="text-[11px] font-black text-indigo-600 leading-none mt-1 font-mono tabular-nums truncate">
                    {serviceDisplayData.inProgress.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="w-px h-5 bg-slate-200/85" />
                <div className="flex-1 flex flex-col items-center min-w-0">
                  <span className="text-[8.5px] font-semibold text-slate-400 leading-none truncate">
                    Return
                  </span>
                  <span className="text-[11px] font-black text-rose-600 leading-none mt-1 font-mono tabular-nums truncate">
                    {serviceDisplayData.returned.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* 4B. DAY-END CASH CLOSING (CASH VS. UPI TALLY)             */}
        {/* ========================================================= */}
        <section
          className="w-full px-1 select-none"
          aria-label="Day-End Cash Closing"
        >
          <button
            id="home-day-end-cash-closing-card"
            type="button"
            onClick={() => setIsCashClosingOpen(true)}
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-full rounded-[22px] p-3.5 bg-white/80 hover:bg-white/92 border border-white shadow-[0_10px_28px_-6px_rgba(15,23,42,0.10),inset_0_1px_2px_rgba(255,255,255,0.95)] text-left cursor-pointer active:scale-[0.985] transition-all duration-200 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-[12px] bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-[0_6px_14px_-4px_rgba(16,185,129,0.45)] shrink-0">
                  <Calculator size={17} strokeWidth={2.3} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[13.5px] font-black text-slate-900 tracking-tight leading-tight truncate">
                    Day-End Cash Closing
                  </h3>
                  <p className="text-[10.5px] font-medium text-slate-500 mt-0.5 truncate">
                    {homeCashClosingPreview.closedRecord
                      ? `Closed · ${homeCashClosingPreview.closedRecord.status} by ${homeCashClosingPreview.closedRecord.closedByName}`
                      : `Cash vs. UPI Tally · ${formattedFullSummaryDate}`}
                  </p>
                </div>
              </div>

              <span className="text-[11px] font-extrabold text-[#E30613] flex items-center gap-0.5 shrink-0 whitespace-nowrap">
                <span>{homeCashClosingPreview.closedRecord ? 'View' : 'Tally'}</span>
                <ChevronRight size={14} strokeWidth={2.5} />
              </span>
            </div>

            <div className="grid grid-cols-2 border-t border-slate-100 pt-2.5 gap-3">
              <div>
                <div className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
                  <Banknote size={13} className="text-emerald-600 shrink-0" />
                  <span>Expected Cash</span>
                </div>
                <p className="text-[16px] font-black text-slate-950 tabular-nums mt-0.5">
                  {formatINR(homeCashClosingPreview.expectedCash)}
                </p>
              </div>

              <div className="border-l border-slate-100 pl-3">
                <div className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
                  <Smartphone size={13} className="text-indigo-600 shrink-0" />
                  <span>Net UPI</span>
                </div>
                <p className="text-[16px] font-black text-indigo-700 tabular-nums mt-0.5">
                  {formatINR(homeCashClosingPreview.netUpi)}
                </p>
              </div>
            </div>
          </button>
        </section>

        {/* ========================================================= */}
        {/* 5. SUPER STYLISH STAFF PERFORMANCE LEADERBOARD            */}
        {/* ========================================================= */}
        <TopPerformerLeaderboard
          currentUser={currentUser}
          transactions={transactions}
          selectedBranch={selectedBranch}
          onOpenLeaderboardPage={() => {
            if (onNavigate) {
              onNavigate('leaderboard');
            }
          }}
          onOpenStaffPerformance={(staffId) => {
            if (onOpenStaffPerformance) {
              onOpenStaffPerformance(staffId);
            } else if (onNavigate) {
              onNavigate('staff-performance');
            }
          }}
        />

      </div>

      {/* ========================================================= */}
      {/* FLOATING ACTION BUTTON (FAB) & POPUP MENU                 */}
      {/* Exclusively for Home Dashboard                            */}
      {/* ========================================================= */}

      {/* Dimmed Translucent Glass Backdrop when FAB popup is open */}
      <AnimatePresence>
        {isFabOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setIsFabOpen(false)}
            className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[2px] cursor-pointer"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* Fixed Positioning Container strictly constrained to 400px dashboard layout */}
      <div 
        id="home-dashboard-fab-container"
        className="fixed bottom-[84px] left-0 right-0 z-50 pointer-events-none flex justify-center px-3"
      >
        <div className="w-full max-w-[400px] flex justify-end relative">
          <div className="pointer-events-auto relative">
            {/* Elegant Floating Popup Menu Above the FAB */}
            <AnimatePresence>
              {isFabOpen && (
                <motion.div
                  id="home-fab-popup-menu"
                  initial={{ opacity: 0, scale: 0.88, y: 14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.88, y: 14 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  className="absolute bottom-full right-0 mb-3 w-[208px] bg-white/95 backdrop-blur-2xl border border-white/90 rounded-[22px] p-1.5 shadow-[0_16px_40px_rgba(255,30,86,0.22),0_4px_16px_rgba(0,0,0,0.08),inset_0_1.5px_2px_rgba(255,255,255,0.95)] flex flex-col gap-1 z-50 origin-bottom-right select-none"
                >
                  {/* Subtle Top Header Pill */}
                  <div className="px-2.5 pt-1.5 pb-1 flex items-center justify-between border-b border-rose-100/70">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#FF1E56]">Quick Actions</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF1E56] animate-pulse" />
                  </div>

                  {/* 1. New Sale */}
                  <button
                    type="button"
                    onClick={() => handleFabAction(onOpenNewSale)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[14px] hover:bg-rose-50/80 active:scale-[0.98] transition-all text-left cursor-pointer group"
                    title="Open New Sale Billing Entry"
                  >
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-rose-500/15 to-pink-500/10 border border-rose-200/60 text-[#FF1E56] flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-[#FF1E56] group-hover:text-white transition-all shadow-2xs">
                      <ShoppingCart size={16} strokeWidth={2.4} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[12.5px] font-black text-[#0F172A] leading-tight group-hover:text-[#FF1E56] transition-colors">
                        New Sale
                      </span>
                      <span className="text-[9.5px] font-bold text-slate-400 leading-tight">
                        Sales Billing
                      </span>
                    </div>
                  </button>

                  {/* 2. New Service */}
                  <button
                    type="button"
                    onClick={() => handleFabAction(onOpenNewService)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[14px] hover:bg-rose-50/80 active:scale-[0.98] transition-all text-left cursor-pointer group"
                    title="Open New Service Job Sheet Entry"
                  >
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-rose-500/15 to-pink-500/10 border border-rose-200/60 text-[#FF1E56] flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-[#FF1E56] group-hover:text-white transition-all shadow-2xs">
                      <Wrench size={16} strokeWidth={2.4} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[12.5px] font-black text-[#0F172A] leading-tight group-hover:text-[#FF1E56] transition-colors">
                        New Service
                      </span>
                      <span className="text-[9.5px] font-bold text-slate-400 leading-tight">
                        Job Sheet Entry
                      </span>
                    </div>
                  </button>

                  {/* 3. Add Stock */}
                  <button
                    type="button"
                    onClick={() => handleFabAction(onOpenAddStock)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[14px] hover:bg-rose-50/80 active:scale-[0.98] transition-all text-left cursor-pointer group"
                    title="Open Add Product Stock"
                  >
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-rose-500/15 to-pink-500/10 border border-rose-200/60 text-[#FF1E56] flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-[#FF1E56] group-hover:text-white transition-all shadow-2xs">
                      <PackagePlus size={16} strokeWidth={2.4} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[12.5px] font-black text-[#0F172A] leading-tight group-hover:text-[#FF1E56] transition-colors">
                        Add Stock
                      </span>
                      <span className="text-[9.5px] font-bold text-slate-400 leading-tight">
                        Inventory SKU
                      </span>
                    </div>
                  </button>

                  {/* 4. New Customer */}
                  <button
                    type="button"
                    onClick={() => handleFabAction(onOpenAddCustomer)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[14px] hover:bg-rose-50/80 active:scale-[0.98] transition-all text-left cursor-pointer group"
                    title="Add New Customer Details"
                  >
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-rose-500/15 to-pink-500/10 border border-rose-200/60 text-[#FF1E56] flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-[#FF1E56] group-hover:text-white transition-all shadow-2xs">
                      <UserPlus size={16} strokeWidth={2.4} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[12.5px] font-black text-[#0F172A] leading-tight group-hover:text-[#FF1E56] transition-colors">
                        New Customer
                      </span>
                      <span className="text-[9.5px] font-bold text-slate-400 leading-tight">
                        Client Directory
                      </span>
                    </div>
                  </button>

                  {/* 5. Day-End Cash Closing */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsFabOpen(false);
                      setIsCashClosingOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[14px] hover:bg-emerald-50/80 active:scale-[0.98] transition-all text-left cursor-pointer group"
                    title="Open Day-End Cash Closing"
                  >
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/12 border border-emerald-200/70 text-emerald-700 flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-2xs">
                      <Calculator size={16} strokeWidth={2.4} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[12.5px] font-black text-[#0F172A] leading-tight group-hover:text-emerald-700 transition-colors">
                        Cash Closing
                      </span>
                      <span className="text-[9.5px] font-bold text-slate-400 leading-tight">
                        Cash vs. UPI Tally
                      </span>
                    </div>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Circular Pink/Red Gradient Floating Button (56px) */}
            <motion.button
              type="button"
              id="home-dashboard-fab-button"
              onClick={() => setIsFabOpen(prev => !prev)}
              whileTap={{ scale: 0.92 }}
              whileHover={{ scale: 1.05 }}
              style={{
                boxShadow: '0 10px 28px rgba(255, 30, 86, 0.42), 0 3px 10px rgba(255, 30, 86, 0.22), inset 0 1.5px 2px rgba(255, 255, 255, 0.65)',
              }}
              className="w-14 h-14 rounded-full bg-gradient-to-tr from-[#FF1E56] via-[#FF2D55] to-[#FF456E] border-2 border-white/85 backdrop-blur-md flex items-center justify-center text-white cursor-pointer transition-all duration-300 relative group overflow-hidden"
              title={isFabOpen ? 'Close Actions Menu' : 'Open Quick Actions'}
              aria-label={isFabOpen ? 'Close Actions Menu' : 'Open Quick Actions'}
              aria-expanded={isFabOpen}
            >
              {/* Subtle top specular glass reflection */}
              <div className="absolute inset-0 bg-gradient-to-b from-white/35 via-transparent to-transparent pointer-events-none rounded-full" />

              {/* Animated Plus / X transformation */}
              <motion.div
                animate={{ rotate: isFabOpen ? 135 : 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="flex items-center justify-center"
              >
                <Plus size={26} strokeWidth={2.6} className="text-white drop-shadow-xs" />
              </motion.div>
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
};
