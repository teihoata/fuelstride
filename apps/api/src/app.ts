import { Hono } from 'hono';

/** The HTTP app, separate from the server so tests can call it in-process. */
export function createApp(): Hono {
  const app = new Hono();

  app.get('/healthz', (c) => c.json({ status: 'ok' as const }));

  return app;
}
