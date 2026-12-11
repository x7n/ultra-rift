import { tilePixels } from './map-layout.js';
import { fetchEquipment, fetchMaps } from './custom-content.js';
import { loadContent, packs } from './content.js';
import { equipmentKinds } from './equipment.js';
import { attack, enterMap, equip, equippedItem, interact, move, nearby, restoreGame, saveKey, startGame, stats } from './game.js';
import { drawMap } from './render.js';

const byId = id => document.getElementById(id);
const demoKey = 'ultra-rift-demo';
const demo = byId('demo');
const status = byId('status');
const sprites = new Map();
const customMapPicker = byId('custom-map');
const requestedMap = new URLSearchParams(location.search).get('map');
let customMaps = [];
let customEquipment = [];
let content;
let state;
let walkStep;
let walkTimer;
let nextStride = 1;
let lastStep = -Infinity;
let repeatTimer;
let sprinting = false;
const heldDirections = new Map();

function redrawMap() {
  if (!state) return;
  const frame = walkStep?.at === state.at && !state.combat ? walkStep.frame : 0;
  const canvas = byId('map');
  const [x, y] = drawMap(canvas, content, state, sprites, frame);
  const viewport = canvas.parentElement;
  const tileWidth = canvas.clientWidth / (canvas.width / tilePixels);
  const tileHeight = canvas.clientHeight / (canvas.height / tilePixels);
  if (x * tileWidth < viewport.scrollLeft || (x + 1) * tileWidth > viewport.scrollLeft + viewport.clientWidth) {
    viewport.scrollLeft = (x + 0.5) * tileWidth - viewport.clientWidth / 2;
  }
  if (y * tileHeight < viewport.scrollTop || (y + 1) * tileHeight > viewport.scrollTop + viewport.clientHeight) {
    viewport.scrollTop = (y + 0.5) * tileHeight - viewport.clientHeight / 2;
  }
}

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

demo.checked = readStorage(demoKey) === 'true';
const entitlements = () => new Set(demo.checked ? ['aftershock'] : []);
content = loadContent(entitlements());

function button(label, action) {
  const element = document.createElement('button');
  element.textContent = label;
  element.addEventListener('click', action);
  return element;
}

function renderChoices() {
  byId('choices').replaceChildren(...Object.entries(content.characters).map(([id, hero]) => {
    const choice = button('', () => {
      const customMap = customMapPicker.value;
      resetMovement();
      state = startGame(content, id, customMap || undefined);
      if (customMap) {
        update('Entered ' + content.maps[customMap].name + '.');
        return;
      }
      update('Find a weapon before confronting the guard.');
    });
    if (hero.walkSprite && !sprites.has(hero.walkSprite)) {
      const sheet = new Image();
      sheet.addEventListener('load', redrawMap);
      sprites.set(hero.walkSprite, sheet);
      sheet.src = hero.walkSprite;
    }
    if (hero.sprite) {
      const sprite = new Image(48, 48);
      sprite.alt = '';
      sprite.className = 'character-sprite';
      sprite.hidden = true;
      sprite.addEventListener('load', () => {
        sprite.hidden = false;
        redrawMap();
      });
      sprites.set(hero.sprite, sprite);
      sprite.src = hero.sprite;
      choice.append(sprite);
    }
    const name = document.createElement('strong');
    name.textContent = hero.name;
    name.style.color = hero.color;
    choice.append(name, content.maps[customMapPicker.value || hero.start].name, document.createElement('br'),
      `ATK ${hero.attack} · DEF ${hero.defense} · SPD ${hero.speed}`);
    return choice;
  }));
}

function update(message) {
  if (message !== undefined) status.textContent = message;
  byId('save').disabled = !state;
  byId('load').disabled = !readStorage(saveKey);
  if (!state) return;

  byId('select').hidden = true;
  byId('game').hidden = false;
  const map = content.maps[state.map];
  byId('location').textContent = map.name;
  byId('time').textContent = map.time;
  byId('hero').textContent = content.characters[state.hero].name;
  const { attack, defense, speed, maxHp } = stats(content, state);
  byId('stats').textContent = `HP ${state.hp}/${maxHp} · ATK ${attack} · DEF ${defense} · SPD ${speed}`;
  byId('interact').disabled = !!state.combat || !nearby(content, state);
  const target = nearby(content, state)?.[1];
  const names = { door: 'Exit', guard: 'Lab guard', partner: 'Escaped captive' };
  byId('nearby').textContent = target
    ? 'Nearby: ' + (content.weapons[target.weapon]?.name ?? target.label ?? names[target.kind])
    : 'Move with arrows or WASD. Tap Shift while moving to sprint.';
  byId('battle').hidden = !state.combat;
  byId('enemy').textContent = state.combat ? 'Guard HP ' + state.combat.hp + '/18' : '';

  const gear = byId('gear');
  gear.replaceChildren(...state.inventory.map((id, index) => {
    const equipment = content.weapons[id];
    const kind = equipment.kind ?? 'weapon';
    const preview = stats(content, state, id);
    const item = button(`${equipment.name} · ${equipmentKinds[kind]} · ATK ${preview.attack} / DEF ${preview.defense} / SPD ${preview.speed} / HP ${preview.maxHp}`, () => {
      const equipped = equip(content, state, id);
      if (heldDirections.size) repeatMovement();
      update((equipped ? 'Equipped ' : 'Unequipped ') + equipment.name + '.');
      gear.children[index].focus();
    });
    item.setAttribute('aria-pressed', String(equippedItem(state, kind) === id));
    item.disabled = !!state.combat;
    return item;
  }));
  if (!state.inventory.length) gear.textContent = 'Empty';

  byId('objectives').replaceChildren(...(content.missions[state.map] ?? []).map(({ ids, label }) => {
    const item = document.createElement('li');
    const complete = ids.every(id => state.done.includes(id));
    item.classList.toggle('done', complete);
    item.textContent = (complete ? '✓ ' : '') + label;
    return item;
  }));
  byId('expansions').replaceChildren(...packs.filter(pack =>
    entitlements().has(pack.id) && state.map === 'extractor' && state.done.includes('escape')
  ).map(pack => button('Play ' + pack.name, () => {
    resetMovement();
    enterMap(content, state, pack.entry);
    update('Entered ' + content.maps[state.map].name + '.');
  })));
  redrawMap();
}

