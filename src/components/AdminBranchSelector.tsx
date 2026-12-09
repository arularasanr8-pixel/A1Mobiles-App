import React from 'react';
import { MapPin, Store } from 'lucide-react';
import { normalizeCanonicalBranch } from '../context/RealtimeDataContext';
import { isAdminRole } from '../utils/adminAttendanceHelpers';

export type CanonicalBranchOption = 'all' | 'main_branch' | 'branch_2';

interface AdminBranchSelectorProps {
  currentUser?: any;
  selectedBranch?: string;
  onSelectBranch?: (branch: CanonicalBranchOption) => void;
  variant?: 'bar' | 'compact';
  contextLabel?: string;
  className?: string;
  pillsContainerClassName?: string;
}

const BRANCH_OPTIONS: Array<{
  id: CanonicalBranchOption;
  label: string;
  shortLabel: string;
}> = [
  { id: 'all', label: 'All Branches', shortLabel: 'All' },
  { id: 'main_branch', label: 'Koliyanur', shortLabel: 'Koliyanur' },
  { id: 'branch_2', label: 'Valavanur', shortLabel: 'Valavanur' },
];

/**
 * Admin-only branch switcher for filtering Sales, Service, Stock, Needs,
 * and Dashboard Business Summary by branch. Never renders for staff accounts.
 */
export const AdminBranchSelector: React.FC<AdminBranchSelectorProps> = ({
  currentUser,
  selectedBranch = 'all',
  onSelectBranch,
  variant = 'bar',
  contextLabel,
  className = '',
  pillsContainerClassName = '',
}) => {
  if (!isAdminRole(currentUser)) {
    return null;
  }

  const activeBranch: CanonicalBranchOption =
    !selectedBranch || selectedBranch === 'all'
      ? 'all'
      : normalizeCanonicalBranch(selectedBranch);

  if (variant === 'compact') {
    return (
      <div
        className={`flex items-center justify-between gap-2 px-2.5 ${className}`}
        role="group"
        aria-label="Admin Branch Selection"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-5 h-5 rounded-[7px] bg-rose-50 border border-rose-200/80 flex items-center justify-center text-[#E11D48] shrink-0">
            <Store className="w-3 h-3 stroke-[2.3]" />
          </div>
          <span className="text-[10.5px] font-bold text-slate-600 whitespace-nowrap truncate">
            {contextLabel || 'Branch'}
          </span>
        </div>

        <div className="inline-flex items-center p-0.5 rounded-[12px] bg-white/85 backdrop-blur-xl border border-slate-200/80 shadow-[0_3px_10px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.95)] shrink-0">
          {BRANCH_OPTIONS.map((opt) => {
            const isActive = activeBranch === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectBranch?.(opt.id);
                }}
                className={`px-2.5 py-1 rounded-[9px] text-[10.5px] font-extrabold tracking-tight transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer active:scale-95 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white shadow-[0_3px_8px_rgba(190,18,60,0.3)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        backdropFilter: 'blur(22px)',
        WebkitBackdropFilter: 'blur(22px)',
      }}
      className={`w-full rounded-[18px] p-2 bg-white/65 border border-white/85 shadow-[0_6px_22px_rgba(244,114,182,0.14),0_2px_6px_rgba(15,23,42,0.04),inset_0_1px_1px_rgba(255,255,255,0.95)] flex items-center justify-between gap-2 select-none ${className}`}
      role="group"
      aria-label="Admin Branch Filter"
    >
      <div className="flex items-center gap-1.5 pl-1 shrink-0">
        <div className="w-6 h-6 rounded-[9px] bg-gradient-to-br from-[#F43F5E] to-[#BE123C] text-white flex items-center justify-center shadow-[0_3px_8px_rgba(190,18,60,0.28)] shrink-0">
          <MapPin className="w-3.5 h-3.5 stroke-[2.4]" />
        </div>
        <span className="text-[11px] font-extrabold text-[#0F172A] tracking-tight whitespace-nowrap">
          {contextLabel || 'Branch'}
        </span>
      </div>

      <div className={`flex items-center gap-1 bg-slate-100/80 p-0.5 rounded-[12px] border border-slate-200/70 ${pillsContainerClassName}`}>
        {BRANCH_OPTIONS.map((opt) => {
          const isActive = activeBranch === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectBranch?.(opt.id)}
              className={`px-2.5 py-1.5 rounded-[9px] text-[11px] font-extrabold leading-none transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer active:scale-95 ${
                isActive
                  ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white shadow-[0_4px_10px_rgba(190,18,60,0.3)]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              {opt.shortLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default AdminBranchSelector;
