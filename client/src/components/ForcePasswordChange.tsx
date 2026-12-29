import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Lang, User } from '../types';

interface ForcePasswordChangeProps {
  user: User;
  lang: Lang;
  onSuccess: (token: string, updatedUser: User) => void;
  onLogout: () => void;
}

export const ForcePasswordChange: React.FC<ForcePasswordChangeProps> = ({
  user,
  lang,
  onSuccess,
  onLogout,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isTa = lang === 'ta';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError(
        isTa
          ? 'புதிய கடவுச்சொல் குறைந்தது 8 எழுத்துகள் இருக்க வேண்டும்.'
          : 'New password must be at least 8 characters.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(
        isTa ? 'கடவுச்சொற்கள் பொருந்தவில்லை.' : 'New password and confirmation do not match.'
      );
      return;
    }
    if (newPin && !/^\d{4,6}$/.test(newPin)) {
      setError(isTa ? 'PIN 4 முதல் 6 எண்களாக இருக்க வேண்டும்.' : 'PIN must be 4 to 6 digits.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
          newPin: newPin || undefined,
        }),
      });
      onSuccess(res.token, { ...res.user, mustChangePassword: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-300 text-emerald-950">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold tracking-wider text-emerald-600 uppercase">
              {isTa ? 'முதல் உள்நுழைவு பாதுகாப்பு' : 'First-Login Security'}
            </p>
            <h2 className="text-xl font-bold text-slate-900">
              {isTa ? 'புதிய கடவுச்சொல் அமைக்கவும்' : 'Set Your New Password'}
            </h2>
          </div>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          {isTa
            ? `வணக்கம் ${user.fullName}, தொடர உங்கள் தற்காலிக கடவுச்சொல்லை மாற்றவும்.`
            : `Welcome ${user.fullName} (${user.employeeId}). For security, replace your initial password before continuing.`}
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              {isTa ? 'தற்போதைய கடவுச்சொல்' : 'Current Initial Password'}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-4 left-3.5 h-4 w-4 text-slate-400" />
              <input
                type={showPwd ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder={isTa ? 'தற்போதைய கடவுச்சொல்' : 'Enter initial password'}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-11 pl-10 text-base focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPwd((p) => !p)}
                className="absolute top-2 right-2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
              >
                {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              {isTa ? 'புதிய கடவுச்சொல் (8+ எழுத்து)' : 'New Password (min 8 chars)'}
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={isTa ? 'புதிய கடவுச்சொல்' : 'Create a strong password'}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              {isTa ? 'கடவுச்சொல்லை உறுதிப்படுத்து' : 'Confirm New Password'}
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={isTa ? 'மீண்டும் உள்ளிடவும்' : 'Re-enter new password'}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              {isTa ? 'புதிய 4-இலக்க PIN (விருப்பம்)' : 'New 4-Digit Quick PIN (Optional)'}
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-4 left-3.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder={isTa ? '4 எண்கள் (எ.கா. 4321)' : '4-6 digits for PIN login'}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-base focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-[48px] w-full rounded-xl bg-emerald-300 px-4 py-3 text-sm font-bold text-emerald-950 transition hover:bg-emerald-200 disabled:opacity-60"
          >
            {loading
              ? isTa
                ? 'சேமிக்கிறது...'
                : 'Saving...'
              : isTa
              ? 'சேமித்து தொடரவும்'
              : 'Save Password & Continue'}
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            {isTa ? 'வெளியேறு' : 'Sign Out'}
          </button>
        </form>
      </div>
    </div>
  );
};
