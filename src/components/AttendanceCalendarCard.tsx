import React, { useState, useMemo, useEffect } from 'react';
import {
  Clock,
  ArrowDownLeft,
  CheckCircle2,
  AlertCircle,
  X,
  Pencil,
  Check,
  Loader2,
  Save,
  Coffee,
  UserX,
  Clock3,
  ChevronLeft
} from 'lucide-react';
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  time12To24Hour,
  time24To12Hour,
  calculateDurationFromTimes,
  timeStringToMinutes,
  formatDisplayDate,
  formatDisplayDay,
  formatFullDisplayDate,
  getShopShiftConfig,
  isSundayDate
} from '../utils/attendanceUtils';
import { submitStaffLeaveRequest } from '../services/attendanceApprovalService';
import { isAdminRole } from '../utils/adminAttendanceHelpers';

export type AttendanceStatusType = 'present' | 'late' | 'absent' | 'leave' | 'weekend' | 'normal';

export interface CalendarDayInfo {
  dayNumber: number;
  monthType: 'prev' | 'current' | 'next';
  status?: AttendanceStatusType;
  isSelected?: boolean;
  dateStr?: string;
}

interface AttendanceCalendarCardProps {
  onOpenDatePicker?: () => void;
  selectedMonth?: string;
  selectedYear?: number;
  records?: any[];
  currentUser?: any;
  onRecordUpdated?: (record: any) => void;
  onMonthChange?: (monthIndex: number, year: number) => void;
}

