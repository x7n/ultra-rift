import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { equipmentConfig } from './equipment-config.mjs';
import { mapConfig } from './map-config.mjs';
import { resolve, sep } from 'node:path';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', png: 'image/png' };

export function createGameServer({
  mapDirectory = resolve(root, 'src/content/custom-maps'),
  equipmentDirectory = resolve(root, 'src/content/custom-equipment')
} = {}) {
  return createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname === '/api/maps' || pathname === '/api/equipment') {
        try {
          return pathname === '/api/maps'
            ? await mapConfig(request, response, { directory: mapDirectory, equipmentDirectory })
            : await equipmentConfig(request, response, equipmentDirectory);
        } catch (error) {
          console.error(error);
          return response.writeHead(500, { 'Content-Type': 'application/json' })
            .end(JSON.stringify({ error: 'Could not access game configuration.' }));
        }
      }
      const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
      const type = types[file.split('.').at(-1)];
      if (!file.startsWith(root + sep) || !type) throw new Error('Unknown file');
      const body = await readFile(file);
      response.writeHead(200, { 'Content-Type': type });
      response.end(body);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4173);
  createGameServer().listen(port, '127.0.0.1', () => console.log('Ultra Rift at http://127.0.0.1:' + port));
}
