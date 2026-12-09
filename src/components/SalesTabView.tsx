import React, { useMemo, useState } from 'react';
import { Transaction, UserProfile } from '../App';
import { AppTopBar } from './AppTopBar';
import { SalesCard, SalesCardData, SalesMonthOption } from './SalesCard';
import { SalesOverviewCard } from './SalesOverviewCard';
import { SalesByCategoryCard, CategoryItem } from './SalesByCategoryCard';
import { TodaySalesCard, TodaySaleItem } from './TodaySalesCard';
import { SalesReportsPage } from './SalesReportsPage';
import { DayEndCashClosingPage } from './DayEndCashClosingPage';
import { AdminBranchSelector } from './AdminBranchSelector';
import { useRealtimeData, normalizeCanonicalBranch } from '../context/RealtimeDataContext';
import {
  filterReturnsByBranch,
  getReturnsDeductionForDate,
  getReturnsDeductionForMonth,
  getTodayLocalISODate,
} from '../utils/salesReturnUtils';
import {
  computeDailyCashTally,
  getSuggestedOpeningCash,
  buildClosingDocId,
  normalizeClosingBranch,
  formatINR,
} from '../utils/cashClosingUtils';

interface SalesTabViewProps {
  transactions?: Transaction[];
  currentUser?: UserProfile | null;
  selectedBranch?: 'all' | 'main_branch' | 'branch_2' | string;
  setSelectedBranch?: (branch: 'all' | 'main_branch' | 'branch_2') => void;
  setIsAddSaleOpen?: (open: boolean) => void;
  setIsCustomersOpen?: (open: boolean) => void;
  setIsPrintBillOpen?: (open: boolean) => void;
  setShowReceipt?: (txn: Transaction | null) => void;
  setSalesReturnInvoice?: (txn: Transaction | null) => void;
  setConfirmModal?: (modal: any) => void;
  setStatusMessage?: (msg: string | null) => void;
  setActiveTab?: (tab: any) => void;
  onLogout?: () => void;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  onOpenTeamHub?: () => void;
  onOpenMenu?: () => void;
  onEditSale?: (item: TodaySaleItem) => void;
  onDeleteSale?: (item: TodaySaleItem) => void;
}

