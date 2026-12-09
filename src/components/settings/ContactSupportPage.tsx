import React, { useState } from 'react';
import {
  Headphones,
  Phone,
  Mail,
  MessageCircle,
  ExternalLink,
  Send,
  Loader2,
} from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { SettingsSubpageShell, formatBranchLabel } from './SettingsSubpageShell';

interface ContactSupportPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

export const ContactSupportPage: React.FC<ContactSupportPageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
}) => {
  const staffId = (currentUser?.staffId || currentUser?.id || 'USER').toUpperCase();

  const [category, setCategory] = useState('Billing & Printer');
  const [priority, setPriority] = useState<'Normal' | 'Urgent'>('Normal');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (message.trim().length < 10) {
      setErrorMsg('Please describe the issue in at least 10 characters.');
      return;
    }

    setIsSubmitting(true);
    const ticketId = `support_${staffId}_${Date.now()}`;
    try {
      await setDoc(doc(db, 'app_config', ticketId), {
        ticketId,
        staffId,
        staffName: currentUser?.name || 'Staff',
        branch: formatBranchLabel(currentUser?.branch),
        category,
        priority,
        message: message.trim(),
        status: 'Open',
        createdAt: serverTimestamp(),
      });

      setMessage('');
      setSuccessMsg('Support ticket logged to Firebase! Our team will respond shortly.');
      if (setStatusMessage) {
        setStatusMessage('Support ticket submitted!');
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `app_config/${ticketId}`);
      } catch {
        setErrorMsg('Failed to submit support request.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SettingsSubpageShell
      title="Contact Support"
      subtitle="A1 MOBILES technical & billing desk"
      onBack={onBack}
      headerIcon={<Headphones size={68} strokeWidth={1.5} />}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      {/* Direct Contact Channels */}
      <div
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-3.5 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-2 text-left"
      >
        <div className="text-[12px] font-extrabold text-[#B91C1C] px-1">Direct Support Channels</div>

        <a
          href="tel:9789672513"
          className="w-full p-3 bg-rose-50/50 hover:bg-rose-50 rounded-2xl border border-rose-100 flex items-center justify-between no-underline text-[#0F172A] transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#FFE4E9] text-[#E30613] flex items-center justify-center shrink-0">
              <Phone size={16} />
            </div>
            <div>
              <div className="text-[12.5px] font-extrabold">Call Helpdesk</div>
              <div className="text-[11px] font-semibold text-slate-500">+91 97896 72513</div>
            </div>
          </div>
          <ExternalLink size={15} className="text-slate-400" />
        </a>

        <a
          href="https://wa.me/919789672513"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full p-3 bg-emerald-50/50 hover:bg-emerald-50 rounded-2xl border border-emerald-100 flex items-center justify-between no-underline text-[#0F172A] transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <MessageCircle size={16} />
            </div>
            <div>
              <div className="text-[12.5px] font-extrabold">WhatsApp Support</div>
              <div className="text-[11px] font-semibold text-slate-500">Chat with A1 Support Desk</div>
            </div>
          </div>
          <ExternalLink size={15} className="text-slate-400" />
        </a>

        <a
          href="mailto:a1mobiles2023@gmail.com"
          className="w-full p-3 bg-blue-50/50 hover:bg-blue-50 rounded-2xl border border-blue-100 flex items-center justify-between no-underline text-[#0F172A] transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <Mail size={16} />
            </div>
            <div>
              <div className="text-[12.5px] font-extrabold">Email Support</div>
              <div className="text-[11px] font-semibold text-slate-500">a1mobiles2023@gmail.com</div>
            </div>
          </div>
          <ExternalLink size={15} className="text-slate-400" />
        </a>
      </div>

      {/* Ticket Form */}
      <form
        onSubmit={handleSubmitTicket}
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-4 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-3 text-left"
      >
        <h3 className="text-[13px] font-extrabold text-[#B91C1C]">Submit Support Request</h3>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-rose-100 rounded-xl text-[12px] font-bold text-[#0F172A] mt-1"
            >
              <option value="Billing & Printer">Billing &amp; Printer</option>
              <option value="Service Tracking">Service Tracking</option>
              <option value="Firebase Sync">Firebase Sync</option>
              <option value="Account & Access">Account &amp; Access</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as any)}
              className="w-full px-3 py-2 bg-white border border-rose-100 rounded-xl text-[12px] font-bold text-[#0F172A] mt-1"
            >
              <option value="Normal">Normal</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>
        </div>

        <div>
          <label className="text-[10px] font-black uppercase text-slate-500 pl-1">Issue Details</label>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
            placeholder="Describe what happened..."
            className="w-full px-3.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[12.5px] font-medium text-[#0F172A] mt-1 focus:outline-none focus:ring-2 focus:ring-[#E30613]/25"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
          <span>{isSubmitting ? 'Submitting...' : 'Send Support Request'}</span>
        </button>
      </form>
    </SettingsSubpageShell>
  );
};
