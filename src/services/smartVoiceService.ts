// Smart AI Voice Entry API & Real Inventory / Service Catalog Matching Service

export type VoiceLanguageHint = 'mixed' | 'ta-IN' | 'en-IN';

export type ExtractedPaymentMode = 'Cash' | 'UPI' | 'Card' | 'Credit' | '';

export interface ExtractedSaleVoiceData {
  customerName: string;
  customerMobile: string;
  productQuery: string;
  skuQuery: string;
  matchedInventoryIds: string[];
  quantity: number;
  salePrice: number;
  discount: number;
  paymentMode: ExtractedPaymentMode;
  upiSubMode: 'GPAY' | 'QR' | '';
  remarks: string;
  confidenceNote: string;
}

export interface ExtractedServiceVoiceData {
  customerName: string;
  customerMobile: string;
  brand: string;
  model: string;
  problem: string;
  estimatedCost: number;
  advanceAmount: number;
  remarks: string;
  confidenceNote: string;
}

export interface RealInventoryMatch {
  id: string;
  name: string;
  sku: string;
  brand: string;
  category: string;
  price: number;
  stock: number;
  rawProduct: any;
  score: number;
  matchReason: string;
}

export interface InventoryMatchResult {
  matches: RealInventoryMatch[];
  isAmbiguous: boolean;
  exactMatch: RealInventoryMatch | null;
}

export interface VoiceParseApiResponse<T> {
  ok: boolean;
  mode?: 'sale' | 'service';
  transcript?: string;
  data?: T;
  code?: string;
  error?: string;
}

const ACCESSORY_SYNONYMS: Record<string, string[]> = {
  charger: ['adapter', 'power', 'charging', 'watt', 'w'],
  adapter: ['charger', 'power', 'usb', 'watt', 'w'],
  temper: ['tempered', 'glass', 'guard', 'screen'],
  tempered: ['temper', 'glass', 'guard'],
  glass: ['tempered', 'guard', 'screen'],
  case: ['cover', 'pouch', 'back', 'clear'],
  cover: ['case', 'pouch', 'back'],
  cable: ['wire', 'cord', 'lightning', 'type-c', 'usb'],
  earphone: ['airpods', 'tws', 'buds', 'headphone', 'neckband', 'audio'],
  buds: ['airpods', 'tws', 'earphone', 'earbuds'],
  display: ['combo', 'screen', 'lcd', 'oled'],
  combo: ['display', 'screen', 'folder'],
  powerbank: ['power', 'bank', 'mah'],
};

function normalizeTokenText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getRealProductStock(prod: any): number {
  if (!prod) return 0;
  const raw = prod.stock ?? prod.quantity ?? prod.availableQuantity;
  if (raw === undefined || raw === null || raw === '') return 0;
  const parsed = Number(raw);
  return isNaN(parsed) ? 0 : Math.max(0, parsed);
}

export function getRealProductPrice(prod: any): number {
  if (!prod) return 0;
  const parsed = Number(prod.price ?? prod.salePrice ?? prod.sellingPrice ?? prod.purchasePrice ?? 0);
  return isNaN(parsed) ? 0 : Math.max(0, parsed);
}

export function getRealProductSku(prod: any): string {
  if (!prod) return '';
  return String(prod.sku || prod.itemId || prod.barcode || prod.id || '').trim();
}

/**
 * Strictly matches spoken product query / SKU / AI IDs against the ACTUAL existing inventory array.
 * NEVER fabricates products or stock counts.
 */
