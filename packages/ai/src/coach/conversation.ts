/**
 * Conversation state for the coach. The API stores and returns these full content blocks between
 * requests (`docs/PLAN.md` T17, T23); the coach never keeps history in memory.
 */
export type CoachMessageRole = 'user' | 'assistant';

export type CoachContentBlock =
  | { type: 'text'; text: string; thoughtSignature?: string }
  | { type: 'thinking'; thinking: string; signature: string }
  | { type: 'redacted_thinking'; data: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown; thoughtSignature?: string }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: true };

export interface CoachConversationMessage {
  role: CoachMessageRole;
  content: CoachContentBlock[];
}

export interface CoachConversation {
  messages: CoachConversationMessage[];
}

function copyBlock(block: CoachContentBlock): CoachContentBlock {
  return { ...block };
}

export function copyConversation(conversation?: CoachConversation): CoachConversationMessage[] {
  return (conversation?.messages ?? []).map((message) => ({
    role: message.role,
    content: message.content.map(copyBlock),
  }));
}

/**
 * Add a user turn to the history. If the previous turn was also a user message (for example after
 * an earlier refusal or API error), its blocks are kept and the new blocks are combined into that
 * turn so the model always receives alternating roles.
 */
export function appendUserTurn(
  messages: readonly CoachConversationMessage[],
  userMessage: CoachConversationMessage,
): CoachConversationMessage[] {
  const result = messages.map((message) => ({
    role: message.role,
    content: message.content.map(copyBlock),
  }));
  const last = result.at(-1);
  if (last?.role === 'user') {
    result[result.length - 1] = {
      role: 'user',
      content: [...last.content, ...userMessage.content.map(copyBlock)],
    };
    return result;
  }
  result.push({
    role: 'user',
    content: userMessage.content.map(copyBlock),
  });
  return result;
}

export function textOfContent(content: readonly CoachContentBlock[]): string {
  return content
    .filter((block): block is Extract<CoachContentBlock, { type: 'text' }> => block.type === 'text')
    .map((block) => block.text)
    .join('');
}
