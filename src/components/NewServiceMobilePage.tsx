import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Menu,
  ArrowLeft,
  ChevronLeft,
  ChevronDown,
  User,
  Smartphone,
  FileText,
  Wrench,
  Clock,
  Calendar as CalendarIcon,
  CalendarDays,
  RotateCcw,
  Save,
  Search,
  UserPlus,
  X,
  Check,
  CheckCircle2,
  AlertCircle,
  Copy,
  RefreshCw,
  Share2,
  CreditCard,
  MessageSquare,
  Mic,
  MicOff,
  Bell,
  Grid2x2,
  Package,
  AlertTriangle,
  UserCheck
} from 'lucide-react';
import JsBarcode from 'jsbarcode';
import { ServiceBarcode } from './ServiceBarcode';
import { Transaction } from '../App';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { notifyServiceCreated } from '../lib/notifications';
import { triggerHaptic, hapticPatterns } from '../utils/haptics';
import { saveTransactionWithOfflineQueue } from '../services/offlineQueueService';
import {
  RepairResult,
  REPAIR_RESULTS,
  validateStatusAndRepairResult,
} from '../utils/serviceLifecycle';
import { VoiceRecordingButton } from './voice/VoiceRecordingButton';
import { QuickVoiceAssistant } from './voice/QuickVoiceAssistant';
import { ConfirmedServiceVoicePayload } from '../services/voice/voiceTypes';

// Helper to get today's local date as YYYY-MM-DD
const getTodayYMD = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Format YYYY-MM-DD to DD/MM/YYYY (e.g. 16/10/2026)
const formatDDMMYYYY = (dateStr: string) => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
};

