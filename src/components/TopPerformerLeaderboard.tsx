import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  ChevronsUp,
  ShoppingCart,
  Wrench,
  Target,
  BarChart2,
  Calendar,
  Sparkles,
  CheckCircle2,
  Check,
} from 'lucide-react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  useRealtimeData,
  normalizeCanonicalBranch,
  resolveStaffDefaultAvatar,
  canonicalizeStaffId,
} from '../context/RealtimeDataContext';
import {
  getServiceReceivedDate,
  getStaffServicePointsBreakdown,
  getCanonicalStaffKey,
  isTxnAssignedToStaff,
  mergeTransactionsAndServiceJobs,
} from '../utils/serviceLifecycle';
import { getStaffCutout } from './settings/SettingsSubpageShell';

const krishnaImg = '/krishna.png';
const arulImg = '/arul.png';
const lokeshImg = '/lokesh.png';
const dhineshImg = '/dhinesh.png';

export interface TopPerformerLeaderboardProps {
  currentUser?: any;
  transactions?: any[];
  selectedBranch?: string;
  onOpenStaffPerformance?: (staffId?: string) => void;
  onOpenLeaderboardPage?: () => void;
}

function parseAnyDate(raw: any): Date | null {
  if (!raw) return null;
  if (raw instanceof Date && !isNaN(raw.getTime())) return raw;
  if (typeof raw === 'object' && raw !== null) {
    if ('toDate' in raw && typeof raw.toDate === 'function') {
      try {
        const d = raw.toDate();
        if (!isNaN(d.getTime())) return d;
      } catch {
        // ignore
      }
    }
    if ('seconds' in raw && typeof raw.seconds === 'number') {
      const d = new Date(raw.seconds * 1000);
      if (!isNaN(d.getTime())) return d;
    }
  }
  if (typeof raw === 'string') {
    const clean = raw.trim().split('•')[0].trim();
    const ymd = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) {
      const y = parseInt(ymd[1], 10);
      const m = parseInt(ymd[2], 10) - 1;
      const day = parseInt(ymd[3], 10);
      const d = new Date(y, m, day, 12, 0, 0);
      if (!isNaN(d.getTime())) return d;
    }
    const dmy = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      const day = parseInt(dmy[1], 10);
      const m = parseInt(dmy[2], 10) - 1;
      const y = parseInt(dmy[3], 10);
      const d = new Date(y, m, day, 12, 0, 0);
      if (!isNaN(d.getTime())) return d;
    }
    const d = new Date(clean);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

function formatStaffDisplayName(rawName: string): string {
  const lower = (rawName || '').trim().toLowerCase();
  if (lower === 'logesh' || lower === 'lokesh') return 'Lokesh';
  if (lower === 'dinesh' || lower === 'dhinesh') return 'Dhinesh';
  if (lower === 'arul' || lower === 'arun') return 'Arul';
  if (lower === 'krishna') return 'Krishna';
  return rawName || 'Staff';
}

// Golden Laurel Wreath flanking the 1st Place Champion Frame
const ChampionGoldLaurel: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 180 140"
    fill="none"
    className={`pointer-events-none select-none ${className}`}
  >
    <defs>
      <linearGradient id="champLaurelGold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="45%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    {/* Left Laurel Branch */}
    <path
      d="M42 122 C20 98 16 62 30 30"
      stroke="url(#champLaurelGold)"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <path d="M37 114 C23 111 18 101 25 95 C33 99 36 108 37 114 Z" fill="url(#champLaurelGold)" />
    <path d="M29 98 C16 93 12 82 20 77 C28 81 29 91 29 98 Z" fill="url(#champLaurelGold)" />
    <path d="M24 80 C12 73 10 61 19 57 C26 62 26 72 24 80 Z" fill="url(#champLaurelGold)" />
    <path d="M24 61 C14 52 15 40 24 37 C30 43 28 53 24 61 Z" fill="url(#champLaurelGold)" />
    <path d="M28 43 C22 33 25 22 34 21 C38 28 35 37 28 43 Z" fill="url(#champLaurelGold)" />

    {/* Right Laurel Branch */}
    <path
      d="M138 122 C160 98 164 62 150 30"
      stroke="url(#champLaurelGold)"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <path d="M143 114 C157 111 162 101 155 95 C147 99 144 108 143 114 Z" fill="url(#champLaurelGold)" />
    <path d="M151 98 C164 93 168 82 160 77 C152 81 151 91 151 98 Z" fill="url(#champLaurelGold)" />
    <path d="M156 80 C168 73 170 61 161 57 C154 62 154 72 156 80 Z" fill="url(#champLaurelGold)" />
    <path d="M156 61 C166 52 165 40 156 37 C150 43 152 53 156 61 Z" fill="url(#champLaurelGold)" />
    <path d="M152 43 C158 33 155 22 146 21 C142 28 145 37 152 43 Z" fill="url(#champLaurelGold)" />
  </svg>
);

// 3D Gold Crown with Center Star
const PodiumGoldCrown: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 64 44" fill="none" className={className}>
    <defs>
      <linearGradient id="podGoldCrown" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="45%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    <path
      d="M8 34 L13 14 L24 23 L32 8 L40 23 L51 14 L56 34 Z"
      fill="url(#podGoldCrown)"
      stroke="#FEF9C3"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <rect x="7" y="34" width="50" height="5" rx="2.5" fill="#B45309" stroke="#FDE047" strokeWidth="1" />
    <circle cx="13" cy="12" r="2.8" fill="#FDE047" stroke="#B45309" strokeWidth="1" />
    <circle cx="32" cy="6" r="3.2" fill="#FEF08A" stroke="#B45309" strokeWidth="1" />
    <circle cx="51" cy="12" r="2.8" fill="#FDE047" stroke="#B45309" strokeWidth="1" />
    {/* White Star in Center of Crown */}
    <path
      d="M32 18 L33.6 22.2 L38 22.5 L34.5 25.2 L35.6 29.5 L32 27 L28.4 29.5 L29.5 25.2 L26 22.5 L30.4 22.2 Z"
      fill="#FFFFFF"
    />
  </svg>
);

