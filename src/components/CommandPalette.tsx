import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  LayoutDashboard,
  Layers,
  Sparkles,
  Code2,
  Award,
  Star,
  Settings,
  RotateCcw,
  Mic,
  X,
  CornerDownLeft,
  Square,
  FileText,
  Brain,
  Compass,
} from 'lucide-react';
import { HTML5_MODULES } from '../data/modules';
import type { AppView, Html5Module, TutorMode } from '../types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onSelectModule: (mod: Html5Module) => void;
  onModeChange: (mode: TutorMode) => void;
  onOpenApiSettings?: () => void;
  onToggleVoice: () => void;
  onResetLesson: () => void;
  isStopped?: boolean;
  onToggleStop?: () => void;
  onToggleNotepad?: () => void;
  onOpenBrainModal?: () => void;
}

type PaletteCategory = 'all' | 'Views' | 'Curriculum' | 'Modes' | 'Actions';

interface PaletteItem {
  id: string;
  group: Exclude<PaletteCategory, 'all'>;
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onSelectModule,
  onModeChange,
  onOpenApiSettings,
  onToggleVoice,
  onResetLesson,
  isStopped = false,
  onToggleStop,
  onToggleNotepad,
  onOpenBrainModal,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<PaletteCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setCategory('all');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const viewItems: PaletteItem[] = [
      {
        id: 'nav-overview',
        group: 'Views',
        title: 'Overview ড্যাশবোর্ড',
        subtitle: 'KPI কার্ড, ক্যাটাগরি অগ্রগতি ও সাপ্তাহিক চার্ট',
        keywords: 'overview dashboard home analytics',
        icon: <LayoutDashboard className="h-4 w-4 text-emerald-400" />,
        run: () => onNavigate('overview'),
      },
      {
        id: 'nav-modules',
        group: 'Views',
        title: '১২টি HTML5 মডিউল',
        subtitle: '৪টি ক্যাটাগরিতে বিভক্ত সম্পূর্ণ কারিকুলাম',
        keywords: 'modules curriculum lessons 12 zero pro categories',
        icon: <Layers className="h-4 w-4 text-cyan-400" />,
        run: () => onNavigate('modules'),
      },
      {
        id: 'nav-guide',
        group: 'Views',
        title: 'ব্যবহারবিধি ও রোডম্যাপ',
        subtitle: 'কোন বক্স কোথায়, ফিচার গাইড ও Level 0-11 শেখার পথ',
        keywords: 'guide roadmap how to use handbook ব্যবহারবিধি রোডম্যাপ',
        icon: <Compass className="h-4 w-4 text-emerald-400" />,
        run: () => onNavigate('guide'),
      },
      {
        id: 'nav-classroom',
        group: 'Views',
        title: 'AI Classroom (3D Live)',
        subtitle: '3D টিউটর, লাইভ ভয়েস ও রিয়েল-টাইম কথোপকথন',
        keywords: 'classroom 3d live avatar voice chat',
        icon: <Sparkles className="h-4 w-4 text-pink-400" />,
        run: () => onNavigate('classroom'),
      },
      {
        id: 'nav-lab',
        group: 'Views',
        title: 'Code & Preview Lab',
        subtitle: 'HTML5 এডিটর, রেস্পন্সিভ প্রিভিউ ও DOM অডিট',
        keywords: 'code lab preview editor html export',
        icon: <Code2 className="h-4 w-4 text-amber-400" />,
        run: () => onNavigate('lab'),
      },
      {
        id: 'nav-quiz',
        group: 'Views',
        title: 'Quiz & XP',
        subtitle: '৩-প্রশ্নের কুইজ দিয়ে লাইভ XP অর্জন করো',
        keywords: 'quiz xp test score mcq',
        icon: <Award className="h-4 w-4 text-emerald-400" />,
        run: () => onNavigate('quiz'),
      },
      {
        id: 'nav-reviews',
        group: 'Views',
        title: 'Reviews & Feedback',
        subtitle: '৫-স্টার রেটিং ও শিক্ষার্থীদের মতামত',
        keywords: 'reviews rating feedback stars',
        icon: <Star className="h-4 w-4 text-amber-400" />,
        run: () => onNavigate('reviews'),
      },
    ];

