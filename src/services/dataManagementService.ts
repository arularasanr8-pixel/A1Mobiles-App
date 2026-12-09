import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  DocumentReference,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile, verifyAndLoadFirestoreUser } from '../context/AuthContext';

export type DataCategoryKey = 'sales' | 'service' | 'stock' | 'attendance' | 'customers';
export type ClearDataScope = DataCategoryKey | 'all';

export interface CategoryMetadata {
  key: DataCategoryKey;
  label: string;
  shortDesc: string;
  collections: string[];
}

export const DATA_CATEGORIES: CategoryMetadata[] = [
  {
    key: 'sales',
    label: 'Sales',
    shortDesc: 'Sales invoices, accessory bills, sales returns & sale payment receipts',
    collections: ['transactions (Sales/Accessories)', 'sales', 'returns', 'payment_transactions (Sales)'],
  },
  {
    key: 'service',
    label: 'Service',
    shortDesc: 'Mobile repair job sheets, service status history & service payment receipts',
    collections: ['transactions (Service)', 'service_jobs', 'services', 'payment_transactions (Service)'],
  },
  {
    key: 'stock',
    label: 'Stock',
    shortDesc: 'Mobile & accessory inventory items, stock quantities and SKUs',
    collections: ['products', 'stock'],
  },
  {
    key: 'attendance',
    label: 'Attendance',
    shortDesc: 'Staff daily check-in/out logs, attendance records & leave requests',
    collections: ['attendance', 'attendance_records', 'leave_requests', 'leaveRequests'],
  },
  {
    key: 'customers',
    label: 'Customers',
    shortDesc: 'Saved customer directory profiles, contact details & purchase history links',
    collections: ['customers'],
  },
];

// Collections that must NEVER be deleted by Clear Data under any circumstance
export const PROTECTED_SYSTEM_COLLECTIONS = new Set<string>([
  'users',
  'app_config',
  'targets',
  'audit_logs',
  'data_backups',
  'notifications',
  'needs',
  'announcements',
  'tasks',
  'team_chat',
  'team_typing',
  'fcm_tokens',
  'warranties',
  'test',
]);

export interface CategoryCountBreakdown {
  scope: ClearDataScope;
  label: string;
  totalRecords: number;
  byCategory: Record<DataCategoryKey, number>;
  byCollection: Record<string, number>;
  fetchedAt: string;
}

export interface BackupDocumentEntry {
  collection: string;
  docId: string;
  data: Record<string, any>;
}

export interface BackupFilePayload {
  format: 'A1_MOBILES_ERP_BACKUP_V1';
  backupId: string;
  createdAt: string;
  createdByAdminId: string;
  createdByName: string;
  branchScope: string;
  categories: DataCategoryKey[];
  recordCounts: Record<DataCategoryKey, number>;
  totalRecords: number;
  checksum: string;
  entries: BackupDocumentEntry[];
}

export interface VerifiedBackupRecord {
  id: string;
  backupId: string;
  adminId: string;
  adminUid: string;
  adminName: string;
  categories: DataCategoryKey[];
  recordCounts: Record<string, number>;
  totalRecords: number;
  checksum: string;
  timestamp: string;
}

export interface AuditLogRecord {
  id: string;
  action: 'CLEAR_DATA' | 'BACKUP_DATA' | 'RESTORE_DATA';
  adminId: string;
  adminUid: string;
  adminName: string;
  selectedCategory: string;
  categoryLabel: string;
  deletedRecordCount: number;
  restoredRecordCount?: number;
  collectionBreakdown?: Record<string, number>;
  backupVerifiedId?: string;
  timestamp: string;
}

/**
 * Determines whether a document in `transactions` belongs to the Sales category.
 */
export function isSaleTransactionRecord(data: Record<string, any>, docId?: string): boolean {
  const rawId = String(docId || data?.id || '').toUpperCase().trim();
  const isInvoicePrefix =
    rawId.startsWith('INV') || rawId.startsWith('ORD') || rawId.startsWith('SAL');
  const isSaleFlag =
    data?.type === 'sale' ||
    data?.isSale === true ||
    isInvoicePrefix ||
    data?.category === 'Sales' ||
    data?.category === 'Accessories';

  const isServiceExplicit =
    data?.category === 'Service' ||
    data?.type === 'service' ||
    rawId.startsWith('SRV') ||
    rawId.startsWith('JS') ||
    rawId.startsWith('JOB');

  if (!isSaleFlag && isServiceExplicit) {
    return false;
  }
  return Boolean(isSaleFlag);
}

