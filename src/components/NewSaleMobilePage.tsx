import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Menu,
  ArrowLeft,
  Bell,
  User,
  ChevronLeft,
  ChevronDown,
  Smartphone,
  MapPin,
  Mail,
  ShoppingBag,
  Clock,
  Calendar as CalendarIcon,
  RotateCcw,
  Save,
  Search,
  UserPlus,
  X,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  CreditCard,
  Banknote,
  QrCode,
  Trash2,
  Plus,
  Minus,
  Package,
  Grid2x2,
  AlertCircle,
  Sparkles,
  MessageSquare,
  UserCheck
} from 'lucide-react';
import { ServiceBarcode } from './ServiceBarcode';
import { Transaction } from '../App';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, setDoc, getDoc, updateDoc } from 'firebase/firestore';
import { createNotification, notifySaleSaved } from '../lib/notifications';
import { normalizeServiceStatus } from '../utils/serviceLifecycle';
import { triggerHaptic, hapticPatterns } from '../utils/haptics';
import { saveTransactionWithOfflineQueue } from '../services/offlineQueueService';
import { VoiceRecordingButton } from './voice/VoiceRecordingButton';
import { QuickVoiceAssistant } from './voice/QuickVoiceAssistant';
import { ConfirmedSaleVoicePayload } from '../services/voice/voiceTypes';

// Helper to get today's local date as YYYY-MM-DD
const formatLocalDateToISO = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getTodayYMD = () => {
  const d = new Date();
  return formatLocalDateToISO(d);
};

// Format YYYY-MM-DD to DD/MM/YYYY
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

// Google Pay G Icon SVG Component
const GPayIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <div className="flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
        fill="#4285F4"
      />
      <path
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
        fill="#34A853"
      />
      <path
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
        fill="#FBBC05"
      />
      <path
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
        fill="#EA4335"
      />
    </svg>
  </div>
);

export interface SaleItem {
  id: string;
  productId?: string;
  serviceId?: string;
  isService?: boolean;
  serviceStatus?: string;
  name: string;
  sku: string;
  variant: string;
  brand?: string;
  model?: string;
  partsUsed?: string;
  repairedParts?: string;
  complaint?: string;
  originalPrice: number;
  price: number;
  advance?: number;
  quantity: number;
  discount: number;
  gstPercent: number;
  image?: string;
  category?: 'Sales' | 'Accessories' | 'Service';
  imei?: string;
  customerName?: string;
  customerMobile?: string;
}

interface NewSaleMobilePageProps {
  isOpen: boolean;
  onClose: () => void;
  transactions: Transaction[];
  products: any[];
  customers: any[];
  currentUser: any;
  selectedBranch: string;
  todaySalesValue?: number;
  salesTarget?: number;
  editingSale?: Transaction | null;
  autoSaveCustomerIfNeeded: (name: string, mobile: string, price: number, email?: string, address?: string) => Promise<void>;
  onSaleCompleted?: (transaction: Transaction) => void;
  setStatusMessage: (msg: string | null) => void;
}

