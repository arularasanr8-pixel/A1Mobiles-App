import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Pencil,
  Phone,
  ShieldAlert,
  Save,
  Loader2,
  X,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import { handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { useRealtimeData } from '../../context/RealtimeDataContext';
import {
  SettingsSubpageShell,
  StaffDirectoryRecord,
  formatBranchLabel,
  normalizeBranchKey,
  getStaffCutout,
} from './SettingsSubpageShell';

interface StaffManagementPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const StaffManagementPage: React.FC<StaffManagementPageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
}) => {
  const isAdmin = currentUser?.role === 'admin';
  const userBranchKey = normalizeBranchKey(currentUser?.branch);

  const { staffDirectory: staffList, isInitialLoading, batchSaveUserProfile } = useRealtimeData();
  const [branchFilter, setBranchFilter] = useState<'all' | 'main_branch' | 'branch_2'>(
    isAdmin ? 'all' : userBranchKey === 'all' ? 'all' : userBranchKey
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Add / Edit Form
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formStaffId, setFormStaffId] = useState('');
  const [formName, setFormName] = useState('');
  const [formMobile, setFormMobile] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formDesignation, setFormDesignation] = useState('Service Technician');
  const [formRole, setFormRole] = useState<'admin' | 'staff'>('staff');
  const [formBranch, setFormBranch] = useState<'main_branch' | 'branch_2' | 'all'>('main_branch');
  const [formPassword, setFormPassword] = useState('');
  const [formDoj, setFormDoj] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const visibleStaff = staffList.filter((s) => {
    const sBranch = normalizeBranchKey(s.branch);
    if (!isAdmin) {
      return sBranch === userBranchKey || s.staffId === (currentUser?.staffId || currentUser?.id || '').toUpperCase();
    }
    if (branchFilter === 'all') return true;
    return sBranch === branchFilter || sBranch === 'all';
  });

  const openAddForm = () => {
    if (!isAdmin) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingId(null);
    setFormStaffId(`STF00${staffList.length + 1}`);
    setFormName('');
    setFormMobile('');
    setFormEmail('');
    setFormDesignation('Service Technician');
    setFormRole('staff');
    setFormBranch('main_branch');
    setFormPassword('12345678');
    setFormDoj(new Date().toISOString().split('T')[0]);
    setIsFormOpen(true);
  };

  const openEditForm = (stf: StaffDirectoryRecord) => {
    if (!isAdmin) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingId(stf.staffId);
    setFormStaffId(stf.staffId);
    setFormName(stf.name);
    setFormMobile(stf.mobile);
    setFormEmail(stf.email || '');
    setFormDesignation(stf.designation);
    setFormRole(stf.role);
    setFormBranch(normalizeBranchKey(stf.branch));
    setFormPassword('');
    setFormDoj(stf.doj || '');
    setIsFormOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanId = (editingId || formStaffId).trim().toUpperCase();
    const cleanName = formName.trim();
    const cleanMobile = formMobile.replace(/\D/g, '');

    if (!cleanId || cleanId.length < 3) {
      setErrorMsg('Please enter a valid Staff ID (e.g. STF005).');
      return;
    }
    if (cleanName.length < 2) {
      setErrorMsg('Staff name must be at least 2 characters.');
      return;
    }
    if (cleanMobile && cleanMobile.length !== 10) {
      setErrorMsg('Mobile number must be 10 digits.');
      return;
    }
    if (!editingId && formPassword.length < 6) {
      setErrorMsg('Initial password for new staff must be at least 6 characters.');
      return;
    }

    setIsSaving(true);
    try {
      const payload: Record<string, any> = {
        id: cleanId,
        staffId: cleanId,
        name: cleanName,
        mobile: cleanMobile,
        email: formEmail.trim() || `${cleanId.toLowerCase()}@a1mobiles.com`,
        designation: formDesignation.trim() || (formRole === 'admin' ? 'Store Manager' : 'Service Technician'),
        role: formRole,
        branch: formBranch,
        doj: formDoj,
        status: true,
      };

      await batchSaveUserProfile(cleanId, payload);

      setIsFormOpen(false);
      setEditingId(null);
      setSuccessMsg(`Saved ${cleanName} (${cleanId}) to Firebase!`);
      if (setStatusMessage) {
        setStatusMessage(`Updated staff ${cleanName}`);
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${cleanId}`);
      } catch {
        setErrorMsg('Failed to save staff profile.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (stf: StaffDirectoryRecord) => {
    if (!isAdmin) return;
    if (stf.staffId === (currentUser?.staffId || currentUser?.id || '').toUpperCase()) {
      setErrorMsg('You cannot disable your own active admin account.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const nextStatus = !stf.status;
      await batchSaveUserProfile(stf.staffId, { status: nextStatus });
      setSuccessMsg(`${stf.name} marked as ${nextStatus ? 'Active' : 'Disabled'}.`);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${stf.staffId}`);
      } catch {
        setErrorMsg('Could not update staff status.');
      }
    }
  };

  return (
    <SettingsSubpageShell
      title="Staff Management"
      subtitle={isAdmin ? 'Add, update & manage store team' : 'Team directory for your branch'}
      onBack={onBack}
      headerIcon={<Users size={68} strokeWidth={1.5} />}
      loading={isInitialLoading}
      errorMessage={errorMsg}
      successMessage={successMsg}
      rightAction={
        isAdmin && !isFormOpen ? (
          <button
            type="button"
            onClick={openAddForm}
            className="px-3 py-1.5 rounded-full bg-white text-[#E30613] text-[11px] font-black shadow-md flex items-center gap-1 cursor-pointer"
          >
            <UserPlus size={13} />
            <span>Add</span>
          </button>
        ) : undefined
      }
    >
      {!isAdmin && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-[20px] p-3 flex items-start gap-2.5 text-left">
          <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[11px] font-semibold text-amber-900 leading-snug">
            Showing staff in your authorized branch only. Admin privileges are required to add or modify staff accounts.
          </p>
        </div>
      )}

      {/* Branch Filter Pills (Admin only) */}
      {isAdmin && !isFormOpen && (
        <div className="flex items-center gap-1.5 bg-white/80 border border-white rounded-2xl p-1.5 shadow-xs">
          {[
            { key: 'all', label: 'All Branches' },
            { key: 'main_branch', label: 'Koliyanur' },
            { key: 'branch_2', label: 'Valavanur' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setBranchFilter(tab.key as any)}
              className={`flex-1 py-1.5 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
                branchFilter === tab.key
                  ? 'bg-[#E30613] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-rose-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Add / Edit Staff Form */}
      {isFormOpen && isAdmin && (
        <form
          onSubmit={handleSaveStaff}
          style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
          className="bg-white/92 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.14)] space-y-3 text-left"
        >
          <div className="flex items-center justify-between pb-2 border-b border-rose-100">
            <h3 className="text-[14px] font-black text-[#0F172A]">
              {editingId ? `Edit Staff (${editingId})` : 'Add New Staff Member'}
            </h3>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="w-7 h-7 rounded-full bg-rose-50 text-[#E30613] flex items-center justify-center cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Staff ID</label>
              <input
                type="text"
                disabled={Boolean(editingId)}
                value={formStaffId}
                onChange={(e) => setFormStaffId(e.target.value.toUpperCase())}
                required
                className="w-full px-3 py-2 bg-white border border-rose-100 rounded-xl text-[12px] font-mono font-bold uppercase disabled:bg-slate-50 mt-1"
              />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Full Name</label>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                required
                placeholder="Name"
                className="w-full px-3 py-2 bg-white border border-rose-100 rounded-xl text-[12px] font-bold mt-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Mobile</label>
              <input
                type="tel"
                maxLength={10}
                value={formMobile}
                onChange={(e) => setFormMobile(e.target.value.replace(/\D/g, ''))}
                placeholder="10 digits"
                className="w-full px-3 py-2 bg-white border border-rose-100 rounded-xl text-[12px] font-bold mt-1"
              />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Branch</label>
              <select
                value={formBranch}
                onChange={(e) => setFormBranch(e.target.value as any)}
                className="w-full px-2.5 py-2 bg-white border border-rose-100 rounded-xl text-[12px] font-bold mt-1"
              >
                <option value="main_branch">Koliyanur Branch</option>
                <option value="branch_2">Valavanur Branch</option>
                <option value="all">All Branches</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Designation</label>
              <input
                type="text"
                value={formDesignation}
                onChange={(e) => setFormDesignation(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-rose-100 rounded-xl text-[12px] font-bold mt-1"
              />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Access Role</label>
              <select
                value={formRole}
                onChange={(e) => setFormRole(e.target.value as any)}
                className="w-full px-2.5 py-2 bg-white border border-rose-100 rounded-xl text-[12px] font-bold mt-1"
              >
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Joined On</label>
              <input
                type="date"
                value={formDoj}
                onChange={(e) => setFormDoj(e.target.value)}
                className="w-full px-2.5 py-2 bg-white border border-rose-100 rounded-xl text-[11.5px] font-bold mt-1"
              />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase text-slate-500 pl-1">
                {editingId ? 'Reset Password (Optional)' : 'Initial Password'}
              </label>
              <input
                type="text"
                value={formPassword}
                onChange={(e) => setFormPassword(e.target.value)}
                required={!editingId}
                placeholder={editingId ? 'Leave blank to keep' : 'Min 6 chars'}
                className="w-full px-3 py-2 bg-white border border-rose-100 rounded-xl text-[12px] font-bold mt-1"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={15} />}
            <span>{isSaving ? 'Saving Staff...' : 'Save Staff Profile'}</span>
          </button>
        </form>
      )}

      {/* Staff List */}
      <div className="space-y-2.5">
        {visibleStaff.map((stf) => (
          <div
            key={stf.staffId}
            style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
            className="bg-white/88 border border-white rounded-[22px] p-3.5 shadow-[0_6px_18px_rgba(244,114,182,0.09)] flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-12 h-12 rounded-full p-0.5 bg-white shadow-sm shrink-0">
                <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-[#FDE047] to-[#FACC15]">
                  <img
                    src={getStaffCutout(stf as any)}
                    alt={stf.name}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[14px] font-black text-[#0F172A] truncate">{stf.name}</span>
                  <span className="text-[10px] font-mono font-bold text-slate-400">({stf.staffId})</span>
                </div>
                <div className="text-[11px] font-semibold text-slate-600 truncate">
                  {stf.designation} • {formatBranchLabel(stf.branch)}
                </div>
                {stf.mobile && (
                  <div className="flex items-center gap-1 text-[10.5px] font-bold text-slate-400 mt-0.5">
                    <Phone size={10} />
                    <span>{stf.mobile}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <span
                className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase ${
                  stf.role === 'admin'
                    ? 'bg-[#FFE4E9] text-[#E30613]'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {stf.role}
              </span>

              {isAdmin && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditForm(stf)}
                    className="p-1.5 rounded-xl bg-rose-50 text-[#E30613] hover:bg-rose-100 cursor-pointer"
                    title="Edit Staff"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(stf)}
                    className={`p-1.5 rounded-xl cursor-pointer ${
                      stf.status
                        ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                    }`}
                    title={stf.status ? 'Active (Tap to Disable)' : 'Disabled (Tap to Enable)'}
                  >
                    {stf.status ? <CheckCircle2 size={13} /> : <Ban size={13} />}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </SettingsSubpageShell>
  );
};
