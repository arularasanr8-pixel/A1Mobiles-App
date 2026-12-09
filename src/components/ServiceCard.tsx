import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar,
  Clock,
  User,
  Wrench,
  ChevronRight,
  Phone,
  CheckCircle2,
  Inbox,
  Package,
  XCircle,
  MoreVertical,
  Pencil,
  Activity,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { VerticalTicketBarcode } from './ServiceBarcode';
import { DeliveredStampSeal } from './DeliveredStampSeal';
import { ReturnStampSeal } from './ReturnStampSeal';

export type ServiceStatusType =
  | 'Received'
  | 'Checking'
  | 'Repairing'
  | 'Ready'
  | 'Return'
  | 'Failed'
  | 'Delivered'
  | 'Cancelled';

export interface ServiceCardProps {
  serviceId?: string;
  customerName?: string;
  customerPhone?: string;
  deviceModel?: string;
  complaint?: string;
  serviceDate?: string;
  serviceTime?: string;
  technicianName?: string;
  status?: ServiceStatusType | string;
  repairResult?: string;
  amount?: number | string;
  onClick?: () => void;
  onCallClick?: (phone: string) => void;
  onOptionsClick?: (e: React.MouseEvent) => void;
  isOptionsOpen?: boolean;
  onEdit?: () => void;
  onStatusChange?: (newStatus: string) => void;
  onStatusClick?: (e: React.MouseEvent) => void;
  onDelete?: () => void;
  onCloseMenu?: () => void;
  onBarcodeClick?: (serviceId: string) => void;
  className?: string;
}

export function normalizeServiceStatus(statusStr?: string): ServiceStatusType {
  const s = String(statusStr || '').toLowerCase().trim();
  if (s.includes('fail')) {
    return 'Failed';
  }
  if (s.includes('return') || s.includes('ret') || s.includes('rwr') || s.includes('unrepair') || s.includes('reject') || s.includes('not fix')) {
    return 'Return';
  }
  if (s.includes('cancel')) {
    return 'Cancelled';
  }
  if (s.includes('deliver') || s.includes('closed') || s.includes('collected') || s.includes('handed')) {
    return 'Delivered';
  }
  if (s.includes('ready') || s.includes('completed') || s.includes('repaired') || s.includes('complete')) {
    return 'Ready';
  }
  if (s.includes('repair') || s.includes('in progress') || s.includes('in_progress') || s.includes('progress') || s.includes('working')) {
    return 'Repairing';
  }
  if (s.includes('check') || s.includes('inspect') || s.includes('diagnos') || s.includes('pending') || s.includes('waiting')) {
    return 'Checking';
  }
  if (s.includes('receive') || s.includes('new') || s.includes('booked') || s.includes('created')) {
    return 'Received';
  }
  return 'Received';
}

const ticketPathCache = new Map<string, string>();

const getTicketPath = (w: number, h: number) => {
  const rCorner = 6.5;
  const rTear = 4.2;
  const xTear = 48;
  const rScallop = 3.2;
  const scallopStep = 14;

  let d = `M ${rCorner} 0 `;
  d += `L ${xTear - rTear} 0 `;
  d += `A ${rTear} ${rTear} 0 0 0 ${xTear + rTear} 0 `;
  d += `L ${w - rCorner} 0 `;
  d += `A ${rCorner} ${rCorner} 0 0 0 ${w} ${rCorner} `;

  const availableH = h - 2 * rCorner;
  const numScallops = Math.floor(availableH / scallopStep);
  const startY = (h - (numScallops - 1) * scallopStep) / 2;

  let currentY = rCorner;
  for (let i = 0; i < numScallops; i++) {
    const scY = startY + i * scallopStep;
    const yTop = scY - rScallop;
    const yBottom = scY + rScallop;
    if (yTop > currentY && yBottom < h - rCorner) {
      d += `L ${w} ${yTop} `;
      d += `A ${rScallop} ${rScallop} 0 0 0 ${w} ${yBottom} `;
      currentY = yBottom;
    }
  }
  d += `L ${w} ${h - rCorner} `;
  d += `A ${rCorner} ${rCorner} 0 0 0 ${w - rCorner} ${h} `;
  d += `L ${xTear + rTear} ${h} `;
  d += `A ${rTear} ${rTear} 0 0 0 ${xTear - rTear} ${h} `;
  d += `L ${rCorner} ${h} `;
  d += `A ${rCorner} ${rCorner} 0 0 0 0 ${h - rCorner} `;

  currentY = h - rCorner;
  for (let i = numScallops - 1; i >= 0; i--) {
    const scY = startY + i * scallopStep;
    const yBottom = scY + rScallop;
    const yTop = scY - rScallop;
    if (yBottom < currentY && yTop > rCorner) {
      d += `L 0 ${yBottom} `;
      d += `A ${rScallop} ${rScallop} 0 0 0 0 ${yTop} `;
      currentY = yTop;
    }
  }
  d += `L 0 ${rCorner} `;
  d += `A ${rCorner} ${rCorner} 0 0 0 ${rCorner} 0 Z`;

  return d;
};

