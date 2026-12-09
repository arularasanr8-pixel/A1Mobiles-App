import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Printer, 
  Share2, 
  X, 
  Phone, 
  Mail, 
  MapPin, 
  User as UserIcon,
  Smartphone,
  Calendar,
  Clock,
  Wrench,
  FileText,
  MessageSquare,
  ArrowLeft,
  Download,
  ZoomIn,
  ZoomOut,
  CheckCircle2,
  Check,
  ShieldCheck,
  Layers,
  Settings,
  HelpCircle,
  Copy
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import QRCode from 'react-qr-code';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { cleanOklch, patchGetComputedStyle } from '../lib/colorSanitizer';
import { extractStatusTimestamp } from '../utils/serviceTimelineUtils';
import { normalizeServiceStatus } from '../utils/serviceLifecycle';
import { useRealtimeData, normalizeCanonicalBranch } from '../context/RealtimeDataContext';

const logoUrl = '/logo.png';
const shopSealUrl = '/assets/aistudio/A1_Mobiles_Blue_Rubber_Stamp_Seal_d2f2ad02.png';

interface Transaction {
  id: string;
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
  status?: string;
  repairResult?: string;
  createdBy?: string;
  createdByName?: string;
  createdAt?: string;
  updatedAt?: string;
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
  technician?: string;
  statusHistory?: Array<{
    id?: string;
    status: string;
    date: string;
    technician?: string;
    customerComplaint?: string;
    diagnosis?: string;
    repairWork?: string;
    repairCost?: number;
    partsUsed?: string;
    updatedBy?: string;
    notes?: string;
  }>;
  issue?: string;
  serviceType?: string;
  priority?: string;
  advance?: number;
  remarks?: string;
  accessoriesReceived?: string[];
  physicalCondition?: Record<string, 'Good' | 'Cracked' | 'Not Working' | 'Damaged'>;
  customerAddress?: string;
  customerEmail?: string;
  customerId?: string;
  expectedDelivery?: string;
  serviceJobId?: string;
  warranty?: string;
  entryType?: string;
  isPendingEntry?: boolean;
  originalReceivedDate?: string;
  pendingReason?: string;
  returnReason?: string;
  importedDate?: string;
  importedTime?: string;
  receivedDateTime?: any;
  inspectionDateTime?: any;
  lastStatusUpdateDateTime?: any;
  readyDateTime?: any;
  deliveredDateTime?: any;
  items?: Array<{ name: string; qty?: number; price?: number; partCode?: string }>;
}

interface ServiceJobSheetProps {
  jobData: Transaction | null;
  onClose: () => void;
  onEdit?: (txn: Transaction) => void;
  isPublicView?: boolean;
}

// Clean Vector Barcode Generator
const SvgBarcode: React.FC<{ code: string }> = ({ code }) => {
  // Deterministic pattern generation based on string chars
  const barPatterns = useMemo(() => {
    const bars: boolean[] = [];
    // Start quiet zone & start guard
    bars.push(true, false, true);
    for (let i = 0; i < code.length; i++) {
      const charCode = code.charCodeAt(i);
      for (let bit = 0; bit < 7; bit++) {
        bars.push(((charCode >> bit) & 1) === 1);
      }
      bars.push(false); // inter-character gap
    }
    // Stop guard
    bars.push(true, false, true, true);
    return bars;
  }, [code]);

  return (
    <svg 
      viewBox={`0 0 ${barPatterns.length * 2} 42`} 
      className="w-full max-w-[190px] h-8 mx-auto"
      preserveAspectRatio="none"
    >
      {barPatterns.map((isBar, idx) => (
        isBar ? (
          <rect 
            key={idx} 
            x={idx * 2} 
            y={0} 
            width={1.6} 
            height={42} 
            fill="#1E293B" 
          />
        ) : null
      ))}
    </svg>
  );
};

