import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Banknote,
  Smartphone,
  CreditCard,
  Copy,
  Check,
  Calculator,
  History,
  Receipt,
  Share2,
} from 'lucide-react';
import { doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useRealtimeData } from '../context/RealtimeDataContext';
import { AdminBranchSelector } from './AdminBranchSelector';
import { createNotification } from '../lib/notifications';
import { isAdminRole } from '../utils/adminAttendanceHelpers';
import { getTodayLocalISODate } from '../utils/salesReturnUtils';
import {
  EXPENSE_CATEGORIES,
  EMPTY_DENOMINATIONS,
  type ExpenseCategory,
  type CashDenominations,
  type DayClosingRecord,
  type ShopExpense,
  computeDailyCashTally,
  computeDenominationsTotal,
  buildClosingDocId,
  getSuggestedOpeningCash,
  normalizeClosingBranch,
  formatINR,
  formatShortDisplayDate,
  getBranchLabel,
  buildDayClosingWhatsAppText,
} from '../utils/cashClosingUtils';
import type { Transaction, UserProfile } from '../App';

interface DayEndCashClosingPageProps {
  onBack: () => void;
  transactions: Transaction[];
  currentUser: UserProfile | null;
  initialBranch?: 'all' | 'main_branch' | 'branch_2';
  initialDateISO?: string;
  setStatusMessage?: (msg: string | null) => void;
}

const DENOM_FIELDS: Array<{ key: keyof CashDenominations; label: string; multiplier: number }> = [
  { key: 'n500', label: '₹500', multiplier: 500 },
  { key: 'n200', label: '₹200', multiplier: 200 },
  { key: 'n100', label: '₹100', multiplier: 100 },
  { key: 'n50', label: '₹50', multiplier: 50 },
  { key: 'n20', label: '₹20', multiplier: 20 },
  { key: 'n10', label: '₹10', multiplier: 10 },
  { key: 'coins', label: 'Coins (₹)', multiplier: 1 },
];