    const actionItems: PaletteItem[] = [
      ...(onOpenApiSettings
        ? [
            {
              id: 'act-api',
              group: 'Actions' as const,
              title: 'API কানেক্ট / Settings খুলুন',
              subtitle: 'Google Gemini, Groq, OpenRouter, Claude ও আনলিমিটেড Key কানেক্ট',
              keywords: 'api key connect settings modal provider gemini',
              icon: <Settings className="h-4 w-4 text-emerald-400" />,
              run: onOpenApiSettings,
            },
          ]
        : []),
      {
        id: 'act-voice',
        group: 'Actions',
        title: 'Auto Voice Live / Mute টগল',
        subtitle: 'হ্যান্ডস-ফ্রি লাইভ ভয়েস চালু বা বন্ধ করো',
        keywords: 'voice mic mute toggle live',
        icon: <Mic className="h-4 w-4 text-sky-400" />,
        run: onToggleVoice,
      },
      ...(onToggleStop
        ? [
            {
              id: 'act-stop',
              group: 'Actions' as const,
              title: isStopped ? 'সেশন পুনরায় চালু করুন (Resume)' : 'তাৎক্ষণিক স্টপ (Stop Mode)',
              subtitle: isStopped
                ? 'থামানো ভয়েস ও লাইভ টিউটর আবার চালু করুন'
                : 'সাথে সাথে ভয়েস, লেখা ও রিকগনিশন থামিয়ে দিন',
              keywords: 'stop pause resume halt quiet বন্ধ থামো',
              icon: <Square className="h-4 w-4 text-rose-400" />,
              run: onToggleStop,
            },
          ]
        : []),
      ...(onToggleNotepad
        ? [
            {
              id: 'act-notepad',
              group: 'Actions' as const,
              title: 'Live Notepad ও Preview খুলুন',
              subtitle: 'লাইভ টাইপিং নোটপ্যাড, সেভ ও SVG/Canvas গ্রাফ প্রিভিউ',
              keywords: 'notepad editor save preview graph chart',
              icon: <FileText className="h-4 w-4 text-cyan-400" />,
              run: onToggleNotepad,
            },
          ]
        : []),
      ...(onOpenBrainModal
        ? [
            {
              id: 'act-brain',
              group: 'Actions' as const,
              title: 'Customize Brain & Character',
              subtitle: 'CYBER AI / Riya / Zara, গভীরতা, হিউমার, মুভমেন্ট ও TRICK A4IF ভয়েস ট্রিগার',
              keywords: 'brain customize character cyber ai riya zara depth humor movement trick a4if arif ট্রিক্সারিফ voice trigger',
              icon: <Brain className="h-4 w-4 text-purple-400" />,
              run: onOpenBrainModal,
            },
          ]
        : []),
      {
        id: 'act-reset',
        group: 'Actions',
        title: 'Level 0 থেকে নতুন সেশন শুরু করো',
        subtitle: 'লেসন প্রগ্রেস রিসেট করে শুরুতে ফিরে যাও',
        keywords: 'reset restart level 0 fresh',
        icon: <RotateCcw className="h-4 w-4 text-rose-400" />,
        run: onResetLesson,
      },
    ];

    const modeItems: PaletteItem[] = [
      {
        id: 'mode-romantic',
        group: 'Modes',
        title: 'Mode: Romantic',
        subtitle: 'মিষ্টি, আন্তরিক ও কেয়ারিং বাংলা টিউটর মুড',
        keywords: 'mode romantic sweet',
        icon: <Sparkles className="h-4 w-4 text-pink-400" />,
        run: () => onModeChange('romantic'),
      },
      {
        id: 'mode-vodro',
        group: 'Modes',
        title: 'Mode: Polite (Vodro)',
        subtitle: 'Calm, respectful, and professional Bangla tutor mode',
        keywords: 'mode vodro polite calm respectful',
        icon: <Sparkles className="h-4 w-4 text-emerald-400" />,
        run: () => onModeChange('vodro'),
      },
      {
        id: 'mode-strict',
        group: 'Modes',
        title: 'Mode: Strict',
        subtitle: 'ডিসিপ্লিনড, টু-দ্য-পয়েন্ট প্রো টিউটর মুড',
        keywords: 'mode strict disciplined pro',
        icon: <Sparkles className="h-4 w-4 text-amber-400" />,
        run: () => onModeChange('strict'),
      },
    ];

    const moduleItems: PaletteItem[] = HTML5_MODULES.map((m) => ({
      id: `mod-${m.level}`,
      group: 'Curriculum',
      title: `${m.code} · ${m.title}`,
      subtitle: `${m.categoryLabel} · ${m.badge} · ${m.topic}`,
      keywords: `${m.code} ${m.badge} ${m.categoryLabel} ${m.title} ${m.topic} ${m.tags.join(' ')}`,
      icon: <Code2 className="h-4 w-4 text-cyan-400" />,
      run: () => onSelectModule(m),
    }));

    return [...viewItems, ...actionItems, ...modeItems, ...moduleItems];
  }, [
    isStopped,
    onModeChange,
    onNavigate,
    onOpenApiSettings,
    onOpenBrainModal,
    onResetLesson,
    onSelectModule,
    onToggleNotepad,
    onToggleStop,
    onToggleVoice,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((it) => (category === 'all' ? true : it.group === category))
      .filter(
        (it) =>
          !q ||
          it.title.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q) ||
          it.keywords.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [category, items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, category]);

  if (!open) return null;

  const executeItem = (item: PaletteItem) => {
    item.run();
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      executeItem(filtered[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const catTabs: Array<{ id: PaletteCategory; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'Views', label: 'Views' },
    { id: 'Curriculum', label: 'Curriculum (12)' },
    { id: 'Modes', label: 'Modes' },
    { id: 'Actions', label: 'Actions' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Command Palette"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[10vh] backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B101C]/95 shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-emerald-400" />
          <input
            ref={inputRef}
            type="text"
            aria-label="Search views, modules, or actions"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-100 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#141A29] p-1 text-slate-400 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.06] bg-[#070B14] px-3 py-2">
          {catTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                category === tab.id
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="max-h-[50vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              কোনো মডিউল বা কমান্ড খুঁজে পাওয়া যায়নি।
            </div>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => executeItem(item)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    selected
                      ? 'border border-emerald-500/35 bg-emerald-500/12 text-slate-50'
                      : 'border border-transparent text-slate-300 hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0F1626]">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-100">
                        {item.title}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">{item.subtitle}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-[11px] text-slate-500">
                    <span className="font-mono-tabular">{item.group}</span>
                    {selected && <CornerDownLeft className="h-3.5 w-3.5 text-emerald-400" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.08] bg-[#080C16] px-4 py-2 text-[11px] text-slate-500">
          <span>↑↓ দিয়ে নির্বাচন করুন · Enter চাপুন</span>
          <span className="font-mono-tabular">ESC বন্ধ</span>
        </div>
      </div>
    </div>
  );
};
