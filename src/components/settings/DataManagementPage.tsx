import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Database,
  Download,
  Upload,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Eye,
  EyeOff,
  RefreshCw,
  FileJson,
  History,
  Check,
  Loader2,
  Sparkles,
  FileCheck2,
  X,
} from 'lucide-react';
import { UserProfile } from '../../context/AuthContext';
import { SettingsSubpageShell } from './SettingsSubpageShell';
import {
  DataCategoryKey,
  ClearDataScope,
  DATA_CATEGORIES,
  CategoryCountBreakdown,
  BackupFilePayload,
  VerifiedBackupRecord,
  AuditLogRecord,
  fetchExactCategoryCounts,
  createVerifiedBackupPayload,
  verifyBackupCoversScope,
  validateAndParseBackupJson,
  restoreDataFromBackupPayload,
  executeAdminClearData,
  fetchDataManagementHistory,
} from '../../services/dataManagementService';

export type DataManagementTab = 'backup' | 'restore' | 'clear';

interface DataManagementPageProps {
  currentUser: UserProfile | null;
  initialTab?: DataManagementTab;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const DataManagementPage: React.FC<DataManagementPageProps> = ({
  currentUser,
  initialTab = 'backup',
  onBack,
  setStatusMessage,
}) => {
  const isAdmin = currentUser?.role === 'admin';
  const adminStaffId = (currentUser?.staffId || currentUser?.id || 'ADM001').toUpperCase();

  // Never allow staff to enter the 'clear' tab even if passed via prop
  const safeInitialTab: DataManagementTab =
    !isAdmin && initialTab === 'clear' ? 'backup' : ((initialTab || 'backup') as DataManagementTab);

  const [activeTab, setActiveTab] = useState<DataManagementTab>(safeInitialTab);

  useEffect(() => {
    if (!isAdmin && activeTab === 'clear') {
      setActiveTab('backup');
    }
  }, [isAdmin, activeTab]);

  // Shared counts & history state
  const [countsData, setCountsData] = useState<CategoryCountBreakdown | null>(null);
  const [loadingCounts, setLoadingCounts] = useState<boolean>(true);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [recentBackups, setRecentBackups] = useState<VerifiedBackupRecord[]>([]);

  // Status banners
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // =========================================================
  // 1. BACKUP TAB STATE
  // =========================================================
  const [backupCategories, setBackupCategories] = useState<DataCategoryKey[]>([
    'sales',
    'service',
    'stock',
    'attendance',
    'customers',
  ]);
  const [isCreatingBackup, setIsCreatingBackup] = useState<boolean>(false);
  const [latestVerifiedBackup, setLatestVerifiedBackup] = useState<VerifiedBackupRecord | null>(
    null
  );

  // =========================================================
  // 2. RESTORE TAB STATE
  // =========================================================
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedBackup, setUploadedBackup] = useState<BackupFilePayload | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [restoreCategories, setRestoreCategories] = useState<DataCategoryKey[]>([]);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);

  // =========================================================
  // 3. CLEAR DATA (DANGER ZONE) STATE — ADMIN ONLY
  // =========================================================
  const [selectedClearScope, setSelectedClearScope] = useState<ClearDataScope>('sales');
  const [selectedBackupIdForClear, setSelectedBackupIdForClear] = useState<string>('');
  const [backupVerificationState, setBackupVerificationState] = useState<{
    verified: boolean;
    reason?: string;
    backup?: VerifiedBackupRecord;
  }>({ verified: false, reason: 'Please create or select a verified backup before deletion.' });

  const [adminPassword, setAdminPassword] = useState<string>('');
  const [showAdminPassword, setShowAdminPassword] = useState<boolean>(false);
  const [allDataCheckboxConfirmed, setAllDataCheckboxConfirmed] = useState<boolean>(false);
  const [allDataConfirmPhrase, setAllDataConfirmPhrase] = useState<string>('');

  // Confirmation modal states
  const [showPrimaryConfirmModal, setShowPrimaryConfirmModal] = useState<boolean>(false);
  const [showSecondAllDataModal, setShowSecondAllDataModal] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [lastClearResult, setLastClearResult] = useState<{
    auditLog: AuditLogRecord;
    deletedRecordCount: number;
    collectionBreakdown: Record<string, number>;
  } | null>(null);

  const loadCountsAndHistory = useCallback(async () => {
    setLoadingCounts(true);
    try {
      const [freshCounts, history] = await Promise.all([
        fetchExactCategoryCounts(selectedClearScope),
        fetchDataManagementHistory(),
      ]);
      setCountsData(freshCounts);
      setAuditLogs(history.auditLogs);
      setRecentBackups(history.recentBackups);

      if (history.recentBackups.length > 0 && !selectedBackupIdForClear) {
        const newest = history.recentBackups[0];
        setSelectedBackupIdForClear(newest.backupId);
        setLatestVerifiedBackup(newest);
      }
    } catch (err: any) {
      console.warn('Error loading Data Management counts:', err);
    } finally {
      setLoadingCounts(false);
    }
  }, [selectedClearScope, selectedBackupIdForClear]);

  useEffect(() => {
    loadCountsAndHistory();
  }, [loadCountsAndHistory]);

  // Verify selected backup whenever scope or backup ID changes
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    const checkBackup = async () => {
      if (!selectedBackupIdForClear) {
        setBackupVerificationState({
          verified: false,
          reason: 'No backup verified yet. Please create a backup before clearing data.',
        });
        return;
      }
      const res = await verifyBackupCoversScope(selectedBackupIdForClear, selectedClearScope);
      if (!cancelled) {
        setBackupVerificationState(res);
      }
    };
    checkBackup();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, selectedBackupIdForClear, selectedClearScope]);

  // Helper to trigger JSON file download in browser & Android APK WebView
  const triggerJsonFileDownload = (payload: BackupFilePayload) => {
    const jsonString = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const datePart = new Date().toISOString().slice(0, 10);
    const fileName = `A1Mobiles-Backup-${datePart}-${payload.backupId}.json`;
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  // Toggle category in Backup tab
  const toggleBackupCategory = (key: DataCategoryKey) => {
    setBackupCategories((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  // Create & Download Verified Backup
  const handleBackupNow = async (categoriesOverride?: DataCategoryKey[]) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const cats = categoriesOverride || backupCategories;
    if (cats.length === 0) {
      setErrorMsg('Please select at least one category to backup.');
      return;
    }

    setIsCreatingBackup(true);
    try {
      const { payload, backupReceipt } = await createVerifiedBackupPayload(currentUser, cats);
      triggerJsonFileDownload(payload);

      setLatestVerifiedBackup(backupReceipt);
      setSelectedBackupIdForClear(backupReceipt.backupId);
      const check = await verifyBackupCoversScope(backupReceipt.backupId, selectedClearScope);
      setBackupVerificationState(check);

      await loadCountsAndHistory();

      const msg = `Backup #${backupReceipt.backupId} (${backupReceipt.totalRecords} records) downloaded & verified in Firebase!`;
      setSuccessMsg(msg);
      if (setStatusMessage) {
        setStatusMessage('Backup completed & verified!');
        setTimeout(() => setStatusMessage(null), 3000);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create data backup.');
    } finally {
      setIsCreatingBackup(false);
    }
  };

  // Handle Backup JSON file selection for Restore
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    try {
      const text = await file.text();
      const validation = await validateAndParseBackupJson(text);
      if (!validation.valid || !validation.payload) {
        setUploadedBackup(null);
        setErrorMsg(validation.error || 'Invalid backup file.');
        return;
      }
      setUploadedBackup(validation.payload);
      setRestoreCategories(
        validation.payload.categories || ['sales', 'service', 'stock', 'attendance', 'customers']
      );
      setSuccessMsg(
        `Verified backup file "${file.name}" (${validation.payload.totalRecords} records ready to restore).`
      );
    } catch (err: any) {
      setUploadedBackup(null);
      setErrorMsg(err?.message || 'Could not read backup file.');
    }
  };

  const toggleRestoreCategory = (key: DataCategoryKey) => {
    setRestoreCategories((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleRestoreConfirmed = async () => {
    if (!uploadedBackup) {
      setErrorMsg('Please select a valid backup JSON file first.');
      return;
    }
    if (restoreCategories.length === 0) {
      setErrorMsg('Please select at least one category to restore.');
      return;
    }
    if (!isAdmin) {
      setErrorMsg('Only Administrators are authorized to restore database records.');
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsRestoring(true);
    try {
      const res = await restoreDataFromBackupPayload(
        currentUser,
        uploadedBackup,
        restoreCategories
      );
      await loadCountsAndHistory();
      const msg = `Successfully restored ${res.restoredCount} records across ${restoreCategories
        .map((c) => c.toUpperCase())
        .join(', ')}!`;
      setSuccessMsg(msg);
      if (setStatusMessage) {
        setStatusMessage(`Restored ${res.restoredCount} records!`);
        setTimeout(() => setStatusMessage(null), 3500);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to restore data from backup.');
    } finally {
      setIsRestoring(false);
    }
  };

  // Exact count for the currently selected Clear Data scope
  const exactRecordsToDelete = (() => {
    if (!countsData) return 0;
    if (selectedClearScope === 'all') {
      return (Object.values(countsData.byCategory) as number[]).reduce((a, b) => a + b, 0);
    }
    return countsData.byCategory[selectedClearScope] || 0;
  })();

  const selectedScopeLabel =
    selectedClearScope === 'all'
      ? 'All Data (Sales, Service, Stock, Attendance & Customers)'
      : DATA_CATEGORIES.find((c) => c.key === selectedClearScope)?.label || selectedClearScope;

  // Validate pre-conditions before opening confirmation modal
  const handleInitiateClearData = () => {
    if (!isAdmin) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!backupVerificationState.verified) {
      setErrorMsg(
        backupVerificationState.reason ||
          'Please create and verify a backup before clearing data.'
      );
      return;
    }

    if (!adminPassword.trim()) {
      setErrorMsg('Please enter your fresh Admin password to authorize deletion.');
      return;
    }

    if (selectedClearScope === 'all') {
      if (!allDataCheckboxConfirmed) {
        setErrorMsg(
          'Please check the confirmation box acknowledging permanent deletion of All Data.'
        );
        return;
      }
      if (allDataConfirmPhrase.trim().toUpperCase() !== 'CLEAR ALL DATA') {
        setErrorMsg('Please type "CLEAR ALL DATA" in the confirmation field to proceed.');
        return;
      }
    }

    setShowPrimaryConfirmModal(true);
  };

  // Step 1 Confirm -> Either execute (single category) or open Step 2 modal (All Data)
  const handlePrimaryConfirmProceed = async () => {
    if (!isAdmin) return;
    if (selectedClearScope === 'all') {
      setShowPrimaryConfirmModal(false);
      setShowSecondAllDataModal(true);
      return;
    }
    await runClearDataExecution();
  };

  // Final execution after all confirmations pass
  const runClearDataExecution = async () => {
    if (!isAdmin) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsDeleting(true);

    try {
      const result = await executeAdminClearData({
        currentUser,
        scope: selectedClearScope,
        adminPassword,
        verifiedBackupId: selectedBackupIdForClear,
        secondConfirmationConfirmed:
          selectedClearScope === 'all' ? allDataCheckboxConfirmed : true,
        secondConfirmationText: selectedClearScope === 'all' ? allDataConfirmPhrase : undefined,
      });

      setShowPrimaryConfirmModal(false);
      setShowSecondAllDataModal(false);
      setAdminPassword('');
      setAllDataCheckboxConfirmed(false);
      setAllDataConfirmPhrase('');
      setLastClearResult(result);

      await loadCountsAndHistory();

      const msg = `Cleared ${result.deletedRecordCount} record(s) from ${selectedScopeLabel}. Audit Log #${result.auditLog.id} recorded.`;
      setSuccessMsg(msg);
      if (setStatusMessage) {
        setStatusMessage(`Cleared ${result.deletedRecordCount} records (${selectedScopeLabel})`);
        setTimeout(() => setStatusMessage(null), 4000);
      }
    } catch (err: any) {
      setShowPrimaryConfirmModal(false);
      setShowSecondAllDataModal(false);
      setErrorMsg(err?.message || 'Clear Data failed. No unauthorized changes were made.');
    } finally {
      setIsDeleting(false);
    }
  };

  const formatTimestamp = (iso?: string) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <SettingsSubpageShell
      title="Data Management"
      subtitle={
        isAdmin
          ? 'Backup, restore & protected admin data controls'
          : 'Cloud data backup & restore tools'
      }
      onBack={onBack}
      headerIcon={<Database size={68} strokeWidth={1.5} />}
      errorMessage={errorMsg}
      successMessage={successMsg}
      rightAction={
        <button
          type="button"
          onClick={loadCountsAndHistory}
          disabled={loadingCounts}
          className="px-2.5 py-1.5 rounded-full bg-white/95 text-[#E30613] text-[10.5px] font-black shadow-sm flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
          title="Refresh Live Counts"
        >
          <RefreshCw size={12} className={loadingCounts ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      }
    >
      {/* ========================================================= */}
      {/* TOP NAVIGATION TABS (Clear Data completely hidden for Staff) */}
      {/* ========================================================= */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[22px] p-1.5 shadow-[0_6px_20px_rgba(244,114,182,0.10)] grid gap-1.5"
        id="data-management-tabs"
      >
        <div className={`grid ${isAdmin ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5`}>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setSuccessMsg(null);
              setActiveTab('backup');
            }}
            className={`py-2.5 px-2 rounded-[16px] text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'backup'
                ? 'bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white shadow-sm'
                : 'text-slate-700 hover:bg-rose-50/60'
            }`}
          >
            <Download size={14} strokeWidth={2.4} />
            <span>Backup Data</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setSuccessMsg(null);
              setActiveTab('restore');
            }}
            className={`py-2.5 px-2 rounded-[16px] text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'restore'
                ? 'bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white shadow-sm'
                : 'text-slate-700 hover:bg-rose-50/60'
            }`}
          >
            <Upload size={14} strokeWidth={2.4} />
            <span>Restore Data</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setSuccessMsg(null);
                setActiveTab('clear');
              }}
              className={`py-2.5 px-2 rounded-[16px] text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'clear'
                  ? 'bg-gradient-to-r from-[#B91C1C] to-[#7F1D1D] text-white shadow-sm'
                  : 'text-[#B91C1C] bg-rose-50/70 hover:bg-rose-100/70'
              }`}
            >
              <Trash2 size={14} strokeWidth={2.4} />
              <span>Clear Data</span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: BACKUP DATA                                        */}
      {/* ========================================================= */}
      {activeTab === 'backup' && (
        <div className="space-y-3 text-left">
          {/* Live Category Counts & Selection */}
          <div
            style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
            className="bg-white/90 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Download size={16} strokeWidth={2.4} />
                </div>
                <div>
                  <h3 className="text-[13.5px] font-black text-[#0F172A] leading-tight">
                    1. Backup Data
                  </h3>
                  <p className="text-[10.5px] font-medium text-slate-500">
                    Export live Firestore collections to a verified JSON backup file
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setBackupCategories(
                    backupCategories.length === DATA_CATEGORIES.length
                      ? []
                      : DATA_CATEGORIES.map((c) => c.key)
                  )
                }
                className="text-[10.5px] font-extrabold text-[#E30613] hover:underline cursor-pointer"
              >
                {backupCategories.length === DATA_CATEGORIES.length
                  ? 'Deselect All'
                  : 'Select All'}
              </button>
            </div>

            <div className="space-y-2">
              {DATA_CATEGORIES.map((cat) => {
                const isSelected = backupCategories.includes(cat.key);
                const count = countsData?.byCategory[cat.key] ?? 0;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => toggleBackupCategory(cat.key)}
                    className={`w-full p-3 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-rose-50/50 border-[#E30613]/40 shadow-2xs'
                        : 'bg-white/70 border-slate-200/80 opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                          isSelected
                            ? 'bg-[#E30613] border-[#E30613] text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {isSelected && <Check size={12} strokeWidth={3} />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-extrabold text-[#0F172A]">
                          {cat.label}
                        </div>
                        <div className="text-[10px] font-medium text-slate-500 truncate">
                          {cat.shortDesc}
                        </div>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-full bg-white border border-rose-100 text-[11px] font-black text-[#0F172A] shrink-0">
                      {loadingCounts ? '...' : `${count} records`}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-1">
              <button
                type="button"
                disabled={isCreatingBackup || backupCategories.length === 0}
                onClick={() => handleBackupNow()}
                className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 active:scale-[0.99] transition-all"
              >
                {isCreatingBackup ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Download size={16} strokeWidth={2.4} />
                )}
                <span>
                  {isCreatingBackup
                    ? 'Generating & Verifying Backup...'
                    : 'Download Verified Backup (.JSON)'}
                </span>
              </button>
            </div>
          </div>

          {/* Recent Verified Backups List */}
          {recentBackups.length > 0 && (
            <div
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.08)] space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <FileCheck2 size={15} className="text-emerald-600" />
                  <h4 className="text-[12.5px] font-extrabold text-[#0F172A]">
                    Recent Verified Cloud Backups
                  </h4>
                </div>
                <span className="text-[10px] font-bold text-slate-400">
                  {recentBackups.length} saved
                </span>
              </div>

              <div className="space-y-2 max-h-[210px] overflow-y-auto pr-0.5">
                {recentBackups.slice(0, 5).map((bkp, idx) => (
                  <div
                    key={`${bkp.backupId || bkp.id}-${idx}`}
                    className="p-2.5 rounded-xl bg-emerald-50/40 border border-emerald-100 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-[#0F172A] flex items-center gap-1.5">
                        <span className="font-mono text-[10.5px] text-emerald-700">
                          #{bkp.backupId}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase">
                          Verified
                        </span>
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                        By {bkp.adminId} • {formatTimestamp(bkp.timestamp)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black text-[#0F172A]">{bkp.totalRecords} records</div>
                      <div className="text-[9.5px] font-bold text-slate-400 uppercase">
                        {Array.isArray(bkp.categories) && bkp.categories.length === 5
                          ? 'All 5 Categories'
                          : (bkp.categories || []).join(', ')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: RESTORE DATA                                       */}
      {/* ========================================================= */}
      {activeTab === 'restore' && (
        <div className="space-y-3 text-left">
          <div
            style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
            className="bg-white/90 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3.5"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Upload size={18} strokeWidth={2.4} />
              </div>
              <div>
                <h3 className="text-[13.5px] font-black text-[#0F172A] leading-tight">
                  2. Restore Data
                </h3>
                <p className="text-[10.5px] font-medium text-slate-500">
                  Import a verified A1 MOBILES backup (.JSON) safely without overwriting accounts
                </p>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelect}
              className="hidden"
            />

            <div className="p-4 rounded-2xl border-2 border-dashed border-rose-200 bg-rose-50/30 text-center space-y-2">
              <FileJson size={28} className="mx-auto text-[#E30613]" />
              <div className="text-[12px] font-extrabold text-[#0F172A]">
                {uploadedFileName ? uploadedFileName : 'Select Backup JSON File'}
              </div>
              <p className="text-[10.5px] font-medium text-slate-500">
                Supports A1_MOBILES_ERP_BACKUP_V1 files exported from Data Management
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-white hover:bg-rose-50 text-[#E30613] border border-rose-200 text-[11.5px] font-extrabold shadow-2xs cursor-pointer"
              >
                Choose .JSON Backup File
              </button>
            </div>

            {uploadedBackup && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div>
                    <div className="text-[10px] font-black uppercase text-slate-400">
                      Backup Receipt ID
                    </div>
                    <div className="text-[12.5px] font-black text-[#0F172A] font-mono">
                      #{uploadedBackup.backupId}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-black uppercase text-slate-400">
                      Created At
                    </div>
                    <div className="text-[11px] font-bold text-slate-700">
                      {formatTimestamp(uploadedBackup.createdAt)}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-slate-700">
                    Select Categories to Restore:
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {DATA_CATEGORIES.map((cat) => {
                      const countInFile = uploadedBackup.recordCounts?.[cat.key] ?? 0;
                      const isAvailable = (uploadedBackup.categories || []).includes(cat.key);
                      const isChecked = restoreCategories.includes(cat.key);

                      return (
                        <button
                          key={cat.key}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => toggleRestoreCategory(cat.key)}
                          className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition-all ${
                            !isAvailable
                              ? 'bg-slate-100 border-slate-200 opacity-45 cursor-not-allowed'
                              : isChecked
                                ? 'bg-white border-[#E30613] shadow-2xs cursor-pointer'
                                : 'bg-white/60 border-slate-200 cursor-pointer'
                          }`}
                        >
                          <span className="text-[11.5px] font-extrabold text-[#0F172A]">
                            {cat.label}
                          </span>
                          <span className="text-[10.5px] font-black text-[#E30613]">
                            {countInFile}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {!isAdmin ? (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 flex items-center gap-2">
                    <ShieldAlert size={15} className="shrink-0 text-amber-600" />
                    <span>Only Admin accounts can write restored records to Firestore.</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isRestoring || restoreCategories.length === 0}
                    onClick={handleRestoreConfirmed}
                    className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
                  >
                    {isRestoring ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Upload size={16} strokeWidth={2.4} />
                    )}
                    <span>
                      {isRestoring
                        ? 'Restoring Records to Firebase...'
                        : 'Restore Selected Categories Now'}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: CLEAR DATA (DANGER ZONE) — STRICTLY ADMIN ONLY     */}
      {/* ========================================================= */}
      {isAdmin && activeTab === 'clear' && (
        <div className="space-y-3.5 text-left" id="admin-clear-data-danger-zone">
          {/* Danger Zone Safety Guarantee Banner */}
          <div className="bg-gradient-to-br from-[#FFF1F2] to-[#FFE4E6] border border-[#FECDD3] rounded-[24px] p-4 shadow-[0_8px_24px_rgba(225,29,72,0.12)] space-y-2">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E30613] text-white flex items-center justify-center shrink-0 shadow-xs">
                <ShieldAlert size={19} strokeWidth={2.4} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-black text-[#991B1B] leading-tight">
                    3. Clear Data (Danger Zone)
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-[#E30613] text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                    Admin Only
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[#7F1D1D] mt-1 leading-snug">
                  Permanently deletes records from the selected category only. Protected accounts
                  (Firebase Auth users, Admin &amp; Staff profiles, Branch settings, Shop details,
                  Targets, and Security Rules) are strictly isolated and never deleted.
                </p>
              </div>
            </div>
          </div>

          {/* Last Clear Operation Result Summary (if executed in this session) */}
          {lastClearResult && (
            <div className="bg-emerald-50/95 border border-emerald-200 rounded-[22px] p-3.5 shadow-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-black text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-emerald-600" />
                  <span>Deletion Completed &amp; Audited</span>
                </span>
                <span className="text-[10px] font-mono font-bold text-emerald-700">
                  #{lastClearResult.auditLog.id}
                </span>
              </div>
              <div className="text-[11px] font-bold text-emerald-900">
                Category: {lastClearResult.auditLog.categoryLabel} • Deleted:{' '}
                {lastClearResult.deletedRecordCount} records
              </div>
              <div className="text-[10px] font-semibold text-emerald-700">
                Admin ID: {lastClearResult.auditLog.adminId} •{' '}
                {formatTimestamp(lastClearResult.auditLog.timestamp)}
              </div>
            </div>
          )}

          {/* STEP 1: Select Category & Inspect Exact Record Count */}
          <div
            style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
            className="bg-white/92 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#E30613]">
                  Step 1 of 3
                </span>
                <h4 className="text-[13.5px] font-black text-[#0F172A]">
                  Select Category to Clear
                </h4>
              </div>
              <span className="text-[10.5px] font-bold text-slate-400">
                Exact Live Record Count
              </span>
            </div>

            <div className="space-y-2">
              {DATA_CATEGORIES.map((cat) => {
                const count = countsData?.byCategory[cat.key] ?? 0;
                const isSelected = selectedClearScope === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      setSelectedClearScope(cat.key);
                      setErrorMsg(null);
                    }}
                    className={`w-full p-3 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-rose-50/90 border-[#E30613] ring-2 ring-[#E30613]/15'
                        : 'bg-white border-slate-200/90 hover:border-rose-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          isSelected ? 'border-[#E30613] bg-[#E30613]' : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-black text-[#0F172A]">{cat.label}</div>
                        <div className="text-[10px] font-medium text-slate-500 truncate">
                          {cat.shortDesc}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-black shrink-0 ${
                        isSelected
                          ? 'bg-[#E30613] text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {loadingCounts ? '...' : `${count} records`}
                    </span>
                  </button>
                );
              })}

              {/* All Data Option */}
              {(() => {
                const allTotal = countsData
                  ? (Object.values(countsData.byCategory) as number[]).reduce((a, b) => a + b, 0)
                  : 0;
                const isAllSelected = selectedClearScope === 'all';
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClearScope('all');
                      setErrorMsg(null);
                    }}
                    className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      isAllSelected
                        ? 'bg-gradient-to-r from-rose-100/90 to-red-50 border-[#B91C1C] ring-2 ring-[#B91C1C]/25'
                        : 'bg-rose-50/40 border-rose-200 hover:border-[#B91C1C]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          isAllSelected
                            ? 'border-[#B91C1C] bg-[#B91C1C]'
                            : 'border-rose-400 bg-white'
                        }`}
                      >
                        {isAllSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-black text-[#991B1B] flex items-center gap-1.5">
                          <span>All Data</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#B91C1C] text-white font-black uppercase">
                            2x Confirm
                          </span>
                        </div>
                        <div className="text-[10px] font-semibold text-[#7F1D1D]">
                          Sales + Service + Stock + Attendance + Customers (Excludes Accounts &amp;
                          Settings)
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-black shrink-0 ${
                        isAllSelected
                          ? 'bg-[#B91C1C] text-white'
                          : 'bg-rose-100 text-[#991B1B]'
                      }`}
                    >
                      {loadingCounts ? '...' : `${allTotal} records`}
                    </span>
                  </button>
                );
              })()}
            </div>

            {/* Exact Preview Summary Box */}
            <div className="p-3 rounded-2xl bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                  Target Selection Preview
                </div>
                <div className="text-[12.5px] font-extrabold mt-0.5">{selectedScopeLabel}</div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[18px] font-black text-rose-400 leading-none">
                  {loadingCounts ? '...' : exactRecordsToDelete}
                </div>
                <div className="text-[9.5px] font-bold text-slate-300 mt-0.5">
                  Exact Records to Delete
                </div>
              </div>
            </div>
          </div>

          {/* STEP 2: Recommend & Verify Successful Backup Before Deletion */}
          <div
            style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
            className="bg-white/92 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#E30613]">
                  Step 2 of 3 • Safety Pre-Check
                </span>
                <h4 className="text-[13.5px] font-black text-[#0F172A]">
                  Backup Recommendation &amp; Verification
                </h4>
              </div>
              {backupVerificationState.verified ? (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black flex items-center gap-1">
                  <CheckCircle2 size={12} />
                  <span>Verified</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black flex items-center gap-1">
                  <AlertTriangle size={12} />
                  <span>Required</span>
                </span>
              )}
            </div>

            <p className="text-[11px] font-medium text-slate-600 leading-snug">
              Before deleting any records, a verified backup covering{' '}
              <strong className="text-[#0F172A]">{selectedScopeLabel}</strong> must be confirmed in
              Firestore.
            </p>

            {backupVerificationState.verified && backupVerificationState.backup ? (
              <div className="p-3 rounded-2xl bg-emerald-50/90 border border-emerald-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11.5px] font-black text-emerald-900 flex items-center gap-1.5">
                    <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
                    <span className="truncate">
                      Backup #{backupVerificationState.backup.backupId} Verified
                    </span>
                  </div>
                  <div className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                    {backupVerificationState.backup.totalRecords} records •{' '}
                    {formatTimestamp(backupVerificationState.backup.timestamp)}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isCreatingBackup}
                  onClick={() =>
                    handleBackupNow(
                      selectedClearScope === 'all'
                        ? ['sales', 'service', 'stock', 'attendance', 'customers']
                        : [selectedClearScope]
                    )
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold shrink-0 cursor-pointer"
                >
                  Fresh Backup
                </button>
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                <div className="flex items-start gap-2 text-[11px] font-bold text-amber-900">
                  <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    {backupVerificationState.reason ||
                      'Please create and verify a backup before proceeding with Clear Data.'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isCreatingBackup}
                  onClick={() =>
                    handleBackupNow(
                      selectedClearScope === 'all'
                        ? ['sales', 'service', 'stock', 'attendance', 'customers']
                        : [selectedClearScope]
                    )
                  }
                  className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {isCreatingBackup ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Download size={14} />
                  )}
                  <span>
                    {isCreatingBackup
                      ? 'Backing Up & Verifying...'
                      : `Backup & Verify ${
                          selectedClearScope === 'all' ? 'All Data' : selectedScopeLabel
                        } Now`}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* STEP 3: Admin Password Verification & Second Confirmation for All Data */}
          <div
            style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
            className="bg-white/92 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3.5"
          >
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-[#E30613]">
                Step 3 of 3 • Security Authorization
              </span>
              <h4 className="text-[13.5px] font-black text-[#0F172A]">
                Admin Password Verification ({adminStaffId})
              </h4>
              <p className="text-[10.5px] font-medium text-slate-500 mt-0.5">
                Re-enter your current Admin password to verify session authenticity with Firebase
                Authentication.
              </p>
            </div>

            <div>
              <label className="text-[10.5px] font-black uppercase text-slate-600 pl-1">
                Admin Password
              </label>
              <div className="relative mt-1">
                <Lock
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type={showAdminPassword ? 'text' : 'password'}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter Admin password to authorize"
                  autoComplete="current-password"
                  className="w-full pl-9 pr-10 py-2.5 bg-white border border-rose-200 rounded-2xl text-[13px] font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#E30613]/25 focus:border-[#E30613]"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPassword(!showAdminPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#E30613] cursor-pointer"
                >
                  {showAdminPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Extra Second Confirmation Gate when "All Data" is selected */}
            {selectedClearScope === 'all' && (
              <div className="p-3.5 rounded-2xl bg-rose-50/90 border border-rose-200 space-y-3">
                <div className="flex items-center gap-1.5 text-[11.5px] font-black text-[#991B1B]">
                  <ShieldAlert size={15} className="text-[#E30613]" />
                  <span>Second Confirmation Required for All Data</span>
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allDataCheckboxConfirmed}
                    onChange={(e) => setAllDataCheckboxConfirmed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-[#E30613]"
                  />
                  <span className="text-[11px] font-bold text-slate-700 leading-snug">
                    I understand this will permanently delete{' '}
                    <strong className="text-[#E30613]">{exactRecordsToDelete} records</strong> across
                    Sales, Service, Stock, Attendance, and Customers.
                  </span>
                </label>

                <div>
                  <label className="text-[10px] font-black uppercase text-[#991B1B] block mb-1">
                    Type <span className="font-mono underline">CLEAR ALL DATA</span> to unlock:
                  </label>
                  <input
                    type="text"
                    value={allDataConfirmPhrase}
                    onChange={(e) => setAllDataConfirmPhrase(e.target.value)}
                    placeholder="CLEAR ALL DATA"
                    className="w-full px-3 py-2 bg-white border border-rose-300 rounded-xl text-[12px] font-mono font-black uppercase text-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#E30613]/30"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={isDeleting || !backupVerificationState.verified || !adminPassword.trim()}
              onClick={handleInitiateClearData}
              className="w-full py-3.5 bg-gradient-to-r from-[#E30613] to-[#991B1B] hover:opacity-95 active:scale-[0.99] text-white font-black text-[13px] rounded-2xl shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all"
            >
              {isDeleting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Trash2 size={16} strokeWidth={2.5} />
              )}
              <span>
                {isDeleting
                  ? 'Verifying & Clearing Records...'
                  : `Clear ${selectedScopeLabel} (${exactRecordsToDelete} Records)`}
              </span>
            </button>
          </div>

          {/* ========================================================= */}
          {/* ADMIN AUDIT LOG HISTORY CARD                              */}
          {/* ========================================================= */}
          <div
            style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
            className="bg-white/90 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.08)] space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <History size={15} className="text-[#E30613]" />
                <h4 className="text-[12.5px] font-extrabold text-[#0F172A]">
                  Data Management Audit Logs
                </h4>
              </div>
              <span className="text-[10px] font-bold text-slate-400">
                Immutable Security Trail
              </span>
            </div>

            {auditLogs.length === 0 ? (
              <div className="py-5 text-center text-[11px] font-bold text-slate-400 bg-slate-50/70 rounded-2xl border border-slate-100">
                No data deletion or restore operations recorded yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-[240px] overflow-y-auto pr-0.5">
                {auditLogs.map((log, idx) => (
                  <div
                    key={`${log.id || 'audit'}-${idx}`}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                            log.action === 'CLEAR_DATA'
                              ? 'bg-rose-100 text-[#B91C1C]'
                              : log.action === 'RESTORE_DATA'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {log.action.replace('_', ' ')}
                        </span>
                        <span className="font-black text-[#0F172A]">
                          {log.categoryLabel || log.selectedCategory}
                        </span>
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                        Admin: <strong className="text-slate-700">{log.adminId}</strong> •{' '}
                        {formatTimestamp(log.timestamp)}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {log.action === 'CLEAR_DATA' ? (
                        <span className="font-black text-[#E30613]">
                          -{log.deletedRecordCount} records
                        </span>
                      ) : log.action === 'RESTORE_DATA' ? (
                        <span className="font-black text-blue-700">
                          +{log.restoredRecordCount || 0} records
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] font-bold text-emerald-700">
                          {log.backupVerifiedId || 'Verified'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: PRIMARY CLEAR DATA CONFIRMATION                  */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isAdmin && showPrimaryConfirmModal && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="w-full max-w-sm bg-white border border-rose-100 rounded-[28px] p-5 shadow-2xl space-y-4 text-left"
            >
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 text-[#E30613] flex items-center justify-center">
                  <AlertTriangle size={22} strokeWidth={2.5} />
                </div>
                <button
                  type="button"
                  onClick={() => setShowPrimaryConfirmModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <div>
                <h3 className="text-[16px] font-black text-[#0F172A]">
                  Confirm {selectedScopeLabel} Deletion
                </h3>
                <p className="text-[11.5px] font-medium text-slate-600 mt-1 leading-relaxed">
                  You are about to permanently delete{' '}
                  <strong className="text-[#E30613] font-black">
                    {exactRecordsToDelete} record(s)
                  </strong>{' '}
                  from <strong className="text-[#0F172A]">{selectedScopeLabel}</strong>.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-500">Authorized Admin:</span>
                  <span className="font-black text-[#0F172A]">{adminStaffId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-500">Selected Category:</span>
                  <span className="font-black text-[#E30613]">{selectedScopeLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-500">Records to Delete:</span>
                  <span className="font-black text-[#0F172A]">{exactRecordsToDelete}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-500">Verified Backup:</span>
                  <span className="font-mono font-bold text-emerald-700">
                    #{selectedBackupIdForClear}
                  </span>
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setShowPrimaryConfirmModal(false)}
                  className="flex-1 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-extrabold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handlePrimaryConfirmProceed}
                  className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-[#E30613] to-[#991B1B] text-white text-[12px] font-extrabold shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isDeleting ? <Loader2 size={14} className="animate-spin" /> : null}
                  <span>
                    {selectedClearScope === 'all' ? 'Proceed to Final Check' : 'Confirm & Delete'}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* MODAL 2: SECOND CONFIRMATION FOR ALL DATA                 */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isAdmin && showSecondAllDataModal && (
          <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-sm bg-white border-2 border-[#B91C1C] rounded-[28px] p-5 shadow-2xl space-y-4 text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#B91C1C] text-white flex items-center justify-center shrink-0">
                  <ShieldAlert size={24} strokeWidth={2.5} />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#B91C1C]">
                    Final Confirmation (2 of 2)
                  </span>
                  <h3 className="text-[16px] font-black text-[#0F172A] leading-tight">
                    Clear All Business Data?
                  </h3>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-[11.5px] font-bold text-[#7F1D1D] space-y-1">
                <p>
                  This is your second and final confirmation. Clicking below will permanently delete{' '}
                  <strong>{exactRecordsToDelete} records</strong> across Sales, Service, Stock,
                  Attendance, and Customers.
                </p>
                <p className="text-[10.5px] text-emerald-800 pt-1">
                  ✓ Admin &amp; Staff accounts, Firebase Auth users, Branch settings, and Security
                  Rules will remain untouched.
                </p>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setShowSecondAllDataModal(false)}
                  className="flex-1 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[12px] font-extrabold cursor-pointer"
                >
                  Abort
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={runClearDataExecution}
                  className="flex-1 py-2.5 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[12px] font-black shadow-lg flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  <span>{isDeleting ? 'Deleting...' : 'Yes, Clear All Data'}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </SettingsSubpageShell>
  );
};
