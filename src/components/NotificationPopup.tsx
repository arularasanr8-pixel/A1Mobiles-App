import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  X,
  ShoppingCart,
  Wrench,
  Package,
  Users,
  ClipboardList,
  UserCheck,
  ChevronRight,
  Sparkles,
  Check
} from 'lucide-react';
import { getNotificationRelativeTime } from '../lib/notifications';

export interface NotificationPopupItem {
  id: string;
  category: string;
  type?: string;
  title: string;
  description: string;
  createdAt?: any;
  date?: string;
  time?: string;
  branch?: string;
  branchId?: string;
  readBy?: string[];
  referenceId?: string;
  relatedRecordId?: string;
}

interface NotificationPopupProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationPopupItem[];
  unreadCount?: number;
  currentUserId?: string;
  currentStaffId?: string;
  onSelectNotification: (notificationId: string) => void;
  onViewAll: () => void;
  onMarkAllAsRead?: () => void;
}

export const NotificationPopup: React.FC<NotificationPopupProps> = ({
  isOpen,
  onClose,
  notifications = [],
  unreadCount = 0,
  currentUserId = '',
  currentStaffId = '',
  onSelectNotification,
  onViewAll,
  onMarkAllAsRead,
}) => {
  const popupRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Take the latest 5 notifications
  const recentNotifications = notifications.slice(0, 5);

  const isItemUnread = (item: NotificationPopupItem) => {
    const readers = item.readBy || [];
    const uid = (currentUserId || '').trim();
    const stfid = (currentStaffId || '').trim();
    return !readers.includes(uid) && !readers.includes(stfid);
  };

  // Resolve category icon and styling
  const getCategoryDetails = (cat?: string, title?: string) => {
    const c = (cat || '').toLowerCase();
    const t = (title || '').toLowerCase();

    if (c === 'sales' || t.includes('sale') || t.includes('invoice')) {
      return {
        label: 'SALES',
        icon: ShoppingCart,
        iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        badgeBg: 'bg-emerald-100/70 text-emerald-800 border-emerald-300/60',
      };
    }
    if (c === 'service' || t.includes('service') || t.includes('repair')) {
      return {
        label: 'SERVICE',
        icon: Wrench,
        iconBg: 'bg-blue-50 text-blue-700 border-blue-200/80',
        badgeBg: 'bg-blue-100/70 text-blue-800 border-blue-300/60',
      };
    }
    if (c === 'stock' || t.includes('stock')) {
      return {
        label: 'STOCK',
        icon: Package,
        iconBg: 'bg-amber-50 text-amber-800 border-amber-200/80',
        badgeBg: 'bg-amber-100/70 text-amber-900 border-amber-300/60',
      };
    }
    if (c === 'customer' || t.includes('customer')) {
      return {
        label: 'CUSTOMER',
        icon: Users,
        iconBg: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
        badgeBg: 'bg-indigo-100/70 text-indigo-800 border-indigo-300/60',
      };
    }
    if (c === 'needs' || t.includes('need')) {
      return {
        label: 'NEEDS',
        icon: ClipboardList,
        iconBg: 'bg-purple-50 text-purple-700 border-purple-200/80',
        badgeBg: 'bg-purple-100/70 text-purple-900 border-purple-300/60',
      };
    }
    if (c === 'attendance' || c === 'staff' || t.includes('check-in') || t.includes('check-out')) {
      return {
        label: 'ATTENDANCE',
        icon: UserCheck,
        iconBg: 'bg-rose-50 text-[#FF1E56] border-rose-200/80',
        badgeBg: 'bg-rose-100/70 text-[#FF1E56] border-rose-300/60',
      };
    }
    return {
      label: 'ALERT',
      icon: Bell,
      iconBg: 'bg-rose-50 text-[#FF1E56] border-rose-200/80',
      badgeBg: 'bg-rose-100/70 text-[#FF1E56] border-rose-300/60',
    };
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] pointer-events-auto flex justify-center">
        {/* Transparent Backdrop to detect click outside */}
        <div 
          onClick={onClose} 
          className="absolute inset-0 bg-black/10 backdrop-blur-[2px] transition-opacity" 
        />

        {/* Mobile App Container Frame Boundary (400px) */}
        <div className="w-full max-w-[400px] relative h-full pointer-events-none px-2 sm:px-0">
          {/* Floating Popup Card inside App Canvas */}
          <motion.div
            ref={popupRef}
            initial={{ opacity: 0, scale: 0.92, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: -10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            style={{
              backdropFilter: 'blur(18px)',
              WebkitBackdropFilter: 'blur(18px)',
              backgroundColor: 'rgba(255, 255, 255, 0.88)',
            }}
            className="pointer-events-auto absolute top-14 right-1 sm:right-0 w-[calc(100%-8px)] sm:w-[348px] max-w-[348px] max-h-[420px] rounded-[18px] border border-white/85 shadow-[0_12px_36px_rgba(255,175,195,0.38),inset_0_1px_2px_rgba(255,255,255,0.9)] flex flex-col overflow-hidden z-[130] text-left select-none"
          >
            {/* Header */}
            <div className="px-3.5 py-2.5 border-b border-white/80 bg-white/40 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-rose-500/15 text-[#FF1E56] flex items-center justify-center shrink-0 border border-rose-200/60">
                  <Bell size={13} strokeWidth={2.4} />
                </div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[13px] font-black text-[#0F172A] tracking-tight leading-none">
                    Notifications
                  </h3>
                  {unreadCount > 0 ? (
                    <span className="text-[9.5px] font-black px-1.5 py-0.5 rounded-full bg-[#FF1E56] text-white leading-none shadow-2xs">
                      {unreadCount} New
                    </span>
                  ) : (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200/60 leading-none">
                      Caught up
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1">
                {unreadCount > 0 && onMarkAllAsRead && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMarkAllAsRead();
                    }}
                    title="Mark all as read"
                    className="px-2 py-1 rounded-lg text-[9px] font-bold text-slate-600 hover:text-[#FF1E56] hover:bg-white/80 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Check size={11} strokeWidth={2.4} />
                    <span>Read all</span>
                  </button>
                )}

                {/* Close Button */}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-7 h-7 rounded-full bg-white/70 hover:bg-rose-50 text-slate-500 hover:text-[#FF1E56] border border-white/90 flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                  title="Close"
                  aria-label="Close"
                >
                  <X size={14} strokeWidth={2.4} />
                </button>
              </div>
            </div>

            {/* Scrollable Notification List */}
            <div className="flex-1 overflow-y-auto divide-y divide-white/60 p-1.5 max-h-[300px] overscroll-contain">
              {recentNotifications.length === 0 ? (
                <div className="py-8 px-4 text-center flex flex-col items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-300 flex items-center justify-center mb-2 border border-rose-100">
                    <Sparkles size={18} />
                  </div>
                  <p className="text-xs font-bold text-slate-600">No recent notifications</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Updates on sales, services, stock and needs will appear here.
                  </p>
                </div>
              ) : (
                recentNotifications.map((n, idx) => {
                  const unread = isItemUnread(n);
                  const catDetails = getCategoryDetails(n.category, n.title);
                  const IconComp = catDetails.icon;
                  const relativeTime = getNotificationRelativeTime(n.createdAt || n.date);

                  return (
                    <div
                      key={(n as any)._docId || `${n.id || 'notif'}-${idx}`}
                      onClick={() => {
                        onClose();
                        onSelectNotification(n.id);
                      }}
                      className={`relative p-2.5 rounded-[12px] transition-all cursor-pointer flex items-start gap-2.5 group ${
                        unread
                          ? 'bg-white/70 hover:bg-white/90 shadow-2xs'
                          : 'bg-white/30 hover:bg-white/60 opacity-90'
                      }`}
                    >
                      {/* Category Icon */}
                      <div
                        className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 shadow-2xs ${catDetails.iconBg}`}
                      >
                        <IconComp size={13} strokeWidth={2.4} />
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0 pr-1">
                        <div className="flex items-center justify-between gap-1 leading-none mb-1">
                          <span
                            className={`text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded border leading-none tracking-wider ${catDetails.badgeBg}`}
                          >
                            {catDetails.label}
                          </span>
                          <span className="text-[9px] font-bold text-slate-400 font-mono">
                            {relativeTime}
                          </span>
                        </div>

                        <h4
                          className={`text-[11.5px] leading-snug tracking-tight truncate group-hover:text-[#FF1E56] transition-colors ${
                            unread ? 'font-black text-[#0F172A]' : 'font-bold text-slate-700'
                          }`}
                        >
                          {n.title}
                        </h4>

                        <p className="text-[10px] font-medium text-slate-500 line-clamp-2 mt-0.5 leading-tight">
                          {n.description || (n as any).body || (n as any).message || ''}
                        </p>
                      </div>

                      {/* Unread Pink Dot Indicator */}
                      {unread && (
                        <span className="w-2 h-2 rounded-full bg-[#FF1E56] shrink-0 mt-1 shadow-[0_0_6px_rgba(255,30,86,0.6)] animate-pulse" />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Full-width View All Button */}
            <div className="p-2 border-t border-white/80 bg-white/50 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewAll();
                }}
                style={{
                  background: 'linear-gradient(135deg, #FF2D55 0%, #E11D48 100%)',
                }}
                className="w-full py-2 px-3 rounded-[12px] text-white text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-[0_4px_16px_rgba(255,45,85,0.35)] hover:shadow-[0_6px_20px_rgba(255,45,85,0.45)] hover:scale-[1.01] active:scale-[0.98] transition-all cursor-pointer"
              >
                <span>VIEW ALL NOTIFICATIONS</span>
                <ChevronRight size={13} strokeWidth={2.8} />
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </AnimatePresence>
  );
};

export default NotificationPopup;