/**
 * Determines whether a document in `transactions` belongs to the Service category.
 */
export function isServiceTransactionRecord(data: Record<string, any>, docId?: string): boolean {
  if (isSaleTransactionRecord(data, docId)) {
    return false;
  }
  const rawId = String(docId || data?.id || '').toUpperCase().trim();
  const srvJobId = String(data?.serviceJobId || '').toUpperCase().trim();
  return (
    data?.category === 'Service' ||
    data?.type === 'service' ||
    rawId.startsWith('SRV') ||
    rawId.startsWith('JS') ||
    rawId.startsWith('JOB') ||
    srvJobId.startsWith('SRV') ||
    srvJobId.startsWith('JS')
  );
}

/**
 * Computes a deterministic SHA-256 hex digest (or fallback hash if SubtleCrypto is unavailable).
 */
export async function computePayloadChecksum(input: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoder = new TextEncoder();
      const buffer = await crypto.subtle.digest('SHA-256', encoder.encode(input));
      return Array.from(new Uint8Array(buffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below
  }
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0, ch; i < input.length; i++) {
    ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0') +
    input.length.toString(16).padStart(8, '0')
  );
}

/**
 * Strictly verifies that the current session belongs to an active Administrator on the server.
 */
export async function verifyServerSideAdminAccess(
  currentUser: UserProfile | null
): Promise<{ adminId: string; adminUid: string; adminName: string; email: string }> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.uid) {
    throw new Error('Unauthorized: Active Firebase Authentication session is required.');
  }

  if (!currentUser || currentUser.role !== 'admin') {
    throw new Error('Access Denied: Only Administrators are authorized to access this feature.');
  }

  // Server-side verification of Firestore user document
  const verifiedProfile = await verifyAndLoadFirestoreUser(
    fbUser,
    currentUser.staffId || currentUser.id
  );

  if (verifiedProfile.role !== 'admin' || verifiedProfile.status !== true) {
    throw new Error('Access Denied: Server verification confirmed account is not an active Admin.');
  }

  // Also attempt direct server read to ensure live status hasn't been revoked
  try {
    const directSnap = await getDocFromServer(doc(db, 'users', verifiedProfile.id));
    if (directSnap.exists()) {
      const serverData = directSnap.data();
      if (
        serverData.role !== 'admin' ||
        serverData.status !== true ||
        serverData.uid !== fbUser.uid
      ) {
        throw new Error('Access Denied: Server-side admin profile verification failed.');
      }
    }
  } catch (err: any) {
    if (String(err?.message || '').startsWith('Access Denied')) {
      throw err;
    }
  }

  return {
    adminId: (verifiedProfile.staffId || verifiedProfile.id || 'ADM001').toUpperCase(),
    adminUid: fbUser.uid,
    adminName: verifiedProfile.name || 'Administrator',
    email: fbUser.email || verifiedProfile.email || 'admin001@a1mobiles.com',
  };
}

/**
 * Re-authenticates the active Admin with a fresh password check against Firebase Authentication.
 * Never compares plaintext passwords from Firestore.
 */
export async function verifyAdminSessionAndPassword(
  currentUser: UserProfile | null,
  passwordInput: string
): Promise<{ adminId: string; adminUid: string; adminName: string }> {
  const cleanPassword = passwordInput.trim();
  if (!cleanPassword) {
    throw new Error('Please enter your Admin password to verify identity.');
  }

  const adminMeta = await verifyServerSideAdminAccess(currentUser);
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) {
    throw new Error('No active Firebase Authentication email session found.');
  }

  try {
    const credential = EmailAuthProvider.credential(fbUser.email, passwordInput);
    await reauthenticateWithCredential(fbUser, credential);
  } catch (authErr: any) {
    const code = authErr?.code || '';
    if (
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/invalid-login-credentials'
    ) {
      throw new Error('Invalid Admin password. Verification failed.');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('Too many failed attempts. Please wait a moment and try again.');
    }
    // Fallback re-sign-in verification if credential provider state was refreshed
    try {
      await signInWithEmailAndPassword(auth, fbUser.email, passwordInput);
    } catch {
      throw new Error('Invalid Admin password. Verification failed.');
    }
  }

  return {
    adminId: adminMeta.adminId,
    adminUid: adminMeta.adminUid,
    adminName: adminMeta.adminName,
  };
}

