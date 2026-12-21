import Anthropic from '@anthropic-ai/sdk';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import type {
  BetaContentBlock,
  BetaContentBlockParam,
  BetaMessage,
  BetaMessageParam,
  BetaToolResultBlockParam,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';

import type { AiClientConfig } from '../client.js';
import { resolveAiEffort, resolveAiModel } from '../model.js';
import type { CoachContentBlock, CoachConversationMessage } from './conversation.js';
import type {
  CoachModelClient,
  CoachModelMessage,
  CoachModelParams,
  CoachModelRun,
  CoachModelStream,
} from './model.js';

interface BetaMessageStreamLike {
  on(event: 'text', listener: (textDelta: string) => void): unknown;
  finalMessage(): Promise<BetaMessage>;
}

function toSdkBlock(block: CoachContentBlock): BetaContentBlockParam {
  switch (block.type) {
    case 'text':
      return { type: 'text', text: block.text };
    case 'thinking':
      return { type: 'thinking', thinking: block.thinking, signature: block.signature };
    case 'redacted_thinking':
      return { type: 'redacted_thinking', data: block.data };
    case 'tool_use':
      return { type: 'tool_use', id: block.id, name: block.name, input: block.input };
    case 'tool_result':
      return {
        type: 'tool_result',
        tool_use_id: block.tool_use_id,
        content: block.content,
        ...(block.is_error === true ? { is_error: true } : {}),
      };
  }
}

function toSdkMessages(messages: readonly CoachConversationMessage[]): BetaMessageParam[] {
  return messages.map((message): BetaMessageParam => ({
    role: message.role,
    content: message.content.map(toSdkBlock),
  }));
}

function resultContentToString(content: BetaToolResultBlockParam['content']): string {
  return typeof content === 'string' ? content : '';
}

function fromSdkBlock(block: BetaContentBlock): CoachContentBlock {
  switch (block.type) {
    case 'text':
      return { type: 'text', text: block.text };
    case 'thinking':
      return { type: 'thinking', thinking: block.thinking, signature: block.signature };
    case 'redacted_thinking':
      return { type: 'redacted_thinking', data: block.data };
    case 'tool_use':
      return { type: 'tool_use', id: block.id, name: block.name, input: block.input };
    default:
      return { type: 'text', text: '' };
  }
}

function fromSdkMessage(message: BetaMessage): CoachModelMessage {
  return {
    content: message.content.map(fromSdkBlock),
    stopReason: message.stop_reason ?? 'end_turn',
  };
}

function fromSdkHistory(messages: readonly BetaMessageParam[]): CoachConversationMessage[] {
  const result: CoachConversationMessage[] = [];
  for (const message of messages) {
    if (message.role === 'system') continue;
    const content: CoachContentBlock[] = [];
    for (const block of Array.isArray(message.content) ? message.content : []) {
      switch (block.type) {
        case 'text':
          content.push({ type: 'text', text: block.text });
          break;
        case 'thinking':
          content.push({
            type: 'thinking',
            thinking: block.thinking,
            signature: block.signature,
          });
          break;
        case 'redacted_thinking':
          content.push({ type: 'redacted_thinking', data: block.data });
          break;
        case 'tool_use':
          content.push({ type: 'tool_use', id: block.id, name: block.name, input: block.input });
          break;
        case 'tool_result':
          content.push({
            type: 'tool_result',
            tool_use_id: block.tool_use_id,
            content: resultContentToString(block.content),
            ...(block.is_error === true ? { is_error: true as const } : {}),
          });
          break;
        default:
          break;
      }
    }
    result.push({ role: message.role, content });
  }
  return result;
}

function wrapStream(source: BetaMessageStreamLike): CoachModelStream {
  return {
    onTextDelta(listener) {
      source.on('text', listener);
    },
    async finalMessage() {
      return fromSdkMessage(await source.finalMessage());
    },
  };
}

/**
 * Create the real coach model backed by the Claude SDK's `client.beta.messages.toolRunner` and
 * `betaZodTool` tools. The full conversation is sent on every request (`thread: false`), so no
 * state is held on Anthropic's side or in memory between requests. The stable system prompt
 * carries an ephemeral cache breakpoint, and effort is set explicitly through `output_config`.
 */
export function createSdkCoachModel(config: AiClientConfig): CoachModelClient {
  const model = resolveAiModel(config.model);
  const effort = resolveAiEffort(config.effort);
  const sdk = new Anthropic({
    apiKey: config.apiKey,
    ...(config.maxRetries === undefined ? {} : { maxRetries: config.maxRetries }),
    ...(config.fetch === undefined ? {} : { fetch: config.fetch }),
  });

  return {
    model,
    effort,
    runTools(params: CoachModelParams): CoachModelRun {
      const tools = params.tools.map((tool) =>
        betaZodTool({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          run: (args: unknown) => tool.run(args),
        }),
      );
      const runner = sdk.beta.messages.toolRunner(
        {
          model,
          max_tokens: params.maxTokens,
          output_config: { effort },
          system: [
            {
              type: 'text',
              text: params.system,
              cache_control: { type: 'ephemeral' },
            },
          ],
          tools,
          messages: toSdkMessages(params.messages),
          stream: true,
          max_iterations: params.maxIterations,
          thread: false,
        },
        params.signal === undefined ? undefined : { signal: params.signal },
      );

      const iterator = runner[Symbol.asyncIterator]();
      const run: CoachModelRun = {
        async *[Symbol.asyncIterator]() {
          for (;;) {
            const next = await iterator.next();
            if (next.done === true) break;
            yield wrapStream(next.value);
          }
        },
        async finalMessage() {
          return fromSdkMessage(await runner.done());
        },
        async messages() {
          await runner.done();
          return fromSdkHistory(runner.params.messages);
        },
      };
      return run;
    },
  };
}
