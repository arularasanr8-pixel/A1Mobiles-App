import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { canonicalizeStaffId, normalizeCanonicalBranch } from '../context/RealtimeDataContext';
import {
  calculateDurationFromTimes,
  formatDisplayDay,
  timeStringToMinutes,
} from '../utils/attendanceUtils';

export type ApprovalRequestType = 'time_change' | 'leave';
export type ApprovalRequestStatus = 'Pending' | 'Approved' | 'Rejected';

export interface AttendanceOrLeaveRequest {
  id: string;
  requestType: ApprovalRequestType;
  employeeId: string;
  staffId: string;
  userId?: string;
  employeeName: string;
  branch: string;
  date: string; // YYYY-MM-DD
  dayName?: string;
  attendanceDocId?: string;

  // Time change specific fields
  originalCheckIn?: string | null;
  originalCheckOut?: string | null;
  originalStatus?: string | null;
  requestedCheckIn?: string | null;
  requestedCheckOut?: string | null;
  requestedStatus?: string | null;
  requestedWorkingHours?: string | null;
  requestedDurationMins?: number | null;

  // Leave specific fields
  leaveType?: string;
  reason?: string;
  leaveReason?: string;

  status: ApprovalRequestStatus;
  createdAt: string;
  createdAtMs?: number;
  updatedAt?: any;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
}

export interface SubmitTimeChangeRequestInput {
  currentUser: any;
  date: string; // YYYY-MM-DD
  dayName?: string;
  attendanceDocId?: string;
  originalCheckIn?: string | null;
  originalCheckOut?: string | null;
  originalStatus?: string | null;
  requestedCheckIn: string;
  requestedCheckOut: string | null;
  requestedStatus?: string;
  reason?: string;
}

export interface SubmitLeaveRequestInput {
  currentUser: any;
  date: string; // YYYY-MM-DD
  dayName?: string;
  leaveType?: string;
  reason?: string;
}

