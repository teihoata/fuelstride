import { readFileSync } from 'node:fs';

import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { decodeFileBase64 } from '../src/routes/imports.js';
import { createDataJobHandlers } from '../src/data/jobs.js';
import { jobs, workouts } from '../src/db/schema.js';
import { JobRunner } from '../src/jobs/runner.js';
import {
  apiRequest,
  createHarness,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

const gpxBytes = readFileSync(
  new URL('../../../packages/connectors/test/files/fixtures/sample.gpx', import.meta.url),
);
const gpxBase64 = gpxBytes.toString('base64');

describe('POST /v1/imports/file', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  function makeRunner(): JobRunner {
    return new JobRunner({
      db: harness.db,
      logger: harness.logger,
      handlers: createDataJobHandlers(harness.db),
      now: harness.clock.now,
    });
  }

  it('parses a GPX file into a queued import job that stores the workout idempotently', async () => {
    const response = await apiRequest(harness.app, '/v1/imports/file', {
      method: 'POST',
      token: user.accessToken,
      body: { filename: 'morning-run.gpx', format: 'gpx', contentBase64: gpxBase64 },
    });
    expect(response.status).toBe(202);
    const body = await readJson<{ jobId: string }>(response);

    const queued = await harness.db.select().from(jobs).where(eq(jobs.id, body.jobId));
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ kind: 'import_file', status: 'queued', userId: user.userId });

    const runner = makeRunner();
    const finished = await runner.processNext();
    expect(finished?.id).toBe(body.jobId);
    expect(finished?.status).toBe('succeeded');
    expect(finished?.result).toEqual({ workouts: 1 });

    const stored = await harness.db.select().from(workouts);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      userId: user.userId,
      source: 'file_import',
      sport: 'run',
    });
    expect(stored[0]?.sourceRecordId.startsWith('file:')).toBe(true);

    const repeat = await apiRequest(harness.app, '/v1/imports/file', {
      method: 'POST',
      token: user.accessToken,
      body: { filename: 'renamed.gpx', format: 'gpx', contentBase64: gpxBase64 },
    });
    expect(repeat.status).toBe(202);
    const repeatBody = await readJson<{ jobId: string }>(repeat);
    const repeatFinished = await runner.processNext();
    expect(repeatFinished?.id).toBe(repeatBody.jobId);
    expect(repeatFinished?.status).toBe('succeeded');
    const afterRepeat = await harness.db.select().from(workouts);
    expect(afterRepeat).toHaveLength(1);
    expect(afterRepeat[0]?.id).toBe(stored[0]?.id);
  });

  it('rejects malformed, unsupported and mismatched files with typed errors', async () => {
    const unsupported = await apiRequest(harness.app, '/v1/imports/file', {
      method: 'POST',
      token: user.accessToken,
      body: {
        filename: 'notes.gpx',
        format: 'gpx',
        contentBase64: Buffer.from('<activity />').toString('base64'),
      },
    });
    expect(unsupported.status).toBe(415);
    expect((await readJson<ErrorBody>(unsupported)).error.code).toBe('unsupported_media_type');

    const malformed = await apiRequest(harness.app, '/v1/imports/file', {
      method: 'POST',
      token: user.accessToken,
      body: {
        filename: 'broken.gpx',
        format: 'gpx',
        contentBase64: Buffer.from('<gpx><trk>').toString('base64'),
      },
    });
    expect(malformed.status).toBe(400);
    expect((await readJson<ErrorBody>(malformed)).error.code).toBe('validation_error');

    const mismatched = await apiRequest(harness.app, '/v1/imports/file', {
      method: 'POST',
      token: user.accessToken,
      body: { filename: 'run.tcx', format: 'tcx', contentBase64: gpxBase64 },
    });
    expect(mismatched.status).toBe(415);
    expect((await readJson<ErrorBody>(mismatched)).error.code).toBe('unsupported_media_type');

    const badBase64 = await apiRequest(harness.app, '/v1/imports/file', {
      method: 'POST',
      token: user.accessToken,
      body: { filename: 'run.gpx', format: 'gpx', contentBase64: 'not base64!' },
    });
    expect(badBase64.status).toBe(400);
    expect((await readJson<ErrorBody>(badBase64)).error.code).toBe('validation_error');

    const badBody = await apiRequest(harness.app, '/v1/imports/file', {
      method: 'POST',
      token: user.accessToken,
      body: { filename: 'run.json', format: 'json', contentBase64: gpxBase64 },
    });
    expect(badBody.status).toBe(400);

    const stored = await harness.db.select().from(jobs);
    expect(stored).toHaveLength(0);
  });

  it('rejects files over 25 MiB before decoding and validates base64', () => {
    expect(() => decodeFileBase64('')).toThrow(/base64/);
    expect(() => decodeFileBase64('a')).toThrow(/base64/);
    const huge = Buffer.alloc(25 * 1024 * 1024 + 1).toString('base64');
    expect(() => decodeFileBase64(huge)).toThrow(/larger than/);
  });

  it('requires auth', async () => {
    const response = await apiRequest(harness.app, '/v1/imports/file', {
      method: 'POST',
      body: { filename: 'run.gpx', format: 'gpx', contentBase64: gpxBase64 },
    });
    expect(response.status).toBe(401);
  });
});
