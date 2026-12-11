import { base } from './content.js';
import { fetchEquipment, fetchMaps } from './custom-content.js';
import { dimensions, interior, maxMapSize, minMapSize, objectTypes } from './map-layout.js';

const byId = id => document.getElementById(id);
const board = byId('board');
const viewport = byId('board-viewport');
const overview = byId('overview');
const picker = byId('open-map');
const name = byId('map-name');
const time = byId('map-time');
const form = byId('editor-form');
const settings = byId('object-settings');
const status = byId('editor-status');
const tools = { inspect: 'Inspect', wall: 'Wall', spawn: 'Spawn',
  ...Object.fromEntries(Object.entries(objectTypes).map(([key, type]) => [key, type.label])), erase: 'Erase' };
const width = byId('map-width');
const height = byId('map-height');
for (const input of [width, height]) {
  input.min = minMapSize;
  input.max = maxMapSize;
}
const jumpX = byId('jump-x');
const jumpY = byId('jump-y');
const tiles = new Map();
let cellSize = 24;
let library = [];
let equipment = base.weapons;
let draft;
let tool = 'wall';
let selected;
let dirty = false;
let busy = false;

const sameTile = (a, b) => a?.[0] === b[0] && a?.[1] === b[1];
const objects = () => Object.entries(draft.map.objects);
const objectAt = at => objects().find(([, object]) => sameTile(object.at, at));

function markChanged() {
  dirty = true;
  status.textContent = 'Unsaved changes';
}

function openMap(id) {
  draft = structuredClone(library.find(config => config.id === id)) ?? {
    id: 'custom-' + crypto.randomUUID(),
    map: { name: '', time: '03:00', start: [2, 4], walls: [], objects: {} },
    objectives: []
  };
  picker.value = id;
  name.value = draft.map.name;
  time.value = draft.map.time;
  dirty = false;
  selected = undefined;
  status.textContent = '';
  rebuildBoard();
  centerTile(...draft.map.start);
  draw();
  inspect();
}

function updatePicker() {
  picker.replaceChildren(new Option('New map', ''), ...library.map(({ id, map }) => new Option(map.name, id)));
}

function describe(object) {
  return object.label || equipment[object.weapon]?.name || objectTypes[object.kind].label;
}

