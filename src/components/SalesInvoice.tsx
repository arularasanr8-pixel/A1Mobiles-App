import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Printer, 
  Share2, 
  X, 
  Phone, 
  Mail, 
  MapPin, 
  User as UserIcon,
  CreditCard,
  Smartphone,
  Calendar,
  Clock,
  Store,
  CheckCircle2,
  RotateCcw,
  FileText,
  MessageSquare,
  ArrowLeft,
  Download,
  ZoomIn,
  ZoomOut,
  ShoppingCart,
  Wrench,
  Layers,
  Settings,
  Bookmark,
  ShieldCheck
} from 'lucide-react';
import { motion } from 'motion/react';
import QRCode from 'react-qr-code';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { cleanOklch, patchGetComputedStyle } from '../lib/colorSanitizer';
import { WarrantyCard } from './WarrantyCard';
import { useRealtimeData, normalizeCanonicalBranch } from '../context/RealtimeDataContext';

const logoUrl = '/logo.png';
const shopSealUrl = '/assets/aistudio/A1_Mobiles_Blue_Rubber_Stamp_Seal_d2f2ad02.png';

interface Transaction {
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
  status?: string;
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
  issue?: string;
  serviceType?: string;
  priority?: string;
  advance?: number;
  remarks?: string;
  accessoriesReceived?: string[];
  physicalCondition?: Record<string, 'Good' | 'Cracked' | 'Not Working' | 'Damaged'>;
  customerEmail?: string;
  expectedDelivery?: string;
  txnId?: string;
  productId?: string;
  serviceJobId?: string;
  warranty?: string;
  salesType?: string;
  amountPaid?: number;
  balance?: number;
  items?: any[];
}

interface SalesInvoiceProps {
  invoiceData: Transaction | null;
  onClose: () => void;
  isPublicView?: boolean;
  onOpenReturnModal?: (txn: Transaction) => void;
}

// Clean Vector Barcode Generator matching reference image
const SvgBarcode: React.FC<{ code: string }> = ({ code }) => {
  const barPatterns = useMemo(() => {
    const bars: boolean[] = [];
    const safeCode = code || 'SAL261183';
    bars.push(true, false, true);
    for (let i = 0; i < safeCode.length; i++) {
      const charCode = safeCode.charCodeAt(i);
      for (let bit = 0; bit < 7; bit++) {
        bars.push(((charCode >> bit) & 1) === 1);
      }
      bars.push(false);
    }
    bars.push(true, false, true, true);
    return bars;
  }, [code]);

  return (
    <svg 
      viewBox={`0 0 ${barPatterns.length * 2} 42`} 
      className="w-full max-w-[195px] h-8 mx-auto"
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
            fill="#0F172A" 
          />
        ) : null
      ))}
    </svg>
  );
};

// Infer clean Item Name from item category/model when explicit itemName is not stored
const resolveItemTypeName = (item: any, matchedProduct: any, fallbackCategory?: string): string => {
  if (item?.itemName && String(item.itemName).trim()) return String(item.itemName).trim();
  if (item?.subCategory && String(item.subCategory).trim()) return String(item.subCategory).trim();
  if (matchedProduct?.subCategory && String(matchedProduct.subCategory).trim()) {
    return String(matchedProduct.subCategory).trim();
  }

  const rawModel = String(item?.model || item?.name || matchedProduct?.name || '').toLowerCase();
  if (rawModel.includes('tempered') || rawModel.includes('glass')) return 'Tempered Glass';
  if (rawModel.includes('back cover') || rawModel.includes('pouch') || rawModel.includes('case') || rawModel.includes('cover')) return 'Back Cover';
  if (rawModel.includes('charger') || rawModel.includes('adapter')) return 'Charger';
  if (rawModel.includes('cable') || rawModel.includes('type-c') || rawModel.includes('usb')) return 'Data Cable';
  if (rawModel.includes('earphone') || rawModel.includes('airpod') || rawModel.includes('buds') || rawModel.includes('neckband') || rawModel.includes('headphone')) return 'Audio / Earphones';
  if (rawModel.includes('power bank') || rawModel.includes('powerbank')) return 'Power Bank';
  if (rawModel.includes('watch') || rawModel.includes('smartwatch')) return 'Smart Watch';
  if (rawModel.includes('battery')) return 'Battery';
  if (rawModel.includes('memory') || rawModel.includes('pendrive') || rawModel.includes('sd card')) return 'Storage';

  const cat = String(item?.category || matchedProduct?.category || fallbackCategory || 'Sales');
  if (cat.toLowerCase() === 'accessories' || cat.toLowerCase() === 'accessory') {
    return 'Accessory';
  }
  return 'Mobile Phone';
};

