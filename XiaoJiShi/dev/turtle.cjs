// Run from the game folder with node dev/turtle.cjs [--packed].
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const packed = process.argv.includes('--packed');
const url = pathToFileURL(path.resolve(__dirname, packed ? '../小集市.html' : '../index.html')).href;
const names = ['小红', '小黄', '小白', '小紫'];

async function play(browser, mobile) {
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 200)); });
  const click = selector => mobile ? page.tap(selector) : page.click(selector);
  const prices = () => page.locator('.turtle-card b').evaluateAll(nodes => nodes.map(n => parseInt(n.textContent)));
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('streetFair.save.v1')));
  await page.goto(url + '#turtle');
  await page.waitForSelector('#turtleStart');
  if (mobile) {
    for (const [width, height] of [[320, 568], [844, 390], [568, 320]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: 'verification/turtle-' + width + '.png' });
      const clear = await page.locator('#turtle').evaluate(el => {
        // The plane runs from -3.3 to +3.3, including paving outside the front fence at +2.32.
        const top = parseFloat(el.style.getPropertyValue('--track-top'));
        const bottom = parseFloat(el.style.getPropertyValue('--track-bottom'));
        const fence = top + (bottom - top) * (3.3 + 2.32) / 6.6;
        return el.querySelector('#turtleBetPanel').getBoundingClientRect().top >= fence;
      });
      assert(clear, 'bet panel covers the track at width ' + width);
    }
    await page.setViewportSize(viewport);
  }
  assert.deepEqual(await page.locator('.turtle-card strong').allTextContents(), names);
  const lineups = [await prices()];
  let balance = 1000;
  for (const round of [0, 1]) {
    const odds = lineups[round];
    assert.deepEqual([...odds].sort(), [2, 3, 4, 5]);
    const id = odds.indexOf(round ? 2 : 5);
    await click('#pickTurtle' + id);
    await click('#turtleBet5');
    await click('#turtleHelp');
    assert.match(await page.textContent('#turtleDesc'), /每局重新分配/);
    await click('#turtlePrimary');
    assert.deepEqual(await prices(), odds);
    const preview = await page.textContent('#turtleStart');
    assert(preview.includes(names[id]) && preview.includes('可赢 ' + 5 * odds[id] + ' 元'));
    await click('#turtleStart');
    const bet = (await save()).stalls.turtle;
    assert.equal(bet.turtleId, id);
    assert.equal(bet.odds, odds[id]);
    assert.deepEqual(bet.oddsById, odds);
    if (!round) await page.reload();
    await page.waitForSelector('#turtleCheer');
    assert.deepEqual(await prices(), odds);
    assert.equal((await save()).coins, balance - 5);
    await click('#turtleCheer');
    await page.waitForSelector('#turtlePanel[open]', { timeout: 20000 });
    const desc = await page.textContent('#turtleDesc');
    const winner = names.findIndex((name, i) => desc.includes('冠军是 ' + (i + 1) + '号 ' + name + '（' + odds[i] + '倍）'));
    assert(winner >= 0, desc);
    assert(desc.includes('你押了 ' + (id + 1) + '号 ' + names[id] + '（' + odds[id] + '倍）'));
    balance += (winner === id ? 5 * odds[id] : 0) - 5;
    const after = await save();
    assert.equal(after.coins, balance);
    assert.equal(after.stalls.turtle, null);
    if (round) {
      await click('#turtleSecondary');
      await page.waitForSelector('#market');
      await page.waitForTimeout(500);
      await page.screenshot({ path: 'verification/turtle-stall-' + (mobile ? 'phone' : 'desktop') + '.png' });
      await click('#enterStall');
    } else {
      await click('#turtlePrimary');
    }
    await page.waitForSelector('#turtleStart');
    const next = await prices();
    assert(next.every((price, i) => price !== odds[i]));
    lineups.push(next);
  }
  assert.deepEqual(errors, []);
  console.log(viewport.width, 'OK', lineups, 'balance', balance);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
  try {
    await Promise.all([play(browser, false), play(browser, true)]);
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
