import React, { useState } from 'react';

export interface CategoryItem {
  name: string;
  amount: string;
  percent: number;
  color: string;
  badgeBg: string;
  badgeText: string;
}

const DEFAULT_CATEGORIES: CategoryItem[] = [
  {
    name: 'Smartphones',
    amount: '₹0',
    percent: 0,
    color: '#FF2D75',
    badgeBg: '#FFF0F4',
    badgeText: '#FF2D75',
  },
  {
    name: 'Accessories',
    amount: '₹0',
    percent: 0,
    color: '#9838FF',
    badgeBg: '#F6ECFF',
    badgeText: '#9838FF',
  },
  {
    name: 'Tablets',
    amount: '₹0',
    percent: 0,
    color: '#1882FF',
    badgeBg: '#EBF4FF',
    badgeText: '#1882FF',
  },
  {
    name: 'Audio',
    amount: '₹0',
    percent: 0,
    color: '#FF8400',
    badgeBg: '#FFF4E6',
    badgeText: '#FF8400',
  },
  {
    name: 'Other Products',
    amount: '₹0',
    percent: 0,
    color: '#55BA19',
    badgeBg: '#EEFAEB',
    badgeText: '#4AA713',
  },
];

interface SalesByCategoryCardProps {
  totalAmount?: string;
  categories?: CategoryItem[];
  onViewAll?: () => void;
}

