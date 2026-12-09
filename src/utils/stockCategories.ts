export type MainStockCategory = 'Mobiles' | 'Accessories' | 'Parts';
export type StockCategoryBucket = MainStockCategory | 'Other';

export interface StockSubCategoryDef {
  id: string;
  label: string;
  skuPrefix: string;
}

export interface StockMainCategoryDef {
  id: MainStockCategory;
  label: string;
  description: string;
  subCategories: StockSubCategoryDef[];
}

export const STOCK_CATEGORY_TREE: StockMainCategoryDef[] = [
  {
    id: 'Mobiles',
    label: 'Mobiles',
    description: 'All Android models & Keypad phones',
    subCategories: [
      { id: 'Android Mobiles', label: 'Android Mobiles', skuPrefix: 'AND' },
      { id: 'Keypad Mobiles', label: 'Keypad Mobiles', skuPrefix: 'KEY' },
    ],
  },
  {
    id: 'Accessories',
    label: 'Accessories',
    description: 'Headsets, tempered, pouches, speakers & more',
    subCategories: [
      { id: 'Headset', label: 'Headset', skuPrefix: 'HST' },
      { id: 'Tempered', label: 'Tempered', skuPrefix: 'TEM' },
      { id: 'Pouch', label: 'Pouch', skuPrefix: 'POU' },
      { id: 'BT Speaker', label: 'BT Speaker', skuPrefix: 'BTS' },
      { id: 'Charger', label: 'Charger', skuPrefix: 'CHG' },
      { id: 'Memory Card', label: 'Memory Card', skuPrefix: 'MEM' },
      { id: 'Pendrive', label: 'Pendrive', skuPrefix: 'PDR' },
      { id: 'Flipcover', label: 'Flipcover', skuPrefix: 'FLP' },
    ],
  },
  {
    id: 'Parts',
    label: 'Parts',
    description: 'CC boards, buttons, batteries & combos',
    subCategories: [
      { id: 'CC Board', label: 'CC Board', skuPrefix: 'CCB' },
      { id: 'Button', label: 'Button', skuPrefix: 'BTN' },
      { id: 'Battery', label: 'Battery', skuPrefix: 'BAT' },
      { id: 'Combo', label: 'Combo', skuPrefix: 'CMB' },
    ],
  },
];

export const MAIN_STOCK_CATEGORIES: MainStockCategory[] = ['Mobiles', 'Accessories', 'Parts'];

export const SUBCATEGORY_SKU_PREFIX: Record<string, string> = STOCK_CATEGORY_TREE.reduce(
  (acc, main) => {
    main.subCategories.forEach((sub) => {
      acc[sub.id] = sub.skuPrefix;
    });
    return acc;
  },
  {} as Record<string, string>
);

export function getSubCategoriesForMain(main: MainStockCategory): StockSubCategoryDef[] {
  const found = STOCK_CATEGORY_TREE.find((c) => c.id === main);
  return found ? found.subCategories : [];
}

export function getMainCategoryForSub(subCategory: string): MainStockCategory | null {
  const norm = subCategory.trim().toLowerCase();
  if (!norm) return null;
  for (const main of STOCK_CATEGORY_TREE) {
    for (const sub of main.subCategories) {
      if (sub.id.toLowerCase() === norm || sub.label.toLowerCase() === norm) {
        return main.id;
      }
    }
  }
  return null;
}

export function normalizeSubCategoryName(subCategory: string): string | null {
  const norm = subCategory.trim().toLowerCase();
  if (!norm) return null;
  for (const main of STOCK_CATEGORY_TREE) {
    for (const sub of main.subCategories) {
      if (sub.id.toLowerCase() === norm || sub.label.toLowerCase() === norm) {
        return sub.id;
      }
    }
  }
  return null;
}

export interface ClassifiableStockProduct {
  name?: string;
  brand?: string;
  category?: string;
  subCategory?: string;
  sku?: string;
}

export interface StockClassification {
  mainCategory: StockCategoryBucket;
  subCategory: string;
}

function includesAny(text: string, keywords: string[]): boolean {
  for (let i = 0; i < keywords.length; i++) {
    if (text.includes(keywords[i])) return true;
  }
  return false;
}

