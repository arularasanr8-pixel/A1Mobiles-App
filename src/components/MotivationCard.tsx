import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Transaction } from '../App';

export interface MotivationQuote {
  quote: string;
  author: string;
  encouragement: string;
}

export const MOTIVATION_QUOTES: MotivationQuote[] = [
  {
    quote: 'Today is a great day to serve our customers with a warm smile.',
    author: 'A1 Mobiles Daily Mission',
    encouragement: 'Every customer interaction is a chance to build trust! 🌟',
  },
  {
    quote: 'Quality is not an act, it is a habit.',
    author: 'Aristotle',
    encouragement: 'Deliver perfection in every mobile repair today! 🔧',
  },
  {
    quote: 'Small daily improvements over time lead to stunning results.',
    author: 'Robin Sharma',
    encouragement: 'Take pride in every small task you accomplish! 🚀',
  },
  {
    quote: 'The secret of getting ahead is getting started.',
    author: 'Mark Twain',
    encouragement: 'Start your shift with full energy and passion! ⚡',
  },
  {
    quote: 'Customer satisfaction is worthless. Customer loyalty is priceless.',
    author: 'Jeffrey Gitomer',
    encouragement: 'Delight every customer who walks into the shop! 💫',
  },
  {
    quote: 'Your work is going to fill a large part of your life, love what you do.',
    author: 'Steve Jobs',
    encouragement: 'Craftsmanship and care make the difference! 🛠️',
  },
  {
    quote: 'Opportunities don’t happen. You create them.',
    author: 'Chris Grosser',
    encouragement: 'Turn every inquiry into a happy, returning customer! 🎯',
  },
  {
    quote: 'Alone we can do so little; together we can do so much.',
    author: 'Helen Keller',
    encouragement: 'Support your teammates and celebrate wins together! 🤝',
  },
  {
    quote: 'Do what you do so well that they will want to see it again.',
    author: 'Walt Disney',
    encouragement: 'Aim for five-star service on every single repair! ⭐',
  },
  {
    quote: 'Excellence happens when you try each day to be better than yesterday.',
    author: 'John Wooden',
    encouragement: 'You have the power to make today extraordinary! 🏆',
  },
  {
    quote: 'Be the standard of quality. Some people aren’t used to an environment where excellence is expected.',
    author: 'Steve Jobs',
    encouragement: 'Raise the bar with exceptional repair quality! ✨',
  },
  {
    quote: 'It always seems impossible until it’s done.',
    author: 'Nelson Mandela',
    encouragement: 'Tackle tough repairs with patience and confidence! 💡',
  },
  {
    quote: 'The only limit to our realization of tomorrow will be our doubts of today.',
    author: 'Franklin D. Roosevelt',
    encouragement: 'Believe in your skill and give 100% effort! 🌿',
  },
  {
    quote: 'Hard work beats talent when talent doesn’t work hard.',
    author: 'Tim Notke',
    encouragement: 'Your dedication keeps the shop running strong! 💪',
  },
  {
    quote: 'Patience and persistence have a magical effect before which difficulties disappear.',
    author: 'John Quincy Adams',
    encouragement: 'Take on challenging tasks with a calm mind! 🧘',
  },
  {
    quote: 'Act as if what you do makes a difference. It does.',
    author: 'William James',
    encouragement: 'Your contribution is vital to the entire team! 💖',
  },
  {
    quote: 'Energy and persistence conquer all things.',
    author: 'Benjamin Franklin',
    encouragement: 'Keep your positive momentum going strong all day! ⚡',
  },
  {
    quote: 'Precision repair, fast delivery & 100% happy customer satisfaction.',
    author: 'A1 Mobiles Standard',
    encouragement: 'Hit today’s sales & delivery targets with excellence! ⚡',
  },
];

/**
 * Calculates a unique, deterministic quote index for each calendar date.
 */
