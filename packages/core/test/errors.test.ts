import { describe, expect, it } from 'vitest';

import { ERROR_CODES, ErrorBodySchema, ErrorCodeSchema } from '../src/errors.js';
import { accepts, rejects } from './helpers.js';

describe('ErrorCode', () => {
  it('exports the documented API error codes', () => {
    expect([...ERROR_CODES]).toEqual([
      'validation_error',
      'unauthorized',
      'forbidden',
      'consent_required',
      'not_found',
      'conflict',
      'payload_too_large',
      'unsupported_media_type',
      'rate_limited',
      'feature_unavailable',
      'upstream_error',
      'internal_error',
    ]);
    expect(ErrorCodeSchema.options).toEqual([...ERROR_CODES]);
  });

  it('accepts every code and rejects unknown codes', () => {
    for (const code of ERROR_CODES) accepts(ErrorCodeSchema, code);
    rejects(ErrorCodeSchema, 'teapot');
    rejects(ErrorCodeSchema, '');
  });
});

describe('ErrorBodySchema', () => {
  it('accepts the error body with and without details', () => {
    accepts(ErrorBodySchema, {
      error: { code: 'not_found', message: 'No workout with that id' },
    });
    accepts(ErrorBodySchema, {
      error: {
        code: 'validation_error',
        message: 'Request body is invalid',
        details: { issues: [{ path: ['title'], message: 'Required' }] },
      },
    });
    accepts(ErrorBodySchema, {
      error: {
        code: 'feature_unavailable',
        message: 'AI features are switched off',
        details: null,
      },
    });
  });

  it('rejects bad codes, empty messages, missing error and extra fields', () => {
    rejects(ErrorBodySchema, {});
    rejects(ErrorBodySchema, { error: {} });
    rejects(ErrorBodySchema, { error: { code: 'teapot', message: 'Nope' } });
    rejects(ErrorBodySchema, { error: { code: 'not_found', message: '' } });
    rejects(ErrorBodySchema, { error: { code: 'not_found', message: 5 } });
    rejects(ErrorBodySchema, { error: { code: 'not_found', message: 'Missing' }, extra: true });
    rejects(ErrorBodySchema, {
      error: { code: 'not_found', message: 'Missing', extra: true },
    });
    rejects(ErrorBodySchema, {
      error: { code: 'not_found', message: 'Missing', details: () => 1 },
    });
  });
});
