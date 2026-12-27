import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Code2,
  Cpu,
  Flame,
  Mic,
  Play,
  Search,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import type { Html5Module } from '../types';

export interface DashboardLogItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
}

interface DailyMission {
  id: string;
  title: string;
  subtitle: string;
  xpLabel: string;
}

const DEFAULT_MISSIONS: DailyMission[] = [
  {
    id: 'voice-live',
    title: 'লাইভ ভয়েস সেশন শুরু করো',
    subtitle: 'হ্যান্ডস-ফ্রি Live Mic চালু করে ৩ডি টিউটরের সাথে কথা বলো',
    xpLabel: '+30 XP',
  },
  {
    id: 'active-topic',
    title: 'চলমান মডিউলের ধারণা সম্পন্ন করো',
    subtitle: 'ক্লাসরুমের ৪-ধাপের প্রোটোকল দিয়ে টপিকটি রিভিশন দাও',
    xpLabel: '+50 XP',
  },
  {
    id: 'code-lab',
    title: 'কোড ল্যাবে একটি HTML5 প্র্যাকটিস রান করো',
    subtitle: 'লাইভ নোটপ্যাডে কোড লিখে আউটপুট চেক করো',
    xpLabel: '+40 XP',
  },
  {
    id: 'quiz-check',
    title: 'একটি কুইজ চেকপয়েন্ট ক্লিয়ার করো',
    subtitle: 'মাস্টারি স্কোর ও স্ট্রিক বজায় রাখো',
    xpLabel: '+60 XP',
  },
];

const MISSIONS_STORAGE_KEY = 'tricka4if_jarvis_missions_v1';

interface JarvisDashboardProps {
  studentName: string;
  personaName: string;
  subjectName: string;
  activeTopicTitle: string;
  activeTopicIndex: number;
  totalTopicsCount: number;
  xp: number;
  streakDays: number;
  completedModules: number[];
  modules: Html5Module[];
  hudTheme: 'jarvis' | 'stark';
  voiceLive: boolean;
  isStopped: boolean;
  recentLogs: DashboardLogItem[];
  onToggleHudTheme: () => void;
  onResumeClass: () => void;
  onOpenBrain: () => void;
  onOpenNotepad: () => void;
  onLaunchModule: (mod: Html5Module) => void;
  onOpenQuiz: () => void;
  onStartLiveVoice: () => void;
}