export const DayEndCashClosingPage: React.FC<DayEndCashClosingPageProps> = ({
  onBack,
  transactions,
  currentUser,
  initialBranch = 'all',
  initialDateISO,
  setStatusMessage,
}) => {
  const {
    returnsList,
    paymentTransactions,
    expensesList,
    dayClosingsList,
    shopDetails,
  } = useRealtimeData();

  const isAdmin = isAdminRole(currentUser);
  const defaultBranch = useMemo<'all' | 'main_branch' | 'branch_2'>(() => {
    if (!isAdmin) {
      const b = normalizeClosingBranch(currentUser?.branch);
      return b === 'all' ? 'main_branch' : b;
    }
    return initialBranch || 'main_branch';
  }, [isAdmin, currentUser?.branch, initialBranch]);

  const [selectedBranch, setSelectedBranch] = useState<'all' | 'main_branch' | 'branch_2'>(defaultBranch);
  const [selectedDate, setSelectedDate] = useState<string>(initialDateISO || getTodayLocalISODate());
  const [activeTab, setActiveTab] = useState<'tally' | 'history'>('tally');

  // Form states for cash closing
  const [openingCashInput, setOpeningCashInput] = useState<string>('0');
  const [actualCashInput, setActualCashInput] = useState<string>('');
  const [ownerHandoverInput, setOwnerHandoverInput] = useState<string>('0');
  const [closingNotes, setClosingNotes] = useState<string>('');
  const [showNoteCounter, setShowNoteCounter] = useState<boolean>(false);
  const [denominations, setDenominations] = useState<CashDenominations>({ ...EMPTY_DENOMINATIONS });

  // Quick Add Expense states
  const [showAddExpense, setShowAddExpense] = useState<boolean>(false);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Tea & Snacks');
  const [expTitle, setExpTitle] = useState<string>('');
  const [expAmount, setExpAmount] = useState<string>('');
  const [expMode, setExpMode] = useState<'Cash' | 'UPI'>('Cash');
  const [isSavingExpense, setIsSavingExpense] = useState<boolean>(false);
  const [expenseError, setExpenseError] = useState<string | null>(null);

  // Save & copy feedback
  const [isSavingClosing, setIsSavingClosing] = useState<boolean>(false);
  const [closingFeedback, setClosingFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);

  const todayISO = getTodayLocalISODate();

  // Existing closing record for this date + branch (if already closed)
  const existingClosing = useMemo<DayClosingRecord | null>(() => {
    const targetDocId = buildClosingDocId(selectedBranch, selectedDate);
    return (
      dayClosingsList.find(
        (c) =>
          c.id === targetDocId ||
          (c.dateISO === selectedDate &&
            normalizeClosingBranch(c.branch) === normalizeClosingBranch(selectedBranch))
      ) || null
    );
  }, [dayClosingsList, selectedBranch, selectedDate]);

  // Suggested opening cash carried forward from previous closed day
  const suggestedOpening = useMemo(
    () => getSuggestedOpeningCash(dayClosingsList, selectedDate, selectedBranch),
    [dayClosingsList, selectedDate, selectedBranch]
  );

  // Auto-populate form inputs when date, branch, or existing closing changes
  useEffect(() => {
    setClosingFeedback(null);
    if (existingClosing) {
      setOpeningCashInput(String(Math.round(Number(existingClosing.openingCash) || 0)));
      setActualCashInput(String(Math.round(Number(existingClosing.actualCash) || 0)));
      setOwnerHandoverInput(String(Math.round(Number(existingClosing.ownerHandoverCash) || 0)));
      setClosingNotes(existingClosing.notes || '');
      setDenominations(
        existingClosing.denominations
          ? { ...EMPTY_DENOMINATIONS, ...existingClosing.denominations }
          : { ...EMPTY_DENOMINATIONS }
      );
    } else {
      setOpeningCashInput(String(suggestedOpening.amount));
      setActualCashInput('');
      setOwnerHandoverInput('0');
      setClosingNotes('');
      setDenominations({ ...EMPTY_DENOMINATIONS });
    }
  }, [selectedDate, selectedBranch, existingClosing?.id, existingClosing?.closedAtMs, suggestedOpening.amount]);

  // Compute live tally for selectedDate + selectedBranch
  const summary = useMemo(
    () =>
      computeDailyCashTally({
        dateISO: selectedDate,
        selectedBranch,
        transactions,
        returnsList,
        expensesList,
        paymentTransactions,
      }),
    [selectedDate, selectedBranch, transactions, returnsList, expensesList, paymentTransactions]
  );

  const openingCash = Math.max(0, Number(openingCashInput) || 0);
  const expectedCash = Math.round(openingCash + summary.netCashMovement);
  const hasActualCashEntered = actualCashInput.trim() !== '';
  const actualCash = hasActualCashEntered ? Math.max(0, Number(actualCashInput) || 0) : expectedCash;
  const cashDifference = hasActualCashEntered ? Math.round(actualCash - expectedCash) : 0;
  const ownerHandoverCash = Math.max(0, Number(ownerHandoverInput) || 0);
  const nextDayCarryForward = Math.max(0, Math.round(actualCash - ownerHandoverCash));

  const tallyStatus: 'Matched' | 'Excess' | 'Shortage' =
    cashDifference === 0 ? 'Matched' : cashDifference > 0 ? 'Excess' : 'Shortage';

  const shiftDateByDays = (delta: number) => {
    try {
      const [y, m, d] = selectedDate.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      dt.setDate(dt.getDate() + delta);
      const nextISO = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`;
      setSelectedDate(nextISO);
    } catch {}
  };

  const handleDenomChange = (key: keyof CashDenominations, raw: string) => {
    const num = Math.max(0, Math.floor(Number(raw) || 0));
    const next = { ...denominations, [key]: num };
    setDenominations(next);
    const total = computeDenominationsTotal(next);
    setActualCashInput(String(total));
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseError(null);

    const parsedAmt = Math.round(Number(expAmount) || 0);
    if (parsedAmt <= 0) {
      setExpenseError('Enter a valid expense amount greater than ₹0.');
      return;
    }

    const cleanTitle = (expTitle.trim() || expCategory).slice(0, 120);
    const targetBranch: 'main_branch' | 'branch_2' =
      selectedBranch === 'branch_2'
        ? 'branch_2'
        : selectedBranch === 'main_branch'
        ? 'main_branch'
        : normalizeClosingBranch(currentUser?.branch) === 'branch_2'
        ? 'branch_2'
        : 'main_branch';

    const now = new Date();
    const expId = `EXP_${selectedDate}_${Date.now()}`;
    const payload: ShopExpense = {
      id: expId,
      dateISO: selectedDate,
      branch: targetBranch,
      category: expCategory,
      title: cleanTitle,
      amount: parsedAmt,
      paymentMode: expMode,
      staffId: String(currentUser?.staffId || currentUser?.id || 'STF001').slice(0, 64),
      staffName: String(currentUser?.name || 'Staff').slice(0, 80),
      createdAt: now.toISOString(),
      createdAtMs: now.getTime(),
      isDeleted: false,
    };

    setIsSavingExpense(true);
    try {
      await setDoc(doc(db, 'expenses', expId), payload);
      setExpTitle('');
      setExpAmount('');
      setShowAddExpense(false);
      setStatusMessage?.(`Expense saved (${expMode} ${formatINR(parsedAmt)})`);
      setTimeout(() => setStatusMessage?.(null), 2600);
    } catch (err) {
      setExpenseError('Could not save expense. Please try again.');
      handleFirestoreError(err, OperationType.WRITE, `expenses/${expId}`);
    } finally {
      setIsSavingExpense(false);
    }
  };

  const handleRemoveExpense = async (expense: ShopExpense) => {
    const docId = expense._docId || expense.id;
    if (!docId) return;
    try {
      if (isAdmin) {
        await deleteDoc(doc(db, 'expenses', docId));
      } else {
        await updateDoc(doc(db, 'expenses', docId), { isDeleted: true });
      }
      setStatusMessage?.('Expense removed from daily tally.');
      setTimeout(() => setStatusMessage?.(null), 2400);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `expenses/${docId}`);
    }
  };

  const handleSaveClosing = async () => {
    setClosingFeedback(null);
    if (!hasActualCashEntered) {
      setClosingFeedback({
        type: 'error',
        text: 'Enter the physical cash counted in drawer (or tap "Match Expected") before saving.',
      });
      return;
    }

    const closingId = buildClosingDocId(selectedBranch, selectedDate);
    const now = new Date();
    const record: DayClosingRecord = {
      id: closingId,
      dateISO: selectedDate,
      branch: selectedBranch,
      openingCash,
      salesCash: Math.round(summary.salesCash),
      salesUpi: Math.round(summary.salesUpi),
      salesCard: Math.round(summary.salesCard),
      serviceCash: Math.round(summary.serviceCash),
      serviceUpi: Math.round(summary.serviceUpi),
      serviceCard: Math.round(summary.serviceCard),
      balanceCash: Math.round(summary.balanceCash),
      balanceUpi: Math.round(summary.balanceUpi),
      balanceCard: Math.round(summary.balanceCard),
      cashRefunds: Math.round(summary.cashRefunds),
      upiRefunds: Math.round(summary.upiRefunds),
      cashExpenses: Math.round(summary.cashExpenses),
      upiExpenses: Math.round(summary.upiExpenses),
      expectedCash,
      actualCash: Math.round(actualCash),
      cashDifference,
      netUpi: Math.round(summary.netUpi),
      netCard: Math.round(summary.netCard),
      totalNetCollection: Math.round(summary.totalNetCollection),
      ownerHandoverCash: Math.round(ownerHandoverCash),
      nextDayCarryForward,
      denominations,
      notes: closingNotes.trim().slice(0, 300),
      status: tallyStatus,
      closedById: String(currentUser?.staffId || currentUser?.id || 'STF001').slice(0, 64),
      closedByName: String(currentUser?.name || 'Staff').slice(0, 80),
      closedAt: now.toISOString(),
      closedAtMs: now.getTime(),
    };

    setIsSavingClosing(true);
    try {
      await setDoc(doc(db, 'day_closings', closingId), record);

      // Notify Admin / Branch of completed Day-End Cash Closing
      try {
        await createNotification(
          'Sales',
          `Day-End Closing · ${getBranchLabel(selectedBranch)}`,
          `${formatShortDisplayDate(selectedDate)} closed by ${record.closedByName}: Cash ${formatINR(
            record.actualCash
          )} (${record.status}${
            record.cashDifference !== 0 ? ` ${formatINR(record.cashDifference, true)}` : ''
          }) · UPI ${formatINR(record.netUpi)}`,
          selectedBranch,
          'admin',
          'sales',
          undefined,
          closingId,
          'day_closing',
          record.closedById
        );
      } catch {}

      setClosingFeedback({
        type: 'success',
        text: existingClosing
          ? `Day closing updated for ${formatShortDisplayDate(selectedDate)}.`
          : `Day closed & saved for ${formatShortDisplayDate(selectedDate)} (${tallyStatus}).`,
      });
      setStatusMessage?.(`Day-End Cash Closing saved (${tallyStatus})`);
      setTimeout(() => setStatusMessage?.(null), 3000);
    } catch (err) {
      setClosingFeedback({
        type: 'error',
        text: 'Failed to save day closing. Please check your connection and retry.',
      });
      handleFirestoreError(err, OperationType.WRITE, `day_closings/${closingId}`);
    } finally {
      setIsSavingClosing(false);
    }
  };

  const whatsappSummaryText = useMemo(
    () =>
      buildDayClosingWhatsAppText({
        shopName: shopDetails?.shopName || 'A1 MOBILES',
        dateISO: selectedDate,
        branch: selectedBranch,
        openingCash,
        summary,
        expectedCash,
        actualCash,
        ownerHandoverCash,
        nextDayCarryForward,
        closedByName: existingClosing?.closedByName || currentUser?.name || 'Staff',
        notes: closingNotes,
      }),
    [
      shopDetails?.shopName,
      selectedDate,
      selectedBranch,
      openingCash,
      summary,
      expectedCash,
      actualCash,
      ownerHandoverCash,
      nextDayCarryForward,
      existingClosing?.closedByName,
      currentUser?.name,
      closingNotes,
    ]
  );

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(whatsappSummaryText);
      setCopiedSummary(true);
      setStatusMessage?.('Day-End Closing summary copied for WhatsApp!');
      setTimeout(() => {
        setCopiedSummary(false);
        setStatusMessage?.(null);
      }, 2200);
    } catch {
      setClosingFeedback({ type: 'error', text: 'Clipboard copy blocked by browser.' });
    }
  };

  // Filtered closing history for the selected branch
  const filteredHistory = useMemo(() => {
    return (dayClosingsList || []).filter((c) => {
      if (selectedBranch === 'all') return true;
      return normalizeClosingBranch(c.branch) === normalizeClosingBranch(selectedBranch);
    });
  }, [dayClosingsList, selectedBranch]);

  return (
    <div className="w-full min-h-screen select-none relative flex flex-col overflow-x-hidden font-sans bg-transparent pb-28">
      <div className="w-full max-w-[400px] mx-auto px-3 pt-4 space-y-3.5">
        {/* Sticky Compact Mobile Top Bar */}
        <div className="sticky top-2 z-30 rounded-[20px] px-3 py-2.5 bg-white/88 backdrop-blur-2xl border border-white shadow-[0_8px_24px_rgba(15,23,42,0.08)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-[13px] bg-slate-100/90 hover:bg-rose-50 text-slate-800 hover:text-[#E30613] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all"
              aria-label="Go Back"
            >
              <ArrowLeft size={19} strokeWidth={2.5} />
            </button>
            <div className="min-w-0">
              <h1 className="text-[15.5px] font-black text-slate-900 tracking-tight leading-tight truncate">
                Day-End Cash Closing
              </h1>
              <p className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                {getBranchLabel(selectedBranch)} · Cash &amp; UPI Tally
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopySummary}
            className="min-h-[40px] px-3 rounded-[12px] bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer active:scale-95 transition-all"
            title="Copy formatted WhatsApp closing summary"
          >
            {copiedSummary ? <Check size={14} strokeWidth={2.6} /> : <Copy size={14} strokeWidth={2.4} />}
            <span>{copiedSummary ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {/* Admin Branch Selector */}
        <AdminBranchSelector
          currentUser={currentUser}
          selectedBranch={selectedBranch}
          onSelectBranch={(b) => setSelectedBranch(b)}
          contextLabel="Closing Branch"
          pillsContainerClassName="h-[33.78px]"
        />

        {/* Segmented Control: Today's Tally | History */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-[16px] bg-white/75 backdrop-blur-xl border border-white shadow-[0_4px_14px_rgba(15,23,42,0.05)]">
          <button
            type="button"
            onClick={() => setActiveTab('tally')}
            className={`min-h-[42px] rounded-[12px] text-[12.5px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
              activeTab === 'tally'
                ? 'bg-gradient-to-r from-[#FF1A75] to-[#E30613] text-white shadow-[0_4px_12px_rgba(227,6,19,0.28)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calculator size={15} strokeWidth={2.3} />
            <span>Daily Tally</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`min-h-[42px] rounded-[12px] text-[12.5px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
              activeTab === 'history'
                ? 'bg-gradient-to-r from-[#FF1A75] to-[#E30613] text-white shadow-[0_4px_12px_rgba(227,6,19,0.28)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History size={15} strokeWidth={2.3} />
            <span>History ({filteredHistory.length})</span>
          </button>
        </div>

        {activeTab === 'tally' ? (
          <div className="space-y-3.5">
            {/* Date Navigation Strip */}
            <div className="rounded-[18px] px-2.5 py-2 bg-white/85 backdrop-blur-xl border border-white shadow-[0_6px_18px_rgba(15,23,42,0.05)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => shiftDateByDays(-1)}
                className="w-10 h-10 rounded-[12px] hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer active:scale-95 transition-colors shrink-0"
                aria-label="Previous Day"
              >
                <ChevronLeft size={18} strokeWidth={2.4} />
              </button>

              <div className="flex items-center gap-2 min-w-0">
                <Calendar size={14} className="text-[#E30613] shrink-0" strokeWidth={2.3} />
                <input
                  type="date"
                  value={selectedDate}
                  max={todayISO}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  className="bg-transparent text-[13px] font-bold text-slate-900 tabular-nums focus:outline-none cursor-pointer"
                  aria-label="Select closing date"
                />
                {selectedDate !== todayISO && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayISO)}
                    className="px-2 py-1 rounded-lg bg-rose-50 text-[#E30613] text-[10.5px] font-bold whitespace-nowrap cursor-pointer hover:bg-rose-100 transition-colors"
                  >
                    Today
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => shiftDateByDays(1)}
                disabled={selectedDate >= todayISO}
                className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 transition-colors ${
                  selectedDate >= todayISO
                    ? 'text-slate-300 cursor-not-allowed'
                    : 'hover:bg-slate-100 text-slate-700 cursor-pointer active:scale-95'
                }`}
                aria-label="Next Day"
              >
                <ChevronRight size={18} strokeWidth={2.4} />
              </button>
            </div>

            {/* HERO SUMMARY: Dominant Expected Cash vs. UPI Split */}
            <section className="rounded-[24px] p-4 bg-white/90 backdrop-blur-2xl border border-white shadow-[0_12px_32px_rgba(15,23,42,0.08)] space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11.5px] font-semibold text-slate-500">
                    Expected Cash in Drawer
                  </p>
                  <p className="text-[30px] font-black text-slate-950 tracking-tight tabular-nums leading-tight mt-0.5">
                    {formatINR(expectedCash)}
                  </p>
                </div>
                <div className="text-right">
                  {existingClosing ? (
                    <div className="flex flex-col items-end">
                      <span
                        className={`text-[12px] font-extrabold flex items-center gap-1 whitespace-nowrap ${
                          existingClosing.status === 'Matched'
                            ? 'text-emerald-700'
                            : existingClosing.status === 'Excess'
                            ? 'text-blue-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {existingClosing.status === 'Matched' ? (
                          <CheckCircle2 size={14} strokeWidth={2.5} />
                        ) : (
                          <AlertTriangle size={14} strokeWidth={2.5} />
                        )}
                        <span>Closed · {existingClosing.status}</span>
                      </span>
                      <span className="text-[10.5px] font-medium text-slate-400 mt-0.5">
                        by {existingClosing.closedByName}
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11.5px] font-bold text-amber-700">
                      Not Closed Yet
                    </span>
                  )}
                </div>
              </div>

              {/* Clean 3-column Cash / UPI / Total Strip separated by hairline dividers */}
              <div className="grid grid-cols-3 border-t border-slate-100 pt-3 gap-2">
                <div>
                  <div className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
                    <Banknote size={13} className="text-emerald-600 shrink-0" />
                    <span>Day Cash</span>
                  </div>
                  <p className="text-[14.5px] font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {formatINR(summary.netCashMovement)}
                  </p>
                </div>

                <div className="border-l border-slate-100 pl-2.5">
                  <div className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
                    <Smartphone size={13} className="text-indigo-600 shrink-0" />
                    <span>Net UPI</span>
                  </div>
                  <p className="text-[14.5px] font-extrabold text-indigo-700 tabular-nums mt-0.5">
                    {formatINR(summary.netUpi)}
                  </p>
                </div>

                <div className="border-l border-slate-100 pl-2.5">
                  <div className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
                    <CreditCard size={13} className="text-[#E30613] shrink-0" />
                    <span>Net Total</span>
                  </div>
                  <p className="text-[14.5px] font-extrabold text-[#B80614] tabular-nums mt-0.5">
                    {formatINR(summary.totalNetCollection)}
                  </p>
                </div>
              </div>
            </section>

            {/* CASH DRAWER LEDGER */}
            <section className="rounded-[22px] p-4 bg-white/88 backdrop-blur-xl border border-white shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-extrabold text-slate-900 tracking-tight">
                  Cash Drawer Calculation
                </h2>
                <span className="text-[11px] font-medium text-slate-400">
                  Auto-synced live
                </span>
              </div>

              <div className="divide-y divide-slate-100 text-[13px]">
                {/* Opening Cash (Editable) */}
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <label
                      htmlFor="opening-cash-input"
                      className="font-bold text-slate-800 block leading-tight"
                    >
                      Opening Cash
                    </label>
                    <p className="text-[10.5px] text-slate-400 mt-0.5">
                      {suggestedOpening.sourceDateISO
                        ? `Auto carry-forward from ${formatShortDisplayDate(suggestedOpening.sourceDateISO)}`
                        : 'Morning drawer float'}
                    </p>
                  </div>
                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-[11px] px-2.5 py-1.5 w-[116px] shrink-0 focus-within:border-[#E30613] focus-within:bg-white transition-colors">
                    <span className="text-slate-400 font-bold mr-1">₹</span>
                    <input
                      id="opening-cash-input"
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={openingCashInput}
                      onChange={(e) => setOpeningCashInput(e.target.value)}
                      className="w-full text-right text-[13.5px] font-extrabold text-slate-900 tabular-nums bg-transparent focus:outline-none"
                    />
                  </div>
                </div>

                {/* + Cash Sales */}
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-700">+ Cash Sales</span>
                    <span className="text-[11px] text-slate-400 ml-1.5">
                      · {summary.salesCashCount} {summary.salesCashCount === 1 ? 'bill' : 'bills'}
                    </span>
                  </div>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    +{formatINR(summary.salesCash)}
                  </span>
                </div>

                {/* + Service Cash */}
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-700">+ Service Cash</span>
                    <span className="text-[11px] text-slate-400 ml-1.5">
                      · {summary.serviceCashCount} {summary.serviceCashCount === 1 ? 'job' : 'jobs'}
                    </span>
                  </div>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    +{formatINR(summary.serviceCash)}
                  </span>
                </div>

                {/* + Balance Collections (Cash) if any */}
                {summary.balanceCash > 0 && (
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">+ Balance Collected (Cash)</span>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      +{formatINR(summary.balanceCash)}
                    </span>
                  </div>
                )}

                {/* - Cash Refunds */}
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-700">− Cash Refunds</span>
                    <span className="text-[11px] text-slate-400 ml-1.5">
                      · {summary.refundsCount} {summary.refundsCount === 1 ? 'return' : 'returns'}
                    </span>
                  </div>
                  <span className="font-bold text-rose-600 tabular-nums">
                    {summary.cashRefunds > 0 ? `−${formatINR(summary.cashRefunds)}` : '₹0'}
                  </span>
                </div>

                {/* - Cash Expenses */}
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-700">− Cash Expenses</span>
                    <span className="text-[11px] text-slate-400 ml-1.5">
                      · {summary.dayExpenses.filter((e) => e.paymentMode !== 'UPI').length} items
                    </span>
                  </div>
                  <span className="font-bold text-rose-600 tabular-nums">
                    {summary.cashExpenses > 0 ? `−${formatINR(summary.cashExpenses)}` : '₹0'}
                  </span>
                </div>

                {/* Expected Cash Total */}
                <div className="pt-3 flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-black text-slate-950">
                    Expected Cash in Drawer
                  </span>
                  <span className="text-[16px] font-black text-slate-950 tabular-nums">
                    {formatINR(expectedCash)}
                  </span>
                </div>
              </div>
            </section>

            {/* UPI & CARD BREAKDOWN */}
            <section className="rounded-[22px] p-4 bg-white/88 backdrop-blur-xl border border-white shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-extrabold text-slate-900 tracking-tight">
                  UPI &amp; Digital Collection
                </h2>
                <span className="text-[11px] font-medium text-slate-400">
                  GPay · PhonePe · Bank
                </span>
              </div>

              <div className="divide-y divide-slate-100 text-[13px]">
                <div className="py-2 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-700">Sales UPI</span>
                    <span className="text-[11px] text-slate-400 ml-1.5">
                      · {summary.salesUpiCount} bills
                    </span>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatINR(summary.salesUpi)}
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-700">Service UPI</span>
                    <span className="text-[11px] text-slate-400 ml-1.5">
                      · {summary.serviceUpiCount} jobs
                    </span>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatINR(summary.serviceUpi)}
                  </span>
                </div>

                {summary.balanceUpi > 0 && (
                  <div className="py-2 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">Balance UPI</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatINR(summary.balanceUpi)}
                    </span>
                  </div>
                )}

                {summary.upiRefunds > 0 && (
                  <div className="py-2 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">− UPI Refunds</span>
                    <span className="font-bold text-rose-600 tabular-nums">
                      −{formatINR(summary.upiRefunds)}
                    </span>
                  </div>
                )}

                {summary.upiExpenses > 0 && (
                  <div className="py-2 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">− UPI Expenses</span>
                    <span className="font-bold text-rose-600 tabular-nums">
                      −{formatINR(summary.upiExpenses)}
                    </span>
                  </div>
                )}

                {summary.netCard > 0 && (
                  <div className="py-2 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">Card / POS</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatINR(summary.netCard)}
                    </span>
                  </div>
                )}

                <div className="pt-2.5 flex items-center justify-between">
                  <span className="text-[13.5px] font-black text-indigo-900">Net UPI in Bank</span>
                  <span className="text-[15.5px] font-black text-indigo-700 tabular-nums">
                    {formatINR(summary.netUpi)}
                  </span>
                </div>
              </div>
            </section>

            {/* DAILY SHOP EXPENSES SECTION */}
            <section className="rounded-[22px] p-4 bg-white/88 backdrop-blur-xl border border-white shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-extrabold text-slate-900 tracking-tight">
                    Daily Shop Expenses
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Cash {formatINR(summary.cashExpenses)} · UPI {formatINR(summary.upiExpenses)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddExpense((prev) => !prev);
                    setExpenseError(null);
                  }}
                  className="min-h-[40px] px-3 rounded-[12px] bg-rose-50 hover:bg-rose-100 text-[#E30613] text-[12px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer active:scale-95 transition-colors"
                >
                  <Plus size={15} strokeWidth={2.5} />
                  <span>{showAddExpense ? 'Close' : 'Add Expense'}</span>
                </button>
              </div>

              {showAddExpense && (
                <form
                  onSubmit={handleAddExpense}
                  className="pt-2.5 border-t border-slate-100 space-y-2.5"
                >
                  {/* Category Selector */}
                  <div className="flex flex-wrap gap-1.5">
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setExpCategory(cat)}
                        className={`px-2.5 py-1.5 rounded-[10px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          expCategory === cat
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  {/* Description & Amount */}
                  <div className="grid grid-cols-5 gap-2">
                    <input
                      type="text"
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      placeholder={`Note (e.g. ${expCategory})`}
                      maxLength={120}
                      className="col-span-3 min-h-[44px] px-3 rounded-[12px] bg-slate-50 border border-slate-200 text-[12.5px] font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#E30613] focus:bg-white"
                    />
                    <div className="col-span-2 flex items-center min-h-[44px] px-2.5 rounded-[12px] bg-slate-50 border border-slate-200 focus-within:border-[#E30613] focus-within:bg-white">
                      <span className="text-slate-400 font-bold mr-1">₹</span>
                      <input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        value={expAmount}
                        onChange={(e) => setExpAmount(e.target.value)}
                        placeholder="Amount"
                        required
                        className="w-full text-right text-[13px] font-extrabold text-slate-900 tabular-nums bg-transparent focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Mode + Submit */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-slate-100 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpMode('Cash')}
                        className={`px-3 py-1.5 rounded-[9px] text-[11.5px] font-bold cursor-pointer transition-colors ${
                          expMode === 'Cash'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Cash
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpMode('UPI')}
                        className={`px-3 py-1.5 rounded-[9px] text-[11.5px] font-bold cursor-pointer transition-colors ${
                          expMode === 'UPI'
                            ? 'bg-white text-indigo-700 shadow-2xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        UPI
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={isSavingExpense}
                      className="flex-1 min-h-[42px] rounded-[12px] bg-gradient-to-r from-[#FF1A75] to-[#E30613] text-white text-[12.5px] font-bold cursor-pointer active:scale-[0.98] disabled:opacity-60 transition-all"
                    >
                      {isSavingExpense ? 'Saving...' : 'Save Expense'}
                    </button>
                  </div>

                  {expenseError && (
                    <p className="text-[11.5px] font-semibold text-rose-600">{expenseError}</p>
                  )}
                </form>
              )}

              {summary.dayExpenses.length === 0 ? (
                <p className="text-[12px] text-slate-400 py-1">
                  No expenses logged for {formatShortDisplayDate(selectedDate)}.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 pt-1">
                  {summary.dayExpenses.map((exp) => (
                    <div key={exp.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-slate-900 truncate">{exp.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {exp.category} · {exp.paymentMode} · {exp.staffName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[13px] font-extrabold text-rose-600 tabular-nums">
                          −{formatINR(exp.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveExpense(exp)}
                          className="w-9 h-9 rounded-[10px] hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer transition-colors"
                          aria-label={`Remove ${exp.title}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* PHYSICAL CASH COUNT & CLOSING SUBMISSION */}
            <section className="rounded-[22px] p-4 bg-white/92 backdrop-blur-2xl border border-white shadow-[0_10px_28px_rgba(15,23,42,0.08)] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14.5px] font-extrabold text-slate-900 tracking-tight">
                    Physical Cash Tally
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Count cash in drawer to verify match
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActualCashInput(String(Math.max(0, expectedCash)))}
                  className="px-2.5 py-1.5 rounded-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors"
                >
                  Match Expected
                </button>
              </div>

              {/* Actual Cash Input */}
              <div className="space-y-1.5">
                <label
                  htmlFor="actual-cash-input"
                  className="text-[12px] font-bold text-slate-700 block"
                >
                  Actual Cash Counted in Drawer
                </label>
                <div className="flex items-center min-h-[50px] px-3.5 rounded-[14px] bg-slate-50 border border-slate-200 focus-within:border-[#E30613] focus-within:bg-white transition-colors">
                  <span className="text-[18px] font-black text-slate-400 mr-2">₹</span>
                  <input
                    id="actual-cash-input"
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={actualCashInput}
                    onChange={(e) => setActualCashInput(e.target.value)}
                    placeholder={`Expected ${expectedCash.toLocaleString('en-IN')}`}
                    className="w-full text-[20px] font-black text-slate-950 tabular-nums bg-transparent focus:outline-none placeholder:text-slate-300 placeholder:font-bold"
                  />
                </div>
              </div>

              {/* Expandable Note Denomination Counter */}
              <div className="border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  onClick={() => setShowNoteCounter((prev) => !prev)}
                  className="w-full min-h-[40px] flex items-center justify-between text-[12.5px] font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Receipt size={15} className="text-[#E30613]" />
                    <span>Note Denomination Counter (₹500, ₹200, ₹100...)</span>
                  </span>
                  {showNoteCounter ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>

                {showNoteCounter && (
                  <div className="mt-2.5 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      {DENOM_FIELDS.map(({ key, label, multiplier }) => {
                        const qty = denominations[key] || 0;
                        return (
                          <div
                            key={key}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[12px] bg-slate-50 border border-slate-100"
                          >
                            <div className="min-w-0">
                              <span className="text-[12px] font-extrabold text-slate-800 block">
                                {label}
                              </span>
                              <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                                {formatINR(qty * multiplier)}
                              </span>
                            </div>
                            <input
                              type="number"
                              min={0}
                              inputMode="numeric"
                              value={qty || ''}
                              onChange={(e) => handleDenomChange(key, e.target.value)}
                              placeholder="0"
                              className="w-16 h-9 px-2 rounded-[9px] bg-white border border-slate-200 text-right text-[13px] font-extrabold text-slate-900 tabular-nums focus:outline-none focus:border-[#E30613]"
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between text-[12px] pt-1">
                      <span className="font-semibold text-slate-500">Notes Total</span>
                      <span className="font-black text-slate-900 tabular-nums">
                        {formatINR(computeDenominationsTotal(denominations))}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Tally Result Readout */}
              {hasActualCashEntered && (
                <div
                  className={`rounded-[14px] p-3 flex items-center justify-between gap-2 ${
                    tallyStatus === 'Matched'
                      ? 'bg-emerald-50 text-emerald-900 border border-emerald-200/70'
                      : tallyStatus === 'Excess'
                      ? 'bg-blue-50 text-blue-900 border border-blue-200/70'
                      : 'bg-rose-50 text-rose-900 border border-rose-200/70'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {tallyStatus === 'Matched' ? (
                      <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle
                        size={18}
                        className={tallyStatus === 'Excess' ? 'text-blue-600 shrink-0' : 'text-rose-600 shrink-0'}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-extrabold leading-tight">
                        {tallyStatus === 'Matched'
                          ? 'Cash Drawer Tally Matched'
                          : tallyStatus === 'Excess'
                          ? 'Excess Cash Found'
                          : 'Cash Shortage Detected'}
                      </p>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        Expected {formatINR(expectedCash)} · Counted {formatINR(actualCash)}
                      </p>
                    </div>
                  </div>
                  <span className="text-[15px] font-black tabular-nums shrink-0">
                    {cashDifference === 0 ? '₹0' : formatINR(cashDifference, true)}
                  </span>
                </div>
              )}

              {/* Owner Handover & Next-Day Carry Forward */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label
                    htmlFor="owner-handover-input"
                    className="text-[11px] font-bold text-slate-600 block mb-1"
                  >
                    Owner Handover / Bank
                  </label>
                  <div className="flex items-center min-h-[42px] px-2.5 rounded-[12px] bg-slate-50 border border-slate-200 focus-within:border-[#E30613] focus-within:bg-white">
                    <span className="text-slate-400 font-bold mr-1">₹</span>
                    <input
                      id="owner-handover-input"
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={ownerHandoverInput}
                      onChange={(e) => setOwnerHandoverInput(e.target.value)}
                      className="w-full text-right text-[13px] font-extrabold text-slate-900 tabular-nums bg-transparent focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-bold text-slate-600 block mb-1">
                    Tomorrow Opening Cash
                  </span>
                  <div className="min-h-[42px] px-3 rounded-[12px] bg-slate-100/80 flex items-center justify-end">
                    <span className="text-[13.5px] font-black text-slate-900 tabular-nums">
                      {formatINR(nextDayCarryForward)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Optional Remarks */}
              <input
                type="text"
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
                maxLength={300}
                placeholder="Optional closing note (e.g. ₹2000 kept in drawer for change)"
                className="w-full min-h-[42px] px-3 rounded-[12px] bg-slate-50 border border-slate-200 text-[12.5px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#E30613] focus:bg-white"
              />

              {closingFeedback && (
                <p
                  className={`text-[12px] font-bold ${
                    closingFeedback.type === 'success' ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {closingFeedback.text}
                </p>
              )}

              {/* Primary CTA + WhatsApp Share Link */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSaveClosing}
                  disabled={isSavingClosing}
                  className="flex-1 min-h-[48px] rounded-[15px] bg-gradient-to-r from-[#FF1A75] via-[#F41F4E] to-[#E30613] text-white text-[13.5px] font-extrabold shadow-[0_8px_20px_rgba(227,6,19,0.3)] hover:brightness-105 active:scale-[0.98] disabled:opacity-60 cursor-pointer transition-all whitespace-nowrap"
                >
                  {isSavingClosing
                    ? 'Saving Closing...'
                    : existingClosing
                    ? 'Update Day Closing'
                    : 'Save & Close Day'}
                </button>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(whatsappSummaryText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] px-3.5 rounded-[15px] bg-[#25D366] hover:bg-[#1FB858] text-white text-[12.5px] font-extrabold flex items-center justify-center gap-1.5 shadow-[0_6px_16px_rgba(37,211,102,0.28)] active:scale-[0.98] transition-all shrink-0 whitespace-nowrap"
                  title="Share Day-End Closing on WhatsApp"
                >
                  <Share2 size={15} strokeWidth={2.5} />
                  <span>WhatsApp</span>
                </a>
              </div>
            </section>
          </div>
        ) : (
          /* HISTORY TAB */
          <section className="rounded-[22px] p-4 bg-white/88 backdrop-blur-xl border border-white shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-2">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-[14.5px] font-extrabold text-slate-900">
                Past Day-End Closings
              </h2>
              <span className="text-[11px] font-medium text-slate-400">
                Tap to inspect
              </span>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <p className="text-[13.5px] font-bold text-slate-700">
                  No closing records saved yet
                </p>
                <p className="text-[11.5px] text-slate-400">
                  Complete today&apos;s Cash &amp; UPI tally and tap Save &amp; Close Day.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredHistory.map((rec) => {
                  const statusColor =
                    rec.status === 'Matched'
                      ? 'text-emerald-700'
                      : rec.status === 'Excess'
                      ? 'text-blue-700'
                      : 'text-rose-600';

                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => {
                        setSelectedDate(rec.dateISO);
                        setSelectedBranch(normalizeClosingBranch(rec.branch));
                        setActiveTab('tally');
                      }}
                      className="w-full py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50/80 rounded-[12px] px-1.5 -mx-1.5 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-extrabold text-slate-900">
                          {formatShortDisplayDate(rec.dateISO)}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {getBranchLabel(rec.branch)} · {rec.closedByName}
                        </p>
                        <p className="text-[11px] font-semibold text-slate-600 mt-1 tabular-nums">
                          Cash {formatINR(rec.actualCash)} · UPI {formatINR(rec.netUpi)}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className={`text-[12px] font-extrabold ${statusColor}`}>
                          {rec.status}
                        </p>
                        <p className="text-[11.5px] font-bold text-slate-700 tabular-nums mt-0.5">
                          {rec.cashDifference === 0
                            ? '₹0 diff'
                            : `${formatINR(rec.cashDifference, true)}`}
                        </p>
                        <p className="text-[10.5px] text-slate-400 tabular-nums mt-0.5">
                          Net {formatINR(rec.totalNetCollection)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default DayEndCashClosingPage;