export const getDailyQuoteIndex = (quotesCount: number): number => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const date = now.getDate();
  const dayNumber = Math.floor(Date.UTC(year, month, date) / (1000 * 60 * 60 * 24));
  return ((dayNumber % quotesCount) + quotesCount) % quotesCount;
};

interface MotivationCardProps {
  onNavigate?: (tab: string) => void;
  todaySalesValue?: number;
  salesTarget?: number;
  transactions?: Transaction[];
}

export const MotivationCard: React.FC<MotivationCardProps> = React.memo(({
  onNavigate,
  todaySalesValue = 0,
  salesTarget = 10000,
  transactions = [],
}) => {
  const [quoteIndex, setQuoteIndex] = useState(() => getDailyQuoteIndex(MOTIVATION_QUOTES.length));
  const [currentSlide, setCurrentSlide] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const autoPlayTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Sync daily quote if date changes while app is open
  useEffect(() => {
    const dailyIdx = getDailyQuoteIndex(MOTIVATION_QUOTES.length);
    setQuoteIndex(dailyIdx);
  }, []);

  const currentQuote = MOTIVATION_QUOTES[quoteIndex] || MOTIVATION_QUOTES[0];

  // Slide 2 Performance Calculations
  const targetVal = salesTarget > 0 ? salesTarget : 10000;
  const achievedVal = todaySalesValue;
  const remainingVal = Math.max(0, targetVal - achievedVal);
  const progressPct = Math.min(100, Math.round((achievedVal / targetVal) * 100));

  // Slide 3 Service Focus Calculations (100% Real Live Service Data)
  const serviceStats = useMemo(() => {
    const serviceTxns = transactions.filter((t: any) => {
      // Exclude pure sale transactions
      if (
        t.type === 'sale' ||
        t.isSale ||
        (t.id && (String(t.id).toUpperCase().startsWith('INV') || String(t.id).toUpperCase().startsWith('ORD')))
      ) {
        return false;
      }
      const cat = String(t.category || '').toLowerCase();
      const type = String(t.serviceType || t.type || '').toLowerCase();
      const id = String(t.id || '').toLowerCase();
      const srvId = String(t.serviceJobId || '').toLowerCase();
      return (
        cat === 'service' ||
        cat === 'repair' ||
        type === 'service' ||
        type === 'repair' ||
        id.startsWith('srv') ||
        id.startsWith('ser') ||
        id.startsWith('js') ||
        id.startsWith('job') ||
        id.startsWith('sv') ||
        srvId.startsWith('srv') ||
        srvId.startsWith('sv') ||
        Boolean(t.isService)
      );
    });

    const pendingItems: any[] = [];
    const inProgressItems: any[] = [];
    const readyItems: any[] = [];

    serviceTxns.forEach((t: any) => {
      const s = String(t.currentStatus || t.status || t.serviceStatus || '').toLowerCase().trim();
      // Exclude finished / delivered / failed services from active workload
      if (
        s.includes('fail') ||
        s.includes('unrepair') ||
        s.includes('cancel') ||
        s.includes('reject') ||
        s.includes('deliver') ||
        s.includes('collected') ||
        s.includes('hand')
      ) {
        return;
      }

      if (s.includes('ready') || (s.includes('complete') && !s.includes('deliver'))) {
        readyItems.push(t);
      } else if (
        s.includes('repair') ||
        s.includes('in progress') ||
        s.includes('in_progress') ||
        s.includes('working') ||
        s.includes('progress') ||
        s.includes('wip')
      ) {
        inProgressItems.push(t);
      } else {
        // Pending or checking
        pendingItems.push(t);
      }
    });

    // Active live workload: show In Progress (current work) and Pending first, then Ready
    const activeWorkload = [...inProgressItems, ...pendingItems, ...readyItems];

    const previewList = activeWorkload.slice(0, 4).map((item) => {
      const s = String(item.currentStatus || item.status || item.serviceStatus || '').toLowerCase().trim();
      let statusLabel = 'Pending';
      let statusBadgeClass = 'bg-amber-50 text-amber-700 border-amber-200';

      if (s.includes('ready') || (s.includes('complete') && !s.includes('deliver'))) {
        statusLabel = 'Ready';
        statusBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
      } else if (
        s.includes('repair') ||
        s.includes('in progress') ||
        s.includes('in_progress') ||
        s.includes('working') ||
        s.includes('progress') ||
        s.includes('wip')
      ) {
        statusLabel = 'In Progress';
        statusBadgeClass = 'bg-blue-50 text-blue-700 border-blue-200';
      }

      const brand = item.brand ? String(item.brand).trim() : '';
      const model = item.model || item.deviceModel || item.description || 'Device';
      const deviceTitle = brand && !model.toLowerCase().includes(brand.toLowerCase())
        ? `${brand} ${model}`
        : model;

      const complaint = item.customerComplaint || item.problem || item.complaint || item.description || 'Service Work';

      return {
        id: item.id || '',
        deviceTitle,
        complaint,
        statusLabel,
        statusBadgeClass,
        customerName: item.customerName || 'Walk-in',
      };
    });

    return {
      totalActive: activeWorkload.length,
      pendingCount: pendingItems.length,
      inProgressCount: inProgressItems.length,
      readyCount: readyItems.length,
      previewList,
    };
  }, [transactions]);

  const totalSlides = 3;

  // 5 seconds auto slide transition (5000ms)
  const nextSlide = useCallback(() => {
    setSlideDirection(1);
    setCurrentSlide((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const goToSlide = (idx: number) => {
    setSlideDirection(idx > currentSlide ? 1 : -1);
    setCurrentSlide(idx);
    resetAutoPlay();
  };

  const resetAutoPlay = useCallback(() => {
    if (autoPlayTimerRef.current) {
      clearInterval(autoPlayTimerRef.current);
    }
    autoPlayTimerRef.current = setInterval(() => {
      nextSlide();
    }, 5000); // exactly 5 seconds interval
  }, [nextSlide]);

  useEffect(() => {
    resetAutoPlay();
    return () => {
      if (autoPlayTimerRef.current) {
        clearInterval(autoPlayTimerRef.current);
      }
    };
  }, [resetAutoPlay]);

  return (
    <div
      id="daily-motivation-card"
      style={{
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
      }}
      className="w-full max-w-[400px] mx-auto rounded-[24px] p-3.5 bg-white/65 backdrop-blur-2xl border border-white/90 shadow-[0_12px_36px_rgba(255,182,193,0.28),0_2px_8px_rgba(0,0,0,0.02),inset_0_1px_2px_rgba(255,255,255,0.95)] flex flex-col select-none relative overflow-hidden group transition-all contain-paint"
      title="Tap to switch slide (Auto-slides every 5s)"
    >
      {/* ========================================================================= */}
      {/* SLIDE 1 EXCLUSIVE BACKGROUND IMAGE (assets/thback.png / /thback.png)     */}
      {/* IMPORTANT: Rendered ONLY when Slide 1 is active; disappears on 2 & 3     */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {currentSlide === 0 && (
          <motion.div
            key="slide-1-bg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="absolute inset-0 pointer-events-none overflow-hidden rounded-[24px] z-0"
          >
            <img
              src="/thback.png"
              alt="Daily Motivation Mountain Background"
              className="w-full h-full object-cover object-center opacity-45"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
            />
            {/* Soft frosted gradient overlay so typography remains 100% crisp and readable */}
            <div className="absolute inset-0 bg-gradient-to-r from-white/85 via-white/55 to-white/30" />
            <div className="absolute -top-10 -left-10 w-36 h-36 bg-[#FF2D55]/12 rounded-full blur-2xl" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Ambient Glow for Slide 2 & 3 (Pure Glassmorphic) */}
      {currentSlide === 1 && (
        <div className="absolute -top-10 -left-10 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl pointer-events-none transition-all duration-500" />
      )}
      {currentSlide === 2 && (
        <div className="absolute -top-10 -left-10 w-36 h-36 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none transition-all duration-500" />
      )}

      {/* ========================================================= */}
      {/* 1. HEADER ROW: BADGE + TITLE + 3 SLIDE INDICATOR DOTS     */}
      {/* ========================================================= */}
      <div className="flex items-center justify-between gap-2 mb-2 relative z-10">
        {/* Left: Icon Squircle + Slide Title */}
        <div className="flex items-center gap-2 min-w-0">
          {currentSlide === 0 && (
            <div
              style={{ width: '32px', height: '32px' }}
              className="rounded-[10px] bg-white/85 backdrop-blur-md border border-pink-100 shadow-[0_2px_8px_rgba(255,45,117,0.12)] flex items-center justify-center text-[#FF2D55] shrink-0"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 2v4" />
                <path d="m4.93 10.93 2.83-2.83" />
                <path d="M2 18h2" />
                <path d="M20 18h2" />
                <path d="m19.07 10.93-2.83-2.83" />
                <path d="M22 22H2" />
                <path d="M8 18a4 4 0 0 1 8 0" />
              </svg>
            </div>
          )}

          {currentSlide === 1 && (
            <div
              style={{ width: '32px', height: '32px' }}
              className="rounded-[10px] bg-amber-50/95 backdrop-blur-md border border-amber-200 shadow-[0_2px_8px_rgba(245,158,11,0.15)] flex items-center justify-center text-amber-600 shrink-0"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
                <polyline points="16 7 22 7 22 13" />
              </svg>
            </div>
          )}

          {currentSlide === 2 && (
            <div
              style={{ width: '32px', height: '32px' }}
              className="rounded-[10px] bg-emerald-50/95 backdrop-blur-md border border-emerald-200 shadow-[0_2px_8px_rgba(16,185,129,0.15)] flex items-center justify-center text-emerald-600 shrink-0"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
              </svg>
            </div>
          )}

          <div className="min-w-0">
            <h3 className="text-[14px] font-black text-[#0F172A] tracking-tight leading-tight">
              {currentSlide === 0 && 'Daily Motivation'}
              {currentSlide === 1 && "Today's Progress"}
              {currentSlide === 2 && 'Service Focus'}
            </h3>
          </div>
        </div>

        {/* Right: 3 Slide Navigation Dots with 5s animated bar */}
        <div className="flex items-center gap-1.5 pr-0.5">
          {[0, 1, 2].map((idx) => {
            const isActive = idx === currentSlide;
            return (
              <button
                key={idx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToSlide(idx);
                }}
                className={`relative h-2 rounded-full transition-all duration-300 cursor-pointer overflow-hidden ${
                  isActive ? 'w-5 bg-[#FF2D55]' : 'w-2 bg-slate-300/80 hover:bg-slate-400'
                }`}
                title={`Slide ${idx + 1} of 3`}
                aria-label={`Go to slide ${idx + 1}`}
              >
                {isActive && (
                  <motion.div
                    key={`bar-${currentSlide}`}
                    initial={{ width: '0%' }}
                    animate={{ width: '100%' }}
                    transition={{ duration: 5, ease: 'linear' }}
                    className="absolute inset-0 bg-white/40"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. MAIN SLIDE CONTENT CONTAINER                           */}
      {/* ========================================================= */}
      <div 
        className="min-h-[76px] relative z-10 px-1 overflow-hidden my-1 flex flex-col justify-center cursor-pointer"
        onClick={() => {
          nextSlide();
          resetAutoPlay();
        }}
      >
        <AnimatePresence mode="wait" custom={slideDirection}>
          {/* ------------------------------------------------------------- */}
          {/* SLIDE 1: DAILY MOTIVATION (Mountain/Person thback.png bg)     */}
          {/* ------------------------------------------------------------- */}
          {currentSlide === 0 && (
            <motion.div
              key="slide-1"
              custom={slideDirection}
              initial={{ opacity: 0, x: slideDirection > 0 ? 25 : -25 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: slideDirection > 0 ? -25 : 25 }}
              transition={{ duration: 0.35, ease: 'easeInOut' }}
              className="flex flex-col"
            >
              <p className="text-[14.5px] font-black text-[#0F172A] leading-snug tracking-tight">
                <span className="text-[#FF2D55] font-serif mr-0.5 text-[16px]">“</span>
                {currentQuote.quote}
                <span className="text-[#FF2D55] font-serif ml-0.5 text-[16px]">”</span>
              </p>

              <div className="flex items-center gap-1.5 mt-1.5">
                <span className="w-3.5 h-[2px] bg-[#FF2D55] rounded-full inline-block" />
                <span className="text-[11px] font-bold text-slate-500 tracking-tight">
                  {currentQuote.author}
                </span>
                <span className="text-[9.5px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded-md bg-white/80 border border-slate-200/60 text-slate-600 ml-auto">
                  1 / 3
                </span>
              </div>
            </motion.div>
          )}

          {/* ------------------------------------------------------------- */}
          {/* SLIDE 2: TODAY'S PERFORMANCE (Sales Target, Achieved, Rem.)   */}
          {/* ------------------------------------------------------------- */}
          {currentSlide === 1 && (
            <motion.div
              key="slide-2"
              custom={slideDirection}
              initial={{ opacity: 0, x: slideDirection > 0 ? 25 : -25 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: slideDirection > 0 ? -25 : 25 }}
              transition={{ duration: 0.35, ease: 'easeInOut' }}
              className="flex flex-col gap-1.5"
            >
              <div className="grid grid-cols-3 gap-1.5 bg-white/80 backdrop-blur-md rounded-xl p-2 border border-slate-200/60 shadow-2xs">
                <div className="flex flex-col">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Sales Target</span>
                  <span className="text-[12px] font-black text-slate-800">₹{targetVal.toLocaleString()}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[9px] font-bold text-emerald-500 uppercase tracking-wider">Achieved</span>
                  <span className="text-[12px] font-black text-emerald-600">₹{achievedVal.toLocaleString()}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[9px] font-bold text-amber-500 uppercase tracking-wider">Remaining</span>
                  <span className="text-[12px] font-black text-amber-700">₹{remainingVal.toLocaleString()}</span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="flex items-center gap-2 mt-0.5">
                <div className="flex-1 bg-slate-200/80 rounded-full h-2 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 via-rose-500 to-[#FF2D55] rounded-full transition-all duration-700"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-black text-[#FF2D55] shrink-0 font-mono">
                  {progressPct}%
                </span>
                <span className="text-[9.5px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded-md bg-white/80 border border-slate-200/60 text-slate-600 ml-auto">
                  2 / 3
                </span>
              </div>
            </motion.div>
          )}

          {/* ------------------------------------------------------------- */}
          {/* SLIDE 3: SERVICE FOCUS (100% Real Live Service Data)          */}
          {/* ------------------------------------------------------------- */}
          {currentSlide === 2 && (
            <motion.div
              key="slide-3"
              custom={slideDirection}
              initial={{ opacity: 0, x: slideDirection > 0 ? 25 : -25 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: slideDirection > 0 ? -25 : 25 }}
              transition={{ duration: 0.35, ease: 'easeInOut' }}
              className="flex flex-col gap-1.5"
            >
              {/* Header: Live Status Counts (Pending & In-Progress Work) */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* Pending Jobs Count */}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200/90 text-[10px] font-black text-amber-800 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                    <span>{serviceStats.pendingCount} Pending</span>
                  </span>

                  {/* Work In Progress Count */}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-50 border border-blue-200/90 text-[10px] font-black text-blue-800 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse shrink-0" />
                    <span>{serviceStats.inProgressCount} In Progress</span>
                  </span>

                  {/* Ready for Pickup Count */}
                  {serviceStats.readyCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/90 text-[10px] font-black text-emerald-800 shadow-2xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span>{serviceStats.readyCount} Ready</span>
                    </span>
                  )}
                </div>

                <span className="text-[9.5px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded-md bg-white/80 border border-slate-200/60 text-slate-600 shrink-0">
                  3 / 3
                </span>
              </div>

              {/* Live Active Service Work Feed */}
              {serviceStats.previewList.length > 0 ? (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {serviceStats.previewList.map((srv, i) => (
                    <div
                      key={srv.id || i}
                      className="px-2 py-1 rounded-xl bg-white/90 border border-slate-200/80 flex items-center gap-2 shrink-0 shadow-2xs min-w-[145px] max-w-[190px]"
                    >
                      <div className="flex flex-col leading-none min-w-0 flex-1">
                        <span className="text-[10.5px] font-black text-slate-800 truncate">
                          {srv.deviceTitle}
                        </span>
                        <span className="text-[8.5px] font-bold text-slate-500 mt-0.5 truncate">
                          {srv.complaint}
                        </span>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded-md border text-[8px] font-black shrink-0 ${srv.statusBadgeClass}`}>
                        {srv.statusLabel}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 py-1.5 px-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-[10.5px] font-bold text-emerald-800 leading-tight">
                    All services delivered! No pending repairs right now 🎉
                  </span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ========================================================= */}
      {/* 3. BOTTOM PILL / ENCOURAGEMENT FOOTER ROW                 */}
      {/* ========================================================= */}
      <div
        style={{
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        }}
        className="w-full rounded-[14px] p-2 bg-white/70 backdrop-blur-md border border-white/90 shadow-2xs flex items-center gap-2 relative z-10 mt-1 cursor-pointer"
        onClick={() => {
          if (currentSlide === 1 && onNavigate) {
            onNavigate('sales');
          } else if (currentSlide === 2 && onNavigate) {
            onNavigate('service');
          } else {
            nextSlide();
            resetAutoPlay();
          }
        }}
      >
        {/* Left: Icon Indicator */}
        <div className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 shadow-2xs ${
          currentSlide === 0 
            ? 'bg-pink-50 border-pink-100 text-[#FF2D55]' 
            : currentSlide === 1 
              ? 'bg-amber-50 border-amber-200 text-amber-600' 
              : 'bg-emerald-50 border-emerald-200 text-emerald-600'
        }`}>
          {currentSlide === 0 && (
            <svg
              className="w-4 h-4 fill-pink-500/20"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
          )}
          {currentSlide === 1 && (
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
              <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
              <path d="M4 22h16" />
              <path d="M10 14.66V17c0 .55-.45 1-1 1H8v4h8v-4h-1c-.55 0-1-.45-1-1v-2.34" />
              <path d="M6 4h12v5a6 6 0 0 1-12 0V4Z" />
            </svg>
          )}
          {currentSlide === 2 && (
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          )}
        </div>

        {/* Right: Text */}
        <div className="flex-1 min-w-0 pr-0.5">
          <p className="text-[11px] font-bold text-[#1E293B] leading-tight tracking-tight truncate">
            {currentSlide === 0 && currentQuote.encouragement}
            {currentSlide === 1 && (progressPct >= 100 ? 'Sales target achieved today! Outstanding work! 🎉' : 'Push ahead to reach today’s sales goal! ⚡')}
            {currentSlide === 2 && (
              serviceStats.inProgressCount > 0
                ? `${serviceStats.inProgressCount} repairs in progress • ${serviceStats.pendingCount} pending in queue ⚡`
                : serviceStats.pendingCount > 0
                  ? `${serviceStats.pendingCount} pending services waiting for repair ⏳`
                  : serviceStats.readyCount > 0
                    ? `${serviceStats.readyCount} services ready for customer delivery! 📦`
                    : 'All service jobs completed & delivered! Great job! 🌟'
            )}
          </p>
        </div>
      </div>
    </div>
  );
});
