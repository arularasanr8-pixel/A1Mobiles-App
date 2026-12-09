import { Transaction } from '../App';

export interface ProductItem {
  id: string;
  name?: string;
  stock?: number;
  minStock?: number;
  price?: number;
  [key: string]: any;
}

export interface DashboardMetrics {
  todayYMD: string;
  todayDMY: string;
  // Collections
  cashCollection: number;
  upiCollection: number;
  cardCollection: number;
  totalCollection: number;
  // Business Overview
  walkinCustomers: number;
  salesTodayCount: number;
  salesTodayValue: number;
  activeServicesCount: number;
  pendingJobsCount: number;
  readyServicesCount: number;
  // Alerts
  lowStockCount: number;
  outstandingAmount: number;
  targetPercentage: number;
}

/**
 * Returns YYYY-MM-DD for a given Date in local time
 */
export const getLocalDateYMD = (d: Date = new Date()): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Returns DD/MM/YYYY for a given Date in local time
 */
export const getLocalDMY = (d: Date = new Date()): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${day}/${month}/${year}`;
};

/**
 * Checks if a transaction belongs strictly to the target date (today)
 */
export const isTransactionOnDate = (
  t: Transaction,
  targetYMD: string = getLocalDateYMD(),
  targetDMY: string = getLocalDMY()
): boolean => {
  if (!t) return false;

  // 1. Check t.date string
  if (t.date) {
    const dStr = String(t.date).trim();
    if (
      dStr.startsWith(targetYMD) ||
      dStr.includes(targetYMD) ||
      dStr.startsWith(targetDMY) ||
      dStr.includes(targetDMY)
    ) {
      return true;
    }
    const parsed = new Date(dStr);
    if (!isNaN(parsed.getTime()) && getLocalDateYMD(parsed) === targetYMD) {
      return true;
    }
  }

  // 2. Check t.createdAt
  if (t.createdAt) {
    let d: Date | null = null;
    if (typeof (t.createdAt as any).toDate === 'function') {
      d = (t.createdAt as any).toDate();
    } else if (typeof t.createdAt === 'number') {
      d = new Date(t.createdAt);
    } else if (typeof t.createdAt === 'string') {
      d = new Date(t.createdAt);
    }
    if (d && !isNaN(d.getTime()) && getLocalDateYMD(d) === targetYMD) {
      return true;
    }
  }

  // 3. Check optional timestamp
  if ((t as any).timestamp) {
    const d = new Date((t as any).timestamp);
    if (!isNaN(d.getTime()) && getLocalDateYMD(d) === targetYMD) {
      return true;
    }
  }

  return false;
};

/**
 * Normalizes payment mode string into 'Cash' | 'UPI' | 'Card'
 */
export const normalizePaymentMode = (mode?: string): 'Cash' | 'UPI' | 'Card' => {
  if (!mode) return 'Cash';
  const m = mode.trim().toLowerCase();
  if (
    m === 'upi' ||
    m === 'gpay' ||
    m === 'phonepe' ||
    m === 'paytm' ||
    m === 'online' ||
    m === 'qr' ||
    m.includes('upi')
  ) {
    return 'UPI';
  }
  if (
    m === 'card' ||
    m === 'credit' ||
    m === 'debit' ||
    m === 'pos' ||
    m.includes('card')
  ) {
    return 'Card';
  }
  return 'Cash';
};

/**
 * Single Shared Dashboard Calculation Service
 * Computes all metrics strictly from live Firestore data without hardcoded values.
 */
export const calculateDashboardMetrics = (
  transactions: Transaction[],
  products: ProductItem[] = [],
  salesTarget: number = 0,
  referenceDate: Date = new Date()
): DashboardMetrics => {
  const todayYMD = getLocalDateYMD(referenceDate);
  const todayDMY = getLocalDMY(referenceDate);

  // 1. Filter transactions strictly for TODAY and NOT Cancelled
  const rawTodayTxns = transactions.filter(
    (t) => isTransactionOnDate(t, todayYMD, todayDMY) && (t.status as any) !== 'Cancelled'
  );

  // 2. Deduplicate invoices / transactions by ID to prevent double-counting
  const seenIds = new Set<string>();
  const todayTxns: Transaction[] = [];
  
  for (const t of rawTodayTxns) {
    const key = t.id || (t as any).txnId || (t as any).invoiceNo;
    if (key) {
      if (seenIds.has(key)) continue;
      seenIds.add(key);
    }
    todayTxns.push(t);
  }

  // ==========================================
  // TODAY'S COLLECTIONS CALCULATIONS
  // Completed Sales Final Amount + Completed Service Payments Received Today
  // ==========================================
  let cashCollection = 0;
  let upiCollection = 0;
  let cardCollection = 0;

  todayTxns.forEach((t) => {
    const mode = normalizePaymentMode(t.paymentMode);
    let amount = 0;

    if (t.category === 'Service') {
      // Completed/Delivered services or explicitly paid service payments
      const isCompletedOrPaid =
        t.status === 'Completed' ||
        t.status === 'Delivered' ||
        (t as any).isPaid === true ||
        ((t as any).paidAmount && (t as any).paidAmount > 0);

      if (isCompletedOrPaid) {
        amount = Number((t as any).paidAmount || t.price || 0);
      }
    } else {
      // Completed Sales Final Amount (t.price is the final sales price after discounts/taxes)
      amount = Number(t.price || 0);
    }

    if (amount > 0) {
      if (mode === 'Cash') cashCollection += amount;
      else if (mode === 'UPI') upiCollection += amount;
      else if (mode === 'Card') cardCollection += amount;
    }
  });

  const totalCollection = cashCollection + upiCollection + cardCollection;

  // ==========================================
  // BUSINESS OVERVIEW METRICS
  // ==========================================

  // 1. Walk-in Customers Today (de-duplicated across sales & services)
  const customerSet = new Set<string>();
  todayTxns.forEach((t) => {
    const mobile = t.customerMobile ? String(t.customerMobile).trim() : '';
    if (
      mobile &&
      mobile !== 'N/A' &&
      mobile !== 'null' &&
      mobile !== 'undefined' &&
      !/^0+$/.test(mobile) &&
      mobile.length >= 5
    ) {
      customerSet.add(`m:${mobile}`);
      return;
    }

    const name = t.customerName ? String(t.customerName).trim().toLowerCase() : '';
    if (
      name &&
      name !== 'n/a' &&
      name !== 'walk-in' &&
      name !== 'walkin' &&
      name !== 'customer' &&
      name.length >= 2
    ) {
      customerSet.add(`n:${name}`);
      return;
    }

    if (t.id) {
      customerSet.add(`id:${t.id}`);
    }
  });
  const walkinCustomers = customerSet.size;

  // 2. Sales Today Count & Value
  const todaySalesTxns = todayTxns.filter((t) => {
    const isInvoice = t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD'));
    const isSale = t.type === 'sale' || t.isSale || isInvoice || t.category === 'Sales' || t.category === 'Accessories';
    return isSale;
  });
  const salesTodayCount = todaySalesTxns.length;
  const salesTodayValue = todaySalesTxns.reduce((sum, t) => sum + (Number(t.price) || 0), 0);

  // 3. Active Services Today
  // Services with status: Pending Inspection, Waiting Approval, Repair In Progress, Quality Check, Ready For Pickup (or active status)
  const activeStatusList = [
    'Pending Inspection',
    'Waiting Approval',
    'Repair In Progress',
    'Quality Check',
    'Ready For Pickup',
    'Pending',
    'In Progress',
    'Ready'
  ];

  const todayServiceTxns = todayTxns.filter((t) => {
    const isInvoice = t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD'));
    const isSale = t.type === 'sale' || t.isSale || isInvoice;
    return !isSale && (t.category === 'Service' || String(t.id || '').toUpperCase().startsWith('SRV'));
  });

  const activeServicesCount = todayServiceTxns.filter((t) => {
    if (t.status === 'Delivered' || t.status === 'Cancelled' || t.status === 'Returned' || t.status === 'Failed') {
      return false;
    }
    if (!t.status) return true;
    return activeStatusList.some(
      (st) => st.toLowerCase() === String(t.status).trim().toLowerCase()
    );
  }).length;

  // 4. Pending Jobs Today (Services not yet delivered or cancelled)
  const pendingJobsCount = todayServiceTxns.filter(
    (t) =>
      t.status !== 'Delivered' &&
      t.status !== 'Cancelled' &&
      t.status !== 'Returned' &&
      t.status !== 'Failed'
  ).length;

  const readyServicesCount = todayServiceTxns.filter(
    (t) => t.status === 'Ready' || t.status === 'Ready For Pickup'
  ).length;

  // ==========================================
  // ALERTS & INSIGHTS
  // ==========================================

  // 1. Low Stock (quantity less than minimum stock)
  const lowStockCount = products.filter((p) => {
    const stock = Number(p.stock) || 0;
    const minStock = Number(p.minStock) || 10;
    return stock > 0 && stock < minStock;
  }).length;

  // 2. Outstanding (Remaining unpaid balances only)
  const outstandingAmount = transactions
    .filter(
      (t) =>
        t.category === 'Service' &&
        t.status !== 'Cancelled' &&
        t.status !== 'Delivered' &&
        !(t as any).isPaid
    )
    .reduce((sum, t) => {
      const totalPrice = Number(t.price) || 0;
      const advancePaid = Number(t.advance) || 0;
      const paidAmt = Number((t as any).paidAmount) || 0;
      const totalPaid = Math.max(advancePaid, paidAmt);
      const remaining = Math.max(0, totalPrice - totalPaid);
      return sum + remaining;
    }, 0);

  // 3. Today's Target
  const targetPercentage =
    salesTarget > 0 ? Math.min(100, Math.round((totalCollection / salesTarget) * 100)) : 0;

  return {
    todayYMD,
    todayDMY,
    cashCollection,
    upiCollection,
    cardCollection,
    totalCollection,
    walkinCustomers,
    salesTodayCount,
    salesTodayValue,
    activeServicesCount,
    pendingJobsCount,
    readyServicesCount,
    lowStockCount,
    outstandingAmount,
    targetPercentage,
  };
};
