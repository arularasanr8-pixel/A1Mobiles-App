import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  X,
  CheckCircle2,
  Barcode as BarcodeIcon,
  User,
  Phone,
  Wrench,
  IndianRupee,
  UserCheck,
  Calendar,
  Clock,
  Smartphone,
  MessageCircle,
  FileText,
  Scan,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  Layers,
} from 'lucide-react';
import { ServiceRecord } from '../services/serviceLookup';
import ServiceBarcode from './ServiceBarcode';

interface ServiceDetailsFoundModalProps {
  isOpen: boolean;
  isLoading?: boolean;
  service?: ServiceRecord | null;
  error?: string | null;
  isNotFound?: boolean;
  scannedServiceId?: string;
  onClose: () => void;
  onScanAgain: () => void;
  onRetry?: () => void;
  onViewFullDetails?: (rawTxn: any) => void;
}

/**
 * Dynamic status badge styling matching Section 9:
 * Received -> Blue
 * Checking -> Orange
 * Repairing -> Purple
 * Ready -> Green
 * Failed -> Red
 * Delivered -> Dark green
 */
export function getStatusStyle(statusStr?: string) {
  const s = String(statusStr || '').toLowerCase().trim();

  if (s.includes('fail') || s.includes('unrepair') || s.includes('rwr') || s.includes('reject')) {
    return {
      label: 'Failed',
      bg: 'bg-rose-50',
      text: 'text-rose-700',
      border: 'border-rose-200',
      dot: 'bg-rose-500',
      gradient: 'from-rose-500 to-rose-600',
    };
  }
  if (s.includes('deliver') || s.includes('closed') || s.includes('collected')) {
    return {
      label: 'Delivered',
      bg: 'bg-emerald-100',
      text: 'text-emerald-900',
      border: 'border-emerald-300',
      dot: 'bg-emerald-700',
      gradient: 'from-emerald-700 to-emerald-800',
    };
  }
  if (s.includes('ready') || s.includes('complete') || s.includes('repaired')) {
    return {
      label: 'Ready',
      bg: 'bg-emerald-50',
      text: 'text-emerald-700',
      border: 'border-emerald-200',
      dot: 'bg-emerald-500',
      gradient: 'from-emerald-500 to-emerald-600',
    };
  }
  if (s.includes('repair') || s.includes('progress')) {
    return {
      label: 'Repairing',
      bg: 'bg-purple-50',
      text: 'text-purple-700',
      border: 'border-purple-200',
      dot: 'bg-purple-500',
      gradient: 'from-purple-500 to-purple-600',
    };
  }
  if (s.includes('check') || s.includes('inspect') || s.includes('diagnos') || s.includes('pending')) {
    return {
      label: 'Checking',
      bg: 'bg-amber-50',
      text: 'text-amber-700',
      border: 'border-amber-200',
      dot: 'bg-amber-500',
      gradient: 'from-amber-500 to-amber-600',
    };
  }
  if (s.includes('receive') || s.includes('new') || s.includes('book')) {
    return {
      label: 'Received',
      bg: 'bg-sky-50',
      text: 'text-sky-700',
      border: 'border-sky-200',
      dot: 'bg-sky-500',
      gradient: 'from-sky-500 to-sky-600',
    };
  }

  return {
    label: statusStr || 'Checking',
    bg: 'bg-slate-50',
    text: 'text-slate-700',
    border: 'border-slate-200',
    dot: 'bg-slate-500',
    gradient: 'from-slate-500 to-slate-600',
  };
}