export const NewSaleMobilePage: React.FC<NewSaleMobilePageProps> = ({
  isOpen,
  onClose,
  transactions = [],
  products = [],
  customers = [],
  currentUser,
  selectedBranch,
  editingSale,
  autoSaveCustomerIfNeeded,
  onSaleCompleted,
  setStatusMessage
}) => {
  // Search container ref for click-outside dismissal
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const [searchTab, setSearchTab] = useState<'all' | 'stock' | 'services'>('all');

  // Date State
  const [saleDate, setSaleDate] = useState<string>(getTodayYMD());
  const [isDateModalOpen, setIsDateModalOpen] = useState(false);
  const [manualRefreshCounter, setManualRefreshCounter] = useState(0);

  // Live time ticking counter
  const [liveTime, setLiveTime] = useState<string>(() => getLiveFormattedTime());
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTime(getLiveFormattedTime());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Invoice Sequence Generation: Format INVYYMMSS (e.g. INV261001)
  const autoInvoiceNumber = useMemo(() => {
    if (editingSale?.id) {
      return editingSale.id;
    }
    const effectiveDateStr = saleDate || getTodayYMD();
    let yy = '26';
    let mm = '10';
    try {
      const parts = effectiveDateStr.split('-');
      if (parts.length >= 2) {
        yy = parts[0].slice(-2);
        mm = parts[1].padStart(2, '0');
      } else {
        const d = new Date(effectiveDateStr);
        if (!isNaN(d.getTime())) {
          yy = String(d.getFullYear()).slice(-2);
          mm = String(d.getMonth() + 1).padStart(2, '0');
        }
      }
    } catch {
      const now = new Date();
      yy = String(now.getFullYear()).slice(-2);
      mm = String(now.getMonth() + 1).padStart(2, '0');
    }

    const monthPrefix = `INV${yy}${mm}`;
    let highestSeq = 0;

    (transactions || []).forEach((t) => {
      if (t.id) {
        const idUpper = String(t.id).toUpperCase().trim();
        if (idUpper.startsWith(monthPrefix) || idUpper.startsWith(`INV-${yy}${mm}`)) {
          const suffix = idUpper.replace(new RegExp(`^INV-?${yy}${mm}-?`, 'i'), '');
          const num = parseInt(suffix, 10);
          if (!isNaN(num) && num > highestSeq) {
            highestSeq = num;
          }
        }
      }
    });

    const finalSeq = highestSeq + 1 + manualRefreshCounter;
    const nextSeq = String(finalSeq).padStart(2, '0');
    return `${monthPrefix}${nextSeq}`;
  }, [transactions, saleDate, manualRefreshCounter, editingSale]);

  // Customer State (100% identical to NewServiceMobilePage)
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [isWalkinCustomer, setIsWalkinCustomer] = useState(false);
  const [isCustomerNameEnabled, setIsCustomerNameEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('a1_sale_customer_name_enabled');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [isCustomerMobileEnabled, setIsCustomerMobileEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('a1_sale_customer_mobile_enabled');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [isCustomerSearchOpen, setIsCustomerSearchOpen] = useState(false);
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [isMobileDropdownOpen, setIsMobileDropdownOpen] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');

  // Persist Customer Name & Mobile Number ON/OFF preferences
  useEffect(() => {
    try {
      localStorage.setItem('a1_sale_customer_name_enabled', JSON.stringify(isCustomerNameEnabled));
    } catch {}
  }, [isCustomerNameEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem('a1_sale_customer_mobile_enabled', JSON.stringify(isCustomerMobileEnabled));
    } catch {}
  }, [isCustomerMobileEnabled]);

  // Select customer from list
  const handleSelectCustomer = (c: any) => {
    setIsCustomerNameEnabled(true);
    setIsCustomerMobileEnabled(true);
    setCustomerName(c.name || 'Customer');
    setCustomerMobile(c.phone || c.mobileNumber || '');
    setCustomerAddress(c.address || '');
    setCustomerEmail(c.email || '');
    setIsWalkinCustomer(false);
    setIsCustomerSearchOpen(false);
    setIsCustomerDropdownOpen(false);
    setIsMobileDropdownOpen(false);
    setCustomerSearchQuery('');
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
      setCustomerEmail('');
      triggerHaptic(hapticPatterns.light);
      document.getElementById('input-sale-catalog-search')?.focus();
    } else {
      setIsWalkinCustomer(false);
      setCustomerName('');
      setCustomerMobile('');
      triggerHaptic(hapticPatterns.light);
      document.getElementById('input-customer-name')?.focus();
    }
  };

  // Search & Catalog
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  // Cart / Sale Items
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);

  // Custom Item Entry State
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [showCustomItemForm, setShowCustomItemForm] = useState(false);

  // Discount
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  // Payment Method: Cash, QR, GPAY
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'QR' | 'GPAY'>('Cash');
  const [remarks, setRemarks] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isVoiceAssistantOpen, setIsVoiceAssistantOpen] = useState(false);
  const isSavingSaleRef = useRef(false);

  // Reset or pre-fill page state whenever New Sale is opened
  useEffect(() => {
    if (isOpen) {
      if (editingSale) {
        let existingDate = getTodayYMD();
        if (editingSale.date) {
          const raw = String(editingSale.date).trim();
          existingDate = raw.includes(' ') ? raw.split(' ')[0] : (raw.includes('T') ? raw.split('T')[0] : raw);
        } else if (editingSale.createdAt) {
          try {
            existingDate = formatLocalDateToISO(new Date(editingSale.createdAt));
          } catch {}
        }
        setSaleDate(existingDate);

        const editName = editingSale.customerName || '';
        const isEditWalkin = editName.trim().toLowerCase() === 'walk-in customer';
        setIsWalkinCustomer(isEditWalkin);
        setCustomerName(editName);
        setCustomerMobile(editingSale.customerMobile || '');
        setCustomerAddress(editingSale.customerAddress || '');
        setCustomerEmail(editingSale.customerEmail || '');

        setDiscountAmount(Number(editingSale.discount) || 0);

        let mode: 'Cash' | 'QR' | 'GPAY' = 'Cash';
        const remLower = (editingSale.remarks || '').toLowerCase();
        const modeLower = String(editingSale.paymentMode || '').toLowerCase();
        if (remLower.includes('gpay') || modeLower.includes('gpay')) {
          mode = 'GPAY';
        } else if (remLower.includes('qr') || modeLower.includes('qr') || modeLower.includes('upi')) {
          mode = 'QR';
        } else {
          mode = 'Cash';
        }
        setPaymentMode(mode);
        setRemarks(editingSale.remarks || '');

        if (Array.isArray(editingSale.items) && editingSale.items.length > 0) {
          setSaleItems(
            editingSale.items.map((it: any, idx: number) => ({
              id: it.id || `edit-item-${idx}-${Date.now()}`,
              productId: it.productId || '',
              serviceId: it.serviceId || '',
              isService: Boolean(it.isService),
              name: it.name || it.model || 'Product',
              sku: it.sku || it.productId || '',
              variant: it.variant || '',
              brand: it.brand || '',
              model: it.model || '',
              originalPrice: Number(it.originalPrice || it.price || 0),
              price: Number(it.price || 0),
              advance: Number(it.advance || 0),
              quantity: Number(it.quantity || 1),
              discount: Number(it.discount || 0),
              gstPercent: Number(it.gstPercent || 0),
              image: it.image || '',
              category: it.category || 'Sales',
              imei: it.imei || ''
            }))
          );
        } else {
          setSaleItems([
            {
              id: `edit-item-0-${Date.now()}`,
              name: editingSale.model || 'Sale Item',
              sku: editingSale.productId || '',
              variant: '',
              originalPrice: Number(editingSale.originalPrice || editingSale.price || 0),
              price: Number(editingSale.price || 0),
              advance: Number(editingSale.advance || 0),
              quantity: Number(editingSale.quantity || 1),
              discount: Number(editingSale.discount || 0),
              gstPercent: 0,
              category: (editingSale.category as any) || 'Sales',
              imei: editingSale.imei || ''
            }
          ]);
        }
        setSearchQuery('');
        setIsSearching(false);
      } else {
        setSaleDate(getTodayYMD());
        setSaleItems([]);
        setDiscountAmount(0);
        setIsWalkinCustomer(false);
        setCustomerName('');
        setCustomerMobile('');
        setCustomerAddress('');
        setCustomerEmail('');
        setPaymentMode('Cash');
        setRemarks('');
        setSearchQuery('');
        setIsSearching(false);
      }
    }
  }, [isOpen, editingSale]);

  // Click outside search container dismiss
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearching(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  // Subtotal Calculation
  const subtotal = useMemo(() => {
    return saleItems.reduce((sum, item) => sum + (item.originalPrice * item.quantity), 0);
  }, [saleItems]);

  // Total Advance Paid across service items
  const totalAdvancePaid = useMemo(() => {
    return saleItems.reduce((sum, item) => sum + ((item.advance || 0) * item.quantity), 0);
  }, [saleItems]);

  // Total Amount Calculation
  const totalAmount = useMemo(() => {
    return Math.max(0, subtotal - totalAdvancePaid - discountAmount);
  }, [subtotal, totalAdvancePaid, discountAmount]);

  // Stock Products with Fallback Catalog
  const allStockProducts = useMemo(() => {
    const DEFAULT_CATALOG = [
      { id: 'p1', name: 'iPhone 15 Pro Max Clear Case', brand: 'Apple', category: 'Accessories', price: 990, stock: 15, sku: 'ACC-001' },
      { id: 'p2', name: '20W USB-C Power Adapter', brand: 'Apple', category: 'Accessories', price: 1890, stock: 25, sku: 'ACC-002' },
      { id: 'p3', name: 'USB-C to Lightning Cable 1m', brand: 'Apple', category: 'Accessories', price: 890, stock: 30, sku: 'ACC-003' },
      { id: 'p4', name: '9D Curved Tempered Glass Guard', brand: 'Generic', category: 'Accessories', price: 290, stock: 100, sku: 'ACC-004' },
      { id: 'p5', name: 'AirPods Pro 2 Gen TWS', brand: 'Apple', category: 'Accessories', price: 4990, stock: 8, sku: 'ACC-005' },
      { id: 'p6', name: 'Original Mobile Battery 4000mAh', brand: 'Generic', category: 'Parts', price: 1200, stock: 20, sku: 'PAR-001' },
      { id: 'p7', name: 'Fast Charging Power Bank 10000mAh', brand: 'Mi', category: 'Accessories', price: 1490, stock: 12, sku: 'ACC-006' },
      { id: 'p8', name: 'Full HD Original Display Combo', brand: 'Generic', category: 'Parts', price: 2800, stock: 15, sku: 'PAR-002' },
    ];

    if (!products || !Array.isArray(products) || products.length === 0) {
      return DEFAULT_CATALOG;
    }

    const filtered = products.filter(p => {
      if (!p) return false;
      const stockNum = Number(p.stock ?? p.quantity ?? p.availableQuantity ?? 1);
      return stockNum > 0 || p.stock === undefined || p.stock === null;
    });

    return filtered.length > 0 ? filtered : DEFAULT_CATALOG;
  }, [products]);

  // Ready & Failed Services available for sale / processing
  const availableServices = useMemo(() => {
    if (!transactions || !Array.isArray(transactions)) return [];
    const branchFiltered = selectedBranch && selectedBranch !== 'all'
      ? transactions.filter(t => t.branch === selectedBranch || t.branch === 'all' || !t.branch)
      : transactions;

    return branchFiltered.filter(t => {
      const isService =
        t.category === 'Service' ||
        t.category === 'repair' ||
        Boolean((t as any).serviceJobId) ||
        Boolean(t.serviceType) ||
        String(t.id || '').toLowerCase().startsWith('srv') ||
        String(t.id || '').toLowerCase().startsWith('ser') ||
        String(t.id || '').toLowerCase().startsWith('js') ||
        String(t.id || '').toLowerCase().startsWith('job');

      if (!isService) return false;
      const normStatus = normalizeServiceStatus(t.status || t.currentStatus);
      return normStatus === 'Ready' || normStatus === 'Failed';
    });
  }, [transactions, selectedBranch]);

  // Backward compatibility alias
  const readyServices = availableServices;

  // Search results for products
  const searchResultsProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allStockProducts.slice(0, 15);
    const queryWords = q.split(/\s+/).filter(Boolean);
    return allStockProducts.filter(p => {
      const name = (p.name || '').toLowerCase();
      const model = (p.model || '').toLowerCase();
      const brand = (p.brand || '').toLowerCase();
      const category = (p.category || '').toLowerCase();
      const sku = (p.sku || p.itemId || '').toLowerCase();
      const barcode = (p.barcode || '').toLowerCase();
      const combined = `${name} ${model} ${brand} ${category} ${sku} ${barcode}`;
      return queryWords.every(word => combined.includes(word));
    }).slice(0, 15);
  }, [searchQuery, allStockProducts]);

  // Search results for service tickets (Ready & Failed)
  const searchResultsServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return availableServices.slice(0, 15);
    const queryWords = q.split(/\s+/).filter(Boolean);
    return availableServices.filter(s => {
      const id = String(s.id || '').toLowerCase();
      const srvJobId = String((s as any).serviceJobId || '').toLowerCase();
      const cust = String(s.customerName || '').toLowerCase();
      const phone = String(s.customerMobile || '').toLowerCase();
      const model = String(s.model || '').toLowerCase();
      const brand = String(s.brand || '').toLowerCase();
      const statusStr = String(s.status || s.currentStatus || '').toLowerCase();
      const combined = `${id} ${srvJobId} ${cust} ${phone} ${model} ${brand} ${statusStr}`;
      return queryWords.every(word => combined.includes(word));
    }).slice(0, 15);
  }, [searchQuery, availableServices]);

  // Name suggestions for Customer autocomplete
  const nameSuggestions = useMemo(() => {
    if (!customerName || customerName === 'Walk-in Customer') return [];
    const q = customerName.trim().toLowerCase();
    if (!q) return [];
    return (customers || []).filter(c =>
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.phone && c.phone.includes(q)) ||
      (c.mobileNumber && c.mobileNumber.includes(q))
    ).slice(0, 5);
  }, [customerName, customers]);

  // Mobile suggestions for Customer autocomplete
  const mobileSuggestions = useMemo(() => {
    if (!customerMobile) return [];
    const q = customerMobile.trim();
    if (!q) return [];
    return (customers || []).filter(c =>
      (c.phone && c.phone.includes(q)) ||
      (c.mobileNumber && c.mobileNumber.includes(q)) ||
      (c.name && c.name.toLowerCase().includes(q.toLowerCase()))
    ).slice(0, 5);
  }, [customerMobile, customers]);

  // Filtered Customers for Search Modal
  const filteredCustomers = useMemo(() => {
    if (!customerSearchQuery.trim()) return (customers || []).slice(0, 8);
    const q = customerSearchQuery.toLowerCase();
    return (customers || []).filter(c =>
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.phone && c.phone.toLowerCase().includes(q)) ||
      (c.address && c.address.toLowerCase().includes(q))
    );
  }, [customerSearchQuery, customers]);

  // Copy Invoice ID handler
  const handleCopyInvoiceId = () => {
    navigator.clipboard.writeText(autoInvoiceNumber);
    triggerHaptic(hapticPatterns.light);
    setToastMessage(`Invoice ID copied: ${autoInvoiceNumber}`);
    setTimeout(() => setToastMessage(null), 2000);
  };

  // Cart item manipulation
  const handleQuantityChange = (itemId: string, delta: number) => {
    triggerHaptic(hapticPatterns.light);
    setSaleItems(prev =>
      prev
        .map(item => {
          if (item.id === itemId) {
            if (item.isService && delta > 0) return item;
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            return {
              ...item,
              quantity: newQty,
              price: item.originalPrice * newQty
            };
          }
          return item;
        })
        .filter(Boolean) as SaleItem[]
    );
  };

  const handleRemoveItem = (itemId: string) => {
    triggerHaptic(hapticPatterns.medium);
    setSaleItems(prev => prev.filter(item => item.id !== itemId));
  };

  const handleAddProductToCart = (prod: any) => {
    triggerHaptic(hapticPatterns.success);
    const prodId = prod.id || '';
    const prodName = prod.name || prod.model || 'Product Item';
    const existingIndex = saleItems.findIndex(
      item => (prodId && item.productId === prodId) || item.name.toLowerCase() === prodName.toLowerCase()
    );

    if (existingIndex > -1) {
      handleQuantityChange(saleItems[existingIndex].id, 1);
    } else {
      const unitPrice = Number(prod.price || prod.salePrice || prod.purchasePrice || 0);
      const newItem: SaleItem = {
        id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        productId: prod.id,
        name: prodName,
        sku: prod.sku || prod.itemId || (prod.id ? `SKU: ${prod.id.slice(0, 8).toUpperCase()}` : 'SKU: STK-01'),
        variant: prod.color || prod.variant || prod.brand || 'Standard',
        originalPrice: unitPrice,
        price: unitPrice,
        quantity: 1,
        discount: 0,
        gstPercent: 0,
        category: prod.category === 'Accessories' ? 'Accessories' : 'Sales',
        image: prod.image || prod.imageUrl || 'https://images.unsplash.com/photo-1591337676887-a217a6970a8a?w=160&auto=format&fit=crop&q=80'
      };
      setSaleItems(prev => [...prev, newItem]);
    }
    setSearchQuery('');
    setIsSearching(false);
  };

  const handleAddServiceToCart = (srv: any) => {
    triggerHaptic(hapticPatterns.success);
    const srvDocId = srv.id || '';
    const srvTicketId = (srv as any).serviceJobId || srv.id || 'SRV';
    const normStatus = normalizeServiceStatus(srv.status || srv.currentStatus);
    const isFailed = normStatus === 'Failed';

    const brandName = (srv.brand || '').trim();
    const modelName = (srv.model || '').trim();

    let deviceName = modelName;
    if (brandName && !modelName.toLowerCase().includes(brandName.toLowerCase())) {
      deviceName = `${brandName} ${modelName}`.trim();
    }
    if (!deviceName) deviceName = 'Smartphone';

    const partsOrComplaint = (srv.partsUsed || srv.repairedParts || srv.customerComplaint || srv.issue || srv.problem || srv.remarks || 'combo').trim();

    let serviceDisplayName = partsOrComplaint && !deviceName.toLowerCase().includes(partsOrComplaint.toLowerCase())
      ? `${deviceName}-${partsOrComplaint}`
      : deviceName;

    if (isFailed) {
      serviceDisplayName = `[FAILED] ${serviceDisplayName}`;
    }

    const servicePrice = Number(srv.price ?? srv.amount ?? srv.repairPrice ?? srv.estimatedPrice ?? 0);
    const advancePaid = Number(srv.advance ?? srv.advanceAmount ?? 0);
    const balanceToPay = Math.max(0, servicePrice - advancePaid);

    const existingIndex = saleItems.findIndex(
      item => item.serviceId === srvDocId || item.sku === `${srvTicketId}` || item.id === `service-${srvDocId}`
    );

    if (existingIndex > -1) {
      setToastMessage(`Service #${srvTicketId} is already in the cart.`);
      setTimeout(() => setToastMessage(null), 2500);
      return;
    }

    const newItem: SaleItem = {
      id: `service-${srvDocId}`,
      serviceId: srvDocId,
      isService: true,
      serviceStatus: normStatus,
      name: serviceDisplayName,
      sku: `${srvTicketId}`,
      variant: isFailed ? 'Failed Service' : partsOrComplaint,
      brand: brandName,
      model: modelName,
      partsUsed: partsOrComplaint,
      repairedParts: partsOrComplaint,
      complaint: partsOrComplaint,
      originalPrice: servicePrice,
      price: balanceToPay,
      advance: advancePaid,
      quantity: 1,
      discount: 0,
      gstPercent: 0,
      category: 'Service',
      imei: srv.imei || '',
      customerName: srv.customerName || '',
      customerMobile: srv.customerMobile || '',
      image: srv.frontImage || srv.backImage || ''
    };

    setSaleItems(prev => [...prev, newItem]);

    if ((!customerName || customerName === 'Walk-in Customer') && srv.customerName) {
      setCustomerName(srv.customerName);
      setCustomerMobile(srv.customerMobile || '');
      setCustomerAddress(srv.customerAddress || '');
      setCustomerEmail(srv.customerEmail || '');
    }

    setSearchQuery('');
    setIsSearching(false);
    setToastMessage(
      isFailed
        ? `Added Failed Service ${serviceDisplayName} (Will be marked as Returned)`
        : (advancePaid > 0
          ? `Added Service ${serviceDisplayName} (Bill: ₹${servicePrice}, Advance: ₹${advancePaid}, Balance: ₹${balanceToPay})`
          : `Added Service ${serviceDisplayName} (Bill: ₹${servicePrice})`)
    );
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleAddCustomItem = () => {
    if (!customName.trim()) return;
    triggerHaptic(hapticPatterns.success);
    const priceNum = parseFloat(customPrice) || 0;
    const qtyNum = parseInt(customQty, 10) || 1;

    const newItem: SaleItem = {
      id: `custom-${Date.now()}`,
      name: customName.trim(),
      sku: `CUSTOM-${Date.now().toString().slice(-4)}`,
      variant: 'Custom Item',
      originalPrice: priceNum,
      price: priceNum * qtyNum,
      quantity: qtyNum,
      discount: 0,
      gstPercent: 0,
      category: 'Sales'
    };

    setSaleItems(prev => [...prev, newItem]);
    setCustomName('');
    setCustomPrice('');
    setCustomQty('1');
    setShowCustomItemForm(false);
  };

  const handleResetForm = () => {
    setIsWalkinCustomer(false);
    setCustomerName('');
    setCustomerMobile('');
    setCustomerAddress('');
    setCustomerEmail('');
    setSaleItems([]);
    setDiscountAmount(0);
    setRemarks('');
    setPaymentMode('Cash');
    setSearchQuery('');
    setIsSearching(false);
    setToastMessage('Form cleared');
    setTimeout(() => setToastMessage(null), 1500);
  };

  // Apply confirmed Quick AI Voice Entry values to form fields (NEVER auto-saves)
  const handleApplyVoiceSale = (payload: ConfirmedSaleVoicePayload) => {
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

    if (payload.customerEmail && !customerEmail.trim()) {
      setCustomerEmail(payload.customerEmail);
    }

    let totalVoiceItemDiscounts = 0;

    if (Array.isArray(payload.items) && payload.items.length > 0) {
      const builtItems: SaleItem[] = payload.items.map((line, idx) => {
        const prod = line.selectedProduct;
        const prodName = String(prod.name || prod.model || 'Product Item');
        const qty = Math.max(1, Number(line.quantity) || 1);
        const unitPrice =
          line.unitPrice && line.unitPrice > 0
            ? line.unitPrice
            : Number(prod.price || prod.salePrice || prod.purchasePrice || 0);
        const itemDisc = Math.max(0, Number(line.itemDiscount) || 0);
        totalVoiceItemDiscounts += itemDisc;

        return {
          id: `item-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
          productId: prod.id,
          name: prodName,
          sku:
            prod.sku ||
            prod.itemId ||
            (prod.id ? `SKU: ${String(prod.id).slice(0, 8).toUpperCase()}` : 'SKU: STK-01'),
          variant: prod.color || prod.variant || prod.brand || 'Standard',
          originalPrice: unitPrice,
          price: unitPrice * qty,
          quantity: qty,
          discount: itemDisc,
          gstPercent: 0,
          category: prod.category === 'Accessories' ? 'Accessories' : 'Sales',
          image:
            prod.image ||
            prod.imageUrl ||
            'https://images.unsplash.com/photo-1591337676887-a217a6970a8a?w=160&auto=format&fit=crop&q=80',
        };
      });

      if (payload.cartAction === 'replace') {
        setSaleItems(builtItems);
      } else {
        setSaleItems((prev) => {
          const next = [...prev];
          for (const newVoiceItem of builtItems) {
            const prodId = String(newVoiceItem.productId || '');
            const existingIdx = next.findIndex(
              (item) =>
                !item.isService &&
                ((prodId && item.productId === prodId) ||
                  item.name.toLowerCase() === newVoiceItem.name.toLowerCase())
            );
            if (existingIdx > -1) {
              const cur = next[existingIdx];
              const updatedQty = cur.quantity + newVoiceItem.quantity;
              next[existingIdx] = {
                ...cur,
                originalPrice: newVoiceItem.originalPrice,
                quantity: updatedQty,
                price: newVoiceItem.originalPrice * updatedQty,
              };
            } else {
              next.push(newVoiceItem);
            }
          }
          return next;
        });
      }
    }

    const totalCombinedDiscount =
      (payload.discount !== undefined ? Math.max(0, payload.discount) : 0) + totalVoiceItemDiscounts;
    if (payload.discount !== undefined || totalVoiceItemDiscounts > 0) {
      setDiscountAmount(totalCombinedDiscount);
    }

    let extraPaymentRemark = '';
    if (payload.paymentMode === 'Cash') {
      setPaymentMode('Cash');
    } else if (payload.paymentMode === 'UPI') {
      setPaymentMode(payload.upiSubMode === 'GPAY' ? 'GPAY' : 'QR');
    } else if (payload.paymentMode === 'Card') {
      extraPaymentRemark = 'Payment Mode: Card';
    } else if (payload.paymentMode === 'Credit') {
      extraPaymentRemark = 'Payment Mode: Credit';
    }

    const exchangeNote = payload.exchangeDetails ? `Exchange: ${payload.exchangeDetails}` : '';
    const extraNotes = [exchangeNote, extraPaymentRemark].filter(Boolean).join(' | ');

    if (payload.remarks || extraNotes) {
      const combinedNote = [payload.remarks, extraNotes].filter(Boolean).join(' | ');
      if (payload.remarks) {
        setRemarks(combinedNote);
      } else if (extraNotes) {
        setRemarks((prev) =>
          prev.includes(extraNotes) ? prev : prev ? `${prev} | ${extraNotes}` : extraNotes
        );
      }
    }

    setToastMessage('Voice entry applied! Review details & tap Save to complete.');
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Save Sale Handler
  const handleSaveSale = async () => {
    if (isSavingSaleRef.current) return;
    if (saleItems.length === 0) {
      setToastMessage('Please add at least one item to complete the sale.');
      setTimeout(() => setToastMessage(null), 3000);
      return;
    }
    isSavingSaleRef.current = true;

    const isWalkin = isWalkinCustomer || customerName.trim().toLowerCase() === 'walk-in customer';
    const resolvedCustomerName = isCustomerNameEnabled
      ? (isWalkin ? (customerName.trim() || 'Walk-in Customer') : (customerName.trim() || 'Walk-in Customer'))
      : 'Walk-in Customer';
    const resolvedCustomerMobile = isCustomerMobileEnabled && !isWalkin
      ? customerMobile.trim()
      : '';

    triggerHaptic(hapticPatterns.success);
    const resolvedBranch = (selectedBranch === 'all' ? (currentUser?.branch === 'all' ? 'main_branch' : currentUser?.branch) : selectedBranch) || 'main_branch';
    const now = new Date();
    const selectedYMD = saleDate || getTodayYMD();
    const timeFormatted = now.toTimeString().substring(0, 5);
    const formattedDate = `${selectedYMD} ${timeFormatted}`;

    let createdAtIso = now.toISOString();
    try {
      const customDateObj = new Date(`${selectedYMD}T${timeFormatted}:00`);
      if (!isNaN(customDateObj.getTime())) {
        createdAtIso = customDateObj.toISOString();
      }
    } catch {}

    const invoiceId = editingSale?.id || autoInvoiceNumber;

    const newTxn: Transaction = {
      ...(editingSale || {}),
      id: invoiceId,
      date: formattedDate,
      model: saleItems.map(item => item.isService ? item.name : `${item.name} (x${item.quantity})`).join(', '),
      type: 'sale',
      category: saleItems.length > 0 && saleItems.every(i => i.category === 'Accessories') ? 'Accessories' : 'Sales',
      customerName: resolvedCustomerName,
      customerMobile: resolvedCustomerMobile,
      customerAddress: customerAddress.trim(),
      customerEmail: customerEmail.trim(),
      price: totalAmount,
      paymentMode: (paymentMode === 'Cash' ? 'Cash' : 'UPI') as any,
      branch: (editingSale?.branch || resolvedBranch) as any,
      staffId: editingSale?.staffId || currentUser?.staffId || currentUser?.id || 'STF001',
      staffName: editingSale?.staffName || currentUser?.name || 'Administrator',
      createdBy: editingSale?.createdBy || currentUser?.staffId || currentUser?.id || 'STF001',
      createdByName: editingSale?.createdByName || currentUser?.name || 'Administrator',
      createdAt: editingSale?.createdAt || createdAtIso,
      updatedAt: now.toISOString(),
      originalPrice: subtotal,
      advance: totalAdvancePaid,
      discount: discountAmount,
      quantity: saleItems.reduce((sum, item) => sum + item.quantity, 0),
      gstPercent: 0,
      imei: saleItems.map(item => item.imei).filter(Boolean).join(', '),
      productId: saleItems.map(item => item.productId).filter(Boolean).join(', '),
      serviceJobId: saleItems.filter(i => i.isService).map(i => i.sku || i.serviceId).filter(Boolean).join(', '),
      remarks: `${remarks ? `${remarks} | ` : ''}Payment Method: ${paymentMode}${totalAdvancePaid > 0 ? ` | Advance Deducted: ₹${totalAdvancePaid}` : ''}`,
      items: saleItems
    };

    try {
      if (onSaleCompleted) {
        onSaleCompleted(newTxn);
      }
      setStatusMessage(editingSale ? `✓ Sale Invoice #${newTxn.id} Updated Successfully!` : `✓ Sale Completed! Invoice #${newTxn.id}`);
      setTimeout(() => setStatusMessage(null), 3500);
      onClose();

      await saveTransactionWithOfflineQueue(newTxn, 'transactions', editingSale ? 'update' : 'create');

      // Automatically update service entry status for linked service tickets & deduct product stock:
      // Ready service -> Delivered
      // Failed service -> Returned
      for (const item of saleItems) {
        if (item.isService && item.serviceId) {
          const matchedService = transactions.find(t => t.id === item.serviceId || (t as any).serviceJobId === item.sku);
          const origStatus = item.serviceStatus || (matchedService ? normalizeServiceStatus(matchedService.status || matchedService.currentStatus) : 'Ready');
          
          const nowIso = now.toISOString();
          const isFailed = origStatus === 'Failed';
          const newStatus = isFailed ? 'Returned' : 'Delivered';

          const existingDoc = matchedService || {};
          const updatedServiceTxn = {
            ...existingDoc,
            id: item.serviceId,
            status: newStatus,
            currentStatus: newStatus,
            updatedAt: nowIso,
            statusUpdatedAt: nowIso,
            saleInvoiceId: invoiceId,
            ...(isFailed ? {
              returnedAt: nowIso,
              returnedBy: matchedService?.technician || item.rawTxn?.technician || currentUser?.name || 'Administrator',
              returnedDate: selectedYMD,
              returnReason: 'Processed/Returned via Sale Entry'
            } : {
              deliveredAt: nowIso,
              deliveredBy: matchedService?.technician || item.rawTxn?.technician || currentUser?.name || 'Administrator',
              deliveredDate: selectedYMD,
              deliveryDate: selectedYMD
            })
          };

          await saveTransactionWithOfflineQueue(updatedServiceTxn, 'transactions', 'update');
        } else if (!item.isService && item.productId) {
          try {
            const prodRef = doc(db, 'products', item.productId);
            const prodSnap = await getDoc(prodRef);
            if (prodSnap.exists()) {
              const currentStock = Number(prodSnap.data().stock ?? prodSnap.data().quantity ?? 0);
              const newStock = Math.max(0, currentStock - (item.quantity || 1));
              await updateDoc(prodRef, {
                stock: newStock,
                quantity: newStock,
                updatedAt: now.toISOString()
              });
            }
          } catch (pErr) {
            console.warn('Product stock deduction error:', pErr);
          }
        }
      }

      if (resolvedCustomerMobile) {
        autoSaveCustomerIfNeeded(resolvedCustomerName, resolvedCustomerMobile, totalAmount, customerEmail.trim(), customerAddress.trim()).catch(() => {});
      }

      createNotification(
        'Sales',
        editingSale ? 'Sales Invoice Updated' : 'New Sale Completed',
        editingSale
          ? `Invoice ${newTxn.id} updated for ${newTxn.customerName}. Total: ₹${totalAmount.toLocaleString('en-IN')}`
          : `Invoice ${newTxn.id} completed for ${newTxn.customerName}. Total: ₹${totalAmount.toLocaleString('en-IN')}`,
        newTxn.branch || 'all',
        'all',
        'sales'
      ).catch(() => {});

      notifySaleSaved(newTxn.id, totalAmount, resolvedBranch, currentUser?.staffId).catch(() => {});
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'transactions');
    } finally {
      isSavingSaleRef.current = false;
    }
  };

  if (!isOpen) return null;

  return (
    <div
      id="new-sale-mobile-page"
      className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden no-scrollbar [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none] select-none text-slate-800 pb-20 flex justify-center app-unified-bg bg-[#FFF0F5]"
    >
      <div className="w-full max-w-[400px] mx-auto min-h-screen px-2.5 sm:px-3 pt-2 pb-28 mt-2 flex flex-col justify-between relative space-y-2.5 no-scrollbar [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none] overflow-x-clip app-unified-bg shadow-2xl">

        {/* ========================================================= */}
        {/* 1. TOP NAVIGATION BAR (100% IDENTICAL TO NEW SERVICE ENTRY) */}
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
              onClose();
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

          {/* Center-Left: 4-Square Pink Grid Icon + Sales Entry Title */}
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
              {editingSale ? 'Edit Sales Entry' : 'Sales Entry'}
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

        {/* Toast Notification Popup */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="w-full bg-emerald-600 text-white rounded-[16px] p-2.5 px-3.5 text-[12px] font-extrabold flex items-center gap-2 shadow-lg"
            >
              <Check size={16} strokeWidth={3} />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ========================================================= */}
        {/* 2. INVOICE ID TICKET (250px x 125px) + RIGHT 2 CARDS (125px x 55px) */}
        {/* ========================================================= */}
        <div 
          className="w-full flex items-center justify-between gap-2 pt-0.5"
          style={{ position: 'relative', zIndex: 40 }}
        >
          {/* LEFT: SALE INVOICE TICKET CARD */}
          <div
            id="service-id-ticket-card"
            style={{
              height: '125px',
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="relative flex-1 min-w-0 h-[125px] bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[22px] p-2.5 flex flex-col justify-between shadow-[0_8px_24px_rgba(255,175,195,0.24),inset_0_1px_2px_rgba(255,255,255,0.95)] overflow-hidden select-none"
          >
            <div className="absolute inset-x-0 top-0 h-[45%] bg-gradient-to-b from-white/70 to-transparent pointer-events-none rounded-t-[22px]" />
            <div className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#FCEEF2] border-r border-white/80 shadow-[inset_1px_0_2px_rgba(0,0,0,0.06)] pointer-events-none z-10" />
            <div className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#FCEEF2] border-l border-white/80 shadow-[inset_-1px_0_2px_rgba(0,0,0,0.06)] pointer-events-none z-10" />

            {/* Top Row: Ticket Badge + Actions */}
            <div className="relative z-10 flex items-center justify-between px-0.5">
              <div className="flex items-center gap-1.5">
                <div className="w-5 h-5 rounded-[8px] bg-rose-50 border border-rose-200/60 text-[#FF2D55] flex items-center justify-center shrink-0 shadow-2xs">
                  <Grid2x2 size={12} strokeWidth={2.4} />
                </div>
                <span className="text-[9px] font-black tracking-wider text-[#FF2D55] uppercase">
                  INVOICE ID
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyInvoiceId}
                  className="w-6 h-6 rounded-[8px] bg-white/70 hover:bg-white text-slate-600 hover:text-[#FF2D55] border border-white/90 flex items-center justify-center active:scale-90 transition-all cursor-pointer shadow-2xs"
                  title="Copy Invoice ID"
                >
                  <Copy size={11} strokeWidth={2.4} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualRefreshCounter((c) => c + 1);
                    triggerHaptic(hapticPatterns.light);
                    setToastMessage('Invoice ID refreshed');
                    setTimeout(() => setToastMessage(null), 1500);
                  }}
                  className="w-6 h-6 rounded-[8px] bg-white/70 hover:bg-white text-slate-600 hover:text-[#FF2D55] border border-white/90 flex items-center justify-center active:scale-90 transition-all cursor-pointer shadow-2xs"
                  title="Regenerate Invoice ID"
                >
                  <RefreshCw size={11} strokeWidth={2.4} />
                </button>
              </div>
            </div>

            {/* Center: Invoice ID Number */}
            <div className="relative z-10 text-center my-0.5">
              <span
                style={{
                  height: '24.9943px',
                  fontSize: '23px',
                }}
                className="font-chuck-noon font-bold text-[#0F172A] tracking-wider leading-none block drop-shadow-2xs"
              >
                {autoInvoiceNumber}
              </span>
            </div>

            {/* Bottom: CODE 128 Barcode */}
            <div className="relative z-10 flex flex-col items-center justify-center w-full">
              <ServiceBarcode
                serviceId={autoInvoiceNumber}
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

          {/* RIGHT STACK: 2 CARDS (DATE & TIME) */}
          <div style={{ height: '125px' }} className="w-[126px] sm:w-[135px] h-[125px] shrink-0 flex flex-col justify-between">
            {/* Top Card: Sale Date Picker */}
            <button
              type="button"
              id="sale-date-card"
              onClick={() => {
                setIsDateModalOpen(true);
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
                    SALE DATE
                  </span>
                  <span className="text-[10.5px] font-extrabold text-[#111827] leading-tight mt-1 truncate">
                    {formatDDMMYYYY(saleDate)}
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
        {/* 3. CUSTOMER DETAILS CARD (100% IDENTICAL TO NEW SERVICE ENTRY) */}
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
                      if (e.target.value.trim().length > 0 && e.target.value !== 'Walk-in Customer') {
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
                          document.getElementById('input-sale-catalog-search')?.focus();
                        }
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        setIsCustomerDropdownOpen(false);
                        if (isCustomerMobileEnabled) {
                          document.getElementById('input-customer-mobile')?.focus();
                        } else {
                          document.getElementById('input-sale-catalog-search')?.focus();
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
                            document.getElementById('input-sale-catalog-search')?.focus();
                          }
                        }}
                        className="p-2 rounded-[10px] hover:bg-rose-50 cursor-pointer flex items-center justify-between transition-colors border-b border-slate-50 last:border-b-0"
                      >
                        <div className="flex flex-col text-left truncate mr-2">
                          <span className="text-[11px] font-bold text-slate-900 truncate">
                            {c.name}
                          </span>
                          <span className="text-[9.5px] font-mono text-slate-500">
                            {c.phone || c.mobileNumber}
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
                        document.getElementById('input-sale-catalog-search')?.focus();
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        setIsMobileDropdownOpen(false);
                        document.getElementById('input-sale-catalog-search')?.focus();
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
                          document.getElementById('input-sale-catalog-search')?.focus();
                        }}
                        className="p-2 rounded-[10px] hover:bg-rose-50 cursor-pointer flex items-center justify-between transition-colors border-b border-slate-50 last:border-b-0"
                      >
                        <div className="flex flex-col text-left truncate mr-2">
                          <span className="text-[11px] font-bold text-slate-900 truncate">
                            {c.name}
                          </span>
                          <span className="text-[9.5px] font-mono text-slate-500">
                            {c.phone || c.mobileNumber}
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
        {/* 4. CATALOG & STOCK SEARCH CARD */}
        {/* ========================================================= */}
        <div 
          ref={searchContainerRef} 
          id="catalog-stock-search-card"
          style={{ 
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            zIndex: isSearching ? 100 : 20, 
            position: 'relative' 
          }}
          className="relative w-full bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[22px] p-3 space-y-2.5 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)]"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-1 border-b border-rose-100/60">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-[11px] bg-rose-50 border border-rose-200/70 text-[#FF2D55] flex items-center justify-center shadow-2xs">
                <ShoppingBag size={15} strokeWidth={2.4} />
              </div>
              <div>
                <h2 className="text-[13.5px] font-black text-[#111827] tracking-tight leading-none">
                  Catalog & Stock Search
                </h2>
                <span className="text-[8.5px] font-semibold text-slate-400">
                  Select products or ready services
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowCustomItemForm(!showCustomItemForm)}
              className="bg-white/70 hover:bg-white text-slate-700 border border-white/90 text-[10.5px] font-extrabold px-2.5 py-1 rounded-full flex items-center gap-1 cursor-pointer active:scale-95 transition-all shadow-2xs"
            >
              <Plus size={11} strokeWidth={2.4} />
              <span>Custom Item</span>
            </button>
          </div>

          {/* Search Category Tabs */}
          <div className="flex items-center bg-white/60 p-0.5 rounded-[14px] border border-white/90 shadow-2xs">
            <button
              type="button"
              onClick={() => setSearchTab('all')}
              className={`flex-1 py-1 rounded-[11px] text-[10px] font-black transition-all cursor-pointer ${
                searchTab === 'all'
                  ? 'bg-white text-[#FF2D55] shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              All Items
            </button>
            <button
              type="button"
              onClick={() => setSearchTab('stock')}
              className={`flex-1 py-1 rounded-[11px] text-[10px] font-black transition-all cursor-pointer ${
                searchTab === 'stock'
                  ? 'bg-white text-[#FF2D55] shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Stock Products ({allStockProducts.length})
            </button>
            <button
              type="button"
              onClick={() => setSearchTab('services')}
              className={`flex-1 py-1 rounded-[11px] text-[10px] font-black transition-all cursor-pointer ${
                searchTab === 'services'
                  ? 'bg-white text-[#FF2D55] shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Ready Services ({readyServices.length})
            </button>
          </div>

          {/* Search Input Box */}
          <div className="relative">
            <input
              type="text"
              id="input-sale-catalog-search"
              value={searchQuery}
              onFocus={() => setIsSearching(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearching(true);
              }}
              placeholder="Search product name, SKU, or ready service..."
              className="w-full h-10 pl-9 pr-8 text-[12px] font-bold text-slate-900 bg-white/80 rounded-[16px] border border-white/90 focus:bg-white focus:border-rose-300 focus:outline-none transition-all shadow-2xs"
            />
            <Search size={14} className="absolute left-3 top-3 text-slate-400" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Search Dropdown Modal/List */}
          {isSearching && (
            <>
              {/* Invisible click-outside dismiss backdrop */}
              <div
                className="fixed inset-0 bg-transparent"
                style={{ zIndex: 9990 }}
                onClick={() => setIsSearching(false)}
              />
              <div 
                style={{ zIndex: 9999 }}
                className="absolute left-0 right-0 top-full mt-2 bg-white/98 backdrop-blur-3xl border border-rose-200/90 rounded-[20px] shadow-[0_20px_50px_rgba(0,0,0,0.25),0_10px_25px_rgba(255,45,85,0.18)] p-2 max-h-[280px] overflow-y-auto no-scrollbar space-y-1"
              >
                {/* Products Section */}
                {(searchTab === 'all' || searchTab === 'stock') && searchResultsProducts.length > 0 && (
                  <div>
                    <span className="text-[8px] font-black uppercase text-slate-400 px-2 py-0.5 block">
                      Stock Products
                    </span>
                    {searchResultsProducts.map((p, idx) => (
                      <div
                        key={(p as any)._docId || `${p.id || 'prod'}-${idx}`}
                        onClick={() => handleAddProductToCart(p)}
                        className="p-2 rounded-[12px] hover:bg-rose-50/80 active:bg-rose-100 transition-all flex items-center justify-between cursor-pointer border border-transparent hover:border-rose-100"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded-[10px] bg-rose-50 text-[#FF2D55] flex items-center justify-center shrink-0 font-bold text-[10px]">
                            {p.brand ? p.brand.slice(0, 2).toUpperCase() : 'ST'}
                          </div>
                          <div className="flex flex-col min-w-0 text-left">
                            <span className="text-[11px] font-extrabold text-slate-900 truncate">
                              {p.name || p.model}
                            </span>
                            <span className="text-[8.5px] font-bold text-slate-400">
                              SKU: {p.sku || p.id} • Stock: {p.stock ?? p.quantity ?? 15}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[12px] font-black text-[#FF2D55]">
                            ₹{Number(p.price || p.salePrice || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Ready & Failed Services Section */}
                {(searchTab === 'all' || searchTab === 'services') && searchResultsServices.length > 0 && (
                  <div>
                    <span className="text-[8px] font-black uppercase text-amber-500 px-2 py-0.5 block">
                      Service Tickets (Ready & Failed)
                    </span>
                    {searchResultsServices.map((s, idx) => {
                      const statusNorm = normalizeServiceStatus(s.status || s.currentStatus);
                      const isFailed = statusNorm === 'Failed';

                      return (
                        <div
                          key={(s as any)._docId || `${s.id || 'srv'}-${idx}`}
                          onClick={() => handleAddServiceToCart(s)}
                          className={`p-2 rounded-[12px] transition-all flex items-center justify-between cursor-pointer border border-transparent ${
                            isFailed
                              ? 'hover:bg-rose-50/80 active:bg-rose-100 hover:border-rose-200'
                              : 'hover:bg-amber-50/80 active:bg-amber-100 hover:border-amber-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 font-bold text-[10px] ${
                                isFailed ? 'bg-rose-100 text-rose-700' : 'bg-amber-50 text-amber-600'
                              }`}
                            >
                              {isFailed ? 'FAIL' : 'SRV'}
                            </div>
                            <div className="flex flex-col min-w-0 text-left">
                              <span className="text-[11px] font-extrabold text-slate-900 truncate flex items-center gap-1">
                                {isFailed && (
                                  <span className="text-[8px] bg-rose-500 text-white px-1 py-0.2 rounded font-black uppercase">
                                    FAILED
                                  </span>
                                )}
                                {!isFailed && (
                                  <span className="text-[8px] bg-emerald-500 text-white px-1 py-0.2 rounded font-black uppercase">
                                    READY
                                  </span>
                                )}
                                <span>{s.model ? `${s.brand || ''} ${s.model}` : 'Smartphone Service'}</span>
                              </span>
                              <span className="text-[8.5px] font-bold text-slate-500">
                                #<span className="font-chuck-noon">{s.serviceJobId || s.id}</span> • {s.customerName || 'Customer'}
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className={`text-[12px] font-black ${isFailed ? 'text-rose-600' : 'text-amber-600'}`}>
                              ₹{Number(s.price || 0).toLocaleString('en-IN')}
                            </span>
                            {Number(s.advance || 0) > 0 && (
                              <span className="text-[7.5px] font-extrabold text-emerald-600 block">
                                Adv: ₹{s.advance}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {searchResultsProducts.length === 0 && searchResultsServices.length === 0 && (
                  <div className="py-4 text-center text-slate-400 text-[11px] font-extrabold">
                    No matching stock items found.
                  </div>
                )}
              </div>
            </>
          )}

          {/* Custom Item Form */}
          {showCustomItemForm && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="bg-white/70 rounded-[18px] p-2.5 border border-white/90 space-y-2 mt-2"
            >
              <span className="text-[9px] font-black uppercase tracking-wider text-slate-500 block">
                Add Custom Uncatalogued Item
              </span>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Item Name"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="col-span-2 h-8 px-2.5 text-[11px] font-bold bg-white rounded-[10px] border border-rose-100 focus:outline-none"
                />
                <input
                  type="number"
                  placeholder="Price (₹)"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  className="h-8 px-2.5 text-[11px] font-bold bg-white rounded-[10px] border border-rose-100 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleAddCustomItem}
                className="w-full h-8 bg-slate-900 text-white rounded-[10px] font-black text-[10.5px] active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus size={12} />
                <span>Add Custom Item to Bill</span>
              </button>
            </motion.div>
          )}
        </div>

        {/* ========================================================= */}
        {/* 5. ADDED ITEMS & BILLING SUMMARY */}
        {/* ========================================================= */}
        <div 
          id="sale-items-card"
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            zIndex: 10,
            position: 'relative',
          }}
          className="relative w-full bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[22px] p-3 space-y-2.5 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)]"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-1 border-b border-rose-100/60">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-[11px] bg-rose-50 border border-rose-200/70 text-[#FF2D55] flex items-center justify-center shadow-2xs">
                <Package size={15} strokeWidth={2.4} />
              </div>
              <span className="text-[13.5px] font-black text-[#111827] tracking-tight leading-none">
                Sale Items ({saleItems.length})
              </span>
            </div>

            <span className="text-[10px] font-black text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200/50">
              Total: ₹{totalAmount.toLocaleString('en-IN')}
            </span>
          </div>

          {/* Cart Itemized List */}
          {saleItems.length === 0 ? (
            <div className="py-6 text-center text-slate-400 bg-white/30 rounded-[18px] border border-white/60">
              <ShoppingBag size={24} className="mx-auto text-slate-300 mb-1" />
              <span className="text-[11px] font-extrabold block">Cart is currently empty</span>
              <span className="text-[9px] font-bold text-slate-400">Search catalog above to add products</span>
            </div>
          ) : (
            <div className="space-y-2">
              {saleItems.map((item, idx) => (
                <div
                  key={`${item.id || 'cart'}-${idx}`}
                  className="bg-white/70 rounded-[16px] p-2.5 border border-white/90 flex items-center justify-between gap-2 shadow-2xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-[10px] bg-rose-50 text-[#FF2D55] flex items-center justify-center shrink-0 font-extrabold text-[10px]">
                      {item.isService ? 'SRV' : 'ITM'}
                    </div>
                    <div className="flex flex-col min-w-0 text-left">
                      <span className="text-[11px] font-extrabold text-slate-900 truncate">
                        {item.name}
                      </span>
                      <span className="text-[8.5px] font-bold text-slate-400">
                        {item.sku} • ₹{item.originalPrice.toLocaleString('en-IN')} ea
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!item.isService && (
                      <div className="flex items-center bg-white rounded-[10px] border border-slate-200 p-0.5">
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(item.id, -1)}
                          className="w-5 h-5 flex items-center justify-center text-slate-600 hover:text-rose-600 active:scale-90 cursor-pointer"
                        >
                          <Minus size={10} strokeWidth={2.5} />
                        </button>
                        <span className="w-5 text-center text-[10px] font-black text-slate-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(item.id, 1)}
                          className="w-5 h-5 flex items-center justify-center text-slate-600 hover:text-rose-600 active:scale-90 cursor-pointer"
                        >
                          <Plus size={10} strokeWidth={2.5} />
                        </button>
                      </div>
                    )}

                    <div className="text-right">
                      <span className="text-[11.5px] font-black text-slate-900 block">
                        ₹{(item.originalPrice * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="w-6 h-6 rounded-[8px] bg-rose-50 text-rose-500 hover:bg-rose-100 flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                    >
                      <Trash2 size={11} strokeWidth={2.4} />
                    </button>
                  </div>
                </div>
              ))}

              {/* Summary Calculations */}
              <div className="pt-2 border-t border-rose-100/80 space-y-1.5 text-[11px] font-extrabold text-slate-700">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal:</span>
                  <span>₹{subtotal.toLocaleString('en-IN')}</span>
                </div>

                {totalAdvancePaid > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Advance Already Paid:</span>
                    <span>- ₹{totalAdvancePaid.toLocaleString('en-IN')}</span>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Discount Amount:</span>
                  <div className="flex items-center gap-1">
                    <span>- ₹</span>
                    <input
                      type="number"
                      value={discountAmount || ''}
                      onChange={(e) => setDiscountAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                      placeholder="0"
                      className="w-16 h-6 px-1.5 text-right font-black text-[#FF2D55] bg-white rounded-[8px] border border-rose-200 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-between pt-1 border-t border-slate-200/80 text-[13px] font-black text-slate-900">
                  <span>Net Amount Payable:</span>
                  <span className="text-[#FF2D55]">₹{totalAmount.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ========================================================= */}
        {/* 6. PAYMENT METHOD & REMARKS */}
        {/* ========================================================= */}
        <div 
          id="payment-notes-card"
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            zIndex: 5,
            position: 'relative',
          }}
          className="relative w-full bg-white/45 backdrop-blur-2xl border border-white/80 rounded-[22px] p-3 space-y-2.5 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)]"
        >
          {/* Header */}
          <div className="flex items-center gap-2 pb-1 border-b border-rose-100/60">
            <div className="w-7 h-7 rounded-[11px] bg-rose-50 border border-rose-200/70 text-[#FF2D55] flex items-center justify-center shadow-2xs">
              <Banknote size={15} strokeWidth={2.4} />
            </div>
            <span className="text-[13.5px] font-black text-[#111827] tracking-tight leading-none">
              Payment & Notes
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-extrabold text-slate-700 block">
              Payment Method
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(hapticPatterns.light);
                  setPaymentMode('Cash');
                }}
                className={`py-2 px-2 rounded-[14px] border font-black text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  paymentMode === 'Cash'
                    ? 'bg-emerald-500 text-white border-emerald-600 shadow-md scale-[1.02]'
                    : 'bg-white/70 text-slate-700 border-white/90 hover:bg-white'
                }`}
              >
                <Banknote size={14} />
                <span>Cash</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(hapticPatterns.light);
                  setPaymentMode('QR');
                }}
                className={`py-2 px-2 rounded-[14px] border font-black text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  paymentMode === 'QR'
                    ? 'bg-blue-600 text-white border-blue-700 shadow-md scale-[1.02]'
                    : 'bg-white/70 text-slate-700 border-white/90 hover:bg-white'
                }`}
              >
                <QrCode size={14} />
                <span>QR Code</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(hapticPatterns.light);
                  setPaymentMode('GPAY');
                }}
                className={`py-2 px-2 rounded-[14px] border font-black text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  paymentMode === 'GPAY'
                    ? 'bg-purple-600 text-white border-purple-700 shadow-md scale-[1.02]'
                    : 'bg-white/70 text-slate-700 border-white/90 hover:bg-white'
                }`}
              >
                <GPayIcon size={14} />
                <span>Google Pay</span>
              </button>
            </div>
          </div>

          <div>
            <label className="text-[10px] font-extrabold text-slate-700 mb-1 block">
              Remarks / Payment Reference Notes
            </label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Transaction UTR # or customer note..."
              className="w-full p-2.5 text-[11.5px] font-bold text-slate-900 bg-white/70 rounded-[14px] border border-white/90 focus:bg-white focus:border-rose-300 focus:outline-none transition-all shadow-2xs resize-none"
            />
          </div>
        </div>

        {/* ========================================================= */}
        {/* 7. BOTTOM ACTION BUTTONS (EXACT ALIGNMENT WITH SERVICE)   */}
        {/* ========================================================= */}
        <div
          className="w-full grid grid-cols-[1fr_1.8fr] gap-2.5 pt-1 pb-4"
          style={{ position: 'relative', zIndex: 1 }}
        >
          <button
            type="button"
            id="clear-sale-form-button"
            onClick={() => {
              triggerHaptic(hapticPatterns.light);
              handleResetForm();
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

          <button
            type="button"
            id="save-sale-entry-button"
            onClick={handleSaveSale}
            style={{
              background: 'linear-gradient(135deg, #FF2D55 0%, #E11D48 50%, #BE123C 100%)',
              boxShadow: '0 8px 24px rgba(255, 45, 85, 0.38), inset 0 1px 2px rgba(255, 255, 255, 0.45)',
            }}
            className="h-[48px] rounded-[18px] text-white font-black text-[13.5px] flex items-center justify-center gap-2 active:scale-95 hover:brightness-105 transition-all cursor-pointer"
          >
            <Save size={17} strokeWidth={2.4} className="text-white" />
            <span>Save & Complete Sale</span>
          </button>
        </div>
      </div>

      {/* ================= FLOATING ACTION BAR ================= */}
      <div className="fixed bottom-[max(1rem,var(--app-safe-bottom))] left-1/2 -translate-x-1/2 z-50 w-[400px] max-w-[calc(100%-24px)] bg-white/85 backdrop-blur-2xl border border-white/90 rounded-[22px] p-2.5 shadow-[0_12px_36px_rgba(255,175,195,0.35)] flex items-center justify-between">
        <div className="flex flex-col pl-1">
          <span className="text-[8.5px] font-black uppercase text-slate-400 leading-none">
            TOTAL PAYABLE
          </span>
          <span className="text-[17px] font-black text-[#FF2D55] leading-tight mt-0.5">
            ₹{totalAmount.toLocaleString('en-IN')}
          </span>
        </div>

        <button
          type="button"
          onClick={handleSaveSale}
          className="h-11 px-5 rounded-[16px] bg-gradient-to-r from-[#FF2D55] via-rose-500 to-[#E11D48] text-white font-black text-[13px] shadow-[0_6px_20px_rgba(255,45,85,0.4)] hover:shadow-[0_8px_24px_rgba(255,45,85,0.5)] active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
        >
          <Save size={16} strokeWidth={2.5} />
          <span>Save & Complete Sale</span>
        </button>
      </div>

      {/* ================= CUSTOMER SEARCH MODAL ================= */}
      <AnimatePresence>
        {isCustomerSearchOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[24px] p-4 w-full max-w-[340px] shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-[13px] font-black text-slate-900">
                  Select Customer
                </span>
                <button
                  type="button"
                  onClick={() => setIsCustomerSearchOpen(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-900"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="relative">
                <input
                  type="text"
                  placeholder="Search name or mobile..."
                  value={customerSearchQuery}
                  onChange={(e) => setCustomerSearchQuery(e.target.value)}
                  className="w-full h-9 pl-8 pr-3 text-[11px] font-bold bg-slate-100 rounded-[12px] focus:outline-none"
                />
                <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
              </div>

              <div className="max-h-[200px] overflow-y-auto no-scrollbar space-y-1">
                <div
                  onClick={() => {
                    setCustomerName('Walk-in Customer');
                    setCustomerMobile('');
                    setCustomerAddress('');
                    setCustomerEmail('');
                    setIsCustomerSearchOpen(false);
                  }}
                  className="p-2 rounded-[12px] bg-rose-50/60 hover:bg-rose-100/80 cursor-pointer flex items-center justify-between"
                >
                  <span className="text-[11px] font-extrabold text-[#FF2D55]">
                    Walk-in Customer
                  </span>
                  <Check size={13} className="text-[#FF2D55]" />
                </div>

                {filteredCustomers.map((c, i) => (
                  <div
                    key={c.id || i}
                    onClick={() => {
                      setCustomerName(c.name || 'Customer');
                      setCustomerMobile(c.phone || c.mobileNumber || '');
                      setCustomerAddress(c.address || '');
                      setCustomerEmail(c.email || '');
                      setIsCustomerSearchOpen(false);
                    }}
                    className="p-2 rounded-[12px] hover:bg-slate-100 cursor-pointer flex items-center justify-between"
                  >
                    <div className="flex flex-col text-left">
                      <span className="text-[11px] font-extrabold text-slate-900">{c.name}</span>
                      <span className="text-[8.5px] font-bold text-slate-400">{c.phone}</span>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================= DATE SELECTION MODAL ================= */}
      <AnimatePresence>
        {isDateModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[24px] p-4 w-full max-w-[320px] shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-[13px] font-black text-slate-900">
                  Select Sale Date
                </span>
                <button
                  type="button"
                  onClick={() => setIsDateModalOpen(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-900"
                >
                  <X size={14} />
                </button>
              </div>

              <input
                type="date"
                value={saleDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setSaleDate(e.target.value);
                    setIsDateModalOpen(false);
                  }
                }}
                className="w-full h-10 px-3 text-[13px] font-bold bg-slate-100 rounded-[14px] border border-slate-200 focus:outline-none"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSaleDate(getTodayYMD());
                    setIsDateModalOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-[10px] bg-rose-50 text-[#FF2D55] font-extrabold text-[11px]"
                >
                  Today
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
        bottomOffsetClass="bottom-[90px]"
        label="AI Voice"
        subLabel="தமிழ் • EN"
      />

      <QuickVoiceAssistant
        isOpen={isVoiceAssistantOpen}
        onClose={() => setIsVoiceAssistantOpen(false)}
        mode="sale"
        realProducts={products}
        existingCustomers={customers}
        existingSaleSnapshot={{
          customerName,
          customerMobile,
          discountAmount,
          paymentMode,
          remarks,
          cartCount: saleItems.length,
        }}
        onConfirmSale={handleApplyVoiceSale}
      />
    </div>
  );
};

export default NewSaleMobilePage;
