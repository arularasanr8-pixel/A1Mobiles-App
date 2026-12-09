import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Check,
  Mic,
  Square,
  Plus,
  Minus,
  Trash2,
  Search,
  RotateCcw,
  Pencil,
  UserCheck,
  UserPlus,
  Package,
  ShieldAlert,
  Wrench,
  Sparkles,
} from 'lucide-react';
import {
  ConfirmedSaleVoicePayload,
  ConfirmedServiceVoicePayload,
  CustomerMatchRecord,
  ExistingSaleFormSnapshot,
  ExistingServiceFormSnapshot,
  ExtractedPaymentMode,
  ParsedSaleVoiceResult,
  ParsedServiceVoiceResult,
  RealInventoryMatch,
  SaleVoiceProductDraft,
  isValidIndianMobileNumber,
  normalizeMobileDigits,
} from '../../services/voice/voiceTypes';
import {
  getRealProductPrice,
  getRealProductSku,
  getRealProductStock,
} from '../../services/smartVoiceService';
import { VoiceTranscript } from './VoiceTranscript';

interface VoiceConfirmationPreviewProps {
  mode: 'sale' | 'service';
  transcript: string;
  saleDraft: ParsedSaleVoiceResult | null;
  serviceDraft: ParsedServiceVoiceResult | null;
  onUpdateSaleDraft: (updater: (prev: ParsedSaleVoiceResult) => ParsedSaleVoiceResult) => void;
  onUpdateServiceDraft: (updater: (prev: ParsedServiceVoiceResult) => ParsedServiceVoiceResult) => void;
  realProducts?: any[];
  availableBrands?: string[];
  popularModels?: Record<string, string[]>;
  existingSaleSnapshot?: ExistingSaleFormSnapshot;
  existingServiceSnapshot?: ExistingServiceFormSnapshot;
  isCommandListening: boolean;
  commandFeedback?: string | null;
  onToggleCommandMic: () => void;
  onReParseTranscript: (editedText: string) => void;
  onRetry: () => void;
  onCancel: () => void;
  onConfirmSale?: (payload: ConfirmedSaleVoicePayload) => void;
  onConfirmService?: (payload: ConfirmedServiceVoicePayload) => void;
}

function toRealMatch(prod: any): RealInventoryMatch {
  return {
    id: String(prod.id || ''),
    name: String(prod.name || prod.model || 'Unnamed Item'),
    sku: getRealProductSku(prod),
    brand: String(prod.brand || ''),
    model: String(prod.model || ''),
    category: String(prod.category || 'Sales'),
    price: getRealProductPrice(prod),
    stock: getRealProductStock(prod),
    rawProduct: prod,
    score: 100,
    matchReason: 'Selected from inventory',
  };
}

/**
 * Editable confirmation preview for Quick AI Voice Entry (Sales & Service).
 * - Never auto-saves to Firestore; populates existing form only when user clicks Confirm & Fill Form.
 * - Protects manually entered form fields against silent overwrite.
 * - Enforces real inventory matching, multi-product selection, stock checks, and Service balance validation.
 */
