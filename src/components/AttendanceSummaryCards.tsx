import React, { useMemo, useId } from 'react';
import { Calendar, RotateCcw, ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface AttendanceMetricItem {
  id: string;
  title: string;
  value: number | string;
  changeText: string;
  changeType: 'up' | 'down' | 'neutral';
  accentColor: string;
  bgColor: string;
  borderColor: string;
  iconType: 'present' | 'absent' | 'late' | 'leave';
}

const DEFAULT_METRICS: AttendanceMetricItem[] = [
  {
    id: 'present',
    title: 'PRESENT',
    value: 0,
    changeText: '0 Days',
    changeType: 'neutral',
    accentColor: '#10B981',
    bgColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    iconType: 'present',
  },
  {
    id: 'absent',
    title: 'ABSENT',
    value: 0,
    changeText: '0 Days',
    changeType: 'neutral',
    accentColor: '#F97316',
    bgColor: '#FFF7ED',
    borderColor: '#FFEDD5',
    iconType: 'absent',
  },
  {
    id: 'late',
    title: 'LATE',
    value: 0,
    changeText: '0 Days',
    changeType: 'neutral',
    accentColor: '#8B5CF6',
    bgColor: '#F5F3FF',
    borderColor: '#DDD6FE',
    iconType: 'late',
  },
  {
    id: 'leave',
    title: 'LEAVE',
    value: 0,
    changeText: '0 Days',
    changeType: 'neutral',
    accentColor: '#EC4899',
    bgColor: '#FDF2F8',
    borderColor: '#FBCFE8',
    iconType: 'leave',
  },
];

interface AttendanceSummaryCardsProps {
  metrics?: AttendanceMetricItem[];
  onOpenCalendar?: () => void;
  onCardMenuClick?: (metricId: string) => void;
  selectedMonthName?: string;
  selectedMonthIndex?: number;
  selectedYear?: number;
  isCurrentMonth?: boolean;
  currentMonthName?: string;
  currentYear?: number;
  availableMonths?: { monthIndex: number; year: number; label: string }[];
  onSelectMonthYear?: (monthIndex: number, year: number) => void;
  onResetToCurrentMonth?: () => void;
}

const ALL_MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const ALL_MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const METRIC_THEME: Record<
  AttendanceMetricItem['iconType'],
  {
    label: string;
    color: string;
    barGrad: string;
    iconBg: string;
    iconBorder: string;
    textAccent: string;
  }
> = {
  present: {
    label: 'Present',
    color: '#10B981',
    barGrad: 'from-emerald-500 to-teal-400',
    iconBg: 'bg-emerald-500/[0.12]',
    iconBorder: 'border-emerald-500/20',
    textAccent: 'text-emerald-700',
  },
  late: {
    label: 'Late',
    color: '#8B5CF6',
    barGrad: 'from-violet-500 to-purple-400',
    iconBg: 'bg-violet-500/[0.12]',
    iconBorder: 'border-violet-500/20',
    textAccent: 'text-violet-700',
  },
  absent: {
    label: 'Absent',
    color: '#F97316',
    barGrad: 'from-orange-500 to-amber-400',
    iconBg: 'bg-orange-500/[0.12]',
    iconBorder: 'border-orange-500/20',
    textAccent: 'text-orange-700',
  },
  leave: {
    label: 'Leave',
    color: '#EC4899',
    barGrad: 'from-pink-500 to-rose-400',
    iconBg: 'bg-pink-500/[0.12]',
    iconBorder: 'border-pink-500/20',
    textAccent: 'text-pink-700',
  },
};

export const AttendanceSummaryCards: React.FC<AttendanceSummaryCardsProps> = ({
  metrics = DEFAULT_METRICS,
  onCardMenuClick,
  selectedMonthName,
  selectedMonthIndex = new Date().getMonth(),
  selectedYear = new Date().getFullYear(),
  isCurrentMonth = true,
  currentMonthName = ALL_MONTHS_FULL[new Date().getMonth()],
  onSelectMonthYear,
  onResetToCurrentMonth,
}) => {
  const [isMonthPickerOpen, setIsMonthPickerOpen] = React.useState(false);
  const [pickerYear, setPickerYear] = React.useState<number>(selectedYear);
  const [activeMetricId, setActiveMetricId] = React.useState<string | null>(null);
  const ringGradId = useId();

  React.useEffect(() => {
    setPickerYear(selectedYear);
  }, [selectedYear]);

  const now = new Date();
  const actualCurrentMonthIndex = now.getMonth();
  const actualCurrentYear = now.getFullYear();

  const stats = useMemo(() => {
    const getVal = (type: AttendanceMetricItem['iconType']) => {
      const found = metrics.find((m) => m.iconType === type || m.id === type);
      const num = Number(found?.value ?? 0);
      return Number.isFinite(num) && num > 0 ? num : 0;
    };

    const present = getVal('present');
    const late = getVal('late');
    const absent = getVal('absent');
    const leave = getVal('leave');
    const total = present + late + absent + leave;
    const worked = present + late;
    const attendanceRate = total > 0 ? Math.round((worked / total) * 100) : 0;
    const onTimeRate = worked > 0 ? Math.round((present / worked) * 100) : 0;

    return { present, late, absent, leave, total, worked, attendanceRate, onTimeRate };
  }, [metrics]);

  // Multi-segment chronograph ring geometry (r = 35, circumference ≈ 219.91)
  const ringRadius = 35;
  const ringCircumference = 2 * Math.PI * ringRadius;

  const ringSegments = useMemo(() => {
    if (stats.total <= 0) return [];
    const ordered: { key: AttendanceMetricItem['iconType']; count: number; color: string }[] = [
      { key: 'present', count: stats.present, color: '#10B981' },
      { key: 'late', count: stats.late, color: '#8B5CF6' },
      { key: 'leave', count: stats.leave, color: '#EC4899' },
      { key: 'absent', count: stats.absent, color: '#F97316' },
    ];
    const nonZero = ordered.filter((s) => s.count > 0);
    const gapPx = nonZero.length > 1 ? 4 : 0;
    let offsetAccum = 0;

    return nonZero.map((seg) => {
      const rawLen = (seg.count / stats.total) * ringCircumference;
      const drawLen = Math.max(2, rawLen - gapPx);
      const dashOffset = -offsetAccum;
      offsetAccum += rawLen;
      return {
        ...seg,
        dashArray: `${drawLen} ${ringCircumference}`,
        dashOffset,
      };
    });
  }, [stats, ringCircumference]);

  const orderedMetrics = useMemo(() => {
    const order: AttendanceMetricItem['iconType'][] = ['present', 'late', 'absent', 'leave'];
    return order
      .map((type) => metrics.find((m) => m.iconType === type || m.id === type))
      .filter(Boolean) as AttendanceMetricItem[];
  }, [metrics]);

  const scoreVerdict = useMemo(() => {
    if (stats.total === 0) return { label: 'No logs yet', tone: 'text-slate-400' };
    if (stats.attendanceRate >= 90) return { label: 'Excellent', tone: 'text-emerald-700' };
    if (stats.attendanceRate >= 75) return { label: 'On track', tone: 'text-amber-700' };
    return { label: 'Needs attention', tone: 'text-[#E6002A]' };
  }, [stats.total, stats.attendanceRate]);

  const renderIcon = (type: AttendanceMetricItem['iconType'], color: string) => {
    switch (type) {
      case 'present':
        return (
          <svg
            className="w-4 h-4"
            style={{ color }}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <polyline points="16 11 18 13 22 9" />
          </svg>
        );
      case 'absent':
        return (
          <svg
            className="w-4 h-4"
            style={{ color }}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <line x1="17" y1="11" x2="22" y2="11" />
          </svg>
        );
      case 'late':
        return (
          <svg
            className="w-4 h-4"
            style={{ color }}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9.5" />
            <polyline points="12 6.5 12 12 15.5 14" />
          </svg>
        );
      case 'leave':
        return (
          <svg
            className="w-4 h-4"
            style={{ color }}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="4" width="18" height="18" rx="2.5" ry="2.5" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
            <path d="m9 16 2 2 4-4" />
          </svg>
        );
    }
  };

  const renderRealisticBgIcon = (iconType: AttendanceMetricItem['iconType']) => {
    switch (iconType) {
      case 'present':
        return (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute -right-1.5 -bottom-1.5 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
          >
            <div className="absolute inset-1 rounded-full bg-gradient-to-br from-[#10B981]/35 via-[#34D399]/20 to-transparent blur-md" />
            <svg
              className="relative w-[62px] h-[62px] drop-shadow-[0_4px_8px_rgba(16,185,129,0.28)]"
              viewBox="0 0 80 80"
              fill="none"
            >
              <defs>
                <linearGradient id={`attOvPresentEdge-${ringGradId}`} x1="16" y1="10" x2="64" y2="70" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#34D399" />
                  <stop offset="100%" stopColor="#065F46" />
                </linearGradient>
                <radialGradient id={`attOvPresentFace-${ringGradId}`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(32 24) rotate(50) scale(44)">
                  <stop offset="0%" stopColor="#ECFDF5" />
                  <stop offset="38%" stopColor="#6EE7B7" />
                  <stop offset="80%" stopColor="#10B981" />
                  <stop offset="100%" stopColor="#047857" />
                </radialGradient>
                <linearGradient id={`attOvPresentGloss-${ringGradId}`} x1="18" y1="12" x2="48" y2="44" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
              </defs>
              <ellipse cx="42" cy="70" rx="22" ry="5" fill="#064E3B" fillOpacity="0.2" />
              <g transform="rotate(-6 40 39)">
                <path d="M42.5 12L64 20.5V38.5C64 53.2 54.5 64 42.5 68.5C30.5 64 21 53.2 21 38.5V20.5L42.5 12Z" fill={`url(#attOvPresentEdge-${ringGradId})`} />
                <path d="M40 9.5L61.5 18V36C61.5 50.7 52 61.5 40 66C28 61.5 18.5 50.7 18.5 36V18L40 9.5Z" fill={`url(#attOvPresentFace-${ringGradId})`} stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M40 12L57 18.8C46 23.5 34 31 24.5 43.5C21.2 39 20.5 35 20.5 31V19.5L40 12Z" fill={`url(#attOvPresentGloss-${ringGradId})`} />
                <path d="M31.5 37.5L37.5 43.5L49.5 31" stroke="#064E3B" strokeOpacity="0.32" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" transform="translate(1.1 1.4)" />
                <path d="M31.5 37.5L37.5 43.5L49.5 31" stroke="#FFFFFF" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
              </g>
              <path d="M64 15L65.6 18.8L69.5 20.5L65.6 22.2L64 26L62.4 22.2L58.5 20.5L62.4 18.8L64 15Z" fill="#FFFFFF" fillOpacity="0.92" />
            </svg>
          </div>
        );

      case 'late':
        return (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute -right-1.5 -bottom-1.5 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
          >
            <div className="absolute inset-1 rounded-full bg-gradient-to-br from-[#8B5CF6]/35 via-[#C4B5FD]/22 to-transparent blur-md" />
            <svg
              className="relative w-[62px] h-[62px] drop-shadow-[0_4px_8px_rgba(139,92,246,0.28)]"
              viewBox="0 0 80 80"
              fill="none"
            >
              <defs>
                <linearGradient id={`attOvLateRim-${ringGradId}`} x1="14" y1="14" x2="64" y2="66" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#EDE9FE" />
                  <stop offset="45%" stopColor="#A78BFA" />
                  <stop offset="100%" stopColor="#5B21B6" />
                </linearGradient>
                <radialGradient id={`attOvLateDial-${ringGradId}`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(33 32) rotate(50) scale(28)">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="65%" stopColor="#F5F3FF" />
                  <stop offset="100%" stopColor="#DDD6FE" />
                </radialGradient>
                <linearGradient id={`attOvLateGloss-${ringGradId}`} x1="18" y1="20" x2="46" y2="44" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
              </defs>
              <ellipse cx="42" cy="70" rx="22" ry="5" fill="#4C1D95" fillOpacity="0.22" />
              <g transform="rotate(-6 40 41)">
                <rect x="34.5" y="9" width="11" height="5" rx="2.5" fill={`url(#attOvLateRim-${ringGradId})`} stroke="#FFFFFF" strokeWidth="1" />
                <rect x="38" y="13.5" width="4" height="4.5" fill="#7C3AED" />
                <circle cx="42" cy="43.5" r="24" fill="#4C1D95" fillOpacity="0.4" />
                <circle cx="40" cy="41.5" r="24" fill={`url(#attOvLateRim-${ringGradId})`} stroke="#FFFFFF" strokeWidth="1.6" />
                <circle cx="40" cy="41.5" r="18.8" fill={`url(#attOvLateDial-${ringGradId})`} stroke="#C4B5FD" strokeWidth="1.2" />
                <path d="M40 30V41.5L49 46.5" stroke="#4C1D95" strokeOpacity="0.28" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" transform="translate(1 1.2)" />
                <path d="M40 30V41.5L49 46.5" stroke="#7C3AED" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="40" cy="41.5" r="3" fill="#7C3AED" stroke="#FFFFFF" strokeWidth="1.2" />
                <path d="M24 35C26.5 27.2 34 22.2 42.5 23.2C35.5 25.8 30 30.2 27 38L24 35Z" fill={`url(#attOvLateGloss-${ringGradId})`} />
              </g>
              <path d="M64 16L65.4 19.2L68.6 20.6L65.4 22L64 25.2L62.6 22L59.4 20.6L62.6 19.2L64 16Z" fill="#FFFFFF" fillOpacity="0.9" />
            </svg>
          </div>
        );

      case 'absent':
        return (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute -right-1.5 -bottom-1.5 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
          >
            <div className="absolute inset-1 rounded-full bg-gradient-to-br from-[#F97316]/35 via-[#FDBA74]/22 to-transparent blur-md" />
            <svg
              className="relative w-[62px] h-[62px] drop-shadow-[0_4px_8px_rgba(249,115,22,0.28)]"
              viewBox="0 0 80 80"
              fill="none"
            >
              <defs>
                <linearGradient id={`attOvAbsRim-${ringGradId}`} x1="14" y1="12" x2="66" y2="68" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFEDD5" />
                  <stop offset="45%" stopColor="#FB923C" />
                  <stop offset="100%" stopColor="#C2410C" />
                </linearGradient>
                <radialGradient id={`attOvAbsFace-${ringGradId}`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(33 27) rotate(50) scale(38)">
                  <stop offset="0%" stopColor="#FFF7ED" />
                  <stop offset="35%" stopColor="#FDBA74" />
                  <stop offset="78%" stopColor="#F97316" />
                  <stop offset="100%" stopColor="#9A3412" />
                </radialGradient>
                <linearGradient id={`attOvAbsGloss-${ringGradId}`} x1="20" y1="14" x2="48" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
              </defs>
              <ellipse cx="42" cy="70" rx="22" ry="5" fill="#9A3412" fillOpacity="0.22" />
              <g transform="rotate(-6 40 39)">
                <circle cx="42.5" cy="41.5" r="24" fill="#9A3412" fillOpacity="0.42" />
                <circle cx="40" cy="39" r="24" fill={`url(#attOvAbsRim-${ringGradId})`} stroke="#FFFFFF" strokeWidth="1.6" />
                <circle cx="40" cy="39" r="20" fill={`url(#attOvAbsFace-${ringGradId})`} />
                <path d="M21.5 33C24.2 23.8 32.8 17.8 42.5 19C34.5 21.8 28.2 27 25 35.8L21.5 33Z" fill={`url(#attOvAbsGloss-${ringGradId})`} />
                <path d="M32 31L48 47M48 31L32 47" stroke="#9A3412" strokeOpacity="0.35" strokeWidth="5.2" strokeLinecap="round" transform="translate(1.1 1.3)" />
                <path d="M32 31L48 47M48 31L32 47" stroke="#FFFFFF" strokeWidth="4.6" strokeLinecap="round" />
              </g>
              <path d="M64 15L65.5 18.6L69 20L65.5 21.4L64 25L62.5 21.4L59 20L62.5 18.6L64 15Z" fill="#FFFFFF" fillOpacity="0.92" />
            </svg>
          </div>
        );

      case 'leave':
        return (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute -right-1.5 -bottom-1.5 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
          >
            <div className="absolute inset-1 rounded-full bg-gradient-to-br from-[#EC4899]/35 via-[#F9A8D4]/22 to-transparent blur-md" />
            <svg
              className="relative w-[62px] h-[62px] drop-shadow-[0_4px_8px_rgba(236,72,153,0.28)]"
              viewBox="0 0 80 80"
              fill="none"
            >
              <defs>
                <linearGradient id={`attOvLeaveBody-${ringGradId}`} x1="16" y1="20" x2="66" y2="68" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="55%" stopColor="#FCE7F3" />
                  <stop offset="100%" stopColor="#F9A8D4" />
                </linearGradient>
                <linearGradient id={`attOvLeaveTop-${ringGradId}`} x1="16" y1="16" x2="66" y2="30" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#F472B6" />
                  <stop offset="55%" stopColor="#EC4899" />
                  <stop offset="100%" stopColor="#BE185D" />
                </linearGradient>
              </defs>
              <ellipse cx="42" cy="70" rx="22" ry="5" fill="#9D174D" fillOpacity="0.2" />
              <g transform="rotate(-7 42 42)">
                <rect x="19" y="21" width="48" height="44" rx="10" fill="#BE185D" fillOpacity="0.4" />
                <rect x="16" y="18" width="48" height="44" rx="10" fill={`url(#attOvLeaveBody-${ringGradId})`} stroke="#FFFFFF" strokeWidth="1.6" />
                <path d="M16 28C16 22.477 20.477 18 26 18H54C59.523 18 64 22.477 64 28V31H16V28Z" fill={`url(#attOvLeaveTop-${ringGradId})`} />
                <path d="M22 21.5H58" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.8" strokeLinecap="round" />
                <rect x="27" y="12" width="5" height="12" rx="2.5" fill="#FFFFFF" stroke="#EC4899" strokeWidth="1.2" />
                <rect x="48" y="12" width="5" height="12" rx="2.5" fill="#FFFFFF" stroke="#EC4899" strokeWidth="1.2" />
                {/* Embossed Leave Check Seal inside Calendar */}
                <circle cx="40" cy="46.5" r="10.5" fill="#EC4899" stroke="#FFFFFF" strokeWidth="1.5" />
                <path d="M35.5 46.8L38.6 49.9L45 43.3" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
              </g>
              <path d="M66 14L67.4 17.2L70.6 18.6L67.4 20L66 23.2L64.6 20L61.4 18.6L64.6 17.2L66 14Z" fill="#FFFFFF" fillOpacity="0.92" />
            </svg>
          </div>
        );
    }
  };

  const shortMonthLabel = ALL_MONTHS_SHORT[selectedMonthIndex] || selectedMonthName?.slice(0, 3) || 'Now';
  const shortYearLabel = String(selectedYear).slice(-2);

  return (
    <section
      id="attendance-overview-card"
      style={{
        width: '100%',
        maxWidth: '400px',
        backdropFilter: 'blur(28px)',
        WebkitBackdropFilter: 'blur(28px)',
      }}
      className="relative overflow-hidden w-full max-w-[400px] mx-auto rounded-[28px] p-4 bg-gradient-to-br from-white/82 via-white/64 to-rose-50/55 border border-white/95 shadow-[0_18px_46px_rgba(244,114,182,0.20),0_4px_14px_rgba(15,23,42,0.06),inset_0_1.5px_2px_rgba(255,255,255,0.98)] flex flex-col select-none text-left"
      aria-label="Attendance Overview"
    >
      {/* Top Specular Bevel Hairline */}
      <div className="pointer-events-none absolute inset-x-7 top-0 h-[1px] bg-gradient-to-r from-transparent via-white to-transparent" />

      {/* Ambient Liquid Glass Glow */}
      <div className="pointer-events-none absolute -top-14 -right-12 w-40 h-40 rounded-full bg-rose-300/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-12 w-36 h-36 rounded-full bg-emerald-300/15 blur-3xl" />

      {/* Realistic 3D Background Watermark Icon (50% opacity) — Glossy Attendance Calendar & Check Badge */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute -right-2 top-[56px] z-0 opacity-50"
      >
        <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#FF2D55]/30 via-[#FB7185]/15 to-transparent blur-lg" />
        <svg
          className="relative w-[104px] h-[104px] drop-shadow-[0_8px_14px_rgba(225,29,72,0.22)]"
          viewBox="0 0 96 96"
          fill="none"
        >
          <defs>
            <linearGradient id={`attOvHeroBody-${ringGradId}`} x1="16" y1="22" x2="76" y2="80" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#FFF1F5" />
              <stop offset="100%" stopColor="#FECDD3" />
            </linearGradient>
            <linearGradient id={`attOvHeroTop-${ringGradId}`} x1="16" y1="18" x2="76" y2="34" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="55%" stopColor="#E11D48" />
              <stop offset="100%" stopColor="#9F1239" />
            </linearGradient>
            <radialGradient id={`attOvHeroSeal-${ringGradId}`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(65 62) rotate(50) scale(22)">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="55%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#047857" />
            </radialGradient>
          </defs>
          <ellipse cx="48" cy="83" rx="28" ry="6" fill="#9F1239" fillOpacity="0.18" />
          <g transform="rotate(-7 46 48)">
            <rect x="20" y="23" width="56" height="52" rx="12" fill="#BE123C" fillOpacity="0.34" />
            <rect x="17" y="20" width="56" height="52" rx="12" fill={`url(#attOvHeroBody-${ringGradId})`} stroke="#FFFFFF" strokeWidth="1.8" />
            <path d="M17 32C17 25.373 22.373 20 29 20H61C67.627 20 73 25.373 73 32V35.5H17V32Z" fill={`url(#attOvHeroTop-${ringGradId})`} />
            <path d="M24 24.5H66" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
            <rect x="30" y="13" width="6" height="14" rx="3" fill="#FFFFFF" stroke="#E11D48" strokeWidth="1.2" />
            <rect x="54" y="13" width="6" height="14" rx="3" fill="#FFFFFF" stroke="#E11D48" strokeWidth="1.2" />
            {/* Frosted Calendar Grid Dots */}
            <rect x="25" y="42" width="10" height="7" rx="2.5" fill="#FDA4AF" fillOpacity="0.5" />
            <rect x="39" y="42" width="10" height="7" rx="2.5" fill="#FDA4AF" fillOpacity="0.5" />
            <rect x="53" y="42" width="10" height="7" rx="2.5" fill="#FB7185" fillOpacity="0.55" />
            <rect x="25" y="53" width="10" height="7" rx="2.5" fill="#FDA4AF" fillOpacity="0.45" />
            <rect x="39" y="53" width="10" height="7" rx="2.5" fill="#6EE7B7" fillOpacity="0.7" />
            {/* Floating 3D Glossy Attendance Verified Check Seal */}
            <circle cx="67.5" cy="65.5" r="15.5" fill="#064E3B" fillOpacity="0.3" />
            <circle cx="66" cy="64" r="15.5" fill={`url(#attOvHeroSeal-${ringGradId})`} stroke="#FFFFFF" strokeWidth="2" />
            <path d="M60 64.2L64 68.2L72.5 59.5" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <path d="M79 18L80.6 21.8L84.5 23.5L80.6 25.2L79 29L77.4 25.2L73.5 23.5L77.4 21.8L79 18Z" fill="#FFFFFF" fillOpacity="0.92" />
        </svg>
      </div>

      {/* ========================================================= */}
      {/* 1. HEADER: TITLE + PERIOD METADATA + MONTH PICKER         */}
      {/* ========================================================= */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-[#FF2D55] to-[#D90429] text-white flex items-center justify-center shrink-0 shadow-[0_8px_18px_rgba(255,30,86,0.32),inset_0_1px_1px_rgba(255,255,255,0.45)]">
            <svg
              className="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>

          <div className="min-w-0">
            <h3 className="text-[15px] font-black text-[#0F172A] tracking-tight leading-tight truncate">
              Attendance Overview
            </h3>
            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] leading-none">
              <span className="font-bold text-[#E6002A] whitespace-nowrap">
                {selectedMonthName || currentMonthName} {selectedYear}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className={`font-semibold whitespace-nowrap ${isCurrentMonth ? 'text-emerald-700' : 'text-amber-700'}`}>
                {isCurrentMonth ? 'Current' : 'Archive'}
              </span>
              {!isCurrentMonth && onResetToCurrentMonth && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={onResetToCurrentMonth}
                    className="inline-flex items-center gap-0.5 text-[10.5px] font-extrabold text-[#E6002A] hover:underline cursor-pointer whitespace-nowrap"
                    title="Switch back to current month"
                  >
                    <RotateCcw size={10} strokeWidth={2.6} />
                    <span>Now</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Interactive Month Selector Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPickerYear(selectedYear);
            setIsMonthPickerOpen(true);
          }}
          className={`min-h-[36px] px-3 rounded-[13px] border flex items-center gap-1.5 text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF1E56] ${
            !isCurrentMonth
              ? 'bg-gradient-to-b from-[#FF2D55] to-[#D90429] text-white border-rose-400/50 shadow-[0_6px_16px_rgba(230,0,42,0.28),inset_0_1px_1px_rgba(255,255,255,0.4)]'
              : 'bg-white/80 hover:bg-white text-[#0F172A] border-white/95 shadow-[0_4px_12px_rgba(15,23,42,0.06),inset_0_1px_1px_rgba(255,255,255,0.95)]'
          }`}
          title="Select month and year"
        >
          <Calendar
            size={13.5}
            strokeWidth={2.4}
            className={!isCurrentMonth ? 'text-white' : 'text-[#E6002A]'}
          />
          <span className="font-mono tabular-nums">
            {shortMonthLabel} &apos;{shortYearLabel}
          </span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* 2. HERO CHRONOGRAPH RING + MONTHLY ATTENDANCE SUMMARY     */}
      {/* ========================================================= */}
      <div className="relative z-10 flex items-center gap-4 py-3.5 my-3 border-y border-slate-900/[0.06]">
        {/* Precision Multi-Segment Donut Gauge */}
        <div className="relative w-[90px] h-[90px] shrink-0 flex items-center justify-center">
          <svg className="w-[90px] h-[90px]" viewBox="0 0 96 96" aria-hidden="true">
            <defs>
              <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#10B981" />
                <stop offset="100%" stopColor="#34D399" />
              </linearGradient>
            </defs>

            {/* 12 Subtle Dial Ticks */}
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
              const isCardinal = deg % 90 === 0;
              return (
                <line
                  key={deg}
                  x1="48"
                  y1={isCardinal ? '2.5' : '4'}
                  x2="48"
                  y2="6.5"
                  stroke={isCardinal ? 'rgba(15,23,42,0.22)' : 'rgba(15,23,42,0.10)'}
                  strokeWidth={isCardinal ? '1.5' : '1'}
                  strokeLinecap="round"
                  transform={`rotate(${deg} 48 48)`}
                />
              );
            })}

            {/* Inner Frosted Dial Plate */}
            <circle
              cx="48"
              cy="48"
              r="28"
              fill="rgba(255,255,255,0.72)"
              stroke="rgba(255,255,255,0.95)"
              strokeWidth="1"
            />

            {/* Base Track */}
            <circle
              cx="48"
              cy="48"
              r={ringRadius}
              fill="none"
              stroke="rgba(15,23,42,0.07)"
              strokeWidth="7"
            />

            {/* Multi-Segment Proportional Arcs */}
            {ringSegments.map((seg) => (
              <circle
                key={seg.key}
                cx="48"
                cy="48"
                r={ringRadius}
                fill="none"
                stroke={seg.key === 'present' ? `url(#${ringGradId})` : seg.color}
                strokeWidth="7"
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                strokeLinecap="round"
                transform="rotate(-90 48 48)"
                className="transition-all duration-700 ease-out"
              />
            ))}
          </svg>

          {/* Center Attendance Rate Readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none leading-none">
            <span className="text-[19px] font-black text-[#0F172A] tracking-tight font-mono tabular-nums">
              {stats.attendanceRate}%
            </span>
            <span className="text-[9px] font-bold text-slate-400 mt-0.5">
              Rate
            </span>
          </div>
        </div>

        {/* Right Analytics Summary */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              Monthly attendance
            </span>
            <span className={`text-[11px] font-bold whitespace-nowrap ${scoreVerdict.tone}`}>
              {scoreVerdict.label}
            </span>
          </div>

          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-[26px] font-black text-[#0F172A] tracking-tight leading-none font-mono tabular-nums">
              {stats.worked}
            </span>
            <span className="text-[11.5px] font-bold text-slate-400 whitespace-nowrap tabular-nums">
              / {stats.total} {stats.total === 1 ? 'day' : 'days'} logged
            </span>
          </div>

          {/* Multi-Segment Composition Bar */}
          <div className="mt-3">
            <div className="w-full h-[7px] rounded-full bg-slate-900/[0.07] overflow-hidden flex gap-[2px] p-[1px]">
              {stats.total > 0 ? (
                <>
                  {stats.present > 0 && (
                    <div
                      style={{ width: `${(stats.present / stats.total) * 100}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-700"
                      title={`Present: ${stats.present}`}
                    />
                  )}
                  {stats.late > 0 && (
                    <div
                      style={{ width: `${(stats.late / stats.total) * 100}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-purple-400 transition-all duration-700"
                      title={`Late: ${stats.late}`}
                    />
                  )}
                  {stats.leave > 0 && (
                    <div
                      style={{ width: `${(stats.leave / stats.total) * 100}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-pink-500 to-rose-400 transition-all duration-700"
                      title={`Leave: ${stats.leave}`}
                    />
                  )}
                  {stats.absent > 0 && (
                    <div
                      style={{ width: `${(stats.absent / stats.total) * 100}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-700"
                      title={`Absent: ${stats.absent}`}
                    />
                  )}
                </>
              ) : (
                <div className="w-full h-full rounded-full bg-slate-300/40" />
              )}
            </div>

            <div className="flex items-center justify-between mt-1.5 text-[10.5px] text-slate-500">
              <span className="font-semibold truncate">
                {stats.worked > 0 ? `On-time: ${stats.onTimeRate}%` : 'Awaiting attendance logs'}
              </span>
              <span className="font-mono font-bold text-slate-400 tabular-nums whitespace-nowrap">
                {stats.present}P · {stats.late}L · {stats.absent}A
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 3. SPACIOUS 2×2 EXECUTIVE STAT MATRIX                     */}
      {/* ========================================================= */}
      <div className="relative z-10 grid grid-cols-2 gap-2.5">
        {orderedMetrics.map((item) => {
          const theme = METRIC_THEME[item.iconType];
          const numericVal = Number(item.value) || 0;
          const sharePct = stats.total > 0 ? Math.round((numericVal / stats.total) * 100) : 0;
          const isSelected = activeMetricId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveMetricId((prev) => (prev === item.id ? null : item.id));
                onCardMenuClick?.(item.id);
              }}
              className={`group relative overflow-hidden rounded-[18px] px-3 py-2.5 text-left transition-all duration-150 cursor-pointer active:scale-[0.98] border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF1E56] ${
                isSelected
                  ? 'bg-white/95 border-rose-200/90 shadow-[0_8px_20px_rgba(244,114,182,0.16),inset_0_1px_1px_rgba(255,255,255,1)]'
                  : 'bg-white/62 hover:bg-white/85 border-white/90 shadow-[0_4px_14px_rgba(15,23,42,0.04),inset_0_1px_1px_rgba(255,255,255,0.95)]'
              }`}
            >
              {/* Realistic 3D Background Watermark Icon (50% opacity) */}
              {renderRealisticBgIcon(item.iconType)}

              {/* Top Row: Icon + Label + Percentage Share */}
              <div className="relative z-10 flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-[10px] border flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${theme.iconBg} ${theme.iconBorder}`}
                  >
                    {renderIcon(item.iconType, theme.color)}
                  </div>
                  <span className="text-[11.5px] font-bold text-slate-600 truncate">
                    {theme.label}
                  </span>
                </div>

                <span className={`text-[10.5px] font-extrabold font-mono tabular-nums shrink-0 ${theme.textAccent}`}>
                  {sharePct}%
                </span>
              </div>

              {/* Bottom Row: Big Count + Unit + Mini Share Bar */}
              <div className="relative z-10 mt-2.5 flex items-end justify-between gap-2">
                <div className="flex items-baseline gap-1 leading-none">
                  <span className="text-[22px] font-black text-[#0F172A] tracking-tight font-mono tabular-nums">
                    {numericVal}
                  </span>
                  <span className="text-[10.5px] font-semibold text-slate-400">
                    {numericVal === 1 ? 'day' : 'days'}
                  </span>
                </div>

                <div className="w-12 h-[4px] rounded-full bg-slate-900/[0.07] overflow-hidden mb-1 shrink-0" aria-hidden="true">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${theme.barGrad} transition-all duration-500`}
                    style={{ width: `${numericVal > 0 ? Math.max(12, sharePct) : 0}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* ========================================================= */}
      {/* 4. LIQUID GLASS MONTH & YEAR PICKER MODAL                 */}
      {/* ========================================================= */}
      {isMonthPickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setIsMonthPickerOpen(false)}
        >
          <div
            style={{
              backdropFilter: 'blur(32px)',
              WebkitBackdropFilter: 'blur(32px)',
            }}
            className="w-full max-w-[310px] bg-white/95 rounded-[24px] p-4 shadow-[0_24px_60px_rgba(15,23,42,0.22),0_4px_16px_rgba(244,114,182,0.18)] border border-white text-left animate-in zoom-in-95 duration-150 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-900/[0.07]">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-[10px] bg-rose-500/10 text-[#E6002A] flex items-center justify-center shrink-0">
                  <Calendar size={14} strokeWidth={2.4} />
                </div>
                <h4 className="text-[13px] font-black text-[#0F172A] tracking-tight">
                  Select Month
                </h4>
              </div>

              <div className="flex items-center gap-1">
                <div className="flex items-center gap-0.5 bg-slate-100/90 px-1 py-0.5 rounded-[10px] border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y - 1)}
                    className="w-6 h-6 rounded-lg hover:bg-white flex items-center justify-center text-slate-600 hover:text-[#E6002A] transition-colors cursor-pointer"
                    title="Previous Year"
                    aria-label="Previous Year"
                  >
                    <ChevronLeft size={14} strokeWidth={2.5} />
                  </button>
                  <span className="text-[12px] font-black text-[#0F172A] font-mono tabular-nums px-1.5">
                    {pickerYear}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y + 1)}
                    className="w-6 h-6 rounded-lg hover:bg-white flex items-center justify-center text-slate-600 hover:text-[#E6002A] transition-colors cursor-pointer"
                    title="Next Year"
                    aria-label="Next Year"
                  >
                    <ChevronRight size={14} strokeWidth={2.5} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMonthPickerOpen(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 transition-colors cursor-pointer ml-1"
                  aria-label="Close month picker"
                >
                  <X size={14} strokeWidth={2.4} />
                </button>
              </div>
            </div>

            {/* 12 Months Grid (4 columns × 3 rows) */}
            <div className="grid grid-cols-4 gap-1.5">
              {ALL_MONTHS_SHORT.map((m, idx) => {
                const isSelected = selectedMonthIndex === idx && selectedYear === pickerYear;
                const isCurrentActual = actualCurrentMonthIndex === idx && actualCurrentYear === pickerYear;

                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      onSelectMonthYear?.(idx, pickerYear);
                      setIsMonthPickerOpen(false);
                    }}
                    className={`h-[38px] rounded-[12px] text-[12px] font-bold flex items-center justify-center transition-all cursor-pointer relative active:scale-95 ${
                      isSelected
                        ? 'bg-gradient-to-b from-[#FF2D55] to-[#D90429] text-white shadow-[0_6px_14px_rgba(230,0,42,0.28)] font-extrabold'
                        : isCurrentActual
                        ? 'bg-rose-50 text-[#E6002A] border border-rose-200 font-extrabold'
                        : 'bg-slate-50 text-slate-700 hover:bg-rose-50/70 border border-slate-100'
                    }`}
                  >
                    <span>{m}</span>
                    {isCurrentActual && !isSelected && (
                      <span className="w-1 h-1 rounded-full bg-[#E6002A] absolute bottom-1.5" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quick Reset Action */}
            {!isCurrentMonth || pickerYear !== actualCurrentYear || selectedMonthIndex !== actualCurrentMonthIndex ? (
              <button
                type="button"
                onClick={() => {
                  onResetToCurrentMonth?.();
                  setIsMonthPickerOpen(false);
                }}
                className="w-full min-h-[38px] px-3 rounded-[12px] bg-rose-50 hover:bg-rose-100 text-[#E6002A] text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-rose-200/80"
              >
                <RotateCcw size={12.5} strokeWidth={2.5} />
                <span>Back to {currentMonthName.slice(0, 3)} {actualCurrentYear}</span>
              </button>
            ) : (
              <div className="text-center text-[11px] font-semibold text-slate-400 py-0.5">
                Viewing current month
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
