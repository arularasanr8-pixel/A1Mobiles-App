import { Transaction } from '../App';

export type ServiceLifecycleStatus =
  | 'Received'
  | 'Checking'
  | 'Repairing'
  | 'Ready'
  | 'Delivered'
  | 'Return'
  | 'Failed';

export type RepairResult =
  | 'Repaired Successfully'
  | 'Repair Failed'
  | 'Returned Without Repair'
  | 'Not Decided Yet';

export const REPAIR_RESULTS: readonly RepairResult[] = [
  'Repaired Successfully',
  'Repair Failed',
  'Returned Without Repair',
  'Not Decided Yet',
] as const;

export interface ServiceStatusHistoryEntry {
  id?: string;
  status: ServiceLifecycleStatus | string;
  repairResult?: RepairResult | string;
  timestamp: string; // e.g. "2026-09-13 11:20" or display string
  technician?: string;
  date?: string; // ISO string
  customerComplaint?: string;
  diagnosis?: string;
  repairWork?: string;
  repairCost?: number;
  partsUsed?: string;
  notes?: string;
  remarks?: string;
  updatedBy?: string;
}

export interface ServiceLifecycleStats {
  totalReceived: number;
  periodLabel: string; // e.g. "This Month", "Today", "13 Sep 2026"
  checkingCount: number;
  checkingPercent: number;
  repairingCount: number;
  repairingPercent: number;
  readyCount: number;
  readyPercent: number;
  failedCount: number;
  failedPercent: number;
  returnCount: number;
  returnPercent: number;
  deliveredCount: number;
  deliveredPercent: number;

  // Active pending (Checking + Repairing + Ready; excludes Return & Delivered)
  pendingCount: number;
  // Completed (Delivered)
  completedCount: number;

  // Repair Result breakdown
  repairedSuccessCount: number;
  repairFailedCount: number;
  returnedWithoutRepairCount: number;
  notDecidedCount: number;
}

/**
 * Normalizes any legacy or custom repair result string.
 * Defaults to 'Not Decided Yet' for older/unspecified records.
 */
export function normalizeRepairResult(val?: string): RepairResult {
  if (!val) return 'Not Decided Yet';
  const s = String(val).toLowerCase().trim();
  if (s.includes('success') || s.includes('repaired success')) return 'Repaired Successfully';
  if (s.includes('returned') || s.includes('without repair') || s.includes('rwr')) return 'Returned Without Repair';
  if (s.includes('fail')) return 'Repair Failed';
  if (s.includes('not decide') || s.includes('pending') || s.includes('undecided')) return 'Not Decided Yet';
  return 'Not Decided Yet';
}

/**
 * Validates whether a combination of ServiceStatus and RepairResult is allowed.
 * Returns an error string if invalid, or null if valid.
 */
export function validateStatusAndRepairResult(
  newStatus: ServiceLifecycleStatus | string,
  repairResult: RepairResult | string
): string | null {
  const normSt = normalizeServiceStatus(newStatus);
  const normRes = normalizeRepairResult(repairResult);

  // Ready: normally require Repair Result = Repaired Successfully. Do not allow Ready if repair has failed.
  if (normSt === 'Ready') {
    if (normRes === 'Repair Failed' || normRes === 'Returned Without Repair') {
      return 'Cannot set status to Ready if repair failed or was returned without repair.';
    }
    if (normRes !== 'Repaired Successfully') {
      return 'Status "Ready" requires Repair Result to be "Repaired Successfully".';
    }
  }

  // Return / Failed: Require Repair Result = Repair Failed or Returned Without Repair.
  if (normSt === 'Return' || normSt === 'Failed') {
    if (normRes !== 'Repair Failed' && normRes !== 'Returned Without Repair') {
      return 'Status "Return" requires Repair Result to be "Returned Without Repair" or "Repair Failed".';
    }
  }

  // Delivered: Require user to select a concrete Repair Result if not decided yet.
  if (normSt === 'Delivered') {
    if (normRes === 'Not Decided Yet') {
      return 'Please choose a concrete Repair Result before marking as Delivered.';
    }
  }

  return null;
}

