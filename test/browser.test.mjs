import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
import { createGameServer } from '../server.mjs';

const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let browser, server, url, configDirectory, mapDirectory, equipmentDirectory;

before(async () => {
  const executablePath = process.env.CHROME_PATH ||
    (existsSync(chromium.executablePath()) || !existsSync(systemChrome) ? undefined : systemChrome);
  browser = await chromium.launch({ executablePath });
  configDirectory = await mkdtemp(join(tmpdir(), 'ultra-rift-config-'));
  mapDirectory = join(configDirectory, 'maps');
  equipmentDirectory = join(configDirectory, 'equipment');
  server = createGameServer({ mapDirectory, equipmentDirectory }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  await browser?.close();
  server?.close();
  if (configDirectory) await rm(configDirectory, { recursive: true, force: true });
});

async function press(page, key, count = 1) {
  for (let i = 0; i < count; i++) {
    await page.keyboard.press(key);
    if (key.startsWith('Arrow')) await page.clock.runFor(220);
  }
}

async function expectText(page, selector, fragment) {
  assert.ok((await page.locator(selector).innerText()).includes(fragment), 'Expected ' + fragment);
}

for (const route of [
  { hero: 'Rook', partner: 'Vale', map: 'Specimen Holding', weapon: 'Shock baton', turns: 2 },
  { hero: 'Vale', partner: 'Rook', map: 'Power Maintenance', weapon: 'Riot shield', turns: 5 }
]) {
  test(route.hero + ' escapes, meets ' + route.partner + ', and reaches the shared finale', async () => {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error));
    try {
      await page.clock.install();
      await page.goto(url);
      if (route.hero === 'Rook') await page.getByLabel(/Enable Aftershock/).check();
      const choice = page.getByRole('button', { name: new RegExp(route.hero) });
      await choice.locator('img').waitFor({ state: 'visible' });
      await choice.click();
      await expectText(page, '#location', route.map);
      await page.getByRole('button', { name: 'Move right' }).click();
      await page.clock.runFor(220);
      await press(page, 'ArrowRight');
      await press(page, 'ArrowUp');
      await press(page, 'e');
      await press(page, 'ArrowDown');
      await page.getByRole('button', { name: new RegExp(route.weapon) }).click();
      await press(page, 'ArrowRight', 3);
      await press(page, 'e');
      await page.getByRole('button', { name: 'Attack', exact: true }).click();
      const enemy = await page.locator('#enemy').innerText();
      const stats = await page.locator('#stats').innerText();
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.reload();
      await page.getByRole('button', { name: 'Load save' }).click();
      assert.equal(await page.locator('#enemy').innerText(), enemy);
      assert.equal(await page.locator('#stats').innerText(), stats);
      for (let turn = 1; turn < route.turns; turn++) {
        await page.getByRole('button', { name: 'Attack', exact: true }).click();
      }
      await expectText(page, '#objectives', '✓');
      await press(page, 'ArrowRight', 5);
      await press(page, 'e');
      await expectText(page, '#location', 'Freight Elevator');
      const spritesMatch = await page.evaluate(async ([hero, partner]) => {
        const ctx = document.getElementById('map').getContext('2d');
        const preview = document.createElement('canvas');
        preview.width = preview.height = 16;
        const previewCtx = preview.getContext('2d');
        for (const [name, tileX] of [[hero, 2], [partner, 6]]) {
          const choice = [...document.querySelectorAll('#choices button')].find(button =>
            button.querySelector('strong').textContent === name
          );
          const image = choice.querySelector('img');
          await image.decode();
          if (image.naturalWidth !== 16 || image.naturalHeight !== 16) return false;
          previewCtx.clearRect(0, 0, 16, 16);
          previewCtx.drawImage(image, 0, 0);
          const expected = previewCtx.getImageData(0, 0, 16, 16).data;
          const actual = ctx.getImageData(tileX * 16, 4 * 16, 16, 16).data;
          let opaquePixels = 0;
          for (let i = 0; i < expected.length; i += 4) {
            if (expected[i + 3] !== 255) continue;
            opaquePixels++;
            if (expected.slice(i, i + 4).some((channel, j) => actual[i + j] !== channel)) return false;
          }
          if (!opaquePixels) return false;
        }
        return true;
      }, [route.hero, route.partner]);
      assert.ok(spritesMatch, 'Both character tiles render their PNG assets');
      await press(page, 'ArrowRight', 3);
      await press(page, 'e');
      await expectText(page, '#status', route.partner);
      await press(page, 'ArrowRight', 7);
      await press(page, 'e');
      await expectText(page, '#location', 'Extractor Core');
      await press(page, 'ArrowRight', 3);
      await press(page, 'ArrowUp');
      await press(page, 'e');
      await press(page, 'ArrowRight', 3);
      await press(page, 'ArrowDown', 2);
      await press(page, 'e');
      await press(page, 'ArrowRight', 2);
      await press(page, 'ArrowUp', 2);
      await press(page, 'e');
      await press(page, 'ArrowRight', 3);
      await press(page, 'ArrowDown');
      await press(page, 'e');
      await expectText(page, '#status', 'You escaped');
      const expansion = page.getByRole('button', { name: 'Play Aftershock' });
      if (route.hero === 'Rook') {
        await expansion.click();
        await expectText(page, '#location', 'Abandoned Relay');
        await press(page, 'ArrowRight', 2);
        await press(page, 'e');
        await expectText(page, '#gear', 'Arc wrench');
        await page.getByRole('button', { name: 'Save', exact: true }).click();
        await page.reload();
        await page.getByRole('button', { name: 'Load save' }).click();
        await expectText(page, '#location', 'Abandoned Relay');
        await press(page, 'ArrowRight', 5);
        await press(page, 'e');
        await expectText(page, '#objectives', '✓ Disable');
        await press(page, 'ArrowRight', 3);
        await press(page, 'e');
        await expectText(page, '#location', 'Extractor Core');
      } else {
        assert.equal(await expansion.count(), 0);
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });
}

test('Vale walks and settles into the correct pose in all four directions', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(url);
    await page.getByRole('button', { name: /Vale/ }).click();
    await page.evaluate(async () => {
      const sheet = new Image();
      sheet.src = '/assets/characters/vale/vale-walk.png';
      await sheet.decode();
    });

    for (const [key, x, y, row, stride] of [
      ['ArrowRight', 3, 4, 2, 1],
      ['ArrowUp', 3, 3, 3, 2],
      ['ArrowLeft', 2, 3, 1, 1],
      ['ArrowDown', 2, 4, 0, 2]
    ]) {
      const poses = await page.evaluate(async ({ key, x, y, row, stride }) => {
        const sheet = new Image();
        sheet.src = '/assets/characters/vale/vale-walk.png';
        await sheet.decode();
        const frame = document.createElement('canvas');
        frame.width = frame.height = 16;
        const expected = frame.getContext('2d');
        const game = document.getElementById('map').getContext('2d');

        function matches(column) {
          expected.clearRect(0, 0, 16, 16);
          expected.drawImage(sheet, column * 16, row * 16, 16, 16, 0, 0, 16, 16);
          const sprite = expected.getImageData(0, 0, 16, 16).data;
          const actual = game.getImageData(x * 16, y * 16, 16, 16).data;
          return sprite.every((channel, i) => sprite[i - i % 4 + 3] !== 255 || channel === actual[i]);
        }

        window.dispatchEvent(new KeyboardEvent('keydown', { key }));
        const walking = matches(stride);
        window.dispatchEvent(new KeyboardEvent('keyup', { key }));
        await new Promise(resolve => setTimeout(resolve, 220));
        return { walking, idle: matches(0) };
      }, { key, x, y, row, stride });
      assert.deepEqual(poses, { walking: true, idle: true }, key);
    }
  } finally {
    await page.close();
  }
});

