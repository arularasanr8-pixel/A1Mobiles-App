import React, { useState, useMemo } from 'react';
import { ShoppingCart, Wrench, ChevronRight, Activity, ArrowUpRight, CheckCircle2, Clock } from 'lucide-react';
import { Transaction } from '../App';
import { formatReceivedDateTime, normalizeServiceStatus } from '../utils/serviceLifecycle';

interface RecentActivityCardProps {
  transactions?: Transaction[];
  onNavigate?: (tab: string) => void;
  onSelectService?: (service: Transaction) => void;
  onOpenNewSale?: () => void;
  onOpenNewService?: () => void;
}

export const RecentActivityCard: React.FC<RecentActivityCardProps> = React.memo(({
  transactions = [],
  onNavigate,
  onSelectService,
  onOpenNewSale,
  onOpenNewService,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'sales' | 'services'>('all');

  // Parse and sort all transactions newest first, then take 10
  const recentEntries = useMemo(() => {
    const list = [...transactions].filter((t) => {
      if (!t) return false;
      // Exclude SIM or deleted items
      const rawId = String(t.id || '').toUpperCase();
      if (rawId.includes('SIM') || (t.status as any) === 'Cancelled') return false;

      const isSale = t.type === 'sale' || t.isSale || t.category === 'Sales' || t.category === 'Accessories' || rawId.startsWith('INV') || rawId.startsWith('ORD');
      const isService = t.category === 'Service' || String(t.serviceType || '').toLowerCase() === 'service' || rawId.startsWith('SRV') || Boolean((t as any).serviceJobId);

      if (filterMode === 'sales') return isSale;
      if (filterMode === 'services') return isService;
      return isSale || isService;
    });

    // Sort newest first by date or createdAt
    list.sort((a, b) => {
      const getTimestamp = (item: any) => {
        if (item.createdAt) {
          const d = new Date(item.createdAt);
          if (!isNaN(d.getTime())) return d.getTime();
        }
        if (item.date) {
          const d = new Date(item.date);
          if (!isNaN(d.getTime())) return d.getTime();
        }
        if (item.receivedAt) {
          const d = new Date(item.receivedAt);
          if (!isNaN(d.getTime())) return d.getTime();
        }
        return 0;
      };
      return getTimestamp(b) - getTimestamp(a);
    });

    return list.slice(0, 10);
  }, [transactions, filterMode]);

  return (
    <div className="w-full max-w-[400px] mx-auto px-0 py-2 z-20">
      <div
        id="recent-sales-and-services-card"
        style={{
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className="w-full bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[28px] p-3.5 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] space-y-3 select-none"
      >
        {/* Card Header: Title + Filter Tabs */}
        <div className="flex items-center justify-between pb-1 border-b border-rose-100/60">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[12px] bg-white/70 border border-white/90 text-[#FF2D55] flex items-center justify-center shrink-0 shadow-[0_2px_8px_rgba(255,175,195,0.18)]">
              <Activity size={16} strokeWidth={2.4} />
            </div>
            <div>
              <h3 className="text-[13.5px] font-black text-slate-900 leading-tight">
                Recent Activities
              </h3>
              <span className="text-[8.5px] font-bold text-slate-500">
                Last 10 sales & services
              </span>
            </div>
          </div>

          {/* Quick Filter Toggle (All, Sales, Services) */}
          <div className="flex items-center bg-white/50 p-0.5 rounded-[12px] border border-white/80">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'sales', label: 'Sales' },
                { id: 'services', label: 'Services' },
              ] as const
            ).map((tab) => {
              const isSelected = filterMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-2 py-0.5 rounded-[9px] text-[9px] font-bold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-white text-[#FF2D55] shadow-xs font-black'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 10 Entries List */}
        <div className="space-y-1.5 max-h-[360px] overflow-y-auto no-scrollbar pr-0.5">
          {recentEntries.length === 0 ? (
            <div className="py-6 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
              <Clock size={24} className="text-slate-300" />
              <p className="text-[11px] font-bold">No recent activities found</p>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={onOpenNewSale}
                  className="px-2.5 py-1 rounded-[10px] bg-rose-50 border border-rose-200 text-[#FF2D55] text-[10px] font-black hover:bg-rose-100 active:scale-95 transition-all cursor-pointer"
                >
                  + New Sale
                </button>
                <button
                  type="button"
                  onClick={onOpenNewService}
                  className="px-2.5 py-1 rounded-[10px] bg-blue-50 border border-blue-200 text-[#2563EB] text-[10px] font-black hover:bg-blue-100 active:scale-95 transition-all cursor-pointer"
                >
                  + New Service
                </button>
              </div>
            </div>
          ) : (
            recentEntries.map((txn, idx) => {
              const rawId = String(txn.id || '').toUpperCase();
              const isSale =
                txn.type === 'sale' ||
                txn.isSale ||
                txn.category === 'Sales' ||
                txn.category === 'Accessories' ||
                rawId.startsWith('INV') ||
                rawId.startsWith('ORD');

              const customer = txn.customerName || txn.customerMobile || 'Walk-in Customer';
              const priceVal = Number(txn.price ?? (txn as any).amount ?? (txn as any).total ?? 0);
              const formattedPrice = `₹${priceVal.toLocaleString('en-IN')}`;

              // Title / item description
              const itemTitle = isSale
                ? txn.brand ||
                  (txn as any).itemsSummary ||
                  ((txn as any).items && (txn as any).items[0]?.name) ||
                  txn.model ||
                  'Sales Invoice'
                : txn.model ||
                  `${txn.brand || ''} ${txn.deviceModel || ''}`.trim() ||
                  'Service Job';

              // Date display
              const { dateStr, timeStr } = formatReceivedDateTime(txn);
              const displayDate = txn.receivedDate || dateStr;

              // Status badge
              const currentStatus = normalizeServiceStatus(txn.status);

              return (
                <div
                  key={txn.id || idx}
                  onClick={() => {
                    if (!isSale && onSelectService) {
                      onSelectService(txn);
                    } else if (isSale) {
                      onNavigate?.('sales');
                    } else {
                      onNavigate?.('service');
                    }
                  }}
                  className="group p-2 rounded-[16px] bg-white/50 hover:bg-white/75 border border-white/80 hover:border-white shadow-[0_2px_8px_rgba(255,175,195,0.12)] flex items-center justify-between transition-all cursor-pointer active:scale-[0.99]"
                >
                  {/* Left: Icon + Type Badge + Customer & Description */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0 shadow-2xs ${
                        isSale
                          ? 'bg-rose-50 text-[#FF2D55] border border-rose-200/60'
                          : 'bg-blue-50 text-[#2563EB] border border-blue-200/60'
                      }`}
                    >
                      {isSale ? (
                        <ShoppingCart size={15} strokeWidth={2.4} />
                      ) : (
                        <Wrench size={15} strokeWidth={2.4} />
                      )}
                    </div>

                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11.5px] font-black text-slate-900 truncate leading-tight">
                          {customer}
                        </span>
                        <span
                          className={`text-[7px] font-black px-1.5 py-0.2 rounded-full uppercase tracking-wider shrink-0 ${
                            isSale
                              ? 'bg-rose-50 text-[#FF2D55] border border-rose-200/50'
                              : 'bg-blue-50 text-[#2563EB] border border-blue-200/50'
                          }`}
                        >
                          {isSale ? 'SALE' : 'SERVICE'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[9px] font-bold text-slate-500 truncate leading-none">
                          {itemTitle}
                        </span>
                        <span className="text-[8px] text-slate-300">•</span>
                        <span className="text-[8px] font-semibold text-slate-400 shrink-0 leading-none">
                          {displayDate}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Amount & Status */}
                  <div className="flex flex-col items-end shrink-0 pl-2">
                    <span className="text-[12px] font-black text-slate-900 leading-tight">
                      {formattedPrice}
                    </span>

                    {isSale ? (
                      <span className="text-[8px] font-extrabold text-emerald-600 bg-emerald-50 px-1.5 py-0.2 rounded-full border border-emerald-200/60 mt-0.5">
                        Paid
                      </span>
                    ) : (
                      <span
                        className={`text-[8px] font-extrabold px-1.5 py-0.2 rounded-full border mt-0.5 ${
                          currentStatus === 'Delivered'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : currentStatus === 'Ready'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : currentStatus === 'Repairing'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : currentStatus === 'Failed'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {currentStatus}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Card Footer: View More Quick Link */}
        <div className="pt-1 flex items-center justify-between text-[10px] font-extrabold text-slate-400 px-1 border-t border-rose-100/50">
          <span>Showing latest entries</span>
          <button
            type="button"
            onClick={() => onNavigate?.(filterMode === 'sales' ? 'sales' : 'service')}
            className="text-[#FF2D55] hover:underline flex items-center gap-0.5 cursor-pointer font-black"
          >
            <span>View All</span>
            <ChevronRight size={12} strokeWidth={2.6} />
          </button>
        </div>
      </div>
    </div>
  );
});

RecentActivityCard.displayName = 'RecentActivityCard';
export default RecentActivityCard;
