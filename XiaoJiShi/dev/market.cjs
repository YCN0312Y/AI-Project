// Browser check for the walkable XiaoJiShi market scene, stall entry, and return flow.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const packed = process.argv.includes('--packed');
const url = pathToFileURL(path.resolve(__dirname, packed ? '../小集市.html' : '../index.html')).href;

async function inspect(browser, width, height, name) {
  const mobile = width < height;
  const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    if (!r.url().startsWith('file:') || (packed && r.url() !== url)) errors.push(r.url());
  });
  await page.goto(url);
  await page.waitForTimeout(700);
  assert(await page.locator('#market').isVisible());
  assert(await page.locator('#game').isHidden());
  assert(await page.evaluate(() => [...document.images].filter(i => i.offsetParent !== null).every(i => i.complete && i.naturalWidth > 0)));
  await page.screenshot({ path: 'verification/market-' + name + '.png', scale: 'css' });

  // Walk north toward the Goose Ring Toss stall using keyboard (desktop) or stall pin click (mobile)
  if (!mobile) {
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(750);
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(250);
    assert(await page.locator('#enterPrompt').isVisible());
    assert(await page.locator('#marketSpeech').isVisible());
    await page.screenshot({ path: 'verification/market-' + name + '-near.png', scale: 'css' });
    await page.click('#enterStall');
  } else {
    await page.tap('#gooseSignPin');
    await page.locator('#game').waitFor({ state: 'visible', timeout: 5000 });
  }

  await page.locator('#game').waitFor({ state: 'visible', timeout: 4000 });
  assert(await page.locator('#market').isHidden());
  await page.click('#buy');
  assert.equal(await page.locator('#coins').textContent(), '90');
  await page.click('#toMarket');
  await page.locator('#market').waitFor({ state: 'visible', timeout: 4000 });
  assert.equal(await page.locator('#marketCoins').textContent(), '90');
  assert.match(await page.locator('#goosePinBadge').textContent(), /剩 20 圈/);
  assert.deepEqual(errors, []);
  console.log('market', name, 'OK');
  await page.close();
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
  try {
    for (const entry of [[1440, 900, 'desktop'], [390, 844, 'phone']]) await inspect(browser, ...entry);
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
