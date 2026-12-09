import type { ReturnRecord, Transaction } from '../App';
import { normalizeCanonicalBranch } from '../context/RealtimeDataContext';

/**
 * Format a Date, date string, timestamp number, or Firestore Timestamp into local YYYY-MM-DD without UTC drift.
 */
export function toLocalISODate(input: any): string {
  if (input === null || input === undefined || input === '') return '';

  const formatDateObj = (dt: Date): string => {
    if (!(dt instanceof Date) || isNaN(dt.getTime())) return '';
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  if (input instanceof Date) {
    return formatDateObj(input);
  }

  if (typeof input === 'number' && Number.isFinite(input)) {
    return formatDateObj(new Date(input));
  }

  if (typeof input === 'object') {
    if (typeof input.toDate === 'function') {
      try {
        return formatDateObj(input.toDate());
      } catch {
        return '';
      }
    }
    if (typeof input.seconds === 'number') {
      return formatDateObj(new Date(input.seconds * 1000));
    }
    return '';
  }

  const raw = String(input).trim();
  if (!raw) return '';

  // Fast-path YYYY-MM-DD prefix (e.g. "2026-12-01", "2026-12-01 10:30", "2026-12-01T...")
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return raw.slice(0, 10);
  }

  // Handle DD/MM/YYYY or DD-MM-YYYY formats
  const dmyMatch = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Handle locale strings like "01 Dec 2026, 10:15 AM" or "01 Dec 2026 • 10:15 AM"
  const cleanHead = raw.split(/[•,]/)[0].trim();
  const parsedHead = new Date(cleanHead);
  if (!isNaN(parsedHead.getTime())) {
    return formatDateObj(parsedHead);
  }

  const parsedFull = new Date(raw);
  if (!isNaN(parsedFull.getTime())) {
    return formatDateObj(parsedFull);
  }

  return '';
}

export function getTodayLocalISODate(): string {
  return toLocalISODate(new Date());
}

/**
 * Extract canonical local YYYY-MM-DD date from any ReturnRecord.
 * Checks returnDateISO -> createdAtMs -> createdAt -> returnDate.
 */
export function getReturnISODate(ret: any): string {
  if (!ret) return '';

  const isoDirect = String(ret.returnDateISO || ret.returnedDateISO || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(isoDirect)) {
    return isoDirect.slice(0, 10);
  }

  if (typeof ret.createdAtMs === 'number' && Number.isFinite(ret.createdAtMs)) {
    const d = new Date(ret.createdAtMs);
    if (!isNaN(d.getTime())) return toLocalISODate(d);
  }

  if (ret.createdAt) {
    if (typeof ret.createdAt === 'object' && ret.createdAt !== null) {
      if (typeof ret.createdAt.toDate === 'function') {
        try {
          const d = ret.createdAt.toDate();
          if (d instanceof Date && !isNaN(d.getTime())) return toLocalISODate(d);
        } catch {}
      }
      if (typeof ret.createdAt.seconds === 'number') {
        const d = new Date(ret.createdAt.seconds * 1000);
        if (!isNaN(d.getTime())) return toLocalISODate(d);
      }
    } else {
      const raw = String(ret.createdAt).trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
      const d = new Date(raw);
      if (!isNaN(d.getTime())) return toLocalISODate(d);
    }
  }

  if (ret.returnDate) {
    const raw = String(ret.returnDate).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
    // e.g. "30 Nov 2026, 10:15 am" or "30 Nov 2026"
    const datePart = raw.split(',')[0].trim();
    const d = new Date(datePart);
    if (!isNaN(d.getTime())) return toLocalISODate(d);
    const dFull = new Date(raw);
    if (!isNaN(dFull.getTime())) return toLocalISODate(dFull);
  }

  return '';
}

/**
 * Extract canonical YYYY-MM-DD from a Transaction's date/createdAt.
 */