export const ServiceDetailsFoundModal: React.FC<ServiceDetailsFoundModalProps> = ({
  isOpen,
  isLoading = false,
  service,
  error,
  isNotFound = false,
  scannedServiceId = '',
  onClose,
  onScanAgain,
  onRetry,
  onViewFullDetails,
}) => {
  if (!isOpen) return null;

  const activeServiceId = service?.serviceId || scannedServiceId || 'SRV260901';
  const statusStyle = getStatusStyle(service?.status);

  // Format clean 10-digit mobile number for display
  const rawPhone = String(service?.customerMobile || '').replace(/\D/g, '');
  const displayPhone = rawPhone.length === 10 ? `${rawPhone.slice(0, 5)} ${rawPhone.slice(5)}` : (service?.customerMobile || 'Not Provided');

  const handleCall = () => {
    if (rawPhone) {
      window.location.href = `tel:${rawPhone}`;
    }
  };

  const handleWhatsApp = () => {
    if (rawPhone) {
      const formatted = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
      const text = encodeURIComponent(
        `Hello ${service?.customerName || 'Customer'}, your device service (${activeServiceId}) at A1 MOBILES is currently in status: ${service?.status || 'Processing'}. Total: ₹${service?.amount || 0}.`
      );
      window.open(`https://wa.me/${formatted}?text=${text}`, '_blank');
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="w-full max-w-[400px] bg-gradient-to-b from-white via-white to-slate-50 rounded-[28px] shadow-[0_20px_50px_rgba(15,23,42,0.25),0_4px_16px_rgba(255,45,85,0.12)] border border-white flex flex-col overflow-hidden text-slate-800 my-auto select-none"
          style={{ minHeight: '480px', maxHeight: '92vh' }}
        >
          {/* ========================================================= */}
          {/* TOP APP BAR (Section 7)                                   */}
          {/* ========================================================= */}
          <div className="px-4 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between sticky top-0 z-30 shadow-xs">
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-slate-100/80 hover:bg-slate-200 active:scale-90 flex items-center justify-center text-slate-700 transition-all cursor-pointer"
              title="Go Back"
            >
              <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
            </button>

            <div className="text-center flex-1 px-2">
              <h2 className="text-[14.5px] font-black text-slate-900 tracking-tight leading-tight">
                Service Details
              </h2>
              <p className="text-[10px] font-semibold text-[#FF2D55] uppercase tracking-wider">
                A1 MOBILES
              </p>
            </div>

            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-slate-100/80 hover:bg-slate-200 active:scale-90 flex items-center justify-center text-slate-600 transition-all cursor-pointer"
              title="Close"
            >
              <X className="w-4.5 h-4.5 stroke-[2.2]" />
            </button>
          </div>

          {/* ========================================================= */}
          {/* CONTENT AREA                                              */}
          {/* ========================================================= */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 custom-scrollbar">
            {/* 1. LOADING STATE (Section 6) */}
            {isLoading && (
              <div className="py-16 flex flex-col items-center justify-center text-center space-y-3.5">
                <div className="relative">
                  <div className="w-14 h-14 rounded-full border-4 border-pink-100 border-t-[#FF2D55] animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center text-[#FF2D55]">
                    <Scan className="w-6 h-6 animate-pulse" />
                  </div>
                </div>
                <div>
                  <h3 className="text-[15px] font-black text-slate-900">Finding Service...</h3>
                  <p className="text-[11px] font-medium text-slate-500 mt-1">
                    Searching Firestore for <span className="font-chuck-noon font-bold">{activeServiceId}</span>
                  </p>
                </div>
              </div>
            )}

            {/* 2. NOT FOUND STATE (Section 14) */}
            {!isLoading && isNotFound && (
              <div className="py-8 flex flex-col items-center text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shadow-sm">
                  <AlertTriangle className="w-8 h-8 stroke-[2.2]" />
                </div>

                <div className="space-y-1.5 px-2">
                  <h3 className="text-[16px] font-black text-slate-900">Service Not Found</h3>
                  <p className="text-[12px] font-medium text-slate-600">
                    <span className="font-chuck-noon font-bold text-slate-800">{activeServiceId}</span> was not found in your service records.
                  </p>
                  <p className="text-[10.5px] text-slate-400">
                    Please verify that the barcode belongs to an existing service ticket.
                  </p>
                </div>

                <div className="w-full space-y-2 pt-2">
                  <button
                    onClick={onScanAgain}
                    className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E6005C] hover:from-[#E6005C] hover:to-[#CC0052] text-white rounded-xl text-[12.5px] font-bold shadow-[0_4px_14px_rgba(255,45,85,0.3)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Scan className="w-4 h-4" />
                    Scan Again
                  </button>

                  <button
                    onClick={onClose}
                    className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[12px] font-bold active:scale-[0.98] transition-all cursor-pointer"
                  >
                    Go Back
                  </button>
                </div>
              </div>
            )}

            {/* 3. FIREBASE / NETWORK ERROR (Section 15) */}
            {!isLoading && error && !isNotFound && (
              <div className="py-8 flex flex-col items-center text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shadow-sm">
                  <AlertTriangle className="w-8 h-8 stroke-[2.2]" />
                </div>

                <div className="space-y-1 px-2">
                  <h3 className="text-[15.5px] font-black text-slate-900">Unable to load service details</h3>
                  <p className="text-[11.5px] font-medium text-slate-600">
                    Please check your internet connection and try again.
                  </p>
                </div>

                <div className="w-full space-y-2 pt-2">
                  {onRetry && (
                    <button
                      onClick={onRetry}
                      className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E6005C] text-white rounded-xl text-[12.5px] font-bold shadow-[0_4px_14px_rgba(255,45,85,0.3)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Retry
                    </button>
                  )}

                  <button
                    onClick={onScanAgain}
                    className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[12px] font-bold active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Scan className="w-4 h-4" />
                    Scan Again
                  </button>
                </div>
              </div>
            )}

            {/* 4. SERVICE FOUND SCREEN (Sections 7, 8, 9, 10, 11, 12, 13) */}
            {!isLoading && service && !error && !isNotFound && (
              <>
                {/* Success Card at top */}
                <div className="p-3 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-emerald-500/10 border border-emerald-500/30 flex items-center justify-between shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-emerald-500 flex items-center justify-center text-white shadow-xs">
                      <CheckCircle2 className="w-4.5 h-4.5 stroke-[2.6]" />
                    </div>
                    <div>
                      <h4 className="text-[12px] font-black text-emerald-950 leading-tight">
                        Service Details Found
                      </h4>
                      <p className="text-[10px] text-emerald-700 font-semibold">
                        Verified from Firestore records
                      </p>
                    </div>
                  </div>

                  <span className={`px-2.5 py-1 rounded-full text-[10.5px] font-black border uppercase tracking-wider ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border} flex items-center gap-1.5 shadow-xs`}>
                    <span className={`w-2 h-2 rounded-full ${statusStyle.dot} animate-pulse`} />
                    {statusStyle.label}
                  </span>
                </div>

                {/* 6 Key Verified Service Details Highlight Card */}
                <div className="bg-gradient-to-br from-slate-50 via-white to-pink-50/30 rounded-2xl p-3 border border-pink-100 shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-pink-100/60">
                    <div className="flex items-center gap-1.5">
                      <BarcodeIcon className="w-4 h-4 text-[#FF2D55]" />
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">Service Intake Info</span>
                    </div>
                    <span className="font-chuck-noon text-[13px] font-bold text-[#FF2D55] tracking-wider bg-pink-50 px-2.5 py-0.5 rounded-lg border border-pink-200 shadow-2xs">
                      {activeServiceId}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-left">
                    {/* 1. Date */}
                    <div className="bg-white/90 p-2 rounded-xl border border-slate-100 shadow-2xs">
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                        <Calendar className="w-3 h-3 text-[#FF2D55]" />
                        <span>Date</span>
                      </div>
                      <span className="text-[12px] font-bold text-slate-800 block truncate">
                        {service.date || 'Today'} {service.time ? `• ${service.time}` : ''}
                      </span>
                    </div>

                    {/* 2. Customer Name */}
                    <div className="bg-white/90 p-2 rounded-xl border border-slate-100 shadow-2xs">
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                        <User className="w-3 h-3 text-slate-400" />
                        <span>Customer</span>
                      </div>
                      <span className="text-[12px] font-bold text-slate-900 block truncate">
                        {service.customerName || 'Walk-in Customer'}
                      </span>
                    </div>

                    {/* 3. Mobile Model */}
                    <div className="bg-white/90 p-2 rounded-xl border border-slate-100 shadow-2xs">
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                        <Smartphone className="w-3 h-3 text-slate-400" />
                        <span>Mobile Model</span>
                      </div>
                      <span className="text-[12px] font-black text-slate-900 block truncate">
                        {service.model || [service.brand, service.model].filter(Boolean).join(' ') || 'Mobile Device'}
                      </span>
                    </div>

                    {/* 4. Technician */}
                    <div className="bg-white/90 p-2 rounded-xl border border-slate-100 shadow-2xs">
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                        <UserCheck className="w-3 h-3 text-slate-400" />
                        <span>Technician</span>
                      </div>
                      <span className="text-[12px] font-bold text-slate-800 block truncate">
                        {service.technician || service.staffName || 'Staff'}
                      </span>
                    </div>

                    {/* 5. Problem (Full Width) */}
                    <div className="col-span-2 bg-white/90 p-2 rounded-xl border border-slate-100 shadow-2xs">
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                        <Wrench className="w-3 h-3 text-[#FF2D55]" />
                        <span>Problem / Complaint</span>
                      </div>
                      <span className="text-[12px] font-bold text-slate-900 block">
                        {service.problem || service.customerComplaint || 'General Service'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Section 10: Genuine CODE_128 Scannable Barcode Card */}
                <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-xs flex flex-col items-center justify-center">
                  <div className="flex items-center gap-1.5 mb-1.5 text-slate-400">
                    <BarcodeIcon className="w-3.5 h-3.5 text-[#FF2D55]" />
                    <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-500">
                      Official Service Barcode (Code 128)
                    </span>
                  </div>

                  {/* High contrast black on white genuine scannable barcode */}
                  <div className="bg-white p-2 rounded-xl border border-slate-200 flex flex-col items-center justify-center w-full">
                    <ServiceBarcode
                      serviceId={activeServiceId}
                      width={1.5}
                      height={46}
                      fontSize={12}
                      displayValue={true}
                    />
                  </div>
                </div>

                {/* Section 8: Complete Service Details Table Rows */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden divide-y divide-slate-100">
                  {/* SERVICE ID */}
                  <div className="p-3 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                    <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <BarcodeIcon className="w-3.5 h-3.5 text-[#FF2D55]" />
                      SERVICE ID
                    </span>
                    <span className="font-chuck-noon text-[13px] font-bold text-slate-900 tracking-wider bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                      {activeServiceId}
                    </span>
                  </div>

                  {/* DATE & TIME */}
                  <div className="p-3 flex items-center justify-between text-[11px] hover:bg-slate-50/60 transition-colors">
                    <span className="flex items-center gap-2 font-semibold text-slate-500">
                      <Calendar className="w-3.5 h-3.5 text-[#FF2D55]" />
                      SERVICE DATE
                    </span>
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <span>{service.date || 'Today'}</span>
                      <span className="text-slate-300">•</span>
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{service.time || ''}</span>
                    </span>
                  </div>

                  {/* CUSTOMER NAME */}
                  <div className="p-3 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                    <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      CUSTOMER NAME
                    </span>
                    <span className="text-[12.5px] font-bold text-slate-900 truncate max-w-[170px]">
                      {service.customerName || 'Walk-in Customer'}
                    </span>
                  </div>

                  {/* CUSTOMER MOBILE (Clickable to dialer) */}
                  <div className="p-3 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                    <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      CUSTOMER MOBILE
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleCall}
                        className="text-[12.5px] font-black text-[#FF2D55] hover:underline font-mono flex items-center gap-1 cursor-pointer bg-pink-50 hover:bg-pink-100 px-2 py-0.5 rounded-lg border border-pink-200 transition-colors"
                        title="Click to dial customer"
                      >
                        <Phone className="w-3 h-3 text-[#FF2D55]" />
                        {displayPhone}
                      </button>
                    </div>
                  </div>

                  {/* MOBILE MODEL */}
                  <div className="p-3 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                    <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                      MOBILE MODEL
                    </span>
                    <span className="text-[12px] font-bold text-slate-900 truncate max-w-[170px]">
                      {service.model || [service.brand, service.model].filter(Boolean).join(' ') || 'Mobile Device'}
                    </span>
                  </div>

                  {/* PROBLEM */}
                  <div className="p-3 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                    <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <Wrench className="w-3.5 h-3.5 text-slate-400" />
                      PROBLEM
                    </span>
                    <span className="text-[12px] font-bold text-slate-900 truncate max-w-[170px]">
                      {service.problem || service.customerComplaint || 'General Service'}
                    </span>
                  </div>

                  {/* TECHNICIAN */}
                  <div className="p-3 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                    <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                      TECHNICIAN
                    </span>
                    <span className="text-[12px] font-bold text-slate-800">
                      {service.technician || service.staffName || 'Staff'}
                    </span>
                  </div>

                  {/* REPAIR RESULT */}
                  <div className="p-3 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                    <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#FF2D55]" />
                      REPAIR RESULT
                    </span>
                    <span className="text-[11.5px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                      {service.repairResult || 'Not Decided Yet'}
                    </span>
                  </div>

                  {/* AMOUNT, ADVANCE, BALANCE */}
                  <div className="p-3 bg-slate-50/50 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                        <IndianRupee className="w-3.5 h-3.5 text-[#FF2D55]" />
                        TOTAL AMOUNT
                      </span>
                      <span className="text-[14px] font-black text-[#FF2D55] font-mono">
                        ₹{service.amount || 0}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 pl-5.5">Advance Paid:</span>
                      <span className="font-bold text-slate-700 font-mono">₹{service.advance || 0}</span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-dashed border-slate-200">
                      <span className="font-bold text-slate-700 pl-5.5">Balance Due:</span>
                      <span className={`font-black font-mono ${(service.balance || 0) > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                        ₹{service.balance || 0}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Section 11 & 12: Action buttons for Phone & WhatsApp */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={handleCall}
                    disabled={!rawPhone}
                    className={`py-2.5 px-3 rounded-xl border flex items-center justify-center gap-1.5 text-[11.5px] font-bold transition-all ${
                      rawPhone
                        ? 'bg-white hover:bg-pink-50 text-[#FF2D55] border-pink-200 shadow-xs active:scale-95 cursor-pointer'
                        : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call Customer
                  </button>

                  <button
                    onClick={handleWhatsApp}
                    disabled={!rawPhone}
                    className={`py-2.5 px-3 rounded-xl border flex items-center justify-center gap-1.5 text-[11.5px] font-bold transition-all ${
                      rawPhone
                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 shadow-xs active:scale-95 cursor-pointer'
                        : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    WhatsApp
                  </button>
                </div>

                {/* Section 13: View Full Details (Opens complete Job Sheet modal) */}
                <button
                  onClick={() => {
                    if (onViewFullDetails) {
                      onViewFullDetails(service.rawTxn || service);
                    }
                  }}
                  className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E6005C] hover:from-[#E6005C] hover:to-[#CC0052] text-white rounded-xl text-[12.5px] font-bold shadow-[0_4px_14px_rgba(255,45,85,0.3)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer mt-1"
                >
                  <FileText className="w-4 h-4 stroke-[2.2]" />
                  View Full Details
                </button>

                {/* Section 19: Scan Another Service */}
                <button
                  onClick={onScanAgain}
                  className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[12px] font-bold active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Scan className="w-4 h-4 text-[#FF2D55]" />
                  Scan Another Service
                </button>
              </>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default ServiceDetailsFoundModal;
