import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderGeneratedFiles } from '../design/dist/index.js';

const root = new URL('..', import.meta.url);
const checkOnly = process.argv.includes('--check');

let stale = 0;
for (const file of renderGeneratedFiles()) {
  const target = fileURLToPath(new URL(file.path, root));
  if (checkOnly) {
    const current = await readFile(target, 'utf8').catch(() => '');
    if (current !== file.content) {
      console.error(`tokens: ${file.path} is out of date; run npm run tokens`);
      stale += 1;
    }
  } else {
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, file.content, 'utf8');
    console.log(`tokens: wrote ${file.path}`);
  }
}

if (stale > 0) {
  process.exitCode = 1;
}