export function getTransactionISODate(t: any): string {
  if (!t) return '';
  if (t.date) {
    const raw = String(t.date).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
    if (raw.includes('T')) return raw.split('T')[0];
    if (raw.includes(' ')) {
      const first = raw.split(' ')[0];
      if (/^\d{4}-\d{2}-\d{2}$/.test(first)) return first;
    }
    const d = new Date(raw);
    if (!isNaN(d.getTime())) return toLocalISODate(d);
  }
  if (t.createdAt) {
    if (typeof t.createdAt === 'object' && t.createdAt !== null) {
      if (typeof t.createdAt.toDate === 'function') {
        try {
          const d = t.createdAt.toDate();
          if (!isNaN(d.getTime())) return toLocalISODate(d);
        } catch {}
      }
      if (typeof t.createdAt.seconds === 'number') {
        const d = new Date(t.createdAt.seconds * 1000);
        if (!isNaN(d.getTime())) return toLocalISODate(d);
      }
    } else {
      const d = new Date(String(t.createdAt));
      if (!isNaN(d.getTime())) return toLocalISODate(d);
    }
  }
  return '';
}

/**
 * Extract YYYY-MM-DD for when a legacy returned transaction was returned.
 */
export function getLegacyTxnReturnedISODate(t: any): string {
  if (!t) return '';
  if (t.returnedDateISO && /^\d{4}-\d{2}-\d{2}/.test(String(t.returnedDateISO))) {
    return String(t.returnedDateISO).slice(0, 10);
  }
  if (t.returnedAt) {
    const raw = String(t.returnedAt).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
    const datePart = raw.split(',')[0].trim();
    const d = new Date(datePart);
    if (!isNaN(d.getTime())) return toLocalISODate(d);
  }
  return getTransactionISODate(t);
}

/**
 * Filter ReturnRecord array by selected branch ('all' | 'main_branch' | 'branch_2' | display string).
 */
export function filterReturnsByBranch(
  returnsList: ReturnRecord[] = [],
  selectedBranch: string = 'all'
): ReturnRecord[] {
  if (!Array.isArray(returnsList)) return [];
  if (!selectedBranch || selectedBranch === 'all') return returnsList;
  const targetBranch = normalizeCanonicalBranch(selectedBranch);
  return returnsList.filter((r) => {
    const retBranch = r.branch ? normalizeCanonicalBranch(r.branch) : 'main_branch';
    return retBranch === 'all' || retBranch === targetBranch;
  });
}

/**
 * Filter ReturnRecords matching a specific local date (YYYY-MM-DD).
 */
export function getReturnsForDate(
  returnsList: ReturnRecord[] = [],
  targetYMD: string,
  selectedBranch: string = 'all'
): ReturnRecord[] {
  if (!targetYMD) return [];
  return filterReturnsByBranch(returnsList, selectedBranch).filter(
    (r) => getReturnISODate(r) === targetYMD
  );
}

/**
 * Internal helper: collect fallback deduction from transactions that were marked
 * Returned/Partially Returned WITHOUT a matching document in the `returns` collection.
 */
function getFallbackLegacyDeduction(
  returnsList: ReturnRecord[],
  fallbackTxns: Transaction[] | undefined,
  dateMatcher: (isoDate: string) => boolean
): number {
  if (!Array.isArray(fallbackTxns) || fallbackTxns.length === 0) return 0;
  const coveredTxnIds = new Set<string>();
  returnsList.forEach((r) => {
    if (r.transactionId) coveredTxnIds.add(String(r.transactionId));
    if (r.originalInvoiceNo) coveredTxnIds.add(String(r.originalInvoiceNo));
  });

  let fallbackSum = 0;
  fallbackTxns.forEach((t) => {
    if (!t || !t.id) return;
    if (coveredTxnIds.has(String(t.id))) return;
    const statusLower = String(t.status || t.returnStatus || '').toLowerCase();
    const isReturnedStatus =
      statusLower === 'returned' ||
      statusLower === 'partially returned' ||
      statusLower === 'exchanged';
    const explicitAmt = Number(t.returnedAmount) || 0;
    if (!isReturnedStatus && explicitAmt <= 0) return;

    const retIso = getLegacyTxnReturnedISODate(t);
    if (!retIso || !dateMatcher(retIso)) return;

    const amt = explicitAmt > 0 ? explicitAmt : statusLower === 'returned' ? Number(t.price) || 0 : 0;
    fallbackSum += Math.max(0, amt);
  });
  return fallbackSum;
}

