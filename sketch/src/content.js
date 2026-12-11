import { characters } from './content/characters.js';
import { weapons } from './content/weapons.js';
import { maps } from './content/maps.js';
import { missions } from './content/missions.js';
import { aftershock } from './content/packs/aftershock.js';

export const base = { characters, weapons, maps, missions };
export const packs = [aftershock];

export function loadContent(entitlements, customMaps = [], customEquipment = []) {
  const content = structuredClone(base);
  for (const pack of packs.filter(({ id }) => entitlements.has(id))) {
    for (const category of Object.keys(content)) {
      for (const [id, definition] of Object.entries(pack[category] ?? {})) {
        if (Object.hasOwn(content[category], id)) throw new Error('Duplicate content ID: ' + id);
        content[category][id] = structuredClone(definition);
      }
    }
  }
  for (const { id, item } of customEquipment) content.weapons[id] = structuredClone(item);
  for (const { id, map, objectives } of customMaps) {
    content.maps[id] = structuredClone(map);
    content.missions[id] = structuredClone(objectives);
  }
  return content;
}
