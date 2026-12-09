// Shared strict TypeScript types & validators for A1 MOBILES Quick AI Voice Entry

export type VoiceLanguageHint = 'mixed' | 'ta-IN' | 'en-IN';
export type VoiceEntryMode = 'sale' | 'service';
export type ExtractedPaymentMode = 'Cash' | 'UPI' | 'Card' | 'Credit' | '';

export type SmartVoiceCommandAction =
  | 'none'
  | 'repeat'
  | 'start_again'
  | 'retry'
  | 'stop_recording'
  | 'cancel'
  | 'change_customer_name'
  | 'change_mobile'
  | 'change_product'
  | 'change_quantity'
  | 'change_price'
  | 'change_problem'
  | 'change_advance';

export interface SmartVoiceCommand {
  action: SmartVoiceCommandAction;
  targetValue: string;
}

export interface CustomerMatchRecord {
  id: string;
  name: string;
  phone: string;
  address?: string;
  email?: string;
  matchType: 'phone' | 'name';
}

export interface RealInventoryMatch {
  id: string;
  name: string;
  sku: string;
  brand: string;
  model: string;
  category: string;
  price: number;
  stock: number;
  rawProduct: any;
  score: number;
  matchReason: string;
}

// Raw item returned by AI backend for Sales Quick Voice
export interface ExtractedSaleVoiceItemRaw {
  productName: string;
  sku: string;
  brand: string;
  model: string;
  matchedInventoryIds: string[];
  quantity: number;
  salePrice: number;
  itemDiscount: number;
}

export interface ExtractedSaleVoiceResponse {
  voiceCommand: SmartVoiceCommand;
  customerName: string;
  customerMobile: string;
  items: ExtractedSaleVoiceItemRaw[];
  discount: number;
  paymentMode: ExtractedPaymentMode;
  upiSubMode: 'GPAY' | 'QR' | '';
  exchangeDetails: string;
  remarks: string;
  confidenceNote: string;
}

// Editable per-product draft row in Sales Confirmation Preview
export interface SaleVoiceProductDraft {
  draftId: string;
  spokenName: string;
  spokenSku: string;
  spokenBrand: string;
  spokenModel: string;
  spokenPrice: number;
  candidates: RealInventoryMatch[];
  needsManualSelection: boolean;
  selectedProductId: string | null;
  selectedMatch: RealInventoryMatch | null;
  quantity: number;
  unitPrice: number;
  itemDiscount: number;
  showCatalogBrowser: boolean;
}

export interface ParsedSaleVoiceResult {
  transcript: string;
  voiceCommand: SmartVoiceCommand;
  customerName: string;
  customerMobile: string;
  matchedCustomers: CustomerMatchRecord[];
  matchedCustomer: CustomerMatchRecord | null;
  items: SaleVoiceProductDraft[];
  discount: number;
  paymentMode: ExtractedPaymentMode;
  upiSubMode: 'GPAY' | 'QR' | '';
  exchangeDetails: string;
  remarks: string;
  confidenceNote: string;
}

export interface ExtractedServiceVoiceResponse {
  voiceCommand: SmartVoiceCommand;
  customerName: string;
  customerMobile: string;
  brand: string;
  model: string;
  isModelUnclear: boolean;
  problem: string;
  estimatedCost: number;
  advanceAmount: number;
  remarks: string;
  confidenceNote: string;
}

export interface ParsedServiceVoiceResult {
  transcript: string;
  voiceCommand: SmartVoiceCommand;
  customerName: string;
  customerMobile: string;
  matchedCustomers: CustomerMatchRecord[];
  matchedCustomer: CustomerMatchRecord | null;
  brand: string;
  model: string;
  brandWasMatched: boolean;
  modelWasMatched: boolean;
  isModelUnclear: boolean;
  problem: string;
  estimatedCost: string;
  advanceAmount: string;
  remarks: string;
  confidenceNote: string;
}

// Confirmed payloads applied to existing Sales & Service forms (NEVER auto-saved)
export interface ConfirmedSaleLinePayload {
  selectedProduct: any;
  quantity: number;
  unitPrice: number;
  itemDiscount?: number;
}

export interface ConfirmedSaleVoicePayload {
  customerName?: string;
  customerMobile?: string;
  customerAddress?: string;
  customerEmail?: string;
  items: ConfirmedSaleLinePayload[];
  discount?: number;
  paymentMode?: ExtractedPaymentMode;
  upiSubMode?: 'GPAY' | 'QR' | '';
  exchangeDetails?: string;
  remarks?: string;
  cartAction: 'add' | 'replace';
}

export interface ConfirmedServiceVoicePayload {
  customerName?: string;
  customerMobile?: string;
  customerAddress?: string;
  brand?: string;
  model?: string;
  problem?: string;
  estimatedCost?: string;
  advanceAmount?: string;
  remarks?: string;
}

