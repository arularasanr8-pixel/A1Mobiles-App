import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';

export interface QueueItem {
  id: string;
  type: 'sale' | 'repair' | 'status_update' | 'customer' | 'generic';
  action: 'create' | 'update' | 'delete';
  collectionName: string;
  docId: string;
  payload: any;
  timestamp: number;
  status: 'pending' | 'syncing' | 'failed' | 'synced';
  retryCount: number;
  lastError?: string;
  metadata?: {
    title?: string;
    customerName?: string;
    amount?: number;
  };
}

export interface QueueState {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  items: QueueItem[];
}

const DB_NAME = 'A1Mobiles_OfflineQueue_DB';
const DB_VERSION = 1;
const STORE_NAME = 'offline_transactions_queue';

let dbInstancePromise: Promise<IDBDatabase> | null = null;

function getDB(): Promise<IDBDatabase> {
  if (dbInstancePromise) return dbInstancePromise;

  dbInstancePromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this environment'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };

    request.onsuccess = (event: Event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      resolve(db);
    };

    request.onerror = (event: Event) => {
      console.error('IndexedDB open error:', (event.target as IDBOpenDBRequest).error);
      dbInstancePromise = null;
      reject((event.target as IDBOpenDBRequest).error);
    };
  });

  return dbInstancePromise;
}

// Global subscribers for reactive UI state updates
type QueueStateListener = (state: QueueState) => void;
const listeners = new Set<QueueStateListener>();

let currentState: QueueState = {
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  pendingCount: 0,
  isSyncing: false,
  lastSyncedAt: null,
  items: []
};

function notifyListeners() {
  listeners.forEach((fn) => fn(currentState));
}

