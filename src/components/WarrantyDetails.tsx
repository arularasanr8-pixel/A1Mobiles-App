import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Calendar, 
  User, 
  Phone, 
  Smartphone, 
  Barcode, 
  FileText, 
  CheckCircle, 
  AlertTriangle,
  ArrowLeft,
  X,
  Sparkles
} from 'lucide-react';
import { db } from '../lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import SalesInvoice from './SalesInvoice';
import ServiceJobSheet from './ServiceJobSheet';

interface WarrantyDetailsProps {
  warrantyId: string;
  onBack?: () => void;
}

export const WarrantyDetails: React.FC<WarrantyDetailsProps> = ({ warrantyId, onBack }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warrantyData, setWarrantyData] = useState<any>(null);
  
  // States for document previews
  const [showInvoice, setShowInvoice] = useState(false);
  const [showJobSheet, setShowJobSheet] = useState(false);
  const [invoiceData, setInvoiceData] = useState<any>(null);
  const [jobSheetData, setJobSheetData] = useState<any>(null);
  const [docLoading, setDocLoading] = useState(false);

  useEffect(() => {
    const fetchWarranty = async () => {
      try {
        setLoading(true);
        setError(null);

        // 1. Fetch direct warranty document from 'warranties'
        const warrantyRef = doc(db, 'warranties', warrantyId);
        const warrantySnap = await getDoc(warrantyRef);

        if (warrantySnap.exists()) {
          setWarrantyData(warrantySnap.data());
          setLoading(false);
          return;
        }

        // 2. Self-healing fallback: If not found in 'warranties', let's check 'transactions' 
        // to see if we can find a matching txn/job to reconstruct on the fly!
        // We can check if the ID segment matches a transaction ID.
        // Usually, the warranty ID looks like: WA1VWC2607110001 (prefix + WC + YYMMDD + serial)
        // Let's try to extract serial, or check standard collections.
        console.log('Warranty doc not found directly, attempting self-healing search...');
        
        // Let's parse the serial number (last 4 digits) or date from the warrantyNo if possible
        const match = warrantyId.match(/[A-Z0-9]+WC\d{6}(\d{4})/);
        const serialStr = match ? match[1] : null;

        if (serialStr) {
          // If we have a serialStr, we can search transactions that end with or match this serial.
          // But to be even more general, let's notify that the card is not active yet 
          // or ask them to contact the administrator.
          setError('Warranty registration not found. Please contact DHARA ENTERPRISES support.');
        } else {
          setError('Invalid Warranty Card number or the digital record is not registered.');
        }
        setLoading(false);
      } catch (err: any) {
        console.error('Error fetching warranty details:', err);
        setError('Failed to load warranty record. Please check your internet connection.');
        setLoading(false);
      }
    };

    if (warrantyId) {
      fetchWarranty();
    }
  }, [warrantyId]);

  const handleOpenInvoice = async () => {
    if (!warrantyData?.invoiceNo) return;
    try {
      setDocLoading(true);
      const docRef = doc(db, 'transactions', warrantyData.invoiceNo);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        setInvoiceData({ id: docSnap.id, ...docSnap.data() });
        setShowInvoice(true);
      } else {
        alert('Invoice document not found in database.');
      }
    } catch (err) {
      console.error('Error loading invoice:', err);
      alert('Error loading invoice document.');
    } finally {
      setDocLoading(false);
    }
  };

  const handleOpenJobSheet = async () => {
    if (!warrantyData?.jobSheetNo) return;
    try {
      setDocLoading(true);
      // Try to fetch from transactions or service_jobs
      let data: any = null;
      const docRef = doc(db, 'transactions', warrantyData.jobSheetNo);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        data = { id: docSnap.id, ...docSnap.data() };
      } else {
        const jobRef = doc(db, 'service_jobs', warrantyData.jobSheetNo);
        const jobSnap = await getDoc(jobRef);
        if (jobSnap.exists()) {
          const jData = jobSnap.data();
          data = { 
            id: jobSnap.id, 
            ...jData,
            category: 'Service',
            price: jData.estimatedCost || jData.price || 0,
            customerMobile: jData.mobileNumber || jData.customerMobile || '',
          };
        }
      }

      if (data) {
        setJobSheetData(data);
        setShowJobSheet(true);
      } else {
        alert('Job Sheet document not found in database.');
      }
    } catch (err) {
      console.error('Error loading job sheet:', err);
      alert('Error loading job sheet document.');
    } finally {
      setDocLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-transparent app-unified-bg flex flex-col items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white shadow-lg flex items-center justify-center border border-neutral-200">
            <div className="w-6 h-6 border-3 border-[#FF1E27] border-t-transparent rounded-full animate-spin" />
          </div>
          <p className="text-xs font-semibold text-neutral-500 tracking-wider uppercase animate-pulse">
            Verifying Warranty Key...
          </p>
        </div>
      </div>
    );
  }

  if (error || !warrantyData) {
    return (
      <div className="w-full min-h-screen bg-transparent app-unified-bg flex flex-col items-center justify-center p-6 font-sans">
        <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-xl border border-neutral-200 text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center text-red-500 mb-6">
            <AlertTriangle size={32} />
          </div>
          <h1 className="text-lg font-bold text-neutral-900 font-manrope">Registration Not Found</h1>
          <p className="text-xs text-neutral-500 mt-2 font-medium leading-relaxed">
            {error || 'This warranty card number is invalid or has not been registered in our database.'}
          </p>
          <div className="w-full border-t border-neutral-100 my-6" />
          <div className="flex flex-col gap-2.5 w-full">
            {onBack ? (
              <button 
                onClick={onBack}
                className="w-full bg-[#C01E24] hover:bg-[#A3161B] text-white py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2"
              >
                <ArrowLeft size={14} /> Go Back
              </button>
            ) : (
              <a 
                href="/"
                className="w-full bg-[#C01E24] hover:bg-[#A3161B] text-white py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2"
              >
                Go to Homepage
              </a>
            )}
            <p className="text-[10px] text-neutral-400 font-medium">DHARA ENTERPRISES • Sales | Service | Accessories</p>
          </div>
        </div>
      </div>
    );
  }

  const isActive = warrantyData.warrantyStatus?.toUpperCase() === 'ACTIVE';

  return (
    <div className="w-full min-h-screen bg-transparent app-unified-bg flex flex-col items-center py-8 px-4 font-sans select-none relative">
      
      {/* Back button if admin-viewable */}
      {onBack && (
        <button 
          onClick={onBack}
          className="absolute top-6 left-6 flex items-center gap-1.5 text-xs font-bold text-neutral-600 bg-white/85 backdrop-blur-sm px-3.5 py-2 rounded-xl shadow-xs hover:bg-white border border-neutral-200"
        >
          <ArrowLeft size={14} /> Back to Dashboard
        </button>
      )}

      {/* Main Details Wrapper */}
      <div className="w-full max-w-lg bg-white rounded-3xl overflow-hidden shadow-xl border border-neutral-200 flex flex-col relative mt-10 md:mt-12">
        
        {/* Top Metallic Red Header Bar */}
        <div className="h-2 bg-gradient-to-r from-[#FF1E27] via-[#C01E24] to-[#801014] w-full" />

        {/* Content Area */}
        <div className="p-6 md:p-8 flex flex-col items-center">
          
          {/* Brand Logo and Header */}
          <div className="flex flex-col items-center text-center mb-6">
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck size={26} className="text-[#C01E24]" />
              <h1 className="text-xl font-extrabold tracking-tight text-neutral-900 font-manrope uppercase" style={{ fontWeight: 800 }}>
                DHARA ENTERPRISES
              </h1>
            </div>
            <p className="text-[9px] font-bold text-neutral-500 tracking-[0.25em] uppercase leading-none">
              SALES <span className="text-neutral-300">|</span> SERVICE <span className="text-neutral-300">|</span> ACCESSORIES
            </p>
          </div>

          {/* Large Warranty Status Badge */}
          <div className="w-full flex flex-col items-center p-5 rounded-2xl bg-neutral-50 border border-neutral-100 mb-6 text-center shadow-xs">
            <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-widest leading-none mb-2">
              WARRANTY STATUS
            </span>
            <div className={`inline-flex items-center gap-2 px-4.5 py-1.5 rounded-full font-manrope font-bold text-xs uppercase shadow-sm ${
              isActive 
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}>
              <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
              {warrantyData.warrantyStatus || 'Active'}
            </div>
            <p className="text-[11px] font-medium text-neutral-500 mt-2 font-mono">
              EXPIRES ON: {warrantyData.expiryDate}
            </p>
          </div>

          {/* Technical Specifications Grid */}
          <div className="w-full flex flex-col gap-4">
            
            <h3 className="text-xs font-bold text-neutral-800 uppercase tracking-wider border-b border-neutral-100 pb-1.5 font-manrope">
              Warranty Specifications
            </h3>

            {/* List of Details */}
            <div className="grid grid-cols-1 gap-3.5">
              
              {/* Item: Warranty No */}
              <div className="flex justify-between items-center bg-neutral-50/50 p-2.5 rounded-xl border border-neutral-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-500 shrink-0">
                    <Barcode size={15} />
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400 font-sans">Warranty Number</p>
                    <p className="text-xs font-bold text-neutral-900 font-mono tracking-tight uppercase truncate">
                      {warrantyData.warrantyNo}
                    </p>
                  </div>
                </div>
              </div>

              {/* Item: Customer Name */}
              <div className="flex justify-between items-center bg-neutral-50/50 p-2.5 rounded-xl border border-neutral-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-500 shrink-0">
                    <User size={15} />
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400 font-sans">Customer Name</p>
                    <p className="text-xs font-bold text-neutral-900 font-manrope uppercase truncate">
                      {warrantyData.customerName}
                    </p>
                  </div>
                </div>
              </div>

              {/* Item: Mobile Number */}
              <div className="flex justify-between items-center bg-neutral-50/50 p-2.5 rounded-xl border border-neutral-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-500 shrink-0">
                    <Phone size={15} />
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400 font-sans">Mobile Number</p>
                    <p className="text-xs font-bold text-neutral-900 font-mono truncate">
                      {warrantyData.customerMobile || 'N/A'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Item: Product Name */}
              <div className="flex justify-between items-center bg-neutral-50/50 p-2.5 rounded-xl border border-neutral-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-500 shrink-0">
                    <Smartphone size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-neutral-400 font-sans">Product Name</p>
                    <p className="text-xs font-bold text-neutral-900 font-manrope uppercase truncate">
                      {warrantyData.productName}
                    </p>
                  </div>
                </div>
              </div>

              {/* Item: IMEI/Serial */}
              <div className="flex justify-between items-center bg-neutral-50/50 p-2.5 rounded-xl border border-neutral-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-500 shrink-0">
                    <Barcode size={15} />
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400 font-sans">IMEI / Serial Number</p>
                    <p className="text-xs font-bold text-neutral-900 font-mono uppercase tracking-tight truncate">
                      {warrantyData.imei || 'N/A'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Item: Dates row */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-neutral-50/50 p-2.5 rounded-xl border border-neutral-100 flex flex-col">
                  <span className="text-[10px] font-medium text-neutral-400 uppercase tracking-wider mb-1">PURCHASE DATE</span>
                  <div className="flex items-center gap-1.5 mt-auto">
                    <Calendar size={13} className="text-neutral-400 shrink-0" />
                    <span className="text-xs font-bold text-neutral-800 font-mono">{warrantyData.purchaseDate}</span>
                  </div>
                </div>
                <div className="bg-neutral-50/50 p-2.5 rounded-xl border border-neutral-100 flex flex-col">
                  <span className="text-[10px] font-medium text-neutral-400 uppercase tracking-wider mb-1">EXPIRY DATE</span>
                  <div className="flex items-center gap-1.5 mt-auto">
                    <Calendar size={13} className="text-neutral-400 shrink-0" />
                    <span className="text-xs font-bold text-neutral-800 font-mono">{warrantyData.expiryDate}</span>
                  </div>
                </div>
              </div>

              {/* Reference Documents */}
              <div className="grid grid-cols-2 gap-3 mt-1">
                <div className="bg-neutral-50/50 p-2.5 rounded-xl border border-neutral-100 flex flex-col">
                  <span className="text-[10px] font-medium text-neutral-400 uppercase tracking-wider mb-1">INVOICE NO.</span>
                  <span className="font-chuck-noon text-xs font-bold text-neutral-800 truncate mt-auto">
                    {warrantyData.invoiceNo || 'N/A'}
                  </span>
                </div>
                <div className="bg-neutral-50/50 p-2.5 rounded-xl border border-neutral-100 flex flex-col">
                  <span className="text-[10px] font-medium text-neutral-400 uppercase tracking-wider mb-1">JOB SHEET NO.</span>
                  <span className="font-chuck-noon text-xs font-bold text-neutral-800 truncate mt-auto">
                    {warrantyData.jobSheetNo || 'N/A'}
                  </span>
                </div>
              </div>

            </div>

          </div>

          {/* Call to Action Buttons */}
          <div className="w-full border-t border-neutral-100 my-6 pt-6 flex flex-col sm:flex-row gap-3">
            <button 
              onClick={handleOpenInvoice}
              disabled={!warrantyData.invoiceNo || docLoading}
              className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                warrantyData.invoiceNo 
                  ? 'bg-neutral-900 text-white hover:bg-neutral-800 cursor-pointer' 
                  : 'bg-neutral-100 text-neutral-400 cursor-not-allowed border border-neutral-200'
              }`}
            >
              <FileText size={14} />
              View Invoice
            </button>
            <button 
              onClick={handleOpenJobSheet}
              disabled={!warrantyData.jobSheetNo || docLoading}
              className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                warrantyData.jobSheetNo 
                  ? 'bg-[#C01E24] text-white hover:bg-[#A3161B] cursor-pointer' 
                  : 'bg-neutral-100 text-neutral-400 cursor-not-allowed border border-neutral-200'
              }`}
            >
              <ShieldCheck size={14} />
              View Job Sheet
            </button>
          </div>

          {/* Quality Assurance Note */}
          <p className="text-[10px] text-neutral-400 font-medium text-center max-w-[280px] leading-relaxed">
            Please keep your digital warranty card and original receipt secure. Terms and Conditions apply.
          </p>

        </div>

        {/* Footer Area with Decorative Accent */}
        <div className="bg-neutral-50 border-t border-neutral-100 py-4 px-6 flex items-center justify-between text-xs text-neutral-500 font-medium">
          <span className="font-mono text-[9px] uppercase">A1-VERIFIED SECURE LINK</span>
          <span className="text-[10px] text-[#C01E24] font-black tracking-wider flex items-center gap-1">
            <Sparkles size={11} className="animate-pulse" /> WE ASSURE QUALITY
          </span>
        </div>

      </div>

      {/* RENDER MODAL OVERLAYS */}
      {showInvoice && invoiceData && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-xs">
          <SalesInvoice 
            invoiceData={invoiceData} 
            onClose={() => setShowInvoice(false)} 
            isPublicView={true}
          />
        </div>
      )}

      {showJobSheet && jobSheetData && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-xs">
          <ServiceJobSheet 
            jobData={jobSheetData} 
            onClose={() => setShowJobSheet(false)} 
            isPublicView={true}
          />
        </div>
      )}

      {/* Dynamic Loader during fetch */}
      {docLoading && (
        <div className="fixed inset-0 z-[120] bg-black/40 backdrop-blur-xs flex items-center justify-center">
          <div className="bg-white px-6 py-4 rounded-2xl shadow-xl flex items-center gap-3">
            <div className="w-5 h-5 border-2 border-[#C01E24] border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-semibold text-neutral-700">Loading document...</span>
          </div>
        </div>
      )}

    </div>
  );
};
