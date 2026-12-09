import React, { useMemo } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { Transaction } from '../App';
import {
  isServiceCompleted,
  getServiceCurrentStatus,
  getServiceReceivedDate,
} from '../utils/serviceLifecycle';
import {
  useRealtimeData,
  canonicalizeStaffId,
} from '../context/RealtimeDataContext';
import { getStaffCutout } from './settings/SettingsSubpageShell';

export interface CustomStaffDeliveryStat {
  id: string;
  name: string;
  photo?: string;
  deliveredCount: number;
  totalEntries: number;
  percentage: number;
  percentageFormatted: string;
}

export interface StaffDeliveryPerformanceCardProps {
  serviceTxns?: Transaction[];
  selectedMonth?: string; // Optional YYYY-MM filter from Service Dashboard
  customStaffStats?: CustomStaffDeliveryStat[]; // Optional precomputed stats (e.g. for Needs Page)
  subtitle?: string;
  onViewAll?: () => void;
  onSelectStaff?: (staffName: string) => void;
  selectedStaff?: string | null;
}

export interface StaffMemberConfig {
  id: string;
  name: string;
  aliases: string[];
  photo: string;
  ringBorderClass: string;
  barColorClass: string;
  barColorHex: string;
  ringHex: string;
  ringGlow: string;
  cardBgClass: string;
  countColorClass: string;
  barGradientClass: string;
  pctTextColorClass: string;
  wavePrimaryHex: string;
  waveSecondaryHex: string;
}

export const DEFAULT_DELIVERY_STAFF: StaffMemberConfig[] = [
  {
    id: 'STF002',
    name: 'Arul',
    aliases: ['arul', 'arun', 'stf002', 'staff002', 'arularasan'],
    photo: '/arul.png',
    ringBorderClass: 'border-[#16C72E]',
    barColorClass: 'bg-[#16A34A]',
    barColorHex: '#16A34A',
    ringHex: '#16C72E',
    ringGlow: '0 0 12px rgba(22, 199, 46, 0.42)',
    cardBgClass: 'bg-gradient-to-b from-white/95 via-[#ECSlF3]/95 to-[#D3F8DF]/95',
    countColorClass: 'text-[#15803D]',
    barGradientClass: 'bg-gradient-to-r from-[#15803D] via-[#16A34A] to-[#22C55E]',
    pctTextColorClass: 'text-[#14532D]',
    wavePrimaryHex: '#22C55E',
    waveSecondaryHex: '#86EFAC',
  },
  {
    id: 'STF001',
    name: 'Lokesh',
    aliases: ['lokesh', 'logesh', 'stf001', 'staff001'],
    photo: '/lokesh.png',
    ringBorderClass: 'border-[#1D8CF8]',
    barColorClass: 'bg-[#2563EB]',
    barColorHex: '#2563EB',
    ringHex: '#1D8CF8',
    ringGlow: '0 0 12px rgba(29, 140, 248, 0.42)',
    cardBgClass: 'bg-gradient-to-b from-white/95 via-[#EEF6FF]/95 to-[#D6E8FF]/95',
    countColorClass: 'text-[#1D4ED8]',
    barGradientClass: 'bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#3B82F6]',
    pctTextColorClass: 'text-[#1E3A8A]',
    wavePrimaryHex: '#2563EB',
    waveSecondaryHex: '#93C5FD',
  },
  {
    id: 'STF003',
    name: 'Dhinesh',
    aliases: ['dhinesh', 'dinesh', 'stf003', 'staff003'],
    photo: '/dhinesh.png',
    ringBorderClass: 'border-[#F59E0B]',
    barColorClass: 'bg-[#EA580C]',
    barColorHex: '#EA580C',
    ringHex: '#F59E0B',
    ringGlow: '0 0 12px rgba(245, 158, 11, 0.42)',
    cardBgClass: 'bg-gradient-to-b from-white/95 via-[#FFF6ED]/95 to-[#FFE4C9]/95',
    countColorClass: 'text-[#D97706]',
    barGradientClass: 'bg-gradient-to-r from-[#D97706] via-[#EA580C] to-[#F59E0B]',
    pctTextColorClass: 'text-[#B45309]',
    wavePrimaryHex: '#F59E0B',
    waveSecondaryHex: '#FDBA74',
  },
  {
    id: 'STF004',
    name: 'Krishna',
    aliases: ['krishna', 'stf004', 'staff004'],
    photo: '/krishna.png',
    ringBorderClass: 'border-[#9333EA]',
    barColorClass: 'bg-[#7C3AED]',
    barColorHex: '#7C3AED',
    ringHex: '#9333EA',
    ringGlow: '0 0 12px rgba(147, 51, 234, 0.42)',
    cardBgClass: 'bg-gradient-to-b from-white/95 via-[#F7F0FF]/95 to-[#E9D5FF]/95',
    countColorClass: 'text-[#6D28D9]',
    barGradientClass: 'bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA]',
    pctTextColorClass: 'text-[#4C1D95]',
    wavePrimaryHex: '#8B5CF6',
    waveSecondaryHex: '#C4B5FD',
  },
];

