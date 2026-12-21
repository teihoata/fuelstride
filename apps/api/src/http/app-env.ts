import type { Logger } from 'pino';

export interface SessionUser {
  id: string;
  email: string;
  createdAt: Date;
}

export interface AppVariables {
  requestId: string;
  logger: Logger;
  user: SessionUser | undefined;
}

export interface AppEnv {
  Variables: AppVariables;
}