function draw() {
  syncVisibleTiles();
  const walls = new Set(draft.map.walls.map(at => at.join(',')));
  const placed = new Map(objects().map(([, object]) => [object.at.join(','), object]));
  for (const { at, button } of tiles.values()) {
    const [x, y] = at;
    const wall = !interior(draft.map, x, y) || walls.has(at.join(','));
    const object = placed.get(at.join(','));
    const spawn = sameTile(draft.map.start, at);
    const type = objectTypes[object?.kind];
    button.classList.toggle('wall', wall);
    button.classList.toggle('selected', Boolean(selected && sameTile(selected, at)));
    button.textContent = spawn ? 'S' : type?.symbol ?? '';
    button.style.setProperty('--tile-color', spawn ? '#93e8ba' : type?.color ?? '');
    const label = `${x}, ${y}: ${spawn ? 'Spawn' : object ? describe(object) : wall ? 'Wall' : 'Floor'}`;
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  drawOverview();
}

function drawOverview() {
  if (!draft) return;
  const [columns, rows] = dimensions(draft.map);
  const scale = Math.min(6, 288 / Math.max(columns, rows));
  const width = Math.max(1, Math.round(columns * scale));
  const height = Math.max(1, Math.round(rows * scale));
  const tileWidth = width / columns;
  const tileHeight = height / rows;
  const markWidth = Math.max(1, tileWidth);
  const markHeight = Math.max(1, tileHeight);
  if (overview.width !== width || overview.height !== height) {
    overview.width = width;
    overview.height = height;
  }
  const ctx = overview.getContext('2d');
  ctx.fillStyle = '#243145';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#517289';
  ctx.fillRect(0, 0, width, markHeight);
  ctx.fillRect(0, height - markHeight, width, markHeight);
  ctx.fillRect(0, 0, markWidth, height);
  ctx.fillRect(width - markWidth, 0, markWidth, height);
  for (const [x, y] of draft.map.walls) ctx.fillRect(x * tileWidth, y * tileHeight, markWidth, markHeight);
  for (const [, object] of objects()) {
    ctx.fillStyle = objectTypes[object.kind].color;
    ctx.fillRect(object.at[0] * tileWidth, object.at[1] * tileHeight, markWidth, markHeight);
  }
  ctx.fillStyle = '#93e8ba';
  ctx.fillRect(draft.map.start[0] * tileWidth, draft.map.start[1] * tileHeight, markWidth, markHeight);

  const xScale = width / viewport.scrollWidth;
  const yScale = height / viewport.scrollHeight;
  const left = viewport.scrollLeft * xScale;
  const top = viewport.scrollTop * yScale;
  const visibleWidth = viewport.clientWidth * xScale;
  const visibleHeight = viewport.clientHeight * yScale;
  ctx.strokeStyle = '#ecf2f7';
  ctx.lineWidth = 2;
  const boxWidth = Math.min(width, Math.max(4, visibleWidth));
  const boxHeight = Math.min(height, Math.max(4, visibleHeight));
  const x = Math.max(0, Math.min(width - boxWidth, left + (visibleWidth - boxWidth) / 2));
  const y = Math.max(0, Math.min(height - boxHeight, top + (visibleHeight - boxHeight) / 2));
  ctx.strokeRect(x + 0.5, y + 0.5, boxWidth - 1, boxHeight - 1);
}

function panToOverview(event) {
  const rect = overview.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  viewport.scrollTo(x * viewport.scrollWidth - viewport.clientWidth / 2,
    y * viewport.scrollHeight - viewport.clientHeight / 2);
}

function field(text, control, value, change) {
  const label = document.createElement('label');
  label.append(text, control);
  control.value = value;
  control.addEventListener('input', () => {
    change(control.value);
    markChanged();
    draw();
  });
  settings.append(label);
}

function selectField(text, choices, value, change) {
  const select = document.createElement('select');
  for (const [id, label] of choices) select.add(new Option(label, id));
  field(text, select, value, change);
}

function textField(text, value, change, required = false) {
  const input = document.createElement('input');
  input.maxLength = 100;
  input.required = required;
  field(text, input, value, change);
}

function destinations() {
  return [
    ...Object.entries(base.maps).map(([id, map]) => [id, map.name]),
    ...library.filter(({ id }) => id !== draft.id).map(({ id, map }) => [id, map.name]),
    [draft.id, 'This map']
  ];
}

function inspect() {
  const entry = selected && objectAt(selected);
  settings.replaceChildren();
  byId('tile-summary').textContent = selected
    ? `Tile ${selected.join(', ')} · ${entry ? objectTypes[entry[1].kind].label : 'No object'}`
    : 'Select an object with Inspect.';
  if (!entry) return;
  const [id, object] = entry;
  if (object.kind === 'loot') {
    selectField('Equipment item', Object.entries(equipment).map(([key, weapon]) => [key, weapon.name]),
      object.weapon, value => { object.weapon = value; });
  }
  if (object.kind === 'terminal') {
    textField('Terminal label', object.label, value => { object.label = value; }, true);
  }
  if (object.kind === 'door') {
    selectField('Destination', destinations(), object.to, value => { object.to = value; });
  } else {
    const objective = draft.objectives.find(({ ids }) => ids.includes(id));
    textField('Objective label (optional)', objective?.label ?? '', value => {
      draft.objectives = draft.objectives.filter(({ ids }) => !ids.includes(id));
      if (value.trim()) draft.objectives.push({ ids: [id], label: value.trim() });
    });
  }
  if (object.kind !== 'terminal' && object.kind !== 'door') return;
  const candidates = objects().filter(([key, candidate]) => key !== id && candidate.kind !== 'door');
  if (!candidates.length) return;
  const group = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = 'Requires';
  group.append(legend);
  for (const [key, candidate] of candidates) {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = object.requires?.includes(key) ?? false;
    checkbox.addEventListener('change', () => {
      const requires = new Set(object.requires);
      if (checkbox.checked) requires.add(key);
      else requires.delete(key);
      object.requires = [...requires];
      markChanged();
    });
    label.append(checkbox, ` ${describe(candidate)} (${candidate.at.join(', ')})`);
    group.append(label);
  }
  settings.append(group);
}

function removeObject(id) {
  delete draft.map.objects[id];
  draft.objectives = draft.objectives.filter(({ ids }) => !ids.includes(id));
  for (const [, object] of objects()) {
    if (object.requires?.includes(id)) object.requires = object.requires.filter(key => key !== id);
  }
}

function apply(at) {
  if (busy) return;
  const { map } = draft;
  const entry = objectAt(at);
  const wall = map.walls.some(tile => sameTile(tile, at));
  const spawn = sameTile(map.start, at);
  if (tool === 'inspect' || entry && tool !== 'erase') {
    selected = at;
    draw();
    inspect();
    return;
  }
  if (spawn || wall && tool !== 'erase') return;
  if (tool === 'erase') {
    if (!entry && !wall) return;
    if (entry) removeObject(entry[0]);
    if (wall) map.walls = map.walls.filter(tile => !sameTile(tile, at));
    if (sameTile(selected, at)) selected = undefined;
  } else if (tool === 'wall') {
    map.walls.push(at);
  } else if (tool === 'spawn') {
    map.start = at;
  } else {
    const object = { at, kind: tool };
    if (tool === 'loot') object.weapon = Object.keys(equipment)[0];
    if (tool === 'terminal') object.label = 'Use terminal';
    if (tool === 'door') object.to = draft.id;
    map.objects['object-' + crypto.randomUUID()] = object;
    selected = at;
  }
  markChanged();
  draw();
  inspect();
}

for (const [key, label] of Object.entries(tools)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-pressed', String(tool === key));
  button.addEventListener('click', () => {
    byId('tools').querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
    tool = key;
    button.setAttribute('aria-pressed', 'true');
  });
  byId('tools').append(button);
}

function sizeBoard() {
  const [columns, rows] = dimensions(draft.map);
  cellSize = Math.max(24, Math.floor(viewport.clientWidth / columns));
  board.style.width = columns * cellSize + 'px';
  board.style.height = rows * cellSize + 'px';
}

function rebuildBoard() {
  const [columns, rows] = dimensions(draft.map);
  width.value = columns;
  height.value = rows;
  jumpX.max = columns - 1;
  jumpY.max = rows - 1;
  tiles.clear();
  board.replaceChildren();
  sizeBoard();
}

function syncVisibleTiles() {
  const [columns, rows] = dimensions(draft.map);
  const left = Math.max(0, Math.floor(viewport.scrollLeft / cellSize) - 1);
  const top = Math.max(0, Math.floor(viewport.scrollTop / cellSize) - 1);
  const right = Math.min(columns, Math.ceil((viewport.scrollLeft + viewport.clientWidth) / cellSize) + 1);
  const bottom = Math.min(rows, Math.ceil((viewport.scrollTop + viewport.clientHeight) / cellSize) + 1);
  for (const [key, { at: [x, y], button }] of tiles) {
    if (x >= left && x < right && y >= top && y < bottom) continue;
    button.remove();
    tiles.delete(key);
  }
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const key = `${x},${y}`;
      if (tiles.has(key)) continue;
      const button = document.createElement('button');
      const at = [x, y];
      button.type = 'button';
      button.className = (x + y) % 2 ? 'tile alt' : 'tile';
      button.disabled = !interior(draft.map, x, y);
      button.addEventListener('click', () => apply(at));
      button.addEventListener('pointerdown', event => {
        if (event.button === 0 && (tool === 'wall' || tool === 'erase')) apply(at);
      });
      button.addEventListener('pointerenter', event => {
        if (event.buttons === 1 && (tool === 'wall' || tool === 'erase')) apply(at);
      });
      board.append(button);
      tiles.set(key, { at, button });
    }
  }
  for (const { at: [x, y], button } of tiles.values()) {
    button.style.left = x * cellSize + 'px';
    button.style.top = y * cellSize + 'px';
    button.style.width = button.style.height = cellSize - 1 + 'px';
  }
}

