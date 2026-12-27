import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  Camera,
  CheckCircle2,
  Code2,
  Command,
  Compass,
  FileDown,
  FileText,
  KeyRound,
  Layers,
  Lock,
  Mic,
  MousePointerClick,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
} from 'lucide-react';
import { HTML5_MODULES } from '../data/modules';
import type { AppView, Html5Module, ModuleCategoryKey } from '../types';

interface GuideViewProps {
  currentLevel: number;
  completedModules: number[];
  labMasteredModules: number[];
  classStarted: boolean;
  onNavigate: (view: AppView) => void;
  onStartModule: (mod: Html5Module) => void;
  onPracticeInLab: (mod: Html5Module) => void;
  onOpenBrainModal: () => void;
  onOpenCommandPalette: () => void;
  onOpenApiConnect?: () => void;
}

interface WorkspaceBoxGuide {
  id: string;
  area: string;
  title: string;
  where: string;
  whatItDoes: string;
  howStudentsUse: string;
  actionLabel: string;
  run: () => void;
  icon: React.ReactNode;
}

const PHASE_META: Array<{
  category: ModuleCategoryKey;
  phase: string;
  title: string;
  summary: string;
}> = [
  {
    category: 'foundations',
    phase: 'ধাপ ১ · Lv.0 – Lv.2',
    title: 'ভিত্তি ও কাঠামো (Foundations)',
    summary: 'ওয়েবসাইটের মূল কঙ্কাল, <!DOCTYPE html>, টেক্সট, হেডিং ও হাইপারলিঙ্ক আয়ত্ত করুন।',
  },
  {
    category: 'content',
    phase: 'ধাপ ২ · Lv.3 – Lv.5',
    title: 'মিডিয়া, তালিকা ও ডেটা (Content)',
    summary: 'ছবি, অডিও-ভিডিও, অর্ডার/আনঅর্ডার লিস্ট এবং সাজানো HTML টেবিল তৈরি করুন।',
  },
  {
    category: 'forms',
    phase: 'ধাপ ৩ · Lv.6 – Lv.8',
    title: 'ইনপুট ও আধুনিক লেআউট (Forms & Semantic)',
    summary: 'ইউজার ফর্ম, ভ্যালিডেশন ও header/nav/main/footer দিয়ে আসল লেআউট সাজান।',
  },
  {
    category: 'pro',
    phase: 'ধাপ ৪ · Lv.9 – Lv.11',
    title: 'গ্রাফিক্স, SEO ও প্রফেশনাল মান (Pro)',
    summary: 'Canvas/SVG গ্রাফিক্স, LocalStorage এবং SEO ও Accessibility দিয়ে প্রোজেক্ট ফিনিশ করুন।',
  },
];

