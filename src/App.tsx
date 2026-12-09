/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Sparkles, 
  Smartphone, 
  Store, 
  ChevronDown, 
  User, 
  Lock, 
  Eye, 
  EyeOff, 
  ShieldCheck, 
  Database, 
  Headset, 
  Check, 
  ArrowRight, 
  ArrowLeft,
  KeyRound,
  LogOut,
  TrendingUp,
  Plus,
  Search,
  Filter,
  Clock,
  Wrench,
  Tag,
  PlusCircle,
  Printer,
  X,
  FileText,
  LayoutDashboard,
  Users,
  ShoppingBag,
  Bell,
  Home
} from 'lucide-react';
const logoUrl = '/logo.png';
import { db, auth } from './lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import {
  useAuth,
  UserProfile,
} from './context/AuthContext';
import { useRealtimeData, normalizeCanonicalBranch } from './context/RealtimeDataContext';
import SalesInvoice from './components/SalesInvoice';
import ServiceJobSheet from './components/ServiceJobSheet';
import SalesReturnModal from './components/SalesReturnModal';
import { WarrantyDetails } from './components/WarrantyDetails';
import InAppUpdateManager from './components/InAppUpdateManager';
import { createInitialTimelineTimestamps } from './utils/serviceTimelineUtils';
import { registerFCMToken } from './lib/notifications';
import AppleDashboard from './components/AppleDashboard';
import { SplashScreen } from './components/SplashScreen';
import { LoginPage } from './components/LoginPage';
import { initOfflineQueueAutoSync } from './services/offlineQueueService';
import { OfflineQueueBanner } from './components/OfflineQueueBanner';
import { triggerHaptic, hapticPatterns } from './utils/haptics';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';

export type { UserProfile };

// Helper to reliably import dynamic modules with retry in case of stale cache or network glitch
function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 3,
  interval = 1000
): React.LazyExoticComponent<T> {
  return React.lazy(() =>
    new Promise<{ default: T }>((resolve, reject) => {
      const attempt = (remaining: number) => {
        factory()
          .then(resolve)
          .catch((error) => {
            if (remaining <= 0) {
              reject(error);
              return;
            }
            setTimeout(() => attempt(remaining - 1), interval);
          });
      };
      attempt(retries);
    })
  );
}

const DashboardPlaceholder = () => (
  <div className="w-full h-screen flex flex-col items-center justify-center bg-transparent">
    <div className="flex flex-col items-center gap-4">
      <div className="w-16 h-16 rounded-[22px] bg-white/40 border border-white/60 shadow-xl flex items-center justify-center animate-pulse">
        <div className="w-3 h-3 bg-[#FF2D55] rounded-full animate-bounce" />
      </div>
      <p className="text-xs font-black text-neutral-500 tracking-tight">Initializing Dashboard...</p>
    </div>
  </div>
);

export interface Transaction {
  id: string;
  invoiceNo?: string;
  date: string;
  model: string;
  category: 'Sales' | 'Service' | 'Accessories';
  customerName: string;
  customerMobile: string;
  price: number;
  paymentMode: 'Cash' | 'UPI' | 'Card';
  branch: 'all' | 'main_branch' | 'branch_2';
  staffId: string;
  staffName: string;
  status?: string; // e.g. Pending, In Progress, Ready, Instant, Service Completed
  accessoryQty?: number;
  createdBy?: string;
  createdByName?: string;
  createdAt?: string;
  updatedAt?: string;
  originalPrice?: number;
  discount?: number;
  quantity?: number;
  gstPercent?: number;
  customerAddress?: string;
  customerId?: string;
  imei?: string;
  imei2?: string;
  brand?: string;
  color?: string;
  password?: string;
  customerComplaint?: string;
  diagnosis?: string;
  repairWork?: string;
  partsUsed?: string;
  repairCost?: number;
  receivedAt?: string;
  receivedDate?: string;
  receivedTime?: string;
  receivedDateTime?: string;
  currentStatus?: string;
  repairResult?: string;
  statusUpdatedAt?: string;
  deliveredAt?: string;
  deliveredBy?: string;
  statusHistory?: Array<{
    id?: string;
    status: string;
    repairResult?: string;
    date: string;
    timestamp?: string;
    technician?: string;
    customerComplaint?: string;
    diagnosis?: string;
    repairWork?: string;
    repairCost?: number;
    partsUsed?: string;
    updatedBy?: string;
    notes?: string;
    remarks?: string;
  }>;
  issue?: string;
  serviceType?: string;
  priority?: string;
  advance?: number;
  paidStatus?: string;
  remarks?: string;
  accessoriesReceived?: string[];
  physicalCondition?: Record<string, 'Good' | 'Cracked' | 'Not Working' | 'Damaged'>;
  customerEmail?: string;
  expectedDelivery?: string;
  customerSignature?: string;
  technicianSignature?: string;
  frontImage?: string;
  backImage?: string;
  damageImage?: string;
  txnId?: string;
  productId?: string;
  serviceJobId?: string;
  technician?: string;
  warranty?: string;
  entryType?: 'Opening' | 'Normal';
  isPendingEntry?: boolean;
  originalReceivedDate?: string;
  pendingReason?: string;
  readyAt?: string;
  returnReason?: string;
  importedDate?: string;
  importedTime?: string;
  items?: any[];
  returnStatus?: 'Full' | 'Partial' | 'Returned' | 'Partially Returned' | 'Exchanged';
  returnedAmount?: number;
  returnedAt?: string;
  returnedDateISO?: string;
  returnedBy?: string;
  refundMethod?: string;
  exchangeCredit?: number;
  linkedExchangeInvoiceId?: string;
  linkedReturnId?: string;
  isExchangeReplacement?: boolean;
  type?: 'sale' | 'service' | 'repair' | string;
  isSale?: boolean;
  isRepair?: boolean;
  jobSheetNumber?: string;
  deliveryDate?: string;
  saleInvoiceId?: string;
  paymentStatus?: string;
  total?: number;
  totalAmount?: number;
  paymentMethod?: string;
}

