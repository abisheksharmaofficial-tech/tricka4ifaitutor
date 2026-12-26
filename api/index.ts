import type { IncomingMessage, ServerResponse } from 'node:http';
import 'express';
import 'firebase-admin/app';
import 'firebase-admin/auth';
import 'ws';

type ExpressHandler = (req: IncomingMessage, res: ServerResponse) => unknown;

let cachedApp: ExpressHandler | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (!cachedApp) {
      const serverModulePath = './_server.mjs';
      const mod = (await import(serverModulePath)) as {
        getExpressApp: () => Promise<ExpressHandler>;
      };
      cachedApp = await mod.getExpressApp();
    }
    return await cachedApp(req, res);
  } catch (err) {
    cachedApp = null;
    const message = err instanceof Error ? err.message : 'Internal server error';
    console.error('[Vercel API Handler Crash]:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          detail: 'সার্ভারের অভ্যন্তরীণ সমস্যা হয়েছে।',
          code: 'SERVERLESS_INIT_FAILED',
          error: message,
        })
      );
    }
  }
}
