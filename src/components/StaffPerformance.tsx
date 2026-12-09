import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Target,
  User,
  MapPin,
  Phone,
  MessageCircle,
  BarChart2,
  List,
  Wrench,
  ShoppingCart,
  Star,
  Trophy,
  ChevronDown,
  Check,
  CheckCircle2,
  TrendingUp,
  RotateCcw,
  ShieldCheck,
  Award,
  DollarSign
} from 'lucide-react';
import {
  useRealtimeData,
  normalizeCanonicalBranch,
  resolveStaffDefaultAvatar,
} from '../context/RealtimeDataContext';
import {
  getServiceReceivedDate,
  getStaffServicePointsBreakdown,
  getCanonicalStaffKey,
  isTxnAssignedToStaff,
  mergeTransactionsAndServiceJobs
} from '../utils/serviceLifecycle';

const arulImg = '/arul.png';
const krishnaImg = '/krishna.png';
const lokeshImg = '/lokesh.png';
const dhineshImg = '/dhinesh.png';
const manimaranImg = '/manimaran.png';

export interface StaffPerformanceProps {
  currentUser: any;
  selectedBranch?: string;
  transactions?: any[];
  initialStaffId?: string;
  onClose: () => void;
  onViewDetailedReports?: () => void;
}

// Authorized staff list
const DEFAULT_STAFF_LIST = [
  {
    id: 'STF002',
    staffId: 'STF002',
    name: 'Arul',
    role: 'Staff',
    designation: 'Service Technician',
    branch: 'branch_2',
    branchName: 'Valavanur Branch',
    mobile: '9790607602',
    doj: '2025-01-01',
    monthlyTarget: 5000,
    avatar: arulImg
  },
  {
    id: 'STF004',
    staffId: 'STF004',
    name: 'Krishna',
    role: 'Staff',
    designation: 'Service Engineer',
    branch: 'branch_2',
    branchName: 'Valavanur Branch',
    mobile: '9043742122',
    doj: '2024-04-05',
    monthlyTarget: 70000,
    avatar: krishnaImg
  },
  {
    id: 'STF001',
    staffId: 'STF001',
    name: 'Lokesh',
    role: 'Staff',
    designation: 'Sales Specialist',
    branch: 'main_branch',
    branchName: 'Koliyanur Branch',
    mobile: '7695969864',
    doj: '2024-03-10',
    monthlyTarget: 180000,
    avatar: lokeshImg
  },
  {
    id: 'STF003',
    staffId: 'STF003',
    name: 'Dhinesh',
    role: 'Staff',
    designation: 'Service Technician',
    branch: 'main_branch',
    branchName: 'Koliyanur Branch',
    mobile: '9345771362',
    doj: '2024-02-01',
    monthlyTarget: 110000,
    avatar: dhineshImg
  },
  {
    id: 'ADM001',
    staffId: 'ADM001',
    name: 'Manimaran',
    role: 'admin',
    designation: 'Store Manager',
    branch: 'all',
    branchName: 'All Branches',
    mobile: '9789672513',
    doj: '2023-01-01',
    monthlyTarget: 500000,
    avatar: manimaranImg
  }
];

function parseAnyDate(raw: any): Date | null {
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
      const y = parseInt(ymd[1], 10);
      const m = parseInt(ymd[2], 10) - 1;
      const day = parseInt(ymd[3], 10);
      const d = new Date(y, m, day, 12, 0, 0);
      if (!isNaN(d.getTime())) return d;
    }
    const dmy = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      const day = parseInt(dmy[1], 10);
      const m = parseInt(dmy[2], 10) - 1;
      const y = parseInt(dmy[3], 10);
      const d = new Date(y, m, day, 12, 0, 0);
      if (!isNaN(d.getTime())) return d;
    }
    const d = new Date(clean);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

