import { describe, expect, it } from 'vitest';

import { DEFAULT_AI_MODEL, resolveAiModel } from '../src/index.js';

describe('resolveAiModel', () => {
  it('uses the default when nothing is configured', () => {
    expect(resolveAiModel()).toBe(DEFAULT_AI_MODEL);
  });

  it('uses a configured model', () => {
    expect(resolveAiModel('claude-sonnet-5')).toBe('claude-sonnet-5');
  });

  it('ignores blank configuration', () => {
    expect(resolveAiModel('   ')).toBe(DEFAULT_AI_MODEL);
  });
});