// 3D Silver Crown with Center Star
const PodiumSilverCrown: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 64 44" fill="none" className={className}>
    <defs>
      <linearGradient id="podSilverCrown" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="50%" stopColor="#93C5FD" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
    </defs>
    <path
      d="M8 34 L13 14 L24 23 L32 8 L40 23 L51 14 L56 34 Z"
      fill="url(#podSilverCrown)"
      stroke="#FFFFFF"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <rect x="7" y="34" width="50" height="5" rx="2.5" fill="#475569" stroke="#E2E8F0" strokeWidth="1" />
    <circle cx="13" cy="12" r="2.6" fill="#E2E8F0" stroke="#475569" strokeWidth="1" />
    <circle cx="32" cy="6" r="3" fill="#FFFFFF" stroke="#475569" strokeWidth="1" />
    <circle cx="51" cy="12" r="2.6" fill="#E2E8F0" stroke="#475569" strokeWidth="1" />
    <path
      d="M32 18.5 L33.4 22.2 L37.3 22.5 L34.2 24.9 L35.2 28.7 L32 26.5 L28.8 28.7 L29.8 24.9 L26.7 22.5 L30.6 22.2 Z"
      fill="#FFFFFF"
    />
  </svg>
);

// 3D Bronze Crown with Center Star
const PodiumBronzeCrown: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 64 44" fill="none" className={className}>
    <defs>
      <linearGradient id="podBronzeCrown" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FED7AA" />
        <stop offset="50%" stopColor="#FB923C" />
        <stop offset="100%" stopColor="#9A3412" />
      </linearGradient>
    </defs>
    <path
      d="M8 34 L13 14 L24 23 L32 8 L40 23 L51 14 L56 34 Z"
      fill="url(#podBronzeCrown)"
      stroke="#FFEDD5"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <rect x="7" y="34" width="50" height="5" rx="2.5" fill="#7C2D12" stroke="#FDBA74" strokeWidth="1" />
    <circle cx="13" cy="12" r="2.6" fill="#FFEDD5" stroke="#9A3412" strokeWidth="1" />
    <circle cx="32" cy="6" r="3" fill="#FFF7ED" stroke="#9A3412" strokeWidth="1" />
    <circle cx="51" cy="12" r="2.6" fill="#FFEDD5" stroke="#9A3412" strokeWidth="1" />
    <path
      d="M32 18.5 L33.4 22.2 L37.3 22.5 L34.2 24.9 L35.2 28.7 L32 26.5 L28.8 28.7 L29.8 24.9 L26.7 22.5 L30.6 22.2 Z"
      fill="#FFFFFF"
    />
  </svg>
);

