const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(require('node:path').resolve('小集市.html')).href;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try {
  for(const [width,height] of [[390,844],[320,568],[1280,720],[844,390]]) {
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    const capture=tag=>page.screenshot({path:'verification/print-'+tag+'-'+width+'.png'});
    await page.goto(url+'#lottery');
    await page.waitForSelector('#lotteryTiers');
    const designs=await page.evaluate(()=>{
      XiaoJiShi.wallet.credit(2000);
      return LotteryGame.DESIGNS;
    });
    const rules=new Set();
    for(const {id,name,maxPrize} of designs) {
      await page.tap('#lotteryBuy_'+id);
      await page.waitForSelector('#scratchCanvas');
      assert.equal(await page.textContent('#ticketTitle'),name);
      assert.match(await page.textContent('#ticketMax'),new RegExp(maxPrize+' 元'));
      rules.add(await page.textContent('.ticket-rule'));
      const check=await page.evaluate(id=>{
        const css=node=>getComputedStyle(document.querySelector(node)).backgroundPosition;
        return [css('#lotteryBuy_'+id+' .ticket-art')===css('.print-banner .ticket-art'),document.querySelector('#lotteryRevealAll').getBoundingClientRect().bottom];
      },id);
      assert(check[0]);
      if(check[1]>height) console.log(width,id,'scroll',check[1]-height);
      if(width===390 || id==='grand200') await capture(id);
      await page.tap('#lotteryRevealAll');
      await page.waitForSelector('#lotterySwitch');
      if(width===390) await capture(id+'-result');
      await page.tap('#lotterySwitch');
    }
    assert.equal(rules.size,8);
    assert.deepEqual(errors,[]);
    console.log(width,'ok');
    await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