/**
 * Normalizes any legacy or custom status string to canonical lifecycle states.
 */
export function normalizeServiceStatus(statusStr?: string): ServiceLifecycleStatus {
  const s = String(statusStr || '').toLowerCase().trim();
  if (s.includes('fail')) {
    return 'Failed';
  }
  if (s.includes('return') || s.includes('ret') || s.includes('rwr') || s.includes('unrepair') || s.includes('reject') || s.includes('not fix') || s.includes('cancel')) {
    return 'Return';
  }
  if (s.includes('deliver') || s.includes('collected') || s.includes('handed')) {
    return 'Delivered';
  }
  if (s.includes('ready') || (s.includes('complete') && !s.includes('deliver'))) {
    return 'Ready';
  }
  if (s.includes('repair') || s.includes('in progress') || s.includes('in_progress') || s.includes('working') || s === 'progress') {
    return 'Repairing';
  }
  if (s.includes('check') || s.includes('inspect') || s.includes('diagnos') || s.includes('pending') || s.includes('waiting')) {
    return 'Checking';
  }
  return 'Received';
}

/**
 * Returns current status of a service, checking currentStatus first then status.
 */
export function getServiceCurrentStatus(t: Transaction | any): ServiceLifecycleStatus {
  return normalizeServiceStatus(t?.currentStatus || t?.status);
}

/**
 * Robustly parses the intake / received date of a service record.
 * Uses receivedAt / receivedDate first, then falls back to createdAt / date.
 * Crucial: received date NEVER changes when status is updated.
 */
export function getServiceReceivedDate(t: Transaction | any): Date | null {
  if (!t) return null;

  // Helper to parse strings in DD/MM/YYYY or YYYY-MM-DD formats
  const parseStr = (val: string): Date | null => {
    if (!val || typeof val !== 'string') return null;
    const clean = val.trim().split('•')[0].trim();
    // Match DD/MM/YYYY or DD-MM-YYYY
    const dmy = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      const day = parseInt(dmy[1], 10);
      const month = parseInt(dmy[2], 10) - 1;
      const year = parseInt(dmy[3], 10);
      if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
        const d = new Date(year, month, day, 12, 0, 0);
        if (!isNaN(d.getTime())) return d;
      }
    }
    // Match YYYY-MM-DD or YYYY/MM/DD
    const ymd = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) {
      const year = parseInt(ymd[1], 10);
      const month = parseInt(ymd[2], 10) - 1;
      const day = parseInt(ymd[3], 10);
      if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
        const d = new Date(year, month, day, 12, 0, 0);
        if (!isNaN(d.getTime())) return d;
      }
    }
    const d = new Date(clean);
    return isNaN(d.getTime()) ? null : d;
  };

  // 1. Explicit receivedDate (set when user picks a date in New Service Entry or calendar)
  if (t.receivedDate) {
    if (t.receivedDate instanceof Date && !isNaN(t.receivedDate.getTime())) return t.receivedDate;
    const parsed = parseStr(t.receivedDate);
    if (parsed) return parsed;
  }

  // 2. date string
  if (typeof t.date === 'string') {
    const parsed = parseStr(t.date);
    if (parsed) return parsed;
  }

  // 3. receivedAt
  if (t.receivedAt) {
    if (t.receivedAt instanceof Date && !isNaN(t.receivedAt.getTime())) return t.receivedAt;
    const d = new Date(t.receivedAt);
    if (!isNaN(d.getTime())) return d;
  }

  // 4. originalReceivedDate (legacy field)
  if (t.originalReceivedDate) {
    const d = new Date(t.originalReceivedDate);
    if (!isNaN(d.getTime())) return d;
  }

  // 5. createdAt
  if (t.createdAt) {
    if (typeof t.createdAt === 'object' && t.createdAt !== null) {
      if ('toDate' in t.createdAt && typeof t.createdAt.toDate === 'function') {
        try {
          const d = t.createdAt.toDate();
          if (!isNaN(d.getTime())) return d;
        } catch {}
      }
      if ('seconds' in t.createdAt && typeof t.createdAt.seconds === 'number') {
        const d = new Date(t.createdAt.seconds * 1000);
        if (!isNaN(d.getTime())) return d;
      }
    }
    const d = new Date(t.createdAt);
    if (!isNaN(d.getTime())) return d;
  }

  // 6. general date string fallback
  if (t.date) {
    const cleaned = t.date.split('•')[0].trim();
    const d = new Date(cleaned);
    if (!isNaN(d.getTime())) return d;
  }

  return null;
}

