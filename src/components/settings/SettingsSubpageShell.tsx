import React from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { UserProfile } from '../../context/AuthContext';

const logoUrl = '/logo.png';

export interface StaffDirectoryRecord {
  id: string;
  staffId: string;
  name: string;
  role: 'admin' | 'staff';
  designation: string;
  branch: string;
  mobile: string;
  email?: string;
  status: boolean;
  monthlyTarget: number;
  monthlyServiceTarget?: number;
  doj?: string;
  dob?: string;
  profileImage?: string;
}

export const DEFAULT_STAFF_DIRECTORY: StaffDirectoryRecord[] = [
  {
    id: 'STF002',
    staffId: 'STF002',
    name: 'Arul',
    role: 'staff',
    designation: 'Service Technician',
    branch: 'branch_2',
    mobile: '9790607602',
    email: 'stf002@a1mobiles.com',
    status: true,
    monthlyTarget: 5000,
    monthlyServiceTarget: 80,
    doj: '2025-01-01',
    profileImage: '/arul.png',
  },
  {
    id: 'STF004',
    staffId: 'STF004',
    name: 'Krishna',
    role: 'staff',
    designation: 'Service Engineer',
    branch: 'branch_2',
    mobile: '9043742122',
    email: 'stf004@a1mobiles.com',
    status: true,
    monthlyTarget: 70000,
    monthlyServiceTarget: 60,
    doj: '2024-04-05',
    profileImage: '/krishna.png',
  },
  {
    id: 'STF001',
    staffId: 'STF001',
    name: 'Logesh',
    role: 'staff',
    designation: 'Sales Specialist',
    branch: 'main_branch',
    mobile: '7695969864',
    email: 'stf001@a1mobiles.com',
    status: true,
    monthlyTarget: 180000,
    monthlyServiceTarget: 30,
    doj: '2024-03-10',
    profileImage: '/lokesh.png',
  },
  {
    id: 'STF003',
    staffId: 'STF003',
    name: 'Dhinesh',
    role: 'staff',
    designation: 'Service Technician',
    branch: 'main_branch',
    mobile: '9345771362',
    email: 'stf003@a1mobiles.com',
    status: true,
    monthlyTarget: 110000,
    monthlyServiceTarget: 60,
    doj: '2024-02-01',
    profileImage: '/dhinesh.png',
  },
  {
    id: 'ADM001',
    staffId: 'ADM001',
    name: 'Manimaran',
    role: 'admin',
    designation: 'Store Manager',
    branch: 'all',
    mobile: '9789672513',
    email: 'admin001@a1mobiles.com',
    status: true,
    monthlyTarget: 500000,
    monthlyServiceTarget: 150,
    doj: '2023-01-01',
    profileImage: '/manimaran.png',
  },
];

export function normalizeBranchKey(branch?: string): 'main_branch' | 'branch_2' | 'all' {
  const b = (branch || '').toLowerCase().trim();
  if (b === 'all') return 'all';
  if (b === 'branch_2' || b === 'valavanur' || b.includes('valavanur')) return 'branch_2';
  return 'main_branch';
}

export function formatBranchLabel(branch?: string): string {
  const b = (branch || '').toLowerCase().trim();
  if (b === 'all') return 'All Branches';
  if (b === 'branch_2' || b === 'valavanur' || b.includes('valavanur')) return 'Valavanur Branch';
  return 'Koliyanur Branch';
}

export function getStaffCutout(user?: Partial<UserProfile> | null): string {
  if (user?.profileImage) return user.profileImage;
  const nameLower = (user?.name || '').toLowerCase();
  const idLower = (user?.staffId || user?.id || '').toLowerCase();
  if (nameLower.includes('manimaran') || idLower.includes('adm') || user?.role === 'admin') {
    return '/manimaran.png';
  }
  if (nameLower.includes('krishna') || idLower.includes('staff004') || idLower.includes('stf004')) {
    return '/krishna.png';
  }
  if (nameLower.includes('lokesh') || nameLower.includes('logesh') || idLower.includes('staff001') || idLower.includes('stf001')) {
    return '/lokesh.png';
  }
  if (nameLower.includes('dhinesh') || idLower.includes('staff003') || idLower.includes('stf003')) {
    return '/dhinesh.png';
  }
  return '/arul.png';
}

