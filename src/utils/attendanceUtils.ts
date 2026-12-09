// Helper utilities for Attendance Time parsing, formatting, and duration calculations

/**
 * Parse any time string into minutes from midnight (0 - 1439).
 * Supports 12-hour (e.g. "09:30 AM", "9:30am", "6:15 PM")
 * and 24-hour formats (e.g. "09:30", "18:15").
 */
export const timeStringToMinutes = (timeStr?: string | null): number | null => {
  if (!timeStr) return null;
  const cleaned = timeStr.trim();
  if (cleaned === '--' || cleaned === 'N/A' || cleaned === '--:--' || cleaned.toLowerCase() === 'missing') {
    return null;
  }

  // 1. Try 12-hour format with AM/PM
  const match12 = cleaned.match(/^(\d{1,2}):(\d{2})(?:\s*([AaPp][Mm]))?$/i);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = parseInt(match12[2], 10);
    const meridiem = match12[3]?.toUpperCase();

    if (meridiem) {
      if (meridiem === 'PM' && hours < 12) hours += 12;
      if (meridiem === 'AM' && hours === 12) hours = 0;
    }

    if (hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60) {
      return hours * 60 + minutes;
    }
  }

  return null;
};

/**
 * Convert minutes from midnight (0 - 1439) to "hh:mm A" format e.g. "09:30 AM".
 */
export const minutesTo12HourString = (totalMinutes: number): string => {
  const normMins = ((totalMinutes % 1440) + 1440) % 1440;
  let hours = Math.floor(normMins / 60);
  const minutes = normMins % 60;
  const meridiem = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${meridiem}`;
};

/**
 * Convert minutes from midnight to "HH:mm" for HTML <input type="time">.
 */
export const minutesTo24HourString = (totalMinutes: number): string => {
  const normMins = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = Math.floor(normMins / 60);
  const minutes = normMins % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

/**
 * Convert 24-hour time string ("HH:mm") into 12-hour format ("hh:mm A").
 */
export const time24To12Hour = (time24?: string | null): string => {
  if (!time24 || time24 === '--' || time24 === 'N/A') return '--';
  const parts = time24.trim().split(':');
  if (parts.length < 2) return '--';
  let h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return '--';
  const meridiem = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${meridiem}`;
};

/**
 * Threshold configurations:
 * - Up to 09:05 AM (545 minutes from midnight): Present
 * - After 09:05 AM (> 545 minutes): Late
 * - Afternoon 12:00 PM (720 minutes from midnight): If no check-in by 12:00 PM, mark Absent
 */
export const LATE_THRESHOLD_MINUTES = 9 * 60 + 5; // 545 minutes (09:05 AM)
export const ABSENT_THRESHOLD_MINUTES = 12 * 60; // 720 minutes (12:00 PM)

/**
 * Check if a check-in time string is considered Late (greater than 09:05 AM).
 */
export const isLateCheckInTime = (timeStr?: string | null): boolean => {
  const mins = timeStringToMinutes(timeStr);
  if (mins === null) return false;
  return mins > LATE_THRESHOLD_MINUTES;
};

/**
 * Returns 'Present' if check-in time is <= 09:05 AM, otherwise 'Late'.
 */
export const getStatusFromCheckInTime = (
  timeStr?: string | null,
  defaultStatus: 'Present' | 'Late' = 'Present'
): 'Present' | 'Late' => {
  const mins = timeStringToMinutes(timeStr);
  if (mins === null) return defaultStatus;
  return mins > LATE_THRESHOLD_MINUTES ? 'Late' : 'Present';
};

/**
 * Check if the current time is past 12:00 PM afternoon.
 */
export const isPast12PM = (date = new Date()): boolean => {
  return date.getHours() >= 12;
};

/**
 * Convert 12-hour time string ("hh:mm A") into 24-hour format ("HH:mm") for inputs.
 */
export const time12To24Hour = (time12?: string | null, defaultFallback = '09:00'): string => {
  if (!time12 || time12 === '--' || time12 === 'N/A') return defaultFallback;
  const mins = timeStringToMinutes(time12);
  if (mins === null) return defaultFallback;
  return minutesTo24HourString(mins);
};

/**
 * Compute difference between check-in and check-out times,
 * returning formatted "XXh YYm" working hours and total duration in minutes.
 */
