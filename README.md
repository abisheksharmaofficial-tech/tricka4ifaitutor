# TRICK A4IF CYBER TEAM — 3D Live HTML5 AI Tutor

Production-ready 3D live voice HTML5 AI Tutor featuring **TRICK A4IF Trigger**, multi-viseme lip-sync, neural Bangla/multilingual TTS, native **Google Gemini + OpenAI-compatible + Anthropic** unlimited personal API key management with live verification, storytelling-while-teaching mode, hardened rate-limiting & injection shield, Firebase Admin authentication, and dual **Vercel + Cloudflare Pages** hosting.

---

## Direct Console & Platform Links (A-to-Z)

| Service | Direct Link |
| --- | --- |
| **Firebase Project Overview** | https://console.firebase.google.com/project/plexiform-motif-jl37k/overview |
| **Firebase Google Sign-In Providers** | https://console.firebase.google.com/project/plexiform-motif-jl37k/authentication/providers |
| **Firebase Authorized Domains (Required for Live Login)** | https://console.firebase.google.com/project/plexiform-motif-jl37k/authentication/settings |
| **Firestore Database Data** | https://console.firebase.google.com/project/plexiform-motif-jl37k/firestore/databases/ai-studio-afsanaprov23dliv-a19561c2-8d58-45fa-87f6-bcc2c0607a21/data |
| **Firestore Security Rules** | https://console.firebase.google.com/project/plexiform-motif-jl37k/firestore/databases/ai-studio-afsanaprov23dliv-a19561c2-8d58-45fa-87f6-bcc2c0607a21/rules |
| **Google AI Studio (Get Gemini API Key)** | https://aistudio.google.com/apikey |
| **Create New GitHub Repository** | https://github.com/new |
| **Import & Deploy on Vercel** | https://vercel.com/new |
| **Cloudflare Pages Dashboard** | https://dash.cloudflare.com/ |
| **AI Studio Dev Preview** | https://ais-dev-nxsph3cs7spde3fjgr4jqy-251742992614.asia-southeast1.run.app |
| **AI Studio Shared App** | https://ais-pre-nxsph3cs7spde3fjgr4jqy-251742992614.asia-southeast1.run.app |

---

## 1. GitHub Push Checklist (Secrets Already Protected)

`.gitignore` automatically excludes all runtime secrets and local state files before you push:
- `.env*` (except `.env.example`)
- `.session_secret`
- `api_config.json`, `auth_store.json`, `lesson_progress.json`, `leaderboard.json`
- `student_progress/`, `uploads/`, `saved_lessons/`
- `.vercel/`, `.wrangler/`, `.firebase/`, `node_modules/`, `dist/`

```bash
git init
git add .
git commit -m "Deploy TRICK A4IF 3D HTML5 AI Tutor"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

---

## 2. Firebase Setup & Authorized Domains

Firebase public Web config is bundled cleanly in `firebase-applet-config.json` and pre-filled in `.env.example` / `wrangler.toml`.

1. Open [Firebase Auth Providers](https://console.firebase.google.com/project/plexiform-motif-jl37k/authentication/providers) and ensure **Google** sign-in is enabled.
2. Open [Firebase Authorized Domains](https://console.firebase.google.com/project/plexiform-motif-jl37k/authentication/settings) and add your deployed domains:
   - Your Vercel domain (e.g. `your-app.vercel.app`)
   - Your Cloudflare Pages domain (e.g. `your-app.pages.dev`)
   - Any custom domain you attach
3. Admin sign-in is locked to `abishek.sharma.official@gmail.com` (configurable via `ALLOWED_ADMIN_EMAIL` / `VITE_ALLOWED_ADMIN_EMAIL`).
   - On the login screen, click the **TRICK A4IF** logo **5 times** to open the hidden Admin Google Sign-In dialog.

---

## 3. Deploy Option A: Vercel (Full-Stack Frontend + Express API)

`vercel.json` and `api/index.ts` are pre-configured for zero-config full-stack hosting.

1. Import your GitHub repository at [vercel.com/new](https://vercel.com/new).
2. Keep defaults (`Build Command: npm run build`, `Output Directory: dist`).
3. Add Environment Variables in **Vercel Project Settings -> Environment Variables** (all non-secret defaults are also available via the one-click copy button inside **Admin Control -> Cloudflare ও Vercel হোস্টিং**):
   - `SESSION_SECRET`: Generate 64 hex chars via `openssl rand -hex 32`
   - `ALLOWED_ADMIN_EMAIL`: `abishek.sharma.official@gmail.com`
   - `VITE_ALLOWED_ADMIN_EMAIL`: `abishek.sharma.official@gmail.com`
   - `FIREBASE_PROJECT_ID`: `plexiform-motif-jl37k`
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_DATABASE_ID` (from `.env.example`)
   - `ALLOWED_ORIGINS`: Comma-separated extra origins if you also host a Cloudflare Pages frontend (e.g. `https://your-app.pages.dev`)
   - `APP_URL`: Your production URL (e.g. `https://your-app.vercel.app`)
4. Deploy and verify `https://your-app.vercel.app/api/health` returns `{ "ok": true }`.

---

## 4. Deploy Option B: Cloudflare Pages + Vercel Backend Proxy

`wrangler.toml`, `/functions/api/[[path]].ts`, and `/functions/model.glb.ts` are pre-configured.

1. Connect your GitHub repository in [Cloudflare Dashboard](https://dash.cloudflare.com/) -> **Workers & Pages -> Create -> Pages**.
2. Set **Build command** = `npm run build`, **Build output directory** = `dist`.
3. Choose **one** connection mode in **Cloudflare Pages -> Settings -> Environment Variables**:
   - **Recommended (Same-Origin Edge Proxy)**:
     - Set `API_BACKEND_URL` = `https://your-app.vercel.app` (no trailing slash).
     - Cloudflare Functions proxies `/api/*` and `/model.glb` seamlessly with cookie normalization and streaming support.
   - **Direct Cross-Origin**:
     - Set `VITE_API_BASE_URL` = `https://your-app.vercel.app` (requires rebuild) AND add your `https://your-app.pages.dev` URL to Vercel's `ALLOWED_ORIGINS`.
4. Add `*.pages.dev` (or your custom domain) inside [Firebase Authorized Domains](https://console.firebase.google.com/project/plexiform-motif-jl37k/authentication/settings).

---

## 5. Multi-API Key Connect (Students & Admin)

- **Admin Panel (`AI API Settings`)**: Configures global fallback providers (**Google Gemini**, **Groq**, **OpenRouter**, **OpenAI**, **Anthropic Claude**, **DeepSeek**, or custom OpenAI-compatible endpoints) and uploads/locks the global `.GLB` / `.GLTF` 3D tutor model.
- **Student Studio (`API কানেক্ট`)**: Students can verify & add unlimited personal API keys (`Single` or `Bulk` paste of 5, 10, 20, 50, 100+ keys) with automatic duplicate rejection, live probe verification before save, priority failover, and safe masked telemetry inside Admin Control.

---

## 6. Local Development

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://127.0.0.1:3000`. Check backend health at `http://127.0.0.1:3000/api/health`.
