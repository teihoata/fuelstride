import { z } from 'zod';

import { IsoDateTime, NonEmptyString } from '../schemas/primitives.js';

export const AI_PROVIDERS = ['anthropic', 'gemini'] as const;
export const AiProviderSchema = z.enum(AI_PROVIDERS);
export type AiProvider = z.infer<typeof AiProviderSchema>;

export const AI_KEY_SOURCES = ['personal', 'operator', 'none'] as const;
export const AiKeySourceSchema = z.enum(AI_KEY_SOURCES);
export type AiKeySource = z.infer<typeof AiKeySourceSchema>;

export const AiSettingsResponseSchema = z.strictObject({
  provider: AiProviderSchema.nullable(),
  keySet: z.boolean(),
  keyHint: NonEmptyString.nullable(),
  source: AiKeySourceSchema,
  updatedAt: IsoDateTime.nullable(),
});
export type AiSettingsResponse = z.infer<typeof AiSettingsResponseSchema>;

export const UpdateAiSettingsBodySchema = z.strictObject({
  provider: AiProviderSchema,
  apiKey: NonEmptyString,
});
export type UpdateAiSettingsBody = z.infer<typeof UpdateAiSettingsBodySchema>;