export const AttendanceCalendarCard: React.FC<AttendanceCalendarCardProps> = ({
  onOpenDatePicker,
  selectedMonth,
  selectedYear,
  records = [],
  currentUser,
  onRecordUpdated,
  onMonthChange,
}) => {
  const now = new Date();
  const [currentMonthIndex, setCurrentMonthIndex] = useState(() => now.getMonth());
  const [currentYear, setCurrentYear] = useState(() => selectedYear || now.getFullYear());
  const [selectedDay, setSelectedDay] = useState<number>(() => now.getDate());

  // Sync external selectedMonth or selectedYear if provided
  useEffect(() => {
    if (selectedYear && selectedYear !== currentYear) {
      setCurrentYear(selectedYear);
    }
  }, [selectedYear]);

  useEffect(() => {
    if (selectedMonth) {
      const idx = monthsList.findIndex((m) => m.toLowerCase() === selectedMonth.toLowerCase().slice(0, 3));
      if (idx >= 0 && idx !== currentMonthIndex) {
        setCurrentMonthIndex(idx);
      }
    }
  }, [selectedMonth]);

  // Optimistic local records state for instant visual feedback
  const [localRecords, setLocalRecords] = useState<any[]>(records);

  useEffect(() => {
    setLocalRecords(records);
  }, [records]);

  // Modal 1: Missing Date (No attendance recorded yet)
  const [selectedMissingDay, setSelectedMissingDay] = useState<CalendarDayInfo | null>(null);
  const [missingStep, setMissingStep] = useState<'select-status' | 'time-input'>('select-status');
  const [missingStatus, setMissingStatus] = useState<'Present' | 'Late' | 'Absent' | 'Leave'>('Present');
  const [missingCheckIn24, setMissingCheckIn24] = useState<string>('09:30');
  const [missingCheckOut24, setMissingCheckOut24] = useState<string>('18:30');
  const [timeValidationError, setTimeValidationError] = useState<string | null>(null);

  // Modal 2: Existing Record Detail & Time Edit
  const [selectedExistingRecord, setSelectedExistingRecord] = useState<any | null>(null);
  const [isEditingExistingTime, setIsEditingExistingTime] = useState<boolean>(false);
  const [editExistingCheckIn24, setEditExistingCheckIn24] = useState<string>('09:30');
  const [editExistingCheckOut24, setEditExistingCheckOut24] = useState<string>('18:30');
  const [editExistingStatus, setEditExistingStatus] = useState<string>('Present');
  const [editExistingTimeError, setEditExistingTimeError] = useState<string | null>(null);

  // Feedback and submission state
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [modalFeedback, setModalFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const monthsList = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  const handlePrevMonth = () => {
    setSelectedMissingDay(null);
    setSelectedExistingRecord(null);
    if (currentMonthIndex === 0) {
      setCurrentMonthIndex(11);
      setCurrentYear((prev) => {
        const nextY = prev - 1;
        onMonthChange?.(11, nextY);
        return nextY;
      });
    } else {
      const nextM = currentMonthIndex - 1;
      setCurrentMonthIndex(nextM);
      onMonthChange?.(nextM, currentYear);
    }
  };

  const handleNextMonth = () => {
    setSelectedMissingDay(null);
    setSelectedExistingRecord(null);
    if (currentMonthIndex === 11) {
      setCurrentMonthIndex(0);
      setCurrentYear((prev) => {
        const nextY = prev + 1;
        onMonthChange?.(0, nextY);
        return nextY;
      });
    } else {
      const nextM = currentMonthIndex + 1;
      setCurrentMonthIndex(nextM);
      onMonthChange?.(nextM, currentYear);
    }
  };

  // Generate dynamic calendar rows based on active month and real records
  const calendarRows: CalendarDayInfo[][] = useMemo(() => {
    const firstDayOfWeek = new Date(currentYear, currentMonthIndex, 1).getDay(); // 0 = Sun, 6 = Sat
    const daysInCurrentMonth = new Date(currentYear, currentMonthIndex + 1, 0).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonthIndex, 0).getDate();

    const isCurrentActualMonth = now.getFullYear() === currentYear && now.getMonth() === currentMonthIndex;

    const allCells: CalendarDayInfo[] = [];

    // 1. Previous month trailing days
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      allCells.push({
        dayNumber: daysInPrevMonth - i,
        monthType: 'prev',
      });
    }

    // 2. Current month days
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      const monthStr = String(currentMonthIndex + 1).padStart(2, '0');
      const dayStr = String(d).padStart(2, '0');
      const dateStr = `${currentYear}-${monthStr}-${dayStr}`;

      const rec = localRecords.find((r) => r.date === dateStr);
      let status: AttendanceStatusType = 'normal';

      const dayOfWeek = new Date(currentYear, currentMonthIndex, d).getDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

      if (rec) {
        if (rec.status === 'Leave' || rec.isLeave === true) {
          status = 'leave';
        } else if (rec.status === 'Absent' || rec.isAbsent === true) {
          status = 'absent';
        } else if (rec.checkIn && rec.checkIn !== '--' && rec.checkIn !== 'N/A') {
          const inMins = timeStringToMinutes(rec.checkIn || rec.checkInTime);
          if ((inMins !== null && inMins > 545) || rec.status === 'Late' || rec.isLate === true) {
            status = 'late';
          } else {
            status = 'present';
          }
        } else if (rec.status === 'Late' || rec.isLate === true) {
          status = 'late';
        } else if (
          rec.status === 'Present' ||
          rec.status === 'Working' ||
          rec.status === 'Completed'
        ) {
          status = 'present';
        } else if (isWeekend) {
          status = 'weekend';
        } else {
          status = 'normal';
        }
      } else {
        // No record exists for this date
        const cellDate = new Date(currentYear, currentMonthIndex, d);
        const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        if (isWeekend) {
          status = 'weekend';
        } else if (cellDate < todayDate) {
          // Past day with no check-in -> absent
          status = 'absent';
        } else if (cellDate.getTime() === todayDate.getTime()) {
          // Today: after 12:00 PM without check-in -> mark absent
          if (now.getHours() >= 12) {
            status = 'absent';
          } else {
            status = 'normal';
          }
        } else {
          status = 'normal';
        }
      }

      allCells.push({
        dayNumber: d,
        monthType: 'current',
        status,
        dateStr,
        isSelected: isCurrentActualMonth && d === selectedDay,
      });
    }

    // 3. Next month leading days to fill up complete weeks
    const remaining = (7 - (allCells.length % 7)) % 7;
    const totalNeeded =
      allCells.length + remaining < 35
        ? allCells.length + remaining + 7
        : allCells.length + remaining;
    const nextDaysCount = totalNeeded - allCells.length;
    for (let d = 1; d <= nextDaysCount; d++) {
      allCells.push({
        dayNumber: d,
        monthType: 'next',
      });
    }

    // Group cells into rows of 7
    const rows: CalendarDayInfo[][] = [];
    for (let i = 0; i < allCells.length; i += 7) {
      rows.push(allCells.slice(i, i + 7));
    }

    return rows;
  }, [currentYear, currentMonthIndex, selectedDay, localRecords]);

  // Click handler for day cells
  const handleDayClick = (day: CalendarDayInfo) => {
    if (day.monthType !== 'current' || !day.dateStr) return;
    setSelectedDay(day.dayNumber);

    const rec = localRecords.find((r) => r.date === day.dateStr);

    if (rec) {
      // Existing record -> open detail popover on top of calendar
      setSelectedMissingDay(null);
      setSelectedExistingRecord(rec);
      setIsEditingExistingTime(false);
      setModalFeedback(null);
      setEditExistingTimeError(null);

      const recShift = getShopShiftConfig(rec.date);
      const in24 = time12To24Hour(rec.checkIn || rec.checkInTime, '09:00');
      const hasOut = rec.checkOut && rec.checkOut !== '--' && rec.checkOut !== 'N/A';
      const out24 = hasOut ? time12To24Hour(rec.checkOut || rec.checkOutTime, recShift.endTime24) : recShift.endTime24;
      setEditExistingCheckIn24(in24);
      setEditExistingCheckOut24(out24);
      setEditExistingStatus(rec.status || 'Present');
    } else {
      // No attendance recorded yet -> Prompt with Attendance options on top of calendar
      const dayShift = getShopShiftConfig(day.dateStr);
      setSelectedExistingRecord(null);
      setSelectedMissingDay(day);
      setMissingStep('select-status');
      setMissingStatus('Present');
      setMissingCheckIn24('09:00');
      setMissingCheckOut24(dayShift.endTime24);
      setTimeValidationError(null);
      setModalFeedback(null);
    }
  };

  const getEmployeeInfo = () => {
    const empId = currentUser?.staffId || currentUser?.id || 'STF002';
    const name = currentUser?.name || currentUser?.displayName || 'Dinesh';
    const branch = currentUser?.branch || 'Valavanur';
    return { empId, name, branch };
  };

  // Close Missing Day popup completely without saving
  const handleCloseMissingModal = () => {
    setSelectedMissingDay(null);
    setMissingStep('select-status');
    setTimeValidationError(null);
    setModalFeedback(null);
  };

  // Step 1: User chooses Present -> DO NOT SAVE immediately, open "Present Attendance" Time Input
  const handleChoosePresent = () => {
    const dayShift = getShopShiftConfig(selectedMissingDay?.dateStr);
    setMissingStatus('Present');
    setMissingCheckIn24('09:00');
    setMissingCheckOut24(dayShift.endTime24);
    setTimeValidationError(null);
    setMissingStep('time-input');
  };

  // Step 1: User chooses Late -> DO NOT SAVE immediately, open "Late Attendance" Time Input
  const handleChooseLate = () => {
    const dayShift = getShopShiftConfig(selectedMissingDay?.dateStr);
    setMissingStatus('Late');
    setMissingCheckIn24('09:45');
    setMissingCheckOut24(dayShift.endTime24);
    setTimeValidationError(null);
    setMissingStep('time-input');
  };

  // Step 1: User chooses Absent -> Save Absent immediately (no punch time required)
  const handleSaveImmediateAbsent = async () => {
    if (!selectedMissingDay || !selectedMissingDay.dateStr) return;
    setIsSubmitting(true);
    setModalFeedback(null);

    try {
      const { empId, name, branch } = getEmployeeInfo();
      const docId = `${empId}_${selectedMissingDay.dateStr}`;

      const absentDoc = {
        id: docId,
        employeeId: empId,
        staffId: currentUser?.staffId || empId,
        userId: currentUser?.id || empId,
        employeeName: name,
        branch,
        date: selectedMissingDay.dateStr,
        dayName: formatDisplayDay(selectedMissingDay.dateStr),
        checkIn: 'N/A',
        checkInTime: 'N/A',
        checkOut: 'N/A',
        checkOutTime: 'N/A',
        status: 'Absent',
        workingHours: '0h 00m',
        durationMins: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'attendance', docId), absentDoc, { merge: true });

      // Immediate local state update
      setLocalRecords((prev) => {
        const filtered = prev.filter((r) => r.date !== selectedMissingDay.dateStr);
        return [absentDoc, ...filtered];
      });

      onRecordUpdated?.(absentDoc);

      setModalFeedback({
        type: 'success',
        message: 'Marked as Absent!',
      });

      setTimeout(() => {
        handleCloseMissingModal();
      }, 500);
    } catch (err: any) {
      console.error('Error saving absent:', err);
      setModalFeedback({
        type: 'error',
        message: err?.message || 'Failed to mark absent. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 1: User chooses Leave -> Staff submits Leave Request to Admin; Admin can mark Leave directly
  const handleSaveImmediateLeave = async () => {
    if (!selectedMissingDay || !selectedMissingDay.dateStr) return;
    setIsSubmitting(true);
    setModalFeedback(null);

    try {
      if (!isAdminRole(currentUser)) {
        await submitStaffLeaveRequest({
          currentUser,
          date: selectedMissingDay.dateStr,
          dayName: formatDisplayDay(selectedMissingDay.dateStr),
          leaveType: 'Casual Leave',
          reason: 'Leave requested from attendance calendar',
        });

        setModalFeedback({
          type: 'success',
          message: 'Leave request sent to Admin for approval!',
        });

        setTimeout(() => {
          handleCloseMissingModal();
        }, 900);
        return;
      }

      const { empId, name, branch } = getEmployeeInfo();
      const docId = `${empId}_${selectedMissingDay.dateStr}`;

      const leaveDoc = {
        id: docId,
        employeeId: empId,
        staffId: currentUser?.staffId || empId,
        userId: currentUser?.id || empId,
        employeeName: name,
        branch,
        date: selectedMissingDay.dateStr,
        dayName: formatDisplayDay(selectedMissingDay.dateStr),
        checkIn: 'N/A',
        checkInTime: 'N/A',
        checkOut: 'N/A',
        checkOutTime: 'N/A',
        status: 'Leave',
        isLeave: true,
        leaveReason: 'Casual Leave',
        workingHours: '0h 00m',
        durationMins: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'attendance', docId), leaveDoc, { merge: true });

      // Immediate local state update
      setLocalRecords((prev) => {
        const filtered = prev.filter((r) => r.date !== selectedMissingDay.dateStr);
        return [leaveDoc, ...filtered];
      });

      onRecordUpdated?.(leaveDoc);

      setModalFeedback({
        type: 'success',
        message: 'Marked as Leave!',
      });

      setTimeout(() => {
        handleCloseMissingModal();
      }, 500);
    } catch (err: any) {
      console.error('Error saving leave:', err);
      setModalFeedback({
        type: 'error',
        message: err?.message || 'Failed to submit leave request. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 2: Validate and Save Present or Late Attendance with Check-in and Check-out Times
  const handleSavePresentOrLateAttendance = async () => {
    if (!selectedMissingDay || !selectedMissingDay.dateStr) return;

    // Validation: Both Check-in and Check-out times are REQUIRED
    if (!missingCheckIn24 || !missingCheckOut24) {
      setTimeValidationError('Both Check-in and Check-out times are required.');
      return;
    }

    const formattedIn = time24To12Hour(missingCheckIn24);
    const formattedOut = time24To12Hour(missingCheckOut24);
    const inMins = timeStringToMinutes(formattedIn);
    const outMins = timeStringToMinutes(formattedOut);

    if (inMins === null || outMins === null) {
      setTimeValidationError('Please select valid check-in and check-out times.');
      return;
    }

    // Validation: Check-out must be later than Check-in
    if (outMins <= inMins) {
      setTimeValidationError('Check-out time must be after check-in time.');
      return;
    }

    setTimeValidationError(null);
    setIsSubmitting(true);
    setModalFeedback(null);

    try {
      const { empId, name, branch } = getEmployeeInfo();
      const docId = `${empId}_${selectedMissingDay.dateStr}`;
      const calc = calculateDurationFromTimes(formattedIn, formattedOut);

      // Auto-determine status: <= 09:05 AM is Present, > 09:05 AM is Late
      const autoStatus = (inMins !== null && inMins > 545) ? 'Late' : 'Present';

      const newDoc = {
        id: docId,
        employeeId: empId,
        staffId: currentUser?.staffId || empId,
        userId: currentUser?.id || empId,
        employeeName: name,
        branch,
        date: selectedMissingDay.dateStr,
        dayName: formatDisplayDay(selectedMissingDay.dateStr),
        checkIn: formattedIn,
        checkInTime: formattedIn,
        checkOut: formattedOut,
        checkOutTime: formattedOut,
        status: autoStatus,
        isLate: autoStatus === 'Late',
        workingHours: calc.workingHours,
        durationMins: calc.durationMins,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'attendance', docId), newDoc, { merge: true });

      // Immediate local state update for instant visual indicator
      setLocalRecords((prev) => {
        const filtered = prev.filter((r) => r.date !== selectedMissingDay.dateStr);
        return [newDoc, ...filtered];
      });

      onRecordUpdated?.(newDoc);

      setModalFeedback({
        type: 'success',
        message: `${missingStatus} attendance saved!`,
      });

      setTimeout(() => {
        handleCloseMissingModal();
      }, 600);
    } catch (err: any) {
      console.error('Error saving attendance:', err);
      setModalFeedback({
        type: 'error',
        message: err?.message || 'Failed to save attendance. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Save changes to existing record
  const handleSaveExistingRecordChanges = async () => {
    if (!selectedExistingRecord) return;

    if (editExistingStatus === 'Present' || editExistingStatus === 'Late' || editExistingStatus === 'Completed') {
      if (!editExistingCheckIn24 || !editExistingCheckOut24) {
        setEditExistingTimeError('Both Check-in and Check-out times are required.');
        return;
      }
      const formattedIn = time24To12Hour(editExistingCheckIn24);
      const formattedOut = time24To12Hour(editExistingCheckOut24);
      const inMins = timeStringToMinutes(formattedIn);
      const outMins = timeStringToMinutes(formattedOut);

      if (inMins !== null && outMins !== null && outMins <= inMins) {
        setEditExistingTimeError('Check-out time must be after check-in time.');
        return;
      }
    }

    setEditExistingTimeError(null);
    setIsSubmitting(true);
    setModalFeedback(null);

    try {
      // Staff cannot self-approve Leave; route Leave changes to Admin approval request
      if (!isAdminRole(currentUser) && editExistingStatus === 'Leave') {
        await submitStaffLeaveRequest({
          currentUser,
          date: selectedExistingRecord.date,
          dayName: selectedExistingRecord.dayName || formatDisplayDay(selectedExistingRecord.date),
          leaveType: 'Casual Leave',
          reason: 'Leave requested from attendance calendar',
        });

        setModalFeedback({
          type: 'success',
          message: 'Leave request sent to Admin for approval!',
        });

        setTimeout(() => {
          setIsEditingExistingTime(false);
          setModalFeedback(null);
        }, 900);
        return;
      }

      const { empId } = getEmployeeInfo();
      const docId = selectedExistingRecord.id || `${empId}_${selectedExistingRecord.date}`;
      const isLeaveOrAbsent = editExistingStatus === 'Leave' || editExistingStatus === 'Absent';

      const formattedIn = isLeaveOrAbsent ? 'N/A' : time24To12Hour(editExistingCheckIn24);
      const formattedOut = isLeaveOrAbsent ? 'N/A' : time24To12Hour(editExistingCheckOut24);
      const calc = isLeaveOrAbsent
        ? { workingHours: '0h 00m', durationMins: 0 }
        : calculateDurationFromTimes(formattedIn, formattedOut);

      let finalStatus = editExistingStatus;
      if (!isLeaveOrAbsent) {
        const inMins = timeStringToMinutes(formattedIn);
        if (inMins !== null) {
          finalStatus = inMins > 545 ? 'Late' : 'Present';
        }
      }

      const updatePayload = {
        checkIn: formattedIn,
        checkInTime: formattedIn,
        checkOut: formattedOut !== '--' ? formattedOut : null,
        checkOutTime: formattedOut !== '--' ? formattedOut : null,
        status: finalStatus,
        isLate: finalStatus === 'Late',
        isAbsent: finalStatus === 'Absent',
        isLeave: finalStatus === 'Leave',
        workingHours: calc.workingHours,
        durationMins: calc.durationMins,
        updatedAt: serverTimestamp(),
      };

      const docRef = doc(db, 'attendance', docId);
      await updateDoc(docRef, updatePayload);

      const updatedRecord = {
        ...selectedExistingRecord,
        ...updatePayload,
      };

      setSelectedExistingRecord(updatedRecord);

      // Immediate local state update
      setLocalRecords((prev) => {
        return prev.map((r) =>
          r.id === docId || r.date === selectedExistingRecord.date ? updatedRecord : r
        );
      });

      onRecordUpdated?.(updatedRecord);

      setModalFeedback({
        type: 'success',
        message: 'Attendance updated successfully!',
      });

      setTimeout(() => {
        setIsEditingExistingTime(false);
        setModalFeedback(null);
      }, 700);
    } catch (err: any) {
      console.error('Error updating existing attendance:', err);
      setModalFeedback({
        type: 'error',
        message: err?.message || 'Failed to update attendance times.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderDayCell = (
    day: CalendarDayInfo,
    index: number,
    isLastCol: boolean,
    isLastRow: boolean
  ) => {
    const isSelectedDay = day.isSelected || (day.monthType === 'current' && day.dayNumber === selectedDay);

    return (
      <div
        key={index}
        className={`h-[36px] flex items-center justify-center relative border-b ${
          isLastRow ? 'border-b-transparent' : 'border-pink-100/40'
        } ${isLastCol ? '' : 'border-r border-pink-100/40'}`}
      >
        {/* Other month dates (muted grey) */}
        {day.monthType !== 'current' && (
          <span className="text-[12px] font-semibold text-slate-300 select-none">
            {day.dayNumber}
          </span>
        )}

        {/* Normal weekday text (e.g. 1st) - clicking opens Attendance marking popup */}
        {day.monthType === 'current' && day.status === 'normal' && (
          <button
            type="button"
            onClick={() => handleDayClick(day)}
            className={`w-7 h-7 rounded-full flex items-center justify-center text-[12.5px] font-bold text-[#0F172A] hover:bg-white/80 active:scale-95 transition-all cursor-pointer ${
              isSelectedDay ? 'ring-2 ring-[#FF2D75] shadow-[0_0_10px_rgba(255,45,117,0.35)]' : ''
            }`}
            title="Click to mark attendance"
          >
            {day.dayNumber}
          </button>
        )}

        {/* Weekend (Sunday / Saturday in red/pink text) */}
        {day.monthType === 'current' && day.status === 'weekend' && (
          <button
            type="button"
            onClick={() => handleDayClick(day)}
            className={`w-7 h-7 rounded-full flex items-center justify-center text-[12.5px] font-bold text-[#FF2D55] hover:bg-white/80 active:scale-95 transition-all cursor-pointer ${
              isSelectedDay ? 'ring-2 ring-[#FF2D75] shadow-[0_0_10px_rgba(255,45,117,0.35)]' : ''
            }`}
            title="Weekend - Click to mark attendance"
          >
            {day.dayNumber}
          </button>
        )}

        {/* Present (Soft Pastel Green Circle) */}
        {day.monthType === 'current' && day.status === 'present' && (
          <button
            type="button"
            onClick={() => handleDayClick(day)}
            style={{
              width: '27px',
              height: '27px',
            }}
            className={`rounded-full bg-[#C1F4C5] text-[#0F172A] font-bold text-[12px] flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
              isSelectedDay
                ? 'ring-[2.5px] ring-[#FF7597] shadow-[0_0_12px_rgba(255,45,117,0.45)]'
                : 'shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
            }`}
            title="Present - Click to view or edit times"
          >
            {day.dayNumber}
          </button>
        )}

        {/* Late (Soft Pastel Orange Circle) */}
        {day.monthType === 'current' && day.status === 'late' && (
          <button
            type="button"
            onClick={() => handleDayClick(day)}
            style={{
              width: '27px',
              height: '27px',
            }}
            className={`rounded-full bg-[#FFD8A8] text-[#0F172A] font-bold text-[12px] flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
              isSelectedDay
                ? 'ring-[2.5px] ring-[#FF7597] shadow-[0_0_12px_rgba(255,45,117,0.45)]'
                : 'shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
            }`}
            title="Late - Click to view or edit times"
          >
            {day.dayNumber}
          </button>
        )}

        {/* Absent (Soft Pastel Pink/Red Circle) */}
        {day.monthType === 'current' && day.status === 'absent' && (
          <button
            type="button"
            onClick={() => handleDayClick(day)}
            style={{
              width: '27px',
              height: '27px',
            }}
            className={`rounded-full bg-[#FFB4C0] text-[#0F172A] font-bold text-[12px] flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
              isSelectedDay
                ? 'ring-[2.5px] ring-[#FF7597] shadow-[0_0_12px_rgba(255,45,117,0.45)]'
                : 'shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
            }`}
            title="Absent - Click to view or edit times"
          >
            {day.dayNumber}
          </button>
        )}

        {/* Leave (Soft Pastel Purple Circle) */}
        {day.monthType === 'current' && day.status === 'leave' && (
          <button
            type="button"
            onClick={() => handleDayClick(day)}
            style={{
              width: '27px',
              height: '27px',
            }}
            className={`rounded-full bg-[#DDD6FE] text-[#0F172A] font-bold text-[12px] flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
              isSelectedDay
                ? 'ring-[2.5px] ring-[#FF7597] shadow-[0_0_12px_rgba(255,45,117,0.45)]'
                : 'shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
            }`}
            title="Leave - Click to view or edit times"
          >
            {day.dayNumber}
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      id="attendance-calendar-card"
      style={{
        width: '100%',
        maxWidth: '400px',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
      }}
      className="w-full max-w-[400px] mx-auto rounded-[20px] p-3 bg-white/60 backdrop-blur-2xl border border-white/80 shadow-[0_10px_32px_rgba(255,182,193,0.22),0_2px_8px_rgba(0,0,0,0.02),inset_0_1px_2px_rgba(255,255,255,0.9)] flex flex-col select-none relative overflow-hidden"
    >
      {/* ========================================================= */}
      {/* 1. HEADER ROW: ICON + TITLE + MONTH SELECTOR + CALENDAR   */}
      {/* ========================================================= */}
      <div className="flex items-center justify-between gap-1.5 mb-2.5">
        {/* Left: Pink Calendar Icon + Title */}
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="text-[#FF2D55] shrink-0">
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect width="18" height="17" x="3" y="4.5" rx="3" />
              <line x1="8" x2="8" y1="2.5" y2="5.5" />
              <line x1="16" x2="16" y1="2.5" y2="5.5" />
              <line x1="3" x2="21" y1="9.5" y2="9.5" />
              <circle cx="7.5" cy="13.5" r="0.75" fill="currentColor" />
              <circle cx="12" cy="13.5" r="0.75" fill="currentColor" />
              <circle cx="16.5" cy="13.5" r="0.75" fill="currentColor" />
              <circle cx="7.5" cy="17" r="0.75" fill="currentColor" />
              <circle cx="12" cy="17" r="0.75" fill="currentColor" />
              <circle cx="16.5" cy="17" r="0.75" fill="currentColor" />
            </svg>
          </div>
          <h3 className="text-[13px] font-black text-[#0F172A] tracking-tight leading-tight whitespace-nowrap">
            Attendance Calendar
          </h3>
        </div>

        {/* Right: Month Selector Pill */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Previous Month Arrow */}
          <button
            type="button"
            onClick={handlePrevMonth}
            style={{ width: '24px', height: '24px' }}
            className="rounded-full bg-white/70 backdrop-blur-md border border-pink-100 shadow-[0_1px_3px_rgba(255,45,117,0.06)] flex items-center justify-center text-[#FF2D55] hover:bg-white active:scale-95 transition-all cursor-pointer"
            title="Previous Month"
          >
            <svg
              className="w-3 h-3 text-[#FF2D55]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>

          {/* Month Selector Pill */}
          <button
            type="button"
            onClick={onOpenDatePicker}
            style={{
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
            }}
            className="h-[28px] px-2 rounded-full bg-white/70 backdrop-blur-md border border-pink-100 shadow-[0_1px_4px_rgba(255,45,117,0.08)] flex items-center gap-1 text-[#FF2D55] hover:bg-white active:scale-95 transition-all cursor-pointer"
          >
            <span className="text-[11px] font-bold tracking-tight">
              {monthsList[currentMonthIndex]} {currentYear}
            </span>
          </button>

          {/* Next Month Arrow */}
          <button
            type="button"
            onClick={handleNextMonth}
            style={{ width: '24px', height: '24px' }}
            className="rounded-full bg-white/70 backdrop-blur-md border border-pink-100 shadow-[0_1px_3px_rgba(255,45,117,0.06)] flex items-center justify-center text-[#FF2D55] hover:bg-white active:scale-95 transition-all cursor-pointer"
            title="Next Month"
          >
            <svg
              className="w-3 h-3 text-[#FF2D55]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. CALENDAR GRID CONTAINER (WITH LIGHT CELL DIVIDERS)     */}
      {/* ========================================================= */}
      <div className="w-full rounded-[14px] bg-white/40 border border-pink-100/60 overflow-hidden flex flex-col mb-2.5">
        {/* Weekday Header: 7 Columns */}
        <div className="grid grid-cols-7 border-b border-pink-100/60 bg-white/30 text-center py-1.5">
          <span className="text-[9.5px] font-black text-[#FF2D55] tracking-tight">SUN</span>
          <span className="text-[9.5px] font-black text-slate-700 tracking-tight">MON</span>
          <span className="text-[9.5px] font-black text-slate-700 tracking-tight">TUE</span>
          <span className="text-[9.5px] font-black text-slate-700 tracking-tight">WED</span>
          <span className="text-[9.5px] font-black text-slate-700 tracking-tight">THU</span>
          <span className="text-[9.5px] font-black text-slate-700 tracking-tight">FRI</span>
          <span className="text-[9.5px] font-black text-[#FF2D55] tracking-tight">SAT</span>
        </div>

        {/* 6 Calendar Date Rows */}
        <div className="flex flex-col">
          {calendarRows.map((row, rIdx) => (
            <div key={rIdx} className="grid grid-cols-7">
              {row.map((day, dIdx) =>
                renderDayCell(day, dIdx, dIdx === 6, rIdx === calendarRows.length - 1)
              )}
            </div>
          ))}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 3. LEGEND PILL (PRESENT, LATE, ABSENT, LEAVE)              */}
      {/* ========================================================= */}
      <div
        style={{
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        }}
        className="w-full h-[32px] px-2.5 rounded-[12px] bg-white/60 backdrop-blur-md border border-pink-100/70 shadow-2xs flex items-center justify-between"
      >
        {/* Present (Green) */}
        <div className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] shadow-2xs shrink-0" />
          <span className="text-[10px] font-bold text-[#0F172A] tracking-tight">Present</span>
        </div>

        {/* Late (Orange) */}
        <div className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] shadow-2xs shrink-0" />
          <span className="text-[10px] font-bold text-[#0F172A] tracking-tight">Late</span>
        </div>

        {/* Absent (Pink / Red) */}
        <div className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#F43F5E] shadow-2xs shrink-0" />
          <span className="text-[10px] font-bold text-[#0F172A] tracking-tight">Absent</span>
        </div>

        {/* Leave (Purple) */}
        <div className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#A855F7] shadow-2xs shrink-0" />
          <span className="text-[10px] font-bold text-[#0F172A] tracking-tight">Leave</span>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 4. CONTEXTUAL OVERLAY ON TOP OF ATTENDANCE CALENDAR CARD  */}
      {/* ========================================================= */}
      {selectedMissingDay && (
        <div className="absolute inset-0 z-40 bg-white/95 backdrop-blur-2xl rounded-[20px] p-3 flex flex-col justify-between border border-pink-200/80 shadow-[0_12px_36px_rgba(255,45,117,0.22)] animate-in fade-in zoom-in-95 duration-150 text-slate-800 select-none">
          {/* Quick Feedback Toast */}
          {modalFeedback && (
            <div
              className={`p-1.5 rounded-xl text-[10.5px] font-bold flex items-center gap-1.5 animate-fade-in ${
                modalFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {modalFeedback.type === 'success' ? (
                <Check size={13} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle size={13} className="text-rose-600 shrink-0" />
              )}
              <span className="truncate">{modalFeedback.message}</span>
            </div>
          )}

          {/* =================================================== */}
          {/* STEP 1: INITIAL SELECTION MENU                      */}
          {/* =================================================== */}
          {missingStep === 'select-status' && (
            <div className="flex-1 flex flex-col justify-between">
              {/* Header: Selected Date + Close button */}
              <div className="flex items-center justify-between pb-2 border-b border-pink-100/80">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-black text-slate-900 leading-tight">
                    {formatFullDisplayDate(selectedMissingDay.dateStr)}
                  </div>
                  <div className="text-[10px] font-bold text-[#FF2D55]">
                    Select Attendance Status
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseMissingModal}
                  className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                  title="Close"
                >
                  <X size={13} strokeWidth={2.5} />
                </button>
              </div>

              {/* Status Options Grid */}
              <div className="grid grid-cols-2 gap-2 my-auto">
                {/* 1. Present -> opens time picker */}
                <button
                  type="button"
                  onClick={handleChoosePresent}
                  className="p-2.5 rounded-xl bg-emerald-50/90 hover:bg-emerald-100/90 border border-emerald-200/80 text-left transition-all active:scale-95 group cursor-pointer shadow-2xs"
                >
                  <div className="w-7 h-7 rounded-lg bg-emerald-500 text-white flex items-center justify-center shrink-0 mb-1.5 shadow-2xs">
                    <ArrowDownLeft size={15} strokeWidth={2.5} />
                  </div>
                  <div className="text-[12px] font-black text-emerald-900 leading-tight">
                    Present
                  </div>
                  <div className="text-[9.5px] text-emerald-700 font-medium">
                    Punch in & out
                  </div>
                </button>

                {/* 2. Late -> opens time picker */}
                <button
                  type="button"
                  onClick={handleChooseLate}
                  className="p-2.5 rounded-xl bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 text-left transition-all active:scale-95 group cursor-pointer shadow-2xs"
                >
                  <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 mb-1.5 shadow-2xs">
                    <Clock3 size={15} strokeWidth={2.5} />
                  </div>
                  <div className="text-[12px] font-black text-amber-900 leading-tight">
                    Late
                  </div>
                  <div className="text-[9.5px] text-amber-700 font-medium">
                    Late punch times
                  </div>
                </button>

                {/* 3. Absent -> immediate save */}
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSaveImmediateAbsent}
                  className="p-2.5 rounded-xl bg-rose-50/90 hover:bg-rose-100/90 border border-rose-200/80 text-left transition-all active:scale-95 group cursor-pointer shadow-2xs disabled:opacity-50"
                >
                  <div className="w-7 h-7 rounded-lg bg-rose-500 text-white flex items-center justify-center shrink-0 mb-1.5 shadow-2xs">
                    <UserX size={15} strokeWidth={2.5} />
                  </div>
                  <div className="text-[12px] font-black text-rose-900 leading-tight">
                    Absent
                  </div>
                  <div className="text-[9.5px] text-rose-700 font-medium">
                    Mark absent
                  </div>
                </button>

                {/* 4. Leave -> immediate save */}
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSaveImmediateLeave}
                  className="p-2.5 rounded-xl bg-purple-50/90 hover:bg-purple-100/90 border border-purple-200/80 text-left transition-all active:scale-95 group cursor-pointer shadow-2xs disabled:opacity-50"
                >
                  <div className="w-7 h-7 rounded-lg bg-purple-500 text-white flex items-center justify-center shrink-0 mb-1.5 shadow-2xs">
                    <Coffee size={15} strokeWidth={2.5} />
                  </div>
                  <div className="text-[12px] font-black text-purple-900 leading-tight">
                    Leave
                  </div>
                  <div className="text-[9.5px] text-purple-700 font-medium">
                    Mark leave
                  </div>
                </button>
              </div>

              {/* Footer dismiss */}
              <div className="pt-1.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCloseMissingModal}
                  className="w-full py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* =================================================== */}
          {/* STEP 2: TIME PICKER MODAL (PRESENT / LATE)         */}
          {/* =================================================== */}
          {missingStep === 'time-input' && (
            <div className="flex-1 flex flex-col justify-between">
              {/* Header */}
              <div className="pb-1.5 border-b border-pink-100/80">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMissingStep('select-status')}
                      className="w-5 h-5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                      title="Back to status options"
                    >
                      <ChevronLeft size={13} />
                    </button>
                    <div>
                      <div className="text-[11.5px] font-black text-slate-900 leading-tight">
                        {formatFullDisplayDate(selectedMissingDay.dateStr)}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            missingStatus === 'Present' ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                        />
                        <span
                          className={`text-[9.5px] font-black uppercase tracking-wide ${
                            missingStatus === 'Present' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {missingStatus} Attendance
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseMissingModal}
                    className="w-5 h-5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                    title="Cancel & Close"
                  >
                    <X size={11} strokeWidth={2.5} />
                  </button>
                </div>
              </div>

              {/* Time inputs */}
              <div className="space-y-2 my-auto">
                {/* 1. Check-in Time */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[9.5px] font-black text-emerald-800 uppercase tracking-wider flex items-center gap-1">
                      <span>Check-in Time</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    {(() => {
                      const inMins = timeStringToMinutes(time24To12Hour(missingCheckIn24));
                      const isLate = inMins !== null && inMins > 545;
                      return (
                        <span className={`text-[10px] font-black font-mono px-1.5 py-0.5 rounded-md border ${
                          isLate ? 'text-purple-700 bg-purple-50 border-purple-200' : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                        }`}>
                          [ {time24To12Hour(missingCheckIn24)} · {isLate ? 'Late' : 'Present'} ]
                        </span>
                      );
                    })()}
                  </div>
                  <input
                    type="time"
                    required
                    value={missingCheckIn24}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMissingCheckIn24(val);
                      setTimeValidationError(null);
                      const inMins = timeStringToMinutes(time24To12Hour(val));
                      if (inMins !== null) {
                        setMissingStatus(inMins > 545 ? 'Late' : 'Present');
                      }
                    }}
                    className="w-full h-8 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[12px] font-bold text-slate-800 focus:outline-none focus:ring-1.5 focus:ring-emerald-500"
                  />
                  {/* Preset helper buttons */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {[
                      { val: '09:00', label: '09:00 AM' },
                      { val: '09:05', label: '09:05 AM' },
                      { val: '09:30', label: '09:30 AM' },
                      { val: '10:00', label: '10:00 AM' },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => {
                          setMissingCheckIn24(preset.val);
                          setTimeValidationError(null);
                          const inMins = timeStringToMinutes(time24To12Hour(preset.val));
                          if (inMins !== null) {
                            setMissingStatus(inMins > 545 ? 'Late' : 'Present');
                          }
                        }}
                        className={`px-2 py-0.5 text-[9px] font-bold rounded-md border transition-colors cursor-pointer ${
                          missingCheckIn24 === preset.val
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Check-out Time */}
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[9.5px] font-black text-amber-800 uppercase tracking-wider flex items-center gap-1">
                      <span>Check-out Time</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10px] font-black font-mono text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-md border border-amber-200">
                      [ {time24To12Hour(missingCheckOut24)} ]
                    </span>
                  </div>
                  <input
                    type="time"
                    required
                    value={missingCheckOut24}
                    onChange={(e) => {
                      setMissingCheckOut24(e.target.value);
                      setTimeValidationError(null);
                    }}
                    className="w-full h-8 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[12px] font-bold text-slate-800 focus:outline-none focus:ring-1.5 focus:ring-amber-500"
                  />
                  {/* Preset helper buttons based on Sunday vs Weekday */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {getShopShiftConfig(selectedMissingDay?.dateStr).quickCheckOutPresets.map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => {
                          setMissingCheckOut24(preset.val);
                          setTimeValidationError(null);
                        }}
                        className={`px-2 py-0.5 text-[9px] font-bold rounded-md border transition-colors cursor-pointer ${
                          missingCheckOut24 === preset.val
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Validation Error Message */}
                {timeValidationError && (
                  <div className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 flex items-center gap-1 text-[9.5px] font-bold text-rose-700 animate-fade-in">
                    <AlertCircle size={11} className="shrink-0 text-rose-600" />
                    <span>{timeValidationError}</span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCloseMissingModal}
                  className="flex-1 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 text-[10.5px] font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSavePresentOrLateAttendance}
                  className="flex-1.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-[11px] font-black shadow-xs hover:opacity-95 active:scale-98 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Save size={12} />
                  )}
                  <span>Save Attendance</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* 5. CONTEXTUAL OVERLAY: EXISTING ATTENDANCE RECORD DETAIL  */}
      {/* ========================================================= */}
      {selectedExistingRecord && (
        <div className="absolute inset-0 z-40 bg-white/95 backdrop-blur-2xl rounded-[20px] p-3 flex flex-col justify-between border border-pink-200/80 shadow-[0_12px_36px_rgba(255,45,117,0.22)] animate-in fade-in zoom-in-95 duration-150 text-slate-800 select-none">
          {/* Header: Date + Status tag */}
          <div className="flex items-center justify-between pb-2 border-b border-pink-100/80">
            <div className="min-w-0">
              <div className="text-[12px] font-black text-slate-900 leading-tight">
                {formatFullDisplayDate(selectedExistingRecord.date)}
              </div>
              <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                    selectedExistingRecord.status === 'Leave'
                      ? 'bg-purple-100 text-purple-700'
                      : selectedExistingRecord.status === 'Late'
                      ? 'bg-amber-100 text-amber-700'
                      : selectedExistingRecord.status === 'Absent'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {selectedExistingRecord.status || 'Present'}
                </span>
                {isSundayDate(selectedExistingRecord.date) && (
                  <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                    Sunday (9am - 2pm)
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {!isEditingExistingTime && (
                <button
                  type="button"
                  onClick={() => setIsEditingExistingTime(true)}
                  className="w-6 h-6 rounded-full bg-pink-50 hover:bg-pink-100 text-[#FF2D55] flex items-center justify-center transition-colors cursor-pointer"
                  title="Edit attendance punch times"
                >
                  <Pencil size={12} />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedExistingRecord(null);
                  setIsEditingExistingTime(false);
                  setModalFeedback(null);
                  setEditExistingTimeError(null);
                }}
                className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                title="Close"
              >
                <X size={12} strokeWidth={2.5} />
              </button>
            </div>
          </div>

          {/* Feedback Toast */}
          {modalFeedback && (
            <div
              className={`p-1.5 rounded-xl text-[10px] font-bold flex items-center gap-1.5 animate-fade-in ${
                modalFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {modalFeedback.type === 'success' ? (
                <Check size={12} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle size={12} className="text-rose-600 shrink-0" />
              )}
              <span className="truncate">{modalFeedback.message}</span>
            </div>
          )}

          {/* EDIT MODE vs VIEW MODE */}
          {isEditingExistingTime ? (
            <div className="space-y-2 my-auto">
              {/* Status Switcher */}
              <div className="grid grid-cols-4 gap-1">
                {(['Present', 'Late', 'Absent', 'Leave'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setEditExistingStatus(st)}
                    className={`py-1 text-[9px] font-black rounded-lg border transition-all cursor-pointer ${
                      editExistingStatus === st
                        ? 'bg-[#FF2D55] text-white border-[#FF2D55]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {/* Time Pickers (if Present/Late) */}
              {editExistingStatus !== 'Leave' && editExistingStatus !== 'Absent' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[9px] font-bold text-emerald-700 block mb-0.5 uppercase tracking-wide">
                      Check-In
                    </label>
                    <input
                      type="time"
                      value={editExistingCheckIn24}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditExistingCheckIn24(val);
                        setEditExistingTimeError(null);
                        const mins = timeStringToMinutes(time24To12Hour(val));
                        if (mins !== null) {
                          setEditExistingStatus(mins > 545 ? 'Late' : 'Present');
                        }
                      }}
                      className="w-full h-7 px-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-amber-700 block mb-0.5 uppercase tracking-wide">
                      Check-Out
                    </label>
                    <input
                      type="time"
                      value={editExistingCheckOut24}
                      onChange={(e) => {
                        setEditExistingCheckOut24(e.target.value);
                        setEditExistingTimeError(null);
                      }}
                      className="w-full h-7 px-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-800"
                    />
                  </div>
                </div>
              )}

              {/* Error message */}
              {editExistingTimeError && (
                <div className="p-1 rounded-lg bg-rose-50 border border-rose-200 text-[9.5px] font-bold text-rose-700 flex items-center gap-1">
                  <AlertCircle size={11} className="shrink-0 text-rose-600" />
                  <span>{editExistingTimeError}</span>
                </div>
              )}

              {/* Save and Cancel buttons */}
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingExistingTime(false);
                    setEditExistingTimeError(null);
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSaveExistingRecordChanges}
                  className="flex-1.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF2D55] to-[#FF4E7E] text-white text-[10.5px] font-bold shadow-xs hover:opacity-95 transition-all flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    <Save size={11} />
                  )}
                  <span>Save</span>
                </button>
              </div>
            </div>
          ) : (
            /* VIEW MODE */
            <div className="space-y-2 my-auto">
              {/* Check In / Out info rows */}
              <div className="grid grid-cols-2 gap-1.5">
                <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-100">
                  <div className="text-[8.5px] font-bold text-emerald-700 uppercase">Check In</div>
                  <div className="text-[11px] font-black text-slate-800 font-mono">
                    {selectedExistingRecord.checkIn || selectedExistingRecord.checkInTime || '--'}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-amber-50/70 border border-amber-100">
                  <div className="text-[8.5px] font-bold text-amber-700 uppercase">Check Out</div>
                  <div className="text-[11px] font-black text-slate-800 font-mono">
                    {selectedExistingRecord.checkOut || selectedExistingRecord.checkOutTime || '--'}
                  </div>
                </div>
              </div>

              {/* Duration */}
              <div className="p-2 rounded-xl bg-pink-50/60 border border-pink-100 flex items-center justify-between">
                <span className="text-[9.5px] font-bold text-[#FF2D55]">Total Duration</span>
                <span className="text-[11.5px] font-black text-[#FF2D55] font-mono">
                  {selectedExistingRecord.workingHours || '--'}
                </span>
              </div>

              {/* Edit Button */}
              <button
                type="button"
                onClick={() => setIsEditingExistingTime(true)}
                className="w-full py-2 rounded-xl bg-pink-50 hover:bg-pink-100 text-[#FF2D55] text-[11px] font-black flex items-center justify-center gap-1.5 border border-pink-200/60 transition-colors cursor-pointer"
              >
                <Pencil size={11} />
                <span>Edit Attendance</span>
              </button>
            </div>
          )}

          <div className="pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setSelectedExistingRecord(null);
                setIsEditingExistingTime(false);
                setModalFeedback(null);
                setEditExistingTimeError(null);
              }}
              className="w-full py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
