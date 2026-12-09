import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Settings as SettingsIcon,
  Bell,
  User,
  ChevronRight,
  Camera,
  Lock,
  Store,
  Users,
  MapPin,
  Cloud,
  HelpCircle,
  Info,
  LogOut,
  Check,
  ShieldCheck,
  CheckCircle2,
  Target,
  MessageSquare,
  Headphones,
  Star,
  Pencil,
  Palette,
  BarChart2,
  Database,
  Download,
  Upload,
  Trash2,
  ShieldAlert
} from 'lucide-react';
import { UserProfile } from '../context/AuthContext';
import { useRealtimeData } from '../context/RealtimeDataContext';
import { SyncStatusBadge } from './SyncStatusBadge';
import { ProfilePhotoModal } from './ProfilePhotoModal';
import {
  formatBranchLabel,
  getStaffCutout,
  StaffDirectoryRecord,
} from './settings/SettingsSubpageShell';
import { MyProfilePage } from './settings/MyProfilePage';
import { ChangePasswordPage } from './settings/ChangePasswordPage';
import { BranchDetailsPage } from './settings/BranchDetailsPage';
import { RolePermissionsPage } from './settings/RolePermissionsPage';
import { ShopDetailsPage } from './settings/ShopDetailsPage';
import { StaffManagementPage } from './settings/StaffManagementPage';
import { TargetsIncentivesPage } from './settings/TargetsIncentivesPage';
import { NotificationsSettingsPage } from './settings/NotificationsSettingsPage';
import { AppThemePage } from './settings/AppThemePage';
import { FontDisplayPage } from './settings/FontDisplayPage';
import { SyncBackupPage } from './settings/SyncBackupPage';
import { DataManagementPage } from './settings/DataManagementPage';
import { HelpGuidePage } from './settings/HelpGuidePage';
import { ContactSupportPage } from './settings/ContactSupportPage';
import { RateAppPage } from './settings/RateAppPage';
import { AboutAppPage } from './settings/AboutAppPage';
import { INSTALLED_APP_VERSION, getInstalledAppInfo } from '../services/appUpdateService';
import {
  DEFAULT_FONT_SCALE,
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  decreaseFontScale,
  getSavedFontScale,
  increaseFontScale,
  resetFontScale,
  subscribeFontScale,
} from '../utils/fontScale';

const logoUrl = '/logo.png';

type SettingsSubpageKey =
  | null
  | 'my-profile'
  | 'change-password'
  | 'branch-details'
  | 'role-permissions'
  | 'shop-details'
  | 'staff-management'
  | 'targets-incentives'
  | 'notifications'
  | 'app-theme'
  | 'font-display'
  | 'sync-backup'
  | 'data-management-backup'
  | 'data-management-restore'
  | 'data-management-clear'
  | 'help-guide'
  | 'contact-support'
  | 'rate-app'
  | 'about-app'
  | 'about-app-updates';

function resolveDesignation(user: UserProfile | null, directory: StaffDirectoryRecord[]): string {
  if (!user) return 'Staff Member';
  const explicit = (user as any).designation;
  if (explicit && typeof explicit === 'string' && explicit.trim()) return explicit.trim();

  const staffKey = (user.staffId || user.id || '').toUpperCase();
  const nameLower = (user.name || '').toLowerCase();
  const match = directory.find(
    (s) =>
      s.staffId.toUpperCase() === staffKey ||
      s.id.toUpperCase() === staffKey ||
      (nameLower && s.name.toLowerCase() === nameLower) ||
      (nameLower.includes('lokesh') && s.name.toLowerCase() === 'logesh')
  );
  if (match?.designation) return match.designation;
  return user.role === 'admin' ? 'Store Manager' : 'Service Technician';
}

