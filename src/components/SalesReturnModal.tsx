import React, { useEffect, useMemo, useState } from 'react';
import {
  RotateCcw,
  X,
  CheckCircle2,
  DollarSign,
  CreditCard,
  Smartphone,
  Building2,
  ArrowRightLeft,
  ShoppingBag,
  Tag,
  ShieldAlert,
  Minus,
  Plus,
  ChevronRight,
  PackagePlus,
  Calendar,
  Search,
  Check,
  AlertCircle,
} from 'lucide-react';
import { doc, setDoc, updateDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Transaction, ReturnRecord, DefectiveStockItem } from '../App';
import { useRealtimeData, normalizeCanonicalBranch } from '../context/RealtimeDataContext';
import {
  findMatchingProductForRestock,
  getDaysSincePurchase,
  getRemainingReturnableItems,
  getTodayLocalISODate,
  getTransactionISODate,
} from '../utils/salesReturnUtils';
import { createNotification } from '../lib/notifications';

interface SalesReturnModalProps {
  isOpen: boolean;
  invoiceData: Transaction | null;
  onClose: () => void;
  currentUser: any;
  onCompleteReturn: (
    returnRecord: ReturnRecord,
    isExchange: boolean,
    exchangeData?: {
      returnedAmount: number;
      originalInvoiceNo: string;
      customerName: string;
      customerMobile: string;
      exchangeInvoice?: Transaction;
    }
  ) => void;
  setStatusMessage: (msg: string | null) => void;
}

const REASON_PRESETS = [
  'Product Not Working / Defective',
  'Stopped Working After 2-3 Days',
  'Wrong Model / Specification',
  'Physical / Cosmetic Defect',
  'Accessory Not Compatible',
  'Customer Changed Mind',
  'Performance / Battery Issue',
  'Other Reason',
];

const DEFECTIVE_REASON_SET = new Set<string>([
  'Product Not Working / Defective',
  'Stopped Working After 2-3 Days',
  'Physical / Cosmetic Defect',
  'Performance / Battery Issue',
]);

function formatShortDisplayDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function SalesReturnModal({
  isOpen,
  invoiceData,
  onClose,
  currentUser,
  onCompleteReturn,
  setStatusMessage,
}: SalesReturnModalProps) {
  const { products, returnsList } = useRealtimeData();

  // Top-level action mode: Return (Refund) vs Exchange (Replace Product)
  const [actionMode, setActionMode] = useState<'Return' | 'Exchange'>('Return');
  const [returnScope, setReturnScope] = useState<'Full' | 'Partial'>('Full');
  const [returnDateISO, setReturnDateISO] = useState<string>(() => getTodayLocalISODate());
  const [stockDisposition, setStockDisposition] = useState<'resellable' | 'defective'>('defective');
  const [hasManualDispositionChoice, setHasManualDispositionChoice] = useState<boolean>(false);
  const [defectiveSupplierName, setDefectiveSupplierName] = useState<string>('');
  const [returnReasonPreset, setReturnReasonPreset] = useState<string>(REASON_PRESETS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [refundMethod, setRefundMethod] = useState<
    'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Store Credit'
  >('Cash');
  const [exchangePaymentMode, setExchangePaymentMode] = useState<'Cash' | 'UPI' | 'Card'>('Cash');

  // Manual restock product override map (itemIdx -> productId) when an invoice item has no matched stock ID
  const [manualRestockProductMap, setManualRestockProductMap] = useState<Record<number, string>>({});

  // Exchange replacement product selection state
  const [exchangeSearchQuery, setExchangeSearchQuery] = useState<string>('');
  const [selectedReplacementProduct, setSelectedReplacementProduct] = useState<any | null>(null);
  const [replacementQty, setReplacementQty] = useState<number>(1);
  const [replacementUnitPrice, setReplacementUnitPrice] = useState<string>('');

  // Partial item selections
  const [selectedItemsMap, setSelectedItemsMap] = useState<Record<number, number>>({});
  const [activeItemSelection, setActiveItemSelection] = useState<Record<number, boolean>>({});

  // Processing & inline error state (no window.alert!)
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [showConfirmStep, setShowConfirmStep] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Normalized returnable line items accounting for any prior partial returns on this invoice
  const itemsList = useMemo(
    () => getRemainingReturnableItems(invoiceData, returnsList),
    [invoiceData, returnsList]
  );

  // Reset form state whenever modal opens for a new invoice
  useEffect(() => {
    if (!isOpen || !invoiceData) return;
    setActionMode('Return');
    setReturnScope(itemsList.length > 1 ? 'Partial' : 'Full');
    setReturnDateISO(getTodayLocalISODate());
    setStockDisposition('defective');
    setHasManualDispositionChoice(false);
    setDefectiveSupplierName('');
    setReturnReasonPreset(REASON_PRESETS[0]);
    setCustomReason('');
    setRefundMethod('Cash');
    setExchangePaymentMode('Cash');
    setManualRestockProductMap({});
    setExchangeSearchQuery('');
    setSelectedReplacementProduct(null);
    setReplacementQty(1);
    setReplacementUnitPrice('');
    setShowConfirmStep(false);
    setErrorMsg(null);

    const qtyInit: Record<number, number> = {};
    const activeInit: Record<number, boolean> = {};
    itemsList.forEach((item, idx) => {
      qtyInit[idx] = Math.max(1, item.remainingQty);
      activeInit[idx] = item.remainingQty > 0;
    });
    setSelectedItemsMap(qtyInit);
    setActiveItemSelection(activeInit);
  }, [isOpen, invoiceData?.id]);

  // Keep selections synced if itemsList updates while open
  useEffect(() => {
    if (!isOpen || !invoiceData) return;
    setSelectedItemsMap((prev) => {
      const next = { ...prev };
      itemsList.forEach((item, idx) => {
        if (next[idx] === undefined || next[idx] > item.remainingQty) {
          next[idx] = Math.max(1, item.remainingQty);
        }
      });
      return next;
    });
  }, [itemsList, isOpen, invoiceData]);

  // Resolve branch-scoped stock catalog for replacement picker & restock matching
  const invoiceBranch = useMemo(
    () => normalizeCanonicalBranch(invoiceData?.branch || currentUser?.branch || 'main_branch'),
    [invoiceData?.branch, currentUser?.branch]
  );

  const branchProducts = useMemo(() => {
    const list = Array.isArray(products) ? products : [];
    // Prioritize same-branch products first
    return [...list].sort((a, b) => {
      const aMatch = normalizeCanonicalBranch(a.branch) === invoiceBranch ? 0 : 1;
      const bMatch = normalizeCanonicalBranch(b.branch) === invoiceBranch ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }, [products, invoiceBranch]);

  const replacementSearchResults = useMemo(() => {
    const q = exchangeSearchQuery.trim().toLowerCase();
    const available = branchProducts.filter((p) => {
      const stockNum = Number(p.stock ?? p.quantity ?? 0);
      return stockNum > 0;
    });
    if (!q) return available.slice(0, 8);
    return available
      .filter((p) => {
        const hay = `${p.name || ''} ${p.brand || ''} ${p.category || ''} ${p.sku || ''} ${p.id || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 12);
  }, [branchProducts, exchangeSearchQuery]);

  // Match each invoice item to its Firestore stock product for re-count preview
  const matchedStockByIdx = useMemo(() => {
    const map: Record<number, any | null> = {};
    itemsList.forEach((item, idx) => {
      const manualPid = manualRestockProductMap[idx];
      if (manualPid) {
        map[idx] = branchProducts.find((p) => String(p.id) === manualPid || String(p._docId) === manualPid) || null;
      } else {
        map[idx] = findMatchingProductForRestock(item, branchProducts, invoiceBranch);
      }
    });
    return map;
  }, [itemsList, branchProducts, invoiceBranch, manualRestockProductMap]);

  if (!isOpen || !invoiceData) return null;

  const purchaseDateISO = getTransactionISODate(invoiceData);
  const daysSincePurchase = getDaysSincePurchase(purchaseDateISO, returnDateISO);
  const remainingBalanceToRefund = Math.max(
    0,
    Math.round((Number(invoiceData.price) || 0) - (Number(invoiceData.returnedAmount) || 0))
  );

  // Selected items being returned
  const selectedReturnItems = itemsList
    .map((item, idx) => {
      const isSelected =
        item.remainingQty > 0 && (returnScope === 'Full' || activeItemSelection[idx] !== false);
      const qtyToReturn =
        returnScope === 'Full'
          ? item.remainingQty
          : Math.min(item.remainingQty, Math.max(1, selectedItemsMap[idx] || 1));
      return {
        item,
        idx,
        isSelected,
        qtyToReturn,
      };
    })
    .filter((entry) => entry.isSelected && entry.qtyToReturn > 0);

  const calculatedPartialRefund = Math.round(
    selectedReturnItems.reduce((sum, entry) => sum + entry.item.unitPrice * entry.qtyToReturn, 0)
  );

  const effectiveRefundAmount =
    returnScope === 'Full'
      ? remainingBalanceToRefund
      : Math.min(remainingBalanceToRefund, calculatedPartialRefund);

  const totalRestockUnits = selectedReturnItems.reduce(
    (sum, entry) => (entry.item.isService ? sum : sum + entry.qtyToReturn),
    0
  );

  // Exchange financial math
  const effectiveReplacementUnitPrice = Number(
    replacementUnitPrice !== ''
      ? replacementUnitPrice
      : selectedReplacementProduct?.price ?? 0
  ) || 0;
  const replacementTotalAmount = selectedReplacementProduct
    ? Math.max(0, Math.round(effectiveReplacementUnitPrice * Math.max(1, replacementQty)))
    : 0;
  // Positive => customer pays extra; Negative => shop refunds balance; 0 => even exchange
  const exchangeDifference = replacementTotalAmount - effectiveRefundAmount;

  const effectiveReturnReason =
    returnReasonPreset === 'Other Reason'
      ? customReason.trim() || 'Other Reason'
      : returnReasonPreset;

  const isAllRemainingReturned = itemsList.every((item, idx) => {
    if (item.remainingQty <= 0) return true;
    if (returnScope === 'Full') return true;
    const chosen = selectedReturnItems.find((e) => e.idx === idx);
    return Boolean(chosen && chosen.qtyToReturn >= item.remainingQty);
  });

  const handleValidateBeforeConfirm = () => {
    setErrorMsg(null);
    if (selectedReturnItems.length === 0 || effectiveRefundAmount <= 0) {
      setErrorMsg('Please select at least one product with a valid return amount.');
      return;
    }
    if (actionMode === 'Exchange' && !selectedReplacementProduct) {
      setErrorMsg('Please select a replacement product from stock to complete the exchange.');
      return;
    }
    if (actionMode === 'Exchange' && selectedReplacementProduct) {
      const availStock = Number(selectedReplacementProduct.stock ?? selectedReplacementProduct.quantity ?? 0);
      if (replacementQty > availStock) {
        setErrorMsg(`Only ${availStock} unit(s) available in stock for ${selectedReplacementProduct.name}.`);
        return;
      }
    }
    setShowConfirmStep(true);
  };

  const handleProcessReturn = async () => {
    setErrorMsg(null);
    if (selectedReturnItems.length === 0 || effectiveRefundAmount <= 0) {
      setErrorMsg('Return amount must be greater than ₹0.');
      return;
    }
    if (actionMode === 'Exchange' && !selectedReplacementProduct) {
      setErrorMsg('Please select a replacement product from stock.');
      return;
    }

    setIsProcessing(true);
    try {
      const now = new Date();
      const nowMs = now.getTime();
      const returnId = `RET-${String(nowMs).slice(-6)}`;
      const cleanReturnISO = /^\d{4}-\d{2}-\d{2}$/.test(returnDateISO)
        ? returnDateISO
        : getTodayLocalISODate();
      const nowTimeStr = now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      const displayReturnDate = `${formatShortDisplayDate(cleanReturnISO)}, ${nowTimeStr}`;
      const isExchange = actionMode === 'Exchange';

      const isResellableStock = stockDisposition === 'resellable';
      const cleanSupplierInput = defectiveSupplierName.trim().slice(0, 80);

      // Build returned items payload and track matched stock product IDs
      const returnedItemsPayload = selectedReturnItems.map(({ item, idx, qtyToReturn }) => {
        const matchedProd = matchedStockByIdx[idx];
        const lineAmt =
          returnScope === 'Full' && selectedReturnItems.length === 1
            ? effectiveRefundAmount
            : Math.round(item.unitPrice * qtyToReturn);
        return {
          productId: matchedProd?.id || item.productId || '',
          restockedProductId: isResellableStock && matchedProd?.id ? String(matchedProd.id) : '',
          brand: item.brand || matchedProd?.brand || invoiceData.brand || '',
          model: item.model || invoiceData.model || 'Product',
          category: item.category || invoiceData.category || 'Sales',
          quantity: qtyToReturn,
          price: lineAmt,
          originalPrice: item.originalPrice || item.unitPrice,
          imei: item.imei || '',
          matchedSupplier: String(matchedProd?.supplier || '').trim(),
          isService: Boolean(item.isService),
        };
      });

      // 1. Route returned items: Resellable (+Stock) OR Defective / Supplier Bin (Quarantine)
      let totalUnitsRestocked = 0;
      let totalUnitsDefective = 0;

      if (isResellableStock) {
        for (const rItem of returnedItemsPayload) {
          if (rItem.isService) continue;
          const targetProdId = rItem.restockedProductId || rItem.productId;
          if (!targetProdId || targetProdId === 'PROD-001') continue;
          try {
            const prodRef = doc(db, 'products', targetProdId);
            const prodSnap = await getDoc(prodRef);
            if (prodSnap.exists()) {
              const pData = prodSnap.data() || {};
              const currentStock = Number(pData.stock ?? pData.quantity ?? 0);
              const nextStock = currentStock + Number(rItem.quantity || 1);
              await updateDoc(prodRef, {
                stock: nextStock,
                quantity: nextStock,
                updatedAt: now.toISOString(),
              });
              totalUnitsRestocked += Number(rItem.quantity || 1);
            }
          } catch (stockErr) {
            handleFirestoreError(stockErr, OperationType.UPDATE, `products/${targetProdId}`);
          }
        }
      } else {
        // Defective / Damaged Bin: Keep OUT of sellable stock & save to `defective_stock` for supplier claim
        for (let dIdx = 0; dIdx < returnedItemsPayload.length; dIdx++) {
          const rItem = returnedItemsPayload[dIdx];
          if (rItem.isService) continue;
          const qty = Math.max(1, Number(rItem.quantity) || 1);
          const defectiveId = `DEF_${cleanReturnISO}_${String(nowMs).slice(-6)}_${dIdx + 1}`;
          const itemSupplier = (cleanSupplierInput || rItem.matchedSupplier || '').slice(0, 80);
          const itemTotalVal = Math.max(0, Math.round(Number(rItem.price) || 0));
          const itemUnitVal = qty > 0 ? Math.round(itemTotalVal / qty) : itemTotalVal;

          const defectiveDoc: DefectiveStockItem = {
            id: defectiveId,
            returnId,
            originalInvoiceNo: String(invoiceData.id || '').slice(0, 64),
            productId: rItem.productId && rItem.productId !== 'PROD-001' ? String(rItem.productId).slice(0, 128) : '',
            productName: String(rItem.model || 'Returned Product').slice(0, 160),
            brand: String(rItem.brand || '').slice(0, 80),
            category: String(rItem.category || 'Sales').slice(0, 64),
            quantity: qty,
            unitPrice: itemUnitVal,
            totalValue: itemTotalVal,
            supplierName: itemSupplier,
            customerName: String(invoiceData.customerName || 'Walk-in Customer').slice(0, 80),
            customerMobile: String(invoiceData.customerMobile || 'N/A').slice(0, 32),
            defectReason: effectiveReturnReason.slice(0, 250),
            branch: String(invoiceData.branch || currentUser?.branch || 'main_branch').slice(0, 32),
            returnDateISO: cleanReturnISO,
            status: 'Pending Supplier Return',
            restockedOnReplacement: false,
            loggedById: String(currentUser?.staffId || currentUser?.id || 'STF001').slice(0, 64),
            loggedByName: String(currentUser?.name || currentUser?.staffName || 'Staff').slice(0, 80),
            createdAt: now.toISOString(),
            createdAtMs: nowMs + dIdx,
          };

          try {
            await setDoc(doc(db, 'defective_stock', defectiveId), defectiveDoc);
            totalUnitsDefective += qty;
          } catch (defErr) {
            handleFirestoreError(defErr, OperationType.CREATE, `defective_stock/${defectiveId}`);
          }
        }
      }

      // 2. If Exchange: Deduct replacement stock & create linked replacement sale invoice on `cleanReturnISO`
      let exchangeInvoice: Transaction | undefined;
      let exchangeNewInvoiceNo: string | undefined;

      if (isExchange && selectedReplacementProduct) {
        const repProdId = String(selectedReplacementProduct.id || selectedReplacementProduct._docId || '');
        const repQty = Math.max(1, Number(replacementQty) || 1);

        // Deduct replacement product stock
        if (repProdId) {
          try {
            const repRef = doc(db, 'products', repProdId);
            const repSnap = await getDoc(repRef);
            if (repSnap.exists()) {
              const rData = repSnap.data() || {};
              const currRepStock = Number(rData.stock ?? rData.quantity ?? 0);
              const nextRepStock = Math.max(0, currRepStock - repQty);
              await updateDoc(repRef, {
                stock: nextRepStock,
                quantity: nextRepStock,
                updatedAt: now.toISOString(),
              });
            }
          } catch (repStockErr) {
            handleFirestoreError(repStockErr, OperationType.UPDATE, `products/${repProdId}`);
          }
        }

        // Create linked Replacement Sale Invoice dated on cleanReturnISO
        const yy = cleanReturnISO.slice(2, 4);
        const mm = cleanReturnISO.slice(5, 7);
        const seqSuffix = String(nowMs).slice(-4);
        exchangeNewInvoiceNo = `INV${yy}${mm}EX${seqSuffix}`;

        const repBrand = String(selectedReplacementProduct.brand || '').trim();
        const repName = String(selectedReplacementProduct.name || 'Replacement Product').trim();
        const repCategory =
          String(selectedReplacementProduct.category || '').toLowerCase().includes('accessor')
            ? 'Accessories'
            : 'Sales';

        const exchangeSummaryNote =
          exchangeDifference > 0
            ? `Exchange against #${invoiceData.id} | Credit: ₹${effectiveRefundAmount} | Extra Paid (${exchangePaymentMode}): ₹${exchangeDifference}`
            : exchangeDifference < 0
            ? `Exchange against #${invoiceData.id} | Credit: ₹${effectiveRefundAmount} | Refunded (${exchangePaymentMode}): ₹${Math.abs(exchangeDifference)}`
            : `Even Exchange against #${invoiceData.id} | Credit: ₹${effectiveRefundAmount}`;

        exchangeInvoice = {
          id: exchangeNewInvoiceNo,
          invoiceNo: exchangeNewInvoiceNo,
          type: 'sale',
          isSale: true,
          date: `${cleanReturnISO} ${now.toTimeString().slice(0, 5)}`,
          model: repQty > 1 ? `${repName} (x${repQty})` : repName,
          brand: repBrand,
          category: repCategory as any,
          customerName: invoiceData.customerName || 'Walk-in Customer',
          customerMobile: invoiceData.customerMobile || '',
          customerAddress: invoiceData.customerAddress || '',
          customerEmail: invoiceData.customerEmail || '',
          price: replacementTotalAmount,
          originalPrice: replacementTotalAmount,
          discount: 0,
          quantity: repQty,
          paymentMode: exchangePaymentMode as any,
          branch: (invoiceData.branch || currentUser?.branch || 'main_branch') as any,
          staffId: currentUser?.staffId || currentUser?.id || 'STF001',
          staffName: currentUser?.name || currentUser?.staffName || 'Staff',
          createdBy: currentUser?.staffId || currentUser?.id || 'STF001',
          createdByName: currentUser?.name || 'Staff',
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          status: 'Completed',
          productId: repProdId,
          exchangeCredit: effectiveRefundAmount,
          linkedExchangeInvoiceId: invoiceData.id,
          linkedReturnId: returnId,
          isExchangeReplacement: true,
          remarks: exchangeSummaryNote,
          items: [
            {
              id: repProdId,
              productId: repProdId,
              sku: selectedReplacementProduct.sku || repProdId,
              brand: repBrand,
              model: repName,
              name: repName,
              category: repCategory,
              originalPrice: effectiveReplacementUnitPrice,
              price: effectiveReplacementUnitPrice,
              total: replacementTotalAmount,
              quantity: repQty,
              discount: 0,
              gstPercent: 0,
            },
          ],
        };

        try {
          await setDoc(doc(db, 'transactions', exchangeNewInvoiceNo), exchangeInvoice);
        } catch (exTxnErr) {
          handleFirestoreError(exTxnErr, OperationType.CREATE, `transactions/${exchangeNewInvoiceNo}`);
        }
      }

      // 3. Determine return status & build ReturnRecord document
      const computedReturnStatus: 'Returned' | 'Partially Returned' | 'Exchanged' = isExchange
        ? 'Exchanged'
        : returnScope === 'Full' || isAllRemainingReturned || effectiveRefundAmount >= remainingBalanceToRefund
        ? 'Returned'
        : 'Partially Returned';

      const cleanReturnedItemsForDoc = returnedItemsPayload.map(
        ({ matchedSupplier: _ms, isService: _is, ...rest }) => rest
      );

      const returnRecord: ReturnRecord = {
        id: returnId,
        returnId,
        originalInvoiceNo: invoiceData.id,
        transactionId: invoiceData.id,
        customerName: invoiceData.customerName || 'Walk-in Customer',
        customerMobile: invoiceData.customerMobile || 'N/A',
        returnType: isExchange ? 'Exchange' : returnScope,
        returnedItems: cleanReturnedItemsForDoc,
        refundAmount: effectiveRefundAmount,
        returnReason: effectiveReturnReason.slice(0, 250),
        refundMethod: isExchange ? 'Exchange' : refundMethod,
        staffName: currentUser?.name || currentUser?.staffName || 'Staff',
        staffId: currentUser?.staffId || currentUser?.id || 'STF001',
        branch: invoiceData.branch || currentUser?.branch || 'main_branch',
        returnDate: displayReturnDate,
        returnDateISO: cleanReturnISO,
        createdAtMs: nowMs,
        status: computedReturnStatus,
        stockDisposition,
        stockRestored: isResellableStock && totalUnitsRestocked > 0,
        restoredStockQty: totalUnitsRestocked,
        defectiveBinQty: totalUnitsDefective,
        ...(cleanSupplierInput ? { defectiveSupplierName: cleanSupplierInput } : {}),
        ...(exchangeNewInvoiceNo ? { exchangeNewInvoiceNo } : {}),
        ...(isExchange && selectedReplacementProduct
          ? {
              replacementItems: [
                {
                  productId: String(selectedReplacementProduct.id || ''),
                  brand: String(selectedReplacementProduct.brand || ''),
                  model: String(selectedReplacementProduct.name || ''),
                  category: String(selectedReplacementProduct.category || 'Sales'),
                  quantity: Math.max(1, Number(replacementQty) || 1),
                  price: replacementTotalAmount,
                },
              ],
              exchangeDifference,
              exchangePaymentMode,
            }
          : {}),
      };

      // 4. Save ReturnRecord to Firestore `returns` collection
      try {
        await setDoc(doc(db, 'returns', returnId), {
          ...returnRecord,
          createdAt: serverTimestamp(),
        });
      } catch (retErr) {
        handleFirestoreError(retErr, OperationType.CREATE, `returns/${returnId}`);
      }

      // 5. Update original Transaction in Firestore `transactions`
      const newTotalReturned = Math.min(
        Number(invoiceData.price) || 0,
        (Number(invoiceData.returnedAmount) || 0) + effectiveRefundAmount
      );

      try {
        await updateDoc(doc(db, 'transactions', invoiceData.id), {
          status: computedReturnStatus,
          returnStatus: computedReturnStatus,
          returnedAmount: newTotalReturned,
          returnReason: effectiveReturnReason.slice(0, 250),
          returnedAt: displayReturnDate,
          returnedDateISO: cleanReturnISO,
          returnedBy: currentUser?.name || 'Staff',
          refundMethod: isExchange ? 'Exchange' : refundMethod,
          linkedReturnId: returnId,
          ...(exchangeNewInvoiceNo ? { linkedExchangeInvoiceId: exchangeNewInvoiceNo } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (txnUpdErr) {
        handleFirestoreError(txnUpdErr, OperationType.UPDATE, `transactions/${invoiceData.id}`);
      }

      // 6. Send live notification to branch/admin
      const itemsShort = returnedItemsPayload.map((i) => `${i.model} (x${i.quantity})`).join(', ');
      const stockRouteDesc = isResellableStock
        ? totalUnitsRestocked > 0
          ? ` Stock +${totalUnitsRestocked} re-counted.`
          : ''
        : totalUnitsDefective > 0
        ? ` Moved ${totalUnitsDefective} unit(s) to Defective / Supplier Bin.`
        : '';

      createNotification(
        'Sales',
        isExchange ? 'Sales Exchange Processed' : 'Sales Return Processed',
        isExchange
          ? `Invoice #${invoiceData.id} exchanged (${itemsShort}) → ${selectedReplacementProduct?.name}.${stockRouteDesc} Sales adjusted for ${formatShortDisplayDate(cleanReturnISO)}.`
          : `Invoice #${invoiceData.id} returned (${itemsShort}) • −₹${effectiveRefundAmount.toLocaleString('en-IN')} deducted from ${formatShortDisplayDate(cleanReturnISO)} sales.${stockRouteDesc}`,
        invoiceData.branch || currentUser?.branch || 'all',
        'all',
        'sales'
      ).catch(() => {});

      const statusMsg = isExchange
        ? isResellableStock
          ? `Exchange complete! +${totalUnitsRestocked} re-counted to stock & invoice #${exchangeNewInvoiceNo} saved.`
          : `Exchange complete! Faulty item moved to Defective / Supplier Bin & invoice #${exchangeNewInvoiceNo} saved.`
        : isResellableStock
        ? `Return #${returnId} saved! −₹${effectiveRefundAmount.toLocaleString('en-IN')} deducted from ${formatShortDisplayDate(cleanReturnISO)} sales${totalUnitsRestocked > 0 ? ` & +${totalUnitsRestocked} stock re-counted.` : '.'}`
        : `Return #${returnId} saved! −₹${effectiveRefundAmount.toLocaleString('en-IN')} deducted & moved ${totalUnitsDefective} faulty unit(s) to Defective Bin.`;

      setStatusMessage(statusMsg);
      setTimeout(() => setStatusMessage(null), 5000);

      onCompleteReturn(returnRecord, isExchange, {
        returnedAmount: effectiveRefundAmount,
        originalInvoiceNo: invoiceData.id,
        customerName: invoiceData.customerName || '',
        customerMobile: invoiceData.customerMobile || '',
        exchangeInvoice,
      });

      onClose();
    } catch (err: any) {
      console.error('Failed to process return/exchange:', err);
      setErrorMsg(
        err?.message && !String(err.message).startsWith('{')
          ? String(err.message)
          : 'Could not save return to database. Please check connection and try again.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
    >
      <div
        className="bg-white w-full max-w-[430px] sm:max-w-lg rounded-t-[28px] sm:rounded-[28px] shadow-2xl border border-pink-100 flex flex-col max-h-[92vh] overflow-hidden text-slate-900 select-none animate-in slide-in-from-bottom-6 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="bg-gradient-to-r from-[#FF1A75] via-[#E11D48] to-[#BE123C] text-white px-5 py-4 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center text-white shrink-0">
              {actionMode === 'Exchange' ? <ArrowRightLeft size={20} /> : <RotateCcw size={20} />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[15px] font-black tracking-tight leading-tight">
                  Sales Return &amp; Exchange
                </h2>
                <span className="text-[10px] font-mono font-bold bg-white/20 px-2 py-0.5 rounded-full border border-white/30">
                  #{invoiceData.id}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-white/85 leading-tight mt-1 truncate">
                {invoiceData.customerName || 'Walk-in Customer'}
                {invoiceData.customerMobile ? ` • ${invoiceData.customerMobile}` : ''}
                {purchaseDateISO && (
                  <>
                    {' • '}
                    {daysSincePurchase === 0
                      ? 'Bought Today'
                      : daysSincePurchase === 1
                      ? '1 day ago'
                      : `${daysSincePurchase} days ago`}
                  </>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close return modal"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-left flex-1">
          {/* INLINE ERROR BANNER */}
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* MODE SWITCHER: RETURN (REFUND) vs EXCHANGE (REPLACE PRODUCT) */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setActionMode('Return');
                setShowConfirmStep(false);
                setErrorMsg(null);
              }}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                actionMode === 'Return'
                  ? 'bg-rose-50/90 border-[#E11D48] ring-2 ring-[#E11D48]/15 shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200/80 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center ${
                    actionMode === 'Return'
                      ? 'bg-[#E11D48] text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  <RotateCcw size={14} strokeWidth={2.5} />
                </div>
                {actionMode === 'Return' && (
                  <span className="w-5 h-5 rounded-full bg-[#E11D48] text-white flex items-center justify-center">
                    <Check size={11} strokeWidth={3} />
                  </span>
                )}
              </div>
              <h4 className="text-[12.5px] font-black text-slate-900 mt-2 leading-tight">
                Return Product
              </h4>
              <p className="text-[10px] font-semibold text-slate-500 mt-0.5 leading-snug">
                Re-count stock &amp; deduct from day&apos;s sales
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setActionMode('Exchange');
                setShowConfirmStep(false);
                setErrorMsg(null);
              }}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                actionMode === 'Exchange'
                  ? 'bg-indigo-50/90 border-indigo-600 ring-2 ring-indigo-500/15 shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200/80 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center ${
                    actionMode === 'Exchange'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  <ArrowRightLeft size={14} strokeWidth={2.5} />
                </div>
                {actionMode === 'Exchange' && (
                  <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                    <Check size={11} strokeWidth={3} />
                  </span>
                )}
              </div>
              <h4 className="text-[12.5px] font-black text-slate-900 mt-2 leading-tight">
                Exchange Product
              </h4>
              <p className="text-[10px] font-semibold text-slate-500 mt-0.5 leading-snug">
                Return old item &amp; give replacement
              </p>
            </button>
          </div>

          {/* RETURN DATE + PURCHASE AGE ROW */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                <Calendar size={12} className="text-[#E11D48]" />
                <span>Return Date (Sales Deduction Day)</span>
              </div>
              <p className="text-[10px] font-semibold text-slate-500 mt-0.5">
                Amount is subtracted from <strong className="text-slate-800">{formatShortDisplayDate(returnDateISO)}</strong> sales total
              </p>
            </div>
            <input
              type="date"
              value={returnDateISO}
              onChange={(e) => {
                setReturnDateISO(e.target.value || getTodayLocalISODate());
                setShowConfirmStep(false);
              }}
              className="h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-[11.5px] font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-200 shrink-0"
            />
          </div>

          {/* FULL VS PARTIAL SCOPE (SHOWN WHEN MULTI-ITEM OR MULTI-QTY) */}
          {(itemsList.length > 1 || itemsList.some((i) => i.remainingQty > 1)) && (
            <div className="flex items-center gap-2 bg-slate-100/80 p-1 rounded-xl border border-slate-200/70">
              <button
                type="button"
                onClick={() => {
                  setReturnScope('Full');
                  setShowConfirmStep(false);
                }}
                className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer ${
                  returnScope === 'Full'
                    ? 'bg-white text-[#E11D48] shadow-xs'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                Full Invoice Return
              </button>
              <button
                type="button"
                onClick={() => {
                  setReturnScope('Partial');
                  setShowConfirmStep(false);
                }}
                className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer ${
                  returnScope === 'Partial'
                    ? 'bg-white text-[#E11D48] shadow-xs'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                Select Specific Item / Qty
              </button>
            </div>
          )}

          {/* RETURNED ITEMS LIST & STOCK RE-COUNT PREVIEW */}
          <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <ShoppingBag size={12} className="text-[#E11D48]" />
                {returnScope === 'Full' ? 'Items Being Returned' : 'Select Returned Items & Qty'}
              </span>
              <span className="text-[11px] font-black text-[#E11D48] font-mono">
                ₹{effectiveRefundAmount.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
              {itemsList.map((item, idx) => {
                const isExhausted = item.remainingQty <= 0;
                const isChecked = !isExhausted && (returnScope === 'Full' || activeItemSelection[idx] !== false);
                const currentQty =
                  returnScope === 'Full'
                    ? item.remainingQty
                    : Math.min(item.remainingQty, selectedItemsMap[idx] || 1);
                const matchedProd = matchedStockByIdx[idx];
                const currentStockNum = matchedProd
                  ? Number(matchedProd.stock ?? matchedProd.quantity ?? 0)
                  : null;

                return (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl border transition-all space-y-2 ${
                      isExhausted
                        ? 'bg-slate-100/70 border-slate-200 opacity-55'
                        : isChecked
                        ? 'bg-white border-rose-200 shadow-2xs'
                        : 'bg-slate-100/50 border-slate-200 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {returnScope === 'Partial' && !isExhausted && (
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              setActiveItemSelection((prev) => ({
                                ...prev,
                                [idx]: e.target.checked,
                              }));
                              setShowConfirmStep(false);
                            }}
                            className="w-4 h-4 accent-[#E11D48] rounded cursor-pointer shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-[12px] font-extrabold text-slate-900 truncate">
                            {item.brand &&
                            !item.model.toLowerCase().includes(item.brand.toLowerCase()) &&
                            item.brand.toLowerCase() !== 'generic'
                              ? `${item.brand} ${item.model}`
                              : item.model}
                          </p>
                          <p className="text-[10px] font-mono font-semibold text-slate-500">
                            ₹{item.unitPrice.toLocaleString('en-IN')} × {isExhausted ? 0 : currentQty}
                            {item.alreadyReturnedQty > 0 && (
                              <span className="text-rose-600 ml-1">
                                ({item.alreadyReturnedQty} already returned)
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      {returnScope === 'Partial' && isChecked && item.remainingQty > 1 ? (
                        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
                          <button
                            type="button"
                            disabled={currentQty <= 1}
                            onClick={() => {
                              setSelectedItemsMap((prev) => ({
                                ...prev,
                                [idx]: Math.max(1, (prev[idx] || 1) - 1),
                              }));
                              setShowConfirmStep(false);
                            }}
                            className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                          >
                            <Minus size={11} />
                          </button>
                          <span className="w-5 text-center text-xs font-mono font-black text-slate-800">
                            {currentQty}
                          </span>
                          <button
                            type="button"
                            disabled={currentQty >= item.remainingQty}
                            onClick={() => {
                              setSelectedItemsMap((prev) => ({
                                ...prev,
                                [idx]: Math.min(item.remainingQty, (prev[idx] || 1) + 1),
                              }));
                              setShowConfirmStep(false);
                            }}
                            className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                          >
                            <Plus size={11} />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-mono font-black text-slate-800 shrink-0">
                          {isExhausted
                            ? 'Returned'
                            : `₹${Math.round(item.unitPrice * currentQty).toLocaleString('en-IN')}`}
                        </span>
                      )}
                    </div>

                    {/* Per-item stock route preview */}
                    {isChecked && !item.isService && (
                      <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[10px]">
                        {stockDisposition === 'resellable' ? (
                          matchedProd ? (
                            <span className="font-bold text-emerald-700 flex items-center gap-1 truncate">
                              <PackagePlus size={12} className="shrink-0" />
                              <span className="truncate">
                                Good Stock Re-count: {currentStockNum} →{' '}
                                <strong>{(currentStockNum || 0) + currentQty}</strong> (+{currentQty})
                              </span>
                            </span>
                          ) : (
                            <div className="flex items-center gap-1.5 w-full">
                              <span className="text-amber-700 font-bold shrink-0">Link Stock:</span>
                              <select
                                value={manualRestockProductMap[idx] || ''}
                                onChange={(e) =>
                                  setManualRestockProductMap((prev) => ({
                                    ...prev,
                                    [idx]: e.target.value,
                                  }))
                                }
                                className="flex-1 min-w-0 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-800 outline-none"
                              >
                                <option value="">Select stock product to re-count...</option>
                                {branchProducts.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} (Stock: {p.stock ?? p.quantity ?? 0})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )
                        ) : (
                          <span className="font-bold text-amber-800 flex items-center gap-1 truncate">
                            <ShieldAlert size={12} className="shrink-0 text-amber-600" />
                            <span className="truncate">
                              Quarantine to Defective / Supplier Bin (+{currentQty}) · Sellable stock unchanged
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* GOOD STOCK VS. DEFECTIVE / SUPPLIER BIN SELECTOR */}
            <div className="pt-2.5 border-t border-slate-200/70 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-extrabold text-slate-700">
                  Returned Item Condition &amp; Stock Routing
                </span>
                <span className="text-[10px] font-bold text-slate-400">
                  {totalRestockUnits} unit(s)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStockDisposition('resellable');
                    setHasManualDispositionChoice(true);
                    setShowConfirmStep(false);
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    stockDisposition === 'resellable'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <PackagePlus
                      size={14}
                      className={stockDisposition === 'resellable' ? 'text-emerald-600' : 'text-slate-400'}
                    />
                    <span className="text-[11px] font-black leading-tight">
                      Resellable (+Stock)
                    </span>
                  </div>
                  <p className="text-[9.5px] font-semibold text-slate-500 mt-1 leading-tight">
                    Good condition · adds +{totalRestockUnits} back to sellable stock
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStockDisposition('defective');
                    setHasManualDispositionChoice(true);
                    setShowConfirmStep(false);
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    stockDisposition === 'defective'
                      ? 'bg-amber-50 border-amber-500 text-amber-950 shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <ShieldAlert
                      size={14}
                      className={stockDisposition === 'defective' ? 'text-amber-600' : 'text-slate-400'}
                    />
                    <span className="text-[11px] font-black leading-tight">
                      Defective / Supplier
                    </span>
                  </div>
                  <p className="text-[9.5px] font-semibold text-slate-500 mt-1 leading-tight">
                    Faulty · keep out of stock for supplier replacement
                  </p>
                </button>
              </div>

              {stockDisposition === 'defective' && (
                <div className="pt-0.5">
                  <input
                    type="text"
                    value={defectiveSupplierName}
                    onChange={(e) => setDefectiveSupplierName(e.target.value)}
                    maxLength={80}
                    placeholder="Supplier / Distributor name (optional, for replacement claim)"
                    className="w-full h-9 px-3 rounded-xl bg-amber-50/60 border border-amber-200 text-[11.5px] font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 focus:bg-white"
                  />
                </div>
              )}
            </div>
          </div>

          {/* EXCHANGE REPLACEMENT PRODUCT PICKER (ONLY IN EXCHANGE MODE) */}
          {actionMode === 'Exchange' && (
            <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-extrabold text-indigo-800 uppercase tracking-wider flex items-center gap-1.5">
                  <ArrowRightLeft size={13} />
                  Select Replacement Product from Stock *
                </span>
                {selectedReplacementProduct && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReplacementProduct(null);
                      setReplacementUnitPrice('');
                      setShowConfirmStep(false);
                    }}
                    className="text-[10px] font-extrabold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                )}
              </div>

              {!selectedReplacementProduct ? (
                <div className="space-y-2">
                  <div className="relative">
                    <Search
                      size={13}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      value={exchangeSearchQuery}
                      onChange={(e) => setExchangeSearchQuery(e.target.value)}
                      placeholder="Search replacement product in stock..."
                      className="w-full h-9 pl-8 pr-3 rounded-xl bg-white border border-indigo-200 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-0.5">
                    {replacementSearchResults.length === 0 ? (
                      <p className="text-[11px] font-semibold text-slate-500 text-center py-3">
                        No in-stock products found matching your search.
                      </p>
                    ) : (
                      replacementSearchResults.map((p) => {
                        const stockCount = Number(p.stock ?? p.quantity ?? 0);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSelectedReplacementProduct(p);
                              setReplacementQty(1);
                              setReplacementUnitPrice(String(Number(p.price) || 0));
                              setShowConfirmStep(false);
                              setErrorMsg(null);
                            }}
                            className="w-full p-2.5 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-100 flex items-center justify-between gap-2 text-left cursor-pointer transition-all"
                          >
                            <div className="min-w-0">
                              <p className="text-[11.5px] font-extrabold text-slate-900 truncate">
                                {p.name}
                              </p>
                              <p className="text-[9.5px] font-semibold text-slate-500">
                                {p.category || 'Stock'} • Available: <strong>{stockCount}</strong>
                              </p>
                            </div>
                            <span className="text-[11.5px] font-mono font-black text-indigo-700 shrink-0">
                              ₹{(Number(p.price) || 0).toLocaleString('en-IN')}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-indigo-200 p-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12px] font-black text-slate-900 truncate">
                        {selectedReplacementProduct.name}
                      </p>
                      <p className="text-[10px] font-semibold text-indigo-700 mt-0.5">
                        Stock: {Number(selectedReplacementProduct.stock ?? selectedReplacementProduct.quantity ?? 0)} →{' '}
                        <strong>
                          {Math.max(
                            0,
                            Number(selectedReplacementProduct.stock ?? selectedReplacementProduct.quantity ?? 0) -
                              replacementQty
                          )}
                        </strong>{' '}
                        (−{replacementQty})
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[9.5px] font-extrabold shrink-0">
                      Selected
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9.5px] font-extrabold text-slate-500 uppercase block mb-1">
                        Replacement Qty
                      </label>
                      <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200 w-fit">
                        <button
                          type="button"
                          disabled={replacementQty <= 1}
                          onClick={() => setReplacementQty((q) => Math.max(1, q - 1))}
                          className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          <Minus size={11} />
                        </button>
                        <span className="w-6 text-center text-xs font-mono font-black">
                          {replacementQty}
                        </span>
                        <button
                          type="button"
                          disabled={
                            replacementQty >=
                            Number(selectedReplacementProduct.stock ?? selectedReplacementProduct.quantity ?? 1)
                          }
                          onClick={() => setReplacementQty((q) => q + 1)}
                          className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          <Plus size={11} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="text-[9.5px] font-extrabold text-slate-500 uppercase block mb-1">
                        Unit Price (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={replacementUnitPrice}
                        onChange={(e) => setReplacementUnitPrice(e.target.value)}
                        className="w-full h-8 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                      />
                    </div>
                  </div>

                  {/* Settlement mode when there's a price difference */}
                  {exchangeDifference !== 0 && (
                    <div className="pt-1.5 border-t border-slate-100">
                      <label className="text-[9.5px] font-extrabold text-slate-500 uppercase block mb-1.5">
                        {exchangeDifference > 0
                          ? `Collect Extra ₹${exchangeDifference.toLocaleString('en-IN')} Via`
                          : `Refund Balance ₹${Math.abs(exchangeDifference).toLocaleString('en-IN')} Via`}
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['Cash', 'UPI', 'Card'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setExchangePaymentMode(mode)}
                            className={`py-1.5 rounded-xl text-[11px] font-extrabold border cursor-pointer transition-all ${
                              exchangePaymentMode === mode
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* RETURN REASON SELECTOR */}
          <div>
            <label className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block mb-1.5">
              Reason for {actionMode} *
            </label>
            <select
              value={returnReasonPreset}
              onChange={(e) => {
                const nextReason = e.target.value;
                setReturnReasonPreset(nextReason);
                if (!hasManualDispositionChoice) {
                  setStockDisposition(DEFECTIVE_REASON_SET.has(nextReason) ? 'defective' : 'resellable');
                }
              }}
              className="w-full bg-white border border-slate-200 focus:border-[#E11D48] rounded-xl px-3 py-2.5 text-xs font-bold text-slate-800 outline-none cursor-pointer shadow-2xs"
            >
              {REASON_PRESETS.map((preset, idx) => (
                <option key={idx} value={preset}>
                  {preset}
                </option>
              ))}
            </select>

            {returnReasonPreset === 'Other Reason' && (
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                maxLength={200}
                placeholder="Enter reason details..."
                className="w-full mt-2 bg-white border border-slate-200 focus:border-[#E11D48] rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none"
              />
            )}
          </div>

          {/* REFUND METHOD SELECTOR (ONLY IN RETURN MODE) */}
          {actionMode === 'Return' && (
            <div>
              <label className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block mb-1.5">
                Refund Method *
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { id: 'Cash', label: 'Cash', icon: DollarSign },
                  { id: 'UPI', label: 'UPI', icon: Smartphone },
                  { id: 'Card', label: 'Card', icon: CreditCard },
                  { id: 'Bank Transfer', label: 'Bank', icon: Building2 },
                  { id: 'Store Credit', label: 'Credit', icon: Tag },
                ].map((m) => {
                  const Icon = m.icon;
                  const isSelected = refundMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setRefundMethod(m.id as any)}
                      className={`py-2 px-1 rounded-xl border text-center flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-[#E11D48] text-white border-[#E11D48] shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-rose-50'
                      }`}
                    >
                      <Icon size={14} />
                      <span className="text-[9.5px] font-extrabold leading-none">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* LIVE IMPACT SUMMARY CARD */}
          <div
            className={`rounded-2xl p-3.5 border space-y-2 ${
              actionMode === 'Exchange'
                ? 'bg-gradient-to-r from-indigo-50 via-white to-rose-50/40 border-indigo-200'
                : 'bg-gradient-to-r from-rose-50 via-pink-50/40 to-white border-rose-200'
            }`}
          >
            {actionMode === 'Return' ? (
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[9.5px] font-extrabold text-slate-500 uppercase tracking-wider">
                    Refund &amp; Sales Deduction ({formatShortDisplayDate(returnDateISO)})
                  </p>
                  <p className="text-xl font-black text-[#E11D48] font-mono mt-0.5">
                    −₹{effectiveRefundAmount.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-600 mt-0.5">
                    Refund via <strong>{refundMethod}</strong> •{' '}
                    {stockDisposition === 'resellable'
                      ? `+${totalRestockUnits} added to sellable stock`
                      : `${totalRestockUnits} moved to Defective / Supplier Bin`}
                  </p>
                </div>
                <span className="px-2.5 py-1 bg-[#E11D48] text-white text-[9.5px] font-black rounded-full uppercase shrink-0">
                  Sales Minus
                </span>
              </div>
            ) : (
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-slate-600 font-semibold">
                  <span>Returned Value (Minus)</span>
                  <span className="font-mono font-bold text-rose-600">
                    −₹{effectiveRefundAmount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 font-semibold">
                  <span>Replacement Value (New)</span>
                  <span className="font-mono font-bold text-indigo-700">
                    +₹{replacementTotalAmount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-indigo-200/70 flex items-center justify-between">
                  <span className="font-black text-slate-900">
                    {exchangeDifference > 0
                      ? 'Extra to Collect'
                      : exchangeDifference < 0
                      ? 'Balance Refund to Customer'
                      : 'Even Exchange'}
                  </span>
                  <span
                    className={`text-base font-mono font-black ${
                      exchangeDifference > 0
                        ? 'text-emerald-700'
                        : exchangeDifference < 0
                        ? 'text-[#E11D48]'
                        : 'text-indigo-700'
                    }`}
                  >
                    {exchangeDifference > 0
                      ? `+₹${exchangeDifference.toLocaleString('en-IN')}`
                      : exchangeDifference < 0
                      ? `−₹${Math.abs(exchangeDifference).toLocaleString('en-IN')}`
                      : '₹0'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* CONFIRMATION STEP BANNER */}
          {showConfirmStep && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3 flex items-start gap-2.5 text-amber-950 animate-in fade-in duration-150">
              <ShieldAlert size={17} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="text-[11px] space-y-0.5">
                <p className="font-black">
                  Confirm {actionMode === 'Exchange' ? 'Product Exchange' : 'Sales Return'}?
                </p>
                <p className="font-medium text-amber-800 leading-snug">
                  {actionMode === 'Exchange'
                    ? stockDisposition === 'resellable'
                      ? `Returned item(s) will be re-counted to sellable stock (+${totalRestockUnits}), ${selectedReplacementProduct?.name} (−${replacementQty}) will be billed on ${formatShortDisplayDate(returnDateISO)}, and net sales will reflect ${exchangeDifference >= 0 ? '+' : '−'}₹${Math.abs(exchangeDifference).toLocaleString('en-IN')}.`
                      : `Faulty returned item(s) (+${totalRestockUnits}) will be quarantined in the Defective / Supplier Bin (not resold), ${selectedReplacementProduct?.name} (−${replacementQty}) will be billed on ${formatShortDisplayDate(returnDateISO)}, and net sales will reflect ${exchangeDifference >= 0 ? '+' : '−'}₹${Math.abs(exchangeDifference).toLocaleString('en-IN')}.`
                    : stockDisposition === 'resellable'
                    ? `₹${effectiveRefundAmount.toLocaleString('en-IN')} will be deducted from ${formatShortDisplayDate(returnDateISO)} sales total and +${totalRestockUnits} unit(s) will be added back to sellable stock.`
                    : `₹${effectiveRefundAmount.toLocaleString('en-IN')} will be deducted from ${formatShortDisplayDate(returnDateISO)} sales total and ${totalRestockUnits} faulty unit(s) will be logged in the Defective / Supplier Bin (sellable stock unchanged).`}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER ACTIONS */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="px-4 py-2.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-all active:scale-95"
          >
            Cancel
          </button>

          {!showConfirmStep ? (
            <button
              type="button"
              disabled={effectiveRefundAmount <= 0}
              onClick={handleValidateBeforeConfirm}
              className={`flex-1 py-2.5 text-white rounded-xl text-xs font-black cursor-pointer shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 ${
                actionMode === 'Exchange'
                  ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 hover:brightness-105'
                  : 'bg-gradient-to-r from-[#FF1A75] to-[#E11D48] hover:brightness-105'
              }`}
            >
              <span>
                {actionMode === 'Exchange'
                  ? 'Review Exchange'
                  : `Review Return (−₹${effectiveRefundAmount.toLocaleString('en-IN')})`}
              </span>
              <ChevronRight size={15} />
            </button>
          ) : (
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleProcessReturn}
              className={`flex-1 py-2.5 text-white rounded-xl text-xs font-black cursor-pointer shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 ${
                actionMode === 'Exchange'
                  ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 hover:brightness-105'
                  : 'bg-gradient-to-r from-[#FF1A75] to-[#E11D48] hover:brightness-105'
              }`}
            >
              {isProcessing ? (
                <>
                  <RotateCcw size={14} className="animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} />
                  <span>
                    {actionMode === 'Exchange'
                      ? 'Confirm Exchange & Update Stock'
                      : `Confirm Return (−₹${effectiveRefundAmount.toLocaleString('en-IN')})`}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
