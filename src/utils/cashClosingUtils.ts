import type { Transaction, ReturnRecord } from '../App';
import {
  toLocalISODate,
  getTodayLocalISODate,
  getTransactionISODate,
  getReturnISODate,
  getLegacyTxnReturnedISODate,
} from './salesReturnUtils';

export type PaymentChannel = 'Cash' | 'UPI' | 'Card';

export type ExpenseCategory =
  | 'Tea & Snacks'
  | 'Spare Parts'
  | 'Courier / Auto'
  | 'Shop Utilities'
  | 'Staff Advance'
  | 'Owner Cash Out'
  | 'Other';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Tea & Snacks',
  'Spare Parts',
  'Courier / Auto',
  'Shop Utilities',
  'Staff Advance',
  'Owner Cash Out',
  'Other',
];

export interface ShopExpense {
  id: string;
  _docId?: string;
  dateISO: string;
  branch: 'main_branch' | 'branch_2';
  category: ExpenseCategory;
  title: string;
  amount: number;
  paymentMode: 'Cash' | 'UPI';
  staffId: string;
  staffName: string;
  createdAt: string;
  createdAtMs: number;
  isDeleted?: boolean;
}

export interface CashDenominations {
  n500: number;
  n200: number;
  n100: number;
  n50: number;
  n20: number;
  n10: number;
  coins: number;
}

export const EMPTY_DENOMINATIONS: CashDenominations = {
  n500: 0,
  n200: 0,
  n100: 0,
  n50: 0,
  n20: 0,
  n10: 0,
  coins: 0,
};

export interface DayClosingRecord {
  id: string;
  _docId?: string;
  dateISO: string;
  branch: 'main_branch' | 'branch_2' | 'all';
  openingCash: number;
  salesCash: number;
  salesUpi: number;
  salesCard: number;
  serviceCash: number;
  serviceUpi: number;
  serviceCard: number;
  balanceCash: number;
  balanceUpi: number;
  balanceCard: number;
  cashRefunds: number;
  upiRefunds: number;
  cashExpenses: number;
  upiExpenses: number;
  expectedCash: number;
  actualCash: number;
  cashDifference: number;
  netUpi: number;
  netCard: number;
  totalNetCollection: number;
  ownerHandoverCash: number;
  nextDayCarryForward: number;
  denominations?: CashDenominations;
  notes: string;
  status: 'Matched' | 'Excess' | 'Shortage';
  closedById: string;
  closedByName: string;
  closedAt: string;
  closedAtMs: number;
}

export interface DailyCashTallySummary {
  dateISO: string;
  branch: string;

  // Inflows by source & channel
  salesCash: number;
  salesUpi: number;
  salesCard: number;
  salesCashCount: number;
  salesUpiCount: number;
  salesCardCount: number;

  serviceCash: number;
  serviceUpi: number;
  serviceCard: number;
  serviceCashCount: number;
  serviceUpiCount: number;
  serviceCardCount: number;

  balanceCash: number;
  balanceUpi: number;
  balanceCard: number;
  balanceCount: number;

  // Outflows
  cashRefunds: number;
  upiRefunds: number;
  refundsCount: number;

  cashExpenses: number;
  upiExpenses: number;
  expensesCount: number;

  // Derived totals (openingCash added separately when computing expectedCash)
  netCashMovement: number;
  netUpi: number;
  netCard: number;
  totalNetCollection: number;

  // Filtered lists for drill-down
  dayExpenses: ShopExpense[];
}

export function normalizeClosingBranch(branch?: string): 'main_branch' | 'branch_2' | 'all' {
  const b = String(branch || '').toLowerCase().trim();
  if (!b || b === 'all') return 'all';
  if (b === 'branch_2' || b.includes('valavanur') || b === 'vln' || b.includes('branch 2')) {
    return 'branch_2';
  }
  return 'main_branch';
}

export function matchesClosingBranch(itemBranch: string | undefined, selectedBranch: string): boolean {
  const target = normalizeClosingBranch(selectedBranch);
  if (target === 'all') return true;
  return normalizeClosingBranch(itemBranch) === target;
}

export function normalizePaymentChannel(mode?: string): PaymentChannel {
  const m = String(mode || '').toLowerCase().trim();
  if (
    m.includes('upi') ||
    m.includes('gpay') ||
    m.includes('google pay') ||
    m.includes('phonepe') ||
    m.includes('paytm') ||
    m.includes('online') ||
    m.includes('bank') ||
    m.includes('qr') ||
    m.includes('neft') ||
    m.includes('imps')
  ) {
    return 'UPI';
  }
  if (m.includes('card') || m.includes('debit') || m.includes('credit') || m.includes('pos')) {
    return 'Card';
  }
  return 'Cash';
}

