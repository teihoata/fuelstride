import { pino, type Logger } from 'pino';

import type { LogLevel } from './config.js';

/** The API's JSON logger. Request logging with a request id is added by the API foundation. */
export function createLogger(level: LogLevel): Logger {
  return pino({ level, name: 'fuelstride-api' });
}
