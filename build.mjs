import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { readConfigs } from './config-store.mjs';
import { equipmentId } from './equipment-config.mjs';
import { mapId } from './map-config.mjs';

const maps = await readConfigs('src/content/custom-maps', mapId);
const equipment = await readConfigs('src/content/custom-equipment', equipmentId);
const html = await readFile('index.html', 'utf8');

await rm('dist', { recursive: true, force: true });
await mkdir('dist/src', { recursive: true });
await writeFile('dist/index.html', html.replace(/<a class="action-link" href="\.\/(map|equipment)-editor\.html">[^<]*<\/a>/g, ''));
await cp('style.css', 'dist/style.css');
await cp('assets', 'dist/assets', { recursive: true, filter: path => !path.split('/').some(part => part.startsWith('.')) });
for (const name of ['main', 'game', 'render', 'content', 'equipment', 'map-layout']) {
  await cp('src/' + name + '.js', 'dist/src/' + name + '.js');
}
await cp('src/content', 'dist/src/content', {
  recursive: true,
  filter: (path) => !path.includes('/custom-') && !path.includes('/.')
});

// Replace the editor API client with a read-only snapshot for Pages.
await writeFile('dist/src/custom-content.js', [
  'export const fetchMaps = async () => ' + JSON.stringify(maps) + ';',
  'export const fetchEquipment = async () => ' + JSON.stringify(equipment) + ';',
  ''
].join('\n'));
