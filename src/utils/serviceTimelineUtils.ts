import { Timestamp } from 'firebase/firestore';
import { normalizeServiceStatus, ServiceLifecycleStatus } from './serviceLifecycle';

export interface ServiceTimelineData {
  receivedDateTime?: any;
  inspectionDateTime?: any;
  lastStatusUpdateDateTime?: any;
  readyDateTime?: any;
  deliveredDateTime?: any;
  status?: string;
  id?: string;
  date?: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Format any timestamp or date representation in the Asia/Kolkata timezone.
 * Returns formatted string like "19 Sep 9:10 AM" or "19 Sep 2026 • 09:10 AM".
 */
export function formatKolkataDateTime(
  val: any,
  options: { includeYear?: boolean; separator?: string } = {}
): string | null {
  if (!val) return null;

  let dateObj: Date | null = null;

  try {
    if (val instanceof Date) {
      dateObj = val;
    } else if (typeof val?.toDate === 'function') {
      dateObj = val.toDate();
    } else if (typeof val?.seconds === 'number') {
      dateObj = new Date(val.seconds * 1000);
    } else if (typeof val === 'number') {
      dateObj = new Date(val);
    } else if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed || trimmed === 'Pending' || trimmed === 'Not recorded') return null;

      // Check if already in display format e.g. "19 Sep 9:10 AM"
      if (/^\d{1,2}\s+[A-Za-z]{3}(?:\s+\d{4})?.*[APap][Mm]$/.test(trimmed)) {
        return trimmed;
      }

      const isoCompliant = trimmed.includes(' ') && !trimmed.includes('T') ? trimmed.replace(' ', 'T') : trimmed;
      const parsed = new Date(isoCompliant);
      if (!isNaN(parsed.getTime())) {
        dateObj = parsed;
      }
    }
  } catch (err) {
    console.warn('Error parsing Kolkata timestamp:', err);
  }

  if (!dateObj || isNaN(dateObj.getTime())) return null;

  try {
    const { includeYear = false, separator = ' ' } = options;

    const day = dateObj.toLocaleDateString('en-GB', { day: 'numeric', timeZone: 'Asia/Kolkata' });
    const month = dateObj.toLocaleDateString('en-GB', { month: 'short', timeZone: 'Asia/Kolkata' });
    const year = dateObj.toLocaleDateString('en-GB', { year: 'numeric', timeZone: 'Asia/Kolkata' });
    const time = dateObj.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });

    if (includeYear) {
      return `${day} ${month} ${year}${separator}${time}`;
    }
    return `${day} ${month}${separator}${time}`;
  } catch {
    return null;
  }
}

/**
 * Legacy formatter for full string: "30 Jul 2026 • 10:15 AM"
 */
export function formatTimelineDateTime(val: any): string | null {
  return formatKolkataDateTime(val, { includeYear: true, separator: ' • ' });
}

/**
 * Extracts the actual recorded timestamp for a specific target status from a service job record.
 * Uses exact recorded status fields first (receivedAt, checkingAt, repairingAt, readyAt, deliveredAt, returnAt, failedAt),
 * then falls back to searching statusHistory.
 * If status has been reached but no historical timestamp was saved, returns "Not recorded".
 * If status has NOT been reached yet, returns null.
 */
export function extractStatusTimestamp(
  jobData: any,
  targetStatus: ServiceLifecycleStatus | string,
  options: { includeYear?: boolean } = { includeYear: false }
): string | null {
  if (!jobData) return null;

  const targetNorm = normalizeServiceStatus(targetStatus);
  const currentNorm = normalizeServiceStatus(jobData.status || jobData.currentStatus || jobData.serviceStatus || 'Received');

  // 1. Direct timestamp fields on jobData
  let rawVal: any = null;

  if (targetNorm === 'Received') {
    rawVal = jobData.receivedAt || jobData.receivedDateTime || jobData.createdAt || jobData.date;
    if (!rawVal && jobData.receivedDate) {
      rawVal = jobData.receivedTime ? `${jobData.receivedDate} ${jobData.receivedTime}` : jobData.receivedDate;
    }
  } else if (targetNorm === 'Checking') {
    rawVal = jobData.checkingAt || jobData.inspectionDateTime;
  } else if (targetNorm === 'Repairing') {
    rawVal = jobData.repairingAt;
  } else if (targetNorm === 'Ready') {
    rawVal = jobData.readyAt || jobData.readyDateTime;
  } else if (targetNorm === 'Delivered') {
    rawVal = jobData.deliveredAt || jobData.deliveredDateTime;
  } else if (targetNorm === 'Return') {
    rawVal = jobData.returnAt || jobData.returnedAt;
  } else if (targetNorm === 'Failed') {
    rawVal = jobData.failedAt;
  }

  // 2. Fallback: Search statusHistory array
  if (!rawVal && Array.isArray(jobData.statusHistory)) {
    const historyEntry = jobData.statusHistory.find(
      (h: any) => normalizeServiceStatus(h?.status) === targetNorm
    );
    if (historyEntry) {
      rawVal = historyEntry.date || historyEntry.timestamp || historyEntry.createdAt;
    }
  }

  if (rawVal) {
    const formatted = formatKolkataDateTime(rawVal, options);
    if (formatted) return formatted;
  }

  // 3. Determine if status has been reached based on workflow progression
  const statusOrder: ServiceLifecycleStatus[] = ['Received', 'Checking', 'Repairing', 'Ready', 'Delivered'];
  const currentIdx = statusOrder.indexOf(currentNorm);
  const targetIdx = statusOrder.indexOf(targetNorm);

  const isTerminalSpecial = currentNorm === 'Return' || currentNorm === 'Failed';
  const hasBeenReached =
    targetNorm === currentNorm ||
    (currentIdx !== -1 && targetIdx !== -1 && targetIdx <= currentIdx) ||
    (isTerminalSpecial && (targetNorm === 'Received' || targetNorm === 'Checking' || targetNorm === 'Repairing' || targetNorm === currentNorm));

  if (hasBeenReached) {
    return 'Not recorded';
  }

  return null; // Not reached yet
}

