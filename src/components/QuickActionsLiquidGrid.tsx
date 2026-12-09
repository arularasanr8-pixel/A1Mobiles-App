import React from 'react';
import { 
  ShoppingCart, 
  Wrench, 
  Search, 
  PlusCircle, 
  PackagePlus, 
  UserPlus 
} from 'lucide-react';

interface QuickActionsLiquidGridProps {
  onOpenNewSale?: () => void;
  onOpenNewService?: () => void;
  onOpenQuickSearch?: () => void;
  onOpenCreateNeed?: () => void;
  onOpenAddStock?: () => void;
  onOpenAddCustomer?: () => void;
  isNight?: boolean;
}

export const QuickActionsLiquidGrid: React.FC<QuickActionsLiquidGridProps> = React.memo(({
  onOpenNewSale,
  onOpenNewService,
  onOpenQuickSearch,
  onOpenCreateNeed,
  onOpenAddStock,
  onOpenAddCustomer,
}) => {
  const actions = [
    {
      id: 'new-sales-entry',
      title: 'New Sales Entry',
      subtitle: 'Sales Billing',
      badge: 'SALE',
      icon: ShoppingCart,
      iconColor: 'text-[#FF2D55]',
      badgeBg: 'bg-rose-50 text-[#FF2D55] border-rose-200/60',
      dividerColor: 'bg-pink-200/50',
      onClick: onOpenNewSale,
    },
    {
      id: 'new-service-entry',
      title: 'New Service Entry',
      subtitle: 'Job Sheet',
      badge: 'SERVICE',
      icon: Wrench,
      iconColor: 'text-[#E11D48]',
      badgeBg: 'bg-rose-50 text-[#E11D48] border-rose-200/60',
      dividerColor: 'bg-rose-200/50',
      onClick: onOpenNewService,
    },
    {
      id: 'quick-search',
      title: 'Quick Search',
      subtitle: 'IMEI / Ticket',
      badge: 'SEARCH',
      icon: Search,
      iconColor: 'text-[#2563EB]',
      badgeBg: 'bg-blue-50 text-[#2563EB] border-blue-200/60',
      dividerColor: 'bg-blue-200/50',
      onClick: onOpenQuickSearch,
    },
    {
      id: 'create-need',
      title: 'Create Need',
      subtitle: 'Item Request',
      badge: 'NEED',
      icon: PlusCircle,
      iconColor: 'text-[#7C3AED]',
      badgeBg: 'bg-purple-50 text-[#7C3AED] border-purple-200/60',
      dividerColor: 'bg-purple-200/50',
      onClick: onOpenCreateNeed,
    },
    {
      id: 'add-stock',
      title: 'Add Stock',
      subtitle: 'Inventory SKU',
      badge: 'STOCK',
      icon: PackagePlus,
      iconColor: 'text-[#059669]',
      badgeBg: 'bg-emerald-50 text-[#059669] border-emerald-200/60',
      dividerColor: 'bg-emerald-200/50',
      onClick: onOpenAddStock,
    },
    {
      id: 'add-customer',
      title: 'Add Customer',
      subtitle: 'New Client',
      badge: 'CLIENT',
      icon: UserPlus,
      iconColor: 'text-[#EA580C]',
      badgeBg: 'bg-amber-50 text-[#EA580C] border-amber-200/60',
      dividerColor: 'bg-amber-200/50',
      onClick: onOpenAddCustomer,
    },
  ];

  const itemStyles: Record<string, {
    iconContainerStyle?: React.CSSProperties;
    iconSvgStyle?: React.CSSProperties;
    badgeStyle?: React.CSSProperties;
    titleStyle?: React.CSSProperties;
    subtitleStyle?: React.CSSProperties;
  }> = {
    'new-sales-entry': {
      iconContainerStyle: { width: '50px', height: '50px', marginLeft: '21px' },
      iconSvgStyle: { width: '25px', height: '25px' },
      badgeStyle: { marginLeft: '0px', marginTop: '-41px' },
      titleStyle: { marginLeft: '10px' },
      subtitleStyle: { marginLeft: '23px' },
    },
    'new-service-entry': {
      iconContainerStyle: { width: '50px', height: '50px', marginLeft: '21px' },
      iconSvgStyle: { width: '25px', height: '25px' },
      badgeStyle: { marginTop: '-41px', width: '41.7756px', marginLeft: '-14px' },
      titleStyle: { marginLeft: '6px' },
      subtitleStyle: { marginLeft: '26px' },
    },
    'quick-search': {
      iconContainerStyle: { width: '50px', height: '50px', marginLeft: '21px' },
      iconSvgStyle: { width: '25px', height: '25px' },
      badgeStyle: { marginTop: '-41px', marginLeft: '-12px' },
      titleStyle: { marginLeft: '13px' },
      subtitleStyle: { marginLeft: '22px' },
    },
    'create-need': {
      iconContainerStyle: { width: '50px', height: '50px', marginLeft: '21px' },
      iconSvgStyle: { width: '25px', height: '25px' },
      badgeStyle: { marginTop: '-41px' },
      titleStyle: { marginLeft: '14px' },
      subtitleStyle: { marginLeft: '18px' },
    },
    'add-stock': {
      iconContainerStyle: { width: '50px', height: '50px', marginLeft: '21px' },
      iconSvgStyle: { width: '25px', height: '25px' },
      badgeStyle: { marginTop: '-41px', marginLeft: '-8px' },
      titleStyle: { marginLeft: '22px' },
      subtitleStyle: { marginLeft: '19px' },
    },
    'add-customer': {
      iconContainerStyle: { width: '50px', height: '50px', marginLeft: '21px' },
      iconSvgStyle: { width: '25px', height: '25px' },
      badgeStyle: { marginTop: '-41px', marginLeft: '-9px' },
      titleStyle: { marginLeft: '12px' },
      subtitleStyle: { marginLeft: '20px' },
    },
  };

  return (
    <div className="w-full max-w-[400px] mx-auto px-1 py-1.5 z-20">
      {/* 2x3 Grid (2 rows x 3 columns) of 6 Action Cards without outside container, matching Date & Time Card */}
      <div className="grid grid-cols-3 gap-2 justify-center items-center w-full">
        {actions.map((action) => {
          const Icon = action.icon;
          const customStyle = itemStyles[action.id] || {};

          return (
            <button
              key={action.id}
              id={action.id}
              type="button"
              onClick={action.onClick}
              style={{
                height: '100px',
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="group relative w-full h-[100px] rounded-[18px] p-2 flex flex-col justify-between cursor-pointer select-none transition-all duration-200 active:scale-95 text-left bg-white/45 hover:bg-white/65 border border-white/80 hover:border-white shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] hover:shadow-[0_10px_32px_rgba(255,175,195,0.32),inset_0_1px_2px_rgba(255,255,255,0.95)]"
            >
              {/* Top Row: Icon + Mini Category Badge */}
              <div className="flex items-center justify-between w-full">
                {/* Outline Icon matching Date/Time Widget's calendar & clock icon styling */}
                <div 
                  style={customStyle.iconContainerStyle}
                  className="w-6 h-6 rounded-[10px] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 bg-white/70 shadow-[0_2px_8px_rgba(255,175,195,0.18)]"
                >
                  <Icon 
                    style={customStyle.iconSvgStyle}
                    className={`w-3.5 h-3.5 stroke-[2.3] ${action.iconColor}`} 
                  />
                </div>

                {/* Micro Category Badge */}
                <span 
                  style={customStyle.badgeStyle}
                  className={`text-[7px] font-black px-1 py-0.5 rounded-full border tracking-wider uppercase ${action.badgeBg}`}
                >
                  {action.badge}
                </span>
              </div>

              {/* Thin Divider Line matching Date/Time Card */}
              <div 
                className={`w-full h-[1px] my-1 ${action.dividerColor}`} 
              />

              {/* Bottom Section: Title + Subtitle */}
              <div className="flex flex-col w-full min-w-0">
                <span 
                  style={customStyle.titleStyle}
                  className="text-[10px] font-extrabold leading-[12px] tracking-tight line-clamp-2 text-[#111827]"
                >
                  {action.title}
                </span>
                <span 
                  style={customStyle.subtitleStyle}
                  className={`text-[8px] font-semibold mt-0.5 leading-none truncate ${action.iconColor}`}
                >
                  {action.subtitle}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
});

QuickActionsLiquidGrid.displayName = 'QuickActionsLiquidGrid';

