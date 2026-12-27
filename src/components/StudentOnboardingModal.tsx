import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  Loader2,
  RotateCcw,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import type {
  ClassCurriculum,
  CodingKnowledgeLevel,
  IqAssessmentResult,
  IqQuestion,
  LeaderboardEntry,
  StudentGender,
  StudentProfile,
} from '../types';

interface Props {
  open: boolean;
  initialProfile?: StudentProfile;
  existingIqResult?: IqAssessmentResult | null;
  initialStep?: 'profile' | 'iq_offer' | 'iq_quiz' | 'result';
  curriculum?: ClassCurriculum;
  onOpenClassSetup?: (tab?: 'subjects' | 'topics' | 'reset') => void;
  onClose: () => void;
  onProfileSaved: (profile: StudentProfile, leaderboard?: LeaderboardEntry[]) => void;
  onIqCompleted: (payload: {
    result: IqAssessmentResult;
    xp: number;
    xpDelta: number;
    currentLevel: number;
    weeklyActivity: number[];
    leaderboard?: LeaderboardEntry[];
  }) => void;
  onStartClass: (level?: number, savedProfile?: StudentProfile) => void;
  identityHeaders: Record<string, string>;
}

const CLASS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'Class 5', label: 'ক্লাস ৫ (Class 5)' },
  { value: 'Class 6', label: 'ক্লাস ৬ (Class 6)' },
  { value: 'Class 7', label: 'ক্লাস ৭ (Class 7)' },
  { value: 'Class 8', label: 'ক্লাস ৮ (Class 8)' },
  { value: 'Class 9', label: 'ক্লাস ৯ (Class 9)' },
  { value: 'Class 10 / SSC', label: 'ক্লাস ১০ / SSC' },
  { value: 'HSC (1st / 2nd Year)', label: 'HSC (একাদশ - দ্বাদশ)' },
  { value: 'Diploma / Polytechnic', label: 'ডিপ্লোমা / পলিটেকনিক' },
  { value: 'University (BSc / Honours)', label: 'ভার্সিটি (BSc / Honours)' },
  { value: 'Job Holder / Freelancer', label: 'চাকরিজীবী / ফ্রিল্যান্সার' },
  { value: 'Other', label: 'অন্যান্য (Other)' },
];

const LEVEL_OPTIONS: Array<{
  id: CodingKnowledgeLevel;
  label: string;
}> = [
  {
    id: 'none',
    label: 'একেবারেই নতুন — শূন্য থেকে গল্পের মতো শিখবো',
  },
  {
    id: 'beginner',
    label: 'বেসিক ধারণা আছে — প্রাথমিক বিষয়গুলো চিনি',
  },
  {
    id: 'intermediate',
    label: 'মাঝারি লেভেল — নিজে অনুশীলন ও প্র্যাকটিস করতে পারি',
  },
  {
    id: 'advanced',
    label: 'অ্যাডভান্সড — গভীরভাবে ও প্রজেক্ট সহ শিখতে চাই',
  },
];

