import React, { useState, useEffect, useMemo } from 'react';
import { Target, TrendingUp, Save, Loader2, Award, ShieldAlert } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { useRealtimeData } from '../../context/RealtimeDataContext';
import {
  getCanonicalStaffKey,
  getServiceReceivedDate,
  getStaffServicePointsBreakdown,
  isTxnAssignedToStaff,
} from '../../utils/serviceLifecycle';
import {
  SettingsSubpageShell,
  formatBranchLabel,
} from './SettingsSubpageShell';

interface TargetsIncentivesPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  onNavigate?: (tab: string) => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const TargetsIncentivesPage: React.FC<TargetsIncentivesPageProps> = ({
  currentUser,
  onBack,
  onNavigate,
  setStatusMessage,
}) => {
  const isAdmin = currentUser?.role === 'admin';
  const currentStaffId = (currentUser?.staffId || currentUser?.id || '').toUpperCase();

  const {
    staffDirectory: staffList,
    allMergedTransactions: allRecords,
    incentivesPolicy,
    isInitialLoading,
    batchSaveTargetsAndPolicy,
  } = useRealtimeData();

  const [targetEdits, setTargetEdits] = useState<Record<string, { sales: number; service: number }>>({});
  const [incentivePerPoint, setIncentivePerPoint] = useState(incentivesPolicy.incentivePerPoint);
  const [bonusThresholdPct, setBonusThresholdPct] = useState(incentivesPolicy.bonusThresholdPct);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const edits: Record<string, { sales: number; service: number }> = {};
    staffList.forEach((m) => {
      edits[m.staffId] = {
        sales: m.monthlyTarget,
        service: m.monthlyServiceTarget || 60,
      };
    });
    setTargetEdits(edits);
  }, [staffList]);

  useEffect(() => {
    setIncentivePerPoint(incentivesPolicy.incentivePerPoint);
    setBonusThresholdPct(incentivesPolicy.bonusThresholdPct);
  }, [incentivesPolicy.incentivePerPoint, incentivesPolicy.bonusThresholdPct]);

  // Current month real progress per staff
  const currentMonthKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const progressMap = useMemo(() => {
    const res: Record<string, { sales: number; points: number; delivered: number }> = {};
    staffList.forEach((stf) => {
      const monthTxns = allRecords.filter((t) => {
        if (!isTxnAssignedToStaff(t, stf)) return false;
        const d =
          getServiceReceivedDate(t) ||
          ((t as any).timestamp?.toDate ? (t as any).timestamp.toDate() : null) ||
          (t.createdAt ? new Date(t.createdAt) : null) ||
          (t.date ? new Date(t.date) : null);
        if (!d || isNaN(d.getTime())) return false;
        const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return mk === currentMonthKey;
      });

      const salesAmt = monthTxns
        .filter((t) => {
          const idUpper = String(t.id || '').toUpperCase();
          const typeLower = String(t.type || '').toLowerCase();
          return (
            t.category === 'Sales' ||
            t.category === 'Accessories' ||
            typeLower === 'sale' ||
            t.isSale ||
            idUpper.startsWith('INV')
          );
        })
        .reduce((sum, t) => sum + (Number(t.price ?? (t as any).amount ?? (t as any).totalAmount ?? (t as any).total) || 0), 0);

      const monthServices = monthTxns.filter((t) => {
        const idUpper = String(t.id || '').toUpperCase();
        const typeLower = String(t.type || '').toLowerCase();
        return (
          t.category === 'Service' ||
          typeLower === 'service' ||
          typeLower === 'repair' ||
          idUpper.startsWith('SRV') ||
          idUpper.startsWith('JS') ||
          Boolean(t.jobSheetNumber || (t as any).jobId)
        );
      });

      const breakdown = getStaffServicePointsBreakdown(monthServices);
      res[stf.staffId] = {
        sales: salesAmt,
        points: breakdown.totalPoints,
        delivered: breakdown.deliveredCount,
      };
    });
    return res;
  }, [staffList, allRecords, currentMonthKey]);

  const visibleStaff = useMemo(() => {
    if (isAdmin) return staffList;
    const myKey = getCanonicalStaffKey({ staffId: currentStaffId, name: currentUser?.name });
    return staffList.filter(
      (s) =>
        s.staffId.toUpperCase() === currentStaffId ||
        getCanonicalStaffKey(s) === myKey
    );
  }, [staffList, isAdmin, currentStaffId, currentUser?.name]);

  const handleSaveTargets = async () => {
    if (!isAdmin) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (incentivePerPoint < 0 || bonusThresholdPct < 10) {
      setErrorMsg('Please enter valid incentive values.');
      return;
    }

    setIsSaving(true);
    try {
      const staffUpdates = staffList.map((stf) => {
        const entry = targetEdits[stf.staffId] || {
          sales: stf.monthlyTarget,
          service: stf.monthlyServiceTarget || 60,
        };
        return {
          staffId: stf.staffId,
          monthlyTarget: Math.max(0, Number(entry.sales) || 0),
          monthlyServiceTarget: Math.max(0, Number(entry.service) || 0),
        };
      });

      await batchSaveTargetsAndPolicy(staffUpdates, {
        incentivePerPoint: Number(incentivePerPoint),
        bonusThresholdPct: Number(bonusThresholdPct),
        updatedBy: currentStaffId || 'ADMIN',
      });

      setSuccessMsg('Targets & incentive policy updated in Firebase!');
      if (setStatusMessage) {
        setStatusMessage('Targets saved!');
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'app_config/incentives_policy');
      } catch {
        setErrorMsg('Failed to save targets.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SettingsSubpageShell
      title="Targets & Incentives"
      subtitle="Monthly goals & live performance progress"
      onBack={onBack}
      headerIcon={<Target size={68} strokeWidth={1.5} />}
      loading={isInitialLoading}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      {!isAdmin && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-[20px] p-3 flex items-start gap-2.5 text-left">
          <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[11px] font-semibold text-amber-900 leading-snug">
            Showing your assigned monthly targets &amp; live incentive earnings. Only Admin can modify target amounts.
          </p>
        </div>
      )}

      {/* Incentive Policy Card */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3 text-left"
      >
        <div className="flex items-center justify-between pb-2 border-b border-rose-100">
          <div className="flex items-center gap-2">
            <Award size={16} className="text-[#E30613]" />
            <h3 className="text-[13px] font-extrabold text-[#B91C1C]">Incentive Rules</h3>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('staff-performance')}
              className="text-[11px] font-extrabold text-[#E30613] flex items-center gap-1 hover:underline cursor-pointer"
            >
              <TrendingUp size={13} />
              <span>Full Analytics</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10px] font-black uppercase text-slate-500 pl-1">
              Incentive / Point (₹)
            </label>
            <input
              type="number"
              disabled={!isAdmin}
              value={incentivePerPoint}
              onChange={(e) => setIncentivePerPoint(Number(e.target.value))}
              className="w-full px-3 py-2 bg-white border border-rose-100 rounded-xl text-[13px] font-black text-[#E30613] mt-1 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="text-[10px] font-black uppercase text-slate-500 pl-1">
              Bonus Unlock (%)
            </label>
            <input
              type="number"
              disabled={!isAdmin}
              value={bonusThresholdPct}
              onChange={(e) => setBonusThresholdPct(Number(e.target.value))}
              className="w-full px-3 py-2 bg-white border border-rose-100 rounded-xl text-[13px] font-black text-[#0F172A] mt-1 disabled:bg-slate-50"
            />
          </div>
        </div>
      </div>

      {/* Staff Targets List */}
      <div className="space-y-2.5">
        {visibleStaff.map((stf) => {
          const prog = progressMap[stf.staffId] || { sales: 0, points: 0, delivered: 0 };
          const targetObj = targetEdits[stf.staffId] || {
            sales: stf.monthlyTarget,
            service: stf.monthlyServiceTarget || 60,
          };
          const pct = targetObj.sales > 0 ? Math.min(100, Math.round((prog.sales / targetObj.sales) * 100)) : 0;
          const estIncentive = Math.round(prog.points * incentivePerPoint);

          return (
            <div
              key={stf.staffId}
              style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
              className="bg-white/88 border border-white rounded-[22px] p-3.5 shadow-[0_6px_18px_rgba(244,114,182,0.09)] space-y-2.5 text-left"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[13.5px] font-black text-[#0F172A]">
                    {stf.name} <span className="text-[10px] font-mono text-slate-400">({stf.staffId})</span>
                  </div>
                  <div className="text-[10.5px] font-semibold text-slate-500">
                    {formatBranchLabel(stf.branch)} • {prog.points} Pts (₹{estIncentive.toLocaleString('en-IN')} Incentive)
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-[#E30613] text-[10.5px] font-black">
                  {pct}%
                </span>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1">
                <div className="w-full h-2 bg-rose-100/70 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#FF2D55] to-[#E30613] rounded-full transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] font-bold text-slate-500">
                  <span>Sales: ₹{prog.sales.toLocaleString('en-IN')}</span>
                  <span>Delivered: {prog.delivered} / {targetObj.service}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="text-[9.5px] font-bold uppercase text-slate-400">Sales Target (₹)</label>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    value={targetObj.sales}
                    onChange={(e) =>
                      setTargetEdits((prev) => ({
                        ...prev,
                        [stf.staffId]: { ...targetObj, sales: Number(e.target.value) },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 bg-white border border-rose-100 rounded-xl text-[12px] font-black text-[#E30613] mt-0.5 disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="text-[9.5px] font-bold uppercase text-slate-400">Service Goal</label>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    value={targetObj.service}
                    onChange={(e) =>
                      setTargetEdits((prev) => ({
                        ...prev,
                        [stf.staffId]: { ...targetObj, service: Number(e.target.value) },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 bg-white border border-rose-100 rounded-xl text-[12px] font-black text-[#0F172A] mt-0.5 disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {isAdmin && (
        <button
          type="button"
          disabled={isSaving}
          onClick={handleSaveTargets}
          className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={15} />}
          <span>{isSaving ? 'Saving Targets...' : 'Save Monthly Targets'}</span>
        </button>
      )}
    </SettingsSubpageShell>
  );
};
