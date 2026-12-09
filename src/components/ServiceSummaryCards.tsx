import React, { useState } from 'react';
import { Calendar, ChevronDown, Check } from 'lucide-react';

export interface MonthOption {
  id: string; // 'YYYY-MM'
  label: string; // e.g. 'November 2026'
  shortLabel?: string; // 'Nov 2026'
}

export interface ServiceSummaryData {
  thisMonthCount?: number | string;
  thisMonthTrend?: string;
  thisMonthPoints?: number[];
  completedCount?: number | string;
  completedTrend?: string;
  completedPoints?: number[];
  readyCount?: number | string;
  readyTrend?: string;
  readyPoints?: number[];
  pendingCount?: number | string;
  urgentCount?: number | string;
  pendingPoints?: number[];
  returnCount?: number | string;
  returnTrend?: string;
  returnPoints?: number[];
  failedCount?: number | string;
  failedTrend?: string;
  failedPoints?: number[];
  customersCount?: number | string;
  customersTrend?: string;
  customersPoints?: number[];
}

export interface ServiceSummaryCardsProps {
  data?: ServiceSummaryData;
  onMenuClick?: (cardType: string) => void;
  onCardClick?: (cardType: string) => void;
  selectedCard?: string;
  selectedMonth?: string;
  selectedMonthLabel?: string;
  availableMonths?: MonthOption[];
  onMonthChange?: (monthId: string) => void;
}

/**
 * Dynamic Live Sparkline Component
 * - If value <= 0 (or all points <= 0), renders a flat baseline at bottom.
 * - If value > 0, renders a smooth bezier curve and glowing area gradient dynamically scaled.
 */
interface LiveSparklineProps {
  value: number | string;
  points?: number[];
  color: string;
  gradientId: string;
}

export const LiveSparkline: React.FC<LiveSparklineProps> = ({
  value,
  points,
  color,
  gradientId,
}) => {
  const numericVal = typeof value === 'number' ? value : parseFloat(String(value)) || 0;
  const isZero = numericVal <= 0;

  // Geometry: SVG 70x35
  const baselineY = 31;
  const topY = 6;
  const usableHeight = baselineY - topY;

  let coords: { x: number; y: number }[] = [];

  if (isZero) {
    coords = [
      { x: 0, y: baselineY },
      { x: 22, y: baselineY },
      { x: 48, y: baselineY },
      { x: 70, y: baselineY },
    ];
  } else {
    const heightRatio = Math.min(1, Math.max(0.25, (numericVal / Math.max(numericVal, 12)) * 0.85 + 0.15));
    const validPts = Array.isArray(points) ? points.map((p) => (typeof p === 'number' && !isNaN(p) ? Math.max(0, p) : 0)) : [];
    const maxVal = Math.max(...validPts, 0);

    if (validPts.length >= 2 && maxVal > 0) {
      coords = validPts.map((p, i) => {
        const x = (i / (validPts.length - 1)) * 70;
        const ratio = (p / maxVal) * heightRatio;
        const y = baselineY - Math.min(usableHeight, ratio * usableHeight);
        return { x, y };
      });
    } else {
      const waveDistribution = [0.08, 0.25, 0.18, 0.55, 0.45, 0.82, 1.0];
      coords = waveDistribution.map((w, i) => {
        const x = (i / (waveDistribution.length - 1)) * 70;
        const y = baselineY - w * heightRatio * usableHeight;
        return { x, y };
      });
    }
  }

  let linePath = `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i === 0 ? i : i - 1];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[i + 2 < coords.length ? i + 2 : i + 1];

    let cp1x = p1.x + (p2.x - p0.x) / 6;
    let cp1y = p1.y + (p2.y - p0.y) / 6;
    let cp2x = p2.x - (p3.x - p1.x) / 6;
    let cp2y = p2.y - (p3.y - p1.y) / 6;

    cp1y = Math.min(baselineY, Math.max(topY, cp1y));
    cp2y = Math.min(baselineY, Math.max(topY, cp2y));

    linePath += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }

  const fillPath = `${linePath} L 70,35 L 0,35 Z`;

  return (
    <div className="w-[50px] h-[26px] absolute right-0 bottom-0 pointer-events-none overflow-visible">
      <svg
        className="w-full h-full overflow-visible"
        viewBox="0 0 70 35"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={isZero ? 0 : 0.32} />
            <stop offset="100%" stopColor={color} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        <path
          d={fillPath}
          fill={`url(#${gradientId})`}
          className="transition-all duration-500 ease-out"
        />

        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth={isZero ? 1.5 : 2}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={isZero ? 0.35 : 1}
          className="transition-all duration-500 ease-out"
        />
      </svg>
    </div>
  );
};

