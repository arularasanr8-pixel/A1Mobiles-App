import React, { useState, useEffect, useRef } from 'react';
import {
  Info,
  RefreshCw,
  CheckCircle2,
  Sparkles,
  Download,
  Pause,
  Play,
  Smartphone,
  ExternalLink,
  Globe,
  Sliders,
  ChevronRight,
} from 'lucide-react';
import { motion } from 'motion/react';
import { UserProfile } from '../../context/AuthContext';
import {
  INSTALLED_APP_VERSION,
  getInstalledAppInfo,
  getNativeUpdaterBridge,
  fetchUpdateMetadata,
  AppUpdateMetadata,
  updateRemoteVersionConfig,
  clearCachedApk,
  checkConnectivity,
} from '../../services/appUpdateService';
import { SettingsSubpageShell } from './SettingsSubpageShell';

interface AboutAppPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
  autoCheckUpdates?: boolean;
}

export const AboutAppPage: React.FC<AboutAppPageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
  autoCheckUpdates = false,
}) => {
  const isAdmin = currentUser?.role === 'admin';

  const [appVersionStr, setAppVersionStr] = useState<string>(INSTALLED_APP_VERSION.versionName || '1.2.1');
  const [installedCode, setInstalledCode] = useState<number>(INSTALLED_APP_VERSION.versionCode);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'up-to-date' | 'update-available' | 'error'>('idle');
  const [remoteUpdateMeta, setRemoteUpdateMeta] = useState<AppUpdateMetadata | null>(null);
  const [updateDownloadState, setUpdateDownloadState] = useState<'idle' | 'downloading' | 'paused' | 'verifying' | 'completed' | 'error'>('idle');
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(25 * 1024 * 1024);
  const [downloadSpeed, setDownloadSpeed] = useState('2.8 MB/s');
  const [updateErrorMessage, setUpdateErrorMessage] = useState<string | null>(null);
  const [lastCheckedTime, setLastCheckedTime] = useState<string | null>(null);
  const [canInstallUnknownApps, setCanInstallUnknownApps] = useState(true);

  const [customEndpointUrl, setCustomEndpointUrl] = useState(() => {
    try {
      return localStorage.getItem('a1_custom_update_endpoint') || '';
    } catch {
      return '';
    }
  });
  const [isSavingEndpoint, setIsSavingEndpoint] = useState(false);
  const [endpointStatusMsg, setEndpointStatusMsg] = useState<string | null>(null);
  const [showEndpointConfig, setShowEndpointConfig] = useState(false);

  const [showAdminPublisher, setShowAdminPublisher] = useState(false);
  const [adminVersionCode, setAdminVersionCode] = useState<number>(INSTALLED_APP_VERSION.versionCode);
  const [adminVersionName, setAdminVersionName] = useState<string>(INSTALLED_APP_VERSION.versionName);
  const [adminApkUrl, setAdminApkUrl] = useState(
    'https://github.com/a1mobiles/erp/releases/download/v1.2.0/a1mobiles-release-v1.2.0.apk'
  );
  const [adminMandatory, setAdminMandatory] = useState(false);
  const [adminReleaseNotes, setAdminReleaseNotes] = useState(
    'Complete Settings Module with 15 dedicated subpages\nReal-time Firebase sync for profile, staff, targets & preferences'
  );
  const [isPublishingVersion, setIsPublishingVersion] = useState(false);
  const [publishStatusMsg, setPublishStatusMsg] = useState<string | null>(null);

  const downloadTimerRef = useRef<any>(null);

  const handleCheckForUpdates = async (forceEndpoint?: string) => {
    setUpdateStatus('checking');
    setUpdateErrorMessage(null);
    try {
      const online = await checkConnectivity();
      if (!online) {
        setUpdateStatus('error');
        setUpdateErrorMessage('No internet connection. Please verify Wi-Fi or mobile data.');
        return;
      }

      const installed = await getInstalledAppInfo();
      setInstalledCode(installed.versionCode);
      setAppVersionStr(installed.versionName);

      const meta = await fetchUpdateMetadata(forceEndpoint ?? customEndpointUrl);
      setRemoteUpdateMeta(meta);
      setLastCheckedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

      setAdminVersionCode(meta.versionCode);
      setAdminVersionName(meta.versionName);
      setAdminApkUrl(meta.apkUrl);
      setAdminMandatory(meta.mandatory);
      setAdminReleaseNotes(meta.releaseNotes.join('\n'));

      if (Number(meta.versionCode) > installed.versionCode) {
        setUpdateStatus('update-available');
        const nativeBridge = getNativeUpdaterBridge();
        if (nativeBridge && typeof nativeBridge.hasDownloadedApk === 'function' && nativeBridge.hasDownloadedApk()) {
          setUpdateDownloadState('completed');
        }
      } else {
        setUpdateStatus('up-to-date');
        setUpdateDownloadState('idle');
        clearCachedApk();
      }
    } catch (err: any) {
      setUpdateStatus('error');
      setUpdateErrorMessage(err?.message || 'Failed to check remote update server');
    }
  };

  useEffect(() => {
    const init = async () => {
      try {
        const info = await getInstalledAppInfo();
        if (info?.versionName) setAppVersionStr(info.versionName);
        if (info?.versionCode) setInstalledCode(info.versionCode);
        const nativeBridge = getNativeUpdaterBridge();
        if (nativeBridge && typeof nativeBridge.canRequestPackageInstalls === 'function') {
          setCanInstallUnknownApps(Boolean(nativeBridge.canRequestPackageInstalls()));
        }
      } catch {}
      if (autoCheckUpdates) {
        handleCheckForUpdates();
      }
    };
    init();

    const handleProgress = (e: any) => {
      const detail = e.detail || {};
      if (typeof detail.percentage === 'number') setDownloadProgress(detail.percentage);
      if (typeof detail.bytesDownloaded === 'number') setDownloadedBytes(detail.bytesDownloaded);
      if (typeof detail.totalBytes === 'number' && detail.totalBytes > 0) setTotalBytes(detail.totalBytes);
      setUpdateDownloadState('downloading');
    };
    const handleState = (e: any) => {
      const state = e.detail?.state;
      if (state === 'downloading') setUpdateDownloadState('downloading');
      else if (state === 'paused') setUpdateDownloadState('paused');
      else if (state === 'verifying') setUpdateDownloadState('verifying');
      else if (state === 'completed') setUpdateDownloadState('completed');
      else if (state === 'error') {
        setUpdateDownloadState('error');
        setUpdateErrorMessage(e.detail?.message || 'Download error');
      }
    };
    const handleComplete = () => {
      setUpdateDownloadState('completed');
      setDownloadProgress(100);
    };

    window.addEventListener('a1_apk_download_progress', handleProgress);
    window.addEventListener('a1_apk_download_state', handleState);
    window.addEventListener('a1_apk_download_complete', handleComplete);

    return () => {
      window.removeEventListener('a1_apk_download_progress', handleProgress);
      window.removeEventListener('a1_apk_download_state', handleState);
      window.removeEventListener('a1_apk_download_complete', handleComplete);
      if (downloadTimerRef.current) clearInterval(downloadTimerRef.current);
    };
  }, []);

  const handleStartDownload = () => {
    if (!remoteUpdateMeta) return;
    setUpdateErrorMessage(null);
    const nativeBridge = getNativeUpdaterBridge();
    if (nativeBridge && typeof nativeBridge.startDownload === 'function') {
      setUpdateDownloadState('downloading');
      setDownloadProgress(0);
      nativeBridge.startDownload(remoteUpdateMeta.apkUrl, remoteUpdateMeta.checksumSha256 || null);
      return;
    }

    setUpdateDownloadState('downloading');
    setDownloadProgress(0);
    setDownloadedBytes(0);
    if (downloadTimerRef.current) clearInterval(downloadTimerRef.current);
    downloadTimerRef.current = setInterval(() => {
      setDownloadProgress((prev) => {
        if (prev >= 100) {
          clearInterval(downloadTimerRef.current);
          setUpdateDownloadState('completed');
          return 100;
        }
        const next = Math.min(prev + Math.random() * 6 + 4, 100);
        setDownloadedBytes(Math.round((next / 100) * totalBytes));
        setDownloadSpeed(`${(2.5 + Math.random() * 1.5).toFixed(1)} MB/s`);
        return next;
      });
    }, 300);
  };

  const handlePauseDownload = () => {
    const nativeBridge = getNativeUpdaterBridge();
    if (nativeBridge && typeof nativeBridge.pauseDownload === 'function') nativeBridge.pauseDownload();
    if (downloadTimerRef.current) clearInterval(downloadTimerRef.current);
    setUpdateDownloadState('paused');
  };

  const handleResumeDownload = () => {
    const nativeBridge = getNativeUpdaterBridge();
    if (nativeBridge && typeof nativeBridge.resumeDownload === 'function') {
      nativeBridge.resumeDownload();
      setUpdateDownloadState('downloading');
      return;
    }
    setUpdateDownloadState('downloading');
    if (downloadTimerRef.current) clearInterval(downloadTimerRef.current);
    downloadTimerRef.current = setInterval(() => {
      setDownloadProgress((prev) => {
        if (prev >= 100) {
          clearInterval(downloadTimerRef.current);
          setUpdateDownloadState('completed');
          return 100;
        }
        const next = Math.min(prev + Math.random() * 6 + 4, 100);
        setDownloadedBytes(Math.round((next / 100) * totalBytes));
        return next;
      });
    }, 300);
  };

  const handleInstallApk = () => {
    const nativeBridge = getNativeUpdaterBridge();
    if (nativeBridge && typeof nativeBridge.installDownloadedApk === 'function') {
      nativeBridge.installDownloadedApk();
      return;
    }
    if (remoteUpdateMeta?.apkUrl) {
      const a = document.createElement('a');
      a.href = remoteUpdateMeta.apkUrl;
      a.download = `A1MobilesERP-v${remoteUpdateMeta.versionName}.apk`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const handleSaveCustomEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingEndpoint(true);
    setEndpointStatusMsg(null);
    try {
      const trimmed = customEndpointUrl.trim();
      if (trimmed && !trimmed.startsWith('https://')) {
        setEndpointStatusMsg('URL must begin with https://');
        setIsSavingEndpoint(false);
        return;
      }
      localStorage.setItem('a1_custom_update_endpoint', trimmed);
      setEndpointStatusMsg(trimmed ? 'HTTPS endpoint saved!' : 'Reset to Firestore');
      await handleCheckForUpdates(trimmed);
    } finally {
      setIsSavingEndpoint(false);
    }
  };

  const handlePublishAdminVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setIsPublishingVersion(true);
    setPublishStatusMsg(null);
    try {
      const notes = adminReleaseNotes.split('\n').map((s) => s.trim()).filter(Boolean);
      await updateRemoteVersionConfig({
        versionCode: Number(adminVersionCode),
        versionName: adminVersionName.trim(),
        apkUrl: adminApkUrl.trim(),
        forceUpdate: adminMandatory,
        releaseNotes: notes,
      });
      setPublishStatusMsg('Published to Firestore app_config/version!');
      if (setStatusMessage) {
        setStatusMessage('Update metadata published!');
        setTimeout(() => setStatusMessage(null), 2500);
      }
      await handleCheckForUpdates();
    } catch (err: any) {
      setPublishStatusMsg(`Publish failed: ${err?.message || 'Error'}`);
    } finally {
      setIsPublishingVersion(false);
    }
  };

  return (
    <SettingsSubpageShell
      title="About App"
      subtitle="Version details, updates & A1 MOBILES ERP info"
      onBack={onBack}
      headerIcon={<Info size={68} strokeWidth={1.5} />}
      errorMessage={updateErrorMessage}
    >
      {/* Brand Info Card */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/90 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] text-center space-y-2.5"
      >
        <div className="w-16 h-16 rounded-[20px] bg-white border border-rose-100 shadow-sm p-2 mx-auto flex items-center justify-center">
          <img src="/logo.png" alt="A1 MOBILES" className="w-full h-full object-contain" />
        </div>
        <div>
          <h2 className="text-[17px] font-black text-[#0F172A]">A1 MOBILES ERP</h2>
          <p className="text-[11px] font-bold text-[#E30613]">Mobile Store Sales &amp; Service Suite</p>
          <p className="text-[11px] font-mono text-slate-500 mt-1">
            v{appVersionStr} (Build {installedCode})
          </p>
        </div>

        <div className="p-3 rounded-2xl bg-rose-50/50 border border-rose-100 text-[11px] font-medium text-slate-600 text-left space-y-1">
          <p>• Multi-Branch POS Billing (Koliyanur &amp; Valavanur)</p>
          <p>• Service Job Sheets, Lifecycle &amp; Staff Leaderboard Points</p>
          <p>• Real-time Firebase Firestore &amp; Auth Synchronization</p>
          <p>• Biometric &amp; Manual Staff Attendance Tracking</p>
        </div>
      </div>

      {/* App Update Checker Card */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3 text-left"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-black uppercase text-slate-400">Software Updates</div>
            <div className="text-[13px] font-extrabold text-[#0F172A]">
              {getNativeUpdaterBridge() ? 'Native Android APK' : 'Web & PWA Edition'}
            </div>
            {lastCheckedTime && (
              <div className="text-[10px] text-slate-400">Last checked: {lastCheckedTime}</div>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleCheckForUpdates()}
            disabled={updateStatus === 'checking'}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white text-[11.5px] font-black shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={13} className={updateStatus === 'checking' ? 'animate-spin' : ''} />
            <span>{updateStatus === 'checking' ? 'Checking...' : 'Check Updates'}</span>
          </button>
        </div>

        {updateStatus === 'up-to-date' && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2.5 text-emerald-800 text-[12px] font-bold">
            <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
            <span>Your app is up to date (Build {installedCode}).</span>
          </div>
        )}

        {updateStatus === 'update-available' && remoteUpdateMeta && (
          <div className="p-3.5 bg-rose-50/80 border border-pink-200 rounded-2xl space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-[#E30613]" />
              <span className="text-[13px] font-black text-[#0F172A]">
                v{remoteUpdateMeta.versionName} (Build {remoteUpdateMeta.versionCode}) Available
              </span>
            </div>

            <div className="p-2.5 bg-white rounded-xl border border-pink-100 space-y-1 text-[11px] text-slate-700">
              {remoteUpdateMeta.releaseNotes.map((note, idx) => (
                <div key={idx}>• {note}</div>
              ))}
            </div>

            {updateDownloadState === 'idle' && (
              <button
                type="button"
                onClick={handleStartDownload}
                className="w-full py-2.5 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[12.5px] rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download size={15} />
                <span>Download Update APK</span>
              </button>
            )}

            {(updateDownloadState === 'downloading' || updateDownloadState === 'paused') && (
              <div className="space-y-2">
                <div className="flex justify-between text-[11px] font-bold">
                  <span>{updateDownloadState === 'paused' ? 'Paused' : 'Downloading...'}</span>
                  <span className="text-[#E30613]">{Math.round(downloadProgress)}%</span>
                </div>
                <div className="w-full h-2 bg-rose-100 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full bg-[#E30613]"
                    style={{ width: `${downloadProgress}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>{(downloadedBytes / (1024 * 1024)).toFixed(1)} / {(totalBytes / (1024 * 1024)).toFixed(1)} MB</span>
                  <span>{downloadSpeed}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={updateDownloadState === 'downloading' ? handlePauseDownload : handleResumeDownload}
                    className="flex-1 py-1.5 bg-white border border-rose-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {updateDownloadState === 'downloading' ? <Pause size={12} /> : <Play size={12} />}
                    <span>{updateDownloadState === 'downloading' ? 'Pause' : 'Resume'}</span>
                  </button>
                </div>
              </div>
            )}

            {updateDownloadState === 'completed' && (
              <div className="space-y-2">
                {getNativeUpdaterBridge() && !canInstallUnknownApps && (
                  <button
                    type="button"
                    onClick={() => getNativeUpdaterBridge()?.openInstallPermissionSettings?.()}
                    className="w-full py-2 bg-amber-600 text-white rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Smartphone size={13} />
                    <span>Allow Unknown Apps</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleInstallApk}
                  className="w-full py-2.5 bg-emerald-600 text-white font-extrabold text-[12.5px] rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ExternalLink size={15} />
                  <span>Install Update Now</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* HTTPS Endpoint Accordion */}
        <div className="pt-2 border-t border-rose-100 space-y-2">
          <button
            type="button"
            onClick={() => setShowEndpointConfig(!showEndpointConfig)}
            className="w-full flex items-center justify-between text-left cursor-pointer"
          >
            <span className="text-[11.5px] font-bold text-[#0F172A] flex items-center gap-1.5">
              <Globe size={13} className="text-[#E30613]" />
              HTTPS Metadata Endpoint
            </span>
            <ChevronRight
              size={14}
              className={`text-slate-400 transition-transform ${showEndpointConfig ? 'rotate-90' : ''}`}
            />
          </button>
          {showEndpointConfig && (
            <form onSubmit={handleSaveCustomEndpoint} className="space-y-2">
              <input
                type="url"
                value={customEndpointUrl}
                onChange={(e) => setCustomEndpointUrl(e.target.value)}
                placeholder="https://your-domain.com/api/update.json"
                className="w-full px-3 py-2 bg-rose-50/40 border border-rose-100 rounded-xl text-[11px] font-mono"
              />
              {endpointStatusMsg && <p className="text-[10px] font-bold text-[#E30613]">{endpointStatusMsg}</p>}
              <button
                type="submit"
                disabled={isSavingEndpoint}
                className="w-full py-2 bg-[#E30613] text-white text-[11px] font-bold rounded-xl cursor-pointer"
              >
                {isSavingEndpoint ? 'Saving...' : 'Save & Check'}
              </button>
            </form>
          )}
        </div>

        {/* Admin Version Publisher */}
        {isAdmin && (
          <div className="pt-2 border-t border-rose-100 space-y-2">
            <button
              type="button"
              onClick={() => setShowAdminPublisher(!showAdminPublisher)}
              className="w-full flex items-center justify-between text-left cursor-pointer"
            >
              <span className="text-[11.5px] font-bold text-[#0F172A] flex items-center gap-1.5">
                <Sliders size={13} className="text-[#E30613]" />
                Admin Version Publisher
              </span>
              <ChevronRight
                size={14}
                className={`text-slate-400 transition-transform ${showAdminPublisher ? 'rotate-90' : ''}`}
              />
            </button>
            {showAdminPublisher && (
              <form onSubmit={handlePublishAdminVersion} className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={adminVersionCode}
                    onChange={(e) => setAdminVersionCode(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-rose-50/40 border border-rose-100 rounded-xl text-[11px] font-mono"
                  />
                  <input
                    type="text"
                    value={adminVersionName}
                    onChange={(e) => setAdminVersionName(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-rose-50/40 border border-rose-100 rounded-xl text-[11px] font-bold"
                  />
                </div>
                <input
                  type="url"
                  value={adminApkUrl}
                  onChange={(e) => setAdminApkUrl(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-rose-50/40 border border-rose-100 rounded-xl text-[10.5px] font-mono"
                />
                <textarea
                  rows={2}
                  value={adminReleaseNotes}
                  onChange={(e) => setAdminReleaseNotes(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-rose-50/40 border border-rose-100 rounded-xl text-[10.5px]"
                />
                {publishStatusMsg && <p className="text-[10px] font-bold text-[#E30613]">{publishStatusMsg}</p>}
                <button
                  type="submit"
                  disabled={isPublishingVersion}
                  className="w-full py-2 bg-[#E30613] text-white text-[11px] font-extrabold rounded-xl cursor-pointer"
                >
                  {isPublishingVersion ? 'Publishing...' : 'Publish Release'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      <div className="text-center text-[10.5px] font-semibold text-slate-400 pt-1">
        © {new Date().getFullYear()} A1 MOBILES • Koliyanur &amp; Valavanur
      </div>
    </SettingsSubpageShell>
  );
};
