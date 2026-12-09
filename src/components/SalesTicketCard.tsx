import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import {
  ArrowRightLeft,
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  MoreVertical,
  ReceiptText,
  RotateCcw,
  Smartphone,
  Store,
} from 'lucide-react';
import type { TodaySaleItem } from './TodaySalesCard';
import { normalizeCanonicalBranch } from '../context/RealtimeDataContext';

export interface SalesTicketCardProps {
  item: TodaySaleItem;
  productImageUrl?: string;
  branchDisplayOverride?: string;
  onClick?: () => void;
  onOptionsTrigger?: (item: TodaySaleItem) => void;
}

/**
 * Formats transaction timestamp / date strings cleanly into "14 Nov 2026, 03:58 PM"
 */
function formatSaleDateTime(item: TodaySaleItem): string {
  const t = item.rawTxn;
  let parsedDate: Date | null = null;

  const tryParseDate = (val: any): Date | null => {
    if (!val) return null;
    if (typeof val === 'object' && val !== null) {
      if ('toDate' in val && typeof val.toDate === 'function') {
        try {
          const d = val.toDate();
          if (d instanceof Date && !isNaN(d.getTime())) return d;
        } catch {}
      }
      if ('seconds' in val && typeof val.seconds === 'number') {
        const d = new Date(val.seconds * 1000);
        if (!isNaN(d.getTime())) return d;
      }
    }
    const str = String(val).trim();
    if (!str) return null;
    if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(str)) {
      const normalized = str.replace(' ', 'T');
      const d = new Date(normalized);
      if (!isNaN(d.getTime())) return d;
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) return d;
    return null;
  };

  if (t?.createdAt) {
    parsedDate = tryParseDate(t.createdAt);
  }
  if (!parsedDate && t?.date) {
    parsedDate = tryParseDate(t.date);
  }

  if (parsedDate) {
    const datePart = parsedDate.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const timePart = parsedDate.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    return `${datePart}, ${timePart}`;
  }

  let dateLabel = item.day || '';
  if (item.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(item.isoDate)) {
    const [y, m, d] = item.isoDate.split('-').map(Number);
    const localD = new Date(y, m - 1, d, 12, 0, 0);
    if (!isNaN(localD.getTime())) {
      dateLabel = localD.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  return item.time ? `${dateLabel}, ${item.time}` : dateLabel;
}

function formatINR(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const hasFraction = Math.abs(value - Math.round(value)) > 0.005;
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  });
}

/**
 * High-contrast scannable horizontal CODE128 barcode generated directly from the real Sales ID.
 */
const ReceiptFooterBarcode: React.FC<{ salesId: string }> = React.memo(({ salesId }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cleanCode = String(salesId || '').trim().toUpperCase() || 'INV';

  useEffect(() => {
    if (!svgRef.current || !cleanCode) return;
    try {
      while (svgRef.current.firstChild) {
        svgRef.current.removeChild(svgRef.current.firstChild);
      }
      JsBarcode(svgRef.current, cleanCode, {
        format: 'CODE128',
        width: 1.15,
        height: 16,
        displayValue: false,
        lineColor: '#0F172A',
        background: 'transparent',
        margin: 0,
      });
      const wAttr = svgRef.current.getAttribute('width');
      const hAttr = svgRef.current.getAttribute('height');
      if (wAttr && hAttr) {
        const wNum = parseFloat(wAttr);
        const hNum = parseFloat(hAttr);
        if (wNum > 0 && hNum > 0) {
          svgRef.current.setAttribute('viewBox', `0 0 ${wNum} ${hNum}`);
          svgRef.current.removeAttribute('width');
          svgRef.current.removeAttribute('height');
          svgRef.current.setAttribute('preserveAspectRatio', 'none');
        }
      }
    } catch (err) {
      console.error('ReceiptFooterBarcode render error:', cleanCode, err);
    }
  }, [cleanCode]);

  return (
    <svg
      ref={svgRef}
      className="w-full h-full block"
      aria-label={`Barcode ${cleanCode}`}
    />
  );
});

