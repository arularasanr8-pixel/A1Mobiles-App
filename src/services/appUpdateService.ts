import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface AppVersionConfig {
  // Canonical A1 MOBILES Firestore update fields
  latestVersion: string;
  latestVersionCode: number;
  apkDownloadUrl: string;
  releaseNotes: string[];
  forceUpdate: boolean;
  updatedAt: string;
  // Backward-compatible aliases used across existing settings & dashboard modules
  versionCode: number;
  versionName: string;
  apkUrl: string;
  checksumSha256?: string;
  minSupportedVersionCode?: number;
}

export interface AppUpdateMetadata {
  latestVersion: string;
  latestVersionCode: number;
  apkDownloadUrl: string;
  forceUpdate: boolean;
  releaseNotes: string[];
  updatedAt?: string;
  // Backward-compatible aliases
  versionCode: number;
  versionName: string;
  apkUrl: string;
  mandatory: boolean;
  checksumSha256?: string;
}

// Current Installed Application Meta (Android 8 to 16)
export const INSTALLED_APP_VERSION = {
  versionCode: 110,
  versionName: '1.2.2',
  appName: 'A1 MOBILES',
  packageName: 'com.a1mobilesv3.aiapp',
  targetSdk: 'Android 14 / 16 (API 34-36)',
  minSdk: 'Android 8.0 (API 26)',
};

export interface InstalledAppInfo {
  versionCode: number;
  versionName: string;
}

export interface ApkUrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
}

// Safe empty default matching the currently installed build (never contains a placeholder APK URL)
const DEFAULT_VERSION_CONFIG: AppVersionConfig = {
  latestVersion: INSTALLED_APP_VERSION.versionName,
  latestVersionCode: INSTALLED_APP_VERSION.versionCode,
  apkDownloadUrl: '',
  releaseNotes: [],
  forceUpdate: false,
  updatedAt: '',
  versionCode: INSTALLED_APP_VERSION.versionCode,
  versionName: INSTALLED_APP_VERSION.versionName,
  apkUrl: '',
};

const DB_CACHE_KEY = 'a1_cached_apk_blob_v1';

// Known placeholder patterns that must never be treated as a real APK release URL
const PLACEHOLDER_URL_PATTERNS: RegExp[] = [
  /^https:\/\/github\.com\/a1mobiles\/erp\/releases\/download\//i,
  /^https:\/\/(www\.)?(example\.com|example\.org|your-domain\.com|placeholder\.)/i,
  /your-apk-url|placeholder-apk|dummy\.apk/i,
];

/**
 * Strictly validate that an APK download URL uses HTTPS, has a valid host,
 * and is not a placeholder URL.
 */
export function validateHttpsApkUrl(rawUrl?: string | null): ApkUrlValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Update package URL is missing. Please contact your A1 MOBILES administrator.',
    };
  }

  if (PLACEHOLDER_URL_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'A real APK download URL has not been configured yet.',
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalizedUrl: trimmed,
        error: 'Security block: APK download URL must use a secure HTTPS connection.',
      };
    }
    if (!parsed.hostname || parsed.hostname.length < 3 || !parsed.hostname.includes('.')) {
      return {
        valid: false,
        normalizedUrl: trimmed,
        error: 'Invalid APK download host. Please verify the update link.',
      };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'The configured APK download URL is malformed.',
    };
  }
}

/**
 * Normalize raw release notes (string[] or newline-delimited string) into clean bullets.
 */
function parseReleaseNotes(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw
      .split('\n')
      .map((line) => line.replace(/^[-â€¢*]\s*/, '').trim())
      .filter(Boolean);
  }
  return [];
}

/**
 * Strictly parse a remote Firestore/JSON document for the Smart Update Popup.
 * Returns null if the document is missing, incomplete, or does not have a valid HTTPS APK URL.
 */
