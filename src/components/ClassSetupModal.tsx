import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  CheckCircle2,
  ListChecks,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { CLASS_SUBJECT_PRESETS } from '../data/subjects';
import type {
  ClassCurriculum,
  ClassPhase,
  ClassSubjectId,
  ClassTopicItem,
} from '../types';

export type ClassSetupTab = 'subjects' | 'topics' | 'reset';

interface ClassSetupModalProps {
  open: boolean;
  initialTab?: ClassSetupTab;
  curriculum: ClassCurriculum;
  busy?: boolean;
  onClose: () => void;
  onSelectSubject: (payload: {
    subjectId: ClassSubjectId;
    customSubjectName?: string;
    topics?: Array<{ title: string; detail?: string }>;
  }) => Promise<void> | void;
  onUpdateTopics: (payload: {
    subjectName: string;
    topics: ClassTopicItem[];
    activeTopicIndex: number;
    classPhase: ClassPhase;
  }) => Promise<void> | void;
  onSelectTopic: (topicIndex: number) => Promise<void> | void;
  onToggleTopic: (topicId: string) => Promise<void> | void;
  onResetTopics: (restoreDefaults: boolean) => Promise<void> | void;
  onResetSubjectAndTopics: (subjectId: ClassSubjectId) => Promise<void> | void;
  onResetFullClass: (resetSubjectToDefault: boolean) => Promise<void> | void;
}

