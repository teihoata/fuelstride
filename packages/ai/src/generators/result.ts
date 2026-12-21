import type { ErrorCode } from '@fuelstride/core';

import type { AiCallFailure, AiMessage } from '../client.js';
import { uuidv7 } from '../ids.js';

export type GenerationFailureReason =
  'refusal' | 'max_tokens' | 'invalid_output' | 'api_error' | 'guardrail_violations';

export type GenerationFailure<V = unknown> =
  | {
      ok: false;
      reason: 'refusal' | 'max_tokens' | 'invalid_output';
      code: ErrorCode;
      message: string;
    }
  | {
      ok: false;
      reason: 'api_error';
      code: ErrorCode;
      message: string;
      status?: number;
    }
  | {
      ok: false;
      reason: 'guardrail_violations';
      code: 'validation_error';
      message: string;
      violations: readonly V[];
    };

export type GenerationResult<T, V = unknown> =
  | {
      ok: true;
      value: T;
      model: string;
      repaired: boolean;
    }
  | GenerationFailure<V>;

/** Convert a failed model call into the generator's typed failure, preserving its code. */
export function failureFromCall<V>(failure: AiCallFailure): GenerationFailure<V> {
  if (failure.reason === 'api_error') {
    return {
      ok: false,
      reason: 'api_error',
      code: failure.code,
      message: failure.message,
      ...(failure.status === undefined ? {} : { status: failure.status }),
    };
  }
  return {
    ok: false,
    reason: failure.reason,
    code: failure.code,
    message: failure.message,
  };
}

/** The single repair turn sent after the core validator reports violations. */
export function repairMessage(violations: readonly unknown[]): string {
  return `The previous JSON failed Fuelstride's deterministic checks. Fix every violation listed below and return the complete corrected JSON matching the schema. Do not explain.\n\nViolations:\n${JSON.stringify(
    violations,
    null,
    2,
  )}`;
}

export interface GeneratorRunOptions {
  /** Clock used for generated timestamps; defaults to the current time. */
  now?: Date;
  /** ID generator for generated records; defaults to RFC 9562 UUID v7. */
  newId?: () => string;
}

export interface GeneratorContext {
  now: Date;
  nowIso: string;
  newId: () => string;
}

export function resolveRunContext(options: GeneratorRunOptions): GeneratorContext {
  const now = options.now ?? new Date();
  return {
    now,
    nowIso: now.toISOString(),
    newId: options.newId ?? (() => uuidv7(now.getTime())),
  };
}

export function repairRequestMessages(
  original: AiMessage,
  draft: unknown,
  violations: readonly unknown[],
): AiMessage[] {
  return [
    original,
    { role: 'assistant', content: JSON.stringify(draft) },
    { role: 'user', content: repairMessage(violations) },
  ];
}