export interface ExistingSaleFormSnapshot {
  customerName: string;
  customerMobile: string;
  discountAmount: number;
  paymentMode: string;
  remarks: string;
  cartCount: number;
}

export interface ExistingServiceFormSnapshot {
  customerName: string;
  customerMobile: string;
  deviceBrand: string;
  deviceModel: string;
  problem: string;
  estimatedCost: string;
  advanceAmount: string;
  remarks: string;
  serviceIdPreview?: string;
}

export function isValidIndianMobileNumber(raw: string): boolean {
  const digits = String(raw || '').replace(/\D/g, '');
  return /^[6-9]\d{9}$/.test(digits);
}

export function normalizeMobileDigits(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits.slice(0, 10);
}

/**
 * Matches spoken customer name or mobile number against real existing customers (Firestore customers + transactions).
 */
export function matchExistingCustomers(
  customers: any[],
  spokenName: string,
  spokenMobile: string
): { matches: CustomerMatchRecord[]; bestMatch: CustomerMatchRecord | null } {
  const cleanPhone = normalizeMobileDigits(spokenMobile);
  const cleanName = String(spokenName || '').trim().toLowerCase();

  if (!cleanPhone && !cleanName) {
    return { matches: [], bestMatch: null };
  }

  const dedup = new Map<string, CustomerMatchRecord>();

  (customers || []).forEach((c: any, idx: number) => {
    if (!c) return;
    const cName = String(c.name || c.customerName || '').trim();
    const cPhone = normalizeMobileDigits(c.phone || c.mobile || c.mobileNumber || c.customerMobile || '');
    if (!cName || cName.toLowerCase() === 'walk-in customer') return;

    const key = cPhone || `${cName.toLowerCase()}_${idx}`;
    if (dedup.has(key)) return;

    if (cleanPhone && cPhone && (cPhone === cleanPhone || (cleanPhone.length >= 8 && cPhone.endsWith(cleanPhone)))) {
      dedup.set(key, {
        id: String(c.id || key),
        name: cName,
        phone: cPhone,
        address: String(c.address || c.customerAddress || '').trim(),
        email: String(c.email || c.customerEmail || '').trim(),
        matchType: 'phone',
      });
    } else if (
      cleanName &&
      cleanName.length >= 2 &&
      (cName.toLowerCase() === cleanName ||
        cName.toLowerCase().includes(cleanName) ||
        cleanName.includes(cName.toLowerCase()))
    ) {
      dedup.set(key, {
        id: String(c.id || key),
        name: cName,
        phone: cPhone,
        address: String(c.address || c.customerAddress || '').trim(),
        email: String(c.email || c.customerEmail || '').trim(),
        matchType: 'name',
      });
    }
  });

  const matches = Array.from(dedup.values()).sort((a, b) => {
    if (a.matchType === 'phone' && b.matchType !== 'phone') return -1;
    if (b.matchType === 'phone' && a.matchType !== 'phone') return 1;
    const aExact = a.name.toLowerCase() === cleanName ? 1 : 0;
    const bExact = b.name.toLowerCase() === cleanName ? 1 : 0;
    return bExact - aExact;
  });

  // Auto-select bestMatch ONLY on exact phone match OR single exact name match
  let bestMatch: CustomerMatchRecord | null = null;
  if (matches.length > 0) {
    if (matches[0].matchType === 'phone') {
      bestMatch = matches[0];
    } else if (matches.length === 1 && matches[0].name.toLowerCase() === cleanName) {
      bestMatch = matches[0];
    }
  }

  return { matches: matches.slice(0, 5), bestMatch };
}

/**
 * Local fast detector for pure control commands (Tamil, English, Tanglish)
 * so commands like "Stop Recording", "Cancel", "Start Again", "Retry", "Repeat" respond instantly
 * without accidentally matching customer data.
 */
export function detectPureControlCommand(transcript: string): SmartVoiceCommand | null {
  const clean = String(transcript || '')
    .trim()
    .toLowerCase()
    .replace(/[.,!?]+$/g, '')
    .trim();

  if (!clean || clean.split(/\s+/).length > 4) {
    return null;
  }

  if (/^(stop recording|stop|நிறுத்து|ஸ்டாப்|podhum|போதும்)$/i.test(clean)) {
    return { action: 'stop_recording', targetValue: '' };
  }
  if (/^(cancel|close|வேண்டாம்|கேன்சல்|vendam)$/i.test(clean)) {
    return { action: 'cancel', targetValue: '' };
  }
  if (/^(start again|restart|மறுபடியும் ஆரம்பி|திரும்ப ஆரம்பி)$/i.test(clean)) {
    return { action: 'start_again', targetValue: '' };
  }
  if (/^(repeat|retry|திரும்ப|மறுபடியும்|try again)$/i.test(clean)) {
    return { action: 'retry', targetValue: '' };
  }

  return null;
}