interface SettingsPageProps {
  currentUser: UserProfile | null;
  setCurrentUser?: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  onBack: () => void;
  onNavigate?: (tab: string) => void;
  onLogout: () => void;
  setStatusMessage?: (msg: string | null) => void;
  unreadCount?: number;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  currentUser,
  setCurrentUser,
  onBack,
  onNavigate,
  onLogout,
  setStatusMessage,
}) => {
  const [activeSubpage, setActiveSubpage] = useState<SettingsSubpageKey>(null);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [appVersionInfo, setAppVersionInfo] = useState({
    versionName: INSTALLED_APP_VERSION.versionName,
    versionCode: INSTALLED_APP_VERSION.versionCode,
  });
  const { staffDirectory, batchSaveUserProfile } = useRealtimeData();

  useEffect(() => {
    let active = true;
    getInstalledAppInfo()
      .then((info) => {
        if (active && info) {
          setAppVersionInfo({
            versionName: info.versionName || INSTALLED_APP_VERSION.versionName,
            versionCode: info.versionCode || INSTALLED_APP_VERSION.versionCode,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // App-wide Font Size Scale (80% - 130%) synced with all pages
  const [fontScalePercent, setFontScalePercent] = useState<number>(() => getSavedFontScale());

  useEffect(() => {
    return subscribeFontScale((nextScale) => {
      setFontScalePercent(nextScale);
    });
  }, []);

  const handleDecreaseAppFont = () => {
    const next = decreaseFontScale();
    setFontScalePercent(next);
    if (setStatusMessage) {
      setStatusMessage(`App font size: ${next}%`);
      setTimeout(() => setStatusMessage(null), 1800);
    }
  };

  const handleIncreaseAppFont = () => {
    const next = increaseFontScale();
    setFontScalePercent(next);
    if (setStatusMessage) {
      setStatusMessage(`App font size: ${next}%`);
      setTimeout(() => setStatusMessage(null), 1800);
    }
  };

  const handleResetAppFont = () => {
    const next = resetFontScale();
    setFontScalePercent(next);
    if (setStatusMessage) {
      setStatusMessage(`App font size reset to ${next}%`);
      setTimeout(() => setStatusMessage(null), 1800);
    }
  };

  // Notifications functional toggle - persisted in localStorage & Firestore
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('a1_notifications_enabled');
      return stored !== null ? stored === 'true' : true;
    } catch {
      return true;
    }
  });

  const updateMasterNotifications = async (next: boolean) => {
    setNotificationsEnabled(next);
    try {
      localStorage.setItem('a1_notifications_enabled', String(next));
    } catch {}
    const staffId = (currentUser?.staffId || currentUser?.id || '').toUpperCase();
    if (staffId) {
      try {
        await batchSaveUserProfile(staffId, {
          notificationPrefs: { master: next },
        });
      } catch {}
    }
    if (setStatusMessage) {
      setStatusMessage(next ? 'Notifications turned ON' : 'Notifications muted');
      setTimeout(() => setStatusMessage(null), 2500);
    }
  };

  const openSubpage = (key: SettingsSubpageKey) => {
    setActiveSubpage(key);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const returnToSettings = () => {
    setActiveSubpage(null);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  // Dynamic User Details (Never hardcoded)
  const userStaffId = (currentUser?.staffId || currentUser?.id || 'STF000').toUpperCase();
  const userName = currentUser?.name || 'User';
  const userBranch = formatBranchLabel(currentUser?.branch);
  const userDesignation = resolveDesignation(currentUser, staffDirectory);

  // Render the dedicated Settings Subpage when selected
  if (activeSubpage === 'my-profile') {
    return (
      <MyProfilePage
        currentUser={currentUser}
        setCurrentUser={setCurrentUser}
        onBack={returnToSettings}
        onNavigate={onNavigate}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'change-password') {
    return (
      <ChangePasswordPage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'branch-details') {
    return (
      <BranchDetailsPage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'role-permissions') {
    return (
      <RolePermissionsPage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'shop-details') {
    return (
      <ShopDetailsPage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'staff-management') {
    return (
      <StaffManagementPage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'targets-incentives') {
    return (
      <TargetsIncentivesPage
        currentUser={currentUser}
        onBack={returnToSettings}
        onNavigate={onNavigate}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'notifications') {
    return (
      <NotificationsSettingsPage
        currentUser={currentUser}
        notificationsEnabled={notificationsEnabled}
        onToggleMasterNotifications={updateMasterNotifications}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'app-theme') {
    return (
      <AppThemePage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'font-display') {
    return (
      <FontDisplayPage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'sync-backup') {
    return (
      <SyncBackupPage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (
    activeSubpage === 'data-management-backup' ||
    activeSubpage === 'data-management-restore' ||
    activeSubpage === 'data-management-clear'
  ) {
    const initialTab =
      activeSubpage === 'data-management-restore'
        ? 'restore'
        : activeSubpage === 'data-management-clear'
        ? 'clear'
        : 'backup';
    return (
      <DataManagementPage
        currentUser={currentUser}
        initialTab={initialTab}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'help-guide') {
    return <HelpGuidePage onBack={returnToSettings} />;
  }
  if (activeSubpage === 'contact-support') {
    return (
      <ContactSupportPage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'rate-app') {
    return (
      <RateAppPage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
      />
    );
  }
  if (activeSubpage === 'about-app' || activeSubpage === 'about-app-updates') {
    return (
      <AboutAppPage
        currentUser={currentUser}
        onBack={returnToSettings}
        setStatusMessage={setStatusMessage}
        autoCheckUpdates={activeSubpage === 'about-app-updates'}
      />
    );
  }

  return (
    <div
      id="settings-page-root"
      className="w-full min-h-screen bg-gradient-to-b from-[#FFEAF1] via-[#FFF4F8] to-[#FCEAF0] text-[#0F172A] select-none flex flex-col relative font-sans overflow-x-clip"
    >
      {/* MAIN MOBILE CONTAINER */}
      <div className="w-full max-w-[430px] mx-auto pb-28 pl-0 mt-[14px] relative">
        {/* ========================================================= */}
        {/* 1. RED & LIGHT PINK LIQUID GLASS HEADER WITH ORIGINAL LOGO */}
        {/* ========================================================= */}
        <header
          id="settings-header-banner"
          className="relative w-full h-[152px] bg-gradient-to-r from-[#D31027] via-[#E30613] to-[#F43F6E] overflow-hidden select-none"
        >
          <svg
            viewBox="0 0 430 152"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <linearGradient id="settingsWaveLeft" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <stop offset="55%" stopColor="#FFD6E2" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#FF9BB8" stopOpacity="0.45" />
              </linearGradient>
              <linearGradient id="settingsWaveRight" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#FF85A9" stopOpacity="0.06" />
              </linearGradient>
            </defs>
            <path
              d="M0,0 L165,0 C145,55 125,85 110,125 C95,148 55,152 0,152 Z"
              fill="url(#settingsWaveLeft)"
            />
            <path
              d="M125,0 L240,0 C205,42 185,95 160,152 L92,152 C110,100 132,48 125,0 Z"
              fill="url(#settingsWaveRight)"
            />
            <path
              d="M250,0 L430,0 L430,110 C360,92 315,48 250,0 Z"
              fill="rgba(255,255,255,0.12)"
            />
          </svg>

          {/* Decorative Translucent Gear Icons on Top-Right */}
          <div className="absolute -top-2 right-1.5 pointer-events-none opacity-35">
            <SettingsIcon className="w-[62px] h-[62px] text-white" strokeWidth={1.6} />
          </div>
          <div className="absolute top-9 right-9 pointer-events-none opacity-25">
            <SettingsIcon className="w-[34px] h-[34px] text-white" strokeWidth={1.7} />
          </div>

          {/* Header Content Row */}
          <div className="relative z-10 flex items-center justify-between px-3.5 pt-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onBack}
                className="w-10 h-10 rounded-[14px] bg-white/95 hover:bg-white active:scale-95 transition-all shadow-[0_4px_14px_rgba(227,6,19,0.18)] border border-white flex items-center justify-center text-[#E30613] cursor-pointer shrink-0"
                title="Back"
                aria-label="Back"
              >
                <ArrowLeft size={20} strokeWidth={2.6} />
              </button>

              <img
                src={logoUrl}
                alt="A1 MOBILES"
                className="h-12 w-auto object-contain shrink-0 drop-shadow-[0_1px_2px_rgba(255,255,255,0.8)]"
              />

              <div className="text-left pl-1 min-w-0">
                <h1 className="text-[22px] font-black text-white tracking-tight leading-none drop-shadow-[0_1px_4px_rgba(153,0,20,0.3)]">
                  Settings
                </h1>
                <p className="text-[11px] font-medium text-white/95 mt-1 leading-tight tracking-tight truncate">
                  Manage your account and app
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* ========================================================= */}
        {/* 2. STAFF PROFILE CARD (Overlapping header bottom)         */}
        {/* ========================================================= */}
        <div className="px-3 -mt-[56px] relative z-20 space-y-3.5">
          <section
            id="settings-profile-card"
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-full bg-white/88 border border-white rounded-[24px] p-3.5 shadow-[0_10px_28px_rgba(227,6,19,0.10)]"
          >
            <div className="flex items-center justify-between gap-2.5">
              {/* Left: Circular Profile Photo + Camera Badge */}
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="relative shrink-0">
                  <div className="w-[74px] h-[74px] rounded-full p-[3px] bg-white shadow-[0_4px_14px_rgba(227,6,19,0.15)]">
                    <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-[#FDE047] to-[#FACC15]">
                      <img
                        src={getStaffCutout(currentUser)}
                        alt={userName}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPhotoModalOpen(true)}
                    className="absolute bottom-0 right-0 w-7 h-7 rounded-[10px] bg-gradient-to-br from-[#FF2D55] to-[#E30613] text-white flex items-center justify-center shadow-md border-2 border-white hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                    title="Change Profile Photo"
                    aria-label="Change Profile Photo"
                  >
                    <Camera size={13} strokeWidth={2.5} />
                  </button>
                </div>

                {/* Middle: Name + Verified Badge, Staff ID, Role, Branch */}
                <div className="min-w-0 flex-1 text-left">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[18px] font-black text-[#0F172A] tracking-tight leading-none truncate">
                      {userName}
                    </h2>
                    <svg
                      viewBox="0 0 24 24"
                      className="w-[17px] h-[17px] shrink-0"
                      aria-label="Verified"
                    >
                      <path
                        fill="#FBBF24"
                        d="M12 1.75l2.38 1.54 2.83-.28 1.15 2.6 2.6 1.15-.28 2.83L22.25 12l-1.54 2.38.28 2.83-2.6 1.15-1.15 2.6-2.83-.28L12 22.25l-2.38-1.54-2.83.28-1.15-2.6-2.6-1.15.28-2.83L1.75 12l1.54-2.38-.28-2.83 2.6-1.15 1.15-2.6 2.83.28L12 1.75z"
                      />
                      <path
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M8.5 12.2l2.3 2.3 4.7-4.8"
                      />
                    </svg>
                  </div>

                  <div className="text-[11.5px] font-extrabold text-[#1E293B] tracking-wide mt-1 leading-none">
                    {userStaffId}
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#475569] mt-1.5 leading-none">
                    <User size={13} className="text-[#64748B] shrink-0" strokeWidth={2.2} />
                    <span className="truncate">{userDesignation}</span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#475569] mt-1 leading-none">
                    <MapPin size={13} className="text-[#64748B] shrink-0" strokeWidth={2.2} />
                    <span className="truncate">{userBranch}</span>
                  </div>
                </div>
              </div>

              {/* Right: Edit Profile Pill Button */}
              <button
                type="button"
                onClick={() => openSubpage('my-profile')}
                className="px-2.5 py-1.5 rounded-full border border-[#F43F5E]/65 bg-white hover:bg-rose-50 active:scale-95 transition-all text-[#E30613] text-[10.5px] font-bold flex items-center gap-1 shadow-2xs shrink-0 cursor-pointer"
              >
                <Pencil size={11} strokeWidth={2.4} />
                <span>Edit Profile</span>
              </button>
            </div>
          </section>

          {/* ========================================================= */}
          {/* 3. ACCOUNT SECTION (4 Pastel Glass Cards)                 */}
          {/* ========================================================= */}
          <section className="space-y-1.5">
            <div className="flex items-center gap-1.5 px-1 text-left">
              <User size={15} className="text-[#E30613]" strokeWidth={2.4} />
              <h3 className="text-[13.5px] font-extrabold text-[#B91C1C] tracking-tight">
                Account
              </h3>
            </div>

            <div
              style={{
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
              }}
              className="bg-white/68 border border-white/95 rounded-[22px] p-2 shadow-[0_6px_20px_rgba(244,114,182,0.10)]"
            >
              <div className="grid grid-cols-4 gap-2">
                {/* 1. My Profile */}
                <button
                  type="button"
                  onClick={() => openSubpage('my-profile')}
                  className="bg-gradient-to-b from-[#F0F7FF] to-[#E1EFFE] hover:brightness-98 active:scale-95 transition-all border border-[#BFDBFE]/60 rounded-[16px] px-1.5 py-2.5 flex flex-col items-center justify-center text-center shadow-[0_2px_8px_rgba(37,99,235,0.06)] cursor-pointer h-[78px]"
                >
                  <User size={21} className="text-[#2563EB] mb-1.5" strokeWidth={2.2} />
                  <span className="text-[10.5px] font-extrabold text-[#0F172A] leading-tight">
                    My Profile
                  </span>
                </button>

                {/* 2. Change Password */}
                <button
                  type="button"
                  onClick={() => openSubpage('change-password')}
                  className="bg-gradient-to-b from-[#FFF1F5] to-[#FFE4EC] hover:brightness-98 active:scale-95 transition-all border border-[#FECDD3]/70 rounded-[16px] px-1.5 py-2.5 flex flex-col items-center justify-center text-center shadow-[0_2px_8px_rgba(227,6,19,0.06)] cursor-pointer h-[78px]"
                >
                  <Lock size={20} className="text-[#E30613] mb-1.5" strokeWidth={2.2} />
                  <span className="text-[10.5px] font-extrabold text-[#0F172A] leading-tight">
                    Change<br />Password
                  </span>
                </button>

                {/* 3. Branch Details */}
                <button
                  type="button"
                  onClick={() => openSubpage('branch-details')}
                  className="bg-gradient-to-b from-[#F5F3FF] to-[#EDE9FE] hover:brightness-98 active:scale-95 transition-all border border-[#DDD6FE]/70 rounded-[16px] px-1.5 py-2.5 flex flex-col items-center justify-center text-center shadow-[0_2px_8px_rgba(147,51,234,0.06)] cursor-pointer h-[78px]"
                >
                  <Store size={20} className="text-[#9333EA] mb-1.5" strokeWidth={2.2} />
                  <span className="text-[10.5px] font-extrabold text-[#0F172A] leading-tight">
                    Branch<br />Details
                  </span>
                </button>

                {/* 4. Role & Permissions */}
                <button
                  type="button"
                  onClick={() => openSubpage('role-permissions')}
                  className="bg-gradient-to-b from-[#F0FDF4] to-[#DCFCE7] hover:brightness-98 active:scale-95 transition-all border border-[#BBF7D0]/70 rounded-[16px] px-1.5 py-2.5 flex flex-col items-center justify-center text-center shadow-[0_2px_8px_rgba(22,163,74,0.06)] cursor-pointer h-[78px]"
                >
                  <ShieldCheck size={20} className="text-[#16A34A] mb-1.5" strokeWidth={2.2} />
                  <span className="text-[10.5px] font-extrabold text-[#0F172A] leading-tight">
                    Role &amp;<br />Permissions
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* ========================================================= */}
          {/* 4. BUSINESS SECTION (3 Stacked Rows)                      */}
          {/* ========================================================= */}
          <section className="space-y-1.5">
            <div className="flex items-center gap-1.5 px-1 text-left">
              <BarChart2 size={15} className="text-[#E30613]" strokeWidth={2.6} />
              <h3 className="text-[13.5px] font-extrabold text-[#B91C1C] tracking-tight">
                Business
              </h3>
            </div>

            <div
              style={{
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
              }}
              className="bg-white/80 border border-white/95 rounded-[22px] shadow-[0_6px_22px_rgba(244,114,182,0.10)] divide-y divide-rose-100/80 overflow-hidden"
            >
              {/* Row 1: Shop Details */}
              <button
                type="button"
                onClick={() => openSubpage('shop-details')}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-rose-50/40 active:bg-rose-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-[#FFE4E9] text-[#E30613] flex items-center justify-center shrink-0">
                    <Store size={19} strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-[#0F172A] leading-tight">
                      Shop Details
                    </div>
                    <div className="text-[10.5px] font-medium text-[#64748B] mt-0.5 truncate">
                      A1 MOBILES, Logo, Address, GST (Optional)
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} className="text-[#E30613] shrink-0" strokeWidth={2.4} />
              </button>

              {/* Row 2: Staff Management */}
              <button
                type="button"
                onClick={() => openSubpage('staff-management')}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-rose-50/40 active:bg-rose-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-[#FFE4E9] text-[#E30613] flex items-center justify-center shrink-0">
                    <Users size={19} strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-[#0F172A] leading-tight">
                      Staff Management
                    </div>
                    <div className="text-[10.5px] font-medium text-[#64748B] mt-0.5 truncate">
                      Add / Update / Manage Staff
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} className="text-[#E30613] shrink-0" strokeWidth={2.4} />
              </button>

              {/* Row 3: Targets & Incentives */}
              <button
                type="button"
                onClick={() => openSubpage('targets-incentives')}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-rose-50/40 active:bg-rose-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-[#FFE4E9] text-[#E30613] flex items-center justify-center shrink-0">
                    <Target size={19} strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-[#0F172A] leading-tight">
                      Targets &amp; Incentives
                    </div>
                    <div className="text-[10.5px] font-medium text-[#64748B] mt-0.5 truncate">
                      Set monthly targets and view progress
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} className="text-[#E30613] shrink-0" strokeWidth={2.4} />
              </button>
            </div>
          </section>

          {/* ========================================================= */}
          {/* 5. APP SETTINGS SECTION (4 Stacked Rows)                  */}
          {/* ========================================================= */}
          <section className="space-y-1.5">
            <div className="flex items-center gap-1.5 px-1 text-left">
              <SettingsIcon size={15} className="text-[#E30613]" strokeWidth={2.4} />
              <h3 className="text-[13.5px] font-extrabold text-[#B91C1C] tracking-tight">
                App Settings
              </h3>
            </div>

            <div
              style={{
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
              }}
              className="bg-white/80 border border-white/95 rounded-[22px] shadow-[0_6px_22px_rgba(244,114,182,0.10)] divide-y divide-rose-100/80 overflow-hidden"
            >
              {/* Row 1: Notifications with Toggle */}
              <div className="w-full px-3.5 py-3 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => openSubpage('notifications')}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full bg-[#FEF3C7] text-[#F59E0B] flex items-center justify-center shrink-0">
                    <Bell size={19} strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-[#0F172A] leading-tight">
                      Notifications
                    </div>
                    <div className="text-[10.5px] font-medium text-[#64748B] mt-0.5 truncate">
                      Service, Sales, Target and Updates
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationsEnabled}
                  aria-label="Toggle Notifications"
                  onClick={() => updateMasterNotifications(!notificationsEnabled)}
                  className={`w-[50px] h-[26px] rounded-full p-[3px] transition-colors duration-200 flex items-center shrink-0 cursor-pointer shadow-inner ${
                    notificationsEnabled ? 'bg-[#E30613]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                      notificationsEnabled ? 'translate-x-[24px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Row 2: App Theme */}
              <button
                type="button"
                onClick={() => openSubpage('app-theme')}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-rose-50/40 active:bg-rose-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-[#FFE4E9] text-[#E30613] flex items-center justify-center shrink-0">
                    <Palette size={19} strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-[#0F172A] leading-tight">
                      App Theme
                    </div>
                    <div className="text-[10.5px] font-medium text-[#64748B] mt-0.5 truncate">
                      Light • Pink (Default)
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} className="text-[#E30613] shrink-0" strokeWidth={2.4} />
              </button>

              {/* Row 3: Font & Display + Quick App Font Size A- / A+ */}
              <div className="w-full px-3.5 py-3 flex flex-col gap-2.5 text-left">
                <button
                  type="button"
                  onClick={() => openSubpage('font-display')}
                  className="w-full flex items-center justify-between gap-3 hover:opacity-85 active:opacity-75 transition-opacity text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-full bg-[#FFE4E9] text-[#E30613] flex items-center justify-center shrink-0">
                      <span className="text-[14px] font-black tracking-tighter leading-none">
                        AA
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-extrabold text-[#0F172A] leading-tight">
                        Font &amp; Display
                      </div>
                      <div className="text-[10.5px] font-medium text-[#64748B] mt-0.5 truncate">
                        All pages font size: {fontScalePercent}%
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-[#E30613] shrink-0" strokeWidth={2.4} />
                </button>

                {/* Inline App-Wide Font Size Increase / Decrease Stepper */}
                <div className="flex items-center justify-between gap-2 pl-[52px]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDecreaseAppFont}
                      disabled={fontScalePercent <= MIN_FONT_SCALE}
                      aria-label="Decrease app font size"
                      className="min-w-[42px] h-9 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 active:scale-95 text-[#E30613] border border-rose-200/80 font-black text-[12px] flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      A−
                    </button>
                    <button
                      type="button"
                      onClick={handleResetAppFont}
                      disabled={fontScalePercent === DEFAULT_FONT_SCALE}
                      title="Reset font size to 100%"
                      className="min-w-[54px] h-9 px-2 rounded-xl bg-white border border-rose-100 text-[#0F172A] font-extrabold text-[12px] flex items-center justify-center transition-all cursor-pointer disabled:cursor-default"
                    >
                      {fontScalePercent}%
                    </button>
                    <button
                      type="button"
                      onClick={handleIncreaseAppFont}
                      disabled={fontScalePercent >= MAX_FONT_SCALE}
                      aria-label="Increase app font size"
                      className="min-w-[42px] h-9 px-2.5 rounded-xl bg-[#E30613] hover:bg-[#c80510] active:scale-95 text-white border border-[#E30613] font-black text-[13px] flex items-center justify-center shadow-xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      A+
                    </button>
                  </div>

                  {fontScalePercent !== DEFAULT_FONT_SCALE && (
                    <button
                      type="button"
                      onClick={handleResetAppFont}
                      className="px-2.5 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Row 4: Sync & Backup */}
              <button
                type="button"
                onClick={() => openSubpage('sync-backup')}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-rose-50/40 active:bg-rose-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-[#FFE4E9] text-[#E30613] flex items-center justify-center shrink-0">
                    <Cloud size={19} strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-[#0F172A] leading-tight">
                      Sync &amp; Backup
                    </div>
                    <div className="text-[10.5px] font-medium text-[#64748B] mt-0.5 truncate">
                      Backup data and sync with Firebase
                    </div>
                  </div>
                </div>

                <SyncStatusBadge variant="compact" />
              </button>
            </div>
          </section>

          {/* ========================================================= */}
          {/* 5B. DATA MANAGEMENT SECTION (Backup, Restore & Clear Data) */}
          {/* ========================================================= */}
          <section id="settings-data-management-section" className="space-y-1.5">
            <div className="flex items-center justify-between px-1 text-left">
              <div className="flex items-center gap-1.5">
                <Database size={15} className="text-[#E30613]" strokeWidth={2.4} />
                <h3 className="text-[13.5px] font-extrabold text-[#B91C1C] tracking-tight">
                  Data Management
                </h3>
              </div>
              {currentUser?.role === 'admin' && (
                <span className="text-[9.5px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100/90 text-[#E30613] border border-rose-200">
                  Admin Controls
                </span>
              )}
            </div>

            <div
              style={{
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
              }}
              className="bg-white/80 border border-white/95 rounded-[22px] shadow-[0_6px_22px_rgba(244,114,182,0.10)] divide-y divide-rose-100/80 overflow-hidden"
            >
              {/* Option 1: Backup Data */}
              <button
                type="button"
                onClick={() => openSubpage('data-management-backup')}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-rose-50/40 active:bg-rose-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center shrink-0">
                    <Download size={19} strokeWidth={2.3} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-[#0F172A] leading-tight">
                      Backup Data
                    </div>
                    <div className="text-[10.5px] font-medium text-[#64748B] mt-0.5 truncate">
                      Export verified JSON snapshot &amp; cloud backup record
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} className="text-[#E30613] shrink-0" strokeWidth={2.4} />
              </button>

              {/* Option 2: Restore Data */}
              <button
                type="button"
                onClick={() => openSubpage('data-management-restore')}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-rose-50/40 active:bg-rose-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center shrink-0">
                    <Upload size={19} strokeWidth={2.3} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-[#0F172A] leading-tight">
                      Restore Data
                    </div>
                    <div className="text-[10.5px] font-medium text-[#64748B] mt-0.5 truncate">
                      Import &amp; merge records from a backup JSON file
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} className="text-[#E30613] shrink-0" strokeWidth={2.4} />
              </button>

              {/* Option 3: Clear Data (Danger Zone) — Strictly Admin-Only */}
              {currentUser?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => openSubpage('data-management-clear')}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 bg-gradient-to-r from-rose-50/70 via-red-50/50 to-rose-50/70 hover:from-rose-100/70 hover:to-red-100/70 active:bg-rose-100 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FF2D55] to-[#E30613] text-white flex items-center justify-center shrink-0 shadow-[0_3px_10px_rgba(227,6,19,0.28)]">
                      <Trash2 size={18} strokeWidth={2.3} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13.5px] font-extrabold text-[#B91C1C] leading-tight">
                          Clear Data
                        </span>
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#E30613] text-white text-[8.5px] font-black uppercase tracking-wider leading-none">
                          <ShieldAlert size={9} strokeWidth={2.6} />
                          Danger Zone
                        </span>
                      </div>
                      <div className="text-[10.5px] font-semibold text-[#9F1239] mt-0.5 truncate">
                        Delete Sales, Service, Stock, Attendance, Customers or All
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-[#E30613] shrink-0" strokeWidth={2.4} />
                </button>
              )}
            </div>
          </section>

          {/* ========================================================= */}
          {/* 6. SUPPORT SECTION (4 Pastel Glass Cards)                 */}
          {/* ========================================================= */}
          <section className="space-y-1.5">
            <div className="flex items-center gap-1.5 px-1 text-left">
              <Headphones size={15} className="text-[#E30613]" strokeWidth={2.4} />
              <h3 className="text-[13.5px] font-extrabold text-[#B91C1C] tracking-tight">
                Support
              </h3>
            </div>

            <div
              style={{
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
              }}
              className="bg-white/68 border border-white/95 rounded-[22px] p-2 shadow-[0_6px_20px_rgba(244,114,182,0.10)]"
            >
              <div className="grid grid-cols-4 gap-2">
                {/* 1. Help & Guide */}
                <button
                  type="button"
                  onClick={() => openSubpage('help-guide')}
                  className="bg-gradient-to-b from-[#F0F7FF] to-[#E1EFFE] hover:brightness-98 active:scale-95 transition-all border border-[#BFDBFE]/60 rounded-[16px] px-1.5 py-2.5 flex flex-col items-center justify-center text-center shadow-[0_2px_8px_rgba(37,99,235,0.06)] cursor-pointer h-[78px]"
                >
                  <HelpCircle size={21} className="text-[#2563EB] mb-1.5" strokeWidth={2.2} />
                  <span className="text-[10.5px] font-extrabold text-[#0F172A] leading-tight">
                    Help &amp; Guide
                  </span>
                </button>

                {/* 2. Contact Support */}
                <button
                  type="button"
                  onClick={() => openSubpage('contact-support')}
                  className="bg-gradient-to-b from-[#FFF1F5] to-[#FFE4EC] hover:brightness-98 active:scale-95 transition-all border border-[#FECDD3]/70 rounded-[16px] px-1.5 py-2.5 flex flex-col items-center justify-center text-center shadow-[0_2px_8px_rgba(227,6,19,0.06)] cursor-pointer h-[78px]"
                >
                  <MessageSquare size={20} className="text-[#E30613] mb-1.5" strokeWidth={2.2} />
                  <span className="text-[10.5px] font-extrabold text-[#0F172A] leading-tight">
                    Contact Support
                  </span>
                </button>

                {/* 3. Rate App */}
                <button
                  type="button"
                  onClick={() => openSubpage('rate-app')}
                  className="bg-gradient-to-b from-[#FFFBEB] to-[#FEF3C7]/75 hover:brightness-98 active:scale-95 transition-all border border-[#FDE68A]/70 rounded-[16px] px-1.5 py-2.5 flex flex-col items-center justify-center text-center shadow-[0_2px_8px_rgba(245,158,11,0.06)] cursor-pointer h-[78px]"
                >
                  <Star size={21} className="text-[#F59E0B] mb-1.5" strokeWidth={2.2} />
                  <span className="text-[10.5px] font-extrabold text-[#0F172A] leading-tight">
                    Rate App
                  </span>
                </button>

                {/* 4. About App */}
                <button
                  type="button"
                  onClick={() => openSubpage('about-app')}
                  className="bg-gradient-to-b from-[#F5F3FF] to-[#EDE9FE] hover:brightness-98 active:scale-95 transition-all border border-[#DDD6FE]/70 rounded-[16px] px-1.5 py-2.5 flex flex-col items-center justify-center text-center shadow-[0_2px_8px_rgba(147,51,234,0.06)] cursor-pointer h-[78px]"
                >
                  <Info size={21} className="text-[#9333EA] mb-1.5" strokeWidth={2.2} />
                  <span className="text-[10.5px] font-extrabold text-[#0F172A] leading-tight">
                    About App
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* ========================================================= */}
          {/* 7. BOTTOM SECTION: LOGOUT BUTTON & VERSION / UPDATED      */}
          {/* ========================================================= */}
          <footer
            style={{
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
            }}
            className="bg-white/82 border border-white/95 rounded-[22px] p-3 shadow-[0_6px_22px_rgba(244,114,182,0.12)] flex items-center justify-between gap-3"
          >
            <button
              type="button"
              onClick={() => setShowLogoutConfirm(true)}
              className="flex-1 py-2.5 px-4 rounded-[16px] border-[1.5px] border-[#E30613] bg-white hover:bg-rose-50 active:scale-[0.98] transition-all text-[#E30613] font-extrabold text-[15px] flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
            >
              <LogOut size={18} strokeWidth={2.4} />
              <span>Logout</span>
            </button>

            <div className="w-px h-10 bg-rose-100 shrink-0" />

            <button
              type="button"
              onClick={() => openSubpage('about-app-updates')}
              className="shrink-0 text-center px-1.5 py-1 rounded-xl hover:bg-rose-50/60 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-bold text-[#475569] tracking-tight leading-none">
                A1 MOBILES v{appVersionInfo.versionName}
              </div>
              <div className="text-[9.5px] font-mono font-bold text-slate-500 tracking-tight leading-none mt-1">
                Build {appVersionInfo.versionCode}
              </div>
              <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#15803D] bg-[#DCFCE7] border border-[#BBF7D0] px-2.5 py-0.5 rounded-full leading-tight">
                <CheckCircle2 size={13} className="fill-[#16A34A] text-white" />
                <span>Updated</span>
              </div>
            </button>
          </footer>
        </div>
      </div>

      {/* ========================================================= */}
      {/* LOGOUT CONFIRMATION DIALOG                                */}
      {/* ========================================================= */}
      <AnimatePresence>
        {showLogoutConfirm && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ duration: 0.2 }}
              style={{
                backdropFilter: 'blur(28px)',
                WebkitBackdropFilter: 'blur(28px)',
              }}
              className="w-full max-w-xs bg-white/85 backdrop-blur-2xl border border-white/90 rounded-[28px] p-5 shadow-[0_16px_40px_rgba(255,175,195,0.35)] space-y-4 text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 text-[#E30613] flex items-center justify-center mx-auto">
                <LogOut size={22} strokeWidth={2.5} />
              </div>

              <div>
                <h3 className="text-[16px] font-extrabold text-[#0F172A]">
                  Logout Confirmation
                </h3>
                <p className="text-[12px] font-medium text-neutral-500 mt-1">
                  Are you sure you want to logout?
                </p>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-[#0F172A] text-[12px] font-extrabold rounded-2xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLogoutConfirm(false);
                    onLogout();
                  }}
                  className="flex-1 py-2.5 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white text-[12px] font-extrabold rounded-2xl shadow-md transition-all cursor-pointer"
                >
                  Logout
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Profile Photo Change Modal (Camera or Files) */}
      <ProfilePhotoModal
        isOpen={isPhotoModalOpen}
        onClose={() => setIsPhotoModalOpen(false)}
        currentUser={currentUser}
        setCurrentUser={setCurrentUser}
        setStatusMessage={setStatusMessage}
      />
    </div>
  );
};