interface SettingsSubpageShellProps {
  title: string;
  subtitle: string;
  onBack: () => void;
  headerIcon?: React.ReactNode;
  loading?: boolean;
  errorMessage?: string | null;
  successMessage?: string | null;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}

export const SettingsSubpageShell: React.FC<SettingsSubpageShellProps> = ({
  title,
  subtitle,
  onBack,
  headerIcon,
  loading = false,
  errorMessage = null,
  successMessage = null,
  rightAction,
  children,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 18 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="w-full min-h-screen bg-gradient-to-b from-[#FFEAF1] via-[#FFF4F8] to-[#FCEAF0] text-[#0F172A] select-none flex flex-col relative font-sans overflow-x-hidden"
    >
      <div className="w-full max-w-[430px] mx-auto pb-28 relative">
        {/* Glossy Red & Light Pink Curved Header */}
        <header className="relative w-full h-[132px] bg-gradient-to-r from-[#D31027] via-[#E30613] to-[#F43F6E] overflow-hidden select-none">
          <svg
            viewBox="0 0 430 132"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <linearGradient id="subpageWaveLeft" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <stop offset="55%" stopColor="#FFD6E2" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#FF9BB8" stopOpacity="0.45" />
              </linearGradient>
              <linearGradient id="subpageWaveRight" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#FF85A9" stopOpacity="0.06" />
              </linearGradient>
            </defs>
            <path
              d="M0,0 L152,0 C134,48 118,75 104,110 C90,130 52,132 0,132 Z"
              fill="url(#subpageWaveLeft)"
            />
            <path
              d="M118,0 L225,0 C192,38 175,82 150,132 L88,132 C104,88 124,42 118,0 Z"
              fill="url(#subpageWaveRight)"
            />
            <path
              d="M250,0 L430,0 L430,96 C360,82 315,42 250,0 Z"
              fill="rgba(255,255,255,0.12)"
            />
          </svg>

          {headerIcon && (
            <div className="absolute -top-1 right-3 pointer-events-none opacity-25 text-white">
              {headerIcon}
            </div>
          )}

          <div className="relative z-10 flex items-center justify-between px-3.5 pt-3.5 gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={onBack}
                className="w-10 h-10 rounded-[14px] bg-white/95 hover:bg-white active:scale-95 transition-all shadow-[0_4px_14px_rgba(227,6,19,0.18)] border border-white flex items-center justify-center text-[#E30613] cursor-pointer shrink-0"
                title="Back to Settings"
                aria-label="Back to Settings"
              >
                <ArrowLeft size={20} strokeWidth={2.6} />
              </button>

              <img
                src={logoUrl}
                alt="A1 MOBILES"
                className="h-11 w-auto object-contain shrink-0 drop-shadow-[0_1px_2px_rgba(255,255,255,0.85)]"
              />

              <div className="text-left pl-1 min-w-0 flex-1">
                <h1 className="text-[19px] font-black text-white tracking-tight leading-tight drop-shadow-[0_1px_4px_rgba(153,0,20,0.3)] truncate">
                  {title}
                </h1>
                <p className="text-[11px] font-medium text-white/95 mt-0.5 leading-tight tracking-tight truncate">
                  {subtitle}
                </p>
              </div>
            </div>

            {rightAction && <div className="shrink-0 z-10">{rightAction}</div>}
          </div>
        </header>

        {/* Subpage Content Body */}
        <div className="px-3 -mt-7 relative z-20 space-y-3">
          {errorMessage && (
            <div className="p-3 bg-rose-50/95 backdrop-blur-md border border-rose-200 rounded-2xl text-[11.5px] font-bold text-[#E30613] flex items-center gap-2 shadow-sm">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50/95 backdrop-blur-md border border-emerald-200 rounded-2xl text-[11.5px] font-bold text-emerald-700 flex items-center gap-2 shadow-sm">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {loading ? (
            <div
              style={{
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
              }}
              className="bg-white/85 border border-white rounded-[24px] p-8 shadow-[0_8px_24px_rgba(244,114,182,0.12)] flex flex-col items-center justify-center gap-2.5"
            >
              <Loader2 size={26} className="text-[#E30613] animate-spin" />
              <p className="text-[12px] font-bold text-slate-600">Loading settings data...</p>
            </div>
          ) : (
            children
          )}
        </div>
      </div>
    </motion.div>
  );
};