/**
 * Total return deduction amount for a single YYYY-MM-DD date.
 */
export function getReturnsDeductionForDate(
  returnsList: ReturnRecord[] = [],
  targetYMD: string,
  selectedBranch: string = 'all',
  fallbackTxns?: Transaction[]
): number {
  if (!targetYMD) return 0;
  const scoped = filterReturnsByBranch(returnsList, selectedBranch);
  const directSum = scoped
    .filter((r) => getReturnISODate(r) === targetYMD)
    .reduce((sum, r) => sum + Math.max(0, Number(r.refundAmount) || 0), 0);

  const legacySum = getFallbackLegacyDeduction(
    scoped,
    fallbackTxns,
    (iso) => iso === targetYMD
  );
  return directSum + legacySum;
}

/**
 * Total return deduction amount for a YYYY-MM month.
 */
export function getReturnsDeductionForMonth(
  returnsList: ReturnRecord[] = [],
  targetYM: string,
  selectedBranch: string = 'all',
  fallbackTxns?: Transaction[]
): number {
  if (!targetYM) return 0;
  const scoped = filterReturnsByBranch(returnsList, selectedBranch);
  const directSum = scoped
    .filter((r) => getReturnISODate(r).startsWith(targetYM))
    .reduce((sum, r) => sum + Math.max(0, Number(r.refundAmount) || 0), 0);

  const legacySum = getFallbackLegacyDeduction(
    scoped,
    fallbackTxns,
    (iso) => iso.startsWith(targetYM)
  );
  return directSum + legacySum;
}

/**
 * Total return deduction amount for an inclusive YYYY-MM-DD date range.
 */
export function getReturnsDeductionForRange(
  returnsList: ReturnRecord[] = [],
  startYMD: string,
  endYMD: string,
  selectedBranch: string = 'all',
  fallbackTxns?: Transaction[]
): number {
  if (!startYMD || !endYMD) return 0;
  const s = startYMD <= endYMD ? startYMD : endYMD;
  const e = startYMD <= endYMD ? endYMD : startYMD;
  const scoped = filterReturnsByBranch(returnsList, selectedBranch);
  const directSum = scoped
    .filter((r) => {
      const iso = getReturnISODate(r);
      return iso >= s && iso <= e;
    })
    .reduce((sum, r) => sum + Math.max(0, Number(r.refundAmount) || 0), 0);

  const legacySum = getFallbackLegacyDeduction(
    scoped,
    fallbackTxns,
    (iso) => iso >= s && iso <= e
  );
  return directSum + legacySum;
}

/**
 * Total return deduction amount across all time (within branch).
 */
export function getReturnsDeductionAllTime(
  returnsList: ReturnRecord[] = [],
  selectedBranch: string = 'all',
  fallbackTxns?: Transaction[]
): number {
  const scoped = filterReturnsByBranch(returnsList, selectedBranch);
  const directSum = scoped.reduce(
    (sum, r) => sum + Math.max(0, Number(r.refundAmount) || 0),
    0
  );
  const legacySum = getFallbackLegacyDeduction(scoped, fallbackTxns, () => true);
  return directSum + legacySum;
}

/**
 * Compute days elapsed between purchase date (YYYY-MM-DD) and return date (YYYY-MM-DD).
 */
export function getDaysSincePurchase(purchaseISO: string, returnISO: string): number {
  if (!purchaseISO || !returnISO) return 0;
  const [py, pm, pd] = purchaseISO.split('-').map(Number);
  const [ry, rm, rd] = returnISO.split('-').map(Number);
  if (!py || !pm || !pd || !ry || !rm || !rd) return 0;
  const pDate = new Date(py, pm - 1, pd, 12, 0, 0);
  const rDate = new Date(ry, rm - 1, rd, 12, 0, 0);
  const diffMs = rDate.getTime() - pDate.getTime();
  return Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24)));
}

/**
 * Clean normalize string for fuzzy stock matching.
 */
