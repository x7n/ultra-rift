// To use your own art, replace the PNG or point sprite to './assets/characters/your-file.png'.
export const characters = {
  rook: { name: 'Rook', attack: 12, defense: 8, speed: 10, start: 'holding', partner: 'vale', color: '#ff886f', sprite: './assets/characters/rook/rook.png' },
  vale: { name: 'Vale', attack: 8, defense: 12, speed: 10, start: 'maintenance', partner: 'rook', color: '#63e6ce', sprite: './assets/characters/vale/vale.png', walkSprite: './assets/characters/vale/vale-walk.png' }
};
