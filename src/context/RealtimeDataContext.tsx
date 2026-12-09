import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from 'react';
import {
  collection,
  doc,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  FirestoreError,
  QuerySnapshot,
  DocumentSnapshot,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth, UserProfile } from './AuthContext';
import {
  getCanonicalStaffKey,
  mergeTransactionsAndServiceJobs,
} from '../utils/serviceLifecycle';
import type { Transaction, ReturnRecord, DefectiveStockItem } from '../App';
import type { ShopExpense, DayClosingRecord } from '../utils/cashClosingUtils';
import type { StaffDirectoryRecord } from '../components/settings/SettingsSubpageShell';
import { DEFAULT_STAFF_DIRECTORY } from '../components/settings/SettingsSubpageShell';

export type SyncStatusType = 'synced' | 'syncing' | 'error' | 'offline';

export interface ShopDetailsData {
  shopName: string;
  tagline: string;
  shopGst: string;
  shopPhone: string;
  shopEmail: string;
  shopAddress: string;
  invoiceNote: string;
}

export interface BranchInfoItem {
  id: 'main_branch' | 'branch_2';
  name: string;
  code: string;
  address: string;
  phone: string;
  timings: string;
  active: boolean;
}

export interface RolePermissionItem {
  key: string;
  label: string;
  description: string;
  adminAllowed: boolean;
  staffAllowed: boolean;
}

export interface IncentivesPolicyData {
  incentivePerPoint: number;
  bonusThresholdPct: number;
}

export const DEFAULT_SHOP_DETAILS: ShopDetailsData = {
  shopName: 'A1 MOBILES',
  tagline: 'Sales • Service • Accessories',
  shopGst: '33CPBPM7529A2Z7',
  shopPhone: '9789672513',
  shopEmail: 'a1mobiles2023@gmail.com',
  shopAddress: 'Pondy Main Road, Near Medplus, Koliyanur - 605103',
  invoiceNote: 'Thank you for choosing A1 MOBILES! Goods once sold cannot be returned without original bill.',
};

export const DEFAULT_BRANCHES_LIST: BranchInfoItem[] = [
  {
    id: 'main_branch',
    name: 'Koliyanur Branch (Main)',
    code: 'BR-KLY-01',
    address: 'Pondy Main Road, Near Medplus, Koliyanur - 605103',
    phone: '7305129512',
    timings: '09:00 AM - 09:00 PM',
    active: true,
  },
  {
    id: 'branch_2',
    name: 'Valavanur Branch (Branch 2)',
    code: 'BR-VLV-02',
    address: 'No.25, Vanigavalagam, Valavanur - 605108',
    phone: '8015204512',
    timings: '09:00 AM - 09:00 PM',
    active: true,
  },
];

export const DEFAULT_PERMISSIONS_MATRIX: RolePermissionItem[] = [
  {
    key: 'sales_entry',
    label: 'Sales Entry & Billing',
    description: 'Create invoices, receipts & customer records',
    adminAllowed: true,
    staffAllowed: true,
  },
  {
    key: 'service_lifecycle',
    label: 'Service Job Lifecycle',
    description: 'Receive devices, mark Ready, Delivered, Failed, Return',
    adminAllowed: true,
    staffAllowed: true,
  },
  {
    key: 'stock_view',
    label: 'Stock & Inventory View',
    description: 'Check product pricing and branch stock availability',
    adminAllowed: true,
    staffAllowed: true,
  },
  {
    key: 'stock_edit',
    label: 'Stock Adjustments & Delete',
    description: 'Modify inventory quantities or delete product records',
    adminAllowed: true,
    staffAllowed: false,
  },
  {
    key: 'cross_branch',
    label: 'Cross-Branch Access',
    description: 'Switch between Koliyanur & Valavanur branch data',
    adminAllowed: true,
    staffAllowed: false,
  },
  {
    key: 'staff_targets',
    label: 'Staff, Roles & Targets Admin',
    description: 'Add/update staff, permissions, shop profile & targets',
    adminAllowed: true,
    staffAllowed: false,
  },
];

export function normalizeCanonicalBranch(branch?: string): 'main_branch' | 'branch_2' | 'all' {
  const b = String(branch || '').toLowerCase().trim();
  if (b === 'all') return 'all';
  if (b === 'branch_2' || b.includes('valavanur') || b === 'vln' || b.includes('branch 2')) {
    return 'branch_2';
  }
  if (b === 'main_branch' || b.includes('koliyanur') || b.includes('branch_1') || b === 'kly' || b.includes('main')) {
    return 'main_branch';
  }
  return 'main_branch';
}

export function getBranchQueryVariants(branch?: string): string[] {
  const norm = normalizeCanonicalBranch(branch);
  if (norm === 'branch_2') {
    return ['branch_2', 'Valavanur', 'valavanur', 'Valavanur Branch'];
  }
  return ['main_branch', 'Koliyanur', 'koliyanur', 'Koliyanur Branch'];
}

export function canonicalizeStaffId(rawId?: string): string {
  const id = String(rawId || '').trim().toUpperCase();
  if (!id) return '';
  if (id === 'ADMIN001') return 'ADM001';
  if (id.startsWith('STAFF00')) return id.replace(/^STAFF00/, 'STF00');
  return id;
}

export function getStaffIdAliases(rawId: string): string[] {
  const upper = rawId.trim().toUpperCase();
  if (!upper) return [];
  const aliases = new Set<string>([upper]);
  if (upper === 'ADM001' || upper === 'ADMIN001') {
    aliases.add('ADM001');
    aliases.add('ADMIN001');
  } else if (/^STF00\d+$/.test(upper)) {
    aliases.add(upper.replace(/^STF00/, 'STAFF00'));
  } else if (/^STAFF00\d+$/.test(upper)) {
    aliases.add(upper.replace(/^STAFF00/, 'STF00'));
  }
  return Array.from(aliases);
}

