/** The public privacy and terms web pages. They are not API routes, so not in the app contracts. */
import type { Hono } from 'hono';

import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { LEGAL_CONTENT_SECURITY_POLICY, legalPageHtml } from '../legal/page.js';
import {
  LEGAL_PAGES,
  readLegalSource,
  renderLegalDocument,
  type LegalPageId,
} from '../legal/render.js';

export function registerLegalRoutes(app: Hono<AppEnv>, deps: AppDeps): void {
  for (const id of Object.keys(LEGAL_PAGES) as LegalPageId[]) {
    // Built once, at start: a missing document stops the server instead of answering 404.
    const html = legalPageHtml(id, renderLegalDocument(readLegalSource(id), deps.config.legal));
    const { path } = LEGAL_PAGES[id];
    // Hono answers HEAD from the GET route.
    app.on('GET', [path, `${path}/`], (c) => {
      c.header('Content-Security-Policy', LEGAL_CONTENT_SECURITY_POLICY);
      c.header('Cache-Control', 'public, max-age=300');
      return c.html(html);
    });
  }
}