/**
 * Returns clean formatted received date and time strings for display.
 */
export function formatReceivedDateTime(t: Transaction | any): {
  dateStr: string;
  timeStr: string;
  fullDisplay: string;
  isoTimestamp: string;
} {
  const d = getServiceReceivedDate(t) || new Date();
  
  const dateStr = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = (typeof t?.receivedTime === 'string' && t.receivedTime)
    ? t.receivedTime
    : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  const isoTimestamp = `${year}-${month}-${day} ${hours}:${mins}`;

  return {
    dateStr,
    timeStr,
    fullDisplay: `${dateStr} • ${timeStr}`,
    isoTimestamp,
  };
}

/**
 * Checks if a status is currently pending (Checking, Repairing, or Received).
 * Deliberately EXCLUDES Ready, Failed, Return, and Delivered.
 */
export function isServicePending(status?: string): boolean {
  const s = normalizeServiceStatus(status);
  return s === 'Checking' || s === 'Repairing' || s === 'Received';
}

/**
 * Checks if a status is ready for pickup.
 */
export function isServiceReady(status?: string): boolean {
  return normalizeServiceStatus(status) === 'Ready';
}

/**
 * Checks if a status is completed (Delivered).
 */
export function isServiceCompleted(status?: string): boolean {
  return normalizeServiceStatus(status) === 'Delivered';
}

/**
 * Checks if a status is return.
 */
export function isServiceReturn(status?: string): boolean {
  return normalizeServiceStatus(status) === 'Return';
}

/**
 * Checks if a status is failed.
 */
export function isServiceFailed(status?: string): boolean {
  return normalizeServiceStatus(status) === 'Failed';
}

/**
 * Calculates staff performance leaderboard points for a mobile service job based on lifecycle status:
 * - Mobile Delivered: 2 pts
 * - Mobile Ready: 1.5 pts
 * - Mobile Failed / Return: 1 pt
 * - Mobile Received, Checking, Repairing: 0.5 pt
 */
export function calculateServiceLeaderboardPoints(tOrStatus: any): number {
  if (!tOrStatus) return 0;

  const statusStr = typeof tOrStatus === 'string'
    ? tOrStatus
    : (tOrStatus.currentStatus || tOrStatus.status);

  const norm = normalizeServiceStatus(statusStr);
  if (norm === 'Delivered') return 2;
  if (norm === 'Ready') return 1.5;
  if (norm === 'Failed' || norm === 'Return') return 1;
  // Received, Checking, Repairing
  return 0.5;
}

/**
 * Calculates a comprehensive breakdown of service performance leaderboard points
 * for an array of service transactions.
 */