export function resolveStaffDefaultAvatar(staffIdOrName?: string, role?: string): string {
  const lower = String(staffIdOrName || '').toLowerCase();
  if (lower.includes('manimaran') || lower.includes('adm') || role === 'admin') {
    return '/manimaran.png';
  }
  if (lower.includes('krishna') || lower.includes('stf004') || lower.includes('staff004')) {
    return '/krishna.png';
  }
  if (lower.includes('lokesh') || lower.includes('logesh') || lower.includes('stf001') || lower.includes('staff001')) {
    return '/lokesh.png';
  }
  if (lower.includes('dhinesh') || lower.includes('dinesh') || lower.includes('stf003') || lower.includes('staff003')) {
    return '/dhinesh.png';
  }
  return '/arul.png';
}

interface ListenerSyncState {
  hasPendingWrites: boolean;
  fromCache: boolean;
  hasError: boolean;
  errorMsg: string | null;
  hasSnapshot: boolean;
}

interface RealtimeDataContextValue {
  // Data Collections
  allUsersRaw: any[];
  staffDirectory: StaffDirectoryRecord[];
  rawTransactions: Transaction[];
  rawServiceJobs: any[];
  allMergedTransactions: Transaction[];
  attendanceRecords: any[];
  leaveRequests: any[];
  needs: any[];
  products: any[];
  customers: any[];
  notifications: any[];
  dailyTargets: Record<string, number>;
  returnsList: ReturnRecord[];
  paymentTransactions: any[];
  expensesList: ShopExpense[];
  dayClosingsList: DayClosingRecord[];
  defectiveStockList: DefectiveStockItem[];

  // Config Docs
  shopDetails: ShopDetailsData;
  branches: BranchInfoItem[];
  rolePermissions: RolePermissionItem[];
  incentivesPolicy: IncentivesPolicyData;
  backupLatest: any | null;

  // Live Sync Status
  syncStatus: SyncStatusType;
  lastSyncedAt: Date | null;
  pendingWritesCount: number;
  isOnline: boolean;
  syncError: string | null;
  isInitialLoading: boolean;
  verifyServerConnection: () => Promise<boolean>;

  // Batched Multi-Document Atomic Operations
  batchSaveUserProfile: (staffId: string, payload: Record<string, any>) => Promise<void>;
  batchSaveTargetsAndPolicy: (
    staffUpdates: Array<{ staffId: string; monthlyTarget: number; monthlyServiceTarget: number }>,
    policy: { incentivePerPoint: number; bonusThresholdPct: number; updatedBy: string }
  ) => Promise<void>;
}

const RealtimeDataContext = createContext<RealtimeDataContextValue | undefined>(undefined);

