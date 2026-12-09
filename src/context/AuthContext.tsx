import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User,
  UserCredential,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

export interface UserProfile {
  id: string; // Document ID / Staff ID (used interchangeably)
  uid?: string; // Firebase Auth UID
  staffId?: string; // Staff ID (from Firestore document)
  name: string;
  role: 'admin' | 'staff';
  designation?: string;
  branch: string; // 'main_branch' | 'branch_2' | 'all'
  mobile: string;
  email?: string;
  status?: boolean; // active/disabled
  profileImage?: string; // Profile image URL if available
  password?: string; // Legacy optional field (never used for auth or cached)
  dob?: string; // Date of Birth
  doj?: string; // Date of Joining
}

export interface AuthContextType {
  currentUser: UserProfile | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  firebaseUser: User | null;
  isAuthenticated: boolean;
  loading: boolean;
  loginWithStaffId: (staffIdInput: string, password: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Convert Staff ID to lowercase email:
 * staff001 -> staff001@a1mobiles.com
 */
export function staffIdToAuthEmail(staffIdInput: string): string {
  const clean = staffIdInput.trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('@')) return clean;
  return `${clean}@a1mobiles.com`;
}

/**
 * Normalize Staff ID to canonical uppercase Firestore document ID:
 * ADM001 / ADMIN001 -> ADM001
 * STAFF001..004 / STF001..004 -> STAFF001..004
 */
export function normalizeCanonicalStaffId(input: string): string {
  const raw = input.trim();
  const prefix = raw.includes('@') ? raw.split('@')[0] : raw;
  const upper = prefix.trim().toUpperCase();
  if (upper === 'ADMIN001' || upper === 'ADM001') return 'ADM001';
  if (upper === 'STF001' || upper === 'STAFF001') return 'STAFF001';
  if (upper === 'STF002' || upper === 'STAFF002') return 'STAFF002';
  if (upper === 'STF003' || upper === 'STAFF003') return 'STAFF003';
  if (upper === 'STF004' || upper === 'STAFF004') return 'STAFF004';
  return upper;
}

/**
 * Normalize branch value from verified Firestore user document
 */
function normalizeVerifiedBranch(role: 'admin' | 'staff', rawBranch: unknown): string {
  if (role === 'admin') {
    return 'all';
  }
  const b = typeof rawBranch === 'string' ? rawBranch.trim() : '';
  const lower = b.toLowerCase();
  if (lower === 'main_branch' || lower.includes('koliyanur') || lower === 'main') {
    return 'main_branch';
  }
  if (lower === 'branch_2' || lower.includes('valavanur') || lower === 'branch2') {
    return 'branch_2';
  }
  return '';
}

/**
 * Authenticate ONLY using Firebase signInWithEmailAndPassword().
 * Never compares Firestore passwords, never creates new accounts, never falls back to local login.
 */
export async function signInWithStaffCredentials(
  staffIdInput: string,
  password: string
): Promise<UserCredential> {
  const cleanInput = staffIdInput.trim();
  if (!cleanInput) {
    throw new Error('Please enter Staff ID');
  }
  if (!password) {
    throw new Error('Please enter password');
  }

  const primaryEmail = staffIdToAuthEmail(cleanInput);
  try {
    return await signInWithEmailAndPassword(auth, primaryEmail, password);
  } catch (err: any) {
    // Support ADM001 login when the existing Firebase Auth admin user (UID i1mUQJ3SsANimjXaDk869qeiWs52)
    // is registered under admin001@a1mobiles.com in Firebase Authentication
    const lowerPrefix = cleanInput.includes('@')
      ? cleanInput.split('@')[0].toLowerCase()
      : cleanInput.toLowerCase();
    if (
      lowerPrefix === 'adm001' &&
      (err?.code === 'auth/invalid-credential' || err?.code === 'auth/user-not-found')
    ) {
      return await signInWithEmailAndPassword(auth, 'admin001@a1mobiles.com', password);
    }
    throw err;
  }
}

/**
 * Fetch the corresponding Firestore users document after Firebase Authentication
 * and strictly verify:
 * 1. Document exists
 * 2. document.uid === firebaseUser.uid (non-empty)
 * 3. document.status === true
 * 4. Valid role and branch from the verified Firestore document
 */
export async function verifyAndLoadFirestoreUser(
  firebaseUser: User,
  preferredStaffId?: string
): Promise<UserProfile> {
  if (!firebaseUser || !firebaseUser.uid) {
    throw new Error('Access Denied: No authenticated Firebase user session.');
  }

  const candidateId = normalizeCanonicalStaffId(
    preferredStaffId || firebaseUser.email || ''
  );

  let matchedDoc: Record<string, any> | null = null;
  let matchedDocId = '';

  // 1. Fetch canonical users document directly (e.g. ADM001, STAFF001..STAFF004)
  if (candidateId) {
    const directRef = doc(db, 'users', candidateId);
    const directSnap = await getDoc(directRef);
    if (directSnap.exists()) {
      matchedDoc = directSnap.data();
      matchedDocId = directSnap.id;
    }
  }

  // 2. If not found by canonical ID, query by staffId (preferring doc with uid field)
  if (!matchedDoc && candidateId) {
    const qStaffId = query(collection(db, 'users'), where('staffId', '==', candidateId));
    const snapStaffId = await getDocs(qStaffId);
    if (!snapStaffId.empty) {
      const docWithUid = snapStaffId.docs.find((d) => Boolean(d.data()?.uid)) || snapStaffId.docs[0];
      matchedDoc = docWithUid.data();
      matchedDocId = docWithUid.id;
    }
  }

  // 3. If still not found, query by Firebase Auth UID
  if (!matchedDoc) {
    const qUid = query(collection(db, 'users'), where('uid', '==', firebaseUser.uid));
    const snapUid = await getDocs(qUid);
    if (!snapUid.empty) {
      matchedDoc = snapUid.docs[0].data();
      matchedDocId = snapUid.docs[0].id;
    }
  }

  if (!matchedDoc) {
    throw new Error('Access Denied: User profile not found in Firestore.');
  }

  // Verify document uid === Firebase Auth user.uid
  const docUid = typeof matchedDoc.uid === 'string' ? matchedDoc.uid.trim() : '';
  if (!docUid || docUid !== firebaseUser.uid) {
    throw new Error('Access Denied: User UID is missing or mismatched.');
  }

  // Verify status === true
  if (matchedDoc.status !== true) {
    throw new Error('Access Denied: User account is disabled.');
  }

  // Verify role and branch from verified Firestore document
  const role: 'admin' | 'staff' | null =
    matchedDoc.role === 'admin' ? 'admin' : matchedDoc.role === 'staff' ? 'staff' : null;
  if (!role) {
    throw new Error('Access Denied: Invalid role in Firestore user document.');
  }

  const branch = normalizeVerifiedBranch(role, matchedDoc.branch);
  if (!branch) {
    throw new Error('Access Denied: Invalid branch in Firestore user document.');
  }

  const canonicalStaffId = normalizeCanonicalStaffId(
    matchedDoc.staffId || matchedDocId || candidateId
  );

  // Enforce strict role and branch mapping for known staff/admin IDs
  const expectedAccess: Record<string, { role: 'admin' | 'staff'; branch: string }> = {
    ADM001: { role: 'admin', branch: 'all' },
    STAFF001: { role: 'staff', branch: 'main_branch' },
    STAFF002: { role: 'staff', branch: 'branch_2' },
    STAFF003: { role: 'staff', branch: 'main_branch' },
    STAFF004: { role: 'staff', branch: 'branch_2' },
  };

  if (expectedAccess[canonicalStaffId]) {
    const exp = expectedAccess[canonicalStaffId];
    if (role !== exp.role || branch !== exp.branch) {
      throw new Error('Access Denied: User role or branch does not match authorized assignment.');
    }
  }

  return {
    id: canonicalStaffId,
    uid: firebaseUser.uid,
    staffId: canonicalStaffId,
    name: matchedDoc.name || canonicalStaffId,
    role,
    designation: matchedDoc.designation || undefined,
    branch,
    mobile: matchedDoc.mobile || '',
    email:
      firebaseUser.email ||
      matchedDoc.email ||
      `${canonicalStaffId.toLowerCase()}@a1mobiles.com`,
    status: true,
    profileImage: matchedDoc.profileImage || undefined,
    dob: matchedDoc.dob || '',
    doj: matchedDoc.doj || '',
  };
}

function clearCachedAuthStorage() {
  try {
    localStorage.removeItem('a1_cached_user');
    localStorage.removeItem('a1_active_sessions');
    localStorage.removeItem('a1_session_expiry');
  } catch {
    // Ignore storage errors
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Never restore a user session from localStorage without a verified Firebase Auth session
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth.currentUser);
  const [loading, setLoading] = useState<boolean>(true);

  // Sanitize any legacy password stored in a1_remember_me on mount
  useEffect(() => {
    try {
      const rem = localStorage.getItem('a1_remember_me');
      if (rem) {
        const parsed = JSON.parse(rem);
        if (parsed && 'password' in parsed) {
          localStorage.setItem(
            'a1_remember_me',
            JSON.stringify({
              staffId: parsed.staffId || '',
              rememberMe: Boolean(parsed.rememberMe),
            })
          );
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Sync verified user profile (without password) while authenticated
  useEffect(() => {
    try {
      if (currentUser && auth.currentUser && currentUser.uid === auth.currentUser.uid) {
        const { password: _omitted, ...safeProfile } = currentUser;
        localStorage.setItem('a1_cached_user', JSON.stringify(safeProfile));
      } else if (!currentUser) {
        localStorage.removeItem('a1_cached_user');
      }
    } catch {
      // Ignore storage errors
    }
  }, [currentUser]);

  const loginWithStaffId = async (staffIdInput: string, password: string): Promise<UserProfile> => {
    const userCredential = await signInWithStaffCredentials(staffIdInput, password);
    try {
      const verifiedProfile = await verifyAndLoadFirestoreUser(userCredential.user, staffIdInput);
      setFirebaseUser(userCredential.user);
      setCurrentUser(verifiedProfile);
      return verifiedProfile;
    } catch (verifyErr) {
      setCurrentUser(null);
      setFirebaseUser(null);
      clearCachedAuthStorage();
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut error
      }
      throw verifyErr;
    }
  };

  const logout = async () => {
    // Clear React auth state first so mounted onSnapshot listeners unsubscribe before Firebase drops the session token
    setCurrentUser(null);
    setFirebaseUser(null);
    clearCachedAuthStorage();
    await new Promise((resolve) => setTimeout(resolve, 60));
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setCurrentUser(null);
        clearCachedAuthStorage();
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const verifiedProfile = await verifyAndLoadFirestoreUser(fbUser);
        setFirebaseUser(fbUser);
        setCurrentUser(verifiedProfile);
      } catch (err) {
        console.warn('Session verification rejected in AuthContext:', err);
        setCurrentUser(null);
        setFirebaseUser(null);
        clearCachedAuthStorage();
        try {
          await signOut(auth);
        } catch {
          // Ignore signOut error
        }
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const isAuthenticated = Boolean(
    !loading &&
      currentUser &&
      firebaseUser &&
      currentUser.uid === firebaseUser.uid &&
      auth.currentUser &&
      auth.currentUser.uid === currentUser.uid
  );

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        firebaseUser,
        isAuthenticated,
        loading,
        loginWithStaffId,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

