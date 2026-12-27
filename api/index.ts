import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

type ExpressHandler = (req: IncomingMessage, res: ServerResponse) => unknown;

let cachedApp: ExpressHandler | null = null;

function resolveServerBundleSpecifier(): string {
  const candidates: string[] = [];
  try {
    candidates.push(new URL('./_server.mjs', import.meta.url).href);
  } catch {
    // Ignore if import.meta.url is unavailable under CJS transpilation
  }
  const cwdPath = path.join(process.cwd(), 'api', '_server.mjs');
  if (fs.existsSync(cwdPath)) {
    candidates.push(pathToFileURL(cwdPath).href);
  }
  const rootPath = path.join(process.cwd(), '_server.mjs');
  if (fs.existsSync(rootPath)) {
    candidates.push(pathToFileURL(rootPath).href);
  }
  candidates.push('./_server.mjs');
  return candidates[0];
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (!cachedApp) {
      let loadedMod: { getExpressApp: () => Promise<ExpressHandler> } | null = null;
      let lastErr: unknown = null;
      const specifiers: string[] = [resolveServerBundleSpecifier()];
      const cwdCandidate = path.join(process.cwd(), 'api', '_server.mjs');
      if (fs.existsSync(cwdCandidate)) {
        const href = pathToFileURL(cwdCandidate).href;
        if (!specifiers.includes(href)) specifiers.push(href);
      }
      if (!specifiers.includes('./_server.mjs')) specifiers.push('./_server.mjs');

      for (const spec of specifiers) {
        try {
          loadedMod = (await import(spec)) as {
            getExpressApp: () => Promise<ExpressHandler>;
          };
          if (loadedMod && typeof loadedMod.getExpressApp === 'function') break;
        } catch (impErr) {
          lastErr = impErr;
        }
      }
      if (!loadedMod || typeof loadedMod.getExpressApp !== 'function') {
        throw lastErr instanceof Error
          ? lastErr
          : new Error('Unable to load server bundle api/_server.mjs');
      }
      cachedApp = await loadedMod.getExpressApp();
    }
    return await cachedApp(req, res);
  } catch (err) {
    cachedApp = null;
    const isProd = process.env.NODE_ENV === 'production';
    const message = err instanceof Error ? err.message : 'Internal server error';
    console.error('[Vercel API Handler Crash]:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify({
          authenticated: false,
          user: null,
          detail: 'সার্ভারের অভ্যন্তরীণ সমস্যা হয়েছে।',
          code: 'SERVERLESS_INIT_FAILED',
          ...(isProd ? {} : { error: message }),
        })
      );
    }
  }
}
