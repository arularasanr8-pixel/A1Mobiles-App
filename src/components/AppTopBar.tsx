import React from 'react';
import { Menu, Bell, User } from 'lucide-react';
import { UserProfile } from '../App';

interface AppTopBarProps {
  title?: string;
  onNavigate?: (tab: string) => void;
  unreadCount?: number;
  currentUser?: UserProfile | null;
  onOpenMenu?: () => void;
}

export const AppTopBar: React.FC<AppTopBarProps> = ({
  title = 'Dashboard',
  onNavigate,
  unreadCount = 1,
  currentUser,
  onOpenMenu,
}) => {
  const handleMenuClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onOpenMenu) {
      onOpenMenu();
    } else if (onNavigate) {
      onNavigate('menu');
    }
  };

  return (
    <div 
      style={{
        width: '100%',
        maxWidth: '400px',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
      }}
      className="w-full max-w-[400px] mx-auto bg-white/40 hover:bg-white/50 backdrop-blur-2xl border border-white/75 rounded-[36px] p-2 flex items-center justify-between shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all select-none"
    >
      {/* Left: Rounded Squircle Hamburger Menu Button */}
      <button
        onClick={handleMenuClick}
        style={{
          width: '38px',
          height: '38px',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className="rounded-[20px] bg-white/50 hover:bg-white/70 backdrop-blur-2xl border border-white/80 shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center text-[#1E2238] active:scale-95 transition-all cursor-pointer shrink-0"
        title="Menu"
        aria-label="Menu"
      >
        <Menu size={20} strokeWidth={2.4} className="text-[#1E2238]" />
      </button>

      {/* Center-Left / Middle: Rounded Squircle 4-Square Pink Grid Icon + Title */}
      <div className="flex items-center gap-2 mx-auto">
        {/* 4-square pink outline icon container */}
        <div 
          style={{
            width: '32px',
            height: '32px',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="rounded-[18px] bg-white/50 backdrop-blur-2xl border border-white/80 shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center shrink-0"
        >
          <svg 
            className="w-4.5 h-4.5 text-[#FF2D55]" 
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2.4" 
            strokeLinecap="round" 
            strokeLinejoin="round"
          >
            <rect width="6.5" height="6.5" x="3.5" y="3.5" rx="1.8" />
            <rect width="6.5" height="6.5" x="14" y="3.5" rx="1.8" />
            <rect width="6.5" height="6.5" x="14" y="14" rx="1.8" />
            <rect width="6.5" height="6.5" x="3.5" y="14" rx="1.8" />
          </svg>
        </div>
        
        {/* Dashboard Title Text */}
        <h1 
          style={{ fontSize: '15px' }}
          className="font-bold text-[#1E2238] tracking-tight leading-none"
        >
          {title}
        </h1>
      </div>

      {/* Right: Notification Bell & Profile Circular Buttons */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Notifications Circle Button with Vibrant Pink Dot */}
        <button
          onClick={() => onNavigate?.('notifications')}
          style={{
            width: '38px',
            height: '38px',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="rounded-full bg-white/50 hover:bg-white/70 backdrop-blur-2xl border border-white/80 shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center text-[#1E2238] relative active:scale-95 transition-all cursor-pointer shrink-0"
          title="Notifications"
          aria-label="Notifications"
        >
          <Bell 
            style={{ width: '18px', height: '18px' }}
            strokeWidth={2.2} 
            className="text-[#1E2238]" 
          />
          {unreadCount > 0 && (
            <span className="absolute top-2 right-2 w-2 h-2 bg-[#FF2D55] rounded-full ring-2 ring-white shadow-xs" />
          )}
        </button>

        {/* Profile User Outline Circle Button */}
        <button
          onClick={() => onNavigate?.('profile')}
          style={{
            width: '38px',
            height: '38px',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="rounded-full bg-white/50 hover:bg-white/70 backdrop-blur-2xl border border-white/80 shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] flex items-center justify-center text-[#FF2D55] active:scale-95 transition-all cursor-pointer shrink-0"
          title="Profile"
          aria-label="Profile"
        >
          <User size={20} strokeWidth={2.2} className="text-[#FF2D55]" />
        </button>
      </div>
    </div>
  );
};

