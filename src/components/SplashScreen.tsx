import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Smartphone, Wrench, ShoppingBag, LayoutGrid } from 'lucide-react';
import { triggerHaptic, hapticPatterns } from '../utils/haptics';

interface SplashScreenProps {
  progress: number;
  logoUrl?: string;
  onTap?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  progress,
  logoUrl = '/logo.png',
  onTap,
}) => {
  const hasTriggeredCompletionRef = useRef(false);

  // Gentle tactile vibration when loading completes
  useEffect(() => {
    if (progress >= 100 && !hasTriggeredCompletionRef.current) {
      hasTriggeredCompletionRef.current = true;
      triggerHaptic(hapticPatterns.completion);
    } else if (progress < 50) {
      hasTriggeredCompletionRef.current = false;
    }
  }, [progress]);

  const handleInteraction = (e: React.MouseEvent<HTMLDivElement>) => {
    triggerHaptic(hapticPatterns.light);
    if (onTap) {
      onTap(e);
    }
  };

  return (
    <motion.div
      key="a1-luxury-splash"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02, filter: 'blur(4px)' }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      onClick={handleInteraction}
      id="splash-screen-container"
      className="fixed inset-0 z-50 w-full h-full flex justify-center items-center select-none overflow-hidden cursor-pointer app-unified-bg bg-[#FFF0F5]"
    >
      <div className="w-full max-w-[430px] h-full flex flex-col justify-between items-center select-none overflow-hidden app-unified-bg relative shadow-2xl">
      {/* ========================================================= */}
      {/* 1. BACKGROUND AMBIENT LUXURY GLASS & LIGHTING LAYERS      */}
      {/* ========================================================= */}

      {/* Top Central Light Aura */}
      <div 
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[420px] h-[360px] pointer-events-none -z-10"
        style={{
          background: 'radial-gradient(ellipse at 50% 20%, rgba(255, 255, 255, 0.25) 0%, rgba(255, 255, 255, 0) 65%)',
        }}
      />

      {/* Top-Left Pinstripe Light Streaks (as in reference image) */}
      <div className="absolute top-0 left-4 w-12 h-64 pointer-events-none opacity-45 flex gap-2 -z-10">
        <div className="w-[1.5px] h-48 bg-gradient-to-b from-white/90 via-white/40 to-transparent" />
        <div className="w-[1px] h-56 bg-gradient-to-b from-white/80 via-white/30 to-transparent" />
        <div className="w-[1px] h-40 bg-gradient-to-b from-white/70 via-white/20 to-transparent" />
      </div>

      {/* Large Sweeping Translucent Glass Ribbon (Top-Right across center) */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 1.1, ease: 'easeOut' }}
        className="absolute -top-16 -right-16 w-[360px] h-[480px] pointer-events-none -z-10"
      >
        <svg viewBox="0 0 400 500" className="w-full h-full" fill="none">
          <path
            d="M260 -20C380 90 390 280 280 390C200 470 80 430 -20 380"
            stroke="rgba(255, 255, 255, 0.75)"
            strokeWidth="1.5"
            fill="url(#glass-ribbon-grad)"
          />
          <defs>
            <linearGradient id="glass-ribbon-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.38" />
              <stop offset="60%" stopColor="#FFE0EB" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#FFCCD9" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </motion.div>

      {/* Left Glass Curve Ribbon */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 1.1, ease: 'easeOut' }}
        className="absolute top-36 -left-20 w-[240px] h-[320px] pointer-events-none -z-10"
      >
        <svg viewBox="0 0 240 320" className="w-full h-full" fill="none">
          <path
            d="M0 40C90 70 140 160 100 250C70 310 0 320 -30 320"
            stroke="rgba(255, 255, 255, 0.65)"
            strokeWidth="1.2"
            fill="url(#left-glass-grad)"
          />
          <defs>
            <linearGradient id="left-glass-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </motion.div>

      {/* Subtle Bottom Ambient Pink Glass Wave */}
      <div className="absolute bottom-0 left-0 right-0 h-72 pointer-events-none -z-10 overflow-hidden">
        <svg viewBox="0 0 500 240" preserveAspectRatio="none" className="w-full h-full opacity-60">
          <path
            d="M-20 180Q140 90 280 160T520 110L520 260L-20 260Z"
            fill="url(#bottom-ambient-wave)"
          />
          <defs>
            <linearGradient id="bottom-ambient-wave" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFCCD9" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#FFA6C2" stopOpacity="0.45" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Floating Translucent Soft Glass Bubbles */}
      <div className="absolute top-[28%] left-[10%] w-10 h-10 rounded-full bg-white/25 border border-white/50 backdrop-blur-sm pointer-events-none -z-10" />
      <div className="absolute top-[38%] right-[12%] w-7 h-7 rounded-full bg-white/20 border border-white/40 backdrop-blur-sm pointer-events-none -z-10" />

      {/* ========================================================= */}
      {/* 2. TOP BRAND MESSAGE (LEFT & RIGHT)                       */}
      {/* ========================================================= */}
      <div className="w-full max-w-[420px] px-6 pt-10 sm:pt-12 flex justify-between items-start z-20 pointer-events-none">
        {/* Top-Left: SALES / SERVICE / ACCESSORIES / SOLUTIONS */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.15 }}
          className="flex flex-col items-start text-left"
        >
          <div className="text-[9.5px] sm:text-[10.5px] font-semibold tracking-[0.24em] text-[#7B6A78] uppercase leading-[1.65]">
            SALES<br />
            SERVICE<br />
            ACCESSORIES<br />
            SOLUTIONS
          </div>
          {/* Subtle Pink Accent Line below SOLUTIONS */}
          <div className="w-6 h-[1.8px] bg-[#FF0066] mt-2 rounded-full shadow-[0_0_6px_rgba(255,0,102,0.6)]" />
        </motion.div>

        {/* Top-Right: More Than Mobiles (Handwritten Script) */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="flex flex-col items-end text-right"
        >
          <div className="relative transform rotate-[-4deg]">
            <span
              style={{ fontFamily: "'Caveat', cursive" }}
              className="text-[25px] sm:text-[27px] font-bold text-[#9D1D50] leading-[1.05] block tracking-wide select-none drop-shadow-[0_1px_2px_rgba(255,255,255,0.6)]"
            >
              More<br />Than<br />Mobiles
            </span>
            {/* Expressive handwritten underline flourish */}
            <svg 
              className="w-[72px] h-[10px] mt-0.5 ml-auto text-[#FF0066]" 
              viewBox="0 0 72 10" 
              fill="none"
            >
              <path 
                d="M2 4C20 8.5 52 8.5 70 2" 
                stroke="#FF0066" 
                strokeWidth="2.2" 
                strokeLinecap="round" 
              />
            </svg>
          </div>
        </motion.div>
      </div>

      {/* ========================================================= */}
      {/* 3. CENTER LOGO, IDENTITY & LOADING SECTION                */}
      {/* ========================================================= */}
      <div className="w-full max-w-[420px] flex-1 flex flex-col justify-center items-center px-4 relative z-20 -mt-2">
        
        {/* Premium Glassmorphic Squircle Container */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
          className="relative flex items-center justify-center pointer-events-none"
        >
          {/* Soft Pink Ambient Glow halo behind container */}
          <div 
            className="absolute -inset-4 rounded-[48px] pointer-events-none -z-10"
            style={{
              background: 'radial-gradient(circle, rgba(255, 0, 102, 0.32) 0%, rgba(255, 45, 120, 0.14) 55%, transparent 75%)',
              filter: 'blur(20px)',
            }}
          />

          {/* Squircle Glass Box (148×148px) */}
          <div
            style={{
              width: '148px',
              height: '148px',
              borderRadius: '38px',
              background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.38) 55%, rgba(255, 240, 246, 0.48) 100%)',
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
              border: '1.5px solid rgba(255, 255, 255, 0.95)',
              boxShadow: '0 16px 38px rgba(255, 0, 102, 0.24), 0 4px 14px rgba(255, 255, 255, 0.85), inset 0 2px 4px rgba(255, 255, 255, 0.95), inset 0 -2px 6px rgba(255, 182, 193, 0.4)',
            }}
            className="relative flex items-center justify-center overflow-hidden"
          >
            {/* Top-Left Glossy Specular Highlight */}
            <div 
              className="absolute top-1 left-2 right-2 h-[46%] rounded-t-[34px] pointer-events-none"
              style={{
                background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.85) 0%, rgba(255, 255, 255, 0.3) 60%, rgba(255, 255, 255, 0) 100%)',
              }}
            />

            {/* Specular Edge Sparkle */}
            <div className="absolute top-1.5 left-4 w-3 h-1.5 rounded-full bg-white/90 blur-[0.5px] pointer-events-none" />

            {/* Existing A1 Mobiles Logo Asset */}
            <img
              src={logoUrl}
              alt="A1 MOBILES Logo"
              className="w-[110px] h-auto max-h-[110px] object-contain select-none relative z-10 drop-shadow-[0_4px_12px_rgba(255,0,102,0.18)]"
              referrerPolicy="no-referrer"
            />
          </div>
        </motion.div>

        {/* Brand Name: A1 MOBILES */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4 }}
          className="text-center mt-6"
        >
          <div className="flex items-center justify-center tracking-tight">
            <span 
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              className="text-[26px] sm:text-[28px] font-[900] text-[#FF0066] drop-shadow-[0_2px_8px_rgba(255,0,102,0.25)]"
            >
              A1
            </span>
            <span 
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              className="text-[26px] sm:text-[28px] font-[900] text-[#0A1629] ml-2"
            >
              MOBILES
            </span>
          </div>

          {/* Subtitle: Mobile Shop Management */}
          <p 
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            className="text-[13px] font-semibold text-[#53627B] tracking-[0.14em] text-center mt-1.5 select-none"
          >
            Mobile Shop Management
          </p>

          {/* Tagline: SMARTER | FASTER | EASIER */}
          <div className="flex items-center justify-center gap-3 mt-3.5 select-none">
            <span className="text-[10px] sm:text-[10.5px] font-extrabold tracking-[0.22em] text-[#55657E] uppercase">
              SMARTER
            </span>
            <span className="text-[#FF0066] font-light text-xs opacity-90">|</span>
            <span className="text-[10px] sm:text-[10.5px] font-extrabold tracking-[0.22em] text-[#55657E] uppercase">
              FASTER
            </span>
            <span className="text-[#FF0066] font-light text-xs opacity-90">|</span>
            <span className="text-[10px] sm:text-[10.5px] font-extrabold tracking-[0.22em] text-[#55657E] uppercase">
              EASIER
            </span>
          </div>
        </motion.div>

        {/* ======================================================= */}
        {/* PREMIUM HORIZONTAL PROGRESS BAR                         */}
        {/* ======================================================= */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.55 }}
          className="w-full flex flex-col items-center mt-8 select-none"
        >
          {/* Progress Capsule Track */}
          <div 
            style={{
              width: '210px',
              height: '7px',
              backgroundColor: 'rgba(255, 209, 224, 0.8)',
              borderRadius: '9999px',
              border: '1px solid rgba(255, 255, 255, 0.85)',
              boxShadow: 'inset 0 1px 2px rgba(0, 0, 0, 0.08), 0 2px 6px rgba(255, 255, 255, 0.65)',
            }}
            className="p-[1px] relative overflow-hidden"
          >
            {/* Bright Magenta Progress Fill */}
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: `${Math.max(12, Math.min(100, progress))}%` }}
              transition={{ ease: [0.16, 1, 0.3, 1], duration: 0.3 }}
              style={{
                background: 'linear-gradient(90deg, #E6005C 0%, #FF0066 50%, #FF2E93 100%)',
                boxShadow: '0 0 12px rgba(255, 0, 102, 0.85), 0 0 4px #FF2E93',
              }}
              className="h-full rounded-full relative overflow-hidden"
            >
              {/* Animated Specular Light Shimmer Streak */}
              <motion.div
                animate={{
                  x: ['-120%', '240%'],
                }}
                transition={{
                  repeat: Infinity,
                  duration: 1.5,
                  ease: 'easeInOut',
                }}
                className="absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/80 to-transparent skew-x-12 pointer-events-none"
              />
            </motion.div>
          </div>

          {/* Loading... text */}
          <p className="text-[11px] font-medium text-[#707F96] tracking-wider mt-2.5">
            Loading...
          </p>
        </motion.div>
      </div>

      {/* ========================================================= */}
      {/* 4. RIGHT-SIDE DECORATIVE GLASS PANEL (BUY, SERVICE, ETC.) */}
      {/* ========================================================= */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.9, delay: 0.3 }}
        style={{
          background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.42) 0%, rgba(255, 255, 255, 0.22) 100%)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderLeft: '1px solid rgba(255, 255, 255, 0.85)',
          borderTop: '1px solid rgba(255, 255, 255, 0.85)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.65)',
          boxShadow: '0 8px 24px rgba(255, 182, 193, 0.25)',
        }}
        className="absolute right-0 top-1/2 -translate-y-[12%] z-20 flex flex-col items-center gap-3 py-3.5 px-2.5 rounded-l-[22px] pointer-events-none select-none"
      >
        <div className="flex flex-col items-center">
          <Smartphone size={13} className="text-[#6D7D96] stroke-[1.8]" />
          <span className="text-[7.5px] font-bold tracking-widest text-[#6D7D96] mt-0.5 uppercase">
            BUY
          </span>
        </div>
        <div className="flex flex-col items-center">
          <Wrench size={13} className="text-[#6D7D96] stroke-[1.8]" />
          <span className="text-[7.5px] font-bold tracking-widest text-[#6D7D96] mt-0.5 uppercase">
            SERVICE
          </span>
        </div>
        <div className="flex flex-col items-center">
          <ShoppingBag size={13} className="text-[#6D7D96] stroke-[1.8]" />
          <span className="text-[7.5px] font-bold tracking-widest text-[#6D7D96] mt-0.5 uppercase">
            ACCESSORIES
          </span>
        </div>
        <div className="flex flex-col items-center">
          <LayoutGrid size={13} className="text-[#6D7D96] stroke-[1.8]" />
          <span className="text-[7.5px] font-bold tracking-widest text-[#6D7D96] mt-0.5 uppercase">
            AND MORE
          </span>
        </div>
      </motion.div>

      {/* ========================================================= */}
      {/* 5. BOTTOM-LEFT METALLIC SMARTPHONE VISUAL (VECTOR ART)    */}
      {/* ========================================================= */}
      <div className="absolute -bottom-6 -left-12 w-64 h-56 pointer-events-none z-10 overflow-visible select-none">
        <svg 
          viewBox="0 0 280 240" 
          className="w-full h-full drop-shadow-[0_16px_28px_rgba(230,120,150,0.35)]" 
          fill="none"
        >
          <defs>
            {/* Metallic Pink Phone Body Gradient */}
            <linearGradient id="phone-body-grad" x1="20%" y1="0%" x2="90%" y2="100%">
              <stop offset="0%" stopColor="#FFF0F5" />
              <stop offset="25%" stopColor="#F8C2D2" />
              <stop offset="65%" stopColor="#E599B0" />
              <stop offset="100%" stopColor="#D4829A" />
            </linearGradient>

            {/* Polished Chamfer Bezel Gradient */}
            <linearGradient id="phone-bezel-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="35%" stopColor="#FAD4E0" />
              <stop offset="70%" stopColor="#E592AA" />
              <stop offset="100%" stopColor="#FFFFFF" />
            </linearGradient>

            {/* Camera Island Gradient */}
            <linearGradient id="camera-island-grad" x1="10%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#FFEBF2" />
              <stop offset="50%" stopColor="#F5B8CB" />
              <stop offset="100%" stopColor="#DF8FA6" />
            </linearGradient>

            {/* Lens Outer Metallic Rim */}
            <linearGradient id="lens-rim-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="50%" stopColor="#C97E96" />
              <stop offset="100%" stopColor="#FFFFFF" />
            </linearGradient>

            {/* Lens Dark Glass Reflection */}
            <radialGradient id="lens-glass-grad" cx="40%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#2A2A38" />
              <stop offset="60%" stopColor="#12121A" />
              <stop offset="100%" stopColor="#08080C" />
            </radialGradient>
          </defs>

          {/* Main Angled Smartphone Corner */}
          <g transform="rotate(22 140 120)">
            {/* Phone Base Body */}
            <rect
              x="20"
              y="20"
              width="180"
              height="240"
              rx="38"
              fill="url(#phone-body-grad)"
              stroke="url(#phone-bezel-grad)"
              strokeWidth="2.8"
            />

            {/* Polished Glass Back Gloss Reflection Streak */}
            <path
              d="M30 45 Q110 30 185 85 L180 135 Q100 80 25 95 Z"
              fill="rgba(255, 255, 255, 0.45)"
              style={{ mixBlendMode: 'overlay' }}
            />

            {/* Camera Module Island Plateau */}
            <g filter="drop-shadow(0 4px 8px rgba(180, 70, 100, 0.28))">
              <rect
                x="38"
                y="38"
                width="64"
                height="124"
                rx="30"
                fill="url(#camera-island-grad)"
                stroke="rgba(255, 255, 255, 0.85)"
                strokeWidth="1.6"
              />

              {/* Camera Lens 1 (Top) */}
              <g transform="translate(70, 68)">
                {/* Outer metallic ring */}
                <circle cx="0" cy="0" r="21" fill="url(#lens-rim-grad)" stroke="#FFFFFF" strokeWidth="1" />
                {/* Inner dark aperture */}
                <circle cx="0" cy="0" r="16.5" fill="url(#lens-glass-grad)" />
                {/* Blue-violet optics reflection */}
                <circle cx="-3" cy="-3" r="11" fill="rgba(66, 133, 244, 0.18)" />
                {/* Specular White Dot Glint */}
                <circle cx="-5" cy="-5" r="2.8" fill="#FFFFFF" opacity="0.9" />
                <circle cx="5" cy="5" r="1.5" fill="#FFFFFF" opacity="0.45" />
              </g>

              {/* Camera Lens 2 (Bottom) */}
              <g transform="translate(70, 128)">
                {/* Outer metallic ring */}
                <circle cx="0" cy="0" r="21" fill="url(#lens-rim-grad)" stroke="#FFFFFF" strokeWidth="1" />
                {/* Inner dark aperture */}
                <circle cx="0" cy="0" r="16.5" fill="url(#lens-glass-grad)" />
                {/* Optics reflection */}
                <circle cx="-3" cy="-3" r="11" fill="rgba(220, 38, 127, 0.18)" />
                {/* Specular White Dot Glint */}
                <circle cx="-5" cy="-5" r="2.8" fill="#FFFFFF" opacity="0.9" />
                <circle cx="5" cy="5" r="1.5" fill="#FFFFFF" opacity="0.45" />
              </g>

              {/* Flash / Microphone dot */}
              <circle cx="50" cy="98" r="3.2" fill="#FFEAA7" stroke="rgba(255,255,255,0.7)" strokeWidth="0.8" />
            </g>
          </g>
        </svg>
      </div>

      {/* ========================================================= */}
      {/* 6. BOTTOM-RIGHT DEPTH-OF-FIELD BOKEH PETAL FLOURISH       */}
      {/* ========================================================= */}
      <div className="absolute -bottom-8 -right-6 w-40 h-44 pointer-events-none z-10 overflow-hidden select-none">
        <svg viewBox="0 0 160 180" className="w-full h-full opacity-65" style={{ filter: 'blur(3px)' }}>
          <path
            d="M90 170 C60 130 50 80 80 40 C110 0 150 20 160 60 C170 100 130 150 90 170 Z"
            fill="url(#petal-grad-1)"
          />
          <path
            d="M120 180 C90 150 80 110 110 70 C130 45 160 60 165 90 C170 130 145 165 120 180 Z"
            fill="url(#petal-grad-2)"
          />
          <defs>
            <linearGradient id="petal-grad-1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#C93B68" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#7E1538" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id="petal-grad-2" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E65A88" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#9C224B" stopOpacity="0.85" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* ========================================================= */}
      {/* 7. BOTTOM BRANDING & CREDITS FOOTER                       */}
      {/* ========================================================= */}
      <div className="w-full max-w-[420px] px-6 pb-6 sm:pb-8 flex justify-between items-end z-20 pointer-events-none">
        {/* Bottom-Left: TECH / PEOPLE / TRUST */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
          className="text-[9px] sm:text-[9.5px] font-bold text-[#7A6A78] tracking-[0.2em] leading-[1.35] uppercase text-left"
        >
          TECH<br />
          PEOPLE<br />
          TRUST
        </motion.div>

        {/* Bottom-Center: Powered by A1 Mobiles */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4 }}
          className="flex flex-col items-center text-center -mb-0.5"
        >
          <span className="text-[10px] sm:text-[10.5px] font-semibold text-[#4F5D75] tracking-wide">
            Powered by A1 Mobiles
          </span>
          <div className="w-8 h-[2px] bg-[#FF0066] mt-1 rounded-full shadow-[0_0_6px_rgba(255,0,102,0.6)]" />
        </motion.div>

        {/* Bottom-Right: YOUR / ONE STOP / MOBILE SHOP */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
          className="text-[9px] sm:text-[9.5px] font-bold text-[#7A6A78] tracking-[0.2em] leading-[1.35] uppercase text-right"
        >
          YOUR<br />
          ONE STOP<br />
          MOBILE SHOP
        </motion.div>
      </div>
    </div>
  </motion.div>
  );
};
