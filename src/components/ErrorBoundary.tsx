import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected application error',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-rose-500/30 bg-slate-900/90 p-6 shadow-2xl space-y-4">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 font-bold text-sm border border-rose-500/30">
              !
            </div>
            <h1 className="text-lg font-bold text-white">কিছু একটা সমস্যা হয়েছে</h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              অ্যাপ্লিকেশন রেন্ডার করার সময় একটি অনপেক্ষিত ত্রুটি ঘটেছে। নিচের রিলোড বাটনে ক্লিক করে পুনরায় চালু করুন।
            </p>
            {this.state.errorMessage ? (
              <div className="rounded-lg bg-slate-950/90 border border-slate-800 px-3 py-2 text-[11px] font-mono text-rose-300 break-words">
                {this.state.errorMessage}
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition"
            >
              পুনরায় লোড করুন
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
