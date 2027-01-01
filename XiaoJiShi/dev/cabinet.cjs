// Check the outdoor cabinet in isolation, including shadows throughout a lift.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { chromium } = require('playwright');
const packed = process.argv.includes('--packed');
const url = pathToFileURL(path.resolve(__dirname, packed ? '../小集市.html' : '../index.html')).href;

async function inspect(browser) {
  const page = await browser.newPage({ viewport:{width:1280,height:800}, hasTouch:true });
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if (m.type()==='error') errors.push(m.text().slice(0,200)); });
  await page.goto(url+'#claw');
  await page.waitForSelector('#clawShop');
  const capture = tag => page.screenshot({path:'verification/machine-'+tag+'.png',scale:'css'});
  const viewport = async (width,height) => {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(240);
  };
  const fits = async () => {
    const overlap = await page.evaluate(() => {
      const ids = ['.claw-legend','#clawCount','#clawShop','.dpad','#clawDrop'];
      const rects = ids.map(id=>document.querySelector(id).getBoundingClientRect());
      return ids.filter((id,i)=>{
        const a=rects[i];
        return a.width && (a.left < 0 || a.right > innerWidth || a.bottom > innerHeight ||
          rects.some((b,j)=>j<i && b.width && b.bottom>a.top && b.top<a.bottom && b.left<a.right && b.right>a.left));
      });
    });
    assert.deepEqual(overlap,[]);
  };
  const sizes = [[320,568],[844,390],[768,1024],[1280,800]];
  for (const size of sizes) {
    await viewport(...size);
    await capture('ready-'+size[0]);
    await fits();
  }
  await page.evaluate(()=>{
    const sync = Toy.Batches.prototype.sync;
    const step = ClawGame.ClawMachine.prototype.step;
    window.probe = { frames:0, shadows:0, invalid:0, lifted:false, caught:false };
    Toy.Batches.prototype.sync = function () {
      sync.call(this);
      probe.frames++;
      this.rigs.traverseVisible(obj=>{
        if (!obj.isMesh || obj.material === Toy.material) return;
        probe.shadows++;
        const m = obj.matrixWorld.elements;
        if (!(m[13] > .016 && m[13] < .026 && Math.abs(m[1])+Math.abs(m[5]) < .001)) probe.invalid++;
      });
    };
    ClawGame.ClawMachine.prototype.step = function(dt, input, event) {
      if (probe.pause) return;
      if (this.phase === 'dropping') this.random = () => .1;
      step.call(this,dt,input,event);
      if (this.held?.y > .94 && !probe.lifted) probe.pause = probe.lifted = true;
      if (this.caught) probe.caught = true;
      if (this.plushies.some(p=>p.state==='tray' && p.y < -1.1)) probe.delivered = true;
    };
  });
  await page.tap('#clawBuy5');
  await page.tap('#clawDrop');
  await page.waitForFunction(()=>probe.lifted,null,{timeout:6500});
  await capture('lift');
  await page.evaluate(()=>{probe.pause=false;});
  await page.waitForFunction(()=>probe.caught,null,{timeout:6500});
  await page.waitForSelector('#clawDrop:enabled');
  await capture('tray');
  for (const size of sizes) {
    await viewport(...size);
    await capture('play-'+size[0]);
    await fits();
  }
  const probe = await page.evaluate(()=>window.probe);
  assert(probe.shadows >= probe.frames * 9);
  assert.equal(probe.invalid,0);
  assert.equal(probe.delivered,true);
  assert.deepEqual(errors,[]);
  console.log(probe);
}
(async()=>{
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try { await inspect(browser); } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