export function getStaffServicePointsBreakdown(services: any[]): {
  totalPoints: number;
  deliveredCount: number;
  deliveredPoints: number;
  readyCount: number;
  readyPoints: number;
  failedCount: number;
  returnCount: number;
  returnFailedCount: number;
  returnFailedPoints: number;
  inProgressCount: number;
  inProgressPoints: number;
  totalServices: number;
} {
  let deliveredCount = 0;
  let readyCount = 0;
  let failedCount = 0;
  let returnCount = 0;
  let inProgressCount = 0;

  services.forEach((s) => {
    const statusStr = typeof s === 'string' ? s : (s?.currentStatus || s?.status);
    const norm = normalizeServiceStatus(statusStr);
    if (norm === 'Delivered') {
      deliveredCount++;
    } else if (norm === 'Ready') {
      readyCount++;
    } else if (norm === 'Failed') {
      failedCount++;
    } else if (norm === 'Return') {
      returnCount++;
    } else {
      inProgressCount++;
    }
  });

  const returnFailedCount = failedCount + returnCount;
  const deliveredPoints = deliveredCount * 2;
  const readyPoints = readyCount * 1.5;
  const returnFailedPoints = returnFailedCount * 1;
  const inProgressPoints = inProgressCount * 0.5;
  const totalPoints = Number((deliveredPoints + readyPoints + returnFailedPoints + inProgressPoints).toFixed(1));

  return {
    totalPoints,
    deliveredCount,
    deliveredPoints,
    readyCount,
    readyPoints,
    failedCount,
    returnCount,
    returnFailedCount,
    returnFailedPoints,
    inProgressCount,
    inProgressPoints,
    totalServices: services.length
  };
}

/**
 * Normalizes staff identifiers and spelling variants (e.g. Lokesh/Logesh/STF001/STAFF001,
 * Dhinesh/Dinesh/STF003/STAFF003) into a single canonical key.
 */
export function getCanonicalStaffKey(raw?: any): string {
  const s = String(raw || '').toLowerCase().trim();
  if (
    !s ||
    s === 'auto assign' ||
    s === 'staff' ||
    s === 'admin' ||
    s === 'administrator' ||
    s === 'n/a' ||
    s === '-' ||
    s === 'system'
  ) {
    return '';
  }
  if (s.includes('lokesh') || s.includes('logesh') || s.includes('stf001') || s.includes('staff001')) return 'lokesh';
  if (s.includes('arul') || s.includes('stf002') || s.includes('staff002')) return 'arul';
  if (s.includes('dhinesh') || s.includes('dinesh') || s.includes('stf003') || s.includes('staff003')) return 'dhinesh';
  if (s.includes('krishna') || s.includes('stf004') || s.includes('staff004')) return 'krishna';
  if (s.includes('manimaran') || s.includes('adm001') || s.includes('admin001')) return 'manimaran';
  return '';
}

/**
 * Checks if a transaction (Service or Sale) belongs to the given staff member,
 * properly handling spelling aliases (Logesh/Lokesh, Dinesh/Dhinesh) and ID aliases (STF001/STAFF001).
 */
