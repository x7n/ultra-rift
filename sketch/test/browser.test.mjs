import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { existsSync } from 'node:fs';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
import { createGameServer } from '../server.mjs';

const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let browser, server, url;

before(async () => {
  const executablePath = process.env.CHROME_PATH ||
    (existsSync(chromium.executablePath()) || !existsSync(systemChrome) ? undefined : systemChrome);
  browser = await chromium.launch({ executablePath });
  server = createGameServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function press(page, key, count = 1) {
  for (let i = 0; i < count; i++) await page.keyboard.press(key);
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
      await page.goto(url);
      if (route.hero === 'Rook') await page.getByLabel(/Enable Aftershock/).check();
      const choice = page.getByRole('button', { name: new RegExp(route.hero) });
      await choice.locator('img').waitFor({ state: 'visible' });
      await choice.click();
      await expectText(page, '#location', route.map);
      await page.getByRole('button', { name: 'Move right' }).click();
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
        await new Promise(resolve => setTimeout(resolve, 160));
        return { walking, idle: matches(0) };
      }, { key, x, y, row, stride });
      assert.deepEqual(poses, { walking: true, idle: true }, key);
    }
  } finally {
    await page.close();
  }
});