export function isServiceTransactionRecord(t: any): boolean {
  if (!t) return false;
  const idUpper = String(t.id || '').toUpperCase();
  const isSaleInvoice =
    t.type === 'sale' ||
    Boolean(t.isSale) ||
    idUpper.startsWith('INV') ||
    idUpper.startsWith('ORD') ||
    t.category === 'Sales' ||
    t.category === 'Accessories';
  if (isSaleInvoice) return false;
  return (
    t.category === 'Service' ||
    Boolean(t.serviceJobId) ||
    Boolean(t.isService) ||
    Boolean(t.isRepair) ||
    idUpper.startsWith('SRV') ||
    idUpper.startsWith('JS') ||
    idUpper.startsWith('JOB')
  );
}

export function isSaleTransactionRecord(t: any): boolean {
  if (!t) return false;
  if (isServiceTransactionRecord(t)) return false;
  const idUpper = String(t.id || '').toUpperCase();
  return (
    t.type === 'sale' ||
    Boolean(t.isSale) ||
    idUpper.startsWith('INV') ||
    idUpper.startsWith('ORD') ||
    t.category === 'Sales' ||
    t.category === 'Accessories'
  );
}

export function getServiceCollectionDateISO(t: any): string {
  const candidates = [
    t?.deliveredDateTime,
    t?.completedAt,
    t?.paidAt,
    t?.deliveredAt,
    t?.date,
    t?.createdAt,
  ];
  for (const raw of candidates) {
    const iso = toLocalISODate(raw);
    if (iso) return iso;
  }
  return '';
}

export function isServiceCollectedStatus(status?: string): boolean {
  const s = String(status || '').toLowerCase().trim();
  return (
    s === 'delivered' ||
    s === 'completed' ||
    s === 'service completed' ||
    s === 'instant' ||
    s === 'paid'
  );
}

export function computeDenominationsTotal(d: CashDenominations): number {
  return (
    (Number(d.n500) || 0) * 500 +
    (Number(d.n200) || 0) * 200 +
    (Number(d.n100) || 0) * 100 +
    (Number(d.n50) || 0) * 50 +
    (Number(d.n20) || 0) * 20 +
    (Number(d.n10) || 0) * 10 +
    (Number(d.coins) || 0)
  );
}

export function buildClosingDocId(branch: string, dateISO: string): string {
  const normBranch = normalizeClosingBranch(branch);
  const safeDate = String(dateISO || getTodayLocalISODate()).replace(/[^0-9-]/g, '');
  return `CLOSE_${normBranch}_${safeDate}`;
}

export function getSuggestedOpeningCash(
  dayClosingsList: DayClosingRecord[],
  dateISO: string,
  selectedBranch: string
): { amount: number; sourceDateISO: string | null } {
  const targetBranch = normalizeClosingBranch(selectedBranch);
  const candidates = (dayClosingsList || [])
    .filter((c) => {
      if (!c || !c.dateISO || c.dateISO >= dateISO) return false;
      return normalizeClosingBranch(c.branch) === targetBranch;
    })
    .sort((a, b) => String(b.dateISO).localeCompare(String(a.dateISO)));

  if (candidates.length === 0) {
    return { amount: 0, sourceDateISO: null };
  }

  const prev = candidates[0];
  const carry =
    typeof prev.nextDayCarryForward === 'number' && !isNaN(prev.nextDayCarryForward)
      ? prev.nextDayCarryForward
      : Math.max(0, (Number(prev.actualCash) || 0) - (Number(prev.ownerHandoverCash) || 0));

  return {
    amount: Math.max(0, Math.round(carry)),
    sourceDateISO: prev.dateISO,
  };
}

