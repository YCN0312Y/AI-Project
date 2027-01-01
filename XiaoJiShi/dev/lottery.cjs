// End-to-end scratch-off checks. Only the ticket generator gets a fixed test seed.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const packed = process.argv.includes('--packed');
const url = pathToFileURL(path.resolve(__dirname, packed ? '../小集市.html' : '../index.html')).href;

async function play(browser, mobile) {
  const name = mobile ? 'phone' : 'desktop';
  const viewport = mobile ? { width:390, height:844 } : { width:1440, height:900 };
  const page = await browser.newPage({ viewport, isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce' });
  const errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 250)); });
  const click = id => mobile ? page.tap('#'+id) : page.click('#'+id);
  const capture = tag => page.screenshot({path:'verification/lottery-'+tag+'-'+name+'.png', scale:'css'});
  const check = async (balance, spent, won, canSettle) => {
    const state = await page.evaluate(() => {
      const value = id => Number(document.getElementById(id).textContent);
      return [value('lotteryCoins'), value('lotterySpent'), value('lotteryScore'), value('lotteryNet'),
        !document.getElementById('lotterySettle').disabled];
    });
    assert.deepEqual(state, [balance, spent, won, won-spent, canSettle]);
  };
  // Start with 100 to exercise the insufficient-funds dialog after spending 90.
  await page.addInitScript(key=>{
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({coins:100,stalls:{}}));
  }, require('../Source/js/wallet.js').KEY);
  await page.goto(url+'#lottery');
  await page.waitForSelector('#lotteryTiers');
  await page.evaluate(() => {
    const proto = LotteryGame.LotteryBooth.prototype, generate = proto.generateTicket;
    let n = 46;
    proto.generateTicket = function (tier) {
      this.random = () => ((n = Math.imul(n, 1664525) + 1013904223 >>> 0) / 4294967296);
      return generate.call(this, tier);
    };
  });
  await check(100, 0, 0, false);
  await click('lotteryBuy_lucky20');
  await check(80, 20, 0, false);
  if (mobile) {
    await click('lotteryRevealAll');
  } else {
    const { x, y, width, height } = await page.locator('#scratchCanvas').boundingBox();
    for (const ratio of [.18, .33, .67, .82]) {
      await page.mouse.move(x+4, y+height*ratio);
      await page.mouse.down();
      await page.mouse.move(x+width-4, y+height*ratio, {steps:12});
      await page.mouse.up();
    }
  }
  await check(80, 20, 100, true);
  await click('lotteryAgain');
  await check(60, 40, 100, false);
  await click('lotteryRevealAll');
  await check(60, 40, 120, true);
  await click('lotterySwitch');
  await check(60, 40, 120, true);
  await page.waitForTimeout(1150);
  assert.equal(await page.locator('.ticket-choice').count(),8);
  assert.deepEqual(await page.locator('#lotteryTiers .face-prize b').allTextContents(),
    ['200','500','1000','2000','200','500','1000','2000']);
  await capture('tiers');
  await click('lotteryBuy_goose50');
  await check(10, 90, 120, false);
  await click('lotteryRevealAll');
  await check(10, 90, 145, true);
  await click('lotteryAgain');
  assert.match(await page.textContent('#lotteryDesc'), /145 元/);
  await click('lotteryPanelClose');
  await check(10, 90, 145, true);
  await click('lotteryToMarket');
  await page.waitForSelector('#leavePanel');
  assert.match(await page.textContent('#leaveDesc'), /145 元/);
  await click('leaveStay');
  await page.waitForSelector('#lotteryResultBar');
  await check(10, 90, 145, true);
  await page.reload();
  await page.waitForSelector('#lotteryResultBar');
  await check(10, 90, 145, true);
  if (mobile) {
    for (const [width,height] of [[320,568],[844,390]]) {
      await page.setViewportSize({width,height});
      await page.waitForTimeout(180);
      await capture('result-'+width);
      for (const selector of ['#lotterySettle', '#lotteryAgain', '#lotterySwitch']) {
        const box = await page.locator(selector).boundingBox();
        assert(box && box.y >= 0 && box.y + box.height <= height && box.x >= 0 && box.x + box.width <= width, selector);
      }
    }
    await page.setViewportSize(viewport);
  }
  await page.waitForTimeout(220);
  await capture('result');
  await click('lotterySettle');
  await page.evaluate(() => document.getElementById('lotterySettle').click());
  await check(155, 0, 0, false);
  assert.match(await page.textContent('#lotteryDesc'), /到账 145 元/);
  assert.match(await page.textContent('#lotteryDesc'), /净收支 \+55 元/);
  await capture('receipt');
  await click('lotteryPanelClose');
  await page.reload();
  await page.waitForSelector('#lotteryTiers');
  await check(155, 0, 0, false);
  await click('lotteryBuy_cat50');
  await check(105,50,0,false);
  await page.reload();
  await page.waitForSelector('#ticketTitle');
  assert.equal(await page.textContent('#ticketTitle'),'福猫送宝');
  assert.match(await page.textContent('#ticketMax'),/最高奖 500 元/);
  await check(105,50,0,false);
  assert.deepEqual(errors, []);
  console.log(name, 'OK: paid 90, held 145, collected once, balance 155, bought and restored second-shelf ticket');
  await page.close();
}

(async () => {
  const browser = await chromium.launch({channel:'chrome', headless:true, args:['--enable-unsafe-swiftshader']});
  try { await Promise.all([play(browser, false), play(browser, true)]); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
