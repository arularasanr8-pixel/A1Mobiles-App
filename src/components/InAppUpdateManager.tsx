import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Download,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  X,
  Pause,
  Play,
  Settings,
  ArrowRight,
  RefreshCw,
  ExternalLink,
  Lock,
  Sparkles,
} from 'lucide-react';
import {
  AppVersionConfig,
  INSTALLED_APP_VERSION,
  getValidRemoteVersionConfig,
  listenToValidVersionConfig,
  getInstalledAppInfo,
  getNativeUpdaterBridge,
  validateHttpsApkUrl,
  isUpdateAvailable,
  checkConnectivity,
  verifyApkIntegrity,
} from '../services/appUpdateService';

interface InAppUpdateManagerProps {
  externalTriggerCheck?: number;
  onUpdateStatusChange?: (hasUpdate: boolean, config: AppVersionConfig | null) => void;
}

type UpdateStage =
  | 'available'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'permission_required'
  | 'ready_to_install'
  | 'browser_downloaded'
  | 'error';

const SESSION_DISMISS_KEY = 'a1_update_dismissed_session_code';

// Module-level singleton & download locks to guarantee zero duplicate dialogs or concurrent downloads
let activeManagerToken: symbol | null = null;
let globalDownloadInProgress = false;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${mb.toFixed(1)} MB`;
}

function getSessionDismissedCode(): number | null {
  try {
    const raw = sessionStorage.getItem(SESSION_DISMISS_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function setSessionDismissedCode(versionCode: number): void {
  try {
    sessionStorage.setItem(SESSION_DISMISS_KEY, String(versionCode));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export default function InAppUpdateManager({
  externalTriggerCheck,
  onUpdateStatusChange,
}: InAppUpdateManagerProps) {
  const instanceTokenRef = useRef<symbol>(Symbol('InAppUpdateManager'));
  const [isPrimaryInstance, setIsPrimaryInstance] = useState(false);

  const [installedInfo, setInstalledInfo] = useState({
    versionCode: INSTALLED_APP_VERSION.versionCode,
    versionName: INSTALLED_APP_VERSION.versionName,
  });
  const [remoteConfig, setRemoteConfig] = useState<AppVersionConfig | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  // Download & installation flow states
  const [stage, setStage] = useState<UpdateStage>('available');
  const [progressPercent, setProgressPercent] = useState(0);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [statusNote, setStatusNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkedApkSize, setCheckedApkSize] = useState<string | null>(null);
  const [fallbackBrowserUrl, setFallbackBrowserUrl] = useState<string | null>(null);

  // Guards to prevent duplicate downloads or repeat prompts within the same session
  const dismissedCodeRef = useRef<number | null>(getSessionDismissedCode());
  const activeDownloadRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const downloadedBlobUrlRef = useRef<string | null>(null);
  const remoteConfigRef = useRef<AppVersionConfig | null>(null);

  // Claim singleton ownership on mount so duplicate dialogs can never appear
  useEffect(() => {
    const token = instanceTokenRef.current;
    if (activeManagerToken === null || activeManagerToken === token) {
      activeManagerToken = token;
      setIsPrimaryInstance(true);
    } else {
      setIsPrimaryInstance(false);
    }

    return () => {
      if (activeManagerToken === token) {
        activeManagerToken = null;
      }
    };
  }, []);

  useEffect(() => {
    remoteConfigRef.current = remoteConfig;
  }, [remoteConfig]);

  const releaseDownloadLock = useCallback(() => {
    activeDownloadRef.current = false;
    globalDownloadInProgress = false;
  }, []);

  // Evaluate whether the update modal should be shown (silently skips missing/incomplete/invalid configs)
  const evaluateUpdate = useCallback(
    (
      installed: { versionCode: number; versionName: string },
      config: AppVersionConfig | null,
      forceReveal = false
    ) => {
      if (!config) {
        setRemoteConfig(null);
        setIsVisible(false);
        onUpdateStatusChange?.(false, null);
        return;
      }

      const urlCheck = validateHttpsApkUrl(config.apkDownloadUrl);
      const newerAvailable =
        urlCheck.valid && isUpdateAvailable(installed.versionCode, config.latestVersionCode, config.apkDownloadUrl);

      setRemoteConfig(config);
      onUpdateStatusChange?.(newerAvailable, newerAvailable ? config : null);

      if (!newerAvailable) {
        setIsVisible(false);
        return;
      }

      // Mandatory update always displays and cannot be suppressed
      if (config.forceUpdate) {
        setIsVisible(true);
        return;
      }

      // Optional update: suppress if the user already selected "Later" for this version in this session
      const dismissedCode = dismissedCodeRef.current ?? getSessionDismissedCode();
      if (!forceReveal && dismissedCode === config.latestVersionCode) {
        return;
      }

      setIsVisible(true);
    },
    [onUpdateStatusChange]
  );

  // Non-blocking, read-only startup version check + live Firestore listener
  useEffect(() => {
    if (!isPrimaryInstance) return;

    let isMounted = true;
    let unsubscribeSnapshot: (() => void) | null = null;

    const runInitialCheck = async () => {
      try {
        const [installed, remote] = await Promise.all([
          getInstalledAppInfo(),
          getValidRemoteVersionConfig(),
        ]);

        if (!isMounted) return;
        setInstalledInfo(installed);
        evaluateUpdate(installed, remote, false);

        // Listen for real-time version updates published in Firestore app_config/version
        unsubscribeSnapshot = listenToValidVersionConfig((liveConfig) => {
          if (!isMounted) return;
          evaluateUpdate(installed, liveConfig, false);
        });
      } catch {
        // Non-blocking: silently ignore startup errors so login & app boot are never disturbed
      }
    };

    // Defer slightly so splash/login/first-paint completes immediately without interference
    const timer = window.setTimeout(runInitialCheck, 650);

    return () => {
      isMounted = false;
      window.clearTimeout(timer);
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, [isPrimaryInstance, evaluateUpdate]);

  // Allow explicit manual check triggers from Settings / About App
  useEffect(() => {
    if (!isPrimaryInstance || !externalTriggerCheck || externalTriggerCheck <= 0) return;

    let cancelled = false;
    (async () => {
      try {
        const [installed, remote] = await Promise.all([
          getInstalledAppInfo(),
          getValidRemoteVersionConfig(),
        ]);
        if (cancelled) return;
        setInstalledInfo(installed);
        evaluateUpdate(installed, remote, true);
      } catch {
        // Silent failure
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isPrimaryInstance, externalTriggerCheck, evaluateUpdate]);

  // Cleanup any temporary object URLs or in-flight fetches on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (downloadedBlobUrlRef.current) {
        URL.revokeObjectURL(downloadedBlobUrlRef.current);
      }
      if (activeDownloadRef.current) {
        releaseDownloadLock();
      }
    };
  }, [releaseDownloadLock]);

  const dismissForCurrentSession = useCallback(() => {
    const cfg = remoteConfigRef.current;
    if (!cfg || cfg.forceUpdate || activeDownloadRef.current || globalDownloadInProgress) return;
    dismissedCodeRef.current = cfg.latestVersionCode;
    setSessionDismissedCode(cfg.latestVersionCode);
    setIsVisible(false);
  }, []);

  // Block Escape dismissal when forceUpdate is enabled or download is active
  useEffect(() => {
    if (!isPrimaryInstance || !isVisible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (remoteConfigRef.current?.forceUpdate || activeDownloadRef.current || globalDownloadInProgress) {
          e.preventDefault();
          e.stopPropagation();
        } else {
          dismissForCurrentSession();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isPrimaryInstance, isVisible, dismissForCurrentSession]);

  // Trigger Android package installation flow via native bridge
  const launchNativeInstaller = useCallback(() => {
    const bridge = getNativeUpdaterBridge();
    if (!bridge) {
      setErrorMsg('Android installer bridge is unavailable in this environment.');
      setStage('error');
      return;
    }

    // Verify downloaded file is present and passes basic APK header check before continuing
    if (typeof bridge.hasDownloadedApk === 'function' && !bridge.hasDownloadedApk()) {
      setErrorMsg('Downloaded APK file could not be located on device. Please retry the download.');
      setStage('error');
      return;
    }

    // Check Android 8+ "Install unknown apps" permission
    if (typeof bridge.canRequestPackageInstalls === 'function' && !bridge.canRequestPackageInstalls()) {
      setStage('permission_required');
      setStatusNote('Allow A1 MOBILES to install app updates in Android Settings.');
      return;
    }

    // Launch Android system Package Installer (Android verifies signing certificate & asks user approval)
    setStage('ready_to_install');
    setStatusNote('Opening Android Package Installer…');

    if (typeof bridge.installDownloadedApk === 'function') {
      const launched = bridge.installDownloadedApk();
      if (!launched) {
        const nativeErr =
          typeof bridge.getLastError === 'function' ? bridge.getLastError() : '';
        setErrorMsg(
          nativeErr || 'Unable to launch the Android package installer. Please check permissions and retry.'
        );
        setStage('error');
      } else {
        setStatusNote('Follow the Android prompt to confirm installation.');
      }
    }
  }, []);

  // Listen to native Android WebView download & install events
  useEffect(() => {
    if (!isPrimaryInstance) return;

    const onProgress = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      const pct = Number(detail.percentage || 0);
      const bytes = Number(detail.bytesDownloaded || 0);
      const total = Number(detail.totalBytes || 0);
      setProgressPercent(Math.max(0, Math.min(100, pct)));
      setDownloadedBytes(bytes);
      setTotalBytes(total);
      setStage('downloading');
    };

    const onState = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      const stateName = String(detail.state || '').toLowerCase();
      const message = String(detail.message || '');

      if (stateName === 'downloading') {
        setStage('downloading');
        if (message) setStatusNote(message);
      } else if (stateName === 'paused') {
        setStage('paused');
        setStatusNote('Download paused');
      } else if (stateName === 'verifying') {
        setStage('verifying');
        setProgressPercent(100);
        setStatusNote(message || 'Checking downloaded APK file…');
      } else if (stateName === 'completed') {
        releaseDownloadLock();
        setProgressPercent(100);
        setStage('ready_to_install');
        setStatusNote(message || 'APK downloaded and file check passed. Ready to install.');
      } else if (stateName === 'idle') {
        releaseDownloadLock();
      }
    };

    const onComplete = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      releaseDownloadLock();
      setProgressPercent(100);
      if (detail.sizeBytes && Number(detail.sizeBytes) > 0) {
        setCheckedApkSize(formatBytes(Number(detail.sizeBytes)));
      }
      launchNativeInstaller();
    };

    const onDownloadError = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      releaseDownloadLock();
      setErrorMsg(detail.error || 'Download failed due to a network error. Please try again.');
      setStage('error');
    };

    const onInstallError = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      releaseDownloadLock();
      setErrorMsg(detail.error || 'Failed to start Android package installation.');
      setStage('error');
    };

    const onPermissionRequired = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      releaseDownloadLock();
      setStatusNote(
        detail.message || 'Enable "Install unknown apps" permission for A1 MOBILES to continue.'
      );
      setStage('permission_required');
    };

    window.addEventListener('a1_apk_download_progress', onProgress);
    window.addEventListener('a1_apk_download_state', onState);
    window.addEventListener('a1_apk_download_complete', onComplete);
    window.addEventListener('a1_apk_download_error', onDownloadError);
    window.addEventListener('a1_apk_install_error', onInstallError);
    window.addEventListener('a1_apk_permission_required', onPermissionRequired);

    return () => {
      window.removeEventListener('a1_apk_download_progress', onProgress);
      window.removeEventListener('a1_apk_download_state', onState);
      window.removeEventListener('a1_apk_download_complete', onComplete);
      window.removeEventListener('a1_apk_download_error', onDownloadError);
      window.removeEventListener('a1_apk_install_error', onInstallError);
      window.removeEventListener('a1_apk_permission_required', onPermissionRequired);
    };
  }, [isPrimaryInstance, launchNativeInstaller, releaseDownloadLock]);

  // Re-check Android install permission automatically when user returns from Settings
  useEffect(() => {
    if (!isPrimaryInstance || stage !== 'permission_required') return;

    const recheckPermission = () => {
      const bridge = getNativeUpdaterBridge();
      if (bridge && typeof bridge.canRequestPackageInstalls === 'function') {
        if (bridge.canRequestPackageInstalls()) {
          launchNativeInstaller();
        }
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        recheckPermission();
      }
    };

    window.addEventListener('focus', recheckPermission);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', recheckPermission);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isPrimaryInstance, stage, launchNativeInstaller]);

  // Trigger a clean browser file download anchor without window.open
  const triggerAnchorDownload = (href: string, filename: string) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Main Update Now handler (locked synchronously before async work to prevent repeated downloads)
  const handleUpdateNow = async () => {
    if (!remoteConfig || activeDownloadRef.current || globalDownloadInProgress) return;

    // Acquire lock synchronously before any await
    activeDownloadRef.current = true;
    globalDownloadInProgress = true;
    setErrorMsg(null);
    setFallbackBrowserUrl(null);

    // 1. Strictly validate HTTPS download URL
    const validation = validateHttpsApkUrl(remoteConfig.apkDownloadUrl);
    if (!validation.valid) {
      releaseDownloadLock();
      setErrorMsg(validation.error || 'Invalid APK download URL.');
      setStage('error');
      return;
    }
    const safeUrl = validation.normalizedUrl;

    // 2. Check internet connectivity before initiating download
    const isOnline = await checkConnectivity();
    if (!isOnline) {
      releaseDownloadLock();
      setErrorMsg('No internet connection detected. Please connect to Wi-Fi or mobile data and try again.');
      setStage('error');
      return;
    }

    const nativeBridge = getNativeUpdaterBridge();

    // PATH A: Native Android WebView APK Updater
    if (nativeBridge && typeof nativeBridge.startDownload === 'function') {
      // Check if native downloader is already running
      if (typeof nativeBridge.getDownloadProgressJson === 'function') {
        try {
          const nativeProgress = JSON.parse(nativeBridge.getDownloadProgressJson());
          if (nativeProgress?.state === 'downloading' || nativeProgress?.state === 'verifying') {
            setStage(nativeProgress.state === 'verifying' ? 'verifying' : 'downloading');
            return;
          }
        } catch {
          // Proceed normally if progress JSON cannot be parsed
        }
      }

      // If a valid downloaded APK is already cached on device, skip redundant download
      if (typeof nativeBridge.hasDownloadedApk === 'function' && nativeBridge.hasDownloadedApk()) {
        releaseDownloadLock();
        setProgressPercent(100);
        launchNativeInstaller();
        return;
      }

      setProgressPercent(0);
      setDownloadedBytes(0);
      setTotalBytes(0);
      setStage('downloading');
      setStatusNote('Connecting securely via HTTPS…');

      try {
        nativeBridge.startDownload(safeUrl, remoteConfig.checksumSha256 || null);
      } catch (err: any) {
        releaseDownloadLock();
        setErrorMsg(err?.message || 'Unable to start native Android download.');
        setStage('error');
      }
      return;
    }

    // PATH B: Web / Mobile Browser HTTPS Streaming Download with Graceful CORS Fallback
    setProgressPercent(0);
    setDownloadedBytes(0);
    setTotalBytes(0);
    setStage('downloading');
    setStatusNote('Connecting to secure HTTPS package server…');

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const filename = `A1-MOBILES-v${remoteConfig.latestVersion}.apk`;

    try {
      const response = await fetch(safeUrl, {
        method: 'GET',
        mode: 'cors',
        cache: 'no-store',
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Update server returned HTTP ${response.status}. Please verify the APK link.`);
      }

      const contentLengthHeader = response.headers.get('content-length');
      const total = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0;
      if (Number.isFinite(total) && total > 0) {
        setTotalBytes(total);
      }

      let apkBlob: Blob;

      if (response.body) {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            setDownloadedBytes(received);
            if (total > 0) {
              setProgressPercent(Math.min(99, Math.round((received / total) * 100)));
            }
          }
        }
        apkBlob = new Blob(chunks, { type: 'application/vnd.android.package-archive' });
      } else {
        apkBlob = await response.blob();
      }

      // Perform basic APK file format check (ZIP/APK magic header) before saving
      setStage('verifying');
      setProgressPercent(100);
      setStatusNote('Checking downloaded APK file format…');

      const integrity = await verifyApkIntegrity(apkBlob);
      if (!integrity.valid) {
        throw new Error(integrity.message);
      }

      setCheckedApkSize(`${integrity.sizeMb} MB`);

      if (downloadedBlobUrlRef.current) {
        URL.revokeObjectURL(downloadedBlobUrlRef.current);
      }
      const blobUrl = URL.createObjectURL(apkBlob);
      downloadedBlobUrlRef.current = blobUrl;

      triggerAnchorDownload(blobUrl, filename);
      setStage('browser_downloaded');
      setStatusNote(
        'APK downloaded and file format checked. Open it from your device Downloads to install.'
      );
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setStage('available');
        return;
      }

      // Many APK hosts block browser CORS fetch while supporting direct HTTPS download.
      const isCorsOrNetwork = err instanceof TypeError;
      if (isCorsOrNetwork) {
        setFallbackBrowserUrl(safeUrl);
        triggerAnchorDownload(safeUrl, filename);
        setProgressPercent(100);
        setStage('browser_downloaded');
        setStatusNote(
          'Your browser has started downloading the APK over HTTPS. Once complete, tap the downloaded file to install.'
        );
      } else {
        setFallbackBrowserUrl(safeUrl);
        setErrorMsg(err?.message || 'Failed to download APK package. Please check your connection and retry.');
        setStage('error');
      }
    } finally {
      releaseDownloadLock();
      abortControllerRef.current = null;
    }
  };

  const handlePauseResume = () => {
    const bridge = getNativeUpdaterBridge();
    if (!bridge) return;
    if (stage === 'downloading' && typeof bridge.pauseDownload === 'function') {
      bridge.pauseDownload();
      setStage('paused');
    } else if (stage === 'paused' && typeof bridge.resumeDownload === 'function') {
      bridge.resumeDownload();
      setStage('downloading');
    }
  };

  const handleOpenPermissionSettings = () => {
    const bridge = getNativeUpdaterBridge();
    if (bridge && typeof bridge.openInstallPermissionSettings === 'function') {
      bridge.openInstallPermissionSettings();
    }
  };

  const handleRetry = () => {
    setErrorMsg(null);
    setStage('available');
    void handleUpdateNow();
  };

  if (!isPrimaryInstance || !isVisible || !remoteConfig) return null;

  const isMandatory = remoteConfig.forceUpdate;
  const isBusy = stage === 'downloading' || stage === 'verifying';
  const showLaterButton = !isMandatory && !isBusy;
  const canDismissBackdrop = !isMandatory && !isBusy;

  const formattedUpdatedDate = (() => {
    if (!remoteConfig.updatedAt) return null;
    const date = new Date(remoteConfig.updatedAt);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  })();

  return (
    <AnimatePresence>
      <motion.div
        key="a1-update-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        onClick={() => {
          if (canDismissBackdrop) dismissForCurrentSession();
        }}
        className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-5 bg-slate-950/50 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="a1-update-dialog-title"
      >
        <motion.div
          key="a1-update-card"
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 14 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-[420px] max-h-[90vh] flex flex-col overflow-hidden rounded-[28px] bg-white/92 backdrop-blur-2xl border border-white/85 shadow-[0_32px_80px_-20px_rgba(185,28,28,0.34),0_14px_34px_-12px_rgba(15,23,42,0.22)] ring-1 ring-red-500/10"
        >
          {/* Top Liquid-Glass Crimson Header */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#DC2626] via-[#E11D48] to-[#991B1B] px-6 pt-6 pb-5 text-white">
            <div
              className="pointer-events-none absolute -top-14 -right-12 h-40 w-40 rounded-full bg-white/20 blur-2xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent"
              aria-hidden="true"
            />

            <div className="relative flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/18 backdrop-blur-xl border border-white/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5),0_8px_20px_-6px_rgba(0,0,0,0.25)]">
                  {stage === 'ready_to_install' || stage === 'browser_downloaded' ? (
                    <CheckCircle2 className="h-6 w-6 text-white" strokeWidth={2.2} />
                  ) : stage === 'permission_required' ? (
                    <Settings className="h-6 w-6 text-white" strokeWidth={2.2} />
                  ) : (
                    <Download className="h-6 w-6 text-white" strokeWidth={2.3} />
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-red-100">
                      A1 MOBILES
                    </span>
                    {isMandatory && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white border border-white/25">
                        <Lock className="h-2.5 w-2.5" />
                        Required
                      </span>
                    )}
                  </div>
                  <h2
                    id="a1-update-dialog-title"
                    className="mt-0.5 text-[20px] font-bold leading-tight tracking-tight text-white"
                  >
                    {isMandatory ? 'Important Update Required' : 'New Version Available'}
                  </h2>
                </div>
              </div>

              {showLaterButton && (
                <button
                  type="button"
                  onClick={dismissForCurrentSession}
                  aria-label="Close update notification"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white/90 border border-white/20 hover:bg-white/25 active:scale-95 transition"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {/* Version Comparison Glass Card */}
            <div className="rounded-2xl bg-gradient-to-br from-rose-50/80 via-white to-slate-50/90 border border-red-100/80 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="rounded-xl bg-white/85 border border-slate-200/70 px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Current
                  </p>
                  <p className="mt-0.5 text-[15px] font-bold text-slate-700 tabular-nums">
                    v{installedInfo.versionName}
                  </p>
                  <p className="text-[11px] font-medium text-slate-400 tabular-nums">
                    Build {installedInfo.versionCode}
                  </p>
                </div>

                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-red-50 border border-red-100 text-[#DC2626]">
                  <ArrowRight className="h-4 w-4" />
                </div>

                <div className="rounded-xl bg-gradient-to-br from-red-50 to-white border border-red-200/80 px-3 py-2.5 shadow-sm">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
                      Latest
                    </p>
                    {formattedUpdatedDate && (
                      <span className="text-[9.5px] font-medium text-slate-400">
                        {formattedUpdatedDate}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[15px] font-extrabold text-[#B91C1C] tabular-nums">
                    v{remoteConfig.latestVersion}
                  </p>
                  <p className="text-[11px] font-semibold text-red-600/80 tabular-nums">
                    Build {remoteConfig.latestVersionCode}
                  </p>
                </div>
              </div>
            </div>

            {/* Release Notes */}
            {remoteConfig.releaseNotes.length > 0 && (
              <div className="rounded-2xl bg-white/80 border border-slate-200/75 p-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)]">
                <div className="flex items-center gap-1.5 mb-2.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#DC2626]" />
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                    What&apos;s New
                  </h3>
                </div>
                <ul className="space-y-2 max-h-36 overflow-y-auto pr-1">
                  {remoteConfig.releaseNotes.map((note, index) => (
                    <li
                      key={`${index}-${note.slice(0, 16)}`}
                      className="flex items-start gap-2.5 text-[13px] leading-snug text-slate-700"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#DC2626]" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Download / File Format Check Progress Panel */}
            {(stage === 'downloading' || stage === 'paused' || stage === 'verifying') && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl bg-red-50/70 border border-red-200/75 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-slate-800">
                    {stage === 'verifying'
                      ? 'Checking APK file…'
                      : stage === 'paused'
                        ? 'Download paused'
                        : 'Downloading APK update…'}
                  </span>
                  <span className="text-[13px] font-extrabold text-[#DC2626] tabular-nums">
                    {progressPercent}%
                  </span>
                </div>

                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-red-100">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-[#B91C1C]"
                    initial={{ width: '0%' }}
                    animate={{ width: `${Math.max(4, progressPercent)}%` }}
                    transition={{ ease: 'easeOut', duration: 0.2 }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11.5px] text-slate-500 tabular-nums">
                  <span className="truncate">
                    {totalBytes > 0
                      ? `${formatBytes(downloadedBytes)} / ${formatBytes(totalBytes)}`
                      : downloadedBytes > 0
                        ? `${formatBytes(downloadedBytes)} downloaded`
                        : statusNote || 'Preparing secure HTTPS stream…'}
                  </span>

                  {getNativeUpdaterBridge() && (stage === 'downloading' || stage === 'paused') && (
                    <button
                      type="button"
                      onClick={handlePauseResume}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 active:scale-95 transition"
                    >
                      {stage === 'paused' ? (
                        <>
                          <Play className="h-3 w-3 text-[#DC2626]" />
                          Resume
                        </>
                      ) : (
                        <>
                          <Pause className="h-3 w-3 text-slate-600" />
                          Pause
                        </>
                      )}
                    </button>
                  )}
                </div>
              </motion.div>
            )}

            {/* Android Permission Required Panel */}
            {stage === 'permission_required' && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl bg-amber-50/90 border border-amber-200/90 p-4 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <Settings className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-[12.5px] leading-relaxed text-amber-950">
                    <p className="font-bold">Install Permission Needed</p>
                    <p className="mt-0.5 text-amber-900/85">
                      Android requires enabling <strong>&ldquo;Allow from this source&rdquo;</strong> for A1 MOBILES to install the downloaded APK.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleOpenPermissionSettings}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-[13px] font-bold text-white shadow-sm hover:bg-amber-700 active:scale-[0.98] transition"
                >
                  <Settings className="h-4 w-4" />
                  Open Android Install Settings
                </button>
              </motion.div>
            )}

            {/* Ready to Install / Browser Downloaded Panel */}
            {(stage === 'ready_to_install' || stage === 'browser_downloaded') && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl bg-emerald-50/90 border border-emerald-200/85 p-4 space-y-2"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-[12.5px] leading-relaxed text-emerald-950">
                    <p className="font-bold">
                      {stage === 'ready_to_install'
                        ? 'APK Downloaded & Ready to Install'
                        : 'APK Download Started'}
                      {checkedApkSize ? ` (${checkedApkSize})` : ''}
                    </p>
                    <p className="mt-0.5 text-emerald-900/80">
                      {statusNote || 'Confirm installation on the Android prompt to complete the update.'}
                    </p>
                  </div>
                </div>

                {stage === 'browser_downloaded' && fallbackBrowserUrl && (
                  <a
                    href={fallbackBrowserUrl}
                    rel="noopener noreferrer"
                    download={`A1-MOBILES-v${remoteConfig.latestVersion}.apk`}
                    className="inline-flex items-center gap-1.5 text-[12px] font-bold text-emerald-700 hover:text-emerald-800 underline underline-offset-2"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Tap here if download didn&apos;t start automatically
                  </a>
                )}
              </motion.div>
            )}

            {/* Error State Panel */}
            {stage === 'error' && errorMsg && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
                  <div className="text-[12.5px] leading-relaxed text-red-950">
                    <p className="font-bold">Update Could Not Complete</p>
                    <p className="mt-0.5 text-red-800/90">{errorMsg}</p>
                  </div>
                </div>
                {fallbackBrowserUrl && (
                  <a
                    href={fallbackBrowserUrl}
                    rel="noopener noreferrer"
                    download={`A1-MOBILES-v${remoteConfig.latestVersion}.apk`}
                    className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#DC2626] hover:text-[#B91C1C] underline underline-offset-2"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Download APK directly via HTTPS
                  </a>
                )}
              </motion.div>
            )}

            {/* Data safety assurance */}
            <div className="flex items-center gap-2 px-1 text-[11.5px] text-slate-500">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#DC2626]" />
              <span>
                Secure HTTPS APK update. Your sales, service, attendance, and customer records stay intact.
              </span>
            </div>
          </div>

          {/* Action Footer */}
          <div className="border-t border-slate-200/70 bg-white/75 backdrop-blur-xl px-6 py-4 flex flex-col gap-2.5">
            {stage === 'ready_to_install' && getNativeUpdaterBridge() ? (
              <button
                type="button"
                onClick={launchNativeInstaller}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#DC2626] via-[#E11D48] to-[#B91C1C] px-5 py-3.5 text-[14.5px] font-bold text-white shadow-[0_12px_26px_-8px_rgba(220,38,38,0.6)] hover:brightness-105 active:scale-[0.985] transition"
              >
                <Download className="h-4 w-4" />
                Install Downloaded APK
              </button>
            ) : stage === 'permission_required' ? (
              <button
                type="button"
                onClick={launchNativeInstaller}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#DC2626] via-[#E11D48] to-[#B91C1C] px-5 py-3.5 text-[14.5px] font-bold text-white shadow-[0_12px_26px_-8px_rgba(220,38,38,0.6)] hover:brightness-105 active:scale-[0.985] transition"
              >
                <CheckCircle2 className="h-4 w-4" />
                I&apos;ve Allowed Permission — Continue Install
              </button>
            ) : stage === 'error' ? (
              <button
                type="button"
                onClick={handleRetry}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#DC2626] via-[#E11D48] to-[#B91C1C] px-5 py-3.5 text-[14.5px] font-bold text-white shadow-[0_12px_26px_-8px_rgba(220,38,38,0.6)] hover:brightness-105 active:scale-[0.985] transition"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Update
              </button>
            ) : (
              <button
                type="button"
                onClick={handleUpdateNow}
                disabled={isBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#DC2626] via-[#E11D48] to-[#B91C1C] px-5 py-3.5 text-[14.5px] font-bold text-white shadow-[0_12px_26px_-8px_rgba(220,38,38,0.6)] hover:brightness-105 active:scale-[0.985] disabled:opacity-65 disabled:cursor-not-allowed transition"
              >
                <Download className={`h-4 w-4 ${isBusy ? 'animate-bounce' : ''}`} />
                {stage === 'verifying'
                  ? 'Checking File…'
                  : stage === 'downloading'
                    ? `Downloading (${progressPercent}%)`
                    : stage === 'browser_downloaded'
                      ? 'Download APK Again'
                      : 'Update Now'}
              </button>
            )}

            {showLaterButton && (
              <button
                type="button"
                onClick={dismissForCurrentSession}
                className="w-full rounded-2xl bg-white/90 border border-slate-200/90 px-5 py-3 text-[13.5px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-800 active:scale-[0.99] transition"
              >
                Later
              </button>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
