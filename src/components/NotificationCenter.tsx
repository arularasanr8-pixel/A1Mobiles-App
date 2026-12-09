import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  ArrowLeft,
  Search,
  Check,
  MoreVertical,
  Bell,
  ShoppingCart,
  Wrench,
  Package,
  Users,
  FileText,
  UserCheck,
  Calendar,
  Mail,
  SlidersHorizontal,
  ChevronRight,
  ChevronDown,
  Trash2,
  X,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  getNotificationPreferences, 
  saveNotificationPreferences, 
  NotificationPreferences 
} from '../lib/notifications';

interface NotificationCenterProps {
  currentUser: any;
  notifications: any[];
  visibleNotifications: any[];
  unreadNotifications: any[];
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  setActiveTab: (tab: string) => void;
  setShowReceipt?: (txn: any) => void;
  setShowJobSheet?: (txn: any) => void;
  transactions?: any[];
  onBack?: () => void;
  highlightedNotificationId?: string | null;
  onClearHighlightedNotification?: () => void;
}

type FilterTab = 'All' | 'Unread' | 'Today' | 'Type';

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  currentUser,
  notifications,
  visibleNotifications,
  unreadNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
  setActiveTab,
  setShowReceipt,
  setShowJobSheet,
  transactions = [],
  onBack,
  highlightedNotificationId,
  onClearHighlightedNotification
}) => {
  // Filter States matching reference design
  const [activeFilterTab, setActiveFilterTab] = useState<FilterTab>('All');
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [isTypeDropdownOpen, setIsTypeDropdownOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const typeDropdownRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (typeDropdownRef.current && !typeDropdownRef.current.contains(e.target as Node)) {
        setIsTypeDropdownOpen(false);
      }
    };
    if (isTypeDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isTypeDropdownOpen]);

  // Branch isolation enforcement:
  // Admin sees all branches. Staff sees only their assigned branch or 'all'
  const branchFilteredList = useMemo(() => {
    if (!currentUser) return [];
    const isAdmin = currentUser.role === 'admin' || (currentUser.staffId || '').toUpperCase() === 'ADMIN001';
    const userBranch = (currentUser.branch || '').toLowerCase();

    return visibleNotifications.filter(n => {
      if (isAdmin) return true;
      const notifBranch = (n.branch || n.branchId || 'all').toLowerCase();
      if (notifBranch === 'all') return true;
      if (userBranch.includes('koli') && notifBranch.includes('koli')) return true;
      if (userBranch.includes('vala') && notifBranch.includes('vala')) return true;
      return userBranch === notifBranch;
    });
  }, [visibleNotifications, currentUser]);

  // Unread count strictly for this user
  const unreadCount = useMemo(() => {
    return branchFilteredList.filter(n => {
      const isUnread = !n.readBy?.includes(currentUser?.id) && !n.readBy?.includes(currentUser?.staffId);
      return isUnread;
    }).length;
  }, [branchFilteredList, currentUser]);

  // Date parsing helper in Asia/Kolkata timezone
  const getKolkataDateString = (dateObj: Date): string => {
    return dateObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
  };

  // Today and Yesterday date strings in Kolkata timezone
  const { todayStr, yesterdayStr } = useMemo(() => {
    const now = new Date();
    const tStr = getKolkataDateString(now);
    const yDate = new Date(now);
    yDate.setDate(yDate.getDate() - 1);
    const yStr = getKolkataDateString(yDate);
    return { todayStr: tStr, yesterdayStr: yStr };
  }, []);

  // Filtered notifications based on active filter button
  const filteredNotifications = useMemo(() => {
    return branchFilteredList.filter(n => {
      const isUnread = !n.readBy?.includes(currentUser?.id) && !n.readBy?.includes(currentUser?.staffId);

      // Parse notification date
      let notifDate: Date | null = null;
      if (n.createdAt) {
        if (typeof n.createdAt === 'number') notifDate = new Date(n.createdAt);
        else if (typeof n.createdAt === 'string') notifDate = new Date(n.createdAt);
        else if (n.createdAt.seconds) notifDate = new Date(n.createdAt.seconds * 1000);
        else if (n.createdAt.toDate) notifDate = n.createdAt.toDate();
      } else if (n.date) {
        notifDate = new Date(n.date);
      }

      const nKolkataStr = notifDate && !isNaN(notifDate.getTime()) ? getKolkataDateString(notifDate) : todayStr;

      // Filter: Unread
      if (activeFilterTab === 'Unread' && !isUnread) {
        return false;
      }

      // Filter: Today
      if (activeFilterTab === 'Today' && nKolkataStr !== todayStr) {
        return false;
      }

      // Filter: Type dropdown
      if (activeFilterTab === 'Type' && selectedType) {
        const cat = (n.category || '').toLowerCase();
        const type = (n.type || '').toLowerCase();
        const title = (n.title || '').toLowerCase();
        const target = selectedType.toLowerCase();

        if (target === 'sales') {
          if (!cat.includes('sale') && !type.includes('sale') && !title.includes('sale') && !title.includes('invoice')) return false;
        } else if (target === 'service') {
          if (!cat.includes('service') && !type.includes('service') && !title.includes('service')) return false;
        } else if (target === 'stock') {
          if (!cat.includes('stock') && !type.includes('stock') && !title.includes('stock')) return false;
        } else if (target === 'customer') {
          if (!cat.includes('customer') && !type.includes('customer') && !title.includes('customer')) return false;
        } else if (target === 'needs') {
          if (!cat.includes('need') && !type.includes('need') && !title.includes('need')) return false;
        } else if (target === 'attendance') {
          if (!cat.includes('attendance') && !cat.includes('staff') && !title.includes('check-in') && !title.includes('check-out')) return false;
        }
      }

      return true;
    });
  }, [branchFilteredList, activeFilterTab, selectedType, todayStr, currentUser]);

  // Group notifications into Today, Yesterday, and Earlier (strictly Kolkata timezone)
  const groupedNotifications = useMemo(() => {
    const today: any[] = [];
    const yesterday: any[] = [];
    const earlier: any[] = [];

    filteredNotifications.forEach(n => {
      let notifDate: Date | null = null;
      if (n.createdAt) {
        if (typeof n.createdAt === 'number') notifDate = new Date(n.createdAt);
        else if (typeof n.createdAt === 'string') notifDate = new Date(n.createdAt);
        else if (n.createdAt.seconds) notifDate = new Date(n.createdAt.seconds * 1000);
        else if (n.createdAt.toDate) notifDate = n.createdAt.toDate();
      } else if (n.date) {
        notifDate = new Date(n.date);
      }

      if (!notifDate || isNaN(notifDate.getTime())) {
        today.push(n);
        return;
      }

      const nKolkataStr = getKolkataDateString(notifDate);
      if (nKolkataStr === todayStr) {
        today.push(n);
      } else if (nKolkataStr === yesterdayStr) {
        yesterday.push(n);
      } else {
        earlier.push(n);
      }
    });

    // Sort latest first
    const sortByTime = (a: any, b: any) => {
      const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (Number(a.createdAt) || 0);
      const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (Number(b.createdAt) || 0);
      return timeB - timeA;
    };

    today.sort(sortByTime);
    yesterday.sort(sortByTime);
    earlier.sort(sortByTime);

    return { Today: today, Yesterday: yesterday, Earlier: earlier };
  }, [filteredNotifications, todayStr, yesterdayStr]);

  // Handle auto-scroll to highlighted notification when navigated from popup
  useEffect(() => {
    if (highlightedNotificationId) {
      setActiveFilterTab('All');
      setSelectedType(null);

      const timer = setTimeout(() => {
        const el = document.getElementById(`notif-card-${highlightedNotificationId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 300);

      const clearTimer = setTimeout(() => {
        if (onClearHighlightedNotification) {
          onClearHighlightedNotification();
        }
      }, 4000);

      return () => {
        clearTimeout(timer);
        clearTimeout(clearTimer);
      };
    }
  }, [highlightedNotificationId]);

  // Handle Mark All as Read
  const handleMarkAllAsRead = async () => {
    try {
      await markAllAsRead();
      showToast('All notifications marked as read');
    } catch (e) {
      console.error(e);
      showToast('Failed to mark notifications as read');
    }
  };

  // Handle Notification Card Tap -> Mark Read & Route to exact record
  const handleCardClick = async (n: any) => {
    if (!n.readBy?.includes(currentUser?.id)) {
      await markAsRead(n.id);
    }

    const cat = (n.category || '').toLowerCase();
    const type = (n.relatedRecordType || n.type || '').toLowerCase();
    const recordId = (n.relatedRecordId || n.referenceId || '').trim();

    // Sales Invoice Navigation
    if (cat === 'sales' || type === 'invoice' || type === 'sale' || type === 'sale_created') {
      const found = transactions.find(t => 
        t.id === recordId || 
        t.invoiceNo === recordId || 
        (t as any).txnId === recordId
      );
      if (found && setShowReceipt) {
        setShowReceipt(found);
        return;
      }
      setActiveTab('sales');
      return;
    }

    // Service Job Sheet Navigation
    if (cat === 'service' || type === 'service' || type === 'service_created' || type === 'service_status_changed') {
      const found = transactions.find(t => 
        t.id === recordId || 
        (t as any).serviceJobId === recordId
      );
      if (found && setShowJobSheet) {
        setShowJobSheet(found);
        return;
      }
      setActiveTab('service');
      return;
    }

    // Stock Navigation
    if (cat === 'stock' || type === 'stock') {
      setActiveTab('stock');
      return;
    }

    // Customer Navigation
    if (cat === 'customer' || type === 'customer') {
      setActiveTab('customers');
      return;
    }

    // Leave / Attendance Approval Navigation
    if (
      n.targetTab === 'attendance' ||
      n.pageId === 'attendance' ||
      n.leaveId ||
      type === 'leave_request' ||
      (n.title || '').toLowerCase().includes('leave')
    ) {
      setActiveTab('attendance');
      return;
    }

    // Attendance Navigation
    if (cat === 'attendance' || cat === 'staff' || type === 'attendance') {
      setActiveTab('team');
      return;
    }

    // Needs Navigation
    if (cat === 'needs' || type === 'needs' || type.includes('need')) {
      setActiveTab('needs');
      return;
    }

    // Default fallback
    if (n.pageId) {
      setActiveTab(n.pageId);
    }
  };

  // Format timestamp in Asia/Kolkata timezone matching reference image
  const formatCardTimestamp = (n: any, groupName: 'Today' | 'Yesterday' | 'Earlier'): { line1: string; line2?: string } => {
    let dateObj: Date | null = null;
    if (n.createdAt) {
      if (typeof n.createdAt === 'number') dateObj = new Date(n.createdAt);
      else if (typeof n.createdAt === 'string') dateObj = new Date(n.createdAt);
      else if (n.createdAt.seconds) dateObj = new Date(n.createdAt.seconds * 1000);
      else if (n.createdAt.toDate) dateObj = n.createdAt.toDate();
    } else if (n.date) {
      dateObj = new Date(n.date);
    }

    if (!dateObj || isNaN(dateObj.getTime())) {
      return { line1: n.time || 'Just now' };
    }

    const now = new Date();
    const diffMs = now.getTime() - dateObj.getTime();
    const diffMin = Math.floor(diffMs / 60000);

    const kolkataTimeStr = dateObj.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });

    const kolkataDateStr = dateObj.toLocaleDateString('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    if (groupName === 'Today') {
      if (diffMin < 1) return { line1: 'Just now' };
      if (diffMin < 60) return { line1: `${diffMin} min ago` };
      const hours = Math.floor(diffMin / 60);
      return { line1: `${hours} hr ago` };
    }

    if (groupName === 'Yesterday') {
      return { line1: 'Yesterday', line2: kolkataTimeStr };
    }

    return { line1: kolkataDateStr, line2: kolkataTimeStr };
  };

  // Category Configuration and Content Parser matching exact reference design
  const parseNotificationCard = (n: any) => {
    const cat = (n.category || '').toLowerCase();
    const type = (n.type || '').toLowerCase();
    const title = n.title || '';
    const desc = n.description || n.message || n.body || '';

    // 1. Sales
    if (cat.includes('sale') || type.includes('sale') || title.toLowerCase().includes('sale') || title.toLowerCase().includes('invoice')) {
      const priceVal = n.price || n.amount;
      const formattedPrice = priceVal !== undefined ? `₹${Number(priceVal).toLocaleString('en-IN')}` : null;
      const model = n.model || n.deviceModel || n.itemName || (desc.includes('for') ? desc.split('for')[0] : 'Item');
      const invoice = n.relatedRecordId || n.referenceId || n.id || '';

      return {
        category: 'Sales',
        iconBg: 'bg-[#FFE4EB] border border-[#FFD0DD]',
        iconColor: 'text-[#FF285C]',
        icon: ShoppingCart,
        title: title || 'New Sale Created',
        line2: (
          <span className="truncate block font-semibold text-slate-800">
            {model} {formattedPrice && <>- <span className="text-[#FF285C] font-bold">{formattedPrice}</span></>}
          </span>
        ),
        line3: (
          <span className="text-[11px] text-[#64748B] font-medium truncate block">
            {invoice ? `Invoice No: ${invoice}` : (n.customerName ? `Customer: ${n.customerName}` : desc)}
          </span>
        )
      };
    }

    // 2. Service
    if (cat.includes('service') || type.includes('service') || title.toLowerCase().includes('service')) {
      const srvId = n.relatedRecordId || n.referenceId || n.jobSheetNo || 'SRV';
      const statusText = n.status || (title.includes('Delivered') ? 'Delivered' : (title.includes('Ready') ? 'Ready for Pickup' : (title.includes('Repair') ? 'Repairing' : 'Checking')));
      const isGreenStatus = statusText.toLowerCase().includes('ready') || statusText.toLowerCase().includes('delivered');

      return {
        category: 'Service',
        iconBg: 'bg-[#E0F2FE] border border-[#BAE6FD]',
        iconColor: 'text-[#0284C7]',
        icon: Wrench,
        title: title || 'Service Status Updated',
        line2: (
          <span className="truncate block font-semibold text-slate-800">
            {srvId} - <span className={isGreenStatus ? 'text-[#059669] font-bold' : 'text-[#0284C7] font-bold'}>{statusText}</span>
          </span>
        ),
        line3: (
          <span className="text-[11px] text-[#64748B] font-medium truncate block">
            {n.customerName ? `Customer: ${n.customerName}` : (n.deviceModel ? `Device: ${n.deviceModel}` : desc)}
          </span>
        )
      };
    }

    // 3. Stock
    if (cat.includes('stock') || type.includes('stock') || title.toLowerCase().includes('stock')) {
      const prodName = n.productName || n.name || n.itemName || 'Stock Item';
      const qty = n.quantity !== undefined ? `${n.quantity} PCS` : (n.stock !== undefined ? `${n.stock} PCS` : '');
      const itemId = n.relatedRecordId || n.productId || n.referenceId || n.id || '';

      return {
        category: 'Stock',
        iconBg: 'bg-[#FFEDD5] border border-[#FED7AA]',
        iconColor: 'text-[#EA580C]',
        icon: Package,
        title: title || 'New Stock Added',
        line2: (
          <span className="truncate block font-semibold text-slate-800">
            {prodName} {qty && <>- <span className="text-[#EA580C] font-bold">{qty}</span></>}
          </span>
        ),
        line3: (
          <span className="text-[11px] text-[#64748B] font-medium truncate block">
            {itemId ? `Item ID: ${itemId}` : desc}
          </span>
        )
      };
    }

    // 4. Customer
    if (cat.includes('customer') || type.includes('customer') || title.toLowerCase().includes('customer')) {
      const custName = n.customerName || n.name || 'Customer';
      const mobile = n.customerMobile || n.phone || n.mobile || '';

      return {
        category: 'Customer',
        iconBg: 'bg-[#D1FAE5] border border-[#A7F3D0]',
        iconColor: 'text-[#059669]',
        icon: Users,
        title: title || 'New Customer Registered',
        line2: (
          <span className="truncate block font-bold text-[#17213A]">
            {custName}
          </span>
        ),
        line3: (
          <span className="text-[11px] text-[#64748B] font-medium truncate block">
            {mobile ? `Mobile: ${mobile}` : desc}
          </span>
        )
      };
    }

    // 5. Needs
    if (cat.includes('need') || type.includes('need') || title.toLowerCase().includes('need')) {
      const itemName = n.itemName || n.name || 'Needs Item';
      const isQtyUpdate = title.toLowerCase().includes('update') || desc.toLowerCase().includes('update');
      const qty = n.quantity !== undefined ? `${n.quantity} PCS` : '';

      return {
        category: 'Needs',
        iconBg: 'bg-[#F3E8FF] border border-[#E9D5FF]',
        iconColor: 'text-[#9333EA]',
        icon: FileText,
        title: title || 'Needs Updated',
        line2: (
          <span className="truncate block font-semibold text-slate-800">
            {itemName} {isQtyUpdate ? '- Quantity Updated' : (qty ? <>- <span className="text-[#9333EA] font-bold">{qty}</span></> : '')}
          </span>
        ),
        line3: (
          <span className="text-[11px] text-[#64748B] font-medium truncate block">
            {desc || (n.relatedRecordId ? `Item ID: ${n.relatedRecordId}` : 'Requirement updated')}
          </span>
        )
      };
    }

    // 6. Leave Approval Requests & Responses
    if (
      type === 'leave_request' ||
      n.leaveId ||
      title.toLowerCase().includes('leave')
    ) {
      const isApproved = title.toLowerCase().includes('approved');
      const isDeclined = title.toLowerCase().includes('declined') || title.toLowerCase().includes('rejected');

      return {
        category: 'Attendance',
        iconBg: isApproved
          ? 'bg-emerald-100 border border-emerald-200'
          : isDeclined
          ? 'bg-rose-100 border border-rose-200'
          : 'bg-amber-100 border border-amber-200',
        iconColor: isApproved
          ? 'text-emerald-700'
          : isDeclined
          ? 'text-rose-700'
          : 'text-amber-700',
        icon: Calendar,
        title: title || 'Leave Request',
        line2: (
          <span className="truncate block font-semibold text-slate-800">
            {desc || 'Leave approval update'}
          </span>
        ),
        line3: (
          <span className="text-[11px] text-[#64748B] font-medium truncate block">
            {isApproved ? 'Leave Confirmed' : isDeclined ? 'Request Declined' : 'Tap to review & approve'}
          </span>
        )
      };
    }

    // 7. Attendance / Staff
    if (cat.includes('attendance') || cat.includes('staff') || title.toLowerCase().includes('check-in') || title.toLowerCase().includes('check-out')) {
      const staffName = n.staffName || n.employeeName || n.customerName || 'Staff Member';
      const isCheckIn = title.toLowerCase().includes('check-in');

      return {
        category: 'Attendance',
        iconBg: 'bg-[#CCFBF1] border border-[#99F6E4]',
        iconColor: 'text-[#0D9488]',
        icon: UserCheck,
        title: title || (isCheckIn ? 'Staff Check-in' : 'Staff Check-out'),
        line2: (
          <span className="truncate block font-semibold text-slate-800">
            {staffName} - <span className="text-[#0D9488] font-bold">{isCheckIn ? 'Checked In' : 'Checked Out'}</span>
          </span>
        ),
        line3: (
          <span className="text-[11px] text-[#64748B] font-medium truncate block">
            {n.branch ? `Branch: ${n.branch}` : desc}
          </span>
        )
      };
    }

    // Generic Fallback
    return {
      category: 'General',
      iconBg: 'bg-pink-100 border border-pink-200',
      iconColor: 'text-[#FF285C]',
      icon: Bell,
      title: title || 'Notification',
      line2: (
        <span className="truncate block font-semibold text-slate-800">
          {desc || 'System update'}
        </span>
      ),
      line3: (
        <span className="text-[11px] text-[#64748B] font-medium truncate block">
          A1 MOBILES
        </span>
      )
    };
  };

  return (
    <div className="w-full min-h-screen select-none relative flex flex-col items-center justify-start overflow-x-hidden font-sans app-unified-bg bg-transparent pb-28 pt-3 sm:pt-4 text-left">
      {/* 400px Mobile Canvas Container */}
      <div className="w-full max-w-[400px] px-2 sm:px-0 z-20 space-y-3.5">
        
        {/* Toast Alert */}
        {toastMessage && (
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[300] bg-slate-900/95 text-white font-bold text-xs px-4 py-2.5 rounded-full shadow-2xl border border-white/15 flex items-center gap-2 max-w-[320px] text-center animate-in fade-in slide-in-from-top-2">
            <div className="w-2 h-2 rounded-full bg-[#FF285C] animate-pulse" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* ======================================================== */}
        {/* 1. PAGE HEADER (Exact Reference Design Match)            */}
        {/* ======================================================== */}
        <div 
          style={{
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
          }}
          className="w-full bg-white/45 backdrop-blur-xl border border-white/80 rounded-[30px] p-2 flex items-center justify-between shadow-[0_8px_24px_rgba(255,182,193,0.18)] transition-all select-none"
        >
          {/* Left: Circular Glass Back Button */}
          <button
            onClick={onBack || (() => setActiveTab('home'))}
            className="w-[42px] h-[42px] rounded-full bg-white/70 hover:bg-white border border-white/90 shadow-sm flex items-center justify-center text-[#17213A] active:scale-95 transition-all cursor-pointer shrink-0"
            title="Back"
            aria-label="Back"
          >
            <ArrowLeft size={19} strokeWidth={2.4} className="text-[#17213A]" />
          </button>

          {/* Center: Title & Subtitle */}
          <div className="text-center px-1 flex-1 min-w-0">
            <h1 className="font-black text-[17px] text-[#17213A] tracking-tight leading-tight">
              Notifications
            </h1>
            <p className="text-[11px] font-medium text-[#64748B] leading-none mt-0.5 truncate">
              Stay updated with your business
            </p>
          </div>

          {/* Right: Mark All as Read Pill Button */}
          <button
            onClick={handleMarkAllAsRead}
            className="rounded-2xl bg-white/60 hover:bg-white/85 border border-white/85 px-2.5 py-1.5 flex items-center gap-2 shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
            title="Mark all as read"
            aria-label="Mark all as read"
          >
            <div className="w-7 h-7 rounded-xl bg-[#FFE4EB] border border-[#FFD0DD] flex items-center justify-center text-[#FF285C] shrink-0">
              <Trash2 size={13} strokeWidth={2.4} />
            </div>
            <div className="text-left pr-0.5">
              <span className="block text-[9.5px] font-black text-[#17213A] leading-tight">Mark All</span>
              <span className="block text-[8.5px] font-bold text-[#64748B] leading-tight mt-0.5">as Read</span>
            </div>
          </button>
        </div>

        {/* ======================================================== */}
        {/* 2. FILTER BAR (All, Unread, Today, Type Dropdown)         */}
        {/* ======================================================== */}
        <div className="relative" ref={typeDropdownRef}>
          <div 
            style={{
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
            }}
            className="w-full bg-white/40 backdrop-blur-xl border border-white/75 rounded-full p-1.5 flex items-center justify-between gap-1 shadow-[0_4px_16px_rgba(255,182,193,0.16)] select-none"
          >
            {/* Filter 1: All */}
            <button
              onClick={() => {
                setActiveFilterTab('All');
                setSelectedType(null);
                setIsTypeDropdownOpen(false);
              }}
              className={`flex-1 py-1.5 px-2 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeFilterTab === 'All'
                  ? 'bg-gradient-to-r from-[#FF285C] to-[#E11D48] text-white shadow-[0_4px_14px_rgba(255,40,92,0.35)] border border-white/40'
                  : 'bg-white/50 hover:bg-white/70 text-[#17213A] border border-white/80'
              }`}
            >
              <Bell size={13} className={activeFilterTab === 'All' ? 'text-white fill-white' : 'text-slate-600'} />
              <span>All</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[9.5px] font-mono font-bold leading-tight ${
                activeFilterTab === 'All' ? 'bg-white text-[#FF285C]' : 'bg-[#FF285C] text-white'
              }`}>
                {branchFilteredList.length}
              </span>
            </button>

            {/* Filter 2: Unread */}
            <button
              onClick={() => {
                setActiveFilterTab('Unread');
                setSelectedType(null);
                setIsTypeDropdownOpen(false);
              }}
              className={`flex-1 py-1.5 px-2 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeFilterTab === 'Unread'
                  ? 'bg-gradient-to-r from-[#FF285C] to-[#E11D48] text-white shadow-[0_4px_14px_rgba(255,40,92,0.35)] border border-white/40'
                  : 'bg-white/50 hover:bg-white/70 text-[#17213A] border border-white/80'
              }`}
            >
              <Mail size={13} className={activeFilterTab === 'Unread' ? 'text-white' : 'text-slate-600'} />
              <span>Unread</span>
              {unreadCount > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[9.5px] font-mono font-bold leading-tight ${
                  activeFilterTab === 'Unread' ? 'bg-white text-[#FF285C]' : 'bg-[#FF285C] text-white'
                }`}>
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Filter 3: Today */}
            <button
              onClick={() => {
                setActiveFilterTab('Today');
                setSelectedType(null);
                setIsTypeDropdownOpen(false);
              }}
              className={`flex-1 py-1.5 px-2.5 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeFilterTab === 'Today'
                  ? 'bg-gradient-to-r from-[#FF285C] to-[#E11D48] text-white shadow-[0_4px_14px_rgba(255,40,92,0.35)] border border-white/40'
                  : 'bg-white/50 hover:bg-white/70 text-[#17213A] border border-white/80'
              }`}
            >
              <Calendar size={13} className={activeFilterTab === 'Today' ? 'text-white' : 'text-slate-600'} />
              <span>Today</span>
            </button>

            {/* Filter 4: Type (Dropdown) */}
            <button
              onClick={() => setIsTypeDropdownOpen(!isTypeDropdownOpen)}
              className={`flex-1 py-1.5 px-2 rounded-full text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                activeFilterTab === 'Type'
                  ? 'bg-gradient-to-r from-[#FF285C] to-[#E11D48] text-white shadow-[0_4px_14px_rgba(255,40,92,0.35)] border border-white/40'
                  : 'bg-white/50 hover:bg-white/70 text-[#17213A] border border-white/80'
              }`}
            >
              <SlidersHorizontal size={13} className={activeFilterTab === 'Type' ? 'text-white' : 'text-slate-600'} />
              <span className="truncate max-w-[48px]">{selectedType || 'Type'}</span>
              <ChevronDown size={12} className={activeFilterTab === 'Type' ? 'text-white' : 'text-slate-500'} />
            </button>
          </div>

          {/* Type Dropdown Floating Menu */}
          {isTypeDropdownOpen && (
            <div 
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="absolute right-0 top-full mt-2 w-52 bg-white/95 backdrop-blur-2xl rounded-2xl shadow-2xl border border-white/90 p-1.5 z-50 text-left animate-in fade-in zoom-in-95 select-none"
            >
              <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Filter by Category
              </div>

              {[
                { id: null, label: 'All Types', icon: Bell, color: 'text-[#FF285C]' },
                { id: 'Sales', label: 'Sales', icon: ShoppingCart, color: 'text-[#FF285C]' },
                { id: 'Service', label: 'Service', icon: Wrench, color: 'text-[#0284C7]' },
                { id: 'Stock', label: 'Stock', icon: Package, color: 'text-[#EA580C]' },
                { id: 'Customer', label: 'Customer', icon: Users, color: 'text-[#059669]' },
                { id: 'Needs', label: 'Needs', icon: FileText, color: 'text-[#9333EA]' },
                { id: 'Attendance', label: 'Attendance', icon: UserCheck, color: 'text-[#0D9488]' }
              ].map((item) => {
                const IconComponent = item.icon;
                const isSelected = selectedType === item.id || (!selectedType && item.id === null && activeFilterTab !== 'Type');
                return (
                  <button
                    key={item.label}
                    onClick={() => {
                      if (item.id === null) {
                        setActiveFilterTab('All');
                        setSelectedType(null);
                      } else {
                        setActiveFilterTab('Type');
                        setSelectedType(item.id);
                      }
                      setIsTypeDropdownOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                      isSelected ? 'bg-pink-50 text-[#FF285C]' : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <IconComponent size={15} className={item.color} />
                      <span>{item.label}</span>
                    </div>
                    {isSelected && <Check size={14} className="text-[#FF285C]" strokeWidth={2.5} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ======================================================== */}
        {/* 3. GROUPED NOTIFICATIONS LIST (Today, Yesterday, Earlier) */}
        {/* ======================================================== */}
        {filteredNotifications.length === 0 ? (
          /* Empty State Liquid Glass Card */
          <div 
            style={{
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
            }}
            className="w-full mt-6 bg-white/45 backdrop-blur-xl rounded-[28px] p-8 text-center border border-white/80 shadow-[0_8px_24px_rgba(255,182,193,0.18)] flex flex-col items-center justify-center space-y-3 select-none"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#FFE4EB] border border-[#FFD0DD] shadow-sm flex items-center justify-center text-[#FF285C]">
              <Bell size={26} strokeWidth={2.2} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#17213A] tracking-tight">No notifications found</h3>
              <p className="text-xs text-[#64748B] font-medium mt-1 leading-relaxed max-w-[260px] mx-auto">
                {activeFilterTab === 'Unread'
                  ? 'Great job! You have read all your notifications.'
                  : activeFilterTab === 'Today'
                  ? 'No activity records logged today yet.'
                  : 'New activity records will automatically appear here in real-time.'}
              </p>
            </div>
            {activeFilterTab !== 'All' && (
              <button
                onClick={() => {
                  setActiveFilterTab('All');
                  setSelectedType(null);
                }}
                className="mt-2 px-4 py-1.5 rounded-full bg-white/80 border border-white/90 text-[#FF285C] font-bold text-xs shadow-xs hover:bg-white cursor-pointer active:scale-95 transition-all"
              >
                View all notifications
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4 pt-1">
            {(['Today', 'Yesterday', 'Earlier'] as const).map((groupName) => {
              const list = groupedNotifications[groupName];
              if (!list || list.length === 0) return null;

              return (
                <div 
                  key={groupName}
                  style={{
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                  }}
                  className="rounded-[26px] bg-white/40 backdrop-blur-xl border border-white/75 p-3 space-y-2.5 shadow-[0_8px_24px_rgba(255,182,193,0.16)] select-none"
                >
                  {/* Group Header Row inside Translucent Panel */}
                  <div className="flex items-center justify-between px-1 pt-0.5 pb-1">
                    <h2 className="font-black text-[14.5px] text-[#17213A] tracking-tight">
                      {groupName}
                    </h2>
                    <span className="text-[10px] font-bold text-[#64748B] bg-white/60 px-2.5 py-0.5 rounded-full border border-white/70 shadow-2xs font-mono">
                      {list.length} Notification{list.length > 1 ? 's' : ''}
                    </span>
                  </div>

                  {/* Individual Notification Cards */}
                  <div className="space-y-2.5">
                    <AnimatePresence initial={false}>
                      {list.map((n: any, idx: number) => {
                        const isUnread = !n.readBy?.includes(currentUser?.id) && !n.readBy?.includes(currentUser?.staffId);
                        const isHighlighted = highlightedNotificationId === n.id;
                        const cardConfig = parseNotificationCard(n);
                        const IconComponent = cardConfig.icon;
                        const timeInfo = formatCardTimestamp(n, groupName);

                        return (
                          <motion.div
                            key={n._docId || `${n.id || 'notif'}-${idx}`}
                            id={`notif-card-${n.id}`}
                            layout
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ 
                              opacity: 1, 
                              y: 0,
                              scale: isHighlighted ? [1, 1.02, 1] : 1
                            }}
                            transition={{ duration: 0.35 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            onClick={() => handleCardClick(n)}
                            style={{
                              backdropFilter: 'blur(16px)',
                              WebkitBackdropFilter: 'blur(16px)',
                            }}
                            className={`rounded-[20px] p-3 bg-white/60 hover:bg-white/75 backdrop-blur-md border border-white/85 shadow-[0_4px_16px_rgba(255,182,193,0.12)] flex items-center gap-3 transition-all cursor-pointer active:scale-[0.99] group ${
                              isHighlighted ? 'ring-2 ring-[#FF285C] shadow-[0_0_24px_rgba(255,40,92,0.45)]' : ''
                            }`}
                          >
                            {/* Left: Pastel Rounded-Square Squircle Icon Container */}
                            <div className={`w-[44px] h-[44px] rounded-[16px] flex items-center justify-center shrink-0 shadow-xs ${cardConfig.iconBg}`}>
                              <IconComponent size={20} className={cardConfig.iconColor} strokeWidth={2.4} />
                            </div>

                            {/* Center: 3-Line Notification Content */}
                            <div className="flex-1 min-w-0 pr-1">
                              {/* Line 1: Bold Dark Navy Title */}
                              <h3 className="font-bold text-[13.5px] text-[#17213A] truncate leading-tight tracking-tight">
                                {cardConfig.title}
                              </h3>

                              {/* Line 2: Product / Status / Action with Colored Accent */}
                              <div className="text-[12px] text-slate-700 leading-snug mt-0.5">
                                {cardConfig.line2}
                              </div>

                              {/* Line 3: Invoice / ID / Customer details */}
                              <div className="mt-0.5">
                                {cardConfig.line3}
                              </div>
                            </div>

                            {/* Right: Timestamp + Pink Unread Dot + Circular Right Chevron */}
                            <div className="flex items-center gap-2 shrink-0 self-center">
                              {/* Timestamp in Asia/Kolkata timezone */}
                              <div className="text-right whitespace-nowrap">
                                <span className="block text-[10.5px] font-semibold text-slate-400 font-mono leading-tight">
                                  {timeInfo.line1}
                                </span>
                                {timeInfo.line2 && (
                                  <span className="block text-[9.5px] font-medium text-slate-400 font-mono leading-tight mt-0.5">
                                    {timeInfo.line2}
                                  </span>
                                )}
                              </div>

                              {/* Small Pink Unread Dot */}
                              {isUnread && (
                                <div className="w-2 h-2 rounded-full bg-[#FF285C] shadow-[0_0_8px_rgba(255,40,92,0.85)] shrink-0 animate-pulse" />
                              )}

                              {/* Circular Right Chevron Button */}
                              <div className="w-7 h-7 rounded-full bg-white/80 hover:bg-white border border-white/90 shadow-xs flex items-center justify-center text-slate-400 group-hover:text-slate-700 transition-colors shrink-0">
                                <ChevronRight size={13} strokeWidth={2.5} />
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>
    </div>
  );
};
