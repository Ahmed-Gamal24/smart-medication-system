// Creates a disposable browser review of real RN screens. Never modifies application sources.
import { cp, mkdtemp, readFile, writeFile, symlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const directory = await mkdtemp('/tmp/smart-medication-native-ui-');
const excluded = new Set([
  'node_modules',
  'android',
  'ios',
  'artifacts',
  'dist-preview',
  '.expo',
  '.preview-signing',
]);
await cp(root, directory, {
  recursive: true,
  filter: (source) => {
    const relative = path.relative(root, source);
    return (
      !excluded.has(relative.split(path.sep)[0]) && !path.basename(relative).startsWith('.env')
    );
  },
});
await symlink(path.join(root, 'node_modules'), path.join(directory, 'node_modules'), 'dir');
const index = await readFile(path.join(directory, 'index.ts'), 'utf8');
await writeFile(
  path.join(directory, 'index.ts'),
  "import './scripts/ui-review/fixture';\n" + index,
);
await writeFile(
  path.join(directory, 'src/platform/storage.ts'),
  `import { seed } from '../../scripts/ui-review/fixture';
const persisted=(key: string)=>key.startsWith('offline-care-');
export const privateStorage = {
 get: async (key: string) => seed.get(key) ?? (persisted(key) ? sessionStorage.getItem('dawak-review:'+key) : null),
 set: async (key: string,value: string) => {seed.set(key,value);if(persisted(key))sessionStorage.setItem('dawak-review:'+key,value);},
 remove: async (key: string) => {seed.delete(key);if(persisted(key))sessionStorage.removeItem('dawak-review:'+key);}
};\n`,
);
await writeFile(
  path.join(directory, 'metro.config.js'),
  `const { getDefaultConfig }=require('expo/metro-config'); const config=getDefaultConfig(__dirname); config.watchFolders=[${JSON.stringify(root)}]; module.exports=config;\n`,
);
await writeFile(
  path.join(root, '../.local-build/mobile-v1-ui-workspace.json'),
  JSON.stringify({ directory }),
).catch(() => {});
console.log(directory);