export function matchInventoryProducts(
  realProducts: any[],
  productQuery: string,
  skuQuery: string,
  aiMatchedIds: string[] = []
): InventoryMatchResult {
  const safeList = Array.isArray(realProducts) ? realProducts.filter(Boolean) : [];
  if (safeList.length === 0) {
    return { matches: [], isAmbiguous: false, exactMatch: null };
  }

  const cleanProdQ = normalizeTokenText(productQuery);
  const cleanSkuQ = normalizeTokenText(skuQuery);
  const aiRankMap = new Map<string, number>();
  (aiMatchedIds || []).forEach((id, idx) => {
    aiRankMap.set(String(id), idx);
  });

  if (!cleanProdQ && !cleanSkuQ && aiRankMap.size === 0) {
    return { matches: [], isAmbiguous: false, exactMatch: null };
  }

  const queryTokens = cleanProdQ.split(' ').filter((w) => w.length >= 2);
  const scored: RealInventoryMatch[] = [];

  for (const prod of safeList) {
    const id = String(prod.id || '').trim();
    const name = String(prod.name || prod.model || '').trim();
    const sku = getRealProductSku(prod);
    const brand = String(prod.brand || '').trim();
    const category = String(prod.category || 'Sales').trim();
    const price = getRealProductPrice(prod);
    const stock = getRealProductStock(prod);

    const normName = normalizeTokenText(name);
    const normSku = normalizeTokenText(sku);
    const normBrand = normalizeTokenText(brand);
    const normBarcode = normalizeTokenText(prod.barcode || '');
    const combined = `${normName} ${normBrand} ${normSku} ${normBarcode} ${normalizeTokenText(category)}`;

    let score = 0;
    const reasons: string[] = [];

    // 1. Exact SKU / Item ID / Barcode match
    if (cleanSkuQ) {
      if (normSku === cleanSkuQ || normBarcode === cleanSkuQ || normalizeTokenText(id) === cleanSkuQ) {
        score += 120;
        reasons.push('Exact SKU match');
      } else if (normSku.includes(cleanSkuQ) || normBarcode.includes(cleanSkuQ)) {
        score += 75;
        reasons.push('Partial SKU match');
      }
    }

    // 2. AI verified catalog ID match
    if (aiRankMap.has(id)) {
      const rank = aiRankMap.get(id) ?? 0;
      score += Math.max(45, 85 - rank * 12);
      reasons.push('AI inventory match');
    }

    // 3. Exact or substring product name match
    if (cleanProdQ) {
      if (normName === cleanProdQ) {
        score += 110;
        reasons.push('Exact name match');
      } else if (normName.includes(cleanProdQ) || cleanProdQ.includes(normName)) {
        score += 65;
        reasons.push('Name match');
      }

      // Token-based matching with shop accessory synonyms
      if (queryTokens.length > 0) {
        let matchedTokenCount = 0;
        for (const tok of queryTokens) {
          if (combined.includes(tok)) {
            matchedTokenCount += 1;
          } else {
            const syns = ACCESSORY_SYNONYMS[tok] || [];
            if (syns.some((s) => combined.includes(s))) {
              matchedTokenCount += 0.75;
            }
          }
        }
        const coverage = matchedTokenCount / queryTokens.length;
        if (coverage > 0) {
          score += Math.round(coverage * 60);
          if (coverage >= 0.85 && !reasons.includes('Name match')) {
            reasons.push('Keyword match');
          }
        }
      }
    }

    if (score >= 30) {
      // Slight preference for in-stock items during ranking without hiding out-of-stock real items
      const stockBonus = stock > 0 ? 5 : -10;
      scored.push({
        id,
        name: name || 'Unnamed Item',
        sku,
        brand,
        category,
        price,
        stock,
        rawProduct: prod,
        score: score + stockBonus,
        matchReason: reasons[0] || 'Catalog match',
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.stock - a.stock);
  const topMatches = scored.slice(0, 6);

  if (topMatches.length === 0) {
    return { matches: [], isAmbiguous: false, exactMatch: null };
  }

  if (topMatches.length === 1) {
    return {
      matches: topMatches,
      isAmbiguous: false,
      exactMatch: topMatches[0],
    };
  }

  // If the 2nd match is within 25 points of the 1st match (or AI returned multiple IDs), ask user to select!
  const scoreGap = topMatches[0].score - topMatches[1].score;
  const isAmbiguous = scoreGap < 28 || aiMatchedIds.length > 1;

  return {
    matches: topMatches,
    isAmbiguous,
    exactMatch: isAmbiguous ? null : topMatches[0],
  };
}

const BRAND_ALIAS_MAP: Record<string, string> = {
  apple: 'iPhone',
  iphone: 'iPhone',
  'i phone': 'iPhone',
  samsung: 'Samsung',
  galaxy: 'Samsung',
  oppo: 'Oppo',
  realme: 'Realme',
  vivo: 'Vivo',
  iqoo: 'iQOO',
  xiaomi: 'Xiaomi',
  mi: 'Xiaomi',
  redmi: 'Redmi',
  poco: 'Poco',
  oneplus: 'OnePlus',
  'one plus': 'OnePlus',
  moto: 'Moto',
  motorola: 'Moto',
  nothing: 'Nothing',
  tecno: 'Tecno',
  lava: 'Lava',
  itel: 'Itel',
  infinix: 'Infinix',
  pixel: 'Google Pixel',
  google: 'Google Pixel',
  'google pixel': 'Google Pixel',
  honor: 'Honor',
  asus: 'Asus',
  nokia: 'Nokia',
};

/**
 * Matches spoken Brand and Model cleanly against NewServiceMobilePage's available brands & popular models.
 */
export function matchServiceBrandAndModel(
  spokenBrand: string,
  spokenModel: string,
  availableBrands: string[],
  popularModels: Record<string, string[]>
): { matchedBrand: string; matchedModel: string; brandWasMatched: boolean; modelWasMatched: boolean } {
  const rawBrand = String(spokenBrand || '').trim();
  const rawModel = String(spokenModel || '').trim();

  let matchedBrand = '';
  let brandWasMatched = false;

  const tryFindBrand = (candidate: string): string | null => {
    const lower = candidate.toLowerCase().trim();
    if (!lower) return null;
    if (BRAND_ALIAS_MAP[lower]) {
      const target = BRAND_ALIAS_MAP[lower];
      const exactInList = availableBrands.find((b) => b.toLowerCase() === target.toLowerCase());
      if (exactInList) return exactInList;
    }
    const exact = availableBrands.find((b) => b.toLowerCase() === lower);
    if (exact) return exact;
    const partial = availableBrands.find(
      (b) => b.toLowerCase() !== 'other' && (lower.includes(b.toLowerCase()) || b.toLowerCase().includes(lower))
    );
    return partial || null;
  };

  if (rawBrand) {
    const found = tryFindBrand(rawBrand);
    if (found) {
      matchedBrand = found;
      brandWasMatched = true;
    } else {
      matchedBrand = rawBrand;
    }
  }

  // Infer brand from model if brand wasn't explicitly extracted (e.g., "iPhone 15" or "Galaxy A55")
  if (!matchedBrand && rawModel) {
    const lowerModel = rawModel.toLowerCase();
    for (const [alias, canonical] of Object.entries(BRAND_ALIAS_MAP)) {
      if (lowerModel.startsWith(alias) || lowerModel.includes(` ${alias}`)) {
        const found = tryFindBrand(canonical);
        if (found) {
          matchedBrand = found;
          brandWasMatched = true;
          break;
        }
      }
    }
  }

  // Match model against popularModels[matchedBrand] if available
  let matchedModel = rawModel;
  let modelWasMatched = false;
  if (matchedBrand && rawModel) {
    const brandModels = popularModels[matchedBrand] || [];
    const normSpoken = normalizeTokenText(rawModel);
    const exactModel = brandModels.find((m) => normalizeTokenText(m) === normSpoken);
    if (exactModel) {
      matchedModel = exactModel;
      modelWasMatched = true;
    } else {
      const spokenTokens = normSpoken.split(' ').filter(Boolean);
      let bestCandidate: string | null = null;
      let bestScore = 0;

      for (const candidate of brandModels) {
        const normCand = normalizeTokenText(candidate);
        if (normCand.includes(normSpoken) || normSpoken.includes(normCand)) {
          const score = 80 - Math.abs(normCand.length - normSpoken.length);
          if (score > bestScore) {
            bestScore = score;
            bestCandidate = candidate;
          }
        } else {
          const candTokens = normCand.split(' ').filter(Boolean);
          const overlap = spokenTokens.filter((t) => candTokens.includes(t)).length;
          if (overlap >= 2 && overlap / Math.max(spokenTokens.length, 1) >= 0.7) {
            const score = overlap * 25;
            if (score > bestScore) {
              bestScore = score;
              bestCandidate = candidate;
            }
          }
        }
      }

      if (bestCandidate && bestScore >= 50) {
        matchedModel = bestCandidate;
        modelWasMatched = true;
      }
    }
  }

  return { matchedBrand, matchedModel, brandWasMatched, modelWasMatched };
}

export async function parseVoiceEntryRequest<T>(payload: {
  mode: 'sale' | 'service';
  transcript?: string;
  audioBase64?: string;
  audioMimeType?: string;
  languageHint?: VoiceLanguageHint;
  catalogSummary?: Array<{
    id: string;
    name: string;
    sku: string;
    brand: string;
    category: string;
    price: number;
    stock: number;
  }>;
  availableBrands?: string[];
  availableModelsByBrand?: Record<string, string[]>;
  commonProblems?: string[];
  isCommandOnly?: boolean;
}): Promise<VoiceParseApiResponse<T>> {
  const sendOnce = async (bodyPayload: typeof payload, timeoutMs: number): Promise<Response> => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      return await fetch('/api/voice/parse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'same-origin',
        body: JSON.stringify(bodyPayload),
        signal: controller?.signal,
      });
    } finally {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    }
  };

  let res: Response;
  try {
    res = await sendOnce(payload, 26000);
  } catch (firstErr: any) {
    // Transient network / proxy timeout retry:
    // If audio payload failed to upload/process AND we have a live transcript, retry lightweight text-only first
    const hasTranscript = Boolean(payload.transcript && payload.transcript.trim().length > 1);
    const retryPayload =
      payload.audioBase64 && hasTranscript
        ? { ...payload, audioBase64: undefined, audioMimeType: undefined }
        : payload;
    try {
      await new Promise((r) => setTimeout(r, 450));
      res = await sendOnce(retryPayload, 26000);
    } catch (retryErr: any) {
      const isTimeout =
        retryErr?.name === 'AbortError' || firstErr?.name === 'AbortError';
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        transcript: payload.transcript,
        error: isTimeout
          ? 'Voice AI request timed out. Please tap Retry and speak briefly.'
          : 'Backend connection failed while sending voice data. Please check your connection and tap Retry.',
      };
    }
  }

  try {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        code: 'SERVER_UNREACHABLE',
        error: `Backend connection failed (HTTP ${res.status}, non-JSON response). Please ensure the server is running.`,
      };
    }

    let json: VoiceParseApiResponse<T>;
    try {
      json = (await res.json()) as VoiceParseApiResponse<T>;
    } catch {
      return {
        ok: false,
        code: 'INVALID_JSON',
        error: `Backend returned invalid JSON (HTTP ${res.status}). Please try again.`,
      };
    }

    if (!res.ok || !json.ok) {
      return {
        ok: false,
        code: json.code || (res.status >= 500 ? 'GEMINI_API_ERROR' : 'API_ERROR'),
        transcript: json.transcript,
        error: json.error || `Voice extraction failed (HTTP ${res.status}). Please try again.`,
      };
    }

    return json;
  } catch {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      transcript: payload.transcript,
      error: 'Backend connection was interrupted while reading the response. Please tap Retry.',
    };
  }
}
