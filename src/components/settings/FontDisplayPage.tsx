import React, { useState, useEffect, useRef } from 'react';
import { Type, Globe, Calendar, IndianRupee, Save, Loader2, RotateCcw } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { useRealtimeData, canonicalizeStaffId } from '../../context/RealtimeDataContext';
import { SettingsSubpageShell } from './SettingsSubpageShell';
import {
  DEFAULT_FONT_SCALE,
  FONT_SCALE_STEP,
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  applyAppFontScale,
  decreaseFontScale,
  getSavedFontScale,
  increaseFontScale,
  legacyPresetToScale,
  resetFontScale,
  scaleToLegacyPreset,
  subscribeFontScale,
} from '../../utils/fontScale';

interface FontDisplayPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

const QUICK_SCALE_PRESETS = [
  { label: 'Small', percent: 90 },
  { label: 'Normal', percent: 100 },
  { label: 'Large', percent: 115 },
  { label: 'XL', percent: 125 },
] as const;

export const FontDisplayPage: React.FC<FontDisplayPageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
}) => {
  const staffId = canonicalizeStaffId(currentUser?.staffId || currentUser?.id || '');
  const { allUsersRaw, isInitialLoading, batchSaveUserProfile } = useRealtimeData();

  const [fontScalePercent, setFontScalePercent] = useState<number>(() => getSavedFontScale());
  const [language, setLanguage] = useState(() => localStorage.getItem('a1_pref_lang') || 'English');
  const [dateFormat, setDateFormat] = useState(() => localStorage.getItem('a1_pref_date_format') || 'DD/MM/YYYY');
  const [currency, setCurrency] = useState(() => localStorage.getItem('a1_pref_currency') || 'INR (₹)');
  const [compactRows, setCompactRows] = useState(() => localStorage.getItem('a1_pref_compact') === 'true');

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const userTouchedFontRef = useRef(false);

  useEffect(() => {
    return subscribeFontScale((nextScale) => {
      setFontScalePercent(nextScale);
    });
  }, []);

  useEffect(() => {
    if (!staffId || allUsersRaw.length === 0) return;
    const match = allUsersRaw.find(
      (u) => canonicalizeStaffId(u.staffId || u._docId || u.id) === staffId && u.appPrefs?.display
    );
    const dp = match?.appPrefs?.display;
    if (dp) {
      if (!userTouchedFontRef.current) {
        const hasLocalScale = localStorage.getItem('a1_app_font_scale') !== null;
        if (!hasLocalScale) {
          if (typeof dp.fontScalePercent === 'number') {
            const applied = applyAppFontScale(dp.fontScalePercent, true);
            setFontScalePercent(applied);
          } else if (dp.fontSize === 'small' || dp.fontSize === 'normal' || dp.fontSize === 'large') {
            const applied = applyAppFontScale(legacyPresetToScale(dp.fontSize), true);
            setFontScalePercent(applied);
          }
        }
      }
      if (dp.language) setLanguage(dp.language);
      if (dp.dateFormat) setDateFormat(dp.dateFormat);
      if (dp.currency) setCurrency(dp.currency);
      if (typeof dp.compactRows === 'boolean') setCompactRows(dp.compactRows);
    }
  }, [allUsersRaw, staffId]);

  const handleScaleChange = (nextPercent: number) => {
    userTouchedFontRef.current = true;
    const applied = applyAppFontScale(nextPercent, true);
    setFontScalePercent(applied);
  };

  const handleDecrease = () => {
    userTouchedFontRef.current = true;
    const applied = decreaseFontScale();
    setFontScalePercent(applied);
  };

  const handleIncrease = () => {
    userTouchedFontRef.current = true;
    const applied = increaseFontScale();
    setFontScalePercent(applied);
  };

  const handleReset = () => {
    userTouchedFontRef.current = true;
    const applied = resetFontScale();
    setFontScalePercent(applied);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      const appliedScale = applyAppFontScale(fontScalePercent, true);
      const legacyFontSize = scaleToLegacyPreset(appliedScale);

      localStorage.setItem('a1_pref_font_size', legacyFontSize);
      localStorage.setItem('a1_pref_lang', language);
      localStorage.setItem('a1_pref_date_format', dateFormat);
      localStorage.setItem('a1_pref_currency', currency);
      localStorage.setItem('a1_pref_compact', String(compactRows));

      if (staffId) {
        await batchSaveUserProfile(staffId, {
          appPrefs: {
            display: {
              fontSize: legacyFontSize,
              fontScalePercent: appliedScale,
              language,
              dateFormat,
              currency,
              compactRows,
            },
          },
        });
      }

      setSuccessMsg('Font & display settings saved to Firebase!');
      if (setStatusMessage) {
        setStatusMessage(`Display preferences saved (${appliedScale}% font)`);
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${staffId}`);
      } catch {
        setErrorMsg('Failed to save display settings.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SettingsSubpageShell
      title="Font & Display"
      subtitle="App-wide font size, language & formatting"
      onBack={onBack}
      headerIcon={<Type size={68} strokeWidth={1.5} />}
      loading={isInitialLoading}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      {/* Live Preview Card */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/90 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-2 text-left"
      >
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-black uppercase text-[#E30613]">Live App Preview</span>
          <span className="text-[10.5px] font-extrabold text-slate-600 uppercase">
            {fontScalePercent}% Scale
          </span>
        </div>
        <div className="p-3 rounded-2xl bg-rose-50/50 border border-rose-100">
          <div className="font-extrabold text-[#0F172A] text-[13px]">
            SRV261102 – Samsung A14 Display Replacement
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-1">
            {dateFormat === 'YYYY-MM-DD'
              ? '2026-11-13'
              : dateFormat === 'DD MMM YYYY'
                ? '13 Nov 2026'
                : '13/11/2026'}{' '}
            • {currency.includes('USD') ? '$45.00' : '₹3,500'}
          </div>
        </div>
      </div>

      {/* App-Wide Font Size Controls Card */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3.5 text-left"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <label className="text-[10.5px] font-black uppercase text-slate-500 pl-0.5 block">
                All Pages Font Size
              </label>
              <p className="text-[10.5px] text-slate-500 mt-0.5">
                Instantly increases or decreases text across every page
              </p>
            </div>
            {fontScalePercent !== DEFAULT_FONT_SCALE && (
              <button
                type="button"
                onClick={handleReset}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#E30613] text-[11px] font-extrabold transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw size={12} strokeWidth={2.5} />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Primary Decrease / Current / Increase Stepper */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDecrease}
              disabled={fontScalePercent <= MIN_FONT_SCALE}
              aria-label="Decrease app font size"
              className="flex-1 h-11 rounded-2xl bg-rose-50 hover:bg-rose-100 active:scale-95 border border-rose-200 text-[#E30613] font-black text-[14px] flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>A−</span>
              <span className="text-[11px] font-bold">Decrease</span>
            </button>

            <div className="min-w-[68px] h-11 px-2 rounded-2xl bg-white border border-rose-100 flex flex-col items-center justify-center">
              <span className="text-[14px] font-black text-[#0F172A] leading-none">
                {fontScalePercent}%
              </span>
            </div>

            <button
              type="button"
              onClick={handleIncrease}
              disabled={fontScalePercent >= MAX_FONT_SCALE}
              aria-label="Increase app font size"
              className="flex-1 h-11 rounded-2xl bg-[#E30613] hover:bg-[#c80510] active:scale-95 border border-[#E30613] text-white font-black text-[15px] flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>A+</span>
              <span className="text-[11px] font-bold">Increase</span>
            </button>
          </div>

          {/* Fine-grain Slider */}
          <div className="pt-0.5">
            <input
              type="range"
              min={MIN_FONT_SCALE}
              max={MAX_FONT_SCALE}
              step={FONT_SCALE_STEP}
              value={fontScalePercent}
              onChange={(e) => handleScaleChange(Number(e.target.value))}
              aria-label="App font size percentage"
              className="w-full accent-[#E30613] cursor-pointer h-2 rounded-lg"
            />
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 mt-1 px-0.5">
              <span>{MIN_FONT_SCALE}% (Smallest)</span>
              <span>100% (Default)</span>
              <span>{MAX_FONT_SCALE}% (Largest)</span>
            </div>
          </div>

          {/* Quick Size Presets */}
          <div className="grid grid-cols-4 gap-1.5">
            {QUICK_SCALE_PRESETS.map((preset) => {
              const isSelected = fontScalePercent === preset.percent;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleScaleChange(preset.percent)}
                  className={`py-2 rounded-xl text-[11.5px] font-extrabold border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#E30613] text-white border-[#E30613] shadow-xs'
                      : 'bg-white text-slate-700 border-rose-100 hover:bg-rose-50'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-1 border-t border-rose-100">
          <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">App Language</label>
          <div className="relative mt-1">
            <Globe size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[13px] font-bold text-[#0F172A]"
            >
              <option value="English">English (Default)</option>
              <option value="Tamil">Tamil (தமிழ்)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">Date Format</label>
            <div className="relative mt-1">
              <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <select
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value)}
                className="w-full pl-8 pr-2 py-2.5 bg-white border border-rose-100 rounded-2xl text-[12px] font-bold text-[#0F172A]"
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="DD MMM YYYY">DD MMM YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">Currency</label>
            <div className="relative mt-1">
              <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full pl-8 pr-2 py-2.5 bg-white border border-rose-100 rounded-2xl text-[12px] font-bold text-[#0F172A]"
              >
                <option value="INR (₹)">INR (₹)</option>
                <option value="USD ($)">USD ($)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-rose-100">
          <div>
            <div className="text-[13px] font-extrabold text-[#0F172A]">Compact Table Rows</div>
            <div className="text-[10.5px] text-slate-500">Show more transactions per screen</div>
          </div>
          <input
            type="checkbox"
            checked={compactRows}
            onChange={(e) => setCompactRows(e.target.checked)}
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
        <span>{isSaving ? 'Saving Display Settings...' : 'Save Display Preferences'}</span>
      </button>
    </SettingsSubpageShell>
  );
};
