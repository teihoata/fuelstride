import { BlockedReason, FinishReason, createPartFromFunctionResponse } from '@google/genai';
import type { Content, FunctionDeclaration, Part } from '@google/genai';

import { runCoachTurn, type CoachAgent, type CoachTurnInput } from '../coach/agent.js';
import {
  CoachModelError,
  type CoachModelClient,
  type CoachModelMessage,
  type CoachModelParams,
  type CoachModelRun,
  type CoachModelStream,
  type CoachModelTool,
} from '../coach/model.js';
import type { CoachContentBlock, CoachConversationMessage } from '../coach/conversation.js';
import { resolveAiEffort, resolveGeminiModel } from '../model.js';
import { createGeminiSdk, geminiThinkingLevel, type GeminiClientConfig } from './client.js';
import { isGeminiRefusalFinishReason, mapGeminiError } from './errors.js';
import { toGeminiJsonSchema } from './schema.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function copyBlock(block: CoachContentBlock): CoachContentBlock {
  return { ...block };
}

function copyMessages(messages: readonly CoachConversationMessage[]): CoachConversationMessage[] {
  return messages.map((message) => ({
    role: message.role,
    content: message.content.map(copyBlock),
  }));
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function toolNamesById(messages: readonly CoachConversationMessage[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const message of messages) {
    for (const block of message.content) {
      if (block.type === 'tool_use') names.set(block.id, block.name);
    }
  }
  return names;
}

function assistantParts(blocks: readonly CoachContentBlock[]): Part[] {
  const parts: Part[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case 'text':
        parts.push({
          text: block.text,
          ...(block.thoughtSignature === undefined
            ? {}
            : { thoughtSignature: block.thoughtSignature }),
        });
        break;
      case 'thinking':
        parts.push({
          text: block.thinking,
          thought: true,
          ...(block.signature.length === 0 ? {} : { thoughtSignature: block.signature }),
        });
        break;
      case 'redacted_thinking':
        break;
      case 'tool_use':
        parts.push({
          functionCall: {
            id: block.id,
            name: block.name,
            args: isRecord(block.input) ? block.input : {},
          },
          ...(block.thoughtSignature === undefined
            ? {}
            : { thoughtSignature: block.thoughtSignature }),
        });
        break;
      case 'tool_result':
        break;
    }
  }
  return parts;
}

function userParts(
  blocks: readonly CoachContentBlock[],
  names: ReadonlyMap<string, string>,
): Part[] {
  const parts: Part[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case 'text':
        parts.push({ text: block.text });
        break;
      case 'tool_result': {
        const found = names.get(block.tool_use_id);
        const name = found === undefined || found.length === 0 ? 'tool' : found;
        const response =
          block.is_error === true ? { error: block.content } : { output: block.content };
        parts.push(createPartFromFunctionResponse(block.tool_use_id, name, response));
        break;
      }
      case 'thinking':
      case 'redacted_thinking':
      case 'tool_use':
        break;
    }
  }
  return parts;
}

/** Convert stored coach conversation messages to Gemini `Content` entries, keeping signatures. */
export function toGeminiCoachContents(messages: readonly CoachConversationMessage[]): Content[] {
  const names = toolNamesById(messages);
  const contents: Content[] = [];
  for (const message of messages) {
    const parts =
      message.role === 'assistant'
        ? assistantParts(message.content)
        : userParts(message.content, names);
    if (parts.length > 0) {
      contents.push({ role: message.role === 'assistant' ? 'model' : 'user', parts });
    }
  }
  return contents;
}

function toFunctionDeclarations(tools: readonly CoachModelTool[]): FunctionDeclaration[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parametersJsonSchema: toGeminiJsonSchema(tool.inputSchema),
  }));
}