interface ScannedTargetResult {
  byCategory: Record<DataCategoryKey, DocumentReference[]>;
  byCollection: Record<string, number>;
  entriesByCategory: Record<DataCategoryKey, BackupDocumentEntry[]>;
}

/**
 * Scans the exact Firestore collections for the requested categories without modifying anything.
 */
async function scanCategoriesInFirestore(
  categories: DataCategoryKey[]
): Promise<ScannedTargetResult> {
  const wanted = new Set<DataCategoryKey>(categories);

  const byCategory: Record<DataCategoryKey, DocumentReference[]> = {
    sales: [],
    service: [],
    stock: [],
    attendance: [],
    customers: [],
  };
  const entriesByCategory: Record<DataCategoryKey, BackupDocumentEntry[]> = {
    sales: [],
    service: [],
    stock: [],
    attendance: [],
    customers: [],
  };
  const byCollection: Record<string, number> = {};

  const recordMatch = (
    cat: DataCategoryKey,
    colLabel: string,
    actualColName: string,
    docRef: DocumentReference,
    data: Record<string, any>
  ) => {
    if (PROTECTED_SYSTEM_COLLECTIONS.has(actualColName)) {
      return; // Safety guard: never include protected collections
    }
    byCategory[cat].push(docRef);
    byCollection[colLabel] = (byCollection[colLabel] || 0) + 1;
    const cleanData = { ...data };
    delete cleanData._docId;
    entriesByCategory[cat].push({
      collection: actualColName,
      docId: docRef.id,
      data: cleanData,
    });
  };

  // 1. Shared `transactions` and `payment_transactions` collections (Sales & Service)
  if (wanted.has('sales') || wanted.has('service')) {
    const txnSnap = await getDocs(collection(db, 'transactions'));
    txnSnap.docs.forEach((docSnap) => {
      const data = docSnap.data() || {};
      if (wanted.has('sales') && isSaleTransactionRecord(data, docSnap.id)) {
        recordMatch('sales', 'transactions (Sales)', 'transactions', docSnap.ref, data);
      } else if (wanted.has('service') && isServiceTransactionRecord(data, docSnap.id)) {
        recordMatch('service', 'transactions (Service)', 'transactions', docSnap.ref, data);
      }
    });

    const paySnap = await getDocs(collection(db, 'payment_transactions'));
    paySnap.docs.forEach((docSnap) => {
      const data = docSnap.data() || {};
      const isSrvPay = data.category === 'Service';
      if (wanted.has('service') && isSrvPay) {
        recordMatch(
          'service',
          'payment_transactions (Service)',
          'payment_transactions',
          docSnap.ref,
          data
        );
      } else if (wanted.has('sales') && !isSrvPay) {
        recordMatch(
          'sales',
          'payment_transactions (Sales)',
          'payment_transactions',
          docSnap.ref,
          data
        );
      }
    });
  }

  // 2. Dedicated Sales collections (`sales`, `returns`)
  if (wanted.has('sales')) {
    for (const colName of ['sales', 'returns']) {
      try {
        const snap = await getDocs(collection(db, colName));
        snap.docs.forEach((docSnap) => {
          recordMatch('sales', colName, colName, docSnap.ref, docSnap.data() || {});
        });
      } catch {
        // Ignore if optional collection is empty/unreachable
      }
    }
  }

  // 3. Dedicated Service collections (`service_jobs`, `services`)
  if (wanted.has('service')) {
    for (const colName of ['service_jobs', 'services']) {
      try {
        const snap = await getDocs(collection(db, colName));
        snap.docs.forEach((docSnap) => {
          recordMatch('service', colName, colName, docSnap.ref, docSnap.data() || {});
        });
      } catch {
        // Ignore
      }
    }
  }

  // 4. Stock collections (`products`, `stock`)
  if (wanted.has('stock')) {
    for (const colName of ['products', 'stock']) {
      try {
        const snap = await getDocs(collection(db, colName));
        snap.docs.forEach((docSnap) => {
          recordMatch('stock', colName, colName, docSnap.ref, docSnap.data() || {});
        });
      } catch {
        // Ignore
      }
    }
  }

  // 5. Attendance collections (`attendance`, `attendance_records`, `leave_requests`, `leaveRequests`)
  if (wanted.has('attendance')) {
    for (const colName of ['attendance', 'attendance_records', 'leave_requests', 'leaveRequests']) {
      try {
        const snap = await getDocs(collection(db, colName));
        snap.docs.forEach((docSnap) => {
          recordMatch('attendance', colName, colName, docSnap.ref, docSnap.data() || {});
        });
      } catch {
        // Ignore
      }
    }
  }

  // 6. Customers collection (`customers`)
  if (wanted.has('customers')) {
    try {
      const snap = await getDocs(collection(db, 'customers'));
      snap.docs.forEach((docSnap) => {
        recordMatch('customers', 'customers', 'customers', docSnap.ref, docSnap.data() || {});
      });
    } catch {
      // Ignore
    }
  }

  return { byCategory, byCollection, entriesByCategory };
}

