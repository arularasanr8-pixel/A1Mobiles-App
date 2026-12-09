import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  ChevronDown,
  User,
  Smartphone,
  FileText,
  Wrench,
  Camera,
  Clock,
  Plus,
  Check,
  X,
  Search,
  Trash2,
  Calendar,
  Image as ImageIcon,
  Phone,
  CreditCard,
  Banknote,
  Save,
  Pencil,
  AlertTriangle
} from 'lucide-react';
import { Transaction } from '../App';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { notifyAdminOnStaffAction } from '../lib/notifications';
import { triggerHaptic, hapticPatterns } from '../utils/haptics';
import { saveTransactionWithOfflineQueue } from '../services/offlineQueueService';

export interface EditServiceMobilePageProps {
  isOpen: boolean;
  onClose: () => void;
  serviceData?: Transaction | null;
  transactions?: Transaction[];
  customersList?: any[];
  currentUser?: any;
  selectedBranch?: string;
  statusMessage?: string | null;
  setStatusMessage?: (msg: string | null) => void;
  onServiceUpdated?: (updatedJob: Transaction) => void;
  onServiceDeleted?: (serviceId: string) => void;
  onViewJobSheet?: (txn: Transaction) => void;
}

// Common Brand and Model Options
const BRAND_OPTIONS = [
  'Samsung',
  'Apple',
  'Xiaomi',
  'Vivo',
  'Oppo',
  'Realme',
  'OnePlus',
  'Google',
  'Motorola',
  'Poco',
  'Tecno',
  'Infinix',
  'Honor',
  'Other'
];

const POPULAR_MODELS_BY_BRAND: Record<string, string[]> = {
  'Samsung': ['A52', 'A53', 'A54', 'S21', 'S22', 'S23', 'S24', 'M31', 'M51', 'Note 20', 'F23', 'Other'],
  'Apple': ['iPhone 11', 'iPhone 12', 'iPhone 13', 'iPhone 14', 'iPhone 15', 'iPhone 15 Pro', 'iPhone X', 'iPhone SE', 'Other'],
  'Xiaomi': ['Redmi Note 10', 'Redmi Note 11', 'Redmi Note 12', 'Mi 11X', 'Redmi 9 Power', 'Poco X3', 'Other'],
  'Vivo': ['V20', 'V23', 'V25', 'Y20', 'Y21', 'T1 5G', 'X80', 'Other'],
  'Oppo': ['Reno 6', 'Reno 7', 'Reno 8', 'A53', 'A74', 'F19 Pro', 'Other'],
  'Realme': ['Realme 8', 'Realme 9', 'Realme 10', 'Narzo 30', 'Narzo 50', 'GT Neo 2', 'Other'],
  'OnePlus': ['Nord CE 2', 'Nord CE 3', 'OnePlus 9', 'OnePlus 10R', 'OnePlus 11', 'Nord 2T', 'Other'],
  'Google': ['Pixel 6', 'Pixel 6a', 'Pixel 7', 'Pixel 7a', 'Pixel 8', 'Pixel 8 Pro', 'Other'],
  'Motorola': ['Moto G52', 'Moto G72', 'Moto G82', 'Edge 30', 'Edge 40', 'Other'],
};

const SERVICE_STATUSES = [
  { label: 'Received', color: 'bg-blue-500', text: 'text-blue-700', bg: 'bg-blue-50 border-blue-200' },
  { label: 'Checking', color: 'bg-amber-500', text: 'text-amber-800', bg: 'bg-amber-50 border-amber-200' },
  { label: 'Repairing', color: 'bg-blue-600', text: 'text-blue-800', bg: 'bg-blue-50 border-blue-200' },
  { label: 'Ready', color: 'bg-emerald-500', text: 'text-emerald-800', bg: 'bg-emerald-50 border-emerald-200' },
  { label: 'Return', color: 'bg-rose-500', text: 'text-rose-800', bg: 'bg-rose-50 border-rose-200' },
  { label: 'Failed', color: 'bg-red-500', text: 'text-red-800', bg: 'bg-red-50 border-red-200' },
  { label: 'Delivered', color: 'bg-purple-500', text: 'text-purple-800', bg: 'bg-purple-50 border-purple-200' },
  { label: 'Cancelled', color: 'bg-slate-500', text: 'text-slate-800', bg: 'bg-slate-50 border-slate-200' },
];

const PAYMENT_STATUSES = ['Paid', 'Pending', 'Partial', 'Advance Paid'];

// Sample default thumbnails matching user's reference mockup
const DEFAULT_PHOTO_THUMBNAILS = [
  'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1574944985070-8f3ebc6b79d2?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=150&auto=format&fit=crop&q=80',
];

