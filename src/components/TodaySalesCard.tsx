import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Filter,
  Check,
  X,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Pencil,
  Trash2,
  ArrowRightLeft,
  PackagePlus,
} from 'lucide-react';
import { SalesTicketCard } from './SalesTicketCard';
import type { ReturnRecord } from '../App';
import { getReturnISODate } from '../utils/salesReturnUtils';

export interface TodaySaleItem {
  id: string;
  name: string;
  orderId: string;
  day: string;
  time: string;
  amount: string;
  status: 'Completed' | 'Pending' | string;
  iconType: 'user' | 'shop';
  iconColor: string;
  iconBg: string;
  isoDate?: string;
  rawTxn?: any;
}

// Local date formatter (YYYY-MM-DD) avoiding UTC midnight timezone shifts
const formatLocalDateToISO = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// Relative date helper
const getRelativeDateStr = (offsetDays: number = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const getRelativeISODate = (offsetDays: number = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return formatLocalDateToISO(d);
};

// Format ISO YYYY-MM-DD to readable "10 Sep 2026"
function formatISOToDisplay(isoStr: string): string {
  try {
    const [y, m, d] = isoStr.split('-').map(Number);
    if (!y || !m || !d) return isoStr;
    const dateObj = new Date(y, m - 1, d, 12, 0, 0);
    return dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return isoStr;
  }
}

// Extract ISO date YYYY-MM-DD from any sale item
function extractSaleItemISODate(item: TodaySaleItem): string {
  if (item.isoDate) {
    return item.isoDate;
  }

  if (item.rawTxn) {
    const t = item.rawTxn;
    if (t.createdAt) {
      if (typeof t.createdAt === 'object' && t.createdAt !== null) {
        if ('toDate' in t.createdAt && typeof t.createdAt.toDate === 'function') {
          try {
            const d = t.createdAt.toDate();
            if (!isNaN(d.getTime())) return formatLocalDateToISO(d);
          } catch {}
        }
        if ('seconds' in t.createdAt && typeof t.createdAt.seconds === 'number') {
          const d = new Date(t.createdAt.seconds * 1000);
          if (!isNaN(d.getTime())) return formatLocalDateToISO(d);
        }
      }
      const d = new Date(t.createdAt);
      if (!isNaN(d.getTime())) return formatLocalDateToISO(d);
    }
    if (t.date) {
      const raw = String(t.date).trim();
      if (raw.includes('T')) return raw.split('T')[0];
      if (raw.includes(' ')) return raw.split(' ')[0];
      const d = new Date(raw);
      if (!isNaN(d.getTime())) return formatLocalDateToISO(d);
    }
  }

  if (item.day) {
    const str = item.day.trim().toLowerCase();
    if (str === 'today') return getRelativeISODate(0);
    if (str === 'yesterday') return getRelativeISODate(-1);
    const d = new Date(item.day);
    if (!isNaN(d.getTime())) return formatLocalDateToISO(d);
  }

  return getRelativeISODate(0);
}

const DEFAULT_SALES: TodaySaleItem[] = [];

interface TodaySalesCardProps {
  items?: TodaySaleItem[];
  returnsList?: ReturnRecord[];
  onSearchClick?: () => void;
  onViewAllClick?: () => void;
  onItemClick?: (item: TodaySaleItem) => void;
  onEditSale?: (item: TodaySaleItem) => void;
  onDeleteSale?: (item: TodaySaleItem) => void;
  onReturnSale?: (item: TodaySaleItem) => void;
}

export const TodaySalesCard: React.FC<TodaySalesCardProps> = ({
  items = [],
  returnsList = [],
  onSearchClick,
  onViewAllClick,
  onItemClick,
  onEditSale,
  onDeleteSale,
  onReturnSale,
}) => {
  const actualItems = items;

  // Options popup states
  const [activeOptionsMenu, setActiveOptionsMenu] = useState<TodaySaleItem | null>(null);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<TodaySaleItem | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Completed' | 'Pending' | 'Returned'>('All');
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);

  // Live Today as default date filter
  const todayISO = useMemo(() => getRelativeISODate(0), []);
  const [selectedDate, setSelectedDate] = useState<string | null>(todayISO);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  // Calendar month navigation state
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date());

  // Set of dates that have sales to display dot indicators in the calendar
  const salesDatesSet = useMemo(() => {
    const dates = new Set<string>();
    actualItems.forEach((item) => {
      const iso = extractSaleItemISODate(item);
      if (iso) dates.add(iso);
    });
    return dates;
  }, [actualItems]);

  // Filter items across Selected Date, Search Query, and Status Filter
  const filteredItems = useMemo(() => {
    return actualItems.filter((item) => {
      // 1. Date Filter
      if (selectedDate) {
        const itemISO = extractSaleItemISODate(item);
        if (itemISO !== selectedDate) {
          return false;
        }
      }

      // 2. Status Filter
      if (statusFilter !== 'All') {
        const rawStatus = String(item.rawTxn?.returnStatus || item.rawTxn?.status || item.status || '').toLowerCase();
        const isRet = rawStatus.includes('return') || rawStatus.includes('exchange');
        if (statusFilter === 'Returned' && !isRet) {
          return false;
        }
        if (statusFilter === 'Completed' && (isRet || rawStatus.includes('pending') || rawStatus.includes('progress'))) {
          return false;
        }
        if (statusFilter === 'Pending' && !rawStatus.includes('pending') && !rawStatus.includes('progress')) {
          return false;
        }
      }

      // 3. Search Query
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return (
        (item.name && item.name.toLowerCase().includes(q)) ||
        (item.orderId && item.orderId.toLowerCase().includes(q)) ||
        (item.rawTxn?.id && String(item.rawTxn.id).toLowerCase().includes(q)) ||
        (item.rawTxn?.customerName && String(item.rawTxn.customerName).toLowerCase().includes(q)) ||
        (item.rawTxn?.customerMobile && String(item.rawTxn.customerMobile).toLowerCase().includes(q)) ||
        (item.rawTxn?.model && String(item.rawTxn.model).toLowerCase().includes(q)) ||
        (item.amount && item.amount.toLowerCase().includes(q)) ||
        (item.time && item.time.toLowerCase().includes(q)) ||
        (item.day && item.day.toLowerCase().includes(q)) ||
        (item.status && item.status.toLowerCase().includes(q))
      );
    });
  }, [actualItems, selectedDate, searchQuery, statusFilter]);

  // Returns processed on the selected date (or all dates) that deduct from that day's sales
  const filteredReturns = useMemo(() => {
    if (!Array.isArray(returnsList) || returnsList.length === 0) return [];
    const q = searchQuery.toLowerCase().trim();
    return returnsList.filter((r) => {
      if (selectedDate) {
        const retIso = getReturnISODate(r);
        if (retIso !== selectedDate) return false;
      }
      if (!q) return true;
      const itemsText = (r.returnedItems || []).map((i) => `${i.brand || ''} ${i.model || ''}`).join(' ').toLowerCase();
      return (
        String(r.originalInvoiceNo || '').toLowerCase().includes(q) ||
        String(r.returnId || '').toLowerCase().includes(q) ||
        String(r.customerName || '').toLowerCase().includes(q) ||
        String(r.customerMobile || '').toLowerCase().includes(q) ||
        itemsText.includes(q)
      );
    });
  }, [returnsList, selectedDate, searchQuery]);

  const totalReturnsDeduction = useMemo(() => {
    return filteredReturns.reduce((sum, r) => sum + Math.max(0, Number(r.refundAmount) || 0), 0);
  }, [filteredReturns]);

  // Calculate gross & net total amount for the filtered day (Sales minus Returns on that day)
  const grossFilteredAmount = useMemo(() => {
    return filteredItems.reduce((sum, item) => {
      const numeric = Number(String(item.amount).replace(/[^0-9.-]+/g, '')) || 0;
      return sum + numeric;
    }, 0);
  }, [filteredItems]);

  const totalFilteredAmount = useMemo(() => {
    return grossFilteredAmount - totalReturnsDeduction;
  }, [grossFilteredAmount, totalReturnsDeduction]);

  // Shift day back/forward by exactly 1 day with zero timezone drift
  const handleShiftDay = (days: number) => {
    const baseDate = selectedDate || todayISO;
    const [y, m, d] = baseDate.split('-').map(Number);
    // Use 12:00:00 (noon) so midnight/UTC timezone conversions never alter the day
    const dateObj = new Date(y, m - 1, d, 12, 0, 0);
    dateObj.setDate(dateObj.getDate() + days);
    setSelectedDate(formatLocalDateToISO(dateObj));
  };

  // Calendar matrix calculation for current month view
  const { monthName, yearNumber, daysMatrix } = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const monthName = calendarMonth.toLocaleString('default', { month: 'long' });

    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();

    const days: Array<{ day: number; iso: string; isCurrentMonth: boolean }> = [];

    // Prev month padding
    const prevMonthTotalDays = new Date(year, month, 0).getDate();
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const day = prevMonthTotalDays - i;
      const prevDate = new Date(year, month - 1, day, 12, 0, 0);
      days.push({
        day,
        iso: formatLocalDateToISO(prevDate),
        isCurrentMonth: false,
      });
    }

    // Current month days
    for (let i = 1; i <= totalDaysInMonth; i++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      days.push({
        day: i,
        iso: dateStr,
        isCurrentMonth: true,
      });
    }

    // Next month padding to fill rows of 7
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const nextDate = new Date(year, month + 1, i, 12, 0, 0);
      days.push({
        day: i,
        iso: formatLocalDateToISO(nextDate),
        isCurrentMonth: false,
      });
    }

    return { monthName, yearNumber: year, daysMatrix: days };
  }, [calendarMonth]);

  const isTodaySelected = selectedDate === todayISO;

  return (
    <div
      id="today-sales-card"
      style={{
        minHeight: '400px',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
      }}
      className="w-full max-w-[400px] rounded-[24px] p-[16px] mx-auto bg-white/40 backdrop-blur-2xl border border-white/75 shadow-[0_8px_28px_rgba(255,175,195,0.22),0_2px_6px_rgba(0,0,0,0.02),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-between select-none relative overflow-visible transition-transform duration-200 space-y-2.5"
    >
      {/* ========================================================= */}
      {/* 1. TOP HEADER WITH TITLE, SEARCH, CALENDAR & FILTER       */}
      {/* ========================================================= */}
      <div className="flex items-center justify-between gap-1.5 w-full relative">
        {/* Left: Pink Rupee Icon Circle + Titles */}
        <div className="flex items-center gap-[9px] shrink-0">
          <div
            style={{ width: '36px', height: '36px' }}
            className="rounded-full bg-white/80 backdrop-blur-md border border-pink-100/90 shadow-[0_3px_10px_rgba(255,45,85,0.18)] flex items-center justify-center shrink-0"
          >
            <div className="w-[22px] h-[22px] rounded-full border-2 border-[#FF1A75] flex items-center justify-center text-[#FF1A75] font-bold text-[12px] leading-none">
              ₹
            </div>
          </div>

          <div className="flex flex-col">
            <h3 className="text-[13px] font-black text-[#111827] tracking-tight leading-tight uppercase whitespace-nowrap">
              {isTodaySelected ? "TODAY'S SALES" : selectedDate ? "SALES LIST" : "ALL SALES"}
            </h3>
            <p className="text-[9.5px] font-semibold text-[#6B7280] leading-tight mt-0.5 whitespace-nowrap">
              {filteredItems.length} transactions
            </p>
          </div>
        </div>

        {/* Right: Search Box + Calendar Button + Filter Button */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end pl-1 relative">
          {/* Search Box */}
          <div className="relative flex-1 max-w-[110px]">
            <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
              <Search className="w-3 h-3 text-slate-400" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="w-[120px] h-[34.05px] -ml-[10px] pl-6 pr-4 py-1.5 rounded-[11px] bg-white/80 backdrop-blur-md border border-white/95 text-[9.5px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#FF2D75] shadow-[0_2px_6px_rgba(0,0,0,0.03)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-1.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* CALENDAR SYMBOL BUTTON */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsCalendarOpen((prev) => !prev);
                setIsFilterDropdownOpen(false);
              }}
              style={{ width: '32px', height: '32px' }}
              className={`rounded-[11px] backdrop-blur-md border flex items-center justify-center transition-all cursor-pointer shrink-0 relative ${
                selectedDate
                  ? 'bg-gradient-to-br from-[#FF0066] to-[#E6005C] text-white border-pink-400 shadow-[0_3px_10px_rgba(255,0,102,0.35)] active:scale-95'
                  : 'bg-white/90 border-pink-100 text-slate-700 hover:text-[#FF0066] hover:bg-white shadow-[0_2px_8px_rgba(255,45,117,0.12)] active:scale-95'
              }`}
              title="Select Sales Date"
            >
              <CalendarIcon className="w-3.5 h-3.5 stroke-[2.2]" />
              {/* Little indicator dot */}
              {isTodaySelected && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-400 rounded-full ring-2 ring-white" />
              )}
            </button>

            {/* CALENDAR POPOVER MODAL / DROPDOWN */}
            {isCalendarOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/10 backdrop-blur-[2px]"
                  onClick={() => setIsCalendarOpen(false)}
                />
                <div className="absolute right-0 top-10 w-[285px] rounded-[22px] bg-white/95 backdrop-blur-2xl border border-white/95 shadow-[0_12px_36px_rgba(255,105,180,0.35),0_4px_16px_rgba(0,0,0,0.08)] p-3.5 z-50 flex flex-col space-y-2.5 animate-in fade-in zoom-in-95 duration-150">
                  {/* Popover Header with Quick Action Pills */}
                  <div className="flex items-center justify-between gap-1 pb-1 border-b border-pink-50">
                    <span className="text-[11px] font-black text-[#0D1527] tracking-tight">
                      Sales Date
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(todayISO);
                          setCalendarMonth(new Date());
                          setIsCalendarOpen(false);
                        }}
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                          isTodaySelected
                            ? 'bg-[#FF0066] text-white shadow-sm'
                            : 'bg-pink-50 text-[#FF0066] hover:bg-pink-100'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        Today
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(null);
                          setIsCalendarOpen(false);
                        }}
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold transition-all cursor-pointer ${
                          !selectedDate
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        All Dates
                      </button>
                    </div>
                  </div>

                  {/* Month & Year Navigation */}
                  <div className="flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarMonth(
                          (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                        )
                      }
                      className="p-1 rounded-lg hover:bg-pink-50 text-slate-600 transition-all cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <span className="text-[12px] font-bold text-[#0D1527]">
                      {monthName} {yearNumber}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        setCalendarMonth(
                          (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                        )
                      }
                      className="p-1 rounded-lg hover:bg-pink-50 text-slate-600 transition-all cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Weekday Labels */}
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
                    <span>Su</span>
                    <span>Mo</span>
                    <span>Tu</span>
                    <span>We</span>
                    <span>Th</span>
                    <span>Fr</span>
                    <span>Sa</span>
                  </div>

                  {/* Days Matrix */}
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {daysMatrix.map((d, index) => {
                      const isSelected = selectedDate === d.iso;
                      const isToday = d.iso === todayISO;
                      const hasSales = salesDatesSet.has(d.iso);

                      return (
                        <button
                          key={`${d.iso}-${index}`}
                          type="button"
                          onClick={() => {
                            setSelectedDate(d.iso);
                            setIsCalendarOpen(false);
                          }}
                          className={`h-7 rounded-[9px] flex flex-col items-center justify-center relative text-[11px] transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-gradient-to-br from-[#FF0066] to-[#E6005C] text-white font-black shadow-md scale-105'
                              : isToday
                              ? 'border border-[#FF0066] text-[#FF0066] font-bold bg-pink-50/70 hover:bg-pink-100/70'
                              : d.isCurrentMonth
                              ? 'text-slate-700 hover:bg-pink-50/70 font-medium'
                              : 'text-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span className="leading-none">{d.day}</span>
                          {/* Dot indicator for dates with sales */}
                          {hasSales && (
                            <span
                              className={`w-1 h-1 rounded-full mt-0.5 ${
                                isSelected ? 'bg-white' : 'bg-[#FF0066]'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Footer date info */}
                  <div className="pt-1 flex items-center justify-between text-[10px] text-slate-500 border-t border-pink-50">
                    <span>
                      Selected:{' '}
                      <strong className="text-[#FF0066]">
                        {selectedDate ? formatISOToDisplay(selectedDate) : 'All Dates'}
                      </strong>
                    </span>
                    {selectedDate && (
                      <button
                        type="button"
                        onClick={() => setSelectedDate(todayISO)}
                        className="text-[#FF0066] hover:underline font-bold cursor-pointer"
                      >
                        Reset to Today
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* STATUS FILTER BUTTON */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsFilterDropdownOpen((prev) => !prev);
                setIsCalendarOpen(false);
              }}
              style={{ width: '32px', height: '32px' }}
              className={`rounded-[11px] backdrop-blur-md border shadow-[0_2px_8px_rgba(255,45,117,0.12)] flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                statusFilter !== 'All'
                  ? 'bg-[#FF2D75] text-white border-[#FF2D75] shadow-[0_3px_10px_rgba(255,45,117,0.35)]'
                  : 'bg-white/90 border-pink-100 text-slate-700 hover:text-[#FF2D75] hover:bg-white active:scale-95'
              }`}
              title="Filter by Status"
            >
              <Filter className="w-3.5 h-3.5" />
            </button>

            {/* Filter Dropdown Popover */}
            {isFilterDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsFilterDropdownOpen(false)}
                />
                <div className="absolute right-0 top-9 w-40 rounded-[16px] bg-white/95 backdrop-blur-2xl border border-white/90 shadow-[0_8px_25px_rgba(255,182,193,0.35),0_2px_10px_rgba(0,0,0,0.06)] p-1.5 z-50 flex flex-col space-y-0.5 animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-2.5 py-1 text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Payment Status
                  </div>
                  {(['All', 'Completed', 'Pending', 'Returned'] as const).map((status) => {
                    const isSelected = statusFilter === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => {
                          setStatusFilter(status);
                          setIsFilterDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[10px] text-[11px] font-semibold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#FF2D75]/10 text-[#FF2D75] font-bold'
                            : 'text-slate-700 hover:bg-pink-50/60'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              status === 'All'
                                ? 'bg-slate-500'
                                : status === 'Completed'
                                ? 'bg-emerald-500'
                                : status === 'Returned'
                                ? 'bg-rose-500'
                                : 'bg-amber-500'
                            }`}
                          />
                          <span>{status === 'Returned' ? 'Returned / Exch.' : status}</span>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#FF2D75]" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. ACTIVE DATE FILTER BAR WITH PREV/NEXT DAY JUMP         */}
      {/* ========================================================= */}
      <div className="w-full h-[45.8px] flex items-center justify-between px-2.5 py-1.5 rounded-[16px] bg-white/45 backdrop-blur-xl border border-white/70 shadow-[0_2px_10px_rgba(255,182,193,0.18)]">
        {/* Left: Date Display & Summary */}
        <div className="flex items-center gap-1.5 min-w-0">
          <CalendarIcon className="w-3.5 h-3.5 text-[#FF0066] shrink-0 stroke-[2.2]" />
          <div className="flex items-center gap-1 text-[11px] truncate">
            <span className="font-bold text-[#0D1527] truncate">
              {selectedDate ? (
                isTodaySelected ? (
                  <>
                    <span className="text-[#FF0066] font-black">Today</span>
                    <span className="text-slate-400 font-normal ml-1">({formatISOToDisplay(selectedDate)})</span>
                  </>
                ) : (
                  formatISOToDisplay(selectedDate)
                )
              ) : (
                <span className="text-[#0D1527] font-bold">All Dates</span>
              )}
            </span>
            <span className="text-[10px] font-medium text-slate-500 shrink-0 ml-1">
              • {filteredItems.length} {filteredItems.length === 1 ? 'sale' : 'sales'}
            </span>
            {(grossFilteredAmount > 0 || totalReturnsDeduction > 0) && (
              <span
                className={`text-[10px] font-bold shrink-0 ml-0.5 ${
                  totalFilteredAmount < 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
                title={
                  totalReturnsDeduction > 0
                    ? `Gross ₹${grossFilteredAmount.toLocaleString('en-IN')} − Returns ₹${totalReturnsDeduction.toLocaleString('en-IN')}`
                    : undefined
                }
              >
                ({totalFilteredAmount < 0 ? '−' : ''}₹{Math.abs(totalFilteredAmount).toLocaleString('en-IN')})
              </span>
            )}
          </div>
        </div>

        {/* Right: Quick Day Navigation */}
        <div className="flex items-center gap-0.5 shrink-0">
          {selectedDate && (
            <button
              type="button"
              onClick={() => handleShiftDay(-1)}
              title="Previous Day"
              className="w-6 h-6 rounded-lg bg-white/60 hover:bg-white flex items-center justify-center text-slate-600 hover:text-[#FF0066] transition-all cursor-pointer active:scale-90"
            >
              <ChevronLeft className="w-3.5 h-[17.99px]" />
            </button>
          )}

          {!isTodaySelected && selectedDate && (
            <button
              type="button"
              onClick={() => {
                setSelectedDate(todayISO);
                setCalendarMonth(new Date());
              }}
              className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-[#FF0066] text-white hover:bg-[#E6005C] transition-all cursor-pointer ml-0.5 mr-0.5"
            >
              Today
            </button>
          )}

          {selectedDate && (
            <button
              type="button"
              onClick={() => handleShiftDay(1)}
              title="Next Day"
              className="w-6 h-6 rounded-lg bg-white/60 hover:bg-white flex items-center justify-center text-slate-600 hover:text-[#FF0066] transition-all cursor-pointer active:scale-90"
            >
              <ChevronRight className="w-3.5 h-[17.99px]" />
            </button>
          )}

          {selectedDate ? (
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              title="Show all dates"
              className="ml-1 px-1.5 py-0.5 rounded-md text-[9px] font-medium text-slate-500 hover:text-slate-800 bg-white/50 hover:bg-white transition-all cursor-pointer"
            >
              All
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSelectedDate(todayISO)}
              title="Filter by Today"
              className="ml-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold text-white bg-[#FF0066] hover:bg-[#E6005C] transition-all cursor-pointer"
            >
              Today
            </button>
          )}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2B. DAILY RETURNS / EXCHANGES DEDUCTIONS BANNER           */}
      {/* ========================================================= */}
      {filteredReturns.length > 0 && (
        <div className="w-full rounded-[16px] bg-rose-50/85 border border-rose-200/80 px-3 py-2.5 space-y-2 shadow-[0_2px_10px_rgba(225,29,72,0.08)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <RotateCcw className="w-3.5 h-3.5 text-[#E11D48] shrink-0 stroke-[2.3]" />
              <span className="text-[10.5px] font-black text-rose-900 uppercase tracking-tight truncate">
                Returns Deducted ({filteredReturns.length})
              </span>
            </div>
            <span className="text-[11px] font-mono font-black text-[#E11D48] shrink-0">
              −₹{totalReturnsDeduction.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
            {filteredReturns.map((ret) => {
              const itemsText = (ret.returnedItems || [])
                .map((it) => `${it.model}${it.quantity > 1 ? ` ×${it.quantity}` : ''}`)
                .join(', ');
              const isExch = ret.returnType === 'Exchange' || ret.status === 'Exchanged';
              return (
                <div
                  key={ret.id || ret.returnId}
                  className="bg-white/90 rounded-[11px] px-2.5 py-1.5 border border-rose-100 flex items-center justify-between gap-2 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-black text-slate-800">
                        #{ret.originalInvoiceNo}
                      </span>
                      <span
                        className={`text-[8.5px] font-extrabold px-1.5 py-0.5 rounded-full ${
                          isExch
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {isExch ? 'Exchanged' : ret.returnType === 'Partial' ? 'Partial Return' : 'Returned'}
                      </span>
                      {ret.stockDisposition === 'defective' ? (
                        <span className="inline-flex items-center gap-0.5 text-[8.5px] font-bold text-amber-700">
                          Defective Bin ({ret.defectiveBinQty || 1})
                        </span>
                      ) : ret.stockRestored ? (
                        <span className="inline-flex items-center gap-0.5 text-[8.5px] font-bold text-emerald-700">
                          <PackagePlus className="w-2.5 h-2.5" />+{ret.restoredStockQty || 1} Stock
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[10px] font-semibold text-slate-600 truncate mt-0.5">
                      {itemsText || ret.customerName} • {ret.returnReason}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[11px] font-mono font-black text-[#E11D48]">
                      −₹{(Number(ret.refundAmount) || 0).toLocaleString('en-IN')}
                    </span>
                    <p className="text-[8.5px] font-semibold text-slate-400">
                      {ret.refundMethod}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 3. SALES TRANSACTION CARDS (380x125px TICKET LAYOUT)      */}
      {/* ========================================================= */}
      <div className="flex-1 flex flex-col items-center justify-start gap-2.5 min-h-[220px] -mx-[6px]">
        {filteredItems.length === 0 ? (
          <div className="py-10 text-center flex flex-col items-center justify-center space-y-2">
            <span className="text-[12px] font-bold text-slate-700">No sales transactions found</span>
            <span className="text-[9.5px] text-slate-400">
              {selectedDate
                ? `No sales recorded for ${isTodaySelected ? 'today' : formatISOToDisplay(selectedDate)}`
                : 'No sales match your search or filter'}
            </span>
            {selectedDate !== todayISO && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(todayISO);
                  setCalendarMonth(new Date());
                  setSearchQuery('');
                  setStatusFilter('All');
                }}
                className="mt-2 px-3 py-1 rounded-full bg-[#FF2D75] text-white text-[10px] font-bold shadow-sm hover:bg-[#E6005C] active:scale-95 transition-all cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Back to Today's Sales
              </button>
            )}
          </div>
        ) : (
          filteredItems.map((item, idx) => (
            <SalesTicketCard
              key={`${item.id || 'sale'}-${idx}`}
              item={item}
              onClick={() => onItemClick?.(item)}
              onOptionsTrigger={(targetItem) =>
                setActiveOptionsMenu((prev) => (prev?.id === targetItem.id ? null : targetItem))
              }
            />
          ))
        )}
      </div>

      {/* View All Footer link */}
      {onViewAllClick && (
        <div className="pt-2 border-t border-pink-100/50 flex items-center justify-end">
          <button
            type="button"
            onClick={onViewAllClick}
            className="flex items-center gap-[3px] px-3 py-1 rounded-full bg-white/70 backdrop-blur-md border border-white/90 shadow-[0_2px_8px_rgba(255,175,195,0.2)] text-[#FF2D55] text-[10.5px] font-bold hover:bg-white active:scale-95 transition-all cursor-pointer"
          >
            <span>View All Sales Reports</span>
            <ChevronRight className="w-3 h-3 text-[#FF2D55]" />
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* 3-DOT OPTIONS POPUP MENU FOR SALES (Edit / Delete)        */}
      {/* ========================================================= */}
      <AnimatePresence>
        {activeOptionsMenu && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Background overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setActiveOptionsMenu(null)}
              className="fixed inset-0 z-40 bg-pink-950/15 backdrop-blur-[2.5px] cursor-pointer"
            />

            {/* Popup Menu Card */}
            <motion.div
              id={`sale-options-popup-${activeOptionsMenu.id}`}
              initial={{ opacity: 0, scale: 0.88, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.88, y: 16 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              style={{
                transformOrigin: 'center center',
                willChange: 'transform, opacity',
              }}
              className="relative w-[215px] bg-white/95 backdrop-blur-md border border-white/90 rounded-[22px] shadow-[0_16px_40px_rgba(255,160,190,0.35),0_8px_20px_rgba(0,0,0,0.05),inset_0_1.5px_2px_rgba(255,255,255,0.95)] p-1.5 flex flex-col z-50 overflow-hidden select-none"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Glass specular top highlight */}
              <div className="absolute top-0 left-0 right-0 h-1/4 bg-gradient-to-b from-white/80 to-transparent rounded-t-[22px] pointer-events-none" />

              {/* Sale Header Info */}
              <div className="px-2 py-1 flex items-center justify-between border-b border-slate-100/90 mb-0.5">
                <span className="font-chuck-noon text-[11px] font-bold text-slate-800 tracking-tight truncate max-w-[110px]">
                  {activeOptionsMenu.orderId || activeOptionsMenu.id}
                </span>
                <span className="text-[10px] font-bold text-[#FF2D55] bg-[#FFE8F0] border border-[#FFD0DE] px-1.5 py-0.5 rounded-md truncate">
                  {activeOptionsMenu.amount}
                </span>
              </div>

              {/* 0. RETURN / EXCHANGE ITEM */}
              {onReturnSale && (() => {
                const rawSt = String(activeOptionsMenu.rawTxn?.returnStatus || activeOptionsMenu.rawTxn?.status || '').toLowerCase();
                const isFullyDone =
                  rawSt === 'returned' ||
                  rawSt === 'exchanged' ||
                  (Number(activeOptionsMenu.rawTxn?.price || 0) > 0 &&
                    Number(activeOptionsMenu.rawTxn?.returnedAmount || 0) >= Number(activeOptionsMenu.rawTxn?.price || 0));
                return (
                  <>
                    <button
                      type="button"
                      id="sale-menu-return"
                      disabled={isFullyDone}
                      onClick={(e) => {
                        e.stopPropagation();
                        const item = activeOptionsMenu;
                        setActiveOptionsMenu(null);
                        if (item && !isFullyDone) {
                          onReturnSale(item);
                        }
                      }}
                      className="w-full h-[36px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-amber-50/80 active:bg-amber-100/80 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-[26px] h-[26px] rounded-[8px] bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                          <ArrowRightLeft className="w-3.5 h-3.5 stroke-[2.2]" />
                        </div>
                        <span className="text-[12px] font-bold tracking-tight text-amber-900">
                          {isFullyDone ? 'Already Returned' : 'Return / Exchange'}
                        </span>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-amber-400 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                    <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />
                  </>
                );
              })()}

              {/* 1. EDIT ITEM */}
              <button
                type="button"
                id="sale-menu-edit"
                onClick={(e) => {
                  e.stopPropagation();
                  const item = activeOptionsMenu;
                  setActiveOptionsMenu(null);
                  if (onEditSale && item) {
                    onEditSale(item);
                  }
                }}
                className="w-full h-[36px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-white/80 active:bg-white/90 active:scale-[0.98]"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-[26px] h-[26px] rounded-[8px] bg-[#E5F3FF] text-[#0088FF] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <Pencil className="w-3.5 h-3.5 stroke-[2.2]" />
                  </div>
                  <span className="text-[12px] font-bold tracking-tight text-[#0F172A]">
                    Edit Sale
                  </span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </button>

              {/* Divider */}
              <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />

              {/* 2. DELETE ITEM */}
              <button
                type="button"
                id="sale-menu-delete"
                onClick={(e) => {
                  e.stopPropagation();
                  const item = activeOptionsMenu;
                  setActiveOptionsMenu(null);
                  if (item) {
                    setDeleteConfirmItem(item);
                  }
                }}
                className="w-full h-[36px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-rose-50/80 active:bg-rose-100/80 active:scale-[0.98]"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-[26px] h-[26px] rounded-[8px] bg-[#FFE8EC] text-[#FF2D55] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <Trash2 className="w-3.5 h-3.5 stroke-[2.2]" />
                  </div>
                  <span className="text-[12px] font-bold tracking-tight text-[#FF2D55]">
                    Delete Sale
                  </span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-rose-300 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* DELETE CONFIRMATION MODAL                                 */}
      {/* ========================================================= */}
      <AnimatePresence>
        {deleteConfirmItem && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteConfirmItem(null)}
              className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 12 }}
              className="relative z-50 w-[300px] bg-white rounded-[24px] p-5 shadow-2xl border border-rose-100 text-center select-none"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 rounded-full bg-rose-100 text-[#FF2D55] flex items-center justify-center mx-auto mb-3 shadow-inner">
                <Trash2 size={22} strokeWidth={2.4} />
              </div>
              <h3 className="text-[15px] font-black text-slate-900 mb-1">Delete Sale Invoice?</h3>
              <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                Are you sure you want to delete invoice <span className="font-chuck-noon font-bold text-slate-800">{deleteConfirmItem.orderId || deleteConfirmItem.id}</span> ({deleteConfirmItem.name})?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmItem(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const item = deleteConfirmItem;
                    setDeleteConfirmItem(null);
                    if (onDeleteSale && item) {
                      onDeleteSale(item);
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[#FF2D55] text-white text-xs font-bold hover:bg-[#E6005C] active:scale-95 transition-all shadow-md shadow-pink-500/25 cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

