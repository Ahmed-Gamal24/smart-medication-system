// Regenerate the offline map renderer from a pinned, licensed dependency; no CDN scripts at runtime.
import { readFile, writeFile } from 'node:fs/promises';
const root = new URL('../../', import.meta.url);
const js = await readFile(new URL('node_modules/leaflet/dist/leaflet.js', root), 'utf8');
const css = await readFile(new URL('node_modules/leaflet/dist/leaflet.css', root), 'utf8');
await writeFile(new URL('src/features/discovery/map/leaflet.json',root), JSON.stringify({js: js.replace(/\/\/# sourceMappingURL=.*$/m,''),css})+'\n');
await writeFile(new URL('src/features/discovery/map/Leaflet.LICENSE',root),await readFile(new URL('node_modules/leaflet/LICENSE',root)));
