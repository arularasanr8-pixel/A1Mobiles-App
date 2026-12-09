import React, { useState, useEffect } from 'react';
import { Bell, Save, Loader2, Volume2, Wrench, ShoppingCart, Target, Package, Clock } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { useRealtimeData, canonicalizeStaffId } from '../../context/RealtimeDataContext';
import { SettingsSubpageShell } from './SettingsSubpageShell';

interface NotificationsSettingsPageProps {
  currentUser: UserProfile | null;
  notificationsEnabled: boolean;
  onToggleMasterNotifications: (enabled: boolean) => void;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const NotificationsSettingsPage: React.FC<NotificationsSettingsPageProps> = ({
  currentUser,
  notificationsEnabled,
  onToggleMasterNotifications,
  onBack,
  setStatusMessage,
}) => {
  const staffId = canonicalizeStaffId(currentUser?.staffId || currentUser?.id || '');
  const { allUsersRaw, isInitialLoading, batchSaveUserProfile } = useRealtimeData();

  const [serviceAlerts, setServiceAlerts] = useState(() => localStorage.getItem('a1_notif_service') !== 'false');
  const [salesAlerts, setSalesAlerts] = useState(() => localStorage.getItem('a1_notif_sales') !== 'false');
  const [targetAlerts, setTargetAlerts] = useState(() => localStorage.getItem('a1_notif_targets') !== 'false');
  const [stockAlerts, setStockAlerts] = useState(() => localStorage.getItem('a1_notif_stock') !== 'false');
  const [attendanceAlerts, setAttendanceAlerts] = useState(() => localStorage.getItem('a1_notif_attendance') !== 'false');
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('a1_notif_sound') !== 'false');

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!staffId || allUsersRaw.length === 0) return;
    const match = allUsersRaw.find(
      (u) => canonicalizeStaffId(u.staffId || u._docId || u.id) === staffId && u.notificationPrefs
    );
    const prefs = match?.notificationPrefs;
    if (prefs && typeof prefs === 'object') {
      if (typeof prefs.master === 'boolean') onToggleMasterNotifications(prefs.master);
      if (typeof prefs.serviceAlerts === 'boolean') setServiceAlerts(prefs.serviceAlerts);
      if (typeof prefs.salesAlerts === 'boolean') setSalesAlerts(prefs.salesAlerts);
      if (typeof prefs.targetAlerts === 'boolean') setTargetAlerts(prefs.targetAlerts);
      if (typeof prefs.stockAlerts === 'boolean') setStockAlerts(prefs.stockAlerts);
      if (typeof prefs.attendanceAlerts === 'boolean') setAttendanceAlerts(prefs.attendanceAlerts);
      if (typeof prefs.soundEnabled === 'boolean') setSoundEnabled(prefs.soundEnabled);
    }
  }, [allUsersRaw, staffId, onToggleMasterNotifications]);

  const handleSavePrefs = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      localStorage.setItem('a1_notifications_enabled', String(notificationsEnabled));
      localStorage.setItem('a1_notif_service', String(serviceAlerts));
      localStorage.setItem('a1_notif_sales', String(salesAlerts));
      localStorage.setItem('a1_notif_targets', String(targetAlerts));
      localStorage.setItem('a1_notif_stock', String(stockAlerts));
      localStorage.setItem('a1_notif_attendance', String(attendanceAlerts));
      localStorage.setItem('a1_notif_sound', String(soundEnabled));

      if (staffId) {
        await batchSaveUserProfile(staffId, {
          notificationPrefs: {
            master: notificationsEnabled,
            serviceAlerts,
            salesAlerts,
            targetAlerts,
            stockAlerts,
            attendanceAlerts,
            soundEnabled,
          },
        });
      }

      setSuccessMsg('Notification preferences saved to Firebase!');
      if (setStatusMessage) {
        setStatusMessage('Notification settings saved!');
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${staffId}`);
      } catch {
        setErrorMsg('Could not sync notification settings.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const TogglePill = ({
    checked,
    onChange,
    disabled = false,
  }: {
    checked: boolean;
    onChange: () => void;
    disabled?: boolean;
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className={`w-[48px] h-[25px] rounded-full p-[3px] transition-colors flex items-center shrink-0 cursor-pointer disabled:opacity-45 ${
        checked ? 'bg-[#E30613]' : 'bg-slate-300'
      }`}
    >
      <span
        className={`w-[19px] h-[19px] rounded-full bg-white shadow-sm transform transition-transform ${
          checked ? 'translate-x-[23px]' : 'translate-x-0'
        }`}
      />
    </button>
  );

  const items = [
    {
      icon: <Wrench size={17} />,
      bg: 'bg-[#FFE4E9] text-[#E30613]',
      title: 'Service Updates & Delivery',
      desc: 'Ready, Delivered, Failed & Return stage notifications',
      checked: serviceAlerts,
      onToggle: () => setServiceAlerts((v) => !v),
    },
    {
      icon: <ShoppingCart size={17} />,
      bg: 'bg-[#FFE4E9] text-[#E30613]',
      title: 'Sales & Billing Alerts',
      desc: 'New invoice confirmations & payment alerts',
      checked: salesAlerts,
      onToggle: () => setSalesAlerts((v) => !v),
    },
    {
      icon: <Target size={17} />,
      bg: 'bg-[#FFE4E9] text-[#E30613]',
      title: 'Targets & Leaderboard Updates',
      desc: 'Monthly milestone and points summary notifications',
      checked: targetAlerts,
      onToggle: () => setTargetAlerts((v) => !v),
    },
    {
      icon: <Package size={17} />,
      bg: 'bg-[#FFE4E9] text-[#E30613]',
      title: 'Low Stock & Needs Alerts',
      desc: 'Inventory threshold warnings and branch needs',
      checked: stockAlerts,
      onToggle: () => setStockAlerts((v) => !v),
    },
    {
      icon: <Clock size={17} />,
      bg: 'bg-[#FFE4E9] text-[#E30613]',
      title: 'Attendance Reminders',
      desc: 'Shift check-in and check-out reminders',
      checked: attendanceAlerts,
      onToggle: () => setAttendanceAlerts((v) => !v),
    },
    {
      icon: <Volume2 size={17} />,
      bg: 'bg-[#FEF3C7] text-[#F59E0B]',
      title: 'Alert Sound & Vibration',
      desc: 'Play notification chime when alerts arrive',
      checked: soundEnabled,
      onToggle: () => setSoundEnabled((v) => !v),
    },
  ];

  return (
    <SettingsSubpageShell
      title="Notifications"
      subtitle="Service, sales, target & system alerts"
      onBack={onBack}
      headerIcon={<Bell size={68} strokeWidth={1.5} />}
      loading={isInitialLoading}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      {/* Master Toggle */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/90 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] flex items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-[#FEF3C7] text-[#F59E0B] flex items-center justify-center shrink-0">
            <Bell size={20} strokeWidth={2.2} />
          </div>
          <div>
            <div className="text-[14px] font-black text-[#0F172A]">All Push Notifications</div>
            <div className="text-[11px] font-medium text-slate-500">
              {notificationsEnabled ? 'Enabled for your account' : 'All alerts currently muted'}
            </div>
          </div>
        </div>
        <TogglePill
          checked={notificationsEnabled}
          onChange={() => onToggleMasterNotifications(!notificationsEnabled)}
        />
      </div>

      {/* Category Toggles */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] shadow-[0_8px_24px_rgba(244,114,182,0.10)] divide-y divide-rose-100/80 overflow-hidden text-left"
      >
        {items.map((item) => (
          <div key={item.title} className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${item.bg}`}>
                {item.icon}
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-extrabold text-[#0F172A] truncate">{item.title}</div>
                <div className="text-[10.5px] font-medium text-slate-500 truncate">{item.desc}</div>
              </div>
            </div>
            <TogglePill
              checked={notificationsEnabled && item.checked}
              disabled={!notificationsEnabled}
              onChange={item.onToggle}
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        disabled={isSaving}
        onClick={handleSavePrefs}
        className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
      >
        {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={15} />}
        <span>{isSaving ? 'Saving Preferences...' : 'Save Notification Settings'}</span>
      </button>
    </SettingsSubpageShell>
  );
};
