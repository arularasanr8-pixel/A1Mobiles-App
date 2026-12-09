import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  Zap,
  Store,
  Users,
  Search,
  Phone,
  Settings,
  CheckCircle2,
  Package,
  XCircle,
  Wallet,
  Coins,
  CreditCard,
  BarChart3,
  PieChart,
  List,
  Clock,
  FileText,
  ChevronLeft,
  ChevronRight,
  Check,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { Transaction, UserProfile } from '../App';
import {
  useRealtimeData,
  normalizeCanonicalBranch,
  canonicalizeStaffId,
} from '../context/RealtimeDataContext';
import {
  getServiceCurrentStatus,
  getServiceReceivedDate,
  getCanonicalStaffKey,
  ServiceLifecycleStatus,
} from '../utils/serviceLifecycle';
import { SyncStatusBadge } from './SyncStatusBadge';

const logoUrl = '/logo.png';

export type ServiceReportPeriodMode = 'Daily' | 'Custom' | 'Monthly' | 'Yearly';
export type ServiceQuickFilterMode = 'Today' | 'Yesterday' | 'This Week' | 'This Month' | null;
export type ServiceDetailsTabMode = 'list' | 'staff' | 'status';
export type SixStatusBucket =
  | 'Received'
  | 'Checking'
  | 'Repairing'
  | 'Ready'
  | 'Delivered'
  | 'Failed';

interface ServiceReportsPageProps {
  onBack: () => void;
  transactions?: Transaction[];
  currentUser?: UserProfile | null;
  initialBranch?: 'all' | 'main_branch' | 'branch_2' | string;
  onSelectTransaction?: (txn: Transaction) => void;
  setStatusMessage?: (msg: string | null) => void;
}

interface NormalizedServiceRecord {
  id: string;
  serviceId: string;
  isoDate: string; // YYYY-MM-DD (Intake / Received Date)
  displayDate: string; // DD MMM YYYY
  customerName: string;
  customerMobile: string;
  brandModel: string;
  amount: number; // Actual service cost (Rs.)
  advance: number; // Actual advance paid (Rs.)
  balance: number; // Outstanding balance (Rs.)
  rawStatus: ServiceLifecycleStatus;
  bucketStatus: SixStatusBucket;
  branchId: 'main_branch' | 'branch_2' | 'all';
  branchName: string;
  staffKey: string;
  staffId: string;
  staffName: string;
  rawTxn: Transaction;
}