test('a drawn map persists, can be reopened, and plays with its configured objects', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(url);
    await page.getByRole('link', { name: 'Map editor' }).click();
    await page.locator('#editor-form:not([inert])').waitFor();
    await page.getByLabel('Map name').fill('Test Workshop');
    await page.getByRole('button', { name: '3, 4: Floor', exact: true }).click();
    await page.getByRole('button', { name: 'Terminal', exact: true }).click();
    await page.getByRole('button', { name: '2, 3: Floor', exact: true }).click();
    await page.getByLabel('Terminal label').fill('Restore power');
    await page.getByLabel('Objective label (optional)').fill('Power the workshop');
    await page.getByRole('button', { name: 'Door', exact: true }).click();
    await page.getByRole('button', { name: '2, 5: Floor', exact: true }).click();
    await page.getByLabel('Destination').selectOption('elevator');
    await page.getByRole('checkbox', { name: /Restore power/ }).check();
    const saving = page.waitForResponse(response =>
      response.url() === url + '/api/maps' && response.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Save map', exact: true }).click();
    const response = await saving;
    assert.equal(response.status(), 200, await response.text());
    await page.getByText('Map saved.', { exact: true }).waitFor();

    const [file] = await readdir(mapDirectory);
    const { id, map } = JSON.parse(await readFile(join(mapDirectory, file), 'utf8'));
    assert.deepEqual(map.walls, [[3, 4]]);
    await page.reload();
    await page.getByLabel('Open map').selectOption(id);
    await page.getByRole('button', { name: '3, 4: Wall', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Save & play' }).click();
    await page.waitForURL('**/?map=*');
    await page.clock.install();
    await page.getByRole('button', { name: /Rook.*Test Workshop/ }).click();
    await expectText(page, '#location', 'Test Workshop');
    await expectText(page, '#objectives', 'Power the workshop');

    await press(page, 'ArrowDown');
    await page.getByRole('button', { name: /Interact/ }).click();
    await expectText(page, '#status', 'Access denied');
    await press(page, 'ArrowUp');
    await press(page, 'ArrowRight');
    await press(page, 'ArrowUp');
    await page.getByRole('button', { name: /Interact/ }).click();
    await expectText(page, '#status', 'Restore power complete');
    await expectText(page, '#objectives', '✓ Power the workshop');
    await press(page, 'ArrowDown');
    await press(page, 'ArrowDown');
    await page.getByRole('button', { name: /Interact/ }).click();
    await expectText(page, '#location', 'Freight Elevator');
  } finally {
    await page.close();
  }
});

test('a larger room retains its dimensions and plays beyond the default grid', async () => {
  const page = await browser.newPage({ viewport: { width: 760, height: 450 } });
  try {
    await page.goto(url + '/map-editor.html');
    await page.getByLabel('Map name').fill('Large Hangar');
    await page.getByLabel('Width').fill('32');
    await page.getByLabel('Height').fill('24');
    await page.getByRole('button', { name: 'Resize grid' }).click();
    const overview = page.getByLabel('Map overview navigator');
    const overviewBounds = await overview.boundingBox();
    await overview.click({ position: { x: overviewBounds.width - 5, y: overviewBounds.height - 5 } });
    const viewport = page.locator('#board-viewport');
    assert.ok(await viewport.evaluate(element => element.scrollLeft > 0 && element.scrollTop > 0));
    await overview.press('ArrowLeft');
    assert.ok(await viewport.evaluate(element => element.scrollLeft < element.scrollWidth - element.clientWidth));
    await page.getByLabel('X', { exact: true }).fill('30');
    await page.getByLabel('Y', { exact: true }).fill('22');
    await page.getByRole('button', { name: 'Go to tile' }).click();
    await page.getByRole('button', { name: 'Spawn', exact: true }).click();
    await page.getByRole('button', { name: '28, 22: Floor', exact: true }).click();
    await page.getByRole('button', { name: 'Terminal', exact: true }).click();
    await page.getByRole('button', { name: '30, 22: Floor', exact: true }).click();
    await page.getByLabel('Terminal label').fill('Inspect hangar');
    await page.getByLabel('Width').fill('16');
    await page.getByRole('button', { name: 'Resize grid' }).click();
    await expectText(page, '#editor-status', 'before shrinking');
    await page.getByLabel('Width').fill('32');
    await page.getByRole('button', { name: 'Save & play' }).click();
    await page.waitForURL('**/?map=*');
    await page.clock.install();
    await page.getByRole('button', { name: /Rook.*Large Hangar/ }).click();
    const canvas = page.locator('#map');
    assert.equal(await canvas.getAttribute('width'), '512');
    assert.equal(await canvas.getAttribute('height'), '384');
    assert.ok(await canvas.evaluate(element => element.parentElement.scrollTop > 0));
    await press(page, 'ArrowRight');
    await page.getByRole('button', { name: /Interact/ }).click();
    await expectText(page, '#status', 'Inspect hangar complete');
  } finally {
    await page.close();
  }
});

test('movement has a fixed cadence and walking continues against a wall', async () => {
  const page = await browser.newPage();
  try {
    await page.clock.install();
    await page.goto(url);
    await page.getByRole('button', { name: /Vale/ }).click();
    await page.evaluate(async () => {
      const sheet = new Image();
      sheet.src = '/assets/characters/vale/vale-walk.png';
      await sheet.decode();
    });
    await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 500));
    for (let i = 0; i < 8; i++) await page.keyboard.down('ArrowLeft');
    const savePosition = async () => {
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      return page.evaluate(() => JSON.parse(localStorage.getItem('ultra-rift-save')).at);
    };
    const frame = () => page.locator('#map').evaluate(canvas =>
      [...canvas.getContext('2d').getImageData(16, 64, 16, 16).data]);
    assert.deepEqual(await savePosition(), [1, 4]);
    const first = await frame();
    await page.clock.runFor(180);
    assert.deepEqual(await savePosition(), [1, 4]);
    assert.notDeepEqual(await frame(), first);
    await page.keyboard.up('ArrowLeft');
    const idle = await frame();
    await page.clock.runFor(400);
    assert.deepEqual(await frame(), idle);
    assert.deepEqual(await savePosition(), [1, 4]);

    for (let i = 0; i < 8; i++) await page.keyboard.down('ArrowRight');
    assert.deepEqual(await savePosition(), [2, 4]);
    await page.clock.runFor(180);
    await page.keyboard.up('ArrowRight');
    assert.deepEqual(await savePosition(), [3, 4]);
  } finally {
    await page.close();
  }
});

