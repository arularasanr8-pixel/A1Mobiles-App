import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { calculateCustomerTotalSpent, isTransactionForCustomer, getCustomerStats as getSharedCustomerStats } from '../utils/customerUtils';
import { createInitialTimelineTimestamps, prepareTimelineUpdateForStatusChange, recordServiceStatusTransition } from '../utils/serviceTimelineUtils';
import { normalizeServiceStatus } from '../utils/serviceLifecycle';
import { 
  getRemoteVersionConfig, 
  INSTALLED_APP_VERSION, 
  getInstalledVersionCode,
  getInstalledAppInfo,
  clearCachedApk,
  checkConnectivity, 
  AppVersionConfig 
} from '../services/appUpdateService';
import { saveTransactionWithOfflineQueue, removeQueuedItemsByDocIds } from '../services/offlineQueueService';
import NewSaleMobilePage from './NewSaleMobilePage';
import NewServiceMobilePage from './NewServiceMobilePage';
import EditServiceMobilePage from './EditServiceMobilePage';
import { AddStockMobilePage } from './AddStockMobilePage';
import SalesReturnModal from './SalesReturnModal';
import AttendanceDashboardPage from './AttendanceDashboardPage';
import StaffPerformance from './StaffPerformance';
import StaffLeaderboardPage from './StaffLeaderboardPage';
import { UserPerformanceSummaryPopup } from './UserPerformanceSummaryPopup';
import { ProfilePhotoModal } from './ProfilePhotoModal';
import { submitStaffLeaveRequest } from '../services/attendanceApprovalService';
import { isAdminRole } from '../utils/adminAttendanceHelpers';
import { getReturnsDeductionForDate } from '../utils/salesReturnUtils';
import {
  MAIN_STOCK_CATEGORIES,
  MainStockCategory,
  classifyStockProduct,
  getSubCategoriesForMain,
} from '../utils/stockCategories';
import { 
  Bell, 
  Home, 
  Wrench, 
  Tag, 
  Plus, 
  Printer, 
  X, 
  Search, 
  Filter, 
  Clock, 
  Sparkles, 
  LogOut, 
  Check, 
  CheckCircle2,
  XCircle,
  Users, 
  ShoppingBag,
  ShoppingCart,
  Gauge,
  ChevronRight,
  Menu,
  FileText,
  DollarSign,
  Briefcase,
  AlertCircle,
  Database,
  Smartphone,
  SmartphoneIcon,
  HelpCircle,
  Fingerprint,
  Package,
  ChevronLeft,
  Barcode,
  ScanLine,
  Shield,
  MapPin,
  RotateCcw,
  ArrowRightLeft,
  RefreshCw,
  Save,
  TrendingUp,
  BarChart3,
  User,
  Calendar,
  CalendarCheck,
  Headset,
  ClipboardList,
  ArrowLeft,
  Phone,
  Scan,
  Grid,
  Flag,
  CreditCard,
  IndianRupee,
  ListChecks,
  MessageSquare,
  PieChart,
  UserPlus,
  Cable,
  Battery,
  MoreHorizontal,
  AlertTriangle,
  Edit2,
  Camera,
  Trash2,
  PlusCircle,
  Lock,
  Building,
  Info,
  ChevronDown,
  Image as ImageIcon,
  Mail,
  Moon,
  Globe,
  Settings,
  KeyRound,
  ShieldCheck,
  Heart,
  Download,
  Receipt
} from 'lucide-react';
import { Transaction, UserProfile, ReturnRecord } from '../App';
import { db, auth, storage, OperationType, handleFirestoreError } from '../lib/firebase';
import { collection, onSnapshot, query, orderBy, doc, setDoc, deleteDoc, updateDoc, serverTimestamp, where, getDocs, getDoc, limit } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { signOut } from 'firebase/auth';
const logoUrl = '/logo.png';
const thiruUrl = '/thiru2.png';
const targetUrl = '/target.jpg';
const arulImg = '/arul.png';
const lokeshImg = '/lokesh.png';
const dhineshImg = '/dhinesh.png';
const krishnaImg = '/krishna.png';
const manimaranImg = '/manimaran.png';
import { ServiceTabView } from './ServiceTabView';
import { SalesTabView } from './SalesTabView';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { cleanOklch, patchGetComputedStyle } from '../lib/colorSanitizer';
import { NeedsMobilePage } from './NeedsMobilePage';
import { getTodayKural } from '../lib/kural';
import TeamHub from './TeamHub';
import { NotificationCenter } from './NotificationCenter';
import { HomeDashboardView } from './HomeDashboardView';
import { SettingsPage } from './SettingsPage';
import { AppBottomBar } from './AppBottomBar';
import { StockMobilePage } from './StockMobilePage';
import { CustomerDetailsPage } from './CustomerDetailsPage';
import { NavigationDrawer } from './NavigationDrawer';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { createNotification, triggerNativeNotification, requestNotificationPermission, checkAndTriggerAllScheduledReminders, notifyAdminOnStaffAction, notifyServiceCreated, notifySaleSaved, notifyServiceReady, notifyServiceStatusChanged, registerFCMToken, notifyStockAdded } from '../lib/notifications';
import { useAuth } from '../context/AuthContext';
import { useRealtimeData, normalizeCanonicalBranch } from '../context/RealtimeDataContext';

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query) return <span>{text}</span>;
  const parts = text.split(new RegExp(`(${query.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')})`, 'gi'));
  return (
    <span>
      {parts.map((part, i) => 
        part.toLowerCase() === query.toLowerCase() ? (
          <mark key={i} className="bg-[#AF52DE]/15 text-[#AF52DE] font-black rounded-xs px-0.5">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </span>
  );
}

const genericCustomerNames = [
  'nil', 'walk-in customer', 'walk-in', 'n/a', 'na', 'customer', 'guest', 'unknown', 'no name', 'none', ''
];

export const isTxnMatchCustomer = (t: any, customerPhone: string = '', customerName: string = ''): boolean => {
  return isTransactionForCustomer(t, { phone: customerPhone, name: customerName });
};

const getCustomerVisitInfo = (c: any, transactions: any[] = []) => {
  const cPhone = (c.phone || c.mobile || c.mobileNumber || '').trim();
  const cName = (c.name || '').trim();
  const linkedTxns = transactions
    .filter(t => isTxnMatchCustomer(t, cPhone, cName))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const lastVisitDate = linkedTxns[0]?.date || c.lastVisit || '';
  const lastSaleTxn = linkedTxns.find(t => t.category === 'Sales' || t.id?.startsWith('IN'));
  const lastServiceTxn = linkedTxns.find(t => t.category === 'Service' || t.id?.startsWith('JS'));

  let formattedLastVisit = 'No previous visits';
  if (lastVisitDate) {
    try {
      const dateObj = new Date(lastVisitDate.split(' ')[0]);
      if (!isNaN(dateObj.getTime())) {
        formattedLastVisit = dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      } else {
        formattedLastVisit = lastVisitDate;
      }
    } catch {
      formattedLastVisit = lastVisitDate;
    }
  }

  let lastServiceStr = '';
  if (lastServiceTxn) {
    const sDate = lastServiceTxn.date.split(' ')[0];
    lastServiceStr = `Last Service: ${sDate} (${lastServiceTxn.model})`;
  }

  let lastSaleStr = '';
  if (lastSaleTxn) {
    const sDate = lastSaleTxn.date.split(' ')[0];
    lastSaleStr = `Last Sale: ${sDate} (${lastSaleTxn.model})`;
  }

  const primaryActivity = lastServiceStr || lastSaleStr || 'No previous transaction';

  return {
    lastVisit: formattedLastVisit,
    activity: primaryActivity,
    latestDevice: linkedTxns[0]?.model || ''
  };
};

interface AppleDashboardProps {
  transactions: Transaction[];
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
  currentUser: UserProfile | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  setActiveScreen: React.Dispatch<React.SetStateAction<'splash' | 'login' | 'dashboard'>>;
  statusMessage: string | null;
  setStatusMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setShowReceipt: React.Dispatch<React.SetStateAction<Transaction | null>>;
  setShowJobSheet: React.Dispatch<React.SetStateAction<Transaction | null>>;
  isReceiptOpen?: boolean;
  isJobSheetOpen?: boolean;
  isReturnModalOpen?: boolean;
  onCloseReturnModal?: () => void;
  selectedBranch: 'all' | 'main_branch' | 'branch_2';
  setSelectedBranch: React.Dispatch<React.SetStateAction<'all' | 'main_branch' | 'branch_2'>>;
  editServiceTrigger?: Transaction | null;
  setEditServiceTrigger?: React.Dispatch<React.SetStateAction<Transaction | null>>;
  activeSessions: UserProfile[];
  onSwitchSession: (profile: UserProfile) => void;
  onRemoveSession: (staffId: string) => void;
  onLogout: () => void;
}

// continuous gold line-art SVG silhouette of Thiruvalluvar for premium WWDC aesthetic
const ThiruvalluvarIllustration = () => (
  <div className="relative w-24 h-24 flex items-center justify-center rounded-full bg-white border border-neutral-200 shadow-sm overflow-hidden">
    <div className="absolute inset-0 bg-gradient-to-tr from-amber-500/10 via-orange-400/5 to-transparent" />
    <svg viewBox="0 0 100 100" className="w-20 h-20 text-amber-600 filter drop-shadow-[0_2px_6px_rgba(217,119,6,0.2)]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="50" cy="50" r="42" stroke="rgba(217,119,6,0.15)" strokeWidth="0.7" strokeDasharray="3 3" />
      <path d="M 50,15 A 8,8 0 1,1 50,31 A 8,8 0 1,1 50,15" stroke="currentColor" fill="currentColor" fillOpacity="0.04" />
      <path d="M 46,23 C 46,16 54,16 54,23 C 54,26 51,26 50,28 L 50,32" stroke="currentColor" />
      <path d="M 38,45 C 38,36 44,30 50,30 C 56,30 62,36 62,45 C 62,55 58,62 50,65 C 42,62 38,55 38,45 Z" stroke="currentColor" />
      <path d="M 42,42 C 40,46 41,52 44,56 C 46,58 48,60 50,60 C 52,60 54,58 56,56 C 59,52 60,46 58,42" stroke="currentColor" />
      <path d="M 45,40 Q 47,39 48,41 M 55,40 Q 53,39 52,41" stroke="currentColor" />
      <path d="M 50,41 L 50,46 Q 50,48 48,48" stroke="currentColor" />
      <path d="M 46,51 Q 50,52 54,51" stroke="currentColor" />
      <path d="M 28,68 C 30,62 36,58 42,57 L 58,57 C 64,58 70,62 72,68 C 73,72 71,78 68,82 C 60,88 40,88 32,82 C 29,78 27,72 28,68 Z" stroke="currentColor" />
      <path d="M 40,57 C 40,65 45,72 50,72 C 55,72 60,65 60,57" stroke="currentColor" />
    </svg>
    {/* Subtle gloss overlay */}
    <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-white/40 pointer-events-none" />
  </div>
);

export const formatBranchName = (id: string) => {
  if (!id) return 'Koliyanur Branch';
  const lower = String(id).toLowerCase();
  if (lower === 'all') return 'All Branches';
  if (lower === 'main_branch' || lower === 'koliyanur') return 'Koliyanur Branch';
  if (lower === 'branch_2' || lower === 'valavanur') return 'Valavanur Branch';
  return id;
};

export const formatLeaveCardDate = (dateStr?: string, fallback: string = '15 Jan 2024') => {
  if (!dateStr) return fallback;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = d.getDate();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch (e) {
    return dateStr;
  }
};

// Gorgeous Apple Red Liquid Glass target illustration
const GlassTargetIllustration = () => (
  <div className="relative w-28 h-28 flex items-center justify-center rounded-[28px] bg-white border border-neutral-200 shadow-sm overflow-hidden">
    <div className="absolute inset-0 bg-gradient-to-tr from-[#FF3B30]/10 via-[#FF453A]/5 to-transparent" />
    <svg viewBox="0 0 120 120" className="w-24 h-24 filter drop-shadow-[0_8px_20px_rgba(255,59,48,0.12)]" fill="none">
      <circle cx="60" cy="60" r="50" fill="url(#targetGrad1)" stroke="rgba(255,59,48,0.15)" strokeWidth="1.5" />
      <circle cx="60" cy="60" r="38" fill="url(#targetGrad2)" stroke="rgba(255,59,48,0.2)" strokeWidth="1.5" />
      <circle cx="60" cy="60" r="24" fill="url(#targetGrad3)" stroke="rgba(255,59,48,0.35)" strokeWidth="1.5" />
      <circle cx="60" cy="60" r="10" fill="url(#targetGradRed)" />
      
      {/* 3D Arrow */}
      <motion.path 
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 1.5, ease: "easeOut", delay: 0.2 }}
        d="M 98,22 L 64,56 M 64,56 L 68,50 M 64,56 L 58,52" 
        stroke="#FF3B30" 
        strokeWidth="3.5" 
        strokeLinecap="round" 
        strokeLinejoin="round" 
      />
      <circle cx="64" cy="56" r="2.5" fill="#FFFFFF" />
      
      <defs>
        <radialGradient id="targetGrad1" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stopColor="rgba(255, 255, 255, 0.6)" />
          <stop offset="100%" stopColor="rgba(255, 59, 48, 0.08)" />
        </radialGradient>
        <radialGradient id="targetGrad2" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stopColor="rgba(255, 255, 255, 0.8)" />
          <stop offset="100%" stopColor="rgba(255, 59, 48, 0.15)" />
        </radialGradient>
        <radialGradient id="targetGrad3" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stopColor="rgba(255, 255, 255, 0.95)" />
          <stop offset="100%" stopColor="rgba(255, 59, 48, 0.3)" />
        </radialGradient>
        <radialGradient id="targetGradRed" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#FF6B64" />
          <stop offset="100%" stopColor="#FF3B30" />
        </radialGradient>
      </defs>
    </svg>
    {/* Specular gloss highlight sweeping over card */}
    <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-white/45 pointer-events-none" />
  </div>
);

// Standard catalog search items matching store products
const catalogSearchItems = [
  { name: 'iPhone 15 Pro Max', brand: 'Apple', category: 'Sales' as const, price: 119900 },
  { name: 'iPhone 15 Case & Charger', brand: 'Apple', category: 'Accessories' as const, price: 8450 },
  { name: 'OnePlus Nord CE 4', brand: 'OnePlus', category: 'Sales' as const, price: 12990 },
  { name: 'Redmi 13C + Accessories', brand: 'Redmi', category: 'Sales' as const, price: 15500 },
  { name: 'Samsung Galaxy M15 5G', brand: 'Samsung', category: 'Sales' as const, price: 5999 },
  { name: 'Type-C Fast Charger', brand: 'Generic', category: 'Accessories' as const, price: 1200 },
  { name: 'Tempered Glass Screen Guard', brand: 'Generic', category: 'Accessories' as const, price: 299 }
];

const parseTimeStringToMins = (timeStr: string | null | undefined): number | null => {
  if (!timeStr || typeof timeStr !== 'string') return null;
  let cleanStr = timeStr.trim().replace(/\./g, ':');
  if (!cleanStr) return null;
  cleanStr = cleanStr.replace(/([0-9])([a-zA-Z])/g, '$1 $2');

  const match = cleanStr.match(/^(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([AaPp][Mm]))?$/);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const modifier = match[3] ? match[3].toUpperCase() : null;

  if (isNaN(hours) || isNaN(minutes) || minutes < 0 || minutes >= 60) {
    return null;
  }

  if (modifier) {
    if (hours < 1 || hours > 12) return null;
    if (hours === 12 && modifier === 'AM') {
      hours = 0;
    } else if (hours < 12 && modifier === 'PM') {
      hours += 12;
    }
  } else if (hours < 0 || hours >= 24) {
    return null;
  }

  return hours * 60 + minutes;
};

const isValidPunchTime = (timeStr: unknown): timeStr is string => {
  return typeof timeStr === 'string' && parseTimeStringToMins(timeStr) !== null;
};

export const calculateRecordDuration = (rec: {
  checkIn?: string | null;
  checkInTime?: string | null;
  checkOut?: string | null;
  checkOutTime?: string | null;
  date?: string;
  status?: string;
  durationMins?: number;
}, currentTimeObj: Date = new Date()): number => {
  const effectiveIn = rec?.checkIn || rec?.checkInTime;
  if (!rec || rec.status === 'Leave' || rec.status === 'Absent' || !isValidPunchTime(effectiveIn)) {
    return 0;
  }

  const inMins = parseTimeStringToMins(effectiveIn);
  if (inMins === null) {
    return rec.durationMins || 0;
  }

  const effectiveOut = rec.checkOut || rec.checkOutTime;
  if (isValidPunchTime(effectiveOut)) {
    const outMins = parseTimeStringToMins(effectiveOut);
    if (outMins !== null) {
      if (outMins >= inMins) {
        return outMins - inMins;
      } else {
        return (1440 - inMins) + outMins;
      }
    }
  }

  // Active / Currently Checked-In (No checkout recorded)
  const nowMins = currentTimeObj.getHours() * 60 + currentTimeObj.getMinutes();
  if (nowMins >= inMins) {
    return nowMins - inMins;
  } else {
    return (1440 - inMins) + nowMins;
  }
};