export function getCachedTicketPath(w: number, h: number): string {
  const key = `${w}x${h}`;
  const hit = ticketPathCache.get(key);
  if (hit) return hit;
  const path = getTicketPath(w, h);
  ticketPathCache.set(key, path);
  return path;
}

/**
 * Extracts the dynamic serial number from a Service ID for the center card watermark.
 * Examples:
 * - "SRV261182"  -> "82"   (YYMM = 2611, Serial = 82)
 * - "SRV2611180" -> "180"  (YYMM = 2611, Serial = 180)
 * - "SRV261105"  -> "05"   (YYMM = 2611, Serial = 05)
 */
export function extractServiceSerialNumber(serviceId?: string): string {
  if (!serviceId) return '';
  const raw = String(serviceId).trim().toUpperCase();
  const withoutPrefix = raw
    .replace(/^(?:SRV|SR|SV|JS|JOB)[\-_]?/i, '')
    .replace(/[A-Z]+$/i, '')
    .replace(/\D/g, '');

  if (!withoutPrefix) return '';

  let serialRaw = withoutPrefix;

  if (withoutPrefix.length >= 5) {
    const mm = parseInt(withoutPrefix.slice(2, 4), 10);
    // If 8+ digits with YYMMDD prefix (e.g. SRV26112801 -> YYMM=2611, DD=28, Seq=01)
    if (withoutPrefix.length >= 8 && mm >= 1 && mm <= 12) {
      const dd = parseInt(withoutPrefix.slice(4, 6), 10);
      if (dd >= 1 && dd <= 31) {
        serialRaw = withoutPrefix.slice(6);
      } else {
        serialRaw = withoutPrefix.slice(4);
      }
    } else if (mm >= 1 && mm <= 12) {
      // Standard SRV + YYMM (4 digits) + Serial (e.g. SRV261182 -> 82, SRV2611180 -> 180)
      serialRaw = withoutPrefix.slice(4);
    } else {
      serialRaw = withoutPrefix.slice(4);
    }
  }

  // Strip extra leading zeros while keeping 2-digit serials like "01".."09" or "82" or "180"
  return serialRaw.replace(/^0+(?=\d{2,})/, '') || serialRaw;
}