test('equipped weapons change movement speed', async () => {
  const page = await browser.newPage();
  try {
    await page.clock.install();
    await page.goto(url);
    const save = {
      version: 1, hero: 'rook', map: 'holding', at: [2, 4], facing: 'down',
      inventory: ['baton', 'shield'], equipped: null, done: [], combat: null, hp: 24
    };
    await page.evaluate(save => localStorage.setItem('ultra-rift-save', JSON.stringify(save)), save);
    await page.reload();
    await page.getByRole('button', { name: 'Load save' }).click();
    await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 500));
    for (const [weapon, speed, x] of [['Shock baton', 12, 4], ['Riot shield', 8, 3]]) {
      await page.evaluate(save => localStorage.setItem('ultra-rift-save', JSON.stringify(save)), save);
      await page.getByRole('button', { name: 'Load save' }).click();
      await page.getByRole('button', { name: new RegExp(weapon) }).click();
      await expectText(page, '#stats', 'SPD ' + speed);
      await page.keyboard.down('ArrowRight');
      await page.clock.runFor(150);
      await page.keyboard.up('ArrowRight');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('ultra-rift-save')).at), [x, 4]);
    }
  } finally {
    await page.close();
  }
});

test('tapping Shift sprints until movement stops', async () => {
  const page = await browser.newPage();
  try {
    await page.clock.install();
    await page.goto(url);
    await page.getByRole('button', { name: /Rook/ }).click();
    await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 500));
    const savePosition = async () => {
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      return page.evaluate(() => JSON.parse(localStorage.getItem('ultra-rift-save')).at);
    };
    await page.keyboard.down('ArrowRight');
    await page.keyboard.press('Shift');
    await page.clock.runFor(230);
    assert.deepEqual(await savePosition(), [5, 4]);
    await page.keyboard.up('ArrowRight');
    await page.clock.runFor(200);
    assert.deepEqual(await savePosition(), [5, 4]);

    await page.keyboard.down('ArrowRight');
    await page.clock.runFor(140);
    await page.keyboard.up('ArrowRight');
    assert.deepEqual(await savePosition(), [6, 4]);

    await page.clock.runFor(200);
    await page.keyboard.down('Shift');
    await page.keyboard.down('ArrowRight');
    await page.keyboard.up('Shift');
    await page.clock.runFor(120);
    await page.keyboard.up('ArrowRight');
    assert.deepEqual(await savePosition(), [8, 4]);
  } finally {
    await page.close();
  }
});