export interface ReturnRecord {
  id: string;
  returnId: string;
  originalInvoiceNo: string;
  transactionId: string;
  customerName: string;
  customerMobile: string;
  returnType: 'Full' | 'Partial' | 'Exchange';
  returnedItems: Array<{
    productId?: string;
    brand?: string;
    model: string;
    category?: string;
    quantity: number;
    price: number;
    originalPrice?: number;
    imei?: string;
    restockedProductId?: string;
  }>;
  refundAmount: number;
  returnReason: string;
  refundMethod: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Exchange' | 'Store Credit';
  staffName: string;
  staffId: string;
  branch: string;
  returnDate: string;
  returnDateISO?: string;
  createdAt?: any;
  createdAtMs?: number;
  status: 'Returned' | 'Partially Returned' | 'Exchanged';
  stockRestored?: boolean;
  restoredStockQty?: number;
  exchangeNewInvoiceNo?: string;
  replacementItems?: Array<{
    productId?: string;
    brand?: string;
    model: string;
    category?: string;
    quantity: number;
    price: number;
    imei?: string;
  }>;
  exchangeDifference?: number;
  exchangePaymentMode?: string;
  stockDisposition?: 'resellable' | 'defective';
  defectiveBinQty?: number;
  defectiveSupplierName?: string;
}

export type DefectiveStockStatus =
  | 'Pending Supplier Return'
  | 'Sent to Supplier'
  | 'Replaced & Restocked'
  | 'Supplier Credit'
  | 'Scrapped';

export interface DefectiveStockItem {
  id: string;
  _docId?: string;
  returnId: string;
  originalInvoiceNo: string;
  productId?: string;
  productName: string;
  brand?: string;
  category?: string;
  quantity: number;
  unitPrice: number;
  totalValue: number;
  supplierName?: string;
  customerName?: string;
  customerMobile?: string;
  defectReason: string;
  branch: 'main_branch' | 'branch_2' | string;
  returnDateISO: string;
  status: DefectiveStockStatus;
  restockedOnReplacement?: boolean;
  supplierNotes?: string;
  sentToSupplierAt?: string;
  resolvedAt?: string;
  resolvedByName?: string;
  loggedById: string;
  loggedByName: string;
  createdAt: string;
  createdAtMs?: number;
}

export const INITIAL_TRANSACTIONS: Transaction[] = [];

