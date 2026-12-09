import {
  ExtractedServiceVoiceResponse,
  ParsedServiceVoiceResult,
  VoiceLanguageHint,
  detectPureControlCommand,
  matchExistingCustomers,
  normalizeMobileDigits,
} from './voiceTypes';
import {
  matchServiceBrandAndModel,
  parseVoiceEntryRequest,
} from '../smartVoiceService';

/**
 * ServiceVoiceParser:
 * Parses Tamil / English / Tanglish audio or transcript into a validated Service Entry draft.
 * - Matches existing customers
 * - Matches real Brand & Model options and flags unclear models
 * - Preserves full technical complaint details
 * - Never invents estimated cost
 * - Never auto-assigns technician or changes service status
 */
export async function parseServiceVoiceInput(params: {
  audioBase64?: string;
  audioMimeType?: string;
  transcript?: string;
  languageHint: VoiceLanguageHint;
  existingCustomers: any[];
  availableBrands: string[];
  popularModels: Record<string, string[]>;
  commonProblems: string[];
  isCommandOnly?: boolean;
}): Promise<
  | { ok: true; result: ParsedServiceVoiceResult }
  | { ok: false; code: string; error: string; transcript?: string }
> {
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
          brand: '',
          model: '',
          brandWasMatched: false,
          modelWasMatched: false,
          isModelUnclear: false,
          problem: '',
          estimatedCost: '',
          advanceAmount: '',
          remarks: '',
          confidenceNote: '',
        },
      };
    }
  }

  const resp = await parseVoiceEntryRequest<ExtractedServiceVoiceResponse>({
    mode: 'service',
    audioBase64: params.audioBase64,
    audioMimeType: params.audioMimeType,
    transcript: params.transcript,
    languageHint: params.languageHint,
    availableBrands: params.availableBrands,
    availableModelsByBrand: params.popularModels,
    commonProblems: params.commonProblems,
    isCommandOnly: params.isCommandOnly,
  });

  if (!resp.ok || !resp.data) {
    return {
      ok: false,
      code: resp.code || 'PARSE_ERROR',
      error: resp.error || 'Could not understand the service details. Please try speaking again clearly.',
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

  const { matchedBrand, matchedModel, brandWasMatched, modelWasMatched } =
    matchServiceBrandAndModel(
      data.brand,
      data.model,
      params.availableBrands,
      params.popularModels
    );

  // Flag unclear model if AI marked it unclear OR brand was spoken without a model
  const isModelUnclear = Boolean(
    data.isModelUnclear || (matchedBrand && !matchedModel)
  );

  return {
    ok: true,
    result: {
      transcript: resp.transcript || params.transcript || '',
      voiceCommand: data.voiceCommand || { action: 'none', targetValue: '' },
      customerName: data.customerName || matchedCustomer?.name || '',
      customerMobile: normalizedPhone || matchedCustomer?.phone || '',
      matchedCustomers,
      matchedCustomer,
      brand: matchedBrand,
      model: matchedModel,
      brandWasMatched,
      modelWasMatched,
      isModelUnclear,
      problem: String(data.problem || '').trim(),
      // NEVER invent estimated cost if not spoken
      estimatedCost: Number(data.estimatedCost) > 0 ? String(Number(data.estimatedCost)) : '',
      advanceAmount: Number(data.advanceAmount) > 0 ? String(Number(data.advanceAmount)) : '',
      remarks: String(data.remarks || '').trim(),
      confidenceNote: String(data.confidenceNote || '').trim(),
    },
  };
}
