/**
 * The server the iPhone's live UI tests run against: the real API over in-memory databases, holding
 * three invented people (half a year, two weeks, nothing). Test-only: it lives in `test/`, is never
 * built into the image, listens on this machine only, and its `/__live` routes hand out sign-in
 * codes and make it fail on request. See docs/RUNBOOK.md.
 */
import { serve, type HttpBindings } from '@hono/node-server';
import { localDateInTimeZone, type Recipe } from '@fuelstride/core';

import { fillContent } from './content.js';
import { PERSON_EMAIL, PERSON_PROFILE } from './person.js';
import { createStandInAi, createStandInCoach, type StandInLibrary } from './stand-in-ai.js';
import { createWorld, type World } from './world.js';

const WORLDS = { full: 180, weeks: 14, empty: 0 } as const;
type WorldName = keyof typeof WORLDS;
const FAULTS = ['none', 'slow', 'error', 'down'] as const;
type Fault = (typeof FAULTS)[number];
const SLOW_MS = 4_000;

const library: StandInLibrary = { recipes: [] };
const ai = createStandInAi(library);
const coach = createStandInCoach();

async function build(name: WorldName): Promise<World> {
  const now = new Date();
  const days = WORLDS[name];
  const world = await createWorld({
    now: now.toISOString(),
    days,
    ...(days === 0 ? { garmin: false, appleHealth: false } : {}),
    coachAgent: coach,
    aiKeyVerifier: (_provider, apiKey) =>
      Promise.resolve(
        apiKey.includes('wrong') ? { ok: false, reason: 'invalid_key' } : { ok: true },
      ),
    aiFactory: { createClient: () => ai, createCoach: () => coach },
  });
  library.recipes = (await world.get<{ items: Recipe[] }>('/v1/recipes?limit=100')).items;
  if (name === 'full') {
    await fillContent(world, localDateInTimeZone(now.toISOString(), PERSON_PROFILE.timeZone));
  }
  // Every later model call, from a job or the coach, goes to the stand-in.
  world.ai.completeStructured = (request) => ai.completeStructured(request);
  world.clock.set(Date.now());
  return world;
}

const worlds = new Map<WorldName, World>();
for (const name of Object.keys(WORLDS) as WorldName[]) worlds.set(name, await build(name));

let current: WorldName = 'full';
let fault: Fault = 'none';

const world = (): World => {
  const found = worlds.get(current);
  if (found === undefined) throw new Error(`No world ${current}`);
  return found;
};

let working = false;
const tick = setInterval(() => {
  for (const item of worlds.values()) item.clock.set(Date.now());
  if (working) return;
  working = true;
  void world()
    .runJobs()
    .catch((error: unknown) => {
      process.stderr.write(`job failed: ${String(error)}\n`);
    })
    .finally(() => {
      working = false;
    });
}, 500);

async function control(url: URL): Promise<Response> {
  if (url.pathname === '/__live/code') {
    return Response.json({ code: world().harness.email.lastCodeFor(PERSON_EMAIL) });
  }
  if (url.pathname === '/__live/set') {
    const wanted = url.searchParams.get('world');
    const failure = url.searchParams.get('fault');
    if (wanted !== null && wanted in WORLDS) {
      current = wanted as WorldName;
      // A world is used once per run; a fresh one starts from the same invented history.
      if (url.searchParams.get('fresh') === '1') {
        worlds.set(current, await build(current));
      }
    }
    if (FAULTS.includes(failure as Fault)) fault = failure as Fault;
  }
  return Response.json({ world: current, fault });
}

const port = Number(process.env.PORT ?? 8787);
const server = serve(
  {
    port,
    hostname: '127.0.0.1',
    fetch: async (request: Request, env) => {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/__live/')) return control(url);
      if (fault === 'down') {
        (env as HttpBindings).incoming.socket.destroy();
        return new Response(null, { status: 503 });
      }
      if (fault === 'slow') await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
      if (fault === 'error' && !url.pathname.startsWith('/v1/auth/')) {
        return Response.json(
          { error: { code: 'internal_error', message: 'Something went wrong.' } },
          { status: 500 },
        );
      }
      const response = await world().harness.app.fetch(request);
      process.stdout.write(`${request.method} ${url.pathname} ${String(response.status)}\n`);
      return response;
    },
  },
  () => {
    process.stdout.write(`Live test server on http://127.0.0.1:${String(port)}\n`);
  },
);

const stop = (): void => {
  clearInterval(tick);
  server.close();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
