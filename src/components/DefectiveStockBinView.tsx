import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  PackagePlus,
  Search,
  Send,
  Share2,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { doc, getDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useRealtimeData, normalizeCanonicalBranch } from '../context/RealtimeDataContext';
import { isAdminRole } from '../utils/adminAttendanceHelpers';
import { createNotification } from '../lib/notifications';
import type { DefectiveStockItem, DefectiveStockStatus } from '../App';

interface DefectiveStockBinViewProps {
  products: any[];
  currentUser?: any;
  selectedBranch?: 'all' | 'main_branch' | 'branch_2' | string;
}

type BinFilter = 'pending' | 'sent' | 'resolved' | 'all';

function formatShortDate(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getBranchDisplayName(branch?: string): string {
  const b = normalizeCanonicalBranch(branch);
  if (b === 'branch_2') return 'Valavanur';
  return 'Koliyanur';
}

export const DefectiveStockBinView: React.FC<DefectiveStockBinViewProps> = ({
  products,
  currentUser,
  selectedBranch = 'all',
}) => {
  const { defectiveStockList, shopDetails } = useRealtimeData();
  const isAdmin = isAdminRole(currentUser);

  const [filterTab, setFilterTab] = useState<BinFilter>('pending');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedSupplierList, setCopiedSupplierList] = useState<boolean>(false);

  // Per-item supplier input & optional restock product picker when replacing unlinked items
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [supplierDraft, setSupplierDraft] = useState<string>('');
  const [replacingItem, setReplacingItem] = useState<DefectiveStockItem | null>(null);
  const [replaceTargetProductId, setReplaceTargetProductId] = useState<string>('');

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3500);
  };

  // Branch-filtered defective items
  const branchDefectiveItems = useMemo(() => {
    const list = Array.isArray(defectiveStockList) ? defectiveStockList : [];
    const targetBranch =
      selectedBranch === 'all' ? 'all' : normalizeCanonicalBranch(selectedBranch);
    if (targetBranch === 'all') return list;
    return list.filter((it) => normalizeCanonicalBranch(it.branch) === targetBranch);
  }, [defectiveStockList, selectedBranch]);

  // Metrics
  const stats = useMemo(() => {
    let pendingQty = 0;
    let pendingValue = 0;
    let sentQty = 0;
    let resolvedQty = 0;

    branchDefectiveItems.forEach((it) => {
      const q = Math.max(1, Number(it.quantity) || 1);
      const val = Math.max(0, Number(it.totalValue) || 0);
      if (it.status === 'Pending Supplier Return') {
        pendingQty += q;
        pendingValue += val;
      } else if (it.status === 'Sent to Supplier') {
        sentQty += q;
        pendingValue += val;
      } else {
        resolvedQty += q;
      }
    });

    return { pendingQty, pendingValue, sentQty, resolvedQty };
  }, [branchDefectiveItems]);

  // Visible list after tab + search filter
  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return branchDefectiveItems.filter((it) => {
      if (filterTab === 'pending' && it.status !== 'Pending Supplier Return') return false;
      if (filterTab === 'sent' && it.status !== 'Sent to Supplier') return false;
      if (
        filterTab === 'resolved' &&
        it.status !== 'Replaced & Restocked' &&
        it.status !== 'Supplier Credit' &&
        it.status !== 'Scrapped'
      ) {
        return false;
      }
      if (!q) return true;
      const hay = `${it.productName || ''} ${it.brand || ''} ${it.supplierName || ''} ${
        it.originalInvoiceNo || ''
      } ${it.customerName || ''} ${it.defectReason || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [branchDefectiveItems, filterTab, searchQuery]);

  // Supplier replacement claim WhatsApp text (all active pending items)
  const supplierClaimText = useMemo(() => {
    const pendingItems = branchDefectiveItems.filter(
      (it) => it.status === 'Pending Supplier Return'
    );
    const shopName = shopDetails?.shopName || 'A1 MOBILES';
    if (pendingItems.length === 0) return '';

    const lines = [
      `*${shopName} — DEFECTIVE / SUPPLIER RETURN LIST*`,
      `Pending Units: ${stats.pendingQty} · Est. Value: ₹${stats.pendingValue.toLocaleString('en-IN')}`,
      ``,
    ];
    pendingItems.forEach((it, idx) => {
      lines.push(
        `${idx + 1}. *${it.productName}* (Qty: ${it.quantity}) — ₹${(
          Number(it.totalValue) || 0
        ).toLocaleString('en-IN')}`
      );
      lines.push(
        `   Fault: ${it.defectReason}${it.supplierName ? ` · Supplier: ${it.supplierName}` : ''} · Inv #${
          it.originalInvoiceNo
        }`
      );
    });
    lines.push(``, `Please arrange replacement / credit note.`);
    return lines.join('\n');
  }, [branchDefectiveItems, shopDetails?.shopName, stats.pendingQty, stats.pendingValue]);

  const handleCopySupplierList = async () => {
    if (!supplierClaimText) return;
    try {
      await navigator.clipboard.writeText(supplierClaimText);
      setCopiedSupplierList(true);
      showNotice('success', 'Pending supplier return list copied!');
      setTimeout(() => setCopiedSupplierList(false), 2200);
    } catch {
      showNotice('error', 'Clipboard copy blocked by browser.');
    }
  };

  const handleSaveSupplierName = async (item: DefectiveStockItem) => {
    const docId = item._docId || item.id;
    const cleanName = supplierDraft.trim().slice(0, 80);
    setBusyItemId(docId);
    try {
      await updateDoc(doc(db, 'defective_stock', docId), {
        supplierName: cleanName,
      });
      setEditingSupplierId(null);
      setSupplierDraft('');
      showNotice('success', cleanName ? `Supplier set to "${cleanName}".` : 'Supplier cleared.');
    } catch (err) {
      showNotice('error', 'Could not update supplier name.');
      handleFirestoreError(err, OperationType.UPDATE, `defective_stock/${docId}`);
    } finally {
      setBusyItemId(null);
    }
  };

  const handleUpdateStatus = async (
    item: DefectiveStockItem,
    nextStatus: DefectiveStockStatus,
    restockProductIdOverride?: string
  ) => {
    const docId = item._docId || item.id;
    const nowISO = new Date().toISOString();
    const staffName = String(currentUser?.name || currentUser?.staffName || 'Staff').slice(0, 80);

    setBusyItemId(docId);
    try {
      let restockedNow = false;

      // If supplier sent a brand-new replacement unit -> add +qty back into sellable `products` stock
      if (nextStatus === 'Replaced & Restocked' && !item.restockedOnReplacement) {
        const targetPid = String(restockProductIdOverride || item.productId || '').trim();
        if (targetPid && targetPid !== 'PROD-001') {
          try {
            const prodRef = doc(db, 'products', targetPid);
            const prodSnap = await getDoc(prodRef);
            if (prodSnap.exists()) {
              const pData = prodSnap.data() || {};
              const currStock = Number(pData.stock ?? pData.quantity ?? 0);
              const nextStock = currStock + Math.max(1, Number(item.quantity) || 1);
              await updateDoc(prodRef, {
                stock: nextStock,
                quantity: nextStock,
                updatedAt: nowISO,
              });
              restockedNow = true;
            }
          } catch (stockErr) {
            handleFirestoreError(stockErr, OperationType.UPDATE, `products/${targetPid}`);
          }
        }
      }

      const updatePayload: Record<string, any> = {
        status: nextStatus,
        ...(nextStatus === 'Sent to Supplier' ? { sentToSupplierAt: nowISO } : {}),
        ...(nextStatus === 'Replaced & Restocked' ||
        nextStatus === 'Supplier Credit' ||
        nextStatus === 'Scrapped'
          ? {
              resolvedAt: nowISO,
              resolvedByName: staffName,
            }
          : {}),
        ...(restockedNow ? { restockedOnReplacement: true } : {}),
        ...(restockProductIdOverride ? { productId: restockProductIdOverride } : {}),
      };

      await updateDoc(doc(db, 'defective_stock', docId), updatePayload);

      if (nextStatus === 'Replaced & Restocked') {
        createNotification(
          'Stock',
          'Supplier Replacement Restocked',
          `${item.productName} (x${item.quantity}) replaced by supplier${
            restockedNow ? ' and added back to sellable stock' : ''
          } by ${staffName}.`,
          item.branch || 'all',
          'all',
          'stock'
        ).catch(() => {});
      }

      setReplacingItem(null);
      setReplaceTargetProductId('');

      showNotice(
        'success',
        nextStatus === 'Replaced & Restocked'
          ? restockedNow
            ? `Replaced! +${item.quantity} unit(s) added back to sellable stock.`
            : 'Marked as Replaced (no linked stock SKU to auto-increment).'
          : `Updated "${item.productName}" → ${nextStatus}.`
      );
    } catch (err) {
      showNotice('error', 'Failed to update defective item status.');
      handleFirestoreError(err, OperationType.UPDATE, `defective_stock/${docId}`);
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDeleteDefective = async (item: DefectiveStockItem) => {
    if (!isAdmin) return;
    const docId = item._docId || item.id;
    setBusyItemId(docId);
    try {
      await deleteDoc(doc(db, 'defective_stock', docId));
      showNotice('success', `Removed "${item.productName}" from Defective Bin.`);
    } catch (err) {
      showNotice('error', 'Could not delete record.');
      handleFirestoreError(err, OperationType.DELETE, `defective_stock/${docId}`);
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <div className="space-y-3 select-none">
      {/* Summary Metrics Surface */}
      <div className="rounded-[20px] p-3.5 bg-white/85 backdrop-blur-xl border border-white shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-slate-500">
              Active Defective Value (Quarantined)
            </p>
            <p className="text-[22px] font-black text-slate-950 tabular-nums leading-tight mt-0.5">
              ₹{stats.pendingValue.toLocaleString('en-IN')}
            </p>
          </div>

          {supplierClaimText && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCopySupplierList}
                className="min-h-[38px] px-2.5 rounded-[11px] bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer active:scale-95 transition-all"
                title="Copy pending supplier return list"
              >
                {copiedSupplierList ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedSupplierList ? 'Copied' : 'Copy List'}</span>
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(supplierClaimText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-2.5 rounded-[11px] bg-[#25D366] hover:bg-[#1FB858] text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap active:scale-95 transition-all"
                title="Send pending list to supplier on WhatsApp"
              >
                <Share2 size={13} />
                <span>WhatsApp</span>
              </a>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 border-t border-slate-100 pt-2.5 gap-2">
          <div>
            <p className="text-[10.5px] font-semibold text-slate-500">Pending</p>
            <p className="text-[15px] font-black text-amber-700 tabular-nums mt-0.5">
              {stats.pendingQty}
            </p>
          </div>
          <div className="border-l border-slate-100 pl-2.5">
            <p className="text-[10.5px] font-semibold text-slate-500">With Supplier</p>
            <p className="text-[15px] font-black text-indigo-700 tabular-nums mt-0.5">
              {stats.sentQty}
            </p>
          </div>
          <div className="border-l border-slate-100 pl-2.5">
            <p className="text-[10.5px] font-semibold text-slate-500">Resolved</p>
            <p className="text-[15px] font-black text-emerald-700 tabular-nums mt-0.5">
              {stats.resolvedQty}
            </p>
          </div>
        </div>
      </div>

      {/* Inline Feedback Notice */}
      {notice && (
        <div
          className={`rounded-[14px] px-3 py-2 text-[12px] font-bold flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
              : 'bg-rose-50 text-rose-800 border border-rose-200/80'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle size={15} className="shrink-0 text-rose-600" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Search + Filter Tabs */}
      <div className="space-y-2">
        <div className="h-[44px] bg-white/80 backdrop-blur-xl border border-white rounded-[15px] px-3 flex items-center gap-2 shadow-[0_4px_14px_rgba(15,23,42,0.05)]">
          <Search size={15} className="text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search product, supplier, invoice, fault..."
            className="w-full bg-transparent text-[12.5px] font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 rounded-[14px] bg-white/75 border border-white">
          {(
            [
              { id: 'pending', label: 'Pending' },
              { id: 'sent', label: 'Sent' },
              { id: 'resolved', label: 'Resolved' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterTab(t.id)}
              className={`min-h-[36px] rounded-[10px] text-[11.5px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                filterTab === t.id
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Defective Items List */}
      {visibleItems.length === 0 ? (
        <div className="rounded-[20px] p-8 bg-white/80 border border-white text-center space-y-1.5">
          <p className="text-[13.5px] font-extrabold text-slate-800">
            No defective items in this view
          </p>
          <p className="text-[11.5px] text-slate-500">
            Faulty products returned via Sales Return &amp; Exchange (&ldquo;Defective / Supplier
            Bin&rdquo;) appear here so they stay separate from sellable stock.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => {
            const docId = item._docId || item.id;
            const isBusy = busyItemId === docId;
            const isPending = item.status === 'Pending Supplier Return';
            const isSent = item.status === 'Sent to Supplier';
            const isResolved = !isPending && !isSent;

            const statusColor = isPending
              ? 'text-amber-700'
              : isSent
              ? 'text-indigo-700'
              : item.status === 'Replaced & Restocked'
              ? 'text-emerald-700'
              : 'text-slate-600';

            return (
              <div
                key={docId}
                className="rounded-[18px] p-3.5 bg-white/88 backdrop-blur-xl border border-white shadow-[0_6px_18px_rgba(15,23,42,0.05)] space-y-2.5"
              >
                {/* Header Row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-black text-slate-950 leading-tight truncate">
                      {item.productName}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
                      Qty {item.quantity} · #{item.originalInvoiceNo} ·{' '}
                      {formatShortDate(item.returnDateISO)} · {getBranchDisplayName(item.branch)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[13.5px] font-black text-slate-900 tabular-nums">
                      ₹{(Number(item.totalValue) || 0).toLocaleString('en-IN')}
                    </p>
                    <p className={`text-[10.5px] font-extrabold mt-0.5 ${statusColor}`}>
                      {item.status}
                    </p>
                  </div>
                </div>

                {/* Fault & Customer & Supplier Info */}
                <div className="border-t border-slate-100 pt-2 space-y-1 text-[11.5px]">
                  <p className="font-semibold text-slate-700">
                    Fault: <span className="text-rose-700">{item.defectReason}</span>
                  </p>
                  <p className="text-slate-500">
                    Customer: {item.customerName || 'Walk-in'}
                    {item.customerMobile && item.customerMobile !== 'N/A'
                      ? ` · ${item.customerMobile}`
                      : ''}
                  </p>

                  {/* Supplier Name (Inline Editable) */}
                  {editingSupplierId === docId ? (
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="text"
                        value={supplierDraft}
                        onChange={(e) => setSupplierDraft(e.target.value)}
                        placeholder="Enter supplier / distributor name"
                        maxLength={80}
                        className="flex-1 min-h-[36px] px-2.5 rounded-[10px] bg-slate-50 border border-slate-200 text-[12px] font-semibold text-slate-900 focus:outline-none focus:border-[#E30613]"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSaveSupplierName(item)}
                        className="min-h-[36px] px-3 rounded-[10px] bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSupplierId(null);
                          setSupplierDraft('');
                        }}
                        className="min-h-[36px] px-2 rounded-[10px] bg-slate-100 text-slate-600 text-[11px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-slate-600 truncate">
                        Supplier:{' '}
                        <span className="font-bold text-slate-800">
                          {item.supplierName || 'Not assigned'}
                        </span>
                      </p>
                      {!isResolved && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSupplierId(docId);
                            setSupplierDraft(item.supplierName || '');
                          }}
                          className="text-[11px] font-bold text-[#E30613] hover:underline cursor-pointer shrink-0"
                        >
                          {item.supplierName ? 'Edit' : '+ Set Supplier'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Inline Replacement Restock Picker (when replacing an unlinked product) */}
                {replacingItem?.id === item.id && (
                  <div className="border-t border-emerald-100 pt-2.5 space-y-2">
                    <p className="text-[11.5px] font-bold text-emerald-800">
                      Link replacement unit (+{item.quantity}) to sellable stock:
                    </p>
                    <select
                      value={replaceTargetProductId}
                      onChange={(e) => setReplaceTargetProductId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-[11px] bg-emerald-50/70 border border-emerald-200 text-[12px] font-bold text-slate-900 focus:outline-none"
                    >
                      <option value="">-- Don&apos;t increment any SKU (just mark replaced) --</option>
                      {(products || []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (Stock: {p.stock ?? p.quantity ?? 0})
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleUpdateStatus(
                            item,
                            'Replaced & Restocked',
                            replaceTargetProductId || undefined
                          )
                        }
                        className="flex-1 min-h-[40px] rounded-[11px] bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold cursor-pointer"
                      >
                        Confirm Replacement
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplacingItem(null);
                          setReplaceTargetProductId('');
                        }}
                        className="min-h-[40px] px-3 rounded-[11px] bg-slate-100 text-slate-700 text-[12px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Action Controls */}
                {!isResolved && replacingItem?.id !== item.id && (
                  <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center gap-1.5">
                    {isPending && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateStatus(item, 'Sent to Supplier')}
                        className="min-h-[38px] px-2.5 rounded-[11px] bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11.5px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        <Send size={13} />
                        <span>Sent to Supplier</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        const linkedProd =
                          item.productId &&
                          (products || []).find((p) => String(p.id) === String(item.productId));
                        if (linkedProd) {
                          handleUpdateStatus(item, 'Replaced & Restocked', String(linkedProd.id));
                        } else {
                          setReplacingItem(item);
                          setReplaceTargetProductId('');
                        }
                      }}
                      className="min-h-[38px] px-2.5 rounded-[11px] bg-emerald-600 hover:bg-emerald-700 text-white text-[11.5px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <PackagePlus size={13} />
                      <span>Replaced → +Stock</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleUpdateStatus(item, 'Supplier Credit')}
                      className="min-h-[38px] px-2.5 rounded-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11.5px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <CheckCircle2 size={13} />
                      <span>Credit</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleUpdateStatus(item, 'Scrapped')}
                      className="min-h-[38px] px-2.5 rounded-[11px] bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11.5px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <XCircle size={13} />
                      <span>Scrap</span>
                    </button>
                  </div>
                )}

                {isResolved && (
                  <div className="border-t border-slate-100 pt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      {item.restockedOnReplacement
                        ? `+${item.quantity} unit(s) added back to sellable stock`
                        : item.status}{' '}
                      {item.resolvedByName ? `· by ${item.resolvedByName}` : ''}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteDefective(item)}
                        className="w-8 h-8 rounded-[9px] hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                        aria-label={`Delete ${item.productName}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DefectiveStockBinView;
