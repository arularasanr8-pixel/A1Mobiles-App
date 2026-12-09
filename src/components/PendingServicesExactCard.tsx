import React, { useState, useMemo } from 'react';
import { 
  ClipboardList, 
  Calendar, 
  Clock, 
  Wrench, 
  IndianRupee, 
  User, 
  ChevronRight,
  ArrowRight,
  CheckCircle2,
  X,
  Phone,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { Transaction } from '../App';

interface PendingServicesExactCardProps {
  transactions?: Transaction[];
  onNavigate?: (tab: string) => void;
  onOpenNewSale?: () => void;
  onOpenNewService?: () => void;
  onOpenCustomerModal?: () => void;
  onSelectService?: (service: Transaction) => void;
}

export interface PendingItem {
  id: string;
  code: string;
  title: string;
  subtitleLabel: string;
  subtitleValue: string;
  type: 'service' | 'collection' | 'parts' | 'customer';
  iconType: 'wrench' | 'rupee' | 'clipboard' | 'user';
  dateLabel: string;
  dateIconColor: string;
  status: 'Pending';
  amount?: number;
  phone?: string;
  description?: string;
}

export const PendingServicesExactCard: React.FC<PendingServicesExactCardProps> = React.memo(({
  transactions = [],
  onNavigate,
  onOpenNewSale,
  onOpenNewService,
  onOpenCustomerModal,
  onSelectService,
}) => {
  const [selectedPendingItem, setSelectedPendingItem] = useState<PendingItem | null>(null);
  const [isViewAllModalOpen, setIsViewAllModalOpen] = useState(false);

  // Dynamically map pending services from live transactions
  const pendingItems: PendingItem[] = useMemo(() => {
    return transactions
      .filter(t => t.category === 'Service' && (t.status === 'Pending' || t.status === 'In Progress' || t.status === 'Diagnosing' || !t.status))
      .slice(0, 4)
      .map((t, idx) => ({
        id: t.id || String(idx),
        code: t.id || `SRV-${idx + 1}`,
        title: `${t.brand || ''} ${t.model || 'Service'}`.trim() || 'Device Service',
        subtitleLabel: 'Customer',
        subtitleValue: t.customerName || 'Walk-in',
        type: 'service',
        iconType: 'wrench',
        dateLabel: t.date || 'Today',
        dateIconColor: '#FF1475',
        status: 'Pending',
        amount: Number(t.price || 0),
        phone: t.customerMobile || '',
        description: t.customerComplaint || t.description || 'Service pending'
      }));
  }, [transactions]);

  const handleItemClick = (item: PendingItem) => {
    setSelectedPendingItem(item);
  };

  const handleActionFromModal = (item: PendingItem) => {
    setSelectedPendingItem(null);
    setIsViewAllModalOpen(false);
    if (item.type === 'service') {
      if (onNavigate) onNavigate('services');
      else if (onOpenNewService) onOpenNewService();
    } else if (item.type === 'collection') {
      if (onNavigate) onNavigate('sales');
      else if (onOpenNewSale) onOpenNewSale();
    } else if (item.type === 'customer') {
      if (onOpenCustomerModal) onOpenCustomerModal();
      else if (onNavigate) onNavigate('needs');
    } else {
      if (onNavigate) onNavigate('services');
    }
  };

  return (
    <>
      {/* ========================================================= */}
      {/* MAIN PENDING SERVICES CARD (MATCHING PENDING.PNG 100%)     */}
      {/* ========================================================= */}
      <div 
        id="pending-services-exact-card"
        className="w-full max-w-[400px] mx-auto relative rounded-[28px] sm:rounded-[32px] p-3.5 sm:p-5 select-none transition-all duration-300 bg-white/45 backdrop-blur-2xl border border-white/90 shadow-[0_16px_44px_rgba(255,175,195,0.42),inset_0_1px_2px_rgba(255,255,255,0.95)] overflow-hidden"
      >
        {/* Soft Organic Radial Gloss Line */}
        <div 
          className="absolute inset-0 pointer-events-none rounded-[28px] sm:rounded-[32px] overflow-hidden opacity-40"
          style={{
            background: 'radial-gradient(ellipse at 80% 20%, rgba(255, 255, 255, 0.9) 0%, rgba(255, 255, 255, 0) 65%)',
          }}
        />

        {/* ========================================================= */}
        {/* HEADER: PINK CHECKLIST SQUIRCLE + TITLE + "VIEW ALL >"    */}
        {/* ========================================================= */}
        <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
          
          {/* Left: Icon & Text */}
          <div className="flex items-center gap-2 py-0 min-w-0">
            {/* Pink Clipboard Squircle Icon Container */}
            <div 
              style={{ width: '36px', height: '36px' }}
              className="rounded-[13px] bg-white/80 backdrop-blur-md border border-white/95 shadow-[0_3px_10px_rgba(255,182,193,0.28),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-center shrink-0 text-[#FF1475]"
            >
              {/* Custom High-Quality SVG Clipboard with 3 checks matching pending.png */}
              <svg 
                className="w-4.5 h-4.5" 
                viewBox="0 0 24 24" 
                fill="none" 
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect x="4" y="5" width="16" height="16" rx="3.5" stroke="#FF1475" strokeWidth="2.2" strokeLinecap="round" />
                <path d="M9 3H15C15 3 15 5 13.5 5H10.5C9 5 9 3 9 3Z" fill="#FFE4EC" stroke="#FF1475" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <line x1="8" y1="10" x2="16" y2="10" stroke="#FF1475" strokeWidth="2.2" strokeLinecap="round" />
                <line x1="8" y1="13.5" x2="16" y2="13.5" stroke="#FF1475" strokeWidth="2.2" strokeLinecap="round" />
                <line x1="8" y1="17" x2="13" y2="17" stroke="#FF1475" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </div>

            {/* Title & Subtitle */}
            <div className="flex flex-col justify-center text-left min-w-0">
              <h2 className="text-[13px] font-black text-[#0F172A] tracking-tight uppercase leading-tight font-sans truncate">
                PENDING SERVICES
              </h2>
              <p className="text-[9.5px] font-medium text-[#64748B] tracking-normal leading-tight mt-0.5 truncate">
                Services waiting to be completed
              </p>
            </div>
          </div>

          {/* Right: Glassmorphic "View All >" Button */}
          <button
            onClick={() => {
              setIsViewAllModalOpen(true);
            }}
            className="group rounded-full px-2.5 py-1 bg-white/80 hover:bg-white backdrop-blur-md border border-white/95 shadow-[0_3px_10px_rgba(255,182,193,0.28),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-center gap-1 text-[#FF1475] font-extrabold transition-all duration-200 active:scale-95 cursor-pointer shrink-0"
            title="View all pending services"
            aria-label="View all pending services"
          >
            <span className="text-[10px] font-extrabold tracking-wide">View All</span>
            <ChevronRight size={12} strokeWidth={3} className="text-[#FF1475] group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>

        {/* ========================================================= */}
        {/* PENDING ITEMS LIST (HORIZONTAL FROSTED GLASS ROWS)        */}
        {/* ========================================================= */}
        <div className="relative z-10 flex flex-col gap-2">
          {pendingItems.length === 0 ? (
            <div className="p-3.5 rounded-[16px] bg-white/50 backdrop-blur-md border border-white/90 text-center flex flex-col items-center justify-center">
              <span className="text-[11px] font-bold text-slate-600">No pending services</span>
              <span className="text-[9px] text-slate-400 mt-0.5">All service tasks are completed</span>
            </div>
          ) : (
            pendingItems.map((item, idx) => {
              return (
                <div
                  key={`${item.id || 'pending'}-${idx}`}
                  onClick={() => handleItemClick(item)}
                  className="group/row relative rounded-[16px] p-2 bg-white/55 hover:bg-white/80 backdrop-blur-2xl border border-white/90 shadow-[0_4px_16px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.95)] hover:shadow-[0_8px_24px_rgba(255,182,193,0.32)] transition-all duration-200 cursor-pointer flex items-center justify-between gap-2"
                >
                {/* Left Section: Icon Squircle + Title & Subtitle */}
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  
                  {/* Category Squircle Icon */}
                  <div 
                    style={{ width: '32px', height: '32px' }}
                    className={`rounded-[11px] bg-white/80 backdrop-blur-md border border-white/95 flex items-center justify-center shrink-0 shadow-[0_2px_8px_rgba(255,182,193,0.25),inset_0_1px_2px_rgba(255,255,255,0.9)] group-hover/row:scale-105 transition-transform`}
                  >
                    {item.iconType === 'wrench' && (
                      /* Crossed Tools in Pink */
                      <svg className="w-3.5 h-3.5 text-[#FF1475]" viewBox="0 0 24 24" fill="none" stroke="#FF1475" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                        <path d="M9.3 6.3a1 1 0 0 1 0 1.4L7.7 9.3a1 1 0 0 1-1.4 0L2.53 5.53a6 6 0 0 0 7.94 7.94l6.91 6.91a2.12 2.12 0 0 0 3-3l-6.91-6.91a6 6 0 0 0-7.94-7.94l3.77 3.76z" />
                      </svg>
                    )}
                    {item.iconType === 'rupee' && (
                      /* Indian Rupee in Pink/Magenta */
                      <IndianRupee size={15} strokeWidth={2.6} className="text-[#E11D48]" />
                    )}
                    {item.iconType === 'clipboard' && (
                      /* Clipboard in Purple */
                      <ClipboardList size={15} strokeWidth={2.4} className="text-[#9333EA]" />
                    )}
                    {item.iconType === 'user' && (
                      /* User in Green */
                      <User size={15} strokeWidth={2.4} className="text-[#16A34A]" />
                    )}
                  </div>

                  {/* Title & Customer / Amount Details */}
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[11px] font-black text-[#0F172A] tracking-tight truncate leading-tight">
                      {item.title}
                    </span>
                    <div className="flex items-center gap-1 mt-0.5 text-[8.5px] text-[#64748B] font-medium truncate">
                      <span>{item.subtitleLabel}: <strong className="font-bold text-[#1E293B]">{item.subtitleValue}</strong></span>
                      <span className="text-[#FF1475] text-[6px] leading-none shrink-0">●</span>
                      <span className="text-[#64748B] truncate">{item.code}</span>
                    </div>
                  </div>
                </div>

                {/* Right Section: Divider + Pending Pill + Chevron */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Orange "Pending" Status Pill */}
                  <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-white/80 hover:bg-white backdrop-blur-md border border-white/95 shadow-[0_2px_6px_rgba(249,115,22,0.15),inset_0_1px_2px_rgba(255,255,255,0.95)] shrink-0">
                    <Clock size={11} strokeWidth={2.6} className="text-[#EA580C] shrink-0" />
                    <span className="text-[9px] font-extrabold text-[#EA580C] tracking-tight">
                      Pending
                    </span>
                  </div>

                  {/* Right Arrow Chevron */}
                  <div className="w-3.5 h-3.5 flex items-center justify-center text-[#64748B] group-hover/row:text-[#FF1475] group-hover/row:translate-x-0.5 transition-all">
                    <ChevronRight size={13} strokeWidth={2.6} />
                  </div>
                </div>
              </div>
            );
          }))}
        </div>

      </div>

      {/* ========================================================= */}
      {/* DETAIL MODAL WHEN AN ITEM IS CLICKED                      */}
      {/* ========================================================= */}
      {selectedPendingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div 
            className="w-full max-w-[330px] bg-white/95 backdrop-blur-2xl rounded-[28px] border border-white/90 shadow-[0_20px_50px_rgba(255,182,193,0.5)] p-4 relative select-none"
          >
            {/* Close Button */}
            <button
              onClick={() => setSelectedPendingItem(null)}
              className="absolute top-3.5 right-3.5 w-7 h-7 rounded-full bg-white/80 hover:bg-white border border-pink-100 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-all cursor-pointer"
            >
              <X size={14} strokeWidth={2.5} />
            </button>

            {/* Modal Header */}
            <div className="flex items-center gap-3 mb-4">
              <div 
                style={{ width: '44px', height: '44px' }}
                className="rounded-[16px] bg-white border border-pink-100 shadow-[0_4px_12px_rgba(255,20,117,0.15)] flex items-center justify-center shrink-0"
              >
                {selectedPendingItem.iconType === 'wrench' && <Wrench size={20} strokeWidth={2.4} className="text-[#FF1475]" />}
                {selectedPendingItem.iconType === 'rupee' && <IndianRupee size={20} strokeWidth={2.4} className="text-[#E11D48]" />}
                {selectedPendingItem.iconType === 'clipboard' && <ClipboardList size={20} strokeWidth={2.4} className="text-[#9333EA]" />}
                {selectedPendingItem.iconType === 'user' && <User size={20} strokeWidth={2.4} className="text-[#16A34A]" />}
              </div>
              <div>
                <span className="text-[10px] font-bold text-[#FF1475] uppercase tracking-wider bg-pink-50 px-2 py-0.5 rounded-full border border-pink-100">
                  {selectedPendingItem.code}
                </span>
                <h3 className="text-[15px] font-black text-slate-800 tracking-tight mt-1 leading-tight">
                  {selectedPendingItem.title}
                </h3>
              </div>
            </div>

            {/* Info Grid */}
            <div className="space-y-2.5 mb-5 bg-white/60 rounded-[18px] p-3.5 border border-pink-100/80">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">{selectedPendingItem.subtitleLabel}</span>
                <span className="text-slate-900 font-bold">{selectedPendingItem.subtitleValue}</span>
              </div>
              {selectedPendingItem.phone && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">Contact</span>
                  <span className="text-[#FF1475] font-bold flex items-center gap-1">
                    <Phone size={11} /> {selectedPendingItem.phone}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Recorded Time</span>
                <span className="text-slate-700 font-bold flex items-center gap-1">
                  <Calendar size={11} className="text-[#FF1475]" /> {selectedPendingItem.dateLabel}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Status</span>
                <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 font-bold text-[10px] flex items-center gap-1">
                  <Clock size={10} /> Pending
                </span>
              </div>
              {selectedPendingItem.description && (
                <div className="pt-2 border-t border-pink-100/60 text-xs">
                  <span className="text-slate-500 font-medium block mb-0.5">Details:</span>
                  <span className="text-slate-700 font-semibold leading-relaxed">
                    {selectedPendingItem.description}
                  </span>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelectedPendingItem(null)}
                className="flex-1 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => handleActionFromModal(selectedPendingItem)}
                className="flex-1 py-2.5 rounded-full bg-[#FF1475] hover:bg-[#E00E65] text-white text-xs font-extrabold shadow-[0_4px_14px_rgba(255,20,117,0.35)] flex items-center justify-center gap-1 transition-all cursor-pointer"
              >
                <span>Process Item</span>
                <ArrowRight size={13} strokeWidth={2.6} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* "VIEW ALL" FULL MODAL                                     */}
      {/* ========================================================= */}
      {isViewAllModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div 
            className="w-full max-w-[420px] bg-white/90 backdrop-blur-2xl rounded-[28px] border border-white/90 shadow-[0_20px_50px_rgba(255,182,193,0.5)] p-5 relative select-none max-h-[85vh] flex flex-col"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-pink-100/80 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-pink-100 flex items-center justify-center text-[#FF1475]">
                  <ClipboardList size={16} strokeWidth={2.4} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                    All Pending Services
                  </h3>
                  <span className="text-[10px] text-slate-500 font-medium">4 active items waiting</span>
                </div>
              </div>
              <button
                onClick={() => setIsViewAllModalOpen(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X size={14} strokeWidth={2.5} />
              </button>
            </div>

            {/* List */}
            <div className="overflow-y-auto space-y-2 flex-1 pr-1 custom-scrollbar">
              {pendingItems.map((item, idx) => (
                <div
                  key={`${item.id || 'pending-modal'}-${idx}`}
                  onClick={() => {
                    setIsViewAllModalOpen(false);
                    setSelectedPendingItem(item);
                  }}
                  className="p-3 rounded-2xl bg-white/70 hover:bg-white border border-pink-100/80 shadow-2xs flex items-center justify-between gap-2 cursor-pointer transition-all"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-pink-50 flex items-center justify-center shrink-0">
                      {item.iconType === 'wrench' && <Wrench size={14} className="text-[#FF1475]" />}
                      {item.iconType === 'rupee' && <IndianRupee size={14} className="text-[#E11D48]" />}
                      {item.iconType === 'clipboard' && <ClipboardList size={14} className="text-[#9333EA]" />}
                      {item.iconType === 'user' && <User size={14} className="text-[#16A34A]" />}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-slate-800 truncate">{item.title}</h4>
                      <p className="text-[10px] text-slate-500 truncate">{item.subtitleLabel}: {item.subtitleValue} • {item.code}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 font-bold text-[9px]">
                      Pending
                    </span>
                    <ChevronRight size={13} className="text-slate-400" />
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="pt-3 mt-3 border-t border-pink-100/80 flex items-center justify-end">
              <button
                onClick={() => setIsViewAllModalOpen(false)}
                className="px-4 py-2 rounded-full bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-all cursor-pointer"
              >
                Close List
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
});

export default PendingServicesExactCard;