export const ClassSetupModal: React.FC<ClassSetupModalProps> = ({
  open,
  initialTab = 'subjects',
  curriculum,
  busy = false,
  onClose,
  onSelectSubject,
  onUpdateTopics,
  onSelectTopic,
  onToggleTopic,
  onResetTopics,
  onResetSubjectAndTopics,
  onResetFullClass,
}) => {
  const [activeTab, setActiveTab] = useState<ClassSetupTab>(initialTab);
  const [selectedSubjectId, setSelectedSubjectId] = useState<ClassSubjectId>(curriculum.subjectId);
  const [customSubjectName, setCustomSubjectName] = useState<string>(
    curriculum.subjectId === 'custom' ? curriculum.subjectName : ''
  );
  const [customTopicsText, setCustomTopicsText] = useState<string>('');

  const [subjectNameDraft, setSubjectNameDraft] = useState<string>(curriculum.subjectName);
  const [topicsDraft, setTopicsDraft] = useState<ClassTopicItem[]>(curriculum.topics);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicDetail, setNewTopicDetail] = useState('');
  const [restoreDefaultTopics, setRestoreDefaultTopics] = useState(true);
  const [resetSubjectTarget, setResetSubjectTarget] = useState<ClassSubjectId>(curriculum.subjectId);
  const [resetSubjectWithFull, setResetSubjectWithFull] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setSelectedSubjectId(curriculum.subjectId);
    setCustomSubjectName(curriculum.subjectId === 'custom' ? curriculum.subjectName : '');
    setCustomTopicsText(
      curriculum.subjectId === 'custom'
        ? curriculum.topics.map((t) => (t.detail ? `${t.title} | ${t.detail}` : t.title)).join('\n')
        : ''
    );
    setSubjectNameDraft(curriculum.subjectName);
    setTopicsDraft(curriculum.topics.map((t) => ({ ...t })));
    setResetSubjectTarget(curriculum.subjectId);
    setLocalError('');
  }, [open, initialTab, curriculum]);

  if (!open) return null;

  const handleApplySubject = async () => {
    setLocalError('');
    if (selectedSubjectId === 'custom') {
      const cleanName = customSubjectName.trim();
      if (cleanName.length < 2) {
        setLocalError('কাস্টম বিষয়ের নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
        return;
      }
      const parsedTopics = customTopicsText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [titlePart, ...detailParts] = line.split('|');
          return {
            title: (titlePart || '').trim(),
            detail: detailParts.join('|').trim() || 'সহজ ব্যাখ্যা ও বাস্তব অনুশীলন',
          };
        })
        .filter((t) => t.title.length > 0);
      await onSelectSubject({
        subjectId: 'custom',
        customSubjectName: cleanName,
        topics: parsedTopics.length > 0 ? parsedTopics : undefined,
      });
      onClose();
      return;
    }

    await onSelectSubject({ subjectId: selectedSubjectId });
    onClose();
  };

  const handleAddDraftTopic = () => {
    setLocalError('');
    const title = newTopicTitle.trim();
    if (!title) {
      setLocalError('নতুন টপিকের শিরোনাম লিখুন।');
      return;
    }
    if (topicsDraft.length >= 24) {
      setLocalError('সর্বোচ্চ ২৪টি টপিক যোগ করা যাবে।');
      return;
    }
    const nextItem: ClassTopicItem = {
      id: `topic-${curriculum.subjectId}-${Date.now().toString(36)}`,
      title,
      detail: newTopicDetail.trim() || 'ধাপে ধাপে সহজ ব্যাখ্যা ও প্র্যাকটিস',
      completed: false,
      moduleLevel: null,
    };
    setTopicsDraft((prev) => [...prev, nextItem]);
    setNewTopicTitle('');
    setNewTopicDetail('');
  };

  const handleMoveDraftTopic = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= topicsDraft.length) return;
    setTopicsDraft((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleSaveTopicsDraft = async () => {
    setLocalError('');
    const cleaned = topicsDraft
      .map((t) => ({
        ...t,
        title: t.title.trim(),
        detail: (t.detail || 'সহজ উদাহরণ ও অনুশীলন').trim(),
      }))
      .filter((t) => t.title.length > 0);
    if (cleaned.length === 0) {
      setLocalError('কমপক্ষে ১টি টপিক রাখতে হবে।');
      return;
    }
    await onUpdateTopics({
      subjectName: subjectNameDraft.trim() || curriculum.subjectName,
      topics: cleaned,
      activeTopicIndex: Math.min(cleaned.length - 1, curriculum.activeTopicIndex),
      classPhase: curriculum.classPhase,
    });
    onClose();
  };

  const completedTopicsCount = curriculum.topics.filter((t) => t.completed).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ক্লাসের বিষয়, টপিক এবং রিসেট সেটিংস"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0B101C] text-slate-100 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-50">
              ক্লাসের বিষয়, টপিক ও রিসেট
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              সক্রিয় বিষয়: {curriculum.subjectName} · {completedTopicsCount}/{curriculum.topics.length} টপিক সম্পন্ন
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/[0.1] bg-[#141A29] text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 border-b border-white/[0.08] bg-[#070B14] px-5 py-2.5">
          {(
            [
              { id: 'subjects', label: 'বিষয় নির্বাচন', icon: <BookOpen className="h-3.5 w-3.5" /> },
              { id: 'topics', label: 'টপিক তালিকা', icon: <ListChecks className="h-3.5 w-3.5" /> },
              { id: 'reset', label: 'রিসেট অপশন', icon: <RotateCcw className="h-3.5 w-3.5" /> },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setLocalError('');
                  setActiveTab(tab.id);
                }}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                    : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {localError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {localError}
            </div>
          )}

          {/* TAB 1: SUBJECTS */}
          {activeTab === 'subjects' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {CLASS_SUBJECT_PRESETS.map((preset) => {
                  const selected = selectedSubjectId === preset.id;
                  const isCurrent = curriculum.subjectId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedSubjectId(preset.id)}
                      className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors ${
                        selected
                          ? 'border-emerald-500/60 bg-emerald-500/12 text-slate-50'
                          : 'border-white/[0.08] bg-[#070B14] text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-400">
                          <span className={selected ? 'text-emerald-300 font-semibold' : ''}>
                            {preset.badge}
                          </span>
                          {isCurrent && (
                            <span className="text-emerald-400 font-semibold">বর্তমানে চালু</span>
                          )}
                        </div>
                        <div className="mt-1 font-display text-sm font-bold text-slate-100">
                          {preset.name}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {preset.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedSubjectId === 'custom' && (
                <div className="space-y-3 rounded-xl border border-cyan-500/25 bg-[#070B14] p-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                      নিজের পছন্দের বিষয়ের নাম লিখুন
                    </label>
                    <input
                      type="text"
                      value={customSubjectName}
                      onChange={(e) => setCustomSubjectName(e.target.value)}
                      maxLength={80}
                      placeholder="যেমন: Physics Motion, Freelancing, Spoken Arabic বা React Hooks"
                      className="w-full rounded-xl border border-white/[0.12] bg-[#0B101C] px-3.5 py-2.5 text-xs text-slate-100 outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                      কাস্টম টপিক তালিকা (প্রতি লাইনে ১টি টপিক; চাইলে &ldquo;|&rdquo; দিয়ে সংক্ষিপ্ত বিবরণ দিন)
                    </label>
                    <textarea
                      rows={4}
                      value={customTopicsText}
                      onChange={(e) => setCustomTopicsText(e.target.value)}
                      placeholder={'বেসিক পরিচিতি | মূল ধারণা ও বাস্তব উদাহরণ\nমূল নিয়ম ও প্রয়োগ | ধাপে ধাপে অনুশীলন\nপ্র্যাকটিস চ্যালেঞ্জ | নিজের ভাষায় ব্যাখ্যা ও কুইজ'}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#0B101C] p-3 text-xs leading-relaxed text-slate-100 outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-xl border border-white/[0.1] bg-[#141A29] px-4 py-2 text-xs font-semibold text-slate-300"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleApplySubject()}
                  className="btn-glossy btn-primary-neon inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  <span>এই বিষয়টি চালু করুন</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: TOPICS MANAGER */}
          {activeTab === 'topics' && (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                  চলমান বিষয়ের নাম
                </label>
                <input
                  type="text"
                  value={subjectNameDraft}
                  onChange={(e) => setSubjectNameDraft(e.target.value)}
                  maxLength={80}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#070B14] px-3.5 py-2.5 text-xs font-semibold text-slate-100 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-2.5">
                {topicsDraft.map((topic, idx) => {
                  const isActive = idx === curriculum.activeTopicIndex;
                  return (
                    <div
                      key={topic.id}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        isActive
                          ? 'border-emerald-500/45 bg-emerald-500/[0.07]'
                          : 'border-white/[0.08] bg-[#070B14]'
                      }`}
                    >
                      <div className="flex flex-col gap-2 pb-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex h-6 min-w-[28px] shrink-0 items-center justify-center rounded-md bg-white/[0.05] px-1.5 font-mono-tabular text-[11px] font-bold text-cyan-300">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onToggleTopic(topic.id)}
                            className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition ${
                              topic.completed
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-white/[0.04] text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{topic.completed ? 'সম্পন্ন' : 'বাকি আছে'}</span>
                          </button>
                          {isActive && (
                            <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-200">
                              চলমান টপিক
                            </span>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              await onSelectTopic(idx);
                              onClose();
                            }}
                            className="inline-flex h-8 items-center rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 whitespace-nowrap"
                          >
                            এখান থেকে শেখো
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveDraftTopic(idx, -1)}
                            aria-label="উপরে তুলুন"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#111726] text-slate-300 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === topicsDraft.length - 1}
                            onClick={() => handleMoveDraftTopic(idx, 1)}
                            aria-label="নিচে নামান"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#111726] text-slate-300 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={topicsDraft.length <= 1}
                            onClick={() =>
                              setTopicsDraft((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                            }
                            aria-label="টপিক মুছুন"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#111726] text-rose-300 hover:bg-rose-500/15 disabled:opacity-30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <input
                          type="text"
                          value={topic.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTopicsDraft((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, title: val } : item))
                            );
                          }}
                          maxLength={110}
                          aria-label={`টপিক ${idx + 1} শিরোনাম`}
                          className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#0B101C] px-3 text-xs font-medium text-slate-100 outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text"
                          value={topic.detail}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTopicsDraft((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, detail: val } : item))
                            );
                          }}
                          maxLength={180}
                          aria-label={`টপিক ${idx + 1} বিবরণ`}
                          className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#0B101C] px-3 text-xs text-slate-300 outline-none focus:border-cyan-500"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add Topic Row */}
              <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
                <div className="mb-2 text-xs font-semibold text-slate-200">নতুন ক্লাস টপিক যোগ করুন</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={newTopicTitle}
                    onChange={(e) => setNewTopicTitle(e.target.value)}
                    placeholder="টপিকের নাম..."
                    maxLength={110}
                    className="h-10 rounded-lg border border-white/[0.1] bg-[#0B101C] px-3 text-xs text-slate-100 outline-none focus:border-emerald-500 sm:col-span-5"
                  />
                  <input
                    type="text"
                    value={newTopicDetail}
                    onChange={(e) => setNewTopicDetail(e.target.value)}
                    placeholder="সংক্ষিপ্ত লক্ষ্য (ঐচ্ছিক)"
                    maxLength={180}
                    className="h-10 rounded-lg border border-white/[0.1] bg-[#0B101C] px-3 text-xs text-slate-100 outline-none focus:border-cyan-500 sm:col-span-5"
                  />
                  <button
                    type="button"
                    onClick={handleAddDraftTopic}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 sm:col-span-2"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>যোগ করুন</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-xl border border-white/[0.1] bg-[#141A29] px-4 py-2 text-xs font-semibold text-slate-300"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveTopicsDraft()}
                  className="btn-glossy btn-primary-neon inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  <span>টপিক তালিকা সেভ করুন</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: GRANULAR RESET CONTROLS */}
          {activeTab === 'reset' && (
            <div className="space-y-3.5">
              {/* 1. Reset Topics */}
              <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-sm font-bold text-slate-100">
                      ১. ক্লাস টপিকগুলো রিসেট করুন
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-400">
                      বর্তমান বিষয় ({curriculum.subjectName}) ঠিক রেখে সব টপিকের সম্পন্ন অবস্থা ও ধাপ টপিক-১ থেকে নতুন করে শুরু করবে।
                    </p>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={restoreDefaultTopics}
                        onChange={(e) => setRestoreDefaultTopics(e.target.checked)}
                        className="h-4 w-4 accent-emerald-500"
                      />
                      <span>কাস্টম পরিবর্তন বাদ দিয়ে বিষয়ের মূল ডিফল্ট টপিকগুলো ফিরিয়ে আনুন</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await onResetTopics(restoreDefaultTopics);
                      onClose();
                    }}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>টপিক রিসেট করুন</span>
                  </button>
                </div>
              </div>

              {/* 2. Reset Subject & Topics */}
              <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-4">
                <div className="space-y-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-100">
                      ২. ক্লাসের বিষয় ও টপিক নতুন করে সেট / রিসেট করুন
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      নির্বাচিত বিষয়ের প্রথম ধাপ ও নতুন চ্যাট স্বাগতম বার্তা সহ সিলেবাস সম্পূর্ণ রিসেট করবে (প্রোফাইল ও API Key ঠিক থাকবে)।
                    </p>
                  </div>
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <select
                      aria-label="রিসেট করার জন্য লক্ষ্য বিষয়"
                      value={resetSubjectTarget}
                      onChange={(e) => setResetSubjectTarget(e.target.value as ClassSubjectId)}
                      className="min-h-[40px] flex-1 rounded-xl border border-white/[0.1] bg-[#0B101C] px-3 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500"
                    >
                      {CLASS_SUBJECT_PRESETS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        await onResetSubjectAndTopics(resetSubjectTarget);
                        onClose();
                      }}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50 whitespace-nowrap"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>বিষয় ও টপিক রিসেট</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 3. Full Session Reset */}
              <div className="rounded-xl border border-rose-500/25 bg-[#120A10] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-sm font-bold text-rose-200">
                      ৩. সম্পূর্ণ ক্লাস সেশন রিসেট (Clean Slate)
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-300">
                      চ্যাট ইতিহাস, কুইজ ও বর্তমান লেভেল মুছে একেবারে শূন্য থেকে ক্লাস শুরু করবে (API Key, প্রোফাইল ও স্টাডি টাইম সংরক্ষিত থাকবে)।
                    </p>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={resetSubjectWithFull}
                        onChange={(e) => setResetSubjectWithFull(e.target.checked)}
                        className="h-4 w-4 accent-rose-500"
                      />
                      <span>সাথে ডিফল্ট HTML5 বিষয়ে ফিরে যান</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await onResetFullClass(resetSubjectWithFull);
                      onClose();
                    }}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/20 px-4 py-2 text-xs font-bold text-rose-100 hover:bg-rose-500/30 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>পুরো ক্লাস রিসেট</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