export function parseValidRemoteVersionConfig(
  data: Record<string, any> | undefined | null
): AppVersionConfig | null {
  if (!data || typeof data !== 'object') {
    return null;
  }

  const rawCode = data.latestVersionCode ?? data.versionCode;
  const parsedCode = Number(rawCode);
  if (!Number.isFinite(parsedCode) || parsedCode <= 0) {
    return null;
  }
  const resolvedCode = Math.floor(parsedCode);

  const rawVersion = data.latestVersion ?? data.versionName;
  const resolvedVersion = typeof rawVersion === 'string' ? rawVersion.trim() : '';
  if (!resolvedVersion) {
    return null;
  }

  const rawUrl = data.apkDownloadUrl ?? data.apkUrl;
  const urlValidation = validateHttpsApkUrl(typeof rawUrl === 'string' ? rawUrl : '');
  if (!urlValidation.valid) {
    return null;
  }

  const resolvedForce = Boolean(data.forceUpdate ?? data.mandatory ?? false);
  const resolvedNotes = parseReleaseNotes(data.releaseNotes);
  const resolvedUpdatedAt =
    typeof data.updatedAt === 'string' && data.updatedAt.trim() ? data.updatedAt.trim() : '';

  return {
    latestVersion: resolvedVersion,
    latestVersionCode: resolvedCode,
    apkDownloadUrl: urlValidation.normalizedUrl,
    releaseNotes: resolvedNotes,
    forceUpdate: resolvedForce,
    updatedAt: resolvedUpdatedAt,
    versionCode: resolvedCode,
    versionName: resolvedVersion,
    apkUrl: urlValidation.normalizedUrl,
    checksumSha256: data.checksumSha256 ? String(data.checksumSha256).trim() : undefined,
    minSupportedVersionCode:
      data.minSupportedVersionCode !== undefined ? Number(data.minSupportedVersionCode) : undefined,
  };
}

/**
 * Normalize Firestore or JSON payload for settings/dashboard display while preserving
 * backward compatibility without injecting fake/placeholder APK URLs.
 */
export function normalizeVersionConfig(data: Record<string, any> | undefined | null): AppVersionConfig {
  if (!data || typeof data !== 'object') {
    return { ...DEFAULT_VERSION_CONFIG };
  }

  const rawCode = data.latestVersionCode ?? data.versionCode;
  const parsedCode = Number(rawCode);
  const resolvedCode =
    Number.isFinite(parsedCode) && parsedCode > 0
      ? Math.floor(parsedCode)
      : INSTALLED_APP_VERSION.versionCode;

  const resolvedVersion =
    String(data.latestVersion ?? data.versionName ?? INSTALLED_APP_VERSION.versionName).trim() ||
    INSTALLED_APP_VERSION.versionName;

  const rawUrl = String(data.apkDownloadUrl ?? data.apkUrl ?? '').trim();
  const urlCheck = validateHttpsApkUrl(rawUrl);
  const resolvedUrl = urlCheck.valid ? urlCheck.normalizedUrl : '';

  const resolvedForce = Boolean(data.forceUpdate ?? data.mandatory ?? false);
  const resolvedNotes = parseReleaseNotes(data.releaseNotes);
  const resolvedUpdatedAt =
    typeof data.updatedAt === 'string' && data.updatedAt.trim() ? data.updatedAt.trim() : '';

  return {
    latestVersion: resolvedVersion,
    latestVersionCode: resolvedCode,
    apkDownloadUrl: resolvedUrl,
    releaseNotes: resolvedNotes,
    forceUpdate: resolvedForce,
    updatedAt: resolvedUpdatedAt,
    versionCode: resolvedCode,
    versionName: resolvedVersion,
    apkUrl: resolvedUrl,
    checksumSha256: data.checksumSha256 ? String(data.checksumSha256).trim() : undefined,
    minSupportedVersionCode:
      data.minSupportedVersionCode !== undefined ? Number(data.minSupportedVersionCode) : undefined,
  };
}

/**
 * Check whether the remote versionCode is strictly newer than the installed app versionCode
 * AND a valid HTTPS APK URL is configured (if config is provided).
 */
export function isUpdateAvailable(
  installedVersionCode: number,
  latestVersionCode: number,
  apkDownloadUrl?: string
): boolean {
  if (!Number.isFinite(installedVersionCode) || !Number.isFinite(latestVersionCode)) {
    return false;
  }
  if (latestVersionCode <= installedVersionCode) {
    return false;
  }
  if (apkDownloadUrl !== undefined) {
    return validateHttpsApkUrl(apkDownloadUrl).valid;
  }
  return true;
}

/**
 * Access the native Android update bridge if running inside the Android APK WebView
 */
export function getNativeUpdaterBridge(): any {
  if (typeof window !== 'undefined') {
    return (
      (window as any).AndroidAppUpdater ||
      (window as any).AndroidApp ||
      (window as any).AndroidInterface ||
      null
    );
  }
  return null;
}

/**
 * Dynamically gets the installed app versionCode and versionName using Android PackageInfo
 * (via native Android bridge or Capacitor App plugin), never caching stale values.
 */
