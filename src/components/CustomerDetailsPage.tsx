import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Menu,
  UserPlus,
  Users,
  Search,
  Clock,
  ArrowUpDown,
  Phone,
  Tag,
  ShoppingCart,
  MoreVertical,
  ChevronRight,
  Check,
  X,
  Mail,
  MapPin,
  MessageCircle,
  Edit2,
  Trash2,
  SlidersHorizontal,
  CheckCircle2,
} from 'lucide-react';
import { doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { notifyCustomerAdded } from '../lib/notifications';
import { useRealtimeData } from '../context/RealtimeDataContext';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  altPhone?: string;
  email?: string;
  address?: string;
  notes?: string;
  branch?: string;
  createdAt?: string;
  updatedAt?: string;
  spent?: number;
  status?: string;
  initials?: string;
  color?: string;
  hasService?: boolean;
  hasSales?: boolean;
  servicesCount?: number;
  salesCount?: number;
}

interface CustomerDetailsPageProps {
  currentUser?: any;
  selectedBranch?: string;
  transactions?: any[];
  onBack?: () => void;
  onSelectCustomer?: (customer: Customer) => void;
  setStatusMessage?: (msg: string | null) => void;
  initialSelectedCustomerId?: string;
  onOpenMenu?: () => void;
  initialMode?: 'existing' | 'new';
}

// Pastel avatar color palettes
const AVATAR_COLOR_PALETTES = [
  { bg: 'bg-[#FCE7F3]', text: 'text-[#DB2777]', border: 'border-[#FBCFE8]' }, // Pink
  { bg: 'bg-[#DBEAFE]', text: 'text-[#2563EB]', border: 'border-[#BFDBFE]' }, // Blue
  { bg: 'bg-[#FFEDD5]', text: 'text-[#EA580C]', border: 'border-[#FED7AA]' }, // Orange
  { bg: 'bg-[#DCFCE7]', text: 'text-[#16A34A]', border: 'border-[#BBF7D0]' }, // Green
  { bg: 'bg-[#F3E8FF]', text: 'text-[#9333EA]', border: 'border-[#E9D5FF]' }, // Purple
  { bg: 'bg-[#FFE4E6]', text: 'text-[#E11D48]', border: 'border-[#FECDD3]' }, // Rose
  { bg: 'bg-[#E0F2FE]', text: 'text-[#0284C7]', border: 'border-[#BAE6FD]' }, // Sky
  { bg: 'bg-[#FEF9C3]', text: 'text-[#CA8A04]', border: 'border-[#FEF08A]' }, // Yellow
];

// Helper to check if a name or string indicates a walk-in customer
const isWalkinCustomer = (name?: string, id?: string): boolean => {
  const n = (name || '').trim().toLowerCase();
  const i = (id || '').trim().toLowerCase();
  return (
    n === 'walk-in' ||
    n === 'walkin' ||
    n === 'walk in' ||
    n.includes('walk-in customer') ||
    n.includes('walkin customer') ||
    n.includes('walk in customer') ||
    i.includes('walkin') ||
    i.includes('walk-in')
  );
};