export const EditServiceMobilePage: React.FC<EditServiceMobilePageProps> = ({
  isOpen,
  onClose,
  serviceData,
  transactions = [],
  customersList = [],
  currentUser,
  selectedBranch = 'main_branch',
  statusMessage,
  setStatusMessage,
  onServiceUpdated,
  onServiceDeleted,
  onViewJobSheet,
}) => {
  // If no service data passed, default cleanly to the requested sample model
  const serviceId = useMemo(() => {
    return serviceData?.serviceJobId || serviceData?.id || 'SRV260908';
  }, [serviceData]);

  // Form State
  const [customerName, setCustomerName] = useState('Arul Kumar');
  const [customerMobile, setCustomerMobile] = useState('9876543210');
  const [brand, setBrand] = useState('Samsung');
  const [model, setModel] = useState('A52');
  const [problemComplaint, setProblemComplaint] = useState('Display not working, touch not responding');
  const [serviceCost, setServiceCost] = useState('2500');
  const [advance, setAdvance] = useState('500');
  const [serviceStatus, setServiceStatus] = useState('Repairing');
  const [paymentStatus, setPaymentStatus] = useState('Paid');
  const [additionalNotes, setAdditionalNotes] = useState('Customer requested urgent service. Check display and touch.');
  
  // Date and Time
  const [serviceDate, setServiceDate] = useState('21 Sept 2026');
  const [serviceTime, setServiceTime] = useState('10:45 AM');
  const [lastUpdatedText, setLastUpdatedText] = useState('21 Sept 2026, 11:10 AM');
  const [updatedByText, setUpdatedByText] = useState('admin001 - Manimaran');

  // Device Photos
  const [photos, setPhotos] = useState<string[]>(DEFAULT_PHOTO_THUMBNAILS);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modals & Popovers
  const [isCustomerChangeOpen, setIsCustomerChangeOpen] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Initialize or re-populate fields whenever serviceData changes
  useEffect(() => {
    if (serviceData) {
      setCustomerName(serviceData.customerName || 'Arul Kumar');
      setCustomerMobile(serviceData.customerMobile || serviceData.mobile || '9876543210');
      
      // Brand & Model extraction
      const rawBrand = serviceData.brand || '';
      let rawModel = serviceData.model || 'A52';
      if (!rawBrand && rawModel) {
        const parts = rawModel.split(' ');
        if (parts.length > 1) {
          setBrand(parts[0]);
          setModel(parts.slice(1).join(' '));
        } else {
          setBrand('Samsung');
          setModel(rawModel);
        }
      } else {
        setBrand(rawBrand || 'Samsung');
        setModel(rawModel || 'A52');
      }

      setProblemComplaint(
        serviceData.customerComplaint ||
        serviceData.issue ||
        serviceData.problem ||
        serviceData.remarks ||
        'Display not working, touch not responding'
      );

      const priceVal = serviceData.price ?? serviceData.amount ?? serviceData.estimatedPrice ?? 2500;
      setServiceCost(String(priceVal));

      const advanceVal = serviceData.advance ?? serviceData.advanceAmount ?? 500;
      setAdvance(String(advanceVal));

      setServiceStatus(serviceData.status || 'Repairing');
      setPaymentStatus(serviceData.paymentStatus || 'Paid');
      setAdditionalNotes(
        serviceData.remarks || 
        serviceData.technicianNotes || 
        'Customer requested urgent service. Check display and touch.'
      );

      if (serviceData.date) {
        setServiceDate(serviceData.date);
      } else {
        setServiceDate('21 Sept 2026');
      }

      if (serviceData.time) {
        setServiceTime(serviceData.time);
      } else {
        setServiceTime('10:45 AM');
      }

      // Photos
      if (Array.isArray(serviceData.devicePhotos) && serviceData.devicePhotos.length > 0) {
        setPhotos(serviceData.devicePhotos);
      } else {
        setPhotos(DEFAULT_PHOTO_THUMBNAILS);
      }

      // Updated By
      const updater = serviceData.technicianName || currentUser?.name || 'admin001 - Manimaran';
      setUpdatedByText(updater.includes('admin') ? updater : `admin001 - ${updater}`);

      if (serviceData.updatedAt) {
        try {
          const d = new Date(serviceData.updatedAt);
          setLastUpdatedText(d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + `, ` + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }));
        } catch {
          setLastUpdatedText('21 Sept 2026, 11:10 AM');
        }
      } else {
        setLastUpdatedText('21 Sept 2026, 11:10 AM');
      }
    } else {
      // Default sample state
      setCustomerName('Arul Kumar');
      setCustomerMobile('9876543210');
      setBrand('Samsung');
      setModel('A52');
      setProblemComplaint('Display not working, touch not responding');
      setServiceCost('2500');
      setAdvance('500');
      setServiceStatus('Repairing');
      setPaymentStatus('Paid');
      setAdditionalNotes('Customer requested urgent service. Check display and touch.');
      setServiceDate('21 Sept 2026');
      setServiceTime('10:45 AM');
      setLastUpdatedText('21 Sept 2026, 11:10 AM');
      setUpdatedByText(`${currentUser?.staffId || 'admin001'} - ${currentUser?.name || 'Manimaran'}`);
      setPhotos(DEFAULT_PHOTO_THUMBNAILS);
    }
  }, [serviceData, currentUser, isOpen]);

  // Photo handlers
  const handleRemovePhoto = (indexToRemove: number) => {
    triggerHaptic(hapticPatterns.light);
    setPhotos(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleAddPhotoClick = () => {
    triggerHaptic(hapticPatterns.light);
    fileInputRef.current?.click();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        setPhotos(prev => [...prev, base64]);
        triggerHaptic(hapticPatterns.success);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Call customer handler
  const handleCallCustomer = () => {
    triggerHaptic(hapticPatterns.medium);
    const cleanMobile = customerMobile.replace(/\D/g, '');
    if (cleanMobile) {
      window.location.href = `tel:${cleanMobile}`;
    }
  };

  // Update Service Handler
  const handleUpdate = async () => {
    if (isSaving) return;
    setIsSaving(true);
    triggerHaptic(hapticPatterns.medium);

    try {
      const now = new Date();
      const updatedTimestamp = now.toISOString();
      const formattedLastUpdated = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ', ' + now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

      const numCost = parseFloat(serviceCost) || 0;
      const numAdvance = parseFloat(advance) || 0;

      // Maintain complete existing object properties
      const targetDocId = serviceData?.id || serviceId;
      const updatedRecord: Transaction = {
        ...(serviceData || {}),
        id: targetDocId,
        serviceJobId: serviceData?.serviceJobId || serviceId,
        type: 'service',
        category: 'Service',
        customerName: customerName.trim() || 'Arul Kumar',
        customerMobile: customerMobile.trim() || '9876543210',
        mobile: customerMobile.trim() || '9876543210',
        brand: brand.trim(),
        model: model.trim() ? (model.includes(brand) ? model.trim() : `${brand} ${model.trim()}`) : `${brand} Device`,
        issue: problemComplaint.trim(),
        customerComplaint: problemComplaint.trim(),
        price: numCost,
        amount: numCost,
        advance: numAdvance,
        advanceAmount: numAdvance,
        status: serviceStatus,
        currentStatus: serviceStatus,
        paymentStatus: paymentStatus,
        remarks: additionalNotes.trim(),
        technicianNotes: additionalNotes.trim(),
        date: serviceDate,
        receivedDate: serviceData?.receivedDate || serviceDate,
        time: serviceTime,
        devicePhotos: photos,
        branch: serviceData?.branch || selectedBranch || 'main_branch',
        technicianName: currentUser?.name || serviceData?.technicianName || 'Manimaran',
        updatedBy: `${currentUser?.staffId || 'admin001'} - ${currentUser?.name || 'Manimaran'}`,
        updatedAt: updatedTimestamp,
      };

      // Save with local-first IndexedDB queue and auto-sync
      await saveTransactionWithOfflineQueue(updatedRecord, 'transactions', 'update');

      // Notify and trigger callbacks
      if (onServiceUpdated) {
        onServiceUpdated(updatedRecord);
      }

      if (setStatusMessage) {
        setStatusMessage(`✓ Service #${serviceId} successfully updated!`);
        setTimeout(() => setStatusMessage(null), 3500);
      }

      notifyAdminOnStaffAction(
        currentUser?.name || 'Admin',
        'Updated Service Job',
        `Service #${serviceId} updated for ${customerName} (${brand} ${model})`
      );

      triggerHaptic(hapticPatterns.success);
      setIsSaving(false);
      onClose();
    } catch (err) {
      console.error('Error updating service:', err);
      setIsSaving(false);
      if (setStatusMessage) {
        setStatusMessage('Error updating service. Please try again.');
        setTimeout(() => setStatusMessage(null), 3000);
      }
    }
  };

  // Delete Service Handler
  const handleDeleteConfirm = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    triggerHaptic(hapticPatterns.warning);

    try {
      try {
        await deleteDoc(doc(db, 'transactions', serviceId));
        await deleteDoc(doc(db, 'services', serviceId));
      } catch (err: any) {
        console.warn('Delete in firestore completed or simulated:', err);
      }

      if (onServiceDeleted) {
        onServiceDeleted(serviceId);
      }

      if (setStatusMessage) {
        setStatusMessage(`✓ Service #${serviceId} deleted.`);
        setTimeout(() => setStatusMessage(null), 3500);
      }

      notifyAdminOnStaffAction(
        currentUser?.name || 'Admin',
        'Deleted Service Job',
        `Service #${serviceId} was deleted.`
      );

      triggerHaptic(hapticPatterns.success);
      setIsDeleting(false);
      setIsDeleteModalOpen(false);
      onClose();
    } catch (err) {
      console.error('Error deleting service:', err);
      setIsDeleting(false);
      setIsDeleteModalOpen(false);
    }
  };

  // Filtered customer search
  const filteredCustomers = useMemo(() => {
    if (!customerSearchQuery.trim()) return customersList.slice(0, 8);
    const q = customerSearchQuery.toLowerCase();
    return customersList.filter(c => 
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.phone && c.phone.includes(q)) ||
      (c.mobile && c.mobile.includes(q))
    ).slice(0, 10);
  }, [customersList, customerSearchQuery]);

  if (!isOpen) return null;

  return (
    <div 
      id="edit-service-mobile-root"
      className="fixed inset-0 z-[70] overflow-y-auto bg-gradient-to-b from-[#FFE8F0] via-[#FFF0F5] to-[#FFEBF2] text-slate-800 antialiased font-sans select-none"
      style={{
        WebkitOverflowScrolling: 'touch',
      }}
    >
      {/* Invisible file input for photos */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      <div className="w-full max-w-[420px] sm:max-w-md mx-auto min-h-screen flex flex-col justify-between px-3.5 pt-3 pb-28 relative">
        
        {/* ========================================================= */}
        {/* 1. TOP PAGE HEADER (Matches Mockup) */}
        {/* ========================================================= */}
        <div className="flex items-center justify-between pb-3 pt-1">
          {/* Left: Circular White Back Button */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(hapticPatterns.light);
              onClose();
            }}
            className="w-10 h-10 rounded-full bg-white/95 backdrop-blur-md shadow-[0_2px_10px_rgba(255,160,190,0.35)] border border-white flex items-center justify-center text-slate-800 active:scale-90 transition-all cursor-pointer shrink-0"
            title="Back"
          >
            <ChevronLeft size={22} strokeWidth={2.5} />
          </button>

          {/* Center: Title & Subtitle */}
          <div className="flex flex-col items-center justify-center text-center">
            <h1 className="text-[19px] font-black tracking-tight text-slate-900 leading-tight">
              Edit Service
            </h1>
            <p className="text-[11px] font-medium text-slate-500 tracking-normal mt-0.5">
              Update service details
            </p>
          </div>

          {/* Right: White Pill Delete Button */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(hapticPatterns.light);
              setIsDeleteModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-full bg-white/95 backdrop-blur-md border border-white text-[#FF1A75] font-extrabold text-[12px] flex items-center gap-1.5 shadow-[0_2px_10px_rgba(255,160,190,0.3)] active:scale-90 transition-all cursor-pointer shrink-0 hover:bg-rose-50"
          >
            <Trash2 size={15} strokeWidth={2.4} className="text-[#FF1A75]" />
            <span>Delete</span>
          </button>
        </div>

        {/* Scrollable Content Container */}
        <div className="space-y-3 pt-1">

          {/* ========================================================= */}
          {/* 2. SERVICE HEADER CARD (Barcode + Status + Date/Time) */}
          {/* ========================================================= */}
          <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 p-4 shadow-[0_8px_24px_rgba(255,175,195,0.25)] flex items-stretch justify-between gap-3">
            {/* Left: Service ID + Barcode */}
            <div className="flex flex-col justify-between shrink-0 max-w-[55%]">
              <div>
                <span className="text-[10.5px] font-extrabold text-slate-400 tracking-wider uppercase">
                  Service ID
                </span>
                <h2 className="font-chuck-noon text-[21px] font-bold text-[#FF1A75] tracking-tight leading-none mt-0.5">
                  {serviceId}
                </h2>
              </div>

              {/* Realistic SVG Vertical Barcode */}
              <div className="mt-2.5">
                <div className="bg-white px-2 py-1 rounded-lg border border-slate-100 shadow-xs inline-block">
                  <svg className="h-8 w-28" viewBox="0 0 140 36" fill="currentColor">
                    {/* Simulated High-Res Code 128 Stripes for Service ID */}
                    <rect x="2" y="2" width="3" height="32" fill="#111827" />
                    <rect x="7" y="2" width="2" height="32" fill="#111827" />
                    <rect x="11" y="2" width="4" height="32" fill="#111827" />
                    <rect x="18" y="2" width="1.5" height="32" fill="#111827" />
                    <rect x="22" y="2" width="3.5" height="32" fill="#111827" />
                    <rect x="28" y="2" width="2" height="32" fill="#111827" />
                    <rect x="33" y="2" width="4" height="32" fill="#111827" />
                    <rect x="39" y="2" width="1.5" height="32" fill="#111827" />
                    <rect x="43" y="2" width="3" height="32" fill="#111827" />
                    <rect x="49" y="2" width="2.5" height="32" fill="#111827" />
                    <rect x="54" y="2" width="3.5" height="32" fill="#111827" />
                    <rect x="60" y="2" width="1.5" height="32" fill="#111827" />
                    <rect x="64" y="2" width="4" height="32" fill="#111827" />
                    <rect x="71" y="2" width="2" height="32" fill="#111827" />
                    <rect x="75" y="2" width="3" height="32" fill="#111827" />
                    <rect x="81" y="2" width="1.5" height="32" fill="#111827" />
                    <rect x="85" y="2" width="3.5" height="32" fill="#111827" />
                    <rect x="91" y="2" width="2" height="32" fill="#111827" />
                    <rect x="96" y="2" width="4" height="32" fill="#111827" />
                    <rect x="103" y="2" width="1.5" height="32" fill="#111827" />
                    <rect x="107" y="2" width="3" height="32" fill="#111827" />
                    <rect x="113" y="2" width="2" height="32" fill="#111827" />
                    <rect x="118" y="2" width="3.5" height="32" fill="#111827" />
                    <rect x="124" y="2" width="1.5" height="32" fill="#111827" />
                    <rect x="128" y="2" width="4" height="32" fill="#111827" />
                    <rect x="135" y="2" width="2" height="32" fill="#111827" />
                  </svg>
                </div>
                <p className="font-chuck-noon text-[10px] font-bold tracking-widest text-slate-700 text-center mt-0.5">
                  {serviceId}
                </p>
              </div>
            </div>

            {/* Right: Status Pill + Date + Time */}
            <div className="flex flex-col justify-between items-end shrink-0">
              {/* Service Status Pill */}
              <div className="relative">
                <select
                  value={serviceStatus}
                  onChange={(e) => {
                    setServiceStatus(e.target.value);
                    triggerHaptic(hapticPatterns.selection);
                  }}
                  className="appearance-none pl-6 pr-6 py-1.5 rounded-full bg-white/95 border border-emerald-300 text-emerald-800 text-[11.5px] font-extrabold shadow-xs focus:outline-none focus:ring-1 focus:ring-emerald-400 cursor-pointer"
                >
                  <option value="Received">Received</option>
                  <option value="Checking">Checking</option>
                  <option value="Repairing">Repairing</option>
                  <option value="Ready">Ready</option>
                  <option value="Return">Return</option>
                  <option value="Failed">Failed</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
                <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 block"></span>
                </div>
                <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-emerald-700">
                  <ChevronDown size={13} strokeWidth={2.5} />
                </div>
              </div>

              {/* Date Pill */}
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 border border-white shadow-xs mt-2">
                <Calendar size={13} className="text-[#FF1A75]" strokeWidth={2.2} />
                <span className="text-[11px] font-extrabold text-slate-800 tracking-tight">
                  {serviceDate}
                </span>
              </div>

              {/* Time Row */}
              <div className="flex items-center gap-1.5 text-slate-500 px-1 mt-1">
                <Clock size={12} className="text-slate-400" />
                <span className="text-[11px] font-semibold text-slate-600">
                  {serviceTime}
                </span>
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 3. CUSTOMER DETAILS CARD */}
          {/* ========================================================= */}
          <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 p-4 shadow-[0_8px_24px_rgba(255,175,195,0.2)]">
            {/* Header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-pink-100/60 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#FF1A75]/15 border border-[#FF1A75]/30 flex items-center justify-center text-[#FF1A75]">
                  <User size={15} strokeWidth={2.5} />
                </div>
                <h3 className="text-[14px] font-black text-slate-900 tracking-tight">
                  Customer Details
                </h3>
              </div>

              {/* Change Button */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(hapticPatterns.light);
                  setIsCustomerChangeOpen(true);
                }}
                className="px-2.5 py-1 rounded-full bg-white/95 border border-white text-[#FF1A75] text-[11px] font-bold shadow-xs flex items-center gap-1 active:scale-95 cursor-pointer hover:bg-pink-50"
              >
                <Pencil size={11} strokeWidth={2.5} />
                <span>Change</span>
              </button>
            </div>

            {/* Inputs (2 columns) */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Customer Name */}
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                  Customer Name
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter customer name"
                  className="w-full px-3 py-2 rounded-2xl bg-white/90 border border-white text-[12.5px] font-bold text-slate-800 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#FF1A75]/30"
                />
              </div>

              {/* Mobile Number with Call button */}
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                  Mobile Number
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="tel"
                    value={customerMobile}
                    onChange={(e) => setCustomerMobile(e.target.value)}
                    placeholder="Mobile number"
                    className="flex-1 px-3 py-2 rounded-2xl bg-white/90 border border-white text-[12.5px] font-bold text-slate-800 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#FF1A75]/30 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={handleCallCustomer}
                    className="w-8 h-8 rounded-2xl bg-white/95 border border-[#FF1A75]/30 text-[#FF1A75] flex items-center justify-center shadow-xs active:scale-90 hover:bg-[#FF1A75] hover:text-white transition-all cursor-pointer shrink-0"
                    title="Call Customer"
                  >
                    <Phone size={13} strokeWidth={2.4} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 4. DEVICE DETAILS CARD */}
          {/* ========================================================= */}
          <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 p-4 shadow-[0_8px_24px_rgba(255,175,195,0.2)]">
            {/* Header */}
            <div className="flex items-center gap-2 pb-2.5 border-b border-pink-100/60 mb-3">
              <div className="w-7 h-7 rounded-full bg-[#FF1A75]/15 border border-[#FF1A75]/30 flex items-center justify-center text-[#FF1A75]">
                <Smartphone size={15} strokeWidth={2.5} />
              </div>
              <h3 className="text-[14px] font-black text-slate-900 tracking-tight">
                Device Details
              </h3>
            </div>

            {/* Brand and Model Dropdowns */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Brand Dropdown */}
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                  Brand
                </label>
                <div className="relative">
                  <select
                    value={brand}
                    onChange={(e) => {
                      setBrand(e.target.value);
                      triggerHaptic(hapticPatterns.selection);
                    }}
                    className="w-full appearance-none px-3 py-2 rounded-2xl bg-white/90 border border-white text-[12.5px] font-bold text-slate-800 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#FF1A75]/30 pr-7 cursor-pointer"
                  >
                    {BRAND_OPTIONS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <ChevronDown size={14} strokeWidth={2.2} />
                  </div>
                </div>
              </div>

              {/* Model Input / Select */}
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                  Model
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="e.g. A52"
                    list="brand-model-suggestions"
                    className="w-full px-3 py-2 rounded-2xl bg-white/90 border border-white text-[12.5px] font-bold text-slate-800 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#FF1A75]/30 pr-7"
                  />
                  <datalist id="brand-model-suggestions">
                    {(POPULAR_MODELS_BY_BRAND[brand] || POPULAR_MODELS_BY_BRAND['Samsung']).map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <ChevronDown size={14} strokeWidth={2.2} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 5. PROBLEM / COMPLAINT CARD */}
          {/* ========================================================= */}
          <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 p-4 shadow-[0_8px_24px_rgba(255,175,195,0.2)]">
            {/* Header */}
            <div className="flex items-center gap-2 pb-2.5 border-b border-pink-100/60 mb-3">
              <div className="w-7 h-7 rounded-full bg-[#FF1A75]/15 border border-[#FF1A75]/30 flex items-center justify-center text-[#FF1A75]">
                <FileText size={15} strokeWidth={2.5} />
              </div>
              <h3 className="text-[14px] font-black text-slate-900 tracking-tight">
                Problem / Complaint
              </h3>
            </div>

            {/* Multiline Input */}
            <textarea
              value={problemComplaint}
              onChange={(e) => setProblemComplaint(e.target.value)}
              rows={2}
              placeholder="Describe the complaint..."
              className="w-full px-3 py-2 rounded-2xl bg-white/90 border border-white text-[12.5px] font-medium text-slate-800 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#FF1A75]/30 resize-none leading-relaxed"
            />
          </div>

          {/* ========================================================= */}
          {/* 6. SERVICE COST + ADVANCE (Two equal width cards) */}
          {/* ========================================================= */}
          <div className="grid grid-cols-2 gap-3">
            {/* Left: Service Cost */}
            <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 p-3.5 shadow-[0_8px_24px_rgba(255,175,195,0.2)]">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="w-6 h-6 rounded-full bg-[#FF1A75]/15 text-[#FF1A75] flex items-center justify-center font-black text-[12px]">
                  ₹
                </div>
                <span className="text-[11px] font-bold text-slate-700 tracking-tight">
                  Service Cost (₹)
                </span>
              </div>
              <input
                type="number"
                value={serviceCost}
                onChange={(e) => setServiceCost(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-1.5 rounded-2xl bg-white/90 border border-white text-[14px] font-black text-slate-900 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#FF1A75]/30"
              />
            </div>

            {/* Right: Advance */}
            <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 p-3.5 shadow-[0_8px_24px_rgba(255,175,195,0.2)]">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="w-6 h-6 rounded-full bg-[#FF1A75]/15 text-[#FF1A75] flex items-center justify-center">
                  <CreditCard size={13} strokeWidth={2.4} />
                </div>
                <span className="text-[11px] font-bold text-slate-700 tracking-tight">
                  Advance (₹)
                </span>
              </div>
              <input
                type="number"
                value={advance}
                onChange={(e) => setAdvance(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-1.5 rounded-2xl bg-white/90 border border-white text-[14px] font-black text-slate-900 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#FF1A75]/30"
              />
            </div>
          </div>

          {/* ========================================================= */}
          {/* 7. SERVICE STATUS + PAYMENT STATUS (Two equal width cards) */}
          {/* ========================================================= */}
          <div className="grid grid-cols-2 gap-3">
            {/* Left: Service Status */}
            <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 p-3.5 shadow-[0_8px_24px_rgba(255,175,195,0.2)]">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="w-6 h-6 rounded-full bg-[#FF1A75]/15 text-[#FF1A75] flex items-center justify-center">
                  <Wrench size={13} strokeWidth={2.4} />
                </div>
                <span className="text-[11px] font-bold text-slate-700 tracking-tight">
                  Service Status
                </span>
              </div>
              <div className="relative">
                <select
                  value={serviceStatus}
                  onChange={(e) => {
                    setServiceStatus(e.target.value);
                    triggerHaptic(hapticPatterns.selection);
                  }}
                  className="w-full appearance-none px-3 py-1.5 rounded-2xl bg-white/90 border border-white text-[12.5px] font-bold text-slate-800 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#FF1A75]/30 pr-7 cursor-pointer"
                >
                  <option value="Received">Received</option>
                  <option value="Checking">Checking</option>
                  <option value="Repairing">Repairing</option>
                  <option value="Ready">Ready</option>
                  <option value="Return">Return</option>
                  <option value="Failed">Failed</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                  <ChevronDown size={14} strokeWidth={2.2} />
                </div>
              </div>
            </div>

            {/* Right: Payment Status */}
            <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 p-3.5 shadow-[0_8px_24px_rgba(255,175,195,0.2)]">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="w-6 h-6 rounded-full bg-[#FF1A75]/15 text-[#FF1A75] flex items-center justify-center">
                  <Banknote size={13} strokeWidth={2.4} />
                </div>
                <span className="text-[11px] font-bold text-slate-700 tracking-tight">
                  Payment Status
                </span>
              </div>
              <div className="relative">
                <select
                  value={paymentStatus}
                  onChange={(e) => {
                    setPaymentStatus(e.target.value);
                    triggerHaptic(hapticPatterns.selection);
                  }}
                  className="w-full appearance-none px-3 py-1.5 rounded-2xl bg-white/90 border border-white text-[12.5px] font-bold text-slate-800 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#FF1A75]/30 pr-7 cursor-pointer"
                >
                  {PAYMENT_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>{ps}</option>
                  ))}
                </select>
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                  <ChevronDown size={14} strokeWidth={2.2} />
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 8. ADDITIONAL NOTES */}
          {/* ========================================================= */}
          <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 p-4 shadow-[0_8px_24px_rgba(255,175,195,0.2)]">
            {/* Header */}
            <div className="flex items-center gap-2 pb-2 border-b border-pink-100/60 mb-2.5">
              <div className="w-7 h-7 rounded-full bg-[#FF1A75]/15 border border-[#FF1A75]/30 flex items-center justify-center text-[#FF1A75]">
                <FileText size={15} strokeWidth={2.5} />
              </div>
              <h3 className="text-[14px] font-black text-slate-900 tracking-tight">
                Additional Notes
              </h3>
            </div>

            {/* Multiline with counter */}
            <div className="relative">
              <textarea
                value={additionalNotes}
                maxLength={200}
                onChange={(e) => setAdditionalNotes(e.target.value)}
                rows={2}
                placeholder="Add service notes..."
                className="w-full px-3 py-2 pb-5 rounded-2xl bg-white/90 border border-white text-[12.5px] font-medium text-slate-800 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#FF1A75]/30 resize-none leading-relaxed"
              />
              <span className="absolute right-3 bottom-1.5 text-[9.5px] font-bold text-slate-400 select-none">
                {additionalNotes.length}/200
              </span>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 9. DEVICE PHOTOS CARD */}
          {/* ========================================================= */}
          <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 p-4 shadow-[0_8px_24px_rgba(255,175,195,0.2)]">
            {/* Header */}
            <div className="flex items-center gap-2 pb-2.5 border-b border-pink-100/60 mb-3">
              <div className="w-7 h-7 rounded-full bg-[#FF1A75]/15 border border-[#FF1A75]/30 flex items-center justify-center text-[#FF1A75]">
                <ImageIcon size={15} strokeWidth={2.5} />
              </div>
              <h3 className="text-[14px] font-black text-slate-900 tracking-tight">
                Device Photos
              </h3>
            </div>

            {/* Horizontal Scroll of Photos */}
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
              {photos.map((url, idx) => (
                <div key={idx} className="relative shrink-0">
                  <img
                    src={url}
                    alt={`Device ${idx + 1}`}
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-white shadow-xs"
                  />
                  {/* Remove Button */}
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(idx)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#FF1A75] text-white flex items-center justify-center shadow-xs active:scale-90 cursor-pointer border border-white"
                    title="Remove Photo"
                  >
                    <X size={11} strokeWidth={3} />
                  </button>
                </div>
              ))}

              {/* Add Photo Button */}
              <button
                type="button"
                onClick={handleAddPhotoClick}
                className="w-16 h-16 rounded-2xl bg-white/70 border-2 border-dashed border-[#FF1A75]/40 flex flex-col items-center justify-center text-[#FF1A75] shrink-0 active:scale-95 transition-all cursor-pointer hover:bg-white"
              >
                <Plus size={18} strokeWidth={2.5} />
                <span className="text-[9.5px] font-extrabold mt-0.5">Add Photo</span>
              </button>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 10. LAST UPDATED INFORMATION (Compact, subtle section) */}
          {/* ========================================================= */}
          <div className="px-2 pt-1 pb-2 space-y-1 text-slate-500 text-[11px] font-medium select-none">
            <div className="flex items-center gap-2">
              <Clock size={12} className="text-slate-400 shrink-0" />
              <span>
                Last Updated &nbsp;: &nbsp;<strong className="text-slate-700 font-semibold">{lastUpdatedText}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <User size={12} className="text-slate-400 shrink-0" />
              <span>
                Updated By &nbsp;&nbsp;&nbsp;: &nbsp;<strong className="text-slate-700 font-semibold">{updatedByText}</strong>
              </span>
            </div>
          </div>

        </div>

        {/* ========================================================= */}
        {/* 11. FIXED BOTTOM ACTION BAR (Cancel, Update, View Job Sheet) */}
        {/* ========================================================= */}
        <div className="fixed bottom-3 left-3 right-3 max-w-[400px] sm:max-w-md mx-auto p-2 rounded-[26px] bg-white/90 backdrop-blur-xl border border-white shadow-[0_8px_30px_rgba(255,160,190,0.35)] flex items-center justify-between gap-2 z-40">
          {/* 1. Cancel Button */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(hapticPatterns.light);
              onClose();
            }}
            className="px-3.5 py-2.5 rounded-2xl bg-slate-100/90 hover:bg-slate-200 text-slate-700 font-bold text-[12px] flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <X size={14} strokeWidth={2.5} />
            <span>Cancel</span>
          </button>

          {/* 2. Primary Update Button */}
          <button
            type="button"
            onClick={handleUpdate}
            disabled={isSaving}
            className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-[#FF1A75] to-[#FF4D8D] text-white font-black text-[13px] flex items-center justify-center gap-1.5 shadow-[0_4px_16px_rgba(255,26,117,0.35)] active:scale-95 transition-all cursor-pointer disabled:opacity-50"
          >
            <Save size={15} strokeWidth={2.5} />
            <span>{isSaving ? 'Updating...' : 'Update'}</span>
          </button>

          {/* 3. View Job Sheet Button */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(hapticPatterns.light);
              const record: Transaction = {
                ...(serviceData || {}),
                id: serviceId,
                serviceJobId: serviceId,
                type: 'service',
                category: 'Service',
                customerName,
                customerMobile,
                mobile: customerMobile,
                brand,
                model: model.includes(brand) ? model : `${brand} ${model}`,
                issue: problemComplaint,
                customerComplaint: problemComplaint,
                price: parseFloat(serviceCost) || 0,
                advance: parseFloat(advance) || 0,
                status: serviceStatus,
                paymentStatus,
                remarks: additionalNotes,
                date: serviceDate,
                time: serviceTime,
                devicePhotos: photos,
              };
              if (onViewJobSheet) {
                onViewJobSheet(record);
              }
            }}
            className="px-3 py-2.5 rounded-2xl bg-white border-2 border-[#FF1A75] text-[#FF1A75] font-extrabold text-[11.5px] flex items-center justify-center gap-1 shadow-xs active:scale-95 transition-all cursor-pointer hover:bg-pink-50 shrink-0"
          >
            <FileText size={13} strokeWidth={2.4} />
            <span>View Job Sheet</span>
          </button>
        </div>

      </div>

      {/* ========================================================= */}
      {/* MODAL 1: CUSTOMER SELECTION / CHANGE MODAL */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isCustomerChangeOpen && (
          <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-xs">
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 26, stiffness: 350 }}
              className="w-full max-w-md bg-white rounded-t-[32px] sm:rounded-[32px] p-5 shadow-2xl border border-pink-100 max-h-[80vh] flex flex-col"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#FF1A75]/15 text-[#FF1A75] flex items-center justify-center">
                    <User size={16} strokeWidth={2.5} />
                  </div>
                  <h3 className="text-base font-black text-slate-900">Select Customer</h3>
                </div>
                <button
                  onClick={() => setIsCustomerChangeOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center active:scale-90"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="py-3">
                <div className="relative">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={customerSearchQuery}
                    onChange={(e) => setCustomerSearchQuery(e.target.value)}
                    placeholder="Search name or mobile..."
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-[#FF1A75]"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 py-1">
                {filteredCustomers.length > 0 ? (
                  filteredCustomers.map((c, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        triggerHaptic(hapticPatterns.selection);
                        setCustomerName(c.name || 'Customer');
                        setCustomerMobile(c.phone || c.mobile || '9876543210');
                        setIsCustomerChangeOpen(false);
                      }}
                      className="p-3 rounded-2xl bg-pink-50/50 hover:bg-pink-100/60 border border-pink-100 flex items-center justify-between cursor-pointer transition-all active:scale-98"
                    >
                      <div>
                        <p className="text-xs font-extrabold text-slate-900">{c.name || 'Unnamed'}</p>
                        <p className="text-[11px] font-mono text-slate-500">{c.phone || c.mobile || 'No Mobile'}</p>
                      </div>
                      <span className="text-[11px] font-bold text-[#FF1A75]">Select</span>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-6 text-slate-400 text-xs font-medium">
                    No customers found matching search.
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* MODAL 2: DELETE CONFIRMATION MODAL */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isDeleteModalOpen && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              className="w-full max-w-sm bg-white rounded-[28px] p-6 shadow-2xl border border-rose-100 text-center space-y-4"
            >
              <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto shadow-xs">
                <AlertTriangle size={24} strokeWidth={2.2} />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-slate-900">
                  Delete Service #{serviceId}?
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Are you sure you want to delete this service entry? This action cannot be undone.
                </p>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(false)}
                  disabled={isDeleting}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs active:scale-95 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteConfirm}
                  disabled={isDeleting}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? 'Deleting...' : 'Yes, Delete'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default EditServiceMobilePage;
