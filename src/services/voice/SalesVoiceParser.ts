import {
  ExtractedSaleVoiceResponse,
  ParsedSaleVoiceResult,
  RealInventoryMatch,
  SaleVoiceProductDraft,
  VoiceLanguageHint,
  detectPureControlCommand,
  matchExistingCustomers,
  normalizeMobileDigits,
} from './voiceTypes';
import {
  getRealProductPrice,
  getRealProductSku,
  getRealProductStock,
  parseVoiceEntryRequest,
} from '../smartVoiceService';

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

/**
 * Strictly searches the ACTUAL existing inventory array for a single product query.
 * Never creates fake products, fake SKUs, fake prices, or fake stock quantities.
 */
export function matchSingleSaleProduct(
  realProducts: any[],
  query: {
    productName: string;
    sku?: string;
    brand?: string;
    model?: string;
    aiMatchedIds?: string[];
  }
): { candidates: RealInventoryMatch[]; exactMatch: RealInventoryMatch | null; needsManualSelection: boolean } {
  const safeList = Array.isArray(realProducts) ? realProducts.filter(Boolean) : [];
  if (safeList.length === 0) {
    return { candidates: [], exactMatch: null, needsManualSelection: false };
  }

  const combinedQueryText = [query.brand, query.model, query.productName]
    .filter(Boolean)
    .join(' ');
  const cleanProdQ = normalizeTokenText(query.productName || combinedQueryText);
  const cleanCombinedQ = normalizeTokenText(combinedQueryText);
  const cleanSkuQ = normalizeTokenText(query.sku || '');
  const aiRankMap = new Map<string, number>();
  (query.aiMatchedIds || []).forEach((id, idx) => aiRankMap.set(String(id), idx));

  if (!cleanCombinedQ && !cleanSkuQ && aiRankMap.size === 0) {
    return { candidates: [], exactMatch: null, needsManualSelection: false };
  }

  const queryTokens = Array.from(
    new Set(cleanCombinedQ.split(' ').filter((w) => w.length >= 2))
  );

  const scored: RealInventoryMatch[] = [];

  for (const prod of safeList) {
    const id = String(prod.id || '').trim();
    const name = String(prod.name || prod.model || '').trim();
    const sku = getRealProductSku(prod);
    const brand = String(prod.brand || '').trim();
    const model = String(prod.model || '').trim();
    const category = String(prod.category || 'Sales').trim();
    const price = getRealProductPrice(prod);
    const stock = getRealProductStock(prod);

    const normName = normalizeTokenText(name);
    const normSku = normalizeTokenText(sku);
    const normBrand = normalizeTokenText(brand);
    const normModel = normalizeTokenText(model);
    const normBarcode = normalizeTokenText(prod.barcode || '');
    const haystack = `${normName} ${normBrand} ${normModel} ${normSku} ${normBarcode} ${normalizeTokenText(category)}`;

    let score = 0;
    const reasons: string[] = [];

    // 1. Exact SKU / Item ID / Barcode
    if (cleanSkuQ) {
      if (normSku === cleanSkuQ || normBarcode === cleanSkuQ || normalizeTokenText(id) === cleanSkuQ) {
        score += 130;
        reasons.push('Exact SKU match');
      } else if (normSku.includes(cleanSkuQ) || normBarcode.includes(cleanSkuQ)) {
        score += 80;
        reasons.push('Partial SKU match');
      }
    }

    // 2. AI verified real catalog ID
    if (aiRankMap.has(id)) {
      const rank = aiRankMap.get(id) ?? 0;
      score += Math.max(48, 88 - rank * 12);
      reasons.push('AI inventory match');
    }

    // 3. Name / Brand + Model exact or substring
    if (cleanProdQ) {
      if (normName === cleanProdQ || normName === cleanCombinedQ) {
        score += 115;
        reasons.push('Exact name match');
      } else if (normName.includes(cleanProdQ) || cleanProdQ.includes(normName)) {
        score += 68;
        reasons.push('Name match');
      }
    }

    // 4. Token coverage with shop synonyms
    if (queryTokens.length > 0) {
      let matchedTokens = 0;
      for (const tok of queryTokens) {
        if (haystack.includes(tok)) {
          matchedTokens += 1;
        } else {
          const syns = ACCESSORY_SYNONYMS[tok] || [];
          if (syns.some((s) => haystack.includes(s))) {
            matchedTokens += 0.75;
          }
        }
      }
      const coverage = matchedTokens / queryTokens.length;
      if (coverage > 0) {
        score += Math.round(coverage * 62);
        if (coverage >= 0.85 && reasons.length === 0) {
          reasons.push('Keyword match');
        }
      }
    }

    if (score >= 34) {
      const stockTieBreaker = stock > 0 ? 4 : -8;
      scored.push({
        id,
        name: name || 'Unnamed Item',
        sku,
        brand,
        model,
        category,
        price,
        stock,
        rawProduct: prod,
        score: score + stockTieBreaker,
        matchReason: reasons[0] || 'Catalog match',
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.stock - a.stock);
  const topCandidates = scored.slice(0, 6);

  if (topCandidates.length === 0) {
    return { candidates: [], exactMatch: null, needsManualSelection: false };
  }

  if (topCandidates.length === 1) {
    return {
      candidates: topCandidates,
      exactMatch: topCandidates[0],
      needsManualSelection: false,
    };
  }

  const gap = topCandidates[0].score - topCandidates[1].score;
  const needsManualSelection = gap < 26 || (query.aiMatchedIds?.length || 0) > 1;

  return {
    candidates: topCandidates,
    exactMatch: needsManualSelection ? null : topCandidates[0],
    needsManualSelection,
  };
}

/**
 * SalesVoiceParser:
 * Parses Tamil / English / Tanglish audio or transcript into a validated multi-product Sales Entry draft
 * matched strictly against real Firestore inventory and existing customers.
 */
export async function parseSalesVoiceInput(params: {
  audioBase64?: string;
  audioMimeType?: string;
  transcript?: string;
  languageHint: VoiceLanguageHint;
  realProducts: any[];
  existingCustomers: any[];
  isCommandOnly?: boolean;
}): Promise<{ ok: true; result: ParsedSaleVoiceResult } | { ok: false; code: string; error: string; transcript?: string }> {
  // Fast local check for pure control commands when transcript is already known and no audio override needed
  if (!params.audioBase64 && params.transcript) {
    const pureCmd = detectPureControlCommand(params.transcript);
    if (pureCmd) {
      return {
        ok: true,
        result: {
          transcript: params.transcript,
          voiceCommand: pureCmd,
          customerName: '',
          customerMobile: '',
          matchedCustomers: [],
          matchedCustomer: null,
          items: [],
          discount: 0,
          paymentMode: '',
          upiSubMode: '',
          exchangeDetails: '',
          remarks: '',
          confidenceNote: '',
        },
      };
    }
  }

  const safeProducts = Array.isArray(params.realProducts) ? params.realProducts.filter(Boolean) : [];
  const catalogSummary = safeProducts.map((p) => ({
    id: String(p.id || ''),
    name: String(p.name || p.model || ''),
    sku: getRealProductSku(p),
    brand: String(p.brand || ''),
    category: String(p.category || 'Sales'),
    price: getRealProductPrice(p),
    stock: getRealProductStock(p),
  }));

  const resp = await parseVoiceEntryRequest<ExtractedSaleVoiceResponse>({
    mode: 'sale',
    audioBase64: params.audioBase64,
    audioMimeType: params.audioMimeType,
    transcript: params.transcript,
    languageHint: params.languageHint,
    catalogSummary,
    isCommandOnly: params.isCommandOnly,
  });

  if (!resp.ok || !resp.data) {
    return {
      ok: false,
      code: resp.code || 'PARSE_ERROR',
      error: resp.error || 'Could not understand the sales entry. Please try speaking again clearly.',
      transcript: resp.transcript,
    };
  }

  const data = resp.data;
  const normalizedPhone = normalizeMobileDigits(data.customerMobile);
  const { matches: matchedCustomers, bestMatch: matchedCustomer } = matchExistingCustomers(
    params.existingCustomers,
    data.customerName,
    normalizedPhone
  );

  const itemsDraft: SaleVoiceProductDraft[] = (data.items || []).map((rawItem, idx) => {
    const matchRes = matchSingleSaleProduct(safeProducts, {
      productName: rawItem.productName,
      sku: rawItem.sku,
      brand: rawItem.brand,
      model: rawItem.model,
      aiMatchedIds: rawItem.matchedInventoryIds,
    });

    const chosen = matchRes.exactMatch;
    // Use existing inventory master price if spoken price was not mentioned;
    // if a different price was spoken, show spoken price for confirmation without touching master inventory price!
    const unitPrice =
      rawItem.salePrice > 0
        ? rawItem.salePrice
        : chosen
        ? chosen.price
        : 0;

    return {
      draftId: `voice-sale-item-${Date.now()}-${idx}`,
      spokenName: rawItem.productName || [rawItem.brand, rawItem.model].filter(Boolean).join(' ') || rawItem.sku,
      spokenSku: rawItem.sku || '',
      spokenBrand: rawItem.brand || '',
      spokenModel: rawItem.model || '',
      spokenPrice: rawItem.salePrice > 0 ? rawItem.salePrice : 0,
      candidates: matchRes.candidates,
      needsManualSelection: matchRes.needsManualSelection,
      selectedProductId: chosen ? chosen.id : null,
      selectedMatch: chosen,
      quantity: Math.max(1, Number(rawItem.quantity) || 1),
      unitPrice,
      itemDiscount: Math.max(0, Number(rawItem.itemDiscount) || 0),
      showCatalogBrowser: false,
    };
  });

  // If payment mode was missing or unclear, strictly leave it unselected ('')
  const paymentMode = ['Cash', 'UPI', 'Card', 'Credit'].includes(data.paymentMode)
    ? data.paymentMode
    : '';

  return {
    ok: true,
    result: {
      transcript: resp.transcript || params.transcript || '',
      voiceCommand: data.voiceCommand || { action: 'none', targetValue: '' },
      customerName: data.customerName || matchedCustomer?.name || '',
      customerMobile: normalizedPhone || matchedCustomer?.phone || '',
      matchedCustomers,
      matchedCustomer,
      items: itemsDraft,
      discount: Math.max(0, Number(data.discount) || 0),
      paymentMode,
      upiSubMode: paymentMode === 'UPI' ? data.upiSubMode || '' : '',
      exchangeDetails: String(data.exchangeDetails || '').trim(),
      remarks: String(data.remarks || '').trim(),
      confidenceNote: String(data.confidenceNote || '').trim(),
    },
  };
}
