import React, { useMemo, useState, useCallback } from 'react';
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Transaction, UserProfile } from '../App';
import { AppTopBar } from './AppTopBar';
import { ServiceSummaryCards, ServiceSummaryData } from './ServiceSummaryCards';
import { ClosedMonthFolderCard, ClosedMonthSummary } from './ClosedMonthFolderCard';
import { ClosedMonthArchiveModal, ClosedMonthStaffDetail } from './ClosedMonthArchiveModal';
import { StaffDeliveryPerformanceCard, getAssignedStaffForService } from './StaffDeliveryPerformanceCard';
import { ServiceStatusOverviewCard, StatusOverviewData } from './ServiceStatusOverviewCard';
import { ServiceListCard, ServiceListItem } from './ServiceListCard';
import { ServiceScannerModal } from './ServiceScannerModal';
import { ServiceDetailsFoundModal } from './ServiceDetailsFoundModal';
import { lookupServiceInFirestore, ServiceRecord } from '../services/serviceLookup';
import {
  calculateServiceLifecycleStats,
  getServiceCurrentStatus,
  getServiceReceivedDate,
  formatReceivedDateTime,
  normalizeServiceStatus,
  isServicePending,
  isServiceCompleted,
  isServiceFailed,
  isServiceReady,
  isServiceReturn,
  DateFilterMode,
} from '../utils/serviceLifecycle';
import { recordServiceStatusTransition } from '../utils/serviceTimelineUtils';
import { ServiceReportsPage } from './ServiceReportsPage';
import { AdminBranchSelector } from './AdminBranchSelector';
import { normalizeCanonicalBranch } from '../context/RealtimeDataContext';

export interface ServiceTabViewProps {
  branchAddedTxns?: Transaction[];
  transactions?: Transaction[];
  setTransactions?: React.Dispatch<React.SetStateAction<Transaction[]>>;
  setIsAddRepairOpen?: (val: boolean) => void;
  setShowJobSheet?: (txn: Transaction | null) => void;
  handleCycleStatus?: (id: string) => void;
  setStatusMessage?: (msg: string | null) => void;
  setConfirmModal?: (modal: any) => void;
  setShowReceipt?: React.Dispatch<React.SetStateAction<Transaction | null>>;
  currentUser?: UserProfile | null;
  selectedBranch?: string;
  setSelectedBranch?: (branch: 'all' | 'main_branch' | 'branch_2') => void;
  setActiveTab?: (tab: any) => void;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  onEditService?: (txn: Transaction) => void;
  onNewService?: () => void;
  onOpenMenu?: () => void;
  onOpenStaffPerformance?: () => void;
}