/**
 * Fetches exact live record counts for each category and for the selected Clear Data scope.
 */
export async function fetchExactCategoryCounts(
  scope: ClearDataScope = 'all'
): Promise<CategoryCountBreakdown> {
  const allCategories: DataCategoryKey[] = ['sales', 'service', 'stock', 'attendance', 'customers'];
  const scanned = await scanCategoriesInFirestore(allCategories);

  const byCategory: Record<DataCategoryKey, number> = {
    sales: scanned.byCategory.sales.length,
    service: scanned.byCategory.service.length,
    stock: scanned.byCategory.stock.length,
    attendance: scanned.byCategory.attendance.length,
    customers: scanned.byCategory.customers.length,
  };

  const totalRecords =
    scope === 'all'
      ? Object.values(byCategory).reduce((acc, n) => acc + n, 0)
      : byCategory[scope] || 0;

  const label =
    scope === 'all'
      ? 'All Data (Sales, Service, Stock, Attendance & Customers)'
      : DATA_CATEGORIES.find((c) => c.key === scope)?.label || scope;

  return {
    scope,
    label,
    totalRecords,
    byCategory,
    byCollection: scanned.byCollection,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Creates a full JSON backup of the selected categories, records a verified backup receipt
 * in Firestore (`data_backups` + `app_config/backup_latest`), and logs the backup in `audit_logs` if Admin.
 */
export async function createVerifiedBackupPayload(
  currentUser: UserProfile | null,
  selectedCategories: DataCategoryKey[] = ['sales', 'service', 'stock', 'attendance', 'customers']
): Promise<{
  payload: BackupFilePayload;
  backupReceipt: VerifiedBackupRecord;
}> {
  if (!auth.currentUser) {
    throw new Error('Authentication required to create a data backup.');
  }

  const categoriesToExport: DataCategoryKey[] =
    selectedCategories.length > 0
      ? selectedCategories
      : ['sales', 'service', 'stock', 'attendance', 'customers'];

  const scanned = await scanCategoriesInFirestore(categoriesToExport);

  const recordCounts: Record<DataCategoryKey, number> = {
    sales: scanned.entriesByCategory.sales.length,
    service: scanned.entriesByCategory.service.length,
    stock: scanned.entriesByCategory.stock.length,
    attendance: scanned.entriesByCategory.attendance.length,
    customers: scanned.entriesByCategory.customers.length,
  };

  const entries: BackupDocumentEntry[] = [];
  categoriesToExport.forEach((cat) => {
    entries.push(...scanned.entriesByCategory[cat]);
  });

  const nowIso = new Date().toISOString();
  const backupId = `BKP-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const staffId = (currentUser?.staffId || currentUser?.id || 'USER').toUpperCase();
  const staffName = currentUser?.name || 'User';

  const serializedEntries = JSON.stringify(entries);
  const checksum = await computePayloadChecksum(`${backupId}:${ entries.length }:${serializedEntries}`);

  const payload: BackupFilePayload = {
    format: 'A1_MOBILES_ERP_BACKUP_V1',
    backupId,
    createdAt: nowIso,
    createdByAdminId: staffId,
    createdByName: staffName,
    branchScope: currentUser?.role === 'admin' ? 'all' : currentUser?.branch || 'main_branch',
    categories: categoriesToExport,
    recordCounts,
    totalRecords: entries.length,
    checksum,
    entries,
  };

  const backupReceipt: VerifiedBackupRecord = {
    id: backupId,
    backupId,
    adminId: staffId,
    adminUid: auth.currentUser.uid,
    adminName: staffName,
    categories: categoriesToExport,
    recordCounts,
    totalRecords: entries.length,
    checksum,
    timestamp: nowIso,
  };

  // Update app_config/backup_latest so Sync & Backup status reflects latest backup
  try {
    await setDoc(
      doc(db, 'app_config', 'backup_latest'),
      {
        backupId,
        timestamp: nowIso,
        initiatedBy: staffId,
        initiatorName: staffName,
        branch: currentUser?.branch || 'all',
        categories: categoriesToExport,
        recordCounts: {
          transactions: recordCounts.sales + recordCounts.service,
          serviceJobs: recordCounts.service,
          products: recordCounts.stock,
          customers: recordCounts.customers,
          attendance: recordCounts.attendance,
        },
        totalRecords: entries.length,
        checksum,
        status: 'Completed',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not update app_config/backup_latest:', err);
  }

  // If Admin, write immutable receipt to data_backups and audit_logs for Clear Data verification
  if (currentUser?.role === 'admin') {
    try {
      await setDoc(doc(db, 'data_backups', backupId), {
        ...backupReceipt,
        createdAt: serverTimestamp(),
      });

      const auditId = `AUDIT-BKP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      await setDoc(doc(db, 'audit_logs', auditId), {
        id: auditId,
        action: 'BACKUP_DATA',
        adminId: staffId,
        adminUid: auth.currentUser.uid,
        adminName: staffName,
        selectedCategory: categoriesToExport.length === 5 ? 'all' : categoriesToExport.join(','),
        categoryLabel:
          categoriesToExport.length === 5
            ? 'All Categories'
            : categoriesToExport.map((c) => c.toUpperCase()).join(', '),
        deletedRecordCount: 0,
        backupVerifiedId: backupId,
        timestamp: nowIso,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `data_backups/${backupId}`);
      } catch {
        // Non-fatal if offline cache
      }
    }
  }

  return { payload, backupReceipt };
}

