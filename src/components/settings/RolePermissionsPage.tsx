import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, Check, Save, Loader2, ShieldAlert } from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { useRealtimeData, RolePermissionItem } from '../../context/RealtimeDataContext';
import { SettingsSubpageShell, formatBranchLabel } from './SettingsSubpageShell';

interface RolePermissionsPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const RolePermissionsPage: React.FC<RolePermissionsPageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
}) => {
  const isAdmin = currentUser?.role === 'admin';
  const { rolePermissions: livePermissions, isInitialLoading } = useRealtimeData();

  const [permissions, setPermissions] = useState<RolePermissionItem[]>(livePermissions);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setPermissions(livePermissions);
  }, [livePermissions]);

  const toggleStaffPerm = (key: string) => {
    if (!isAdmin) return;
    if (key === 'staff_targets' || key === 'cross_branch') return; // Core Admin-only invariants
    setPermissions((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, staffAllowed: !item.staffAllowed } : item
      )
    );
  };

  const handleSaveMatrix = async () => {
    if (!isAdmin) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      await setDoc(
        doc(db, 'app_config', 'role_permissions'),
        {
          matrix: permissions,
          updatedBy: (currentUser?.staffId || currentUser?.id || 'ADMIN').toUpperCase(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setSuccessMsg('Role & permissions policy saved to Firebase!');
      if (setStatusMessage) {
        setStatusMessage('Permissions policy updated!');
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'app_config/role_permissions');
      } catch {
        setErrorMsg('Failed to save permissions policy.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SettingsSubpageShell
      title="Role & Permissions"
      subtitle="Access control & branch authorization"
      onBack={onBack}
      headerIcon={<ShieldCheck size={68} strokeWidth={1.5} />}
      loading={isInitialLoading}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      {/* Current User Access Card */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] flex items-center justify-between gap-3 text-left"
      >
        <div>
          <div className="text-[11px] font-bold uppercase text-slate-400">Your Access Level</div>
          <div className="text-[17px] font-black text-[#0F172A] mt-0.5">
            {isAdmin ? 'Administrator (Full Control)' : 'Authorized Staff'}
          </div>
          <div className="text-[11.5px] font-semibold text-slate-600 mt-0.5">
            Scope: {formatBranchLabel(currentUser?.branch)}
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-[11px] font-black shrink-0 ${
            isAdmin
              ? 'bg-[#FFE4E9] text-[#E30613] border border-rose-200'
              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
          }`}
        >
          {isAdmin ? 'ADMIN' : 'STAFF'}
        </span>
      </div>

      {!isAdmin && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-[20px] p-3 flex items-start gap-2.5 text-left">
          <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[11px] font-semibold text-amber-900 leading-snug">
            Only Administrators can modify role permission policies. Below is your active access matrix.
          </p>
        </div>
      )}

      {/* Permissions Matrix Card */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-2.5 text-left"
      >
        <div className="flex items-center justify-between pb-2 border-b border-rose-100">
          <span className="text-[13px] font-extrabold text-[#B91C1C]">Capability Matrix</span>
          <span className="text-[10.5px] font-bold text-slate-400">
            {isAdmin ? 'Tap Staff toggle to configure' : 'Active Privileges'}
          </span>
        </div>

        <div className="divide-y divide-rose-100/80">
          {permissions.map((perm) => {
            const isLockedAdminOnly = perm.key === 'staff_targets' || perm.key === 'cross_branch';
            const allowedForCurrent = isAdmin ? perm.adminAllowed : perm.staffAllowed;

            return (
              <div key={perm.key} className="py-2.5 flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-extrabold text-[#0F172A]">{perm.label}</div>
                  <div className="text-[10.5px] font-medium text-slate-500 mt-0.5 leading-snug">
                    {perm.description}
                  </div>
                </div>

                {isAdmin ? (
                  <button
                    type="button"
                    disabled={isLockedAdminOnly}
                    onClick={() => toggleStaffPerm(perm.key)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black flex items-center gap-1 shrink-0 transition-all ${
                      isLockedAdminOnly
                        ? 'bg-slate-100 text-slate-500 cursor-not-allowed'
                        : perm.staffAllowed
                          ? 'bg-emerald-100 text-emerald-700 cursor-pointer'
                          : 'bg-rose-50 text-[#E30613] cursor-pointer'
                    }`}
                  >
                    {isLockedAdminOnly ? (
                      <>
                        <Lock size={10} />
                        <span>Admin Only</span>
                      </>
                    ) : perm.staffAllowed ? (
                      <>
                        <Check size={11} strokeWidth={2.8} />
                        <span>Staff: Yes</span>
                      </>
                    ) : (
                      <span>Staff: No</span>
                    )}
                  </button>
                ) : (
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${
                      allowedForCurrent
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {allowedForCurrent ? 'Allowed' : 'Restricted'}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSaveMatrix}
            className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 mt-2"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={15} />}
            <span>{isSaving ? 'Saving Policy...' : 'Save Permissions Policy'}</span>
          </button>
        )}
      </div>
    </SettingsSubpageShell>
  );
};
