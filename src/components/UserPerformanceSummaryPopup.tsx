import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  ShoppingBag, 
  Wrench, 
  Clock, 
  Sparkles, 
  CheckCircle2, 
  ChevronRight,
  ChevronLeft,
  UserCheck,
  Calendar,
  IndianRupee,
  Smartphone,
  Layers,
  FileText,
  Settings,
  Flame,
  ArrowUpRight,
  TrendingUp,
  CircleDot,
  Radio
} from 'lucide-react';
import { Transaction, UserProfile } from '../App';
import { getLocalDateYMD, getLocalDMY, isTransactionOnDate } from '../services/dashboardCalculationService';
import { useRealtimeData, resolveStaffDefaultAvatar, canonicalizeStaffId } from '../context/RealtimeDataContext';

interface UserPerformanceSummaryPopupProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: UserProfile | null;
  transactions?: Transaction[];
  attendanceStatus?: 'checked-in' | 'checked-out' | 'leave';
  checkInTime?: string | null;
  checkOutTime?: string | null;
  elapsedMinutes?: number;
  totalWorkedMinutes?: number;
  onViewDetailedReports?: () => void;
  selectedBranch?: string;
  attendanceRecords?: any[];
}

type DateFilterType = 'today' | 'week' | 'month' | 'all';

