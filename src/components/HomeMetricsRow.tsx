import React from 'react';
import { BarChart3, Wrench, Package, Users } from 'lucide-react';

interface HomeMetricsRowProps {
  todaySalesValue?: number;
  todayServicesCount?: number;
  totalStockCount?: number;
  totalCustomersCount?: number;
  onNavigate?: (tab: string) => void;
}

export const HomeMetricsRow: React.FC<HomeMetricsRowProps> = React.memo(({
  todaySalesValue = 0,
  todayServicesCount = 0,
  totalStockCount = 0,
  totalCustomersCount = 0,
  onNavigate,
}) => {
  // Format sales amount cleanly
  const formattedSales = todaySalesValue >= 100000
    ? `₹${(todaySalesValue / 1000).toFixed(1)}k`
    : `₹${Number(todaySalesValue || 0).toLocaleString('en-IN')}`;

  const metrics = [
    {
      id: 'today-sales',
      title: 'Today Sales',
      value: formattedSales,
      badge: '+12%',
      icon: BarChart3,
      iconBg: 'bg-[#E8F8EE]',
      iconColor: 'text-[#10B981]',
      tab: 'sales',
    },
    {
      id: 'today-services',
      title: 'Today Service',
      value: String(todayServicesCount ?? 0),
      badge: '+2',
      icon: Wrench,
      iconBg: 'bg-[#EBF3FF]',
      iconColor: 'text-[#2563EB]',
      tab: 'service',
    },
    {
      id: 'total-stock',
      title: 'Total Stock',
      value: String(totalStockCount ?? 0),
      icon: Package,
      iconBg: 'bg-[#FFF3E8]',
      iconColor: 'text-[#F97316]',
      tab: 'stock',
    },
    {
      id: 'customers',
      title: 'Total Customers',
      value: String(totalCustomersCount ?? 0),
      icon: Users,
      iconBg: 'bg-[#F3E8FF]',
      iconColor: 'text-[#9333EA]',
      tab: 'customers',
    },
  ];

  const cardStyles: Record<string, {
    iconContainerStyle?: React.CSSProperties;
    iconSvgStyle?: React.CSSProperties;
    badgeStyle?: React.CSSProperties;
    valueStyle?: React.CSSProperties;
    titleStyle?: React.CSSProperties;
  }> = {
    'today-sales': {
      iconContainerStyle: { width: '40px', height: '40px', marginLeft: '14px' },
      iconSvgStyle: { width: '20px', height: '20px' },
      badgeStyle: { marginLeft: '-6px', marginTop: '-25px' },
      valueStyle: { fontSize: '15px' },
      titleStyle: { marginLeft: '0px', marginTop: '0px' },
    },
    'today-services': {
      iconContainerStyle: { width: '40px', height: '40px', marginLeft: '14px' },
      iconSvgStyle: { width: '20px', height: '20px' },
      badgeStyle: { marginLeft: '1px', marginTop: '-25px' },
      valueStyle: { fontSize: '15px' },
    },
    'total-stock': {
      iconContainerStyle: { width: '40px', height: '40px', marginLeft: '14px' },
      iconSvgStyle: { width: '20px', height: '20px' },
      valueStyle: { fontSize: '15px' },
    },
    'customers': {
      iconContainerStyle: { width: '40px', height: '40px', marginLeft: '14px' },
      iconSvgStyle: { width: '20px', height: '20px' },
      valueStyle: { fontSize: '15px' },
    },
  };

  return (
    <div className="w-full max-w-[400px] mx-auto px-0 py-1.5 z-20 overflow-hidden select-none">
      {/* 1x4 Grid (4 cards in 1 row) fitting exactly within 400px width with no scrollbar */}
      <div className="grid grid-cols-4 gap-1.5 w-full max-w-[400px]">
        {metrics.map((m) => {
          const Icon = m.icon;
          const custom = cardStyles[m.id] || {};

          return (
            <div
              key={m.id}
              onClick={() => onNavigate?.(m.tab)}
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
                height: '82px',
              }}
              className="group relative w-full h-[82px] bg-white/45 hover:bg-white/65 backdrop-blur-2xl border border-white/80 hover:border-white rounded-[18px] p-2 flex flex-col justify-between shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] hover:shadow-[0_10px_32px_rgba(255,175,195,0.32),inset_0_1px_2px_rgba(255,255,255,0.95)] transition-all select-none cursor-pointer active:scale-95 text-left"
            >
              {/* Top Row: Icon + Trend Badge */}
              <div className="flex items-center justify-between w-full">
                <div
                  style={custom.iconContainerStyle}
                  className={`w-6 h-6 rounded-[9px] ${m.iconBg} ${m.iconColor} flex items-center justify-center shrink-0 shadow-[0_2px_8px_rgba(255,175,195,0.18)] transition-transform duration-200 group-hover:scale-105`}
                >
                  <Icon size={13} strokeWidth={2.4} style={custom.iconSvgStyle} />
                </div>

                {m.badge && (
                  <span 
                    style={custom.badgeStyle}
                    className="text-[7px] font-black text-emerald-600 bg-emerald-50/90 px-1 py-0.2 rounded-full border border-emerald-200/50 leading-none"
                  >
                    {m.badge}
                  </span>
                )}
              </div>

              {/* Bottom Row: Large Number + Subtitle */}
              <div className="flex flex-col min-w-0 mt-1">
                <span 
                  style={custom.valueStyle}
                  className="text-[12px] font-black text-slate-900 leading-tight truncate tracking-tight"
                >
                  {m.value}
                </span>
                <span 
                  style={custom.titleStyle}
                  className="text-[7.5px] font-extrabold text-slate-600 leading-none truncate mt-0.5"
                >
                  {m.title}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

HomeMetricsRow.displayName = 'HomeMetricsRow';
export default HomeMetricsRow;

