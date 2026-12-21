import { describe, expect, it } from 'vitest';

import { SOURCE_IDS } from '../src/index.js';

describe('SOURCE_IDS', () => {
  it('holds each source exactly once', () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCE_IDS.length);
  });

  it('covers the health stores, cloud providers and local paths', () => {
    expect(SOURCE_IDS).toContain('apple_health');
    expect(SOURCE_IDS).toContain('health_connect');
    expect(SOURCE_IDS).toContain('strava');
    expect(SOURCE_IDS).toContain('garmin');
    expect(SOURCE_IDS).toContain('oura');
    expect(SOURCE_IDS).toContain('whoop');
    expect(SOURCE_IDS).toContain('polar');
    expect(SOURCE_IDS).toContain('withings');
    expect(SOURCE_IDS).toContain('google_health');
    expect(SOURCE_IDS).toContain('file_import');
    expect(SOURCE_IDS).toContain('manual');
  });
});
