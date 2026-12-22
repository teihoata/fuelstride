import type { TrainingPlan } from '@fuelstride/core';
import type { Logger } from 'pino';

import type { AiService } from '../ai/service.js';
import type { FetchLike } from '../auth/google.js';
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
  googleFetch: FetchLike;
  ai: AiService;
  readActivePlan: ActivePlanReader;
  adapters: ProviderAdapterRegistry;
}
