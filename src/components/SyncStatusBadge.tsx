import React from 'react';
import { Check, RefreshCw, AlertTriangle, WifiOff } from 'lucide-react';
import { useRealtimeData } from '../context/RealtimeDataContext';

interface SyncStatusBadgeProps {
  variant?: 'compact' | 'hero' | 'detailed';
  isNight?: boolean;
  onClick?: () => void;
}

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({
  variant = 'compact',
  isNight = false,
  onClick,
}) => {
  const { syncStatus, lastSyncedAt, pendingWritesCount, syncError } = useRealtimeData();

  const formattedTime = lastSyncedAt
    ? lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'Not yet';

  if (variant === 'hero') {
    const config = {
      synced: {
        dot: 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]',
        pill: isNight
          ? 'text-emerald-300 bg-emerald-950/80 border border-emerald-500/40'
          : 'text-emerald-700 bg-emerald-100/90',
        label: 'Live Synced',
      },
      syncing: {
        dot: 'bg-amber-500 animate-ping',
        pill: isNight
          ? 'text-amber-300 bg-amber-950/80 border border-amber-500/40'
          : 'text-amber-700 bg-amber-100/90',
        label: 'Syncing...',
      },
      error: {
        dot: 'bg-rose-500',
        pill: isNight
          ? 'text-rose-300 bg-rose-950/80 border border-rose-500/40'
          : 'text-rose-700 bg-rose-100/90',
        label: 'Sync Error',
      },
      offline: {
        dot: 'bg-slate-400',
        pill: isNight
          ? 'text-slate-300 bg-slate-800/80 border border-slate-500/40'
          : 'text-slate-600 bg-slate-200/90',
        label: 'Offline',
      },
    }[syncStatus];

    return (
      <div
        className="flex items-center gap-1 mt-0.5"
        title={`Last server sync: ${formattedTime}${syncError ? ` (${syncError})` : ''}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dot}`} />
        <span className={`text-[8.5px] font-bold px-1.5 py-0.2 rounded-full leading-none ${config.pill}`}>
          {config.label}
        </span>
      </div>
    );
  }

  if (variant === 'detailed') {
    const styles = {
      synced: 'bg-[#DCFCE7] border-[#BBF7D0] text-[#15803D]',
      syncing: 'bg-amber-50 border-amber-200 text-amber-700',
      error: 'bg-rose-50 border-rose-200 text-[#E30613]',
      offline: 'bg-slate-100 border-slate-300 text-slate-600',
    }[syncStatus];

    const label = {
      synced: `Live Synced • ${formattedTime}`,
      syncing: pendingWritesCount > 0 ? `Syncing (${pendingWritesCount})...` : 'Syncing...',
      error: 'Connection Error',
      offline: 'Offline Mode',
    }[syncStatus];

    return (
      <button
        type="button"
        onClick={onClick}
        className={`px-2.5 py-1 rounded-full border text-[10.5px] font-bold inline-flex items-center gap-1.5 shrink-0 ${styles}`}
      >
        {syncStatus === 'synced' && <Check size={12} strokeWidth={2.8} />}
        {syncStatus === 'syncing' && <RefreshCw size={11} className="animate-spin" />}
        {syncStatus === 'error' && <AlertTriangle size={11} />}
        {syncStatus === 'offline' && <WifiOff size={11} />}
        <span>{label}</span>
      </button>
    );
  }

  // Default: 'compact' pill matching Settings -> Sync & Backup badge
  const compactConfig = {
    synced: {
      cls: 'bg-[#DCFCE7] border-[#BBF7D0] text-[#15803D]',
      icon: <Check size={12} strokeWidth={2.8} />,
      text: 'Live Synced',
    },
    syncing: {
      cls: 'bg-amber-50 border-amber-200 text-amber-700',
      icon: <RefreshCw size={11} strokeWidth={2.5} className="animate-spin" />,
      text: 'Syncing',
    },
    error: {
      cls: 'bg-rose-50 border-rose-200 text-[#E30613]',
      icon: <AlertTriangle size={11} strokeWidth={2.5} />,
      text: 'Sync Error',
    },
    offline: {
      cls: 'bg-slate-100 border-slate-300 text-slate-600',
      icon: <WifiOff size={11} strokeWidth={2.5} />,
      text: 'Offline',
    },
  }[syncStatus];

  return (
    <span
      title={`Last server sync: ${formattedTime}`}
      className={`px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${compactConfig.cls}`}
    >
      {compactConfig.icon}
      <span>{compactConfig.text}</span>
    </span>
  );
};
