import { fetchEquipment } from './custom-content.js';
import { equipmentKinds, equipmentModifiers } from './equipment.js';

const byId = id => document.getElementById(id);
const form = byId('equipment-form');
const picker = byId('open-item');
const name = byId('item-name');
const kind = byId('item-kind');
const status = byId('equipment-status');
const inputs = {};
let items = [];
let dirty = false;
let currentId = '';

for (const [id, label] of Object.entries(equipmentKinds)) kind.add(new Option(label, id));
for (const [id, { label, min, max }] of Object.entries(equipmentModifiers)) {
  const field = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'number';
  input.min = min;
  input.max = max;
  input.required = true;
  field.append(label, input);
  inputs[id] = input;
  byId('modifiers').append(field);
}

function fillPicker() {
  picker.replaceChildren(new Option('New item', ''), ...items.map(({ id, item }) => new Option(item.name, id)));
  picker.value = currentId;
}

function openItem(id) {
  const item = items.find(config => config.id === id)?.item;
  currentId = id;
  name.value = item?.name ?? '';
  kind.value = item?.kind ?? 'weapon';
  kind.disabled = Boolean(item);
  for (const [key, input] of Object.entries(inputs)) input.value = item?.[key] ?? 0;
  dirty = false;
  status.textContent = '';
}

picker.addEventListener('change', () => {
  if (dirty && !confirm('Discard unsaved equipment changes?')) {
    picker.value = currentId;
    return;
  }
  openItem(picker.value);
});
form.addEventListener('input', event => {
  if (event.target === picker) return;
  dirty = true;
  status.textContent = 'Unsaved changes';
});
window.addEventListener('beforeunload', event => {
  if (dirty) event.preventDefault();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!name.value.trim()) {
    status.textContent = 'Enter an equipment name.';
    return;
  }
  form.inert = true;
  try {
    const saved = await fetchEquipment({
      id: currentId || 'gear-' + crypto.randomUUID(),
      item: {
        name: name.value.trim(), kind: kind.value,
        ...Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.valueAsNumber]))
      }
    });
    items = [...items.filter(({ id }) => id !== saved.id), saved].sort((a, b) => a.item.name.localeCompare(b.item.name));
    currentId = saved.id;
    kind.disabled = true;
    fillPicker();
    dirty = false;
    status.textContent = 'Equipment saved.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    form.inert = false;
  }
});

try {
  items = await fetchEquipment();
  fillPicker();
  openItem('');
  form.inert = false;
} catch (error) {
  status.textContent = 'Could not open the equipment editor. ' + error.message;
}