export const ServiceSummaryCards: React.FC<ServiceSummaryCardsProps> = ({
  data,
  onMenuClick,
  onCardClick,
  selectedCard,
  selectedMonth,
  selectedMonthLabel,
  availableMonths = [],
  onMonthChange,
}) => {
  const [isMonthMenuOpen, setIsMonthMenuOpen] = useState(false);

  const thisMonthCount = data?.thisMonthCount ?? 0;
  const thisMonthTrend = data?.thisMonthTrend ?? '0%';
  const completedCount = data?.completedCount ?? 0;
  const completedTrend = data?.completedTrend ?? '0%';
  const readyCount = data?.readyCount ?? 0;
  const readyTrend = data?.readyTrend ?? '0%';
  const pendingCount = data?.pendingCount ?? 0;
  const urgentCount = data?.urgentCount ?? 0;
  const returnCount = data?.returnCount ?? 0;
  const returnTrend = data?.returnTrend ?? '0%';
  const failedCount = data?.failedCount ?? 0;
  const failedTrend = data?.failedTrend ?? '0%';

  const activeMonthObj = availableMonths.find((m) => m.id === selectedMonth) || (availableMonths.length > 0 ? availableMonths[0] : null);
  const card1MonthTitle = activeMonthObj ? (activeMonthObj.shortLabel || activeMonthObj.label).toUpperCase() : 'THIS MONTH';

  return (
    <div className="w-full max-w-[400px] mx-auto select-none pt-1">
      {/* Month Selector Bar */}
      {availableMonths.length > 0 && (
        <div className="flex items-center justify-between px-1 mb-1.5 relative">
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-5 rounded-[6px] bg-white/80 backdrop-blur-md border border-pink-100 flex items-center justify-center text-[#FF2D75] shadow-2xs">
              <Calendar className="w-3 h-3 stroke-[2.4]" />
            </div>
            <span className="text-[10px] font-black text-slate-800 tracking-tight uppercase">
              {activeMonthObj?.label || selectedMonthLabel || 'Service Overview'}
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMonthMenuOpen((prev) => !prev)}
              className="w-[90px] h-[34px] flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/85 hover:bg-white backdrop-blur-md border border-white/90 text-slate-700 hover:text-[#FF2D75] text-[9.5px] font-extrabold shadow-2xs transition-all cursor-pointer"
            >
              <span>{activeMonthObj?.shortLabel || selectedMonth || 'Select Month'}</span>
              <ChevronDown className="w-3 h-3 ml-[8px] text-slate-400" />
            </button>

            {isMonthMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/10 backdrop-blur-[1px]"
                  onClick={() => setIsMonthMenuOpen(false)}
                />
                <div className="absolute right-0 top-7 z-50 w-48 rounded-2xl bg-white/95 backdrop-blur-2xl border border-white/95 shadow-[0_10px_30px_rgba(255,105,180,0.25)] p-1.5 space-y-0.5">
                  <div className="px-2.5 py-1 text-[8px] font-black uppercase text-slate-400 tracking-wider">
                    Select Month
                  </div>
                  {availableMonths.map((m) => {
                    const isSelected = m.id === selectedMonth;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onMonthChange?.(m.id);
                          setIsMonthMenuOpen(false);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold flex items-center justify-between cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-rose-50 text-[#FF2D75] font-extrabold shadow-2xs'
                            : 'text-slate-700 hover:bg-slate-100/70 hover:text-slate-900'
                        }`}
                      >
                        <span>{m.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#FF2D75] stroke-[2.8]" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <div
        id="service-summary-cards-grid"
        className="grid grid-cols-2 gap-[8px] w-full"
      >
        {/* ========================================================= */}
        {/* ROW 1 - CARD 1: THIS MONTH SERVICES (PINK ACCENT)         */}
        {/* ========================================================= */}
        <div
          id="card-this-month-services"
          onClick={() => onCardClick?.('this_month')}
          style={{
            height: '115px',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className={`group w-full rounded-[16px] p-[8px] bg-white/40 backdrop-blur-2xl border ${
            selectedCard === 'this_month' ? 'border-[#FF2D75] ring-2 ring-[#FF2D75]/20' : 'border-white/75'
          } shadow-[0_6px_20px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between relative overflow-hidden transition-all duration-200 active:scale-[0.98] cursor-pointer`}
        >
          {/* Realistic 3D Background Watermark Icon (50% opacity) — Glossy 3D Smartphone & Repair Wrench */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute -right-1.5 top-2 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
          >
            <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#FF2D75]/35 via-[#F472B6]/20 to-transparent blur-md" />
            <svg
              className="relative w-[80px] h-[80px] drop-shadow-[0_6px_10px_rgba(255,45,117,0.28)]"
              viewBox="0 0 80 80"
              fill="none"
            >
              <defs>
                <linearGradient id="srvPhoneEdge" x1="16" y1="10" x2="54" y2="70" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#F472B6" />
                  <stop offset="100%" stopColor="#9F1239" />
                </linearGradient>
                <linearGradient id="srvPhoneBody" x1="16" y1="8" x2="52" y2="66" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFF1F5" />
                  <stop offset="45%" stopColor="#FF9EC4" />
                  <stop offset="100%" stopColor="#E11D48" />
                </linearGradient>
                <linearGradient id="srvPhoneScreen" x1="20" y1="15" x2="48" y2="58" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="55%" stopColor="#FCE7F3" />
                  <stop offset="100%" stopColor="#FBCFE8" />
                </linearGradient>
                <linearGradient id="srvPhoneGloss" x1="18" y1="14" x2="42" y2="44" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
                <radialGradient id="srvWrenchBadge" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(50 42) rotate(50) scale(22)">
                  <stop offset="0%" stopColor="#FF85B3" />
                  <stop offset="60%" stopColor="#FF2D75" />
                  <stop offset="100%" stopColor="#9F1239" />
                </radialGradient>
              </defs>
              {/* Soft Ground Shadow */}
              <ellipse cx="42" cy="70" rx="23" ry="5" fill="#9F1239" fillOpacity="0.22" />
              <g transform="rotate(-8 38 40)">
                {/* 3D Extruded Smartphone Chassis Depth */}
                <rect x="20.5" y="12.5" width="33" height="54" rx="8.5" fill="url(#srvPhoneEdge)" />
                {/* Main Glossy Smartphone Body */}
                <rect x="18" y="10" width="33" height="54" rx="8.5" fill="url(#srvPhoneBody)" stroke="#FFFFFF" strokeWidth="1.4" />
                {/* Inner Glass Screen */}
                <rect x="21.5" y="15.5" width="26" height="42" rx="4.8" fill="url(#srvPhoneScreen)" stroke="#F9A8D4" strokeWidth="1" />
                {/* Dynamic Island Notch */}
                <rect x="29.5" y="17.5" width="10" height="2.6" rx="1.3" fill="#E11D48" fillOpacity="0.55" />
                {/* Screen Diagonal Glass Specular Reflection */}
                <path d="M22.5 16.5H39L26 49H22.5C22 49 21.5 48.5 21.5 48V17.5C21.5 17 22 16.5 22.5 16.5Z" fill="url(#srvPhoneGloss)" />
                {/* Home Indicator */}
                <rect x="30.5" y="60" width="8" height="1.8" rx="0.9" fill="#FFFFFF" fillOpacity="0.85" />
                {/* Floating 3D Glossy Repair Wrench Medallion */}
                <circle cx="53.5" cy="48.5" r="14.5" fill="#881337" fillOpacity="0.35" />
                <circle cx="52" cy="47" r="14.5" fill="url(#srvWrenchBadge)" stroke="#FFFFFF" strokeWidth="1.8" />
                {/* Embossed Wrench Icon */}
                <path
                  d="M57 42a5 5 0 0 0-6.4 6.4l-4.6 4.6a1.7 1.7 0 0 0 2.4 2.4l4.6-4.6a5 5 0 0 0 6.4-6.4l-2.5 2.5-2.4-2.4 2.5-2.5Z"
                  fill="#9F1239"
                  fillOpacity="0.35"
                  transform="translate(0.9 1.1)"
                />
                <path
                  d="M57 42a5 5 0 0 0-6.4 6.4l-4.6 4.6a1.7 1.7 0 0 0 2.4 2.4l4.6-4.6a5 5 0 0 0 6.4-6.4l-2.5 2.5-2.4-2.4 2.5-2.5Z"
                  fill="#FFFFFF"
                />
                {/* Gloss Highlight on Badge */}
                <path d="M41.5 42.5C43.5 37.5 48.5 34.5 54 35.5C49.5 37 45.5 39.8 43.5 44L41.5 42.5Z" fill="#FFFFFF" fillOpacity="0.55" />
              </g>
              {/* Realistic Shine Sparkle */}
              <path d="M64 15L65.6 18.8L69.5 20.5L65.6 22.2L64 26L62.4 22.2L58.5 20.5L62.4 18.8L64 15Z" fill="#FFFFFF" fillOpacity="0.92" />
            </svg>
          </div>

          <div className="flex items-start justify-between z-10 gap-1">
            <div className="flex items-center gap-[5px] min-w-0">
              <div
                style={{ width: '24px', height: '24px' }}
                className="rounded-[7px] bg-white/85 backdrop-blur-md border border-pink-100 shadow-xs flex items-center justify-center shrink-0"
              >
                <svg className="w-[13px] h-[13px] text-[#FF2D75]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                  <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
                  <path d="M14.7 13.3a1 1 0 0 0-1.4-1.4l-4 4a1 1 0 0 0 1.4 1.4l4-4Z" />
                  <path d="m14 11 1-1a2 2 0 0 1 2.8 2.8l-1 1" />
                </svg>
              </div>
              <div className="flex flex-col min-w-0 leading-none">
                <span className="text-[8.5px] font-black text-[#0F172A] tracking-tight uppercase truncate">
                  {card1MonthTitle}
                </span>
                <span className="text-[7.5px] font-bold text-slate-500 tracking-tight uppercase truncate mt-0.5">
                  SERVICES
                </span>
              </div>
            </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMenuClick?.('this_month');
            }}
            className="text-slate-400 hover:text-slate-600 p-0.5"
            title="Options"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="12" cy="19" r="1.8" />
            </svg>
          </button>
        </div>

        <div className="relative flex items-end justify-between z-10 mt-auto">
          <div className="text-[21px] font-black text-[#0F172A] tracking-tight leading-none">
            {thisMonthCount}
          </div>
          <LiveSparkline
            value={thisMonthCount}
            points={data?.thisMonthPoints}
            color="#FF2D75"
            gradientId="livePinkGrad"
          />
        </div>

        <div className="flex items-center gap-[3px] z-10 mt-1">
          <span className="px-1.5 py-0.5 rounded-[5px] bg-[#FFEAF0] text-[#FF2D75] text-[7.5px] font-bold leading-none truncate">
            ↑ {thisMonthTrend}
          </span>
        </div>
      </div>

      {/* ========================================================= */}
      {/* ROW 1 - CARD 2: COMPLETED SERVICES (GREEN ACCENT)         */}
      {/* ========================================================= */}
      <div
        id="card-completed-services"
        onClick={() => onCardClick?.('completed')}
        style={{
          height: '115px',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className={`group w-full rounded-[16px] p-[8px] bg-white/40 backdrop-blur-2xl border ${
          selectedCard === 'completed' ? 'border-[#22C55E] ring-2 ring-[#22C55E]/20' : 'border-white/75'
        } shadow-[0_6px_20px_rgba(34,197,94,0.15),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between relative overflow-hidden transition-all duration-200 active:scale-[0.98] cursor-pointer`}
      >
        {/* Realistic 3D Background Watermark Icon (50% opacity) — Glossy 3D Emerald Verified Shield */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-1.5 top-2 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
        >
          <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#22C55E]/35 via-[#4ADE80]/20 to-transparent blur-md" />
          <svg
            className="relative w-[80px] h-[80px] drop-shadow-[0_6px_10px_rgba(34,197,94,0.28)]"
            viewBox="0 0 80 80"
            fill="none"
          >
            <defs>
              <linearGradient id="srvShieldEdge" x1="18" y1="10" x2="64" y2="70" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#4ADE80" />
                <stop offset="100%" stopColor="#14532D" />
              </linearGradient>
              <radialGradient id="srvShieldFace" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(32 24) rotate(52) scale(48)">
                <stop offset="0%" stopColor="#ECFDF5" />
                <stop offset="35%" stopColor="#86EFAC" />
                <stop offset="78%" stopColor="#22C55E" />
                <stop offset="100%" stopColor="#15803D" />
              </radialGradient>
              <linearGradient id="srvShieldGloss" x1="18" y1="12" x2="50" y2="46" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Soft Ground Shadow */}
            <ellipse cx="42" cy="70" rx="22" ry="5" fill="#14532D" fillOpacity="0.22" />
            <g transform="rotate(-6 40 39)">
              {/* 3D Extruded Shield Depth */}
              <path
                d="M42.5 11.5L65 20.5V39C65 54.2 55 65.5 42.5 70C30 65.5 20 54.2 20 39V20.5L42.5 11.5Z"
                fill="url(#srvShieldEdge)"
              />
              {/* Main Glossy 3D Shield Body */}
              <path
                d="M40 9L62.5 18V36.5C62.5 51.7 52.5 63 40 67.5C27.5 63 17.5 51.7 17.5 36.5V18L40 9Z"
                fill="url(#srvShieldFace)"
                stroke="#FFFFFF"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              {/* Inner Bevel Rim */}
              <path
                d="M40 13.5L58.5 21V36.5C58.5 49.2 50.2 58.6 40 62.6C29.8 58.6 21.5 49.2 21.5 36.5V21L40 13.5Z"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              {/* Specular Top-Left Glass Reflection */}
              <path
                d="M40 11L58 18.2C47 23 34 31 24 44.5C20.5 40 19.5 36 19.5 32V19.2L40 11Z"
                fill="url(#srvShieldGloss)"
              />
              {/* Raised Glossy Center Seal */}
              <circle cx="40" cy="37.5" r="14" fill="#15803D" fillOpacity="0.25" transform="translate(1 1.4)" />
              <circle cx="40" cy="37.5" r="14" fill="#FFFFFF" fillOpacity="0.28" stroke="#FFFFFF" strokeWidth="1.6" />
              {/* Embossed Thick White Checkmark */}
              <path
                d="M32.5 37.8L37.8 43.2L48.5 31.8"
                stroke="#14532D"
                strokeOpacity="0.35"
                strokeWidth="4.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                transform="translate(1.1 1.4)"
              />
              <path
                d="M32.5 37.8L37.8 43.2L48.5 31.8"
                stroke="#FFFFFF"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
            {/* Realistic Shine Sparkle */}
            <path d="M65 15L66.6 18.8L70.5 20.5L66.6 22.2L65 26L63.4 22.2L59.5 20.5L63.4 18.8L65 15Z" fill="#FFFFFF" fillOpacity="0.92" />
          </svg>
        </div>

        <div className="flex items-start justify-between z-10 gap-1">
          <div className="flex items-center gap-[5px] min-w-0">
            <div
              style={{ width: '24px', height: '24px' }}
              className="rounded-[7px] bg-white/85 backdrop-blur-md border border-emerald-100 shadow-xs flex items-center justify-center shrink-0"
            >
              <svg className="w-[13px] h-[13px] text-[#22C55E]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <div className="flex flex-col min-w-0 leading-none">
              <span className="text-[8.5px] font-black text-[#0F172A] tracking-tight uppercase truncate">
                COMPLETED
              </span>
              <span className="text-[7.5px] font-bold text-slate-500 tracking-tight uppercase truncate mt-0.5">
                SERVICES
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMenuClick?.('completed');
            }}
            className="text-slate-400 hover:text-slate-600 p-0.5"
            title="Options"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="12" cy="19" r="1.8" />
            </svg>
          </button>
        </div>

        <div className="relative flex items-end justify-between z-10 mt-auto">
          <div className="text-[21px] font-black text-[#0F172A] tracking-tight leading-none">
            {completedCount}
          </div>
          <LiveSparkline
            value={completedCount}
            points={data?.completedPoints}
            color="#22C55E"
            gradientId="liveGreenGrad"
          />
        </div>

        <div className="flex items-center gap-[3px] z-10 mt-1">
          <span className="px-1.5 py-0.5 rounded-[5px] bg-[#DCFCE7] text-[#16A34A] text-[7.5px] font-bold leading-none truncate">
            ↑ {completedTrend}
          </span>
        </div>
      </div>

      {/* ========================================================= */}
      {/* ROW 2 - CARD 3: PENDING / READY SERVICES (ORANGE ACCENT)  */}
      {/* ========================================================= */}
      <div
        id="card-pending-services"
        onClick={() => onCardClick?.('pending')}
        style={{
          height: '115px',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className={`group w-full rounded-[16px] p-[8px] bg-white/40 backdrop-blur-2xl border ${
          selectedCard === 'pending' || selectedCard === 'ready' ? 'border-[#F97316] ring-2 ring-[#F97316]/20' : 'border-white/75'
        } shadow-[0_6px_20px_rgba(249,115,22,0.15),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between relative overflow-hidden transition-all duration-200 active:scale-[0.98] cursor-pointer`}
      >
        {/* Realistic 3D Background Watermark Icon (50% opacity) — Glossy 3D Stopwatch & Ready Check Seal */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-1.5 top-2 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
        >
          <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#F97316]/35 via-[#FDBA74]/20 to-[#10B981]/20 blur-md" />
          <svg
            className="relative w-[80px] h-[80px] drop-shadow-[0_6px_10px_rgba(249,115,22,0.28)]"
            viewBox="0 0 80 80"
            fill="none"
          >
            <defs>
              <linearGradient id="srvClockRim" x1="14" y1="14" x2="62" y2="66" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="45%" stopColor="#FB923C" />
                <stop offset="100%" stopColor="#C2410C" />
              </linearGradient>
              <radialGradient id="srvClockDial" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(32 32) rotate(50) scale(28)">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="65%" stopColor="#FFF7ED" />
                <stop offset="100%" stopColor="#FED7AA" />
              </radialGradient>
              <linearGradient id="srvClockGloss" x1="18" y1="20" x2="46" y2="44" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
              <radialGradient id="srvReadyBadge" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(53 50) rotate(50) scale(18)">
                <stop offset="0%" stopColor="#6EE7B7" />
                <stop offset="55%" stopColor="#10B981" />
                <stop offset="100%" stopColor="#047857" />
              </radialGradient>
            </defs>
            {/* Soft Ground Shadow */}
            <ellipse cx="42" cy="70" rx="24" ry="5" fill="#9A3412" fillOpacity="0.22" />
            <g transform="rotate(-6 39 41)">
              {/* Metallic Stopwatch Crown & Side Pusher */}
              <rect x="33" y="9" width="10" height="5" rx="2.5" fill="url(#srvClockRim)" stroke="#FFFFFF" strokeWidth="1" />
              <rect x="36.2" y="13.5" width="3.6" height="4.5" fill="#EA580C" />
              <rect x="52" y="17.5" width="6" height="4" rx="1.8" transform="rotate(35 52 17.5)" fill="url(#srvClockRim)" />
              {/* 3D Extruded Clock Case Depth */}
              <circle cx="40.5" cy="43.5" r="23.5" fill="#9A3412" fillOpacity="0.45" />
              {/* Glossy 3D Outer Bezel */}
              <circle cx="38" cy="41" r="23.5" fill="url(#srvClockRim)" stroke="#FFFFFF" strokeWidth="1.5" />
              {/* Recessed Frosted Watch Face */}
              <circle cx="38" cy="41" r="18.5" fill="url(#srvClockDial)" stroke="#FDBA74" strokeWidth="1.2" />
              {/* Dial Hour Ticks */}
              <line x1="38" y1="25.5" x2="38" y2="28.5" stroke="#EA580C" strokeWidth="2" strokeLinecap="round" />
              <line x1="38" y1="53.5" x2="38" y2="56.5" stroke="#FB923C" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="22.5" y1="41" x2="25.5" y2="41" stroke="#FB923C" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="50.5" y1="41" x2="53.5" y2="41" stroke="#FB923C" strokeWidth="1.8" strokeLinecap="round" />
              {/* 3D Clock Hands with Soft Shadow */}
              <path d="M38 30.5V41L46.5 45.5" stroke="#9A3412" strokeOpacity="0.28" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" transform="translate(1 1.2)" />
              <path d="M38 30.5V41L46.5 45.5" stroke="#EA580C" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="38" cy="41" r="3" fill="#EA580C" stroke="#FFFFFF" strokeWidth="1.2" />
              {/* Curved Crystal Glass Specular Arc */}
              <path d="M22.5 34.5C25 26.8 32.5 22 41 23C34 25.5 28.5 30 25.5 37.5L22.5 34.5Z" fill="url(#srvClockGloss)" />
              {/* Floating 3D Glossy Emerald Ready-for-Pickup Seal */}
              <circle cx="57" cy="56.5" r="12.5" fill="#064E3B" fillOpacity="0.3" />
              <circle cx="55.5" cy="55" r="12.5" fill="url(#srvReadyBadge)" stroke="#FFFFFF" strokeWidth="1.8" />
              <path d="M50.5 55.2L53.8 58.5L60.8 51.2" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            {/* Realistic Shine Sparkle */}
            <path d="M64 16L65.4 19.2L68.6 20.6L65.4 22L64 25.2L62.6 22L59.4 20.6L62.6 19.2L64 16Z" fill="#FFFFFF" fillOpacity="0.9" />
          </svg>
        </div>

        <div className="flex items-start justify-between z-10 gap-1">
          <div className="flex items-center gap-[5px] min-w-0">
            <div
              style={{ width: '24px', height: '24px' }}
              className="rounded-[7px] bg-white/85 backdrop-blur-md border border-orange-100 shadow-xs flex items-center justify-center shrink-0"
            >
              <svg className="w-[13px] h-[13px] text-[#F97316]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <div className="flex flex-col min-w-0 leading-none">
              <span className="text-[8.5px] font-black text-[#0F172A] tracking-tight uppercase truncate">
                PENDING / READY
              </span>
              <span className="text-[7.5px] font-bold text-slate-500 tracking-tight uppercase truncate mt-0.5">
                SERVICES
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMenuClick?.('pending');
            }}
            className="text-slate-400 hover:text-slate-600 p-0.5"
            title="Options"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="12" cy="19" r="1.8" />
            </svg>
          </button>
        </div>

        <div className="relative flex items-end justify-between z-10 mt-auto">
          <div className="flex items-baseline gap-1 leading-none">
            <span className="text-[21px] font-black text-[#0F172A] tracking-tight leading-none" title={`Pending: ${pendingCount}`}>
              {pendingCount}
            </span>
            <span className="text-[14px] font-black text-slate-400 leading-none">/</span>
            <span className="text-[17px] font-black text-[#10B981] tracking-tight leading-none" title={`Ready: ${readyCount}`}>
              {readyCount}
            </span>
          </div>
          <LiveSparkline
            value={pendingCount}
            points={data?.pendingPoints}
            color="#F97316"
            gradientId="liveOrangeGrad"
          />
        </div>

        <div className="flex items-center gap-[3px] z-10 mt-1">
          <span className="px-1.5 py-0.5 rounded-[5px] bg-[#FFEDD5] text-[#EA580C] text-[7.5px] font-bold leading-none truncate">
            {urgentCount > 0 ? `${urgentCount} urgent` : `${pendingCount} Pending`}
          </span>
          <span className="px-1.5 py-0.5 rounded-[5px] bg-[#D1FAE5] text-[#059669] text-[7.5px] font-bold leading-none truncate">
            ✓ {readyCount} Ready
          </span>
        </div>
      </div>

      {/* ========================================================= */}
      {/* ROW 2 - CARD 4: RETURN / FAILED SERVICES (ROSE ACCENT)    */}
      {/* ========================================================= */}
      <div
        id="card-return-services"
        onClick={() => onCardClick?.('return')}
        style={{
          height: '115px',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className={`group w-full rounded-[16px] p-[8px] bg-white/40 backdrop-blur-2xl border ${
          selectedCard === 'return' || selectedCard === 'failed' ? 'border-[#E11D48] ring-2 ring-[#E11D48]/20' : 'border-white/75'
        } shadow-[0_6px_20px_rgba(225,29,72,0.15),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between relative overflow-hidden transition-all duration-200 active:scale-[0.98] cursor-pointer`}
      >
        {/* Realistic 3D Background Watermark Icon (50% opacity) — Glossy 3D Return Emblem & Failed X Disc */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-1.5 top-2 z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
        >
          <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#E11D48]/35 via-[#FB7185]/20 to-transparent blur-md" />
          <svg
            className="relative w-[80px] h-[80px] drop-shadow-[0_6px_10px_rgba(225,29,72,0.28)]"
            viewBox="0 0 80 80"
            fill="none"
          >
            <defs>
              <linearGradient id="srvReturnRim" x1="14" y1="12" x2="66" y2="68" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFE4E6" />
                <stop offset="45%" stopColor="#FB7185" />
                <stop offset="100%" stopColor="#9F1239" />
              </linearGradient>
              <radialGradient id="srvReturnFace" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(33 27) rotate(50) scale(38)">
                <stop offset="0%" stopColor="#FFF1F2" />
                <stop offset="35%" stopColor="#FDA4AF" />
                <stop offset="78%" stopColor="#E11D48" />
                <stop offset="100%" stopColor="#881337" />
              </radialGradient>
              <linearGradient id="srvReturnGloss" x1="20" y1="14" x2="48" y2="42" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Soft Ground Shadow */}
            <ellipse cx="42" cy="70" rx="23" ry="5" fill="#881337" fillOpacity="0.22" />
            <g transform="rotate(-6 40 39)">
              {/* 3D Extruded Medallion Depth */}
              <circle cx="42.5" cy="41.5" r="24.5" fill="#881337" fillOpacity="0.45" />
              {/* Glossy 3D Outer Disc */}
              <circle cx="40" cy="39" r="24.5" fill="url(#srvReturnRim)" stroke="#FFFFFF" strokeWidth="1.6" />
              <circle cx="40" cy="39" r="20.8" fill="url(#srvReturnFace)" />
              {/* Specular Top-Left Glass Arc */}
              <path d="M21 33C23.8 23.5 32.5 17.5 42.5 18.8C34.5 21.5 28 26.8 24.8 35.8L21 33Z" fill="url(#srvReturnGloss)" />
              {/* Embossed Counter-Clockwise Return Loop */}
              <path
                d="M25.5 39a14.5 14.5 0 1 0 4.6-10.6L25.5 33"
                stroke="#881337"
                strokeOpacity="0.35"
                strokeWidth="3.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                transform="translate(1 1.2)"
              />
              <path
                d="M25.5 39a14.5 14.5 0 1 0 4.6-10.6L25.5 33"
                stroke="#FFFFFF"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M25.5 24.5V33H34"
                stroke="#FFFFFF"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Frosted Raised Center Disc with Embossed Failed X */}
              <circle cx="41" cy="40" r="8.8" fill="#881337" fillOpacity="0.28" />
              <circle cx="40" cy="39" r="8.8" fill="#FFFFFF" fillOpacity="0.88" stroke="#FFE4E6" strokeWidth="1.4" />
              <path
                d="M36.5 35.5L43.5 42.5M43.5 35.5L36.5 42.5"
                stroke="#DC2626"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </g>
            {/* Realistic Shine Sparkle */}
            <path d="M65 15L66.5 18.6L70 20L66.5 21.4L65 25L63.5 21.4L60 20L63.5 18.6L65 15Z" fill="#FFFFFF" fillOpacity="0.92" />
          </svg>
        </div>

        <div className="flex items-start justify-between z-10 gap-1">
          <div className="flex items-center gap-[5px] min-w-0">
            <div
              style={{ width: '24px', height: '24px' }}
              className="rounded-[7px] bg-white/85 backdrop-blur-md border border-rose-100 shadow-xs flex items-center justify-center shrink-0"
            >
              <svg className="w-[13px] h-[13px] text-[#E11D48]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </div>
            <div className="flex flex-col min-w-0 leading-none">
              <span className="text-[8.5px] font-black text-[#0F172A] tracking-tight uppercase truncate">
                RETURN / FAILED
              </span>
              <span className="text-[7.5px] font-bold text-slate-500 tracking-tight uppercase truncate mt-0.5">
                SERVICES
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMenuClick?.('return');
            }}
            className="text-slate-400 hover:text-slate-600 p-0.5"
            title="Options"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="12" cy="19" r="1.8" />
            </svg>
          </button>
        </div>

        <div className="relative flex items-end justify-between z-10 mt-auto">
          <div className="flex items-baseline gap-1 leading-none">
            <span className="text-[21px] font-black text-[#0F172A] tracking-tight leading-none" title={`Return: ${returnCount}`}>
              {returnCount}
            </span>
            <span className="text-[14px] font-black text-slate-400 leading-none">/</span>
            <span className="text-[17px] font-black text-[#DC2626] tracking-tight leading-none" title={`Failed: ${failedCount}`}>
              {failedCount}
            </span>
          </div>
          <LiveSparkline
            value={returnCount}
            points={data?.returnPoints}
            color="#E11D48"
            gradientId="liveRedGrad"
          />
        </div>

        <div className="flex items-center gap-[3px] z-10 mt-1">
          <span className="px-1.5 py-0.5 rounded-[5px] bg-[#FFE4E6] text-[#E11D48] text-[7.5px] font-bold leading-none truncate">
            ↩ {returnCount} Return
          </span>
          <span className="px-1.5 py-0.5 rounded-[5px] bg-[#FEE2E2] text-[#DC2626] text-[7.5px] font-bold leading-none truncate">
            ✗ {failedCount} Failed
          </span>
        </div>
        </div>
      </div>
    </div>
  );
};

export default ServiceSummaryCards;
