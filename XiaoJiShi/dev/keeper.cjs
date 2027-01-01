const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const packed=process.argv.includes('--packed');
const url=pathToFileURL(path.resolve(__dirname,packed?'../小集市.html':'../index.html')).href + '#goose';
async function inspect(browser,width,height,name) {
  const page=await browser.newPage({viewport:{width,height},isMobile:width<height,hasTouch:width<height});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!r.url().startsWith('file:') || (packed&&r.url()!==url.split('#')[0])) errors.push(r.url().slice(0,80));});
  const shot=s=>page.screenshot({path:'verification/'+name+'-'+s+'.png',scale:'css'});
  await page.goto(url);
  await page.evaluate(()=>{
    const update=Keeper.prototype.update;
    Keeper.prototype.update=function(g){
      window.stall=this;
      this.random=()=>0;
      return update.call(this,g);
    };
  });
  await page.waitForFunction(()=>!!window.stall);
  assert.deepEqual(await page.locator('.price i').allTextContents(),['大鹅/1元','鹅王/5元']);
  await shot('wall');
  await page.click('#buy');
  const speech=page.locator('#speech');
  const isDesktop=name==='desktop',play=isDesktop||name==='phone';
  if(play){
    await page.evaluate(async()=>{
      if(!stall.sounds.ctx || KeeperVoice.length!==10) throw Error('Missing bank');
      for (const clip of KeeperVoice) {
        const b=await stall.sounds.ctx.decodeAudioData(Uint8Array.from(atob(clip),v=>v.charCodeAt(0)).buffer);
        if (b.duration<1||b.duration>2.85) throw Error('Clip duration '+b.duration);
      }
    });
    const cdp=await page.context().newCDPSession(page);
    const flick=async()=>{
      const start=Date.now()/1000-.08;
      for (const [i,[u,v]] of [[.5,.85],[.96,.63],[.96,.63]].entries()) {
        const timestamp=start+[0,.055,.062][i],x=u*width,y=v*height;
        if(isDesktop) await cdp.send('Input.dispatchMouseEvent',{
          type:['mousePressed','mouseMoved','mouseReleased'][i],x,y,timestamp,
          button:'left',buttons:i===2?0:1,clickCount:1
        });
        else await cdp.send('Input.dispatchTouchEvent',{
          type:['touchStart','touchMove','touchEnd'][i],touchPoints:i===2?[]:[{x,y}],timestamp
        });
      }
    };
    await flick();
    await page.waitForFunction(()=>!!stall.sounds.voice,null,{timeout:4000});
    assert.equal(await speech.textContent(),'别急，慢慢来。');
    await page.waitForTimeout(230);
    await shot('comfort');
    await page.click('#audio');
    assert(await speech.isVisible());
    assert(!await page.evaluate(()=>!!stall.sounds.voice));
    await page.click('#break');
    assert(await speech.isHidden());
    await page.click('#primary');
    await page.click('#audio');
  }
  // Layout fixture uses the longest special line, at its normal rendered size.
  await page.evaluate(()=>{
    stall.next=0;
    stall.watch([{resolved:true,hit:{},reward:Toss.ROYAL}]);
  });
  await page.waitForFunction(()=>document.querySelector('#speech').dataset.tone==='cheer');
  await page.waitForTimeout(290);
  assert.equal(await speech.textContent(),'鹅王都让你套着啦！');
  if (play) assert(await page.evaluate(()=>!!stall.sounds.voice));
  await shot('cheer');
  const boxes=await page.evaluate(()=>{
    return ['#speech','.price','.uncle','h1','nav','.stats'].map(selector=>{
      const {left,right,top,bottom}=document.querySelector(selector).getBoundingClientRect();
      return {left,right,top,bottom};
    });
  });
  for(const b of boxes.slice(0,3)) assert(b.left>=-1 && b.right<=width+1 && b.bottom<=height*(width/height>.92 ? .36 : .307),JSON.stringify(b));
  assert.deepEqual(errors,[]);
  console.log(name,'OK');
  await page.close();
}
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try {
    const sizes=[[1440,900,'desktop'],[390,844,'phone']];
    if (!packed) sizes.push([320,568,'small'],[768,1024,'tablet'],[844,390,'landscape'],[900,900,'square'],[360,900,'tall']);
    for (const entry of sizes) await inspect(browser,...entry);
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
