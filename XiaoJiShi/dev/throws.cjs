// Browser checks for the simultaneous-throw controls, including touch gestures.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const packed=process.argv.includes('--packed');
const url=pathToFileURL(path.join(__dirname,packed?'../小集市.html':'../index.html')).href + '#goose';

async function check(browser,width,height,name) {
  const mobile=width<height;
  const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const button=n=>page.locator('#batch [data-count="'+n+'"]');
  const click=async item=>mobile?item.tap():item.click();
  const rings=async n=>assert.equal(await page.locator('#left').textContent(),String(n));
  const selected=async n=>assert.equal(await button(n).getAttribute('aria-pressed'),'true');
  const capture=async label=>page.screenshot({path:'verification/'+name+'-'+label+'.png',scale:'css'});
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  const flick=async()=>{
    const x=width*.5,y=height*.855;
    if(mobile){
      await touch('touchStart',x,y);
      for(let i=1;i<=7;i++) await touch('touchMove',x,y-height*.027*i);
      await touch('touchEnd');
    }else{
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x,y-.19*height,{steps:7});
      await page.mouse.up();
    }
  };
  await page.goto(url);
  assert(await page.locator('#batch').isHidden());
  await click(page.locator('#buy'));
  await selected(1);
  await rings(20);
  for(const n of [1,5,10,20]){
    await click(button(n));
    await selected(n);
    await rings(20);
    assert.equal(await page.locator('#coins').textContent(),'90');
    const box=await button(n).boundingBox();
    assert(box.x>=0 && box.x+box.width<=width && box.y>0 && box.y+box.height<=height);
  }
  await page.waitForTimeout(350);
  await capture('hold20');
  if(name==='desktop'||name==='phone'){
    await page.reload();
    await selected(20);
    await page.mouse.click(width*.5,height*.85);
    await rings(20);
    await flick();
    await rings(0);
    await page.waitForTimeout(235);
    await capture('throw20');
    await page.locator('dialog').waitFor({state:'visible',timeout:5000});
    const win=Number(await page.locator('#score').textContent());
    assert.equal(Number(await page.locator('#coins').textContent()),90+win);
    console.log(name,'20 simultaneous, reward',win);
    await click(page.locator('#primary'));
    await selected(1);
    await rings(20);
    await click(button(5));
    await flick();
    await rings(15);
    await selected(5);
    assert(await button(20).isDisabled());
    await page.waitForTimeout(940);
    await capture('five');
    await click(button(10));
    await flick();
    await rings(5);
    await selected(1);
    assert(await button(10).isDisabled());
    assert(await button(20).isDisabled());
    await page.waitForTimeout(1050);
    await click(button(5));
    await selected(5);
    await flick();
    await rings(0);
    await page.locator('dialog').waitFor({state:'visible',timeout:5000});
    console.log(name,'5 + 10 + 5 OK');
  }
  assert.deepEqual(errors,[]);
  console.log(name,'controls OK');
  await page.close();
}
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try {
    const cases=[[1440,900,'desktop'],[390,844,'phone']];
    if(!packed) cases.push([320,568,'small'],[844,390,'landscape'],[768,1024,'tablet']);
    for (const entry of cases) await check(browser,...entry);
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
