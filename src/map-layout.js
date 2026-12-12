export const columns = 16;
export const rows = 9;
export const tilePixels = 16;

export const minMapSize = 5;
export const maxMapSize = 10_000;

export function dimensions(map) {
  return [map.width ?? columns, map.height ?? rows];
}

export function interior(map, x, y) {
  const [width, height] = dimensions(map);
  return Number.isInteger(x) && Number.isInteger(y) && x > 0 && x < width - 1 && y > 0 && y < height - 1;
}

export const objectTypes = {
  loot: { label: 'Equipment', symbol: 'E', color: '#ffce78' },
  guard: { label: 'Guard', symbol: 'G', color: '#f76379' },
  door: { label: 'Door', symbol: 'D', color: '#749cff' },
  partner: { label: 'Captive', symbol: 'C', color: '#63e6ce' },
  terminal: { label: 'Terminal', symbol: 'T', color: '#b6a1fd' }
};