export default function StaffPerformance({
  currentUser,
  selectedBranch = 'all',
  transactions: propTransactions = [],
  initialStaffId,
  onClose,
  onViewDetailedReports
}: StaffPerformanceProps) {
  const isAdmin = currentUser?.role === 'admin';

  // Navigation Tabs: Performance | Attendance | Targets | Activity
  const [activeTab, setActiveTab] = useState<'performance' | 'attendance' | 'targets' | 'activity'>('performance');

  // Selected Staff
  const [selectedStaffId, setSelectedStaffId] = useState<string>(
    initialStaffId || currentUser?.staffId || currentUser?.id || 'STF002'
  );

  // Month Selection
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    return `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
  });
  const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);

  const {
    staffDirectory,
    allMergedTransactions,
    needs: firestoreNeeds,
    attendanceRecords: firestoreAttendance,
    dailyTargets,
  } = useRealtimeData();

  const [selectedTrendIdx, setSelectedTrendIdx] = useState<number>(5);

  useEffect(() => {
    if (initialStaffId) {
      setSelectedStaffId(initialStaffId);
    }
  }, [initialStaffId]);

  // Effective staff list sourced directly from centralized RealtimeDataContext (Firestore ALWAYS overrides defaults)
  const staffList = useMemo(() => {
    return staffDirectory.map((u) => {
      const bNorm = normalizeCanonicalBranch(u.branch);
      const branchName =
        bNorm === 'all'
          ? 'All Branches'
          : bNorm === 'branch_2'
            ? 'Valavanur Branch'
            : 'Koliyanur Branch';
      return {
        id: u.staffId || u.id,
        staffId: u.staffId || u.id,
        name: u.name,
        role: u.role === 'admin' ? 'admin' : 'Staff',
        designation: u.designation || (u.role === 'admin' ? 'Store Manager' : 'Service Technician'),
        branch: u.branch || 'main_branch',
        branchName,
        mobile: u.mobile || '9790607602',
        doj: u.doj || '2025-01-01',
        monthlyTarget: Number(u.monthlyTarget) || 5000,
        monthlyServiceTarget: Number(u.monthlyServiceTarget) || 15,
        avatar: u.profileImage || resolveStaffDefaultAvatar(u.staffId || u.name, u.role),
        profileImage: u.profileImage,
      };
    });
  }, [staffDirectory]);

  // Target staff member (matches by ID or canonical staff key)
  const targetStaff = useMemo(() => {
    const sId = (selectedStaffId || 'STF002').toUpperCase();
    const targetCanonical = getCanonicalStaffKey(sId);
    const found = staffList.find(
      (s) =>
        s.id?.toUpperCase() === sId ||
        s.staffId?.toUpperCase() === sId ||
        (targetCanonical && (getCanonicalStaffKey(s.name) === targetCanonical || getCanonicalStaffKey(s.staffId || s.id) === targetCanonical))
    );
    return found || staffList[0] || DEFAULT_STAFF_LIST[0];
  }, [staffList, selectedStaffId]);

  // Combined transactions source + missing service_jobs from centralized RealtimeDataContext
  const effectiveTransactions = useMemo(() => {
    return allMergedTransactions.length > 0 ? allMergedTransactions : propTransactions;
  }, [allMergedTransactions, propTransactions]);

  // Available Months List
  const availableMonthsList = useMemo(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthsMap = new Map<string, { id: string; label: string }>();

    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
      monthsMap.set(ym, { id: ym, label });
    }

    effectiveTransactions.forEach((t) => {
      const d = getServiceReceivedDate(t) || parseAnyDate(t.date) || parseAnyDate(t.createdAt);
      if (d) {
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (!monthsMap.has(ym)) {
          const label = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
          monthsMap.set(ym, { id: ym, label });
        }
      }
    });

    return Array.from(monthsMap.values()).sort((a, b) => b.id.localeCompare(a.id));
  }, [effectiveTransactions]);

  // Target YYYY-MM
  const targetYM = useMemo(() => {
    const found = availableMonthsList.find((m) => m.label === selectedMonth || m.id === selectedMonth);
    if (found) return found.id;
    const parts = selectedMonth.split(' ');
    if (parts.length === 2) {
      const mIdx = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(parts[0]);
      if (mIdx >= 0) return `${parts[1]}-${String(mIdx + 1).padStart(2, '0')}`;
    }
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, [selectedMonth, availableMonthsList]);

  // Helper to check if a transaction is a valid non-cancelled sale
  const isSalesTxn = (t: any) => {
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

  // Helper to check if a transaction is a service job
  const isServiceTxn = (t: any) => {
    const idUpper = String(t?.id || '').toUpperCase();
    return (
      t?.category === 'Service' ||
      idUpper.startsWith('SRV') ||
      idUpper.startsWith('JS') ||
      idUpper.startsWith('JOB') ||
      t?.type === 'service'
    );
  };

  // Real staff transactions filtered for selected target month
  const staffMonthSales = useMemo(() => {
    return effectiveTransactions.filter((t) => {
      if (!isSalesTxn(t)) return false;
      const d = parseAnyDate(t.date) || parseAnyDate(t.createdAt);
      if (!d) return false;
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (ym !== targetYM) return false;
      return isTxnAssignedToStaff(t, targetStaff);
    });
  }, [effectiveTransactions, targetYM, targetStaff]);

  const staffMonthServices = useMemo(() => {
    return effectiveTransactions.filter((t) => {
      if (!isServiceTxn(t)) return false;
      const d = getServiceReceivedDate(t) || parseAnyDate(t.receivedDate) || parseAnyDate(t.date) || parseAnyDate(t.createdAt);
      if (!d) return false;
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (ym !== targetYM) return false;
      return isTxnAssignedToStaff(t, targetStaff);
    });
  }, [effectiveTransactions, targetYM, targetStaff]);

  const srvBreakdown = useMemo(() => {
    return getStaffServicePointsBreakdown(staffMonthServices);
  }, [staffMonthServices]);

  // Helper to check if a Need record belongs to targetStaff & YM
  const countStaffCompletedNeedsForMonth = (ym: string) => {
    return firestoreNeeds.filter((n: any) => {
      const nDate = parseAnyDate(n.completedAt) || parseAnyDate(n.deliveredAt) || parseAnyDate(n.date) || parseAnyDate(n.createdAt);
      if (!nDate) return false;
      const nYm = `${nDate.getFullYear()}-${String(nDate.getMonth() + 1).padStart(2, '0')}`;
      if (nYm !== ym) return false;
      const st = String(n.status || '').toLowerCase().trim();
      if (st !== 'delivered' && st !== 'purchased' && st !== 'completed') return false;

      const staffKey = getCanonicalStaffKey(targetStaff.name) || getCanonicalStaffKey(targetStaff.staffId || targetStaff.id);
      const sName = String(targetStaff.name || '').toLowerCase().trim();
      const firstName = sName.split(' ')[0];
      const sId = String(targetStaff.staffId || targetStaff.id || '').toLowerCase().trim();
      const assigned = String(n.deliveredBy || n.requestedBy || n.assignedTo || n.staffName || '').toLowerCase().trim();
      const assignedKey = getCanonicalStaffKey(assigned) || getCanonicalStaffKey(n.staffId);

      if (staffKey && assignedKey && staffKey === assignedKey) return true;
      if (sId && (assigned.includes(sId) || String(n.staffId || '').toLowerCase() === sId)) return true;
      if (sName && (assigned.includes(sName) || (firstName.length >= 3 && assigned.includes(firstName)))) return true;
      return false;
    }).length;
  };

  // Real completed needs matching staff for target month
  const staffMonthCompletedNeeds = useMemo(() => {
    return countStaffCompletedNeedsForMonth(targetYM);
  }, [firestoreNeeds, targetYM, targetStaff]);

  // Computed metrics
  const totalSalesAmount = useMemo(() => {
    return staffMonthSales.reduce(
      (sum, t) => sum + (Number(t.price ?? (t as any).grandTotal ?? (t as any).totalAmount ?? t.amount ?? (t as any).total) || 0),
      0
    );
  }, [staffMonthSales]);

  // Total Services count (Real service transactions for this month)
  const totalServicesCount = useMemo(() => {
    return staffMonthServices.length;
  }, [staffMonthServices]);

  // Exact Points Formula:
  // Delivered: 2 pts, Ready: 1.5 pts, Return/Failed: 1 pt, In Progress: 0.5 pt, Needs Completed: 1 pt
  const totalPoints = useMemo(() => {
    const dPts = srvBreakdown.deliveredCount * 2;
    const rPts = srvBreakdown.readyCount * 1.5;
    const fPts = srvBreakdown.returnFailedCount * 1;
    const pPts = srvBreakdown.inProgressCount * 0.5;
    const nPts = staffMonthCompletedNeeds * 1;
    return Number((dPts + rPts + fPts + pPts + nPts).toFixed(1));
  }, [srvBreakdown, staffMonthCompletedNeeds]);

  // Reset active tooltip index back to selected month when month or staff changes
  useEffect(() => {
    setSelectedTrendIdx(5);
  }, [targetYM, targetStaff?.id]);

  // Live 6-Month Performance Trend Series ending at targetYM
  const performanceTrendChart = useMemo(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const [yStr, mStr] = targetYM.split('-');
    const baseYear = parseInt(yStr, 10) || new Date().getFullYear();
    const baseMonthIdx = (parseInt(mStr, 10) || (new Date().getMonth() + 1)) - 1;

    const months: Array<{ ym: string; label: string; points: number; services: number }> = [];
    for (let offset = 5; offset >= 0; offset--) {
      const dt = new Date(baseYear, baseMonthIdx - offset, 1);
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = monthNames[dt.getMonth()];

      const mServices = effectiveTransactions.filter((t) => {
        if (!isServiceTxn(t)) return false;
        const d = getServiceReceivedDate(t) || parseAnyDate(t.receivedDate) || parseAnyDate(t.date) || parseAnyDate(t.createdAt);
        if (!d) return false;
        const tYm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return tYm === ym && isTxnAssignedToStaff(t, targetStaff);
      });

      const bd = getStaffServicePointsBreakdown(mServices);
      const needsCount = countStaffCompletedNeedsForMonth(ym);
      const pts = Number(
        (bd.deliveredCount * 2 + bd.readyCount * 1.5 + bd.returnFailedCount * 1 + bd.inProgressCount * 0.5 + needsCount * 1).toFixed(1)
      );
      months.push({ ym, label, points: pts, services: mServices.length });
    }

    // Dynamic nice Y-axis scale using 6 intervals (7 ticks: 0 .. yMax)
    const maxPts = Math.max(...months.map((m) => m.points), 0);
    const niceSteps = [5, 10, 15, 20, 25, 40, 50, 75, 100, 150, 200];
    const step = maxPts <= 30 ? 5 : (niceSteps.find((s) => s * 6 >= maxPts) || Math.ceil(maxPts / 6 / 50) * 50);
    const yMax = step * 6;
    const ticks = [6, 5, 4, 3, 2, 1, 0].map((i) => i * step);

    // Chart SVG geometry inside viewBox="0 0 170 100"
    const xStart = 28;
    const xEnd = 160;
    const yTop = 6;
    const yBase = 92;
    const usableH = yBase - yTop;

    const coords = months.map((m, idx) => {
      const x = xStart + (idx / 5) * (xEnd - xStart);
      const ratio = yMax > 0 ? Math.min(1, Math.max(0, m.points / yMax)) : 0;
      const y = yBase - ratio * usableH;
      return { ...m, x, y };
    });

    // Smooth monotonic-friendly Bezier curve clamped within [yTop, yBase]
    const clampY = (val: number) => Math.max(yTop, Math.min(yBase, val));
    let linePath = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[i === 0 ? 0 : i - 1];
      const p1 = coords[i];
      const p2 = coords[i + 1];
      const p3 = coords[i + 2] || p2;

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);

      linePath += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }

    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${yBase} L ${coords[0].x.toFixed(1)} ${yBase} Z`;

    return { months: coords, ticks, yMax, yTop, yBase, linePath, areaPath };
  }, [effectiveTransactions, firestoreNeeds, targetYM, targetStaff]);

  // Monthly Target & Achieved calculation (synced with live Firestore users.monthlyTarget & dailyTargets)
  const { monthlyTargetAmount, servicesGoal } = useMemo(() => {
    const resolvedTarget = Number(targetStaff?.monthlyTarget) > 0 ? Number(targetStaff.monthlyTarget) : 5000;
    const resolvedServicesGoal =
      Number((targetStaff as any)?.monthlyServiceTarget || (targetStaff as any)?.servicesGoal || 0) > 0
        ? Number((targetStaff as any).monthlyServiceTarget || (targetStaff as any).servicesGoal)
        : 15;

    return {
      monthlyTargetAmount: resolvedTarget,
      servicesGoal: resolvedServicesGoal,
    };
  }, [targetStaff, dailyTargets]);

  const achievedAmount = totalSalesAmount;
  const rawTargetPercent = monthlyTargetAmount > 0 ? Math.round((achievedAmount / monthlyTargetAmount) * 100) : 0;
  const targetAchievedPercent = Math.min(100, Math.max(0, rawTargetPercent));
  const servicesGoalPercent = servicesGoal > 0 ? Math.min(100, Math.round((srvBreakdown.deliveredCount / servicesGoal) * 100)) : 0;

  // Profile Cutout Helper (prioritizes uploaded Firestore profileImage/avatar)
  const getProfileCutout = (st: any) => {
    if (st?.profileImage && typeof st.profileImage === 'string' && st.profileImage.trim()) {
      return st.profileImage;
    }
    if (st?.avatar && typeof st.avatar === 'string' && st.avatar.trim()) {
      return st.avatar;
    }
    return resolveStaffDefaultAvatar(st?.staffId || st?.id || st?.name, st?.role);
  };

  // Format Card Date Helper
  const formatCardDate = (dateStr?: string, fallback: string = '01 Jan 2025') => {
    if (!dateStr) return fallback;
    try {
      const d = parseAnyDate(dateStr);
      if (!d) return fallback;
      const day = String(d.getDate()).padStart(2, '0');
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
    } catch {
      return fallback;
    }
  };

  // Calculate Tenure
  const calculateTenure = (dojStr?: string) => {
    if (!dojStr) return '10 Months';
    try {
      const d = parseAnyDate(dojStr);
      if (!d) return '10 Months';
      const now = new Date();
      const months = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
      if (months <= 0) return '1 Month';
      if (months < 12) return `${months} Months`;
      const y = Math.floor(months / 12);
      const m = months % 12;
      return m > 0 ? `${y}y ${m}m` : `${y} Year${y > 1 ? 's' : ''}`;
    } catch {
      return '10 Months';
    }
  };

  // Real Attendance summary & logs filtered for targetStaff and targetYM
  const staffAttendanceData = useMemo(() => {
    const staffKey = getCanonicalStaffKey(targetStaff?.name) || getCanonicalStaffKey(targetStaff?.staffId || targetStaff?.id);
    const sIdUpper = String(targetStaff?.staffId || targetStaff?.id || '').toUpperCase().trim();
    const sNameLower = String(targetStaff?.name || '').toLowerCase().trim();

    const filtered = (firestoreAttendance || [])
      .filter((r) => {
        const recKey =
          getCanonicalStaffKey(r.employeeName || r.staffName || '') ||
          getCanonicalStaffKey(r.employeeId || r.staffId || r.userId || '');
        const recId = String(r.employeeId || r.staffId || r.userId || '').toUpperCase().trim();
        const recName = String(r.employeeName || r.staffName || '').toLowerCase().trim();

        const matchesStaff =
          (staffKey && recKey && staffKey === recKey) ||
          (sIdUpper && recId === sIdUpper) ||
          (sNameLower && recName.includes(sNameLower));
        if (!matchesStaff) return false;

        const d = parseAnyDate(r.date) || parseAnyDate(r.createdAt);
        if (!d) return false;
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return ym === targetYM;
      })
      .sort((a, b) => {
        const da = parseAnyDate(a.date) || parseAnyDate(a.createdAt) || new Date(0);
        const db = parseAnyDate(b.date) || parseAnyDate(b.createdAt) || new Date(0);
        return db.getTime() - da.getTime();
      });

    let presentDays = 0;
    let halfDays = 0;
    let leaveDays = 0;

    const logs = filtered.map((r) => {
      const stLower = String(r.status || '').toLowerCase();
      const isLeave = stLower.includes('leave') || stLower.includes('absent') || r.isLeave === true;
      const isHalf = stLower.includes('half');
      if (isLeave) leaveDays++;
      else if (isHalf) halfDays++;
      else presentDays++;

      const d = parseAnyDate(r.date) || parseAnyDate(r.createdAt);
      const dateLabel = d
        ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : String(r.date || '');

      return {
        id: r.id,
        date: dateLabel,
        in: r.checkInTime || r.checkIn || '--:--',
        out: r.checkOutTime || r.checkOut || (isLeave ? 'N/A' : 'Working...'),
        status: r.status || (isLeave ? 'Leave' : 'Present'),
        isLeave,
        isHalf
      };
    });

    return { presentDays, halfDays, leaveDays, logs };
  }, [firestoreAttendance, targetStaff, targetYM]);

  // Recent Activity Items (strictly real Firestore transactions for targetStaff, sorted latest first)
  const recentActivities = useMemo(() => {
    const sorted = [...effectiveTransactions]
      .filter((t) => isTxnAssignedToStaff(t, targetStaff))
      .sort((a, b) => {
        const da = getServiceReceivedDate(a) || parseAnyDate(a.date) || parseAnyDate(a.createdAt) || new Date(0);
        const db = getServiceReceivedDate(b) || parseAnyDate(b.date) || parseAnyDate(b.createdAt) || new Date(0);
        return db.getTime() - da.getTime();
      });

    return sorted.slice(0, 20).map((t, idx) => {
      const isSale = isSalesTxn(t);
      const isDelivered = String(t.currentStatus || t.status || '').toLowerCase().includes('deliver');
      const d = getServiceReceivedDate(t) || parseAnyDate(t.date) || parseAnyDate(t.createdAt);
      const dateStr = d
        ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
        : '';
      const timeOnly =
        t.receivedTime ||
        t.time ||
        (d && (d.getHours() !== 12 || d.getMinutes() !== 0)
          ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : '');
      const timeStr = [dateStr, timeOnly].filter(Boolean).join(', ') || '—';

      if (isSale) {
        const itemDesc = t.items?.[0]?.name || t.model || t.productName || t.description || 'Sale Item';
        return {
          id: String(t.id || `sale-${idx}`),
          type: 'sale' as const,
          title: 'Sale Entry',
          subtitle: `${t.id || 'INV'} – ${itemDesc}`,
          timeStr
        };
      } else if (isDelivered) {
        const model = [t.brand, t.deviceModel || t.model].filter(Boolean).join(' ') || 'Device';
        const issue = t.customerComplaint || t.issue || t.repairWork || 'Service';
        return {
          id: String(t.id || `srv-d-${idx}`),
          type: 'delivered' as const,
          title: 'Service Delivered',
          subtitle: `${t.id || 'SRV'} – ${model} ${issue}`.trim(),
          timeStr
        };
      } else {
        const model = [t.brand, t.deviceModel || t.model].filter(Boolean).join(' ') || 'Device';
        const issue = t.customerComplaint || t.issue || 'Service';
        return {
          id: String(t.id || `srv-r-${idx}`),
          type: 'received' as const,
          title: 'Service Received',
          subtitle: `${t.id || 'SRV'} – ${model} ${issue}`.trim(),
          timeStr
        };
      }
    });
  }, [effectiveTransactions, targetStaff]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 overflow-y-auto select-none font-sans text-slate-900 pb-20 bg-gradient-to-b from-[#FFF0F4] via-[#FFF5F8] to-[#FFEBF0]"
      style={{ width: '100%', maxWidth: '440px', margin: '0 auto' }}
    >
      {/* Decorative background glow */}
      <div className="fixed top-0 left-0 w-64 h-64 bg-rose-400/10 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed bottom-20 right-0 w-64 h-64 bg-amber-300/10 rounded-full blur-3xl pointer-events-none" />

      <div className="p-3.5 space-y-3 relative z-10">

        {/* ========================================================= */}
        {/* TOP APP BAR: Back Button + Title + Staff Selector (Admin) */}
        {/* ========================================================= */}
        <header className="flex items-center justify-between pt-1 pb-1">
          <div className="flex items-center gap-3">
            {/* Exact Square Rounded Back Button */}
            <button
              type="button"
              onClick={onClose}
              className="w-11 h-11 rounded-2xl bg-white shadow-xs border border-rose-100/90 flex items-center justify-center text-[#E30613] hover:bg-rose-50 active:scale-95 transition-all cursor-pointer shrink-0"
              title="Back"
            >
              <ArrowLeft size={20} strokeWidth={2.8} />
            </button>

            <div>
              <h1 className="text-[18px] font-black text-[#0F172A] tracking-tight leading-none">
                Staff Performance
              </h1>
              <p className="text-[12px] font-bold text-slate-500 leading-none mt-1">
                Staff Detail
              </p>
            </div>
          </div>

          {/* Admin Staff Switcher */}
          {isAdmin && (
            <div className="relative">
              <select
                value={targetStaff.id || targetStaff.staffId}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                className="bg-white/95 border border-rose-200/90 text-slate-800 text-[11px] font-bold py-1.5 px-3 rounded-full outline-none shadow-2xs cursor-pointer max-w-[130px] truncate"
              >
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.staffId})
                  </option>
                ))}
              </select>
            </div>
          )}
        </header>

        {/* ========================================================= */}
        {/* 1. EXACT STAFF PROFILE CARD                               */}
        {/* ========================================================= */}
        <div className="bg-white/95 backdrop-blur-xl border border-white/95 rounded-[28px] p-3.5 shadow-[0_8px_24px_rgba(255,182,193,0.32)] relative overflow-hidden">
          
          <div className="flex items-start gap-3">
            {/* Staff Profile Image (Rounded square on warm yellow background) */}
            <div className="w-[84px] h-[84px] rounded-2xl bg-[#FCD34D] overflow-hidden flex items-center justify-center relative shrink-0 shadow-sm border-2 border-white">
              <img
                src={getProfileCutout(targetStaff)}
                alt={targetStaff.name}
                className="w-full h-full object-cover object-top select-none pointer-events-none"
              />
            </div>

            {/* Staff Info (Middle Column) */}
            <div className="flex-1 min-w-0 pt-0.5">
              {/* Name & Gold Verified Badge */}
              <div className="flex items-center gap-1.5">
                <h2 className="text-[22px] font-black text-[#0F172A] tracking-tight leading-tight truncate">
                  {targetStaff.name}
                </h2>
                {/* Gold Octagon Verified Badge */}
                <svg className="w-4 h-4 fill-[#F59E0B] text-white shrink-0" viewBox="0 0 24 24">
                  <path d="M12 2l2.4 2.1 3.2-.3 1.2 3 2.9 1.4-.4 3.2 2 2.6-1.7 2.7.5 3.2-3.1 1-1.3 2.9-3.1-.7-2.6 1.9-2.6-1.9-3.1.7-1.3-2.9-3.1-1 .5-3.2-1.7-2.7 2-2.6-.4-3.2 2.9-1.4 1.2-3 3.2.3L12 2z" />
                  <path d="M9.5 12l2 2 4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>

              {/* Staff ID Pill Badge */}
              <div className="mt-0.5">
                <span className="inline-block bg-[#F1F5F9] text-slate-600 font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md">
                  {(targetStaff.staffId || targetStaff.id || 'STF002').toUpperCase()}
                </span>
              </div>

              {/* Role */}
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 mt-1 truncate">
                <User size={13} className="text-slate-400 shrink-0" />
                <span className="truncate">{targetStaff.designation || 'Service Technician'}</span>
              </div>

              {/* Branch */}
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 mt-0.5 truncate">
                <MapPin size={13} className="text-slate-400 shrink-0" />
                <span className="truncate">{targetStaff.branchName || 'Valavanur Branch'}</span>
              </div>
            </div>

            {/* Right Action Buttons: Active Pill + Call + WhatsApp */}
            <div className="flex flex-col items-end gap-1.5 shrink-0 pt-0.5">
              {/* Active Status Pill */}
              <div className="flex items-center gap-1.5 bg-[#EDFDF3] border border-[#DCFCE7] text-[#16A34A] rounded-full px-2.5 py-0.5 text-[10px] font-black">
                <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse" />
                <span>Active</span>
              </div>

              {/* Call Button */}
              <a
                href={`tel:${targetStaff.mobile || '9790607602'}`}
                className="w-[92px] py-1 rounded-full border border-[#E30613] text-[#E30613] bg-white hover:bg-rose-50 text-[11px] font-black flex items-center justify-center gap-1.5 shadow-2xs active:scale-95 transition-all"
              >
                <Phone size={11} className="stroke-[2.5]" />
                <span>Call</span>
              </a>

              {/* WhatsApp Button */}
              <a
                href={`https://wa.me/91${targetStaff.mobile || '9790607602'}`}
                target="_blank"
                rel="noreferrer"
                className="w-[92px] py-1 rounded-full border border-[#22C55E] text-[#16A34A] bg-white hover:bg-emerald-50 text-[11px] font-black flex items-center justify-center gap-1.5 shadow-2xs active:scale-95 transition-all"
              >
                <MessageCircle size={11} className="stroke-[2.5]" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Bottom 3-column Metadata Row (Joined On | Tenure | Role) */}
          <div className="mt-3.5 pt-3 border-t border-rose-100/70 grid grid-cols-3 gap-2">
            {/* 1. Joined On */}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-[#E30613] shrink-0">
                <Calendar size={15} />
              </div>
              <div className="min-w-0">
                <span className="text-[9px] font-bold text-slate-400 block leading-none truncate">Joined On</span>
                <span className="text-[11.5px] font-black text-[#0F172A] block leading-tight mt-0.5 font-mono truncate">
                  {formatCardDate(targetStaff.doj || '2025-01-01', '01 Jan 2025')}
                </span>
              </div>
            </div>

            {/* 2. Tenure */}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-[#E30613] shrink-0">
                <Clock size={15} />
              </div>
              <div className="min-w-0">
                <span className="text-[9px] font-bold text-slate-400 block leading-none truncate">Tenure</span>
                <span className="text-[11.5px] font-black text-[#0F172A] block leading-tight mt-0.5 truncate">
                  {calculateTenure(targetStaff.doj || '2025-01-01')}
                </span>
              </div>
            </div>

            {/* 3. Role */}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-[#E30613] shrink-0">
                <Target size={15} />
              </div>
              <div className="min-w-0">
                <span className="text-[9px] font-bold text-slate-400 block leading-none truncate">Role</span>
                <span className="text-[11.5px] font-black text-[#0F172A] block leading-tight mt-0.5 truncate">
                  {targetStaff.role === 'admin' ? 'Manager' : (targetStaff.designation?.split(' ')[1] || 'Technician')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 2. EXACT 4 NAVIGATION TABS                                */}
        {/* ========================================================= */}
        <div className="grid grid-cols-4 gap-1.5 p-1 bg-white/60 backdrop-blur-md rounded-2xl border border-rose-100/70 shadow-2xs">
          {/* Tab 1: Performance */}
          <button
            type="button"
            onClick={() => setActiveTab('performance')}
            className={`py-2 px-1 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'performance'
                ? 'bg-[#E30613] text-white shadow-md'
                : 'text-slate-700 hover:text-[#E30613]'
            }`}
          >
            <BarChart2 size={13} strokeWidth={2.5} />
            <span>Performance</span>
          </button>

          {/* Tab 2: Attendance */}
          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className={`py-2 px-1 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'attendance'
                ? 'bg-[#E30613] text-white shadow-md'
                : 'text-slate-700 hover:text-[#E30613]'
            }`}
          >
            <Calendar size={13} strokeWidth={2.5} />
            <span>Attendance</span>
          </button>

          {/* Tab 3: Targets */}
          <button
            type="button"
            onClick={() => setActiveTab('targets')}
            className={`py-2 px-1 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'targets'
                ? 'bg-[#E30613] text-white shadow-md'
                : 'text-slate-700 hover:text-[#E30613]'
            }`}
          >
            <Target size={13} strokeWidth={2.5} />
            <span>Targets</span>
          </button>

          {/* Tab 4: Activity */}
          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={`py-2 px-1 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'activity'
                ? 'bg-[#E30613] text-white shadow-md'
                : 'text-slate-700 hover:text-[#E30613]'
            }`}
          >
            <List size={13} strokeWidth={2.5} />
            <span>Activity</span>
          </button>
        </div>

        {/* ========================================================= */}
        {/* TAB 1: MAIN PERFORMANCE DASHBOARD (EXACT REFERENCE UI)    */}
        {/* ========================================================= */}
        {activeTab === 'performance' && (
          <div className="space-y-3">
            {/* 3. THIS MONTH PERFORMANCE CARD                            */}
            <div className="bg-white/95 backdrop-blur-xl border border-white/95 rounded-[26px] p-3.5 shadow-[0_8px_24px_rgba(255,182,193,0.3)] space-y-3">
              {/* Header: Title + Month Selector */}
              <div className="flex items-center justify-between relative z-30">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-lg bg-rose-50 text-[#E30613] flex items-center justify-center">
                    <Calendar size={13} />
                  </div>
                  <h3 className="text-[13px] font-black text-[#0F172A] tracking-tight">
                    This Month Performance ({selectedMonth})
                  </h3>
                </div>

                {/* Month Dropdown Button */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsMonthDropdownOpen(!isMonthDropdownOpen)}
                    className="px-2.5 py-1 rounded-xl bg-white border border-slate-200/90 text-slate-700 font-sans text-[10.5px] font-bold flex items-center justify-between gap-1 shadow-2xs cursor-pointer active:scale-95 transition-all"
                  >
                    <span>{selectedMonth}</span>
                    <ChevronDown size={11} className={`text-slate-400 transition-transform ${isMonthDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>

                  <AnimatePresence>
                    {isMonthDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setIsMonthDropdownOpen(false)}
                        />
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95, y: -6 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95, y: -6 }}
                          transition={{ duration: 0.15, ease: 'easeOut' }}
                          className="absolute right-0 top-8 z-50 w-36 bg-white/98 backdrop-blur-2xl border border-rose-200/90 rounded-2xl p-1.5 shadow-xl space-y-0.5 max-h-56 overflow-y-auto"
                        >
                          {availableMonthsList.map((m) => {
                            const isSelected = m.label === selectedMonth || m.id === selectedMonth;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setSelectedMonth(m.label);
                                  setIsMonthDropdownOpen(false);
                                }}
                                className={`w-full px-2.5 py-1.5 rounded-xl text-left text-[11px] font-bold flex items-center justify-between cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-rose-50 text-[#E30613] font-black'
                                    : 'text-slate-700 hover:bg-rose-50/50'
                                }`}
                              >
                                <span>{m.label}</span>
                                {isSelected && <Check size={12} className="text-[#E30613] stroke-[3]" />}
                              </button>
                            );
                          })}
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* 4-Metric Grid (Star Total Points | Wrench Total Services | Cart Total Sales | Target Achieved) */}
              <div className="grid grid-cols-4 gap-1.5">
                {/* 1. Total Points */}
                <div className="rounded-2xl p-2 py-2 bg-[#FFF9E6] border border-[#FEF08A] flex items-center gap-1.5 shadow-2xs">
                  <div className="w-6 h-6 rounded-lg bg-amber-100 flex items-center justify-center text-amber-500 shrink-0">
                    <Star size={13} className="fill-amber-400 text-amber-500" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[13px] font-black text-[#0F172A] font-mono leading-none block truncate">
                      {totalPoints} Pts
                    </span>
                    <span className="text-[8px] font-bold text-slate-500 leading-none block mt-0.5 truncate">
                      Total Points
                    </span>
                  </div>
                </div>

                {/* 2. Total Services */}
                <div className="rounded-2xl p-2 py-2 bg-[#EFF6FF] border border-[#BFDBFE] flex items-center gap-1.5 shadow-2xs">
                  <div className="w-6 h-6 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                    <Wrench size={13} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[13px] font-black text-[#0F172A] font-mono leading-none block truncate">
                      {totalServicesCount}
                    </span>
                    <span className="text-[8px] font-bold text-slate-500 leading-none block mt-0.5 truncate">
                      Total Services
                    </span>
                  </div>
                </div>

                {/* 3. Total Sales */}
                <div className="rounded-2xl p-2 py-2 bg-[#F0FDF4] border border-[#BBF7D0] flex items-center gap-1.5 shadow-2xs">
                  <div className="w-6 h-6 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                    <ShoppingCart size={13} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[13px] font-black text-[#0F172A] font-mono leading-none block truncate">
                      ₹{totalSalesAmount.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[8px] font-bold text-slate-500 leading-none block mt-0.5 truncate">
                      Total Sales
                    </span>
                  </div>
                </div>

                {/* 4. Target Achieved */}
                <div className="rounded-2xl p-2 py-2 bg-[#FAF5FF] border border-[#E9D5FF] flex items-center gap-1.5 shadow-2xs">
                  <div className="w-6 h-6 rounded-lg bg-purple-100 flex items-center justify-center text-purple-600 shrink-0">
                    <Target size={13} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[13px] font-black text-[#0F172A] font-mono leading-none block truncate">
                      {rawTargetPercent}%
                    </span>
                    <span className="text-[8px] font-bold text-slate-500 leading-none block mt-0.5 truncate">
                      Target Achieved
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* ======================================================= */}
            {/* 4. PERFORMANCE ANALYTICS: TREND (LEFT) & TARGET (RIGHT) */}
            {/* ======================================================= */}
            <div className="grid grid-cols-2 gap-2.5">
              
              {/* Left Card: Live Dynamic Performance Trend Line Chart */}
              <div className="bg-white/95 backdrop-blur-xl border border-white/95 rounded-[26px] p-3 shadow-[0_8px_24px_rgba(255,182,193,0.28)] flex flex-col justify-between">
                <div className="flex items-center gap-1.5 mb-2">
                  <Trophy size={14} className="text-[#E30613]" />
                  <h4 className="text-[12px] font-black text-[#0F172A] tracking-tight">
                    Performance Trend
                  </h4>
                </div>

                {/* SVG Line Chart with Dynamic Gradient, Flowing Curve & Interactive Floating Tooltip */}
                {(() => {
                  const activeIdx = Math.min(5, Math.max(0, selectedTrendIdx));
                  const activePt = performanceTrendChart.months[activeIdx] || performanceTrendChart.months[5];
                  const tooltipLeftPct = Math.min(82, Math.max(18, (activePt.x / 170) * 100));
                  const tooltipTopPx = Math.max(0, (activePt.y / 100) * 112 - 14);

                  return (
                    <div className="relative w-full pt-4 pb-1">
                      {/* Dynamic Floating Tooltip positioned above active point */}
                      <motion.div
                        key={`tip-${targetStaff.id}-${targetYM}-${activeIdx}-${activePt.points}`}
                        initial={{ opacity: 0, y: 4, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.25 }}
                        style={{
                          left: `${tooltipLeftPct}%`,
                          top: `${tooltipTopPx}px`,
                          transform: 'translateX(-50%)'
                        }}
                        className="absolute z-20 flex flex-col items-center pointer-events-none"
                      >
                        <div className="bg-[#E30613] text-white text-[8.5px] font-black font-mono px-1.5 py-0.5 rounded shadow-sm whitespace-nowrap">
                          {activePt.points} Pts
                        </div>
                        <div className="w-0 h-0 border-l-[3.5px] border-l-transparent border-r-[3.5px] border-r-transparent border-t-[4px] border-t-[#E30613] -mt-0.5" />
                      </motion.div>

                      <svg viewBox="0 0 170 100" className="w-full h-28 overflow-visible">
                        <defs>
                          <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#E30613" stopOpacity="0.32" />
                            <stop offset="100%" stopColor="#E30613" stopOpacity="0.0" />
                          </linearGradient>
                        </defs>

                        {/* Y-Axis Horizontal Grid Lines */}
                        {performanceTrendChart.ticks.map((tickVal, i) => {
                          const yPos =
                            performanceTrendChart.yTop +
                            (i / 6) * (performanceTrendChart.yBase - performanceTrendChart.yTop);
                          return (
                            <g key={tickVal + '-' + i}>
                              {i < 6 && (
                                <line
                                  x1="22"
                                  y1={yPos}
                                  x2="165"
                                  y2={yPos}
                                  stroke="#F1F5F9"
                                  strokeWidth="1"
                                />
                              )}
                              <text
                                x="19"
                                y={yPos + 2.2}
                                textAnchor="end"
                                fontSize="6.2"
                                fill="#94A3B8"
                                fontWeight="bold"
                              >
                                {tickVal}
                              </text>
                            </g>
                          );
                        })}

                        {/* Animated Area Gradient under curve */}
                        <motion.path
                          key={`area-${targetStaff.id}-${targetYM}-${performanceTrendChart.areaPath}`}
                          d={performanceTrendChart.areaPath}
                          fill="url(#trendGrad)"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ duration: 0.6, ease: 'easeOut' }}
                        />

                        {/* Animated Flowing Curved Red Line */}
                        <motion.path
                          key={`line-${targetStaff.id}-${targetYM}-${performanceTrendChart.linePath}`}
                          d={performanceTrendChart.linePath}
                          fill="none"
                          stroke="#E30613"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          initial={{ pathLength: 0, opacity: 0.35 }}
                          animate={{ pathLength: 1, opacity: 1 }}
                          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                        />

                        {/* Live Data Points on curve (tap any point to inspect) */}
                        {performanceTrendChart.months.map((pt, idx) => {
                          const isSelected = idx === activeIdx;
                          return (
                            <g
                              key={pt.ym}
                              onClick={() => setSelectedTrendIdx(idx)}
                              className="cursor-pointer"
                            >
                              <circle cx={pt.x} cy={pt.y} r="7" fill="transparent" />
                              {isSelected && (
                                <motion.circle
                                  cx={pt.x}
                                  cy={pt.y}
                                  r="5.5"
                                  fill="#E30613"
                                  fillOpacity="0.18"
                                  initial={{ scale: 0.6 }}
                                  animate={{ scale: [1, 1.35, 1] }}
                                  transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                                />
                              )}
                              <motion.circle
                                cx={pt.x}
                                cy={pt.y}
                                r={isSelected ? 3.2 : 2.3}
                                fill="#E30613"
                                stroke="#FFFFFF"
                                strokeWidth={isSelected ? 1.8 : 1.4}
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                transition={{ delay: 0.1 + idx * 0.08, duration: 0.25 }}
                              />
                            </g>
                          );
                        })}
                      </svg>

                      {/* Dynamic X-Axis Month Labels */}
                      <div className="flex justify-between pl-5 pr-1 text-[7.5px] font-black font-mono -mt-1">
                        {performanceTrendChart.months.map((pt, idx) => (
                          <button
                            key={pt.ym}
                            type="button"
                            onClick={() => setSelectedTrendIdx(idx)}
                            className={`cursor-pointer transition-colors ${
                              idx === activeIdx ? 'text-[#E30613]' : 'text-slate-500 hover:text-slate-700'
                            }`}
                          >
                            {pt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Right Card: Live Animated Monthly Target Circular Progress */}
              <div className="bg-white/95 backdrop-blur-xl border border-white/95 rounded-[26px] p-3 shadow-[0_8px_24px_rgba(255,182,193,0.28)] flex flex-col justify-between">
                <div className="flex items-center gap-1.5 mb-1">
                  <Target size={14} className="text-[#E30613]" />
                  <h4 className="text-[12px] font-black text-[#0F172A] tracking-tight">
                    Monthly Target
                  </h4>
                </div>

                {/* Semicircular Gauge SVG with Live Flowing Progress Arc */}
                <div className="relative flex flex-col items-center justify-center my-auto pt-2">
                  <svg viewBox="0 0 140 75" className="w-32 h-20 overflow-visible">
                    <defs>
                      <linearGradient id="targetGaugeGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor={rawTargetPercent >= 100 ? '#10B981' : '#FF1E56'} />
                        <stop offset="100%" stopColor={rawTargetPercent >= 100 ? '#16A34A' : '#E30613'} />
                      </linearGradient>
                    </defs>
                    {/* Background Semi-circle Track */}
                    <path
                      d="M 18 68 A 52 52 0 0 1 122 68"
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth="13"
                      strokeLinecap="round"
                    />
                    {/* Animated Progress Semi-circle Arc */}
                    <motion.path
                      key={`gauge-${targetStaff.id}-${targetYM}-${targetAchievedPercent}`}
                      d="M 18 68 A 52 52 0 0 1 122 68"
                      fill="none"
                      stroke="url(#targetGaugeGrad)"
                      strokeWidth="13"
                      strokeLinecap="round"
                      strokeDasharray={163.36}
                      initial={{ strokeDashoffset: 163.36 }}
                      animate={{ strokeDashoffset: 163.36 * (1 - targetAchievedPercent / 100) }}
                      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </svg>

                  {/* Centered Percentage & Label */}
                  <div className="absolute bottom-1 flex flex-col items-center justify-center leading-none">
                    <span className="text-[20px] font-black text-[#0F172A] font-mono">
                      {rawTargetPercent}%
                    </span>
                    <span className="text-[9.5px] font-bold text-slate-500 mt-0.5">
                      Achieved
                    </span>
                  </div>
                </div>

                {/* Bottom Target vs Achieved split values */}
                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-around text-center">
                  <div>
                    <span className="text-[8.5px] font-bold text-slate-400 block leading-none">Target</span>
                    <span className="text-[11px] font-black text-[#0F172A] font-mono block mt-0.5">
                      ₹{monthlyTargetAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="w-[1px] h-6 bg-slate-200" />
                  <div>
                    <span className="text-[8.5px] font-bold text-slate-400 block leading-none">Achieved</span>
                    <span className="text-[11px] font-black text-emerald-600 font-mono block mt-0.5">
                      ₹{achievedAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

            </div>

            {/* ======================================================= */}
            {/* 5. EXACT SERVICE SUMMARY CARD (5 STATUS BADGE CARDS)    */}
            {/* ======================================================= */}
            <div className="bg-white/95 backdrop-blur-xl border border-white/95 rounded-[26px] p-3.5 shadow-[0_8px_24px_rgba(255,182,193,0.3)] space-y-2.5">
              {/* Header */}
              <div className="flex items-center gap-1.5">
                <Wrench size={14} className="text-[#E30613]" />
                <h3 className="text-[13px] font-black text-[#0F172A] tracking-tight">
                  Service Summary
                </h3>
              </div>

              {/* 5 Status Cards Grid: Delivered | Ready | Failed | Return | In-Progress */}
              <div className="grid grid-cols-5 gap-1.5">
                {/* 1. Delivered */}
                <div className="rounded-2xl p-2 py-2.5 bg-[#F0FDF4] border border-[#BBF7D0] flex flex-col items-center justify-center text-center shadow-2xs">
                  <div className="w-5 h-5 rounded-full bg-[#22C55E] text-white flex items-center justify-center text-[10px] font-black font-mono shadow-2xs mb-1">
                    D
                  </div>
                  <span className="text-[15px] font-black text-[#0F172A] font-mono leading-none">
                    {srvBreakdown.deliveredCount}
                  </span>
                  <span className="text-[9px] font-bold text-emerald-700 leading-none mt-1">
                    Delivered
                  </span>
                </div>

                {/* 2. Ready */}
                <div className="rounded-2xl p-2 py-2.5 bg-[#EFF6FF] border border-[#BFDBFE] flex flex-col items-center justify-center text-center shadow-2xs">
                  <div className="w-5 h-5 rounded-full bg-[#3B82F6] text-white flex items-center justify-center text-[10px] font-black font-mono shadow-2xs mb-1">
                    R
                  </div>
                  <span className="text-[15px] font-black text-[#0F172A] font-mono leading-none">
                    {srvBreakdown.readyCount}
                  </span>
                  <span className="text-[9px] font-bold text-blue-700 leading-none mt-1">
                    Ready
                  </span>
                </div>

                {/* 3. Failed */}
                <div className="rounded-2xl p-2 py-2.5 bg-[#FFFBEB] border border-[#FDE68A] flex flex-col items-center justify-center text-center shadow-2xs">
                  <div className="w-5 h-5 rounded-full bg-[#F59E0B] text-white flex items-center justify-center text-[10px] font-black font-mono shadow-2xs mb-1">
                    F
                  </div>
                  <span className="text-[15px] font-black text-[#0F172A] font-mono leading-none">
                    {srvBreakdown.failedCount}
                  </span>
                  <span className="text-[9px] font-bold text-amber-700 leading-none mt-1">
                    Failed
                  </span>
                </div>

                {/* 4. Return */}
                <div className="rounded-2xl p-2 py-2.5 bg-[#FAF5FF] border border-[#E9D5FF] flex flex-col items-center justify-center text-center shadow-2xs">
                  <div className="w-5 h-5 rounded-full bg-[#A855F7] text-white flex items-center justify-center text-[10px] font-black font-mono shadow-2xs mb-1">
                    P
                  </div>
                  <span className="text-[15px] font-black text-[#0F172A] font-mono leading-none">
                    {srvBreakdown.returnCount}
                  </span>
                  <span className="text-[9px] font-bold text-purple-700 leading-none mt-1">
                    Return
                  </span>
                </div>

                {/* 5. In-Progress */}
                <div className="rounded-2xl p-2 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col items-center justify-center text-center shadow-2xs">
                  <div className="w-5 h-5 rounded-full bg-[#94A3B8] text-white flex items-center justify-center text-[10px] font-black shadow-2xs mb-1">
                    <Wrench size={10} strokeWidth={2.5} />
                  </div>
                  <span className="text-[15px] font-black text-[#0F172A] font-mono leading-none">
                    {srvBreakdown.inProgressCount}
                  </span>
                  <span className="text-[9px] font-bold text-slate-600 leading-none mt-1 truncate max-w-full">
                    In-Progress
                  </span>
                </div>
              </div>
            </div>

            {/* ======================================================= */}
            {/* 6. EXACT RECENT ACTIVITY CARD (WITH VIEW ALL OPTION)    */}
            {/* ======================================================= */}
            <div className="bg-white/95 backdrop-blur-xl border border-white/95 rounded-[26px] p-3.5 shadow-[0_8px_24px_rgba(255,182,193,0.3)] space-y-2.5">
              {/* Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Clock size={14} className="text-[#E30613]" />
                  <h3 className="text-[13px] font-black text-[#0F172A] tracking-tight">
                    Recent Activity
                  </h3>
                </div>

                {/* View All Option */}
                <button
                  type="button"
                  onClick={() => setActiveTab('activity')}
                  className="px-2 py-0.5 rounded-full bg-rose-50 hover:bg-rose-100 text-[#E30613] text-[10px] font-black flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>View All</span>
                  <span className="text-[11px] leading-none">→</span>
                </button>
              </div>

              {/* Activity List Items */}
              <div className="space-y-2 pt-0.5">
                {recentActivities.length === 0 ? (
                  <div className="py-5 text-center text-[11px] font-bold text-slate-400">
                    No recent activity recorded yet
                  </div>
                ) : (
                  recentActivities.slice(0, 3).map((act, idx) => {
                    return (
                      <div
                        key={`${act.id || 'act'}-${idx}`}
                        className="flex items-center justify-between py-1.5 px-2 rounded-xl hover:bg-rose-50/50 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* Circular Icon Badge */}
                          {act.type === 'delivered' ? (
                            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                              <Check size={16} strokeWidth={3} />
                            </div>
                          ) : act.type === 'received' ? (
                            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                              <Wrench size={15} strokeWidth={2.5} />
                            </div>
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
                              <ShoppingCart size={15} strokeWidth={2.5} />
                            </div>
                          )}

                          {/* Title & Subtitle */}
                          <div className="min-w-0 text-left">
                            <h4 className="text-[12px] font-black text-[#0F172A] leading-tight truncate">
                              {act.title}
                            </h4>
                            <p className="text-[10px] font-medium text-slate-500 leading-tight truncate mt-0.5">
                              {act.subtitle}
                            </p>
                          </div>
                        </div>

                        {/* Timestamp */}
                        <span className="text-[9.5px] font-medium text-slate-400 shrink-0 ml-2">
                          {act.timeStr}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: ATTENDANCE LOGS (LIVE FROM FIRESTORE)              */}
        {/* ========================================================= */}
        {activeTab === 'attendance' && (
          <div className="bg-white/95 backdrop-blur-xl border border-white/95 rounded-[26px] p-4 shadow-[0_8px_24px_rgba(255,182,193,0.3)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Calendar size={15} className="text-[#E30613]" />
                <h3 className="text-[14px] font-black text-[#0F172A]">Attendance Summary</h3>
              </div>
              <span className="text-[11px] font-bold text-slate-500 font-mono">{selectedMonth}</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-2.5 text-center">
                <span className="text-[9px] font-bold text-emerald-800">Present Days</span>
                <span className="text-[16px] font-black text-emerald-700 font-mono block mt-0.5">
                  {staffAttendanceData.presentDays} {staffAttendanceData.presentDays === 1 ? 'Day' : 'Days'}
                </span>
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-2.5 text-center">
                <span className="text-[9px] font-bold text-amber-800">Half Day</span>
                <span className="text-[16px] font-black text-amber-700 font-mono block mt-0.5">
                  {staffAttendanceData.halfDays} {staffAttendanceData.halfDays === 1 ? 'Day' : 'Days'}
                </span>
              </div>
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-2.5 text-center">
                <span className="text-[9px] font-bold text-rose-800">Leaves</span>
                <span className="text-[16px] font-black text-rose-700 font-mono block mt-0.5">
                  {staffAttendanceData.leaveDays} {staffAttendanceData.leaveDays === 1 ? 'Day' : 'Days'}
                </span>
              </div>
            </div>

            <div className="pt-2 text-left">
              <h4 className="text-[12px] font-black text-[#0F172A] mb-1.5">Recent Daily Logs</h4>
              {staffAttendanceData.logs.length === 0 ? (
                <div className="py-6 text-center text-[11px] font-bold text-slate-400">
                  No attendance logs recorded for {selectedMonth}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {staffAttendanceData.logs.slice(0, 15).map((log, idx) => (
                    <div key={`${log.id || 'attlog'}-${idx}`} className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100 text-[11px]">
                      <div>
                        <span className="font-bold text-slate-800 block">{log.date}</span>
                        <span className="text-[9.5px] text-slate-500 font-mono">In: {log.in} • Out: {log.out}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[9.5px] ${
                          log.isLeave
                            ? 'bg-rose-100 text-rose-800'
                            : log.isHalf
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {log.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: TARGETS BREAKDOWN (LIVE ANIMATED PROGRESS BARS)     */}
        {/* ========================================================= */}
        {activeTab === 'targets' && (
          <div className="bg-white/95 backdrop-blur-xl border border-white/95 rounded-[26px] p-4 shadow-[0_8px_24px_rgba(255,182,193,0.3)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Target size={15} className="text-[#E30613]" />
                <h3 className="text-[14px] font-black text-[#0F172A]">Targets & Milestones</h3>
              </div>
              <span className="text-[11px] font-bold text-slate-500 font-mono">{selectedMonth}</span>
            </div>

            <div className="space-y-2.5">
              <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-100">
                <div className="flex justify-between text-[11px] font-bold text-slate-800 mb-1">
                  <span>Monthly Sales Target</span>
                  <span className="font-mono text-[#E30613]">₹{achievedAmount.toLocaleString('en-IN')} / ₹{monthlyTargetAmount.toLocaleString('en-IN')}</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-rose-200/80 overflow-hidden">
                  <motion.div
                    key={`rev-bar-${targetStaff.id}-${targetYM}-${targetAchievedPercent}`}
                    className={`h-full rounded-full ${rawTargetPercent >= 100 ? 'bg-emerald-500' : 'bg-gradient-to-r from-[#FF1E56] to-[#E30613]'}`}
                    initial={{ width: '0%' }}
                    animate={{ width: `${targetAchievedPercent}%` }}
                    transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
                <div className="flex justify-between text-[9.5px] font-medium text-slate-500 mt-1">
                  <span>Progress</span>
                  <span className="font-bold">{rawTargetPercent}% Completed</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-blue-50/70 border border-blue-100">
                <div className="flex justify-between text-[11px] font-bold text-slate-800 mb-1">
                  <span>Services Delivered Goal</span>
                  <span className="font-mono text-blue-700">{srvBreakdown.deliveredCount} / {servicesGoal} Devices</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-blue-200/80 overflow-hidden">
                  <motion.div
                    key={`srv-bar-${targetStaff.id}-${targetYM}-${servicesGoalPercent}`}
                    className={`h-full rounded-full ${servicesGoalPercent >= 100 ? 'bg-emerald-500' : 'bg-blue-600'}`}
                    initial={{ width: '0%' }}
                    animate={{ width: `${servicesGoalPercent}%` }}
                    transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
                <div className="flex justify-between text-[9.5px] font-medium text-slate-500 mt-1">
                  <span>Delivered Score</span>
                  <span className="font-bold">{servicesGoalPercent}% Completed</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 4: COMPLETE ACTIVITY LOG                              */}
        {/* ========================================================= */}
        {activeTab === 'activity' && (
          <div className="bg-white/95 backdrop-blur-xl border border-white/95 rounded-[26px] p-4 shadow-[0_8px_24px_rgba(255,182,193,0.3)] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <List size={15} className="text-[#E30613]" />
                <h3 className="text-[14px] font-black text-[#0F172A]">All Recent Activities</h3>
              </div>
              <span className="text-[10px] font-bold text-slate-400 font-mono">{recentActivities.length} Records</span>
            </div>

            {recentActivities.length === 0 ? (
              <div className="py-8 text-center text-[11px] font-bold text-slate-400">
                No activity recorded yet
              </div>
            ) : (
              <div className="space-y-1.5">
                {recentActivities.map((act, idx) => (
                  <div key={`${act.id || 'actall'}-${idx}`} className="flex items-center justify-between p-2 rounded-xl bg-slate-50/80 border border-slate-100 text-left">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-full bg-rose-100 text-[#E30613] flex items-center justify-center shrink-0">
                        {act.type === 'delivered' ? <Check size={14} /> : act.type === 'received' ? <Wrench size={14} /> : <ShoppingCart size={14} />}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-[11.5px] font-bold text-[#0F172A] truncate">{act.title}</h4>
                        <p className="text-[9.5px] text-slate-500 truncate">{act.subtitle}</p>
                      </div>
                    </div>
                    <span className="text-[9px] font-medium text-slate-400 shrink-0 ml-2">{act.timeStr}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>
    </motion.div>
  );
}