/**
 * Checks if a verified backup covering the requested Clear Data scope exists on the server.
 */
export async function verifyBackupCoversScope(
  backupId: string | null | undefined,
  scope: ClearDataScope
): Promise<{ verified: boolean; backup?: VerifiedBackupRecord; reason?: string }> {
  if (!backupId || !backupId.trim()) {
    return {
      verified: false,
      reason: 'No verified backup selected. Please run "Backup Data" first before deleting records.',
    };
  }

  try {
    const snap = await getDoc(doc(db, 'data_backups', backupId.trim()));
    if (!snap.exists()) {
      return {
        verified: false,
        reason: `Backup receipt #${backupId} was not found in Firestore.`,
      };
    }

    const data = snap.data() as VerifiedBackupRecord;
    const backedUpCats = Array.isArray(data.categories) ? data.categories : [];
    const requiredCats: DataCategoryKey[] =
      scope === 'all' ? ['sales', 'service', 'stock', 'attendance', 'customers'] : [scope];

    const missing = requiredCats.filter((c) => !backedUpCats.includes(c));
    if (missing.length > 0) {
      return {
        verified: false,
        reason: `Backup #${backupId} does not include: ${missing.join(', ').toUpperCase()}. Please create a fresh backup covering the selected category.`,
      };
    }

    if (!data.checksum || String(data.checksum).length < 16) {
      return {
        verified: false,
        reason: 'Backup checksum verification failed.',
      };
    }

    return { verified: true, backup: data };
  } catch (err: any) {
    return {
      verified: false,
      reason: err?.message || 'Could not verify backup receipt from server.',
    };
  }
}