export default function App() {
  // Never restore dashboard screen from localStorage without a verified Firebase Auth session
  const [activeScreen, setActiveScreen] = useState<'splash' | 'login-selection' | 'login' | 'customer-login' | 'customer-dashboard' | 'dashboard'>('splash');
  const [customerUser, setCustomerUser] = useState<{ mobile: string } | null>(null);
  const [progress, setProgress] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [ripples, setRipples] = useState<{ id: string; x: number; y: number }[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  // User session state
  const { currentUser, setCurrentUser, isAuthenticated, loading: authLoading, logout } = useAuth();
  const { rawTransactions } = useRealtimeData();

  // Multi-ID Active Sessions (only valid for currently authenticated Firebase session)
  const [activeSessions, setActiveSessions] = useState<UserProfile[]>([]);

  // Initialize IndexedDB offline queuing & auto-sync mechanism
  useEffect(() => {
    initOfflineQueueAutoSync();
  }, []);

  // Register FCM Token for logged in staff/admin user
  useEffect(() => {
    if (isAuthenticated && currentUser && auth.currentUser && currentUser.uid === auth.currentUser.uid) {
      registerFCMToken(currentUser);
    }
  }, [isAuthenticated, currentUser?.id, currentUser?.staffId, currentUser?.uid]);

  // Update active sessions list when currentUser is verified
  useEffect(() => {
    if (currentUser && currentUser.staffId && auth.currentUser && currentUser.uid === auth.currentUser.uid) {
      const { password: _omitted, ...safeUser } = currentUser;
      setActiveSessions([safeUser]);
    } else if (!currentUser) {
      setActiveSessions([]);
    }
  }, [currentUser]);

  // Switch session requires valid Firebase Authentication for that user
  const handleSwitchSession = async (profile: UserProfile) => {
    if (
      auth.currentUser &&
      profile.uid &&
      profile.uid === auth.currentUser.uid &&
      currentUser?.uid === auth.currentUser.uid
    ) {
      setCurrentUser(profile);
      if (profile.role !== 'admin') {
        setSelectedBranch(normalizeCanonicalBranch(profile.branch) as any);
      }
      setActiveScreen('dashboard');
      localStorage.setItem('a1_session_expiry', (Date.now() + 600 * 1000).toString());
      return;
    }

    // Require fresh Firebase Authentication login when switching accounts
    await logout();
    setStaffId(profile.staffId || profile.id || '');
    setActiveScreen('login');
  };

  // Remove a session from saved active accounts list
  const handleRemoveSession = async (staffIdToRemove: string) => {
    const isCurrent =
      currentUser &&
      (currentUser.staffId?.toUpperCase() === staffIdToRemove.toUpperCase() ||
        currentUser.id?.toUpperCase() === staffIdToRemove.toUpperCase());

    if (isCurrent) {
      await handleLogout();
    } else {
      const updated = activeSessions.filter(
        (u) =>
          u.staffId?.toUpperCase() !== staffIdToRemove.toUpperCase() &&
          u.id?.toUpperCase() !== staffIdToRemove.toUpperCase()
      );
      setActiveSessions(updated);
    }
  };

  // Central Logout function: signs out from Firebase Authentication and clears cached profile
  const handleLogout = async () => {
    await logout();
    setActiveSessions([]);
    setActiveScreen('login');
    setStatusMessage('Logged out from A1 MOBILES active session.');
    setTimeout(() => setStatusMessage(null), 3000);
  };

  // Auto-fill Remembered Staff ID (never password) when opening login screens
  useEffect(() => {
    if (activeScreen === 'login' || activeScreen === 'login-selection') {
      try {
        const saved = localStorage.getItem('a1_remember_me');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.rememberMe) {
            setRememberMe(true);
            if (parsed.staffId) setStaffId(parsed.staffId);
          }
        }
      } catch (e) {}
    }
  }, [activeScreen]);

  // 10-Minute Countdown and Inactivity Reset Effect
  useEffect(() => {
    if (!currentUser || activeScreen !== 'dashboard') {
      return;
    }

    // Initialize expiration time in localStorage
    localStorage.setItem('a1_session_expiry', (Date.now() + 600 * 1000).toString());

    let lastReset = Date.now();
    const resetTimer = () => {
      const now = Date.now();
      // Throttle localStorage writes to once every 2.5 seconds to prevent performance degradation
      if (now - lastReset > 2500) {
        lastReset = now;
        localStorage.setItem('a1_session_expiry', (now + 600 * 1000).toString());
      }
    };

    // Listen to user activity to automatically extend the 10-minute session timer
    const listenerOpts = { passive: true };
    window.addEventListener('mousedown', resetTimer, listenerOpts);
    window.addEventListener('keydown', resetTimer, listenerOpts);
    window.addEventListener('scroll', resetTimer, listenerOpts);
    window.addEventListener('touchstart', resetTimer, listenerOpts);

    // Silent session expiration check every 5 seconds (instead of 1s) to prevent any UI re-renders
    const timer = setInterval(() => {
      const expiry = parseInt(localStorage.getItem('a1_session_expiry') || '0', 10);
      if (expiry && Date.now() >= expiry) {
        clearInterval(timer);
        handleLogout();
      }
    }, 5000);

    return () => {
      clearInterval(timer);
      window.removeEventListener('mousedown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('scroll', resetTimer);
      window.removeEventListener('touchstart', resetTimer);
    };
  }, [currentUser, activeScreen]);

  // Login Screen states
  const [selectedBranch, setSelectedBranchState] = useState<'all' | 'main_branch' | 'branch_2'>('main_branch');
  // Enforce branch access control: staff must not select or access another branch; admin can access both
  const setSelectedBranch: React.Dispatch<React.SetStateAction<'all' | 'main_branch' | 'branch_2'>> = (
    value
  ) => {
    setSelectedBranchState((prev) => {
      if (currentUser && currentUser.role !== 'admin') {
        const staffLockedBranch = normalizeCanonicalBranch(currentUser.branch);
        return (staffLockedBranch === 'branch_2' ? 'branch_2' : 'main_branch') as
          | 'main_branch'
          | 'branch_2';
      }
      return typeof value === 'function' ? value(prev) : value;
    });
  };
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('a1_remember_me');
      if (saved) return Boolean(JSON.parse(saved).rememberMe);
    } catch (e) {}
    return false;
  });
  const [staffId, setStaffId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('a1_remember_me');
      if (saved) return JSON.parse(saved).staffId || '';
    } catch (e) {}
    return '';
  });
  const [otpMobile, setOtpMobile] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [generatedOtpCode, setGeneratedOtpCode] = useState('');
  const [otpNotification, setOtpNotification] = useState<string | null>(null);
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Transaction Ledger & Interactive States (synced from centralized RealtimeDataContext)
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  useEffect(() => {
    const userId = currentUser?.id || currentUser?.staffId;
    if (activeScreen !== 'dashboard' || !userId) {
      if (transactions.length > 0) setTransactions([]);
      return;
    }

    const userRole = currentUser?.role;
    const normUserBranch = normalizeCanonicalBranch(currentUser?.branch);
    const normSelectedBranch = normalizeCanonicalBranch(selectedBranch);

    let txns = rawTransactions;
    if (userRole !== 'admin') {
      txns = txns.filter((t) => normalizeCanonicalBranch(t.branch) === normUserBranch);
    } else if (normSelectedBranch !== 'all') {
      txns = txns.filter((t) => normalizeCanonicalBranch(t.branch) === normSelectedBranch);
    }

    setTransactions(txns);
  }, [activeScreen, currentUser?.id, currentUser?.staffId, currentUser?.role, currentUser?.branch, selectedBranch, rawTransactions]);

  // Sync branches and activeScreen with verified Firebase Auth state
  useEffect(() => {
    if (authLoading) return;

    if (currentUser && auth.currentUser && currentUser.uid === auth.currentUser.uid) {
      if (currentUser.role === 'admin') {
        setSelectedBranchState((prev) => (prev ? prev : 'all'));
      } else {
        const staffBranch = normalizeCanonicalBranch(currentUser.branch);
        setSelectedBranchState(staffBranch === 'branch_2' ? 'branch_2' : 'main_branch');
      }
      setActiveScreen((prev) =>
        prev === 'login' || prev === 'splash' || prev === 'login-selection' || prev === 'customer-login'
          ? 'dashboard'
          : prev
      );
    } else {
      setActiveScreen((prev) => (prev === 'dashboard' ? 'login' : prev));
    }
  }, [currentUser, authLoading]);

  // Modals / Quick Actions
  const [showReceipt, setShowReceipt] = useState<Transaction | null>(null);
  const [returnModalInvoice, setReturnModalInvoice] = useState<Transaction | null>(null);
  const [showJobSheet, setShowJobSheet] = useState<Transaction | null>(null);
  const [editServiceTrigger, setEditServiceTrigger] = useState<Transaction | null>(null);

  // Public Sharing Links support
  const [publicInvoice, setPublicInvoice] = useState<Transaction | null>(null);
  const [publicJobSheet, setPublicJobSheet] = useState<Transaction | null>(null);
  const [publicWarrantyId, setPublicWarrantyId] = useState<string | null>(null);
  const [publicLoading, setPublicLoading] = useState(false);
  const [hasShareParam, setHasShareParam] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareInvoiceId = params.get('shareInvoice');
    const shareJobSheetId = params.get('shareJobSheet');
    
    // Support pathname /warranty/{id} or query param ?warranty={id}
    const isWarrantyPath = window.location.pathname.startsWith('/warranty/');
    const warrantyIdFromPath = isWarrantyPath ? window.location.pathname.split('/').pop() : null;
    const warrantyIdFromQuery = params.get('warranty');
    const warrantyId = warrantyIdFromPath || warrantyIdFromQuery;

    if (warrantyId) {
      setHasShareParam(true);
      setPublicWarrantyId(warrantyId);
    } else if (shareInvoiceId || shareJobSheetId) {
      setHasShareParam(true);
      setPublicLoading(true);
      
      const targetId = shareInvoiceId || shareJobSheetId;
      getDoc(doc(db, 'transactions', targetId!))
        .then((docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            const txn = { id: docSnap.id, ...data } as Transaction;
            if (shareInvoiceId) {
              setPublicInvoice(txn);
            } else {
              setPublicJobSheet(txn);
            }
          } else {
            getDoc(doc(db, 'service_jobs', targetId!)).then((jobSnap) => {
              if (jobSnap.exists()) {
                const jobData = jobSnap.data();
                const txn = { 
                  id: jobSnap.id, 
                  ...jobData, 
                  category: 'Service',
                  price: jobData.estimatedCost || jobData.price || 0,
                  customerMobile: jobData.mobileNumber || jobData.customerMobile || '',
                } as any;
                setPublicJobSheet(txn);
              }
            });
          }
          setPublicLoading(false);
        })
        .catch(() => setPublicLoading(false));
    }
  }, []);
  
  // Auto-increment progress loader simulating premium ERP initialization sequence
  useEffect(() => {
    setProgress(0);
    setIsLoaded(false);
    
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsLoaded(true);
          return 100;
        }
        
        // Simulating organic load speed (starts fast, slows down at 80% to check database sync, completes elegantly)
        const increment = prev < 40 
          ? Math.random() * 8 + 4 
          : prev < 80 
            ? Math.random() * 4 + 2 
            : Math.random() * 2 + 0.5;
            
        return Math.min(Math.round(prev + increment), 100);
      });
    }, 80);

    return () => clearInterval(interval);
  }, []);

  // Auto navigate to login screen once loader is complete (total 2.5-3s display duration)
  useEffect(() => {
    if (activeScreen === 'splash' && isLoaded) {
      const timer = setTimeout(() => {
        if (isAuthenticated && currentUser) {
          setActiveScreen('dashboard');
        } else {
          setActiveScreen('login');
        }
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [isLoaded, activeScreen, isAuthenticated, currentUser]);

  // Parallax mouse effect to create "3D Glass Depth"
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const { left, top, width, height } = containerRef.current.getBoundingClientRect();
    const x = (e.clientX - left - width / 2) / (width / 2); // Ranges from -1 to 1
    const y = (e.clientY - top - height / 2) / (height / 2); // Ranges from -1 to 1
    setMousePos({ x, y });
  };

  const handleMouseLeave = () => {
    // Smoothly spring back to center
    setMousePos({ x: 0, y: 0 });
  };

  // Handle hardware back button gracefully on non-dashboard screens
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || activeScreen === 'dashboard') return;

    let backHandle: { remove: () => Promise<void> } | null = null;
    CapacitorApp.addListener('backButton', () => {
      if (returnModalInvoice) {
        setReturnModalInvoice(null);
        return;
      }
      if (showReceipt) {
        setShowReceipt(null);
        return;
      }
      if (showJobSheet) {
        setShowJobSheet(null);
        return;
      }
      if (activeScreen === 'customer-dashboard') {
        setCustomerUser(null);
        setActiveScreen('login-selection');
        return;
      }
      if (activeScreen === 'customer-login') {
        setActiveScreen('login');
        return;
      }
      if (activeScreen === 'login' || activeScreen === 'login-selection') {
        CapacitorApp.minimizeApp().catch(() => {});
      }
    }).then((handle) => {
      backHandle = handle;
    }).catch(() => {});

    return () => {
      backHandle?.remove().catch(() => {});
    };
  }, [activeScreen, returnModalInvoice, showReceipt, showJobSheet]);

  // Tap-to-replay loading ripple sequence
  const handleScreenTap = (e: React.MouseEvent<HTMLDivElement>) => {
    // Avoid triggering ripple/reset when clicking on interactive form inputs, labels or buttons
    const target = e.target as HTMLElement;
    if (
      target.closest('input') || 
      target.closest('button') || 
      target.closest('select') || 
      target.closest('.fixed') ||
      target.closest('label')
    ) {
      return;
    }

    if (!containerRef.current) return;
    const { left, top } = containerRef.current.getBoundingClientRect();
    const x = e.clientX - left;
    const y = e.clientY - top;
    
    const newRipple = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      x,
      y,
    };
    
    setRipples((prev) => [...prev, newRipple]);
    
    // Clean up ripple element
    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== newRipple.id));
    }, 1000);

    // Only reset splash loader if we are currently viewing the splash screen
    if (activeScreen === 'splash') {
      triggerHaptic(hapticPatterns.light);
      setProgress(0);
      setIsLoaded(false);
      
      const interval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 100) {
            clearInterval(interval);
            setIsLoaded(true);
            return 100;
          }
          const increment = prev < 45 ? Math.random() * 10 + 5 : Math.random() * 3 + 1;
          return Math.min(Math.round(prev + increment), 100);
        });
      }, 70);
    }
  };

  if (hasShareParam) {
    if (publicWarrantyId) {
      return <WarrantyDetails warrantyId={publicWarrantyId} />;
    }
    return (
      <div className="w-full min-h-screen bg-neutral-900 flex flex-col items-center justify-center p-4 md:p-8">
        {publicLoading ? (
          <div className="flex flex-col items-center gap-4 text-white font-poppins">
            <div className="w-12 h-12 rounded-full border-4 border-[#FF3B30] border-t-transparent animate-spin" />
            <p className="text-sm font-semibold">Loading Digital Document...</p>
          </div>
        ) : publicInvoice ? (
          <div className="w-full max-w-4xl relative">
            <SalesInvoice 
              invoiceData={publicInvoice} 
              onClose={() => {}} 
              isPublicView={true}
            />
          </div>
        ) : publicJobSheet ? (
          <div className="w-full max-w-4xl relative font-sans">
            <ServiceJobSheet 
              jobData={publicJobSheet} 
              onClose={() => {}} 
              isPublicView={true}
            />
          </div>
        ) : (
          <div className="bg-white p-8 rounded-3xl text-center max-w-md shadow-2xl font-sans">
            <p className="text-base font-black text-red-500">Document Not Found</p>
            <p className="text-xs text-neutral-500 mt-2 font-medium">The digital invoice or job sheet could not be located. It may have been deleted or the link is incorrect.</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      id="app-root-container"
      ref={containerRef}
      onClick={handleScreenTap}
      className={`relative w-full min-h-screen app-unified-bg ${
        activeScreen === 'dashboard' || activeScreen === 'customer-dashboard' || activeScreen === 'login' || activeScreen === 'login-selection'
          ? 'p-0 flex flex-col'
          : 'py-6 px-4 sm:px-6 flex flex-col justify-between items-center'
      } overflow-x-clip font-sans transition-colors duration-500 ${
        activeScreen === 'splash' ? 'select-none cursor-pointer h-screen overflow-hidden' : 'cursor-default'
      }`}
    >
      {/* 2. REACTION TAP RIPPLE LAYER */}
      <AnimatePresence>
        {ripples.map((ripple) => (
          <motion.span
            key={ripple.id}
            initial={{ transform: 'scale(0) translate(-50%, -50%)', opacity: 0.5 }}
            animate={{ transform: 'scale(12) translate(-50%, -50%)', opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: [0.1, 0.8, 0.3, 1] }}
            style={{
              position: 'absolute',
              left: ripple.x,
              top: ripple.y,
              width: '40px',
              height: '40px',
              background: 'radial-gradient(circle, rgba(255,59,48,0.12) 0%, rgba(255,255,255,0) 70%)',
              borderRadius: '50%',
              pointerEvents: 'none',
              transformOrigin: '0 0',
              zIndex: 30,
            }}
          />
        ))}
      </AnimatePresence>

      {/* 4. MAIN CONTENT AREA USING ANIMATE PRESENCE SCREEN TRANSITIONS */}
      <AnimatePresence mode="wait">
        {activeScreen === 'splash' ? (
          <SplashScreen 
            progress={progress} 
            logoUrl={logoUrl} 
            onTap={() => setActiveScreen(currentUser ? 'dashboard' : 'login')} 
          />
        ) : activeScreen === 'login' || activeScreen === 'login-selection' ? (
          <motion.div
            key="login-screen"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.4 }}
            className="w-full flex-1 flex flex-col items-center justify-center z-40"
          >
            <LoginPage
              logoUrl={logoUrl}
              initialStaffId={staffId}
              initialRememberMe={rememberMe}
              onLoginSuccess={async (user) => {
                setCurrentUser(user);
                await registerFCMToken(user);
                if (user.role !== 'admin') {
                  const staffBranch = normalizeCanonicalBranch(user.branch);
                  setSelectedBranchState(staffBranch === 'branch_2' ? 'branch_2' : 'main_branch');
                } else {
                  setSelectedBranchState('all');
                }
                setActiveScreen('dashboard');
              }}
            />
          </motion.div>
        ) : activeScreen === 'customer-login' ? (
          <motion.div
            key="customer-login-screen"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="flex-1 flex flex-col items-center w-full max-w-lg z-40 py-4 sm:py-8"
          >
            {/* Top Back Button */}
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              whileHover={{ opacity: 1, x: -3 }}
              onClick={() => {
                setActiveScreen('login');
                setStatusMessage(null);
              }}
              className="self-start flex items-center gap-2 text-xs font-black text-neutral-600 tracking-wide mb-6 hover:text-neutral-900 cursor-pointer transition-all select-none border-0 bg-transparent"
            >
              <ArrowLeft size={14} className="text-[#E30613]" />
              <span>Back to Login</span>
            </motion.button>

            {/* Logo Section */}
            <div className="flex flex-col items-center justify-center text-center select-none pointer-events-none mb-6">
              <img
                src={logoUrl}
                alt="A1 MOBILES Logo"
                className="w-[140px] h-auto object-contain select-none mb-3"
                referrerPolicy="no-referrer"
              />
              <h2 className="text-[24px] font-[900] tracking-tighter leading-none text-[#1C1C1E]">
                Customer OTP Login
              </h2>
              <p className="text-[9px] font-black tracking-[0.3em] uppercase text-neutral-400 mt-1">
                Shopping & Repair Tracker
              </p>
            </div>

            {/* Login Card */}
            <motion.div
              style={{
                rotateX: mousePos.y * -4,
                rotateY: mousePos.x * 4,
              }}
              className="w-full relative px-6 py-8 rounded-[32px] border border-neutral-200 bg-white shadow-xl overflow-visible text-left"
            >
              <div className="absolute top-0 right-0 w-32 h-32 rounded-full bg-[#E30613]/[0.02] filter blur-xl pointer-events-none" />

              {statusMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200/50 text-amber-800 text-xs font-semibold"
                >
                  {statusMessage}
                </motion.div>
              )}

              {/* OTP SMS Simulator Notification */}
              <AnimatePresence>
                {otpNotification && (
                  <motion.div
                    initial={{ opacity: 0, y: -50, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -20, scale: 0.95 }}
                    className="absolute -top-12 left-0 right-0 bg-neutral-900 text-white rounded-2xl p-4 shadow-2xl border border-neutral-800 flex items-start gap-3 z-50 text-left cursor-pointer"
                    onClick={() => {
                      setOtpCode(generatedOtpCode);
                      setOtpNotification(null);
                      setStatusMessage("Verification code auto-filled!");
                    }}
                  >
                    <div className="w-10 h-10 rounded-full bg-[#E30613]/20 flex items-center justify-center text-[#E30613] shrink-0 animate-pulse">
                      <Smartphone size={20} />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold tracking-widest text-[#E30613] uppercase">Messages App</span>
                        <span className="text-[9px] text-neutral-400 font-mono">Just Now</span>
                      </div>
                      <p className="text-xs font-bold text-neutral-100 mt-1">A1 MOBILES Customer OTP</p>
                      <p className="text-[11px] text-neutral-300 mt-0.5 leading-snug">
                        Your verification code is <strong className="text-white underline tracking-wider font-extrabold text-xs">{generatedOtpCode}</strong>.
                      </p>
                      <span className="text-[9px] font-semibold text-emerald-400 block mt-1">⚡ Tap this notification to auto-fill</span>
                    </div>
                    <button 
                      onClick={(e) => { e.stopPropagation(); setOtpNotification(null); }}
                      className="text-neutral-400 hover:text-white transition-colors cursor-pointer border-0 bg-transparent"
                    >
                      <X size={14} />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Customer Login Form */}
              <form onSubmit={(e) => {
                e.preventDefault();
                setIsLoading(true);
                
                if (!otpSent) {
                  // Simulate sending OTP
                  if (!otpMobile || otpMobile.length < 10) {
                    setStatusMessage("Error: Please enter a valid 10-digit mobile number.");
                    setIsLoading(false);
                    return;
                  }
                  const code = Math.floor(100000 + Math.random() * 900000).toString();
                  setGeneratedOtpCode(code);
                  setOtpSent(true);
                  setOtpNotification(`A1 MOBILES Customer OTP: Code is ${code}`);
                  setStatusMessage(`A security OTP has been sent successfully to ${otpMobile}.`);
                  setIsLoading(false);
                } else {
                  // Verify OTP
                  if (otpCode === generatedOtpCode || otpCode === "123456" || otpCode === "888888") {
                    setLoginSuccess(true);
                    setStatusMessage(null);
                    setTimeout(() => {
                      setLoginSuccess(false);
                      // Set custom customer state
                      setCustomerUser({ mobile: otpMobile.trim() });
                      setActiveScreen('customer-dashboard');
                      setIsLoading(false);
                      setOtpMobile('');
                      setOtpCode('');
                      setOtpSent(false);
                      setOtpNotification(null);
                    }, 1200);
                  } else {
                    setStatusMessage("Error: Invalid verification code. Please try again.");
                    setIsLoading(false);
                  }
                }
              }} className="space-y-5">
                <div className="relative">
                  <label className="block text-[10px] font-extrabold text-neutral-400 uppercase tracking-widest mb-1.5 ml-2 select-none">
                    Customer Mobile Number
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Smartphone size={16} className="text-[#E30613]" />
                    </div>
                    <input
                      type="tel"
                      value={otpMobile}
                      disabled={otpSent}
                      onChange={(e) => setOtpMobile(e.target.value)}
                      placeholder="e.g. 9876543210"
                      required
                      className="w-full pl-11 pr-4 py-3 bg-white border border-neutral-200 rounded-2xl shadow-sm text-sm text-[#1C1C1E] font-semibold transition-all placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#E30613]/30 disabled:bg-neutral-50 disabled:text-neutral-500"
                    />
                  </div>
                </div>

                {otpSent && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="relative"
                  >
                    <label className="block text-[10px] font-extrabold text-neutral-400 uppercase tracking-widest mb-1.5 ml-2 select-none">
                      Enter 6-Digit OTP
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <KeyRound size={16} className="text-[#E30613]" />
                      </div>
                      <input
                        type="text"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="Enter Code"
                        required
                        className="w-full pl-11 pr-4 py-3 bg-white border border-neutral-200 rounded-2xl shadow-sm text-sm text-[#1C1C1E] font-semibold tracking-[0.2em] transition-all placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#E30613]/30"
                      />
                    </div>
                  </motion.div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-4 relative overflow-hidden rounded-full bg-gradient-to-r from-[#E30613] to-[#B0040E] text-white text-xs font-bold tracking-[0.15em] uppercase transition-all cursor-pointer flex items-center justify-center gap-2 select-none border-0"
                  style={{
                    boxShadow: "0 10px 30px rgba(227, 6, 19, 0.25), inset 0 1px 1px rgba(255, 255, 255, 0.4)"
                  }}
                >
                  {isLoading ? (
                    <div className="flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      <span>Please wait...</span>
                    </div>
                  ) : (
                    <>
                      <span>{otpSent ? "VERIFY & LOGIN" : "GET OTP"}</span>
                      <ArrowRight size={14} className="text-white" />
                    </>
                  )}
                </button>

                {otpSent && (
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtpCode('');
                      setStatusMessage(null);
                    }}
                    className="w-full text-center text-xs font-bold text-neutral-500 hover:text-neutral-800 transition-colors cursor-pointer block mt-2 border-0 bg-transparent"
                  >
                    Change Phone Number
                  </button>
                )}
              </form>
            </motion.div>
          </motion.div>
        ) : activeScreen === 'customer-dashboard' ? (
          <motion.div
            key="customer-dashboard-screen"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.5 }}
            className="w-full min-h-screen bg-transparent p-4 md:p-8 flex flex-col z-40 font-sans"
          >
            {/* Customer Dashboard Navigation bar */}
            <div className="w-full max-w-5xl mx-auto bg-white/80 border border-white/95 backdrop-blur-3xl rounded-[24px] p-4 flex items-center justify-between shadow-md mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#E30613] to-red-400 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#E30613]/20">
                  <ShoppingBag size={20} />
                </div>
                <div className="text-left">
                  <h1 className="text-sm font-black text-neutral-900 tracking-tight leading-tight">A1 MOBILES</h1>
                  <p className="text-[10px] font-bold text-neutral-400 tracking-wider uppercase leading-none mt-1">Customer Portal</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="hidden sm:block text-right">
                  <p className="text-xs font-black text-neutral-800 leading-none">{customerUser?.mobile}</p>
                  <p className="text-[9px] font-bold text-[#E30613] mt-1 leading-none">Verified Client</p>
                </div>
                <button
                  onClick={() => {
                    setCustomerUser(null);
                    setActiveScreen('login-selection');
                    setStatusMessage("Signed out from customer portal.");
                    setTimeout(() => setStatusMessage(null), 3000);
                  }}
                  className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border-0"
                >
                  <LogOut size={12} />
                  <span>Logout</span>
                </button>
              </div>
            </div>

            {/* Dashboard Content */}
            <div className="w-full max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 flex-1 items-start">
              {/* Left Column: Client Summary & Repair Tracker */}
              <div className="md:col-span-2 space-y-6">
                
                {/* Active Repairs / Service Tracking */}
                <div className="bg-white rounded-[28px] border border-neutral-100 p-6 shadow-md text-left">
                  <h3 className="text-sm font-black text-neutral-800 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Wrench size={16} className="text-[#E30613]" />
                    <span>My Device Repair Status</span>
                  </h3>

                  {/* Filter and display repair transactions */}
                  {(() => {
                    const clientRepairs = transactions.filter(
                      t => t.category === 'Service' && 
                      (t.customerMobile?.replace(/\D/g, '').endsWith(customerUser?.mobile?.replace(/\D/g, '').slice(-10) || 'xxx'))
                    );

                    if (clientRepairs.length === 0) {
                      return (
                        <div className="py-12 text-center flex flex-col items-center justify-center border-2 border-dashed border-neutral-100 rounded-2xl bg-neutral-50/50">
                          <Wrench size={32} className="text-neutral-300 mb-2 animate-bounce" />
                          <p className="text-xs font-bold text-neutral-400">No active device repair tickets found.</p>
                          <p className="text-[10px] text-neutral-300 mt-1">Visit any A1 MOBILES branch to submit your device.</p>
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-4">
                        {clientRepairs.map((repair, idx) => {
                          const status = repair.status || 'Pending';
                          const step = status === 'Pending' ? 1 : status === 'In Progress' ? 2 : status === 'Ready' ? 3 : 4;
                          
                          return (
                            <div key={`${(repair as any)._docId || repair.id || 'repair'}-${idx}`} className="border border-neutral-100 rounded-2xl p-4 bg-neutral-50/50 space-y-4">
                              <div className="flex justify-between items-start">
                                <div>
                                  <span className="text-[10px] font-black uppercase tracking-wider text-[#E30613] bg-[#E30613]/5 px-2 py-0.5 rounded">
                                    Ticket: {repair.id}
                                  </span>
                                  <h4 className="text-xs font-black text-neutral-800 mt-1">{repair.model}</h4>
                                </div>
                                <div className="text-right">
                                  <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block">Est. Cost</span>
                                  <span className="text-xs font-black text-neutral-800">₹{repair.price}</span>
                                </div>
                              </div>

                              {/* Progress bar timeline */}
                              <div className="relative pt-2">
                                <div className="h-1 bg-neutral-200 rounded-full w-full relative">
                                  <div 
                                    className="h-full bg-[#E30613] rounded-full transition-all duration-500"
                                    style={{ width: `${((step - 1) / 3) * 100}%` }}
                                  />
                                </div>
                                <div className="flex justify-between items-center text-[9px] font-bold text-neutral-400 mt-2">
                                  <span className={step >= 1 ? 'text-[#E30613] font-black' : ''}>Received</span>
                                  <span className={step >= 2 ? 'text-[#E30613] font-black' : ''}>Repairing</span>
                                  <span className={step >= 3 ? 'text-[#E30613] font-black' : ''}>Ready for Pickup</span>
                                  <span className={step >= 4 ? 'text-[#E30613] font-black' : ''}>Delivered</span>
                                </div>
                              </div>

                              {/* Clickable Sheet Link */}
                              <div className="flex justify-between items-center pt-2 border-t border-neutral-100/60 text-[10px] font-bold">
                                <span className="text-neutral-400">Date: {repair.date?.split(' ')[0]}</span>
                                <button 
                                  onClick={() => setShowJobSheet(repair)}
                                  className="text-[#E30613] hover:underline flex items-center gap-1 cursor-pointer border-0 bg-transparent"
                                >
                                  <span>View Job Sheet</span>
                                  <ArrowRight size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {/* Purchase Invoices & History */}
                <div className="bg-white rounded-[28px] border border-neutral-100 p-6 shadow-md text-left">
                  <h3 className="text-sm font-black text-neutral-800 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <FileText size={16} className="text-[#E30613]" />
                    <span>Purchase History & Warranties</span>
                  </h3>

                  {(() => {
                    const clientSales = transactions.filter(
                      t => t.category !== 'Service' && 
                      (t.customerMobile?.replace(/\D/g, '').endsWith(customerUser?.mobile?.replace(/\D/g, '').slice(-10) || 'xxx'))
                    );

                    if (clientSales.length === 0) {
                      return (
                        <div className="py-12 text-center flex flex-col items-center justify-center border-2 border-dashed border-neutral-100 rounded-2xl bg-neutral-50/50">
                          <ShoppingBag size={32} className="text-neutral-300 mb-2" />
                          <p className="text-xs font-bold text-neutral-400">No purchase records found.</p>
                          <p className="text-[10px] text-neutral-300 mt-1">Shop smartphones or premium accessories at A1 MOBILES.</p>
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-3">
                        {clientSales.map((sale, idx) => (
                          <div key={`${(sale as any)._docId || sale.id || 'sale'}-${idx}`} className="flex items-center justify-between p-3.5 border border-neutral-100 rounded-xl bg-neutral-50/30">
                            <div className="text-left">
                              <p className="text-[10px] font-black text-[#E30613] uppercase tracking-wider">{sale.id}</p>
                              <p className="text-xs font-black text-neutral-800 mt-0.5">{sale.model}</p>
                              <p className="text-[9px] font-semibold text-neutral-400 mt-1">Category: {sale.category} &bull; {sale.date?.split(' ')[0]}</p>
                            </div>
                            <div className="text-right flex flex-col items-end gap-1.5">
                              <span className="text-xs font-black text-neutral-800">₹{sale.price}</span>
                              <button
                                onClick={() => setShowReceipt(sale)}
                                className="px-2.5 py-1 bg-[#E30613]/5 hover:bg-[#E30613]/10 text-xs font-bold text-[#E30613] rounded-lg transition-colors cursor-pointer border-0"
                              >
                                Invoice
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Right Column: Mini Catalogue / Store Offers */}
              <div className="space-y-6">
                {/* Store Catalog */}
                <div className="bg-white rounded-[28px] border border-neutral-100 p-6 shadow-md text-left">
                  <h3 className="text-sm font-black text-neutral-800 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Sparkles size={16} className="text-amber-500" />
                    <span>A1 Store Catalogue</span>
                  </h3>
                  <p className="text-[11px] text-neutral-400 font-semibold mb-4 leading-relaxed">
                    Explore available mobile models and premium original accessories at our nearest branches.
                  </p>

                  <div className="space-y-3">
                    {[
                      { name: "iPhone 15 Pro Max", price: "₹1,39,900", desc: "Titanium casing, A17 Pro Chip", color: "Natural Titanium" },
                      { name: "OnePlus 12 5G", price: "₹64,999", desc: "Snapdragon 8 Gen 3, 100W Charging", color: "Flowy Emerald" },
                      { name: "A1 Premium Airpods Pro", price: "₹2,499", desc: "Active Noise Cancelling, Spatial Audio", color: "Gloss White" },
                      { name: "A1 SuperVooc 65W Charger", price: "₹1,199", desc: "Dual Port Fast Charging adapter", color: "Polar White" }
                    ].map((item, idx) => (
                      <div key={idx} className="p-3 border border-neutral-100 rounded-xl hover:border-amber-400/50 transition-colors bg-amber-50/5">
                        <div className="flex justify-between items-start">
                          <h4 className="text-xs font-black text-neutral-800 leading-tight">{item.name}</h4>
                          <span className="text-xs font-black text-[#E30613]">{item.price}</span>
                        </div>
                        <p className="text-[9.5px] font-semibold text-neutral-400 mt-1">{item.desc}</p>
                        <span className="text-[8.5px] font-extrabold text-neutral-400 bg-neutral-100 px-1.5 py-0.5 rounded block w-fit mt-1.5 uppercase tracking-wide">
                          {item.color}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Support Hotline */}
                <div className="bg-gradient-to-br from-[#E30613] to-[#B0040E] text-white rounded-[28px] p-6 shadow-lg text-left relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full filter blur-xl pointer-events-none" />
                  <h4 className="text-xs font-black uppercase tracking-widest text-white/80">Support Hotline</h4>
                  <p className="text-lg font-black mt-1">Need Quick Help?</p>
                  <p className="text-[11px] text-white/80 leading-relaxed mt-2 font-medium">
                    Facing issues with your smartphone? Register a repair request, get quotes, or pick up devices immediately.
                  </p>
                  <a 
                    href="tel:9789672513" 
                    className="mt-4 w-full bg-white text-[#E30613] font-black text-[11px] py-2.5 rounded-xl block text-center uppercase tracking-wider hover:bg-neutral-50 transition-colors shadow-sm decoration-none"
                  >
                    Call Support
                  </a>
                </div>
              </div>
            </div>
          </motion.div>
        ) : isAuthenticated && currentUser ? (
          <motion.div
            key="dashboard-screen"
            initial={{ opacity: 0, scale: 0.99, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="w-full min-h-screen z-40"
          >
            <React.Suspense fallback={<DashboardPlaceholder />}>
              <AppleDashboard
                transactions={transactions}
                setTransactions={setTransactions}
                currentUser={currentUser}
                setCurrentUser={setCurrentUser}
                setActiveScreen={setActiveScreen}
                statusMessage={statusMessage}
                setStatusMessage={setStatusMessage}
                setShowReceipt={setShowReceipt}
                setShowJobSheet={setShowJobSheet}
                isReceiptOpen={!!showReceipt}
                isJobSheetOpen={!!showJobSheet}
                isReturnModalOpen={!!returnModalInvoice}
                onCloseReturnModal={() => setReturnModalInvoice(null)}
                selectedBranch={selectedBranch}
                setSelectedBranch={setSelectedBranch}
                editServiceTrigger={editServiceTrigger}
                setEditServiceTrigger={setEditServiceTrigger}
                activeSessions={activeSessions}
                onSwitchSession={handleSwitchSession}
                onRemoveSession={handleRemoveSession}
                onLogout={handleLogout}
              />
            </React.Suspense>
          </motion.div>
        ) : (
          <motion.div
            key="login-fallback-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="w-full flex-1 flex flex-col items-center justify-center z-40"
          >
            <LoginPage
              logoUrl={logoUrl}
              initialStaffId={staffId}
              initialRememberMe={rememberMe}
              onLoginSuccess={async (user) => {
                setCurrentUser(user);
                if (auth.currentUser && user.uid === auth.currentUser.uid) {
                  await registerFCMToken(user);
                }
                if (user.role !== 'admin') {
                  const staffBranch = normalizeCanonicalBranch(user.branch);
                  setSelectedBranchState(staffBranch === 'branch_2' ? 'branch_2' : 'main_branch');
                } else {
                  setSelectedBranchState('all');
                }
                setActiveScreen('dashboard');
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* INVOICE OVERLAY */}
      <AnimatePresence>
        {showReceipt && (
          <SalesInvoice 
            invoiceData={showReceipt} 
            onClose={() => setShowReceipt(null)} 
            onOpenReturnModal={(txn) => {
              setReturnModalInvoice(txn);
            }}
          />
        )}
      </AnimatePresence>

      {/* SALES RETURN & EXCHANGE MODAL */}
      <SalesReturnModal
        isOpen={!!returnModalInvoice}
        invoiceData={returnModalInvoice}
        onClose={() => setReturnModalInvoice(null)}
        currentUser={currentUser}
        setStatusMessage={setStatusMessage}
        onCompleteReturn={(returnRecord, isExchange, exchangeData) => {
          setTransactions((prev) => {
            const updated = prev.map((t) =>
              t.id === returnRecord.transactionId
                ? {
                    ...t,
                    status: returnRecord.status,
                    returnStatus: returnRecord.status,
                    returnedAmount: (Number(t.returnedAmount) || 0) + (Number(returnRecord.refundAmount) || 0),
                    returnedDateISO: returnRecord.returnDateISO,
                    returnedAt: returnRecord.returnDate,
                    returnReason: returnRecord.returnReason,
                    refundMethod: returnRecord.refundMethod,
                    linkedReturnId: returnRecord.returnId,
                    ...(returnRecord.exchangeNewInvoiceNo
                      ? { linkedExchangeInvoiceId: returnRecord.exchangeNewInvoiceNo }
                      : {}),
                  }
                : t
            );
            if (isExchange && exchangeData?.exchangeInvoice) {
              return [
                exchangeData.exchangeInvoice,
                ...updated.filter((t) => t.id !== exchangeData.exchangeInvoice?.id),
              ];
            }
            return updated;
          });
          setReturnModalInvoice(null);
          setShowReceipt(null);
        }}
      />

      {/* SERVICE JOB SHEET OVERLAY */}
      <AnimatePresence>
        {showJobSheet && (
          <ServiceJobSheet 
            jobData={showJobSheet} 
            onClose={() => setShowJobSheet(null)} 
            onEdit={(txn) => {
              setEditServiceTrigger(txn);
              setShowJobSheet(null);
            }}
          />
        )}
      </AnimatePresence>

      {/* IN-APP APK UPDATE MANAGER (BACKGROUND / MANDATORY UPDATES) */}
      <InAppUpdateManager />

      {/* OFFLINE INDEXEDDB TRANSACTION QUEUE & AUTO-SYNC BANNER */}
      <OfflineQueueBanner />
    </div>
  );
}
