/**
 * CLI for importing Stats NZ national average grocery prices. It works from the TypeScript source
 * with `npm run prices:import --workspace=@fuelstride/api -- <file>` and in the production
 * container as `node apps/api/dist/cli/import-stats-nz-prices.js <file>`.
 *
 * Pass `-` as the file to read stdin and `--dry-run` to parse and report what would be imported
 * without connecting to the database or changing anything.
 */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

import { createPostgresDatabase } from '../db/client.js';
import {
  importNationalAveragePrices,
  parseStatsNzPricesReport,
  type SkippedPriceRow,
} from '../statsNzPrices.js';

export interface CliIo {
  log: (message: string) => void;
  error: (message: string) => void;
}

const defaultIo: CliIo = {
  log: (message) => {
    console.log(message);
  },
  error: (message) => {
    console.error(message);
  },
};

const USAGE =
  'Usage: node apps/api/dist/cli/import-stats-nz-prices.js <stats-nz-prices.csv|-> [--dry-run]';

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  const stdin = process.stdin as AsyncIterable<Buffer | string>;
  for await (const chunk of stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function formatSkipped(skip: SkippedPriceRow): string {
  const details = [skip.month, skip.quantity].filter((part) => part !== undefined && part !== '');
  const suffix = details.length === 0 ? '' : ` [${details.join(', ')}]`;
  return `Skipped ${skip.item}${suffix}: ${skip.reason}`;
}

export async function main(argv: readonly string[], io: CliIo = defaultIo): Promise<void> {
  if (argv.includes('--help') || argv.includes('-h')) {
    io.log(USAGE);
    return;
  }
  const flags = argv.filter((arg) => arg.startsWith('--'));
  const unknown = flags.filter((flag) => flag !== '--dry-run');
  if (unknown.length > 0) {
    throw new Error(`Unknown option ${unknown[0] ?? ''}. ${USAGE}`);
  }
  const files = argv.filter((arg) => !arg.startsWith('--'));
  const file = files[0];
  if (files.length !== 1 || file === undefined || file.length === 0) {
    throw new Error(USAGE);
  }
  const dryRun = flags.includes('--dry-run');
  const text = file === '-' ? await readStdin() : await readFile(file, 'utf8');
  const parsed = parseStatsNzPricesReport(text);
  for (const skip of parsed.skipped) {
    io.log(formatSkipped(skip));
  }
  if (parsed.skipped.length > 0) {
    io.log(`Skipped ${String(parsed.skipped.length)} rows.`);
  }
  if (parsed.prices.length === 0) {
    io.log('No price averages found in the CSV.');
    return;
  }
  const itemCount = new Set(parsed.prices.map((price) => price.name)).size;
  if (dryRun) {
    io.log(
      `Dry run: parsed ${String(parsed.prices.length)} national average prices for ${String(itemCount)} items from ${file}. No database changes made.`,
    );
    return;
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || !/^postgres(?:ql)?:\/\//.test(databaseUrl)) {
    throw new Error('DATABASE_URL must be set to a postgres:// URL');
  }
  const database = createPostgresDatabase(databaseUrl);
  try {
    await database.migrate();
    const imported = await importNationalAveragePrices(database.db, parsed.prices);
    io.log(
      `Imported ${String(imported)} Stats NZ national average prices for ${String(itemCount)} items from ${file} (${String(parsed.skipped.length)} rows skipped).`,
    );
  } finally {
    await database.close();
  }
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntrypoint) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    defaultIo.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
