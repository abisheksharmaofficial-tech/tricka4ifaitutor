import type { Html5Module, ModuleCategoryMeta } from '../types';

export const MODULE_CATEGORIES: ModuleCategoryMeta[] = [
  {
    id: 'all',
    label: 'All Modules',
    shortLabel: 'All',
    description: 'Complete 12-module HTML5 curriculum from Level 0 to Pro',
  },
  {
    id: 'foundations',
    label: 'Foundations & Basics',
    shortLabel: 'Foundations',
    description: 'Web fundamentals, first tags, and HTML5 document skeleton (Lv.0–Lv.2)',
  },
  {
    id: 'content',
    label: 'Media, Links & Data',
    shortLabel: 'Media & Data',
    description: 'Hyperlinks, images, lists, and structured tables (Lv.3–Lv.6)',
  },
  {
    id: 'forms',
    label: 'Forms & Interactive',
    shortLabel: 'Forms',
    description: 'User input controls, forms, and HTML5 validation (Lv.7–Lv.8)',
  },
  {
    id: 'pro',
    label: 'Semantic & Pro SEO',
    shortLabel: 'Semantic & SEO',
    description: 'Semantic layouts, audio/video/SVG, SEO, and ARIA accessibility (Lv.9–Lv.11)',
  },
];

