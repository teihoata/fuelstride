/**
 * Development entry point for the Stats NZ national average price import. The implementation
 * lives in `src/statsNzPrices.ts` and `src/cli/import-stats-nz-prices.ts` so the production image,
 * which has compiled JavaScript and no dev tools, can run the same importer as
 * `node apps/api/dist/cli/import-stats-nz-prices.js`.
 */
import { pathToFileURL } from 'node:url';

import { main } from '../src/cli/import-stats-nz-prices.js';

export * from '../src/statsNzPrices.js';

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntrypoint) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
