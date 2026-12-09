import React, { useState, useEffect } from 'react';
import {
  User,
  Camera,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Briefcase,
  Save,
  TrendingUp,
  BadgeCheck,
  Loader2,
} from 'lucide-react';
import { updateProfile } from 'firebase/auth';
import { auth, handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { useRealtimeData, canonicalizeStaffId } from '../../context/RealtimeDataContext';
import { ProfilePhotoModal } from '../ProfilePhotoModal';
import {
  SettingsSubpageShell,
  formatBranchLabel,
  getStaffCutout,
  DEFAULT_STAFF_DIRECTORY,
} from './SettingsSubpageShell';

interface MyProfilePageProps {
  currentUser: UserProfile | null;
  setCurrentUser?: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  onBack: () => void;
  onNavigate?: (tab: string) => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const MyProfilePage: React.FC<MyProfilePageProps> = ({
  currentUser,
  setCurrentUser,
  onBack,
  onNavigate,
  setStatusMessage,
}) => {
  const staffId = canonicalizeStaffId(currentUser?.staffId || currentUser?.id || '');
  const isAdmin = currentUser?.role === 'admin';
  const { staffDirectory, isInitialLoading, batchSaveUserProfile } = useRealtimeData();

  const liveRecord = staffDirectory.find(
    (s) => canonicalizeStaffId(s.staffId) === staffId
  );

  const matchedDefault = DEFAULT_STAFF_DIRECTORY.find(
    (s) =>
      s.staffId.toUpperCase() === staffId ||
      s.name.toLowerCase() === (currentUser?.name || '').toLowerCase()
  );

  const [name, setName] = useState(liveRecord?.name || currentUser?.name || '');
  const [mobile, setMobile] = useState(liveRecord?.mobile || currentUser?.mobile || '');
  const [email, setEmail] = useState(
    liveRecord?.email || currentUser?.email || `${(staffId || 'user').toLowerCase()}@a1mobiles.com`
  );
  const [designation, setDesignation] = useState(
    liveRecord?.designation ||
      (currentUser as any)?.designation ||
      matchedDefault?.designation ||
      (isAdmin ? 'Store Manager' : 'Service Technician')
  );
  const [dob, setDob] = useState(liveRecord?.dob || currentUser?.dob || '');
  const [doj, setDoj] = useState(liveRecord?.doj || currentUser?.doj || matchedDefault?.doj || '');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);

  // Sync form fields whenever Firestore liveRecord updates in real time
  useEffect(() => {
    if (!liveRecord) return;
    setName(liveRecord.name || currentUser?.name || '');
    setMobile(liveRecord.mobile || currentUser?.mobile || '');
    setEmail(liveRecord.email || currentUser?.email || `${staffId.toLowerCase()}@a1mobiles.com`);
    setDesignation(
      liveRecord.designation ||
        matchedDefault?.designation ||
        (isAdmin ? 'Store Manager' : 'Service Technician')
    );
    setDob(liveRecord.dob || currentUser?.dob || '');
    setDoj(liveRecord.doj || currentUser?.doj || matchedDefault?.doj || '');
  }, [
    liveRecord?.name,
    liveRecord?.mobile,
    liveRecord?.email,
    liveRecord?.designation,
    liveRecord?.dob,
    liveRecord?.doj,
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanName = name.trim();
    const cleanMobile = mobile.replace(/\D/g, '');
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Full name must be at least 2 characters.');
      return;
    }
    if (cleanMobile.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!staffId) {
      setErrorMsg('Unable to identify staff account.');
      return;
    }

    setIsSaving(true);
    try {
      const payload: Record<string, any> = {
        name: cleanName,
        mobile: cleanMobile,
        email: cleanEmail,
        dob: dob.trim(),
      };

      // Only Admin can modify designation or joining date
      if (isAdmin) {
        payload.designation = designation.trim();
        payload.doj = doj.trim();
      }

      await batchSaveUserProfile(staffId, payload);

      if (auth.currentUser) {
        try {
          await updateProfile(auth.currentUser, { displayName: cleanName });
        } catch {
          // Non-fatal if auth display name sync fails
        }
      }

      if (setCurrentUser && currentUser) {
        setCurrentUser({
          ...currentUser,
          name: cleanName,
          mobile: cleanMobile,
          email: cleanEmail,
          dob: dob.trim(),
          doj: isAdmin ? doj.trim() : currentUser.doj,
          designation: isAdmin ? designation.trim() : currentUser.designation,
        });
      }

      setSuccessMsg('Profile details saved to Firebase successfully!');
      if (setStatusMessage) {
        setStatusMessage('Profile updated!');
        setTimeout(() => setStatusMessage(null), 3000);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${staffId}`);
      } catch {
        setErrorMsg('Could not save profile to Firebase. Please check your connection.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SettingsSubpageShell
      title="My Profile"
      subtitle="Personal details & staff account"
      onBack={onBack}
      headerIcon={<User size={68} strokeWidth={1.5} />}
      loading={isInitialLoading}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      {/* Profile Hero Card */}
      <div
        style={{ backdropFilter: 'blur(22px)', WebkitBackdropFilter: 'blur(22px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_10px_28px_rgba(227,6,19,0.10)] flex items-center gap-3.5"
      >
        <div className="relative shrink-0">
          <div className="w-[76px] h-[76px] rounded-full p-[3px] bg-white shadow-md">
            <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-[#FDE047] to-[#FACC15]">
              <img
                src={getStaffCutout(currentUser)}
                alt={name || 'Staff'}
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsPhotoModalOpen(true)}
            className="absolute bottom-0 right-0 w-7 h-7 rounded-[10px] bg-gradient-to-br from-[#FF2D55] to-[#E30613] text-white flex items-center justify-center shadow-md border-2 border-white cursor-pointer"
            title="Update Photo"
          >
            <Camera size={13} strokeWidth={2.5} />
          </button>
        </div>

        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[17px] font-black text-[#0F172A] truncate">
              {name || currentUser?.name || 'User'}
            </h2>
            <BadgeCheck size={17} className="text-amber-500 shrink-0" />
          </div>
          <div className="text-[11.5px] font-extrabold text-[#E30613] mt-0.5">{staffId}</div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 mt-1">
            <MapPin size={12} className="text-slate-400 shrink-0" />
            <span>{formatBranchLabel(currentUser?.branch)}</span>
          </div>
          <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[#E30613] text-[10px] font-extrabold uppercase">
            {isAdmin ? 'Admin' : 'Staff'}
          </span>
        </div>
      </div>

      {/* Editable Form Card */}
      <form
        onSubmit={handleSave}
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/85 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3 text-left"
      >
        <div className="flex items-center justify-between pb-1 border-b border-rose-100">
          <h3 className="text-[13px] font-extrabold text-[#B91C1C]">Account Information</h3>
          <span className="text-[10px] font-bold text-slate-400">Synced with Firestore</span>
        </div>

        <div>
          <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">Full Name</label>
          <div className="relative mt-1">
            <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Enter full name"
              className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[13px] font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#E30613]/25 focus:border-[#E30613]"
            />
          </div>
        </div>

        <div>
          <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">Mobile Number</label>
          <div className="relative mt-1">
            <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="tel"
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
              required
              placeholder="10-digit mobile number"
              className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[13px] font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#E30613]/25 focus:border-[#E30613]"
            />
          </div>
        </div>

        <div>
          <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">Email Address</label>
          <div className="relative mt-1">
            <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@a1mobiles.com"
              className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[13px] font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#E30613]/25 focus:border-[#E30613]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">Designation</label>
            <div className="relative mt-1">
              <Briefcase size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={designation}
                disabled={!isAdmin}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full pl-8 pr-2.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[12px] font-bold text-[#0F172A] disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
          </div>

          <div>
            <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">Date of Birth</label>
            <div className="relative mt-1">
              <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full pl-8 pr-2 py-2.5 bg-white border border-rose-100 rounded-2xl text-[12px] font-bold text-[#0F172A]"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">Assigned Branch</label>
            <input
              type="text"
              value={formatBranchLabel(currentUser?.branch)}
              disabled
              className="w-full px-3 py-2.5 bg-slate-50 border border-rose-100 rounded-2xl text-[12px] font-bold text-slate-600 mt-1"
            />
          </div>
          <div>
            <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">Joined On</label>
            <input
              type="date"
              value={doj}
              disabled={!isAdmin}
              onChange={(e) => setDoj(e.target.value)}
              className="w-full px-3 py-2.5 bg-white border border-rose-100 rounded-2xl text-[12px] font-bold text-[#0F172A] mt-1 disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>
        </div>

        <div className="pt-2 flex gap-2">
          <button
            type="submit"
            disabled={isSaving}
            className="flex-1 py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] hover:opacity-95 active:scale-[0.98] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            <span>{isSaving ? 'Saving Profile...' : 'Save Changes'}</span>
          </button>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('staff-performance')}
              className="px-4 py-3 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[#E30613] font-extrabold text-[12px] rounded-2xl flex items-center gap-1.5 cursor-pointer"
            >
              <TrendingUp size={15} />
              <span>Performance</span>
            </button>
          )}
        </div>
      </form>

      <ProfilePhotoModal
        isOpen={isPhotoModalOpen}
        onClose={() => setIsPhotoModalOpen(false)}
        currentUser={currentUser}
        setCurrentUser={setCurrentUser}
        setStatusMessage={setStatusMessage}
      />
    </SettingsSubpageShell>
  );
};