export const HTML5_MODULES: Html5Module[] = [
  {
    level: 0,
    code: '01',
    badge: 'Lv.0',
    category: 'foundations',
    categoryLabel: 'Foundations & Basics',
    difficulty: 'Beginner',
    durationMin: 8,
    title: 'পরিচিতি ও বেসিক ধারণা',
    topic: 'ওয়েবসাইট কী, HTML পূর্ণরূপ, Notepad ও Browser',
    tags: ['html', 'website', 'browser', 'notepad', 'concept', 'শুরু'],
    missionSummary: '<!DOCTYPE html> ও <html> দিয়ে পেজ শুরু করে একটি <h1> শিরোনাম এবং <p> প্যারাগ্রাফ লেখো।',
    prompt: 'Level 0 থেকে শুরু করো: ওয়েবসাইট কী এবং HTML কীভাবে কাজ করে তা সহজ বাংলায় বোঝাও (কোনো জটিল কোড ছাড়া)।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>আমার প্রথম ওয়েব পরিচিতি</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px; line-height: 1.6;">
  <h1>হ্যালো ওয়েব দুনিয়া!</h1>
  <p>HTML-এর পূর্ণরূপ হলো HyperText Markup Language — যা ওয়েবপেজের কাঠামো তৈরি করে।</p>
</body>
</html>`,
  },
  {
    level: 1,
    code: '02',
    badge: 'Lv.1',
    category: 'foundations',
    categoryLabel: 'Foundations & Basics',
    difficulty: 'Beginner',
    durationMin: 10,
    title: 'প্রথম ট্যাগ ও টেক্সট ফরম্যাটিং',
    topic: '<h1>-<h6>, <p>, <br>, <strong>, <em>',
    tags: ['h1', 'p', 'br', 'strong', 'em', 'heading', 'paragraph'],
    missionSummary: '<h1>, উপ-শিরোনাম (<h2>–<h6>), <p> এবং <strong> বা <em> ট্যাগ ব্যবহার করো।',
    prompt: 'Level 1 শেখাও: HTML5-এর প্রথম ট্যাগ <h1> থেকে <h6>, <p>, <br>, <strong> এবং <em>।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>হেডিং ও টেক্সট ফরম্যাটিং</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px;">
  <h1>প্রধান শিরোনাম (H1)</h1>
  <h2>উপ-শিরোনাম (H2)</h2>
  <p>এটি একটি সাধারণ প্যারাগ্রাফ। এখানে <strong>গুরুত্বপূর্ণ লেখা</strong> এবং <em>বাঁকা লেখা</em> দেখানো হয়েছে।<br />নতুন লাইনে শুরু হলো।</p>
</body>
</html>`,
  },
  {
    level: 2,
    code: '03',
    badge: 'Lv.2',
    category: 'foundations',
    categoryLabel: 'Foundations & Basics',
    difficulty: 'Beginner',
    durationMin: 12,
    title: 'ডকুমেন্ট স্কেলেটন ও অ্যাট্রিবিউট',
    topic: '!DOCTYPE, <html>, <head>, <body>, id/class',
    tags: ['doctype', 'html', 'head', 'body', 'id', 'class', 'attribute'],
    missionSummary: '<!DOCTYPE html>, <head>-এ <title>, <body> এবং একটি ট্যাগে id="..." ও class="..." যোগ করো।',
    prompt: 'Level 2 শেখাও: <!DOCTYPE html>, <html>, <head>, <body> এবং id/class অ্যাট্রিবিউট।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ডকুমেন্ট স্কেলেটন ও অ্যাট্রিবিউট</title>
  <style>
    .highlight { background: #ecfdf5; border: 1px solid #10b981; padding: 14px; border-radius: 10px; }
  </style>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px;">
  <div id="main-card" class="highlight">
    <h2>id এবং class অ্যাট্রিবিউট</h2>
    <p>একই পেজে <code>id</code> ইউনিক হয়, আর <code>class</code> একাধিক জায়গায় ব্যবহার করা যায়।</p>
  </div>
</body>
</html>`,
  },
  {
    level: 3,
    code: '04',
    badge: 'Lv.3',
    category: 'content',
    categoryLabel: 'Media, Links & Data',
    difficulty: 'Beginner',
    durationMin: 12,
    title: 'হাইপারলিংক ও নেভিগেশন',
    topic: '<a href>, target="_blank", mailto:, tel:',
    tags: ['a', 'href', 'link', 'target', 'mailto', 'tel', 'navigation'],
    missionSummary: '<a href="...">, target="_blank" এবং mailto: বা tel: লিংক তৈরি করো।',
    prompt: 'Level 3 শেখাও: হাইপারলিংক <a href>, target="_blank", mailto: এবং tel: ব্যবহার।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>হাইপারলিংক ও নেভিগেশন</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px;">
  <h2>দরকারি লিংক সমূহ</h2>
  <p><a href="https://developer.mozilla.org" target="_blank" rel="noopener">MDN Web Docs (নতুন ট্যাবে খুলবে)</a></p>
  <p><a href="mailto:support@tricka4if.org">ইমেইল পাঠান (mailto:)</a></p>
  <p><a href="tel:+8801700000000">কল করুন (tel:)</a></p>
</body>
</html>`,
  },
  {
    level: 4,
    code: '05',
    badge: 'Lv.4',
    category: 'content',
    categoryLabel: 'Media, Links & Data',
    difficulty: 'Intermediate',
    durationMin: 14,
    title: 'ছবি ও ভিজ্যুয়াল মিডিয়া',
    topic: '<img>, alt, <figure>, <picture>, Favicon',
    tags: ['img', 'alt', 'figure', 'figcaption', 'picture', 'favicon', 'image'],
    missionSummary: '<figure> ও <figcaption>-এর ভেতরে alt="..." সহ <img> অথবা <svg> রাখো।',
    prompt: 'Level 4 শেখাও: <img>, alt অ্যাট্রিবিউট, <figure>, <picture> এবং Favicon যুক্ত করা।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>ভিজ্যুয়াল মিডিয়া ও Figure</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px;">
  <figure style="margin:0; padding:16px; border:1px solid #cbd5e1; border-radius:12px; max-width:360px;">
    <svg width="100%" height="140" viewBox="0 0 320 140" role="img" aria-label="HTML5 Studio Vector Preview">
      <rect width="320" height="140" rx="10" fill="#0f172a" />
      <circle cx="80" cy="70" r="34" fill="#10b981" />
      <text x="135" y="76" fill="#f8fafc" font-size="18" font-family="sans-serif">HTML5 Figure</text>
    </svg>
    <figcaption style="margin-top:8px; color:#475569; font-size:13px;">চিত্র ১: &lt;figure&gt; এবং &lt;figcaption&gt;-এর ব্যবহার।</figcaption>
  </figure>
</body>
</html>`,
  },
  {
    level: 5,
    code: '06',
    badge: 'Lv.5',
    category: 'content',
    categoryLabel: 'Media, Links & Data',
    difficulty: 'Beginner',
    durationMin: 10,
    title: 'লিস্ট ও তালিকা তৈরি',
    topic: '<ul>, <ol>, <li>, <dl>',
    tags: ['ul', 'ol', 'li', 'dl', 'dt', 'dd', 'list'],
    missionSummary: 'অন্তত ২টি <li> আইটেমসহ <ul> ও <ol> (বা <dl>) তালিকা তৈরি করো।',
    prompt: 'Level 5 শেখাও: HTML5 লিস্ট — <ul>, <ol>, <li> এবং description list <dl>।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>HTML5 লিস্ট</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px;">
  <h3>Unordered List (&lt;ul&gt;)</h3>
  <ul>
    <li>HTML5 স্ট্রাকচার</li>
    <li>CSS3 ডিজাইন</li>
    <li>JavaScript লজিক</li>
  </ul>
  <h3>Ordered List (&lt;ol&gt;)</h3>
  <ol>
    <li>ফাইল তৈরি করুন</li>
    <li>কোড লিখুন</li>
    <li>ব্রাউজারে ওপেন করুন</li>
  </ol>
</body>
</html>`,
  },
  {
    level: 6,
    code: '07',
    badge: 'Lv.6',
    category: 'content',
    categoryLabel: 'Media, Links & Data',
    difficulty: 'Intermediate',
    durationMin: 15,
    title: 'টেবিল ও ডেটা স্ট্রাকচার',
    topic: '<table>, <tr>/<td>, colspan, rowspan',
    tags: ['table', 'tr', 'td', 'th', 'thead', 'tbody', 'colspan', 'rowspan'],
    missionSummary: '<table>, <tr>, <th>, <td> এবং colspan বা rowspan ব্যবহার করে টেবিল বানাও।',
    prompt: 'Level 6 শেখাও: <table>, <thead>, <tr>, <th>, <td> এবং colspan/rowspan।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>HTML5 টেবিল স্ট্রাকচার</title>
  <style>
    table { width: 100%; border-collapse: collapse; font-family: sans-serif; }
    th, td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
    th { background: #0f172a; color: #f8fafc; }
  </style>
</head>
<body style="padding: 24px;">
  <table>
    <thead>
      <tr><th>মডিউল</th><th>ট্যাগ</th><th>ক্যাটাগরি</th></tr>
    </thead>
    <tbody>
      <tr><td>লিংক</td><td>&lt;a href&gt;</td><td>Content</td></tr>
      <tr><td>টেবিল</td><td>&lt;table&gt;</td><td>Data</td></tr>
      <tr><td colspan="3">মোট ২টি প্র্যাকটিস উদাহরণ (colspan="3")</td></tr>
    </tbody>
  </table>
</body>
</html>`,
  },
  {
    level: 7,
    code: '08',
    badge: 'Lv.7',
    category: 'forms',
    categoryLabel: 'Forms & Interactive',
    difficulty: 'Intermediate',
    durationMin: 16,
    title: 'ফর্ম ও ইউজার ইনপুট',
    topic: '<form>, <input>, <select>, <textarea>',
    tags: ['form', 'input', 'label', 'select', 'option', 'textarea', 'button'],
    missionSummary: '<form>-এর ভেতর <label>, <input>, <select>/<textarea> ও সাবমিট <button> রাখো।',
    prompt: 'Level 7 শেখাও: <form>, <label>, <input>, <select> এবং <textarea> দিয়ে ফর্ম তৈরি।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>HTML5 ইন্টারেক্টিভ ফর্ম</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px; max-width: 420px;">
  <h2>শিক্ষার্থী নিবন্ধন ফর্ম</h2>
  <form onsubmit="event.preventDefault(); document.getElementById('out').textContent='ফর্ম সফলভাবে জমা হয়েছে!';">
    <p><label>নাম:<br /><input type="text" required style="width:100%;padding:8px;" /></label></p>
    <p><label>কোর্স:<br />
      <select style="width:100%;padding:8px;">
        <option>HTML5 Zero to Pro</option>
        <option>Semantic Web Design</option>
      </select>
    </label></p>
    <p><label>মতামত:<br /><textarea rows="3" style="width:100%;padding:8px;"></textarea></label></p>
    <button type="submit" style="padding:10px 18px;background:#10b981;border:0;border-radius:8px;font-weight:bold;cursor:pointer;">জমা দিন</button>
    <p id="out" style="color:#059669;font-weight:600;"></p>
  </form>
</body>
</html>`,
  },
  {
    level: 8,
    code: '09',
    badge: 'Lv.8',
    category: 'forms',
    categoryLabel: 'Forms & Interactive',
    difficulty: 'Intermediate',
    durationMin: 15,
    title: 'ফর্ম ভ্যালিডেশন ও কন্ট্রোল',
    topic: 'required, pattern, <fieldset>, <datalist>',
    tags: ['required', 'pattern', 'fieldset', 'legend', 'datalist', 'validation'],
    missionSummary: '<form>-এ <fieldset>, <legend>, required ইনপুট এবং <datalist> বা pattern যোগ করো।',
    prompt: 'Level 8 শেখাও: HTML5 ফর্ম ভ্যালিডেশন — required, pattern, <fieldset> এবং <datalist>।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>ফর্ম ভ্যালিডেশন</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px; max-width: 440px;">
  <form onsubmit="event.preventDefault(); document.getElementById('val-msg').textContent='ভ্যালিডেশন পাস হয়েছে!';">
    <fieldset style="border-radius:10px;padding:16px;">
      <legend>নিরাপদ ইনপুট ভ্যালিডেশন</legend>
      <p><label>ইমেইল (Required):<br /><input type="email" required style="width:100%;padding:8px;" /></label></p>
      <p><label>শহর নির্বাচন (Datalist):<br /><input list="cities" required style="width:100%;padding:8px;" /></label></p>
      <datalist id="cities">
        <option value="Dhaka" />
        <option value="Chattogram" />
        <option value="Sylhet" />
      </datalist>
      <button type="submit" style="padding:8px 16px;">যাচাই করুন</button>
      <p id="val-msg" style="color:#059669;font-weight:600;margin-top:8px;"></p>
    </fieldset>
  </form>
</body>
</html>`,
  },
  {
    level: 9,
    code: '10',
    badge: 'Lv.9',
    category: 'pro',
    categoryLabel: 'Semantic & Pro SEO',
    difficulty: 'Advanced',
    durationMin: 16,
    title: 'সেম্যান্টিক HTML5 লেআউট',
    topic: '<header>, <nav>, <main>, <footer>, <details>',
    tags: ['semantic', 'header', 'nav', 'main', 'section', 'article', 'footer', 'details'],
    missionSummary: '<header>, <nav>, <main>, <footer> এবং <article> বা <details> দিয়ে লেআউট বানাও।',
    prompt: 'Level 9 শেখাও: সেম্যান্টিক HTML5 ট্যাগ — <header>, <nav>, <main>, <article>, <footer> এবং <details>।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>সেম্যান্টিক HTML5 লেআউট</title>
  <style>
    body{margin:0;font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0}
    header,footer{background:#111827;padding:16px 24px}
    main{max-width:720px;margin:20px auto;padding:0 20px}
    article{background:#1e293b;padding:18px;border-radius:12px}
  </style>
</head>
<body>
  <header><strong>TRICK A4IF CYBER TEAM</strong> · <nav style="display:inline;margin-left:12px;"><a href="#sec" style="color:#34d399;">মূল অংশ</a></nav></header>
  <main id="sec">
    <article>
      <h1>সেম্যান্টিক ওয়েব কাঠামো</h1>
      <p>সার্চ ইঞ্জিন ও স্ক্রিন রিডার <code>&lt;main&gt;</code> এবং <code>&lt;article&gt;</code> সহজে বুঝতে পারে।</p>
      <details><summary style="cursor:pointer;color:#34d399;">অতিরিক্ত তথ্য দেখুন</summary><p>এটি &lt;details&gt; ট্যাগ দিয়ে JavaScript ছাড়াই তৈরি!</p></details>
    </article>
  </main>
  <footer>© TRICK A4IF CYBER TEAM · HTML5 Studio</footer>
</body>
</html>`,
  },
  {
    level: 10,
    code: '11',
    badge: 'Lv.10',
    category: 'pro',
    categoryLabel: 'Semantic & Pro SEO',
    difficulty: 'Advanced',
    durationMin: 18,
    title: 'অডিও, ভিডিও, Iframe ও SVG',
    topic: '<audio>, <video>, <iframe>, <svg>, <canvas>',
    tags: ['audio', 'video', 'iframe', 'svg', 'canvas', 'media'],
    missionSummary: '<!DOCTYPE html> সহ <svg> বা <canvas> এবং SVG শেপ বা <audio>/<video> যোগ করো।',
    prompt: 'Level 10 শেখাও: <audio>, <video>, <iframe>, ইনলাইন <svg> এবং <canvas>।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>SVG ও Canvas গ্রাফিক্স</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px;">
  <h2>ইনলাইন ভেক্টর গ্রাফিক্স (&lt;svg&gt;)</h2>
  <svg width="260" height="100" viewBox="0 0 260 100">
    <rect x="4" y="4" width="252" height="92" rx="14" fill="#0f172a" stroke="#10b981" stroke-width="2" />
    <circle cx="52" cy="50" r="24" fill="#10b981" />
    <text x="92" y="55" fill="#f8fafc" font-size="16" font-family="sans-serif">Vector Ready</text>
  </svg>
</body>
</html>`,
  },
  {
    level: 11,
    code: '12',
    badge: 'Lv.11 · Pro',
    category: 'pro',
    categoryLabel: 'Semantic & Pro SEO',
    difficulty: 'Pro',
    durationMin: 20,
    title: 'SEO, মেটা ট্যাগ ও অ্যাক্সেসিবিলিটি',
    topic: '<meta>, viewport, Open Graph, ARIA',
    tags: ['seo', 'meta', 'viewport', 'og', 'open graph', 'aria', 'accessibility'],
    missionSummary: 'viewport ও description <meta>, og:title এবং aria-label/role সহ <main> যোগ করো।',
    prompt: 'Level 11 Pro শেখাও: SEO মেটা ট্যাগ, viewport, Open Graph এবং ARIA অ্যাক্সেসিবিলিটি।',
    starterCode: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="TRICK A4IF CYBER TEAM প্রফেশনাল HTML5 ওয়েব পেজ" />
  <meta property="og:title" content="HTML5 Pro Portfolio" />
  <title>SEO ও ARIA অ্যাক্সেসিবিলিটি</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px;">
  <main role="main">
    <h1>SEO এবং Accessibility (ARIA)</h1>
    <button aria-label="সেটিংস মেনু খুলুন" style="padding:10px 16px;border-radius:8px;background:#0f172a;color:#fff;border:0;">
      ⚙ সেটিংস
    </button>
  </main>
</body>
</html>`,
  },
];

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
