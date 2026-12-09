import React, { useState } from 'react';
import { HelpCircle, Search, ChevronDown, ShoppingCart, Wrench, Package, Clock, Trophy } from 'lucide-react';
import { SettingsSubpageShell } from './SettingsSubpageShell';

interface HelpGuidePageProps {
  onBack: () => void;
}

const GUIDE_SECTIONS = [
  {
    id: 'sales',
    icon: <ShoppingCart size={17} />,
    title: 'Sales & Invoice Billing',
    summary: 'Recording sales, discounts & thermal receipts',
    steps: [
      'Open the Sales tab or tap New Sale on the Home dashboard.',
      'Select customer details (existing auto-search or new entry), items, quantity, and payment mode (Cash / UPI / Card).',
      'Save to generate the invoice number and print/share receipt immediately.',
    ],
  },
  {
    id: 'service',
    icon: <Wrench size={17} />,
    title: 'Service Lifecycle & Points',
    summary: 'How In-Progress, Ready, Delivered, Failed & Return work',
    steps: [
      'Log new mobile repair jobs with device model, issue, and estimated cost.',
      'Update stages as work progresses: In-Progress -> Ready -> Delivered (or Failed / Return).',
      'Leaderboard Points: Delivered = 2.0 Pts, Ready = 1.5 Pts, Failed/Return = 1.0 Pt.',
    ],
  },
  {
    id: 'stock',
    icon: <Package size={17} />,
    title: 'Stock & Inventory Control',
    summary: 'Checking branch stock & low-stock alerts',
    steps: [
      'Browse mobile accessories and spare parts in the Stock tab.',
      'Staff can inspect their assigned branch inventory; Admins can switch between Koliyanur and Valavanur.',
      'Use Needs to request out-of-stock parts for quick restocking.',
    ],
  },
  {
    id: 'attendance',
    icon: <Clock size={17} />,
    title: 'Daily Attendance Check-In',
    summary: 'Shift check-in, check-out & leave logs',
    steps: [
      'Tap Check-In from Home when starting your morning shift.',
      'Review worked hours and monthly attendance logs from Attendance.',
      'Tap Check-Out at closing time to record completed shift duration.',
    ],
  },
  {
    id: 'performance',
    icon: <Trophy size={17} />,
    title: 'Leaderboard & Staff Performance',
    summary: 'Live monthly points, trend chart & targets',
    steps: [
      'Tap any staff member on the Staff Performance Leaderboard to view their detailed dashboard.',
      'Use the month selector to inspect historical or current month performance trends.',
      'Admins can update monthly sales & service targets under Settings -> Targets & Incentives.',
    ],
  },
];

export const HelpGuidePage: React.FC<HelpGuidePageProps> = ({ onBack }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [openId, setOpenId] = useState<string | null>('service');

  const filtered = GUIDE_SECTIONS.filter((sec) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      sec.title.toLowerCase().includes(q) ||
      sec.summary.toLowerCase().includes(q) ||
      sec.steps.some((s) => s.toLowerCase().includes(q))
    );
  });

  return (
    <SettingsSubpageShell
      title="Help & Guide"
      subtitle="Step-by-step A1 MOBILES ERP manual"
      onBack={onBack}
      headerIcon={<HelpCircle size={68} strokeWidth={1.5} />}
    >
      {/* Search Bar */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/90 border border-white rounded-[20px] px-3.5 py-2.5 shadow-[0_6px_18px_rgba(244,114,182,0.10)] flex items-center gap-2"
      >
        <Search size={16} className="text-[#E30613] shrink-0" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search help topics (e.g., service, points, sales)..."
          className="w-full bg-transparent text-[12.5px] font-semibold text-[#0F172A] focus:outline-none placeholder:text-slate-400"
        />
      </div>

      {/* Guide Accordions */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="bg-white/85 border border-white rounded-[22px] p-6 text-center text-[12px] font-bold text-slate-500">
            No guide articles matched "{searchTerm}".
          </div>
        ) : (
          filtered.map((sec) => {
            const isOpen = openId === sec.id;
            return (
              <div
                key={sec.id}
                style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
                className="bg-white/88 border border-white rounded-[22px] shadow-[0_6px_18px_rgba(244,114,182,0.09)] overflow-hidden text-left"
              >
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : sec.id)}
                  className="w-full p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-rose-50/40 transition-colors text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#FFE4E9] text-[#E30613] flex items-center justify-center shrink-0">
                      {sec.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-extrabold text-[#0F172A] truncate">
                        {sec.title}
                      </div>
                      <div className="text-[10.5px] font-medium text-slate-500 truncate">
                        {sec.summary}
                      </div>
                    </div>
                  </div>
                  <ChevronDown
                    size={17}
                    className={`text-[#E30613] shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isOpen && (
                  <div className="px-4 pb-3.5 pt-1 border-t border-rose-100/80 space-y-2">
                    {sec.steps.map((step, i) => (
                      <div key={i} className="flex items-start gap-2 text-[11.5px] text-slate-700 font-medium leading-snug">
                        <span className="w-4 h-4 rounded-full bg-rose-100 text-[#E30613] text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </SettingsSubpageShell>
  );
};