function normalizeIsoDateString(rawDate: string): string {
  const trimmed = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

async function sendApprovalNotification(params: {
  title: string;
  message: string;
  branch: string;
  targetRole: 'admin' | 'staff' | 'all';
  targetStaffId?: string;
  requestId?: string;
}) {
  try {
    const now = new Date();
    const notifId = `NOTIF_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const timeStr = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      type: 'leave_request',
      category: 'Attendance',
      title: params.title,
      message: params.message,
      description: params.message,
      body: params.message,
      branch: params.targetRole === 'admin' ? 'all' : params.branch || 'all',
      role: params.targetRole,
      targetRole: params.targetRole,
      staffId: params.targetStaffId || (params.targetRole === 'admin' ? 'all' : 'all'),
      employeeId: params.targetStaffId || null,
      targetStaffId: params.targetStaffId || null,
      leaveId: params.requestId || null,
      referenceId: params.requestId || null,
      pageId: 'attendance',
      targetTab: 'attendance',
      readBy: [],
      deletedBy: [],
      date: dateStr,
      time: timeStr,
      createdAt: Date.now(),
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not create approval notification:', err);
  }
}

/**
 * Staff submits a Check-In / Check-Out time change request.
 * Does NOT alter the actual attendance checkIn/checkOut times until Admin approves.
 */
export async function submitAttendanceTimeChangeRequest(
  input: SubmitTimeChangeRequestInput
): Promise<AttendanceOrLeaveRequest> {
  const { currentUser } = input;
  const empId = String(currentUser?.staffId || currentUser?.id || 'STF002')
    .trim()
    .toUpperCase();
  const empName = String(currentUser?.name || currentUser?.displayName || empId).trim();
  const branch = normalizeCanonicalBranch(currentUser?.branch || 'main_branch');
  const isoDate = normalizeIsoDateString(input.date);
  const dayName = input.dayName || formatDisplayDay(isoDate);
  const attendanceDocId = input.attendanceDocId || `${empId}_${isoDate}`;

  const cleanCheckIn =
    input.requestedCheckIn && input.requestedCheckIn !== '--' ? input.requestedCheckIn : 'N/A';
  const cleanCheckOut =
    input.requestedCheckOut &&
    input.requestedCheckOut !== '--' &&
    input.requestedCheckOut !== 'N/A'
      ? input.requestedCheckOut
      : null;

  const isLeaveOrAbsent =
    input.requestedStatus === 'Leave' || input.requestedStatus === 'Absent';

  const calc = isLeaveOrAbsent
    ? { workingHours: '0h 00m', durationMins: 0 }
    : calculateDurationFromTimes(cleanCheckIn, cleanCheckOut);

  let resolvedStatus = input.requestedStatus || 'Present';
  if (!isLeaveOrAbsent && cleanCheckIn !== 'N/A') {
    const inMins = timeStringToMinutes(cleanCheckIn);
    if (inMins !== null) {
      resolvedStatus = inMins > 545 ? 'Late' : 'Present';
    }
  }

  // Deterministic ID per staff+date for time_change so duplicate edits overwrite the pending request cleanly
  const requestId = `TIME_REQ_${empId}_${isoDate}`;
  const nowIso = new Date().toISOString();

  const payload: AttendanceOrLeaveRequest = {
    id: requestId,
    requestType: 'time_change',
    employeeId: empId,
    staffId: empId,
    userId: currentUser?.id || currentUser?.uid || empId,
    employeeName: empName,
    branch,
    date: isoDate,
    dayName,
    attendanceDocId,
    originalCheckIn: input.originalCheckIn || '--',
    originalCheckOut: input.originalCheckOut || '--',
    originalStatus: input.originalStatus || 'Not Recorded',
    requestedCheckIn: isLeaveOrAbsent ? 'N/A' : cleanCheckIn,
    requestedCheckOut: isLeaveOrAbsent ? 'N/A' : cleanCheckOut || '--',
    requestedStatus: resolvedStatus,
    requestedWorkingHours: calc.workingHours,
    requestedDurationMins: calc.durationMins,
    reason:
      input.reason ||
      `Requested Check-In: ${isLeaveOrAbsent ? 'N/A' : cleanCheckIn}, Check-Out: ${
        isLeaveOrAbsent ? 'N/A' : cleanCheckOut || '--'
      }`,
    status: 'Pending',
    createdAt: nowIso,
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'leave_requests', requestId), payload, { merge: true });

  // Tag the existing attendance record (if it exists) with non-destructive pending metadata
  try {
    const attRef = doc(db, 'attendance', attendanceDocId);
    const snap = await getDoc(attRef);
    if (snap.exists()) {
      await updateDoc(attRef, {
        pendingTimeChange: {
          requestId,
          requestedCheckIn: payload.requestedCheckIn,
          requestedCheckOut: payload.requestedCheckOut,
          requestedStatus: payload.requestedStatus,
          status: 'Pending',
          requestedAt: nowIso,
        },
      });
    }
  } catch {
    // Non-fatal if attendance doc doesn't exist yet
  }

  await sendApprovalNotification({
    title: 'Attendance Time Change Request',
    message: `${empName} (${empId}) requested time change for ${isoDate}: In ${
      payload.requestedCheckIn
    } • Out ${payload.requestedCheckOut || '--'}. Waiting for Admin approval.`,
    branch,
    targetRole: 'admin',
    requestId,
  });

  return payload;
}

/**
 * Staff submits a Leave Request.
 * Does NOT mark the attendance document as 'Leave' until Admin approves.
 */
export async function submitStaffLeaveRequest(
  input: SubmitLeaveRequestInput
): Promise<AttendanceOrLeaveRequest> {
  const { currentUser } = input;
  const rawEmpId = String(currentUser?.staffId || currentUser?.id || 'STF002')
    .trim()
    .toUpperCase();
  const empId = canonicalizeStaffId(rawEmpId) || rawEmpId;
  const empName = String(currentUser?.name || currentUser?.displayName || empId).trim();
  const branch = normalizeCanonicalBranch(currentUser?.branch || 'main_branch');
  const isoDate = normalizeIsoDateString(input.date);
  const dayName = input.dayName || formatDisplayDay(isoDate);
  const attendanceDocId = `${empId}_${isoDate}`;
  const requestId = `LEAVE_REQ_${empId}_${isoDate}`;
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  const leaveType = (input.leaveType || 'Casual Leave').trim().slice(0, 60);
  const reason = (input.reason || 'Personal Leave').trim().slice(0, 300);

  const payload: AttendanceOrLeaveRequest = {
    id: requestId,
    requestType: 'leave',
    employeeId: empId,
    staffId: empId,
    userId: currentUser?.id || currentUser?.uid || empId,
    employeeName: empName,
    branch,
    date: isoDate,
    dayName,
    attendanceDocId,
    leaveType,
    reason,
    leaveReason: reason,
    requestedStatus: 'Leave',
    status: 'Pending',
    createdAt: nowIso,
    createdAtMs: nowMs,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'leave_requests', requestId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leave_requests/${requestId}`);
  }

  await sendApprovalNotification({
    title: 'Leave Approval Request',
    message: `${empName} (${empId}) requested ${leaveType} for ${isoDate}${reason ? ` — ${reason}` : ''}. Tap to approve or reject.`,
    branch,
    targetRole: 'admin',
    requestId,
  });

  return payload;
}