export const SalesInvoice: React.FC<SalesInvoiceProps> = ({ 
  invoiceData, 
  onClose, 
  isPublicView = false, 
  onOpenReturnModal 
}) => {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Responsive Scaling & Zoom State matching Service Invoice Preview
  const [zoomScale, setZoomScale] = useState<number | null>(null);
  const [fitScale, setFitScale] = useState<number>(0.44);
  const [documentHeight, setDocumentHeight] = useState<number>(1123);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const invoiceContentRef = useRef<HTMLDivElement>(null);

  // Touch gesture tracking for pinch-to-zoom
  const touchStartDistRef = useRef<number>(0);
  const touchStartScaleRef = useRef<number>(1);

  useEffect(() => {
    const updateFitScale = () => {
      if (scrollContainerRef.current) {
        const containerW = scrollContainerRef.current.clientWidth;
        const availableW = Math.max(280, containerW - 20);
        const computed = Math.min(availableW / 794, 1.0);
        setFitScale(computed);
      }
    };

    updateFitScale();
    window.addEventListener('resize', updateFitScale);
    return () => window.removeEventListener('resize', updateFitScale);
  }, []);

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
  }, [invoiceData]);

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

  const { shopDetails, branches, customers, products } = useRealtimeData();

  if (!invoiceData) return null;

  // Format live business & branch details from Firestore
  const normBranch = normalizeCanonicalBranch(invoiceData.branch);
  const matchedBranch = branches.find((b) => b.id === (normBranch === 'branch_2' ? 'branch_2' : 'main_branch'));

  const branchAddress =
    matchedBranch?.address ||
    shopDetails.shopAddress ||
    (normBranch === 'branch_2'
      ? 'No.25, Vaniyavalagam, Valavanur – 605108'
      : 'Pondy Main Road, Near Medplus, Koliyanur – 605103');

  const rawBranchPhone = matchedBranch?.phone || shopDetails.shopPhone || (normBranch === 'branch_2' ? '8015204512' : '7305129512');
  const companyPhone = rawBranchPhone.startsWith('+') ? rawBranchPhone : `+91 ${rawBranchPhone}`;
  const companyEmail = shopDetails.shopEmail || 'a1mobiles2023@gmail.com';
  const shopNameDisplay = shopDetails.shopName || 'A1 MOBILES';
  const shopTaglineDisplay = (shopDetails.tagline || 'SALES • SERVICE • ACCESSORIES').replace(/\|/g, '•');

  // Resolve live customer record for address fallback if needed
  const matchedCustomer = customers.find(
    (c) =>
      (invoiceData.customerId && c.id === invoiceData.customerId) ||
      (invoiceData.customerMobile && c.mobile && c.mobile.replace(/\D/g, '') === invoiceData.customerMobile.replace(/\D/g, ''))
  );

  const invoiceIdDisplay = invoiceData.invoiceNo || invoiceData.id || 'SAL261183';
  const customerName = invoiceData.customerName?.trim() || matchedCustomer?.name || 'Walk-in Customer';
  const customerMobile = invoiceData.customerMobile?.trim() || matchedCustomer?.mobile || '-';
  const rawAddress =
    (invoiceData.customerAddress && invoiceData.customerAddress.trim() !== '-' ? invoiceData.customerAddress.trim() : '') ||
    matchedCustomer?.address ||
    matchedCustomer?.location ||
    '';
  const customerAddress =
    rawAddress ||
    (normBranch === 'branch_2' ? 'Valavanur, Villupuram – 605108' : 'Koliyanur, Villupuram – 605103');

  const staffDisplay = (invoiceData.staffName || invoiceData.createdByName || 'Staff').replace(/\s*\(.*?\)\s*/g, '').trim() || 'Staff';
  const paymentModeDisplay = invoiceData.paymentMode || 'Cash';
  const salesTypeDisplay = invoiceData.salesType || 'Retail';

  // Normalize dynamic itemized products from the selected sale
  const itemsList =
    invoiceData.items && invoiceData.items.length > 0
      ? invoiceData.items.map((item, idx) => {
          const matchedProd = products.find(
            (p) =>
              (item.productId && p.id === item.productId) ||
              (item.model && p.name && p.name.toLowerCase() === String(item.model).toLowerCase())
          );
          const qty = Math.max(1, Number(item.quantity || 1));
          const unitPrice = Number(
            item.originalPrice !== undefined && item.originalPrice !== null
              ? item.originalPrice
              : item.unitPrice !== undefined
              ? item.unitPrice
              : item.price
              ? Number(item.price) / qty
              : 0
          );
          const disc = Number(item.discount || 0);
          const gstPct = Number(item.gstPercent !== undefined ? item.gstPercent : invoiceData.gstPercent || 0);
          const lineSubtotal = unitPrice * qty;

          let brandName = item.brand || matchedProd?.brand || invoiceData.brand || '';
          let modelSpec = String(item.model || item.name || matchedProd?.name || 'Mobile Phone').replace(/\s*\(x\d+\)$/i, '').trim();

          if (!brandName || brandName.toLowerCase() === 'generic') {
            const firstWord = modelSpec.split(' ')[0];
            if (firstWord && ['realme', 'vivo', 'oppo', 'samsung', 'apple', 'iphone', 'xiaomi', 'redmi', 'poco', 'oneplus', 'iqoo', 'motorola', 'moto', 'nokia', 'infinix', 'tecno', 'nothing', 'google', 'pixel', 'boat', 'anker', 'portronics'].includes(firstWord.toLowerCase())) {
              brandName = firstWord;
            } else {
              brandName = brandName && brandName.toLowerCase() !== 'generic' ? brandName : 'A1';
            }
          }

          return {
            sNo: idx + 1,
            productId: item.productId || (item.category === 'Accessories' ? 'ACC15' : 'MOB01'),
            itemName: resolveItemTypeName(item, matchedProd, invoiceData.category),
            brand: brandName,
            model: modelSpec,
            category: item.category || invoiceData.category || 'Sales',
            originalPrice: unitPrice,
            quantity: qty,
            discount: disc,
            gstPercent: gstPct,
            lineTotal: lineSubtotal,
            price: Number(item.price || Math.max(0, lineSubtotal - disc)),
            imei: item.imei || invoiceData.imei || ''
          };
        })
      : [
          (() => {
            const matchedProd = products.find(
              (p) =>
                (invoiceData.productId && p.id === invoiceData.productId) ||
                (invoiceData.model && p.name && p.name.toLowerCase() === String(invoiceData.model).replace(/\s*\(x\d+\)$/i, '').trim().toLowerCase())
            );
            const qty = Math.max(1, Number(invoiceData.quantity || 1));
            const disc = Number(invoiceData.discount || 0);
            const gstPct = Number(invoiceData.gstPercent || 0);
            const unitPrice = Number(
              invoiceData.originalPrice !== undefined && invoiceData.originalPrice !== null
                ? Number(invoiceData.originalPrice) / (invoiceData.items ? 1 : qty)
                : invoiceData.price
                ? (Number(invoiceData.price) + disc) / qty
                : 0
            );
            const lineSubtotal = unitPrice * qty;
            const cleanModel = String(invoiceData.model || 'Mobile Device').replace(/\s*\(x\d+\)$/i, '').trim();
            let brandName = invoiceData.brand || matchedProd?.brand || '';
            if (!brandName || brandName.toLowerCase() === 'generic') {
              const firstWord = cleanModel.split(' ')[0];
              if (firstWord && ['realme', 'vivo', 'oppo', 'samsung', 'apple', 'iphone', 'xiaomi', 'redmi', 'poco', 'oneplus', 'iqoo', 'motorola', 'moto', 'nokia', 'infinix', 'tecno', 'nothing', 'google', 'pixel', 'boat', 'anker', 'portronics'].includes(firstWord.toLowerCase())) {
                brandName = firstWord;
              } else {
                brandName = 'A1';
              }
            }

            return {
              sNo: 1,
              productId: invoiceData.productId || (invoiceData.category === 'Accessories' ? 'ACC15' : 'MOB01'),
              itemName: resolveItemTypeName(invoiceData, matchedProd, invoiceData.category),
              brand: brandName,
              model: cleanModel,
              category: invoiceData.category || 'Sales',
              originalPrice: unitPrice,
              quantity: qty,
              discount: disc,
              gstPercent: gstPct,
              lineTotal: lineSubtotal,
              price: Number(invoiceData.price || Math.max(0, lineSubtotal - disc)),
              imei: invoiceData.imei || invoiceData.imei2 || ''
            };
          })()
        ];

  const totalQty = itemsList.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = Math.round(itemsList.reduce((sum, item) => sum + item.originalPrice * item.quantity, 0));
  const discountAmount = Math.round(
    invoiceData.discount !== undefined
      ? Number(invoiceData.discount)
      : itemsList.reduce((sum, item) => sum + (item.discount || 0), 0)
  );

  // Existing GST calculation logic
  const gstPercent = Number(
    invoiceData.gstPercent !== undefined ? invoiceData.gstPercent : itemsList[0]?.gstPercent ?? 0
  );
  const totalTaxAmount = Math.round(
    itemsList.reduce((sum, item) => {
      const discounted = Math.max(0, item.originalPrice * item.quantity - (item.discount || 0));
      const itemGst = Number(item.gstPercent !== undefined ? item.gstPercent : gstPercent);
      return sum + discounted * (itemGst / 100);
    }, 0)
  );

  const computedTotal = Math.max(0, subtotal - discountAmount + totalTaxAmount);
  const grandTotal = Math.round(Number(invoiceData.price || computedTotal));

  const amountPaid = Math.round(
    invoiceData.amountPaid !== undefined ? Number(invoiceData.amountPaid) : grandTotal
  );
  const balanceDue = Math.max(
    0,
    invoiceData.balance !== undefined ? Number(invoiceData.balance) : grandTotal - amountPaid
  );

  // Payment status badge
  const rawStatus = String((invoiceData as any).returnStatus || invoiceData.status || '').toLowerCase();
  const isExchanged = rawStatus.includes('exchange');
  const isPartiallyReturned = rawStatus.includes('partial');
  const isReturned = rawStatus === 'returned' || rawStatus === 'return' || isPartiallyReturned || isExchanged;
  const isFullyReturnedOrExchanged =
    rawStatus === 'returned' ||
    rawStatus === 'return' ||
    isExchanged ||
    (grandTotal > 0 && Number((invoiceData as any).returnedAmount || 0) >= grandTotal);
  const paymentStatusLabel = isExchanged
    ? 'Exchanged'
    : isPartiallyReturned
    ? 'Partial Return'
    : isReturned
    ? 'Returned'
    : balanceDue > 0
    ? 'Partial'
    : 'Paid';

  // Date & Time formatting matching reference image: "14 Nov 2026" and "3:58 AM"
  let formattedDate = '14 Nov 2026';
  let formattedTime = '10:30 AM';
  try {
    if (invoiceData.date) {
      const parts = invoiceData.date.trim().split(/\s+/);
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
        const restTime = parts.slice(1).join(' ');
        if (/am|pm/i.test(restTime)) {
          formattedTime = restTime.toUpperCase();
        } else {
          const [hStr, mStr] = restTime.split(':');
          const h = parseInt(hStr, 10);
          const m = mStr || '00';
          if (!isNaN(h)) {
            const ampm = h >= 12 ? 'PM' : 'AM';
            const h12 = h % 12 || 12;
            formattedTime = `${h12}:${m} ${ampm}`;
          }
        }
      } else if (invoiceData.createdAt) {
        const cDate = new Date(invoiceData.createdAt);
        if (!isNaN(cDate.getTime())) {
          formattedTime = cDate.toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
          });
        }
      }
    }
  } catch (err) {
    console.error(err);
  }

  // UPI pay link for QR code
  const upiId = 'a1mobiles@okaxis';
  const upiPayLink = `upi://pay?pa=${upiId}&pn=A1%20Mobiles&am=${grandTotal}&cu=INR`;
  const publicUrl = `${window.location.origin}?shareInvoice=${invoiceIdDisplay}`;

  const handlePrint = () => {
    window.print();
  };

  // Export PDF with html2canvas and jsPDF (Pristine unscaled A4 output)
  const handleExportPDF = async () => {
    const element = document.getElementById('invoice-print-area');
    if (!element) {
      setStatusMessage("Error: Invoice element not found.");
      return;
    }

    setIsGeneratingPdf(true);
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

          const clonedElement = clonedDoc.getElementById('invoice-print-area');
          if (clonedElement) {
            clonedElement.style.transform = 'none';
            clonedElement.style.width = '794px';
            clonedElement.style.minWidth = '794px';
            clonedElement.style.maxWidth = '794px';
            clonedElement.style.minHeight = '1123px';
            clonedElement.style.padding = '28px';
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

      pdf.save(`Sales_Invoice_${invoiceIdDisplay}.pdf`);
      setStatusMessage("Sales Invoice PDF downloaded successfully!");
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err) {
      console.error(err);
      setStatusMessage("Could not generate PDF. Please try again.");
      setTimeout(() => setStatusMessage(null), 3000);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // WhatsApp Share
  const handleWhatsAppShare = () => {
    let cleaned = customerMobile.replace(/\D/g, '');
    if (cleaned.length === 10) cleaned = '91' + cleaned;
    else if (cleaned.length === 11 && cleaned.startsWith('0')) cleaned = '91' + cleaned.substring(1);

    const text =
      `*🧾 A1 MOBILES - SALES INVOICE #${invoiceIdDisplay}*\n` +
      `----------------------------------------\n` +
      `Dear *${customerName}*,\n\n` +
      `Thank you for your purchase from A1 Mobiles!\n\n` +
      `• *Invoice No:* ${invoiceIdDisplay}\n` +
      `• *Date:* ${formattedDate}\n` +
      `• *Item:* ${itemsList.map((i) => `${i.brand !== 'A1' ? i.brand + ' ' : ''}${i.model}`).join(', ')}\n` +
      `• *Total Amount:* ₹${grandTotal.toLocaleString('en-IN')}\n` +
      `• *Payment Mode:* ${paymentModeDisplay}\n\n` +
      `📄 *View Full Invoice Online:*\n${publicUrl}\n\n` +
      `Thank you for your business!\n` +
      `📞 Support: ${companyPhone}`;

    const whatsappUrl = `https://api.whatsapp.com/send?phone=${cleaned}&text=${encodeURIComponent(text)}`;
    window.open(whatsappUrl, '_blank');
    setStatusMessage("Opening WhatsApp...");
    setTimeout(() => setStatusMessage(null), 2500);
  };

  // SMS Share
  const handleSMSShare = () => {
    let cleaned = customerMobile.replace(/\D/g, '');
    if (cleaned.length === 10) cleaned = '91' + cleaned;
    const smsText = `A1 MOBILES SALES INVOICE #${invoiceIdDisplay}\nDear ${customerName}, thank you for your purchase of ${invoiceData.model} for Rs.${grandTotal}.\nView Invoice: ${publicUrl}\nPh: ${companyPhone}`;
    const smsUrl = `sms:${cleaned}?body=${encodeURIComponent(smsText)}`;
    window.location.href = smsUrl;
    setStatusMessage("Opening SMS app...");
    setTimeout(() => setStatusMessage(null), 2500);
  };

  // Share as Document / Image
  const handleShareDocument = async () => {
    const element = document.getElementById('invoice-print-area');
    if (!element) return;
    setStatusMessage("Preparing document for sharing...");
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
          const clonedEl = clonedDoc.getElementById('invoice-print-area');
          if (clonedEl) {
            clonedEl.style.transform = 'none';
            clonedEl.style.width = '794px';
            clonedEl.style.minWidth = '794px';
            clonedEl.style.maxWidth = '794px';
            clonedEl.style.minHeight = '1123px';
            clonedEl.style.padding = '28px';
            clonedDoc.body.innerHTML = '';
            clonedDoc.body.appendChild(clonedEl);
            clonedDoc.body.style.width = '794px';
          }
        }
      });

      canvas.toBlob(async (blob) => {
        if (!blob) return;
        const file = new File([blob], `Sales_Invoice_${invoiceIdDisplay}.png`, { type: 'image/png' });
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: `Sales Invoice ${invoiceIdDisplay}`,
              text: `A1 Mobiles Sales Invoice #${invoiceIdDisplay}`
            });
            setStatusMessage("Shared successfully!");
          } catch (e) {}
        } else {
          const a = document.createElement('a');
          a.href = canvas.toDataURL('image/png');
          a.download = `Sales_Invoice_${invoiceIdDisplay}.png`;
          a.click();
          setStatusMessage("Invoice document saved to Downloads!");
        }
        setTimeout(() => setStatusMessage(null), 3000);
      }, 'image/png');
    } catch (e) {
      console.error(e);
      setStatusMessage("Failed to export document.");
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
      {/* TOP BAR: [←]   Sales Invoice   [1 / 1]   [🖨]           */}
      {/* ======================================================== */}
      <header className="px-4 py-2.5 flex items-center justify-between shrink-0 z-20 print:hidden">
        <button
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] border border-pink-100/80 flex items-center justify-center text-slate-800 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
          title="Back"
          aria-label="Back"
        >
          <ArrowLeft size={20} strokeWidth={2.4} />
        </button>

        <h1 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
          Sales Invoice
        </h1>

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
          {/* THE AUTHENTIC A4 SALES INVOICE DOCUMENT SHEET            */}
          {/* ======================================================== */}
          <div 
            ref={invoiceContentRef}
            id="invoice-print-area"
            style={{
              width: '794px',
              minHeight: '1123px',
              transform: `scale(${currentScale})`,
              transformOrigin: 'top left',
            }}
            className={`bg-[#FFFDFD] rounded-[26px] p-7 shadow-[0_12px_40px_rgba(244,114,182,0.18)] border-[3px] border-pink-100/90 relative flex flex-col justify-between shrink-0 select-text print:shadow-none print:border-none print:m-0 print:p-[10mm] print:transform-none print:w-[210mm] print:min-h-[297mm] print:rounded-none ${
              invoiceData.warranty && invoiceData.warranty !== 'No Warranty' ? 'has-warranty' : ''
            }`}
          >
            {/* Returned stamp overlay if sale was returned */}
            {isReturned && (
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none transform -rotate-12 select-none mix-blend-multiply opacity-85">
                <div className="w-40 h-40 rounded-full border-4 border-double border-rose-700 bg-transparent flex flex-col items-center justify-center p-3 text-center ring-2 ring-rose-700/30">
                  <div className="w-full border-b border-rose-700/60 pb-0.5 mb-1 text-[8.5px] font-mono font-black text-rose-800 uppercase tracking-widest leading-none">
                    ★ RETURNED ★
                  </div>
                  <div className="flex flex-col items-center justify-center text-rose-800 my-0.5">
                    <RotateCcw size={24} strokeWidth={3} className="text-rose-700 mb-0.5" />
                    <span className="text-sm font-black tracking-widest uppercase font-mono leading-none text-rose-800">
                      RETURNED
                    </span>
                  </div>
                  <div className="w-full border-t border-rose-700/60 pt-0.5 mt-1 text-[8.5px] font-mono font-bold text-rose-800 tracking-tight leading-none">
                    RETURN SEALED
                  </div>
                </div>
              </div>
            )}

            <div className="relative z-10 flex flex-col justify-between flex-1 space-y-4">
              
              {/* ---------------------------------------------------- */}
              {/* 1. HEADER: LOGO, SHOP INFO, CATEGORIES & QR CODE     */}
              {/* ---------------------------------------------------- */}
              <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-pink-200/70">
                {/* Left: Official Logo + Brand Name + Contact Info */}
                <div className="space-y-2 max-w-[340px]">
                  <div className="flex items-center gap-3">
                    <img
                      src={logoUrl}
                      alt="A1 MOBILES Logo"
                      className="h-[68px] w-auto object-contain shrink-0"
                    />
                    <div>
                      <div className="flex items-baseline leading-none">
                        <span className="text-[36px] font-black italic tracking-tight text-[#E11D48] mr-1.5">
                          {shopNameDisplay.split(' ')[0] || 'A1'}
                        </span>
                        <span className="text-[33px] font-extrabold tracking-tight text-[#0F172A]">
                          {shopNameDisplay.split(' ').slice(1).join(' ') || 'MOBILES'}
                        </span>
                      </div>
                      <div className="text-[9.5px] font-bold tracking-[0.18em] text-[#0F172A] uppercase mt-1">
                        {shopTaglineDisplay}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1 text-[11.5px] text-[#1E293B] font-medium pt-0.5">
                    <div className="flex items-center gap-2">
                      <MapPin size={13} className="text-[#E11D48] shrink-0" />
                      <span>{branchAddress}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone size={13} className="text-[#E11D48] shrink-0" />
                      <span>{companyPhone}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail size={13} className="text-[#E11D48] shrink-0" />
                      <span>{companyEmail}</span>
                    </div>
                  </div>
                </div>

                {/* Vertical Pink Divider + 4 Service Categories */}
                <div className="flex items-center gap-5 pt-1">
                  <div className="w-px h-24 bg-pink-200/90 shrink-0" />
                  <div className="flex flex-col gap-2.5 text-[10.5px] font-extrabold text-[#1E293B] tracking-wide">
                    <div className="flex items-center gap-2.5">
                      <Smartphone size={14} className="text-[#E11D48] shrink-0" />
                      <span>MOBILE SALES</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Wrench size={14} className="text-[#E11D48] shrink-0" />
                      <span>SERVICE & REPAIR</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Layers size={14} className="text-[#E11D48] shrink-0" />
                      <span>ACCESSORIES</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Settings size={14} className="text-[#E11D48] shrink-0" />
                      <span>SOFTWARE & UNLOCK</span>
                    </div>
                  </div>
                </div>

                {/* Right: QR Code – Scan to Pay */}
                <div className="flex flex-col items-center shrink-0">
                  <div className="p-2 bg-white border border-pink-100 rounded-2xl shadow-[0_2px_10px_rgba(244,114,182,0.12)] relative flex items-center justify-center">
                    <QRCode 
                      value={upiPayLink} 
                      size={74} 
                      style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-4 h-4 rounded-full bg-white flex items-center justify-center shadow-xs">
                        <MapPin size={11} className="text-amber-500 fill-amber-500" />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 mt-1.5 text-[10px] font-bold text-[#1E293B]">
                    <ShieldCheck size={11} className="text-amber-500" />
                    <span>Scan to Pay</span>
                  </div>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 2. SALES INVOICE RIBBON & INVOICE NO / BARCODE BOX   */}
              {/* ---------------------------------------------------- */}
              <div className="flex items-center justify-between gap-4">
                {/* Left: Red Rounded Pill + Customer Copy */}
                <div className="flex items-center gap-3.5">
                  <div className="bg-gradient-to-r from-[#EE1D36] via-[#E11D48] to-[#C81038] text-white px-5 py-2.5 rounded-2xl flex items-center gap-2.5 shadow-sm">
                    <ShoppingCart size={18} strokeWidth={2.4} />
                    <span className="font-extrabold text-[16px] tracking-wide uppercase">
                      SALES INVOICE
                    </span>
                  </div>
                  <span className="text-[13px] font-semibold text-slate-600">
                    Customer Copy
                  </span>
                </div>

                {/* Right: Invoice No & Barcode Box */}
                <div className="border border-pink-200/90 rounded-2xl px-5 py-2 bg-white text-center shadow-[0_2px_8px_rgba(244,114,182,0.08)] min-w-[215px]">
                  <div className="text-[11px] font-semibold text-slate-700 leading-tight">Invoice No</div>
                  <div className="font-chuck-noon text-[17px] font-bold text-[#E11D48] tracking-tight leading-tight my-0.5">
                    {invoiceIdDisplay}
                  </div>
                  <SvgBarcode code={invoiceIdDisplay} />
                  <div className="font-chuck-noon text-[10px] font-semibold text-slate-800 tracking-wider mt-0.5">
                    {invoiceIdDisplay}
                  </div>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 3. 5 META INFO PILLS ROW                             */}
              {/* ---------------------------------------------------- */}
              <div className="grid grid-cols-5 gap-2.5">
                {/* Pill 1: Date */}
                <div className="flex items-center gap-2.5 bg-[#FFF5F7] border border-pink-200/70 rounded-xl px-3 py-1.5 text-slate-800">
                  <Calendar size={16} className="text-[#E11D48] shrink-0" />
                  <div className="flex flex-col text-left leading-tight">
                    <span className="text-[9.5px] text-slate-500 font-medium">Date</span>
                    <span className="font-bold text-[11.5px] text-[#0F172A]">{formattedDate}</span>
                  </div>
                </div>

                {/* Pill 2: Time */}
                <div className="flex items-center gap-2.5 bg-[#FFF5F7] border border-pink-200/70 rounded-xl px-3 py-1.5 text-slate-800">
                  <Clock size={16} className="text-[#E11D48] shrink-0" />
                  <div className="flex flex-col text-left leading-tight">
                    <span className="text-[9.5px] text-slate-500 font-medium">Time</span>
                    <span className="font-bold text-[11.5px] text-[#0F172A]">{formattedTime}</span>
                  </div>
                </div>

                {/* Pill 3: Payment Status (Paid) */}
                <div
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 py-1.5 text-[12px] font-bold border ${
                    isReturned
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : balanceDue > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-[#E8FBF0] border-[#A7F3D0] text-[#15803D]'
                  }`}
                >
                  <CheckCircle2
                    size={16}
                    className={
                      isReturned
                        ? 'text-rose-600'
                        : balanceDue > 0
                        ? 'text-amber-600'
                        : 'text-[#16A34A]'
                    }
                  />
                  <span>{paymentStatusLabel}</span>
                </div>

                {/* Pill 4: Payment Mode */}
                <div className="flex items-center justify-center gap-2 bg-[#FFF5F7] border border-pink-200/70 rounded-xl px-3 py-1.5 text-[11.5px] text-slate-800">
                  <CreditCard size={15} className="text-[#E11D48] shrink-0" />
                  <span className="truncate">
                    <span className="text-slate-700 font-medium">Payment : </span>
                    <span className="font-bold text-[#0F172A]">{paymentModeDisplay}</span>
                  </span>
                </div>

                {/* Pill 5: Sales Type */}
                <div className="flex items-center justify-center gap-2 bg-[#FFF5F7] border border-pink-200/70 rounded-xl px-3 py-1.5 text-[11.5px] text-slate-800">
                  <Store size={15} className="text-[#E11D48] shrink-0" />
                  <span className="truncate">
                    <span className="text-slate-700 font-medium">Sales Type : </span>
                    <span className="font-bold text-[#0F172A]">{salesTypeDisplay}</span>
                  </span>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 4. CUSTOMER DETAILS & BILLING DETAILS (2 COLUMNS)    */}
              {/* ---------------------------------------------------- */}
              <div className="grid grid-cols-2 gap-4">
                {/* Left Card: Customer Details */}
                <div className="rounded-2xl border border-pink-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(244,114,182,0.06)] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-[#E11D48] font-extrabold text-[13px] mb-2.5">
                      <div className="w-6 h-6 rounded-full bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                        <UserIcon size={13} strokeWidth={2.5} />
                      </div>
                      <span>Customer Details</span>
                    </div>

                    <div className="text-[12px] space-y-2 text-slate-700">
                      <div className="flex items-start">
                        <span className="w-28 text-slate-600 font-medium shrink-0">Customer Name</span>
                        <span className="mr-3 font-bold text-slate-500">:</span>
                        <span className="font-bold text-[#0F172A]">{customerName}</span>
                      </div>

                      <div className="flex items-center">
                        <span className="w-28 text-slate-600 font-medium shrink-0">Mobile Number</span>
                        <span className="mr-3 font-bold text-slate-500">:</span>
                        <span className="font-bold text-[#0F172A]">{customerMobile}</span>
                        {customerMobile && customerMobile !== '-' && (
                          <a
                            href={`tel:${customerMobile}`}
                            className="ml-2 w-5 h-5 rounded-full bg-pink-100 text-[#E11D48] flex items-center justify-center hover:bg-pink-200 transition-colors"
                          >
                            <Phone size={10} />
                          </a>
                        )}
                      </div>

                      <div className="flex items-start">
                        <span className="w-28 text-slate-600 font-medium shrink-0">Address</span>
                        <span className="mr-3 font-bold text-slate-500">:</span>
                        <span className="font-medium text-[#1E293B] leading-snug">{customerAddress}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Card: Billing Details */}
                <div className="rounded-2xl border border-pink-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(244,114,182,0.06)] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-[#E11D48] font-extrabold text-[13px] mb-2.5">
                      <div className="w-6 h-6 rounded-full bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                        <FileText size={13} strokeWidth={2.5} />
                      </div>
                      <span>Billing Details</span>
                    </div>

                    <div className="text-[12px] space-y-1.5 text-slate-700">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 font-medium">Sub Total</span>
                        <div className="flex items-center">
                          <span className="mr-4 font-bold text-slate-500">:</span>
                          <span className="font-bold text-[#0F172A] min-w-[75px] text-right">
                            ₹{subtotal.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 font-medium">Discount</span>
                        <div className="flex items-center">
                          <span className="mr-4 font-bold text-slate-500">:</span>
                          <span className="font-bold text-[#0F172A] min-w-[75px] text-right">
                            ₹{discountAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 font-medium">Tax (GST {gstPercent}%)</span>
                        <div className="flex items-center">
                          <span className="mr-4 font-bold text-slate-500">:</span>
                          <span className="font-bold text-[#0F172A] min-w-[75px] text-right">
                            ₹{totalTaxAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Highlighted Grand Total Pill */}
                  <div className="bg-[#FFE4EC] rounded-xl px-3.5 py-2 mt-2.5 flex items-center justify-between">
                    <span className="font-extrabold text-[#E11D48] text-[14px]">Grand Total</span>
                    <div className="flex items-center">
                      <span className="mr-3 font-extrabold text-[#E11D48]">:</span>
                      <span className="font-black text-[#E11D48] text-[16px]">
                        ₹{grandTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 5. PRODUCT DETAILS TABLE CARD                        */}
              {/* ---------------------------------------------------- */}
              <div className="rounded-2xl border border-pink-200/80 bg-white overflow-hidden shadow-[0_2px_10px_rgba(244,114,182,0.06)]">
                <div className="flex items-center gap-2 px-4 py-2.5 bg-white text-[#E11D48] font-extrabold text-[13px]">
                  <div className="w-6 h-6 rounded-full bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                    <Layers size={13} strokeWidth={2.5} />
                  </div>
                  <span>Product Details</span>
                </div>

                <table className="w-full text-left border-collapse">
                  <thead className="print:table-header-group">
                    <tr className="bg-[#FCE7F3] text-[#0F172A] font-bold text-[11px] border-y border-pink-200/70">
                      <th className="py-2 px-3 w-14 text-center">S.No</th>
                      <th className="py-2 px-3">Item Name</th>
                      <th className="py-2 px-3">Brand</th>
                      <th className="py-2 px-3">Model / Specification</th>
                      <th className="py-2 px-3 w-16 text-center">Qty</th>
                      <th className="py-2 px-3 w-28 text-right">Unit Price</th>
                      <th className="py-2 px-4 w-28 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-pink-100 text-[11.5px] text-[#1E293B]">
                    {itemsList.map((item, idx) => (
                      <tr key={idx} className="hover:bg-pink-50/30 break-inside-avoid">
                        <td className="py-2.5 px-3 text-center font-medium text-slate-700">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-bold text-[#0F172A]">{item.itemName}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{item.brand}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">
                          <div>{item.model}</div>
                          {item.imei && item.imei !== '-' && (
                            <div className="text-[9.5px] text-slate-500 font-mono mt-0.5">
                              IMEI: {item.imei}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-medium text-slate-800">{item.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-medium text-slate-800">
                          ₹{Math.round(item.originalPrice).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-[#0F172A]">
                          ₹{Math.round(item.lineTotal).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 6. PAYMENT SUMMARY & INVOICE SUMMARY (2 COLUMNS)     */}
              {/* ---------------------------------------------------- */}
              <div className="grid grid-cols-2 gap-4">
                {/* Left Card: Payment Summary */}
                <div className="rounded-2xl border border-pink-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(244,114,182,0.06)]">
                  <div className="flex items-center gap-2 text-[#E11D48] font-extrabold text-[13px] mb-2.5">
                    <div className="w-6 h-6 rounded-full bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <CreditCard size={13} strokeWidth={2.5} />
                    </div>
                    <span>Payment Summary</span>
                  </div>

                  <div className="text-[12px] space-y-1.5 text-slate-700">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-700 font-medium">Total Amount</span>
                      <div className="flex items-center">
                        <span className="mr-4 font-bold text-slate-500">:</span>
                        <span className="font-bold text-[#0F172A] min-w-[85px] text-right">
                          ₹{subtotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-700 font-medium">Discount</span>
                      <div className="flex items-center">
                        <span className="mr-4 font-bold text-slate-500">:</span>
                        <span className="font-bold text-[#0F172A] min-w-[85px] text-right">
                          (-) ₹{discountAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-700 font-medium">Tax (GST {gstPercent}%)</span>
                      <div className="flex items-center">
                        <span className="mr-4 font-bold text-slate-500">:</span>
                        <span className="font-bold text-[#0F172A] min-w-[85px] text-right">
                          ₹{totalTaxAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    {/* Grand Total Highlight Row */}
                    <div className="bg-[#FFE4EC] rounded-lg px-3 py-1.5 my-1 flex items-center justify-between -mx-1">
                      <span className="font-extrabold text-[#E11D48] text-[13px]">Grand Total</span>
                      <div className="flex items-center">
                        <span className="mr-4 font-extrabold text-[#E11D48]">:</span>
                        <span className="font-black text-[#E11D48] text-[14.5px] min-w-[85px] text-right">
                          ₹{grandTotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[#0F172A] font-semibold">Amount Paid</span>
                      <div className="flex items-center">
                        <span className="mr-4 font-bold text-slate-500">:</span>
                        <span className="font-extrabold text-[#16A34A] text-[13.5px] min-w-[85px] text-right">
                          ₹{amountPaid.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[#0F172A] font-semibold">Balance</span>
                      <div className="flex items-center">
                        <span className="mr-4 font-bold text-slate-500">:</span>
                        <span className="font-bold text-[#0F172A] min-w-[85px] text-right">
                          ₹{balanceDue.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Card: Invoice Summary */}
                <div className="rounded-2xl border border-pink-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(244,114,182,0.06)]">
                  <div className="flex items-center gap-2 text-[#E11D48] font-extrabold text-[13px] mb-3">
                    <div className="w-6 h-6 rounded-full bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <Bookmark size={13} strokeWidth={2.5} />
                    </div>
                    <span>Invoice Summary</span>
                  </div>

                  <div className="text-[12.5px] space-y-2.5 text-slate-700 pt-1">
                    <div className="flex items-center">
                      <span className="w-40 text-slate-700 font-medium">Items</span>
                      <span className="mr-5 font-bold text-slate-500">:</span>
                      <span className="font-bold text-[#0F172A]">{itemsList.length}</span>
                    </div>

                    <div className="flex items-center">
                      <span className="w-40 text-slate-700 font-medium">Quantity</span>
                      <span className="mr-5 font-bold text-slate-500">:</span>
                      <span className="font-bold text-[#0F172A]">{totalQty}</span>
                    </div>

                    <div className="flex items-center">
                      <span className="w-40 text-slate-700 font-medium">Payment Mode</span>
                      <span className="mr-5 font-bold text-slate-500">:</span>
                      <span className="font-bold text-[#0F172A]">{paymentModeDisplay}</span>
                    </div>

                    <div className="flex items-center">
                      <span className="w-40 text-slate-700 font-medium">Sales Person</span>
                      <span className="mr-5 font-bold text-slate-500">:</span>
                      <span className="font-bold text-[#0F172A]">{staffDisplay}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 7. TERMS & CONDITIONS, SIGNATURE & OFFICIAL SEAL     */}
              {/* ---------------------------------------------------- */}
              <div className="flex items-center justify-between gap-5 pt-0.5">
                {/* Left: Terms & Conditions Pink Box */}
                <div className="rounded-2xl p-3.5 bg-[#FFF0F5] border border-pink-200/80 space-y-1.5 text-left flex-1">
                  <div className="flex items-center gap-1.5 text-[#E11D48] font-extrabold text-[12px] uppercase tracking-wide">
                    <FileText size={14} strokeWidth={2.5} />
                    <span>TERMS & CONDITIONS</span>
                  </div>
                  <ol className="text-[10.5px] text-[#1E293B] space-y-0.5 leading-snug list-decimal list-inside font-medium">
                    <li>Goods once sold will not be taken back or exchanged.</li>
                    <li>Manufacturer&apos;s warranty as per brand policy.</li>
                    <li>Physical damage, water damage and misuse are not covered.</li>
                    <li>Please keep this invoice for warranty claims.</li>
                    <li>
                      Thank you for shopping with <strong className="font-extrabold text-[#0F172A]">{shopNameDisplay}.</strong>
                    </li>
                  </ol>
                </div>

                {/* Right: Authorised Signature | Official Blue Ink Seal */}
                <div className="flex items-center gap-4 shrink-0 pr-1">
                  {/* Signature Block */}
                  <div className="flex flex-col items-center justify-end text-center">
                    <svg width="110" height="32" viewBox="0 0 110 32" fill="none" className="text-slate-800">
                      <path 
                        d="M8 24 C 18 8, 24 4, 28 14 C 32 24, 38 22, 48 16 C 56 11, 62 20, 70 18 C 78 16, 86 12, 98 15" 
                        stroke="currentColor" 
                        strokeWidth="1.8" 
                        strokeLinecap="round" 
                        fill="none" 
                      />
                    </svg>
                    <div className="w-32 border-t border-slate-400 my-1" />
                    <span className="text-[10.5px] font-semibold text-slate-800 leading-tight">
                      Authorised Signature
                    </span>
                    <span className="text-[10.5px] font-black text-[#0F172A] tracking-wide mt-0.5">
                      {shopNameDisplay}
                    </span>
                  </div>

                  {/* Vertical Divider */}
                  <div className="w-px h-20 bg-slate-200 shrink-0" />

                  {/* Official Blue Ink A1 MOBILES Seal */}
                  <div className="w-[112px] h-[112px] flex items-center justify-center relative select-none shrink-0">
                    <img
                      src={shopSealUrl}
                      alt="A1 MOBILES Official Blue Seal"
                      className="w-full h-full object-contain mix-blend-multiply opacity-95 pointer-events-none select-none"
                    />
                  </div>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* 8. FOOTER BANNER: Thank You! | Visit Again...!       */}
              {/* ---------------------------------------------------- */}
              <div className="py-2 px-6 rounded-2xl bg-[#FFE8F0] border border-pink-200/70 flex items-center justify-center gap-4 text-center">
                <span 
                  style={{ fontFamily: "'Brush Script MT', 'Dancing Script', 'Caveat', cursive" }}
                  className="text-[24px] font-bold text-[#E11D48] tracking-wide leading-none"
                >
                  Thank You!
                </span>
                <span className="text-pink-400 font-bold">|</span>
                <span className="text-[13px] italic font-bold text-[#E11D48] tracking-wide">
                  Visit Again...!
                </span>
              </div>

            </div>

            {/* Warranty Card section if attached */}
            {invoiceData.warranty && invoiceData.warranty !== 'No Warranty' && (
              <div className="block px-4 pb-4 pt-6 bg-slate-50/80 border-t border-dashed border-slate-200 z-10 relative mt-4 rounded-xl">
                <div className="flex justify-center">
                  <WarrantyCard 
                    branch={invoiceData.branch}
                    customerName={customerName}
                    customerMobile={customerMobile}
                    invoiceOrJobNo={invoiceIdDisplay}
                    dateStr={invoiceData.date}
                    productName={invoiceData.model || 'Product'}
                    warrantyPeriod={invoiceData.warranty}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* BOTTOM ACTION BAR (Download PDF | Print | Return | Share)*/}
      {/* ======================================================== */}
      <footer className="px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-2 shrink-0 z-20 print:hidden">
        <button 
          id="btn-download-pdf-sales"
          onClick={handleExportPDF}
          disabled={isGeneratingPdf}
          className="flex-1 py-2.5 px-2.5 rounded-full bg-white hover:bg-pink-50 border border-pink-200/90 shadow-[0_2px_8px_rgba(244,114,182,0.12)] active:scale-95 text-[#E11D48] font-bold text-[11.5px] flex items-center justify-center gap-1 transition-all cursor-pointer disabled:opacity-50"
          title="Download PDF"
        >
          <Download size={15} strokeWidth={2.4} />
          <span className="truncate">{isGeneratingPdf ? 'PDF...' : 'PDF'}</span>
        </button>

        <button 
          id="btn-print-sales"
          onClick={handlePrint}
          className="flex-1 py-2.5 px-2.5 rounded-full bg-white hover:bg-pink-50 border border-pink-200/90 shadow-[0_2px_8px_rgba(244,114,182,0.12)] active:scale-95 text-[#E11D48] font-bold text-[11.5px] flex items-center justify-center gap-1 transition-all cursor-pointer"
          title="Print Document"
        >
          <Printer size={15} strokeWidth={2.4} />
          <span className="truncate">Print</span>
        </button>

        {!isPublicView && onOpenReturnModal && !isFullyReturnedOrExchanged && (
          <button
            id="btn-return-sales"
            onClick={() => onOpenReturnModal(invoiceData)}
            className="flex-1 py-2.5 px-2.5 rounded-full bg-gradient-to-r from-[#FF1A75] to-[#E11D48] hover:brightness-105 border border-rose-400/50 shadow-[0_4px_12px_rgba(225,29,72,0.28)] active:scale-95 text-white font-bold text-[11.5px] flex items-center justify-center gap-1 transition-all cursor-pointer"
            title="Return or Exchange Product"
          >
            <RotateCcw size={14} strokeWidth={2.5} />
            <span className="truncate">Return</span>
          </button>
        )}

        <button 
          id="btn-share-sales"
          onClick={() => setIsShareModalOpen(true)}
          className="flex-1 py-2.5 px-2.5 rounded-full bg-white hover:bg-pink-50 border border-pink-200/90 shadow-[0_2px_8px_rgba(244,114,182,0.12)] active:scale-95 text-[#E11D48] font-bold text-[11.5px] flex items-center justify-center gap-1 transition-all cursor-pointer"
          title="Share Options"
        >
          <Share2 size={15} strokeWidth={2.4} />
          <span className="truncate">Share</span>
        </button>
      </footer>

      {/* ======================================================== */}
      {/* SHARE OPTIONS MODAL (WHATSAPP, SMS, DOCUMENT, RETURN)   */}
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
                  <p className="font-chuck-noon text-[10px] font-bold text-slate-400">#{invoiceIdDisplay}</p>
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
                    Send invoice summary to customer&apos;s WhatsApp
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

              {/* Share Document */}
              <button
                type="button"
                onClick={() => {
                  setIsShareModalOpen(false);
                  handleShareDocument();
                }}
                className="w-full p-3.5 rounded-2xl bg-pink-50 hover:bg-pink-100/80 border border-pink-200 text-left flex items-center gap-3 transition-all cursor-pointer group active:scale-95 shadow-xs"
              >
                <div className="w-10 h-10 rounded-xl bg-[#E11D48] text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Share2 size={18} strokeWidth={2.4} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-pink-950 flex items-center justify-between">
                    <span>Share Document</span>
                    <span className="text-[9px] bg-pink-200/80 text-pink-900 px-2 py-0.5 rounded-full font-bold">HD</span>
                  </h4>
                  <p className="text-[10.5px] font-medium text-pink-700 truncate mt-0.5">
                    Share high-res A4 document file
                  </p>
                </div>
              </button>

              {/* Return / Exchange if available */}
              {onOpenReturnModal && (
                <button
                  type="button"
                  onClick={() => {
                    setIsShareModalOpen(false);
                    onOpenReturnModal(invoiceData);
                  }}
                  className="w-full p-3.5 rounded-2xl bg-rose-50 hover:bg-rose-100/80 border border-rose-200 text-left flex items-center gap-3 transition-all cursor-pointer group active:scale-95 shadow-xs"
                >
                  <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <RotateCcw size={18} strokeWidth={2.4} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-rose-950 flex items-center justify-between">
                      <span>Sales Return & Exchange</span>
                      <span className="text-[9px] bg-rose-200/80 text-rose-900 px-2 py-0.5 rounded-full font-bold">Return</span>
                    </h4>
                    <p className="text-[10.5px] font-medium text-rose-700 truncate mt-0.5">
                      Process return or exchange for this transaction
                    </p>
                  </div>
                </button>
              )}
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

export default SalesInvoice;