export const SalesByCategoryCard: React.FC<SalesByCategoryCardProps> = ({
  totalAmount = '₹0',
  categories,
  onViewAll,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const activeCategories = categories && categories.length > 0 ? categories : DEFAULT_CATEGORIES;

  // SVG Donut slice generator
  // Center (70, 70), Outer Radius 64, Inner Radius 40
  const cx = 70;
  const cy = 70;
  const outerR = 64;
  const innerR = 40;
  const midR = (outerR + innerR) / 2;

  // Calculate slices angles from activeCategories percentages
  let currentAngle = -90;
  const slices = activeCategories.map((c) => {
    const p = Math.max(0, c.percent);
    const angleSpan = (p / 100) * 360;
    const startAngle = currentAngle;
    const endAngle = currentAngle + angleSpan;
    currentAngle = endAngle;
    return {
      percent: p,
      color: c.color,
      startAngle,
      endAngle,
      label: p > 0 ? `${Math.round(p)}%` : '',
    };
  });

  const getCoordinates = (angleInDegrees: number, radius: number) => {
    const angleInRadians = ((angleInDegrees - 0.5) * Math.PI) / 180.0;
    return {
      x: cx + radius * Math.cos(angleInRadians),
      y: cy + radius * Math.sin(angleInRadians),
    };
  };

  const createDonutSlicePath = (startAngle: number, endAngle: number, outerRadius: number, innerRadius: number) => {
    const gap = 1.6;
    const sA = startAngle + gap;
    const eA = endAngle - gap;

    const startOuter = getCoordinates(sA, outerRadius);
    const endOuter = getCoordinates(eA, outerRadius);
    const startInner = getCoordinates(sA, innerRadius);
    const endInner = getCoordinates(eA, innerRadius);

    const largeArcFlag = eA - sA > 180 ? 1 : 0;

    return [
      `M ${startOuter.x} ${startOuter.y}`,
      `A ${outerRadius} ${outerRadius} 0 ${largeArcFlag} 1 ${endOuter.x} ${endOuter.y}`,
      `L ${endInner.x} ${endInner.y}`,
      `A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 0 ${startInner.x} ${startInner.y}`,
      'Z',
    ].join(' ');
  };

  return (
    <div
      id="sales-by-category-card"
      style={{
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
      }}
      className="w-full max-w-[400px] rounded-[22px] p-[13px] pb-[12px] mx-auto bg-white/40 backdrop-blur-2xl border border-white/75 shadow-[0_8px_28px_rgba(255,175,195,0.22),0_2px_6px_rgba(0,0,0,0.02),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between select-none relative overflow-hidden transition-all duration-300 gap-2"
    >
      {/* ========================================================= */}
      {/* 1. TOP HEADER (CLICKABLE TO TOGGLE ACCORDION)             */}
      {/* ========================================================= */}
      <div 
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center justify-between cursor-pointer group"
        title={isExpanded ? "Click to collapse category breakdown" : "Click to view category donut chart & breakdown"}
      >
        {/* Left: Circular Pink Pie Chart Icon + Title & Subtitle */}
        <div className="flex items-center gap-[9px]">
          {/* Circular Glossy Icon */}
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
              <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
              <path d="M22 12A10 10 0 0 0 12 2v10z" />
            </svg>
          </div>

          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-bold text-[#111827] tracking-tight leading-tight">
                Sales by Category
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

        {/* Right: Glossy "View All >" Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (onViewAll) onViewAll();
          }}
          className="flex items-center gap-[3px] px-3 py-1 rounded-full bg-white/70 backdrop-blur-md border border-white/90 shadow-[0_2px_8px_rgba(255,175,195,0.2)] text-[#FF2D55] text-[10.5px] font-bold hover:bg-white active:scale-95 transition-all cursor-pointer"
        >
          <span>View All</span>
          <svg className="w-3 h-3 text-[#FF2D55]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      {/* ========================================================= */}
      {/* SUMMARY BAR (VISIBLE WHEN COLLAPSED)                     */}
      {/* ========================================================= */}
      {!isExpanded && (
        <div 
          onClick={() => setIsExpanded(true)}
          className="w-full bg-white/55 hover:bg-white/75 backdrop-blur-md border border-white/90 rounded-[14px] p-2 px-2.5 shadow-[0_4px_16px_rgba(255,175,195,0.16)] flex items-center justify-between cursor-pointer transition-all active:scale-[0.99]"
        >
          <div className="flex items-center gap-2">
            <div className="flex items-center -space-x-1.5">
              {activeCategories.slice(0, 4).map((c, i) => (
                <span 
                  key={i} 
                  style={{ backgroundColor: c.color }} 
                  className="w-3 h-3 rounded-full border border-white shadow-2xs" 
                />
              ))}
            </div>
            <span className="text-[11px] font-bold text-[#111827]">
              Total {totalAmount}
            </span>
          </div>

          <div className="flex items-center gap-1 text-[9px] font-bold text-[#FF2D55]">
            <span>{activeCategories.length} Categories</span>
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 2. EXPANDABLE MAIN CONTENT (DONUT CHART & 5 CATEGORIES)   */}
      {/* ========================================================= */}
      <div 
        className={`w-full flex items-center justify-between gap-2.5 transition-all duration-300 ease-in-out origin-top overflow-hidden pt-1 ${
          isExpanded ? 'max-h-[300px] opacity-100' : 'max-h-0 opacity-0 pointer-events-none'
        }`}
      >
        {/* LEFT: 125x125 px Donut Chart */}
        <div className="relative w-[126px] h-[126px] shrink-0 flex items-center justify-center">
          <svg
            className="w-full h-full drop-shadow-[0_4px_12px_rgba(255,175,195,0.3)]"
            viewBox="0 0 140 140"
          >
            {slices.map((s, idx) => {
              const pathD = createDonutSlicePath(s.startAngle, s.endAngle, outerR, innerR);
              // Calculate text label position in middle of arc
              const midAngle = (s.startAngle + s.endAngle) / 2;
              const textPos = getCoordinates(midAngle, midR);

              return (
                <g key={idx}>
                  <path
                    d={pathD}
                    fill={s.color}
                    className="transition-all hover:opacity-95"
                  />
                  {/* Percentage label inside segment */}
                  <text
                    x={textPos.x}
                    y={textPos.y + 3.5}
                    fill="#FFFFFF"
                    fontSize="9.5"
                    fontWeight="700"
                    textAnchor="middle"
                    className="pointer-events-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]"
                  >
                    {s.label}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Donut Center Hole: "Total" & "₹6,45,320" */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-[10px] font-semibold text-[#4B5563] leading-tight">
              Total
            </span>
            <span className="text-[11.5px] font-bold text-[#111827] tracking-tight leading-tight mt-0.5">
              {totalAmount}
            </span>
          </div>
        </div>

        {/* RIGHT: 5 Category Rows */}
        <div className="flex-1 flex flex-col justify-between space-y-[4.5px] pl-1 min-w-0">
          {activeCategories.map((cat, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-1 text-left text-[11px] leading-tight"
            >
              {/* Left: Color circle + Category Name */}
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  style={{ backgroundColor: cat.color }}
                  className="w-[7px] h-[7px] rounded-full shrink-0 shadow-2xs"
                />
                <span className="text-[#111827] font-semibold truncate max-w-[76px]">
                  {cat.name}
                </span>
              </div>

              {/* Right: Amount + Rounded Percent Badge */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[#111827] font-bold font-mono text-[10.5px]">
                  {cat.amount}
                </span>
                <span
                  style={{
                    backgroundColor: cat.badgeBg,
                    color: cat.badgeText,
                  }}
                  className="px-1.5 py-0.5 rounded-[6px] text-[8.5px] font-bold leading-none shrink-0"
                >
                  {cat.percent}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
