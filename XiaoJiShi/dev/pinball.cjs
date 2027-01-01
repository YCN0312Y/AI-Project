const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=require('node:url').pathToFileURL(require('node:path').resolve('小集市.html')).href;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
  const errors=[];
  for(const [width,height] of [[1280,800],[390,844],[320,568],[844,390]]){
   const page=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
   page.setDefaultTimeout(6500);
   page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))});
   page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,250))});
   const capture=tag=>page.screenshot({path:'verification/'+tag+'-'+width+'.png'});
   await page.goto(url+'#pinball');
   await page.waitForTimeout(550);
   await capture('pins');
   for(const selector of ['#pinballKnob','#pinballShop','#pinLabels']){
     const box=await page.locator(selector).boundingBox();
     assert(box.x>=0 && box.y>=0 && box.x+box.width<=width+1 && box.y+box.height<=height+1,selector);
   }
   assert.equal(await page.locator('#pinLabels div').count(),10);
   for(const [idx,n] of [5,3,1,1].entries()) {
     await page.tap('#pinballModes button:nth-child('+(idx+1)+')');
     await page.waitForFunction(n=>document.querySelectorAll('#pinLabels .lit').length===n,n);
   }
   await page.tap('#pinballShop button:last-child');
   await page.waitForFunction(()=>document.getElementById('pinballLed').textContent==='20');
   assert.equal(await page.textContent('#pinballCoins'),'900');
   await page.keyboard.down('Space');await page.waitForTimeout(550);await page.keyboard.up('Space');
   await page.waitForTimeout(560);await capture('flight');
   await page.waitForSelector('#pinballModes button:enabled',{timeout:15000});
   assert.equal(await page.locator('#pinLabels .lit').count(),1);
   assert([900,1000].includes(Number(await page.textContent('#pinballCoins'))));
   await page.tap('#pinballToMarket');
   await page.waitForSelector('#leavePanel');
   assert.match(await page.textContent('#leaveDesc'),/19 颗/);
   await page.tap('#leaveStay');
   await page.tap('#pinballToMarket');
   await page.tap('#leaveConfirm');
   await page.waitForSelector('#market');
   assert.equal(await page.evaluate(()=>XiaoJiShi.wallet.stalls.pinball),null);
   await page.goto(url+'#lottery');await page.reload();
   await page.waitForSelector('#lotteryTiers');await page.waitForTimeout(400);
   await capture('desk');
   await page.tap('#lotteryBuy_dragon200');await page.waitForTimeout(350);
   await capture('desk-card');
   await page.close();console.log(width,'ok');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