export function computeDailyCashTally(params: {
  dateISO: string;
  selectedBranch: string;
  transactions: Transaction[];
  returnsList: ReturnRecord[];
  expensesList: ShopExpense[];
  paymentTransactions?: any[];
}): DailyCashTallySummary {
  const {
    dateISO,
    selectedBranch,
    transactions,
    returnsList,
    expensesList,
    paymentTransactions = [],
  } = params;

  let salesCash = 0;
  let salesUpi = 0;
  let salesCard = 0;
  let salesCashCount = 0;
  let salesUpiCount = 0;
  let salesCardCount = 0;

  let serviceCash = 0;
  let serviceUpi = 0;
  let serviceCard = 0;
  let serviceCashCount = 0;
  let serviceUpiCount = 0;
  let serviceCardCount = 0;

  let balanceCash = 0;
  let balanceUpi = 0;
  let balanceCard = 0;
  let balanceCount = 0;

  let cashRefunds = 0;
  let upiRefunds = 0;
  let refundsCount = 0;

  const countedSaleTxnDates = new Map<string, string>();
  const countedReturnTxnIds = new Set<string>();

  const branchTxns = (transactions || []).filter(
    (t) => t && matchesClosingBranch(t.branch, selectedBranch) && String(t.status || '') !== 'Cancelled'
  );

  // 1. Sales & Service Collections on dateISO
  branchTxns.forEach((t: any) => {
    if (isSaleTransactionRecord(t)) {
      const txnDate = getTransactionISODate(t);
      if (t.id) countedSaleTxnDates.set(String(t.id), txnDate);
      if (txnDate !== dateISO) return;

      const channel = normalizePaymentChannel(t.paymentMode);

      // Exchange replacement invoice: only actual price difference flows in/out of drawer
      if (t.isExchangeReplacement && typeof t.exchangeCredit === 'number') {
        const delta = (Number(t.price) || 0) - (Number(t.exchangeCredit) || 0);
        if (delta > 0) {
          if (channel === 'UPI') {
            salesUpi += delta;
            salesUpiCount += 1;
          } else if (channel === 'Card') {
            salesCard += delta;
            salesCardCount += 1;
          } else {
            salesCash += delta;
            salesCashCount += 1;
          }
        } else if (delta < 0) {
          const absOut = Math.abs(delta);
          if (channel === 'UPI') {
            upiRefunds += absOut;
          } else {
            cashRefunds += absOut;
          }
          refundsCount += 1;
        }
        return;
      }

      // Support split payment fields if present
      const splitCash = Number(t.cashAmount) || 0;
      const splitUpi = Number(t.upiAmount) || 0;
      const splitCard = Number(t.cardAmount) || 0;
      if (splitCash > 0 || splitUpi > 0 || splitCard > 0) {
        if (splitCash > 0) {
          salesCash += splitCash;
          salesCashCount += 1;
        }
        if (splitUpi > 0) {
          salesUpi += splitUpi;
          salesUpiCount += 1;
        }
        if (splitCard > 0) {
          salesCard += splitCard;
          salesCardCount += 1;
        }
        return;
      }

      // Normal or Partial sale
      const collected =
        t.paymentStatus === 'Partial' && t.paidAmount !== undefined
          ? Math.max(0, Number(t.paidAmount) || 0)
          : Math.max(0, Number(t.price) || 0);

      if (collected <= 0) return;

      if (channel === 'UPI') {
        salesUpi += collected;
        salesUpiCount += 1;
      } else if (channel === 'Card') {
        salesCard += collected;
        salesCardCount += 1;
      } else {
        salesCash += collected;
        salesCashCount += 1;
      }
      return;
    }

    if (isServiceTransactionRecord(t)) {
      const statusLower = String(t.status || '').toLowerCase().trim();
      if (statusLower === 'failed' || statusLower === 'returned' || statusLower === 'return' || statusLower === 'cancelled') {
        return;
      }

      const channel = normalizePaymentChannel(t.paymentMode);
      const isCollected = isServiceCollectedStatus(t.status);

      if (isCollected) {
        const collectedDate = getServiceCollectionDateISO(t);
        if (collectedDate !== dateISO) return;

        const collectedAmt =
          t.paymentStatus === 'Partial' && t.paidAmount !== undefined
            ? Math.max(0, Number(t.paidAmount) || 0)
            : Math.max(0, Number(t.finalCost ?? t.price ?? t.estimatedCost) || 0);

        if (collectedAmt <= 0) return;

        if (channel === 'UPI') {
          serviceUpi += collectedAmt;
          serviceUpiCount += 1;
        } else if (channel === 'Card') {
          serviceCard += collectedAmt;
          serviceCardCount += 1;
        } else {
          serviceCash += collectedAmt;
          serviceCashCount += 1;
        }
      } else {
        // Pending/Checking/Ready service: include advance paid on dateISO if any
        const receivedISO = toLocalISODate(t.receivedDateTime || t.date || t.createdAt);
        const advanceAmt = Math.max(0, Number(t.advancePaid) || 0);
        if (receivedISO === dateISO && advanceAmt > 0) {
          if (channel === 'UPI') {
            serviceUpi += advanceAmt;
            serviceUpiCount += 1;
          } else if (channel === 'Card') {
            serviceCard += advanceAmt;
            serviceCardCount += 1;
          } else {
            serviceCash += advanceAmt;
            serviceCashCount += 1;
          }
        }
      }
    }
  });

  // 2. Balance / Partial Payment Collections on dateISO (from payment_transactions)
  (paymentTransactions || []).forEach((p: any) => {
    if (!p || !matchesClosingBranch(p.branch, selectedBranch)) return;
    const payDate = toLocalISODate(p.date || p.createdAt);
    if (payDate !== dateISO) return;

    // Avoid double-counting initial same-day sale payment if already included above
    const parentSaleDate = p.transactionId ? countedSaleTxnDates.get(String(p.transactionId)) : undefined;
    if (parentSaleDate === dateISO && String(p.remarks || '').toLowerCase().includes('initial')) {
      return;
    }

    const amt = Math.max(0, Number(p.amount) || 0);
    if (amt <= 0) return;

    const ch = normalizePaymentChannel(p.paymentMode);
    if (ch === 'UPI') {
      balanceUpi += amt;
    } else if (ch === 'Card') {
      balanceCard += amt;
    } else {
      balanceCash += amt;
    }
    balanceCount += 1;
  });

  // 3. Sales Return Refunds processed on dateISO
  (returnsList || []).forEach((r) => {
    if (!r || !matchesClosingBranch(r.branch, selectedBranch)) return;
    const rDate = getReturnISODate(r);
    if (rDate !== dateISO) return;

    if (r.transactionId) countedReturnTxnIds.add(String(r.transactionId));

    // Exchange cash/UPI delta is already accurately captured by the exchange replacement invoice
    if (String(r.refundMethod || '').toLowerCase() === 'exchange' || r.status === 'Exchanged') {
      return;
    }

    const amt = Math.max(0, Number(r.refundAmount) || 0);
    if (amt <= 0) return;

    const ch = normalizePaymentChannel(r.refundMethod);
    if (ch === 'UPI') {
      upiRefunds += amt;
    } else {
      cashRefunds += amt;
    }
    refundsCount += 1;
  });

  // Legacy fallback for returned transactions missing from returnsList
  branchTxns.forEach((t: any) => {
    if (!isSaleTransactionRecord(t)) return;
    if (t.id && countedReturnTxnIds.has(String(t.id))) return;
    if (String(t.refundMethod || '').toLowerCase() === 'exchange' || t.status === 'Exchanged') return;
    const isRet = t.status === 'Returned' || t.status === 'Partially Returned' || (Number(t.returnedAmount) || 0) > 0;
    if (!isRet) return;
    const retDate = getLegacyTxnReturnedISODate(t);
    if (retDate !== dateISO) return;
    const amt = Math.max(0, Number(t.returnedAmount) || (t.status === 'Returned' ? Number(t.price) || 0 : 0));
    if (amt <= 0) return;
    const ch = normalizePaymentChannel(t.refundMethod);
    if (ch === 'UPI') {
      upiRefunds += amt;
    } else {
      cashRefunds += amt;
    }
    refundsCount += 1;
  });

  // 4. Daily Shop Expenses on dateISO
  const dayExpenses = (expensesList || [])
    .filter(
      (e) =>
        e &&
        !e.isDeleted &&
        e.dateISO === dateISO &&
        matchesClosingBranch(e.branch, selectedBranch)
    )
    .sort((a, b) => (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0));

  let cashExpenses = 0;
  let upiExpenses = 0;
  dayExpenses.forEach((e) => {
    const amt = Math.max(0, Number(e.amount) || 0);
    if (e.paymentMode === 'UPI') {
      upiExpenses += amt;
    } else {
      cashExpenses += amt;
    }
  });

  const netCashMovement =
    salesCash + serviceCash + balanceCash - cashRefunds - cashExpenses;
  const netUpi =
    salesUpi + serviceUpi + balanceUpi - upiRefunds - upiExpenses;
  const netCard = salesCard + serviceCard + balanceCard;
  const totalNetCollection = netCashMovement + netUpi + netCard;

  return {
    dateISO,
    branch: selectedBranch,
    salesCash,
    salesUpi,
    salesCard,
    salesCashCount,
    salesUpiCount,
    salesCardCount,
    serviceCash,
    serviceUpi,
    serviceCard,
    serviceCashCount,
    serviceUpiCount,
    serviceCardCount,
    balanceCash,
    balanceUpi,
    balanceCard,
    balanceCount,
    cashRefunds,
    upiRefunds,
    refundsCount,
    cashExpenses,
    upiExpenses,
    expensesCount: dayExpenses.length,
    netCashMovement,
    netUpi,
    netCard,
    totalNetCollection,
    dayExpenses,
  };
}