const ProductDetailsView = ({
  selectedProduct,
  setSelectedProduct,
  startEditingProduct,
  deleteDoc,
  deleteProductImage,
  db,
  doc,
  setConfirmModal,
  setStatusMessage,
  handleFirestoreError,
  OperationType,
  ChevronLeft,
  Package,
  Edit2,
  Trash2
}: any) => {
  return (
    <div className="max-w-[522px] w-full mx-auto bg-gradient-to-tr from-[#F8FAFC]/90 via-[#F1F5F9]/90 to-[#EFF6FF]/95 border-[1.5px] border-white/60 rounded-[32px] p-6 shadow-[0_24px_50px_rgba(0,0,0,0.04)] text-left space-y-5 relative">
      {/* Back Button positioned nicely at top right */}
      <button 
        onClick={() => setSelectedProduct(null)} 
        className="absolute top-6 right-6 w-9 h-9 rounded-xl bg-white/70 hover:bg-white border border-neutral-200/60 flex items-center justify-center text-neutral-600 transition-all hover:scale-105 active:scale-95 cursor-pointer z-10"
        title="Go Back"
      >
        <ChevronLeft size={16} strokeWidth={2.5} />
      </button>

      {/* Header Row */}
      <div className="flex items-center gap-4 select-none pr-8">
        <div className="w-[56px] h-[56px] rounded-2xl bg-[#EEF2FF] border border-[#E0E7FF] flex items-center justify-center shadow-sm shrink-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#FF2D55] via-[#FF3B30] to-[#FF9500] flex items-center justify-center text-white">
            <Package size={20} strokeWidth={2} />
          </div>
        </div>
        <div>
          <h2 className="text-[20px] font-black text-neutral-900 tracking-tight leading-none">Product Details</h2>
          <p className="text-[11px] font-bold text-neutral-400 mt-1.5 leading-none">Complete specifications and stock levels</p>
        </div>
      </div>

      {/* Product Image & Key Info Section */}
      <div className="flex flex-col gap-4 bg-white border border-neutral-200 rounded-3xl p-4.5 shadow-sm">
        <div className="w-full h-48 rounded-2xl overflow-hidden relative border border-neutral-100 bg-neutral-100 flex items-center justify-center">
          <img 
            src={selectedProduct.imageUrl || selectedProduct.image || 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=300&q=80'} 
            alt={selectedProduct.name} 
            className="w-full h-full object-cover" 
            referrerPolicy="no-referrer"
          />
          <div className="absolute top-3 right-3 px-3 py-1.5 bg-black/75 rounded-xl text-white text-[10px] font-black uppercase tracking-wider">
            {selectedProduct.category}
          </div>
        </div>
        
        {/* Status Indicator Bar */}
        <div className="flex justify-between items-center bg-white border border-neutral-100 rounded-2xl px-4 py-3 shadow-inner">
          <div>
            <span className="text-[9px] font-black text-neutral-400 uppercase tracking-widest block leading-none">Stock Status</span>
            <span className={`text-[12px] font-black mt-1 inline-block leading-none ${
              selectedProduct.stock === 0 ? 'text-[#FF3B30]' : selectedProduct.stock <= 5 ? 'text-[#FF9500]' : 'text-[#34C759]'
            }`}>
              {selectedProduct.stock === 0 ? 'Out of Stock' : selectedProduct.stock <= 5 ? `Low Stock (${selectedProduct.stock})` : `In Stock: ${selectedProduct.stock}`}
            </span>
          </div>
          <div className="text-right">
            <span className="text-[9px] font-black text-neutral-400 uppercase tracking-widest block leading-none">Sale Price</span>
            <span className="text-[14px] font-black text-neutral-800 leading-none mt-1 inline-block">₹{Number(selectedProduct.price || 0).toLocaleString('en-IN')}</span>
          </div>
        </div>
      </div>

      {/* Technical Specifications Grid */}
      <div className="bg-white border border-neutral-200 rounded-[24px] p-4.5 space-y-3.5 shadow-sm">
        <h3 className="text-[10px] font-black text-[#4F46E5] uppercase tracking-wider leading-none">Specifications</h3>
        
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Item Code</span>
            <span className="font-mono font-black text-neutral-800 text-[11px] select-all">{selectedProduct.id}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Category</span>
            <span className="font-black text-neutral-800 text-[11px]">{selectedProduct.category}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Brand</span>
            <span className="font-black text-neutral-800 text-[11px]">{selectedProduct.brand}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Model / Name</span>
            <span className="font-black text-neutral-800 text-[11px]">{selectedProduct.name}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Purchase Price</span>
            <span className="font-black text-neutral-800 font-mono text-[11px]">₹{Number(selectedProduct.purchasePrice || 0).toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Sale Price</span>
            <span className="font-black text-neutral-800 font-mono text-[11px]">₹{Number(selectedProduct.price || 0).toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Quantity</span>
            <span className="font-black text-neutral-800 text-[11px]">{selectedProduct.stock}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Supplier</span>
            <span className="font-black text-neutral-800 text-[11px]">{selectedProduct.supplier || 'N/A'}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Barcode</span>
            <span className="font-black text-neutral-800 text-[11px] font-mono">{selectedProduct.barcode || 'N/A'}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Branch</span>
            <span className="font-black text-neutral-800 text-[11px]">{formatBranchName(selectedProduct.branch)}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Created By</span>
            <span className="font-black text-neutral-800 text-[11px]">{selectedProduct.createdByName || selectedProduct.createdBy || 'N/A'}</span>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-neutral-400 block">Created Date</span>
            <span className="font-black text-neutral-800 text-[11px]">
              {selectedProduct.createdAt ? new Date(selectedProduct.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'}
            </span>
          </div>
        </div>
        
        <div className="border-t border-neutral-200/50 pt-3">
          <span className="text-[9.5px] font-bold text-neutral-400 block">Description</span>
          <span className="font-medium text-neutral-700 text-[11px] block mt-0.5 whitespace-pre-wrap leading-relaxed">{selectedProduct.notes || 'No description provided.'}</span>
        </div>

        {selectedProduct.updatedAt && (
          <div className="border-t border-neutral-200/50 pt-2 flex justify-between text-[9px] font-bold text-neutral-400">
            <span>Last Updated</span>
            <span>{new Date(selectedProduct.updatedAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        )}
      </div>

      {/* Primary Action Buttons */}
      <div className="flex gap-3 pt-1">
        {/* Back Button */}
        <button 
          onClick={() => setSelectedProduct(null)}
          className="flex-1 py-3 bg-white/70 hover:bg-white border border-neutral-200/60 text-neutral-700 text-[11px] font-black uppercase rounded-2xl flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
        >
          <ChevronLeft size={14} strokeWidth={2.5} />
          <span>Back</span>
        </button>

        {/* Edit Product Button */}
        <button 
          onClick={() => {
            startEditingProduct(selectedProduct);
          }}
          className="flex-1 py-3 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[#4F46E5] text-[11px] font-black uppercase rounded-2xl flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
        >
          <Edit2 size={14} strokeWidth={2.5} />
          <span>Edit Product</span>
        </button>

        {/* Delete Product Button */}
        <button 
          onClick={() => {
            setConfirmModal({
              isOpen: true,
              title: 'Delete Product',
              message: `Are you sure you want to delete stock item ${selectedProduct.name}?`,
              onConfirm: async () => {
                try {
                  await deleteDoc(doc(db, 'products', selectedProduct.id));
                  await deleteProductImage(selectedProduct.id);
                  setStatusMessage(`Successfully deleted product ${selectedProduct.name}`);
                  setTimeout(() => setStatusMessage(null), 3000);
                  setSelectedProduct(null);
                } catch (err) {
                  handleFirestoreError(err, OperationType.WRITE, `products/${selectedProduct.id}`);
                }
                setConfirmModal(null);
              }
            });
          }}
          className="flex-1 py-3 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[#FF3B30] text-[11px] font-black uppercase rounded-2xl flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
        >
          <Trash2 size={14} strokeWidth={2.5} />
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
};

const compressImage = (base64Str: string, maxWidth = 350, maxHeight = 350, quality = 0.65): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } else {
        resolve(base64Str);
      }
    };
    img.onerror = () => {
      resolve(base64Str);
    };
  });
};

const ProductEditForm = ({
  selectedProduct,
  setSelectedProduct,
  setIsEditProductOpen,
  editProductCategory,
  setEditProductCategory,
  editProductSubCategory,
  setEditProductSubCategory,
  editProductBrand,
  setEditProductBrand,
  editProductName,
  setEditProductName,
  editProductPurchasePrice,
  setEditProductPurchasePrice,
  editProductSalePrice,
  setEditProductSalePrice,
  editProductQuantity,
  setEditProductQuantity,
  editProductSupplier,
  setEditProductSupplier,
  editProductBarcode,
  setEditProductBarcode,
  editProductNotes,
  setEditProductNotes,
  editProductImage,
  setEditProductImage,
  editProductImageFile,
  setEditProductImageFile,
  isUploadingImage,
  setIsUploadingImage,
  imageUploadProgress,
  setImageUploadProgress,
  uploadProductImageToStorage,
  db,
  doc,
  setDoc,
  setStatusMessage,
  ChevronLeft,
  Lock,
  Building,
  Tag,
  Smartphone,
  Package,
  Users,
  Barcode,
  FileText,
  Check,
  ImageIcon
}: any) => {
  return (
    <div className="max-w-[502px] w-full mx-auto bg-gradient-to-tr from-[#F8FAFC]/90 via-[#F1F5F9]/90 to-[#EFF6FF]/95 border-[1.5px] border-white/60 rounded-[32px] p-6 shadow-[0_24px_50px_rgba(0,0,0,0.04)] text-left space-y-5 relative">
      {/* Back Button positioned nicely at top right */}
      <button 
        onClick={() => setIsEditProductOpen(false)} 
        className="absolute top-6 right-6 w-9 h-9 rounded-xl bg-white/70 hover:bg-white border border-neutral-200/60 flex items-center justify-center text-neutral-600 transition-all hover:scale-105 active:scale-95 cursor-pointer z-10"
        title="Go Back"
      >
        <ChevronLeft size={16} strokeWidth={2.5} />
      </button>

      {/* Header Row */}
      <div className="flex items-center gap-4 select-none pr-8">
        <div className="w-[56px] h-[56px] rounded-2xl bg-[#EEF2FF] border border-[#E0E7FF] flex items-center justify-center shadow-sm shrink-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-[#4F46E5] to-[#7C3AED] flex items-center justify-center text-white">
            <Check size={20} strokeWidth={2} />
          </div>
        </div>
        <div>
          <h2 className="text-[20px] font-black text-neutral-900 tracking-tight leading-none">Edit Product</h2>
          <p className="text-[11px] font-bold text-neutral-400 mt-1.5 leading-none">Update product details in inventory</p>
        </div>
      </div>

      {/* Upload Image & Metadata Row */}
      <div className="grid grid-cols-2 gap-3">
        {/* Left Column: Upload Box */}
        <label htmlFor="product-image-edit-upload" className="border-dashed border-[1.5px] border-[#CBD5E1] hover:border-indigo-400 rounded-[24px] p-4 flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer bg-white/45 relative overflow-hidden group min-h-[148px]">
          <input 
            type="file" 
            id="product-image-edit-upload" 
            accept="image/*" 
            className="hidden" 
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setEditProductImageFile(file);
                const reader = new FileReader();
                reader.onloadend = async () => {
                  const compressed = await compressImage(reader.result as string);
                  setEditProductImage(compressed);
                };
                reader.readAsDataURL(file);
              }
            }}
          />
          {editProductImage ? (
            <div className="absolute inset-0 w-full h-full">
              <img src={editProductImage} alt="Product preview" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[10px] font-bold">
                Change Image
              </div>
            </div>
          ) : (
            <>
              <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#4F46E5] shadow-inner relative animate-pulse">
                <ImageIcon size={20} strokeWidth={2} />
              </div>
              <div className="text-center">
                <p className="text-[10px] font-black text-[#4F46E5] uppercase tracking-wider leading-none">Upload Image</p>
                <p className="text-[8.5px] font-bold text-neutral-400 mt-1 leading-none">JPG, PNG up to 5MB</p>
              </div>
            </>
          )}
        </label>

        {/* Right Column: ID & Branch stacked */}
        <div className="flex flex-col gap-3 justify-between">
          {/* Item ID Box */}
          <div className="bg-white border border-neutral-200 rounded-[22px] p-3 flex flex-col justify-between flex-1 relative">
            <div className="flex justify-between items-center w-full">
              <div className="flex items-center gap-1">
                <span className="text-[9px] font-black text-neutral-400 uppercase tracking-widest leading-none">Item ID</span>
              </div>
              <Lock size={10} className="text-neutral-400" />
            </div>
            <div className="mt-1.5 flex items-center justify-between bg-neutral-100 border border-neutral-200/50 rounded-xl px-2.5 py-1 text-xs font-semibold h-9 w-full text-neutral-500">
              <span className="font-mono font-black text-[#4F46E5] text-[12px]">{selectedProduct.id}</span>
              <span className="text-[8px] font-black text-[#4F46E5] bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded-md uppercase tracking-wider scale-95 origin-right">Locked</span>
            </div>
          </div>

          {/* Branch Box */}
          <div className="bg-white border border-neutral-200 rounded-[22px] p-3 flex flex-col justify-between flex-1 relative">
            <div className="flex justify-between items-center w-full">
              <div className="flex items-center gap-1">
                <span className="text-[9px] font-black text-neutral-400 uppercase tracking-widest leading-none">Branch</span>
              </div>
              <Lock size={10} className="text-neutral-400" />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 bg-[#EEF2FF] border border-[#E0E7FF] rounded-xl px-2.5 py-1 text-xs font-semibold h-9 w-full text-[#4F46E5]">
              <Building size={12} className="text-[#4F46E5] shrink-0" />
              <span className="font-black text-[11px] truncate leading-none mt-0.5">{formatBranchName(selectedProduct.branch)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Category & Sub-Category Selection */}
      <div className="bg-white border border-neutral-200 rounded-[24px] p-4 shadow-sm relative">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-wider leading-none">
              Main Category <span className="text-[#FF3B30]">*</span>
            </label>
            <div className="mt-2 relative">
              <select
                value={editProductCategory}
                onChange={(e) => {
                  const nextMain = e.target.value as MainStockCategory;
                  setEditProductCategory(nextMain);
                  const subs = getSubCategoriesForMain(nextMain);
                  setEditProductSubCategory(subs[0]?.id || '');
                }}
                className="w-full pl-3 pr-7 py-2 bg-white border border-neutral-200/80 rounded-xl text-xs font-bold h-10 focus:outline-none focus:border-indigo-400 text-neutral-800 shadow-sm cursor-pointer"
              >
                {MAIN_STOCK_CATEGORIES.map((mainCat) => (
                  <option key={mainCat} value={mainCat}>
                    {mainCat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-wider leading-none">
              Sub-Category <span className="text-[#FF3B30]">*</span>
            </label>
            <div className="mt-2 relative">
              <select
                value={editProductSubCategory}
                onChange={(e) => setEditProductSubCategory(e.target.value)}
                className="w-full pl-3 pr-7 py-2 bg-white border border-neutral-200/80 rounded-xl text-xs font-bold h-10 focus:outline-none focus:border-indigo-400 text-neutral-800 shadow-sm cursor-pointer"
              >
                {getSubCategoriesForMain((editProductCategory as MainStockCategory) || 'Mobiles').map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Brand & Model Row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white border border-neutral-200 rounded-[24px] p-4 shadow-sm relative">
          <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-wider leading-none">Brand <span className="text-[#FF3B30]">*</span></label>
          <div className="flex items-center gap-2 mt-2 bg-white border border-neutral-200/60 rounded-xl px-3 py-1.5 h-10 shadow-sm">
            <input 
              type="text" 
              placeholder="Enter Brand" 
              value={editProductBrand} 
              onChange={(e) => setEditProductBrand(e.target.value)} 
              className="w-full bg-transparent text-xs font-semibold text-neutral-800 focus:outline-none placeholder-neutral-400" 
            />
            <div className="w-6 h-6 rounded-lg bg-indigo-50 flex items-center justify-center text-[#4F46E5] shrink-0">
              <Tag size={12} strokeWidth={2.5} />
            </div>
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-[24px] p-4 shadow-sm relative">
          <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-wider leading-none">Model / Product Name <span className="text-[#FF3B30]">*</span></label>
          <div className="flex items-center gap-2 mt-2 bg-white border border-neutral-200/60 rounded-xl px-3 py-1.5 h-10 shadow-sm">
            <input 
              type="text" 
              placeholder="Enter Model / Name" 
              value={editProductName} 
              onChange={(e) => setEditProductName(e.target.value)} 
              className="w-full bg-transparent text-xs font-semibold text-neutral-800 focus:outline-none placeholder-neutral-400" 
            />
            <div className="w-6 h-6 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-500 shrink-0">
              <Smartphone size={12} strokeWidth={2.5} />
            </div>
          </div>
        </div>
      </div>

      {/* Purchase Price & Sale Price Row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white border border-neutral-200 rounded-[24px] p-4 shadow-sm relative">
          <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-wider leading-none">Purchase Price (₹) <span className="text-[#FF3B30]">*</span></label>
          <div className="flex items-center gap-2 mt-2 bg-white border border-neutral-200/60 rounded-xl px-3 py-1.5 h-10 shadow-sm">
            <input 
              type="number" 
              placeholder="Enter Purchase Price" 
              value={editProductPurchasePrice} 
              onChange={(e) => setEditProductPurchasePrice(e.target.value)} 
              className="w-full bg-transparent text-xs font-semibold text-neutral-800 focus:outline-none font-mono placeholder-neutral-400" 
            />
            <div className="w-6 h-6 rounded-lg bg-rose-50 flex items-center justify-center text-rose-500 shrink-0 text-[10px] font-black font-mono">
              ₹
            </div>
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-[24px] p-4 shadow-sm relative">
          <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-wider leading-none">Sale Price (₹) <span className="text-[#FF3B30]">*</span></label>
          <div className="flex items-center gap-2 mt-2 bg-white border border-neutral-200/60 rounded-xl px-3 py-1.5 h-10 shadow-sm">
            <input 
              type="number" 
              placeholder="Enter Sale Price" 
              value={editProductSalePrice} 
              onChange={(e) => setEditProductSalePrice(e.target.value)} 
              className="w-full bg-transparent text-xs font-semibold text-neutral-800 focus:outline-none font-mono placeholder-neutral-400" 
            />
            <div className="w-6 h-6 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-500 shrink-0 text-[10px] font-black font-mono">
              ₹
            </div>
          </div>
        </div>
      </div>

      {/* Quantity & Supplier Row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white border border-neutral-200 rounded-[24px] p-4 shadow-sm relative">
          <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-wider leading-none">Quantity <span className="text-[#FF3B30]">*</span></label>
          <div className="flex items-center gap-2 mt-2 bg-white border border-neutral-200/60 rounded-xl px-3 py-1.5 h-10 shadow-sm">
            <input 
              type="number" 
              placeholder="Enter Quantity" 
              value={editProductQuantity} 
              onChange={(e) => setEditProductQuantity(e.target.value)} 
              className="w-full bg-transparent text-xs font-semibold text-neutral-800 focus:outline-none font-mono placeholder-neutral-400" 
            />
            <div className="w-6 h-6 rounded-lg bg-blue-50 flex items-center justify-center text-blue-500 shrink-0">
              <Package size={12} strokeWidth={2.5} />
            </div>
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-[24px] p-4 shadow-sm relative">
          <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-wider leading-none">Supplier</label>
          <div className="flex items-center gap-2 mt-2 bg-white border border-neutral-200/60 rounded-xl px-3 py-1.5 h-10 shadow-sm">
            <input 
              type="text" 
              placeholder="Enter Supplier Name" 
              value={editProductSupplier} 
              onChange={(e) => setEditProductSupplier(e.target.value)} 
              className="w-full bg-transparent text-xs font-semibold text-neutral-800 focus:outline-none placeholder-neutral-400" 
            />
            <div className="w-6 h-6 rounded-lg bg-purple-50 flex items-center justify-center text-purple-500 shrink-0">
              <Users size={12} strokeWidth={2.5} />
            </div>
          </div>
        </div>
      </div>

      {/* Barcode */}
      <div className="bg-white border border-neutral-200 rounded-[24px] p-4 shadow-sm relative">
        <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-wider leading-none">Barcode (Optional)</label>
        <div className="flex items-center gap-2 mt-2 bg-white border border-neutral-200/60 rounded-xl px-3 py-1.5 h-10 shadow-sm">
          <input 
            type="text" 
            placeholder="Enter Barcode" 
            value={editProductBarcode} 
            onChange={(e) => setEditProductBarcode(e.target.value)} 
            className="w-full bg-transparent text-xs font-semibold text-neutral-800 focus:outline-none placeholder-neutral-400" 
          />
          <div className="w-6 h-6 rounded-lg bg-amber-50 flex items-center justify-center text-amber-500 shrink-0">
            <Barcode size={12} strokeWidth={2.5} />
          </div>
        </div>
      </div>

      {/* Description */}
      <div className="bg-white border border-neutral-200 rounded-[24px] p-4 shadow-sm relative">
        <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-wider leading-none">Description (Optional)</label>
        <div className="flex items-center gap-2 mt-2 bg-white border border-neutral-200/60 rounded-xl px-3 py-1.5 h-10 shadow-sm">
          <input 
            type="text" 
            placeholder="Enter Description" 
            value={editProductNotes} 
            onChange={(e) => setEditProductNotes(e.target.value)} 
            className="w-full bg-transparent text-xs font-semibold text-neutral-800 focus:outline-none placeholder-neutral-400" 
          />
          <div className="w-6 h-6 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-500 shrink-0">
            <FileText size={12} strokeWidth={2.5} />
          </div>
        </div>
      </div>

      {/* Progress bar for image upload if active */}
      {isUploadingImage && (
        <div className="bg-white/50 border border-indigo-100 rounded-xl p-3">
          <div className="flex justify-between text-[10px] font-black text-indigo-600 mb-1">
            <span>Uploading Image...</span>
            <span>{imageUploadProgress}%</span>
          </div>
          <div className="w-full h-1.5 bg-neutral-200 rounded-full overflow-hidden">
            <div className="h-full bg-indigo-600" style={{ width: `${imageUploadProgress}%` }} />
          </div>
        </div>
      )}

      {/* Buttons */}
      <div className="flex gap-3 pt-1">
        <button 
          type="button"
          onClick={() => setIsEditProductOpen(false)}
          className="flex-1 py-3 bg-white hover:bg-neutral-50 border border-neutral-200 text-neutral-700 text-[11px] font-extrabold uppercase rounded-2xl flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
        >
          <ChevronLeft size={14} strokeWidth={2.5} />
          <span>Cancel</span>
        </button>

        <button 
          type="button"
          disabled={isUploadingImage}
          onClick={async () => {
            if (!editProductBrand || !editProductName || !editProductSalePrice || !editProductQuantity) {
              setStatusMessage("Error: Fill all fields (*)"); 
              setTimeout(() => setStatusMessage(null), 3000); 
              return;
            }

            setIsUploadingImage(true);
            setImageUploadProgress(0);

            let uploadFailed = false;
            try {
              let imageUrl = editProductImage || '';
              if (editProductImageFile) {
                try {
                  imageUrl = await uploadProductImageToStorage(selectedProduct.id, editProductImageFile);
                } catch (uploadErr: any) {
                  console.warn("Storage upload failed or timed out, falling back to compressed local Base64:", uploadErr);
                  // Use the already compressed editProductImage base64 string
                  imageUrl = editProductImage || '';
                  uploadFailed = true;
                  setStatusMessage("Warning: Saved image locally (Firebase Storage offline/disabled)");
                  setTimeout(() => setStatusMessage(null), 5000);
                }
              }

              const updatedProduct = {
                ...selectedProduct,
                category: editProductCategory || selectedProduct.category,
                subCategory: editProductSubCategory || selectedProduct.subCategory || '',
                brand: editProductBrand.toUpperCase(),
                name: editProductName,
                price: Number(editProductSalePrice),
                purchasePrice: Number(editProductPurchasePrice) || 0,
                stock: Number(editProductQuantity),
                supplier: editProductSupplier || '',
                barcode: editProductBarcode || '',
                notes: editProductNotes || '',
                imageUrl: imageUrl,
                image: imageUrl,
                updatedAt: new Date().toISOString()
              };

              await setDoc(doc(db, 'products', selectedProduct.id), updatedProduct, { merge: true });
              if (!uploadFailed) {
                setStatusMessage(`Updated "${updatedProduct.name}" successfully!`); 
                setTimeout(() => setStatusMessage(null), 3000);
              }
              
              setSelectedProduct(updatedProduct);
              setIsEditProductOpen(false);
            } catch (err: any) {
              setStatusMessage("Save failed: " + err.message);
              setTimeout(() => setStatusMessage(null), 4000);
            } finally {
              setIsUploadingImage(false);
            }
          }}
          className="flex-1 py-3 bg-[#4F46E5] hover:bg-indigo-700 text-white text-[11px] font-extrabold uppercase rounded-2xl flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
        >
          <Check size={14} strokeWidth={2.5} />
          <span>Save Changes</span>
        </button>
      </div>
    </div>
  );
};

const SignaturePad = ({ value, onChange, placeholder }: { value: string, onChange: (val: string) => void, placeholder: string }) => {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = React.useState(false);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = '#1C1C1E';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // If the value is empty, clear the canvas
    if (!value) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, [value]);

  const getCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (e.cancelable) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    if (e.cancelable) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      onChange(canvas.toDataURL());
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    onChange('');
  };

  return (
    <div className="space-y-2">
      <div className="relative border border-neutral-200/80 rounded-2xl overflow-hidden bg-neutral-50 h-24 shadow-inner">
        {!value && (
          <div className="absolute inset-0 flex items-center justify-center text-[10px] text-neutral-400 font-bold pointer-events-none select-none uppercase tracking-wider">
            {placeholder}
          </div>
        )}
        <canvas
          ref={canvasRef}
          width={300}
          height={100}
          className="w-full h-full cursor-crosshair touch-none"
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
        />
        {value && (
          <button
            type="button"
            onClick={clear}
            className="absolute top-2 right-2 text-[9px] font-black uppercase text-[#FF2D55] bg-red-50 hover:bg-red-100 border border-red-200/60 px-2 py-0.5 rounded-full shadow-sm cursor-pointer transition-all active:scale-95"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
};

const ImageUploadSlot = ({ label, value, onChange }: { label: string, value: string, onChange: (val: string) => void }) => {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onloadend = () => {
        onChange(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div 
      onClick={() => {
        if (!value) fileInputRef.current?.click();
      }}
      className={`border-dashed border-2 rounded-2xl p-4 text-center transition-all cursor-pointer relative overflow-hidden flex flex-col items-center justify-center min-h-[120px] ${
        value 
          ? 'border-emerald-200 bg-emerald-50/5' 
          : 'border-neutral-200 bg-[#FAFBFD] hover:bg-neutral-50 hover:border-red-500/35'
      }`}
    >
      <input 
        type="file"
        ref={fileInputRef}
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
      {value ? (
        <div className="absolute inset-0 group">
          <img src={value} alt={label} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-full transition-colors"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center">
          <div className="w-10 h-10 rounded-full bg-red-50 text-[#D11124] flex items-center justify-center mb-1.5">
            <Camera size={18} />
          </div>
          <span className="text-[10px] font-black text-neutral-700 leading-none">{label}</span>
          <span className="text-[9px] font-bold text-neutral-400 mt-1 leading-none">Upload</span>
        </div>
      )}
    </div>
  );
};

export function SessionCountdown({ onLogout }: { onLogout: () => void }) {
  useEffect(() => {
    const updateTimer = () => {
      const expiry = parseInt(localStorage.getItem('a1_session_expiry') || '0', 10);
      if (expiry && Date.now() >= expiry) {
        onLogout();
      }
    };

    const interval = setInterval(updateTimer, 5000);
    return () => clearInterval(interval);
  }, [onLogout]);

  // Hidden visually as per request, running silently in the background
  return null;
}

function LeaveRequestsList({ db, currentUser, formatCardDate }: { db: any; currentUser: any; formatCardDate?: any }) {
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const handleDeleteLeave = async (leaveId: string, leaveItem?: any) => {
    setList(prev => prev.filter(item => item.id !== leaveId));
    try {
      if (leaveId) {
        await deleteDoc(doc(db, 'leave_requests', leaveId)).catch(() => {});
        await deleteDoc(doc(db, 'leaveRequests', leaveId)).catch(() => {});
      }

      const q1 = query(collection(db, 'leave_requests'), where('id', '==', leaveId));
      const snap1 = await getDocs(q1).catch(() => null);
      if (snap1 && !snap1.empty) {
        snap1.forEach(d => deleteDoc(doc(db, 'leave_requests', d.id)).catch(() => {}));
      }

      const q2 = query(collection(db, 'leaveRequests'), where('id', '==', leaveId));
      const snap2 = await getDocs(q2).catch(() => null);
      if (snap2 && !snap2.empty) {
        snap2.forEach(d => deleteDoc(doc(db, 'leaveRequests', d.id)).catch(() => {}));
      }

      const notifSnap = await getDocs(query(collection(db, 'notifications'), where('leaveId', '==', leaveId))).catch(() => null);
      if (notifSnap && !notifSnap.empty) {
        notifSnap.forEach((d) => {
          deleteDoc(doc(db, 'notifications', d.id)).catch(() => {});
        });
      }
    } catch (err) {
      console.error("Error deleting leave request:", err);
    }
  };

  const formatDate = (dateStr?: string) => {
    if (formatCardDate) return formatCardDate(dateStr);
    if (!dateStr) return 'Today';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const year = parts[0];
        const monthIdx = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        if (monthIdx >= 0 && monthIdx < 12) {
          return `${day} ${months[monthIdx]} ${year}`;
        }
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  useEffect(() => {
    if (!currentUser?.id || !auth.currentUser || (currentUser.uid && auth.currentUser.uid !== currentUser.uid)) {
      setList([]);
      setLoading(false);
      return;
    }
    const q = query(
      collection(db, 'leave_requests'),
      where('employeeId', '==', currentUser.id)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const items: any[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() });
      });
      // Sort in-memory to avoid index missing exceptions
      items.sort((a, b) => {
        const dateA = a.createdAt || '';
        const dateB = b.createdAt || '';
        return dateB.localeCompare(dateA);
      });
      setList(items);
      setLoading(false);
    }, (err: any) => {
      setLoading(false);
      if (err?.code === 'permission-denied' && !auth.currentUser) {
        setList([]);
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, 'leave_requests');
      } catch {}
    });

    return () => unsubscribe();
  }, [db, currentUser?.id, currentUser?.uid]);

  if (loading) {
    return <p className="text-[10px] text-neutral-400 py-3 text-center">Loading requests...</p>;
  }

  if (list.length === 0) {
    return (
      <div className="bg-neutral-50/50 border border-neutral-100 rounded-xl p-5 text-center text-neutral-400 text-[10px] font-bold">
        No active leave requests found.
      </div>
    );
  }

  return (
    <div className="space-y-1.5 max-h-[160px] overflow-y-auto scrollbar-thin">
      {list.map((leave, idx) => (
        <div key={`${leave.id || 'leave'}-${idx}`} className="bg-white border border-neutral-100 rounded-xl p-3 flex items-center justify-between text-left text-[11px] shadow-sm">
          <div className="min-w-0 flex-1 pr-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-black text-neutral-800">{leave.leaveType || leave.type || 'Casual Leave'}</span>
              <span className="text-[9px] font-mono text-neutral-400">{formatDate(leave.date)}</span>
            </div>
            <p className="text-[9px] font-semibold text-neutral-400 mt-1 italic truncate">"{leave.reason || leave.leaveReason || 'Personal Leave'}"</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`text-[8.5px] font-black px-2 py-0.5 rounded-full uppercase border ${
              leave.status === 'Approved' 
                ? 'bg-emerald-50 text-emerald-600 border-emerald-100' 
                : leave.status === 'Rejected' 
                  ? 'bg-rose-50 text-[#E30613] border-rose-100' 
                  : 'bg-amber-50 text-amber-600 border-amber-100'
            }`}>
              {leave.status}
            </span>
            <button
              onClick={() => handleDeleteLeave(leave.id)}
              title="Delete Leave Request"
              className="p-1 hover:bg-rose-50 text-neutral-400 hover:text-[#E30613] rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 size={13} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AppleDashboard({
  transactions,
  setTransactions,
  currentUser,
  setCurrentUser,
  setActiveScreen,
  statusMessage,
  setStatusMessage,
  setShowReceipt,
  setShowJobSheet,
  isReceiptOpen = false,
  isJobSheetOpen = false,
  isReturnModalOpen = false,
  onCloseReturnModal,
  selectedBranch,
  setSelectedBranch,
  editServiceTrigger,
  setEditServiceTrigger,
  activeSessions,
  onSwitchSession,
  onRemoveSession,
  onLogout
}: AppleDashboardProps) {
  const { isAuthenticated } = useAuth();
  const rtData = useRealtimeData();

  const getBranchDisplayName = (id: string) => {
    if (!id) return 'Koliyanur Branch';
    const lower = String(id).toLowerCase();
    if (lower === 'all') return 'All Branches';
    const norm = normalizeCanonicalBranch(id);
    const liveBranch = rtData.branches.find((b) => b.id === norm);
    if (liveBranch?.name) return liveBranch.name.replace(/\s*\(.*?\)\s*/g, '').trim() || liveBranch.name;
    if (norm === 'main_branch') return 'Koliyanur Branch';
    if (norm === 'branch_2') return 'Valavanur Branch';
    return id;
  };

  const getProfileCutout = (userObj?: any) => {
    const target = userObj || currentUser;
    if (target?.profileImage && typeof target.profileImage === 'string' && target.profileImage.trim()) {
      return target.profileImage;
    }
    const nameLower = (target?.name || target?.staffName || target?.employeeName || '').toLowerCase();
    const idLower = (target?.staffId || target?.id || target?.employeeId || '').toLowerCase();
    
    if (nameLower.includes('manimaran') || idLower.includes('adm001') || idLower.includes('admin001') || target?.role === 'admin') {
      return manimaranImg;
    }
    if (nameLower.includes('krishna') || idLower.includes('krishna') || idLower.includes('staff004') || idLower.includes('stf004')) {
      return krishnaImg;
    }
    if (nameLower.includes('arul') || idLower.includes('arul') || idLower.includes('staff002') || idLower.includes('stf002')) {
      return arulImg;
    }
    if (nameLower.includes('lokesh') || idLower.includes('lokesh') || idLower.includes('staff001') || idLower.includes('stf001')) {
      return lokeshImg;
    }
    if (nameLower.includes('dhinesh') || idLower.includes('dhinesh') || idLower.includes('staff003') || idLower.includes('stf003')) {
      return dhineshImg;
    }
    return arulImg;
  };

  // Navigation active tab
  const [activeTab, setActiveTab] = useState<'home' | 'sales' | 'service' | 'stock' | 'profile' | 'needs' | 'team' | 'notifications' | 'customers'>('home');
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isSideDrawerOpen, setIsSideDrawerOpen] = useState(false);

  // Register FCM Token for currentUser
  useEffect(() => {
    if (!isAuthenticated || !currentUser || !auth.currentUser || currentUser.uid !== auth.currentUser.uid) return;

    registerFCMToken(currentUser);
  }, [isAuthenticated, currentUser?.staffId || currentUser?.id, currentUser?.uid]);

  // Handle notification click navigation (URL query param & Service Worker message)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam && ['home', 'sales', 'service', 'stock', 'profile', 'needs', 'team', 'notifications'].includes(tabParam)) {
      setActiveTab(tabParam as any);
    }

    if (typeof window !== 'undefined' && 'navigator' in window && 'serviceWorker' in navigator) {
      const handleSwMessage = (event: MessageEvent) => {
        if (event.data && event.data.type === 'NAVIGATE_TO_PAGE') {
          const targetPage = event.data.pageId;
          if (targetPage && ['home', 'sales', 'service', 'stock', 'profile', 'needs', 'team', 'notifications'].includes(targetPage)) {
            setActiveTab(targetPage);
          }
        }
      };
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
      return () => {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      };
    }
  }, []);

  // Notifications state & Push Notification Banner State
  const [notifications, setNotifications] = useState<any[]>([]);
  const [staffLeaveRequests, setStaffLeaveRequests] = useState<any[]>([]);
  const [activePushNotification, setActivePushNotification] = useState<any | null>(null);
  const [dismissedLeaveAlertId, setDismissedLeaveAlertId] = useState<string | null>(null);
  const lastPushedNotifId = useRef<string | null>(null);

  // Attendance Correction & Closing Time Reminder States
  const [showCheckoutReminder, setShowCheckoutReminder] = useState(false);
  const [incompleteYesterdayRecord, setIncompleteYesterdayRecord] = useState<any | null>(null);
  const [showNextDayCorrectionModal, setShowNextDayCorrectionModal] = useState(false);
  const [nextDayReason, setNextDayReason] = useState('Forgot to Check Out');
  const [nextDayNotes, setNextDayNotes] = useState('');

  // Post Save/Create Confirmation Dialog Prompt States
  const [saleCreatedPromptModal, setSaleCreatedPromptModal] = useState<Transaction | null>(null);
  const [serviceCreatedPromptModal, setServiceCreatedPromptModal] = useState<Transaction | null>(null);

  // Sync notifications from centralized RealtimeDataContext
  useEffect(() => {
    setNotifications(rtData.notifications);
  }, [rtData.notifications]);

  // Subscribing to current staff leave requests
  useEffect(() => {
    if (!isAuthenticated || !currentUser || !auth.currentUser || (currentUser.uid && auth.currentUser.uid !== currentUser.uid)) {
      setStaffLeaveRequests([]);
      return;
    }
    const curId = (currentUser.id || '').toUpperCase();
    const curStaffId = (currentUser.staffId || '').toUpperCase();

    const q = query(
      collection(db, 'leave_requests'),
      limit(100)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const items: any[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const empId = (data.employeeId || '').toUpperCase();
        const stfId = (data.staffId || '').toUpperCase();
        if (empId === curId || empId === curStaffId || stfId === curId || stfId === curStaffId || currentUser.role === 'admin') {
          items.push({ id: docSnap.id, ...data });
        }
      });
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setStaffLeaveRequests(items);
    }, (err: any) => {
      if (err?.code === 'permission-denied' && !auth.currentUser) {
        setStaffLeaveRequests([]);
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, 'leave_requests');
      } catch {}
    });

    return () => unsubscribe();
  }, [isAuthenticated, currentUser]);

  // Payment transactions synced from centralized RealtimeDataContext
  const paymentTransactions = rtData.paymentTransactions;

  // Compute unread and visible notifications
  const visibleNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter(n => !n.deletedBy?.includes(currentUser.id));
  }, [notifications, currentUser]);

  const unreadNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter(n => !n.readBy?.includes(currentUser.id) && !n.deletedBy?.includes(currentUser.id));
  }, [notifications, currentUser]);

  // Mobile App Push Notification Trigger on new unread notifications
  useEffect(() => {
    if (unreadNotifications.length > 0) {
      const newestUnread = unreadNotifications[0];
      if (newestUnread && newestUnread.id !== lastPushedNotifId.current) {
        lastPushedNotifId.current = newestUnread.id;
        setActivePushNotification(newestUnread);
      }
    }
  }, [unreadNotifications]);

  // Auto dismiss push notification after 8 seconds
  useEffect(() => {
    if (activePushNotification) {
      const timer = setTimeout(() => {
        setActivePushNotification(null);
      }, 8000);
      return () => clearTimeout(timer);
    }
  }, [activePushNotification]);

  // Notification Actions
  const markAsRead = async (id: string) => {
    if (!currentUser) return;
    try {
      const docRef = doc(db, 'notifications', id);
      const n = notifications.find(notif => notif.id === id);
      if (n) {
        const readBy = [...(n.readBy || [])];
        if (!readBy.includes(currentUser.id)) {
          readBy.push(currentUser.id);
          await updateDoc(docRef, { readBy });
        }
      }
    } catch (err) {
      console.error('Error marking notification as read:', err);
    }
  };

  const markAllAsRead = async () => {
    if (!currentUser) return;
    try {
      const unread = visibleNotifications.filter(n => !n.readBy?.includes(currentUser.id));
      for (const n of unread) {
        const docRef = doc(db, 'notifications', n.id);
        const readBy = [...(n.readBy || []), currentUser.id];
        await updateDoc(docRef, { readBy });
      }
      setStatusMessage("All notifications marked as read!");
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      console.error('Error marking all notifications as read:', err);
    }
  };

  const deleteNotification = async (id: string) => {
    if (!currentUser) return;
    try {
      const docRef = doc(db, 'notifications', id);
      await deleteDoc(docRef);
      setNotifications(prev => prev.filter(notif => notif.id !== id));
    } catch (err) {
      console.error('Error deleting notification:', err);
    }
  };

  const clearAllNotifications = async () => {
    if (!currentUser) return;
    try {
      const snap = await getDocs(collection(db, 'notifications'));
      if (!snap.empty) {
        const deletePromises = snap.docs.map(d => deleteDoc(d.ref));
        await Promise.all(deletePromises);
      }
      setNotifications([]);
      setStatusMessage("All notifications cleared!");
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      console.error('Error clearing all notifications:', err);
    }
  };

  // Selected notification highlight from popup navigation
  const [highlightedNotificationId, setHighlightedNotificationId] = useState<string | null>(null);

  // Date Filter & PDF Export states for Recent Sales
  const [salesFilterTab, setSalesFilterTab] = useState<'today' | 'yesterday' | 'all' | 'folders'>('today');
  const [openedSalesFolderDate, setOpenedSalesFolderDate] = useState<string | null>(null);
  const [selectedSalesDate, setSelectedSalesDate] = useState<string | null>(null);
  const [isSalesExportOpen, setIsSalesExportOpen] = useState(false);

  // Ensure 'today' is always the active default tab when navigating to the Sales page
  useEffect(() => {
    if (activeTab === 'sales') {
      setSalesFilterTab('today');
      setSelectedSalesDate(null);
      setOpenedSalesFolderDate(null);
    }
  }, [activeTab]);

  // Robust Print helper that works inside iframes by generating an image and opening it in a clean popup
  const handlePrintDirect = async (elementId: string, title: string) => {
    const element = document.getElementById(elementId);
    if (!element) {
      setStatusMessage("Error: Report element not found.");
      return;
    }
    
    setStatusMessage("Preparing document for high-fidelity printing...");
    
    try {
      await document.fonts.ready;
      const canvas = await html2canvas(element, {
        scale: 3,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 1200,
        onclone: (clonedDoc) => {
          if (clonedDoc.defaultView) {
            patchGetComputedStyle(clonedDoc.defaultView);
          }
          cleanOklch(clonedDoc);
          
          const clonedElement = clonedDoc.getElementById(elementId);
          if (clonedElement) {
            clonedElement.style.width = '794px';
            clonedElement.style.minWidth = '794px';
            clonedElement.style.maxWidth = '794px';
            clonedElement.style.boxSizing = 'border-box';
            clonedElement.style.margin = '0 auto';
            clonedElement.style.boxShadow = 'none';
            
            clonedDoc.body.innerHTML = '';
            clonedDoc.body.appendChild(clonedElement);
            clonedDoc.body.style.width = '794px';
            clonedDoc.body.style.minWidth = '794px';
            clonedDoc.body.style.backgroundColor = '#ffffff';
          }
        }
      });
      
      const imgData = canvas.toDataURL('image/png');
      
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(`
          <html>
            <head>
              <title>${title}</title>
              <style>
                body {
                  margin: 0;
                  display: flex;
                  justify-content: center;
                  align-items: flex-start;
                  background-color: #ffffff;
                }
                img {
                  width: 100%;
                  max-width: 210mm;
                  height: auto;
                }
                @media print {
                  body { margin: 0; }
                  img { width: 100%; max-width: 210mm; }
                }
              </style>
            </head>
            <body>
              <img src="${imgData}" onload="window.print(); window.close();" />
            </body>
          </html>
        `);
        printWindow.document.close();
        setStatusMessage("Print dialog opened in a new tab.");
        setTimeout(() => setStatusMessage(null), 3000);
      } else {
        // Fallback inside same window
        setStatusMessage("Pop-up blocked. Attempting to print within current tab...");
        window.print();
        setTimeout(() => setStatusMessage(null), 3000);
      }
    } catch (error) {
      console.error("Print generation failed:", error);
      setStatusMessage("Printing failed. Attempting browser fallback...");
      window.print();
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  // Robust PDF generator that runs client-side inside the iframe
  const handleDownloadPDF = async (elementId: string, filename: string) => {
    const element = document.getElementById(elementId);
    if (!element) {
      setStatusMessage("Error: Report element not found.");
      return;
    }
    
    setStatusMessage("Generating crisp, high-quality PDF... Please wait.");
    
    try {
      await document.fonts.ready;
      const canvas = await html2canvas(element, {
        scale: 3, // 3x scale for crisp font rendering
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 1200, // Enforce desktop viewport layout inside html2canvas to prevent collapsing and overlaps
        onclone: (clonedDoc) => {
          if (clonedDoc.defaultView) {
            patchGetComputedStyle(clonedDoc.defaultView);
          }
          cleanOklch(clonedDoc);
          
          const clonedElement = clonedDoc.getElementById(elementId);
          if (clonedElement) {
            clonedElement.style.width = '794px';
            clonedElement.style.minWidth = '794px';
            clonedElement.style.maxWidth = '794px';
            clonedElement.style.boxSizing = 'border-box';
            clonedElement.style.margin = '0 auto';
            clonedElement.style.boxShadow = 'none';
            
            clonedDoc.body.innerHTML = '';
            clonedDoc.body.appendChild(clonedElement);
            clonedDoc.body.style.width = '794px';
            clonedDoc.body.style.minWidth = '794px';
            clonedDoc.body.style.backgroundColor = '#ffffff';
          }
        }
      });
      
      const imgData = canvas.toDataURL('image/png');
      
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });
      
      const imgWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;
      
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
      
      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }
      
      pdf.save(`${filename}.pdf`);
      setStatusMessage("PDF download started successfully!");
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (error) {
      console.error("PDF generation failed:", error);
      setStatusMessage("Failed to build PDF. Downloading as high-resolution PNG image instead...");
      try {
        await document.fonts.ready;
        const canvas = await html2canvas(element, { 
          scale: 3, 
          useCORS: true,
          windowWidth: 1200,
          onclone: (clonedDoc) => {
            if (clonedDoc.defaultView) {
              patchGetComputedStyle(clonedDoc.defaultView);
            }
            cleanOklch(clonedDoc);
            
            const clonedElement = clonedDoc.getElementById(elementId);
            if (clonedElement) {
              clonedElement.style.width = '794px';
              clonedElement.style.minWidth = '794px';
              clonedElement.style.maxWidth = '794px';
              clonedElement.style.boxSizing = 'border-box';
              clonedElement.style.margin = '0 auto';
              clonedElement.style.boxShadow = 'none';
              
              clonedDoc.body.innerHTML = '';
              clonedDoc.body.appendChild(clonedElement);
              clonedDoc.body.style.width = '794px';
              clonedDoc.body.style.minWidth = '794px';
              clonedDoc.body.style.backgroundColor = '#ffffff';
            }
          }
        });
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `${filename}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setStatusMessage("Report image downloaded successfully!");
      } catch (err2) {
        setStatusMessage("Could not export document.");
      }
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  // Robust Image sharing using modern Web Share API with PNG blob file
  const handleShareImage = async (elementId: string, filename: string) => {
    const element = document.getElementById(elementId);
    if (!element) {
      setStatusMessage("Error: Report element not found.");
      return;
    }
    
    setStatusMessage("Converting report to image for sharing...");
    
    try {
      await document.fonts.ready;
      const canvas = await html2canvas(element, {
        scale: 3,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 1200,
        onclone: (clonedDoc) => {
          if (clonedDoc.defaultView) {
            patchGetComputedStyle(clonedDoc.defaultView);
          }
          cleanOklch(clonedDoc);
          
          const clonedElement = clonedDoc.getElementById(elementId);
          if (clonedElement) {
            clonedElement.style.width = '794px';
            clonedElement.style.minWidth = '794px';
            clonedElement.style.maxWidth = '794px';
            clonedElement.style.boxSizing = 'border-box';
            clonedElement.style.margin = '0 auto';
            clonedElement.style.boxShadow = 'none';
            
            clonedDoc.body.innerHTML = '';
            clonedDoc.body.appendChild(clonedElement);
            clonedDoc.body.style.width = '794px';
            clonedDoc.body.style.minWidth = '794px';
            clonedDoc.body.style.backgroundColor = '#ffffff';
          }
        }
      });
      
      canvas.toBlob(async (blob) => {
        if (!blob) {
          setStatusMessage("Could not convert report to image.");
          return;
        }
        
        const file = new File([blob], `${filename}.png`, { type: 'image/png' });
        
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: filename.replace(/_/g, ' '),
              text: `Dhara Enterprises Official Report - ${filename.replace(/_/g, ' ')}`
            });
            setStatusMessage("Report shared successfully!");
            setTimeout(() => setStatusMessage(null), 3000);
          } catch (shareErr) {
            console.log("Sharing cancelled or blocked:", shareErr);
            setStatusMessage(null);
          }
        } else {
          // Fallback: download image
          const url = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url;
          a.download = `${filename}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setStatusMessage("Native sharing not supported. Image saved to Downloads so you can share it!");
          setTimeout(() => setStatusMessage(null), 5000);
        }
      }, 'image/png');
    } catch (error) {
      console.error("Sharing failed:", error);
      setStatusMessage("Failed to generate shareable image.");
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  // Profile Picture Management states
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [showCropModal, setShowCropModal] = useState(false);
  const [showActionSheet, setShowActionSheet] = useState(false);
  const [selectedImageSrc, setSelectedImageSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // User Profile edit states
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editStaffId, setEditStaffId] = useState('');
  const [editDoj, setEditDoj] = useState('');

  // Password change states
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Interactive settings state variables
  const [isNotificationSettingsOpen, setIsNotificationSettingsOpen] = useState(false);
  const [isAttendanceHistoryOpen, setIsAttendanceHistoryOpen] = useState(false);
  const [isLeaveRequestsOpen, setIsLeaveRequestsOpen] = useState(false);
  const [isHelpSupportOpen, setIsHelpSupportOpen] = useState(false);
  const [isPrivacyPolicyOpen, setIsPrivacyPolicyOpen] = useState(false);
  const [isTermsConditionsOpen, setIsTermsConditionsOpen] = useState(false);
  const [isAppInfoOpen, setIsAppInfoOpen] = useState(false);
  
  // App Information Version & Update Check State
  const [appInfoUpdateState, setAppInfoUpdateState] = useState<'idle' | 'checking' | 'latest' | 'update_available' | 'downloading' | 'completed' | 'error'>('idle');
  const [installedVersionCode, setInstalledVersionCode] = useState<number>(INSTALLED_APP_VERSION.versionCode);
  const [installedVersionName, setInstalledVersionName] = useState<string>(INSTALLED_APP_VERSION.versionName);
  const [appInfoRemoteConfig, setAppInfoRemoteConfig] = useState<AppVersionConfig | null>(null);
  const [appInfoErrorMsg, setAppInfoErrorMsg] = useState<string | null>(null);
  const [appInfoDownloadProgress, setAppInfoDownloadProgress] = useState(0);
  const [appInfoDownloadedBytes, setAppInfoDownloadedBytes] = useState(0);
  const [appInfoDownloadSpeed, setAppInfoDownloadSpeed] = useState('2.5 MB/s');
  const appInfoDownloadIntervalRef = useRef<any>(null);

  const handleCheckForUpdatesInModal = async () => {
    setAppInfoUpdateState('checking');
    setAppInfoErrorMsg(null);
    setAppInfoDownloadProgress(0);
    setAppInfoDownloadedBytes(0);
    try {
      const isOnline = await checkConnectivity();
      if (!isOnline) {
        setAppInfoUpdateState('error');
        setAppInfoErrorMsg('Internet connection unavailable. Please check your network.');
        return;
      }

      // Always read fresh installed version from Android PackageInfo
      const currentInstalled = await getInstalledAppInfo();
      setInstalledVersionCode(currentInstalled.versionCode);
      setInstalledVersionName(currentInstalled.versionName);

      const config = await getRemoteVersionConfig();
      setAppInfoRemoteConfig(config);
      
      // Compare installed versionCode with Firestore versionCode
      if (currentInstalled.versionCode < Number(config.versionCode)) {
        setAppInfoUpdateState('update_available');
      } else {
        setAppInfoUpdateState('latest');
        clearCachedApk();
      }
    } catch (err: any) {
      console.error('Error checking for updates in modal:', err);
      setAppInfoUpdateState('error');
      setAppInfoErrorMsg(err?.message || 'Failed to read version document from Firestore.');
    }
  };

  const handleUpdateNowInModal = async () => {
    // Check if already updated before downloading
    const currentInstalled = await getInstalledAppInfo();
    setInstalledVersionCode(currentInstalled.versionCode);
    setInstalledVersionName(currentInstalled.versionName);

    if (currentInstalled.versionCode >= Number(appInfoRemoteConfig?.versionCode || 0)) {
      setAppInfoUpdateState('latest');
      clearCachedApk();
      return;
    }

    setAppInfoUpdateState('downloading');
    setAppInfoDownloadProgress(0);
    setAppInfoDownloadedBytes(0);
    if (appInfoDownloadIntervalRef.current) clearInterval(appInfoDownloadIntervalRef.current);

    const totalBytes = 28 * 1024 * 1024; // 28MB standard APK payload
    appInfoDownloadIntervalRef.current = setInterval(() => {
      setAppInfoDownloadProgress((prev) => {
        if (prev >= 100) {
          clearInterval(appInfoDownloadIntervalRef.current);
          
          if (appInfoRemoteConfig?.apkUrl) {
            const a = document.createElement('a');
            a.href = appInfoRemoteConfig.apkUrl;
            a.download = `A1MobilesERP-v${appInfoRemoteConfig?.versionName || installedVersionName}-release.apk`;
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          }
          
          clearCachedApk();
          setAppInfoUpdateState('completed');

          // Schedule immediate re-check of installed version
          setTimeout(async () => {
            const freshInstalled = await getInstalledAppInfo();
            setInstalledVersionCode(freshInstalled.versionCode);
            setInstalledVersionName(freshInstalled.versionName);
            if (freshInstalled.versionCode >= Number(appInfoRemoteConfig?.versionCode || 0)) {
              setAppInfoUpdateState('latest');
            }
          }, 2000);

          return 100;
        }

        const inc = Math.random() * 8 + 5;
        const next = Math.min(prev + inc, 100);
        setAppInfoDownloadedBytes(Math.round((next / 100) * totalBytes));
        setAppInfoDownloadSpeed(`${(2.4 + Math.random() * 1.2).toFixed(1)} MB/s`);
        return next;
      });
    }, 280);
  };

  useEffect(() => {
    if (isAppInfoOpen) {
      handleCheckForUpdatesInModal();
    } else {
      if (appInfoDownloadIntervalRef.current) {
        clearInterval(appInfoDownloadIntervalRef.current);
      }
    }
  }, [isAppInfoOpen]);

  // Re-read PackageManager when window focus / visibility returns
  useEffect(() => {
    const handleAppRefocus = async () => {
      if (document.visibilityState === 'visible') {
        const freshInstalled = await getInstalledAppInfo();
        setInstalledVersionCode(freshInstalled.versionCode);
        setInstalledVersionName(freshInstalled.versionName);
        if (isAppInfoOpen) {
          await handleCheckForUpdatesInModal();
        }
      }
    };

    window.addEventListener('focus', handleAppRefocus);
    document.addEventListener('visibilitychange', handleAppRefocus);

    let listenerHandle: any = null;
    const cap = (window as any).Capacitor;
    if (cap?.Plugins?.App?.addListener) {
      try {
        listenerHandle = cap.Plugins.App.addListener('appStateChange', (state: { isActive: boolean }) => {
          if (state.isActive) {
            handleAppRefocus();
          }
        });
      } catch (e) {}
    }

    return () => {
      window.removeEventListener('focus', handleAppRefocus);
      document.removeEventListener('visibilitychange', handleAppRefocus);
      if (listenerHandle?.remove) listenerHandle.remove();
    };
  }, [isAppInfoOpen]);
  
  // New States for Settings Panel & Staff Leave Request Modal
  const [leaveDate, setLeaveDate] = useState('');
  const [leaveType, setLeaveType] = useState('Casual Leave');
  const [leaveReason, setLeaveReason] = useState('');
  const [isLeaveRequestModalOpen, setIsLeaveRequestModalOpen] = useState(false);
  const [isSubmittingLeaveReq, setIsSubmittingLeaveReq] = useState(false);
  const [leaveModalError, setLeaveModalError] = useState<string | null>(null);
  const [notifPush, setNotifPush] = useState(true);
  const [notifEmail, setNotifEmail] = useState(true);
  const [notifSms, setNotifSms] = useState(false);
  const [notifAttendance, setNotifAttendance] = useState(true);
  const [heartLiked, setHeartLiked] = useState(() => {
    try {
      return localStorage.getItem('a1_profile_heart_liked') === 'true';
    } catch {
      return false;
    }
  });

  // Toggle profile detailed summary view
  const [showProfileDetails, setShowProfileDetails] = useState(false);

  const handleOpenEditProfile = () => {
    if (currentUser) {
      setEditName(currentUser.name || '');
      setEditDob(currentUser.dob || '');
      setEditMobile(currentUser.mobile || '');
      setEditStaffId(currentUser.staffId || currentUser.id || '');
      setEditDoj(currentUser.doj || '');
      setIsEditProfileOpen(true);
    }
  };

  const handleEditProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    try {
      const staffIdUpper = (currentUser.staffId || currentUser.id || '').toUpperCase();
      if (!staffIdUpper) return;

      const userDocRefUpper = doc(db, 'users', staffIdUpper);

      // Update profile display details only; never overwrite uid, role, branch, status, or delete user docs
      const updatedUserData = {
        name: editName.trim(),
        dob: editDob,
        mobile: editMobile.trim(),
        doj: editDoj,
        updatedAt: serverTimestamp()
      };

      await setDoc(userDocRefUpper, updatedUserData, { merge: true });

      setCurrentUser((prev: any) => {
        if (!prev) return null;
        return {
          ...prev,
          name: editName.trim(),
          dob: editDob,
          mobile: editMobile.trim(),
          doj: editDoj
        };
      });

      setIsEditProfileOpen(false);
      setStatusMessage("Profile updated successfully!");
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: any) {
      console.error("Error saving profile details:", err);
      setStatusMessage(`Error updating profile: ${err.message || err}`);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!newPassword) {
      setStatusMessage("Error: Please enter a password");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setStatusMessage("Error: Passwords do not match!");
      return;
    }
    if (newPassword.length < 6) {
      setStatusMessage("Error: Password must be at least 6 characters");
      return;
    }
    try {
      const firebaseUser = auth.currentUser;
      if (!firebaseUser) {
        setStatusMessage("Error: No active Firebase Authentication session.");
        return;
      }

      const { updatePassword } = await import('firebase/auth');
      await updatePassword(firebaseUser, newPassword);

      // Record timestamp only; never write plaintext password into Firestore
      const staffId = (currentUser.staffId || currentUser.id || '').toUpperCase();
      if (staffId) {
        const userDocRefUpper = doc(db, 'users', staffId);
        await setDoc(
          userDocRefUpper,
          {
            passwordUpdatedAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          },
          { merge: true }
        );
      }

      setIsChangePasswordOpen(false);
      setNewPassword('');
      setConfirmNewPassword('');
      setStatusMessage("Password changed successfully in Firebase Authentication!");
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: any) {
      console.error("Error updating password:", err);
      setStatusMessage(`Error changing password: ${err.message || err}`);
    }
  };

  const handleProfilePicClick = () => {
    if (isUploading) return; // Disable image selection while upload is in progress
    setShowActionSheet(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setSelectedImageSrc(event.target.result as string);
        setZoom(1);
        setPan({ x: 0, y: 0 });
        setShowCropModal(true);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Mouse Drag Handlers for Crop
  const handleDragStart = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleDragMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleDragEnd = () => {
    setIsDragging(false);
  };

  // Touch Drag Handlers for Mobile Crop
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      const touch = e.touches[0];
      setDragStart({ x: touch.clientX - pan.x, y: touch.clientY - pan.y });
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging) return;
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      setPan({
        x: touch.clientX - dragStart.x,
        y: touch.clientY - dragStart.y
      });
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  const handleCropApplyAndUpload = () => {
    if (!currentUser?.id) {
      setStatusMessage("Error: No logged in user found.");
      return;
    }
    
    setShowCropModal(false);
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        setIsUploading(false);
        setStatusMessage("Error: Could not crop image context.");
        return;
      }

      const img = new Image();
      // Only set crossOrigin if the image is a remote URL to avoid CORS bugs on data URLs
      if (selectedImageSrc && (selectedImageSrc.startsWith('http://') || selectedImageSrc.startsWith('https://'))) {
        img.crossOrigin = "anonymous";
      }

      img.onload = async () => {
        try {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, 256, 256);

          const containerSize = 280;
          const canvasSize = 256;
          const scaleFactor = canvasSize / containerSize;

          ctx.translate(canvasSize / 2, canvasSize / 2);
          ctx.scale(zoom, zoom);
          ctx.translate(pan.x * scaleFactor / zoom, pan.y * scaleFactor / zoom);

          const imgAspect = img.width / img.height;
          let drawW = containerSize;
          let drawH = containerSize;

          if (imgAspect > 1) {
            drawH = containerSize / imgAspect;
          } else {
            drawW = containerSize * imgAspect;
          }

          const finalW = drawW * scaleFactor;
          const finalH = drawH * scaleFactor;

          ctx.drawImage(img, -finalW / 2, -finalH / 2, finalW, finalH);

          // Highly compressed (0.6 quality) base64 string (typically 6-10KB)
          const base64Data = canvas.toDataURL('image/jpeg', 0.6);

          // Simulated fast progress for premium Apple-style responsive feel
          setUploadProgress(20);
          const interval = setInterval(() => {
            setUploadProgress((prev) => {
              if (prev >= 90) {
                clearInterval(interval);
                return 90;
              }
              return prev + 25;
            });
          }, 60);

          try {
            const staffId = (currentUser.staffId || currentUser.id || '').toUpperCase();
            const userDocRefUpper = doc(db, 'users', staffId);
            
            // Update only profileImage; never overwrite uid, role, branch, status, or account details
            const userData = {
              profileImage: base64Data,
              updatedAt: serverTimestamp()
            };

            await setDoc(userDocRefUpper, userData, { merge: true });

            clearInterval(interval);
            setUploadProgress(100);

            setTimeout(() => {
              const updatedUser = { ...currentUser, profileImage: base64Data };
              setCurrentUser(updatedUser);
              setIsUploading(false);
              setStatusMessage("Profile Picture Updated Successfully");
            }, 100);

          } catch (dbErr: any) {
            clearInterval(interval);
            console.error("Firestore update error:", dbErr);
            setIsUploading(false);
            setStatusMessage(`Error saving database: ${dbErr.message || dbErr}`);
          }

        } catch (onloadErr: any) {
          console.error("Error drawing cropped image:", onloadErr);
          setIsUploading(false);
          setStatusMessage(`Draw error: ${onloadErr.message || onloadErr}`);
        }
      };

      img.onerror = (errEvent) => {
        console.error("Image loading error:", errEvent);
        setIsUploading(false);
        setStatusMessage("Error: Could not load selected image.");
      };

      img.src = selectedImageSrc || '';
    } catch (generalErr: any) {
      console.error("Unexpected error in apply crop:", generalErr);
      setIsUploading(false);
      setStatusMessage(`Error: ${generalErr.message || generalErr}`);
    }
  };

  // Branch selector dropdown
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const dailyTargets = rtData.dailyTargets;
  const [isSetTargetOpen, setIsSetTargetOpen] = useState(false);
  const [targetModalDate, setTargetModalDate] = useState(() => {
    const d = new Date();
    const tzoffset = d.getTimezoneOffset() * 60000;
    return (new Date(Date.now() - tzoffset)).toISOString().slice(0, 10);
  });
  const [targetModalAmount, setTargetModalAmount] = useState('80000');

  // Dialog overlays
  const [isAddSaleOpen, setIsAddSaleOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<Transaction | null>(null);
  const [isProfilePhotoModalOpen, setIsProfilePhotoModalOpen] = useState(false);
  const [isAddRepairOpen, setIsAddRepairOpen] = useState(false);
  const [isEditServiceMobileOpen, setIsEditServiceMobileOpen] = useState(false);
  const [editingServiceTxn, setEditingServiceTxn] = useState<Transaction | null>(null);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [newSaleDate, setNewSaleDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newRepairDate, setNewRepairDate] = useState(() => new Date().toISOString().split('T')[0]);

  const handleEditSale = (item: any) => {
    const origTxn = transactions.find((t) => t.id === item.id) || item.rawTxn;
    if (origTxn) {
      setEditingSale(origTxn);
      setIsAddSaleOpen(true);
    }
  };

  const handleDeleteSale = async (item: any) => {
    try {
      const saleId = item.id || item.orderId || item.rawTxn?.id;
      if (!saleId) return;

      const targetTxn = transactions.find((t) => t.id === saleId) || item.rawTxn || item;
      const nowIso = new Date().toISOString();

      // 1. STOCK REFILL LOGIC
      const productItemsToRestore: { productId: string; qty: number }[] = [];

      if (Array.isArray(targetTxn?.items) && targetTxn.items.length > 0) {
        targetTxn.items.forEach((it: any) => {
          if (!it.isService && it.category !== 'Service') {
            const pId = it.productId || it.id || it.sku;
            const qty = Number(it.quantity || it.qty || 1);
            if (pId) {
              productItemsToRestore.push({ productId: pId, qty });
            }
          }
        });
      } else if (targetTxn?.productId) {
        const pIds = String(targetTxn.productId).split(',').map(s => s.trim()).filter(Boolean);
        const qty = Number(targetTxn.quantity || 1);
        pIds.forEach(pId => {
          productItemsToRestore.push({ productId: pId, qty });
        });
      }

      for (const prodItem of productItemsToRestore) {
        try {
          const pId = prodItem.productId;
          const qtyToRefill = prodItem.qty;

          const matchedProd = products.find(p => p.id === pId || p.sku === pId || p.itemId === pId);
          let currentStock = Number(matchedProd?.stock ?? matchedProd?.quantity ?? 0);

          const prodDocRef = doc(db, 'products', pId);
          const prodSnap = await getDoc(prodDocRef);
          if (prodSnap.exists()) {
            currentStock = Number(prodSnap.data().stock ?? prodSnap.data().quantity ?? 0);
          }

          const newStock = currentStock + qtyToRefill;

          if (prodSnap.exists()) {
            await setDoc(prodDocRef, {
              stock: newStock,
              quantity: newStock,
              updatedAt: nowIso
            }, { merge: true });
          }

          setProducts((prev) =>
            prev.map((p) =>
              p.id === pId || p.sku === pId || p.itemId === pId
                ? { ...p, stock: newStock, quantity: newStock, updatedAt: nowIso }
                : p
            )
          );
        } catch (pErr) {
          console.warn(`Error refilling stock for product ${prodItem.productId}:`, pErr);
        }
      }

      // 2. COMPREHENSIVE SERVICE TICKET STATUS REVERSION LOGIC
      const serviceIdentifiers = new Set<string>();

      // A. From sale items
      if (Array.isArray(targetTxn?.items) && targetTxn.items.length > 0) {
        targetTxn.items.forEach((it: any) => {
          if (it.isService || it.serviceId || it.category === 'Service') {
            if (it.serviceId) serviceIdentifiers.add(String(it.serviceId));
            if (it.sku) serviceIdentifiers.add(String(it.sku));
            if (it.id) {
              serviceIdentifiers.add(String(it.id));
              serviceIdentifiers.add(String(it.id).replace(/^service-/i, ''));
            }
          }
        });
      }

      // B. From targetTxn serviceJobId field
      if (targetTxn?.serviceJobId) {
        String(targetTxn.serviceJobId).split(',').forEach(s => {
          const trimmed = s.trim();
          if (trimmed) serviceIdentifiers.add(trimmed);
        });
      }

      // C. From targetTxn model or description (e.g. "SRV261101 - Redmi Note 13")
      if (targetTxn?.model) {
        const srvMatches = targetTxn.model.match(/(?:SRV|JS|JOB|SR)\d+[A-Z0-9]*/gi);
        if (srvMatches) {
          srvMatches.forEach((m: string) => serviceIdentifiers.add(m.trim()));
        }
      }

      // D. Find matching service records in transactions list
      const matchedServiceTxns: Transaction[] = [];

      transactions.forEach(t => {
        const isService =
          t.category === 'Service' ||
          (t.category as string) === 'repair' ||
          Boolean((t as any).serviceJobId) ||
          String(t.id || '').toLowerCase().startsWith('srv') ||
          String(t.id || '').toLowerCase().startsWith('js') ||
          String(t.id || '').toLowerCase().startsWith('job');

        if (!isService) return;

        const tId = String(t.id || '').trim();
        const tSrvId = String((t as any).serviceJobId || '').trim();

        let isMatch = false;

        // Direct ID or SKU matches
        serviceIdentifiers.forEach(idKey => {
          const cleanKey = idKey.replace(/^service-/i, '').trim().toLowerCase();
          if (
            tId.toLowerCase() === cleanKey ||
            tSrvId.toLowerCase() === cleanKey ||
            tId.toLowerCase() === idKey.toLowerCase() ||
            tSrvId.toLowerCase() === idKey.toLowerCase()
          ) {
            isMatch = true;
          }
        });

        // Linked invoice ID matches
        const invMatch =
          t.saleInvoiceId &&
          (t.saleInvoiceId === saleId ||
           t.saleInvoiceId === targetTxn?.id ||
           t.saleInvoiceId === (targetTxn as any)?.invoiceNo ||
           t.saleInvoiceId === (targetTxn as any)?.orderId ||
           (item.orderId && t.saleInvoiceId === item.orderId));

        if (invMatch) {
          isMatch = true;
        }

        if (isMatch && !matchedServiceTxns.some(m => m.id === t.id)) {
          matchedServiceTxns.push(t);
        }
      });

      // If matchedServiceTxns is empty but we have raw IDs, build fallback records
      if (matchedServiceTxns.length === 0 && serviceIdentifiers.size > 0) {
        serviceIdentifiers.forEach(sId => {
          const clean = sId.replace(/^service-/i, '').trim();
          if (clean && !matchedServiceTxns.some(m => m.id === clean)) {
            matchedServiceTxns.push({ id: clean, serviceJobId: clean } as any);
          }
        });
      }

      for (const srv of matchedServiceTxns) {
        try {
          const docId = srv.id;
          const isFailed =
            srv.repairResult === 'Repair Failed' ||
            srv.repairResult === 'Returned Without Repair' ||
            String(srv.status || '').toLowerCase().includes('fail') ||
            Boolean(srv.returnedAt) ||
            Boolean(srv.returnReason);

          const targetStatus = isFailed ? 'Failed' : 'Ready';
          const targetRepairResult = isFailed ? 'Repair Failed' : 'Repaired Successfully';

          // Clean history by filtering out any terminal Delivered transitions
          const cleanHistory = Array.isArray(srv.statusHistory)
            ? srv.statusHistory.filter((h: any) => normalizeServiceStatus(h?.status) !== 'Delivered')
            : [];

          const revertPayload = {
            status: targetStatus,
            currentStatus: targetStatus,
            repairResult: targetRepairResult,
            saleInvoiceId: '',
            deliveredAt: '',
            deliveredBy: '',
            deliveredDate: '',
            deliveryDate: '',
            deliveredDateTime: '',
            returnedAt: '',
            returnedBy: '',
            returnedDate: '',
            returnReason: '',
            statusHistory: cleanHistory,
            paymentStatus: (srv.advance && srv.advance > 0) ? 'Partial' : 'Pending',
            statusUpdatedAt: nowIso,
            updatedAt: nowIso
          };

          // 1. Direct write with setDoc merge to transactions collection
          const srvDocRef = doc(db, 'transactions', docId);
          await setDoc(srvDocRef, revertPayload, { merge: true });

          // 2. Also mirror to service_jobs collection if used
          try {
            const jobsDocRef = doc(db, 'service_jobs', docId);
            await setDoc(jobsDocRef, revertPayload, { merge: true }).catch(() => {});
          } catch {}

          // 3. Queue offline sync for durability
          await saveTransactionWithOfflineQueue({ ...srv, ...revertPayload, id: docId }, 'transactions', 'update');

          // 4. Immediately update local React state
          setTransactions((prev) =>
            prev.map((t) => {
              if (
                t.id === docId ||
                (t as any).serviceJobId === docId ||
                t.id === (srv as any).serviceJobId ||
                (t.saleInvoiceId && (t.saleInvoiceId === saleId || t.saleInvoiceId === targetTxn?.id))
              ) {
                return {
                  ...t,
                  status: targetStatus,
                  currentStatus: targetStatus,
                  repairResult: targetRepairResult,
                  saleInvoiceId: undefined,
                  deliveredAt: undefined,
                  deliveredBy: undefined,
                  deliveredDate: undefined,
                  deliveryDate: undefined,
                  returnedAt: undefined,
                  returnedBy: undefined,
                  returnedDate: undefined,
                  returnReason: undefined,
                  statusHistory: cleanHistory,
                  paymentStatus: (t.advance && t.advance > 0) ? 'Partial' : 'Pending',
                  statusUpdatedAt: nowIso,
                  updatedAt: nowIso
                };
              }
              return t;
            })
          );
        } catch (sErr) {
          console.warn(`Error reverting service ticket ${srv.id}:`, sErr);
        }
      }

      // 3. DELETE SALE ENTRY DOCS (by actual Firestore _docId, id field, and any matching query docs)
      const candidateDocIds = Array.from(
        new Set(
          [
            (targetTxn as any)?._docId,
            (item.rawTxn as any)?._docId,
            targetTxn?.id,
            saleId,
            item.orderId,
          ]
            .map((v) => (v ? String(v).trim() : ''))
            .filter(Boolean)
        )
      );

      // Prevent IndexedDB offline queue from re-uploading this deleted sale
      await removeQueuedItemsByDocIds('transactions', candidateDocIds);
      await removeQueuedItemsByDocIds('sales', candidateDocIds);

      // Also locate any transactions docs whose Firestore doc ID differs from data.id
      const txnDocIdsToDelete = new Set<string>(candidateDocIds);
      const queryIds = Array.from(
        new Set([saleId, targetTxn?.id].map((v) => (v ? String(v).trim() : '')).filter(Boolean))
      );
      for (const qId of queryIds) {
        try {
          const matchSnap = await getDocs(
            query(collection(db, 'transactions'), where('id', '==', qId))
          );
          matchSnap.docs.forEach((d) => txnDocIdsToDelete.add(d.id));
        } catch (qErr) {
          console.warn('transactions query lookup during delete:', qErr);
        }
      }

      let deleteSucceeded = false;
      let lastDeleteErr: any = null;

      for (const docId of txnDocIdsToDelete) {
        const ref = doc(db, 'transactions', docId);
        try {
          await deleteDoc(ref);
          deleteSucceeded = true;
        } catch (delErr: any) {
          console.warn(`transactions delete failed for ${docId}:`, delErr);
          lastDeleteErr = delErr;
          // Fallback: mark as soft-deleted/Cancelled if hard delete was blocked
          try {
            await setDoc(
              ref,
              { isDeleted: true, status: 'Cancelled', deletedAt: nowIso, updatedAt: nowIso },
              { merge: true }
            );
            deleteSucceeded = true;
          } catch (softErr) {
            console.warn(`transactions soft-delete fallback failed for ${docId}:`, softErr);
          }
        }
      }

      // Clean up mirrored sales collection if present
      for (const docId of candidateDocIds) {
        try {
          await deleteDoc(doc(db, 'sales', docId));
        } catch (e2) {
          console.warn('sales delete warning:', e2);
        }
      }

      if (!deleteSucceeded && lastDeleteErr) {
        throw lastDeleteErr;
      }

      setTransactions((prev) =>
        prev.filter((t) => {
          const tid = String(t.id || '').trim();
          const tdoc = String((t as any)._docId || '').trim();
          return !txnDocIdsToDelete.has(tid) && !txnDocIdsToDelete.has(tdoc);
        })
      );

      setStatusMessage(`✓ Sale Invoice deleted. Stock refilled & Service status reset to Ready.`);
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err: any) {
      console.error('Error deleting sale:', err);
      setStatusMessage(`Error deleting sale: ${err.message || err}`);
      setTimeout(() => setStatusMessage(null), 4000);
    }
  };

  // Auto-reconcile orphaned Delivered/Returned service entries where the linked sale was deleted
  useEffect(() => {
    if (!transactions || transactions.length === 0) return;

    // Collect all valid existing sale IDs
    const existingSaleIds = new Set<string>();
    transactions.forEach((t) => {
      const isInvoice = t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD'));
      const isSale = t.type === 'sale' || t.isSale || isInvoice || t.category === 'Sales' || t.category === 'Accessories';
      if (isSale) {
        existingSaleIds.add(t.id);
        if ((t as any).invoiceNo) existingSaleIds.add((t as any).invoiceNo);
        if ((t as any).orderId) existingSaleIds.add((t as any).orderId);
      }
    });

    const orphanedDeliveredServices = transactions.filter((t) => {
      const isService =
        t.category === 'Service' ||
        (t.category as string) === 'repair' ||
        Boolean((t as any).serviceJobId) ||
        String(t.id || '').toLowerCase().startsWith('srv') ||
        String(t.id || '').toLowerCase().startsWith('js') ||
        String(t.id || '').toLowerCase().startsWith('job');

      if (!isService) return false;

      const norm = normalizeServiceStatus(t.status || t.currentStatus);
      if (norm !== 'Delivered' && norm !== 'Return') return false;

      // Condition: Has a saleInvoiceId recorded, but that sale invoice no longer exists in transactions!
      if (t.saleInvoiceId && !existingSaleIds.has(t.saleInvoiceId)) {
        return true;
      }

      return false;
    });

    if (orphanedDeliveredServices.length > 0) {
      const nowIso = new Date().toISOString();

      orphanedDeliveredServices.forEach(async (srv) => {
        const isFailed =
          srv.repairResult === 'Repair Failed' ||
          srv.repairResult === 'Returned Without Repair' ||
          String(srv.status || '').toLowerCase().includes('fail');

        const targetStatus = isFailed ? 'Failed' : 'Ready';
        const targetRepairResult = isFailed ? 'Repair Failed' : 'Repaired Successfully';

        const cleanHistory = Array.isArray(srv.statusHistory)
          ? srv.statusHistory.filter((h: any) => normalizeServiceStatus(h?.status) !== 'Delivered')
          : [];

        const patch = {
          status: targetStatus,
          currentStatus: targetStatus,
          repairResult: targetRepairResult,
          saleInvoiceId: '',
          deliveredAt: '',
          deliveredBy: '',
          deliveredDate: '',
          deliveryDate: '',
          deliveredDateTime: '',
          returnedAt: '',
          returnedBy: '',
          returnedDate: '',
          returnReason: '',
          statusHistory: cleanHistory,
          paymentStatus: (srv.advance && srv.advance > 0) ? 'Partial' : 'Pending',
          statusUpdatedAt: nowIso,
          updatedAt: nowIso
        };

        try {
          await setDoc(doc(db, 'transactions', srv.id), patch, { merge: true });
          await setDoc(doc(db, 'service_jobs', srv.id), patch, { merge: true }).catch(() => {});
        } catch (e) {
          console.warn('[AutoReconcile] Firestore sync error:', e);
        }

        setTransactions((prev) =>
          prev.map((item) =>
            item.id === srv.id
              ? {
                  ...item,
                  ...patch,
                  saleInvoiceId: undefined,
                  deliveredAt: undefined,
                  deliveredBy: undefined,
                  deliveredDate: undefined,
                  deliveryDate: undefined,
                  returnedAt: undefined,
                  returnedBy: undefined,
                  returnedDate: undefined,
                  returnReason: undefined,
                  statusHistory: cleanHistory,
                }
              : item
          )
        );
      });
    }
  }, [transactions]);

  const startEditingService = (txn: Transaction) => {
    setEditingServiceTxn(txn);
    setEditingServiceId(txn.id);
    setIsEditServiceMobileOpen(true);
  };

  useEffect(() => {
    if (editServiceTrigger) {
      startEditingService(editServiceTrigger);
      if (setEditServiceTrigger) {
        setEditServiceTrigger(null);
      }
    }
  }, [editServiceTrigger]);

  // Existing Pending Device state (Opening Entry)
  const [isPendingDeviceEnabled, setIsPendingDeviceEnabled] = useState(false);
  const [originalReceivedDate, setOriginalReceivedDate] = useState('');
  const [pendingReason, setPendingReason] = useState('');

  useEffect(() => {
    if (!isAddRepairOpen) return;
    
    let yymm = '';
    if (newRepairDate) {
      const parts = newRepairDate.split('-');
      if (parts.length === 3) {
        yymm = parts[0].slice(-2) + parts[1];
      }
    }
    if (!yymm) {
      const today = new Date();
      const yy = String(today.getFullYear()).slice(-2);
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      yymm = `${yy}${mm}`;
    }

    const prefix = `SRV${yymm}`;
    
    if (isPendingDeviceEnabled) {
      // Sequence calculation for Previous Pending / Opening Entries (suffix R)
      let maxSeq = 0;
      transactions.forEach(t => {
        const checkId = t.serviceJobId || t.id || '';
        const isR = checkId.endsWith('R') || checkId.endsWith('r') || t.isPendingEntry || t.entryType === 'Opening';
        if (!isR) return;
        const currRegex = new RegExp(`^(?:SRV|SR|SV|JS)?[\\-_]?(?:[A-Z])?${yymm}[\\-_]?(\\d+)`, 'i');
        const match = checkId.match(currRegex);
        if (match && match[1]) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxSeq) maxSeq = num;
        }
      });
      const seqNum = String(maxSeq + 1).padStart(2, '0');
      setAutoJobSheetNumber(`${prefix}${seqNum}R`);
    } else {
      // Sequence calculation for Normal Service entries
      let maxSeq = 0;
      transactions.forEach(t => {
        const checkId = t.serviceJobId || t.id || '';
        const isR = checkId.endsWith('R') || checkId.endsWith('r') || t.isPendingEntry || t.entryType === 'Opening';
        if (isR) return;
        const currRegex = new RegExp(`^(?:SRV|SR|SV|JS)?[\\-_]?(?:[A-Z])?${yymm}[\\-_]?(\\d+)`, 'i');
        const match = checkId.match(currRegex);
        if (match && match[1]) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxSeq) maxSeq = num;
        } else {
          const generalMatch = checkId.match(/^(?:SRV|SR|SV|JS)[\\-_]?0*(\\d+)$/i);
          if (generalMatch && generalMatch[1]) {
            const num = parseInt(generalMatch[1], 10);
            if (!isNaN(num) && num > maxSeq && num < 1000) maxSeq = num;
          }
        }
      });
      const seqNum = String(maxSeq + 1).padStart(2, '0');
      setAutoJobSheetNumber(`${prefix}${seqNum}`);
    }
  }, [isAddRepairOpen, selectedBranch, newRepairDate, transactions, currentUser, isPendingDeviceEnabled]);

  useEffect(() => {
    if (isAddRepairOpen && !editingServiceId && currentUser?.name) {
      setNewServiceTechnician(currentUser.name);
    }
  }, [isAddRepairOpen, editingServiceId, currentUser]);

  useEffect(() => {
    if (!isAddSaleOpen) return;
    
    const resolvedBranch = (selectedBranch === 'all' ? (currentUser?.branch === 'all' ? 'main_branch' : currentUser?.branch) : selectedBranch) || 'main_branch';
    const branchChar = resolvedBranch === 'main_branch' ? 'K' : 'V';
    
    let yymm = '';
    if (newSaleDate) {
      const parts = newSaleDate.split('-');
      if (parts.length === 3) {
        yymm = parts[0].slice(-2) + parts[1];
      }
    }
    if (!yymm) {
      const today = new Date();
      const yy = String(today.getFullYear()).slice(-2);
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      yymm = `${yy}${mm}`;
    }

    const invoicePrefix = `IN${branchChar}${yymm}`;
    
    const matchingSales = transactions.filter(t => t.id && t.id.startsWith(invoicePrefix));
    let maxSeq = 0;
    matchingSales.forEach(t => {
      const seqStr = t.id.substring(invoicePrefix.length);
      const seqVal = parseInt(seqStr, 10);
      if (!isNaN(seqVal) && seqVal > maxSeq) {
        maxSeq = seqVal;
      }
    });
    const seqNum = String(maxSeq + 1).padStart(2, '0');
    setAutoInvoiceNumber(`${invoicePrefix}${seqNum}`);
  }, [isAddSaleOpen, selectedBranch, newSaleDate, transactions, currentUser]);
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [isPrintBillOpen, setIsPrintBillOpen] = useState(false);
  const [isSearchOverlayOpen, setIsSearchOverlayOpen] = useState(false);
  const [openCreateNeedOnTab, setOpenCreateNeedOnTab] = useState(false);
  const [customerInitialMode, setCustomerInitialMode] = useState<'existing' | 'new'>('existing');
  const [isAttendanceLogsOpen, setIsAttendanceLogsOpen] = useState(false);
  const [isStaffPerformanceOpen, setIsStaffPerformanceOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [selectedPerformanceStaffId, setSelectedPerformanceStaffId] = useState<string | null>(null);
  const [isUserPerformancePopupOpen, setIsUserPerformancePopupOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isResettingData, setIsResettingData] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [isExitAppModalOpen, setIsExitAppModalOpen] = useState(false);

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
  } | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [serviceSearchQuery, setServiceSearchQuery] = useState('');
  const [stockSearchQuery, setStockSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'All' | 'Sales' | 'Service' | 'Accessories'>('All');
  
  // Custom states for Print Bill / Search Actions
  const [billSearchId, setBillSearchId] = useState('');
  const [billSearchResult, setBillSearchResult] = useState<Transaction | null>(null);
  const [imeiSearchQuery, setImeiSearchQuery] = useState('');

  // Add Sale Form state
  const [newSaleModel, setNewSaleModel] = useState('');
  const [newSaleCategory, setNewSaleCategory] = useState<'Sales' | 'Accessories'>('Sales');
  const [newSalePrice, setNewSalePrice] = useState('');
  const [newSaleName, setNewSaleName] = useState('');
  const [newSaleMobile, setNewSaleMobile] = useState('');
  const [newSalePayment, setNewSalePayment] = useState<'Cash' | 'UPI' | 'Card'>('UPI');
  const [newSaleBrand, setNewSaleBrand] = useState('');
  const [newSaleQuantity, setNewSaleQuantity] = useState(1);
  const [newSaleDiscount, setNewSaleDiscount] = useState('');
  const [newSaleGstPercent, setNewSaleGstPercent] = useState(0);
  const [newSaleHasWarranty, setNewSaleHasWarranty] = useState(false);
  const [newSaleWarrantyDuration, setNewSaleWarrantyDuration] = useState('1 Month');
  const [newSalePaidAmount, setNewSalePaidAmount] = useState('');
  const [newSaleSearchProduct, setNewSaleSearchProduct] = useState('');
  const [newSaleProductId, setNewSaleProductId] = useState('');
  const [newSaleAddress, setNewSaleAddress] = useState('');
  const [newSaleEmail, setNewSaleEmail] = useState('');
  
  // Toggles for Customer Info (On / Off for Name, Mobile, Address)
  const [isSaleNameEnabled, setIsSaleNameEnabled] = useState(true);
  const [isSaleMobileEnabled, setIsSaleMobileEnabled] = useState(true);
  const [isSaleAddressEnabled, setIsSaleAddressEnabled] = useState(true);

  const [isRepairNameEnabled, setIsRepairNameEnabled] = useState(true);
  const [isRepairMobileEnabled, setIsRepairMobileEnabled] = useState(true);
  const [isRepairAddressEnabled, setIsRepairAddressEnabled] = useState(true);

  const [newSaleImei, setNewSaleImei] = useState('');
  const [newSaleTxnId, setNewSaleTxnId] = useState('');
  const [isQrSelectedState, setIsQrSelectedState] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [sellingServiceJobId, setSellingServiceJobId] = useState<string | null>(null);
  const [sellingServiceJobAdvance, setSellingServiceJobAdvance] = useState<number>(0);
  const [newSaleItems, setNewSaleItems] = useState<any[]>([]);

  const handleAddSaleItem = () => {
    if (!newSaleModel.trim() || !newSalePrice) {
      setStatusMessage("Error: Please select a product and fill price.");
      setTimeout(() => setStatusMessage(null), 3000);
      return;
    }
    const unitPrice = Number(newSalePrice) || 0;
    const qty = Number(newSaleQuantity) || 1;
    const disc = Number(newSaleDiscount) || 0;
    const gstPercent = Number(newSaleGstPercent) || 0;

    // Check if the exact same product is already in the list to increase its quantity
    const existingIndex = newSaleItems.findIndex(item => item.model.toLowerCase() === newSaleModel.toLowerCase());

    if (existingIndex > -1) {
      const updated = [...newSaleItems];
      updated[existingIndex].quantity += qty;
      updated[existingIndex].discount = (updated[existingIndex].discount || 0) + disc;
      if (newSaleImei.trim() && !updated[existingIndex].imei?.includes(newSaleImei.trim())) {
        updated[existingIndex].imei = updated[existingIndex].imei 
          ? `${updated[existingIndex].imei}, ${newSaleImei.trim()}` 
          : newSaleImei.trim();
      }
      // Recalculate item price
      const base = updated[existingIndex].quantity * updated[existingIndex].originalPrice;
      const rowDisc = updated[existingIndex].discount;
      const discounted = Math.max(0, base - rowDisc);
      const gstAmt = discounted * (updated[existingIndex].gstPercent / 100);
      updated[existingIndex].price = discounted + gstAmt;

      setNewSaleItems(updated);
      setStatusMessage(`Increased quantity of "${newSaleModel}" in cart.`);
    } else {
      const base = qty * unitPrice;
      const discounted = Math.max(0, base - disc);
      const gstAmt = discounted * (gstPercent / 100);
      const totalPrice = discounted + gstAmt;

      const newItem = {
        productId: newSaleProductId || '',
        brand: newSaleBrand || 'Generic',
        model: newSaleModel,
        category: newSaleCategory,
        originalPrice: unitPrice,
        quantity: qty,
        discount: disc,
        gstPercent: gstPercent,
        price: totalPrice,
        imei: newSaleImei.trim(),
      };

      setNewSaleItems([...newSaleItems, newItem]);
      setStatusMessage(`Added "${newSaleModel}" to cart.`);
    }

    // Clear product details, keeping customer details
    setNewSaleModel('');
    setNewSaleBrand('');
    setNewSalePrice('');
    setNewSaleQuantity(1);
    setNewSaleDiscount('');
    setNewSaleImei('');
    setNewSaleProductId('');
    setNewSaleSearchProduct('');
    setSellingServiceJobId(null);

    setTimeout(() => setStatusMessage(null), 3000);
  };

  // Customers Page State
  const [customersList, setCustomersList] = useState<any[]>([]);

  // Returns & Exchange State (synced from centralized RealtimeDataContext)
  const returnsList = useMemo<ReturnRecord[]>(() => {
    const isAdmin = currentUser?.role === 'admin';
    const normUserBranch = normalizeCanonicalBranch(currentUser?.branch);
    const normSelBranch = normalizeCanonicalBranch(selectedBranch);
    return rtData.returnsList.filter((r) => {
      const rb = normalizeCanonicalBranch(r.branch);
      if (!isAdmin) return rb === normUserBranch;
      if (normSelBranch !== 'all') return rb === normSelBranch;
      return true;
    });
  }, [rtData.returnsList, currentUser?.role, currentUser?.branch, selectedBranch]);
  const [salesReturnInvoice, setSalesReturnInvoice] = useState<Transaction | null>(null);
  const [exchangePrefill, setExchangePrefill] = useState<{ credit: number; invoiceNo: string; name: string; mobile: string } | null>(null);

  // Add Sale Autocomplete Suggestions States
  const [saleNameSuggestions, setSaleNameSuggestions] = useState<any[]>([]);
  const [saleMobileSuggestions, setSaleMobileSuggestions] = useState<any[]>([]);
  const [showSaleNameSuggestions, setShowSaleNameSuggestions] = useState(false);
  const [showSaleMobileSuggestions, setShowSaleMobileSuggestions] = useState(false);
  const [selectedSaleCustomerHistory, setSelectedSaleCustomerHistory] = useState<any | null>(null);

  // Debounce Name search for Add Sale Form
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (!newSaleName.trim()) {
        setSaleNameSuggestions([]);
        return;
      }
      const filtered = customersList.filter((c: any) => 
        c.name?.toLowerCase().includes(newSaleName.toLowerCase()) || 
        c.phone?.includes(newSaleName) ||
        (c.id && c.id.toLowerCase().includes(newSaleName.toLowerCase()))
      ).slice(0, 5);
      setSaleNameSuggestions(filtered);
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [newSaleName, customersList]);

  // Debounce Mobile search for Add Sale Form
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (!newSaleMobile.trim()) {
        setSaleMobileSuggestions([]);
        return;
      }
      const filtered = customersList.filter((c: any) => 
        c.phone?.includes(newSaleMobile) ||
        c.name?.toLowerCase().includes(newSaleMobile.toLowerCase())
      ).slice(0, 5);
      setSaleMobileSuggestions(filtered);
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [newSaleMobile, customersList]);

  const handleSelectCustomerForSale = (customer: any) => {
    setNewSaleName(customer.name || customer.customerName || '');
    setNewSaleMobile(customer.phone || customer.mobileNumber || '');
    setNewSaleAddress(customer.address || '');
    setNewSaleEmail(customer.email || '');
    
    // Clear suggestions
    setSaleNameSuggestions([]);
    setSaleMobileSuggestions([]);
    setShowSaleNameSuggestions(false);
    setShowSaleMobileSuggestions(false);

    // Set active customer history preview
    setSelectedSaleCustomerHistory(customer);
  };

  // Auto-calculate paid amount on new sale page
  useEffect(() => {
    if (newSaleItems && newSaleItems.length > 0) {
      const totalAmt = newSaleItems.reduce((sum, item) => sum + item.price, 0);
      setNewSalePaidAmount(Math.round(totalAmt).toString());
    } else {
      const base = newSaleQuantity * (Number(newSalePrice) || 0);
      const disc = Number(newSaleDiscount) || 0;
      const discounted = Math.max(0, base - disc);
      const gstAmt = discounted * (newSaleGstPercent / 100);
      const totalAmt = Math.round((discounted + gstAmt) * 100) / 100;
      if (totalAmt > 0) {
        setNewSalePaidAmount(totalAmt.toString());
      } else {
        setNewSalePaidAmount('');
      }
    }
  }, [newSaleQuantity, newSalePrice, newSaleDiscount, newSaleGstPercent, newSaleItems]);

  // Customers synced from centralized RealtimeDataContext
  useEffect(() => {
    const isAdmin = currentUser?.role === 'admin';
    const normUserBranch = normalizeCanonicalBranch(currentUser?.branch);
    const normSelBranch = normalizeCanonicalBranch(selectedBranch);
    const filtered = rtData.customers.filter((c) => {
      const cb = normalizeCanonicalBranch(c.branch);
      if (!isAdmin) return cb === normUserBranch;
      if (normSelBranch !== 'all') return cb === normSelBranch;
      return true;
    });
    setCustomersList(filtered);
  }, [rtData.customers, currentUser?.role, currentUser?.branch, selectedBranch]);



  // Secret Admin Factory Reset Handler (Firestore data deletion permanently disabled for data safety)
  const handleSecretSystemReset = async () => {
    if (resetConfirmText.trim().toUpperCase() !== 'RESET') return;
    setIsResettingData(true);
    try {
      setStatusMessage("Firestore data deletion is disabled for production data safety.");
      setIsResetModalOpen(false);
      setResetConfirmText('');
    } finally {
      setIsResettingData(false);
    }
  };

  // Add Repair Form state
  const [newRepairModel, setNewRepairModel] = useState('');
  const [newRepairIssue, setNewRepairIssue] = useState('');
  const [newRepairPrice, setNewRepairPrice] = useState('');
  const [newRepairName, setNewRepairName] = useState('');
  const [newRepairMobile, setNewRepairMobile] = useState('');
  const [newRepairPayment, setNewRepairPayment] = useState<'Cash' | 'UPI' | 'Card'>('Cash');
  const [newRepairStatus, setNewRepairStatus] = useState<'Pending' | 'Ready' | 'Delivered'>('Pending');

  // High fidelity New Service Form state (matching uploaded mockup image)
  const [newServiceBrand, setNewServiceBrand] = useState<string>('');
  const [newServiceImei, setNewServiceImei] = useState<string>('');
  const [newServiceType, setNewServiceType] = useState<string>('');
  const [newServicePriority, setNewServicePriority] = useState<string>('');
  const [newServiceAdvance, setNewServiceAdvance] = useState<string>('');
  const [newServiceRemarks, setNewServiceRemarks] = useState<string>('');

  const [newServiceEmail, setNewServiceEmail] = useState('');
  const [newServiceAddress, setNewServiceAddress] = useState('');
  const [newServiceColor, setNewServiceColor] = useState('');
  const [newServiceImei2, setNewServiceImei2] = useState('');
  const [newServiceImeiNotAvailable, setNewServiceImeiNotAvailable] = useState(false);
  const [newServiceImeiReason, setNewServiceImeiReason] = useState<'Display Damage' | 'Phone Dead' | 'Customer Doesn\'t Know' | 'To Be Updated Later' | ''>('');
  const [newServiceImeiRemarks, setNewServiceImeiRemarks] = useState('');
  const [newServicePasswordPattern, setNewServicePasswordPattern] = useState('');
  const [newServiceLockType, setNewServiceLockType] = useState<'password' | 'pattern'>('password');
  const [newServiceWarranty, setNewServiceWarranty] = useState<string>('No Warranty');

  const activeCustomerId = useMemo(() => {
    if (!newRepairMobile) return 'Auto Generate';
    const existing = customersList.find((c: any) => c.phone?.trim() === newRepairMobile.trim());
    if (existing) return existing.id;
    
    const resolvedBranch = (selectedBranch === 'all' ? (currentUser?.branch === 'all' ? 'main_branch' : currentUser?.branch) : selectedBranch) || 'main_branch';
    const branchChar = resolvedBranch === 'main_branch' ? 'K' : 'V';
    const cusPrefix = `CUS${branchChar}`;
    const matchingCustomers = customersList.filter((c: any) => c.id && c.id.startsWith(cusPrefix));
    let maxSeq = 0;
    matchingCustomers.forEach((c: any) => {
      const seqStr = c.id.substring(cusPrefix.length);
      const seqVal = parseInt(seqStr, 10);
      if (!isNaN(seqVal) && seqVal > maxSeq) {
        maxSeq = seqVal;
      }
    });
    const seqNum = String(maxSeq + 1).padStart(3, '0');
    return `${cusPrefix}${seqNum}`;
  }, [newRepairMobile, customersList, selectedBranch, currentUser]);
  const [newServiceSimReceived, setNewServiceSimReceived] = useState<'Yes' | 'No'>('No');
  const [newServiceMemoryCardReceived, setNewServiceMemoryCardReceived] = useState<'Yes' | 'No'>('No');
  
  // Accessories Received
  const [newServiceAccessories, setNewServiceAccessories] = useState<Record<string, 'Yes' | 'No'>>({
    'Charger': 'No',
    'USB Cable': 'No',
    'Earphone': 'No',
    'SIM Tray Pin': 'No',
    'Back Cover': 'No',
    'Bill / Invoice': 'No',
  });
  const [newServiceAccessoriesOthers, setNewServiceAccessoriesOthers] = useState('');

  // Physical Condition
  const [newServicePhysical, setNewServicePhysical] = useState<Record<string, 'Good' | 'Damaged'>>({
    Display: 'Good',
    Touch: 'Good',
    BackPanel: 'Good',
    Camera: 'Good',
    Speaker: 'Good',
    Mic: 'Good',
    Buttons: 'Good',
    ChargingPort: 'Good',
  });

  // Payment & Service Status
  const [newServicePaymentStatus, setNewServicePaymentStatus] = useState<'Pending' | 'Partial' | 'Paid'>('Pending');
  const [newServiceStatus, setNewServiceStatus] = useState<string>('Pending Inspection');

  // Additional Info
  const [newServiceExpectedDelivery, setNewServiceExpectedDelivery] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2); // 2 days from today
    return d.toISOString().split('T')[0];
  });
  const [newServiceTechnician, setNewServiceTechnician] = useState('Auto Assign');

  // Confirmation
  const [newServiceDeviceInGoodCondition, setNewServiceDeviceInGoodCondition] = useState<'Yes' | 'No'>('Yes');
  const [newServiceCustomerSignature, setNewServiceCustomerSignature] = useState('');
  const [newServiceTechnicianSignature, setNewServiceTechnicianSignature] = useState('');
  const [newServiceFrontImage, setNewServiceFrontImage] = useState<string>('');
  const [newServiceBackImage, setNewServiceBackImage] = useState<string>('');
  const [newServiceDamageImage, setNewServiceDamageImage] = useState<string>('');
  const [autoJobSheetNumber, setAutoJobSheetNumber] = useState<string>('');
  const [autoInvoiceNumber, setAutoInvoiceNumber] = useState<string>('');
  const [showSignatureModal, setShowSignatureModal] = useState<boolean>(false);

  // Collapsible sections
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    customer: true,
    device: true,
    problem: true,
    accessories: false,
    physical: false,
    payment: false,
    additional: false,
    confirmation: true
  });

  // Add Product Form state
  const [newProdName, setNewProdName] = useState('');
  const [newProdCategory, setNewProdCategory] = useState<'Mobile Phones' | 'Accessories' | 'Parts & Tools' | 'Others'>('Accessories');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdStock, setNewProdStock] = useState('25');

  // High fidelity New Stock Form state (matching uploaded mockup image)
  const [newStockCategory, setNewStockCategory] = useState<string>('');
  const [newStockBrand, setNewStockBrand] = useState<string>('');
  const [newStockName, setNewStockName] = useState<string>('');
  const [newStockItemId, setNewStockItemId] = useState<string>('STK26062025001');
  const [newStockBranch, setNewStockBranch] = useState<'main_branch' | 'branch_2'>('main_branch');
  const [products, setProducts] = useState<any[]>([]);
  const [newStockBarcode, setNewStockBarcode] = useState<string>('');
  const [newStockPurchasePrice, setNewStockPurchasePrice] = useState<string>('');
  const [newStockSalePrice, setNewStockSalePrice] = useState<string>('');
  const [newStockQuantity, setNewStockQuantity] = useState<string>('');
  const [newStockUnit, setNewStockUnit] = useState<string>('');
  const [newStockSupplier, setNewStockSupplier] = useState<string>('');
  const [newStockPurchaseDate, setNewStockPurchaseDate] = useState<string>('2025-06-26');
  const [newStockWarranty, setNewStockWarranty] = useState<string>('0');
  const [newStockLocation, setNewStockLocation] = useState<string>('');
  const [newStockNotes, setNewStockNotes] = useState<string>('');
  const [newStockImage, setNewStockImage] = useState<string | null>(null);
  const [stockActiveCategory, setStockActiveCategory] = useState<string>('All');

  // Selected product state for Product Details and Editing
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [isEditProductOpen, setIsEditProductOpen] = useState(false);
  
  // Edit Product Form state
  const [editProductCategory, setEditProductCategory] = useState('');
  const [editProductSubCategory, setEditProductSubCategory] = useState('');
  const [editProductBrand, setEditProductBrand] = useState('');
  const [editProductName, setEditProductName] = useState('');
  const [editProductPurchasePrice, setEditProductPurchasePrice] = useState('');
  const [editProductSalePrice, setEditProductSalePrice] = useState('');
  const [editProductQuantity, setEditProductQuantity] = useState('');
  const [editProductSupplier, setEditProductSupplier] = useState('');
  const [editProductBarcode, setEditProductBarcode] = useState('');
  const [editProductNotes, setEditProductNotes] = useState('');
  const [editProductImage, setEditProductImage] = useState<string | null>(null);
  const [editProductImageFile, setEditProductImageFile] = useState<File | null>(null);
  
  // Image Uploading indicators
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadProgress, setImageUploadProgress] = useState(0);

  // New Stock Form File state for upload
  const [newStockImageFile, setNewStockImageFile] = useState<File | null>(null);

  // Navigation History Stack & Safe Mobile Back Navigation
  const navHistoryRef = useRef<string[]>(['home']);
  const isNavigatingBackRef = useRef(false);

  // Sync navHistory whenever activeTab changes
  useEffect(() => {
    if (isNavigatingBackRef.current) {
      isNavigatingBackRef.current = false;
      return;
    }
    const stack = navHistoryRef.current;
    if (stack[stack.length - 1] !== activeTab) {
      stack.push(activeTab);
      try {
        window.history.pushState({ app: 'a1_mobiles', tab: activeTab, depth: stack.length }, '');
      } catch (e) {}
    }
  }, [activeTab]);

  const navigateBack = () => {
    // 1. If Exit App modal is open, close it
    if (isExitAppModalOpen) {
      setIsExitAppModalOpen(false);
      return;
    }

    // 2. Check all modal/drawer/overlay/sub-dialog states and close them first
    if (isSideDrawerOpen) {
      setIsSideDrawerOpen(false);
      return;
    }
    if (isAddSaleOpen) {
      setIsAddSaleOpen(false);
      setEditingSale(null);
      return;
    }
    if (isAddRepairOpen) {
      setIsAddRepairOpen(false);
      return;
    }
    if (isEditServiceMobileOpen) {
      setIsEditServiceMobileOpen(false);
      return;
    }
    if (isEditProductOpen) {
      setIsEditProductOpen(false);
      return;
    }
    if (selectedProduct) {
      setSelectedProduct(null);
      return;
    }
    if (isAddProductOpen) {
      setIsAddProductOpen(false);
      return;
    }
    if (isSearchOverlayOpen) {
      setIsSearchOverlayOpen(false);
      return;
    }
    if (isAttendanceLogsOpen) {
      setIsAttendanceLogsOpen(false);
      return;
    }
    if (isLeaderboardOpen) {
      setIsLeaderboardOpen(false);
      return;
    }
    if (isStaffPerformanceOpen) {
      setIsStaffPerformanceOpen(false);
      return;
    }
    if (isUserPerformancePopupOpen) {
      setIsUserPerformancePopupOpen(false);
      return;
    }
    if (isResetModalOpen) {
      setIsResetModalOpen(false);
      return;
    }
    if (showNextDayCorrectionModal) {
      setShowNextDayCorrectionModal(false);
      return;
    }
    if (isReturnModalOpen && onCloseReturnModal) {
      onCloseReturnModal();
      return;
    }
    if (isReceiptOpen && setShowReceipt) {
      setShowReceipt(null);
      return;
    }
    if (isJobSheetOpen && setShowJobSheet) {
      setShowJobSheet(null);
      return;
    }
    if (isProfilePhotoModalOpen) {
      setIsProfilePhotoModalOpen(false);
      return;
    }
    if (isNotificationSettingsOpen) {
      setIsNotificationSettingsOpen(false);
      return;
    }
    if (isAttendanceHistoryOpen) {
      setIsAttendanceHistoryOpen(false);
      return;
    }
    if (isLeaveRequestsOpen) {
      setIsLeaveRequestsOpen(false);
      return;
    }
    if (isHelpSupportOpen) {
      setIsHelpSupportOpen(false);
      return;
    }
    if (isPrivacyPolicyOpen) {
      setIsPrivacyPolicyOpen(false);
      return;
    }
    if (isTermsConditionsOpen) {
      setIsTermsConditionsOpen(false);
      return;
    }
    if (isAppInfoOpen) {
      setIsAppInfoOpen(false);
      return;
    }
    if (isEditProfileOpen) {
      setIsEditProfileOpen(false);
      return;
    }
    if (isChangePasswordOpen) {
      setIsChangePasswordOpen(false);
      return;
    }
    if (confirmModal) {
      setConfirmModal(null);
      return;
    }
    if (salesReturnInvoice) {
      setSalesReturnInvoice(null);
      return;
    }

    // 3. Page Stack Navigation: Pop current page and return to previous page
    const stack = navHistoryRef.current;
    if (stack.length > 1) {
      stack.pop(); // Pop current page
      const previousTab = stack[stack.length - 1] || 'home';
      isNavigatingBackRef.current = true;
      setActiveTab(previousTab as any);
      return;
    }

    // 4. If already on 'home' at root, trigger Exit App confirmation modal
    if (activeTab !== 'home') {
      isNavigatingBackRef.current = true;
      setActiveTab('home');
      return;
    }

    setIsExitAppModalOpen(true);
  };

  const navigateBackRef = useRef(navigateBack);
  navigateBackRef.current = navigateBack;

  // Handle mobile swipe back / browser back button popstate & Capacitor hardware back
  useEffect(() => {
    try {
      window.history.pushState({ app: 'a1_mobiles', root: true }, '');
    } catch (e) {}

    const handlePopState = () => {
      // Re-push immediately so that the history never empties / closes the browser tab
      try {
        window.history.pushState({ app: 'a1_mobiles', tab: activeTab, timestamp: Date.now() }, '');
      } catch (err) {}
      navigateBackRef.current();
    };

    window.addEventListener('popstate', handlePopState);

    // Support Capacitor hardware back button on Android
    let capBackHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('backButton', () => {
        navigateBackRef.current();
      })
        .then((handle) => {
          capBackHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('popstate', handlePopState);
      capBackHandle?.remove().catch(() => {});
    };
  }, [activeTab]);

  const startEditingProduct = (product: any) => {
    const classified = classifyStockProduct(product);
    const resolvedMain = classified.mainCategory === 'Other' ? 'Mobiles' : classified.mainCategory;
    const subs = getSubCategoriesForMain(resolvedMain);
    const resolvedSub = subs.some((s) => s.id === classified.subCategory)
      ? classified.subCategory
      : subs[0]?.id || '';
    setEditProductCategory(resolvedMain);
    setEditProductSubCategory(resolvedSub);
    setEditProductBrand(product.brand || '');
    setEditProductName(product.name || '');
    setEditProductPurchasePrice(String(product.purchasePrice || product.price || ''));
    setEditProductSalePrice(String(product.price || ''));
    setEditProductQuantity(String(product.stock || ''));
    setEditProductSupplier(product.supplier || '');
    setEditProductBarcode(product.barcode || '');
    setEditProductNotes(product.notes || '');
    setEditProductImage(product.imageUrl || product.image || null);
    setEditProductImageFile(null);
    setIsEditProductOpen(true);
  };

  // Dynamic real-time date clock states
  const [currentTime, setCurrentTime] = useState('09:41 AM');
  const [currentDateString, setCurrentDateString] = useState('Friday, 26 June 2026');

  // Attendance Log State variables
  const [attendanceStatus, setAttendanceStatus] = useState<'not-checked-in' | 'checked-out' | 'checked-in' | 'leave'>('not-checked-in');
  const [checkInTime, setCheckInTime] = useState<string | null>(null);
  const [checkOutTime, setCheckOutTime] = useState<string | null>(null);
  const [checkInTimestamp, setCheckInTimestamp] = useState<number | null>(null);
  const [elapsedMinutes, setElapsedMinutes] = useState<number>(0);
  const [totalWorkedMinutes, setTotalWorkedMinutes] = useState<number>(0);
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);

  // Search and month filter states for Attendance
  const [attendanceSearchQuery, setAttendanceSearchQuery] = useState('');
  const [selectedAttendanceMonth, setSelectedAttendanceMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [todayDateStr, setTodayDateStr] = useState(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  });

  // Keep todayDateStr synchronized across midnight rollover or background tab resume
  useEffect(() => {
    const syncToday = () => {
      const d = new Date();
      const currentYMD = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      setTodayDateStr((prev) => (prev !== currentYMD ? currentYMD : prev));
    };
    const intervalId = window.setInterval(syncToday, 30000);
    window.addEventListener('visibilitychange', syncToday);
    window.addEventListener('focus', syncToday);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('visibilitychange', syncToday);
      window.removeEventListener('focus', syncToday);
    };
  }, []);

  // Helper to resolve current user's best attendance record for a given YYYY-MM-DD date
  const findUserAttendanceForDate = useCallback(
    (sourceList: any[], targetDateStr: string) => {
      if (!currentUser || !sourceList || sourceList.length === 0) return undefined;

      const userTokens = Array.from(
        new Set([
          (currentUser.staffId || '').toUpperCase().trim(),
          (currentUser.id || '').toUpperCase().trim(),
          (((currentUser as any).uid) || '').toUpperCase().trim(),
          (currentUser.email ? currentUser.email.split('@')[0] : '').toUpperCase().trim(),
          (currentUser.mobile || '').trim(),
          (currentUser.name || '').toUpperCase().trim(),
        ])
      ).filter(Boolean);

      const matches = sourceList.filter((r) => {
        const recId = (r.id || '').toUpperCase().trim();
        const docIdKey = (r._docId || '').toUpperCase().trim();
        const empIdSaved = (r.employeeId || '').toUpperCase().trim();
        const staffIdSaved = (r.staffId || '').toUpperCase().trim();
        const userIdSaved = (r.userId || '').toUpperCase().trim();
        const empNameSaved = (r.employeeName || '').toUpperCase().trim();

        const matchesUser = userTokens.some(
          (tok) =>
            tok &&
            (recId.startsWith(`${tok}_`) ||
              docIdKey.startsWith(`${tok}_`) ||
              empIdSaved === tok ||
              staffIdSaved === tok ||
              userIdSaved === tok ||
              (tok.length > 2 && empNameSaved === tok))
        );

        const tsYMD =
          typeof r.checkInTimestamp === 'number' && r.checkInTimestamp > 0
            ? new Date(r.checkInTimestamp).toLocaleDateString('en-CA')
            : '';
        const isDateMatch = r.date === targetDateStr || tsYMD === targetDateStr;

        return matchesUser && isDateMatch;
      });

      if (matches.length === 0) return undefined;
      if (matches.length === 1) return matches[0];

      // Prioritize real check-in / check-out records over auto-absent placeholders if duplicates exist
      const scoreRecord = (r: any): number => {
        const hasIn = isValidPunchTime(r.checkIn || r.checkInTime || r.inTime);
        const hasOut = isValidPunchTime(r.checkOut || r.checkOutTime || r.outTime);
        if (hasIn && hasOut) return 4;
        if (hasIn) return 3;
        if (r.status === 'Leave') return 2;
        if (r.status === 'Absent' || r.isAbsent === true) return 0;
        return 1;
      };

      return [...matches].sort((a, b) => scoreRecord(b) - scoreRecord(a))[0];
    },
    [currentUser]
  );

  // Attendance records synced from centralized RealtimeDataContext
  useEffect(() => {
    if (!currentUser) {
      setAttendanceRecords([]);
      return;
    }
    const isAdmin = currentUser.role === 'admin';
    const normSelBranch = normalizeCanonicalBranch(selectedBranch);
    let records = rtData.attendanceRecords;
    if (isAdmin && normSelBranch !== 'all') {
      records = records.filter((r) => normalizeCanonicalBranch(r.branch) === normSelBranch);
    }
    const limitVal = isAttendanceLogsOpen ? 100 : 50;
    setAttendanceRecords(records.slice(0, limitVal));
  }, [rtData.attendanceRecords, isAttendanceLogsOpen, currentUser, selectedBranch]);

  // Real-time synchronization of today's attendance state from Firestore records
  useEffect(() => {
    if (!currentUser) return;

    // Look up from full rtData.attendanceRecords so branch switches or list slicing never hide self-attendance
    const sourcePool = rtData.attendanceRecords.length > 0 ? rtData.attendanceRecords : attendanceRecords;
    const todayRecord = findUserAttendanceForDate(sourcePool, todayDateStr);

    if (todayRecord) {
      if (todayRecord.status === 'Leave' || todayRecord.isLeave === true) {
        setAttendanceStatus('leave');
        setCheckInTime(null);
        setCheckOutTime(null);
        setCheckInTimestamp(null);
        setTotalWorkedMinutes(0);
      } else if (todayRecord.status === 'Absent' || todayRecord.isAbsent === true) {
        setAttendanceStatus('absent' as any);
        setCheckInTime(null);
        setCheckOutTime(null);
        setCheckInTimestamp(null);
        setTotalWorkedMinutes(0);
      } else {
        const rawCheckIn = todayRecord.checkIn || todayRecord.checkInTime || todayRecord.inTime || null;
        let finalCheckIn: string | null = null;
        if (isValidPunchTime(rawCheckIn)) {
          finalCheckIn = rawCheckIn.trim();
        } else if (typeof todayRecord.checkInTimestamp === 'number' && todayRecord.checkInTimestamp > 0) {
          finalCheckIn = new Date(todayRecord.checkInTimestamp).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          });
        }

        const rawCheckOut = todayRecord.checkOut ?? todayRecord.checkOutTime ?? todayRecord.outTime ?? null;
        let finalCheckOut: string | null = null;
        if (isValidPunchTime(rawCheckOut)) {
          finalCheckOut = rawCheckOut.trim();
        } else if (
          typeof todayRecord.checkOutTimestamp === 'number' &&
          todayRecord.checkOutTimestamp > 0 &&
          rawCheckOut !== 'N/A' &&
          rawCheckOut !== 'Missing'
        ) {
          finalCheckOut = new Date(todayRecord.checkOutTimestamp).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          });
        }

        const hasCheckOut = Boolean(finalCheckOut);
        setAttendanceStatus(hasCheckOut ? 'checked-out' : finalCheckIn ? 'checked-in' : 'not-checked-in');
        setCheckInTime(finalCheckIn);
        setCheckOutTime(finalCheckOut);
        setCheckInTimestamp(todayRecord.checkInTimestamp || null);
        const calculatedWorkedMins = calculateRecordDuration(todayRecord, new Date());
        setTotalWorkedMinutes(calculatedWorkedMins);
      }
    } else {
      const isPastNoon = new Date().getHours() >= 12;
      setAttendanceStatus(isPastNoon ? ('absent' as any) : 'not-checked-in');
      setCheckInTime(null);
      setCheckOutTime(null);
      setCheckInTimestamp(null);
      setTotalWorkedMinutes(0);

      // Auto-mark absent in Firestore after 12:00 PM if no check-in recorded for today
      if (
        isPastNoon &&
        isAuthenticated &&
        !rtData.isInitialLoading &&
        currentUser &&
        currentUser.role === 'staff' &&
        auth.currentUser &&
        (!currentUser.uid || auth.currentUser.uid === currentUser.uid)
      ) {
        let cancelled = false;
        const empId = (currentUser.staffId || currentUser.id || 'STF002').trim();
        const docId = `${empId.toUpperCase()}_${todayDateStr}`;
        const attRef = doc(db, 'attendance', docId);
        getDoc(attRef)
          .then((snap) => {
            if (cancelled || !auth.currentUser) return;
            if (!snap.exists()) {
              setDoc(attRef, {
                employeeId: empId,
                staffId: currentUser.staffId || empId,
                userId: currentUser.id || empId,
                employeeName: currentUser.name || 'User',
                branch: (selectedBranch && selectedBranch !== 'all') ? selectedBranch : (currentUser.branch || 'Valavanur'),
                date: todayDateStr,
                dayName: new Date().toLocaleDateString('en-US', { weekday: 'short' }),
                checkIn: 'N/A',
                checkInTime: 'N/A',
                checkOut: 'N/A',
                checkOutTime: 'N/A',
                status: 'Absent',
                isAbsent: true,
                durationMins: 0,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }).catch((err: any) => {
                if (cancelled || !auth.currentUser || err?.code === 'permission-denied') return;
                try {
                  handleFirestoreError(err, OperationType.WRITE, `attendance/${docId}`);
                } catch {}
              });
            }
          })
          .catch((err: any) => {
            if (cancelled || !auth.currentUser || err?.code === 'permission-denied') return;
            try {
              handleFirestoreError(err, OperationType.GET, `attendance/${docId}`);
            } catch {}
          });
        return () => {
          cancelled = true;
        };
      }
    }
  }, [rtData.attendanceRecords, attendanceRecords, findUserAttendanceForDate, currentUser, todayDateStr, isAuthenticated, rtData.isInitialLoading]);

  // Check-Out Reminder at Shop Closing Time (>= 9:00 PM / 21:00)
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'staff') return;
    if (!checkInTime || checkOutTime) return;

    const now = new Date();
    if (now.getHours() >= 21) {
      setShowCheckoutReminder(true);
    }
  }, [currentUser, checkInTime, checkOutTime]);

  // Keep latest references for scheduled reminders to avoid interval thrashing
  const attendanceRecordsRef = useRef(attendanceRecords);
  const transactionsRef = useRef(transactions);
  const productsRef = useRef(products);
  useEffect(() => {
    attendanceRecordsRef.current = attendanceRecords;
  }, [attendanceRecords]);
  useEffect(() => {
    transactionsRef.current = transactions;
  }, [transactions]);
  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  // Automated reminder loop disabled per user request ("ipo irukura notifications and its sound ellame delete pannidu edhuvum theva illa")
  useEffect(() => {
    // Disabled
  }, []);

  // Next Day Incomplete Attendance Detection
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'staff') return;

    const yesterdayObj = new Date();
    yesterdayObj.setDate(yesterdayObj.getDate() - 1);
    const yesterdayStr = yesterdayObj.toISOString().split('T')[0];

    const curStaffId = (currentUser.staffId || '').toUpperCase();
    const curId = (currentUser.id || '').toUpperCase();

    const yesterdayRec = attendanceRecords.find(r => {
      const empIdSaved = (r.employeeId || '').toUpperCase();
      return (empIdSaved === curStaffId || empIdSaved === curId) && r.date === yesterdayStr;
    });

    if (
      yesterdayRec && 
      yesterdayRec.checkIn && 
      (!yesterdayRec.checkOut || yesterdayRec.checkOut === 'Missing' || yesterdayRec.checkOut === '--:--') && 
      yesterdayRec.correctionStatus !== 'Pending' && 
      yesterdayRec.correctionStatus !== 'Approved'
    ) {
      setIncompleteYesterdayRecord(yesterdayRec);
      setShowNextDayCorrectionModal(true);
    }
  }, [attendanceRecords, currentUser]);

  // Handle Next Day Correction Submit
  const handleNextDayCorrectionSubmit = async () => {
    if (!incompleteYesterdayRecord) return;
    try {
      const docRef = doc(db, 'attendance', incompleteYesterdayRecord.id);
      await updateDoc(docRef, {
        status: 'Pending Approval',
        attendanceStatus: 'Pending Approval',
        correctionRequested: true,
        correctionReason: nextDayReason,
        correctionNotes: nextDayNotes,
        correctionStatus: 'Pending',
        updatedAt: serverTimestamp()
      });

      await createNotification(
        'Staff',
        'Attendance Correction Request',
        `${currentUser?.name} submitted an attendance correction request for ${incompleteYesterdayRecord.date}.`,
        currentUser?.branch || 'all',
        'admin',
        'home'
      );

      setShowNextDayCorrectionModal(false);
      setStatusMessage("Correction request submitted for Admin approval.");
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err) {
      console.error("Error submitting next day correction:", err);
    }
  };

  // Derived filtered attendance lists and stats (Optimized using useMemo)
  const memoizedFilteredAttendance = useMemo(() => {
    let list = attendanceRecords;
    if (currentUser?.role !== 'admin') {
      list = list.filter(r => {
        const empIdSaved = (r.employeeId || '').toUpperCase();
        const curStaffId = (currentUser?.staffId || '').toUpperCase();
        const curId = (currentUser?.id || '').toUpperCase();
        return empIdSaved === curStaffId || empIdSaved === curId;
      });
    }
    if (selectedAttendanceMonth) {
      list = list.filter(r => r.date && r.date.startsWith(selectedAttendanceMonth));
    }
    if (attendanceSearchQuery.trim()) {
      const q = attendanceSearchQuery.toLowerCase().trim();
      list = list.filter(r => 
        (r.employeeName && r.employeeName.toLowerCase().includes(q)) ||
        (r.employeeId && r.employeeId.toLowerCase().includes(q)) ||
        (r.date && r.date.includes(q))
      );
    }
    return list;
  }, [attendanceRecords, currentUser, selectedAttendanceMonth, attendanceSearchQuery]);

  const getFilteredAttendance = () => memoizedFilteredAttendance;

  const filteredAttendance = memoizedFilteredAttendance;

  const memoizedAttendanceStats = useMemo(() => {
    const list = filteredAttendance;
    const presentDays = list.filter(r => r.status === 'Present').length;
    const lateDays = list.filter(r => r.status === 'Late').length;
    const leaveDays = list.filter(r => r.status === 'Leave').length;
    
    const totalWorkedMins = list.reduce((sum, r) => {
      let mins = calculateRecordDuration(r, new Date());
      return sum + mins;
    }, 0);
    
    const totalLoggedDays = presentDays + lateDays + leaveDays;
    const attendancePercentage = totalLoggedDays > 0 
      ? Math.round(((presentDays + lateDays) / totalLoggedDays) * 100) 
      : 0;
      
    const activeDays = presentDays + lateDays;
    const avgWorkingMins = activeDays > 0 ? Math.round(totalWorkedMins / activeDays) : 0;
    const avgHrs = Math.floor(avgWorkingMins / 60);
    const avgMins = avgWorkingMins % 60;
    
    const totalHrsStr = `${Math.floor(totalWorkedMins / 60)}h ${totalWorkedMins % 60}m`;
    const avgHrsStr = `${avgHrs}h ${avgMins}m`;
    
    return {
      presentDays,
      lateDays,
      leaveDays,
      totalHrsStr,
      attendancePercentage,
      avgHrsStr,
      totalWorkedMins
    };
  }, [filteredAttendance, todayDateStr, currentUser, elapsedMinutes]);

  const getAttendanceStats = () => memoizedAttendanceStats;

  const attendanceStats = memoizedAttendanceStats;

  const [isEditAttendanceOpen, setIsEditAttendanceOpen] = useState(false);
  const [editingAttendanceRecord, setEditingAttendanceRecord] = useState<any | null>(null);
  const [editAttendanceStatus, setEditAttendanceStatus] = useState<'Present' | 'Late' | 'Leave'>('Present');
  const [editAttendanceCheckIn, setEditAttendanceCheckIn] = useState('');
  const [editAttendanceCheckOut, setEditAttendanceCheckOut] = useState('');

  const handleDeleteAttendance = (record: any) => {
    if (!record || !record.id) return;
    setConfirmModal({
      isOpen: true,
      title: 'Delete Attendance',
      message: `Are you sure you want to delete the attendance record for ${record.employeeName || ''} on ${record.date}?`,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, "attendance", record.id));
          setStatusMessage(`Deleted attendance for ${record.date}`);
          setTimeout(() => setStatusMessage(null), 3000);
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `attendance/${record.id}`);
        }
        setConfirmModal(null);
      }
    });
  };

  const handleEditAttendanceSave = async () => {
    if (!editingAttendanceRecord) return;
    
    let durationMins = 0;
    const isCurrentlyCheckedIn = !editAttendanceCheckOut || editAttendanceCheckOut === 'N/A' || editAttendanceCheckOut.trim() === '';

    if (editAttendanceStatus !== 'Leave' && editAttendanceCheckIn && editAttendanceCheckIn !== 'N/A') {
      if (!isCurrentlyCheckedIn) {
        try {
          const inMins = parseTimeStringToMins(editAttendanceCheckIn);
          const outMins = parseTimeStringToMins(editAttendanceCheckOut);
          if (inMins !== null && outMins !== null) {
            if (outMins >= inMins) {
              durationMins = outMins - inMins;
            } else {
              durationMins = (24 * 60 - inMins) + outMins;
            }
          } else {
            durationMins = editingAttendanceRecord.durationMins || 0;
          }
        } catch (e) {
          durationMins = editingAttendanceRecord.durationMins || 0;
        }
      } else {
        durationMins = 0;
      }
    }

    try {
      let finalStatus = editAttendanceStatus;
      if (editAttendanceStatus === 'Leave') {
        finalStatus = 'Leave';
      } else if (editAttendanceStatus === 'Absent') {
        finalStatus = 'Absent';
      } else {
        const inMins = parseTimeStringToMins(editAttendanceCheckIn);
        if (inMins !== null) {
          finalStatus = inMins > 545 ? 'Late' : 'Present';
        } else {
          finalStatus = 'Present';
        }
      }

      if (editingAttendanceRecord.id) {
        const docRef = doc(db, "attendance", editingAttendanceRecord.id);
        await setDoc(docRef, {
          status: finalStatus,
          isLate: finalStatus === 'Late',
          isAbsent: finalStatus === 'Absent',
          isLeave: finalStatus === 'Leave',
          checkIn: (finalStatus === 'Leave' || finalStatus === 'Absent') ? 'N/A' : editAttendanceCheckIn,
          checkOut: (finalStatus === 'Leave' || finalStatus === 'Absent') ? 'N/A' : (isCurrentlyCheckedIn ? null : editAttendanceCheckOut),
          durationMins: (finalStatus === 'Leave' || finalStatus === 'Absent') ? 0 : durationMins,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } else {
        // Create a new attendance record for the selected date
        const newDocRef = doc(collection(db, "attendance"));
        await setDoc(newDocRef, {
          employeeId: currentUser?.staffId || currentUser?.id || 'STF002',
          employeeName: currentUser?.name || 'User',
          branch: selectedBranch || currentUser?.branch || 'Valavanur',
          date: editingAttendanceRecord.date,
          dayName: editingAttendanceRecord.dayName,
          checkIn: (finalStatus === 'Leave' || finalStatus === 'Absent') ? 'N/A' : editAttendanceCheckIn,
          checkOut: (finalStatus === 'Leave' || finalStatus === 'Absent') ? 'N/A' : (isCurrentlyCheckedIn ? null : editAttendanceCheckOut),
          checkInTimestamp: Date.parse(editingAttendanceRecord.date + 'T' + ((finalStatus !== 'Leave' && finalStatus !== 'Absent' && editAttendanceCheckIn !== 'N/A') ? editAttendanceCheckIn : '09:00:00')) || Date.now(),
          checkOutTimestamp: isCurrentlyCheckedIn ? null : (Date.parse(editingAttendanceRecord.date + 'T' + ((finalStatus !== 'Leave' && finalStatus !== 'Absent' && editAttendanceCheckOut !== 'N/A') ? editAttendanceCheckOut : '21:00:00')) || Date.now()),
          status: finalStatus,
          isLate: finalStatus === 'Late',
          isAbsent: finalStatus === 'Absent',
          isLeave: finalStatus === 'Leave',
          durationMins: (finalStatus === 'Leave' || finalStatus === 'Absent') ? 0 : durationMins,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }

      setIsEditAttendanceOpen(false);
      setStatusMessage(`Updated attendance for ${editingAttendanceRecord.date}`);
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `attendance/${editingAttendanceRecord.id || 'new'}`);
    }
  };

  const handleCheckIn = async () => {
    if (!currentUser) return;
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    const dayName = now.toLocaleDateString('en-US', { weekday: 'short' });

    const empId = (currentUser.staffId || currentUser.id || 'STF002').trim();
    const docId = `${empId.toUpperCase()}_${dateStr}`;

    const sourcePool = rtData.attendanceRecords.length > 0 ? rtData.attendanceRecords : attendanceRecords;
    const existingRecord = findUserAttendanceForDate(sourcePool, dateStr);
    const existingCheckIn = existingRecord?.checkIn || existingRecord?.checkInTime || existingRecord?.inTime;

    if (
      existingRecord &&
      isValidPunchTime(existingCheckIn) &&
      existingRecord.status !== 'Absent' &&
      existingRecord.status !== 'Leave'
    ) {
      setStatusMessage(`You already checked in today at ${existingCheckIn}`);
      setTimeout(() => setStatusMessage(null), 3000);
      return;
    }

    const targetDocId = existingRecord?._docId || existingRecord?.id || docId;
    const attendanceDocRef = doc(db, 'attendance', targetDocId);
    const branchVal = (selectedBranch && selectedBranch !== 'all') ? selectedBranch : (currentUser.branch || 'Valavanur');
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const isLate = nowMins > 545; // 09:05 AM cutoff: <= 09:05 is Present, > 09:05 is Late
    const calculatedStatus = isLate ? 'Late' : 'Present';

    try {
      // Immediate local state update and explicit check-out reset
      setTodayDateStr(dateStr);
      setCheckInTime(timeStr);
      setCheckOutTime(null);
      setCheckInTimestamp(now.getTime());
      setTotalWorkedMinutes(0);
      setAttendanceStatus('checked-in');
      setStatusMessage(`Checked in successfully at ${timeStr} (${calculatedStatus})!`);
      setTimeout(() => setStatusMessage(null), 3500);

      await setDoc(attendanceDocRef, {
        id: targetDocId,
        employeeId: empId,
        staffId: currentUser.staffId || empId,
        userId: currentUser.id || (currentUser as any).uid || empId,
        employeeName: currentUser.name || 'User',
        branch: branchVal,
        date: dateStr,
        dayName: dayName,
        checkIn: timeStr,
        checkInTime: timeStr,
        checkOut: null,
        checkOutTime: null,
        checkInTimestamp: now.getTime(),
        checkOutTimestamp: null,
        workingHours: 'Currently Working',
        status: calculatedStatus,
        isLate: isLate,
        isAbsent: false,
        isLeave: false,
        durationMins: 0,
        createdAt: existingRecord?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });

      await createNotification(
        'Staff',
        'Staff Check-in',
        `${currentUser.name || 'Staff member'} checked in at ${branchVal} branch at ${timeStr}.`,
        branchVal,
        'all',
        'team'
      ).catch(() => {});
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `attendance/${targetDocId}`);
    }
  };

  const handleCheckOut = async () => {
    if (!currentUser) return;
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    const empId = (currentUser.staffId || currentUser.id || 'STF002').trim();
    const docId = `${empId.toUpperCase()}_${dateStr}`;

    const sourcePool = rtData.attendanceRecords.length > 0 ? rtData.attendanceRecords : attendanceRecords;
    const todayRecord = findUserAttendanceForDate(sourcePool, dateStr);

    const recordCheckIn = todayRecord?.checkIn || todayRecord?.checkInTime || todayRecord?.inTime;
    const effectiveCheckIn = isValidPunchTime(checkInTime)
      ? checkInTime
      : isValidPunchTime(recordCheckIn)
      ? recordCheckIn
      : null;

    if (!effectiveCheckIn) {
      setStatusMessage("Please check in first before checking out!");
      setTimeout(() => setStatusMessage(null), 3000);
      return;
    }

    if (todayRecord?.status === 'Leave' || todayRecord?.isLeave === true) {
      setStatusMessage("Cannot check out while on leave today.");
      setTimeout(() => setStatusMessage(null), 3000);
      return;
    }

    const recordCheckOut = todayRecord?.checkOut ?? todayRecord?.checkOutTime ?? todayRecord?.outTime;
    const hasCheckOut =
      isValidPunchTime(checkOutTime) ||
      isValidPunchTime(recordCheckOut) ||
      (typeof todayRecord?.checkOutTimestamp === 'number' &&
        todayRecord.checkOutTimestamp > 0 &&
        recordCheckOut !== 'N/A' &&
        recordCheckOut !== 'Missing');

    if (hasCheckOut) {
      setStatusMessage(`Already checked out for today at ${checkOutTime || recordCheckOut}`);
      setTimeout(() => setStatusMessage(null), 3000);
      return;
    }

    const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

    let durationMins = 0;
    try {
      const inMins = parseTimeStringToMins(effectiveCheckIn);
      if (inMins !== null) {
        const nowMins = now.getHours() * 60 + now.getMinutes();
        let diffMins = nowMins - inMins;
        if (diffMins < -720) {
          diffMins += 24 * 60;
        } else if (diffMins < 0) {
          diffMins = 0;
        }
        durationMins = diffMins;
      } else {
        const cInTimestamp = todayRecord?.checkInTimestamp || checkInTimestamp || now.getTime();
        const durationMs = now.getTime() - cInTimestamp;
        durationMins = Math.max(0, Math.floor(durationMs / 60000));
      }
    } catch {
      const cInTimestamp = todayRecord?.checkInTimestamp || checkInTimestamp || now.getTime();
      const durationMs = now.getTime() - cInTimestamp;
      durationMins = Math.max(0, Math.floor(durationMs / 60000));
    }

    const hrs = Math.floor(durationMins / 60);
    const mins = durationMins % 60;
    const formattedWorkingHours = `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;

    const targetDocId = todayRecord?._docId || todayRecord?.id || docId;
    const branchVal =
      todayRecord?.branch && todayRecord.branch !== 'all'
        ? todayRecord.branch
        : (selectedBranch && selectedBranch !== 'all')
        ? selectedBranch
        : (currentUser.branch || 'Valavanur');

    try {
      // Immediate local state update for snappy UI
      setCheckOutTime(timeStr);
      setAttendanceStatus('checked-out');
      setTotalWorkedMinutes(durationMins);
      setStatusMessage(`Checked out successfully at ${timeStr} (${hrs}h ${mins}m worked)!`);
      setTimeout(() => setStatusMessage(null), 3500);

      const docRef = doc(db, "attendance", targetDocId);
      await updateDoc(docRef, {
        checkOut: timeStr,
        checkOutTime: timeStr,
        checkOutTimestamp: now.getTime(),
        workingHours: formattedWorkingHours,
        durationMins: durationMins,
        updatedAt: serverTimestamp()
      }).catch(async () => {
        // If document doesn't exist yet, create/merge with checkIn and checkOut
        await setDoc(docRef, {
          id: targetDocId,
          employeeId: empId,
          staffId: currentUser.staffId || empId,
          userId: currentUser.id || (currentUser as any).uid || empId,
          employeeName: currentUser.name || 'User',
          branch: branchVal,
          date: dateStr,
          dayName: now.toLocaleDateString('en-US', { weekday: 'short' }),
          checkIn: effectiveCheckIn,
          checkInTime: effectiveCheckIn,
          checkOut: timeStr,
          checkOutTime: timeStr,
          checkInTimestamp: todayRecord?.checkInTimestamp || checkInTimestamp || now.getTime(),
          checkOutTimestamp: now.getTime(),
          workingHours: formattedWorkingHours,
          status: todayRecord?.status && todayRecord.status !== 'Absent' ? todayRecord.status : 'Present',
          durationMins: durationMins,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }, { merge: true });
      });

      await createNotification(
        'Staff',
        'Staff Check-out',
        `${currentUser.name || 'Staff member'} checked out from ${branchVal} branch at ${timeStr}.`,
        branchVal,
        'all',
        'team'
      ).catch(() => {});
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `attendance/${targetDocId}`);
    }
  };

  const handleLeave = async () => {
    if (!currentUser) return;
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;

    // Check if staff already checked in or already has approved leave today
    const sourcePool = rtData.attendanceRecords.length > 0 ? rtData.attendanceRecords : attendanceRecords;
    const existingRecord = findUserAttendanceForDate(sourcePool, dateStr);
    if (existingRecord && (existingRecord.status === 'Leave' || existingRecord.isLeave === true)) {
      setStatusMessage('Your leave for today is already approved.');
      setTimeout(() => setStatusMessage(null), 3000);
      return;
    }

    // Staff must request leave from Admin (never self-mark Leave directly)
    if (!isAdminRole(currentUser)) {
      setLeaveDate(dateStr);
      setLeaveType('Casual Leave');
      setLeaveReason('');
      setLeaveModalError(null);
      setIsLeaveRequestModalOpen(true);
      return;
    }

    // Admin direct fallback
    const dayName = now.toLocaleDateString('en-US', { weekday: 'short' });
    const empId = (currentUser.staffId || currentUser.id || 'ADM001').trim();
    const docId = `${empId.toUpperCase()}_${dateStr}`;
    const attendanceDocRef = doc(db, 'attendance', docId);
    const branchVal = (selectedBranch && selectedBranch !== 'all') ? selectedBranch : (currentUser.branch || 'main_branch');

    try {
      await setDoc(attendanceDocRef, {
        employeeId: empId,
        staffId: currentUser.staffId || empId,
        userId: currentUser.id || (currentUser as any).uid || empId,
        employeeName: currentUser.name || 'User',
        branch: branchVal,
        date: dateStr,
        dayName: dayName,
        checkIn: 'N/A',
        checkInTime: 'N/A',
        checkOut: 'N/A',
        checkOutTime: 'N/A',
        checkInTimestamp: null,
        checkOutTimestamp: null,
        status: 'Leave',
        isLeave: true,
        durationMins: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `attendance/${docId}`);
    }
  };

  const handleSubmitLeaveRequestModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!leaveDate) {
      setLeaveModalError('Please select a leave date.');
      return;
    }

    setIsSubmittingLeaveReq(true);
    setLeaveModalError(null);
    try {
      await submitStaffLeaveRequest({
        currentUser,
        date: leaveDate,
        leaveType: leaveType || 'Casual Leave',
        reason: leaveReason.trim() || 'Personal Leave',
      });
      setIsLeaveRequestModalOpen(false);
      setLeaveReason('');
      setStatusMessage('Leave request sent to Admin for approval!');
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err: any) {
      console.error('Failed to submit leave request:', err);
      setLeaveModalError(err?.message || 'Could not send leave request. Please try again.');
    } finally {
      setIsSubmittingLeaveReq(false);
    }
  };

  // Sales Dashboard Statistics and Transaction list helper functions (Optimized using useMemo)
  const memoizedStats = useMemo(() => {
    const userSales = transactions.filter(t => {
      const isInvoice = t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD'));
      const isSale = t.type === 'sale' || t.isSale || isInvoice || t.category === 'Sales' || t.category === 'Accessories';
      if (!isSale && (t.category === 'Service' || String(t.id || '').toUpperCase().startsWith('SRV') || String(t.id || '').toUpperCase().startsWith('JS') || String(t.id || '').toUpperCase().startsWith('JOB'))) {
        return false;
      }
      return (selectedBranch === 'all' || t.branch === selectedBranch);
    });

    const todayStr = new Date().toLocaleDateString('en-CA');
    const todaySalesTxns = userSales.filter(t => t.date && t.date.startsWith(todayStr));
    const todayGrossSalesAmt = todaySalesTxns.reduce((sum, t) => sum + (Number(t.price) || 0), 0);
    const todayReturnsDeduction = getReturnsDeductionForDate(returnsList, todayStr, selectedBranch, userSales);
    const todaySalesAmt = todayGrossSalesAmt - todayReturnsDeduction;
    const todaySalesCount = todaySalesTxns.length;

    const grossSalesAmt = userSales.reduce((sum, t) => sum + (t.price || 0), 0);
    const totalReturnsAmt = userSales.reduce((sum, t) => sum + (t.returnedAmount || (t.status === 'Returned' ? t.price : 0) || 0), 0);
    const netSalesAmt = Math.max(0, grossSalesAmt - totalReturnsAmt);
    const exchangeTotalAmt = returnsList.filter(r => r.refundMethod === 'Exchange').reduce((sum, r) => sum + (r.refundAmount || 0), 0);

    const addedCount = userSales.length;

    // Number of unique customers
    const uniqueCustomerCount = new Set(transactions.map(t => t.customerMobile).filter(Boolean)).size;

    return {
      todaySales: todaySalesAmt,
      todayTxns: todaySalesCount,
      grossSales: grossSalesAmt,
      totalReturns: totalReturnsAmt,
      netSales: netSalesAmt,
      exchangeValue: exchangeTotalAmt,
      monthSales: netSalesAmt,
      monthTxns: addedCount,
      invoices: transactions.filter(t => {
        if (selectedBranch !== 'all' && t.branch !== selectedBranch) return false;
        if (t.category === 'Service') {
          return t.status === 'Completed' || t.status === 'Service Completed' || t.status === 'Delivered';
        }
        return true;
      }).length,
      customers: customersList.length || uniqueCustomerCount
    };
  }, [transactions, selectedBranch, customersList, returnsList]);

  const getStats = () => memoizedStats;

  // Helper date functions for Sales filter tabs (Today, Yesterday, All, Sales Folders)
  const getSalesTodayDateStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getYesterdayDateStr = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getTxnDateKey = (t: any) => {
    if (t.date) {
      const raw = String(t.date).trim();
      if (raw.includes(' ')) return raw.split(' ')[0];
      if (raw.includes('T')) return raw.split('T')[0];
      return raw;
    }
    if (t.createdAt) {
      return String(t.createdAt).split('T')[0];
    }
    return '';
  };

  // Base raw sales transactions (branch filtered, excluding Service jobs)
  const rawSalesTxns = useMemo(() => {
    return transactions.filter(t => {
      const isInvoice = t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD'));
      const isSale = t.type === 'sale' || t.isSale || isInvoice || t.category === 'Sales' || t.category === 'Accessories';

      if (!isSale && (t.category === 'Service' || String(t.id || '').toUpperCase().startsWith('SRV') || String(t.id || '').toUpperCase().startsWith('JS') || String(t.id || '').toUpperCase().startsWith('JOB'))) {
        return false;
      }

      const userRole = currentUser?.role;
      const userBranch = currentUser?.branch;
      const activeBranch = (userRole === 'admin' ? selectedBranch : userBranch) as string;

      if (activeBranch && activeBranch !== 'all') {
        if (activeBranch === 'main_branch' || activeBranch === 'Koliyanur') {
          if ((t.branch as string) !== 'main_branch' && (t.branch as string) !== 'Koliyanur' && (t.branch as string) !== 'koliyanur') return false;
        } else if (activeBranch === 'branch_2' || activeBranch === 'Valavanur') {
          if ((t.branch as string) !== 'branch_2' && (t.branch as string) !== 'Valavanur' && (t.branch as string) !== 'valavanur') return false;
        } else {
          if (t.branch !== activeBranch) return false;
        }
      }

      return true;
    });
  }, [transactions, currentUser, selectedBranch]);

  const todaySalesCount = useMemo(() => {
    const todayStr = getSalesTodayDateStr();
    return rawSalesTxns.filter(t => getTxnDateKey(t) === todayStr).length;
  }, [rawSalesTxns]);

  const yesterdaySalesCount = useMemo(() => {
    const yesterdayStr = getYesterdayDateStr();
    return rawSalesTxns.filter(t => getTxnDateKey(t) === yesterdayStr).length;
  }, [rawSalesTxns]);

  // Group sales date-wise into folders
  const salesDateFolders = useMemo(() => {
    const groups: Record<string, any[]> = {};
    rawSalesTxns.forEach(t => {
      const dKey = getTxnDateKey(t) || 'Uncategorized';
      if (!groups[dKey]) groups[dKey] = [];
      groups[dKey].push(t);
    });

    const todayStr = getSalesTodayDateStr();
    const yesterdayStr = getYesterdayDateStr();

    return Object.keys(groups).sort((a, b) => b.localeCompare(a)).map(dateKey => {
      const txns = groups[dateKey];
      const totalAmount = txns.reduce((sum, t) => sum + (t.price || 0), 0);

      let label = dateKey;
      if (dateKey && dateKey !== 'Uncategorized') {
        const parts = dateKey.split('-');
        if (parts.length === 3) {
          label = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
      }

      let badgeText = '';
      if (dateKey === todayStr) {
        badgeText = 'Today';
      } else if (dateKey === yesterdayStr) {
        badgeText = 'Yesterday';
      }

      return {
        dateKey,
        label,
        badgeText,
        txns,
        count: txns.length,
        totalAmount
      };
    });
  }, [rawSalesTxns]);

  const memoizedSalesTransactions = useMemo(() => {
    let salesTxns = rawSalesTxns;

    if (selectedSalesDate) {
      salesTxns = rawSalesTxns.filter(t => getTxnDateKey(t) === selectedSalesDate);
    } else if (salesFilterTab === 'today') {
      const todayStr = getSalesTodayDateStr();
      salesTxns = rawSalesTxns.filter(t => getTxnDateKey(t) === todayStr);
    } else if (salesFilterTab === 'yesterday') {
      const yesterdayStr = getYesterdayDateStr();
      salesTxns = rawSalesTxns.filter(t => getTxnDateKey(t) === yesterdayStr);
    } else if (salesFilterTab === 'folders') {
      if (openedSalesFolderDate) {
        salesTxns = rawSalesTxns.filter(t => getTxnDateKey(t) === openedSalesFolderDate);
      } else {
        salesTxns = rawSalesTxns;
      }
    } else if (salesFilterTab === 'all') {
      salesTxns = rawSalesTxns;
    }

    // Map userSales transactions to conform to the list item display shape
    const mappedUserSales = salesTxns.map(t => {
      // Reformat the date to DD/MM/YYYY for display
      let formattedDate = '26/06/2025';
      try {
        if (t.date) {
          const parts = t.date.split(' ')[0].split('-');
          if (parts.length === 3) {
            formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
          }
        }
      } catch (e) {
        // Fallback
      }

      return {
        id: t.id.startsWith('TXN') ? t.id.replace('TXN', 'INV') : t.id,
        rawId: t.id,
        date: t.date || '', // keep original date string
        createdAt: t.createdAt || '',
        formattedDate: formattedDate,
        model: t.model,
        itemsCount: t.category === 'Accessories' ? (t.accessoryQty || 1) : 1,
        category: t.category,
        customerName: t.customerName,
        customerMobile: t.customerMobile,
        price: t.price,
        originalPrice: t.originalPrice !== undefined ? t.originalPrice : (t.price + (t.discount || 0)),
        discount: t.discount || 0,
        paymentMode: t.paymentMode,
        branch: t.branch,
        staffName: t.staffName || 'Sales Desk',
        status: t.status || 'Paid',
        advance: t.advance !== undefined ? Number(t.advance) : Number((t as any).advanceAmount || 0),
        serviceJobId: t.serviceJobId || ''
      };
    });

    // Sort mapped user sales so newest transaction is 1st at top
    mappedUserSales.sort((a, b) => {
      if (a.createdAt && b.createdAt && a.createdAt !== b.createdAt) {
        return b.createdAt.localeCompare(a.createdAt);
      }
      if (a.date && b.date && a.date !== b.date) {
        return b.date.localeCompare(a.date);
      }
      const numA = parseInt((a.rawId || a.id || '').replace(/\D/g, ''), 10);
      const numB = parseInt((b.rawId || b.id || '').replace(/\D/g, ''), 10);
      if (!isNaN(numA) && !isNaN(numB) && numA !== numB) {
        return numB - numA;
      }
      return (b.rawId || b.id || '').localeCompare(a.rawId || a.id || '');
    });

    return mappedUserSales;
  }, [rawSalesTxns, salesFilterTab, selectedSalesDate, openedSalesFolderDate]);

  const getSalesTransactions = () => memoizedSalesTransactions;

  useEffect(() => {
    if (!newStockCategory) {
      setNewStockItemId('');
      return;
    }
    const mapping: Record<string, string> = {
      "Mobile": "MOB",
      "Tempered": "TEM",
      "Pouch": "POU",
      "Battery": "BAT",
      "Display": "DSP",
      "Speaker": "SPK",
      "Camera": "CAM",
      "Charging IC": "CIC",
      "Charging Flex": "CFL",
      "Back Panel": "BPN",
      "Display Folder": "DPF",
      "Cable": "CAB",
      "Charger": "CHG",
      "Headset": "HST",
      "Memory Card": "MEM",
      "SIM Tray": "SIM",
      "Other": "OTH",
      "Accessories": "ACC"
    };
    
    // Convert to standard mapped prefix, or fallback to first 3 letters uppercase
    const prefix = mapping[newStockCategory] || (newStockCategory.trim().substring(0, 3).toUpperCase()) || "OTH";
    
    // Filter existing product IDs starting with this prefix
    const existingCodes = products
      .map(p => (p.id || '').toUpperCase())
      .filter(id => id.startsWith(prefix));
      
    let maxNum = 0;
    existingCodes.forEach(code => {
      const numPart = code.substring(prefix.length);
      const num = parseInt(numPart, 10);
      if (!isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    });
    
    const nextNum = maxNum + 1;
    const nextCode = `${prefix}${String(nextNum).padStart(2, '0')}`;
    setNewStockItemId(nextCode);
  }, [newStockCategory, products]);

  useEffect(() => {
    // Dynamic time keeping
    const updateTime = () => {
      const now = new Date();

      const setMinsSafe = (m: number) => {
        setElapsedMinutes(prev => (prev === m ? prev : m));
      };

      // Format as 09:41:00 AM (includes seconds)
      let hours = now.getHours();
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      hours = hours ? hours : 12; // the hour '0' should be '12'
      const strTime = `${String(hours).padStart(2, '0')}:${minutes}:${seconds} ${ampm}`;
      setCurrentTime(strTime);

      // Format date precisely as: Friday, 18 July 2026
      const dayName = now.toLocaleDateString('en-US', { weekday: 'long' });
      const dayNum = now.getDate();
      const monthName = now.toLocaleDateString('en-US', { month: 'long' });
      const year = now.getFullYear();
      setCurrentDateString(`${dayName}, ${dayNum} ${monthName} ${year}`);

      const dStr = now.toISOString().split('T')[0];
      if (dStr !== todayDateStr) {
        setTodayDateStr(dStr);
      }

      // Calculate elapsed minutes if checked-in based on check-in time string
      if (attendanceStatus === 'checked-in' && checkInTime) {
        try {
          const inMins = parseTimeStringToMins(checkInTime);
          if (inMins !== null) {
            const nowMins = now.getHours() * 60 + now.getMinutes();
            let diffMins = nowMins - inMins;
            if (diffMins < -720) {
              diffMins += 24 * 60;
            } else if (diffMins < 0) {
              diffMins = 0;
            }
            setMinsSafe(diffMins);
          } else if (checkInTimestamp) {
            const diffMs = now.getTime() - checkInTimestamp;
            const diffMins = Math.max(0, Math.floor(diffMs / 60000));
            setMinsSafe(diffMins);
          } else {
            setMinsSafe(0);
          }
        } catch (e) {
          if (checkInTimestamp) {
            const diffMs = now.getTime() - checkInTimestamp;
            const diffMins = Math.floor(diffMs / 60000);
            setMinsSafe(diffMins);
          } else {
            setMinsSafe(0);
          }
        }
      } else if (attendanceStatus === 'checked-in' && checkInTimestamp) {
        const diffMs = now.getTime() - checkInTimestamp;
        const diffMins = Math.floor(diffMs / 60000);
        setMinsSafe(diffMins);
      } else {
        setMinsSafe(0);
      }
    };

    updateTime();
    const interval = setInterval(updateTime, 5000); // Check every 5s and only update state if minutes change
    return () => clearInterval(interval);
  }, [attendanceStatus, checkInTimestamp, checkInTime]);

  // Products list synchronized with Firestore real-time onSnapshot listener

  // Daily targets synced via centralized RealtimeDataContext

  const uploadProductImageToStorage = async (pId: string, file: File): Promise<string> => {
    const fileRef = ref(storage, `products/${pId}.jpg`);
    const uploadTask = uploadBytesResumable(fileRef, file);
    
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        try {
          uploadTask.cancel();
        } catch (err) {
          // Ignore cancel error
        }
        reject(new Error("TIMEOUT"));
      }, 3500);

      uploadTask.on('state_changed', 
        (snapshot) => {
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          setImageUploadProgress(Math.round(progress));
        }, 
        (error) => {
          clearTimeout(timer);
          reject(error);
        }, 
        async () => {
          clearTimeout(timer);
          try {
            const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
            resolve(downloadURL);
          } catch (e) {
            reject(e);
          }
        }
      );
    });
  };

  const deleteProductImage = async (pId: string): Promise<void> => {
    try {
      const fileRef = ref(storage, `products/${pId}.jpg`);
      await deleteObject(fileRef);
    } catch (e) {
      // Ignore if image doesn't exist on Storage
      console.warn("Storage delete failed or file not found:", e);
    }
  };

  const getTodayDateStr = () => {
    const d = new Date();
    const tzoffset = d.getTimezoneOffset() * 60000;
    return (new Date(Date.now() - tzoffset)).toISOString().slice(0, 10);
  };

  const todayKey = getTodayDateStr();
  const salesTarget = dailyTargets[todayKey] !== undefined ? dailyTargets[todayKey] : 0;

  // Products synced from centralized RealtimeDataContext with branch filtering
  useEffect(() => {
    const isAdmin = currentUser?.role === 'admin';
    const normUserBranch = normalizeCanonicalBranch(currentUser?.branch);
    const normSelBranch = normalizeCanonicalBranch(selectedBranch);
    const prodList = rtData.products.filter((p) => {
      const pb = normalizeCanonicalBranch(p.branch);
      if (!isAdmin) return pb === normUserBranch;
      if (normSelBranch !== 'all') return pb === normSelBranch;
      return true;
    });
    setProducts(prodList);
  }, [rtData.products, currentUser?.role, currentUser?.branch, selectedBranch]);

  const autoSaveCustomerIfNeeded = async (name: string, phone: string, spentAmt: number, email: string = '', address: string = '') => {
    if (!name || !phone) return;
    const normalizedPhone = phone.trim();
    
    // Check if customer with this mobile already exists
    const existing = customersList.find(c => c.phone?.trim() === normalizedPhone);
    
    if (existing) {
      // Update existing customer record
      const updatedCust = {
        name: name.trim() || existing.name,
        email: email.trim() || existing.email || `${name.toLowerCase().replace(/\s+/g, '')}@email.com`,
        address: address.trim() || existing.address || '',
        spent: (existing.spent || 0) + spentAmt,
        totalVisits: (existing.totalVisits || 1) + 1,
        lastVisit: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      
      try {
        await updateDoc(doc(db, 'customers', existing.id), updatedCust);
        console.log("Updated existing customer in Firestore:", name);
      } catch (err) {
        console.error("Error updating customer in Firestore:", err);
      }
    } else {
      // Create new customer record
      const names = name.trim().split(' ');
      const initials = names.length > 1 ? (names[0][0] + names[1][0]).toUpperCase() : names[0].substring(0, 2).toUpperCase();

      const colors = [
        'bg-[#E8F1FF] text-[#007AFF]',
        'bg-[#EAF9EE] text-[#34C759]',
        'bg-[#FFF3E5] text-[#FF9500]',
        'bg-[#F5EBFF] text-[#AF52DE]',
        'bg-[#E6F9FA] text-[#00A2AD]',
        'bg-[#FFE5EC] text-[#FF2D55]',
        'bg-[#FFFDE6] text-[#D2C200]'
      ];
      const randomColor = colors[Math.floor(Math.random() * colors.length)];

      const resolvedBranch = (selectedBranch === 'all' ? (currentUser?.branch === 'all' ? 'main_branch' : currentUser?.branch) : selectedBranch) || 'main_branch';
      const branchChar = resolvedBranch === 'main_branch' ? 'K' : 'V';
      const cusPrefix = `CUS${branchChar}`;
      const matchingCustomers = customersList.filter((c: any) => c.id && c.id.startsWith(cusPrefix));
      let maxSeq = 0;
      matchingCustomers.forEach((c: any) => {
        const seqStr = c.id.substring(cusPrefix.length);
        const seqVal = parseInt(seqStr, 10);
        if (!isNaN(seqVal) && seqVal > maxSeq) {
          maxSeq = seqVal;
        }
      });
      const seqNum = String(maxSeq + 1).padStart(3, '0');
      const newCustId = `${cusPrefix}${seqNum}`;

      const newCust = {
        id: newCustId,
        name: name.trim(),
        phone: normalizedPhone,
        email: email.trim() || `${name.toLowerCase().replace(/\s+/g, '')}@email.com`,
        address: address.trim(),
        spent: spentAmt,
        status: 'Active',
        totalVisits: 1,
        lastVisit: new Date().toISOString(),
        initials,
        color: randomColor,
        branch: resolvedBranch,
        createdBy: currentUser?.staffId || currentUser?.id || 'STF002',
        createdByName: currentUser?.name || 'User',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      try {
        await setDoc(doc(db, 'customers', newCustId), newCust);
        console.log("Auto-saved new customer in Firestore:", name);
      } catch (err) {
        console.error("Error auto-saving customer in Firestore:", err);
      }
    }
  };

  // Handle sales addition
  const handleAddSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const effectiveName = isSaleNameEnabled ? newSaleName.trim() : (newSaleName.trim() || 'Walk-in Customer');
    const effectiveMobile = isSaleMobileEnabled ? newSaleMobile.trim() : (newSaleMobile.trim() || 'N/A');
    const effectiveAddress = isSaleAddressEnabled ? newSaleAddress.trim() : '';

    if (isSaleNameEnabled && !effectiveName) {
      setStatusMessage("Error: Please enter customer name or turn off Customer Name switch.");
      return;
    }
    if (isSaleMobileEnabled && (!effectiveMobile || effectiveMobile === 'N/A')) {
      setStatusMessage("Error: Please enter a 10-digit mobile number or turn off Mobile switch.");
      return;
    }

    let finalItems = [...newSaleItems];
    if (finalItems.length === 0 && newSaleModel.trim()) {
      // Auto-add the currently filled item to finalItems if any
      const unitPrice = Number(newSalePrice) || 0;
      const qty = Number(newSaleQuantity) || 1;
      const disc = Number(newSaleDiscount) || 0;
      const gstPercent = Number(newSaleGstPercent) || 0;
      const base = qty * unitPrice;
      const discounted = Math.max(0, base - disc);
      const gstAmt = discounted * (gstPercent / 100);
      const totalPrice = discounted + gstAmt;

      finalItems.push({
        productId: newSaleProductId || '',
        brand: newSaleBrand || 'Generic',
        model: newSaleModel,
        category: newSaleCategory,
        originalPrice: unitPrice,
        quantity: qty,
        discount: disc,
        gstPercent: gstPercent,
        price: totalPrice,
        imei: newSaleImei.trim(),
      });
    }

    if (finalItems.length === 0) {
      setStatusMessage("Error: Please select a product and add at least one item.");
      return;
    }
    
    const finalPrice = finalItems.reduce((sum, item) => sum + item.price, 0);
    const totalOriginalPrice = finalItems.reduce((sum, item) => sum + (item.originalPrice * item.quantity), 0);
    const totalDiscount = finalItems.reduce((sum, item) => sum + (item.discount || 0), 0);
    const totalQuantity = finalItems.reduce((sum, item) => sum + item.quantity, 0);

    const resolvedBranch = (selectedBranch === 'all' ? (currentUser?.branch === 'all' ? 'main_branch' : currentUser?.branch) : selectedBranch) || 'main_branch';
    const formattedDateWithTime = `${newSaleDate} ${new Date().toTimeString().substring(0, 5)}`;
    
    // Invoice Numbering: INVYYMMSS (e.g. INV260901, and resets to INV261001 for next month)
    const effectiveSaleDate = newSaleDate ? new Date(newSaleDate) : new Date();
    const yy = String(effectiveSaleDate.getFullYear()).slice(-2); // e.g. "26"
    const mm = String(effectiveSaleDate.getMonth() + 1).padStart(2, '0'); // e.g. "09"
    const invoicePrefix = `INV${yy}${mm}`; // e.g. "INV2609"
    
    // Find the next sequence number by filtering transactions starting with invoicePrefix
    const matchingSales = transactions.filter(t => t.id && (t.id.startsWith(invoicePrefix) || t.id.startsWith(`INV-${yy}${mm}`)));
    let maxSeq = 0;
    matchingSales.forEach(t => {
      const suffix = t.id.replace(new RegExp(`^INV-?${yy}${mm}-?`, 'i'), '');
      const seqVal = parseInt(suffix, 10);
      if (!isNaN(seqVal) && seqVal > maxSeq) {
        maxSeq = seqVal;
      }
    });
    const seqNum = String(maxSeq + 1).padStart(2, '0');
    const invoiceId = `${invoicePrefix}${seqNum}`; // e.g. "INV260901"

    const newTxn: Transaction = {
      id: invoiceId,
      date: formattedDateWithTime,
      model: finalItems.map(item => `${item.model} (x${item.quantity})`).join(', '),
      category: newSaleCategory,
      customerName: effectiveName,
      customerMobile: effectiveMobile,
      customerAddress: effectiveAddress,
      price: finalPrice,
      paymentMode: newSalePayment,
      branch: resolvedBranch as any,
      staffId: currentUser?.staffId || currentUser?.id || 'STF002',
      staffName: currentUser?.name || 'User',
      createdBy: currentUser?.staffId || currentUser?.id || 'STF002',
      createdByName: currentUser?.name || 'User',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      originalPrice: totalOriginalPrice,
      discount: totalDiscount,
      quantity: totalQuantity,
      gstPercent: finalItems[0]?.gstPercent || 0,
      imei: finalItems.map(item => item.imei).filter(Boolean).join(', '),
      txnId: newSaleTxnId,
      productId: finalItems.map(item => item.productId).filter(Boolean).join(', '),
      serviceJobId: sellingServiceJobId || '',
      advance: sellingServiceJobAdvance || 0,
      warranty: newSaleHasWarranty ? newSaleWarrantyDuration : 'No Warranty',
      items: finalItems
    };

    try {
      await setDoc(doc(db, 'transactions', newTxn.id), newTxn);
      
      // Trigger dynamic notification for sales
      await createNotification(
        'Sales',
        'New Sale Completed',
        `Invoice ${newTxn.id} generated for ${newTxn.customerName || 'Walk-in'}. ${newTxn.model} sold for ₹${newTxn.price.toLocaleString('en-IN')}.`,
        newTxn.branch || 'all',
        'all',
        'sales'
      );

      // Trigger dynamic notification for Sales Target crossing
      const currentSalesValueNum = Number(todaySalesValue) || 0;
      const salesTargetNum = Number(salesTarget) || 0;
      if (salesTargetNum > 0 && currentSalesValueNum < salesTargetNum && (currentSalesValueNum + finalPrice) >= salesTargetNum) {
        await createNotification(
          'Sales',
          'Daily Sales Target Achieved',
          `Outstanding! Today's branch sales target of ₹${salesTargetNum.toLocaleString('en-IN')} has been achieved successfully!`,
          newTxn.branch || 'all',
          'all',
          'sales'
        );
      }

      if (effectiveName && effectiveName !== 'Walk-in Customer' && effectiveMobile && effectiveMobile !== 'N/A') {
        await autoSaveCustomerIfNeeded(effectiveName, effectiveMobile, finalPrice, newSaleEmail, effectiveAddress);
      }

      // Deduct stock for all items
      for (const item of finalItems) {
        if (item.productId) {
          try {
            const targetProd = products.find(p => p.id === item.productId);
            if (targetProd) {
              const currentStock = Number(targetProd.stock) || 0;
              const newStock = Math.max(0, currentStock - item.quantity);
              await setDoc(doc(db, 'products', item.productId), { stock: newStock }, { merge: true });

              // Trigger low stock or out of stock notification
              if (newStock === 0) {
                await createNotification(
                  'Stock',
                  'Out of Stock',
                  `Product ${targetProd.name} (${targetProd.id}) is completely out of stock!`,
                  targetProd.branch || 'all',
                  'all',
                  'stock'
                );
              } else if (newStock <= 5) {
                await createNotification(
                  'Stock',
                  'Low Stock Alert',
                  `Product ${targetProd.name} (${targetProd.id}) is low in stock (${newStock} remaining).`,
                  targetProd.branch || 'all',
                  'all',
                  'stock'
                );
              }
            }
          } catch (stockErr) {
            console.error("Failed to update stock for item:", stockErr);
          }
        }
      }

      // Automatically update service job status to Completed if sold
      if (sellingServiceJobId) {
        try {
          const srvTxn = transactions.find(t => t.id === sellingServiceJobId);
          const timelineUpdates = prepareTimelineUpdateForStatusChange(srvTxn, 'Completed');

          await setDoc(doc(db, 'service_jobs', sellingServiceJobId), {
            serviceStatus: 'Completed',
            status: 'Completed',
            ...timelineUpdates,
            updatedAt: new Date().toISOString()
          }, { merge: true });

          await setDoc(doc(db, 'transactions', sellingServiceJobId), {
            status: 'Completed',
            ...timelineUpdates,
            updatedAt: new Date().toISOString()
          }, { merge: true });

          console.log(`Auto-updated service ${sellingServiceJobId} to Completed upon sale`);
        } catch (srvErr) {
          console.error("Failed to update sold service job status:", srvErr);
        }
      }

      // Requirement 4: Trigger Sales Saved Local Notification
      await notifySaleSaved(newTxn.id, newTxn.price || finalPrice, resolvedBranch, currentUser?.staffId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `transactions/${newTxn.id}`);
    }
    
    setIsAddSaleOpen(false);

    // Reset Form
    setNewSaleModel('');
    setNewSalePrice('');
    setNewSaleName('');
    setNewSaleMobile('');
    setNewSalePayment('UPI');
    setNewSaleBrand('');
    setNewSaleQuantity(1);
    setNewSaleDiscount('');
    setNewSaleGstPercent(0);
    setNewSaleHasWarranty(false);
    setNewSaleWarrantyDuration('1 Month');
    setNewSalePaidAmount('');
    setNewSaleSearchProduct('');
    setNewSaleProductId('');
    setNewSaleAddress('');
    setNewSaleImei('');
    setNewSaleTxnId('');
    setSellingServiceJobId(null);
    setSellingServiceJobAdvance(0);
    setNewSaleItems([]);

    // Show Confirmation Prompt Modal
    setSaleCreatedPromptModal(newTxn);
    setStatusMessage(`Sale saved successfully! Invoice #${newTxn.id}`);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  // Handle repair job addition
  const handleAddRepairSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const effectiveRepairName = isRepairNameEnabled ? newRepairName.trim() : (newRepairName.trim() || 'Walk-in Customer');
    const effectiveRepairMobile = isRepairMobileEnabled ? newRepairMobile.trim() : (newRepairMobile.trim() || 'N/A');
    const effectiveRepairAddress = isRepairAddressEnabled ? newServiceAddress.trim() : '';

    if (isRepairNameEnabled && !effectiveRepairName) {
      setStatusMessage("Error: Please enter Customer Name or turn off Customer Name switch.");
      return;
    }
    if (isRepairMobileEnabled && (!effectiveRepairMobile || effectiveRepairMobile === 'N/A')) {
      setStatusMessage("Error: Please enter Mobile Number or turn off Mobile switch.");
      return;
    }
    if (!newRepairModel) {
      setStatusMessage("Error: Please enter Model name.");
      return;
    }

    if (isPendingDeviceEnabled) {
      if (!originalReceivedDate) {
        setStatusMessage("Error: Original Received Date is required for Existing Pending Device.");
        return;
      }
      if (!pendingReason) {
        setStatusMessage("Error: Please select a Pending Reason for Existing Pending Device.");
        return;
      }
    }

    const resolvedBranch = (selectedBranch === 'all' ? (currentUser?.branch === 'all' ? 'main_branch' : currentUser?.branch) : selectedBranch) || 'main_branch';
    
    let jobSheetNumber = '';
    if (editingServiceId) {
      jobSheetNumber = editingServiceId;
    } else {
      jobSheetNumber = autoJobSheetNumber;
    }

    if (!jobSheetNumber) {
      let yymm = '';
      if (newRepairDate) {
        const parts = newRepairDate.split('-');
        if (parts.length === 3) {
          yymm = parts[0].slice(-2) + parts[1];
        }
      }
      if (!yymm) {
        const today = new Date();
        const yy = String(today.getFullYear()).slice(-2);
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        yymm = `${yy}${mm}`;
      }
      const prefix = `srv${yymm}`;
      let maxSeq = 0;
      transactions.forEach(t => {
        const checkId = t.serviceJobId || t.id || '';
        const currRegex = new RegExp(`^(?:srv|sr|sv|js)?[\\-_]?(?:[a-z])?${yymm}[\\-_]?(\\d+)`, 'i');
        const match = checkId.match(currRegex);
        if (match && match[1]) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxSeq) maxSeq = num;
        } else {
          const generalMatch = checkId.match(/^(?:srv|sr|sv|js)[\\-_]?0*(\\d+)$/i);
          if (generalMatch && generalMatch[1]) {
            const num = parseInt(generalMatch[1], 10);
            if (!isNaN(num) && num > maxSeq && num < 1000) maxSeq = num;
          }
        }
      });
      const seqNum = String(maxSeq + 1).padStart(2, '0');
      jobSheetNumber = `${prefix}${seqNum}${isPendingDeviceEnabled ? 'R' : ''}`;
    }

    const displayModel = newServiceBrand ? `${newServiceBrand} ${newRepairModel}` : newRepairModel;
    const formattedDateWithTime = `${newRepairDate} ${new Date().toTimeString().substring(0, 5)}`;
    
    // Compute Opening Service Entry metadata
    const entryType = isPendingDeviceEnabled ? 'Opening' : 'Normal';
    const isPendingEntry = isPendingDeviceEnabled;
    const importedDate = isPendingDeviceEnabled ? new Date().toISOString().split('T')[0] : '';
    const importedTime = isPendingDeviceEnabled ? new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '';

    // Auto customer ID
    const customerId = activeCustomerId === 'Auto Generate' ? (() => {
      const branchChar = resolvedBranch === 'main_branch' ? 'K' : 'V';
      const cusPrefix = `CUS${branchChar}`;
      const matchingCustomers = customersList.filter((c: any) => c.id && c.id.startsWith(cusPrefix));
      let maxSeq = 0;
      matchingCustomers.forEach((c: any) => {
        const seqStr = c.id.substring(cusPrefix.length);
        const seqVal = parseInt(seqStr, 10);
        if (!isNaN(seqVal) && seqVal > maxSeq) {
          maxSeq = seqVal;
        }
      });
      const seqNum = String(maxSeq + 1).padStart(3, '0');
      return `${cusPrefix}${seqNum}`;
    })() : activeCustomerId;

    const accessoriesList = Object.keys(newServiceAccessories)
      .filter(k => newServiceAccessories[k] === 'Yes');
    if (newServiceAccessoriesOthers.trim()) {
      accessoriesList.push(newServiceAccessoriesOthers.trim());
    }

    // Compress images before writing to Firestore to guarantee < 1MB limit per document
    let safeFrontImage = '';
    let safeBackImage = '';
    let safeDamageImage = '';
    try {
      safeFrontImage = newServiceFrontImage ? await compressImage(newServiceFrontImage, 500, 500, 0.5) : '';
      safeBackImage = newServiceBackImage ? await compressImage(newServiceBackImage, 500, 500, 0.5) : '';
      safeDamageImage = newServiceDamageImage ? await compressImage(newServiceDamageImage, 500, 500, 0.5) : '';
    } catch (imgErr) {
      console.warn("Image compression warning, using uncompressed or empty:", imgErr);
    }

    const jobData = {
      id: jobSheetNumber,
      jobSheetNumber,
      customerName: effectiveRepairName,
      mobileNumber: effectiveRepairMobile,
      customerId,
      address: effectiveRepairAddress,
      email: newServiceEmail,
      brand: newServiceBrand || 'Smart Device',
      model: newRepairModel,
      color: newServiceColor,
      imei1: newServiceImei,
      imei2: newServiceImei2,
      imeiNotAvailable: newServiceImeiNotAvailable,
      imeiReason: newServiceImeiNotAvailable ? newServiceImeiReason : '',
      imeiRemarks: newServiceImeiNotAvailable ? newServiceImeiRemarks : '',
      passwordPattern: newServicePasswordPattern,
      simReceived: newServiceSimReceived,
      memoryCardReceived: newServiceMemoryCardReceived,
      problemDescription: newRepairIssue,
      customerComplaint: newRepairIssue || newServiceRemarks || 'Pending Inspection',
      diagnosis: '',
      repairWork: '',
      partsUsed: '',
      repairCost: Number(newRepairPrice) || 0,
      statusHistory: [{
        id: `HIST_${Date.now()}`,
        status: newServiceStatus || 'Pending Inspection',
        date: new Date().toISOString(),
        technician: newServiceTechnician || 'Auto Assign',
        customerComplaint: newRepairIssue || newServiceRemarks || 'Pending Inspection',
        diagnosis: '',
        repairWork: '',
        repairCost: Number(newRepairPrice) || 0,
        partsUsed: '',
        updatedBy: currentUser?.name || 'Staff',
        notes: 'Service Job Registered'
      }],
      serviceType: newServiceType || 'Hardware Repair',
      priority: newServicePriority || 'Medium',
      accessories: accessoriesList,
      physicalCondition: newServicePhysical,
      estimatedCost: Number(newRepairPrice) || 0,
      advanceAmount: Number(newServiceAdvance) || 0,
      paymentStatus: newServicePaymentStatus,
      serviceStatus: newServiceStatus,
      expectedDeliveryDate: newServiceExpectedDelivery,
      technician: newServiceTechnician,
      remarks: newServiceRemarks,
      customerSignature: newServiceCustomerSignature,
      technicianSignature: newServiceTechnicianSignature,
      frontImage: safeFrontImage,
      backImage: safeBackImage,
      damageImage: safeDamageImage,
      branch: resolvedBranch,
      createdBy: currentUser?.staffId || currentUser?.id || 'STF002',
      createdByName: currentUser?.name || 'User',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: newServiceStatus,
      amount: Number(newRepairPrice) || 0,
      warranty: newServiceWarranty || 'No Warranty',
      entryType,
      isPendingEntry,
      originalReceivedDate: isPendingDeviceEnabled ? originalReceivedDate : '',
      pendingReason: isPendingDeviceEnabled ? pendingReason : '',
      importedDate,
      importedTime
    };

    // Construct the transaction object to write to transactions
    const newTxn: Transaction = {
      id: jobSheetNumber,
      date: formattedDateWithTime,
      model: displayModel,
      category: 'Service',
      customerName: effectiveRepairName,
      customerMobile: effectiveRepairMobile,
      price: Number(newRepairPrice) || 0,
      paymentMode: newRepairPayment,
      branch: resolvedBranch as any,
      staffId: currentUser?.staffId || currentUser?.id || 'STF002',
      staffName: currentUser?.name || 'User',
      createdBy: currentUser?.staffId || currentUser?.id || 'STF002',
      createdByName: currentUser?.name || 'User',
      status: newServiceStatus as any,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      imei: newServiceImei || '',
      imei2: newServiceImei2 || '',
      issue: newRepairIssue || '',
      customerComplaint: newRepairIssue || newServiceRemarks || 'Pending Inspection',
      diagnosis: '',
      repairWork: '',
      partsUsed: '',
      repairCost: Number(newRepairPrice) || 0,
      statusHistory: [{
        id: `HIST_${Date.now()}`,
        status: newServiceStatus || 'Pending Inspection',
        date: new Date().toISOString(),
        technician: newServiceTechnician || 'Auto Assign',
        customerComplaint: newRepairIssue || newServiceRemarks || 'Pending Inspection',
        diagnosis: '',
        repairWork: '',
        repairCost: Number(newRepairPrice) || 0,
        partsUsed: '',
        updatedBy: currentUser?.name || 'Staff',
        notes: 'Service Job Registered'
      }],
      serviceType: newServiceType || 'Hardware Repair',
      priority: newServicePriority || 'Medium',
      advance: Number(newServiceAdvance) || 0,
      remarks: newServiceRemarks || '',
      brand: newServiceBrand || '',
      color: newServiceColor || '',
      password: newServicePasswordPattern || '',
      accessoriesReceived: accessoriesList,
      physicalCondition: newServicePhysical as any,
      customerAddress: effectiveRepairAddress,
      customerEmail: newServiceEmail,
      customerId: customerId,
      expectedDelivery: newServiceExpectedDelivery,
      customerSignature: newServiceCustomerSignature,
      technicianSignature: newServiceTechnicianSignature,
      frontImage: safeFrontImage,
      backImage: safeBackImage,
      damageImage: safeDamageImage,
      technician: newServiceTechnician,
      warranty: newServiceWarranty || 'No Warranty',
      entryType,
      isPendingEntry,
      originalReceivedDate: isPendingDeviceEnabled ? originalReceivedDate : '',
      pendingReason: isPendingDeviceEnabled ? pendingReason : '',
      importedDate,
      importedTime
    };

    const initialTimeline = createInitialTimelineTimestamps(newServiceStatus || 'Pending');
    const jobDataWithTimeline = { ...jobData, ...initialTimeline };
    const newTxnWithTimeline = { ...newTxn, ...initialTimeline };

    try {
      await setDoc(doc(db, 'service_jobs', jobSheetNumber), jobDataWithTimeline).catch(err => console.warn('Firestore service_jobs write warning:', err));
      await setDoc(doc(db, 'transactions', jobSheetNumber), newTxnWithTimeline).catch(err => console.warn('Firestore transactions write warning:', err));

      // Trigger dynamic FCM & Local Notification
      await notifyServiceCreated(jobSheetNumber, effectiveRepairName, displayModel, resolvedBranch, currentUser?.staffId).catch(() => {});

      await autoSaveCustomerIfNeeded(effectiveRepairName, effectiveRepairMobile, Number(newRepairPrice) || 0, newServiceEmail, effectiveRepairAddress).catch(() => {});
    } catch (err: any) {
      console.warn("Firestore save warning in Create Service (continuing locally):", err);
    }

    setTransactions(prev => [...prev.filter(t => t.id !== newTxnWithTimeline.id), newTxnWithTimeline]);
    setServiceCreatedPromptModal(newTxn);
    if (editingServiceId) {
      setStatusMessage(`Service entry ${jobSheetNumber} updated successfully!`);
    } else {
      setStatusMessage(`Service entry ${jobSheetNumber} created successfully!`);
    }
    setTimeout(() => setStatusMessage(null), 4000);

    setIsAddRepairOpen(false);

    // Reset Form
    setNewRepairModel('');
    setNewServiceTechnician(currentUser?.name || 'Auto Assign');
    setNewRepairIssue('');
    setNewRepairPrice('');
    setNewRepairName('');
    setNewRepairMobile('');
    setNewServiceBrand('');
    setNewServiceImei('');
    setNewServiceType('');
    setNewServicePriority('');
    setNewServiceAdvance('');
    setNewServiceRemarks('');
    setNewServiceEmail('');
    setNewServiceAddress('');
    setNewServiceColor('');
    setNewServiceImei2('');
    setNewServiceImeiNotAvailable(false);
    setNewServiceImeiReason('');
    setNewServiceImeiRemarks('');
    setNewServicePasswordPattern('');
    setNewServiceSimReceived('No');
    setNewServiceMemoryCardReceived('No');
    setNewServiceAccessories({
      'Charger': 'No',
      'USB Cable': 'No',
      'Earphone': 'No',
      'SIM Tray Pin': 'No',
      'Back Cover': 'No',
      'Bill / Invoice': 'No',
    });
    setNewServiceAccessoriesOthers('');
    setNewServicePhysical({
      Display: 'Good',
      Touch: 'Good',
      BackPanel: 'Good',
      Camera: 'Good',
      Speaker: 'Good',
      Mic: 'Good',
      Buttons: 'Good',
      ChargingPort: 'Good',
    });
    setNewServicePaymentStatus('Pending');
    setNewServiceStatus('Pending');
    setNewServiceCustomerSignature('');
    setNewServiceTechnicianSignature('');
    setNewServiceFrontImage('');
    setNewServiceBackImage('');
    setNewServiceDamageImage('');
    setNewServiceDeviceInGoodCondition('Yes');
    setEditingServiceId(null);
  };

  // Handle product stock addition
  const handleAddProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName || !newProdPrice) {
      setStatusMessage("Error: Product name and price are required.");
      return;
    }

    const brandName = newProdName.trim().split(' ')[0] || 'Generic';
    const prefix = newProdCategory === 'Mobile Phones' ? 'MBL' : newProdCategory === 'Accessories' ? 'ACC' : newProdCategory === 'Parts & Tools' ? 'PRT' : 'OTH';
    const resolvedBranch = (selectedBranch === 'all' ? (currentUser?.branch === 'all' ? 'main_branch' : currentUser?.branch) : selectedBranch) || 'main_branch';
    const newProduct = {
      id: `${prefix}${Math.floor(1000000 + Math.random() * 9000000)}`,
      name: newProdName,
      category: newProdCategory,
      brand: brandName,
      price: Number(newProdPrice),
      stock: Number(newProdStock) || 10,
      createdBy: currentUser?.staffId || currentUser?.id || 'STF002',
      createdByName: currentUser?.name || 'User',
      branch: resolvedBranch,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setDoc(doc(db, 'products', newProduct.id), newProduct).catch(err => handleFirestoreError(err, OperationType.WRITE, `products/${newProduct.id}`));
    setIsAddProductOpen(false);

    // Reset Form
    setNewProdName('');
    setNewProdPrice('');
    setNewProdStock('25');

    setStatusMessage(`Product ${newProduct.name} successfully cataloged!`);
    setTimeout(() => setStatusMessage(null), 4500);
  };

  // Cycle Service status with service lifecycle compliance
  const handleCycleStatus = (txnId: string) => {
    const t = transactions.find(txn => txn.id === txnId);
    if (t && t.category === 'Service') {
      const statuses = ['Received', 'Checking', 'Repairing', 'Ready', 'Return', 'Failed', 'Delivered'];
      const currentStat = (t as any).currentStatus || t.status || 'Received';
      let currentIdx = statuses.indexOf(currentStat);
      if (currentIdx === -1) currentIdx = 0;
      const nextStatus = statuses[(currentIdx + 1) % statuses.length];
      
      const { updatePayload } = recordServiceStatusTransition(
        t,
        nextStatus,
        (t as any).repairResult,
        `Status cycled to ${nextStatus}`,
        currentUser?.name || 'Staff'
      );

      const updatedTxn = { ...t, ...updatePayload };
      
      Promise.all([
        setDoc(doc(db, 'transactions', txnId), updatedTxn, { merge: true }),
        setDoc(doc(db, 'service_jobs', txnId), updatePayload, { merge: true })
      ])
        .then(async () => {
          setStatusMessage(`Job ${txnId} status updated to ${nextStatus}!`);
          setTimeout(() => setStatusMessage(null), 3000);

          // Trigger dynamic notifications depending on status transitions
          await notifyServiceStatusChanged(
            txnId,
            nextStatus,
            t.customerName || 'Customer',
            t.model || 'Device',
            t.branch || 'all',
            t.technician || currentUser?.name || 'Staff'
          );
        })
        .catch(err => handleFirestoreError(err, OperationType.WRITE, `transactions_and_service_jobs/${txnId}`));
    }
  };

  // Calculate dynamic metrics on top of requested defaults
  const {
    addedTransactions,
    branchTransactions,
    branchAddedTxns,
    branchTodayTxns,
    addedSalesVal,
    addedServiceCount,
    currentSalesValue,
    todaySalesValue,
    currentServiceCount,
    currentStockCount,
    currentPendingCount,
    percentCompleted,
    todayUniqueCustomers
  } = useMemo(() => {
    const addedTransactions = transactions.filter(t => {
      const rawId = String(t.id || (t as any).serviceJobId || '').toUpperCase();
      const isSim = rawId.includes('SIM');
      if (isSim) return false;
      return (
        t.category === 'Service' ||
        rawId.startsWith('SRV') ||
        rawId.startsWith('TXN') ||
        rawId.startsWith('SER') ||
        rawId.startsWith('JOB') ||
        rawId.startsWith('SR') ||
        rawId.startsWith('SV') ||
        rawId.startsWith('IN') ||
        rawId.includes('-INV-')
      );
    });
    const branchTransactions = transactions.filter(t => selectedBranch === 'all' || t.branch === selectedBranch);
    const branchAddedTxns = addedTransactions.filter(t => selectedBranch === 'all' || t.branch === selectedBranch);

    const getTodayStr = () => {
      const d = new Date();
      const tzoffset = d.getTimezoneOffset() * 60000;
      return (new Date(Date.now() - tzoffset)).toISOString().slice(0, 10);
    };
    const tKey = getTodayStr();
    const branchTodayTxns = branchAddedTxns.filter(t => t.date && t.date.startsWith(tKey));

    const addedSalesVal = branchAddedTxns.filter(t => {
      const isInvoice = t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD'));
      return t.type === 'sale' || t.isSale || isInvoice || t.category === 'Sales' || t.category === 'Accessories';
    }).reduce((sum, t) => sum + t.price, 0);

    const grossTodaySalesValue = branchTodayTxns.filter(t => {
      const isInvoice = t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD'));
      const isSale = t.type === 'sale' || t.isSale || isInvoice || t.category === 'Sales' || t.category === 'Accessories';
      return isSale && (t.status as any) !== 'Cancelled';
    }).reduce((sum, t) => sum + (Number(t.price) || 0), 0);

    const todayReturnsAmt = getReturnsDeductionForDate(returnsList, tKey, selectedBranch, branchAddedTxns);
    const todaySalesValue = grossTodaySalesValue - todayReturnsAmt;

    const addedServiceCount = branchAddedTxns.filter(t => {
      const isInvoice = t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD'));
      const isSale = t.type === 'sale' || t.isSale || isInvoice;
      return !isSale && (t.category === 'Service' || String(t.id || '').toUpperCase().startsWith('SRV'));
    }).length;

    const currentSalesValue = addedSalesVal;
    const currentServiceCount = addedServiceCount;
    const currentStockCount = products.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);
    const currentPendingCount = branchAddedTxns.filter(t => {
      const isInvoice = t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD'));
      const isSale = t.type === 'sale' || t.isSale || isInvoice;
      return !isSale && (t.category === 'Service' || String(t.id || '').toUpperCase().startsWith('SRV')) && (t.status === 'Pending' || t.status === 'Checking' || t.status === 'Repairing');
    }).length;

    const percentCompleted = Math.min(100, Math.max(0, Math.round((todaySalesValue / (salesTarget || 1)) * 100)));

    const todayPhones = branchTodayTxns
      .filter(t => t.customerMobile && (t.status as any) !== 'Cancelled')
      .map(t => t.customerMobile.trim());
    const todayUniqueCustomers = new Set(todayPhones).size;

    return {
      addedTransactions,
      branchTransactions,
      branchAddedTxns,
      branchTodayTxns,
      addedSalesVal,
      addedServiceCount,
      currentSalesValue,
      todaySalesValue,
      currentServiceCount,
      currentStockCount,
      currentPendingCount,
      percentCompleted,
      todayUniqueCustomers
    };
  }, [transactions, selectedBranch, products, salesTarget, returnsList]);

  // Logout function
  const handleLogout = async () => {
    onLogout();
  };

  // Search Bill by ID Action
  const handleSearchBill = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = billSearchId.toUpperCase().trim();
    const found = transactions.find(t => t.id === cleanId || t.id.includes(cleanId));
    if (found) {
      setBillSearchResult(found);
    } else {
      setBillSearchResult(null);
      setStatusMessage("No invoice found with that ID.");
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  // Dynamic shopping cart calculations for Add Sale form
  const cartSubtotal = newSaleItems && newSaleItems.length > 0 
    ? newSaleItems.reduce((sum, item) => sum + (item.originalPrice * item.quantity), 0) 
    : (newSaleQuantity * (Number(newSalePrice) || 0));

  const cartDiscount = newSaleItems && newSaleItems.length > 0 
    ? newSaleItems.reduce((sum, item) => sum + (item.discount || 0), 0) 
    : (Number(newSaleDiscount) || 0);

  const cartGstAmount = newSaleItems && newSaleItems.length > 0 
    ? newSaleItems.reduce((sum, item) => {
        const discounted = Math.max(0, (item.originalPrice * item.quantity) - (item.discount || 0));
        return sum + (discounted * (item.gstPercent / 100));
      }, 0) 
    : (Math.max(0, cartSubtotal - cartDiscount) * (newSaleGstPercent / 100));

  const cartGrandTotal = newSaleItems && newSaleItems.length > 0 
    ? newSaleItems.reduce((sum, item) => sum + item.price, 0) 
    : (Math.max(0, cartSubtotal - cartDiscount) + cartGstAmount);

  const cartPaid = Number(newSalePaidAmount) || 0;
  const cartBalance = cartPaid > 0 ? (cartPaid - cartGrandTotal) : 0;
  const cartTotalItems = newSaleItems && newSaleItems.length > 0 
    ? newSaleItems.reduce((sum, item) => sum + item.quantity, 0) 
    : newSaleQuantity;

  // Dynamic Celestial calculations
  const nowForCelestial = new Date();
  const minsSinceMidnight = nowForCelestial.getHours() * 60 + nowForCelestial.getMinutes();
  const celestialStatus = minsSinceMidnight >= 375 && minsSinceMidnight < 900 
    ? 'day' 
    : (minsSinceMidnight >= 900 && minsSinceMidnight < 1095 ? 'sunset' : 'night');

  return (
    <div 
      className="w-full relative pb-32 min-h-screen font-sans text-neutral-900 overflow-x-clip bg-transparent"
    >

      {/* MOBILE APP PUSH NOTIFICATION BANNER REMOVED AS REQUESTED */}

      {/* TOP STATUS MESSAGE */}
      <AnimatePresence>
        {statusMessage && (
          <motion.div 
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 16 }}
            exit={{ opacity: 0, y: -50 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-sm"
          >
            <div className="bg-white border border-neutral-200 shadow-lg rounded-2xl p-4 flex items-start gap-3.5 text-left">
              <div className="w-5 h-5 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 text-xs mt-0.5 shrink-0 select-none">
                ✓
              </div>
              <div className="flex-1">
                <p className="text-xs font-bold text-neutral-800 leading-tight">Notification</p>
                <p className="text-[11px] text-neutral-500 mt-1 font-semibold">{statusMessage}</p>
              </div>
              <button 
                onClick={() => setStatusMessage(null)}
                className="text-neutral-400 hover:text-neutral-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* SIDE DRAWER - EXACT REFERENCE DESIGN */}
      {/* ========================================================= */}
      <NavigationDrawer
        isOpen={isSideDrawerOpen}
        onClose={() => setIsSideDrawerOpen(false)}
        activeTab={activeTab}
        isAttendanceLogsOpen={isAttendanceLogsOpen}
        isLeaderboardOpen={isLeaderboardOpen}
        currentUser={currentUser}
        logoUrl={logoUrl}
        onOpenPhotoChange={() => setIsProfilePhotoModalOpen(true)}
        onNavigate={(tab) => {
          setIsSideDrawerOpen(false);
          if (tab === 'leaderboard') {
            setIsAttendanceLogsOpen(false);
            setIsLeaderboardOpen(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else if (tab === 'attendance') {
            setIsAttendanceLogsOpen(true);
          } else if (tab === 'home') {
            setIsAttendanceLogsOpen(false);
            setActiveTab('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else if (tab === 'sales') {
            setIsAttendanceLogsOpen(false);
            setActiveTab('sales');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else if (tab === 'service') {
            setIsAttendanceLogsOpen(false);
            setActiveTab('service');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else if (tab === 'stock') {
            setIsAttendanceLogsOpen(false);
            setActiveTab('stock');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else if (tab === 'needs') {
            setIsAttendanceLogsOpen(false);
            setActiveTab('needs');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else if (tab === 'customers') {
            setIsAttendanceLogsOpen(false);
            setActiveTab('customers');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else if (tab === 'profile' || tab === 'settings') {
            setIsAttendanceLogsOpen(false);
            setActiveTab('profile');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            setIsAttendanceLogsOpen(false);
            setActiveTab(tab as any);
          }
        }}
      />

      <div 
        style={{ display: (isAttendanceLogsOpen || isAddSaleOpen || isAddRepairOpen) ? 'none' : 'block' }}
        className={`w-full ${activeTab === 'home' || activeTab === 'sales' || activeTab === 'service' || activeTab === 'stock' || activeTab === 'needs' || activeTab === 'customers' || activeTab === 'profile' || activeTab === 'notifications' ? 'p-0' : 'px-4 sm:px-6 md:px-8 lg:px-12 pt-6'} pb-24 relative z-10 space-y-6`}
      >
        
        {/* ========================================================= */}
        {/* TOP APP BAR (Shown on non-home, non-sales, non-service, non-stock, non-needs, non-customers, non-profile tabs) */}
        {/* ========================================================= */}
        {activeTab !== 'home' && activeTab !== 'sales' && activeTab !== 'service' && activeTab !== 'stock' && activeTab !== 'needs' && activeTab !== 'customers' && activeTab !== 'profile' && activeTab !== 'notifications' && (
          <div className="relative flex items-center justify-between py-2 select-none gap-2 min-h-[56px]">
            {/* Left Menu Button & Countdown Timer */}
            <div className="flex items-center gap-2 shrink-0 z-10">
              <button onClick={() => setIsSideDrawerOpen(true)} className="w-10 h-10 rounded-full bg-white border border-neutral-200 shadow-sm flex items-center justify-center text-neutral-800 hover:scale-105 active:scale-95 transition-all cursor-pointer">
                <Menu size={20} strokeWidth={2.5} />
              </button>
              
              <SessionCountdown onLogout={onLogout} />
            </div>

            {/* Logo element - Dead Centered */}
            <div className="absolute left-1/2 -translate-x-1/2 flex items-center justify-center pointer-events-none z-0">
              <img 
                src={logoUrl} 
                alt="A1 MOBILES" 
                className="object-contain max-h-[52px] sm:max-h-[56px] drop-shadow-xs" 
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* Right Side Buttons */}
            <div className="flex items-center gap-2 shrink-0 z-10 ml-auto">
              {/* ADMIN BRANCH SELECTOR (Visible across ALL pages for Admin) */}
              {currentUser?.role === 'admin' && (
                <div className="flex items-center gap-1.5 bg-white border border-neutral-200/90 px-2.5 py-1.5 rounded-full shadow-xs hover:border-[#E30613] transition-all cursor-pointer text-xs font-black shrink-0">
                  <Package size={14} className="text-[#E30613] shrink-0" />
                  <select 
                    value={selectedBranch}
                    onChange={(e) => setSelectedBranch(e.target.value as any)}
                    className="bg-transparent font-extrabold text-neutral-800 text-[10.5px] outline-none appearance-none cursor-pointer pr-1 uppercase tracking-wider font-mono"
                    title="Select Branch"
                  >
                    <option value="all">All Branches</option>
                    <option value="main_branch">Koliyanur</option>
                    <option value="branch_2">Valavanur</option>
                  </select>
                </div>
              )}

              <button 
                onClick={() => setActiveTab('notifications')}
                className="w-10 h-10 rounded-full bg-white border border-neutral-200 shadow-sm flex items-center justify-center text-neutral-800 relative hover:scale-105 active:scale-95 transition-all cursor-pointer shrink-0"
                title="Notifications"
              >
                <Bell size={18} />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-[#FF3B30] text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-md animate-bounce border-2 border-white">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>

              <button
                onClick={onLogout}
                title="Logout"
                className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 text-[#FF3B30] hover:bg-[#FF3B30] hover:text-white shadow-sm flex items-center justify-center hover:scale-105 active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <LogOut size={18} strokeWidth={2.5} />
              </button>

              {/* User Profile Avatar Cutout */}
              <div 
                onClick={() => setActiveTab('profile')}
                className="w-10 h-10 rounded-full border-2 border-white shadow-md overflow-hidden shrink-0 bg-neutral-100 hover:scale-105 transition-all cursor-pointer"
                title="View Settings / Profile"
              >
                <img 
                  src={currentUser?.profileImage || getProfileCutout(currentUser)} 
                  alt={currentUser?.name || 'User Profile'} 
                  className="w-full h-full object-cover"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 1: HOME VIEW - EXACT REFERENCE DESIGN (PRESERVED)     */}
        {/* ========================================================= */}
        <div style={{ display: activeTab === 'home' ? 'block' : 'none' }}>
          <HomeDashboardView
            currentUser={currentUser}
            transactions={transactions}
            products={products}
            customersList={customersList}
            selectedBranch={selectedBranch}
            setSelectedBranch={setSelectedBranch}
            onNavigate={(tab) => {
              if (tab === 'attendance') {
                setIsAttendanceLogsOpen(true);
              } else if (tab === 'menu' || tab === 'more') {
                setIsSideDrawerOpen(true);
              } else if (tab === 'profile' || tab === 'performance') {
                setIsUserPerformancePopupOpen(true);
              } else if (tab === 'staff-performance') {
                setIsStaffPerformanceOpen(true);
              } else if (tab === 'leaderboard') {
                setIsLeaderboardOpen(true);
              } else {
                setActiveTab(tab as any);
              }
            }}
            onOpenStaffPerformance={(staffId) => {
              if (staffId) {
                setSelectedPerformanceStaffId(staffId);
              }
              setIsStaffPerformanceOpen(true);
            }}
            onOpenNewSale={() => setIsAddSaleOpen(true)}
            onOpenNewService={() => setIsAddRepairOpen(true)}
            onOpenQuickSearch={() => setIsSearchOverlayOpen(true)}
            onOpenCreateNeed={() => {
              setOpenCreateNeedOnTab(true);
              setActiveTab('needs');
            }}
            onOpenAddStock={() => {
              setActiveTab('stock');
              setIsAddProductOpen(true);
            }}
            onOpenAddCustomer={() => {
              setCustomerInitialMode('new');
              setActiveTab('customers');
            }}
            onSelectService={(service) => {
              if (setShowJobSheet) {
                setShowJobSheet(service);
              }
            }}
            onLogout={onLogout}
            attendanceStatus={attendanceStatus}
            checkInTime={checkInTime}
            checkOutTime={checkOutTime}
            elapsedMinutes={elapsedMinutes}
            totalWorkedMinutes={totalWorkedMinutes}
            handleCheckIn={handleCheckIn}
            handleCheckOut={handleCheckOut}
            handleLeave={handleLeave}
            todaySalesValue={todaySalesValue}
            salesTarget={salesTarget}
            unreadCount={unreadNotifications.length}
            attendanceRecords={attendanceRecords}
            notifications={visibleNotifications}
            onSelectNotification={(notifId) => {
              setHighlightedNotificationId(notifId);
              setActiveTab('notifications');
            }}
          />
        </div>

        {/* ========================================================= */}
        {/* TAB 2: SALES REGISTER VIEW (PRESERVED)                    */}
        {/* ========================================================= */}
        <div style={{ display: activeTab === 'sales' ? 'block' : 'none' }}>
          <SalesTabView
            transactions={transactions}
            currentUser={currentUser}
            selectedBranch={selectedBranch}
            setSelectedBranch={setSelectedBranch}
            setIsAddSaleOpen={(open) => {
              if (!open) setEditingSale(null);
              setIsAddSaleOpen(open);
            }}
            setIsPrintBillOpen={setIsPrintBillOpen}
            setShowReceipt={setShowReceipt}
            setSalesReturnInvoice={setSalesReturnInvoice}
            setConfirmModal={setConfirmModal}
            setStatusMessage={setStatusMessage}
            setActiveTab={setActiveTab}
            onLogout={onLogout}
            unreadNotificationsCount={unreadNotifications.length}
            onOpenNotifications={() => setActiveTab('notifications')}
            onOpenTeamHub={() => setActiveTab('team')}
            onOpenMenu={() => setIsSideDrawerOpen(true)}
            onEditSale={handleEditSale}
            onDeleteSale={handleDeleteSale}
          />
        </div>

        {/* ========================================================= */}
        {/* TAB 3: SERVICES VIEW (PRESERVED - INSTANT RESTORATION)    */}
        {/* ========================================================= */}
        <div style={{ display: activeTab === 'service' ? 'block' : 'none' }}>
          <ServiceTabView
            branchAddedTxns={branchAddedTxns}
            transactions={transactions}
            setTransactions={setTransactions}
            setIsAddRepairOpen={setIsAddRepairOpen}
            setShowJobSheet={setShowJobSheet}
            handleCycleStatus={handleCycleStatus}
            setStatusMessage={setStatusMessage}
            setConfirmModal={setConfirmModal}
            setShowReceipt={setShowReceipt}
            currentUser={currentUser}
            selectedBranch={selectedBranch}
            setSelectedBranch={setSelectedBranch}
            setActiveTab={setActiveTab}
            unreadNotificationsCount={unreadNotifications.length}
            onOpenNotifications={() => setActiveTab('notifications')}
            onOpenMenu={() => setIsSideDrawerOpen(true)}
            onNewService={() => {
              setEditingServiceId(null);
              setIsAddRepairOpen(true);
            }}
            onEditService={(txn) => startEditingService(txn)}
            onOpenStaffPerformance={() => setIsStaffPerformanceOpen(true)}
          />
        </div>

        {/* ========================================================= */}
        {/* TAB 4: STOCK / INVENTORY VIEW (DESIGN MATCHING UPLOADED IMAGE WITH GLASS EFFECTS) */}
        {/* ========================================================= */}
        {activeTab === 'stock' && (
          <div className="space-y-5 select-none text-left">
            {isEditProductOpen && selectedProduct ? (
              <ProductEditForm
                selectedProduct={selectedProduct}
                setSelectedProduct={setSelectedProduct}
                setIsEditProductOpen={setIsEditProductOpen}
                editProductCategory={editProductCategory}
                setEditProductCategory={setEditProductCategory}
                editProductSubCategory={editProductSubCategory}
                setEditProductSubCategory={setEditProductSubCategory}
                editProductBrand={editProductBrand}
                setEditProductBrand={setEditProductBrand}
                editProductName={editProductName}
                setEditProductName={setEditProductName}
                editProductPurchasePrice={editProductPurchasePrice}
                setEditProductPurchasePrice={setEditProductPurchasePrice}
                editProductSalePrice={editProductSalePrice}
                setEditProductSalePrice={setEditProductSalePrice}
                editProductQuantity={editProductQuantity}
                setEditProductQuantity={setEditProductQuantity}
                editProductSupplier={editProductSupplier}
                setEditProductSupplier={setEditProductSupplier}
                editProductBarcode={editProductBarcode}
                setEditProductBarcode={setEditProductBarcode}
                editProductNotes={editProductNotes}
                setEditProductNotes={setEditProductNotes}
                editProductImage={editProductImage}
                setEditProductImage={setEditProductImage}
                editProductImageFile={editProductImageFile}
                setEditProductImageFile={setEditProductImageFile}
                isUploadingImage={isUploadingImage}
                setIsUploadingImage={setIsUploadingImage}
                imageUploadProgress={imageUploadProgress}
                setImageUploadProgress={setImageUploadProgress}
                uploadProductImageToStorage={uploadProductImageToStorage}
                db={db}
                doc={doc}
                setDoc={setDoc}
                setStatusMessage={setStatusMessage}
                ChevronLeft={ChevronLeft}
                Lock={Lock}
                Building={Building}
                Tag={Tag}
                Smartphone={Smartphone}
                Package={Package}
                Users={Users}
                Barcode={Barcode}
                FileText={FileText}
                Check={Check}
                ImageIcon={ImageIcon}
              />
            ) : selectedProduct ? (
              <ProductDetailsView
                selectedProduct={selectedProduct}
                setSelectedProduct={setSelectedProduct}
                startEditingProduct={startEditingProduct}
                deleteDoc={deleteDoc}
                deleteProductImage={deleteProductImage}
                db={db}
                doc={doc}
                setConfirmModal={setConfirmModal}
                setStatusMessage={setStatusMessage}
                handleFirestoreError={handleFirestoreError}
                OperationType={OperationType}
                ChevronLeft={ChevronLeft}
                Package={Package}
                Edit2={Edit2}
                Trash2={Trash2}
              />
            ) : isAddProductOpen ? (
              <AddStockMobilePage
                onBack={() => setIsAddProductOpen(false)}
                existingProducts={products}
                currentUserBranch={currentUser?.branch || selectedBranch}
                isSaving={isUploadingImage}
                onSave={async (formData) => {
                  setIsUploadingImage(true);
                  setImageUploadProgress(0);
                  let uploadFailed = false;
                  try {
                    let imageUrl = '';
                    if (formData.imageFile) {
                      try {
                        imageUrl = await uploadProductImageToStorage(formData.sku, formData.imageFile);
                      } catch (uploadErr: any) {
                        console.warn("Storage upload failed or timed out, falling back to compressed local Base64:", uploadErr);
                        imageUrl = formData.imagePreview || '';
                        uploadFailed = true;
                        setStatusMessage("Warning: Saved image locally (Firebase Storage offline/disabled)");
                        setTimeout(() => setStatusMessage(null), 5000);
                      }
                    } else if (formData.imagePreview) {
                      imageUrl = formData.imagePreview;
                    }

                    const p = { 
                      id: formData.sku, 
                      name: formData.name, 
                      category: formData.category, 
                      subCategory: formData.subCategory || '',
                      brand: (formData.subCategory || formData.category || 'GENERIC').toUpperCase(), 
                      price: Number(formData.sellingPrice) || 0, 
                      purchasePrice: Number(formData.purchasePrice) || 0,
                      stock: Number(formData.currentStock) || 0,
                      minStock: Number(formData.minStockLevel) || 5,
                      unit: formData.unit || 'Pieces',
                      supplier: formData.supplierName || '',
                      barcode: formData.sku,
                      notes: formData.description || formData.notes || '',
                      imageUrl: imageUrl,
                      image: imageUrl,
                      createdBy: currentUser?.staffId || currentUser?.id || 'STF001',
                      createdByName: currentUser?.name || 'Staff',
                      branch: formData.branch || (currentUser?.branch || 'main_branch'),
                      createdAt: new Date().toISOString()
                    };

                    await setDoc(doc(db, 'products', p.id), p);
                    
                    // Trigger dynamic notification for new stock
                    notifyStockAdded(p.name, p.stock, p.branch || 'all', currentUser?.staffId, p.id).catch(() => {});
                    if (!uploadFailed) {
                      setStatusMessage(`Product "${p.name}" added successfully!`); 
                      setTimeout(() => setStatusMessage(null), 3000);
                    }
                    setIsAddProductOpen(false);
                  } catch (err: any) {
                    setStatusMessage("Save failed: " + err.message);
                    setTimeout(() => setStatusMessage(null), 4000);
                  } finally {
                    setIsUploadingImage(false);
                  }
                }}
              />
            ) : (
              <StockMobilePage
                products={products}
                currentUser={currentUser}
                selectedBranch={selectedBranch}
                setSelectedBranch={setSelectedBranch}
                onBack={() => navigateBack()}
                onOpenMenu={() => setIsSideDrawerOpen(true)}
                onAddStock={() => {
                  const defaultBranch = (selectedBranch === 'all' 
                    ? (currentUser?.branch === 'all' ? 'main_branch' : currentUser?.branch) 
                    : selectedBranch) || 'main_branch';
                  setNewStockBranch(defaultBranch as any);
                  setIsAddProductOpen(true);
                }}
                onSelectProduct={(p) => setSelectedProduct(p)}
                onDeleteProduct={(productId, productName) => {
                  setConfirmModal({
                    isOpen: true,
                    title: 'Delete Product',
                    message: `Are you sure you want to delete stock item ${productName}?`,
                    onConfirm: async () => {
                      try {
                        await deleteDoc(doc(db, 'products', productId));
                        await deleteProductImage(productId);
                        setStatusMessage(`Successfully deleted product ${productName}`);
                        setTimeout(() => setStatusMessage(null), 3000);
                      } catch (err) {
                        handleFirestoreError(err, OperationType.WRITE, `products/${productId}`);
                      }
                      setConfirmModal(null);
                    }
                  });
                }}
              />
            )}
          </div>
        )}
        {activeTab === 'profile' && (
          <SettingsPage
            currentUser={currentUser}
            setCurrentUser={setCurrentUser}
            onBack={() => navigateBack()}
            onNavigate={(tab) => {
              if (tab === 'home') navigateBack();
              else if (tab === 'sales') setActiveTab('sales');
              else if (tab === 'service' || tab === 'services') setActiveTab('service');
              else if (tab === 'attendance') setIsAttendanceLogsOpen(true);
              else if (tab === 'notifications') setActiveTab('notifications');
              else if (tab === 'menu') setIsSideDrawerOpen(true);
              else setActiveTab(tab as any);
            }}
            onLogout={onLogout}
            setStatusMessage={setStatusMessage}
            unreadCount={unreadNotifications.length}
          />
        )}

        {activeTab === 'needs' && (
          <NeedsMobilePage 
            currentUser={currentUser} 
            selectedBranch={selectedBranch}
            setSelectedBranch={setSelectedBranch}
            onBack={() => navigateBack()}
            onOpenMenu={() => setIsSideDrawerOpen(true)}
            initialOpenCreate={openCreateNeedOnTab}
            onCloseCreate={() => setOpenCreateNeedOnTab(false)}
          />
        )}

        {activeTab === 'customers' && (
          <CustomerDetailsPage
            currentUser={currentUser}
            selectedBranch={selectedBranch}
            transactions={transactions}
            initialMode={customerInitialMode}
            onBack={() => {
              setCustomerInitialMode('existing');
              navigateBack();
            }}
            onOpenMenu={() => setIsSideDrawerOpen(true)}
            onSelectCustomer={(cust) => {
              setStatusMessage(`Selected customer: ${cust.name} (${cust.phone})`);
              setTimeout(() => setStatusMessage(null), 3000);
            }}
            setStatusMessage={setStatusMessage}
          />
        )}

        {activeTab === 'team' && (
          <TeamHub currentUser={currentUser} />
        )}

        {activeTab === 'notifications' && (
          <NotificationCenter
            currentUser={currentUser}
            notifications={notifications}
            visibleNotifications={visibleNotifications}
            unreadNotifications={unreadNotifications}
            markAsRead={markAsRead}
            markAllAsRead={markAllAsRead}
            deleteNotification={deleteNotification}
            clearAllNotifications={clearAllNotifications}
            setActiveTab={(tab: string) => {
              if (tab === 'attendance') {
                setIsAttendanceLogsOpen(true);
              } else {
                setActiveTab(tab as any);
              }
            }}
            setShowReceipt={setShowReceipt}
            setShowJobSheet={setShowJobSheet}
            transactions={transactions}
            onBack={() => navigateBack()}
            highlightedNotificationId={highlightedNotificationId}
            onClearHighlightedNotification={() => setHighlightedNotificationId(null)}
          />
        )}

      </div>

      {/* ========================================================= */}
      {/* DIALOG 1: NEW SALE MOBILE OVERLAY (100% MATCH TO UPLOADED DESIGN) */}
      {/* ========================================================= */}
      <NewSaleMobilePage
        isOpen={isAddSaleOpen}
        onClose={() => {
          setIsAddSaleOpen(false);
          setEditingSale(null);
        }}
        transactions={transactions}
        products={products}
        customers={customersList}
        currentUser={currentUser}
        selectedBranch={selectedBranch}
        todaySalesValue={todaySalesValue}
        salesTarget={salesTarget}
        editingSale={editingSale}
        autoSaveCustomerIfNeeded={autoSaveCustomerIfNeeded}
        onSaleCompleted={(newTxn) => {
          setEditingSale(null);
          setTransactions((prev) => {
            let updated = [newTxn, ...prev.filter((t) => t.id !== newTxn.id)];
            if (newTxn.items && Array.isArray(newTxn.items)) {
              const serviceItems = newTxn.items.filter((item: any) => item.isService || item.serviceId || item.category === 'Service');
              if (serviceItems.length > 0) {
                const serviceMap = new Map<string, any>();
                serviceItems.forEach((it: any) => {
                  const sId = it.serviceId || it.id?.replace(/^service-/, '');
                  if (sId) serviceMap.set(sId, it);
                  if (it.sku) serviceMap.set(it.sku, it);
                });

                updated = updated.map((t) => {
                  const matchedItem = serviceMap.get(t.id) || serviceMap.get((t as any).serviceJobId);
                  if (matchedItem) {
                    const normOrigStatus = normalizeServiceStatus(matchedItem.serviceStatus || t.status || t.currentStatus);
                    const isFailed = normOrigStatus === 'Failed' || String(matchedItem.name || '').includes('[FAILED]');
                    const newStatus = isFailed ? 'Returned' : 'Delivered';

                    return {
                      ...t,
                      status: newStatus,
                      currentStatus: newStatus,
                      paymentStatus: 'Paid',
                      saleInvoiceId: newTxn.id,
                      updatedAt: new Date().toISOString(),
                      ...(isFailed ? {
                        returnedAt: new Date().toISOString(),
                        returnedBy: t.technician || newTxn.staffName || 'Administrator',
                        returnReason: 'Processed/Returned via Sale Entry'
                      } : {
                        deliveryDate: newTxn.date,
                        deliveredAt: new Date().toISOString(),
                        deliveredBy: t.technician || newTxn.staffName || 'Administrator'
                      })
                    };
                  }
                  return t;
                });
              }
            }
            return updated;
          });
          setIsAddSaleOpen(false);
          setStatusMessage(`Sale completed successfully! Invoice #${newTxn.id}`);
          setTimeout(() => setStatusMessage(null), 3500);
        }}
        setStatusMessage={setStatusMessage}
      />

      {/* ========================================================= */}
      {/* DIALOG 2: NEW SERVICE MOBILE OVERLAY (100% MATCH TO UPLOADED DESIGN) */}
      {/* ========================================================= */}
      <NewServiceMobilePage
        isOpen={isAddRepairOpen}
        onClose={() => setIsAddRepairOpen(false)}
        transactions={transactions}
        customersList={customersList}
        currentUser={currentUser}
        selectedBranch={selectedBranch}
        autoJobSheetNumber={autoJobSheetNumber}
        editingServiceId={editingServiceId}
        statusMessage={statusMessage}
        setStatusMessage={setStatusMessage}
        onServiceCreated={(newJob) => {
          setTransactions((prev) => [newJob, ...prev.filter((t) => t.id !== newJob.id)]);
        }}
        onSubmit={() => {
          setIsAddRepairOpen(false);
        }}
        onClear={() => {
          setNewRepairModel('');
          setNewServiceTechnician(currentUser?.name || 'Auto Assign');
          setNewRepairIssue('');
          setNewRepairPrice('');
          setNewRepairName('');
          setNewRepairMobile('');
          setNewServiceBrand('');
          setNewServiceImei('');
          setNewServiceType('');
          setNewServicePriority('');
          setNewServiceWarranty('No Warranty');
          setNewServiceAdvance('');
          setNewServiceRemarks('');
          setNewServiceEmail('');
          setNewServiceAddress('');
          setNewServiceColor('');
          setNewServiceImei2('');
          setNewServiceImeiNotAvailable(false);
          setNewServiceImeiReason('');
          setNewServiceImeiRemarks('');
          setNewServicePasswordPattern('');
          setNewServiceSimReceived('No');
          setNewServiceMemoryCardReceived('No');
          setIsPendingDeviceEnabled(false);
          setOriginalReceivedDate('');
          setPendingReason('');
          setNewServiceAccessories({
            'Charger': 'No',
            'USB Cable': 'No',
            'Earphone': 'No',
            'SIM Tray Pin': 'No',
            'Back Cover': 'No',
            'Bill / Invoice': 'No',
          });
          setNewServiceAccessoriesOthers('');
          setNewServicePhysical({
            Display: 'Good',
            Touch: 'Good',
            BackPanel: 'Good',
            Camera: 'Good',
            Speaker: 'Good',
            Mic: 'Good',
            Buttons: 'Good',
            ChargingPort: 'Good',
          });
          setNewServicePaymentStatus('Pending');
          setNewServiceStatus('Pending Inspection');
          setNewServiceCustomerSignature('');
          setNewServiceTechnicianSignature('');
          setNewServiceDeviceInGoodCondition('Yes');
          setNewServiceFrontImage('');
          setNewServiceBackImage('');
          setNewServiceDamageImage('');
        }}
      />

      {/* ========================================================= */}
      {/* DIALOG 2B: EDIT SERVICE MOBILE OVERLAY (100% MATCH TO REFERENCE) */}
      {/* ========================================================= */}
      <EditServiceMobilePage
        isOpen={isEditServiceMobileOpen}
        onClose={() => {
          setIsEditServiceMobileOpen(false);
          setEditingServiceTxn(null);
        }}
        serviceData={editingServiceTxn}
        transactions={transactions}
        customersList={customersList}
        currentUser={currentUser}
        selectedBranch={selectedBranch}
        statusMessage={statusMessage}
        setStatusMessage={setStatusMessage}
        onServiceUpdated={(updated) => {
          setTransactions((prev) => [updated, ...prev.filter((t) => t.id !== updated.id)]);
        }}
        onServiceDeleted={(deletedId) => {
          setTransactions((prev) => prev.filter((t) => t.id !== deletedId));
        }}
        onViewJobSheet={(txn) => {
          setShowJobSheet(txn);
        }}
      />

      {/* ========================================================= */}
      {/* DIALOG 5: PRINT BILL OVERLAY */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isPrintBillOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-neutral-950/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="bg-white border border-neutral-200 shadow-2xl rounded-t-[32px] sm:rounded-[32px] w-full max-w-md p-6 space-y-4 text-left max-h-[85vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center pb-2 select-none border-b border-white/20">
                <h3 className="text-sm font-black text-[#1C1C1E] uppercase tracking-widest">A1 MOBILES Invoice Desk</h3>
                <button onClick={() => { setIsPrintBillOpen(false); setBillSearchResult(null); setBillSearchId(''); }} className="w-7 h-7 bg-white/25 hover:bg-white/40 text-neutral-600 rounded-full flex items-center justify-center cursor-pointer border border-white/40 shadow-sm">
                  <X size={12} />
                </button>
              </div>

              <form onSubmit={handleSearchBill} className="space-y-3 pt-2">
                <label className="block text-[8px] font-black text-neutral-400 uppercase tracking-widest mb-1">Enter Transaction / Invoice ID</label>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    placeholder="e.g. TXN10001" 
                    value={billSearchId}
                    onChange={(e) => setBillSearchId(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 bg-white border border-neutral-200 rounded-xl text-xs font-semibold uppercase focus:outline-none focus:border-neutral-300 transition-all text-[#1C1C1E]"
                  />
                  <button 
                    type="submit"
                    className="px-4 bg-neutral-950 text-white text-[10px] font-black uppercase rounded-xl hover:bg-neutral-900 transition-colors cursor-pointer"
                  >
                    Search
                  </button>
                </div>
              </form>

              {billSearchResult ? (
                <div className="bg-neutral-50 border border-neutral-200 p-5 rounded-2xl shadow-inner space-y-4">
                  <div className="text-center pb-3 border-b border-dashed border-white/30">
                    <h4 className="text-sm font-black text-neutral-800">A1 MOBILES</h4>
                    <p className="text-[9px] text-neutral-400 font-bold mt-0.5">{billSearchResult.branch}</p>
                    <p className="text-[8px] text-neutral-400 font-semibold">{billSearchResult.date}</p>
                  </div>
                  
                  <div className="space-y-2 text-xs text-[#1C1C1E]">
                    <div className="flex justify-between">
                      <span className="text-neutral-500 font-bold">Invoice ID:</span>
                      <span className="font-mono font-black">{billSearchResult.id}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500 font-bold">Client Name:</span>
                      <span className="font-black">{billSearchResult.customerName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500 font-bold">Mobile No:</span>
                      <span className="font-mono">{billSearchResult.customerMobile}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500 font-bold">Details:</span>
                      <span className="font-black text-neutral-800">{billSearchResult.model}</span>
                    </div>
                    {billSearchResult.quantity && (
                      <div className="flex justify-between">
                        <span className="text-neutral-500 font-bold">Quantity:</span>
                        <span className="font-black text-neutral-800">{billSearchResult.quantity}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-neutral-500 font-bold">Type:</span>
                      <span className="font-bold uppercase text-[9px]">{billSearchResult.category}</span>
                    </div>
                    {billSearchResult.originalPrice && billSearchResult.discount ? (
                      <>
                        <div className="flex justify-between">
                          <span className="text-neutral-500 font-bold">Original Unit Price:</span>
                          <span className="font-mono font-bold text-neutral-400 line-through">₹{billSearchResult.originalPrice.toLocaleString('en-IN')}</span>
                        </div>
                        <div className="flex justify-between text-[#FF2D55]">
                          <span className="font-bold">Discount Allowed:</span>
                          <span className="font-mono font-black">-₹{billSearchResult.discount.toLocaleString('en-IN')}</span>
                        </div>
                      </>
                    ) : null}
                  </div>

                  <div className="pt-3 border-t border-dashed border-white/30 flex justify-between items-center">
                    <span className="text-xs font-black text-neutral-800">TOTAL AMOUNT:</span>
                    <span className="text-base font-mono font-black text-[#FF3B30]">₹{(billSearchResult.price || 0).toLocaleString('en-IN')}</span>
                  </div>

                  <div className="pt-2">
                    <button 
                      onClick={() => {
                        const originalTitle = document.title;
                        if (billSearchResult && billSearchResult.id) {
                          document.title = billSearchResult.id;
                        }
                        window.print();
                        setTimeout(() => {
                          document.title = originalTitle;
                        }, 500);
                      }}
                      className="w-full py-3 bg-[#FF3B30] text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-[#e03126] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer size={12} />
                      <span>Export to PDF / Print Slip</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-6 text-center text-neutral-400 select-none">
                  <p className="text-xs font-bold">Enter a valid invoice ID to preview and print</p>
                  <p className="text-[10px] text-neutral-400 mt-1">Try: TXN10001, TXN10003</p>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* DIALOG 6: SEARCH IMEI & DEVICE STATUS OVERLAY */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isSearchOverlayOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-neutral-950/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="bg-white border border-neutral-200 shadow-2xl rounded-t-[32px] sm:rounded-[32px] w-full max-w-md p-6 space-y-4 text-left max-h-[80vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center pb-2 select-none border-b border-white/20">
                <h3 className="text-sm font-black text-[#1C1C1E] uppercase tracking-widest">Quick Search</h3>
                <button onClick={() => { setIsSearchOverlayOpen(false); setImeiSearchQuery(''); }} className="w-7 h-7 bg-white/25 hover:bg-white/40 text-neutral-600 rounded-full flex items-center justify-center cursor-pointer border border-white/40 shadow-sm">
                  <X size={12} />
                </button>
              </div>

              <div className="space-y-4 pt-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input 
                    type="text" 
                    placeholder="Search customer, phone, IMEI, ticket ID..." 
                    value={imeiSearchQuery}
                    onChange={(e) => setImeiSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-4 py-2.5 bg-white border border-neutral-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-rose-400 transition-all text-[#1C1C1E]"
                  />
                </div>

                <div className="space-y-3">
                  <p className="text-[8px] font-black text-neutral-400 uppercase tracking-widest leading-none">Suggestions & matches</p>
                  
                  {imeiSearchQuery ? (
                    transactions
                      .filter(t => {
                        const q = imeiSearchQuery.toLowerCase().trim();
                        return (
                          (t.id && t.id.toLowerCase().includes(q)) ||
                          (t.model && t.model.toLowerCase().includes(q)) ||
                          (t.customerName && t.customerName.toLowerCase().includes(q)) ||
                          (t.customerMobile && t.customerMobile.includes(q)) ||
                          (t.imei && t.imei.toLowerCase().includes(q)) ||
                          (t.brand && t.brand.toLowerCase().includes(q)) ||
                          (t.category && t.category.toLowerCase().includes(q))
                        );
                      })
                      .map((t, index) => (
                        <div 
                          key={index} 
                          onClick={() => {
                            setIsSearchOverlayOpen(false);
                            setImeiSearchQuery('');
                            if (setShowJobSheet) {
                              setShowJobSheet(t);
                            }
                          }}
                          className="p-3.5 bg-neutral-50/90 hover:bg-rose-50/60 border border-neutral-200 hover:border-rose-200 rounded-xl shadow-xs space-y-1.5 text-[#1C1C1E] cursor-pointer transition-all active:scale-[0.99]"
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] font-mono font-black text-rose-600">{t.id}</span>
                            <span className="text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-white border border-neutral-200/80">{t.category}</span>
                          </div>
                          <h4 className="text-xs font-black text-neutral-800">{t.brand ? `${t.brand} ${t.model}` : t.model}</h4>
                          <div className="flex justify-between text-[10px] text-neutral-500">
                            <span>Client: <strong className="text-neutral-700">{t.customerName}</strong> {t.customerMobile ? `(${t.customerMobile})` : ''}</span>
                            <span>{t.date}</span>
                          </div>
                        </div>
                      ))
                  ) : (
                    <div className="py-4 text-center text-neutral-400 select-none text-xs">
                      Type customer name, phone number, IMEI, or ticket number to search instantly.
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isUserPerformancePopupOpen && (
          <UserPerformanceSummaryPopup
            isOpen={isUserPerformancePopupOpen}
            onClose={() => setIsUserPerformancePopupOpen(false)}
            currentUser={currentUser}
            transactions={transactions}
            attendanceStatus={attendanceStatus}
            checkInTime={checkInTime}
            checkOutTime={checkOutTime}
            elapsedMinutes={elapsedMinutes}
            totalWorkedMinutes={totalWorkedMinutes}
            selectedBranch={selectedBranch}
            attendanceRecords={attendanceRecords}
            onViewDetailedReports={() => {
              setIsUserPerformancePopupOpen(false);
              setIsStaffPerformanceOpen(true);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isStaffPerformanceOpen && (
          <StaffPerformance
            currentUser={currentUser}
            selectedBranch={selectedBranch}
            transactions={transactions}
            initialStaffId={selectedPerformanceStaffId || undefined}
            onClose={() => {
              setIsStaffPerformanceOpen(false);
              setSelectedPerformanceStaffId(null);
            }}
            onViewDetailedReports={() => {
              setIsStaffPerformanceOpen(false);
              setSelectedPerformanceStaffId(null);
            }}
          />
        )}

        {isLeaderboardOpen && (
          <div 
            className="fixed inset-0 z-40 overflow-y-auto pb-28 app-unified-bg bg-[#FFF0F5] flex justify-center"
          >
            <StaffLeaderboardPage
              currentUser={currentUser}
              transactions={transactions}
              selectedBranch={selectedBranch}
              unreadCount={unreadNotifications.length}
              onOpenMenu={() => setIsSideDrawerOpen(true)}
              onOpenNotifications={() => {
                setIsLeaderboardOpen(false);
                setActiveTab('notifications');
              }}
              onSelectStaff={(staffId) => {
                setSelectedPerformanceStaffId(staffId);
                setIsStaffPerformanceOpen(true);
              }}
              onNavigate={(tab) => {
                if (tab === 'menu') {
                  setIsSideDrawerOpen(true);
                } else if (tab === 'performance') {
                  setIsLeaderboardOpen(false);
                  setIsStaffPerformanceOpen(true);
                } else if (tab === 'attendance') {
                  setIsLeaderboardOpen(false);
                  setIsAttendanceLogsOpen(true);
                } else if (tab === 'target') {
                  setIsLeaderboardOpen(false);
                  setActiveTab('home');
                } else {
                  setIsLeaderboardOpen(false);
                  setActiveTab(tab as any);
                }
              }}
            />
          </div>
        )}

        {isAttendanceLogsOpen && (
          <div 
            className="fixed inset-0 z-40 overflow-y-auto pb-28 app-unified-bg bg-[#FFF0F5] flex justify-center"
          >
            <AttendanceDashboardPage 
              currentUser={currentUser} 
              onBack={() => setIsAttendanceLogsOpen(false)}
              unreadNotificationsCount={unreadNotifications.length}
              attendanceRecords={attendanceRecords}
              onNavigate={(tab) => {
                if (tab === 'menu') {
                  setIsSideDrawerOpen(true);
                } else if (tab === 'notifications') {
                  setIsAttendanceLogsOpen(false);
                  setActiveTab('notifications');
                } else if (tab === 'profile') {
                  setIsAttendanceLogsOpen(false);
                  setActiveTab('team');
                } else {
                  setIsAttendanceLogsOpen(false);
                  setActiveTab(tab as any);
                }
              }}
            />
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* GLOBAL REUSABLE BOTTOM NAVIGATION BAR (100% MATCH WITH REFERENCE) */}
      {/* Fixed on every page and sub-page across the application  */}
      {/* ========================================================= */}
      {!isSideDrawerOpen && !isAddSaleOpen && !isAddRepairOpen && !isLeaderboardOpen && (
        <div 
          id="global-bottom-bar-portal" 
          className="fixed bottom-0 left-0 right-0 z-50 pointer-events-none flex justify-center pb-2 px-1.5"
        >
          <div className="pointer-events-auto w-full max-w-[400px]">
            <AppBottomBar 
              activeTab={
                isAttendanceLogsOpen 
                  ? 'attendance' 
                  : (activeTab === 'home' ? 'home' : (activeTab === 'sales' ? 'sales' : (activeTab === 'service' ? 'services' : (activeTab === 'attendance' ? 'attendance' : activeTab))))
              }
              onNavigate={(tab) => {
                if (tab === 'home') {
                  setIsAttendanceLogsOpen(false);
                  setIsSideDrawerOpen(false);
                  setActiveTab('home');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (tab === 'sales') {
                  setIsAttendanceLogsOpen(false);
                  setIsSideDrawerOpen(false);
                  setActiveTab('sales');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (tab === 'services' || tab === 'service') {
                  setIsAttendanceLogsOpen(false);
                  setIsSideDrawerOpen(false);
                  setActiveTab('service');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (tab === 'attendance') {
                  setIsSideDrawerOpen(false);
                  setIsAttendanceLogsOpen(true);
                } else if (tab === 'stock') {
                  setIsAttendanceLogsOpen(false);
                  setIsSideDrawerOpen(false);
                  setActiveTab('stock');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (tab === 'needs') {
                  setIsAttendanceLogsOpen(false);
                  setIsSideDrawerOpen(false);
                  setActiveTab('needs');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (tab === 'customers') {
                  setIsAttendanceLogsOpen(false);
                  setIsSideDrawerOpen(false);
                  setActiveTab('customers');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (tab === 'settings' || tab === 'profile') {
                  setIsAttendanceLogsOpen(false);
                  setIsSideDrawerOpen(false);
                  setActiveTab('profile');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (tab === 'more' || tab === 'menu') {
                  setIsAttendanceLogsOpen(false);
                  setIsSideDrawerOpen(true);
                }
              }}
            />
          </div>
        </div>
      )}

      {/* Global Profile Photo Change Modal (Camera or Files) */}
      <ProfilePhotoModal
        isOpen={isProfilePhotoModalOpen}
        onClose={() => setIsProfilePhotoModalOpen(false)}
        currentUser={currentUser}
        setCurrentUser={setCurrentUser}
        setStatusMessage={setStatusMessage}
      />

      {/* Sales Return & Exchange Modal triggered from Sales Dashboard 3-dot Menu */}
      <SalesReturnModal
        isOpen={!!salesReturnInvoice}
        invoiceData={salesReturnInvoice}
        onClose={() => setSalesReturnInvoice(null)}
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
          setSalesReturnInvoice(null);
        }}
      />

      {/* ========================================================= */}
      {/* STAFF LEAVE REQUEST MODAL (SENDS APPROVAL REQUEST TO ADMIN) */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isLeaveRequestModalOpen && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-[360px] rounded-[26px] bg-white/95 backdrop-blur-2xl border border-white p-5 shadow-[0_24px_60px_rgba(15,23,42,0.22)] space-y-4 text-left"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-[#FF2D55] to-[#D90429] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(225,29,72,0.3)] shrink-0">
                    <Calendar size={18} strokeWidth={2.4} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-black text-[#0F172A] leading-tight">
                      Request Leave
                    </h3>
                    <p className="text-[10.5px] font-semibold text-slate-500 mt-0.5">
                      Sent to Admin for approval
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLeaveRequestModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-[#E11D48] flex items-center justify-center cursor-pointer transition-colors"
                  aria-label="Close leave request modal"
                >
                  <X size={16} strokeWidth={2.5} />
                </button>
              </div>

              <form onSubmit={handleSubmitLeaveRequestModal} className="space-y-3">
                <div>
                  <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase tracking-wider mb-1">
                    Leave Date
                  </label>
                  <input
                    type="date"
                    value={leaveDate}
                    onChange={(e) => setLeaveDate(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-[13px] bg-slate-50 border border-slate-200 text-[12.5px] font-bold text-[#0F172A] font-mono focus:outline-none focus:ring-2 focus:ring-rose-200 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase tracking-wider mb-1">
                    Leave Type
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {['Casual Leave', 'Sick Leave', 'Emergency Leave', 'Personal Leave'].map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setLeaveType(type)}
                        className={`py-2 px-2.5 rounded-[12px] text-[11px] font-extrabold border transition-all cursor-pointer ${
                          leaveType === type
                            ? 'bg-gradient-to-r from-[#FF2D55] to-[#E11D48] text-white border-rose-500 shadow-sm'
                            : 'bg-slate-50 hover:bg-rose-50/70 text-slate-700 border-slate-200/80'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase tracking-wider mb-1">
                    Reason (Optional)
                  </label>
                  <textarea
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    rows={2}
                    maxLength={250}
                    placeholder="Enter reason for leave..."
                    className="w-full px-3 py-2 rounded-[13px] bg-slate-50 border border-slate-200 text-[12px] font-semibold text-[#0F172A] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-200 focus:bg-white resize-none"
                  />
                </div>

                {leaveModalError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[#E11D48] text-[11px] font-bold">
                    {leaveModalError}
                  </div>
                )}

                <div className="px-3 py-2 rounded-xl bg-amber-50/90 border border-amber-200/80 text-amber-800 text-[10.5px] font-semibold leading-snug">
                  Your leave will be marked as <span className="font-black">Approved</span> once Admin approves this request.
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsLeaveRequestModalOpen(false)}
                    disabled={isSubmittingLeaveReq}
                    className="h-10 rounded-[14px] bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-extrabold cursor-pointer active:scale-95 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingLeaveReq}
                    className="h-10 rounded-[14px] bg-gradient-to-r from-[#FF2D55] to-[#E11D48] hover:brightness-105 text-white text-[12px] font-black shadow-[0_8px_18px_rgba(225,29,72,0.3)] cursor-pointer active:scale-95 transition-all disabled:opacity-60"
                  >
                    {isSubmittingLeaveReq ? 'Sending...' : 'Send to Admin'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* EXIT APP CONFIRMATION MODAL                               */}
      {/* Prevents accidental app exit when pressing back at Home   */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isExitAppModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 10 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-xs bg-white rounded-3xl p-5 shadow-2xl border border-slate-100 text-center space-y-4"
            >
              <div className="w-14 h-14 rounded-2xl bg-rose-50 text-[#FF1E56] border border-rose-100 flex items-center justify-center mx-auto shadow-inner">
                <AlertCircle size={28} strokeWidth={2.4} />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-slate-800">
                  Exit A1 Mobiles App?
                </h3>
                <p className="text-xs font-medium text-slate-500 leading-relaxed">
                  Are you sure you want to close and exit the application?
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsExitAppModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all active:scale-95 cursor-pointer"
                >
                  Stay in App
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsExitAppModalOpen(false);
                    if (Capacitor.isNativePlatform()) {
                      CapacitorApp.exitApp().catch(() => {});
                    } else {
                      try {
                        window.close();
                      } catch {}
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#FF1E56] hover:bg-[#e01548] text-white text-xs font-black shadow-md shadow-rose-500/25 transition-all active:scale-95 cursor-pointer"
                >
                  Exit App
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