export function isTxnAssignedToStaff(t: any, staff: any): boolean {
  if (!t || !staff) return false;
  const sId = String(staff.staffId || staff.id || '').toUpperCase().trim();
  const sName = String(staff.name || '').toLowerCase().trim();
  const firstName = sName.split(' ')[0];
  const staffKey = getCanonicalStaffKey(sName) || getCanonicalStaffKey(sId);

  const matchesValue = (val: any): boolean => {
    const raw = String(val || '').toLowerCase().trim();
    if (
      !raw ||
      raw === 'auto assign' ||
      raw === 'staff' ||
      raw === 'admin' ||
      raw === 'administrator' ||
      raw === 'n/a' ||
      raw === '-'
    ) {
      return false;
    }
    const valKey = getCanonicalStaffKey(raw);
    if (staffKey && valKey) {
      return valKey === staffKey;
    }
    return (
      (sName.length > 0 && (raw === sName || raw.includes(sName))) ||
      (firstName.length >= 3 && raw.includes(firstName)) ||
      (sId.length >= 3 && raw.includes(sId.toLowerCase()))
    );
  };

  const isService =
    t.category === 'Service' ||
    String(t.id || '').startsWith('SRV') ||
    String(t.id || '').startsWith('JS') ||
    String(t.serviceJobId || '').startsWith('SRV') ||
    t.type === 'service';

  if (isService) {
    // For service jobs, the ATTENDING TECHNICIAN takes primary authority!
    const primaryTechFields = [t.technician, t.assignedTechnician, t.technicianName];
    const validPrimaryTech = primaryTechFields.find((f) => {
      const s = String(f || '').toLowerCase().trim();
      return s && s !== 'auto assign' && s !== 'staff' && s !== 'admin' && s !== 'administrator' && s !== 'n/a' && s !== '-';
    });
    if (validPrimaryTech) {
      return matchesValue(validPrimaryTech);
    }

    // Fallback only if no attending technician was recorded on the ticket
    const fallbackFields = [
      t.deliveredBy,
      t.deliveredByName,
      t.staffName,
      t.createdByName,
      t.technicianId,
      t.deliveredById,
      t.staffId,
      t.createdById
    ];
    for (const f of fallbackFields) {
      const s = String(f || '').toLowerCase().trim();
      if (s && s !== 'auto assign' && s !== 'staff' && s !== 'admin' && s !== 'administrator' && s !== 'n/a' && s !== '-') {
        return matchesValue(f);
      }
    }

    if (Array.isArray(t.statusHistory) && t.statusHistory.length > 0) {
      for (let i = t.statusHistory.length - 1; i >= 0; i--) {
        const h = t.statusHistory[i];
        const hTech = h?.technician || h?.staffName || h?.updatedBy;
        const s = String(hTech || '').toLowerCase().trim();
        if (s && s !== 'auto assign' && s !== 'staff' && s !== 'admin' && s !== 'administrator' && s !== 'n/a') {
          return matchesValue(hTech);
        }
      }
    }

    return false;
  }

  // For Sales / Accessories transactions
  const saleStaffFields = [
    t.createdById,
    t.createdBy,
    t.staffId,
    t.employeeId,
    t.assignedTo,
    t.salesPersonId,
    t.userId,
    t.createdByName,
    t.staffName,
    t.employeeName,
    t.salesPerson,
    t.receivedByName
  ];

  return saleStaffFields.some((f) => matchesValue(f));
}

/**
 * Merges primary `transactions` records with any missing records from `service_jobs`
 * without double-counting tickets that exist in both collections.
 */
export function mergeTransactionsAndServiceJobs(txns: any[], serviceJobs: any[]): any[] {
  const seenIds = new Set<string>();
  const merged: any[] = [];

  (txns || []).forEach((t) => {
    const candidates = [t?.id, t?.serviceJobId, t?._docId]
      .filter(Boolean)
      .map((x) => String(x).toUpperCase().trim());
    if (candidates.length > 0 && candidates.some((c) => seenIds.has(c))) {
      return;
    }
    merged.push(t);
    candidates.forEach((c) => seenIds.add(c));
  });

  (serviceJobs || []).forEach((j) => {
    const candidates = [j?.serviceJobId, j?.id, j?._docId]
      .filter(Boolean)
      .map((x) => String(x).toUpperCase().trim());
    const alreadyExists = candidates.some((c) => seenIds.has(c));
    if (!alreadyExists) {
      const resolvedId = j?.serviceJobId || j?.id || j?._docId;
      merged.push({
        ...j,
        id: resolvedId,
        category: j?.category || 'Service'
      });
      if (resolvedId) seenIds.add(String(resolvedId).toUpperCase().trim());
    }
  });

  return merged;
}

export type DateFilterMode = 'this_month' | 'today' | 'selected_date' | 'all';

/**
 * Centralized computation of Service Lifecycle Statistics.
 * 
 * IMPORTANT BUSINESS RULES:
 * 1. "Total Received" = total unique mobile phones / service jobs received during the selected period.
 * 2. Total Received is NOT a current-status bucket and is NOT calculated as sum of statuses.
 * 3. Percentages are calculated against Total Received:
 *    status percentage = (current status count / total received) * 100
 * 4. Uses receivedAt (intake date) for determining whether a service belongs to the selected period.
 */
