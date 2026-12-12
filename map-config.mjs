import { configRequest, readConfigs } from './config-store.mjs';
import { equipmentId } from './equipment-config.mjs';
import { base } from './src/content.js';
import { dimensions, interior, maxMapSize, minMapSize, objectTypes } from './src/map-layout.js';

export const mapId = /^custom-[a-f0-9-]{36}$/;
const objectId = /^object-[a-f0-9-]{36}$/;

function validate(config, available, equipment) {
  const { id, map, objectives } = config ?? {};
  const validText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 100;
  if (typeof id !== 'string' || !mapId.test(id) || !validText(map?.name)
    || typeof map.time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(map.time)) {
    throw new Error('Enter a map name and a valid time.');
  }

  if (!dimensions(map).every(size => Number.isInteger(size) && size >= minMapSize && size <= maxMapSize)) {
    throw new Error(`Map width and height must be between ${minMapSize} and ${maxMapSize} tiles.`);
  }

  const occupied = new Set();
  function tile(at) {
    if (!Array.isArray(at) || at.length !== 2 || !interior(map, ...at) || occupied.has(at.join(','))) {
      throw new Error('Place the spawn, walls, and objects on separate interior tiles.');
    }
    occupied.add(at.join(','));
  }

  tile(map.start);
  if (!Array.isArray(map.walls) || !map.objects || typeof map.objects !== 'object' || Array.isArray(map.objects)) {
    throw new Error('Invalid map tiles.');
  }
  map.walls.forEach(tile);
  const entries = Object.entries(map.objects);
  for (const [key, object] of entries) {
    if (!objectId.test(key) || !object || !Object.hasOwn(objectTypes, object.kind)) throw new Error('Invalid map object.');
    tile(object.at);
    if (object.kind === 'loot' && !equipment.has(object.weapon)) throw new Error('Choose an equipment item.');
    if (object.kind === 'door' && !available.has(object.to) && object.to !== id) throw new Error('Choose a door destination.');
    if (object.kind === 'terminal' && !validText(object.label)) throw new Error('Enter a terminal label.');
  }
  const completable = key => Object.hasOwn(map.objects, key) && map.objects[key].kind !== 'door';
  const visiting = new Set();
  const visited = new Set();
  function checkRequirements(key) {
    if (visiting.has(key)) throw new Error('Object prerequisites cannot form a cycle.');
    if (visited.has(key)) return;
    visiting.add(key);
    const { requires = [] } = map.objects[key];
    if (!Array.isArray(requires) || !requires.every(completable)) throw new Error('Invalid object prerequisites.');
    requires.forEach(checkRequirements);
    visiting.delete(key);
    visited.add(key);
  }
  entries.forEach(([key]) => checkRequirements(key));
  if (!Array.isArray(objectives) || !objectives.every(objective => validText(objective?.label)
    && Array.isArray(objective.ids) && objective.ids.length && objective.ids.every(completable))) {
    throw new Error('Invalid objectives.');
  }
}

export function mapConfig(request, response, { directory, equipmentDirectory }) {
  return configRequest(request, response, {
    directory,
    idPattern: mapId,
    async validate(config) {
      const [maps, items] = await Promise.all([
        readConfigs(directory, mapId), readConfigs(equipmentDirectory, equipmentId)
      ]);
      validate(config, new Set([...Object.keys(base.maps), ...maps.map(({ id }) => id)]),
        new Set([...Object.keys(base.weapons), ...items.map(({ id }) => id)]));
    }
  });
}
