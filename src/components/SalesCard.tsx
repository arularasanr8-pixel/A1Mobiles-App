import React, { useState } from 'react';
import { Calendar, ChevronDown, Check } from 'lucide-react';

export interface SalesMonthOption {
  id: string; // YYYY-MM
  label: string; // e.g., "November 2026 (Current)" or "October 2026"
  shortLabel?: string; // e.g., "Nov 2026"
}

export interface SalesCardData {
  todaySales?: string;
  todaySalesTrend?: string;
  thisMonthSales?: string;
  thisMonthTrend?: string;
  totalOrders?: string | number;
  totalOrdersTrend?: string;
  avgOrderValue?: string;
  avgOrderValueTrend?: string;
}

interface SalesCardProps {
  data?: SalesCardData;
  selectedMonth?: string;
  selectedMonthLabel?: string;
  availableMonths?: SalesMonthOption[];
  onMonthChange?: (monthId: string) => void;
}

export const SalesCard: React.FC<SalesCardProps> = ({
  data,
  selectedMonth,
  selectedMonthLabel,
  availableMonths = [],
  onMonthChange,
}) => {
  const [isMonthMenuOpen, setIsMonthMenuOpen] = useState(false);

  const todaySalesVal = data?.todaySales !== undefined ? data.todaySales : '₹0';
  const todayTrendVal = data?.todaySalesTrend || '0%';
  const thisMonthVal = data?.thisMonthSales !== undefined ? data.thisMonthSales : '₹0';
  const thisMonthTrendVal = data?.thisMonthTrend || '0%';
  const totalOrdersVal = data?.totalOrders !== undefined ? data.totalOrders : '0';
  const totalOrdersTrendVal = data?.totalOrdersTrend || '0%';
  const avgOrderVal = data?.avgOrderValue !== undefined ? data.avgOrderValue : '₹0';
  const avgOrderTrendVal = data?.avgOrderValueTrend || '0%';

  const activeMonthObj =
    availableMonths.find((m) => m.id === selectedMonth) ||
    (availableMonths.length > 0 ? availableMonths[0] : null);
  const currentMonthId = new Date().toLocaleDateString('en-CA').slice(0, 7);
  const card2Title =
    activeMonthObj && activeMonthObj.id !== currentMonthId
      ? activeMonthObj.shortLabel || 'This Month'
      : 'This Month';

  const renderTrend = (trendStr: string, comparison: string) => {
    const isNegative = trendStr.startsWith('-');
    const isZero = trendStr === '0%' || trendStr === '0' || trendStr === '+0%' || trendStr === '-0%';
    const cleanTrend = trendStr.replace(/^[+-]/, '');

    let colorClass = 'text-[#16A34A]';
    let icon = '↑ ';
    if (isNegative) {
      colorClass = 'text-[#E11D48]';
      icon = '↓ ';
    } else if (isZero) {
      colorClass = 'text-[#6B7280]';
      icon = '';
    }

    return (
      <div className="flex items-center gap-[3px] text-[9px] leading-none">
        <span className={`${colorClass} font-bold`}>
          {icon}{cleanTrend}
        </span>
        <span className="text-[#1F2937] font-medium">
          {comparison}
        </span>
      </div>
    );
  };

  return (
    <div className="w-full max-w-[400px] mx-auto select-none pt-1">
      {/* Month Selector Bar (Identical to Service Dashboard) */}
      {availableMonths.length > 0 && (
        <div className="flex items-center justify-between px-1 mb-1.5 relative">
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-5 rounded-[6px] bg-white/80 backdrop-blur-md border border-pink-100 flex items-center justify-center text-[#FF2D75] shadow-2xs">
              <Calendar className="w-3 h-3 stroke-[2.4]" />
            </div>
            <span className="text-[10px] font-black text-slate-800 tracking-tight uppercase">
              {activeMonthObj?.label || selectedMonthLabel || 'Sales Overview'}
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMonthMenuOpen((prev) => !prev)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/85 hover:bg-white backdrop-blur-md border border-white/90 text-slate-700 hover:text-[#FF2D75] text-[9.5px] font-extrabold shadow-2xs transition-all cursor-pointer h-[34.05px] w-[90.58px]"
            >
              <span className="ml-[2px]">{activeMonthObj?.shortLabel || selectedMonth || 'Select Month'}</span>
              <ChevronDown className="w-3 h-3 text-slate-400 ml-[7px]" />
            </button>

            {isMonthMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/10 backdrop-blur-[1px]"
                  onClick={() => setIsMonthMenuOpen(false)}
                />
                <div className="absolute right-0 top-7 z-50 w-48 max-h-64 overflow-y-auto no-scrollbar rounded-2xl bg-white/95 backdrop-blur-2xl border border-white/95 shadow-[0_10px_30px_rgba(255,105,180,0.25)] p-1.5 space-y-0.5">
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
        id="salescard-container"
        className="grid grid-cols-2 gap-[10px] w-full max-w-[400px] mx-auto select-none"
      >
      {/* ---------------------------------------------------- */}
      {/* CARD 1: TODAY'S SALES                                */}
      {/* ---------------------------------------------------- */}
      <div 
        id="card-todays-sales"
        style={{ 
          height: '100px',
          paddingLeft: '10px',
          marginLeft: '0px',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className="group relative overflow-hidden w-full rounded-[18px] p-[10px] bg-white/40 backdrop-blur-2xl border border-white/75 shadow-[0_8px_28px_rgba(255,175,195,0.22),0_2px_6px_rgba(0,0,0,0.02),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between transition-transform duration-200 active:scale-[0.98]"
      >
        {/* Realistic 3D Background Watermark Icon (50% opacity) — Glossy Rupee Coins & Growth Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-1.5 bottom-[-4px] z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
        >
          <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#FF1A75]/35 via-[#FB7185]/20 to-transparent blur-md" />
          <svg
            className="relative w-[78px] h-[78px] drop-shadow-[0_6px_10px_rgba(255,26,117,0.28)]"
            viewBox="0 0 80 80"
            fill="none"
          >
            <defs>
              <linearGradient id="salesCoinRim" x1="12" y1="12" x2="66" y2="66" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFE4EE" />
                <stop offset="45%" stopColor="#FF5C9D" />
                <stop offset="100%" stopColor="#BE123C" />
              </linearGradient>
              <radialGradient id="salesCoinFace" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(33 27) rotate(50) scale(34)">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="35%" stopColor="#FF9EC4" />
                <stop offset="80%" stopColor="#FF1A75" />
                <stop offset="100%" stopColor="#9F1239" />
              </radialGradient>
              <linearGradient id="salesCoinStack" x1="16" y1="48" x2="62" y2="70" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FDA4AF" />
                <stop offset="55%" stopColor="#E11D48" />
                <stop offset="100%" stopColor="#881337" />
              </linearGradient>
              <linearGradient id="salesCoinGloss" x1="20" y1="14" x2="48" y2="44" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Soft Ground Shadow */}
            <ellipse cx="44" cy="68" rx="24" ry="5.5" fill="#9F1239" fillOpacity="0.22" />
            {/* Back Stacked 3D Coin Base */}
            <ellipse cx="47" cy="58" rx="20" ry="9" fill="url(#salesCoinStack)" />
            <ellipse cx="47" cy="54" rx="20" ry="8.5" fill="#FF85B3" stroke="#FFE4EE" strokeWidth="1.2" />
            {/* Front Tilted 3D Rupee Coin */}
            <g transform="rotate(-10 40 38)">
              {/* 3D Coin Edge Thickness */}
              <circle cx="42" cy="40" r="22" fill="#9F1239" />
              <circle cx="40" cy="38" r="22" fill="url(#salesCoinRim)" />
              <circle cx="40" cy="38" r="18.5" fill="url(#salesCoinFace)" stroke="#FFE4EE" strokeWidth="1.2" />
              {/* Inner Bevel Ring */}
              <circle cx="40" cy="38" r="14.5" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="2 2" />
              {/* Embossed Rupee Symbol with Soft Drop Shadow */}
              <path
                d="M34.5 29.5H46.5M34.5 34.5H45.5M36.5 29.5C40.8 29.5 42.8 31.6 42.8 34.5C42.8 37.6 40.2 39.5 35.5 39.5L44 48"
                stroke="#881337"
                strokeOpacity="0.35"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                transform="translate(1 1.3)"
              />
              <path
                d="M34.5 29.5H46.5M34.5 34.5H45.5M36.5 29.5C40.8 29.5 42.8 31.6 42.8 34.5C42.8 37.6 40.2 39.5 35.5 39.5L44 48"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Specular Glass Highlight Arc */}
              <path
                d="M23 32C25.5 23.5 33.5 18 42.5 19.5C35.5 22 29.5 26.5 26.5 34.5L23 32Z"
                fill="url(#salesCoinGloss)"
              />
            </g>
            {/* Realistic Light Sparkle */}
            <path d="M62 14L63.8 18.2L68 20L63.8 21.8L62 26L60.2 21.8L56 20L60.2 18.2L62 14Z" fill="#FFFFFF" fillOpacity="0.9" />
          </svg>
        </div>

        {/* Top row: Icon + Label */}
        <div className="relative z-10 flex items-center gap-[8px]">
          {/* Circular 34x34 Icon Container */}
          <div 
            style={{ width: '30px', height: '30px' }}
            className="rounded-full bg-white/70 backdrop-blur-md border border-white/90 shadow-[0_3px_10px_rgba(255,45,85,0.18)] flex items-center justify-center shrink-0"
          >
            {/* Pink Rupee Icon Circle */}
            <div className="w-[20px] h-[20px] rounded-full border-2 border-[#FF1A75] flex items-center justify-center text-[#FF1A75] font-bold text-[11px] leading-none">
              ₹
            </div>
          </div>

          <span className="text-[11px] font-bold text-[#111827] leading-tight tracking-tight">
            Today's Sales
          </span>
        </div>

        {/* Middle row: Big Main Value */}
        <div className="relative z-10 text-[19px] font-bold text-[#FF1A75] tracking-tight leading-none drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)]">
          {todaySalesVal}
        </div>

        {/* Bottom row: Trend vs Yesterday */}
        <div className="relative z-10">
          {renderTrend(todayTrendVal, 'vs Yesterday')}
        </div>
      </div>

      {/* ---------------------------------------------------- */}
      {/* CARD 2: THIS MONTH                                   */}
      {/* ---------------------------------------------------- */}
      <div 
        id="card-this-month"
        style={{ 
          height: '100px',
          paddingLeft: '10px',
          marginLeft: '0px',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className="group relative overflow-hidden w-full rounded-[18px] p-[10px] bg-white/40 backdrop-blur-2xl border border-white/75 shadow-[0_8px_28px_rgba(255,175,195,0.22),0_2px_6px_rgba(0,0,0,0.02),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between transition-transform duration-200 active:scale-[0.98]"
      >
        {/* Realistic 3D Background Watermark Icon (50% opacity) — 3D Glossy Calendar & Growth Bars */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-1.5 bottom-[-4px] z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
        >
          <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#9333EA]/35 via-[#C084FC]/20 to-transparent blur-md" />
          <svg
            className="relative w-[78px] h-[78px] drop-shadow-[0_6px_10px_rgba(147,51,234,0.28)]"
            viewBox="0 0 80 80"
            fill="none"
          >
            <defs>
              <linearGradient id="salesCalBody" x1="16" y1="20" x2="66" y2="68" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#F3E8FF" />
                <stop offset="100%" stopColor="#D8B4FE" />
              </linearGradient>
              <linearGradient id="salesCalTop" x1="16" y1="16" x2="66" y2="30" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#C084FC" />
                <stop offset="55%" stopColor="#9333EA" />
                <stop offset="100%" stopColor="#6B21A8" />
              </linearGradient>
              <linearGradient id="salesCalRing" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="50%" stopColor="#DDD6FE" />
                <stop offset="100%" stopColor="#7E22CE" />
              </linearGradient>
              <linearGradient id="salesCalBar" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#A855F7" />
                <stop offset="100%" stopColor="#6B21A8" />
              </linearGradient>
            </defs>
            {/* Soft Ground Shadow */}
            <ellipse cx="43" cy="69" rx="24" ry="5" fill="#581C87" fillOpacity="0.22" />
            <g transform="rotate(-8 42 42)">
              {/* 3D Calendar Depth Shadow Layer */}
              <rect x="19" y="21" width="48" height="44" rx="10" fill="#7E22CE" fillOpacity="0.45" />
              {/* Main Frosted 3D Calendar Body */}
              <rect x="16" y="18" width="48" height="44" rx="10" fill="url(#salesCalBody)" stroke="#FFFFFF" strokeWidth="1.5" />
              {/* Glossy Purple Header Band */}
              <path d="M16 28C16 22.477 20.477 18 26 18H54C59.523 18 64 22.477 64 28V31H16V28Z" fill="url(#salesCalTop)" />
              {/* Top Specular Gloss Strip */}
              <path d="M22 21.5H58" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.8" strokeLinecap="round" />
              {/* Metallic 3D Binder Rings */}
              <rect x="27" y="12" width="5" height="12" rx="2.5" fill="url(#salesCalRing)" stroke="#FFFFFF" strokeWidth="0.9" />
              <rect x="48" y="12" width="5" height="12" rx="2.5" fill="url(#salesCalRing)" stroke="#FFFFFF" strokeWidth="0.9" />
              {/* Ascending 3D Monthly Revenue Bars inside Calendar */}
              <rect x="24" y="47" width="6.5" height="9" rx="2.2" fill="#C084FC" />
              <rect x="33" y="42" width="6.5" height="14" rx="2.2" fill="#A855F7" />
              <rect x="42" y="37" width="6.5" height="19" rx="2.2" fill="url(#salesCalBar)" />
              <rect x="51" y="33" width="6.5" height="23" rx="2.2" fill="#7E22CE" />
              {/* Gloss Highlight on Tallest Bar */}
              <line x1="53" y1="35.5" x2="53" y2="52" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1.2" strokeLinecap="round" />
              {/* Subtle Curved Upward Trend Line */}
              <path d="M25 43L35 38L44 34L54 29" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </svg>
        </div>

        {/* Top row: Icon + Label */}
        <div className="relative z-10 flex items-center gap-[8px]">
          {/* Circular 34x34 Icon Container */}
          <div 
            style={{ width: '30px', height: '30px' }}
            className="rounded-full bg-white/70 backdrop-blur-md border border-white/90 shadow-[0_3px_10px_rgba(147,51,234,0.18)] flex items-center justify-center shrink-0"
          >
            {/* Purple Calendar Icon */}
            <svg 
              className="w-[16px] h-[16px] text-[#9333EA]" 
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

          <span className="text-[11px] font-bold text-[#111827] leading-tight tracking-tight">
            {card2Title}
          </span>
        </div>

        {/* Middle row: Big Main Value */}
        <div className="relative z-10 text-[19px] font-bold text-[#9333EA] tracking-tight leading-none drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)]">
          {thisMonthVal}
        </div>

        {/* Bottom row: Trend vs Last Month */}
        <div className="relative z-10">
          {renderTrend(thisMonthTrendVal, 'vs Last Month')}
        </div>
      </div>

      {/* ---------------------------------------------------- */}
      {/* CARD 3: TOTAL ORDERS                                 */}
      {/* ---------------------------------------------------- */}
      <div 
        id="card-total-orders"
        style={{ 
          height: '100px',
          marginLeft: '0px',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className="group relative overflow-hidden w-full rounded-[18px] p-[10px] bg-white/40 backdrop-blur-2xl border border-white/75 shadow-[0_8px_28px_rgba(255,175,195,0.22),0_2px_6px_rgba(0,0,0,0.02),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between transition-transform duration-200 active:scale-[0.98]"
      >
        {/* Realistic 3D Background Watermark Icon (50% opacity) — 3D Luxury Shopping Bag & Verified Order Badge */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-1.5 bottom-[-4px] z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
        >
          <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#0066FF]/35 via-[#38BDF8]/20 to-transparent blur-md" />
          <svg
            className="relative w-[78px] h-[78px] drop-shadow-[0_6px_10px_rgba(0,102,255,0.28)]"
            viewBox="0 0 80 80"
            fill="none"
          >
            <defs>
              <linearGradient id="salesBagFront" x1="18" y1="24" x2="58" y2="66" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#BAE6FD" />
                <stop offset="45%" stopColor="#3B82F6" />
                <stop offset="100%" stopColor="#1D4ED8" />
              </linearGradient>
              <linearGradient id="salesBagSide" x1="52" y1="24" x2="68" y2="64" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#1E3A8A" />
              </linearGradient>
              <linearGradient id="salesBagGloss" x1="20" y1="26" x2="46" y2="54" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="salesBagHandle" x1="28" y1="10" x2="50" y2="28" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#60A5FA" />
              </linearGradient>
            </defs>
            {/* Soft Ground Shadow */}
            <ellipse cx="43" cy="69" rx="23" ry="5" fill="#1E3A8A" fillOpacity="0.22" />
            <g transform="rotate(-7 42 44)">
              {/* Back Handle */}
              <path d="M32 25V19C32 14.5 35.8 11 40.5 11C45.2 11 49 14.5 49 19V25" stroke="#1E40AF" strokeWidth="3.2" strokeLinecap="round" />
              {/* 3D Side Gusset Panel */}
              <path d="M54 24L63 27.5L65 61.5C65 63.5 63.6 65 61.6 65.4L54 67V24Z" fill="url(#salesBagSide)" />
              {/* 3D Front Bag Body */}
              <path d="M21 24H54L56 62C56 64.8 53.8 67 51 67H24C21.2 67 19 64.8 19 62L21 24Z" fill="url(#salesBagFront)" stroke="#E0F2FE" strokeWidth="1.3" />
              {/* Specular Glass Sheen across Front Face */}
              <path d="M22.5 26H43L31 64H23.5C21.5 64 20.5 62.5 20.6 60.5L22.5 26Z" fill="url(#salesBagGloss)" />
              {/* Top Fold Lip */}
              <line x1="21" y1="29" x2="54" y2="29" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.4" />
              {/* Front 3D Rope Handle */}
              <path d="M29 29V21C29 16 33 12.5 38 12.5C43 12.5 47 16 47 21V29" stroke="url(#salesBagHandle)" strokeWidth="3.4" strokeLinecap="round" />
              {/* Metallic Handle Grommets */}
              <circle cx="29" cy="30" r="2.2" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="1" />
              <circle cx="47" cy="30" r="2.2" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="1" />
              {/* Floating Glossy Order Check Seal */}
              <circle cx="53" cy="54" r="10.5" fill="#EFF6FF" stroke="#FFFFFF" strokeWidth="1.6" />
              <circle cx="53" cy="54" r="8.2" fill="#2563EB" />
              <path d="M49.5 54.2L52 56.7L56.8 51.6" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </svg>
        </div>

        {/* Top row: Icon + Label */}
        <div className="relative z-10 flex items-center gap-[8px]">
          {/* Circular 34x34 Icon Container */}
          <div 
            style={{ width: '30px', height: '30px' }}
            className="rounded-full bg-white/70 backdrop-blur-md border border-white/90 shadow-[0_3px_10px_rgba(0,102,255,0.18)] flex items-center justify-center shrink-0"
          >
            {/* Blue Shopping Bag Icon */}
            <svg 
              className="w-[16px] h-[16px] text-[#0066FF]" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2.2" 
              strokeLinecap="round" 
              strokeLinejoin="round"
            >
              <path d="M6 3h12l2 6H4l2-6z" />
              <path d="M4 9v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9" />
              <path d="M9 13a3 3 0 0 0 6 0" />
            </svg>
          </div>

          <span className="text-[11px] font-bold text-[#111827] leading-tight tracking-tight">
            Total Orders
          </span>
        </div>

        {/* Middle row: Big Main Value */}
        <div className="relative z-10 text-[19px] font-bold text-[#0066FF] tracking-tight leading-none drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)]">
          {totalOrdersVal}
        </div>

        {/* Bottom row: Trend vs Yesterday */}
        <div className="relative z-10">
          {renderTrend(totalOrdersTrendVal, 'vs Yesterday')}
        </div>
      </div>

      {/* ---------------------------------------------------- */}
      {/* CARD 4: AVG. ORDER VALUE                             */}
      {/* ---------------------------------------------------- */}
      <div 
        id="card-avg-order-value"
        style={{ 
          height: '100px',
          marginLeft: '0px',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className="group relative overflow-hidden w-full rounded-[18px] p-[10px] bg-white/40 backdrop-blur-2xl border border-white/75 shadow-[0_8px_28px_rgba(255,175,195,0.22),0_2px_6px_rgba(0,0,0,0.02),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between transition-transform duration-200 active:scale-[0.98]"
      >
        {/* Realistic 3D Background Watermark Icon (50% opacity) — Glossy 3D Price Tag & Value Coin */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-1.5 bottom-[-4px] z-0 opacity-50 transition-transform duration-300 group-hover:scale-105"
        >
          <div className="absolute inset-2 rounded-full bg-gradient-to-br from-[#FF6600]/35 via-[#FBBF24]/25 to-transparent blur-md" />
          <svg
            className="relative w-[78px] h-[78px] drop-shadow-[0_6px_10px_rgba(255,102,0,0.28)]"
            viewBox="0 0 80 80"
            fill="none"
          >
            <defs>
              <linearGradient id="salesTagBody" x1="16" y1="16" x2="66" y2="66" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FDE68A" />
                <stop offset="42%" stopColor="#FB923C" />
                <stop offset="100%" stopColor="#EA580C" />
              </linearGradient>
              <linearGradient id="salesTagEdge" x1="20" y1="20" x2="68" y2="68" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#EA580C" />
                <stop offset="100%" stopColor="#9A3412" />
              </linearGradient>
              <linearGradient id="salesTagGloss" x1="18" y1="18" x2="50" y2="48" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Soft Ground Shadow */}
            <ellipse cx="44" cy="69" rx="22" ry="5" fill="#9A3412" fillOpacity="0.22" />
            {/* Curved Hanging String */}
            <path d="M27 25C20 18 16 11 23 8C29 5.5 34 12 31 19" stroke="#F97316" strokeWidth="2.4" strokeLinecap="round" />
            {/* 3D Extruded Depth Shadow of Price Tag */}
            <path
              d="M25 18H40.5C42.2 18 43.8 18.7 45 19.9L66.5 41.4C69 43.9 69 47.9 66.5 50.4L51.4 65.5C48.9 68 44.9 68 42.4 65.5L20.9 44C19.7 42.8 19 41.2 19 39.5V24C19 20.7 21.7 18 25 18Z"
              fill="url(#salesTagEdge)"
              transform="translate(2.5 3)"
            />
            {/* Main Glossy 3D Price Tag Body */}
            <path
              d="M25 18H40.5C42.2 18 43.8 18.7 45 19.9L66.5 41.4C69 43.9 69 47.9 66.5 50.4L51.4 65.5C48.9 68 44.9 68 42.4 65.5L20.9 44C19.7 42.8 19 41.2 19 39.5V24C19 20.7 21.7 18 25 18Z"
              fill="url(#salesTagBody)"
              stroke="#FEF3C7"
              strokeWidth="1.5"
            />
            {/* Top Specular Gloss Highlight */}
            <path
              d="M25.5 20.5H39.8C41 20.5 42.2 21 43 21.8L54 32.8C45 33.5 36 37.5 30 45L22.2 37.2C21.4 36.4 21 35.3 21 34.2V25C21 22.5 23 20.5 25.5 20.5Z"
              fill="url(#salesTagGloss)"
            />
            {/* Metallic Eyelet Hole */}
            <circle cx="29.5" cy="28.5" r="4.5" fill="#FFFFFF" stroke="#C2410C" strokeWidth="1.8" />
            <circle cx="29.5" cy="28.5" r="2.2" fill="#FFEDD5" />
            {/* Embossed Value Rupee Symbol on Tag */}
            <g transform="rotate(45 45 45)">
              <path
                d="M39.5 38H50.5M39.5 42.5H49.5M41.2 38C45 38 46.8 39.8 46.8 42.5C46.8 45.2 44.4 47 40.3 47L48 54"
                stroke="#9A3412"
                strokeOpacity="0.35"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                transform="translate(1 1.2)"
              />
              <path
                d="M39.5 38H50.5M39.5 42.5H49.5M41.2 38C45 38 46.8 39.8 46.8 42.5C46.8 45.2 44.4 47 40.3 47L48 54"
                stroke="#FFFFFF"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
            {/* Realistic Shine Spark */}
            <path d="M62 20L63.5 23.5L67 25L63.5 26.5L62 30L60.5 26.5L57 25L60.5 23.5L62 20Z" fill="#FFFFFF" fillOpacity="0.9" />
          </svg>
        </div>

        {/* Top row: Icon + Label */}
        <div className="relative z-10 flex items-center gap-[8px]">
          {/* Circular 34x34 Icon Container */}
          <div 
            style={{ width: '30px', height: '30px' }}
            className="rounded-full bg-white/70 backdrop-blur-md border border-white/90 shadow-[0_3px_10px_rgba(255,102,0,0.18)] flex items-center justify-center shrink-0"
          >
            {/* Orange Price Tag Icon */}
            <svg 
              className="w-[16px] h-[16px] text-[#FF6600]" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2.2" 
              strokeLinecap="round" 
              strokeLinejoin="round"
            >
              <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.4 2.4 0 0 0 3.394 0l6.708-6.708a2.4 2.4 0 0 0 0-3.394l-8.816-8.602z" />
              <circle cx="7.5" cy="7.5" r="1.5" fill="currentColor" />
            </svg>
          </div>

          <span className="text-[11px] font-bold text-[#111827] leading-tight tracking-tight">
            Avg. Order Value
          </span>
        </div>

        {/* Middle row: Big Main Value */}
        <div className="relative z-10 text-[19px] font-bold text-[#FF6600] tracking-tight leading-none drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)]">
          {avgOrderVal}
        </div>

        {/* Bottom row: Trend vs Yesterday */}
        <div className="relative z-10">
          {renderTrend(avgOrderTrendVal, 'vs Yesterday')}
        </div>
      </div>
      </div>
    </div>
  );
};