export async function getInstalledAppInfo(): Promise<InstalledAppInfo> {
  let versionCode = INSTALLED_APP_VERSION.versionCode;
  let versionName = INSTALLED_APP_VERSION.versionName;

  try {
    // 1. Try native Android updater bridge first
    const nativeBridge = getNativeUpdaterBridge();
    if (nativeBridge) {
      if (typeof nativeBridge.getInstalledVersionCode === 'function') {
        const c = Number(nativeBridge.getInstalledVersionCode());
        if (!Number.isNaN(c) && c > 0) versionCode = c;
      }
      if (typeof nativeBridge.getInstalledVersionName === 'function') {
        const n = String(nativeBridge.getInstalledVersionName());
        if (n && n !== 'null' && n !== 'undefined') versionName = n;
      }
      return { versionCode, versionName };
    }

    // 2. Try Capacitor App plugin if available
    const cap = (window as any).Capacitor;
    if (cap?.Plugins?.App?.getInfo) {
      const info = await cap.Plugins.App.getInfo();
      const buildNum = parseInt(info.build || info.versionCode || info.longVersionCode, 10);
      if (!Number.isNaN(buildNum) && buildNum > 0) {
        versionCode = buildNum;
      }
      const vName = info.version || info.versionName;
      if (vName) {
        versionName = String(vName);
      }
      return { versionCode, versionName };
    }

    // 3. Fallback to window injected properties if present
    if ((window as any).installedVersionCode || (window as any).APP_VERSION_CODE) {
      const parsed = Number((window as any).installedVersionCode || (window as any).APP_VERSION_CODE);
      if (!Number.isNaN(parsed) && parsed > 0) versionCode = parsed;
    }
    if ((window as any).installedVersionName || (window as any).APP_VERSION_NAME) {
      versionName = String((window as any).installedVersionName || (window as any).APP_VERSION_NAME);
    }
  } catch (err) {
    console.warn('Failed to retrieve Android PackageInfo info:', err);
  }

  return { versionCode, versionName };
}

/**
 * Dynamically gets the installed app versionCode using Android PackageInfo
 */
export async function getInstalledVersionCode(): Promise<number> {
  const info = await getInstalledAppInfo();
  return info.versionCode;
}

/**
 * Check internet connectivity
 */
export async function checkConnectivity(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  try {
    await fetch('https://www.gstatic.com/generate_204', {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
    });
    return true;
  } catch {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  }
}

/**
 * Fetch remote update metadata from Firestore (or an optional HTTPS JSON endpoint).
 */
export async function fetchUpdateMetadata(customEndpointUrl?: string): Promise<AppUpdateMetadata> {
  const endpoint = (customEndpointUrl || localStorage.getItem('a1_custom_update_endpoint') || '').trim();

  // 1. If a custom HTTPS JSON endpoint is explicitly configured, fetch from it first
  if (endpoint && endpoint.startsWith('https://')) {
    try {
      const res = await fetch(endpoint, { cache: 'no-cache' });
      if (res.ok) {
        const json = await res.json();
        const normalized = normalizeVersionConfig(json);
        return {
          ...normalized,
          mandatory: normalized.forceUpdate,
        };
      }
    } catch (err) {
      console.warn('Failed to fetch from custom HTTPS JSON endpoint, falling back to Firestore config:', err);
    }
  }

  // 2. Fetch from Firestore document app_config/version
  const firestoreConfig = await getRemoteVersionConfig();
  return {
    ...firestoreConfig,
    mandatory: firestoreConfig.forceUpdate,
  };
}

/**
 * Strict, non-blocking read of Firestore app_config/version for the Smart Update Popup.
 * Returns null if the document is missing, incomplete, unreadable, or has an invalid APK URL.
 * Never writes to Firestore and never fabricates placeholder release data.
 */
export async function getValidRemoteVersionConfig(): Promise<AppVersionConfig | null> {
  try {
    const versionDocRef = doc(db, 'app_config', 'version');
    const docSnap = await getDoc(versionDocRef);
    if (!docSnap.exists()) {
      return null;
    }
    return parseValidRemoteVersionConfig(docSnap.data());
  } catch {
    // Non-blocking: silently skip if offline or permission/network error occurs
    return null;
  }
}

/**
 * Fetch remote app_config/version from Firestore (non-blocking, read-only).
 * Returns safe installed baseline (with empty apkDownloadUrl) when missing so no fake update is advertised.
 */
export async function getRemoteVersionConfig(): Promise<AppVersionConfig> {
  try {
    const versionDocRef = doc(db, 'app_config', 'version');
    const docSnap = await getDoc(versionDocRef);

    if (docSnap.exists()) {
      const valid = parseValidRemoteVersionConfig(docSnap.data());
      if (valid) return valid;
      // Incomplete or invalid APK URL: return current installed version baseline with empty URL
      return { ...DEFAULT_VERSION_CONFIG };
    }
    return { ...DEFAULT_VERSION_CONFIG };
  } catch (err) {
    console.warn('Failed to fetch app_config/version from Firestore:', err);
    return { ...DEFAULT_VERSION_CONFIG };
  }
}

