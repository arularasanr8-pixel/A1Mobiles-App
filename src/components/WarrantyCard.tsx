import React from 'react';
import { 
  ShieldCheck, 
  FileText, 
  Calendar, 
  User, 
  Phone, 
  Smartphone, 
  Droplet, 
  Wrench, 
  UserCheck, 
  Mail, 
  MapPin 
} from 'lucide-react';
import QRCode from 'react-qr-code';
const logoUrl = '/logo.png';
import { db } from '../lib/firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';

interface WarrantyCardProps {
  branch: string;
  customerName: string;
  customerMobile: string;
  invoiceOrJobNo: string;
  dateStr: string;
  productName: string;
  warrantyPeriod: string;
}

// A1 Premium Vector Logo matching the user's uploaded image
const A1Logo: React.FC<{ className?: string }> = ({ className }) => {
  return (
    <svg viewBox="0 0 160 120" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="logoRed" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF1E27" />
          <stop offset="100%" stopColor="#C01E24" />
        </linearGradient>
      </defs>
      
      {/* Hand shape supporting A1 from below */}
      <path 
        d="M 25,100 C 50,110 80,105 110,85 C 95,95 75,98 50,95 C 35,92 25,85 20,80 C 15,90 20,95 25,100 Z" 
        fill="url(#logoRed)" 
        filter="drop-shadow(0 1px 2px rgba(0,0,0,0.25))"
      />
      
      {/* Stylized letter 'A' */}
      <path 
        d="M 60,25 L 35,90 L 52,90 L 60,68 L 85,68 L 92,85 L 110,85 L 85,25 Z" 
        fill="url(#logoRed)" 
        fillRule="evenodd" 
        clipRule="evenodd"
        filter="drop-shadow(0 1px 2px rgba(0,0,0,0.25))"
      />
      
      {/* Outer hand curve cradle */}
      <path 
        d="M 15,80 C 10,70 12,60 18,55 C 22,50 28,55 25,65 C 22,75 18,78 15,80 Z" 
        fill="url(#logoRed)" 
        opacity="0.85" 
      />

      {/* Gear inside A */}
      <g transform="translate(71, 62)">
        <circle cx="0" cy="0" r="10" fill="#4B5563" stroke="#2D3748" strokeWidth="1" />
        <circle cx="0" cy="0" r="4.5" fill="#CBD5E1" />
        {/* Gear Teeth */}
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <path
            key={angle}
            d="M -2.5,-10 L 2.5,-10 L 1.5,-13 L -1.5,-13 Z"
            fill="#4B5563"
            transform={`rotate(${angle})`}
          />
        ))}
      </g>
      
      {/* Stylized '1' */}
      <path 
        d="M 108,35 L 126,20 L 126,85 L 110,85 L 110,90 L 140,90 L 140,85 L 126,85 Z" 
        fill="url(#logoRed)" 
        filter="drop-shadow(0 1px 2px rgba(0,0,0,0.25))"
      />
      
      {/* Wifi towers/Signal arcs at top of 1 */}
      <g transform="translate(136, 12)">
        {/* Dot */}
        <circle cx="0" cy="8" r="2.5" fill="url(#logoRed)" />
        {/* Arc 1 */}
        <path d="M 4,-1 A 11 11 0 0 1 9,8" stroke="#FF1E27" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        {/* Arc 2 */}
        <path d="M 8,-5 A 17 17 0 0 1 15,8" stroke="#FF1E27" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        {/* Arc 3 */}
        <path d="M 12,-9 A 23 23 0 0 1 21,8" stroke="#FF1E27" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
};