// Helper to parse dates from various formats in transactions
const parseDate = (t: any): Date | null => {
  if (t?.createdAt) {
    if (typeof t.createdAt === 'object' && t.createdAt !== null) {
      if ('toDate' in t.createdAt && typeof t.createdAt.toDate === 'function') {
        try {
          return t.createdAt.toDate();
        } catch {
          // ignore
        }
      }
      if ('seconds' in t.createdAt && typeof t.createdAt.seconds === 'number') {
        return new Date(t.createdAt.seconds * 1000);
      }
    }
    const d = new Date(t.createdAt);
    if (!isNaN(d.getTime())) return d;
  }
  if (t?.date) {
    const cleaned = String(t.date).split('•')[0].trim();
    const d = new Date(cleaned);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
};

const isGenericStaffLabel = (s: string): boolean => {
  if (!s) return true;
  const clean = s.toLowerCase().trim();
  return (
    clean === 'auto assign' ||
    clean === 'unassigned' ||
    clean === 'staff' ||
    clean === 'admin' ||
    clean === 'administrator' ||
    clean === 'n/a' ||
    clean === '--'
  );
};

function matchStaffFromText(raw: any): StaffMemberConfig | null {
  if (!raw) return null;
  const str = String(raw).toLowerCase().trim();
  if (isGenericStaffLabel(str)) return null;

  if (str.includes('krishna') || str.includes('stf004') || str.includes('staff004')) {
    return DEFAULT_DELIVERY_STAFF[3]; // Krishna
  }
  if (
    str.includes('lokesh') ||
    str.includes('logesh') ||
    str.includes('stf001') ||
    str.includes('staff001')
  ) {
    return DEFAULT_DELIVERY_STAFF[1]; // Lokesh
  }
  if (
    str.includes('dhinesh') ||
    str.includes('dinesh') ||
    str.includes('stf003') ||
    str.includes('staff003')
  ) {
    return DEFAULT_DELIVERY_STAFF[2]; // Dhinesh
  }
  if (
    str.includes('arul') ||
    str.includes('arun') ||
    str.includes('stf002') ||
    str.includes('staff002')
  ) {
    return DEFAULT_DELIVERY_STAFF[0]; // Arul
  }
  return null;
}

/**
 * Uniquely assigns a service job to EXACTLY ONE staff member.
 * Priority order:
 * 1. Assigned technician fields (technician, assignedTechnician, technicianName)
 * 2. Explicit deliveredBy / deliveredByName fields
 * 3. Staff / Creator fields (staffName, employeeName, createdByName, createdBy)
 * 4. Staff ID fields (technicianId, deliveredById, staffId, createdById)
 * 5. Latest technician entry in statusHistory
 * 6. Branch fallback so every service record belongs to one of the 4 branch staff
 */
export function getAssignedStaffForService(t: any): StaffMemberConfig {
  const primaryFields = [
    t?.technician,
    t?.assignedTechnician,
    t?.technicianName,
    t?.deliveredBy,
    t?.deliveredByName,
    t?.staffName,
    t?.employeeName,
    t?.createdByName,
    t?.createdBy,
    t?.technicianId,
    t?.deliveredById,
    t?.staffId,
    t?.createdById,
  ];

  for (const field of primaryFields) {
    const matched = matchStaffFromText(field);
    if (matched) return matched;
  }

  // Check statusHistory entries backwards
  if (Array.isArray(t?.statusHistory) && t.statusHistory.length > 0) {
    for (let i = t.statusHistory.length - 1; i >= 0; i--) {
      const h = t.statusHistory[i];
      const matched =
        matchStaffFromText(h?.technician) ||
        matchStaffFromText(h?.staffName) ||
        matchStaffFromText(h?.updatedBy);
      if (matched) return matched;
    }
  }

  // Fallback by branch
  const b = String(t?.branch || '').toLowerCase();
  if (b.includes('koliyanur') || b.includes('main') || b.includes('branch_1') || b === 'kly') {
    return DEFAULT_DELIVERY_STAFF[1]; // Lokesh (Koliyanur)
  }

  return DEFAULT_DELIVERY_STAFF[0]; // Arul (Valavanur)
}

/**
 * Checks if a service record is strictly in DELIVERED status.
 */
export function isServiceStrictlyDelivered(t: any): boolean {
  const status = getServiceCurrentStatus(t);
  return isServiceCompleted(status);
}

// Helper to normalize display name (e.g. Logesh -> Lokesh as in reference image)
function formatStaffCardName(rawName: string, fallbackName: string): string {
  const lower = (rawName || '').trim().toLowerCase();
  if (lower === 'logesh' || lower === 'lokesh') return 'Lokesh';
  if (lower === 'dinesh' || lower === 'dhinesh') return 'Dhinesh';
  if (lower === 'arul' || lower === 'arun') return 'Arul';
  if (lower === 'krishna') return 'Krishna';
  return rawName || fallbackName;
}

export const StaffDeliveryPerformanceCard: React.FC<StaffDeliveryPerformanceCardProps> = ({
  serviceTxns,
  selectedMonth,
  customStaffStats,
  subtitle = 'Staff Delivery Rate (Delivered / Total)',
  onViewAll,
  onSelectStaff,
  selectedStaff,
}) => {
  const { allMergedTransactions, staffDirectory } = useRealtimeData();

  const effectiveTxns = useMemo(() => {
    if (serviceTxns && serviceTxns.length > 0) return serviceTxns;
    return allMergedTransactions || [];
  }, [serviceTxns, allMergedTransactions]);

  // Filter all genuine service records
  const allServices = useMemo(() => {
    return effectiveTxns.filter((t) => {
      if (
        t.type === 'sale' ||
        (t as any).isSale ||
        (t.id &&
          (String(t.id).toUpperCase().startsWith('INV') ||
            String(t.id).toUpperCase().startsWith('ORD')))
      ) {
        return false;
      }
      const cat = String(t.category || '').toLowerCase();
      const type = String((t as any).serviceType || t.type || '').toLowerCase();
      const id = String(t.id || '').toLowerCase();
      const srvId = String((t as any).serviceJobId || '').toLowerCase();
      return (
        cat === 'service' ||
        cat === 'repair' ||
        type === 'service' ||
        type === 'repair' ||
        id.startsWith('srv') ||
        id.startsWith('ser') ||
        id.startsWith('js') ||
        id.startsWith('job') ||
        id.startsWith('sv') ||
        srvId.startsWith('srv') ||
        srvId.startsWith('sv') ||
        Boolean((t as any).customerComplaint || (t as any).brand)
      );
    });
  }, [effectiveTxns]);

  // Filter services to the active month (selectedMonth if provided, else current month)
  const activeMonthServices = useMemo(() => {
    const now = new Date();
    let targetYear = now.getFullYear();
    let targetMonth = now.getMonth();

    if (selectedMonth && /^\d{4}-\d{2}$/.test(selectedMonth)) {
      const [yStr, mStr] = selectedMonth.split('-');
      targetYear = parseInt(yStr, 10);
      targetMonth = parseInt(mStr, 10) - 1;
    }

    return allServices.filter((t) => {
      const d = getServiceReceivedDate(t) || parseDate(t);
      if (!d) return false;
      return d.getFullYear() === targetYear && d.getMonth() === targetMonth;
    });
  }, [allServices, selectedMonth]);

  // Merge live staffDirectory photos/names + live Delivered / Total counts
  const staffList = useMemo(() => {
    return DEFAULT_DELIVERY_STAFF.map((staff) => {
      const liveStaff = staffDirectory.find(
        (s) => canonicalizeStaffId(s.staffId) === canonicalizeStaffId(staff.id)
      );
      const displayName = formatStaffCardName(liveStaff?.name || staff.name, staff.name);
      const displayPhoto = getStaffCutout({
        name: displayName,
        staffId: staff.id,
        profileImage: liveStaff?.profileImage || staff.photo,
      });

      // If customStaffStats is passed (e.g. from NeedsMobilePage), use its live counts
      if (customStaffStats && customStaffStats.length > 0) {
        const customMatch = customStaffStats.find(
          (c) =>
            canonicalizeStaffId(c.id) === canonicalizeStaffId(staff.id) ||
            c.name.toLowerCase() === staff.name.toLowerCase() ||
            staff.aliases.includes(c.name.toLowerCase())
        );
        const delCount = customMatch ? customMatch.deliveredCount : 0;
        const totCount = customMatch ? customMatch.totalEntries : 0;
        const rawPct = totCount > 0 ? (delCount / totCount) * 100 : 0;
        const oneDec = Math.round(rawPct * 10) / 10;
        const pctStr =
          rawPct === 0 ? '0' : oneDec % 1 === 0 ? oneDec.toFixed(0) : oneDec.toFixed(1);

        return {
          ...staff,
          name: displayName,
          photo: customMatch?.photo || displayPhoto,
          deliveredCount: delCount,
          totalEntries: totCount,
          percentage: rawPct,
          percentageFormatted: pctStr,
        };
      }

      // Standard Service Dashboard calculation
      const staffServices = activeMonthServices.filter(
        (t) => getAssignedStaffForService(t).id === staff.id
      );

      const totalEntries = staffServices.length;
      const deliveredCount = staffServices.filter((t) =>
        isServiceStrictlyDelivered(t)
      ).length;

      const rawPercentage = totalEntries > 0 ? (deliveredCount / totalEntries) * 100 : 0;
      const oneDec = Math.round(rawPercentage * 10) / 10;
      const percentageFormatted =
        rawPercentage === 0
          ? '0'
          : oneDec % 1 === 0
          ? oneDec.toFixed(0)
          : oneDec.toFixed(1);

      return {
        ...staff,
        name: displayName,
        photo: displayPhoto,
        deliveredCount,
        totalEntries,
        percentage: rawPercentage,
        percentageFormatted,
      };
    });
  }, [activeMonthServices, customStaffStats, staffDirectory]);

  return (
    <div
      id="staff-delivery-performance-card"
      style={{
        width: '100%',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
      }}
      className="w-full bg-gradient-to-b from-[#FFE4EE]/95 via-[#FFF0F5]/95 to-[#FFE8F0]/95 border-[1.5px] border-white rounded-[24px] p-3 shadow-[0_10px_28px_rgba(244,63,94,0.16),inset_0_1px_2px_rgba(255,255,255,0.95)] space-y-2.5 transition-all select-none text-left relative overflow-hidden"
      aria-label="Staff Delivery Performance"
    >
      {/* ================================================================= */}
      {/* HEADER: 3D Red Truck Box | Red Bar | Title + Scooter | View All   */}
      {/* ================================================================= */}
      <div className="relative flex items-center justify-between gap-1.5">
        {/* Left Group: 3D Red Truck Icon + Vertical Red Divider + Title/Subtitle */}
        <div className="flex items-center gap-2 min-w-0 z-10">
          {/* Glossy 3D Red Rounded Square Icon */}
          <div className="w-[38px] h-[38px] rounded-[12px] bg-gradient-to-b from-[#FF3B5C] via-[#E30613] to-[#B00018] border border-white/65 shadow-[0_4px_12px_rgba(227,6,19,0.34),inset_0_2px_3px_rgba(255,255,255,0.55)] flex items-center justify-center text-white shrink-0">
            <svg viewBox="0 0 28 24" fill="none" className="w-6 h-5">
              {/* Speed motion lines */}
              <line x1="1" y1="8" x2="5" y2="8" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="0.5" y1="11.5" x2="6" y2="11.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="2" y1="15" x2="5.5" y2="15" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
              {/* Truck Cargo Box */}
              <rect x="6.5" y="5" width="11.5" height="11" rx="1.8" stroke="white" strokeWidth="1.9" />
              {/* Truck Cab */}
              <path
                d="M18 8.5H22.2L25.5 12.2V16H18V8.5Z"
                stroke="white"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              {/* Wheels */}
              <circle cx="11" cy="17.5" r="2.2" fill="#E30613" stroke="white" strokeWidth="1.9" />
              <circle cx="21.5" cy="17.5" r="2.2" fill="#E30613" stroke="white" strokeWidth="1.9" />
            </svg>
          </div>

          {/* Vertical Crimson Divider Bar */}
          <div className="w-[2px] h-7 bg-[#D6001C] rounded-full shrink-0" />

          {/* Title & Subtitle */}
          <div className="flex flex-col min-w-0 leading-none">
            <h3 className="text-[13.5px] font-black text-[#0F172A] tracking-tight truncate">
              Staff Delivery Performance
            </h3>
            <p className="text-[9.5px] font-bold text-[#64748B] truncate mt-1">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Center-Right Decorative Scooter Delivery Illustration + Skyline */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none flex items-center justify-center shrink-0 -my-1"
        >
          <svg viewBox="0 0 92 42" fill="none" className="w-[74px] h-[34px]">
            {/* Faint Pink City Skyline Silhouette */}
            <g opacity="0.25" fill="#F43F5E" stroke="#E11D48" strokeWidth="0.6">
              <rect x="46" y="14" width="6" height="24" rx="0.5" />
              <rect x="53" y="8" width="7" height="30" rx="0.5" />
              <line x1="56.5" y1="3" x2="56.5" y2="8" strokeWidth="1" />
              <rect x="61" y="17" width="6" height="21" rx="0.5" />
              <rect x="68" y="11" width="8" height="27" rx="0.5" />
              <rect x="77" y="19" width="6" height="19" rx="0.5" />
              <rect x="84" y="15" width="5" height="23" rx="0.5" />
            </g>
            {/* Ground Line */}
            <line x1="2" y1="38" x2="88" y2="38" stroke="#F43F5E" strokeOpacity="0.3" strokeWidth="1.2" strokeLinecap="round" />
            {/* Speed Lines */}
            <line x1="3" y1="18" x2="13" y2="18" stroke="#E30613" strokeOpacity="0.55" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="1" y1="23" x2="11" y2="23" stroke="#E30613" strokeOpacity="0.4" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="5" y1="28" x2="13" y2="28" stroke="#E30613" strokeOpacity="0.55" strokeWidth="1.3" strokeLinecap="round" />
            {/* Delivery Box on Back of Scooter */}
            <rect x="13" y="14" width="11" height="10" rx="1.8" fill="#E30613" stroke="#880412" strokeWidth="1" />
            <line x1="14.5" y1="18.5" x2="22.5" y2="18.5" stroke="#FFE4E8" strokeWidth="1.2" strokeLinecap="round" />
            {/* Rider Torso & Helmet */}
            <circle cx="31" cy="10" r="4" fill="#E30613" stroke="#7A0916" strokeWidth="1" />
            <path d="M31 8.5H34.5C34.8 9.5 34.5 11 33.5 11.5H31V8.5Z" fill="#FFE4E8" />
            <path d="M26 15C27.5 13.5 31 13.5 32.5 15.5L35 22H27.5L26 15Z" fill="#E30613" stroke="#7A0916" strokeWidth="0.9" />
            {/* Arms & Handlebar */}
            <path d="M32 16.5L39 18.5" stroke="#7A0916" strokeWidth="2" strokeLinecap="round" />
            <circle cx="40" cy="18.5" r="1.3" fill="#1E293B" />
            {/* Scooter Body */}
            <path
              d="M16 25H31L34 32H40L38 19L41 19L44 31C45.5 31.8 46.5 33.5 46.5 35H38.5L35.5 35H17C15.5 32 15 28 16 25Z"
              fill="#E30613"
              stroke="#7A0916"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            {/* Rear & Front Wheels */}
            <circle cx="21" cy="35" r="4" fill="#1E293B" />
            <circle cx="21" cy="35" r="1.7" fill="#FFFFFF" />
            <circle cx="42" cy="35" r="4" fill="#1E293B" />
            <circle cx="42" cy="35" r="1.7" fill="#FFFFFF" />
          </svg>
        </div>

        {/* Right Pill Button: View All > (or Clear filter when staff selected & no onViewAll) */}
        {selectedStaff && !onViewAll ? (
          <button
            type="button"
            onClick={() => onSelectStaff?.(selectedStaff)}
            className="h-[28px] px-2.5 rounded-full bg-white/95 hover:bg-white text-[#C90822] border-[1.5px] border-[#E30613] text-[10px] font-extrabold tracking-tight flex items-center gap-0.5 shadow-[0_3px_10px_rgba(227,6,19,0.15)] transition-all active:scale-95 cursor-pointer shrink-0 z-10"
            title="Clear staff filter"
          >
            <span>Clear</span>
            <X size={11} strokeWidth={2.8} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (onViewAll) {
                onViewAll();
              } else if (selectedStaff && onSelectStaff) {
                onSelectStaff(selectedStaff);
              }
            }}
            className="h-[28px] px-2.5 rounded-full bg-white/95 hover:bg-white text-[#C90822] border-[1.5px] border-[#E30613] text-[10.5px] font-extrabold tracking-tight flex items-center gap-0.5 shadow-[0_3px_10px_rgba(227,6,19,0.15)] transition-all active:scale-95 cursor-pointer shrink-0 z-10"
            title="View detailed staff performance"
          >
            <span>View All</span>
            <ChevronRight size={12} strokeWidth={2.8} className="text-[#E30613]" />
          </button>
        )}
      </div>

      {/* ================================================================= */}
      {/* 4 STAFF SUB-CARDS (Arul, Lokesh, Dhinesh, Krishna)                */}
      {/* ================================================================= */}
      <div className="grid grid-cols-4 gap-2 pt-0.5">
        {staffList.map((staff) => {
          const isSelected =
            Boolean(selectedStaff) &&
            (selectedStaff!.toLowerCase() === staff.name.toLowerCase() ||
              staff.aliases.includes(selectedStaff!.toLowerCase()));

          return (
            <div
              key={staff.id}
              onClick={() => onSelectStaff?.(staff.name)}
              style={{
                background:
                  staff.id === 'STF002'
                    ? 'linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(235,252,241,0.96) 58%, rgba(209,247,222,0.96) 100%)'
                    : staff.id === 'STF001'
                    ? 'linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(236,245,255,0.96) 58%, rgba(212,232,255,0.96) 100%)'
                    : staff.id === 'STF003'
                    ? 'linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(255,245,235,0.96) 58%, rgba(255,227,201,0.96) 100%)'
                    : 'linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(246,238,255,0.96) 58%, rgba(233,213,255,0.96) 100%)',
              }}
              className={`relative overflow-hidden rounded-[18px] px-1.5 pt-2.5 pb-2.5 flex flex-col items-center cursor-pointer group border-[1.5px] transition-all duration-200 ${
                isSelected
                  ? 'border-[#E30613] ring-2 ring-[#E30613]/30 shadow-[0_8px_18px_rgba(227,6,19,0.18)] scale-[1.02]'
                  : 'border-white shadow-[0_6px_16px_rgba(15,23,42,0.06),inset_0_1px_2px_rgba(255,255,255,0.95)] hover:translate-y-[-1px]'
              }`}
              title={`${staff.name}: ${staff.deliveredCount} / ${staff.totalEntries} delivered (${staff.percentageFormatted}%)`}
            >
              {/* Decorative Wavy Background & Bottom Wave Ribbon (Matches Reference Image) */}
              <svg
                viewBox="0 0 100 170"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none z-0"
              >
                {/* Soft Middle Pastel Wave */}
                <path
                  d="M0,58 Q28,45 55,60 T100,54 L100,170 L0,170 Z"
                  fill={staff.waveSecondaryHex}
                  fillOpacity="0.22"
                />
                {/* Bottom Colored Wave Accent */}
                <path
                  d="M0,156 Q26,147 54,157 T100,149 L100,170 L0,170 Z"
                  fill={staff.wavePrimaryHex}
                  fillOpacity="0.65"
                />
                <path
                  d="M0,161 Q32,154 64,162 T100,155 L100,170 L0,170 Z"
                  fill={staff.wavePrimaryHex}
                  fillOpacity="0.9"
                />
              </svg>

              {/* 1. Circular Photo with Glowing Colored Ring */}
              <div
                style={{
                  borderColor: staff.ringHex,
                  boxShadow: staff.ringGlow,
                }}
                className="relative z-10 w-[54px] h-[54px] rounded-full p-[2px] bg-white border-[2.5px] group-hover:scale-105 transition-transform shrink-0"
              >
                <div className="w-full h-full rounded-full overflow-hidden bg-[#E5E7EB]">
                  <img
                    src={staff.photo}
                    alt={staff.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/arul.png';
                    }}
                  />
                </div>
              </div>

              {/* 2. Staff Name */}
              <span className="relative z-10 text-[12px] font-black text-[#0F172A] tracking-tight truncate block text-center mt-1.5 leading-tight max-w-full">
                {staff.name}
              </span>

              {/* 3. White Pill with Red Truck Icon + Delivered / Total */}
              <div className="relative z-10 mt-1.5 w-full rounded-full bg-white/95 border border-white shadow-[0_2px_6px_rgba(15,23,42,0.05)] px-1 py-[3px] flex items-center justify-center gap-1">
                {/* Outlined Red Delivery Truck Icon */}
                <svg
                  viewBox="0 0 24 20"
                  fill="none"
                  className="w-[13px] h-[11px] text-[#E30613] shrink-0"
                >
                  <rect
                    x="1.5"
                    y="3"
                    width="12.5"
                    height="10.5"
                    rx="1.5"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <path
                    d="M14 6.5H18.5L22 10.5V13.5H14V6.5Z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx="6.5"
                    cy="15"
                    r="2.2"
                    fill="white"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <circle
                    cx="18"
                    cy="15"
                    r="2.2"
                    fill="white"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                </svg>

                <div className="flex items-baseline justify-center gap-[2px] leading-none tabular-nums">
                  <span className={`text-[11.5px] font-black ${staff.countColorClass}`}>
                    {staff.deliveredCount}
                  </span>
                  <span className="text-[10px] font-bold text-[#64748B]">/</span>
                  <span className="text-[10.5px] font-extrabold text-[#475569]">
                    {staff.totalEntries}
                  </span>
                </div>
              </div>

              {/* 4. Horizontal Capsule Progress Bar */}
              <div className="relative z-10 mt-1.5 w-full h-[7px] rounded-full bg-[#CBD5E1]/65 p-[1px] border border-white/90 shadow-inner overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${staff.barGradientClass}`}
                  style={{
                    width:
                      staff.percentage > 0
                        ? `${Math.min(100, Math.max(10, staff.percentage))}%`
                        : '0%',
                  }}
                />
              </div>

              {/* 5. Bottom Percentage Pill */}
              <div className="relative z-10 mt-1.5 mb-0.5 px-2.5 py-[2.5px] min-w-[44px] rounded-full bg-white/95 border border-white shadow-[0_2px_6px_rgba(15,23,42,0.07)] flex items-center justify-center">
                <span
                  className={`text-[10px] font-black leading-none tabular-nums ${staff.pctTextColorClass}`}
                >
                  {staff.percentageFormatted}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
