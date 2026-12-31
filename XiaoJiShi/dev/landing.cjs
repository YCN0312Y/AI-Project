// Inspect actual hoop meshes after a hard flick, including the offline build.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const packed = process.argv.includes('--packed');
const url = pathToFileURL(path.resolve(__dirname,packed?'../小集市.html':'../index.html')).href + '#goose';

async function check(browser,width,height,name,count) {
  const mobile=width<height;
  const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.evaluate(()=>{
    const draw=Stage.prototype.draw;
    Stage.prototype.draw=function(...args){
      window.viewStage=this;
      return draw.apply(this,args);
    };
  });
  await page.click('#buy');
  await page.click('#batch [data-count="'+count+'"]');
  await page.waitForFunction(n=>window.viewStage?.round.perThrow===n,count,{timeout:4000});
  const x=width*.5,y=height*.85;
  const cdp=await page.context().newCDPSession(page);
  // Send one consistent 70 ms flick, independent of software renderer stalls.
  const start=Date.now()/1000-.08;
  for (const [i,py] of [y,height*.15,height*.15].entries()) {
    const timestamp=start+[0,.064,.070][i];
    if (mobile) {
      const type=['touchStart','touchMove','touchEnd'][i];
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:i===2?[]:[{x,y:py}],timestamp});
    } else {
      const type=['mousePressed','mouseMoved','mouseReleased'][i];
      await cdp.send('Input.dispatchMouseEvent',{type,x,y:py,button:'left',
        buttons:i===2?0:1,clickCount:1,timestamp});
    }
  }
  assert.equal(await page.locator('#left').textContent(),String(20-count));
  await page.waitForFunction(()=>viewStage.round.shots.some(s=>s.age>1.48),null,{timeout:5000});
  const results=await page.evaluate(()=>{
    const {round:g,camera,rings}=viewStage;
    const misses=g.shots.filter(s=>!s.hit);
    return {power:g.shots[0].power, misses:misses.map(shot=>{
      const r=rings[shot.id-viewStage.ringBase], center=r.position.clone().project(camera);
      const shadow=r.ground.position.clone().project(camera);
      const radius=r.scale.x/g.h;
      return {visible:r.visible && r.ground.visible,top:(1-center.y)/2-.44*radius,
        lift:(center.y-shadow.y)/2/radius,nearGround:r.ground.material.uniforms.contact.value};
    })};
  });
  await page.screenshot({path:'verification/'+name+'-land'+count+'.png',scale:'css'});
  assert.equal(results.power,.83);
  assert(results.misses.length);
  for (const m of results.misses) {
    assert(m.visible && m.nearGround>.30);
    assert(m.top>=(mobile?.307:.363),'rim outside grass '+JSON.stringify(m));
    assert(m.lift>=0 && m.lift<.15,'suspended hoop '+JSON.stringify(m));
  }
  assert.deepEqual(errors,[]);
  console.log(name,count,'max power,',results.misses.length,'grounded');
  await page.close();
}
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try {
    for (const args of [[1440,900,'desktop'],[390,844,'phone']]) {
      for (const count of [5,10,20]) await check(browser,...args,count);
    }
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
