import React, { useMemo } from 'react';
import {
  Menu,
  Bell,
  Calendar,
  Target,
  BarChart2,
  Trophy,
  FileText,
} from 'lucide-react';
import { useRealtimeData } from '../context/RealtimeDataContext';
import { TopPerformerLeaderboard } from './TopPerformerLeaderboard';

const logoUrl = '/logo.png';

export interface StaffLeaderboardPageProps {
  currentUser?: any;
  transactions?: any[];
  selectedBranch?: string;
  unreadCount?: number;
  onOpenMenu?: () => void;
  onOpenNotifications?: () => void;
  onSelectStaff?: (staffId: string) => void;
  onNavigate?: (tab: string) => void;
}

export const StaffLeaderboardPage: React.FC<StaffLeaderboardPageProps> = ({
  currentUser,
  transactions = [],
  selectedBranch = 'all',
  unreadCount = 0,
  onOpenMenu,
  onOpenNotifications,
  onSelectStaff,
  onNavigate
}) => {
  const { allMergedTransactions } = useRealtimeData();

  const effectiveTransactions = useMemo(() => {
    return allMergedTransactions.length > 0 ? allMergedTransactions : (transactions || []);
  }, [allMergedTransactions, transactions]);

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#FFF0F3] via-[#FFF5F7] to-[#FDE8ED] flex flex-col items-center select-none pb-28 font-sans">
      {/* ========================================================= */}
      {/* 1. TOP RED HEADER                                         */}
      {/* ========================================================= */}
      <header className="w-full max-w-[400px] bg-gradient-to-r from-[#D31027] via-[#E30613] to-[#B70510] px-4 pt-3 pb-3 shadow-[0_4px_20px_rgba(227,6,19,0.3)] relative z-30">
        <div className="flex items-center justify-between">
          {/* Hamburger Menu Button */}
          <button
            type="button"
            onClick={onOpenMenu}
            className="w-10 h-10 rounded-full hover:bg-white/15 active:scale-95 transition-all flex items-center justify-center text-white cursor-pointer"
            title="Open Menu"
            aria-label="Open Menu"
          >
            <Menu size={24} strokeWidth={2.4} />
          </button>

          {/* Logo Center */}
          <div className="flex flex-col items-center justify-center">
            <img
              src={logoUrl}
              alt="A1 MOBILES"
              className="h-10 w-auto object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]"
            />
          </div>

          {/* Notification Icon */}
          <button
            type="button"
            onClick={onOpenNotifications}
            className="w-10 h-10 rounded-full hover:bg-white/15 active:scale-95 transition-all flex items-center justify-center text-white cursor-pointer relative"
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell size={22} strokeWidth={2.4} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-white text-[#E30613] text-[9.5px] font-black rounded-full flex items-center justify-center shadow-xs">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* ========================================================= */}
      {/* MAIN CONTAINER (EXACT REDESIGNED LEADERBOARD SECTION)     */}
      {/* ========================================================= */}
      <main className="w-full max-w-[400px] px-2 pt-3 relative">
        <TopPerformerLeaderboard
          currentUser={currentUser}
          transactions={effectiveTransactions}
          selectedBranch={selectedBranch}
          onOpenStaffPerformance={(staffId) => onSelectStaff?.(staffId || '')}
        />
      </main>

      {/* ========================================================= */}
      {/* BOTTOM NAVIGATION BAR (FIXED EXACT 5 ITEMS)               */}
      {/* ========================================================= */}
      <nav
        aria-label="Staff Leaderboard Navigation"
        className="fixed bottom-0 left-0 right-0 z-50 flex justify-center pb-2 px-2 pointer-events-none"
      >
        <div className="pointer-events-auto w-full max-w-[400px] bg-white/90 backdrop-blur-2xl border border-white/90 shadow-[0_-4px_24px_rgba(0,0,0,0.08)] rounded-3xl p-1.5 flex items-center justify-between gap-1">
          {/* Tab 1: Leaderboard (ACTIVE - Solid Red Pill) */}
          <button
            type="button"
            className="flex-1 py-2 px-1.5 rounded-2xl bg-[#E30613] text-white shadow-[0_4px_12px_rgba(227,6,19,0.35)] flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
          >
            <Trophy size={16} strokeWidth={2.4} className="fill-amber-300 text-amber-200 shrink-0" />
            <span className="text-[11px] font-black tracking-tight leading-none">
              Leaderboard
            </span>
          </button>

          {/* Tab 2: Performance */}
          <button
            type="button"
            onClick={() => onNavigate?.('performance')}
            className="flex-1 py-2 px-1.5 rounded-2xl hover:bg-slate-100/70 text-slate-700 flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
          >
            <BarChart2 size={16} strokeWidth={2.2} className="text-slate-600 shrink-0" />
            <span className="text-[11px] font-extrabold tracking-tight leading-none text-slate-700">
              Performance
            </span>
          </button>

          {/* Tab 3: Target */}
          <button
            type="button"
            onClick={() => onNavigate?.('target')}
            className="flex-1 py-2 px-1.5 rounded-2xl hover:bg-slate-100/70 text-slate-700 flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
          >
            <Target size={16} strokeWidth={2.2} className="text-slate-600 shrink-0" />
            <span className="text-[11px] font-extrabold tracking-tight leading-none text-slate-700">
              Target
            </span>
          </button>

          {/* Tab 4: Attendance */}
          <button
            type="button"
            onClick={() => onNavigate?.('attendance')}
            className="flex-1 py-2 px-1.5 rounded-2xl hover:bg-slate-100/70 text-slate-700 flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
          >
            <Calendar size={16} strokeWidth={2.2} className="text-slate-600 shrink-0" />
            <span className="text-[11px] font-extrabold tracking-tight leading-none text-slate-700">
              Attendance
            </span>
          </button>

          {/* Tab 5: Reports */}
          <button
            type="button"
            onClick={() => onNavigate?.('reports')}
            className="flex-1 py-2 px-1.5 rounded-2xl hover:bg-slate-100/70 text-slate-700 flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
          >
            <FileText size={16} strokeWidth={2.2} className="text-slate-600 shrink-0" />
            <span className="text-[11px] font-extrabold tracking-tight leading-none text-slate-700">
              Reports
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
};

export default StaffLeaderboardPage;
