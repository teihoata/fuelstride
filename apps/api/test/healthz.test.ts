import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';

describe('GET /healthz', () => {
  it('answers ok in-process', async () => {
    const response = await createApp().request('/healthz');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    await expect(response.json()).resolves.toEqual({ status: 'ok' });
  });

  it('answers 404 for an unknown path', async () => {
    const response = await createApp().request('/nope');

    expect(response.status).toBe(404);
  });
});
