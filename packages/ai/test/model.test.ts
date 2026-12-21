import { describe, expect, it } from 'vitest';

import { DEFAULT_AI_EFFORT, resolveAiEffort } from '../src/index.js';

describe('resolveAiEffort', () => {
  it('uses high by default', () => {
    expect(resolveAiEffort()).toBe(DEFAULT_AI_EFFORT);
    expect(resolveAiEffort('   ')).toBe(DEFAULT_AI_EFFORT);
  });

  it('accepts every documented effort level', () => {
    for (const effort of ['low', 'medium', 'high', 'xhigh', 'max']) {
      expect(resolveAiEffort(effort)).toBe(effort);
    }
  });

  it('rejects an unknown effort', () => {
    expect(() => resolveAiEffort('turbo')).toThrow(RangeError);
  });
});
