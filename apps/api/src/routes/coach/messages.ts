import {
  textOfContent,
  type CoachContentBlock,
  type CoachConversationMessage,
} from '@fuelstride/ai';
import {
  CoachThreadParamsSchema,
  SendCoachMessageBodySchema,
  localDateInTimeZone,
  type CoachStreamEvent,
} from '@fuelstride/core';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { z } from 'zod';

import { createCoachDataPort } from '../../ai/coachDataPort.js';
import { uuidv7 } from '../../crypto.js';
import { profileTimeZone } from '../../data/store.js';
import { coachMessageUsage, coachMessages, coachThreads, consents } from '../../db/schema.js';
import { ApiError, errorName } from '../../errors.js';
import type { AppEnv } from '../../http/app-env.js';
import type { AppDeps } from '../../http/deps.js';
import { parseBody, parseParams } from '../../http/route.js';
import { sessionUser } from '../../http/session.js';

export type CoachMessageParams = z.infer<typeof CoachThreadParamsSchema>;
export type SendCoachMessageBody = z.infer<typeof SendCoachMessageBodySchema>;

type DoneEvent = Extract<CoachStreamEvent, { type: 'done' }>;
type NewCoachMessage = typeof coachMessages.$inferInsert;

const ABORTED = Symbol('coach-stream-aborted');

function hasToolResult(blocks: readonly CoachContentBlock[]): boolean {
  return blocks.some((block) => block.type === 'tool_result');
}

/**
 * Turn the new conversation messages produced by one completed turn into stored rows: user and
 * assistant text stay visible to the app, while tool-use, thinking and tool-result messages are
 * kept hidden with their full content blocks so the next turn can replay them to the model.
 */
function storedRowsForTurn(
  delta: readonly CoachConversationMessage[],
  options: {
    threadId: string;
    userId: string;
    startPosition: number;
    userContent: string;
    assistantMessageId: string;
    at: Date;
  },
): NewCoachMessage[] {
  let lastAssistantIndex = -1;
  delta.forEach((message, index) => {
    if (message.role === 'assistant') lastAssistantIndex = index;
  });
  let firstUserText = true;
  return delta.map((message, index) => {
    const blocks = message.content.map((block) => ({ ...block }));
    let content = '';
    let visible = false;
    if (message.role === 'assistant') {
      content = textOfContent(message.content);
      visible = content.length > 0;
    } else if (!hasToolResult(message.content)) {
      content = firstUserText ? options.userContent : textOfContent(message.content);
      firstUserText = false;
      visible = content.length > 0;
    }
    return {
      id: index === lastAssistantIndex ? options.assistantMessageId : uuidv7(options.at.getTime()),
      threadId: options.threadId,
      userId: options.userId,
      position: options.startPosition + index,
      role: message.role,
      content,
      blocks,
      visible,
      createdAt: options.at,
    };
  });
}