/**
 * Staff cancels a pending Leave Request before Admin reviews it.
 */
export async function cancelStaffLeaveRequest(requestId: string): Promise<void> {
  if (!requestId) return;
  try {
    await deleteDoc(doc(db, 'leave_requests', requestId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `leave_requests/${requestId}`);
  }
}

/**
 * Admin approves a pending Time Change or Leave request.
 * Immediately applies the requested changes to the `attendance` collection.
 */
export async function approveAttendanceOrLeaveRequest(
  request: AttendanceOrLeaveRequest,
  adminUser?: any
): Promise<void> {
  const rawEmpId = String(request.staffId || request.employeeId || 'STF002')
    .trim()
    .toUpperCase();
  const empId = canonicalizeStaffId(rawEmpId) || rawEmpId;
  const isoDate = normalizeIsoDateString(request.date);
  const attendanceDocId = request.attendanceDocId || `${empId}_${isoDate}`;
  const adminName = String(adminUser?.name || 'Admin').trim();
  const adminId = String(adminUser?.staffId || adminUser?.id || 'ADMIN001').trim();
  const nowIso = new Date().toISOString();

  const attRef = doc(db, 'attendance', attendanceDocId);

  try {
    if (request.requestType === 'leave' || request.requestedStatus === 'Leave') {
      await setDoc(
        attRef,
        {
          id: attendanceDocId,
          employeeId: empId,
          staffId: empId,
          userId: request.userId || empId,
          employeeName: request.employeeName || empId,
          branch: request.branch || 'main_branch',
          date: isoDate,
          dayName: request.dayName || formatDisplayDay(isoDate),
          checkIn: 'N/A',
          checkInTime: 'N/A',
          checkOut: 'N/A',
          checkOutTime: 'N/A',
          checkInTimestamp: null,
          checkOutTimestamp: null,
          status: 'Leave',
          isLeave: true,
          isLate: false,
          isAbsent: false,
          leaveType: request.leaveType || 'Casual Leave',
          leaveReason: request.reason || request.leaveReason || 'Approved Leave',
          workingHours: '0h 00m',
          durationMins: 0,
          pendingTimeChange: null,
          approvedBy: adminName,
          approvedAt: nowIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      const reqIn =
        request.requestedCheckIn && request.requestedCheckIn !== '--'
          ? request.requestedCheckIn
          : 'N/A';
      const reqOut =
        request.requestedCheckOut &&
        request.requestedCheckOut !== '--' &&
        request.requestedCheckOut !== 'N/A'
          ? request.requestedCheckOut
          : null;

      const isAbsent = request.requestedStatus === 'Absent';
      const calc = isAbsent
        ? { workingHours: '0h 00m', durationMins: 0 }
        : calculateDurationFromTimes(reqIn, reqOut);

      let finalStatus = request.requestedStatus || 'Present';
      if (!isAbsent && reqIn !== 'N/A') {
        const inMins = timeStringToMinutes(reqIn);
        if (inMins !== null) {
          finalStatus = inMins > 545 ? 'Late' : 'Present';
        }
      }

      await setDoc(
        attRef,
        {
          id: attendanceDocId,
          employeeId: empId,
          staffId: empId,
          userId: request.userId || empId,
          employeeName: request.employeeName || empId,
          branch: request.branch || 'main_branch',
          date: isoDate,
          dayName: request.dayName || formatDisplayDay(isoDate),
          checkIn: isAbsent ? 'N/A' : reqIn,
          checkInTime: isAbsent ? 'N/A' : reqIn,
          checkOut: isAbsent ? 'N/A' : reqOut,
          checkOutTime: isAbsent ? 'N/A' : reqOut,
          status: finalStatus,
          isLate: finalStatus === 'Late',
          isAbsent: finalStatus === 'Absent',
          isLeave: false,
          workingHours: calc.workingHours,
          durationMins: calc.durationMins,
          pendingTimeChange: null,
          correctionStatus: 'Approved',
          approvedBy: adminName,
          approvedAt: nowIso,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    // Mark request document as Approved
    await setDoc(
      doc(db, 'leave_requests', request.id),
      {
        status: 'Approved',
        reviewedBy: adminId,
        reviewedByName: adminName,
        reviewedAt: nowIso,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leave_requests/${request.id}`);
  }

  await sendApprovalNotification({
    title:
      request.requestType === 'leave' || request.requestedStatus === 'Leave'
        ? 'Leave Approved'
        : 'Time Change Request Approved',
    message:
      request.requestType === 'leave' || request.requestedStatus === 'Leave'
        ? `Your ${request.leaveType || 'leave'} request for ${isoDate} has been approved by ${adminName}.`
        : `Your attendance time change for ${isoDate} (In: ${
            request.requestedCheckIn || '--'
          }, Out: ${request.requestedCheckOut || '--'}) was approved by ${adminName}.`,
    branch: request.branch || 'all',
    targetRole: 'staff',
    targetStaffId: empId,
    requestId: request.id,
  });
}

/**
 * Admin rejects a pending Time Change or Leave request.
 * Leaves original attendance times untouched.
 */
export async function rejectAttendanceOrLeaveRequest(
  request: AttendanceOrLeaveRequest,
  adminUser?: any
): Promise<void> {
  const rawEmpId = String(request.staffId || request.employeeId || 'STF002')
    .trim()
    .toUpperCase();
  const empId = canonicalizeStaffId(rawEmpId) || rawEmpId;
  const isoDate = normalizeIsoDateString(request.date);
  const attendanceDocId = request.attendanceDocId || `${empId}_${isoDate}`;
  const adminName = String(adminUser?.name || 'Admin').trim();
  const adminId = String(adminUser?.staffId || adminUser?.id || 'ADMIN001').trim();
  const nowIso = new Date().toISOString();

  try {
    await setDoc(
      doc(db, 'leave_requests', request.id),
      {
        status: 'Rejected',
        reviewedBy: adminId,
        reviewedByName: adminName,
        reviewedAt: nowIso,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leave_requests/${request.id}`);
  }

  // Clear pendingTimeChange tag on the attendance doc if present
  try {
    const attRef = doc(db, 'attendance', attendanceDocId);
    const snap = await getDoc(attRef);
    if (snap.exists()) {
      await updateDoc(attRef, {
        pendingTimeChange: null,
      });
    }
  } catch {}

  await sendApprovalNotification({
    title:
      request.requestType === 'leave' || request.requestedStatus === 'Leave'
        ? 'Leave Request Declined'
        : 'Time Change Request Rejected',
    message:
      request.requestType === 'leave' || request.requestedStatus === 'Leave'
        ? `Your ${request.leaveType || 'leave'} request for ${isoDate} was declined by ${adminName}.`
        : `Your attendance time change request for ${isoDate} was declined by ${adminName}.`,
    branch: request.branch || 'all',
    targetRole: 'staff',
    targetStaffId: empId,
    requestId: request.id,
  });
}