export const CustomerDetailsPage: React.FC<CustomerDetailsPageProps> = ({
  currentUser,
  selectedBranch = 'all',
  transactions = [],
  onBack,
  onSelectCustomer,
  setStatusMessage,
  initialSelectedCustomerId,
  onOpenMenu,
  initialMode = 'existing',
}) => {
  // Mode switch: 'existing' | 'new'
  const [activeMode, setActiveMode] = useState<'existing' | 'new'>(initialMode);

  useEffect(() => {
    if (initialMode) {
      setActiveMode(initialMode);
    }
  }, [initialMode]);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'name' | 'sales' | 'services'>('latest');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'service' | 'sales'>('all');
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Selected customer
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  // Customers data from centralized RealtimeDataContext
  const { customers: rtCustomers, isInitialLoading: rtLoading } = useRealtimeData();
  const [firestoreCustomers, setFirestoreCustomers] = useState<Customer[]>([]);
  const isLoading = rtLoading;

  // Three-dot Action Menu / Edit Modal
  const [menuCustomer, setMenuCustomer] = useState<Customer | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);

  // Success Toast state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (setStatusMessage) setStatusMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
      if (setStatusMessage) setStatusMessage(null);
    }, 3000);
  };

  // Form states for New Customer
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAltPhone, setFormAltPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formCustomerId, setFormCustomerId] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Generate next sequential customer ID
  const generateNextCustomerId = (customersList: Customer[]) => {
    let maxNum = 0;
    customersList.forEach((c) => {
      const match = (c.id || '').match(/CUST[-_]?(\d+)/i);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    const nextNum = maxNum + 1;
    return `CUST${String(nextNum).padStart(3, '0')}`;
  };

  // Sync customers list from shared RealtimeDataContext
  useEffect(() => {
    const list: Customer[] = [];
    rtCustomers.forEach((data: any) => {
      const docId = data.id || data._docId || '';
      const name = data.name || 'Unknown Customer';
      if (isWalkinCustomer(name, docId)) return;

      list.push({
        id: docId,
        name: name,
        phone: data.phone || data.mobile || '',
        altPhone: data.altPhone || '',
        email: data.email || '',
        address: data.address || '',
        notes: data.notes || '',
        branch: data.branch || 'main_branch',
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt || '',
        spent: Number(data.spent) || 0,
        status: data.status || 'Active',
        initials: data.initials || (name ? name.charAt(0).toUpperCase() : 'C'),
        color: data.color || '#FF2D55',
      });
    });
    setFirestoreCustomers(list);

    if (initialSelectedCustomerId && !selectedCustomer) {
      const found = list.find((c) => c.id === initialSelectedCustomerId);
      if (found) setSelectedCustomer(found);
    }
  }, [rtCustomers, initialSelectedCustomerId, selectedCustomer]);

  // Merge Firestore customers with any unique customers present in sales/service transactions
  // Explicitly excluding any walk-in customer records
  const mergedCustomers = useMemo(() => {
    const map = new Map<string, Customer>();

    // 1. Add Firestore customers first
    firestoreCustomers.forEach((c) => {
      if (isWalkinCustomer(c.name, c.id)) return;
      const key = (c.phone || c.id || c.name).trim().toLowerCase();
      if (key) map.set(key, { ...c });
    });

    // 2. Add customers extracted from transactions if not yet in database and NOT walkin
    transactions.forEach((txn) => {
      const phone = (txn.customerMobile || txn.phone || '').trim();
      const name = (txn.customerName || '').trim();
      if (!name && !phone) return;
      if (isWalkinCustomer(name, txn.customerId)) return;

      const key = (phone || name).toLowerCase();
      if (!map.has(key)) {
        const initial = name ? name.charAt(0).toUpperCase() : 'C';
        map.set(key, {
          id: txn.customerId || `CUST_${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
          name: name,
          phone: phone || 'N/A',
          address: txn.customerAddress || '',
          branch: txn.branch || 'main_branch',
          createdAt: txn.date || new Date().toISOString(),
          spent: Number(txn.price || txn.amount || 0),
          initials: initial,
        });
      }
    });

    // 3. Compute Service & Sales badges & history for every customer from transactions
    const result = Array.from(map.values())
      .filter((cust) => !isWalkinCustomer(cust.name, cust.id))
      .map((cust) => {
        const custPhone = (cust.phone || '').trim();
        const custName = (cust.name || '').trim().toLowerCase();

        // Find all transactions matching this customer by phone or name
        const matchingTxns = transactions.filter((t) => {
          const tPhone = (t.customerMobile || t.phone || '').trim();
          const tName = (t.customerName || '').trim().toLowerCase();
          if (custPhone && custPhone !== 'N/A' && tPhone && tPhone !== 'N/A') {
            return custPhone === tPhone;
          }
          return custName && tName && custName === tName;
        });

        const serviceTxns = matchingTxns.filter(
          (t) =>
            t.category === 'SERVICE' ||
            t.type === 'service' ||
            t.jobSheetNumber ||
            t.receivedDateTime ||
            t.technicianName
        );
        const salesTxns = matchingTxns.filter(
          (t) =>
            t.category === 'SALES' ||
            t.type === 'sale' ||
            t.paymentMode ||
            (!t.receivedDateTime && !t.jobSheetNumber)
        );

        // Total spent calculation
        const totalSpent = matchingTxns.reduce(
          (acc, t) => acc + (Number(t.price || t.amount || 0) || 0),
          0
        );

        return {
          ...cust,
          hasService: serviceTxns.length > 0 || cust.hasService === true,
          hasSales: salesTxns.length > 0 || cust.hasSales === true,
          servicesCount: serviceTxns.length,
          salesCount: salesTxns.length,
          spent: totalSpent > 0 ? totalSpent : cust.spent || 0,
        };
      });

    return result;
  }, [firestoreCustomers, transactions]);

  // Filtered & Sorted Customer List
  const filteredCustomers = useMemo(() => {
    let list = mergedCustomers.filter((c) => !isWalkinCustomer(c.name, c.id));

    // Search query filter (name, phone, or customer ID)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((c) => {
        const nameMatch = (c.name || '').toLowerCase().includes(q);
        const phoneMatch = (c.phone || '').toLowerCase().includes(q);
        const altPhoneMatch = (c.altPhone || '').toLowerCase().includes(q);
        const idMatch = (c.id || '').toLowerCase().includes(q);
        return nameMatch || phoneMatch || altPhoneMatch || idMatch;
      });
    }

    // Category badge filter
    if (filterType === 'service') {
      list = list.filter((c) => c.hasService);
    } else if (filterType === 'sales') {
      list = list.filter((c) => c.hasSales);
    }

    // Sorting
    if (sortBy === 'name') {
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    } else if (sortBy === 'sales') {
      list.sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
    } else if (sortBy === 'services') {
      list.sort((a, b) => (b.servicesCount || 0) - (a.servicesCount || 0));
    } else {
      // Latest created / updated first
      list.sort((a, b) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA;
      });
    }

    return list;
  }, [mergedCustomers, searchQuery, filterType, sortBy]);

  // Recent Customers (top 6 with latest activity or records, no walkins)
  const recentCustomers = useMemo(() => {
    return mergedCustomers
      .filter((c) => !isWalkinCustomer(c.name, c.id))
      .sort((a, b) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA;
      })
      .slice(0, 6);
  }, [mergedCustomers]);

  // Set default customer ID when switching to New Customer
  useEffect(() => {
    if (activeMode === 'new' && !formCustomerId) {
      setFormCustomerId(generateNextCustomerId(mergedCustomers));
    }
  }, [activeMode, mergedCustomers, formCustomerId]);

  // Get Avatar Color Palette
  const getAvatarPalette = (name: string, index: number) => {
    const charCode = (name || 'A').charCodeAt(0);
    const paletteIndex = (charCode + index) % AVATAR_COLOR_PALETTES.length;
    return AVATAR_COLOR_PALETTES[paletteIndex];
  };

  // Handle Save New Customer
  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast('Please enter customer name');
      return;
    }
    if (!formPhone.trim()) {
      showToast('Please enter customer phone number');
      return;
    }

    setIsSaving(true);
    try {
      const custId = formCustomerId.trim() || generateNextCustomerId(mergedCustomers);
      const newCust: Customer = {
        id: custId,
        name: formName.trim(),
        phone: formPhone.trim(),
        altPhone: formAltPhone.trim() || undefined,
        email: formEmail.trim() || undefined,
        address: formAddress.trim() || undefined,
        notes: formNotes.trim() || undefined,
        branch: currentUser?.branch || selectedBranch || 'main_branch',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'Active',
        initials: formName.trim().charAt(0).toUpperCase(),
        color: '#FF2D55',
        spent: 0,
      };

      await setDoc(doc(db, 'customers', custId), newCust);

      // Trigger dynamic notification for new customer
      notifyCustomerAdded(newCust.name, newCust.phone, newCust.branch || 'all').catch(() => {});

      // Reset form & select new customer
      setFormName('');
      setFormPhone('');
      setFormAltPhone('');
      setFormEmail('');
      setFormAddress('');
      setFormNotes('');
      setFormCustomerId('');

      setSelectedCustomer(newCust);
      setActiveMode('existing');
      showToast(`Customer "${newCust.name}" added successfully!`);
    } catch (err: any) {
      console.error('Error saving customer:', err);
      showToast('Failed to save customer: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Delete Customer
  const handleDeleteCustomer = async (customer: Customer) => {
    try {
      await deleteDoc(doc(db, 'customers', customer.id));
      if (selectedCustomer?.id === customer.id) {
        setSelectedCustomer(null);
      }
      setCustomerToDelete(null);
      setMenuCustomer(null);
      showToast(`Customer "${customer.name}" deleted successfully.`);
    } catch (err: any) {
      console.error('Error deleting customer:', err);
      showToast('Error deleting customer: ' + err.message);
    }
  };

  // Handle Update Customer
  const handleUpdateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer || !editingCustomer.name.trim() || !editingCustomer.phone.trim()) {
      showToast('Name and phone are required');
      return;
    }

    try {
      const custRef = doc(db, 'customers', editingCustomer.id);
      await updateDoc(custRef, {
        name: editingCustomer.name.trim(),
        phone: editingCustomer.phone.trim(),
        altPhone: editingCustomer.altPhone || '',
        email: editingCustomer.email || '',
        address: editingCustomer.address || '',
        notes: editingCustomer.notes || '',
        updatedAt: new Date().toISOString(),
      });

      showToast(`Customer "${editingCustomer.name}" updated!`);
      setEditingCustomer(null);
    } catch (err: any) {
      console.error('Error updating customer:', err);
      showToast('Failed to update customer: ' + err.message);
    }
  };

  return (
    <div className="min-h-screen w-full flex justify-center bg-transparent select-none font-sans text-[#0F172A]">
      {/* 400px Mobile Container */}
      <div className="w-full max-w-[400px] min-h-screen relative pb-28 pt-3 px-2.5 sm:px-0 mt-2 flex flex-col">
        {/* ========================================================================= */}
        {/* AMBIENT PASTEL GLOW BACKGROUND ORBS */}
        {/* ========================================================================= */}

        <div className="fixed top-10 -left-16 w-56 h-56 rounded-full bg-[#FF2D55]/12 blur-3xl pointer-events-none -z-10" />
        <div className="fixed top-1/3 -right-16 w-56 h-56 rounded-full bg-[#A855F7]/12 blur-3xl pointer-events-none -z-10" />
        <div className="fixed bottom-16 left-1/4 w-60 h-60 rounded-full bg-[#38BDF8]/12 blur-3xl pointer-events-none -z-10" />

        {/* ========================================================================= */}
        {/* FLOATING SUCCESS TOAST NOTIFICATION */}
        {/* ========================================================================= */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -15, scale: 0.95 }}
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#0F172A]/90 text-white backdrop-blur-2xl px-4 py-2.5 rounded-full border border-white/20 shadow-[0_12px_32px_rgba(0,0,0,0.25)] flex items-center gap-2 max-w-[320px]"
            >
              <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
              <span className="text-[12px] font-bold truncate">{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ========================================================================= */}
        {/* 1. HEADER (Frosted Translucent Blur Effect) */}
        {/* ========================================================================= */}
        <header className="flex items-center justify-between gap-2 pt-1 pb-2">
          {/* Left: Circular Frosted Glass Back Button & Menu Button */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              id="customer-details-back-button"
              onClick={onBack}
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="w-10 h-10 rounded-full bg-white/45 backdrop-blur-2xl border border-white/80 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)] flex items-center justify-center text-slate-800 hover:scale-105 active:scale-95 transition-all cursor-pointer group shrink-0"
              title="Go Back"
            >
              <ArrowLeft className="w-5 h-5 text-slate-800 group-hover:-translate-x-0.5 transition-transform" strokeWidth={2.4} />
            </button>

            {onOpenMenu && (
              <button
                type="button"
                id="customer-details-menu-button"
                onClick={onOpenMenu}
                style={{
                  backdropFilter: 'blur(24px)',
                  WebkitBackdropFilter: 'blur(24px)',
                }}
                className="w-10 h-10 rounded-full bg-white/45 backdrop-blur-2xl border border-white/80 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.9)] flex items-center justify-center text-slate-800 hover:scale-105 active:scale-95 transition-all cursor-pointer group shrink-0"
                title="Menu"
                aria-label="Menu"
              >
                <Menu className="w-5 h-5 text-slate-800" strokeWidth={2.4} />
              </button>
            )}
          </div>

          {/* Center: Title & Subtitle */}
          <div className="text-center flex-1">
            <h1 className="text-[18px] font-extrabold tracking-tight text-[#0F172A] leading-tight">
              Customer Details
            </h1>
            <p className="text-[11.5px] font-medium text-slate-500 leading-none mt-0.5">
              Select or add customer
            </p>
          </div>

          {/* Right: Small Rounded Glass Button "+ New" */}
          <button
            type="button"
            id="customer-details-header-new-button"
            onClick={() => setActiveMode('new')}
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className={`h-9 px-3 rounded-full backdrop-blur-2xl border flex items-center gap-1.5 font-bold text-[12px] shadow-[0_6px_20px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.9)] hover:scale-105 active:scale-95 transition-all cursor-pointer shrink-0 ${
              activeMode === 'new'
                ? 'bg-[#FF2D55] text-white border-[#FF2D55] shadow-[0_8px_20px_rgba(255,45,85,0.35)]'
                : 'bg-white/45 text-[#FF2D55] border-white/80 hover:bg-white/70'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" strokeWidth={2.4} />
            <span>New</span>
          </button>
        </header>

        {/* ========================================================================= */}
        {/* 2. CUSTOMER TYPE SWITCH (Exact Date & Time Card Blur Style) */}
        {/* ========================================================================= */}
        <section className="mt-2">
          <div
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[22px] p-1.5 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] grid grid-cols-2 gap-1.5"
          >
            {/* LEFT OPTION: Existing Customer */}
            <button
              type="button"
              id="customer-type-existing"
              onClick={() => setActiveMode('existing')}
              style={{
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
              }}
              className={`py-2 px-2.5 rounded-[18px] transition-all duration-300 ease-out cursor-pointer flex flex-col items-center text-center relative hover:scale-[1.02] hover:-translate-y-0.5 active:scale-[0.98] ${
                activeMode === 'existing'
                  ? 'bg-white/85 border-2 border-[#FF2D55] shadow-[0_8px_24px_rgba(255,45,85,0.25),inset_0_1px_2px_rgba(255,255,255,0.95)]'
                  : 'bg-white/30 border-2 border-transparent hover:bg-white/55 hover:shadow-[0_6px_20px_rgba(255,175,195,0.2)]'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Users
                  className={`w-4 h-4 ${activeMode === 'existing' ? 'text-[#FF2D55]' : 'text-slate-700'}`}
                  strokeWidth={2.4}
                />
                <span
                  className={`text-[12.5px] font-bold tracking-tight ${
                    activeMode === 'existing' ? 'text-[#FF2D55]' : 'text-slate-800'
                  }`}
                >
                  Existing Customer
                </span>
              </div>
              <span className="text-[9.5px] font-medium text-slate-500 mt-0.5 leading-tight">
                Select from your customers
              </span>
            </button>

            {/* RIGHT OPTION: New Customer */}
            <button
              type="button"
              id="customer-type-new"
              onClick={() => setActiveMode('new')}
              style={{
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
              }}
              className={`py-2 px-2.5 rounded-[18px] transition-all duration-300 ease-out cursor-pointer flex flex-col items-center text-center relative hover:scale-[1.02] hover:-translate-y-0.5 active:scale-[0.98] ${
                activeMode === 'new'
                  ? 'bg-white/85 border-2 border-[#FF2D55] shadow-[0_8px_24px_rgba(255,45,85,0.25),inset_0_1px_2px_rgba(255,255,255,0.95)]'
                  : 'bg-white/30 border-2 border-transparent hover:bg-white/55 hover:shadow-[0_6px_20px_rgba(255,175,195,0.2)]'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <UserPlus
                  className={`w-4 h-4 ${activeMode === 'new' ? 'text-[#FF2D55]' : 'text-slate-700'}`}
                  strokeWidth={2.4}
                />
                <span
                  className={`text-[12.5px] font-bold tracking-tight ${
                    activeMode === 'new' ? 'text-[#FF2D55]' : 'text-slate-800'
                  }`}
                >
                  New Customer
                </span>
              </div>
              <span className="text-[9.5px] font-medium text-slate-500 mt-0.5 leading-tight">
                Add a new customer
              </span>
            </button>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 3. CONDITIONAL BODY: EXISTING CUSTOMER LIST VS NEW CUSTOMER FORM */}
        {/* ========================================================================= */}
        {activeMode === 'existing' ? (
          <div className="space-y-3 mt-3">
            {/* 3A. SEARCH BAR & FILTER BUTTON (Translucent Glass) */}
            <div className="flex items-center gap-2">
              <div
                style={{
                  backdropFilter: 'blur(24px)',
                  WebkitBackdropFilter: 'blur(24px)',
                }}
                className="flex-1 h-[44px] bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[18px] px-3 flex items-center gap-2 shadow-[0_6px_20px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] focus-within:border-[#FF2D55]/70 focus-within:bg-white/60 focus-within:ring-2 focus-within:ring-[#FF2D55]/15 transition-all"
              >
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  id="customer-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, phone or ID..."
                  className="w-full bg-transparent text-[12px] font-semibold text-slate-800 placeholder-slate-400 outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="p-1 text-slate-400 hover:text-slate-600 rounded-full"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Filter Button */}
              <button
                type="button"
                id="customer-filter-button"
                onClick={() => setShowFilterModal(true)}
                style={{
                  backdropFilter: 'blur(24px)',
                  WebkitBackdropFilter: 'blur(24px)',
                }}
                className={`w-[44px] h-[44px] rounded-[18px] backdrop-blur-2xl border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                  filterType !== 'all'
                    ? 'bg-[#FF2D55] text-white border-[#FF2D55] shadow-[0_8px_20px_rgba(255,45,85,0.35)]'
                    : 'bg-white/40 text-slate-700 border-white/75 shadow-[0_6px_20px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] hover:bg-white/60'
                }`}
                title="Filter Customers"
              >
                <SlidersHorizontal className="w-4 h-4" strokeWidth={2.2} />
              </button>
            </div>

            {/* 3B. RECENT CUSTOMERS SECTION (Frosted Blur Container) */}
            {recentCustomers.length > 0 && !searchQuery && (
              <section
                style={{
                  backdropFilter: 'blur(24px)',
                  WebkitBackdropFilter: 'blur(24px)',
                }}
                className="bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[22px] p-3 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-800" strokeWidth={2.5} />
                    <h2 className="text-[13px] font-bold text-[#0F172A] tracking-tight">
                      Recent Customers
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSortBy('latest')}
                    className="text-[11px] font-bold text-[#FF2D55] flex items-center gap-0.5 hover:underline cursor-pointer"
                  >
                    <span>View All</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>

                {/* Horizontal Scrolling Chips */}
                <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5">
                  {recentCustomers.map((cust, idx) => {
                    const isSelected = selectedCustomer?.id === cust.id;
                    const palette = getAvatarPalette(cust.name, idx);
                    return (
                      <button
                        key={`recent-${cust.id}-${idx}`}
                        type="button"
                        onClick={() => setSelectedCustomer(cust)}
                        style={{
                          backdropFilter: 'blur(20px)',
                          WebkitBackdropFilter: 'blur(20px)',
                        }}
                        className={`min-w-[126px] max-w-[145px] p-2 rounded-[16px] backdrop-blur-2xl border flex items-center gap-2 transition-all duration-300 ease-out cursor-pointer text-left shrink-0 hover:scale-[1.03] hover:-translate-y-0.5 active:scale-[0.98] ${
                          isSelected
                            ? 'bg-white/90 border-[#FF2D55] ring-2 ring-[#FF2D55]/20 shadow-[0_8px_20px_rgba(255,45,85,0.25),inset_0_1px_2px_rgba(255,255,255,0.9)]'
                            : 'bg-white/50 border-white/80 hover:bg-white/75 shadow-[0_4px_12px_rgba(255,175,195,0.12),inset_0_1px_1.5px_rgba(255,255,255,0.8)] hover:shadow-[0_8px_20px_rgba(255,175,195,0.28)]'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-full ${palette.bg} ${palette.text} ${palette.border} border flex items-center justify-center font-bold text-[12.5px] shrink-0 shadow-2xs`}
                        >
                          {cust.initials || cust.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-bold text-slate-900 truncate leading-tight">
                            {cust.name}
                          </p>
                          <p className="text-[10px] font-medium text-slate-500 truncate leading-tight mt-0.5">
                            {cust.phone}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 3C. ALL CUSTOMERS SECTION (Frosted Glass Container with Anchored Popups) */}
            <section
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[24px] p-3 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] space-y-2.5"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-[14.5px] font-extrabold text-[#0F172A] tracking-tight">
                  All Customers
                </h2>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-500">
                    Total {filteredCustomers.length}
                  </span>

                  {/* Sort Dropdown Button */}
                  <div className="relative">
                    <button
                      type="button"
                      id="customer-sort-dropdown-button"
                      onClick={() => setShowSortMenu(!showSortMenu)}
                      style={{
                        backdropFilter: 'blur(20px)',
                        WebkitBackdropFilter: 'blur(20px)',
                      }}
                      className="text-[11px] font-bold text-slate-700 flex items-center gap-1 bg-white/55 px-2.5 py-1 rounded-full border border-white/80 shadow-[0_2px_8px_rgba(255,175,195,0.15),inset_0_1px_1px_rgba(255,255,255,0.8)] hover:bg-white/80 cursor-pointer"
                    >
                      <ArrowUpDown className="w-3 h-3 text-slate-600" />
                      <span className="capitalize">{sortBy}</span>
                      <ChevronRight className="w-2.5 h-2.5 rotate-90" />
                    </button>

                    {showSortMenu && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setShowSortMenu(false)}
                        />
                        <div
                          style={{
                            backdropFilter: 'blur(24px)',
                            WebkitBackdropFilter: 'blur(24px)',
                          }}
                          className="absolute right-0 top-7 w-32 bg-white/90 backdrop-blur-2xl rounded-[16px] shadow-[0_12px_32px_rgba(255,160,190,0.3),inset_0_1px_2px_rgba(255,255,255,0.95)] border border-white/90 p-1 z-40 space-y-0.5 text-left"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSortBy('latest');
                              setShowSortMenu(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-[10px] text-[11px] font-bold ${
                              sortBy === 'latest' ? 'bg-[#FFE8F0] text-[#FF2D55]' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            Latest
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSortBy('name');
                              setShowSortMenu(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-[10px] text-[11px] font-bold ${
                              sortBy === 'name' ? 'bg-[#FFE8F0] text-[#FF2D55]' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            Name (A-Z)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSortBy('sales');
                              setShowSortMenu(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-[10px] text-[11px] font-bold ${
                              sortBy === 'sales' ? 'bg-[#FFE8F0] text-[#FF2D55]' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            Top Sales
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSortBy('services');
                              setShowSortMenu(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-[10px] text-[11px] font-bold ${
                              sortBy === 'services' ? 'bg-[#FFE8F0] text-[#FF2D55]' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            Top Services
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Customers Cards List */}
              {isLoading ? (
                <div className="py-8 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-[#FF2D55] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-[12px] font-semibold text-slate-500">Loading customers...</p>
                </div>
              ) : filteredCustomers.length === 0 ? (
                <div
                  style={{
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                  }}
                  className="py-8 px-4 text-center bg-white/30 backdrop-blur-xl rounded-[18px] border border-dashed border-white/80 space-y-2"
                >
                  <Users className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-[13px] font-bold text-slate-700">No Customers Found</p>
                  <p className="text-[11px] text-slate-500">
                    {searchQuery
                      ? `No match for "${searchQuery}"`
                      : 'Add your first customer to get started.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveMode('new')}
                    className="mt-1 px-3.5 py-1.5 rounded-full bg-[#FF2D55] text-white text-[11.5px] font-bold shadow-sm inline-flex items-center gap-1 hover:opacity-90 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Create Customer</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredCustomers.map((cust, idx) => {
                    const isSelected = selectedCustomer?.id === cust.id;
                    const isMenuOpen = menuCustomer?.id === cust.id;
                    const palette = getAvatarPalette(cust.name, idx);

                    return (
                      <div
                        key={cust.id || `cust-${idx}`}
                        id={`customer-card-${cust.id}`}
                        onClick={() => setSelectedCustomer(cust)}
                        style={{
                          backdropFilter: 'blur(20px)',
                          WebkitBackdropFilter: 'blur(20px)',
                        }}
                        className={`relative rounded-[18px] p-2.5 transition-all duration-300 ease-out cursor-pointer flex items-center justify-between gap-2 shadow-xs customer-list-card-item hover:scale-[1.015] hover:-translate-y-0.5 active:scale-[0.99] ${
                          isMenuOpen ? 'z-50' : 'z-10'
                        } ${
                          isSelected
                            ? 'bg-white/85 border-2 border-[#FF2D55] ring-2 ring-[#FF2D55]/15 shadow-[0_8px_24px_rgba(255,45,85,0.22),inset_0_1px_2px_rgba(255,255,255,0.95)]'
                            : 'bg-white/50 backdrop-blur-xl border border-white/80 shadow-[0_4px_14px_rgba(255,175,195,0.12),inset_0_1px_1.5px_rgba(255,255,255,0.85)] hover:bg-white/75 hover:border-white/95 hover:shadow-[0_10px_26px_rgba(255,175,195,0.26),inset_0_1px_2px_rgba(255,255,255,0.95)]'
                        }`}
                      >
                        {/* LEFT: Avatar */}
                        <div
                          className={`w-[36px] h-[36px] rounded-full ${palette.bg} ${palette.text} ${palette.border} border flex items-center justify-center font-extrabold text-[13.5px] shrink-0 shadow-2xs`}
                        >
                          {cust.initials || cust.name.charAt(0).toUpperCase()}
                        </div>

                        {/* CENTER: Name, ID, Phone */}
                        <div className="flex-1 min-w-0 pr-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[13px] font-bold text-[#0F172A] leading-tight truncate max-w-[120px]">
                              {cust.name}
                            </span>
                            <span className="text-[9.5px] font-mono font-bold text-slate-500 bg-white/70 px-1.5 py-0.5 rounded-md border border-white/80">
                              {cust.id}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 text-slate-600 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="text-[11px] font-medium tracking-tight">
                              {cust.phone}
                            </span>
                          </div>
                        </div>

                        {/* RIGHT: Badges + Options Button */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Badges Stack */}
                          <div className="flex flex-col gap-0.5 items-end">
                            {/* Service Badge */}
                            {cust.hasService && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#E0F2FE]/90 text-[#0284C7] border border-[#BAE6FD] text-[8.5px] font-bold flex items-center gap-0.5 leading-none shadow-2xs">
                                <Tag className="w-2.5 h-2.5" />
                                <span>Service</span>
                              </span>
                            )}

                            {/* Sales Badge */}
                            {cust.hasSales && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#D1FAE5]/90 text-[#059669] border border-[#A7F3D0] text-[8.5px] font-bold flex items-center gap-0.5 leading-none shadow-2xs">
                                <ShoppingCart className="w-2.5 h-2.5" />
                                <span>Sales</span>
                              </span>
                            )}
                          </div>

                          {/* ========================================================================= */}
                          {/* 3-DOT OPTION BUTTON WITH ANCHORED POPUP MENU (Matching ServiceCard Exactly) */}
                          {/* ========================================================================= */}
                          <div className="relative">
                            <button
                              type="button"
                              id={`customer-option-btn-${cust.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setMenuCustomer(isMenuOpen ? null : cust);
                              }}
                              title="Options: Edit, Call, WhatsApp, Delete"
                              className={`w-[22px] h-[22px] rounded-full flex items-center justify-center transition-all cursor-pointer shadow-2xs shrink-0 ${
                                isMenuOpen
                                  ? 'bg-[#FF0066] text-white border border-[#FF0066] scale-110 shadow-xs'
                                  : 'bg-white/85 hover:bg-white border border-pink-200/90 text-slate-500 hover:text-[#FF0066] active:scale-90'
                              }`}
                            >
                              <MoreVertical className="w-3 h-3 stroke-[2.4]" />
                            </button>

                            {/* Anchored Expandable More Popup Menu matching ServiceCard */}
                            <AnimatePresence>
                              {isMenuOpen && (
                                <>
                                  {/* Fullscreen Backdrop Click Dismiss Layer */}
                                  <div
                                    className="fixed inset-0 z-40 cursor-default"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMenuCustomer(null);
                                    }}
                                  />

                                  <motion.div
                                    id={`customer-options-popup-${cust.id}`}
                                    initial={{ opacity: 0, scale: 0.88, y: 8 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.88, y: 8 }}
                                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                                    style={{
                                      transformOrigin: 'top right',
                                      backdropFilter: 'blur(24px)',
                                      WebkitBackdropFilter: 'blur(24px)',
                                    }}
                                    className="absolute top-6 right-0 w-[190px] bg-white/95 backdrop-blur-2xl border border-white/90 rounded-[20px] shadow-[0_16px_40px_rgba(255,160,190,0.35),0_8px_20px_rgba(0,0,0,0.06),inset_0_1.5px_2px_rgba(255,255,255,0.95),inset_0_-1px_2px_rgba(255,182,193,0.18)] p-1.5 flex flex-col z-50 overflow-hidden select-none text-left"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {/* Glass specular top highlight */}
                                    <div className="absolute top-0 left-0 right-0 h-1/4 bg-gradient-to-b from-white/90 via-white/40 to-transparent rounded-t-[20px] pointer-events-none" />

                                    {/* 1. EDIT OPTION */}
                                    <button
                                      type="button"
                                      id={`more-option-edit-${cust.id}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setMenuCustomer(null);
                                        setEditingCustomer(cust);
                                      }}
                                      className="w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-white/80 active:bg-white/90 active:scale-[0.98]"
                                    >
                                      <div className="flex items-center gap-2">
                                        <div className="w-[26px] h-[26px] rounded-[8px] bg-[#E5F3FF] text-[#0088FF] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                                          <Edit2 className="w-3.5 h-3.5 stroke-[2.2]" />
                                        </div>
                                        <span className="text-[12px] font-bold text-[#0F172A] tracking-tight">
                                          Edit Profile
                                        </span>
                                      </div>
                                      <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                                    </button>

                                    {/* Divider */}
                                    <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />

                                    {/* 2. CALL CUSTOMER */}
                                    <a
                                      href={`tel:${cust.phone}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setMenuCustomer(null);
                                      }}
                                      className="w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-white/80 active:bg-white/90 active:scale-[0.98]"
                                    >
                                      <div className="flex items-center gap-2">
                                        <div className="w-[26px] h-[26px] rounded-[8px] bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                                          <Phone className="w-3.5 h-3.5 stroke-[2.2]" />
                                        </div>
                                        <span className="text-[12px] font-bold text-[#0F172A] tracking-tight">
                                          Call Customer
                                        </span>
                                      </div>
                                      <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                                    </a>

                                    {/* Divider */}
                                    <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />

                                    {/* 3. WHATSAPP */}
                                    <a
                                      href={`https://wa.me/91${cust.phone.replace(/[^0-9]/g, '')}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setMenuCustomer(null);
                                      }}
                                      className="w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-white/80 active:bg-white/90 active:scale-[0.98]"
                                    >
                                      <div className="flex items-center gap-2">
                                        <div className="w-[26px] h-[26px] rounded-[8px] bg-[#D1FAE5] text-[#059669] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                                          <MessageCircle className="w-3.5 h-3.5 stroke-[2.2]" />
                                        </div>
                                        <span className="text-[12px] font-bold text-[#0F172A] tracking-tight">
                                          WhatsApp
                                        </span>
                                      </div>
                                      <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                                    </a>

                                    {/* Divider */}
                                    <div className="w-full h-[0.5px] bg-slate-100/80 my-0.5" />

                                    {/* 4. DELETE CUSTOMER */}
                                    <button
                                      type="button"
                                      id={`more-option-delete-${cust.id}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setMenuCustomer(null);
                                        setCustomerToDelete(cust);
                                      }}
                                      className="w-full h-[34px] px-2 rounded-[11px] flex items-center justify-between transition-all cursor-pointer group hover:bg-rose-50/80 active:bg-rose-100/80 active:scale-[0.98]"
                                    >
                                      <div className="flex items-center gap-2">
                                        <div className="w-[26px] h-[26px] rounded-[8px] bg-[#FFE8EC] text-[#FF2D55] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                                          <Trash2 className="w-3.5 h-3.5 stroke-[2.2]" />
                                        </div>
                                        <span className="text-[12px] font-bold text-[#FF2D55] tracking-tight">
                                          Delete
                                        </span>
                                      </div>
                                      <ChevronRight className="w-3.5 h-3.5 stroke-[2.2] text-rose-300 group-hover:translate-x-0.5 transition-transform" />
                                    </button>
                                  </motion.div>
                                </>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Pink Right Arrow */}
                          <ChevronRight className="w-4 h-4 text-[#FF2D55] shrink-0" strokeWidth={2.4} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : (
          /* ========================================================================= */
          /* 4. NEW CUSTOMER FORM (Exact Date & Time Card Blur Aesthetic) */
          /* ========================================================================= */
          <form onSubmit={handleSaveCustomer} className="mt-3 space-y-3">
            <div
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[24px] p-4 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] space-y-3"
            >
              <div className="flex items-center gap-2 pb-1 border-b border-white/60">
                <div className="w-7 h-7 rounded-full bg-pink-100 text-[#FF2D55] flex items-center justify-center font-bold shadow-2xs">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-[13.5px] font-bold text-[#0F172A] leading-tight">
                    Add New Customer
                  </h2>
                  <p className="text-[10px] text-slate-500 font-medium">
                    Fields with * are required
                  </p>
                </div>
              </div>

              {/* Customer ID (Auto-generated) */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Customer ID
                </label>
                <input
                  type="text"
                  value={formCustomerId}
                  onChange={(e) => setFormCustomerId(e.target.value)}
                  placeholder="e.g. CUST008"
                  style={{
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                  }}
                  className="w-full h-10 px-3 bg-white/55 border border-white/80 rounded-[14px] text-[12px] font-mono font-bold text-slate-800 outline-none focus:bg-white/80 focus:border-[#FF2D55] focus:ring-1 focus:ring-[#FF2D55]/20 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]"
                />
              </div>

              {/* Customer Name * */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Customer Name <span className="text-[#FF2D55]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Enter full name"
                  style={{
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                  }}
                  className="w-full h-10 px-3 bg-white/55 border border-white/80 rounded-[14px] text-[12.5px] font-semibold text-slate-800 outline-none focus:bg-white/80 focus:border-[#FF2D55] focus:ring-1 focus:ring-[#FF2D55]/20 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]"
                />
              </div>

              {/* Phone Number * */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Phone Number <span className="text-[#FF2D55]">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="tel"
                    required
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    style={{
                      backdropFilter: 'blur(20px)',
                      WebkitBackdropFilter: 'blur(20px)',
                    }}
                    className="w-full h-10 pl-8 pr-3 bg-white/55 border border-white/80 rounded-[14px] text-[12.5px] font-semibold text-slate-800 outline-none focus:bg-white/80 focus:border-[#FF2D55] focus:ring-1 focus:ring-[#FF2D55]/20 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]"
                  />
                </div>
              </div>

              {/* Alternate Phone Number */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Alternate Phone (Optional)
                </label>
                <input
                  type="tel"
                  value={formAltPhone}
                  onChange={(e) => setFormAltPhone(e.target.value)}
                  placeholder="Secondary contact number"
                  style={{
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                  }}
                  className="w-full h-10 px-3 bg-white/55 border border-white/80 rounded-[14px] text-[12px] font-medium text-slate-800 outline-none focus:bg-white/80 focus:border-[#FF2D55] focus:ring-1 focus:ring-[#FF2D55]/20 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]"
                />
              </div>

              {/* Email Address */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Email Address (Optional)
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="customer@example.com"
                    style={{
                      backdropFilter: 'blur(20px)',
                      WebkitBackdropFilter: 'blur(20px)',
                    }}
                    className="w-full h-10 pl-8 pr-3 bg-white/55 border border-white/80 rounded-[14px] text-[12px] font-medium text-slate-800 outline-none focus:bg-white/80 focus:border-[#FF2D55] focus:ring-1 focus:ring-[#FF2D55]/20 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]"
                  />
                </div>
              </div>

              {/* Address */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Address / City (Optional)
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={formAddress}
                    onChange={(e) => setFormAddress(e.target.value)}
                    placeholder="Street, Area, City"
                    style={{
                      backdropFilter: 'blur(20px)',
                      WebkitBackdropFilter: 'blur(20px)',
                    }}
                    className="w-full h-10 pl-8 pr-3 bg-white/55 border border-white/80 rounded-[14px] text-[12px] font-medium text-slate-800 outline-none focus:bg-white/80 focus:border-[#FF2D55] focus:ring-1 focus:ring-[#FF2D55]/20 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Customer Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Special instructions or customer preferences..."
                  style={{
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                  }}
                  className="w-full p-2.5 bg-white/55 border border-white/80 rounded-[14px] text-[12px] font-medium text-slate-800 outline-none focus:bg-white/80 focus:border-[#FF2D55] focus:ring-1 focus:ring-[#FF2D55]/20 resize-none shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]"
                />
              </div>

              {/* Form Actions */}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveMode('existing')}
                  style={{
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                  }}
                  className="flex-1 h-11 rounded-full bg-white/55 border border-white/80 text-slate-700 text-[12.5px] font-bold hover:bg-white/80 transition-all cursor-pointer shadow-2xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-[2] h-11 rounded-full bg-gradient-to-r from-[#FF2D55] to-[#E11D48] text-white text-[13px] font-bold shadow-[0_8px_20px_rgba(255,45,85,0.35)] flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 border border-white/20"
                >
                  {isSaving ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Save Customer Details</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* ========================================================================= */}
        {/* 5. BOTTOM FIXED ACTION BUTTON: SELECT CUSTOMER */}
        {/* ========================================================================= */}
        {activeMode === 'existing' && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[384px] z-30 pointer-events-auto">
            <button
              type="button"
              id="select-customer-bottom-button"
              onClick={() => {
                if (selectedCustomer) {
                  if (onSelectCustomer) {
                    onSelectCustomer(selectedCustomer);
                  }
                  showToast(`Selected "${selectedCustomer.name}"`);
                } else if (filteredCustomers.length > 0) {
                  const first = filteredCustomers[0];
                  setSelectedCustomer(first);
                  if (onSelectCustomer) {
                    onSelectCustomer(first);
                  }
                  showToast(`Selected "${first.name}"`);
                } else {
                  showToast('Please select or add a customer');
                }
              }}
              className="w-full h-[52px] rounded-full bg-gradient-to-r from-[#FF2D55] via-[#FF1744] to-[#E11D48] text-white font-bold text-[14.5px] shadow-[0_12px_28px_rgba(255,45,85,0.42)] flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer border border-white/25"
            >
              <div className="w-5 h-5 rounded-full bg-white text-[#FF2D55] flex items-center justify-center font-bold text-[12px] shadow-2xs">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
              <span>
                {selectedCustomer ? `Select ${selectedCustomer.name}` : 'Select Customer'}
              </span>
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 6. MODAL: EDIT CUSTOMER DIALOG (Frosted Glass Blur) */}
        {/* ========================================================================= */}
        <AnimatePresence>
          {editingCustomer && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                style={{
                  backdropFilter: 'blur(24px)',
                  WebkitBackdropFilter: 'blur(24px)',
                }}
                className="w-full max-w-[340px] bg-white/95 backdrop-blur-2xl rounded-[26px] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.25)] border border-white/90 space-y-3"
              >
                <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                  <h3 className="text-[14px] font-bold text-slate-900">Edit Customer</h3>
                  <button
                    type="button"
                    onClick={() => setEditingCustomer(null)}
                    className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleUpdateCustomer} className="space-y-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">NAME</label>
                    <input
                      type="text"
                      required
                      value={editingCustomer.name}
                      onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })}
                      className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-[12px] text-[12px] font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">PHONE</label>
                    <input
                      type="tel"
                      required
                      value={editingCustomer.phone}
                      onChange={(e) => setEditingCustomer({ ...editingCustomer, phone: e.target.value })}
                      className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-[12px] text-[12px] font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">EMAIL</label>
                    <input
                      type="email"
                      value={editingCustomer.email || ''}
                      onChange={(e) => setEditingCustomer({ ...editingCustomer, email: e.target.value })}
                      className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-[12px] text-[12px]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">ADDRESS</label>
                    <input
                      type="text"
                      value={editingCustomer.address || ''}
                      onChange={(e) => setEditingCustomer({ ...editingCustomer, address: e.target.value })}
                      className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-[12px] text-[12px]"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingCustomer(null)}
                      className="flex-1 h-10 rounded-full bg-slate-100 text-slate-700 text-[12px] font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 h-10 rounded-full bg-[#FF2D55] text-white text-[12px] font-bold shadow-sm cursor-pointer"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ========================================================================= */}
        {/* 7. MODAL: DELETE CONFIRMATION */}
        {/* ========================================================================= */}
        <AnimatePresence>
          {customerToDelete && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                style={{
                  backdropFilter: 'blur(24px)',
                  WebkitBackdropFilter: 'blur(24px)',
                }}
                className="w-full max-w-[320px] bg-white/95 backdrop-blur-2xl rounded-[24px] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.25)] border border-white/90 text-center space-y-3"
              >
                <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                  <Trash2 className="w-6 h-6" />
                </div>
                <h3 className="text-[14px] font-bold text-slate-900">
                  Delete Customer?
                </h3>
                <p className="text-[11.5px] text-slate-500">
                  Are you sure you want to delete <span className="font-bold text-slate-800">{customerToDelete.name}</span>? This action cannot be undone.
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCustomerToDelete(null)}
                    className="flex-1 h-10 rounded-full bg-slate-100 text-slate-700 text-[12px] font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomer(customerToDelete)}
                    className="flex-1 h-10 rounded-full bg-rose-600 text-white text-[12px] font-bold shadow-sm cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ========================================================================= */}
        {/* 8. MODAL: FILTER BY BADGE (Service, Sales, All) */}
        {/* ========================================================================= */}
        <AnimatePresence>
          {showFilterModal && (
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-xs p-3">
              <motion.div
                initial={{ opacity: 0, y: 100 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 100 }}
                style={{
                  backdropFilter: 'blur(24px)',
                  WebkitBackdropFilter: 'blur(24px)',
                }}
                className="w-full max-w-[340px] bg-white/95 backdrop-blur-2xl rounded-[24px] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.25)] border border-white/90 space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <h3 className="text-[14px] font-bold text-slate-900">Filter Customers</h3>
                  <button
                    type="button"
                    onClick={() => setShowFilterModal(false)}
                    className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterType('all');
                      setShowFilterModal(false);
                    }}
                    className={`w-full p-2.5 rounded-[14px] flex items-center justify-between text-[12px] font-bold transition-all cursor-pointer ${
                      filterType === 'all'
                        ? 'bg-[#FFE8F0] text-[#FF2D55] border border-[#FFD0DE]'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>All Customers</span>
                    {filterType === 'all' && <Check className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFilterType('service');
                      setShowFilterModal(false);
                    }}
                    className={`w-full p-2.5 rounded-[14px] flex items-center justify-between text-[12px] font-bold transition-all cursor-pointer ${
                      filterType === 'service'
                        ? 'bg-[#E0F2FE] text-[#0284C7] border border-[#BAE6FD]'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-[#0284C7]" />
                      <span>Has Service History</span>
                    </div>
                    {filterType === 'service' && <Check className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFilterType('sales');
                      setShowFilterModal(false);
                    }}
                    className={`w-full p-2.5 rounded-[14px] flex items-center justify-between text-[12px] font-bold transition-all cursor-pointer ${
                      filterType === 'sales'
                        ? 'bg-[#D1FAE5] text-[#059669] border border-[#A7F3D0]'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <ShoppingCart className="w-3.5 h-3.5 text-[#059669]" />
                      <span>Has Sales History</span>
                    </div>
                    {filterType === 'sales' && <Check className="w-4 h-4" />}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
export default CustomerDetailsPage;
