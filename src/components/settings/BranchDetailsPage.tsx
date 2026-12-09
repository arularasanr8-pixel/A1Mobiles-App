import React, { useState, useEffect } from 'react';
import { Store, MapPin, Phone, Clock, Lock, Save, Loader2, ShieldAlert } from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { useRealtimeData, BranchInfoItem } from '../../context/RealtimeDataContext';
import { SettingsSubpageShell, normalizeBranchKey } from './SettingsSubpageShell';

interface BranchDetailsPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const BranchDetailsPage: React.FC<BranchDetailsPageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
}) => {
  const isAdmin = currentUser?.role === 'admin';
  const userBranchKey = normalizeBranchKey(currentUser?.branch);
  const { branches: liveBranches, isInitialLoading } = useRealtimeData();

  const [branches, setBranches] = useState<BranchInfoItem[]>(liveBranches);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setBranches(liveBranches);
  }, [liveBranches]);

  const visibleBranches = isAdmin
    ? branches
    : branches.filter((b) => b.id === userBranchKey);

  const updateField = (id: 'main_branch' | 'branch_2', field: keyof BranchInfoItem, value: any) => {
    setBranches((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  };

  const handleSaveBranch = async (branchId: 'main_branch' | 'branch_2') => {
    if (!isAdmin) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const target = branches.find((b) => b.id === branchId);
    if (!target || !target.name.trim() || !target.address.trim()) {
      setErrorMsg('Branch name and address cannot be empty.');
      return;
    }

    setSavingId(branchId);
    try {
      await setDoc(
        doc(db, 'app_config', 'branches'),
        {
          items: branches,
          updatedBy: (currentUser?.staffId || currentUser?.id || 'ADMIN').toUpperCase(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setSuccessMsg(`${target.name} updated in Firebase!`);
      if (setStatusMessage) {
        setStatusMessage('Branch details saved!');
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'app_config/branches');
      } catch {
        setErrorMsg('Failed to save branch settings.');
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <SettingsSubpageShell
      title="Branch Details"
      subtitle={isAdmin ? 'Manage Koliyanur & Valavanur stores' : 'Your assigned branch information'}
      onBack={onBack}
      headerIcon={<Store size={68} strokeWidth={1.5} />}
      loading={isInitialLoading}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      {!isAdmin && (
        <div
          style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
          className="bg-amber-50/90 border border-amber-200 rounded-[20px] p-3 flex items-start gap-2.5 text-left"
        >
          <ShieldAlert size={17} className="text-amber-600 shrink-0 mt-0.5" />
          <div className="text-[11px] font-semibold text-amber-900 leading-snug">
            Branch-level restriction active. You can view your assigned branch only. Admin access is required to view all branches or edit branch settings.
          </div>
        </div>
      )}

      {visibleBranches.map((branch) => (
        <div
          key={branch.id}
          style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
          className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3 text-left"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-rose-100">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#FFE4E9] text-[#E30613] flex items-center justify-center shrink-0">
                <Store size={19} />
              </div>
              <div className="min-w-0">
                <h3 className="text-[14px] font-black text-[#0F172A] truncate">{branch.name}</h3>
                <p className="text-[10px] font-mono font-bold text-slate-400">{branch.code}</p>
              </div>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                branch.active
                  ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {branch.active ? 'Active' : 'Inactive'}
            </span>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Branch Address</label>
              <div className="relative mt-1">
                <MapPin size={14} className="absolute left-3 top-3 text-slate-400" />
                <textarea
                  rows={2}
                  disabled={!isAdmin}
                  value={branch.address}
                  onChange={(e) => updateField(branch.id, 'address', e.target.value)}
                  className="w-full pl-8 pr-3 py-2 bg-white border border-rose-100 rounded-2xl text-[12px] font-semibold text-[#0F172A] disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Contact Phone</label>
                <div className="relative mt-1">
                  <Phone size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    disabled={!isAdmin}
                    value={branch.phone}
                    onChange={(e) => updateField(branch.id, 'phone', e.target.value)}
                    className="w-full pl-8 pr-2.5 py-2 bg-white border border-rose-100 rounded-2xl text-[12px] font-bold text-[#0F172A] disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Store Hours</label>
                <div className="relative mt-1">
                  <Clock size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={branch.timings}
                    onChange={(e) => updateField(branch.id, 'timings', e.target.value)}
                    className="w-full pl-8 pr-2.5 py-2 bg-white border border-rose-100 rounded-2xl text-[11.5px] font-bold text-[#0F172A] disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>
          </div>

          {isAdmin ? (
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-[11.5px] font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={branch.active}
                  onChange={(e) => updateField(branch.id, 'active', e.target.checked)}
                  className="accent-[#E30613] w-4 h-4"
                />
                <span>Branch Operational</span>
              </label>

              <button
                type="button"
                disabled={savingId === branch.id}
                onClick={() => handleSaveBranch(branch.id)}
                className="px-4 py-2 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white text-[12px] font-extrabold rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingId === branch.id ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>Save Branch</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 pt-1">
              <Lock size={12} />
              <span>Read-only branch details</span>
            </div>
          )}
        </div>
      ))}
    </SettingsSubpageShell>
  );
};
