export const MIN_FONT_SCALE = 80;
export const MAX_FONT_SCALE = 130;
export const FONT_SCALE_STEP = 5;
export const DEFAULT_FONT_SCALE = 100;

const STORAGE_KEY_SCALE = 'a1_app_font_scale';
const STORAGE_KEY_LEGACY_SIZE = 'a1_pref_font_size';
const DYNAMIC_STYLE_ID = 'a1-dynamic-font-scale-style';
const FONT_SCALE_EVENT = 'a1-font-scale-changed';

export type LegacyFontSizePreset = 'small' | 'normal' | 'large';

interface ScannedFontRule {
  selector: string;
  baseValue: number;
  unit: 'px' | 'rem';
  mediaQuery: string | null;
  baseLineHeightPx?: number;
}

const scannedRulesMap = new Map<string, ScannedFontRule>();
let headObserver: MutationObserver | null = null;
let pendingRefreshFrame: number | null = null;
let currentAppliedScale: number = DEFAULT_FONT_SCALE;

export function clampFontScale(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FONT_SCALE;
  const rounded = Math.round(value / FONT_SCALE_STEP) * FONT_SCALE_STEP;
  return Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, rounded));
}

export function legacyPresetToScale(preset: string | null | undefined): number {
  if (preset === 'small') return 90;
  if (preset === 'large') return 115;
  return DEFAULT_FONT_SCALE;
}

export function scaleToLegacyPreset(scalePercent: number): LegacyFontSizePreset {
  if (scalePercent <= 95) return 'small';
  if (scalePercent >= 110) return 'large';
  return 'normal';
}

export function getSavedFontScale(): number {
  if (typeof window === 'undefined') return DEFAULT_FONT_SCALE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_SCALE);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return clampFontScale(parsed);
      }
    }
    const legacy = window.localStorage.getItem(STORAGE_KEY_LEGACY_SIZE);
    if (legacy) {
      return legacyPresetToScale(legacy);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return DEFAULT_FONT_SCALE;
}

function isPrintSelectorOrMedia(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('print') ||
    lower.includes('invoice-print-area') ||
    lower.includes('job-sheet-print-area') ||
    lower.includes('sales-report-print-area') ||
    lower.includes('service-report-print-area')
  );
}

function scanRuleList(rules: CSSRuleList, mediaQuery: string | null): void {
  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];

    // CSSStyleRule (type === 1)
    if (rule.type === 1) {
      const styleRule = rule as CSSStyleRule;
      const selector = styleRule.selectorText;
      if (!selector || isPrintSelectorOrMedia(selector)) continue;

      // Match Tailwind arbitrary text-[...px] / text-[...rem] utilities (including responsive/state variants)
      if (!selector.includes('text-\\[')) continue;

      const fontSize = styleRule.style?.fontSize?.trim();
      if (!fontSize) continue;

      const sizeMatch = fontSize.match(/^(\d+(?:\.\d+)?)(px|rem)$/);
      if (!sizeMatch) continue;

      const baseValue = parseFloat(sizeMatch[1]);
      const unit = sizeMatch[2] as 'px' | 'rem';
      if (!Number.isFinite(baseValue) || baseValue <= 0) continue;

      let baseLineHeightPx: number | undefined;
      const lineHeight = styleRule.style?.lineHeight?.trim();
      if (lineHeight) {
        const lhMatch = lineHeight.match(/^(\d+(?:\.\d+)?)px$/);
        if (lhMatch) {
          const parsedLh = parseFloat(lhMatch[1]);
          if (Number.isFinite(parsedLh) && parsedLh > 0) {
            baseLineHeightPx = parsedLh;
          }
        }
      }

      const mapKey = `${mediaQuery || ''}||${selector}`;
      if (!scannedRulesMap.has(mapKey)) {
        scannedRulesMap.set(mapKey, {
          selector,
          baseValue,
          unit,
          mediaQuery,
          baseLineHeightPx,
        });
      }
      continue;
    }

    // CSSMediaRule (type === 4)
    if (rule.type === 4) {
      const mediaRule = rule as CSSMediaRule;
      const mediaText = mediaRule.media?.mediaText || '';
      if (isPrintSelectorOrMedia(mediaText)) continue;
      const nextMedia = mediaQuery ? `${mediaQuery} and ${mediaText}` : mediaText;
      scanRuleList(mediaRule.cssRules, nextMedia || null);
      continue;
    }

    // Container / Layer / Supports grouping rules (CSSLayerBlockRule, CSSSupportsRule, etc.)
    const maybeGrouping = rule as unknown as { cssRules?: CSSRuleList };
    if (maybeGrouping.cssRules && maybeGrouping.cssRules.length > 0) {
      scanRuleList(maybeGrouping.cssRules, mediaQuery);
    }
  }
}

function scanAllDocumentStylesheets(): void {
  if (typeof document === 'undefined') return;
  const sheets = document.styleSheets;
  for (let i = 0; i < sheets.length; i++) {
    const sheet = sheets[i];
    const owner = sheet.ownerNode as HTMLElement | null;
    if (owner && owner.id === DYNAMIC_STYLE_ID) continue;

    try {
      const rules = sheet.cssRules;
      if (rules) {
        scanRuleList(rules, null);
      }
    } catch {
      // Cross-origin stylesheets (e.g. Google Fonts) cannot be inspected; safely skip
    }
  }
}

