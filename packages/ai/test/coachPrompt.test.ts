import { describe, expect, it } from 'vitest';

import { COACH_SYSTEM_PROMPT } from '../src/coach/prompt.js';

describe('coach system prompt', () => {
  it('asks for New Zealand dates and for text the apps can show as written', () => {
    expect(COACH_SYSTEM_PROMPT).toContain('dates as dd/mm/yyyy');
    expect(COACH_SYSTEM_PROMPT).toContain('no Markdown');
  });
});