// Helper: Extract YYYY-MM-DD from the service's received date field
function extractServiceIsoDate(t: Transaction): string {
  const received = getServiceReceivedDate(t);
  if (received && !isNaN(received.getTime())) {
    const y = received.getFullYear();
    const m = String(received.getMonth() + 1).padStart(2, '0');
    const d = String(received.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (t.receivedDate) {
    const raw = String(t.receivedDate).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  }
  if (t.date) {
    const raw = String(t.date).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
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

// Helper: Format card count (e.g. 6 -> "06", 0 -> "0", 18 -> "18")
function formatStatCount(count: number): string {
  if (count <= 0) return '0';
  if (count < 10) return `0${count}`;
  return String(count);
}

// Helper: Resolve actual service cost without hardcoded fallback
function resolveServiceCost(t: any): number {
  const price = Number(t?.price);
  if (!isNaN(price) && price > 0) return price;
  const repairCost = Number(t?.repairCost);
  if (!isNaN(repairCost) && repairCost > 0) return repairCost;
  const est = Number(t?.estimatedPrice ?? t?.estimatedCost ?? t?.amount ?? t?.totalAmount ?? 0);
  return !isNaN(est) && est > 0 ? est : 0;
}

// Helper: Resolve actual advance paid without treating service cost as payment received
function resolveServiceAdvance(t: any): number {
  const adv = Number(t?.advance ?? t?.advanceAmount ?? t?.advancePaid ?? 0);
  return !isNaN(adv) && adv > 0 ? adv : 0;
}

// Helper: Map 7 canonical ServiceLifecycleStatus into the 6 Status Summary buckets
function mapToSixStatusBucket(status: ServiceLifecycleStatus): SixStatusBucket {
  if (status === 'Return' || status === 'Failed') return 'Failed';
  if (status === 'Checking') return 'Checking';
  if (status === 'Repairing') return 'Repairing';
  if (status === 'Ready') return 'Ready';
  if (status === 'Delivered') return 'Delivered';
  return 'Received';
}

// Helper: Load /logo.png as Base64 PNG Data URL for jsPDF embedding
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

export const ServiceReportsPage: React.FC<ServiceReportsPageProps> = ({
  onBack,
  transactions: propTransactions,
  currentUser,
  initialBranch = 'all',
  onSelectTransaction,
  setStatusMessage,
}) => {
  const { allMergedTransactions, staffDirectory, branches, shopDetails } = useRealtimeData();

  // Prefer live onSnapshot-merged Firestore data, fallback to passed prop
  const sourceTransactions =
    allMergedTransactions && allMergedTransactions.length > 0
      ? allMergedTransactions
      : propTransactions || [];

  const isAdmin =
    currentUser?.role === 'admin' ||
    String(currentUser?.id || '').toLowerCase() === 'admin001' ||
    String(currentUser?.staffId || '').toLowerCase() === 'admin001' ||
    String(currentUser?.staffId || '').toLowerCase() === 'adm001';

  // Staff can only view their authorized branch data
  const userLockedBranch = useMemo(() => {
    if (isAdmin) return null;
    return normalizeCanonicalBranch(currentUser?.branch || initialBranch);
  }, [isAdmin, currentUser?.branch, initialBranch]);

  // Normalize all valid service records from Firestore with zero double-counting
  const allServiceRecords: NormalizedServiceRecord[] = useMemo(() => {
    const seenIds = new Set<string>();
    const results: NormalizedServiceRecord[] = [];

    sourceTransactions.forEach((t, idx) => {
      const rawId = String(t.id || '').trim();
      const upperId = rawId.toUpperCase();
      const srvJobId = String((t as any).serviceJobId || '').trim();
      const upperSrvId = srvJobId.toUpperCase();

      // Exclude sales, invoices, orders, and cancelled entries
      if (
        t.type === 'sale' ||
        t.isSale ||
        upperId.startsWith('INV') ||
        upperId.startsWith('ORD') ||
        upperId.startsWith('SAL')
      ) {
        return;
      }
      if (String(t.status || '').toLowerCase() === 'cancelled') {
        return;
      }

      const cat = String(t.category || '').toLowerCase();
      const type = String(t.serviceType || t.type || '').toLowerCase();
      const lowerId = rawId.toLowerCase();
      const lowerSrvId = srvJobId.toLowerCase();

      const isService =
        cat === 'service' ||
        cat === 'repair' ||
        type === 'service' ||
        type === 'repair' ||
        lowerId.startsWith('srv') ||
        lowerId.startsWith('ser') ||
        lowerId.startsWith('js') ||
        lowerId.startsWith('job') ||
        lowerId.startsWith('sv') ||
        lowerSrvId.startsWith('srv') ||
        lowerSrvId.startsWith('sv');

      if (!isService) return;

      // Deduplicate strictly by canonical service ID
      const canonicalServiceKey = (upperSrvId || upperId || `SRV-ROW-${idx}`).trim();
      if (seenIds.has(canonicalServiceKey)) return;
      seenIds.add(canonicalServiceKey);

      const isoDate = extractServiceIsoDate(t);
      if (!isoDate) return;

      // Branch resolution (main_branch = Koliyanur Branch, branch_2 = Valavanur Branch)
      const branchNorm = normalizeCanonicalBranch(t.branch);
      const branchId: 'main_branch' | 'branch_2' =
        branchNorm === 'branch_2' ? 'branch_2' : 'main_branch';
      const branchName = branchId === 'branch_2' ? 'Valavanur Branch' : 'Koliyanur Branch';

      // Staff attribution (same priority as ServiceTabView)
      const techCandidates = [
        t.technician,
        (t as any).assignedTechnician,
        (t as any).technicianName,
        t.deliveredBy,
        (t as any).deliveredByName,
        t.staffName,
        t.createdByName,
        (t as any).technicianId,
        t.staffId,
        (t as any).createdById,
      ];

      let staffKey = '';
      let rawStaffLabel = '';
      for (const cand of techCandidates) {
        const s = String(cand || '').trim();
        const lower = s.toLowerCase();
        if (
          !lower ||
          lower === 'auto assign' ||
          lower === 'staff' ||
          lower === 'admin' ||
          lower === 'administrator' ||
          lower === 'n/a' ||
          lower === '-'
        ) {
          continue;
        }
        if (!rawStaffLabel) rawStaffLabel = s;
        const k = getCanonicalStaffKey(s);
        if (k) {
          staffKey = k;
          break;
        }
      }

      const matchedStaff = staffDirectory.find(
        (st) =>
          (staffKey && getCanonicalStaffKey(st.name) === staffKey) ||
          (rawStaffLabel &&
            (st.staffId.toUpperCase() === canonicalizeStaffId(rawStaffLabel) ||
              st.name.toLowerCase() === rawStaffLabel.toLowerCase()))
      );

      // Branch default attribution only when no staff metadata is present
      const fallbackByBranch = branchId === 'branch_2' ? 'Arul' : 'Dhinesh';
      const fallbackStaffObj = !matchedStaff
        ? staffDirectory.find((st) => st.name.toLowerCase() === fallbackByBranch.toLowerCase())
        : undefined;

      const resolvedStaff = matchedStaff || fallbackStaffObj;
      const staffId = resolvedStaff?.staffId || canonicalizeStaffId(t.staffId) || 'STF002';
      const staffName = resolvedStaff?.name || rawStaffLabel || fallbackByBranch;
      const resolvedStaffKey =
        staffKey || getCanonicalStaffKey(staffName) || staffName.toLowerCase();

      // Format Service ID cleanly (e.g. SRV26112801)
      let serviceId = upperSrvId || upperId;
      if (!serviceId || !/^SRV/i.test(serviceId)) {
        if (/^(?:SR|SV|JS|JOB)[\-_]?(\d+)$/i.test(serviceId)) {
          serviceId = `SRV${serviceId.replace(/[^0-9]/g, '')}`;
        } else {
          const cleanDigits = isoDate.replace(/-/g, '').slice(2);
          const suffix = String((idx % 99) + 1).padStart(2, '0');
          serviceId = serviceId || `SRV${cleanDigits}${suffix}`;
        }
      }

      // Brand / Model formatting without duplication
      const brand = String(t.brand || '').trim();
      const model = String(t.model || '').trim();
      let brandModel = model;
      if (brand && model) {
        brandModel = model.toLowerCase().includes(brand.toLowerCase())
          ? model
          : `${brand} ${model}`;
      } else if (brand) {
        brandModel = brand;
      } else if (!brandModel) {
        brandModel = 'Smartphone';
      }

      // Financial values (actuals, zero double counting)
      const amount = resolveServiceCost(t);
      const advance = resolveServiceAdvance(t);
      const balance = Math.max(0, amount - advance);

      const rawStatus = getServiceCurrentStatus(t);
      const bucketStatus = mapToSixStatusBucket(rawStatus);

      const customerName = String(t.customerName || 'Walk-in Customer').trim() || 'Walk-in Customer';
      const customerMobile = String(t.customerMobile || (t as any).phone || '').trim();

      results.push({
        id: rawId || serviceId,
        serviceId,
        isoDate,
        displayDate: formatDisplayDate(isoDate),
        customerName,
        customerMobile,
        brandModel,
        amount,
        advance,
        balance,
        rawStatus,
        bucketStatus,
        branchId,
        branchName,
        staffKey: resolvedStaffKey,
        staffId,
        staffName,
        rawTxn: t,
      });
    });

    // Sort newest first by received date and createdAt
    return results.sort((a, b) => {
      if (a.isoDate !== b.isoDate) return b.isoDate.localeCompare(a.isoDate);
      const tA = a.rawTxn.createdAt ? new Date(a.rawTxn.createdAt).getTime() : 0;
      const tB = b.rawTxn.createdAt ? new Date(b.rawTxn.createdAt).getTime() : 0;
      if (tA !== tB) return tB - tA;
      return b.serviceId.localeCompare(a.serviceId);
    });
  }, [sourceTransactions, staffDirectory]);

  const todayIso = useMemo(() => new Date().toLocaleDateString('en-CA'), []);

  // Filter States
  const [periodMode, setPeriodMode] = useState<ServiceReportPeriodMode>('Daily');
  const [quickFilter, setQuickFilter] = useState<ServiceQuickFilterMode>('Today');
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
  const [detailsTab, setDetailsTab] = useState<ServiceDetailsTabMode>('list');
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Dropdown popovers
  const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [isStaffDropdownOpen, setIsStaffDropdownOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Enforce staff branch restriction
  useEffect(() => {
    if (userLockedBranch) {
      setSelectedBranchFilter(userLockedBranch);
    }
  }, [userLockedBranch]);

  // Reset pagination whenever filters or tab change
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

  // Available dates, months, years for interactive pickers
  const availableDatesList = useMemo(() => {
    const set = new Set<string>([todayIso]);
    const now = new Date();
    for (let i = 1; i <= 14; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      set.add(d.toLocaleDateString('en-CA'));
    }
    allServiceRecords.forEach((r) => {
      if (r.isoDate) set.add(r.isoDate);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allServiceRecords, todayIso]);

  const availableMonthsList = useMemo(() => {
    const set = new Set<string>([todayIso.slice(0, 7)]);
    const now = new Date();
    for (let i = 1; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    allServiceRecords.forEach((r) => {
      if (r.isoDate && r.isoDate.length >= 7) set.add(r.isoDate.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allServiceRecords, todayIso]);

  const availableYearsList = useMemo(() => {
    const currentYr = Number(todayIso.slice(0, 4));
    const set = new Set<string>([
      String(currentYr),
      String(currentYr - 1),
      String(currentYr - 2),
    ]);
    allServiceRecords.forEach((r) => {
      if (r.isoDate && r.isoDate.length >= 4) set.add(r.isoDate.slice(0, 4));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allServiceRecords, todayIso]);

  // Staff options scoped by selected branch
  const staffOptions = useMemo(() => {
    return staffDirectory.filter((st) => {
      if (selectedBranchFilter !== 'all') {
        const stBranch = normalizeCanonicalBranch(st.branch);
        if (stBranch !== selectedBranchFilter && st.role !== 'admin') return false;
      }
      return true;
    });
  }, [staffDirectory, selectedBranchFilter]);

  // Handle Quick Filter buttons
  const handleQuickFilterSelect = (qf: ServiceQuickFilterMode) => {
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
  const handlePeriodTabSelect = (mode: ServiceReportPeriodMode) => {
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

  // 1. Filter by Branch & Staff first (used for both Summary & Trend Chart)
  const branchAndStaffFilteredServices = useMemo(() => {
    return allServiceRecords.filter((r) => {
      if (selectedBranchFilter !== 'all' && r.branchId !== selectedBranchFilter) {
        return false;
      }
      if (selectedStaffFilter !== 'all') {
        const selectedKey = getCanonicalStaffKey(selectedStaffFilter);
        const matchesId = r.staffId.toUpperCase() === selectedStaffFilter.toUpperCase();
        const matchesKey = selectedKey && r.staffKey === selectedKey;
        if (!matchesId && !matchesKey) return false;
      }
      return true;
    });
  }, [allServiceRecords, selectedBranchFilter, selectedStaffFilter]);

  // 2. Filter by Active Date / Period
  const periodFilteredServices = useMemo(() => {
    return branchAndStaffFilteredServices.filter((r) => {
      if (periodMode === 'Daily') {
        return r.isoDate === selectedDate;
      }
      if (periodMode === 'Custom') {
        const start = customFromDate <= customToDate ? customFromDate : customToDate;
        const end = customFromDate <= customToDate ? customToDate : customFromDate;
        return r.isoDate >= start && r.isoDate <= end;
      }
      if (periodMode === 'Monthly') {
        return r.isoDate.startsWith(selectedMonth);
      }
      if (periodMode === 'Yearly') {
        return r.isoDate.startsWith(selectedYear);
      }
      return true;
    });
  }, [
    branchAndStaffFilteredServices,
    periodMode,
    selectedDate,
    customFromDate,
    customToDate,
    selectedMonth,
    selectedYear,
  ]);

  // 3. Compute Status Counts, Percentages & Financial Summary
  const metrics = useMemo(() => {
    let receivedCount = 0;
    let checkingCount = 0;
    let repairingCount = 0;
    let readyCount = 0;
    let deliveredCount = 0;
    let failedCount = 0;

    let serviceValue = 0;
    let advanceTotal = 0;
    let balanceTotal = 0;

    periodFilteredServices.forEach((r) => {
      if (r.bucketStatus === 'Received') receivedCount++;
      else if (r.bucketStatus === 'Checking') checkingCount++;
      else if (r.bucketStatus === 'Repairing') repairingCount++;
      else if (r.bucketStatus === 'Ready') readyCount++;
      else if (r.bucketStatus === 'Delivered') deliveredCount++;
      else if (r.bucketStatus === 'Failed') failedCount++;

      serviceValue += r.amount;
      advanceTotal += r.advance;
      balanceTotal += r.balance;
    });

    const totalServices = periodFilteredServices.length;
    const calcPct = (cnt: number) =>
      totalServices > 0 ? Number(((cnt / totalServices) * 100).toFixed(1)) : 0;

    return {
      totalServices,
      receivedCount,
      checkingCount,
      repairingCount,
      readyCount,
      deliveredCount,
      failedCount,
      receivedPct: calcPct(receivedCount),
      checkingPct: calcPct(checkingCount),
      repairingPct: calcPct(repairingCount),
      readyPct: calcPct(readyCount),
      deliveredPct: calcPct(deliveredCount),
      failedPct: calcPct(failedCount),
      serviceValue,
      advanceTotal,
      balanceTotal,
    };
  }, [periodFilteredServices]);

  // 4. Compute 7-Bar Service Trend Chart Data
  const serviceTrendData = useMemo(() => {
    const bars: Array<{ label: string; fullDate: string; value: number; isHighlight: boolean }> = [];

    if (periodMode === 'Yearly') {
      const yr = Number(selectedYear) || new Date().getFullYear();
      const currentYr = new Date().getFullYear();
      const endMonth = yr === currentYr ? Math.max(6, new Date().getMonth()) : 11;
      const startMonth = Math.max(0, endMonth - 6);

      for (let m = startMonth; m <= endMonth; m++) {
        const ym = `${yr}-${String(m + 1).padStart(2, '0')}`;
        const label = new Date(yr, m, 1).toLocaleDateString('en-US', { month: 'short' });
        const count = branchAndStaffFilteredServices.filter((r) =>
          r.isoDate.startsWith(ym)
        ).length;
        bars.push({
          label,
          fullDate: ym,
          value: count,
          isHighlight: false,
        });
      }
    } else {
      let anchorIso = selectedDate || todayIso;
      if (periodMode === 'Custom') {
        anchorIso = customToDate || todayIso;
      } else if (periodMode === 'Monthly') {
        if (selectedMonth === todayIso.slice(0, 7)) {
          anchorIso = todayIso;
        } else {
          const monthRecords = branchAndStaffFilteredServices.filter((r) =>
            r.isoDate.startsWith(selectedMonth)
          );
          if (monthRecords.length > 0) {
            anchorIso = monthRecords[0].isoDate;
          } else {
            const [y, m] = selectedMonth.split('-').map(Number);
            const lastDay = new Date(y, m, 0).getDate();
            anchorIso = `${selectedMonth}-${String(lastDay).padStart(2, '0')}`;
          }
        }
      }

      const [ay, am, ad] = anchorIso.split('-').map(Number);
      const anchorDate = new Date(ay, (am || 1) - 1, ad || 1);

      for (let offset = 6; offset >= 0; offset--) {
        const d = new Date(anchorDate);
        d.setDate(anchorDate.getDate() - offset);
        const iso = d.toLocaleDateString('en-CA');
        const count = branchAndStaffFilteredServices.filter((r) => r.isoDate === iso).length;
        bars.push({
          label: formatShortDayMonth(iso),
          fullDate: iso,
          value: count,
          isHighlight: offset === 0,
        });
      }
    }

    const maxVal = Math.max(...bars.map((b) => b.value), 0);
    if (maxVal > 0) {
      const lastBar = bars[bars.length - 1];
      if (lastBar && lastBar.value === 0) {
        const maxIdx = bars.findIndex((b) => b.value === maxVal);
        bars.forEach((b, idx) => {
          b.isHighlight = idx === maxIdx;
        });
      }
    }

    // Clean Y-Axis scale in 6 steps (e.g., 0, 5, 10, 15, 20, 25, 30)
    const step = maxVal > 0 ? Math.max(1, Math.ceil(maxVal / 6 / 5) * 5 || Math.ceil(maxVal / 6)) : 5;
    const yMax = step * 6;
    const yTicks = [yMax, step * 5, step * 4, step * 3, step * 2, step, 0].map((v) =>
      String(v)
    );

    return { bars, yMax, yTicks };
  }, [
    periodMode,
    selectedDate,
    customToDate,
    selectedMonth,
    selectedYear,
    todayIso,
    branchAndStaffFilteredServices,
  ]);

  // 5. SVG Donut Chart Segments for Status Share
  const donutSegments = useMemo(() => {
    const radius = 40;
    const circumference = 2 * Math.PI * radius;
    const total = metrics.totalServices;

    if (total <= 0) {
      return {
        radius,
        circumference,
        arcs: [] as Array<{ color: string; strokeDasharray: string; strokeDashoffset: number }>,
      };
    }

    const slices = [
      { key: 'Received', count: metrics.receivedCount, color: '#2563EB' }, // Blue
      { key: 'Checking', count: metrics.checkingCount, color: '#FACC15' }, // Yellow
      { key: 'Repairing', count: metrics.repairingCount, color: '#F97316' }, // Orange
      { key: 'Ready', count: metrics.readyCount, color: '#22C55E' }, // Green
      { key: 'Delivered', count: metrics.deliveredCount, color: '#9333EA' }, // Purple
      { key: 'Failed', count: metrics.failedCount, color: '#F43F5E' }, // Rose/Red
    ].filter((s) => s.count > 0);

    let accumulated = 0;
    const arcs = slices.map((slice) => {
      const fraction = slice.count / total;
      const arcLength = fraction * circumference;
      const dashArray = `${arcLength} ${circumference - arcLength}`;
      const dashOffset = -accumulated * circumference;
      accumulated += fraction;
      return {
        color: slice.color,
        strokeDasharray: dashArray,
        strokeDashoffset: dashOffset,
      };
    });

    return { radius, circumference, arcs };
  }, [metrics]);

  // 6. Staff-Wise Aggregation (for "Staff Wise" Tab & Excel)
  const staffWiseRows = useMemo(() => {
    const map = new Map<
      string,
      {
        staffId: string;
        staffName: string;
        branchName: string;
        totalServices: number;
        deliveredCount: number;
        pendingCount: number;
        failedCount: number;
        serviceValue: number;
        advance: number;
        balance: number;
      }
    >();

    periodFilteredServices.forEach((r) => {
      const key = r.staffKey || r.staffName.toLowerCase();
      const existing = map.get(key) || {
        staffId: r.staffId,
        staffName: r.staffName,
        branchName: r.branchName.replace(' Branch', ''),
        totalServices: 0,
        deliveredCount: 0,
        pendingCount: 0,
        failedCount: 0,
        serviceValue: 0,
        advance: 0,
        balance: 0,
      };

      existing.totalServices += 1;
      if (r.bucketStatus === 'Delivered') existing.deliveredCount += 1;
      else if (r.bucketStatus === 'Failed') existing.failedCount += 1;
      else existing.pendingCount += 1;

      existing.serviceValue += r.amount;
      existing.advance += r.advance;
      existing.balance += r.balance;
      map.set(key, existing);
    });

    return Array.from(map.values()).sort(
      (a, b) => b.totalServices - a.totalServices || b.serviceValue - a.serviceValue
    );
  }, [periodFilteredServices]);

  // 7. Status-Wise Aggregation (for "Status Wise" Tab & Excel)
  const statusWiseRows = useMemo(() => {
    const buckets: SixStatusBucket[] = [
      'Received',
      'Checking',
      'Repairing',
      'Ready',
      'Delivered',
      'Failed',
    ];

    return buckets.map((status) => {
      const matched = periodFilteredServices.filter((r) => r.bucketStatus === status);
      const count = matched.length;
      const pct =
        metrics.totalServices > 0
          ? Number(((count / metrics.totalServices) * 100).toFixed(1))
          : 0;
      const serviceValue = matched.reduce((s, r) => s + r.amount, 0);
      const advance = matched.reduce((s, r) => s + r.advance, 0);
      const balance = matched.reduce((s, r) => s + r.balance, 0);

      return {
        status,
        count,
        sharePct: pct,
        serviceValue,
        advance,
        balance,
      };
    });
  }, [periodFilteredServices, metrics.totalServices]);

  // Pagination (8 rows per page)
  const PAGE_SIZE = 8;
  const totalRowsCount =
    detailsTab === 'list'
      ? periodFilteredServices.length
      : detailsTab === 'staff'
      ? staffWiseRows.length
      : statusWiseRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRowsCount / PAGE_SIZE));

  const paginatedServiceList = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return periodFilteredServices.slice(start, start + PAGE_SIZE);
  }, [periodFilteredServices, currentPage]);

  const paginatedStaffRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return staffWiseRows.slice(start, start + PAGE_SIZE);
  }, [staffWiseRows, currentPage]);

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
      return `${shopDetails.shopName || 'A1 MOBILES'} • All Branches (Koliyanur & Valavanur)`;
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
    const found = staffDirectory.find(
      (s) => s.staffId.toUpperCase() === selectedStaffFilter.toUpperCase()
    );
    return found ? found.name : selectedStaffFilter;
  }, [selectedStaffFilter, staffDirectory]);

  const handleGenerateReport = () => {
    setIsGenerating(true);
    setCurrentPage(1);
    setTimeout(() => {
      setIsGenerating(false);
      setStatusMessage?.(`Service Report updated for ${activePeriodLabel}`);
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
          // ignore image render issue
        }
      }

      const textStartX = logoDataUrl ? 40 : 14;
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.text(shopDetails.shopName || 'A1 MOBILES', textStartX, 14);

      doc.setFontSize(11.5);
      doc.text('OFFICIAL SERVICE PERFORMANCE REPORT', textStartX, 21.5);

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
        `Staff Filter: ${selectedStaffLabel}    |    Total Services: ${metrics.totalServices}    |    Period: ${activePeriodLabel}`,
        18,
        53.5
      );

      // Service Status Summary (6 Boxes)
      const statusBoxes = [
        { label: 'Received', val: metrics.receivedCount, pct: metrics.receivedPct },
        { label: 'Checking', val: metrics.checkingCount, pct: metrics.checkingPct },
        { label: 'Repairing', val: metrics.repairingCount, pct: metrics.repairingPct },
        { label: 'Ready', val: metrics.readyCount, pct: metrics.readyPct },
        { label: 'Delivered', val: metrics.deliveredCount, pct: metrics.deliveredPct },
        { label: 'Failed', val: metrics.failedCount, pct: metrics.failedPct },
      ];
      const sBoxW = (pageWidth - 28 - 10) / 6;
      statusBoxes.forEach((sb, idx) => {
        const x = 14 + idx * (sBoxW + 2);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, 61, sBoxW, 17, 2, 2, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(sb.label, x + 2.5, 66.5);
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(String(sb.val), x + 2.5, 73);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(185, 8, 30);
        doc.text(`${sb.pct}%`, x + sBoxW - 9, 73);
      });

      // Financial Summary Row (3 Boxes)
      const finBoxes = [
        { label: 'Service Value', value: `Rs. ${metrics.serviceValue.toLocaleString('en-IN')}` },
        { label: 'Advance Paid', value: `Rs. ${metrics.advanceTotal.toLocaleString('en-IN')}` },
        { label: 'Balance Due', value: `Rs. ${metrics.balanceTotal.toLocaleString('en-IN')}` },
      ];
      const fBoxW = (pageWidth - 28 - 6) / 3;
      finBoxes.forEach((fb, idx) => {
        const x = 14 + idx * (fBoxW + 3);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, 82, fBoxW, 16, 2, 2, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(fb.label, x + 4, 88);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(idx === 2 ? 185 : 15, idx === 2 ? 8 : 23, idx === 2 ? 30 : 42);
        doc.text(fb.value, x + 4, 94.5);
      });

      // Complete Service Transactions Table
      let yPos = 104;
      const drawTableHeader = (y: number) => {
        doc.setFillColor(185, 8, 30);
        doc.rect(14, y, pageWidth - 28, 8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.text('Service ID', 16, y + 5.3);
        doc.text('Date', 42, y + 5.3);
        doc.text('Customer', 64, y + 5.3);
        doc.text('Brand / Model', 94, y + 5.3);
        doc.text('Amount', 131, y + 5.3);
        doc.text('Advance', 150, y + 5.3);
        doc.text('Balance', 168, y + 5.3);
        doc.text('Status', 185, y + 5.3);
      };

      drawTableHeader(yPos);
      yPos += 8;

      if (periodFilteredServices.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        doc.text('No service records found for the selected filter criteria.', 16, yPos + 8);
        yPos += 16;
      } else {
        periodFilteredServices.forEach((row, index) => {
          if (yPos > pageHeight - 28) {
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
          doc.setFontSize(7.4);
          doc.text(row.serviceId.slice(0, 14), 16, yPos + 4.8);

          doc.setFont('helvetica', 'normal');
          doc.text(row.displayDate, 42, yPos + 4.8);
          doc.text(row.customerName.slice(0, 16), 64, yPos + 4.8);
          doc.text(row.brandModel.slice(0, 20), 94, yPos + 4.8);

          doc.setFont('helvetica', 'bold');
          doc.text(`Rs.${row.amount.toLocaleString('en-IN')}`, 131, yPos + 4.8);
          doc.text(`Rs.${row.advance.toLocaleString('en-IN')}`, 150, yPos + 4.8);
          doc.text(`Rs.${row.balance.toLocaleString('en-IN')}`, 168, yPos + 4.8);
          doc.text(row.rawStatus, 185, yPos + 4.8);

          yPos += 7.2;
        });
      }

      // Grand Totals Footer Bar
      if (yPos > pageHeight - 24) {
        doc.addPage();
        yPos = 20;
      }
      doc.setFillColor(254, 226, 226);
      doc.rect(14, yPos + 2, pageWidth - 28, 9, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(185, 8, 30);
      doc.text(`TOTAL (${metrics.totalServices} Services)`, 16, yPos + 7.8);
      doc.text(`Rs.${metrics.serviceValue.toLocaleString('en-IN')}`, 131, yPos + 7.8);
      doc.text(`Rs.${metrics.advanceTotal.toLocaleString('en-IN')}`, 150, yPos + 7.8);
      doc.text(`Rs.${metrics.balanceTotal.toLocaleString('en-IN')}`, 168, yPos + 7.8);

      // Page Numbers
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(
          `A1 MOBILES Service Report • Page ${i} of ${pageCount}`,
          pageWidth / 2,
          pageHeight - 8,
          { align: 'center' }
        );
      }

      const cleanSlug = activePeriodLabel.replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`A1_Mobiles_Service_Report_${cleanSlug}.pdf`);
      setStatusMessage?.('Service Report PDF downloaded successfully');
    } catch (err) {
      console.error('Failed to generate Service PDF:', err);
      setStatusMessage?.('Could not generate Service PDF report');
    }
  };

  // =========================================================
  // EXPORT 2: DOWNLOAD MULTI-SHEET EXCEL (5 REQUIRED SHEETS)
  // =========================================================
  const handleDownloadExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: Service Summary
      const summarySheetData = [
        ['A1 MOBILES - SERVICE PERFORMANCE REPORT'],
        ['Report Period Mode', periodMode],
        ['Selected Period', activePeriodLabel],
        ['Branch Filter', selectedBranchLabel],
        ['Staff Filter', selectedStaffLabel],
        ['Generated At', new Date().toLocaleString('en-IN')],
        [],
        ['Status Metric', 'Count', 'Share (%)'],
        ['Total Services', metrics.totalServices, '100%'],
        ['Received', metrics.receivedCount, `${metrics.receivedPct}%`],
        ['Checking', metrics.checkingCount, `${metrics.checkingPct}%`],
        ['Repairing', metrics.repairingCount, `${metrics.repairingPct}%`],
        ['Ready', metrics.readyCount, `${metrics.readyPct}%`],
        ['Delivered', metrics.deliveredCount, `${metrics.deliveredPct}%`],
        ['Failed', metrics.failedCount, `${metrics.failedPct}%`],
      ];
      const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetData);
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Service Summary');

      // Sheet 2: Financial Summary
      const financialSheetData = [
        ['Service Financial Summary', 'Amount (INR)'],
        ['Total Service Value', metrics.serviceValue],
        ['Total Advance Received', metrics.advanceTotal],
        ['Total Outstanding Balance', metrics.balanceTotal],
        ['Total Services Count', metrics.totalServices],
        [
          'Average Service Value (INR)',
          metrics.totalServices > 0 ? Math.round(metrics.serviceValue / metrics.totalServices) : 0,
        ],
      ];
      const wsFinancial = XLSX.utils.aoa_to_sheet(financialSheetData);
      XLSX.utils.book_append_sheet(wb, wsFinancial, 'Financial Summary');

      // Sheet 3: Service Transactions (ALL matching records)
      const txnHeaders = [
        'Service ID',
        'Received Date',
        'Customer Name',
        'Customer Mobile',
        'Brand / Model',
        'Service Value (INR)',
        'Advance Paid (INR)',
        'Balance Due (INR)',
        'Current Status',
        'Technician / Staff',
        'Branch',
      ];
      const txnRows = periodFilteredServices.map((r) => [
        r.serviceId,
        r.displayDate,
        r.customerName,
        r.customerMobile || '-',
        r.brandModel,
        r.amount,
        r.advance,
        r.balance,
        r.rawStatus,
        r.staffName,
        r.branchName,
      ]);
      const wsTxns = XLSX.utils.aoa_to_sheet([txnHeaders, ...txnRows]);
      XLSX.utils.book_append_sheet(wb, wsTxns, 'Service Transactions');

      // Sheet 4: Staff Wise
      const staffHeaders = [
        'Staff ID',
        'Staff Name',
        'Branch',
        'Total Services',
        'Delivered',
        'Pending / Active',
        'Failed / Return',
        'Service Value (INR)',
        'Advance (INR)',
        'Balance (INR)',
      ];
      const staffRowsData = staffWiseRows.map((s) => [
        s.staffId,
        s.staffName,
        s.branchName,
        s.totalServices,
        s.deliveredCount,
        s.pendingCount,
        s.failedCount,
        s.serviceValue,
        s.advance,
        s.balance,
      ]);
      const wsStaff = XLSX.utils.aoa_to_sheet([staffHeaders, ...staffRowsData]);
      XLSX.utils.book_append_sheet(wb, wsStaff, 'Staff Wise');

      // Sheet 5: Status Wise
      const statusHeaders = [
        'Status',
        'Services Count',
        'Share (%)',
        'Service Value (INR)',
        'Advance (INR)',
        'Balance (INR)',
      ];
      const statusRowsData = statusWiseRows.map((st) => [
        st.status,
        st.count,
        `${st.sharePct}%`,
        st.serviceValue,
        st.advance,
        st.balance,
      ]);
      const wsStatus = XLSX.utils.aoa_to_sheet([statusHeaders, ...statusRowsData]);
      XLSX.utils.book_append_sheet(wb, wsStatus, 'Status Wise');

      const cleanSlug = activePeriodLabel.replace(/[^a-zA-Z0-9]/g, '_');
      XLSX.writeFile(wb, `A1_Mobiles_Service_Report_${cleanSlug}.xlsx`);
      setStatusMessage?.('Service Report Excel (.xlsx) downloaded successfully');
    } catch (err) {
      console.error('Failed to generate Service Excel:', err);
      setStatusMessage?.('Could not generate Service Excel report');
    }
  };

  // Color-coded status pill matching reference image
  const renderStatusPill = (status: ServiceLifecycleStatus) => {
    if (status === 'Delivered') {
      return (
        <span className="inline-flex items-center justify-center min-w-[54px] px-1.5 py-0.5 rounded-full bg-[#22C55E] text-white text-[8.5px] font-extrabold shadow-2xs">
          Delivered
        </span>
      );
    }
    if (status === 'Ready') {
      return (
        <span className="inline-flex items-center justify-center min-w-[54px] px-1.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[8.5px] font-extrabold shadow-2xs">
          Ready
        </span>
      );
    }
    if (status === 'Repairing') {
      return (
        <span className="inline-flex items-center justify-center min-w-[54px] px-1.5 py-0.5 rounded-full bg-[#FFEDD5] text-[#C2410C] text-[8.5px] font-extrabold shadow-2xs">
          Repairing
        </span>
      );
    }
    if (status === 'Checking') {
      return (
        <span className="inline-flex items-center justify-center min-w-[54px] px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[8.5px] font-extrabold shadow-2xs">
          Checking
        </span>
      );
    }
    if (status === 'Failed' || status === 'Return') {
      return (
        <span className="inline-flex items-center justify-center min-w-[54px] px-1.5 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] text-[8.5px] font-extrabold shadow-2xs">
          {status}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center min-w-[54px] px-1.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-[8.5px] font-extrabold shadow-2xs">
        Received
      </span>
    );
  };

  return (
    <div
      id="service-reports-page-root"
      className="w-full min-h-screen bg-gradient-to-b from-[#FFEAF1] via-[#FFF2F6] to-[#FCEBF1] text-[#0F172A] select-none flex flex-col relative font-sans overflow-x-hidden"
    >
      {/* MAIN MOBILE CONTAINER */}
      <div className="w-full max-w-[430px] mx-auto pb-28 relative">
        {/* ========================================================= */}
        {/* 1. HEADER BANNER (EXACT REFERENCE REPLICA)                */}
        {/* ========================================================= */}
        <header
          id="service-reports-header"
          className="relative w-full h-[112px] bg-gradient-to-r from-[#D31027] via-[#E30613] to-[#F43F6E] overflow-hidden select-none"
        >
          <svg
            viewBox="0 0 430 112"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <linearGradient id="srvReportsWaveLeft" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <stop offset="58%" stopColor="#FFD6E2" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#FF9BB8" stopOpacity="0.50" />
              </linearGradient>
              <linearGradient id="srvReportsWaveMid" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#FF85A9" stopOpacity="0.05" />
              </linearGradient>
            </defs>
            <path
              d="M0,0 L158,0 C145,45 130,78 112,112 L0,112 Z"
              fill="url(#srvReportsWaveLeft)"
            />
            <path
              d="M128,0 L235,0 C205,36 185,78 160,112 L96,112 C112,78 130,38 128,0 Z"
              fill="url(#srvReportsWaveMid)"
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
                title="Back to Service Dashboard"
                aria-label="Back to Service Dashboard"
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
                <h1 className="text-[20px] font-black text-white tracking-tight leading-none drop-shadow-[0_1px_4px_rgba(153,0,20,0.35)] truncate">
                  Service Reports
                </h1>
                <p className="text-[10.5px] font-medium text-white/95 mt-1 leading-tight tracking-tight truncate">
                  Analyze your service performance
                </p>
              </div>
            </div>

            {/* Right Service Tools Icon (Rounded white-outlined square with crossed wrench & screwdriver) */}
            <div className="shrink-0 pl-1">
              <div className="w-[40px] h-[40px] rounded-[12px] border-[2.4px] border-white bg-white/10 backdrop-blur-xs flex items-center justify-center text-white shadow-[0_2px_8px_rgba(153,0,20,0.25)]">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="w-[24px] h-[24px]"
                  stroke="white"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                  <path d="M5 4l3 3-1 1-3-3z" fill="white" />
                  <path d="M7.5 7.5L19 19" />
                  <path d="M18 18l2 2" strokeWidth="2.8" />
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
            {(['Daily', 'Custom', 'Monthly', 'Yearly'] as ServiceReportPeriodMode[]).map(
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
          {/* 3. DATE FILTER + BRANCH & STAFF FILTER CARD               */}
          {/* --------------------------------------------------------- */}
          <div
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-full bg-white/88 border border-white rounded-[22px] p-3 shadow-[0_10px_28px_rgba(227,6,19,0.08)] space-y-2.5"
          >
            {/* Top Row: Select Date (Left) | Quick Filter (Right) */}
            <div className="grid grid-cols-12 gap-2 items-center">
              {/* Left: Select Date */}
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

                {/* Date Picker Popover */}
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
                      {staffOptions.map((st) => {
                        const isSel =
                          selectedStaffFilter.toUpperCase() === st.staffId.toUpperCase();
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
                            <span className="truncate">{st.name}</span>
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
          {/* 4. SERVICE STATUS SUMMARY (6 INDIVIDUAL GLASS CARDS 3x2)  */}
          {/* --------------------------------------------------------- */}
          <div className="grid grid-cols-3 gap-2">
            {/* 1. Received */}
            <div
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="rounded-[18px] px-2.5 py-2 bg-gradient-to-br from-[#F2F7FF] via-[#E5EFFF] to-[#D8E7FF] border border-white shadow-[0_6px_16px_rgba(37,99,235,0.08)] flex items-center gap-2 min-w-0"
            >
              <div className="w-[34px] h-[34px] rounded-full bg-[#DCEBFF] border border-white flex items-center justify-center text-[#2563EB] shrink-0 shadow-2xs">
                <Phone className="w-[17px] h-[17px]" strokeWidth={2.3} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-slate-700 leading-tight truncate">
                  Received
                </div>
                <div className="text-[17px] font-black text-[#0F172A] tracking-tight leading-none mt-0.5 tabular-nums">
                  {formatStatCount(metrics.receivedCount)}
                </div>
              </div>
            </div>

            {/* 2. Checking */}
            <div
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="rounded-[18px] px-2.5 py-2 bg-gradient-to-br from-[#FFFBEB] via-[#FEF4CF] to-[#FDEAA8]/85 border border-white shadow-[0_6px_16px_rgba(217,119,6,0.08)] flex items-center gap-2 min-w-0"
            >
              <div className="w-[34px] h-[34px] rounded-full bg-[#FEF0C0] border border-white flex items-center justify-center text-[#D97706] shrink-0 shadow-2xs">
                <Search className="w-[17px] h-[17px]" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-slate-700 leading-tight truncate">
                  Checking
                </div>
                <div className="text-[17px] font-black text-[#0F172A] tracking-tight leading-none mt-0.5 tabular-nums">
                  {formatStatCount(metrics.checkingCount)}
                </div>
              </div>
            </div>

            {/* 3. Repairing */}
            <div
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="rounded-[18px] px-2.5 py-2 bg-gradient-to-br from-[#FFF6EF] via-[#FFE9D6] to-[#FFD8BE]/85 border border-white shadow-[0_6px_16px_rgba(234,88,12,0.08)] flex items-center gap-2 min-w-0"
            >
              <div className="w-[34px] h-[34px] rounded-full bg-[#FFE2CA] border border-white flex items-center justify-center text-[#EA580C] shrink-0 shadow-2xs">
                <Settings className="w-[18px] h-[18px]" strokeWidth={2.2} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-slate-700 leading-tight truncate">
                  Repairing
                </div>
                <div className="text-[17px] font-black text-[#0F172A] tracking-tight leading-none mt-0.5 tabular-nums">
                  {formatStatCount(metrics.repairingCount)}
                </div>
              </div>
            </div>

            {/* 4. Ready */}
            <div
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="rounded-[18px] px-2.5 py-2 bg-gradient-to-br from-[#EEFCF2] via-[#DFF9E6] to-[#CEF3D6] border border-white shadow-[0_6px_16px_rgba(22,163,74,0.08)] flex items-center gap-2 min-w-0"
            >
              <div className="w-[34px] h-[34px] rounded-full bg-[#D3F5DC] border border-white flex items-center justify-center text-[#16A34A] shrink-0 shadow-2xs">
                <CheckCircle2 className="w-[18px] h-[18px]" strokeWidth={2.3} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-slate-700 leading-tight truncate">
                  Ready
                </div>
                <div className="text-[17px] font-black text-[#0F172A] tracking-tight leading-none mt-0.5 tabular-nums">
                  {formatStatCount(metrics.readyCount)}
                </div>
              </div>
            </div>

            {/* 5. Delivered */}
            <div
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="rounded-[18px] px-2.5 py-2 bg-gradient-to-br from-[#F7F1FF] via-[#EFE3FF] to-[#E3D1FF] border border-white shadow-[0_6px_16px_rgba(124,58,237,0.08)] flex items-center gap-2 min-w-0"
            >
              <div className="w-[34px] h-[34px] rounded-full bg-[#EAD9FF] border border-white flex items-center justify-center text-[#7C3AED] shrink-0 shadow-2xs">
                <Package className="w-[18px] h-[18px]" strokeWidth={2.2} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-slate-700 leading-tight truncate">
                  Delivered
                </div>
                <div className="text-[17px] font-black text-[#0F172A] tracking-tight leading-none mt-0.5 tabular-nums">
                  {formatStatCount(metrics.deliveredCount)}
                </div>
              </div>
            </div>

            {/* 6. Failed */}
            <div
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="rounded-[18px] px-2.5 py-2 bg-gradient-to-br from-[#FFF0F3] via-[#FFE2E8] to-[#FFD2DC] border border-white shadow-[0_6px_16px_rgba(225,29,72,0.08)] flex items-center gap-2 min-w-0"
            >
              <div className="w-[34px] h-[34px] rounded-full bg-[#FFD9E1] border border-white flex items-center justify-center text-[#E11D48] shrink-0 shadow-2xs">
                <XCircle className="w-[18px] h-[18px]" strokeWidth={2.3} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-slate-700 leading-tight truncate">
                  Failed
                </div>
                <div className="text-[17px] font-black text-[#0F172A] tracking-tight leading-none mt-0.5 tabular-nums">
                  {formatStatCount(metrics.failedCount)}
                </div>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 5. SERVICE FINANCIAL SUMMARY (3 CARDS IN 1 ROW)           */}
          {/* --------------------------------------------------------- */}
          <div className="grid grid-cols-3 gap-2">
            {/* Service Value */}
            <div
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="rounded-[18px] px-2.5 py-2.5 bg-gradient-to-br from-[#EFF6FF] via-[#E5EFFF] to-[#DCEBFF] border border-white shadow-[0_6px_16px_rgba(37,99,235,0.09)] flex items-center gap-2 min-w-0"
            >
              <div className="w-[30px] h-[30px] rounded-xl bg-white/80 border border-white flex items-center justify-center text-[#2563EB] shrink-0 shadow-2xs">
                <Wallet className="w-[17px] h-[17px]" strokeWidth={2.3} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9.5px] font-bold text-slate-700 leading-tight truncate">
                  Service Value
                </div>
                <div className="text-[14.5px] font-black text-[#0F172A] tracking-tight leading-none mt-1 truncate tabular-nums">
                  ₹{metrics.serviceValue.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Advance */}
            <div
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="rounded-[18px] px-2.5 py-2.5 bg-gradient-to-br from-[#EEFCF2] via-[#E0F9E6] to-[#D0F4D8] border border-white shadow-[0_6px_16px_rgba(22,163,74,0.09)] flex items-center gap-2 min-w-0"
            >
              <div className="w-[30px] h-[30px] rounded-xl bg-white/80 border border-white flex items-center justify-center text-[#16A34A] shrink-0 shadow-2xs">
                <Coins className="w-[17px] h-[17px]" strokeWidth={2.3} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9.5px] font-bold text-slate-700 leading-tight truncate">
                  Advance
                </div>
                <div className="text-[14.5px] font-black text-[#0F172A] tracking-tight leading-none mt-1 truncate tabular-nums">
                  ₹{metrics.advanceTotal.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Balance */}
            <div
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="rounded-[18px] px-2.5 py-2.5 bg-gradient-to-br from-[#FFF0F4] via-[#FFE2EB] to-[#FFD2DF] border border-white shadow-[0_6px_16px_rgba(225,29,72,0.09)] flex items-center gap-2 min-w-0"
            >
              <div className="w-[30px] h-[30px] rounded-xl bg-white/80 border border-white flex items-center justify-center text-[#E11D48] shrink-0 shadow-2xs">
                <CreditCard className="w-[17px] h-[17px]" strokeWidth={2.3} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9.5px] font-bold text-[#880E1F] leading-tight truncate">
                  Balance
                </div>
                <div className="text-[14.5px] font-black text-[#B8061C] tracking-tight leading-none mt-1 truncate tabular-nums">
                  ₹{metrics.balanceTotal.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 6. SERVICE ANALYTICS (Service Trend + Status Share)       */}
          {/* --------------------------------------------------------- */}
          <div className="grid grid-cols-12 gap-2.5">
            {/* Left Card: Service Trend Bar Chart */}
            <div
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="col-span-6 bg-white/88 border border-white rounded-[22px] p-2.5 shadow-[0_8px_24px_rgba(227,6,19,0.08)] flex flex-col justify-between"
            >
              <div className="flex items-center gap-1.5 mb-2">
                <BarChart3 className="w-4 h-4 text-[#E30613]" strokeWidth={2.5} />
                <h3 className="text-[12.5px] font-black text-[#7A0916] tracking-tight">
                  Service Trend
                </h3>
              </div>

              <div className="flex items-stretch h-[132px] pt-2">
                {/* Y-Axis Labels */}
                <div className="flex flex-col justify-between pr-1.5 pb-4 text-[8px] font-bold text-slate-600 text-right select-none tabular-nums">
                  {serviceTrendData.yTicks.map((t, i) => (
                    <span key={i} className="leading-none">
                      {t}
                    </span>
                  ))}
                </div>

                {/* Bars Area */}
                <div className="flex-1 flex flex-col justify-end relative">
                  <div className="absolute inset-x-0 top-0 bottom-4 flex flex-col justify-between pointer-events-none">
                    {[0, 1, 2, 3, 4, 5, 6].map((lineIdx) => (
                      <div
                        key={lineIdx}
                        className={`w-full h-[1px] ${
                          lineIdx === 6 ? 'bg-[#E30613]/40' : 'bg-rose-100/80'
                        }`}
                      />
                    ))}
                  </div>

                  {/* 7 Bars */}
                  <div className="relative z-10 grid grid-cols-7 gap-1 items-end h-full pb-4 pt-3">
                    {serviceTrendData.bars.map((bar, idx) => {
                      const ratio =
                        serviceTrendData.yMax > 0
                          ? Math.min(1, bar.value / serviceTrendData.yMax)
                          : 0;
                      const heightPct = bar.value > 0 ? Math.max(12, Math.round(ratio * 100)) : 4;

                      return (
                        <div
                          key={idx}
                          className="flex flex-col items-center justify-end h-full min-w-0"
                        >
                          <span
                            className={`text-[8px] font-black leading-none mb-1 tabular-nums ${
                              bar.isHighlight ? 'text-[#0F172A]' : 'text-slate-700'
                            }`}
                          >
                            {bar.value}
                          </span>
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-[18px] rounded-t-[4px] transition-all duration-300 ${
                              bar.isHighlight
                                ? 'bg-gradient-to-b from-[#FF0828] via-[#F43F5E] to-[#FDA4AF] shadow-[0_2px_8px_rgba(227,6,19,0.3)] border-b-2 border-[#E30613]'
                                : 'bg-gradient-to-b from-[#FF7597] via-[#FFA6BE] to-[#FFE0E9]'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* X-Axis Labels */}
                  <div className="grid grid-cols-7 gap-0.5 pt-1">
                    {serviceTrendData.bars.map((bar, idx) => (
                      <div
                        key={idx}
                        className="text-[7px] font-bold text-slate-700 text-center leading-none truncate"
                      >
                        {bar.label}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: Status Share Donut Chart */}
            <div
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="col-span-6 bg-white/88 border border-white rounded-[22px] p-2.5 shadow-[0_8px_24px_rgba(227,6,19,0.08)] flex flex-col justify-between"
            >
              <div className="flex items-center gap-1.5 mb-1">
                <PieChart className="w-4 h-4 text-[#E30613]" strokeWidth={2.5} />
                <h3 className="text-[12.5px] font-black text-[#7A0916] tracking-tight">
                  Status Share
                </h3>
              </div>

              <div className="flex items-center justify-between gap-1.5 my-auto py-0.5">
                {/* Donut SVG */}
                <div className="relative w-[84px] h-[84px] shrink-0 flex items-center justify-center">
                  <svg
                    viewBox="0 0 104 104"
                    className="w-full h-full -rotate-90 transform overflow-visible"
                  >
                    <circle
                      cx="52"
                      cy="52"
                      r={donutSegments.radius}
                      fill="transparent"
                      stroke="#F1F5F9"
                      strokeWidth="16"
                    />
                    {donutSegments.arcs.map((arc, i) => (
                      <circle
                        key={i}
                        cx="52"
                        cy="52"
                        r={donutSegments.radius}
                        fill="transparent"
                        stroke={arc.color}
                        strokeWidth="16"
                        strokeDasharray={arc.strokeDasharray}
                        strokeDashoffset={arc.strokeDashoffset}
                        className="transition-all duration-300"
                      />
                    ))}
                  </svg>

                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-1">
                    <span className="text-[7.5px] font-bold text-slate-600 leading-none">
                      Total
                    </span>
                    <span className="text-[15px] font-black text-[#0F172A] leading-none my-0.5 tabular-nums">
                      {metrics.totalServices}
                    </span>
                    <span className="text-[7.5px] font-bold text-slate-600 leading-none">
                      Services
                    </span>
                  </div>
                </div>

                {/* 6-Status Counts & Percentages Legend */}
                <div className="flex-1 min-w-0 divide-y divide-rose-100/80">
                  {[
                    {
                      label: 'Received',
                      count: metrics.receivedCount,
                      pct: metrics.receivedPct,
                      color: '#2563EB',
                    },
                    {
                      label: 'Checking',
                      count: metrics.checkingCount,
                      pct: metrics.checkingPct,
                      color: '#FACC15',
                    },
                    {
                      label: 'Repairing',
                      count: metrics.repairingCount,
                      pct: metrics.repairingPct,
                      color: '#F97316',
                    },
                    {
                      label: 'Ready',
                      count: metrics.readyCount,
                      pct: metrics.readyPct,
                      color: '#22C55E',
                    },
                    {
                      label: 'Delivered',
                      count: metrics.deliveredCount,
                      pct: metrics.deliveredPct,
                      color: '#9333EA',
                    },
                    {
                      label: 'Failed',
                      count: metrics.failedCount,
                      pct: metrics.failedPct,
                      color: '#F43F5E',
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between py-[2.5px] gap-1"
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <span
                          style={{ backgroundColor: item.color }}
                          className="w-2 h-2 rounded-full shrink-0"
                        />
                        <span className="text-[8.5px] font-bold text-slate-800 truncate">
                          {item.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 tabular-nums">
                        <span className="text-[8px] font-bold text-slate-500">
                          {item.count}
                        </span>
                        <span className="text-[8.5px] font-black text-slate-900">
                          {item.pct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 7. SERVICE DETAILS TABS (Service List | Staff Wise | Status Wise) */}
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
              className={`flex-1 py-2 px-2 rounded-[14px] flex items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all cursor-pointer ${
                detailsTab === 'list'
                  ? 'bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white shadow-[0_4px_12px_rgba(227,6,19,0.3)]'
                  : 'text-[#1E293B] hover:bg-rose-50/70'
              }`}
            >
              <List
                className={`w-3.5 h-3.5 ${
                  detailsTab === 'list' ? 'text-white' : 'text-[#E30613]'
                }`}
                strokeWidth={2.5}
              />
              <span>Service List</span>
            </button>

            <div className="w-[1px] h-5 bg-rose-200/70 shrink-0" />

            <button
              type="button"
              onClick={() => setDetailsTab('staff')}
              className={`flex-1 py-2 px-2 rounded-[14px] flex items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all cursor-pointer ${
                detailsTab === 'staff'
                  ? 'bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white shadow-[0_4px_12px_rgba(227,6,19,0.3)]'
                  : 'text-[#1E293B] hover:bg-rose-50/70'
              }`}
            >
              <Users
                className={`w-3.5 h-3.5 ${
                  detailsTab === 'staff' ? 'text-white' : 'text-[#E30613]'
                }`}
                strokeWidth={2.4}
              />
              <span>Staff Wise</span>
            </button>

            <div className="w-[1px] h-5 bg-rose-200/70 shrink-0" />

            <button
              type="button"
              onClick={() => setDetailsTab('status')}
              className={`flex-1 py-2 px-2 rounded-[14px] flex items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all cursor-pointer ${
                detailsTab === 'status'
                  ? 'bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white shadow-[0_4px_12px_rgba(227,6,19,0.3)]'
                  : 'text-[#1E293B] hover:bg-rose-50/70'
              }`}
            >
              <Clock
                className={`w-3.5 h-3.5 ${
                  detailsTab === 'status' ? 'text-white' : 'text-[#E30613]'
                }`}
                strokeWidth={2.4}
              />
              <span>Status Wise</span>
            </button>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 8. SERVICE DETAILS TABLE CARD                             */}
          {/* --------------------------------------------------------- */}
          <div
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-full bg-white/92 border border-white rounded-[22px] overflow-hidden shadow-[0_10px_28px_rgba(227,6,19,0.09)]"
          >
            {/* TAB 1: SERVICE LIST (8 Columns matching Reference Image) */}
            {detailsTab === 'list' && (
              <div className="w-full overflow-x-auto no-scrollbar">
                <div className="min-w-[408px]">
                  {/* Crimson Table Header */}
                  <div className="grid grid-cols-24 items-center px-2 py-2.5 bg-gradient-to-r from-[#B8061C] via-[#CF0A24] to-[#A50519] text-white text-[9px] font-extrabold tracking-tight">
                    <div className="col-span-5 text-left pl-1">Service ID</div>
                    <div className="col-span-3 text-left">Date</div>
                    <div className="col-span-3 text-left">Customer</div>
                    <div className="col-span-4 text-left">Brand / Model</div>
                    <div className="col-span-2 text-right">Amount</div>
                    <div className="col-span-2 text-right">Advance</div>
                    <div className="col-span-2 text-right">Balance</div>
                    <div className="col-span-3 text-center">Status</div>
                  </div>

                  {/* Table Body */}
                  <div className="divide-y divide-rose-100/90">
                    {paginatedServiceList.length === 0 ? (
                      <div className="py-8 px-4 text-center">
                        <p className="text-[12px] font-extrabold text-slate-600">
                          No service records found for {activePeriodLabel}
                        </p>
                        <p className="text-[10.5px] font-medium text-slate-400 mt-0.5">
                          Try selecting another date, Quick Filter, or All Branches.
                        </p>
                      </div>
                    ) : (
                      paginatedServiceList.map((row, idx) => (
                        <div
                          key={`${row.id || 'srvrow'}-${idx}`}
                          onClick={() => onSelectTransaction?.(row.rawTxn)}
                          className={`grid grid-cols-24 items-center px-2 py-2.5 text-[9px] transition-colors ${
                            onSelectTransaction
                              ? 'hover:bg-rose-50/60 cursor-pointer'
                              : 'hover:bg-rose-50/40'
                          }`}
                        >
                          {/* Service ID with red doc icon */}
                          <div className="col-span-5 flex items-center gap-1 min-w-0 pr-0.5 pl-0.5">
                            <div className="w-3.5 h-3.5 rounded-[3px] bg-rose-50 border border-rose-200 flex items-center justify-center text-[#E30613] shrink-0">
                              <FileText className="w-2 h-2" strokeWidth={2.6} />
                            </div>
                            <span className="font-chuck-noon font-bold text-[#0F172A] tracking-tight truncate text-[8.8px] tabular-nums">
                              {row.serviceId}
                            </span>
                          </div>

                          {/* Date */}
                          <div className="col-span-3 text-[8.2px] font-semibold text-slate-700 truncate pr-0.5">
                            {row.displayDate}
                          </div>

                          {/* Customer */}
                          <div className="col-span-3 font-extrabold text-[#0F172A] truncate pr-0.5">
                            {row.customerName}
                          </div>

                          {/* Brand / Model */}
                          <div className="col-span-4 font-bold text-slate-700 truncate pr-0.5">
                            {row.brandModel}
                          </div>

                          {/* Amount */}
                          <div className="col-span-2 text-right font-black text-[#0F172A] tabular-nums truncate">
                            ₹{row.amount.toLocaleString('en-IN')}
                          </div>

                          {/* Advance */}
                          <div className="col-span-2 text-right font-bold text-slate-800 tabular-nums truncate">
                            ₹{row.advance.toLocaleString('en-IN')}
                          </div>

                          {/* Balance */}
                          <div className="col-span-2 text-right font-black text-[#0F172A] tabular-nums truncate">
                            ₹{row.balance.toLocaleString('en-IN')}
                          </div>

                          {/* Status */}
                          <div className="col-span-3 flex justify-center pl-0.5">
                            {renderStatusPill(row.rawStatus)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: STAFF WISE */}
            {detailsTab === 'staff' && (
              <div>
                <div className="grid grid-cols-12 items-center px-3 py-2.5 bg-gradient-to-r from-[#B8061C] via-[#CF0A24] to-[#A50519] text-white text-[10px] font-extrabold tracking-tight">
                  <div className="col-span-3 text-left">Staff</div>
                  <div className="col-span-2 text-left">Branch</div>
                  <div className="col-span-1 text-center">Tot</div>
                  <div className="col-span-1 text-center">Del</div>
                  <div className="col-span-2 text-right">Value</div>
                  <div className="col-span-3 text-right">Balance</div>
                </div>
                <div className="divide-y divide-rose-100/90">
                  {paginatedStaffRows.length === 0 ? (
                    <div className="py-8 px-4 text-center text-[12px] font-extrabold text-slate-600">
                      No staff service data for {activePeriodLabel}
                    </div>
                  ) : (
                    paginatedStaffRows.map((st) => (
                      <div
                        key={st.staffName}
                        className="grid grid-cols-12 items-center px-3 py-2.5 text-[10px] hover:bg-rose-50/40"
                      >
                        <div className="col-span-3 font-black text-[#0F172A] truncate">
                          {st.staffName}
                        </div>
                        <div className="col-span-2 text-[9.5px] font-semibold text-slate-600 truncate">
                          {st.branchName}
                        </div>
                        <div className="col-span-1 text-center font-extrabold text-slate-900 tabular-nums">
                          {st.totalServices}
                        </div>
                        <div className="col-span-1 text-center font-extrabold text-[#16A34A] tabular-nums">
                          {st.deliveredCount}
                        </div>
                        <div className="col-span-2 text-right font-bold text-[#0F172A] tabular-nums">
                          ₹{st.serviceValue.toLocaleString('en-IN')}
                        </div>
                        <div className="col-span-3 text-right font-black text-[#E30613] tabular-nums">
                          ₹{st.balance.toLocaleString('en-IN')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: STATUS WISE */}
            {detailsTab === 'status' && (
              <div>
                <div className="grid grid-cols-12 items-center px-3 py-2.5 bg-gradient-to-r from-[#B8061C] via-[#CF0A24] to-[#A50519] text-white text-[10px] font-extrabold tracking-tight">
                  <div className="col-span-3 text-left">Status</div>
                  <div className="col-span-2 text-center">Count</div>
                  <div className="col-span-2 text-center">Share</div>
                  <div className="col-span-2 text-right">Value</div>
                  <div className="col-span-3 text-right">Balance</div>
                </div>
                <div className="divide-y divide-rose-100/90">
                  {statusWiseRows.map((st) => (
                    <div
                      key={st.status}
                      className="grid grid-cols-12 items-center px-3 py-2.5 text-[10px] hover:bg-rose-50/40"
                    >
                      <div className="col-span-3 flex items-center">
                        {renderStatusPill(st.status)}
                      </div>
                      <div className="col-span-2 text-center font-black text-[#0F172A] tabular-nums">
                        {st.count}
                      </div>
                      <div className="col-span-2 text-center font-bold text-slate-700 tabular-nums">
                        {st.sharePct}%
                      </div>
                      <div className="col-span-2 text-right font-bold text-[#0F172A] tabular-nums">
                        ₹{st.serviceValue.toLocaleString('en-IN')}
                      </div>
                      <div className="col-span-3 text-right font-black text-[#B8061C] tabular-nums">
                        ₹{st.balance.toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Pagination Footer */}
            {detailsTab !== 'status' && totalPages > 1 && (
              <div className="flex items-center justify-between px-3 py-2 bg-rose-50/60 border-t border-rose-100 text-[10.5px] font-bold text-slate-700">
                <span>
                  Page {currentPage} of {totalPages} ({totalRowsCount} records)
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