/**
 * Creates or updates service job status transition payload for Firestore.
 * Preserves existing status history and original receivedAt timestamp.
 * Appends new status transition entry without overwriting past history.
 */
export function recordServiceStatusTransition(
  existingDoc: any,
  newStatus: string,
  newRepairResult?: string,
  remarks?: string,
  updatedByTechnician?: string
): { updatePayload: Record<string, any>; hasChanged: boolean } {
  const normNewStatus = normalizeServiceStatus(newStatus);
  const normCurrentStatus = normalizeServiceStatus(existingDoc?.status || existingDoc?.currentStatus || 'Received');

  const now = new Date();
  const nowIso = now.toISOString();

  const formattedTimestamp = formatKolkataDateTime(now, { includeYear: true, separator: ' • ' }) || nowIso;
  const kolkataDateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const kolkataTimeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });

  // Determine effective repair result
  let effectiveRepairResult = newRepairResult || existingDoc?.repairResult || 'Not Decided Yet';
  if (normNewStatus === 'Ready' && (!effectiveRepairResult || effectiveRepairResult === 'Not Decided Yet')) {
    effectiveRepairResult = 'Repaired Successfully';
  } else if ((normNewStatus === 'Failed' || normNewStatus === 'Return') && (!effectiveRepairResult || effectiveRepairResult === 'Not Decided Yet' || effectiveRepairResult === 'Repaired Successfully')) {
    effectiveRepairResult = normNewStatus === 'Failed' ? 'Repair Failed' : 'Returned Without Repair';
  }

  const effectiveTechnician = updatedByTechnician || existingDoc?.technician || existingDoc?.staffName || 'Staff';

  // History management
  const existingHistory: any[] = Array.isArray(existingDoc?.statusHistory)
    ? [...existingDoc.statusHistory]
    : [];

  // If history is empty, initialize Received entry
  if (existingHistory.length === 0) {
    const origReceivedAt = existingDoc?.receivedAt || existingDoc?.createdAt || nowIso;
    const origReceivedDateStr = existingDoc?.receivedDate || formatKolkataDateTime(origReceivedAt) || kolkataDateStr;
    const origReceivedTimeStr = existingDoc?.receivedTime || kolkataTimeStr;
    existingHistory.push({
      id: `HIST_INIT_${Date.now()}`,
      status: 'Received',
      repairResult: 'Not Decided Yet',
      timestamp: `${origReceivedDateStr} ${origReceivedTimeStr}`.trim(),
      date: origReceivedAt,
      technician: existingDoc?.technician || effectiveTechnician,
      updatedBy: existingDoc?.createdByName || effectiveTechnician,
      notes: 'Device received for service intake'
    });
  }

  // Check if latest history entry matches newStatus to prevent duplicate entries on UI re-renders
  const lastHistoryEntry = existingHistory[existingHistory.length - 1];
  const isDuplicateTransition =
    lastHistoryEntry &&
    normalizeServiceStatus(lastHistoryEntry.status) === normNewStatus &&
    normCurrentStatus === normNewStatus &&
    (!remarks || lastHistoryEntry.remarks === remarks);

  if (!isDuplicateTransition) {
    existingHistory.push({
      id: `HIST_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      status: normNewStatus,
      repairResult: effectiveRepairResult,
      timestamp: formattedTimestamp,
      date: nowIso,
      technician: effectiveTechnician,
      updatedBy: effectiveTechnician,
      notes: remarks ? `Status: ${normNewStatus} • ${remarks}` : `Status updated to ${normNewStatus}`,
      remarks: remarks || ''
    });
  }

  // Preserve original intake timestamps permanently
  const originalReceivedAt = existingDoc?.receivedAt || existingDoc?.createdAt || nowIso;
  const originalReceivedDate = existingDoc?.receivedDate || kolkataDateStr;
  const originalReceivedTime = existingDoc?.receivedTime || kolkataTimeStr;

  // Set or preserve specific status stage timestamps
  const stageTimestamps: Record<string, any> = {
    receivedAt: originalReceivedAt,
    receivedDate: originalReceivedDate,
    receivedTime: originalReceivedTime,
    checkingAt: existingDoc?.checkingAt || (normNewStatus === 'Checking' ? nowIso : null),
    repairingAt: existingDoc?.repairingAt || (normNewStatus === 'Repairing' ? nowIso : null),
    readyAt: existingDoc?.readyAt || (normNewStatus === 'Ready' ? nowIso : null),
    deliveredAt: normNewStatus === 'Delivered' ? (existingDoc?.deliveredAt || nowIso) : '',
    returnAt: (normNewStatus === 'Return' || normNewStatus === 'Failed') ? (existingDoc?.returnAt || existingDoc?.returnedAt || nowIso) : '',
    failedAt: normNewStatus === 'Failed' ? (existingDoc?.failedAt || nowIso) : '',
    statusUpdatedAt: nowIso,
  };

  // If changing status explicitly to a stage, record the actual timestamp for that stage
  if (normNewStatus === 'Checking') stageTimestamps.checkingAt = nowIso;
  if (normNewStatus === 'Repairing') stageTimestamps.repairingAt = nowIso;
  if (normNewStatus === 'Ready') stageTimestamps.readyAt = nowIso;
  if (normNewStatus === 'Delivered') {
    stageTimestamps.deliveredAt = nowIso;
    stageTimestamps.deliveredBy = effectiveTechnician;
  } else {
    stageTimestamps.deliveredAt = '';
    stageTimestamps.deliveredBy = '';
    stageTimestamps.deliveredDate = '';
    stageTimestamps.deliveryDate = '';
    stageTimestamps.deliveredDateTime = '';
    stageTimestamps.saleInvoiceId = '';
  }

  if (normNewStatus === 'Return') {
    stageTimestamps.returnAt = nowIso;
  } else if (normNewStatus === 'Failed') {
    stageTimestamps.failedAt = nowIso;
  } else {
    stageTimestamps.returnAt = '';
    stageTimestamps.returnedAt = '';
    stageTimestamps.returnedBy = '';
    stageTimestamps.returnedDate = '';
    stageTimestamps.returnReason = '';
  }

  // Legacy compatibility fields
  const inspectionDateTime = stageTimestamps.checkingAt || existingDoc?.inspectionDateTime || null;
  const readyDateTime = stageTimestamps.readyAt || existingDoc?.readyDateTime || null;
  const deliveredDateTime = normNewStatus === 'Delivered' ? (stageTimestamps.deliveredAt || existingDoc?.deliveredDateTime || null) : null;

  const updatePayload = {
    status: normNewStatus,
    currentStatus: normNewStatus,
    serviceStatus: normNewStatus,
    repairResult: effectiveRepairResult,
    ...(remarks ? { remarks } : {}),
    technician: effectiveTechnician,
    staffName: effectiveTechnician,
    ...stageTimestamps,
    inspectionDateTime,
    readyDateTime,
    deliveredDateTime,
    lastStatusUpdateDateTime: nowIso,
    updatedAt: nowIso,
    statusHistory: existingHistory,
  };

  return { updatePayload, hasChanged: !isDuplicateTransition };
}

/**
 * Generate initial timestamps when creating a new service job sheet
 */
export function createInitialTimelineTimestamps(status: string = 'Received'): Record<string, any> {
  const now = new Date();
  const nowIso = now.toISOString();

  const kolkataDateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const kolkataTimeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const formattedTimestamp = `${kolkataDateStr} • ${kolkataTimeStr}`;

  const normStatus = normalizeServiceStatus(status);

  const initialHistory = [
    {
      id: `HIST_INIT_${Date.now()}`,
      status: normStatus,
      repairResult: 'Not Decided Yet',
      timestamp: formattedTimestamp,
      date: nowIso,
      notes: 'Device received for service intake'
    }
  ];

  return {
    receivedAt: nowIso,
    receivedDate: kolkataDateStr,
    receivedTime: kolkataTimeStr,
    checkingAt: normStatus === 'Checking' ? nowIso : null,
    repairingAt: normStatus === 'Repairing' ? nowIso : null,
    readyAt: normStatus === 'Ready' ? nowIso : null,
    deliveredAt: normStatus === 'Delivered' ? nowIso : null,
    returnAt: normStatus === 'Return' ? nowIso : null,
    failedAt: normStatus === 'Failed' ? nowIso : null,
    statusUpdatedAt: nowIso,
    statusHistory: initialHistory,
  };
}

/**
 * Generate updated timeline timestamps when changing service status or updating details.
 */
export function prepareTimelineUpdateForStatusChange(
  existingDocData: any,
  nextStatus: string,
  extraUpdates?: { diagnosis?: string; repairWork?: string }
): Record<string, any> {
  const { updatePayload } = recordServiceStatusTransition(
    existingDocData,
    nextStatus,
    existingDocData?.repairResult,
    extraUpdates?.repairWork || extraUpdates?.diagnosis
  );
  return updatePayload;
}