function centerTile(x, y) {
  viewport.scrollTo((x + 0.5) * cellSize - viewport.clientWidth / 2,
    (y + 0.5) * cellSize - viewport.clientHeight / 2);
}

byId('jump-to-tile').addEventListener('click', () => {
  if (jumpX.reportValidity() && jumpY.reportValidity()) centerTile(jumpX.valueAsNumber, jumpY.valueAsNumber);
});

picker.addEventListener('change', () => {
  if (dirty && !confirm('Discard unsaved map changes?')) {
    picker.value = library.some(({ id }) => id === draft.id) ? draft.id : '';
    return;
  }
  openMap(picker.value);
});
name.addEventListener('input', markChanged);
time.addEventListener('input', markChanged);
window.addEventListener('beforeunload', event => {
  if (dirty) event.preventDefault();
});

function resizeBoard() {
  if (!width.reportValidity() || !height.reportValidity()) return false;
  const [oldWidth, oldHeight] = dimensions(draft.map);
  const size = { width: width.valueAsNumber, height: height.valueAsNumber };
  if (size.width === oldWidth && size.height === oldHeight) return true;
  const { map } = draft;
  if ([map.start, ...map.walls, ...objects().map(([, object]) => object.at)]
    .some(at => !interior(size, ...at))) {
    status.textContent = 'Move the spawn and erase walls or objects outside the new interior before shrinking.';
    return false;
  }
  Object.assign(map, size);
  selected = undefined;
  rebuildBoard();
  markChanged();
  draw();
  inspect();
  return true;
}
byId('resize-map').addEventListener('click', resizeBoard);
width.addEventListener('input', markChanged);
height.addEventListener('input', markChanged);

