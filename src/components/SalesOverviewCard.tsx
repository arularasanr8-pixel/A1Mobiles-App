import React, { useState } from 'react';

interface SalesOverviewCardProps {
  month?: string;
  totalSales?: string;
  growthPercent?: string;
  lastPointValue?: string;
  orders?: number | string;
  avgOrderValue?: string;
  itemsSold?: number | string;
  growth?: string;
}

export const SalesOverviewCard: React.FC<SalesOverviewCardProps> = ({
  month = 'This Month',
  totalSales = '₹0',
  growthPercent = '0%',
  lastPointValue = '₹0',
  orders = '0',
  avgOrderValue = '₹0',
  itemsSold = '0',
  growth = '0%',
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  // Chart points mapped for 328px wide container (SVG viewport 300 x 95)
  // Dates: 1 Aug, 6 Aug, 11 Aug, 16 Aug, 21 Aug, 26 Aug, 31 Aug
  const points = [
    { x: 15, y: 78, label: '1 Aug' },
    { x: 62, y: 65, label: '6 Aug' },
    { x: 108, y: 72, label: '11 Aug' },
    { x: 155, y: 55, label: '16 Aug' },
    { x: 202, y: 58, label: '21 Aug' },
    { x: 248, y: 45, label: '26 Aug' },
    { x: 290, y: 24, label: '31 Aug' },
  ];

  // Smooth bezier curve path
  const curvePath = 'M 15,78 C 35,76 48,65 62,65 C 76,65 92,72 108,72 C 124,72 140,56 155,55 C 170,54 188,59 202,58 C 218,57 236,48 248,45 C 262,42 278,30 290,24';
  const areaPath = `${curvePath} L 290,88 L 15,88 Z`;

  return (
    <div
      id="sales-overview-card"
      style={{
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
      }}
      className="w-full max-w-[400px] rounded-[22px] p-[13px] pb-[12px] mx-auto bg-white/40 backdrop-blur-2xl border border-white/75 shadow-[0_8px_28px_rgba(255,175,195,0.22),0_2px_6px_rgba(0,0,0,0.02),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between select-none relative overflow-hidden transition-all duration-300 gap-2"
    >
      {/* ========================================================= */}
      {/* 1. TOP HEADER (CLICKABLE TO EXPAND / COLLAPSE)           */}
      {/* ========================================================= */}
      <div 
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center justify-between cursor-pointer group"
        title={isExpanded ? "Click to collapse chart" : "Click to view sales chart & details"}
      >
        {/* Left: Pink Growth/Analytics Icon + Titles */}
        <div className="flex items-center gap-[9px]">
          {/* Circular Glossy Pink Icon */}
          <div
            style={{ width: '32px', height: '32px' }}
            className="rounded-full bg-white/80 backdrop-blur-md border border-pink-100/90 shadow-[0_3px_10px_rgba(255,45,85,0.18)] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform"
          >
            <svg
              className="w-[17px] h-[17px] text-[#FF2D55]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
              <polyline points="16 7 22 7 22 13" />
              <rect x="3" y="16" width="3" height="4" rx="0.5" fill="currentColor" opacity="0.4" />
              <rect x="8" y="12" width="3" height="8" rx="0.5" fill="currentColor" opacity="0.4" />
              <rect x="13" y="9" width="3" height="11" rx="0.5" fill="currentColor" opacity="0.4" />
            </svg>
          </div>

          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-bold text-[#111827] tracking-tight leading-tight">
                Sales Overview
              </span>
              <span className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-pink-100/80 text-[#FF2D55] transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
                <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[9.5px] font-semibold text-[#4B5563] leading-tight">
                {isExpanded ? 'Tap to collapse' : 'Tap to swipe / expand'}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Glossy Date Pill Button (Aug 2026) */}
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-[5px] px-2.5 py-1 rounded-full bg-white/70 backdrop-blur-md border border-white/90 shadow-[0_2px_8px_rgba(255,175,195,0.2)] text-[#111827] text-[10.5px] font-bold hover:bg-white active:scale-95 transition-all cursor-pointer"
        >
          <svg
            className="w-3.5 h-3.5 text-[#FF2D55]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect width="18" height="17" x="3" y="4.5" rx="2.5" />
            <line x1="8" x2="8" y1="2.5" y2="5.5" />
            <line x1="16" x2="16" y1="2.5" y2="5.5" />
            <line x1="3" x2="21" y1="9.5" y2="9.5" />
            <circle cx="8" cy="13.5" r="0.8" fill="currentColor" />
            <circle cx="12" cy="13.5" r="0.8" fill="currentColor" />
            <circle cx="16" cy="13.5" r="0.8" fill="currentColor" />
          </svg>
          <span>{month}</span>
          <svg className="w-2.5 h-2.5 text-[#4B5563]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>

      {/* Top summary row: Total Sales & Growth (Always visible, tap toggles card) */}
      <div 
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center justify-between cursor-pointer pt-0.5"
      >
        <div className="z-10 relative">
          <p className="text-[10px] font-semibold text-[#4B5563] leading-tight">
            Total Sales
          </p>
          <div className="text-[21px] font-bold text-[#FF1A75] tracking-tight leading-tight mt-0.5 drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)]">
            {totalSales}
          </div>
          <div className="flex items-center gap-[3px] text-[9.5px] leading-tight mt-0.5">
            <span className="text-[#16A34A] font-bold">
              ↑ {growthPercent}
            </span>
            <span className="text-[#374151] font-medium">
              vs Last Month
            </span>
          </div>
        </div>

        {/* Right side teaser: when collapsed, show peak point or expand prompt */}
        {!isExpanded && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] bg-pink-50/90 border border-pink-200/80 text-[10px] font-bold text-[#FF1A75] shadow-2xs">
            <span>Peak: {lastPointValue}</span>
            <svg className="w-3 h-3 animate-bounce" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* 2. EXPANDABLE SECTION: CHART & 4 STATS CARDS              */}
      {/* ========================================================= */}
      <div 
        className={`w-full flex flex-col gap-2 transition-all duration-300 ease-in-out origin-top overflow-hidden ${
          isExpanded ? 'max-h-[350px] opacity-100' : 'max-h-0 opacity-0 pointer-events-none'
        }`}
      >

        {/* Floating Pink Badge on the final peak data point */}
        <div
          style={{ right: '0px', top: '-6px' }}
          className="absolute z-20 px-2 py-0.5 rounded-[7px] bg-[#FF1A75] text-white text-[10px] font-bold shadow-[0_4px_10px_rgba(255,26,117,0.35)] flex items-center justify-center pointer-events-none"
        >
          {lastPointValue}
        </div>

        {/* SVG Curve Chart */}
        <div className="w-full h-[76px] relative -mt-5">
          <svg
            className="w-full h-full overflow-visible"
            viewBox="0 0 300 95"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="salesOverviewGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FF1A75" stopOpacity="0.28" />
                <stop offset="60%" stopColor="#FF1A75" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#FF1A75" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Subtle horizontal baseline grid */}
            <line x1="10" y1="88" x2="295" y2="88" stroke="#F4C7D6" strokeWidth="0.8" strokeDasharray="3 3" opacity="0.6" />

            {/* Vertical dashed guideline drops for each data point */}
            {points.map((p, idx) => (
              <line
                key={idx}
                x1={p.x}
                y1={p.y}
                x2={p.x}
                y2={88}
                stroke="#FF6699"
                strokeWidth="0.75"
                strokeDasharray="2 2"
                opacity="0.35"
              />
            ))}

            {/* Gradient Area under the curve */}
            <path d={areaPath} fill="url(#salesOverviewGrad)" />

            {/* Glowing Smooth Curve Line */}
            <path
              d={curvePath}
              fill="none"
              stroke="#FF1A75"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Data Point Dots */}
            {points.map((p, idx) => {
              const isLast = idx === points.length - 1;
              return (
                <g key={idx}>
                  {isLast ? (
                    // Last point with pulse ring
                    <>
                      <circle cx={p.x} cy={p.y} r="5" fill="#FF1A75" opacity="0.25" className="animate-ping" />
                      <circle cx={p.x} cy={p.y} r="3.8" fill="#FFFFFF" stroke="#FF1A75" strokeWidth="2.2" />
                      <circle cx={p.x} cy={p.y} r="1.5" fill="#FF1A75" />
                    </>
                  ) : (
                    <circle cx={p.x} cy={p.y} r="2.8" fill="#FFFFFF" stroke="#FF1A75" strokeWidth="1.8" />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Dates X-Axis */}
          <div className="flex justify-between items-center text-[7.8px] font-semibold text-[#4B5563] px-1 pt-0.5">
            {points.map((p, i) => (
              <span key={i} className="tracking-tighter">
                {p.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 3. BOTTOM SUMMARY (4 EQUAL MINI SECTIONS WITH ICONS)      */}
      {/* ========================================================= */}
      <div 
        style={{
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        }}
        className="w-full bg-white/60 backdrop-blur-md rounded-[16px] border border-white/90 p-[6px] shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_1px_rgba(255,255,255,0.9)] grid grid-cols-4 items-center divide-x divide-pink-100/70"
      >
        {/* 1. ORDERS */}
        <div className="flex items-center gap-[4px] px-1 justify-center">
          {/* Pink Shopping Bag Squircle */}
          <div className="w-[26px] h-[26px] rounded-[9px] bg-rose-50 border border-rose-200/80 flex items-center justify-center text-[#FF1A75] shrink-0 shadow-2xs">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3h12l2 6H4l2-6z" />
              <path d="M4 9v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9" />
              <path d="M9 13a3 3 0 0 0 6 0" />
            </svg>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[7.5px] font-medium text-[#4B5563] leading-none truncate">
              Orders
            </span>
            <span className="text-[11px] font-bold text-[#FF1A75] leading-tight font-mono truncate">
              {orders}
            </span>
          </div>
        </div>

        {/* 2. AVG. ORDER VALUE */}
        <div className="flex items-center gap-[4px] px-1 justify-center">
          {/* Purple Tag Squircle */}
          <div className="w-[26px] h-[26px] rounded-[9px] bg-purple-50 border border-purple-200/80 flex items-center justify-center text-[#9333EA] shrink-0 shadow-2xs">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.4 2.4 0 0 0 3.394 0l6.708-6.708a2.4 2.4 0 0 0 0-3.394l-8.816-8.602z" />
              <circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" />
            </svg>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[7px] font-medium text-[#4B5563] leading-none truncate">
              Avg. Order Value
            </span>
            <span className="text-[11px] font-bold text-[#9333EA] leading-tight font-mono truncate">
              {avgOrderValue}
            </span>
          </div>
        </div>

        {/* 3. ITEMS SOLD */}
        <div className="flex items-center gap-[4px] px-1 justify-center">
          {/* Blue Cart Squircle */}
          <div className="w-[26px] h-[26px] rounded-[9px] bg-blue-50 border border-blue-200/80 flex items-center justify-center text-[#0066FF] shrink-0 shadow-2xs">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="8" cy="21" r="1" />
              <circle cx="19" cy="21" r="1" />
              <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
            </svg>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[7.5px] font-medium text-[#4B5563] leading-none truncate">
              Items Sold
            </span>
            <span className="text-[11px] font-bold text-[#0066FF] leading-tight font-mono truncate">
              {itemsSold}
            </span>
          </div>
        </div>

        {/* 4. GROWTH */}
        <div className="flex items-center gap-[4px] px-1 justify-center">
          {/* Green Percentage Squircle */}
          <div className="w-[26px] h-[26px] rounded-[9px] bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-[#16A34A] shrink-0 shadow-2xs">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="15" y1="9" x2="9" y2="15" />
              <circle cx="9.5" cy="9.5" r="0.8" fill="currentColor" />
              <circle cx="14.5" cy="14.5" r="0.8" fill="currentColor" />
            </svg>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[7.5px] font-medium text-[#4B5563] leading-none truncate">
              Growth
            </span>
            <span className="text-[11px] font-bold text-[#16A34A] leading-tight font-mono truncate">
              {growth}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
