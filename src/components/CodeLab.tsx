import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Copy,
  Check,
  FileCode2,
  Sparkles,
  FileText,
  FileDown,
  Eye,
  Code2,
  Monitor,
  Tablet,
  Smartphone,
  Download,
  CheckCircle2,
  AlertTriangle,
  Award,
  ShieldCheck,
  XCircle,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Terminal,
  Trash2,
} from 'lucide-react';
import { HTML5_MODULES } from '../data/modules';
import { downloadLessonMarkdown, exportLessonPdf } from '../utils/exportLesson';
import type {
  ChatMessage,
  LabVerifyResponse,
  LabViewport,
  QuizAttempt,
  TutorMode,
} from '../types';

interface CodeLabProps {
  latestHtmlCode: string;
  lessonNotes?: string;
  lessonNotesFilename?: string;
  studentName?: string;
  mode: TutorMode;
  currentStep: number;
  currentLevel: number;
  completedModules: number[];
  labMasteredModules: number[];
  messages: ChatMessage[];
  inlineQuizAnswers?: Record<string, number>;
  quizHistory: QuizAttempt[];
  studentHeaders: Record<string, string>;
  onSaveCode: (nextCode: string) => Promise<void> | void;
  onLabVerified?: (result: LabVerifyResponse) => void;
  onSpeakFeedback?: (text: string) => void;
  onNotify?: (title: string, message: string, tone?: 'success' | 'info' | 'error') => void;
}

