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
import { getPersonaById } from './data/tutorPersonas';
import { AvatarStage } from './components/AvatarStage';
import { BrainVoiceDrawer } from './components/BrainVoiceDrawer';
import {
  readStoredAudioMode,
  readStoredWakeLock,
  VoiceAudioControls,
} from './components/VoiceAudioControls';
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
import { JarvisDashboard } from './components/JarvisDashboard';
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
  const [brainVoiceDrawerOpen, setBrainVoiceDrawerOpen] = useState(false);
  const [leftHudOpen, setLeftHudOpen] = useState(true);
  const [hudTheme, setHudTheme] = useState<'jarvis' | 'stark'>(() => {
    try {
      return localStorage.getItem('tricka4if_hud_theme_v1') === 'stark' ? 'stark' : 'jarvis';
    } catch {
      return 'jarvis';
    }
  });
  const applyHudTheme = useCallback((next: 'jarvis' | 'stark') => {
    setHudTheme(next);
    document.documentElement.setAttribute('data-hud', next);
    try {
      localStorage.setItem('tricka4if_hud_theme_v1', next);
    } catch {}
    window.dispatchEvent(new CustomEvent('tricka4if:hud-theme', { detail: next }));
  }, []);
  const [isHoldingTalk, setIsHoldingTalk] = useState(false);
  const holdTalkRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const holdTalkTextRef = useRef<string>('');
  const holdTalkActiveRef = useRef<boolean>(false);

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

  useEffect(() => {
    const onSpeed = (ev: Event) => {
      const next = Number((ev as CustomEvent<number>).detail);
      if (Number.isFinite(next) && next >= 0.75 && next <= 1.5) {
        setVoiceSpeed(next);
        voiceSpeedRef.current = next;
        if (audioElRef.current) {
          audioElRef.current.playbackRate = next;
        }
      }
    };
    window.addEventListener('tricka4if-voice-speed', onSpeed);
    return () => window.removeEventListener('tricka4if-voice-speed', onSpeed);
  }, []);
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
    if (lastSpeechEndedAtRef.current > 0 && sinceSpeech < 450) {
      if (recognitionRestartTimerRef.current) {
        window.clearTimeout(recognitionRestartTimerRef.current);
      }
      recognitionRestartTimerRef.current = window.setTimeout(() => {
        recognitionRestartTimerRef.current = null;
        startRecognitionLoop();
      }, Math.ceil(450 - sinceSpeech));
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
    rec.maxAlternatives = 5;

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
      if (bestConfidence > 0 && bestConfidence < 0.08 && clean.length < 3) {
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
        now - lastSpeechEndedAtRef.current < 450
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
      if (readStoredWakeLock()) {
        const activeP = getPersonaById(
          (() => {
            try {
              return localStorage.getItem('tricka4if_selected_persona_v1');
            } catch {
              return 'seraphina';
            }
          })()
        );
        const low = clean.toLowerCase();
        const wakeHit =
          low.includes(activeP.name.toLowerCase()) ||
          low.includes('শোনো') ||
          low.includes('হ্যালো') ||
          low.includes('হেই') ||
          low.includes('hey ') ||
          low.includes('hello ') ||
          low.includes('ক্লাস') ||
          low.includes('শুরু') ||
          low.includes('পরের ধাপ') ||
          low.includes('বুঝিয়ে') ||
          low.includes('নোটপ্যাড') ||
          low.includes('আবার বলো');
        if (!wakeHit) {
          setLiveCaption({
            speaker: 'listening',
            text: `লাইভ ভয়েস প্রস্তুত — সরাসরি কথা বলুন বা "${activeP.name}" বলে ডাকুন`,
          });
          return;
        }
      }
      pauseRecognition();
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
        }, 60);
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
        }, 180);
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

  const startHoldToTalk = useCallback(() => {
    if (holdTalkActiveRef.current || isSendingRef.current) return;
    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .webkitSpeechRecognition;
    if (!SpeechRecCtor) {
      pushNotification('ভয়েস সাপোর্ট নেই', 'এই ব্রাউজারে মাইক্রোফোন স্পিচ রিকগনিশন সাপোর্ট নেই।', 'warning');
      return;
    }
    if (isStoppedRef.current) {
      isStoppedRef.current = false;
      setIsStopped(false);
    }
    stopSpeaking();
    pauseRecognition();
    holdTalkActiveRef.current = true;
    holdTalkTextRef.current = '';
    setIsHoldingTalk(true);
    setVoiceState('Listening');
    setLiveCaption({ speaker: 'listening', text: 'বলুন... (ছেড়ে দিলে পাঠাবে)' });

    const rec = new SpeechRecCtor();
    rec.lang = voiceLangRef.current || 'bn-BD';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    let committed = '';
    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal) {
          committed += `${txt} `;
        } else {
          interim += `${txt} `;
        }
      }
      const combined = `${committed}${interim}`.trim();
      holdTalkTextRef.current = combined;
      if (combined) {
        setLiveCaption({ speaker: 'listening', text: combined });
      }
    };
    rec.onerror = () => {
      // Handled gracefully on release
    };
    rec.onend = () => {
      if (holdTalkRecRef.current === rec) {
        holdTalkRecRef.current = null;
      }
    };
    holdTalkRecRef.current = rec;
    try {
      rec.start();
    } catch {
      holdTalkActiveRef.current = false;
      setIsHoldingTalk(false);
    }
  }, [pauseRecognition, pushNotification, stopSpeaking]);

  const stopHoldToTalk = useCallback(() => {
    if (!holdTalkActiveRef.current) return;
    holdTalkActiveRef.current = false;
    setIsHoldingTalk(false);
    const rec = holdTalkRecRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore stop error
      }
      holdTalkRecRef.current = null;
    }
    window.setTimeout(() => {
      const captured = holdTalkTextRef.current.trim();
      holdTalkTextRef.current = '';
      if (captured.length >= 2) {
        void sendChatTurnRef.current(captured, false, 'torso', false, false, 'voice');
      } else {
        setLiveCaption(null);
        setVoiceState(voiceLiveRef.current && !isStoppedRef.current ? 'Listening' : 'Muted');
        if (voiceLiveRef.current && !isStoppedRef.current) {
          startRecognitionLoop();
        }
      }
    }, 240);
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
      utter.volume = readStoredAudioMode() === 'headphone' ? 0.72 : 1.0;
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
          utter.volume = readStoredAudioMode() === 'headphone' ? 0.72 : 1.0;
      utter.rate = voiceSpeedRef.current || 1.0;
          utter.onend = finishSegment;
          utter.onerror = finishSegment;
          window.speechSynthesis.speak(utter);
        };

        const el = audioElRef.current;
        if (el) {
          el.volume = readStoredAudioMode() === 'headphone' ? 0.65 : 1.0;
        }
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
    let everEnqueued = false;
    const enqueuedSet = new Set<string>();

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
              utter.volume = readStoredAudioMode() === 'headphone' ? 0.72 : 1.0;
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
      const dedupeKey = clean.toLowerCase().replace(/\s+/g, ' ').trim();
      if (enqueuedSet.has(dedupeKey)) return;
      enqueuedSet.add(dedupeKey);
      everEnqueued = true;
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
      if (!everEnqueued && !spokenAny && queue.length === 0 && trailingOrFullSpeech?.trim()) {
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

    return { myEpoch, enqueue, finishStream, abortStreamSpeech, hasQueuedAny: () => everEnqueued || spokenAny || queue.length > 0 };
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
        if (el) {
          el.volume = readStoredAudioMode() === 'headphone' ? 0.65 : 1.0;
        }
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
        setMessages((prev) => [
          ...prev,
          { id: `u-${Date.now()}`, role: 'user', content: `🎤 ${trimmed}` },
        ]);
      } else if (!isTouchReaction && !isProfileIntro && !isClassroomEntry) {
        setMessages((prev) => [
          ...prev,
          { id: `u-${Date.now()}`, role: 'user', content: trimmed },
        ]);
      }

      const streamMsgId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      let bubbleInserted = false;
      const ensureStreamBubble = (initialContent = '') => {
        if (isTouchReaction) return; // Never interrupt or skip an active class turn on avatar tap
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

      const activePersonaObj = (() => {
        try {
          return getPersonaById(localStorage.getItem('tricka4if_selected_persona_v1'));
        } catch {
          return getPersonaById('seraphina');
        }
      })();
      const requestBodyPayload = {
        message: trimmed,
        mode: modeRef.current,
        personaId: activePersonaObj.id,
        personaName: activePersonaObj.name,
        personaMood: `${activePersonaObj.mood} (${activePersonaObj.moodBn})`,
        personaPrompt: activePersonaObj.systemPrompt,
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
                if (isTouchReaction) {
                  const cleanCaption = visibleStream.replace(/```[\s\S]*$/g, '').trim();
                  if (cleanCaption) {
                    setLiveCaption({ speaker: 'tutor', text: cleanCaption });
                  }
                } else {
                  if (isVoiceTurn) {
                    const cleanCaption = visibleStream.replace(/```[\s\S]*$/g, '').trim();
                    if (cleanCaption) {
                      setLiveCaption({ speaker: 'tutor', text: cleanCaption.slice(0, 220) });
                    }
                  }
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
            window.setTimeout(() => {
              setLiveCaption((cur) => (cur?.text === data.reply ? null : cur));
            }, 4200);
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
        }
        {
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
    setCurriculum((prev) => ({
      ...prev,
      activeTopicIndex: nextIdx,
      classPhase: 'warmup',
      updatedAt: new Date().toISOString(),
    }));
    if (typeof nextTopic?.moduleLevel === 'number') {
      setCurrentLevel(nextTopic.moduleLevel);
    }
    try {
      localStorage.setItem('tricka4if_last_topic_index_v1', String(nextIdx));
    } catch {
      // Ignore storage error
    }
    void handleCurriculumAction(
      { action: 'select_topic', topicIndex: nextIdx, classPhase: 'warmup' },
      {
        title: `টপিক ${nextIdx + 1}/${total}`,
        message: `${nextTopic?.title || (delta < 0 ? 'পূর্ববর্তী টপিক' : 'পরবর্তী টপিক')} নির্বাচিত হয়েছে।`,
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
      groupLabel: 'ক্লাস ও স্টুডিও',
      items: [
        { id: 'classroom', label: 'AI ক্লাসরুম (3D Live)', icon: <Sparkles className="h-4 w-4" /> },
        { id: 'modules', label: 'সিলেবাস ও মডিউল', icon: <Layers className="h-4 w-4" />, count: String(totalTopicsCount) },
        { id: 'lab', label: 'নোটপ্যাড ও কোড ল্যাব', icon: <Code2 className="h-4 w-4" /> },
        { id: 'quiz', label: 'কুইজ ও প্রগ্রেস', icon: <Award className="h-4 w-4" /> },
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
    <div className="obsidian-shell-bg flex h-[100dvh] w-screen flex-col overflow-hidden text-slate-100">
      {/* TOP JARVIS CYBERPUNK COMMAND BAR */}
      <header
        className="relative z-30 shrink-0 border-b px-3 py-2 backdrop-blur-2xl sm:px-4"
        style={{ background: 'rgba(2, 6, 14, 0.92)', borderColor: 'var(--hud-border)' }}
      >
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => navigateToView('overview')}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <div className="hud-pill flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-hud text-xs font-extrabold">
              A4
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="truncate font-hud text-xs font-bold tracking-wider uppercase sm:text-sm"
                  style={{ color: 'var(--hud-primary)' }}
                >
                  TRICK A4IF · JARVIS HUD
                </span>
                <span className="hud-pill hidden rounded px-1.5 py-0.5 font-mono-hud text-[9.5px] xl:inline-block">
                  {xp} XP
                </span>
              </div>
              <p className="hidden truncate text-[10.5px] sm:block" style={{ color: 'var(--hud-muted)' }}>
                {curriculum.subjectName} · হ্যান্ডস-ফ্রি লাইভ ৩ডি টিউটর
              </p>
            </div>
          </button>

          {/* Desktop View Switcher */}
          <nav
            aria-label="Primary View Switcher"
            className="hidden items-center gap-0.5 rounded-lg border p-0.5 lg:inline-flex"
            style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.55)' }}
          >
            {(
              [
                { id: 'overview', label: 'ড্যাশবোর্ড' },
                { id: 'classroom', label: '৩ডি লাইভ ক্লাস' },
                { id: 'modules', label: 'সিলেবাস' },
                { id: 'lab', label: 'কোড ল্যাব' },
                { id: 'quiz', label: 'কুইজ' },
              ] as Array<{ id: AppView; label: string }>
            ).map((tab) => {
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateToView(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    active ? 'hud-pill' : 'text-slate-300 opacity-70 hover:opacity-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Right Action Controls */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Theme Switcher: JARVIS CYAN | STARK GOLD */}
            <div
              className="hidden items-center rounded-lg border p-0.5 sm:inline-flex"
              style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.5)' }}
            >
              <button
                type="button"
                onClick={() => applyHudTheme('jarvis')}
                className={`rounded-md px-2 py-1 font-hud text-[10px] font-bold transition ${
                  hudTheme === 'jarvis' ? 'hud-pill' : 'text-slate-300 opacity-65 hover:opacity-100'
                }`}
              >
                CYAN
              </button>
              <button
                type="button"
                onClick={() => applyHudTheme('stark')}
                className={`rounded-md px-2 py-1 font-hud text-[10px] font-bold transition ${
                  hudTheme === 'stark' ? 'hud-pill' : 'text-slate-300 opacity-65 hover:opacity-100'
                }`}
              >
                GOLD
              </button>
            </div>

            {/* Hands-Free Live Mic Quick Toggle */}
            <button
              type="button"
              onClick={() => {
                ensureAudioContext();
                unlockBrowserAudioGesture();
                if (activeView !== 'classroom') {
                  navigateToView('classroom');
                  if (!voiceLive || isStopped) {
                    handleVoiceToggle();
                  }
                } else {
                  handleVoiceToggle();
                }
              }}
              className={`btn-glossy inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition ${
                voiceLive && !isStopped ? 'hud-btn-core hud-live-pulse' : 'hud-pill'
              }`}
              title="হ্যান্ডস-ফ্রি লাইভ ভয়েস চালু/বন্ধ করুন"
            >
              {voiceLive && !isStopped ? (
                <Mic className="h-3.5 w-3.5" />
              ) : (
                <MicOff className="h-3.5 w-3.5" />
              )}
              <span>{voiceLive && !isStopped ? 'LIVE: ON' : 'LIVE MIC'}</span>
            </button>

            <button
              type="button"
              onClick={() => setBrainVoiceDrawerOpen(true)}
              className="btn-glossy hud-pill hidden h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold md:inline-flex"
              title="ব্রেন, চরিত্র ও ভয়েস সেটিংস"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>ব্রেন ও ভয়েস</span>
            </button>

            <div className="hidden xl:block">
              <HeaderStudyTimerReadout
                classStarted={classStarted}
                statsRef={studyStatsRef}
                listenersRef={studyTickListenersRef}
              />
            </div>

            {onBackToAdmin && (
              <button
                type="button"
                onClick={onBackToAdmin}
                className="btn-glossy inline-flex h-8 items-center gap-1 rounded-lg border border-indigo-400/40 bg-indigo-500/20 px-2 text-[11px] font-bold text-indigo-100 hover:bg-indigo-500/30"
                title="অ্যাডমিন প্যানেল"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-300" />
                <span className="hidden sm:inline">অ্যাডমিন</span>
              </button>
            )}

            {/* Organized Account & Quick Command Dropdown */}
            <div ref={headerMenuRef} className="relative shrink-0">
              <button
                type="button"
                aria-expanded={headerMenuOpen}
                aria-haspopup="menu"
                onClick={() => setHeaderMenuOpen((v) => !v)}
                className="btn-glossy inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.06]"
                style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.45)' }}
              >
                <UserCheck className="h-3.5 w-3.5" style={{ color: 'var(--hud-primary)' }} />
                <span className="hidden sm:inline">মেনু</span>
                <ChevronDown
                  className={`h-3 w-3 text-slate-400 transition-transform ${
                    headerMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {headerMenuOpen && (
                <div
                  role="menu"
                  className="hud-card absolute right-0 top-[40px] z-50 w-64 p-2 shadow-2xl"
                  style={{ background: 'rgba(4, 10, 20, 0.98)' }}
                >
                  <div className="mb-1 flex items-center justify-between rounded-xl px-3 py-2 text-[11px] hud-pill">
                    <span className="truncate font-semibold">{studentName}</span>
                    <span className="shrink-0 font-mono-tabular font-bold">
                      {authUser.isLifetime ? 'Lifetime' : `${authUser.remainingDays ?? 0} দিন`}
                    </span>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      applyHudTheme(hudTheme === 'jarvis' ? 'stark' : 'jarvis');
                    }}
                    className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
                  >
                    <span>থিম পরিবর্তন</span>
                    <span className="font-hud text-[10px]" style={{ color: 'var(--hud-primary)' }}>
                      {hudTheme === 'stark' ? 'GOLD → CYAN' : 'CYAN → GOLD'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setBrainVoiceDrawerOpen(true);
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: 'var(--hud-primary)' }} />
                    <span>ব্রেন, চরিত্র ও ভয়েস</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setStudentApiModalOpen(true);
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
                  >
                    <KeyRound className="h-3.5 w-3.5" style={{ color: 'var(--hud-primary)' }} />
                    <span>নিজস্ব AI API কানেক্ট</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setOnboardingStep(studentProfile?.onboarded ? 'iq_offer' : 'profile');
                      setOnboardingOpen(true);
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
                  >
                    <UserCheck className="h-3.5 w-3.5" style={{ color: 'var(--hud-primary)' }} />
                    <span>প্রোফাইল ও IQ চেক</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setPaletteOpen(true);
                    }}
                    className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
                  >
                    <span className="flex items-center gap-2">
                      <Search className="h-3.5 w-3.5" style={{ color: 'var(--hud-primary)' }} />
                      <span>Quick Command</span>
                    </span>
                    <kbd className="rounded border border-white/[0.12] bg-black/50 px-1.5 py-0.5 font-mono-tabular text-[10px] text-slate-400">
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
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-indigo-200 hover:bg-indigo-500/15"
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
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>লগআউট</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Shell */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Main Active View Container */}
        <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden pb-[62px] lg:pb-0">
          {/* VIEW 1: JARVIS CYBERPUNK COMMAND DASHBOARD */}
          {activeView === 'overview' && (
            <JarvisDashboard
              studentName={studentName}
              personaName={(() => {
                try {
                  return getPersonaById(localStorage.getItem('tricka4if_selected_persona_v1')).name || 'ARIA';
                } catch {
                  return 'ARIA';
                }
              })()}
              subjectName={curriculum.subjectName}
              activeTopicTitle={activeTopic?.title || ''}
              activeTopicIndex={curriculum.activeTopicIndex}
              totalTopicsCount={totalTopicsCount}
              xp={xp}
              streakDays={streakDays}
              completedModules={completedModules}
              modules={HTML5_MODULES}
              hudTheme={hudTheme}
              voiceLive={voiceLive}
              isStopped={isStopped}
              recentLogs={notifHistory.map((n) => ({
                id: n.id,
                title: n.title,
                message: n.message,
                timestamp: n.timestamp,
              }))}
              onToggleHudTheme={() => applyHudTheme(hudTheme === 'jarvis' ? 'stark' : 'jarvis')}
              onResumeClass={() => navigateToView('classroom')}
              onOpenBrain={() => setBrainVoiceDrawerOpen(true)}
              onOpenNotepad={() => {
                setNotepadOpen(true);
                navigateToView('classroom');
              }}
              onLaunchModule={(mod) => {
                navigateToView('classroom');
                ensureAudioContext();
                unlockBrowserAudioGesture();
                if (!voiceLive || isStopped) {
                  setVoiceLive(true);
                  voiceLiveRef.current = true;
                }
                sendChatTurn(mod.prompt, false);
              }}
              onOpenQuiz={() => navigateToView('quiz')}
              onStartLiveVoice={() => {
                ensureAudioContext();
                unlockBrowserAudioGesture();
                navigateToView('classroom');
                if (isStoppedRef.current) {
                  resumeLiveSession();
                } else {
                  setVoiceLive(true);
                  voiceLiveRef.current = true;
                  setVoiceState('Listening');
                  startRecognitionLoop();
                }
              }}
            />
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

          {/* VIEW 3: JARVIS CYBERPUNK HUD — FULL-CENTER 3D ANIME CLASS PANEL (EXACT VIEW B REPLACEMENT) */}
          <div
            className={
              activeView === 'classroom'
                ? 'relative flex min-h-0 flex-1 overflow-hidden hud-scanlines'
                : 'hidden'
            }
            style={{ background: 'var(--hud-stage-bg)' }}
          >
            {/* LAYER 1: FULLSCREEN 3D ANIME CHARACTER & HOLOGRAM PEDESTAL */}
            <div className="absolute inset-0 z-0 flex">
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
                fullScreen={true}
              />
            </div>

            {/* LAYER 2: ROTATING SVG ARC-REACTOR RETICLE BEHIND CHARACTER */}
            <div className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center overflow-hidden opacity-40">
              <svg className="h-[420px] w-[420px] sm:h-[540px] sm:w-[540px] hud-spin-slow" viewBox="0 0 400 400" fill="none">
                <circle cx="200" cy="200" r="184" stroke="var(--hud-primary)" strokeWidth="1" strokeDasharray="12 8 3 8" opacity="0.65" />
                <circle cx="200" cy="200" r="158" stroke="var(--hud-secondary)" strokeWidth="1.5" strokeDasharray="48 16" opacity="0.45" />
                <circle cx="200" cy="200" r="132" stroke="var(--hud-primary)" strokeWidth="0.8" strokeDasharray="4 6" opacity="0.7" />
              </svg>
              <svg className="absolute h-[320px] w-[320px] sm:h-[420px] sm:w-[420px] hud-spin-rev" viewBox="0 0 400 400" fill="none">
                <circle cx="200" cy="200" r="170" stroke="var(--hud-primary)" strokeWidth="2" strokeDasharray="22 70 10 40" opacity="0.55" />
              </svg>
            </div>

            {/* LAYER 4: TOP FLOATING JARVIS TELEMETRY BAR */}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 pt-3 sm:px-4">
              <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateToView('overview')}
                  className="btn-glossy hud-pill rounded-lg px-2.5 py-1.5 font-mono-hud text-[10.5px] font-bold"
                >
                  ← ড্যাশবোর্ড
                </button>
                <div className="hud-glass flex items-center gap-2 px-3 py-1.5">
                  <span
                    className="h-2 w-2 rounded-full animate-pulse"
                    style={{ background: 'var(--hud-primary)', boxShadow: '0 0 10px var(--hud-primary)' }}
                  />
                  <span className="font-hud text-[10.5px] font-bold tracking-widest uppercase text-white">
                    {(getPersonaById(localStorage.getItem('tricka4if_selected_persona_v1')).name || 'ARIA').toUpperCase()} · MK-85
                  </span>
                  <span className="hidden font-mono-hud text-[10px] opacity-65 sm:inline">| 3D GLB READY</span>
                </div>
                <button
                  type="button"
                  onClick={() => openClassSetup('topics')}
                  className="hud-glass hidden items-center gap-1.5 px-3 py-1.5 font-mono-hud text-[10.5px] hover:opacity-90 sm:flex"
                  title="বিষয় বা টপিক বদলান"
                >
                  <span style={{ color: 'var(--hud-muted)' }}>TOPIC:</span>
                  <span className="max-w-[200px] truncate font-semibold text-white">
                    {curriculum.subjectId === 'html5'
                      ? `${currentModuleObj.code} / ${activeTopic?.title || currentModuleObj.title}`
                      : `${String(curriculum.activeTopicIndex + 1).padStart(2, '0')} / ${activeTopic?.title || curriculum.subjectName}`}
                  </span>
                </button>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setLeftHudOpen((v) => !v)}
                  className={`hud-glass px-2.5 py-1.5 font-mono-hud text-[10.5px] font-semibold transition hover:opacity-90 ${
                    leftHudOpen ? '' : 'opacity-65'
                  }`}
                >
                  সিলেবাস HUD
                </button>
                <button
                  type="button"
                  onClick={() => setChatHidden((v) => !v)}
                  className={`hud-glass px-2.5 py-1.5 font-mono-hud text-[10.5px] font-semibold transition hover:opacity-90 ${
                    !chatHidden ? '' : 'opacity-65'
                  }`}
                >
                  চ্যাট ও নোট
                </button>
                <button
                  type="button"
                  onClick={() => setBrainVoiceDrawerOpen(true)}
                  className="btn-glossy hud-pill rounded-lg px-2.5 py-1.5 font-mono-hud text-[10.5px] font-bold"
                >
                  ব্রেন ও ভয়েস
                </button>
              </div>
            </div>

            {/* LAYER 5: FLOATING LEFT JARVIS TELEMETRY & 4-STEP CLASS PROTOCOL */}
            {leftHudOpen && (
              <aside className="pointer-events-auto absolute bottom-32 left-3 top-14 z-10 hidden w-[256px] flex-col gap-3 lg:flex sm:left-4">
                {/* Live Neural Telemetry */}
                <div className="hud-glass space-y-2.5 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-hud text-[10px] tracking-widest uppercase" style={{ color: 'var(--hud-primary)' }}>
                      NEURAL SYNC
                    </span>
                    <span className="font-mono-hud text-[10px] font-bold text-white">
                      {Math.max(12, Math.round((completedTopicsCount / Math.max(1, totalTopicsCount)) * 100))}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border p-2" style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.38)' }}>
                      <div className="font-mono-hud text-[9px] uppercase" style={{ color: 'var(--hud-muted)' }}>XP LEVEL</div>
                      <div className="mt-0.5 font-hud text-sm font-bold text-white">{xp} XP</div>
                    </div>
                    <div className="rounded-lg border p-2" style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.38)' }}>
                      <div className="font-mono-hud text-[9px] uppercase" style={{ color: 'var(--hud-muted)' }}>MODULE</div>
                      <div className="mt-0.5 font-hud text-sm font-bold text-white">
                        {String(curriculum.activeTopicIndex + 1).padStart(2, '0')} / {String(totalTopicsCount).padStart(2, '0')}
                      </div>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(12, Math.round((completedTopicsCount / Math.max(1, totalTopicsCount)) * 100))}%`,
                        background: 'linear-gradient(90deg, var(--hud-primary), var(--hud-secondary))',
                      }}
                    />
                  </div>
                </div>

                {/* 4 Real Active Class Steps */}
                <div className="hud-glass flex flex-1 flex-col space-y-2 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-hud text-[10px] tracking-widest uppercase" style={{ color: 'var(--hud-primary)' }}>
                      CLASS PROTOCOL
                    </span>
                    <span className="font-mono-hud text-[9.5px]" style={{ color: 'var(--hud-muted)' }}>LIVE</span>
                  </div>
                  <div className="flex-1 space-y-1.5 overflow-y-auto">
                    {CLASS_PHASES.map((phase, pIdx) => {
                      const isActive = curriculum.classPhase === phase.id;
                      const stepLabels = [
                        '০১ · মাইন্ডসেট ও ধারণা',
                        '০২ · লাইভ কোড উদাহরণ',
                        '০৩ · প্র্যাকটিস চ্যালেঞ্জ',
                        '০৪ · কুইজ ও চেকপয়েন্ট',
                      ];
                      return (
                        <button
                          key={phase.id}
                          type="button"
                          disabled={updatingCurriculum}
                          onClick={() => {
                            ensureAudioContext();
                            unlockBrowserAudioGesture();
                            void handleCurriculumAction({
                              action: 'set_phase',
                              classPhase: phase.id as ClassPhase,
                            }).then(() => {
                              if (!isSendingRef.current) {
                                const topicTitle = activeTopic?.title || curriculum.subjectName;
                                const phasePrompt =
                                  phase.id === 'warmup'
                                    ? `"${topicTitle}" — এই টপিকটা একটা ছোট্ট সহজ গল্প দিয়ে শুরু করো`
                                    : phase.id === 'core'
                                      ? `"${topicTitle}" — এর মূল ধারণা ও লাইভ কোড উদাহরণ সহজ বাংলায় বুঝিয়ে দাও`
                                      : phase.id === 'recall'
                                        ? `"${topicTitle}" — একটা প্র্যাকটিস চ্যালেঞ্জ দিয়ে আমার মনে থাকা যাচাই করো`
                                        : `"${topicTitle}" — একটা ছোট কুইজ ও চেকপয়েন্ট দাও`;
                                sendChatTurn(phasePrompt, false);
                              }
                            });
                          }}
                          className={`w-full rounded-lg px-3 py-2 text-left text-xs transition disabled:opacity-50 ${
                            isActive ? 'hud-pill font-semibold' : 'border font-medium text-slate-200 hover:bg-white/[0.06]'
                          }`}
                          style={
                            isActive
                              ? undefined
                              : { borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.32)' }
                          }
                        >
                          {stepLabels[pIdx] || phase.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotepadOpen((v) => !v)}
                    className="btn-glossy hud-pill w-full rounded-lg py-2 text-xs font-bold hover:opacity-90"
                  >
                    &lt;/&gt; লাইভ কোড নোটপ্যাড
                  </button>
                </div>
              </aside>
            )}

            {/* LAYER 6: FLOATING RIGHT JARVIS CHAT & LIVE NOTEPAD HUD */}
            {!chatHidden && (
              <aside className="pointer-events-auto absolute bottom-32 right-3 top-14 z-10 flex w-[calc(100%-1.5rem)] max-w-[330px] flex-col gap-2.5 sm:right-4">
                <div className="hud-glass flex min-h-0 flex-1 flex-col p-3.5">
                  <div
                    className="mb-2.5 flex items-center justify-between border-b pb-2"
                    style={{ borderColor: 'var(--hud-border)' }}
                  >
                    <span className="font-hud text-[10px] tracking-widest uppercase" style={{ color: 'var(--hud-primary)' }}>
                      LIVE TRANSCRIPT
                    </span>
                    <span className="hud-pill rounded px-2 py-0.5 font-mono-hud text-[9.5px] font-bold">
                      {isSending ? 'THINKING' : isSpeaking ? 'SPEAKING' : voiceLive && !isStopped ? 'LISTENING' : 'STANDBY'}
                    </span>
                  </div>

                  {/* Collapsible Live Code Snippet */}
                  {notepadOpen && (
                    <div
                      className="mb-2.5 max-h-36 overflow-auto rounded-lg border p-2.5 font-mono-hud text-[10.5px] leading-relaxed"
                      style={{
                        borderColor: 'var(--hud-border)',
                        background: 'rgba(0,0,0,0.68)',
                        color: 'var(--hud-primary)',
                      }}
                    >
                      <pre className="whitespace-pre-wrap break-words">
                        {notepadDraft || latestHtmlCode || '<main class="jarvis-grid">\n  <article>Semantic HTML5</article>\n</main>'}
                      </pre>
                    </div>
                  )}

                  {/* Chat Stream */}
                  <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
                    {messages.length === 0 && (
                      <div
                        className="rounded-xl border p-2.5 text-xs leading-relaxed text-slate-200"
                        style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.45)' }}
                      >
                        <div className="mb-1 font-mono-hud text-[9.5px] uppercase" style={{ color: 'var(--hud-primary)' }}>
                          AI MENTOR
                        </div>
                        স্বাগতম {studentName}! Jarvis HUD অনলাইন। নিচের **LIVE: ON** দিয়ে সরাসরি কথা বলো অথবা বামপাশের ক্লাস প্রোটোকলে ক্লিক করো।
                      </div>
                    )}
                    {messages.map((msg) => {
                      const isUser = msg.role === 'user';
                      return (
                        <div
                          key={msg.id}
                          className={
                            isUser
                              ? 'hud-pill ml-auto max-w-[88%] rounded-xl p-2.5 text-xs leading-relaxed'
                              : 'rounded-xl border p-2.5 text-xs leading-relaxed text-slate-100'
                          }
                          style={
                            isUser
                              ? undefined
                              : { borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.48)' }
                          }
                        >
                          <div
                            className="mb-1 font-mono-hud text-[9.5px] uppercase"
                            style={{ color: isUser ? undefined : 'var(--hud-primary)', opacity: isUser ? 0.8 : 1 }}
                          >
                            {isUser ? 'YOU' : 'AI MENTOR'}
                          </div>
                          <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                          {!isUser && msg.text && (
                            <button
                              type="button"
                              onClick={() => {
                                ensureAudioContext();
                                unlockBrowserAudioGesture();
                                speakText(msg.text, voiceLang);
                              }}
                              className="mt-1.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-hud text-[9.5px] opacity-75 hover:opacity-100"
                              style={{ color: 'var(--hud-primary)' }}
                            >
                              <Volume2 className="h-3 w-3" />
                              <span>শুনুন</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <div ref={chatBottomRef} />
                  </div>
                </div>
              </aside>
            )}

            {/* LAYER 7: BOTTOM CENTER FLOATING VOICE ASSISTANT COMMAND DOCK */}
            <div className="pointer-events-auto absolute bottom-3 left-3 right-3 z-20 flex flex-col items-center gap-2 sm:bottom-3.5">
              {/* Live Subtitle Strip right below Character */}
              <div className="hud-glass flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-1.5">
                <div className="min-w-0 flex-1 truncate text-xs text-slate-100">
                  <span className="mr-1.5 font-mono-hud text-[10px] font-bold uppercase" style={{ color: 'var(--hud-primary)' }}>
                    LIVE:
                  </span>
                  <span>
                    {liveCaption?.text ||
                      (voiceLive && !isStopped
                        ? 'সরাসরি কথা বলো — আমি শুনছি...'
                        : 'LIVE বাটনে চাপ দিয়ে হ্যান্ডস-ফ্রি কথা বলা শুরু করো।')}
                  </span>
                </div>
                <span className="hidden shrink-0 font-mono-hud text-[9.5px] uppercase sm:inline" style={{ color: 'var(--hud-muted)' }}>
                  {voiceState}
                </span>
              </div>

              {/* Floating Hands-Free Voice & Chat Command Bar */}
              <form
                onSubmit={handleSubmitForm}
                className="hud-glass flex w-full max-w-2xl items-center gap-2 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    ensureAudioContext();
                    unlockBrowserAudioGesture();
                    handleVoiceToggle();
                  }}
                  className={`btn-glossy inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    voiceLive && !isStopped ? 'hud-btn-core hud-live-pulse' : 'hud-pill'
                  }`}
                  title="এক ক্লিকে হ্যান্ডস-ফ্রি লাইভ ভয়েস চালু/বন্ধ করুন"
                >
                  {voiceLive && !isStopped ? <Mic className="h-3.5 w-3.5 animate-pulse" /> : <MicOff className="h-3.5 w-3.5" />}
                  <span>{voiceLive && !isStopped ? 'LIVE: ON' : 'LIVE'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    ensureAudioContext();
                    unlockBrowserAudioGesture();
                    if (isStopped) resumeLiveSession();
                    else stopAllActivity();
                  }}
                  className={`shrink-0 rounded-xl border px-2.5 py-2 font-mono-hud text-[10.5px] font-bold transition ${
                    isStopped
                      ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                  }`}
                  title={isStopped ? 'আবার চালু করুন' : 'কথা থামান'}
                >
                  {isStopped ? 'RESUME' : 'STOP'}
                </button>

                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="কমান্ড বা প্রশ্ন লিখুন..."
                  className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-xs outline-none placeholder:opacity-50"
                  style={{ color: 'var(--hud-text)' }}
                />

                <button
                  type="submit"
                  disabled={isSending || !inputText.trim()}
                  className="btn-glossy hud-pill shrink-0 rounded-xl px-3.5 py-2 font-hud text-[11px] font-bold hover:opacity-90 disabled:opacity-40"
                >
                  SEND
                </button>
              </form>
            </div>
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
      <audio ref={audioElRef} crossOrigin="anonymous" className="hidden" onPlay={(e) => { e.currentTarget.volume = readStoredAudioMode() === "headphone" ? 0.65 : 1.0; }} />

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

      {/* Unified Brain, Persona, Voice & 3D Camera Slide-Over Drawer */}
      <BrainVoiceDrawer
        open={brainVoiceDrawerOpen}
        onClose={() => setBrainVoiceDrawerOpen(false)}
        mode={mode}
        onModeChange={handleModeChange}
        brainConfig={brainConfig}
        savingBrain={savingBrain}
        onSaveBrainConfig={(nextDraft) => {
          setBrainDraft(nextDraft);
          void handleSaveBrainConfig(nextDraft);
        }}
        onOpenCustomPrompt={() => {
          setBrainDraft(brainConfig);
          setBrainModalOpen(true);
        }}
        onOpenClassSetup={() => openClassSetup('subjects')}
        voiceLang={voiceLang}
        onVoiceLangChange={handleVoiceLangChange}
        recognitionLangs={RECOGNITION_LANGS}
        cameraActive={cameraActive}
        onToggleCamera={() => setCameraActive((v) => !v)}
        onExportPdf={handleExportNotesAndChatPdf}
        globalModelMeta={globalModelMeta}
        modelLocked={modelLocked}
        onToggleModelLock={handleToggleModelLock}
      />

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t px-1.5 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden"
        style={{ background: 'rgba(2, 6, 14, 0.96)', borderColor: 'var(--hud-border)' }}
      >
        {(
          [
            { id: 'overview', label: 'ড্যাশবোর্ড', icon: <LayoutDashboard className="h-4 w-4" /> },
            { id: 'classroom', label: 'লাইভ', icon: <Sparkles className="h-4 w-4" /> },
            { id: 'modules', label: 'সিলেবাস', icon: <Layers className="h-4 w-4" /> },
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
              className={`flex min-h-[42px] min-w-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-semibold transition ${
                active ? 'hud-pill font-bold' : 'text-slate-400'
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
      initialView="overview"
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
