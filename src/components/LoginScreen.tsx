import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { AuthUser } from '../types';
import {
  completeAdminRedirectSignIn,
  signInConnectedAdminWithGoogle,
} from '../firebase';
import { TrickA4ifLogo } from './TrickA4ifLogo';

interface LoginScreenProps {
  authNotice?: string;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

function getOrCreateDeviceId(): string {
  const key = 'tricka4if_device_id';
  try {
    const existing = localStorage.getItem(key);
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const raw =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `dev_${crypto.randomUUID().replace(/-/g, '')}`
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const safe = raw.slice(0, 48);
    localStorage.setItem(key, safe);
    return safe;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

async function readJsonSafely(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    throw new Error(
      res.status >= 500
        ? `সার্ভার এরর (${res.status}): অনুগ্রহ করে Vercel Runtime Logs চেক করুন।`
        : text.slice(0, 140) || `অপ্রত্যাশিত রেসপন্স (${res.status})`
    );
  }
}

function formatFirebaseErrorMessage(err: unknown): string {
  const rawMessage = err instanceof Error ? err.message : 'গুগল সাইন-ইন সম্পন্ন করা যায়নি।';
  if (rawMessage.includes('auth/popup-blocked')) {
    return 'ব্রাউজার গুগল সাইন-ইন পপআপ ব্লক করেছে। Address bar থেকে Pop-ups Allow করুন এবং ad-blocker সাময়িক বন্ধ রেখে আবার চেষ্টা করুন।';
  }
  if (rawMessage.includes('auth/popup-closed-by-user')) {
    return 'সাইন-ইন পপআপটি বন্ধ করে দেওয়া হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
  if (rawMessage.includes('auth/unauthorized-domain')) {
    return 'এই ডোমেইনটি Firebase Authorized domains লিস্টে নেই। Firebase Console-এ ডোমেইনটি যোগ করুন।';
  }
  return rawMessage;
}

const UNSAFE_LOGIN_INPUT_RE =
  /(?:<script\b|javascript:|__proto__|\$ne\b|\$where\b|'\s*or\s+['"\d]+=['"\d]+|\0)/i;

export const LoginScreen: React.FC<LoginScreenProps> = ({ authNotice, onAuthenticated }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockoutSec, setLockoutSec] = useState(0);

  // Hidden Admin Modal (revealed strictly on 5 taps on the TRICK A4IF logo)
  const tapTimestampsRef = useRef<number[]>([]);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminSigningIn, setAdminSigningIn] = useState(false);
  const [adminError, setAdminError] = useState('');

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSec]);

  const exchangeFirebaseAdminToken = async (idToken: string) => {
    const res = await fetch('/api/auth/firebase-admin', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const data = await readJsonSafely(res);
    if (res.status === 429) {
      const waitSec = Math.max(5, Number(data.retryAfterSec || 60));
      throw new Error(
        typeof data.detail === 'string'
          ? data.detail
          : `অতিরিক্ত প্রচেষ্টা শনাক্ত হয়েছে। ${waitSec} সেকেন্ড পর আবার চেষ্টা করুন।`
      );
    }
    if (!res.ok) {
      throw new Error(
        typeof data.detail === 'string' ? data.detail : 'অ্যাডমিন যাচাই ব্যর্থ হয়েছে।'
      );
    }
    if (typeof data.token !== 'string' || !data.user) {
      throw new Error('সার্ভার থেকে সঠিক অ্যাডমিন সেশন পাওয়া যায়নি।');
    }
    setAdminModalOpen(false);
    onAuthenticated(data.token, data.user as AuthUser);
  };

  useEffect(() => {
    let active = true;
    const finishRedirectLogin = async () => {
      try {
        const result = await completeAdminRedirectSignIn();
        if (!active || !result) return;
        setAdminModalOpen(true);
        setAdminSigningIn(true);
        setAdminError('');
        await exchangeFirebaseAdminToken(result.idToken);
      } catch (err) {
        if (!active) return;
        setAdminModalOpen(true);
        setAdminError(formatFirebaseErrorMessage(err));
      } finally {
        if (active) setAdminSigningIn(false);
      }
    };
    void finishRedirectLogin();
    return () => {
      active = false;
    };
  }, []);

  const handleLogoSecretTap = () => {
    const now = Date.now();
    const recent = tapTimestampsRef.current.filter((t) => now - t <= 3500);
    recent.push(now);
    tapTimestampsRef.current = recent;
    if (recent.length >= 5) {
      tapTimestampsRef.current = [];
      setAdminError('');
      setAdminModalOpen(true);
    }
  };

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSec > 0) return;
    setErrorMsg('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('আপনার ইমেইল এবং পাসওয়ার্ড দিন।');
      return;
    }
    if (UNSAFE_LOGIN_INPUT_RE.test(cleanEmail) || UNSAFE_LOGIN_INPUT_RE.test(password)) {
      setErrorMsg('অবৈধ ক্যারেক্টার শনাক্ত হয়েছে। অনুগ্রহ করে সঠিক ইমেইল ও পাসওয়ার্ড দিন।');
      return;
    }

    setSubmitting(true);
    try {
      const deviceId = getOrCreateDeviceId();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password, deviceId }),
      });
      const data = await readJsonSafely(res);
      if (res.status === 429) {
        const waitSec = Math.max(5, Number(data.retryAfterSec || 60));
        setLockoutSec(waitSec);
        throw new Error(
          typeof data.detail === 'string'
            ? data.detail
            : `অতিরিক্ত চেষ্টা করা হয়েছে। ${waitSec} সেকেন্ড পর আবার চেষ্টা করুন।`
        );
      }
      if (!res.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : 'লগইন ব্যর্থ হয়েছে।');
      }
      if (typeof data.token !== 'string' || !data.user) {
        throw new Error('সার্ভার থেকে সঠিক লগইন ডেটা পাওয়া যায়নি।');
      }
      onAuthenticated(data.token, data.user as AuthUser);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'লগইন করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFirebaseAdminSignIn = async () => {
    setAdminError('');
    setAdminSigningIn(true);
    try {
      const result = await signInConnectedAdminWithGoogle();
      if (result.redirecting) {
        return;
      }
      await exchangeFirebaseAdminToken(result.idToken);
    } catch (err) {
      setAdminError(formatFirebaseErrorMessage(err));
    } finally {
      setAdminSigningIn(false);
    }
  };

  return (
    <div className="obsidian-shell-bg flex min-h-[100dvh] w-screen items-center justify-center overflow-y-auto p-4 text-slate-100">
      <div className="relative w-full max-w-md">
        <div className="pointer-events-none absolute -left-10 -top-12 h-44 w-44 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-12 -right-10 h-44 w-44 rounded-full bg-cyan-500/15 blur-3xl" />

        <div className="glass-panel relative overflow-hidden rounded-3xl border border-white/[0.12] bg-[#080D18]/95 p-6 shadow-2xl sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3">
              <TrickA4ifLogo size="lg" onClick={handleLogoSecretTap} />
            </div>
            <div className="inline-flex items-center gap-1.5 font-mono-tabular text-[11px] font-semibold tracking-wider text-emerald-300">
              <Sparkles className="h-3 w-3" />
              <span>TRICK A4IF CYBER TEAM</span>
            </div>
            <h1 className="mt-3 font-display text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
              শিক্ষার্থী স্টুডিও লগইন
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              অ্যাডমিনের দেওয়া আপনার ইমেইল ও পাসওয়ার্ড দিয়ে স্টুডিওতে প্রবেশ করুন।
            </p>
          </div>

          {authNotice && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{authNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleStudentLogin} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">ইমেইল ঠিকানা</span>
              <div className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#060911] px-3.5 py-2.5 focus-within:border-emerald-500">
                <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent text-sm text-slate-100 outline-none"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">পাসওয়ার্ড</span>
              <div className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#060911] px-3.5 py-2.5 focus-within:border-emerald-500">
                <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent text-sm text-slate-100 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="text-slate-400 hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting || lockoutSec > 0}
              className="btn-glossy btn-primary-neon flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              <span>
                {lockoutSec > 0
                  ? `অপেক্ষা করুন (${lockoutSec}s)`
                  : submitting
                    ? 'যাচাই হচ্ছে...'
                    : 'লগইন করুন'}
              </span>
            </button>
          </form>
        </div>
      </div>

      {/* Hidden Firebase Admin Sign-In Modal */}
      {adminModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Firebase Admin Authentication"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => {
            if (!adminSigningIn) setAdminModalOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm overflow-hidden rounded-3xl border border-indigo-500/35 bg-[#090E1B] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <TrickA4ifLogo size="md" />
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-100">
                    অ্যাডমিন প্যানেল প্রবেশ
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    ফায়ারবেস সংযুক্ত ডাইরেক্ট গুগল সাইন-ইন
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={adminSigningIn}
                onClick={() => setAdminModalOpen(false)}
                className="rounded-lg border border-white/[0.1] bg-[#141A29] p-1.5 text-slate-400 hover:text-white disabled:opacity-45"
                aria-label="Close admin dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-3 text-[11.5px] leading-relaxed text-indigo-200">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-indigo-100">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-300" />
                <span>কানেক্টেড ফায়ারবেস ভেরিফিকেশন</span>
              </div>
              শুধুমাত্র এই অ্যাপে কানেক্টেড অনুমোদিত গুগল অ্যাকাউন্ট দিয়েই সরাসরি অ্যাডমিন প্যানেলে লগইন করা যাবে। অন্য কোনো ইমেইল গ্রহণযোগ্য নয়।
            </div>

            {adminError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{adminError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={adminSigningIn}
              onClick={() => void handleFirebaseAdminSignIn()}
              className="btn-glossy mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white px-4 py-3 text-xs font-bold text-slate-900 shadow-lg hover:bg-slate-100 disabled:opacity-55"
            >
              {adminSigningIn ? (
                <Loader2 className="h-4 w-4 animate-spin text-slate-900" />
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.5l3.7 2.9c2.2-2 3.7-5 3.7-8.6z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.3 14.8c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3L1.6 7.4C.6 9.4 0 11.6 0 14s.6 4.6 1.6 6.6l3.7-2.8z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.2 0 6-1.1 8-2.9l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 21.4 7.4 24 12 24z"
                  />
                </svg>
              )}
              <span>
                {adminSigningIn ? 'ফায়ারবেস যাচাই হচ্ছে...' : 'Google দিয়ে সরাসরি সাইন ইন করুন'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
