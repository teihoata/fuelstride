import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { pino } from 'pino';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import type { Database } from '../src/db/client.js';
import { readLegalSource, renderLegalDocument } from '../src/legal/render.js';
import { BASE_TEST_ENV } from './harness.js';

function appWith(env: NodeJS.ProcessEnv = {}) {
  return createApp({
    config: loadConfig({ ...BASE_TEST_ENV, ...env }),
    logger: pino({ level: 'silent' }),
    // The pages never touch the database.
    db: null as unknown as Database,
  });
}

const repositoryFile = (path: string) =>
  readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

const CONFIGURED = {
  LEGAL_OPERATOR_NAME: 'Robin Example',
  LEGAL_CONTACT_EMAIL: 'privacy@example.test',
};

describe.each([
  { path: '/privacy', other: '/terms', title: 'Fuelstride privacy policy' },
  { path: '/terms', other: '/privacy', title: 'Fuelstride terms of use' },
])('GET $path', ({ path, other, title }) => {
  it('serves a public web page that links to the other one', async () => {
    const app = appWith();
    for (const url of [path, `${path}/`]) {
      const response = await app.request(url);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')?.toLowerCase()).toBe('text/html; charset=utf-8');
      expect(response.headers.get('cache-control')).toBe('public, max-age=300');
      expect(response.headers.get('set-cookie')).toBeNull();
      const html = await response.text();
      expect(html).toContain('<html lang="en-NZ">');
      expect(html).toContain(`<title>${title}</title>`);
      expect(html).toContain('<main ');
      expect(html).toContain(`href="${other}"`);
      expect(html).toMatch(/Effective date: \d{2}\/\d{2}\/\d{4}/);
    }
  });

  it('answers HEAD with the same headers and no body', async () => {
    const response = await appWith().request(path, { method: 'HEAD' });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')?.toLowerCase()).toBe('text/html; charset=utf-8');
    expect(response.headers.get('content-security-policy')).toContain('style-src');
    expect(await response.text()).toBe('');
  });

  it('allows only its own inline style, and needs nothing else', async () => {
    const response = await appWith(CONFIGURED).request(path);
    const html = await response.text();
    const styles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((match) => match[1]);
    expect(styles).toHaveLength(1);
    const hash = createHash('sha256')
      .update(styles[0] ?? '')
      .digest('base64');
    expect(response.headers.get('content-security-policy')).toBe(
      `default-src 'none'; style-src 'sha256-${hash}'; frame-ancestors 'none'`,
    );
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(html).not.toMatch(/<script|<link|<img|<iframe|<form| style="|url\(|@import| on\w+="/i);
  });

  it('carries no placeholder or note to the owner', async () => {
    for (const env of [{}, CONFIGURED]) {
      const html = await (await appWith(env).request(path)).text();
      const text = html.replace(/<style>[\s\S]*?<\/style>/, '');
      expect(text).not.toMatch(
        /\[|\]|\bdraft\b|owner:|lawyer|implementation notes|before publishing|\bTODO\b|\bTBC\b/i,
      );
      // Every link leads somewhere from the web page, not from the repository.
      for (const [, href = ''] of text.matchAll(/href="([^"]*)"/g)) {
        expect(href).toMatch(/^(https:\/\/|mailto:|#|\/(privacy|terms)(#|$))/);
      }
      for (const [, anchor = ''] of text.matchAll(/href="#([^"]*)"/g)) {
        expect(text).toContain(`id="${anchor}"`);
      }
    }
  });

  it('says who to contact when nothing is configured', async () => {
    const html = await (await appWith().request(path)).text();
    expect(html).toContain('contact the person who runs this server');
    expect(html).not.toContain('mailto:');
  });

  it('shows the configured operator, escaped', async () => {
    const html = await (
      await appWith({
        LEGAL_OPERATOR_NAME: 'Robin <b>"Ex" & Co</b> $&',
        LEGAL_CONTACT_EMAIL: 'privacy@example.test',
      }).request(path)
    ).text();
    expect(html).toContain('Robin &lt;b&gt;&quot;Ex&quot; &amp; Co&lt;/b&gt; $&amp;');
    expect(html).not.toContain('<b>');
    expect(html).toContain(
      '<!--email_off--><a href="mailto:privacy@example.test">privacy@example.test</a><!--/email_off-->',
    );
  });
});

describe('legal page text', () => {
  it('stacks wide tables with a label on each cell', async () => {
    const html = await (await appWith().request('/privacy')).text();
    expect(html).toContain('<td role="cell" data-label="AI use">');
  });

  it('copes with one setting of the two', () => {
    const source = readLegalSource('terms');
    const named = renderLegalDocument(source, { operatorName: 'Robin', contactEmail: null });
    expect(named.bodyHtml).toContain('run by Robin.');
    const addressed = renderLegalDocument(source, {
      operatorName: null,
      contactEmail: 'hello@example.test',
    });
    expect(addressed.bodyHtml).toContain('mailto:hello@example.test');
  });

  it('refuses a document with no effective date', () => {
    expect(() =>
      renderLegalDocument('# Title\n\nText\n', { operatorName: null, contactEmail: null }),
    ).toThrow('effective date');
  });

  it('reaches the live server when only the text changes', () => {
    for (const file of ['docs/PRIVACY.md', 'docs/TERMS.md']) {
      expect(repositoryFile('Dockerfile')).toContain(file);
      // The pages' colours come from design, whose library npm keeps under the workspace.
      expect(repositoryFile('Dockerfile')).toContain('/app/design/node_modules');
      expect(repositoryFile('.github/workflows/server-image.yml')).toContain(`- ${file}`);
      expect(repositoryFile('.github/workflows/server.yml')).toContain(`- ${file}`);
    }
  });
});

describe('other routes', () => {
  it('keep their headers', async () => {
    const app = appWith();
    for (const path of ['/healthz', '/privacy-other', '/v1/me']) {
      const response = await app.request(path);
      expect(response.headers.get('content-security-policy')).toBe(
        "default-src 'none'; frame-ancestors 'none'",
      );
      expect(response.headers.get('cache-control')).toBeNull();
    }
  });
});

describe('legal settings', () => {
  it('are optional, trimmed and checked', () => {
    expect(loadConfig(BASE_TEST_ENV).legal).toEqual({ operatorName: null, contactEmail: null });
    expect(
      loadConfig({ ...BASE_TEST_ENV, LEGAL_OPERATOR_NAME: ' Robin ', LEGAL_CONTACT_EMAIL: '  ' })
        .legal,
    ).toEqual({ operatorName: 'Robin', contactEmail: null });
    expect(() => loadConfig({ ...BASE_TEST_ENV, LEGAL_CONTACT_EMAIL: 'not an address' })).toThrow(
      'LEGAL_CONTACT_EMAIL',
    );
  });
});
