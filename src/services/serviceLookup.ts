import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface ServiceRecord {
  id: string;
  serviceId?: string;
  serviceJobId?: string;
  customerName?: string;
  customerMobile?: string;
  brand?: string;
  model?: string;
  problem?: string;
  customerComplaint?: string;
  diagnosis?: string;
  amount?: number;
  price?: number;
  repairCost?: number;
  advance?: number;
  balance?: number;
  status?: string;
  repairResult?: string;
  remarks?: string;
  technician?: string;
  staffName?: string;
  date?: string;
  time?: string;
  createdAt?: string;
  receivedDate?: string;
  receivedTime?: string;
  receivedAt?: string;
  deliveryDate?: string;
  paymentMode?: string;
  branch?: string;
  rawTxn?: any;
}

/**
 * Validates whether a barcode string represents a valid A1 MOBILES Service ID.
 * Expected format: SRV + 6 digits (e.g. SRV260901), with tolerance for legacy service prefixes.
 */
export function validateServiceBarcode(scannedValue: string): { isValid: boolean; serviceId: string; error?: string } {
  if (!scannedValue || typeof scannedValue !== 'string') {
    return { isValid: false, serviceId: '', error: 'Empty barcode' };
  }

  let trimmed = scannedValue.trim().toUpperCase();

  // If 6 digits (e.g. 261028), prepend standard SRV
  if (/^\d{6}(?:[R])?$/i.test(trimmed)) {
    trimmed = `SRV${trimmed}`;
  }

  // If contains SRV anywhere (e.g. from URL, barcode prefix, or text)
  const srvMatch = trimmed.match(/SRV[\-_]?[A-Z0-9]{3,10}/i);
  if (srvMatch) {
    const cleanSrv = srvMatch[0].replace(/[\-_]/g, '').toUpperCase();
    return { isValid: true, serviceId: cleanSrv };
  }

  // Strict SRV + 6 digits check (primary standard: e.g. SRV260901)
  const isStrictSRV = /^SRV\d{6}(?:[R])?$/i.test(trimmed.replace(/[\-_]/g, ''));

  // General service pattern for backwards compatibility with any existing A1 MOBILES job sheets
  const isGeneralService = /^(?:SRV|SR|SV|JS|JOB)[A-Z0-9\-_]{2,15}$/i.test(trimmed);

  if (isStrictSRV || isGeneralService) {
    return { isValid: true, serviceId: trimmed.replace(/[\-_]/g, '') };
  }

  return {
    isValid: false,
    serviceId: trimmed,
    error: 'Invalid Service Barcode. Please scan a valid A1 MOBILES service barcode (e.g. SRV260901).',
  };
}

/**
 * Searches Firebase Firestore for the service record where serviceId == scannedId.
 * Fallbacks to document ID lookup, serviceJobId field, and local cached list.
 */
export async function lookupServiceInFirestore(
  serviceId: string,
  localTransactions: any[] = []
): Promise<{ success: boolean; service?: ServiceRecord; error?: string; isNotFound?: boolean }> {
  const cleanId = String(serviceId || '').trim().toUpperCase();

  if (!cleanId) {
    return { success: false, error: 'Please enter or scan a valid Service ID' };
  }

  const cleanSanitized = cleanId.replace(/[\s\-_]/g, '');
  const cleanDigits = cleanId.replace(/[^0-9]/g, '');

  try {
    // 1. First, check local transactions if available for instant offline or live state access
    if (Array.isArray(localTransactions) && localTransactions.length > 0) {
      const localMatch = localTransactions.find((t) => {
        const tId = String(t.id || '').trim().toUpperCase().replace(/[\s\-_]/g, '');
        const tSrvId = String(t.serviceJobId || t.serviceId || '').trim().toUpperCase().replace(/[\s\-_]/g, '');
        
        return (
          tId === cleanSanitized ||
          tSrvId === cleanSanitized ||
          tId === cleanId ||
          tSrvId === cleanId ||
          (cleanDigits.length >= 4 && (tId.endsWith(cleanDigits) || tSrvId.endsWith(cleanDigits)))
        );
      });

      if (localMatch) {
        return {
          success: true,
          service: normalizeToServiceRecord(localMatch, cleanId),
        };
      }
    }

    // 2. Query Firestore collection 'transactions'
    if (db) {
      try {
        // A. Direct doc get by ID
        const docRef = doc(db, 'transactions', cleanId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = { id: docSnap.id, ...docSnap.data() };
          return { success: true, service: normalizeToServiceRecord(data, cleanId) };
        }

        // B. Query where serviceJobId == cleanId
        const qJob = query(collection(db, 'transactions'), where('serviceJobId', '==', cleanId));
        const snapJob = await getDocs(qJob);
        if (!snapJob.empty) {
          const firstDoc = snapJob.docs[0];
          const data = { id: firstDoc.id, ...firstDoc.data() };
          return { success: true, service: normalizeToServiceRecord(data, cleanId) };
        }

        // C. Also check lower-case variant if needed
        const qJobLower = query(collection(db, 'transactions'), where('serviceJobId', '==', cleanId.toLowerCase()));
        const snapJobLower = await getDocs(qJobLower);
        if (!snapJobLower.empty) {
          const firstDoc = snapJobLower.docs[0];
          const data = { id: firstDoc.id, ...firstDoc.data() };
          return { success: true, service: normalizeToServiceRecord(data, cleanId) };
        }

        // D. Check collection 'services' if user database has a dedicated services collection
        try {
          const srvDocRef = doc(db, 'services', cleanId);
          const srvDocSnap = await getDoc(srvDocRef);
          if (srvDocSnap.exists()) {
            const data = { id: srvDocSnap.id, ...srvDocSnap.data() };
            return { success: true, service: normalizeToServiceRecord(data, cleanId) };
          }

          const qServices = query(collection(db, 'services'), where('serviceId', '==', cleanId));
          const snapServices = await getDocs(qServices);
          if (!snapServices.empty) {
            const firstDoc = snapServices.docs[0];
            const data = { id: firstDoc.id, ...firstDoc.data() };
            return { success: true, service: normalizeToServiceRecord(data, cleanId) };
          }
        } catch {
          // 'services' collection might not exist, proceed
        }
      } catch (firestoreErr: any) {
        console.warn('Firestore remote query error:', firestoreErr);
        // If offline or network error, but local match exists, fallback gracefully
        if (localTransactions && localTransactions.length > 0) {
          const localMatch = localTransactions.find((t) => {
            const tId = String(t.id || '').trim().toUpperCase();
            const tSrvId = String(t.serviceJobId || t.serviceId || '').trim().toUpperCase();
            return tId.includes(cleanId) || cleanId.includes(tId) || tSrvId === cleanId;
          });
          if (localMatch) {
            return { success: true, service: normalizeToServiceRecord(localMatch, cleanId) };
          }
        }

        return {
          success: false,
          error: 'Unable to load service details. Please check your internet connection and try again.',
        };
      }
    }

    // 3. Not found in Firestore or cache
    return {
      success: false,
      isNotFound: true,
      error: `${cleanId} was not found in your service records.`,
    };
  } catch (err: any) {
    console.error('Service lookup failure:', err);
    return {
      success: false,
      error: 'Unable to load service details. Please check your internet connection and try again.',
    };
  }
}