export const StudentOnboardingModal: React.FC<Props> = ({
  open,
  initialProfile,
  existingIqResult,
  initialStep = 'iq_offer',
  curriculum,
  onOpenClassSetup,
  onClose,
  onProfileSaved,
  onIqCompleted,
  onStartClass,
  identityHeaders,
}) => {
  const [step, setStep] = useState<'profile' | 'iq_offer' | 'iq_quiz' | 'result'>(initialStep);
  const [name, setName] = useState(initialProfile?.name || '');
  const [gender, setGender] = useState<StudentGender>(initialProfile?.gender || '');
  const [studyClass, setStudyClass] = useState(initialProfile?.studyClass || '');
  const [codingLevel, setCodingLevel] = useState<CodingKnowledgeLevel>(
    initialProfile?.codingLevel || 'none'
  );
  const [hobby, setHobby] = useState(initialProfile?.hobby || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // IQ test state
  const [assessmentId, setAssessmentId] = useState('');
  const [questions, setQuestions] = useState<IqQuestion[]>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [loadingIq, setLoadingIq] = useState(false);
  const [submittingIq, setSubmittingIq] = useState(false);
  const [latestResult, setLatestResult] = useState<IqAssessmentResult | null>(
    existingIqResult || null
  );
  const [xpDelta, setXpDelta] = useState(0);

  useEffect(() => {
    if (!open) return;
    setName(initialProfile?.name || '');
    setGender(initialProfile?.gender || '');
    setStudyClass(initialProfile?.studyClass || '');
    setCodingLevel(initialProfile?.codingLevel || 'none');
    setHobby(initialProfile?.hobby || '');
    setLatestResult(existingIqResult || null);
    setErrorMsg('');
    setStep(initialStep);
    if (initialStep === 'iq_quiz') {
      void startIqAssessment();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialStep]);

  if (!open) return null;

  const activeSubjectLabel = curriculum?.subjectName || '3D লাইভ ক্লাস';
  const activeTopics = curriculum?.topics || [];
  const activeTopicIndex = curriculum?.activeTopicIndex ?? 0;
  const completedCount = activeTopics.filter((t) => t.completed).length;

  const startIqAssessment = async () => {
    setLoadingIq(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/iq/start', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...identityHeaders },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'IQ টেস্ট লোড করা যায়নি');
      setAssessmentId(data.assessmentId);
      setQuestions(Array.isArray(data.questions) ? data.questions : []);
      setAnswers(new Array((data.questions || []).length).fill(-1));
      setQIndex(0);
      setStep('iq_quiz');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'নেটওয়ার্ক সমস্যা হয়েছে');
    } finally {
      setLoadingIq(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanClass = studyClass.trim();
    if (cleanName.length < 2) {
      setErrorMsg('তোমার নাম অন্তত ২ অক্ষরের হতে হবে।');
      return;
    }
    if (gender !== 'male' && gender !== 'female') {
      setErrorMsg('Male নাকি Female তা নির্বাচন করো।');
      return;
    }
    if (!cleanClass) {
      setErrorMsg('কোন ক্লাসে পড়ো তা তালিকা থেকে নির্বাচন করো।');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/progress/profile', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...identityHeaders },
        body: JSON.stringify({
          name: cleanName,
          gender,
          studyClass: cleanClass,
          codingLevel,
          hobby: hobby.trim().slice(0, 80),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'প্রোফাইল সেভ করা যায়নি');
      onProfileSaved(data.studentProfile, data.leaderboard);
      onClose();
      onStartClass(0, data.studentProfile);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'প্রোফাইল সেভ করতে সমস্যা হয়েছে');
    } finally {
      setSaving(false);
    }
  };

  const selectOption = (optIdx: number) => {
    setAnswers((prev) => {
      const next = [...prev];
      next[qIndex] = optIdx;
      return next;
    });
  };

  const handleSubmitIq = async () => {
    if (answers.some((a) => a < 0)) {
      setErrorMsg('সবগুলো প্রশ্নের উত্তর দাও।');
      return;
    }
    setSubmittingIq(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/iq/submit', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...identityHeaders },
        body: JSON.stringify({
          assessmentId,
          answers,
          applyRecommendedLevel: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'রেজাল্ট যাচাই করা যায়নি');
      setLatestResult(data.result);
      setXpDelta(Number(data.xpDelta || 0));
      onIqCompleted({
        result: data.result,
        xp: data.xp,
        xpDelta: data.xpDelta,
        currentLevel: data.currentLevel,
        weeklyActivity: data.weeklyActivity,
        leaderboard: data.leaderboard,
      });
      setStep('result');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'সাবমিট করতে সমস্যা হয়েছে');
    } finally {
      setSubmittingIq(false);
    }
  };

  const activeQ = questions[qIndex];
  const diffColor =
    activeQ?.difficulty === 'Advanced'
      ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
      : activeQ?.difficulty === 'Intermediate'
        ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
        : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="স্টুডেন্ট প্রোফাইল ও IQ"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0B101C] text-slate-100 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#080D18] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
              {step === 'iq_quiz' || step === 'result' ? (
                <Brain className="h-5 w-5" />
              ) : (
                <UserRound className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-[15px] font-bold leading-tight text-slate-50">
                {step === 'profile' && 'স্টুডেন্ট প্রোফাইল ও ক্লাস সেটআপ'}
                {step === 'iq_offer' && 'বেসিক টু অ্যাডভান্স IQ যাচাই'}
                {step === 'iq_quiz' && `দক্ষতা ও IQ টেস্ট (${qIndex + 1}/${questions.length || 5})`}
                {step === 'result' && 'তোমার IQ ও লেভেল রেজাল্ট'}
              </h2>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                TRICK A4IF CYBER TEAM · {activeSubjectLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#141A29] text-slate-300 transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean Step Switcher when Profile exists */}
        {step !== 'iq_quiz' && (
          <div className="flex items-center gap-2 border-b border-white/[0.08] bg-[#070B14] px-5 py-2.5">
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setStep('profile');
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                step === 'profile'
                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                  : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
              }`}
            >
              <UserRound className="h-3.5 w-3.5" />
              <span>প্রোফাইল ও টপিক</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setStep(latestResult ? 'result' : 'iq_offer');
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                step === 'iq_offer' || step === 'result'
                  ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-200'
                  : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
              }`}
            >
              <Brain className="h-3.5 w-3.5" />
              <span>{latestResult ? `IQ ${latestResult.iqEstimate}` : 'IQ যাচাই'}</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {errorMsg && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {step === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-400">
                প্রোফাইল তথ্য সেভ করলে AI টিউটর তোমার নাম ধরে কথা বলবে এবং তোমার ক্লাস ও শখ অনুযায়ী সহজ উদাহরণ দেবে।
              </p>

              {/* Aligned Active Subject & Topics Summary inside Profile */}
              {activeTopics.length > 0 && (
                <div className="rounded-xl border border-white/[0.09] bg-[#070B14] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]">
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-cyan-300">
                        চলমান ক্লাস ও টপিক ({completedCount}/{activeTopics.length})
                      </div>
                      <div className="truncate text-xs font-bold text-slate-100 mt-0.5">
                        {activeSubjectLabel}
                      </div>
                    </div>
                    {onOpenClassSetup && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenClassSetup('topics');
                        }}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/12 px-2.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>টপিক / রিসেট</span>
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {activeTopics.slice(0, 6).map((topic, idx) => {
                      const isCurrent = idx === activeTopicIndex;
                      return (
                        <div
                          key={topic.id}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                            isCurrent
                              ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-100'
                              : topic.completed
                                ? 'border-white/[0.06] bg-white/[0.02] text-slate-300'
                                : 'border-white/[0.05] bg-[#0B101C] text-slate-400'
                          }`}
                        >
                          <span className="shrink-0 font-mono-tabular text-[10.5px] font-bold text-cyan-300">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {topic.title}
                          </span>
                          {topic.completed && (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 flex h-5 items-center text-xs font-semibold text-slate-200">
                  তোমার নাম
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={48}
                  placeholder="যেমন: রাফি / তানহা"
                  className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#070B14] px-3.5 text-xs text-slate-100 outline-none transition focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex h-5 items-center text-xs font-semibold text-slate-200">
                    লিঙ্গ (Gender)
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as StudentGender)}
                    className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#070B14] px-3 text-xs text-slate-100 outline-none transition focus:border-emerald-500"
                  >
                    <option value="">নির্বাচন করুন</option>
                    <option value="male">Male (ছেলে)</option>
                    <option value="female">Female (মেয়ে)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 flex h-5 items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <GraduationCap className="h-3.5 w-3.5 text-emerald-400" />
                    <span>কোন ক্লাসে পড়ো?</span>
                  </label>
                  <select
                    value={studyClass}
                    onChange={(e) => setStudyClass(e.target.value)}
                    className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#070B14] px-3 text-xs text-slate-100 outline-none transition focus:border-emerald-500"
                  >
                    <option value="">নির্বাচন করুন</option>
                    {studyClass &&
                      !CLASS_OPTIONS.some((opt) => opt.value === studyClass) && (
                        <option value={studyClass}>{studyClass}</option>
                      )}
                    {CLASS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex h-5 items-center text-xs font-semibold text-slate-200">
                    শেখার অভিজ্ঞতা / লেভেল
                  </label>
                  <select
                    value={codingLevel}
                    onChange={(e) => setCodingLevel(e.target.value as CodingKnowledgeLevel)}
                    className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#070B14] px-3 text-xs text-slate-100 outline-none transition focus:border-emerald-500"
                  >
                    {LEVEL_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 flex h-5 items-center text-xs font-semibold text-slate-200">
                    তোমার শখ বা হবি (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={hobby}
                    onChange={(e) => setHobby(e.target.value)}
                    maxLength={80}
                    placeholder="ক্রিকেট, গেমিং, ছবি আঁকা, বই..."
                    className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#070B14] px-3.5 text-xs text-slate-100 outline-none transition focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.08] pt-3.5">
                {existingIqResult ? (
                  <button
                    type="button"
                    onClick={() => void startIqAssessment()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#141A29] px-3.5 text-xs font-semibold text-slate-200 hover:border-white/25"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>IQ রিটেস্ট</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500">সকল পরিবর্তন অ্যাকাউন্টে সেভ থাকবে</span>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-glossy btn-primary-neon ml-auto inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>প্রোফাইল সেভ ও ক্লাস শুরু</span>
                </button>
              </div>
            </form>
          )}

          {step === 'iq_offer' && (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/35 bg-cyan-500/15 text-cyan-300">
                <Brain className="h-7 w-7" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-50">
                  দারুণ, {name || 'বন্ধু'}! চলো তোমার IQ একটু দেখে নিই
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  ৫টি ধাপভিত্তিক প্রশ্ন থাকবে — <strong className="text-slate-200">বেসিক → ইন্টারমিডিয়েট → অ্যাডভান্স</strong>। এর ফলে আমি বুঝে নিতে পারবো কোন ধাপ থেকে তোমার ক্লাস শুরু করা সবচেয়ে ভালো হবে।
                </p>
              </div>
              <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  disabled={loadingIq}
                  onClick={() => void startIqAssessment()}
                  className="btn-glossy btn-primary-neon inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {loadingIq ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                  <span>এখনই IQ টেস্ট দাও</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartClass(0);
                  }}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-white/[0.12] bg-[#141A29] px-4 text-xs font-semibold text-slate-200 hover:border-white/25"
                >
                  একদম শুরু (Lv.0) নিয়ে ক্লাসরুমে যান
                </button>
              </div>
            </div>
          )}

          {step === 'iq_quiz' && (
            <div className="space-y-4">
              {loadingIq || !activeQ ? (
                <div className="flex flex-col items-center justify-center py-10 text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                  <p className="mt-2 text-xs">প্রশ্ন তৈরি হচ্ছে...</p>
                </div>
              ) : (
                <>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                      style={{ width: `${((qIndex + 1) / questions.length) * 100}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${diffColor}`}
                    >
                      {activeQ.difficulty}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-slate-400">
                      প্রশ্ন {qIndex + 1} / {questions.length}
                    </span>
                  </div>
                  <p className="text-sm font-semibold leading-relaxed text-slate-100">
                    {activeQ.question}
                  </p>
                  <div className="space-y-2">
                    {activeQ.options.map((opt, idx) => {
                      const selected = answers[qIndex] === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => selectOption(idx)}
                          className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                            selected
                              ? 'border-emerald-500/60 bg-emerald-500/15 font-semibold text-emerald-100'
                              : 'border-white/[0.08] bg-[#070B14] text-slate-300 hover:border-white/20'
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono-tabular text-[11px] font-bold ${
                              selected
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-white/[0.07] text-slate-300'
                            }`}
                          >
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <span className="leading-snug">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      disabled={qIndex === 0}
                      onClick={() => setQIndex((i) => Math.max(0, i - 1))}
                      className="h-9 rounded-xl border border-white/[0.1] bg-[#141A29] px-3.5 text-xs font-semibold text-slate-300 disabled:opacity-40"
                    >
                      আগের প্রশ্ন
                    </button>
                    {qIndex < questions.length - 1 ? (
                      <button
                        type="button"
                        disabled={answers[qIndex] < 0}
                        onClick={() => setQIndex((i) => Math.min(questions.length - 1, i + 1))}
                        className="inline-flex h-9 items-center gap-1 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                      >
                        <span>পরের প্রশ্ন</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={submittingIq || answers.some((a) => a < 0)}
                        onClick={() => void handleSubmitIq()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                      >
                        {submittingIq ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>রেজাল্ট দেখুন</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {step === 'result' && latestResult && (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <p className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  {latestResult.tier}
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold text-slate-50">
                  আনুমানিক IQ {latestResult.iqEstimate}
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  সঠিক উত্তর: <strong className="text-slate-100">{latestResult.score}/{latestResult.maxScore}</strong>
                  {xpDelta > 0 ? ` · +${xpDelta} XP বোনাস!` : ''}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-100">
                তোমার জন্য প্রস্তাবিত শুরুর ধাপ: <strong>Lv.{latestResult.recommendedLevel}</strong>
              </div>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartClass(latestResult.recommendedLevel);
                  }}
                  className="btn-glossy btn-primary-neon inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>প্রোফাইল সহ ক্লাসরুমে যান</span>
                </button>
                <button
                  type="button"
                  onClick={() => void startIqAssessment()}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#141A29] px-4 text-xs font-semibold text-slate-200 hover:border-white/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>আবার টেস্ট</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