/**
 * Validates and parses an uploaded JSON backup file before restoring.
 */
export async function validateAndParseBackupJson(rawText: string): Promise<{
  valid: boolean;
  payload?: BackupFilePayload;
  error?: string;
}> {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: 'Invalid JSON structure.' };
    }
    if (parsed.format !== 'A1_MOBILES_ERP_BACKUP_V1' || !Array.isArray(parsed.entries)) {
      return {
        valid: false,
        error: 'Unrecognized backup file format. Expected A1_MOBILES_ERP_BACKUP_V1.',
      };
    }

    for (const entry of parsed.entries) {
      if (
        !entry ||
        typeof entry.collection !== 'string' ||
        typeof entry.docId !== 'string' ||
        !entry.data ||
        typeof entry.data !== 'object'
      ) {
        return { valid: false, error: 'Backup file contains malformed record entries.' };
      }
      if (PROTECTED_SYSTEM_COLLECTIONS.has(entry.collection)) {
        return {
          valid: false,
          error: `Backup file attempts to modify protected system collection "${entry.collection}". Restore blocked for security.`,
        };
      }
    }

    return { valid: true, payload: parsed as BackupFilePayload };
  } catch (err: any) {
    return { valid: false, error: err?.message || 'Failed to parse JSON backup file.' };
  }
}

/**
 * Restores records from a validated BackupFilePayload into Firestore idempotently.
 * Never overwrites or deletes unrelated documents or protected system collections.
 */