demo.addEventListener('change', () => {
  const next = loadContent(entitlements(), customMaps, customEquipment);
  if (state && (!Object.hasOwn(next.maps, state.map)
    || state.inventory.some(id => !Object.hasOwn(next.weapons, id)))) {
    demo.checked = true;
    update('Aftershock is required by the current game.');
    return;
  }
  content = next;
  renderChoices();
  try {
    localStorage.setItem(demoKey, String(demo.checked));
    update(demo.checked ? 'Aftershock unlocks after the main mission.' : 'Aftershock demo disabled.');
  } catch {
    update('The browser could not store your DLC setting.');
  }
});

byId('save').addEventListener('click', () => {
  try {
    localStorage.setItem(saveKey, JSON.stringify(state));
    update('Game saved.');
  } catch {
    update('The browser could not save your game.');
  }
});
byId('load').addEventListener('click', () => {
  try {
    state = restoreGame(content, readStorage(saveKey));
    resetMovement();
    update('Game loaded.');
  } catch (error) {
    update(error.message);
  }
});
function interactWithTarget() {
  const map = state.map;
  const at = state.at;
  const message = interact(content, state);
  if (state.combat || state.map !== map || state.at !== at) resetMovement();
  update(message);
}

byId('interact').addEventListener('click', interactWithTarget);
byId('attack').addEventListener('click', () => update(attack(content, state)));

function stopMovement() {
  heldDirections.clear();
  sprinting = false;
  clearTimeout(repeatTimer);
  clearTimeout(walkTimer);
  walkStep = undefined;
}

function resetMovement() {
  stopMovement();
  lastStep = -Infinity;
  nextStride = 1;
}

function step(...direction) {
  if (!state || state.combat) return 0;
  // SPD 10 travels six tiles per second.
  const pace = stats(content, state).speed * (sprinting ? 0.9 : 0.6);
  const interval = Math.ceil(1000 / pace);
  const now = performance.now();
  const remaining = Math.ceil(lastStep + interval - now);
  if (remaining > 0) return remaining;

  lastStep = now;
  move(content, state, ...direction);
  clearTimeout(walkTimer);
  walkStep = { at: state.at, frame: nextStride };
  nextStride = 3 - nextStride;
  walkTimer = setTimeout(() => {
    if (heldDirections.size) return;
    walkStep = undefined;
    redrawMap();
  }, Math.min(interval, 140));
  update();
  return interval;
}

function repeatMovement() {
  clearTimeout(repeatTimer);
  const direction = [...heldDirections.values()].at(-1);
  if (!direction) return;
  const delay = step(...direction);
  if (delay) repeatTimer = setTimeout(repeatMovement, delay);
}

function releaseDirection(key) {
  if (!heldDirections.delete(key)) return;
  if (heldDirections.size) {
    repeatMovement();
  } else {
    sprinting = false;
    clearTimeout(repeatTimer);
    clearTimeout(walkTimer);
    walkStep = undefined;
    redrawMap();
  }
}

document.querySelectorAll('[data-move]').forEach(control => {
  const offset = control.dataset.move.split(',').map(Number);
  control.addEventListener('click', () => step(...offset));
});

const directions = {
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0]
};
window.addEventListener('keydown', event => {
  if (!state || event.metaKey || event.ctrlKey || event.altKey || (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)) return;
  const key = event.key.toLowerCase();
  if (Object.hasOwn(directions, key)) {
    event.preventDefault();
    if (state.combat || event.repeat || heldDirections.has(key)) return;
    heldDirections.set(key, directions[key]);
    if (event.shiftKey) sprinting = true;
    repeatMovement();
  } else if (key === 'shift' && !event.repeat && !state.combat && heldDirections.size) {
    sprinting = true;
    repeatMovement();
  } else if (key === 'e' && !event.repeat && !byId('interact').disabled) {
    interactWithTarget();
  }
});
window.addEventListener('keyup', event => releaseDirection(event.key.toLowerCase()));
function stopMovementOnFocusLoss() {
  stopMovement();
  redrawMap();
}
window.addEventListener('blur', stopMovementOnFocusLoss);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopMovementOnFocusLoss();
});
customMapPicker.addEventListener('change', renderChoices);
try {
  [customMaps, customEquipment] = await Promise.all([fetchMaps(), fetchEquipment()]);
  content = loadContent(entitlements(), customMaps, customEquipment);
  for (const { id, map } of customMaps) customMapPicker.add(new Option(map.name, id));
  if (customMaps.some(({ id }) => id === requestedMap)) customMapPicker.value = requestedMap;
  byId('custom-map-label').hidden = !customMaps.length;
} catch {
  update('Custom content could not be loaded.');
}
renderChoices();
update();
