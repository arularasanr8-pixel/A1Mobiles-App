import React, { useMemo, useState } from 'react';
import {
  Cloud,
  CloudUpload,
  RefreshCw,
  Database,
  Download,
} from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import {
  useRealtimeData,
  normalizeCanonicalBranch,
} from '../../context/RealtimeDataContext';
import { SyncStatusBadge } from '../SyncStatusBadge';
import { SettingsSubpageShell, formatBranchLabel } from './SettingsSubpageShell';

interface SyncBackupPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const SyncBackupPage: React.FC<SyncBackupPageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
}) => {
  const isAdmin = currentUser?.role === 'admin';
  const staffId = (currentUser?.staffId || currentUser?.id || 'USER').toUpperCase();
  const userBranchKey = normalizeCanonicalBranch(currentUser?.branch);

  const {
    rawTransactions,
    rawServiceJobs,
    products,
    customers,
    backupLatest,
    syncStatus,
    lastSyncedAt,
    pendingWritesCount,
    syncError,
    isInitialLoading,
    verifyServerConnection,
  } = useRealtimeData();

  const [isSyncing, setIsSyncing] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const counts = useMemo(() => {
    const scopeFilter = (item: any) =>
      isAdmin || normalizeCanonicalBranch(item.branch) === userBranchKey;

    return {
      transactions: rawTransactions.filter(scopeFilter).length,
      serviceJobs: rawServiceJobs.filter(scopeFilter).length,
      products: products.filter(scopeFilter).length,
      customers: customers.filter(scopeFilter).length,
    };
  }, [rawTransactions, rawServiceJobs, products, customers, isAdmin, userBranchKey]);

  const lastBackupTime = useMemo(() => {
    if (backupLatest?.timestamp) {
      const dt = new Date(backupLatest.timestamp);
      if (!isNaN(dt.getTime())) {
        return dt.toLocaleString([], {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
    if (lastSyncedAt) {
      return lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return 'Listening live...';
  }, [backupLatest, lastSyncedAt]);

  const handleSyncNow = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSyncing(true);
    try {
      const ok = await verifyServerConnection();
      if (ok) {
        setSuccessMsg('Firebase real-time stream verified & synchronized with cloud server!');
        if (setStatusMessage) {
          setStatusMessage('Cloud sync complete!');
          setTimeout(() => setStatusMessage(null), 2500);
        }
      } else {
        setErrorMsg('Cloud server unreachable. Offline persistence cache active.');
      }
    } catch {
      setErrorMsg('Sync verification failed. Using local offline cache.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCreateSnapshot = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBackingUp(true);
    try {
      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, 'app_config', 'backup_latest'),
        {
          timestamp: nowIso,
          initiatedBy: staffId,
          initiatorName: currentUser?.name || 'User',
          branch: currentUser?.branch || 'all',
          recordCounts: counts,
          status: 'Completed',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setSuccessMsg('Cloud backup snapshot recorded in Firebase!');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'app_config/backup_latest');
      } catch {
        setErrorMsg('Could not create cloud snapshot.');
      }
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleDownloadJsonSummary = async () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        exportedBy: `${currentUser?.name || ''} (${staffId})`,
        branchScope: isAdmin ? 'All Branches' : formatBranchLabel(currentUser?.branch),
        syncStatus,
        pendingWritesCount,
        recordCounts: counts,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `A1Mobiles-BackupSummary-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setSuccessMsg('Backup summary JSON downloaded!');
    } catch {
      setErrorMsg('Failed to export JSON summary.');
    }
  };

  return (
    <SettingsSubpageShell
      title="Sync & Backup"
      subtitle="Cloud synchronization & data snapshots"
      onBack={onBack}
      headerIcon={<Cloud size={68} strokeWidth={1.5} />}
      loading={isInitialLoading}
      errorMessage={errorMsg || (syncStatus === 'error' ? syncError : null)}
      successMessage={successMsg}
    >
      {/* Live Cloud Sync Status Card */}
      <SyncStatusBadge variant="detailed" />

      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/90 border border-white rounded-[20px] px-4 py-3 shadow-[0_8px_24px_rgba(244,114,182,0.08)] flex items-center justify-between text-left"
      >
        <span className="text-[11.5px] font-bold text-slate-600">Last Cloud Snapshot</span>
        <span className="text-[11.5px] font-black text-[#0F172A]">{lastBackupTime}</span>
      </div>

      {/* Live Collection Counts */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3 text-left"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database size={16} className="text-[#E30613]" />
            <h3 className="text-[13px] font-extrabold text-[#B91C1C]">Live Synced Collections</h3>
          </div>
          <span className="text-[10px] font-bold text-slate-400">
            {isAdmin ? 'Both Branches' : formatBranchLabel(currentUser?.branch)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {[
            { label: 'Sales & Txns', value: counts.transactions },
            { label: 'Service Jobs', value: counts.serviceJobs },
            { label: 'Stock Products', value: counts.products },
            { label: 'Customers', value: counts.customers },
          ].map((stat) => (
            <div
              key={stat.label}
              className="p-3 rounded-2xl bg-rose-50/40 border border-rose-100 text-center"
            >
              <div className="text-[20px] font-black text-[#0F172A] leading-none">{stat.value}</div>
              <div className="text-[10.5px] font-bold text-slate-500 mt-1">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="space-y-2.5">
        <button
          type="button"
          disabled={isSyncing}
          onClick={handleSyncNow}
          className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} />
          <span>{isSyncing ? 'Verifying Cloud Sync...' : 'Verify Live Sync with Firebase'}</span>
        </button>

        <button
          type="button"
          disabled={isBackingUp}
          onClick={handleCreateSnapshot}
          className="w-full py-3 bg-white hover:bg-rose-50 text-[#E30613] border border-rose-200 font-extrabold text-[13px] rounded-2xl shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <CloudUpload size={16} />
          <span>{isBackingUp ? 'Creating Snapshot...' : 'Create Cloud Backup Snapshot'}</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadJsonSummary}
          className="w-full py-2.5 bg-white/75 hover:bg-white text-slate-700 border border-white font-bold text-[12px] rounded-2xl flex items-center justify-center gap-2 cursor-pointer"
        >
          <Download size={15} />
          <span>Export Backup Summary (.JSON)</span>
        </button>
      </div>
    </SettingsSubpageShell>
  );
};
