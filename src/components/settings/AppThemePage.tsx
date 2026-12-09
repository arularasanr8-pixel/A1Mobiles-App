import React, { useState, useEffect } from 'react';
import { Palette, Check, Sparkles, Save, Loader2 } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { useRealtimeData, canonicalizeStaffId } from '../../context/RealtimeDataContext';
import { SettingsSubpageShell } from './SettingsSubpageShell';

interface AppThemePageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const AppThemePage: React.FC<AppThemePageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
}) => {
  const staffId = canonicalizeStaffId(currentUser?.staffId || currentUser?.id || '');
  const { allUsersRaw, isInitialLoading, batchSaveUserProfile } = useRealtimeData();

  const [glassEffect, setGlassEffect] = useState<'standard' | 'high-frost'>(() => {
    const v = localStorage.getItem('a1_theme_glass');
    return v === 'high-frost' ? 'high-frost' : 'standard';
  });
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('a1_theme_reduce_motion') === 'true');
  const [showCardGlow, setShowCardGlow] = useState(() => localStorage.getItem('a1_theme_card_glow') !== 'false');

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!staffId || allUsersRaw.length === 0) return;
    const match = allUsersRaw.find(
      (u) => canonicalizeStaffId(u.staffId || u._docId || u.id) === staffId && u.appPrefs?.theme
    );
    const tp = match?.appPrefs?.theme;
    if (tp) {
      if (tp.glassEffect === 'high-frost' || tp.glassEffect === 'standard') setGlassEffect(tp.glassEffect);
      if (typeof tp.reduceMotion === 'boolean') setReduceMotion(tp.reduceMotion);
      if (typeof tp.showCardGlow === 'boolean') setShowCardGlow(tp.showCardGlow);
    }
  }, [allUsersRaw, staffId]);

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      localStorage.setItem('a1_theme_name', 'Light • Pink (Default)');
      localStorage.setItem('a1_theme_glass', glassEffect);
      localStorage.setItem('a1_theme_reduce_motion', String(reduceMotion));
      localStorage.setItem('a1_theme_card_glow', String(showCardGlow));

      if (staffId) {
        await batchSaveUserProfile(staffId, {
          appPrefs: {
            theme: {
              name: 'Light • Pink (Default)',
              glassEffect,
              reduceMotion,
              showCardGlow,
            },
          },
        });
      }

      setSuccessMsg('Theme & visual preferences saved!');
      if (setStatusMessage) {
        setStatusMessage('App Theme saved!');
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${staffId}`);
      } catch {
        setErrorMsg('Failed to save theme settings.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SettingsSubpageShell
      title="App Theme"
      subtitle="Light • Pink (Default) visual style"
      onBack={onBack}
      headerIcon={<Palette size={68} strokeWidth={1.5} />}
      loading={isInitialLoading}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      {/* Active Theme Banner */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/90 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.12)] space-y-3 text-left"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FF2D55] to-[#E30613] text-white flex items-center justify-center shadow-sm">
              <Palette size={20} />
            </div>
            <div>
              <div className="text-[14px] font-black text-[#0F172A]">Light • Pink (Default)</div>
              <div className="text-[11px] font-medium text-slate-500">
                Official A1 MOBILES Liquid Glass Theme
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] text-[#15803D] text-[10.5px] font-black inline-flex items-center gap-1">
            <Check size={12} strokeWidth={2.8} />
            <span>Active</span>
          </span>
        </div>

        {/* Palette Swatches */}
        <div className="grid grid-cols-4 gap-2 pt-1">
          <div className="p-2 rounded-2xl bg-[#FFEAF1] border border-pink-200 text-center">
            <div className="w-6 h-6 rounded-full bg-[#FFEAF1] border border-pink-300 mx-auto mb-1" />
            <span className="text-[9.5px] font-bold text-slate-700">Blush</span>
          </div>
          <div className="p-2 rounded-2xl bg-white border border-rose-100 text-center">
            <div className="w-6 h-6 rounded-full bg-white border border-slate-200 mx-auto mb-1" />
            <span className="text-[9.5px] font-bold text-slate-700">Glass White</span>
          </div>
          <div className="p-2 rounded-2xl bg-rose-50 border border-rose-200 text-center">
            <div className="w-6 h-6 rounded-full bg-[#E30613] mx-auto mb-1" />
            <span className="text-[9.5px] font-bold text-slate-700">A1 Red</span>
          </div>
          <div className="p-2 rounded-2xl bg-amber-50 border border-amber-200 text-center">
            <div className="w-6 h-6 rounded-full bg-[#FBBF24] mx-auto mb-1" />
            <span className="text-[9.5px] font-bold text-slate-700">Gold Badge</span>
          </div>
        </div>
      </div>

      {/* Liquid Glass Preferences */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3.5 text-left"
      >
        <div>
          <label className="text-[11px] font-black uppercase text-slate-500 pl-1">
            Liquid Glass Blur Effect
          </label>
          <div className="grid grid-cols-2 gap-2 mt-1.5">
            {[
              { id: 'standard', label: 'Standard Glass' },
              { id: 'high-frost', label: 'High Frost Blur' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setGlassEffect(opt.id as any)}
                className={`py-2.5 px-3 rounded-2xl text-[12px] font-extrabold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  glassEffect === opt.id
                    ? 'bg-[#E30613] text-white border-[#E30613] shadow-sm'
                    : 'bg-white text-slate-700 border-rose-100 hover:bg-rose-50'
                }`}
              >
                <Sparkles size={13} />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-rose-100">
          <div>
            <div className="text-[13px] font-extrabold text-[#0F172A]">Soft Pink Card Shadows</div>
            <div className="text-[10.5px] text-slate-500">Ambient rose glow on frosted panels</div>
          </div>
          <input
            type="checkbox"
            checked={showCardGlow}
            onChange={(e) => setShowCardGlow(e.target.checked)}
            className="accent-[#E30613] w-4 h-4 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-rose-100">
          <div>
            <div className="text-[13px] font-extrabold text-[#0F172A]">Reduce Page Motion</div>
            <div className="text-[10.5px] text-slate-500">Minimize transitions on slower devices</div>
          </div>
          <input
            type="checkbox"
            checked={reduceMotion}
            onChange={(e) => setReduceMotion(e.target.checked)}
            className="accent-[#E30613] w-4 h-4 cursor-pointer"
          />
        </div>
      </div>

      <button
        type="button"
        disabled={isSaving}
        onClick={handleSave}
        className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
      >
        {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={15} />}
        <span>{isSaving ? 'Saving Theme...' : 'Save Theme Settings'}</span>
      </button>
    </SettingsSubpageShell>
  );
};
