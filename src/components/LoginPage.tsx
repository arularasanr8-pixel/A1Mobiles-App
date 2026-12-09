/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  User, 
  Lock, 
  Eye, 
  EyeOff, 
  ArrowRight, 
  QrCode, 
  AlertCircle, 
  ShoppingCart, 
  Wrench, 
  ShoppingBag, 
  Check, 
  X, 
  Phone, 
  ShieldCheck,
  ScanLine
} from 'lucide-react';
import {
  UserProfile,
  useAuth,
} from '../context/AuthContext';

interface LoginPageProps {
  onLoginSuccess: (user: UserProfile) => void;
  logoUrl?: string;
  initialStaffId?: string;
  initialRememberMe?: boolean;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  logoUrl = '/logo.png',
  initialStaffId = '',
  initialRememberMe = false
}) => {
  const { loginWithStaffId } = useAuth();
  const [username, setUsername] = useState(initialStaffId);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(initialRememberMe);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modals
  const [showQrModal, setShowQrModal] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanUsername = username.trim();
    if (!cleanUsername) {
      setErrorMessage('Please enter Staff ID');
      return;
    }

    if (!password) {
      setErrorMessage('Please enter password');
      return;
    }

    setIsLoading(true);

    try {
      // Authenticate ONLY via AuthContext Firebase Authentication login function
      // (signInWithEmailAndPassword + Firestore UID, status, role & branch verification)
      const verifiedUser = await loginWithStaffId(cleanUsername, password);

      // Remember Me persistence (store ONLY Staff ID, never password)
      if (rememberMe) {
        try {
          localStorage.setItem(
            'a1_remember_me',
            JSON.stringify({
              staffId: verifiedUser.staffId || verifiedUser.id,
              rememberMe: true,
            })
          );
        } catch (err) {
          console.warn('Failed to save remember_me:', err);
        }
      } else {
        try {
          localStorage.removeItem('a1_remember_me');
        } catch (err) {
          console.warn('Failed to clear remember_me:', err);
        }
      }

      // Complete login
      setIsLoading(false);
      onLoginSuccess(verifiedUser);
    } catch (authErr: any) {
      setIsLoading(false);
      const code = authErr?.code || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-email'
      ) {
        setErrorMessage('Invalid Staff ID or password');
      } else if (code === 'auth/user-disabled') {
        setErrorMessage('Access Denied: User account is disabled.');
      } else if (code === 'auth/too-many-requests') {
        setErrorMessage('Too many failed attempts. Please try again later.');
      } else {
        setErrorMessage(authErr?.message || 'Access Denied: Authentication failed.');
      }
    }
  };

  // Pre-fill Staff ID from QR badge selector (still requires password + Firebase Auth)
  const handleBadgeSelect = (selectedStaffId: string) => {
    setUsername(selectedStaffId);
    setErrorMessage(null);
    setShowQrModal(false);
  };

  return (
    <div className="relative w-full min-h-screen flex flex-col items-center justify-between p-4 sm:p-6 overflow-x-clip select-none font-['Plus_Jakarta_Sans',sans-serif]">


      {/* Floating Glass Ribbons & Decorative Curves */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        {/* Soft Pink Wave SVG 1 */}
        <svg 
          className="absolute -top-12 -left-20 w-[460px] h-[340px] opacity-40" 
          viewBox="0 0 500 400" 
          fill="none"
        >
          <path 
            d="M-50,180 C80,80 260,280 420,140 C520,60 550,220 600,280" 
            stroke="rgba(255, 255, 255, 0.7)" 
            strokeWidth="28" 
            strokeLinecap="round" 
            className="filter blur-[1px]"
          />
          <path 
            d="M-40,240 C100,140 280,330 460,200" 
            stroke="rgba(255, 105, 180, 0.25)" 
            strokeWidth="14" 
            strokeLinecap="round"
          />
        </svg>

        {/* 3D Glossy Pearl Sphere at Top-Right */}
        <div 
          className="absolute top-10 right-4 w-14 h-14 rounded-full shadow-[0_10px_25px_rgba(255,0,102,0.2)] pointer-events-none"
          style={{
            background: 'radial-gradient(circle at 35% 30%, #FFFFFF 0%, #FFD6E8 35%, #FFA8CB 75%, #F472B6 100%)'
          }}
        >
          {/* Specular Highlight */}
          <div className="absolute top-2 left-2.5 w-4 h-2.5 bg-white/90 rounded-full rotate-[-30deg] filter blur-[0.5px]" />
          <div className="absolute bottom-1.5 right-2 w-3 h-3 bg-pink-300/40 rounded-full filter blur-[1px]" />
        </div>

        {/* Bottom Curved Light Ribbon */}
        <svg 
          className="absolute bottom-[-40px] -right-16 w-[420px] h-[300px] opacity-35" 
          viewBox="0 0 450 350" 
          fill="none"
        >
          <path 
            d="M0,220 C120,310 260,120 450,220" 
            stroke="rgba(255, 255, 255, 0.75)" 
            strokeWidth="32" 
            strokeLinecap="round" 
            className="filter blur-[1px]"
          />
        </svg>
      </div>

      {/* Main Container - strictly sized for 400px standard mobile & responsive */}
      <div className="relative z-10 w-full max-w-[400px] mx-auto flex flex-col justify-between min-h-[calc(100dvh-2rem)] h-full py-1 px-0">
        
        {/* ================================================== */}
        {/* 1. TOP BRANDING ROW & SLOGANS */}
        {/* ================================================== */}
        <div className="w-full pt-1 pb-1">
          {/* Top Row: "More Than Mobiles" (left) and "SMART SERVICE..." (right) */}
          <div className="flex items-start justify-between px-1 mb-2">
            {/* Top-Left: Handwritten script */}
            <div className="flex flex-col items-start select-none">
              <span 
                className="font-['Caveat',cursive] text-[21px] text-[#9D1D50] leading-none -rotate-2 transform font-bold tracking-tight"
                style={{ textShadow: '0 1px 2px rgba(255,255,255,0.8)' }}
              >
                More Than Mobiles
              </span>
              {/* Hand-drawn underline flourish */}
              <svg className="w-28 h-2.5 -mt-0.5 text-[#FF0066]" viewBox="0 0 120 12" fill="none">
                <path 
                  d="M2,7 C35,2 75,10 116,4" 
                  stroke="currentColor" 
                  strokeWidth="2" 
                  strokeLinecap="round"
                />
              </svg>
            </div>

            {/* Top-Right: Tracked geometric labels */}
            <div className="flex flex-col items-end text-right select-none pr-0.5">
              <div className="text-[8.5px] font-[800] tracking-[0.2em] text-[#6E5A6C] leading-[1.3] uppercase">
                <div>SMART</div>
                <div>SERVICE</div>
                <div>BETTER</div>
                <div>TOMORROW</div>
              </div>
              <div className="w-6 h-[2px] bg-[#FF0066] mt-1 rounded-full" />
            </div>
          </div>

          {/* Upper-Center: Existing A1 Mobiles Logo */}
          <div className="flex flex-col items-center justify-center text-center mt-1">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.4 }}
              className="relative"
            >
              <img
                src={logoUrl}
                alt="A1 Mobiles Logo"
                className="w-[105px] h-auto object-contain select-none filter drop-shadow-sm"
                referrerPolicy="no-referrer"
              />
            </motion.div>

            {/* A1 MOBILES Title */}
            <h1 className="text-[23px] font-[900] tracking-tight leading-tight mt-1">
              <span className="text-[#FF0066]">A1 </span>
              <span className="text-[#0A1629]">MOBILES</span>
            </h1>

            {/* Subtitle */}
            <p className="text-[12px] font-semibold text-[#5A6E85] tracking-wide mt-0.5">
              Mobile Shop Management
            </p>

            {/* Smarter | Faster | Easier */}
            <div className="flex items-center justify-center text-[9.5px] font-[800] tracking-[0.24em] text-[#55657E] uppercase mt-1">
              <span>SMARTER</span>
              <span className="text-[#FF0066] mx-2 font-black">|</span>
              <span>FASTER</span>
              <span className="text-[#FF0066] mx-2 font-black">|</span>
              <span>EASIER</span>
            </div>
          </div>
        </div>

        {/* ================================================== */}
        {/* 2. MAIN LOGIN GLASS CARD */}
        {/* ================================================== */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="w-full my-2.5"
        >
          <div 
            id="login-glass-card"
            className="w-full rounded-[30px] p-5 sm:p-6 relative overflow-hidden"
            style={{
              background: 'rgba(255, 255, 255, 0.72)',
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
              border: '1.5px solid rgba(255, 255, 255, 0.95)',
              boxShadow: '0 16px 36px rgba(255, 0, 102, 0.12), 0 4px 16px rgba(0, 0, 0, 0.04)'
            }}
          >
            {/* Header in Card */}
            <div className="text-center mb-4 select-none">
              <h2 className="text-[21px] sm:text-[22px] font-[900] text-[#0A1629] tracking-tight flex items-center justify-center gap-1.5">
                <span>Welcome Back</span>
                <span className="text-xl">👋</span>
              </h2>
              <p className="text-[12px] font-medium text-[#64748B] mt-0.5">
                Login to manage your mobile shop
              </p>
            </div>

            {/* Inline Error Message */}
            <AnimatePresence>
              {errorMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -6, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -6, height: 0 }}
                  className="mb-3.5 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-700 text-xs font-semibold flex items-center gap-2 shadow-xs"
                >
                  <AlertCircle size={15} className="text-rose-500 shrink-0" />
                  <span className="flex-1">{errorMessage}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMessage(null)}
                    className="text-rose-400 hover:text-rose-600 cursor-pointer p-0.5"
                  >
                    <X size={13} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-3">
              {/* Username Input Field */}
              <div className="relative">
                <div 
                  className="h-[48px] rounded-full bg-white/70 hover:bg-white/90 focus-within:bg-white border border-white/95 focus-within:border-[#FF0066] focus-within:ring-2 focus-within:ring-[#FF0066]/20 transition-all flex items-center px-4 gap-3 shadow-xs"
                >
                  <User size={18} className="text-[#64748B] shrink-0" />
                  <input
                    id="login-username-input"
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Username"
                    autoComplete="username"
                    className="w-full bg-transparent text-sm font-semibold text-[#0A1629] placeholder-[#94A3B8] outline-none"
                  />
                </div>
              </div>

              {/* Password Input Field */}
              <div className="relative">
                <div 
                  className="h-[48px] rounded-full bg-white/70 hover:bg-white/90 focus-within:bg-white border border-white/95 focus-within:border-[#FF0066] focus-within:ring-2 focus-within:ring-[#FF0066]/20 transition-all flex items-center px-4 gap-3 shadow-xs"
                >
                  <Lock size={18} className="text-[#64748B] shrink-0" />
                  <input
                    id="login-password-input"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Password"
                    autoComplete="current-password"
                    className="w-full bg-transparent text-sm font-semibold text-[#0A1629] placeholder-[#94A3B8] outline-none pr-1"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-[#64748B] hover:text-[#FF0066] transition-colors p-1 cursor-pointer shrink-0"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {/* Remember Me & Forgot Password */}
              <div className="flex items-center justify-between px-1 text-[12px] pt-0.5 select-none">
                <label className="flex items-center gap-2 cursor-pointer text-[#475569] font-medium hover:text-[#0A1629] transition-colors">
                  <input
                    id="login-remember-me-checkbox"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300 text-[#FF0066] focus:ring-[#FF0066]/30 accent-[#FF0066] cursor-pointer"
                  />
                  <span>Remember me</span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="font-bold text-[#FF0066] hover:text-[#E6005C] transition-colors cursor-pointer bg-transparent border-0"
                >
                  Forgot Password?
                </button>
              </div>

              {/* Primary Login Button */}
              <div className="pt-1.5">
                <motion.button
                  id="login-submit-button"
                  type="submit"
                  disabled={isLoading}
                  whileTap={{ scale: 0.98 }}
                  className="w-full h-[50px] rounded-full text-white font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer transition-all shadow-[0_8px_24px_rgba(255,0,102,0.38)] disabled:opacity-75 select-none"
                  style={{
                    background: 'linear-gradient(90deg, #E6005C 0%, #FF0066 50%, #FF2E93 100%)',
                    boxShadow: '0 8px 24px rgba(255, 0, 102, 0.38), inset 0 1px 1px rgba(255, 255, 255, 0.35)'
                  }}
                >
                  {isLoading ? (
                    <div className="flex items-center gap-2 text-white">
                      <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      <span>Signing in...</span>
                    </div>
                  ) : (
                    <>
                      <span>Login</span>
                      <ArrowRight size={17} strokeWidth={2.5} />
                    </>
                  )}
                </motion.button>
              </div>

              {/* Divider: OR */}
              <div className="flex items-center my-2 select-none">
                <div className="flex-1 h-[1px] bg-slate-300/60" />
                <span className="px-3 text-[10px] font-extrabold text-[#8D9CAE] uppercase tracking-[0.2em]">
                  OR
                </span>
                <div className="flex-1 h-[1px] bg-slate-300/60" />
              </div>

              {/* QR Login Button */}
              <div>
                <motion.button
                  id="login-qr-button"
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowQrModal(true)}
                  className="w-full h-[48px] rounded-full bg-white/70 hover:bg-white/95 border border-white/95 text-[#0A1629] font-bold text-[13px] flex items-center justify-center gap-2.5 transition-all shadow-xs cursor-pointer select-none"
                >
                  <QrCode size={18} className="text-[#0A1629]" />
                  <span>Login with QR</span>
                </motion.button>
              </div>
            </form>
          </div>
        </motion.div>

        {/* ================================================== */}
        {/* 3. BOTTOM VISUAL GRAPHICS & SLOGANS */}
        {/* ================================================== */}
        <div className="w-full relative mt-auto pt-2 pb-1">
          <div className="flex items-end justify-between px-1">
            {/* Bottom-Left: Slogan and Service Pills */}
            <div className="flex flex-col items-start z-10 max-w-[210px] select-none">
              {/* Cursive text: Your One Stop Mobile Shop */}
              <span 
                className="font-['Caveat',cursive] text-[20px] text-[#9D1D50] leading-none -rotate-2 transform font-bold"
                style={{ textShadow: '0 1px 1px rgba(255,255,255,0.8)' }}
              >
                Your One Stop Mobile Shop
              </span>
              
              {/* Curved pink flourish line */}
              <svg className="w-32 h-2.5 -mt-0.5 text-[#FF0066] mb-2" viewBox="0 0 130 12" fill="none">
                <path 
                  d="M2,6 C40,1 85,11 126,5" 
                  stroke="currentColor" 
                  strokeWidth="2" 
                  strokeLinecap="round"
                />
              </svg>

              {/* Icons Bar: BUY | SERVICE | ACCESSORIES */}
              <div className="flex items-center gap-1.5 py-1 px-2 rounded-full bg-white/50 backdrop-blur-md border border-white/80 shadow-xs">
                <div className="flex items-center gap-1 text-[#475569]">
                  <ShoppingCart size={11} className="text-[#FF0066]" />
                  <span className="text-[8.5px] font-[800] tracking-wider uppercase">BUY</span>
                </div>
                <span className="text-slate-300 text-[9px]">|</span>
                <div className="flex items-center gap-1 text-[#475569]">
                  <Wrench size={11} className="text-[#FF0066]" />
                  <span className="text-[8.5px] font-[800] tracking-wider uppercase">SERVICE</span>
                </div>
                <span className="text-slate-300 text-[9px]">|</span>
                <div className="flex items-center gap-1 text-[#475569]">
                  <ShoppingBag size={11} className="text-[#FF0066]" />
                  <span className="text-[8.5px] font-[800] tracking-wider uppercase">ACCESSORIES</span>
                </div>
              </div>
            </div>

            {/* Bottom-Right: Metallic Rose Gold Phone Graphic */}
            <div className="relative w-[110px] h-[105px] shrink-0 -mr-1 -mb-1 pointer-events-none select-none">
              <div 
                className="w-[125px] h-[190px] rounded-[34px] p-2 absolute -bottom-8 -right-4 transform -rotate-12"
                style={{
                  background: 'linear-gradient(135deg, #FDE2ED 0%, #F9A8D4 40%, #F472B6 70%, #FB7185 100%)',
                  boxShadow: '-8px 12px 28px rgba(255, 0, 102, 0.25), inset 0 1px 2px rgba(255, 255, 255, 0.9), inset -1px -1px 2px rgba(0, 0, 0, 0.15)',
                  border: '2.5px solid rgba(255, 255, 255, 0.85)'
                }}
              >
                {/* Glossy Diagonal Reflection Glint */}
                <div 
                  className="absolute inset-0 rounded-[32px] overflow-hidden pointer-events-none"
                  style={{
                    background: 'linear-gradient(115deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.05) 45%, transparent 60%)'
                  }}
                />

                {/* Triple Camera Island Plateau */}
                <div 
                  className="w-[52px] h-[54px] rounded-[18px] p-1.5 relative shadow-md"
                  style={{
                    background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.6) 0%, rgba(244, 114, 182, 0.6) 100%)',
                    backdropFilter: 'blur(8px)',
                    border: '1.5px solid rgba(255, 255, 255, 0.8)'
                  }}
                >
                  {/* Top Lens */}
                  <div className="w-5 h-5 rounded-full bg-[#111827] border-[1.5px] border-rose-200/90 shadow-inner flex items-center justify-center relative">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#1E293B] border border-blue-400/40 relative">
                      <div className="w-1 h-1 rounded-full bg-white/80 absolute top-0.5 left-0.5" />
                    </div>
                  </div>

                  {/* Bottom Lens */}
                  <div className="w-5 h-5 rounded-full bg-[#111827] border-[1.5px] border-rose-200/90 shadow-inner flex items-center justify-center relative mt-1">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#1E293B] border border-blue-400/40 relative">
                      <div className="w-1 h-1 rounded-full bg-white/80 absolute top-0.5 left-0.5" />
                    </div>
                  </div>

                  {/* Right Lens */}
                  <div className="w-5 h-5 rounded-full bg-[#111827] border-[1.5px] border-rose-200/90 shadow-inner flex items-center justify-center absolute top-4 right-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#1E293B] border border-blue-400/40 relative">
                      <div className="w-1 h-1 rounded-full bg-white/80 absolute top-0.5 left-0.5" />
                    </div>
                  </div>

                  {/* Flash dot */}
                  <div className="w-2 h-2 rounded-full bg-amber-100 border border-amber-300 shadow-xs absolute top-1.5 right-2" />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom-Center: Powered by A1 Mobiles */}
          <div className="w-full flex items-center justify-center gap-2 mt-2 select-none">
            <div className="w-8 h-[1px] bg-[#FF0066]/40" />
            <span className="text-[10px] font-bold text-[#8A7986] tracking-wider uppercase">
              Powered by A1 Mobiles
            </span>
            <div className="w-8 h-[1px] bg-[#FF0066]/40" />
          </div>
        </div>

      </div>

      {/* ================================================== */}
      {/* 4. QR LOGIN SCANNER MODAL */}
      {/* ================================================== */}
      <AnimatePresence>
        {showQrModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="w-full max-w-[340px] rounded-[28px] bg-white/90 backdrop-blur-xl border border-white/95 p-6 shadow-2xl relative select-none"
            >
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                <X size={18} />
              </button>

              <div className="text-center mb-4">
                <div className="w-12 h-12 rounded-2xl bg-[#FF0066]/10 text-[#FF0066] mx-auto flex items-center justify-center mb-2">
                  <ScanLine size={24} />
                </div>
                <h3 className="text-lg font-[900] text-[#0A1629]">Scan Staff QR Badge</h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Point camera at staff badge or select quick demo profile:
                </p>
              </div>

              {/* Viewfinder Graphic */}
              <div className="relative w-40 h-40 mx-auto rounded-2xl border-2 border-dashed border-[#FF0066]/60 flex items-center justify-center bg-rose-50/50 overflow-hidden mb-4">
                <QrCode size={90} className="text-[#0A1629]/20" />
                {/* Laser animation */}
                <motion.div
                  animate={{ y: [-60, 60, -60] }}
                  transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                  className="absolute left-2 right-2 h-[2px] bg-[#FF0066] shadow-[0_0_8px_#FF0066]"
                />
              </div>

              {/* Quick Select for Staff Badges */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Quick Staff Badges:
                </span>
                
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {[
                    { id: 'ADM001', name: 'Manimaran', roleText: 'Administrator • All Branches' },
                    { id: 'STAFF001', name: 'Logesh', roleText: 'Staff • Koliyanur Branch' },
                    { id: 'STAFF002', name: 'Arul', roleText: 'Staff • Valavanur Branch' },
                    { id: 'STAFF003', name: 'Dhinesh', roleText: 'Staff • Koliyanur Branch' },
                    { id: 'STAFF004', name: 'Krishna', roleText: 'Staff • Valavanur Branch' },
                  ].map((staff) => (
                    <button
                      key={staff.id}
                      type="button"
                      onClick={() => handleBadgeSelect(staff.id)}
                      className="w-full p-2 rounded-xl bg-white border border-slate-200 hover:border-[#FF0066] hover:bg-rose-50/40 text-left transition-all flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-bold text-[#0A1629]">{staff.id} &bull; {staff.name}</p>
                        <p className="text-[10px] text-[#64748B]">{staff.roleText}</p>
                      </div>
                      <Check size={14} className="text-[#FF0066]" />
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================== */}
      {/* 5. FORGOT PASSWORD MODAL */}
      {/* ================================================== */}
      <AnimatePresence>
        {showForgotModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="w-full max-w-[340px] rounded-[28px] bg-white/90 backdrop-blur-xl border border-white/95 p-6 shadow-2xl relative select-none text-center"
            >
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                <X size={18} />
              </button>

              <div className="w-12 h-12 rounded-2xl bg-[#FF0066]/10 text-[#FF0066] mx-auto flex items-center justify-center mb-3">
                <ShieldCheck size={24} />
              </div>

              <h3 className="text-lg font-[900] text-[#0A1629]">Password Reset</h3>
              <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                For security, staff passwords are reset by shop administrators. Please contact our main branch administrator:
              </p>

              <div className="my-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200/80 text-left">
                <p className="text-xs font-extrabold text-[#0A1629]">Admin: Manimaran</p>
                <p className="text-xs text-[#FF0066] font-bold mt-0.5">📞 +91 97896 72513</p>
                <p className="text-[10px] text-slate-500 mt-1">Koliyanur &amp; Valavanur Branches</p>
              </div>

              <div className="flex gap-2">
                <a
                  href="tel:9789672513"
                  className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-[#E6005C] to-[#FF0066] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Phone size={13} />
                  <span>Call Admin</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default LoginPage;