async function executeTools(
  toolUses: readonly Extract<CoachContentBlock, { type: 'tool_use' }>[],
  tools: ReadonlyMap<string, CoachModelTool>,
): Promise<CoachContentBlock[]> {
  return Promise.all(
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
}

function isBlocked(reason: BlockedReason | undefined): boolean {
  return reason !== undefined && reason !== BlockedReason.BLOCKED_REASON_UNSPECIFIED;
}

interface FunctionCallPart {
  id: string;
  name: string;
  input: unknown;
  thoughtSignature?: string;
}

function cloneMessage(message: CoachModelMessage): CoachModelMessage {
  return { content: message.content.map(copyBlock), stopReason: message.stopReason };
}

/**
 * Create the Gemini-backed coach model. The loop stays hosted by Fuelstride: each iteration is a
 * streamed `generateContentStream` call with the same stable system prompt and tool declarations;
 * tool calls are validated and executed by the same `CoachModelTool` definitions, and Gemini
 * thought signatures are kept on the stored blocks so the model accepts the replayed history.
 */
export function createGeminiCoachModel(config: GeminiClientConfig): CoachModelClient {
  const model = resolveGeminiModel(config.model);
  const effort = resolveAiEffort(config.effort);

  return {
    model,
    effort,
    runTools(params: CoachModelParams): CoachModelRun {
      const sdk = createGeminiSdk(config);
      const declarations = toFunctionDeclarations(params.tools);
      const toolMap = new Map(params.tools.map((tool) => [tool.name, tool]));
      const history = copyMessages(params.messages);
      let lastMessage: CoachModelMessage = { content: [], stopReason: 'end_turn' };
      let callCounter = 0;

      const run: CoachModelRun = {
        async *[Symbol.asyncIterator]() {
          let iteration = 0;
          while (iteration < params.maxIterations) {
            iteration += 1;
            const contents = toGeminiCoachContents(history);
            const listeners: ((delta: string) => void)[] = [];
            const buffered: string[] = [];
            let finalPromise: Promise<CoachModelMessage> | undefined;

            const emitDelta = (delta: string): void => {
              if (delta.length === 0) return;
              if (listeners.length === 0) buffered.push(delta);
              else for (const listener of listeners) listener(delta);
            };

            const runRequest = async (): Promise<CoachModelMessage> => {
              let finishReason: string | undefined;
              let blocked = false;
              let thoughtText = '';
              let thoughtSignature: string | undefined;
              let text = '';
              let textSignature: string | undefined;
              const calls: FunctionCallPart[] = [];
              try {
                const stream = await sdk.models.generateContentStream({
                  model,
                  contents,
                  config: {
                    systemInstruction: params.system,
                    maxOutputTokens: params.maxTokens,
                    thinkingConfig: { thinkingLevel: geminiThinkingLevel(effort) },
                    ...(declarations.length === 0
                      ? {}
                      : { tools: [{ functionDeclarations: declarations }] }),
                    ...(params.signal === undefined ? {} : { abortSignal: params.signal }),
                  },
                });
                for await (const chunk of stream) {
                  if (isBlocked(chunk.promptFeedback?.blockReason)) blocked = true;
                  const candidate = chunk.candidates?.[0];
                  if (candidate?.finishReason !== undefined) finishReason = candidate.finishReason;
                  for (const part of candidate?.content?.parts ?? []) {
                    if (part.thought === true) {
                      if (typeof part.text === 'string') thoughtText += part.text;
                      if (part.thoughtSignature !== undefined) {
                        thoughtSignature = part.thoughtSignature;
                      }
                    } else if (part.functionCall !== undefined) {
                      const call = part.functionCall;
                      callCounter += 1;
                      const id = call.id ?? `gemini_call_${String(callCounter)}`;
                      calls.push({
                        id,
                        name: call.name ?? '',
                        input: call.args ?? {},
                        ...(part.thoughtSignature === undefined
                          ? {}
                          : { thoughtSignature: part.thoughtSignature }),
                      });
                    } else if (typeof part.text === 'string') {
                      text += part.text;
                      if (part.thoughtSignature !== undefined) {
                        textSignature = part.thoughtSignature;
                      }
                      emitDelta(part.text);
                    }
                  }
                }
              } catch (error) {
                const mapped = mapGeminiError(error);
                throw new CoachModelError(mapped.code, mapped.message, mapped.status);
              }

              const content: CoachContentBlock[] = [];
              if (thoughtText.length > 0 || thoughtSignature !== undefined) {
                content.push({
                  type: 'thinking',
                  thinking: thoughtText,
                  signature: thoughtSignature ?? '',
                });
              }
              if (text.length > 0) {
                content.push({
                  type: 'text',
                  text,
                  ...(textSignature === undefined ? {} : { thoughtSignature: textSignature }),
                });
              }
              for (const call of calls) {
                content.push({
                  type: 'tool_use',
                  id: call.id,
                  name: call.name,
                  input: call.input,
                  ...(call.thoughtSignature === undefined
                    ? {}
                    : { thoughtSignature: call.thoughtSignature }),
                });
              }

              if (blocked || isGeminiRefusalFinishReason(finishReason)) {
                return { content, stopReason: 'refusal' };
              }
              if (finishReason === FinishReason.MAX_TOKENS) {
                return { content, stopReason: 'max_tokens' };
              }
              if (finishReason !== FinishReason.STOP) {
                throw new CoachModelError(
                  'upstream_error',
                  'The coach reply stopped before it finished.',
                );
              }
              return { content, stopReason: calls.length > 0 ? 'tool_use' : 'end_turn' };
            };

            const stream: CoachModelStream = {
              onTextDelta(listener) {
                for (const delta of buffered.splice(0)) listener(delta);
                listeners.push(listener);
              },
              finalMessage() {
                finalPromise ??= runRequest();
                return finalPromise;
              },
            };
            yield stream;

            const message = await (finalPromise ?? stream.finalMessage());
            lastMessage = cloneMessage(message);
            history.push({ role: 'assistant', content: message.content.map(copyBlock) });

            const toolUses = message.content.filter(
              (block): block is Extract<CoachContentBlock, { type: 'tool_use' }> =>
                block.type === 'tool_use',
            );
            if (message.stopReason !== 'tool_use') break;
            if (iteration >= params.maxIterations) break;

            const results = await executeTools(toolUses, toolMap);
            history.push({ role: 'user', content: results });
          }
        },
        finalMessage() {
          return Promise.resolve(cloneMessage(lastMessage));
        },
        messages() {
          return Promise.resolve(copyMessages(history));
        },
      };
      return run;
    },
  };
}

/** Create the production coach agent backed by Gemini. */
export function createGeminiCoachAgent(config: GeminiClientConfig): CoachAgent {
  const model = createGeminiCoachModel(config);
  return {
    model: model.model,
    effort: model.effort,
    stream: (input: CoachTurnInput) => runCoachTurn(model, input),
  };
}
