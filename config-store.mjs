import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export async function readConfigs(directory, idPattern) {
  const files = await readdir(directory).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  return Promise.all(files.sort().filter(file => file.endsWith('.json') && idPattern.test(file.slice(0, -5)))
    .map(async file => JSON.parse(await readFile(join(directory, file), 'utf8'))));
}

export async function configRequest(request, response, { directory, idPattern, validate }) {
  const reply = (status, body) => response.writeHead(status, {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store'
  }).end(JSON.stringify(body));

  if (request.method === 'GET') return reply(200, await readConfigs(directory, idPattern));
  if (request.method !== 'PUT') return reply(405, { error: 'Method not allowed.' });
  if (request.headers['content-type'] !== 'application/json') return reply(415, { error: 'Expected JSON.' });

  let body = '';
  for await (const chunk of request.setEncoding('utf8')) {
    body += chunk;
    if (body.length > 1048576) {
      reply(413, { error: 'Configuration is too large.' });
      return;
    }
  }
  let config;
  try {
    config = JSON.parse(body);
    if (typeof config?.id !== 'string' || !idPattern.test(config.id)) throw new Error('Invalid configuration ID.');
    await validate(config);
  } catch (error) {
    return reply(400, { error: error.message });
  }

  await mkdir(directory, { recursive: true });
  const temporary = join(directory, randomUUID() + '.tmp');
  try {
    await writeFile(temporary, JSON.stringify(config, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, join(directory, config.id + '.json'));
  } finally {
    await rm(temporary, { force: true });
  }
  return reply(200, config);
}