function getOrCreateDynamicStyleElement(): HTMLStyleElement | null {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById(DYNAMIC_STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = DYNAMIC_STYLE_ID;
    document.head.appendChild(el);
  }
  return el;
}

function renderDynamicFontScaleCss(scalePercent: number): void {
  if (typeof document === 'undefined') return;
  const styleEl = getOrCreateDynamicStyleElement();
  if (!styleEl) return;

  if (scalePercent === DEFAULT_FONT_SCALE) {
    styleEl.textContent = '';
    return;
  }

  scanAllDocumentStylesheets();

  const factor = scalePercent / 100;
  const directRules: string[] = [];
  const mediaGroups = new Map<string, string[]>();

  scannedRulesMap.forEach((entry) => {
    const scaledSize = +(entry.baseValue * factor).toFixed(3);
    let decl = `font-size: ${scaledSize}${entry.unit} !important;`;
    if (entry.baseLineHeightPx !== undefined) {
      const scaledLh = +(entry.baseLineHeightPx * factor).toFixed(3);
      decl += ` line-height: ${scaledLh}px !important;`;
    }
    const cssLine = `${entry.selector} { ${decl} }`;

    if (entry.mediaQuery) {
      const bucket = mediaGroups.get(entry.mediaQuery) || [];
      bucket.push(cssLine);
      mediaGroups.set(entry.mediaQuery, bucket);
    } else {
      directRules.push(cssLine);
    }
  });

  const mediaBlocks: string[] = [];
  mediaGroups.forEach((lines, mq) => {
    mediaBlocks.push(`@media ${mq} {\n${lines.join('\n')}\n}`);
  });

  // Scope strictly to @media screen so A4 printouts stay exact
  styleEl.textContent = `@media screen {\n${directRules.join('\n')}\n${mediaBlocks.join('\n')}\n}`;
}

function scheduleDynamicCssRefresh(): void {
  if (typeof window === 'undefined') return;
  if (currentAppliedScale === DEFAULT_FONT_SCALE) return;
  if (pendingRefreshFrame !== null) return;

  pendingRefreshFrame = window.requestAnimationFrame(() => {
    pendingRefreshFrame = null;
    renderDynamicFontScaleCss(currentAppliedScale);
  });
}

function ensureHeadObserver(): void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  if (headObserver) return;

  headObserver = new MutationObserver((mutations) => {
    if (currentAppliedScale === DEFAULT_FONT_SCALE) return;
    for (const m of mutations) {
      for (let i = 0; i < m.addedNodes.length; i++) {
        const node = m.addedNodes[i] as HTMLElement;
        if (
          node &&
          node.id !== DYNAMIC_STYLE_ID &&
          (node.tagName === 'STYLE' || node.tagName === 'LINK')
        ) {
          scheduleDynamicCssRefresh();
          return;
        }
      }
    }
  });

  headObserver.observe(document.head, { childList: true });
}

export function applyAppFontScale(scalePercent: number, persist = true): number {
  const clamped = clampFontScale(scalePercent);
  currentAppliedScale = clamped;
  const factor = clamped / 100;
  const legacyPreset = scaleToLegacyPreset(clamped);

  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY_SCALE, String(clamped));
      window.localStorage.setItem(STORAGE_KEY_LEGACY_SIZE, legacyPreset);
    } catch {
      // Ignore storage quota / privacy errors
    }
  }

  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--app-font-scale', String(factor));
    document.documentElement.dataset.fontScale = legacyPreset;
    document.documentElement.dataset.fontScalePercent = String(clamped);
    renderDynamicFontScaleCss(clamped);
    ensureHeadObserver();
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(FONT_SCALE_EVENT, {
        detail: { scalePercent: clamped, factor, legacyPreset },
      })
    );
  }

  return clamped;
}

export function increaseFontScale(): number {
  const next = clampFontScale(getSavedFontScale() + FONT_SCALE_STEP);
  return applyAppFontScale(next, true);
}

export function decreaseFontScale(): number {
  const next = clampFontScale(getSavedFontScale() - FONT_SCALE_STEP);
  return applyAppFontScale(next, true);
}

export function resetFontScale(): number {
  return applyAppFontScale(DEFAULT_FONT_SCALE, true);
}

export function initAppFontScale(): void {
  const saved = getSavedFontScale();
  applyAppFontScale(saved, false);

  if (typeof window !== 'undefined' && saved !== DEFAULT_FONT_SCALE) {
    // Re-scan once stylesheets finish loading (covers dev HMR injection and async CSS chunks)
    window.addEventListener('load', () => {
      renderDynamicFontScaleCss(currentAppliedScale);
    }, { once: true });
    window.setTimeout(() => {
      renderDynamicFontScaleCss(currentAppliedScale);
    }, 350);
  }
}

export function subscribeFontScale(listener: (scalePercent: number) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ scalePercent?: number }>;
    if (typeof custom.detail?.scalePercent === 'number') {
      listener(custom.detail.scalePercent);
    } else {
      listener(getSavedFontScale());
    }
  };
  window.addEventListener(FONT_SCALE_EVENT, handler);
  return () => window.removeEventListener(FONT_SCALE_EVENT, handler);
}
