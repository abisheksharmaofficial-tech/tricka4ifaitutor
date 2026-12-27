import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Sparkles,
  Loader2,
  RotateCw,
  Trophy,
  Award,
  Users,
  Check,
} from 'lucide-react';
import type { LeaderboardEntry, QuizAttempt, QuizQuestion } from '../types';

interface QuizEngineProps {
  currentStep: number;
  subjectName?: string;
  quizHistory: QuizAttempt[];
  studentId: string;
  studentName: string;
  leaderboard: LeaderboardEntry[];
  studentHeaders: () => Record<string, string>;
  onUpdateStudentName: (nextName: string) => Promise<void> | void;
  onQuizSaved: (
    updatedHistory: QuizAttempt[],
    xp?: number,
    weeklyActivity?: number[],
    leaderboard?: LeaderboardEntry[]
  ) => void;
  onSpeakFeedback?: (text: string) => void;
  onNotify?: (title: string, message: string, tone?: 'success' | 'info' | 'error') => void;
}

type QuizTab = 'quiz' | 'leaderboard';

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!ts || Number.isNaN(ts)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export const QuizEngine: React.FC<QuizEngineProps> = ({
  currentStep,
  subjectName,
  quizHistory,
  studentId,
  studentName,
  leaderboard,
  studentHeaders,
  onUpdateStudentName,
  onQuizSaved,
  onSpeakFeedback,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<QuizTab>('quiz');
  const [quizId, setQuizId] = useState<string>('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [needsApiConfig, setNeedsApiConfig] = useState(false);

  const [nameDraft, setNameDraft] = useState(studentName);
  const [savingName, setSavingName] = useState(false);

  useEffect(() => {
    setNameDraft(studentName);
  }, [studentName]);

  const answeredCount = Object.keys(selectedAnswers).length;
  const allAnswered = questions.length === 3 && answeredCount === 3;
  const currentScore = questions.reduce(
    (acc, q, idx) => (selectedAnswers[idx] === q.correctIndex ? acc + 1 : acc),
    0
  );

  const myRankIndex = useMemo(
    () => leaderboard.findIndex((entry) => Boolean(entry.isSelf) || entry.studentId === studentId),
    [leaderboard, studentId]
  );
  const myEntry = myRankIndex >= 0 ? leaderboard[myRankIndex] : null;

  const handleGenerateQuiz = async () => {
    setActiveTab('quiz');
    setLoading(true);
    setErrorMsg('');
    setSavedNotice('');
    setNeedsApiConfig(false);
    setSelectedAnswers({});

    try {
      const res = await fetch('/api/quiz/generate', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...studentHeaders() },
      });
      const data = await res.json();
      if (!res.ok) {
        if (
          data?.code === 'AI_NOT_CONFIGURED' ||
          ((res.status === 400 || res.status === 503) &&
            String(data.detail || '').toLowerCase().includes('api'))
        ) {
          setNeedsApiConfig(true);
        }
        throw new Error(data.detail || 'Could not generate HTML5 quiz');
      }
      setQuizId(String(data.quizId || ''));
      setQuestions(data.questions || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Quiz generation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOption = async (qIdx: number, optIdx: number) => {
    if (typeof selectedAnswers[qIdx] === 'number') return;

    const nextAnswers = { ...selectedAnswers, [qIdx]: optIdx };
    setSelectedAnswers(nextAnswers);

    const q = questions[qIdx];
    const isCorrect = optIdx === q.correctIndex;
    if (onSpeakFeedback) {
      onSpeakFeedback(
        isCorrect
          ? `দারুণ! সঠিক উত্তর দিয়েছ। ${q.explanation}`
          : `ঠিক হয়নি, সমস্যা নেই। ${q.explanation}`
      );
    }

    if (Object.keys(nextAnswers).length === questions.length && questions.length === 3) {
      setSubmitting(true);
      setErrorMsg('');
      try {
        const answersArray = questions.map((_, idx) => nextAnswers[idx]);
        const res = await fetch('/api/quiz/submit', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...studentHeaders() },
          body: JSON.stringify({
            quizId,
            lessonStep: currentStep,
            selectedAnswers: answersArray,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.detail || 'কুইজ ফলাফল সংরক্ষণ ব্যর্থ হয়েছে');
        }
        if (Array.isArray(data.quizHistory)) {
          onQuizSaved(
            data.quizHistory,
            data.xp,
            data.weeklyActivity,
            Array.isArray(data.leaderboard) ? data.leaderboard : undefined
          );
          const gained = typeof data.xpEarned === 'number' ? data.xpEarned : currentScore * 20;
          setSavedNotice(`কুইজের ফলাফল সংরক্ষিত হয়েছে (+${gained} XP)।`);
          onNotify?.('কুইজ সম্পন্ন!', `আপনি +${gained} XP অর্জন করেছেন।`, 'success');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'কুইজ সংরক্ষণ করা যায়নি';
        setErrorMsg(msg);
        onNotify?.('কুইজ সংরক্ষণ ত্রুটি', msg, 'error');
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim();
    if (!cleaned) return;
    setSavingName(true);
    try {
      await onUpdateStudentName(cleaned);
    } finally {
      setSavingName(false);
    }
  };

  const lastAttempt = quizHistory.length > 0 ? quizHistory[quizHistory.length - 1] : null;

  return (
    <div className="flex h-full w-full flex-col gap-4 overflow-y-auto p-6">
      {/* Header + Quiz / Real-Time Leaderboard Tab Switcher */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-100">
              {subjectName ? `${subjectName} — Quiz & XP` : 'Interactive Quiz & Real-Time XP'}
            </h3>
            <p className="font-mono-tabular text-xs text-slate-400">
              Level {currentStep} · +20 XP per answer
              {lastAttempt ? ` · Last: ${lastAttempt.score}/${lastAttempt.total}` : ''}
              {myRankIndex >= 0 ? ` · Rank #${myRankIndex + 1}` : ''}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Quiz and Leaderboard Tabs"
            className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#060911] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'quiz'}
              onClick={() => setActiveTab('quiz')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'quiz'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Award className="h-3.5 w-3.5" />
              <span>Interactive Quiz</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'leaderboard'}
              onClick={() => setActiveTab('leaderboard')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'leaderboard'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              <span>Leaderboard</span>
              <span className="font-mono-tabular text-[11px] opacity-80">
                ({leaderboard.length})
              </span>
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGenerateQuiz}
          className="btn-glossy btn-primary-neon inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : questions.length > 0 ? (
            <RotateCw className="h-3.5 w-3.5" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>
            {loading
              ? 'প্রশ্ন তৈরি হচ্ছে...'
              : questions.length > 0
                ? 'নতুন ৩-প্রশ্নের কুইজ'
                : '৩-প্রশ্নের কুইজ তৈরি করো'}
          </span>
        </button>
      </div>

      {/* TAB 1: INTERACTIVE QUIZ */}
      {activeTab === 'quiz' && (
        <div className="flex flex-1 flex-col">
          {errorMsg && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              <span>{errorMsg}</span>
              {needsApiConfig && (
                <span className="font-medium text-amber-200">
                  অ্যাডমিন প্যানেল থেকে AI API key কনফিগার করার পর কুইজ চালু হবে।
                </span>
              )}
            </div>
          )}

          {questions.length === 0 && !loading && !errorMsg && (
            <div className="glass-panel my-auto flex flex-col items-center justify-center rounded-2xl py-12 text-center">
              <p className="max-w-md text-xs text-slate-400">
                তোমার সাম্প্রতিক {subjectName || 'ক্লাস'} লেসনের ওপর ভিত্তি করে ৩টি মাল্টিপল চয়েস প্রশ্ন তৈরি করতে উপরের{' '}
                <strong className="text-slate-200">৩-প্রশ্নের কুইজ তৈরি করো</strong> বাটনে ক্লিক করো।
              </p>
            </div>
          )}

          {questions.length > 0 && (
            <div className="space-y-4">
              {questions.map((q, qIdx) => {
                const picked = selectedAnswers[qIdx];
                const isAnswered = typeof picked === 'number';
                const isCorrect = picked === q.correctIndex;

                return (
                  <div
                    key={q.id || qIdx}
                    className="rounded-xl border border-white/[0.08] bg-[#0D111A] p-4"
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <p className="text-[13.5px] font-medium text-slate-100">
                        <span className="mr-2 font-mono-tabular text-xs font-semibold text-emerald-400">
                          0{qIdx + 1}.
                        </span>
                        {q.question}
                      </p>
                      {isAnswered && (
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 font-mono-tabular text-xs font-semibold whitespace-nowrap ${
                            isCorrect ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {isCorrect ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Correct</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Incorrect</span>
                            </>
                          )}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = picked === optIdx;
                        const isAnswerKey = optIdx === q.correctIndex;

                        let btnStyle =
                          'border-white/[0.08] bg-[#121724] text-slate-200 hover:border-white/20 hover:bg-[#182032]';
                        if (isAnswered) {
                          if (isAnswerKey) {
                            btnStyle = 'border-emerald-500/55 bg-emerald-500/15 text-emerald-200';
                          } else if (isPicked && !isAnswerKey) {
                            btnStyle = 'border-red-500/55 bg-red-500/15 text-red-200';
                          } else {
                            btnStyle = 'border-white/[0.05] bg-[#0B0E16] text-slate-500';
                          }
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={isAnswered}
                            onClick={() => handleSelectOption(qIdx, optIdx)}
                            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${btnStyle}`}
                          >
                            <span className="font-mono-tabular text-[11px] font-semibold opacity-75">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            <span className="break-words">{opt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {isAnswered && (
                      <div className="mt-3 rounded-lg border border-white/[0.07] bg-[#090B10] px-3 py-2 text-xs text-slate-300">
                        <strong className={isCorrect ? 'text-emerald-400' : 'text-amber-400'}>
                          {isCorrect ? 'সঠিক উত্তর! ' : 'ব্যাখ্যা: '}
                        </strong>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}

              {allAnswered && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
                  <div className="font-display text-sm font-semibold text-emerald-200">
                    Quiz Completed — Score:{' '}
                    <span className="font-mono-tabular">{currentScore} / 3</span>
                  </div>
                  <span className="text-xs text-emerald-300/80">
                    {submitting ? 'Saving result...' : savedNotice || 'Result stored.'}
                  </span>
                </div>
              )}
            </div>
          )}

          {quizHistory.length > 0 && (
            <div className="mt-5 border-t border-white/[0.08] pt-3">
              <div className="mb-2 text-xs font-semibold text-slate-400">Stored Quiz Results</div>
              <div className="space-y-1.5">
                {[...quizHistory]
                  .reverse()
                  .slice(0, 5)
                  .map((attempt) => (
                    <div
                      key={attempt.id}
                      className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0B0E16] px-3 py-2 text-xs"
                    >
                      <span className="text-slate-300">
                        Lesson {attempt.lessonStep} ·{' '}
                        {new Date(attempt.timestamp).toLocaleString()}
                      </span>
                      <span className="font-mono-tabular font-semibold text-emerald-400">
                        {attempt.score} / {attempt.total}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REAL-TIME LEADERBOARD */}
      {activeTab === 'leaderboard' && (
        <div className="space-y-4">
          {/* Active Student Profile & Cross-Session Rank Summary */}
          <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 font-mono-tabular text-sm font-bold text-amber-300">
                #{myRankIndex >= 0 ? myRankIndex + 1 : '—'}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold text-slate-100">
                    {studentName}
                  </span>
                  <span className="inline-flex items-center font-mono-tabular text-[11px] font-semibold text-emerald-400">
                    Real-Time
                  </span>
                </div>
                <p className="font-mono-tabular text-xs text-slate-400">
                  {myEntry ? myEntry.totalXp : 0} Total XP ·{' '}
                  {myEntry ? myEntry.sessionsCount : 1} Sessions ·{' '}
                  {myEntry ? myEntry.quizzesCompleted : quizHistory.length} Quizzes
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveName} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                aria-label="Student Display Name"
                className="w-44 rounded-xl border border-white/[0.1] bg-[#060911] px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={savingName || !nameDraft.trim()}
                className="btn-glossy inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-[#141A29] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/25 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Update Name</span>
              </button>
            </form>
          </div>

          {/* Ranked Students Table */}
          <div className="glass-panel overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0B101B] px-5 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Users className="h-4 w-4 text-emerald-400" />
                <span>Cross-Session Student XP Rankings</span>
              </div>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                Real-Time Stream · {leaderboard.length} Students
              </span>
            </div>

            {leaderboard.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No XP entries recorded yet. Complete a lesson, module, or quiz to appear on the live leaderboard.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.06] bg-[#070B14] font-mono-tabular text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-5 py-3">Rank</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Level</th>
                      <th className="px-4 py-3">Modules</th>
                      <th className="px-4 py-3">Quizzes</th>
                      <th className="px-4 py-3">Sessions</th>
                      <th className="px-4 py-3">Last Active</th>
                      <th className="px-5 py-3 text-right">Total XP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {leaderboard.map((entry, idx) => {
                      const rank = idx + 1;
                      const isSelf = Boolean(entry.isSelf) || entry.studentId === studentId;
                      const isRecent =
                        Date.now() - new Date(entry.lastActiveAt).getTime() < 5 * 60 * 1000;
                      const rankColor =
                        rank === 1
                          ? 'text-amber-300 font-bold'
                          : rank === 2
                            ? 'text-slate-200 font-bold'
                            : rank === 3
                              ? 'text-orange-300 font-bold'
                              : 'text-slate-400';

                      return (
                        <tr
                          key={isSelf ? entry.studentId : `peer-${idx}-${entry.studentId}`}
                          className={
                            isSelf
                              ? 'bg-emerald-500/[0.08] text-slate-100'
                              : 'text-slate-300 hover:bg-white/[0.02]'
                          }
                        >
                          <td className={`px-5 py-3.5 font-mono-tabular ${rankColor}`}>
                            #{rank}
                          </td>
                          <td className="px-4 py-3.5 font-medium">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  isRecent ? 'bg-emerald-400' : 'bg-slate-600'
                                }`}
                                title={isRecent ? 'Recently active' : 'Offline'}
                              />
                              <span className="font-semibold text-slate-100">{entry.name}</span>
                              {isSelf && (
                                <span className="font-mono-tabular text-[11px] font-semibold text-emerald-400">
                                  (You)
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono-tabular text-cyan-300">
                            Lv.{entry.currentLevel}
                          </td>
                          <td className="px-4 py-3.5 font-mono-tabular">
                            {entry.modulesCompleted}/12
                          </td>
                          <td className="px-4 py-3.5 font-mono-tabular">
                            {entry.quizzesCompleted}
                          </td>
                          <td className="px-4 py-3.5 font-mono-tabular">
                            {entry.sessionsCount}
                          </td>
                          <td className="px-4 py-3.5 font-mono-tabular text-slate-400">
                            {formatRelativeTime(entry.lastActiveAt)}
                          </td>
                          <td className="px-5 py-3.5 text-right font-mono-tabular text-sm font-bold text-emerald-400">
                            {entry.totalXp} XP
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
      )}
    </div>
  );
};

