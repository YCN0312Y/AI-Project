// Exercise user-specified amounts through the page, rather than calling launch.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const packed=process.argv.includes('--packed');
const url=pathToFileURL(path.resolve(__dirname,packed?'../小集市.html':'../index.html')).href + '#goose';

async function run(browser,width,height,name) {
  const mobile=height>width;
  const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const capture=tag=>page.screenshot({path:'verification/'+name+'-'+tag+'.png',scale:'css'});
  const tap=sel=>mobile?page.tap(sel):page.click(sel);
  const n=async id=>Number(await page.locator(id).textContent());
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('streetFair.save.v1')).stalls.goose);
  const watch=()=>page.evaluate(()=>{
    const draw=Stage.prototype.draw;
    Stage.prototype.draw=function(...args){
      window.stageLive=this;
      return draw.apply(this,args);
    };
  });
  const cdp=await page.context().newCDPSession(page);
  async function swing(count) {
    const start=Date.now()/1000-.16;
    for(const [i,v] of [.85,.65,.65].entries()){
      const timestamp=start+[0,.123,.127][i],x=width*.5,y=height*v;
      if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:['touchStart','touchMove','touchEnd'][i],
          touchPoints:i===2?[]:[{x,y}],timestamp});
      else await cdp.send('Input.dispatchMouseEvent',{type:['mousePressed','mouseMoved','mouseReleased'][i],
          x,y,timestamp,button:'left',buttons:i===2?0:1,clickCount:1});
    }
    await page.waitForFunction(k=>window.stageLive?.round.shots.filter(s=>s.age<.48).length===k,count,{timeout:4000});
  }
  await page.goto(url);
  await watch();
  if (process.argv.includes('--refill')) {
    const useMax=async()=>{
      await tap('#custom');
      await tap('#allRings');
      const count=Number(await page.inputValue('#amount'));
      await tap('#primary');
      return count;
    };
    await tap('#buy');
    await tap('#custom');
    await page.fill('#amount','7');
    await tap('#primary');
    await swing(7);
    await page.waitForFunction(()=>stageLive.round.shots.every(s=>s.resolved));
    assert.equal(await n('#left'),13);
    await tap('#refill');
    const before=await state();
    const time=await page.evaluate(()=>stageLive.round.time);
    await page.waitForTimeout(270);
    await capture('refill');
    assert.equal(await page.evaluate(()=>stageLive.round.time),time);
    await tap('#primary');
    assert.equal(await n('#coins'),90+before.score);
    assert.equal(await n('#left'),13);
    await tap('#refill');
    await tap('#add100');
    assert.equal(await n('#coins'),40+before.score);
    assert.equal(await n('#left'),113);
    assert.equal((await state()).total,120);
    for(const k of ['caught','score','royal','perThrow','streak']) assert.equal((await state())[k],before[k]);
    assert(!('bestStreak' in await state()));
    await capture('refilled');
    await page.reload();
    await watch();
    assert.equal(await n('#left'),113);
    assert.equal(await page.textContent('#custom'),'7圈');
    assert.equal(await n('#coins'),40+before.score);
    await tap('#refill');
    await tap('#add50');
    assert.equal(await n('#left'),163);
    assert.equal(await n('#coins'),15+before.score);
    await tap('#refill');
    assert(await page.isDisabled('#add100'));
    await page.keyboard.press('Escape');
    await page.waitForSelector('#panel',{state:'hidden'});
    assert.equal(await useMax(),100);
    await swing(100);
    await page.waitForFunction(()=>stageLive.round.shots.every(s=>s.resolved));
    assert.equal(await n('#left'),63);
    assert.equal(await useMax(),63);
    await swing(63);
    await page.waitForFunction(()=>Number.isFinite(stageLive.round.finishAt));
    await tap('#refill');
    await tap('#add20');
    assert.equal(await n('#left'),20);
    assert.equal(await n('#coins'),5+await n('#score'));
    await page.waitForTimeout(1350);
    assert(!await page.isVisible('#panel'));
    assert.equal(await useMax(),20);
    await swing(20);
    await page.waitForSelector('#panel[open]',{timeout:9000});
    const score=await n('#score');
    const desc=await page.textContent('#desc');
    assert(desc.includes('本局共买 190 圈，花费 95 元'));
    assert(desc.includes('本局收支 '+(score-95)+' 元'));
    assert.equal(await n('#coins'),5+score);
    assert.equal(await page.textContent('#primary'),'10 元再买 20 圈');
    assert.equal(await state(),null);
    assert.deepEqual(errors,[]);
    console.log(name,'refills, reload, spending, late purchase and replay OK',score);
    await page.close();
    return;
  }
  await tap('#buy100');
  assert.equal(await n('#coins'),50);
  assert.equal(await n('#left'),100);
  assert.equal((await state()).total,100);
  await tap('#custom');
  for (const bad of ['0','-1','101','7.2','']) {
    await page.fill('#amount',bad);
    assert(await page.isDisabled('#primary'));
  }
  await page.fill('#amount','36');
  await tap('#more');
  assert.equal(await page.inputValue('#amount'),'37');
  assert.equal(await page.inputValue('#slider'),'37');
  await capture('custom');
  await tap('#primary');
  assert.equal((await state()).perThrow,37);
  assert.equal(await n('#coins'),50);
  assert.equal(await n('#left'),100);
  await page.reload();
  await watch();
  assert.equal(await page.textContent('#custom'),'37圈');
  await tap('#custom');
  await tap('#allRings');
  assert.equal(await page.inputValue('#amount'),'100');
  await tap('#secondary');
  assert.equal((await state()).perThrow,37);
  await capture('selected37');
  await swing(37);
  assert.equal(await n('#left'),63);
  await page.waitForFunction(()=>stageLive.round.shots.every(s=>s.resolved));
  await tap('#custom');
  assert.equal(await page.getAttribute('#amount','max'),'63');
  await tap('#allRings');
  await tap('#primary');
  assert.equal((await state()).perThrow,63);
  await swing(63);
  await page.waitForSelector('#panel[open]',{timeout:10000});
  const result=await page.evaluate(()=>{
    const {score,caught,royal,total}=stageLive.round;
    return {score,caught,royal,total};
  });
  assert.equal(result.total,100);
  assert.equal(result.score,result.caught+4*result.royal);
  assert.equal(await n('#coins'),50+result.score);
  assert((await page.textContent('#desc')).includes('命中率 '+result.caught+'%'));
  assert((await page.textContent('#desc')).includes('本局收支 '+(result.score-50)+' 元'));
  assert.equal(await state(),null);
  await capture('settlement');
  await tap('#primary');
  assert.equal(await n('#left'),100);
  assert.equal(await n('#coins'),result.score);
  await tap('#custom');
  await tap('#allRings');
  await tap('#primary');
  await swing(100);
  await page.waitForTimeout(175);
  await capture('throw100');
  await page.waitForSelector('#panel[open]',{timeout:10000});
  const earned=await n('#score');
  assert.equal(await n('#coins'),result.score+earned);
  await tap('#secondary');
  if (result.score+earned<50) {
    await tap('#buy100');
    assert.equal(await page.textContent('#heading'),'余额不足');
    assert.equal(await n('#coins'),result.score+earned);
    await tap('#primary');
  }
  assert(await page.isVisible('#buy50'));
  assert.deepEqual(errors,[]);
  console.log(name,'37 + 63 and 100 OK',result,'second score',earned);
  await page.close();
  const fresh=await browser.newPage({viewport:{width,height}});
  await fresh.goto(url);
  await fresh.click('#buy50');
  assert.equal(await fresh.textContent('#coins'),'75');
  assert.equal(await fresh.textContent('#left'),'50');
  await fresh.reload();
  assert.equal(await fresh.textContent('#coins'),'75');
  assert.equal(await fresh.textContent('#left'),'50');
  await fresh.close();
}
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    for (const args of [[1440,900,'desktop'],[390,844,'phone']]) await run(browser,...args);
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
