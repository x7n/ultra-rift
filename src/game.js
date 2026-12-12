import { equipmentKinds } from './equipment.js';
import { interior } from './map-layout.js';

export const saveKey = 'ultra-rift-save';
export const saveVersion = 1;
const baseHealth = 24;

export function startGame(content, hero, map = content.characters[hero].start) {
  return {
    version: saveVersion, hero, map, at: [...content.maps[map].start],
    facing: 'down', inventory: [], equipped: null, done: [], combat: null, hp: baseHealth
  };
}

export function restoreGame(content, serialized) {
  const state = JSON.parse(serialized);
  if (state?.version !== saveVersion) throw new Error('Unsupported save version.');
  if (!Object.hasOwn(content.characters, state.hero) || !Object.hasOwn(content.maps, state.map)
      || !Array.isArray(state.inventory) || !Array.isArray(state.done)
      || !Array.isArray(state.at) || state.at.length !== 2 || !state.at.every(Number.isInteger)
      || !walkable(content.maps[state.map], ...state.at) || !Number.isInteger(state.hp) || state.hp < 1
      || state.inventory.some(id => !Object.hasOwn(content.weapons, id))
      || (state.equipped !== null && !validEquipment(content, state, 'weapon', state.equipped))
      || (state.gear !== undefined && (!state.gear || typeof state.gear !== 'object' || Array.isArray(state.gear)
        || Object.entries(state.gear).some(([kind, id]) =>
          kind === 'weapon' || !Object.hasOwn(equipmentKinds, kind) || !validEquipment(content, state, kind, id))))
      || (state.combat !== null && (!Number.isInteger(state.combat?.hp) || state.combat.hp < 1
        || content.maps[state.map].objects[state.combat.id]?.kind !== 'guard'))) {
    throw new Error('This save is invalid or needs content that is currently disabled.');
  }
  state.hp = Math.min(state.hp, stats(content, state).maxHp);
  return state;
}

function validEquipment(content, state, kind, id) {
  return state.inventory.includes(id) && equipmentKind(content, id) === kind;
}

function equipmentKind(content, id) {
  return content.weapons[id]?.kind ?? 'weapon';
}

export function equippedItem(state, kind) {
  return kind === 'weapon' ? state.equipped : state.gear?.[kind];
}

export function equip(content, state, id) {
  const kind = equipmentKind(content, id);
  const removing = equippedItem(state, kind) === id;
  if (kind === 'weapon') state.equipped = removing ? null : id;
  else if (removing) delete state.gear[kind];
  else (state.gear ??= {})[kind] = id;
  state.hp = Math.min(state.hp, stats(content, state).maxHp);
  return !removing;
}

export function stats(content, state, previewId) {
  const hero = content.characters[state.hero];
  const totals = { attack: hero.attack, defense: hero.defense, speed: hero.speed, health: baseHealth };
  const previewKind = previewId ? equipmentKind(content, previewId) : null;
  for (const kind of Object.keys(equipmentKinds)) {
    const id = previewKind === kind ? previewId : equippedItem(state, kind);
    const item = content.weapons[id];
    for (const stat of Object.keys(totals)) totals[stat] += item?.[stat] ?? 0;
  }
  return {
    attack: totals.attack, defense: totals.defense,
    speed: Math.max(1, totals.speed), maxHp: Math.max(1, totals.health)
  };
}

const wallIndex = new WeakMap();

export function walkable(map, x, y) {
  if (!interior(map, x, y)) return false;
  if (!wallIndex.has(map)) wallIndex.set(map, new Set(map.walls?.map(at => at.join(','))));
  return !wallIndex.get(map).has(`${x},${y}`);
}

export function move(content, state, dx, dy) {
  if (state.combat) return;
  if (dx < 0) state.facing = 'left';
  if (dx > 0) state.facing = 'right';
  if (dy < 0) state.facing = 'up';
  if (dy > 0) state.facing = 'down';
  const next = [state.at[0] + dx, state.at[1] + dy];
  if (walkable(content.maps[state.map], ...next)) state.at = next;
}

const distance = ([x, y], [a, b]) => Math.abs(x - a) + Math.abs(y - b);
const available = (state, id, object) => object.kind === 'door' || !state.done.includes(id);

export function nearby(content, state) {
  return Object.entries(content.maps[state.map].objects)
    .filter(([id, object]) => available(state, id, object) && distance(state.at, object.at) <= 1)
    .sort((a, b) => distance(state.at, a[1].at) - distance(state.at, b[1].at))[0];
}

export function enterMap(content, state, map) {
  state.map = map;
  state.facing = 'down';
  state.at = [...content.maps[map].start];
}

export function interact(content, state) {
  const target = nearby(content, state);
  if (!target || state.combat) return '';
  const [id, object] = target;
  if (object.requires?.some(required => !state.done.includes(required))) return 'Access denied. Finish the objectives first.';
  switch (object.kind) {
    case 'door':
      enterMap(content, state, object.to);
      return 'Entered ' + content.maps[state.map].name + '.';
    case 'loot':
      if (!state.inventory.includes(object.weapon)) state.inventory.push(object.weapon);
      state.done.push(id);
      return 'Found ' + content.weapons[object.weapon].name + '. Equip it from your gear.';
    case 'guard':
      if (!state.equipped) return 'Find and equip a weapon before facing the guard.';
      state.combat = { id, hp: 18 };
      return 'The guard blocks your escape.';
    case 'partner': {
      const partner = content.characters[content.characters[state.hero].partner];
      state.done.push(id);
      return partner.name + ': “They drained me too. Let’s shut down the extractor.”';
    }
    case 'terminal':
      state.done.push(id);
      return id === 'escape' ? 'You escaped with the creatures and the evidence.' : object.label + ' complete.';
  }
}

export function attack(content, state) {
  if (!state.combat) return '';
  const { attack, defense, maxHp } = stats(content, state);
  state.combat.hp -= Math.max(1, attack - 3);
  if (state.combat.hp <= 0) {
    state.done.push(state.combat.id);
    state.combat = null;
    return 'The guard is down. The exit is unlocked.';
  }
  const damage = Math.max(1, 14 - defense);
  state.hp -= damage;
  if (state.hp <= 0) {
    state.hp = maxHp;
    state.combat = null;
    enterMap(content, state, state.map);
    return 'The guard drove you back. You recovered at the room entrance.';
  }
  return 'The guard hits back for ' + damage + ' damage.';
}
