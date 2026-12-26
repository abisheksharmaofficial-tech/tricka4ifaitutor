import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type { AuthUser } from '../types';
import {
  completeAdminRedirectSignIn,
  getFreshAdminFirebaseIdToken,
  signInConnectedAdminWithGoogle,
} from '../firebase';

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

const UNSAFE_LOGIN_INPUT_RE =
  /(?:<\s*\/?\s*(?:script|iframe|object|embed)\b|javascript\s*:|\bon(?:error|load|click)\s*=|\bunion\s+(?:all\s+)?select\b|\b(?:drop|alter|truncate)\s+(?:table|database)\b|__proto__|\$(?:ne|gt|lt|where|regex)\b|'\s*(?:or|and)\s+['"\d]+=['"\d]+|\0)/i;

async function readSafeApiJson(res: Response): Promise<{
  data: Record<string, unknown>;
  isHtml: boolean;
}> {
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text().catch(() => '');
  if (!text.trim()) return { data: {}, isHtml: false };
  const looksHtml = ct.includes('text/html') || /^\s*<(?:!doctype|html|head|body)\b/i.test(text);
  if (looksHtml) {
    return {
      isHtml: true,
      data: {
        code: 'API_HTML_RESPONSE',
        detail:
          'Cloudflare/সার্ভার থেকে JSON-এর বদলে HTML পাওয়া গেছে। Cloudflare Pages-এ API_BACKEND_URL সেট করা আছে কিনা দেখুন।',
      },
    };
  }
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    return { data: parsed && typeof parsed === 'object' ? parsed : {}, isHtml: false };
  } catch {
    return { data: {}, isHtml: false };
  }
}

type AdminModalTab = 'google' | 'login' | 'register';

