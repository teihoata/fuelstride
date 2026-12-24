/**
 * A local server filled with the realistic person, for trying the apps against. Everything is
 * invented and held in memory: no Postgres, no Garmin, and no email is sent. See docs/RUNBOOK.md.
 */
import { localDateInTimeZone } from '@fuelstride/core';
import { resolveGeminiModel } from '@fuelstride/ai';

import { fillContent } from './content.js';
import { createLogger } from '../../src/logger.js';
import { startServer } from '../../src/start.js';
import { PERSON_EMAIL, PERSON_PROFILE } from './person.js';
import { createWorld } from './world.js';

const now = new Date();
const world = await createWorld({ now: now.toISOString() });
await fillContent(world, localDateInTimeZone(now.toISOString(), PERSON_PROFILE.timeZone));
// From here the clock is the real one.
world.clock.set(Date.now());
const tick = setInterval(() => {
  world.clock.set(Date.now());
}, 1000);

const geminiApiKey = process.env.GEMINI_API_KEY;
const logger = createLogger('info');
const running = await startServer({
  config: {
    ...world.harness.config,
    host: process.env.HOST ?? '127.0.0.1',
    port: Number(process.env.PORT ?? 8787),
    logLevel: 'info',
    aiProvider: 'gemini',
    geminiApiKey,
    geminiModel: resolveGeminiModel(process.env.FUELSTRIDE_GEMINI_MODEL),
    rateLimits: { ...world.harness.config.rateLimits, userMax: 1000, ipMax: 1000, authMax: 100 },
    warnings: [],
  },
  logger,
  database: {
    db: world.harness.db,
    migrate: () => Promise.resolve(),
    close: world.harness.destroy,
  },
  adapters: { garmin: world.adapter },
});
logger.info(
  `Sign in as ${PERSON_EMAIL}; the code appears in this log. AI is ${
    geminiApiKey === undefined ? 'off (run with GEMINI_API_KEY to turn it on)' : 'on (Gemini)'
  }.`,
);

const stop = (): void => {
  clearInterval(tick);
  void running.close().then(() => {
    process.exit(0);
  });
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
