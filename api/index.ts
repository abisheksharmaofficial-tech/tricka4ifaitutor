import type { IncomingMessage, ServerResponse } from 'node:http';
import { getExpressApp } from '../server.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const app = await getExpressApp();
    return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    console.error('[Vercel API Handler Crash]:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          detail: 'সার্ভারের অভ্যন্তরীণ সমস্যা হয়েছে।',
          code: 'SERVERLESS_INIT_FAILED',
          error: process.env.NODE_ENV === 'production' ? undefined : message,
        })
      );
    }
  }
}
