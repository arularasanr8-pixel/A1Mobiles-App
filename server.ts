import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

class VoiceJsonParseError extends Error {
  code = 'INVALID_JSON';
  constructor(message: string) {
    super(message);
    this.name = 'VoiceJsonParseError';
  }
}

function safeParseJson<T = any>(raw: string): T {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!cleaned) {
    throw new VoiceJsonParseError('Gemini returned an empty JSON response.');
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Fallback: extract outermost JSON object if wrapped in extra text
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      const candidate = cleaned.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(candidate) as T;
      } catch (innerErr: any) {
        throw new VoiceJsonParseError(
          `Invalid JSON returned by Gemini: ${String(innerErr?.message || 'parse error')}`
        );
      }
    }
    throw new VoiceJsonParseError('Gemini response did not contain a valid JSON object.');
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status || err?.code || 0);
      const msg = String(err?.message || '').toLowerCase();
      const isRetryable =
        status === 429 ||
        status === 500 ||
        status === 502 ||
        status === 503 ||
        status === 504 ||
        msg.includes('unavailable') ||
        msg.includes('overloaded') ||
        msg.includes('fetch failed') ||
        msg.includes('econnreset') ||
        msg.includes('timeout') ||
        err instanceof VoiceJsonParseError ||
        err instanceof SyntaxError;
      if (!isRetryable || attempt >= maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
  throw lastError;
}

/**
 * Calls Gemini multimodal structured extraction using fast gemini-3.1-flash-lite (ThinkingLevel.MINIMAL)
 * as primary with tight per-attempt timeouts so responses always complete well before the 30s proxy cutoff,
 * with automatic failover to gemini-4-hydrogen (ThinkingLevel.LOW).
 */
