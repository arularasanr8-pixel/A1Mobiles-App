import React, { useState, useEffect } from 'react';
import { Store, Phone, Mail, MapPin, FileText, Save, Loader2, ShieldAlert } from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { useRealtimeData } from '../../context/RealtimeDataContext';
import { SettingsSubpageShell } from './SettingsSubpageShell';

interface ShopDetailsPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const ShopDetailsPage: React.FC<ShopDetailsPageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
}) => {
  const isAdmin = currentUser?.role === 'admin';
  const { shopDetails: liveShopDetails, isInitialLoading } = useRealtimeData();

  const [shopName, setShopName] = useState(liveShopDetails.shopName);
  const [tagline, setTagline] = useState(liveShopDetails.tagline);
  const [shopGst, setShopGst] = useState(liveShopDetails.shopGst);
  const [shopPhone, setShopPhone] = useState(liveShopDetails.shopPhone);
  const [shopEmail, setShopEmail] = useState(liveShopDetails.shopEmail);
  const [shopAddress, setShopAddress] = useState(liveShopDetails.shopAddress);
  const [invoiceNote, setInvoiceNote] = useState(liveShopDetails.invoiceNote);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setShopName(liveShopDetails.shopName);
    setTagline(liveShopDetails.tagline);
    setShopGst(liveShopDetails.shopGst);
    setShopPhone(liveShopDetails.shopPhone);
    setShopEmail(liveShopDetails.shopEmail);
    setShopAddress(liveShopDetails.shopAddress);
    setInvoiceNote(liveShopDetails.invoiceNote);
  }, [liveShopDetails]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanName = shopName.trim();
    const cleanPhone = shopPhone.replace(/\D/g, '');
    const cleanGst = shopGst.trim().toUpperCase();

    if (cleanName.length < 2) {
      setErrorMsg('Shop name is required.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setErrorMsg('Primary contact phone must be 10 digits.');
      return;
    }
    if (cleanGst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(cleanGst)) {
      setErrorMsg('GSTIN format looks invalid (e.g., 33CPBPM7529A2Z7) or leave blank.');
      return;
    }
    if (!shopAddress.trim()) {
      setErrorMsg('Store address is required.');
      return;
    }

    setIsSaving(true);
    try {
      localStorage.setItem('a1_shop_name', cleanName);
      localStorage.setItem('a1_shop_tagline', tagline.trim());
      localStorage.setItem('a1_shop_gst', cleanGst);
      localStorage.setItem('a1_shop_phone', cleanPhone);
      localStorage.setItem('a1_shop_email', shopEmail.trim());
      localStorage.setItem('a1_shop_address', shopAddress.trim());
      localStorage.setItem('a1_shop_invoice_note', invoiceNote.trim());

      await setDoc(
        doc(db, 'app_config', 'shop_details'),
        {
          shopName: cleanName,
          tagline: tagline.trim(),
          shopGst: cleanGst,
          shopPhone: cleanPhone,
          shopEmail: shopEmail.trim(),
          shopAddress: shopAddress.trim(),
          invoiceNote: invoiceNote.trim(),
          updatedBy: (currentUser?.staffId || currentUser?.id || 'ADMIN').toUpperCase(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      setSuccessMsg('Shop details saved to Firebase & synced for invoices!');
      if (setStatusMessage) {
        setStatusMessage('Shop details updated!');
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'app_config/shop_details');
      } catch {
        setErrorMsg('Failed to save shop details.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SettingsSubpageShell
      title="Shop Details"
      subtitle="A1 MOBILES store profile, GST & billing info"
      onBack={onBack}
      headerIcon={<Store size={68} strokeWidth={1.5} />}
      loading={isInitialLoading}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      {/* Brand Preview Card */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] flex items-center gap-3.5 text-left"
      >
        <div className="w-16 h-16 rounded-2xl bg-white border border-rose-100 shadow-sm p-2 flex items-center justify-center shrink-0">
          <img src="/logo.png" alt="A1 MOBILES" className="w-full h-full object-contain" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-black text-[#0F172A] truncate">{shopName || 'A1 MOBILES'}</h2>
          <p className="text-[11px] font-semibold text-[#E30613] truncate">{tagline}</p>
          <p className="text-[10.5px] font-mono font-bold text-slate-500 mt-1 truncate">
            {shopGst ? `GSTIN: ${shopGst}` : 'GSTIN: Optional / Not Set'}
          </p>
        </div>
      </div>

      {!isAdmin && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-[20px] p-3 flex items-start gap-2.5 text-left">
          <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[11px] font-semibold text-amber-900 leading-snug">
            View-only mode. Only Admin accounts can modify official shop &amp; GST details.
          </p>
        </div>
      )}

      <form
        onSubmit={handleSave}
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3 text-left"
      >
        <div>
          <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Shop / Business Name</label>
          <input
            type="text"
            disabled={!isAdmin}
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            required
            className="w-full px-3.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[13px] font-bold text-[#0F172A] mt-1 disabled:bg-slate-50"
          />
        </div>

        <div>
          <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Business Tagline</label>
          <input
            type="text"
            disabled={!isAdmin}
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[12.5px] font-semibold text-[#0F172A] mt-1 disabled:bg-slate-50"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10px] font-black uppercase text-slate-500 pl-1">GSTIN (Optional)</label>
            <div className="relative mt-1">
              <FileText size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                disabled={!isAdmin}
                value={shopGst}
                onChange={(e) => setShopGst(e.target.value.toUpperCase())}
                placeholder="Optional"
                className="w-full pl-8 pr-2.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[11.5px] font-mono font-bold text-[#0F172A] disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Primary Phone</label>
            <div className="relative mt-1">
              <Phone size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="tel"
                maxLength={10}
                disabled={!isAdmin}
                value={shopPhone}
                onChange={(e) => setShopPhone(e.target.value.replace(/\D/g, ''))}
                required
                className="w-full pl-8 pr-2.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[12px] font-bold text-[#0F172A] disabled:bg-slate-50"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Support Email</label>
          <div className="relative mt-1">
            <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              disabled={!isAdmin}
              value={shopEmail}
              onChange={(e) => setShopEmail(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[12.5px] font-bold text-[#0F172A] disabled:bg-slate-50"
            />
          </div>
        </div>

        <div>
          <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Main Store Address</label>
          <div className="relative mt-1">
            <MapPin size={14} className="absolute left-3 top-3 text-slate-400" />
            <textarea
              rows={2}
              disabled={!isAdmin}
              value={shopAddress}
              onChange={(e) => setShopAddress(e.target.value)}
              required
              className="w-full pl-8 pr-3 py-2 bg-white border border-rose-100 rounded-2xl text-[12px] font-medium text-[#0F172A] disabled:bg-slate-50"
            />
          </div>
        </div>

        <div>
          <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Invoice Footer Note</label>
          <textarea
            rows={2}
            disabled={!isAdmin}
            value={invoiceNote}
            onChange={(e) => setInvoiceNote(e.target.value)}
            className="w-full px-3.5 py-2 bg-white border border-rose-100 rounded-2xl text-[11.5px] font-medium text-[#0F172A] mt-1 disabled:bg-slate-50"
          />
        </div>

        {isAdmin && (
          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={15} />}
            <span>{isSaving ? 'Saving Shop Profile...' : 'Save Shop Details'}</span>
          </button>
        )}
      </form>
    </SettingsSubpageShell>
  );
};