export const WarrantyCard: React.FC<WarrantyCardProps> = ({
  branch,
  customerName,
  customerMobile,
  invoiceOrJobNo,
  dateStr,
  productName,
  warrantyPeriod,
}) => {
  // Parse start date
  let startDate = new Date();
  if (dateStr) {
    const parsed = Date.parse(dateStr);
    if (!isNaN(parsed)) {
      startDate = new Date(parsed);
    } else {
      // Check if DD-MM-YYYY format
      const parts = dateStr.split('-');
      if (parts.length === 3 && parts[0].length <= 2) {
        startDate = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
      }
    }
  }

  // Parse months for warranty period
  let monthsToAdd = 0;
  let warrantyNum = '6';
  let warrantyUnit = 'MONTHS';

  const lowerPeriod = (warrantyPeriod || '').toLowerCase();
  if (lowerPeriod.includes('month') || lowerPeriod.includes('mon')) {
    const match = lowerPeriod.match(/(\d+)/);
    if (match) {
      monthsToAdd = parseInt(match[1]);
      warrantyNum = match[1];
      warrantyUnit = monthsToAdd === 1 ? 'MONTH' : 'MONTHS';
    }
  } else if (lowerPeriod.includes('year') || lowerPeriod.includes('yr')) {
    const match = lowerPeriod.match(/(\d+)/);
    if (match) {
      monthsToAdd = parseInt(match[1]) * 12;
      warrantyNum = match[1];
      warrantyUnit = parseInt(warrantyNum) === 1 ? 'YEAR' : 'YEARS';
    }
  } else if (lowerPeriod.includes('no warranty') || lowerPeriod === '') {
    monthsToAdd = 0;
    warrantyNum = '0';
    warrantyUnit = 'WARRANTY';
  }

  const endDate = new Date(startDate);
  endDate.setMonth(startDate.getMonth() + monthsToAdd);

  // If 0 months warranty, dynamic end date equals start date
  if (monthsToAdd === 0) {
    endDate.setDate(startDate.getDate());
  } else {
    // Expiry date is usually 1 day before the anniversary
    endDate.setDate(endDate.getDate() - 1);
  }

  const formatDate = (date: Date) => {
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    return `${d}-${m}-${y}`;
  };

  const startFormatted = formatDate(startDate);
  const endFormatted = formatDate(endDate);

  // Determine branch details
  const isValavanur = branch === 'branch_2' || (invoiceOrJobNo && invoiceOrJobNo.toUpperCase().includes('VAL'));
  const prefix = isValavanur ? 'WA1V' : 'WA1K';
  
  // Extract trailing digits from invoiceOrJobNo or generate a clean sequence
  const trailingMatch = (invoiceOrJobNo || '').match(/(\d+)$/);
  const serialNo = trailingMatch ? trailingMatch[1].padStart(4, '0').slice(-4) : '0001';
  
  // Dynamic Warranty No matching structure "A1WC2607050001"
  const yy = String(startDate.getFullYear()).slice(-2);
  const mm = String(startDate.getMonth() + 1).padStart(2, '0');
  const dd = String(startDate.getDate()).padStart(2, '0');
  const dateSegment = `${yy}${mm}${dd}`;
  const warrantyNo = `${prefix}WC${dateSegment}${serialNo}`;

  // Build the QR code URL dynamically based on environment
  const hostName = window.location.hostname;
  const baseUrl = (hostName === 'a1mobiles.app' || hostName === 'www.a1mobiles.app')
    ? 'https://a1mobiles.app'
    : window.location.origin;
  const qrUrl = `${baseUrl}/warranty/${warrantyNo}`;

  // Automatically synchronize/register warranty details in Firestore on mount/render
  React.useEffect(() => {
    const syncWarrantyToDb = async () => {
      try {
        if (!warrantyNo) return;

        let imei = 'N/A';
        let category = 'Sales';
        let txnId = '';
        let serviceJobId = '';

        if (invoiceOrJobNo) {
          // Fetch transaction to extract fields like category and IMEI
          const txnRef = doc(db, 'transactions', invoiceOrJobNo);
          const txnSnap = await getDoc(txnRef);
          if (txnSnap.exists()) {
            const data = txnSnap.data();
            imei = data.imei || data.imei2 || 'N/A';
            category = data.category || 'Sales';
            if (category === 'Service') {
              serviceJobId = invoiceOrJobNo;
            } else {
              txnId = invoiceOrJobNo;
            }
          } else {
            // Also fallback to check service_jobs
            const jobRef = doc(db, 'service_jobs', invoiceOrJobNo);
            const jobSnap = await getDoc(jobRef);
            if (jobSnap.exists()) {
              const data = jobSnap.data();
              imei = data.imei || data.imei2 || 'N/A';
              category = 'Service';
              serviceJobId = invoiceOrJobNo;
            }
          }
        }

        const now = new Date();
        const isExpired = now > endDate;
        const warrantyStatus = isExpired ? 'Expired' : 'Active';

        const warrantyDocRef = doc(db, 'warranties', warrantyNo);
        await setDoc(warrantyDocRef, {
          id: warrantyNo,
          warrantyNo: warrantyNo,
          customerName: customerName || 'WALK-IN CUSTOMER',
          customerMobile: customerMobile || '',
          productName: productName || 'SMARTPHONE',
          imei: imei,
          purchaseDate: startFormatted,
          expiryDate: endFormatted,
          invoiceNo: txnId || (category === 'Sales' ? invoiceOrJobNo : ''),
          jobSheetNo: serviceJobId || (category === 'Service' ? invoiceOrJobNo : ''),
          warrantyStatus: warrantyStatus,
          updatedAt: new Date().toISOString()
        }, { merge: true });

        console.log('Warranty synchronized successfully:', warrantyNo);
      } catch (err) {
        console.warn('Silent fallback: Could not sync warranty to Firestore:', err);
      }
    };

    syncWarrantyToDb();
  }, [
    warrantyNo,
    customerName,
    customerMobile,
    productName,
    invoiceOrJobNo,
    startFormatted,
    endFormatted,
    endDate
  ]);

  // Branch details
  const branchAddress = isValavanur 
    ? 'PONDY MAIN ROAD, NEAR MEDPLUS, VALAVANUR' 
    : 'PONDY MAIN ROAD, NEAR MEDPLUS, KOLIYANUR';
  const branchPhone = isValavanur ? '80152 04512' : '80152 04512'; // Keep sync with image phone
  const branchEmail = isValavanur ? 'dharaenterprisesvalavanur@gmail.com' : 'dharaenterprises2023@gmail.com';

  const tAndC = [
    'Warranty is valid only for the product mentioned.',
    'Warranty is not valid for physical damage, water damage or misuse.',
    'Warranty is valid only with original invoice and this card.',
    'Warranty does not cover accessories.',
    'For any warranty service, contact our service center.',
  ];

  const tAndCIcons = [ShieldCheck, Droplet, FileText, Wrench, UserCheck];

  return (
    <div 
      className="w-full max-w-[820px] bg-transparent flex flex-col items-center select-none font-sans py-4 break-inside-avoid print:py-0 print:my-0"
      style={{ pageBreakBefore: 'always' }}
    >
      {/* Decorative dashed separator on screen */}
      <div className="w-full flex items-center gap-4 py-2 print:hidden mb-4">
        <div className="h-[1px] bg-neutral-300 flex-1 border-t border-dashed" />
        <span className="text-[10px] font-black tracking-widest text-neutral-400 uppercase">OFFICIAL PREMIUM STEEL WARRANTY CARD</span>
        <div className="h-[1px] bg-neutral-300 flex-1 border-t border-dashed" />
      </div>

      {/* Main Single Combined Premium Card Plate */}
      <div 
        className="w-full aspect-[1.587/1] border border-neutral-400/75 rounded-[28px] p-4 flex flex-col justify-between text-left relative overflow-hidden shadow-2xl print:shadow-none print:border-neutral-400"
        style={{
          background: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 25%, #f1f5f9 50%, #94a3b8 75%, #cbd5e1 100%)',
          backgroundImage: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 25%, #f1f5f9 50%, #94a3b8 75%, #cbd5e1 100%)',
          backgroundBlendMode: 'overlay',
          WebkitPrintColorAdjust: 'exact',
          printColorAdjust: 'exact',
          minHeight: '500px'
        }}
      >
        {/* Specular highlights overlay for 3D metallic feel */}
        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-transparent rotate-12 transform scale-150 pointer-events-none z-0" />

        {/* ==========================================
           TOP PORTION BACKGROUND SWOOP SVG
           ========================================== */}
        <svg 
          className="absolute inset-0 w-full h-full pointer-events-none z-0" 
          viewBox="0 0 1000 630" 
          fill="none" 
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="swoopChrome" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="20%" stopColor="#F1F5F9" />
              <stop offset="50%" stopColor="#94A3B8" />
              <stop offset="75%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id="swoopRed" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FF1E27" />
              <stop offset="45%" stopColor="#C01E24" />
              <stop offset="100%" stopColor="#801014" />
            </linearGradient>
            <filter id="shadow" x="-5%" y="-5%" width="110%" height="110%">
              <feDropShadow dx="2" dy="5" stdDeviation="4" floodOpacity="0.4"/>
            </filter>
          </defs>

          {/* Right swoop metal field */}
          <path d="M 490,0 Q 645,170 1000,340 L 1000,0 Z" fill="#E2E8F0" opacity="0.35" />
          
          {/* Metallic Red Accent ribbon */}
          <path d="M 490,-10 Q 645,165 1010,345" stroke="url(#swoopRed)" strokeWidth="18" fill="none" filter="url(#shadow)" />
          
          {/* Beveled Chrome/Silver Trim line */}
          <path d="M 488,-10 Q 643,160 1010,332" stroke="url(#swoopChrome)" strokeWidth="6" fill="none" />
        </svg>

        {/* ==========================================
           TOP PORTION CONTENT
           ========================================== */}
        <div className="grid grid-cols-12 gap-4 items-start z-10 w-full relative">
          
          {/* Top Left Layout: Logo + Grid (7 cols) */}
          <div className="col-span-7 flex flex-col gap-3">
            {/* Logo and Shop Name */}
            <div className="flex items-center gap-2.5">
              <img 
                src={logoUrl} 
                alt="Logo" 
                className="w-[54px] h-[44px] object-contain filter drop-shadow-[0_1.5px_3px_rgba(0,0,0,0.18)]" 
                referrerPolicy="no-referrer"
              />
              <div className="text-left">
                <h1 className="text-lg font-black tracking-tight text-neutral-900 leading-none" style={{ fontFamily: 'sans-serif' }}>
                  DHARA ENTERPRISES
                </h1>
                <p className="text-[7.5px] font-black text-neutral-600 tracking-[0.22em] uppercase mt-1.5 leading-none">
                  SALES <span className="text-neutral-400">|</span> SERVICE <span className="text-neutral-400">|</span> ACCESSORIES
                </p>
              </div>
            </div>

            {/* Grid of details */}
            <div className="grid grid-cols-2 border border-neutral-300/80 rounded-2xl overflow-hidden bg-white/30 backdrop-blur-[2px] shadow-xs divide-x divide-neutral-300/80">
              
              {/* Left Column of Grid */}
              <div className="divide-y divide-neutral-300/80">
                {/* Warranty No */}
                <div className="flex items-center gap-2 p-2 min-h-[46px]">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-b from-[#3A3B3C] to-[#1E1F20] border border-neutral-600/40 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.22),0_1px_2.5px_rgba(0,0,0,0.45)] flex items-center justify-center text-white shrink-0">
                    <ShieldCheck size={13} className="text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[7px] font-black text-[#FF1E27] tracking-wider leading-none mb-1 uppercase">WARRANTY NO.</p>
                    <p className="text-[10px] font-mono font-black text-neutral-900 truncate uppercase leading-none">{warrantyNo}</p>
                  </div>
                </div>

                {/* Invoice No */}
                <div className="flex items-center gap-2 p-2 min-h-[46px]">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-b from-[#3A3B3C] to-[#1E1F20] border border-neutral-600/40 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.22),0_1px_2.5px_rgba(0,0,0,0.45)] flex items-center justify-center text-white shrink-0">
                    <FileText size={13} className="text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[7px] font-black text-[#FF1E27] tracking-wider leading-none mb-1 uppercase">INVOICE NO.</p>
                    <p className="text-[10px] font-mono font-black text-neutral-900 truncate uppercase leading-none">{invoiceOrJobNo || 'N/A'}</p>
                  </div>
                </div>

                {/* Date of Purchase */}
                <div className="flex items-center gap-2 p-2 min-h-[46px]">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-b from-[#3A3B3C] to-[#1E1F20] border border-neutral-600/40 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.22),0_1px_2.5px_rgba(0,0,0,0.45)] flex items-center justify-center text-white shrink-0">
                    <Calendar size={13} className="text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[7px] font-black text-[#FF1E27] tracking-wider leading-none mb-1 uppercase">DATE OF PURCHASE</p>
                    <p className="text-[10px] font-mono font-black text-neutral-900 truncate leading-none">{startFormatted}</p>
                  </div>
                </div>
              </div>

              {/* Right Column of Grid */}
              <div className="divide-y divide-neutral-300/80">
                {/* Customer Name */}
                <div className="flex items-center gap-2 p-2 min-h-[46px]">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-b from-[#3A3B3C] to-[#1E1F20] border border-neutral-600/40 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.22),0_1px_2.5px_rgba(0,0,0,0.45)] flex items-center justify-center text-white shrink-0">
                    <User size={13} className="text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[7px] font-black text-[#FF1E27] tracking-wider leading-none mb-1 uppercase">CUSTOMER NAME</p>
                    <p className="text-[10px] font-black text-neutral-900 truncate uppercase leading-none">{customerName || 'WALK-IN CUSTOMER'}</p>
                  </div>
                </div>

                {/* Mobile Number */}
                <div className="flex items-center gap-2 p-2 min-h-[46px]">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-b from-[#3A3B3C] to-[#1E1F20] border border-neutral-600/40 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.22),0_1px_2.5px_rgba(0,0,0,0.45)] flex items-center justify-center text-white shrink-0">
                    <Phone size={13} className="text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[7px] font-black text-[#FF1E27] tracking-wider leading-none mb-1 uppercase">MOBILE NUMBER</p>
                    <p className="text-[10px] font-black text-neutral-900 truncate leading-none">{customerMobile || '98765 43210'}</p>
                  </div>
                </div>

                {/* Product */}
                <div className="flex items-center gap-2 p-2 min-h-[46px]">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-b from-[#3A3B3C] to-[#1E1F20] border border-neutral-600/40 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.22),0_1px_2.5px_rgba(0,0,0,0.45)] flex items-center justify-center text-white shrink-0">
                    <Smartphone size={13} className="text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[7px] font-black text-[#FF1E27] tracking-wider leading-none mb-1 uppercase">PRODUCT</p>
                    <p className="text-[9.5px] font-black text-neutral-900 leading-tight line-clamp-2 uppercase">{productName || 'SMARTPHONE'}</p>
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Top Right Layout: Title badge + Warranty Period + QR Code (5 cols) */}
          <div className="col-span-5 flex flex-col items-center gap-2 text-center pl-6">
            
            {/* Header Shield Check + WARRANTY CARD Text Row */}
            <div className="flex items-center justify-center gap-3 w-full mt-1">
              {/* Premium 3D Shield Badge SVG */}
              <svg viewBox="0 0 100 110" className="w-[38px] h-[41px] shrink-0 filter drop-shadow-[0_2px_4px_rgba(0,0,0,0.25)]">
                <defs>
                  <linearGradient id="shieldBg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2B2C2D" />
                    <stop offset="100%" stopColor="#141516" />
                  </linearGradient>
                  <linearGradient id="shieldBorder" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="50%" stopColor="#94A3B8" />
                    <stop offset="100%" stopColor="#1E293B" />
                  </linearGradient>
                </defs>
                <path d="M50,5 C78,13 85,25 85,55 C85,82 68,98 50,105 C32,98 15,82 15,55 C15,25 22,13 50,5 Z" fill="url(#shieldBg)" stroke="url(#shieldBorder)" strokeWidth="4.5" />
                <path d="M36,55 L46,65 L64,43" stroke="#FFFFFF" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                
                {/* 3 Stars Top */}
                <path d="M50,22 L51.5,25.5 L55,25.5 L52,27.5 L53.2,31 L50,29 L46.8,31 L48,27.5 L45,25.5 L48.5,25.5 Z" fill="#FFFFFF" />
                <path d="M33,27 L34.5,30.5 L38,30.5 L35,32.5 L36.2,36 L33,34 L29.8,36 L31,32.5 L28,30.5 L31.5,30.5 Z" fill="#FFFFFF" opacity="0.8" />
                <path d="M67,27 L68.5,30.5 L72,30.5 L69,32.5 L70.2,36 L67,34 L63.8,36 L65,32.5 L62,30.5 L65.5,30.5 Z" fill="#FFFFFF" opacity="0.8" />

                {/* 3 Stars Bottom */}
                <path d="M50,75 L51.5,78.5 L55,78.5 L52,80.5 L53.2,84 L50,82 L46.8,84 L48,80.5 L45,78.5 L48.5,78.5 Z" fill="#FFFFFF" />
                <path d="M33,70 L34.5,73.5 L38,73.5 L35,75.5 L36.2,79 L33,77 L29.8,79 L31,75.5 L28,73.5 L31.5,73.5 Z" fill="#FFFFFF" opacity="0.8" />
                <path d="M67,70 L68.5,73.5 L72,73.5 L69,75.5 L70.2,79 L67,77 L63.8,79 L65,75.5 L62,73.5 L65.5,73.5 Z" fill="#FFFFFF" opacity="0.8" />
              </svg>

              <div className="text-left">
                <h2 className="text-[17px] font-black text-neutral-900 tracking-[0.16em] leading-none font-sans">
                  WARRANTY
                </h2>
                <div className="flex items-center gap-1 mt-1">
                  <div className="h-[1.5px] w-4 bg-[#FF1E27] shrink-0" />
                  <span className="text-[13px] font-black text-[#FF1E27] tracking-[0.24em] leading-none uppercase">CARD</span>
                  <div className="h-[1.5px] w-4 bg-[#FF1E27] shrink-0" />
                </div>
              </div>
            </div>

            {/* Warranty Period & Expiries Row */}
            <div className="flex items-center gap-3 w-full justify-center mt-2.5">
              
              {/* Glossy Black Metal Warranty Period Box */}
              <div 
                className="bg-gradient-to-b from-[#2B2C2D] to-[#141516] border border-neutral-700/75 rounded-2xl p-2.5 shadow-xl flex flex-col items-center justify-center relative overflow-hidden select-none w-full max-w-[190px] h-[82px] shrink-0"
                style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
              >
                {/* Micro reflection sheen */}
                <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-transparent pointer-events-none" />
                <p className="text-[7px] font-black text-neutral-400 uppercase tracking-[0.15em] leading-none mb-1 z-10">WARRANTY PERIOD</p>
                
                <div className="flex items-baseline gap-1 z-10">
                  <span className="text-2xl font-black text-[#FF1E27] tracking-tighter drop-shadow-[0_0_6px_rgba(255,30,39,0.35)] leading-none">
                    {warrantyNum}
                  </span>
                  <span className="text-[10px] font-black text-white uppercase tracking-wider leading-none">
                    {warrantyUnit}
                  </span>
                </div>
                
                <p className="text-[6.5px] font-mono text-neutral-400 font-extrabold tracking-wider leading-none mt-2 z-10">
                  {startFormatted} TO {endFormatted}
                </p>
              </div>

              {/* SCAN TO VERIFY & QR CODE */}
              <div className="flex flex-col items-center gap-1 shrink-0">
                <span className="text-[6px] font-black text-neutral-700 uppercase tracking-widest leading-none">SCAN TO VERIFY</span>
                <div className="w-[72px] h-[72px] bg-white p-1.5 rounded-xl shadow-md flex items-center justify-center shrink-0 border border-neutral-300">
                  <QRCode
                    value={qrUrl}
                    size={300}
                    level="H"
                    style={{ height: 'auto', maxWidth: '100%', width: '100%' }}
                    bgColor="#FFFFFF"
                    fgColor="#000000"
                  />
                </div>
              </div>

            </div>

          </div>

        </div>

        {/* ==========================================
           MIDDLE ENGRAVED METAL HORIZONTAL GROOVE
           ========================================== */}
        <div className="w-full h-[2.5px] bg-gradient-to-r from-neutral-400/90 via-neutral-300/90 to-neutral-500/90 border-b border-white/50 my-2 z-10 relative" />

        {/* ==========================================
           BOTTOM PORTION CONTENT
           ========================================== */}
        <div className="grid grid-cols-12 gap-3 items-stretch z-10 w-full relative">
          
          {/* Bottom Left Panel: Terms & Conditions (covers 6 cols) */}
          <div className="col-span-6 flex flex-col gap-2.5 text-left pr-2">
            
            {/* Header: Slanted Red metallic badge */}
            <div 
              className="bg-gradient-to-r from-[#D32F2F] to-[#B71C1C] text-white py-1 px-4 text-[8px] font-black uppercase tracking-widest shadow-md inline-block w-fit"
              style={{
                clipPath: 'polygon(0% 0%, 93% 0%, 100% 100%, 0% 100%)'
              }}
            >
              WARRANTY TERMS & CONDITIONS
            </div>

            {/* List of T&C items */}
            <div className="space-y-1.5 pl-0.5">
              {tAndC.map((term, index) => {
                const Icon = tAndCIcons[index];
                return (
                  <div key={index} className="flex items-center gap-2">
                    <div className="w-5.5 h-5.5 rounded-md bg-gradient-to-b from-[#3A3B3C] to-[#1E1F20] border border-neutral-600/40 shadow-[inset_0_1px_1px_rgba(255,255,255,0.22),0_0.5px_1.5px_rgba(0,0,0,0.45)] flex items-center justify-center text-white shrink-0">
                      <Icon size={10} className="text-white" />
                    </div>
                    <p className="text-[8.5px] font-extrabold text-neutral-800 leading-tight">
                      {term}
                    </p>
                  </div>
                );
              })}
            </div>

          </div>

          {/* Solid Vertical Metal Groove Divider */}
          <div className="col-span-1 flex justify-center py-1">
            <div className="w-[1.5px] h-full bg-neutral-300/80 border-r border-white/50 shrink-0 self-stretch my-0.5" />
          </div>

          {/* Bottom Right Panel: Contact & Signature (covers 5 cols) */}
          <div className="col-span-5 flex flex-col justify-between pl-1 gap-2">
            
            {/* Logo + Dhara Enterprises */}
            <div className="flex items-center gap-2">
              <img 
                src={logoUrl} 
                alt="Logo" 
                className="w-8 h-6 object-contain filter drop-shadow-[0_1px_2px_rgba(0,0,0,0.15)]" 
                referrerPolicy="no-referrer"
              />
              <div className="text-left">
                <h3 className="text-[10px] font-black text-neutral-900 uppercase leading-none">
                  DHARA ENTERPRISES
                </h3>
              </div>
            </div>

            {/* Address, Phone, Email row list with red icons */}
            <div className="space-y-1">
              <div className="flex items-start gap-1.5 min-w-0">
                <MapPin size={9} className="text-[#FF1E27] shrink-0 mt-0.5" />
                <p className="text-[7.5px] font-bold text-neutral-700 leading-none truncate uppercase">
                  {branchAddress}
                </p>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <Phone size={9} className="text-[#FF1E27] shrink-0" />
                <p className="text-[7.5px] font-bold text-neutral-700 leading-none truncate uppercase">
                  {branchPhone}
                </p>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <Mail size={9} className="text-[#FF1E27] shrink-0" />
                <p className="text-[7.5px] font-bold text-neutral-700 leading-none truncate">
                  {branchEmail}
                </p>
              </div>
            </div>

            {/* Quality Badge & Signature row */}
            <div className="flex items-end justify-between gap-2 pt-1">
              
              {/* Sleek Black Quality Service box */}
              <div 
                className="bg-gradient-to-b from-[#2B2C2D] to-[#141516] border border-neutral-700/60 rounded-xl p-1.5 flex items-center gap-1.5 shadow-md shrink-0 w-full max-w-[125px]"
                style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
              >
                <div className="w-6.5 h-6.5 rounded-lg bg-neutral-800 border border-neutral-600/40 flex items-center justify-center text-white shrink-0 shadow-inner">
                  <Wrench size={11} className="text-white" />
                </div>
                <div className="text-left">
                  <p className="text-[5.5px] font-black text-white uppercase tracking-wider leading-none mb-0.5">WE ASSURE QUALITY</p>
                  <p className="text-[5.5px] font-black text-neutral-400 uppercase tracking-wider leading-none mb-1">SERVICE</p>
                  <div className="flex gap-0.5 leading-none">
                    {[1, 2, 3, 4, 5].map(i => (
                      <span key={i} className="text-[#FF1E27] text-[7px] leading-none">★</span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Authorized Signature section */}
              <div className="text-center flex flex-col items-center justify-end shrink-0 -mb-1">
                {/* Beautiful custom cursive handwritten signature */}
                <svg viewBox="0 0 100 35" className="w-[78px] h-[28px] text-neutral-800 drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.18)] select-none">
                  <path 
                    d="M 12,25 C 22,5 34,28 54,12 C 64,5 72,32 88,15 M 18,18 Q 42,2 58,26 T 82,16" 
                    stroke="currentColor" 
                    strokeWidth="2" 
                    fill="none" 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                  />
                </svg>
                <div className="w-[90px] h-[1px] bg-neutral-400/80 mt-1" />
                <span className="text-[5.5px] font-black text-neutral-500 uppercase tracking-wider mt-0.5 leading-none">
                  AUTHORIZED SIGNATURE
                </span>
              </div>

            </div>

          </div>

        </div>

        {/* ==========================================
           FOOTER DOUBLE SLANTED BANNER
           ========================================== */}
        <div className="h-9 w-full flex items-center justify-between relative overflow-hidden rounded-b-[24px] mt-2.5 shrink-0 z-10">
          
          {/* Red Slanted Left Banner */}
          <div 
            className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-[#D32F2F] to-[#B71C1C] flex items-center px-4 z-10"
            style={{
              width: '46%',
              clipPath: 'polygon(0 0, 92% 0, 100% 100%, 0 100%)',
              WebkitPrintColorAdjust: 'exact',
              printColorAdjust: 'exact'
            }}
          >
            <div className="flex items-center gap-1.5 text-white select-none">
              <ShieldCheck size={12} className="text-white animate-pulse" />
              <span className="text-[7.5px] font-black uppercase tracking-widest leading-none">
                DO NOT REMOVE OR DAMAGE THIS CARD
              </span>
            </div>
          </div>

          {/* Black Slanted Right Banner */}
          <div 
            className="absolute right-0 top-0 bottom-0 bg-gradient-to-r from-[#202122] to-[#0A0B0C] flex items-center justify-end px-4"
            style={{
              width: '58%',
              clipPath: 'polygon(8% 0, 100% 0, 100% 100%, 0 100%)',
              WebkitPrintColorAdjust: 'exact',
              printColorAdjust: 'exact'
            }}
          >
            <div className="flex items-center gap-3.5 text-white select-none">
              <div className="flex items-center gap-1">
                <span className="text-neutral-400 text-[8.5px]">🌐</span>
                <span className="text-[8px] font-extrabold tracking-wider text-neutral-300">
                  www.dharaenterprises.com
                </span>
              </div>
              <div className="h-3.5 w-[1.2px] bg-neutral-600" />
              <span className="text-[8px] font-black tracking-widest text-[#FF1E27] uppercase leading-none">
                THANK YOU FOR CHOOSING US!
              </span>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
};