function normKey(s: string | undefined | null): string {
  return String(s || '')
    .toLowerCase()
    .replace(/\s*\(x\d+\)\s*/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Match a returned invoice item to a live product in Firestore `products` collection
 * so stock re-count always finds the right document even if `productId` was missing or comma-joined.
 */
export function findMatchingProductForRestock(
  item: { productId?: string; sku?: string; brand?: string; model?: string; name?: string },
  productsList: any[] = [],
  branch?: string
): any | null {
  if (!Array.isArray(productsList) || productsList.length === 0) return null;

  const targetBranch = branch && branch !== 'all' ? normalizeCanonicalBranch(branch) : null;

  const preferBranch = (candidates: any[]): any | null => {
    if (candidates.length === 0) return null;
    if (candidates.length === 1 || !targetBranch) return candidates[0];
    const sameBranch = candidates.find(
      (p) => p.branch && normalizeCanonicalBranch(p.branch) === targetBranch
    );
    return sameBranch || candidates[0];
  };

  // 1. Direct ID match (handles single ID or comma-separated fallback)
  const rawPid = String(item.productId || '').trim();
  if (rawPid && rawPid !== 'PROD-001') {
    const pidTokens = rawPid
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const pid of pidTokens) {
      const byId = productsList.filter((p) => String(p.id || '') === pid || String(p._docId || '') === pid);
      if (byId.length > 0) return preferBranch(byId);
    }
  }

  // 2. SKU / Barcode match
  const rawSku = String(item.sku || '').trim().toLowerCase();
  if (rawSku) {
    const bySku = productsList.filter(
      (p) =>
        String(p.sku || '').trim().toLowerCase() === rawSku ||
        String(p.barcode || '').trim().toLowerCase() === rawSku
    );
    if (bySku.length > 0) return preferBranch(bySku);
  }

  // 3. Exact normalized name / model match
  const itemModelNorm = normKey(item.model || item.name);
  const itemFullNorm = normKey(
    item.brand && item.brand.toLowerCase() !== 'generic' && item.brand.toLowerCase() !== 'a1'
      ? `${item.brand} ${item.model || item.name || ''}`
      : item.model || item.name || ''
  );

  if (itemModelNorm || itemFullNorm) {
    const exactMatches = productsList.filter((p) => {
      const pName = normKey(p.name);
      const pFull = normKey(`${p.brand || ''} ${p.name || ''}`);
      return (
        (itemModelNorm && (pName === itemModelNorm || pFull === itemModelNorm)) ||
        (itemFullNorm && (pName === itemFullNorm || pFull === itemFullNorm))
      );
    });
    if (exactMatches.length > 0) return preferBranch(exactMatches);

    // 4. Substring containment match (only when unambiguous / strong match)
    const partialMatches = productsList.filter((p) => {
      const pName = normKey(p.name);
      if (!pName || pName.length < 3) return false;
      return (
        (itemModelNorm.length >= 3 && (pName.includes(itemModelNorm) || itemModelNorm.includes(pName))) ||
        (itemFullNorm.length >= 3 && (pName.includes(itemFullNorm) || itemFullNorm.includes(pName)))
      );
    });
    if (partialMatches.length > 0) return preferBranch(partialMatches);
  }

  return null;
}

export interface NormalizedReturnableItem {
  index: number;
  productId: string;
  sku: string;
  brand: string;
  model: string;
  category: string;
  originalQty: number;
  alreadyReturnedQty: number;
  remainingQty: number;
  unitPrice: number;
  lineTotal: number;
  originalPrice: number;
  imei: string;
  isService: boolean;
}

/**
 * Normalize invoice items and compute remaining returnable quantities
 * taking into account any previous partial returns on the same invoice.
 */
export function getRemainingReturnableItems(
  invoiceData: Transaction | null,
  existingReturns: ReturnRecord[] = []
): NormalizedReturnableItem[] {
  if (!invoiceData) return [];

  const rawItems: any[] =
    Array.isArray(invoiceData.items) && invoiceData.items.length > 0
      ? invoiceData.items
      : [
          {
            productId: invoiceData.productId || '',
            brand: invoiceData.brand || '',
            model: invoiceData.model || 'Mobile Device / Accessory',
            category: invoiceData.category || 'Sales',
            price: Number(invoiceData.price) || 0,
            originalPrice: Number(invoiceData.originalPrice) || Number(invoiceData.price) || 0,
            quantity: Math.max(1, Number(invoiceData.quantity || invoiceData.accessoryQty || 1)),
            imei: invoiceData.imei || '',
          },
        ];

  const invoiceReturns = (existingReturns || []).filter(
    (r) =>
      String(r.transactionId || '') === String(invoiceData.id) ||
      String(r.originalInvoiceNo || '') === String(invoiceData.id)
  );

  // Sum already returned qty per item key
  const returnedQtyByKey = new Map<string, number>();
  invoiceReturns.forEach((ret) => {
    (ret.returnedItems || []).forEach((ri) => {
      const key = `${String(ri.productId || '').trim().toLowerCase()}|${normKey(ri.model)}`;
      returnedQtyByKey.set(key, (returnedQtyByKey.get(key) || 0) + (Number(ri.quantity) || 0));
    });
  });

  // Compute proportional net price if invoice had a bill-level discount
  const rawSubtotalSum = rawItems.reduce((sum, it) => {
    const qty = Math.max(1, Number(it.quantity || it.qty || 1));
    const lineAmt =
      it.total !== undefined
        ? Number(it.total)
        : it.price !== undefined
        ? Number(it.price) * (it.originalPrice && Number(it.price) === Number(it.originalPrice) && qty > 1 ? qty : 1)
        : 0;
    return sum + Math.max(0, lineAmt);
  }, 0);

  const invoiceTotal = Math.max(0, Number(invoiceData.price) || 0);

  return rawItems.map((item, idx) => {
    const qty = Math.max(1, Number(item.quantity || item.qty || 1));
    const isService = Boolean(item.isService || item.serviceId || item.category === 'Service');
    const cleanModel = String(item.model || item.name || invoiceData.model || 'Product')
      .replace(/\s*\(x\d+\)$/i, '')
      .trim();
    const pid = String(item.productId || (rawItems.length === 1 ? invoiceData.productId || '' : '')).trim();

    // Determine unit price cleanly:
    // In NewSaleMobilePage, item.price is unit selling price and item.discount is line discount (or total).
    // If single-item invoice, derive exact effective line total from invoice.price.
    let lineTotal = 0;
    if (rawItems.length === 1) {
      lineTotal = invoiceTotal;
    } else if (item.total !== undefined && Number(item.total) > 0) {
      lineTotal = Number(item.total);
    } else {
      const pVal = Number(item.price) || 0;
      const itemDisc = Number(item.discount) || 0;
      // Check if pVal is already a line total or unit price
      if (rawSubtotalSum > 0 && Math.abs(rawSubtotalSum - invoiceTotal) <= 2) {
        lineTotal = Math.max(0, pVal * (item.originalPrice && pVal === Number(item.originalPrice) && qty > 1 ? qty : 1) - itemDisc);
      } else {
        lineTotal = Math.max(0, pVal * qty - itemDisc);
      }
    }

    const unitPrice = qty > 0 ? Math.round((lineTotal / qty) * 100) / 100 : lineTotal;

    const key = `${pid.toLowerCase()}|${normKey(cleanModel)}`;
    const prevReturned = returnedQtyByKey.get(key) || 0;
    const remainingQty = Math.max(0, qty - prevReturned);

    return {
      index: idx,
      productId: pid,
      sku: String(item.sku || ''),
      brand: String(item.brand || invoiceData.brand || '').trim(),
      model: cleanModel,
      category: String(item.category || invoiceData.category || 'Sales'),
      originalQty: qty,
      alreadyReturnedQty: prevReturned,
      remainingQty,
      unitPrice,
      lineTotal,
      originalPrice: Number(item.originalPrice) || unitPrice,
      imei: String(item.imei || (rawItems.length === 1 ? invoiceData.imei || '' : '')),
      isService,
    };
  });
}
