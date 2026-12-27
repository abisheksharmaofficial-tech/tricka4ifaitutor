interface R2ObjectLike {
  body: ReadableStream;
  httpMetadata?: { contentType?: string };
  size: number;
}

interface R2BucketLike {
  put: (
    key: string,
    value: ArrayBuffer | ReadableStream,
    options?: { httpMetadata?: { contentType?: string } }
  ) => Promise<unknown>;
  get: (key: string) => Promise<R2ObjectLike | null>;
  delete: (key: string) => Promise<void>;
}

export interface Env {
  ASSETS: { fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> };
  MODEL_BUCKET?: R2BucketLike;
  API_BACKEND_URL?: string;
  FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  INTERNAL_SYNC_SECRET?: string;
}

const MAX_R2_MODEL_BYTES = 50 * 1024 * 1024;
const ALLOWED_MODEL_CORS_ORIGINS = [
  'https://tricka4ifaitutor.vercel.app',
  'https://tricka4ifaitutor.abishek-sharma-official.workers.dev',
];

function getModelCorsOrigin(request: Request): string {
  const origin = String(request.headers.get('origin') || '').trim();
  if (!origin) return '*';
  try {
    const u = new URL(origin);
    if (
      ALLOWED_MODEL_CORS_ORIGINS.includes(u.origin) ||
      u.hostname.endsWith('.vercel.app') ||
      u.hostname.endsWith('.workers.dev') ||
      u.hostname === 'localhost'
    ) {
      return u.origin;
    }
  } catch {
    // Ignore invalid origin
  }
  return 'https://tricka4ifaitutor.vercel.app';
}