// Helper to get live formatted 12-hour time like "11:45:32 AM"
const getLiveFormattedTime = (dateObj: Date = new Date()) => {
  let hours = dateObj.getHours();
  const minutes = String(dateObj.getMinutes()).padStart(2, '0');
  const seconds = String(dateObj.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${hours}:${minutes}:${seconds} ${ampm}`;
};

// Helper to dynamically calculate next Service ID for any selected date
export const computeServiceIdForDate = (
  targetDate: string,
  transactionsList: Transaction[] = [],
  editingId?: string | null,
  offset: number = 0
): string => {
  if (editingId) return editingId;

  let yymm = '';
  let targetYearMonth = '';
  if (targetDate) {
    const parts = targetDate.split('-');
    if (parts.length === 3) {
      yymm = parts[0].slice(-2) + parts[1];
      targetYearMonth = `${parts[0]}-${parts[1]}`;
    }
  }
  if (!yymm) {
    const today = new Date();
    const yy = String(today.getFullYear()).slice(-2);
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    yymm = `${yy}${mm}`;
    targetYearMonth = `${today.getFullYear()}-${mm}`;
  }

  const prefix = `SRV${yymm}`;
  let maxSeq = 0;

  (transactionsList || []).forEach((t) => {
    const checkIds = [t.serviceJobId, t.id].filter(Boolean) as string[];
    const tDate = (t as any).receivedDate || t.date || (t as any).createdAt || '';
    const isSameMonth = Boolean(
      targetYearMonth && typeof tDate === 'string' && tDate.startsWith(targetYearMonth)
    );

    checkIds.forEach((checkId) => {
      const raw = String(checkId).trim().toUpperCase();
      const currRegex = new RegExp(`^(?:SRV|SR|SV|JS)?[\\-_]?(?:[A-Z])?${yymm}[\\-_]?(\\d+)`, 'i');
      const matchCurr = raw.match(currRegex);
      if (matchCurr && matchCurr[1]) {
        const num = parseInt(matchCurr[1], 10);
        if (!isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      } else if (isSameMonth) {
        const numMatch = raw.match(/(\d{1,4})$/);
        if (numMatch && numMatch[1]) {
          const num = parseInt(numMatch[1], 10);
          if (!isNaN(num) && num > maxSeq && num < 1000) {
            maxSeq = num;
          }
        }
      }
    });
  });

  const finalSeq = maxSeq + 1 + (offset || 0);
  const nextSeq = String(finalSeq).padStart(2, '0');
  return `${prefix}${nextSeq}`;
};

// All mobile brands list requested: iPhone, Samsung, Oppo, Realme, Vivo, iQOO, Xiaomi, Redmi, Poco, OnePlus, Moto, Nothing, Tecno, Lava, Itel, Infinix
const ALL_BRANDS = [
  'iPhone',
  'Samsung',
  'Oppo',
  'Realme',
  'Vivo',
  'iQOO',
  'Xiaomi',
  'Redmi',
  'Poco',
  'OnePlus',
  'Moto',
  'Nothing',
  'Tecno',
  'Lava',
  'Itel',
  'Infinix',
  'Google Pixel',
  'Honor',
  'Asus',
  'Nokia',
  'Apple',
  'Motorola',
  'Other'
];

const POPULAR_MODELS: Record<string, string[]> = {
  iPhone: [
    'iPhone 16 Pro Max',
    'iPhone 16 Pro',
    'iPhone 16',
    'iPhone 15 Pro Max',
    'iPhone 15 Pro',
    'iPhone 15',
    'iPhone 14 Pro Max',
    'iPhone 14 Pro',
    'iPhone 14',
    'iPhone 13 Pro Max',
    'iPhone 13',
    'iPhone 12',
    'iPhone 11'
  ],
  Apple: [
    'iPhone 16 Pro Max',
    'iPhone 16 Pro',
    'iPhone 16',
    'iPhone 15 Pro Max',
    'iPhone 15 Pro',
    'iPhone 15',
    'iPhone 14 Pro',
    'iPhone 14',
    'iPhone 13',
    'iPhone 12',
    'iPhone 11'
  ],
  Samsung: [
    'Galaxy S24 Ultra',
    'Galaxy S24+',
    'Galaxy S24',
    'Galaxy S23 Ultra',
    'Galaxy A55 5G',
    'Galaxy A35 5G',
    'Galaxy A15 5G',
    'Galaxy Z Fold 6',
    'Galaxy Z Flip 6',
    'Galaxy M34 5G'
  ],
  Oppo: [
    'Oppo Reno 12 Pro',
    'Oppo Reno 12',
    'Oppo F25 Pro',
    'Oppo A79 5G',
    'Oppo A59 5G'
  ],
  Realme: [
    'Realme 12 Pro+',
    'Realme 12 Pro',
    'Realme Narzo 70 Pro',
    'Realme 12 5G'
  ],
  Vivo: [
    'Vivo V30 Pro',
    'Vivo V30',
    'Vivo X100 Pro',
    'Vivo T3 5G',
    'Vivo Y200e',
    'Vivo T2x 5G'
  ],
  iQOO: [
    'iQOO 12 5G',
    'iQOO Neo 9 Pro',
    'iQOO Z9 Turbo',
    'iQOO Z9 5G',
    'iQOO Z7 Pro'
  ],
  Xiaomi: [
    'Redmi Note 13 Pro+',
    'Redmi Note 13 Pro',
    'Redmi Note 13 5G',
    'Xiaomi 14',
    'Redmi 13C',
    'POCO X6 Pro'
  ],
  Redmi: [
    'Redmi Note 13 Pro+',
    'Redmi Note 13 Pro',
    'Redmi Note 13 5G',
    'Redmi 13C 5G',
    'Redmi 12 5G',
    'Redmi A3'
  ],
  Poco: [
    'POCO X6 Pro',
    'POCO F6',
    'POCO M6 Pro 5G',
    'POCO C65'
  ],
  OnePlus: [
    'OnePlus 12',
    'OnePlus 12R',
    'OnePlus 11 5G',
    'OnePlus Nord 4',
    'OnePlus Nord CE 4'
  ],
  Moto: [
    'Edge 50 Ultra',
    'Edge 50 Pro',
    'Edge 50 Fusion',
    'G84 5G',
    'G54 5G',
    'G34 5G'
  ],
  Motorola: [
    'Edge 50 Ultra',
    'Edge 50 Pro',
    'Edge 50 Fusion',
    'G84 5G',
    'G54 5G'
  ],
  Nothing: [
    'Phone (2)',
    'Phone (2a)',
    'Phone (1)',
    'CMF Phone 1'
  ],
  Tecno: [
    'Camon 30 Premier',
    'Pova 6 Pro',
    'Spark 20 Pro+',
    'Spark Go 2024'
  ],
  Lava: [
    'Agni 2 5G',
    'Blaze Curve 5G',
    'Storm 5G',
    'Yuva 3 Pro'
  ],
  Itel: [
    'Color Pro 5G',
    'S23+',
    'P55 5G',
    'A70'
  ],
  Infinix: [
    'GT 20 Pro',
    'Note 40 Pro+ 5G',
    'Zero 30 5G',
    'Hot 40 Pro',
    'Smart 8'
  ],
  'Google Pixel': [
    'Pixel 9 Pro XL',
    'Pixel 9 Pro',
    'Pixel 9',
    'Pixel 8 Pro',
    'Pixel 8a'
  ],
};

// Common problem quick chips requested by user
const COMMON_PROBLEMS = [
  'combo',
  'battery',
  'frame',
  'cc board',
  'cc pin',
  'mic',
  'speaker',
  'ear speaker',
  'button',
  'not working',
  'not charging',
  'service',
  'camera not working',
  'b.door',
  'center panel',
  'camera glass'
];

// 6 Service Statuses
const SERVICE_STATUS_LIST = [
  { id: 'Received', label: 'Received', icon: FileText, color: '#FF2D55' },
  { id: 'Checking', label: 'Checking', icon: Search, color: '#F59E0B' },
  { id: 'Repairing', label: 'Repairing', icon: Wrench, color: '#9333EA' },
  { id: 'Ready', label: 'Ready', icon: CheckCircle2, color: '#10B981' },
  { id: 'Return', label: 'Return', icon: RotateCcw, color: '#E30613' },
  { id: 'Failed', label: 'Failed', icon: AlertTriangle, color: '#EF4444' },
  { id: 'Delivered', label: 'Delivered', icon: Package, color: '#2563EB' }
];

// Repair Results
const REPAIR_RESULT_LIST: { id: RepairResult; label: string; color: string }[] = [
  { id: 'Not Decided Yet', label: 'Not Decided Yet', color: '#F59E0B' },
  { id: 'Repaired Successfully', label: 'Repaired Successfully', color: '#10B981' },
  { id: 'Repair Failed', label: 'Repair Failed', color: '#E11D48' },
  { id: 'Returned Without Repair', label: 'Returned Without Repair', color: '#64748B' }
];

// Technicians specifically requested by the user: Arul, Logesh, Krishna, Dhinesh, Manimaran
const TECHNICIANS = [
  'Arul',
  'Logesh',
  'Krishna',
  'Dhinesh',
  'Manimaran'
];

// Payment status options
const PAID_STATUS_LIST = [
  { id: 'Not Paid', label: 'Not Paid', color: '#FF2D55' },
  { id: 'Paid', label: 'Paid', color: '#10B981' },
  { id: 'Partial', label: 'Partial', color: '#F59E0B' }
];

export interface NewServiceMobilePageProps {
  isOpen: boolean;
  onClose: () => void;
  transactions?: Transaction[];
  customersList?: any[];
  currentUser?: any;
  selectedBranch?: string;
  autoJobSheetNumber?: string;
  editingServiceId?: string | null;
  statusMessage?: string | null;
  setStatusMessage?: (msg: string | null) => void;
  onServiceCreated?: (newJob: any) => void;
  onSubmit?: () => void;
  onClear?: () => void;
}

export default function NewServiceMobilePage({
  isOpen,
  onClose,
  transactions = [],
  customersList = [],
  currentUser,
  selectedBranch = 'main_branch',
  editingServiceId = null,
  setStatusMessage,
  onServiceCreated,
  onSubmit,
}: NewServiceMobilePageProps) {
  // Service Date State (Default Today YYYY-MM-DD)
  const [serviceDate, setServiceDate] = useState<string>(getTodayYMD());
  const [manualRefreshCounter, setManualRefreshCounter] = useState(0);

  // Dynamic Service ID based on selected serviceDate
  const autoServiceId = useMemo(() => {
    return computeServiceIdForDate(serviceDate, transactions, editingServiceId, manualRefreshCounter);
  }, [editingServiceId, serviceDate, transactions, manualRefreshCounter]);

  // Live Entry Time state
  const [liveTime, setLiveTime] = useState<string>(() => getLiveFormattedTime());

  // Customer Form State
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [isCustomerNameEnabled, setIsCustomerNameEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('a1_service_customer_name_enabled');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [isCustomerMobileEnabled, setIsCustomerMobileEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('a1_service_customer_mobile_enabled');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  // Device Details State
  const [deviceBrand, setDeviceBrand] = useState('Select Brand');
  const [deviceModel, setDeviceModel] = useState('');
  const [problem, setProblem] = useState('');

  // Service Details State
  const [serviceStatus, setServiceStatus] = useState('Received');
  const [repairResult, setRepairResult] = useState<RepairResult>('Not Decided Yet');
  const [technician, setTechnician] = useState<string>('Arul');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [paidStatus, setPaidStatus] = useState('Not Paid');

  // Remarks State
  const [remarks, setRemarks] = useState('');

  // UI Interactive Dropdowns and Modals
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date());
  const [isCustomerSearchOpen, setIsCustomerSearchOpen] = useState(false);
  const [customerSearchTerm, setCustomerSearchTerm] = useState('');
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [isMobileDropdownOpen, setIsMobileDropdownOpen] = useState(false);
  const [isWalkinCustomer, setIsWalkinCustomer] = useState(false);
  const [isBrandDropdownOpen, setIsBrandDropdownOpen] = useState(false);
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
  const [isRepairResultDropdownOpen, setIsRepairResultDropdownOpen] = useState(false);
  const [isTechnicianDropdownOpen, setIsTechnicianDropdownOpen] = useState(false);
  const [isPaidDropdownOpen, setIsPaidDropdownOpen] = useState(false);

  // Speech Recognition state
  const [isListeningProblem, setIsListeningProblem] = useState(false);
  const [isListeningRemarks, setIsListeningRemarks] = useState(false);
  const [isVoiceAssistantOpen, setIsVoiceAssistantOpen] = useState(false);

  // Notifications & Modal State
  const [validationError, setValidationError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [createdServiceData, setCreatedServiceData] = useState<Transaction | null>(null);

  // Status Change Technician Popup Modal State
  const [statusTechnicianModal, setStatusTechnicianModal] = useState<{
    targetStatus: string;
  } | null>(null);
  const [selectedTechForStatus, setSelectedTechForStatus] = useState<string>('Arul');

  // Persist Customer Name & Mobile Number ON/OFF preferences
  useEffect(() => {
    try {
      localStorage.setItem('a1_service_customer_name_enabled', JSON.stringify(isCustomerNameEnabled));
    } catch {}
  }, [isCustomerNameEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem('a1_service_customer_mobile_enabled', JSON.stringify(isCustomerMobileEnabled));
    } catch {}
  }, [isCustomerMobileEnabled]);

  // Live timer tick every second
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTime(getLiveFormattedTime());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Voice speech-to-text helper
  const handleVoiceInput = (
    field: 'problem' | 'remarks',
    currentText: string,
    setText: (val: string) => void,
    setIsListening: (val: boolean) => void
  ) => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setToastMessage('Voice recognition is not supported in this browser.');
      setTimeout(() => setToastMessage(null), 2500);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = false;

      setIsListening(true);
      triggerHaptic(hapticPatterns.light);

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        const newText = currentText ? `${currentText} ${transcript}` : transcript;
        setText(newText.slice(0, 200));
        setIsListening(false);
        triggerHaptic(hapticPatterns.success);
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  // Copy Service ID
  const handleCopyServiceId = () => {
    if (!autoServiceId) return;
    navigator.clipboard?.writeText(autoServiceId);
    triggerHaptic(hapticPatterns.light);
    setToastMessage(`Service ID ${autoServiceId} copied!`);
    setTimeout(() => setToastMessage(null), 2000);
  };

  // Auto-sync Paid Status if Advance Amount matches Estimated Cost
  useEffect(() => {
    const est = parseFloat(estimatedCost) || 0;
    const adv = parseFloat(advanceAmount) || 0;
    if (adv > 0 && est > 0 && adv >= est) {
      setPaidStatus('Paid');
    } else if (adv > 0 && est > 0 && adv < est) {
      setPaidStatus('Partial');
    }
  }, [estimatedCost, advanceAmount]);

  // Reset form
  const handleResetForm = () => {
    setCustomerName('');
    setCustomerMobile('');
    setCustomerAddress('');
    setDeviceBrand('Select Brand');
    setDeviceModel('');
    setProblem('');
    setServiceStatus('Received');
    setRepairResult('Not Decided Yet');
    setTechnician('Arul');
    setEstimatedCost('');
    setAdvanceAmount('');
    setPaidStatus('Not Paid');
    setRemarks('');
    setValidationError(null);
  };

  // Apply confirmed Quick AI Voice Entry values to form fields (NEVER auto-saves, never auto-assigns technician/status)
  const handleApplyVoiceService = (payload: ConfirmedServiceVoicePayload) => {
    setValidationError(null);

    if (payload.customerName) {
      setIsCustomerNameEnabled(true);
      setIsWalkinCustomer(payload.customerName.toLowerCase() === 'walk-in customer');
      setCustomerName(payload.customerName);
    }

    if (payload.customerMobile) {
      setIsCustomerMobileEnabled(true);
      setCustomerMobile(payload.customerMobile);
    }

    if (payload.customerAddress && !customerAddress.trim()) {
      setCustomerAddress(payload.customerAddress);
    }

    if (payload.brand) {
      setDeviceBrand(payload.brand);
    }

    if (payload.model) {
      setDeviceModel(payload.model);
    }

    if (payload.problem) {
      setProblem(payload.problem);
    }

    if (payload.estimatedCost) {
      setEstimatedCost(payload.estimatedCost);
    }

    if (payload.advanceAmount) {
      setAdvanceAmount(payload.advanceAmount);
    }

    if (payload.remarks) {
      setRemarks(payload.remarks);
    }

    setToastMessage('Voice entry applied! Review details & tap Save Service Entry.');
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Deduplicated existing customers for Quick AI Voice matching
  const voiceExistingCustomers = useMemo(() => {
    const map = new Map<string, any>();
    (customersList || []).forEach((c: any) => {
      const phone = String(c.phone || c.mobile || '').trim();
      const name = String(c.name || '').trim();
      if ((phone || name) && name !== 'Walk-in Customer') {
        map.set(phone || name.toLowerCase(), { id: c.id || phone, name, phone, address: c.address || '' });
      }
    });
    (transactions || []).forEach((t: any) => {
      const phone = String(t.customerMobile || t.phone || '').trim();
      const name = String(t.customerName || t.customer || '').trim();
      if (phone && phone !== 'N/A' && name && name !== 'Walk-in Customer' && !map.has(phone)) {
        map.set(phone, { id: phone, name, phone, address: t.customerAddress || '' });
      }
    });
    return Array.from(map.values());
  }, [customersList, transactions]);

  // Check if form is dirty
  const isFormDirty = Boolean(
    customerName.trim() ||
    customerMobile.trim() ||
    customerAddress.trim() ||
    deviceModel.trim() ||
    problem.trim() ||
    estimatedCost ||
    advanceAmount ||
    remarks.trim()
  );

  // Indian Mobile Validation (10 digits starting with 6,7,8,9)
  const isValidIndianMobile = (mobile: string) => {
    const clean = mobile.replace(/\D/g, '');
    return /^[6-9]\d{9}$/.test(clean);
  };

  // Filtered customer list for Search Customer
  const filteredCustomers = useMemo(() => {
    const q = customerSearchTerm.trim().toLowerCase();
    const map = new Map<string, { name: string; phone: string; address?: string }>();

    (customersList || []).forEach((c: any) => {
      const phone = String(c.phone || c.mobile || '').trim();
      const name = String(c.name || '').trim();
      if (phone && name && name !== 'Walk-in Customer') {
        map.set(phone, { name, phone, address: c.address || '' });
      }
    });

    (transactions || []).forEach((t: any) => {
      const phone = String(t.customerMobile || t.phone || '').trim();
      const name = String(t.customerName || t.customer || '').trim();
      if (phone && phone !== 'N/A' && name && name !== 'Walk-in Customer' && !map.has(phone)) {
        map.set(phone, { name, phone, address: t.customerAddress || '' });
      }
    });

    const all = Array.from(map.values());
    if (!q) return all.slice(0, 20);

    return all.filter((c) =>
      c.name.toLowerCase().includes(q) || c.phone.includes(q)
    ).slice(0, 20);
  }, [customerSearchTerm, customersList, transactions]);

  // Live autocomplete suggestions when typing in Customer Name input
  const nameSuggestions = useMemo(() => {
    const q = customerName.trim().toLowerCase();
    const map = new Map<string, { name: string; phone: string; address?: string }>();

    (customersList || []).forEach((c: any) => {
      const phone = String(c.phone || c.mobile || '').trim();
      const name = String(c.name || '').trim();
      if (phone && name && name !== 'Walk-in Customer') {
        map.set(phone, { name, phone, address: c.address || '' });
      }
    });

    (transactions || []).forEach((t: any) => {
      const phone = String(t.customerMobile || t.phone || '').trim();
      const name = String(t.customerName || t.customer || '').trim();
      if (phone && phone !== 'N/A' && name && name !== 'Walk-in Customer' && !map.has(phone)) {
        map.set(phone, { name, phone, address: t.customerAddress || '' });
      }
    });

    const all = Array.from(map.values());
    if (!q) return all.slice(0, 8);

    return all
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q))
      .slice(0, 8);
  }, [customerName, customersList, transactions]);

  // Live autocomplete suggestions when typing in Customer Mobile input
  const mobileSuggestions = useMemo(() => {
    const q = customerMobile.trim();
    if (!q) return [];
    const map = new Map<string, { name: string; phone: string; address?: string }>();

    (customersList || []).forEach((c: any) => {
      const phone = String(c.phone || c.mobile || '').trim();
      const name = String(c.name || '').trim();
      if (phone && name && name !== 'Walk-in Customer') {
        map.set(phone, { name, phone, address: c.address || '' });
      }
    });

    (transactions || []).forEach((t: any) => {
      const phone = String(t.customerMobile || t.phone || '').trim();
      const name = String(t.customerName || t.customer || '').trim();
      if (phone && phone !== 'N/A' && name && name !== 'Walk-in Customer' && !map.has(phone)) {
        map.set(phone, { name, phone, address: t.customerAddress || '' });
      }
    });

    const all = Array.from(map.values());
    return all
      .filter((c) => c.phone.includes(q) || c.name.toLowerCase().includes(q.toLowerCase()))
      .slice(0, 8);
  }, [customerMobile, customersList, transactions]);

  // Filtered Brands for Brand search & autocomplete
  const filteredBrands = useMemo(() => {
    const q = deviceBrand.trim().toLowerCase();
    if (!q || q === 'select brand') return ALL_BRANDS;
    return ALL_BRANDS.filter((b) => b.toLowerCase().includes(q));
  }, [deviceBrand]);

  // Resolved models for current brand
  const currentModels = useMemo(() => {
    const brandTrimmed = deviceBrand.trim().toLowerCase();
    const foundKey = Object.keys(POPULAR_MODELS).find(
      (k) => k.toLowerCase() === brandTrimmed
    );
    return foundKey ? POPULAR_MODELS[foundKey] : [];
  }, [deviceBrand]);

  // Filtered models by search query
  const filteredModels = useMemo(() => {
    const q = deviceModel.trim().toLowerCase();
    if (!q) return currentModels;
    return currentModels.filter((m) => m.toLowerCase().includes(q));
  }, [deviceModel, currentModels]);

  // Select customer from list
  const handleSelectCustomer = (c: { name: string; phone: string; address?: string }) => {
    setIsCustomerNameEnabled(true);
    setIsCustomerMobileEnabled(true);
    setCustomerName(c.name);
    setCustomerMobile(c.phone);
    if (c.address) setCustomerAddress(c.address);
    setIsWalkinCustomer(false);
    setIsCustomerSearchOpen(false);
    setIsCustomerDropdownOpen(false);
    setIsMobileDropdownOpen(false);
    setCustomerSearchTerm('');
    triggerHaptic(hapticPatterns.light);
  };

  // Toggle Walk-in Customer
  const handleToggleWalkin = () => {
    setIsCustomerDropdownOpen(false);
    setIsMobileDropdownOpen(false);
    if (!isWalkinCustomer && customerName !== 'Walk-in Customer') {
      setIsWalkinCustomer(true);
      setCustomerName('Walk-in Customer');
      setCustomerMobile('');
      setCustomerAddress('');
      triggerHaptic(hapticPatterns.light);
      document.getElementById('input-device-brand')?.focus();
    } else {
      setIsWalkinCustomer(false);
      setCustomerName('');
      setCustomerMobile('');
      triggerHaptic(hapticPatterns.light);
      document.getElementById('input-customer-name')?.focus();
    }
  };

  // Calendar calculations
  const { monthName, yearNumber, daysMatrix } = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const monthName = calendarMonth.toLocaleString('default', { month: 'long' });

    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();

    const days: Array<{ day: number; iso: string; isCurrentMonth: boolean }> = [];

    const prevMonthTotalDays = new Date(year, month, 0).getDate();
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = prevMonthTotalDays - i;
      const prevMonth = month === 0 ? 11 : month - 1;
      const prevYear = month === 0 ? year - 1 : year;
      const iso = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({ day: d, iso, isCurrentMonth: false });
    }

    for (let d = 1; d <= totalDaysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({ day: d, iso, isCurrentMonth: true });
    }

    const remaining = (7 - (days.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const nextMonth = month === 11 ? 0 : month + 1;
      const nextYear = month === 11 ? year + 1 : year;
      const iso = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({ day: d, iso, isCurrentMonth: false });
    }

    return { monthName, yearNumber: year, daysMatrix: days };
  }, [calendarMonth]);

  // Validate and Save Service Entry to Firebase
  const handleSaveServiceEntry = async () => {
    setValidationError(null);

    // 1. Validation
    const isWalkin = isWalkinCustomer || customerName.trim().toLowerCase() === 'walk-in customer';
    if (isCustomerNameEnabled && !isWalkin && !customerName.trim()) {
      setValidationError('Customer Name is required');
      triggerHaptic(hapticPatterns.warning);
      return;
    }

    const cleanMobile = isCustomerMobileEnabled ? customerMobile.replace(/\D/g, '') : '';
    if (isCustomerMobileEnabled && !isWalkin) {
      if (!cleanMobile) {
        setValidationError('Mobile Number is required');
        triggerHaptic(hapticPatterns.warning);
        return;
      }
      if (!isValidIndianMobile(cleanMobile)) {
        setValidationError('Please enter a valid 10-digit mobile number (starts with 6-9)');
        triggerHaptic(hapticPatterns.warning);
        return;
      }
    }

    if (!deviceBrand.trim() || deviceBrand === 'Select Brand') {
      setValidationError('Device Brand is required. Please select a brand.');
      triggerHaptic(hapticPatterns.warning);
      return;
    }

    if (!deviceModel.trim()) {
      setValidationError('Device Model is required');
      triggerHaptic(hapticPatterns.warning);
      return;
    }

    if (!problem.trim()) {
      setValidationError('Problem / Complaint is required');
      triggerHaptic(hapticPatterns.warning);
      return;
    }

    const lifecycleError = validateStatusAndRepairResult(serviceStatus, repairResult);
    if (lifecycleError) {
      setValidationError(lifecycleError);
      triggerHaptic(hapticPatterns.warning);
      return;
    }

    setIsSaving(true);
    triggerHaptic(hapticPatterns.medium);

    try {
      const now = new Date();
      // Compute accurate Date object for the user-selected serviceDate (YYYY-MM-DD)
      let selectedDateObj = new Date();
      if (serviceDate) {
        const parts = serviceDate.split('-').map(Number);
        if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
          selectedDateObj = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
        }
      }
      const selectedDateIso = selectedDateObj.toISOString();

      const resolvedBranch =
        (selectedBranch === 'all'
          ? currentUser?.branch === 'all'
            ? 'main_branch'
            : currentUser?.branch
          : selectedBranch) || 'main_branch';

      const estCostNum = parseFloat(estimatedCost) || 0;
      const advNum = parseFloat(advanceAmount) || 0;

      const statusHistory = [
        {
          id: `HIST_${Date.now()}_0`,
          status: serviceStatus,
          repairResult: repairResult,
          timestamp: `${serviceDate} ${liveTime}`,
          date: selectedDateIso,
          technician: technician || 'Arul',
          notes: problem || 'Device received for service intake'
        }
      ];

      const resolvedCustomerName = isCustomerNameEnabled
        ? (isWalkin ? (customerName.trim() || 'Walk-in Customer') : customerName.trim())
        : 'Walk-in Customer';
      const resolvedCustomerMobile = isCustomerMobileEnabled
        ? (cleanMobile || (isWalkin ? 'N/A' : ''))
        : 'N/A';

      const newServiceJob: Transaction = {
        id: autoServiceId,
        serviceJobId: autoServiceId,
        date: `${serviceDate} ${liveTime}`,
        receivedDate: serviceDate,
        receivedTime: liveTime,
        branch: resolvedBranch as any,
        category: 'Service',
        customerName: resolvedCustomerName,
        customerMobile: resolvedCustomerMobile,
        customerAddress: customerAddress.trim(),
        brand: deviceBrand.trim(),
        model: `${deviceBrand} ${deviceModel}`.trim(),
        customerComplaint: problem.trim(),
        issue: problem.trim(),
        status: serviceStatus,
        currentStatus: serviceStatus,
        repairResult: repairResult,
        statusUpdatedAt: selectedDateIso,
        receivedAt: selectedDateIso,
        receivedDateTime: selectedDateIso,
        price: estCostNum,
        advance: advNum,
        paymentMode: 'Cash',
        paidStatus: paidStatus,
        statusHistory,
        remarks: remarks.trim(),
        staffId: currentUser?.staffId || currentUser?.id || 'STAFF001',
        staffName: technician || 'Arul',
        technician: technician || 'Arul',
        createdAt: selectedDateIso,
        updatedAt: now.toISOString(),
        createdBy: currentUser?.name || 'Staff'
      };

      // 1. Save with local-first IndexedDB queue and auto-sync
      await saveTransactionWithOfflineQueue(newServiceJob, 'transactions', 'create');

      // 2. Save customer record to customers collection if phone is available and not walk-in
      if (isCustomerMobileEnabled && cleanMobile && !isWalkin) {
        const custId = `CUS-${cleanMobile}`;
        const custRef = doc(db, 'customers', custId);
        setDoc(
          custRef,
          {
            id: custId,
            name: resolvedCustomerName,
            phone: cleanMobile,
            mobile: cleanMobile,
            address: customerAddress.trim(),
            lastServiceDate: serviceDate,
            updatedAt: now.toISOString()
          },
          { merge: true }
        ).catch((cErr) => console.warn('Customer auto-save:', cErr));
      }

      // 3. Trigger notification
      notifyServiceCreated(
        autoServiceId,
        resolvedCustomerName,
        `${deviceBrand} ${deviceModel}`.trim(),
        resolvedBranch,
        currentUser?.staffId
      ).catch(() => {});

      // 4. Update local state
      if (onServiceCreated) {
        onServiceCreated(newServiceJob);
      }
      if (setStatusMessage) {
        setStatusMessage(`Service entry #${autoServiceId} created successfully!`);
      }

      setCreatedServiceData(newServiceJob);
      setShowSuccessModal(true);
      triggerHaptic(hapticPatterns.success);
      handleResetForm();
    } catch (err) {
      console.error('Failed to save service entry:', err);
      handleFirestoreError(err, OperationType.WRITE, `transactions/${autoServiceId}`);
      setValidationError('Failed to save service entry. Please check your network connection.');
      triggerHaptic(hapticPatterns.warning);
    } finally {
      setIsSaving(false);
    }
  };

  // WhatsApp Share Helper
  const handleShareWhatsApp = (job: Transaction | null) => {
    if (!job) return;
    const phone = (job.customerMobile || '').replace(/\D/g, '');
    const text =
      `*A1 MOBILES - SERVICE ENTRY JOB SHEET*\n\n` +
      `🔖 *Service ID:* ${job.serviceJobId || job.id}\n` +
      `📅 *Date:* ${job.receivedDate || serviceDate} | ${job.receivedTime || liveTime}\n` +
      `👤 *Customer:* ${job.customerName}\n` +
      `📱 *Device:* ${job.model || job.brand}\n` +
      `⚠️ *Problem:* ${job.customerComplaint || 'Under Inspection'}\n` +
      `💰 *Estimated Cost:* ₹${job.price || 0}\n` +
      `💵 *Advance Paid:* ₹${job.advance || 0}\n` +
      `📌 *Status:* ${job.status || 'Received'}\n` +
      `🔧 *Technician:* ${job.staffName || technician}\n\n` +
      `Thank you for choosing A1 MOBILES! 🙏`;

    const encoded = encodeURIComponent(text);
    const url = phone ? `https://wa.me/91${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank');
  };

  if (!isOpen) return null;

  return (
    <div
      id="new-service-mobile-page"
      className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden no-scrollbar [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none] select-none text-slate-800 pb-20 flex justify-center app-unified-bg bg-[#FFF0F5]"
    >
      <div className="w-full max-w-[400px] mx-auto min-h-screen px-2.5 sm:px-3 pt-2 pb-28 mt-2 flex flex-col justify-between relative space-y-2.5 no-scrollbar [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none] overflow-x-clip app-unified-bg shadow-2xl">
        
        {/* ========================================================= */}
        {/* 1. TOP NAVIGATION BAR (EXACT MATCH WITH UPLOADED IMAGE)   */}
        {/* ========================================================= */}
        <div
          id="top-floating-header"
          style={{
            marginBottom: '6px',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="w-full bg-white/50 backdrop-blur-2xl border border-white/80 rounded-[36px] p-2 flex items-center justify-between shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.9)] transition-all select-none"
        >
          {/* Left: Rounded Squircle Back Button */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(hapticPatterns.light);
              if (isFormDirty) {
                setShowClearConfirm(true);
              } else {
                onClose();
              }
            }}
            style={{
              width: '38px',
              height: '38px',
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="rounded-[20px] bg-white/60 hover:bg-white/80 backdrop-blur-2xl border border-white/90 shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center text-[#1E2238] active:scale-95 transition-all cursor-pointer shrink-0"
            title="Back"
            aria-label="Back"
          >
            <ArrowLeft size={20} strokeWidth={2.4} className="text-[#1E2238]" />
          </button>

          {/* Center-Left: 4-Square Pink Grid Icon + Service Entry Title */}
          <div className="flex items-center gap-2 mx-auto">
            <div
              style={{
                width: '32px',
                height: '32px',
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="rounded-[18px] bg-white/60 backdrop-blur-2xl border border-white/80 shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center shrink-0"
            >
              <svg
                className="w-4.5 h-4.5 text-[#FF2D55]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect width="6.5" height="6.5" x="3.5" y="3.5" rx="1.8" />
                <rect width="6.5" height="6.5" x="14" y="3.5" rx="1.8" />
                <rect width="6.5" height="6.5" x="14" y="14" rx="1.8" />
                <rect width="6.5" height="6.5" x="3.5" y="14" rx="1.8" />
              </svg>
            </div>

            <h1
              style={{ fontSize: '15px' }}
              className="font-bold text-[#1E2238] tracking-tight leading-none"
            >
              Service Entry
            </h1>
          </div>

          {/* Right: Notification Bell & Profile Buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              style={{
                width: '38px',
                height: '38px',
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="rounded-full bg-white/60 hover:bg-white/80 backdrop-blur-2xl border border-white/80 shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center text-[#1E2238] relative active:scale-95 transition-all cursor-pointer shrink-0"
              title="Notifications"
            >
              <Bell size={18} strokeWidth={2.2} className="text-[#1E2238]" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-[#FF2D55] rounded-full ring-2 ring-white shadow-xs" />
            </button>

            <button
              type="button"
              style={{
                width: '38px',
                height: '38px',
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="rounded-full bg-white/60 hover:bg-white/80 backdrop-blur-2xl border border-white/80 shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center text-[#FF2D55] active:scale-95 transition-all cursor-pointer shrink-0"
              title="Profile"
            >
              <User size={20} strokeWidth={2.2} className="text-[#FF2D55]" />
            </button>
          </div>
        </div>

        {/* Toast Notification */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-emerald-600 text-white rounded-[16px] p-2.5 px-3.5 text-[12px] font-extrabold flex items-center gap-2 shadow-lg"
            >
              <Check size={16} strokeWidth={3} />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Validation Error Banner */}
        <AnimatePresence>
          {validationError && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-[18px] bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 text-[11.5px] font-bold flex items-center justify-between shadow-xs"
            >
              <div className="flex items-center gap-1.5">
                <AlertCircle size={15} className="shrink-0 text-rose-600" />
                <span>{validationError}</span>
              </div>
              <button
                type="button"
                onClick={() => setValidationError(null)}
                className="p-1 text-rose-400 hover:text-rose-700"
              >
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ========================================================= */}
        {/* 2. SERVICE ID (220px x 125px) + RIGHT 2 CARDS (125px x 55px) */}
        {/* ========================================================= */}
        <div 
          className="w-full flex items-center justify-between gap-2 pt-0.5"
          style={{ position: 'relative', zIndex: 40 }}
        >
          
          {/* ---------------- CARD 1: SERVICE ID TICKET -------------- */}
          <div
            id="service-id-ticket-card"
            style={{
              height: '125px',
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="relative flex-1 min-w-0 h-[125px] bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[22px] p-2.5 flex flex-col justify-between shadow-[0_8px_24px_rgba(255,175,195,0.24),inset_0_1px_2px_rgba(255,255,255,0.95)] overflow-hidden select-none"
          >
            {/* Specular gloss highlight */}
            <div className="absolute inset-x-0 top-0 h-[45%] bg-gradient-to-b from-white/70 to-transparent pointer-events-none rounded-t-[22px]" />

            {/* Left Semicircular Ticket Cutout Notch */}
            <div className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#FCEEF2] border-r border-white/80 shadow-[inset_1px_0_2px_rgba(0,0,0,0.06)] pointer-events-none z-10" />

            {/* Right Semicircular Ticket Cutout Notch */}
            <div className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#FCEEF2] border-l border-white/80 shadow-[inset_-1px_0_2px_rgba(0,0,0,0.06)] pointer-events-none z-10" />

            {/* Top Row: Ticket Badge + Actions (Copy & Refresh) */}
            <div className="relative z-10 flex items-center justify-between px-0.5">
              <div className="flex items-center gap-1.5">
                <div className="w-5 h-5 rounded-[8px] bg-rose-50 border border-rose-200/60 text-[#FF2D55] flex items-center justify-center shrink-0 shadow-2xs">
                  <Grid2x2 size={12} strokeWidth={2.4} />
                </div>
                <span className="text-[9px] font-black tracking-wider text-[#FF2D55] uppercase">
                  Service ID
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyServiceId}
                  className="w-6 h-6 rounded-[8px] bg-white/70 hover:bg-white text-slate-600 hover:text-[#FF2D55] border border-white/90 flex items-center justify-center active:scale-90 transition-all cursor-pointer shadow-2xs"
                  title="Copy Service ID"
                >
                  <Copy size={11} strokeWidth={2.4} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualRefreshCounter((c) => c + 1);
                    triggerHaptic(hapticPatterns.light);
                    setToastMessage('Service ID refreshed');
                    setTimeout(() => setToastMessage(null), 1500);
                  }}
                  className="w-6 h-6 rounded-[8px] bg-white/70 hover:bg-white text-slate-600 hover:text-[#FF2D55] border border-white/90 flex items-center justify-center active:scale-90 transition-all cursor-pointer shadow-2xs"
                  title="Regenerate Service ID"
                >
                  <RefreshCw size={11} strokeWidth={2.4} />
                </button>
              </div>
            </div>

            {/* Center: Prominent Bold Service ID Number */}
            <div className="relative z-10 text-center my-0.5">
              <span
                style={{
                  height: '24.9943px',
                  fontSize: '23px',
                }}
                className="font-chuck-noon font-bold text-[#0F172A] tracking-wider leading-none block drop-shadow-2xs"
              >
                {autoServiceId}
              </span>
            </div>

            {/* Bottom: Genuine Scannable CODE 128 Barcode with Service ID Number */}
            <div className="relative z-10 flex flex-col items-center justify-center w-full">
              <ServiceBarcode
                serviceId={autoServiceId}
                width={1.05}
                height={22}
                fontSize={9.5}
                displayValue={true}
                textColor="#0F172A"
                lineColor="#0F172A"
                background="#FFFFFF"
                rectWidth="142px"
                rectHeight="38px"
                style={{
                  width: '170.787px',
                  height: '51.7955px',
                }}
                className="bg-white rounded-[10px] border border-rose-100/70 shadow-2xs"
              />
            </div>
          </div>

          {/* ---------------- RIGHT STACK: 2 CARDS (TOP & BOTTOM) ----------------- */}
          <div 
            style={{ height: '125px' }}
            className="w-[126px] sm:w-[135px] h-[125px] shrink-0 flex flex-col justify-between"
          >
            {/* Top Card: Service Date Picker */}
            <button
              type="button"
              id="service-date-card"
              onClick={() => {
                setIsDatePickerOpen(true);
                triggerHaptic(hapticPatterns.light);
              }}
              style={{
                height: '55px',
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="w-full h-[55px] shrink-0 bg-white/45 hover:bg-white/65 active:scale-95 transition-all duration-200 border border-white/80 rounded-[18px] p-2 flex items-center justify-between cursor-pointer select-none shadow-[0_6px_20px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)] text-left group"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-7 h-7 rounded-[11px] bg-white/70 border border-white/90 text-[#FF2D55] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                  <CalendarIcon size={14} strokeWidth={2.4} />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-[7.5px] font-black uppercase tracking-wider text-slate-400 leading-none">
                    SERVICE DATE
                  </span>
                  <span className="text-[10.5px] font-extrabold text-[#111827] leading-tight mt-1 truncate">
                    {formatDDMMYYYY(serviceDate)}
                  </span>
                </div>
              </div>
              <ChevronDown size={12} className="text-slate-400 group-hover:text-[#FF2D55] shrink-0" />
            </button>

            {/* Bottom Card: Live Time */}
            <div
              id="current-time-card"
              style={{
                height: '55px',
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="w-full h-[55px] shrink-0 bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[18px] p-2 flex items-center justify-between select-none shadow-[0_6px_20px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)] text-left"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-7 h-7 rounded-[11px] bg-white/70 border border-white/90 text-[#FF2D55] flex items-center justify-center shrink-0 shadow-2xs">
                  <Clock size={14} strokeWidth={2.4} />
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="text-[7.5px] font-black uppercase tracking-wider text-slate-400 leading-none">
                      LIVE TIME
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  </div>
                  <span className="text-[10px] font-extrabold text-[#111827] leading-tight mt-1 truncate">
                    {liveTime}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 3. CUSTOMER DETAILS CARD (LIQUID GLASS DESIGN)            */}
        {/* ========================================================= */}
        {/* ========================================================= */}
        {/* 3. CUSTOMER DETAILS CARD (LIQUID GLASS DESIGN)            */}
        {/* ========================================================= */}
        <div
          id="customer-details-card"
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            zIndex: isCustomerDropdownOpen || isMobileDropdownOpen ? 120 : 30,
          }}
          className="relative w-full bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[22px] p-3 space-y-2.5 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)] transition-all"
        >
          {/* Card Header: User Icon + Title + Walk-in & Search Buttons */}
          <div className="flex items-center justify-between pb-1 border-b border-rose-100/60">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-[11px] bg-rose-50 border border-rose-200/70 text-[#FF2D55] flex items-center justify-center shadow-2xs">
                <User size={15} strokeWidth={2.4} />
              </div>
              <div>
                <h2 className="text-[13.5px] font-black text-[#111827] tracking-tight leading-none">
                  Customer Details
                </h2>
                <span className="text-[8.5px] font-semibold text-slate-400">
                  Client contact information
                </span>
              </div>
            </div>

            {/* Header Right: Walk-in & Search Buttons */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                id="walkin-customer-button"
                onClick={handleToggleWalkin}
                className={`text-[10.5px] font-extrabold px-2.5 py-1 rounded-full flex items-center gap-1 cursor-pointer active:scale-95 transition-all shadow-2xs border ${
                  isWalkinCustomer || customerName === 'Walk-in Customer'
                    ? 'bg-rose-500 text-white border-rose-500 shadow-[0_2px_8px_rgba(255,45,85,0.3)]'
                    : 'bg-white/70 hover:bg-white text-slate-700 border-rose-200/80'
                }`}
                title="Create entry as Walk-in customer without name or phone number"
              >
                <UserCheck size={11} strokeWidth={2.4} />
                <span>Walk-in</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                id="search-customer-button"
                onClick={() => {
                  if (!isCustomerNameEnabled) {
                    setIsCustomerNameEnabled(true);
                  }
                  if (isWalkinCustomer || customerName === 'Walk-in Customer') {
                    setIsWalkinCustomer(false);
                    setCustomerName('');
                  }
                  setIsCustomerDropdownOpen(true);
                  setTimeout(() => document.getElementById('input-customer-name')?.focus(), 40);
                  triggerHaptic(hapticPatterns.light);
                }}
                className="bg-white/70 hover:bg-white text-[#FF2D55] border border-rose-200/80 text-[10.5px] font-extrabold px-2.5 py-1 rounded-full flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all shadow-2xs"
              >
                <Search size={11} strokeWidth={2.4} />
                <span>Search</span>
              </button>
            </div>
          </div>

          {/* Fields: Customer Name & Mobile Number */}
          <div className="grid grid-cols-2 gap-2">
            {/* Customer Name */}
            <div className="relative">
              <div className="flex items-center justify-between mb-1 gap-1">
                <label className="text-[10px] font-extrabold text-slate-700 truncate">
                  Customer Name{' '}
                  {isCustomerNameEnabled && !isWalkinCustomer && customerName !== 'Walk-in Customer' ? (
                    <span className="text-[#FF2D55]">*</span>
                  ) : null}
                </label>
                <button
                  type="button"
                  tabIndex={-1}
                  id="toggle-customer-name-field"
                  onClick={() => {
                    const next = !isCustomerNameEnabled;
                    setIsCustomerNameEnabled(next);
                    if (!next) {
                      setIsCustomerDropdownOpen(false);
                    } else {
                      setTimeout(() => document.getElementById('input-customer-name')?.focus(), 40);
                    }
                    triggerHaptic(hapticPatterns.light);
                  }}
                  className={`px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider flex items-center gap-1 border transition-all cursor-pointer active:scale-95 shrink-0 ${
                    isCustomerNameEnabled
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                  title={isCustomerNameEnabled ? 'Turn OFF Customer Name field' : 'Turn ON Customer Name field'}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isCustomerNameEnabled ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  <span>{isCustomerNameEnabled ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              {isCustomerNameEnabled ? (
                <div
                  style={{ height: '50px' }}
                  className={`relative rounded-[14px] bg-white/60 border border-white/90 px-2.5 flex items-center justify-between focus-within:border-rose-400 focus-within:ring-2 focus-within:ring-rose-100 shadow-2xs transition-all ${
                    isCustomerDropdownOpen ? 'z-[9999]' : ''
                  }`}
                >
                  <input
                    type="text"
                    id="input-customer-name"
                    tabIndex={1}
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      if (isWalkinCustomer && e.target.value !== 'Walk-in Customer') {
                        setIsWalkinCustomer(false);
                      }
                      if (e.target.value.trim().length > 0) {
                        setIsCustomerDropdownOpen(true);
                      } else {
                        setIsCustomerDropdownOpen(false);
                      }
                    }}
                    onFocus={() => {
                      if (customerName.trim().length > 0 && customerName !== 'Walk-in Customer') {
                        setIsCustomerDropdownOpen(true);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Tab' && !e.shiftKey) {
                        e.preventDefault();
                        setIsCustomerDropdownOpen(false);
                        if (isCustomerMobileEnabled) {
                          document.getElementById('input-customer-mobile')?.focus();
                        } else {
                          document.getElementById('input-device-brand')?.focus();
                        }
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        setIsCustomerDropdownOpen(false);
                        if (isCustomerMobileEnabled) {
                          document.getElementById('input-customer-mobile')?.focus();
                        } else {
                          document.getElementById('input-device-brand')?.focus();
                        }
                      }
                    }}
                    placeholder="Enter name"
                    className="w-full bg-transparent text-[11px] font-bold text-slate-800 placeholder-slate-400 outline-none"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setIsCustomerDropdownOpen((v) => !v)}
                    className="text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    <ChevronDown size={13} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    setIsCustomerNameEnabled(true);
                    setTimeout(() => document.getElementById('input-customer-name')?.focus(), 40);
                    triggerHaptic(hapticPatterns.light);
                  }}
                  style={{ height: '50px' }}
                  className="w-full rounded-[14px] bg-white/35 border border-dashed border-rose-200/80 px-2.5 flex items-center justify-between text-slate-400 hover:bg-white/50 transition-all cursor-pointer"
                >
                  <span className="text-[10px] font-bold truncate">Off (Walk-in)</span>
                  <span className="text-[8px] font-black text-[#FF2D55] bg-rose-50 px-1.5 py-0.5 rounded-full shrink-0">
                    Turn On
                  </span>
                </button>
              )}

              {/* Autocomplete dropdown directly BELOW field - never covers typed text */}
              {isCustomerNameEnabled && isCustomerDropdownOpen && customerName !== 'Walk-in Customer' && nameSuggestions.length > 0 && (
                <>
                  <div
                    className="fixed inset-0"
                    style={{ zIndex: 9998 }}
                    onClick={() => setIsCustomerDropdownOpen(false)}
                  />
                  <div 
                    style={{ zIndex: 9999 }}
                    className="absolute top-full mt-1.5 left-0 w-[270px] max-w-[calc(400px-32px)] bg-white rounded-[16px] shadow-[0_16px_36px_rgba(0,0,0,0.22),0_4px_12px_rgba(255,45,85,0.18)] border border-pink-200 p-1.5 max-h-52 overflow-y-auto"
                  >
                    {nameSuggestions.map((c, idx) => (
                      <div
                        key={idx}
                        onClick={() => {
                          handleSelectCustomer(c);
                          if (isCustomerMobileEnabled) {
                            document.getElementById('input-customer-mobile')?.focus();
                          } else {
                            document.getElementById('input-device-brand')?.focus();
                          }
                        }}
                        className="p-2 rounded-[10px] hover:bg-rose-50 cursor-pointer flex items-center justify-between transition-colors border-b border-slate-50 last:border-b-0"
                      >
                        <div className="flex flex-col text-left truncate mr-2">
                          <span className="text-[11px] font-bold text-slate-900 truncate">
                            {c.name}
                          </span>
                          <span className="text-[9.5px] font-mono text-slate-500">
                            {c.phone}
                          </span>
                        </div>
                        <span className="text-[9.5px] font-extrabold text-[#FF2D55] bg-rose-50 px-2 py-0.5 rounded-full shrink-0">
                          Select
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Mobile Number */}
            <div className="relative">
              <div className="flex items-center justify-between mb-1 gap-1">
                <label className="text-[10px] font-extrabold text-slate-700 truncate">
                  Mobile Number{' '}
                  {isCustomerMobileEnabled && !isWalkinCustomer && customerName !== 'Walk-in Customer' ? (
                    <span className="text-[#FF2D55]">*</span>
                  ) : null}
                </label>
                <button
                  type="button"
                  tabIndex={-1}
                  id="toggle-customer-mobile-field"
                  onClick={() => {
                    const next = !isCustomerMobileEnabled;
                    setIsCustomerMobileEnabled(next);
                    if (!next) {
                      setIsMobileDropdownOpen(false);
                    } else {
                      setTimeout(() => document.getElementById('input-customer-mobile')?.focus(), 40);
                    }
                    triggerHaptic(hapticPatterns.light);
                  }}
                  className={`px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider flex items-center gap-1 border transition-all cursor-pointer active:scale-95 shrink-0 ${
                    isCustomerMobileEnabled
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                  title={isCustomerMobileEnabled ? 'Turn OFF Mobile Number field' : 'Turn ON Mobile Number field'}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isCustomerMobileEnabled ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  <span>{isCustomerMobileEnabled ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              {isCustomerMobileEnabled ? (
                <div
                  style={{ height: '50px' }}
                  className={`relative rounded-[14px] bg-white/60 border border-white/90 px-2.5 flex items-center justify-between focus-within:border-rose-400 focus-within:ring-2 focus-within:ring-rose-100 shadow-2xs transition-all ${
                    isMobileDropdownOpen ? 'z-[9999]' : ''
                  }`}
                >
                  <input
                    type="tel"
                    id="input-customer-mobile"
                    tabIndex={2}
                    maxLength={10}
                    value={customerMobile}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setCustomerMobile(val);
                      if (val.trim().length > 0) {
                        setIsMobileDropdownOpen(true);
                      } else {
                        setIsMobileDropdownOpen(false);
                      }
                    }}
                    onFocus={() => {
                      if (customerMobile.trim().length > 0) {
                        setIsMobileDropdownOpen(true);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Tab' && !e.shiftKey) {
                        e.preventDefault();
                        setIsMobileDropdownOpen(false);
                        document.getElementById('input-device-brand')?.focus();
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        setIsMobileDropdownOpen(false);
                        document.getElementById('input-device-brand')?.focus();
                      }
                    }}
                    placeholder="10-digit number"
                    className="w-full bg-transparent text-[11px] font-bold text-slate-800 placeholder-slate-400 outline-none"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setIsMobileDropdownOpen((v) => !v)}
                    className="text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    <ChevronDown size={13} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    setIsCustomerMobileEnabled(true);
                    setTimeout(() => document.getElementById('input-customer-mobile')?.focus(), 40);
                    triggerHaptic(hapticPatterns.light);
                  }}
                  style={{ height: '50px' }}
                  className="w-full rounded-[14px] bg-white/35 border border-dashed border-rose-200/80 px-2.5 flex items-center justify-between text-slate-400 hover:bg-white/50 transition-all cursor-pointer"
                >
                  <span className="text-[10px] font-bold truncate">Mobile Off</span>
                  <span className="text-[8px] font-black text-[#FF2D55] bg-rose-50 px-1.5 py-0.5 rounded-full shrink-0">
                    Turn On
                  </span>
                </button>
              )}

              {/* Mobile autocomplete dropdown directly BELOW Mobile field - never covers typed text */}
              {isCustomerMobileEnabled && isMobileDropdownOpen && mobileSuggestions.length > 0 && (
                <>
                  <div
                    className="fixed inset-0"
                    style={{ zIndex: 9998 }}
                    onClick={() => setIsMobileDropdownOpen(false)}
                  />
                  <div 
                    style={{ zIndex: 9999 }}
                    className="absolute top-full mt-1.5 right-0 w-[270px] max-w-[calc(400px-32px)] bg-white rounded-[16px] shadow-[0_16px_36px_rgba(0,0,0,0.22),0_4px_12px_rgba(255,45,85,0.18)] border border-pink-200 p-1.5 max-h-52 overflow-y-auto"
                  >
                    {mobileSuggestions.map((c, idx) => (
                      <div
                        key={idx}
                        onClick={() => {
                          handleSelectCustomer(c);
                          document.getElementById('input-device-brand')?.focus();
                        }}
                        className="p-2 rounded-[10px] hover:bg-rose-50 cursor-pointer flex items-center justify-between transition-colors border-b border-slate-50 last:border-b-0"
                      >
                        <div className="flex flex-col text-left truncate mr-2">
                          <span className="text-[11px] font-bold text-slate-900 truncate">
                            {c.name}
                          </span>
                          <span className="text-[9.5px] font-mono text-slate-500">
                            {c.phone}
                          </span>
                        </div>
                        <span className="text-[9.5px] font-extrabold text-[#FF2D55] bg-rose-50 px-2 py-0.5 rounded-full shrink-0">
                          Select
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 4. DEVICE DETAILS CARD (BRAND LIST + MODEL + PROBLEM)     */}
        {/* ========================================================= */}
        <div
          id="device-details-card"
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            zIndex: isBrandDropdownOpen || isModelDropdownOpen ? 120 : 20,
          }}
          className="relative w-full bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[22px] p-3 space-y-2.5 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)] transition-all"
        >
          {/* Card Header: Smartphone Icon + Title */}
          <div className="flex items-center justify-between pb-1 border-b border-rose-100/60">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-[11px] bg-rose-50 border border-rose-200/70 text-[#FF2D55] flex items-center justify-center shadow-2xs">
                <Smartphone size={15} strokeWidth={2.4} />
              </div>
              <div>
                <h2 className="text-[13.5px] font-black text-[#111827] tracking-tight leading-none">
                  Device Details
                </h2>
                <span className="text-[8.5px] font-semibold text-slate-400">
                  Select brand, type model & complaint
                </span>
              </div>
            </div>

            <span className="text-[9px] font-extrabold text-[#FF2D55] bg-rose-50 border border-rose-200/60 px-2 py-0.5 rounded-full">
              {deviceBrand}
            </span>
          </div>

          {/* Row 1: Brand (Searchable Input + All Brands List) & Model Type Input */}
          <div className="grid grid-cols-2 gap-2">
            {/* Brand Input with search & dropdown list */}
            <div className="relative">
              <label className="text-[10px] font-extrabold text-slate-700 mb-1 block">
                Brand <span className="text-[#FF2D55]">*</span>
              </label>
              <div
                style={{ height: '46px' }}
                className={`relative rounded-[14px] bg-white/60 border border-white/90 px-2.5 flex items-center justify-between focus-within:border-rose-400 focus-within:ring-2 focus-within:ring-rose-100 shadow-2xs transition-all ${
                  isBrandDropdownOpen ? 'z-[9999]' : ''
                }`}
              >
                <input
                  type="text"
                  id="input-device-brand"
                  tabIndex={3}
                  value={deviceBrand === 'Select Brand' ? '' : deviceBrand}
                  onChange={(e) => {
                    setDeviceBrand(e.target.value);
                    setIsBrandDropdownOpen(true);
                  }}
                  onFocus={() => {
                    setIsBrandDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Tab' && !e.shiftKey) {
                      e.preventDefault();
                      setIsBrandDropdownOpen(false);
                      document.getElementById('input-device-model')?.focus();
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      if (filteredBrands.length > 0) {
                        setDeviceBrand(filteredBrands[0]);
                      }
                      setIsBrandDropdownOpen(false);
                      document.getElementById('input-device-model')?.focus();
                    }
                  }}
                  placeholder="Select Brand"
                  className="w-full bg-transparent text-[11px] font-extrabold text-slate-800 placeholder-slate-400 outline-none"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setIsBrandDropdownOpen((v) => !v)}
                  className="text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <ChevronDown size={13} className="shrink-0" />
                </button>
              </div>

              {/* All Brand List Dropdown directly BELOW Brand field - never covers typed text */}
              {isBrandDropdownOpen && filteredBrands.length > 0 && (
                <>
                  <div
                    className="fixed inset-0"
                    style={{ zIndex: 9998 }}
                    onClick={() => setIsBrandDropdownOpen(false)}
                  />
                  <div 
                    style={{ zIndex: 9999 }}
                    className="absolute top-full mt-1.5 left-0 w-[240px] max-w-[calc(400px-32px)] bg-white rounded-[18px] shadow-[0_16px_36px_rgba(0,0,0,0.22),0_4px_12px_rgba(255,45,85,0.18)] border border-pink-200 p-1.5 max-h-56 overflow-y-auto"
                  >
                    {filteredBrands.map((b) => (
                      <div
                        key={b}
                        onClick={() => {
                          setDeviceBrand(b);
                          setDeviceModel('');
                          setIsBrandDropdownOpen(false);
                          triggerHaptic(hapticPatterns.light);
                          document.getElementById('input-device-model')?.focus();
                        }}
                        className={`p-2 px-2.5 rounded-[10px] text-[11px] font-extrabold cursor-pointer flex items-center justify-between transition-colors ${
                          deviceBrand.toLowerCase() === b.toLowerCase()
                            ? 'bg-rose-50 text-[#FF2D55]'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>{b}</span>
                        {deviceBrand.toLowerCase() === b.toLowerCase() && <Check size={13} />}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Model (Type custom model or choose) */}
            <div className="relative">
              <label className="text-[10px] font-extrabold text-slate-700 mb-1 block">
                Model <span className="text-[#FF2D55]">*</span>
              </label>
              <div
                style={{ height: '46px' }}
                className={`relative rounded-[14px] bg-white/60 border border-white/90 px-2.5 flex items-center justify-between focus-within:border-rose-400 focus-within:ring-2 focus-within:ring-rose-100 shadow-2xs transition-all ${
                  isModelDropdownOpen ? 'z-[9999]' : ''
                }`}
              >
                <input
                  type="text"
                  id="input-device-model"
                  tabIndex={4}
                  value={deviceModel}
                  onChange={(e) => {
                    setDeviceModel(e.target.value);
                    setIsModelDropdownOpen(true);
                  }}
                  onFocus={() => {
                    if (filteredModels.length > 0) setIsModelDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Tab' && !e.shiftKey) {
                      e.preventDefault();
                      setIsModelDropdownOpen(false);
                      document.getElementById('input-problem-complaint')?.focus();
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      setIsModelDropdownOpen(false);
                      document.getElementById('input-problem-complaint')?.focus();
                    }
                  }}
                  placeholder="e.g. iPhone 14 / S23"
                  className="w-full bg-transparent text-[11px] font-bold text-slate-800 placeholder-slate-400 outline-none"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setIsModelDropdownOpen((v) => !v)}
                  className="text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <ChevronDown size={13} />
                </button>
              </div>

              {/* Model suggestions dropdown directly BELOW Model field - never covers typed text */}
              {isModelDropdownOpen && filteredModels.length > 0 && (
                <>
                  <div
                    className="fixed inset-0"
                    style={{ zIndex: 9998 }}
                    onClick={() => setIsModelDropdownOpen(false)}
                  />
                  <div 
                    style={{ zIndex: 9999 }}
                    className="absolute top-full mt-1.5 right-0 w-[240px] max-w-[calc(400px-32px)] bg-white rounded-[18px] shadow-[0_16px_36px_rgba(0,0,0,0.22),0_4px_12px_rgba(255,45,85,0.18)] border border-pink-200 p-1.5 max-h-52 overflow-y-auto"
                  >
                    {filteredModels.map((m) => (
                      <div
                        key={m}
                        onClick={() => {
                          setDeviceModel(m);
                          setIsModelDropdownOpen(false);
                          triggerHaptic(hapticPatterns.light);
                          document.getElementById('input-problem-complaint')?.focus();
                        }}
                        className={`p-1.5 px-2 rounded-[10px] text-[10.5px] font-bold cursor-pointer flex items-center justify-between transition-colors ${
                          deviceModel === m
                            ? 'bg-rose-50 text-[#FF2D55]'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{m}</span>
                        {deviceModel === m && <Check size={13} />}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Row 2: Problem / Complaint input & quick chips */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-extrabold text-slate-700 block">
                Problem / Complaint <span className="text-[#FF2D55]">*</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  handleVoiceInput('problem', problem, setProblem, setIsListeningProblem)
                }
                className={`flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full transition-all ${
                  isListeningProblem
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'bg-white/70 text-[#FF2D55] border border-rose-200'
                }`}
              >
                {isListeningProblem ? <MicOff size={11} /> : <Mic size={11} />}
                <span>{isListeningProblem ? 'Listening...' : 'Voice'}</span>
              </button>
            </div>

            <div style={{ height: '65px' }} className="rounded-[14px] bg-white/60 border border-white/90 p-2 shadow-2xs">
              <textarea
                id="input-problem-complaint"
                tabIndex={5}
                rows={2}
                maxLength={200}
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Tab' && !e.shiftKey) {
                    e.preventDefault();
                    document.getElementById('select-technician-field')?.focus();
                  }
                }}
                placeholder="Enter customer problem or select quick tags below..."
                className="w-full bg-transparent text-[11px] font-medium text-slate-800 placeholder-slate-400 outline-none resize-none leading-relaxed"
              />
            </div>

            {/* Quick Problem Chips */}
            <div className="flex flex-wrap gap-1 pt-0.5">
              {COMMON_PROBLEMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setProblem((prev) => (prev ? `${prev}, ${p}` : p));
                    triggerHaptic(hapticPatterns.light);
                  }}
                  className="text-[8.5px] font-bold bg-white/70 hover:bg-white text-slate-700 hover:text-[#FF2D55] border border-white/90 rounded-full px-2 py-0.5 shadow-2xs active:scale-95 transition-all cursor-pointer capitalize"
                >
                  + {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 5. SERVICE DETAILS CARD                                   */}
        {/* ========================================================= */}
        <div
          id="service-details-card"
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            zIndex: isRepairResultDropdownOpen || isTechnicianDropdownOpen || isPaidDropdownOpen ? 120 : 10,
          }}
          className="relative w-full bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[22px] p-3 space-y-2.5 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)] transition-all"
        >
          {/* Card Header: Wrench Icon + Title */}
          <div className="flex items-center justify-between pb-1 border-b border-rose-100/60">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-[11px] bg-rose-50 border border-rose-200/70 text-[#FF2D55] flex items-center justify-center shadow-2xs">
                <Wrench size={15} strokeWidth={2.4} />
              </div>
              <div>
                <h2 className="text-[13.5px] font-black text-[#111827] tracking-tight leading-none">
                  Service Details
                </h2>
                <span className="text-[8.5px] font-semibold text-slate-400">
                  Status, technician, pricing & payment
                </span>
              </div>
            </div>
          </div>

          {/* 1. Service Status: Horizontal Chips */}
          <div>
            <label className="text-[10px] font-extrabold text-slate-700 mb-1 block">
              Service Status <span className="text-[#FF2D55]">*</span>
            </label>
            <div className="grid grid-cols-6 gap-1">
              {SERVICE_STATUS_LIST.map((st) => {
                const isSelected = serviceStatus === st.id;
                const IconComponent = st.icon;

                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setSelectedTechForStatus(technician || 'Arul');
                      setStatusTechnicianModal({ targetStatus: st.id });
                      triggerHaptic(hapticPatterns.light);
                    }}
                    className={`rounded-[12px] py-1.5 px-0.5 flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-rose-50 border border-rose-400 text-[#FF2D55] shadow-xs font-black'
                        : 'bg-white/60 border border-white/90 text-slate-600 hover:bg-white font-bold'
                    }`}
                  >
                    <IconComponent
                      size={13}
                      strokeWidth={isSelected ? 2.6 : 2}
                      style={{ color: isSelected ? '#FF2D55' : st.color }}
                    />
                    <span className="text-[8.5px] tracking-tight leading-none truncate max-w-full">
                      {st.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick Assigned Technician Info Badge */}
            <div className="flex items-center justify-between px-2.5 py-1 bg-white/70 border border-white/90 rounded-[11px] shadow-2xs mt-1">
              <div className="flex items-center gap-1.5">
                <div className="w-4 h-4 rounded-full bg-[#FF2D55]/10 text-[#FF2D55] flex items-center justify-center text-[9px] font-black">
                  {technician ? technician[0] : 'A'}
                </div>
                <span className="text-[9.5px] font-semibold text-slate-500">
                  Assigned Technician: <strong className="text-slate-800 font-extrabold">{technician}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedTechForStatus(technician || 'Arul');
                  setStatusTechnicianModal({ targetStatus: serviceStatus });
                }}
                className="text-[9px] font-black text-[#FF2D55] hover:underline cursor-pointer"
              >
                Change
              </button>
            </div>
          </div>

          {/* 2. Repair Result & Technician (Arul, Logesh, Krishna, Dhinesh, Manimaran) */}
          <div className="grid grid-cols-2 gap-2">
            {/* Repair Result */}
            <div className="relative">
              <label className="text-[10px] font-extrabold text-slate-700 mb-1 block">
                Repair Result <span className="text-[#FF2D55]">*</span>
              </label>
              <div
                onClick={() => setIsRepairResultDropdownOpen((v) => !v)}
                className="rounded-[14px] bg-white/60 border border-white/90 px-2.5 h-[38px] flex items-center justify-between cursor-pointer hover:border-rose-300 shadow-2xs transition-all"
              >
                <span className="text-[10.5px] font-bold text-slate-800 truncate">
                  {repairResult}
                </span>
                <ChevronDown size={13} className="text-slate-400 shrink-0" />
              </div>

              {/* Repair Result dropdown with click-away backdrop and high z-index */}
              {isRepairResultDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0"
                    style={{ zIndex: 9998 }}
                    onClick={() => setIsRepairResultDropdownOpen(false)}
                  />
                  <div 
                    style={{ zIndex: 9999 }}
                    className="absolute top-full mt-1.5 left-0 w-full bg-white rounded-[16px] shadow-[0_16px_36px_rgba(0,0,0,0.2),0_4px_12px_rgba(255,45,85,0.15)] border border-pink-200 p-1"
                  >
                    {REPAIR_RESULT_LIST.map((r) => (
                      <div
                        key={r.id}
                        onClick={() => {
                          setRepairResult(r.id);
                          setIsRepairResultDropdownOpen(false);
                          triggerHaptic(hapticPatterns.light);
                        }}
                        className={`p-1.5 px-2 rounded-[10px] text-[10.5px] font-bold cursor-pointer flex items-center justify-between transition-colors ${
                          repairResult === r.id
                            ? 'bg-rose-50 text-[#FF2D55]'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{r.label}</span>
                        {repairResult === r.id && <Check size={13} />}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Technician (Arul, Logesh, Krishna, Dhinesh, Manimaran) */}
            <div className="relative">
              <label className="text-[10px] font-extrabold text-slate-700 mb-1 block">
                Technician <span className="text-[#FF2D55]">*</span>
              </label>
              <div
                id="select-technician-field"
                tabIndex={6}
                role="button"
                onClick={() => setIsTechnicianDropdownOpen((v) => !v)}
                onKeyDown={(e) => {
                  if (e.key === 'Tab' && !e.shiftKey) {
                    e.preventDefault();
                    setIsTechnicianDropdownOpen(false);
                    document.getElementById('input-estimated-cost')?.focus();
                  } else if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setIsTechnicianDropdownOpen((v) => !v);
                  }
                }}
                className="rounded-[14px] bg-white/60 border border-white/90 px-2.5 h-[38px] flex items-center justify-between cursor-pointer hover:border-rose-300 focus:border-rose-400 focus:ring-2 focus:ring-rose-100 shadow-2xs transition-all outline-none"
              >
                <span className="text-[11px] font-bold text-slate-800 truncate">
                  {technician}
                </span>
                <ChevronDown size={13} className="text-slate-400 shrink-0" />
              </div>

              {/* Technician dropdown with click-away backdrop and high z-index */}
              {isTechnicianDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0"
                    style={{ zIndex: 9998 }}
                    onClick={() => setIsTechnicianDropdownOpen(false)}
                  />
                  <div 
                    style={{ zIndex: 9999 }}
                    className="absolute top-full mt-1.5 left-0 right-0 bg-white rounded-[16px] shadow-[0_16px_36px_rgba(0,0,0,0.2),0_4px_12px_rgba(255,45,85,0.15)] border border-pink-200 p-1"
                  >
                    {TECHNICIANS.map((tech) => (
                      <div
                        key={tech}
                        onClick={() => {
                          setTechnician(tech);
                          setIsTechnicianDropdownOpen(false);
                          triggerHaptic(hapticPatterns.light);
                          document.getElementById('input-estimated-cost')?.focus();
                        }}
                        className={`p-1.5 px-2.5 rounded-[10px] text-[11px] font-bold cursor-pointer flex items-center justify-between transition-colors ${
                          technician === tech
                            ? 'bg-rose-50 text-[#FF2D55]'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>{tech}</span>
                        {technician === tech && <Check size={13} />}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 3. Estimated Cost, Advance Amount, Payment Status */}
          <div className="grid grid-cols-[1fr_1fr_1.1fr] gap-2 items-center">
            {/* Estimated Cost */}
            <div>
              <label className="text-[9.5px] font-extrabold text-slate-700 mb-1 block truncate">
                Estimated Cost
              </label>
              <div className="rounded-[14px] bg-white/60 border border-white/90 px-2 h-[38px] flex items-center gap-1 focus-within:border-rose-400 shadow-2xs transition-all">
                <span className="text-[11px] font-black text-[#FF2D55]">₹</span>
                <input
                  type="number"
                  id="input-estimated-cost"
                  tabIndex={7}
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Tab' && !e.shiftKey) {
                      e.preventDefault();
                      document.getElementById('save-service-entry-button')?.focus();
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      document.getElementById('save-service-entry-button')?.focus();
                    }
                  }}
                  placeholder="0"
                  className="w-full bg-transparent text-[11px] font-bold text-slate-800 placeholder-slate-400 outline-none"
                />
              </div>
            </div>

            {/* Advance Amount */}
            <div>
              <label className="text-[9.5px] font-extrabold text-slate-700 mb-1 block truncate">
                Advance Amount
              </label>
              <div className="rounded-[14px] bg-white/60 border border-white/90 px-2 h-[38px] flex items-center gap-1 focus-within:border-rose-400 shadow-2xs transition-all">
                <span className="text-[11px] font-black text-[#FF2D55]">₹</span>
                <input
                  type="number"
                  id="input-advance-amount"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value)}
                  placeholder="0"
                  className="w-full bg-transparent text-[11px] font-bold text-slate-800 placeholder-slate-400 outline-none"
                />
              </div>
            </div>

            {/* Payment Status */}
            <div className="relative">
              <label className="text-[9.5px] font-extrabold text-slate-700 mb-1 block truncate">
                Payment Status <span className="text-[#FF2D55]">*</span>
              </label>
              <div
                onClick={() => setIsPaidDropdownOpen((v) => !v)}
                className="rounded-[14px] bg-white/60 border border-white/90 px-2 h-[38px] flex items-center justify-between cursor-pointer hover:border-rose-300 shadow-2xs transition-all"
              >
                <span className="text-[10px] font-black text-[#FF2D55] truncate">
                  {paidStatus}
                </span>
                <ChevronDown size={12} className="text-slate-400 shrink-0" />
              </div>

              {/* Payment Status dropdown with click-away backdrop and high z-index */}
              {isPaidDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0"
                    style={{ zIndex: 9998 }}
                    onClick={() => setIsPaidDropdownOpen(false)}
                  />
                  <div 
                    style={{ zIndex: 9999 }}
                    className="absolute top-full mt-1.5 right-0 w-28 bg-white rounded-[16px] shadow-[0_16px_36px_rgba(0,0,0,0.2),0_4px_12px_rgba(255,45,85,0.15)] border border-pink-200 p-1"
                  >
                    {PAID_STATUS_LIST.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => {
                          setPaidStatus(p.id);
                          setIsPaidDropdownOpen(false);
                          triggerHaptic(hapticPatterns.light);
                        }}
                        className={`p-1.5 px-2 rounded-[10px] text-[10.5px] font-bold cursor-pointer flex items-center justify-between transition-colors ${
                          paidStatus === p.id
                            ? 'bg-rose-50 text-[#FF2D55]'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{p.label}</span>
                        {paidStatus === p.id && <Check size={12} />}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 6. REMARKS CARD (LIQUID GLASS DESIGN)                     */}
        {/* ========================================================= */}
        <div
          id="remarks-card"
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            zIndex: 5,
          }}
          className="relative w-full bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[22px] p-3 space-y-2 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)]"
        >
          <div className="flex items-center justify-between pb-1 border-b border-rose-100/60">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-[11px] bg-rose-50 border border-rose-200/70 text-[#FF2D55] flex items-center justify-center shadow-2xs">
                <MessageSquare size={15} strokeWidth={2.4} />
              </div>
              <h2 className="text-[13.5px] font-black text-[#111827] tracking-tight leading-none">
                Remarks <span className="text-slate-400 font-normal text-[11px]">(Optional)</span>
              </h2>
            </div>

            <button
              type="button"
              onClick={() =>
                handleVoiceInput('remarks', remarks, setRemarks, setIsListeningRemarks)
              }
              className={`flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full transition-all ${
                isListeningRemarks
                  ? 'bg-rose-500 text-white animate-pulse'
                  : 'bg-white/70 text-[#FF2D55] border border-rose-200'
              }`}
            >
              {isListeningRemarks ? <MicOff size={11} /> : <Mic size={11} />}
              <span>{isListeningRemarks ? 'Listening...' : 'Voice'}</span>
            </button>
          </div>

          <div className="rounded-[14px] bg-white/60 border border-white/90 p-2 shadow-2xs">
            <textarea
              id="input-remarks"
              rows={2}
              maxLength={200}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Enter special intake notes, accessories received, etc..."
              className="w-full bg-transparent text-[11px] font-medium text-slate-800 placeholder-slate-400 outline-none resize-none leading-relaxed"
            />
          </div>
        </div>

        {/* ========================================================= */}
        {/* 7. BOTTOM ACTION BUTTONS: CLEAR FORM + SAVE SERVICE ENTRY */}
        {/* ========================================================= */}
        <div 
          className="w-full grid grid-cols-[1fr_1.8fr] gap-2.5 pt-1 pb-4"
          style={{ position: 'relative', zIndex: 1 }}
        >
          {/* Clear Form Button */}
          <button
            type="button"
            id="clear-form-button"
            onClick={() => {
              triggerHaptic(hapticPatterns.light);
              if (isFormDirty) {
                setShowClearConfirm(true);
              } else {
                handleResetForm();
              }
            }}
            style={{
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
            }}
            className="h-[48px] rounded-[18px] bg-white/50 hover:bg-white/70 border border-rose-200 text-[#FF2D55] font-black text-[13px] flex items-center justify-center gap-1.5 shadow-[0_4px_16px_rgba(255,175,195,0.15)] active:scale-95 transition-all cursor-pointer"
          >
            <RotateCcw size={16} strokeWidth={2.4} />
            <span>Clear Form</span>
          </button>

          {/* Save Service Entry Button */}
          <button
            type="button"
            id="save-service-entry-button"
            tabIndex={8}
            disabled={isSaving}
            onClick={handleSaveServiceEntry}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleSaveServiceEntry();
              }
            }}
            style={{
              background: 'linear-gradient(135deg, #FF2D55 0%, #E11D48 50%, #BE123C 100%)',
              boxShadow: '0 8px 24px rgba(255, 45, 85, 0.38), inset 0 1px 2px rgba(255, 255, 255, 0.45)',
            }}
            className="h-[48px] rounded-[18px] text-white font-black text-[13.5px] flex items-center justify-center gap-2 active:scale-95 hover:brightness-105 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Save size={17} strokeWidth={2.4} className="text-white" />
            )}
            <span>{isSaving ? 'Saving...' : 'Save Service Entry'}</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MODAL: ASSIGN TECHNICIAN POPUP ON STATUS CHANGE          */}
      {/* ========================================================= */}
      <AnimatePresence>
        {statusTechnicianModal && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setStatusTechnicianModal(null)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 10 }}
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="relative z-10 w-full max-w-[325px] bg-white/95 backdrop-blur-2xl rounded-[28px] p-4 shadow-2xl border border-pink-100/90 space-y-3"
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-2 border-b border-rose-100/60">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-[12px] bg-rose-50 border border-rose-200/80 text-[#FF2D55] flex items-center justify-center shadow-2xs">
                    <Wrench size={16} strokeWidth={2.4} />
                  </div>
                  <div>
                    <h3 className="text-[13px] font-black text-slate-900 leading-tight">
                      Assign Technician
                    </h3>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[9px] font-bold text-slate-400">
                        Status:
                      </span>
                      <span className="text-[9px] font-black px-1.5 py-0.2 rounded-full bg-rose-50 border border-rose-200 text-[#FF2D55]">
                        {statusTechnicianModal.targetStatus}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStatusTechnicianModal(null)}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Informative Note */}
              <div className="bg-amber-50/70 border border-amber-200/60 rounded-[14px] p-2 flex items-start gap-2">
                <span className="text-amber-600 text-[12px] shrink-0">ℹ️</span>
                <p className="text-[9.5px] font-semibold text-amber-900 leading-tight">
                  Intake staff and servicing technician may differ. Select who is servicing this device:
                </p>
              </div>

              {/* Technician Radio List (Arul, Logesh, Krishna, Dhinesh, Manimaran) */}
              <div className="space-y-1.5 pt-0.5">
                {TECHNICIANS.map((tech) => {
                  const isSelected = selectedTechForStatus === tech;
                  return (
                    <div
                      key={tech}
                      onClick={() => {
                        setSelectedTechForStatus(tech);
                        triggerHaptic(hapticPatterns.light);
                      }}
                      className={`p-2 rounded-[14px] border cursor-pointer flex items-center justify-between transition-all active:scale-[0.98] ${
                        isSelected
                          ? 'bg-rose-50/80 border-[#FF2D55] shadow-xs'
                          : 'bg-white/60 border-slate-100 hover:bg-white hover:border-rose-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-7 h-7 rounded-[10px] flex items-center justify-center text-[11px] font-black transition-colors ${
                            isSelected
                              ? 'bg-[#FF2D55] text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {tech[0]}
                        </div>
                        <div>
                          <p className={`text-[11.5px] font-bold leading-none ${isSelected ? 'text-[#FF2D55] font-black' : 'text-slate-800'}`}>
                            {tech}
                          </p>
                          <span className="text-[8.5px] font-semibold text-slate-400">
                            Mobile Repair Technician
                          </span>
                        </div>
                      </div>

                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center border transition-all ${
                          isSelected
                            ? 'bg-[#FF2D55] border-[#FF2D55] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check size={10} strokeWidth={3} />}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-rose-100/60">
                <button
                  type="button"
                  onClick={() => setStatusTechnicianModal(null)}
                  className="h-[34px] rounded-[12px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-colors active:scale-95 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const newStatus = statusTechnicianModal.targetStatus;
                    setServiceStatus(newStatus);
                    setTechnician(selectedTechForStatus);
                    if (newStatus === 'Ready' && (repairResult === 'Not Decided Yet' || repairResult === 'Repair Failed')) {
                      setRepairResult('Repaired Successfully');
                    } else if (newStatus === 'Cancelled' && repairResult === 'Not Decided Yet') {
                      setRepairResult('Returned Without Repair');
                    }
                    setStatusTechnicianModal(null);
                    triggerHaptic(hapticPatterns.success);
                    setToastMessage(`Status set to ${newStatus} • Technician: ${selectedTechForStatus}`);
                    setTimeout(() => setToastMessage(null), 2500);
                  }}
                  className="h-[34px] rounded-[12px] bg-gradient-to-r from-[#FF2D55] to-[#E11D48] text-white font-black text-[11px] shadow-[0_4px_12px_rgba(255,45,85,0.3)] hover:opacity-95 transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Check size={13} strokeWidth={2.8} />
                  <span>Confirm Status</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* MODAL 1: INTERACTIVE WORKING CALENDAR DATE PICKER          */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isDatePickerOpen && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDatePickerOpen(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="relative z-10 w-full max-w-[320px] bg-white/95 backdrop-blur-2xl rounded-[28px] p-4 shadow-2xl border border-pink-100"
            >
              {/* Header with Month / Year & Nav */}
              <div className="flex items-center justify-between pb-3 border-b border-pink-100">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
                    )
                  }
                  className="w-8 h-8 rounded-full bg-rose-50 text-[#FF2D55] flex items-center justify-center hover:bg-rose-100 active:scale-90"
                >
                  <ChevronLeft size={16} />
                </button>
                <div className="text-center">
                  <h3 className="text-[14px] font-black text-slate-800">
                    {monthName} {yearNumber}
                  </h3>
                  <span className="text-[9px] font-bold text-slate-400">
                    Pick a service intake date
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
                    )
                  }
                  className="w-8 h-8 rounded-full bg-rose-50 text-[#FF2D55] flex items-center justify-center hover:bg-rose-100 active:scale-90"
                >
                  <ChevronLeft size={16} className="rotate-180" />
                </button>
              </div>

              {/* Days of Week */}
              <div className="grid grid-cols-7 gap-1 text-center py-2 text-[10px] font-black text-slate-400 uppercase">
                <span>Su</span>
                <span>Mo</span>
                <span>Tu</span>
                <span>We</span>
                <span>Th</span>
                <span>Fr</span>
                <span>Sa</span>
              </div>

              {/* Days Matrix */}
              <div className="grid grid-cols-7 gap-1">
                {daysMatrix.map((item, idx) => {
                  const isSelected = item.iso === serviceDate;
                  const isToday = item.iso === getTodayYMD();

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!item.isCurrentMonth}
                      onClick={() => {
                        setServiceDate(item.iso);
                        setIsDatePickerOpen(false);
                        triggerHaptic(hapticPatterns.light);
                      }}
                      className={`h-8 rounded-[10px] text-[11px] font-extrabold flex items-center justify-center transition-all ${
                        !item.isCurrentMonth
                          ? 'opacity-20 cursor-not-allowed'
                          : isSelected
                          ? 'bg-[#FF2D55] text-white shadow-xs font-black'
                          : isToday
                          ? 'bg-rose-50 text-[#FF2D55] border border-rose-300'
                          : 'text-slate-700 hover:bg-rose-50'
                      }`}
                    >
                      {item.day}
                    </button>
                  );
                })}
              </div>

              {/* Quick Select Today */}
              <div className="pt-3 border-t border-pink-100 flex items-center justify-between mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setServiceDate(getTodayYMD());
                    setIsDatePickerOpen(false);
                    triggerHaptic(hapticPatterns.light);
                  }}
                  className="text-[11px] font-black text-[#FF2D55] hover:underline"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setIsDatePickerOpen(false)}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* MODAL 2: SEARCH CUSTOMER MODAL                             */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isCustomerSearchOpen && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCustomerSearchOpen(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="relative z-10 w-full max-w-[340px] bg-white/95 backdrop-blur-2xl rounded-[28px] p-4 shadow-2xl border border-pink-100 space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-pink-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-rose-50 text-[#FF2D55] flex items-center justify-center">
                    <Search size={15} strokeWidth={2.4} />
                  </div>
                  <h3 className="text-[14px] font-black text-slate-800">
                    Search Customer
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCustomerSearchOpen(false)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Search input */}
              <div className="relative">
                <input
                  type="text"
                  autoFocus
                  value={customerSearchTerm}
                  onChange={(e) => setCustomerSearchTerm(e.target.value)}
                  placeholder="Search by name or 10-digit mobile..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-[14px] p-2 pl-8 text-[11px] font-bold text-slate-800 placeholder-slate-400 outline-none focus:border-rose-400"
                />
                <Search size={14} className="absolute left-2.5 top-3 text-slate-400" />
              </div>

              {/* Customer results */}
              <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                {filteredCustomers.length === 0 ? (
                  <p className="p-4 text-center text-[11px] text-slate-400 font-semibold">
                    No customers found matching &quot;{customerSearchTerm}&quot;
                  </p>
                ) : (
                  filteredCustomers.map((c, idx) => (
                    <div
                      key={idx}
                      onClick={() => handleSelectCustomer(c)}
                      className="p-2.5 rounded-[14px] bg-slate-50/80 hover:bg-rose-50 border border-slate-100 hover:border-rose-200 cursor-pointer flex items-center justify-between transition-all"
                    >
                      <div className="flex flex-col text-left">
                        <span className="text-[11.5px] font-extrabold text-slate-900">
                          {c.name}
                        </span>
                        <span className="text-[9.5px] font-mono text-slate-500">
                          {c.phone}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-[#FF2D55]">Select →</span>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* MODAL 3: CLEAR FORM CONFIRMATION                           */}
      {/* ========================================================= */}
      <AnimatePresence>
        {showClearConfirm && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowClearConfirm(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative z-10 w-full max-w-[300px] bg-white rounded-[24px] p-4 text-center shadow-2xl border border-pink-100 space-y-3"
            >
              <div className="w-12 h-12 rounded-full bg-rose-50 text-[#FF2D55] mx-auto flex items-center justify-center">
                <RotateCcw size={22} strokeWidth={2.4} />
              </div>
              <h3 className="text-[14px] font-black text-slate-900">
                Clear Form?
              </h3>
              <p className="text-[11px] text-slate-500">
                All entered customer and device details will be reset.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="py-2.5 rounded-[14px] bg-slate-100 text-slate-700 font-bold text-[11.5px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleResetForm();
                    setShowClearConfirm(false);
                    triggerHaptic(hapticPatterns.light);
                  }}
                  className="py-2.5 rounded-[14px] bg-[#FF2D55] text-white font-black text-[11.5px]"
                >
                  Yes, Clear
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* MODAL 4: SUCCESS MODAL WITH WHATSAPP SHARE                */}
      {/* ========================================================= */}
      <AnimatePresence>
        {showSuccessModal && createdServiceData && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative z-10 w-full max-w-[330px] bg-white rounded-[28px] p-4 text-center shadow-2xl border border-pink-100 space-y-3"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center shadow-inner">
                <CheckCircle2 size={32} strokeWidth={2.5} />
              </div>

              <div>
                <h3 className="text-[16px] font-black text-slate-900">
                  Service Entry Saved!
                </h3>
                <p className="text-[11px] text-slate-500 font-bold mt-0.5">
                  Job Sheet #<span className="font-chuck-noon font-bold">{createdServiceData.serviceJobId || createdServiceData.id}</span>
                </p>
              </div>

              <div className="bg-rose-50/70 border border-rose-100 rounded-[18px] p-2.5 text-left text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Customer:</span>
                  <span className="font-extrabold text-slate-900">{createdServiceData.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Device:</span>
                  <span className="font-extrabold text-slate-900">{createdServiceData.model}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Technician:</span>
                  <span className="font-extrabold text-slate-900">{createdServiceData.staffName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Est. Cost:</span>
                  <span className="font-extrabold text-[#FF2D55]">₹{createdServiceData.price || 0}</span>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleShareWhatsApp(createdServiceData)}
                  className="w-full h-11 rounded-[16px] bg-[#25D366] hover:bg-[#20BD5A] text-white font-extrabold text-[12px] flex items-center justify-center gap-2 shadow-xs active:scale-95 transition-all cursor-pointer"
                >
                  <Share2 size={15} strokeWidth={2.4} />
                  <span>Share on WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowSuccessModal(false);
                    onClose();
                  }}
                  className="w-full h-10 rounded-[16px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11.5px] transition-all cursor-pointer"
                >
                  Done &amp; Return to Dashboard
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================= QUICK AI VOICE ENTRY BUTTON & MODAL ================= */}
      <VoiceRecordingButton
        variant="fab"
        onClick={() => setIsVoiceAssistantOpen(true)}
        bottomOffsetClass="bottom-5"
        label="AI Voice"
        subLabel="தமிழ் • EN"
      />

      <QuickVoiceAssistant
        isOpen={isVoiceAssistantOpen}
        onClose={() => setIsVoiceAssistantOpen(false)}
        mode="service"
        existingCustomers={voiceExistingCustomers}
        availableBrands={ALL_BRANDS}
        popularModels={POPULAR_MODELS}
        commonProblems={COMMON_PROBLEMS}
        existingServiceSnapshot={{
          customerName,
          customerMobile,
          deviceBrand,
          deviceModel,
          problem,
          estimatedCost,
          advanceAmount,
          remarks,
          serviceIdPreview: autoServiceId,
        }}
        onConfirmService={handleApplyVoiceService}
      />
    </div>
  );
}