export const ServiceCard: React.FC<ServiceCardProps> = React.memo(({
  serviceId = '',
  customerName = 'Customer',
  customerPhone = '',
  deviceModel = 'Device',
  complaint = 'No complaint specified',
  serviceDate = '',
  serviceTime = '',
  technicianName = 'Unassigned',
  status = 'Checking',
  repairResult,
  amount = 0,
  onClick,
  onCallClick,
  onOptionsClick,
  isOptionsOpen = false,
  onEdit,
  onStatusChange,
  onStatusClick,
  onDelete,
  onCloseMenu,
  onBarcodeClick,
  className = '',
}) => {
  const normStatus = normalizeServiceStatus(status);
  const isDelivered = normStatus === 'Delivered';
  const isReturn = normStatus === 'Return';

  // Left vertical status strip visual configuration
  const getStatusStrip = () => {
    switch (normStatus) {
      case 'Ready':
        return {
          label: 'Ready',
          bg: 'bg-gradient-to-b from-[#10B981] via-[#059669] to-[#047857]',
        };
      case 'Delivered':
        return {
          label: 'Delivered',
          bg: 'bg-gradient-to-b from-[#10B981] via-[#059669] to-[#047857]',
        };
      case 'Return':
        return {
          label: 'Return',
          bg: 'bg-gradient-to-b from-[#F43F5E] via-[#E11D48] to-[#BE123C]',
        };
      case 'Repairing':
        return {
          label: 'Repairing',
          bg: 'bg-gradient-to-b from-[#3B82F6] via-[#2563EB] to-[#1D4ED8]',
        };
      case 'Checking':
        return {
          label: 'Checking',
          bg: 'bg-gradient-to-b from-[#F59E0B] via-[#EA580C] to-[#D97706]',
        };
      case 'Received':
        return {
          label: 'Received',
          bg: 'bg-gradient-to-b from-[#0284C7] via-[#0369A1] to-[#075985]',
        };
      case 'Failed':
        return {
          label: 'Failed',
          bg: 'bg-gradient-to-b from-[#EF4444] via-[#DC2626] to-[#991B1B]',
        };
      case 'Cancelled':
        return {
          label: 'Cancelled',
          bg: 'bg-gradient-to-b from-[#64748B] to-[#475569]',
        };
      default:
        return {
          label: normStatus,
          bg: 'bg-gradient-to-b from-slate-400 to-slate-500',
        };
    }
  };

  // Status badge style mapping matching the exact pill in the image
  const getStatusBadge = () => {
    switch (normStatus) {
      case 'Received':
        return {
          label: 'Received',
          bg: 'bg-[#E0F2FE]',
          border: 'border-[#BAE6FD]/80',
          text: 'text-[#0284C7]',
          icon: <Inbox className="w-3.5 h-3.5 stroke-[2.2]" />,
        };
      case 'Checking':
        return {
          label: 'Checking',
          bg: 'bg-[#FFECC7]',
          border: 'border-[#FDE68A]/70',
          text: 'text-[#C26100]',
          icon: <Clock className="w-3.5 h-3.5 stroke-[2.4] text-[#C26100]" />,
        };
      case 'Repairing':
        return {
          label: 'Repairing',
          bg: 'bg-[#EFF6FF]',
          border: 'border-[#BFDBFE]/80',
          text: 'text-[#1D4ED8]',
          icon: <Wrench className="w-3.5 h-3.5 stroke-[2.2]" />,
        };
      case 'Ready':
        return {
          label: 'Ready',
          bg: 'bg-[#DCFCE7]',
          border: 'border-[#BBF7D0]/80',
          text: 'text-[#16A34A]',
          icon: <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.4]" />,
        };
      case 'Return':
        return {
          label: 'Return',
          bg: 'bg-[#FFE4E6]',
          border: 'border-[#FECDD3]/80',
          text: 'text-[#E11D48]',
          icon: <RotateCcw className="w-3.5 h-3.5 stroke-[2.2]" />,
        };
      case 'Failed':
        return {
          label: 'Failed',
          bg: 'bg-[#FEE2E2]',
          border: 'border-[#FCA5A5]/80',
          text: 'text-[#DC2626]',
          icon: <XCircle className="w-3.5 h-3.5 stroke-[2.2]" />,
        };
      case 'Delivered':
        return {
          label: 'Delivered',
          bg: 'bg-[#DCFCE7]',
          border: 'border-[#10B981]/90',
          text: 'text-[#047857]',
          icon: <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.4] text-[#047857]" />,
        };
      case 'Cancelled':
        return {
          label: 'Cancelled',
          bg: 'bg-[#FFE4E6]',
          border: 'border-[#FECDD3]/80',
          text: 'text-[#E11D48]',
          icon: <XCircle className="w-3.5 h-3.5 stroke-[2.2]" />,
        };
      default:
        return {
          label: normStatus,
          bg: 'bg-slate-100',
          border: 'border-slate-200',
          text: 'text-slate-700',
          icon: <Clock className="w-3.5 h-3.5 stroke-[2.2]" />,
        };
    }
  };

  const badge = getStatusBadge();
  const strip = getStatusStrip();

  // Format phone number with a clean space if 10 digits
  const formatPhone = (phoneStr: string) => {
    const cleaned = phoneStr.replace(/\s+/g, '');
    if (cleaned.length === 10) {
      return `${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
    }
    return phoneStr;
  };

  const formattedPhone = customerPhone ? formatPhone(customerPhone) : '';

  // Handle direct call button click
  const handleCall = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onCallClick && formattedPhone) {
      onCallClick(formattedPhone);
    } else if (formattedPhone) {
      window.location.href = `tel:${formattedPhone.replace(/\s+/g, '')}`;
    }
  };

  // Format amount
  const numericAmount = typeof amount === 'number' ? amount : parseFloat(String(amount).replace(/[^0-9.]/g, '')) || 0;

  const cardRef = useRef<HTMLDivElement>(null);
  const [cardDims, setCardDims] = useState({ width: 400, height: 104 });

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const updateDims = () => {
      const w = el.offsetWidth || 400;
      const h = el.offsetHeight || 104;
      setCardDims((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };
    updateDims();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateDims);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, []);

  // Static stroke configuration (no flow animation, stroke only):
  // - Return card (or Failed/Cancelled/RWR) -> Red colour stroke
  // - Received or Checking or Repairing -> Orange colour stroke
  // - Ready -> Green with Orange colour stroke
  // - Delivered -> Green colour stroke
  const getGeminiStrokeConfig = () => {
    const rawStatus = String(status || '').toLowerCase().trim();
    const isReturn =
      normStatus === 'Failed' ||
      normStatus === 'Cancelled' ||
      rawStatus.includes('return') ||
      rawStatus.includes('rwr') ||
      rawStatus.includes('reject');

    if (isReturn) {
      return {
        strokeColor: '#EF4444',
      };
    }

    if (normStatus === 'Ready') {
      return {
        strokeColor: `url(#ready-ticket-grad-${serviceId})`,
      };
    }

    if (normStatus === 'Delivered') {
      return {
        strokeColor: '#10B981',
      };
    }

    return {
      strokeColor: '#F59E0B',
    };
  };

  const geminiStroke = getGeminiStrokeConfig();

  const ticketPath = useMemo(() => getCachedTicketPath(cardDims.width, cardDims.height), [cardDims.width, cardDims.height]);

  const serialWatermark = useMemo(() => extractServiceSerialNumber(serviceId), [serviceId]);

  return (
    <div
      ref={cardRef}
      id={`service-card-${serviceId}`}
      onClick={onClick}
      style={{
        transform: 'translateZ(0)',
        filter: 'drop-shadow(0 4px 12px rgba(255,175,195,0.18))',
      }}
      className={`w-full max-w-[400px] mx-auto min-h-[96px] transition-transform duration-100 cursor-pointer active:scale-[0.985] relative select-none flex service-list-card-item gpu-accelerate ${isOptionsOpen ? 'z-50' : 'z-10'} ${className}`}
    >
      {/* ========================================================= */}
      {/* VECTOR TICKET SILHOUETTE STROKE BORDER                    */}
      {/* ========================================================= */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible"
        viewBox={`0 0 ${cardDims.width} ${cardDims.height}`}
        style={{ width: '100%', height: '100%' }}
      >
        <defs>
          <clipPath id={`ticket-clip-${serviceId}`}>
            <path d={ticketPath} />
          </clipPath>
          <linearGradient id={`ready-ticket-grad-${serviceId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="45%" stopColor="#059669" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <path
          d={ticketPath}
          fill="none"
          stroke={geminiStroke.strokeColor}
          strokeWidth={1.2}
        />
      </svg>

      {/* ========================================================= */}
      {/* INNER TICKET CARD CONTAINER (DASHBOARD DATE/TIME GLASS)   */}
      {/* ========================================================= */}
      <div
        className="w-full flex z-10 overflow-hidden relative transition-all duration-150 backdrop-blur-2xl bg-white/40 hover:bg-white/50 shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)]"
        style={{
          clipPath: `url(#ticket-clip-${serviceId})`,
          WebkitClipPath: `url(#ticket-clip-${serviceId})`,
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
      >
        {/* ========================================================= */}
        {/* LEFT VERTICAL TICKET STUB (AUTOMATIC STATUS COLOUR)       */}
        {/* ========================================================= */}
        <div
          onClick={(e) => {
            if (onBarcodeClick && serviceId) {
              e.stopPropagation();
              onBarcodeClick(serviceId);
            }
          }}
          className={`w-[48px] shrink-0 self-stretch relative overflow-hidden flex items-center justify-center transition-colors duration-300 ${strip.bg} shadow-[inset_-1px_0_2px_rgba(0,0,0,0.14)] p-1 cursor-pointer group`}
          title={`Click to view barcode & details for ${serviceId}`}
        >
          {/* Clean White Barcode & Serial ID Label (Black Barcode + Oswald Regular Service ID) */}
          <div
            style={{ height: '124px' }}
            className="w-[36px] bg-white rounded-[7px] shadow-sm flex items-center justify-center overflow-hidden relative border border-slate-100/90 group-hover:ring-2 group-hover:ring-white/90 transition-all"
          >
            <VerticalTicketBarcode serviceId={serviceId} />
          </div>
        </div>

        {/* ========================================================= */}
        {/* VERTICAL PERFORATED TEAR LINE WITH CRISP WHITE DOTS       */}
        {/* ========================================================= */}
        <div
          className="absolute left-[47px] top-0 bottom-0 w-[2px] pointer-events-none z-20"
          style={{
            backgroundImage: "radial-gradient(circle, #FFFFFF 1.15px, transparent 1.25px)",
            backgroundSize: "2px 5.5px",
            backgroundRepeat: "repeat-y",
            backgroundPosition: "center top",
            filter: "drop-shadow(0 0 1px rgba(0,0,0,0.3))",
          }}
        />

        {/* ========================================================= */}
        {/* RIGHT CARD CONTENT AREA (DASHBOARD GLASS LIQUID STYLE)    */}
        {/* ========================================================= */}
        <div className="flex-1 min-w-0 pr-3 pl-2.5 py-2.5 flex flex-col justify-between gap-y-2 relative opacity-100">
        {/* ========================================================= */}
        {/* SERIAL NUMBER WATERMARK (POSITIONED NEXT TO DELIVERED SEAL) */}
        {/* ========================================================= */}
        {serialWatermark && (
          <div
            aria-hidden="true"
            className="absolute left-[55%] top-1/2 -translate-y-1/2 z-0 pointer-events-none select-none flex items-center justify-start"
          >
            <span
              className={`font-black leading-none tracking-[-0.04em] tabular-nums text-[#F43F5E]/[0.14] ${
                serialWatermark.length >= 4
                  ? 'text-[54px]'
                  : serialWatermark.length === 3
                  ? 'text-[68px]'
                  : 'text-[82px]'
              }`}
            >
              {serialWatermark}
            </span>
          </div>
        )}

        {/* ========================================================= */}
        {/* REALISTIC OFFICIAL "DELIVERED" OR "RETURN" RUBBER STAMP SEAL */}
        {/* ========================================================= */}
        <AnimatePresence>
          {isDelivered && (
            <div
              className="absolute left-[41%] top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none flex items-center justify-center"
              style={{
                transformOrigin: 'center center',
              }}
            >
              <DeliveredStampSeal size={102} />
            </div>
          )}
          {isReturn && (
            <div
              className="absolute left-[41%] top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none flex items-center justify-center"
              style={{
                transformOrigin: 'center center',
              }}
            >
              <ReturnStampSeal size={102} />
            </div>
          )}
        </AnimatePresence>

        {/* ========================================================= */}
        {/* ROW 1: Customer Name  |  📅 Date  |  [ ✓ Delivered ]      */}
        {/* ========================================================= */}
        <div
          style={{ height: '22.7898px' }}
          className="relative z-10 flex items-center justify-between w-full gap-1.5"
        >
          {/* Left: Customer Name */}
          <div className="flex items-center min-w-0 flex-1 pr-1">
            <h3
              style={{ height: '18.494300000000003px', width: '119.983px' }}
              className="text-[13.5px] font-bold tracking-tight leading-none truncate text-[#0D1527] transition-colors duration-300"
            >
              {customerName || serviceId}
            </h3>
          </div>

          {/* Middle: Date */}
          <div className="flex items-center gap-1 text-[10.5px] font-semibold leading-none shrink-0 px-2 py-1 rounded-[9px] bg-white/75 border border-white/90 shadow-[0_1px_3px_rgba(255,175,195,0.12)] text-[#1E293B] transition-colors duration-300">
            <Calendar className="w-3 h-3 text-[#FF2D55] shrink-0 stroke-[2.2]" />
            <span className="truncate">{serviceDate}</span>
          </div>

          {/* Right: Status Badge (Click to open status modal / technician assign) */}
          <div className="shrink-0 flex items-center justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (onStatusClick) {
                  onStatusClick(e);
                } else if (onOptionsClick) {
                  onOptionsClick(e);
                }
              }}
              title="Click to change status and assign technician"
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold leading-none border flex items-center justify-center gap-1 shadow-2xs transition-all hover:scale-105 active:scale-95 cursor-pointer ${badge.bg} ${badge.border} ${badge.text}`}
            >
              {badge.icon}
              <span>{badge.label}</span>
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* ROW 2: 98765 43210 📞  |  🕐 11:20 AM                     */}
        {/* ========================================================= */}
        <div className="relative z-10 flex items-center justify-between w-full gap-1.5">
          {/* Left: Phone + Call Button */}
          <div className="flex-1 min-w-0 flex items-center overflow-hidden">
            {formattedPhone && (
              <div className="flex items-center shrink-0">
                <span className="text-[11px] font-medium tracking-tight leading-none text-[#475569] transition-colors duration-300">
                  {formattedPhone}
                </span>
                <span className="text-slate-300 font-light mx-1.5 leading-none">|</span>

                {/* Pink circular Call button with phone icon */}
                <button
                  type="button"
                  onClick={handleCall}
                  title={`Call ${customerName}`}
                  className="w-[20px] h-[20px] rounded-full bg-gradient-to-br from-[#FFE3EB] to-[#FFD1DF] border border-pink-200/90 flex items-center justify-center text-[#FF0066] hover:scale-110 active:scale-90 transition-all cursor-pointer shadow-2xs shrink-0"
                >
                  <Phone className="w-2.5 h-2.5 fill-[#FF0066] text-[#FF0066]" />
                </button>
              </div>
            )}
          </div>

          {/* Middle/Right: Time */}
          <div className="flex items-center gap-1 text-[10.5px] font-semibold leading-none shrink-0 px-2 py-1 rounded-[9px] bg-white/75 border border-white/90 shadow-[0_1px_3px_rgba(255,175,195,0.12)] text-[#1E293B] transition-colors duration-300">
            <Clock className="w-3 h-3 text-[#FF2D55] shrink-0 stroke-[2.2]" />
            <span className="truncate">{serviceTime}</span>
          </div>
        </div>

        {/* ========================================================= */}
        {/* ROW 3: Samsung A55 5G  |  👤 Vignesh  |  Options + Chevron */}
        {/* ========================================================= */}
        <div className="relative z-10 flex items-center justify-between w-full gap-1.5">
          {/* Left: Device Model */}
          <div className="flex-1 min-w-0 pr-1">
            <span className="text-[11px] font-semibold tracking-tight leading-none truncate block text-[#475569] transition-colors duration-300">
              {deviceModel}
            </span>
          </div>

          {/* Middle: Technician Name */}
          <div className="flex items-center gap-1 text-[11px] font-semibold leading-none shrink-0 text-[#334155] transition-colors duration-300">
            <User className="w-3 h-3 text-[#64748B] shrink-0 stroke-[1.8]" />
            <span className="truncate max-w-[85px]">{technicianName}</span>
          </div>

          {/* Right: Option symbol Button & Chevron */}
          <div className="shrink-0 flex items-center gap-1.5 relative">
            {onOptionsClick && (
              <button
                type="button"
                id={`service-card-options-btn-${serviceId}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOptionsClick(e);
                }}
                title="Options: Edit, Status, Delete"
                className={`w-[22px] h-[22px] rounded-full flex items-center justify-center transition-all cursor-pointer shadow-2xs shrink-0 ${
                  isOptionsOpen
                    ? 'bg-[#FF0066] text-white border border-[#FF0066] scale-110 shadow-xs'
                    : 'bg-white/90 hover:bg-white border border-pink-200/90 text-slate-600 hover:text-[#FF0066] active:scale-90'
                }`}
              >
                <MoreVertical className="w-3.5 h-3.5 stroke-[2.4]" />
              </button>
            )}

            <ChevronRight className="w-3.5 h-3.5 stroke-[3] shrink-0 text-[#FF0066] group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>

        {/* ========================================================= */}
        {/* ROW 4: 🏷️ Category / Complaint  |  ₹ Amount                */}
        {/* ========================================================= */}
        <div className="relative z-10 flex items-center justify-between w-full gap-2 pt-1.5 border-t border-pink-100/70">
          {/* Left: Complaint with Wrench / Tag Icon */}
          <div className="flex-1 min-w-0 flex items-center gap-1.5 text-[11px] font-medium pr-1 text-rose-600 transition-colors duration-300">
            <Wrench className="w-3 h-3 shrink-0 rotate-90 stroke-[2.2] text-[#FF0066] transition-colors duration-300" />
            <span className="truncate leading-none font-medium text-rose-600">
              {complaint}
            </span>
          </div>

          {/* Right: Service Amount */}
          <div className="shrink-0 flex items-center justify-end">
            <span className="text-[16px] font-black tracking-tight leading-none text-[#FF0066] transition-colors duration-300">
              ₹{numericAmount.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
  );
});

export default ServiceCard;