export const VoiceConfirmationPreview: React.FC<VoiceConfirmationPreviewProps> = ({
  mode,
  transcript,
  saleDraft,
  serviceDraft,
  onUpdateSaleDraft,
  onUpdateServiceDraft,
  realProducts = [],
  availableBrands = [],
  popularModels = {},
  existingSaleSnapshot,
  existingServiceSnapshot,
  isCommandListening,
  commandFeedback,
  onToggleCommandMic,
  onReParseTranscript,
  onRetry,
  onCancel,
  onConfirmSale,
  onConfirmService,
}) => {
  const [editHighlight, setEditHighlight] = useState(false);
  const [catalogSearchByDraft, setCatalogSearchByDraft] = useState<Record<string, string>>({});
  const [showAddProductPicker, setShowAddProductPicker] = useState(false);
  const [addProductSearch, setAddProductSearch] = useState('');
  const [cartAction, setCartAction] = useState<'add' | 'replace'>('add');

  // Manual-field overwrite protection toggles (default false so existing manual inputs are never silently overwritten)
  const [overwriteFlags, setOverwriteFlags] = useState<Record<string, boolean>>({});
  const toggleOverwrite = (key: string) =>
    setOverwriteFlags((prev) => ({ ...prev, [key]: !prev[key] }));

  const filteredAddCatalog = useMemo(() => {
    const q = addProductSearch.trim().toLowerCase();
    const list = Array.isArray(realProducts) ? realProducts.filter(Boolean) : [];
    if (!q) return list.slice(0, 12);
    return list
      .filter((p) => {
        const hay = `${p.name || ''} ${p.model || ''} ${p.brand || ''} ${getRealProductSku(p)}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 12);
  }, [realProducts, addProductSearch]);

  // =================== SALES PREVIEW CALCULATIONS ===================
  const saleSummary = useMemo(() => {
    if (!saleDraft) {
      return {
        subtotal: 0,
        itemDiscounts: 0,
        billDiscount: 0,
        totalPayable: 0,
        hasUnresolvedProduct: false,
        hasStockWarning: false,
        validItemCount: 0,
      };
    }
    let subtotal = 0;
    let itemDiscounts = 0;
    let hasUnresolvedProduct = false;
    let hasStockWarning = false;
    let validItemCount = 0;

    for (const item of saleDraft.items) {
      if (!item.selectedMatch) {
        hasUnresolvedProduct = true;
        continue;
      }
      validItemCount += 1;
      const qty = Math.max(1, Number(item.quantity) || 1);
      const unitP = Math.max(0, Number(item.unitPrice) || 0);
      const disc = Math.max(0, Number(item.itemDiscount) || 0);
      subtotal += unitP * qty;
      itemDiscounts += disc;
      if (item.selectedMatch.stock <= 0 || qty > item.selectedMatch.stock) {
        hasStockWarning = true;
      }
    }

    const billDiscount = Math.max(0, Number(saleDraft.discount) || 0);
    const totalPayable = Math.max(0, subtotal - itemDiscounts - billDiscount);

    return {
      subtotal,
      itemDiscounts,
      billDiscount,
      totalPayable,
      hasUnresolvedProduct,
      hasStockWarning,
      validItemCount,
    };
  }, [saleDraft]);

  // =================== SERVICE PREVIEW CALCULATIONS ===================
  const serviceSummary = useMemo(() => {
    if (!serviceDraft) {
      return { estNum: 0, advNum: 0, balance: 0, advanceExceedsEstimate: false, hasEstimate: false };
    }
    const estNum = Number(serviceDraft.estimatedCost) || 0;
    const advNum = Number(serviceDraft.advanceAmount) || 0;
    const hasEstimate = serviceDraft.estimatedCost.trim() !== '' && estNum > 0;
    const advanceExceedsEstimate = hasEstimate && advNum > estNum;
    const balance = hasEstimate ? Math.max(0, estNum - advNum) : 0;
    return { estNum, advNum, balance, advanceExceedsEstimate, hasEstimate };
  }, [serviceDraft]);

  // =================== SALES HANDLERS ===================
  const updateSaleItem = (draftId: string, fn: (item: SaleVoiceProductDraft) => SaleVoiceProductDraft) => {
    onUpdateSaleDraft((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.draftId === draftId ? fn(it) : it)),
    }));
  };

  const removeSaleItem = (draftId: string) => {
    onUpdateSaleDraft((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.draftId !== draftId),
    }));
  };

  const selectRealProductForDraft = (draftId: string, match: RealInventoryMatch) => {
    updateSaleItem(draftId, (it) => ({
      ...it,
      selectedProductId: match.id,
      selectedMatch: match,
      needsManualSelection: false,
      showCatalogBrowser: false,
      // Keep spoken price if user explicitly spoke one, else use real master inventory price
      unitPrice: it.spokenPrice > 0 ? it.spokenPrice : match.price,
    }));
  };

  const addRealProductRow = (prod: any) => {
    const match = toRealMatch(prod);
    onUpdateSaleDraft((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          draftId: `voice-sale-add-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          spokenName: match.name,
          spokenSku: match.sku,
          spokenBrand: match.brand,
          spokenModel: match.model,
          spokenPrice: 0,
          candidates: [match],
          needsManualSelection: false,
          selectedProductId: match.id,
          selectedMatch: match,
          quantity: 1,
          unitPrice: match.price,
          itemDiscount: 0,
          showCatalogBrowser: false,
        },
      ],
    }));
    setShowAddProductPicker(false);
    setAddProductSearch('');
  };

  const applyCustomerPickSale = (cust: CustomerMatchRecord) => {
    onUpdateSaleDraft((prev) => ({
      ...prev,
      matchedCustomer: cust,
      customerName: cust.name,
      customerMobile: cust.phone || prev.customerMobile,
    }));
  };

  const applyCustomerPickService = (cust: CustomerMatchRecord) => {
    onUpdateServiceDraft((prev) => ({
      ...prev,
      matchedCustomer: cust,
      customerName: cust.name,
      customerMobile: cust.phone || prev.customerMobile,
    }));
  };

  // Manual field conflict detectors
  const hasConflict = (existingVal: string | undefined, newVal: string | undefined): boolean => {
    const a = String(existingVal || '').trim();
    const b = String(newVal || '').trim();
    return Boolean(a && b && a.toLowerCase() !== b.toLowerCase());
  };

  const handleConfirmClick = () => {
    if (mode === 'sale' && saleDraft && onConfirmSale) {
      const nameConflict = hasConflict(existingSaleSnapshot?.customerName, saleDraft.customerName);
      const mobileConflict = hasConflict(existingSaleSnapshot?.customerMobile, saleDraft.customerMobile);
      const remarksConflict = hasConflict(existingSaleSnapshot?.remarks, saleDraft.remarks);
      const discountConflict =
        Boolean(existingSaleSnapshot && existingSaleSnapshot.discountAmount > 0) &&
        saleDraft.discount > 0 &&
        existingSaleSnapshot!.discountAmount !== saleDraft.discount;

      const confirmedItems = saleDraft.items
        .filter((it) => Boolean(it.selectedMatch))
        .map((it) => ({
          selectedProduct: it.selectedMatch!.rawProduct,
          quantity: Math.max(1, Number(it.quantity) || 1),
          unitPrice: Math.max(0, Number(it.unitPrice) || 0),
          itemDiscount: Math.max(0, Number(it.itemDiscount) || 0),
        }));

      const payload: ConfirmedSaleVoicePayload = {
        customerName:
          saleDraft.customerName && (!nameConflict || overwriteFlags.saleName)
            ? saleDraft.customerName.trim()
            : undefined,
        customerMobile:
          saleDraft.customerMobile && (!mobileConflict || overwriteFlags.saleMobile)
            ? normalizeMobileDigits(saleDraft.customerMobile)
            : undefined,
        customerAddress: saleDraft.matchedCustomer?.address || undefined,
        customerEmail: saleDraft.matchedCustomer?.email || undefined,
        items: confirmedItems,
        discount:
          saleDraft.discount > 0 && (!discountConflict || overwriteFlags.saleDiscount)
            ? saleDraft.discount
            : undefined,
        // Strictly leave unselected if missing/unclear
        paymentMode: saleDraft.paymentMode || undefined,
        upiSubMode: saleDraft.paymentMode === 'UPI' ? saleDraft.upiSubMode : undefined,
        exchangeDetails: saleDraft.exchangeDetails.trim() || undefined,
        remarks:
          saleDraft.remarks.trim() && (!remarksConflict || overwriteFlags.saleRemarks)
            ? saleDraft.remarks.trim()
            : undefined,
        cartAction,
      };
      onConfirmSale(payload);
    }

    if (mode === 'service' && serviceDraft && onConfirmService) {
      const nameConflict = hasConflict(existingServiceSnapshot?.customerName, serviceDraft.customerName);
      const mobileConflict = hasConflict(existingServiceSnapshot?.customerMobile, serviceDraft.customerMobile);
      const brandConflict = hasConflict(existingServiceSnapshot?.deviceBrand, serviceDraft.brand);
      const modelConflict = hasConflict(existingServiceSnapshot?.deviceModel, serviceDraft.model);
      const problemConflict = hasConflict(existingServiceSnapshot?.problem, serviceDraft.problem);
      const estConflict = hasConflict(existingServiceSnapshot?.estimatedCost, serviceDraft.estimatedCost);
      const advConflict = hasConflict(existingServiceSnapshot?.advanceAmount, serviceDraft.advanceAmount);
      const remarksConflict = hasConflict(existingServiceSnapshot?.remarks, serviceDraft.remarks);

      const payload: ConfirmedServiceVoicePayload = {
        customerName:
          serviceDraft.customerName.trim() && (!nameConflict || overwriteFlags.svcName)
            ? serviceDraft.customerName.trim()
            : undefined,
        customerMobile:
          serviceDraft.customerMobile.trim() && (!mobileConflict || overwriteFlags.svcMobile)
            ? normalizeMobileDigits(serviceDraft.customerMobile)
            : undefined,
        customerAddress: serviceDraft.matchedCustomer?.address || undefined,
        brand:
          serviceDraft.brand.trim() && (!brandConflict || overwriteFlags.svcBrand)
            ? serviceDraft.brand.trim()
            : undefined,
        model:
          serviceDraft.model.trim() && (!modelConflict || overwriteFlags.svcModel)
            ? serviceDraft.model.trim()
            : undefined,
        problem:
          serviceDraft.problem.trim() && (!problemConflict || overwriteFlags.svcProblem)
            ? serviceDraft.problem.trim()
            : undefined,
        estimatedCost:
          serviceDraft.estimatedCost.trim() && (!estConflict || overwriteFlags.svcEst)
            ? serviceDraft.estimatedCost.trim()
            : undefined,
        advanceAmount:
          serviceDraft.advanceAmount.trim() && (!advConflict || overwriteFlags.svcAdv)
            ? serviceDraft.advanceAmount.trim()
            : undefined,
        remarks:
          serviceDraft.remarks.trim() && (!remarksConflict || overwriteFlags.svcRemarks)
            ? serviceDraft.remarks.trim()
            : undefined,
      };
      onConfirmService(payload);
    }
  };

  const activeMobile = mode === 'sale' ? saleDraft?.customerMobile || '' : serviceDraft?.customerMobile || '';
  const mobileHasDigits = activeMobile.replace(/\D/g, '').length > 0;
  const mobileIsValid = !mobileHasDigits || isValidIndianMobileNumber(activeMobile);

  const canConfirmSale =
    mode === 'sale' &&
    Boolean(saleDraft) &&
    !saleSummary.hasUnresolvedProduct &&
    !saleSummary.hasStockWarning;

  const canConfirmService =
    mode === 'service' && Boolean(serviceDraft) && !serviceSummary.advanceExceedsEstimate;

  const brandModelsList =
    mode === 'service' && serviceDraft?.brand ? popularModels[serviceDraft.brand] || [] : [];

  return (
    <div className="space-y-3">
      {/* Editable Recognized Speech Transcript */}
      <VoiceTranscript
        mode={mode}
        liveTranscript={transcript}
        isListening={false}
        editable={true}
        onReParseTranscript={onReParseTranscript}
      />

      {/* Smart Voice Command Bar (Quick Targeted Corrections) */}
      <div className="rounded-[16px] bg-gradient-to-r from-rose-50/90 via-white/90 to-pink-50/90 border border-rose-200/80 px-3 py-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-wider text-rose-700 flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            Voice Command Edit
          </p>
          <p className="text-[10.5px] font-semibold text-slate-600 truncate">
            {isCommandListening
              ? 'Listening… e.g. "Change quantity to 2" or "Change price to 14000"'
              : commandFeedback || 'Say "Change Customer Name / Mobile / Quantity / Price / Advance"'}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleCommandMic}
          className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10.5px] font-extrabold transition-all active:scale-95 ${
            isCommandListening
              ? 'bg-rose-600 text-white shadow-[0_4px_12px_rgba(225,29,72,0.45)] animate-pulse'
              : 'bg-white text-rose-700 border border-rose-200 shadow-xs hover:bg-rose-50'
          }`}
        >
          {isCommandListening ? <Square className="w-3 h-3 fill-white" /> : <Mic className="w-3 h-3" />}
          {isCommandListening ? 'Done' : 'Command'}
        </button>
      </div>

      {/* ===================== SALES CONFIRMATION FORM ===================== */}
      {mode === 'sale' && saleDraft && (
        <div className="space-y-3">
          {/* Customer Matching Section */}
          <div
            className={`rounded-[18px] bg-white/85 border p-3 space-y-2.5 transition-all ${
              editHighlight ? 'border-rose-400 ring-2 ring-rose-200/70' : 'border-white/95'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-600">
                Customer Details
              </span>
              {saleDraft.matchedCustomer ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                  <UserCheck className="w-3 h-3" />
                  Existing Customer
                </span>
              ) : saleDraft.customerName || saleDraft.customerMobile ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg">
                  <UserPlus className="w-3 h-3" />
                  New Customer
                </span>
              ) : null}
            </div>

            {saleDraft.matchedCustomers.length > 1 && (
              <div className="rounded-xl bg-amber-50/90 border border-amber-200 p-2 space-y-1.5">
                <p className="text-[10px] font-extrabold text-amber-800">
                  Matching existing customers found — tap to link:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {saleDraft.matchedCustomers.map((c) => {
                    const active = saleDraft.matchedCustomer?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => applyCustomerPickSale(c)}
                        className={`text-[10.5px] font-bold px-2 py-1 rounded-lg border transition-all ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-700 border-amber-200 hover:bg-amber-100/60'
                        }`}
                      >
                        {c.name} {c.phone ? `• ${c.phone}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Customer Name</label>
                <input
                  type="text"
                  value={saleDraft.customerName}
                  onChange={(e) =>
                    onUpdateSaleDraft((p) => ({ ...p, customerName: e.target.value }))
                  }
                  placeholder="Customer name"
                  className="w-full rounded-xl bg-white border border-rose-100 px-2.5 py-2 text-[12px] font-bold text-slate-800 focus:outline-none focus:border-rose-400"
                />
                {hasConflict(existingSaleSnapshot?.customerName, saleDraft.customerName) && (
                  <label className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(overwriteFlags.saleName)}
                      onChange={() => toggleOverwrite('saleName')}
                      className="accent-rose-600"
                    />
                    Replace "{existingSaleSnapshot?.customerName}"
                  </label>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  maxLength={10}
                  value={saleDraft.customerMobile}
                  onChange={(e) =>
                    onUpdateSaleDraft((p) => ({
                      ...p,
                      customerMobile: e.target.value.replace(/\D/g, '').slice(0, 10),
                    }))
                  }
                  placeholder="10-digit mobile"
                  className={`w-full rounded-xl bg-white border px-2.5 py-2 text-[12px] font-bold text-slate-800 focus:outline-none ${
                    mobileIsValid
                      ? 'border-rose-100 focus:border-rose-400'
                      : 'border-red-400 bg-red-50/40'
                  }`}
                />
                {!mobileIsValid && (
                  <p className="text-[9.5px] font-bold text-red-600 mt-0.5 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    Enter valid 10-digit Indian mobile (6–9)
                  </p>
                )}
                {hasConflict(existingSaleSnapshot?.customerMobile, saleDraft.customerMobile) && (
                  <label className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(overwriteFlags.saleMobile)}
                      onChange={() => toggleOverwrite('saleMobile')}
                      className="accent-rose-600"
                    />
                    Replace "{existingSaleSnapshot?.customerMobile}"
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Multi-Product Real Inventory Matching Section */}
          <div className="rounded-[18px] bg-white/85 border border-white/95 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-rose-600" />
                Matched Inventory Items ({saleDraft.items.length})
              </span>
              <button
                type="button"
                onClick={() => setShowAddProductPicker((v) => !v)}
                className="inline-flex items-center gap-1 text-[10px] font-extrabold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-1 rounded-lg active:scale-95"
              >
                <Plus className="w-3 h-3" />
                Add Stock Item
              </button>
            </div>

            {existingSaleSnapshot && existingSaleSnapshot.cartCount > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-rose-50/70 border border-rose-100 px-2.5 py-1.5">
                <span className="text-[10.5px] font-bold text-slate-700">
                  Cart already has {existingSaleSnapshot.cartCount} item(s):
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCartAction('add')}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      cartAction === 'add'
                        ? 'bg-rose-600 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setCartAction('replace')}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      cartAction === 'replace'
                        ? 'bg-rose-600 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    Replace
                  </button>
                </div>
              </div>
            )}

            {saleDraft.items.length === 0 && (
              <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3 py-2 text-[11px] font-bold text-amber-800">
                No product was detected in speech. Use "Add Stock Item" above or speak again.
              </div>
            )}

            {saleDraft.items.map((item, idx) => {
              const matched = item.selectedMatch;
              const stockInsufficient =
                Boolean(matched) && (matched!.stock <= 0 || item.quantity > matched!.stock);
              const priceDiffers =
                Boolean(matched) && item.spokenPrice > 0 && item.spokenPrice !== matched!.price;
              const searchVal = catalogSearchByDraft[item.draftId] || '';
              const browserList = (realProducts || [])
                .filter((p) => {
                  if (!searchVal.trim()) return true;
                  const q = searchVal.trim().toLowerCase();
                  return `${p.name || ''} ${p.model || ''} ${p.brand || ''} ${getRealProductSku(p)}`
                    .toLowerCase()
                    .includes(q);
                })
                .slice(0, 10);

              return (
                <div
                  key={item.draftId}
                  className={`rounded-2xl border p-2.5 space-y-2 ${
                    !matched || stockInsufficient
                      ? 'bg-amber-50/60 border-amber-300'
                      : 'bg-white border-rose-100/90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-black text-rose-600">#{idx + 1}</span>
                        <span className="text-[12px] font-extrabold text-slate-900 truncate">
                          {matched ? matched.name : item.spokenName || 'Unmatched Product'}
                        </span>
                      </div>
                      {matched ? (
                        <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[10px] font-bold text-slate-500">
                          {matched.sku && <span>SKU: {matched.sku}</span>}
                          <span
                            className={
                              stockInsufficient ? 'text-red-600 font-extrabold' : 'text-emerald-700'
                            }
                          >
                            • Stock: {matched.stock}
                          </span>
                          <span>• Master: ₹{matched.price.toLocaleString('en-IN')}</span>
                        </div>
                      ) : (
                        <p className="text-[10px] font-bold text-amber-800 mt-0.5">
                          Spoken: "{item.spokenName || item.spokenSku || 'Unknown'}"
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateSaleItem(item.draftId, (it) => ({
                            ...it,
                            showCatalogBrowser: !it.showCatalogBrowser,
                          }))
                        }
                        className="text-[10px] font-extrabold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-1 rounded-lg"
                      >
                        {matched ? 'Change' : 'Pick Stock'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSaleItem(item.draftId)}
                        aria-label="Remove product"
                        className="p-1 text-slate-400 hover:text-red-600 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Case A: Multiple products matched -> ask user to pick real item */}
                  {!matched && item.candidates.length > 0 && (
                    <div className="rounded-xl bg-white/95 border border-amber-200 p-2 space-y-1.5">
                      <p className="text-[10.5px] font-extrabold text-amber-800 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Multiple products match — select the correct item:
                      </p>
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {item.candidates.map((cand) => (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() => selectRealProductForDraft(item.draftId, cand)}
                            className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-rose-50/50 hover:bg-rose-100/70 border border-rose-100 transition-all"
                          >
                            <div className="min-w-0">
                              <p className="text-[11.5px] font-extrabold text-slate-900 truncate">
                                {cand.name}
                              </p>
                              <p className="text-[9.5px] font-bold text-slate-500">
                                {cand.sku ? `SKU: ${cand.sku} • ` : ''}Stock: {cand.stock}
                              </p>
                            </div>
                            <span className="text-[11px] font-black text-rose-700 shrink-0">
                              ₹{cand.price.toLocaleString('en-IN')}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Case B: Product NOT found in real inventory */}
                  {!matched && item.candidates.length === 0 && (
                    <div className="rounded-xl bg-red-50/90 border border-red-200 p-2 text-[10.5px] font-bold text-red-700 flex items-start gap-1.5">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Product not found in current inventory. Tap "Pick Stock" to choose a real
                        item or remove this line.
                      </span>
                    </div>
                  )}

                  {/* Inline Real Inventory Search Picker */}
                  {item.showCatalogBrowser && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2 space-y-1.5">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchVal}
                          onChange={(e) =>
                            setCatalogSearchByDraft((prev) => ({
                              ...prev,
                              [item.draftId]: e.target.value,
                            }))
                          }
                          placeholder="Search real stock by name or SKU..."
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold focus:outline-none focus:border-rose-400"
                        />
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1">
                        {browserList.length === 0 ? (
                          <p className="text-[10.5px] text-slate-500 font-semibold text-center py-2">
                            No matching stock items found
                          </p>
                        ) : (
                          browserList.map((prod) => {
                            const m = toRealMatch(prod);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => selectRealProductForDraft(item.draftId, m)}
                                className="w-full text-left flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200/80"
                              >
                                <div className="min-w-0">
                                  <p className="text-[11px] font-extrabold text-slate-800 truncate">
                                    {m.name}
                                  </p>
                                  <p className="text-[9.5px] font-bold text-slate-500">
                                    {m.sku ? `${m.sku} • ` : ''}Stock: {m.stock}
                                  </p>
                                </div>
                                <span className="text-[11px] font-black text-rose-700 shrink-0">
                                  ₹{m.price.toLocaleString('en-IN')}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  {/* Warnings & Editable Qty / Sale Price when matched */}
                  {matched && (
                    <>
                      {stockInsufficient && (
                        <div className="rounded-xl bg-red-50 border border-red-200 px-2.5 py-1.5 text-[10.5px] font-extrabold text-red-700 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {matched.stock <= 0
                            ? 'Out of stock in inventory (0 available). Remove or pick another item.'
                            : `Insufficient stock: Requested ${item.quantity}, only ${matched.stock} available.`}
                        </div>
                      )}

                      {priceDiffers && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-amber-800">
                            Spoken ₹{item.spokenPrice.toLocaleString('en-IN')} vs Master ₹
                            {matched.price.toLocaleString('en-IN')} (master price won't change)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateSaleItem(item.draftId, (it) => ({
                                ...it,
                                unitPrice: matched.price,
                              }))
                            }
                            className="shrink-0 text-[9.5px] font-extrabold text-amber-900 bg-white border border-amber-300 px-2 py-0.5 rounded-md"
                          >
                            Use Master
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2 pt-0.5">
                        <div>
                          <label className="block text-[9.5px] font-bold text-slate-500 mb-1">Qty</label>
                          <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-1 py-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateSaleItem(item.draftId, (it) => ({
                                  ...it,
                                  quantity: Math.max(1, it.quantity - 1),
                                }))
                              }
                              className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="text-[12px] font-black text-slate-900">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateSaleItem(item.draftId, (it) => ({
                                  ...it,
                                  quantity: it.quantity + 1,
                                }))
                              }
                              className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[9.5px] font-bold text-slate-500 mb-1">
                            Sale Price (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={item.unitPrice || ''}
                            onChange={(e) =>
                              updateSaleItem(item.draftId, (it) => ({
                                ...it,
                                unitPrice: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-full rounded-xl bg-white border border-rose-100 px-2 py-1.5 text-[12px] font-extrabold text-slate-900 focus:outline-none focus:border-rose-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[9.5px] font-bold text-slate-500 mb-1">
                            Line Total
                          </label>
                          <div className="rounded-xl bg-rose-50/70 border border-rose-100 px-2 py-1.5 text-[12px] font-black text-rose-700">
                            ₹
                            {Math.max(
                              0,
                              item.unitPrice * item.quantity - (item.itemDiscount || 0)
                            ).toLocaleString('en-IN')}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}

            {/* Add Another Real Stock Item Picker */}
            {showAddProductPicker && (
              <div className="rounded-xl bg-slate-50 border border-rose-200 p-2.5 space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={addProductSearch}
                    onChange={(e) => setAddProductSearch(e.target.value)}
                    placeholder="Search existing inventory to add..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold focus:outline-none focus:border-rose-400"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {filteredAddCatalog.map((prod) => {
                    const m = toRealMatch(prod);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => addRealProductRow(prod)}
                        className="w-full text-left flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200/80"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-extrabold text-slate-800 truncate">{m.name}</p>
                          <p className="text-[9.5px] font-bold text-slate-500">
                            {m.sku ? `${m.sku} • ` : ''}Stock: {m.stock}
                          </p>
                        </div>
                        <span className="text-[11px] font-black text-rose-700">
                          ₹{m.price.toLocaleString('en-IN')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Payment, Discount, Exchange & Remarks */}
          <div className="rounded-[18px] bg-white/85 border border-white/95 p-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  Bill Discount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={saleDraft.discount || ''}
                  onChange={(e) =>
                    onUpdateSaleDraft((p) => ({
                      ...p,
                      discount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  placeholder="0"
                  className="w-full rounded-xl bg-white border border-rose-100 px-2.5 py-2 text-[12px] font-extrabold text-slate-800 focus:outline-none focus:border-rose-400"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  Exchange Details
                </label>
                <input
                  type="text"
                  value={saleDraft.exchangeDetails}
                  onChange={(e) =>
                    onUpdateSaleDraft((p) => ({ ...p, exchangeDetails: e.target.value }))
                  }
                  placeholder="Optional exchange note"
                  className="w-full rounded-xl bg-white border border-rose-100 px-2.5 py-2 text-[12px] font-bold text-slate-800 focus:outline-none focus:border-rose-400"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-slate-500">Payment Mode</label>
                {!saleDraft.paymentMode && (
                  <span className="text-[9.5px] font-bold text-slate-400">
                    Not detected — leave unselected or pick
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['Cash', 'UPI', 'Card', 'Credit'] as ExtractedPaymentMode[]).map((pm) => {
                  const selected = saleDraft.paymentMode === pm;
                  return (
                    <button
                      key={pm}
                      type="button"
                      onClick={() =>
                        onUpdateSaleDraft((p) => ({
                          ...p,
                          paymentMode: p.paymentMode === pm ? '' : pm,
                          upiSubMode: pm === 'UPI' ? p.upiSubMode || 'GPAY' : '',
                        }))
                      }
                      className={`py-1.5 rounded-xl text-[11px] font-extrabold border transition-all ${
                        selected
                          ? 'bg-gradient-to-r from-rose-500 to-rose-600 text-white border-rose-600 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-rose-200'
                      }`}
                    >
                      {pm}
                    </button>
                  );
                })}
              </div>

              {saleDraft.paymentMode === 'UPI' && (
                <div className="flex items-center gap-1.5 mt-1.5">
                  <span className="text-[10px] font-bold text-slate-500">UPI App:</span>
                  {(['GPAY', 'QR'] as const).map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => onUpdateSaleDraft((p) => ({ ...p, upiSubMode: sub }))}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border ${
                        saleDraft.upiSubMode === sub
                          ? 'bg-rose-100 text-rose-700 border-rose-300'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {sub === 'GPAY' ? 'Google Pay' : 'QR Code'}
                    </button>
                  ))}
                </div>
              )}

              {(saleDraft.paymentMode === 'Card' || saleDraft.paymentMode === 'Credit') && (
                <p className="text-[10px] font-semibold text-slate-500 mt-1">
                  Note: Existing Sales Entry buttons are Cash / QR / Google Pay — "{saleDraft.paymentMode}"
                  will be noted in Remarks cleanly.
                </p>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">Remarks</label>
              <input
                type="text"
                value={saleDraft.remarks}
                onChange={(e) => onUpdateSaleDraft((p) => ({ ...p, remarks: e.target.value }))}
                placeholder="Optional sale remarks"
                className="w-full rounded-xl bg-white border border-rose-100 px-2.5 py-2 text-[12px] font-semibold text-slate-800 focus:outline-none focus:border-rose-400"
              />
            </div>

            {/* Live Sales Total Preview (Matches Existing Sales Calculation) */}
            <div className="rounded-xl bg-gradient-to-r from-rose-50 via-white to-pink-50 border border-rose-200/80 px-3 py-2 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                  Calculated Total Payable
                </p>
                <p className="text-[10px] font-semibold text-slate-500">
                  Subtotal ₹{saleSummary.subtotal.toLocaleString('en-IN')}
                  {saleSummary.billDiscount + saleSummary.itemDiscounts > 0
                    ? ` − Discount ₹${(
                        saleSummary.billDiscount + saleSummary.itemDiscounts
                      ).toLocaleString('en-IN')}`
                    : ''}
                </p>
              </div>
              <span className="text-[17px] font-black text-rose-700 tabular-nums">
                ₹{saleSummary.totalPayable.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ===================== SERVICE CONFIRMATION FORM ===================== */}
      {mode === 'service' && serviceDraft && (
        <div className="space-y-3">
          {/* Preserved Service ID & Rules Strip */}
          <div className="rounded-[15px] bg-white/80 border border-rose-100 px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold text-slate-700">
              <Wrench className="w-3.5 h-3.5 text-rose-600" />
              <span>
                Service ID:{' '}
                <span className="text-rose-700">
                  {existingServiceSnapshot?.serviceIdPreview || 'Auto-generated'}
                </span>
              </span>
            </div>
            <span className="text-[9.5px] font-bold text-slate-500">Status & Tech preserved</span>
          </div>

          {/* Customer Matching Section */}
          <div
            className={`rounded-[18px] bg-white/85 border p-3 space-y-2.5 transition-all ${
              editHighlight ? 'border-rose-400 ring-2 ring-rose-200/70' : 'border-white/95'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-600">
                Customer Details
              </span>
              {serviceDraft.matchedCustomer ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                  <UserCheck className="w-3 h-3" />
                  Existing Customer
                </span>
              ) : serviceDraft.customerName || serviceDraft.customerMobile ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg">
                  <UserPlus className="w-3 h-3" />
                  New Customer
                </span>
              ) : null}
            </div>

            {serviceDraft.matchedCustomers.length > 1 && (
              <div className="rounded-xl bg-amber-50/90 border border-amber-200 p-2 space-y-1.5">
                <p className="text-[10px] font-extrabold text-amber-800">
                  Matching existing customers — tap to select:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {serviceDraft.matchedCustomers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => applyCustomerPickService(c)}
                      className={`text-[10.5px] font-bold px-2 py-1 rounded-lg border ${
                        serviceDraft.matchedCustomer?.id === c.id
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-amber-200'
                      }`}
                    >
                      {c.name} {c.phone ? `• ${c.phone}` : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Customer Name</label>
                <input
                  type="text"
                  value={serviceDraft.customerName}
                  onChange={(e) =>
                    onUpdateServiceDraft((p) => ({ ...p, customerName: e.target.value }))
                  }
                  placeholder="Customer name"
                  className="w-full rounded-xl bg-white border border-rose-100 px-2.5 py-2 text-[12px] font-bold text-slate-800 focus:outline-none focus:border-rose-400"
                />
                {hasConflict(existingServiceSnapshot?.customerName, serviceDraft.customerName) && (
                  <label className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(overwriteFlags.svcName)}
                      onChange={() => toggleOverwrite('svcName')}
                      className="accent-rose-600"
                    />
                    Replace "{existingServiceSnapshot?.customerName}"
                  </label>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  maxLength={10}
                  value={serviceDraft.customerMobile}
                  onChange={(e) =>
                    onUpdateServiceDraft((p) => ({
                      ...p,
                      customerMobile: e.target.value.replace(/\D/g, '').slice(0, 10),
                    }))
                  }
                  placeholder="10-digit mobile"
                  className={`w-full rounded-xl bg-white border px-2.5 py-2 text-[12px] font-bold text-slate-800 focus:outline-none ${
                    mobileIsValid
                      ? 'border-rose-100 focus:border-rose-400'
                      : 'border-red-400 bg-red-50/40'
                  }`}
                />
                {!mobileIsValid && (
                  <p className="text-[9.5px] font-bold text-red-600 mt-0.5 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    Invalid 10-digit Indian mobile
                  </p>
                )}
                {hasConflict(existingServiceSnapshot?.customerMobile, serviceDraft.customerMobile) && (
                  <label className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(overwriteFlags.svcMobile)}
                      onChange={() => toggleOverwrite('svcMobile')}
                      className="accent-rose-600"
                    />
                    Replace "{existingServiceSnapshot?.customerMobile}"
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Device Brand, Model & Full Complaint */}
          <div className="rounded-[18px] bg-white/85 border border-white/95 p-3 space-y-2.5">
            {serviceDraft.isModelUnclear && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 px-2.5 py-1.5 text-[10.5px] font-extrabold text-amber-800 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Model name is unclear or missing — please verify or enter the exact device model.
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Brand</label>
                <select
                  value={serviceDraft.brand}
                  onChange={(e) =>
                    onUpdateServiceDraft((p) => ({ ...p, brand: e.target.value }))
                  }
                  className="w-full rounded-xl bg-white border border-rose-100 px-2.5 py-2 text-[12px] font-bold text-slate-800 focus:outline-none focus:border-rose-400"
                >
                  <option value="">Select Brand</option>
                  {availableBrands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                  {serviceDraft.brand && !availableBrands.includes(serviceDraft.brand) && (
                    <option value={serviceDraft.brand}>{serviceDraft.brand}</option>
                  )}
                </select>
                {hasConflict(existingServiceSnapshot?.deviceBrand, serviceDraft.brand) && (
                  <label className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(overwriteFlags.svcBrand)}
                      onChange={() => toggleOverwrite('svcBrand')}
                      className="accent-rose-600"
                    />
                    Replace "{existingServiceSnapshot?.deviceBrand}"
                  </label>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Model</label>
                <input
                  type="text"
                  list="quick-voice-service-models"
                  value={serviceDraft.model}
                  onChange={(e) =>
                    onUpdateServiceDraft((p) => ({
                      ...p,
                      model: e.target.value,
                      isModelUnclear: e.target.value.trim().length === 0,
                    }))
                  }
                  placeholder="Exact model"
                  className={`w-full rounded-xl bg-white border px-2.5 py-2 text-[12px] font-bold text-slate-800 focus:outline-none ${
                    serviceDraft.isModelUnclear
                      ? 'border-amber-400 bg-amber-50/40'
                      : 'border-rose-100 focus:border-rose-400'
                  }`}
                />
                <datalist id="quick-voice-service-models">
                  {brandModelsList.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
                {hasConflict(existingServiceSnapshot?.deviceModel, serviceDraft.model) && (
                  <label className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(overwriteFlags.svcModel)}
                      onChange={() => toggleOverwrite('svcModel')}
                      className="accent-rose-600"
                    />
                    Replace "{existingServiceSnapshot?.deviceModel}"
                  </label>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">
                Problem / Complaint (Full Details)
              </label>
              <textarea
                rows={2}
                value={serviceDraft.problem}
                onChange={(e) =>
                  onUpdateServiceDraft((p) => ({ ...p, problem: e.target.value }))
                }
                placeholder="Complete device complaint..."
                className="w-full rounded-xl bg-white border border-rose-100 px-2.5 py-2 text-[12px] font-semibold text-slate-800 focus:outline-none focus:border-rose-400 resize-none"
              />
              {hasConflict(existingServiceSnapshot?.problem, serviceDraft.problem) && (
                <label className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(overwriteFlags.svcProblem)}
                    onChange={() => toggleOverwrite('svcProblem')}
                    className="accent-rose-600"
                  />
                  Replace existing complaint
                </label>
              )}
            </div>

            {/* Cost, Advance & Live Balance Calculation */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  Estimated Cost (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={serviceDraft.estimatedCost}
                  onChange={(e) =>
                    onUpdateServiceDraft((p) => ({ ...p, estimatedCost: e.target.value }))
                  }
                  placeholder="Not spoken"
                  className="w-full rounded-xl bg-white border border-rose-100 px-2.5 py-2 text-[12px] font-extrabold text-slate-900 focus:outline-none focus:border-rose-400"
                />
                {hasConflict(existingServiceSnapshot?.estimatedCost, serviceDraft.estimatedCost) && (
                  <label className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(overwriteFlags.svcEst)}
                      onChange={() => toggleOverwrite('svcEst')}
                      className="accent-rose-600"
                    />
                    Replace ₹{existingServiceSnapshot?.estimatedCost}
                  </label>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  Advance Amount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={serviceDraft.advanceAmount}
                  onChange={(e) =>
                    onUpdateServiceDraft((p) => ({ ...p, advanceAmount: e.target.value }))
                  }
                  placeholder="0"
                  className={`w-full rounded-xl bg-white border px-2.5 py-2 text-[12px] font-extrabold text-slate-900 focus:outline-none ${
                    serviceSummary.advanceExceedsEstimate
                      ? 'border-red-400 bg-red-50/40'
                      : 'border-rose-100 focus:border-rose-400'
                  }`}
                />
                {hasConflict(existingServiceSnapshot?.advanceAmount, serviceDraft.advanceAmount) && (
                  <label className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(overwriteFlags.svcAdv)}
                      onChange={() => toggleOverwrite('svcAdv')}
                      className="accent-rose-600"
                    />
                    Replace ₹{existingServiceSnapshot?.advanceAmount}
                  </label>
                )}
              </div>
            </div>

            {serviceSummary.advanceExceedsEstimate && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-2.5 py-1.5 text-[10.5px] font-extrabold text-red-700 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Advance amount (₹{serviceSummary.advNum.toLocaleString('en-IN')}) cannot exceed
                Estimated Cost (₹{serviceSummary.estNum.toLocaleString('en-IN')}).
              </div>
            )}

            <div className="rounded-xl bg-gradient-to-r from-rose-50 via-white to-pink-50 border border-rose-200/80 px-3 py-2 flex items-center justify-between">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-rose-700">
                Balance Amount
              </span>
              <span className="text-[15px] font-black text-rose-700 tabular-nums">
                {serviceSummary.hasEstimate
                  ? `₹${serviceSummary.balance.toLocaleString('en-IN')}`
                  : 'Pending Estimate'}
              </span>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">Remarks</label>
              <input
                type="text"
                value={serviceDraft.remarks}
                onChange={(e) =>
                  onUpdateServiceDraft((p) => ({ ...p, remarks: e.target.value }))
                }
                placeholder="Accessories / password / extra notes"
                className="w-full rounded-xl bg-white border border-rose-100 px-2.5 py-2 text-[12px] font-semibold text-slate-800 focus:outline-none focus:border-rose-400"
              />
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons Footer */}
      <div className="pt-1 space-y-2">
        {mode === 'sale' && !canConfirmSale && (
          <p className="text-[10.5px] font-extrabold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5 text-center">
            {saleSummary.hasUnresolvedProduct
              ? 'Select a real inventory item or remove unmatched lines before filling form.'
              : 'Adjust quantity to available stock before filling form.'}
          </p>
        )}

        <button
          type="button"
          onClick={handleConfirmClick}
          disabled={mode === 'sale' ? !canConfirmSale : !canConfirmService}
          className="w-full py-3 rounded-[16px] bg-gradient-to-r from-[#F43F5E] via-[#E11D48] to-[#BE123C] text-white text-[13px] font-black tracking-wide shadow-[0_10px_24px_-6px_rgba(225,29,72,0.52)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-45 disabled:grayscale"
        >
          <CheckCircle2 className="w-4 h-4" />
          Confirm &amp; Fill Form
        </button>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setEditHighlight((v) => !v)}
            className="py-2 rounded-[14px] bg-white/90 border border-rose-200 text-rose-700 text-[11px] font-extrabold flex items-center justify-center gap-1 active:scale-95"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={onRetry}
            className="py-2 rounded-[14px] bg-white/90 border border-slate-200 text-slate-700 text-[11px] font-extrabold flex items-center justify-center gap-1 active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retry
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="py-2 rounded-[14px] bg-slate-100/90 border border-slate-200 text-slate-600 text-[11px] font-extrabold flex items-center justify-center gap-1 active:scale-95"
          >
            Cancel
          </button>
        </div>

        <p className="text-[10px] font-semibold text-slate-500 text-center flex items-center justify-center gap-1">
          <Check className="w-3 h-3 text-emerald-600" />
          Fills form fields only — tap the page's Save button to complete.
        </p>
      </div>
    </div>
  );
};