/**
 * Classifies any stock item (new or legacy Firestore record) into
 * Mobiles / Accessories / Parts (+ exact sub-category).
 * Parts & Accessories are checked BEFORE Mobiles because item names often contain
 * phone model names (e.g., "Redmi Note 13 Combo", "iPhone 15 Tempered", "Vivo Y20 Pouch").
 */
export function classifyStockProduct(product: ClassifiableStockProduct): StockClassification {
  const rawSub = (product.subCategory || '').trim();
  const rawCat = (product.category || '').trim();

  // 1. Explicit subCategory exact match
  if (rawSub) {
    const exactSub = normalizeSubCategoryName(rawSub);
    if (exactSub) {
      const main = getMainCategoryForSub(exactSub);
      if (main) {
        return { mainCategory: main, subCategory: exactSub };
      }
    }
  }

  // 2. Explicit legacy category exact match against a known sub-category (e.g., category: "Tempered", "Battery", "Headset")
  if (rawCat) {
    const exactFromCat = normalizeSubCategoryName(rawCat);
    if (exactFromCat) {
      const main = getMainCategoryForSub(exactFromCat);
      if (main) {
        return { mainCategory: main, subCategory: exactFromCat };
      }
    }
  }

  const combined = `${rawSub} ${rawCat} ${product.name || ''} ${product.brand || ''} ${product.sku || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  const catLower = rawCat.toLowerCase();

  // 3. PARTS detection (checked first so "<Phone Model> Combo / Battery / CC Board / Button" lands in Parts)
  if (
    includesAny(combined, [
      'cc board',
      'ccboard',
      'cc-board',
      'charging board',
      'charging flex',
      'charging ic',
      'charging port',
      'sub board',
      'subboard',
      'sub-board',
      'mic board',
      'ccb-',
      'cfl-',
      'cic-',
    ])
  ) {
    return { mainCategory: 'Parts', subCategory: 'CC Board' };
  }

  if (
    includesAny(combined, [
      'combo',
      'display folder',
      'display',
      'lcd',
      'oled',
      'amoled',
      'touch screen',
      'touchscreen',
      'folder',
      'cmb-',
      'dsp-',
      'fld-',
    ])
  ) {
    return { mainCategory: 'Parts', subCategory: 'Combo' };
  }

  if (
    includesAny(combined, [
      'battery',
      'batt ',
      ' batt',
      'li-ion',
      'bat-',
    ])
  ) {
    return { mainCategory: 'Parts', subCategory: 'Battery' };
  }

  if (
    includesAny(combined, [
      'button',
      'power flex',
      'volume flex',
      'on/off flex',
      'on off flex',
      'side key',
      'power key',
      'volume key',
      'home key',
      'btn-',
    ])
  ) {
    return { mainCategory: 'Parts', subCategory: 'Button' };
  }

  // 4. ACCESSORIES detection (checked before Mobiles so "<Phone Model> Tempered / Pouch / Flipcover" lands in Accessories)
  if (
    includesAny(combined, [
      'flipcover',
      'flip cover',
      'flip case',
      'book cover',
      'wallet cover',
      'wallet case',
      'flp-',
    ])
  ) {
    return { mainCategory: 'Accessories', subCategory: 'Flipcover' };
  }

  if (
    includesAny(combined, [
      'tempered',
      'temper ',
      ' temper',
      'screen guard',
      'screenguard',
      'matte glass',
      'matte guard',
      'uv glass',
      '11d glass',
      '6d glass',
      '9d glass',
      '21d glass',
      'glass guard',
      'tem-',
    ])
  ) {
    return { mainCategory: 'Accessories', subCategory: 'Tempered' };
  }

  if (
    includesAny(combined, [
      'pouch',
      'back cover',
      'back case',
      'silicone cover',
      'silicon cover',
      'silicon case',
      'tpu case',
      'bumper case',
      'phone cover',
      'mobile cover',
      'transparent cover',
      'pou-',
    ])
  ) {
    return { mainCategory: 'Accessories', subCategory: 'Pouch' };
  }

  if (
    includesAny(combined, [
      'bt speaker',
      'bluetooth speaker',
      'wireless speaker',
      'mini speaker',
      'portable speaker',
      'soundbar',
      'jbl',
      'bts-',
      'spk-',
    ]) ||
    (combined.includes('speaker') && !catLower.includes('spare') && !catLower.includes('part'))
  ) {
    return { mainCategory: 'Accessories', subCategory: 'BT Speaker' };
  }

  if (
    includesAny(combined, [
      'headset',
      'headphone',
      'earphone',
      'earbud',
      'airpod',
      'neckband',
      'handsfree',
      'hands free',
      'tws',
      'buds',
      'pods',
      'hst-',
    ])
  ) {
    return { mainCategory: 'Accessories', subCategory: 'Headset' };
  }

  if (
    includesAny(combined, [
      'pendrive',
      'pen drive',
      'flash drive',
      'usb drive',
      'thumb drive',
      'otg drive',
      'pdr-',
    ])
  ) {
    return { mainCategory: 'Accessories', subCategory: 'Pendrive' };
  }

  if (
    includesAny(combined, [
      'memory card',
      'memorycard',
      'sd card',
      'sdcard',
      'microsd',
      'micro sd',
      'tf card',
      'mem-',
    ])
  ) {
    return { mainCategory: 'Accessories', subCategory: 'Memory Card' };
  }

  if (
    includesAny(combined, [
      'charger',
      'adapter',
      'adaptor',
      'data cable',
      'usb cable',
      'type-c cable',
      'type c cable',
      'c-type',
      'lightning cable',
      'power bank',
      'powerbank',
      'car charger',
      'fast charger',
      'chg-',
      'cab-',
    ]) ||
    catLower === 'cable'
  ) {
    return { mainCategory: 'Accessories', subCategory: 'Charger' };
  }

  // 5. MOBILES detection
  if (
    includesAny(combined, [
      'keypad',
      'feature phone',
      'button phone',
      'basic phone',
      'nokia 105',
      'nokia 106',
      'nokia 110',
      'nokia 130',
      'nokia 150',
      'nokia 215',
      'nokia 225',
      'nokia 3310',
      'samsung guru',
      'guru music',
      'b310',
      'b313',
      'b110',
      'jio phone',
      'jiophone',
      'jiobharat',
      'jio bharat',
      'lava a1',
      'lava a3',
      'lava hero',
      'itel magic',
      'itel it2',
      'itel it5',
      'kechaoda',
      'micromax x',
      'karbonn k',
      'key-',
    ])
  ) {
    return { mainCategory: 'Mobiles', subCategory: 'Keypad Mobiles' };
  }

  if (
    catLower === 'mobile' ||
    catLower === 'mobiles' ||
    catLower === 'smartphone' ||
    catLower === 'smartphones' ||
    includesAny(combined, [
      'android',
      'smartphone',
      'mobile phone',
      'iphone',
      'redmi',
      'xiaomi',
      'poco',
      'realme',
      'oppo',
      'vivo',
      'iqoo',
      'oneplus',
      'samsung',
      'galaxy',
      'motorola',
      'moto ',
      'pixel',
      'nothing phone',
      'tecno',
      'infinix',
      'honor',
      'narzo',
      'nokia',
      'lava',
      'itel',
      'and-',
      'mob-',
    ])
  ) {
    return { mainCategory: 'Mobiles', subCategory: 'Android Mobiles' };
  }

  // 6. Explicit Main Category fallbacks
  if (catLower === 'parts' || catLower === 'spare parts' || catLower === 'spares' || catLower === 'camera' || catLower === 'back panel' || catLower === 'sim tray' || catLower === 'speaker') {
    return { mainCategory: 'Parts', subCategory: rawSub || rawCat || 'Other Parts' };
  }

  if (catLower === 'accessories' || catLower === 'accessory') {
    return { mainCategory: 'Accessories', subCategory: rawSub || 'Other Accessories' };
  }

  if (catLower === 'mobiles' || catLower === 'mobile') {
    return { mainCategory: 'Mobiles', subCategory: rawSub || 'Android Mobiles' };
  }

  return {
    mainCategory: 'Other',
    subCategory: rawSub || rawCat || 'General',
  };
}
