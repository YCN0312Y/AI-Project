// Development only. Run from the project directory with Playwright and Chrome.
const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const packed = process.argv.includes('--packed');
const url = pathToFileURL(path.resolve(__dirname,packed ? '../小集市.html' : '../index.html')).href + '#goose';
async function main() {
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const errors = [];
  try {
    const cases = [[1440,900,'desktop'],[390,844,'phone']];
    if (!packed) cases.push([1280,720,'wide'],[768,1024,'tablet'],[844,390,'landscape'],[320,568,'small']);
    for (const [width,height,name] of cases) {
      const mobile=width<height;
      const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile, deviceScaleFactor:mobile?2:1});
      page.on('pageerror',e=>{console.error(e); errors.push(e.message);});
      page.on('console',m=>{if (['error','warning'].includes(m.type())) console.log(m.type(),m.text().slice(0,500));});
      page.on('request',r=>{ if(!r.url().startsWith('file:') || (packed && r.url()!==url.split('#')[0])) errors.push(r.url()); });
      await page.goto(url);
      await page.waitForTimeout(850);
      const capture=label=>page.screenshot({path:'verification/'+label+'.png',scale:'css', animations:'disabled'});
      await capture(name);
      assert.equal(await page.locator('#panel').isVisible(),false);
      assert(await page.evaluate(()=>[...document.images].every(img=>img.complete && img.naturalWidth>0)));
      const fps=await page.evaluate(async()=>{
        const next=()=>new Promise(requestAnimationFrame);
        const start=await next();
        for(let i=0;i<17;i++) await next();
        return Math.round(18000/((await next())-start));
      });
      console.log(name,'sample frames/sec',fps);
      assert.deepEqual(errors,[]);
      assert.equal(await page.locator('#coins').textContent(),'100');
      assert.equal(await page.locator('#left').textContent(),'0');
      await page.mouse.click(width*.3,height*.38);
      assert.equal(await page.locator('#coins').textContent(),'100');
      await page.click('#buy');
      assert.equal(await page.locator('#coins').textContent(),'90');
      assert.equal(await page.locator('#left').textContent(),'20');
      assert(await page.locator('#buy').isHidden());
      if(name==='desktop'||name==='phone'){
        const rings=async n=>assert.equal(await page.locator('#left').textContent(),String(n));
        const grab=async()=>{
          await page.mouse.move(width*.5,height*.855);
          await page.mouse.down();
        };
        async function flick(dx,dy,steps=7) {
          await grab();
          await page.mouse.move(width*(.5+dx),height*(.855-dy),{steps});
          await page.mouse.up();
        }
        await page.mouse.click(width*.55,height*.46);
        await page.mouse.click(width*.5,height*.855);
        await page.mouse.move(width*.5,height*.5);
        await page.mouse.down();
        await page.mouse.move(width*.4,height*.25,{steps:4});
        await page.mouse.up();
        await rings(20);
        await grab();
        await page.mouse.move(width*.39,height*.56,{steps:8});
        await capture(name+'-aim');
        await page.waitForTimeout(155);
        await page.mouse.up();
        await rings(20);
        await flick(-.103,.225);
        await rings(19);
        await page.waitForTimeout(56);
        await capture(name+'-release');
        await page.waitForTimeout(405);
        if(!mobile) await capture('toss');
        assert.equal(await page.locator('#left').textContent(),'19');
        await page.click('#break');
        assert.match(await page.locator('#heading').textContent(),/休息/);
        if(!mobile) await capture('pause');
        await page.click('#primary');
        await page.click('#rules');
        if(mobile) await capture('rules');
        await page.click('#primary');
        await page.click('#audio');
        assert.equal(await page.locator('#audio').getAttribute('aria-label'),'打开音效');
        if(mobile) {
          await page.waitForTimeout(360);
          await page.touchscreen.tap(width*.34,height*.45);
          await rings(19);
          const cdp=await page.context().newCDPSession(page);
          const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{
            type,touchPoints: type==='touchEnd'?[]:[{x,y}]});
          await touch('touchStart',195,723);
          await touch('touchMove',195,591);
          await page.waitForTimeout(160);
          await touch('touchEnd');
          await rings(19);
          await touch('touchStart',195,723);
          for (let n=1;n<=6;n++) await touch('touchMove',195+4*n,723-27*n);
          await touch('touchEnd');
          await rings(18);
        } else {
          await page.waitForTimeout(850);
          const saved=await page.locator('#coins').textContent();
          await page.reload();
          assert.equal(await page.locator('#left').textContent(),'19');
          assert.equal(await page.locator('#coins').textContent(),saved);
          await page.mouse.click(720,785);
          assert.equal(await page.locator('#left').textContent(),'19');
          await page.keyboard.down('Space');
          await page.keyboard.down('ArrowRight');
          await page.waitForTimeout(328);
          await page.keyboard.up('ArrowRight');
          await page.keyboard.up('Space');
          await rings(18);
          // Observe the live simulation without changing its timing or outcomes.
          await page.evaluate(()=>{
            const tick=Toss.Round.prototype.step;
            Toss.Round.prototype.step=function(...args){
              window.liveRound=this;
              return tick.apply(this,args);
            };
          });
          await page.waitForFunction(()=>window.liveRound && !liveRound.cooldown);
          let caught=false,royal=false;
          for(let i=18;i>0;i--){
            await page.waitForFunction(()=>!liveRound.cooldown);
            if (!royal && await page.evaluate(()=>liveRound.crownId>=0)) {
              await capture('crown');
              royal=true;
            }
            // Same start and end coordinates, varying launch speed.
            if(i===18 || i===17) {
              await flick(.07,.215,i===18 ? 18 : 4);
              const metrics=await page.evaluate(()=>{
                const s=liveRound.shots.at(-1);
                return [s.forward,s.target.x,s.target.y];
              });
              console.log('flick',i,metrics);
              if(i===18) page.near=metrics;
              else {
                assert(metrics[0]>page.near[0]);
                assert(metrics[2]<page.near[2]-.07);
              }
            } else {
              // Sweep across the lanes with real pointer gestures.
              const dx=[-.14,.02,.083,-.065,.142,-.092,.035,.176][i%8];
              await flick(dx,.19,[7,6,8,7,7,6,7][i%7]);
            }
            const left=await page.locator('#left').textContent();
            assert.equal(left,String(i-1));
            if (!caught && await page.evaluate(()=>liveRound.birds.some(b=>b.caught>=0&&b.caught<.48))){
              caught=true;
              await page.waitForTimeout(120);
              await capture('hit');
            }
            await page.waitForTimeout(400);
          }
          await page.locator('#panel').waitFor({state:'visible',timeout:5500});
          assert(royal);
          const final = await page.locator('#score').textContent();
          assert(+final>0);
          assert.equal(await page.textContent('#heading'),'本局结算');
          assert.doesNotMatch(await page.textContent('#panel'),/刷新纪录|最多连中|最佳/);
          assert.equal(final, await page.locator('#desc b').textContent());
          assert.equal(+await page.locator('#coins').textContent(),90+Number(final));
          console.log('round score',final);
          await capture('result');
          await page.click('#primary');
          assert.equal(+await page.locator('#coins').textContent(),80+Number(final));
          assert.equal(await page.locator('#score').textContent(),'0');
          assert.equal(await page.locator('#left').textContent(),'20');
          await page.reload();
          assert.equal(+await page.locator('#coins').textContent(),80+Number(final));
          assert.equal(await page.locator('#left').textContent(),'20');
          assert.equal(await page.evaluate(()=>localStorage.getItem('taodae.best')),null);
          assert.equal(await page.locator('#audio').getAttribute('aria-label'),'打开音效');
        }
      }
      console.log(name,'OK');
      await page.close();
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
main().catch(e=>{ console.error(e); process.exitCode=1; });