export const calculateDurationFromTimes = (
  checkInStr?: string | null,
  checkOutStr?: string | null
): { workingHours: string; durationMins: number } => {
  const inMins = timeStringToMinutes(checkInStr);
  const outMins = timeStringToMinutes(checkOutStr);

  if (inMins === null || outMins === null) {
    if (inMins !== null && (!checkOutStr || checkOutStr === '--' || checkOutStr === 'N/A')) {
      return { workingHours: 'Currently Working', durationMins: 0 };
    }
    return { workingHours: '--', durationMins: 0 };
  }

  let diff = outMins - inMins;
  if (diff < 0) {
    diff += 24 * 60; // Crosses midnight
  }

  const hours = Math.floor(diff / 60);
  const minutes = diff % 60;
  const workingHours = `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;

  return { workingHours, durationMins: diff };
};

/**
 * Format a Date or date string to "02 Sep 2026".
 */
export const formatDisplayDate = (dateVal?: any): string => {
  if (!dateVal) return '--';
  if (typeof dateVal === 'string' && /^\d{2}\s+[A-Za-z]{3}\s+\d{4}$/.test(dateVal.trim())) {
    return dateVal.trim();
  }
  try {
    let d: Date;
    if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) {
      const [y, m, day] = dateVal.trim().split('-').map(Number);
      d = new Date(y, m - 1, day);
    } else if (dateVal?.toDate && typeof dateVal.toDate === 'function') {
      d = dateVal.toDate();
    } else if (dateVal?.seconds) {
      d = new Date(dateVal.seconds * 1000);
    } else {
      d = new Date(dateVal);
    }
    if (isNaN(d.getTime())) return String(dateVal);
    const day = String(d.getDate()).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return String(dateVal);
  }
};

/**
 * Format a Date or date string to day name (e.g. "Wed").
 */
export const formatDisplayDay = (dateVal?: any): string => {
  if (!dateVal) return '';
  try {
    let d: Date;
    if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) {
      const [y, m, day] = dateVal.trim().split('-').map(Number);
      d = new Date(y, m - 1, day);
    } else if (dateVal?.toDate && typeof dateVal.toDate === 'function') {
      d = dateVal.toDate();
    } else if (dateVal?.seconds) {
      d = new Date(dateVal.seconds * 1000);
    } else {
      d = new Date(dateVal);
    }
    if (isNaN(d.getTime())) return '';
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[d.getDay()];
  } catch {
    return '';
  }
};

/**
 * Check if a date string, Date object, or timestamp falls on a Sunday.
 */
export const isSundayDate = (dateVal?: any): boolean => {
  if (!dateVal) return false;
  try {
    let d: Date;
    if (dateVal instanceof Date) {
      d = dateVal;
    } else if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) {
      const [y, m, day] = dateVal.trim().split('-').map(Number);
      d = new Date(y, m - 1, day);
    } else if (typeof dateVal === 'string' && /^\d{2}\s+[A-Za-z]{3}\s+\d{4}$/.test(dateVal.trim())) {
      d = new Date(dateVal.trim());
    } else if (dateVal?.toDate && typeof dateVal.toDate === 'function') {
      d = dateVal.toDate();
    } else if (dateVal?.seconds) {
      d = new Date(dateVal.seconds * 1000);
    } else {
      d = new Date(dateVal);
    }
    return !isNaN(d.getTime()) && d.getDay() === 0;
  } catch {
    return false;
  }
};

/**
 * Get shop shift configuration based on day of week:
 * - Sunday: 9:00 AM to 2:00 PM (5 hours target)
 * - Monday - Saturday: 9:00 AM to 9:00 PM (12 hours target)
 */
export interface ShopShiftConfig {
  isSunday: boolean;
  dayType: 'sunday' | 'weekday';
  startTime12: string;
  endTime12: string;
  startTime24: string;
  endTime24: string;
  targetHours: number;
  targetMinutes: number;
  shiftLabel: string;
  shiftBadgeText: string;
  quickCheckOutPresets: { label: string; val: string }[];
}

export const getShopShiftConfig = (dateVal?: any): ShopShiftConfig => {
  const isSun = isSundayDate(dateVal);

  if (isSun) {
    return {
      isSunday: true,
      dayType: 'sunday',
      startTime12: '09:00 AM',
      endTime12: '02:00 PM',
      startTime24: '09:00',
      endTime24: '14:00',
      targetHours: 5,
      targetMinutes: 5 * 60, // 300 mins
      shiftLabel: 'Sunday (9:00 AM - 2:00 PM)',
      shiftBadgeText: 'Sunday: 9 AM - 2 PM (5h)',
      quickCheckOutPresets: [
        { label: '01:30 PM', val: '13:30' },
        { label: '02:00 PM', val: '14:00' },
        { label: '02:30 PM', val: '14:30' },
      ],
    };
  }

  return {
    isSunday: false,
    dayType: 'weekday',
    startTime12: '09:00 AM',
    endTime12: '09:00 PM',
    startTime24: '09:00',
    endTime24: '21:00',
    targetHours: 12,
    targetMinutes: 12 * 60, // 720 mins
    shiftLabel: 'Mon - Sat (9:00 AM - 9:00 PM)',
    shiftBadgeText: 'Mon - Sat: 9 AM - 9 PM (12h)',
    quickCheckOutPresets: [
      { label: '08:00 PM', val: '20:00' },
      { label: '08:30 PM', val: '20:30' },
      { label: '09:00 PM', val: '21:00' },
    ],
  };
};

/**
 * Format a Date or date string to full format "September 10, 2026".
 */
export const formatFullDisplayDate = (dateVal?: any): string => {
  if (!dateVal) return '--';
  try {
    let d: Date;
    if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) {
      const [y, m, day] = dateVal.trim().split('-').map(Number);
      d = new Date(y, m - 1, day);
    } else if (dateVal?.toDate && typeof dateVal.toDate === 'function') {
      d = dateVal.toDate();
    } else if (dateVal?.seconds) {
      d = new Date(dateVal.seconds * 1000);
    } else {
      d = new Date(dateVal);
    }
    if (isNaN(d.getTime())) return String(dateVal);
    const day = d.getDate();
    const fullMonths = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return `${fullMonths[d.getMonth()]} ${day}, ${d.getFullYear()}`;
  } catch {
    return String(dateVal);
  }
};
