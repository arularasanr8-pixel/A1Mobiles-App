import React, { useState, useEffect, useMemo } from 'react';
import { 
  Megaphone, 
  ShoppingCart, 
  Wrench, 
  Package, 
  ClipboardList 
} from 'lucide-react';
import { Transaction, UserProfile } from '../App';
import { useRealtimeData, normalizeCanonicalBranch } from '../context/RealtimeDataContext';

export interface ActivityTickerItem {
  id: string;
  type: 'sale' | 'service' | 'stock' | 'needs';
  categoryLabel: string;
  description: string;
  timestamp: Date;
  relativeTime: string;
  branch?: string;
  raw?: any;
}

interface LiveRecentActivityTickerProps {
  currentUser?: UserProfile | null;
  selectedBranch?: 'all' | 'main_branch' | 'branch_2' | string;
  transactions?: Transaction[];
  products?: any[];
  onNavigate?: (tab: string) => void;
  onSelectService?: (service: Transaction) => void;
  className?: string;
}

// Helper to convert Firestore timestamp, ISO string, or Date to relative time string
function getRelativeTimeString(dateInput: any): string {
  if (!dateInput) return 'just now';
  let date: Date;
  if (typeof dateInput === 'string') {
    date = new Date(dateInput);
  } else if (dateInput?.toDate && typeof dateInput.toDate === 'function') {
    date = dateInput.toDate();
  } else if (dateInput instanceof Date) {
    date = dateInput;
  } else if (typeof dateInput === 'number') {
    date = new Date(dateInput);
  } else if (dateInput?.seconds) {
    date = new Date(dateInput.seconds * 1000);
  } else {
    return 'just now';
  }

  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (isNaN(diffSec) || diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return 'yesterday';
  return `${diffDays}d ago`;
}

function parseActivityDate(dateInput: any): Date {
  if (!dateInput) return new Date();
  if (typeof dateInput === 'string') {
    const d = new Date(dateInput);
    return isNaN(d.getTime()) ? new Date() : d;
  }
  if (dateInput?.toDate && typeof dateInput.toDate === 'function') {
    return dateInput.toDate();
  }
  if (dateInput instanceof Date) return dateInput;
  if (typeof dateInput === 'number') return new Date(dateInput);
  if (dateInput?.seconds) return new Date(dateInput.seconds * 1000);
  return new Date();
}

export const LiveRecentActivityTicker: React.FC<LiveRecentActivityTickerProps> = ({
  currentUser,
  selectedBranch = 'all',
  transactions = [],
  products = [],
  onNavigate,
  onSelectService,
  className = '',
}) => {
  const { needs: rtNeeds } = useRealtimeData();
  const needsItems = rtNeeds.slice(0, 15);

  // Filter based on branch permissions
  // Admin can see both branches (or respects selectedBranch filter)
  // Staff can only see their authorized branch
  const isAuthorizedBranch = (itemBranch?: string) => {
    if (!itemBranch || itemBranch === 'all') return true;
    const normItem = normalizeCanonicalBranch(itemBranch);
    const isAdmin = currentUser?.role === 'admin';
    if (isAdmin) {
      const normSel = normalizeCanonicalBranch(selectedBranch);
      if (!selectedBranch || normSel === 'all') return true;
      return normItem === normSel;
    }
    const normUser = normalizeCanonicalBranch(currentUser?.branch || 'main_branch');
    if (normUser === 'all') return true;
    return normItem === normUser;
  };

  // Compile unified recent activities from Sales, Service, Stock, and Needs
  const activities = useMemo(() => {
    const result: ActivityTickerItem[] = [];

    // 1. Sales Activities
    const salesTxns = transactions.filter((t) => {
      const isSale =
        t.category === 'Sales' ||
        t.type === 'sale' ||
        t.isSale ||
        String(t.id).startsWith('INV') ||
        String(t.id).startsWith('IN');
      return isSale && isAuthorizedBranch((t as any).branch || t.branch);
    });

    salesTxns.slice(0, 8).forEach((s) => {
      const dateVal = s.date || s.createdAt || (s as any).receivedDate;
      const parsedDate = parseActivityDate(dateVal);
      const itemName = s.model || (s as any).items?.[0]?.name || (s as any).productName || 'Accessories';
      const priceVal = Number(s.price || s.amount || (s as any).grandTotal || 0);
      result.push({
        id: `sale_${s.id}`,
        type: 'sale',
        categoryLabel: 'SALE',
        description: `${itemName} ₹${priceVal.toLocaleString('en-IN')}`,
        timestamp: parsedDate,
        relativeTime: getRelativeTimeString(dateVal),
        branch: s.branch,
        raw: s,
      });
    });

    // 2. Service Activities (Created or Status Updates)
    const serviceTxns = transactions.filter((t) => {
      const isSrv =
        t.category === 'Service' ||
        String(t.id).startsWith('SRV') ||
        String(t.id).startsWith('JS') ||
        t.type === 'service';
      return isSrv && isAuthorizedBranch((t as any).branch || t.branch);
    });

    serviceTxns.slice(0, 10).forEach((srv) => {
      const dateVal = srv.updatedAt || srv.date || srv.createdAt || (srv as any).receivedDate;
      const parsedDate = parseActivityDate(dateVal);
      const statusLabel = srv.status || (srv as any).currentStatus || 'Received';
      const deviceLabel = `${srv.brand || ''} ${srv.model || ''}`.trim();
      const displayDesc = deviceLabel
        ? `${srv.id} | ${statusLabel} (${deviceLabel})`
        : `${srv.id} | ${statusLabel}`;

      result.push({
        id: `srv_${srv.id}`,
        type: 'service',
        categoryLabel: 'SERVICE',
        description: displayDesc,
        timestamp: parsedDate,
        relativeTime: getRelativeTimeString(dateVal),
        branch: srv.branch,
        raw: srv,
      });
    });

    // 3. Stock Activities
    const authorizedProducts = products.filter((p) => isAuthorizedBranch(p.branch));
    authorizedProducts.slice(0, 8).forEach((p) => {
      const dateVal = p.updatedAt || p.createdAt || new Date();
      const parsedDate = parseActivityDate(dateVal);
      const qty = p.stock ?? p.quantity ?? p.stockQuantity ?? 0;
      const pName = p.name || p.title || 'Stock SKU';
      result.push({
        id: `prod_${p.id}`,
        type: 'stock',
        categoryLabel: 'STOCK',
        description: `${pName} | ${qty > 0 ? `+${qty} PCS` : 'Out of Stock'}`,
        timestamp: parsedDate,
        relativeTime: getRelativeTimeString(dateVal),
        branch: p.branch,
        raw: p,
      });
    });

    // 4. Needs Activities
    const authorizedNeeds = needsItems.filter((n) => isAuthorizedBranch(n.branch));
    authorizedNeeds.slice(0, 8).forEach((need) => {
      const dateVal = need.updatedAt || need.createdAt || need.requestDate || new Date();
      const parsedDate = parseActivityDate(dateVal);
      const status = need.status || 'Pending';
      result.push({
        id: `need_${need.id}`,
        type: 'needs',
        categoryLabel: 'NEEDS',
        description: `${need.itemName || 'Item'} | ${status}`,
        timestamp: parsedDate,
        relativeTime: getRelativeTimeString(dateVal),
        branch: need.branch,
        raw: need,
      });
    });

    // Sort by latest timestamp first
    result.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

    // If completely empty initially, provide tasteful live placeholder updates
    if (result.length === 0) {
      return [
        {
          id: 'welcome_1',
          type: 'service' as const,
          categoryLabel: 'SERVICE',
          description: 'A1 MOBILES Service Center Live Telemetry Active',
          timestamp: new Date(),
          relativeTime: 'just now',
        },
        {
          id: 'welcome_2',
          type: 'sale' as const,
          categoryLabel: 'SALE',
          description: 'Fast Billing & Digital Invoices Enabled',
          timestamp: new Date(),
          relativeTime: 'just now',
        },
        {
          id: 'welcome_3',
          type: 'stock' as const,
          categoryLabel: 'STOCK',
          description: 'Inventory Sync & Low Stock Alerts Ready',
          timestamp: new Date(),
          relativeTime: 'just now',
        },
        {
          id: 'welcome_4',
          type: 'needs' as const,
          categoryLabel: 'NEEDS',
          description: 'Store Needs & Accessories Tracker Online',
          timestamp: new Date(),
          relativeTime: 'just now',
        },
      ];
    }

    return result.slice(0, 20);
  }, [transactions, products, needsItems, currentUser, selectedBranch]);

  // Handle activity click to navigate to detail view
  const handleItemClick = (activity: ActivityTickerItem) => {
    if (activity.type === 'sale') {
      onNavigate?.('sales');
    } else if (activity.type === 'service') {
      if (onSelectService && activity.raw) {
        onSelectService(activity.raw);
      } else {
        onNavigate?.('services');
      }
    } else if (activity.type === 'stock') {
      onNavigate?.('stock');
    } else if (activity.type === 'needs') {
      onNavigate?.('needs');
    }
  };

  // Duplicate items array to create seamless loop with zero blank gap
  const seamlessActivities = useMemo(() => {
    if (activities.length === 0) return [];
    // Ensure sufficient width by tripling or doubling
    return [...activities, ...activities];
  }, [activities]);

  return (
    <div
      style={{
        height: '50px',
        minHeight: '50px',
        maxHeight: '50px',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
      }}
      className={`relative z-10 w-full rounded-[16px] bg-white/60 hover:bg-white/75 backdrop-blur-xl border border-white/85 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center overflow-hidden select-none transition-all duration-300 group ${className}`}
      aria-label="Live Recent Activity Ticker"
    >
      {/* ------------------------------------------------------------- */}
      {/* FIXED LEFT BADGE: LIVE PULSE + MEGAPHONE + "RECENT ACTIVITY" */}
      {/* ------------------------------------------------------------- */}
      <div 
        style={{
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
        }}
        className="relative z-20 flex items-center gap-1.5 pl-2.5 pr-2.5 h-full bg-white/65 backdrop-blur-xl border-r border-white/80 shrink-0 shadow-2xs"
      >
        {/* Pulsing Pink LIVE Indicator */}
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF1E56] opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF1E56] shadow-[0_0_6px_rgba(255,30,86,0.8)]" />
        </span>

        {/* Small Megaphone Icon */}
        <div className="w-5 h-5 rounded-md bg-rose-500/15 text-[#FF1E56] flex items-center justify-center shrink-0">
          <Megaphone size={11} strokeWidth={2.4} />
        </div>

        {/* Label: RECENT ACTIVITY */}
        <div className="flex flex-col leading-none">
          <span className="text-[8.5px] font-black uppercase tracking-wider text-[#FF1E56]">
            RECENT
          </span>
          <span className="text-[7.5px] font-extrabold uppercase tracking-widest text-[#0F172A]">
            ACTIVITY
          </span>
        </div>
      </div>

      {/* Subtle Specular Highlight Mask along Left and Right edges */}
      <div className="absolute left-[110px] top-0 bottom-0 w-4 bg-gradient-to-r from-white/60 to-transparent pointer-events-none z-10" />
      <div className="absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-white/60 to-transparent pointer-events-none z-10" />

      {/* ------------------------------------------------------------- */}
      {/* HORIZONTAL CONTINUOUS NEWS CHANNEL TICKER TRACK               */}
      {/* ------------------------------------------------------------- */}
      <div className="flex-1 overflow-hidden h-full flex items-center relative">
        <div className="flex items-center whitespace-nowrap animate-ticker will-change-transform group-hover:[animation-play-state:paused] cursor-pointer">
          {seamlessActivities.map((act, idx) => {
            const isSale = act.type === 'sale';
            const isService = act.type === 'service';
            const isStock = act.type === 'stock';
            const isNeeds = act.type === 'needs';

            return (
              <div
                key={`${act.id}_${idx}`}
                onClick={() => handleItemClick(act)}
                className="inline-flex items-center gap-1.5 px-3 py-1 hover:bg-rose-50/50 rounded-lg transition-colors cursor-pointer group/item"
                title={`${act.categoryLabel}: ${act.description} (${act.relativeTime}) - Tap to open`}
              >
                {/* Category Pill with Icon */}
                <span
                  className={`inline-flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded-full border leading-none shrink-0 shadow-2xs ${
                    isSale
                      ? 'bg-emerald-500/15 text-emerald-800 border-emerald-300/60'
                      : isService
                      ? 'bg-blue-500/15 text-blue-800 border-blue-300/60'
                      : isStock
                      ? 'bg-amber-500/15 text-amber-900 border-amber-300/60'
                      : 'bg-purple-500/15 text-purple-900 border-purple-300/60'
                  }`}
                >
                  {isSale && <ShoppingCart size={9} strokeWidth={2.4} className="text-emerald-700" />}
                  {isService && <Wrench size={9} strokeWidth={2.4} className="text-blue-700" />}
                  {isStock && <Package size={9} strokeWidth={2.4} className="text-amber-800" />}
                  {isNeeds && <ClipboardList size={9} strokeWidth={2.4} className="text-purple-800" />}
                  <span>{act.categoryLabel}</span>
                </span>

                {/* Dash separator */}
                <span className="text-slate-400 text-[10px] font-bold">—</span>

                {/* Short Description */}
                <span className="text-[11px] font-extrabold text-[#0F172A] tracking-tight group-hover/item:text-[#FF1E56] transition-colors">
                  {act.description}
                </span>

                {/* Relative Time */}
                <span className="text-[9px] font-bold text-slate-500 font-mono bg-white/80 px-1.5 py-0.2 rounded-full border border-slate-200/60 shadow-2xs shrink-0">
                  {act.relativeTime}
                </span>

                {/* Thin Vertical Separator */}
                <span className="w-[1px] h-3.5 bg-slate-300/70 mx-2 shrink-0 inline-block" />
              </div>
            );
          })}
        </div>
      </div>

      {/* Continuous CSS Keyframe Marquee Animation (Gentle broadcast pace) */}
      <style>{`
        @keyframes newsTickerMarquee {
          0% {
            transform: translate3d(0, 0, 0);
          }
          100% {
            transform: translate3d(-50%, 0, 0);
          }
        }
        .animate-ticker {
          animation: newsTickerMarquee 75s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-ticker {
            animation-duration: 120s;
          }
        }
      `}</style>
    </div>
  );
};

export default LiveRecentActivityTicker;