export const GuideView: React.FC<GuideViewProps> = ({
  currentLevel,
  completedModules,
  labMasteredModules,
  classStarted,
  onNavigate,
  onStartModule,
  onPracticeInLab,
  onOpenBrainModal,
  onOpenCommandPalette,
  onOpenApiConnect,
}) => {
  const [selectedPhase, setSelectedPhase] = useState<'all' | ModuleCategoryKey>('all');

  const quickSteps = [
    {
      num: '01',
      title: 'পরিচিতি ও লেভেল যাচাই (ঐচ্ছিক)',
      detail:
        'বাম সাইডবারের নিচে আপনার প্রোফাইল কার্ডে ক্লিক করে নাম বা সংক্ষিপ্ত IQ যাচাই সেট করতে পারেন—এতে AI টিউটর আপনার নাম ধরে ও উপযুক্ত লেভেল অনুযায়ী কথা বলবে।',
      cta: 'Overview দেখুন',
      action: () => onNavigate('overview'),
    },
    {
      num: '02',
      title: 'AI Classroom ও লাইভ ভয়েস ক্লাস',
      detail:
        'AI Classroom-এ গিয়ে "ক্লাস শুরু করুন" চাপুন বা মাইকে "ক্লাস শুরু করো" বলুন। চাইলে আগে "গল্প করি" বাটনে টিউটরের সাথে স্বাভাবিকভাবে কথা বলে নিতে পারেন।',
      cta: classStarted ? 'চলমান ক্লাসে ফিরুন' : 'Classroom খুলুন',
      action: () => onNavigate('classroom'),
    },
    {
      num: '03',
      title: 'Code & Preview Lab-এ হাতে-কলমে প্র্যাকটিস',
      detail:
        'AI যে কোড দেবে তা একটি ক্লিকেই Lab-এ চলে যাবে। স্প্লিট-স্ক্রিনে HTML লিখে Desktop/Tablet/Mobile প্রিভিউ ও Console দেখুন এবং "Verify Challenge" দিয়ে বোনাস XP নিন।',
      cta: 'Code Lab খুলুন',
      action: () => onNavigate('lab'),
    },
    {
      num: '04',
      title: 'কুইজ, PDF নোট ও নিয়মিত অগ্রগতি',
      detail:
        'প্রতি লেসনের শেষে ইনলাইন কুইজ বা Quiz & XP সেকশন থেকে পরীক্ষা দিন। যেকোনো সময় Export PDF চেপে লেসন নোট ও চ্যাট ইতিহাস PDF আকারে সংরক্ষণ করুন।',
      cta: 'Quiz & XP খুলুন',
      action: () => onNavigate('quiz'),
    },
  ];

  const workspaceBoxes: WorkspaceBoxGuide[] = [
    {
      id: 'stage-3d',
      area: 'বাম বক্স · AI Classroom',
      title: '3D লাইভ মেন্টর স্টেজ ও টাচ',
      where: 'AI Classroom পর্দার বাম পাশে (মোবাইলে উপরে; "ছোট স্টেজ" বোতামে কমানো যায়)।',
      whatItDoes:
        'এখানে আপনার 3D মেন্টর লাইভ ভয়েসের তালে মুখ নড়ায়, হাসে ও ভঙ্গি পরিবর্তন করে। অ্যাডমিন প্যানেল থেকে নির্ধারিত বা বিল্ট-ইন 3D মেন্টর এখানে থাকে।',
      howStudentsUse:
        'Romantic / Polite / Strict মুড বাছুন, মাথা বা কাঁধে আলতো ট্যাপ করলে তাৎক্ষণিক বাংলা প্রতিক্রিয়া শুনবেন। Lock, Flip 180° ও Reset View দিয়ে ক্যামেরা ঠিক রাখুন।',
      actionLabel: '3D স্টেজ খুলুন',
      run: () => onNavigate('classroom'),
      icon: <MousePointerClick className="h-4 w-4 text-emerald-400" />,
    },
    {
      id: 'voice-chat',
      area: 'ডান বক্স · AI Classroom',
      title: 'রিয়েল-টাইম ভয়েস ও লাইভ চ্যাট',
      where: 'AI Classroom-এর ডান পাশে চ্যাট ফিড ও নিচের ভয়েস কন্ট্রোল বার।',
      whatItDoes:
        'মাইক্রোফোনে কথা বললে সরাসরি বাংলা/ইংরেজি ভয়েসে উত্তর শোনে এবং রিয়েল-টাইমে বাক্যে-বাক্যে উত্তর শুনিয়ে দেয়—পুরো লেখা শেষ হওয়া পর্যন্ত অপেক্ষা করতে হয় না।',
      howStudentsUse:
        '"TRICK A4IF" বা "ট্রিক্সারিফ" বলে ডাকলে ভয়েস অ্যাক্টিভ হয়। টিউটর বলার সময় আপনি কথা বললে (Barge-In) অথবা Stop চাপলে সঙ্গে সঙ্গে থামবে; Resume-এ আবার চালু হবে।',
      actionLabel: 'ভয়েস চ্যাটে যান',
      run: () => onNavigate('classroom'),
      icon: <Mic className="h-4 w-4 text-cyan-400" />,
    },
    {
      id: 'notepad-studio',
      area: 'ডান উপরের প্যানেল · AI Classroom',
      title: 'Live Notepad ও ইন্টারেক্টিভ প্রিভিউ',
      where: 'AI Classroom-এর উপরের টুলবারে "Live Notepad" বোতামে ক্লিক করলে চ্যাটের উপরে খুলে যায়।',
      whatItDoes:
        'টিউটর যখন HTML কোড বা SVG/Canvas গ্রাফ তৈরি করে, তখন Live Notepad-এ লাইভ টাইপ হয় ও ডান পাশে সাথে সাথে ওয়েব আউটপুট দেখায়।',
      howStudentsUse:
        'নিজেও এখানে কোড এডিট করতে পারেন, `.html` নাম দিয়ে সেভ করতে পারেন অথবা পরে ড্রপডাউন থেকে সংরক্ষিত নোট আবার খুলতে পারেন।',
      actionLabel: 'Classroom-এ দেখুন',
      run: () => onNavigate('classroom'),
      icon: <FileText className="h-4 w-4 text-cyan-300" />,
    },
    {
      id: 'code-lab',
      area: 'বাম মেনু · Interactive Studio',
      title: 'Code & Preview Lab + Auto-Grader',
      where: 'বাম পাশের সাইডবারে "Code & Preview Lab" (মোবাইলে নিচের "ল্যাব" ট্যাব)।',
      whatItDoes:
        'পূর্ণাঙ্গ HTML5 কোড এডিটর, লাইভ স্যান্ডবক্স প্রিভিউ, JS Console লগ, Desktop/Tablet/Mobile ভিউ এবং স্বয়ংক্রিয় লেসন চ্যালেঞ্জ যাচাইকারীর বক্স।',
      howStudentsUse:
        'চ্যাট থেকে "Lab-এ রান করুন" চাপুন অথবা এখানে নিজে কোড লিখুন। শেষে "Verify Code (+XP)" চাপলে আপনার HTML ট্যাগ ঠিক আছে কি না তা যাচাই করে XP দেয়।',
      actionLabel: 'Lab খুলুন',
      run: () => onNavigate('lab'),
      icon: <Code2 className="h-4 w-4 text-amber-400" />,
    },
    {
      id: 'brain-camera',
      area: 'Classroom টুলবার · উপরে ডানে',
      title: 'Brain সেটিংস ও Live Focus Camera',
      where: 'Classroom উপরের টুলবারে "Brain" এবং ক্যামেরা বাটন।',
      whatItDoes:
        'Brain বক্সে টিউটরের চরিত্র (CYBER AI / Riya / Zara), বোঝানোর গভীরতা (Class 1 থেকে Pro) ও TRICK A4IF ভয়েস ট্রিগার ঠিক করা যায়। ক্যামেরা শুধু আপনার ব্রাউজারে ফোকাস পর্যবেক্ষণ করে।',
      howStudentsUse:
        'সহজ ভাষায় চাইলে "Class 1 (অতি সহজ)" বেছে নিন। Live Focus চালু করলে আপনি আটকে পড়লে বা মনোযোগ হারালে টিউটর নিজে থেকেই সহজ সাহায্য অফার করে।',
      actionLabel: 'Brain সেটিংস খুলুন',
      run: onOpenBrainModal,
      icon: <Brain className="h-4 w-4 text-purple-400" />,
    },
    {
      id: 'quick-cmd',
      area: 'সর্বত্র · শর্টকাট ও রপ্তানি',
      title: 'Quick Command (Ctrl+K) ও PDF Export',
      where: 'উপরের হেডার বার, Ctrl+K কিবোর্ড শর্টকাট এবং Classroom/Lab-এর Export PDF বাটন।',
      whatItDoes:
        'Ctrl+K চাপলে মুহূর্তেই যেকোনো মডিউল, স্টপ মোড বা পেজে যাওয়া যায়। Export PDF এক ক্লিকেই লেসন নোট, কোড ও চ্যাট কথোপকথন প্রিন্ট-রেডি PDF বানায়।',
      howStudentsUse:
        'রিভিশনের জন্য প্রতিদিন ক্লাস শেষে Export PDF সেভ রাখুন, আর দ্রুত মডিউল বদলাতে Ctrl+K ব্যবহার করুন।',
      actionLabel: 'Quick Command খুলুন',
      run: onOpenCommandPalette,
      icon: <Command className="h-4 w-4 text-emerald-300" />,
    },
    ...(onOpenApiConnect
      ? [
          {
            id: 'api-connect',
            area: 'হেডার বার · API কানেক্ট',
            title: 'নিজস্ব Gemini / AI API কানেক্ট (আনলিমিটেড)',
            where: 'উপরের হেডার বারের "API কানেক্ট" বাটন অথবা মেনু/টুলস ড্রপডাউনে।',
            whatItDoes:
              'শিক্ষার্থীরা নিজের Google Gemini, Groq, OpenRouter, Claude বা অন্য যেকোনো OpenAI-compatible API Key একটি একটি করে অথবা একসাথে ৫, ১০, ৫০ বা ১০০+ টি পেস্ট করে লাইভ যাচাইসহ সেভ করতে পারেন।',
            howStudentsUse:
              'ডুপ্লিকেট বা অকার্যকর Key স্বয়ংক্রিয়ভাবে বাতিল হয়; বৈধ Key-গুলো অগ্রাধিকার অনুযায়ী ফেইলওভারে কাজ করে—কোনো লিমিট শেষ হলে পরের Key-তে সুইচ হবে।',
            actionLabel: 'API কানেক্ট খুলুন',
            run: onOpenApiConnect,
            icon: <KeyRound className="h-4 w-4 text-emerald-400" />,
          },
        ]
      : []),
  ];

  const visiblePhases =
    selectedPhase === 'all'
      ? PHASE_META
      : PHASE_META.filter((p) => p.category === selectedPhase);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Hero Strip */}
        <section className="glass-panel rounded-2xl border border-white/[0.1] p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="max-w-3xl">
              <div className="flex items-center gap-2 font-mono-tabular text-[11px] font-semibold text-emerald-300">
                <Compass className="h-4 w-4 shrink-0" />
                <span>STUDENT HANDBOOK &amp; INTERACTIVE ROADMAP</span>
              </div>
              <h2 className="mt-1.5 font-display text-xl font-bold text-slate-50 sm:text-2xl">
                স্টুডিও ব্যবহারবিধি ও HTML5 শেখার সম্পূর্ণ রোডম্যাপ
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-[13px]">
                নতুন শিক্ষার্থীদের জন্য সহজ দিকনির্দেশনা — কোথায় কোন বক্স অবস্থিত, লাইভ ভয়েস টিউটর ও কোড ল্যাব কিভাবে কাজ করে এবং Level 0 থেকে Level 11 পর্যন্ত কোন ধাপে এগোতে হবে তা নিচে সাজানো আছে।
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('classroom')}
                className="btn-glossy btn-primary-neon inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Sparkles className="h-4 w-4" />
                <span>AI Classroom-এ যান</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('lab')}
                className="btn-glossy inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/[0.12] bg-[#12192A] px-4 py-2 text-xs font-semibold text-slate-100 hover:border-cyan-500/40"
              >
                <Code2 className="h-4 w-4 text-cyan-400" />
                <span>Code Lab খুলুন</span>
              </button>
            </div>
          </div>

          {/* 4-Step Quick Start Row */}
          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-5 sm:grid-cols-2 xl:grid-cols-4">
            {quickSteps.map((step) => (
              <div
                key={step.num}
                className="flex flex-col justify-between rounded-xl border border-white/[0.07] bg-[#070B14] p-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-xs font-bold text-emerald-400">
                      STEP {step.num}
                    </span>
                    <BookOpen className="h-3.5 w-3.5 text-slate-500" />
                  </div>
                  <h3 className="mt-2 font-display text-sm font-bold text-slate-100">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{step.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={step.action}
                  className="mt-3 inline-flex items-center gap-1 text-left text-xs font-semibold text-cyan-300 hover:text-cyan-200"
                >
                  <span>{step.cta}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Workspace Box Map */}
        <section className="glass-panel rounded-2xl border border-white/[0.1] p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
            <div>
              <h3 className="font-display text-base font-bold text-slate-100">
                কোন বক্স কোথায় ও কোন ফিচার কিভাবে ব্যবহার করবেন
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                প্রতিটি ফিচারের অবস্থান, কাজ এবং এক-ক্লিক অ্যাক্সেস
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3 text-amber-400" /> Lock ক্যামেরা
              </span>
              <span className="inline-flex items-center gap-1">
                <Square className="h-3 w-3 text-rose-400" /> Stop ভয়েস
              </span>
              <span className="inline-flex items-center gap-1">
                <Play className="h-3 w-3 text-emerald-400" /> Resume
              </span>
              <span className="inline-flex items-center gap-1">
                <FileDown className="h-3 w-3 text-amber-300" /> Export PDF
              </span>
              <span className="inline-flex items-center gap-1">
                <Camera className="h-3 w-3 text-cyan-400" /> On-device Focus
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {workspaceBoxes.map((box) => (
              <article
                key={box.id}
                className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#070B14] p-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono-tabular text-[10.5px] font-semibold text-cyan-300">
                        {box.area}
                      </div>
                      <h4 className="mt-0.5 font-display text-sm font-bold text-slate-100">
                        {box.title}
                      </h4>
                    </div>
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0D1322]">
                      {box.icon}
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-white/[0.06] pt-2 text-xs leading-relaxed">
                    <p className="text-slate-300">
                      <strong className="text-slate-100">অবস্থান:</strong> {box.where}
                    </p>
                    <p className="text-slate-400">
                      <strong className="text-slate-200">কাজ:</strong> {box.whatItDoes}
                    </p>
                    <p className="text-slate-400">
                      <strong className="text-emerald-300">ব্যবহারবিধি:</strong> {box.howStudentsUse}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={box.run}
                  className="mt-4 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#111829] px-3 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/40 hover:text-emerald-200"
                >
                  <span>{box.actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* Full 12-Module Curriculum Roadmap (Level 0 -> Level 11) */}
        <section className="glass-panel rounded-2xl border border-white/[0.1] p-5 sm:p-6">
          <div className="mb-4 flex flex-col justify-between gap-3 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-emerald-400" />
                <h3 className="font-display text-base font-bold text-slate-100">
                  শেখার সম্পূর্ণ রোডম্যাপ (Level 0 থেকে Level 11 Pro)
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                বর্তমান অগ্রগতি: {completedModules.length}/12 মডিউল সম্পন্ন ·{' '}
                {labMasteredModules.length}/12 Lab যাচাইকৃত · বর্তমান লেভেল: Lv.{currentLevel}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'সব ধাপ (12)' },
                  { id: 'foundations', label: 'ধাপ ১ (Lv.0-2)' },
                  { id: 'content', label: 'ধাপ ২ (Lv.3-5)' },
                  { id: 'forms', label: 'ধাপ ৩ (Lv.6-8)' },
                  { id: 'pro', label: 'ধাপ ৪ (Lv.9-11)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedPhase(tab.id)}
                  className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    selectedPhase === tab.id
                      ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/[0.08] bg-[#070B14] text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            {visiblePhases.map((phase) => {
              const mods = HTML5_MODULES.filter((m) => m.category === phase.category);
              const doneInPhase = mods.filter((m) => completedModules.includes(m.level)).length;
              return (
                <div
                  key={phase.category}
                  className="rounded-xl border border-white/[0.08] bg-[#070B14] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono-tabular text-[11px] font-semibold text-cyan-300">
                        {phase.phase}
                      </span>
                      <h4 className="font-display text-sm font-bold text-slate-100">
                        {phase.title}
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-400">{phase.summary}</p>
                    </div>
                    <span className="font-mono-tabular text-xs font-bold text-emerald-400">
                      {doneInPhase}/{mods.length} সম্পন্ন
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {mods.map((mod) => {
                      const isDone = completedModules.includes(mod.level);
                      const isLabVerified = labMasteredModules.includes(mod.level);
                      const isCurrent = currentLevel === mod.level;

                      return (
                        <div
                          key={mod.level}
                          className={`flex flex-col justify-between rounded-xl border p-3.5 ${
                            isCurrent
                              ? 'border-emerald-500/45 bg-emerald-500/[0.06]'
                              : 'border-white/[0.07] bg-[#0B101C]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 font-mono-tabular text-[11px]">
                              <span className="font-bold text-cyan-300">
                                {mod.code} · {mod.badge}
                              </span>
                              <span className="flex items-center gap-1.5">
                                {isLabVerified && (
                                  <span className="text-amber-300" title="Code Lab যাচাইকৃত">
                                    Lab ✓
                                  </span>
                                )}
                                {isDone ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-400">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    সম্পন্ন
                                  </span>
                                ) : isCurrent ? (
                                  <span className="text-emerald-300">চলমান</span>
                                ) : (
                                  <span className="text-slate-500">{mod.durationMin}m</span>
                                )}
                              </span>
                            </div>
                            <h5 className="mt-1.5 font-display text-[13px] font-bold text-slate-100">
                              {mod.title}
                            </h5>
                            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">
                              {mod.topic}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-2.5">
                            <button
                              type="button"
                              onClick={() => onStartModule(mod)}
                              className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg border border-white/[0.1] bg-[#141A29] px-2.5 py-1 text-[11px] font-semibold text-slate-100 hover:border-emerald-500/40"
                            >
                              <Sparkles className="h-3 w-3 text-emerald-400" />
                              <span>ক্লাসে শিখুন</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onPracticeInLab(mod)}
                              className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-white/[0.1] bg-[#070B14] px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:border-cyan-500/40"
                            >
                              <Code2 className="h-3 w-3" />
                              <span>Lab</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#070B14] px-4 py-3 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                সবগুলো লেসন শেষে <strong className="text-slate-100">Quiz &amp; XP</strong> ও <strong className="text-slate-100">Code Lab Auto-Grader</strong> সম্পন্ন করলে লিডারবোর্ডে আপনার প্রো র‍্যাংক আপডেট হবে।
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('quiz')}
              className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
            >
              <Award className="h-3.5 w-3.5" />
              <span>Quiz &amp; Leaderboard দেখুন</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
