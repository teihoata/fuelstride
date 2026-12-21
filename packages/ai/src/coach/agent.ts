import type { CoachStreamEvent, ErrorCode } from '@fuelstride/core';

import type { AiClientConfig } from '../client.js';
import { mapSdkError } from '../errors.js';
import type { AiEffort } from '../model.js';
import { uuidv7 } from '../ids.js';
import type { CoachDataPort } from '../ports.js';
import {
  appendUserTurn,
  copyConversation,
  type CoachConversation,
  type CoachConversationMessage,
} from './conversation.js';
import { CoachModelError, type CoachModelClient } from './model.js';
import { buildCoachUserText, COACH_SYSTEM_PROMPT } from './prompt.js';
import { createSdkCoachModel } from './sdk.js';
import { createCoachTools } from './tools.js';

/** Enough for a coach reply with adaptive thinking and tool use. */
export const COACH_MAX_TOKENS = 16_000;

/** The most model iterations (requests) one user turn may take before stopping. */
export const COACH_MAX_ITERATIONS = 10;

const REFUSAL_MESSAGE = 'The coach could not answer this request.';
const MAX_TOKENS_MESSAGE = 'The coach reply was cut off before it finished.';
const MAX_ITERATIONS_MESSAGE = 'The coach could not finish within its tool step limit.';

export interface CoachTurnInput {
  /** Policy-filtered reads and proposal writes (`docs/ARCHITECTURE.md` §6). */
  port: CoachDataPort;
  /** Full message history from earlier turns; omit for a new conversation. */
  conversation?: CoachConversation | undefined;
  /** The new user message. */
  message: string;
  /** Today's local date in the person's time zone, `YYYY-MM-DD`. */
  today: string;
  /** The person's IANA time zone, included in the user turn when supplied. */
  timeZone?: string | undefined;
  /** Clock-independent ID generator for the assistant message and new grocery items. */
  newId?: (() => string) | undefined;
  signal?: AbortSignal | undefined;
}

export interface CoachTurn {
  /** Typed events matching the core SSE union (`CoachStreamEvent`). */
  events: AsyncIterable<CoachStreamEvent>;
  /** Resolves with the full conversation state once the turn finishes. */
  conversation: Promise<CoachConversation>;
}

export interface CoachAgent {
  readonly model: string;
  readonly effort: AiEffort;
  stream(input: CoachTurnInput): CoachTurn;
}

class EventQueue<T> implements AsyncIterable<T> {
  #items: T[] = [];
  #waiters: ((result: IteratorResult<T>) => void)[] = [];
  #closed = false;

  push(item: T): void {
    const waiter = this.#waiters.shift();
    if (waiter !== undefined) {
      waiter({ value: item, done: false });
      return;
    }
    this.#items.push(item);
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    while (this.#waiters.length > 0) {
      const waiter = this.#waiters.shift();
      waiter?.({ value: undefined, done: true });
    }
  }

  [Symbol.asyncIterator](): AsyncIterator<T> {
    return {
      next: (): Promise<IteratorResult<T>> => {
        const item = this.#items.shift();
        if (item !== undefined) {
          return Promise.resolve({ value: item, done: false });
        }
        if (this.#closed) {
          return Promise.resolve({ value: undefined, done: true });
        }
        return new Promise((resolve) => {
          this.#waiters.push(resolve);
        });
      },
      return: (): Promise<IteratorResult<T>> => {
        this.close();
        return Promise.resolve({ value: undefined, done: true });
      },
    };
  }
}

function errorEvent(code: ErrorCode, message: string): CoachStreamEvent {
  return { type: 'error', error: { code, message } };
}

function mappedError(error: unknown): { code: ErrorCode; message: string } {
  if (error instanceof CoachModelError) {
    return { code: error.code, message: error.message };
  }
  const mapped = mapSdkError(error);
  return { code: mapped.code, message: mapped.message };
}

/**
 * Run one coach turn against the given model client, data port and conversation state.
 * The returned event iterator follows the SSE union and the conversation promise resolves with
 * the full message content blocks to persist for the next request.
 */
export function runCoachTurn(client: CoachModelClient, input: CoachTurnInput): CoachTurn {
  if (input.message.trim().length === 0) {
    throw new RangeError('message must not be empty');
  }
  const newId = input.newId ?? (() => uuidv7());
  // Validate today before starting the turn.
  const userText = buildCoachUserText({
    today: input.today,
    timeZone: input.timeZone,
    message: input.message,
  });

  const previous = copyConversation(input.conversation);
  const userMessage: CoachConversationMessage = {
    role: 'user',
    content: [{ type: 'text', text: userText }],
  };
  const requestMessages = appendUserTurn(previous, userMessage);
  let resultConversation: CoachConversation = { messages: requestMessages };

  const queue = new EventQueue<CoachStreamEvent>();
  let resolveConversation: (value: CoachConversation) => void = () => undefined;
  const conversation = new Promise<CoachConversation>((resolve) => {
    resolveConversation = resolve;
  });

  const pump = async (): Promise<void> => {
    try {
      const tools = createCoachTools({
        port: input.port,
        today: input.today,
        timeZone: input.timeZone,
        newId,
        emit: (event) => {
          queue.push(event);
        },
      });
      const run = client.runTools({
        system: COACH_SYSTEM_PROMPT,
        tools,
        messages: requestMessages,
        maxTokens: COACH_MAX_TOKENS,
        maxIterations: COACH_MAX_ITERATIONS,
        effort: client.effort,
        signal: input.signal,
      });

      let stopError: { code: ErrorCode; message: string } | undefined;
      for await (const stream of run) {
        stream.onTextDelta((delta) => {
          if (delta.length > 0) {
            queue.push({ type: 'text_delta', delta });
          }
        });
        const message = await stream.finalMessage();
        if (message.stopReason === 'refusal') {
          stopError = { code: 'upstream_error', message: REFUSAL_MESSAGE };
        } else if (message.stopReason === 'max_tokens') {
          stopError = { code: 'upstream_error', message: MAX_TOKENS_MESSAGE };
        }
      }

      if (stopError !== undefined) {
        queue.push(errorEvent(stopError.code, stopError.message));
        return;
      }

      const finalMessage = await run.finalMessage();
      if (finalMessage.stopReason === 'tool_use') {
        queue.push(errorEvent('upstream_error', MAX_ITERATIONS_MESSAGE));
        return;
      }

      const messages = await run.messages();
      resultConversation = { messages };
      queue.push({ type: 'done', messageId: newId() });
    } catch (error) {
      const mapped = mappedError(error);
      queue.push(errorEvent(mapped.code, mapped.message));
    } finally {
      queue.close();
      resolveConversation(resultConversation);
    }
  };

  void pump();
  return { events: queue, conversation };
}

/**
 * Create the production coach agent using the Claude SDK tool runner. The API supplies
 * `CoachDataPort` and conversation state on every request; nothing is kept in memory here.
 */
export function createCoachAgent(config: AiClientConfig): CoachAgent {
  const model = createSdkCoachModel(config);
  return {
    model: model.model,
    effort: model.effort,
    stream: (input) => runCoachTurn(model, input),
  };
}
