import type { ErrorCode } from '@fuelstride/core';
import type { z } from 'zod';

import type { AiEffort } from '../model.js';
import type { CoachContentBlock, CoachConversationMessage } from './conversation.js';

/** A tool the model can call. Input is validated with `inputSchema` before `run` is called. */
export interface CoachModelTool {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  run: (input: unknown) => Promise<string>;
}

export interface CoachModelParams {
  /** Stable system prompt; cached as a prefix by the real client. */
  system: string;
  /** Stable tool order; the real client sends these as `betaZodTool` definitions. */
  tools: readonly CoachModelTool[];
  messages: readonly CoachConversationMessage[];
  maxTokens: number;
  maxIterations: number;
  effort: AiEffort;
  signal?: AbortSignal | undefined;
}

export interface CoachModelMessage {
  content: CoachContentBlock[];
  stopReason: string;
}

export interface CoachModelStream {
  /** Register a listener for streamed assistant text deltas. */
  onTextDelta: (listener: (delta: string) => void) => void;
  /** The assistant message for this turn once the stream finishes. */
  finalMessage: () => Promise<CoachModelMessage>;
}

export interface CoachModelRun extends AsyncIterable<CoachModelStream> {
  /** The final assistant message of the tool loop. */
  finalMessage: () => Promise<CoachModelMessage>;
  /** The full message history after the tool loop, including tool calls and results. */
  messages: () => Promise<CoachConversationMessage[]>;
}

/**
 * The narrow tool-loop surface the coach depends on. The real implementation wraps
 * `client.beta.messages.toolRunner` with `betaZodTool`; the fake scripts turns for tests.
 */
export interface CoachModelClient {
  readonly model: string;
  readonly effort: AiEffort;
  runTools: (params: CoachModelParams) => CoachModelRun;
}

/** Typed model failure, used by the fake client and by mapped SDK errors. */
export class CoachModelError extends Error {
  readonly code: ErrorCode;
  readonly status?: number;

  constructor(code: ErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'CoachModelError';
    this.code = code;
    if (status !== undefined) {
      this.status = status;
    }
  }
}
