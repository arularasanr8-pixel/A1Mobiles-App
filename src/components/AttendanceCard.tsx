import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp, Clock, LogIn, LogOut, Coffee } from 'lucide-react';
import { getShopShiftConfig, timeStringToMinutes } from '../utils/attendanceUtils';

interface AttendanceCardProps {
  attendanceStatus?: 'checked-in' | 'checked-out' | 'leave' | string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  handleCheckIn?: () => void;
  handleCheckOut?: () => void;
  handleLeave?: () => void;
}

export const AttendanceCard: React.FC<AttendanceCardProps> = React.memo(({
  attendanceStatus = 'not-checked-in',
  checkInTime = null,
  checkOutTime = null,
  handleCheckIn,
  handleCheckOut,
  handleLeave,
}) => {
  // Collapsible toggle state (default collapsed, expands down on tap)
  const [isExpanded, setIsExpanded] = useState(false);

  // Dynamic Shift Target based on day of week:
  // Sunday: 9:00 AM - 2:00 PM (5 hours / 300 mins)
  // Monday - Saturday: 9:00 AM - 9:00 PM (12 hours / 720 mins)
  const todayShift = getShopShiftConfig(new Date());
  const targetWorkMinutes = todayShift.targetMinutes;

  // Helper to parse time string like "09:18 AM" into total minutes from start of day
  const parseTimeToMinutes = (timeStr: string | null): number | null => {
    if (!timeStr || timeStr === 'N/A' || timeStr === '--:--' || timeStr === '--:-- --') return null;
    try {
      const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?:\s*([APap][Mm]))?$/);
      if (!match) return null;
      let hours = parseInt(match[1], 10);
      const minutes = parseInt(match[2], 10);
      const meridiem = match[3] ? match[3].toUpperCase() : null;

      if (meridiem === 'PM' && hours < 12) hours += 12;
      if (meridiem === 'AM' && hours === 12) hours = 0;

      return hours * 60 + minutes;
    } catch {
      return null;
    }
  };

  // State to re-evaluate elapsed live time every 1s
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentMinutesFromMidnight = currentTime.getHours() * 60 + currentTime.getMinutes();

  // Strict attendance state evaluation from source of truth
  const isLeave = attendanceStatus === 'leave';
  const hasValidCheckIn = timeStringToMinutes(checkInTime) !== null;
  const hasValidCheckOut = attendanceStatus !== 'checked-in' && timeStringToMinutes(checkOutTime) !== null;

  // 12:00 PM cutoff: if not checked in by 12:00 PM (720 mins), mark absent
  const isPastNoon = currentMinutesFromMidnight >= 720;
  const isAbsent = attendanceStatus === 'absent' || (!hasValidCheckIn && !isLeave && isPastNoon);

  const isCheckedIn = (attendanceStatus === 'checked-in' || (hasValidCheckIn && !hasValidCheckOut)) && !isLeave && !isAbsent;
  const isCheckedOut = (attendanceStatus === 'checked-out' || (hasValidCheckIn && hasValidCheckOut)) && !isLeave && hasValidCheckOut;
  const isNotCheckedIn = !isCheckedIn && !isCheckedOut && !isLeave && !isAbsent;

  // Compute worked minutes & formatted text
  const checkInMins = parseTimeToMinutes(checkInTime);
  const checkOutMins = parseTimeToMinutes(checkOutTime);

  // 09:05 AM threshold: > 545 minutes is Late, <= 545 is Present
  const isLate = hasValidCheckIn && checkInMins !== null && checkInMins > 545;

  let workedSecondsTotal = 0;
  if (!isLeave && !isAbsent && checkInMins !== null) {
    if (isCheckedOut && checkOutMins !== null && checkOutMins >= checkInMins) {
      workedSecondsTotal = (checkOutMins - checkInMins) * 60;
    } else if (isCheckedIn) {
      const nowSeconds = currentTime.getHours() * 3600 + currentTime.getMinutes() * 60 + currentTime.getSeconds();
      const checkInSeconds = checkInMins * 60;
      const liveDiff = nowSeconds - checkInSeconds;
      workedSecondsTotal = liveDiff > 0 ? liveDiff : 0;
    }
  }

  const workedHours = Math.floor(workedSecondsTotal / 3600);
  const workedRemainderMins = Math.floor((workedSecondsTotal % 3600) / 60);
  const workedSeconds = workedSecondsTotal % 60;
  const workedMinutes = Math.floor(workedSecondsTotal / 60);
  const progressPercentage = (isLeave || isAbsent) ? 0 : Math.min(100, Math.round((workedMinutes / targetWorkMinutes) * 100));

  const isCheckInDisabled = isCheckedIn || isCheckedOut || isLeave || isAbsent;
  const isCheckOutDisabled = !isCheckedIn || isCheckedOut || isLeave || isAbsent;
  const isLeaveDisabled = isCheckedIn || isCheckedOut || isLeave || isAbsent;

  return (
    <div 
      style={{ width: '100%', maxWidth: '400px' }}
      className="w-full max-w-[400px] relative rounded-[28px] bg-white/40 backdrop-blur-2xl border border-white/80 p-3 shadow-[0_16px_40px_rgba(255,175,195,0.45),inset_0_1px_2px_rgba(255,255,255,0.95)] flex flex-col gap-2.5 select-none transition-all mx-auto"
      id="attendance-card-exact-match"
    >
      {/* Sunday Timing Alert Banner if today is Sunday */}
      {todayShift.isSunday && (
        <div className="w-full px-2.5 py-1 rounded-[14px] bg-gradient-to-r from-amber-500/15 via-rose-500/15 to-pink-500/15 border border-amber-300/60 backdrop-blur-md flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
            <span className="text-[10px] font-black text-amber-900 tracking-tight">
              Sunday Working: 9:00 AM – 2:00 PM (5 hrs)
            </span>
          </div>
          <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-white text-[8px] font-black uppercase tracking-wider shrink-0">
            Sunday
          </span>
        </div>
      )}

      {/* ========================================================= */}
      {/* TOP ROW: 3 ACTION BUTTONS (CHECK IN, CHECK OUT, LEAVE)    */}
      {/* ========================================================= */}
      <div className="grid grid-cols-3 gap-2 w-full">
        
        {/* 1. CHECK IN BUTTON */}
        <button
          onClick={handleCheckIn}
          disabled={isCheckInDisabled}
          type="button"
          className={`bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[18px] p-2 shadow-[0_8px_24px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center gap-1.5 transition-all text-left group min-w-0 ${
            isCheckInDisabled 
              ? 'opacity-40 blur-[1.5px] cursor-not-allowed pointer-events-none' 
              : 'hover:bg-white/55 active:scale-95 cursor-pointer'
          }`}
          title={isCheckedIn || isCheckedOut ? "Check In already recorded" : "Check In - Start your day"}
        >
          {/* Green Enter Squircle Icon */}
          <div 
            style={{ width: '28px', height: '28px' }}
            className={`rounded-[12px] bg-gradient-to-tr from-[#E8F9EE] to-[#D5F5E3] border border-[#B3EBC8] shadow-[0_4px_12px_rgba(34,197,94,0.2),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-center text-[#16A34A] shrink-0 ${
              !isCheckInDisabled ? 'group-hover:scale-105' : ''
            } transition-transform`}
          >
            <svg 
              className="w-4 h-4 text-[#16A34A]" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2.5" 
              strokeLinecap="round" 
              strokeLinejoin="round"
            >
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <polyline points="10 17 15 12 10 7" />
              <line x1="15" y1="12" x2="3" y2="12" />
            </svg>
          </div>

          {/* Texts */}
          <div className="flex flex-col min-w-0 overflow-hidden">
            <span className="text-[8px] font-black text-[#15803D] tracking-tight leading-none uppercase truncate">
              CHECK IN
            </span>
            <span className="text-[7.5px] font-semibold text-[#64748B] tracking-tight leading-none mt-1 truncate">
              {isCheckedIn
                ? (isLate ? 'Late' : 'Checked In')
                : isCheckedOut
                ? 'Finished'
                : isLeave
                ? 'On Leave'
                : isAbsent
                ? 'Absent'
                : 'Start day'}
            </span>
          </div>
        </button>

        {/* 2. CHECK OUT BUTTON */}
        <button
          onClick={handleCheckOut}
          disabled={isCheckOutDisabled}
          type="button"
          className={`bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[18px] p-2 shadow-[0_8px_24px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center gap-1.5 transition-all text-left group min-w-0 ${
            isCheckOutDisabled
              ? 'opacity-40 blur-[1.5px] cursor-not-allowed pointer-events-none' 
              : 'hover:bg-white/55 active:scale-95 cursor-pointer'
          }`}
          title={isCheckedOut ? "Check Out completed" : (!isCheckedIn ? "Please Check In first" : "Check Out - End your day")}
        >
          {/* Orange Exit Squircle Icon */}
          <div 
            style={{ width: '28px', height: '28px' }}
            className={`rounded-[12px] bg-gradient-to-tr from-[#FFF1EB] to-[#FFE0D3] border border-[#FFC4AD] shadow-[0_4px_12px_rgba(249,115,22,0.2),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-center text-[#EA580C] shrink-0 ${
              !isCheckOutDisabled ? 'group-hover:scale-105' : ''
            } transition-transform`}
          >
            <svg 
              className="w-4 h-4 text-[#EA580C]" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2.5" 
              strokeLinecap="round" 
              strokeLinejoin="round"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </div>

          {/* Texts */}
          <div className="flex flex-col min-w-0 overflow-hidden">
            <span className="text-[8px] font-black text-[#EA580C] tracking-tight leading-none uppercase truncate">
              CHECK OUT
            </span>
            <span className="text-[7.5px] font-semibold text-[#64748B] tracking-tight leading-none mt-1 truncate">
              {isCheckedOut ? 'Done' : isCheckedIn ? 'Ready' : 'End day'}
            </span>
          </div>
        </button>

        {/* 3. LEAVE BUTTON */}
        <button
          onClick={handleLeave}
          disabled={isLeaveDisabled}
          type="button"
          className={`bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[18px] p-2 shadow-[0_8px_24px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center gap-1.5 transition-all text-left group min-w-0 ${
            isLeaveDisabled 
              ? 'opacity-40 blur-[1.5px] cursor-not-allowed pointer-events-none' 
              : 'hover:bg-white/55 active:scale-95 cursor-pointer'
          }`}
          title={isCheckedIn ? "Not available during active shift" : (isLeave ? "On Leave Today" : "Apply for Leave")}
        >
          {/* Blue Palm Tree Squircle Icon */}
          <div 
            style={{ width: '28px', height: '28px' }}
            className={`rounded-[12px] bg-gradient-to-tr from-[#EEF4FF] to-[#DBEAFE] border border-[#BFDBFE] shadow-[0_4px_12px_rgba(37,99,235,0.2),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-center text-[#2563EB] shrink-0 ${
              !isCheckedIn ? 'group-hover:scale-105' : ''
            } transition-transform`}
          >
            <svg 
              className="w-4 h-4 text-[#2563EB]" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2.3" 
              strokeLinecap="round" 
              strokeLinejoin="round"
            >
              <path d="M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h11z" />
              <path d="M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-9" />
              <path d="M5.5 8c0 3.31 2.69 6 6 6s6-2.69 6-6" />
              <path d="M12 14v7" />
              <path d="M9 21h6" />
            </svg>
          </div>

          {/* Texts */}
          <div className="flex flex-col min-w-0 overflow-hidden">
            <span className="text-[8px] font-black text-[#2563EB] tracking-tight leading-none uppercase truncate">
              LEAVE
            </span>
            <span className="text-[7.5px] font-semibold text-[#64748B] tracking-tight leading-none mt-1 truncate">
              {isLeave ? 'Applied' : 'Apply'}
            </span>
          </div>
        </button>

      </div>

      {/* ========================================================= */}
      {/* INTERACTIVE EXPAND / COLLAPSE SUMMARY TRIGGER BAR         */}
      {/* ========================================================= */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full bg-white/50 hover:bg-white/70 backdrop-blur-md border border-white/90 rounded-[16px] p-2 px-3 shadow-[0_4px_16px_rgba(255,182,193,0.18)] flex items-center justify-between cursor-pointer transition-all active:scale-[0.99] group"
        title={isExpanded ? "Collapse Details" : "Expand Check-In, Check-Out & Working Hours"}
      >
        <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
          {hasValidCheckIn ? (
            isLate ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 border border-purple-200 text-[8.5px] font-bold text-purple-700 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                Late In: {checkInTime}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[8.5px] font-bold text-[#16A34A] truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                In: {checkInTime}
              </span>
            )
          ) : isLeave ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[8.5px] font-bold text-[#2563EB] truncate">
              On Leave
            </span>
          ) : isAbsent ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[8.5px] font-bold text-[#E11D48] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              Absent (Past 12 PM)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[8.5px] font-bold text-slate-600 truncate">
              Not Checked In
            </span>
          )}

          {hasValidCheckOut && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[8.5px] font-bold text-[#EA580C] truncate">
              Out: {checkOutTime}
            </span>
          )}

          {workedSecondsTotal > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[8.5px] font-bold text-[#FF2D55] truncate">
              <Clock size={10} strokeWidth={2.5} />
              {workedHours}h {workedRemainderMins}m {isCheckedIn ? `${workedSeconds}s` : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 text-[9px] font-bold text-[#FF2D55] shrink-0 group-hover:translate-y-0.5 transition-transform">
          <span>{isExpanded ? 'Hide' : 'Details'}</span>
          {isExpanded ? (
            <ChevronUp size={13} strokeWidth={2.6} />
          ) : (
            <ChevronDown size={13} strokeWidth={2.6} />
          )}
        </div>
      </div>

      {/* ========================================================= */}
      {/* EXPANDABLE DETAILS SECTION (SMOOTH ACCORDION)             */}
      {/* ========================================================= */}
      <div 
        className={`relative z-10 flex flex-col gap-2.5 w-full transition-all duration-300 ease-in-out origin-top overflow-hidden ${
          isExpanded ? 'max-h-[500px] opacity-100 mt-0.5' : 'max-h-0 opacity-0 pointer-events-none'
        }`}
      >
        {/* 1. LIVE TIME LOGS (CHECK IN & CHECK OUT) */}
        <div className="w-full bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[20px] p-2.5 shadow-[0_8px_24px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-between gap-2">
          
          {/* LEFT: CHECK IN TIME SECTION */}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {/* Green Circular Icon */}
            <div 
              style={{ width: '28px', height: '28px' }}
              className="rounded-full bg-gradient-to-tr from-[#E8F9EE] to-[#D5F5E3] border border-[#B3EBC8] shadow-[0_4px_12px_rgba(34,197,94,0.2),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-center text-[#16A34A] shrink-0"
            >
              <svg 
                className="w-4 h-4 text-[#16A34A]" 
                viewBox="0 0 24 24" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="2.5" 
                strokeLinecap="round" 
                strokeLinejoin="round"
              >
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <polyline points="10 17 15 12 10 7" />
                <line x1="15" y1="12" x2="3" y2="12" />
              </svg>
            </div>

            {/* Time text & label */}
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-[7.5px] font-bold text-[#64748B] tracking-wider uppercase leading-none truncate">
                CHECK IN TIME
              </span>
              <div className="flex items-center justify-between gap-1 mt-0.5">
                <span className={`text-[9.5px] font-black tracking-tight leading-none font-mono ${
                  hasValidCheckIn 
                    ? (isLate ? 'text-purple-600' : 'text-[#16A34A]') 
                    : isAbsent 
                    ? 'text-rose-600' 
                    : 'text-[#64748B]'
                }`}>
                  {hasValidCheckIn ? checkInTime : isLeave ? 'Leave' : isAbsent ? 'Absent' : '--:-- --'}
                </span>
                {hasValidCheckIn ? (
                  <span className={`px-1.5 py-0.5 border font-bold text-[7.5px] rounded-full shadow-xs whitespace-nowrap ${
                    isLate
                      ? 'bg-purple-50 border-purple-200 text-purple-700'
                      : 'bg-[#EAF8F0] border-[#B3EBC8] text-[#16A34A]'
                  }`}>
                    {isLate ? 'Late' : 'Present'}
                  </span>
                ) : isLeave ? (
                  <span className="px-1.5 py-0.5 bg-[#EEF4FF] border border-[#BFDBFE] text-[#2563EB] font-bold text-[7.5px] rounded-full shadow-xs whitespace-nowrap">
                    Leave
                  </span>
                ) : isAbsent ? (
                  <span className="px-1.5 py-0.5 bg-rose-50 border border-rose-200 text-[#E11D48] font-bold text-[7.5px] rounded-full shadow-xs whitespace-nowrap">
                    Absent
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 bg-[#F8FAFC] border border-[#E2E8F0] text-[#94A3B8] font-bold text-[7.5px] rounded-full shadow-xs whitespace-nowrap">
                    Pending
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* MIDDLE VERTICAL DIVIDER */}
          <div className="w-[1px] h-7 bg-pink-300/40 shrink-0" />

          {/* RIGHT: CHECK OUT TIME SECTION */}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {/* Orange Circular Icon */}
            <div 
              style={{ width: '28px', height: '28px' }}
              className="rounded-full bg-gradient-to-tr from-[#FFF1EB] to-[#FFE0D3] border border-[#FFC4AD] shadow-[0_4px_12px_rgba(249,115,22,0.2),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-center text-[#EA580C] shrink-0"
            >
              <svg 
                className="w-4 h-4 text-[#EA580C]" 
                viewBox="0 0 24 24" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="2.5" 
                strokeLinecap="round" 
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </div>

            {/* Time text & label */}
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-[7.5px] font-bold text-[#64748B] tracking-wider uppercase leading-none truncate">
                CHECK OUT TIME
              </span>
              <div className="flex items-center justify-between gap-1 mt-0.5">
                <span className={`text-[9.5px] font-black tracking-tight leading-none font-mono ${hasValidCheckOut ? 'text-[#EA580C]' : 'text-[#64748B]'}`}>
                  {hasValidCheckOut ? checkOutTime : isLeave ? 'Leave' : '--:-- --'}
                </span>
                {hasValidCheckOut ? (
                  <span className="px-1.5 py-0.5 bg-[#EAF8F0] border border-[#B3EBC8] text-[#16A34A] font-bold text-[7.5px] rounded-full shadow-xs whitespace-nowrap">
                    Done
                  </span>
                ) : isLeave ? (
                  <span className="px-1.5 py-0.5 bg-[#EEF4FF] border border-[#BFDBFE] text-[#2563EB] font-bold text-[7.5px] rounded-full shadow-xs whitespace-nowrap">
                    Leave
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 bg-[#FFF4F0] border border-[#FED7AA] text-[#EA580C] font-bold text-[7.5px] rounded-full shadow-xs whitespace-nowrap">
                    Pending
                  </span>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* 2. WORKING HOURS CALCULATION WITH ROUNDED PROGRESS BAR */}
        <div 
          style={{
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
          }}
          className="w-full bg-white/45 backdrop-blur-xl border border-white/80 rounded-[18px] p-2 px-2.5 shadow-[0_6px_20px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-between gap-2.5 relative overflow-hidden"
        >
          {/* Left: Circular / Rounded Progress Bar & Percentage */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative w-9 h-9 shrink-0 flex items-center justify-center">
              {/* SVG Circular Progress */}
              <svg className="w-9 h-9 transform -rotate-90" viewBox="0 0 36 36">
                {/* Background Track */}
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  className="stroke-pink-100"
                  strokeWidth="3.2"
                />
                {/* Animated / Gradient Progress Stroke */}
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="url(#workProgressGradientExact)"
                  strokeWidth="3.2"
                  strokeDasharray="87.96"
                  strokeDashoffset={87.96 - (87.96 * Math.min(100, Math.max(0, progressPercentage))) / 100}
                  strokeLinecap="round"
                  className="transition-all duration-700 ease-out"
                />
                <defs>
                  <linearGradient id="workProgressGradientExact" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FF2D55" />
                    <stop offset="100%" stopColor="#FB7185" />
                  </linearGradient>
                </defs>
              </svg>

              {/* Inner Percentage Value */}
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-[8.5px] font-black text-[#0F172A] leading-none">
                  {progressPercentage}%
                </span>
              </div>
            </div>

            {/* Working Hours Labels & Calculated Live Time */}
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-[7.5px] font-bold text-[#64748B] tracking-wider uppercase leading-none truncate">
                  TODAY'S WORKING HOURS
                </span>
                {isCheckedIn && !isCheckedOut && (
                  <span className="inline-flex items-center gap-0.5 px-1 py-0.2 bg-emerald-50 text-emerald-600 border border-emerald-200 text-[6.5px] font-black rounded-full uppercase tracking-tight">
                    <span className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse" />
                    Live
                  </span>
                )}
              </div>
              
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-[12px] font-black text-[#0F172A] tracking-tight leading-none font-mono">
                  {workedSecondsTotal > 0 ? (
                    <>
                      {workedHours}h <span className="text-[10px] text-slate-600 font-bold">{workedRemainderMins}m</span>
                      {isCheckedIn && (
                        <span className="text-[9.5px] text-[#FF2D55] font-black ml-0.5 font-mono">{String(workedSeconds).padStart(2, '0')}s</span>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-400 font-mono text-[11px]">0h 0m 00s</span>
                  )}
                </span>
                <span className="text-[7.5px] font-medium text-slate-400">
                  / {todayShift.targetHours}h Goal {todayShift.isSunday ? '(Sun)' : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Rounded Mini Progress Bar + Remaining Indicator */}
          <div className="flex flex-col items-end min-w-[72px] shrink-0">
            <span className="text-[7.5px] font-bold text-slate-500 leading-none mb-1">
              {progressPercentage >= 100 ? (
                <span className="text-emerald-600 font-black">Goal Met 🎉</span>
              ) : workedMinutes > 0 ? (
                <span>{Math.max(0, todayShift.targetHours - workedHours)}h left</span>
              ) : (
                <span>Shift {todayShift.targetHours}h</span>
              )}
            </span>
            {/* Horizontal Rounded Bar */}
            <div className="w-16 h-1.5 bg-pink-100/70 rounded-full overflow-hidden p-[0.5px]">
              <div 
                style={{ width: `${Math.min(100, Math.max(0, progressPercentage))}%` }}
                className="h-full bg-gradient-to-r from-[#FF2D55] to-[#FB7185] rounded-full transition-all duration-700 ease-out"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
