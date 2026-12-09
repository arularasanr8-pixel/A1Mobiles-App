import React from 'react';
import { 
  PackageCheck, 
  Search, 
  Activity, 
  CheckCircle2, 
  Truck, 
  Clock, 
  Sparkles, 
  AlertCircle,
  GitCommit,
  Check
} from 'lucide-react';
import { formatTimelineDateTime, extractStatusTimestamp } from '../utils/serviceTimelineUtils';

export interface ServiceTimelineProps {
  jobData: {
    receivedDateTime?: any;
    inspectionDateTime?: any;
    lastStatusUpdateDateTime?: any;
    readyDateTime?: any;
    deliveredDateTime?: any;
    status?: string;
    serviceStatus?: string;
    date?: string;
    createdAt?: string;
    updatedAt?: string;
    diagnosis?: string;
    repairWork?: string;
  } | null;
  className?: string;
}

export const ServiceTimeline: React.FC<ServiceTimelineProps> = ({ jobData, className = '' }) => {
  if (!jobData) return null;

  const currentStatus = (jobData.status || jobData.serviceStatus || 'Pending').trim();
  const statusLower = currentStatus.toLowerCase();

  // Resolve formatted date times
  const receivedFormatted = extractStatusTimestamp(jobData, 'Received', { includeYear: true }) || 'Not recorded';
  const inspectionFormatted = extractStatusTimestamp(jobData, 'Checking', { includeYear: true });
  const lastStatusUpdateFormatted = extractStatusTimestamp(jobData, currentStatus, { includeYear: true }) || receivedFormatted;
  const readyFormatted = extractStatusTimestamp(jobData, 'Ready', { includeYear: true });
  const deliveredFormatted = extractStatusTimestamp(jobData, 'Delivered', { includeYear: true });

  // Status stage evaluations
  const isInspectingOrBeyond = Boolean(
    inspectionFormatted || 
    statusLower.includes('inspect') || 
    statusLower.includes('progress') || 
    statusLower.includes('ready') || 
    statusLower.includes('deliver') || 
    statusLower.includes('completed') ||
    Boolean(jobData.diagnosis || jobData.repairWork)
  );

  const isReadyOrBeyond = Boolean(
    readyFormatted || 
    statusLower.includes('ready') || 
    statusLower.includes('deliver') || 
    statusLower.includes('completed')
  );

  const isDelivered = Boolean(
    deliveredFormatted || 
    statusLower.includes('deliver') || 
    (statusLower === 'completed' && isReadyOrBeyond) || 
    statusLower.includes('service completed')
  );

  const isFailedOrReturn = statusLower.includes('failed') || statusLower.includes('return');

  // Define 5 Material 3 timeline steps
  const steps = [
    {
      id: 'received',
      title: 'Service Received',
      subtitle: 'Device checked in and job sheet created',
      formattedTime: receivedFormatted,
      isDone: true,
      isActive: false,
      icon: PackageCheck,
      color: 'bg-indigo-600 text-white ring-indigo-200 dark:ring-indigo-900',
      badgeBg: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
    },
    {
      id: 'inspection',
      title: 'Inspection Started',
      subtitle: jobData.diagnosis ? `Diagnosis: ${jobData.diagnosis}` : 'Technician inspecting internal & external components',
      formattedTime: inspectionFormatted,
      isDone: isInspectingOrBeyond,
      isActive: isInspectingOrBeyond && !isReadyOrBeyond && !isDelivered && !isFailedOrReturn,
      icon: Search,
      color: isInspectingOrBeyond 
        ? 'bg-amber-500 text-white ring-amber-200 dark:ring-amber-900' 
        : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-400 ring-transparent',
      badgeBg: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
    },
    {
      id: 'last_update',
      title: 'Last Status Update',
      subtitle: `Current Status: ${currentStatus}`,
      formattedTime: lastStatusUpdateFormatted,
      isDone: true,
      isActive: !isDelivered && !isFailedOrReturn,
      icon: Activity,
      color: isFailedOrReturn
        ? 'bg-rose-600 text-white ring-rose-200 dark:ring-rose-900'
        : 'bg-blue-600 text-white ring-blue-200 dark:ring-blue-900',
      badgeBg: isFailedOrReturn 
        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
        : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
    },
    {
      id: 'ready',
      title: 'Ready For Pickup',
      subtitle: 'Repair completed & quality check passed',
      formattedTime: readyFormatted,
      isDone: isReadyOrBeyond,
      isActive: isReadyOrBeyond && !isDelivered && !isFailedOrReturn,
      icon: CheckCircle2,
      color: isReadyOrBeyond 
        ? 'bg-purple-600 text-white ring-purple-200 dark:ring-purple-900' 
        : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-400 ring-transparent',
      badgeBg: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
    },
    {
      id: 'delivered',
      title: 'Delivered',
      subtitle: 'Handed over to customer & invoice closed',
      formattedTime: deliveredFormatted,
      isDone: isDelivered,
      isActive: isDelivered,
      icon: Truck,
      color: isDelivered 
        ? 'bg-emerald-600 text-white ring-emerald-200 dark:ring-emerald-900' 
        : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-400 ring-transparent',
      badgeBg: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
    }
  ];

  return (
    <div className={`bg-neutral-50/90 dark:bg-neutral-900/80 rounded-3xl p-5 border border-neutral-200/90 dark:border-neutral-800 shadow-sm space-y-4 ${className}`}>
      {/* Material 3 Card Header */}
      <div className="flex items-center justify-between pb-3 border-b border-neutral-200/80 dark:border-neutral-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center shadow-xs">
            <GitCommit className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-black text-neutral-900 dark:text-neutral-100 tracking-tight flex items-center gap-2">
              <span>Service Timeline</span>
              <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 text-[10px] font-black uppercase tracking-wider">
                Material 3
              </span>
            </h3>
            <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              Automated stage tracking & real-time Firestore timestamps
            </p>
          </div>
        </div>

        <div className="px-3 py-1 rounded-full bg-neutral-200/80 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 text-[11px] font-bold flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>Live Tracking</span>
        </div>
      </div>

      {/* Material 3 Vertical Timeline List */}
      <div className="relative pl-3 pr-1 py-1 space-y-6">
        {steps.map((step, index) => {
          const StepIcon = step.icon;
          const isLast = index === steps.length - 1;

          return (
            <div key={step.id} className="relative flex items-start gap-4 group">
              {/* Vertical Connecting Line */}
              {!isLast && (
                <div 
                  className={`absolute left-[19px] top-9 bottom-[-24px] w-[2.5px] transition-colors ${
                    step.isDone 
                      ? 'bg-indigo-500/60 dark:bg-indigo-400/50' 
                      : 'bg-neutral-200 dark:bg-neutral-800'
                  }`}
                />
              )}

              {/* Node Icon Container */}
              <div 
                className={`relative z-10 w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 font-bold transition-all shadow-xs ring-4 ${step.color} ${
                  step.isActive ? 'scale-105 shadow-md' : ''
                }`}
              >
                <StepIcon className="w-5 h-5" />
                {step.isDone && !step.isActive && (
                  <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center border-2 border-white dark:border-neutral-900">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </div>
                )}
              </div>

              {/* Timeline Info Content Box */}
              <div className="flex-1 bg-white dark:bg-neutral-850 p-3.5 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-2xs hover:shadow-xs transition-all">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                    <span>{step.title}</span>
                    {step.isActive && (
                      <span className="w-2 h-2 rounded-full bg-indigo-600 animate-ping" />
                    )}
                  </h4>

                  {/* Date & Time display matching exact spec: "30 Jul 2026 • 10:15 AM" */}
                  {step.formattedTime ? (
                    <span className={`px-2.5 py-1 rounded-xl text-[11px] font-mono font-bold ${step.badgeBg}`}>
                      {step.formattedTime}
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-xl text-[10px] font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-400">
                      Pending
                    </span>
                  )}
                </div>

                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                  {step.subtitle}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ServiceTimeline;
