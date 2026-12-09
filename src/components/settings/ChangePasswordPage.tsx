import React, { useState } from 'react';
import { Lock, Eye, EyeOff, ShieldCheck, KeyRound, Loader2 } from 'lucide-react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { SettingsSubpageShell } from './SettingsSubpageShell';

interface ChangePasswordPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const ChangePasswordPage: React.FC<ChangePasswordPageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
}) => {
  const staffId = (currentUser?.staffId || currentUser?.id || '').toUpperCase();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isUpdating, setIsUpdating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const passwordStrength = (() => {
    if (!newPassword) return { label: 'None', pct: 0, color: 'bg-slate-200', text: 'text-slate-400' };
    let score = 0;
    if (newPassword.length >= 6) score++;
    if (newPassword.length >= 8) score++;
    if (/[A-Z]/.test(newPassword) && /[0-9]/.test(newPassword)) score++;
    if (/[^A-Za-z0-9]/.test(newPassword)) score++;
    if (score <= 1) return { label: 'Weak', pct: 25, color: 'bg-rose-500', text: 'text-rose-600' };
    if (score === 2) return { label: 'Fair', pct: 55, color: 'bg-amber-500', text: 'text-amber-600' };
    if (score === 3) return { label: 'Good', pct: 80, color: 'bg-blue-500', text: 'text-blue-600' };
    return { label: 'Strong', pct: 100, color: 'bg-emerald-500', text: 'text-emerald-600' };
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!currentPassword) {
      setErrorMsg('Please enter your current password.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMsg('New password must be different from your current password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New password and confirmation do not match.');
      return;
    }
    if (!staffId || !auth.currentUser || !auth.currentUser.email) {
      setErrorMsg('No active Firebase Authentication session found.');
      return;
    }

    setIsUpdating(true);
    try {
      // 1. Reauthenticate and update password via Firebase Authentication ONLY
      try {
        const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
        await reauthenticateWithCredential(auth.currentUser, cred);
        await updatePassword(auth.currentUser, newPassword);
      } catch (authErr: any) {
        if (
          authErr?.code === 'auth/wrong-password' ||
          authErr?.code === 'auth/invalid-credential'
        ) {
          setErrorMsg('Current password is incorrect.');
        } else {
          setErrorMsg(authErr?.message || 'Failed to verify current password.');
        }
        setIsUpdating(false);
        return;
      }

      // 2. Update metadata timestamp on Firestore users doc (never write plaintext password)
      const userRef = doc(db, 'users', staffId);
      await setDoc(
        userRef,
        {
          passwordUpdatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // 3. Ensure a1_remember_me never stores passwords
      try {
        const rem = localStorage.getItem('a1_remember_me');
        if (rem) {
          const parsed = JSON.parse(rem);
          localStorage.setItem(
            'a1_remember_me',
            JSON.stringify({
              staffId: parsed.staffId || staffId,
              rememberMe: Boolean(parsed.rememberMe),
            })
          );
        }
      } catch {}

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg('Password updated securely in Firebase Authentication & Firestore!');
      if (setStatusMessage) {
        setStatusMessage('Password updated successfully!');
        setTimeout(() => setStatusMessage(null), 3000);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${staffId}`);
      } catch {
        setErrorMsg('Failed to update password. Please try again.');
      }
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <SettingsSubpageShell
      title="Change Password"
      subtitle="Update account security credentials"
      onBack={onBack}
      headerIcon={<Lock size={68} strokeWidth={1.5} />}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      {/* Account Security Card */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/85 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] flex items-center gap-3 text-left"
      >
        <div className="w-11 h-11 rounded-2xl bg-[#FFE4E9] text-[#E30613] flex items-center justify-center shrink-0">
          <ShieldCheck size={22} />
        </div>
        <div>
          <div className="text-[13px] font-extrabold text-[#0F172A]">
            Firebase Auth Protected ({staffId})
          </div>
          <p className="text-[11px] font-medium text-slate-500 mt-0.5">
            Verify your current password before setting a new password (min 6 characters).
          </p>
        </div>
      </div>

      {/* Password Form */}
      <form
        onSubmit={handleSubmit}
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3.5 text-left"
      >
        <div>
          <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">
            Current Password
          </label>
          <div className="relative mt-1">
            <KeyRound size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              placeholder="Enter current password"
              className="w-full pl-9 pr-10 py-2.5 bg-white border border-rose-100 rounded-2xl text-[13px] font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#E30613]/25 focus:border-[#E30613]"
            />
            <button
              type="button"
              onClick={() => setShowCurrent(!showCurrent)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#E30613] cursor-pointer"
            >
              {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div>
          <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">
            New Password
          </label>
          <div className="relative mt-1">
            <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              placeholder="At least 6 characters"
              className="w-full pl-9 pr-10 py-2.5 bg-white border border-rose-100 rounded-2xl text-[13px] font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#E30613]/25 focus:border-[#E30613]"
            />
            <button
              type="button"
              onClick={() => setShowNew(!showNew)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#E30613] cursor-pointer"
            >
              {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {newPassword && (
            <div className="mt-2 space-y-1 px-1">
              <div className="flex justify-between text-[10px] font-bold">
                <span className="text-slate-400">Password Strength</span>
                <span className={passwordStrength.text}>{passwordStrength.label}</span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${passwordStrength.color}`}
                  style={{ width: `${passwordStrength.pct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div>
          <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">
            Confirm New Password
          </label>
          <div className="relative mt-1">
            <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showConfirm ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              placeholder="Re-enter new password"
              className="w-full pl-9 pr-10 py-2.5 bg-white border border-rose-100 rounded-2xl text-[13px] font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#E30613]/25 focus:border-[#E30613]"
            />
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#E30613] cursor-pointer"
            >
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isUpdating}
          className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] hover:opacity-95 active:scale-[0.98] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 mt-2"
        >
          {isUpdating ? <Loader2 size={16} className="animate-spin" /> : <Lock size={15} />}
          <span>{isUpdating ? 'Updating Password...' : 'Update Password'}</span>
        </button>
      </form>
    </SettingsSubpageShell>
  );
};