async function save(play) {
  if (busy || !form.reportValidity() || !resizeBoard()) return;
  busy = true;
  form.inert = true;
  draft.map.name = name.value.trim();
  draft.map.time = time.value;
  try {
    const saved = await fetchMaps(draft);
    library = [...library.filter(({ id }) => id !== saved.id), saved]
      .sort((a, b) => a.map.name.localeCompare(b.map.name));
    updatePicker();
    picker.value = saved.id;
    dirty = false;
    status.textContent = 'Map saved.';
    if (play) location.assign('/?map=' + encodeURIComponent(saved.id));
  } catch (error) {
    status.textContent = error.message;
  } finally {
    busy = false;
    form.inert = false;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  save(false);
});
byId('play-map').addEventListener('click', () => save(true));

viewport.addEventListener('scroll', draw);
const observer = new ResizeObserver(() => {
  sizeBoard();
  draw();
});
observer.observe(viewport);
overview.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  overview.setPointerCapture(event.pointerId);
  panToOverview(event);
});
overview.addEventListener('pointermove', event => {
  if (overview.hasPointerCapture(event.pointerId)) panToOverview(event);
});
overview.addEventListener('keydown', event => {
  const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!direction) return;
  event.preventDefault();
  viewport.scrollBy(direction[0] * viewport.clientWidth / 4, direction[1] * viewport.clientHeight / 4);
});

form.inert = true;
openMap('');
try {
  const [maps, items] = await Promise.all([fetchMaps(), fetchEquipment()]);
  library = maps;
  equipment = { ...base.weapons, ...Object.fromEntries(items.map(({ id, item }) => [id, item])) };
  updatePicker();
  form.inert = false;
} catch (error) {
  status.textContent = 'Could not open the map editor. ' + error.message;
}
