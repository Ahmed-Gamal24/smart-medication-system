// One source of truth; the packaged copy also makes selection available offline.
import { readFile, writeFile } from 'node:fs/promises';
const source = new URL(
  '../../../src/main/resources/reference-data/egypt-care.json',
  import.meta.url,
);
const target = new URL('../../src/reference/egypt-care.json', import.meta.url);
const data = await readFile(source, 'utf8');
if (process.argv.includes('--check')) {
  if (data !== (await readFile(target, 'utf8')))
    throw new Error(
      'Run node scripts/reference/sync-catalog.mjs in mobile after editing the canonical catalogue.',
    );
} else await writeFile(target, data);
