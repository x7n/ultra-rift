import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { configRequest } from './config-store.mjs';
import { equipmentKinds, equipmentModifiers } from './src/equipment.js';

export const equipmentId = /^gear-[a-f0-9-]{36}$/;

export function equipmentConfig(request, response, directory) {
  return configRequest(request, response, {
    directory,
    idPattern: equipmentId,
    async validate({ id, item }) {
      if (typeof item?.name !== 'string' || !item.name.trim() || item.name.length > 100) {
        throw new Error('Enter an equipment name.');
      }
      if (!Object.hasOwn(equipmentKinds, item.kind)) throw new Error('Choose an equipment type.');
      const existing = await readFile(join(directory, id + '.json'), 'utf8').catch(error => {
        if (error.code === 'ENOENT') return null;
        throw error;
      });
      if (existing && JSON.parse(existing).item.kind !== item.kind) {
        throw new Error('Equipment type is fixed after the item is created.');
      }
      for (const [key, { label, min, max }] of Object.entries(equipmentModifiers)) {
        if (!Number.isInteger(item[key]) || item[key] < min || item[key] > max) {
          throw new Error(`${label} must be a whole number from ${min} to ${max}.`);
        }
      }
    }
  });
}