export const RealtimeDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, setCurrentUser, logout, isAuthenticated, firebaseUser } = useAuth();

  // Online/offline tracking
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Raw Firestore states
  const [allUsersRaw, setAllUsersRaw] = useState<any[]>([]);
  const [rawTransactions, setRawTransactions] = useState<Transaction[]>([]);
  const [rawServiceJobs, setRawServiceJobs] = useState<any[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<any[]>([]);
  const [needs, setNeeds] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [dailyTargets, setDailyTargets] = useState<Record<string, number>>({});
  const [returnsList, setReturnsList] = useState<ReturnRecord[]>([]);
  const [paymentTransactions, setPaymentTransactions] = useState<any[]>([]);
  const [expensesList, setExpensesList] = useState<ShopExpense[]>([]);
  const [dayClosingsList, setDayClosingsList] = useState<DayClosingRecord[]>([]);
  const [defectiveStockList, setDefectiveStockList] = useState<DefectiveStockItem[]>([]);

  // App Config states
  const [shopDetails, setShopDetails] = useState<ShopDetailsData>(() => {
    try {
      return {
        shopName: localStorage.getItem('a1_shop_name') || DEFAULT_SHOP_DETAILS.shopName,
        tagline: localStorage.getItem('a1_shop_tagline') || DEFAULT_SHOP_DETAILS.tagline,
        shopGst: localStorage.getItem('a1_shop_gst') || DEFAULT_SHOP_DETAILS.shopGst,
        shopPhone: localStorage.getItem('a1_shop_phone') || DEFAULT_SHOP_DETAILS.shopPhone,
        shopEmail: localStorage.getItem('a1_shop_email') || DEFAULT_SHOP_DETAILS.shopEmail,
        shopAddress: localStorage.getItem('a1_shop_address') || DEFAULT_SHOP_DETAILS.shopAddress,
        invoiceNote: localStorage.getItem('a1_shop_invoice_note') || DEFAULT_SHOP_DETAILS.invoiceNote,
      };
    } catch {
      return DEFAULT_SHOP_DETAILS;
    }
  });
  const [branches, setBranches] = useState<BranchInfoItem[]>(DEFAULT_BRANCHES_LIST);
  const [rolePermissions, setRolePermissions] = useState<RolePermissionItem[]>(DEFAULT_PERMISSIONS_MATRIX);
  const [incentivesPolicy, setIncentivesPolicy] = useState<IncentivesPolicyData>({
    incentivePerPoint: 25,
    bonusThresholdPct: 100,
  });
  const [backupLatest, setBackupLatest] = useState<any | null>(null);

  // Sync status tracking across all active listeners
  const listenerMetaRef = useRef<Record<string, ListenerSyncState>>({});
  const [syncStatus, setSyncStatus] = useState<SyncStatusType>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'syncing'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [pendingWritesCount, setPendingWritesCount] = useState<number>(0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);

  const recomputeSyncStatus = useCallback(
    (onlineOverride?: boolean) => {
      const online = onlineOverride !== undefined ? onlineOverride : navigator.onLine;
      const entries = Object.values(listenerMetaRef.current) as ListenerSyncState[];

      if (!online) {
        setSyncStatus('offline');
        setSyncError('Device is offline. Changes queued locally.');
        const pending = entries.filter((e) => e.hasPendingWrites).length;
        setPendingWritesCount(pending);
        return;
      }

      if (entries.length === 0) {
        setSyncStatus('syncing');
        return;
      }

      const errorEntry = entries.find((e) => e.hasError);
      const pendingCount = entries.filter((e) => e.hasPendingWrites).length;
      const anyNotSyncedFromServerYet = entries.some((e) => !e.hasSnapshot);
      const allFromCacheOnly = entries.every((e) => e.fromCache);
      const hasServerConfirmed = entries.some((e) => e.hasSnapshot && !e.fromCache && !e.hasPendingWrites);

      setPendingWritesCount(pendingCount);

      if (errorEntry) {
        setSyncStatus('error');
        setSyncError(errorEntry.errorMsg || 'Firestore connection error');
      } else if (pendingCount > 0 || anyNotSyncedFromServerYet || allFromCacheOnly) {
        setSyncStatus('syncing');
        setSyncError(null);
      } else if (hasServerConfirmed) {
        setSyncStatus('synced');
        setSyncError(null);
        setLastSyncedAt(new Date());
      }
    },
    []
  );

  useEffect(() => {
    recomputeSyncStatus(isOnline);
  }, [isOnline, recomputeSyncStatus]);

  const markSnapshotMeta = useCallback(
    (key: string, snap: QuerySnapshot | DocumentSnapshot) => {
      listenerMetaRef.current[key] = {
        hasPendingWrites: snap.metadata.hasPendingWrites,
        fromCache: snap.metadata.fromCache,
        hasError: false,
        errorMsg: null,
        hasSnapshot: true,
      };
      if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites && navigator.onLine) {
        setLastSyncedAt(new Date());
      }
      recomputeSyncStatus();
    },
    [recomputeSyncStatus]
  );

  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  const markListenerError = useCallback(
    (key: string, err: FirestoreError, op: OperationType, path: string) => {
      const msg = err?.message || String(err);
      const code = err?.code || '';
      const lowerMsg = msg.toLowerCase();

      // If Firebase Auth session is already signed out/tearing down, ignore expected permission-denied errors
      if (code === 'permission-denied' && (!auth.currentUser || !currentUserRef.current)) {
        listenerMetaRef.current[key] = {
          hasPendingWrites: false,
          fromCache: true,
          hasError: false,
          errorMsg: null,
          hasSnapshot: false,
        };
        recomputeSyncStatus();
        return;
      }

      // Transient Firestore multi-tab / watch-stream target ID collision (not a permissions or data error)
      const isTransientTargetCollision =
        lowerMsg.includes('target id already exists') ||
        (code === 'already-exists' && lowerMsg.includes('target'));

      if (isTransientTargetCollision) {
        console.warn(`Firestore transient stream resync on ${path}:`, msg);
        listenerMetaRef.current[key] = {
          hasPendingWrites: listenerMetaRef.current[key]?.hasPendingWrites || false,
          fromCache: true,
          hasError: false,
          errorMsg: null,
          hasSnapshot: listenerMetaRef.current[key]?.hasSnapshot || false,
        };
        recomputeSyncStatus();
        return;
      }

      const isNetworkOffline =
        !navigator.onLine ||
        code === 'unavailable' ||
        lowerMsg.includes('unavailable') ||
        lowerMsg.includes('offline') ||
        lowerMsg.includes('network');

      listenerMetaRef.current[key] = {
        hasPendingWrites: listenerMetaRef.current[key]?.hasPendingWrites || false,
        fromCache: true,
        hasError: !isNetworkOffline,
        errorMsg: isNetworkOffline ? null : msg,
        hasSnapshot: listenerMetaRef.current[key]?.hasSnapshot || false,
      };
      recomputeSyncStatus();

      try {
        handleFirestoreError(err, op, path);
      } catch {
        // Caught intentionally so non-fatal listener warning doesn't crash the provider
      }
    },
    [recomputeSyncStatus]
  );

  const verifyServerConnection = useCallback(async (): Promise<boolean> => {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      setLastSyncedAt(new Date());
      setSyncError(null);
      recomputeSyncStatus(true);
      return true;
    } catch {
      recomputeSyncStatus();
      return false;
    }
  }, [recomputeSyncStatus]);

  // Helper to filter documents strictly by branch when staff is signed in
  const userIdKey = currentUser?.staffId || currentUser?.id || '';
  const userRole = currentUser?.role || 'staff';
  const userBranch = currentUser?.branch || 'main_branch';
  const isAdmin = userRole === 'admin';

  // Attach app_config real-time listener ONCE per mount (needed for both logged-in app & public share views)
  useEffect(() => {
    let isDisposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let unsubConfig: (() => void) | null = null;

    const attachAppConfigListener = () => {
      if (isDisposed) return;
      unsubConfig = onSnapshot(
        collection(db, 'app_config'),
        { includeMetadataChanges: true },
        (snap) => {
          snap.docs.forEach((docSnap) => {
            const d = docSnap.data();
            if (docSnap.id === 'shop_details') {
              const nextShop: ShopDetailsData = {
                shopName: d.shopName || DEFAULT_SHOP_DETAILS.shopName,
                tagline: d.tagline !== undefined ? d.tagline : DEFAULT_SHOP_DETAILS.tagline,
                shopGst: d.shopGst !== undefined ? d.shopGst : DEFAULT_SHOP_DETAILS.shopGst,
                shopPhone: d.shopPhone || DEFAULT_SHOP_DETAILS.shopPhone,
                shopEmail: d.shopEmail !== undefined ? d.shopEmail : DEFAULT_SHOP_DETAILS.shopEmail,
                shopAddress: d.shopAddress || DEFAULT_SHOP_DETAILS.shopAddress,
                invoiceNote: d.invoiceNote !== undefined ? d.invoiceNote : DEFAULT_SHOP_DETAILS.invoiceNote,
              };
              setShopDetails(nextShop);
              try {
                localStorage.setItem('a1_shop_name', nextShop.shopName);
                localStorage.setItem('a1_shop_tagline', nextShop.tagline);
                localStorage.setItem('a1_shop_gst', nextShop.shopGst);
                localStorage.setItem('a1_shop_phone', nextShop.shopPhone);
                localStorage.setItem('a1_shop_email', nextShop.shopEmail);
                localStorage.setItem('a1_shop_address', nextShop.shopAddress);
                localStorage.setItem('a1_shop_invoice_note', nextShop.invoiceNote);
              } catch {}
            } else if (docSnap.id === 'branches' && Array.isArray(d.items) && d.items.length > 0) {
              setBranches(d.items);
            } else if (docSnap.id === 'role_permissions' && Array.isArray(d.matrix) && d.matrix.length > 0) {
              setRolePermissions(d.matrix);
            } else if (docSnap.id === 'incentives_policy') {
              setIncentivesPolicy({
                incentivePerPoint: Number(d.incentivePerPoint) > 0 ? Number(d.incentivePerPoint) : 25,
                bonusThresholdPct: Number(d.bonusThresholdPct) > 0 ? Number(d.bonusThresholdPct) : 100,
              });
            } else if (docSnap.id === 'backup_latest') {
              setBackupLatest({ id: docSnap.id, ...d });
            }
          });
          markSnapshotMeta('app_config', snap);
        },
        (err) => {
          const lowerMsg = (err?.message || String(err)).toLowerCase();
          markListenerError('app_config', err, OperationType.LIST, 'app_config');
          if (!isDisposed && lowerMsg.includes('target id already exists')) {
            if (retryTimer) clearTimeout(retryTimer);
            retryTimer = setTimeout(() => {
              attachAppConfigListener();
            }, 800);
          }
        }
      );
    };

    attachAppConfigListener();

    return () => {
      isDisposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      try {
        unsubConfig?.();
      } catch {}
    };
  }, [markSnapshotMeta, markListenerError]);

  // Attach shared real-time listeners ONCE for the active authenticated session
  useEffect(() => {
    const hasVerifiedAuthSession =
      Boolean(userIdKey) &&
      isAuthenticated &&
      Boolean(firebaseUser?.uid) &&
      Boolean(auth.currentUser?.uid) &&
      auth.currentUser?.uid === currentUser?.uid;

    if (!hasVerifiedAuthSession) {
      listenerMetaRef.current = {};
      setAllUsersRaw([]);
      setRawTransactions([]);
      setRawServiceJobs([]);
      setAttendanceRecords([]);
      setLeaveRequests([]);
      setNeeds([]);
      setProducts([]);
      setCustomers([]);
      setNotifications([]);
      setDailyTargets({});
      setReturnsList([]);
      setPaymentTransactions([]);
      setIsInitialLoading(false);
      return;
    }

    setIsInitialLoading(true);
    const branchVariants = getBranchQueryVariants(userBranch);
    const unsubs: Array<() => void> = [];

    // 1. Users (Staff Directory + Current User Sync)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users'), limit(100)),
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id };
          });
          setAllUsersRaw(list);
          markSnapshotMeta('users', snap);
          setIsInitialLoading(false);
        },
        (err) => {
          markListenerError('users', err, OperationType.LIST, 'users');
          setIsInitialLoading(false);
        }
      )
    );

    // 2. Transactions (Admin: all; Staff: strictly branch-scoped)
    const txnQuery = isAdmin
      ? query(collection(db, 'transactions'), limit(1500))
      : query(collection(db, 'transactions'), where('branch', 'in', branchVariants), limit(1500));

    unsubs.push(
      onSnapshot(
        txnQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data() || {};
              return { ...data, id: data.id || d.id, _docId: d.id } as unknown as Transaction;
            })
            .filter((t) => !(t as any).isDeleted);
          list.sort((a, b) => {
            const da = String(a.date || a.createdAt || '');
            const dbStr = String(b.date || b.createdAt || '');
            return dbStr.localeCompare(da);
          });
          setRawTransactions(list);
          markSnapshotMeta('transactions', snap);
        },
        (err) => markListenerError('transactions', err, OperationType.LIST, 'transactions')
      )
    );

    // 3. Service Jobs (Admin: all; Staff: strictly branch-scoped)
    const jobsQuery = isAdmin
      ? query(collection(db, 'service_jobs'), limit(1500))
      : query(collection(db, 'service_jobs'), where('branch', 'in', branchVariants), limit(1500));

    unsubs.push(
      onSnapshot(
        jobsQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id };
          });
          setRawServiceJobs(list);
          markSnapshotMeta('service_jobs', snap);
        },
        (err) => markListenerError('service_jobs', err, OperationType.LIST, 'service_jobs')
      )
    );

    // 4. Attendance (Admin: all; Staff: user + aliases)
    const rawIdentifiers = [
      currentUser?.staffId,
      currentUser?.id,
      canonicalizeStaffId(currentUser?.staffId || currentUser?.id),
      ...getStaffIdAliases(currentUser?.staffId || currentUser?.id || ''),
      (currentUser as any)?.uid,
      currentUser?.email ? currentUser.email.split('@')[0] : null,
      currentUser?.mobile,
      currentUser?.name,
    ].filter(Boolean) as string[];

    const idVariants = Array.from(
      new Set([
        ...rawIdentifiers,
        ...rawIdentifiers.map((i) => i.trim()),
        ...rawIdentifiers.map((i) => i.toUpperCase().trim()),
        ...rawIdentifiers.map((i) => i.toLowerCase().trim()),
      ])
    )
      .filter(Boolean)
      .slice(0, 30);

    const attQuery = isAdmin
      ? query(collection(db, 'attendance'), limit(1000))
      : idVariants.length > 0
        ? query(collection(db, 'attendance'), where('employeeId', 'in', idVariants))
        : query(collection(db, 'attendance'), limit(300));

    unsubs.push(
      onSnapshot(
        attQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id };
          });
          list.sort((a: any, b: any) => {
            const da = a.date || '';
            const dbStr = b.date || '';
            if (da !== dbStr) return dbStr.localeCompare(da);
            const ta = a.checkInTime || a.checkIn || '';
            const tb = b.checkInTime || b.checkIn || '';
            return tb.localeCompare(ta);
          });
          setAttendanceRecords(list);
          markSnapshotMeta('attendance', snap);
        },
        (err) => markListenerError('attendance', err, OperationType.LIST, 'attendance')
      )
    );

    // 5. Needs (Admin: all; Staff: branch-scoped)
    const needsQuery = isAdmin
      ? query(collection(db, 'needs'), limit(500))
      : query(collection(db, 'needs'), where('branch', 'in', branchVariants), limit(500));

    unsubs.push(
      onSnapshot(
        needsQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id };
          });
          setNeeds(list);
          markSnapshotMeta('needs', snap);
        },
        (err) => markListenerError('needs', err, OperationType.LIST, 'needs')
      )
    );

    // 6. Products / Stock (Admin: all; Staff: branch-scoped)
    const prodQuery = isAdmin
      ? query(collection(db, 'products'), limit(500))
      : query(collection(db, 'products'), where('branch', 'in', branchVariants), limit(500));

    unsubs.push(
      onSnapshot(
        prodQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id };
          });
          list.sort((a: any, b: any) => {
            const da = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const dbTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return dbTime - da;
          });
          setProducts(list);
          markSnapshotMeta('products', snap);
        },
        (err) => markListenerError('products', err, OperationType.LIST, 'products')
      )
    );

    // 7. Customers (Admin: all; Staff: branch-scoped)
    const custQuery = isAdmin
      ? query(collection(db, 'customers'), limit(500))
      : query(collection(db, 'customers'), where('branch', 'in', branchVariants), limit(500));

    unsubs.push(
      onSnapshot(
        custQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id };
          });
          setCustomers(list);
          markSnapshotMeta('customers', snap);
        },
        (err) => markListenerError('customers', err, OperationType.LIST, 'customers')
      )
    );

    // 8. Notifications
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), limit(300)),
        { includeMetadataChanges: true },
        (snap) => {
          const curAliases = getStaffIdAliases(userIdKey);
          const list: any[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data() || {};
            const isUserBranch =
              !data.branch ||
              data.branch === 'all' ||
              normalizeCanonicalBranch(data.branch) === normalizeCanonicalBranch(userBranch);
            const isUserRole =
              !data.role ||
              data.role === 'all' ||
              data.role === userRole ||
              data.targetRole === userRole;
            const notifStaffId = (data.staffId || '').toUpperCase();
            const notifEmpId = (data.employeeId || '').toUpperCase();
            const isTargetStaff =
              !data.staffId ||
              data.staffId === 'all' ||
              curAliases.includes(notifStaffId) ||
              curAliases.includes(notifEmpId);

            if (isAdmin || (isUserBranch && isUserRole && isTargetStaff)) {
              list.push({ ...data, id: data.id || docSnap.id, _docId: docSnap.id });
            }
          });
          list.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
          setNotifications(list);
          markSnapshotMeta('notifications', snap);
        },
        (err) => markListenerError('notifications', err, OperationType.LIST, 'notifications')
      )
    );

    // 9. Targets
    unsubs.push(
      onSnapshot(
        query(collection(db, 'targets'), limit(60)),
        { includeMetadataChanges: true },
        (snap) => {
          const targetsMap: Record<string, number> = {};
          snap.forEach((docSnap) => {
            const data = docSnap.data();
            if (data.date && data.target !== undefined) {
              targetsMap[data.date] = Number(data.target);
            }
          });
          setDailyTargets(targetsMap);
          markSnapshotMeta('targets', snap);
        },
        (err) => markListenerError('targets', err, OperationType.LIST, 'targets')
      )
    );

    // 10. Returns
    const returnsQuery = isAdmin
      ? query(collection(db, 'returns'), limit(500))
      : query(collection(db, 'returns'), where('branch', 'in', branchVariants), limit(500));

    unsubs.push(
      onSnapshot(
        returnsQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id } as unknown as ReturnRecord;
          });
          list.sort((a, b) => (b.returnDate || '').localeCompare(a.returnDate || ''));
          setReturnsList(list);
          markSnapshotMeta('returns', snap);
        },
        (err) => markListenerError('returns', err, OperationType.LIST, 'returns')
      )
    );

    // 11. Payment Transactions
    const paymentsQuery = isAdmin
      ? query(collection(db, 'payment_transactions'), limit(500))
      : query(collection(db, 'payment_transactions'), where('branch', 'in', branchVariants), limit(500));

    unsubs.push(
      onSnapshot(
        paymentsQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id };
          });
          setPaymentTransactions(list);
          markSnapshotMeta('payment_transactions', snap);
        },
        (err) => markListenerError('payment_transactions', err, OperationType.LIST, 'payment_transactions')
      )
    );

    // 12. Leave & Attendance Approval Requests (Admin: all; Staff: own requests)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'leave_requests'), limit(300)),
        { includeMetadataChanges: true },
        (snap) => {
          const curAliases = new Set(
            [
              ...getStaffIdAliases(userIdKey),
              ...idVariants.map((v) => String(v).toUpperCase().trim()),
            ].filter(Boolean)
          );

          const list: any[] = [];
          snap.docs.forEach((d) => {
            const data = d.data() || {};
            const item = { ...data, id: data.id || d.id, _docId: d.id };
            if (isAdmin) {
              list.push(item);
              return;
            }
            const empId = String(data.employeeId || '').toUpperCase().trim();
            const stfId = String(data.staffId || '').toUpperCase().trim();
            const uid = String(data.userId || '').toUpperCase().trim();
            if (
              curAliases.has(empId) ||
              curAliases.has(stfId) ||
              curAliases.has(uid) ||
              curAliases.has(canonicalizeStaffId(empId)) ||
              curAliases.has(canonicalizeStaffId(stfId))
            ) {
              list.push(item);
            }
          });

          list.sort((a: any, b: any) => {
            const ta = Number(a.createdAtMs) || (a.createdAt ? new Date(a.createdAt).getTime() : 0) || 0;
            const tb = Number(b.createdAtMs) || (b.createdAt ? new Date(b.createdAt).getTime() : 0) || 0;
            if (tb !== ta) return tb - ta;
            return String(b.date || '').localeCompare(String(a.date || ''));
          });

          setLeaveRequests(list);
          markSnapshotMeta('leave_requests', snap);
        },
        (err) => markListenerError('leave_requests', err, OperationType.LIST, 'leave_requests')
      )
    );

    // 13. Daily Shop Expenses (Cash / UPI)
    const expensesQuery = isAdmin
      ? query(collection(db, 'expenses'), limit(400))
      : query(collection(db, 'expenses'), where('branch', 'in', branchVariants), limit(400));

    unsubs.push(
      onSnapshot(
        expensesQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id } as ShopExpense;
          });
          list.sort((a, b) => (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0));
          setExpensesList(list);
          markSnapshotMeta('expenses', snap);
        },
        (err) => markListenerError('expenses', err, OperationType.LIST, 'expenses')
      )
    );

    // 14. Day-End Cash Closings (Cash vs. UPI Tally records)
    const closingsQuery = isAdmin
      ? query(collection(db, 'day_closings'), limit(120))
      : query(collection(db, 'day_closings'), where('branch', 'in', branchVariants), limit(120));

    unsubs.push(
      onSnapshot(
        closingsQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id } as DayClosingRecord;
          });
          list.sort((a, b) => {
            const dateDiff = String(b.dateISO || '').localeCompare(String(a.dateISO || ''));
            if (dateDiff !== 0) return dateDiff;
            return (Number(b.closedAtMs) || 0) - (Number(a.closedAtMs) || 0);
          });
          setDayClosingsList(list);
          markSnapshotMeta('day_closings', snap);
        },
        (err) => markListenerError('day_closings', err, OperationType.LIST, 'day_closings')
      )
    );

    // 15. Defective / Damaged Return Stock Bin (Supplier Replacement Tracking)
    const defectiveQuery = isAdmin
      ? query(collection(db, 'defective_stock'), limit(300))
      : query(collection(db, 'defective_stock'), where('branch', 'in', branchVariants), limit(300));

    unsubs.push(
      onSnapshot(
        defectiveQuery,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, _docId: d.id } as DefectiveStockItem;
          });
          list.sort((a, b) => {
            const tDiff = (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0);
            if (tDiff !== 0) return tDiff;
            return String(b.returnDateISO || '').localeCompare(String(a.returnDateISO || ''));
          });
          setDefectiveStockList(list);
          markSnapshotMeta('defective_stock', snap);
        },
        (err) => markListenerError('defective_stock', err, OperationType.LIST, 'defective_stock')
      )
    );

    return () => {
      unsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
    };
  }, [userIdKey, userRole, userBranch, isAdmin, isAuthenticated, firebaseUser?.uid, currentUser?.uid, markSnapshotMeta, markListenerError]);

  // Build canonical staffDirectory with FIRESTORE AS SINGLE SOURCE OF TRUTH
  const staffDirectory = useMemo<StaffDirectoryRecord[]>(() => {
    const map = new Map<string, StaffDirectoryRecord>();

    // Seed defaults as fallback structure only (overridden completely by Firestore values)
    DEFAULT_STAFF_DIRECTORY.forEach((def) => {
      map.set(def.staffId.toUpperCase(), { ...def });
    });

    const timestampMillis = (val: any): number => {
      if (!val) return 0;
      if (typeof val === 'number') return val;
      if (typeof val?.toMillis === 'function') {
        try {
          return val.toMillis();
        } catch {
          return 0;
        }
      }
      if (typeof val?.seconds === 'number') return val.seconds * 1000;
      const t = new Date(val).getTime();
      return isNaN(t) ? 0 : t;
    };

    // Sort docs so canonical docs & newer updatedAt take precedence over older alias docs
    const sortedUsers = [...allUsersRaw].sort((a, b) => {
      const timeDiff = timestampMillis(a.updatedAt) - timestampMillis(b.updatedAt);
      if (timeDiff !== 0) return timeDiff;
      const aIsAlias = String(a._docId || a.id || '').toUpperCase().startsWith('STAFF00') || String(a._docId || '').toUpperCase() === 'ADMIN001';
      const bIsAlias = String(b._docId || b.id || '').toUpperCase().startsWith('STAFF00') || String(b._docId || '').toUpperCase() === 'ADMIN001';
      if (aIsAlias && !bIsAlias) return -1;
      if (!aIsAlias && bIsAlias) return 1;
      return 0;
    });

    sortedUsers.forEach((u) => {
      const rawId = String(u.staffId || u._docId || u.id || '').trim().toUpperCase();
      if (!rawId) return;
      const canonicalId = canonicalizeStaffId(rawId);
      const existing = map.get(canonicalId);

      // Firestore fields ALWAYS take priority over hardcoded defaults
      const liveName = String(u.name || u.displayName || existing?.name || canonicalId).trim();
      const liveRole: 'admin' | 'staff' =
        u.role === 'admin' ? 'admin' : u.role === 'staff' ? 'staff' : existing?.role || 'staff';
      const liveBranch = u.branch || existing?.branch || 'main_branch';
      const liveDesignation =
        u.designation ||
        existing?.designation ||
        (liveRole === 'admin' ? 'Store Manager' : 'Service Technician');

      // Explicit null clears custom photo back to default cutout; non-empty string uses live photo!
      let livePhoto: string | undefined;
      if (u.profileImage === null) {
        livePhoto = resolveStaffDefaultAvatar(canonicalId || liveName, liveRole);
      } else if (typeof u.profileImage === 'string' && u.profileImage.trim()) {
        livePhoto = u.profileImage.trim();
      } else if (typeof u.photoURL === 'string' && u.photoURL.trim()) {
        livePhoto = u.photoURL.trim();
      } else {
        livePhoto = existing?.profileImage || resolveStaffDefaultAvatar(canonicalId || liveName, liveRole);
      }

      const liveTarget =
        u.monthlyTarget !== undefined && u.monthlyTarget !== null && !isNaN(Number(u.monthlyTarget))
          ? Number(u.monthlyTarget)
          : existing?.monthlyTarget ?? 50000;

      const liveServiceTarget =
        u.monthlyServiceTarget !== undefined &&
        u.monthlyServiceTarget !== null &&
        !isNaN(Number(u.monthlyServiceTarget))
          ? Number(u.monthlyServiceTarget)
          : existing?.monthlyServiceTarget ?? 60;

      map.set(canonicalId, {
        id: canonicalId,
        staffId: canonicalId,
        name: liveName,
        role: liveRole,
        designation: liveDesignation,
        branch: liveBranch,
        mobile: u.mobile !== undefined ? String(u.mobile) : u.phone || existing?.mobile || '',
        email: u.email || existing?.email || `${canonicalId.toLowerCase()}@a1mobiles.com`,
        status: u.status !== undefined ? Boolean(u.status) : existing?.status ?? true,
        monthlyTarget: liveTarget,
        monthlyServiceTarget: liveServiceTarget,
        doj: u.doj || u.joiningDate || existing?.doj || '',
        dob: u.dob !== undefined ? String(u.dob) : existing?.dob || '',
        profileImage: livePhoto,
      });
    });

    return Array.from(map.values());
  }, [allUsersRaw]);

  // Synchronize live non-security profile changes from the verified Firestore user document
  useEffect(() => {
    if (!currentUser || !currentUser.uid || allUsersRaw.length === 0) return;

    const currentDocIdUpper = String(currentUser.staffId || currentUser.id || '').toUpperCase();

    // Match ONLY the verified document whose uid === currentUser.uid
    const verifiedDoc =
      allUsersRaw.find(
        (u) =>
          u.uid === currentUser.uid &&
          String(u._docId || u.id || '').toUpperCase() === currentDocIdUpper
      ) || allUsersRaw.find((u) => u.uid === currentUser.uid);

    if (!verifiedDoc) return;

    if (verifiedDoc.status !== true) {
      logout();
      return;
    }

    const nextProfileImage =
      verifiedDoc.profileImage === null
        ? undefined
        : verifiedDoc.profileImage || verifiedDoc.photoURL || currentUser.profileImage;
    const nextName = verifiedDoc.name || verifiedDoc.displayName || currentUser.name;
    const nextMobile =
      verifiedDoc.mobile !== undefined ? String(verifiedDoc.mobile) : currentUser.mobile;
    const nextEmail =
      verifiedDoc.email !== undefined ? String(verifiedDoc.email) : currentUser.email;
    const nextDesignation = verifiedDoc.designation || (currentUser as any).designation;
    const nextDob =
      verifiedDoc.dob !== undefined ? String(verifiedDoc.dob) : currentUser.dob || '';
    const nextDoj =
      verifiedDoc.doj !== undefined ? String(verifiedDoc.doj) : currentUser.doj || '';

    // Apply synced app/notification preferences if present
    if (
      verifiedDoc.notificationPrefs &&
      typeof verifiedDoc.notificationPrefs.master === 'boolean'
    ) {
      try {
        localStorage.setItem(
          'a1_notifications_enabled',
          String(verifiedDoc.notificationPrefs.master)
        );
      } catch {}
    }
    if (verifiedDoc.appPrefs?.display?.fontSize && typeof document !== 'undefined') {
      document.documentElement.dataset.fontScale = verifiedDoc.appPrefs.display.fontSize;
    }

    const changed =
      nextName !== currentUser.name ||
      nextProfileImage !== currentUser.profileImage ||
      nextMobile !== currentUser.mobile ||
      nextEmail !== currentUser.email ||
      nextDesignation !== (currentUser as any).designation ||
      nextDob !== (currentUser.dob || '') ||
      nextDoj !== (currentUser.doj || '');

    if (changed) {
      // Never overwrite uid, role, branch, or status from live listener
      setCurrentUser((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          name: nextName,
          profileImage: nextProfileImage,
          mobile: nextMobile,
          email: nextEmail,
          designation: nextDesignation,
          dob: nextDob,
          doj: nextDoj,
        } as UserProfile;
      });
    }
  }, [allUsersRaw, currentUser, setCurrentUser, logout]);

  // Unified merged transactions + service_jobs (single deduplicated memo)
  const allMergedTransactions = useMemo<Transaction[]>(() => {
    return mergeTransactionsAndServiceJobs(rawTransactions, rawServiceJobs) as Transaction[];
  }, [rawTransactions, rawServiceJobs]);

  // Batched User Profile Write (updates profile metadata without overwriting uid, role, branch, status, or password)
  const batchSaveUserProfile = useCallback(
    async (staffId: string, payload: Record<string, any>) => {
      const targetDocId = String(staffId || '').trim().toUpperCase();
      if (!targetDocId) return;

      // Strip sensitive/immutable account fields so they are never overwritten or written in plaintext
      const {
        uid: _uid,
        role: _role,
        branch: _branch,
        status: _status,
        password: _password,
        ...safePayload
      } = payload || {};

      const batch = writeBatch(db);
      const writePayload = {
        ...safePayload,
        updatedAt: serverTimestamp(),
      };

      batch.set(doc(db, 'users', targetDocId), writePayload, { merge: true });
      await batch.commit();
    },
    []
  );

  // Batched Targets & Incentive Policy Write
  const batchSaveTargetsAndPolicy = useCallback(
    async (
      staffUpdates: Array<{ staffId: string; monthlyTarget: number; monthlyServiceTarget: number }>,
      policy: { incentivePerPoint: number; bonusThresholdPct: number; updatedBy: string }
    ) => {
      const batch = writeBatch(db);

      staffUpdates.forEach(({ staffId, monthlyTarget, monthlyServiceTarget }) => {
        const canonicalId = canonicalizeStaffId(staffId);
        if (!canonicalId) return;
        const targetIds = new Set<string>([canonicalId]);
        getStaffIdAliases(canonicalId).forEach((alias) => {
          if (
            allUsersRaw.some(
              (u) =>
                String(u._docId || u.id || '').toUpperCase() === alias ||
                String(u.staffId || '').toUpperCase() === alias
            )
          ) {
            targetIds.add(alias);
          }
        });

        targetIds.forEach((docId) => {
          batch.set(
            doc(db, 'users', docId),
            {
              monthlyTarget: Math.max(0, Number(monthlyTarget) || 0),
              monthlyServiceTarget: Math.max(0, Number(monthlyServiceTarget) || 0),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        });
      });

      batch.set(
        doc(db, 'app_config', 'incentives_policy'),
        {
          incentivePerPoint: Number(policy.incentivePerPoint),
          bonusThresholdPct: Number(policy.bonusThresholdPct),
          updatedBy: policy.updatedBy || 'ADMIN',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      await batch.commit();
    },
    [allUsersRaw]
  );

  const value = useMemo<RealtimeDataContextValue>(
    () => ({
      allUsersRaw,
      staffDirectory,
      rawTransactions,
      rawServiceJobs,
      allMergedTransactions,
      attendanceRecords,
      leaveRequests,
      needs,
      products,
      customers,
      notifications,
      dailyTargets,
      returnsList,
      paymentTransactions,
      expensesList,
      dayClosingsList,
      defectiveStockList,
      shopDetails,
      branches,
      rolePermissions,
      incentivesPolicy,
      backupLatest,
      syncStatus,
      lastSyncedAt,
      pendingWritesCount,
      isOnline,
      syncError,
      isInitialLoading,
      verifyServerConnection,
      batchSaveUserProfile,
      batchSaveTargetsAndPolicy,
    }),
    [
      allUsersRaw,
      staffDirectory,
      rawTransactions,
      rawServiceJobs,
      allMergedTransactions,
      attendanceRecords,
      leaveRequests,
      needs,
      products,
      customers,
      notifications,
      dailyTargets,
      returnsList,
      paymentTransactions,
      expensesList,
      dayClosingsList,
      defectiveStockList,
      shopDetails,
      branches,
      rolePermissions,
      incentivesPolicy,
      backupLatest,
      syncStatus,
      lastSyncedAt,
      pendingWritesCount,
      isOnline,
      syncError,
      isInitialLoading,
      verifyServerConnection,
      batchSaveUserProfile,
      batchSaveTargetsAndPolicy,
    ]
  );

  return <RealtimeDataContext.Provider value={value}>{children}</RealtimeDataContext.Provider>;
};

export const useRealtimeData = (): RealtimeDataContextValue => {
  const ctx = useContext(RealtimeDataContext);
  if (!ctx) {
    throw new Error('useRealtimeData must be used within a RealtimeDataProvider');
  }
  return ctx;
};