export function registerCoachMessageRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now, config, ai } = deps;

  app.post('/v1/coach/threads/:id/messages', guard, async (c) => {
    const user = sessionUser(c);
    const params = parseParams(CoachThreadParamsSchema, c.req.param()) as CoachMessageParams;
    const body = (await parseBody(SendCoachMessageBodySchema, c)) as SendCoachMessageBody;

    if (!(await ai.hasCoachForUser(user.id))) {
      throw new ApiError('feature_unavailable', 'The coach is not configured on this server.');
    }
    const consentRows = await db
      .select({ aiProcessing: consents.aiProcessing })
      .from(consents)
      .where(eq(consents.userId, user.id))
      .limit(1);
    if (consentRows[0]?.aiProcessing !== true) {
      throw new ApiError(
        'consent_required',
        'Turn on AI processing before chatting with the coach.',
      );
    }

    const coachAgent = await ai.coachForUser(user.id);
    if (coachAgent === null) {
      throw new ApiError('feature_unavailable', 'The coach is not configured on this server.');
    }

    const threadRows = await db
      .select()
      .from(coachThreads)
      .where(and(eq(coachThreads.id, params.id), eq(coachThreads.userId, user.id)))
      .limit(1);
    const thread = threadRows[0];
    if (thread === undefined) throw new ApiError('not_found', 'Coach thread not found.');

    const timeZone = await profileTimeZone(db, user.id);
    const at = now();
    const today = localDateInTimeZone(at.toISOString(), timeZone);
    await db.transaction(async (tx) => {
      const rows = await tx
        .insert(coachMessageUsage)
        .values({ userId: user.id, localDate: today, count: 1, updatedAt: at })
        .onConflictDoUpdate({
          target: [coachMessageUsage.userId, coachMessageUsage.localDate],
          set: { count: sql`${coachMessageUsage.count} + 1`, updatedAt: at },
        })
        .returning({ count: coachMessageUsage.count });
      const usage = rows[0];
      if (usage === undefined || usage.count > config.coachDailyMessageLimit) {
        throw new ApiError(
          'rate_limited',
          'You have reached today’s coach message limit. Try again tomorrow.',
        );
      }
    });

    const historyRows = await db
      .select()
      .from(coachMessages)
      .where(eq(coachMessages.threadId, thread.id))
      .orderBy(asc(coachMessages.position));
    const historyMessages: CoachConversationMessage[] = historyRows.map((row) => ({
      role: row.role,
      content: row.blocks,
    }));

    const logger = c.get('logger');
    return streamSSE(c, async (stream) => {
      const abortController = new AbortController();
      const isAborted = (): boolean => abortController.signal.aborted;
      const triggerAbort = (): void => {
        abortController.abort();
      };
      stream.onAbort(triggerAbort);
      const requestSignal = c.req.raw.signal;
      if (requestSignal.aborted) triggerAbort();
      else requestSignal.addEventListener('abort', triggerAbort, { once: true });

      const heartbeat = setInterval(() => {
        if (!stream.closed && !stream.aborted && !isAborted()) {
          void stream.write(': heartbeat\n\n');
        }
      }, config.sseHeartbeatMs);
      heartbeat.unref();

      try {
        const aborted = new Promise<typeof ABORTED>((resolve) => {
          if (isAborted()) {
            resolve(ABORTED);
          } else {
            abortController.signal.addEventListener(
              'abort',
              () => {
                resolve(ABORTED);
              },
              { once: true },
            );
          }
        });

        const port = createCoachDataPort(db, user.id, now);
        const turn = coachAgent.stream({
          port,
          conversation: { messages: historyMessages },
          message: body.content,
          today,
          timeZone,
          newId: () => uuidv7(now().getTime()),
          signal: abortController.signal,
        });
        const iterator = turn.events[Symbol.asyncIterator]();
        let doneEvent: DoneEvent | undefined;

        try {
          for (;;) {
            const next = await Promise.race([iterator.next(), aborted]);
            if (next === ABORTED || isAborted()) {
              await iterator.return?.();
              break;
            }
            if (next.done === true) break;
            const event = next.value;
            if (event.type === 'done') {
              doneEvent = event;
              break;
            }
            await stream.writeSSE({ data: JSON.stringify(event) });
            if (isAborted()) {
              await iterator.return?.();
              break;
            }
          }
        } catch (error) {
          if (!isAborted()) {
            logger.error({ errorName: errorName(error) }, 'coach stream failed');
            await stream.writeSSE({
              data: JSON.stringify({
                type: 'error',
                error: { code: 'internal_error', message: 'Something went wrong.' },
              }),
            });
          }
          return;
        }

        if (isAborted() || doneEvent === undefined) return;
        const conversation = await turn.conversation;
        if (isAborted()) return;

        const delta = conversation.messages.slice(historyRows.length);
        const completedAt = now();
        const rows = storedRowsForTurn(delta, {
          threadId: thread.id,
          userId: user.id,
          startPosition: historyRows.length,
          userContent: body.content,
          assistantMessageId: doneEvent.messageId,
          at: completedAt,
        });
        try {
          await db.transaction(async (tx) => {
            if (rows.length > 0) await tx.insert(coachMessages).values(rows);
            await tx
              .update(coachThreads)
              .set({ updatedAt: completedAt })
              .where(eq(coachThreads.id, thread.id));
          });
        } catch (error) {
          if (!isAborted()) {
            logger.error({ errorName: errorName(error) }, 'coach stream failed');
            await stream.writeSSE({
              data: JSON.stringify({
                type: 'error',
                error: { code: 'internal_error', message: 'Something went wrong.' },
              }),
            });
          }
          return;
        }

        if (!isAborted()) {
          await stream.writeSSE({ data: JSON.stringify(doneEvent) });
        }
      } finally {
        clearInterval(heartbeat);
        requestSignal.removeEventListener('abort', triggerAbort);
      }
    });
  });
}
