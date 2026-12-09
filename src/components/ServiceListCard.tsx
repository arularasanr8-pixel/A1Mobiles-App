import React, { useState, useMemo, useCallback, useDeferredValue, useEffect } from 'react';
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
  Activity,
  Trash2,
  Clock,
  Wrench,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Inbox,
  PackageCheck,
  ChevronDown,
  Phone,
  Scan,
  Barcode as BarcodeIcon,
} from 'lucide-react';
import { ServiceCard, normalizeServiceStatus, type ServiceStatusType } from './ServiceCard';
import {
  RepairResult,
  REPAIR_RESULTS,
  validateStatusAndRepairResult,
  normalizeRepairResult,
  getServiceReceivedDate,
  type ServiceLifecycleStatus,
} from '../utils/serviceLifecycle';

export { ServiceCard, normalizeServiceStatus };
export type { ServiceStatusType };

export interface ServiceListItem {
  id: string;
  serviceId: string;
  customerName: string;
  phone?: string;
  brand?: string;
  deviceModel?: string;
  title?: string;
  complaint?: string;
  imei?: string;
  dateDay?: string;
  dateTime?: string;
  scheduleTime?: string;
  technicianName?: string;
  status: ServiceStatusType | string;
  repairResult?: string;
  remarks?: string;
  amount?: number;
  price?: number;
  image?: string;
  priority?: 'High' | 'Medium' | 'Low' | string;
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

const DEFAULT_SERVICE_LIST: ServiceListItem[] = [];

// Helper to extract ISO date YYYY-MM-DD from any item (Strictly prioritizes user-selected received date)
function extractItemISODate(item: ServiceListItem): string {
  if (item.rawTxn) {
    const t = item.rawTxn;
    // 1. Explicit receivedDate string in YYYY-MM-DD format
    if (typeof t.receivedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.receivedDate.trim())) {
      return t.receivedDate.trim();
    }
    // 2. Centralized getServiceReceivedDate
    const parsedDate = getServiceReceivedDate(t);
    if (parsedDate && !isNaN(parsedDate.getTime())) {
      return formatLocalDateToISO(parsedDate);
    }
    // 3. Date string starting with YYYY-MM-DD or DD/MM/YYYY
    if (typeof t.date === 'string') {
      const match = t.date.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (match) {
        return match[0];
      }
      const dmy = t.date.trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
      if (dmy) {
        return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
      }
      const cleaned = t.date.split('•')[0].trim();
      const d = new Date(cleaned);
      if (!isNaN(d.getTime())) return formatLocalDateToISO(d);
    }
    // 4. Fallback to createdAt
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
  }

  if (item.dateDay) {
    const str = item.dateDay.trim();
    if (str.toLowerCase() === 'today') {
      return getRelativeISODate(0);
    }
    if (str.toLowerCase() === 'yesterday') {
      return getRelativeISODate(-1);
    }
    const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) return formatLocalDateToISO(d);
  }

  return '';
}

// Format ISO YYYY-MM-DD to readable "10 Sep 2026"
function formatISOToDisplay(isoStr: string): string {
  try {
    const [y, m, d] = isoStr.split('-').map(Number);
    if (!y || !m || !d) return isoStr;
    const dateObj = new Date(y, m - 1, d);
    return dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return isoStr;
  }
}

interface ServiceListItemRowProps {
  item: ServiceListItem;
  isMenuOpen: boolean;
  onItemClick?: (item: ServiceListItem) => void;
  onOptionsToggle: (item: ServiceListItem) => void;
  onEdit?: (item: ServiceListItem) => void;
  onStatusChange?: (serviceId: string, newStatus: string) => void;
  onOpenStatusModal?: (item: ServiceListItem) => void;
  onDeleteRequest: (item: ServiceListItem) => void;
  onCloseMenu: () => void;
  onBarcodeClick?: (serviceId: string) => void;
}

const ServiceListItemRow = React.memo<ServiceListItemRowProps>(({
  item,
  isMenuOpen,
  onItemClick,
  onOptionsToggle,
  onEdit,
  onStatusChange,
  onOpenStatusModal,
  onDeleteRequest,
  onCloseMenu,
  onBarcodeClick,
}) => {
  const handleClick = useCallback(() => onItemClick?.(item), [onItemClick, item]);
  const handleOptionsClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    onOptionsToggle(item);
  }, [onOptionsToggle, item]);
  const handleEdit = useCallback(() => onEdit?.(item), [onEdit, item]);
  const handleStatusChange = useCallback((newStatus: string) => {
    onStatusChange?.(item.serviceId || item.id, newStatus);
  }, [onStatusChange, item]);
  const handleStatusClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    onOpenStatusModal?.(item);
  }, [onOpenStatusModal, item]);
  const handleDelete = useCallback(() => onDeleteRequest(item), [onDeleteRequest, item]);

  const amountVal = item.amount ?? item.price ?? 0;
  const complaintText = item.complaint || item.title || 'Screen cracked. Touch not working.';
  const deviceName = item.deviceModel || item.brand || item.title || 'Samsung A55 5G';
  const techName = item.technicianName || 'Vignesh';

  return (
    <ServiceCard
      serviceId={item.serviceId || item.id}
      customerName={item.customerName || 'Arun Kumar'}
      customerPhone={item.phone || '98765 43210'}
      deviceModel={deviceName}
      complaint={complaintText}
      serviceDate={item.dateDay || formatISOToDisplay(extractItemISODate(item))}
      serviceTime={item.dateTime || '11:20 AM'}
      technicianName={techName}
      status={item.status || 'Checking'}
      repairResult={item.repairResult}
      amount={amountVal}
      onClick={handleClick}
      onOptionsClick={handleOptionsClick}
      isOptionsOpen={isMenuOpen}
      onEdit={handleEdit}
      onStatusChange={handleStatusChange}
      onStatusClick={handleStatusClick}
      onDelete={handleDelete}
      onCloseMenu={onCloseMenu}
      onBarcodeClick={onBarcodeClick}
    />
  );
});