export function subscribeQueueState(listener: QueueStateListener) {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

// Refresh state from IndexedDB
export async function refreshQueueState(): Promise<QueueState> {
  try {
    const items = await getAllQueueItems();
    const pendingItems = items.filter((i) => i.status === 'pending' || i.status === 'syncing' || i.status === 'failed');
    currentState = {
      ...currentState,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      pendingCount: pendingItems.length,
      items: pendingItems
    };
    notifyListeners();
    return currentState;
  } catch (err) {
    console.warn('Failed to refresh offline queue state:', err);
    return currentState;
  }
}

// --------------------------------------------------------------------------
// Core IndexedDB CRUD
// --------------------------------------------------------------------------

export async function enqueueOfflineItem(
  params: Omit<QueueItem, 'id' | 'timestamp' | 'status' | 'retryCount'>
): Promise<QueueItem> {
  const db = await getDB();
  const queueItem: QueueItem = {
    ...params,
    id: `q_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
    timestamp: Date.now(),
    status: 'pending',
    retryCount: 0
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.add(queueItem);

    req.onsuccess = () => {
      console.log(`[OfflineQueue] Enqueued transaction item: ${queueItem.docId} (${queueItem.type})`);
      refreshQueueState().then(() => {
        // Automatically attempt sync if network connection is active
        if (navigator.onLine) {
          triggerAutoSync();
        }
      });
      resolve(queueItem);
    };

    req.onerror = (e) => {
      console.error('[OfflineQueue] Error adding item to IndexedDB:', (e.target as IDBRequest).error);
      reject((e.target as IDBRequest).error);
    };
  });
}

export async function getAllQueueItems(): Promise<QueueItem[]> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();

    req.onsuccess = () => {
      const items: QueueItem[] = req.result || [];
      // Sort by timestamp ascending
      items.sort((a, b) => a.timestamp - b.timestamp);
      resolve(items);
    };

    req.onerror = (e) => {
      reject((e.target as IDBRequest).error);
    };
  });
}

export async function removeQueueItem(id: string): Promise<void> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);

    req.onsuccess = () => {
      refreshQueueState();
      resolve();
    };

    req.onerror = (e) => {
      reject((e.target as IDBRequest).error);
    };
  });
}

export async function updateQueueItem(item: QueueItem): Promise<void> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(item);

    req.onsuccess = () => {
      refreshQueueState();
      resolve();
    };

    req.onerror = (e) => {
      reject((e.target as IDBRequest).error);
    };
  });
}

export async function clearAllQueueItems(): Promise<void> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.clear();

    req.onsuccess = () => {
      refreshQueueState();
      resolve();
    };

    req.onerror = (e) => {
      reject((e.target as IDBRequest).error);
    };
  });
}

export async function removeQueuedItemsByDocIds(
  collectionName: string,
  docIds: string[]
): Promise<void> {
  const targets = new Set(docIds.map((id) => String(id || '').trim()).filter(Boolean));
  if (targets.size === 0) return;

  try {
    const items = await getAllQueueItems();
    const matching = items.filter(
      (it) =>
        it.collectionName === collectionName &&
        (targets.has(String(it.docId || '').trim()) ||
          targets.has(String(it.payload?.id || '').trim()))
    );
    for (const item of matching) {
      await removeQueueItem(item.id);
    }
  } catch (err) {
    console.warn('[OfflineQueue] Failed to purge deleted doc IDs from queue:', err);
  }
}

// --------------------------------------------------------------------------
// Auto-Sync Mechanism with Firestore
// --------------------------------------------------------------------------

let syncInProgress = false;

export async function triggerAutoSync(): Promise<{ syncedCount: number; failedCount: number }> {
  if (syncInProgress) {
    console.log('[OfflineQueue] Sync already in progress, skipping duplicate trigger.');
    return { syncedCount: 0, failedCount: 0 };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    console.log('[OfflineQueue] Device is offline. Sync deferred until network is restored.');
    return { syncedCount: 0, failedCount: 0 };
  }

  const items = await getAllQueueItems();
  const pendingItems = items.filter((i) => i.status === 'pending' || i.status === 'failed');

  if (pendingItems.length === 0) {
    return { syncedCount: 0, failedCount: 0 };
  }

  syncInProgress = true;
  currentState = { ...currentState, isSyncing: true };
  notifyListeners();

  let syncedCount = 0;
  let failedCount = 0;

  console.log(`[OfflineQueue] Starting auto-sync for ${pendingItems.length} queued transactions...`);

  for (const item of pendingItems) {
    // Check if network connection dropped mid-sync
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      console.warn('[OfflineQueue] Network connection lost during sync. Pausing queue processing.');
      item.status = 'pending';
      await updateQueueItem(item);
      break;
    }

    item.status = 'syncing';
    await updateQueueItem(item);

    try {
      const docRef = doc(db, item.collectionName, item.docId);

      if (item.action === 'create' || item.action === 'update') {
        await setDoc(docRef, item.payload, { merge: true });
      } else if (item.action === 'delete') {
        await deleteDoc(docRef);
      }

      console.log(`[OfflineQueue] Successfully synced ${item.docId} (${item.type}) to Firestore!`);
      syncedCount++;

      // Remove item from IndexedDB once successfully committed to Firestore
      await removeQueueItem(item.id);

      // Trigger custom browser event for toast UI or component listeners
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('offline_item_synced', {
            detail: { item }
          })
        );
      }
    } catch (error: any) {
      const errMsg = error instanceof Error ? error.message : String(error);
      console.warn(`[OfflineQueue] Error syncing item ${item.docId}:`, errMsg);

      // Check if error is network related (stay in queue for next reconnect)
      const isNetworkIssue =
        errMsg.toLowerCase().includes('offline') ||
        errMsg.toLowerCase().includes('unavailable') ||
        errMsg.toLowerCase().includes('network') ||
        errMsg.toLowerCase().includes('failed to fetch');

      if (isNetworkIssue) {
        item.status = 'pending';
        item.lastError = 'Network connection unavailable';
        await updateQueueItem(item);
        // Break out loop to wait for reconnect event
        break;
      } else {
        item.retryCount = (item.retryCount || 0) + 1;
        if (item.retryCount >= 5) {
          item.status = 'failed';
          item.lastError = errMsg;
          failedCount++;
        } else {
          item.status = 'pending';
          item.lastError = errMsg;
        }
        await updateQueueItem(item);
      }
    }
  }

  syncInProgress = false;
  currentState = {
    ...currentState,
    isSyncing: false,
    lastSyncedAt: syncedCount > 0 ? new Date() : currentState.lastSyncedAt
  };
  await refreshQueueState();

  return { syncedCount, failedCount };
}

// --------------------------------------------------------------------------
// Network Listeners Initialization
// --------------------------------------------------------------------------

let isInitialized = false;

export function initOfflineQueueAutoSync() {
  if (isInitialized || typeof window === 'undefined') return;
  isInitialized = true;

  // Sync state initially
  refreshQueueState();

  // Network connection status listeners
  window.addEventListener('online', () => {
    console.log('[OfflineQueue] Device came ONLINE. Triggering automatic background sync...');
    currentState = { ...currentState, isOnline: true };
    notifyListeners();
    // Delay slightly to let socket handshake stabilize
    setTimeout(() => {
      triggerAutoSync();
    }, 1200);
  });

  window.addEventListener('offline', () => {
    console.log('[OfflineQueue] Device went OFFLINE. Offline transactions will be queued locally in IndexedDB.');
    currentState = { ...currentState, isOnline: false };
    notifyListeners();
  });

  // Periodic heartbeat sync every 20 seconds if queue has items
  setInterval(() => {
    if (navigator.onLine && currentState.pendingCount > 0 && !syncInProgress) {
      triggerAutoSync();
    }
  }, 20000);
}

// Helper wrapper to write a transaction to Firestore with automatic fallback to IndexedDB Queue
export async function saveTransactionWithOfflineQueue(
  transactionData: any,
  collectionName = 'transactions',
  action: 'create' | 'update' = 'create'
): Promise<{ success: boolean; isQueuedOffline: boolean; docId: string }> {
  const docId = transactionData.id || `TXN_${Date.now()}`;
  const payload = { ...transactionData, id: docId };

  // If navigator is explicitly offline, queue directly to IndexedDB
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await enqueueOfflineItem({
      type: payload.category === 'Service' || String(docId).startsWith('SRV') || String(docId).startsWith('JS') ? 'repair' : 'sale',
      action,
      collectionName,
      docId,
      payload,
      metadata: {
        title: payload.brandModel || payload.model || docId,
        customerName: payload.customerName || 'Walk-in Customer',
        amount: payload.price || payload.totalAmount || 0
      }
    });
    return { success: true, isQueuedOffline: true, docId };
  }

  // If online, attempt direct write to Firestore
  try {
    const docRef = doc(db, collectionName, docId);
    await setDoc(docRef, payload, { merge: true });
    return { success: true, isQueuedOffline: false, docId };
  } catch (err: any) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.warn('[OfflineQueue] Direct Firestore write failed or network interrupted. Queuing to IndexedDB:', errMsg);
    
    // Catch offline / network errors and gracefully queue in IndexedDB
    await enqueueOfflineItem({
      type: payload.category === 'Service' || String(docId).startsWith('SRV') || String(docId).startsWith('JS') ? 'repair' : 'sale',
      action,
      collectionName,
      docId,
      payload,
      metadata: {
        title: payload.brandModel || payload.model || docId,
        customerName: payload.customerName || 'Walk-in Customer',
        amount: payload.price || payload.totalAmount || 0
      }
    });

    return { success: true, isQueuedOffline: true, docId };
  }
}
