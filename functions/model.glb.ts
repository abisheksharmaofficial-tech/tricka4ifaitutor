interface PagesEnv {
  API_BACKEND_URL?: string;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const method = context.request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405 });
  }
  const backendBase = String(context.env?.API_BACKEND_URL || '').trim().replace(/\/+$/, '');
  let backendUrl: URL | null = null;
  try {
    if (backendBase) {
      const parsed = new URL(backendBase);
      const host = parsed.hostname.toLowerCase();
      if (parsed.protocol === 'https:' || ((host === 'localhost' || host === '127.0.0.1') && parsed.protocol === 'http:')) {
        backendUrl = parsed;
      }
    }
  } catch {
    backendUrl = null;
  }
  if (!backendUrl) {
    return new Response('API_BACKEND_URL not configured', { status: 404 });
  }
  const incomingUrl = new URL(context.request.url);
  const headers = new Headers(context.request.headers);
  headers.delete('x-middleware-subrequest');
  headers.delete('proxy-authorization');
  headers.delete('x-invoke-path');
  headers.delete('x-invoke-query');
  headers.delete('x-forwarded-server');
  headers.set('x-forwarded-host', incomingUrl.host);
  headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));
  headers.set('host', backendUrl.host);
  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(`${backendUrl.origin}/model.glb${incomingUrl.search}`, {
      method,
      headers,
      redirect: 'manual',
    });
  } catch {
    return new Response('Upstream model backend unreachable', { status: 502 });
  }
  const respHeaders = new Headers(upstreamRes.headers);
  respHeaders.set('Cache-Control', 'no-store');
  respHeaders.set('X-Content-Type-Options', 'nosniff');
  respHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: respHeaders,
  });
}