test('a 10,000 by 10,000 map draws and plays near its far corner', async () => {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  try {
    await page.goto(url + '/map-editor.html');
    await page.getByLabel('Map name').fill('Far Corner');
    await page.getByLabel('Width').fill('10000');
    await page.getByLabel('Height').fill('10000');
    await page.getByRole('button', { name: 'Resize grid' }).click();
    await page.getByLabel('X', { exact: true }).fill('9995');
    await page.getByLabel('Y', { exact: true }).fill('9995');
    await page.getByRole('button', { name: 'Go to tile' }).click();
    await page.getByRole('button', { name: '9996, 9994: Floor', exact: true }).click();
    await page.getByRole('button', { name: 'Spawn', exact: true }).click();
    await page.getByRole('button', { name: '9996, 9995: Floor', exact: true }).click();
    await page.getByRole('button', { name: 'Terminal', exact: true }).click();
    await page.getByRole('button', { name: '9998, 9995: Floor', exact: true }).click();
    assert.ok(await page.locator('#board button').count() < 1000);
    assert.equal(await page.locator('#overview').getAttribute('width'), '288');
    await page.getByRole('button', { name: 'Save & play' }).click();
    await page.getByRole('button', { name: /Rook.*Far Corner/ }).click();
    assert.equal(await page.locator('#map').getAttribute('width'), '512');
    await page.clock.install();
    await press(page, 'ArrowUp');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('ultra-rift-save')).at), [9996, 9995]);
    await press(page, 'ArrowRight');
    await page.getByRole('button', { name: /Interact/ }).click();
    await expectText(page, '#status', 'Use terminal complete');
  } finally {
    await page.close();
  }
});