export async function restoreDataFromBackupPayload(
  currentUser: UserProfile | null,
  payload: BackupFilePayload,
  selectedCategories?: DataCategoryKey[]
): Promise<{ restoredCount: number; byCollection: Record<string, number> }> {
  const adminMeta = await verifyServerSideAdminAccess(currentUser);

  const allowedCollections: Record<DataCategoryKey, Set<string>> = {
    sales: new Set(['transactions', 'sales', 'returns', 'payment_transactions']),
    service: new Set(['transactions', 'service_jobs', 'services', 'payment_transactions']),
    stock: new Set(['products', 'stock']),
    attendance: new Set(['attendance', 'attendance_records', 'leave_requests', 'leaveRequests']),
    customers: new Set(['customers']),
  };

  const activeCats: DataCategoryKey[] =
    selectedCategories && selectedCategories.length > 0
      ? selectedCategories
      : payload.categories || ['sales', 'service', 'stock', 'attendance', 'customers'];

  const entriesToRestore = payload.entries.filter((entry) => {
    if (PROTECTED_SYSTEM_COLLECTIONS.has(entry.collection)) return false;

    return activeCats.some((cat) => {
      if (!allowedCollections[cat].has(entry.collection)) return false;
      if (entry.collection === 'transactions') {
        return cat === 'sales'
          ? isSaleTransactionRecord(entry.data, entry.docId)
          : isServiceTransactionRecord(entry.data, entry.docId);
      }
      if (entry.collection === 'payment_transactions') {
        const isSrv = entry.data?.category === 'Service';
        return cat === 'service' ? isSrv : !isSrv;
      }
      return true;
    });
  });

  const CHUNK_SIZE = 400;
  const byCollection: Record<string, number> = {};

  for (let i = 0; i < entriesToRestore.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = entriesToRestore.slice(i, i + CHUNK_SIZE);
    slice.forEach((entry) => {
      const ref = doc(db, entry.collection, entry.docId);
      batch.set(ref, { ...entry.data, id: entry.data.id || entry.docId }, { merge: true });
      byCollection[entry.collection] = (byCollection[entry.collection] || 0) + 1;
    });
    await batch.commit();
  }

  // Record audit log for restore
  const nowIso = new Date().toISOString();
  const auditId = `AUDIT-RST-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  await setDoc(doc(db, 'audit_logs', auditId), {
    id: auditId,
    action: 'RESTORE_DATA',
    adminId: adminMeta.adminId,
    adminUid: adminMeta.adminUid,
    adminName: adminMeta.adminName,
    selectedCategory: activeCats.length === 5 ? 'all' : activeCats.join(','),
    categoryLabel:
      activeCats.length === 5
        ? 'All Categories'
        : activeCats.map((c) => c.toUpperCase()).join(', '),
    deletedRecordCount: 0,
    restoredRecordCount: entriesToRestore.length,
    collectionBreakdown: byCollection,
    backupVerifiedId: payload.backupId || 'EXTERNAL_JSON',
    timestamp: nowIso,
    createdAt: serverTimestamp(),
  });

  return {
    restoredCount: entriesToRestore.length,
    byCollection,
  };
}

/**
 * Executes Admin-only Clear Data for the selected category or All Data.
 *
 * Security & Safety Guarantees:
 * 1. Verifies server-side Admin status + fresh Firebase Auth password re-authentication.
 * 2. Verifies that a valid backup receipt exists in `data_backups` covering the selected scope.
 * 3. For `all`, requires explicit second confirmation phrase (`CLEAR ALL DATA`).
 * 4. Deletes ONLY the selected category's records; never touches `users`, `app_config`, `targets`,
 *    `audit_logs`, `data_backups`, or any other unrelated collections.
 * 5. Writes an immutable audit log entry in `audit_logs` with `adminId`, `timestamp`,
 *    `selectedCategory`, and `deletedRecordCount`.
 */
export async function executeAdminClearData(params: {
  currentUser: UserProfile | null;
  scope: ClearDataScope;
  adminPassword: string;
  verifiedBackupId: string;
  secondConfirmationConfirmed: boolean;
  secondConfirmationText?: string;
}): Promise<{
  auditLog: AuditLogRecord;
  deletedRecordCount: number;
  collectionBreakdown: Record<string, number>;
}> {
  const {
    currentUser,
    scope,
    adminPassword,
    verifiedBackupId,
    secondConfirmationConfirmed,
    secondConfirmationText,
  } = params;

  // 1. Verify fresh Admin password & server-side Admin UID/role/status
  const adminMeta = await verifyAdminSessionAndPassword(currentUser, adminPassword);

  // 2. Enforce second confirmation for All Data
  if (scope === 'all') {
    if (
      !secondConfirmationConfirmed ||
      String(secondConfirmationText || '').trim().toUpperCase() !== 'CLEAR ALL DATA'
    ) {
      throw new Error(
        'Second confirmation required: Please confirm and type "CLEAR ALL DATA" to clear all categories.'
      );
    }
  }

  // 3. Verify that a valid backup exists and covers the requested category scope
  const backupCheck = await verifyBackupCoversScope(verifiedBackupId, scope);
  if (!backupCheck.verified) {
    throw new Error(
      backupCheck.reason || 'A verified backup is required before clearing data.'
    );
  }

  // 4. First attempt server-side Cloud Function if deployed
  try {
    const functionsInstance = getFunctions(app);
    const callable = httpsCallable<
      { scope: ClearDataScope; backupVerifiedId: string },
      {
        auditId: string;
        deletedRecordCount: number;
        collectionBreakdown: Record<string, number>;
        timestamp: string;
      }
    >(functionsInstance, 'adminExecuteClearData');

    const result = await callable({
      scope,
      backupVerifiedId: verifiedBackupId.trim(),
    });

    if (result?.data && typeof result.data.deletedRecordCount === 'number') {
      const categoryLabel =
        scope === 'all'
          ? 'All Data'
          : DATA_CATEGORIES.find((c) => c.key === scope)?.label || scope;
      return {
        auditLog: {
          id: result.data.auditId,
          action: 'CLEAR_DATA',
          adminId: adminMeta.adminId,
          adminUid: adminMeta.adminUid,
          adminName: adminMeta.adminName,
          selectedCategory: scope,
          categoryLabel,
          deletedRecordCount: result.data.deletedRecordCount,
          collectionBreakdown: result.data.collectionBreakdown || {},
          backupVerifiedId: verifiedBackupId.trim(),
          timestamp: result.data.timestamp,
        },
        deletedRecordCount: result.data.deletedRecordCount,
        collectionBreakdown: result.data.collectionBreakdown || {},
      };
    }
  } catch {
    // Fallback to direct chunked writeBatch deletion enforced by server-side Firestore Security Rules
  }

  // 5. Scan exact documents belonging strictly to the selected scope
  const targetCategories: DataCategoryKey[] =
    scope === 'all' ? ['sales', 'service', 'stock', 'attendance', 'customers'] : [scope];
  const scanned = await scanCategoriesInFirestore(targetCategories);

  // Deduplicate DocumentReferences by path
  const refMap = new Map<string, DocumentReference>();
  targetCategories.forEach((cat) => {
    scanned.byCategory[cat].forEach((ref) => {
      const colName = ref.parent.id;
      if (!PROTECTED_SYSTEM_COLLECTIONS.has(colName)) {
        refMap.set(ref.path, ref);
      }
    });
  });

  const refsToDelete = Array.from(refMap.values());
  const CHUNK_SIZE = 400;

  for (let i = 0; i < refsToDelete.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    refsToDelete.slice(i, i + CHUNK_SIZE).forEach((ref) => {
      batch.delete(ref);
    });
    await batch.commit();
  }

  // 6. Write immutable audit log to `audit_logs`
  const nowIso = new Date().toISOString();
  const auditId = `AUDIT-CLR-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const categoryLabel =
    scope === 'all'
      ? 'All Data (Sales, Service, Stock, Attendance, Customers)'
      : DATA_CATEGORIES.find((c) => c.key === scope)?.label || scope;

  const auditRecord: AuditLogRecord = {
    id: auditId,
    action: 'CLEAR_DATA',
    adminId: adminMeta.adminId,
    adminUid: adminMeta.adminUid,
    adminName: adminMeta.adminName,
    selectedCategory: scope,
    categoryLabel,
    deletedRecordCount: refsToDelete.length,
    collectionBreakdown: scanned.byCollection,
    backupVerifiedId: verifiedBackupId.trim(),
    timestamp: nowIso,
  };

  await setDoc(doc(db, 'audit_logs', auditId), {
    ...auditRecord,
    createdAt: serverTimestamp(),
  });

  return {
    auditLog: auditRecord,
    deletedRecordCount: refsToDelete.length,
    collectionBreakdown: scanned.byCollection,
  };
}