export const TopPerformerLeaderboard: React.FC<TopPerformerLeaderboardProps> = ({
  currentUser,
  transactions = [],
  onOpenStaffPerformance,
}) => {
  const {
    staffDirectory,
    needs: firestoreNeeds,
    allMergedTransactions,
  } = useRealtimeData();

  // Ensure both branches' transactions, service_jobs, and needs are loaded
  // even when viewed by a single-branch staff account so all 4 staff have live points.
  const [globalTxns, setGlobalTxns] = useState<any[]>([]);
  const [globalServiceJobs, setGlobalServiceJobs] = useState<any[]>([]);
  const [globalNeeds, setGlobalNeeds] = useState<any[]>([]);

  const { isAuthenticated } = useAuth();

  const isAdminUser =
    String(currentUser?.role || '').toLowerCase() === 'admin' ||
    String(currentUser?.id || '').toLowerCase() === 'admin001' ||
    String(currentUser?.staffId || '').toLowerCase() === 'admin001' ||
    String(currentUser?.staffId || '').toLowerCase() === 'adm001';

  useEffect(() => {
    if (isAdminUser || !isAuthenticated || !auth.currentUser) {
      setGlobalTxns([]);
      setGlobalServiceJobs([]);
      setGlobalNeeds([]);
      return;
    }
    const unsubs: Array<() => void> = [];
    unsubs.push(
      onSnapshot(
        query(collection(db, 'transactions'), limit(1500)),
        (snap) => {
          setGlobalTxns(snap.docs.map((d) => ({ id: d.id, _docId: d.id, ...d.data() })));
        },
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'service_jobs'), limit(1500)),
        (snap) => {
          setGlobalServiceJobs(snap.docs.map((d) => ({ id: d.id, _docId: d.id, ...d.data() })));
        },
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'needs'), limit(500)),
        (snap) => {
          setGlobalNeeds(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        () => {}
      )
    );
    return () => {
      unsubs.forEach((u) => {
        try {
          u();
        } catch {
          // ignore
        }
      });
    };
  }, [isAdminUser, isAuthenticated]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const now = new Date();
    return `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
  });
  const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState<boolean>(false);
  const [isListOpen, setIsListOpen] = useState<boolean>(false);

  const leaderboardTopRef = useRef<HTMLDivElement>(null);
  const rankingTableRef = useRef<HTMLDivElement>(null);

  // Open/hide list strictly via the View List / Hide List button
  const handleToggleList = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!isListOpen) {
      setIsListOpen(true);
      setTimeout(() => {
        rankingTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 90);
    } else {
      setIsListOpen(false);
    }
  };

  // Combine both branches (Koliyanur + Valavanur) so all 4 staff members are always included
  // in the leaderboard, showing Top 3 on the podium and all 4 staff in the ranking list.
  const allStaff = useMemo(() => {
    return staffDirectory
      .filter((u) => {
        const roleStr = String(u.role || '').toLowerCase();
        const stId = String(u.staffId || u.id || '').toUpperCase();
        if (
          roleStr === 'admin' ||
          stId === 'ADM001' ||
          stId === 'ADMIN001' ||
          String(u.name || '').toLowerCase().includes('manimaran')
        ) {
          return false;
        }
        if (u.status === false) return false;
        return true;
      })
      .map((u) => {
        const bNorm = normalizeCanonicalBranch(u.branch);
        const branchKey = bNorm === 'branch_2' ? 'valavanur' : 'koliyanur';
        const canonicalId = canonicalizeStaffId(u.staffId || u.id);
        const displayName = formatStaffDisplayName(u.name);
        const defaultTarget =
          canonicalId === 'STF002'
            ? 5000
            : canonicalId === 'STF004'
            ? 70000
            : canonicalId === 'STF001'
            ? 180000
            : 110000;

        return {
          id: canonicalId,
          staffId: canonicalId,
          name: displayName,
          rawName: u.name,
          role: 'Staff',
          designation: u.designation || 'Service Technician',
          branch: u.branch,
          branchKey,
          branchName: branchKey === 'valavanur' ? 'Valavanur Branch' : 'Koliyanur Branch',
          mobile: u.mobile || '9789672513',
          monthlyTarget:
            Number(u.monthlyTarget) > 0 ? Number(u.monthlyTarget) : defaultTarget,
          avatar: getStaffCutout({
            name: displayName,
            staffId: canonicalId,
            profileImage:
              u.profileImage || resolveStaffDefaultAvatar(canonicalId || u.name, u.role),
          }),
        };
      });
  }, [staffDirectory]);

  // Combined source of transactions + service_jobs across both branches
  const effectiveTransactions = useMemo(() => {
    if (!isAdminUser && (globalTxns.length > 0 || globalServiceJobs.length > 0)) {
      return mergeTransactionsAndServiceJobs(globalTxns as any, globalServiceJobs);
    }
    return allMergedTransactions.length > 0 ? allMergedTransactions : transactions || [];
  }, [isAdminUser, globalTxns, globalServiceJobs, allMergedTransactions, transactions]);

  const effectiveNeeds = useMemo(() => {
    if (!isAdminUser && globalNeeds.length > 0) {
      return globalNeeds;
    }
    return firestoreNeeds;
  }, [isAdminUser, globalNeeds, firestoreNeeds]);

  // Dynamic available months from real transactions + recent calendar months
  const availableMonthsList = useMemo(() => {
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const monthsMap = new Map<string, { id: string; label: string }>();

    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
      monthsMap.set(ym, { id: ym, label });
    }

    effectiveTransactions.forEach((t) => {
      const d =
        getServiceReceivedDate(t) ||
        parseAnyDate(t.date) ||
        parseAnyDate(t.createdAt);
      if (d) {
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (!monthsMap.has(ym)) {
          const label = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
          monthsMap.set(ym, { id: ym, label });
        }
      }
    });

    return Array.from(monthsMap.values()).sort((a, b) => b.id.localeCompare(a.id));
  }, [effectiveTransactions]);

  // Determine current active target YYYY-MM
  const targetYM = useMemo(() => {
    const found = availableMonthsList.find(
      (m) => m.label === selectedMonth || m.id === selectedMonth
    );
    if (found) return found.id;
    const parts = selectedMonth.split(' ');
    if (parts.length === 2) {
      const mIdx = [
        'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
      ].indexOf(parts[0]);
      if (mIdx >= 0) return `${parts[1]}-${String(mIdx + 1).padStart(2, '0')}`;
    }
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, [selectedMonth, availableMonthsList]);

  // Dynamic ranking calculations strictly from REAL Firestore data across both branches
  const rankedStaff = useMemo(() => {
    const calculated = allStaff.map((staff) => {
      // 1. Real Sales matching this staff & month
      const staffSales = effectiveTransactions.filter((t) => {
        const isSale =
          t.category === 'Sales' ||
          t.type === 'sale' ||
          t.isSale ||
          String(t.id || '').startsWith('INV');
        if (!isSale) return false;
        const d = parseAnyDate(t.date) || parseAnyDate(t.createdAt);
        if (!d) return false;
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (ym !== targetYM) return false;
        return isTxnAssignedToStaff(t, staff);
      });

      const realSalesAmount = staffSales.reduce(
        (sum, t) => sum + (Number(t.price || t.amount || (t as any).total) || 0),
        0
      );

      // 2. Real Services matching this staff & month
      const staffServices = effectiveTransactions.filter((t) => {
        const isSale =
          t.type === 'sale' ||
          t.isSale ||
          String(t.id || '').toUpperCase().startsWith('INV') ||
          String(t.id || '').toUpperCase().startsWith('ORD');
        if (isSale) return false;

        const isSrv =
          t.category === 'Service' ||
          String(t.id || '').startsWith('SRV') ||
          String(t.id || '').startsWith('JS') ||
          t.type === 'service';
        if (!isSrv) return false;
        const d =
          getServiceReceivedDate(t) ||
          parseAnyDate(t.receivedDate) ||
          parseAnyDate(t.date) ||
          parseAnyDate(t.createdAt);
        if (!d) return false;
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (ym !== targetYM) return false;
        return isTxnAssignedToStaff(t, staff);
      });

      const realServiceCount = staffServices.length;

      // Mobile service point calculation strictly according to existing formula:
      // - Delivered: 2 pts
      // - Ready: 1.5 pts
      // - Failed or Return: 1 pt
      // - In-Progress (Received, Checking, Repairing): 0.5 pt
      const srvBreakdown = getStaffServicePointsBreakdown(staffServices);

      // 3. Real completed needs matching staff (1 point per completed need)
      const staffNeeds = effectiveNeeds.filter((n: any) => {
        const nDate =
          parseAnyDate(n.completedAt) ||
          parseAnyDate(n.deliveredAt) ||
          parseAnyDate(n.date) ||
          parseAnyDate(n.createdAt);
        if (nDate) {
          const ym = `${nDate.getFullYear()}-${String(nDate.getMonth() + 1).padStart(2, '0')}`;
          if (ym !== targetYM) return false;
        }

        const staffKey =
          getCanonicalStaffKey(staff.name) ||
          getCanonicalStaffKey(staff.staffId || staff.id);
        const sName = staff.name.toLowerCase().trim();
        const firstName = sName.split(' ')[0];
        const sId = String(staff.staffId || staff.id || '').toLowerCase().trim();
        const assigned = String(
          n.deliveredBy || n.requestedBy || n.assignedTo || n.staffName || ''
        )
          .toLowerCase()
          .trim();
        const assignedKey =
          getCanonicalStaffKey(assigned) || getCanonicalStaffKey(n.staffId);

        if (staffKey && assignedKey && staffKey === assignedKey) return true;
        if (sId && (assigned.includes(sId) || String(n.staffId || '').toLowerCase() === sId)) {
          return true;
        }
        if (
          sName &&
          (assigned.includes(sName) ||
            (firstName.length >= 3 && assigned.includes(firstName)))
        ) {
          return true;
        }
        return false;
      });

      const realCompletedNeeds = staffNeeds.filter((n: any) => {
        const st = String(n.status || '').toLowerCase().trim();
        return st === 'delivered' || st === 'purchased' || st === 'completed';
      }).length;

      // Existing Points Calculation System
      const deliveredPoints = srvBreakdown.deliveredCount * 2;
      const readyPoints = srvBreakdown.readyCount * 1.5;
      const returnFailedPoints = srvBreakdown.returnFailedCount * 1;
      const inProgressPoints = srvBreakdown.inProgressCount * 0.5;
      const needsPoints = realCompletedNeeds * 1;
      const points = Number(
        (
          deliveredPoints +
          readyPoints +
          returnFailedPoints +
          inProgressPoints +
          needsPoints
        ).toFixed(1)
      );

      const target = staff.monthlyTarget || 5000;
      const achieved =
        target > 0 ? Math.round((realSalesAmount / target) * 1000) / 10 : 0;

      return {
        ...staff,
        sales: realSalesAmount,
        service: realServiceCount,
        deliveredCount: srvBreakdown.deliveredCount,
        readyCount: srvBreakdown.readyCount,
        returnFailedCount: srvBreakdown.returnFailedCount,
        inProgressCount: srvBreakdown.inProgressCount,
        needsCompleted: realCompletedNeeds,
        target,
        achieved,
        deliveredPoints,
        readyPoints,
        returnFailedPoints,
        inProgressPoints,
        needsPoints,
        points,
      };
    });

    // Strictly sort by actual points descending, then services, then sales
    calculated.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.service !== a.service) return b.service - a.service;
      if (b.sales !== a.sales) return b.sales - a.sales;
      return a.name.localeCompare(b.name);
    });

    return calculated.map((staff, idx) => ({
      ...staff,
      rank: idx + 1,
    }));
  }, [allStaff, effectiveTransactions, effectiveNeeds, targetYM]);

  // Summary Metrics Bar strictly from actual live data
  const summaryMetrics = useMemo(() => {
    const totalSales = rankedStaff.reduce((sum, s) => sum + s.sales, 0);
    const totalService = rankedStaff.reduce((sum, s) => sum + s.service, 0);
    const totalTarget = rankedStaff.reduce((sum, s) => sum + s.target, 0);
    const achieved =
      totalTarget > 0 ? Math.round((totalSales / totalTarget) * 1000) / 10 : 0;

    return {
      totalSales,
      totalService,
      totalTarget: totalTarget > 0 ? totalTarget : 75000,
      achieved,
    };
  }, [rankedStaff]);

  // Top 3 for podium across both branches
  const top1 = rankedStaff[0];
  const top2 = rankedStaff[1];
  const top3 = rankedStaff[2];

  const getAvatar = (staff?: any) => {
    if (!staff) return lokeshImg;
    if (staff.avatar) return staff.avatar;
    const n = String(staff.name || '').toLowerCase();
    if (n.includes('krishna')) return krishnaImg;
    if (n.includes('lokesh') || n.includes('logesh')) return lokeshImg;
    if (n.includes('dhinesh') || n.includes('dinesh')) return dhineshImg;
    if (n.includes('arul')) return arulImg;
    return lokeshImg;
  };

  return (
    <section
      ref={leaderboardTopRef}
      className="w-full max-w-[400px] mx-auto select-none text-left"
      aria-label="Staff Performance Leaderboard"
    >
      {/* ========================================================= */}
      {/* MAIN LEADERBOARD LIQUID GLASS CONTAINER                   */}
      {/* ========================================================= */}
      <div className="w-[380px] -ml-[8px] rounded-[28px] bg-gradient-to-b from-[#FFE6EE] via-[#FFF4F7] to-[#FFEAF1] border-[1.5px] border-white/95 shadow-[0_16px_40px_rgba(244,63,94,0.22),inset_0_1.5px_2px_rgba(255,255,255,0.95)] pb-3.5 relative overflow-hidden">
        {/* ======================================================= */}
        {/* 1. CURVED CRIMSON HEADER RIBBON + MONTH SELECTOR        */}
        {/* ======================================================= */}
        <div className="relative w-full pt-3 pb-2 px-3.5 z-40">
          {/* Top-Left Sweeping Crimson Wave Banner SVG */}
          <svg
            viewBox="0 0 400 112"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute top-0 left-0 w-full h-[106px] pointer-events-none select-none z-0"
          >
            <defs>
              <linearGradient id="lbHeaderWaveGrad" x1="0%" y1="0%" x2="100%" y2="80%">
                <stop offset="0%" stopColor="#D90429" />
                <stop offset="55%" stopColor="#B8061C" />
                <stop offset="100%" stopColor="#7A0412" />
              </linearGradient>
              <linearGradient id="lbHeaderEdgeGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FDA4AF" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#FDA4AF" stopOpacity="0.3" />
              </linearGradient>
            </defs>
            <path
              d="M0,0 L272,0 C235,10 208,76 132,93 C74,106 32,88 0,108 Z"
              fill="url(#lbHeaderWaveGrad)"
            />
            <path
              d="M0,108 C32,88 74,106 132,93 C208,76 235,10 272,0"
              fill="none"
              stroke="url(#lbHeaderEdgeGlow)"
              strokeWidth="2.4"
            />
          </svg>

          <div className="relative z-20 flex items-start justify-between gap-2">
            {/* Left: Gold Trophy with Laurel Wreath + Title & Subtitle */}
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Golden Trophy + Laurel Wreath Emblem */}
              <div className="w-11 h-11 shrink-0 flex items-center justify-center group-hover:scale-105 transition-transform">
                <svg viewBox="0 0 64 60" fill="none" className="w-11 h-11 drop-shadow-[0_3px_6px_rgba(0,0,0,0.3)]">
                  <defs>
                    <linearGradient id="hdrTrophyGold" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FEF08A" />
                      <stop offset="45%" stopColor="#FACC15" />
                      <stop offset="100%" stopColor="#D97706" />
                    </linearGradient>
                  </defs>
                  {/* Left & Right Laurel Leaves */}
                  <path
                    d="M16 46 C8 36 7 22 14 11"
                    stroke="url(#hdrTrophyGold)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path d="M13 40 C7 38 6 33 10 30 C13 32 14 36 13 40 Z" fill="url(#hdrTrophyGold)" />
                  <path d="M10 30 C5 27 5 22 9 20 C12 22 12 27 10 30 Z" fill="url(#hdrTrophyGold)" />
                  <path d="M11 20 C8 16 9 11 13 10 C15 13 14 17 11 20 Z" fill="url(#hdrTrophyGold)" />

                  <path
                    d="M48 46 C56 36 57 22 50 11"
                    stroke="url(#hdrTrophyGold)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path d="M51 40 C57 38 58 33 54 30 C51 32 50 36 51 40 Z" fill="url(#hdrTrophyGold)" />
                  <path d="M54 30 C59 27 59 22 55 20 C52 22 52 27 54 30 Z" fill="url(#hdrTrophyGold)" />
                  <path d="M53 20 C56 16 55 11 51 10 C49 13 50 17 53 20 Z" fill="url(#hdrTrophyGold)" />

                  {/* Trophy Handles */}
                  <path
                    d="M21 15 H16 C15 22 18 27 23 28"
                    stroke="url(#hdrTrophyGold)"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M43 15 H48 C49 22 46 27 41 28"
                    stroke="url(#hdrTrophyGold)"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  {/* Trophy Cup */}
                  <path
                    d="M20 11 H44 V23 C44 31 38.5 36 32 36 C25.5 36 20 31 20 23 V11 Z"
                    fill="url(#hdrTrophyGold)"
                  />
                  {/* Center White Star */}
                  <path
                    d="M32 16 L33.6 20.2 L38 20.5 L34.5 23.2 L35.6 27.5 L32 25 L28.4 27.5 L29.5 23.2 L26 20.5 L30.4 20.2 Z"
                    fill="#FFFBEB"
                  />
                  {/* Stem & Pedestal Base */}
                  <rect x="29.5" y="36" width="5" height="7" rx="1" fill="url(#hdrTrophyGold)" />
                  <rect x="23" y="43" width="18" height="4.5" rx="2" fill="url(#hdrTrophyGold)" />
                </svg>
              </div>

              <div className="min-w-0">
                <h2 className="text-[15px] sm:text-[16px] font-black text-white leading-[1.08] tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">
                  Staff Performance
                </h2>
                <div className="text-[15px] sm:text-[16px] font-black text-[#FDE047] leading-[1.08] tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
                  Leaderboard
                </div>
                <p className="text-[10px] font-semibold text-white/95 leading-none mt-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)]">
                  {selectedMonth} Performance
                </p>
              </div>
            </div>

            {/* Right: Month & Year Selector Pill */}
            <div className="relative z-50 shrink-0 mt-0.5">
              <button
                type="button"
                data-no-scroll="true"
                onClick={() => setIsMonthDropdownOpen(!isMonthDropdownOpen)}
                className="px-3 py-1.5 rounded-full bg-white/95 hover:bg-white border border-white shadow-[0_4px_14px_rgba(227,6,19,0.14)] text-[#0F172A] text-[11px] font-black flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                <Calendar size={13} className="text-[#E30613] shrink-0" strokeWidth={2.4} />
                <span className="tracking-tight whitespace-nowrap">{selectedMonth}</span>
                <ChevronDown
                  size={13}
                  strokeWidth={2.5}
                  className={`text-[#334155] transition-transform ${
                    isMonthDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {isMonthDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-[90]"
                      onClick={() => setIsMonthDropdownOpen(false)}
                    />
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: -6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -6 }}
                      transition={{ duration: 0.15, ease: 'easeOut' }}
                      className="absolute right-0 top-10 z-[100] w-40 bg-white/98 backdrop-blur-2xl border border-rose-200/90 rounded-2xl p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.22)] space-y-0.5 max-h-56 overflow-y-auto"
                    >
                      {availableMonthsList.map((m) => {
                        const isSelected =
                          m.label === selectedMonth || m.id === selectedMonth;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            data-no-scroll="true"
                            onClick={() => {
                              setSelectedMonth(m.label);
                              setIsMonthDropdownOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-xl text-left text-[11px] font-bold flex items-center justify-between cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-rose-50 text-[#E30613] font-black'
                                : 'text-slate-700 hover:bg-rose-50/50'
                            }`}
                          >
                            <span>{m.label}</span>
                            {isSelected && (
                              <Check size={12} className="text-[#E30613] stroke-[3]" />
                            )}
                          </button>
                        );
                      })}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* ======================================================= */}
        {/* 2. TOP 3 PERFORMERS 3D PODIUM STAGE (2 BRANCHES COMBINED)*/}
        {/* ======================================================= */}
        <div className="relative z-10 pt-1 pb-2 px-2.5">
          {/* Faint Decorative Crown Watermark in Upper-Right Background */}
          <svg
            viewBox="0 0 64 44"
            fill="currentColor"
            aria-hidden="true"
            className="absolute right-4 top-2 w-18 h-14 text-[#D90429]/[0.05] rotate-12 pointer-events-none select-none"
          >
            <path d="M6 36 L12 14 L24 24 L32 6 L40 24 L52 14 L58 36 Z" />
          </svg>

          <AnimatePresence mode="wait">
            <motion.div
              key={selectedMonth}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="flex items-end justify-center gap-1.5 pt-1"
            >
              {/* ---------------- 2nd PLACE (LEFT - SILVER PODIUM) ---------------- */}
              {top2 && (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenStaffPerformance?.(top2.staffId);
                  }}
                  className={`flex-1 min-w-0 flex flex-col items-center group ${onOpenStaffPerformance ? 'cursor-pointer' : ''}`}
                  title={`View ${top2.name}'s Performance Details`}
                >
                  {/* Silver Crown on Top */}
                  <div className="relative -mb-1.5 z-20">
                    <PodiumSilverCrown className="w-8 h-6 drop-shadow-xs" />
                  </div>

                  {/* Silver-Blue Metallic Circular Frame & Actual Staff Photo */}
                  <div className="relative z-10">
                    <div className="w-[74px] h-[74px] rounded-full p-[3.5px] bg-gradient-to-b from-white via-[#93C5FD] to-[#64748B] shadow-[0_8px_20px_rgba(100,116,139,0.28)] flex items-center justify-center">
                      <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-[#F8FAFC] via-[#E2E8F0] to-[#CBD5E1] border-[1.5px] border-white">
                        <img
                          src={getAvatar(top2)}
                          alt={top2.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Frosted Silver/White Name & Staff ID Pill */}
                  <div className="relative z-20 -mt-2.5 px-2.5 py-1 rounded-[15px] bg-gradient-to-b from-white via-[#F8FAFC] to-[#E2E8F0] border-[1.5px] border-white shadow-[0_5px_14px_rgba(71,85,105,0.2)] text-center min-w-[78px] max-w-full">
                    <h4 className="text-[12px] font-black text-[#0F172A] leading-tight truncate">
                      {top2.name}
                    </h4>
                    <p className="text-[8.5px] font-extrabold text-[#475569] leading-none mt-0.5">
                      ({top2.staffId})
                    </p>
                  </div>

                  {/* 3D Cylindrical Silver Pedestal Base */}
                  <div className="w-full flex flex-col items-center -mt-1 relative z-10">
                    <div className="w-[92%] h-[42px] rounded-t-[12px] rounded-b-[6px] bg-gradient-to-r from-[#94A3B8] via-[#F8FAFC] to-[#94A3B8] border-t-2 border-white shadow-[0_6px_14px_rgba(71,85,105,0.25),inset_0_2px_4px_rgba(255,255,255,0.95)] flex items-center justify-center">
                      <span className="text-[13.5px] font-black text-[#0F172A] tracking-tight tabular-nums">
                        {top2.points.toLocaleString('en-IN')} Pts
                      </span>
                    </div>
                    <div className="w-full h-[10px] -mt-0.5 rounded-full bg-gradient-to-r from-[#64748B] via-[#E2E8F0] to-[#64748B] border-t border-white shadow-[0_5px_12px_rgba(51,65,85,0.32)]" />
                  </div>
                </div>
              )}

              {/* ---------------- 1st PLACE (CENTER - GOLD CHAMPION PODIUM) ---------------- */}
              {top1 && (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenStaffPerformance?.(top1.staffId);
                  }}
                  className={`w-[38%] shrink-0 flex flex-col items-center group z-20 ${onOpenStaffPerformance ? 'cursor-pointer' : ''}`}
                  title={`View ${top1.name}'s Performance Details`}
                >
                  {/* 3D Gold Crown on Top */}
                  <div className="relative -mb-2 z-20">
                    <PodiumGoldCrown className="w-11 h-8 drop-shadow-[0_3px_6px_rgba(180,83,9,0.35)]" />
                  </div>

                  {/* Golden Laurel Wreath + Large 24K Gold Circular Frame */}
                  <div className="relative flex items-center justify-center">
                    <ChampionGoldLaurel className="absolute w-[128px] h-[102px] z-0" />
                    <div className="relative z-10 w-[90px] h-[90px] rounded-full p-[4px] bg-gradient-to-b from-[#FEF08A] via-[#F59E0B] to-[#B45309] shadow-[0_10px_24px_rgba(217,119,6,0.4)] flex items-center justify-center">
                      <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-[#FEF9C3] via-[#FDE68A] to-[#F59E0B]/50 border-[1.5px] border-[#FEF9C3]">
                        <img
                          src={getAvatar(top1)}
                          alt={top1.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Cream/Gold Rounded Name & Staff ID Pill with Sparkles */}
                  <div className="relative z-20 -mt-3 px-3 py-1 rounded-[17px] bg-gradient-to-b from-[#FFFDF7] via-[#FEF9C3] to-[#FDE68A] border-[1.5px] border-white shadow-[0_6px_16px_rgba(180,83,9,0.24)] text-center min-w-[96px] max-w-full">
                    <h3 className="text-[13.5px] font-black text-[#0F172A] leading-tight flex items-center justify-center gap-1 truncate">
                      <span className="truncate">{top1.name}</span>
                      <Sparkles
                        size={11}
                        className="text-[#D97706] fill-[#F59E0B] shrink-0"
                      />
                    </h3>
                    <p className="text-[9px] font-extrabold text-[#475569] leading-none mt-0.5">
                      ({top1.staffId})
                    </p>
                  </div>

                  {/* 3D Cylindrical 24K Gold Pedestal Base */}
                  <div className="w-full flex flex-col items-center -mt-1 relative z-10">
                    <div className="w-[92%] h-[52px] rounded-t-[14px] rounded-b-[7px] bg-gradient-to-r from-[#D97706] via-[#FDE047] to-[#B45309] border-t-2 border-[#FEF9C3] shadow-[0_8px_18px_rgba(180,83,9,0.36),inset_0_2px_5px_rgba(255,255,255,0.85)] flex items-center justify-center">
                      <span className="text-[16.5px] font-black text-[#271202] tracking-tight tabular-nums">
                        {top1.points.toLocaleString('en-IN')} Pts
                      </span>
                    </div>
                    <div className="w-full h-[12px] -mt-0.5 rounded-full bg-gradient-to-r from-[#92400E] via-[#FACC15] to-[#92400E] border-t border-[#FEF08A] shadow-[0_6px_14px_rgba(146,64,14,0.42)]" />
                  </div>
                </div>
              )}

              {/* ---------------- 3rd PLACE (RIGHT - BRONZE PODIUM) ---------------- */}
              {top3 && (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenStaffPerformance?.(top3.staffId);
                  }}
                  className={`flex-1 min-w-0 flex flex-col items-center group ${onOpenStaffPerformance ? 'cursor-pointer' : ''}`}
                  title={`View ${top3.name}'s Performance Details`}
                >
                  {/* Bronze Crown on Top */}
                  <div className="relative -mb-1.5 z-20">
                    <PodiumBronzeCrown className="w-8 h-6 drop-shadow-xs" />
                  </div>

                  {/* Bronze Metallic Circular Frame & Actual Staff Photo */}
                  <div className="relative z-10">
                    <div className="w-[70px] h-[70px] rounded-full p-[3px] bg-gradient-to-b from-[#FED7AA] via-[#FB923C] to-[#9A3412] shadow-[0_8px_18px_rgba(154,52,18,0.28)] flex items-center justify-center">
                      <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-[#FFF7ED] via-[#FFEDD5] to-[#FED7AA] border-[1.5px] border-white">
                        <img
                          src={getAvatar(top3)}
                          alt={top3.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Frosted Bronze/Cream Name & Staff ID Pill */}
                  <div className="relative z-20 -mt-2.5 px-2.5 py-1 rounded-[14px] bg-gradient-to-b from-white via-[#FFF7ED] to-[#FFEDD5] border-[1.5px] border-white shadow-[0_5px_14px_rgba(154,52,18,0.2)] text-center min-w-[76px] max-w-full">
                    <h4 className="text-[12px] font-black text-[#0F172A] leading-tight truncate">
                      {top3.name}
                    </h4>
                    <p className="text-[8.5px] font-extrabold text-[#475569] leading-none mt-0.5">
                      ({top3.staffId})
                    </p>
                  </div>

                  {/* 3D Cylindrical Bronze Pedestal Base */}
                  <div className="w-full flex flex-col items-center -mt-1 relative z-10">
                    <div className="w-[92%] h-[36px] rounded-t-[11px] rounded-b-[5px] bg-gradient-to-r from-[#C2410C] via-[#FDBA74] to-[#9A3412] border-t-2 border-[#FFEDD5] shadow-[0_6px_14px_rgba(154,52,18,0.28),inset_0_2px_4px_rgba(255,255,255,0.8)] flex items-center justify-center">
                      <span className="text-[13px] font-black text-[#271202] tracking-tight tabular-nums">
                        {top3.points.toLocaleString('en-IN')} Pts
                      </span>
                    </div>
                    <div className="w-full h-[9px] -mt-0.5 rounded-full bg-gradient-to-r from-[#7C2D12] via-[#FB923C] to-[#7C2D12] border-t border-[#FED7AA] shadow-[0_5px_12px_rgba(124,45,18,0.35)]" />
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* ======================================================= */}
        {/* 3. 4 COLORFUL PERFORMANCE SUMMARY CARDS                 */}
        {/* ======================================================= */}
        <div className="grid grid-cols-4 gap-1.5 px-2.5 mt-1 relative z-10">
          {/* Card 1: Total Sales (Red) */}
          <div className="rounded-[18px] p-1.5 py-2 bg-gradient-to-b from-[#FF4B6E] via-[#E30613] to-[#B00015] border border-white/60 text-white shadow-[0_6px_14px_rgba(227,6,19,0.28),inset_0_1px_2px_rgba(255,255,255,0.5)] flex items-center gap-1.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-white/20 border border-white/35 flex items-center justify-center shrink-0">
              <ShoppingCart size={13} strokeWidth={2.4} />
            </div>
            <div className="min-w-0">
              <span className="text-[8px] font-bold text-white/95 block leading-none truncate">
                Total Sales
              </span>
              <span className="text-[11px] font-black text-white block leading-tight mt-0.5 truncate tabular-nums">
                ₹{summaryMetrics.totalSales.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Card 2: Total Srv (Blue) */}
          <div className="rounded-[18px] p-1.5 py-2 bg-gradient-to-b from-[#4FA3FF] via-[#2563EB] to-[#1D4ED8] border border-white/60 text-white shadow-[0_6px_14px_rgba(37,99,235,0.28),inset_0_1px_2px_rgba(255,255,255,0.5)] flex items-center gap-1.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-white/20 border border-white/35 flex items-center justify-center shrink-0">
              <Wrench size={13} strokeWidth={2.4} />
            </div>
            <div className="min-w-0">
              <span className="text-[8px] font-bold text-white/95 block leading-none truncate">
                Total Srv
              </span>
              <span className="text-[11.5px] font-black text-white block leading-tight mt-0.5 truncate tabular-nums">
                {summaryMetrics.totalService}
              </span>
            </div>
          </div>

          {/* Card 3: Target (Green) */}
          <div className="rounded-[18px] p-1.5 py-2 bg-gradient-to-b from-[#22C55E] via-[#059669] to-[#047857] border border-white/60 text-white shadow-[0_6px_14px_rgba(5,150,105,0.28),inset_0_1px_2px_rgba(255,255,255,0.5)] flex items-center gap-1.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-white/20 border border-white/35 flex items-center justify-center shrink-0">
              <Target size={13} strokeWidth={2.4} />
            </div>
            <div className="min-w-0">
              <span className="text-[8px] font-bold text-white/95 block leading-none truncate">
                Target
              </span>
              <span className="text-[10.5px] font-black text-white block leading-tight mt-0.5 truncate tabular-nums">
                ₹{summaryMetrics.totalTarget.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Card 4: Achieved (Purple) */}
          <div className="rounded-[18px] p-1.5 py-2 bg-gradient-to-b from-[#A855F7] via-[#7C3AED] to-[#5B21B6] border border-white/60 text-white shadow-[0_6px_14px_rgba(124,58,237,0.28),inset_0_1px_2px_rgba(255,255,255,0.5)] flex items-center gap-1.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-white/20 border border-white/35 flex items-center justify-center shrink-0">
              <BarChart2 size={13} strokeWidth={2.4} />
            </div>
            <div className="min-w-0">
              <span className="text-[8px] font-bold text-white/95 block leading-none truncate">
                Achieved
              </span>
              <span className="text-[11.5px] font-black text-white block leading-tight mt-0.5 truncate tabular-nums">
                {summaryMetrics.achieved}%
              </span>
            </div>
          </div>
        </div>

        {/* ======================================================= */}
        {/* 4. STAFF RANKING LIST HEADER BAR (`View List / Hide List`) */}
        {/* ======================================================= */}
        <div className="px-2.5 mt-2.5 relative z-10">
          <div className="w-full rounded-[18px] py-2 px-3 bg-white/92 border-[1.5px] border-white shadow-[0_6px_16px_rgba(227,6,19,0.08)] flex items-center justify-between transition-all">
            <div className="flex items-center gap-2">
              <span className="text-[16px] leading-none" role="img" aria-label="Trophy">
                🏆
              </span>
              <span className="text-[13.5px] font-black text-[#7A0916] tracking-tight">
                Staff Ranking List
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleList}
              aria-expanded={isListOpen}
              className="px-3 py-1 rounded-full bg-white hover:bg-rose-50 active:scale-95 border border-rose-200 shadow-2xs text-[#99081B] text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition-all"
            >
              <span>{isListOpen ? 'Hide List' : 'View List'}</span>
              {isListOpen ? (
                <ChevronUp size={12} className="text-[#E30613] stroke-[2.8]" />
              ) : (
                <ChevronDown size={12} className="text-[#E30613] stroke-[2.8]" />
              )}
            </button>
          </div>
        </div>

        {/* ======================================================= */}
        {/* 5. POINTS RULES + STAFF RANKING TABLE + SWIPE UP BUTTON */}
        {/* ======================================================= */}
        <AnimatePresence>
          {isListOpen && (
            <motion.div
              ref={rankingTableRef}
              initial={{ opacity: 0, height: 0, y: 10 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: 10 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="px-2.5 mt-2.5 space-y-2.5 relative z-10 overflow-hidden"
            >
              {/* Points Rules Legend Pill Bar */}
              <div className="w-full rounded-[16px] bg-white/92 border-[1.5px] border-white shadow-[0_4px_14px_rgba(227,6,19,0.06)] px-2.5 py-1.5 flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[12px] leading-none" role="img" aria-label="Medal">
                    🎖️
                  </span>
                  <span className="text-[9.5px] font-black text-[#880412] tracking-tight">
                    Points Rules:
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="px-1.5 py-0.5 rounded-full bg-[#DCFCE7] border border-[#86EFAC] text-[#14532D] text-[8px] font-extrabold whitespace-nowrap">
                    Delivered 2pts
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#DBEAFE] border border-[#93C5FD] text-[#1E3A8A] text-[8px] font-extrabold whitespace-nowrap">
                    Ready 1.5pts
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#FCD34D] text-[#92400E] text-[8px] font-extrabold whitespace-nowrap">
                    Return 1pts
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] text-[8px] font-extrabold whitespace-nowrap">
                    In-Prog 0.5pts
                  </span>
                </div>
              </div>

              {/* Staff Ranking Table Card (All 4 Staff Across Both Branches) */}
              <div className="w-full rounded-[20px] bg-white/95 border-[1.5px] border-white shadow-[0_8px_22px_rgba(227,6,19,0.08)] overflow-hidden">
                {/* Crimson Table Header */}
                <div className="bg-gradient-to-r from-[#D90429] via-[#C90822] to-[#99061B] text-white px-2 py-2 flex items-center justify-between gap-1">
                  <span className="w-7 text-center text-[10px] font-black shrink-0">#</span>
                  <span className="w-[82px] text-left pl-1 text-[10px] font-black shrink-0">
                    Staff
                  </span>
                  <div className="flex-1 text-center min-w-0">
                    <div className="text-[10px] font-black leading-none">Service</div>
                    <div className="text-[7px] font-semibold text-white/90 leading-none mt-0.5 truncate">
                      (Delivered, Ready, Return, In-Prog)
                    </div>
                  </div>
                  <div className="w-[46px] text-center shrink-0">
                    <div className="text-[10px] font-black leading-none">Needs</div>
                    <div className="text-[7px] font-semibold text-white/90 leading-none mt-0.5">
                      (Completed)
                    </div>
                  </div>
                  <span className="w-[42px] text-right pr-1 text-[10px] font-black shrink-0">
                    Points
                  </span>
                </div>

                {/* Staff Rows (All 4 Staff) */}
                <div className="divide-y divide-rose-100/80">
                  {rankedStaff.map((staff) => {
                    const isGold = staff.rank === 1;
                    const isSilver = staff.rank === 2;
                    const isBronze = staff.rank === 3;
                    const rankStr = String(staff.rank).padStart(2, '0');

                    return (
                      <div
                        key={staff.id || staff.staffId}
                        onClick={() => onOpenStaffPerformance?.(staff.staffId)}
                        className="px-2 py-2.5 flex items-center justify-between gap-1 hover:bg-rose-50/50 active:bg-rose-50/80 transition-colors cursor-pointer group"
                      >
                        {/* 1. # Metallic Rank Badge (01, 02, 03, 04) */}
                        <div className="w-7 flex justify-center shrink-0">
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black tabular-nums shadow-xs border-2 ${
                              isGold
                                ? 'bg-gradient-to-b from-[#FEF08A] via-[#FACC15] to-[#D97706] border-[#FEF9C3] text-[#271202]'
                                : isSilver
                                ? 'bg-gradient-to-b from-[#F8FAFC] via-[#CBD5E1] to-[#94A3B8] border-white text-[#0F172A]'
                                : isBronze
                                ? 'bg-gradient-to-b from-[#FED7AA] via-[#FB923C] to-[#C2410C] border-[#FFEDD5] text-white'
                                : 'bg-gradient-to-b from-[#F8FAFC] via-[#E2E8F0] to-[#CBD5E1] border-white text-[#334155]'
                            }`}
                          >
                            {rankStr}
                          </span>
                        </div>

                        {/* 2. Staff Photo + Name + Staff ID */}
                        <div className="w-[82px] flex items-center gap-1.5 min-w-0 shrink-0">
                          <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-slate-100 shrink-0 shadow-2xs">
                            <img
                              src={getAvatar(staff)}
                              alt={staff.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform"
                            />
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-[11px] font-black text-[#0F172A] leading-tight truncate group-hover:text-[#E30613] transition-colors">
                              {staff.name}
                            </h4>
                            <p className="text-[8.5px] font-bold text-[#475569] leading-none mt-0.5 truncate">
                              {staff.staffId}
                            </p>
                          </div>
                        </div>

                        {/* 3. Service Pills (D, R, F, P) */}
                        <div className="flex-1 flex items-center justify-center gap-1 min-w-0">
                          <span
                            className="px-1.5 py-1 rounded-[7px] bg-[#DCFCE7] border border-[#86EFAC] text-[#14532D] text-[8.5px] font-black leading-none tabular-nums whitespace-nowrap"
                            title="Delivered (2 pts)"
                          >
                            D: {staff.deliveredCount}
                          </span>
                          <span
                            className="px-1.5 py-1 rounded-[7px] bg-[#DBEAFE] border border-[#93C5FD] text-[#1D4ED8] text-[8.5px] font-black leading-none tabular-nums whitespace-nowrap"
                            title="Ready (1.5 pts)"
                          >
                            R: {staff.readyCount}
                          </span>
                          <span
                            className="px-1.5 py-1 rounded-[7px] bg-[#FEF3C7] border border-[#FCD34D] text-[#B45309] text-[8.5px] font-black leading-none tabular-nums whitespace-nowrap"
                            title="Return / Failed (1 pt)"
                          >
                            F: {staff.returnFailedCount}
                          </span>
                          <span
                            className="px-1.5 py-1 rounded-[7px] bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] text-[8.5px] font-black leading-none tabular-nums whitespace-nowrap"
                            title="In-Progress (0.5 pt)"
                          >
                            P: {staff.inProgressCount}
                          </span>
                        </div>

                        {/* 4. Needs (Completed) */}
                        <div className="w-[46px] flex items-center justify-center shrink-0">
                          <span
                            className="px-2 py-0.5 rounded-full bg-[#F3E8FF] border border-[#D8B4FE] text-[#6B21A8] text-[9.5px] font-black flex items-center gap-0.5 tabular-nums"
                            title="Completed Needs (1 pt)"
                          >
                            <CheckCircle2 size={10} className="text-[#7E22CE] shrink-0" />
                            <span>{staff.needsCompleted}</span>
                          </span>
                        </div>

                        {/* 5. Points Box */}
                        <div className="w-[42px] shrink-0 flex justify-end">
                          <div className="min-w-[40px] py-1 px-1.5 rounded-[10px] bg-[#FCE7F3]/80 border border-rose-100 text-center text-[13px] font-black text-[#0F172A] leading-none tabular-nums">
                            {staff.points.toLocaleString('en-IN')}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Button: Hide List */}
              <div className="pt-0.5 flex justify-center">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsListOpen(false);
                  }}
                  className="px-5 py-1.5 rounded-full bg-white/95 hover:bg-white border-[1.5px] border-white shadow-[0_6px_16px_rgba(227,6,19,0.12)] text-[#B8061C] text-[10.5px] font-extrabold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                >
                  <ChevronsUp size={13} strokeWidth={2.8} className="text-[#E30613]" />
                  <span>Hide List</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};

export default TopPerformerLeaderboard;
