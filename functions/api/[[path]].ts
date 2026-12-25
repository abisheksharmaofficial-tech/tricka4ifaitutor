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
  if (/^Bearer\s+\S+/i.test(authHeader)) {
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

export async function onRequest(context: PagesContext): Promise<Response> {
  const backendBase = String(context.env?.API_BACKEND_URL || '').trim().replace(/\/+$/, '');
  const backendUrl = backendBase ? validateBackendBase(backendBase) : null;
  if (!backendUrl) {
    return new Response(
      JSON.stringify({
        detail: 'Cloudflare Pages env API_BACKEND_URL is missing or must be a valid HTTPS backend URL.',
        code: 'BACKEND_URL_MISSING',
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }

  const incomingUrl = new URL(context.request.url);
  const csrfReject = checkEdgeCsrf(context.request, incomingUrl);
  if (csrfReject) {
    return csrfReject;
  }

  const targetUrl = `${backendUrl.origin}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers(context.request.headers);
  headers.set('x-forwarded-host', incomingUrl.host);
  headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));
  headers.set('host', backendUrl.host);
  if (context.request.headers.has('origin')) {
    headers.set('origin', backendUrl.origin);
  }

  const method = context.request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  const upstreamRes = await fetch(targetUrl, {
    method,
    headers,
    body: hasBody ? context.request.body : undefined,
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
  respHeaders.set('Cache-Control', 'no-store');
  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: respHeaders,
  });
}