interface ServiceListCardProps {
  items?: ServiceListItem[];
  onItemClick?: (item: ServiceListItem) => void;
  onFilterClick?: () => void;
  selectedStatusFilter?: string;
  onStatusFilterChange?: (status: string) => void;
  onEdit?: (item: ServiceListItem) => void;
  onStatusChange?: (serviceId: string, newStatus: string, repairResult?: string, remarks?: string, technician?: string) => void;
  onDelete?: (serviceId: string) => void;
  onScanService?: () => void;
  onBarcodeClick?: (serviceId: string) => void;
}

export const ServiceListCard: React.FC<ServiceListCardProps> = ({
  items = [],
  onItemClick,
  onFilterClick,
  selectedStatusFilter,
  onStatusFilterChange,
  onEdit,
  onStatusChange,
  onDelete,
  onScanService,
  onBarcodeClick,
}) => {
  const actualItems = items;

  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [internalStatusFilter, setInternalStatusFilter] = useState<string>('All');
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);

  // Options popup states
  const [activeOptionsMenu, setActiveOptionsMenu] = useState<ServiceListItem | null>(null);
  const [isStatusSubmenuOpen, setIsStatusSubmenuOpen] = useState(false);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<ServiceListItem | null>(null);

  // Change Status modal states
  const [statusModalItem, setStatusModalItem] = useState<ServiceListItem | null>(null);
  const [modalNewStatus, setModalNewStatus] = useState<string>('Received');
  const [modalRepairResult, setModalRepairResult] = useState<RepairResult>('Not Decided Yet');
  const [modalRemarks, setModalRemarks] = useState<string>('');
  const [modalTechnician, setModalTechnician] = useState<string>('Arul');
  const [modalError, setModalError] = useState<string | null>(null);

  // Delivery confirmation modal state
  const [deliveryConfirmData, setDeliveryConfirmData] = useState<{
    item: ServiceListItem;
    newStatus: string;
    repairResult: RepairResult;
    remarks: string;
    technician: string;
  } | null>(null);

  // Live Today ISO representation for "Set Today" button and calendar reference
  const todayISO = useMemo(() => getRelativeISODate(0), []);

  // Default to today's date (current date) so by default today's service entries are shown
  const [selectedDate, setSelectedDate] = useState<string | null>(() => getRelativeISODate(0));
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  // Calendar month navigation state
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date());

  const activeStatusFilter = selectedStatusFilter || internalStatusFilter;

  const handleSelectStatusFilter = (status: string) => {
    if (onStatusFilterChange) {
      onStatusFilterChange(status);
    } else {
      setInternalStatusFilter(status);
    }
    setIsFilterDropdownOpen(false);
  };

  // Set of dates that have services to show dot indicators in the calendar
  const serviceDatesSet = useMemo(() => {
    const dates = new Set<string>();
    actualItems.forEach((item) => {
      const iso = extractItemISODate(item);
      if (iso) dates.add(iso);
    });
    return dates;
  }, [actualItems]);

  // Filter items across Date, Search Query (deferred for 0ms typing lag), and Status
  const filteredItems = useMemo(() => {
    return actualItems.filter((item) => {
      // 1. Date Filter: If selectedDate is set, item must match that date
      if (selectedDate) {
        const itemISO = extractItemISODate(item);
        if (itemISO !== selectedDate) {
          return false;
        }
      }

      // 2. Status Filter
      if (activeStatusFilter !== 'All') {
        const normStatus = normalizeServiceStatus(item.status);
        if (normStatus.toLowerCase() !== activeStatusFilter.toLowerCase()) {
          return false;
        }
      }

      // 3. Search Query (deferred)
      if (!deferredSearch.trim()) return true;
      const q = deferredSearch.toLowerCase().trim();
      return (
        (item.serviceId && item.serviceId.toLowerCase().includes(q)) ||
        (item.customerName && item.customerName.toLowerCase().includes(q)) ||
        (item.phone && item.phone.toLowerCase().includes(q)) ||
        (item.brand && item.brand.toLowerCase().includes(q)) ||
        (item.deviceModel && item.deviceModel.toLowerCase().includes(q)) ||
        (item.title && item.title.toLowerCase().includes(q)) ||
        (item.imei && item.imei.toLowerCase().includes(q)) ||
        (item.complaint && item.complaint.toLowerCase().includes(q)) ||
        (item.technicianName && item.technicianName.toLowerCase().includes(q)) ||
        (item.status && item.status.toLowerCase().includes(q))
      );
    });
  }, [actualItems, selectedDate, deferredSearch, activeStatusFilter]);

  // Progressive limit for large lists to guarantee locked 60fps scrolling
  const [visibleLimit, setVisibleLimit] = useState(30);

  useEffect(() => {
    setVisibleLimit(30);
  }, [selectedDate, deferredSearch, activeStatusFilter]);

  const displayedItems = useMemo(() => {
    return filteredItems.slice(0, visibleLimit);
  }, [filteredItems, visibleLimit]);

  const handleOptionsToggle = useCallback((item: ServiceListItem) => {
    setActiveOptionsMenu((prev) => (prev?.id === item.id ? null : item));
    setIsStatusSubmenuOpen(false);
  }, []);

  const handleDeleteRequest = useCallback((item: ServiceListItem) => {
    setActiveOptionsMenu(null);
    setDeleteConfirmItem(item);
  }, []);

  const handleCloseMenu = useCallback(() => {
    setActiveOptionsMenu(null);
  }, []);

  const handleOpenStatusModal = useCallback((item: ServiceListItem) => {
    const normSt = normalizeServiceStatus(item.status);
    const normRes = normalizeRepairResult(item.repairResult);
    setStatusModalItem(item);
    setModalNewStatus(normSt);
    setModalRepairResult(normRes);
    setModalRemarks(item.remarks || '');
    setModalTechnician(item.technicianName || 'Arul');
    setModalError(null);
  }, []);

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

  const filterOptions: Array<{ label: string; value: string; color: string }> = [
    { label: 'All', value: 'All', color: 'bg-slate-500' },
    { label: 'Received', value: 'Received', color: 'bg-sky-500' },
    { label: 'Checking', value: 'Checking', color: 'bg-amber-500' },
    { label: 'Repairing', value: 'Repairing', color: 'bg-blue-600' },
    { label: 'Ready', value: 'Ready', color: 'bg-emerald-600' },
    { label: 'Return', value: 'Return', color: 'bg-rose-600' },
    { label: 'Failed', value: 'Failed', color: 'bg-red-600' },
    { label: 'Delivered', value: 'Delivered', color: 'bg-purple-600' },
  ];

  const isTodaySelected = selectedDate === todayISO;

  return (
    <div
      id="service-list-section"
      className="w-full max-w-[400px] mx-auto flex flex-col select-none space-y-2.5"
    >
      {/* ========================================================= */}
      {/* 1. TOP HEADER WITH SEARCH, CALENDAR & FILTER              */}
      {/* ========================================================= */}
      <div 
        className="flex items-center justify-between gap-1.5 w-full mx-auto relative"
      >
        {/* Left: Pink Rounded Square Icon + "SERVICE LIST" Title */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            style={{ width: '34px', height: '34px' }}
            className="rounded-[11px] bg-white/90 backdrop-blur-md border border-pink-100 shadow-[0_3px_10px_rgba(255,45,117,0.15)] flex items-center justify-center shrink-0"
          >
            {/* Checklist / Clipboard Icon */}
            <svg
              className="w-[18px] h-[18px] text-[#FF2D75]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
              <path d="m9 16 2 2 4-4" />
            </svg>
          </div>

          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className="text-[13px] font-black text-[#0F172A] tracking-tight leading-tight uppercase whitespace-nowrap">
              SERVICE LIST
            </h3>
            {selectedDate && (
              <span className="px-1.5 py-0.5 rounded-[5px] bg-[#FFEAF0] text-[#FF0066] text-[8px] font-black uppercase tracking-tight shrink-0">
                {isTodaySelected ? 'Today' : selectedDate}
              </span>
            )}
          </div>
        </div>

        {/* Right: Search Box + Calendar Button + Filter Button */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end pl-1 relative">
          {/* Search Box */}
          <div className="relative flex-1 max-w-[115px]">
            <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
              <Search className="w-3 h-3 text-slate-400" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="ml-[-10px] pl-[25px] w-[120px] h-[32.054px] pr-4 py-1.5 rounded-[11px] bg-white/80 backdrop-blur-md border border-white/95 text-[9.5px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#FF2D75] shadow-[0_2px_6px_rgba(0,0,0,0.03)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-1.5 flex items-center text-slate-400 hover:text-slate-600"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* SCAN SERVICE QUICK BUTTON (Section 2) */}
          {onScanService && (
            <button
              type="button"
              onClick={onScanService}
              style={{ width: '32px', height: '32px' }}
              className="rounded-[11px] bg-gradient-to-r from-[#FF2D55] to-[#E6005C] hover:from-[#E6005C] hover:to-[#CC0052] text-white shadow-[0_3px_10px_rgba(255,45,85,0.32)] flex items-center justify-center transition-all cursor-pointer shrink-0 active:scale-95"
              title="Scan Service Barcode"
            >
              <Scan className="w-3.5 h-3.5 stroke-[2.4]" />
            </button>
          )}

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
              title="Select Service Date"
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
                      Service Date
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
                      const hasServices = serviceDatesSet.has(d.iso);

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
                          {/* Dot indicator for dates with services */}
                          {hasServices && (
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
                        className="text-[#FF0066] hover:underline font-bold"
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
                if (onFilterClick) {
                  onFilterClick();
                }
                setIsFilterDropdownOpen((prev) => !prev);
                setIsCalendarOpen(false);
              }}
              style={{ width: '32px', height: '32px' }}
              className={`rounded-[11px] backdrop-blur-md border shadow-[0_2px_8px_rgba(255,45,117,0.12)] flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                activeStatusFilter !== 'All'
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
                <div className="absolute right-0 top-9 w-44 rounded-[16px] bg-white/95 backdrop-blur-2xl border border-white/90 shadow-[0_8px_25px_rgba(255,182,193,0.35),0_2px_10px_rgba(0,0,0,0.06)] p-1.5 z-50 flex flex-col space-y-0.5 animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-2.5 py-1 text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Filter by Status
                  </div>
                  {filterOptions.map((opt) => {
                    const isSelected = activeStatusFilter.toLowerCase() === opt.value.toLowerCase();
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleSelectStatusFilter(opt.value)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[10px] text-[11px] font-semibold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#FF2D75]/10 text-[#FF2D75] font-bold'
                            : 'text-slate-700 hover:bg-pink-50/60'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${opt.color}`} />
                          <span>{opt.label}</span>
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
      <div 
        className="w-full h-[43.8px] mx-auto flex items-center justify-between px-2.5 py-1.5 rounded-[16px] bg-white/45 backdrop-blur-xl border border-white/70 shadow-[0_2px_10px_rgba(255,182,193,0.18)]"
      >
        {/* Left: Date Display & Indicator */}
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
              • {filteredItems.length} {filteredItems.length === 1 ? 'job' : 'jobs'}
            </span>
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
              <ChevronLeft className="w-[15.9915px] h-[15.9915px]" />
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
              <ChevronRight className="w-[15.9915px] h-[15.9915px]" />
            </button>
          )}

          {selectedDate ? (
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              title="Show all dates"
              className="ml-1 w-[24.2869px] h-[21.4858px] px-1.5 py-0.5 rounded-md text-[9px] font-medium text-slate-500 hover:text-slate-800 bg-white/50 hover:bg-white transition-all cursor-pointer"
            >
              All
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSelectedDate(todayISO)}
              className="px-2 py-0.5 rounded-md text-[9.5px] font-bold bg-[#FF0066] text-white hover:bg-[#E6005C] transition-all cursor-pointer"
            >
              Set Today
            </button>
          )}
        </div>
      </div>

      {/* Active Filter Pill indicator if status filtered */}
      {activeStatusFilter !== 'All' && (
        <div className="flex items-center justify-between px-1 py-0.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-slate-500 font-medium">Status:</span>
            <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-[#FF2D75]/15 text-[#FF2D75] border border-[#FF2D75]/25 flex items-center gap-1">
              {activeStatusFilter}
              <button
                type="button"
                onClick={() => handleSelectStatusFilter('All')}
                className="hover:opacity-75 cursor-pointer ml-0.5"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          </div>
          <span className="text-[9.5px] text-slate-400 font-medium">
            {filteredItems.length} {filteredItems.length === 1 ? 'service' : 'services'}
          </span>
        </div>
      )}

      {/* ========================================================= */}
      {/* 3. SERVICE LIST ITEMS (CARD LIST)                         */}
      {/* ========================================================= */}
      <div className="flex flex-col space-y-2.5 w-full">
        {filteredItems.length === 0 ? (
          <div
            style={{
              width: '100%',
              maxWidth: '400px',
              minHeight: '120px',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
            }}
            className="rounded-[22px] p-5 bg-white/40 backdrop-blur-xl border border-white/75 shadow-[0_4px_18px_rgba(255,182,193,0.18)] flex flex-col items-center justify-center text-center mx-auto"
          >
            <div className="w-9 h-9 rounded-full bg-pink-50 flex items-center justify-center text-[#FF0066] mb-2 border border-pink-100">
              <CalendarIcon className="w-4 h-4" />
            </div>
            <span className="text-[12px] font-bold text-[#0F172A]">
              No service records on {selectedDate ? formatISOToDisplay(selectedDate) : 'this date'}
            </span>
            <span className="text-[9.5px] text-slate-500 mt-1">
              Tap &quot;All Dates&quot; or select another date from the calendar
            </span>
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="mt-2.5 px-3 py-1 rounded-full text-[10px] font-bold bg-[#FF0066] text-white hover:bg-[#E6005C] transition-all cursor-pointer shadow-sm"
            >
              View All Services
            </button>
          </div>
        ) : (
          <>
            {displayedItems.map((item, idx) => {
              const isMenuOpen =
                Boolean(activeOptionsMenu) &&
                (activeOptionsMenu?.id === item.id ||
                  (Boolean(activeOptionsMenu?.serviceId) &&
                    activeOptionsMenu?.serviceId === (item.serviceId || item.id)));

              return (
                <ServiceListItemRow
                  key={`${item.id || item.serviceId || 'srv'}-${idx}`}
                  item={item}
                  isMenuOpen={isMenuOpen}
                  onItemClick={onItemClick}
                  onOptionsToggle={handleOptionsToggle}
                  onEdit={onEdit}
                  onStatusChange={onStatusChange}
                  onOpenStatusModal={handleOpenStatusModal}
                  onDeleteRequest={handleDeleteRequest}
                  onCloseMenu={handleCloseMenu}
                  onBarcodeClick={onBarcodeClick}
                />
              );
            })}
            {filteredItems.length > visibleLimit && (
              <div className="flex justify-center py-2">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 30)}
                  className="px-4 py-2 rounded-full text-xs font-bold bg-white/80 hover:bg-white border border-pink-200 text-[#FF0066] shadow-sm active:scale-95 transition-all"
                >
                  Load More ({filteredItems.length - visibleLimit} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* ========================================================= */}
      {/* 4. BOTTOM COUNTER / SUMMARY                               */}
      {/* ========================================================= */}
      {filteredItems.length > 0 && (
        <div className="flex items-center justify-between pt-1 pb-1 px-1 w-full text-slate-500">
          <span className="text-[10px] text-slate-500 font-medium">
            Showing {filteredItems.length} of {actualItems.length} {actualItems.length === 1 ? 'service' : 'services'}
          </span>
          <span className="text-[10px] text-slate-400 font-medium">
            Live auto-filter
          </span>
        </div>
      )}

      {/* ========================================================= */}
      {/* 5. SERVICE OPTIONS POPUP (MATCHING AppBottomBar MORE POPUP)*/}
      {/* ========================================================= */}
      <AnimatePresence>
        {activeOptionsMenu && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Subtle background overlay matching AppBottomBar */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                setActiveOptionsMenu(null);
                setIsStatusSubmenuOpen(false);
              }}
              className="fixed inset-0 z-40 bg-pink-950/15 backdrop-blur-[2.5px] cursor-pointer"
            />

            {/* Expandable popup menu card matching AppBottomBar More Popup */}
            <motion.div
              id={`service-options-popup-${activeOptionsMenu.serviceId || activeOptionsMenu.id}`}
              initial={{ opacity: 0, scale: 0.88, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.88, y: 16 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              style={{
                transformOrigin: 'center center',
                willChange: 'transform, opacity',
              }}
              className="relative w-[215px] bg-white/95 backdrop-blur-md border border-white/90 rounded-[22px] shadow-[0_16px_40px_rgba(255,160,190,0.35),0_8px_20px_rgba(0,0,0,0.05),inset_0_1.5px_2px_rgba(255,255,255,0.95)] p-1.5 flex flex-col z-50 overflow-hidden gpu-accelerate select-none"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Glass specular top highlight */}
              <div className="absolute top-0 left-0 right-0 h-1/4 bg-gradient-to-b from-white/80 to-transparent rounded-t-[22px] pointer-events-none" />

              {/* Service Header Info */}
              <div className="px-2 py-1 flex items-center justify-between border-b border-slate-100/90 mb-0.5">
                <span className="font-chuck-noon text-[11px] font-bold text-slate-800 tracking-tight truncate max-w-[110px]">
                  {activeOptionsMenu.serviceId || activeOptionsMenu.id}
                </span>
                <span className="text-[9px] font-bold text-[#FF2D55] bg-[#FFE8F0] border border-[#FFD0DE] px-1.5 py-0.5 rounded-md truncate">
                  {normalizeServiceStatus(activeOptionsMenu.status)}
                </span>
              </div>

              {/* 1. CHANGE STATUS ITEM */}
              <button
                type="button"
                id="service-menu-status"
                onClick={(e) => {
                  e.stopPropagation();
                  const item = activeOptionsMenu;
                  setActiveOptionsMenu(null);
                  setIsStatusSubmenuOpen(false);
                  if (item) {
                    const normSt = normalizeServiceStatus(item.status);
                    const normRes = normalizeRepairResult(item.repairResult);
                    setStatusModalItem(item);
                    setModalNewStatus(normSt);
                    setModalRepairResult(normRes);
                    setModalRemarks(item.remarks || '');
                    setModalTechnician(item.technicianName || 'Arul');
                    setModalError(null);
                  }
                }}
                className="w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-white/80 active:bg-white/90 active:scale-[0.98]"
              >
                <div className="flex items-center gap-2.5">
                  {/* Orange squircle icon container */}
                  <div className="w-[26px] h-[26px] rounded-[8px] bg-[#FFF1E5] text-[#FF8A00] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <Activity className="w-3.5 h-3.5 stroke-[2.2]" />
                  </div>
                  <span className="text-[12px] font-bold tracking-tight text-[#0F172A]">
                    Change Status
                  </span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </button>

              {/* Reset to Ready (if currently Delivered or Return) */}
              {(normalizeServiceStatus(activeOptionsMenu.status) === 'Delivered' || normalizeServiceStatus(activeOptionsMenu.status) === 'Return') && (
                <>
                  <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />
                  <button
                    type="button"
                    id="service-menu-reset-ready"
                    onClick={(e) => {
                      e.stopPropagation();
                      const item = activeOptionsMenu;
                      setActiveOptionsMenu(null);
                      setIsStatusSubmenuOpen(false);
                      if (onStatusChange && item) {
                        onStatusChange(
                          item.serviceId || item.id,
                          'Ready',
                          'Repaired Successfully',
                          'Reset back to Ready',
                          item.technicianName || 'Staff'
                        );
                      }
                    }}
                    className="w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-emerald-50/80 active:bg-emerald-100/80 active:scale-[0.98]"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-[26px] h-[26px] rounded-[8px] bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                        <RotateCcw className="w-3.5 h-3.5 stroke-[2.2]" />
                      </div>
                      <span className="text-[12px] font-bold tracking-tight text-[#16A34A]">
                        Reset to Ready
                      </span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-emerald-400 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                </>
              )}

              {/* Divider */}
              <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />

              {/* 2. EDIT ITEM */}
              <button
                type="button"
                id="service-menu-edit"
                onClick={(e) => {
                  e.stopPropagation();
                  const item = activeOptionsMenu;
                  setActiveOptionsMenu(null);
                  setIsStatusSubmenuOpen(false);
                  if (onEdit && item) {
                    onEdit(item);
                  }
                }}
                className="w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-white/80 active:bg-white/90 active:scale-[0.98]"
              >
                <div className="flex items-center gap-2.5">
                  {/* Blue squircle icon container */}
                  <div className="w-[26px] h-[26px] rounded-[8px] bg-[#E5F3FF] text-[#0088FF] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <Pencil className="w-3.5 h-3.5 stroke-[2.2]" />
                  </div>
                  <span className="text-[12px] font-bold tracking-tight text-[#0F172A]">
                    Edit
                  </span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </button>

              {/* 3. CALL CUSTOMER (If phone exists) */}
              {activeOptionsMenu.phone && activeOptionsMenu.phone !== 'N/A' && (
                <>
                  <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />
                  <a
                    href={`tel:${activeOptionsMenu.phone}`}
                    onClick={() => {
                      setActiveOptionsMenu(null);
                      setIsStatusSubmenuOpen(false);
                    }}
                    className="w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-white/80 active:bg-white/90 active:scale-[0.98]"
                  >
                    <div className="flex items-center gap-2.5">
                      {/* Green squircle icon container */}
                      <div className="w-[26px] h-[26px] rounded-[8px] bg-[#D1FAE5] text-[#059669] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                        <Phone className="w-3.5 h-3.5 stroke-[2.2]" />
                      </div>
                      <span className="text-[12px] font-bold tracking-tight text-[#0F172A]">
                        Call
                      </span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                  </a>
                </>
              )}

              {/* Divider */}
              <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />

              {/* 4. DELETE ITEM */}
              <button
                type="button"
                id="service-menu-delete"
                onClick={(e) => {
                  e.stopPropagation();
                  const item = activeOptionsMenu;
                  setActiveOptionsMenu(null);
                  setIsStatusSubmenuOpen(false);
                  if (item) {
                    handleDeleteRequest(item);
                  }
                }}
                className="w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-rose-50/80 active:bg-rose-100/80 active:scale-[0.98]"
              >
                <div className="flex items-center gap-2.5">
                  {/* Pink/Rose squircle icon container */}
                  <div className="w-[26px] h-[26px] rounded-[8px] bg-[#FFE8EC] text-[#FF2D55] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <Trash2 className="w-3.5 h-3.5 stroke-[2.2]" />
                  </div>
                  <span className="text-[12px] font-bold tracking-tight text-[#FF2D55]">
                    Delete
                  </span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-rose-300 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* 6. DELETE CONFIRMATION MODAL                              */}
      {/* ========================================================= */}
      <AnimatePresence>
        {deleteConfirmItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setDeleteConfirmItem(null)}
              className="fixed inset-0 bg-black/40 backdrop-blur-xs cursor-pointer"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              style={{
                width: '100%',
                maxWidth: '300px',
                backdropFilter: 'blur(28px)',
                WebkitBackdropFilter: 'blur(28px)',
              }}
              className="relative z-50 bg-white/95 backdrop-blur-2xl border border-white/90 rounded-[24px] shadow-[0_20px_50px_rgba(225,29,72,0.3)] p-4 flex flex-col items-center text-center space-y-3 select-none"
            >
              <div className="w-11 h-11 rounded-full bg-rose-100 text-[#E11D48] flex items-center justify-center shadow-inner">
                <AlertTriangle className="w-6 h-6 stroke-[2.2]" />
              </div>

              <div className="flex flex-col space-y-1">
                <h4 className="text-[14px] font-extrabold text-[#0D1527]">
                  Delete Service Entry?
                </h4>
                <p className="text-[11px] text-slate-500 font-medium leading-relaxed px-1">
                  Are you sure you want to delete <span className="font-chuck-noon font-bold text-[#0D1527]">{deleteConfirmItem.serviceId || deleteConfirmItem.id}</span> ({deleteConfirmItem.customerName})? This data will be permanently removed.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 w-full pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmItem(null)}
                  className="h-9 rounded-[13px] bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11.5px] font-bold transition-all cursor-pointer active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const item = deleteConfirmItem;
                    setDeleteConfirmItem(null);
                    if (onDelete && item) {
                      onDelete(item.serviceId || item.id);
                    }
                  }}
                  className="h-9 rounded-[13px] bg-gradient-to-r from-[#E11D48] to-[#FF2D55] text-white text-[11.5px] font-bold shadow-[0_3px_10px_rgba(225,29,72,0.35)] hover:opacity-90 transition-all cursor-pointer active:scale-95"
                >
                  Yes, Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* 7. CHANGE STATUS LIQUID-GLASS BOTTOM SHEET / MODAL        */}
      {/* ========================================================= */}
      <AnimatePresence>
        {statusModalItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => {
                setStatusModalItem(null);
                setModalError(null);
              }}
              className="fixed inset-0 bg-pink-950/25 backdrop-blur-[2px] cursor-pointer"
            />

            <motion.div
              id="change-status-compact-popup"
              initial={{ opacity: 0, scale: 0.9, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 10 }}
              transition={{ type: 'spring', stiffness: 450, damping: 32 }}
              style={{
                width: '100%',
                maxWidth: '285px',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
              }}
              className="relative z-50 bg-white/95 backdrop-blur-xl border border-white/90 rounded-[20px] shadow-[0_16px_40px_rgba(255,140,175,0.35),0_6px_16px_rgba(0,0,0,0.08),inset_0_1px_1.5px_rgba(255,255,255,0.95)] p-3 max-h-[85vh] overflow-y-auto flex flex-col space-y-2 select-none"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-1.5 border-b border-pink-100/70">
                <div className="flex flex-col min-w-0">
                  <span className="text-[12.5px] font-black tracking-tight text-[#0D1527]">
                    Change Status
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="font-chuck-noon text-[9px] font-bold text-[#FF2D55] bg-pink-50 px-1.5 py-0.5 rounded-md border border-pink-100">
                      {statusModalItem.serviceId || statusModalItem.id}
                    </span>
                    <span className="text-[9px] text-slate-500 font-medium truncate">
                      Current: <strong className="text-slate-800">{normalizeServiceStatus(statusModalItem.status)}</strong>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setStatusModalItem(null);
                    setModalError(null);
                  }}
                  className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-all cursor-pointer shrink-0 ml-1"
                >
                  <X size={13} />
                </button>
              </div>

              {/* Error message banner */}
              {modalError && (
                <div className="p-1.5 rounded-[10px] bg-rose-50 border border-rose-200 flex items-center gap-1.5 text-[9.5px] font-bold text-rose-700 animate-in fade-in duration-150">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                  <span className="leading-tight">{modalError}</span>
                </div>
              )}

              {/* Section 1: New Status */}
              <div>
                <label className="text-[9.5px] font-black uppercase tracking-wider text-slate-500 mb-1 block">
                  New Status
                </label>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'Received', label: 'Received', bg: 'bg-[#E0F2FE]', text: 'text-[#0284C7]' },
                      { id: 'Checking', label: 'Checking', bg: 'bg-[#FFECC7]', text: 'text-[#C26100]' },
                      { id: 'Repairing', label: 'Repairing', bg: 'bg-[#EFF6FF]', text: 'text-[#1D4ED8]' },
                      { id: 'Ready', label: 'Ready', bg: 'bg-[#DCFCE7]', text: 'text-[#16A34A]' },
                      { id: 'Return', label: 'Return', bg: 'bg-[#FFE4E6]', text: 'text-[#E11D48]' },
                      { id: 'Failed', label: 'Failed', bg: 'bg-[#FEE2E2]', text: 'text-[#DC2626]' },
                      { id: 'Delivered', label: 'Delivered', bg: 'bg-[#F3E8FF]', text: 'text-[#9333EA]' },
                    ] as const
                  ).map((st) => {
                    const isSelected = modalNewStatus === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setModalNewStatus(st.id);
                          setModalError(null);
                          if (st.id === 'Ready') {
                            if (modalRepairResult === 'Repair Failed' || modalRepairResult === 'Returned Without Repair' || modalRepairResult === 'Not Decided Yet') {
                              setModalRepairResult('Repaired Successfully');
                            }
                          } else if (st.id === 'Return') {
                            if (modalRepairResult !== 'Repair Failed' && modalRepairResult !== 'Returned Without Repair') {
                              setModalRepairResult('Returned Without Repair');
                            }
                          } else if (st.id === 'Failed') {
                            if (modalRepairResult !== 'Repair Failed' && modalRepairResult !== 'Returned Without Repair') {
                              setModalRepairResult('Repair Failed');
                            }
                          }
                        }}
                        className={`h-[27px] px-1 rounded-[8px] text-[9.5px] font-bold transition-all flex items-center justify-center border cursor-pointer active:scale-95 ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#FF0066] to-[#E6005C] text-white border-[#FF0066] shadow-[0_2px_6px_rgba(255,0,102,0.3)] font-black'
                            : `${st.bg} ${st.text} border-slate-100 hover:opacity-90`
                        }`}
                      >
                        <span>{st.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Repair Result */}
              <div>
                <label className="text-[9.5px] font-black uppercase tracking-wider text-slate-500 mb-1 block">
                  Repair Result
                </label>
                <div className="grid grid-cols-2 gap-1">
                  {REPAIR_RESULTS.map((res) => {
                    const isSelected = modalRepairResult === res;
                    const isReadyRestricted = modalNewStatus === 'Ready' && (res === 'Repair Failed' || res === 'Returned Without Repair');
                    const isFailedRestricted = modalNewStatus === 'Failed' && res === 'Repaired Successfully';

                    return (
                      <button
                        key={res}
                        type="button"
                        disabled={isReadyRestricted || isFailedRestricted}
                        onClick={() => {
                          setModalRepairResult(res);
                          setModalError(null);
                        }}
                        className={`h-[26px] px-1.5 rounded-[8px] text-[9px] font-bold transition-all flex items-center justify-between border cursor-pointer text-left leading-tight active:scale-95 ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900 shadow-2xs font-extrabold'
                            : isReadyRestricted || isFailedRestricted
                            ? 'bg-slate-100/60 text-slate-300 border-slate-100 cursor-not-allowed opacity-50'
                            : 'bg-white/90 text-slate-700 border-slate-200/80 hover:bg-white'
                        }`}
                      >
                        <span className="truncate mr-1">{res}</span>
                        {isSelected && <CheckCircle2 size={11} className="text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 3: Servicing Technician (Arul, Logesh, Krishna, Dhinesh, Manimaran) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[9.5px] font-black uppercase tracking-wider text-slate-700 block">
                    Servicing Technician <span className="text-[#FF2D55]">*</span>
                  </label>
                  <span className="text-[8px] font-semibold text-slate-400">
                    Staff servicing this device
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {['Arul', 'Logesh', 'Krishna', 'Dhinesh', 'Manimaran'].map((tech) => {
                    const isSelected = modalTechnician === tech;
                    return (
                      <button
                        key={tech}
                        type="button"
                        onClick={() => setModalTechnician(tech)}
                        className={`h-[28px] rounded-[8px] text-[9.5px] font-bold border transition-all flex items-center justify-center cursor-pointer active:scale-95 ${
                          isSelected
                            ? 'bg-[#FF0066] text-white border-[#FF0066] font-extrabold shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {tech}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 4: Remarks (Optional) */}
              <div>
                <label className="text-[9.5px] font-black uppercase tracking-wider text-slate-500 mb-0.5 block">
                  Remarks / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={modalRemarks}
                  onChange={(e) => setModalRemarks(e.target.value)}
                  placeholder="Outcome remarks or handover notes..."
                  className="w-full h-[28px] text-[10px] bg-slate-50/80 border border-pink-100 rounded-[8px] px-2 text-slate-800 placeholder-slate-400 outline-none focus:border-[#FF0066] focus:bg-white transition-all shadow-2xs"
                />
              </div>

              {/* Action Buttons: Cancel & Save Changes */}
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setStatusModalItem(null);
                    setModalError(null);
                  }}
                  className="h-[31px] rounded-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10.5px] font-bold transition-all cursor-pointer active:scale-95"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!statusModalItem) return;
                    const err = validateStatusAndRepairResult(modalNewStatus, modalRepairResult);
                    if (err) {
                      setModalError(err);
                      return;
                    }
                    if (modalNewStatus === 'Delivered') {
                      setDeliveryConfirmData({
                        item: statusModalItem,
                        newStatus: modalNewStatus,
                        repairResult: modalRepairResult,
                        remarks: modalRemarks,
                        technician: modalTechnician,
                      });
                      setStatusModalItem(null);
                      return;
                    }
                    if (onStatusChange) {
                      onStatusChange(
                        statusModalItem.serviceId || statusModalItem.id,
                        modalNewStatus,
                        modalRepairResult,
                        modalRemarks,
                        modalTechnician
                      );
                    }
                    setStatusModalItem(null);
                    setModalError(null);
                  }}
                  className="h-[31px] rounded-[10px] bg-gradient-to-r from-[#FF0066] to-[#E6005C] hover:opacity-95 text-white text-[10.5px] font-extrabold shadow-[0_2px_8px_rgba(255,0,102,0.3)] transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1"
                >
                  <Check size={12} strokeWidth={2.6} />
                  <span>Save Status</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* 8. CONFIRM DELIVERY DIALOG (Handed Device Handback Check)  */}
      {/* ========================================================= */}
      <AnimatePresence>
        {deliveryConfirmData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setDeliveryConfirmData(null)}
              className="fixed inset-0 bg-black/45 backdrop-blur-xs cursor-pointer"
            />

            <motion.div
              id="confirm-delivery-modal"
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              style={{
                width: '100%',
                maxWidth: '320px',
                backdropFilter: 'blur(28px)',
                WebkitBackdropFilter: 'blur(28px)',
              }}
              className="relative z-50 bg-white/95 backdrop-blur-2xl border border-white/90 rounded-[26px] shadow-[0_24px_60px_rgba(4,120,87,0.35)] p-4.5 flex flex-col items-center text-center space-y-3 select-none"
            >
              {/* Delivery Icon */}
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-inner">
                <PackageCheck className="w-6 h-6 stroke-[2.2]" />
              </div>

              {/* Header */}
              <div className="flex flex-col space-y-1">
                <h4 className="text-[15px] font-black text-[#0D1527]">
                  Confirm Delivery
                </h4>
                <p className="text-[12px] font-bold text-slate-700">
                  Have you handed this device back to the customer?
                </p>
              </div>

              {/* Delivery Details Card */}
              <div className="w-full bg-slate-50 rounded-[16px] p-2.5 border border-slate-200/80 text-[11px] space-y-1.5 text-left">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Service ID:</span>
                  <span className="font-chuck-noon font-bold text-slate-800">
                    {deliveryConfirmData.item.serviceId || deliveryConfirmData.item.id}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Customer:</span>
                  <span className="font-bold text-slate-800 truncate max-w-[150px]">
                    {deliveryConfirmData.item.customerName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Repair Result:</span>
                  <span className="font-bold text-emerald-700">
                    {deliveryConfirmData.repairResult}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-dashed border-slate-200">
                  <span className="text-slate-500 font-semibold">Amount Due:</span>
                  <span className="font-mono font-black text-[#FF0066]">
                    ₹{(deliveryConfirmData.item.amount ?? deliveryConfirmData.item.price ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="grid grid-cols-2 gap-2 w-full pt-1">
                <button
                  type="button"
                  onClick={() => setDeliveryConfirmData(null)}
                  className="h-10 rounded-[14px] bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-bold transition-all cursor-pointer active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const data = deliveryConfirmData;
                    setDeliveryConfirmData(null);
                    if (onStatusChange && data) {
                      onStatusChange(
                        data.item.serviceId || data.item.id,
                        'Delivered',
                        data.repairResult,
                        data.remarks,
                        data.technician
                      );
                    }
                  }}
                  className="h-10 rounded-[14px] bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-[12px] font-bold shadow-[0_3px_12px_rgba(5,150,105,0.35)] hover:opacity-90 transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1"
                >
                  <CheckCircle2 size={15} strokeWidth={2.4} />
                  <span>Confirm Delivery</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ServiceListCard;
