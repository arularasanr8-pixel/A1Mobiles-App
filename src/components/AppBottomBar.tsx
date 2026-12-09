import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight } from 'lucide-react';

export type BottomNavTab = 'home' | 'sales' | 'services' | 'service' | 'attendance' | 'more' | 'stock' | 'needs' | 'customers' | 'settings' | 'profile' | string;

interface AppBottomBarProps {
  activeTab: BottomNavTab;
  onNavigate: (tab: string) => void;
  className?: string;
}

export const AppBottomBar: React.FC<AppBottomBarProps> = ({
  activeTab,
  onNavigate,
  className = '',
}) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [comingSoonFeature, setComingSoonFeature] = useState<string | null>(null);

  // Normalize tab names to standard 5 keys: home, sales, services, attendance, more
  const normalizedTab: 'home' | 'sales' | 'services' | 'attendance' | 'more' = (() => {
    const t = (activeTab || '').toLowerCase();
    if (t === 'home') return 'home';
    if (t === 'sales' || t === 'sale') return 'sales';
    if (t === 'services' || t === 'service' || t === 'repairs' || t === 'repair') return 'services';
    if (t === 'attendance' || t === 'attendance_logs') return 'attendance';
    return 'more';
  })();

  const handleMoreClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMoreOpen(prev => !prev);
  };

  const handleMenuItemClick = (tabKey: string) => {
    setIsMoreOpen(false);
    onNavigate(tabKey);
  };

  const handleComingSoonClick = (featureName: string) => {
    setIsMoreOpen(false);
    setComingSoonFeature(featureName);
    setTimeout(() => {
      setComingSoonFeature(null);
    }, 2500);
  };

  return (
    <>
      {/* Subtle background overlay when More popup is open */}
      <AnimatePresence>
        {isMoreOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsMoreOpen(false)}
            className="fixed inset-0 z-40 bg-pink-950/10 backdrop-blur-[2.5px] cursor-pointer"
            id="more-menu-backdrop-overlay"
          />
        )}
      </AnimatePresence>

      {/* Sleek Coming Soon Notification Toast */}
      <AnimatePresence>
        {comingSoonFeature && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 450, damping: 28 }}
            className="fixed bottom-[100px] left-1/2 -translate-x-1/2 z-50 bg-[#0F172A]/90 text-white backdrop-blur-xl px-4 py-2.5 rounded-full border border-white/20 shadow-[0_12px_32px_rgba(0,0,0,0.25)] flex items-center gap-2.5 select-none pointer-events-none"
          >
            <div className="w-2 h-2 rounded-full bg-[#FF2D55] animate-pulse" />
            <span className="text-[12px] font-bold tracking-tight">
              {comingSoonFeature} is coming soon!
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <nav 
        aria-label="Global Bottom Navigation"
        id="global-bottom-navigation-bar"
        style={{ marginLeft: '0px' }}
        className={`w-full max-w-[400px] mx-auto select-none relative z-50 ml-0 ${className}`}
      >
        {/* ========================================================================= */}
        {/* EXPANDABLE MORE POPUP MENU (210px width x 280px height) */}
        {/* ========================================================================= */}
        <AnimatePresence>
          {isMoreOpen && (
            <motion.div
              id="expandable-more-popup-menu"
              initial={{ opacity: 0, scale: 0.88, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.88, y: 16 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              style={{ 
                transformOrigin: 'bottom right',
                willChange: 'transform, opacity',
              }}
              className="absolute bottom-[84px] right-[6px] w-[210px] h-[222px] bg-white/95 backdrop-blur-md border border-white/90 rounded-[22px] shadow-[0_16px_40px_rgba(255,160,190,0.35),0_8px_20px_rgba(0,0,0,0.05),inset_0_1.5px_2px_rgba(255,255,255,0.95)] p-1.5 flex flex-col justify-between z-50 overflow-hidden gpu-accelerate"
            >
              {/* Glass specular top highlight */}
              <div className="absolute top-0 left-0 right-0 h-1/4 bg-gradient-to-b from-white/80 to-transparent rounded-t-[22px] pointer-events-none" />

              {/* 1. STOCK ITEM */}
              <button
                type="button"
                id="more-item-stock"
                onClick={() => handleMenuItemClick('stock')}
                className={`w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group ${
                  activeTab === 'stock'
                    ? 'bg-[#FFE8F0] border border-[#FFD0DE] shadow-2xs'
                    : 'hover:bg-white/80 active:bg-white/90 active:scale-[0.98]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {/* Purple squircle icon container */}
                  <div className="w-[26px] h-[26px] rounded-[8px] bg-[#EFEBFF] text-[#7C5CFC] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z" />
                      <path d="M12 12L20 7.5" />
                      <path d="M12 12V21" />
                      <path d="M12 12L4 7.5" />
                    </svg>
                  </div>
                  <span className={`text-[12px] font-bold tracking-tight ${activeTab === 'stock' ? 'text-[#FF2D55]' : 'text-[#0F172A]'}`}>
                    Stock
                  </span>
                </div>
                <ChevronRight className={`w-3.5 h-3.5 stroke-[2.2] group-hover:translate-x-0.5 transition-transform ${activeTab === 'stock' ? 'text-[#FF2D55]' : 'text-slate-400'}`} />
              </button>

              {/* Divider */}
              <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />

              {/* 2. NEEDS ITEM */}
              <button
                type="button"
                id="more-item-needs"
                onClick={() => handleMenuItemClick('needs')}
                className={`w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group ${
                  activeTab === 'needs'
                    ? 'bg-[#FFE8F0] border border-[#FFD0DE] shadow-2xs'
                    : 'hover:bg-white/80 active:bg-white/90 active:scale-[0.98]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {/* Orange squircle icon container */}
                  <div className="w-[26px] h-[26px] rounded-[8px] bg-[#FFF1E5] text-[#FF8A00] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="8" cy="20" r="1.2" fill="currentColor" stroke="none" />
                      <circle cx="18" cy="20" r="1.2" fill="currentColor" stroke="none" />
                      <path d="M2.5 3h2.5l2.4 11.5a1.8 1.8 0 0 0 1.8 1.5h8.8a1.8 1.8 0 0 0 1.8-1.5l1.5-7.5H5.8" />
                    </svg>
                  </div>
                  <span className={`text-[12px] font-bold tracking-tight ${activeTab === 'needs' ? 'text-[#FF2D55]' : 'text-[#0F172A]'}`}>
                    Needs
                  </span>
                </div>
                <ChevronRight className={`w-3.5 h-3.5 stroke-[2.2] group-hover:translate-x-0.5 transition-transform ${activeTab === 'needs' ? 'text-[#FF2D55]' : 'text-slate-400'}`} />
              </button>

              {/* Divider */}
              <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />

              {/* 3. CUSTOMERS ITEM */}
              <button
                type="button"
                id="more-item-customers"
                onClick={() => handleMenuItemClick('customers')}
                className={`w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group ${
                  activeTab === 'customers'
                    ? 'bg-[#FFE8F0] border border-[#FFD0DE] shadow-2xs'
                    : 'hover:bg-white/80 active:bg-white/90 active:scale-[0.98]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {/* Cyan / Blue squircle icon container */}
                  <div className="w-[26px] h-[26px] rounded-[8px] bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                  </div>
                  <span className={`text-[12px] font-bold tracking-tight ${activeTab === 'customers' ? 'text-[#FF2D55]' : 'text-[#0F172A]'}`}>
                    Customers
                  </span>
                </div>
                <ChevronRight className={`w-3.5 h-3.5 stroke-[2.2] group-hover:translate-x-0.5 transition-transform ${activeTab === 'customers' ? 'text-[#FF2D55]' : 'text-slate-400'}`} />
              </button>

              {/* Divider */}
              <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />

              {/* 4. SETTINGS ITEM */}
              <button
                type="button"
                id="more-item-settings"
                onClick={() => handleMenuItemClick('settings')}
                className={`w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group ${
                  activeTab === 'settings' || activeTab === 'profile'
                    ? 'bg-[#FFE8F0] border border-[#FFD0DE] shadow-2xs'
                    : 'hover:bg-white/80 active:bg-white/90 active:scale-[0.98]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {/* Gray/slate squircle icon container */}
                  <div className="w-[26px] h-[26px] rounded-[8px] bg-[#F0F2F7] text-[#475569] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  </div>
                  <span className={`text-[12px] font-bold tracking-tight ${activeTab === 'settings' || activeTab === 'profile' ? 'text-[#FF2D55]' : 'text-[#0F172A]'}`}>
                    Settings
                  </span>
                </div>
                <ChevronRight className={`w-3.5 h-3.5 stroke-[2.2] group-hover:translate-x-0.5 transition-transform ${activeTab === 'settings' || activeTab === 'profile' ? 'text-[#FF2D55]' : 'text-slate-400'}`} />
              </button>

              {/* Downward pointer tail connecting seamlessly to the More button */}
              <svg 
                className="absolute -bottom-[9.5px] right-[24px] w-5 h-2.5 filter drop-shadow-[0_2px_4px_rgba(255,160,190,0.35)] pointer-events-none" 
                viewBox="0 0 20 10" 
                fill="none"
              >
                <path 
                  d="M0 0 L8.5 7.8 C9.3 8.5 10.7 8.5 11.5 7.8 L20 0 Z" 
                  fill="rgba(255, 242, 246, 0.98)" 
                  stroke="rgba(255, 255, 255, 0.95)" 
                  strokeWidth="1.5" 
                />
              </svg>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ========================================================================= */}
        {/* BOTTOM NAVIGATION BAR (Floating pill matching bb.png reference) */}
        {/* ========================================================================= */}
        {/* APPLE LIQUID GLASS PILL CONTAINER                                         */}
        {/* ========================================================================= */}
        <div 
          className="w-full h-[70px] bg-white/70 hover:bg-white/80 backdrop-blur-xl border border-white/85 rounded-[28px] p-1 flex items-center justify-between shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all gpu-accelerate"
        >
          {/* 1. HOME TAB */}
          <button
            id="bottom-nav-tab-home"
            type="button"
            onClick={() => {
              setIsMoreOpen(false);
              onNavigate('home');
            }}
            className="flex-1 flex flex-col items-center justify-center relative cursor-pointer active:scale-95 transition-all h-full"
            title="Home Dashboard"
          >
            {normalizedTab === 'home' && !isMoreOpen ? (
              <div 
                className="w-full h-full max-w-[62px] rounded-[20px] bg-white/90 border border-white/95 shadow-[0_4px_16px_rgba(255,140,170,0.22),inset_0_1px_2px_rgba(255,255,255,0.9)] flex flex-col items-center justify-center py-0.5"
              >
                {/* Solid Pink Home Icon */}
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none">
                  <path 
                    d="M10.8 2.82a2 2 0 0 1 2.4 0l7.2 5.4A2 2 0 0 1 21 9.82V19a2 2 0 0 1-2 2h-3a1.5 1.5 0 0 1-1.5-1.5v-3.5a1.5 1.5 0 0 0-1.5-1.5h-2a1.5 1.5 0 0 0-1.5 1.5V19.5A1.5 1.5 0 0 1 8 21H5a2 2 0 0 1-2-2V9.82a2 2 0 0 1 .6-1.6l7.2-5.4Z" 
                    fill="#FF2D55" 
                  />
                </svg>
                <span className="text-[11px] font-black text-[#FF2D55] mt-0.5 leading-none">
                  Home
                </span>
                {/* Bottom Active Pill Indicator */}
                <div className="w-5 h-[2.5px] bg-[#FF2D55] rounded-full mt-0.5 shadow-[0_1px_3px_rgba(255,45,85,0.4)]" />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-0.5">
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none">
                  <path 
                    d="M10.8 2.82a2 2 0 0 1 2.4 0l7.2 5.4A2 2 0 0 1 21 9.82V19a2 2 0 0 1-2 2h-3a1.5 1.5 0 0 1-1.5-1.5v-3.5a1.5 1.5 0 0 0-1.5-1.5h-2a1.5 1.5 0 0 0-1.5 1.5V19.5A1.5 1.5 0 0 1 8 21H5a2 2 0 0 1-2-2V9.82a2 2 0 0 1 .6-1.6l7.2-5.4Z" 
                    stroke="#1E2238" 
                    strokeWidth="1.9" 
                    strokeLinejoin="round" 
                  />
                </svg>
                <span className="text-[11px] font-bold text-[#1E2238] mt-0.5 leading-none">
                  Home
                </span>
              </div>
            )}
          </button>

          {/* 2. SALES TAB */}
          <button
            id="bottom-nav-tab-sales"
            type="button"
            onClick={() => {
              setIsMoreOpen(false);
              onNavigate('sales');
            }}
            className="flex-1 flex flex-col items-center justify-center relative cursor-pointer active:scale-95 transition-all h-full"
            title="Sales Register"
          >
            {normalizedTab === 'sales' && !isMoreOpen ? (
              <div 
                className="w-full h-full max-w-[62px] rounded-[20px] bg-white/90 border border-white/95 shadow-[0_4px_16px_rgba(255,140,170,0.22),inset_0_1px_2px_rgba(255,255,255,0.9)] flex flex-col items-center justify-center py-0.5"
              >
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="#FF2D55" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5.5 3.5h13a1.5 1.5 0 0 1 1.5 1.5v15.5l-2.5-1.5-2.5 1.5-2 1.5-2.5-1.5L8 22l-2.5-1.5V5A1.5 1.5 0 0 1 5.5 3.5z" />
                  <path d="M9.5 7.5h5" />
                  <path d="M9.5 10h5" />
                  <path d="M9.5 10h2a1.8 1.8 0 0 1 0 3.6H9.5" />
                  <path d="M11.5 13.6l3 4.2" />
                </svg>
                <span className="text-[11px] font-black text-[#FF2D55] mt-0.5 leading-none">
                  Sales
                </span>
                <div className="w-5 h-[2.5px] bg-[#FF2D55] rounded-full mt-0.5 shadow-[0_1px_3px_rgba(255,45,85,0.4)]" />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-0.5">
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="#1E2238" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5.5 3.5h13a1.5 1.5 0 0 1 1.5 1.5v15.5l-2.5-1.5-2.5 1.5-2 1.5-2.5-1.5L8 22l-2.5-1.5V5A1.5 1.5 0 0 1 5.5 3.5z" />
                  <path d="M9.5 7.5h5" />
                  <path d="M9.5 10h5" />
                  <path d="M9.5 10h2a1.8 1.8 0 0 1 0 3.6H9.5" />
                  <path d="M11.5 13.6l3 4.2" />
                </svg>
                <span className="text-[11px] font-bold text-[#1E2238] mt-0.5 leading-none">
                  Sales
                </span>
              </div>
            )}
          </button>

          {/* 3. SERVICES TAB */}
          <button
            id="bottom-nav-tab-services"
            type="button"
            onClick={() => {
              setIsMoreOpen(false);
              onNavigate('services');
            }}
            className="flex-1 flex flex-col items-center justify-center relative cursor-pointer active:scale-95 transition-all h-full"
            title="Services & Repairs"
          >
            {normalizedTab === 'services' && !isMoreOpen ? (
              <div 
                className="w-full h-full max-w-[62px] rounded-[20px] bg-white/90 border border-white/95 shadow-[0_4px_16px_rgba(255,140,170,0.22),inset_0_1px_2px_rgba(255,255,255,0.9)] flex flex-col items-center justify-center py-0.5"
              >
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="#FF2D55" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                </svg>
                <span className="text-[11px] font-black text-[#FF2D55] mt-0.5 leading-none">
                  Services
                </span>
                <div className="w-5 h-[2.5px] bg-[#FF2D55] rounded-full mt-0.5 shadow-[0_1px_3px_rgba(255,45,85,0.4)]" />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-0.5">
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="#1E2238" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                </svg>
                <span className="text-[11px] font-bold text-[#1E2238] mt-0.5 leading-none">
                  Services
                </span>
              </div>
            )}
          </button>

          {/* 4. ATTENDANCE TAB */}
          <button
            id="bottom-nav-tab-attendance"
            type="button"
            onClick={() => {
              setIsMoreOpen(false);
              onNavigate('attendance');
            }}
            className="flex-1 flex flex-col items-center justify-center relative cursor-pointer active:scale-95 transition-all h-full"
            title="Attendance Logs"
          >
            {normalizedTab === 'attendance' && !isMoreOpen ? (
              <div 
                className="w-full h-full max-w-[62px] rounded-[20px] bg-white/90 border border-white/95 shadow-[0_4px_16px_rgba(255,140,170,0.22),inset_0_1px_2px_rgba(255,255,255,0.9)] flex flex-col items-center justify-center py-0.5"
              >
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="#FF2D55" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="18" height="17" x="3" y="4.5" rx="3.5" />
                  <line x1="8" x2="8" y1="2.5" y2="5.5" />
                  <line x1="16" x2="16" y1="2.5" y2="5.5" />
                  <line x1="3" x2="21" y1="9.5" y2="9.5" />
                  <circle cx="7.5" cy="13.5" r="0.8" fill="#FF2D55" stroke="none" />
                  <circle cx="12" cy="13.5" r="0.8" fill="#FF2D55" stroke="none" />
                  <circle cx="16.5" cy="13.5" r="0.8" fill="#FF2D55" stroke="none" />
                  <circle cx="7.5" cy="17" r="0.8" fill="#FF2D55" stroke="none" />
                </svg>
                <span className="text-[11px] font-black text-[#FF2D55] mt-0.5 leading-none">
                  Attendance
                </span>
                <div className="w-5 h-[2.5px] bg-[#FF2D55] rounded-full mt-0.5 shadow-[0_1px_3px_rgba(255,45,85,0.4)]" />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-0.5">
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="#1E2238" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="18" height="17" x="3" y="4.5" rx="3.5" />
                  <line x1="8" x2="8" y1="2.5" y2="5.5" />
                  <line x1="16" x2="16" y1="2.5" y2="5.5" />
                  <line x1="3" x2="21" y1="9.5" y2="9.5" />
                  <circle cx="7.5" cy="13.5" r="0.8" fill="#1E2238" stroke="none" />
                  <circle cx="12" cy="13.5" r="0.8" fill="#1E2238" stroke="none" />
                  <circle cx="16.5" cy="13.5" r="0.8" fill="#1E2238" stroke="none" />
                  <circle cx="7.5" cy="17" r="0.8" fill="#1E2238" stroke="none" />
                </svg>
                <span className="text-[11px] font-bold text-[#1E2238] mt-0.5 leading-none">
                  Attendance
                </span>
              </div>
            )}
          </button>

          {/* 5. MORE TAB (Toggles Expandable Popup) */}
          <button
            id="bottom-nav-tab-more"
            type="button"
            onClick={handleMoreClick}
            className="flex-1 flex flex-col items-center justify-center relative cursor-pointer active:scale-95 transition-all h-full"
            title="More Options"
          >
            {isMoreOpen ? (
              /* ACTIVE MORE STATE: Highlighted with soft pink translucent rounded background, pink grid & pink label */
              <div 
                className="w-full h-full max-w-[62px] rounded-[20px] bg-[#FFE8F0] border border-[#FFD0DE]/90 shadow-[0_4px_16px_rgba(255,140,170,0.22),inset_0_1px_2px_rgba(255,255,255,0.9)] flex flex-col items-center justify-center py-0.5"
              >
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="#FF2D55" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="6.5" height="6.5" x="3.5" y="3.5" rx="1.8" />
                  <rect width="6.5" height="6.5" x="14" y="3.5" rx="1.8" />
                  <rect width="6.5" height="6.5" x="14" y="14" rx="1.8" />
                  <rect width="6.5" height="6.5" x="3.5" y="14" rx="1.8" />
                </svg>
                <span className="text-[11px] font-black text-[#FF2D55] mt-0.5 leading-none">
                  More
                </span>
              </div>
            ) : normalizedTab === 'more' ? (
              /* When current page is a sub-page under more and menu is closed */
              <div 
                className="w-full h-full max-w-[62px] rounded-[20px] bg-white/90 border border-white/95 shadow-[0_4px_16px_rgba(255,140,170,0.22),inset_0_1px_2px_rgba(255,255,255,0.9)] flex flex-col items-center justify-center py-0.5"
              >
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="#FF2D55" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="6.5" height="6.5" x="3.5" y="3.5" rx="1.8" />
                  <rect width="6.5" height="6.5" x="14" y="3.5" rx="1.8" />
                  <rect width="6.5" height="6.5" x="14" y="14" rx="1.8" />
                  <rect width="6.5" height="6.5" x="3.5" y="14" rx="1.8" />
                </svg>
                <span className="text-[11px] font-black text-[#FF2D55] mt-0.5 leading-none">
                  More
                </span>
                <div className="w-5 h-[2.5px] bg-[#FF2D55] rounded-full mt-0.5 shadow-[0_1px_3px_rgba(255,45,85,0.4)]" />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-0.5">
                <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="#1E2238" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="6.5" height="6.5" x="3.5" y="3.5" rx="1.8" />
                  <rect width="6.5" height="6.5" x="14" y="3.5" rx="1.8" />
                  <rect width="6.5" height="6.5" x="14" y="14" rx="1.8" />
                  <rect width="6.5" height="6.5" x="3.5" y="14" rx="1.8" />
                </svg>
                <span className="text-[11px] font-bold text-[#1E2238] mt-0.5 leading-none">
                  More
                </span>
              </div>
            )}
          </button>
        </div>
      </nav>
    </>
  );
};