export const SalesTabView: React.FC<SalesTabViewProps> = ({
  transactions = [],
  currentUser,
  selectedBranch = 'all',
  setSelectedBranch,
  setActiveTab,
  setIsAddSaleOpen,
  setShowReceipt,
  setSalesReturnInvoice,
  setStatusMessage,
  unreadNotificationsCount = 1,
  onOpenNotifications,
  onOpenMenu,
  onEditSale,
  onDeleteSale,
}) => {
  const { returnsList, paymentTransactions, expensesList, dayClosingsList } = useRealtimeData();
  const [isSalesReportsOpen, setIsSalesReportsOpen] = useState(false);
  const [isCashClosingOpen, setIsCashClosingOpen] = useState(false);

  const branchReturns = useMemo(
    () => filterReturnsByBranch(returnsList, selectedBranch),
    [returnsList, selectedBranch]
  );

  const todayCashClosingPreview = useMemo(() => {
    const todayISO = getTodayLocalISODate();
    const tally = computeDailyCashTally({
      dateISO: todayISO,
      selectedBranch,
      transactions,
      returnsList,
      expensesList,
      paymentTransactions,
    });
    const targetDocId = buildClosingDocId(selectedBranch, todayISO);
    const closedRecord =
      dayClosingsList.find(
        (c) =>
          c.id === targetDocId ||
          (c.dateISO === todayISO &&
            normalizeClosingBranch(c.branch) === normalizeClosingBranch(selectedBranch))
      ) || null;
    const suggestedOpening = getSuggestedOpeningCash(dayClosingsList, todayISO, selectedBranch);
    const openingCash = closedRecord ? Number(closedRecord.openingCash) || 0 : suggestedOpening.amount;
    const expectedCash = Math.round(openingCash + tally.netCashMovement);
    return {
      expectedCash,
      netUpi: Math.round(tally.netUpi),
      closedRecord,
    };
  }, [selectedBranch, transactions, returnsList, expensesList, paymentTransactions, dayClosingsList]);

  // Month selector for top Sales Summary Cards (defaults to current month YYYY-MM)
  const [selectedSummaryMonth, setSelectedSummaryMonth] = useState<string>(() => {
    return new Date().toLocaleDateString('en-CA').slice(0, 7);
  });

  // Helper to extract clean YYYY-MM-DD from transaction date or createdAt
  const getTxnDate = (t: Transaction): string => {
    if (t.date) {
      const raw = String(t.date).trim();
      if (raw.includes('T')) return raw.split('T')[0];
      if (raw.includes(' ')) return raw.split(' ')[0];
      return raw;
    }
    if (t.createdAt) {
      try {
        return new Date(t.createdAt).toLocaleDateString('en-CA');
      } catch {
        return '';
      }
    }
    return '';
  };

  // Filter sales and invoices (non-service-jobs, non-cancelled) scoped to current branch
  const filteredSales = useMemo(() => {
    return transactions.filter((t) => {
      const isInvoice = t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD'));
      const isSale = t.type === 'sale' || t.isSale || isInvoice || t.category === 'Sales' || t.category === 'Accessories';

      // If it is a pure service job (and not a sales invoice), exclude from Sales
      if (!isSale && (t.category === 'Service' || String(t.id || '').toUpperCase().startsWith('SRV') || String(t.id || '').toUpperCase().startsWith('JS') || String(t.id || '').toUpperCase().startsWith('JOB'))) {
        return false;
      }
      if ((t.status as any) === 'Cancelled') return false;
      if (selectedBranch && selectedBranch !== 'all') {
        const targetBranch = normalizeCanonicalBranch(selectedBranch);
        const txnBranch = t.branch ? normalizeCanonicalBranch(t.branch) : 'main_branch';
        if (txnBranch !== 'all' && txnBranch !== targetBranch) {
          return false;
        }
      }
      return true;
    });
  }, [transactions, selectedBranch]);

  // Build available months list from all transactions + current & recent months
  const availableSummaryMonths: SalesMonthOption[] = useMemo(() => {
    const currentMonthId = new Date().toLocaleDateString('en-CA').slice(0, 7);
    const monthSet = new Set<string>([currentMonthId]);

    // Also include the last 6 months so month switching is always available
    const now = new Date();
    for (let i = 1; i <= 5; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthSet.add(ym);
    }

    transactions.forEach((t) => {
      const dStr = getTxnDate(t);
      if (dStr && /^\d{4}-\d{2}/.test(dStr)) {
        monthSet.add(dStr.slice(0, 7));
      }
    });

    const sortedMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

    return sortedMonths.map((ym) => {
      const [yStr, mStr] = ym.split('-');
      const d = new Date(Number(yStr), Number(mStr) - 1, 1);
      const fullMonth = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const shortMonth = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      return {
        id: ym,
        label: ym === currentMonthId ? `${fullMonth} (Current)` : fullMonth,
        shortLabel: shortMonth,
      };
    });
  }, [transactions]);

  // Compute live statistics for Today, Selected Month, Total Orders, and Average Order Value
  const salesStats = useMemo(() => {
    const now = new Date();
    const todayStr = now.toLocaleDateString('en-CA');

    const yDate = new Date();
    yDate.setDate(yDate.getDate() - 1);
    const yesterdayStr = yDate.toLocaleDateString('en-CA');

    const currentMonthStr = selectedSummaryMonth || todayStr.slice(0, 7); // YYYY-MM

    const [selYear, selMonth] = currentMonthStr.split('-').map(Number);
    const lmDate = new Date(selYear || now.getFullYear(), (selMonth || now.getMonth() + 1) - 2, 1);
    const lastMonthStr = `${lmDate.getFullYear()}-${String(lmDate.getMonth() + 1).padStart(2, '0')}`;

    const todayTxns = filteredSales.filter((t) => getTxnDate(t) === todayStr);
    const yesterdayTxns = filteredSales.filter((t) => getTxnDate(t) === yesterdayStr);
    const thisMonthTxns = filteredSales.filter((t) => getTxnDate(t).startsWith(currentMonthStr));
    const lastMonthTxns = filteredSales.filter((t) => getTxnDate(t).startsWith(lastMonthStr));

    // Today's Sales (Gross Sales minus Returns processed on Today)
    const todayGrossSalesAmt = todayTxns.reduce((sum, t) => sum + (Number(t.price) || 0), 0);
    const todayReturnsAmt = getReturnsDeductionForDate(returnsList, todayStr, selectedBranch, filteredSales);
    const todaySalesAmt = todayGrossSalesAmt - todayReturnsAmt;

    const yesterdayGrossSalesAmt = yesterdayTxns.reduce((sum, t) => sum + (Number(t.price) || 0), 0);
    const yesterdayReturnsAmt = getReturnsDeductionForDate(returnsList, yesterdayStr, selectedBranch, filteredSales);
    const yesterdaySalesAmt = yesterdayGrossSalesAmt - yesterdayReturnsAmt;

    let todayTrend = '0%';
    if (yesterdaySalesAmt > 0) {
      const diff = ((todaySalesAmt - yesterdaySalesAmt) / yesterdaySalesAmt) * 100;
      todayTrend = `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`;
    } else if (todaySalesAmt > 0) {
      todayTrend = '+100%';
    } else if (todaySalesAmt < 0) {
      todayTrend = '-100%';
    }

    // Selected Month Sales (Gross Sales minus Returns processed in Selected Month)
    const thisMonthGrossSalesAmt = thisMonthTxns.reduce((sum, t) => sum + (Number(t.price) || 0), 0);
    const thisMonthReturnsAmt = getReturnsDeductionForMonth(returnsList, currentMonthStr, selectedBranch, filteredSales);
    const thisMonthSalesAmt = thisMonthGrossSalesAmt - thisMonthReturnsAmt;

    const lastMonthGrossSalesAmt = lastMonthTxns.reduce((sum, t) => sum + (Number(t.price) || 0), 0);
    const lastMonthReturnsAmt = getReturnsDeductionForMonth(returnsList, lastMonthStr, selectedBranch, filteredSales);
    const lastMonthSalesAmt = lastMonthGrossSalesAmt - lastMonthReturnsAmt;

    let thisMonthTrend = '0%';
    if (lastMonthSalesAmt > 0) {
      const diff = ((thisMonthSalesAmt - lastMonthSalesAmt) / lastMonthSalesAmt) * 100;
      thisMonthTrend = `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`;
    } else if (thisMonthSalesAmt > 0) {
      thisMonthTrend = '+100%';
    } else if (thisMonthSalesAmt < 0) {
      thisMonthTrend = '-100%';
    }

    // Total Orders (Selected Month Orders)
    const totalOrdersCount = thisMonthTxns.length;
    const prevOrdersCount = lastMonthTxns.length;
    let totalOrdersTrend = '0%';
    if (prevOrdersCount > 0) {
      const diff = ((totalOrdersCount - prevOrdersCount) / prevOrdersCount) * 100;
      totalOrdersTrend = `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`;
    } else if (totalOrdersCount > 0) {
      totalOrdersTrend = '+100%';
    }

    // Average Order Value (based on Net Sales)
    const avgOrderVal = totalOrdersCount > 0 ? Math.round(Math.max(0, thisMonthSalesAmt) / totalOrdersCount) : 0;
    const lastMonthAvg = lastMonthTxns.length > 0 ? Math.round(Math.max(0, lastMonthSalesAmt) / lastMonthTxns.length) : 0;
    let avgOrderTrend = '0%';
    if (lastMonthAvg > 0) {
      const diff = ((avgOrderVal - lastMonthAvg) / lastMonthAvg) * 100;
      avgOrderTrend = `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`;
    } else if (avgOrderVal > 0) {
      avgOrderTrend = '+100%';
    }

    // Items sold
    const itemsSoldCount = thisMonthTxns.reduce(
      (sum, t) => sum + (Number(t.quantity || t.accessoryQty || 1)),
      0
    );

    const formatSignedINR = (val: number) =>
      val < 0 ? `−₹${Math.abs(val).toLocaleString('en-IN')}` : `₹${val.toLocaleString('en-IN')}`;

    const cardData: SalesCardData = {
      todaySales: formatSignedINR(todaySalesAmt),
      todaySalesTrend: todayTrend,
      thisMonthSales: formatSignedINR(thisMonthSalesAmt),
      thisMonthTrend: thisMonthTrend,
      totalOrders: totalOrdersCount,
      totalOrdersTrend: totalOrdersTrend,
      avgOrderValue: `₹${avgOrderVal.toLocaleString('en-IN')}`,
      avgOrderValueTrend: avgOrderTrend,
    };

    const selMonthDate = new Date(selYear || now.getFullYear(), (selMonth || now.getMonth() + 1) - 1, 1);
    const monthName = selMonthDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

    return {
      todaySalesAmt,
      thisMonthSalesAmt,
      totalOrdersCount,
      avgOrderVal,
      itemsSoldCount,
      cardData,
      todayTxns,
      thisMonthTxns,
      monthName,
      thisMonthTrend,
    };
  }, [filteredSales, selectedSummaryMonth, returnsList, selectedBranch]);

  // All Sales items list for TodaySalesCard with interactive date filtering
  const allSaleItems: TodaySaleItem[] = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('en-CA');
    const yDate = new Date();
    yDate.setDate(yDate.getDate() - 1);
    const yesterdayStr = yDate.toLocaleDateString('en-CA');

    return filteredSales.map((t, idx) => {
      let timeStr = '10:00 AM';
      let isoDateStr = getTxnDate(t) || todayStr;
      let dayStr = 'Today';

      if (t.createdAt) {
        try {
          const d = new Date(t.createdAt);
          if (!isNaN(d.getTime())) {
            timeStr = d.toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            });
          }
        } catch {}
      } else if (t.date && t.date.includes('•')) {
        const parts = t.date.split('•');
        if (parts[1]) timeStr = parts[1].trim();
      }

      if (isoDateStr === todayStr) {
        dayStr = 'Today';
      } else if (isoDateStr === yesterdayStr) {
        dayStr = 'Yesterday';
      } else {
        try {
          const [y, m, d] = isoDateStr.split('-').map(Number);
          dayStr = new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
        } catch {
          dayStr = isoDateStr;
        }
      }

      const isAccessory =
        t.category === 'Accessories' ||
        (t.model &&
          (t.model.toLowerCase().includes('cover') ||
            t.model.toLowerCase().includes('glass') ||
            t.model.toLowerCase().includes('case') ||
            t.model.toLowerCase().includes('cable') ||
            t.model.toLowerCase().includes('charger')));

      // Check if this transaction is a service delivery/sale
      const isServiceSale =
        Boolean(t.serviceJobId) ||
        Boolean((t as any).isService) ||
        Boolean((t as any).isRepair) ||
        (t.items && Array.isArray(t.items) && t.items.some((i: any) => i.isService || i.serviceId || i.category === 'Service')) ||
        (t.model && (t.model.toLowerCase().includes('srv') || t.model.includes('-combo') || t.model.includes('- combo') || t.model.includes('-display') || t.model.includes('-mic') || t.model.includes('-battery') || t.category === 'Service'));

      let displayName = t.customerName || t.model || 'Customer';

      if (isServiceSale) {
        // Display format: mobile brand and model with its repaired parts, e.g. "Redmi note 13-combo"
        let serviceModelPart = '';
        if (t.items && Array.isArray(t.items)) {
          const srvItem = t.items.find((i: any) => i.isService || i.serviceId || i.category === 'Service');
          if (srvItem) {
            const brand = (srvItem.brand || '').trim();
            const rawModel = (srvItem.model || srvItem.name?.replace(/^SRV[^ -]*\s*-\s*/i, '') || '').trim();
            const parts = (srvItem.partsUsed || srvItem.repairedParts || srvItem.variant || srvItem.complaint || '').trim();
            
            let fullDevice = rawModel;
            if (brand && !rawModel.toLowerCase().includes(brand.toLowerCase())) {
              fullDevice = `${brand} ${rawModel}`.trim();
            }
            if (fullDevice && parts && !fullDevice.toLowerCase().includes(parts.toLowerCase())) {
              serviceModelPart = `${fullDevice}-${parts}`;
            } else if (fullDevice) {
              serviceModelPart = fullDevice;
            } else if (srvItem.name) {
              serviceModelPart = srvItem.name.replace(/^SRV[^ -]*\s*-\s*/i, '').trim();
            }
          }
        }

        if (!serviceModelPart && t.model) {
          let clean = t.model.replace(/^SRV[^ -]*\s*-\s*/i, '').replace(/\(x\d+\)/g, '').trim();
          serviceModelPart = clean;
        }

        if (serviceModelPart) {
          displayName = serviceModelPart;
        }
      }

      return {
        id: t.id || `sale-${idx}`,
        name: displayName,
        orderId: t.id
          ? String(t.id).toUpperCase().startsWith('ORD') || String(t.id).toUpperCase().startsWith('INV')
            ? t.id
            : `ORD-${t.id.slice(-6).toUpperCase()}`
          : `ORD-${idx + 101}`,
        day: dayStr,
        time: timeStr,
        amount: `₹${(Number(t.price) || 0).toLocaleString('en-IN')}`,
        status: t.returnStatus
          ? t.returnStatus
          : (t.status === 'Returned' || t.status === 'Partially Returned' || t.status === 'Exchanged')
          ? t.status
          : (t.status === 'Pending' || t.status === 'In Progress')
          ? 'Pending'
          : 'Completed',
        iconType: isServiceSale ? 'shop' : isAccessory ? 'shop' : 'user',
        iconColor: isServiceSale ? '#FF1A75' : isAccessory ? '#0070F3' : '#FF1A75',
        iconBg: isServiceSale ? '#FFF0F5' : isAccessory ? '#EEF6FF' : '#FFF0F4',
        isoDate: isoDateStr,
        rawTxn: t,
      };
    });
  }, [filteredSales]);

  // Dynamic Category Breakdown for SalesByCategoryCard
  const categoryBreakdown: CategoryItem[] = useMemo(() => {
    const cats = [
      { key: 'Smartphones', name: 'Smartphones', color: '#FF2D75', badgeBg: '#FFF0F4', badgeText: '#FF2D75' },
      { key: 'Accessories', name: 'Accessories', color: '#9838FF', badgeBg: '#F6ECFF', badgeText: '#9838FF' },
      { key: 'Tablets', name: 'Tablets', color: '#1882FF', badgeBg: '#EBF4FF', badgeText: '#1882FF' },
      { key: 'Audio', name: 'Audio', color: '#FF8400', badgeBg: '#FFF4E6', badgeText: '#FF8400' },
      { key: 'Other', name: 'Other Products', color: '#55BA19', badgeBg: '#EEFAEB', badgeText: '#4AA713' },
    ];

    const total = salesStats.thisMonthSalesAmt;
    const categoryTotals: Record<string, number> = {
      Smartphones: 0,
      Accessories: 0,
      Tablets: 0,
      Audio: 0,
      Other: 0,
    };

    salesStats.thisMonthTxns.forEach((t) => {
      const p = Number(t.price) || 0;
      const modelLower = (t.model || '').toLowerCase();
      const catLower = (t.category || '').toLowerCase();

      if (
        catLower === 'accessories' ||
        modelLower.includes('case') ||
        modelLower.includes('cover') ||
        modelLower.includes('glass') ||
        modelLower.includes('cable') ||
        modelLower.includes('charger')
      ) {
        categoryTotals.Accessories += p;
      } else if (modelLower.includes('ipad') || modelLower.includes('tab')) {
        categoryTotals.Tablets += p;
      } else if (
        modelLower.includes('airpod') ||
        modelLower.includes('earphone') ||
        modelLower.includes('headphone') ||
        modelLower.includes('bud') ||
        modelLower.includes('speaker') ||
        modelLower.includes('audio')
      ) {
        categoryTotals.Audio += p;
      } else if (
        modelLower.includes('iphone') ||
        modelLower.includes('galaxy') ||
        modelLower.includes('redmi') ||
        modelLower.includes('phone') ||
        catLower === 'sales'
      ) {
        categoryTotals.Smartphones += p;
      } else {
        categoryTotals.Other += p;
      }
    });

    return cats.map((c) => {
      const amt = categoryTotals[c.key] || 0;
      const percent = total > 0 ? Math.round((amt / total) * 100) : 0;
      return {
        name: c.name,
        amount: `₹${amt.toLocaleString('en-IN')}`,
        percent: percent,
        color: c.color,
        badgeBg: c.badgeBg,
        badgeText: c.badgeText,
      };
    });
  }, [salesStats.thisMonthTxns, salesStats.thisMonthSalesAmt]);

  if (isCashClosingOpen) {
    return (
      <DayEndCashClosingPage
        onBack={() => setIsCashClosingOpen(false)}
        transactions={transactions}
        currentUser={currentUser || null}
        initialBranch={
          selectedBranch === 'main_branch' || selectedBranch === 'branch_2' || selectedBranch === 'all'
            ? selectedBranch
            : 'all'
        }
        setStatusMessage={setStatusMessage}
      />
    );
  }

  if (isSalesReportsOpen) {
    return (
      <SalesReportsPage
        onBack={() => setIsSalesReportsOpen(false)}
        transactions={transactions}
        currentUser={currentUser}
        initialBranch={selectedBranch}
        onSelectTransaction={(txn) => {
          if (setShowReceipt) {
            setShowReceipt(txn);
          }
        }}
        setStatusMessage={setStatusMessage}
      />
    );
  }

  return (
    <div 
      className="w-full min-h-screen select-none relative flex flex-col justify-between overflow-x-clip font-sans bg-transparent"
    >
      {/* ========================================================= */}
      {/* 1. TOP CONTAINER: TOP NAV, USER CARD & SALES 2X2 CARDS    */}
      {/* ========================================================= */}
      <div 
        className="w-full max-w-[400px] mx-auto px-2.5 sm:px-0 pt-3 sm:pt-5 z-20 space-y-3 mt-2"
      >
        {/* Top Navigation Bar with title "Sales Dashboard" */}
        <AppTopBar 
          title="Sales Dashboard"
          onNavigate={(tab) => {
            if (tab === 'menu') {
              onOpenMenu?.();
            } else if (tab === 'notifications' && onOpenNotifications) {
              onOpenNotifications();
            } else if (tab === 'profile') {
              setActiveTab?.('profile');
            } else if (setActiveTab) {
              setActiveTab(tab);
            }
          }}
          unreadCount={unreadNotificationsCount}
          currentUser={currentUser}
        />

        {/* Admin-Only Branch Selection for Sales Page */}
        <AdminBranchSelector
          currentUser={currentUser}
          selectedBranch={selectedBranch}
          onSelectBranch={(b) => setSelectedBranch?.(b)}
          contextLabel="Sales Branch"
          pillsContainerClassName="h-[33.78px]"
        />

        {/* Sales Card (Strict 2x2 Grid - Today Sales, This Month, Total Orders, Avg Order Value) */}
        <SalesCard
          data={salesStats.cardData}
          selectedMonth={selectedSummaryMonth}
          availableMonths={availableSummaryMonths}
          onMonthChange={(m) => setSelectedSummaryMonth(m)}
        />

        {/* REPORTS Button Card (Red & Pink Liquid Glassmorphism) */}
        <button
          id="sales-dashboard-reports-btn"
          type="button"
          onClick={() => setIsSalesReportsOpen(true)}
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="w-full rounded-[18px] p-3 bg-gradient-to-r from-[#FF1A75]/15 via-white/75 to-[#E30613]/15 border border-white/85 shadow-[0_8px_28px_rgba(255,45,85,0.18),0_2px_6px_rgba(0,0,0,0.03),inset_0_1px_2px_rgba(255,255,255,0.9)] flex items-center justify-between cursor-pointer active:scale-[0.98] hover:brightness-[1.02] transition-all duration-200 group text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-[#F41F4E] via-[#E30613] to-[#C90822] border border-white/80 shadow-[0_4px_14px_rgba(227,6,19,0.32)] flex items-center justify-center text-white shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-5 h-5"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="8" y1="17" x2="8" y2="13" />
                <line x1="12" y1="17" x2="12" y2="10" />
                <line x1="16" y1="17" x2="16" y2="14" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[13.5px] font-black text-[#99081B] tracking-tight leading-none">
                  REPORTS
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-100/90 border border-rose-200 text-[8.5px] font-extrabold text-[#E30613] uppercase tracking-wider">
                  Live Sync
                </span>
              </div>
              <p className="text-[10.5px] font-semibold text-slate-600 mt-1 leading-tight truncate">
                Daily, Monthly, Staff &amp; Product Sales Analytics • PDF &amp; Excel
              </p>
            </div>
          </div>

          <div className="w-8 h-8 rounded-full bg-gradient-to-r from-[#F41F4E] to-[#E30613] text-white shadow-[0_3px_10px_rgba(227,6,19,0.28)] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-4 h-4"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </div>
        </button>

        {/* DAY-END CASH CLOSING Button Card (Cash vs. UPI Tally) */}
        <button
          id="sales-dashboard-cash-closing-btn"
          type="button"
          onClick={() => setIsCashClosingOpen(true)}
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="w-full rounded-[18px] p-3 bg-white/80 hover:bg-white/92 border border-white shadow-[0_8px_24px_rgba(15,23,42,0.07),inset_0_1px_2px_rgba(255,255,255,0.95)] flex items-center justify-between cursor-pointer active:scale-[0.98] transition-all duration-200 group text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-emerald-500 to-teal-600 border border-white/80 shadow-[0_4px_14px_rgba(16,185,129,0.28)] flex items-center justify-center text-white shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-5 h-5"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="2" y="6" width="20" height="12" rx="2" />
                <circle cx="12" cy="12" r="2.5" />
                <path d="M6 12h.01M18 12h.01" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-black text-slate-900 tracking-tight leading-none">
                  Day-End Cash Closing
                </span>
                <span
                  className={`text-[10.5px] font-bold whitespace-nowrap ${
                    todayCashClosingPreview.closedRecord ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  · {todayCashClosingPreview.closedRecord ? `Closed (${todayCashClosingPreview.closedRecord.status})` : 'Open'}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-slate-600 mt-1 leading-tight truncate tabular-nums">
                Cash {formatINR(todayCashClosingPreview.expectedCash)} · UPI {formatINR(todayCashClosingPreview.netUpi)}
              </p>
            </div>
          </div>

          <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-4 h-4"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </div>
        </button>

        {/* Today's Sales Card (328px with real dynamic transactions list & date picker) */}
        <TodaySalesCard
          items={allSaleItems}
          returnsList={branchReturns}
          onItemClick={(item) => {
            const originalTxn = transactions.find((t) => t.id === item.id);
            if (originalTxn && setShowReceipt) {
              setShowReceipt(originalTxn);
            }
          }}
          onReturnSale={(item) => {
            const originalTxn = transactions.find((t) => t.id === item.id) || item.rawTxn;
            if (originalTxn && setSalesReturnInvoice) {
              setSalesReturnInvoice(originalTxn);
            }
          }}
          onEditSale={onEditSale}
          onDeleteSale={onDeleteSale}
        />
      </div>

      {/* ========================================================= */}
      {/* 2. FLOATING ACTION BUTTON (FAB) FOR NEW SALE              */}
      {/* Strictly anchored to the bottom-right of the 400px container */}
      {/* ========================================================= */}
      <div 
        id="fab-sales-portal"
        className="fixed bottom-[84px] left-0 right-0 z-40 pointer-events-none flex justify-center px-4"
        style={{ zIndex: 45 }}
      >
        <div className="w-full max-w-[400px] flex justify-end">
          <button
            id="fab-new-sale"
            type="button"
            onClick={() => {
              if (setIsAddSaleOpen) {
                setIsAddSaleOpen(true);
              }
            }}
            style={{
              width: '56px',
              height: '56px',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
            }}
            className="pointer-events-auto rounded-full bg-gradient-to-tr from-[#FF1A75] via-[#FF2D55] to-[#FF5E8A] border-2 border-white/80 shadow-[0_8px_25px_rgba(255,26,117,0.45),0_3px_10px_rgba(0,0,0,0.12),inset_0_2px_4px_rgba(255,255,255,0.6)] flex items-center justify-center text-white cursor-pointer active:scale-90 hover:scale-105 transition-all duration-200 group mr-1"
            title="New Sale"
            aria-label="New Sale"
          >
            {/* Soft inner radial highlight for glassmorphism sheen */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-b from-white/35 to-transparent pointer-events-none" />

            {/* Clean white "+" icon */}
            <svg
              className="w-7 h-7 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)] group-hover:rotate-90 transition-transform duration-300 relative z-10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom clearance spacing for the global bottom navigation bar */}
      <div className="w-full h-24 pb-8" />
    </div>
  );
};