/**
 * Refined studio product thumbnail with crisp device SVG fallback (zero external URLs)
 */
const ProductThumbnail: React.FC<{
  imageUrl?: string;
  category: string;
  productName: string;
}> = React.memo(({ imageUrl, category, productName }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const thumbId = useId().replace(/:/g, '');
  const accGradId = `invAccGrad-${thumbId}`;
  const phoneBodyGradId = `invPhoneBody-${thumbId}`;
  const phoneScreenGradId = `invPhoneScreen-${thumbId}`;

  if (imageUrl && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={productName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-[32px] h-[32px] object-contain rounded-[7px] shrink-0"
      />
    );
  }

  const catLower = category.toLowerCase();
  const isAccessory = catLower.includes('accessor') || catLower.includes('audio') || catLower.includes('charger');

  if (isAccessory) {
    return (
      <svg
        viewBox="0 0 32 32"
        className="w-[28px] h-[28px] shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={accGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="24" height="24" rx="7" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
        <circle cx="16" cy="16" r="7" fill={`url(#${accGradId})`} />
        <circle cx="16" cy="16" r="3" fill="#E11D48" />
        <circle cx="14.5" cy="14.5" r="1" fill="#FFFFFF" fillOpacity="0.6" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 30 34"
      className="w-[27px] h-[30px] shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={phoneBodyGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
        <linearGradient id={phoneScreenGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E11D48" />
          <stop offset="48%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>
      </defs>
      {/* Back camera chassis */}
      <rect x="2" y="3" width="14" height="28" rx="3.2" fill={`url(#${phoneBodyGradId})`} stroke="#0F172A" strokeWidth="0.6" />
      <rect x="3.8" y="4.8" width="5" height="8.5" rx="1.6" fill="#020617" />
      <circle cx="6.3" cy="6.8" r="1.15" fill="#94A3B8" />
      <circle cx="6.3" cy="9.6" r="1.15" fill="#94A3B8" />
      <circle cx="6.3" cy="11.9" r="0.7" fill="#CBD5E1" />
      {/* Front edge-to-edge display */}
      <rect x="12.5" y="3" width="15.5" height="28" rx="3.2" fill="#0F172A" />
      <rect x="13.7" y="4.2" width="13.1" height="25.6" rx="2.3" fill={`url(#${phoneScreenGradId})`} />
      <rect x="18" y="5.5" width="4.4" height="1.3" rx="0.65" fill="#020617" />
      <path d="M13.7 18.5 Q20 13 26.8 19.5 L26.8 29.8 L13.7 29.8 Z" fill="rgba(255,255,255,0.16)" />
    </svg>
  );
});

/**
 * Precision horizontal perforated receipt cutouts aligned exactly to the 36px footer seam.
 */
const RECEIPT_SIDE_NOTCH_MASK: React.CSSProperties = {
  maskImage:
    'radial-gradient(circle 4.5px at 0px calc(100% - 36px), transparent 4.5px, #000 5px), radial-gradient(circle 4.5px at 100% calc(100% - 36px), transparent 4.5px, #000 5px)',
  maskPosition: 'left, right',
  maskSize: '51% 100%, 51% 100%',
  maskRepeat: 'no-repeat, no-repeat',
  WebkitMaskImage:
    'radial-gradient(circle 4.5px at 0px calc(100% - 36px), transparent 4.5px, #000 5px), radial-gradient(circle 4.5px at 100% calc(100% - 36px), transparent 4.5px, #000 5px)',
  WebkitMaskPosition: 'left, right',
  WebkitMaskSize: '51% 100%, 51% 100%',
  WebkitMaskRepeat: 'no-repeat, no-repeat',
};

export const SalesTicketCard: React.FC<SalesTicketCardProps> = React.memo(({
  item,
  productImageUrl,
  branchDisplayOverride,
  onClick,
  onOptionsTrigger,
}) => {
  const t = item.rawTxn;

  // 1. Real Sales ID strictly from existing Firestore record
  const salesId = useMemo(() => {
    const rawId = t?.invoiceNo || t?.id || item.id || item.orderId || '';
    return String(rawId).trim();
  }, [t?.invoiceNo, t?.id, item.id, item.orderId]);

  // 2. Date & Time
  const dateTimeStr = useMemo(() => formatSaleDateTime(item), [item]);

  // 3. Customer Name, Initials & Mobile
  const customerName = useMemo(() => {
    const raw = t?.customerName;
    if (typeof raw === 'string' && raw.trim()) return raw.trim();
    if (item.name && item.name.trim()) return item.name.trim();
    return 'Walk-in Customer';
  }, [t?.customerName, item.name]);

  const customerInitials = useMemo(() => {
    const parts = customerName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'C';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }, [customerName]);

  const customerMobile = useMemo(() => {
    const raw = t?.customerMobile;
    if (typeof raw === 'string' && raw.trim()) return raw.trim();
    return '';
  }, [t?.customerMobile]);

  // 4. Product Name, Category, Quantity
  const productName = useMemo(() => {
    if (Array.isArray(t?.items) && t.items.length > 0) {
      const first = t.items[0];
      const base = String(first?.model || first?.name || '').replace(/\s*\(x\d+\)$/i, '').trim();
      if (base) {
        return t.items.length > 1 ? `${base} (+${t.items.length - 1})` : base;
      }
    }
    if (t?.model && String(t.model).trim()) {
      return String(t.model).replace(/\s*\(x\d+\)/gi, '').trim();
    }
    return item.name || 'Item';
  }, [t?.items, t?.model, item.name]);

  const categoryLabel = useMemo(() => {
    if (Array.isArray(t?.items) && t.items.length > 0 && t.items[0]?.category) {
      return String(t.items[0].category).trim();
    }
    if (t?.category && String(t.category).trim()) {
      return String(t.category).trim();
    }
    return 'Sales';
  }, [t?.items, t?.category]);

  const quantityVal = useMemo(() => {
    if (Number(t?.quantity) > 0) return Number(t.quantity);
    if (Number(t?.accessoryQty) > 0) return Number(t.accessoryQty);
    if (Array.isArray(t?.items) && t.items.length > 0) {
      const sum = t.items.reduce((acc: number, it: any) => acc + (Number(it?.quantity) || 1), 0);
      if (sum > 0) return sum;
    }
    return 1;
  }, [t?.quantity, t?.accessoryQty, t?.items]);

  // 5. Amount, Discount, Total
  const { amountVal, discountVal, totalVal } = useMemo(() => {
    const itemNumeric = Number(String(item.amount || '0').replace(/[^0-9.-]+/g, '')) || 0;
    const total = Number(t?.price ?? t?.totalAmount ?? t?.total ?? itemNumeric) || 0;
    const discount = Math.max(0, Number(t?.discount) || 0);
    const origRaw = Number(t?.originalPrice);
    const amount = Number.isFinite(origRaw) && origRaw > 0 ? origRaw : total + discount;
    return { amountVal: amount, discountVal: discount, totalVal: total };
  }, [t?.price, t?.totalAmount, t?.total, t?.discount, t?.originalPrice, item.amount]);

  // 6. Payment Mode
  const paymentMode = useMemo(() => {
    const raw = t?.paymentMode || t?.paymentMethod || 'Cash';
    return String(raw).trim() || 'Cash';
  }, [t?.paymentMode, t?.paymentMethod]);

  // 7. Status
  const statusStr = useMemo(() => {
    const raw = t?.returnStatus || t?.status || item.status || 'Completed';
    return String(raw).trim() || 'Completed';
  }, [t?.returnStatus, t?.status, item.status]);

  const statusLower = statusStr.toLowerCase();
  const isExchanged = statusLower.includes('exchange');
  const isPartiallyReturned = statusLower.includes('partial');
  const isReturned = !isExchanged && statusLower.includes('return');
  const isPending = !isReturned && !isExchanged && (statusLower.includes('pending') || statusLower.includes('progress'));
  const returnedAmountVal = Math.max(0, Number(t?.returnedAmount) || 0);

  // 8. Branch Display Name
  const branchLabel = useMemo(() => {
    if (branchDisplayOverride) return branchDisplayOverride;
    const rawBranch = String(t?.branch || '').trim();
    if (!rawBranch) return 'Koliyanur Branch';
    const lower = rawBranch.toLowerCase();
    if (lower.includes('valavanur') || lower === 'branch_2') return 'Valavanur Branch';
    if (lower.includes('koliyanur') || lower === 'main_branch') return 'Koliyanur Branch';
    const norm = normalizeCanonicalBranch(rawBranch);
    if (norm === 'branch_2') return 'Valavanur Branch';
    if (norm === 'main_branch') return 'Koliyanur Branch';
    return rawBranch;
  }, [t?.branch, branchDisplayOverride]);

  const compactBranchLabel = useMemo(
    () => branchLabel.replace(/\s+Branch$/i, '').trim() || branchLabel,
    [branchLabel]
  );

  // Long-press support for quick Edit / Delete options
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const handlePointerDown = () => {
    if (!onOptionsTrigger) return;
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      onOptionsTrigger(item);
    }, 520);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleCardClick = () => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    onClick?.();
  };

  const renderPaymentIcon = () => {
    const modeLower = paymentMode.toLowerCase();
    if (modeLower.includes('card')) {
      return <CreditCard className="w-[11px] h-[11px] text-[#BE123C] stroke-[2.1] shrink-0" />;
    }
    if (modeLower.includes('upi') || modeLower.includes('gpay') || modeLower.includes('phonepe')) {
      return <Smartphone className="w-[11px] h-[11px] text-[#BE123C] stroke-[2.1] shrink-0" />;
    }
    return <Banknote className="w-[11.5px] h-[11.5px] text-[#BE123C] stroke-[2.1] shrink-0" />;
  };

  return (
    <div
      id={`sales-ticket-card-${salesId || item.id}`}
      onClick={handleCardClick}
      onContextMenu={(e) => {
        if (onOptionsTrigger) {
          e.preventDefault();
          e.stopPropagation();
          onOptionsTrigger(item);
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={clearLongPress}
      onPointerLeave={clearLongPress}
      onPointerCancel={clearLongPress}
      style={{
        filter:
          'drop-shadow(0 10px 22px rgba(15, 23, 42, 0.08)) drop-shadow(0 2px 6px rgba(190, 18, 60, 0.07))',
      }}
      className="w-full max-w-[380px] relative select-none cursor-pointer group hover:-translate-y-[1.5px] active:scale-[0.985] transition-transform duration-200 ease-out"
    >
      {/* Executive Luxury Porcelain Receipt Shell */}
      <div
        style={RECEIPT_SIDE_NOTCH_MASK}
        className="relative w-full rounded-[20px] overflow-hidden bg-gradient-to-b from-[#FFFFFF] via-[#FFFFFF] to-[#FFF9FA]"
      >
        {/* Architectural hairline outer contour */}
        <div className="pointer-events-none absolute inset-0 rounded-[20px] ring-1 ring-inset ring-slate-900/[0.07] z-20" />

        {/* Subtle luxury top hairline bevel accent */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-[2.5px] z-20 ${
            isExchanged
              ? 'bg-gradient-to-r from-indigo-300 via-indigo-500 to-indigo-300'
              : isReturned
              ? 'bg-gradient-to-r from-slate-300 via-slate-500 to-slate-300'
              : isPending
              ? 'bg-gradient-to-r from-amber-300 via-amber-500 to-amber-300'
              : 'bg-gradient-to-r from-[#FF4D8D]/70 via-[#BE123C] to-[#FF4D8D]/70'
          }`}
        />

        {/* Delicate ambient warm-rose corner light sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-gradient-to-br from-rose-200/25 via-pink-100/10 to-transparent blur-2xl z-0"
        />

        {/* ===================================================== */}
        {/* MAIN BODY: HEADER + PRODUCT & FINANCIAL HERO          */}
        {/* ===================================================== */}
        <div className="relative z-10 px-3.5 pt-3 pb-2.5 flex flex-col gap-2.5">
          {/* TIER 1: Executive Invoice Identity Bar */}
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
            {/* Left: Brand Emblem + Invoice Number + Status + Date/Branch */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-[30px] h-[30px] rounded-[10px] flex items-center justify-center shrink-0 shadow-[0_4px_10px_-2px_rgba(15,23,42,0.22)] ${
                  isExchanged
                    ? 'bg-gradient-to-br from-indigo-500 to-indigo-800'
                    : isReturned
                    ? 'bg-gradient-to-br from-[#64748B] to-[#1E293B]'
                    : 'bg-gradient-to-br from-[#1E293B] via-[#0F172A] to-[#881337]'
                }`}
              >
                <ReceiptText className="w-[14px] h-[14px] text-white stroke-[2.2]" />
              </div>

              <div className="min-w-0 flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-chuck-noon text-[12px] font-bold text-[#0F172A] tracking-wide leading-none truncate">
                    {salesId || 'INVOICE'}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 text-[10px] leading-none">
                    ·
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold leading-none whitespace-nowrap shrink-0 ${
                      isExchanged
                        ? 'text-indigo-700'
                        : isReturned
                        ? 'text-rose-700'
                        : isPending
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {isExchanged ? (
                      <ArrowRightLeft className="w-[10.5px] h-[10.5px] text-indigo-600 stroke-[2.3] shrink-0" />
                    ) : isReturned ? (
                      <RotateCcw className="w-[10.5px] h-[10.5px] text-rose-600 stroke-[2.3] shrink-0" />
                    ) : isPending ? (
                      <Clock className="w-[10.5px] h-[10.5px] text-amber-600 stroke-[2.3] shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-[10.5px] h-[10.5px] text-emerald-600 stroke-[2.3] shrink-0" />
                    )}
                    {isExchanged
                      ? 'Exchanged'
                      : isPartiallyReturned
                      ? 'Partial Return'
                      : isReturned
                      ? 'Returned'
                      : isPending
                      ? 'Pending'
                      : 'Paid'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[9.5px] font-medium text-slate-500 leading-none min-w-0">
                  <span className="tabular-nums whitespace-nowrap">{dateTimeStr}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span
                    title={branchLabel}
                    className="inline-flex items-center gap-1 text-slate-600 font-semibold truncate"
                  >
                    <Store className="w-[9.5px] h-[9.5px] text-[#BE123C] stroke-[2.1] shrink-0" />
                    <span className="truncate">{compactBranchLabel}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Right: 3-Dot Action Trigger */}
            {onOptionsTrigger && (
              <button
                type="button"
                aria-label="Invoice options"
                onClick={(e) => {
                  e.stopPropagation();
                  onOptionsTrigger(item);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="-mr-1 -mt-0.5 w-7 h-7 rounded-[9px] flex items-center justify-center text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 active:scale-90 transition-colors cursor-pointer shrink-0"
              >
                <MoreVertical className="w-3.5 h-3.5 stroke-[2.2]" />
              </button>
            )}
          </div>

          {/* TIER 2: Focal Hero — Product Spotlight & Dominant Grand Total */}
          <div className="flex items-center justify-between gap-3">
            {/* Left: Studio Product Tile + Product Title + Unboxed Billing Specs */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-[42px] h-[42px] rounded-[12px] bg-gradient-to-b from-slate-50 to-white border border-slate-200/80 shadow-[0_2px_6px_rgba(15,23,42,0.04),inset_0_1px_0_rgba(255,255,255,1)] flex items-center justify-center shrink-0">
                <ProductThumbnail
                  imageUrl={productImageUrl || t?.productImage || t?.imageUrl || t?.image}
                  category={categoryLabel}
                  productName={productName}
                />
              </div>

              <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
                <span className="text-[13.5px] font-extrabold text-[#0F172A] leading-tight tracking-[-0.02em] truncate">
                  {productName}
                </span>

                <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-500 leading-none min-w-0">
                  <span className="truncate max-w-[88px]">{categoryLabel}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-semibold text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                    Qty {quantityVal}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#BE123C] whitespace-nowrap shrink-0">
                    {renderPaymentIcon()}
                    {paymentMode}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Dominant Financial Total (Single Visual Anchor) */}
            <div className="shrink-0 flex flex-col items-end justify-center pl-1">
              <div className="flex items-baseline gap-0.5 font-mono tabular-nums leading-none">
                <span className="text-[12px] font-bold text-[#BE123C]">₹</span>
                <span
                  className={`text-[18.5px] font-black tracking-[-0.03em] ${
                    (isReturned && !isPartiallyReturned) || isExchanged
                      ? 'text-slate-400 line-through'
                      : 'text-[#0F172A]'
                  }`}
                >
                  {formatINR(totalVal)}
                </span>
              </div>

              {returnedAmountVal > 0 ? (
                <span className={`mt-1 text-[9.5px] font-mono font-bold leading-none tabular-nums whitespace-nowrap ${
                  isExchanged ? 'text-indigo-600' : 'text-rose-600'
                }`}>
                  {isExchanged ? `Exchanged ₹${formatINR(returnedAmountVal)}` : `−₹${formatINR(returnedAmountVal)} Ret`}
                </span>
              ) : discountVal > 0 ? (
                <div className="mt-1 flex items-center gap-1.5 font-mono tabular-nums text-[9.5px] leading-none whitespace-nowrap">
                  <span className="text-slate-400 line-through">₹{formatINR(amountVal)}</span>
                  <span className="font-bold text-emerald-700">−₹{formatINR(discountVal)}</span>
                </div>
              ) : (
                <span className="mt-1 text-[9.5px] font-medium text-slate-400 leading-none tabular-nums whitespace-nowrap">
                  {t?.isExchangeReplacement ? 'Exchange Bill' : 'Net Payable'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ===================================================== */}
        {/* PERFORATED RECEIPT FOOTER (EXACT 36px HEIGHT)         */}
        {/* ===================================================== */}
        <div className="relative z-10 h-[36px] px-3.5 border-t border-dashed border-slate-200/95 bg-slate-50/55 flex items-center justify-between gap-2.5">
          {/* Left: Customer Monogram + Name & Mobile */}
          <div className="min-w-0 flex-1 flex items-center gap-2">
            <div className="w-[21px] h-[21px] rounded-full bg-slate-900/[0.06] border border-slate-200/90 flex items-center justify-center text-[8.5px] font-extrabold text-slate-700 tracking-tight shrink-0">
              {customerInitials}
            </div>
            <div className="min-w-0 flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-800 leading-none truncate">
                {customerName}
              </span>
              {customerMobile && customerMobile !== 'N/A' && (
                <>
                  <span aria-hidden="true" className="text-slate-300 text-[10px] shrink-0">
                    ·
                  </span>
                  <span className="text-[10px] font-mono font-medium text-slate-500 leading-none tabular-nums whitespace-nowrap shrink-0">
                    {customerMobile}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right: Real Scannable Mini Barcode */}
          <div
            title={`Invoice Barcode: ${salesId || 'INV'}`}
            className="w-[62px] h-[18px] bg-white rounded-[4px] px-1 py-[2px] border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-center overflow-hidden shrink-0"
          >
            <ReceiptFooterBarcode salesId={salesId || 'INV'} />
          </div>
        </div>
      </div>
    </div>
  );
});

export default SalesTicketCard;
