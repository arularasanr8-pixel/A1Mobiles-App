import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  Zap,
  Store,
  Users,
  Search,
  ShoppingCart,
  FileText,
  Package,
  BadgePercent,
  Wallet,
  Banknote,
  CreditCard,
  Briefcase,
  BarChart3,
  PieChart,
  List,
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
import { SyncStatusBadge } from './SyncStatusBadge';
import { getReturnISODate } from '../utils/salesReturnUtils';

const logoUrl = '/logo.png';

export type ReportPeriodMode = 'Daily' | 'Custom' | 'Monthly' | 'Yearly';
export type QuickFilterMode = 'Today' | 'Yesterday' | 'This Week' | 'This Month' | null;
export type DetailsTabMode = 'recent' | 'staff' | 'product';
export type CanonicalPaymentMode = 'Cash' | 'UPI' | 'Card' | 'Credit';

interface SalesReportsPageProps {
  onBack: () => void;
  transactions?: Transaction[];
  currentUser?: UserProfile | null;
  initialBranch?: 'all' | 'main_branch' | 'branch_2' | string;
  onSelectTransaction?: (txn: Transaction) => void;
  setStatusMessage?: (msg: string | null) => void;
}

interface NormalizedSaleRecord {
  id: string;
  invoiceNo: string;
  isoDate: string; // YYYY-MM-DD
  displayDate: string; // DD MMM YYYY
  customerName: string;
  customerPhone: string;
  itemsCount: number;
  productSummary: string;
  category: string;
  amount: number;
  discount: number;
  paymentMode: CanonicalPaymentMode;
  branchId: 'main_branch' | 'branch_2' | 'all';
  branchName: string;
  staffId: string;
  staffName: string;
  rawTxn: Transaction;
  lineItems: Array<{
    name: string;
    category: string;
    qty: number;
    amount: number;
  }>;
}

// Helper: Extract YYYY-MM-DD in local time (en-CA)
function extractIsoDate(t: Transaction): string {
  if (t.date) {
    const raw = String(t.date).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
      return raw.slice(0, 10);
    }
    if (raw.includes('T')) return raw.split('T')[0];
    if (raw.includes(' ')) {
      const first = raw.split(' ')[0];
      if (/^\d{4}-\d{2}-\d{2}$/.test(first)) return first;
    }
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-CA');
    }
  }
  if (t.createdAt) {
    try {
      const d = new Date(t.createdAt);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('en-CA');
      }
    } catch {
      // ignore
    }
  }
  return '';
}

// Helper: Format YYYY-MM-DD -> "28 Nov 2026"
function formatDisplayDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '-';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  if (isNaN(dateObj.getTime())) return isoDate;
  const day = String(d).padStart(2, '0');
  const monthShort = dateObj.toLocaleDateString('en-US', { month: 'short' });
  return `${day} ${monthShort} ${y}`;
}

// Helper: Format YYYY-MM-DD -> "28 Nov"
function formatShortDayMonth(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  if (isNaN(dateObj.getTime())) return isoDate;
  const day = String(d).padStart(2, '0');
  const monthShort = dateObj.toLocaleDateString('en-US', { month: 'short' });
  return `${day} ${monthShort}`;
}

// Helper: Determine canonical payment mode (Cash | UPI | Card | Credit)
function resolvePaymentMode(t: Transaction): CanonicalPaymentMode {
  const rawMode = String(t.paymentMode || (t as any).paymentMethod || '').trim().toUpperCase();
  const remarks = String(t.remarks || (t as any).notes || '').toUpperCase();
  const status = String(t.status || '').toUpperCase();

  // Check explicit remarks override first (e.g., "Payment Method: Card" or "Payment Method: Credit")
  if (remarks.includes('PAYMENT METHOD: CARD') || rawMode.includes('CARD') || rawMode === 'POS') {
    return 'Card';
  }
  if (
    remarks.includes('PAYMENT METHOD: CREDIT') ||
    rawMode.includes('CREDIT') ||
    rawMode === 'DUE' ||
    rawMode === 'PENDING' ||
    status === 'CREDIT'
  ) {
    return 'Credit';
  }
  if (
    remarks.includes('PAYMENT METHOD: UPI') ||
    rawMode === 'UPI' ||
    rawMode === 'QR' ||
    rawMode === 'GPAY' ||
    rawMode.includes('PHONEPE') ||
    rawMode.includes('PAYTM') ||
    rawMode.includes('ONLINE')
  ) {
    return 'UPI';
  }
  return 'Cash';
}

// Helper: Extract discount from transaction or remarks
function extractDiscountAmount(t: Transaction): number {
  const explicitDiscount =
    Number((t as any).discount) ||
    Number((t as any).discountAmount) ||
    Number((t as any).totalDiscount) ||
    0;
  if (explicitDiscount > 0) return explicitDiscount;

  // Check line items for discount
  if (Array.isArray(t.items) && t.items.length > 0) {
    const itemsDisc = t.items.reduce(
      (sum, item: any) => sum + (Number(item?.discount) || Number(item?.discountAmount) || 0),
      0
    );
    if (itemsDisc > 0) return itemsDisc;
  }

  // Check remarks for "Discount: ₹500" or "Disc: 500"
  if (t.remarks) {
    const match = String(t.remarks).match(/disc(?:ount)?\s*[:=-]?\s*₹?\s*(\d+(?:\.\d+)?)/i);
    if (match && match[1]) {
      return Number(match[1]) || 0;
    }
  }
  return 0;
}

// Helper: Format chart compact K value (e.g. 56200 -> "56.2K", 0 -> "0")
function formatCompactK(val: number): string {
  if (val <= 0) return '0';
  if (val >= 1000) {
    return `${(val / 1000).toFixed(1)}K`;
  }
  return `${val}`;
}