// Helper to parse dates from various formats in transactions
const parseDate = (t: Transaction): Date | null => {
  if (t.createdAt) {
    if (typeof t.createdAt === 'object' && t.createdAt !== null) {
      if ('toDate' in (t.createdAt as any) && typeof (t.createdAt as any).toDate === 'function') {
        try {
          return (t.createdAt as any).toDate();
        } catch {}
      }
      if ('seconds' in (t.createdAt as any) && typeof (t.createdAt as any).seconds === 'number') {
        return new Date((t.createdAt as any).seconds * 1000);
      }
    }
    const d = new Date(t.createdAt);
    if (!isNaN(d.getTime())) return d;
  }
  if (t.date) {
    const cleaned = t.date.split('•')[0].trim();
    const d = new Date(cleaned);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
};

export const ServiceTabView: React.FC<ServiceTabViewProps> = ({
  branchAddedTxns,
  transactions = [],
  setTransactions,
  setIsAddRepairOpen,
  setShowJobSheet,
  handleCycleStatus,
  setStatusMessage,
  setConfirmModal,
  setShowReceipt,
  currentUser,
  selectedBranch,
  setSelectedBranch,
  setActiveTab,
  unreadNotificationsCount = 1,
  onOpenNotifications,
  onEditService,
  onNewService,
  onOpenMenu,
  onOpenStaffPerformance,
}) => {
  // Selected card filter: 'all' | 'this_month' | 'completed' | 'ready' | 'pending' | 'return' | 'failed' | 'customers'
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'this_month' | 'completed' | 'ready' | 'pending' | 'return' | 'failed' | 'customers'>('all');

  // Selected staff filter from Staff Delivery Performance card
  const [selectedStaff, setSelectedStaff] = useState<string | null>(null);
  const [isServiceReportsOpen, setIsServiceReportsOpen] = useState(false);

  // Date Filter Mode for Status Overview (Today, This Month, Selected Date, All)
  const [statusFilterMode, setStatusFilterMode] = useState<DateFilterMode>('this_month');
  const [statusCustomDate, setStatusCustomDate] = useState<string>('');

  // Active Month Selector for the 4 Summary Metric Cards (Defaults to Current Month YYYY-MM)
  const [selectedSummaryMonth, setSelectedSummaryMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  // Closed Month Folder Modal State
  const [isClosedMonthModalOpen, setIsClosedMonthModalOpen] = useState(false);
  const [selectedClosedMonthId, setSelectedClosedMonthId] = useState<string | undefined>(undefined);

  // Barcode Scanner and Service Details state
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [scannedServiceId, setScannedServiceId] = useState('');
  const [scannedServiceRecord, setScannedServiceRecord] = useState<ServiceRecord | null>(null);
  const [isSearchingFirestore, setIsSearchingFirestore] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearchNotFound, setIsSearchNotFound] = useState(false);

  // Filter raw transactions to get all service-related jobs, sorted newest first
  const serviceTxns = useMemo(() => {
    const rawList = transactions && transactions.length > 0 ? transactions : (branchAddedTxns || []);
    const branchFiltered = selectedBranch && selectedBranch !== 'all'
      ? rawList.filter((t) => {
          const targetBranch = normalizeCanonicalBranch(selectedBranch);
          const txnBranch = t.branch ? normalizeCanonicalBranch(t.branch) : 'main_branch';
          return txnBranch === 'all' || txnBranch === targetBranch;
        })
      : rawList;

    const filtered = branchFiltered.filter((t) => {
      // Exclude sale transactions, invoices, and orders completely from service list
      if (
        t.type === 'sale' ||
        t.isSale ||
        (t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD')))
      ) {
        return false;
      }

      const cat = String(t.category || '').toLowerCase();
      const type = String(t.serviceType || t.type || '').toLowerCase();
      const id = String(t.id || '').toLowerCase();
      const srvId = String((t as any).serviceJobId || '').toLowerCase();
      return (
        cat === 'service' ||
        cat === 'repair' ||
        type === 'service' ||
        type === 'repair' ||
        id.startsWith('srv') ||
        id.startsWith('ser') ||
        id.startsWith('js') ||
        id.startsWith('job') ||
        id.startsWith('sv') ||
        srvId.startsWith('srv') ||
        srvId.startsWith('sv')
      );
    });

    // Sort newest first by received date / createdAt
    return filtered.sort((a, b) => {
      const dateA = (getServiceReceivedDate(a) || parseDate(a))?.getTime() || 0;
      const dateB = (getServiceReceivedDate(b) || parseDate(b))?.getTime() || 0;
      if (dateB !== dateA) return dateB - dateA;
      return String(b.id || '').localeCompare(String(a.id || ''));
    });
  }, [branchAddedTxns, transactions, selectedBranch]);

  // Collect all available months from all service transactions (latest first)
  const availableSummaryMonths = useMemo(() => {
    const monthsSet = new Set<string>();
    const now = new Date();
    const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    monthsSet.add(currentYM);

    serviceTxns.forEach((t) => {
      const d = getServiceReceivedDate(t) || parseDate(t);
      if (d) {
        monthsSet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      }
    });

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    return Array.from(monthsSet)
      .sort((a, b) => b.localeCompare(a))
      .map((ym) => {
        const [yStr, mStr] = ym.split('-');
        const idx = parseInt(mStr, 10) - 1;
        const name = monthNames[idx] || ym;
        return {
          id: ym,
          label: `${name} ${yStr}${ym === currentYM ? ' (Current)' : ''}`,
          shortLabel: `${name.slice(0, 3)} ${yStr}`,
        };
      });
  }, [serviceTxns]);

  // Current YYYY-MM for closed months boundary
  const currentYM = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  // Authorized staff list for Closed Month staff breakdown with photos
  const branchStaffProfiles = useMemo(() => [
    {
      key: 'arul',
      staffId: 'STF002',
      name: 'Arul',
      role: 'Staff',
      designation: 'Service Technician',
      branchName: 'Valavanur Branch',
      avatar: '/arul.png',
    },
    {
      key: 'krishna',
      staffId: 'STF004',
      name: 'Krishna',
      role: 'Staff',
      designation: 'Service Engineer',
      branchName: 'Valavanur Branch',
      avatar: '/krishna.png',
    },
    {
      key: 'lokesh',
      staffId: 'STF001',
      name: 'Lokesh',
      role: 'Staff',
      designation: 'Sales Specialist',
      branchName: 'Koliyanur Branch',
      avatar: '/lokesh.png',
    },
    {
      key: 'dhinesh',
      staffId: 'STF003',
      name: 'Dhinesh',
      role: 'Staff',
      designation: 'Service Technician',
      branchName: 'Koliyanur Branch',
      avatar: '/dhinesh.png',
    },
  ], []);

  // Helper to determine single, unique staff owner for a service ticket to guarantee 100% tally with zero double-counting
  const getTicketStaffOwnerKey = useCallback((t: Transaction): string => {
    const isGeneric = (s: string) => !s || s === 'auto assign' || s === 'staff' || s === 'admin' || s === 'administrator' || s === 'n/a';

    // 1. Assigned technician in the service entry has highest authority
    const rawTechnician = String((t as any).technician || (t as any).technicianName || '').trim().toLowerCase();
    if (rawTechnician && !isGeneric(rawTechnician)) {
      if (rawTechnician.includes('arul') || rawTechnician.includes('stf002')) return 'arul';
      if (rawTechnician.includes('krishna') || rawTechnician.includes('stf004')) return 'krishna';
      if (rawTechnician.includes('lokesh') || rawTechnician.includes('logesh') || rawTechnician.includes('stf001')) return 'lokesh';
      if (rawTechnician.includes('dhinesh') || rawTechnician.includes('dinesh') || rawTechnician.includes('stf003')) return 'dhinesh';
    }

    // 2. Explicit deliveredBy field
    const rawDeliveredBy = String((t as any).deliveredBy || (t as any).deliveredByName || '').trim().toLowerCase();
    if (rawDeliveredBy && !isGeneric(rawDeliveredBy)) {
      if (rawDeliveredBy.includes('arul') || rawDeliveredBy.includes('stf002')) return 'arul';
      if (rawDeliveredBy.includes('krishna') || rawDeliveredBy.includes('stf004')) return 'krishna';
      if (rawDeliveredBy.includes('lokesh') || rawDeliveredBy.includes('logesh') || rawDeliveredBy.includes('stf001')) return 'lokesh';
      if (rawDeliveredBy.includes('dhinesh') || rawDeliveredBy.includes('dinesh') || rawDeliveredBy.includes('stf003')) return 'dhinesh';
    }

    // 3. Fallback to staffName / createdByName (the intake creator)
    const rawStaffName = String(t.staffName || (t as any).employeeName || (t as any).createdByName || (t as any).createdBy || '').trim().toLowerCase();
    if (rawStaffName && !isGeneric(rawStaffName)) {
      if (rawStaffName.includes('arul') || rawStaffName.includes('stf002')) return 'arul';
      if (rawStaffName.includes('krishna') || rawStaffName.includes('stf004')) return 'krishna';
      if (rawStaffName.includes('lokesh') || rawStaffName.includes('logesh') || rawStaffName.includes('stf001')) return 'lokesh';
      if (rawStaffName.includes('dhinesh') || rawStaffName.includes('dinesh') || rawStaffName.includes('stf003')) return 'dhinesh';
    }

    // 4. Staff ID fields
    const staffId = String((t as any).technicianId || (t as any).deliveredById || t.staffId || (t as any).createdById || '').toUpperCase().trim();
    if (staffId.includes('STF002')) return 'arul';
    if (staffId.includes('STF004')) return 'krishna';
    if (staffId.includes('STF001')) return 'lokesh';
    if (staffId.includes('STF003')) return 'dhinesh';

    // 5. Default by branch
    const b = String(t.branch || '').toLowerCase();
    if (b.includes('valavanur') || b.includes('branch_2') || b === 'vln') return 'arul';
    if (b.includes('koliyanur') || b.includes('main') || b.includes('branch_1') || b === 'kly') return 'dhinesh';

    return 'arul';
  }, []);

  // Compute closed months summaries (Strictly months prior to current month, e.g., October 2026)
  const closedMonthsList = useMemo<ClosedMonthSummary[]>(() => {
    const closed = availableSummaryMonths.filter((m) => m.id < currentYM);

    return closed.map((m) => {
      const [yStr, mStr] = m.id.split('-');
      const y = parseInt(yStr, 10);
      const mIdx = parseInt(mStr, 10) - 1;

      const monthJobs = serviceTxns.filter((t) => {
        const d = getServiceReceivedDate(t) || parseDate(t);
        if (!d) return false;
        return d.getFullYear() === y && d.getMonth() === mIdx;
      });

      const totalServices = monthJobs.length;
      const deliveredCount = monthJobs.filter((t) => isServiceCompleted(getServiceCurrentStatus(t))).length;
      const readyInShopCount = monthJobs.filter((t) => isServiceReady(getServiceCurrentStatus(t))).length;
      const failedInShopCount = monthJobs.filter((t) => isServiceFailed(getServiceCurrentStatus(t))).length;
      const returnCount = monthJobs.filter((t) => isServiceReturn(getServiceCurrentStatus(t))).length;

      // Pending in Shop (strictly calculated so Total = Delivered + Ready + Pending + Failed + Return)
      const pendingCount = Math.max(0, totalServices - (deliveredCount + readyInShopCount + failedInShopCount + returnCount));

      return {
        monthId: m.id,
        label: m.label.replace(' (Current)', ''),
        shortLabel: m.shortLabel,
        totalServices,
        deliveredCount,
        readyInShopCount,
        pendingCount,
        failedInShopCount,
        returnCount,
        isClosed: true,
      };
    });
  }, [availableSummaryMonths, serviceTxns, currentYM]);

  // Compute staff breakdown for each closed month with photos and counts
  const staffDataByClosedMonth = useMemo<Record<string, ClosedMonthStaffDetail[]>>(() => {
    const res: Record<string, ClosedMonthStaffDetail[]> = {};

    closedMonthsList.forEach((cm) => {
      const [yStr, mStr] = cm.monthId.split('-');
      const y = parseInt(yStr, 10);
      const mIdx = parseInt(mStr, 10) - 1;

      const monthJobs = serviceTxns.filter((t) => {
        const d = getServiceReceivedDate(t) || parseDate(t);
        if (!d) return false;
        return d.getFullYear() === y && d.getMonth() === mIdx;
      });

      const staffDetails: ClosedMonthStaffDetail[] = branchStaffProfiles.map((staff) => {
        const staffJobs = monthJobs.filter((t) => getTicketStaffOwnerKey(t) === staff.key);
        const totalAttended = staffJobs.length;
        const deliveredCount = staffJobs.filter((t) => isServiceCompleted(getServiceCurrentStatus(t))).length;
        const readyCount = staffJobs.filter((t) => isServiceReady(getServiceCurrentStatus(t))).length;
        const failedCount = staffJobs.filter((t) => isServiceFailed(getServiceCurrentStatus(t))).length;
        const returnCount = staffJobs.filter((t) => isServiceReturn(getServiceCurrentStatus(t))).length;
        const pendingCount = Math.max(0, totalAttended - (deliveredCount + readyCount + failedCount + returnCount));

        return {
          key: staff.key,
          staffId: staff.staffId,
          name: staff.name,
          role: staff.role,
          designation: staff.designation,
          branchName: staff.branchName,
          avatar: staff.avatar,
          totalAttended,
          deliveredCount,
          readyCount,
          pendingCount,
          returnCount,
          failedCount,
        };
      });

      // Filter and order: staff with attended entries first, then remaining
      res[cm.monthId] = staffDetails.sort((a, b) => b.totalAttended - a.totalAttended || a.name.localeCompare(b.name));
    });

    return res;
  }, [closedMonthsList, serviceTxns, branchStaffProfiles, getTicketStaffOwnerKey]);

  // Compute live summary data and sparkline points for selectedSummaryMonth
  // STRICT MONTH-WISE RULES:
  // - THIS MONTH (SELECTED MONTH) SERVICES = Total service jobs received during selectedSummaryMonth
  // - COMPLETED SERVICES = Services belonging to selectedSummaryMonth that are Delivered
  // - PENDING / READY = Services belonging to selectedSummaryMonth that are Checking + Repairing + Ready
  // - RETURN / FAILED = Services belonging to selectedSummaryMonth that are Return + Failed
  const summaryData = useMemo<ServiceSummaryData>(() => {
    const [selYearStr, selMonthStr] = selectedSummaryMonth.split('-');
    const selYear = parseInt(selYearStr, 10);
    const selMonth = parseInt(selMonthStr, 10) - 1;

    const prevMonthDate = new Date(selYear, selMonth - 1, 1);
    const prevYear = prevMonthDate.getFullYear();
    const prevMonth = prevMonthDate.getMonth();

    let monthServices: Transaction[] = [];
    let prevMonthServicesCount = 0;

    serviceTxns.forEach((t) => {
      const d = getServiceReceivedDate(t) || parseDate(t);
      if (d) {
        if (d.getFullYear() === selYear && d.getMonth() === selMonth) {
          monthServices.push(t);
        } else if (d.getFullYear() === prevYear && d.getMonth() === prevMonth) {
          prevMonthServicesCount++;
        }
      }
    });

    // Total unique service jobs received during selected month
    const thisMonthCount = monthServices.length;

    // Completed: Delivered (strictly of this month)
    const completedServices = monthServices.filter((t) => isServiceCompleted(getServiceCurrentStatus(t)));
    const completedCount = completedServices.length;

    // Ready: Ready for pickup (strictly of this month)
    const readyServices = monthServices.filter((t) => isServiceReady(getServiceCurrentStatus(t)));
    const readyCount = readyServices.length;

    // Pending: Checking + Repairing + Received (strictly of this month)
    const pendingServices = monthServices.filter((t) => isServicePending(getServiceCurrentStatus(t)));
    const pendingCount = pendingServices.length;

    // Return: Return status (strictly of this month)
    const returnServices = monthServices.filter((t) => isServiceReturn(getServiceCurrentStatus(t)));
    const returnCount = returnServices.length;

    // Failed: Failed status (strictly of this month)
    const failedServices = monthServices.filter((t) => isServiceFailed(getServiceCurrentStatus(t)));
    const failedCount = failedServices.length;

    // Urgent: priority high/urgent or pending > 2 days
    const urgentServices = pendingServices.filter((t) => {
      const p = String(t.priority || '').toLowerCase();
      if (p === 'high' || p === 'urgent') return true;
      const d = getServiceReceivedDate(t) || parseDate(t);
      if (d) {
        const diffDays = (Date.now() - d.getTime()) / (1000 * 3600 * 24);
        return diffDays >= 2;
      }
      return false;
    });
    const urgentCount = urgentServices.length;

    // Customers: unique customer phone or name in this month
    const uniqueCustomers = new Set<string>();
    monthServices.forEach((t) => {
      const key = (t.customerMobile && t.customerMobile !== 'N/A') ? t.customerMobile : t.customerName;
      if (key && key.trim()) uniqueCustomers.add(key.trim());
    });
    const customersCount = uniqueCustomers.size;

    // Build 7-day sparkline historical points for this month
    const thisMonthPoints: number[] = [0, 0, 0, 0, 0, 0, 0];
    const completedPoints: number[] = [0, 0, 0, 0, 0, 0, 0];
    const readyPoints: number[] = [0, 0, 0, 0, 0, 0, 0];
    const pendingPoints: number[] = [0, 0, 0, 0, 0, 0, 0];
    const returnPoints: number[] = [0, 0, 0, 0, 0, 0, 0];
    const failedPoints: number[] = [0, 0, 0, 0, 0, 0, 0];
    const customersPoints: number[] = [0, 0, 0, 0, 0, 0, 0];

    // Sample across the month into 7 slices
    const daysInMonth = new Date(selYear, selMonth + 1, 0).getDate();
    const sampleDays = [1, Math.round(daysInMonth * 0.16), Math.round(daysInMonth * 0.33), Math.round(daysInMonth * 0.5), Math.round(daysInMonth * 0.66), Math.round(daysInMonth * 0.83), daysInMonth];

    sampleDays.forEach((targetDay, idx) => {
      const txnsOnDay = monthServices.filter((t) => {
        const d = getServiceReceivedDate(t) || parseDate(t);
        if (!d) return false;
        return d.getDate() <= targetDay;
      });

      thisMonthPoints[idx] = txnsOnDay.length;
      completedPoints[idx] = txnsOnDay.filter((t) => isServiceCompleted(getServiceCurrentStatus(t))).length;
      readyPoints[idx] = txnsOnDay.filter((t) => isServiceReady(getServiceCurrentStatus(t))).length;
      pendingPoints[idx] = txnsOnDay.filter((t) => isServicePending(getServiceCurrentStatus(t))).length;
      returnPoints[idx] = txnsOnDay.filter((t) => isServiceReturn(getServiceCurrentStatus(t))).length;
      failedPoints[idx] = txnsOnDay.filter((t) => isServiceFailed(getServiceCurrentStatus(t))).length;

      const custOnDay = new Set<string>();
      txnsOnDay.forEach((t) => {
        const k = (t.customerMobile && t.customerMobile !== 'N/A') ? t.customerMobile : t.customerName;
        if (k && k.trim()) custOnDay.add(k.trim());
      });
      customersPoints[idx] = custOnDay.size;
    });

    const calcTrend = (curr: number, prev: number) => {
      if (curr === 0 && prev === 0) return '0%';
      if (prev === 0) return curr > 0 ? '+100%' : '0%';
      const pct = Math.round(((curr - prev) / prev) * 100);
      return `${pct >= 0 ? '+' : ''}${pct}%`;
    };

    const thisMonthTrend = calcTrend(thisMonthCount, prevMonthServicesCount);

    const prev3DaysCompleted = completedPoints[0] || 0;
    const last3DaysCompleted = completedPoints[6] || 0;
    const completedTrend = calcTrend(last3DaysCompleted, prev3DaysCompleted);

    const prev3DaysReady = readyPoints[0] || 0;
    const last3DaysReady = readyPoints[6] || 0;
    const readyTrend = calcTrend(last3DaysReady, prev3DaysReady);

    const prev3DaysReturn = returnPoints[0] || 0;
    const last3DaysReturn = returnPoints[6] || 0;
    const returnTrend = calcTrend(last3DaysReturn, prev3DaysReturn);

    const prev3DaysFailed = failedPoints[0] || 0;
    const last3DaysFailed = failedPoints[6] || 0;
    const failedTrend = calcTrend(last3DaysFailed, prev3DaysFailed);

    const prev3DaysCust = customersPoints[0] || 0;
    const last3DaysCust = customersPoints[6] || 0;
    const customersTrend = calcTrend(last3DaysCust, prev3DaysCust);

    return {
      thisMonthCount,
      thisMonthTrend,
      thisMonthPoints,
      completedCount,
      completedTrend,
      completedPoints,
      readyCount,
      readyTrend,
      readyPoints,
      pendingCount,
      urgentCount,
      pendingPoints,
      returnCount,
      returnTrend,
      returnPoints,
      failedCount,
      failedTrend,
      failedPoints,
      customersCount,
      customersTrend,
      customersPoints,
    };
  }, [serviceTxns, selectedSummaryMonth]);

  // Status Overview metrics for ServiceStatusOverviewCard using centralized Lifecycle logic
  const statusOverviewData = useMemo<StatusOverviewData>(() => {
    const stats = calculateServiceLifecycleStats(serviceTxns, statusFilterMode, statusCustomDate);
    return {
      totalReceived: stats.totalReceived,
      periodLabel: stats.periodLabel,
      receivedCount: stats.totalReceived,
      checkingCount: stats.checkingCount,
      checkingPercent: stats.checkingPercent,
      repairingCount: stats.repairingCount,
      repairingPercent: stats.repairingPercent,
      readyCount: stats.readyCount,
      readyPercent: stats.readyPercent,
      failedCount: stats.failedCount,
      failedPercent: stats.failedPercent,
      returnCount: stats.returnCount,
      returnPercent: stats.returnPercent,
      deliveredCount: stats.deliveredCount,
      deliveredPercent: stats.deliveredPercent,
      pendingCount: stats.pendingCount,
      completedCount: stats.completedCount,
      repairedSuccessCount: stats.repairedSuccessCount,
      repairFailedCount: stats.repairFailedCount,
      returnedWithoutRepairCount: stats.returnedWithoutRepairCount,
      notDecidedCount: stats.notDecidedCount,
    };
  }, [serviceTxns, statusFilterMode, statusCustomDate]);

  // Map service transactions to ServiceListCard items
  const serviceListItems = useMemo<ServiceListItem[]>(() => {
    let listToFilter = serviceTxns;

    if (selectedFilter === 'this_month') {
      listToFilter = serviceTxns.filter((t) => {
        const d = getServiceReceivedDate(t) || parseDate(t);
        if (!d) return false;
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return ym === selectedSummaryMonth;
      });
    } else if (selectedFilter === 'completed') {
      listToFilter = serviceTxns.filter((t) => {
        const d = getServiceReceivedDate(t) || parseDate(t);
        if (!d) return false;
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return ym === selectedSummaryMonth && isServiceCompleted(getServiceCurrentStatus(t));
      });
    } else if (selectedFilter === 'ready') {
      listToFilter = serviceTxns.filter((t) => {
        const d = getServiceReceivedDate(t) || parseDate(t);
        if (!d) return false;
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return ym === selectedSummaryMonth && isServiceReady(getServiceCurrentStatus(t));
      });
    } else if (selectedFilter === 'pending') {
      listToFilter = serviceTxns.filter((t) => {
        const d = getServiceReceivedDate(t) || parseDate(t);
        if (!d) return false;
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return ym === selectedSummaryMonth && (isServicePending(getServiceCurrentStatus(t)) || isServiceReady(getServiceCurrentStatus(t)));
      });
    } else if (selectedFilter === 'return') {
      listToFilter = serviceTxns.filter((t) => {
        const d = getServiceReceivedDate(t) || parseDate(t);
        if (!d) return false;
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return ym === selectedSummaryMonth && (isServiceReturn(getServiceCurrentStatus(t)) || isServiceFailed(getServiceCurrentStatus(t)));
      });
    } else if (selectedFilter === 'failed') {
      listToFilter = serviceTxns.filter((t) => {
        const d = getServiceReceivedDate(t) || parseDate(t);
        if (!d) return false;
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return ym === selectedSummaryMonth && isServiceFailed(getServiceCurrentStatus(t));
      });
    } else if (selectedFilter === 'customers') {
      listToFilter = serviceTxns.filter((t) => Boolean(t.customerName || t.customerMobile));
    }

    if (selectedStaff) {
      const lowerStaff = selectedStaff.toLowerCase().trim();
      listToFilter = listToFilter.filter((t) => {
        const assigned = getAssignedStaffForService(t);
        return (
          assigned.name.toLowerCase() === lowerStaff ||
          assigned.aliases.includes(lowerStaff)
        );
      });
    }

    const usedIds = new Set<string>();

    return listToFilter.map((t, idx) => {
      const { dateStr, timeStr } = formatReceivedDateTime(t);
      const currentStat = getServiceCurrentStatus(t);

      const prio = (t.priority === 'High' || t.priority === 'Low' ? t.priority : 'Medium') as 'High' | 'Medium' | 'Low';
      const deviceName = t.model || (t.brand ? `${t.brand} Device` : 'Smartphone Device');
      const complaintText = t.customerComplaint || t.issue || t.remarks || 'General Service / Inspection';
      const techName = t.technician || t.staffName || 'Unassigned';
      const rawImg = t.frontImage || t.backImage || t.damageImage || (t as any).photos?.front || '';

      // Compute standard unique Service ID (SRV + YYMM + SEQ)
      let rawCandidate = String((t as any).serviceJobId || t.serviceId || t.id || '').trim().toUpperCase();
      let uniqueServiceId = '';

      if (/^SRV\d{5,}(?:[A-Z0-9]*)?$/i.test(rawCandidate)) {
        uniqueServiceId = rawCandidate;
      } else if (/^\d{5,}$/.test(rawCandidate)) {
        uniqueServiceId = `SRV${rawCandidate}`;
      } else if (/^(?:SR|SV|JS|JOB)[\-_]?(\d{5,}[A-Z0-9]*)$/i.test(rawCandidate)) {
        uniqueServiceId = `SRV${rawCandidate.replace(/^(?:SR|SV|JS|JOB)[\-_]?/i, '')}`;
      } else {
        const tDate = (t as any).receivedDate || t.date || (t as any).createdAt || '';
        let yymm = '';
        if (typeof tDate === 'string') {
          const match = tDate.match(/(\d{4})[-/](\d{2})/);
          if (match) {
            yymm = match[1].slice(-2) + match[2];
          }
        }
        if (!yymm) {
          const now = new Date();
          const yy = String(now.getFullYear()).slice(-2);
          const mm = String(now.getMonth() + 1).padStart(2, '0');
          yymm = `${yy}${mm}`;
        }
        const seq = String(idx + 1).padStart(2, '0');
        uniqueServiceId = `SRV${yymm}${seq}`;
      }

      // Enforce strict uniqueness across all cards in the list so each card has its own unique barcode
      if (usedIds.has(uniqueServiceId)) {
        const prefix = uniqueServiceId.slice(0, 7);
        let seqNum = idx + 1;
        while (usedIds.has(`${prefix}${String(seqNum).padStart(2, '0')}`)) {
          seqNum++;
        }
        uniqueServiceId = `${prefix}${String(seqNum).padStart(2, '0')}`;
      }
      usedIds.add(uniqueServiceId);

      // Keep serviceJobId synced on transaction record for lookup
      (t as any).serviceJobId = uniqueServiceId;

      return {
        id: t.id || `srv-${idx}`,
        serviceId: uniqueServiceId,
        customerName: t.customerName || 'Walk-in Customer',
        phone: t.customerMobile || 'N/A',
        brand: t.brand || '',
        deviceModel: deviceName,
        title: deviceName,
        complaint: complaintText,
        imei: t.imei || '',
        status: currentStat,
        repairResult: (t as any).repairResult || 'Not Decided Yet',
        remarks: t.remarks || '',
        technicianName: techName,
        dateDay: dateStr,
        dateTime: timeStr,
        scheduleTime: `${dateStr} • ${timeStr}`,
        priority: prio,
        amount: Number(t.price ?? t.repairCost ?? 0),
        price: Number(t.price ?? t.repairCost ?? 0),
        image: rawImg,
        rawTxn: t,
      };
    });
  }, [serviceTxns, selectedFilter, selectedStaff]);

  // Handle card click toggle
  const handleCardClick = (cardType: string) => {
    setSelectedFilter((prev) => (prev === cardType ? 'all' : (cardType as any)));
  };

  // Perform Firestore query for scanned Service ID (Section 5, 6, 14, 15)
  const executeServiceLookup = useCallback(
    async (targetServiceId: string) => {
      setIsSearchingFirestore(true);
      setSearchError(null);
      setIsSearchNotFound(false);
      setScannedServiceRecord(null);

      try {
        const result = await lookupServiceInFirestore(targetServiceId, serviceTxns);
        setIsSearchingFirestore(false);

        if (result.success && result.service) {
          setScannedServiceRecord(result.service);
        } else if (result.isNotFound) {
          setIsSearchNotFound(true);
        } else {
          setSearchError(result.error || 'Unable to load service details. Please check your internet connection.');
        }
      } catch (err: any) {
        setIsSearchingFirestore(false);
        setSearchError('Unable to load service details. Please check your internet connection and try again.');
      }
    },
    [serviceTxns]
  );

  // When a valid barcode is scanned (Section 4 & 5)
  const handleBarcodeDetected = useCallback(
    (detectedId: string) => {
      setScannedServiceId(detectedId);
      setIsScannerOpen(false);
      setIsDetailsModalOpen(true);
      executeServiceLookup(detectedId);
    },
    [executeServiceLookup]
  );

  // Handle "Scan Again" / "Scan Another Service" (Section 19)
  const handleScanAgain = useCallback(() => {
    setIsDetailsModalOpen(false);
    setScannedServiceRecord(null);
    setSearchError(null);
    setIsSearchNotFound(false);
    setIsScannerOpen(true);
  }, []);

  if (isServiceReportsOpen) {
    return (
      <ServiceReportsPage
        onBack={() => setIsServiceReportsOpen(false)}
        transactions={transactions && transactions.length > 0 ? transactions : branchAddedTxns}
        currentUser={currentUser}
        initialBranch={selectedBranch}
        onSelectTransaction={(txn) => {
          if (setShowJobSheet) {
            setShowJobSheet(txn);
          }
        }}
        setStatusMessage={setStatusMessage}
      />
    );
  }

  return (
    <div 
      className="w-full min-h-screen select-none relative flex flex-col justify-between overflow-x-clip font-sans bg-transparent"
    >
      {/* ========================================================= */}
      {/* 1. TOP CONTAINER: TOP NAV BAR & SERVICE DASHBOARD AREA    */}
      {/* ========================================================= */}
      <div 
        className="w-full max-w-[400px] mx-auto px-2.5 sm:px-0 pt-3 sm:pt-5 z-20 space-y-3 mt-2"
      >
        {/* Top Navigation Bar with title "Service Dashboard" */}
        <AppTopBar 
          title="Service Dashboard"
          onNavigate={(tab) => {
            if (tab === 'menu') {
              onOpenMenu?.();
            } else if (tab === 'notifications' && onOpenNotifications) {
              onOpenNotifications();
            } else if (tab === 'profile') {
              setActiveTab?.('profile');
            } else if (setActiveTab) {
              setActiveTab(tab);
            }
          }}
          unreadCount={unreadNotificationsCount}
          currentUser={currentUser}
        />

        {/* Admin-Only Branch Selection for Service Page */}
        <AdminBranchSelector
          currentUser={currentUser}
          selectedBranch={selectedBranch}
          onSelectBranch={(b) => setSelectedBranch?.(b)}
          contextLabel="Service Branch"
        />

        {/* 2x2 Service Dashboard Summary Card Grid with Live Graphs */}
        <ServiceSummaryCards 
          data={summaryData}
          onCardClick={handleCardClick}
          onMenuClick={(cardType) => handleCardClick(cardType)}
          selectedCard={selectedFilter !== 'all' ? selectedFilter : undefined}
          selectedMonth={selectedSummaryMonth}
          availableMonths={availableSummaryMonths}
          onMonthChange={setSelectedSummaryMonth}
        />

        {/* SERVICE REPORTS Button Card (Red & Pink Liquid Glassmorphism) */}
        <button
          id="service-dashboard-reports-btn"
          type="button"
          onClick={() => setIsServiceReportsOpen(true)}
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
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="8" y1="17" x2="8" y2="13" />
                <line x1="12" y1="17" x2="12" y2="10" />
                <line x1="16" y1="17" x2="16" y2="14" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[13.5px] font-black text-[#99081B] tracking-tight leading-none">
                  SERVICE REPORTS
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-100/90 border border-rose-200 text-[8.5px] font-extrabold text-[#E30613] uppercase tracking-wider">
                  Live Sync
                </span>
              </div>
              <p className="text-[10.5px] font-semibold text-slate-600 mt-1 leading-tight truncate">
                Daily, Monthly, Staff &amp; Status Service Analytics • PDF &amp; Excel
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

        {/* Closed Month Archive Folder Card */}
        <ClosedMonthFolderCard
          closedMonths={closedMonthsList}
          onOpenFolder={(monthId) => {
            setSelectedClosedMonthId(monthId);
            setIsClosedMonthModalOpen(true);
          }}
        />

        {/* Staff Delivery Performance Card (Matching uploaded reference design) */}
        <StaffDeliveryPerformanceCard 
          serviceTxns={serviceTxns}
          selectedMonth={selectedSummaryMonth}
          onViewAll={() => {
            if (onOpenStaffPerformance) {
              onOpenStaffPerformance();
            } else if (setActiveTab) {
              setActiveTab('staff_performance');
            }
          }}
          selectedStaff={selectedStaff}
          onSelectStaff={(staffName) => {
            setSelectedStaff((prev) => (prev === staffName ? null : staffName));
          }}
        />

        {/* Status Overview Card with Date Filter Selector */}
        <ServiceStatusOverviewCard 
          data={statusOverviewData} 
          filterMode={statusFilterMode}
          onFilterChange={(mode, customDate) => {
            setStatusFilterMode(mode);
            if (customDate) setStatusCustomDate(customDate);
          }}
          customDate={statusCustomDate}
        />

        {/* Service List Card */}
        <ServiceListCard 
          items={serviceListItems}
          onScanService={() => {
            setScannedServiceRecord(null);
            setSearchError(null);
            setIsSearchNotFound(false);
            setIsScannerOpen(true);
          }}
          onBarcodeClick={(barcodeId) => {
            handleBarcodeDetected(barcodeId);
          }}
          onItemClick={(item) => {
            const rawTxn = serviceTxns.find((t) => t.id === item.serviceId || t.id === item.id);
            if (rawTxn && setShowJobSheet) {
              setShowJobSheet(rawTxn);
            } else if (handleCycleStatus) {
              handleCycleStatus(item.serviceId);
            }
          }}
          onEdit={(item) => {
            const rawTxn = item.rawTxn || serviceTxns.find((t) => t.id === item.serviceId || t.id === item.id);
            if (rawTxn) {
              if (onEditService) {
                onEditService(rawTxn);
              } else if (setIsAddRepairOpen) {
                setIsAddRepairOpen(true);
              }
            } else if (setIsAddRepairOpen) {
              setIsAddRepairOpen(true);
            }
          }}
          onStatusChange={async (serviceId, newStatus, newRepairResult, remarks, newTechnician) => {
            const rawTxn = serviceTxns.find((t) => t.id === serviceId || (t as any).serviceJobId === serviceId);
            const targetId = rawTxn ? rawTxn.id : serviceId;

            const { updatePayload } = recordServiceStatusTransition(
              rawTxn || { id: targetId },
              newStatus,
              newRepairResult,
              remarks,
              newTechnician || currentUser?.name || 'Staff'
            );

            const normSt = normalizeServiceStatus(newStatus);
            if (normSt !== 'Delivered') {
              updatePayload.saleInvoiceId = '';
              updatePayload.deliveredAt = '';
              updatePayload.deliveredDate = '';
              updatePayload.deliveryDate = '';
              updatePayload.deliveredDateTime = '';
              updatePayload.deliveredBy = '';
            }
            if (normSt !== 'Return' && normSt !== 'Failed') {
              updatePayload.returnedAt = '';
              updatePayload.returnedDate = '';
              updatePayload.returnedBy = '';
              updatePayload.returnReason = '';
            }

            // Update in local memory state immediately
            if (setTransactions) {
              setTransactions((prev) =>
                prev.map((t) => (t.id === targetId || (t as any).serviceJobId === targetId ? { ...t, ...updatePayload, saleInvoiceId: undefined, deliveredAt: undefined, deliveredBy: undefined, deliveredDate: undefined, deliveryDate: undefined, returnedAt: undefined, returnedBy: undefined, returnedDate: undefined } : t))
              );
            }

            // Persist in Firestore (both transactions and service_jobs collections)
            try {
              const docRef = doc(db, 'transactions', targetId);
              const srvRef = doc(db, 'service_jobs', targetId);
              await Promise.all([
                setDoc(docRef, updatePayload, { merge: true }),
                setDoc(srvRef, updatePayload, { merge: true }).catch(() => {})
              ]);
            } catch (err) {
              console.warn('Firestore status update catch:', err);
            }

            if (setStatusMessage) {
              setStatusMessage(`Service #${targetId} updated to "${newStatus}" (${updatePayload.repairResult})`);
              setTimeout(() => setStatusMessage(null), 3500);
            }
          }}
          onDelete={async (serviceId) => {
            const rawTxn = serviceTxns.find((t) => t.id === serviceId || (t as any).serviceJobId === serviceId);
            const targetId = rawTxn ? rawTxn.id : serviceId;

            // Delete from Firestore
            try {
              const docRef = doc(db, 'transactions', targetId);
              await deleteDoc(docRef).catch((err) => {
                console.warn('Firestore delete doc warning:', err);
              });
            } catch (err) {
              console.warn('Firestore delete catch:', err);
            }

            // Remove from local memory state
            if (setTransactions) {
              setTransactions((prev) => prev.filter((t) => t.id !== targetId));
            }

            if (setStatusMessage) {
              setStatusMessage(`Service entry #${targetId} deleted successfully`);
              setTimeout(() => setStatusMessage(null), 3500);
            }
          }}
        />
      </div>

      {/* ========================================================= */}
      {/* 2. FLOATING ACTION BUTTON (FAB) FOR NEW SERVICE           */}
      {/* Strictly anchored to the bottom-right of the 400px container */}
      {/* ========================================================= */}
      <div 
        id="fab-service-portal"
        className="fixed bottom-[84px] left-0 right-0 z-40 pointer-events-none flex justify-center px-4"
        style={{ zIndex: 45 }}
      >
        <div className="w-full max-w-[400px] flex justify-end">
          <button
            id="fab-new-service"
            type="button"
            onClick={() => {
              if (onNewService) {
                onNewService();
              } else if (setIsAddRepairOpen) {
                setIsAddRepairOpen(true);
              }
            }}
            style={{
              width: '56px',
              height: '56px',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
            }}
            className="pointer-events-auto rounded-full bg-gradient-to-tr from-[#FF1A75] via-[#FF2D55] to-[#FF5E8A] border-2 border-white/80 shadow-[0_8px_25px_rgba(255,26,117,0.45),0_3px_10px_rgba(0,0,0,0.12),inset_0_2px_4px_rgba(255,255,255,0.6)] flex items-center justify-center text-white cursor-pointer active:scale-90 hover:scale-105 transition-all duration-200 group mr-1"
            title="New Service"
            aria-label="New Service"
          >
            {/* Soft inner radial highlight for glassmorphism sheen */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-b from-white/35 to-transparent pointer-events-none" />

            {/* Clean white "+" icon */}
            <svg
              className="w-7 h-7 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)] group-hover:rotate-90 transition-transform duration-300 relative z-10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom clearance spacing for the global bottom navigation bar */}
      <div className="w-full h-24 pb-8" />

      {/* ========================================================= */}
      {/* 3. BARCODE SCANNER MODAL (CAMERA SCANNING SCREEN)         */}
      {/* ========================================================= */}
      <ServiceScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onBarcodeDetected={handleBarcodeDetected}
      />

      {/* ========================================================= */}
      {/* 4. SERVICE DETAILS FOUND / SEARCH RESULT MODAL            */}
      {/* ========================================================= */}
      <ServiceDetailsFoundModal
        isOpen={isDetailsModalOpen}
        isLoading={isSearchingFirestore}
        service={scannedServiceRecord}
        error={searchError}
        isNotFound={isSearchNotFound}
        scannedServiceId={scannedServiceId}
        onClose={() => {
          setIsDetailsModalOpen(false);
          setScannedServiceRecord(null);
          setSearchError(null);
          setIsSearchNotFound(false);
        }}
        onScanAgain={handleScanAgain}
        onRetry={() => {
          if (scannedServiceId) {
            executeServiceLookup(scannedServiceId);
          }
        }}
        onViewFullDetails={(rawTxn) => {
          setIsDetailsModalOpen(false);
          if (setShowJobSheet) {
            setShowJobSheet(rawTxn);
          }
        }}
      />

      {/* ========================================================= */}
      {/* 5. CLOSED MONTH FOLDER ARCHIVE MODAL                      */}
      {/* ========================================================= */}
      <ClosedMonthArchiveModal
        isOpen={isClosedMonthModalOpen}
        onClose={() => setIsClosedMonthModalOpen(false)}
        closedMonths={closedMonthsList}
        initialSelectedMonthId={selectedClosedMonthId}
        staffDataByMonth={staffDataByClosedMonth}
      />
    </div>
  );
};

export default ServiceTabView;

