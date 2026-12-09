import React, { useState, useMemo } from 'react';
import { 
  ShoppingBag, 
  Wrench, 
  Users, 
  ChevronRight, 
  ChevronDown,
  ArrowUpRight, 
  X, 
  CheckCircle2, 
  Clock, 
  Phone, 
  Plus, 
  Edit3, 
  TrendingUp, 
  AlertCircle,
  Smartphone,
  Check
} from 'lucide-react';
import { Transaction } from '../App';

interface TodaysTargetExactCardProps {
  todaySalesValue?: number;
  salesTarget?: number;
  transactions?: Transaction[];
  onNavigate?: (tab: string) => void;
  onOpenNewSale?: () => void;
  onOpenNewService?: () => void;
  onOpenCustomerModal?: () => void;
}

export const TodaysTargetExactCard: React.FC<TodaysTargetExactCardProps> = ({
  todaySalesValue = 0,
  salesTarget = 50000,
  transactions = [],
  onNavigate,
  onOpenNewSale,
  onOpenNewService,
  onOpenCustomerModal,
}) => {
  // Configurable targets with local storage persistence
  const [targetSales, setTargetSales] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('app_target_sales');
      return saved ? Number(saved) : (salesTarget > 0 ? salesTarget : 50000);
    } catch {
      return 50000;
    }
  });

  const [targetServices, setTargetServices] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('app_target_services');
      return saved ? Number(saved) : 20;
    } catch {
      return 20;
    }
  });

  const [targetCustomers, setTargetCustomers] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('app_target_customers');
      return saved ? Number(saved) : 10;
    } catch {
      return 10;
    }
  });

  // Today Date calculation
  const todayDateStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Filter transactions for today
  const todayTxns = useMemo(() => {
    return transactions.filter(t => {
      const dStr = (t.date || '').split(' ')[0] || (t.createdAt || '').split('T')[0];
      return dStr === todayDateStr;
    });
  }, [transactions, todayDateStr]);

  // Actual Completed metrics computed dynamically from real live transactions
  const achievedSales = useMemo(() => {
    const realSum = todayTxns
      .filter(t => t.category === 'Sales' || t.category === 'Sale' || t.category === 'Accessories')
      .reduce((sum, t) => sum + (Number(t.price || t.totalAmount || 0)), 0);
    
    if (todaySalesValue > 0) return todaySalesValue;
    return realSum;
  }, [todayTxns, todaySalesValue]);

  const achievedServices = useMemo(() => {
    return todayTxns.filter(t => 
      t.category === 'Service' && (t.status === 'Ready' || t.status === 'Service Completed' || t.status === 'Instant' || t.status === 'Delivered')
    ).length;
  }, [todayTxns]);

  const achievedCustomers = useMemo(() => {
    const uniqueMobiles = new Set(todayTxns.map(t => t.customerMobile).filter(Boolean));
    return uniqueMobiles.size;
  }, [todayTxns]);

  // Pending services count
  const pendingServicesList = useMemo(() => {
    return transactions.filter(t => 
      t.category === 'Service' && (t.status === 'Pending' || t.status === 'In Progress' || t.status === 'Diagnosing' || !t.status)
    );
  }, [transactions]);

  // Percentages calculated accurately
  const salesPercent = Math.min(100, Math.round((achievedSales / targetSales) * 100));
  const servicePercent = Math.min(100, Math.round((achievedServices / targetServices) * 100));
  const customerPercent = Math.min(100, Math.round((achievedCustomers / targetCustomers) * 100));

  // Collapsible toggle state (defaults to true so grid is immediately shown)
  const [isExpanded, setIsExpanded] = useState(true);

  // Modals state
  const [isPendingModalOpen, setIsPendingModalOpen] = useState(false);
  const [isEditTargetModalOpen, setIsEditTargetModalOpen] = useState(false);
  const [pendingFilter, setPendingFilter] = useState<'all' | 'services' | 'sales' | 'customers'>('all');
  const [tempSalesTarget, setTempSalesTarget] = useState(targetSales.toString());
  const [tempServiceTarget, setTempServiceTarget] = useState(targetServices.toString());
  const [tempCustomerTarget, setTempCustomerTarget] = useState(targetCustomers.toString());
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleSaveTargets = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSales = parseInt(tempSalesTarget.replace(/\D/g, ''), 10);
    const parsedServices = parseInt(tempServiceTarget.replace(/\D/g, ''), 10);
    const parsedCustomers = parseInt(tempCustomerTarget.replace(/\D/g, ''), 10);

    if (!isNaN(parsedSales) && parsedSales > 0) {
      setTargetSales(parsedSales);
      localStorage.setItem('app_target_sales', parsedSales.toString());
    }
    if (!isNaN(parsedServices) && parsedServices > 0) {
      setTargetServices(parsedServices);
      localStorage.setItem('app_target_services', parsedServices.toString());
    }
    if (!isNaN(parsedCustomers) && parsedCustomers > 0) {
      setTargetCustomers(parsedCustomers);
      localStorage.setItem('app_target_customers', parsedCustomers.toString());
    }

    setIsEditTargetModalOpen(false);
    setToastMessage('Targets updated successfully! 🎯');
    setTimeout(() => setToastMessage(null), 3000);
  };

  return (
    <>
      {/* ========================================================= */}
      {/* MAIN TODAY'S TARGET CARD (100% EXACT MATCH TO REFERENCE) */}
      {/* ========================================================= */}
      <div 
        id="todays-target-card"
        className="w-full max-w-[400px] mx-auto relative rounded-[28px] p-4 select-none transition-all duration-300 bg-white/45 backdrop-blur-2xl border border-white/90 shadow-[0_16px_44px_rgba(255,175,195,0.42),inset_0_1px_2px_rgba(255,255,255,0.95)] flex flex-col gap-3"
      >
        {/* Soft Organic Background Gloss Wave Line */}
        <div 
          className="absolute inset-0 pointer-events-none rounded-[28px] overflow-hidden opacity-40"
          style={{
            background: 'radial-gradient(ellipse at 80% 20%, rgba(255, 255, 255, 0.9) 0%, rgba(255, 255, 255, 0) 65%)',
          }}
        />

        {/* ========================================================= */}
        {/* HEADER: TARGET BULLSEYE ICON, TITLE & "VIEW ALL >" BUTTON */}
        {/* ========================================================= */}
        <div 
          onClick={() => setIsExpanded(!isExpanded)}
          className="relative z-10 flex items-center justify-between gap-2 cursor-pointer group"
          title={isExpanded ? "Click to collapse targets" : "Click to view sales, service & customer targets"}
        >
          
          {/* Left Group: Target Icon + Titles */}
          <div className="flex items-center gap-2.5 min-w-0">
            
            {/* Soft Squircle Target Bullseye Icon Container */}
            <div 
              style={{ width: '38px', height: '38px' }}
              className="rounded-[14px] bg-white/80 backdrop-blur-md border border-white/95 shadow-[0_3px_10px_rgba(255,182,193,0.28),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-center shrink-0 text-[#FF1475] group-hover:scale-105 transition-transform"
            >
              {/* Concentric Bullseye Target with Arrow SVG */}
              <svg 
                className="w-5 h-5 text-[#FF1475]" 
                viewBox="0 0 24 24" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="2.2" 
                strokeLinecap="round" 
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <circle cx="12" cy="12" r="6" />
                <circle cx="12" cy="12" r="2" fill="#FF1475" />
                <path d="m19 5-4.5 4.5" />
                <path d="M19 5h-4" />
                <path d="M19 5v4" />
              </svg>
            </div>

            {/* Title & Subtitle + Expand Status Indicator */}
            <div className="flex flex-col min-w-0">
              <h2 className="font-black text-[#111827] tracking-tight leading-tight uppercase flex items-center gap-1.5 truncate">
                <span className="text-[13.5px] sm:text-[14px]">TODAY’S TARGETS</span>
                <span className={`inline-flex items-center justify-center w-4 h-4 rounded-full bg-pink-100/80 text-[#FF1475] transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
                  <ChevronDown size={11} strokeWidth={3} />
                </span>
              </h2>
              <p className="text-[9.5px] font-semibold text-[#6B7280] leading-tight mt-0.5 truncate flex items-center gap-1">
                <span>{isExpanded ? 'Click to collapse' : 'Click to show targets'}</span>
                <span className="text-[#FF1475] font-bold">({salesPercent}% Sales)</span>
              </p>
            </div>
          </div>

          {/* Right: Glassmorphic "View All >" Pill Button & Target Settings */}
          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            {/* Quick Target Settings / Edit Button */}
            <button
              type="button"
              onClick={() => {
                setTempSalesTarget(targetSales.toString());
                setTempServiceTarget(targetServices.toString());
                setTempCustomerTarget(targetCustomers.toString());
                setIsEditTargetModalOpen(true);
              }}
              title="Set Target Values"
              aria-label="Set Targets"
              className="w-7 h-7 rounded-full bg-white/80 hover:bg-white backdrop-blur-md border border-white/95 shadow-[0_3px_10px_rgba(255,182,193,0.25),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-center text-[#FF1475] active:scale-90 transition-all cursor-pointer"
            >
              <Edit3 size={12} strokeWidth={2.4} />
            </button>

            {/* "View All >" Button */}
            <button
              type="button"
              onClick={() => {
                setIsPendingModalOpen(true);
              }}
              className="group rounded-full px-2.5 py-1.5 bg-white/80 hover:bg-white backdrop-blur-md border border-white/95 shadow-[0_3px_10px_rgba(255,182,193,0.28),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-center gap-1 text-[#FF1475] font-bold transition-all duration-200 active:scale-95 cursor-pointer shrink-0"
              title="View all pending targets & items"
            >
              <span className="text-[10px] font-extrabold uppercase tracking-wide">View All</span>
              <ChevronRight size={13} strokeWidth={2.8} className="group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* COMPACT SUMMARY PILL BAR (VISIBLE WHEN COLLAPSED)        */}
        {/* ========================================================= */}
        {!isExpanded && (
          <div 
            onClick={() => setIsExpanded(true)}
            className="w-full bg-white/50 hover:bg-white/70 backdrop-blur-md border border-white/90 rounded-[16px] p-2 px-3 shadow-[0_4px_16px_rgba(255,182,193,0.18)] flex items-center justify-between cursor-pointer transition-all active:scale-[0.99] group"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200/80 text-[9px] font-bold text-[#FF1475]">
                <ShoppingBag size={10} strokeWidth={2.5} />
                Sales {salesPercent}%
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 border border-purple-200/80 text-[9px] font-bold text-[#7C3AED]">
                <Wrench size={10} strokeWidth={2.5} />
                Service {servicePercent}%
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200/80 text-[9px] font-bold text-[#0284C7]">
                <Users size={10} strokeWidth={2.5} />
                Cust {customerPercent}%
              </span>
            </div>
            <div className="flex items-center gap-1 text-[9px] font-bold text-[#FF1475] group-hover:translate-y-0.5 transition-transform">
              <span>Expand</span>
              <ChevronDown size={12} strokeWidth={2.5} />
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 3 TARGET SUB-CARDS GRID VIEW (3 COLUMNS)                  */}
        {/* ========================================================= */}
        <div 
          className={`relative z-10 grid grid-cols-3 gap-2 w-full transition-all duration-300 ease-in-out origin-top overflow-hidden ${
            isExpanded ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0 pointer-events-none'
          }`}
        >
          
          {/* ======================================================= */}
          {/* 1. SALES TARGET GRID CARD (PINK THEME) */}
          {/* ======================================================= */}
          <div 
            onClick={() => {
              if (onNavigate) onNavigate('sales');
              else if (onOpenNewSale) onOpenNewSale();
            }}
            className="group/card relative rounded-[20px] p-2.5 bg-white/50 hover:bg-white/80 backdrop-blur-2xl border border-white/90 shadow-[0_6px_20px_rgba(255,182,193,0.22),inset_0_1px_2px_rgba(255,255,255,0.95)] hover:shadow-[0_12px_28px_rgba(255,182,193,0.38),0_4px_12px_rgba(255,20,117,0.12),inset_0_1px_2px_rgba(255,255,255,0.95)] hover:scale-[1.03] hover:-translate-y-0.5 transition-all duration-300 ease-out cursor-pointer flex flex-col justify-between gap-1.5 active:scale-[0.97]"
          >
            {/* Top Row: Icon + Percentage Badge */}
            <div className="flex items-center justify-between gap-1">
              <div 
                style={{ width: '28px', height: '28px' }}
                className="rounded-[10px] bg-white/90 backdrop-blur-md border border-white/95 shadow-[0_2px_6px_rgba(255,20,117,0.18),inset_0_1px_2px_rgba(255,255,255,0.9)] flex items-center justify-center shrink-0 text-[#FF1475] group-hover/card:scale-105 transition-transform"
              >
                <ShoppingBag size={14} strokeWidth={2.4} className="text-[#FF1475]" />
              </div>
              <span className="text-[10px] font-black font-mono text-[#FF1475] bg-pink-50/90 border border-pink-100 px-1 py-0.5 rounded-md leading-none">
                {salesPercent}%
              </span>
            </div>

            {/* Middle: Title & Target Amount */}
            <div className="flex flex-col min-w-0 mt-0.5">
              <span className="text-[8.5px] font-bold text-[#6B7280] uppercase tracking-wider leading-none">
                SALES
              </span>
              <span className="text-[12.5px] font-black text-[#111827] tracking-tight leading-tight mt-0.5 font-mono truncate" title={`₹ ${targetSales.toLocaleString('en-IN')}`}>
                ₹{targetSales >= 1000 ? `${(targetSales / 1000).toLocaleString('en-IN')}k` : targetSales}
              </span>
            </div>

            {/* Progress Bar Track with Fill */}
            <div className="h-1.5 rounded-full bg-[#FFD6E2]/80 backdrop-blur-sm overflow-hidden w-full relative">
              <div 
                className="h-full rounded-full bg-[#FF1475] transition-all duration-500"
                style={{ width: `${salesPercent}%` }}
              />
            </div>

            {/* Bottom Detail: Achieved Metric */}
            <div className="flex items-center justify-between text-[8px] font-bold text-[#6B7280] pt-0.5 border-t border-white/60">
              <span className="font-extrabold text-[#FF1475] truncate" title={`Achieved: ₹ ${achievedSales.toLocaleString('en-IN')}`}>
                ₹{achievedSales >= 1000 ? `${(achievedSales / 1000).toFixed(1)}k` : achievedSales}
              </span>
              <span className="text-[7.5px] text-slate-400 uppercase tracking-tighter">Done</span>
            </div>
          </div>

          {/* ======================================================= */}
          {/* 2. SERVICE TARGET GRID CARD (PURPLE THEME) */}
          {/* ======================================================= */}
          <div 
            onClick={() => {
              if (onNavigate) onNavigate('service');
              else if (onOpenNewService) onOpenNewService();
            }}
            className="group/card relative rounded-[20px] p-2.5 bg-white/50 hover:bg-white/80 backdrop-blur-2xl border border-white/90 shadow-[0_6px_20px_rgba(255,182,193,0.22),inset_0_1px_2px_rgba(255,255,255,0.95)] hover:shadow-[0_12px_28px_rgba(124,58,237,0.28),0_4px_12px_rgba(124,58,237,0.12),inset_0_1px_2px_rgba(255,255,255,0.95)] hover:scale-[1.03] hover:-translate-y-0.5 transition-all duration-300 ease-out cursor-pointer flex flex-col justify-between gap-1.5 active:scale-[0.97]"
          >
            {/* Top Row: Icon + Percentage Badge */}
            <div className="flex items-center justify-between gap-1">
              <div 
                style={{ width: '28px', height: '28px' }}
                className="rounded-[10px] bg-white/90 backdrop-blur-md border border-white/95 shadow-[0_2px_6px_rgba(124,58,237,0.18),inset_0_1px_2px_rgba(255,255,255,0.9)] flex items-center justify-center shrink-0 text-[#7C3AED] group-hover/card:scale-105 transition-transform"
              >
                <Wrench size={14} strokeWidth={2.4} className="text-[#7C3AED]" />
              </div>
              <span className="text-[10px] font-black font-mono text-[#7C3AED] bg-purple-50/90 border border-purple-100 px-1 py-0.5 rounded-md leading-none">
                {servicePercent}%
              </span>
            </div>

            {/* Middle: Title & Target Count */}
            <div className="flex flex-col min-w-0 mt-0.5">
              <span className="text-[8.5px] font-bold text-[#6B7280] uppercase tracking-wider leading-none">
                SERVICE
              </span>
              <span className="text-[12.5px] font-black text-[#111827] tracking-tight leading-tight mt-0.5 font-mono truncate">
                {targetServices} Srv
              </span>
            </div>

            {/* Progress Bar Track with Fill */}
            <div className="h-1.5 rounded-full bg-[#E9D5FF]/80 backdrop-blur-sm overflow-hidden w-full relative">
              <div 
                className="h-full rounded-full bg-[#7C3AED] transition-all duration-500"
                style={{ width: `${servicePercent}%` }}
              />
            </div>

            {/* Bottom Detail: Completed Metric */}
            <div className="flex items-center justify-between text-[8px] font-bold text-[#6B7280] pt-0.5 border-t border-white/60">
              <span className="font-extrabold text-[#7C3AED]">
                {achievedServices} Done
              </span>
              <span className="text-[7.5px] text-slate-400 uppercase tracking-tighter">/ {targetServices}</span>
            </div>
          </div>

          {/* ======================================================= */}
          {/* 3. NEW CUSTOMERS GRID CARD (BLUE THEME) */}
          {/* ======================================================= */}
          <div 
            onClick={() => {
              if (onOpenCustomerModal) onOpenCustomerModal();
              else if (onNavigate) onNavigate('needs');
            }}
            className="group/card relative rounded-[20px] p-2.5 bg-white/50 hover:bg-white/80 backdrop-blur-2xl border border-white/90 shadow-[0_6px_20px_rgba(255,182,193,0.22),inset_0_1px_2px_rgba(255,255,255,0.95)] hover:shadow-[0_12px_28px_rgba(2,132,199,0.28),0_4px_12px_rgba(2,132,199,0.12),inset_0_1px_2px_rgba(255,255,255,0.95)] hover:scale-[1.03] hover:-translate-y-0.5 transition-all duration-300 ease-out cursor-pointer flex flex-col justify-between gap-1.5 active:scale-[0.97]"
          >
            {/* Top Row: Icon + Percentage Badge */}
            <div className="flex items-center justify-between gap-1">
              <div 
                style={{ width: '28px', height: '28px' }}
                className="rounded-[10px] bg-white/90 backdrop-blur-md border border-white/95 shadow-[0_2px_6px_rgba(2,132,199,0.18),inset_0_1px_2px_rgba(255,255,255,0.9)] flex items-center justify-center shrink-0 text-[#0284C7] group-hover/card:scale-105 transition-transform"
              >
                <Users size={14} strokeWidth={2.4} className="text-[#0284C7]" />
              </div>
              <span className="text-[10px] font-black font-mono text-[#0284C7] bg-sky-50/90 border border-sky-100 px-1 py-0.5 rounded-md leading-none">
                {customerPercent}%
              </span>
            </div>

            {/* Middle: Title & Target Count */}
            <div className="flex flex-col min-w-0 mt-0.5">
              <span className="text-[8.5px] font-bold text-[#6B7280] uppercase tracking-wider leading-none">
                CUSTOMERS
              </span>
              <span className="text-[12.5px] font-black text-[#111827] tracking-tight leading-tight mt-0.5 font-mono truncate">
                {targetCustomers} Cust
              </span>
            </div>

            {/* Progress Bar Track with Fill */}
            <div className="h-1.5 rounded-full bg-[#BAE6FD]/80 backdrop-blur-sm overflow-hidden w-full relative">
              <div 
                className="h-full rounded-full bg-[#0284C7] transition-all duration-500"
                style={{ width: `${customerPercent}%` }}
              />
            </div>

            {/* Bottom Detail: Added Metric */}
            <div className="flex items-center justify-between text-[8px] font-bold text-[#6B7280] pt-0.5 border-t border-white/60">
              <span className="font-extrabold text-[#0284C7]">
                {achievedCustomers} Added
              </span>
              <span className="text-[7.5px] text-slate-400 uppercase tracking-tighter">/ {targetCustomers}</span>
            </div>
          </div>

        </div>

      </div>

      {/* ========================================================= */}
      {/* PENDING ITEMS & TARGETS "VIEW ALL" MODAL / BOTTOM SHEET   */}
      {/* ========================================================= */}
      {isPendingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-[540px] max-h-[85vh] bg-white rounded-[28px] sm:rounded-[32px] shadow-2xl border border-white/80 overflow-hidden flex flex-col text-left animate-scaleUp">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-neutral-100 bg-gradient-to-r from-pink-50 via-rose-50 to-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white border border-pink-100 shadow-sm flex items-center justify-center text-[#FF1475]">
                  <Clock size={20} strokeWidth={2.4} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-[#111827] tracking-tight">
                    Pending Targets & Jobs
                  </h3>
                  <p className="text-xs font-semibold text-[#6B7280]">
                    Action items needed to achieve today's goals
                  </p>
                </div>
              </div>

              <button 
                onClick={() => setIsPendingModalOpen(false)}
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Filter Pills */}
            <div className="px-5 pt-3 pb-2 flex items-center gap-2 overflow-x-auto border-b border-neutral-100 bg-neutral-50/50">
              {[
                { id: 'all', label: 'All Pending' },
                { id: 'services', label: `Pending Services (${pendingServicesList.length})` },
                { id: 'sales', label: `Sales Gap (₹ ${(targetSales - achievedSales > 0 ? targetSales - achievedSales : 0).toLocaleString('en-IN')})` },
                { id: 'customers', label: `New Leads (${Math.max(0, targetCustomers - achievedCustomers)})` },
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPendingFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    pendingFilter === f.id 
                      ? 'bg-[#FF1475] text-white shadow-xs' 
                      : 'bg-white text-[#4B5563] border border-neutral-200 hover:bg-neutral-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Modal Body: Scrollable Task List */}
            <div className="p-5 overflow-y-auto space-y-3 flex-1">
              
              {/* Summary Banner */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-pink-50 to-purple-50 border border-pink-100/70 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-white text-[#FF1475] flex items-center justify-center font-black text-xs shadow-xs">
                    {salesPercent}%
                  </div>
                  <div>
                    <p className="text-xs font-black text-[#111827]">Today's Progress Status</p>
                    <p className="text-[11px] font-semibold text-[#6B7280]">
                      {achievedServices} of {targetServices} services done • ₹ {achievedSales.toLocaleString('en-IN')} sales
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsPendingModalOpen(false);
                    if (onOpenNewSale) onOpenNewSale();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#FF1475] text-white font-bold text-xs shadow-xs hover:bg-[#E00F66] flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                >
                  <Plus size={13} strokeWidth={3} />
                  <span>New Entry</span>
                </button>
              </div>

              {/* Pending Services List Items */}
              {(pendingFilter === 'all' || pendingFilter === 'services') && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-black text-[#374151] uppercase tracking-wider flex items-center gap-1.5">
                      <Wrench size={13} className="text-[#7C3AED]" />
                      Pending Services to Deliver
                    </span>
                    <span className="text-[11px] font-bold text-[#7C3AED]">
                      {pendingServicesList.length} devices
                    </span>
                  </div>

                  {pendingServicesList.map((job: any, idx: number) => (
                    <div 
                      key={`${(job as any)._docId || job.id || 'job'}-${idx}`}
                      className="p-3.5 rounded-2xl bg-white border border-neutral-200/80 shadow-xs hover:border-purple-300 hover:shadow-md transition-all flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-[#7C3AED] shrink-0">
                          <Smartphone size={18} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-black text-sm text-[#111827]">{job.brand || 'Device'}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                              {job.status || 'Pending'}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#6B7280] line-clamp-1 mt-0.5">
                            {job.customerComplaint || 'General Service'}
                          </p>
                          <div className="flex items-center gap-3 text-[11px] text-[#4B5563] mt-1 font-medium">
                            <span>👤 {job.customerName || 'Customer'}</span>
                            {job.technician && <span>🔧 {job.technician}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span className="text-sm font-black text-[#111827]">
                          ₹ {Number(job.price || 0).toLocaleString('en-IN')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (job.customerMobile) {
                              window.open(`tel:${job.customerMobile}`);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-purple-50 text-[#7C3AED] hover:bg-purple-100 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Phone size={11} />
                          <span>Call</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Sales Gap Section */}
              {(pendingFilter === 'all' || pendingFilter === 'sales') && (
                <div className="p-3.5 rounded-2xl bg-white border border-neutral-200/80 shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#374151] uppercase tracking-wider flex items-center gap-1.5">
                      <ShoppingBag size={13} className="text-[#FF1475]" />
                      Sales Target Gap
                    </span>
                    <span className="text-xs font-black text-[#FF1475]">
                      ₹ {Math.max(0, targetSales - achievedSales).toLocaleString('en-IN')} remaining
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-pink-100 overflow-hidden">
                    <div 
                      className="h-full rounded-full bg-[#FF1475]"
                      style={{ width: `${salesPercent}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#4B5563] font-semibold pt-1">
                    <span>Achieved: ₹ {achievedSales.toLocaleString('en-IN')}</span>
                    <span>Target: ₹ {targetSales.toLocaleString('en-IN')}</span>
                  </div>

                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPendingModalOpen(false);
                        if (onOpenNewSale) onOpenNewSale();
                      }}
                      className="flex-1 py-2 rounded-xl bg-pink-500 text-white font-bold text-xs shadow-xs hover:bg-pink-600 active:scale-95 transition-all text-center"
                    >
                      + Create Invoice
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPendingModalOpen(false);
                        if (onNavigate) onNavigate('sales');
                      }}
                      className="px-3 py-2 rounded-xl bg-neutral-100 text-neutral-700 font-bold text-xs hover:bg-neutral-200"
                    >
                      Sales Register
                    </button>
                  </div>
                </div>
              )}

              {/* Customer Targets Section */}
              {(pendingFilter === 'all' || pendingFilter === 'customers') && (
                <div className="p-3.5 rounded-2xl bg-white border border-neutral-200/80 shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#374151] uppercase tracking-wider flex items-center gap-1.5">
                      <Users size={13} className="text-[#0284C7]" />
                      New Customers Goal
                    </span>
                    <span className="text-xs font-black text-[#0284C7]">
                      {achievedCustomers} / {targetCustomers} registered
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-blue-100 overflow-hidden">
                    <div 
                      className="h-full rounded-full bg-[#0284C7]"
                      style={{ width: `${customerPercent}%` }}
                    />
                  </div>

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPendingModalOpen(false);
                        if (onOpenCustomerModal) onOpenCustomerModal();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-blue-50 text-[#0284C7] hover:bg-blue-100 font-bold text-xs flex items-center gap-1 transition-all"
                    >
                      <Plus size={12} strokeWidth={3} />
                      <span>Add Customer</span>
                    </button>
                  </div>
                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-neutral-50 border-t border-neutral-100 flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-500">
                A1 MOBILES Target Manager
              </span>
              <button
                type="button"
                onClick={() => setIsPendingModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-neutral-900 text-white font-bold text-xs hover:bg-neutral-800 transition-colors"
              >
                Done
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TARGET EDIT / CUSTOMIZATION MODAL                         */}
      {/* ========================================================= */}
      {isEditTargetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-[420px] bg-white rounded-[28px] shadow-2xl border border-white/80 overflow-hidden text-left animate-scaleUp">
            
            <div className="p-5 border-b border-neutral-100 bg-gradient-to-r from-pink-50 via-rose-50 to-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-white border border-pink-100 shadow-sm flex items-center justify-center text-[#FF1475]">
                  <Edit3 size={18} strokeWidth={2.4} />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#111827]">Set Today's Targets</h3>
                  <p className="text-xs font-semibold text-[#6B7280]">Adjust daily goals</p>
                </div>
              </div>
              <button 
                onClick={() => setIsEditTargetModalOpen(false)}
                className="w-7 h-7 rounded-full bg-neutral-100 text-neutral-600 flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveTargets} className="p-5 space-y-4">
              
              {/* Sales Target Input */}
              <div>
                <label className="block text-xs font-black text-[#374151] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <ShoppingBag size={13} className="text-[#FF1475]" />
                  Sales Target (₹)
                </label>
                <input 
                  type="text"
                  value={tempSalesTarget}
                  onChange={(e) => setTempSalesTarget(e.target.value)}
                  placeholder="e.g. 50000"
                  required
                  className="w-full px-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-2xl font-bold text-sm text-[#111827] focus:bg-white focus:ring-2 focus:ring-[#FF1475]/30 focus:border-[#FF1475] outline-none"
                />
              </div>

              {/* Service Target Input */}
              <div>
                <label className="block text-xs font-black text-[#374151] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Wrench size={13} className="text-[#7C3AED]" />
                  Service Target (Jobs Count)
                </label>
                <input 
                  type="number"
                  value={tempServiceTarget}
                  onChange={(e) => setTempServiceTarget(e.target.value)}
                  placeholder="e.g. 20"
                  required
                  className="w-full px-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-2xl font-bold text-sm text-[#111827] focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/30 focus:border-[#7C3AED] outline-none"
                />
              </div>

              {/* Customers Target Input */}
              <div>
                <label className="block text-xs font-black text-[#374151] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Users size={13} className="text-[#0284C7]" />
                  New Customers Target (Count)
                </label>
                <input 
                  type="number"
                  value={tempCustomerTarget}
                  onChange={(e) => setTempCustomerTarget(e.target.value)}
                  placeholder="e.g. 10"
                  required
                  className="w-full px-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-2xl font-bold text-sm text-[#111827] focus:bg-white focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7] outline-none"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditTargetModalOpen(false)}
                  className="flex-1 py-2.5 rounded-2xl bg-neutral-100 font-bold text-xs text-neutral-700 hover:bg-neutral-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-2xl bg-[#FF1475] hover:bg-[#E00F66] text-white font-black text-xs shadow-md shadow-pink-500/20 active:scale-95 transition-all"
                >
                  Save Targets
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-neutral-900/90 backdrop-blur-md text-white font-bold text-xs rounded-full shadow-2xl flex items-center gap-2 animate-bounce">
          <CheckCircle2 size={15} className="text-green-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
};