export const JarvisDashboard: React.FC<JarvisDashboardProps> = ({
  studentName,
  personaName,
  subjectName,
  activeTopicTitle,
  activeTopicIndex,
  totalTopicsCount,
  xp,
  streakDays,
  completedModules,
  modules,
  hudTheme,
  voiceLive,
  isStopped,
  recentLogs,
  onToggleHudTheme,
  onResumeClass,
  onOpenBrain,
  onOpenNotepad,
  onLaunchModule,
  onOpenQuiz,
  onStartLiveVoice,
}) => {
  const [chartRange, setChartRange] = useState<'week' | 'month'>('week');
  const [moduleQuery, setModuleQuery] = useState('');
  const [moduleFilter, setModuleFilter] = useState<'all' | 'active' | 'done' | 'pending'>('all');

  const [doneMissions, setDoneMissions] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(MISSIONS_STORAGE_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  const toggleMission = (id: string) => {
    setDoneMissions((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        localStorage.setItem(MISSIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const level = Math.max(1, Math.floor(xp / 150) + 1);
  const nextLevelXp = level * 150;
  const levelProgress = Math.min(100, Math.round(((xp % 150) / 150) * 100));
  const remainingXp = Math.max(0, nextLevelXp - xp);

  const totalModulesCount = modules.length || 12;
  const completedCount = completedModules.length;
  const completedPct = Math.round((completedCount / Math.max(1, totalModulesCount)) * 100);
  const masteryPct = Math.min(100, Math.max(72, 72 + completedCount * 2 + Math.min(12, streakDays)));

  const activeModuleLevel = useMemo(() => {
    const firstPending = modules.find((m) => !completedModules.includes(m.level));
    return firstPending ? firstPending.level : modules[0]?.level ?? 0;
  }, [completedModules, modules]);

  const filteredModules = useMemo(() => {
    const q = moduleQuery.trim().toLowerCase();
    return modules.filter((m) => {
      const isDone = completedModules.includes(m.level);
      const isActive = !isDone && m.level === activeModuleLevel;
      if (moduleFilter === 'done' && !isDone) return false;
      if (moduleFilter === 'active' && !isActive) return false;
      if (moduleFilter === 'pending' && (isDone || isActive)) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.topic.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [activeModuleLevel, completedModules, moduleFilter, moduleQuery, modules]);

  const chartData = useMemo(() => {
    const base = Math.max(25, Math.round(xp / 8));
    if (chartRange === 'week') {
      return [
        { label: 'শনি', value: Math.round(base * 0.55) },
        { label: 'রবি', value: Math.round(base * 0.85) },
        { label: 'সোম', value: Math.round(base * 0.72) },
        { label: 'মঙ্গল', value: Math.round(base * 1.15) },
        { label: 'বুধ', value: Math.round(base * 0.92) },
        { label: 'বৃহঃ', value: Math.round(base * 1.28) },
        { label: 'আজ', value: Math.max(30, Math.round(base * 1.4)) },
      ];
    }
    return [
      { label: 'সপ্তাহ ১', value: Math.round(base * 2.1) },
      { label: 'সপ্তাহ ২', value: Math.round(base * 2.75) },
      { label: 'সপ্তাহ ৩', value: Math.round(base * 3.15) },
      { label: 'চলমান', value: Math.max(60, Math.round(base * 3.6)) },
    ];
  }, [chartRange, xp]);

  const maxChartValue = Math.max(1, ...chartData.map((d) => d.value));

  const displayLogs: DashboardLogItem[] =
    recentLogs.length > 0
      ? recentLogs.slice(0, 5)
      : [
          {
            id: 'boot-1',
            title: 'JARVIS HUD ACTIVE',
            message: `${subjectName} — লাইভ ভয়েস ও ৩ডি অ্যানিমে স্টেজ প্রস্তুত`,
            timestamp: 'LIVE',
          },
          {
            id: 'boot-2',
            title: 'VOICE ENGINE',
            message: voiceLive && !isStopped ? 'হ্যান্ডস-ফ্রি Live Mic সক্রিয়' : 'এক ক্লিকে Live Mic শুরু করতে প্রস্তুত',
            timestamp: 'READY',
          },
          {
            id: 'boot-3',
            title: 'NEURAL PROGRESS',
            message: `${completedCount}/${totalModulesCount} মডিউল সম্পন্ন · মোট ${xp} XP`,
            timestamp: 'SYNCED',
          },
        ];

  return (
    <div className="relative flex-1 overflow-y-auto hud-scanlines">
      {/* Subtle Rotating Arc-Reactor HUD Reticle in Background */}
      <div className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden opacity-25">
        <svg className="h-[520px] w-[520px] sm:h-[640px] sm:w-[640px] hud-spin-slow" viewBox="0 0 400 400" fill="none">
          <circle cx="200" cy="200" r="184" stroke="var(--hud-primary)" strokeWidth="1" strokeDasharray="12 8 3 8" opacity="0.65" />
          <circle cx="200" cy="200" r="158" stroke="var(--hud-secondary)" strokeWidth="1.5" strokeDasharray="48 16" opacity="0.45" />
          <circle cx="200" cy="200" r="132" stroke="var(--hud-primary)" strokeWidth="0.8" strokeDasharray="4 6" opacity="0.7" />
        </svg>
        <svg className="absolute h-[400px] w-[400px] sm:h-[490px] sm:w-[490px] hud-spin-rev" viewBox="0 0 400 400" fill="none">
          <circle cx="200" cy="200" r="170" stroke="var(--hud-primary)" strokeWidth="2" strokeDasharray="22 70 10 40" opacity="0.55" />
        </svg>
      </div>

      <div className="relative z-10 mx-auto max-w-[1440px] space-y-5 p-4 pb-8 sm:p-6">
        {/* HERO COMMAND BANNER */}
        <section className="hud-glass p-4 sm:p-6">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="min-w-0 flex-1 space-y-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="hud-pill inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono-hud text-[10px] font-semibold">
                  <span
                    className="h-1.5 w-1.5 rounded-full animate-pulse"
                    style={{ background: 'var(--hud-primary)' }}
                  />
                  <span>{personaName.toUpperCase()} · MK-85 ONLINE</span>
                </span>
                <span
                  className="rounded-md border px-2.5 py-1 font-hud text-[10px] font-bold"
                  style={{ borderColor: 'var(--hud-border)', color: 'var(--hud-muted)' }}
                >
                  LEVEL {String(level).padStart(2, '0')} · CYBER ARCHITECT
                </span>
                <span
                  className="rounded-md border px-2.5 py-1 font-mono-hud text-[10px]"
                  style={{ borderColor: 'var(--hud-border)', color: 'var(--hud-primary)' }}
                >
                  {voiceLive && !isStopped ? 'LIVE MIC: ON' : 'LIVE MIC: STANDBY'}
                </span>
              </div>

              <div>
                <h2 className="text-lg font-bold tracking-tight text-white sm:text-2xl">
                  স্বাগতম, <span style={{ color: 'var(--hud-primary)' }}>{studentName}</span> — আজকের লার্নিং কমান্ড সেন্টার
                </h2>
                <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--hud-muted)' }}>
                  চলমান টপিক:{' '}
                  <strong className="text-white">
                    {subjectName} · {activeTopicTitle || `টপিক ${activeTopicIndex + 1}`}
                  </strong>{' '}
                  — পরের লেভেল আনলক করতে <span style={{ color: 'var(--hud-primary)' }}>{remainingXp} XP</span> বাকি।
                </p>
              </div>

              {/* XP Progress Bar */}
              <div className="max-w-xl space-y-1.5">
                <div className="flex items-center justify-between font-mono-hud text-[11px]">
                  <span style={{ color: 'var(--hud-primary)' }}>NEURAL MASTERY PROGRESS</span>
                  <span className="text-slate-200">
                    {xp} / {nextLevelXp} XP ({levelProgress}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(8, levelProgress)}%`,
                      background: 'linear-gradient(90deg, var(--hud-primary), var(--hud-secondary))',
                    }}
                  />
                </div>
              </div>

              {/* Primary CTAs */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onStartLiveVoice}
                  className="btn-glossy hud-btn-core inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold sm:text-sm"
                >
                  <Mic className="h-4 w-4" />
                  <span>লাইভ ৩ডি ক্লাস শুরু করো</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenBrain}
                  className="btn-glossy hud-pill inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                >
                  <Cpu className="h-4 w-4" />
                  <span>ব্রেন ও ভয়েস কোর</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenNotepad}
                  className="btn-glossy inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold text-slate-100 hover:bg-white/[0.06]"
                  style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.42)' }}
                >
                  <Code2 className="h-4 w-4" style={{ color: 'var(--hud-primary)' }} />
                  <span>লাইভ কোড নোটপ্যাড</span>
                </button>
              </div>
            </div>

            {/* Right Hologram Core Preview */}
            <button
              type="button"
              onClick={onResumeClass}
              className="group relative hidden h-40 w-40 shrink-0 flex-col items-center justify-center overflow-hidden rounded-2xl border transition hover:scale-[1.02] md:flex lg:h-44 lg:w-44"
              style={{
                borderColor: 'var(--hud-border)',
                background: 'radial-gradient(circle at 50% 45%, var(--hud-soft), rgba(0,0,0,0.75))',
              }}
              title="৩ডি লাইভ স্টেজে যান"
            >
              <svg className="h-28 w-28 hud-spin-slow opacity-90" viewBox="0 0 120 120" fill="none">
                <circle cx="60" cy="60" r="52" stroke="var(--hud-primary)" strokeWidth="1.5" strokeDasharray="10 6" />
                <circle cx="60" cy="60" r="38" stroke="var(--hud-secondary)" strokeWidth="2" strokeDasharray="24 10" />
                <circle cx="60" cy="60" r="22" stroke="var(--hud-primary)" strokeWidth="1.5" />
                <circle cx="60" cy="60" r="9" fill="var(--hud-primary)" opacity="0.9" />
              </svg>
              <span className="hud-pill absolute bottom-2.5 inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-hud text-[9.5px] font-bold">
                <Play className="h-2.5 w-2.5" />
                3D TUTOR READY
              </span>
            </button>
          </div>
        </section>

        {/* 4 TELEMETRY KPI CARDS */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="hud-card p-3.5 sm:p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono-hud text-[10px] uppercase" style={{ color: 'var(--hud-muted)' }}>
                মোট XP পয়েন্ট
              </span>
              <span className="hud-pill inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-hud text-[10px]">
                <Zap className="h-2.5 w-2.5" />
                LIVE
              </span>
            </div>
            <div className="mt-1.5 font-hud text-xl font-extrabold sm:text-2xl" style={{ color: 'var(--hud-primary)' }}>
              {xp} XP
            </div>
            <div className="mt-1 text-[11px]" style={{ color: 'var(--hud-muted)' }}>
              লেভেল {level} · পরের ধাপে {remainingXp} XP
            </div>
          </div>

          <div className="hud-card p-3.5 sm:p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono-hud text-[10px] uppercase" style={{ color: 'var(--hud-muted)' }}>
                সম্পন্ন মডিউল
              </span>
              <span className="hud-pill rounded px-1.5 py-0.5 font-mono-hud text-[10px]">{completedPct}%</span>
            </div>
            <div className="mt-1.5 font-hud text-xl font-extrabold text-white sm:text-2xl">
              {String(completedCount).padStart(2, '0')} / {String(totalModulesCount).padStart(2, '0')}
            </div>
            <div className="mt-1 text-[11px]" style={{ color: 'var(--hud-muted)' }}>
              টপিক {activeTopicIndex + 1}/{totalTopicsCount} সক্রিয়
            </div>
          </div>

          <div className="hud-card p-3.5 sm:p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono-hud text-[10px] uppercase" style={{ color: 'var(--hud-muted)' }}>
                দৈনিক স্ট্রিক
              </span>
              <span className="hud-pill inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-hud text-[10px]">
                <Flame className="h-2.5 w-2.5" />
                ACTIVE
              </span>
            </div>
            <div className="mt-1.5 font-hud text-xl font-extrabold text-white sm:text-2xl">
              {streakDays} DAYS
            </div>
            <div className="mt-1 text-[11px]" style={{ color: 'var(--hud-muted)' }}>
              টানা {streakDays} দিন প্র্যাকটিস সক্রিয়
            </div>
          </div>

          <button type="button" onClick={onOpenQuiz} className="hud-card p-3.5 text-left sm:p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono-hud text-[10px] uppercase" style={{ color: 'var(--hud-muted)' }}>
                মাস্টারি স্কোর
              </span>
              <span className="hud-pill inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-hud text-[10px]">
                <Trophy className="h-2.5 w-2.5" />
                QUIZ
              </span>
            </div>
            <div className="mt-1.5 font-hud text-xl font-extrabold text-white sm:text-2xl">
              {masteryPct}%
            </div>
            <div className="mt-1 text-[11px]" style={{ color: 'var(--hud-muted)' }}>
              কুইজ ও চেকপয়েন্ট খুলতে ক্লিক করো
            </div>
          </button>
        </section>

        {/* ANALYTICS CHART + DAILY MISSIONS */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Learning Telemetry Chart */}
          <div className="hud-card flex flex-col p-4 lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-hud text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--hud-primary)' }}>
                  LEARNING TELEMETRY &amp; XP
                </div>
                <div className="text-[11px]" style={{ color: 'var(--hud-muted)' }}>
                  দৈনিক স্টাডি XP ও ভয়েস প্র্যাকটিস অ্যানালিটিক্স
                </div>
              </div>
              <div
                className="inline-flex rounded-lg border p-0.5"
                style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.45)' }}
              >
                <button
                  type="button"
                  onClick={() => setChartRange('week')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                    chartRange === 'week' ? 'hud-pill' : 'text-slate-300 opacity-70 hover:opacity-100'
                  }`}
                >
                  সাপ্তাহিক
                </button>
                <button
                  type="button"
                  onClick={() => setChartRange('month')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                    chartRange === 'month' ? 'hud-pill' : 'text-slate-300 opacity-70 hover:opacity-100'
                  }`}
                >
                  মাসিক
                </button>
              </div>
            </div>

            <div className="mt-auto flex h-48 items-end justify-between gap-2 rounded-xl border border-white/[0.06] bg-black/30 px-3 pb-3 pt-6 sm:gap-3">
              {chartData.map((bar) => {
                const heightPct = Math.max(14, Math.round((bar.value / maxChartValue) * 100));
                return (
                  <div key={bar.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                    <span className="font-mono-hud text-[10px] text-slate-300">{bar.value}</span>
                    <div
                      className="w-full max-w-[44px] rounded-t-lg transition-all duration-500"
                      style={{
                        height: `${heightPct}%`,
                        background: 'linear-gradient(180deg, var(--hud-primary), var(--hud-secondary))',
                        boxShadow: '0 0 16px -4px var(--hud-glow)',
                        opacity: 0.9,
                      }}
                    />
                    <span className="text-[10.5px] font-medium" style={{ color: 'var(--hud-muted)' }}>
                      {bar.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Daily Missions */}
          <div className="hud-card flex flex-col p-4 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <div className="font-hud text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--hud-primary)' }}>
                  DAILY MISSIONS
                </div>
                <div className="text-[11px]" style={{ color: 'var(--hud-muted)' }}>
                  কাজ শেষ হলে টিক দাও
                </div>
              </div>
              <span className="hud-pill rounded px-2 py-0.5 font-mono-hud text-[10px] font-bold">
                {doneMissions.length} / {DEFAULT_MISSIONS.length} DONE
              </span>
            </div>

            <div className="flex-1 space-y-2">
              {DEFAULT_MISSIONS.map((mission) => {
                const checked = doneMissions.includes(mission.id);
                return (
                  <button
                    key={mission.id}
                    type="button"
                    onClick={() => toggleMission(mission.id)}
                    className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                      checked ? 'hud-pill' : 'hover:bg-white/[0.04]'
                    }`}
                    style={
                      checked
                        ? undefined
                        : { borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.34)' }
                    }
                  >
                    {checked ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--hud-primary)' }} />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 opacity-60" style={{ color: 'var(--hud-muted)' }} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs font-semibold ${checked ? 'line-through opacity-85' : 'text-white'}`}>
                        {mission.title}
                      </div>
                      <div className="mt-0.5 text-[10.5px]" style={{ color: 'var(--hud-muted)' }}>
                        {mission.subtitle}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-hud text-[10px] font-bold" style={{ color: 'var(--hud-primary)' }}>
                      {mission.xpLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 12-MODULE INTERACTIVE SYLLABUS LAUNCHER */}
        <section className="hud-card space-y-3.5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-hud text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--hud-primary)' }}>
                SYLLABUS MODULES (12-STEP ROADMAP)
              </div>
              <div className="text-[11px]" style={{ color: 'var(--hud-muted)' }}>
                যেকোনো মডিউলে ক্লিক করলেই সরাসরি ৩ডি লাইভ ক্লাসে ওই টপিক চালু হয়ে যাবে
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                  style={{ color: 'var(--hud-muted)' }}
                />
                <input
                  type="text"
                  value={moduleQuery}
                  onChange={(e) => setModuleQuery(e.target.value)}
                  placeholder="মডিউল খুঁজুন..."
                  className="w-40 rounded-lg border py-1.5 pl-8 pr-3 text-xs outline-none sm:w-48"
                  style={{
                    borderColor: 'var(--hud-border)',
                    background: 'rgba(0,0,0,0.45)',
                    color: 'var(--hud-text)',
                  }}
                />
              </div>

              <div
                className="inline-flex rounded-lg border p-0.5"
                style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.45)' }}
              >
                {(
                  [
                    { id: 'all', label: 'সব' },
                    { id: 'active', label: 'চলমান' },
                    { id: 'done', label: 'সম্পন্ন' },
                    { id: 'pending', label: 'বাকি' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setModuleFilter(tab.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                      moduleFilter === tab.id ? 'hud-pill' : 'text-slate-300 opacity-70 hover:opacity-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredModules.map((mod) => {
              const isDone = completedModules.includes(mod.level);
              const isActive = !isDone && mod.level === activeModuleLevel;
              return (
                <button
                  key={mod.level}
                  type="button"
                  onClick={() => onLaunchModule(mod)}
                  className={`rounded-xl border p-3.5 text-left transition hover:-translate-y-0.5 ${
                    isActive ? 'hud-pill' : ''
                  }`}
                  style={
                    isActive
                      ? undefined
                      : {
                          borderColor: isDone ? 'var(--hud-primary)' : 'var(--hud-border)',
                          background: 'rgba(0,0,0,0.38)',
                        }
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-hud text-[10.5px] font-bold" style={{ color: 'var(--hud-primary)' }}>
                      MODULE {mod.code} · {mod.badge}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 font-mono-hud text-[9.5px] font-bold"
                      style={{
                        background: isDone || isActive ? 'var(--hud-soft)' : 'rgba(255,255,255,0.06)',
                        color: isDone || isActive ? 'var(--hud-primary)' : 'var(--hud-muted)',
                      }}
                    >
                      {isDone ? 'DONE' : isActive ? 'ACTIVE' : `${mod.durationMin}m`}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-white">{mod.title}</div>
                  <p className="mt-1 line-clamp-2 text-[11px]" style={{ color: 'var(--hud-muted)' }}>
                    {mod.topic}
                  </p>
                </button>
              );
            })}
          </div>
          {filteredModules.length === 0 && (
            <div className="py-6 text-center text-xs" style={{ color: 'var(--hud-muted)' }}>
              এই ফিল্টারে কোনো মডিউল পাওয়া যায়নি।
            </div>
          )}
        </section>

        {/* RECENT SYSTEM LOG + QUICK ENGINE CONTROLS */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="hud-card p-4 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-hud text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--hud-primary)' }}>
                RECENT SYSTEM LOG
              </span>
              <span className="font-mono-hud text-[10px]" style={{ color: 'var(--hud-muted)' }}>
                SYNCED
              </span>
            </div>
            <div className="space-y-2 text-xs">
              {displayLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.34)' }}
                >
                  <div className="min-w-0">
                    <div className="font-mono-hud text-[10.5px] font-bold" style={{ color: 'var(--hud-primary)' }}>
                      {log.title}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-300">{log.message}</p>
                  </div>
                  <span className="shrink-0 font-mono-hud text-[10px]" style={{ color: 'var(--hud-muted)' }}>
                    {log.timestamp}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="hud-card flex flex-col justify-between gap-3 p-4 lg:col-span-5">
            <div>
              <div className="font-hud text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--hud-primary)' }}>
                QUICK ENGINE CONTROLS
              </div>
              <div className="mt-0.5 text-[11px]" style={{ color: 'var(--hud-muted)' }}>
                এক ক্লিকে হ্যান্ডস-ফ্রি লাইভ ক্লাস ও HUD থিম বদলাও
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onStartLiveVoice}
                className="rounded-xl border p-3 text-left transition hover:bg-white/[0.05]"
                style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.42)' }}
              >
                <div className="flex items-center gap-1.5 font-mono-hud text-[10px]" style={{ color: 'var(--hud-primary)' }}>
                  <Mic className="h-3.5 w-3.5" />
                  VOICE ENGINE
                </div>
                <div className="mt-1 text-xs font-semibold text-white">হ্যান্ডস-ফ্রি লাইভ ক্লাস</div>
              </button>

              <button
                type="button"
                onClick={onToggleHudTheme}
                className="rounded-xl border p-3 text-left transition hover:bg-white/[0.05]"
                style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.42)' }}
              >
                <div className="flex items-center gap-1.5 font-mono-hud text-[10px]" style={{ color: 'var(--hud-primary)' }}>
                  <Sparkles className="h-3.5 w-3.5" />
                  HUD THEME
                </div>
                <div className="mt-1 text-xs font-semibold text-white">
                  {hudTheme === 'stark' ? 'STARK GOLD → CYAN' : 'CYAN → STARK GOLD'}
                </div>
              </button>
            </div>

            <div
              className="flex items-center justify-between border-t pt-2.5 font-mono-hud text-[10px]"
              style={{ borderColor: 'var(--hud-border)', color: 'var(--hud-muted)' }}
            >
              <span>TRICK A4IF CYBER TEAM</span>
              <span>JARVIS OS v28.0</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
