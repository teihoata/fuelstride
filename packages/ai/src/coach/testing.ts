import type { ErrorCode } from '@fuelstride/core';

import type { AiEffort } from '../model.js';
import { DEFAULT_AI_EFFORT, DEFAULT_AI_MODEL } from '../model.js';
import type { CoachConversationMessage, CoachContentBlock } from './conversation.js';
import {
  CoachModelError,
  type CoachModelClient,
  type CoachModelMessage,
  type CoachModelParams,
  type CoachModelRun,
  type CoachModelStream,
  type CoachModelTool,
} from './model.js';

export interface FakeCoachToolCall {
  id?: string | undefined;
  name: string;
  input?: unknown;
}

export type FakeCoachResponse =
  | {
      type: 'text';
      text: string;
      /** Optional split for streaming; defaults to one delta equal to `text`. */
      chunks?: readonly string[] | undefined;
      stopReason?: string | undefined;
    }
  | {
      type: 'tool_use';
      calls: readonly FakeCoachToolCall[];
      text?: string | undefined;
      chunks?: readonly string[] | undefined;
    }
  | { type: 'refusal' }
  | { type: 'max_tokens'; text?: string | undefined }
  | { type: 'error'; code: ErrorCode; message?: string | undefined; status?: number | undefined };

export interface RecordedCoachRequest {
  system: string;
  tools: readonly CoachModelTool[];
  messages: readonly CoachConversationMessage[];
  maxTokens: number;
  maxIterations: number;
  effort: AiEffort;
}

export interface FakeCoachClientOptions {
  model?: string;
  effort?: AiEffort;
  responses?: readonly FakeCoachResponse[];
}

/** Scripted coach model for tests and API integration tests. Never touches the network. */
export interface FakeCoachClient extends CoachModelClient {
  readonly requests: RecordedCoachRequest[];
  push(...responses: FakeCoachResponse[]): void;
}

interface BuiltTurn {
  message: CoachModelMessage;
  chunks: readonly string[];
}

function textBlocks(text: string | undefined): CoachContentBlock[] {
  return text === undefined || text.length === 0 ? [] : [{ type: 'text', text }];
}

function buildTurn(
  response: Exclude<FakeCoachResponse, { type: 'error' }>,
  toolUseCounter: number,
): BuiltTurn {
  switch (response.type) {
    case 'text': {
      const chunks = response.chunks ?? [response.text];
      return {
        message: {
          content: textBlocks(response.text),
          stopReason: response.stopReason ?? 'end_turn',
        },
        chunks,
      };
    }
    case 'tool_use': {
      const calls = response.calls.map((call, index): CoachContentBlock => ({
        type: 'tool_use',
        id: call.id ?? `toolu_${String(toolUseCounter)}_${String(index)}`,
        name: call.name,
        input: call.input ?? {},
      }));
      return {
        message: {
          content: [...textBlocks(response.text), ...calls],
          stopReason: 'tool_use',
        },
        chunks: response.chunks ?? (response.text === undefined ? [] : [response.text]),
      };
    }
    case 'refusal':
      return { message: { content: [], stopReason: 'refusal' }, chunks: [] };
    case 'max_tokens':
      return {
        message: { content: textBlocks(response.text), stopReason: 'max_tokens' },
        chunks: response.text === undefined ? [] : [response.text],
      };
  }
}

function copyMessages(messages: readonly CoachConversationMessage[]): CoachConversationMessage[] {
  return messages.map((message) => ({
    role: message.role,
    content: message.content.map((block) => ({ ...block })),
  }));
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createFakeCoachClient(options: FakeCoachClientOptions = {}): FakeCoachClient {
  const responses: FakeCoachResponse[] = [...(options.responses ?? [])];
  const requests: RecordedCoachRequest[] = [];
  let toolUseCounter = 0;

  return {
    model: options.model ?? DEFAULT_AI_MODEL,
    effort: options.effort ?? DEFAULT_AI_EFFORT,
    requests,
    push(...next: FakeCoachResponse[]) {
      responses.push(...next);
    },
    runTools(params: CoachModelParams): CoachModelRun {
      requests.push({
        system: params.system,
        tools: [...params.tools],
        messages: copyMessages(params.messages),
        maxTokens: params.maxTokens,
        maxIterations: params.maxIterations,
        effort: params.effort,
      });
      const history = copyMessages(params.messages);
      const tools = new Map(params.tools.map((tool) => [tool.name, tool]));
      let lastMessage: CoachModelMessage = { content: [], stopReason: 'end_turn' };
      let iteration = 0;

      const run: CoachModelRun = {
        async *[Symbol.asyncIterator]() {
          for (;;) {
            if (iteration >= params.maxIterations) break;
            const scripted = responses.shift();
            if (scripted === undefined) {
              throw new Error('The fake coach client has no scripted response left.');
            }
            if (scripted.type === 'error') {
              throw new CoachModelError(
                scripted.code,
                scripted.message ?? 'The AI request failed.',
                scripted.status,
              );
            }
            iteration += 1;
            toolUseCounter += 1;
            const turn = buildTurn(scripted, toolUseCounter);
            lastMessage = turn.message;
            history.push({
              role: 'assistant',
              content: turn.message.content.map((block) => ({ ...block })),
            });
            const listeners: ((delta: string) => void)[] = [];
            const stream: CoachModelStream = {
              onTextDelta(listener) {
                listeners.push(listener);
              },
              async finalMessage() {
                await Promise.resolve();
                for (const chunk of turn.chunks) {
                  for (const listener of listeners) listener(chunk);
                }
                return turn.message;
              },
            };
            yield stream;

            if (turn.message.stopReason !== 'tool_use') break;
            const toolUses = turn.message.content.filter(
              (block): block is Extract<CoachContentBlock, { type: 'tool_use' }> =>
                block.type === 'tool_use',
            );
            const results: CoachContentBlock[] = await Promise.all(
              toolUses.map(async (toolUse): Promise<CoachContentBlock> => {
                const tool = tools.get(toolUse.name);
                if (tool === undefined) {
                  return {
                    type: 'tool_result',
                    tool_use_id: toolUse.id,
                    content: `Error: Tool '${toolUse.name}' not found`,
                    is_error: true,
                  };
                }
                try {
                  const parsed = tool.inputSchema.parse(toolUse.input);
                  const content = await tool.run(parsed);
                  return { type: 'tool_result', tool_use_id: toolUse.id, content };
                } catch (error) {
                  return {
                    type: 'tool_result',
                    tool_use_id: toolUse.id,
                    content: `Error: ${errorText(error)}`,
                    is_error: true,
                  };
                }
              }),
            );
            history.push({ role: 'user', content: results });
          }
        },
        finalMessage() {
          return Promise.resolve(lastMessage);
        },
        messages() {
          return Promise.resolve(copyMessages(history));
        },
      };
      return run;
    },
  };
}