export function calculateServiceLifecycleStats(
  services: (Transaction | any)[],
  filterMode: DateFilterMode = 'this_month',
  selectedCustomDate?: string // YYYY-MM-DD
): ServiceLifecycleStats {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const todayYMD = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  let periodLabel = 'This Month';
  if (filterMode === 'today') {
    periodLabel = 'Today';
  } else if (filterMode === 'selected_date' && selectedCustomDate) {
    try {
      const [y, m, d] = selectedCustomDate.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      periodLabel = dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      periodLabel = selectedCustomDate;
    }
  } else if (filterMode === 'all') {
    periodLabel = 'All Time';
  }

  // Filter service jobs that were RECEIVED during the selected period
  const receivedServicesInPeriod = services.filter((s) => {
    const d = getServiceReceivedDate(s);
    if (!d) return filterMode === 'this_month' || filterMode === 'all';

    if (filterMode === 'today') {
      const sYMD = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return sYMD === todayYMD;
    }

    if (filterMode === 'selected_date' && selectedCustomDate) {
      const sYMD = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return sYMD === selectedCustomDate;
    }

    if (filterMode === 'this_month') {
      return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    }

    return true; // 'all'
  });

  // 1. Total Received: number of unique service records received during the selected period
  const totalReceived = receivedServicesInPeriod.length;

  // 2. Current Statuses of those received services
  let checkingCount = 0;
  let repairingCount = 0;
  let readyCount = 0;
  let failedCount = 0;
  let returnCount = 0;
  let deliveredCount = 0;

  receivedServicesInPeriod.forEach((s) => {
    const current = getServiceCurrentStatus(s);
    switch (current) {
      case 'Checking':
        checkingCount++;
        break;
      case 'Repairing':
        repairingCount++;
        break;
      case 'Ready':
        readyCount++;
        break;
      case 'Return':
        returnCount++;
        break;
      case 'Failed':
        failedCount++;
        break;
      case 'Delivered':
        deliveredCount++;
        break;
      case 'Received':
      default:
        break;
    }
  });

  // Calculate percentages against Total Received (NOT against sum of statuses)
  const calcPct = (cnt: number) => (totalReceived > 0 ? Math.round((cnt / totalReceived) * 100) : 0);

  const checkingPercent = calcPct(checkingCount);
  const repairingPercent = calcPct(repairingCount);
  const readyPercent = calcPct(readyCount);
  const failedPercent = calcPct(failedCount);
  const returnPercent = calcPct(returnCount);
  const deliveredPercent = calcPct(deliveredCount);

  // Pending: Checking + Repairing (strictly active in-progress, EXCLUDES Ready, Failed, Return, Delivered)
  const pendingCount = checkingCount + repairingCount;
  // Completed: Delivered
  const completedCount = deliveredCount;

  // 3. Repair Results breakdown
  let repairedSuccessCount = 0;
  let repairFailedCount = 0;
  let returnedWithoutRepairCount = 0;
  let notDecidedCount = 0;

  receivedServicesInPeriod.forEach((s) => {
    const res = normalizeRepairResult(s.repairResult);
    if (res === 'Repaired Successfully') repairedSuccessCount++;
    else if (res === 'Repair Failed') repairFailedCount++;
    else if (res === 'Returned Without Repair') returnedWithoutRepairCount++;
    else notDecidedCount++;
  });

  return {
    totalReceived,
    periodLabel,
    checkingCount,
    checkingPercent,
    repairingCount,
    repairingPercent,
    readyCount,
    readyPercent,
    failedCount,
    failedPercent,
    returnCount,
    returnPercent,
    deliveredCount,
    deliveredPercent,
    pendingCount,
    completedCount,
    repairedSuccessCount,
    repairFailedCount,
    returnedWithoutRepairCount,
    notDecidedCount,
  };
}