export const UserPerformanceSummaryPopup: React.FC<UserPerformanceSummaryPopupProps> = ({
  isOpen,
  onClose,
  currentUser,
  transactions: propTransactions = [],
  attendanceStatus = 'checked-in',
  checkInTime = '09:30 AM',
  checkOutTime = '08:45 PM',
  elapsedMinutes,
  totalWorkedMinutes,
  onViewDetailedReports,
  selectedBranch = 'main_branch',
  attendanceRecords: propAttendanceRecords = [],
}) => {
  const {
    attendanceRecords: rtAttendance,
    allMergedTransactions: rtTxns,
    staffDirectory,
    syncStatus,
  } = useRealtimeData();

  const liveAttendanceRecords = rtAttendance.length > 0 ? rtAttendance : propAttendanceRecords;
  const liveTransactions = rtTxns.length > 0 ? rtTxns : propTransactions;
  const isFirebaseConnected = syncStatus === 'synced';

  const liveUserProfile = useMemo(() => {
    const curCanon = canonicalizeStaffId(currentUser?.staffId || currentUser?.id || '');
    const curEmail = (currentUser?.email || '').toLowerCase().trim();
    return (
      staffDirectory.find((u) => {
        const uCanon = canonicalizeStaffId(u.staffId || u.id || '');
        const uEmail = String(u.email || '').toLowerCase().trim();
        return (curCanon && uCanon === curCanon) || (curEmail && uEmail === curEmail);
      }) || null
    );
  }, [staffDirectory, currentUser?.staffId, currentUser?.id, currentUser?.email]);

  // Active filter state: 'today' | 'week' | 'month' | 'all'
  const [activeFilter, setActiveFilter] = useState<DateFilterType>('month');

  // Month navigation state (defaults to current month: YYYY-MM)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  // Combine user profile details (preferring real Firestore user data)
  const userName = liveUserProfile?.name || currentUser?.name || 'Arul Ramakirshnan';
  const userStaffId = (liveUserProfile?.staffId || currentUser?.staffId || currentUser?.id || 'admin001').toLowerCase();
  const rawRole = (liveUserProfile?.role || currentUser?.role || 'admin').toLowerCase();
  const userRole = rawRole.includes('admin') ? 'Admin' : (liveUserProfile?.designation || currentUser?.role || 'Staff');
  const userPhoto =
    liveUserProfile?.profileImage ||
    currentUser?.profileImage ||
    resolveStaffDefaultAvatar(userStaffId || userName, rawRole);

  const getBranchName = (b?: string) => {
    const br = (b || liveUserProfile?.branch || currentUser?.branch || selectedBranch || 'main_branch').toLowerCase();
    if (br.includes('branch_2') || br.includes('valavanur')) return 'Valavanur Branch';
    return 'Koliyanur Branch';
  };
  const branchDisplayName = getBranchName(currentUser?.branch);

  const handlePrevMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const handleNextMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const formatMonthDisplay = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    return d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
  };

  // Helper date values
  const todayObj = new Date();
  const todayYMD = getLocalDateYMD(todayObj);
  const todayDMY = getLocalDMY(todayObj);

  // Normalized tokens to match the logged-in user in attendance/transaction documents
  const userIdentifiers = useMemo(() => {
    const tokens = [
      (currentUser?.staffId || '').toUpperCase().trim(),
      (currentUser?.id || '').toUpperCase().trim(),
      (((currentUser as any)?.uid) || '').toUpperCase().trim(),
      (currentUser?.email ? currentUser.email.split('@')[0] : '').toUpperCase().trim(),
      (currentUser?.mobile || '').trim(),
      (currentUser?.name || '').toUpperCase().trim(),
      (liveUserProfile?.staffId || '').toUpperCase().trim(),
      (liveUserProfile?.name || '').toUpperCase().trim(),
    ].filter(Boolean);
    return Array.from(new Set(tokens));
  }, [currentUser, liveUserProfile]);

  const userStaffIdUpper = (currentUser?.staffId || currentUser?.id || liveUserProfile?.staffId || '').toUpperCase().trim();
  const userNameLower = (currentUser?.name || liveUserProfile?.name || '').toLowerCase().trim();

  // Helper to test if an attendance record belongs to the user
  const isUserAttendanceRecord = (r: any) => {
    if (!r) return false;
    const empId = String(r.employeeId || r.staffId || r.userId || '').toUpperCase().trim();
    const empName = String(r.employeeName || r.staffName || r.name || '').toLowerCase().trim();
    const docId = String(r.id || '').toUpperCase().trim();

    if (userStaffIdUpper) {
      const normCur = userStaffIdUpper.replace('STAFF', 'STF').replace('ADMIN', 'ADM');
      const normEmp = empId.replace('STAFF', 'STF').replace('ADMIN', 'ADM');
      if (empId === userStaffIdUpper || normEmp === normCur || empId.includes(userStaffIdUpper) || userStaffIdUpper.includes(empId)) {
        return true;
      }
      if (docId.startsWith(`${userStaffIdUpper}_`) || docId.includes(userStaffIdUpper)) {
        return true;
      }
    }

    if (userNameLower) {
      const firstName = userNameLower.split(' ')[0];
      if (empName === userNameLower || empName.includes(userNameLower) || userNameLower.includes(empName) || (firstName.length >= 3 && empName.includes(firstName))) {
        return true;
      }
    }

    if (userIdentifiers.some(tok => tok && (empId === tok || docId.startsWith(`${tok}_`)))) {
      return true;
    }

    // If Admin and no specific staff match, associate admin records
    if ((currentUser?.role === 'admin' || !userStaffIdUpper) && (empId.includes('ADM') || empName.includes('admin') || empName.includes('arul') || empName.includes('manimaran'))) {
      return true;
    }

    return false;
  };

  // Helper to test if a transaction belongs to the user
  const isUserTransaction = (t: Transaction) => {
    if (!t) return false;
    const anyT = t as any;
    const tStaffIds = [
      anyT.createdById,
      t.createdBy,
      t.staffId,
      anyT.employeeId,
      anyT.assignedTo,
      anyT.technicianId,
      anyT.salesPersonId,
      anyT.userId
    ].filter(Boolean).map(x => String(x).trim().toUpperCase());

    if (userStaffIdUpper) {
      const normCur = userStaffIdUpper.replace('STAFF', 'STF').replace('ADMIN', 'ADM');
      for (const idVal of tStaffIds) {
        const normId = idVal.replace('STAFF', 'STF').replace('ADMIN', 'ADM');
        if (idVal === userStaffIdUpper || normId === normCur || idVal.includes(userStaffIdUpper) || userStaffIdUpper.includes(idVal)) {
          return true;
        }
      }
    }

    if (userNameLower) {
      const tNames = [
        t.createdByName,
        t.staffName,
        anyT.employeeName,
        t.technician,
        anyT.technicianName,
        anyT.salesPerson,
        anyT.receivedByName
      ].filter(Boolean).map(x => String(x).trim().toLowerCase());

      const firstName = userNameLower.split(' ')[0];
      for (const nameVal of tNames) {
        if (nameVal === userNameLower || nameVal.includes(userNameLower) || userNameLower.includes(nameVal) || (firstName.length >= 3 && nameVal.includes(firstName))) {
          return true;
        }
      }
    }

    // If Admin and transaction has no specific staff id attached, count it for the store/admin
    if (currentUser?.role === 'admin') {
      const hasStaffMeta = tStaffIds.length > 0;
      if (!hasStaffMeta) return true;
    }

    return false;
  };

  // Helper to check if a date string falls inside the active filter period
  const matchesDateFilter = (dateStr?: string) => {
    if (!dateStr) return false;
    const cleanDate = dateStr.trim();

    if (activeFilter === 'today') {
      return cleanDate.startsWith(todayYMD) || cleanDate.includes(todayDMY);
    }

    if (activeFilter === 'week') {
      // Last 7 days
      try {
        const d = new Date(cleanDate);
        if (!isNaN(d.getTime())) {
          const diffDays = Math.floor((todayObj.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
          return diffDays >= 0 && diffDays <= 7;
        }
      } catch {}
      return cleanDate.startsWith(selectedMonth);
    }

    if (activeFilter === 'month') {
      return cleanDate.startsWith(selectedMonth);
    }

    if (activeFilter === 'all') {
      return true;
    }

    return cleanDate.startsWith(selectedMonth);
  };

  // Compute live Monthly Attendance stats from Firebase
  const monthlyAttendanceStats = useMemo(() => {
    const allRecords = liveAttendanceRecords.length > 0 ? liveAttendanceRecords : propAttendanceRecords;
    const userRecords = allRecords.filter(isUserAttendanceRecord);

    // Filter by the selected month
    const targetMonthRecords = userRecords.filter((r) => {
      const d = r.date || (r.createdAt ? String(r.createdAt).split('T')[0] : '');
      return d && d.startsWith(selectedMonth);
    });

    let present = 0;
    let absent = 0;
    let late = 0;

    targetMonthRecords.forEach((r) => {
      const status = String(r.status || '').toLowerCase();
      if (status === 'present' || status === 'working' || status === 'completed') {
        present++;
      } else if (status === 'absent' || status === 'leave' || r.isAbsent === true) {
        absent++;
      } else if (status === 'late' || r.isLate === true) {
        late++;
      } else if (r.checkIn && r.checkIn !== '--' && r.checkIn !== 'N/A' && r.checkIn !== 'Missing') {
        present++;
      } else {
        absent++;
      }
    });

    const totalLogged = present + absent + late;
    const rate = totalLogged > 0 ? Math.round(((present + late) / totalLogged) * 100) : (present > 0 ? 100 : 0);

    return {
      presentDays: present,
      absentDays: absent,
      lateDays: late,
      totalDays: totalLogged,
      attendanceRate: rate,
    };
  }, [liveAttendanceRecords, propAttendanceRecords, selectedMonth, userStaffIdUpper, userNameLower, currentUser?.role]);

  // Compute live Sales and Service statistics from Firebase Transactions
  const {
    salesAmount,
    salesItemsSold,
    mobilesCount,
    accessoriesCount,
    servicesCreated,
    servicesAttended,
    servicesDelivered,
    grandTotalRevenue,
    serviceRevenue,
  } = useMemo(() => {
    const allTxns = liveTransactions.length > 0 ? liveTransactions : propTransactions;
    const userTxns = allTxns.filter(isUserTransaction);

    // Filter by active date/month criteria
    const filteredTxns = userTxns.filter((t) => {
      const dStr = t.date || (t.createdAt ? String(t.createdAt).split('T')[0] : '');
      return matchesDateFilter(dStr);
    });

    // 1. SALES TRANSACTIONS
    const salesTxns = filteredTxns.filter(
      (t) =>
        t.category !== 'Service' &&
        t.category !== 'Repair' &&
        t.type !== 'repair' &&
        !t.isRepair &&
        !t.jobSheetNumber &&
        (!t.id || !String(t.id).startsWith('JOB'))
    );

    let computedSalesTotal = 0;
    let computedItemsSold = 0;
    let computedMobiles = 0;
    let computedAccessories = 0;

    salesTxns.forEach((t) => {
      const amt = Number(t.price || t.total || t.amount || (t as any).finalAmount) || 0;
      computedSalesTotal += amt;

      const qty = Number(t.quantity || (Array.isArray(t.items) ? t.items.reduce((acc, i: any) => acc + (Number(i.quantity || i.qty) || 1), 0) : 1)) || 1;
      computedItemsSold += qty;

      const cat = (t.category || t.type || '').toLowerCase();
      const modelName = (t.model || t.itemName || (t as any).productName || '').toLowerCase();

      if (
        cat.includes('mobile') ||
        cat.includes('phone') ||
        modelName.includes('phone') ||
        modelName.includes('redmi') ||
        modelName.includes('samsung') ||
        modelName.includes('vivo') ||
        modelName.includes('oppo') ||
        modelName.includes('iphone') ||
        modelName.includes('oneplus') ||
        modelName.includes('realme')
      ) {
        computedMobiles += qty;
      } else {
        computedAccessories += qty;
      }
    });

    // 2. SERVICE TRANSACTIONS
    const serviceTxns = filteredTxns.filter(
      (t) =>
        t.category === 'Service' ||
        t.category === 'Repair' ||
        t.type === 'repair' ||
        t.isRepair ||
        t.jobSheetNumber ||
        (t.id && String(t.id).startsWith('JOB'))
    );

    let created = serviceTxns.length;
    let attended = 0;
    let delivered = 0;
    let computedServiceRev = 0;

    serviceTxns.forEach((t) => {
      const amt = Number(t.price || t.total || t.amount || (t as any).finalAmount || (t as any).paidAmount) || 0;
      computedServiceRev += amt;

      const st = String(t.status || '').toLowerCase();
      if (st.includes('deliver') || st.includes('completed')) {
        delivered += 1;
        attended += 1;
      } else if (
        st.includes('progress') ||
        st.includes('process') ||
        st.includes('repair') ||
        st.includes('pending') ||
        st.includes('ready') ||
        st.includes('work')
      ) {
        attended += 1;
      }
    });

    return {
      salesAmount: computedSalesTotal,
      salesItemsSold: computedItemsSold,
      mobilesCount: computedMobiles,
      accessoriesCount: computedAccessories,
      servicesCreated: created,
      servicesAttended: attended,
      servicesDelivered: delivered,
      serviceRevenue: computedServiceRev,
      grandTotalRevenue: computedSalesTotal + computedServiceRev,
    };
  }, [liveTransactions, propTransactions, activeFilter, selectedMonth, userStaffIdUpper, userNameLower, currentUser?.role]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div 
        id="user-performance-summary-popup-portal"
        className="fixed inset-0 z-[150] flex items-center justify-center p-2 select-none overflow-hidden"
        style={{ pointerEvents: 'auto' }}
      >
        {/* ========================================================= */}
        {/* 1. BACKGROUND OVERLAY (Preserving Dashboard in background) */}
        {/* ========================================================= */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          style={{
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            willChange: 'opacity',
          }}
          className="fixed inset-0 bg-[#0B0F19]/40 cursor-pointer z-[150]"
          aria-label="Close user performance summary popup"
        />

        {/* ========================================================= */}
        {/* 2. LIQUID GLASS CONTAINER (350px width on 368px screens)   */}
        {/* ========================================================= */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ 
            duration: 0.18, 
            ease: [0.16, 1, 0.3, 1] 
          }}
          style={{
            width: '392px',
            maxWidth: 'calc(100vw - 16px)',
            maxHeight: 'calc(100vh - 28px)',
            background: 'rgba(255, 255, 255, 0.72)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            transform: 'translateZ(0)',
            willChange: 'transform, opacity',
            boxShadow: '0 16px 40px rgba(255, 110, 160, 0.28), 0 8px 20px rgba(30, 34, 56, 0.12), inset 0 1.5px 2px rgba(255, 255, 255, 0.98)',
          }}
          className="relative z-[151] rounded-[32px] border border-white/90 flex flex-col overflow-hidden text-left"
          onClick={(e) => e.stopPropagation()}
        >
          {/* ======================================================= */}
          {/* LIQUID GLASS INTERNAL FLOWING WAVES & REFLECTIONS       */}
          {/* ======================================================= */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-[32px] z-0">
            {/* Top Specular Angled Glass Sheen */}
            <div className="absolute -top-12 -left-12 right-0 h-44 bg-gradient-to-b from-white/70 via-pink-100/30 to-transparent transform -rotate-3 blur-[2px]" />

            {/* Ambient Liquid Pink Glow Bulbs */}
            <div className="absolute -top-16 -right-16 w-52 h-52 bg-gradient-to-br from-[#FF2D55]/22 via-pink-300/30 to-transparent rounded-full blur-2xl" />
            <div className="absolute top-1/2 -left-20 w-56 h-56 bg-gradient-to-tr from-pink-300/25 via-rose-200/20 to-transparent rounded-full blur-2xl" />
            <div className="absolute -bottom-16 right-0 w-48 h-48 bg-gradient-to-tl from-[#FF2D55]/18 via-pink-200/25 to-transparent rounded-full blur-2xl" />

            {/* Organic Fluid Curved Waves inside Glass */}
            <svg 
              className="absolute inset-0 w-full h-full opacity-45 mix-blend-overlay"
              viewBox="0 0 350 720" 
              fill="none" 
              xmlns="http://www.w3.org/2000/svg"
              preserveAspectRatio="none"
            >
              <path 
                d="M-20,110 C80,75 160,170 260,120 C310,95 340,130 380,115 L380,-20 L-20,-20 Z" 
                fill="url(#glassPinkWave1)" 
              />
              <path 
                d="M-20,360 C90,300 180,420 280,340 C330,300 360,350 380,330 L380,220 C330,240 270,200 200,250 C120,300 50,240 -20,280 Z" 
                fill="url(#glassPinkWave2)" 
              />
              <path 
                d="M-20,560 C70,520 180,600 270,550 C320,520 350,550 380,540 L380,730 L-20,730 Z" 
                fill="url(#glassPinkWave3)" 
              />
              <defs>
                <linearGradient id="glassPinkWave1" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="#FF9EB5" stopOpacity="0.25" />
                </linearGradient>
                <linearGradient id="glassPinkWave2" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FF4B72" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.45" />
                </linearGradient>
                <linearGradient id="glassPinkWave3" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#FFA6BD" stopOpacity="0.3" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          {/* ======================================================= */}
          {/* 3. HEADER / USER PROFILE (EXACT MATCH REFERENCE)         */}
          {/* ======================================================= */}
          <div className="relative z-10 px-4 pt-3.5 pb-2.5 flex items-center justify-between border-b border-white/60">
            <div className="flex items-center gap-3 min-w-0">
              {/* Circular profile image with glowing liquid glass ring */}
              <div className="relative shrink-0">
                <div 
                  style={{
                    boxShadow: '0 4px 14px rgba(255, 45, 85, 0.32), inset 0 1px 1.5px rgba(255, 255, 255, 0.95)',
                  }}
                  className="w-[46px] h-[46px] rounded-full p-0.5 bg-gradient-to-tr from-pink-300 via-white to-rose-200 border border-white/95 overflow-hidden flex items-center justify-center"
                >
                  <img 
                    src={userPhoto} 
                    alt={userName}
                    className="w-full h-full object-cover rounded-full"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/arul.png';
                    }}
                  />
                </div>
                {/* Active Firebase status pulse dot */}
                <span 
                  className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white shadow-xs ${
                    isFirebaseConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
                  }`} 
                  title={isFirebaseConnected ? "Connected to Firebase" : "Connecting..."}
                />
              </div>

              {/* User Identity Details */}
              <div className="flex flex-col min-w-0 pr-1">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-[15px] font-black text-[#1E2238] tracking-tight leading-tight truncate">
                    {userName}
                  </h2>
                </div>
                
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[11px] font-bold font-mono text-[#FF2D55] leading-snug tracking-wide">
                    {userStaffId}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[8.5px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                    <CircleDot size={7} className="text-emerald-500 fill-emerald-500" />
                    Firebase Live
                  </span>
                </div>

                <p className="text-[10px] font-bold text-neutral-600/95 leading-tight truncate flex items-center gap-1 mt-0.5">
                  <span>{userRole}</span>
                  <span className="text-pink-400 font-black">•</span>
                  <span className="truncate">{branchDisplayName}</span>
                </p>
              </div>
            </div>

            {/* Circular Glass Close Button with Pink X */}
            <button
              onClick={onClose}
              style={{
                width: '32px',
                height: '32px',
                background: 'rgba(255, 255, 255, 0.70)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                boxShadow: '0 4px 12px rgba(255, 175, 195, 0.25), inset 0 1px 1.5px rgba(255, 255, 255, 0.95)',
              }}
              className="rounded-full border border-white/90 flex items-center justify-center text-[#FF2D55] hover:bg-white active:scale-95 transition-all cursor-pointer shrink-0"
              title="Close Summary"
              aria-label="Close Summary"
            >
              <X size={17} strokeWidth={2.8} className="text-[#FF2D55]" />
            </button>
          </div>

          {/* ======================================================= */}
          {/* DATE FILTER PILLS (Immediately below profile header)    */}
          {/* ======================================================= */}
          <div className="relative z-10 px-3.5 pt-2 pb-1">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {[
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                { id: 'all', label: 'All Time' },
              ].map((pill) => {
                const isSelected = activeFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    onClick={() => setActiveFilter(pill.id as DateFilterType)}
                    style={
                      isSelected
                        ? {
                            background: 'linear-gradient(135deg, #FF2D55 0%, #FF6584 100%)',
                            boxShadow: '0 3px 10px rgba(255, 45, 85, 0.35), inset 0 1px 1.5px rgba(255, 255, 255, 0.7)',
                          }
                        : {
                            background: 'rgba(255, 255, 255, 0.65)',
                            backdropFilter: 'blur(12px)',
                            WebkitBackdropFilter: 'blur(12px)',
                            boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.9)',
                          }
                    }
                    className={`px-3 py-1 rounded-full text-[10.5px] font-black shrink-0 transition-all border ${
                      isSelected
                        ? 'border-white/50 text-white'
                        : 'border-white/80 text-neutral-600 hover:text-[#FF2D55] hover:bg-white/90'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ======================================================= */}
          {/* 4. SCROLLABLE POPUP CONTENT (OVERFLOW ONLY INSIDE)      */}
          {/* ======================================================= */}
          <div 
            className="relative z-10 px-3.5 py-2 space-y-3 overflow-y-auto overscroll-contain flex-1"
            style={{
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
            }}
          >
            {/* ----------------------------------------------------- */}
            {/* SECTION 1: ATTENDANCE DETAIL                          */}
            {/* ----------------------------------------------------- */}
            <div 
              style={{
                background: 'rgba(255, 255, 255, 0.44)',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                boxShadow: '0 6px 20px rgba(255, 140, 180, 0.16), inset 0 1px 1.5px rgba(255, 255, 255, 0.9)',
              }}
              className="rounded-[22px] p-3 border border-white/80 relative"
            >
              {/* Header: Icon + Title + Month Navigator */}
              <div className="flex items-center justify-between pb-2 border-b border-white/50">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#FF2D55] to-rose-400 flex items-center justify-center shadow-xs">
                    <UserCheck size={13} className="text-white" strokeWidth={2.5} />
                  </div>
                  <span className="text-[12px] font-black text-[#1E2238] tracking-tight">
                    Attendance Detail
                  </span>
                </div>

                {/* Month Selector Pill */}
                <div className="flex items-center gap-1 bg-white/75 px-2 py-0.5 rounded-full border border-pink-200/60 shadow-2xs">
                  <button 
                    type="button"
                    onClick={handlePrevMonth}
                    className="text-neutral-500 hover:text-[#FF2D55] transition-colors p-0.5 cursor-pointer"
                    title="Previous Month"
                    aria-label="Previous Month"
                  >
                    <ChevronLeft size={11} strokeWidth={3} />
                  </button>
                  <span className="text-[10px] font-black font-mono text-[#FF2D55] px-1 tracking-tight">
                    {formatMonthDisplay(selectedMonth)}
                  </span>
                  <button 
                    type="button"
                    onClick={handleNextMonth}
                    className="text-neutral-500 hover:text-[#FF2D55] transition-colors p-0.5 cursor-pointer"
                    title="Next Month"
                    aria-label="Next Month"
                  >
                    <ChevronRight size={11} strokeWidth={3} />
                  </button>
                </div>
              </div>

              {/* 3 Metrics: Present Days, Absent Days, Late Days (From Firebase) */}
              <div className="grid grid-cols-3 gap-1.5 mt-2.5">
                {/* Present Days Card */}
                <div 
                  style={{
                    background: 'rgba(236, 253, 245, 0.65)',
                    boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.9), 0 2px 8px rgba(16, 185, 129, 0.12)',
                  }}
                  className="rounded-[15px] p-2 border border-emerald-300/60 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[8.5px] font-black text-emerald-800 uppercase tracking-wider">
                      Present
                    </span>
                    <div className="w-4 h-4 rounded-full bg-emerald-500/20 flex items-center justify-center">
                      <CheckCircle2 size={10} className="text-emerald-600" strokeWidth={2.5} />
                    </div>
                  </div>
                  <div className="mt-1 flex items-baseline gap-0.5">
                    <span className="text-[15px] font-black font-mono text-emerald-950 leading-tight">
                      {monthlyAttendanceStats.presentDays}
                    </span>
                    <span className="text-[9px] font-bold text-emerald-700">Days</span>
                  </div>
                </div>

                {/* Absent Days Card */}
                <div 
                  style={{
                    background: 'rgba(254, 242, 242, 0.65)',
                    boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.9), 0 2px 8px rgba(239, 68, 68, 0.12)',
                  }}
                  className="rounded-[15px] p-2 border border-rose-300/60 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[8.5px] font-black text-rose-800 uppercase tracking-wider">
                      Absent
                    </span>
                    <div className="w-4 h-4 rounded-full bg-rose-500/20 flex items-center justify-center">
                      <X size={10} className="text-rose-600" strokeWidth={2.8} />
                    </div>
                  </div>
                  <div className="mt-1 flex items-baseline gap-0.5">
                    <span className="text-[15px] font-black font-mono text-rose-950 leading-tight">
                      {monthlyAttendanceStats.absentDays}
                    </span>
                    <span className="text-[9px] font-bold text-rose-700">Days</span>
                  </div>
                </div>

                {/* Late Days Card */}
                <div 
                  style={{
                    background: 'rgba(254, 249, 195, 0.65)',
                    boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.9), 0 2px 8px rgba(245, 158, 11, 0.12)',
                  }}
                  className="rounded-[15px] p-2 border border-amber-300/60 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[8.5px] font-black text-amber-800 uppercase tracking-wider">
                      Late
                    </span>
                    <div className="w-4 h-4 rounded-full bg-amber-500/20 flex items-center justify-center">
                      <Clock size={10} className="text-amber-600" strokeWidth={2.5} />
                    </div>
                  </div>
                  <div className="mt-1 flex items-baseline gap-0.5">
                    <span className="text-[15px] font-black font-mono text-amber-950 leading-tight">
                      {monthlyAttendanceStats.lateDays}
                    </span>
                    <span className="text-[9px] font-bold text-amber-700">Days</span>
                  </div>
                </div>
              </div>

              {/* Monthly Attendance Performance Bar */}
              <div className="mt-2 bg-gradient-to-r from-pink-500/10 via-rose-500/10 to-pink-500/5 rounded-[15px] p-2 border border-pink-300/40 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-full bg-[#FF2D55] text-white flex items-center justify-center">
                    <Calendar size={10} strokeWidth={2.6} />
                  </div>
                  <span className="text-[10.5px] font-bold text-neutral-700">Monthly Attendance Rate</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-neutral-500">
                    ({monthlyAttendanceStats.totalDays} Days)
                  </span>
                  <span className="text-[12px] font-black font-mono text-[#FF2D55]">
                    {monthlyAttendanceStats.attendanceRate}%
                  </span>
                </div>
              </div>
            </div>

            {/* ----------------------------------------------------- */}
            {/* SECTION 2: SALES DETAIL                               */}
            {/* ----------------------------------------------------- */}
            <div 
              style={{
                background: 'rgba(255, 255, 255, 0.44)',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                boxShadow: '0 6px 20px rgba(255, 140, 180, 0.16), inset 0 1px 1.5px rgba(255, 255, 255, 0.9)',
              }}
              className="rounded-[22px] p-3 border border-white/80 relative"
            >
              {/* Header: Icon + Title + Billed Badge */}
              <div className="flex items-center justify-between pb-2 border-b border-white/50">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-pink-500 to-rose-400 flex items-center justify-center shadow-xs">
                    <ShoppingBag size={13} className="text-white" strokeWidth={2.5} />
                  </div>
                  <span className="text-[12px] font-black text-[#1E2238] tracking-tight">
                    Sales Detail
                  </span>
                </div>

                <div className="flex items-center gap-1 bg-pink-500/15 text-[#FF2D55] px-2 py-0.5 rounded-full border border-pink-500/25 text-[10px] font-black">
                  <span>{salesItemsSold} Items Sold</span>
                </div>
              </div>

              {/* Total Sales Big Banner */}
              <div className="mt-2.5 bg-gradient-to-r from-white/70 via-pink-50/50 to-white/70 rounded-[18px] p-2.5 border border-white/90 flex items-center justify-between shadow-2xs">
                <div>
                  <span className="text-[9.5px] font-bold text-neutral-500 block uppercase tracking-wider">
                    Total Sales Value
                  </span>
                  <div className="flex items-center text-[18px] font-black font-mono text-[#1E2238] mt-0.5 leading-none">
                    <span>₹{salesAmount.toLocaleString('en-IN')}</span>
                  </div>
                </div>
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#FF2D55] to-pink-400 text-white flex items-center justify-center shadow-xs">
                  <IndianRupee size={15} strokeWidth={2.6} />
                </div>
              </div>

              {/* 2-Pill Breakdown: Mobiles Sold & Accessories Sold */}
              <div className="grid grid-cols-2 gap-2 mt-2">
                {/* Mobiles Card */}
                <div className="bg-white/55 rounded-[15px] p-2 border border-white/70 flex items-center gap-2">
                  <div className="w-7 h-7 rounded-[11px] bg-sky-500/15 text-sky-600 flex items-center justify-center shrink-0">
                    <Smartphone size={13} strokeWidth={2.4} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[8.5px] font-bold text-neutral-500 uppercase tracking-wide block">
                      Mobiles
                    </span>
                    <p className="text-[13px] font-black font-mono text-[#1E2238] leading-tight">
                      {mobilesCount} <span className="text-[9px] font-bold text-neutral-500">Nos</span>
                    </p>
                  </div>
                </div>

                {/* Accessories Card */}
                <div className="bg-white/55 rounded-[15px] p-2 border border-white/70 flex items-center gap-2">
                  <div className="w-7 h-7 rounded-[11px] bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                    <Layers size={13} strokeWidth={2.4} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[8.5px] font-bold text-neutral-500 uppercase tracking-wide block">
                      Accessories
                    </span>
                    <p className="text-[13px] font-black font-mono text-[#1E2238] leading-tight">
                      {accessoriesCount} <span className="text-[9px] font-bold text-neutral-500">Nos</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* ----------------------------------------------------- */}
            {/* SECTION 3: SERVICE PROGRESS (3-CARD STAT PIPELINE)    */}
            {/* ----------------------------------------------------- */}
            <div 
              style={{
                background: 'rgba(255, 255, 255, 0.44)',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                boxShadow: '0 6px 20px rgba(255, 140, 180, 0.16), inset 0 1px 1.5px rgba(255, 255, 255, 0.9)',
              }}
              className="rounded-[22px] p-3 border border-white/80 relative"
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-2 border-b border-white/50">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-rose-500 to-pink-500 flex items-center justify-center shadow-xs">
                    <Wrench size={13} className="text-white" strokeWidth={2.5} />
                  </div>
                  <span className="text-[12px] font-black text-[#1E2238] tracking-tight">
                    Service Progress
                  </span>
                </div>

                <div className="flex items-center gap-1 bg-white/70 px-2 py-0.5 rounded-full border border-white/80 text-[10px] font-bold text-neutral-600">
                  <span>Handled by User</span>
                </div>
              </div>

              {/* 3 Pipeline Cards: Created, Attended, Delivered */}
              <div className="grid grid-cols-3 gap-2 mt-2.5 text-center">
                {/* 1. Created */}
                <div className="bg-gradient-to-b from-orange-50/70 to-white/70 rounded-[16px] p-2 border border-orange-200/50 flex flex-col items-center">
                  <div className="w-6 h-6 rounded-full bg-orange-500/15 text-orange-600 flex items-center justify-center mb-1">
                    <FileText size={12} strokeWidth={2.4} />
                  </div>
                  <span className="text-[16px] font-black font-mono text-[#1E2238] leading-none">
                    {servicesCreated}
                  </span>
                  <span className="text-[9px] font-bold text-orange-700 mt-1 uppercase tracking-wider">
                    Created
                  </span>
                </div>

                {/* 2. Attended */}
                <div className="bg-gradient-to-b from-blue-50/70 to-white/70 rounded-[16px] p-2 border border-blue-200/50 flex flex-col items-center">
                  <div className="w-6 h-6 rounded-full bg-blue-500/15 text-blue-600 flex items-center justify-center mb-1">
                    <Settings size={12} strokeWidth={2.4} />
                  </div>
                  <span className="text-[16px] font-black font-mono text-[#1E2238] leading-none">
                    {servicesAttended}
                  </span>
                  <span className="text-[9px] font-bold text-blue-700 mt-1 uppercase tracking-wider">
                    Attended
                  </span>
                </div>

                {/* 3. Delivered */}
                <div className="bg-gradient-to-b from-emerald-50/70 to-white/70 rounded-[16px] p-2 border border-emerald-200/50 flex flex-col items-center">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center mb-1">
                    <CheckCircle2 size={12} strokeWidth={2.4} />
                  </div>
                  <span className="text-[16px] font-black font-mono text-[#1E2238] leading-none">
                    {servicesDelivered}
                  </span>
                  <span className="text-[9px] font-bold text-emerald-700 mt-1 uppercase tracking-wider">
                    Delivered
                  </span>
                </div>
              </div>
            </div>

            {/* ----------------------------------------------------- */}
            {/* SECTION 4: TOTAL BUSINESS (GRAND REVENUE SUMMARY)     */}
            {/* ----------------------------------------------------- */}
            <div 
              style={{
                background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.65), rgba(255, 240, 245, 0.55))',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                boxShadow: '0 8px 24px rgba(255, 120, 160, 0.20), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
              }}
              className="rounded-[22px] p-3 border border-pink-200/80 relative"
            >
              <div className="flex items-center justify-between pb-1.5 border-b border-pink-100">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-full bg-[#FF2D55] text-white flex items-center justify-center shadow-xs">
                    <TrendingUp size={13} strokeWidth={2.5} />
                  </div>
                  <span className="text-[12px] font-black text-[#1E2238] tracking-tight">
                    Total Business Generated
                  </span>
                </div>
                <span className="text-[9.5px] font-bold text-neutral-500">Sales + Service</span>
              </div>

              {/* Big Grand Total */}
              <div className="mt-2 flex items-center justify-between">
                <div>
                  <span className="text-[9px] font-bold text-neutral-500 uppercase tracking-wider block">
                    Combined Revenue
                  </span>
                  <span className="text-[20px] font-black font-mono text-[#FF2D55] leading-tight">
                    ₹{grandTotalRevenue.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="text-right text-[10px] font-bold text-neutral-600">
                  <p>Sales: <span className="font-mono text-[#1E2238] font-bold">₹{salesAmount.toLocaleString('en-IN')}</span></p>
                  <p className="mt-0.5">Service: <span className="font-mono text-[#1E2238] font-bold">₹{serviceRevenue.toLocaleString('en-IN')}</span></p>
                </div>
              </div>
            </div>

            {/* ----------------------------------------------------- */}
            {/* SECTION 5: ACTION BUTTONS (LIQUID GLASS BUTTONS)       */}
            {/* ----------------------------------------------------- */}
            <div className="pt-0.5 flex flex-col gap-2">
              {/* Primary Action Button: View Full Performance Analytics */}
              <button
                onClick={() => {
                  onClose();
                  if (onViewDetailedReports) {
                    onViewDetailedReports();
                  }
                }}
                style={{
                  background: 'linear-gradient(135deg, rgba(255, 45, 85, 0.92), rgba(255, 105, 140, 0.88))',
                  backdropFilter: 'blur(16px)',
                  boxShadow: '0 8px 24px rgba(255, 45, 85, 0.35), inset 0 1px 1.5px rgba(255, 255, 255, 0.65)',
                }}
                className="w-full py-2.5 px-3 rounded-[18px] border border-white/50 text-white font-black text-[12px] flex items-center justify-center gap-1.5 active:scale-98 transition-all cursor-pointer shadow-md"
              >
                <span>View Full Performance Analytics</span>
                <ChevronRight size={15} strokeWidth={2.8} />
              </button>

              {/* Secondary Close Button */}
              <button
                onClick={onClose}
                style={{
                  background: 'rgba(255, 255, 255, 0.60)',
                  backdropFilter: 'blur(16px)',
                  boxShadow: 'inset 0 1px 1.5px rgba(255, 255, 255, 0.85)',
                }}
                className="w-full py-2 px-3 rounded-[16px] border border-white/80 text-neutral-700 font-bold text-[11px] hover:bg-white/80 active:scale-98 transition-all cursor-pointer text-center"
              >
                Done
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default UserPerformanceSummaryPopup;

