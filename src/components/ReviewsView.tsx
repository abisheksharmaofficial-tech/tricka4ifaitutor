import React, { useState } from 'react';
import { Star, Send, MessageSquareHeart } from 'lucide-react';
import type { StudentReview } from '../types';

interface ReviewsViewProps {
  reviews: StudentReview[];
  defaultAuthor?: string;
  studentHeaders?: Record<string, string>;
  onReviewAdded: (updatedReviews: StudentReview[]) => void;
  onNotify?: (title: string, message: string, tone?: 'success' | 'info' | 'error') => void;
}

export const ReviewsView: React.FC<ReviewsViewProps> = ({
  reviews,
  defaultAuthor = '',
  studentHeaders,
  onReviewAdded,
  onNotify,
}) => {
  const [author, setAuthor] = useState(defaultAuthor);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / reviews.length).toFixed(1)
      : '—';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!author.trim() || !comment.trim()) {
      setErrorMsg('দয়া করে আপনার নাম এবং মতামত লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(studentHeaders || {}) },
        body: JSON.stringify({
          author: author.trim(),
          rating,
          comment: comment.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'রিভিউ সেভ করা যায়নি');
      }
      if (Array.isArray(data.reviews)) {
        onReviewAdded(data.reviews);
      }
      setComment('');
      setRating(5);
      onNotify?.('মতামত সংরক্ষিত হয়েছে', 'আপনার মূল্যবান ফিডব্যাকের জন্য ধন্যবাদ!', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'মতামত পাঠানো যায়নি');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Interactive 5-Star Submission Form */}
        <form
          onSubmit={handleSubmit}
          className="glass-panel flex flex-col gap-4 rounded-2xl p-6 lg:col-span-5"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15">
              <MessageSquareHeart className="h-5 w-5 text-amber-400" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-100">
                আপনার মতামত দিন
              </h2>
              <p className="text-xs text-slate-400">
                TRICK A4IF CYBER TEAM · HTML5 AI Tutor অভিজ্ঞতা কেমন লাগলো তা ৫-স্টার রেটিংয়ে জানান
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-4">
            <div className="mb-2 text-xs font-medium text-slate-400">রেটিং নির্বাচন করুন</div>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((starVal) => {
                const active = starVal <= (hoverRating || rating);
                return (
                  <button
                    key={starVal}
                    type="button"
                    aria-label={`${starVal} Star`}
                    onMouseEnter={() => setHoverRating(starVal)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(starVal)}
                    className="rounded-lg p-1.5 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`h-6 w-6 transition-colors ${
                        active ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                      }`}
                    />
                  </button>
                );
              })}
              <span className="ml-2 font-mono-tabular text-xs font-semibold text-amber-300">
                {rating} / 5
              </span>
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-300">শিক্ষার্থীর নাম</span>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="rounded-xl border border-white/[0.1] bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-500"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-300">মতামত / অভিজ্ঞতা</span>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="resize-none rounded-xl border border-white/[0.1] bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-500"
            />
          </label>

          {errorMsg && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-glossy btn-primary-neon inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{submitting ? 'সাবমিট হচ্ছে...' : 'মতামত সাবমিট করুন'}</span>
          </button>
        </form>

        {/* Live Student Review Feed */}
        <div className="glass-panel flex flex-col rounded-2xl p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
            <div>
              <h3 className="font-display text-base font-bold text-slate-100">
                শিক্ষার্থীদের রিভিউ ফিড
              </h3>
              <p className="text-xs text-slate-400">
                মোট সংরক্ষিত মতামত: <span className="font-mono-tabular text-slate-200">{reviews.length}</span>
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              <span className="font-mono-tabular text-sm font-bold text-amber-300">
                {avgRating} / 5
              </span>
            </div>
          </div>

          {reviews.length === 0 ? (
            <div className="my-auto flex flex-col items-center justify-center py-12 text-center">
              <Star className="mb-2.5 h-8 w-8 text-slate-600" />
              <p className="max-w-sm text-xs leading-relaxed text-slate-400">
                এখনো কোনো শিক্ষার্থীর মতামত যুক্ত হয়নি। বাম পাশের ফর্ম ব্যবহার করে আপনার প্রথম রিভিউটি যোগ করুন!
              </p>
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto pr-1">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-white/[0.08] bg-[#080C16]/90 p-4"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-slate-100">
                      {rev.author}
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={`h-3.5 w-3.5 ${
                              n <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="font-mono-tabular text-[11px] text-slate-500">
                        {new Date(rev.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
                    {rev.comment}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
