import type { Logger } from 'pino';

import type { Config } from '../config.js';
import type { Database } from '../db/client.js';
import type { EmailSender } from '../email.js';

export interface AppDeps {
  config: Config;
  logger: Logger;
  db: Database;
  now: () => Date;
  emailSender: EmailSender | null;
}