/**
 * Update app_config/version in Firestore (Admin tool).
 * Persists both canonical fields and backward-compatible aliases via merge.
 */
export async function updateRemoteVersionConfig(config: Partial<AppVersionConfig>): Promise<void> {
  const versionDocRef = doc(db, 'app_config', 'version');
  const current = await getRemoteVersionConfig();

  const nextVersion = String(
    config.latestVersion ?? config.versionName ?? current.latestVersion
  ).trim();
  const nextCode = Number(
    config.latestVersionCode ?? config.versionCode ?? current.latestVersionCode
  );
  const nextUrl = String(
    config.apkDownloadUrl ?? config.apkUrl ?? current.apkDownloadUrl
  ).trim();

  const urlValidation = validateHttpsApkUrl(nextUrl);
  if (!urlValidation.valid) {
    throw new Error(urlValidation.error || 'A valid HTTPS APK download URL is required.');
  }

  const nextForce = Boolean(config.forceUpdate ?? current.forceUpdate);
  const nextNotes = config.releaseNotes ? parseReleaseNotes(config.releaseNotes) : current.releaseNotes;
  const now = new Date().toISOString();

  const payload: Record<string, any> = {
    latestVersion: nextVersion,
    latestVersionCode: nextCode,
    apkDownloadUrl: urlValidation.normalizedUrl,
    releaseNotes: nextNotes,
    forceUpdate: nextForce,
    updatedAt: now,
    // Backward-compatible aliases
    versionName: nextVersion,
    versionCode: nextCode,
    apkUrl: urlValidation.normalizedUrl,
  };

  const nextChecksum = config.checksumSha256 ?? current.checksumSha256;
  if (nextChecksum) {
    payload.checksumSha256 = nextChecksum;
  }

  await setDoc(versionDocRef, payload, { merge: true });
}

/**
 * Listen to live valid updates on app_config/version without interfering with startup or auth.
 * Passes null whenever the document is missing, incomplete, or has an invalid APK URL.
 */
export function listenToValidVersionConfig(
  callback: (config: AppVersionConfig | null) => void
): () => void {
  const versionDocRef = doc(db, 'app_config', 'version');
  return onSnapshot(
    versionDocRef,
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      callback(parseValidRemoteVersionConfig(snap.data()));
    },
    () => {
      // Non-blocking: silently ignore listener errors so login/startup are never disturbed
    }
  );
}

/**
 * Listen to live updates on app_config/version (legacy non-null callback helper).
 */
export function listenToVersionConfig(callback: (config: AppVersionConfig) => void): () => void {
  return listenToValidVersionConfig((config) => {
    if (config) {
      callback(config);
    }
  });
}

/**
 * Perform basic APK file format validation before handoff (minimum size & ZIP/APK magic header PK\x03\x04).
 * Note: This checks file format only; Android verifies the APK's cryptographic digital signature at install time.
 */
export async function verifyApkIntegrity(
  blob: Blob
): Promise<{ valid: boolean; message: string; sizeMb: string }> {
  const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);

  if (blob.size < 100 * 1024) {
    return {
      valid: false,
      message: 'Downloaded file appears incomplete or invalid (file size too small).',
      sizeMb,
    };
  }

  try {
    const headerBuffer = await blob.slice(0, 4).arrayBuffer();
    const view = new DataView(headerBuffer);
    const magic = view.getUint32(0, false);
    if (magic === 0x504b0304) {
      return {
        valid: true,
        message:
          'APK file format check passed (valid ZIP/APK header). Android will verify the app signing certificate during installation.',
        sizeMb,
      };
    }
    return {
      valid: false,
      message: 'Downloaded file is not a valid APK archive (ZIP/APK file header mismatch).',
      sizeMb,
    };
  } catch {
    return {
      valid: false,
      message: 'Unable to inspect the downloaded APK file header.',
      sizeMb,
    };
  }
}

/**
 * Safe legacy cache helpers (avoiding localStorage quota exhaustion on large APKs)
 */
export async function cacheApkBlob(_apkUrl: string, _blob: Blob): Promise<void> {
  return;
}

export async function getCachedApkBlob(_apkUrl: string): Promise<Blob | null> {
  return null;
}

export function clearCachedApk(): void {
  try {
    localStorage.removeItem(DB_CACHE_KEY);
    const nativeBridge = getNativeUpdaterBridge();
    if (nativeBridge && typeof nativeBridge.clearCachedApk === 'function') {
      nativeBridge.clearCachedApk();
    }
  } catch {
    // Ignore storage errors
  }
}

