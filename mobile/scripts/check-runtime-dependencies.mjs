import { readdir, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const folder = resolve(
  process.argv[2] || fileURLToPath(new URL('../dist-preview', import.meta.url)),
);
const maps = [];
async function visit(path) {
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) await visit(child);
    else if (entry.name.endsWith('.map')) maps.push(child);
  }
}
await visit(folder);
if (!maps.length)
  throw new Error(
    'No source maps found. Export with --source-maps before checking runtime dependencies.',
  );
const blocked = ['node-forge', 'braces'];
let sources = 0;
function inspect(map) {
  for (const section of map.sections || []) inspect(section.map);
  for (const source of map.sources || []) {
    sources++;
    const normalized = source.replaceAll('\\', '/');
    for (const dependency of blocked)
      if (
        normalized.includes('/node_modules/' + dependency + '/') ||
        normalized.startsWith('node_modules/' + dependency + '/')
      )
        throw new Error(
          `Build-tool advisory package ${dependency} is present in a shipped runtime source map.`,
        );
  }
}
for (const path of maps) inspect(JSON.parse(await readFile(path, 'utf8')));
if (!sources) throw new Error('Source maps contain no module sources.');
console.log(
  `Runtime dependency evidence passed: ${sources} source entries inspected; node-forge and braces are absent. Build-tool advisories remain open.`,
);
