import { CoachMessageSchema, CoachThreadDetailSchema, CoachThreadSchema } from '@fuelstride/core';
import type { z } from 'zod';

import type { CoachMessageRow, CoachThreadRow } from '../../db/schema.js';

type CoachThread = z.infer<typeof CoachThreadSchema>;
type CoachMessage = z.infer<typeof CoachMessageSchema>;
type CoachThreadDetail = z.infer<typeof CoachThreadDetailSchema>;

export function toCoachThread(row: CoachThreadRow): CoachThread {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toCoachMessage(row: CoachMessageRow): CoachMessage {
  return {
    id: row.id,
    threadId: row.threadId,
    role: row.role,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toCoachThreadDetail(
  row: CoachThreadRow,
  messages: readonly CoachMessageRow[],
): CoachThreadDetail {
  return {
    ...toCoachThread(row),
    messages: messages.map(toCoachMessage),
  };
}