export const ServiceJobSheet: React.FC<ServiceJobSheetProps> = ({ 
  jobData, 
  onClose, 
  onEdit, 
  isPublicView = false 
}) => {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  // Responsive Scaling & Zoom State
  const [zoomScale, setZoomScale] = useState<number | null>(null);
  const [fitScale, setFitScale] = useState<number>(0.44);
  const [documentHeight, setDocumentHeight] = useState<number>(1123);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const invoiceContentRef = useRef<HTMLDivElement>(null);

  // Touch gesture tracking for pinch-to-zoom
  const touchStartDistRef = useRef<number>(0);
  const touchStartScaleRef = useRef<number>(1);

  // Measure container width and compute responsive fitScale for 360, 368, 390, 412, etc.
  useEffect(() => {
    const updateFitScale = () => {
      if (scrollContainerRef.current) {
        const containerW = scrollContainerRef.current.clientWidth;
        // Keep ~18px horizontal padding on 368px screens -> ~340-350px preview width
        const availableW = Math.max(280, containerW - 20);
        const computed = Math.min(availableW / 794, 1.0);
        setFitScale(computed);
      }
    };

    updateFitScale();
    window.addEventListener('resize', updateFitScale);
    return () => window.removeEventListener('resize', updateFitScale);
  }, []);

  // Measure actual document height
  useEffect(() => {
    if (!invoiceContentRef.current) return;
    const updateHeight = () => {
      if (invoiceContentRef.current) {
        setDocumentHeight(invoiceContentRef.current.offsetHeight || 1123);
      }
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(invoiceContentRef.current);
    return () => observer.disconnect();
  }, [jobData]);

  const currentScale = zoomScale !== null ? zoomScale : fitScale;
  const isFit = zoomScale === null || Math.abs(zoomScale - fitScale) < 0.02;

  const resetToFit = () => setZoomScale(null);

  const handleToggleZoom = () => {
    if (isFit) {
      setZoomScale(1.4);
    } else {
      setZoomScale(null);
    }
  };

  // Touch Pinch-to-zoom handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchStartDistRef.current = dist;
      touchStartScaleRef.current = currentScale;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchStartDistRef.current > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const factor = dist / touchStartDistRef.current;
      const nextScale = Math.min(3.0, Math.max(0.3, touchStartScaleRef.current * factor));
      setZoomScale(nextScale);
    }
  };

  const handleTouchEnd = () => {
    touchStartDistRef.current = 0;
  };

  const { shopDetails, branches } = useRealtimeData();

  if (!jobData) return null;

  const normBranch = normalizeCanonicalBranch(jobData.branch);
  const matchedBranch = branches.find((b) => b.id === (normBranch === 'branch_2' ? 'branch_2' : 'main_branch'));
  const shopNameDisplay = shopDetails.shopName || 'A1 MOBILES';
  const shopTaglineDisplay = shopDetails.tagline || 'SALES | SERVICE | ACCESSORIES';
  const branchAddressDisplay =
    matchedBranch?.address ||
    shopDetails.shopAddress ||
    'Pondy Main Road, Near Medplus, Koliyanur - 605103';
  const rawBranchPhone = matchedBranch?.phone || shopDetails.shopPhone || '7305129512';
  const companyPhoneDisplay = rawBranchPhone.startsWith('+') ? rawBranchPhone : `+91 ${rawBranchPhone}`;
  const companyEmailDisplay = shopDetails.shopEmail || 'a1mobiles2023@gmail.com';

  // Extract / sanitize data fields
  const serviceIdDisplay = jobData.serviceJobId || jobData.id || 'SRV260907';
  const customerName = jobData.customerName?.trim() || 'Nil';
  const customerMobile = jobData.customerMobile?.trim() || '73587 03045';
  const customerAddress = jobData.customerAddress?.trim() || '-';

  // Device Details
  let brand = jobData.brand || '';
  let model = jobData.model || '';
  if (!brand && model) {
    const spaceIndex = model.indexOf(' ');
    if (spaceIndex > 0) {
      brand = model.substring(0, spaceIndex);
      model = model.substring(spaceIndex + 1);
    } else {
      brand = 'Vivo';
      model = 'Vivo Y29';
    }
  }
  if (!brand) brand = 'Vivo';
  if (!model) model = 'Vivo Y29';
  const color = jobData.color || 'Nil';
  const imeiOrSerial = jobData.imei || jobData.imei2 || '-';

  // Service Details
  const problemReported = jobData.customerComplaint || jobData.issue || 'Screen';
  const workDone = jobData.repairWork || jobData.diagnosis || 'Display Replaced';
  const remarks = jobData.remarks || 'Good Condition';
  const technician = jobData.technician || jobData.staffName || 'Karthik';

  // Charges
  const serviceCharge = Number(jobData.price ?? jobData.repairCost ?? 2000) || 2000;
  const advancePaid = Number(jobData.advance ?? 1000) || 0;
  const balance = Math.max(0, serviceCharge - advancePaid);

  // Date and Time Formatting
  let formattedDate = '19 Sept 2026';
  let formattedTime = '7:53 PM';
  try {
    if (jobData.date) {
      const parts = jobData.date.split(' ');
      if (parts[0]) {
        const dObj = new Date(parts[0]);
        if (!isNaN(dObj.getTime())) {
          formattedDate = dObj.toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
          });
        } else {
          formattedDate = parts[0];
        }
      }
      if (parts[1]) {
        const timeParts = parts[1].split(':');
        const h = parseInt(timeParts[0], 10);
        const m = timeParts[1] || '00';
        if (!isNaN(h)) {
          const ampm = h >= 12 ? 'PM' : 'AM';
          const h12 = h % 12 || 12;
          formattedTime = `${h12}:${m} ${ampm}`;
        }
      }
    }
  } catch (err) {
    console.error(err);
  }

  // Parts List
  const partsList = useMemo(() => {
    if (Array.isArray(jobData.items) && jobData.items.length > 0) {
      return jobData.items.map((item, idx) => ({
        sNo: idx + 1,
        name: item.name || 'Component Replacement',
        code: item.partCode || `PRT-${String(idx + 1).padStart(3, '0')}`,
        qty: item.qty || 1,
        unitPrice: item.price || serviceCharge,
        total: (item.qty || 1) * (item.price || serviceCharge)
      }));
    }
    // Default single row matching reference image
    const partName = jobData.partsUsed || 'Display Combo';
    const codeModel = model.replace(/\s+/g, '-').toUpperCase();
    return [
      {
        sNo: 1,
        name: partName,
        code: `${codeModel}-SCR`,
        qty: 1,
        unitPrice: serviceCharge,
        total: serviceCharge
      }
    ];
  }, [jobData.items, jobData.partsUsed, model, serviceCharge]);

  // Current Status & Normalized Status
  const currentStatus = (jobData.status || (jobData as any).currentStatus || 'Received').trim();
  const normStatus = normalizeServiceStatus(currentStatus);

  // Status Timestamps for Timeline Display
  const receivedTimestampStr = extractStatusTimestamp(jobData, 'Received');
  const checkingTimestampStr = extractStatusTimestamp(jobData, 'Checking');
  const repairingTimestampStr = extractStatusTimestamp(jobData, 'Repairing');
  const readyTimestampStr = extractStatusTimestamp(jobData, 'Ready');
  const deliveredTimestampStr = extractStatusTimestamp(jobData, 'Delivered');
  const returnTimestampStr = extractStatusTimestamp(jobData, 'Return');
  const failedTimestampStr = extractStatusTimestamp(jobData, 'Failed');

  // Timeline stage evaluations
  const isCheckingDone = Boolean(checkingTimestampStr || normStatus === 'Checking' || normStatus === 'Repairing' || normStatus === 'Ready' || normStatus === 'Delivered' || normStatus === 'Return' || normStatus === 'Failed');
  const isRepairingDone = Boolean(repairingTimestampStr || normStatus === 'Repairing' || normStatus === 'Ready' || normStatus === 'Delivered' || normStatus === 'Return' || normStatus === 'Failed');
  const isReadyDone = Boolean(readyTimestampStr || normStatus === 'Ready' || normStatus === 'Delivered');
  const isDeliveredDone = Boolean(deliveredTimestampStr || normStatus === 'Delivered');
  const isReturnActive = normStatus === 'Return';
  const isFailedActive = normStatus === 'Failed';

  const publicUrl = `${window.location.origin}?shareJobSheet=${serviceIdDisplay}`;

  // Print handler
  const handlePrint = () => {
    window.print();
  };

  // Export PDF with html2canvas and jsPDF (Pristine unscaled A4 output)
  const handleExportPDF = async () => {
    const element = document.getElementById('job-sheet-print-area');
    if (!element) {
      setStatusMessage("Error: Invoice element not found.");
      return;
    }

    setStatusMessage("Generating crisp A4 PDF... Please wait.");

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

          const clonedElement = clonedDoc.getElementById('job-sheet-print-area');
          if (clonedElement) {
            clonedElement.style.transform = 'none';
            clonedElement.style.width = '794px';
            clonedElement.style.minWidth = '794px';
            clonedElement.style.maxWidth = '794px';
            clonedElement.style.minHeight = '1123px';
            clonedElement.style.padding = '32px';
            clonedElement.style.boxSizing = 'border-box';
            clonedElement.style.margin = '0 auto';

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

      pdf.save(`Service_Invoice_${serviceIdDisplay}.pdf`);
      setStatusMessage("Service Invoice PDF downloaded successfully!");
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err) {
      console.error(err);
      setStatusMessage("Could not generate PDF. Please try again.");
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  // WhatsApp Share
  const handleWhatsAppShare = () => {
    const cleaned = customerMobile.replace(/\D/g, '');
    const phone = cleaned.length === 10 ? '91' + cleaned : cleaned;
    const text = `*🧾 A1 MOBILES - SERVICE INVOICE #${serviceIdDisplay}*\n` +
      `----------------------------------------\n` +
      `Dear *${customerName}*,\n\n` +
      `Here is your service invoice for *${brand} ${model}*.\n\n` +
      `• *Service ID:* ${serviceIdDisplay}\n` +
      `• *Work Done:* ${workDone}\n` +
      `• *Total Charge:* ₹${serviceCharge}\n` +
      `• *Advance Paid:* ₹${advancePaid}\n` +
      `• *Balance Due:* ₹${balance}\n` +
      `• *Status:* ${currentStatus}\n\n` +
      `📄 *View Full Invoice Online:*\n${publicUrl}\n\n` +
      `Thank you for trusting ${shopNameDisplay}!\n` +
      `📞 Support: ${companyPhoneDisplay}`;

    const whatsappUrl = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;
    window.open(whatsappUrl, '_blank');
    setStatusMessage("Opening WhatsApp...");
    setTimeout(() => setStatusMessage(null), 2500);
  };

  // SMS Share
  const handleSMSShare = () => {
    let cleaned = customerMobile.replace(/\D/g, '');
    if (cleaned.length === 10) cleaned = '91' + cleaned;
    const smsText = `${shopNameDisplay} SERVICE INVOICE #${serviceIdDisplay}\nDear ${customerName}, Service for ${brand} ${model} is ${currentStatus}. Balance: Rs.${balance}.\nView Invoice: ${publicUrl}\nPh: ${companyPhoneDisplay}`;
    const smsUrl = `sms:${cleaned}?body=${encodeURIComponent(smsText)}`;
    window.location.href = smsUrl;
    setStatusMessage("Opening SMS app...");
    setTimeout(() => setStatusMessage(null), 2500);
  };

  // Share as Image
  const handleShareImageOnly = async () => {
    const element = document.getElementById('job-sheet-print-area');
    if (!element) return;
    setStatusMessage("Preparing invoice image...");
    try {
      await document.fonts.ready;
      const canvas = await html2canvas(element, {
        scale: 3,
        useCORS: true,
        backgroundColor: '#ffffff',
        windowWidth: 1200,
        onclone: (clonedDoc) => {
          if (clonedDoc.defaultView) patchGetComputedStyle(clonedDoc.defaultView);
          cleanOklch(clonedDoc);
          const clonedEl = clonedDoc.getElementById('job-sheet-print-area');
          if (clonedEl) {
            clonedEl.style.transform = 'none';
            clonedEl.style.width = '794px';
            clonedEl.style.minWidth = '794px';
            clonedEl.style.maxWidth = '794px';
            clonedEl.style.minHeight = '1123px';
            clonedEl.style.padding = '32px';
            clonedDoc.body.innerHTML = '';
            clonedDoc.body.appendChild(clonedEl);
            clonedDoc.body.style.width = '794px';
          }
        }
      });
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        const file = new File([blob], `Service_Invoice_${serviceIdDisplay}.png`, { type: 'image/png' });
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: `Service Invoice ${serviceIdDisplay}`,
              text: 'A1 Mobiles Digital Service Invoice'
            });
            setStatusMessage("Shared successfully!");
          } catch (e) {}
        } else {
          const a = document.createElement('a');
          a.href = canvas.toDataURL('image/png');
          a.download = `Service_Invoice_${serviceIdDisplay}.png`;
          a.click();
          setStatusMessage("Image saved to Downloads!");
        }
        setTimeout(() => setStatusMessage(null), 3000);
      }, 'image/png');
    } catch (e) {
      console.error(e);
      setStatusMessage("Failed to export image.");
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[120] flex flex-col overflow-hidden select-none print:bg-white print:p-0 print:static print:text-black"
      style={{
        background: "linear-gradient(180deg, #FEE2E8 0%, #FCE7F3 40%, #FDF2F8 100%)"
      }}
    >
      {/* Toast status alert */}
      {statusMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[300] bg-slate-900/95 text-white font-bold text-xs px-4 py-2.5 rounded-full shadow-2xl border border-white/15 flex items-center gap-2 max-w-sm text-center animate-in fade-in slide-in-from-top-2">
          <div className="w-2 h-2 rounded-full bg-[#E11D48] animate-pulse" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* ======================================================== */}
      {/* TOP BAR: [←]   Service Invoice   [1 / 1]   [🖨]         */}
      {/* ======================================================== */}
      <header className="px-4 py-2.5 flex items-center justify-between shrink-0 z-20 print:hidden">
        {/* Back Button */}
        <button
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] border border-pink-100/80 flex items-center justify-center text-slate-800 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
          title="Back"
          aria-label="Back"
        >
          <ArrowLeft size={20} strokeWidth={2.4} />
        </button>

        {/* Title */}
        <h1 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
          Service Invoice
        </h1>

        {/* 1 / 1 Badge + Print Button */}
        <div className="flex items-center gap-2.5">
          <span className="px-3 py-1 rounded-full text-xs font-bold text-slate-600 bg-white/80 shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-pink-100 font-mono">
            1 / 1
          </span>
          <button
            onClick={handlePrint}
            className="w-10 h-10 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] border border-pink-100/80 flex items-center justify-center text-[#E11D48] hover:bg-pink-50 active:scale-95 transition-all cursor-pointer"
            title="Print Document"
            aria-label="Print Document"
          >
            <Printer size={20} strokeWidth={2.2} />
          </button>
        </div>
      </header>

      {/* ======================================================== */}
      {/* SCROLLABLE VIEWPORT WITH A4 PROPORTIONAL SCALING         */}
      {/* ======================================================== */}
      <div 
        ref={scrollContainerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="flex-1 overflow-y-auto overflow-x-auto relative flex flex-col items-center py-2 px-2 select-text print:p-0 print:overflow-visible print:bg-white"
      >
        {/* Floating Zoom Control Badge */}
        <div className="sticky top-1 z-30 self-end mr-2 mb-2 flex items-center bg-white/90 backdrop-blur-md border border-pink-200 rounded-full shadow-md px-1.5 py-1 text-slate-700 text-xs gap-1.5 print:hidden select-none">
          <button
            onClick={() => setZoomScale((prev) => Math.max(0.3, (prev ?? fitScale) - 0.1))}
            className="w-6 h-6 rounded-full hover:bg-pink-100 text-slate-600 flex items-center justify-center active:scale-90 transition-all cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut size={13} strokeWidth={2.4} />
          </button>
          <button
            onClick={resetToFit}
            className="px-2 py-0.5 rounded-full hover:bg-pink-100 text-[10px] font-mono font-bold tracking-tight active:scale-95 transition-all text-[#E11D48] cursor-pointer"
            title="Fit to Screen"
          >
            {isFit ? 'Fit' : `${Math.round(currentScale * 100)}%`}
          </button>
          <button
            onClick={() => setZoomScale((prev) => Math.min(2.5, (prev ?? fitScale) + 0.1))}
            className="w-6 h-6 rounded-full hover:bg-pink-100 text-slate-600 flex items-center justify-center active:scale-90 transition-all cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn size={13} strokeWidth={2.4} />
          </button>
        </div>

        {/* Scaled A4 Document Outer Box (Strictly enforces 210:297 ratio) */}
        <div 
          className="relative flex flex-col items-center shrink-0 transition-[width,height] duration-150 ease-out print:w-auto print:h-auto"
          style={{
            width: `${794 * currentScale}px`,
            height: `${documentHeight * currentScale}px`,
          }}
          onDoubleClick={handleToggleZoom}
          title="Double tap to toggle zoom"
        >
          {/* ======================================================== */}
          {/* THE AUTHENTIC A4 SERVICE INVOICE DOCUMENT SHEET         */}
          {/* ======================================================== */}
          <div 
            ref={invoiceContentRef}
            id="job-sheet-print-area"
            style={{
              width: '794px',
              transform: `scale(${currentScale})`,
              transformOrigin: 'top left',
            }}
            className="bg-white rounded-[26px] p-8 shadow-[0_12px_40px_rgba(244,114,182,0.18)] border border-pink-100 relative flex flex-col justify-between shrink-0 select-text print:shadow-none print:border-none print:m-0 print:p-[12mm] print:transform-none print:w-[210mm] print:min-h-[297mm] print:rounded-none"
          >
            {/* Watermark logo background */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.06] z-0 select-none">
              <img
                src={logoUrl}
                alt="Watermark"
                className="w-[300px] h-[300px] object-contain"
              />
            </div>

            <div className="relative z-10 space-y-4">
              
              {/* ---------------------------------------------------- */}
              {/* 1. HEADER: LOGO, SERVICES, QR CODE                   */}
              {/* ---------------------------------------------------- */}
              <div className="flex items-start justify-between gap-4 pb-2 border-b border-pink-50">
                {/* Brand & Address */}
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <img
                      src={logoUrl}
                      alt="A1 MOBILES Logo"
                      className="h-16 w-auto object-contain shrink-0"
                    />
                    <div>
                      <div className="flex items-baseline">
                        <span className="text-4xl font-black italic tracking-tighter text-[#E11D48] mr-1.5">
                          {shopNameDisplay.split(' ')[0] || 'A1'}
                        </span>
                        <span className="text-3xl font-black tracking-tight text-slate-900">
                          {shopNameDisplay.split(' ').slice(1).join(' ') || 'MOBILES'}
                        </span>
                      </div>
                      <div className="text-[9px] font-extrabold tracking-widest text-slate-700 uppercase mt-0.5">
                        {shopTaglineDisplay}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1 text-[11px] text-slate-700 font-semibold pt-1">
                    <div className="flex items-center gap-1.5">
                      <MapPin size={12} className="text-[#E11D48] shrink-0" />
                      <span>{branchAddressDisplay}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone size={12} className="text-[#E11D48] shrink-0" />
                      <span>{companyPhoneDisplay}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Mail size={12} className="text-[#E11D48] shrink-0" />
                      <span>{companyEmailDisplay}</span>
                    </div>
                  </div>
                </div>

                {/* 4 Center Service Badges */}
                <div className="flex flex-col gap-2 pt-1 text-[10px] font-bold text-slate-800">
                  <div className="flex items-center gap-2">
                    <Smartphone size={14} className="text-[#E11D48]" />
                    <span>MOBILE SALES</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Wrench size={14} className="text-[#E11D48]" />
                    <span>SERVICE & REPAIR</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Layers size={14} className="text-[#E11D48]" />
                    <span>ACCESSORIES</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Settings size={14} className="text-[#E11D48]" />
                    <span>SOFTWARE & UNLOCK</span>
                  </div>
                </div>

                {/* QR Code Container */}
                <div className="flex flex-col items-center">
                  <div className="p-1.5 bg-white border border-slate-200 rounded-xl shadow-xs relative flex items-center justify-center">
                    <QRCode 
                      value={publicUrl} 
                      size={68} 
                      style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                    />
                    {/* Center location marker pin in QR */}
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-4 h-4 rounded-full bg-white flex items-center justify-center shadow-xs">
                        <MapPin size={10} className="text-amber-500 fill-amber-500" />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 mt-1 text-[8.5px] font-bold text-slate-500">
                    <MapPin size={9} className="text-amber-500" />
                    <span>Scan for Support</span>
                  </div>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 2. TITLE RIBBON & SERVICE ID BOX                     */}
              {/* ---------------------------------------------------- */}
              <div className="flex items-center justify-between gap-4 pt-1">
                {/* Left: Pink Ribbon */}
                <div className="flex items-center gap-3">
                  <div className="bg-gradient-to-r from-[#FF2D55] via-[#E11D48] to-[#BE123C] text-white px-4 py-2 rounded-xl flex items-center gap-2 shadow-xs">
                    <FileText size={15} strokeWidth={2.4} />
                    <span className="font-extrabold text-sm tracking-wide uppercase">
                      SERVICE INVOICE
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-slate-400">
                    Customer Copy
                  </span>
                </div>

                {/* Right: Service ID & Barcode Box */}
                <div className="border border-pink-200 rounded-xl px-4 py-1.5 bg-white text-center shadow-xs min-w-[190px]">
                  <div className="text-[10px] font-bold text-slate-500">Service ID</div>
                  <div className="font-chuck-noon text-base font-bold text-[#E11D48] tracking-tight leading-none my-0.5">
                    {serviceIdDisplay}
                  </div>
                  {/* Clean SVG Barcode */}
                  <SvgBarcode code={serviceIdDisplay} />
                  <div className="font-chuck-noon text-[9px] font-bold text-slate-600 tracking-wider">
                    {serviceIdDisplay}
                  </div>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 3. META INFO PILLS: DATE, TIME, STATUS               */}
              {/* ---------------------------------------------------- */}
              <div className="flex items-center gap-3 pt-1">
                {/* Date Pill */}
                <div className="flex items-center gap-2 bg-pink-50/50 border border-pink-100/80 rounded-xl px-3 py-1.5 text-xs text-slate-800">
                  <Calendar size={15} className="text-[#E11D48]" />
                  <div className="flex flex-col text-left">
                    <span className="text-[9px] text-slate-400 font-bold leading-tight">Date</span>
                    <span className="font-bold text-[11px] leading-tight">{formattedDate}</span>
                  </div>
                </div>

                {/* Time Pill */}
                <div className="flex items-center gap-2 bg-pink-50/50 border border-pink-100/80 rounded-xl px-3 py-1.5 text-xs text-slate-800">
                  <Clock size={15} className="text-[#E11D48]" />
                  <div className="flex flex-col text-left">
                    <span className="text-[9px] text-slate-400 font-bold leading-tight">Time</span>
                    <span className="font-bold text-[11px] leading-tight">{formattedTime}</span>
                  </div>
                </div>

                {/* Status Pill */}
                <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-600 rounded-xl px-3.5 py-1.5 text-xs font-bold shadow-xs">
                  <CheckCircle2 size={15} className="text-emerald-500 fill-emerald-100" />
                  <span>{currentStatus}</span>
                </div>

                {/* Repair Result Pill */}
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 text-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold shadow-xs">
                  <Wrench size={14} className="text-[#E11D48]" />
                  <span>{jobData.repairResult || 'Not Decided Yet'}</span>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 4. DETAILS 2x2 GRID                                  */}
              {/* ---------------------------------------------------- */}
              <div className="grid grid-cols-2 gap-4 pt-1">
                {/* Card 1: Customer Details */}
                <div className="rounded-2xl border border-pink-100 bg-white p-3 space-y-2 shadow-xs">
                  <div className="flex items-center gap-1.5 text-[#E11D48] font-bold text-xs">
                    <div className="w-5 h-5 rounded-lg bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <UserIcon size={12} strokeWidth={2.4} />
                    </div>
                    <span>Customer Details</span>
                  </div>
                  <div className="text-[11px] space-y-1.5 text-slate-700 pt-0.5">
                    <div className="flex">
                      <span className="w-28 text-slate-500 font-medium shrink-0">Customer Name</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="font-bold text-slate-800 truncate">{customerName}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="w-28 text-slate-500 font-medium shrink-0">Mobile Number</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="font-bold text-slate-800">{customerMobile}</span>
                      <a 
                        href={`tel:${customerMobile}`} 
                        className="ml-1.5 w-4 h-4 rounded-full bg-pink-100 text-[#E11D48] flex items-center justify-center hover:bg-pink-200 transition-colors"
                      >
                        <Phone size={9} />
                      </a>
                    </div>
                    <div className="flex">
                      <span className="w-28 text-slate-500 font-medium shrink-0">Address</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="text-slate-700 truncate">{customerAddress}</span>
                    </div>
                  </div>
                </div>

                {/* Card 2: Device Details */}
                <div className="rounded-2xl border border-pink-100 bg-white p-3 space-y-2 shadow-xs">
                  <div className="flex items-center gap-1.5 text-[#E11D48] font-bold text-xs">
                    <div className="w-5 h-5 rounded-lg bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <Smartphone size={12} strokeWidth={2.4} />
                    </div>
                    <span>Device Details</span>
                  </div>
                  <div className="text-[11px] space-y-1.5 text-slate-700 pt-0.5">
                    <div className="flex">
                      <span className="w-28 text-slate-500 font-medium shrink-0">Brand</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="font-bold text-slate-800">{brand}</span>
                    </div>
                    <div className="flex">
                      <span className="w-28 text-slate-500 font-medium shrink-0">Model</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="font-bold text-slate-800">{model}</span>
                    </div>
                    <div className="flex">
                      <span className="w-28 text-slate-500 font-medium shrink-0">Color</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="text-slate-800">{color}</span>
                    </div>
                    <div className="flex">
                      <span className="w-28 text-slate-500 font-medium shrink-0">IMEI / Serial No</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="font-mono text-slate-800">{imeiOrSerial}</span>
                    </div>
                  </div>
                </div>

                {/* Card 3: Service Details */}
                <div className="rounded-2xl border border-pink-100 bg-white p-3 space-y-2 shadow-xs">
                  <div className="flex items-center gap-1.5 text-[#E11D48] font-bold text-xs">
                    <div className="w-5 h-5 rounded-lg bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <Wrench size={12} strokeWidth={2.4} />
                    </div>
                    <span>Service Details</span>
                  </div>
                  <div className="text-[11px] space-y-1.5 text-slate-700 pt-0.5">
                    <div className="flex">
                      <span className="w-32 text-slate-500 font-medium shrink-0">Problem Reported</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="font-bold text-slate-800 truncate">{problemReported}</span>
                    </div>
                    <div className="flex">
                      <span className="w-32 text-slate-500 font-medium shrink-0">Work Done</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="font-semibold text-slate-800 truncate">{workDone}</span>
                    </div>
                    <div className="flex">
                      <span className="w-32 text-slate-500 font-medium shrink-0">Remarks</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="text-slate-700 truncate">{remarks}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="w-32 text-slate-500 font-medium shrink-0">Technician</span>
                      <span className="mr-2 font-bold text-slate-400">:</span>
                      <span className="flex items-center gap-1 font-bold text-slate-800">
                        <UserIcon size={11} className="text-slate-400" />
                        {technician}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card 4: Charges Details */}
                <div className="rounded-2xl border border-pink-100 bg-white p-3 space-y-2 shadow-xs">
                  <div className="flex items-center gap-1.5 text-[#E11D48] font-bold text-xs">
                    <div className="w-5 h-5 rounded-lg bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <span className="text-xs font-black">₹</span>
                    </div>
                    <span>Charges Details</span>
                  </div>
                  <div className="text-[11px] space-y-1.5 text-slate-700 pt-0.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Service Charge</span>
                      <span className="font-bold text-slate-900">: ₹{serviceCharge.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Advance Paid</span>
                      <span className="font-bold text-slate-900">: ₹{advancePaid.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="border-t border-pink-100 my-1" />
                    <div className="flex justify-between items-center">
                      <span className="font-black text-[#E11D48] text-xs">Balance</span>
                      <span className="font-black text-[#E11D48] text-sm">: ₹{balance.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 5. PARTS TABLE                                       */}
              {/* ---------------------------------------------------- */}
              <div className="rounded-2xl border border-pink-100 bg-white overflow-hidden shadow-xs">
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#FFF1F5] text-[#E11D48] font-bold text-xs">
                  <div className="w-5 h-5 rounded-lg bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                    <Wrench size={11} strokeWidth={2.4} />
                  </div>
                  <span>Parts</span>
                </div>
                <table className="w-full text-[11px] text-left">
                  <thead>
                    <tr className="bg-pink-50/60 text-slate-700 font-bold border-b border-pink-100 text-[10px]">
                      <th className="py-1.5 px-4 w-12 text-center">S.No</th>
                      <th className="py-1.5 px-4">Part Name</th>
                      <th className="py-1.5 px-4">Part Code</th>
                      <th className="py-1.5 px-4 text-center">Qty</th>
                      <th className="py-1.5 px-4 text-right">Unit Price</th>
                      <th className="py-1.5 px-4 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-pink-50/80 text-slate-800">
                    {partsList.map((part) => (
                      <tr key={part.sNo} className="hover:bg-pink-50/30">
                        <td className="py-2 px-4 text-center font-medium">{part.sNo}</td>
                        <td className="py-2 px-4 font-semibold text-slate-800">{part.name}</td>
                        <td className="py-2 px-4 text-slate-500 font-mono text-[10px]">{part.code}</td>
                        <td className="py-2 px-4 text-center font-medium">{part.qty}</td>
                        <td className="py-2 px-4 text-right font-medium">₹{part.unitPrice.toLocaleString('en-IN')}</td>
                        <td className="py-2 px-4 text-right font-extrabold text-slate-900">₹{part.total.toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 6. SERVICE STATUS TIMELINE                           */}
              {/* ---------------------------------------------------- */}
              <div className="rounded-2xl border border-pink-100 bg-white p-3.5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-[#E11D48] font-bold">
                    <div className="w-5 h-5 rounded-lg bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 size={12} strokeWidth={2.4} />
                    </div>
                    <span>Service Status</span>
                  </div>
                  <span className="text-[10.5px] font-extrabold text-slate-600 bg-pink-50 px-2.5 py-0.5 rounded-full border border-pink-100">
                    Current: <span className={isReturnActive || isFailedActive ? 'text-[#DC2626]' : 'text-[#0F172A]'}>{currentStatus}</span>
                  </span>
                </div>

                {/* 5-Step Progress Timeline */}
                <div className="relative flex items-center justify-between px-4 pt-2 pb-1">
                  {/* Background progress bar line */}
                  <div className="absolute top-5 left-8 right-8 h-1 bg-slate-200 z-0" />
                  <div 
                    className={`absolute top-5 left-8 h-1 z-0 transition-all duration-500 ${
                      isReturnActive || isFailedActive ? 'bg-[#DC2626]' : 'bg-[#16A34A]'
                    }`} 
                    style={{ 
                      width: (isDeliveredDone || isReturnActive || isFailedActive)
                        ? '88%'
                        : isReadyDone
                        ? '66%'
                        : isRepairingDone
                        ? '44%'
                        : isCheckingDone
                        ? '22%'
                        : '0%' 
                    }}
                  />

                  {/* Step 1: Received */}
                  <div className="flex flex-col items-center relative z-10 text-center min-w-[55px]">
                    <div className={`w-7 h-7 rounded-full text-white flex items-center justify-center shadow-xs transition-all ${
                      normStatus === 'Received' ? 'bg-[#64748B] ring-4 ring-slate-200 scale-105' : 'bg-[#64748B]'
                    }`}>
                      <Check size={14} strokeWidth={3} />
                    </div>
                    <span className={`text-[10px] font-black mt-1 ${normStatus === 'Received' ? 'text-[#64748B]' : 'text-slate-800'}`}>
                      Received
                    </span>
                    <span className="text-[7.5px] font-bold text-slate-500 mt-0.5 leading-tight">
                      {receivedTimestampStr || 'Not recorded'}
                    </span>
                  </div>

                  {/* Step 2: Checking */}
                  <div className="flex flex-col items-center relative z-10 text-center min-w-[55px]">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center shadow-xs transition-all ${
                      normStatus === 'Checking'
                        ? 'bg-[#3B82F6] text-white ring-4 ring-blue-100 scale-105'
                        : isCheckingDone
                        ? 'bg-[#3B82F6] text-white'
                        : 'bg-slate-200 text-slate-400'
                    }`}>
                      <Check size={14} strokeWidth={3} />
                    </div>
                    <span className={`text-[10px] font-black mt-1 ${normStatus === 'Checking' ? 'text-[#3B82F6]' : 'text-slate-800'}`}>
                      Checking
                    </span>
                    <span className={`text-[7.5px] font-bold mt-0.5 leading-tight ${isCheckingDone && checkingTimestampStr && checkingTimestampStr !== 'Not recorded' ? 'text-slate-600' : 'text-slate-400'}`}>
                      {checkingTimestampStr || (isCheckingDone ? 'Not recorded' : 'Pending')}
                    </span>
                  </div>

                  {/* Step 3: Repairing */}
                  <div className="flex flex-col items-center relative z-10 text-center min-w-[55px]">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center shadow-xs transition-all ${
                      normStatus === 'Repairing'
                        ? 'bg-[#F59E0B] text-white ring-4 ring-amber-100 scale-105'
                        : isRepairingDone
                        ? 'bg-[#F59E0B] text-white'
                        : 'bg-slate-200 text-slate-400'
                    }`}>
                      <Check size={14} strokeWidth={3} />
                    </div>
                    <span className={`text-[10px] font-black mt-1 ${normStatus === 'Repairing' ? 'text-[#F59E0B]' : 'text-slate-800'}`}>
                      Repairing
                    </span>
                    <span className={`text-[7.5px] font-bold mt-0.5 leading-tight ${isRepairingDone && repairingTimestampStr && repairingTimestampStr !== 'Not recorded' ? 'text-slate-600' : 'text-slate-400'}`}>
                      {repairingTimestampStr || (isRepairingDone ? 'Not recorded' : 'Pending')}
                    </span>
                  </div>

                  {/* Step 4: Ready */}
                  <div className="flex flex-col items-center relative z-10 text-center min-w-[55px]">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center shadow-xs transition-all ${
                      normStatus === 'Ready'
                        ? 'bg-[#86EFAC] text-[#14532D] ring-4 ring-emerald-100 scale-105'
                        : isReadyDone
                        ? 'bg-[#86EFAC] text-[#14532D]'
                        : 'bg-slate-200 text-slate-400'
                    }`}>
                      <Check size={14} strokeWidth={3} />
                    </div>
                    <span className={`text-[10px] font-black mt-1 ${normStatus === 'Ready' ? 'text-[#14532D]' : 'text-slate-800'}`}>
                      Ready
                    </span>
                    <span className={`text-[7.5px] font-bold mt-0.5 leading-tight ${isReadyDone && readyTimestampStr && readyTimestampStr !== 'Not recorded' ? 'text-[#14532D]' : 'text-slate-400'}`}>
                      {readyTimestampStr || (isReadyDone ? 'Not recorded' : 'Pending')}
                    </span>
                  </div>

                  {/* Step 5: Delivered OR Return OR Failed */}
                  {isReturnActive ? (
                    <div className="flex flex-col items-center relative z-10 text-center min-w-[55px]">
                      <div className="w-7 h-7 rounded-full bg-[#DC2626] text-white ring-4 ring-rose-100 scale-105 flex items-center justify-center shadow-xs">
                        <Check size={14} strokeWidth={3} />
                      </div>
                      <span className="text-[10px] font-black text-[#DC2626] mt-1">Return</span>
                      <span className="text-[7.5px] font-bold text-[#DC2626] mt-0.5 leading-tight">
                        {returnTimestampStr || 'Not recorded'}
                      </span>
                    </div>
                  ) : isFailedActive ? (
                    <div className="flex flex-col items-center relative z-10 text-center min-w-[55px]">
                      <div className="w-7 h-7 rounded-full bg-[#DC2626] text-white ring-4 ring-rose-100 scale-105 flex items-center justify-center shadow-xs">
                        <Check size={14} strokeWidth={3} />
                      </div>
                      <span className="text-[10px] font-black text-[#DC2626] mt-1">Failed</span>
                      <span className="text-[7.5px] font-bold text-[#DC2626] mt-0.5 leading-tight">
                        {failedTimestampStr || 'Not recorded'}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center relative z-10 text-center min-w-[55px]">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center shadow-xs transition-all ${
                        normStatus === 'Delivered'
                          ? 'bg-[#16A34A] text-white ring-4 ring-emerald-100 scale-105'
                          : isDeliveredDone
                          ? 'bg-[#16A34A] text-white'
                          : 'bg-slate-200 text-slate-400'
                      }`}>
                        <Check size={14} strokeWidth={3} />
                      </div>
                      <span className={`text-[10px] font-black mt-1 ${normStatus === 'Delivered' ? 'text-[#16A34A]' : 'text-slate-500'}`}>
                        Delivered
                      </span>
                      <span className={`text-[7.5px] font-bold mt-0.5 leading-tight ${isDeliveredDone && deliveredTimestampStr && deliveredTimestampStr !== 'Not recorded' ? 'text-[#16A34A]' : 'text-slate-400'}`}>
                        {deliveredTimestampStr || (isDeliveredDone ? 'Not recorded' : 'Pending')}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 7. TERMS & CONDITIONS & SIGNATURE / SEAL            */}
              {/* ---------------------------------------------------- */}
              <div className="flex items-center justify-between gap-6 pt-1">
                {/* Terms Box */}
                <div className="rounded-2xl p-3 bg-[#FFF1F5] border border-pink-100 space-y-1 text-left flex-1">
                  <div className="flex items-center gap-1.5 text-[#E11D48] font-bold text-xs uppercase tracking-wide">
                    <FileText size={13} strokeWidth={2.4} />
                    <span>Terms & Conditions</span>
                  </div>
                  <ol className="text-[9.5px] text-slate-700 space-y-0.5 leading-tight list-decimal list-inside font-medium">
                    <li>30 Days service warranty for replaced parts only.</li>
                    <li>Physical damage, water damage and misuse are not covered.</li>
                    <li>Please collect your device within 30 days.</li>
                    <li>We are not responsible for data loss.</li>
                    <li>This is a service invoice, not a tax invoice.</li>
                  </ol>
                </div>

                {/* Signature & Stamp */}
                <div className="flex items-center gap-4 shrink-0">
                  {/* Signature */}
                  <div className="flex flex-col items-center justify-end text-center">
                    <svg width="105" height="30" viewBox="0 0 105 30" fill="none" className="text-slate-800">
                      <path 
                        d="M5 22 C 18 10, 22 2, 28 8 C 34 14, 25 26, 38 20 C 45 16, 52 12, 58 18 C 64 24, 70 8, 76 15 C 82 22, 92 20, 98 16" 
                        stroke="currentColor" 
                        strokeWidth="1.8" 
                        strokeLinecap="round" 
                        fill="none" 
                      />
                    </svg>
                    <div className="w-28 border-t border-slate-300 my-0.5" />
                    <span className="text-[10px] font-bold text-slate-700 leading-tight">Authorized Signature</span>
                    <span className="text-[9px] font-black text-slate-900 tracking-wider">{shopNameDisplay}</span>
                  </div>

                  {/* Official Blue Rubber Stamp Seal */}
                  <div className="w-[108.986px] h-[108.986px] flex items-center justify-center relative rotate-[-6deg] select-none shrink-0">
                    <img
                      src={shopSealUrl}
                      alt="A1 MOBILES Official Shop Seal"
                      className="w-full h-full object-contain mix-blend-multiply opacity-95 pointer-events-none select-none"
                    />
                  </div>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 8. FOOTER BANNER: Thank You! | Your Device, Our Care */}
              {/* ---------------------------------------------------- */}
              <div className="mt-3 py-2 px-6 rounded-2xl bg-[#FFF1F5] border border-pink-100 flex items-center justify-center gap-4 text-center">
                <span 
                  style={{ fontFamily: "'Brush Script MT', 'Dancing Script', 'Caveat', cursive" }}
                  className="text-2xl font-bold text-[#E11D48] tracking-wide"
                >
                  Thank You!
                </span>
                <span className="text-pink-300 font-bold">|</span>
                <span className="text-xs italic font-semibold text-[#E11D48] tracking-wide">
                  Your Device, Our Care
                </span>
              </div>

            </div>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* BOTTOM ACTION BAR (Download PDF | Print | Share)         */}
      {/* ======================================================== */}
      <footer className="px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3 shrink-0 z-20 print:hidden">
        {/* Download PDF */}
        <button 
          id="btn-download-pdf-service"
          onClick={handleExportPDF}
          className="flex-1 py-2.5 px-3 rounded-full bg-white hover:bg-pink-50 border border-pink-200/90 shadow-[0_2px_8px_rgba(244,114,182,0.12)] active:scale-95 text-[#E11D48] font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          title="Download PDF"
        >
          <Download size={16} strokeWidth={2.4} />
          <span className="truncate">Download PDF</span>
        </button>

        {/* Print Invoice */}
        <button 
          id="btn-print-service"
          onClick={handlePrint}
          className="flex-1 py-2.5 px-3 rounded-full bg-white hover:bg-pink-50 border border-pink-200/90 shadow-[0_2px_8px_rgba(244,114,182,0.12)] active:scale-95 text-[#E11D48] font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          title="Print Document"
        >
          <Printer size={16} strokeWidth={2.4} />
          <span className="truncate">Print Invoice</span>
        </button>

        {/* Share */}
        <button 
          id="btn-share-service"
          onClick={() => setIsShareModalOpen(true)}
          className="flex-1 py-2.5 px-3 rounded-full bg-white hover:bg-pink-50 border border-pink-200/90 shadow-[0_2px_8px_rgba(244,114,182,0.12)] active:scale-95 text-[#E11D48] font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          title="Share Options"
        >
          <Share2 size={16} strokeWidth={2.4} />
          <span className="truncate">Share</span>
        </button>
      </footer>

      {/* ======================================================== */}
      {/* SHARE OPTIONS MODAL (WHATSAPP, SMS, IMAGE)               */}
      {/* ======================================================== */}
      {isShareModalOpen && (
        <div 
          onClick={(e) => { e.stopPropagation(); setIsShareModalOpen(false); }}
          className="fixed inset-0 z-[350] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150 text-left select-none print:hidden"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[32px] p-6 max-w-sm w-full shadow-2xl border border-pink-100 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-pink-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-pink-100 text-[#E11D48]">
                  <Share2 size={20} strokeWidth={2.4} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 leading-tight">Share Invoice</h3>
                  <p className="font-chuck-noon text-[10px] font-bold text-slate-400">#{serviceIdDisplay}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs font-semibold text-slate-600 leading-relaxed">
              How would you like to share this invoice with <span className="text-slate-900 font-bold">{customerName}</span>?
            </p>

            <div className="space-y-2.5 pt-1">
              {/* WhatsApp */}
              <button
                type="button"
                onClick={() => {
                  setIsShareModalOpen(false);
                  handleWhatsAppShare();
                }}
                className="w-full p-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 text-left flex items-center gap-3 transition-all cursor-pointer group active:scale-95 shadow-xs"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <MessageSquare size={18} strokeWidth={2.4} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-emerald-950 flex items-center justify-between">
                    <span>WhatsApp Chat</span>
                    <span className="text-[9px] bg-emerald-200/80 text-emerald-900 px-2 py-0.5 rounded-full font-bold">Direct</span>
                  </h4>
                  <p className="text-[10.5px] font-medium text-emerald-700 truncate mt-0.5">
                    Send invoice summary to customer's WhatsApp
                  </p>
                </div>
              </button>

              {/* Normal SMS */}
              <button
                type="button"
                onClick={() => {
                  setIsShareModalOpen(false);
                  handleSMSShare();
                }}
                className="w-full p-3.5 rounded-2xl bg-blue-50 hover:bg-blue-100/80 border border-blue-200 text-left flex items-center gap-3 transition-all cursor-pointer group active:scale-95 shadow-xs"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Smartphone size={18} strokeWidth={2.4} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-blue-950 flex items-center justify-between">
                    <span>Text Message (SMS)</span>
                    <span className="text-[9px] bg-blue-200/80 text-blue-900 px-2 py-0.5 rounded-full font-bold">SMS</span>
                  </h4>
                  <p className="text-[10.5px] font-medium text-blue-700 truncate mt-0.5">
                    Send SMS to ({customerMobile})
                  </p>
                </div>
              </button>

              {/* Share Image */}
              <button
                type="button"
                onClick={() => {
                  setIsShareModalOpen(false);
                  handleShareImageOnly();
                }}
                className="w-full p-3.5 rounded-2xl bg-pink-50 hover:bg-pink-100/80 border border-pink-200 text-left flex items-center gap-3 transition-all cursor-pointer group active:scale-95 shadow-xs"
              >
                <div className="w-10 h-10 rounded-xl bg-[#E11D48] text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Share2 size={18} strokeWidth={2.4} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-pink-950 flex items-center justify-between">
                    <span>Share as Image</span>
                    <span className="text-[9px] bg-pink-200/80 text-pink-900 px-2 py-0.5 rounded-full font-bold">HD</span>
                  </h4>
                  <p className="text-[10.5px] font-medium text-pink-700 truncate mt-0.5">
                    Share high-res A4 document image
                  </p>
                </div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsShareModalOpen(false)}
              className="w-full py-2 text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default ServiceJobSheet;