function attachModelCors(headers: Headers, request: Request): void {
  headers.set('Access-Control-Allow-Origin', getModelCorsOrigin(request));
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  headers.set(
    'Access-Control-Allow-Headers',
    'Content-Type, X-Firebase-Id-Token, X-Model-Filename, X-Model-Locked, Authorization'
  );
  headers.set('Vary', 'Origin');
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = atob(padded);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdTokenAtEdge(
  request: Request,
  env: Env
): Promise<{ ok: true; email: string; uid: string } | { ok: false; detail: string }> {
  const raw = String(request.headers.get('x-firebase-id-token') || '').trim();
  if (!raw || raw.length < 20 || raw.length > 8192) {
    return { ok: false, detail: 'Firebase ID token পাওয়া যায়নি। পুনরায় অ্যাডমিন লগইন করুন।' };
  }
  const projectId = String(env.VITE_FIREBASE_PROJECT_ID || 'tricka4ifaitutor').trim();
  const payload = decodeJwtPayload(raw);
  if (!payload) {
    return { ok: false, detail: 'অবৈধ Firebase ID token ফরম্যাট।' };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 60) {
    return { ok: false, detail: 'Firebase সেশনের মেয়াদ শেষ হয়েছে। পুনরায় লগইন করুন।' };
  }
  if (payload.aud !== projectId || payload.iss !== `https://securetoken.google.com/${projectId}`) {
    return { ok: false, detail: 'Firebase project mismatch।' };
  }
  if (!payload.email_verified || typeof payload.email !== 'string' || typeof payload.sub !== 'string') {
    return { ok: false, detail: 'যাচাইকৃত Firebase অ্যাডমিন ইমেইল পাওয়া যায়নি।' };
  }
  // Confirm live token validity directly with Firebase Auth REST API (also verifies signature!)
  const verifyRes = await fetch(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(String(env.VITE_FIREBASE_DATABASE_ID || '(default)').trim())}/documents/app_config/admin_owner`,
    { headers: { Authorization: `Bearer ${raw}` } }
  );
  if (verifyRes.status === 401 || verifyRes.status === 403) {
    return { ok: false, detail: 'অনুমোদিত Firebase অ্যাডমিন টোকেন নয়।' };
  }
  return { ok: true, email: payload.email.toLowerCase(), uid: payload.sub };
}

function sanitizeR2ModelKey(rawName: string): string {
  const base = safeMultiDecode(rawName || 'model.glb')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .slice(0, 80);
  const ext = base.toLowerCase().endsWith('.gltf') ? '.gltf' : '.glb';
  const stem = base.replace(/\.(glb|gltf)$/i, '') || 'model';
  return `${Date.now()}_${stem}${ext}`;
}

async function handleR2ModelRoute(
  request: Request,
  incomingUrl: URL,
  env: Env
): Promise<Response> {
  const corsHeaders = new Headers();
  attachSecurityHeaders(corsHeaders, true);
  attachModelCors(corsHeaders, request);

  if (request.method.toUpperCase() === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (!env.MODEL_BUCKET) {
    corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'R2_BUCKET_NOT_BOUND',
        detail:
          'Cloudflare Worker-এ R2 Bucket (MODEL_BUCKET) যুক্ত করা নেই। Cloudflare Dashboard -> R2 -> "tricka4if-models" বাকেট তৈরি করে Worker-এর Settings -> Bindings-এ MODEL_BUCKET নামে যুক্ত করুন।',
      }),
      { status: 503, headers: corsHeaders }
    );
  }

  // GET /api/model/r2-meta — public metadata read for Admin & Student classrooms
  if (incomingUrl.pathname === '/api/model/r2-meta' && request.method.toUpperCase() === 'GET') {
    corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
    corsHeaders.set('Cache-Control', 'no-store');
    const metaObj = await env.MODEL_BUCKET.get('_global_model_meta.json');
    if (!metaObj) {
      return new Response(
        JSON.stringify({
          meta: {
            hasModel: false,
            filename: '',
            storedFile: '',
            mimeType: 'model/gltf-binary',
            sizeBytes: 0,
            locked: false,
            version: 0,
            updatedAt: '',
            url: null,
          },
        }),
        { status: 200, headers: corsHeaders }
      );
    }
    const text = await new Response(metaObj.body).text();
    let parsed: Record<string, unknown> = { hasModel: false, url: null, version: 0 };
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // keep default
    }
    return new Response(JSON.stringify({ meta: parsed }), { status: 200, headers: corsHeaders });
  }

  // PATCH /api/model/r2-meta — admin-only toggle lock persisted in R2
  if (incomingUrl.pathname === '/api/model/r2-meta' && request.method.toUpperCase() === 'PATCH') {
    const auth = await verifyFirebaseIdTokenAtEdge(request, env);
    if (!auth.ok) {
      corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ detail: auth.detail }), { status: 401, headers: corsHeaders });
    }
    const body = (await request.json().catch(() => ({}))) as { locked?: boolean };
    const existingObj = await env.MODEL_BUCKET.get('_global_model_meta.json');
    if (!existingObj) {
      corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ detail: 'কোনো গ্লোবাল 3D মডেল পাওয়া যায়নি।' }), { status: 404, headers: corsHeaders });
    }
    const current = JSON.parse(await new Response(existingObj.body).text()) as Record<string, unknown>;
    const updated = {
      ...current,
      locked: Boolean(body.locked),
      version: Date.now(),
      updatedAt: new Date().toISOString(),
    };
    const metaBytes = new TextEncoder().encode(JSON.stringify(updated)).buffer;
    await env.MODEL_BUCKET.put('_global_model_meta.json', metaBytes, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
    corsHeaders.set('Cache-Control', 'no-store');
    return new Response(JSON.stringify({ ok: true, meta: updated }), { status: 200, headers: corsHeaders });
  }

  // DELETE /api/model/r2-meta — admin-only delete model + reset metadata in R2
  if (incomingUrl.pathname === '/api/model/r2-meta' && request.method.toUpperCase() === 'DELETE') {
    const auth = await verifyFirebaseIdTokenAtEdge(request, env);
    if (!auth.ok) {
      corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ detail: auth.detail }), { status: 401, headers: corsHeaders });
    }
    const existingObj = await env.MODEL_BUCKET.get('_global_model_meta.json');
    if (existingObj) {
      try {
        const current = JSON.parse(await new Response(existingObj.body).text()) as { storedFile?: string };
        if (current?.storedFile && !current.storedFile.includes('..') && !current.storedFile.includes('/')) {
          await env.MODEL_BUCKET.delete(current.storedFile);
        }
      } catch {
        // ignore parse error
      }
    }
    const resetMeta = {
      hasModel: false,
      filename: '',
      storedFile: '',
      mimeType: 'model/gltf-binary',
      sizeBytes: 0,
      locked: false,
      version: Date.now(),
      updatedAt: new Date().toISOString(),
      url: null,
    };
    const metaBytes = new TextEncoder().encode(JSON.stringify(resetMeta)).buffer;
    await env.MODEL_BUCKET.put('_global_model_meta.json', metaBytes, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
    corsHeaders.set('Cache-Control', 'no-store');
    return new Response(JSON.stringify({ ok: true, meta: resetMeta }), { status: 200, headers: corsHeaders });
  }

  // GET /api/model/r2/:key — public edge streaming (cached aggressively)
  if (incomingUrl.pathname.startsWith('/api/model/r2/') && request.method.toUpperCase() === 'GET') {
    const key = incomingUrl.pathname.slice('/api/model/r2/'.length);
    if (!key || key.startsWith('_') || key.includes('..') || key.includes('/') || key.includes('\\')) {
      corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ detail: 'Invalid model key' }), {
        status: 400,
        headers: corsHeaders,
      });
    }
    const obj = await env.MODEL_BUCKET.get(key);
    if (!obj) {
      corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ detail: '3D model not found in R2' }), {
        status: 404,
        headers: corsHeaders,
      });
    }
    corsHeaders.set('Content-Type', obj.httpMetadata?.contentType || 'model/gltf-binary');
    corsHeaders.set('Cache-Control', 'public, max-age=31536000, immutable');
    corsHeaders.set('Content-Length', String(obj.size));
    return new Response(obj.body, { status: 200, headers: corsHeaders });
  }

  // DELETE /api/model/r2/:key — admin-only delete
  if (incomingUrl.pathname.startsWith('/api/model/r2/') && request.method.toUpperCase() === 'DELETE') {
    const auth = await verifyFirebaseIdTokenAtEdge(request, env);
    if (!auth.ok) {
      corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ detail: auth.detail }), { status: 401, headers: corsHeaders });
    }
    const key = incomingUrl.pathname.slice('/api/model/r2/'.length);
    if (key && !key.includes('..') && !key.includes('/')) {
      await env.MODEL_BUCKET.delete(key);
    }
    corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
  }

  // POST /api/model/upload-r2 — direct browser -> Cloudflare R2 upload (bypasses Vercel 4.5 MB limit!)
  if (incomingUrl.pathname === '/api/model/upload-r2' && request.method.toUpperCase() === 'POST') {
    const auth = await verifyFirebaseIdTokenAtEdge(request, env);
    if (!auth.ok) {
      corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ detail: auth.detail }), { status: 401, headers: corsHeaders });
    }

    const buf = await request.arrayBuffer();
    if (buf.byteLength < 16 || buf.byteLength > MAX_R2_MODEL_BYTES) {
      corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(
        JSON.stringify({ detail: '3D মডেল ফাইল খালি বা 50 MB-এর বেশি হতে পারবে না।' }),
        { status: 400, headers: corsHeaders }
      );
    }

    const dv = new DataView(buf);
    const isGlb = buf.byteLength >= 12 && dv.getUint32(0, true) === 0x46546c67;
    let isGltf = false;
    if (!isGlb) {
      try {
        const parsed = JSON.parse(new TextDecoder().decode(buf)) as { asset?: unknown };
        isGltf = Boolean(parsed && typeof parsed === 'object' && parsed.asset && typeof parsed.asset === 'object');
      } catch {
        isGltf = false;
      }
    }
    if (!isGlb && !isGltf) {
      corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(
        JSON.stringify({ detail: 'অবৈধ 3D ফাইল! শুধুমাত্র বৈধ .glb বা .gltf ফাইল আপলোড করুন।' }),
        { status: 400, headers: corsHeaders }
      );
    }

    const rawName = String(request.headers.get('x-model-filename') || (isGlb ? 'model.glb' : 'model.gltf'));
    const locked = String(request.headers.get('x-model-locked') || 'true').toLowerCase() === 'true';
    const key = sanitizeR2ModelKey(rawName);
    const mimeType = isGlb ? 'model/gltf-binary' : 'model/gltf+json';

    await env.MODEL_BUCKET.put(key, buf, { httpMetadata: { contentType: mimeType } });

    const modelUrl = `${incomingUrl.origin}/api/model/r2/${key}`;
    const metaObj = {
      hasModel: true,
      filename: safeMultiDecode(rawName).slice(0, 120),
      storedFile: key,
      mimeType,
      sizeBytes: buf.byteLength,
      locked,
      version: Date.now(),
      updatedAt: new Date().toISOString(),
      url: modelUrl,
    };
    const metaBytes = new TextEncoder().encode(JSON.stringify(metaObj)).buffer;
    await env.MODEL_BUCKET.put('_global_model_meta.json', metaBytes, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });

    corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
    corsHeaders.set('Cache-Control', 'no-store');
    return new Response(
      JSON.stringify({ ok: true, meta: metaObj }),
      { status: 200, headers: corsHeaders }
    );
  }

  corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify({ detail: 'Method not allowed' }), {
    status: 405,
    headers: corsHeaders,
  });
}

const DEFAULT_BACKEND_ORIGIN = 'https://tricka4ifaitutor.vercel.app';
const DEFAULT_FIREBASE_AUTH_ORIGIN = 'https://tricka4ifaitutor.firebaseapp.com';

const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'POST', 'PUT', 'PATCH', 'DELETE']);

const EDGE_SCANNER_UA_RE =
  /(?:\bsqlmap\b|\bnikto\b|\bacunetix\b|\bnuclei\b|\bhavij\b|\bcommix\b|\bburpsuite\b|\bnessus\b|\bmetasploit\b|\bhydra\b|\bdirbuster\b|\bgobuster\b|\bwpscan\b|\bmasscan\b|\bzgrab\b|\bnetsparker\b)/i;

const EDGE_SQLI_RE =
  /(?:\bunion\s+(?:all\s+)?select\b|\bselect\s+.{1,60}\s+from\b|\binsert\s+into\b|\bupdate\s+\w+\s+set\b|\bdelete\s+from\b|\b(?:drop|alter|truncate)\s+(?:table|database|schema|view)\b|\b(?:xp_cmdshell|sp_executesql|into\s+outfile|into\s+dumpfile|information_schema|load_file|extractvalue|updatexml)\b|\b(?:sleep|benchmark|pg_sleep)\s*\(|\bwaitfor\s+delay\b|;\s*(?:select|insert|update|delete|drop|alter|create|exec|execute)\b|'\s*(?:or|and)\s+['"\d\w]+\s*=\s*['"\d\w]+|\b(?:or|and)\s+1\s*=\s*1\b|\b(?:or|and)\s+'[^']*'\s*=\s*'[^']*'|['"]\s*--\s|\/\*[\s\S]*?\*\/)/i;

const EDGE_XSS_RE =
  /(?:<\s*\/?\s*(?:script|iframe|object|embed|applet|base|meta|link|form)\b|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|data\s*:\s*application\/javascript|\bon(?:error|load|click|mouseover|mouseout|focus|blur|toggle|submit|change|input)\s*=|\bsrcdoc\s*=|\bdocument\s*\.\s*(?:cookie|write|location)\b|\\u003c\s*script|&#x0*3c;)/i;

const EDGE_NOSQL_RE =
  /(?:__proto__|constructor\s*\[|prototype\.|\$(?:ne|gt|gte|lt|lte|in|nin|where|regex|expr|function|accumulator|or|and|nor|not)\b)/i;

const AUTH_RATE_WINDOW_MS = 60_000;
const AUTH_RATE_LIMIT = 30;
const edgeAuthRateMap = new Map<string, number[]>();

function safeMultiDecode(raw: string, maxPasses = 3): string {
  let current = String(raw || '');
  for (let i = 0; i < maxPasses; i += 1) {
    try {
      const next = decodeURIComponent(current);
      if (next === current) break;
      current = next;
    } catch {
      break;
    }
  }
  return current;
}

function validateBackendBase(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(isLocal && parsed.protocol === 'http:')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function validateSafeApiPath(pathname: string): boolean {
  if (!pathname.startsWith('/api/') && pathname !== '/model.glb') return false;
  const decoded = safeMultiDecode(pathname).toLowerCase();
  if (
    pathname.includes('..') ||
    pathname.includes('\\') ||
    pathname.includes('\0') ||
    decoded.includes('..') ||
    decoded.includes('\\') ||
    decoded.includes('\0')
  ) {
    return false;
  }
  return true;
}

function attachSecurityHeaders(headers: Headers, isApi: boolean): void {
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Permitted-Cross-Domain-Policies', 'none');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (isApi) {
    headers.set('Cache-Control', 'no-store');
  }
}

function jsonReject(detail: string, code: string, status: number): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
  });
  attachSecurityHeaders(headers, true);
  return new Response(
    JSON.stringify({ authenticated: false, user: null, detail, code }),
    { status, headers }
  );
}

function checkEdgeAuthRateLimit(request: Request, pathname: string): Response | null {
  if (!pathname.startsWith('/api/auth/')) return null;
  const ip =
    String(request.headers.get('cf-connecting-ip') || '').trim() ||
    String(request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown';
  const now = Date.now();
  if (edgeAuthRateMap.size > 2000) {
    for (const [k, stamps] of edgeAuthRateMap.entries()) {
      const fresh = stamps.filter((ts) => now - ts < AUTH_RATE_WINDOW_MS);
      if (fresh.length === 0) edgeAuthRateMap.delete(k);
      else edgeAuthRateMap.set(k, fresh);
    }
  }
  const stamps = (edgeAuthRateMap.get(ip) || []).filter((ts) => now - ts < AUTH_RATE_WINDOW_MS);
  if (stamps.length >= AUTH_RATE_LIMIT) {
    return jsonReject(
      'অতিরিক্ত লগইন প্রচেষ্টা শনাক্ত হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
      'RATE_LIMITED',
      429
    );
  }
  stamps.push(now);
  edgeAuthRateMap.set(ip, stamps);
  return null;
}

function inspectJsonStructure(node: unknown, depth = 0): string | null {
  if (depth > 12) return 'NESTING_DEPTH_EXCEEDED';
  if (typeof node === 'string') {
    if (node.includes('\0')) return 'NULL_BYTE_DETECTED';
    return null;
  }
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    if (node.length > 300) return 'ARRAY_LIMIT_EXCEEDED';
    for (let i = 0; i < node.length; i += 1) {
      const err = inspectJsonStructure(node[i], depth + 1);
      if (err) return err;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length > 120) return 'OBJECT_KEY_LIMIT_EXCEEDED';
  for (const key of keys) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return 'PROTOTYPE_POLLUTION_BLOCKED';
    }
    if (key.startsWith('$') || key.includes('\0')) {
      return key.startsWith('$') ? 'NOSQL_OPERATOR_BLOCKED' : 'NULL_BYTE_DETECTED';
    }
    const err = inspectJsonStructure(obj[key], depth + 1);
    if (err) return err;
  }
  return null;
}

function checkEdgeInputShield(request: Request, incomingUrl: URL): Response | null {
  const method = request.method.toUpperCase();
  if (!ALLOWED_METHODS.has(method)) {
    return jsonReject('এই HTTP মেথড অনুমোদিত নয়।', 'METHOD_NOT_ALLOWED', 405);
  }

  const ua = String(request.headers.get('user-agent') || '').slice(0, 400);
  if (EDGE_SCANNER_UA_RE.test(ua)) {
    return jsonReject(
      'অটোমেটেড স্ক্যানার বা অননুমোদিত টুল অনুরোধ বাতিল করা হয়েছে।',
      'SCANNER_BLOCKED',
      403
    );
  }

  const decodedTarget = safeMultiDecode(`${incomingUrl.pathname}${incomingUrl.search}`);
  if (
    decodedTarget.includes('\0') ||
    EDGE_SQLI_RE.test(decodedTarget) ||
    EDGE_XSS_RE.test(decodedTarget) ||
    EDGE_NOSQL_RE.test(decodedTarget)
  ) {
    return jsonReject(
      'অবৈধ SQL/XSS/NoSQL বা ইনজেকশন প্যাটার্ন শনাক্ত হয়েছে এবং অনুরোধ বাতিল করা হয়েছে।',
      'UNSAFE_INPUT_BLOCKED',
      400
    );
  }
  return null;
}

function checkEdgeCsrf(request: Request, incomingUrl: URL): Response | null {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return null;
  }

  const authHeader = String(request.headers.get('authorization') || '');
  const firebaseTokenHeader = String(request.headers.get('x-firebase-id-token') || '');
  if (/^Bearer\s+\S+/i.test(authHeader) || firebaseTokenHeader.trim().length > 20) {
    return null;
  }

  const validateSourceOrigin = (rawVal: string | null): boolean | null => {
    if (!rawVal) return null;
    try {
      const parsed = new URL(rawVal);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      return parsed.origin.toLowerCase() === incomingUrl.origin.toLowerCase();
    } catch {
      return false;
    }
  };

  if (validateSourceOrigin(request.headers.get('origin')) === false) {
    return jsonReject(
      'অনুমোদিত নয়: Cross-origin CSRF অনুরোধ বাতিল করা হয়েছে।',
      'CSRF_ORIGIN_MISMATCH',
      403
    );
  }

  if (validateSourceOrigin(request.headers.get('referer')) === false) {
    return jsonReject(
      'অনুমোদিত নয়: Cross-origin CSRF অনুরোধ বাতিল করা হয়েছে।',
      'CSRF_ORIGIN_MISMATCH',
      403
    );
  }

  return null;
}

async function proxyToBackend(
  request: Request,
  incomingUrl: URL,
  backendUrl: URL
): Promise<Response> {
  const shieldReject = checkEdgeInputShield(request, incomingUrl);
  if (shieldReject) return shieldReject;

  const rateReject = checkEdgeAuthRateLimit(request, incomingUrl.pathname);
  if (rateReject) return rateReject;

  if (!validateSafeApiPath(incomingUrl.pathname)) {
    return jsonReject('অবৈধ API পাথ অনুরোধ বাতিল করা হয়েছে।', 'BAD_PATH', 400);
  }

  const csrfReject = checkEdgeCsrf(request, incomingUrl);
  if (csrfReject) return csrfReject;

  const targetUrl = `${backendUrl.origin}${incomingUrl.pathname}${incomingUrl.search}`;
  const headers = new Headers(request.headers);

  for (const dangerous of [
    'x-middleware-subrequest',
    'proxy-authorization',
    'x-invoke-path',
    'x-invoke-query',
    'x-forwarded-server',
    'x-original-url',
    'x-rewrite-url',
  ]) {
    headers.delete(dangerous);
  }

  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp && !headers.has('x-forwarded-for')) {
    headers.set('x-forwarded-for', cfIp);
  }
  headers.set('x-forwarded-host', incomingUrl.host);
  headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));
  headers.set('host', backendUrl.host);

  if (request.headers.has('origin')) {
    headers.set('origin', backendUrl.origin);
  }

  const rawReferer = request.headers.get('referer');
  if (rawReferer) {
    try {
      const refUrl = new URL(rawReferer);
      if (refUrl.origin.toLowerCase() === incomingUrl.origin.toLowerCase()) {
        headers.set('referer', `${backendUrl.origin}${refUrl.pathname}${refUrl.search}`);
      } else {
        headers.delete('referer');
      }
    } catch {
      headers.delete('referer');
    }
  }

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  const maxBodyBytes =
    incomingUrl.pathname === '/api/admin/global-model' ? 52 * 1024 * 1024 : 2 * 1024 * 1024;
  const declaredLen = Number(request.headers.get('content-length') || 0);
  if (hasBody && Number.isFinite(declaredLen) && declaredLen > maxBodyBytes) {
    return jsonReject('অনুরোধের ডেটা অনুমোদিত সীমার চেয়ে বড়।', 'PAYLOAD_TOO_LARGE', 413);
  }

  try {
    const bodyBuffer = hasBody ? await request.arrayBuffer() : undefined;
    if (bodyBuffer && bodyBuffer.byteLength > maxBodyBytes) {
      return jsonReject('অনুরোধের ডেটা অনুমোদিত সীমার চেয়ে বড়।', 'PAYLOAD_TOO_LARGE', 413);
    }

    // Structural prototype-pollution & NoSQL-operator check for JSON bodies <= 256 KB
    const reqContentType = String(request.headers.get('content-type') || '').toLowerCase();
    if (
      bodyBuffer &&
      bodyBuffer.byteLength > 0 &&
      bodyBuffer.byteLength <= 256 * 1024 &&
      reqContentType.includes('application/json')
    ) {
      try {
        const textBody = new TextDecoder().decode(bodyBuffer);
        const parsed = JSON.parse(textBody) as unknown;
        const structErr = inspectJsonStructure(parsed);
        if (structErr) {
          return jsonReject(
            'অবৈধ বা অনিরাপদ JSON ইনপুট গঠন শনাক্ত হয়েছে এবং অনুরোধ বাতিল করা হয়েছে।',
            structErr,
            400
          );
        }
      } catch {
        return jsonReject('অবৈধ JSON ডেটা পাঠানো হয়েছে।', 'INVALID_JSON', 400);
      }
    }

    const upstreamRes = await fetch(targetUrl, {
      method,
      headers,
      body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
      redirect: 'manual',
    });

    const respHeaders = new Headers(upstreamRes.headers);
    const getSetCookieFn = (
      upstreamRes.headers as unknown as { getSetCookie?: () => string[] }
    ).getSetCookie;
    const rawSetCookies =
      typeof getSetCookieFn === 'function'
        ? getSetCookieFn.call(upstreamRes.headers)
        : upstreamRes.headers.get('set-cookie')
          ? [upstreamRes.headers.get('set-cookie') as string]
          : [];

    if (rawSetCookies.length > 0) {
      respHeaders.delete('set-cookie');
      for (const cookieStr of rawSetCookies) {
        respHeaders.append('Set-Cookie', cookieStr.replace(/;\s*Domain=[^;]*/gi, ''));
      }
    }

    attachSecurityHeaders(respHeaders, true);

    const upstreamContentType = String(
      upstreamRes.headers.get('content-type') || ''
    ).toLowerCase();
    const isJson = upstreamContentType.includes('application/json');
    if (upstreamRes.status >= 400 && !isJson && incomingUrl.pathname.startsWith('/api/')) {
      respHeaders.delete('content-length');
      respHeaders.delete('content-encoding');
      respHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(
        JSON.stringify({
          authenticated: false,
          user: null,
          detail: `ব্যাকএন্ড সার্ভার (HTTP ${upstreamRes.status}) সঠিক JSON সাড়া দেয়নি।`,
          code: 'UPSTREAM_NON_JSON_ERROR',
          upstreamStatus: upstreamRes.status,
        }),
        {
          status: upstreamRes.status >= 500 ? 502 : upstreamRes.status,
          headers: respHeaders,
        }
      );
    }

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: respHeaders,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Upstream backend connection failed';
    return jsonReject(`Cloudflare Proxy Error: ${detail}`, 'UPSTREAM_PROXY_FAILED', 502);
  }
}

async function proxyFirebaseAuth(
  request: Request,
  incomingUrl: URL,
  env: Env
): Promise<Response> {
  const authHost = String(env.FIREBASE_AUTH_DOMAIN || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const firebaseOrigin = authHost ? `https://${authHost}` : DEFAULT_FIREBASE_AUTH_ORIGIN;
  const targetUrl = `${firebaseOrigin}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers(request.headers);
  headers.set('host', new URL(firebaseOrigin).host);

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  const upstreamRes = await fetch(targetUrl, {
    method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: 'manual',
  });

  const respHeaders = new Headers(upstreamRes.headers);
  attachSecurityHeaders(respHeaders, false);
  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: respHeaders,
  });
}



function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function handleInternalAuthStoreSync(request: Request, env: Env): Promise<Response> {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  attachSecurityHeaders(headers, true);

  if (!env.MODEL_BUCKET) {
    return new Response(JSON.stringify({ ok: false, detail: 'R2 bucket not bound' }), {
      status: 503,
      headers,
    });
  }

  const configuredSecret = String(env.INTERNAL_SYNC_SECRET || '').trim();
  const providedSecret = String(request.headers.get('x-auth-sync-key') || '').trim();
  if (!configuredSecret || !providedSecret || !timingSafeEqualStr(providedSecret, configuredSecret)) {
    return new Response(JSON.stringify({ ok: false, detail: 'Unauthorized internal sync' }), {
      status: 401,
      headers,
    });
  }

  const reqUrl = new URL(request.url);
  const scope = String(reqUrl.searchParams.get('scope') || '').trim();
  const studentId = String(reqUrl.searchParams.get('studentId') || '').trim();
  const isStudentProviders = scope === 'student_providers';
  if (isStudentProviders && !/^[a-zA-Z0-9_-]{3,80}$/.test(studentId)) {
    return new Response(JSON.stringify({ ok: false, detail: 'Invalid studentId' }), {
      status: 400,
      headers,
    });
  }
  const objectKey = isStudentProviders ? `_student_providers_${studentId}.json` : '_auth_store_full.json';

  const method = request.method.toUpperCase();
  if (method === 'GET') {
    const obj = await env.MODEL_BUCKET.get(objectKey);
    if (!obj) {
      const emptyPayload = isStudentProviders
        ? { ok: true, providers: [] }
        : { ok: true, store: { admin: null, admins: [], users: [] } };
      return new Response(JSON.stringify(emptyPayload), { status: 200, headers });
    }
    const text = await new Response(obj.body).text();
    return new Response(text, { status: 200, headers });
  }

  if (method === 'PUT') {
    const rawText = await request.text();
    if (!rawText || rawText.length > 2 * 1024 * 1024) {
      return new Response(JSON.stringify({ ok: false, detail: 'Invalid payload size' }), {
        status: 400,
        headers,
      });
    }
    try {
      const parsed = JSON.parse(rawText) as { users?: unknown; providers?: unknown };
      if (isStudentProviders) {
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.providers)) {
          return new Response(JSON.stringify({ ok: false, detail: 'Invalid providers JSON' }), {
            status: 400,
            headers,
          });
        }
      } else if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users)) {
        return new Response(JSON.stringify({ ok: false, detail: 'Invalid auth store JSON' }), {
          status: 400,
          headers,
        });
      }
    } catch {
      return new Response(JSON.stringify({ ok: false, detail: 'Malformed JSON' }), {
        status: 400,
        headers,
      });
    }
    await env.MODEL_BUCKET.put(objectKey, new TextEncoder().encode(rawText).buffer, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }

  return new Response(JSON.stringify({ ok: false, detail: 'Method not allowed' }), {
    status: 405,
    headers,
  });
}

async function handleStudentsR2Sync(
  request: Request,
  env: Env
): Promise<Response> {
  const corsHeaders = new Headers();
  attachSecurityHeaders(corsHeaders, true);
  attachModelCors(corsHeaders, request);
  corsHeaders.set('Cache-Control', 'no-store');

  if (request.method.toUpperCase() === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (!env.MODEL_BUCKET) {
    corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify({ ok: false, users: [], detail: 'R2 bucket not bound' }), {
      status: 503,
      headers: corsHeaders,
    });
  }

  // Strict admin-only Firebase ID token verification (zero public access!)
  const auth = await verifyFirebaseIdTokenAtEdge(request, env);
  if (!auth.ok) {
    corsHeaders.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify({ ok: false, users: [], detail: auth.detail }), {
      status: 401,
      headers: corsHeaders,
    });
  }

  const readList = async (): Promise<Array<Record<string, unknown>>> => {
    const obj = await env.MODEL_BUCKET!.get('_students_directory.json');
    if (!obj) return [];
    try {
      const txt = await new Response(obj.body).text();
      const parsed = JSON.parse(txt) as { users?: Array<Record<string, unknown>> };
      return Array.isArray(parsed.users) ? parsed.users : [];
    } catch {
      return [];
    }
  };

  const writeList = async (users: Array<Record<string, unknown>>): Promise<void> => {
    const payload = JSON.stringify({ users, updatedAt: new Date().toISOString() });
    await env.MODEL_BUCKET!.put('_students_directory.json', new TextEncoder().encode(payload).buffer, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
  };

  const method = request.method.toUpperCase();
  corsHeaders.set('Content-Type', 'application/json; charset=utf-8');

  if (method === 'GET') {
    const users = await readList();
    return new Response(JSON.stringify({ ok: true, users }), { status: 200, headers: corsHeaders });
  }

  if (method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { user?: Record<string, unknown> };
    const u = body.user;
    if (!u || typeof u.id !== 'string' || typeof u.email !== 'string') {
      return new Response(JSON.stringify({ ok: false, detail: 'Invalid student record' }), {
        status: 400,
        headers: corsHeaders,
      });
    }
    // Strip any password/secret fields defensively before persisting
    const safeUser: Record<string, unknown> = {
      id: String(u.id).slice(0, 128),
      email: String(u.email).trim().toLowerCase().slice(0, 120),
      name: String(u.name || '').slice(0, 120),
      role: u.role === 'admin' ? 'admin' : 'user',
      subscriptionStatus: u.subscriptionStatus === 'paused' ? 'paused' : 'active',
      effectiveSubscriptionStatus:
        u.effectiveSubscriptionStatus === 'paused'
          ? 'paused'
          : u.effectiveSubscriptionStatus === 'expired'
            ? 'expired'
            : 'active',
      subscriptionExpiresAt: u.subscriptionExpiresAt ? String(u.subscriptionExpiresAt) : null,
      isLifetime: Boolean(u.isLifetime),
      maxDevices: Math.min(20, Math.max(1, Number(u.maxDevices) || 1)),
      activeDevicesCount: Math.min(20, Math.max(0, Number(u.activeDevicesCount) || 0)),
      totalXp: Math.max(0, Number(u.totalXp) || 0),
      createdAt: String(u.createdAt || new Date().toISOString()),
      lastLoginAt: u.lastLoginAt ? String(u.lastLoginAt) : null,
    };
    const existing = await readList();
    const next = [safeUser, ...existing.filter((x) => String(x.id) !== safeUser.id)];
    await writeList(next);
    return new Response(JSON.stringify({ ok: true, users: next }), { status: 200, headers: corsHeaders });
  }

  if (method === 'DELETE') {
    const body = (await request.json().catch(() => ({}))) as { id?: string };
    const targetId = String(body.id || '').trim();
    if (!targetId) {
      return new Response(JSON.stringify({ ok: false, detail: 'Missing user id' }), {
        status: 400,
        headers: corsHeaders,
      });
    }
    const existing = await readList();
    const next = existing.filter((x) => String(x.id) !== targetId);
    await writeList(next);
    return new Response(JSON.stringify({ ok: true, users: next }), { status: 200, headers: corsHeaders });
  }

  return new Response(JSON.stringify({ ok: false, detail: 'Method not allowed' }), {
    status: 405,
    headers: corsHeaders,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const incomingUrl = new URL(request.url);

    // 0. Direct Cloudflare R2 3D model storage routes (bypasses Vercel 4.5 MB limit!)
    // 00. Internal server-to-server R2 AuthStore sync (strictly requires INTERNAL_SYNC_SECRET)
    if (incomingUrl.pathname === '/api/auth-store/r2-sync') {
      return handleInternalAuthStoreSync(request, env);
    }

    // 0a. Admin-only Cloudflare R2 student directory sync (zero public access!)
    if (incomingUrl.pathname === '/api/students/r2-sync') {
      return handleStudentsR2Sync(request, env);
    }

    if (
      incomingUrl.pathname === '/api/model/upload-r2' ||
      incomingUrl.pathname === '/api/model/r2-meta' ||
      incomingUrl.pathname.startsWith('/api/model/r2/')
    ) {
      return handleR2ModelRoute(request, incomingUrl, env);
    }

    // 1. Proxy API & global 3D model requests to the Node/Vercel backend
    if (incomingUrl.pathname.startsWith('/api/') || incomingUrl.pathname === '/model.glb') {
      const rawBackend = String(env.API_BACKEND_URL || DEFAULT_BACKEND_ORIGIN)
        .trim()
        .replace(/\/+$/, '');
      const backendUrl = validateBackendBase(rawBackend);
      if (!backendUrl) {
        return jsonReject(
          'Cloudflare Worker-এ সঠিক API_BACKEND_URL সেট করা নেই।',
          'BACKEND_URL_MISSING',
          503
        );
      }
      return proxyToBackend(request, incomingUrl, backendUrl);
    }

    // 2. Proxy Firebase Auth helper endpoints for same-origin redirect/popup support
    if (
      incomingUrl.pathname.startsWith('/__/auth/') ||
      incomingUrl.pathname.startsWith('/__/firebase/')
    ) {
      return proxyFirebaseAuth(request, incomingUrl, env);
    }

    // 3. Serve static SPA assets with security headers
    const assetRes = await env.ASSETS.fetch(request);
    const headers = new Headers(assetRes.headers);
    attachSecurityHeaders(headers, false);
    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};
