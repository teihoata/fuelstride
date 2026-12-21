import type { AiClient, CoachAgent } from '@fuelstride/ai';
import type { TrainingPlan } from '@fuelstride/core';
import type { Logger } from 'pino';

import type { Config } from '../config.js';
import type { Database } from '../db/client.js';
import type { EmailSender } from '../email.js';
import type { ProviderAdapterRegistry } from '../jobs/sync/providers.js';

export type ActivePlanReader = (userId: string) => Promise<TrainingPlan | null>;

export interface AppDeps {
  config: Config;
  logger: Logger;
  db: Database;
  now: () => Date;
  emailSender: EmailSender | null;
  aiClient: AiClient | null;
  coachAgent: CoachAgent | null;
  readActivePlan: ActivePlanReader;
  adapters: ProviderAdapterRegistry;
}
