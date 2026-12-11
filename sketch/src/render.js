import { walkable } from './game.js';
import { dimensions, objectTypes, tilePixels as tile } from './map-layout.js';

const walkRows = ['down', 'left', 'right', 'up'];
export function drawMap(canvas, content, state, sprites, walkFrame = 0) {
  const map = content.maps[state.map];
  const [width, height] = dimensions(map);
  const visibleColumns = Math.min(width, 32);
  const visibleRows = Math.min(height, 24);
  const left = Math.max(0, Math.min(width - visibleColumns, state.at[0] - Math.floor(visibleColumns / 2)));
  const top = Math.max(0, Math.min(height - visibleRows, state.at[1] - Math.floor(visibleRows / 2)));
  if (canvas.width !== visibleColumns * tile || canvas.height !== visibleRows * tile) {
    canvas.width = visibleColumns * tile;
    canvas.height = visibleRows * tile;
  }
  canvas.style.minWidth = visibleColumns * tile + 'px';
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#111725';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = top; y < top + visibleRows; y++) {
    for (let x = left; x < left + visibleColumns; x++) {
      const wall = !walkable(map, x, y);
      const px = (x - left) * tile;
      const py = (y - top) * tile;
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
  if (height > 5) ctx.fillRect((1 - left) * tile, (4 - top) * tile + 7, (width - 2) * tile, 2);
  for (const [id, object] of Object.entries(map.objects)) {
    if (state.done.includes(id) && object.kind !== 'door') continue;
    const [column, row] = object.at;
    if (column < left || column >= left + visibleColumns || row < top || row >= top + visibleRows) continue;
    const x = (column - left) * tile;
    const y = (row - top) * tile;
    if (object.kind === 'partner' || object.kind === 'guard') {
      if (object.kind === 'partner') {
        const partner = content.characters[content.characters[state.hero].partner];
        drawCharacter(ctx, x, y, partner, sprites);
      } else {
        drawPerson(ctx, x, y, objectTypes.guard.color);
      }
      continue;
    }
    ctx.fillStyle = '#101520';
    ctx.fillRect(x + 2, y + 3, 12, 12);
    ctx.fillStyle = objectTypes[object.kind].color;
    ctx.fillRect(x + 3, y + 3, 10, 2);
    ctx.fillRect(x + 3, y + 5, 2, 7);
    ctx.fillRect(x + 7, y + 7, 5, 3);
    ctx.fillRect(x + 3, y + 12, 10, 2);
  }
  const x = state.at[0] - left;
  const y = state.at[1] - top;
  drawCharacter(ctx, x * tile, y * tile, content.characters[state.hero], sprites, state.facing, walkFrame);
  return [x, y];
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
    if (walkFrame === 0) {
      ctx.drawImage(sprite, x, y, tile, tile);
    } else {
      const half = tile / 2;
      const legs = tile - 4;
      ctx.drawImage(sprite, 0, 0, tile, legs, x, y, tile, legs);
      for (const offset of [0, half]) {
        const lift = (walkFrame === 1) === (offset === 0) ? 1 : 0;
        ctx.drawImage(sprite, offset, legs, half, 4, x + offset, y + legs - lift, half, 4);
      }
    }
  } else {
    drawPerson(ctx, x, y, character.color, walkFrame);
  }
}

function drawPerson(ctx, x, y, color, walkFrame = 0) {
  ctx.fillStyle = '#101520';
  ctx.fillRect(x + 3, y + 13, 10, 2);
  ctx.fillStyle = color;
  ctx.fillRect(x + 5, y + 2, 6, 5);
  ctx.fillRect(x + 3, y + 7, 10, 5);
  ctx.fillRect(x + 5, y + 11 - Number(walkFrame === 1), 2, 3);
  ctx.fillRect(x + 9, y + 11 - Number(walkFrame === 2), 2, 3);
  ctx.fillStyle = '#192334';
  ctx.fillRect(x + 8, y + 4, 3, 1);
}