export const LoginScreen: React.FC<LoginScreenProps> = ({ authNotice, onAuthenticated }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [hpTrap, setHpTrap] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockoutSec, setLockoutSec] = useState(0);

  // Hidden Admin Modal (revealed strictly on 5 taps on TRICK A4IF CYBER TEAM)
  const tapTimestampsRef = useRef<number[]>([]);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminModalTab>('google');
  const [adminSigningIn, setAdminSigningIn] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminSuccessMsg, setAdminSuccessMsg] = useState('');
  const [adminBootstrapAvailable, setAdminBootstrapAvailable] = useState<boolean | null>(null);

  // Admin Email + Password Login State
  const [adminLoginEmail, setAdminLoginEmail] = useState('');
  const [adminLoginPassword, setAdminLoginPassword] = useState('');
  const [showAdminLoginPass, setShowAdminLoginPass] = useState(false);

  // Create Admin Account State
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [existingAdminEmail, setExistingAdminEmail] = useState('');
  const [existingAdminPassword, setExistingAdminPassword] = useState('');
  const [setupKeyInput, setSetupKeyInput] = useState('');
  const [authVerifyMode, setAuthVerifyMode] = useState<'admin_login' | 'setup_key'>('admin_login');

  React.useEffect(() => {
    if (lockoutSec <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSec]);

  React.useEffect(() => {
    if (
      authNotice &&
      /(?:অ্যাডমিন|ফায়ারবেস|গুগল|Firebase|ADMIN_|FIREBASE_|AUTH_ME|SERVERLESS_|API_HTML_RESPONSE|BACKEND_URL)/i.test(
        authNotice
      )
    ) {
      setAdminError(authNotice);
      setAdminModalOpen(true);
    }
  }, [authNotice]);

  const fetchAdminStatus = React.useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      const { data, isHtml } = await readSafeApiJson(res);
      if (res.ok && !isHtml && typeof data.adminBootstrapAvailable === 'boolean') {
        setAdminBootstrapAvailable(data.adminBootstrapAvailable);
      }
    } catch {
      // Ignore transient status fetch errors
    }
  }, []);

  React.useEffect(() => {
    if (adminModalOpen) {
      void fetchAdminStatus();
    }
  }, [adminModalOpen, fetchAdminStatus]);

  React.useEffect(() => {
    if (authNotice) return;
    let active = true;
    completeAdminRedirectSignIn()
      .then(async (redirectResult) => {
        if (!active || !redirectResult?.idToken) return;
        setAdminModalOpen(true);
        setAdminTab('google');
        setAdminSigningIn(true);
        setAdminError('');
        const res = await fetch('/api/auth/firebase-admin', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Firebase-Id-Token': redirectResult.idToken,
          },
          body: JSON.stringify({ idToken: redirectResult.idToken, hp_trap: '' }),
        });
        const { data, isHtml } = await readSafeApiJson(res);
        if (!active) return;
        if (!res.ok || isHtml || !data?.user) {
          const codeHint = data?.code ? ` [${String(data.code)}]` : '';
          throw new Error(
            String(data.detail || data.error || 'অ্যাডমিন যাচাই ব্যর্থ হয়েছে।') + codeHint
          );
        }
        const meRes = await fetch('/api/auth/me', {
          credentials: 'include',
          headers: {
            ...(data.token ? { Authorization: `Bearer ${String(data.token)}` } : {}),
            'X-Firebase-Id-Token': redirectResult.idToken,
          },
        });
        const { data: meData, isHtml: meHtml } = await readSafeApiJson(meRes);
        if (!active) return;
        if (!meRes.ok || meHtml || !meData?.user || meData?.authenticated === false) {
          const codeHint = meData?.code ? ` [${String(meData.code)}]` : '';
          throw new Error(
            String(meData?.detail || meData?.error || 'সেশন যাচাই করা যায়নি।') + codeHint
          );
        }
        setAdminModalOpen(false);
        onAuthenticated(String(meData.token || data.token), meData.user as AuthUser);
      })
      .catch((err) => {
        if (!active) return;
        setAdminModalOpen(true);
        setAdminError(err instanceof Error ? err.message : 'গুগল সাইন-ইন সম্পন্ন করা যায়নি।');
      })
      .finally(() => {
        if (active) setAdminSigningIn(false);
      });
    return () => {
      active = false;
    };
  }, [authNotice, onAuthenticated]);

  const handleLogoSecretTap = () => {
    const now = Date.now();
    const recent = tapTimestampsRef.current.filter((t) => now - t <= 3500);
    recent.push(now);
    tapTimestampsRef.current = recent;
    if (recent.length >= 5) {
      tapTimestampsRef.current = [];
      setAdminError('');
      setAdminSuccessMsg('');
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
        body: JSON.stringify({ email: cleanEmail, password, deviceId, hp_trap: hpTrap }),
      });
      const { data, isHtml } = await readSafeApiJson(res);
      if (res.status === 429) {
        const waitSec = Math.max(5, Number(data.retryAfterSec || 60));
        setLockoutSec(waitSec);
        throw new Error(
          String(data.detail || `অতিরিক্ত চেষ্টা করা হয়েছে। ${waitSec} সেকেন্ড পর আবার চেষ্টা করুন।`)
        );
      }
      if (!res.ok || isHtml || !data?.user) {
        const codeHint = data?.code ? ` [${String(data.code)}]` : '';
        throw new Error(String(data.detail || data.error || 'লগইন ব্যর্থ হয়েছে।') + codeHint);
      }
      onAuthenticated(String(data.token || '__cookie__'), data.user as AuthUser);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'লগইন করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFirebaseAdminSignIn = async () => {
    setAdminError('');
    setAdminSuccessMsg('');
    setAdminSigningIn(true);
    try {
      const { idToken } = await signInConnectedAdminWithGoogle();
      const res = await fetch('/api/auth/firebase-admin', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Firebase-Id-Token': idToken,
        },
        body: JSON.stringify({ idToken, hp_trap: hpTrap }),
      });
      const { data, isHtml } = await readSafeApiJson(res);
      if (res.status === 429) {
        const waitSec = Math.max(5, Number(data.retryAfterSec || 60));
        throw new Error(
          String(
            data.detail || `অতিরিক্ত প্রচেষ্টা শনাক্ত হয়েছে। ${waitSec} সেকেন্ড পর আবার চেষ্টা করুন।`
          )
        );
      }
      if (!res.ok || isHtml || !data?.user) {
        const codeHint = data?.code ? ` [${String(data.code)}]` : '';
        throw new Error(
          String(data.detail || data.error || 'অ্যাডমিন যাচাই ব্যর্থ হয়েছে।') + codeHint
        );
      }
      const meRes = await fetch('/api/auth/me', {
        credentials: 'include',
        headers: {
          ...(data.token ? { Authorization: `Bearer ${String(data.token)}` } : {}),
          'X-Firebase-Id-Token': idToken,
        },
      });
      const { data: meData, isHtml: meHtml } = await readSafeApiJson(meRes);
      if (!meRes.ok || meHtml || !meData?.user || meData?.authenticated === false) {
        const codeHint = meData?.code ? ` [${String(meData.code)}]` : '';
        throw new Error(
          String(meData?.detail || meData?.error || 'সেশন যাচাই করা যায়নি।') + codeHint
        );
      }
      setAdminModalOpen(false);
      onAuthenticated(String(meData.token || data.token), meData.user as AuthUser);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'গুগল সাইন-ইন সম্পন্ন করা যায়নি।'
      );
    } finally {
      setAdminSigningIn(false);
    }
  };

  const handleAdminEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');
    setAdminSuccessMsg('');
    const cleanEmail = adminLoginEmail.trim().toLowerCase();
    if (!cleanEmail || !adminLoginPassword) {
      setAdminError('অ্যাডমিন ইমেইল এবং পাসওয়ার্ড দিন।');
      return;
    }
    if (
      UNSAFE_LOGIN_INPUT_RE.test(cleanEmail) ||
      UNSAFE_LOGIN_INPUT_RE.test(adminLoginPassword)
    ) {
      setAdminError('অবৈধ ক্যারেক্টার শনাক্ত হয়েছে।');
      return;
    }

    setAdminSigningIn(true);
    try {
      const res = await fetch('/api/auth/admin/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password: adminLoginPassword,
          hp_trap: hpTrap,
        }),
      });
      const { data, isHtml } = await readSafeApiJson(res);
      if (res.status === 429) {
        const waitSec = Math.max(5, Number(data.retryAfterSec || 60));
        throw new Error(
          String(data.detail || `অতিরিক্ত চেষ্টা হয়েছে। ${waitSec} সেকেন্ড পর আবার চেষ্টা করুন।`)
        );
      }
      if (!res.ok || isHtml || !data?.user) {
        const codeHint = data?.code ? ` [${String(data.code)}]` : '';
        throw new Error(
          String(data.detail || data.error || 'অ্যাডমিন লগইন ব্যর্থ হয়েছে।') + codeHint
        );
      }
      setAdminModalOpen(false);
      onAuthenticated(String(data.token || '__cookie__'), data.user as AuthUser);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'অ্যাডমিন লগইন করা যায়নি।');
    } finally {
      setAdminSigningIn(false);
    }
  };

  const handleCreateAdminSubmit = async (
    e?: React.FormEvent,
    withGoogleAuth = false
  ) => {
    if (e) e.preventDefault();
    setAdminError('');
    setAdminSuccessMsg('');

    const cleanName = regName.trim() || 'TRICK A4IF Admin';
    const cleanEmail = regEmail.trim().toLowerCase();
    if (!cleanEmail || !regPassword) {
      setAdminError('নতুন অ্যাডমিনের ইমেইল এবং শক্তিশালী পাসওয়ার্ড দিন।');
      return;
    }
    if (
      UNSAFE_LOGIN_INPUT_RE.test(cleanName) ||
      UNSAFE_LOGIN_INPUT_RE.test(cleanEmail) ||
      UNSAFE_LOGIN_INPUT_RE.test(regPassword)
    ) {
      setAdminError('অবৈধ ক্যারেক্টার বা ইনজেকশন প্যাটার্ন শনাক্ত হয়েছে।');
      return;
    }
    if (regPassword.length < 8 || !/[A-Za-z]/.test(regPassword) || !/[\d\W_]/.test(regPassword)) {
      setAdminError(
        'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং অক্ষরের সাথে অন্তত ১টি সংখ্যা বা বিশেষ চিহ্ন থাকতে হবে।'
      );
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setAdminError('দুটি পাসওয়ার্ড মেলেনি — অনুগ্রহ করে যাচাই করুন।');
      return;
    }

    setAdminSigningIn(true);
    try {
      let fbToken = await getFreshAdminFirebaseIdToken(false).catch(() => null);
      if (withGoogleAuth) {
        const googleRes = await signInConnectedAdminWithGoogle();
        fbToken = googleRes.idToken;
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (fbToken) {
        headers['X-Firebase-Id-Token'] = fbToken;
      }

      const payload: Record<string, string> = {
        name: cleanName,
        email: cleanEmail,
        password: regPassword,
        hp_trap: hpTrap,
      };
      if (!adminBootstrapAvailable) {
        if (authVerifyMode === 'admin_login' && existingAdminEmail.trim()) {
          payload.existingAdminEmail = existingAdminEmail.trim().toLowerCase();
          payload.existingAdminPassword = existingAdminPassword;
        } else if (authVerifyMode === 'setup_key' && setupKeyInput.trim()) {
          payload.setupKey = setupKeyInput.trim();
        }
      }

      const res = await fetch('/api/auth/admin/register', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(payload),
      });
      const { data, isHtml } = await readSafeApiJson(res);
      if (res.status === 429) {
        const waitSec = Math.max(5, Number(data.retryAfterSec || 60));
        throw new Error(
          String(data.detail || `অতিরিক্ত প্রচেষ্টা হয়েছে। ${waitSec} সেকেন্ড পর আবার চেষ্টা করুন।`)
        );
      }
      if (!res.ok || isHtml || !data?.user) {
        if (data?.code === 'ADMIN_SETUP_LOCKED') {
          setAdminBootstrapAvailable(false);
        }
        const codeHint = data?.code ? ` [${String(data.code)}]` : '';
        throw new Error(
          String(data.detail || data.error || 'অ্যাডমিন অ্যাকাউন্ট তৈরি করা যায়নি।') + codeHint
        );
      }

      setAdminBootstrapAvailable(false);
      setAdminSuccessMsg('নতুন অ্যাডমিন অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে! ড্যাশবোর্ডে প্রবেশ করা হচ্ছে...');
      setAdminModalOpen(false);
      onAuthenticated(String(data.token || '__cookie__'), data.user as AuthUser);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'অ্যাডমিন অ্যাকাউন্ট তৈরি করা যায়নি।'
      );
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
            <button
              type="button"
              onClick={handleLogoSecretTap}
              className="select-none cursor-pointer rounded-lg px-2 py-1 font-mono-tabular text-xs font-bold tracking-wider text-emerald-300 transition hover:text-emerald-200 focus:outline-none"
            >
              TRICK A4IF CYBER TEAM
            </button>
            <h1 className="mt-2 font-display text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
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
            {/* Hidden Honeypot Anti-Dummy Field */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              aria-hidden="true"
              autoComplete="off"
              value={hpTrap}
              onChange={(e) => setHpTrap(e.target.value)}
              className="sr-only"
            />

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
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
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

      {/* Hidden Admin Authentication & Account Creation Modal */}
      {adminModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin Authentication"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md"
          onClick={() => {
            if (!adminSigningIn) setAdminModalOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-3xl border border-indigo-500/35 bg-[#090E1B] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-100">
                  অ্যাডমিন প্যানেল প্রবেশ ও অ্যাকাউন্ট
                </h2>
                <p className="text-[11px] text-slate-400">
                  গুগল সাইন-ইন, ইমেইল লগইন অথবা নতুন অ্যাডমিন অ্যাকাউন্ট তৈরি
                </p>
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

            {/* 3 Clean Mode Tabs */}
            <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl border border-white/[0.08] bg-[#050811] p-1">
              <button
                type="button"
                disabled={adminSigningIn}
                onClick={() => {
                  setAdminTab('google');
                  setAdminError('');
                  setAdminSuccessMsg('');
                }}
                className={`rounded-lg px-2 py-2 text-[11px] font-semibold transition ${
                  adminTab === 'google'
                    ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Google সাইন-ইন
              </button>
              <button
                type="button"
                disabled={adminSigningIn}
                onClick={() => {
                  setAdminTab('login');
                  setAdminError('');
                  setAdminSuccessMsg('');
                }}
                className={`rounded-lg px-2 py-2 text-[11px] font-semibold transition ${
                  adminTab === 'login'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                অ্যাডমিন লগইন
              </button>
              <button
                type="button"
                disabled={adminSigningIn}
                onClick={() => {
                  setAdminTab('register');
                  setAdminError('');
                  setAdminSuccessMsg('');
                }}
                className={`rounded-lg px-2 py-2 text-[11px] font-semibold transition ${
                  adminTab === 'register'
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                অ্যাডমিন তৈরি
              </button>
            </div>

            {adminError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{adminError}</span>
              </div>
            )}

            {adminSuccessMsg && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{adminSuccessMsg}</span>
              </div>
            )}

            {adminTab === 'google' && (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-3 text-[11.5px] leading-relaxed text-indigo-200">
                  <div className="mb-1 flex items-center gap-1.5 font-semibold text-indigo-100">
                    <ShieldCheck className="h-3.5 w-3.5 text-indigo-300" />
                    <span>কানেক্টেড ফায়ারবেস ভেরিফিকেশন</span>
                  </div>
                  অনুমোদিত মালিক অথবা এখানে যুক্ত করা অ্যাডমিন গুগল অ্যাকাউন্ট দিয়ে সরাসরি প্রবেশ করা যাবে। Cloudflare Pages ব্যবহার করলে ডোমেইনটি Firebase Authorized Domains-এ এবং API_BACKEND_URL সেট থাকতে হবে।
                </div>

                <button
                  type="button"
                  disabled={adminSigningIn}
                  onClick={() => void handleFirebaseAdminSignIn()}
                  className="btn-glossy flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white px-4 py-3 text-xs font-bold text-slate-900 shadow-lg hover:bg-slate-100 disabled:opacity-55"
                >
                  {adminSigningIn ? (
                    <Loader2 className="h-4 w-4 animate-spin text-slate-900" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-slate-800" />
                  )}
                  <span>
                    {adminSigningIn ? 'ফায়ারবেস যাচাই হচ্ছে...' : 'Google দিয়ে সরাসরি সাইন ইন করুন'}
                  </span>
                </button>
              </div>
            )}

            {adminTab === 'login' && (
              <form onSubmit={handleAdminEmailLogin} className="mt-4 space-y-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-300">অ্যাডমিন ইমেইল</span>
                  <div className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#060911] px-3 py-2 focus-within:border-emerald-500">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={adminLoginEmail}
                      onChange={(e) => setAdminLoginEmail(e.target.value)}
                      className="w-full bg-transparent text-xs text-slate-100 outline-none"
                    />
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-300">অ্যাডমিন পাসওয়ার্ড</span>
                  <div className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#060911] px-3 py-2 focus-within:border-emerald-500">
                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      type={showAdminLoginPass ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={adminLoginPassword}
                      onChange={(e) => setAdminLoginPassword(e.target.value)}
                      className="w-full bg-transparent text-xs text-slate-100 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminLoginPass((v) => !v)}
                      className="text-slate-400 hover:text-slate-200"
                      aria-label="Toggle admin login password"
                    >
                      {showAdminLoginPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={adminSigningIn}
                  className="btn-glossy flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-55"
                >
                  {adminSigningIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                  <span>{adminSigningIn ? 'যাচাই হচ্ছে...' : 'অ্যাডমিন লগইন করুন'}</span>
                </button>
              </form>
            )}

            {adminTab === 'register' && (
              <form
                onSubmit={(e) => void handleCreateAdminSubmit(e, false)}
                className="mt-4 max-h-[62vh] space-y-3 overflow-y-auto pr-1"
              >
                <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3 py-2 text-[11px] leading-relaxed text-cyan-100">
                  {adminBootstrapAvailable
                    ? 'প্রথমবার অ্যাডমিন অ্যাকাউন্ট সেটআপ উন্মুক্ত রয়েছে। তৈরি করার পর এটি নিরাপত্তার জন্য স্বয়ংক্রিয়ভাবে লক হয়ে যাবে।'
                    : 'অতিরিক্ত অ্যাডমিন তৈরি করতে নতুন তথ্যের সাথে বর্তমান অ্যাডমিন ইমেইল-পাসওয়ার্ড, Setup Key অথবা অনুমোদিত Google দিয়ে যাচাই করুন।'}
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-300">অ্যাডমিনের নাম</span>
                  <div className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#060911] px-3 py-2 focus-within:border-cyan-400">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full bg-transparent text-xs text-slate-100 outline-none"
                    />
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-300">নতুন অ্যাডমিন ইমেইল</span>
                  <div className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#060911] px-3 py-2 focus-within:border-cyan-400">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className="w-full bg-transparent text-xs text-slate-100 outline-none"
                    />
                  </div>
                </label>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-300">পাসওয়ার্ড (৮+ অক্ষর)</span>
                    <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#060911] px-2.5 py-2 focus-within:border-cyan-400">
                      <input
                        type={showRegPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        className="w-full bg-transparent text-xs text-slate-100 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPass((v) => !v)}
                        className="text-slate-400 hover:text-slate-200"
                        aria-label="Toggle register password"
                      >
                        {showRegPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-300">পুনরায় পাসওয়ার্ড</span>
                    <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#060911] px-2.5 py-2 focus-within:border-cyan-400">
                      <input
                        type={showRegPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        className="w-full bg-transparent text-xs text-slate-100 outline-none"
                      />
                    </div>
                  </label>
                </div>

                {adminBootstrapAvailable === false && (
                  <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#050811] p-3">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-amber-200">নিরাপত্তা যাচাই</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setAuthVerifyMode('admin_login')}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            authVerifyMode === 'admin_login'
                              ? 'bg-amber-500/25 text-amber-200'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          বর্তমান অ্যাডমিন
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthVerifyMode('setup_key')}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            authVerifyMode === 'setup_key'
                              ? 'bg-amber-500/25 text-amber-200'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Setup Key
                        </button>
                      </div>
                    </div>

                    {authVerifyMode === 'admin_login' ? (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="email"
                          placeholder="বর্তমান অ্যাডমিন ইমেইল"
                          value={existingAdminEmail}
                          onChange={(e) => setExistingAdminEmail(e.target.value)}
                          className="rounded-lg border border-white/[0.1] bg-[#090E1B] px-2.5 py-1.5 text-[11px] text-slate-100 outline-none focus:border-amber-400"
                        />
                        <input
                          type="password"
                          placeholder="বর্তমান পাসওয়ার্ড"
                          value={existingAdminPassword}
                          onChange={(e) => setExistingAdminPassword(e.target.value)}
                          className="rounded-lg border border-white/[0.1] bg-[#090E1B] px-2.5 py-1.5 text-[11px] text-slate-100 outline-none focus:border-amber-400"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#090E1B] px-2.5 py-1.5">
                        <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                        <input
                          type="password"
                          placeholder="ADMIN_SETUP_KEY"
                          value={setupKeyInput}
                          onChange={(e) => setSetupKeyInput(e.target.value)}
                          className="w-full bg-transparent text-[11px] text-slate-100 outline-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={adminSigningIn}
                    className="btn-glossy flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-55"
                  >
                    {adminSigningIn ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    <span>
                      {adminSigningIn ? 'অ্যাকাউন্ট তৈরি হচ্ছে...' : 'অ্যাডমিন অ্যাকাউন্ট তৈরি করুন'}
                    </span>
                  </button>

                  {adminBootstrapAvailable === false && (
                    <button
                      type="button"
                      disabled={adminSigningIn}
                      onClick={() => void handleCreateAdminSubmit(undefined, true)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-4 py-2 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-55"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>অথবা Google সাইন-ইন দিয়ে অনুমোদন ও তৈরি করুন</span>
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
