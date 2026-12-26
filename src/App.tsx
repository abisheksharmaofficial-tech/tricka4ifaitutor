import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Layers,
  Sparkles,
  Code2,
  Award,
  Star,
  Mic,
  MicOff,
  Send,
  Clock,
  Globe,
  Bell,
  Search,
  CheckCircle2,
  Flame,
  Zap,
  ArrowRight,
  Menu,
  X,
  UserCheck,
  Volume2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Lock,
  Unlock,
  BookOpen,
  Terminal,
  Copy,
  HelpCircle,
  XCircle,
  Square,
  Play,
  EyeOff,
  Eye,
  FileDown,
  FileText,
  Save,
  Brain,
  Calendar,
  ExternalLink,
  Loader2,
  LogOut,
  Compass,
  KeyRound,
  PanelRightOpen,
  ShieldCheck,
  SlidersHorizontal,
  ListChecks,
} from 'lucide-react';
import { unlockBrowserAudioGesture } from './utils/apiBase';
import { AvatarStage } from './components/AvatarStage';
import { LoginScreen } from './components/LoginScreen';
import { AdminDashboard } from './components/AdminDashboard';
import { QuizEngine } from './components/QuizEngine';
import { CodeLab } from './components/CodeLab';
import { ReviewsView } from './components/ReviewsView';
import { GuideView } from './components/GuideView';
import { CommandPalette } from './components/CommandPalette';
import { StudentOnboardingModal } from './components/StudentOnboardingModal';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { ClassSetupModal, type ClassSetupTab } from './components/ClassSetupModal';
import { LiveCameraPanel } from './components/LiveCameraPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  completeAdminRedirectSignIn,
  getFreshAdminFirebaseIdToken,
  signOutFirebaseAdmin,
} from './firebase';
import { HTML5_MODULES, MODULE_CATEGORIES, WEEKDAY_LABELS } from './data/modules';
import { MASTER_BRAIN_PRESETS, getMasterBrainPreset } from './data/brainPresets';
import { CLASS_PHASES, buildDefaultCurriculum } from './data/subjects';
import { exportLessonPdf } from './utils/exportLesson';
import { playCheckpointFeedbackSound } from './utils/soundEffects';
import type {
  AppView,
  AuthUser,
  BrainConfig,
  CharacterId,
  ChatMessage,
  ClassCurriculum,
  ClassPhase,
  ClassSubjectId,
  GlobalModelMeta,
  GroundSource,
  Html5Module,
  HumorLevel,
  IqAssessmentResult,
  LabVerifyResponse,
  LeaderboardEntry,
  LessonProgress,
  MasterBrainId,
  ModuleCategoryFilter,
  ModuleStatusFilter,
  MovementStyle,
  NotepadActionEvent,
  ProviderEntry,
  QuizAttempt,
  QuizQuestion,
  SavedFileEntry,
  StudentProfile,
  StudentPsychCue,
  StudentPsychInsight,
  StudentReview,
  TeachingDepth,
  ToastItem,
  TouchZone,
  TutorMode,
  VoiceState,
} from './types';

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  start: () => void;
  stop?: () => void;
  abort: () => void;
  onstart?: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [idx: number]: {
      isFinal: boolean;
      length?: number;
      [alt: number]: { transcript: string; confidence?: number };
    };
  };
}

const RECOGNITION_LANGS = [
  { code: 'bn-BD', label: 'বাংলা (bn-BD)' },
  { code: 'en-US', label: 'English (en-US)' },
  { code: 'hi-IN', label: 'हिन्दी (hi-IN)' },
  { code: 'ar-SA', label: 'العربية (ar-SA)' },
  { code: 'es-ES', label: 'Español (es-ES)' },
  { code: 'fr-FR', label: 'Français (fr-FR)' },
  { code: 'de-DE', label: 'Deutsch (de-DE)' },
  { code: 'ja-JP', label: '日本語 (ja-JP)' },
] as const;

const VIEW_META: Record<AppView, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview ড্যাশবোর্ড',
    subtitle: 'আপনার শেখার অগ্রগতি, সাপ্তাহিক অ্যাক্টিভিটি ও লাইভ মেট্রিক্স',
  },
  modules: {
    title: '১২টি HTML5 মডিউল (Zero to Pro)',
    subtitle: 'সার্চ করুন এবং যেকোনো লেভেল থেকে সরাসরি AI Classroom-এ শেখা শুরু করুন',
  },
  guide: {
    title: 'ব্যবহারবিধি ও রোডম্যাপ',
    subtitle: 'কোন বক্স কোথায়, প্রতিটি ফিচারের কাজ ও Level 0 থেকে Level 11 শেখার ধাপ',
  },
  classroom: {
    title: 'AI Classroom (3D Live)',
    subtitle: 'হ্যান্ডস-ফ্রি ভয়েস, 3D অবতার ও রিয়েল-টাইম বাংলা HTML5 মেন্টরশিপ',
  },
  lab: {
    title: 'Code & Preview Lab',
    subtitle: 'স্প্লিট-স্ক্রিন HTML5 এডিটর, টেমপ্লেট, Export MD/PDF ও লাইভ প্রিভিউ',
  },
  quiz: {
    title: 'Quiz & XP অ্যাসেসমেন্ট',
    subtitle: 'সাম্প্রতিক লেসনের ওপর ৩-প্রশ্নের কুইজ ও রিয়েল-টাইম XP লিডারবোর্ড',
  },
  reviews: {
    title: 'Reviews & Feedback',
    subtitle: 'শিক্ষার্থীদের ৫-স্টার রেটিং ও অভিজ্ঞতা শেয়ার করুন',
  },
};

function formatTimer(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatMinutesCompact(totalSec: number): string {
  const mins = Math.floor(Math.max(0, totalSec) / 60);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}ঘ ${m}মি.`;
  }
  return `${mins} মি.`;
}

function localTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function todayWeekdayIdx(): number {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

const STUDY_CACHE_PREFIX = 'cyber_study_stats_v2_';
const MODEL_LOCK_KEY = 'cyber_model_locked';

interface StudyStatsCache {
  studyDate: string;
  totalStudySeconds: number;
  todayStudySeconds: number;
  classroomSeconds: number;
  labSeconds: number;
  weeklyStudyMinutes: number[];
}

function loadCachedStudyStats(userId: string): StudyStatsCache {
  const today = localTodayKey();
  const empty: StudyStatsCache = {
    studyDate: today,
    totalStudySeconds: 0,
    todayStudySeconds: 0,
    classroomSeconds: 0,
    labSeconds: 0,
    weeklyStudyMinutes: [0, 0, 0, 0, 0, 0, 0],
  };
  try {
    const raw = window.localStorage.getItem(`${STUDY_CACHE_PREFIX}${userId}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<StudyStatsCache>;
    const sameDay = parsed.studyDate === today;
    return {
      studyDate: today,
      totalStudySeconds: typeof parsed.totalStudySeconds === 'number' ? parsed.totalStudySeconds : 0,
      todayStudySeconds: sameDay && typeof parsed.todayStudySeconds === 'number' ? parsed.todayStudySeconds : 0,
      classroomSeconds: typeof parsed.classroomSeconds === 'number' ? parsed.classroomSeconds : 0,
      labSeconds: typeof parsed.labSeconds === 'number' ? parsed.labSeconds : 0,
      weeklyStudyMinutes:
        Array.isArray(parsed.weeklyStudyMinutes) && parsed.weeklyStudyMinutes.length === 7
          ? parsed.weeklyStudyMinutes
          : [0, 0, 0, 0, 0, 0, 0],
    };
  } catch {
    return empty;
  }
}

function formatModeLabel(mode: TutorMode): string {
  if (mode === 'romantic') return 'Romantic';
  if (mode === 'strict') return 'Strict';
  return 'Polite (Vodro)';
}

function createInitialSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem('cyber_session_id');
    if (existing) return existing;
    const generated = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    window.sessionStorage.setItem('cyber_session_id', generated);
    return generated;
  } catch {
    return `sess-${Date.now()}`;
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const DEFAULT_BRAIN_CONFIG: BrainConfig = {
  characterId: 'cyber',
  masterPromptId: 'psychology_buddy',
  teachingDepth: 'balanced',
  humorLevel: 'medium',
  movementStyle: 'calm',
  tricka4ifTriggerEnabled: true,
  autoPsychAdapt: true,
  customInstruction: '',
};

const CHARACTER_PRESETS: Record<
  CharacterId,
  { label: string; role: string; voiceHint: string; accentClass: string }
> = {
  cyber: {
    label: 'CYBER AI (সাইবার এআই)',
    role: 'স্মার্ট ও স্নেহশীল টিউটর',
    voiceHint: 'উষ্ণ, ধৈর্যশীল ও গল্পের মতো সহজ',
    accentClass: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200',
  },
  riya: {
    label: 'Riya (রিয়া)',
    role: 'মিষ্টি ও প্রাণবন্ত বন্ধু',
    voiceHint: 'হাসিখুশি, চটপটে ও বন্ধুত্বপূর্ণ',
    accentClass: 'border-pink-500/50 bg-pink-500/15 text-pink-200',
  },
  zara: {
    label: 'Zara (জারা)',
    role: 'ডিসিপ্লিন্ড প্রো কোচ',
    voiceHint: 'স্পষ্ট, শৃঙ্খলাবদ্ধ ও প্রফেশনাল',
    accentClass: 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200',
  },
};

const STOP_COMMAND_RE =
  /^(?:স্টপ|থামো|থামুন|stop|pause|চুপ\s*করো|বন্ধ\s*করো)[\s.,!।?]*$/i;

const DEFAULT_NOTEPAD_HTML = `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>HTML 5 Live Notepad</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; padding: 20px; }
    h1 { color: #34d399; margin-bottom: 8px; }
    p { color: #cbd5e1; }
  </style>
</head>
<body>
  <h1>HTML হলো ওয়েবসাইটের কঙ্কাল বা মূল ভিত্তি</h1>
  <p>এখানে লাইভ HTML5 কোড লিখুন বা টিউটরকে প্র্যাকটিস কোড ও গ্রাফ বানাতে বলুন।</p>
</body>
</html>`;

const NOTEPAD_SANDBOX_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https: blob:; media-src data: https: blob:; font-src data: https:; connect-src 'none'; form-action 'none';" />`;

function wrapSandboxedPreviewHtml(rawHtml: string): string {
  const stripped = String(rawHtml || '').replace(
    /<meta[^>]*http-equiv\s*=\s*["']?Content-Security-Policy["']?[^>]*>/gi,
    ''
  );
  if (/<head[^>]*>/i.test(stripped)) {
    return stripped.replace(/<head[^>]*>/i, (m) => `${m}\n${NOTEPAD_SANDBOX_CSP}`);
  }
  return `${NOTEPAD_SANDBOX_CSP}\n${stripped}`;
}

function safeExternalHref(rawUrl: string): string | null {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

interface LiveStudySnapshot extends StudyStatsCache {
  sessionSeconds: number;
}

const TRICKA4IF_WAKE_RE =
  /^(?:হেই?\s*|hey\s+|hi\s+|hello\s+)?(?:trick\s*a4if|trick\s*arif|tricka4if|ট্রিক্সারিফ|ট্রিক\s*আরিফ|arif|আরিফ)(?:\b|[\s,!।?:-])(.*)$/i;

function normalizeSpokenBrandText(rawSpeechText: string, ttsLang?: string): { clean: string; resolvedLang: string } {
  const stripped = (rawSpeechText || '')
    .replace(/<action>[\s\S]*?<\/action>/gi, '')
    .replace(/<quiz>[\s\S]*?<\/quiz>/gi, '')
    .replace(/<profile_sync>[\s\S]*?<\/profile_sync>/gi, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/```[\s\S]*$/g, ' ')
    .replace(/<!DOCTYPE\s+html[\s\S]*$/gi, ' ')
    .replace(/<html[\s\S]*$/gi, ' ')
    .replace(/[`*#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const resolvedLang = ttsLang || (/[\u0980-\u09FF]/.test(stripped) ? 'bn-BD' : 'en-US');
  if (!stripped) return { clean: '', resolvedLang };
  const clean = resolvedLang.toLowerCase().startsWith('bn')
    ? stripped
        .replace(/\bTRICKS?\s*(?:A4IF|ARIF)\s*CYBER\s*TEAM\b/gi, 'ট্রিক আরিফ সাইবার টিম')
        .replace(/\bTRICKS?\s*CYBER\s*TEAM\b/gi, 'ট্রিক আরিফ সাইবার টিম')
        .replace(/\bTRICKS?\s*(?:A4IF|ARIF)\b/gi, 'ট্রিক আরিফ')
        .replace(/\bCYBER\s*TEAM\b/gi, 'সাইবার টিম')
        .replace(/\bA4IF\b/gi, 'আরিফ')
        .replace(/\bCYBER\s*AI\b/gi, 'সাইবার এআই')
        .replace(/\bHTML\s*5\b/gi, 'HTML ফাইভ')
    : stripped
        .replace(/\bTRICKS?\s*(?:A4IF|ARIF)\s*CYBER\s*TEAM\b/gi, 'TRICK Arif Cyber Team')
        .replace(/\bTRICKS?\s*CYBER\s*TEAM\b/gi, 'TRICK Arif Cyber Team')
        .replace(/\bTRICKS?\s*(?:A4IF|ARIF)\b/gi, 'TRICK Arif')
        .replace(/\bCYBER\s*TEAM\b/gi, 'CYBER Team')
        .replace(/\bA4IF\b/gi, 'Arif')
        .replace(/\bHTML\s*5\b/gi, 'HTML five');
  return { clean, resolvedLang };
}

function popReadySpeechSentences(
  fullRaw: string,
  cursor: number
): { sentences: string[]; nextCursor: number; hitHiddenOrCode: boolean } {
  if (cursor >= fullRaw.length) {
    return { sentences: [], nextCursor: cursor, hitHiddenOrCode: false };
  }
  let slice = fullRaw.slice(cursor);
  let hitHiddenOrCode = false;
  const stopIdx = slice.search(/```|<action|<quiz|<profile_sync|<!DOCTYPE\s+html|<html/i);
  if (stopIdx !== -1) {
    slice = slice.slice(0, stopIdx);
    hitHiddenOrCode = true;
  }

  const sentences: string[] = [];
  let consumed = 0;
  const boundaryRe = /[।!?\n]+|(?<!\d)\.(?!\d)(?=\s|$)/g;
  let match: RegExpExecArray | null;
  while ((match = boundaryRe.exec(slice)) !== null) {
    const endIdx = match.index + match[0].length;
    const candidate = slice.slice(consumed, endIdx).trim();
    if (candidate.length >= 42 || (candidate.length >= 20 && /[\n।!?]$/.test(candidate))) {
      sentences.push(candidate);
      consumed = endIdx;
    }
  }
  return {
    sentences,
    nextCursor: cursor + consumed,
    hitHiddenOrCode,
  };
}

function useStudySnapshot(
  statsRef: React.MutableRefObject<LiveStudySnapshot>,
  listenersRef: React.MutableRefObject<Set<() => void>>
): LiveStudySnapshot {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => (t + 1) % 1000000);
    const set = listenersRef.current;
    set.add(fn);
    return () => {
      set.delete(fn);
    };
  }, [listenersRef]);
  return statsRef.current;
}

const HeaderStudyTimerReadout: React.FC<{
  classStarted: boolean;
  statsRef: React.MutableRefObject<LiveStudySnapshot>;
  listenersRef: React.MutableRefObject<Set<() => void>>;
}> = ({ classStarted, statsRef, listenersRef }) => {
  const snap = useStudySnapshot(statsRef, listenersRef);
  return (
    <div
      title={
        classStarted
          ? `চলমান সেশন: ${formatTimer(snap.sessionSeconds)} · আজ: ${formatMinutesCompact(snap.todayStudySeconds)} · মোট: ${formatMinutesCompact(snap.totalStudySeconds)}`
          : 'ক্লাস শুরু হলে স্টাডি টাইমার চালু হবে'
      }
      className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0D1322] px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-300 shrink-0 whitespace-nowrap"
    >
      <Clock className={`h-3.5 w-3.5 shrink-0 ${classStarted ? 'text-emerald-400' : 'text-amber-400'}`} />
      <span className="font-semibold text-slate-100">
        {classStarted ? formatTimer(snap.sessionSeconds) : '00:00'}
      </span>
      {!classStarted && (
        <span className="hidden text-[10px] text-amber-300 sm:inline">· অপেক্ষমান</span>
      )}
      <span className="hidden text-slate-600 sm:inline">·</span>
      <span className="hidden text-cyan-300 sm:inline">
        আজ {formatMinutesCompact(snap.todayStudySeconds)}
      </span>
      <span className="hidden text-slate-600 xl:inline">·</span>
      <span className="hidden text-emerald-300 xl:inline">
        মোট {formatMinutesCompact(snap.totalStudySeconds)}
      </span>
    </div>
  );
};

const OverviewStudyDashboardCard: React.FC<{
  classStarted: boolean;
  effectiveModelLocked: boolean;
  statsRef: React.MutableRefObject<LiveStudySnapshot>;
  listenersRef: React.MutableRefObject<Set<() => void>>;
}> = ({ classStarted, effectiveModelLocked, statsRef, listenersRef }) => {
  const snap = useStudySnapshot(statsRef, listenersRef);
  const {
    sessionSeconds,
    todayStudySeconds,
    totalStudySeconds,
    classroomSeconds,
    labSeconds,
    weeklyStudyMinutes,
  } = snap;
  return (
    <div className="glass-panel rounded-2xl p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-100">
            ক্লাস সময় ও উপস্থিতি ড্যাশবোর্ড
          </h3>
          <p className="text-xs text-slate-400">
            চলমান সেশন, আজকের ক্লাস, মোট সময় ও স্টুডিও ব্রেকডাউন (রিফ্রেশেও সংরক্ষিত)
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#070B14] px-2.5 py-1 font-mono-tabular text-slate-300 whitespace-nowrap">
            {effectiveModelLocked ? (
              <Lock className="h-3 w-3 text-amber-400" />
            ) : (
              <Unlock className="h-3 w-3 text-emerald-400" />
            )}
            <span>3D মডেল: {effectiveModelLocked ? 'Locked' : 'Unlocked'}</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-white/[0.07] bg-[#070B14] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>চলমান সেশন</span>
            <Clock className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-emerald-300">
            {formatTimer(sessionSeconds)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {classStarted ? 'লাইভ কাউন্টার চালু' : 'ক্লাস শুরু হলে টাইমার চালু হবে'}
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#070B14] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>আজকের ক্লাস</span>
            <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-cyan-300">
            {formatMinutesCompact(todayStudySeconds)}
          </div>
          <div className="mt-1 font-mono-tabular text-[11px] text-slate-500">
            ({todayStudySeconds} সেকেন্ড আজ)
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#070B14] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>মোট ক্লাস সময়</span>
            <Flame className="h-3.5 w-3.5 text-amber-400" />
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-slate-100">
            {formatMinutesCompact(totalStudySeconds)}
          </div>
          <div className="mt-1 font-mono-tabular text-[11px] text-slate-500">
            মোট {totalStudySeconds} সেকেন্ড
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#070B14] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Classroom vs Lab</span>
            <Terminal className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-center justify-between font-mono-tabular text-xs font-semibold">
            <span className="text-emerald-300">
              Class: {formatMinutesCompact(classroomSeconds)}
            </span>
            <span className="text-cyan-300">
              Lab: {formatMinutesCompact(labSeconds)}
            </span>
          </div>
          <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{
                width: `${
                  classroomSeconds + labSeconds > 0
                    ? Math.round((classroomSeconds / (classroomSeconds + labSeconds)) * 100)
                    : 50
                }%`,
              }}
            />
            <div className="h-full flex-1 bg-cyan-400" />
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-white/[0.06] bg-[#070B14] p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-200">৭ দিনের ক্লাস মিনিটস</span>
          <span className="font-mono-tabular text-emerald-400">
            সপ্তাহ মোট {weeklyStudyMinutes.reduce((a, b) => a + b, 0)} মিনিট
          </span>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {WEEKDAY_LABELS.map((day, idx) => {
            const mins = weeklyStudyMinutes[idx] ?? 0;
            const maxStudyMin = Math.max(1, ...weeklyStudyMinutes);
            const pct = Math.max(10, Math.round((mins / maxStudyMin) * 100));
            return (
              <div key={`study-${day}`} className="flex flex-col items-center gap-1">
                <span className="font-mono-tabular text-[10.5px] text-slate-400">{mins}m</span>
                <div className="flex h-12 w-full items-end justify-center rounded-lg bg-white/[0.03] p-1">
                  <div
                    className="w-full max-w-[26px] rounded bg-gradient-to-t from-cyan-500/80 to-emerald-400/90 transition-all duration-300"
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="font-mono-tabular text-[10.5px] text-slate-500">{day}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface UserWorkspaceProps {
  authUser: AuthUser;
  authToken: string;
  onLogout: (notice?: string) => void;
  initialView?: AppView;
  onBackToAdmin?: () => void;
}

function UserWorkspace({
  authUser,
  authToken,
  onLogout,
  initialView = 'overview',
  onBackToAdmin,
}: UserWorkspaceProps) {
  const [activeView, setActiveView] = useState<AppView>(initialView);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [mode, setMode] = useState<TutorMode>('vodro');
  const [currentLevel, setCurrentLevel] = useState<number>(0);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [completedModules, setCompletedModules] = useState<number[]>([]);
  const [labMasteredModules, setLabMasteredModules] = useState<number[]>([]);
  const [xp, setXp] = useState<number>(0);
  const [streakDays, setStreakDays] = useState<number>(1);
  const [weeklyActivity, setWeeklyActivity] = useState<number[]>([0, 0, 0, 0, 0, 0, 1]);
  const [latestHtmlCode, setLatestHtmlCode] = useState('');
  const [savedFiles, setSavedFiles] = useState<SavedFileEntry[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [quizHistory, setQuizHistory] = useState<QuizAttempt[]>([]);
  const [reviews, setReviews] = useState<StudentReview[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  const studentId = authUser.id;
  const fallbackDisplayName =
    authUser.name?.trim() || authUser.email?.split('@')[0]?.trim() || 'শিক্ষার্থী';
  const [studentName, setStudentName] = useState<string>(fallbackDisplayName);
  const [sessionId] = useState<string>(() => createInitialSessionId());

  const [classStarted, setClassStarted] = useState<boolean>(false);
  const [startingClass, setStartingClass] = useState<boolean>(false);
  const [progressLoaded, setProgressLoaded] = useState<boolean>(false);

  const [paletteOpen, setPaletteOpen] = useState(false);

  const [moduleQuery, setModuleQuery] = useState('');
  const [moduleCategory, setModuleCategory] = useState<ModuleCategoryFilter>('all');
  const [moduleStatus, setModuleStatus] = useState<ModuleStatusFilter>('all');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [notifHistory, setNotifHistory] = useState<ToastItem[]>([]);
  const [notifPanelOpen, setNotifPanelOpen] = useState(false);
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  const [voiceLive, setVoiceLive] = useState(true);
  const [voiceLang, setVoiceLang] = useState('bn-BD');
  const [voiceSpeed, setVoiceSpeed] = useState<number>(1.0);
  const [voiceState, setVoiceState] = useState<VoiceState>('Listening');
  const [liveCaption, setLiveCaption] = useState<{
    speaker: 'you' | 'tutor' | 'listening';
    text: string;
  } | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [globalModelMeta, setGlobalModelMeta] = useState<GlobalModelMeta | null>(null);
  const [modelLocked, setModelLocked] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(MODEL_LOCK_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const effectiveModelLocked =
    modelLocked || Boolean(globalModelMeta?.hasModel && globalModelMeta?.locked);

  const initialStudyCache = useMemo(() => loadCachedStudyStats(authUser.id), [authUser.id]);
  const studyStatsRef = useRef<LiveStudySnapshot>({
    ...initialStudyCache,
    sessionSeconds: 0,
  });
  const studyTickListenersRef = useRef<Set<() => void>>(new Set());
  const notifyStudyListeners = useCallback(() => {
    studyTickListenersRef.current.forEach((fn) => fn());
  }, []);

  const [inputText, setInputText] = useState('');
  const [copiedChatId, setCopiedChatId] = useState<string | null>(null);
  const [inlineQuizAnswers, setInlineQuizAnswers] = useState<Record<string, number>>({});

  const [brainConfig, setBrainConfig] = useState<BrainConfig>(DEFAULT_BRAIN_CONFIG);
  const [brainModalOpen, setBrainModalOpen] = useState(false);
  const [brainDraft, setBrainDraft] = useState<BrainConfig>(DEFAULT_BRAIN_CONFIG);
  const [savingBrain, setSavingBrain] = useState(false);

  const [curriculum, setCurriculum] = useState<ClassCurriculum>(() =>
    buildDefaultCurriculum('html5')
  );
  const [psychInsight, setPsychInsight] = useState<StudentPsychInsight | null>(null);
  const [classSetupOpen, setClassSetupOpen] = useState(false);
  const [classSetupTab, setClassSetupTab] = useState<ClassSetupTab>('subjects');
  const [updatingCurriculum, setUpdatingCurriculum] = useState(false);
  const curriculumRef = useRef(curriculum);
  curriculumRef.current = curriculum;

  const [studentProviders, setStudentProviders] = useState<ProviderEntry[]>([]);
  const [studentApiModalOpen, setStudentApiModalOpen] = useState(false);

  const [isStopped, setIsStopped] = useState(false);
  const [chatHidden, setChatHidden] = useState(false);
  const [resettingLesson, setResettingLesson] = useState(false);
  const [classroomToolsOpen, setClassroomToolsOpen] = useState(false);
  const [brainMenuOpen, setBrainMenuOpen] = useState(false);
  const [voiceOptionsOpen, setVoiceOptionsOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const classroomToolsRef = useRef<HTMLDivElement | null>(null);
  const brainMenuRef = useRef<HTMLDivElement | null>(null);
  const voiceOptionsRef = useRef<HTMLDivElement | null>(null);
  const headerMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (classroomToolsRef.current && !classroomToolsRef.current.contains(target)) {
        setClassroomToolsOpen(false);
      }
      if (brainMenuRef.current && !brainMenuRef.current.contains(target)) {
        setBrainMenuOpen(false);
      }
      if (voiceOptionsRef.current && !voiceOptionsRef.current.contains(target)) {
        setVoiceOptionsOpen(false);
      }
      if (headerMenuRef.current && !headerMenuRef.current.contains(target)) {
        setHeaderMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setClassroomToolsOpen(false);
        setBrainMenuOpen(false);
        setVoiceOptionsOpen(false);
        setHeaderMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  // Optional student profile & adaptive IQ assessment (never forced on login)
  const [studentProfile, setStudentProfile] = useState<StudentProfile | undefined>(undefined);
  const [iqResult, setIqResult] = useState<IqAssessmentResult | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<'profile' | 'iq_offer' | 'iq_quiz' | 'result'>('iq_offer');

  // Privacy-first local live camera & mobile stage collapse
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraAutoAdapt, setCameraAutoAdapt] = useState(true);
  const [stageCompactMobile, setStageCompactMobile] = useState(false);
  const livePsychCueRef = useRef<StudentPsychCue | null>(null);
  const cameraActiveRef = useRef(cameraActive);
  const cameraAutoAdaptRef = useRef(cameraAutoAdapt);
  cameraActiveRef.current = cameraActive;
  cameraAutoAdaptRef.current = cameraAutoAdapt;

  const [notepadOpen, setNotepadOpen] = useState(false);
  const [notepadFilename, setNotepadFilename] = useState('lesson.html');
  const [notepadDraft, setNotepadDraft] = useState(DEFAULT_NOTEPAD_HTML);
  const [notepadTyping, setNotepadTyping] = useState(false);
  const [notepadViewMode, setNotepadViewMode] = useState<'editor' | 'split' | 'preview'>('split');
  const [savingNotepad, setSavingNotepad] = useState(false);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const audioBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const streamTtsAbortsRef = useRef<Set<AbortController>>(new Set());
  const chatAbortRef = useRef<AbortController | null>(null);
  const notepadTypingTimerRef = useRef<number | null>(null);
  const speakingStartedAtRef = useRef<number>(0);
  const speechEpochRef = useRef<number>(0);
  const classroomGreetedRef = useRef<boolean>(false);
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;
  const lastSpeechEndedAtRef = useRef<number>(0);
  const pendingStudyDeltaRef = useRef<{ total: number; view: AppView }>({
    total: 0,
    view: 'overview',
  });

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const recognitionActiveRef = useRef<boolean>(false);
  const recognitionRestartTimerRef = useRef<number | null>(null);
  const voiceHistoryRef = useRef<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const lastRecognizedRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const lastTutorSpokenRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const bargeStreamRef = useRef<MediaStream | null>(null);
  const bargeCtxRef = useRef<AudioContext | null>(null);
  const bargeTimerRef = useRef<number | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const voiceLiveRef = useRef(voiceLive);
  const voiceLangRef = useRef(voiceLang);
  const voiceSpeedRef = useRef(voiceSpeed);
  const isSpeakingRef = useRef(isSpeaking);
  const isSendingRef = useRef(isSending);
  const isStoppedRef = useRef(isStopped);
  const modeRef = useRef(mode);
  const brainConfigRef = useRef(brainConfig);
  const notepadOpenRef = useRef(notepadOpen);
  const activeViewRef = useRef(activeView);
  const studentIdRef = useRef(studentId);
  const studentNameRef = useRef(studentName);
  const sessionIdRef = useRef(sessionId);
  const authTokenRef = useRef(authToken);
  const onLogoutRef = useRef(onLogout);
  const classStartedRef = useRef(classStarted);

  voiceLiveRef.current = voiceLive;
  voiceLangRef.current = voiceLang;
  voiceSpeedRef.current = voiceSpeed;
  isSpeakingRef.current = isSpeaking;
  isSendingRef.current = isSending;
  isStoppedRef.current = isStopped;
  modeRef.current = mode;
  brainConfigRef.current = brainConfig;
  notepadOpenRef.current = notepadOpen;
  activeViewRef.current = activeView;
  studentIdRef.current = studentId;
  studentNameRef.current = studentName;
  sessionIdRef.current = sessionId;
  authTokenRef.current = authToken;
  onLogoutRef.current = onLogout;
  classStartedRef.current = classStarted;

  const getStudentHeaders = useCallback((): Record<string, string> => {
    const hdrs: Record<string, string> = {
      'X-Student-Id': studentIdRef.current,
      'X-Student-Name': encodeURIComponent(studentNameRef.current),
      'X-Session-Id': sessionIdRef.current,
    };
    if (authTokenRef.current && authTokenRef.current !== '__cookie__') {
      hdrs.Authorization = `Bearer ${authTokenRef.current}`;
    }
    return hdrs;
  }, []);

  const pushNotification = useCallback(
    (title: string, message: string, tone: 'success' | 'info' | 'error' = 'info') => {
      const item: ToastItem = {
        id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        tone,
        timestamp: new Date().toLocaleTimeString(),
      };
      setToasts((prev) => [item, ...prev].slice(0, 3));
      setNotifHistory((prev) => [item, ...prev].slice(0, 12));
      setUnreadNotifs((n) => n + 1);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 4200);
    },
    []
  );

  // Persistent Live Class Study Timer (ref-backed 1s ticks so UserWorkspace does NOT re-render every second)
  useEffect(() => {
    const saveStudyCacheLocal = () => {
      try {
        const snap = studyStatsRef.current;
        window.localStorage.setItem(
          `${STUDY_CACHE_PREFIX}${studentIdRef.current}`,
          JSON.stringify({
            studyDate: localTodayKey(),
            totalStudySeconds: snap.totalStudySeconds,
            todayStudySeconds: snap.todayStudySeconds,
            classroomSeconds: snap.classroomSeconds,
            labSeconds: snap.labSeconds,
            weeklyStudyMinutes: snap.weeklyStudyMinutes,
          })
        );
      } catch {
        // Ignore storage quota error
      }
    };

    const flushStudyDelta = (useKeepalive = false) => {
      saveStudyCacheLocal();
      const delta = pendingStudyDeltaRef.current.total;
      const view = pendingStudyDeltaRef.current.view;
      if (delta <= 0) return;
      pendingStudyDeltaRef.current.total = 0;
      const payload = JSON.stringify({
        deltaSeconds: delta,
        view,
        sessionId: sessionIdRef.current,
      });
      fetch('/api/progress/study-time', {
        method: 'POST',
        credentials: 'include',
        keepalive: useKeepalive,
        headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
        body: payload,
      })
        .then(async (r) => {
          const d = await r.json().catch(() => ({}));
          if (r.status === 401 || r.status === 403) {
            onLogoutRef.current(d?.detail || 'আপনার সেশন বা সাবস্ক্রিপশন সক্রিয় নেই।');
            return;
          }
          if (Array.isArray(d?.weeklyStudyMinutes) && d.weeklyStudyMinutes.length === 7) {
            studyStatsRef.current.weeklyStudyMinutes = d.weeklyStudyMinutes;
            notifyStudyListeners();
          }
        })
        .catch(() => {});
    };

    const timer = window.setInterval(() => {
      if (!classStartedRef.current || isStoppedRef.current) return;
      const curView = activeViewRef.current;
      const snap = studyStatsRef.current;
      const todayKey = localTodayKey();
      if (snap.studyDate !== todayKey) {
        snap.studyDate = todayKey;
        snap.todayStudySeconds = 0;
      }
      snap.sessionSeconds += 1;
      snap.totalStudySeconds += 1;
      snap.todayStudySeconds += 1;
      const idx = todayWeekdayIdx();
      const nextWeek =
        snap.weeklyStudyMinutes.length === 7 ? [...snap.weeklyStudyMinutes] : [0, 0, 0, 0, 0, 0, 0];
      nextWeek[idx] = Math.max(nextWeek[idx] || 0, Math.round(snap.todayStudySeconds / 60));
      snap.weeklyStudyMinutes = nextWeek;

      if (curView === 'classroom') {
        snap.classroomSeconds += 1;
      } else if (curView === 'lab') {
        snap.labSeconds += 1;
      }

      notifyStudyListeners();

      pendingStudyDeltaRef.current.total += 1;
      pendingStudyDeltaRef.current.view = curView;
      if (pendingStudyDeltaRef.current.total >= 15) {
        flushStudyDelta(false);
      }
    }, 1000);

    const handlePageHide = () => flushStudyDelta(true);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', handlePageHide);
      flushStudyDelta(true);
    };
  }, [getStudentHeaders, notifyStudyListeners]);

  // Global Ctrl+K / Cmd+K Quick Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const ensureAudioContext = useCallback(() => {
    if (!audioCtxRef.current && audioElRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      const source = ctx.createMediaElementSource(audioElRef.current);
      source.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      freqDataRef.current = new Uint8Array(analyser.frequencyBinCount);
    }
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
  }, []);

  const playSoftChime = useCallback(() => {
    try {
      ensureAudioContext();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } catch {
      // Ignore before user gesture
    }
  }, [ensureAudioContext]);

  const stopBargeMonitor = useCallback(() => {
    if (bargeTimerRef.current) {
      window.clearInterval(bargeTimerRef.current);
      bargeTimerRef.current = null;
    }
    if (bargeCtxRef.current) {
      bargeCtxRef.current.close().catch(() => {});
      bargeCtxRef.current = null;
    }
    if (bargeStreamRef.current) {
      bargeStreamRef.current.getTracks().forEach((t) => t.stop());
      bargeStreamRef.current = null;
    }
  }, []);

  const pauseRecognition = useCallback(() => {
    if (recognitionRestartTimerRef.current) {
      window.clearTimeout(recognitionRestartTimerRef.current);
      recognitionRestartTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    recognitionActiveRef.current = false;
    if (rec) {
      try {
        rec.onstart = null;
        rec.onresult = null;
        rec.onend = null;
        rec.onerror = null;
        rec.abort();
      } catch {
        // Ignore
      }
    }
  }, []);

  const stopNotepadTyping = useCallback(() => {
    if (notepadTypingTimerRef.current) {
      window.clearInterval(notepadTypingTimerRef.current);
      notepadTypingTimerRef.current = null;
    }
    setNotepadTyping(false);
  }, []);

  const animateNotepadTyping = useCallback(
    (filename: string, fullContent: string) => {
      stopNotepadTyping();
      setNotepadOpen(true);
      setNotepadFilename(filename || 'lesson.html');
      const target = fullContent || '';
      if (!target || isStoppedRef.current) {
        setNotepadDraft(target);
        return;
      }
      setNotepadTyping(true);
      setNotepadDraft('');
      let cursor = 0;
      const step = Math.max(4, Math.ceil(target.length / 55));
      notepadTypingTimerRef.current = window.setInterval(() => {
        if (isStoppedRef.current) {
          stopNotepadTyping();
          return;
        }
        cursor = Math.min(target.length, cursor + step);
        setNotepadDraft(target.slice(0, cursor));
        if (cursor >= target.length) {
          stopNotepadTyping();
          setLatestHtmlCode(target);
        }
      }, 30);
    },
    [stopNotepadTyping]
  );

  const stopSpeaking = useCallback(() => {
    speechEpochRef.current += 1;
    if (ttsAbortRef.current) {
      try {
        ttsAbortRef.current.abort('Stopped speaking');
      } catch {
        // Ignore abort error
      }
      ttsAbortRef.current = null;
    }
    if (streamTtsAbortsRef.current.size > 0) {
      streamTtsAbortsRef.current.forEach((ctrl) => {
        try {
          ctrl.abort('Stopped speaking');
        } catch {
          // Ignore abort error
        }
      });
      streamTtsAbortsRef.current.clear();
    }
    setIsSpeaking(false);
    isSpeakingRef.current = false;
    lastSpeechEndedAtRef.current = performance.now();

    if (audioBufferSourceRef.current) {
      try {
        audioBufferSourceRef.current.onended = null;
        audioBufferSourceRef.current.stop();
        audioBufferSourceRef.current.disconnect();
      } catch {
        // Ignore already stopped source
      }
      audioBufferSourceRef.current = null;
    }

    const el = audioElRef.current;
    if (el) {
      try {
        // Detach handlers BEFORE clearing src so Chromium does not trigger spurious onerror -> double voice fallback
        el.onended = null;
        el.onerror = null;
        el.pause();
        el.currentTime = 0;
        el.removeAttribute('src');
      } catch {
        // Ignore
      }
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    stopBargeMonitor();
    setVoiceState(isStoppedRef.current ? 'Stopped' : voiceLiveRef.current ? 'Listening' : 'Muted');
  }, [stopBargeMonitor]);

  const sendChatTurnRef = useRef<
    (
      msg: string,
      isTouch?: boolean,
      zone?: TouchZone,
      isProfileIntro?: boolean,
      isClassroomEntry?: boolean,
      channel?: 'voice' | 'text'
    ) => Promise<void>
  >(async () => {});

  const startRecognitionLoop = useCallback(() => {
    if (
      !voiceLiveRef.current ||
      isSpeakingRef.current ||
      isSendingRef.current ||
      isStoppedRef.current ||
      activeViewRef.current !== 'classroom'
    ) {
      return;
    }
    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .webkitSpeechRecognition;
    if (!SpeechRecCtor) return;

    const sinceSpeech = performance.now() - lastSpeechEndedAtRef.current;
    if (lastSpeechEndedAtRef.current > 0 && sinceSpeech < 950) {
      if (recognitionRestartTimerRef.current) {
        window.clearTimeout(recognitionRestartTimerRef.current);
      }
      recognitionRestartTimerRef.current = window.setTimeout(() => {
        recognitionRestartTimerRef.current = null;
        startRecognitionLoop();
      }, Math.ceil(950 - sinceSpeech));
      return;
    }

    if (recognitionActiveRef.current && recognitionRef.current) {
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onstart = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore stale instance cleanup
      }
      recognitionRef.current = null;
    }

    const rec = new SpeechRecCtor();
    rec.lang = voiceLangRef.current || 'bn-BD';
    // Fresh single-utterance cycle restarts automatically after every phrase and after every AI TTS turn
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      if (recognitionRef.current !== rec) return;
      recognitionActiveRef.current = true;
      if (!isSpeakingRef.current && !isSendingRef.current && !isStoppedRef.current) {
        setVoiceState('Listening');
      }
    };

    rec.onresult = (event) => {
      if (recognitionRef.current !== rec) return;
      let finalTranscript = '';
      let bestConfidence = 1;
      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (res.isFinal) {
          let chosenAlt = res[0];
          const altLen = typeof res.length === 'number' ? res.length : 1;
          for (let a = 1; a < altLen; a += 1) {
            const alt = res[a];
            if (alt && (alt.confidence ?? 0) > (chosenAlt?.confidence ?? 0)) {
              chosenAlt = alt;
            }
          }
          if (chosenAlt?.transcript) {
            finalTranscript += `${chosenAlt.transcript} `;
            if (typeof chosenAlt.confidence === 'number') {
              bestConfidence = Math.min(bestConfidence, chosenAlt.confidence);
            }
          }
        } else if (res[0]?.transcript) {
          interimTranscript += `${res[0].transcript} `;
        }
      }

      const interimClean = interimTranscript.trim();
      if (interimClean && !isSpeakingRef.current && !isSendingRef.current) {
        setLiveCaption({ speaker: 'listening', text: interimClean });
      }

      const clean = finalTranscript.trim();
      if (clean.length < 2) return;
      if (bestConfidence > 0 && bestConfidence < 0.22 && clean.length < 4) {
        return;
      }
      if (STOP_COMMAND_RE.test(clean)) {
        stopAllActivityRef.current();
        return;
      }
      const now = performance.now();
      if (
        !voiceLiveRef.current ||
        isStoppedRef.current ||
        isSpeakingRef.current ||
        isSendingRef.current ||
        now - lastSpeechEndedAtRef.current < 950
      ) {
        return;
      }
      const normalizedKey = clean.toLowerCase();
      const recentTutor = lastTutorSpokenRef.current;
      if (
        recentTutor.text &&
        now - recentTutor.at < 5000 &&
        (recentTutor.text.includes(normalizedKey) ||
          (normalizedKey.length >= 12 &&
            recentTutor.text.slice(0, 24).length >= 10 &&
            normalizedKey.includes(recentTutor.text.slice(0, 20))))
      ) {
        return;
      }
      if (
        lastRecognizedRef.current.text === normalizedKey &&
        now - lastRecognizedRef.current.at < 2400
      ) {
        return;
      }
      lastRecognizedRef.current = { text: normalizedKey, at: now };

      const wakeMatch = brainConfigRef.current.tricka4ifTriggerEnabled
        ? TRICKA4IF_WAKE_RE.exec(clean)
        : null;
      if (wakeMatch) {
        playSoftChime();
        const remainder = (wakeMatch[1] || '').trim();
        const msgToSend = remainder || 'হ্যাঁ বলো, শুনছি';
        void sendChatTurnRef.current(msgToSend, false, 'torso', false, false, 'voice');
        return;
      }
      void sendChatTurnRef.current(clean, false, 'torso', false, false, 'voice');
    };

    rec.onend = () => {
      if (recognitionRef.current === rec) {
        recognitionRef.current = null;
        recognitionActiveRef.current = false;
      }
      setLiveCaption((prev) => (prev?.speaker === 'listening' ? null : prev));
      if (
        voiceLiveRef.current &&
        !isSpeakingRef.current &&
        !isSendingRef.current &&
        !isStoppedRef.current &&
        activeViewRef.current === 'classroom'
      ) {
        if (recognitionRestartTimerRef.current) {
          window.clearTimeout(recognitionRestartTimerRef.current);
        }
        recognitionRestartTimerRef.current = window.setTimeout(() => {
          recognitionRestartTimerRef.current = null;
          startRecognitionLoop();
        }, 220);
      }
    };

    rec.onerror = (ev) => {
      if (recognitionRef.current === rec) {
        recognitionRef.current = null;
        recognitionActiveRef.current = false;
      }
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setVoiceLive(false);
        voiceLiveRef.current = false;
        if (!isStoppedRef.current) setVoiceState('Muted');
        return;
      }
      if (
        voiceLiveRef.current &&
        !isSpeakingRef.current &&
        !isSendingRef.current &&
        !isStoppedRef.current &&
        activeViewRef.current === 'classroom'
      ) {
        if (recognitionRestartTimerRef.current) {
          window.clearTimeout(recognitionRestartTimerRef.current);
        }
        recognitionRestartTimerRef.current = window.setTimeout(() => {
          recognitionRestartTimerRef.current = null;
          startRecognitionLoop();
        }, 450);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      recognitionActiveRef.current = true;
    } catch {
      recognitionRef.current = null;
      recognitionActiveRef.current = false;
      if (recognitionRestartTimerRef.current) {
        window.clearTimeout(recognitionRestartTimerRef.current);
      }
      recognitionRestartTimerRef.current = window.setTimeout(() => {
        recognitionRestartTimerRef.current = null;
        startRecognitionLoop();
      }, 420);
    }
  }, [playSoftChime]);

  useEffect(() => {
    const watchdog = window.setInterval(() => {
      if (
        activeViewRef.current === 'classroom' &&
        voiceLiveRef.current &&
        !isSpeakingRef.current &&
        !isSendingRef.current &&
        !isStoppedRef.current &&
        !recognitionActiveRef.current
      ) {
        startRecognitionLoop();
      }
    }, 2200);
    return () => window.clearInterval(watchdog);
  }, [startRecognitionLoop]);

  const stopAllActivity = useCallback(() => {
    isStoppedRef.current = true;
    setIsStopped(true);
    if (chatAbortRef.current) {
      try {
        chatAbortRef.current.abort('Stopped by user');
      } catch {
        // Ignore abort
      }
      chatAbortRef.current = null;
    }
    isSendingRef.current = false;
    setIsSending(false);
    stopNotepadTyping();
    stopSpeaking();
    pauseRecognition();
    setCameraActive(false);
    livePsychCueRef.current = null;
    setVoiceState('Stopped');
    pushNotification(
      'স্টপ মোড চালু হয়েছে',
      'ভয়েস, কথা বলা, ক্যামেরা ও লেখা তাৎক্ষণিক থামানো হয়েছে। পুনরায় শুরু করতে Resume চাপুন।',
      'info'
    );
  }, [pauseRecognition, pushNotification, stopNotepadTyping, stopSpeaking]);

  const stopAllActivityRef = useRef(stopAllActivity);
  stopAllActivityRef.current = stopAllActivity;

  const resumeLiveSession = useCallback(() => {
    isStoppedRef.current = false;
    setIsStopped(false);
    const nextState: VoiceState = voiceLiveRef.current ? 'Listening' : 'Muted';
    setVoiceState(nextState);
    if (voiceLiveRef.current) {
      startRecognitionLoop();
    }
    pushNotification('লাইভ ক্লাস পুনরায় চালু', 'টিউটর এখন আবার আপনার কথা শোনার জন্য প্রস্তুত।', 'success');
  }, [pushNotification, startRecognitionLoop]);

  // Keep hardware mic exclusive to SpeechRecognition so Windows/Android browsers never lock out auto-resume after TTS
  const startBargeMonitor = useCallback(() => {}, []);

  const speakWithBrowserFallback = useCallback(
    (text: string, targetLang = 'bn-BD', expectedEpoch?: number) => {
      if (isStoppedRef.current) return;
      if (typeof expectedEpoch === 'number' && expectedEpoch !== speechEpochRef.current) {
        return;
      }
      if (!('speechSynthesis' in window)) {
        stopSpeaking();
        startRecognitionLoop();
        return;
      }
      const myEpoch = expectedEpoch ?? speechEpochRef.current;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const langPrefix = targetLang.split('-')[0].toLowerCase();
      const preferred =
        voices.find(
          (v) =>
            v.lang.toLowerCase() === targetLang.toLowerCase() &&
            /nabanita|aria|swara|female|woman/i.test(v.name)
        ) ||
        voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith(langPrefix) &&
            /female|woman|nabanita|aria|zira|heera/i.test(v.name)
        ) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
        voices.find((v) => /female|zira|heera|aria/i.test(v.name));
      if (preferred) utter.voice = preferred;
      utter.lang = targetLang;
      utter.rate = voiceSpeedRef.current || 1.0;

      setIsSpeaking(true);
      isSpeakingRef.current = true;
      speakingStartedAtRef.current = performance.now();
      setVoiceState('Speaking');
      startBargeMonitor();

      const doneFallback = () => {
        if (myEpoch !== speechEpochRef.current) return;
        setIsSpeaking(false);
        isSpeakingRef.current = false;
        lastSpeechEndedAtRef.current = performance.now();
        stopBargeMonitor();
        setVoiceState(
          isStoppedRef.current ? 'Stopped' : voiceLiveRef.current ? 'Listening' : 'Muted'
        );
        window.setTimeout(() => startRecognitionLoop(), 680);
      };

      utter.onend = doneFallback;
      utter.onerror = doneFallback;
      window.speechSynthesis.speak(utter);
    },
    [startBargeMonitor, startRecognitionLoop, stopBargeMonitor, stopSpeaking]
  );

  const playBlobSegment = useCallback(
    async (blob: Blob, cleanText: string, resolvedLang: string, myEpoch: number): Promise<void> => {
      if (myEpoch !== speechEpochRef.current || isStoppedRef.current) return;
      ensureAudioContext();
      const url = URL.createObjectURL(blob);
      blobUrlRef.current = url;

      await new Promise<void>((resolve) => {
        let settled = false;
        const finishSegment = () => {
          if (settled) return;
          settled = true;
          audioBufferSourceRef.current = null;
          if (blobUrlRef.current === url) {
            URL.revokeObjectURL(url);
            blobUrlRef.current = null;
          }
          resolve();
        };

        const runBrowserFallbackSegment = () => {
          if (settled || myEpoch !== speechEpochRef.current || isStoppedRef.current) {
            finishSegment();
            return;
          }
          if (!('speechSynthesis' in window)) {
            finishSegment();
            return;
          }
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(cleanText);
          utter.lang = resolvedLang;
          utter.rate = voiceSpeedRef.current || 1.0;
          utter.onend = finishSegment;
          utter.onerror = finishSegment;
          window.speechSynthesis.speak(utter);
        };

        const el = audioElRef.current;
        if (!el) {
          runBrowserFallbackSegment();
          return;
        }
        el.playbackRate = voiceSpeedRef.current || 1.0;
        el.onended = finishSegment;
        el.onerror = () => {
          if (!el.getAttribute('src') || myEpoch !== speechEpochRef.current) {
            finishSegment();
            return;
          }
          runBrowserFallbackSegment();
        };
        el.src = url;

        el.play()
          .then(() => {
            if (myEpoch !== speechEpochRef.current) {
              el.onended = null;
              el.onerror = null;
              el.pause();
              el.removeAttribute('src');
              finishSegment();
              return;
            }
            speakingStartedAtRef.current = performance.now();
          })
          .catch(async () => {
            if (myEpoch !== speechEpochRef.current || settled) {
              finishSegment();
              return;
            }
            try {
              el.onended = null;
              el.onerror = null;
              el.pause();
              el.removeAttribute('src');
              const ctx = audioCtxRef.current;
              const analyser = analyserRef.current;
              if (!ctx || !analyser) throw new Error('WebAudio unavailable');
              if (ctx.state === 'suspended') await ctx.resume();
              const arrBuf = await blob.arrayBuffer();
              if (myEpoch !== speechEpochRef.current || settled) {
                finishSegment();
                return;
              }
              const decoded = await ctx.decodeAudioData(arrBuf);
              if (myEpoch !== speechEpochRef.current || settled) {
                finishSegment();
                return;
              }
              const srcNode = ctx.createBufferSource();
              srcNode.buffer = decoded;
              srcNode.playbackRate.value = voiceSpeedRef.current || 1.0;
              srcNode.connect(analyser);
              srcNode.onended = finishSegment;
              audioBufferSourceRef.current = srcNode;
              speakingStartedAtRef.current = performance.now();
              srcNode.start(0);
            } catch {
              runBrowserFallbackSegment();
            }
          });
      });
    },
    [ensureAudioContext]
  );

  const createStreamSpeechController = useCallback(() => {
    stopSpeaking();
    const myEpoch = speechEpochRef.current;
    const queue: Array<{
      clean: string;
      lang: string;
      blobPromise: Promise<Blob | null>;
    }> = [];
    let pumping = false;
    let streamCompleted = false;
    let spokenAny = false;

    const finalizeAllSpeech = () => {
      if (myEpoch !== speechEpochRef.current) return;
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      lastSpeechEndedAtRef.current = performance.now();
      stopBargeMonitor();
      setVoiceState(
        isStoppedRef.current ? 'Stopped' : voiceLiveRef.current ? 'Listening' : 'Muted'
      );
      window.setTimeout(() => {
        if (
          myEpoch === speechEpochRef.current &&
          !isSpeakingRef.current &&
          !isSendingRef.current &&
          !isStoppedRef.current
        ) {
          startRecognitionLoop();
        }
      }, 680);
    };

    const pump = async () => {
      if (pumping) return;
      pumping = true;
      try {
        while (queue.length > 0) {
          if (myEpoch !== speechEpochRef.current || isStoppedRef.current) return;
          const item = queue.shift()!;
          // Guard mic immediately before awaiting network TTS so there is zero gap after sendChatTurn finishes
          if (!isSpeakingRef.current) {
            pauseRecognition();
            setIsSpeaking(true);
            isSpeakingRef.current = true;
            speakingStartedAtRef.current = performance.now();
            setVoiceState('Speaking');
            startBargeMonitor();
          }
          const blob = await item.blobPromise;
          if (myEpoch !== speechEpochRef.current || isStoppedRef.current) return;
          spokenAny = true;
          if (blob) {
            await playBlobSegment(blob, item.clean, item.lang, myEpoch);
          } else if ('speechSynthesis' in window) {
            await new Promise<void>((resolve) => {
              if (myEpoch !== speechEpochRef.current || isStoppedRef.current) {
                resolve();
                return;
              }
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(item.clean);
              utter.lang = item.lang;
              utter.rate = voiceSpeedRef.current || 1.0;
              utter.onend = () => resolve();
              utter.onerror = () => resolve();
              window.speechSynthesis.speak(utter);
            });
          }
        }
      } finally {
        pumping = false;
        if (queue.length > 0 && myEpoch === speechEpochRef.current && !isStoppedRef.current) {
          void pump();
        } else if (streamCompleted && myEpoch === speechEpochRef.current) {
          finalizeAllSpeech();
        }
      }
    };

    const enqueue = (rawSegment: string, forcedLang?: string, forcedVoice?: string) => {
      if (myEpoch !== speechEpochRef.current || isStoppedRef.current) return;
      const { clean, resolvedLang } = normalizeSpokenBrandText(rawSegment, forcedLang);
      if (!clean) return;
      lastTutorSpokenRef.current = { text: clean.toLowerCase(), at: performance.now() };
      const voice = forcedVoice || (resolvedLang.startsWith('bn') ? 'bn-BD-NabanitaNeural' : 'en-US-AriaNeural');
      const ctrl = new AbortController();
      streamTtsAbortsRef.current.add(ctrl);

      const blobPromise = fetch('/api/tts', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
        body: JSON.stringify({ text: clean, lang: resolvedLang, voice }),
        signal: ctrl.signal,
      })
        .then(async (res) => {
          if (res.status === 401 || res.status === 403) {
            const errData = await res.json().catch(() => ({}));
            onLogoutRef.current(errData?.detail || 'আপনার সেশন বা সাবস্ক্রিপশন সক্রিয় নেই।');
            return null;
          }
          if (!res.ok) return null;
          return await res.blob();
        })
        .catch(() => null)
        .finally(() => {
          streamTtsAbortsRef.current.delete(ctrl);
        });

      queue.push({ clean, lang: resolvedLang, blobPromise });
      void pump();
    };

    const finishStream = (trailingOrFullSpeech?: string, forcedLang?: string, forcedVoice?: string) => {
      if (myEpoch !== speechEpochRef.current || isStoppedRef.current) return;
      streamCompleted = true;
      if (!spokenAny && queue.length === 0 && trailingOrFullSpeech?.trim()) {
        enqueue(trailingOrFullSpeech, forcedLang, forcedVoice);
        return;
      }
      if (!pumping && queue.length === 0) {
        finalizeAllSpeech();
      }
    };

    const abortStreamSpeech = () => {
      if (myEpoch === speechEpochRef.current) {
        stopSpeaking();
      }
    };

    return { myEpoch, enqueue, finishStream, abortStreamSpeech, hasQueuedAny: () => spokenAny || queue.length > 0 };
  }, [
    getStudentHeaders,
    pauseRecognition,
    playBlobSegment,
    startBargeMonitor,
    startRecognitionLoop,
    stopBargeMonitor,
    stopSpeaking,
  ]);

  const speakText = useCallback(
    async (rawSpeechText: string, ttsLang?: string, ttsVoice?: string) => {
      if (isStoppedRef.current) return;
      const { clean, resolvedLang } = normalizeSpokenBrandText(rawSpeechText, ttsLang);
      if (!clean) return;
      lastTutorSpokenRef.current = { text: clean.toLowerCase(), at: performance.now() };

      stopSpeaking();
      if (isStoppedRef.current) return;
      const myEpoch = speechEpochRef.current;
      const controller = new AbortController();
      ttsAbortRef.current = controller;

      let playbackSettled = false;
      let fallbackTriggered = false;

      pauseRecognition();
      setIsSpeaking(true);
      isSpeakingRef.current = true;
      speakingStartedAtRef.current = performance.now();
      setVoiceState('Speaking');
      startBargeMonitor();

      const finishSpeech = () => {
        if (playbackSettled || myEpoch !== speechEpochRef.current) return;
        playbackSettled = true;
        if (ttsAbortRef.current === controller) {
          ttsAbortRef.current = null;
        }
        setIsSpeaking(false);
        isSpeakingRef.current = false;
        lastSpeechEndedAtRef.current = performance.now();
        audioBufferSourceRef.current = null;
        if (blobUrlRef.current) {
          URL.revokeObjectURL(blobUrlRef.current);
          blobUrlRef.current = null;
        }
        stopBargeMonitor();
        setVoiceState(
          isStoppedRef.current ? 'Stopped' : voiceLiveRef.current ? 'Listening' : 'Muted'
        );
        window.setTimeout(() => {
          if (myEpoch === speechEpochRef.current && !isSpeakingRef.current && !isStoppedRef.current) {
            startRecognitionLoop();
          }
        }, 680);
      };

      const triggerBrowserFallback = () => {
        if (fallbackTriggered || playbackSettled || myEpoch !== speechEpochRef.current) return;
        fallbackTriggered = true;
        if (blobUrlRef.current) {
          URL.revokeObjectURL(blobUrlRef.current);
          blobUrlRef.current = null;
        }
        speakWithBrowserFallback(clean, resolvedLang, myEpoch);
      };

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
          body: JSON.stringify({ text: clean, lang: resolvedLang, voice: ttsVoice }),
          signal: controller.signal,
        });
        if (controller.signal.aborted || myEpoch !== speechEpochRef.current) return;
        if (res.status === 401 || res.status === 403) {
          const errData = await res.json().catch(() => ({}));
          onLogoutRef.current(errData?.detail || 'আপনার সেশন বা সাবস্ক্রিপশন সক্রিয় নেই।');
          return;
        }
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);

        const blob = await res.blob();
        if (controller.signal.aborted || myEpoch !== speechEpochRef.current || !isSpeakingRef.current) return;

        ensureAudioContext();
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;

        const el = audioElRef.current;
        if (!el) throw new Error('Audio element missing');
        el.playbackRate = voiceSpeedRef.current || 1.0;
        el.onended = finishSpeech;
        el.onerror = () => {
          if (!el.getAttribute('src') || playbackSettled || myEpoch !== speechEpochRef.current) return;
          triggerBrowserFallback();
        };
        el.src = url;

        try {
          await el.play();
          if (myEpoch !== speechEpochRef.current) {
            el.onended = null;
            el.onerror = null;
            el.pause();
            el.removeAttribute('src');
            return;
          }
          speakingStartedAtRef.current = performance.now();
        } catch {
          if (controller.signal.aborted || myEpoch !== speechEpochRef.current || playbackSettled) return;
          el.onended = null;
          el.onerror = null;
          el.pause();
          el.removeAttribute('src');
          const ctx = audioCtxRef.current;
          const analyser = analyserRef.current;
          if (!ctx || !analyser) throw new Error('WebAudio fallback unavailable');
          if (ctx.state === 'suspended') await ctx.resume();
          const arrBuf = await blob.arrayBuffer();
          if (controller.signal.aborted || myEpoch !== speechEpochRef.current || playbackSettled) return;
          const decoded = await ctx.decodeAudioData(arrBuf);
          if (controller.signal.aborted || myEpoch !== speechEpochRef.current || !isSpeakingRef.current || playbackSettled) return;
          const srcNode = ctx.createBufferSource();
          srcNode.buffer = decoded;
          srcNode.playbackRate.value = voiceSpeedRef.current || 1.0;
          srcNode.connect(analyser);
          srcNode.onended = finishSpeech;
          audioBufferSourceRef.current = srcNode;
          speakingStartedAtRef.current = performance.now();
          srcNode.start(0);
        }
      } catch {
        if (controller.signal.aborted || myEpoch !== speechEpochRef.current) return;
        triggerBrowserFallback();
      }
    },
    [
      ensureAudioContext,
      getStudentHeaders,
      pauseRecognition,
      speakWithBrowserFallback,
      startBargeMonitor,
      startRecognitionLoop,
      stopBargeMonitor,
      stopSpeaking,
    ]
  );

  const sendChatTurn = useCallback(
    async (
      messageText: string,
      isTouchReaction = false,
      zone: TouchZone = 'torso',
      isProfileIntro = false,
      isClassroomEntry = false,
      turnChannel: 'voice' | 'text' = 'text'
    ) => {
      if (isSendingRef.current) return;
      const trimmed = messageText.trim();
      if (!trimmed && !isProfileIntro && !isTouchReaction && !isClassroomEntry) return;

      const isVoiceTurn =
        !isTouchReaction && !isProfileIntro && !isClassroomEntry && turnChannel === 'voice';

      if (!isTouchReaction && !isProfileIntro && !isClassroomEntry && STOP_COMMAND_RE.test(trimmed)) {
        stopAllActivity();
        return;
      }

      if (isStoppedRef.current) {
        isStoppedRef.current = false;
        setIsStopped(false);
      }

      stopSpeaking();
      pauseRecognition();
      setIsSending(true);
      isSendingRef.current = true;
      setVoiceState('Thinking');

      if (isVoiceTurn) {
        setLiveCaption({ speaker: 'you', text: trimmed });
      } else if (!isTouchReaction && !isProfileIntro && !isClassroomEntry) {
        setMessages((prev) => [
          ...prev,
          { id: `u-${Date.now()}`, role: 'user', content: trimmed },
        ]);
      }

      const streamMsgId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      let bubbleInserted = false;
      const ensureStreamBubble = (initialContent = '') => {
        if (isVoiceTurn || isTouchReaction) return;
        if (bubbleInserted) return;
        bubbleInserted = true;
        setMessages((prev) => {
          const base = isClassroomEntry
            ? prev.filter((m) => m.id !== 'a-welcome-0' && m.id !== 'msg-level-0')
            : prev;
          return [...base, { id: streamMsgId, role: 'assistant', content: initialContent }];
        });
      };

      const controller = new AbortController();
      chatAbortRef.current = controller;
      const timeoutMs = isTouchReaction ? 15000 : 45000;
      let timeoutTimer = window.setTimeout(
        () => controller.abort(new Error('সার্ভার রেসপন্স সময়সীমা অতিক্রম করেছে')),
        timeoutMs
      );
      const resetStreamTimeout = () => {
        window.clearTimeout(timeoutTimer);
        timeoutTimer = window.setTimeout(
          () => controller.abort(new Error('সার্ভার রেসপন্স সময়সীমা অতিক্রম করেছে')),
          timeoutMs
        );
      };
      const speechCtrl = !isStoppedRef.current ? createStreamSpeechController() : null;

      const requestBodyPayload = {
        message: trimmed,
        mode: modeRef.current,
        isTouchReaction,
        isProfileIntro,
        isClassroomEntry,
        isVoiceTurn,
        voiceHistory: isVoiceTurn ? voiceHistoryRef.current.slice(-8) : undefined,
        zone,
        brainConfig: brainConfigRef.current,
        studentPsychCue:
          cameraActiveRef.current && cameraAutoAdaptRef.current
            ? livePsychCueRef.current
            : null,
      };

      const fetchNonStreamingFallback = async () => {
        const fbRes = await fetch('/api/chat', {
          method: 'POST',
          credentials: 'include',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
          body: JSON.stringify(requestBodyPayload),
        });
        const fbData = await fbRes.json().catch(() => ({}));
        if (fbRes.status === 401 || fbRes.status === 403) {
          onLogoutRef.current(fbData.detail || 'আপনার সেশন বা সাবস্ক্রিপশন সক্রিয় নেই।');
          return null;
        }
        if (!fbRes.ok) {
          throw new Error(fbData.detail || 'Request failed');
        }
        return fbData;
      };

      try {
        const res = await fetch('/api/chat/stream', {
          method: 'POST',
          credentials: 'include',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
          body: JSON.stringify(requestBodyPayload),
        });

        const ct = (res.headers.get('content-type') || '').toLowerCase();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let donePayload: any = null;
        let streamedRaw = '';
        let speechCursor = 0;
        let blockedSpeechTail = false;
        let streamedTtsCount = 0;
        const ttsSentenceLimit =
          isVoiceTurn || isClassroomEntry || isProfileIntro ? 2 : 3;

        if (!res.ok || ct.includes('application/json')) {
          const data = await res.json().catch(() => ({}));
          if (res.status === 401 || res.status === 403) {
            onLogoutRef.current(data.detail || 'আপনার সেশন বা সাবস্ক্রিপশন সক্রিয় নেই।');
            return;
          }
          if (!res.ok) {
            if (isClassroomEntry && data?.code === 'AI_NOT_CONFIGURED') {
              const fallbackIntro = messagesRef.current[0];
              if (fallbackIntro && !isStoppedRef.current) {
                void speakText(
                  fallbackIntro.speechText || fallbackIntro.content,
                  fallbackIntro.ttsLang,
                  fallbackIntro.ttsVoice
                );
              }
              pushNotification(
                'এআই API কানেক্ট প্রয়োজন',
                data.detail || 'উপরের "API কানেক্ট" বাটন থেকে নিজস্ব Gemini/AI API Key যুক্ত করলে লাইভ কথা বলা শুরু হবে।',
                'info'
              );
              return;
            }
            throw new Error(data.detail || 'Request failed');
          }
          donePayload = data;
        } else {
          if (!res.body) {
            donePayload = await fetchNonStreamingFallback();
          } else {
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let sseBuffer = '';
            let streamErrorMsg = '';

            const processSseFrame = (frameText: string) => {
              const lines = frameText.split(/\r?\n/);
              let eventName = 'message';
              const dataLines: string[] = [];
              for (const line of lines) {
                if (line.startsWith('event:')) eventName = line.slice(6).trim();
                else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
              }
              if (dataLines.length === 0) return;
              const payloadStr = dataLines.join('\n');
              let parsed: Record<string, unknown>;
              try {
                parsed = JSON.parse(payloadStr) as Record<string, unknown>;
              } catch {
                return;
              }

              if (eventName === 'token') {
                const delta = typeof parsed.delta === 'string' ? parsed.delta : '';
                if (!delta || isStoppedRef.current) return;
                streamedRaw += delta;
                const visibleStream = streamedRaw
                  .replace(/<action>[\s\S]*$/gi, '')
                  .replace(/<quiz>[\s\S]*$/gi, '')
                  .replace(/<profile_sync>[\s\S]*$/gi, '');
                if (isVoiceTurn || isTouchReaction) {
                  const cleanCaption = visibleStream.replace(/```[\s\S]*$/g, '').trim();
                  if (cleanCaption) {
                    setLiveCaption({ speaker: 'tutor', text: cleanCaption });
                  }
                } else {
                  ensureStreamBubble(visibleStream);
                  setMessages((prev) =>
                    prev.map((m) => (m.id === streamMsgId ? { ...m, content: visibleStream } : m))
                  );
                }

                if (
                  speechCtrl &&
                  !blockedSpeechTail &&
                  !isClassroomEntry &&
                  !isProfileIntro &&
                  streamedTtsCount < ttsSentenceLimit
                ) {
                  const { sentences, nextCursor, hitHiddenOrCode } = popReadySpeechSentences(
                    streamedRaw,
                    speechCursor
                  );
                  speechCursor = nextCursor;
                  for (const s of sentences) {
                    if (streamedTtsCount >= ttsSentenceLimit) {
                      blockedSpeechTail = true;
                      break;
                    }
                    const looksLike3dUpload =
                      /(?:আপলোড|upload|\.glb|\.gltf|\.vrm)/i.test(s) &&
                      /(?:3d|থ্রি[\s-]?ডি|মডেল|অবতার)/i.test(s);
                    if (looksLike3dUpload) continue;
                    speechCtrl.enqueue(s);
                    streamedTtsCount += 1;
                  }
                  if (hitHiddenOrCode) {
                    blockedSpeechTail = true;
                  }
                }
              } else if (eventName === 'done') {
                donePayload = parsed;
              } else if (eventName === 'error') {
                streamErrorMsg = typeof parsed.detail === 'string' ? parsed.detail : 'Stream error';
              }
            };

            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                resetStreamTimeout();
                sseBuffer += decoder.decode(value, { stream: true });
                const frames = sseBuffer.split(/\r?\n\r?\n/);
                sseBuffer = frames.pop() ?? '';
                for (const frame of frames) {
                  if (frame.trim()) processSseFrame(frame);
                }
              }
              if (sseBuffer.trim()) {
                processSseFrame(sseBuffer);
              }
            } catch (readErr) {
              if (!donePayload && !controller.signal.aborted && !isStoppedRef.current) {
                donePayload = await fetchNonStreamingFallback();
              } else {
                throw readErr;
              }
            }

            if (isStoppedRef.current) {
              speechCtrl?.abortStreamSpeech();
              return;
            }
            if (!donePayload && !streamErrorMsg && !controller.signal.aborted) {
              donePayload = await fetchNonStreamingFallback();
            }
            if (streamErrorMsg && !donePayload) {
              if (/aborted without reason|বিচ্ছিন্ন/i.test(streamErrorMsg) && !controller.signal.aborted) {
                donePayload = await fetchNonStreamingFallback();
              } else {
                throw new Error(streamErrorMsg);
              }
            }
          }
        }

        if (isStoppedRef.current) {
          speechCtrl?.abortStreamSpeech();
          return;
        }
        if (!donePayload) {
          throw new Error('অসম্পূর্ণ সার্ভার রেসপন্স');
        }

        const data = donePayload;
        const sources: GroundSource[] = Array.isArray(data.sources) ? data.sources : [];

        // Touch reaction: keep strictly ephemeral on the 3D stage and NEVER skip/alter class state or chat feed
        if (isTouchReaction || data.touchReactionOnly) {
          if (data.reply) {
            setLiveCaption({ speaker: 'tutor', text: data.reply });
          }
          if (!isStoppedRef.current && speechCtrl) {
            if (speechCtrl.hasQueuedAny()) {
              const tailRaw = streamedRaw.slice(speechCursor).replace(/<[^>]+>[\s\S]*$/g, '').trim();
              if (tailRaw && !blockedSpeechTail) {
                speechCtrl.enqueue(tailRaw, data.ttsLang, data.ttsVoice);
              }
              speechCtrl.finishStream(undefined, data.ttsLang, data.ttsVoice);
            } else {
              speechCtrl.finishStream(data.speechText || data.reply, data.ttsLang, data.ttsVoice);
            }
          }
          return;
        }

        if (isVoiceTurn) {
          voiceHistoryRef.current = [
            ...voiceHistoryRef.current,
            { role: 'user' as const, content: trimmed },
            { role: 'assistant' as const, content: String(data.reply || '').slice(0, 320) },
          ].slice(-8);
          setLiveCaption({
            speaker: 'tutor',
            text: String(data.reply || '').replace(/```[\s\S]*?```/g, '').trim(),
          });
          if (data.code || data.liveQuiz) {
            setMessages((prev) => [
              ...prev,
              {
                id: streamMsgId,
                role: 'assistant',
                content: data.reply,
                speechText: data.speechText,
                ttsLang: data.ttsLang,
                ttsVoice: data.ttsVoice,
                code: data.code,
                liveQuiz: data.liveQuiz || null,
                sources,
              },
            ]);
          }
        } else {
          if (data.reply) {
            setLiveCaption({
              speaker: 'tutor',
              text: String(data.reply || '').replace(/```[\s\S]*?```/g, '').trim().slice(0, 220),
            });
          }
          ensureStreamBubble(data.reply);
          setMessages((prev) => {
            const base = data.replacedIntro
              ? prev.filter((m) => m.id !== 'a-welcome-0' && m.id !== 'msg-level-0')
              : prev;
            return base.map((m) =>
              m.id === streamMsgId
                ? {
                    ...m,
                    content: data.reply,
                    speechText: data.speechText,
                    ttsLang: data.ttsLang,
                    ttsVoice: data.ttsVoice,
                    code: data.code,
                    liveQuiz: data.liveQuiz || null,
                    sources,
                  }
                : m
            );
          });
        }

        if (typeof data.classStarted === 'boolean') {
          setClassStarted(data.classStarted);
          classStartedRef.current = data.classStarted;
        }
        if (data.curriculum && typeof data.curriculum === 'object') {
          setCurriculum(data.curriculum as ClassCurriculum);
        }
        if (data.psychInsight !== undefined) {
          setPsychInsight((data.psychInsight as StudentPsychInsight | null) ?? null);
        }
        if (data.studentProfile && typeof data.studentProfile === 'object') {
          const updatedProf = data.studentProfile as StudentProfile;
          setStudentProfile(updatedProf);
          if (updatedProf.name) {
            setStudentName(updatedProf.name);
            studentNameRef.current = updatedProf.name;
          }
        }
        if (typeof data.currentStep === 'number') setCurrentStep(data.currentStep);
        if (typeof data.currentLevel === 'number') setCurrentLevel(data.currentLevel);
        if (Array.isArray(data.completedModules)) setCompletedModules(data.completedModules);
        if (typeof data.xp === 'number') setXp(data.xp);
        if (Array.isArray(data.weeklyActivity)) setWeeklyActivity(data.weeklyActivity);
        if (Array.isArray(data.savedFiles)) setSavedFiles(data.savedFiles);
        if (typeof data.latestHtmlCode === 'string' && data.latestHtmlCode) {
          setLatestHtmlCode(data.latestHtmlCode);
        }
        if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);

        const actions: NotepadActionEvent[] = Array.isArray(data.actions) ? data.actions : [];
        let notepadHandled = false;
        for (const act of actions) {
          if (act.type === 'close_notepad') {
            stopNotepadTyping();
            setNotepadOpen(false);
            notepadHandled = true;
          } else if (
            act.type === 'open_notepad' ||
            act.type === 'write_notepad' ||
            act.type === 'save_file'
          ) {
            const nextCode = act.content || data.code || data.latestHtmlCode || notepadDraft;
            animateNotepadTyping(act.filename || 'lesson.html', nextCode);
            notepadHandled = true;
          }
        }
        if (!notepadHandled && data.code && notepadOpenRef.current) {
          animateNotepadTyping(notepadFilename, data.code);
        }

        if (!isStoppedRef.current && speechCtrl) {
          if (speechCtrl.hasQueuedAny()) {
            const tailRaw = streamedRaw.slice(speechCursor);
            const cleanTail = tailRaw
              .replace(/<action>[\s\S]*$/gi, '')
              .replace(/<quiz>[\s\S]*$/gi, '')
              .replace(/<profile_sync>[\s\S]*$/gi, '')
              .replace(/```[\s\S]*$/g, '')
              .replace(/<!DOCTYPE\s+html[\s\S]*$/gi, '')
              .trim();
            if (cleanTail && !blockedSpeechTail && streamedTtsCount < ttsSentenceLimit) {
              const looksLike3dUpload =
                /(?:আপলোড|upload|\.glb|\.gltf|\.vrm)/i.test(cleanTail) &&
                /(?:3d|থ্রি[\s-]?ডি|মডেল|অবতার)/i.test(cleanTail);
              if (!looksLike3dUpload) {
                speechCtrl.enqueue(cleanTail, data.ttsLang, data.ttsVoice);
                streamedTtsCount += 1;
              }
            } else if (data.code && !blockedSpeechTail && streamedTtsCount < ttsSentenceLimit) {
              speechCtrl.enqueue('কোডটি Code & Preview Lab-এ আপডেট করে দিয়েছি, দেখে নাও।', data.ttsLang, data.ttsVoice);
            }
            speechCtrl.finishStream(undefined, data.ttsLang, data.ttsVoice);
          } else {
            speechCtrl.finishStream(data.speechText || data.reply, data.ttsLang, data.ttsVoice);
          }
        }
      } catch (err) {
        speechCtrl?.abortStreamSpeech();
        const isAbortErr =
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err instanceof Error && (err.name === 'AbortError' || /aborted without reason/i.test(err.message)));
        if (isStoppedRef.current || (isAbortErr && controller.signal.reason === 'Stopped by user')) {
          return;
        }
        if (bubbleInserted) {
          setMessages((prev) => prev.filter((m) => m.id !== streamMsgId || (m.content || '').trim().length > 0));
        }
        const rawMsg =
          err instanceof Error
            ? err.message
            : typeof controller.signal.reason === 'string'
              ? controller.signal.reason
              : 'Error';
        const msg =
          isAbortErr || /aborted without reason/i.test(rawMsg)
            ? 'লাইভ সংযোগটি বিচ্ছিন্ন হয়েছে — অনুগ্রহ করে আবার কথা বলো'
            : rawMsg;
        if (isVoiceTurn || isTouchReaction) {
          setLiveCaption({ speaker: 'tutor', text: msg });
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: `err-${Date.now()}`,
              role: 'assistant',
              content: `ত্রুটি হয়েছে: ${msg} — দয়া করে কিছুক্ষণ পর আবার চেষ্টা করো অথবা অ্যাডমিনের সাথে যোগাযোগ করো।`,
            },
          ]);
        }
        pushNotification('API সংযোগ ত্রুটি', msg, 'error');
        setVoiceState(
          isStoppedRef.current ? 'Stopped' : voiceLiveRef.current ? 'Listening' : 'Muted'
        );
      } finally {
        window.clearTimeout(timeoutTimer);
        if (chatAbortRef.current === controller) {
          chatAbortRef.current = null;
        }
        setIsSending(false);
        isSendingRef.current = false;
        if (!isSpeakingRef.current && !isStoppedRef.current && voiceLiveRef.current && activeViewRef.current === 'classroom') {
          window.setTimeout(() => startRecognitionLoop(), 520);
        }
      }
    },
    [
      animateNotepadTyping,
      createStreamSpeechController,
      getStudentHeaders,
      notepadDraft,
      notepadFilename,
      pauseRecognition,
      pushNotification,
      speakText,
      startRecognitionLoop,
      stopAllActivity,
      stopNotepadTyping,
      stopSpeaking,
    ]
  );

  const handleAvatarBodyTouch = useCallback(
    (zone: TouchZone) => {
      if (isSendingRef.current) return;
      void sendChatTurn('', true, zone);
    },
    [sendChatTurn]
  );

  sendChatTurnRef.current = sendChatTurn;

  const handleSaveBrainConfig = async (overrideDraft?: BrainConfig) => {
    const draftToSave = overrideDraft || brainDraft;
    setSavingBrain(true);
    try {
      const res = await fetch('/api/progress/brain', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
        body: JSON.stringify(draftToSave),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Brain settings update failed');
      const nextBrain = data.brainConfig || draftToSave;
      setBrainConfig(nextBrain);
      setBrainDraft(nextBrain);
      setBrainModalOpen(false);
      setBrainMenuOpen(false);
      pushNotification(
        'টিউটর ব্রেন আপডেট হয়েছে',
        `${getMasterBrainPreset(nextBrain.masterPromptId).shortLabel} · ${CHARACTER_PRESETS[nextBrain.characterId as CharacterId]?.label || 'CYBER AI'} এখন সক্রিয়।`,
        'success'
      );
    } catch (err) {
      pushNotification(
        'ত্রুটি',
        err instanceof Error ? err.message : 'সেটিংস সেভ করা যায়নি',
        'error'
      );
    } finally {
      setSavingBrain(false);
    }
  };

  const handleOpenSavedLessonFile = async (filename: string) => {
    try {
      const res = await fetch(`/api/lessons/file/${encodeURIComponent(filename)}`, {
        credentials: 'include',
        headers: { ...getStudentHeaders() },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'ফাইল খোলা যায়নি');
      stopNotepadTyping();
      setNotepadFilename(data.filename || filename);
      setNotepadDraft(data.content || '');
      setNotepadOpen(true);
    } catch (err) {
      pushNotification('নোটপ্যাড ত্রুটি', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleSaveNotepadFile = async () => {
    setSavingNotepad(true);
    try {
      const res = await fetch('/api/lessons/file', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
        body: JSON.stringify({
          filename: notepadFilename || 'lesson.html',
          content: notepadDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'সেভ করা যায়নি');
      if (data.filename) setNotepadFilename(data.filename);
      if (Array.isArray(data.savedFiles)) setSavedFiles(data.savedFiles);
      setLatestHtmlCode(data.content || notepadDraft);
      pushNotification('নোটপ্যাড ফাইল সেভ হয়েছে', `${data.filename} সংরক্ষিত হয়েছে।`, 'success');
    } catch (err) {
      pushNotification('সেভ ত্রুটি', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSavingNotepad(false);
    }
  };

  const handleInlineQuizSelect = useCallback(
    async (msgId: string, optionIdx: number, quiz: QuizQuestion) => {
      if (typeof inlineQuizAnswers[msgId] === 'number') return;
      setInlineQuizAnswers((prev) => ({ ...prev, [msgId]: optionIdx }));
      const isCorrect = optionIdx === quiz.correctIndex;
      playCheckpointFeedbackSound(isCorrect);
      const rightOption = quiz.options[quiz.correctIndex] || '';
      const spokenFeedback = isCorrect
        ? `একদম ঠিক উত্তর দিয়েছো! ${quiz.explanation || ''}`
        : `একটু কারেকশন করি—সঠিক উত্তর হলো ${rightOption}। ${quiz.explanation || ''}`;

      void speakText(spokenFeedback, 'bn-BD', 'bn-BD-NabanitaNeural');

      try {
        const res = await fetch('/api/quiz/inline-answer', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
          body: JSON.stringify({ quizId: quiz.id, selectedIndex: optionIdx }),
        });
        const data = await res.json();
        if (res.ok) {
          if (typeof data.xp === 'number') setXp(data.xp);
          if (Array.isArray(data.weeklyActivity)) setWeeklyActivity(data.weeklyActivity);
          if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);
          pushNotification(
            isCorrect ? 'সঠিক উত্তর!' : 'কারেকশন সম্পন্ন',
            isCorrect && curriculum.classPhase === 'mastery'
              ? `+${data.xpDelta || 15} XP যুক্ত হয়েছে! এখন "টপিক Complete" চাপলেই পরের টপিকে যেতে পারবে।`
              : `+${data.xpDelta || (isCorrect ? 15 : 5)} XP যুক্ত হয়েছে।`,
            isCorrect ? 'success' : 'info'
          );
        }
      } catch {
        // Ignore transient network error
      }
    },
    [getStudentHeaders, inlineQuizAnswers, pushNotification, speakText]
  );

  useEffect(() => {
    let mounted = true;
    const headers = getStudentHeaders();

    Promise.all([
      fetch('/api/progress', { credentials: 'include', headers }).then(async (r) => {
        const d = await r.json();
        if (r.status === 401 || r.status === 403) {
          throw new Error(d?.detail || '__AUTH_REVOKED__');
        }
        if (!r.ok) throw new Error(d?.detail || 'Progress fetch failed');
        return d as LessonProgress;
      }),
      fetch('/api/leaderboard', { credentials: 'include', headers }).then(async (r) => {
        const d = await r.json().catch(() => ({}));
        return (r.ok ? d : { entries: [] }) as { entries?: LeaderboardEntry[] };
      }),
      fetch('/api/student/providers', { credentials: 'include', headers })
        .then(async (r) => {
          const d = await r.json().catch(() => ({}));
          return (r.ok ? d : { providers: [] }) as { providers?: ProviderEntry[] };
        })
        .catch(() => ({ providers: [] as ProviderEntry[] })),
    ])
      .then(([prog, lb, provRes]) => {
        if (!mounted) return;
        setStudentProviders(Array.isArray(provRes?.providers) ? provRes.providers : []);

        setMode(prog.mode || 'vodro');
        if (prog.brainConfig) {
          const rawBrain = prog.brainConfig as BrainConfig & { tnaTriggerEnabled?: boolean };
          const normalizedBrain: BrainConfig = {
            ...DEFAULT_BRAIN_CONFIG,
            ...rawBrain,
            autoPsychAdapt: rawBrain.autoPsychAdapt ?? true,
            tricka4ifTriggerEnabled:
              rawBrain.tricka4ifTriggerEnabled ?? rawBrain.tnaTriggerEnabled ?? true,
          };
          setBrainConfig(normalizedBrain);
          setBrainDraft(normalizedBrain);
        }
        if (prog.curriculum && typeof prog.curriculum === 'object') {
          setCurriculum(prog.curriculum);
        }
        setPsychInsight(prog.psychInsight ?? null);
        setCurrentStep(prog.currentStep ?? 0);
        setCurrentLevel(typeof prog.currentLevel === 'number' ? prog.currentLevel : 0);
        setCompletedModules(Array.isArray(prog.completedModules) ? prog.completedModules : []);
        setLabMasteredModules(Array.isArray(prog.labMasteredModules) ? prog.labMasteredModules : []);
        setXp(typeof prog.xp === 'number' ? prog.xp : 0);
        setStreakDays(typeof prog.streakDays === 'number' ? prog.streakDays : 1);
        if (Array.isArray(prog.weeklyActivity) && prog.weeklyActivity.length === 7) {
          setWeeklyActivity(prog.weeklyActivity);
        }
        setLatestHtmlCode(prog.latestHtmlCode || '');
        if (prog.latestHtmlCode) setNotepadDraft(prog.latestHtmlCode);
        setSavedFiles(prog.savedFiles || []);
        setMessages(prog.messages || []);
        setQuizHistory(prog.quizHistory || []);
        setReviews(Array.isArray(prog.reviews) ? prog.reviews : []);
        const started = Boolean(prog.classStarted);
        setClassStarted(started);
        classStartedRef.current = started;

        if (prog.studentProfile) {
          setStudentProfile(prog.studentProfile);
          if (prog.studentProfile.name) {
            setStudentName(prog.studentProfile.name);
            studentNameRef.current = prog.studentProfile.name;
          }
        }
        setIqResult(prog.iqResult ?? null);

        // Sync persistent Model Lock (survives refresh via localStorage + backend)
        let localLock = false;
        try {
          localLock = window.localStorage.getItem(MODEL_LOCK_KEY) === 'true';
        } catch {
          // Ignore
        }
        const resolvedLock = localLock || Boolean(prog.modelLocked);
        setModelLocked(resolvedLock);
        try {
          window.localStorage.setItem(MODEL_LOCK_KEY, String(resolvedLock));
        } catch {
          // Ignore
        }
        if (resolvedLock && !prog.modelLocked) {
          fetch('/api/progress/model-lock', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
            body: JSON.stringify({ locked: true }),
          }).catch(() => {});
        }

        // Reconcile persistent Class Study Time (never lose accumulated seconds across refreshes)
        const todayKey = localTodayKey();
        const serverTotal = typeof prog.totalStudySeconds === 'number' ? prog.totalStudySeconds : 0;
        const serverToday =
          prog.studyDate === todayKey && typeof prog.todayStudySeconds === 'number'
            ? prog.todayStudySeconds
            : 0;
        const serverClassroom =
          typeof prog.classroomSeconds === 'number' ? prog.classroomSeconds : 0;
        const serverLab = typeof prog.labSeconds === 'number' ? prog.labSeconds : 0;

        const curSnap = studyStatsRef.current;
        curSnap.totalStudySeconds = Math.max(curSnap.totalStudySeconds, serverTotal);
        curSnap.todayStudySeconds = Math.max(curSnap.todayStudySeconds, serverToday);
        curSnap.classroomSeconds = Math.max(curSnap.classroomSeconds, serverClassroom);
        curSnap.labSeconds = Math.max(curSnap.labSeconds, serverLab);
        if (Array.isArray(prog.weeklyStudyMinutes) && prog.weeklyStudyMinutes.length === 7) {
          curSnap.weeklyStudyMinutes = curSnap.weeklyStudyMinutes.map((v, i) =>
            Math.max(v, prog.weeklyStudyMinutes?.[i] ?? 0)
          );
        }
        notifyStudyListeners();

        if (Array.isArray(lb?.entries)) {
          setLeaderboard(lb.entries);
        }

        fetch('/api/leaderboard/sync', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
          body: JSON.stringify({
            name: studentNameRef.current,
            sessionId: sessionIdRef.current,
          }),
        })
          .then((r) => r.json())
          .then((syncData) => {
            if (mounted && Array.isArray(syncData.entries)) {
              setLeaderboard(syncData.entries);
            }
          })
          .catch(() => {});

        setProgressLoaded(true);
      })
      .catch((err) => {
        if (!mounted) return;
        const msg = err instanceof Error ? err.message : '';
        if (msg && msg !== 'Progress fetch failed') {
          onLogoutRef.current(msg === '__AUTH_REVOKED__' ? 'আপনার সেশন বা সাবস্ক্রিপশন সক্রিয় নেই।' : msg);
        }
      });

    // Clean authenticated leaderboard refresh (avoids SSE timeout on Vercel serverless & sends Bearer headers)
    const leaderboardTimer = window.setInterval(() => {
      if (!mounted || document.visibilityState !== 'visible') return;
      fetch('/api/leaderboard', { credentials: 'include', headers: getStudentHeaders() })
        .then((r) => (r.ok ? r.json() : null))
        .then((lbData) => {
          if (mounted && Array.isArray(lbData?.entries)) {
            setLeaderboard(lbData.entries);
          }
        })
        .catch(() => {});
    }, 15000);

    return () => {
      mounted = false;
      window.clearInterval(leaderboardTimer);
      stopSpeaking();
      pauseRecognition();
    };
  }, [
    getStudentHeaders,
    notifyStudyListeners,
    pauseRecognition,
    stopSpeaking,
  ]);

  // Strict Classroom-Only Voice Gate: Stay silent outside Classroom; begin voice-over intro & psychology check ONLY upon entering AI Classroom
  useEffect(() => {
    if (!progressLoaded) return;
    if (activeView !== 'classroom') {
      pauseRecognition();
      stopSpeaking();
      return;
    }
    if (isStoppedRef.current) return;

    if (voiceLiveRef.current) {
      startRecognitionLoop();
    }

    if (!classroomGreetedRef.current) {
      classroomGreetedRef.current = true;
      const curMsgs = messagesRef.current;
      const isFreshPreClass =
        !classStartedRef.current &&
        (curMsgs.length === 0 ||
          (curMsgs.length === 1 &&
            (curMsgs[0]?.id === 'a-welcome-0' || curMsgs[0]?.id === 'msg-level-0')));
      if (isFreshPreClass) {
        void sendChatTurnRef.current('', false, 'torso', false, true);
      }
    }
  }, [activeView, pauseRecognition, progressLoaded, startRecognitionLoop, stopSpeaking]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleUpdateStudentName = async (nextName: string) => {
    const clean = nextName.trim();
    if (!clean) return;
    setStudentName(clean);
    studentNameRef.current = clean;
    try {
      const res = await fetch('/api/leaderboard/sync', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getStudentHeaders(),
          'X-Student-Name': encodeURIComponent(clean),
        },
        body: JSON.stringify({
          name: clean,
          sessionId: sessionIdRef.current,
        }),
      });
      const data = await res.json();
      if (res.status === 401 || res.status === 403) {
        onLogoutRef.current(data?.detail || 'আপনার সেশন বা সাবস্ক্রিপশন সক্রিয় নেই।');
        return;
      }
      if (Array.isArray(data.entries)) setLeaderboard(data.entries);
      pushNotification('Student Name Updated', `Ranked as "${clean}" on the live leaderboard.`, 'success');
    } catch {
      // Ignore transient error
    }
  };

  const handleModeChange = async (nextMode: TutorMode) => {
    setMode(nextMode);
    await fetch('/api/progress/mode', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
      body: JSON.stringify({ mode: nextMode }),
    }).catch(() => {});
    pushNotification('টিউটর মুড পরিবর্তিত হয়েছে', `সক্রিয় মুড: ${formatModeLabel(nextMode)}`, 'info');
  };

  const handleToggleModelLock = async () => {
    if (globalModelMeta?.hasModel && globalModelMeta?.locked) {
      pushNotification(
        'অ্যাডমিন লক সক্রিয়',
        'অ্যাডমিন প্যানেল থেকে এই 3D মডেলটি লক করা আছে।',
        'info'
      );
      return;
    }
    const nextLocked = !modelLocked;
    setModelLocked(nextLocked);
    try {
      window.localStorage.setItem(MODEL_LOCK_KEY, String(nextLocked));
    } catch {
      // Ignore storage error
    }
    await fetch('/api/progress/model-lock', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
      body: JSON.stringify({ locked: nextLocked }),
    }).catch(() => {});
    pushNotification(
      nextLocked ? 'মডেল লক করা হয়েছে' : 'মডেল আনলক করা হয়েছে',
      nextLocked
        ? 'পেজ রিফ্রেশ করলেও ক্যামেরা অ্যাঙ্গেল লক থাকবে।'
        : 'এখন আপনি ক্যামেরা ঘুরাতে ও রিসেট করতে পারবেন।',
      'info'
    );
  };

  const navigateToView = useCallback(
    (nextView: AppView) => {
      if (nextView === 'classroom') {
        ensureAudioContext();
        unlockBrowserAudioGesture();
      }
      setActiveView(nextView);
      setMobileMenuOpen(false);
    },
    [ensureAudioContext]
  );

  const handleStartClassNow = async () => {
    if (startingClass) return;
    ensureAudioContext();
    unlockBrowserAudioGesture();
    setStartingClass(true);
    try {
      const res = await fetch('/api/progress/class-start', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'ক্লাস শুরু করা যায়নি');
      }
      setClassStarted(true);
      classStartedRef.current = true;
      if (data.curriculum && typeof data.curriculum === 'object') {
        setCurriculum(data.curriculum as ClassCurriculum);
      }
      if (data.psychInsight !== undefined) {
        setPsychInsight((data.psychInsight as StudentPsychInsight | null) ?? null);
      }
      if (Array.isArray(data.messages)) {
        setMessages(data.messages);
      } else if (data.starterMessage) {
        setMessages((prev) => [...prev, data.starterMessage]);
      }
      pushNotification('ক্লাস শুরু হয়েছে', 'স্টাডি টাইমার এখন চালু হয়েছে — প্রথম ছোট পয়েন্ট দেখো।', 'success');
      if (data.starterMessage && !isStoppedRef.current) {
        void speakText(
          data.starterMessage.speechText || data.starterMessage.content,
          data.starterMessage.ttsLang,
          data.starterMessage.ttsVoice
        );
      }
    } catch (err) {
      pushNotification(
        'ক্লাস শুরু করা যায়নি',
        err instanceof Error ? err.message : 'সার্ভারে সমস্যা হয়েছে',
        'error'
      );
    } finally {
      setStartingClass(false);
    }
  };

  const handleStartModule = async (mod: Html5Module) => {
    ensureAudioContext();
    unlockBrowserAudioGesture();
    setCurrentLevel(mod.level);
    setActiveView('classroom');
    setMobileMenuOpen(false);
    await fetch('/api/progress/level', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
      body: JSON.stringify({ level: mod.level }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.curriculum && typeof data.curriculum === 'object') {
          setCurriculum(data.curriculum as ClassCurriculum);
        }
        if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);
      })
      .catch(() => {});
    if (classStartedRef.current) {
      pushNotification(`${mod.code} · ${mod.title}`, `${mod.badge} লেসন ক্লাসরুমে চালু হয়েছে।`, 'info');
      if (!isSendingRef.current) {
        sendChatTurn(mod.prompt, false);
      }
    } else {
      pushNotification(
        `${mod.code} নির্বাচিত`,
        `ক্লাসরুমে "ক্লাস শুরু করুন" চাপলে ${mod.badge} শুরু হবে।`,
        'info'
      );
    }
  };

  const handleExportNotesAndChatPdf = () => {
    const activeMod = HTML5_MODULES.find((m) => m.level === currentLevel) || HTML5_MODULES[0];
    const activeTopicObj = curriculum.topics[curriculum.activeTopicIndex];
    exportLessonPdf({
      mode,
      currentStep,
      currentLevel,
      moduleTitle: activeTopicObj?.title || activeMod.title,
      studentName,
      lessonNotes: notepadDraft,
      lessonNotesFilename: notepadFilename,
      latestHtmlCode: latestHtmlCode || notepadDraft,
      messages,
      inlineQuizAnswers,
      quizHistory,
    });
    pushNotification(
      'PDF ডাউনলোড হয়েছে',
      'বর্তমান লেসন নোট ও সম্পূর্ণ চ্যাট ইতিহাস PDF হিসেবে সংরক্ষিত হয়েছে।',
      'success'
    );
  };

  const handleVoiceLangChange = (nextLang: string) => {
    setVoiceLang(nextLang);
    voiceLangRef.current = nextLang;
    if (recognitionRef.current) {
      pauseRecognition();
      recognitionRef.current.lang = nextLang;
      if (voiceLiveRef.current && !isSpeakingRef.current) {
        window.setTimeout(() => startRecognitionLoop(), 200);
      }
    }
  };

  const handleVoiceToggle = () => {
    if (isStoppedRef.current) {
      resumeLiveSession();
      setVoiceLive(true);
      voiceLiveRef.current = true;
      return;
    }
    const next = !voiceLive;
    setVoiceLive(next);
    voiceLiveRef.current = next;
    if (!next) {
      stopSpeaking();
      pauseRecognition();
      setVoiceState('Muted');
    } else {
      setVoiceState('Listening');
      startRecognitionLoop();
    }
  };

  const handleResetLesson = async (resetSubjectToDefault = false) => {
    if (resettingLesson) return;
    ensureAudioContext();
    unlockBrowserAudioGesture();
    setResettingLesson(true);
    isStoppedRef.current = false;
    setIsStopped(false);
    stopNotepadTyping();
    stopSpeaking();
    try {
      const res = await fetch('/api/progress/reset', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
        body: JSON.stringify({ scope: 'full', resetSubjectToDefault }),
      });
      const data = (await res.json()) as LessonProgress & {
        leaderboard?: LeaderboardEntry[];
        detail?: string;
      };
      if (!res.ok) {
        throw new Error(data.detail || 'ক্লাস রিসেট করা যায়নি');
      }
      setMode(data.mode || 'vodro');
      if (data.brainConfig) {
        setBrainConfig(data.brainConfig);
        setBrainDraft(data.brainConfig);
      }
      if (data.curriculum && typeof data.curriculum === 'object') {
        setCurriculum(data.curriculum);
      }
      setPsychInsight(data.psychInsight ?? null);
      setCurrentStep(data.currentStep ?? 0);
      setCurrentLevel(data.currentLevel ?? 0);
      setCompletedModules(data.completedModules || []);
      setLabMasteredModules(data.labMasteredModules || []);
      setXp(data.xp ?? 0);
      setStreakDays(data.streakDays ?? 1);
      if (Array.isArray(data.weeklyActivity)) setWeeklyActivity(data.weeklyActivity);
      setSavedFiles(data.savedFiles || []);
      setMessages(data.messages || []);
      setInlineQuizAnswers({});
      setQuizHistory(data.quizHistory || []);
      setReviews(data.reviews || []);
      setLatestHtmlCode(data.latestHtmlCode || '');
      setNotepadDraft(data.latestHtmlCode || DEFAULT_NOTEPAD_HTML);
      voiceHistoryRef.current = [];
      setLiveCaption(null);
      setClassStarted(false);
      classStartedRef.current = false;
      studyStatsRef.current.sessionSeconds = 0;
      notifyStudyListeners();
      if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);
      pushNotification('নতুন সেশন শুরু হয়েছে', 'ক্লাস ও টপিক প্রগ্রেস নতুনভাবে শুরু করা হলো।', 'info');
      if (activeViewRef.current === 'classroom') {
        classroomGreetedRef.current = true;
        void sendChatTurnRef.current('', false, 'torso', false, true);
      } else {
        classroomGreetedRef.current = false;
      }
    } catch (err) {
      pushNotification(
        'রিসেট ব্যর্থ হয়েছে',
        err instanceof Error ? err.message : 'দয়া করে আবার চেষ্টা করুন',
        'error'
      );
    } finally {
      setResettingLesson(false);
    }
  };

  const openClassSetup = (tab: ClassSetupTab = 'subjects') => {
    setClassSetupTab(tab);
    setClassSetupOpen(true);
  };

  const handleCurriculumAction = async (
    body: Record<string, unknown>,
    notice?: { title: string; message: string; tone?: 'success' | 'info' | 'error' }
  ) => {
    setUpdatingCurriculum(true);
    try {
      const res = await fetch('/api/progress/curriculum', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'ক্লাস কারিকুলাম আপডেট করা যায়নি');
      }
      if (data.curriculum && typeof data.curriculum === 'object') {
        setCurriculum(data.curriculum as ClassCurriculum);
      }
      if (typeof data.classStarted === 'boolean') {
        setClassStarted(data.classStarted);
        classStartedRef.current = data.classStarted;
      }
      if (typeof data.currentLevel === 'number') setCurrentLevel(data.currentLevel);
      if (typeof data.currentStep === 'number') setCurrentStep(data.currentStep);
      if (Array.isArray(data.completedModules)) setCompletedModules(data.completedModules);
      if (typeof data.xp === 'number') setXp(data.xp);
      if (Array.isArray(data.messages)) setMessages(data.messages);
      if (data.psychInsight !== undefined) {
        setPsychInsight((data.psychInsight as StudentPsychInsight | null) ?? null);
      }
      if (notice) {
        pushNotification(notice.title, notice.message, notice.tone || 'success');
      }
    } catch (err) {
      pushNotification(
        'আপডেট ব্যর্থ হয়েছে',
        err instanceof Error ? err.message : 'দয়া করে আবার চেষ্টা করুন',
        'error'
      );
    } finally {
      setUpdatingCurriculum(false);
    }
  };

  const handleSaveLabCode = async (nextCode: string) => {
    setLatestHtmlCode(nextCode);
    await fetch('/api/progress/code', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
      body: JSON.stringify({ code: nextCode }),
    }).catch(() => {});
  };

  const handleProactiveCameraNudge = useCallback(
    (reason: 'confused' | 'away') => {
      if (
        isStoppedRef.current ||
        isSpeakingRef.current ||
        isSendingRef.current ||
        activeViewRef.current !== 'classroom'
      ) {
        return;
      }
      const studentDisplay =
        studentProfile?.name || studentNameRef.current || '';
      const who = studentDisplay ? `${studentDisplay}, ` : '';
      const activeSubName = curriculumRef.current.subjectName || 'এই বিষয়';
      const text =
        reason === 'confused'
          ? `${who}মনে হচ্ছে এই অংশটা একটু জটিল লাগছে—চিন্তা কোরো না! বলো ${activeSubName}-এর কোন অংশটা আমি একদম সহজ উদাহরণ দিয়ে বুঝিয়ে দেব?`
          : `${who}তোমাকে ক্যামেরায় দেখা যাচ্ছে না—সব ঠিক আছে তো? ফিরে এলে আমাকে জানাও, আমরা আবার শুরু করব।`;

      setMessages((prev) => [
        ...prev,
        {
          id: `cam-nudge-${Date.now()}`,
          role: 'assistant',
          content: text,
          speechText: text,
          ttsLang: 'bn-BD',
          ttsVoice: 'bn-BD-NabanitaNeural',
          timestamp: new Date().toISOString(),
        },
      ]);
      pushNotification(
        reason === 'confused' ? 'টিউটর সহায়তা' : 'লাইভ চেক-ইন',
        text,
        'info'
      );
      if (voiceLiveRef.current) {
        void speakText(text, 'bn-BD', 'bn-BD-NabanitaNeural');
      }
    },
    [pushNotification, speakText, studentProfile]
  );

  const handlePracticeInLab = async (mod: Html5Module) => {
    setCurrentLevel(mod.level);
    await handleSaveLabCode(mod.starterCode);
    setActiveView('lab');
    setMobileMenuOpen(false);
    pushNotification(`${mod.code} · Lab Ready`, `${mod.title} স্টার্টার কোড Lab-এ লোড হয়েছে।`, 'info');
  };

  const handleOpenCodeInLab = async (code: string) => {
    await handleSaveLabCode(code);
    setActiveView('lab');
    setMobileMenuOpen(false);
    pushNotification('Code Lab আপডেট হয়েছে', 'ক্লাসরুমের HTML5 কোডটি Code & Preview Lab-এ খোলা হয়েছে।', 'success');
  };

  const handleCopyChatCode = async (msgId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedChatId(msgId);
      window.setTimeout(() => setCopiedChatId(null), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleToggleModuleComplete = async (mod: Html5Module) => {
    try {
      const res = await fetch('/api/progress/toggle-module', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
        body: JSON.stringify({ level: mod.level }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.completedModules)) {
        setCompletedModules(data.completedModules);
        if (data.curriculum && typeof data.curriculum === 'object') {
          setCurriculum(data.curriculum as ClassCurriculum);
        }
        if (typeof data.xp === 'number') setXp(data.xp);
        if (Array.isArray(data.weeklyActivity)) setWeeklyActivity(data.weeklyActivity);
        if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);
        const added = data.completedModules.includes(mod.level);
        pushNotification(
          added ? 'মডিউল সম্পন্ন চিহ্নিত হয়েছে' : 'স্ট্যাটাস আপডেট হয়েছে',
          added ? `${mod.title} সম্পন্ন হয়েছে (+${data.xpDelta || 25} XP)!` : `${mod.title} আবার প্র্যাকটিসের তালিকায় রাখা হলো।`,
          added ? 'success' : 'info'
        );
      }
    } catch {
      // Ignore transient toggle error
    }
  };

  const handleStepTopicDelta = (delta: -1 | 1) => {
    const total = curriculum.topics.length;
    if (total === 0) return;
    const nextIdx = Math.min(total - 1, Math.max(0, curriculum.activeTopicIndex + delta));
    if (nextIdx === curriculum.activeTopicIndex) return;
    const nextTopic = curriculum.topics[nextIdx];
    void handleCurriculumAction(
      { action: 'select_topic', topicIndex: nextIdx, classPhase: 'warmup' },
      {
        title: `টপিক ${nextIdx + 1}/${total}`,
        message: `${nextTopic?.title || 'পরবর্তী টপিক'} নির্বাচিত হয়েছে।`,
        tone: 'info',
      }
    );
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = inputText.trim();
    if (!raw) return;
    if (STOP_COMMAND_RE.test(raw)) {
      setInputText('');
      stopAllActivity();
      return;
    }
    if (isSending) return;
    setInputText('');
    const wakeMatch = brainConfigRef.current.tricka4ifTriggerEnabled
      ? TRICKA4IF_WAKE_RE.exec(raw)
      : null;
    if (wakeMatch) {
      playSoftChime();
      const remainder = (wakeMatch[1] || '').trim();
      sendChatTurn(remainder || 'হ্যালো TRICK A4IF', false);
      return;
    }
    sendChatTurn(raw, false);
  };

  // Filtered 12 HTML5 modules by Category, Status, and Search Query
  const filteredModules = useMemo(() => {
    const q = moduleQuery.trim().toLowerCase();
    return HTML5_MODULES.filter((m) => {
      if (moduleCategory !== 'all' && m.category !== moduleCategory) return false;
      const done = completedModules.includes(m.level);
      if (moduleStatus === 'completed' && !done) return false;
      if (moduleStatus === 'pending' && done) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.topic.toLowerCase().includes(q) ||
        m.categoryLabel.toLowerCase().includes(q) ||
        m.badge.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [completedModules, moduleCategory, moduleQuery, moduleStatus]);

  const categoryProgress = useMemo(() => {
    return MODULE_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => {
      const mods = HTML5_MODULES.filter((m) => m.category === cat.id);
      const doneCount = mods.filter((m) => completedModules.includes(m.level)).length;
      const pct = mods.length ? Math.round((doneCount / mods.length) * 100) : 0;
      return { ...cat, total: mods.length, doneCount, pct };
    });
  }, [completedModules]);

  const avgRatingDisplay = useMemo(() => {
    if (!reviews.length) return '— / 5';
    const sum = reviews.reduce((acc, r) => acc + (r.rating || 0), 0);
    return `${(sum / reviews.length).toFixed(1)} / 5`;
  }, [reviews]);

  const maxWeeklyVal = Math.max(1, ...weeklyActivity);
  const currentModuleObj = HTML5_MODULES.find((m) => m.level === currentLevel) || HTML5_MODULES[0];
  const activeTopic =
    curriculum.topics[curriculum.activeTopicIndex] || curriculum.topics[0] || null;
  const completedTopicsCount = curriculum.topics.filter((t) => t.completed).length;
  const totalTopicsCount = Math.max(1, curriculum.topics.length);

  const navSections: Array<{
    groupLabel: string;
    items: Array<{ id: AppView; label: string; icon: React.ReactNode; count?: string }>;
  }> = [
    {
      groupLabel: 'Analytics & Roadmap',
      items: [
        { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
        { id: 'modules', label: 'Modules', icon: <Layers className="h-4 w-4" />, count: '12' },
        { id: 'guide', label: 'ব্যবহারবিধি ও রোডম্যাপ', icon: <Compass className="h-4 w-4" /> },
      ],
    },
    {
      groupLabel: 'Interactive Studio',
      items: [
        { id: 'classroom', label: 'AI Classroom', icon: <Sparkles className="h-4 w-4" /> },
        { id: 'lab', label: 'Code & Preview Lab', icon: <Code2 className="h-4 w-4" /> },
      ],
    },
    {
      groupLabel: 'Mastery & Feedback',
      items: [
        { id: 'quiz', label: 'Quiz & XP', icon: <Award className="h-4 w-4" /> },
        { id: 'reviews', label: 'Reviews & Feedback', icon: <Star className="h-4 w-4" /> },
      ],
    },
  ];

  const activeMeta =
    activeView === 'classroom'
      ? {
          title: VIEW_META.classroom.title,
          subtitle: `হ্যান্ডস-ফ্রি ভয়েস, 3D অবতার ও রিয়েল-টাইম বাংলা ${curriculum.subjectName} মেন্টরশিপ`,
        }
      : VIEW_META[activeView];

  return (
    <div className="obsidian-shell-bg flex h-[100dvh] w-screen overflow-hidden text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Persistent Left Sidebar (272px) */}
      <aside
        aria-label="Primary Navigation Sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-[272px] shrink-0 flex-col border-r border-white/[0.08] bg-[#070B14]/95 backdrop-blur-xl transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header + Live XP Badge */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-bold tracking-tight text-slate-50">
              TRICK A4IF CYBER TEAM
            </div>
            <div className="truncate text-[11px] text-slate-400">3D Live HTML5 Studio</div>
          </div>

          <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 font-mono-tabular text-[11px] font-bold text-emerald-300 whitespace-nowrap">
            <Zap className="h-3 w-3 text-emerald-400" />
            <span>{xp} XP</span>
          </div>
        </div>

        {/* Categorized 6 Navigation Views */}
        <nav className="flex-1 space-y-4 overflow-y-auto px-3.5 py-4">
          {navSections.map((section) => (
            <div key={section.groupLabel} className="space-y-1">
              <div className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-slate-500">
                {section.groupLabel}
              </div>
              {section.items.map((item) => {
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateToView(item.id)}
                    className={`btn-glossy flex w-full items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-semibold ${
                      active
                        ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                        : 'border border-transparent text-slate-400 hover:border-white/[0.06] hover:bg-white/[0.04] hover:text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={active ? 'text-emerald-400' : 'text-slate-400'}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count && (
                      <span className="font-mono-tabular text-[11px] text-slate-400">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Active Progress Quick Card */}
        <div className="mx-3.5 mb-3 rounded-2xl border border-white/[0.08] bg-[#0B111E] p-3.5">
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate font-medium text-slate-300">{curriculum.subjectName}</span>
            <span className="shrink-0 font-mono-tabular font-bold text-emerald-400">
              {completedTopicsCount}/{totalTopicsCount}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
              style={{ width: `${Math.max(8, (completedTopicsCount / totalTopicsCount) * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[10.5px] text-slate-500">
            <span className="truncate">
              টপিক {curriculum.activeTopicIndex + 1}/{totalTopicsCount}
            </span>
            <button
              type="button"
              onClick={() => openClassSetup('subjects')}
              className="shrink-0 font-semibold text-cyan-300 hover:text-cyan-200"
            >
              বিষয় ও রিসেট
            </button>
          </div>
        </div>

        {/* User Profile Footer (Profile + Hobby + optional IQ check) */}
        <button
          type="button"
          onClick={() => {
            setOnboardingStep(studentProfile?.onboarded ? 'iq_offer' : 'profile');
            setOnboardingOpen(true);
            setMobileMenuOpen(false);
          }}
          className="flex w-full items-center justify-between gap-2.5 border-t border-white/[0.08] px-4 py-3.5 text-left transition hover:bg-white/[0.04]"
          title="প্রোফাইল, হবি ও ঐচ্ছিক IQ টেস্ট দেখুন"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-cyan-500/35 bg-cyan-500/15 font-display text-xs font-bold text-cyan-300">
              {getInitials(studentName)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-slate-100">{studentName}</div>
              <div className="truncate font-mono-tabular text-[10px] font-semibold text-emerald-400">
                {iqResult ? `IQ ${iqResult.iqEstimate} · ${iqResult.tier}` : authUser.email}
              </div>
            </div>
          </div>
          <UserCheck className="h-4 w-4 shrink-0 text-emerald-400" />
        </button>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Command Bar */}
        <header className="relative z-20 flex h-[64px] shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#060A13]/85 px-3 backdrop-blur-xl sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="btn-glossy inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/[0.1] bg-[#0F1626] p-2 text-slate-200 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-sm font-bold text-slate-50 sm:text-base">
                {activeMeta.title}
              </h1>
              <p className="hidden truncate text-[11px] text-slate-400 md:block">
                {activeMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {onBackToAdmin && (
              <button
                type="button"
                onClick={onBackToAdmin}
                className="btn-glossy inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-indigo-400/40 bg-indigo-500/20 px-2.5 py-1.5 text-xs font-bold text-indigo-100 hover:bg-indigo-500/30"
                title="অ্যাডমিন কন্ট্রোল প্যানেলে ফিরে যান"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-300" />
                <span className="hidden sm:inline">অ্যাডমিন প্যানেল</span>
              </button>
            )}

            {/* Live Class Study Timer & Total Duration Readout (Isolated 1s updates) */}
            <HeaderStudyTimerReadout
              classStarted={classStarted}
              statsRef={studyStatsRef}
              listenersRef={studyTickListenersRef}
            />

            {/* Student Unlimited AI API Connect Quick Button */}
            <button
              type="button"
              onClick={() => setStudentApiModalOpen(true)}
              title="নিজস্ব Gemini বা AI API Key কানেক্ট করুন (আনলিমিটেড)"
              className={`btn-glossy inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                studentProviders.some((p) => p.enabled && p.hasKey)
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-cyan-500/35 bg-[#0D1322] text-cyan-200 hover:border-cyan-400/55'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">API কানেক্ট</span>
              {studentProviders.filter((p) => p.enabled && p.hasKey).length > 0 && (
                <span className="rounded-md bg-emerald-500/25 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-emerald-200">
                  {studentProviders.filter((p) => p.enabled && p.hasKey).length}
                </span>
              )}
            </button>

            {/* Notification Bell */}
            <div className="relative shrink-0">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  setNotifPanelOpen((v) => !v);
                  setUnreadNotifs(0);
                }}
                className="btn-glossy relative inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-white/[0.1] bg-[#0D1322] p-2 text-slate-200 hover:border-white/25 hover:bg-[#151E34]"
              >
                <Bell className="h-4 w-4 text-cyan-400" />
                {unreadNotifs > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-400" />
                )}
              </button>
            </div>

            {/* Organized Account & Quick Command Dropdown */}
            <div ref={headerMenuRef} className="relative shrink-0">
              <button
                type="button"
                aria-expanded={headerMenuOpen}
                aria-haspopup="menu"
                onClick={() => setHeaderMenuOpen((v) => !v)}
                className="btn-glossy inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#0D1322] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-400/45"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">মেনু</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                    headerMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {headerMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-[44px] z-50 w-64 rounded-2xl border border-white/[0.12] bg-[#0B101C]/98 p-2 shadow-2xl backdrop-blur-xl"
                >
                  <div className="mb-1 flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                      <span>মেয়াদ:</span>
                    </span>
                    <span className="font-mono-tabular font-bold">
                      {authUser.isLifetime ? 'Lifetime' : `${authUser.remainingDays ?? 0} দিন বাকি`}
                    </span>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setPaletteOpen(true);
                    }}
                    className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
                  >
                    <span className="flex items-center gap-2">
                      <Search className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Quick Command</span>
                    </span>
                    <kbd className="rounded border border-white/[0.12] bg-[#070B14] px-1.5 py-0.5 font-mono-tabular text-[10px] text-slate-400">
                      Ctrl+K
                    </kbd>
                  </button>

                  {onBackToAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        onBackToAdmin();
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-indigo-200 hover:bg-indigo-500/15"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-indigo-400" />
                      <span>অ্যাডমিন প্যানেলে ফিরুন</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-white/[0.08]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      onLogout();
                    }}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>লগআউট</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Notification Bell Dropdown */}
          {notifPanelOpen && (
            <div className="absolute right-4 top-[68px] z-50 w-80 rounded-2xl border border-white/[0.12] bg-[#0B101C]/95 p-3 shadow-2xl backdrop-blur-xl">
              <div className="mb-2 flex items-center justify-between border-b border-white/[0.08] pb-2">
                <span className="font-display text-xs font-bold text-slate-100">
                  নোটিফিকেশন লগ
                </span>
                <button
                  type="button"
                  onClick={() => setNotifPanelOpen(false)}
                  className="text-[11px] text-slate-400 hover:text-slate-100"
                >
                  বন্ধ করুন
                </button>
              </div>
              {notifHistory.length === 0 ? (
                <p className="py-5 text-center text-xs text-slate-400">
                  এখনো কোনো নতুন নোটিফিকেশন নেই।
                </p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {notifHistory.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-white/[0.07] bg-[#070B14] px-3 py-2"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-200">
                        <span>{n.title}</span>
                        <span className="font-mono-tabular text-[10px] text-slate-500">
                          {n.timestamp}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </header>

        {/* Main Active View Container */}
        <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden pb-[62px] lg:pb-0">
          {/* VIEW 1: OVERVIEW */}
          {activeView === 'overview' && (
            <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              {/* Hero Welcome Banner */}
              <div className="glass-panel relative overflow-hidden rounded-3xl p-5 sm:p-7">
                <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-emerald-500/15 blur-3xl" />
                <div className="relative space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[11px] font-semibold text-emerald-300">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>TRICK A4IF CYBER TEAM · Founder: Arif · 3D Live Mentor</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOnboardingStep('profile');
                          setOnboardingOpen(true);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
                      >
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span className="max-w-[180px] truncate">
                          {studentProfile?.onboarded
                            ? `${studentProfile.studyClass || 'প্রোফাইল'}${studentProfile.hobby ? ` · ${studentProfile.hobby}` : ''}`
                            : 'প্রোফাইল ও হবি সেট করো'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOnboardingStep(iqResult ? 'result' : 'iq_offer');
                          setOnboardingOpen(true);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                      >
                        <Brain className="h-3.5 w-3.5 shrink-0" />
                        <span className="whitespace-nowrap">
                          {iqResult ? `${iqResult.tier} (IQ ${iqResult.iqEstimate})` : 'ঐচ্ছিক IQ টেস্ট'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
                    <div className="min-w-0 lg:col-span-7">
                      <h2 className="font-display text-xl font-bold tracking-tight text-slate-50 sm:text-2xl xl:text-3xl">
                        স্বাগতম {studentName} — চলো আজকের {curriculum.subjectName} যাত্রা শুরু করি!
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-slate-300">
                        {CHARACTER_PRESETS[brainConfig.characterId]?.label || 'CYBER AI'} ·{' '}
                        {getMasterBrainPreset(psychInsight?.activeSpecialistId || brainConfig.masterPromptId).name}। এখনকার টপিক: <strong className="text-emerald-300">{activeTopic?.title || currentModuleObj.title}</strong>
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1 xl:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => navigateToView('classroom')}
                        className="btn-glossy btn-primary-neon inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 sm:col-span-3 lg:col-span-1 xl:col-span-2"
                      >
                        <Sparkles className="h-4 w-4 shrink-0" />
                        <span>AI Classroom-এ প্রবেশ করো</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openClassSetup('subjects')}
                        className="btn-glossy inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/12 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
                      >
                        <BookOpen className="h-4 w-4 shrink-0" />
                        <span className="truncate">বিষয়, টপিক ও রিসেট</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateToView('modules')}
                        className="btn-glossy inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-[#12192A] px-3.5 py-2 text-xs font-semibold text-slate-100 hover:border-white/25 hover:bg-[#19233A]"
                      >
                        <Layers className="h-4 w-4 shrink-0 text-emerald-400" />
                        <span className="truncate">১২টি মডিউল দেখো</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Cleanly Aligned Student Profile & Active Subject Topics Roadmap */}
              <div className="glass-panel rounded-2xl p-5">
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07] pb-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-slate-100">
                      স্টুডেন্ট প্রোফাইল ও ক্লাস টপিক রোডম্যাপ
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      বিষয়: <span className="font-semibold text-emerald-300">{curriculum.subjectName}</span> · সম্পন্ন {completedTopicsCount}/{totalTopicsCount}
                      {studentProfile?.studyClass ? ` · ${studentProfile.studyClass}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOnboardingStep('profile');
                        setOnboardingOpen(true);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#141A29] px-3 text-[11px] font-semibold text-slate-200 hover:border-emerald-400/45"
                    >
                      <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                      <span>প্রোফাইল এডিট</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openClassSetup('topics')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/12 px-3 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                    >
                      <ListChecks className="h-3.5 w-3.5" />
                      <span>টপিক ম্যানেজ / রিসেট</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {curriculum.topics.map((topic, idx) => {
                    const isCurrent = idx === curriculum.activeTopicIndex;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => {
                          void handleCurriculumAction({ action: 'select_topic', topicIndex: idx }).then(
                            () => navigateToView('classroom')
                          );
                        }}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                          isCurrent
                            ? 'border-emerald-500/50 bg-emerald-500/12'
                            : topic.completed
                              ? 'border-white/[0.08] bg-[#070B14] opacity-90 hover:border-emerald-500/35'
                              : 'border-white/[0.07] bg-[#070B14] hover:border-white/20'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono-tabular text-[11px] font-bold ${
                            isCurrent
                              ? 'bg-emerald-500 text-slate-950'
                              : topic.completed
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-white/[0.06] text-slate-300'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate text-xs font-semibold text-slate-100">
                              {topic.title}
                            </span>
                            {topic.completed && (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
                            {topic.detail}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4 KPI Stat Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="glass-panel rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>টপিক সম্পন্ন</span>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-50">
                    {completedTopicsCount}{' '}
                    <span className="text-sm font-medium text-slate-400">/ {totalTopicsCount}</span>
                  </div>
                  <div className="mt-1 truncate text-[11px] text-emerald-400">
                    টপিক {curriculum.activeTopicIndex + 1}: {activeTopic?.title || `Lv.${currentLevel}`}
                  </div>
                </div>

                <div className="glass-panel rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Learning Streak</span>
                    <Flame className="h-4 w-4 text-amber-400" />
                  </div>
                  <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-50">
                    {streakDays} দিন
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">মোট অর্জিত: {xp} XP</div>
                </div>

                <div className="glass-panel rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>গড় রেটিং (Avg Rating)</span>
                    <Star className="h-4 w-4 text-amber-400" />
                  </div>
                  <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-50">
                    {avgRatingDisplay}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    মোট রিভিউ: {reviews.length}টি
                  </div>
                </div>

                <div className="glass-panel rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Active Mode</span>
                    <Sparkles className="h-4 w-4 text-pink-400" />
                  </div>
                  <div className="mt-2 font-display text-2xl font-bold text-slate-50">
                    {formatModeLabel(mode)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {voiceLive ? 'লাইভ ভয়েস চালু' : 'ভয়েস মিউট'}
                  </div>
                </div>
              </div>

              {/* Class Study Time & Telemetry Dashboard Panel (Isolated 1s updates) */}
              <OverviewStudyDashboardCard
                classStarted={classStarted}
                effectiveModelLocked={effectiveModelLocked}
                statsRef={studyStatsRef}
                listenersRef={studyTickListenersRef}
              />

              {/* Weekly Learning Activity + Category Mastery Breakdown + Recent Feedback */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="glass-panel rounded-2xl p-6 lg:col-span-5">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-100">
                        Weekly Learning Activity
                      </h3>
                      <p className="text-xs text-slate-400">
                        সাপ্তাহিক চ্যাট ও কুইজ অ্যাক্টিভিটি
                      </p>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-emerald-400">
                      {weeklyActivity.reduce((a, b) => a + b, 0)} ops
                    </span>
                  </div>

                  <div className="flex h-44 items-end justify-between gap-2.5 pt-4">
                    {WEEKDAY_LABELS.map((day, idx) => {
                      const val = weeklyActivity[idx] ?? 0;
                      const heightPct = Math.max(8, Math.round((val / maxWeeklyVal) * 100));
                      return (
                        <div key={day} className="flex flex-1 flex-col items-center gap-2">
                          <span className="font-mono-tabular text-[11px] text-slate-400">
                            {val}
                          </span>
                          <div className="flex h-28 w-full items-end justify-center rounded-xl bg-white/[0.03] p-1">
                            <div
                              className="w-full max-w-[30px] rounded-lg bg-gradient-to-t from-emerald-500/80 to-cyan-400/90 transition-all duration-300"
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span className="font-mono-tabular text-[11px] text-slate-400">
                            {day}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Category Mastery Breakdown */}
                <div className="glass-panel rounded-2xl p-6 lg:col-span-4">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-100">
                        Category Mastery
                      </h3>
                      <p className="text-xs text-slate-400">4 Core HTML5 Categories</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView('modules')}
                      className="text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                    >
                      Filter →
                    </button>
                  </div>

                  <div className="space-y-3.5">
                    {categoryProgress.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setModuleCategory(cat.id);
                          setActiveView('modules');
                        }}
                        className="block w-full rounded-xl border border-white/[0.06] bg-[#070B14] px-3.5 py-2.5 text-left transition-colors hover:border-emerald-500/35"
                      >
                        <div className="mb-1.5 flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-100">{cat.label}</span>
                          <span className="font-mono-tabular text-[11px] text-emerald-400">
                            {cat.doneCount}/{cat.total} ({cat.pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                            style={{ width: `${Math.max(4, cat.pct)}%` }}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Recent Student Feedback */}
                <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 lg:col-span-3">
                  <div>
                    <div className="mb-4 flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-slate-100">
                        Student Feedback
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveView('reviews')}
                        className="text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                      >
                        সব →
                      </button>
                    </div>

                    {reviews.length === 0 ? (
                      <div className="rounded-xl border border-white/[0.07] bg-[#070B14] p-4 text-center">
                        <p className="text-xs leading-relaxed text-slate-400">
                          এখনো কোনো শিক্ষার্থীর মতামত নেই। আপনার প্রথম রিভিউ যোগ করুন।
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {reviews.slice(0, 2).map((rev) => (
                          <div
                            key={rev.id}
                            className="rounded-xl border border-white/[0.07] bg-[#070B14] p-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="truncate text-xs font-semibold text-slate-100">
                                {rev.author}
                              </span>
                              <span className="font-mono-tabular text-xs font-semibold text-amber-400">
                                ★ {rev.rating}/5
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-slate-300">
                              {rev.comment}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveView('reviews')}
                    className="btn-glossy mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#141A29] px-4 py-2.5 text-xs font-semibold text-slate-100 hover:border-white/25 hover:bg-[#1B2438]"
                  >
                    <Star className="h-3.5 w-3.5 text-amber-400" />
                    <span>রিভিউ দিন</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: MODULES (CATEGORIZED & SEARCHABLE 12 HTML5 MODULES) */}
          {activeView === 'modules' && (
            <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              {/* Category Tabs + Status Filter + Search */}
              <div className="glass-panel space-y-3 rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div
                    role="tablist"
                    aria-label="HTML5 Module Categories"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {MODULE_CATEGORIES.map((cat) => {
                      const active = moduleCategory === cat.id;
                      const count =
                        cat.id === 'all'
                          ? HTML5_MODULES.length
                          : HTML5_MODULES.filter((m) => m.category === cat.id).length;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setModuleCategory(cat.id)}
                          className={`btn-glossy rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                            active
                              ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                              : 'border-white/[0.08] bg-[#070B14] text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          <span>{cat.label}</span>
                          <span className="ml-1.5 font-mono-tabular text-[11px] opacity-75">
                            ({count})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Status Filter */}
                  <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#060911] p-1">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'pending', label: 'Pending' },
                        { id: 'completed', label: 'Completed' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setModuleStatus(st.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          moduleStatus === st.id
                            ? 'bg-[#171F33] text-slate-100'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
                  <div className="flex min-w-[240px] flex-1 items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#060911] px-3.5 py-2">
                    <Search className="h-4 w-4 text-emerald-400" />
                    <input
                      type="text"
                      aria-label="মডিউল, ক্যাটাগরি বা HTML5 ট্যাগ খুঁজুন"
                      value={moduleQuery}
                      onChange={(e) => setModuleQuery(e.target.value)}
                      className="min-w-0 flex-1 bg-transparent text-xs text-slate-100 outline-none sm:text-sm"
                    />
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <span className="hidden md:inline">
                      {MODULE_CATEGORIES.find((c) => c.id === moduleCategory)?.description}
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-300">
                      {filteredModules.length} / 12
                    </span>
                  </div>
                </div>
              </div>

              {filteredModules.length === 0 ? (
                <div className="glass-panel flex flex-col items-center justify-center rounded-2xl py-14 text-center">
                  <p className="text-sm text-slate-300">
                    এই ক্যাটাগরি বা সার্চের সাথে মিলে এমন কোনো মডিউল পাওয়া যায়নি।
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setModuleCategory('all');
                      setModuleStatus('all');
                      setModuleQuery('');
                    }}
                    className="btn-glossy mt-3 rounded-xl border border-white/[0.1] bg-[#141A29] px-4 py-2 text-xs font-semibold text-slate-100"
                  >
                    সব ফিল্টার রিসেট করুন
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredModules.map((mod) => {
                    const isActive = currentLevel === mod.level;
                    const isDone = completedModules.includes(mod.level);
                    return (
                      <div
                        key={mod.level}
                        className={`glass-panel flex flex-col justify-between rounded-2xl p-5 transition-colors ${
                          isActive ? 'border-emerald-500/45 bg-emerald-500/[0.06]' : ''
                        }`}
                      >
                        <div>
                          {/* Clean Unboxed Typographic Metadata */}
                          <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-1.5 font-mono-tabular text-[11px] text-slate-400">
                              <span className="font-bold text-cyan-300">{mod.code}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-200">{mod.badge}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate text-slate-400">{mod.categoryLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span>{mod.durationMin}m</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleToggleModuleComplete(mod)}
                              title={isDone ? 'Mark as pending' : 'Mark module completed (+25 XP)'}
                              className={`inline-flex shrink-0 items-center gap-1 font-mono-tabular text-[11px] font-semibold transition-colors ${
                                isDone
                                  ? 'text-emerald-400 hover:text-emerald-300'
                                  : 'text-slate-500 hover:text-slate-200'
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{isDone ? 'Completed' : 'Mark Done'}</span>
                            </button>
                          </div>

                          <h3 className="font-display text-base font-bold text-slate-100">
                            {mod.title}
                          </h3>
                          <p className="mt-1.5 font-mono-tabular text-xs leading-relaxed text-slate-400">
                            {mod.topic}
                          </p>
                        </div>

                        <div className="mt-5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleStartModule(mod)}
                            className={`btn-glossy inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                              isActive
                                ? 'btn-primary-neon bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                                : 'border border-white/[0.1] bg-[#141A29] text-slate-100 hover:border-white/25 hover:bg-[#1B2438]'
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>{isActive ? 'চালিয়ে যান' : 'ক্লাসরুমে শেখো'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePracticeInLab(mod)}
                            className="btn-glossy inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#0B111E] px-3 py-2 text-xs font-semibold text-cyan-300 hover:border-cyan-500/40"
                          >
                            <Code2 className="h-3.5 w-3.5" />
                            <span>Lab</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: AI CLASSROOM (3D LIVE SPLIT VIEW OR FULLSCREEN 3D STAGE WITH SIDE SWITCH) */}
          <div
            className={
              activeView === 'classroom'
                ? chatHidden
                  ? 'relative flex min-h-0 flex-1 overflow-hidden'
                  : 'relative flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden'
                : 'hidden'
            }
          >
            <AvatarStage
              mode={mode}
              onModeChange={handleModeChange}
              characterId={brainConfig.characterId}
              movementStyle={brainConfig.movementStyle}
              voiceState={voiceState}
              isSpeaking={isSpeaking}
              isActiveView={activeView === 'classroom'}
              modelLocked={modelLocked}
              globalModelMeta={globalModelMeta}
              onGlobalModelMetaSync={setGlobalModelMeta}
              onToggleModelLock={handleToggleModelLock}
              analyserRef={analyserRef}
              freqDataRef={freqDataRef}
              audioElRef={audioElRef}
              onPlayChime={playSoftChime}
              onAvatarTouch={handleAvatarBodyTouch}
              liveCaption={liveCaption}
              compactMobile={stageCompactMobile}
              fullScreen={chatHidden}
            />

            {/* Right Edge Side Switch when Chat & Chat Controls are Hidden */}
            {chatHidden && (
              <button
                type="button"
                onClick={() => setChatHidden(false)}
                aria-label="পাশের সুইচ — চ্যাট প্যানেল খুলুন"
                title="চ্যাট ও কন্ট্রোল খুলুন"
                className="absolute right-0 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-l-2xl border border-r-0 border-emerald-400/50 bg-[#0B111E]/95 px-2.5 py-4 text-emerald-200 shadow-[0_0_24px_rgba(16,185,129,0.28)] backdrop-blur-xl transition-all hover:bg-emerald-500/20 hover:pr-3.5"
              >
                <PanelRightOpen className="h-4 w-4 text-emerald-300" />
                <span className="font-mono-tabular text-[10px] font-bold tracking-wider text-emerald-200 [writing-mode:vertical-rl]">
                  CHAT
                </span>
              </button>
            )}

            {/* Right Real-Time Bangla Chat, Live Notepad & Hands-Free Voice Studio */}
            <section
              className={
                chatHidden
                  ? 'hidden'
                  : 'flex min-h-[400px] min-w-0 flex-1 flex-col bg-[#060911]/60 lg:min-h-0'
              }
            >
              {/* Classroom Top Telemetry, Chat Logo Fullscreen Switch & Organized Dropdowns */}
              <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0B101C]/85 px-3 py-2 sm:flex-nowrap sm:px-5 sm:py-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {/* Hide Chat & expand 3D Stage Fullscreen */}
                  <button
                    type="button"
                    onClick={() => setChatHidden(true)}
                    title="চ্যাট লুকিয়ে 3D মডেল ফুলস্ক্রিন করুন"
                    className="btn-glossy inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-[#080E1B] px-2.5 text-[11px] font-bold text-emerald-200 hover:border-emerald-400/60 hover:bg-emerald-500/15"
                  >
                    <EyeOff className="h-3.5 w-3.5 text-emerald-300" />
                    <span className="hidden sm:inline">চ্যাট লুকান</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openClassSetup('topics')}
                    title="বিষয়, টপিক বা রিসেট ম্যানেজার খুলুন"
                    className="flex h-9 min-w-0 flex-1 items-center rounded-xl border border-white/[0.08] bg-[#070B14]/85 px-2.5 text-left transition hover:border-cyan-500/40"
                  >
                    <div className="flex min-w-0 w-full items-center gap-1.5">
                      <span className="shrink-0 font-mono-tabular text-[10.5px] font-bold text-cyan-300 whitespace-nowrap">
                        {curriculum.subjectName}
                      </span>
                      <span aria-hidden="true" className="shrink-0 text-slate-600">·</span>
                      <span className="shrink-0 font-mono-tabular text-[10.5px] font-bold text-emerald-400 whitespace-nowrap">
                        {curriculum.subjectId === 'html5'
                          ? currentModuleObj.badge
                          : `${curriculum.activeTopicIndex + 1}/${totalTopicsCount}`}
                      </span>
                      <span aria-hidden="true" className="shrink-0 text-slate-600">·</span>
                      <span className="min-w-0 truncate text-xs font-semibold text-slate-100">
                        {activeTopic?.title || currentModuleObj.title}
                      </span>
                    </div>
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">

                  <div className="flex items-center overflow-hidden rounded-xl border border-white/[0.1] bg-[#141A29]">
                    <button
                      type="button"
                      disabled={updatingCurriculum || curriculum.activeTopicIndex <= 0}
                      onClick={() => handleStepTopicDelta(-1)}
                      title="পূর্ববর্তী টপিক"
                      className="inline-flex h-9 items-center justify-center gap-1 px-2.5 text-[11.5px] font-semibold text-slate-200 hover:bg-white/[0.06] disabled:opacity-35"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">Prev</span>
                    </button>
                    <div className="h-4 w-px bg-white/[0.1]" />
                    <button
                      type="button"
                      disabled={updatingCurriculum || curriculum.activeTopicIndex >= totalTopicsCount - 1}
                      onClick={() => handleStepTopicDelta(1)}
                      title="পরবর্তী টপিক"
                      className="inline-flex h-9 items-center justify-center gap-1 px-2.5 text-[11.5px] font-semibold text-slate-200 hover:bg-white/[0.06] disabled:opacity-35"
                    >
                      <span className="hidden md:inline">Next</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Brain Master Prompt / Multi-Psychologist Dropdown Button */}
                  <div ref={brainMenuRef} className="relative">
                    <button
                      type="button"
                      aria-expanded={brainMenuOpen}
                      aria-haspopup="menu"
                      onClick={() => {
                        setBrainMenuOpen((v) => !v);
                        setClassroomToolsOpen(false);
                      }}
                      title="সাইকোলজিস্ট ও টিউটর ব্রেন পরিবর্তন করুন"
                      className="btn-glossy inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-purple-500/35 bg-purple-500/15 px-2.5 py-1.5 text-[11.5px] font-semibold text-purple-200 hover:border-purple-400/55"
                    >
                      <Brain className="h-3.5 w-3.5 text-purple-300" />
                      <span className="hidden sm:inline">
                        {getMasterBrainPreset(
                          psychInsight?.activeSpecialistId || brainConfig.masterPromptId
                        ).shortLabel}
                      </span>
                      <ChevronDown
                        className={`h-3 w-3 transition-transform ${
                          brainMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {brainMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-[42px] z-50 w-72 rounded-2xl border border-white/[0.12] bg-[#0B101C]/98 p-2.5 shadow-2xl backdrop-blur-xl"
                      >
                        <div className="px-2 py-1 text-[10.5px] font-semibold text-purple-300">
                          সাইকোলজিস্ট স্পেশালিস্ট নির্বাচন করুন
                        </div>
                        <div className="space-y-1">
                          {MASTER_BRAIN_PRESETS.map((preset) => {
                            const activeBrain =
                              (brainConfig.masterPromptId || 'psychology_buddy') === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                role="menuitem"
                                disabled={savingBrain}
                                onClick={() => {
                                  const nextDraft: BrainConfig = {
                                    ...brainConfig,
                                    masterPromptId: preset.id as MasterBrainId,
                                    teachingDepth: preset.recommendedDepth,
                                    humorLevel: preset.recommendedHumor,
                                    movementStyle: preset.recommendedMovement,
                                  };
                                  setBrainDraft(nextDraft);
                                  void handleSaveBrainConfig(nextDraft);
                                }}
                                className={`flex min-h-[40px] w-full flex-col rounded-xl px-2.5 py-1.5 text-left transition ${
                                  activeBrain
                                    ? 'border border-purple-400/40 bg-purple-500/20 text-purple-100'
                                    : 'text-slate-300 hover:bg-white/[0.06]'
                                }`}
                              >
                                <div className="flex w-full items-center justify-between gap-2 text-xs font-semibold">
                                  <span className="truncate">{preset.name}</span>
                                  <span className="shrink-0 font-mono-tabular text-[10px] text-purple-300">
                                    {preset.badge}
                                  </span>
                                </div>
                                <span className="text-[10.5px] text-slate-400">
                                  {preset.specialistRole}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="my-1.5 border-t border-white/[0.08]" />
                        <button
                          type="button"
                          role="menuitem"
                          disabled={savingBrain}
                          onClick={() => {
                            const nextAdapt = brainConfig.autoPsychAdapt === false;
                            const nextDraft: BrainConfig = {
                              ...brainConfig,
                              autoPsychAdapt: nextAdapt,
                            };
                            setBrainDraft(nextDraft);
                            void handleSaveBrainConfig(nextDraft);
                          }}
                          className="flex min-h-[38px] w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/15"
                        >
                          <span>Auto-Psychologist Adapt</span>
                          <span className="font-mono-tabular text-[10.5px]">
                            {brainConfig.autoPsychAdapt === false ? 'OFF' : 'ON'}
                          </span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setBrainMenuOpen(false);
                            setBrainDraft(brainConfig);
                            setBrainModalOpen(true);
                          }}
                          className="mt-1 flex min-h-[38px] w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15"
                        >
                          <span>ক্যারেক্টার ও কাস্টম প্রম্পট...</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Organized Classroom Tools Dropdown Button */}
                  <div ref={classroomToolsRef} className="relative">
                    <button
                      type="button"
                      aria-expanded={classroomToolsOpen}
                      aria-haspopup="menu"
                      onClick={() => {
                        setClassroomToolsOpen((v) => !v);
                        setBrainMenuOpen(false);
                      }}
                      className="btn-glossy inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-white/[0.12] bg-[#141A29] px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-100 hover:border-cyan-400/45"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
                      <span>টুলস</span>
                      <ChevronDown
                        className={`h-3 w-3 text-slate-400 transition-transform ${
                          classroomToolsOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {classroomToolsOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-[42px] z-50 w-64 rounded-2xl border border-white/[0.12] bg-[#0B101C]/98 p-2 shadow-2xl backdrop-blur-xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setClassroomToolsOpen(false);
                            openClassSetup('subjects');
                          }}
                          className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
                          <span>বিষয়, টপিক ও রিসেট...</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setClassroomToolsOpen(false);
                            setNotepadOpen((v) => !v);
                          }}
                          className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
                        >
                          <span className="flex items-center gap-2">
                            <FileText className="h-3.5 w-3.5 text-cyan-400" />
                            <span>{notepadOpen ? 'নোটপ্যাড লুকান' : 'Live Notepad খুলুন'}</span>
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setClassroomToolsOpen(false);
                            setCameraActive((v) => !v);
                          }}
                          className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
                        >
                          <span className="flex items-center gap-2">
                            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                            <span>{cameraActive ? 'লাইভ ক্যামেরা বন্ধ করুন' : 'লাইভ ফোকাস ক্যামেরা'}</span>
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setClassroomToolsOpen(false);
                            handleExportNotesAndChatPdf();
                          }}
                          className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-amber-200 hover:bg-amber-500/15"
                        >
                          <FileDown className="h-3.5 w-3.5 text-amber-400" />
                          <span>নোট ও চ্যাট Export PDF</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setClassroomToolsOpen(false);
                            setStageCompactMobile((v) => !v);
                          }}
                          className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06] lg:hidden"
                        >
                          <Eye className="h-3.5 w-3.5 text-cyan-400" />
                          <span>{stageCompactMobile ? '3D স্টেজ বড় করুন' : '3D স্টেজ ছোট করুন'}</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setClassroomToolsOpen(false);
                            setChatHidden(true);
                          }}
                          className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
                        >
                          <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                          <span>চ্যাট লুকান (ফুলস্ক্রিন 3D)</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Advance 4-Stage Structured Class Control Deck + Live Psychologist Telemetry */}
              <div className="shrink-0 border-b border-white/[0.07] bg-[#080D18]/95 px-3 py-2 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {CLASS_PHASES.map((phase, pIdx) => {
                      const activePhaseIdx = Math.max(
                        0,
                        CLASS_PHASES.findIndex((p) => p.id === curriculum.classPhase)
                      );
                      const activePhase = curriculum.classPhase === phase.id;
                      const pastPhase = pIdx < activePhaseIdx;
                      return (
                        <button
                          key={phase.id}
                          type="button"
                          disabled={updatingCurriculum}
                          onClick={() =>
                            void handleCurriculumAction({
                              action: 'set_phase',
                              classPhase: phase.id as ClassPhase,
                            })
                          }
                          title={phase.description}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                            activePhase
                              ? 'border-emerald-500/50 bg-emerald-500/18 text-emerald-200'
                              : pastPhase
                                ? 'border-cyan-500/25 bg-cyan-500/10 text-cyan-200/85 hover:text-cyan-100'
                                : 'border-white/[0.06] bg-[#0C1220] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {pastPhase && <Check className="h-2.5 w-2.5 text-cyan-400" />}
                          <span>{phase.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="hidden font-mono-tabular text-[10.5px] font-semibold text-slate-400 sm:inline">
                      সম্পন্ন {completedTopicsCount}/{totalTopicsCount}
                    </span>
                    <button
                      type="button"
                      disabled={updatingCurriculum}
                      onClick={() =>
                        void handleCurriculumAction(
                          { action: 'advance_phase' },
                          {
                            title:
                              curriculum.classPhase === 'mastery'
                                ? 'টপিক সম্পন্ন হয়েছে!'
                                : 'ক্লাসের ধাপ এগিয়েছে',
                            message:
                              curriculum.classPhase === 'mastery'
                                ? 'টপিক সম্পন্ন চিহ্নিত হয়ে পরবর্তী টপিকে যাওয়া হয়েছে (+25 XP)।'
                                : 'পরবর্তী ধাপে যাওয়া হয়েছে।',
                            tone: curriculum.classPhase === 'mastery' ? 'success' : 'info',
                          }
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/12 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-45 whitespace-nowrap"
                    >
                      <span>{curriculum.classPhase === 'mastery' ? 'টপিক Complete' : 'পরের ধাপ'}</span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* 4-Stage Visual Progress Track */}
                <div className="mt-1.5 grid grid-cols-4 gap-1" aria-hidden="true">
                  {CLASS_PHASES.map((phase, idx) => {
                    const activePhaseIdx = Math.max(
                      0,
                      CLASS_PHASES.findIndex((p) => p.id === curriculum.classPhase)
                    );
                    const filled = idx <= activePhaseIdx;
                    const current = idx === activePhaseIdx;
                    return (
                      <div
                        key={`track-${phase.id}`}
                        className={`h-1 rounded-full transition-colors ${
                          current
                            ? 'bg-emerald-400'
                            : filled
                              ? 'bg-cyan-400/75'
                              : 'bg-white/[0.08]'
                        }`}
                      />
                    );
                  })}
                </div>

                {/* Stage-Tailored 1-Click Guided Class Actions (Active Class Mode) */}
                {classStarted && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {curriculum.classPhase === 'warmup' && (
                        <>
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() =>
                              void sendChatTurn(
                                `"${activeTopic?.title || curriculum.subjectName}" বিষয়টা একটি ছোট্ট মজার গল্প দিয়ে শুরু করো`,
                                false
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-45"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>গল্প দিয়ে শুরু</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() =>
                              void sendChatTurn(
                                `"${activeTopic?.title || curriculum.subjectName}"-এর একটি বাস্তব উদাহরণ দাও`,
                                false
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0C1220] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/40 disabled:opacity-45"
                          >
                            <span>বাস্তব উদাহরণ</span>
                          </button>
                        </>
                      )}

                      {curriculum.classPhase === 'concept' && (
                        <>
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() =>
                              void sendChatTurn(
                                `"${activeTopic?.title || curriculum.subjectName}" একদম সহজ ভাষায় ১টি ছোট পয়েন্ট বুঝাও`,
                                false
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-45"
                          >
                            <BookOpen className="h-3 w-3" />
                            <span>সহজ ব্যাখ্যা</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() =>
                              void sendChatTurn('বুঝেছি, এই টপিকের পরের ছোট পয়েন্টে যাও', false)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-45"
                          >
                            <span>পরের পয়েন্ট</span>
                          </button>
                        </>
                      )}

                      {curriculum.classPhase === 'recall' && (
                        <>
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() =>
                              void sendChatTurn(
                                'আমাকে একটি রিভার্স রিকল প্রশ্ন করো যাতে আমি নিজের ভাষায় বুঝিয়ে বলি',
                                false
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-45"
                          >
                            <HelpCircle className="h-3 w-3" />
                            <span>রিভার্স রিকল টেস্ট</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() =>
                              void sendChatTurn('এই অংশটা মনে করার জন্য আমাকে ছোট্ট একটি হিন্ট দাও', false)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0C1220] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/40 disabled:opacity-45"
                          >
                            <span>ছোট হিন্ট দাও</span>
                          </button>
                        </>
                      )}

                      {curriculum.classPhase === 'mastery' && (
                        <button
                          type="button"
                          disabled={isSending}
                          onClick={() =>
                            void sendChatTurn(
                              `"${activeTopic?.title || curriculum.subjectName}"-এর ওপর আমার একটি লাইভ কুইজ নাও`,
                              false
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-45"
                        >
                          <HelpCircle className="h-3 w-3" />
                          <span>লাইভ কুইজ নাও</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {psychInsight && (
                        <span className="hidden font-mono-tabular text-[10.5px] text-emerald-300/90 md:inline">
                          {psychInsight.moodLabel} · ফোকাস {psychInsight.focusScore}%
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() =>
                          void sendChatTurn(
                            `"${activeTopic?.title || curriculum.subjectName}"-এর সংক্ষিপ্ত সামারি নোট Live Notepad-এ লিখে দাও`,
                            false
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0C1220] px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200 disabled:opacity-45"
                      >
                        <FileText className="h-3 w-3 text-cyan-400" />
                        <span>নোট সামারি</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Privacy-First On-Device Live Camera & Face Focus Psychology Panel */}
              <LiveCameraPanel
                active={cameraActive}
                autoAdapt={cameraAutoAdapt}
                isStopped={isStopped}
                onToggleActive={() => setCameraActive((v) => !v)}
                onToggleAutoAdapt={() => setCameraAutoAdapt((v) => !v)}
                onPsychUpdate={(cue) => {
                  livePsychCueRef.current = cue;
                }}
                onProactiveNudge={handleProactiveCameraNudge}
              />

              {/* Compact Pre-Class Story vs Start Gate */}
              {!classStarted && (
                <div className="shrink-0 border-b border-emerald-500/25 bg-[#0A1424]/95 px-4 py-2.5 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-200">
                      প্রস্তুত হলে ক্লাস শুরু করুন — চাইলে আগে একটু গল্পও করতে পারেন!
                    </p>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => sendChatTurn('চলো একটু গল্প করি ও পরিচিত হই', false)}
                        className="btn-glossy inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-45"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>গল্প করি</span>
                      </button>
                      <button
                        type="button"
                        disabled={startingClass}
                        onClick={() => void handleStartClassNow()}
                        className="btn-glossy btn-primary-neon inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{startingClass ? 'শুরু হচ্ছে...' : 'ক্লাস শুরু করুন'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Live Browser Notepad & Sandboxed Demo/SVG/Canvas Graph Studio */}
              {notepadOpen && (
                <div className="shrink-0 border-b border-cyan-500/25 bg-[#080E19]/95 px-5 py-3.5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                        <FileText className="h-3.5 w-3.5" />
                        <span>Live Notepad Studio</span>
                      </span>
                      {notepadTyping && (
                        <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono-tabular text-[10.5px] text-emerald-300">
                          লাইভ লিখছে...
                        </span>
                      )}
                      <input
                        type="text"
                        value={notepadFilename}
                        onChange={(e) => setNotepadFilename(e.target.value)}
                        aria-label="Notepad Filename"
                        className="w-36 rounded-lg border border-white/[0.12] bg-[#050912] px-2.5 py-1 font-mono-tabular text-[11px] text-slate-100 outline-none focus:border-cyan-400"
                      />
                      {savedFiles.length > 0 && (
                        <select
                          aria-label="Open saved file"
                          value=""
                          onChange={(e) => {
                            if (e.target.value) handleOpenSavedLessonFile(e.target.value);
                          }}
                          className="rounded-lg border border-white/[0.1] bg-[#0B1220] px-2 py-1 text-[11px] text-slate-300 outline-none"
                        >
                          <option value="">সেভ করা ফাইল খুলুন ({savedFiles.length})</option>
                          {savedFiles.map((f) => (
                            <option key={f.filename} value={f.filename}>
                              {f.filename}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['editor', 'split', 'preview'] as const).map((vm) => (
                        <button
                          key={vm}
                          type="button"
                          onClick={() => setNotepadViewMode(vm)}
                          className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold capitalize ${
                            notepadViewMode === vm
                              ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-200'
                              : 'border-white/[0.08] bg-[#0B111E] text-slate-400'
                          }`}
                        >
                          {vm === 'preview' ? 'Preview & Graph' : vm}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={savingNotepad}
                        onClick={handleSaveNotepadFile}
                        className="btn-glossy inline-flex items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-45"
                      >
                        <Save className="h-3 w-3" />
                        <span>{savingNotepad ? 'Saving...' : 'Save .html'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotepadOpen(false)}
                        className="rounded-lg border border-white/[0.1] bg-[#141A29] p-1 text-slate-400 hover:text-slate-100"
                        title="নোটপ্যাড বন্ধ করুন"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    className={`grid gap-3 ${
                      notepadViewMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {notepadViewMode !== 'preview' && (
                      <textarea
                        value={notepadDraft}
                        onChange={(e) => {
                          stopNotepadTyping();
                          setNotepadDraft(e.target.value);
                        }}
                        spellCheck={false}
                        aria-label="Live HTML Notepad Editor"
                        className="h-40 w-full resize-none rounded-xl border border-white/[0.1] bg-[#04070D] p-3 font-mono-tabular text-[11.5px] leading-relaxed text-emerald-200 outline-none focus:border-cyan-400"
                      />
                    )}
                    {notepadViewMode !== 'editor' && (
                      <div className="overflow-hidden rounded-xl border border-white/[0.1] bg-white">
                        <div className="border-b border-slate-200 bg-slate-100 px-3 py-1 font-mono-tabular text-[10.5px] font-semibold text-slate-700">
                          লাইভ HTML প্রিভিউ ও গ্রাফ আউটপুট
                        </div>
                        <iframe
                          title="Live Notepad HTML Preview and Graph"
                          sandbox="allow-scripts"
                          referrerPolicy="no-referrer"
                          srcDoc={wrapSandboxedPreviewHtml(notepadDraft)}
                          className="h-[136px] w-full border-0 bg-white"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Chat Feed (Section itself is hidden when chatHidden is true so 3D Stage goes full-screen) */}
              <div className="flex-1 space-y-4 overflow-y-auto px-3.5 py-3.5 sm:px-5 sm:py-4">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const displayContent = (msg.content || '')
                    .replace(/<action>[\s\S]*?<\/action>/gi, '')
                    .replace(/<quiz>[\s\S]*?<\/quiz>/gi, '')
                    .replace(/```[\s\S]*?```/g, '')
                    .replace(/```[\s\S]*$/g, '')
                    .replace(/<!DOCTYPE\s+html[\s\S]*$/gi, '')
                    .replace(/\n{3,}/g, '\n\n')
                    .trim();
                  const chosenQuizIdx = inlineQuizAnswers[msg.id];
                  const validSources = (msg.sources || [])
                    .map((s) => ({ title: s.title, href: safeExternalHref(s.url) }))
                    .filter((s): s is { title: string; href: string } => Boolean(s.href));

                  return (
                    <div
                      key={msg.id}
                      className={`flex max-w-[92%] sm:max-w-[88%] flex-col gap-1 ${
                        isUser ? 'ml-auto items-end' : 'mr-auto items-start'
                      }`}
                    >
                      <span className="px-1 text-[11px] text-slate-500">
                        {isUser
                          ? 'আপনি'
                          : `${CHARACTER_PRESETS[brainConfig.characterId]?.label.split(' ')[0] || 'CYBER'} · ${curriculum.subjectName} এআই টিউটর`}
                      </span>
                      <div
                        className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-[13px] sm:text-[13.5px] leading-relaxed ${
                          isUser
                            ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-50'
                            : 'glass-panel text-slate-100'
                        }`}
                      >
                        {displayContent || (msg.code ? 'নিচের HTML5 কোডটি Notepad ও Code Lab-এ আপডেট করা হয়েছে:' : '')}
                        {!isUser && msg.code && (
                          <div className="mt-3 overflow-hidden rounded-xl border border-cyan-500/25 bg-[#04070D]">
                            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/[0.08] bg-[#090E1A] px-3 py-1.5 text-[11px]">
                              <span className="font-mono-tabular font-semibold text-cyan-300">
                                index.html · HTML5 Snippet
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleCopyChatCode(msg.id, msg.code!)}
                                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#101727] px-2 py-0.5 text-[10.5px] font-medium text-slate-200 hover:border-white/25"
                                >
                                  {copiedChatId === msg.id ? (
                                    <Check className="h-3 w-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3 w-3 text-slate-400" />
                                  )}
                                  <span>{copiedChatId === msg.id ? 'Copied' : 'Copy'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => animateNotepadTyping('lesson.html', msg.code!)}
                                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                                >
                                  <FileText className="h-3 w-3" />
                                  <span>Notepad</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenCodeInLab(msg.code!)}
                                  className="inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
                                >
                                  <Code2 className="h-3 w-3" />
                                  <span>Lab</span>
                                </button>
                              </div>
                            </div>
                            <pre className="max-h-56 overflow-auto p-3 font-mono-tabular text-[11.5px] leading-relaxed text-emerald-200 whitespace-pre">
                              {msg.code}
                            </pre>
                          </div>
                        )}
                        {!isUser && validSources.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-white/[0.08] pt-2">
                            <span className="font-mono-tabular text-[10px] font-semibold text-cyan-300">
                              তথ্যসূত্র:
                            </span>
                            {validSources.map((src, sIdx) => (
                              <a
                                key={`${msg.id}-src-${sIdx}`}
                                href={src.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[10.5px] text-cyan-200 hover:bg-cyan-500/20"
                              >
                                <span className="max-w-[160px] truncate">{src.title}</span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                              </a>
                            ))}
                          </div>
                        )}
                        {!isUser && msg.liveQuiz && (
                          <div className="mt-3 rounded-xl border border-emerald-500/30 bg-[#050A14] p-3">
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                                <HelpCircle className="h-3.5 w-3.5" />
                                <span>লাইভ চেকপয়েন্ট কুইজ (+15 XP)</span>
                              </span>
                              {typeof chosenQuizIdx === 'number' && (
                                <span
                                  className={`font-mono-tabular text-[10.5px] font-bold ${
                                    chosenQuizIdx === msg.liveQuiz.correctIndex
                                      ? 'text-emerald-300'
                                      : 'text-amber-300'
                                  }`}
                                >
                                  {chosenQuizIdx === msg.liveQuiz.correctIndex
                                    ? '✓ সঠিক উত্তর!'
                                    : 'কারেকশন দেখুন'}
                                </span>
                              )}
                            </div>
                            <p className="mb-2 text-xs font-semibold text-slate-100">
                              {msg.liveQuiz.question}
                            </p>
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                              {msg.liveQuiz.options.map((opt, oIdx) => {
                                const answered = typeof chosenQuizIdx === 'number';
                                const isChosen = chosenQuizIdx === oIdx;
                                const isRight = oIdx === msg.liveQuiz!.correctIndex;
                                let optStyle =
                                  'border-white/[0.1] bg-[#0B1220] text-slate-200 hover:border-emerald-500/45';
                                if (answered && isRight) {
                                  optStyle =
                                    'border-emerald-500/60 bg-emerald-500/20 text-emerald-100';
                                } else if (answered && isChosen && !isRight) {
                                  optStyle = 'border-rose-500/60 bg-rose-500/20 text-rose-100';
                                }
                                return (
                                  <button
                                    key={`${msg.id}-q-${oIdx}`}
                                    type="button"
                                    disabled={answered}
                                    onClick={() =>
                                      handleInlineQuizSelect(msg.id, oIdx, msg.liveQuiz!)
                                    }
                                    className={`flex min-h-[38px] items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11.5px] font-medium transition-colors ${optStyle}`}
                                  >
                                    <span>{opt}</span>
                                    {answered && isRight && (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                    )}
                                    {answered && isChosen && !isRight && (
                                      <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                            {typeof chosenQuizIdx === 'number' && msg.liveQuiz.explanation && (
                              <p className="mt-2 rounded-lg border border-white/[0.06] bg-[#080D18] px-2.5 py-1.5 text-[11px] text-slate-300">
                                {msg.liveQuiz.explanation}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                      {!isUser && (
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              ensureAudioContext();
                              unlockBrowserAudioGesture();
                              void speakText(msg.speechText || msg.content, msg.ttsLang, msg.ttsVoice);
                            }}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0B111E] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300"
                          >
                            <Volume2 className="h-3 w-3 text-emerald-400" />
                            <span>শুনুন</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={chatBottomRef} />
              </div>

              {/* Clean Hands-Free Voice Controls + Organized Voice & Quick Prompts Dropdown */}
              <div className="shrink-0 border-t border-white/[0.08] bg-[#0B101C]/88 px-3 py-2.5 sm:px-4 sm:py-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        ensureAudioContext();
                        unlockBrowserAudioGesture();
                        handleVoiceToggle();
                      }}
                      className={`btn-glossy inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        voiceLive && !isStopped
                          ? 'btn-primary-neon border-emerald-500/40 bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'border-red-500/35 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                      }`}
                    >
                      {voiceLive && !isStopped ? (
                        <Mic className="h-3.5 w-3.5" />
                      ) : (
                        <MicOff className="h-3.5 w-3.5" />
                      )}
                      <span>{voiceLive && !isStopped ? 'Voice: Live' : 'Muted'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        ensureAudioContext();
                        unlockBrowserAudioGesture();
                        if (isStopped) resumeLiveSession();
                        else stopAllActivity();
                      }}
                      className={`btn-glossy inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        isStopped
                          ? 'border-emerald-500/45 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                          : 'border-rose-500/45 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                      }`}
                    >
                      {isStopped ? (
                        <Play className="h-3.5 w-3.5 fill-emerald-300" />
                      ) : (
                        <Square className="h-3.5 w-3.5 fill-rose-300" />
                      )}
                      <span>{isStopped ? 'Resume' : 'Stop'}</span>
                    </button>

                    {/* Quick Prompts & Voice Settings Dropdown Button */}
                    <div ref={voiceOptionsRef} className="relative">
                      <button
                        type="button"
                        aria-expanded={voiceOptionsOpen}
                        aria-haspopup="menu"
                        onClick={() => setVoiceOptionsOpen((v) => !v)}
                        className="btn-glossy inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#060911] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400/45"
                      >
                        <Globe className="h-3.5 w-3.5 text-cyan-400" />
                        <span>কুইক ও ভয়েস</span>
                        <ChevronDown
                          className={`h-3 w-3 text-slate-400 transition-transform ${
                            voiceOptionsOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {voiceOptionsOpen && (
                        <div
                          role="menu"
                          className="absolute bottom-[44px] left-0 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/[0.12] bg-[#0B101C]/98 p-3 shadow-2xl backdrop-blur-xl"
                        >
                          <div className="mb-2 text-[10.5px] font-semibold text-emerald-300">
                            কুইক অ্যাকশন প্রম্পট
                          </div>
                          <div className="mb-3 space-y-1">
                            {(classStarted
                              ? [
                                  `${activeTopic?.title || 'বর্তমান টপিক'}-এর পরের ছোট পয়েন্টটা বোঝাও`,
                                  `${curriculum.subjectName}-এর বাস্তব জীবনের উদাহরণ দাও`,
                                  curriculum.subjectId === 'html5' || curriculum.subjectId === 'css_js'
                                    ? 'নোটপ্যাডে লিখে লাইভ প্রিভিউ দেখাও'
                                    : 'একটি ছোট মিনি প্র্যাকটিস প্রশ্ন দাও',
                                  'রিভার্স রিকল করে আমার মনে থাকা যাচাই করো',
                                ]
                              : [
                                  'চলো পরিচিত হয়ে একটু গল্প করি',
                                  `${curriculum.subjectName} কীভাবে সহজভাবে শিখব?`,
                                  'তুমি কি আমার কথা শুনতে পাচ্ছ?',
                                  'হ্যাঁ, আমি প্রস্তুত — ক্লাস শুরু করো',
                                ]
                            ).map((promptChip) => (
                              <button
                                key={promptChip}
                                type="button"
                                disabled={isSending}
                                onClick={() => {
                                  ensureAudioContext();
                                  unlockBrowserAudioGesture();
                                  setVoiceOptionsOpen(false);
                                  void sendChatTurn(promptChip, false);
                                }}
                                className="flex min-h-[36px] w-full items-center rounded-xl border border-white/[0.08] bg-[#070B14] px-3 py-1.5 text-left text-[11.5px] font-medium text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-45"
                              >
                                {promptChip}
                              </button>
                            ))}
                          </div>

                          <div className="grid grid-cols-2 gap-2 border-t border-white/[0.08] pt-2.5">
                            <label className="block text-[10.5px] text-slate-400">
                              <span className="mb-1 block font-semibold">ভাষা</span>
                              <select
                                aria-label="Speech Recognition Language"
                                value={voiceLang}
                                onChange={(e) => handleVoiceLangChange(e.target.value)}
                                className="w-full rounded-lg border border-white/[0.1] bg-[#060911] px-2 py-1.5 text-xs font-medium text-slate-100 outline-none"
                              >
                                {RECOGNITION_LANGS.map((lang) => (
                                  <option key={lang.code} value={lang.code} className="bg-[#0B101C]">
                                    {lang.label}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="block text-[10.5px] text-slate-400">
                              <span className="mb-1 block font-semibold">ভয়েস স্পিড</span>
                              <select
                                aria-label="Voice Playback Speed"
                                value={String(voiceSpeed)}
                                onChange={(e) => {
                                  const nextSpeed = Number(e.target.value) || 1.0;
                                  setVoiceSpeed(nextSpeed);
                                  voiceSpeedRef.current = nextSpeed;
                                  if (audioElRef.current) {
                                    audioElRef.current.playbackRate = nextSpeed;
                                  }
                                }}
                                className="w-full rounded-lg border border-white/[0.1] bg-[#060911] px-2 py-1.5 font-mono-tabular text-xs font-medium text-slate-100 outline-none"
                              >
                                <option value="0.85" className="bg-[#0B101C]">0.85x</option>
                                <option value="1" className="bg-[#0B101C]">1.0x</option>
                                <option value="1.15" className="bg-[#0B101C]">1.15x</option>
                              </select>
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSubmitForm} className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label="বার্তা লিখুন"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-[#060911] px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    onClick={() => {
                      ensureAudioContext();
                      unlockBrowserAudioGesture();
                    }}
                    disabled={isSending || !inputText.trim()}
                    className="btn-glossy btn-primary-neon inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-45 sm:px-4"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{isSending ? 'পাঠাচ্ছে...' : 'Send'}</span>
                  </button>
                </form>
              </div>
            </section>
          </div>

          {/* VIEW 4: CODE & PREVIEW LAB */}
          {activeView === 'lab' && (
            <CodeLab
              latestHtmlCode={latestHtmlCode}
              lessonNotes={notepadDraft}
              lessonNotesFilename={notepadFilename}
              studentName={studentName}
              mode={mode}
              currentStep={currentStep}
              currentLevel={currentLevel}
              completedModules={completedModules}
              labMasteredModules={labMasteredModules}
              messages={messages}
              inlineQuizAnswers={inlineQuizAnswers}
              quizHistory={quizHistory}
              studentHeaders={getStudentHeaders()}
              onSaveCode={handleSaveLabCode}
              onLabVerified={(res: LabVerifyResponse) => {
                if (typeof res.xp === 'number') setXp(res.xp);
                if (Array.isArray(res.completedModules)) setCompletedModules(res.completedModules);
                if (Array.isArray(res.labMasteredModules)) {
                  setLabMasteredModules(res.labMasteredModules);
                }
                if (Array.isArray(res.weeklyActivity)) setWeeklyActivity(res.weeklyActivity);
                if (Array.isArray(res.leaderboard)) setLeaderboard(res.leaderboard);
              }}
              onSpeakFeedback={(text) => {
                if (voiceLive && activeViewRef.current === 'classroom' && !isStoppedRef.current) {
                  void speakText(text, 'bn-BD', 'bn-BD-NabanitaNeural');
                }
              }}
              onNotify={pushNotification}
            />
          )}

          {/* VIEW 5: QUIZ & XP */}
          {activeView === 'quiz' && (
            <QuizEngine
              currentStep={currentStep}
              subjectName={curriculum.subjectName}
              quizHistory={quizHistory}
              studentId={studentId}
              studentName={studentName}
              leaderboard={leaderboard}
              studentHeaders={getStudentHeaders}
              onUpdateStudentName={handleUpdateStudentName}
              onQuizSaved={(updated, nextXp, nextWeekly, nextLeaderboard) => {
                setQuizHistory(updated);
                if (typeof nextXp === 'number') setXp(nextXp);
                if (Array.isArray(nextWeekly)) setWeeklyActivity(nextWeekly);
                if (Array.isArray(nextLeaderboard)) setLeaderboard(nextLeaderboard);
              }}
              onSpeakFeedback={(text) => {
                if (voiceLive && activeViewRef.current === 'classroom' && !isStoppedRef.current) {
                  void speakText(text);
                }
              }}
              onNotify={pushNotification}
            />
          )}

          {/* VIEW 6: REVIEWS & FEEDBACK */}
          {activeView === 'reviews' && (
            <ReviewsView
              reviews={reviews}
              defaultAuthor={studentName}
              studentHeaders={getStudentHeaders()}
              onReviewAdded={(updated) => setReviews(updated)}
              onNotify={pushNotification}
            />
          )}

          {/* VIEW 7: STUDENT USAGE GUIDE & ROADMAP */}
          {activeView === 'guide' && (
            <GuideView
              currentLevel={currentLevel}
              completedModules={completedModules}
              labMasteredModules={labMasteredModules}
              classStarted={classStarted}
              onNavigate={(v) => setActiveView(v)}
              onStartModule={handleStartModule}
              onPracticeInLab={handlePracticeInLab}
              onOpenBrainModal={() => {
                setBrainDraft(brainConfig);
                setBrainModalOpen(true);
              }}
              onOpenCommandPalette={() => setPaletteOpen(true)}
              onOpenApiConnect={() => setStudentApiModalOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Live Toast Alerts Stack */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl ${
                toast.tone === 'error'
                  ? 'border-red-500/40 bg-[#1A0D12]/95 text-red-100'
                  : toast.tone === 'success'
                    ? 'border-emerald-500/40 bg-[#0A1814]/95 text-emerald-50'
                    : 'border-cyan-500/35 bg-[#0B111E]/95 text-slate-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-bold">{toast.title}</span>
                <span className="font-mono-tabular text-[10px] opacity-65">{toast.timestamp}</span>
              </div>
              <p className="mt-0.5 text-[11.5px] opacity-85">{toast.message}</p>
            </div>
          ))}
        </div>
      )}

      {/* Hidden Audio Element routed to Web Audio AnalyserNode */}
      <audio ref={audioElRef} crossOrigin="anonymous" className="hidden" />

      {/* Quick Command Palette (Ctrl + K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={(v) => setActiveView(v)}
        onSelectModule={handleStartModule}
        onModeChange={handleModeChange}
        onToggleVoice={handleVoiceToggle}
        onResetLesson={() => void handleResetLesson(false)}
        isStopped={isStopped}
        onToggleStop={() => (isStopped ? resumeLiveSession() : stopAllActivity())}
        onToggleNotepad={() => {
          setActiveView('classroom');
          setNotepadOpen((v) => !v);
        }}
        onOpenBrainModal={() => {
          setBrainDraft(brainConfig);
          setBrainModalOpen(true);
        }}
        onOpenApiSettings={() => setStudentApiModalOpen(true)}
      />

      {/* Customize Character, Brain & 3D Movement Modal */}
      {brainModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customize AI Tutor Brain & Character"
          onClick={() => setBrainModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-3xl border border-white/[0.12] bg-[#0B101C] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Brain className="h-5 w-5 text-purple-400" />
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-100">
                    Customize Character &amp; AI Brain
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    ক্যারেক্টার, কথা বলার ধরন, 3D মুভমেন্ট ও TRICK A4IF ভয়েস ট্রিগার নিয়ন্ত্রণ করুন
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBrainModalOpen(false)}
                className="rounded-lg border border-white/[0.1] bg-[#141A29] p-1.5 text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[76vh] space-y-5 overflow-y-auto px-6 py-5">
              {/* Master Prompt Brain Presets (Server AI Engine Selector) */}
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    মাস্টার প্রম্পট ব্রেইন নির্বাচন করুন (AI Server Engine)
                  </span>
                  <span className="font-mono-tabular text-[10.5px] text-emerald-300">
                    বদলানোর সাথে সাথেই AI সার্ভারের ধরন বদলাবে
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MASTER_BRAIN_PRESETS.map((preset) => {
                    const selected =
                      (brainDraft.masterPromptId || 'psychology_buddy') === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setBrainDraft((prev) => ({
                            ...prev,
                            masterPromptId: preset.id as MasterBrainId,
                            teachingDepth: preset.recommendedDepth,
                            humorLevel: preset.recommendedHumor,
                            movementStyle: preset.recommendedMovement,
                          }))
                        }
                        className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                          selected
                            ? preset.accentClass
                            : 'border-white/[0.08] bg-[#070B14] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold">{preset.name}</span>
                            <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono-tabular text-[9.5px] font-semibold">
                              {preset.badge}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-snug opacity-85">{preset.tagline}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 rounded-xl border border-white/[0.07] bg-[#060911] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-300">
                  <span className="font-semibold text-purple-300">সক্রিয় মাস্টার ডিরেক্টিভ: </span>
                  {getMasterBrainPreset(brainDraft.masterPromptId).promptSummary}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-slate-200">
                  শিক্ষিকা / ক্যারেক্টার নির্বাচন করুন
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(['cyber', 'riya', 'zara'] as const).map((cid) => {
                    const preset = CHARACTER_PRESETS[cid];
                    const selected = brainDraft.characterId === cid;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => setBrainDraft((prev) => ({ ...prev, characterId: cid }))}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          selected
                            ? preset.accentClass
                            : 'border-white/[0.08] bg-[#070B14] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <div className="text-xs font-bold">{preset.label}</div>
                        <div className="mt-0.5 text-[10.5px] opacity-85">{preset.role}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold text-slate-300">
                    বোঝানোর গভীরতা
                  </label>
                  <select
                    value={brainDraft.teachingDepth}
                    onChange={(e) =>
                      setBrainDraft((prev) => ({
                        ...prev,
                        teachingDepth: e.target.value as TeachingDepth,
                      }))
                    }
                    className="w-full rounded-xl border border-white/[0.1] bg-[#070B14] px-3 py-2 text-xs text-slate-100 outline-none"
                  >
                    <option value="class1">Class 1 (অতি সহজ)</option>
                    <option value="balanced">Balanced (ধাপে ধাপে)</option>
                    <option value="pro">Pro (ইন্ডাস্ট্রি হাই)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold text-slate-300">
                    হিউমার / ফান লেভেল
                  </label>
                  <select
                    value={brainDraft.humorLevel}
                    onChange={(e) =>
                      setBrainDraft((prev) => ({
                        ...prev,
                        humorLevel: e.target.value as HumorLevel,
                      }))
                    }
                    className="w-full rounded-xl border border-white/[0.1] bg-[#070B14] px-3 py-2 text-xs text-slate-100 outline-none"
                  >
                    <option value="low">Low (সিরিয়াস)</option>
                    <option value="medium">Medium (বন্ধুত্বপূর্ণ)</option>
                    <option value="high">High (মজার ও প্রাণবন্ত)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold text-slate-300">
                    3D মুভমেন্ট স্টাইল
                  </label>
                  <select
                    value={brainDraft.movementStyle}
                    onChange={(e) =>
                      setBrainDraft((prev) => ({
                        ...prev,
                        movementStyle: e.target.value as MovementStyle,
                      }))
                    }
                    className="w-full rounded-xl border border-white/[0.1] bg-[#070B14] px-3 py-2 text-xs text-slate-100 outline-none"
                  >
                    <option value="calm">Calm (শান্ত)</option>
                    <option value="expressive">Expressive (প্রাণবন্ত)</option>
                    <option value="focused">Focused (স্থির)</option>
                  </select>
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.08] bg-[#070B14] px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-slate-100">
                    রিয়েল-টাইম অটো সাইকোলজি অ্যাডাপ্ট (Auto-Psych Adapt)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    শিক্ষার্থীর দ্বিধা, ক্লান্তি, ভয় বা আত্মবিশ্বাস বুঝে ৫ জন সাইকোলজিস্ট থেকে স্বয়ংক্রিয়ভাবে সেরা জনকে সক্রিয় করবে
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={brainDraft.autoPsychAdapt !== false}
                  onChange={(e) =>
                    setBrainDraft((prev) => ({
                      ...prev,
                      autoPsychAdapt: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-purple-500"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.08] bg-[#070B14] px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-slate-100">
                    TRICK A4IF ভয়েস ট্রিগার (Hey Arif / ট্রিক্সারিফ)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    চালু থাকলে &ldquo;TRICK A4IF&rdquo;, &ldquo;ট্রিক্সারিফ&rdquo; বা &ldquo;Hey Arif&rdquo; বললে টিউটর দ্রুত সাড়া দেবে
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={brainDraft.tricka4ifTriggerEnabled}
                  onChange={(e) =>
                    setBrainDraft((prev) => ({
                      ...prev,
                      tricka4ifTriggerEnabled: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-200">
                  <span>কাস্টম টিচিং স্টাইল নির্দেশনা (সর্বোচ্চ ৫০০ অক্ষর)</span>
                  <span className="font-mono-tabular text-[10.5px] text-slate-400">
                    {brainDraft.customInstruction.length}/500
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={500}
                  aria-label="কাস্টম টিচিং স্টাইল নির্দেশনা"
                  value={brainDraft.customInstruction}
                  onChange={(e) =>
                    setBrainDraft((prev) => ({ ...prev, customInstruction: e.target.value }))
                  }
                  className="w-full rounded-xl border border-white/[0.1] bg-[#070B14] p-3 text-xs text-slate-100 outline-none focus:border-purple-400"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] bg-[#070B14] px-6 py-3.5">
              <button
                type="button"
                onClick={() => setBrainModalOpen(false)}
                className="rounded-xl border border-white/[0.1] bg-[#141A29] px-4 py-2 text-xs font-semibold text-slate-300"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={savingBrain}
                onClick={() => void handleSaveBrainConfig()}
                className="btn-glossy btn-primary-neon rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
              >
                {savingBrain ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ ও চালু করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student Onboarding & Adaptive Basic-to-Advanced IQ Assessment Modal */}
      <StudentOnboardingModal
        open={onboardingOpen}
        initialProfile={studentProfile}
        existingIqResult={iqResult}
        initialStep={onboardingStep}
        curriculum={curriculum}
        onOpenClassSetup={openClassSetup}
        identityHeaders={getStudentHeaders()}
        onClose={() => setOnboardingOpen(false)}
        onProfileSaved={(profile, entries) => {
          setStudentProfile(profile);
          if (profile.name) {
            setStudentName(profile.name);
            studentNameRef.current = profile.name;
          }
          if (Array.isArray(entries)) setLeaderboard(entries);
          pushNotification(
            'পরিচিতি সংরক্ষিত হয়েছে',
            `স্বাগতম ${profile.name}! এআই এখনই তোমার সাথে কথা বলছে।`,
            'success'
          );
        }}
        onIqCompleted={({ result, xp: nextXp, xpDelta, currentLevel: nextLvl, weeklyActivity: nextWeekly, leaderboard: entries }) => {
          setIqResult(result);
          setXp(nextXp);
          setCurrentLevel(nextLvl);
          if (Array.isArray(nextWeekly)) setWeeklyActivity(nextWeekly);
          if (Array.isArray(entries)) setLeaderboard(entries);
          pushNotification(
            `IQ যাচাই সম্পন্ন (${result.tier})`,
            `স্কোর ${result.score}/${result.maxScore} · +${xpDelta} XP বোনাস যুক্ত হয়েছে!`,
            'success'
          );
        }}
        onStartClass={(lvl, savedProfile) => {
          ensureAudioContext();
          unlockBrowserAudioGesture();
          if (typeof lvl === 'number' && lvl >= 0 && lvl <= 11) {
            setCurrentLevel(lvl);
            fetch('/api/progress/level', {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json', ...getStudentHeaders() },
              body: JSON.stringify({ level: lvl }),
            }).catch(() => {});
          }
          if (savedProfile?.name) {
            setStudentProfile(savedProfile);
            setStudentName(savedProfile.name);
            studentNameRef.current = savedProfile.name;
          }
          classroomGreetedRef.current = true;
          setActiveView('classroom');
          if (!classStartedRef.current) {
            void sendChatTurn('', false, 'torso', true, false);
          }
        }}
      />

      {/* Student Unlimited AI API Connect Modal */}
      <ApiSettingsModal
        open={studentApiModalOpen}
        mode="student"
        initialProviders={studentProviders}
        authHeaders={getStudentHeaders()}
        onClose={() => setStudentApiModalOpen(false)}
        onSaved={(next) => {
          setStudentProviders(next);
          const activeCount = next.filter((p) => p.enabled && p.hasKey).length;
          pushNotification(
            'AI API তালিকা আপডেট হয়েছে',
            activeCount > 0
              ? `${activeCount}টি ভেরিফায়েড API key এখন লাইভ ক্লাসে সক্রিয় আছে।`
              : 'ব্যক্তিগত API না থাকলে অ্যাডমিন গ্লোবাল API ব্যবহার হবে।',
            'success'
          );
        }}
      />

      {/* Class Subject, Topics Manager & Reset Controls Modal */}
      <ClassSetupModal
        open={classSetupOpen}
        initialTab={classSetupTab}
        curriculum={curriculum}
        busy={updatingCurriculum || resettingLesson}
        onClose={() => setClassSetupOpen(false)}
        onSelectSubject={async (payload) => {
          await handleCurriculumAction(
            {
              action: 'select_subject',
              subjectId: payload.subjectId,
              customSubjectName: payload.customSubjectName,
              topics: payload.topics,
            },
            {
              title: 'ক্লাসের বিষয় পরিবর্তিত হয়েছে',
              message: `${payload.customSubjectName || payload.subjectId} এখন সক্রিয় — প্রথম টপিক থেকে শুরু করতে পারো।`,
              tone: 'success',
            }
          );
        }}
        onUpdateTopics={async (payload) => {
          await handleCurriculumAction(
            {
              action: 'update_topics',
              subjectName: payload.subjectName,
              topics: payload.topics,
              activeTopicIndex: payload.activeTopicIndex,
              classPhase: payload.classPhase,
            },
            {
              title: 'টপিক তালিকা আপডেট হয়েছে',
              message: `${payload.subjectName}-এর টপিকগুলো সংরক্ষণ করা হয়েছে।`,
              tone: 'success',
            }
          );
        }}
        onSelectTopic={async (topicIndex) => {
          await handleCurriculumAction(
            {
              action: 'select_topic',
              topicIndex,
              classPhase: 'warmup',
            },
            {
              title: 'টপিক নির্বাচিত হয়েছে',
              message: `টপিক ${topicIndex + 1} থেকে ক্লাস চালানো হবে।`,
              tone: 'info',
            }
          );
        }}
        onToggleTopic={async (topicId) => {
          await handleCurriculumAction({
            action: 'toggle_topic',
            topicId,
          });
        }}
        onResetTopics={async (restoreDefaults) => {
          await handleCurriculumAction(
            {
              action: 'reset_topics',
              restoreDefaults,
            },
            {
              title: 'টপিক প্রগ্রেস রিসেট হয়েছে',
              message: restoreDefaults
                ? 'মূল ডিফল্ট টপিক তালিকা ও ধাপ ১ থেকে পুনরায় শুরু হলো।'
                : 'সব টপিকের সম্পন্ন অবস্থা পরিষ্কার করে টপিক ১-এ আনা হয়েছে।',
              tone: 'info',
            }
          );
        }}
        onResetSubjectAndTopics={async (subjectId: ClassSubjectId) => {
          await handleCurriculumAction(
            {
              action: 'reset_subject_and_topics',
              subjectId,
            },
            {
              title: 'বিষয় ও টপিক রিসেট সম্পন্ন',
              message: 'নির্বাচিত বিষয়ের নতুন সিলেবাস ও স্বাগতম বার্তা সেট হয়েছে।',
              tone: 'info',
            }
          );
        }}
        onResetFullClass={async (resetSubjectToDefault) => {
          await handleResetLesson(resetSubjectToDefault);
        }}
      />

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-white/[0.1] bg-[#070B14]/95 px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden"
      >
        {(
          [
            { id: 'overview', label: 'হোম', icon: <LayoutDashboard className="h-4 w-4" /> },
            { id: 'guide', label: 'গাইড', icon: <Compass className="h-4 w-4" /> },
            { id: 'modules', label: 'মডিউল', icon: <Layers className="h-4 w-4" /> },
            { id: 'classroom', label: 'ক্লাস', icon: <Sparkles className="h-4 w-4" /> },
            { id: 'lab', label: 'ল্যাব', icon: <Code2 className="h-4 w-4" /> },
            { id: 'quiz', label: 'কুইজ', icon: <Award className="h-4 w-4" /> },
          ] as Array<{ id: AppView; label: string; icon: React.ReactNode }>
        ).map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToView(item.id)}
              className={`flex min-h-[44px] min-w-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1 text-[10px] font-semibold transition ${
                active ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-400'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

const AUTH_TOKEN_STORAGE_KEY = 'tricka4if_auth_token';

function readStoredAuthToken(): string {
  try {
    const val = window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || '';
    return val && val !== '__cookie__' ? val : '';
  } catch {
    return '';
  }
}

function saveStoredAuthToken(token: string): void {
  try {
    if (!token || token === '__cookie__') {
      window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage access restriction
  }
}

async function safeReadApiJson(res: Response): Promise<{ data: Record<string, unknown>; isHtml: boolean }> {
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text().catch(() => '');
  if (!text.trim()) return { data: {}, isHtml: false };
  const looksHtml =
    ct.includes('text/html') || /^\s*<(?:!doctype|html|head|body)\b/i.test(text);
  if (looksHtml) {
    return {
      isHtml: true,
      data: {
        code: 'API_HTML_RESPONSE',
        detail:
          'সার্ভার থেকে JSON-এর বদলে HTML পেজ পাওয়া গেছে। Cloudflare-এ API_BACKEND_URL সেট করা না থাকলে বা /api/* SPA ফলোব্যাক হলে এমন হয়।',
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

function AppShell() {
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [authToken, setAuthToken] = useState<string>(() => readStoredAuthToken());
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authNotice, setAuthNotice] = useState<string>('');
  const [adminLearningMode, setAdminLearningMode] = useState<boolean>(false);

  const restoreSession = useCallback(async () => {
    setAuthStatusLoading(true);
    try {
      let redirectNotice = '';
      try {
        const redirectResult = await completeAdminRedirectSignIn();
        if (redirectResult?.idToken) {
          const fbRes = await fetch('/api/auth/firebase-admin', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Firebase-Id-Token': redirectResult.idToken,
            },
            body: JSON.stringify({ idToken: redirectResult.idToken }),
          });
          const { data: fbData, isHtml: fbHtml } = await safeReadApiJson(fbRes);
          if (!fbRes.ok || fbHtml || !fbData?.user) {
            const errCode = fbData?.code ? ` [${String(fbData.code)}]` : '';
            const errDetail = String(fbData?.detail || fbData?.error || `HTTP ${fbRes.status}`);
            throw new Error(`অ্যাডমিন গুগল যাচাই ব্যর্থ হয়েছে${errCode}: ${errDetail}`);
          }
          const nextTok = String(fbData.token || '__cookie__');
          const meVerifyRes = await fetch('/api/auth/me', {
            credentials: 'include',
            headers: {
              ...(nextTok !== '__cookie__' ? { Authorization: `Bearer ${nextTok}` } : {}),
              'X-Firebase-Id-Token': redirectResult.idToken,
            },
          });
          const { data: meVerifyData, isHtml: meHtml } = await safeReadApiJson(meVerifyRes);
          if (
            meVerifyRes.ok &&
            !meHtml &&
            meVerifyData?.user &&
            meVerifyData?.authenticated !== false
          ) {
            const verifiedTok = String(meVerifyData.token || nextTok);
            setAuthToken(verifiedTok);
            saveStoredAuthToken(verifiedTok);
            setAuthUser(meVerifyData.user as AuthUser);
            setAuthNotice('');
            return;
          }
          const meCode = meVerifyData?.code ? ` [${String(meVerifyData.code)}]` : '';
          const meDetail = String(meVerifyData?.detail || meVerifyData?.error || `HTTP ${meVerifyRes.status}`);
          throw new Error(`অ্যাডমিন সেশন যাচাই ব্যর্থ হয়েছে${meCode}: ${meDetail}`);
        }
      } catch (redirectErr) {
        redirectNotice =
          redirectErr instanceof Error
            ? redirectErr.message
            : 'গুগল রিডাইরেক্ট সাইন-ইন সম্পন্ন করা যায়নি।';
      }

      const storedTok = readStoredAuthToken();
      const cachedFbTok = await getFreshAdminFirebaseIdToken(false).catch(() => null);
      const hdrs: Record<string, string> = {};
      if (storedTok) hdrs.Authorization = `Bearer ${storedTok}`;
      if (cachedFbTok) hdrs['X-Firebase-Id-Token'] = cachedFbTok;

      const res = await fetch('/api/auth/me', {
        credentials: 'include',
        headers: hdrs,
      });
      const { data, isHtml } = await safeReadApiJson(res);
      if (res.ok && !isHtml && data?.user && data?.authenticated !== false) {
        const nextTok = String(data.token || storedTok || '__cookie__');
        setAuthToken(nextTok);
        saveStoredAuthToken(nextTok);
        setAuthUser(data.user as AuthUser);
        setAuthNotice('');
        return;
      }

      // If cookie/HMAC token failed across cold Vercel lambdas, recover via active Firebase Admin session
      const freshFbTok = await getFreshAdminFirebaseIdToken(true).catch(() => null);
      if (freshFbTok) {
        const fbRes = await fetch('/api/auth/firebase-admin', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Firebase-Id-Token': freshFbTok,
          },
          body: JSON.stringify({ idToken: freshFbTok }),
        });
        const { data: fbData, isHtml: fbRecoveryHtml } = await safeReadApiJson(fbRes);
        if (fbRes.ok && !fbRecoveryHtml && fbData?.user && fbData?.token) {
          const recoveredTok = String(fbData.token);
          setAuthToken(recoveredTok);
          saveStoredAuthToken(recoveredTok);
          setAuthUser(fbData.user as AuthUser);
          setAuthNotice('');
          return;
        }
        if (fbRes.status >= 400 || fbRecoveryHtml) {
          const fbCode = fbData?.code ? ` [${String(fbData.code)}]` : '';
          const fbDetail = String(fbData?.detail || fbData?.error || `HTTP ${fbRes.status}`);
          redirectNotice = redirectNotice || `অ্যাডমিন সেশন পুনরুদ্ধার ব্যর্থ${fbCode}: ${fbDetail}`;
        }
      }

      saveStoredAuthToken('');
      setAuthToken('');
      setAuthUser(null);
      if (redirectNotice) {
        setAuthNotice(redirectNotice);
      } else if (isHtml) {
        setAuthNotice(String(data.detail || 'API সার্ভারের সাথে সংযোগ পাওয়া যায়নি [API_HTML_RESPONSE]।'));
      } else if (res.status >= 500) {
        const errCode = data?.code ? ` [${String(data.code)}]` : '';
        const errDetail = String(data?.detail || data?.error || `HTTP ${res.status}`);
        setAuthNotice(`সার্ভার ত্রুটি${errCode}: ${errDetail}`);
      } else if (res.status === 403 && data?.detail) {
        setAuthNotice(String(data.detail));
      }
    } catch (err) {
      saveStoredAuthToken('');
      setAuthToken('');
      setAuthUser(null);
      const errMsg = err instanceof Error ? err.message : 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।';
      setAuthNotice(`সেশন যাচাই করা যায়নি: ${errMsg}`);
    } finally {
      setAuthStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  const handleAuthenticated = useCallback((token: string, user: AuthUser) => {
    const finalTok = token || '__cookie__';
    setAuthToken(finalTok);
    saveStoredAuthToken(finalTok);
    setAuthUser(user);
    setAuthNotice('');
    setAdminLearningMode(false);
  }, []);

  const handleTokenRefreshed = useCallback((newToken: string) => {
    const finalTok = newToken || '__cookie__';
    setAuthToken(finalTok);
    saveStoredAuthToken(finalTok);
  }, []);

  const handleLogout = useCallback(
    (notice?: string) => {
      const tok = authToken;
      saveStoredAuthToken('');
      setAuthToken('');
      setAuthUser(null);
      setAuthNotice(notice || '');
      setAdminLearningMode(false);
      const hdrs: Record<string, string> = {};
      if (tok && tok !== '__cookie__') hdrs.Authorization = `Bearer ${tok}`;
      fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: hdrs,
      }).catch(() => {});
      void signOutFirebaseAdmin();
    },
    [authToken]
  );

  if (authStatusLoading) {
    return (
      <div className="obsidian-shell-bg flex h-[100dvh] w-screen items-center justify-center text-slate-200">
        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.1] bg-[#0B111E] px-5 py-3.5 text-sm font-medium shadow-xl">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
          <span>সিস্টেম প্রস্তুত হচ্ছে...</span>
        </div>
      </div>
    );
  }

  if (!authToken || !authUser) {
    return <LoginScreen authNotice={authNotice} onAuthenticated={handleAuthenticated} />;
  }

  if (authUser.role === 'admin' && !adminLearningMode) {
    return (
      <AdminDashboard
        authUser={authUser}
        authToken={authToken}
        onLogout={handleLogout}
        onTokenRefreshed={handleTokenRefreshed}
        onEnterClassroom={() => {
          unlockBrowserAudioGesture();
          setAdminLearningMode(true);
        }}
      />
    );
  }

  return (
    <UserWorkspace
      key={authUser.role === 'admin' ? `admin-learn-${authUser.id}` : authUser.id}
      authUser={authUser}
      authToken={authToken}
      onLogout={handleLogout}
      initialView={authUser.role === 'admin' ? 'classroom' : 'overview'}
      onBackToAdmin={authUser.role === 'admin' ? () => setAdminLearningMode(false) : undefined}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
