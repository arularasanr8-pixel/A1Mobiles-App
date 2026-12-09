import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getFirestore, 
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  doc, 
  getDocFromServer,
  enableNetwork,
  setLogLevel
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import firebaseConfigJson from '../../firebase-applet-config.json';

// Silence internal Firestore SDK transient offline/timeout console.error noise;
// all application-level errors are explicitly handled and reported via handleFirestoreError.
try {
  setLogLevel('silent');
} catch {
  // Ignore if not supported in current environment
}

const firebaseConfig = {
  projectId: firebaseConfigJson.projectId,
  appId: firebaseConfigJson.appId,
  apiKey: firebaseConfigJson.apiKey,
  authDomain: firebaseConfigJson.authDomain,
  storageBucket: firebaseConfigJson.storageBucket,
  messagingSenderId: firebaseConfigJson.messagingSenderId
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firestore instance with persistent local cache and auto-detecting transport
const customDbId = firebaseConfigJson.firestoreDatabaseId && firebaseConfigJson.firestoreDatabaseId !== '(default)'
  ? firebaseConfigJson.firestoreDatabaseId
  : undefined;

let firestoreDb;
try {
  firestoreDb = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    }),
    experimentalAutoDetectLongPolling: true
  }, customDbId);
} catch {
  try {
    firestoreDb = initializeFirestore(app, {
      localCache: memoryLocalCache(),
      experimentalAutoDetectLongPolling: true
    }, customDbId);
  } catch {
    try {
      firestoreDb = customDbId ? getFirestore(app, customDbId) : getFirestore(app);
    } catch {
      firestoreDb = getFirestore(app);
    }
  }
}

export const db = firestoreDb;

export const auth = getAuth(app);

// Get Firebase Storage instance
export const storage = getStorage(app);

// Re-enable Firestore network transport only when recovering from offline state
if (typeof window !== 'undefined') {
  let wasOffline = !navigator.onLine;
  window.addEventListener('offline', () => {
    wasOffline = true;
  });
  const triggerReconnect = () => {
    if (navigator.onLine && wasOffline) {
      wasOffline = false;
      enableNetwork(db).catch(() => {
        // Ignore transient reconnect errors
      });
    }
  };
  window.addEventListener('online', triggerReconnect);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      triggerReconnect();
    }
  });
}

// Validate connection to Firestore on startup with graceful offline cache fallback
export async function testConnection() {
  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('the client is offline') || msg.includes('unavailable')) {
      console.warn('Firestore operating in offline/cached mode until backend is reachable.');
    }
  }
}
testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errMsg = error instanceof Error ? error.message : String(error);
  const errCode = (error as any)?.code || '';

  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };

  // If the error is network unavailable, offline mode, or a transient multi-tab watch-stream Target ID collision,
  // log warning gracefully so the application continues seamlessly without crashing.
  const lowerErrMsg = errMsg.toLowerCase();
  if (
    errCode === 'unavailable' ||
    errCode === 'failed-precondition' ||
    lowerErrMsg.includes('unavailable') ||
    lowerErrMsg.includes('offline') ||
    lowerErrMsg.includes('could not reach cloud firestore') ||
    lowerErrMsg.includes('target id already exists')
  ) {
    console.warn('Firestore transient/offline notice:', JSON.stringify(errInfo));
    return;
  }

  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}


