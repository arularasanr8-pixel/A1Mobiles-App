import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Home,
  ShoppingCart,
  Wrench,
  Calendar,
  FileText,
  Package,
  Users,
  BarChart2,
  Settings,
  ChevronRight,
  X,
  Camera,
  Trophy
} from 'lucide-react';
import { UserProfile } from '../App';
import { resolveStaffDefaultAvatar } from '../context/RealtimeDataContext';

interface NavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: string;
  isAttendanceLogsOpen?: boolean;
  isLeaderboardOpen?: boolean;
  currentUser?: UserProfile | null;
  onNavigate: (tab: string) => void;
  onOpenPhotoChange?: () => void;
  logoUrl?: string;
}

export const NavigationDrawer: React.FC<NavigationDrawerProps> = ({
  isOpen,
  onClose,
  activeTab,
  isAttendanceLogsOpen = false,
  isLeaderboardOpen = false,
  currentUser,
  onNavigate,
  onOpenPhotoChange,
  logoUrl = '/logo.png',
}) => {
  // Determine if a tab is currently active
  const isCurrentActive = (tabId: string) => {
    if (tabId === 'leaderboard') {
      return isLeaderboardOpen || activeTab === 'leaderboard';
    }
    if (tabId === 'attendance') {
      return isAttendanceLogsOpen || activeTab === 'attendance';
    }
    if (isAttendanceLogsOpen || isLeaderboardOpen) return false;
    if (tabId === 'home' && activeTab === 'home') return true;
    if (tabId === 'sales' && activeTab === 'sales') return true;
    if (tabId === 'service' && activeTab === 'service') return true;
    if (tabId === 'needs' && activeTab === 'needs') return true;
    if (tabId === 'stock' && activeTab === 'stock') return true;
    if (tabId === 'customers' && activeTab === 'customers') return true;
    if (tabId === 'profile' && (activeTab === 'profile' || activeTab === 'settings')) return true;
    return false;
  };

  const menuItems = [
    {
      id: 'home',
      label: 'Home',
      icon: Home,
      iconBg: 'bg-[#FFEAF0]',
      iconColor: 'text-[#FF2D55]',
    },
    {
      id: 'sales',
      label: 'Sales',
      icon: ShoppingCart,
      iconBg: 'bg-[#FFEBF2]',
      iconColor: 'text-[#FF2D70]',
    },
    {
      id: 'service',
      label: 'Service',
      icon: Wrench,
      iconBg: 'bg-[#E0F2FE]',
      iconColor: 'text-[#0284C7]',
    },
    {
      id: 'attendance',
      label: 'Attendance',
      icon: Calendar,
      iconBg: 'bg-[#FFEDD5]',
      iconColor: 'text-[#EA580C]',
    },
    {
      id: 'needs',
      label: 'Needs',
      icon: FileText,
      iconBg: 'bg-[#F3E8FF]',
      iconColor: 'text-[#9333EA]',
    },
    {
      id: 'stock',
      label: 'Stocks',
      icon: Package,
      iconBg: 'bg-[#DCFCE7]',
      iconColor: 'text-[#16A34A]',
    },
    {
      id: 'customers',
      label: 'Customers',
      icon: Users,
      iconBg: 'bg-[#DBEAFE]',
      iconColor: 'text-[#2563EB]',
    },
    {
      id: 'profile',
      label: 'Settings',
      icon: Settings,
      iconBg: 'bg-[#F1F5F9]',
      iconColor: 'text-[#475569]',
    },
  ];

  const handleItemClick = (tabId: string) => {
    onNavigate(tabId);
    onClose();
  };

  const userPhoto =
    currentUser?.profileImage ||
    resolveStaffDefaultAvatar(currentUser?.staffId || currentUser?.id || currentUser?.name, currentUser?.role);
  const userName = currentUser?.name || 'Arul Ramakirshnan';
  const userRole = currentUser?.designation || (currentUser?.role === 'admin' ? 'Store Manager' : 'Service Technician');

  return (
    <AnimatePresence>
      {isOpen && (
        <div id="navigation-drawer-portal" className="fixed inset-0 z-[120] overflow-hidden select-none">
          {/* 1. Backdrop Overlay (Dashboard visible behind) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0B0F19]/45 backdrop-blur-[3px] cursor-pointer z-[120]"
            aria-label="Close navigation drawer backdrop"
          />

          {/* 2. Slide-out Glass Drawer Container */}
          <motion.div
            initial={{ x: '-110%', opacity: 0.7 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-110%', opacity: 0.7 }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            style={{
              backdropFilter: 'blur(28px)',
              WebkitBackdropFilter: 'blur(28px)',
            }}
            className="fixed top-2 bottom-2 left-2 w-[335px] max-w-[calc(100vw-28px)] rounded-[28px] bg-gradient-to-b from-white/95 via-white/88 to-[#F8F2FC]/95 border border-white/90 shadow-[0_24px_70px_rgba(255,160,195,0.38),0_12px_32px_rgba(0,0,0,0.14),inset_0_1.5px_2px_rgba(255,255,255,0.95),inset_0_-1px_2px_rgba(255,182,193,0.18)] z-[121] flex flex-col overflow-hidden text-left"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Ambient Glow / Specular Highlight */}
            <div className="absolute top-0 left-0 right-0 h-44 bg-gradient-to-b from-pink-200/25 via-purple-100/15 to-transparent pointer-events-none rounded-t-[28px]" />

            {/* TOP BAR / CLOSE BUTTON */}
            <div className="relative pt-3 px-3.5 flex justify-end items-center z-10">
              <button
                type="button"
                id="drawer-close-button"
                onClick={onClose}
                title="Close Drawer"
                style={{
                  backdropFilter: 'blur(16px)',
                  WebkitBackdropFilter: 'blur(16px)',
                }}
                className="w-10 h-10 rounded-full bg-white/75 hover:bg-white border border-white/90 shadow-[0_4px_14px_rgba(0,0,0,0.08),inset_0_1px_1.5px_rgba(255,255,255,0.9)] flex items-center justify-center text-[#1E2238] hover:text-[#FF2D55] active:scale-90 transition-all cursor-pointer"
              >
                <X size={20} strokeWidth={2.5} className="text-[#1E2238]" />
              </button>
            </div>

            {/* LOGO & TAGLINE SECTION */}
            <div className="relative -mt-4 px-4 pb-3 flex flex-col items-center justify-center text-center z-10 shrink-0">
              {/* Circular ambient aura behind logo */}
              <div className="relative">
                <div className="absolute -inset-2 bg-gradient-to-tr from-pink-300/30 to-purple-300/30 rounded-full blur-xl pointer-events-none" />
                <img
                  src={logoUrl || '/logo.png'}
                  alt="A1 MOBILES"
                  className="h-28 sm:h-32 w-auto object-contain drop-shadow-[0_8px_18px_rgba(255,120,160,0.22)] relative z-10"
                  referrerPolicy="no-referrer"
                />
              </div>

              {/* Tagline */}
              <p className="text-[10px] font-extrabold tracking-[0.22em] text-[#1E2238] uppercase mt-1 flex items-center gap-1.5 select-none">
                <span>SMART CHOICE</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF2D55] inline-block" />
                <span>BEST SERVICE</span>
              </p>
            </div>

            {/* NAVIGATION MENU ITEMS - VERTICALLY SCROLLABLE WITH HIDDEN SCROLLBAR */}
            <div className="flex-1 px-3.5 space-y-2 overflow-y-auto scrollbar-none z-10 py-1">
              {menuItems.map((item) => {
                const active = isCurrentActive(item.id);
                const IconComponent = item.icon;

                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    id={`drawer-menu-item-${item.id}`}
                    onClick={() => handleItemClick(item.id)}
                    whileTap={{ scale: 0.97 }}
                    style={{
                      backdropFilter: 'blur(20px)',
                      WebkitBackdropFilter: 'blur(20px)',
                    }}
                    className={`w-full h-[50px] px-3 rounded-[20px] flex items-center justify-between transition-all duration-200 cursor-pointer text-left border ${
                      active
                        ? 'bg-gradient-to-r from-[#FFEBF2]/95 to-white/95 border-[#FFB3C7] shadow-[0_6px_20px_rgba(255,45,85,0.18),inset_0_1px_2px_rgba(255,255,255,0.95)]'
                        : 'bg-white/60 hover:bg-white/80 border-white/85 shadow-[0_2px_10px_rgba(255,175,195,0.08),inset_0_1px_1.5px_rgba(255,255,255,0.9)] hover:border-white'
                    }`}
                  >
                    {/* LEFT: ICON CONTAINER + LABEL */}
                    <div className="flex items-center gap-3">
                      {/* Squircle / Circular Icon badge */}
                      <div
                        className={`w-[34px] h-[34px] rounded-[14px] flex items-center justify-center shrink-0 transition-transform ${
                          active
                            ? 'bg-[#FF2D55] text-white shadow-[0_4px_12px_rgba(255,45,85,0.35)] scale-105'
                            : `${item.iconBg} ${item.iconColor} shadow-2xs`
                        }`}
                      >
                        <IconComponent size={18} strokeWidth={2.4} />
                      </div>

                      {/* Menu Item Name */}
                      <span
                        className={`text-[14px] tracking-tight ${
                          active
                            ? 'font-extrabold text-[#FF2D55]'
                            : 'font-bold text-[#1E2238]'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>

                    {/* RIGHT: CHEVRON ARROW */}
                    <ChevronRight
                      size={18}
                      strokeWidth={2.4}
                      className={`shrink-0 transition-transform ${
                        active ? 'text-[#FF2D55] translate-x-0.5' : 'text-slate-400'
                      }`}
                    />
                  </motion.button>
                );
              })}
            </div>

            {/* SUBTLE HORIZONTAL DIVIDER */}
            <div className="px-3.5 my-1 shrink-0 z-10">
              <div className="w-full h-[1px] bg-slate-200/65" />
            </div>

            {/* BOTTOM USER PROFILE SECTION */}
            <div className="px-3.5 pb-3.5 pt-1 shrink-0 z-10">
              <motion.div
                role="button"
                tabIndex={0}
                id="drawer-user-profile-btn"
                onClick={() => {
                  onNavigate('profile');
                  onClose();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onNavigate('profile');
                    onClose();
                  }
                }}
                whileTap={{ scale: 0.98 }}
                style={{
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(20px)',
                }}
                className="w-full p-2.5 rounded-[22px] bg-white/70 hover:bg-white/90 border border-white/90 shadow-[0_4px_16px_rgba(255,175,195,0.12),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-between transition-all cursor-pointer group"
              >
                {/* User Photo + Details */}
                <div className="flex items-center gap-3">
                  {/* Photo Avatar with optional Camera trigger */}
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-white shadow-xs ring-2 ring-pink-400/25 bg-pink-50">
                      <img
                        src={userPhoto}
                        alt={userName}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = '/arul.png';
                        }}
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    {onOpenPhotoChange && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenPhotoChange();
                          onClose();
                        }}
                        className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#FF2D55] text-white flex items-center justify-center shadow-xs border border-white hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                        title="Change Profile Photo"
                      >
                        <Camera size={10} strokeWidth={2.4} />
                      </button>
                    )}
                  </div>

                  {/* Name & Role */}
                  <div className="text-left">
                    <h4 className="text-[13.5px] font-extrabold text-[#1E2238] tracking-tight leading-tight group-hover:text-[#FF2D55] transition-colors">
                      {userName}
                    </h4>
                    <p className="text-[11px] font-medium text-slate-500 mt-0.5 leading-none">
                      {userRole}
                    </p>
                  </div>
                </div>

                {/* Chevron */}
                <ChevronRight
                  size={18}
                  strokeWidth={2.4}
                  className="text-slate-400 group-hover:text-[#FF2D55] group-hover:translate-x-0.5 transition-all shrink-0"
                />
              </motion.div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
export default NavigationDrawer;
