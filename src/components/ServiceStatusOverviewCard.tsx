import React from 'react';
import {
  Clock,
  Wrench,
  CheckCircle2,
  XCircle,
  PackageCheck,
} from 'lucide-react';
import { DateFilterMode } from '../utils/serviceLifecycle';

export interface StatusOverviewData {
  totalReceived?: number;
  periodLabel?: string;
  receivedCount?: number;
  receivedPercent?: number;

  checkingCount?: number;
  checkingPercent?: number;
  repairingCount?: number;
  repairingPercent?: number;
  readyCount?: number;
  readyPercent?: number;
  failedCount?: number;
  failedPercent?: number;
  returnCount?: number;
  returnPercent?: number;
  deliveredCount?: number;
  deliveredPercent?: number;

  pendingCount?: number;
  completedCount?: number;

  repairedSuccessCount?: number;
  repairFailedCount?: number;
  returnedWithoutRepairCount?: number;
  notDecidedCount?: number;
}

interface ServiceStatusOverviewCardProps {
  data?: StatusOverviewData;
  onCalendarClick?: () => void;
  filterMode?: DateFilterMode;
  onFilterChange?: (mode: DateFilterMode, customDate?: string) => void;
  customDate?: string;
  defaultExpanded?: boolean;
}

export const ServiceStatusOverviewCard: React.FC<ServiceStatusOverviewCardProps> = ({
  data,
}) => {
  // Total Received: unique service jobs received during the selected period
  const totalReceived = data?.totalReceived ?? data?.receivedCount ?? 0;

  // Current Status counts & percentages
  const checking = data?.checkingCount ?? 0;
  const checkingPct = data?.checkingPercent ?? (totalReceived > 0 ? Math.round((checking / totalReceived) * 100) : 0);

  const repairing = data?.repairingCount ?? 0;
  const repairingPct = data?.repairingPercent ?? (totalReceived > 0 ? Math.round((repairing / totalReceived) * 100) : 0);

  const ready = data?.readyCount ?? 0;
  const readyPct = data?.readyPercent ?? (totalReceived > 0 ? Math.round((ready / totalReceived) * 100) : 0);

  const failed = data?.failedCount ?? 0;
  const failedPct = data?.failedPercent ?? (totalReceived > 0 ? Math.round((failed / totalReceived) * 100) : 0);

  const delivered = data?.deliveredCount ?? 0;
  const deliveredPct = data?.deliveredPercent ?? (totalReceived > 0 ? Math.round((delivered / totalReceived) * 100) : 0);

  return (
    <div
      id="service-status-overview-card"
      style={{
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
      }}
      className="w-full max-w-[400px] rounded-[24px] p-3.5 mx-auto bg-white/50 backdrop-blur-2xl border border-white/85 shadow-[0_8px_28px_rgba(255,175,195,0.22),0_2px_6px_rgba(0,0,0,0.02),inset_0_1px_2px_rgba(255,255,255,0.85)] flex flex-col justify-center select-none relative overflow-hidden"
    >
      {/* Streamlined Multi-Segment Status Progress Bar Only */}
      <div className="w-full space-y-2">
        <div className="w-full h-[28px] rounded-[14px] overflow-hidden flex shadow-[0_3px_10px_rgba(0,0,0,0.06)] border border-white/90 bg-slate-100">
          {/* 1. Checking (Amber/Orange) */}
          <div
            style={{ width: totalReceived > 0 ? `${Math.max(checkingPct, checking > 0 ? 12 : 0)}%` : '20%' }}
            className="bg-gradient-to-b from-[#FBBF24] to-[#D97706] flex items-center justify-center gap-1 px-1 text-white relative transition-all duration-300"
            title={`Checking: ${checking} (${checkingPct}%)`}
          >
            <Clock className="w-3 h-3 text-white shrink-0 drop-shadow-xs" />
            <span className="text-[11px] font-black leading-none drop-shadow-xs">{checking}</span>
          </div>

          {/* 2. Repairing (Blue) */}
          <div
            style={{ width: totalReceived > 0 ? `${Math.max(repairingPct, repairing > 0 ? 12 : 0)}%` : '20%' }}
            className="bg-gradient-to-b from-[#60A5FA] to-[#2563EB] flex items-center justify-center gap-1 px-1 text-white relative transition-all duration-300"
            title={`Repairing: ${repairing} (${repairingPct}%)`}
          >
            <Wrench className="w-3 h-3 text-white shrink-0 drop-shadow-xs" />
            <span className="text-[11px] font-black leading-none drop-shadow-xs">{repairing}</span>
          </div>

          {/* 3. Ready (Green) */}
          <div
            style={{ width: totalReceived > 0 ? `${Math.max(readyPct, ready > 0 ? 12 : 0)}%` : '20%' }}
            className="bg-gradient-to-b from-[#34D399] to-[#059669] flex items-center justify-center gap-1 px-1 text-white relative transition-all duration-300"
            title={`Ready: ${ready} (${readyPct}%)`}
          >
            <CheckCircle2 className="w-3 h-3 text-white shrink-0 drop-shadow-xs" />
            <span className="text-[11px] font-black leading-none drop-shadow-xs">{ready}</span>
          </div>

          {/* 4. Failed (Red) */}
          <div
            style={{ width: totalReceived > 0 ? `${Math.max(failedPct, failed > 0 ? 12 : 0)}%` : '20%' }}
            className="bg-gradient-to-b from-[#FB7185] to-[#E11D48] flex items-center justify-center gap-1 px-1 text-white relative transition-all duration-300"
            title={`Failed: ${failed} (${failedPct}%)`}
          >
            <XCircle className="w-3 h-3 text-white shrink-0 drop-shadow-xs" />
            <span className="text-[11px] font-black leading-none drop-shadow-xs">{failed}</span>
          </div>

          {/* 5. Delivered (Purple) */}
          <div
            style={{ width: totalReceived > 0 ? `${Math.max(deliveredPct, delivered > 0 ? 12 : 0)}%` : '20%' }}
            className="bg-gradient-to-b from-[#A78BFA] to-[#7C3AED] flex items-center justify-center gap-1 px-1 text-white relative transition-all duration-300"
            title={`Delivered: ${delivered} (${deliveredPct}%)`}
          >
            <PackageCheck className="w-3 h-3 text-white shrink-0 drop-shadow-xs" />
            <span className="text-[11px] font-black leading-none drop-shadow-xs">{delivered}</span>
          </div>
        </div>

        {/* Clean Status Legend */}
        <div className="flex items-center justify-between px-1 text-[9.5px] font-bold text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#D97706]" />
            <span>Checking: {checking}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
            <span>Repairing: {repairing}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#059669]" />
            <span>Ready: {ready}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#E11D48]" />
            <span>Failed: {failed}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#7C3AED]" />
            <span>Delivered: {delivered}</span>
          </span>
        </div>
      </div>
    </div>
  );
};
