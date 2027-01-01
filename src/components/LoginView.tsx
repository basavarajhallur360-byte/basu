import React, { useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { FarmerProfile } from '../types';

export const LoginView: React.FC = () => {
  const { setFarmerSession, navigate } = usePortal();

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');

  // Forgot password fields
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/farmers/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, password }),
      });
      const data = (await res.json()) as {
        token?: string;
        farmer?: FarmerProfile;
        error?: string;
      };
      if (!res.ok || !data.token || !data.farmer) {
        setError(data.error ?? 'Login failed.');
        return;
      }

      setFarmerSession(data.token, data.farmer);
      navigate('dashboard');
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/farmers/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, village, district, newPassword }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Password reset failed.');
        return;
      }
      setSuccessMsg(
        data.message ?? 'Password reset successful. Please sign in with your new password.'
      );
      setPassword('');
      setMode('login');
    } catch {
      setError('Network error while resetting password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left Farmer Welcome & Step-by-Step Explanation Panel */}
      <aside className="lg:col-span-5 rounded-xl bg-light-primary-container text-light-on-primary-container p-6 md:p-8 flex flex-col justify-between gap-6 shadow-sm">
        <div className="flex flex-col gap-4">
          <div className="inline-flex items-center gap-2 text-harvest-cream font-label text-[12px] font-semibold">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              agriculture
            </span>
            <span>Farmers&apos; Procurement &amp; Live Market Portal</span>
          </div>
          <h2 className="font-headline text-[24px] md:text-[28px] leading-tight font-extrabold">
            Sell Smarter with Live Mandi Rates &amp; Instant Tokens
          </h2>
          <p className="font-body text-[14px] text-white/90 leading-relaxed">
            Built for farmers across every State, District, and Taluka in India. Compare Government MSP rates with live market prices, find your nearest APMC centre using GPS, and track every payment transparently.
          </p>

          <ol className="flex flex-col gap-3 text-[13px] pt-2">
            {[
              ['1. Register / Sign In', 'Choose your State, District, Taluka, and main crop in under 1 minute.'],
              ['2. Check Live Market Rates', 'Compare all crop MSP vs market Min/Max/Modal prices with 7-day trend analysis.'],
              ['3. Book with Live Location', 'Detect your GPS location to pick the nearest open mandi and get a QR token.'],
              ['4. Cancel Anytime with Reason', 'Change of plans? Cancel before weighment and enter a reason — your slot reopens instantly.'],
            ].map(([title, desc]) => (
              <li key={title} className="rounded-lg bg-white/10 border border-white/15 p-3">
                <span className="font-headline font-bold block text-harvest-cream">{title}</span>
                <span className="font-body text-white/85">{desc}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-2 border-t border-white/15">
          <button
            type="button"
            onClick={() => navigate('store')}
            className="min-h-[42px] px-4 py-2 rounded-md bg-harvest-yellow text-on-harvest font-label text-[13px] font-bold hover:opacity-95 whitespace-nowrap"
          >
            Browse Crop Store
          </button>
          <button
            type="button"
            onClick={() => navigate('market')}
            className="min-h-[42px] px-4 py-2 rounded-md border border-white/35 text-white font-label text-[13px] font-semibold hover:bg-white/10 whitespace-nowrap"
          >
            Live Market Rates
          </button>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="min-h-[42px] px-4 py-2 rounded-md border border-white/35 text-white font-label text-[13px] font-semibold hover:bg-white/10 whitespace-nowrap"
          >
            Portal Home
          </button>
        </div>
      </aside>

      {/* Right Login / Forgot Password Form Card */}
      <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-6 justify-center">
        <header className="flex flex-col gap-1 border-b border-light-outline-variant pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-headline text-[24px] md:text-[30px] font-bold text-light-on-surface">
              {mode === 'login' ? 'Farmer Portal Login' : 'Reset Farmer Password'}
            </h1>
            <button
              type="button"
              onClick={() => navigate('register')}
              className="min-h-[38px] px-3.5 py-1.5 rounded-md border border-light-primary text-light-primary font-label text-[13px] font-semibold hover:bg-emerald-50 whitespace-nowrap"
            >
              + New Farmer Register
            </button>
          </div>
          <p className="font-body text-[15px] text-light-on-surface-variant">
            {mode === 'login'
              ? 'Sign in with your 10-digit mobile number to book orders, cancel orders with a reason, and track DBT payments.'
              : 'Verify your registered mobile number, village, and district to set a new password.'}
          </p>
        </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-md border border-light-error bg-light-error-container px-4 py-3 text-light-on-error-container"
        >
          <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
            error
          </span>
          <span className="font-body text-[14px] font-medium">{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-3 rounded-md bg-light-secondary-container px-4 py-3 text-light-on-secondary-container">
          <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
            check_circle
          </span>
          <span className="font-body text-[14px] font-medium">{successMsg}</span>
        </div>
      )}

      {mode === 'login' ? (
        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[15px] font-semibold text-light-on-surface">
              Registered Mobile Number *
            </span>
            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined absolute left-3.5 text-light-on-surface-variant text-[20px] pointer-events-none"
                aria-hidden="true"
              >
                call
              </span>
              <input
                type="tel"
                required
                value={mobile}
                onChange={(e) =>
                  setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                placeholder="10-digit mobile number"
                inputMode="numeric"
                className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest pl-11 pr-4 py-2.5 font-body text-[16px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none tabular-nums"
              />
            </div>
          </label>

          <label className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-label text-[15px] font-semibold text-light-on-surface">
                Password *
              </span>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSuccessMsg(null);
                  setMode('forgot');
                }}
                className="font-label text-[13px] font-semibold text-light-primary hover:underline"
              >
                Forgot Password?
              </button>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest px-4 py-2.5 font-body text-[16px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md px-4 py-3 text-[13px] text-light-on-surface-variant flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-light-on-surface block">
                Sample Demo Farmer Record
              </span>
              <span className="font-mono tabular-nums">
                Mobile: 9812456789 · Village: Nilokheri · District: Karnal
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobile('9812456789');
                setVillage('Nilokheri');
                setDistrict('Karnal');
                setError(null);
                setMode('forgot');
              }}
              className="px-3 py-1.5 rounded-md border border-light-outline bg-white text-light-primary font-label text-[12px] font-semibold hover:bg-light-surface-variant"
            >
              Set Demo Password
            </button>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
            <p className="font-body text-[14px] text-light-on-surface-variant">
              New farmer?{' '}
              <button
                type="button"
                onClick={() => navigate('register')}
                className="font-label font-semibold text-light-primary underline hover:text-forest-emerald"
              >
                Register here
              </button>
            </p>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-md bg-light-primary text-light-on-primary font-label text-[15px] font-semibold hover:bg-forest-emerald transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                login
              </span>
              <span>{loading ? 'Signing In...' : 'Sign In'}</span>
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleForgotSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[15px] font-semibold text-light-on-surface">
              Registered Mobile Number *
            </span>
            <input
              type="tel"
              required
              value={mobile}
              onChange={(e) =>
                setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
              }
              placeholder="10-digit mobile number"
              className="min-h-[48px] rounded-md border border-light-outline px-4 py-2.5 font-body text-[16px] tabular-nums"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[15px] font-semibold text-light-on-surface">
                Registered Village *
              </span>
              <input
                type="text"
                required
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="e.g., Nilokheri"
                className="min-h-[48px] rounded-md border border-light-outline px-4 py-2.5 font-body text-[16px]"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[15px] font-semibold text-light-on-surface">
                Registered District *
              </span>
              <input
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="e.g., Karnal"
                className="min-h-[48px] rounded-md border border-light-outline px-4 py-2.5 font-body text-[16px]"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[15px] font-semibold text-light-on-surface">
              New Password (min 6 chars) *
            </span>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Choose a new password"
              className="min-h-[48px] rounded-md border border-light-outline px-4 py-2.5 font-body text-[16px]"
            />
          </label>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode('login');
              }}
              className="font-label text-[14px] font-semibold text-light-primary hover:underline"
            >
              Back to Login
            </button>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[48px] px-6 py-3 rounded-md bg-light-primary text-light-on-primary font-label text-[15px] font-semibold hover:bg-forest-emerald transition-colors disabled:opacity-60"
            >
              {loading ? 'Updating...' : 'Reset Password'}
            </button>
          </div>
        </form>
      )}
      </div>
    </div>
  );
};
