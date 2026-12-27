import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpDown,
  Award,
  Box,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  GraduationCap,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Smartphone,
  Star,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  ActiveProviderStatus,
  AdminAccountSummary,
  AdminConnectedApiMonitorRow,
  AdminOverviewStats,
  AdminUserDetail,
  AdminUserSummary,
  AuthUser,
  GlobalModelMeta,
  ProviderEntry,
  SubscriptionEffectiveStatus,
} from '../types';
import { ApiSettingsModal } from './ApiSettingsModal';
import {
  ALLOWED_ADMIN_EMAIL,
  FIREBASE_CONSOLE_LINKS,
  firebaseConfig,
  getFreshAdminFirebaseIdToken,
  signOutFirebaseAdmin,
  syncGlobalModelToFirestore,
  syncStudentToFirestore,
  listStudentsFromFirestore,
  deleteStudentFromFirestore,
} from '../firebase';
import { unlockBrowserAudioGesture } from '../utils/apiBase';

interface AdminDashboardProps {
  authUser: AuthUser;
  authToken: string;
  onLogout: (notice?: string) => void;
  onTokenRefreshed?: (newToken: string) => void;
  onEnterClassroom?: () => void;
}

function formatDurationCompact(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}ঘ ${mins}মি`;
  if (mins > 0) return `${mins}মি ${secs}সে`;
  return `${secs}সে`;
}

function formatDateBn(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTimeBn(iso: string | null): string {
  if (!iso) return 'কখনো লগইন করেনি';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusBadgeMeta(status: SubscriptionEffectiveStatus) {
  if (status === 'active') {
    return {
      label: 'সক্রিয় (Active)',
      cls: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
    };
  }
  if (status === 'paused') {
    return {
      label: 'স্থগিত (Paused)',
      cls: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
    };
  }
  return {
    label: 'মেয়াদ শেষ (Expired)',
    cls: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
  };
}

type AdminSortKey = 'newest' | 'xp' | 'study' | 'devices' | 'expiry';

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

const ADMIN_USERS_CACHE_KEY = 'tricka4if_admin_users_cache_v1';

function readCachedUsers(): AdminUserSummary[] {
  try {
    const raw = window.localStorage.getItem(ADMIN_USERS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AdminUserSummary[]) : [];
  } catch {
    return [];
  }
}

function writeCachedUsers(list: AdminUserSummary[]): void {
  try {
    window.localStorage.setItem(ADMIN_USERS_CACHE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

const R2_MODEL_ORIGIN =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.workers.dev')
    ? ''
    : 'https://tricka4ifaitutor.abishek-sharma-official.workers.dev';

async function safeReadJson(res: Response): Promise<Record<string, unknown>> {
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text().catch(() => '');
  if (!text.trim()) return {};
  if (res.status === 413) {
    return {
      code: 'PAYLOAD_TOO_LARGE',
      detail:
        'ফাইলটি Vercel-এর সর্বোচ্চ 4.5 MB রিকোয়েস্ট সীমার চেয়ে বড় (HTTP 413)। অনুগ্রহ করে .glb ফাইলটি ৪ MB-এর নিচে কম্প্রেস (Draco/Blender) করে আবার আপলোড করুন।',
    };
  }
  if (ct.includes('text/html') || /^\s*<(?:!doctype|html|head|body)\b/i.test(text)) {
    return {
      code: 'API_HTML_RESPONSE',
      detail: `সার্ভার থেকে JSON-এর বদলে HTML সাড়া এসেছে (HTTP ${res.status})।`,
    };
  }
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {
      code: 'NON_JSON_RESPONSE',
      detail: `সার্ভার থেকে অপ্রত্যাশিত সাড়া এসেছে (HTTP ${res.status}): ${text.slice(0, 120)}`,
    };
  }
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  authUser,
  authToken,
  onLogout,
  onTokenRefreshed,
  onEnterClassroom,
}) => {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [allConnectedApis, setAllConnectedApis] = useState<AdminConnectedApiMonitorRow[]>([]);
  const [stats, setStats] = useState<AdminOverviewStats>({
    totalUsers: 0,
    activeUsers: 0,
    pausedUsers: 0,
    expiredUsers: 0,
    totalXp: 0,
    totalStudySeconds: 0,
    totalQuizzes: 0,
    totalUserConnectedApis: 0,
    totalUserActiveApis: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [vercelSecretMissing, setVercelSecretMissing] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const [adminToolsOpen, setAdminToolsOpen] = useState(false);
  const adminToolsRef = useRef<HTMLDivElement | null>(null);
  const [deployGuideOpen, setDeployGuideOpen] = useState(false);

  // Admin Accounts Manager State
  const [adminAccountsModalOpen, setAdminAccountsModalOpen] = useState(false);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountSummary[]>([]);
  const [loadingAdminAccounts, setLoadingAdminAccounts] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [showNewAdminPass, setShowNewAdminPass] = useState(false);
  const [savingAdminAccount, setSavingAdminAccount] = useState(false);
  const [adminAccountsError, setAdminAccountsError] = useState('');

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (adminToolsRef.current && !adminToolsRef.current.contains(e.target as Node)) {
        setAdminToolsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAdminToolsOpen(false);
        setDeployGuideOpen(false);
        setAdminAccountsModalOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionEffectiveStatus>('all');
  const [sortBy, setSortBy] = useState<AdminSortKey>('newest');

  // Simplified Create User Modal State (Email, Password, Subscription, Device Limit ONLY)
  const [createOpen, setCreateOpen] = useState(false);
  const [newAccountRole, setNewAccountRole] = useState<'user' | 'admin'>('user');
  const [newCreateAdminName, setNewCreateAdminName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [newSubDays, setNewSubDays] = useState<number>(30);
  const [newIsLifetime, setNewIsLifetime] = useState(false);
  const [newSubStatus, setNewSubStatus] = useState<'active' | 'paused'>('active');
  const [newMaxDevices, setNewMaxDevices] = useState<number>(1);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // User A-to-Z Inspector Drawer
  const [selectedUser, setSelectedUser] = useState<AdminUserDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [editMaxDevices, setEditMaxDevices] = useState<number>(1);
  const [editNewPassword, setEditNewPassword] = useState('');
  const [showEditPass, setShowEditPass] = useState(false);
  const [customDaysInput, setCustomDaysInput] = useState(30);
  const [savingPatch, setSavingPatch] = useState(false);
  const [drawerError, setDrawerError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // AI API Settings Modal
  const [providers, setProviders] = useState<ProviderEntry[]>([]);
  const [activeProvider, setActiveProvider] = useState<ActiveProviderStatus | null>(null);
  const [apiModalOpen, setApiModalOpen] = useState(false);

  // Ephemeral Admin-only API key reveal & copy state (never stored in localStorage)
  const [revealedKeys, setRevealedKeys] = useState<Record<string, string>>({});
  const [revealingKeyId, setRevealingKeyId] = useState<string | null>(null);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (Object.keys(revealedKeys).length === 0) return;
    const expiryTimer = window.setTimeout(() => {
      setRevealedKeys({});
    }, 45_000);
    return () => window.clearTimeout(expiryTimer);
  }, [revealedKeys]);

  const selectedUserId = selectedUser?.id || '';
  useEffect(() => {
    setRevealedKeys((prev) => {
      if (Object.keys(prev).length === 0) return prev;
      if (!selectedUserId) return {};
      const next: Record<string, string> = {};
      for (const [key, val] of Object.entries(prev)) {
        if (key.startsWith('admin:') || key.startsWith(`${selectedUserId}:`)) {
          next[key] = val;
        }
      }
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });
  }, [selectedUserId]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      setRevealedKeys({});
    };
  }, []);

  // Global 3D Model Manager (Upload & Lock for all students)
  const [globalModelMeta, setGlobalModelMeta] = useState<GlobalModelMeta | null>(null);
  const [lockOnUpload, setLockOnUpload] = useState(true);
  const [uploadingModel, setUploadingModel] = useState(false);
  const [updatingModelLock, setUpdatingModelLock] = useState(false);
  const modelFileInputRef = useRef<HTMLInputElement | null>(null);

  const latestTokenRef = useRef(authToken);
  latestTokenRef.current = authToken;

  const authHeaders = useMemo<Record<string, string>>(() => {
    const h: Record<string, string> = {};
    if (authToken && authToken !== '__cookie__') {
      h.Authorization = `Bearer ${authToken}`;
    }
    return h;
  }, [authToken]);

  const buildAdminHeaders = useCallback(
    async (
      extra?: HeadersInit,
      forceFbRefresh = false,
      overrideBearer?: string
    ): Promise<Record<string, string>> => {
      const merged: Record<string, string> = {};
      if (extra) {
        new Headers(extra).forEach((v, k) => {
          merged[k] = v;
        });
      }
      const activeTok = overrideBearer ?? latestTokenRef.current;
      if (activeTok && activeTok !== '__cookie__' && !merged.Authorization && !merged.authorization) {
        merged.Authorization = `Bearer ${activeTok}`;
      }
      const fbTok = await getFreshAdminFirebaseIdToken(forceFbRefresh).catch(() => null);
      if (fbTok) {
        merged['X-Firebase-Id-Token'] = fbTok;
      }
      return merged;
    },
    []
  );

  const refreshAdminSession = useCallback(async (): Promise<string | null> => {
    const fbTok = await getFreshAdminFirebaseIdToken(true).catch(() => null);
    if (!fbTok) return null;
    try {
      const res = await fetch('/api/auth/firebase-admin', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Firebase-Id-Token': fbTok,
        },
        body: JSON.stringify({ idToken: fbTok }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.token) {
        const nextTok = String(data.token);
        latestTokenRef.current = nextTok;
        onTokenRefreshed?.(nextTok);
        return nextTok;
      }
    } catch {
      // Ignore network hiccup during silent refresh
    }
    return null;
  }, [onTokenRefreshed]);

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}): Promise<Response> => {
      const hdrs = await buildAdminHeaders(init.headers, false);
      let res = await fetch(url, {
        ...init,
        credentials: 'include',
        headers: hdrs,
      });
      if (res.status === 401 || res.status === 403) {
        const refreshedTok = await refreshAdminSession();
        if (refreshedTok) {
          const retryHdrs = await buildAdminHeaders(init.headers, false, refreshedTok);
          res = await fetch(url, {
            ...init,
            credentials: 'include',
            headers: retryHdrs,
          });
        }
      }
      return res;
    },
    [buildAdminHeaders, refreshAdminSession]
  );

  useEffect(() => {
    let active = true;
    fetch('/api/health', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (!active || !h) return;
        if (h.hostingRuntime === 'vercel-serverless' && h.hasSessionSecretEnv === false) {
          setVercelSecretMissing(true);
        } else {
          setVercelSecretMissing(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg('');
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const syncProviderStatus = useCallback((list: ProviderEntry[], activeId: string | null) => {
    const active =
      list.find((p) => p.id === activeId && p.enabled && p.hasKey) ||
      list.find((p) => p.enabled && p.hasKey) ||
      null;
    setActiveProvider(
      active
        ? {
            id: active.id,
            name: active.name,
            model: active.model,
            latencyMs: active.lastLatencyMs,
            status: active.lastStatus || 'Ready',
          }
        : null
    );
  }, []);

  const loadAdminData = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      if (!silent) {
        setLoading(true);
        setErrorMsg('');
      }
      try {
        const [usersRes, cfgRes, modelRes] = await Promise.all([
          adminFetch('/api/admin/users'),
          adminFetch('/api/config'),
          fetch(`${R2_MODEL_ORIGIN}/api/model/r2-meta`, { cache: 'no-store' }),
        ]);
        if (usersRes.status === 401 || usersRes.status === 403) {
          if (!silent) {
            onLogout('অ্যাডমিন সেশন শেষ হয়েছে, পুনরায় লগইন করুন।');
          }
          return;
        }
        const usersData = await safeReadJson(usersRes);
        if (!usersRes.ok) throw new Error(String(usersData.detail || 'ডেটা লোড করা যায়নি'));
        const apiUsers: AdminUserSummary[] = Array.isArray(usersData.users)
          ? (usersData.users as AdminUserSummary[])
          : [];
        const fbTokenForSync = await getFreshAdminFirebaseIdToken(false).catch(() => null);
        const [fsUsers, r2Users] = await Promise.all([
          listStudentsFromFirestore().catch(() => []),
          fbTokenForSync
            ? fetch(`${R2_MODEL_ORIGIN}/api/students/r2-sync`, {
                headers: { 'X-Firebase-Id-Token': fbTokenForSync },
                cache: 'no-store',
              })
                .then((r) => (r.ok ? r.json() : { users: [] }))
                .then((d: { users?: AdminUserSummary[] }) => (Array.isArray(d.users) ? d.users : []))
                .catch(() => [])
            : Promise.resolve([] as AdminUserSummary[]),
        ]);
        const cachedUsers = readCachedUsers();
        const mergedMap = new Map<string, AdminUserSummary>();
        for (const cu of cachedUsers) {
          if (cu?.id) mergedMap.set(cu.id, cu);
        }
        for (const ru of r2Users) {
          if (ru?.id) mergedMap.set(ru.id, ru);
        }
        for (const fu of fsUsers) {
          if (fu?.id) mergedMap.set(fu.id, fu as unknown as AdminUserSummary);
        }
        for (const au of apiUsers) {
          if (au?.id) mergedMap.set(au.id, au);
        }
        const mergedUsers = Array.from(mergedMap.values()).map((u) => {
          const isLife = Boolean(u.isLifetime);
          const safeStatus: SubscriptionEffectiveStatus = isLife && u.subscriptionStatus !== 'paused'
            ? 'active'
            : u.effectiveSubscriptionStatus === 'paused' || u.subscriptionStatus === 'paused'
              ? 'paused'
              : u.effectiveSubscriptionStatus === 'expired'
                ? 'expired'
                : 'active';
          return {
            ...u,
            totalXp: Number.isFinite(Number(u.totalXp)) ? Number(u.totalXp) : 0,
            studySeconds: Number.isFinite(Number(u.studySeconds)) ? Number(u.studySeconds) : 0,
            completedCount: Number.isFinite(Number(u.completedCount)) ? Number(u.completedCount) : 0,
            quizCount: Number.isFinite(Number(u.quizCount)) ? Number(u.quizCount) : 0,
            effectiveSubscriptionStatus: safeStatus,
          };
        });
        writeCachedUsers(mergedUsers);
        setUsers((prev) => {
          const finalMap = new Map<string, AdminUserSummary>();
          for (const pu of prev) {
            if (pu?.id) finalMap.set(pu.id, pu);
          }
          for (const mu of mergedUsers) {
            if (mu?.id) finalMap.set(mu.id, mu);
          }
          const finalArr = Array.from(finalMap.values());
          writeCachedUsers(finalArr);
          return finalArr;
        });
        setAllConnectedApis(
          Array.isArray(usersData.allConnectedApis) ? (usersData.allConnectedApis as AdminConnectedApiMonitorRow[]) : []
        );
        if (usersData.stats) {
          const baseStats = usersData.stats as AdminOverviewStats;
          setStats({
            ...baseStats,
            totalUsers: Math.max(baseStats.totalUsers || 0, mergedUsers.length),
            activeUsers: Math.max(
              baseStats.activeUsers || 0,
              mergedUsers.filter((u) => u.effectiveSubscriptionStatus === 'active').length
            ),
            pausedUsers: Math.max(
              baseStats.pausedUsers || 0,
              mergedUsers.filter((u) => u.effectiveSubscriptionStatus === 'paused').length
            ),
            expiredUsers: Math.max(
              baseStats.expiredUsers || 0,
              mergedUsers.filter((u) => u.effectiveSubscriptionStatus === 'expired').length
            ),
          });
        }

        if (cfgRes.ok) {
          const cfg = await safeReadJson(cfgRes);
          const list = Array.isArray(cfg.providers) ? cfg.providers : [];
          setProviders(list);
          syncProviderStatus(list, cfg.activeProviderId || null);
        }

        if (modelRes.ok) {
          const modelData = await safeReadJson(modelRes);
          if (modelData.meta) setGlobalModelMeta(modelData.meta);
        }
      } catch (err) {
        if (!silent) {
          setErrorMsg(err instanceof Error ? err.message : 'সার্ভারে সংযোগ দেওয়া যায়নি');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [adminFetch, onLogout, syncProviderStatus]
  );

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  // Auto-refresh student & API key monitor in the background without manual reloads
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadAdminData({ silent: true });
      }
    }, 10000);
    const handleFocusRefresh = () => {
      if (document.visibilityState === 'visible') {
        void loadAdminData({ silent: true });
      }
    };
    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleFocusRefresh);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleFocusRefresh);
    };
  }, [loadAdminData]);

  const openUserDetail = async (userId: string) => {
    setLoadingDetail(true);
    setDrawerError('');
    setConfirmDeleteId(null);
    setEditNewPassword('');
    try {
      const res = await adminFetch(`/api/admin/users/${encodeURIComponent(userId)}`);
      const data = await safeReadJson(res);
      if (!res.ok) throw new Error(data.detail || 'ইউজারের তথ্য লোড হয়নি');
      const u = data.user as AdminUserDetail;
      setSelectedUser(u);
      setEditMaxDevices(u.maxDevices || 1);
      setCustomDaysInput(u.remainingDays && u.remainingDays > 0 ? u.remainingDays : 30);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'বিস্তারিত তথ্য পাওয়া যায়নি');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setErrorMsg('');
    setCreating(true);
    try {
      const cleanEmail = newEmail.trim().toLowerCase();
      if (newAccountRole === 'admin') {
        const res = await adminFetch('/api/auth/admin/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: newCreateAdminName.trim() || 'TRICK A4IF Admin',
            email: cleanEmail,
            password: newPassword,
            hp_trap: '',
          }),
        });
        const data = await safeReadJson(res);
        if (!res.ok) throw new Error(String(data.detail || data.error || 'অ্যাডমিন তৈরি করা যায়নি'));
        setCreateOpen(false);
        setCreateError('');
        setNewAccountRole('user');
        setNewCreateAdminName('');
        setNewEmail('');
        setNewPassword('');
        showToast(`নতুন অ্যাডমিন (${cleanEmail}) সফলভাবে তৈরি হয়েছে!`);
        await loadAdminData();
        return;
      }

      const res = await adminFetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password: newPassword,
          subscriptionDays: newSubDays,
          isLifetime: newIsLifetime,
          subscriptionStatus: newSubStatus,
          maxDevices: newMaxDevices,
        }),
      });
      const data = await safeReadJson(res);
      const createdUser = data.user as AdminUserSummary | undefined;
      if (!res.ok || !createdUser) {
        throw new Error(String(data.detail || data.error || 'ইউজার তৈরি করা যায়নি'));
      }

      const r2AuthSync = (data.sync as { ok?: boolean; status?: number; reason?: string } | undefined) || undefined;
      // Persist student directory metadata to connected Firestore so it survives serverless cold starts
      const fsSyncResult = await syncStudentToFirestore({
        id: createdUser.id,
        email: createdUser.email,
        name: createdUser.name,
        subscriptionStatus: createdUser.subscriptionStatus,
        effectiveSubscriptionStatus: createdUser.effectiveSubscriptionStatus,
        subscriptionExpiresAt: createdUser.subscriptionExpiresAt,
        isLifetime: createdUser.isLifetime,
        maxDevices: createdUser.maxDevices,
        activeDevicesCount: createdUser.activeDevicesCount,
        totalXp: createdUser.totalXp,
        createdAt: createdUser.createdAt,
        lastLoginAt: createdUser.lastLoginAt,
      }).catch((err) => ({ ok: false, error: err instanceof Error ? err.message : String(err) }));

      // Also persist admin-only student record to Cloudflare R2 (never disappears even on cold serverless starts!)
      const fbTokenSave = await getFreshAdminFirebaseIdToken(true).catch(() => null);
      if (fbTokenSave) {
        try {
          const r2SaveRes = await fetch(`${R2_MODEL_ORIGIN}/api/students/r2-sync`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Firebase-Id-Token': fbTokenSave,
            },
            body: JSON.stringify({ user: createdUser }),
          });
          if (!r2SaveRes.ok) {
            const errJson = await safeReadJson(r2SaveRes);
            console.error('[R2 student sync failed]:', r2SaveRes.status, errJson);
          }
        } catch (r2Err) {
          console.error('[R2 student sync error]:', r2Err);
        }
      }

      // Immediately reflect newly created user in local UI state + localStorage cache
      setUsers((prev) => {
        const next = [createdUser, ...prev.filter((u) => u.id !== createdUser.id)];
        writeCachedUsers(next);
        return next;
      });
      setStats((prev) => ({
        ...prev,
        totalUsers: Math.max(prev.totalUsers + 1, 1),
        activeUsers:
          createdUser.effectiveSubscriptionStatus === 'active'
            ? prev.activeUsers + 1
            : prev.activeUsers,
        pausedUsers:
          createdUser.effectiveSubscriptionStatus === 'paused'
            ? prev.pausedUsers + 1
            : prev.pausedUsers,
      }));

      setCreateOpen(false);
      setCreateError('');
      setNewAccountRole('user');
      setNewCreateAdminName('');
      setNewEmail('');
      setNewPassword('');
      setNewSubDays(30);
      setNewIsLifetime(false);
      setNewSubStatus('active');
      setNewMaxDevices(1);
      if (r2AuthSync && !r2AuthSync.ok) {
        setErrorMsg(
          `সতর্কতা: ইউজার (${createdUser.email}) তৈরি হয়েছে, কিন্তু Cloudflare R2 অথ সিঙ্ক হয়নি (${r2AuthSync.reason || 'INTERNAL_SYNC_SECRET মেলেনি'})। Vercel ও Cloudflare Workers উভয় জায়গায় একই INTERNAL_SYNC_SECRET সেট করে রি-ডিপ্লয় না দিলে শিক্ষার্থী লগইন করতে পারবে না।`
        );
      } else if (!fsSyncResult.ok) {
        setErrorMsg(
          `ইউজার তৈরি ও R2-তে সেভ হয়েছে, তবে Firestore-এ সেভ হয়নি (${fsSyncResult.error || 'permissions'})। Firebase Console-এ নতুন firestore.rules Publish করুন।`
        );
      }
      showToast(`নতুন ইউজার (${createdUser.email}) সফলভাবে তৈরি হয়েছে!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'অ্যাকাউন্ট তৈরি ব্যর্থ হয়েছে';
      setCreateError(msg);
    } finally {
      setCreating(false);
    }
  };

  const patchUser = async (userId: string, body: Record<string, unknown>, successText: string) => {
    setSavingPatch(true);
    setDrawerError('');
    setErrorMsg('');
    try {
      const res = await adminFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await safeReadJson(res);
      if (!res.ok) throw new Error(data.detail || 'আপডেট ব্যর্থ হয়েছে');
      showToast(successText);
      await loadAdminData();
      if (selectedUser && selectedUser.id === userId) {
        await openUserDetail(userId);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'আপডেট করা যায়নি';
      if (selectedUser && selectedUser.id === userId) {
        setDrawerError(msg);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSavingPatch(false);
    }
  };

  const handleResetPasswordOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || !editNewPassword.trim()) return;
    await patchUser(
      selectedUser.id,
      { newPassword: editNewPassword.trim() },
      'পাসওয়ার্ড আপডেট হয়েছে এবং পূর্বের সব ডিভাইস লগআউট করা হয়েছে।'
    );
    setEditNewPassword('');
  };

  const handleDeleteUser = async (userId: string) => {
    setSavingPatch(true);
    setDrawerError('');
    setErrorMsg('');
    try {
      const res = await adminFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      });
      const data = await safeReadJson(res);
      if (!res.ok && res.status !== 404) {
        throw new Error(String(data.detail || 'ইউজার রিমুভ করা যায়নি'));
      }
      await deleteStudentFromFirestore(userId).catch(() => {});
      const fbTokenDel = await getFreshAdminFirebaseIdToken(false).catch(() => null);
      if (fbTokenDel) {
        await fetch(`${R2_MODEL_ORIGIN}/api/students/r2-sync`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'X-Firebase-Id-Token': fbTokenDel,
          },
          body: JSON.stringify({ id: userId }),
        }).catch(() => {});
      }
      setUsers((prev) => {
        const next = prev.filter((u) => u.id !== userId);
        writeCachedUsers(next);
        return next;
      });
      setConfirmDeleteId(null);
      if (selectedUser?.id === userId) setSelectedUser(null);
      showToast('ইউজার অ্যাকাউন্ট ও সকল ডেটা স্থায়ীভাবে রিমুভ করা হয়েছে।');
      await loadAdminData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ডিলিট ব্যর্থ হয়েছে';
      if (selectedUser?.id === userId) {
        setDrawerError(msg);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSavingPatch(false);
    }
  };

  const handleAdminUserProviderAction = async (
    userId: string,
    providerId: string,
    action: 'toggle' | 'delete',
    nextEnabled?: boolean
  ) => {
    setSavingPatch(true);
    setDrawerError('');
    try {
      const endpoint = `/api/admin/users/${encodeURIComponent(userId)}/providers/${encodeURIComponent(providerId)}`;
      const res = await adminFetch(endpoint, {
        method: action === 'delete' ? 'DELETE' : 'PATCH',
        headers: action === 'delete' ? undefined : { 'Content-Type': 'application/json' },
        body: action === 'delete' ? undefined : JSON.stringify({ enabled: Boolean(nextEnabled) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'API আপডেট করা যায়নি');
      showToast(
        action === 'delete'
          ? 'ইউজারের কানেক্টেড API key রিমুভ করা হয়েছে।'
          : nextEnabled
            ? 'ইউজারের API key পুনরায় চালু করা হয়েছে।'
            : 'ইউজারের API key সাময়িকভাবে স্থগিত করা হয়েছে।'
      );
      await loadAdminData();
      if (selectedUser && selectedUser.id === userId) {
        await openUserDetail(userId);
      }
      if (action === 'delete') {
        setRevealedKeys((prev) => {
          const next = { ...prev };
          delete next[`${userId}:${providerId}`];
          return next;
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'API আপডেট ব্যর্থ হয়েছে';
      setDrawerError(msg);
      if (!selectedUser) setErrorMsg(msg);
    } finally {
      setSavingPatch(false);
    }
  };

  const handleToggleRevealUserApiKey = async (userId: string, providerId: string) => {
    const cacheKey = `${userId}:${providerId}`;
    if (revealedKeys[cacheKey]) {
      setRevealedKeys((prev) => {
        const next = { ...prev };
        delete next[cacheKey];
        return next;
      });
      return;
    }

    setRevealingKeyId(cacheKey);
    try {
      const res = await adminFetch(
        `/api/admin/users/${encodeURIComponent(userId)}/providers/${encodeURIComponent(providerId)}/reveal`,
        {
          method: 'POST',
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.apiKey) {
        throw new Error(data.detail || 'API Key দেখা যায়নি');
      }
      setRevealedKeys((prev) => ({ ...prev, [cacheKey]: String(data.apiKey) }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'API Key দেখা যায়নি';
      if (selectedUser && selectedUser.id === userId) {
        setDrawerError(msg);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setRevealingKeyId(null);
    }
  };

  const handleCopyUserApiKey = async (userId: string, providerId: string) => {
    const cacheKey = `${userId}:${providerId}`;
    let keyToCopy = revealedKeys[cacheKey];
    if (!keyToCopy) {
      setRevealingKeyId(cacheKey);
      try {
        const res = await adminFetch(
          `/api/admin/users/${encodeURIComponent(userId)}/providers/${encodeURIComponent(providerId)}/reveal`,
          {
            method: 'POST',
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.apiKey) {
          throw new Error(data.detail || 'API Key কপি করা যায়নি');
        }
        keyToCopy = String(data.apiKey);
        setRevealedKeys((prev) => ({ ...prev, [cacheKey]: keyToCopy }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'API Key কপি করা যায়নি';
        if (selectedUser && selectedUser.id === userId) {
          setDrawerError(msg);
        } else {
          setErrorMsg(msg);
        }
        return;
      } finally {
        setRevealingKeyId(null);
      }
    }

    try {
      await navigator.clipboard.writeText(keyToCopy);
      setCopiedKeyId(cacheKey);
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKeyId(null);
        copyTimerRef.current = null;
      }, 2200);
      showToast('ইউজারের API Key ক্লিপবোর্ডে কপি হয়েছে।');
    } catch {
      setErrorMsg('ক্লিপবোর্ডে কপি করা যায়নি — অনুগ্রহ করে Reveal করে ম্যানুয়ালি কপি করুন।');
    }
  };

  const handleGlobalModelFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.glb') && !lowerName.endsWith('.gltf')) {
      setErrorMsg('শুধুমাত্র .glb বা .gltf ফরম্যাটের 3D মডেল ফাইল আপলোড করা যাবে।');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setErrorMsg('3D মডেলের সাইজ ৫০ MB-এর বেশি হতে পারবে না।');
      return;
    }

    setUploadingModel(true);
    setErrorMsg('');
    try {
      const buffer = await file.arrayBuffer();
      const fbToken = await getFreshAdminFirebaseIdToken(false).catch(() => null);
      const r2Origin =
        typeof window !== 'undefined' && window.location.hostname.endsWith('.workers.dev')
          ? ''
          : 'https://tricka4ifaitutor.abishek-sharma-official.workers.dev';

      // Upload directly to Cloudflare R2 (bypasses Vercel 4.5 MB limit from both Vercel & Cloudflare!)
      const res = await fetch(`${r2Origin}/api/model/upload-r2`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'x-model-filename': encodeURIComponent(file.name),
          'x-model-locked': String(lockOnUpload),
          ...(fbToken ? { 'X-Firebase-Id-Token': fbToken } : {}),
        },
        body: buffer,
      });
      const data = await safeReadJson(res);
      if (!res.ok) {
        throw new Error(String(data.detail || data.error || 'Cloudflare R2 মডেল আপলোড ব্যর্থ হয়েছে'));
      }
      const nextMeta = data.meta as GlobalModelMeta;
      setGlobalModelMeta(nextMeta);
      await syncGlobalModelToFirestore({
        hasModel: nextMeta.hasModel,
        filename: nextMeta.filename,
        mimeType: nextMeta.mimeType,
        sizeBytes: nextMeta.sizeBytes,
        locked: nextMeta.locked,
        version: nextMeta.version,
        modelUrl: nextMeta.url || undefined,
      }).catch(() => {});
      showToast(
        `গ্লোবাল 3D মডেল (${nextMeta.filename}) আপলোড ও ${nextMeta.locked ? 'লক' : 'আনলক'} করা হয়েছে!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'মডেল আপলোড করা যায়নি');
    } finally {
      setUploadingModel(false);
    }
  };

  const handleToggleGlobalModelLock = async () => {
    if (!globalModelMeta?.hasModel) return;
    setUpdatingModelLock(true);
    setErrorMsg('');
    try {
      const nextLocked = !globalModelMeta.locked;
      const fbToken = await getFreshAdminFirebaseIdToken(false).catch(() => null);
      const res = await fetch(`${R2_MODEL_ORIGIN}/api/model/r2-meta`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(fbToken ? { 'X-Firebase-Id-Token': fbToken } : {}),
        },
        body: JSON.stringify({ locked: nextLocked }),
      });
      const data = await safeReadJson(res);
      if (!res.ok) throw new Error(String(data.detail || 'মডেল লক পরিবর্তন ব্যর্থ হয়েছে'));
      const nextMeta = data.meta as GlobalModelMeta;
      setGlobalModelMeta(nextMeta);
      await syncGlobalModelToFirestore({
        hasModel: nextMeta.hasModel,
        filename: nextMeta.filename,
        mimeType: nextMeta.mimeType,
        sizeBytes: nextMeta.sizeBytes,
        locked: nextMeta.locked,
        version: nextMeta.version,
        modelUrl: nextMeta.url || undefined,
      }).catch(() => {});
      showToast(
        nextMeta.locked
          ? '3D মডেলটি শিক্ষার্থীদের জন্য লক করা হয়েছে (সব ইউজার এটিই ব্যবহার করবে)।'
          : '3D মডেলের লক খোলা হয়েছে।'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'মডেল লক আপডেট হয়নি');
    } finally {
      setUpdatingModelLock(false);
    }
  };

  const handleDeleteGlobalModel = async () => {
    if (!globalModelMeta?.hasModel) return;
    setUpdatingModelLock(true);
    setErrorMsg('');
    try {
      const fbToken = await getFreshAdminFirebaseIdToken(false).catch(() => null);
      const res = await fetch(`${R2_MODEL_ORIGIN}/api/model/r2-meta`, {
        method: 'DELETE',
        headers: {
          ...(fbToken ? { 'X-Firebase-Id-Token': fbToken } : {}),
        },
      });
      const data = await safeReadJson(res);
      if (!res.ok) throw new Error(String(data.detail || 'মডেল মুছে ফেলা যায়নি'));
      const nextMeta = data.meta as GlobalModelMeta;
      setGlobalModelMeta(nextMeta);
      await syncGlobalModelToFirestore({
        hasModel: false,
        filename: '',
        mimeType: 'model/gltf-binary',
        sizeBytes: 0,
        locked: false,
        version: nextMeta.version,
      }).catch(() => {});
      showToast('গ্লোবাল 3D মডেল মুছে ফেলা হয়েছে।');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'মডেল ডিলিট ব্যর্থ হয়েছে');
    } finally {
      setUpdatingModelLock(false);
    }
  };

  const loadAdminAccounts = useCallback(async () => {
    setLoadingAdminAccounts(true);
    setAdminAccountsError('');
    try {
      const res = await adminFetch('/api/admin/admins');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'অ্যাডমিন তালিকা লোড করা যায়নি।');
      }
      setAdminAccounts(Array.isArray(data.admins) ? (data.admins as AdminAccountSummary[]) : []);
    } catch (err) {
      setAdminAccountsError(
        err instanceof Error ? err.message : 'অ্যাডমিন তালিকা লোড করা যায়নি।'
      );
    } finally {
      setLoadingAdminAccounts(false);
    }
  }, [adminFetch]);

  const handleCreateAdminAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAccountsError('');
    const cleanEmail = newAdminEmail.trim().toLowerCase();
    const cleanName = newAdminName.trim() || 'TRICK A4IF Admin';
    if (!cleanEmail || !newAdminPassword) {
      setAdminAccountsError('নতুন অ্যাডমিনের ইমেইল ও পাসওয়ার্ড দিন।');
      return;
    }
    setSavingAdminAccount(true);
    try {
      const res = await adminFetch('/api/admin/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          password: newAdminPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'নতুন অ্যাডমিন তৈরি করা যায়নি।');
      }
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminPassword('');
      showToast(`নতুন অ্যাডমিন (${cleanEmail}) সফলভাবে তৈরি হয়েছে!`);
      await loadAdminAccounts();
    } catch (err) {
      setAdminAccountsError(
        err instanceof Error ? err.message : 'অ্যাডমিন অ্যাকাউন্ট তৈরি করা যায়নি।'
      );
    } finally {
      setSavingAdminAccount(false);
    }
  };

  const handleDeleteAdminAccount = async (adminId: string, adminEmail: string) => {
    setAdminAccountsError('');
    setSavingAdminAccount(true);
    try {
      const res = await adminFetch(`/api/admin/admins/${encodeURIComponent(adminId)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'অ্যাডমিন রিমুভ করা যায়নি।');
      }
      showToast(`অ্যাডমিন (${adminEmail}) রিমুভ করা হয়েছে।`);
      await loadAdminAccounts();
    } catch (err) {
      setAdminAccountsError(
        err instanceof Error ? err.message : 'অ্যাডমিন রিমুভ ব্যর্থ হয়েছে।'
      );
    } finally {
      setSavingAdminAccount(false);
    }
  };

  const handleAdminLogout = () => {
    void signOutFirebaseAdmin();
    onLogout();
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = users.filter((u) => {
      if (statusFilter !== 'all' && u.effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        (u.name || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.studyClass || '').toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'xp') return b.xp - a.xp;
      if (sortBy === 'study') return b.totalStudySeconds - a.totalStudySeconds;
      if (sortBy === 'devices') return b.activeDevicesCount - a.activeDevicesCount;
      if (sortBy === 'expiry') {
        const aExp = a.isLifetime ? Number.MAX_SAFE_INTEGER : new Date(a.subscriptionExpiresAt || 0).getTime();
        const bExp = b.isLifetime ? Number.MAX_SAFE_INTEGER : new Date(b.subscriptionExpiresAt || 0).getTime();
        return bExp - aExp;
      }
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [searchQuery, sortBy, statusFilter, users]);

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Email',
      'Name',
      'Class',
      'Hobby',
      'Status',
      'RemainingDays',
      'Lifetime',
      'ActiveDevices',
      'MaxDevices',
      'XP',
      'StudyMinutes',
      'CompletedModules',
      'QuizzesCount',
      'LastLoginAt',
    ];
    const rows = filteredUsers.map((u) => [
      escapeCsvCell(u.id),
      escapeCsvCell(u.email),
      escapeCsvCell(u.name || ''),
      escapeCsvCell(u.studyClass || ''),
      escapeCsvCell(u.hobby || ''),
      escapeCsvCell(u.effectiveStatus),
      escapeCsvCell(u.remainingDays ?? ''),
      escapeCsvCell(u.isLifetime ? 'Yes' : 'No'),
      escapeCsvCell(u.activeDevicesCount),
      escapeCsvCell(u.maxDevices),
      escapeCsvCell(u.xp),
      escapeCsvCell(Math.round((u.totalStudySeconds || 0) / 60)),
      escapeCsvCell(`${u.completedCount}/12`),
      escapeCsvCell(u.quizzesCount),
      escapeCsvCell(u.lastLoginAt || ''),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trick-a4if-students-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 400);
    showToast(`${filteredUsers.length} জন শিক্ষার্থীর CSV রিপোর্ট ডাউনলোড হয়েছে।`);
  };

  const totalActiveDevices = useMemo(
    () => users.reduce((sum, u) => sum + (u.activeDevicesCount || 0), 0),
    [users]
  );

  const filteredConnectedApis = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allConnectedApis;
    return allConnectedApis.filter(
      (a) =>
        (a.userName || '').toLowerCase().includes(q) ||
        (a.userEmail || '').toLowerCase().includes(q) ||
        (a.name || '').toLowerCase().includes(q) ||
        (a.model || '').toLowerCase().includes(q) ||
        (a.type || '').toLowerCase().includes(q) ||
        (a.maskedKey || '').toLowerCase().includes(q)
    );
  }, [allConnectedApis, searchQuery]);

  return (
    <div className="obsidian-shell-bg flex h-[100dvh] w-screen flex-col overflow-hidden text-slate-100">
      {/* Top Admin Command Bar */}
      <header className="relative z-30 flex h-[64px] shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#060A13]/90 px-3 backdrop-blur-xl sm:px-5 lg:px-6">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-display text-xs font-bold text-slate-50 sm:text-base">
                TRICK A4IF · Admin Control
              </h1>
            </div>
            <p className="hidden truncate text-[11px] text-slate-400 sm:block">
              অ্যাডমিন: {authUser.email} · ডিভাইস ({totalActiveDevices} সক্রিয়) · 3D মডেল ও ক্লাস
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {onEnterClassroom && (
            <button
              type="button"
              onClick={() => {
                unlockBrowserAudioGesture();
                onEnterClassroom();
              }}
              className="btn-glossy btn-primary-neon inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              title="অ্যাডমিন হিসেবে নিজস্ব AI ক্লাসরুমে শেখা শুরু করুন"
            >
              <GraduationCap className="h-4 w-4" />
              <span>ক্লাস করুন</span>
            </button>
          )}

          {/* Organized Admin Tools Dropdown */}
          <div ref={adminToolsRef} className="relative">
            <button
              type="button"
              aria-expanded={adminToolsOpen}
              aria-haspopup="menu"
              onClick={() => setAdminToolsOpen((v) => !v)}
              className="btn-glossy inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#0D1322] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400/45"
            >
              <Settings className="h-3.5 w-3.5 text-cyan-400" />
              <span>অ্যাডমিন মেনু</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                  adminToolsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {adminToolsOpen && (
              <div
                role="menu"
                className="absolute right-0 top-[46px] z-50 w-64 rounded-2xl border border-white/[0.12] bg-[#0B101C]/98 p-2 shadow-2xl backdrop-blur-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAdminToolsOpen(false);
                    setApiModalOpen(true);
                  }}
                  className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-emerald-200 hover:bg-emerald-500/15"
                >
                  <span className="flex items-center gap-2">
                    <Settings className="h-4 w-4 text-emerald-400" />
                    <span>
                      {activeProvider ? `AI API (${activeProvider.name.split(' ')[0]})` : 'AI API Settings'}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAdminToolsOpen(false);
                    void loadAdminData();
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
                >
                  <RefreshCw className={`h-4 w-4 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
                  <span>ডেটা রিফ্রেশ করুন</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAdminToolsOpen(false);
                    setAdminAccountsModalOpen(true);
                    void loadAdminAccounts();
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-indigo-200 hover:bg-indigo-500/15"
                >
                  <ShieldCheck className="h-4 w-4 text-indigo-400" />
                  <span>অ্যাডমিন অ্যাকাউন্ট পরিচালনা</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAdminToolsOpen(false);
                    setDeployGuideOpen(true);
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15"
                >
                  <Cloud className="h-4 w-4 text-cyan-400" />
                  <span>Cloudflare ও Vercel হোস্টিং</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={filteredUsers.length === 0}
                  onClick={() => {
                    setAdminToolsOpen(false);
                    handleExportCsv();
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06] disabled:opacity-40"
                >
                  <Download className="h-4 w-4 text-amber-400" />
                  <span>CSV রিপোর্ট ডাউনলোড</span>
                </button>

                <div className="my-1 border-t border-white/[0.08]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAdminToolsOpen(false);
                    handleAdminLogout();
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
                >
                  <LogOut className="h-4 w-4" />
                  <span>লগআউট করুন</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-7xl space-y-5">
          {vercelSecretMissing && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs text-amber-100">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Vercel Project Settings-এ <strong>SESSION_SECRET</strong> (৬৪ অক্ষরের হেক্স) যোগ করা নেই। স্থায়ী স্টুডেন্ট সেশনের জন্য এটি যোগ করে পুনরায় ডিপ্লয় করুন।
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDeployGuideOpen(true)}
                className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-100 hover:bg-amber-500/30"
              >
                গাইড দেখুন
              </button>
            </div>
          )}

          {toastMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{toastMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
              <button type="button" onClick={() => setErrorMsg('')} className="text-rose-300 hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* KPI Overview Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>মোট ইউজার</span>
                <Users className="h-4 w-4 text-cyan-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-50">
                {stats.totalUsers}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>সক্রিয় মেয়াদ</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-emerald-300">
                {stats.activeUsers}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>স্থগিত (Paused)</span>
                <PauseCircle className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-amber-300">
                {stats.pausedUsers}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>মেয়াদোত্তীর্ণ</span>
                <XCircle className="h-4 w-4 text-rose-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-rose-300">
                {stats.expiredUsers}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>সক্রিয় ডিভাইস</span>
                <Laptop className="h-4 w-4 text-cyan-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-cyan-200">
                {totalActiveDevices}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>কানেক্টেড API</span>
                <KeyRound className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-emerald-200">
                {stats.totalUserActiveApis ?? 0}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  /{stats.totalUserConnectedApis ?? 0}
                </span>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>মোট অর্জিত XP</span>
                <Zap className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-amber-200">
                {stats.totalXp}
              </div>
            </div>
          </div>

          {/* GLOBAL 3D MODEL UPLOAD & STUDENT LOCK MANAGER */}
          <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-500/25 bg-[#0A1020]/90 p-4 sm:p-5">
            <div className="flex items-start gap-3 min-w-[260px] flex-1">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-500/35 bg-indigo-500/15 text-indigo-300">
                <Box className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-sm font-bold text-slate-100">
                    গ্লোবাল 3D টিউটর মডেল ও লক নিয়ন্ত্রণ
                  </h2>
                  {globalModelMeta?.hasModel ? (
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-tabular text-[10.5px] font-semibold ${
                        globalModelMeta.locked
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                          : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {globalModelMeta.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                      <span>{globalModelMeta.locked ? 'শিক্ষার্থীদের জন্য লকড' : 'সক্রিয় (আনলকড)'}</span>
                    </span>
                  ) : (
                    <>
                      <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10.5px] text-slate-400">
                        ডিফল্ট সাইবার 3D মেন্টর চালু
                      </span>
                      <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-cyan-200">
                        সর্বোচ্চ 50 MB (Cloudflare R2)
                      </span>
                    </>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {globalModelMeta?.hasModel
                    ? `ফাইল: ${globalModelMeta.filename} · ${(globalModelMeta.sizeBytes / (1024 * 1024)).toFixed(2)} MB · ভার্সন v${globalModelMeta.version} — লক করা থাকলে সব শিক্ষার্থী এই মডেলটিই দেখবে।`
                    : 'আপনি এখান থেকে .GLB / .GLTF 3D মডেল আপলোড করে লক করে দিলে সকল শিক্ষার্থীর ক্লাসরুমে এটি স্বয়ংক্রিয়ভাবে লোড হবে।'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!globalModelMeta?.hasModel && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-[#060911] px-3 py-2 text-[11px] font-medium text-slate-300">
                  <input
                    type="checkbox"
                    checked={lockOnUpload}
                    onChange={(e) => setLockOnUpload(e.target.checked)}
                    className="h-3.5 w-3.5 accent-amber-400"
                  />
                  <span>আপলোডের সাথে সাথে লক করুন</span>
                </label>
              )}

              <input
                ref={modelFileInputRef}
                type="file"
                accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
                onChange={(e) => void handleGlobalModelFileSelect(e)}
                className="hidden"
              />

              <button
                type="button"
                disabled={uploadingModel}
                onClick={() => modelFileInputRef.current?.click()}
                className="btn-glossy inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/40 bg-indigo-500/20 px-3.5 py-2 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/30 disabled:opacity-50"
              >
                {uploadingModel ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{uploadingModel ? 'আপলোড হচ্ছে...' : globalModelMeta?.hasModel ? 'মডেল পরিবর্তন' : '3D মডেল আপলোড (.GLB)'}</span>
              </button>

              {globalModelMeta?.hasModel && (
                <>
                  <button
                    type="button"
                    disabled={updatingModelLock}
                    onClick={() => void handleToggleGlobalModelLock()}
                    className={`btn-glossy inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold disabled:opacity-50 ${
                      globalModelMeta.locked
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                    }`}
                  >
                    {globalModelMeta.locked ? (
                      <>
                        <Unlock className="h-3.5 w-3.5" />
                        <span>আনলক করুন</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>শিক্ষার্থীদের জন্য লক করুন</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={updatingModelLock}
                    onClick={() => void handleDeleteGlobalModel()}
                    className="btn-glossy inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                    title="গ্লোবাল 3D মডেল মুছুন"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>মুছুন</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Search, Filter & Add User Toolbar */}
          <div className="glass-panel flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
            <div className="flex w-full min-w-0 flex-1 flex-wrap items-center gap-2">
              <label className="flex min-h-[42px] w-full min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[0.1] bg-[#060911] px-3 py-2 focus-within:border-emerald-500 sm:min-w-[210px]">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="text"
                  aria-label="ইমেইল, নাম বা আইডি দিয়ে ইউজার খুঁজুন"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-w-0 bg-transparent text-xs text-slate-100 outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-slate-400 hover:text-slate-200"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </label>

              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#060911] p-1">
                {(
                  [
                    { id: 'all', label: 'সকল' },
                    { id: 'active', label: 'সক্রিয়' },
                    { id: 'paused', label: 'স্থগিত' },
                    { id: 'expired', label: 'মেয়াদ শেষ' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`min-h-[34px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      statusFilter === f.id
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <label className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#060911] px-2.5 py-1.5 text-[11px] text-slate-300">
                <ArrowUpDown className="h-3.5 w-3.5 text-cyan-400" />
                <select
                  aria-label="তালিকা সাজানোর ধরন"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as AdminSortKey)}
                  className="bg-transparent text-[11px] font-semibold text-slate-200 outline-none"
                >
                  <option value="newest" className="bg-[#0B101C]">নতুন আগে</option>
                  <option value="xp" className="bg-[#0B101C]">সর্বোচ্চ XP</option>
                  <option value="study" className="bg-[#0B101C]">বেশি স্টাডি সময়</option>
                  <option value="devices" className="bg-[#0B101C]">সক্রিয় ডিভাইস</option>
                  <option value="expiry" className="bg-[#0B101C]">মেয়াদ অনুযায়ী</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreateError('');
                  setCreateOpen(true);
                }}
                className="btn-glossy btn-primary-neon inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 sm:w-auto"
              >
                <UserPlus className="h-4 w-4" />
                <span>নতুন ইউজার অ্যাক্টিভেট করুন</span>
              </button>
            </div>
          </div>

          {/* Users Table */}
          <div className="glass-panel overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0B101B] px-5 py-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>সকল ইউজার ও ডিভাইস নিয়ন্ত্রণ তালিকা ({filteredUsers.length})</span>
              </div>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-14 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                <span>ইউজার ডেটা লোড হচ্ছে...</span>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-14 text-center">
                <Users className="mx-auto mb-2.5 h-8 w-8 text-slate-600" />
                <p className="text-xs text-slate-400">
                  {users.length === 0
                    ? 'এখনো কোনো ইউজার অ্যাকাউন্ট নেই। উপরের "নতুন ইউজার অ্যাক্টিভেট করুন" বাটনে ক্লিক করে ইমেইল, পাসওয়ার্ড ও ডিভাইস সীমা নির্ধারণ করুন।'
                    : 'খোঁজার শর্ত অনুযায়ী কোনো ইউজার পাওয়া যায়নি।'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.06] bg-[#070B14] font-mono-tabular text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">ইমেইল ও অ্যাকাউন্ট</th>
                      <th className="px-4 py-3">অ্যাকাউন্ট তথ্য</th>
                      <th className="px-4 py-3">সাবস্ক্রিপশন ও মেয়াদ</th>
                      <th className="px-4 py-3">ডিভাইস (লগইন / সীমা)</th>
                      <th className="px-4 py-3">কানেক্টেড API</th>
                      <th className="px-4 py-3">স্টাডি &amp; XP</th>
                      <th className="px-4 py-3 text-right">নিয়ন্ত্রণ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredUsers.map((u) => {
                      const meta = statusBadgeMeta(u.effectiveStatus);
                      const devFull = u.activeDevicesCount >= u.maxDevices;
                      return (
                        <tr key={u.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3.5">
                            <div className="font-mono-tabular text-xs font-semibold text-slate-100">
                              {u.email}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                              {u.name ? (
                                <span className="text-emerald-300 font-medium">{u.name}</span>
                              ) : (
                                <span className="text-slate-400">সরাসরি স্টুডিও অ্যাক্সেস</span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[10.5px] text-slate-500">
                              সর্বশেষ লগইন: {formatDateTimeBn(u.lastLoginAt)}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            {u.onboarded && (u.studyClass || u.gender) ? (
                              <div>
                                <div className="text-xs font-semibold text-cyan-200">
                                  {u.studyClass || 'অনির্ধারিত'}
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  {u.gender === 'female' ? 'Female' : u.gender === 'male' ? 'Male' : '—'} · {u.codingLevel}
                                  {u.hobby ? ` · হবি: ${u.hobby}` : ''}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-emerald-300/80">
                                সক্রিয় অ্যাকাউন্ট (লগইন রেডি)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.cls}`}>
                              {meta.label}
                            </span>
                            <div className="mt-1 font-mono-tabular text-[11px] text-slate-400">
                              {u.isLifetime
                                ? 'আনলিমিটেড (Lifetime)'
                                : u.remainingDays && u.remainingDays > 0
                                  ? `${u.remainingDays} দিন বাকি (${formatDateBn(u.subscriptionExpiresAt)})`
                                  : `মেয়াদ শেষ (${formatDateBn(u.subscriptionExpiresAt)})`}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono-tabular text-[11px] font-semibold ${
                                devFull
                                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                                  : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200'
                              }`}
                            >
                              <Smartphone className="h-3.5 w-3.5" />
                              <span>
                                {u.activeDevicesCount} / {u.maxDevices} ডিভাইস
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono-tabular text-[11px] font-semibold ${
                                (u.connectedApisTotal ?? 0) > 0
                                  ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                                  : 'border-white/[0.08] bg-white/[0.04] text-slate-400'
                              }`}
                            >
                              <KeyRound className="h-3 w-3" />
                              <span>
                                মোট {u.connectedApisTotal ?? 0}টি ({u.connectedApisActive ?? 0} সক্রিয়)
                              </span>
                            </div>
                            {u.connectedApisSummary ? (
                              <div className="mt-1 max-w-[190px] truncate font-mono-tabular text-[10px] text-slate-300">
                                {u.connectedApisSummary}
                              </div>
                            ) : (
                              <div className="mt-1 text-[10px] text-slate-500">কোনো Key যুক্ত নেই</div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-mono-tabular">
                            <div className="font-semibold text-emerald-300">
                              {u.xp} XP · {formatDurationCompact(u.totalStudySeconds)}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {u.completedCount}/12 মডিউল · {u.quizzesCount} কুইজ
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => void openUserDetail(u.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>নিয়ন্ত্রণ ও ডিভাইস</span>
                              </button>

                              {u.subscriptionStatus === 'paused' ? (
                                <button
                                  type="button"
                                  disabled={savingPatch}
                                  onClick={() =>
                                    void patchUser(
                                      u.id,
                                      { subscriptionAction: 'resume' },
                                      `${u.email}-এর সাবস্ক্রিপশন পুনরায় সক্রিয় হয়েছে।`
                                    )
                                  }
                                  title="Resume Subscription"
                                  className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 p-1.5 text-emerald-300 hover:bg-emerald-500/25"
                                >
                                  <PlayCircle className="h-4 w-4" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={savingPatch}
                                  onClick={() =>
                                    void patchUser(
                                      u.id,
                                      { subscriptionAction: 'pause' },
                                      `${u.email}-এর সাবস্ক্রিপশন সাময়িকভাবে স্থগিত করা হয়েছে।`
                                    )
                                  }
                                  title="Pause Subscription"
                                  className="rounded-lg border border-amber-500/35 bg-amber-500/15 p-1.5 text-amber-300 hover:bg-amber-500/25"
                                >
                                  <PauseCircle className="h-4 w-4" />
                                </button>
                              )}

                              {confirmDeleteId === u.id ? (
                                <button
                                  type="button"
                                  disabled={savingPatch}
                                  onClick={() => void handleDeleteUser(u.id)}
                                  className="rounded-lg border border-rose-500 bg-rose-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-rose-500"
                                >
                                  নিশ্চিত?
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(u.id)}
                                  title="Remove User"
                                  className="rounded-lg border border-rose-500/35 bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Direct Main-Dashboard Student Connected AI API Monitor */}
          <div className="glass-panel overflow-hidden rounded-2xl border border-emerald-500/20">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0B101B] px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-100">
                <KeyRound className="h-4 w-4 text-emerald-400" />
                <span>শিক্ষার্থীদের সকল কানেক্টেড AI API মনিটর ({filteredConnectedApis.length})</span>
                <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                  অটো-লাইভ সিঙ্ক চালু
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono-tabular font-semibold text-emerald-200">
                  {allConnectedApis.filter((a) => a.enabled).length} সক্রিয়
                </span>
                <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono-tabular text-slate-300">
                  মোট {allConnectedApis.length} টি Key
                </span>
              </div>
            </div>

            {filteredConnectedApis.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {allConnectedApis.length === 0
                  ? 'এখনো কোনো শিক্ষার্থী নিজস্ব AI API Key যুক্ত করেনি। স্টুডেন্টরা Key যুক্ত করলেই অটোমেটিক এখানে ইউজারের নাম, মোট Key সংখ্যা, আসল মডেল, মেয়াদ ও লিমিট সরাসরি দেখা যাবে।'
                  : 'সার্চের সাথে মিলে এমন কোনো কানেক্টেড API পাওয়া যায়নি।'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.06] bg-[#070B14] font-mono-tabular text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">শিক্ষার্থী ও মোট Key</th>
                      <th className="px-4 py-3">প্রোভাইডার</th>
                      <th className="px-4 py-3">API Key (অ্যাডমিন ভিউ)</th>
                      <th className="px-4 py-3">সক্রিয় মডেল (Verified)</th>
                      <th className="px-4 py-3">ব্যবহার, টোকেন ও মেয়াদ</th>
                      <th className="px-4 py-3">স্ট্যাটাস</th>
                      <th className="px-4 py-3 text-right">নিয়ন্ত্রণ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredConnectedApis.map((api) => {
                      const isLive = api.lastStatus === 'Live';
                      const isErr = api.lastStatus === 'Error';
                      const modelCount = Array.isArray(api.presetModels) ? api.presetModels.length : 0;
                      const cacheKey = `${api.userId}:${api.id}`;
                      const revealedKey = revealedKeys[cacheKey];
                      const isRevealing = revealingKeyId === cacheKey;
                      const isCopied = copiedKeyId === cacheKey;
                      const quota = api.quotaInfo;
                      return (
                        <tr key={`${api.userId}-${api.id}`} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => void openUserDetail(api.userId)}
                              className="text-left hover:underline"
                            >
                              <div className="font-semibold text-emerald-300">{api.userName}</div>
                              <div className="font-mono-tabular text-[10.5px] text-slate-400">
                                {api.userEmail}
                              </div>
                            </button>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-emerald-200">
                                মোট {api.userKeysTotal ?? 1}টি Key ({api.userKeysActive ?? 0} সক্রিয়)
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-100">{api.name}</span>
                              <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono-tabular text-[10px] uppercase text-cyan-200">
                                {api.type}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <span
                                title={revealedKey || api.maskedKey}
                                className="max-w-[180px] truncate rounded border border-white/[0.08] bg-[#060911] px-2 py-1 font-mono-tabular text-[11px] text-slate-100"
                              >
                                {revealedKey || api.maskedKey || '••••'}
                              </span>
                              <button
                                type="button"
                                disabled={isRevealing}
                                onClick={() => void handleToggleRevealUserApiKey(api.userId, api.id)}
                                title={revealedKey ? 'API Key লুকান' : 'সম্পূর্ণ API Key দেখুন'}
                                className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-1.5 text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
                              >
                                {isRevealing ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : revealedKey ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isRevealing}
                                onClick={() => void handleCopyUserApiKey(api.userId, api.id)}
                                title="API Key কপি করুন"
                                className="rounded-lg border border-white/[0.1] bg-white/[0.05] p-1.5 text-slate-200 hover:border-emerald-400/40 hover:text-emerald-200 disabled:opacity-50"
                              >
                                {isCopied ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5 font-mono-tabular text-[11px]">
                              <span className="text-emerald-200">{api.model}</span>
                              {modelCount > 0 && (
                                <span
                                  title={api.presetModels?.slice(0, 15).join(', ')}
                                  className="rounded border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-cyan-300"
                                >
                                  {modelCount} আসল মডেল
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-[11px] text-slate-300">
                            <div>
                              <span>{api.usageCount}x</span>
                              {typeof api.tokensUsed === 'number' && api.tokensUsed > 0 && (
                                <span className="ml-2 text-cyan-300">
                                  {api.tokensUsed.toLocaleString()} tok
                                </span>
                              )}
                              {typeof api.lastLatencyMs === 'number' && (
                                <span className="ml-2 text-emerald-300">{api.lastLatencyMs}ms</span>
                              )}
                            </div>
                            {quota?.validityLabel && (
                              <div className="mt-0.5 text-[10px] text-slate-400">
                                {quota.validityLabel}
                                {typeof quota.creditRemaining === 'number'
                                  ? ` · ব্যালেন্স ${quota.creditRemaining.toFixed(3)} ${quota.creditCurrency || 'USD'}`
                                  : typeof quota.remainingRequests === 'number' &&
                                      typeof quota.limitRequests === 'number'
                                    ? ` · Req ${quota.remainingRequests}/${quota.limitRequests}`
                                    : ''}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-tabular text-[10.5px] font-semibold ${
                                  !api.enabled
                                    ? 'border-amber-500/35 bg-amber-500/15 text-amber-200'
                                    : isLive
                                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                                      : isErr
                                        ? 'border-rose-500/35 bg-rose-500/15 text-rose-200'
                                        : 'border-white/[0.1] bg-white/[0.05] text-slate-300'
                                }`}
                              >
                                {!api.enabled ? 'Paused' : api.lastStatus || 'Ready'}
                              </span>
                            </div>
                            {api.lastError && (
                              <div className="mt-0.5 max-w-[180px] truncate font-mono-tabular text-[10px] text-rose-300">
                                {api.lastError}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={savingPatch}
                                onClick={() =>
                                  void handleAdminUserProviderAction(
                                    api.userId,
                                    api.id,
                                    'toggle',
                                    !api.enabled
                                  )
                                }
                                className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold disabled:opacity-50 ${
                                  api.enabled
                                    ? 'border-amber-500/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                                    : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                }`}
                              >
                                {api.enabled ? 'Pause' : 'Resume'}
                              </button>
                              <button
                                type="button"
                                disabled={savingPatch}
                                onClick={() =>
                                  void handleAdminUserProviderAction(api.userId, api.id, 'delete')
                                }
                                title="API Key রিমুভ করুন"
                                className="rounded-lg border border-rose-500/35 bg-rose-500/15 p-1.5 text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* CREATE USER MODAL (Email, Password, Subscription & Device Limit ONLY) */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <form
            onSubmit={handleCreateUser}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/[0.12] bg-[#0B101C] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <UserPlus className="h-5 w-5 text-emerald-400" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-100">
                    নতুন ইউজার অ্যাক্টিভেট করুন
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    ইমেইল, পাসওয়ার্ড, সাবস্ক্রিপশন মেয়াদ ও ডিভাইস সংখ্যা নির্ধারণ করুন (প্রোফাইল তথ্য শিক্ষার্থী নিজে পূরণ করবে)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-white/[0.1] bg-[#141A29] p-1.5 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              {createError && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                    <span>{createError}</span>
                  </div>
                  <button type="button" onClick={() => setCreateError('')} className="text-rose-300 hover:text-white">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">অ্যাকাউন্টের ধরন (Role)</span>
                <select
                  value={newAccountRole}
                  onChange={(e) => {
                    setNewAccountRole(e.target.value === 'admin' ? 'admin' : 'user');
                    setCreateError('');
                  }}
                  className="w-full rounded-xl border border-white/[0.12] bg-[#060911] px-3.5 py-2.5 text-xs font-semibold text-slate-100 outline-none focus:border-emerald-500"
                >
                  <option value="user" className="bg-[#0B101C]">শিক্ষার্থী (User)</option>
                  <option value="admin" className="bg-[#0B101C]">অ্যাডমিন (Admin)</option>
                </select>
              </label>

              {newAccountRole === 'admin' && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">অ্যাডমিনের নাম</span>
                  <input
                    type="text"
                    autoComplete="off"
                    value={newCreateAdminName}
                    onChange={(e) => setNewCreateAdminName(e.target.value)}
                    placeholder="যেমন: TRICK A4IF Admin"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#060911] px-3.5 py-2.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
                  />
                </label>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">ইমেইল ঠিকানা</span>
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#060911] px-3.5 py-2.5 text-xs text-slate-100 outline-none focus:border-emerald-500"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)</span>
                <div className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#060911] px-3.5 py-2.5 focus-within:border-emerald-500">
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full bg-transparent text-xs text-slate-100 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass((v) => !v)}
                    className="text-slate-400 hover:text-slate-200"
                    aria-label={showNewPass ? 'Hide password' : 'Show password'}
                  >
                    {showNewPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </label>

              {newAccountRole === 'user' && (<>
              {/* Device Limit Selector */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#060911] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Smartphone className="h-3.5 w-3.5 text-cyan-400" />
                    সর্বোচ্চ ডিভাইস সীমা (Device Limit)
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-cyan-300">
                    {newMaxDevices} টি ডিভাইস
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[1, 2, 3, 5].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setNewMaxDevices(d)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                        newMaxDevices === d
                          ? 'border-cyan-500/50 bg-cyan-500/20 text-cyan-200'
                          : 'border-white/[0.08] bg-[#0D1322] text-slate-300'
                      }`}
                    >
                      {d} টি
                    </button>
                  ))}
                  <label className="ml-auto flex items-center gap-1.5 text-[11px] text-slate-300">
                    <span>কাস্টম:</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={newMaxDevices}
                      onChange={(e) =>
                        setNewMaxDevices(Math.min(20, Math.max(1, Number(e.target.value) || 1)))
                      }
                      className="w-16 rounded-lg border border-white/[0.1] bg-[#0D1322] px-2 py-1 font-mono-tabular text-xs text-slate-100 outline-none"
                    />
                  </label>
                </div>
              </div>

              {/* Activation & Subscription Expiry */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#060911] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                    অ্যাক্টিভেশন ও সাবস্ক্রিপশন মেয়াদ
                  </span>
                  <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0B101C] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setNewSubStatus('active')}
                      className={`rounded-md px-2 py-0.5 font-semibold ${
                        newSubStatus === 'active'
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : 'text-slate-400'
                      }`}
                    >
                      সক্রিয়
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewSubStatus('paused')}
                      className={`rounded-md px-2 py-0.5 font-semibold ${
                        newSubStatus === 'paused'
                          ? 'bg-amber-500/25 text-amber-200'
                          : 'text-slate-400'
                      }`}
                    >
                      স্থগিত
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-cyan-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newIsLifetime}
                    onChange={(e) => setNewIsLifetime(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>আনলিমিটেড (Lifetime) মেয়াদ</span>
                </label>

                {!newIsLifetime && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[7, 15, 30, 90, 365].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setNewSubDays(d)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            newSubDays === d
                              ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                              : 'border-white/[0.08] bg-[#0D1322] text-slate-300'
                          }`}
                        >
                          {d} দিন
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      <span>কাস্টম দিন:</span>
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        value={newSubDays}
                        onChange={(e) => setNewSubDays(Math.max(1, Number(e.target.value) || 1))}
                        className="w-24 rounded-lg border border-white/[0.1] bg-[#0D1322] px-2.5 py-1 font-mono-tabular text-xs text-slate-100 outline-none"
                      />
                    </label>
                  </div>
                )}
              </div>
              </>)}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] bg-[#070B14] px-6 py-3.5">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl border border-white/[0.1] bg-[#141A29] px-4 py-2 text-xs font-semibold text-slate-300"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={creating}
                className="btn-glossy btn-primary-neon inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{creating ? 'তৈরি হচ্ছে...' : 'তৈরি ও অ্যাক্টিভেট করুন'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* A-TO-Z USER INSPECTOR & DEVICE CONTROL DRAWER */}
      {(selectedUser || loadingDetail) && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          onClick={() => {
            if (!loadingDetail) setSelectedUser(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-2xl flex-col border-l border-white/[0.12] bg-[#080D18] shadow-2xl"
          >
            {loadingDetail || !selectedUser ? (
              <div className="flex flex-1 items-center justify-center gap-2 text-xs text-slate-300">
                <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                <span>ইউজারের বিস্তারিত তথ্য লোড হচ্ছে...</span>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate font-display text-base font-bold text-slate-100">
                        {selectedUser.name || selectedUser.email}
                      </h2>
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${
                          statusBadgeMeta(selectedUser.effectiveStatus).cls
                        }`}
                      >
                        {statusBadgeMeta(selectedUser.effectiveStatus).label}
                      </span>
                    </div>
                    <p className="truncate font-mono-tabular text-[11px] text-slate-400">
                      {selectedUser.email} · ID: {selectedUser.id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedUser(null);
                      setRevealedKeys({});
                    }}
                    className="rounded-lg border border-white/[0.1] bg-[#141A29] p-1.5 text-slate-300 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex-1 space-y-5 overflow-y-auto p-6">
                  {drawerError && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                        <span>{drawerError}</span>
                      </div>
                      <button type="button" onClick={() => setDrawerError('')} className="text-rose-300 hover:text-white">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Telemetry Cards */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-white/[0.08] bg-[#060911] p-3">
                      <div className="text-[11px] text-slate-400">মোট স্টাডি টাইম</div>
                      <div className="mt-1 font-mono-tabular text-sm font-bold text-emerald-300">
                        {formatDurationCompact(selectedUser.totalStudySeconds)}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-500">
                        আজ: {formatDurationCompact(selectedUser.todayStudySeconds)}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/[0.08] bg-[#060911] p-3">
                      <div className="text-[11px] text-slate-400">ডিভাইস ব্যবহার</div>
                      <div className="mt-1 font-mono-tabular text-sm font-bold text-cyan-300">
                        {selectedUser.activeDevicesCount} / {selectedUser.maxDevices}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">সক্রিয় সেশন</div>
                    </div>

                    <div className="rounded-xl border border-white/[0.08] bg-[#060911] p-3">
                      <div className="text-[11px] text-slate-400">মডিউল ও XP</div>
                      <div className="mt-1 font-mono-tabular text-sm font-bold text-amber-300">
                        {selectedUser.xp} XP
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        Lv.{selectedUser.currentLevel} · {selectedUser.completedCount}/12 সম্পন্ন
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/[0.08] bg-[#060911] p-3">
                      <div className="text-[11px] text-slate-400">কুইজ, ফাইল ও চ্যাট</div>
                      <div className="mt-1 font-mono-tabular text-xs font-bold text-slate-100">
                        {selectedUser.quizzesCount} কুইজ · {selectedUser.savedFilesCount} ফাইল
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        {selectedUser.messagesCount} মেসেজ
                        {selectedUser.iqEstimate ? ` · IQ ${selectedUser.iqEstimate}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Optional Student Profile Info */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#060911] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                        <Users className="h-4 w-4 text-cyan-400" />
                        শিক্ষার্থী অ্যাকাউন্ট ও ঐচ্ছিক প্রোফাইল (Read-Only)
                      </h3>
                      <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                        সরাসরি ক্লাস সক্রিয়
                      </span>
                    </div>

                    {selectedUser.onboarded && (selectedUser.studyClass || selectedUser.gender) ? (
                      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
                        <div className="rounded-xl border border-white/[0.06] bg-[#0B101C] px-3 py-2">
                          <div className="text-[10px] text-slate-500">নাম</div>
                          <div className="mt-0.5 font-semibold text-slate-100">{selectedUser.name || '—'}</div>
                        </div>
                        <div className="rounded-xl border border-white/[0.06] bg-[#0B101C] px-3 py-2">
                          <div className="text-[10px] text-slate-500">লিঙ্গ</div>
                          <div className="mt-0.5 font-semibold text-slate-100">
                            {selectedUser.gender === 'female' ? 'Female (মেয়ে)' : selectedUser.gender === 'male' ? 'Male (ছেলে)' : '—'}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.06] bg-[#0B101C] px-3 py-2">
                          <div className="text-[10px] text-slate-500">ক্লাস</div>
                          <div className="mt-0.5 font-semibold text-slate-100">{selectedUser.studyClass || '—'}</div>
                        </div>
                        <div className="rounded-xl border border-white/[0.06] bg-[#0B101C] px-3 py-2">
                          <div className="text-[10px] text-slate-500">কোডিং লেভেল</div>
                          <div className="mt-0.5 font-semibold text-slate-100">{selectedUser.codingLevel || 'none'}</div>
                        </div>
                        {selectedUser.hobby ? (
                          <div className="col-span-2 sm:col-span-4 rounded-xl border border-white/[0.06] bg-[#0B101C] px-3 py-2">
                            <div className="text-[10px] text-slate-500">হবি / শখ</div>
                            <div className="mt-0.5 font-semibold text-emerald-300">{selectedUser.hobby}</div>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] text-slate-400">
                        ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করেই এই শিক্ষার্থী সরাসরি স্টুডিও ও ক্লাসে প্রবেশ করতে পারবে।
                      </p>
                    )}
                  </div>

                  {/* Device Limit & Live Active Sessions Control */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#060911] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                          <Laptop className="h-4 w-4 text-cyan-400" />
                          ডিভাইস সীমা ও সক্রিয় লগইন ডিভাইস
                        </h3>
                        <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                          বর্তমানে লগইন আছে: {selectedUser.activeDevicesCount} / {selectedUser.maxDevices} ডিভাইস
                        </p>
                      </div>

                      {selectedUser.activeSessions.length > 0 && (
                        <button
                          type="button"
                          disabled={savingPatch}
                          onClick={() =>
                            void patchUser(
                              selectedUser.id,
                              { disconnectAllDevices: true },
                              'সকল সক্রিয় ডিভাইস থেকে ইউজারকে লগআউট করা হয়েছে।'
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>সব ডিভাইস বিচ্ছিন্ন করুন</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-2.5">
                      <span className="text-[11px] text-slate-300">সর্বোচ্চ অনুমোদিত ডিভাইস:</span>
                      {[1, 2, 3, 5].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setEditMaxDevices(d)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                            editMaxDevices === d
                              ? 'border-cyan-500/50 bg-cyan-500/20 text-cyan-200'
                              : 'border-white/[0.08] bg-[#0D1322] text-slate-300'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={editMaxDevices}
                        onChange={(e) =>
                          setEditMaxDevices(Math.min(20, Math.max(1, Number(e.target.value) || 1)))
                        }
                        className="w-16 rounded-lg border border-white/[0.1] bg-[#0D1322] px-2 py-1 font-mono-tabular text-xs text-slate-100 outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingPatch}
                        onClick={() =>
                          void patchUser(
                            selectedUser.id,
                            { maxDevices: editMaxDevices },
                            `সর্বোচ্চ ডিভাইস সীমা ${editMaxDevices} টি নির্ধারণ করা হয়েছে।`
                          )
                        }
                        className="rounded-lg bg-cyan-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                      >
                        সীমা সেভ করুন
                      </button>
                    </div>

                    {selectedUser.activeSessions.length === 0 ? (
                      <p className="rounded-xl border border-white/[0.05] bg-[#0B101C] px-3 py-2.5 text-[11px] text-slate-500">
                        বর্তমানে কোনো ডিভাইসে এই অ্যাকাউন্ট লগইন নেই।
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {selectedUser.activeSessions.map((sess) => (
                          <div
                            key={sess.jti}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0B101C] px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                                <Smartphone className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                <span>{sess.deviceLabel}</span>
                                <span className="font-mono-tabular text-[10px] text-slate-400">
                                  ({sess.ipHint})
                                </span>
                              </div>
                              <div className="mt-0.5 font-mono-tabular text-[10px] text-slate-500">
                                লগইন: {formatDateTimeBn(sess.loginAt)} · সর্বশেষ সক্রিয়: {formatDateTimeBn(sess.lastSeenAt)}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={savingPatch}
                              onClick={() =>
                                void patchUser(
                                  selectedUser.id,
                                  { revokeDeviceJti: sess.jti },
                                  `${sess.deviceLabel} ডিভাইসটি লগআউট করা হয়েছে।`
                                )
                              }
                              className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 py-1 text-[10.5px] font-semibold text-rose-200 hover:bg-rose-500/25"
                            >
                              রিমুভ / লগআউট
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Subscription & Validity Controls */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#060911] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                          <Calendar className="h-4 w-4 text-emerald-400" />
                          সাবস্ক্রিপশন ও মেয়াদ নিয়ন্ত্রণ
                        </h3>
                        <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                          {selectedUser.isLifetime
                            ? 'বর্তমান মেয়াদ: আনলিমিটেড (Lifetime)'
                            : `মেয়াদ শেষ: ${formatDateBn(selectedUser.subscriptionExpiresAt)} (${selectedUser.remainingDays ?? 0} দিন বাকি)`}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedUser.subscriptionStatus === 'paused' ? (
                          <button
                            type="button"
                            disabled={savingPatch}
                            onClick={() =>
                              void patchUser(
                                selectedUser.id,
                                { subscriptionAction: 'resume' },
                                'সাবস্ক্রিপশন চালু (Resume) করা হয়েছে।'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-200"
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                            <span>Resume</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={savingPatch}
                            onClick={() =>
                              void patchUser(
                                selectedUser.id,
                                { subscriptionAction: 'pause' },
                                'সাবস্ক্রিপশন সাময়িকভাবে স্থগিত (Paused) করা হয়েছে।'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-200"
                          >
                            <PauseCircle className="h-3.5 w-3.5" />
                            <span>Pause</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={savingPatch}
                          onClick={() =>
                            void patchUser(
                              selectedUser.id,
                              { subscriptionAction: 'expire_now' },
                              'সাবস্ক্রিপশন তাৎক্ষণিকভাবে মেয়াদোত্তীর্ণ করা হয়েছে।'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-1.5 text-[11px] font-semibold text-rose-200"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Expire Now</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {[7, 30, 90].map((d) => (
                        <button
                          key={d}
                          type="button"
                          disabled={savingPatch}
                          onClick={() =>
                            void patchUser(
                              selectedUser.id,
                              { subscriptionAction: 'add_days', addDays: d },
                              `সাবস্ক্রিপশনে +${d} দিন যোগ করা হয়েছে।`
                            )
                          }
                          className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                        >
                          + {d} দিন বাড়ান
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={savingPatch}
                        onClick={() =>
                          void patchUser(
                            selectedUser.id,
                            { subscriptionAction: 'lifetime' },
                            'সাবস্ক্রিপশন আনলিমিটেড (Lifetime) করা হয়েছে।'
                          )
                        }
                        className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
                      >
                        Unlimited (Lifetime)
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-2.5">
                      <span className="text-[11px] text-slate-400">আজ থেকে নির্দিষ্ট দিন সেট করুন:</span>
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        value={customDaysInput}
                        onChange={(e) => setCustomDaysInput(Math.max(1, Number(e.target.value) || 1))}
                        className="w-20 rounded-lg border border-white/[0.1] bg-[#0D1322] px-2.5 py-1 font-mono-tabular text-xs text-slate-100 outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingPatch}
                        onClick={() =>
                          void patchUser(
                            selectedUser.id,
                            { subscriptionAction: 'set_days', subscriptionDays: customDaysInput },
                            `সাবস্ক্রিপশন মেয়াদ ${customDaysInput} দিন নির্ধারণ করা হয়েছে।`
                          )
                        }
                        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        মেয়াদ সেট করুন
                      </button>
                    </div>
                  </div>

                  {/* Password Reset Form */}
                  <form
                    onSubmit={handleResetPasswordOnly}
                    className="rounded-2xl border border-white/[0.08] bg-[#060911] p-4 space-y-3"
                  >
                    <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                      <KeyRound className="h-4 w-4 text-amber-400" />
                      নিরাপত্তা ও পাসওয়ার্ড পরিবর্তন
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      নতুন পাসওয়ার্ড সেট করলে এই ইউজারের সকল সক্রিয় ডিভাইস স্বয়ংক্রিয়ভাবে লগআউট হয়ে যাবে।
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-xl border border-white/[0.1] bg-[#0D1322] px-3 py-2">
                        <input
                          type={showEditPass ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          aria-label="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
                          value={editNewPassword}
                          onChange={(e) => setEditNewPassword(e.target.value)}
                          className="w-full bg-transparent text-xs text-slate-100 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditPass((v) => !v)}
                          className="text-slate-400 hover:text-slate-200"
                        >
                          {showEditPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={savingPatch || editNewPassword.trim().length < 6}
                        className="btn-glossy btn-primary-neon rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
                      >
                        পাসওয়ার্ড আপডেট করুন
                      </button>
                    </div>
                  </form>

                  {/* User Connected AI API Keys Telemetry & Control */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#060911] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                          <KeyRound className="h-4 w-4 text-emerald-400" />
                          ইউজারের কানেক্টেড AI API তালিকা (মোট {selectedUser.connectedApis?.length || 0}টি)
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          এই শিক্ষার্থীর প্রতিটি Key আলাদাভাবে সুরক্ষিত; অ্যাডমিন চাইলে Key দেখুন/কপি করুন, Pause/Resume বা রিমুভ করতে পারবেন।
                        </p>
                      </div>
                      <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono-tabular text-[10.5px] font-semibold text-emerald-200">
                        {selectedUser.connectedApis?.filter((a) => a.enabled).length || 0} সক্রিয়
                      </span>
                    </div>

                    {!selectedUser.connectedApis || selectedUser.connectedApis.length === 0 ? (
                      <p className="rounded-xl border border-white/[0.05] bg-[#0B101C] px-3 py-2.5 text-[11px] text-slate-500">
                        এই শিক্ষার্থী এখনো নিজস্ব কোনো AI API key যুক্ত করেনি (ডিফল্ট গ্লোবাল API ব্যবহৃত হচ্ছে)।
                      </p>
                    ) : (
                      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                        {selectedUser.connectedApis.map((api) => {
                          const cacheKey = `${selectedUser.id}:${api.id}`;
                          const revealedKey = revealedKeys[cacheKey];
                          const isRevealing = revealingKeyId === cacheKey;
                          const isCopied = copiedKeyId === cacheKey;
                          const quota = api.quotaInfo;
                          return (
                            <div
                              key={api.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0B101C] px-3 py-2.5"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-100">
                                  <span className="truncate">{api.name}</span>
                                  <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono-tabular text-[10px] uppercase text-cyan-200">
                                    {api.type}
                                  </span>
                                  {api.verified && (
                                    <span className="rounded border border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                                      Verified
                                    </span>
                                  )}
                                  {!api.enabled && (
                                    <span className="rounded border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                                      Paused
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono-tabular text-[10.5px] text-slate-300">
                                  <span className="rounded border border-white/[0.08] bg-[#060911] px-2 py-0.5 text-slate-200 break-all">
                                    {revealedKey || api.maskedKey || 'Configured'}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isRevealing}
                                    onClick={() =>
                                      void handleToggleRevealUserApiKey(selectedUser.id, api.id)
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
                                  >
                                    {isRevealing ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : revealedKey ? (
                                      <EyeOff className="h-3 w-3" />
                                    ) : (
                                      <Eye className="h-3 w-3" />
                                    )}
                                    <span>{revealedKey ? 'লুকান' : 'দেখুন'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isRevealing}
                                    onClick={() =>
                                      void handleCopyUserApiKey(selectedUser.id, api.id)
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-emerald-400/40 disabled:opacity-50"
                                  >
                                    {isCopied ? (
                                      <Check className="h-3 w-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                    <span>{isCopied ? 'কপি হয়েছে' : 'কপি'}</span>
                                  </button>
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono-tabular text-[10.5px] text-slate-400">
                                  <span className="text-emerald-200">{api.model}</span>
                                  {Array.isArray(api.presetModels) && api.presetModels.length > 0 && (
                                    <>
                                      <span>·</span>
                                      <span className="text-cyan-300">
                                        {api.presetModels.length} আসল মডেল
                                      </span>
                                    </>
                                  )}
                                  <span>·</span>
                                  <span>ব্যবহার: {api.usageCount}x</span>
                                  {typeof api.tokensUsed === 'number' && api.tokensUsed > 0 && (
                                    <>
                                      <span>·</span>
                                      <span className="text-cyan-300">
                                        {api.tokensUsed.toLocaleString()} tokens
                                      </span>
                                    </>
                                  )}
                                  {typeof api.lastLatencyMs === 'number' && (
                                    <>
                                      <span>·</span>
                                      <span className="text-emerald-300">{api.lastLatencyMs}ms</span>
                                    </>
                                  )}
                                </div>
                                {quota && (
                                  <div className="mt-1 rounded-lg border border-white/[0.06] bg-[#060911] px-2.5 py-1.5 text-[10.5px] text-slate-300">
                                    <div className="font-semibold text-emerald-200">
                                      মেয়াদ ও লিমিট: {quota.validityLabel}
                                      {typeof quota.creditRemaining === 'number'
                                        ? ` · ব্যালেন্স ${quota.creditRemaining.toFixed(4)} ${quota.creditCurrency || 'USD'}`
                                        : ''}
                                      {typeof quota.remainingRequests === 'number' &&
                                      typeof quota.limitRequests === 'number'
                                        ? ` · Req ${quota.remainingRequests}/${quota.limitRequests}`
                                        : ''}
                                      {typeof quota.remainingTokens === 'number' &&
                                      typeof quota.limitTokens === 'number'
                                        ? ` · Tok ${quota.remainingTokens.toLocaleString()}/${quota.limitTokens.toLocaleString()}`
                                        : ''}
                                    </div>
                                    {quota.sourceNote && (
                                      <div className="mt-0.5 text-[10px] text-slate-500">
                                        {quota.sourceNote}
                                      </div>
                                    )}
                                  </div>
                                )}
                                {api.lastStatus && (
                                  <div className="mt-0.5 text-[10px] text-slate-500">
                                    সর্বশেষ স্ট্যাটাস: {api.lastStatus}
                                  </div>
                                )}
                                {api.lastError && (
                                  <div className="mt-0.5 text-[10px] text-rose-300">
                                    ত্রুটি: {api.lastError}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={savingPatch}
                                  onClick={() =>
                                    void handleAdminUserProviderAction(
                                      selectedUser.id,
                                      api.id,
                                      'toggle',
                                      !api.enabled
                                    )
                                  }
                                  className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold disabled:opacity-50 ${
                                    api.enabled
                                      ? 'border-amber-500/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                                      : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                  }`}
                                >
                                  {api.enabled ? 'Pause' : 'Resume'}
                                </button>
                                <button
                                  type="button"
                                  disabled={savingPatch}
                                  onClick={() =>
                                    void handleAdminUserProviderAction(selectedUser.id, api.id, 'delete')
                                  }
                                  className="rounded-lg border border-rose-500/35 bg-rose-500/15 p-1.5 text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                                  title="এই API key রিমুভ করুন"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Activity History: Quizzes & Saved Files */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-white/[0.08] bg-[#060911] p-4">
                      <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-200">
                        <Award className="h-3.5 w-3.5 text-amber-400" />
                        সাম্প্রতিক কুইজ ({selectedUser.quizHistory.length})
                      </h4>
                      {selectedUser.quizHistory.length === 0 ? (
                        <p className="text-[11px] text-slate-500">এখনো কোনো কুইজ সম্পন্ন করেনি।</p>
                      ) : (
                        <div className="max-h-36 space-y-1.5 overflow-y-auto">
                          {[...selectedUser.quizHistory].reverse().slice(0, 8).map((q) => (
                            <div
                              key={q.id}
                              className="flex items-center justify-between rounded-lg border border-white/[0.05] bg-[#0B101C] px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="text-slate-300">Step {q.lessonStep}</span>
                              <span className="font-mono-tabular font-semibold text-emerald-300">
                                {q.score}/{q.total} (+{q.xpEarned ?? q.score * 20} XP)
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#060911] p-4">
                      <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-200">
                        <FileCode2 className="h-3.5 w-3.5 text-cyan-400" />
                        সংরক্ষিত ফাইল ({selectedUser.savedFiles.length})
                      </h4>
                      {selectedUser.savedFiles.length === 0 ? (
                        <p className="text-[11px] text-slate-500">এখনো কোনো HTML ফাইল সেভ করেনি।</p>
                      ) : (
                        <div className="max-h-36 space-y-1.5 overflow-y-auto">
                          {selectedUser.savedFiles.map((f) => (
                            <div
                              key={f.filename}
                              className="flex items-center justify-between rounded-lg border border-white/[0.05] bg-[#0B101C] px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="font-mono-tabular text-cyan-200">{f.filename}</span>
                              <span className="text-[10px] text-slate-500">
                                {formatDateBn(f.updatedAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Account Meta & Reviews */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#060911] p-4 space-y-2 text-[11px] text-slate-400">
                    <div className="flex items-center gap-1.5 font-bold text-slate-200">
                      <Activity className="h-3.5 w-3.5 text-emerald-400" />
                      অ্যাকাউন্ট মেটাডেটা ও রিভিউ ({selectedUser.reviews.length})
                    </div>
                    <div className="grid grid-cols-1 gap-1 sm:grid-cols-3 font-mono-tabular">
                      <div>তৈরি: {formatDateBn(selectedUser.createdAt)}</div>
                      <div>সর্বশেষ লগইন: {formatDateTimeBn(selectedUser.lastLoginAt)}</div>
                      <div>সর্বশেষ অ্যাক্টিভ: {formatDateTimeBn(selectedUser.lastActiveAt)}</div>
                    </div>
                    {selectedUser.reviews.length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        {selectedUser.reviews.slice(0, 3).map((r) => (
                          <div key={r.id} className="rounded-lg border border-white/[0.05] bg-[#0B101C] p-2">
                            <div className="flex items-center gap-1 text-amber-300">
                              <Star className="h-3 w-3 fill-amber-400" />
                              <span>{r.rating}/5</span>
                            </div>
                            <p className="mt-0.5 text-slate-300">{r.comment}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Remove User */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4">
                    <div>
                      <div className="text-xs font-bold text-rose-200">ইউজার অ্যাকাউন্ট রিমুভ করুন</div>
                      <div className="text-[11px] text-rose-300/80">
                        রিমুভ করলে এই ইউজারের সকল প্রগ্রেস ও লগইন অ্যাক্সেস তাৎক্ষণিকভাবে বাতিল হবে।
                      </div>
                    </div>
                    {confirmDeleteId === selectedUser.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-xl border border-white/15 bg-[#141A29] px-3 py-1.5 text-xs font-semibold text-slate-200"
                        >
                          বাতিল
                        </button>
                        <button
                          type="button"
                          disabled={savingPatch}
                          onClick={() => void handleDeleteUser(selectedUser.id)}
                          className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                        >
                          স্থায়ীভাবে ডিলিট করুন
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedUser.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/20 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>ইউজার রিমুভ করুন</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* AI API SETTINGS MODAL (ADMIN ONLY) */}
      {apiModalOpen && (
        <ApiSettingsModal
          open={apiModalOpen}
          initialProviders={providers}
          authHeaders={authHeaders}
          onClose={() => setApiModalOpen(false)}
          onSaved={(updated, activeId) => {
            setProviders(updated);
            syncProviderStatus(updated, activeId);
            showToast('AI API কনফিগারেশন সফলভাবে সংরক্ষিত হয়েছে।');
          }}
        />
      )}

      {/* CLOUDFLARE + VERCEL + FIREBASE A-TO-Z HOSTING MODAL */}
      {deployGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Firebase, GitHub, Vercel ও Cloudflare A-to-Z হোস্টিং গাইড"
          onClick={() => setDeployGuideOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl overflow-hidden rounded-3xl border border-white/[0.12] bg-[#0B101C] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <Cloud className="h-5 w-5 text-cyan-400" />
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-100">
                    Firebase + GitHub + Vercel + Cloudflare A-to-Z হোস্টিং ও লিংক সেন্টার
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    সরাসরি GitHub-এ আপলোড করে Vercel এবং Cloudflare Pages-এ ডিপ্লয় করার সব প্রয়োজনীয় লিংক
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeployGuideOpen(false)}
                className="rounded-lg border border-white/[0.1] bg-[#141A29] p-1.5 text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5 text-xs text-slate-300">
              {/* DIRECT PLATFORM & FIREBASE LINKS */}
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-amber-300">
                    <ShieldCheck className="h-4 w-4" />
                    <span>Firebase কনফিগ ও সরাসরি ড্যাশবোর্ড লিংক ({firebaseConfig.projectId})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const host = typeof window !== 'undefined' ? window.location.hostname : '';
                      if (host) {
                        void navigator.clipboard.writeText(host);
                        showToast(`বর্তমান ডোমেইন (${host}) কপি হয়েছে — Firebase Authorized Domains-এ যোগ করুন।`);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                  >
                    <Copy className="h-3 w-3" />
                    <span>বর্তমান ডোমেইন কপি</span>
                  </button>
                </div>
                <p className="mb-3 leading-relaxed text-slate-300">
                  Vercel (<span className="font-mono-tabular text-amber-200">*.vercel.app</span>) বা Cloudflare Pages (<span className="font-mono-tabular text-amber-200">*.pages.dev</span>)-এ হোস্ট করার পর অ্যাডমিন Google সাইন-ইন সচল রাখতে Firebase Authorized Domains-এ আপনার লাইভ ডোমেইনটি অবশ্যই যোগ করুন। কানেক্টেড অ্যাডমিন ইমেইল:{' '}
                  <span className="font-mono-tabular text-emerald-300">
                    {authUser.email || ALLOWED_ADMIN_EMAIL || 'Firebase Connected Account'}
                  </span>
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <a
                    href={FIREBASE_CONSOLE_LINKS.overview}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-xl border border-white/[0.1] bg-[#0B101C]/80 px-3 py-2 text-[11px] font-semibold text-slate-200 hover:border-amber-400/40 hover:text-amber-200"
                  >
                    <span>Firebase Project Overview</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-75" />
                  </a>
                  <a
                    href={FIREBASE_CONSOLE_LINKS.authSettings}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-xl border border-white/[0.1] bg-[#0B101C]/80 px-3 py-2 text-[11px] font-semibold text-slate-200 hover:border-amber-400/40 hover:text-amber-200"
                  >
                    <span>Firebase Authorized Domains (গুরুত্বপূর্ণ)</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-75" />
                  </a>
                  <a
                    href={FIREBASE_CONSOLE_LINKS.authProviders}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-xl border border-white/[0.1] bg-[#0B101C]/80 px-3 py-2 text-[11px] font-semibold text-slate-200 hover:border-amber-400/40 hover:text-amber-200"
                  >
                    <span>Firebase Google Sign-In Providers</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-75" />
                  </a>
                  <a
                    href={FIREBASE_CONSOLE_LINKS.firestoreData}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-xl border border-white/[0.1] bg-[#0B101C]/80 px-3 py-2 text-[11px] font-semibold text-slate-200 hover:border-amber-400/40 hover:text-amber-200"
                  >
                    <span>Firestore Database Data</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-75" />
                  </a>
                </div>
              </div>

              {/* GITHUB + VERCEL */}
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-emerald-300">
                    <Server className="h-4 w-4" />
                    <span>ধাপ ১ ও ২: GitHub আপলোড + Vercel Full-Stack হোস্টিং</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href="https://github.com/new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-400/40"
                    >
                      <span>GitHub New Repo</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href="https://vercel.com/new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      <span>Vercel Import</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
                <p className="mb-2.5 leading-relaxed text-slate-300">
                  <span className="font-mono-tabular text-emerald-200">.gitignore</span> ফাইলটি আগে থেকেই <span className="font-mono-tabular text-emerald-200">.session_secret</span>, <span className="font-mono-tabular text-emerald-200">api_config.json</span> ও ইউজার ডাটা বাদ দিয়ে রাখে, তাই GitHub-এ কোনো সিক্রেট ফাঁস হবে না। Vercel-এ{' '}
                  <span className="font-mono-tabular text-emerald-200">vercel.json</span> ও <span className="font-mono-tabular text-emerald-200">api/index.ts</span> যুক্ত আছে। Vercel Project Settings-এ নিচের ভ্যারিয়েবলগুলো যোগ করুন:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText('openssl rand -hex 32');
                      showToast('SESSION_SECRET তৈরির কমান্ড কপি হয়েছে।');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-[#0B101C] px-2.5 py-1.5 font-mono-tabular text-[11px] text-emerald-200 hover:border-emerald-400/60"
                  >
                    <Copy className="h-3 w-3" />
                    <span>openssl rand -hex 32</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const connectedEmail = ALLOWED_ADMIN_EMAIL || authUser.email || '';
                      const block = [
                        'SESSION_SECRET=<generate-with-openssl-rand-hex-32>',
                        ...(connectedEmail ? [`ALLOWED_ADMIN_EMAIL=${connectedEmail}`] : []),
                        `FIREBASE_PROJECT_ID=${firebaseConfig.projectId}`,
                        `FIREBASE_DATABASE_ID=${firebaseConfig.firestoreDatabaseId}`,
                        `VITE_FIREBASE_API_KEY=${firebaseConfig.apiKey}`,
                        `VITE_FIREBASE_AUTH_DOMAIN=${firebaseConfig.authDomain}`,
                        `VITE_FIREBASE_PROJECT_ID=${firebaseConfig.projectId}`,
                        `VITE_FIREBASE_DATABASE_ID=${firebaseConfig.firestoreDatabaseId}`,
                        `VITE_FIREBASE_STORAGE_BUCKET=${firebaseConfig.storageBucket}`,
                        `VITE_FIREBASE_MESSAGING_SENDER_ID=${firebaseConfig.messagingSenderId}`,
                        `VITE_FIREBASE_APP_ID=${firebaseConfig.appId}`,
                        'ALLOWED_ORIGINS=https://your-app.pages.dev',
                      ].join('\n');
                      void navigator.clipboard.writeText(block);
                      showToast('Vercel Environment Variables টেমপ্লেট কপি হয়েছে।');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B101C] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-emerald-400/50"
                  >
                    <Copy className="h-3 w-3" />
                    <span>Vercel Env টেমপ্লেট কপি</span>
                  </button>
                </div>
              </div>

              {/* CLOUDFLARE PAGES */}
              <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.06] p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-cyan-300">
                    <Cloud className="h-4 w-4" />
                    <span>ধাপ ৩: Cloudflare Pages + Vercel ব্যাকএন্ড সংযোগ</span>
                  </div>
                  <a
                    href="https://dash.cloudflare.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <span>Cloudflare Dashboard</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="mb-2.5 leading-relaxed text-slate-300">
                  Cloudflare Pages-এ Build Command <span className="font-mono-tabular text-cyan-200">npm run build</span> এবং Output Directory{' '}
                  <span className="font-mono-tabular text-cyan-200">dist</span> দিন (<span className="font-mono-tabular text-cyan-200">wrangler.toml</span> প্রস্তুত আছে)।
                  Cloudflare Environment Variables-এ <span className="font-mono-tabular text-amber-200">API_BACKEND_URL</span> হিসেবে আপনার Vercel URL বসালে বিল্ট-ইন{' '}
                  <span className="font-mono-tabular text-cyan-200">/functions/api/[[path]].ts</span> প্রক্সি কুকি, ভয়েস TTS এবং লাইভ চ্যাট স্ট্রিম একসাথে চালাবে। অথবা সরাসরি সংযোগের জন্য{' '}
                  <span className="font-mono-tabular text-amber-200">VITE_API_BASE_URL</span> সেট করুন।
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const cfBlock = [
                        'API_BACKEND_URL=https://your-vercel-app.vercel.app',
                        `VITE_FIREBASE_API_KEY=${firebaseConfig.apiKey}`,
                        `VITE_FIREBASE_AUTH_DOMAIN=${firebaseConfig.authDomain}`,
                        `VITE_FIREBASE_PROJECT_ID=${firebaseConfig.projectId}`,
                        `VITE_FIREBASE_DATABASE_ID=${firebaseConfig.firestoreDatabaseId}`,
                        `VITE_FIREBASE_STORAGE_BUCKET=${firebaseConfig.storageBucket}`,
                        `VITE_FIREBASE_MESSAGING_SENDER_ID=${firebaseConfig.messagingSenderId}`,
                        `VITE_FIREBASE_APP_ID=${firebaseConfig.appId}`,
                      ].join('\n');
                      void navigator.clipboard.writeText(cfBlock);
                      showToast('Cloudflare Pages Env টেমপ্লেট কপি হয়েছে।');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-[#0B101C] px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:border-cyan-400/60"
                  >
                    <Copy className="h-3 w-3" />
                    <span>Cloudflare Env টেমপ্লেট কপি</span>
                  </button>
                  <a
                    href="/api/health"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0B101C] px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-300 hover:text-cyan-200"
                  >
                    <span>/api/health চেক</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

            </div>

            <div className="flex justify-end border-t border-white/[0.08] bg-[#070B14] px-5 py-3">
              <button
                type="button"
                onClick={() => setDeployGuideOpen(false)}
                className="btn-glossy rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                ঠিক আছে
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN ACCOUNTS CREATION & MANAGEMENT MODAL */}
      {adminAccountsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="অ্যাডমিন অ্যাকাউন্ট তৈরি ও পরিচালনা"
          onClick={() => {
            if (!savingAdminAccount) setAdminAccountsModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-3xl border border-indigo-500/30 bg-[#0B101C] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-indigo-400" />
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-100">
                    অ্যাডমিন অ্যাকাউন্ট তৈরি ও পরিচালনা
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    নতুন অ্যাডমিন অ্যাকাউন্ট যোগ করলে তারা Google Sign-In এবং ইমেইল-পাসওয়ার্ড উভয় মাধ্যমেই লগইন করতে পারবে
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingAdminAccount}
                onClick={() => setAdminAccountsModalOpen(false)}
                className="rounded-lg border border-white/[0.1] bg-[#141A29] p-1.5 text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5 text-xs">
              {adminAccountsError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{adminAccountsError}</span>
                </div>
              )}

              <form
                onSubmit={(e) => void handleCreateAdminAccount(e)}
                className="space-y-3 rounded-2xl border border-indigo-500/25 bg-indigo-500/[0.06] p-4"
              >
                <div className="flex items-center gap-2 font-bold text-indigo-200">
                  <Plus className="h-4 w-4 text-indigo-400" />
                  <span>নতুন অ্যাডমিন অ্যাকাউন্ট তৈরি করুন</span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    maxLength={60}
                    placeholder="অ্যাডমিনের নাম"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    className="rounded-xl border border-white/[0.1] bg-[#060911] px-3 py-2 text-xs text-slate-100 outline-none focus:border-indigo-400"
                  />
                  <input
                    type="email"
                    required
                    placeholder="admin@example.com"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    className="rounded-xl border border-white/[0.1] bg-[#060911] px-3 py-2 text-xs text-slate-100 outline-none focus:border-indigo-400"
                  />
                  <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#060911] px-3 py-2 focus-within:border-indigo-400">
                    <input
                      type={showNewAdminPass ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder="শক্তিশালী পাসওয়ার্ড (৮+)"
                      value={newAdminPassword}
                      onChange={(e) => setNewAdminPassword(e.target.value)}
                      className="w-full bg-transparent text-xs text-slate-100 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewAdminPass((v) => !v)}
                      className="text-slate-400 hover:text-slate-200"
                      aria-label="Toggle new admin password"
                    >
                      {showNewAdminPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingAdminAccount}
                    className="btn-glossy inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-55"
                  >
                    {savingAdminAccount ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="h-3.5 w-3.5" />
                    )}
                    <span>নতুন অ্যাডমিন যোগ করুন</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                  <span>নিবন্ধিত অ্যাডমিন অ্যাকাউন্ট ({adminAccounts.length})</span>
                  <button
                    type="button"
                    disabled={loadingAdminAccounts}
                    onClick={() => void loadAdminAccounts()}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#141A29] px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingAdminAccounts ? 'animate-spin' : ''}`} />
                    <span>রিফ্রেশ</span>
                  </button>
                </div>

                {loadingAdminAccounts ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                    <span>অ্যাডমিন তালিকা লোড হচ্ছে...</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {adminAccounts.map((adm) => (
                      <div
                        key={adm.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#060911] px-3.5 py-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-100">{adm.name}</span>
                            {adm.isPrimaryOwner && (
                              <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                                Primary Owner
                              </span>
                            )}
                            {adm.isCurrentAdmin && (
                              <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                                আপনি
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                            {adm.email} · তৈরি: {formatDateBn(adm.createdAt)} · উৎস: {adm.createdBy}
                          </div>
                        </div>

                        {!adm.isPrimaryOwner && !adm.isCurrentAdmin && (
                          <button
                            type="button"
                            disabled={savingAdminAccount}
                            onClick={() => void handleDeleteAdminAccount(adm.id, adm.email)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>রিমুভ</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
