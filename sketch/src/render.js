import { walkable } from './game.js';

const tile = 16;
const walkRows = ['down', 'left', 'right', 'up'];
const colors = {
  loot: '#ffce78', guard: '#f76379', door: '#749cff', partner: '#63e6ce', terminal: '#b6a1fd'
};

export function drawMap(canvas, content, state, sprites, walkFrame = 0) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#111725';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 16; x++) {
      const wall = !walkable(content.maps[state.map], x, y);
      const px = x * tile;
      const py = y * tile;
      ctx.fillStyle = wall ? '#34485e' : (x + y) % 2 ? '#202b3d' : '#243145';
      ctx.fillRect(px, py, tile - 1, tile - 1);
      if (wall) {
        ctx.fillStyle = '#517289';
        ctx.fillRect(px + 1, py + 2, tile - 3, 2);
        ctx.fillStyle = '#192334';
        ctx.fillRect(px + 2, py + 11, tile - 4, 2);
      }
    }
  }
  ctx.fillStyle = '#405971';
  ctx.fillRect(16, 4 * tile + 7, 224, 2);
  for (const [id, object] of Object.entries(content.maps[state.map].objects)) {
    if (state.done.includes(id) && object.kind !== 'door') continue;
    const [x, y] = object.at.map(value => value * tile);
    if (object.kind === 'partner' || object.kind === 'guard') {
      if (object.kind === 'partner') {
        const partner = content.characters[content.characters[state.hero].partner];
        drawCharacter(ctx, x, y, partner, sprites);
      } else {
        drawPerson(ctx, x, y, colors.guard);
      }
      continue;
    }
    ctx.fillStyle = '#101520';
    ctx.fillRect(x + 2, y + 3, 12, 12);
    ctx.fillStyle = colors[object.kind];
    ctx.fillRect(x + 3, y + 3, 10, 2);
    ctx.fillRect(x + 3, y + 5, 2, 7);
    ctx.fillRect(x + 7, y + 7, 5, 3);
    ctx.fillRect(x + 3, y + 12, 10, 2);
  }
  const [x, y] = state.at.map(value => value * tile);
  drawCharacter(ctx, x, y, content.characters[state.hero], sprites, state.facing, walkFrame);
}

function drawCharacter(ctx, x, y, character, sprites, facing = 'down', walkFrame = 0) {
  const sheet = sprites.get(character.walkSprite);
  const row = walkRows.indexOf(facing);
  if (sheet?.naturalWidth === tile * 3 && sheet.naturalHeight === tile * walkRows.length
      && row >= 0 && (row !== 0 || walkFrame !== 0)) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, walkFrame * tile, row * tile, tile, tile, x, y, tile, tile);
    return;
  }
  const sprite = sprites.get(character.sprite);
  if (sprite?.naturalWidth) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, x, y, tile, tile);
  } else {
    drawPerson(ctx, x, y, character.color);
  }
}

function drawPerson(ctx, x, y, color) {
  ctx.fillStyle = '#101520';
  ctx.fillRect(x + 3, y + 13, 10, 2);
  ctx.fillStyle = color;
  ctx.fillRect(x + 5, y + 2, 6, 5);
  ctx.fillRect(x + 3, y + 7, 10, 5);
  ctx.fillRect(x + 5, y + 11, 2, 3);
  ctx.fillRect(x + 9, y + 11, 2, 3);
  ctx.fillStyle = '#192334';
  ctx.fillRect(x + 8, y + 4, 3, 1);
}
