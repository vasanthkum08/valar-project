import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Loader2,
  MessageCircle,
  Moon,
  QrCode,
  RotateCcw,
  ShieldAlert,
  Sun,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Lang, Role, User } from '../types';

interface LoginPageProps {
  onLoginSuccess: (
    token: string,
    user: User,
    mustChangePassword: boolean,
    rememberMe?: boolean
  ) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  lang: Lang;
  onToggleLang: () => void;
}

const REMEMBER_STORAGE_KEY = 'apex_hrms_remember_meta';

const FALLBACK_SHOPS = [
  { id: 'shop-01', shopCode: 'SHOP-01', shopName: 'Downtown Flagship', city: 'Chennai', status: 'Active' },
  { id: 'shop-02', shopCode: 'SHOP-02', shopName: 'Westside Mall Hub', city: 'Chennai', status: 'Active' },
  { id: 'shop-03', shopCode: 'SHOP-03', shopName: 'North Park Plaza', city: 'Bengaluru', status: 'Active' },
  { id: 'shop-04', shopCode: 'SHOP-04', shopName: 'Harborview Retail', city: 'Kochi', status: 'Active' },
  { id: 'shop-05', shopCode: 'SHOP-05', shopName: 'Eastgate Junction', city: 'Hyderabad', status: 'Active' },
  { id: 'shop-06', shopCode: 'SHOP-06', shopName: 'Central Station Mart', city: 'Pune', status: 'Active' },
  { id: 'shop-07', shopCode: 'SHOP-07', shopName: 'Greenfield Market', city: 'Coimbatore', status: 'Active' },
  { id: 'shop-08', shopCode: 'SHOP-08', shopName: 'Tech Corridor Outlet', city: 'Bengaluru', status: 'Active' },
  { id: 'shop-09', shopCode: 'SHOP-09', shopName: 'Riverside Gallery', city: 'Madurai', status: 'Active' },
  { id: 'shop-10', shopCode: 'SHOP-10', shopName: 'Airport Concourse Store', city: 'Mumbai', status: 'Active' },
];

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  isDark,
  onToggleTheme,
  lang,
  onToggleLang,
}) => {
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_STORAGE_KEY);
      return saved ? Boolean(JSON.parse(saved).rememberMe) : true;
    } catch {
      return true;
    }
  });

  const [portal, setPortal] = useState<Role | 'qr'>(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (['md', 'admin', 'worker', 'qr'].includes(parsed.portal)) return parsed.portal;
      }
    } catch {
      // ignore
    }
    return 'md';
  });

  const [selectedShop, setSelectedShop] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.selectedShop) return parsed.selectedShop;
      }
    } catch {
      // ignore
    }
    return 'SHOP-05';
  });

  const [identifier, setIdentifier] = useState<string>('');
  const [password, setPassword] = useState('');
  const [usePin, setUsePin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotReason, setForgotReason] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState('');
  const [forgotError, setForgotError] = useState('');

  // Quick Punch confirmation modal
  const [punchModal, setPunchModal] = useState<{
    type: 'success' | 'error';
    time?: string;
    name?: string;
    mode?: string;
    message?: string;
  } | null>(null);

  const isTa = lang === 'ta';

  useEffect(() => {
    if (window.location.hash.startsWith('#attend')) {
      const qStr = window.location.hash.split('?')[1] || '';
      const params = new URLSearchParams(qStr);
      const code = params.get('code');
      const shop = params.get('shop');
      setPortal('qr');
      if (code) setIdentifier(code);
      if (shop) setSelectedShop(shop.toUpperCase());
    }
  }, []);

  const shops = FALLBACK_SHOPS;

  const persistRememberMeta = (nextPortal: Role | 'qr', nextShop: string) => {
    if (rememberMe) {
      localStorage.setItem(
        REMEMBER_STORAGE_KEY,
        JSON.stringify({
          rememberMe: true,
          portal: nextPortal,
          selectedShop: nextShop,
        })
      );
    } else {
      localStorage.removeItem(REMEMBER_STORAGE_KEY);
    }
  };

  const handlePortalSwitch = (nextPortal: Role | 'qr') => {
    setPortal(nextPortal);
    setError('');
    setSuccessMsg('');
    setPassword('');
    setUsePin(false);
  };

  const performLogin = async (
    loginIdentifier: string,
    loginSecret: string,
    shopCodeOverride?: string,
    portalOverride?: Role,
    pinMode = false
  ) => {
    setError('');
    setSuccessMsg('');

    const cleanId = loginIdentifier.trim();
    if (!cleanId) {
      setError(isTa ? 'Email அல்லது Employee ID உள்ளிடவும்.' : 'Please enter your Email or Employee ID.');
      return;
    }
    if (!loginSecret) {
      setError(
        pinMode
          ? isTa
            ? '4-இலக்க PIN உள்ளிடவும்.'
            : 'Please enter your 4-digit PIN.'
          : isTa
          ? 'கடவுச்சொல் உள்ளிடவும்.'
          : 'Please enter your password.'
      );
      return;
    }
    if (pinMode && loginSecret.trim().length < 4) {
      setError('PIN must be at least 4 digits.');
      return;
    }

    setLoading(true);
    const activePortal = portalOverride ?? (portal === 'qr' ? 'worker' : portal);
    const shopToSend = activePortal === 'md' ? undefined : shopCodeOverride ?? selectedShop;

    try {
      const data = await apiRequest<{
        token: string;
        user: User;
        mustChangePassword?: boolean;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: cleanId,
          ...(pinMode ? { pin: loginSecret.trim() } : { password: loginSecret }),
          shopCode: shopToSend,
          loginPortal: activePortal,
        }),
      });

      persistRememberMeta(activePortal, shopToSend || selectedShop);
      setSuccessMsg(`Signed in as ${data.user.fullName} • Launching workspace...`);
      window.setTimeout(() => {
        onLoginSuccess(data.token, data.user, Boolean(data.mustChangePassword), rememberMe);
      }, 280);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
      setLoading(false);
    }
  };

  const handleQrAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!identifier.trim() || !password) {
      setError('Employee ID and Password/PIN are required for Quick Punch.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        mode: string;
        employeeName: string;
        employeeId: string;
        shopCode: string;
        attendance: {
          checkIn: string;
          checkOut: string;
          checkInDisplay?: string;
          checkOutDisplay?: string;
          status: string;
        };
      }>('/attendance/qr-checkin', {
        method: 'POST',
        body: JSON.stringify({
          employeeCode: identifier.trim(),
          ...(usePin ? { pin: password.trim() } : { password }),
          shopCode: selectedShop,
          location: { lat: 17.4328, lng: 78.4072, address: `${selectedShop} Quick Link GPS` },
        }),
      });
      const punchTime =
        res.mode === 'check-in'
          ? res.attendance.checkInDisplay || res.attendance.checkIn
          : res.attendance.checkOutDisplay || res.attendance.checkOut;
      setPunchModal({
        type: 'success',
        time: punchTime,
        name: res.employeeName,
        mode: res.mode,
      });
      setPassword('');
    } catch (err) {
      setPunchModal({
        type: 'error',
        message: err instanceof Error ? err.message : 'Quick attendance failed',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    if (portal === 'qr') {
      handleQrAttendance(e);
      return;
    }
    e.preventDefault();
    performLogin(identifier, password, undefined, undefined, usePin);
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotFeedback('');
    setForgotLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          identifier: forgotIdentifier.trim(),
          reason: forgotReason.trim(),
        }),
      });
      setForgotFeedback(res.message);
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : 'Unable to submit reset request');
    } finally {
      setForgotLoading(false);
    }
  };

  const quickLinkUrl = `${window.location.origin}/#attend?code=${encodeURIComponent(
    identifier
  )}&shop=${encodeURIComponent(selectedShop)}`;

  return (
    <div
      className={`relative flex min-h-dvh flex-col justify-between px-6 py-6 sm:px-12 ${
        isDark ? 'bg-[#0d0d0f] text-[#eeece8]' : 'bg-[#f7f6f3] text-[#17161a]'
      }`}
    >
      {/* Clean Minimalist Top Header */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] text-[11px] font-bold tracking-tight ${
              isDark ? 'bg-[#cfe3d6] text-[#10201a]' : 'bg-[#1f3a2e] text-[#f5f3ee]'
            }`}
          >
            UH
          </div>
          <span className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.01em]">
            Unique HRMS
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleLang}
            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11.5px] font-medium transition ${
              isDark
                ? 'text-[#8d8a84] hover:bg-[#1c1c1f] hover:text-[#eeece8]'
                : 'text-[#6d6a64] hover:bg-[#eeece6] hover:text-[#17161a]'
            }`}
            title="Switch Language (English / தமிழ்)"
          >
            <Languages className="h-3.5 w-3.5" />
            <span className={!isTa ? 'font-semibold' : 'opacity-60'}>EN</span>
            <span className="opacity-30">/</span>
            <span className={isTa ? 'font-semibold' : 'opacity-60'}>தமிழ்</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              isDark
                ? 'text-[#c3c0b9] hover:bg-[#1c1c1f]'
                : 'text-[#4f4d47] hover:bg-[#eeece6]'
            }`}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Vertically Centered Clean Login Form */}
      <main className="mx-auto my-auto w-full max-w-[420px] py-8 apex-fade-in">
        <div
          className={`rounded-2xl border p-6 sm:p-8 ${
            isDark
              ? 'border-[#25252a] bg-[#141417] shadow-2xl shadow-black/40'
              : 'border-[#e6e3dc] bg-white shadow-xl shadow-stone-900/5'
          }`}
        >
        <h1 className="text-[26px] leading-[1.15] font-semibold tracking-[-0.025em]">
          {portal === 'qr'
            ? isTa
              ? 'விரைவு வருகை பதிவு'
              : 'Quick attendance punch'
            : portal === 'md'
            ? isTa
              ? 'உரிமையாளர் உள்நுழைவு'
              : 'MD / Admin sign in'
            : portal === 'admin'
            ? isTa
              ? 'HR மேலாளர் உள்நுழைவு'
              : 'HR Manager sign in'
            : isTa
            ? 'ஊழியர் உள்நுழைவு'
            : 'Employee sign in'}
        </h1>
        <p className={`mt-1.5 text-[14px] ${isDark ? 'text-[#8d8a84]' : 'text-[#6d6a64]'}`}>
          {portal === 'qr'
            ? 'Punch in/out directly using your Employee ID.'
            : 'Sign in to Unique HRMS.'}
        </p>

        {/* Role Selector Tabs */}
        <div
          className={`mt-7 flex items-center gap-4 border-b text-[12.5px] font-medium ${
            isDark ? 'border-[#29292d]' : 'border-[#e6e3dc]'
          }`}
        >
          {(
            [
              { id: 'md', label: 'Owner' },
              { id: 'admin', label: 'HR Mgr' },
              { id: 'worker', label: 'Employee' },
              { id: 'qr', label: 'Quick Link' },
            ] as const
          ).map((tab) => {
            const active = portal === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handlePortalSwitch(tab.id)}
                className={`relative pb-2.5 transition ${
                  active
                    ? isDark
                      ? 'font-semibold text-[#cfe3d6]'
                      : 'font-semibold text-[#1f3a2e]'
                    : isDark
                    ? 'text-[#8d8a84] hover:text-[#eeece8]'
                    : 'text-[#7b7872] hover:text-[#17161a]'
                }`}
              >
                {tab.label}
                {active && (
                  <span
                    className={`absolute inset-x-0 -bottom-px h-[2px] rounded-full ${
                      isDark ? 'bg-[#cfe3d6]' : 'bg-[#1f3a2e]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs font-medium text-rose-400">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-5 flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs font-medium text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} autoComplete="off" className="mt-6 space-y-4">
          {portal !== 'md' && (
            <div>
              <label
                className={`mb-1.5 block text-[12.5px] font-medium tracking-[0.01em] ${
                  isDark ? 'text-[#c3c0b9]' : 'text-[#43403a]'
                }`}
              >
                Branch / Shop
              </label>
              <select
                value={selectedShop}
                onChange={(e) => {
                  setSelectedShop(e.target.value);
                  setError('');
                }}
                className="h-10 w-full rounded-lg border px-3 text-[13.5px] transition focus:outline-none"
              >
                {shops.map((s) => (
                  <option key={s.shopCode} value={s.shopCode}>
                    {s.shopCode} — {s.shopName} ({s.city})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="login-email-input"
              className={`mb-1.5 block text-[12.5px] font-medium tracking-[0.01em] ${
                isDark ? 'text-[#c3c0b9]' : 'text-[#43403a]'
              }`}
            >
              {portal === 'worker' || portal === 'qr' ? 'Employee ID' : 'Email'}
            </label>
            <input
              id="login-email-input"
              type="text"
              required
              autoComplete="off"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="h-10 w-full rounded-lg border px-3.5 text-[14px] transition focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="login-password-input"
                className={`block text-[12.5px] font-medium tracking-[0.01em] ${
                  isDark ? 'text-[#c3c0b9]' : 'text-[#43403a]'
                }`}
              >
                {usePin ? '4-Digit PIN' : 'Password'}
              </label>
              <button
                type="button"
                onClick={() => {
                  setUsePin((p) => !p);
                  setPassword('');
                  setError('');
                }}
                className={`text-[11.5px] font-medium opacity-75 hover:opacity-100 hover:underline ${
                  isDark ? 'text-[#cfe3d6]' : 'text-[#1f3a2e]'
                }`}
              >
                {usePin ? 'Use Password' : 'Use 4-Digit PIN'}
              </button>
            </div>
            <div className="relative">
              <input
                id="login-password-input"
                type={showPassword ? 'text' : 'password'}
                required
                inputMode={usePin ? 'numeric' : 'text'}
                maxLength={usePin ? 6 : undefined}
                autoComplete="new-password"
                value={password}
                onChange={(e) =>
                  setPassword(usePin ? e.target.value.replace(/\D/g, '') : e.target.value)
                }
                className="h-10 w-full rounded-lg border pr-11 pl-3.5 text-[14px] transition focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center opacity-55 transition hover:opacity-100"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {portal !== 'qr' && (
            <div className="flex items-center justify-between pt-0.5 text-[12px]">
              <label
                className={`inline-flex cursor-pointer items-center gap-2 font-normal ${
                  isDark ? 'text-[#8d8a84]' : 'text-[#6d6a64]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#1f3a2e] dark:accent-[#cfe3d6]"
                />
                <span>Remember me</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setForgotIdentifier('');
                  setForgotFeedback('');
                  setForgotError('');
                  setForgotOpen(true);
                }}
                className={`font-medium opacity-80 hover:opacity-100 hover:underline ${
                  isDark ? 'text-[#c3c0b9]' : 'text-[#43403a]'
                }`}
              >
                Forgot password?
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-[13.5px] font-medium transition hover:opacity-90 active:scale-[0.985] disabled:opacity-60 ${
              isDark ? 'bg-[#cfe3d6] text-[#10201a]' : 'bg-[#1f3a2e] text-[#f5f3ee]'
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{portal === 'qr' ? 'Recording punch...' : 'Signing in...'}</span>
              </>
            ) : (
              <span>
                {portal === 'qr' ? `Instant GPS Punch (${selectedShop})` : 'Sign in'}
              </span>
            )}
          </button>

          {portal === 'qr' && (
            <div
              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                isDark
                  ? 'border-[#29292d] bg-[#151517] text-[#c3c0b9]'
                  : 'border-[#e6e3dc] bg-white text-[#4f4d47]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <QrCode className="h-3.5 w-3.5 opacity-80" /> WhatsApp Attendance Link
              </span>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Unique HRMS Quick Check-In (${selectedShop}): ${quickLinkUrl}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className={`inline-flex items-center gap-1 font-medium hover:underline ${
                  isDark ? 'text-[#cfe3d6]' : 'text-[#1f3a2e]'
                }`}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Send link</span>
              </a>
            </div>
          )}
        </form>
        </div>
      </main>

      <div className="h-4" />

      {/* FORGOT PASSWORD MODAL */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-emerald-500" />
                <h3 className="text-base font-bold text-slate-900">Password Reset Assistance</h3>
              </div>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              Submit a reset request with your Corporate Email or Employee ID. Your HR Manager or
              Owner (MD) will see the audit ticket and issue new credentials while revoking old
              sessions.
            </p>

            {forgotError && (
              <div className="mt-3 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                {forgotError}
              </div>
            )}

            {forgotFeedback ? (
              <div className="mt-4 space-y-4">
                <div className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{forgotFeedback}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="min-h-[44px] w-full rounded-xl bg-emerald-300 text-sm font-bold text-emerald-950"
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">
                    Email or Employee ID
                  </label>
                  <input
                    type="text"
                    required
                    value={forgotIdentifier}
                    onChange={(e) => setForgotIdentifier(e.target.value)}
                    placeholder="e.g. EMP-0501 or admin05@apexgroup.com"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">
                    Note for HR Manager (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={forgotReason}
                    onChange={(e) => setForgotReason(e.target.value)}
                    placeholder="e.g. Forgot portal password after device reset"
                    className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="min-h-[42px] rounded-xl border border-slate-200 px-4 font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-300 px-5 font-bold text-emerald-950 disabled:opacity-60"
                  >
                    {forgotLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Submit Reset Request</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* QUICK PUNCH CONFIRMATION OVERLAY */}
      {punchModal && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center text-white ${
            punchModal.type === 'success' ? 'bg-[#15803d]' : 'bg-[#b91c1c]'
          }`}
        >
          {punchModal.type === 'success' ? (
            <>
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-white/20">
                <CheckCircle2 className="h-16 w-16 text-white" />
              </div>
              <h2 className="mt-6 text-3xl font-extrabold">
                {punchModal.mode === 'check-in'
                  ? isTa
                    ? 'வேலை தொடங்கியது!'
                    : 'Work Started!'
                  : isTa
                  ? 'வேலை முடிந்தது!'
                  : 'Work Finished!'}
              </h2>
              <p className="mt-1 text-base font-medium text-white/90">
                {punchModal.name} • {punchModal.time}
              </p>
              <button
                type="button"
                onClick={() => setPunchModal(null)}
                className="mt-8 min-h-[52px] w-full max-w-xs rounded-2xl bg-white px-6 py-3 text-lg font-extrabold text-[#15803d] shadow-xl"
              >
                OK
              </button>
            </>
          ) : (
            <>
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-white/20">
                <ShieldAlert className="h-16 w-16 text-white" />
              </div>
              <h2 className="mt-6 text-2xl font-extrabold">
                {isTa
                  ? 'பதிவு செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
                  : 'Unable to record punch. Please try again.'}
              </h2>
              <p className="mt-2 text-sm text-white/90">{punchModal.message}</p>
              <button
                type="button"
                onClick={() => setPunchModal(null)}
                className="mt-8 flex min-h-[52px] w-full max-w-xs items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3 text-base font-extrabold text-[#b91c1c] shadow-xl"
              >
                <RotateCcw className="h-5 w-5" />
                <span>{isTa ? 'மீண்டும் முயற்சி / Retry' : 'Retry'}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