/**
 * Normalizes any transaction / service document shape into the standard ServiceRecord.
 */
function normalizeToServiceRecord(raw: any, targetServiceId: string): ServiceRecord {
  const totalAmount = Number(raw.amount ?? raw.price ?? raw.repairCost ?? 0);
  const advance = Number(raw.advance ?? raw.advanceAmount ?? 0);
  const balance = Number(raw.balance ?? (totalAmount - advance));

  let rawDate = raw.dateDay || raw.receivedDate || raw.date || (raw.createdAt ? String(raw.createdAt).slice(0, 10) : new Date().toLocaleDateString('en-GB'));
  let resolvedDate = rawDate;
  if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    try {
      const [y, m, d] = rawDate.split('-').map(Number);
      const dObj = new Date(y, m - 1, d);
      resolvedDate = dObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      resolvedDate = rawDate;
    }
  }

  const resolvedTime = raw.dateTime || raw.receivedTime || raw.time || (raw.date && raw.date.includes(' ') ? raw.date.split(' ').slice(1).join(' ') : '10:00 AM');

  const brandName = raw.brand || raw.deviceBrand || '';
  let modelName = raw.model || raw.deviceModel || raw.title || '';
  if (brandName && modelName && !modelName.toLowerCase().includes(brandName.toLowerCase())) {
    modelName = `${brandName} ${modelName}`;
  }
  const fullModel = modelName || brandName || 'Mobile Device';
  const effectiveComplaint = raw.problem || raw.customerComplaint || raw.complaint || raw.issue || 'General Service / Inspection';
  const effectiveTech = raw.technician || raw.technicianName || raw.staffName || 'Staff';

  return {
    id: raw.id || targetServiceId,
    serviceId: raw.serviceJobId || raw.serviceId || raw.id || targetServiceId,
    serviceJobId: raw.serviceJobId || raw.id || targetServiceId,
    customerName: raw.customerName || 'Walk-in Customer',
    customerMobile: raw.customerMobile || raw.phone || raw.mobile || '',
    brand: brandName,
    model: fullModel,
    problem: effectiveComplaint,
    customerComplaint: effectiveComplaint,
    diagnosis: raw.diagnosis || '',
    amount: totalAmount,
    price: totalAmount,
    repairCost: totalAmount,
    advance: advance,
    balance: balance > 0 ? balance : (advance > 0 ? Math.max(0, totalAmount - advance) : totalAmount),
    status: raw.status || raw.currentStatus || 'Checking',
    repairResult: raw.repairResult || 'Not Decided Yet',
    remarks: raw.remarks || '',
    technician: effectiveTech,
    staffName: effectiveTech,
    date: resolvedDate,
    time: resolvedTime,
    createdAt: raw.createdAt,
    receivedDate: raw.receivedDate || resolvedDate,
    receivedTime: raw.receivedTime || resolvedTime,
    branch: raw.branch || 'main_branch',
    paymentMode: raw.paymentMode || 'Cash',
    rawTxn: raw,
  };
}
