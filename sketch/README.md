# Ultra Rift sketch

Play as Rook or Vale, escape the lab, meet the other captive at the freight elevator, and finish the shared Extractor Core mission.

## Run and test

From this directory, using Node.js 22 or newer:

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:4173. Move with arrows, WASD, or the on-screen controls. Use E or Interact when near an object. Click a weapon in Gear to equip it. Save and Load save work in the same browser profile and origin, including during a fight. The prototype has one manual save slot.

```sh
npm run browser:install
npm test
```

The tests launch a fresh Chromium session and their own server on a free port. You can also use an installed Chromium-based browser by setting `CHROME_PATH` to its executable. The tests fall back to standard macOS Chrome if Playwright Chromium is absent. The two routes exercise movement, gear, combat, save and reload, the reciprocal meeting, and the shared finale. They also check DLC availability and resume inside Aftershock.

## Add content

The game uses a 2D Canvas for the pixel map and HTML for controls, gear, and objectives.

| File | Responsibility |
| --- | --- |
| `src/content/characters.js` | Playable characters, base stats, and route assignments |
| `src/content/weapons.js` | Weapon names and stat modifiers |
| `src/content/maps.js` | Room geometry, spawn points, doors, and interactive objects |
| `src/content/missions.js` | Objectives and the object IDs that complete them |
| `src/content/packs/` | Expansion definitions, one file per pack |
| `src/content.js` | Combines the base catalogs and registers expansion packs |
| `src/game.js` | Collision, interaction, combat, effective stats, and versioned save restoration |
| `src/render.js` | Tile and sprite rendering |
| `src/main.js` | Browser input, UI, save storage, and the demo entitlement |

- Add a character with base stats, a starting map, a sprite color, and a character ID for their meeting partner. Rook and Vale each have a base total of 30.
- Add a weapon with attack and defense modifiers, then place it in a room as a loot object.
- Add a map with a spawn tile, optional wall tiles, and objects. Link rooms with doors. Each room uses a 16 by 9 tile grid with a solid perimeter.
- Add objectives by pairing a label with the object IDs that complete it. Use `requires` on a door or terminal to enforce prerequisites. Keep IDs unique and stable because saves record them. If you add a map that drops a new weapon, coordinate the weapon ID across the two files.

## Use your own character art

Edit `rook/rook.png` or `vale/vale.png` inside `assets/characters/` and refresh the game. Keep the exported PNG transparent and 16 × 16 pixels.
In `src/content/characters.js`, set the character's `sprite` to its browser path,
for example `sprite: '/assets/characters/rook/rook.png'`. Refresh the game to see it
on the character selection screen and in the map, whether that character is
the player or the captive you meet. Leave `sprite: null` to use the colored placeholder.

### Directional walking sprites

Vale's `walkSprite` points to `assets/characters/vale/vale-walk.png`, a transparent 48 × 64 PNG. Each cell is 16 × 16.
The rows are down (toward the player), left, right, and up (away from the player).
Across a row, draw the idle pose and two alternating stride poses. The normal
`sprite` PNG is still used for the character picker and the down-facing idle pose.
Characters without a walk sheet use their normal sprite in every direction.

## Aftershock demo and paid DLC

Enable Aftershock in the footer. Finish the main mission to unlock a separate room, optional objective, and weapon. Aftershock uses the same content definitions, equipment rules, and save format as the base game.

The demo entitlement is a local browser setting. A paid release needs account-based entitlements issued after verified purchases and checked on the server before delivering protected pack files. Keep pack IDs stable across releases and make the required pack available when opening a save that references its maps or equipment. The sketch bundles demo content and has no checkout or account backend.