export const SalesReportsPage: React.FC<SalesReportsPageProps> = ({
  onBack,
  transactions: propTransactions,
  currentUser,
  initialBranch = 'all',
  onSelectTransaction,
  setStatusMessage,
}) => {
  const { allMergedTransactions, staffDirectory, shopDetails, returnsList } = useRealtimeData();
  const transactions =
    allMergedTransactions && allMergedTransactions.length > 0
      ? allMergedTransactions
      : propTransactions || [];

  const isAdmin =
    currentUser?.role === 'admin' ||
    String(currentUser?.id || '').toLowerCase() === 'admin001' ||
    String(currentUser?.staffId || '').toLowerCase() === 'admin001';

  const userLockedBranch = useMemo(() => {
    if (isAdmin) return null;
    return normalizeCanonicalBranch(currentUser?.branch || initialBranch);
  }, [isAdmin, currentUser?.branch, initialBranch]);

  // Normalize all valid sales transactions from Firestore
  const allSalesRecords: NormalizedSaleRecord[] = useMemo(() => {
    const seenIds = new Set<string>();
    const results: NormalizedSaleRecord[] = [];

    transactions.forEach((t, idx) => {
      const rawId = String(t.id || '').trim();
      const upperId = rawId.toUpperCase();
      const isInvoice =
        upperId.startsWith('INV') ||
        upperId.startsWith('ORD') ||
        upperId.startsWith('SAL');
      const isSale =
        t.type === 'sale' ||
        t.isSale ||
        isInvoice ||
        t.category === 'Sales' ||
        t.category === 'Accessories';

      // Exclude pure non-sale service tickets
      if (
        !isSale &&
        (t.category === 'Service' ||
          upperId.startsWith('SRV') ||
          upperId.startsWith('JS') ||
          upperId.startsWith('JOB'))
      ) {
        return;
      }

      // Exclude cancelled sales
      if (String(t.status || '').toLowerCase() === 'cancelled') {
        return;
      }

      // Deduplicate by invoice/transaction ID
      const uniqueKey = rawId || `sale-${idx}-${t.createdAt || t.date || ''}`;
      if (seenIds.has(uniqueKey)) return;
      seenIds.add(uniqueKey);

      const isoDate = extractIsoDate(t);
      if (!isoDate) return;

      const amount = Math.max(0, Number(t.price) || 0);
      const discount = Math.max(0, extractDiscountAmount(t));
      const paymentMode = resolvePaymentMode(t);

      // Compute items count & line items
      let itemsCount = 0;
      const lineItems: Array<{ name: string; category: string; qty: number; amount: number }> = [];

      if (Array.isArray(t.items) && t.items.length > 0) {
        t.items.forEach((item: any) => {
          const q = Math.max(1, Number(item?.qty || item?.quantity || 1));
          const itemAmt = Number(item?.total ?? (Number(item?.price || 0) * q)) || 0;
          const itemName = String(
            item?.name ||
              (item?.brand && item?.model ? `${item.brand} ${item.model}` : item?.model) ||
              t.model ||
              'Mobile / Accessory'
          ).trim();
          const itemCat = String(item?.category || t.category || 'Sales').trim();
          itemsCount += q;
          lineItems.push({
            name: itemName,
            category: itemCat,
            qty: q,
            amount: itemAmt > 0 ? itemAmt : amount,
          });
        });
      } else {
        const mainQty = Math.max(1, Number(t.quantity || 1));
        const accQty = Math.max(0, Number(t.accessoryQty || 0));
        itemsCount = mainQty + (t.includeAccessories ? accQty : 0);
        const prodName = String(
          t.brand && t.model && !t.model.toLowerCase().includes(t.brand.toLowerCase())
            ? `${t.brand} ${t.model}`
            : t.model || t.accessoryModel || 'Mobile Sale'
        ).trim();
        lineItems.push({
          name: prodName,
          category: String(t.category || 'Sales'),
          qty: itemsCount,
          amount,
        });
      }

      // Resolve canonical branch
      const branchId = normalizeCanonicalBranch(t.branch);
      const branchName = branchId === 'branch_2' ? 'Koliyanur Branch' : 'Valavanur Branch';

      // Resolve canonical staff
      const rawStaffRef =
        t.staffId ||
        t.soldBy ||
        t.SalesPerson ||
        t.technicianName ||
        t.attendedBy ||
        t.staffName ||
        '';
      const canonicalStaff = canonicalizeStaffId(rawStaffRef);
      const matchedStaff = staffDirectory.find(
        (s) =>
          s.staffId.toUpperCase() === canonicalStaff.toUpperCase() ||
          s.id.toUpperCase() === canonicalStaff.toUpperCase() ||
          s.name.toLowerCase() === String(t.staffName || t.soldBy || '').toLowerCase()
      );
      const staffId = matchedStaff?.staffId || canonicalStaff || 'ADMIN001';
      const staffName =
        matchedStaff?.name ||
        t.staffName ||
        t.soldBy ||
        t.SalesPerson ||
        (staffId === 'ADMIN001' ? 'Admin' : 'Staff');

      // Format Invoice Number cleanly (preserve SAL / INV / ORD or generate SALYYMMDDXX)
      let invoiceNo = rawId;
      if (
        !invoiceNo ||
        (!upperId.startsWith('SAL') && !upperId.startsWith('INV') && !upperId.startsWith('ORD'))
      ) {
        const cleanDigits = isoDate.replace(/-/g, '').slice(2); // YYMMDD
        const suffix = rawId ? rawId.slice(-2).toUpperCase() : String((idx % 99) + 1).padStart(2, '0');
        invoiceNo = `SAL${cleanDigits}${suffix}`;
      }

      const customerName = String(t.customerName || 'Walk-in Customer').trim() || 'Walk-in Customer';
      const customerPhone = String(t.customerPhone || '').trim();
      const productSummary = lineItems.map((li) => li.name).join(', ');

      results.push({
        id: uniqueKey,
        invoiceNo,
        isoDate,
        displayDate: formatDisplayDate(isoDate),
        customerName,
        customerPhone,
        itemsCount: Math.max(1, itemsCount),
        productSummary,
        category: String(t.category || 'Sales'),
        amount,
        discount,
        paymentMode,
        branchId,
        branchName,
        staffId,
        staffName,
        rawTxn: t,
        lineItems,
      });
    });

    // Sort newest first by date & createdAt
    return results.sort((a, b) => {
      if (a.isoDate !== b.isoDate) return b.isoDate.localeCompare(a.isoDate);
      const tA = a.rawTxn.createdAt ? new Date(a.rawTxn.createdAt).getTime() : 0;
      const tB = b.rawTxn.createdAt ? new Date(b.rawTxn.createdAt).getTime() : 0;
      return tB - tA;
    });
  }, [transactions, staffDirectory]);

  const todayIso = useMemo(() => new Date().toLocaleDateString('en-CA'), []);

  // Filter States
  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>('Daily');
  const [quickFilter, setQuickFilter] = useState<QuickFilterMode>('Today');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [customFromDate, setCustomFromDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return d.toLocaleDateString('en-CA');
  });
  const [customToDate, setCustomToDate] = useState<string>(todayIso);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => todayIso.slice(0, 7)); // YYYY-MM
  const [selectedYear, setSelectedYear] = useState<string>(() => todayIso.slice(0, 4)); // YYYY

  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>(() => {
    if (userLockedBranch) return userLockedBranch;
    if (initialBranch && initialBranch !== 'all') return normalizeCanonicalBranch(initialBranch);
    return 'all';
  });
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all');
  const [detailsTab, setDetailsTab] = useState<DetailsTabMode>('recent');
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Popover states for custom glass dropdowns
  const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [isStaffDropdownOpen, setIsStaffDropdownOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Keep branch filter synced if role locks branch
  useEffect(() => {
    if (userLockedBranch) {
      setSelectedBranchFilter(userLockedBranch);
    }
  }, [userLockedBranch]);

  // Reset pagination when filters change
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

  // Available dates from transactions + recent 14 days for quick picking
  const availableDatesList = useMemo(() => {
    const set = new Set<string>([todayIso]);
    const now = new Date();
    for (let i = 1; i <= 14; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      set.add(d.toLocaleDateString('en-CA'));
    }
    allSalesRecords.forEach((r) => {
      if (r.isoDate) set.add(r.isoDate);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allSalesRecords, todayIso]);

  // Available months from transactions + last 12 months
  const availableMonthsList = useMemo(() => {
    const set = new Set<string>([todayIso.slice(0, 7)]);
    const now = new Date();
    for (let i = 1; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    allSalesRecords.forEach((r) => {
      if (r.isoDate && r.isoDate.length >= 7) {
        set.add(r.isoDate.slice(0, 7));
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allSalesRecords, todayIso]);

  // Available years
  const availableYearsList = useMemo(() => {
    const currentYear = Number(todayIso.slice(0, 4));
    const set = new Set<string>([
      String(currentYear),
      String(currentYear - 1),
      String(currentYear - 2),
    ]);
    allSalesRecords.forEach((r) => {
      if (r.isoDate && r.isoDate.length >= 4) {
        set.add(r.isoDate.slice(0, 4));
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allSalesRecords, todayIso]);

  // Available staff options (filtered by branch if a specific branch is selected)
  const staffOptions = useMemo(() => {
    const list = staffDirectory.filter((s) => {
      if (selectedBranchFilter !== 'all') {
        const sBranch = normalizeCanonicalBranch(s.branch);
        if (sBranch !== selectedBranchFilter && s.role !== 'admin') return false;
      }
      return true;
    });
    return list;
  }, [staffDirectory, selectedBranchFilter]);

  // Handle Quick Filter click
  const handleQuickFilterSelect = (qf: QuickFilterMode) => {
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

  // Handle Period Tab click
  const handlePeriodTabSelect = (mode: ReportPeriodMode) => {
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

  // Filter records by Branch & Staff first (used by both summary and trend chart)
  const branchAndStaffFilteredSales = useMemo(() => {
    return allSalesRecords.filter((r) => {
      if (selectedBranchFilter !== 'all' && r.branchId !== selectedBranchFilter) {
        return false;
      }
      if (selectedStaffFilter !== 'all') {
        if (r.staffId.toUpperCase() !== selectedStaffFilter.toUpperCase()) {
          return false;
        }
      }
      return true;
    });
  }, [allSalesRecords, selectedBranchFilter, selectedStaffFilter]);

  // Filter records by active Period / Date filter
  const periodFilteredSales = useMemo(() => {
    return branchAndStaffFilteredSales.filter((r) => {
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
    branchAndStaffFilteredSales,
    periodMode,
    selectedDate,
    customFromDate,
    customToDate,
    selectedMonth,
    selectedYear,
  ]);

  // Filter returns by Branch & Staff first
  const branchAndStaffFilteredReturns = useMemo(() => {
    return (returnsList || []).filter((r) => {
      if (selectedBranchFilter !== 'all') {
        const retBranch = normalizeCanonicalBranch(r.branch);
        if (retBranch !== 'all' && retBranch !== selectedBranchFilter) return false;
      }
      if (selectedStaffFilter !== 'all') {
        const retStaff = canonicalizeStaffId(r.staffId || r.staffName || '');
        if (retStaff.toUpperCase() !== selectedStaffFilter.toUpperCase()) return false;
      }
      return true;
    });
  }, [returnsList, selectedBranchFilter, selectedStaffFilter]);

  // Filter returns matching active report period
  const periodFilteredReturns = useMemo(() => {
    return branchAndStaffFilteredReturns.filter((r) => {
      const iso = getReturnISODate(r);
      if (!iso) return false;
      if (periodMode === 'Daily') return iso === selectedDate;
      if (periodMode === 'Custom') {
        const start = customFromDate <= customToDate ? customFromDate : customToDate;
        const end = customFromDate <= customToDate ? customToDate : customFromDate;
        return iso >= start && iso <= end;
      }
      if (periodMode === 'Monthly') return iso.startsWith(selectedMonth);
      if (periodMode === 'Yearly') return iso.startsWith(selectedYear);
      return true;
    });
  }, [
    branchAndStaffFilteredReturns,
    periodMode,
    selectedDate,
    customFromDate,
    customToDate,
    selectedMonth,
    selectedYear,
  ]);

  // Compute Summary Metrics & Payment Breakdown from periodFilteredSales minus periodFilteredReturns
  const summaryMetrics = useMemo(() => {
    let totalSales = 0;
    let invoices = periodFilteredSales.length;
    let itemsSold = 0;
    let discount = 0;

    let cash = 0;
    let upi = 0;
    let card = 0;
    let credit = 0;

    periodFilteredSales.forEach((r) => {
      totalSales += r.amount;
      itemsSold += r.itemsCount;
      discount += r.discount;

      if (r.paymentMode === 'Cash') cash += r.amount;
      else if (r.paymentMode === 'UPI') upi += r.amount;
      else if (r.paymentMode === 'Card') card += r.amount;
      else if (r.paymentMode === 'Credit') credit += r.amount;
    });

    // Deduct returns processed in this period
    let totalReturnsDeduction = 0;
    periodFilteredReturns.forEach((ret) => {
      const amt = Math.max(0, Number(ret.refundAmount) || 0);
      totalReturnsDeduction += amt;
      totalSales -= amt;
      const mode = String(ret.refundMethod || 'Cash').toLowerCase();
      if (mode.includes('upi') || mode.includes('bank')) upi = Math.max(0, upi - amt);
      else if (mode.includes('card')) card = Math.max(0, card - amt);
      else if (mode.includes('credit')) credit = Math.max(0, credit - amt);
      else cash = Math.max(0, cash - amt);
    });

    const totalPayment = cash + upi + card + credit;
    const denom = totalPayment > 0 ? totalPayment : 1;

    const cashPct = totalPayment > 0 ? Number(((cash / denom) * 100).toFixed(1)) : 0;
    const upiPct = totalPayment > 0 ? Number(((upi / denom) * 100).toFixed(1)) : 0;
    const cardPct = totalPayment > 0 ? Number(((card / denom) * 100).toFixed(1)) : 0;
    const creditPct =
      totalPayment > 0
        ? Number(Math.max(0, 100 - cashPct - upiPct - cardPct).toFixed(1))
        : 0;

    return {
      totalSales,
      totalReturnsDeduction,
      invoices,
      itemsSold,
      discount,
      cash,
      upi,
      card,
      credit,
      totalPayment,
      cashPct,
      upiPct,
      cardPct,
      creditPct,
    };
  }, [periodFilteredSales, periodFilteredReturns]);

  // Compute 7-Bar Sales Trend Chart Data
  const salesTrendData = useMemo(() => {
    const bars: Array<{ label: string; fullDate: string; value: number; isHighlight: boolean }> = [];

    if (periodMode === 'Yearly') {
      // Last 7 months of the selected year (or up to current month)
      const yr = Number(selectedYear) || new Date().getFullYear();
      const currentYr = new Date().getFullYear();
      const endMonth = yr === currentYr ? Math.max(6, new Date().getMonth()) : 11;
      const startMonth = Math.max(0, endMonth - 6);

      for (let m = startMonth; m <= endMonth; m++) {
        const ym = `${yr}-${String(m + 1).padStart(2, '0')}`;
        const dObj = new Date(yr, m, 1);
        const label = dObj.toLocaleDateString('en-US', { month: 'short' });
        const monthGross = branchAndStaffFilteredSales
          .filter((r) => r.isoDate.startsWith(ym))
          .reduce((s, r) => s + r.amount, 0);
        const monthRet = branchAndStaffFilteredReturns
          .filter((r) => getReturnISODate(r).startsWith(ym))
          .reduce((s, r) => s + Math.max(0, Number(r.refundAmount) || 0), 0);
        const monthTotal = Math.max(0, monthGross - monthRet);
        bars.push({
          label,
          fullDate: ym,
          value: monthTotal,
          isHighlight: false,
        });
      }
    } else {
      // 7-day window ending on anchor date
      let anchorIso = selectedDate || todayIso;
      if (periodMode === 'Custom') {
        anchorIso = customToDate || todayIso;
      } else if (periodMode === 'Monthly') {
        if (selectedMonth === todayIso.slice(0, 7)) {
          anchorIso = todayIso;
        } else {
          // Find latest transaction date in that month, or last day of that month
          const monthRecords = branchAndStaffFilteredSales.filter((r) =>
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
        const dayGross = branchAndStaffFilteredSales
          .filter((r) => r.isoDate === iso)
          .reduce((s, r) => s + r.amount, 0);
        const dayRet = branchAndStaffFilteredReturns
          .filter((r) => getReturnISODate(r) === iso)
          .reduce((s, r) => s + Math.max(0, Number(r.refundAmount) || 0), 0);
        const dayTotal = Math.max(0, dayGross - dayRet);
        bars.push({
          label: formatShortDayMonth(iso),
          fullDate: iso,
          value: dayTotal,
          isHighlight: offset === 0,
        });
      }
    }

    // Highlight highest bar if the last bar is 0 and another bar has value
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

    // Determine clean Y-axis scale (6 steps like 0K, 10K, 20K, 30K, 40K, 50K, 60K)
    let yMax = 60000;
    if (maxVal > 0) {
      const rawStep = Math.ceil(maxVal / 6 / 1000) * 1000;
      const step = Math.max(1000, rawStep);
      yMax = step * 6;
    }
    const yTicks = [
      yMax,
      (yMax * 5) / 6,
      (yMax * 4) / 6,
      (yMax * 3) / 6,
      (yMax * 2) / 6,
      yMax / 6,
      0,
    ].map((v) => {
      if (v === 0) return '0K';
      if (v >= 1000) {
        const k = v / 1000;
        return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
      }
      return `${Math.round(v)}`;
    });

    return { bars, yMax, yTicks };
  }, [
    periodMode,
    selectedDate,
    customToDate,
    selectedMonth,
    selectedYear,
    todayIso,
    branchAndStaffFilteredSales,
  ]);

  // Compute Staff-Wise Aggregation for "Staff Wise" tab & Excel export
  const staffWiseRows = useMemo(() => {
    const map = new Map<
      string,
      {
        staffId: string;
        staffName: string;
        branchName: string;
        invoices: number;
        itemsSold: number;
        discount: number;
        totalSales: number;
      }
    >();

    periodFilteredSales.forEach((r) => {
      const key = r.staffId.toUpperCase();
      const existing = map.get(key) || {
        staffId: r.staffId,
        staffName: r.staffName,
        branchName: r.branchName.replace(' Branch', ''),
        invoices: 0,
        itemsSold: 0,
        discount: 0,
        totalSales: 0,
      };
      existing.invoices += 1;
      existing.itemsSold += r.itemsCount;
      existing.discount += r.discount;
      existing.totalSales += r.amount;
      map.set(key, existing);
    });

    return Array.from(map.values()).sort((a, b) => b.totalSales - a.totalSales);
  }, [periodFilteredSales]);

  // Compute Product-Wise Aggregation for "Product Wise" tab & Excel export
  const productWiseRows = useMemo(() => {
    const map = new Map<
      string,
      {
        productName: string;
        category: string;
        invoices: number;
        qtySold: number;
        totalSales: number;
      }
    >();

    periodFilteredSales.forEach((r) => {
      r.lineItems.forEach((li) => {
        const key = li.name.toLowerCase();
        const existing = map.get(key) || {
          productName: li.name,
          category: li.category,
          invoices: 0,
          qtySold: 0,
          totalSales: 0,
        };
        existing.invoices += 1;
        existing.qtySold += li.qty;
        existing.totalSales += li.amount;
        map.set(key, existing);
      });
    });

    return Array.from(map.values()).sort((a, b) => b.totalSales - a.totalSales);
  }, [periodFilteredSales]);

  // Pagination for table rows (8 rows per page)
  const PAGE_SIZE = 8;
  const totalRowsCount =
    detailsTab === 'recent'
      ? periodFilteredSales.length
      : detailsTab === 'staff'
      ? staffWiseRows.length
      : productWiseRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRowsCount / PAGE_SIZE));

  const paginatedRecentSales = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return periodFilteredSales.slice(start, start + PAGE_SIZE);
  }, [periodFilteredSales, currentPage]);

  const paginatedStaffRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return staffWiseRows.slice(start, start + PAGE_SIZE);
  }, [staffWiseRows, currentPage]);

  const paginatedProductRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return productWiseRows.slice(start, start + PAGE_SIZE);
  }, [productWiseRows, currentPage]);

  // Human-readable active period label for exports and display
  const activePeriodLabel = useMemo(() => {
    if (periodMode === 'Daily') return formatDisplayDate(selectedDate);
    if (periodMode === 'Custom') {
      return `${formatDisplayDate(customFromDate)} - ${formatDisplayDate(customToDate)}`;
    }
    if (periodMode === 'Monthly') {
      const [y, m] = selectedMonth.split('-').map(Number);
      const d = new Date(y, (m || 1) - 1, 1);
      return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    }
    return `Year ${selectedYear}`;
  }, [periodMode, selectedDate, customFromDate, customToDate, selectedMonth, selectedYear]);

  const selectedBranchLabel = useMemo(() => {
    if (selectedBranchFilter === 'main_branch') return 'Valavanur';
    if (selectedBranchFilter === 'branch_2') return 'Koliyanur';
    return 'All Branches';
  }, [selectedBranchFilter]);

  const selectedStaffLabel = useMemo(() => {
    if (selectedStaffFilter === 'all') return 'All Staff';
    const found = staffDirectory.find(
      (s) => s.staffId.toUpperCase() === selectedStaffFilter.toUpperCase()
    );
    return found ? found.name : selectedStaffFilter;
  }, [selectedStaffFilter, staffDirectory]);

  // Trigger Generate Report button feedback
  const handleGenerateReport = () => {
    setIsGenerating(true);
    setCurrentPage(1);
    setTimeout(() => {
      setIsGenerating(false);
      setStatusMessage?.(`Sales Report updated for ${activePeriodLabel}`);
    }, 250);
  };

  // =========================================================
  // EXPORT 1: DOWNLOAD A4 PDF REPORT
  // =========================================================
  const handleDownloadPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      // Header Banner
      doc.setFillColor(211, 16, 39);
      doc.rect(0, 0, pageWidth, 34, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text(shopDetails.shopName || 'A1 MOBILES', 14, 14);

      doc.setFontSize(12);
      doc.text('OFFICIAL SALES PERFORMANCE REPORT', 14, 22);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `Generated: ${new Date().toLocaleString('en-IN')}   |   Period: ${periodMode} (${activePeriodLabel})`,
        14,
        29
      );

      // Filter Metadata Bar
      doc.setFillColor(255, 240, 245);
      doc.setDrawColor(244, 63, 110);
      doc.roundedRect(14, 39, pageWidth - 28, 14, 2, 2, 'FD');

      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`Branch: ${selectedBranchLabel}`, 19, 47.5);
      doc.text(`Staff: ${selectedStaffLabel}`, 85, 47.5);
      doc.text(`Period: ${activePeriodLabel}`, 140, 47.5);

      // Summary KPI Boxes (4 boxes)
      const kpis = [
        { label: 'Total Sales', value: `Rs. ${summaryMetrics.totalSales.toLocaleString('en-IN')}` },
        { label: 'Invoices', value: `${summaryMetrics.invoices}` },
        { label: 'Items Sold', value: `${summaryMetrics.itemsSold}` },
        { label: 'Discount', value: `Rs. ${summaryMetrics.discount.toLocaleString('en-IN')}` },
      ];
      const boxW = (pageWidth - 28 - 9) / 4;
      kpis.forEach((k, idx) => {
        const x = 14 + idx * (boxW + 3);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, 57, boxW, 18, 2, 2, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(k.label, x + 4, 64);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(k.value, x + 4, 71.5);
      });

      // Payment Breakdown Row
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(14, 79, pageWidth - 28, 16, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(185, 8, 30);
      doc.text('Payment Breakdown:', 18, 86);

      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `Cash: Rs. ${summaryMetrics.cash.toLocaleString('en-IN')} (${summaryMetrics.cashPct}%)`,
        18,
        92
      );
      doc.text(
        `UPI: Rs. ${summaryMetrics.upi.toLocaleString('en-IN')} (${summaryMetrics.upiPct}%)`,
        68,
        92
      );
      doc.text(
        `Card: Rs. ${summaryMetrics.card.toLocaleString('en-IN')} (${summaryMetrics.cardPct}%)`,
        116,
        92
      );
      doc.text(
        `Credit: Rs. ${summaryMetrics.credit.toLocaleString('en-IN')} (${summaryMetrics.creditPct}%)`,
        158,
        92
      );

      // Table Header
      let yPos = 102;
      const drawTableHeader = (y: number) => {
        doc.setFillColor(185, 8, 30);
        doc.rect(14, y, pageWidth - 28, 8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.text('Invoice No', 17, y + 5.5);
        doc.text('Date', 52, y + 5.5);
        doc.text('Customer', 82, y + 5.5);
        doc.text('Staff', 124, y + 5.5);
        doc.text('Items', 148, y + 5.5);
        doc.text('Amount', 163, y + 5.5);
        doc.text('Payment', 184, y + 5.5);
      };

      drawTableHeader(yPos);
      yPos += 8;

      if (periodFilteredSales.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        doc.text('No sales transactions found for the selected filter criteria.', 17, yPos + 8);
        yPos += 16;
      } else {
        periodFilteredSales.forEach((row, index) => {
          if (yPos > pageHeight - 28) {
            doc.addPage();
            yPos = 18;
            drawTableHeader(yPos);
            yPos += 8;
          }

          if (index % 2 === 0) {
            doc.setFillColor(255, 250, 252);
            doc.rect(14, yPos, pageWidth - 28, 7.5, 'F');
          }

          doc.setTextColor(30, 41, 59);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.text(row.invoiceNo.slice(0, 16), 17, yPos + 5);

          doc.setFont('helvetica', 'normal');
          doc.text(row.displayDate, 52, yPos + 5);
          doc.text(row.customerName.slice(0, 20), 82, yPos + 5);
          doc.text(row.staffName.slice(0, 12), 124, yPos + 5);
          doc.text(String(row.itemsCount), 151, yPos + 5);

          doc.setFont('helvetica', 'bold');
          doc.text(`Rs. ${row.amount.toLocaleString('en-IN')}`, 163, yPos + 5);
          doc.text(row.paymentMode, 184, yPos + 5);

          yPos += 7.5;
        });
      }

      // Grand Total Footer Row
      if (yPos > pageHeight - 25) {
        doc.addPage();
        yPos = 20;
      }
      doc.setFillColor(254, 226, 226);
      doc.rect(14, yPos + 2, pageWidth - 28, 9, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(185, 8, 30);
      doc.text('GRAND TOTAL', 17, yPos + 8);
      doc.text(`${summaryMetrics.itemsSold} Items`, 146, yPos + 8);
      doc.text(`Rs. ${summaryMetrics.totalSales.toLocaleString('en-IN')}`, 163, yPos + 8);

      // Page Numbers
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(
          `A1 MOBILES Sales Report • Page ${i} of ${pageCount}`,
          pageWidth / 2,
          pageHeight - 8,
          { align: 'center' }
        );
      }

      const cleanDateSlug = activePeriodLabel.replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`A1_Mobiles_Sales_Report_${cleanDateSlug}.pdf`);
      setStatusMessage?.('Sales Report PDF downloaded successfully');
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      setStatusMessage?.('Could not generate PDF report');
    }
  };

  // =========================================================
  // EXPORT 2: DOWNLOAD MULTI-SHEET EXCEL (.XLSX)
  // =========================================================
  const handleDownloadExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: Sales Summary
      const summarySheetData = [
        ['A1 MOBILES - SALES PERFORMANCE REPORT'],
        ['Report Period Mode', periodMode],
        ['Selected Period', activePeriodLabel],
        ['Branch Filter', selectedBranchLabel],
        ['Staff Filter', selectedStaffLabel],
        ['Generated At', new Date().toLocaleString('en-IN')],
        [],
        ['Metric', 'Value'],
        ['Total Sales (INR)', summaryMetrics.totalSales],
        ['Total Invoices', summaryMetrics.invoices],
        ['Total Items Sold', summaryMetrics.itemsSold],
        ['Total Discount (INR)', summaryMetrics.discount],
      ];
      const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetData);
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Sales Summary');

      // Sheet 2: Payment Breakdown
      const paymentSheetData = [
        ['Payment Mode', 'Amount (INR)', 'Share (%)'],
        ['Cash', summaryMetrics.cash, `${summaryMetrics.cashPct}%`],
        ['UPI', summaryMetrics.upi, `${summaryMetrics.upiPct}%`],
        ['Card', summaryMetrics.card, `${summaryMetrics.cardPct}%`],
        ['Credit', summaryMetrics.credit, `${summaryMetrics.creditPct}%`],
        ['Total Payment', summaryMetrics.totalPayment, '100%'],
      ];
      const wsPayment = XLSX.utils.aoa_to_sheet(paymentSheetData);
      XLSX.utils.book_append_sheet(wb, wsPayment, 'Payment Breakdown');

      // Sheet 3: Sales Transactions
      const txnHeaders = [
        'Invoice No',
        'Date',
        'Customer Name',
        'Customer Phone',
        'Products / Items',
        'Items Count',
        'Discount (INR)',
        'Amount (INR)',
        'Payment Mode',
        'Staff Name',
        'Branch',
      ];
      const txnRows = periodFilteredSales.map((r) => [
        r.invoiceNo,
        r.displayDate,
        r.customerName,
        r.customerPhone || '-',
        r.productSummary,
        r.itemsCount,
        r.discount,
        r.amount,
        r.paymentMode,
        r.staffName,
        r.branchName,
      ]);
      const wsTxns = XLSX.utils.aoa_to_sheet([txnHeaders, ...txnRows]);
      XLSX.utils.book_append_sheet(wb, wsTxns, 'Sales Transactions');

      // Sheet 4: Staff Wise Sales
      const staffHeaders = [
        'Staff ID',
        'Staff Name',
        'Branch',
        'Invoices',
        'Items Sold',
        'Discount (INR)',
        'Total Sales (INR)',
      ];
      const staffDataRows = staffWiseRows.map((s) => [
        s.staffId,
        s.staffName,
        s.branchName,
        s.invoices,
        s.itemsSold,
        s.discount,
        s.totalSales,
      ]);
      const wsStaff = XLSX.utils.aoa_to_sheet([staffHeaders, ...staffDataRows]);
      XLSX.utils.book_append_sheet(wb, wsStaff, 'Staff Wise Sales');

      // Sheet 5: Product Wise Sales
      const prodHeaders = [
        'Product / Item Name',
        'Category',
        'Invoices',
        'Quantity Sold',
        'Total Sales (INR)',
      ];
      const prodDataRows = productWiseRows.map((p) => [
        p.productName,
        p.category,
        p.invoices,
        p.qtySold,
        p.totalSales,
      ]);
      const wsProd = XLSX.utils.aoa_to_sheet([prodHeaders, ...prodDataRows]);
      XLSX.utils.book_append_sheet(wb, wsProd, 'Product Wise Sales');

      const cleanDateSlug = activePeriodLabel.replace(/[^a-zA-Z0-9]/g, '_');
      XLSX.writeFile(wb, `A1_Mobiles_Sales_Report_${cleanDateSlug}.xlsx`);
      setStatusMessage?.('Sales Report Excel (.xlsx) downloaded successfully');
    } catch (err) {
      console.error('Failed to generate Excel:', err);
      setStatusMessage?.('Could not generate Excel report');
    }
  };

  // =========================================================
  // SVG DONUT CHART SEGMENTS CALCULATION
  // =========================================================
  const donutSegments = useMemo(() => {
    const radius = 42;
    const circumference = 2 * Math.PI * radius;
    const total = summaryMetrics.totalPayment;

    if (total <= 0) {
      return {
        radius,
        circumference,
        isEmpty: true,
        arcs: [] as Array<{ color: string; strokeDasharray: string; strokeDashoffset: number }>,
      };
    }

    const slices = [
      { key: 'Cash', amount: summaryMetrics.cash, color: '#22C55E' }, // Green
      { key: 'UPI', amount: summaryMetrics.upi, color: '#9333EA' }, // Purple
      { key: 'Card', amount: summaryMetrics.card, color: '#2563EB' }, // Blue
      { key: 'Credit', amount: summaryMetrics.credit, color: '#EC4899' }, // Pink
    ].filter((s) => s.amount > 0);

    let accumulatedAngle = 0; // fraction 0..1
    const arcs = slices.map((slice) => {
      const fraction = slice.amount / total;
      const arcLength = fraction * circumference;
      const dashArray = `${arcLength} ${circumference - arcLength}`;
      const dashOffset = -accumulatedAngle * circumference;
      accumulatedAngle += fraction;
      return {
        color: slice.color,
        strokeDasharray: dashArray,
        strokeDashoffset: dashOffset,
      };
    });

    return {
      radius,
      circumference,
      isEmpty: false,
      arcs,
    };
  }, [summaryMetrics]);

  // Payment pill styling helper for the table
  const renderPaymentBadge = (mode: CanonicalPaymentMode) => {
    if (mode === 'Cash') {
      return (
        <span className="inline-flex items-center justify-center min-w-[56px] px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10.5px] font-extrabold shadow-2xs">
          Cash
        </span>
      );
    }
    if (mode === 'UPI') {
      return (
        <span className="inline-flex items-center justify-center min-w-[56px] px-2.5 py-0.5 rounded-full bg-[#F3E8FF] text-[#7E22CE] text-[10.5px] font-extrabold shadow-2xs">
          UPI
        </span>
      );
    }
    if (mode === 'Card') {
      return (
        <span className="inline-flex items-center justify-center min-w-[56px] px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-[10.5px] font-extrabold shadow-2xs">
          Card
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center min-w-[56px] px-2.5 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] text-[10.5px] font-extrabold shadow-2xs">
        Credit
      </span>
    );
  };

  return (
    <div
      id="sales-reports-page-root"
      className="w-full min-h-screen bg-gradient-to-b from-[#FFEAF1] via-[#FFF2F6] to-[#FCEBF1] text-[#0F172A] select-none flex flex-col relative font-sans overflow-x-hidden"
    >
      {/* MAIN MOBILE CONTAINER */}
      <div className="w-full max-w-[430px] mx-auto pb-28 relative">
        {/* ========================================================= */}
        {/* 1. HEADER BANNER (EXACT REFERENCE REPLICA)                */}
        {/* ========================================================= */}
        <header
          id="sales-reports-header"
          className="relative w-full h-[112px] bg-gradient-to-r from-[#D31027] via-[#E30613] to-[#F43F6E] overflow-hidden select-none"
        >
          <svg
            viewBox="0 0 430 112"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <linearGradient id="reportsWaveLeft" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <stop offset="58%" stopColor="#FFD6E2" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#FF9BB8" stopOpacity="0.50" />
              </linearGradient>
              <linearGradient id="reportsWaveMid" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#FF85A9" stopOpacity="0.05" />
              </linearGradient>
            </defs>
            <path
              d="M0,0 L158,0 C145,45 130,78 112,112 L0,112 Z"
              fill="url(#reportsWaveLeft)"
            />
            <path
              d="M128,0 L235,0 C205,36 185,78 160,112 L96,112 C112,78 130,38 128,0 Z"
              fill="url(#reportsWaveMid)"
            />
            <path
              d="M270,0 L430,0 L430,88 C365,72 320,38 270,0 Z"
              fill="rgba(255,255,255,0.14)"
            />
          </svg>

          <div className="relative z-10 flex items-center justify-between px-3 pt-3">
            {/* Left group: Back button + Original A1 Logo + Divider + Title */}
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={onBack}
                className="w-[38px] h-[38px] rounded-[13px] bg-white/90 hover:bg-white active:scale-95 transition-all shadow-[0_4px_14px_rgba(227,6,19,0.2)] border border-white flex items-center justify-center text-[#E30613] cursor-pointer shrink-0"
                title="Back to Sales Dashboard"
                aria-label="Back to Sales Dashboard"
              >
                <ArrowLeft size={19} strokeWidth={2.7} />
              </button>

              <img
                src={logoUrl}
                alt="A1 MOBILES"
                className="h-[46px] w-auto object-contain shrink-0 drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]"
              />

              {/* Subtle vertical divider matching reference image */}
              <div className="w-[1.5px] h-9 bg-[#990014]/35 shrink-0 mx-0.5 rounded-full" />

              <div className="text-left min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-[20px] font-black text-white tracking-tight leading-none drop-shadow-[0_1px_4px_rgba(153,0,20,0.35)] truncate">
                    Sales Reports
                  </h1>
                </div>
                <p className="text-[10.5px] font-medium text-white/95 mt-1 leading-tight tracking-tight truncate">
                  Analyze your sales performance
                </p>
              </div>
            </div>

            {/* Right icon: Outlined Report Document with Bar Chart matching reference image */}
            <div className="shrink-0 pl-1 flex flex-col items-end gap-1">
              <div className="w-[40px] h-[44px] flex items-center justify-center text-white drop-shadow-[0_2px_6px_rgba(153,0,20,0.35)]">
                <svg
                  viewBox="0 0 36 40"
                  fill="none"
                  className="w-[36px] h-[40px]"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M7 3H23L31 11V35C31 36.6569 29.6569 38 28 38H7C5.34315 38 4 36.6569 4 35V6C4 4.34315 5.34315 3 7 3Z"
                    stroke="white"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M22 3V11H30"
                    stroke="white"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <rect x="10" y="23" width="3.2" height="9" rx="1" fill="white" />
                  <rect x="16.4" y="17" width="3.2" height="15" rx="1" fill="white" />
                  <rect x="22.8" y="20" width="3.2" height="12" rx="1" fill="white" />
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
            {(['Daily', 'Custom', 'Monthly', 'Yearly'] as ReportPeriodMode[]).map((mode, idx) => {
              const isActive = periodMode === mode;
              return (
                <React.Fragment key={mode}>
                  {idx > 0 && !isActive && periodMode !== (['Daily', 'Custom', 'Monthly', 'Yearly'][idx - 1]) && (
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
            })}
          </div>

          {/* --------------------------------------------------------- */}
          {/* 3. DATE FILTER & ADDITIONAL FILTERS CARD                  */}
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

                {/* Interactive Date Selector Pill */}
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
                                  setQuickFilter(
                                    e.target.value === todayIso ? 'Today' : null
                                  );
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

            {/* Subtle horizontal divider */}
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
                    userLockedBranch ? 'opacity-90 cursor-default' : 'cursor-pointer hover:border-[#E30613]/50'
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
                        { id: 'main_branch', label: 'Valavanur Branch' },
                        { id: 'branch_2', label: 'Koliyanur Branch' },
                      ].map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setSelectedBranchFilter(b.id);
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
                  <span className=" whitespace-nowrap">Generate Report</span>
                </button>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 4. SALES SUMMARY CARDS (4 PASTEL CARDS IN 1 ROW)          */}
          {/* --------------------------------------------------------- */}
          <div className="grid grid-cols-4 gap-2">
            {/* Total Sales */}
            <div className="rounded-[18px] p-2 bg-gradient-to-br from-[#EEFCF0] via-[#E2FBE6] to-[#D2F7D9] border border-white shadow-[0_6px_16px_rgba(22,163,74,0.10)] flex items-center gap-1.5 min-w-0">
              <div className="w-[30px] h-[30px] rounded-full bg-[#DCFCE7] border border-white flex items-center justify-center text-[#16A34A] shrink-0 shadow-2xs">
                <ShoppingCart className="w-4 h-4" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-bold text-slate-700 leading-tight truncate">
                  Total Sales
                </div>
                <div className="text-[12.5px] font-black text-[#0F172A] tracking-tight leading-tight mt-0.5 truncate">
                  ₹{summaryMetrics.totalSales.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Invoices */}
            <div className="rounded-[18px] p-2 bg-gradient-to-br from-[#EEF5FF] via-[#E2EEFF] to-[#D4E5FF] border border-white shadow-[0_6px_16px_rgba(37,99,235,0.10)] flex items-center gap-1.5 min-w-0">
              <div className="w-[30px] h-[30px] rounded-full bg-[#DBEAFE] border border-white flex items-center justify-center text-[#2563EB] shrink-0 shadow-2xs">
                <FileText className="w-4 h-4" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-bold text-slate-700 leading-tight truncate">
                  Invoices
                </div>
                <div className="text-[13px] font-black text-[#0F172A] tracking-tight leading-tight mt-0.5 truncate">
                  {summaryMetrics.invoices}
                </div>
              </div>
            </div>

            {/* Items Sold */}
            <div className="rounded-[18px] p-2 bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7] to-[#FDE68A]/70 border border-white shadow-[0_6px_16px_rgba(217,119,6,0.10)] flex items-center gap-1.5 min-w-0">
              <div className="w-[30px] h-[30px] rounded-full bg-[#FEF3C7] border border-white flex items-center justify-center text-[#D97706] shrink-0 shadow-2xs">
                <Package className="w-4 h-4" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-bold text-slate-700 leading-tight truncate">
                  Items Sold
                </div>
                <div className="text-[13px] font-black text-[#0F172A] tracking-tight leading-tight mt-0.5 truncate">
                  {summaryMetrics.itemsSold}
                </div>
              </div>
            </div>

            {/* Discount */}
            <div className="rounded-[18px] p-2 bg-gradient-to-br from-[#F8F0FF] via-[#F1E4FF] to-[#E6D4FF] border border-white shadow-[0_6px_16px_rgba(147,51,234,0.10)] flex items-center gap-1.5 min-w-0">
              <div className="w-[30px] h-[30px] rounded-full bg-[#F3E8FF] border border-white flex items-center justify-center text-[#9333EA] shrink-0 shadow-2xs">
                <BadgePercent className="w-4 h-4" strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-bold text-slate-700 leading-tight truncate">
                  Discount
                </div>
                <div className="text-[12.5px] font-black text-[#0F172A] tracking-tight leading-tight mt-0.5 truncate">
                  ₹{summaryMetrics.discount.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 5. PAYMENT BREAKDOWN SECTION                              */}
          {/* --------------------------------------------------------- */}
          <div
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-full bg-white/88 border border-white rounded-[22px] p-3 shadow-[0_8px_24px_rgba(227,6,19,0.08)] space-y-2.5"
          >
            {/* Header Row */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#E30613]" strokeWidth={2.4} />
                <h2 className="text-[13.5px] font-black text-[#7A0916] tracking-tight">
                  Payment Breakdown
                </h2>
              </div>
              <div className="px-3 py-1 rounded-full bg-[#FFE4EC] border border-rose-200/80 text-[11.5px] font-black text-[#99081B]">
                Total: ₹{summaryMetrics.totalPayment.toLocaleString('en-IN')}
              </div>
            </div>

            {/* 4 Payment Cards Row */}
            <div className="grid grid-cols-4 gap-2">
              {/* Cash */}
              <div className="rounded-[15px] p-2 bg-gradient-to-br from-[#EEFCF0] to-[#DCFCE7] border border-white shadow-2xs flex items-center gap-1.5 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-white/80 flex items-center justify-center text-[#16A34A] shrink-0">
                  <Banknote className="w-3.5 h-3.5" strokeWidth={2.4} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[9px] font-bold text-slate-700 leading-none">Cash</div>
                  <div className="text-[11px] font-black text-[#0F172A] tracking-tight mt-0.5 truncate">
                    ₹{summaryMetrics.cash.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* UPI */}
              <div className="rounded-[15px] p-2 bg-gradient-to-br from-[#F6EEFF] to-[#EDE0FF] border border-white shadow-2xs flex items-center gap-1.5 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-white/80 flex items-center justify-center text-[#9333EA] shrink-0">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    className="w-3.5 h-3.5"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polygon points="6 3 20 12 6 21 6 3" />
                    <path d="M10 7l8 5-8 5" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[9px] font-bold text-slate-700 leading-none">UPI</div>
                  <div className="text-[11px] font-black text-[#0F172A] tracking-tight mt-0.5 truncate">
                    ₹{summaryMetrics.upi.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Card */}
              <div className="rounded-[15px] p-2 bg-gradient-to-br from-[#EEF5FF] to-[#DBEAFE] border border-white shadow-2xs flex items-center gap-1.5 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-white/80 flex items-center justify-center text-[#2563EB] shrink-0">
                  <CreditCard className="w-3.5 h-3.5" strokeWidth={2.4} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[9px] font-bold text-slate-700 leading-none">Card</div>
                  <div className="text-[11px] font-black text-[#0F172A] tracking-tight mt-0.5 truncate">
                    ₹{summaryMetrics.card.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Credit */}
              <div className="rounded-[15px] p-2 bg-gradient-to-br from-[#FFF0F5] to-[#FFE0EB] border border-white shadow-2xs flex items-center gap-1.5 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-white/80 flex items-center justify-center text-[#E11D48] shrink-0">
                  <Briefcase className="w-3.5 h-3.5" strokeWidth={2.4} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[9px] font-bold text-slate-700 leading-none">Credit</div>
                  <div className="text-[11px] font-black text-[#0F172A] tracking-tight mt-0.5 truncate">
                    ₹{summaryMetrics.credit.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 6. ANALYTICS SECTION (Sales Trend & Payment Share)        */}
          {/* --------------------------------------------------------- */}
          <div className="grid grid-cols-12 gap-2.5">
            {/* Left Card: Sales Trend Bar Chart */}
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
                  Sales Trend
                </h3>
              </div>

              {/* Chart Container */}
              <div className="flex items-stretch h-[128px] pt-2">
                {/* Y-Axis Labels */}
                <div className="flex flex-col justify-between pr-1.5 pb-4 text-[8px] font-bold text-slate-600 text-right select-none">
                  {salesTrendData.yTicks.map((t, i) => (
                    <span key={i} className="leading-none">
                      {t}
                    </span>
                  ))}
                </div>

                {/* Bars Area */}
                <div className="flex-1 flex flex-col justify-end relative">
                  {/* Subtle horizontal grid lines */}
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
                    {salesTrendData.bars.map((bar, idx) => {
                      const ratio =
                        salesTrendData.yMax > 0
                          ? Math.min(1, bar.value / salesTrendData.yMax)
                          : 0;
                      const heightPct = bar.value > 0 ? Math.max(12, Math.round(ratio * 100)) : 4;

                      return (
                        <div
                          key={idx}
                          className="flex flex-col items-center justify-end h-full min-w-0"
                        >
                          <span
                            className={`text-[7.5px] font-black leading-none mb-1 tracking-tighter ${
                              bar.isHighlight ? 'text-[#0F172A]' : 'text-slate-700'
                            }`}
                          >
                            {formatCompactK(bar.value)}
                          </span>
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-[19px] rounded-t-[4px] transition-all duration-300 ${
                              bar.isHighlight
                                ? 'bg-gradient-to-b from-[#FF0828] via-[#F43F5E] to-[#FDA4AF] shadow-[0_2px_8px_rgba(227,6,19,0.3)] border-b-2 border-[#E30613]'
                                : 'bg-gradient-to-b from-[#FF7597] via-[#FFA6BE] to-[#FFE0E9]'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* X-Axis Date Labels */}
                  <div className="grid grid-cols-7 gap-0.5 pt-1">
                    {salesTrendData.bars.map((bar, idx) => (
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

            {/* Right Card: Payment Share Donut Chart */}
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
                  Payment Share
                </h3>
              </div>

              <div className="flex items-center justify-between gap-1.5 my-auto py-1">
                {/* Donut SVG */}
                <div className="relative w-[96px] h-[96px] shrink-0 flex items-center justify-center">
                  <svg
                    viewBox="0 0 108 108"
                    className="w-full h-full -rotate-90 transform overflow-visible"
                  >
                    <circle
                      cx="54"
                      cy="54"
                      r={donutSegments.radius}
                      fill="transparent"
                      stroke="#F1F5F9"
                      strokeWidth="17"
                    />
                    {donutSegments.arcs.map((arc, i) => (
                      <circle
                        key={i}
                        cx="54"
                        cy="54"
                        r={donutSegments.radius}
                        fill="transparent"
                        stroke={arc.color}
                        strokeWidth="17"
                        strokeDasharray={arc.strokeDasharray}
                        strokeDashoffset={arc.strokeDashoffset}
                        className="transition-all duration-300"
                      />
                    ))}
                  </svg>

                  {/* Center Total Label */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                    <span className="text-[10.5px] font-black text-[#0F172A] leading-none tracking-tight">
                      ₹{summaryMetrics.totalSales.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[7.5px] font-bold text-slate-600 mt-0.5 leading-none">
                      Total Sales
                    </span>
                  </div>
                </div>

                {/* Percentage Breakdown Legend */}
                <div className="flex-1 min-w-0 divide-y divide-rose-100/90">
                  <div className="flex items-center justify-between py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] shrink-0" />
                      <span className="text-[9.5px] font-bold text-slate-800 truncate">Cash</span>
                    </div>
                    <span className="text-[9.5px] font-black text-slate-900">
                      {summaryMetrics.cashPct}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#9333EA] shrink-0" />
                      <span className="text-[9.5px] font-bold text-slate-800 truncate">UPI</span>
                    </div>
                    <span className="text-[9.5px] font-black text-slate-900">
                      {summaryMetrics.upiPct}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] shrink-0" />
                      <span className="text-[9.5px] font-bold text-slate-800 truncate">Card</span>
                    </div>
                    <span className="text-[9.5px] font-black text-slate-900">
                      {summaryMetrics.cardPct}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#EC4899] shrink-0" />
                      <span className="text-[9.5px] font-bold text-slate-800 truncate">Credit</span>
                    </div>
                    <span className="text-[9.5px] font-black text-slate-900">
                      {summaryMetrics.creditPct}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 7. SALES DETAILS TABS (Recent Sales | Staff Wise | Product Wise) */}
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
              onClick={() => setDetailsTab('recent')}
              className={`flex-1 py-2 px-2 rounded-[14px] flex items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all cursor-pointer ${
                detailsTab === 'recent'
                  ? 'bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white shadow-[0_4px_12px_rgba(227,6,19,0.3)]'
                  : 'text-[#1E293B] hover:bg-rose-50/70'
              }`}
            >
              <List
                className={`w-3.5 h-3.5 ${
                  detailsTab === 'recent' ? 'text-white' : 'text-[#E30613]'
                }`}
                strokeWidth={2.5}
              />
              <span>Recent Sales</span>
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
              onClick={() => setDetailsTab('product')}
              className={`flex-1 py-2 px-2 rounded-[14px] flex items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all cursor-pointer ${
                detailsTab === 'product'
                  ? 'bg-gradient-to-r from-[#F41F4E] via-[#E30613] to-[#C90822] text-white shadow-[0_4px_12px_rgba(227,6,19,0.3)]'
                  : 'text-[#1E293B] hover:bg-rose-50/70'
              }`}
            >
              <Package
                className={`w-3.5 h-3.5 ${
                  detailsTab === 'product' ? 'text-white' : 'text-[#E30613]'
                }`}
                strokeWidth={2.4}
              />
              <span>Product Wise</span>
            </button>
          </div>

          {/* --------------------------------------------------------- */}
          {/* 8. SALES TABLE CARD                                       */}
          {/* --------------------------------------------------------- */}
          <div
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-full bg-white/92 border border-white rounded-[22px] overflow-hidden shadow-[0_10px_28px_rgba(227,6,19,0.09)]"
          >
            {/* TAB 1: RECENT SALES TABLE */}
            {detailsTab === 'recent' && (
              <div>
                {/* Crimson Table Header */}
                <div className="grid grid-cols-12 items-center px-3 py-2.5 bg-gradient-to-r from-[#B8061C] via-[#CF0A24] to-[#A50519] text-white text-[10.5px] font-extrabold tracking-tight">
                  <div className="col-span-3 text-left">Invoice No</div>
                  <div className="col-span-2 text-left">Date</div>
                  <div className="col-span-2 text-left pl-1">Customer</div>
                  <div className="col-span-1 text-center">Items</div>
                  <div className="col-span-2 text-right pr-1">Amount</div>
                  <div className="col-span-2 text-center">Payment</div>
                </div>

                {/* Table Body */}
                <div className="divide-y divide-rose-100/90">
                  {paginatedRecentSales.length === 0 ? (
                    <div className="py-8 px-4 text-center">
                      <p className="text-[12px] font-extrabold text-slate-600">
                        No sales records found for {activePeriodLabel}
                      </p>
                      <p className="text-[10.5px] font-medium text-slate-400 mt-0.5">
                        Try selecting another date, Quick Filter, or All Branches.
                      </p>
                    </div>
                  ) : (
                    paginatedRecentSales.map((row, idx) => (
                      <div
                        key={`${row.id || 'srow'}-${idx}`}
                        onClick={() => onSelectTransaction?.(row.rawTxn)}
                        className={`grid grid-cols-12 items-center px-3 py-2.5 text-[10.5px] transition-colors ${
                          onSelectTransaction
                            ? 'hover:bg-rose-50/60 cursor-pointer'
                            : 'hover:bg-rose-50/40'
                        }`}
                      >
                        {/* Invoice No with Red Document Icon */}
                        <div className="col-span-3 flex items-center gap-1.5 min-w-0 pr-1">
                          <div className="w-4 h-4 rounded-[4px] bg-rose-50 border border-rose-200 flex items-center justify-center text-[#E30613] shrink-0">
                            <FileText className="w-2.5 h-2.5" strokeWidth={2.6} />
                          </div>
                          <span className="font-chuck-noon font-bold text-[#0F172A] tracking-tight truncate text-[10px]">
                            {row.invoiceNo}
                          </span>
                        </div>

                        {/* Date */}
                        <div className="col-span-2 text-[9.5px] font-semibold text-slate-700 truncate">
                          {row.displayDate}
                        </div>

                        {/* Customer */}
                        <div className="col-span-2 pl-1 font-extrabold text-[#0F172A] truncate text-[10.5px]">
                          {row.customerName}
                        </div>

                        {/* Items */}
                        <div className="col-span-1 text-center font-extrabold text-[#0F172A]">
                          {row.itemsCount}
                        </div>

                        {/* Amount */}
                        <div className="col-span-2 text-right pr-1 font-black text-[#0F172A]">
                          ₹{row.amount.toLocaleString('en-IN')}
                        </div>

                        {/* Payment Pill */}
                        <div className="col-span-2 flex justify-center">
                          {renderPaymentBadge(row.paymentMode)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: STAFF WISE TABLE */}
            {detailsTab === 'staff' && (
              <div>
                <div className="grid grid-cols-12 items-center px-3 py-2.5 bg-gradient-to-r from-[#B8061C] via-[#CF0A24] to-[#A50519] text-white text-[10.5px] font-extrabold tracking-tight">
                  <div className="col-span-4 text-left">Staff Name</div>
                  <div className="col-span-3 text-left">Branch</div>
                  <div className="col-span-1 text-center">Inv</div>
                  <div className="col-span-1 text-center">Items</div>
                  <div className="col-span-3 text-right">Total Sales</div>
                </div>
                <div className="divide-y divide-rose-100/90">
                  {paginatedStaffRows.length === 0 ? (
                    <div className="py-8 px-4 text-center text-[12px] font-extrabold text-slate-600">
                      No staff sales data for {activePeriodLabel}
                    </div>
                  ) : (
                    paginatedStaffRows.map((st) => (
                      <div
                        key={st.staffId}
                        className="grid grid-cols-12 items-center px-3 py-2.5 text-[10.5px] hover:bg-rose-50/40"
                      >
                        <div className="col-span-4 font-black text-[#0F172A] truncate">
                          {st.staffName}
                        </div>
                        <div className="col-span-3 text-[10px] font-semibold text-slate-600 truncate">
                          {st.branchName}
                        </div>
                        <div className="col-span-1 text-center font-bold text-slate-800">
                          {st.invoices}
                        </div>
                        <div className="col-span-1 text-center font-bold text-slate-800">
                          {st.itemsSold}
                        </div>
                        <div className="col-span-3 text-right font-black text-[#E30613]">
                          ₹{st.totalSales.toLocaleString('en-IN')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: PRODUCT WISE TABLE */}
            {detailsTab === 'product' && (
              <div>
                <div className="grid grid-cols-12 items-center px-3 py-2.5 bg-gradient-to-r from-[#B8061C] via-[#CF0A24] to-[#A50519] text-white text-[10.5px] font-extrabold tracking-tight">
                  <div className="col-span-5 text-left">Product / Model</div>
                  <div className="col-span-2 text-left">Category</div>
                  <div className="col-span-2 text-center">Qty Sold</div>
                  <div className="col-span-3 text-right">Total Sales</div>
                </div>
                <div className="divide-y divide-rose-100/90">
                  {paginatedProductRows.length === 0 ? (
                    <div className="py-8 px-4 text-center text-[12px] font-extrabold text-slate-600">
                      No product sales data for {activePeriodLabel}
                    </div>
                  ) : (
                    paginatedProductRows.map((p, i) => (
                      <div
                        key={`${p.productName}-${i}`}
                        className="grid grid-cols-12 items-center px-3 py-2.5 text-[10.5px] hover:bg-rose-50/40"
                      >
                        <div className="col-span-5 font-black text-[#0F172A] truncate pr-1">
                          {p.productName}
                        </div>
                        <div className="col-span-2 text-[9.5px] font-semibold text-slate-600 truncate">
                          {p.category}
                        </div>
                        <div className="col-span-2 text-center font-extrabold text-slate-800">
                          {p.qtySold}
                        </div>
                        <div className="col-span-3 text-right font-black text-[#0F172A]">
                          ₹{p.totalSales.toLocaleString('en-IN')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Pagination Footer (shown when more than 1 page) */}
            {totalPages > 1 && (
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
              {/* PDF Document Icon */}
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
              {/* Excel X Document Icon */}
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
