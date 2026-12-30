import React, { useState, useRef } from 'react';
import { User as UserIcon, Lock, Phone, Eye, EyeOff, Shield, ArrowRight, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GoogleSignInButton } from './GoogleSignInButton';
import OtpLoginForm from './OtpLoginForm';
import ForgotPasswordModal from './ForgotPasswordModal';
import EmailCodeField from './EmailCodeField';
import { CustomerLoading } from './CustomerArt';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface GlassmorphicLoginGateProps {
  onUnlockGuest: () => void;
  isOpen?: boolean;
  onCloseModal?: () => void;
  isModalMode?: boolean;
  roleHint?: 'customer' | 'admin';
  /** why the box opened: 'checkout' means the visitor tapped Continue in the cart */
  reason?: 'checkout';
}

export const GlassmorphicLoginGate: React.FC<GlassmorphicLoginGateProps> = ({
  onUnlockGuest,
  isOpen = true,
  onCloseModal,
  isModalMode = false,
  roleHint,
  reason
}) => {
  const gateRef = useRef<HTMLDivElement>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  // The forgot-password dialog sits on top of this one, so release the focus trap while it is open.
  useFocusTrap(Boolean(isOpen && isModalMode && !forgotOpen), gateRef, onCloseModal);
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return localStorage.getItem('brisketbox_remember_me') !== 'false';
    } catch {
      return true;
    }
  });
  const [identifier, setIdentifier] = useState(() => {
    try {
      return localStorage.getItem('brisketbox_remember_me') !== 'false'
        ? localStorage.getItem('brisketbox_remember_email') || ''
        : '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regEmailCode, setRegEmailCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError('Please enter your email or username, and password.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await login(identifier.trim(), password);
      try {
        if (rememberMe) {
          localStorage.setItem('brisketbox_remember_me', 'true');
          localStorage.setItem('brisketbox_remember_email', identifier.trim());
        } else {
          localStorage.setItem('brisketbox_remember_me', 'false');
          localStorage.removeItem('brisketbox_remember_email');
        }
      } catch {
        // Ignore storage errors in restricted contexts
      }
      if (onCloseModal) onCloseModal();
    } catch (err: any) {
      const msg = err.message || '';
      if (msg.includes('JSON') || msg.includes('token') || msg.includes('server error')) {
        setError('Invalid credentials or service temporarily initializing. Please try again.');
      } else {
        setError(msg || 'Invalid credentials. Please verify your details.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regEmail.trim() || !password) {
      setError('Please fill in your name, email, and password.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await register({
        name: regName,
        email: regEmail,
        password,
        phone: regPhone,
        address: regAddress,
        emailCode: regEmailCode
      });
      if (onCloseModal) onCloseModal();
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };



  return (
    <>
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-y-auto ${isModalMode ? 'bg-black/75 backdrop-blur-md p-4' : 'w-full h-full'}`}
      onClick={isModalMode && onCloseModal ? (e) => { if (e.target === e.currentTarget) onCloseModal(); } : undefined}
    >
      
      {/* Background Illustrated Landscape (Matching the reference aesthetic) */}
      {!isModalMode && (
        <div className="absolute inset-0 -z-10 overflow-hidden bg-[#7895a2]">
          {/* Sky Gradient */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#82a3b2] via-[#658594] to-[#2b414e]" />

          {/* SVG Vector Scenic Nature & Silhouette Wildlife Landscape */}
          <svg
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            viewBox="0 0 1440 900"
            preserveAspectRatio="xMidYMid slice"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Distant Mountains / Hills Layer 1 */}
            <path
              d="M0 620 C240 540, 480 570, 720 530 C960 490, 1200 580, 1440 550 L1440 900 L0 900 Z"
              fill="#52707e"
              opacity="0.65"
            />

            {/* Distant Mountains Layer 2 */}
            <path
              d="M0 670 C300 590, 600 630, 900 590 C1150 560, 1320 630, 1440 610 L1440 900 L0 900 Z"
              fill="#3a5462"
              opacity="0.85"
            />

            {/* Midground Rolling Savanna Plains */}
            <path
              d="M0 720 C280 680, 620 710, 940 670 C1180 640, 1340 690, 1440 680 L1440 900 L0 900 Z"
              fill="#253843"
            />

            {/* Center Background Mountain Peak */}
            <path
              d="M360 720 Q720 280 1080 720 Z"
              fill="#425c6a"
              opacity="0.5"
            />

            {/* Big Center Tree Canopy (The Iconic Acacia Tree from Reference) */}
            <g fill="#111c22">
              {/* Main Trunk & Branches */}
              <path d="M710 720 Q715 540 690 480 Q680 440 630 400 L645 390 Q700 435 715 470 Q730 430 790 395 L800 405 Q745 445 735 480 Q730 550 735 720 Z" />
              <path d="M700 480 Q620 450 560 410 L570 400 Q630 440 705 470 Z" />
              <path d="M730 490 Q820 460 880 420 L870 410 Q815 450 725 480 Z" />
              
              {/* Dense Foliage Clouds */}
              <circle cx="720" cy="310" r="130" opacity="0.95" />
              <circle cx="600" cy="330" r="110" opacity="0.95" />
              <circle cx="840" cy="330" r="110" opacity="0.95" />
              <circle cx="510" cy="380" r="85" opacity="0.9" />
              <circle cx="930" cy="380" r="85" opacity="0.9" />
              <circle cx="660" cy="240" r="95" opacity="0.9" />
              <circle cx="780" cy="240" r="95" opacity="0.9" />
              <circle cx="720" cy="210" r="75" opacity="0.85" />
            </g>

            {/* Foreground Deer / Gazelle Silhouettes */}
            {/* Left Deer */}
            <g fill="#0c161c" transform="translate(410, 560) scale(0.95)">
              {/* Horns */}
              <path d="M50 40 Q40 10 25 0 Q20 20 40 45 Z" />
              <path d="M55 42 Q70 12 85 0 Q75 22 58 48 Z" />
              {/* Head & Ears */}
              <ellipse cx="50" cy="55" rx="14" ry="20" transform="rotate(-15 50 55)" />
              <ellipse cx="38" cy="48" rx="5" ry="12" transform="rotate(-40 38 48)" />
              {/* Neck & Body */}
              <path d="M45 70 Q55 110 75 130 Q120 135 150 145 Q165 170 160 210 L140 210 Q145 170 130 160 L90 160 Q80 200 70 240 L55 240 Q65 190 70 145 Q50 120 40 75 Z" />
              <ellipse cx="115" cy="150" rx="45" ry="30" />
              {/* Legs */}
              <rect x="85" y="170" width="8" height="90" rx="3" />
              <rect x="135" y="170" width="8" height="90" rx="3" />
            </g>

            {/* Right Deer */}
            <g fill="#0c161c" transform="translate(840, 590) scale(0.9)">
              <ellipse cx="60" cy="65" rx="14" ry="20" transform="rotate(15 60 65)" />
              <path d="M65 48 Q75 18 90 8 Q80 28 68 52 Z" />
              <path d="M55 50 Q40 20 25 10 Q35 30 52 54 Z" />
              <ellipse cx="90" cy="140" rx="45" ry="28" />
              <path d="M60 80 Q55 120 75 135 L60 230 L72 230 L85 150 L115 150 L125 230 L137 230 L130 140 Q115 120 75 75 Z" />
            </g>

            {/* Trees in Distance */}
            <g fill="#21333d" opacity="0.8">
              <ellipse cx="140" cy="640" rx="80" ry="35" />
              <rect x="136" y="640" width="8" height="60" />
              <ellipse cx="1280" cy="650" rx="90" ry="40" />
              <rect x="1275" y="650" width="9" height="55" />
            </g>

            {/* Foreground Foliage Grass Border */}
            <path
              d="M0 830 Q120 810 240 840 Q380 810 520 850 Q720 820 920 850 Q1120 810 1320 840 Q1380 820 1440 835 L1440 900 L0 900 Z"
              fill="#080e12"
            />
          </svg>

          {/* Vignette Overlay for Depth */}
          <div className="absolute inset-0 bg-radial from-transparent via-black/20 to-black/60 pointer-events-none" />
        </div>
      )}

      {/* ======================================================== */}
      {/* Centered Frosted Glass Login Container (Exact Reference)  */}
      {/* ======================================================== */}
      <div 
        ref={gateRef}
        role={isModalMode ? 'dialog' : undefined}
        aria-modal={isModalMode ? 'true' : undefined}
        aria-labelledby={isModalMode ? 'login-gate-title' : undefined}
        tabIndex={isModalMode ? -1 : undefined}
        className="relative z-10 w-full max-w-[420px] mx-4 animate-in fade-in zoom-in-95 duration-300 focus:outline-none"
      >
        
        {/* The Card Body */}
        <div className={`relative rounded-3xl bg-white border border-[#E6E8ED] ${roleHint === 'admin' ? 'border-t-2 border-t-[#d11243]' : ''} shadow-2xl p-7 pt-10 text-[#171923] overflow-hidden`}>

          {isModalMode && onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Close sign in dialog"
              className="absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#687386] hover:text-[#171923] hover:bg-neutral-100 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d11243]"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* Top Pill Tab ("Login" / "Register") */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2">
            <div id="login-gate-title" className="bg-[#d11243] rounded-b-2xl border-[#b80f3b] text-white px-6 py-1.5 border-b border-x font-extrabold text-xs tracking-wider shadow-sm">
              {roleHint === 'admin' ? 'Admin login' : mode === 'login' ? 'Welcome back!' : 'Join BrisketBox'}
            </div>
          </div>

          {reason === 'checkout' && roleHint !== 'admin' && (
            <p role="status" className="mt-3 mb-1 rounded-xl bg-[#fdf0f3] border border-[#f3c7d2] px-3 py-2 text-center text-xs font-semibold text-[#8f0f2f]">
              Sign in or create an account to place your order. Your cart is saved and checkout opens next.
            </p>
          )}

          {/* Brand Header */}
          <div className="text-center mt-2 mb-6">
            <div className="inline-flex items-center gap-2 mb-1">
              <img
                src="/images/logo.webp"
                alt="BrisketBox"
                className="h-8 w-auto object-contain"
              />
            </div>
            <p className="text-xs font-medium text-[#687386]">
              {roleHint === 'admin' ? 'Operations hub: staff only' : 'Freshness Sealed with Flavour.'}
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div role="alert" className="mb-4 p-2.5 rounded-xl text-xs text-center bg-rose-50 border border-rose-200 text-[#D92D3E]">
              {error}
            </div>
          )}

          {/* Form */}
          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              
              {/* Username / Email Input with Icon on Right */}
              <div className="relative">
                <input
                  type="text"
                  required
                  aria-label="Username or Email"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Username or Email"
                  className="w-full min-h-[48px] pl-5 pr-12 py-3 rounded-xl bg-[#F7F8FA] hover:bg-white focus:bg-white border border-[#E6E8ED] focus:border-[#d11243] text-[#171923] placeholder-[#687386] text-xs transition outline-none"
                />
                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-[#687386]">
                  <UserIcon className="w-4 h-4" />
                </div>
              </div>

              {/* Password Input with Eye Toggle on Right */}
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  aria-label="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full min-h-[48px] pl-5 pr-12 py-3 rounded-xl bg-[#F7F8FA] hover:bg-white focus:bg-white border border-[#E6E8ED] focus:border-[#d11243] text-[#171923] placeholder-[#687386] text-xs transition outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center transition cursor-pointer text-[#687386] hover:text-[#171923] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d11243]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Remember Me Checkbox Row */}
              <div className="flex items-center justify-between text-xs px-1 pt-0.5 text-[#687386]">
                <label className="flex items-center gap-2 min-h-[44px] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setRememberMe(next);
                      try {
                        localStorage.setItem('brisketbox_remember_me', String(next));
                        if (!next) localStorage.removeItem('brisketbox_remember_email');
                      } catch {
                        // ignore
                      }
                    }}
                    className="w-4 h-4 rounded border-neutral-300 text-[#d11243] focus-visible:ring-2 focus-visible:ring-[#d11243] cursor-pointer"
                  />
                  <span>Remember me</span>
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="min-h-[44px] flex items-center font-bold underline underline-offset-2 cursor-pointer text-[#d11243] hover:text-[#b80f3b]"
                >
                  Forgot password?
                </button>
              </div>

              {/* Main Pill Login Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] py-3 rounded-xl bg-[#d11243] hover:bg-[#b80f3b] text-white font-extrabold text-xs uppercase tracking-wider shadow-md hover:shadow-lg active:scale-98 transition duration-150 cursor-pointer mt-1"
              >
                {loading ? 'Authenticating...' : 'Sign In'}
              </button>
            </form>
          ) : (
            /* Register Mode */
            <form onSubmit={handleRegisterSubmit} className="space-y-3">
              <div className="relative">
                <input
                  type="text"
                  required
                  aria-label="Full Name"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:border-[#d11243] text-[#171923] placeholder-[#687386] text-xs outline-none"
                />
              </div>

              <div className="relative">
                <input
                  type="email"
                  required
                  aria-label="Email Address"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:border-[#d11243] text-[#171923] placeholder-[#687386] text-xs outline-none"
                />
              </div>

              <EmailCodeField email={regEmail} code={regEmailCode} onCodeChange={setRegEmailCode} tone="light" />

              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  aria-label="Create Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create Password"
                  className="w-full min-h-[44px] pl-4 pr-12 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:border-[#d11243] text-[#171923] placeholder-[#687386] text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center transition cursor-pointer text-[#687386] hover:text-[#171923] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d11243]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="relative">
                <input
                  type="tel"
                  inputMode="numeric"
                  aria-label="10-digit Phone Number"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="10-digit Phone Number"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:border-[#d11243] text-[#171923] placeholder-[#687386] text-xs outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] py-3 rounded-xl bg-[#d11243] hover:bg-[#b80f3b] text-white font-extrabold text-xs uppercase tracking-wider shadow-md transition cursor-pointer mt-1"
              >
                {loading ? 'Creating Account...' : 'Complete Registration'}
              </button>
            </form>
          )}

          {/* Divider */}
          <div className="relative flex py-2 items-center my-3">
            <div className="flex-grow border-t border-[#E6E8ED]"></div>
            <span className="flex-shrink mx-3 text-xs uppercase tracking-wider font-bold text-[#687386]">
              Or Continue With
            </span>
            <div className="flex-grow border-t border-[#E6E8ED]"></div>
          </div>

          {/* Genuine Google OAuth Button */}
          <div className="w-full flex justify-center">
            <GoogleSignInButton
              text={mode === 'login' ? 'continue_with' : 'signup_with'}
              onSuccess={() => {
                if (onCloseModal) onCloseModal();
              }}
              onError={(err) => {
                const msg = err || '';
                if (msg.includes('JSON') || msg.includes('token') || msg.includes('server error') || msg.includes('Unexpected token')) {
                  setError('Authentication service initializing. Please try again.');
                } else {
                  setError(msg);
                }
              }}
            />
          </div>

          {/* Mobile OTP sign-in for customers. Renders nothing until SMS (MSG91) is configured on the
              server; the first OTP login with a new number creates the customer account. */}
          {roleHint !== 'admin' && (
            <div className="mt-3">
              <OtpLoginForm role="customer" tone="light" onSuccess={() => { if (onCloseModal) onCloseModal(); }} />
            </div>
          )}

          {/* Toggle Register / Login Link (not shown on the staff-only admin login) */}
          {roleHint !== 'admin' && (
          <div className="mt-4 text-center text-xs text-[#687386] space-y-1">
            <div>
              {mode === 'login' ? (
                <span>
                  New to BrisketBox?{' '}
                  <button
                    type="button"
                    onClick={() => { setMode('register'); setPassword(''); setShowPassword(false); setError(null); }}
                    className="min-h-[44px] inline-flex items-center text-[#d11243] font-bold underline hover:text-[#b80f3b] transition cursor-pointer"
                  >
                    Create an account
                  </button>
                </span>
              ) : (
                <span>
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => { setMode('login'); setPassword(''); setShowPassword(false); setError(null); }}
                    className="min-h-[44px] inline-flex items-center text-[#d11243] font-bold underline hover:text-[#b80f3b] transition cursor-pointer"
                  >
                    Sign In
                  </button>
                </span>
              )}
            </div>

            {/* Guest Access Link so users can bypass into catalog */}
            <div>
              <button
                type="button"
                onClick={onUnlockGuest}
                className="min-h-[44px] text-xs text-[#687386] hover:text-[#171923] underline font-medium flex items-center justify-center gap-1 mx-auto transition cursor-pointer"
              >
                <span>{reason === 'checkout' ? 'Keep browsing for now' : 'Continue browsing without an account'}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
          )}

        </div>

      </div>

    </div>
    {loading && roleHint !== 'admin' && (
      <CustomerLoading label={mode === 'login' ? 'Signing you in…' : 'Creating your account…'} />
    )}
    <ForgotPasswordModal
      isOpen={forgotOpen}
      onClose={() => setForgotOpen(false)}
      role={roleHint === 'admin' ? 'admin' : 'customer'}
      initialIdentifier={identifier}
      onReset={(id) => { setIdentifier(id); setPassword(''); }}
    />
    </>
  );
};
