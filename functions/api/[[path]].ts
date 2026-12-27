interface PagesEnv {
  API_BACKEND_URL?: string;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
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

  const originOk = validateSourceOrigin(request.headers.get('origin'));
  if (originOk === false) {
    return new Response(
      JSON.stringify({
        detail: 'অনুমোদিত নয়: Cross-origin CSRF অনুরোধ বাতিল করা হয়েছে।',
        code: 'CSRF_ORIGIN_MISMATCH',
      }),
      { status: 403, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  const refererOk = validateSourceOrigin(request.headers.get('referer'));
  if (refererOk === false) {
    return new Response(
      JSON.stringify({
        detail: 'অনুমোদিত নয়: Cross-origin CSRF অনুরোধ বাতিল করা হয়েছে।',
        code: 'CSRF_ORIGIN_MISMATCH',
      }),
      { status: 403, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  const cookieHeader = String(request.headers.get('cookie') || '');
  const hasSessionCookie = /(?:^|;\s*)(?:tricka4if_session|tna_session)=/i.test(cookieHeader);
  const hasCustomHeader = Boolean(request.headers.get('x-requested-with'));
  if (hasSessionCookie && originOk !== true && refererOk !== true && !hasCustomHeader) {
    return new Response(
      JSON.stringify({
        detail: 'অনুমোদিত নয়: Origin যাচাই ছাড়া কুকি-ভিত্তিক পরিবর্তন করা যাবে না।',
        code: 'CSRF_ORIGIN_MISMATCH',
      }),
      { status: 403, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  return null;
}

function validateSafeApiPath(pathname: string): boolean {
  if (!pathname.startsWith('/api/')) return false;
  const lower = pathname.toLowerCase();
  if (
    pathname.includes('..') ||
    pathname.includes('\\') ||
    lower.includes('%2e') ||
    lower.includes('%5c') ||
    lower.includes('%00')
  ) {
    return false;
  }
  return true;
}

const EDGE_SCANNER_UA_RE =
  /(?:\bsqlmap\b|\bnikto\b|\bacunetix\b|\bnuclei\b|\bhavij\b|\bcommix\b|\bburpsuite\b|\bnessus\b|\bmetasploit\b|\bhydra\b|\bdirbuster\b|\bgobuster\b|\bwpscan\b|\bmasscan\b|\bzgrab\b|\bnetsparker\b)/i;

const EDGE_QUERY_INJECTION_RE =
  /(?:<\s*\/?\s*(?:script|iframe|object|embed)\b|javascript\s*:|\bon(?:error|load|click)\s*=|\bunion\s+(?:all\s+)?select\b|\b(?:drop|alter|truncate)\s+(?:table|database)\b|\b(?:or|and)\s+1\s*=\s*1\b|__proto__|\$(?:ne|gt|lt|where|regex)\b)/i;

function checkEdgeInputShield(request: Request, incomingUrl: URL): Response | null {
  const ua = String(request.headers.get('user-agent') || '').slice(0, 400);
  if (EDGE_SCANNER_UA_RE.test(ua)) {
    return new Response(
      JSON.stringify({
        authenticated: false,
        user: null,
        detail: 'অটোমেটেড স্ক্যানার বা অননুমোদিত টুল অনুরোধ বাতিল করা হয়েছে।',
        code: 'SCANNER_BLOCKED',
      }),
      { status: 403, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } }
    );
  }
  const rawQuery = `${incomingUrl.search} ${decodeURIComponent(incomingUrl.search || '')}`;
  if (EDGE_QUERY_INJECTION_RE.test(rawQuery)) {
    return new Response(
      JSON.stringify({
        authenticated: false,
        user: null,
        detail: 'অবৈধ SQL/XSS বা ইনজেকশন কুয়েরি শনাক্ত হয়েছে এবং অনুরোধ বাতিল করা হয়েছে।',
        code: 'UNSAFE_INPUT_BLOCKED',
      }),
      { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } }
    );
  }
  return null;
}

function attachEdgeSecurityHeaders(headers: Headers): void {
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  headers.set('X-Permitted-Cross-Domain-Policies', 'none');
  headers.set('Cache-Control', 'no-store');
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const incomingUrl = new URL(context.request.url);
  const shieldReject = checkEdgeInputShield(context.request, incomingUrl);
  if (shieldReject) {
    return shieldReject;
  }

  const backendBase = String(context.env?.API_BACKEND_URL || '').trim().replace(/\/+$/, '');
  const backendUrl = backendBase ? validateBackendBase(backendBase) : null;
  if (!backendUrl) {
    return new Response(
      JSON.stringify({
        authenticated: false,
        user: null,
        detail:
          'Cloudflare Pages-এ API_BACKEND_URL এনভায়রনমেন্ট ভ্যারিয়েবল সেট করা নেই। আপনার Vercel/Node ব্যাকএন্ড URL যোগ করুন অথবা অ্যাডমিন ইমেইল-পাসওয়ার্ড দিয়ে লগইন করুন।',
        code: 'BACKEND_URL_MISSING',
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
      }
    );
  }

  if (!validateSafeApiPath(incomingUrl.pathname)) {
    return new Response(
      JSON.stringify({
        authenticated: false,
        user: null,
        detail: 'অবৈধ API পাথ অনুরোধ বাতিল করা হয়েছে।',
        code: 'BAD_PATH',
      }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
      }
    );
  }

  const csrfReject = checkEdgeCsrf(context.request, incomingUrl);
  if (csrfReject) {
    return csrfReject;
  }

  const targetUrl = `${backendUrl.origin}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers(context.request.headers);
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
  const cfIp = context.request.headers.get('cf-connecting-ip');
  if (cfIp && !headers.has('x-forwarded-for')) {
    headers.set('x-forwarded-for', cfIp);
  }
  headers.set('x-forwarded-host', incomingUrl.host);
  headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));
  headers.set('host', backendUrl.host);
  if (context.request.headers.has('origin')) {
    headers.set('origin', backendUrl.origin);
  }
  const rawReferer = context.request.headers.get('referer');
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

  const method = context.request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  const maxBodyBytes =
    incomingUrl.pathname === '/api/admin/global-model' ? 52 * 1024 * 1024 : 2 * 1024 * 1024;
  const declaredLen = Number(context.request.headers.get('content-length') || 0);
  if (hasBody && Number.isFinite(declaredLen) && declaredLen > maxBodyBytes) {
    return new Response(
      JSON.stringify({
        detail: 'অনুরোধের ডেটা অনুমোদিত সীমার চেয়ে বড়।',
        code: 'PAYLOAD_TOO_LARGE',
      }),
      {
        status: 413,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
      }
    );
  }

  try {
    const bodyBuffer = hasBody ? await context.request.arrayBuffer() : undefined;
    if (bodyBuffer && bodyBuffer.byteLength > maxBodyBytes) {
      return new Response(
        JSON.stringify({
          detail: 'অনুরোধের ডেটা অনুমোদিত সীমার চেয়ে বড়।',
          code: 'PAYLOAD_TOO_LARGE',
        }),
        {
          status: 413,
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
        }
      );
    }
    const upstreamRes = await fetch(targetUrl, {
      method,
      headers,
      body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
      redirect: 'manual',
    });

    const respHeaders = new Headers(upstreamRes.headers);
    const rawSetCookies =
      typeof (upstreamRes.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (upstreamRes.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
        : upstreamRes.headers.get('set-cookie')
          ? [upstreamRes.headers.get('set-cookie') as string]
          : [];
    if (rawSetCookies.length > 0) {
      respHeaders.delete('set-cookie');
      for (const cookieStr of rawSetCookies) {
        respHeaders.append('Set-Cookie', cookieStr.replace(/;\s*Domain=[^;]*/gi, ''));
      }
    }
    attachEdgeSecurityHeaders(respHeaders);

    const upstreamContentType = String(upstreamRes.headers.get('content-type') || '').toLowerCase();
    const isJson = upstreamContentType.includes('application/json');
    if (upstreamRes.status >= 400 && !isJson) {
      const preview = (await upstreamRes.text().catch(() => '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
      respHeaders.delete('content-length');
      respHeaders.delete('content-encoding');
      respHeaders.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(
        JSON.stringify({
          authenticated: false,
          user: null,
          detail: `ব্যাকএন্ড সার্ভার (HTTP ${upstreamRes.status}) সঠিক JSON সাড়া দেয়নি। API_BACKEND_URL (${backendUrl.origin}) চালু আছে কিনা যাচাই করুন।`,
          code: 'UPSTREAM_NON_JSON_ERROR',
          upstreamStatus: upstreamRes.status,
          preview,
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
    const errHeaders = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
    attachEdgeSecurityHeaders(errHeaders);
    return new Response(
      JSON.stringify({
        authenticated: false,
        user: null,
        detail: `Cloudflare Proxy Error: ${detail}`,
        code: 'UPSTREAM_PROXY_FAILED',
      }),
      {
        status: 502,
        headers: errHeaders,
      }
    );
  }
}