const TEMPLATES = [
  {
    id: 'basic',
    label: 'Basic',
    code: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>আমার প্রথম HTML5 পেজ</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px; background: #f8fafc; color: #0f172a;">
  <h1>স্বাগতম HTML5 ল্যাবে!</h1>
  <p>আমি <strong>TRICK A4IF CYBER TEAM AI Tutor</strong> এর সাথে HTML5 শিখছি।</p>
</body>
</html>`,
  },
  {
    id: 'semantic',
    label: 'Semantic',
    code: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>সেম্যান্টিক HTML5 পোর্টফোলিও</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #0f172a; color: #e2e8f0; }
    header { background: #111827; padding: 18px 24px; border-bottom: 1px solid #1f2937; display: flex; justify-content: space-between; align-items: center; }
    nav a { color: #34d399; text-decoration: none; margin-left: 16px; font-weight: 600; }
    main { max-width: 780px; margin: 28px auto; padding: 0 20px; }
    article { background: #1e293b; border-radius: 12px; padding: 20px; margin-bottom: 18px; border: 1px solid #334155; }
    footer { text-align: center; padding: 16px; font-size: 13px; color: #94a3b8; }
  </style>
</head>
<body>
  <header>
    <strong>TRICK A4IF CYBER TEAM Studio</strong>
    <nav>
      <a href="#intro">পরিচিতি</a>
      <a href="#contact">যোগাযোগ</a>
    </nav>
  </header>
  <main>
    <article id="intro">
      <h1>আধুনিক সেম্যান্টিক HTML5 লেআউট</h1>
      <p>এখানে <code>&lt;header&gt;</code>, <code>&lt;nav&gt;</code>, <code>&lt;main&gt;</code>, <code>&lt;article&gt;</code> ও <code>&lt;footer&gt;</code> ব্যবহার করা হয়েছে।</p>
    </article>
  </main>
  <footer>TRICK A4IF CYBER TEAM · Code &amp; Preview Lab</footer>
</body>
</html>`,
  },
  {
    id: 'fullstack',
    label: 'Fullstack API',
    code: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>HTML5 + Frontend + Backend JSON Demo</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #0e1117; color: #eef2f7; padding: 24px; }
    .card { max-width: 560px; margin: 0 auto; background: #151922; border: 1px solid #272f3f; border-radius: 14px; padding: 20px; }
    button { background: #10b981; color: #052e16; border: none; border-radius: 10px; padding: 10px 16px; font-weight: 700; cursor: pointer; }
    pre { background: #090d14; border: 1px solid #232a38; border-radius: 10px; padding: 12px; overflow: auto; font-size: 12.5px; color: #38bdf8; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Frontend ↔ Backend JSON সংযোগ</h1>
    <p>HTML5 বাটনে ক্লিক করে JavaScript দিয়ে ব্যাকএন্ড API রেসপন্স দেখুন:</p>
    <button id="loadBtn" type="button">সার্ভার ডেটা লোড করুন</button>
    <pre id="output">বাটনে ক্লিক করলে JSON রেসপন্স এখানে দেখাবে...</pre>
  </main>
  <script>
    document.getElementById('loadBtn').addEventListener('click', () => {
      const sampleApiResponse = {
        status: '200 OK',
        endpoint: '/api/health',
        stack: ['HTML5', 'CSS3', 'JavaScript', 'Node.js API'],
        timestamp: new Date().toLocaleTimeString()
      };
      document.getElementById('output').textContent = JSON.stringify(sampleApiResponse, null, 2);
    });
  </script>
</body>
</html>`,
  },
  {
    id: 'form',
    label: 'Form',
    code: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>HTML5 ভ্যালিডেটেড ফর্ম</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px; max-width: 440px;">
  <main>
    <h1>নিবন্ধন ফর্ম</h1>
    <form onsubmit="event.preventDefault(); document.getElementById('msg').textContent='ফর্ম জমা সম্পন্ন!';">
      <p><label>নাম:<br /><input type="text" required style="width:100%;padding:8px;" /></label></p>
      <p><label>ইমেইল:<br /><input type="email" required style="width:100%;padding:8px;" /></label></p>
      <button type="submit" style="padding:10px 18px;background:#10b981;border:0;border-radius:8px;font-weight:bold;cursor:pointer;">সাবমিট</button>
      <p id="msg" style="color:#059669;font-weight:600;"></p>
    </form>
  </main>
</body>
</html>`,
  },
  {
    id: 'table',
    label: 'Table & SVG',
    code: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>HTML5 টেবিল ও SVG</title>
  <style>table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:10px;text-align:left}th{background:#0f172a;color:#fff}</style>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px;">
  <main>
    <h1>ডেটা টেবিল ও ভেক্টর SVG</h1>
    <table>
      <thead><tr><th>অধ্যায়</th><th>ট্যাগ</th><th>ক্যাটাগরি</th></tr></thead>
      <tbody><tr><td>সেম্যান্টিক</td><td>&lt;main&gt;</td><td>Pro</td></tr><tr><td>ফর্ম</td><td>&lt;input&gt;</td><td>Interactive</td></tr></tbody>
    </table>
  </main>
</body>
</html>`,
  },
] as const;

const QUICK_SNIPPETS = [
  { label: '+ <section>', code: '\n  <section>\n    <h2>নতুন সেকশন</h2>\n    <p>এখানে বিষয়বস্তু লিখুন।</p>\n  </section>\n' },
  { label: '+ <form>', code: '\n  <form>\n    <label>নাম: <input type="text" required /></label>\n    <button type="submit">পাঠান</button>\n  </form>\n' },
  { label: '+ <table>', code: '\n  <table border="1" cellpadding="8">\n    <tr><th>শিরোনাম</th><th>তথ্য</th></tr>\n    <tr><td>আইটেম ১</td><td>মান ১</td></tr>\n  </table>\n' },
  { label: '+ <details>', code: '\n  <details>\n    <summary>বিস্তারিত দেখুন</summary>\n    <p>লুকানো বিবরণ এখানে।</p>\n  </details>\n' },
];

interface LabConsoleEntry {
  id: string;
  level: 'log' | 'warn' | 'error';
  text: string;
  timestamp: string;
}

const CONSOLE_BRIDGE_SCRIPT = `<script>(function(){function send(lvl,args){try{var txt=Array.prototype.slice.call(args).map(function(a){if(typeof a==='string')return a;try{return JSON.stringify(a);}catch(e){return String(a);}}).join(' ');window.parent.postMessage({source:'tricka4if-lab-console',level:lvl,text:txt.slice(0,800)},'*');}catch(e){}}var oLog=console.log,oWarn=console.warn,oErr=console.error;console.log=function(){send('log',arguments);if(oLog)oLog.apply(console,arguments);};console.warn=function(){send('warn',arguments);if(oWarn)oWarn.apply(console,arguments);};console.error=function(){send('error',arguments);if(oErr)oErr.apply(console,arguments);};window.addEventListener('error',function(ev){send('error',[ev.message||'Runtime error']);});window.addEventListener('unhandledrejection',function(ev){send('error',['Promise rejected:',ev.reason]);});})();</script>`;

const PREVIEW_SANDBOX_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https: blob:; media-src data: https: blob:; font-src data: https:; connect-src 'none'; form-action 'none';" />`;

function injectConsoleBridge(html: string): string {
  const source = String(html || '').replace(
    /<meta[^>]*http-equiv\s*=\s*["']?Content-Security-Policy["']?[^>]*>/gi,
    ''
  );
  const injectedHead = `${PREVIEW_SANDBOX_CSP}\n${CONSOLE_BRIDGE_SCRIPT}`;
  if (/<head[^>]*>/i.test(source)) {
    return source.replace(/<head[^>]*>/i, (m) => `${m}\n${injectedHead}`);
  }
  return `${injectedHead}\n${source}`;
}

export const CodeLab: React.FC<CodeLabProps> = ({
  latestHtmlCode,
  lessonNotes,
  lessonNotesFilename,
  studentName,
  mode,
  currentStep,
  currentLevel,
  completedModules,
  labMasteredModules,
  messages,
  inlineQuizAnswers,
  quizHistory,
  studentHeaders,
  onSaveCode,
  onLabVerified,
  onSpeakFeedback,
  onNotify,
}) => {
  const [draftCode, setDraftCode] = useState(latestHtmlCode || TEMPLATES[0].code);
  const [previewSrcDoc, setPreviewSrcDoc] = useState(latestHtmlCode || TEMPLATES[0].code);
  const [autoRun, setAutoRun] = useState(true);
  const [viewport, setViewport] = useState<LabViewport>('desktop');
  const [copied, setCopied] = useState(false);
  const [running, setRunning] = useState(false);
  const previewIframeRef = useRef<HTMLIFrameElement | null>(null);
  const [consoleLogs, setConsoleLogs] = useState<LabConsoleEntry[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(false);

  // Hands-on HTML5 Challenge & Auto-Grader state
  const [challengeLevel, setChallengeLevel] = useState<number>(currentLevel || 0);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<LabVerifyResponse | null>(null);
  const [challengeOpen, setChallengeOpen] = useState(true);

  useEffect(() => {
    setChallengeLevel(currentLevel || 0);
    setVerifyResult(null);
  }, [currentLevel]);

  useEffect(() => {
    const nextCode = latestHtmlCode && latestHtmlCode.trim() ? latestHtmlCode : TEMPLATES[0].code;
    setDraftCode(nextCode);
    setPreviewSrcDoc(nextCode);
  }, [latestHtmlCode]);

  useEffect(() => {
    if (!autoRun) return;
    const timer = window.setTimeout(() => {
      setPreviewSrcDoc(draftCode);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [autoRun, draftCode]);

  useEffect(() => {
    const handleMessage = (ev: MessageEvent) => {
      if (ev.source !== previewIframeRef.current?.contentWindow) return;
      const payload = ev.data as { source?: string; level?: string; text?: string } | null;
      if (!payload || payload.source !== 'tricka4if-lab-console' || typeof payload.text !== 'string') return;
      const level = payload.level === 'error' ? 'error' : payload.level === 'warn' ? 'warn' : 'log';
      const cleanText = payload.text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, 800);
      const entry: LabConsoleEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        level,
        text: cleanText,
        timestamp: new Date().toLocaleTimeString('en-GB', { hour12: false }),
      };
      setConsoleLogs((prev) => [...prev.slice(-49), entry]);
      if (level === 'error') {
        setConsoleOpen(true);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const bridgedPreviewSrcDoc = useMemo(() => injectConsoleBridge(previewSrcDoc), [previewSrcDoc]);

  const activeModule = useMemo(
    () => HTML5_MODULES.find((m) => m.level === challengeLevel) || HTML5_MODULES[0],
    [challengeLevel]
  );

  const isCompleted = completedModules.includes(challengeLevel);
  const isLabMastered = labMasteredModules.includes(challengeLevel);

  const domAudit = useMemo(() => {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(draftCode, 'text/html');
      const headings = doc.querySelectorAll('h1, h2, h3, h4, h5, h6').length;
      const semantics = doc.querySelectorAll('header, nav, main, section, article, footer, aside').length;
      const imgs = Array.from(doc.querySelectorAll('img'));
      const missingAlt = imgs.filter((img) => !img.getAttribute('alt')?.trim()).length;
      const hasViewport = Boolean(doc.querySelector('meta[name="viewport"]'));
      const hasDoctype = /<!doctype\s+html>/i.test(draftCode);
      const hasTitle = Boolean(doc.querySelector('title')?.textContent?.trim());
      const hasLang = Boolean(doc.documentElement.getAttribute('lang')?.trim());
      const idCounts = new Map<string, number>();
      doc.querySelectorAll('[id]').forEach((el) => {
        const idVal = el.getAttribute('id')?.trim();
        if (idVal) idCounts.set(idVal, (idCounts.get(idVal) || 0) + 1);
      });
      const duplicateIds = Array.from(idCounts.values()).filter((cnt) => cnt > 1).length;
      return { headings, semantics, missingAlt, hasViewport, hasDoctype, hasTitle, hasLang, duplicateIds };
    } catch {
      return {
        headings: 0,
        semantics: 0,
        missingAlt: 0,
        hasViewport: false,
        hasDoctype: false,
        hasTitle: false,
        hasLang: false,
        duplicateIds: 0,
      };
    }
  }, [draftCode]);

  const handleRun = async () => {
    setRunning(true);
    setPreviewSrcDoc(draftCode);
    try {
      await onSaveCode(draftCode);
      onNotify?.('কোড রান ও সংরক্ষিত হয়েছে', 'লাইভ প্রিভিউ আপডেট হয়েছে।', 'success');
    } finally {
      setRunning(false);
    }
  };

  const applyTemplate = async (tplCode: string, label: string) => {
    setDraftCode(tplCode);
    setPreviewSrcDoc(tplCode);
    setVerifyResult(null);
    await onSaveCode(tplCode);
    onNotify?.(`${label} লোড হয়েছে`, 'এডিটর ও প্রিভিউ আপডেট করা হয়েছে।', 'info');
  };

  const handleLoadStarter = async () => {
    await applyTemplate(activeModule.starterCode, `${activeModule.badge} স্টার্টার`);
  };

  const handleVerifyChallenge = async () => {
    setVerifying(true);
    setPreviewSrcDoc(draftCode);
    try {
      const res = await fetch('/api/lab/verify', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...studentHeaders,
        },
        body: JSON.stringify({
          level: challengeLevel,
          code: draftCode,
        }),
      });
      const data = (await res.json()) as LabVerifyResponse & { detail?: string };
      if (!res.ok) {
        throw new Error(data.detail || 'কোড যাচাই করা যায়নি');
      }
      setVerifyResult(data);
      setChallengeOpen(true);
      onLabVerified?.(data);

      if (data.passed) {
        if (data.xpDelta > 0) {
          onNotify?.(
            `${activeModule.badge} পাস হয়েছে! +${data.xpDelta} XP`,
            'সব HTML5 শর্ত পূরণ হয়েছে এবং মডিউল সম্পন্ন হিসেবে যুক্ত হয়েছে।',
            'success'
          );
          onSpeakFeedback?.(
            `দারুণ করেছো! ${activeModule.badge} চ্যালেঞ্জের সব শর্ত ঠিক আছে, তুমি ${data.xpDelta} XP জিতেছো!`
          );
        } else {
          onNotify?.(
            `${activeModule.badge} যাচাই সফল`,
            'সব HTML5 শর্ত পাস করেছে (এই মডিউলের XP আগেই সংগ্রহ হয়েছে)।',
            'success'
          );
        }
      } else {
        onNotify?.(
          `${data.score}/${data.totalChecks} শর্ত পূরণ হয়েছে`,
          'লাল চিহ্নিত হিন্ট দেখে কোড ঠিক করে আবার যাচাই করো।',
          'info'
        );
      }
    } catch (err) {
      onNotify?.(
        'যাচাই ত্রুটি',
        err instanceof Error ? err.message : 'সার্ভারে সংযোগ দেওয়া যায়নি',
        'error'
      );
    } finally {
      setVerifying(false);
    }
  };

  const insertSnippet = (snippet: string) => {
    if (draftCode.includes('</body>')) {
      setDraftCode(draftCode.replace('</body>', `${snippet}</body>`));
    } else {
      setDraftCode(`${draftCode}${snippet}`);
    }
  };

  const handleDownloadHtml = () => {
    const blob = new Blob([draftCode], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cyber-team-lesson-step-${currentStep}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 400);
    onNotify?.('.html ডাউনলোড হয়েছে', 'আপনার HTML5 ফাইল সেভ হয়েছে।', 'success');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftCode);
      setCopied(true);
      onNotify?.('কোড কপি করা হয়েছে', 'ক্লিপবোর্ডে HTML5 কোড সংরক্ষিত হয়েছে।', 'success');
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const previewWidthClass =
    viewport === 'mobile'
      ? 'w-[375px] max-w-full rounded-xl border border-white/15 shadow-2xl'
      : viewport === 'tablet'
        ? 'w-[768px] max-w-full rounded-xl border border-white/15 shadow-2xl'
        : 'w-full';

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3.5 sm:p-5 lg:overflow-hidden">
      {/* Toolbar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15">
            <Code2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-slate-100">
              Code &amp; Preview Lab
            </h2>
            <p className="text-[11px] text-slate-400">
              HTML5 অটো-গ্রেডার চ্যালেঞ্জ, রেস্পন্সিভ প্রিভিউ এবং স্ট্রাকচার অডিট
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl.code, `${tpl.label} টেমপ্লেট`)}
              className="btn-glossy inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-[#141A29] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:bg-[#1B2438]"
            >
              <FileCode2 className="h-3.5 w-3.5 text-cyan-400" />
              <span>{tpl.label}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => setAutoRun((v) => !v)}
            className={`btn-glossy inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
              autoRun
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-white/[0.1] bg-[#141A29] text-slate-400'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{autoRun ? 'Auto: ON' : 'Auto: OFF'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="btn-glossy inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-[#141A29] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/25"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadHtml}
            className="btn-glossy hidden items-center gap-1 rounded-xl border border-white/[0.1] bg-[#141A29] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/25 sm:inline-flex"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            <span>.HTML</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadLessonMarkdown({
                mode,
                currentStep,
                currentLevel,
                moduleTitle: activeModule.title,
                studentName,
                lessonNotes: lessonNotes || draftCode,
                lessonNotesFilename,
                latestHtmlCode: draftCode,
                messages,
                inlineQuizAnswers,
                quizHistory,
              })
            }
            className="btn-glossy hidden items-center gap-1 rounded-xl border border-white/[0.1] bg-[#141A29] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/25 md:inline-flex"
          >
            <FileText className="h-3.5 w-3.5 text-sky-400" />
            <span>MD</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportLessonPdf({
                mode,
                currentStep,
                currentLevel,
                moduleTitle: activeModule.title,
                studentName,
                lessonNotes: lessonNotes || draftCode,
                lessonNotesFilename,
                latestHtmlCode: draftCode,
                messages,
                inlineQuizAnswers,
                quizHistory,
              });
              onNotify?.(
                'PDF এক্সপোর্ট সম্পন্ন',
                'বর্তমান লেসন নোট ও চ্যাট ইতিহাস PDF হিসেবে ডাউনলোড হয়েছে।',
                'success'
              );
            }}
            className="btn-glossy inline-flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:border-amber-400/50 hover:bg-amber-500/20"
          >
            <FileDown className="h-3.5 w-3.5 text-amber-400" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            disabled={running}
            onClick={handleRun}
            className="btn-glossy btn-primary-neon inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>{running ? 'Saving...' : 'Run & Save'}</span>
          </button>
        </div>
      </div>

      {/* Hands-on HTML5 Challenge & Auto-Grader Panel */}
      <div className="glass-panel rounded-2xl border border-emerald-500/20 bg-[#0B1220]/90 px-3.5 py-2.5 sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/15">
              <Award className="h-4 w-4 text-amber-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-100">
                  HTML5 চ্যালেঞ্জ ও অটো-গ্রেডার
                </span>
                <select
                  aria-label="চ্যালেঞ্জ মডিউল নির্বাচন"
                  value={challengeLevel}
                  onChange={(e) => {
                    setChallengeLevel(Number(e.target.value));
                    setVerifyResult(null);
                  }}
                  className="rounded-lg border border-white/15 bg-[#060911] px-2 py-1 text-xs font-semibold text-emerald-300 outline-none focus:border-emerald-400"
                >
                  {HTML5_MODULES.map((mod) => (
                    <option key={mod.level} value={mod.level}>
                      {mod.badge}: {mod.title}
                    </option>
                  ))}
                </select>

                {isLabMastered ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    Mastered
                  </span>
                ) : isCompleted ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                    Completed (+15 Lab Bonus বাকি)
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                    পাস করলে +40 XP
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11.5px] text-slate-300">
                <span className="font-semibold text-cyan-300">মিশন:</span>{' '}
                {activeModule.missionSummary || activeModule.topic}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadStarter}
              className="btn-glossy inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#141A29] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400/40"
            >
              <RotateCcw className="h-3.5 w-3.5 text-cyan-300" />
              <span>স্টার্টার কোড লোড</span>
            </button>

            <button
              type="button"
              disabled={verifying}
              onClick={handleVerifyChallenge}
              className="btn-glossy inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-lg hover:brightness-105 disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{verifying ? 'যাচাই চলছে...' : 'কোড যাচাই ও XP নিন'}</span>
            </button>

            <button
              type="button"
              onClick={() => setChallengeOpen((v) => !v)}
              aria-label="চ্যালেঞ্জ বিস্তারিত দেখুন বা লুকান"
              className="rounded-lg border border-white/10 bg-[#141A29] p-1.5 text-slate-400 hover:text-slate-100"
            >
              {challengeOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {challengeOpen && verifyResult && (
          <div className="mt-2.5 border-t border-white/[0.08] pt-2.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className={`font-semibold ${
                  verifyResult.passed ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                ফলাফল: {verifyResult.score}/{verifyResult.totalChecks} শর্ত পাস{' '}
                {verifyResult.passed ? '— অভিনন্দন!' : '— নিচের হিন্ট দেখে ঠিক করো'}
              </span>
              {verifyResult.xpDelta > 0 && (
                <span className="font-mono-tabular font-bold text-emerald-300">
                  +{verifyResult.xpDelta} XP অর্জিত!
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
              {verifyResult.checks.map((chk) => (
                <div
                  key={chk.id}
                  className={`rounded-xl border px-2.5 py-2 text-[11.5px] ${
                    chk.passed
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    {chk.passed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                    )}
                    <span className="truncate">{chk.label}</span>
                  </div>
                  {!chk.passed && (
                    <p className="mt-1 text-[11px] leading-snug text-rose-200/90">
                      হিন্ট: {chk.hint}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Quick Tag Snippets + Live DOM Audit Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11.5px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-500">Quick Insert:</span>
          {QUICK_SNIPPETS.map((snip) => (
            <button
              key={snip.label}
              type="button"
              onClick={() => insertSnippet(snip.code)}
              className="rounded-lg border border-white/[0.08] bg-[#0B101C] px-2.5 py-1 font-mono-tabular text-[11px] text-cyan-300 transition-colors hover:border-cyan-500/40 hover:bg-[#11192C]"
            >
              {snip.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[11px] text-slate-400">
          <span className={domAudit.hasDoctype ? 'text-emerald-400' : 'text-amber-400'}>
            {domAudit.hasDoctype ? '✓ DOCTYPE' : 'Missing DOCTYPE'}
          </span>
          <span aria-hidden="true">·</span>
          <span className={domAudit.hasLang ? 'text-emerald-400' : 'text-amber-400'}>
            {domAudit.hasLang ? '✓ lang' : 'No lang'}
          </span>
          <span aria-hidden="true">·</span>
          <span className={domAudit.hasTitle ? 'text-emerald-400' : 'text-amber-400'}>
            {domAudit.hasTitle ? '✓ <title>' : 'No <title>'}
          </span>
          <span aria-hidden="true">·</span>
          <span>Headings: {domAudit.headings}</span>
          <span aria-hidden="true">·</span>
          <span>Semantic: {domAudit.semantics}</span>
          <span aria-hidden="true">·</span>
          <span className={domAudit.hasViewport ? 'text-emerald-400' : 'text-slate-400'}>
            {domAudit.hasViewport ? '✓ Viewport' : 'No Viewport'}
          </span>
          {domAudit.duplicateIds > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-rose-400">{domAudit.duplicateIds} dup id</span>
            </>
          )}
          {domAudit.missingAlt > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-400">
                <AlertTriangle className="h-3 w-3" />
                {domAudit.missingAlt} img missing alt
              </span>
            </>
          )}
          {domAudit.missingAlt === 0 &&
            domAudit.hasDoctype &&
            domAudit.hasTitle &&
            domAudit.duplicateIds === 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  Clean Structure
                </span>
              </>
            )}
        </div>
      </div>

      {/* Split Editor + Responsive Sandbox Preview */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="glass-panel flex min-h-[260px] flex-col overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0B101B] px-4 py-2 text-xs">
            <span className="font-mono-tabular font-semibold text-emerald-400">index.html</span>
            <span className="font-mono-tabular text-[11px] text-slate-400">
              {draftCode.split('\n').length} lines · {draftCode.length} chars
            </span>
          </div>
          <textarea
            value={draftCode}
            onChange={(e) => setDraftCode(e.target.value)}
            spellCheck={false}
            aria-label="HTML5 Code Editor"
            className="min-h-0 flex-1 resize-none bg-[#060911] p-4 font-mono-tabular text-[12.5px] leading-relaxed text-slate-100 outline-none"
          />
        </div>

        <div className="glass-panel flex min-h-[260px] flex-col overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0B101B] px-4 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
              <Eye className="h-3.5 w-3.5 text-amber-400" />
              <span>Live Browser Output</span>
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConsoleOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                  consoleLogs.some((l) => l.level === 'error')
                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                    : consoleOpen
                      ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/[0.08] bg-[#060911] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Terminal className="h-3 w-3" />
                <span>Console ({consoleLogs.length})</span>
              </button>

              {/* Responsive Viewport Switcher */}
              <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#060911] p-0.5">
                {(
                  [
                    { id: 'desktop', label: 'Desktop', icon: <Monitor className="h-3 w-3" /> },
                    { id: 'tablet', label: 'Tablet', icon: <Tablet className="h-3 w-3" /> },
                    { id: 'mobile', label: 'Mobile', icon: <Smartphone className="h-3 w-3" /> },
                  ] as const
                ).map((vp) => (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => setViewport(vp.id)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      viewport === vp.id
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {vp.icon}
                    <span>{vp.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 items-stretch justify-center overflow-auto bg-[#04070D] p-2">
            <iframe
              ref={previewIframeRef}
              title="Code Lab Live Preview"
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              srcDoc={bridgedPreviewSrcDoc}
              className={`h-full border-0 bg-white transition-all duration-200 ${previewWidthClass}`}
            />
          </div>

          {consoleOpen && (
            <div className="flex max-h-36 flex-col border-t border-white/[0.08] bg-[#060911]">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-1.5 text-[11px]">
                <span className="font-mono-tabular font-semibold text-cyan-300">
                  Sandbox Console Output
                </span>
                <button
                  type="button"
                  onClick={() => setConsoleLogs([])}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              </div>
              <div className="flex-1 space-y-1 overflow-y-auto px-3 py-2 font-mono-tabular text-[11px]">
                {consoleLogs.length === 0 ? (
                  <p className="text-slate-500">কোনো console.log বা runtime error পাওয়া যায়নি।</p>
                ) : (
                  consoleLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className={`flex items-start gap-2 rounded px-1.5 py-0.5 ${
                        entry.level === 'error'
                          ? 'bg-rose-500/10 text-rose-300'
                          : entry.level === 'warn'
                            ? 'bg-amber-500/10 text-amber-200'
                            : 'text-slate-300'
                      }`}
                    >
                      <span className="shrink-0 text-[10px] text-slate-500">{entry.timestamp}</span>
                      <span className="uppercase text-[10px] font-bold">{entry.level}</span>
                      <span className="break-all">{entry.text}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