export function formatINR(amount: number, showSign = false): string {
  const rounded = Math.round(Number(amount) || 0);
  const absStr = Math.abs(rounded).toLocaleString('en-IN');
  if (rounded < 0) return `−₹${absStr}`;
  if (showSign && rounded > 0) return `+₹${absStr}`;
  return `₹${absStr}`;
}

export function formatShortDisplayDate(dateISO: string): string {
  if (!dateISO) return '';
  try {
    const [y, m, d] = dateISO.split('-').map(Number);
    if (!y || !m || !d) return dateISO;
    return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateISO;
  }
}

export function getBranchLabel(branch?: string): string {
  const b = normalizeClosingBranch(branch);
  if (b === 'all') return 'All Branches';
  if (b === 'branch_2') return 'Valavanur Branch';
  return 'Koliyanur (Main)';
}

export function buildDayClosingWhatsAppText(params: {
  shopName?: string;
  dateISO: string;
  branch: string;
  openingCash: number;
  summary: DailyCashTallySummary;
  expectedCash: number;
  actualCash: number;
  ownerHandoverCash: number;
  nextDayCarryForward: number;
  closedByName: string;
  notes?: string;
}): string {
  const {
    shopName = 'A1 MOBILES',
    dateISO,
    branch,
    openingCash,
    summary,
    expectedCash,
    actualCash,
    ownerHandoverCash,
    nextDayCarryForward,
    closedByName,
    notes,
  } = params;

  const diff = Math.round(actualCash - expectedCash);
  const tallyLabel =
    diff === 0
      ? 'MATCHED (₹0)'
      : diff > 0
      ? `EXCESS (+₹${diff.toLocaleString('en-IN')})`
      : `SHORTAGE (−₹${Math.abs(diff).toLocaleString('en-IN')})`;

  const lines: string[] = [
    `*${shopName} — DAY-END CASH CLOSING*`,
    `Date: ${formatShortDisplayDate(dateISO)}`,
    `Branch: ${getBranchLabel(branch)}`,
    `Closed By: ${closedByName}`,
    ``,
    `*CASH DRAWER TALLY*`,
    `Opening Cash: ${formatINR(openingCash)}`,
    `+ Cash Sales: ${formatINR(summary.salesCash)} (${summary.salesCashCount})`,
    `+ Service Cash: ${formatINR(summary.serviceCash)} (${summary.serviceCashCount})`,
  ];

  if (summary.balanceCash > 0) {
    lines.push(`+ Balance Cash: ${formatINR(summary.balanceCash)}`);
  }
  if (summary.cashRefunds > 0) {
    lines.push(`- Cash Refunds: ${formatINR(summary.cashRefunds)}`);
  }
  if (summary.cashExpenses > 0) {
    lines.push(`- Cash Expenses: ${formatINR(summary.cashExpenses)}`);
  }

  lines.push(
    `Expected Cash: *${formatINR(expectedCash)}*`,
    `Actual Counted: *${formatINR(actualCash)}*`,
    `Tally Status: *${tallyLabel}*`,
    ``
  );

  if (ownerHandoverCash > 0) {
    lines.push(`Owner Handover: ${formatINR(ownerHandoverCash)}`);
    lines.push(`Carry Forward (Next Day): ${formatINR(nextDayCarryForward)}`);
    lines.push(``);
  }

  lines.push(
    `*UPI & DIGITAL SUMMARY*`,
    `Sales UPI: ${formatINR(summary.salesUpi)} (${summary.salesUpiCount})`,
    `Service UPI: ${formatINR(summary.serviceUpi)} (${summary.serviceUpiCount})`
  );
  if (summary.balanceUpi > 0) {
    lines.push(`Balance UPI: ${formatINR(summary.balanceUpi)}`);
  }
  if (summary.upiRefunds > 0) {
    lines.push(`- UPI Refunds: ${formatINR(summary.upiRefunds)}`);
  }
  if (summary.upiExpenses > 0) {
    lines.push(`- UPI Expenses: ${formatINR(summary.upiExpenses)}`);
  }
  lines.push(`Net UPI Total: *${formatINR(summary.netUpi)}*`);
  if (summary.netCard > 0) {
    lines.push(`Card Total: ${formatINR(summary.netCard)}`);
  }
  lines.push(``, `*TOTAL DAY NET COLLECTION: ${formatINR(summary.totalNetCollection)}*`);

  if (notes && notes.trim()) {
    lines.push(`Note: ${notes.trim()}`);
  }

  return lines.join('\n');
}