async function generateStructuredVoiceJson(
  ai: GoogleGenAI,
  params: {
    contents: any;
    systemInstruction: string;
    responseSchema: any;
  }
): Promise<{ parsed: any; modelUsed: string }> {
  const attempts: Array<{
    model: string;
    thinkingLevel: ThinkingLevel;
    timeoutMs: number;
    maxRetries: number;
  }> = [
    {
      model: 'gemini-3.1-flash-lite',
      thinkingLevel: ThinkingLevel.MINIMAL,
      timeoutMs: 11000,
      maxRetries: 2,
    },
    {
      model: 'gemini-4-hydrogen',
      thinkingLevel: ThinkingLevel.LOW,
      timeoutMs: 10000,
      maxRetries: 1,
    },
  ];

  let lastError: any = null;

  for (const target of attempts) {
    try {
      const parsed = await withRetry(async () => {
        const config: any = {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
          thinkingConfig: { thinkingLevel: target.thinkingLevel },
        };
        const resp = await Promise.race([
          ai.models.generateContent({
            model: target.model,
            contents: params.contents,
            config,
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Request timeout on ${target.model}`)), target.timeoutMs)
          ),
        ]);
        return safeParseJson<any>(String(resp.text || ''));
      }, target.maxRetries);

      return { parsed, modelUsed: target.model };
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status || err?.code || 0);
      console.warn(
        `[VoiceAPI] Model ${target.model} failed (status=${status || 'n/a'}): ${String(
          err?.message || err
        ).slice(0, 220)}`
      );
      if (status === 401 || status === 403) {
        throw err;
      }
    }
  }

  throw lastError;
}

function classifyGeminiError(err: any): { status: number; code: string; message: string } {
  const rawMsg = String(err?.message || err || 'Unknown AI error');
  const status = Number(err?.status || err?.code || 500);

  if (err instanceof VoiceJsonParseError || err?.code === 'INVALID_JSON') {
    return {
      status: 502,
      code: 'INVALID_JSON',
      message: 'AI returned an invalid JSON format while extracting details. Please retry.',
    };
  }
  if (rawMsg.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 500,
      code: 'API_KEY_MISSING',
      message: 'Gemini API key is missing on the server. Please check Settings > Secrets.',
    };
  }
  if (
    status === 401 ||
    status === 403 ||
    rawMsg.includes('PERMISSION_DENIED') ||
    rawMsg.includes('API_KEY_INVALID')
  ) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message: 'Gemini API key is invalid or unauthorized. Please verify your key in Settings > Secrets.',
    };
  }
  if (status === 404 || rawMsg.includes('NOT_FOUND')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'Requested Gemini model was not found or is unavailable for this API key.',
    };
  }
  if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Gemini API rate limit reached. Please wait a few seconds and try again.',
    };
  }
  if (status === 400 || rawMsg.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      code: 'SPEECH_RECOGNITION_FAILED',
      message: 'Audio format or voice payload could not be read by Gemini. Please speak again clearly.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    code: 'GEMINI_API_ERROR',
    message: `Gemini API failed (${status || 'error'}): ${rawMsg.slice(0, 160)}`,
  };
}

interface CatalogSummaryItem {
  id: string;
  name: string;
  sku?: string;
  brand?: string;
  model?: string;
  category?: string;
  price?: number;
  stock?: number;
}

const VOICE_COMMAND_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    action: {
      type: Type.STRING,
      description:
        'Only set when user explicitly speaks a command. Allowed values: "none", "repeat", "start_again", "retry", "stop_recording", "cancel", "change_customer_name", "change_mobile", "change_product", "change_quantity", "change_price", "change_problem", "change_advance". Default "none". Never misclassify normal customer data as a command.',
    },
    targetValue: {
      type: Type.STRING,
      description:
        'New value if action is a change_* command (e.g., new name, mobile, quantity, price, problem, advance). Empty string otherwise.',
    },
  },
};

const SALE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    cleanedTranscript: {
      type: Type.STRING,
      description:
        'Accurate readable transcript of what the staff member actually spoke (in Tamil, English, or Tanglish). Empty string if audio was silent or pure noise.',
    },
    isUnclearOrNoise: {
      type: Type.BOOLEAN,
      description:
        'True ONLY if the input is completely silent, pure background noise, or contains zero usable sale details and no voice command.',
    },
    voiceCommand: VOICE_COMMAND_SCHEMA,
    customerName: {
      type: Type.STRING,
      description:
        'Customer name in clean English title case (transliterated if spoken in Tamil, e.g. அருள் -> Arul). Empty string if not mentioned.',
    },
    customerMobile: {
      type: Type.STRING,
      description:
        'Mobile number digits only (preserve spoken digits accurately even if incomplete). Empty string if not mentioned.',
    },
    items: {
      type: Type.ARRAY,
      description:
        'Separate entry for EACH product mentioned in the recording. Empty array if no product mentioned.',
      items: {
        type: Type.OBJECT,
        properties: {
          productName: {
            type: Type.STRING,
            description:
              'Spoken product name/description normalized in clean English (e.g. "Samsung A15", "Tempered Glass").',
          },
          sku: {
            type: Type.STRING,
            description: 'Spoken SKU / Item ID if mentioned, else empty string.',
          },
          brand: {
            type: Type.STRING,
            description: 'Product brand if mentioned or obvious (e.g. Samsung, Apple), else empty string.',
          },
          model: {
            type: Type.STRING,
            description: 'Product model if mentioned (e.g. A15, iPhone 15), else empty string.',
          },
          matchedInventoryIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Exact item id strings ONLY from the provided Real Inventory Catalog that match this product/SKU/brand/model, ranked best first. Empty array if none match. NEVER invent IDs.',
          },
          quantity: {
            type: Type.INTEGER,
            description:
              'Quantity requested for this item (positive integer, default 1 if item is mentioned without quantity).',
          },
          salePrice: {
            type: Type.NUMBER,
            description:
              'Explicitly spoken UNIT sale price in INR for this item. Use 0 if price was NOT spoken (never invent prices).',
          },
          itemDiscount: {
            type: Type.NUMBER,
            description: 'Per-item discount in INR if specified for this item specifically, else 0.',
          },
        },
        required: ['productName'],
      },
    },
    discount: {
      type: Type.NUMBER,
      description: 'Overall bill discount amount in INR if spoken (e.g. 200, 500). Use 0 if not mentioned.',
    },
    paymentMode: {
      type: Type.STRING,
      description: 'Strictly one of: "Cash", "UPI", "Card", "Credit", or "" if missing or unclear.',
    },
    upiSubMode: {
      type: Type.STRING,
      description:
        'If paymentMode is "UPI": "GPAY" if Google Pay/GPay spoken, "QR" if QR/PhonePe/Paytm/UPI spoken, else "".',
    },
    exchangeDetails: {
      type: Type.STRING,
      description:
        'Old phone exchange details if mentioned (e.g. "Exchange Redmi Note 10 for ₹4000"), else empty string.',
    },
    remarks: {
      type: Type.STRING,
      description: 'Any extra note or payment reference mentioned, else empty string.',
    },
    confidenceNote: {
      type: Type.STRING,
      description: 'Brief note if any part of speech was unclear/ambiguous, else empty string.',
    },
  },
  required: ['cleanedTranscript', 'isUnclearOrNoise'],
};

const SERVICE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    cleanedTranscript: {
      type: Type.STRING,
      description:
        'Accurate readable transcript of what the staff member actually spoke (in Tamil, English, or Tanglish). Empty string if audio was silent or pure noise.',
    },
    isUnclearOrNoise: {
      type: Type.BOOLEAN,
      description:
        'True ONLY if the input is completely silent, pure background noise, or contains zero usable service details and no voice command.',
    },
    voiceCommand: VOICE_COMMAND_SCHEMA,
    customerName: {
      type: Type.STRING,
      description:
        'Customer name in clean English title case (transliterated if spoken in Tamil). Empty string if not mentioned.',
    },
    customerMobile: {
      type: Type.STRING,
      description:
        'Mobile number digits only (preserve spoken digits accurately even if incomplete). Empty string if not mentioned.',
    },
    brand: {
      type: Type.STRING,
      description:
        'Mobile brand matched EXACTLY to one of the provided availableBrands whenever possible. Empty string if not mentioned.',
    },
    model: {
      type: Type.STRING,
      description:
        'Mobile model matched against availableModelsByBrand when matching, or exact spoken model. Empty string if not mentioned.',
    },
    isModelUnclear: {
      type: Type.BOOLEAN,
      description:
        'True if a phone/brand was mentioned but the model name was vague, ambiguous, or missing.',
    },
    problem: {
      type: Type.STRING,
      description:
        'FULL problem / complaint preserving all spoken technical details without dropping or overly shortening them. Empty string if not mentioned.',
    },
    estimatedCost: {
      type: Type.NUMBER,
      description:
        'Estimated repair cost in INR ONLY if explicitly spoken. Use 0 if not mentioned (NEVER invent an estimate).',
    },
    advanceAmount: {
      type: Type.NUMBER,
      description: 'Advance amount paid in INR if explicitly spoken. Use 0 if not mentioned.',
    },
    remarks: {
      type: Type.STRING,
      description:
        'Extra remarks (passcode, accessories, urgent delivery, SIM tray, etc.) if mentioned, else empty string.',
    },
    confidenceNote: {
      type: Type.STRING,
      description: 'Brief note if anything was unclear/uncertain, else empty string.',
    },
  },
  required: ['cleanedTranscript', 'isUnclearOrNoise'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'a1-mobiles-erp' });
  });

  /**
   * POST /api/voice/parse
   * Single-pass multimodal Quick Voice Entry backend:
   * - Sends recorded audio inlineData (when present) + live transcript hint directly to Gemini
   *   (primary: gemini-4-hydrogen, automatic failover: gemini-3.1-flash-lite).
   * - Transcribes Tamil (ta-IN), English (en-IN), and Tanglish AND extracts strict structured JSON in ONE call.
   */
  app.post('/api/voice/parse', async (req, res) => {
    const reqId = `v_${Date.now().toString(36)}`;
    try {
      const {
        mode,
        isCommandOnly = false,
        transcript: rawTranscript = '',
        audioBase64 = '',
        audioMimeType = 'audio/webm',
        languageHint = 'mixed',
        catalogSummary = [],
        availableBrands = [],
        availableModelsByBrand = {},
        commonProblems = [],
      } = req.body || {};

      if (mode !== 'sale' && mode !== 'service') {
        return res.status(400).json({
          ok: false,
          success: false,
          code: 'INVALID_MODE',
          error: 'Invalid voice entry mode. Expected "sale" or "service".',
        });
      }

      const trimmedInputTranscript = String(rawTranscript || '').trim();
      const hasAudio = typeof audioBase64 === 'string' && audioBase64.length > 200;
      const cleanMime = String(audioMimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';

      console.info(
        `[VoiceAPI ${reqId}] Incoming request mode=${mode} lang=${languageHint} hasAudio=${hasAudio} mime=${cleanMime} audioChars=${audioBase64?.length || 0} liveTranscript="${trimmedInputTranscript.slice(0, 140)}"`
      );

      if (!hasAudio && !trimmedInputTranscript) {
        return res.status(400).json({
          ok: false,
          success: false,
          code: 'EMPTY_SPEECH',
          error: 'Empty transcript and no audio captured. Please tap the microphone and speak clearly.',
        });
      }

      const ai = getGeminiClient();

      // Build multimodal contents: pass recorded audio directly alongside text instructions & live caption hint
      const buildMultimodalContents = (promptText: string) => {
        if (hasAudio) {
          return {
            parts: [
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: audioBase64,
                },
              },
              { text: promptText },
            ],
          };
        }
        return promptText;
      };

      if (mode === 'sale') {
        const safeCatalog: CatalogSummaryItem[] = Array.isArray(catalogSummary)
          ? catalogSummary.slice(0, 300).map((p: any) => ({
              id: String(p.id || ''),
              name: String(p.name || p.model || ''),
              sku: String(p.sku || p.itemId || ''),
              brand: String(p.brand || ''),
              model: String(p.model || ''),
              category: String(p.category || ''),
              price: Number(p.price ?? p.salePrice ?? 0),
              stock: Number(p.stock ?? p.quantity ?? p.availableQuantity ?? 0),
            }))
          : [];

        const systemInstruction = `You are the A1 MOBILES Quick AI Voice Entry parser for Sales Entry in Tamil Nadu, India.
You fluently understand natural Tamil (தமிழ்), Indian English, and Tamil-English mixed speech (Tanglish).
The staff member speaks ALL available details in ONE natural recording (no fixed format required).

RULES:
1. TRANSCRIPTION: If audio is attached, first listen carefully to the audio and put the exact spoken words into "cleanedTranscript". If audio is silent or pure background noise with no intelligible speech AND no usable live transcript hint, set cleanedTranscript="" and isUnclearOrNoise=true.
2. TAMIL & TANGLISH NUMBERS: Convert spoken Tamil/English numbers accurately (ஒரு/ஒன்னு/onnu=1, ரெண்டு/இரண்டு/rendu=2, மூணு/moonu=3, நாலு/naalu=4, அஞ்சு/anju=5, நூறு=100, இருநூறு=200, ஐநூறு=500, ஆயிரம்=1000, பதினாலாயிரத்தி ஐநூறு=14500).
3. MULTIPLE PRODUCTS: If multiple products are mentioned (e.g. "Samsung A15 one piece 14500, tempered glass two pieces 100 each"), create a SEPARATE entry in the "items" array for EACH product!
   - When speaker says "two pieces 100 each", set quantity=2 and salePrice=100 (UNIT price).
4. REAL INVENTORY MATCHING ONLY:
   - For each item, match against the provided Real Inventory Catalog using name, brand, model, and SKU.
   - Put ONLY exact real "id" strings from the catalog into "matchedInventoryIds" (best first).
   - If multiple real products plausibly match, include all plausible real IDs so the user can manually choose.
   - NEVER invent Item IDs, NEVER invent product prices (leave salePrice=0 if not spoken), NEVER invent stock.
5. OPTIONAL FIELDS: Do NOT fail or mark unclear if some fields (like customer name, mobile, discount, or payment mode) are missing. Extract whatever IS present and leave missing fields empty/0.
6. PAYMENT MODE:
   - "Cash" / "கேஷ்" / "ரொக்கம்" -> paymentMode: "Cash"
   - "GPay" / "Google Pay" / "ஜிபே" -> paymentMode: "UPI", upiSubMode: "GPAY"
   - "UPI" / "QR" / "PhonePe" / "Paytm" / "யூபிஐ" / "ஸ்கேன்" -> paymentMode: "UPI", upiSubMode: "QR"
   - "Card" / "கார்டு" / "swipe" -> paymentMode: "Card"
   - "Credit" / "கடன்" / "baaki" / "பாக்கி" / "udhar" -> paymentMode: "Credit"
   - If payment mode is NOT mentioned or unclear, set paymentMode: "" (empty string — leave unselected).
7. EXCHANGE DETAILS: If customer old phone exchange is mentioned, extract cleanly into exchangeDetails.
8. SMART VOICE COMMANDS:
   - ${isCommandOnly ? 'The user is giving a voice command or field correction.' : 'Only set voiceCommand.action != "none" if the ENTIRE utterance is clearly a control command (Repeat / Start Again / Retry / Stop Recording / Cancel / திரும்ப / நிறுத்து / வேண்டாம்) or an explicit field-change command (Change Customer Name / Change Mobile Number / Change Product / Change Quantity / Change Price). Do NOT misclassify normal customer details as commands.'}
9. CUSTOMER NAME & MOBILE: Transliterate Tamil customer names to clean English title case (e.g., "அருள்" -> "Arul"). Extract mobile digits exactly as spoken without inventing missing digits.`;

        const promptText = `${
          hasAudio
            ? `Listen to the attached audio recording (language hint: ${languageHint}).${
                trimmedInputTranscript
                  ? `\nBrowser live speech caption hint (may be partial): "${trimmedInputTranscript}"`
                  : ''
              }`
            : `Spoken transcript (language hint: ${languageHint}):\n"""\n${trimmedInputTranscript}\n"""`
        }

Real Inventory Catalog (${safeCatalog.length} items):
${JSON.stringify(safeCatalog)}

Extract structured sales JSON strictly following the schema.`;

        const { parsed, modelUsed } = await generateStructuredVoiceJson(ai, {
          contents: buildMultimodalContents(promptText),
          systemInstruction,
          responseSchema: SALE_RESPONSE_SCHEMA,
        });

        const resolvedTranscript = String(parsed.cleanedTranscript || trimmedInputTranscript || '').trim();
        const cmdAction = String(parsed?.voiceCommand?.action || 'none').trim();
        const hasCommand = cmdAction && cmdAction !== 'none';

        console.info(
          `[VoiceAPI ${reqId}] Sale parsed via ${modelUsed} transcript="${resolvedTranscript.slice(0, 140)}" items=${Array.isArray(parsed.items) ? parsed.items.length : 0} cmd=${cmdAction}`
        );

        const validIds = new Set(safeCatalog.map((c) => c.id));
        const normalizedItems = Array.isArray(parsed.items)
          ? parsed.items
              .filter(
                (it: any) =>
                  it &&
                  (it.productName ||
                    it.sku ||
                    it.model ||
                    (Array.isArray(it.matchedInventoryIds) && it.matchedInventoryIds.length > 0))
              )
              .map((it: any) => ({
                productName: String(it.productName || '').trim(),
                sku: String(it.sku || '').trim(),
                brand: String(it.brand || '').trim(),
                model: String(it.model || '').trim(),
                matchedInventoryIds: Array.isArray(it.matchedInventoryIds)
                  ? it.matchedInventoryIds.map(String).filter((id: string) => validIds.has(id))
                  : [],
                quantity: Number(it.quantity) > 0 ? Math.floor(Number(it.quantity)) : 1,
                salePrice: Number(it.salePrice ?? it.price) > 0 ? Number(it.salePrice ?? it.price) : 0,
                itemDiscount: Number(it.itemDiscount ?? it.discount) > 0 ? Number(it.itemDiscount ?? it.discount) : 0,
              }))
          : [];

        const customerName = String(parsed.customerName || '').trim();
        const customerMobile = String(parsed.customerMobile || '').replace(/\D/g, '');
        const paymentMode = ['Cash', 'UPI', 'Card', 'Credit'].includes(parsed.paymentMode)
          ? parsed.paymentMode
          : '';
        const upiSubMode = ['GPAY', 'QR'].includes(parsed.upiSubMode) ? parsed.upiSubMode : '';
        const exchangeDetails = String(parsed.exchangeDetails || '').trim();
        const remarks = String(parsed.remarks || '').trim();

        const hasAnySaleData = Boolean(
          customerName ||
            customerMobile ||
            normalizedItems.length > 0 ||
            paymentMode ||
            exchangeDetails ||
            remarks
        );

        if (!resolvedTranscript && !hasAnySaleData && !hasCommand) {
          return res.status(422).json({
            ok: false,
            success: false,
            code: 'EMPTY_SPEECH',
            transcript: '',
            error: 'No speech was heard in the recording (silence or background noise only). Please speak closer to the mic.',
          });
        }

        if ((parsed.isUnclearOrNoise || !hasAnySaleData) && !hasCommand) {
          return res.status(422).json({
            ok: false,
            success: false,
            code: 'MISSING_SALE_DETAILS',
            transcript: resolvedTranscript,
            error:
              parsed.confidenceNote ||
              'Speech was captured, but no customer, product, price, or payment details were found. Please mention at least a customer or product.',
          });
        }

        return res.json({
          ok: true,
          success: true,
          mode: 'sale',
          modelUsed,
          transcript: resolvedTranscript,
          data: {
            voiceCommand: {
              action: hasCommand ? cmdAction : 'none',
              targetValue: String(parsed?.voiceCommand?.targetValue || '').trim(),
            },
            customerName,
            customerMobile,
            items: normalizedItems,
            discount: Number(parsed.discount) > 0 ? Number(parsed.discount) : 0,
            paymentMode,
            upiSubMode,
            exchangeDetails,
            remarks,
            confidenceNote: String(parsed.confidenceNote || '').trim(),
          },
        });
      } else {
        // SERVICE ENTRY MODE
        const brandsList = Array.isArray(availableBrands) ? availableBrands : [];
        const modelsMap =
          availableModelsByBrand && typeof availableModelsByBrand === 'object' ? availableModelsByBrand : {};
        const problemsList = Array.isArray(commonProblems) ? commonProblems : [];

        const systemInstruction = `You are the A1 MOBILES Quick AI Voice Entry parser for Mobile Service Intake in Tamil Nadu, India.
You fluently understand natural Tamil (தமிழ்), Indian English, and Tamil-English mixed speech (Tanglish).
The staff member speaks ALL available details in ONE natural recording.

RULES:
1. TRANSCRIPTION: If audio is attached, first listen carefully to the audio and put the exact spoken words into "cleanedTranscript". If audio is silent or pure background noise with no intelligible speech AND no usable live transcript hint, set cleanedTranscript="" and isUnclearOrNoise=true.
2. TAMIL & TANGLISH NUMBERS: Convert spoken Tamil/English amounts accurately (ஐநூறு=500, ஆயிரம்=1000, இரண்டாயிரத்தி ஐநூறு=2500).
3. COMMON MOBILE REPAIR COMPLAINTS: Accurately recognize and preserve:
   - Display broken / டிஸ்பிளே உடைஞ்சுருச்சு / combo
   - Touch not working / டச் வேலை செய்யல
   - Charging problem / சார்ஜ் ஆகல / cc board / cc pin
   - Battery draining / பேட்டரி நிக்கல
   - Network issue / சிக்னல் இல்ல / SIM not detected
   - No power / dead / ஆன் ஆகல
   - Speaker problem / சவுண்ட் கேக்கல / ear speaker
   - Mic not working / மைக் வேலை செய்யல
   - Water damage / தண்ணி விழுந்துருச்சு
   - Software issue / hang / logo stuck
   - Camera not working / கேமரா வேலை செய்யல
   - Motherboard issue / IC problem / board dead
4. PRESERVE FULL COMPLAINT: Keep the FULL customer problem & technical details in the "problem" field. Do NOT shorten or drop important technical details!
5. BRAND & MODEL MATCHING:
   - Match "brand" strictly to one of the provided Available Brands whenever possible (e.g., Apple -> iPhone, Motorola -> Moto).
   - Match "model" against Available Popular Models for that brand when matching, or keep exact clean spoken model (e.g., "Galaxy A15 5G" or "A15").
   - Set isModelUnclear=true ONLY if a brand/phone was mentioned but the model is vague, incomplete, or uncertain.
6. OPTIONAL FIELDS & COSTS:
   - Do NOT fail if optional fields are omitted.
   - NEVER invent estimatedCost! If estimated cost is not mentioned, set estimatedCost=0.
   - Extract advanceAmount only if mentioned, else 0.
7. NEVER auto-assign technician or change service status.
8. SMART VOICE COMMANDS:
   - ${isCommandOnly ? 'The user is giving a voice command or field correction.' : 'Only set voiceCommand.action != "none" if the ENTIRE utterance is clearly a control command (Repeat / Start Again / Retry / Stop Recording / Cancel / திரும்ப / நிறுத்து / வேண்டாம்) or an explicit field-change command (Change Customer Name / Change Mobile Number / Change Problem / Change Advance Amount). Do NOT misclassify normal customer/complaint details as commands.'}
9. CUSTOMER NAME & MOBILE: Transliterate Tamil customer names to clean English title case. Extract mobile digits exactly as spoken without inventing missing digits.`;

        const promptText = `${
          hasAudio
            ? `Listen to the attached audio recording (language hint: ${languageHint}).${
                trimmedInputTranscript
                  ? `\nBrowser live speech caption hint (may be partial): "${trimmedInputTranscript}"`
                  : ''
              }`
            : `Spoken transcript (language hint: ${languageHint}):\n"""\n${trimmedInputTranscript}\n"""`
        }

Available Brands: ${JSON.stringify(brandsList)}
Available Popular Models by Brand: ${JSON.stringify(modelsMap)}
Common Shop Problem Keywords: ${JSON.stringify(problemsList)}

Extract structured service JSON strictly following the schema.`;

        const { parsed, modelUsed } = await generateStructuredVoiceJson(ai, {
          contents: buildMultimodalContents(promptText),
          systemInstruction,
          responseSchema: SERVICE_RESPONSE_SCHEMA,
        });

        const resolvedTranscript = String(parsed.cleanedTranscript || trimmedInputTranscript || '').trim();
        const cmdAction = String(parsed?.voiceCommand?.action || 'none').trim();
        const hasCommand = cmdAction && cmdAction !== 'none';

        console.info(
          `[VoiceAPI ${reqId}] Service parsed via ${modelUsed} transcript="${resolvedTranscript.slice(0, 140)}" brand=${parsed.brand || ''} cmd=${cmdAction}`
        );

        const customerName = String(parsed.customerName || '').trim();
        const customerMobile = String(parsed.customerMobile || '').replace(/\D/g, '');
        const brand = String(parsed.brand || '').trim();
        const model = String(parsed.model || '').trim();
        const problem = String(parsed.problem || '').trim();
        const estimatedCost = Number(parsed.estimatedCost) > 0 ? Number(parsed.estimatedCost) : 0;
        const advanceAmount = Number(parsed.advanceAmount) > 0 ? Number(parsed.advanceAmount) : 0;
        const remarks = String(parsed.remarks || '').trim();

        const hasAnyServiceData = Boolean(
          customerName || customerMobile || brand || model || problem || estimatedCost || advanceAmount || remarks
        );

        if (!resolvedTranscript && !hasAnyServiceData && !hasCommand) {
          return res.status(422).json({
            ok: false,
            success: false,
            code: 'EMPTY_SPEECH',
            transcript: '',
            error: 'No speech was heard in the recording (silence or background noise only). Please speak closer to the mic.',
          });
        }

        if ((parsed.isUnclearOrNoise || !hasAnyServiceData) && !hasCommand) {
          return res.status(422).json({
            ok: false,
            success: false,
            code: 'MISSING_SERVICE_DETAILS',
            transcript: resolvedTranscript,
            error:
              parsed.confidenceNote ||
              'Speech was captured, but no customer, device, or repair complaint details were found. Please try again.',
          });
        }

        return res.json({
          ok: true,
          success: true,
          mode: 'service',
          modelUsed,
          transcript: resolvedTranscript,
          data: {
            voiceCommand: {
              action: hasCommand ? cmdAction : 'none',
              targetValue: String(parsed?.voiceCommand?.targetValue || '').trim(),
            },
            customerName,
            customerMobile,
            brand,
            model,
            isModelUnclear: Boolean(parsed.isModelUnclear),
            problem,
            estimatedCost,
            advanceAmount,
            remarks,
            confidenceNote: String(parsed.confidenceNote || '').trim(),
          },
        });
      }
    } catch (err: any) {
      console.error(`[VoiceAPI ${reqId}] Error:`, err?.status || err?.code || '', err?.message || err);
      const classified = classifyGeminiError(err);
      return res.status(classified.status).json({
        ok: false,
        success: false,
        code: classified.code,
        error: classified.message,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`A1 Mobiles server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