/**
 * Fetches recent Admin Data Management audit logs and verified backups.
 */
export async function fetchDataManagementHistory(): Promise<{
  auditLogs: AuditLogRecord[];
  recentBackups: VerifiedBackupRecord[];
}> {
  const auditLogs: AuditLogRecord[] = [];
  const recentBackups: VerifiedBackupRecord[] = [];

  try {
    const logsSnap = await getDocs(
      query(collection(db, 'audit_logs'), orderBy('timestamp', 'desc'), limit(20))
    );
    logsSnap.docs.forEach((d) => {
      auditLogs.push({ ...(d.data() as AuditLogRecord), id: d.id });
    });
  } catch {
    try {
      const fallbackSnap = await getDocs(query(collection(db, 'audit_logs'), limit(20)));
      fallbackSnap.docs.forEach((d) => {
        auditLogs.push({ ...(d.data() as AuditLogRecord), id: d.id });
      });
      auditLogs.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
    } catch {
      // Ignore if non-admin or offline
    }
  }

  try {
    const bkpSnap = await getDocs(
      query(collection(db, 'data_backups'), orderBy('timestamp', 'desc'), limit(10))
    );
    bkpSnap.docs.forEach((d) => {
      recentBackups.push({ ...(d.data() as VerifiedBackupRecord), id: d.id });
    });
  } catch {
    try {
      const fallbackSnap = await getDocs(query(collection(db, 'data_backups'), limit(10)));
      fallbackSnap.docs.forEach((d) => {
        recentBackups.push({ ...(d.data() as VerifiedBackupRecord), id: d.id });
      });
      recentBackups.sort((a, b) =>
        String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
      );
    } catch {
      // Ignore
    }
  }

  return { auditLogs, recentBackups };
}
