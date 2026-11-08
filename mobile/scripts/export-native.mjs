import { spawnSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await rm(path.join(root, 'dist-preview'), { recursive: true, force: true });
for (const platform of ['android', 'ios']) {
  const result = spawnSync(
    process.execPath,
    [
      path.join(root, 'node_modules/expo/bin/cli'),
      'export',
      '--platform',
      platform,
      '--source-maps',
      '--max-workers',
      '2',
      '--output-dir',
      path.join(root, 'dist-preview', platform),
    ],
    { cwd: root, env: process.env, stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