test('custom armor persists, can be placed on a map, and changes equipped stats', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(url);
    await page.getByRole('link', { name: 'Equipment editor' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Runner Vest');
    await page.getByLabel('Type').selectOption('armor');
    await page.getByLabel('Defense', { exact: true }).fill('3');
    await page.getByLabel('Speed', { exact: true }).fill('4');
    await page.getByLabel('Max health').fill('8');
    await page.getByRole('button', { name: 'Save equipment' }).click();
    await page.getByText('Equipment saved.', { exact: true }).waitFor();
    const [file] = await readdir(equipmentDirectory);
    const { id, item } = JSON.parse(await readFile(join(equipmentDirectory, file), 'utf8'));
    assert.deepEqual(item, { name: 'Runner Vest', kind: 'armor', attack: 0, defense: 3, speed: 4, health: 8 });
    await page.reload();
    await page.getByLabel('Open item').selectOption(id);
    assert.equal(await page.getByLabel('Speed', { exact: true }).inputValue(), '4');

    await page.getByRole('link', { name: 'Map editor' }).click();
    await page.getByLabel('Map name').fill('Gear Workshop');
    await page.getByRole('button', { name: 'Equipment', exact: true }).click();
    await page.getByRole('button', { name: '3, 4: Floor', exact: true }).click();
    await page.getByLabel('Equipment item').selectOption(id);
    await page.getByRole('button', { name: '2, 3: Floor', exact: true }).click();
    await page.getByRole('button', { name: 'Save & play' }).click();
    await page.getByRole('button', { name: /Rook.*Gear Workshop/ }).click();
    await page.getByRole('button', { name: /Interact/ }).click();
    await page.getByRole('button', { name: /Interact/ }).click();
    await page.getByRole('button', { name: /Shock baton/ }).click();
    await page.getByRole('button', { name: /Runner Vest/ }).click();
    await expectText(page, '#stats', 'HP 24/32 · ATK 15 · DEF 9 · SPD 16');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Load save' }).click();
    await expectText(page, '#stats', 'HP 24/32 · ATK 15 · DEF 9 · SPD 16');
    await page.getByRole('button', { name: /Runner Vest/ }).click();
    await expectText(page, '#stats', 'HP 24/24 · ATK 15 · DEF 6 · SPD 12');
  } finally {
    await page.close();
  }
});

test('Pages build runs under a project path without the editor APIs', async () => {
  const page = await browser.newPage();
  const base = 'https://example.test/ultra-rift/';
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => errors.push(request.url()));
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (!url.startsWith(base)) return route.abort();
    const file = new URL(url).pathname.slice('/ultra-rift/'.length) || 'index.html';
    try {
      await route.fulfill({ path: join('dist', file) });
    } catch {
      await route.abort();
    }
  });
  try {
    await page.goto(base);
    assert.equal(await page.locator('a[href*="editor"]').count(), 0);
    const { fetchMaps } = await import('../dist/src/custom-content.js');
    assert.equal(await page.locator('#custom-map option').count(), 1 + (await fetchMaps()).length);
    await page.getByRole('button', { name: /Vale/ }).locator('img').waitFor();
    await page.getByRole('button', { name: /Vale/ }).click();
    await expectText(page, '#location', 'Power Maintenance');
    await page.click('#save');
    await page.reload();
    await page.click('#load');
    await expectText(page, '#location', 'Power Maintenance');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});
