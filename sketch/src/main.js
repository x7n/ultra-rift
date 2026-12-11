import { loadContent, packs } from './content.js';
import { attack, enterMap, interact, move, nearby, restoreGame, saveKey, startGame, stats } from './game.js';
import { drawMap } from './render.js';

const byId = id => document.getElementById(id);
const demoKey = 'ultra-rift-demo';
const demo = byId('demo');
const status = byId('status');
const sprites = new Map();
let content;
let state;
let walkStep;
let walkTimer;
let nextStride = 1;

function redrawMap() {
  if (!state) return;
  const frame = walkStep?.at === state.at && !state.combat ? walkStep.frame : 0;
  drawMap(byId('map'), content, state, sprites, frame);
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
      state = startGame(content, id);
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
    choice.append(name, content.maps[hero.start].name, document.createElement('br'),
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
  const { attack, defense, speed } = stats(content, state);
  byId('stats').textContent = `HP ${state.hp}/24 · ATK ${attack} · DEF ${defense} · SPD ${speed}`;
  byId('interact').disabled = !!state.combat || !nearby(content, state);
  const target = nearby(content, state)?.[1];
  const names = { door: 'Exit', guard: 'Lab guard', partner: 'Escaped captive' };
  byId('nearby').textContent = target
    ? 'Nearby: ' + (content.weapons[target.weapon]?.name ?? target.label ?? names[target.kind])
    : 'Move with arrows or WASD. Approach an object to interact.';
  byId('battle').hidden = !state.combat;
  byId('enemy').textContent = state.combat ? 'Guard HP ' + state.combat.hp + '/18' : '';

  const gear = byId('gear');
  gear.replaceChildren(...state.inventory.map(id => {
    const weapon = content.weapons[id];
    const preview = stats(content, state, id);
    const item = button(`${weapon.name} · ATK ${preview.attack} / DEF ${preview.defense}`, () => {
      state.equipped = id;
      update('Equipped ' + weapon.name + '.');
      gear.querySelector('[aria-pressed="true"]').focus();
    });
    item.setAttribute('aria-pressed', String(state.equipped === id));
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
    enterMap(content, state, pack.entry);
    update('Entered ' + content.maps[state.map].name + '.');
  })));
  redrawMap();
}

demo.addEventListener('change', () => {
  const next = loadContent(entitlements());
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
    update('Game loaded.');
  } catch (error) {
    update(error.message);
  }
});
byId('interact').addEventListener('click', () => update(interact(content, state)));
byId('attack').addEventListener('click', () => update(attack(content, state)));

function step(dx, dy) {
  if (!state || state.combat) return;
  const previous = state.at;
  move(content, state, dx, dy);
  clearTimeout(walkTimer);
  walkStep = undefined;
  if (state.at !== previous && content.characters[state.hero].walkSprite) {
    walkStep = { at: state.at, frame: nextStride };
    nextStride = 3 - nextStride;
    walkTimer = setTimeout(() => {
      walkStep = undefined;
      redrawMap();
    }, 140);
  }
  update();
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
  if (!state || event.metaKey || event.ctrlKey || event.altKey || event.target instanceof HTMLInputElement) return;
  const key = event.key.toLowerCase();
  if (Object.hasOwn(directions, key)) {
    event.preventDefault();
    step(...directions[key]);
  } else if (key === 'e' && !event.repeat && !byId('interact').disabled) {
    update(interact(content, state));
  }
});
renderChoices();
update();
