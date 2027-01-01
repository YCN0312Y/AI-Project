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
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text().slice(0,350));});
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

  assert.equal(await page.locator('#market .stall-pin, #market .pin-badge').count(), 0);
  assert.equal(await page.locator('#stallBar, .market-title').count(), 0);
  // Walk up by keyboard on desktop or tap the canopy itself on mobile.
  if (!mobile) {
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyA');
    await page.locator('#enterPrompt').waitFor({state:'visible',timeout:5000});
    await page.keyboard.up('KeyA');
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(250);
    assert(await page.locator('#enterPrompt').isVisible());
    assert(await page.locator('#marketSpeech').isVisible());
    await page.screenshot({ path: 'verification/market-' + name + '-near.png', scale: 'css' });
    await page.click('#enterStall');
  } else {
    const point = await page.evaluate(() => {
      const booth = Market.STALLS.find(s => s.id === 'goose');
      return MarketLive.stage.project(booth.x, 3.66, booth.z + 1.2);
    });
    await page.touchscreen.tap(point.x, point.y);
    await page.locator('#game').waitFor({ state: 'visible', timeout: 5000 });
  }

  await page.locator('#game').waitFor({ state: 'visible', timeout: 4000 });
  assert(await page.locator('#market').isHidden());
  await page.click('#buy');
  assert.equal(await page.locator('#coins').textContent(), String(require('../Source/js/wallet.js').START-10));
  await page.click('#toMarket');
  await page.click('#leaveConfirm');
  await page.locator('#market').waitFor({ state: 'visible', timeout: 4000 });
  assert.equal(await page.locator('#marketCoins').textContent(), String(require('../Source/js/wallet.js').START-10));
  assert.equal(await page.locator('#market .stall-pin, #market .pin-badge').count(), 0);
  assert.doesNotMatch(await page.locator('#enterLabel').textContent(), /剩 20 圈/);
  const capture = id=>page.screenshot({path:'verification/'+id+'-'+name+'.png',scale:'css'});
  const open = async id=>{
    await page.evaluate(k=>MarketLive.enterStall(k,{instant:true,silent:true}),id);
    await page.waitForSelector('#'+id,{timeout:3000});
    await page.waitForTimeout(240);
  };
  await page.waitForTimeout(350);
  await capture('returned');
  await open('claw');
  await capture('cabinet');
  await page.click('#clawBuy5');
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyD');
  await capture('claw');
  await page.click('#clawDrop');
  await open('lottery');
  await page.locator('#lotteryTiers button').first().click();
  const box=await page.locator('#scratchCanvas').boundingBox();
  await page.mouse.move(box.x+8,box.y+box.height*.2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width-8,box.y+box.height*.2,{steps:12});
  await page.mouse.up();
  await capture('ticket');
  await page.click('#lotteryRevealAll');
  assert(await page.locator('#lotteryResultBar').isVisible());
  await open('turtle');
  await capture('turtle');
  await page.click('#turtleStart');
  await page.waitForTimeout(500);
  await capture('racing');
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
