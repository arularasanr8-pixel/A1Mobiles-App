/**
 * Shared Customer Utilities for Total Spent and Customer Stats Calculation
 * 
 * Rules:
 * - Customer Total Spent = SUM(All Sales Final Invoice Amount) + SUM(All Service Final Amount)
 * - Do NOT use Original Item Price, Discount Amount, Advance Amount, Balance Amount, Estimated Amount, Quotation Amount, Pending Amount.
 * - For Sales: Use only Final Invoice Amount after discount (i.e. t.price).
 * - For Services: Use only Final Service Amount (i.e. t.price or t.repairCost).
 * - Excludes Cancelled/Returned transactions.
 */

export interface CustomerIdentifier {
  id?: string;
  phone?: string;
  mobile?: string;
  customerMobile?: string;
  name?: string;
  customerName?: string;
  spent?: number;
  lastPurchaseDate?: string;
  lastVisit?: string;
  totalVisits?: number;
  createdAt?: string;
}

const GENERIC_CUSTOMER_NAMES = [
  'nil', 'walk-in customer', 'walk-in', 'n/a', 'na', 'customer', 'guest', 'unknown', 'no name', 'none', ''
];

/**
 * Checks if a transaction belongs to a given customer.
 */
export function isTransactionForCustomer(
  t: any,
  customer: CustomerIdentifier | string | null | undefined,
  secondaryPhone?: string
): boolean {
  if (!t) return false;
  if (!customer) return false;

  let phone = '';
  let name = '';
  let customerId = '';

  if (typeof customer === 'string') {
    const digits = customer.replace(/\D/g, '');
    if (digits.length >= 7) {
      phone = customer;
    } else {
      name = customer;
      customerId = customer;
    }
  } else {
    phone = customer.phone || customer.mobile || customer.customerMobile || secondaryPhone || '';
    name = customer.name || customer.customerName || '';
    customerId = customer.id || (customer as any).customerId || '';
  }

  if (secondaryPhone && !phone) {
    phone = secondaryPhone;
  }

  // 1. Match by explicit Customer ID if present
  if (customerId && (t.customerId === customerId || t.customerId === (customer as any)?.id)) {
    return true;
  }

  const rawCustPhone = (phone || '').replace(/\D/g, '').slice(-10);
  const rawTxnPhone = (t.customerMobile || t.customerPhone || t.mobile || t.phone || '').replace(/\D/g, '').slice(-10);

  const cleanCustName = (name || '').trim().toLowerCase();
  const cleanTxnName = (t.customerName || t.name || '').trim().toLowerCase();

  const hasCustPhone = rawCustPhone.length >= 7;
  const hasTxnPhone = rawTxnPhone.length >= 7;

  // 2. Both have phone: MUST match phone
  if (hasCustPhone && hasTxnPhone) {
    return rawCustPhone === rawTxnPhone;
  }

  // 3. One missing phone: match non-generic name
  if (hasCustPhone && !hasTxnPhone) {
    if (GENERIC_CUSTOMER_NAMES.includes(cleanCustName) || GENERIC_CUSTOMER_NAMES.includes(cleanTxnName)) {
      return false;
    }
    return cleanCustName === cleanTxnName && cleanCustName.length > 0;
  }

  if (!hasCustPhone && hasTxnPhone) {
    if (GENERIC_CUSTOMER_NAMES.includes(cleanCustName) || GENERIC_CUSTOMER_NAMES.includes(cleanTxnName)) {
      return false;
    }
    return cleanCustName === cleanTxnName && cleanCustName.length > 0;
  }

  // 4. Neither has phone: match non-generic name
  if (GENERIC_CUSTOMER_NAMES.includes(cleanCustName) || GENERIC_CUSTOMER_NAMES.includes(cleanTxnName)) {
    return false;
  }
  return cleanCustName === cleanTxnName && cleanCustName.length > 0;
}

/**
 * Calculates total spent for a customer from transactions.
 * Customer Total Spent = SUM(Sales Final Invoice Amount) + SUM(Service Final Amount)
 */
export function calculateCustomerTotalSpent(
  transactions: any[],
  customer: CustomerIdentifier | string | null | undefined,
  secondaryPhone?: string
): number {
  if (!customer) return 0;

  const matchedTxns = (transactions || []).filter(t => isTransactionForCustomer(t, customer, secondaryPhone));

  const totalSpent = matchedTxns.reduce((sum, t) => {
    // Skip cancelled transactions
    const status = (t.status || '').toLowerCase();
    if (status === 'cancelled' || status === 'canceled') {
      return sum;
    }

    // Skip fully returned transactions
    if (t.returnStatus === 'Returned' || status === 'returned') {
      return sum;
    }

    // Handle partial returns
    if (t.returnStatus === 'Partially Returned' && t.returnedAmount) {
      const fullAmt = Number(t.price ?? t.repairCost ?? t.grandTotal ?? t.finalAmount ?? t.amount ?? 0);
      return sum + Math.max(0, fullAmt - Number(t.returnedAmount));
    }

    // Final Invoice Amount for Sales or Final Service Amount for Service
    const finalAmount = Number(t.price ?? t.repairCost ?? t.grandTotal ?? t.finalAmount ?? t.amount ?? 0);
    return sum + (isNaN(finalAmount) ? 0 : finalAmount);
  }, 0);

  // Fallback to customer.spent if transactions list is empty or not matching but customer object has stored spent > 0
  if (matchedTxns.length === 0 && typeof customer === 'object' && customer && typeof customer.spent === 'number' && customer.spent > 0) {
    return customer.spent;
  }

  return totalSpent;
}

/**
 * Helper to retrieve full customer statistics (totalSpent, orderCount, lastPurchaseDate, matchedTxns)
 */
export function getCustomerStats(
  transactions: any[],
  customer: CustomerIdentifier | string | null | undefined,
  secondaryPhone?: string
) {
  const matchedTxns = (transactions || []).filter(t => isTransactionForCustomer(t, customer, secondaryPhone));

  const activeTxns = matchedTxns.filter(t => {
    const status = (t.status || '').toLowerCase();
    return status !== 'cancelled' && status !== 'canceled' && status !== 'returned' && t.returnStatus !== 'Returned';
  });

  const totalSpent = calculateCustomerTotalSpent(transactions, customer, secondaryPhone);
  const orderCount = activeTxns.length;

  let lastPurchaseDate = (typeof customer === 'object' && customer ? (customer.lastPurchaseDate || customer.lastVisit) : '') || 'No Purchases';

  if (activeTxns.length > 0) {
    const sortedTxns = [...activeTxns].sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
    lastPurchaseDate = sortedTxns[0].date || sortedTxns[0].createdAt || lastPurchaseDate;
  }

  return {
    totalSpent,
    orderCount,
    lastPurchaseDate,
    customerTxns: activeTxns
  };
}
