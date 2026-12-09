import React, { useState, useEffect } from 'react';
import { Star, Send, Loader2, Heart } from 'lucide-react';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../context/AuthContext';
import { SettingsSubpageShell } from './SettingsSubpageShell';

interface RateAppPageProps {
  currentUser: UserProfile | null;
  onBack: () => void;
  setStatusMessage?: (msg: string | null) => void;
}

const EXPERIENCE_TAGS = [
  'Fast Billing',
  'Easy Service Tracking',
  'Clean Pink UI',
  'Live Sync',
  'Staff Performance',
];

export const RateAppPage: React.FC<RateAppPageProps> = ({
  currentUser,
  onBack,
  setStatusMessage,
}) => {
  const staffId = (currentUser?.staffId || currentUser?.id || 'USER').toUpperCase();

  const [stars, setStars] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('a1_app_rating') || 5);
    } catch {
      return 5;
    }
  });
  const [selectedTags, setSelectedTags] = useState<string[]>(['Clean Pink UI']);
  const [comment, setComment] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadExisting = async () => {
      try {
        const snap = await getDoc(doc(db, 'app_config', `rating_${staffId}`));
        if (active && snap.exists()) {
          const d = snap.data();
          if (Number(d.stars) >= 1 && Number(d.stars) <= 5) setStars(Number(d.stars));
          if (Array.isArray(d.tags)) setSelectedTags(d.tags);
          if (typeof d.comment === 'string') setComment(d.comment);
        }
      } catch {}
      if (active) setIsLoading(false);
    };
    loadExisting();
    return () => {
      active = false;
    };
  }, [staffId]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (stars < 1 || stars > 5) {
      setErrorMsg('Please select a star rating between 1 and 5.');
      return;
    }

    setIsSaving(true);
    try {
      localStorage.setItem('a1_app_rating', String(stars));
      await setDoc(
        doc(db, 'app_config', `rating_${staffId}`),
        {
          staffId,
          staffName: currentUser?.name || 'Staff',
          stars,
          tags: selectedTags,
          comment: comment.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      setSuccessMsg(`Thank you! Saved your ${stars}/5 rating to Firebase.`);
      if (setStatusMessage) {
        setStatusMessage(`Rated ${stars}/5 stars!`);
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `app_config/rating_${staffId}`);
      } catch {
        setErrorMsg('Could not submit rating right now.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const ratingLabel =
    stars === 5
      ? 'Excellent! Love A1 MOBILES ERP'
      : stars === 4
        ? 'Great experience'
        : stars === 3
          ? 'Good, room to improve'
          : stars === 2
            ? 'Needs improvements'
            : 'Poor experience';

  return (
    <SettingsSubpageShell
      title="Rate App"
      subtitle="Share feedback on A1 MOBILES ERP"
      onBack={onBack}
      headerIcon={<Star size={68} strokeWidth={1.5} />}
      loading={isLoading}
      errorMessage={errorMsg}
      successMessage={successMsg}
    >
      <form
        onSubmit={handleSubmit}
        style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
        className="bg-white/88 border border-white rounded-[24px] p-5 shadow-[0_8px_24px_rgba(244,114,182,0.10)] space-y-4 text-center"
      >
        <div className="w-12 h-12 rounded-2xl bg-[#FFE4E9] text-[#E30613] flex items-center justify-center mx-auto">
          <Heart size={22} className="fill-[#E30613]" />
        </div>

        <div>
          <h2 className="text-[16px] font-black text-[#0F172A]">How are we doing?</h2>
          <p className="text-[11.5px] font-semibold text-[#E30613] mt-0.5">{ratingLabel}</p>
        </div>

        <div className="flex items-center justify-center gap-2.5 py-1">
          {[1, 2, 3, 4, 5].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStars(s)}
              className="p-1 transition-transform hover:scale-110 active:scale-95 cursor-pointer"
              aria-label={`Rate ${s} stars`}
            >
              <Star
                size={34}
                className={s <= stars ? 'text-amber-400 fill-amber-400 drop-shadow-xs' : 'text-slate-200'}
              />
            </button>
          ))}
        </div>

        <div className="text-left space-y-1.5">
          <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">
            What do you like most?
          </label>
          <div className="flex flex-wrap gap-1.5">
            {EXPERIENCE_TAGS.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#E30613] text-white border-[#E30613] shadow-2xs'
                      : 'bg-white text-slate-600 border-rose-100 hover:bg-rose-50'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-left">
          <label className="text-[10.5px] font-black uppercase text-slate-500 pl-1">
            Additional Comments (Optional)
          </label>
          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share suggestions or feature requests..."
            className="w-full px-3.5 py-2.5 bg-white border border-rose-100 rounded-2xl text-[12.5px] font-medium text-[#0F172A] mt-1 focus:outline-none focus:ring-2 focus:ring-[#E30613]/25"
          />
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="w-full py-3 bg-gradient-to-r from-[#FF2D55] to-[#E30613] text-white font-extrabold text-[13px] rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
          <span>{isSaving ? 'Submitting Rating...' : 'Submit Rating'}</span>
        </button>
      </form>
    </SettingsSubpageShell>
  );
};
