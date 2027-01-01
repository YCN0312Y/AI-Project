const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(require('node:path').resolve('小集市.html')).href;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try {
  for(const [width,height] of [[1280,800],[390,844],[320,568],[844,390]]) {
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5500);
    const capture=tag=>page.screenshot({path:'verification/'+tag+'-'+width+'.png'});
    // Select draws only inside the isolated browser test.
    await page.addInitScript(()=>{
      const random=Math.random;
      let draw=false;
      Math.random=()=>draw ? (window.testRoll ?? .991) : random();
      document.addEventListener('click',event=>{
        draw=event.target.id==='boxAction';
        if(draw) setTimeout(()=>{draw=false;},0);
      },true);
    });
    await page.goto(url+'#blind');
    await page.waitForSelector('#boxShelf');
    assert.equal(await page.textContent('#boxGallery button:last-child span'),'隐藏款');
    await page.tap('#boxShelf button:nth-child(3)');
    await page.waitForTimeout(250);
    await capture('blind');
    await page.tap('#boxAction');
    assert.equal(await page.textContent('#blindCoins'),'990');
    await page.reload();
    await page.waitForSelector('#openGift');
    assert.match(await page.textContent('#boxStatus'),/3 号/);
    await page.tap('#openGift');
    assert.equal(await page.textContent('#boxCount'),'1 / 6');
    await page.waitForTimeout(250);
    assert.match(await page.textContent('#boxStatus'),/玉兰小羊/);
    assert(await page.isVisible('.unboxed .magnolia-lamb'));
    await capture('blind-prize');
    await page.tap('#boxBrowse');
    await page.tap('.owned');
    assert.equal(await page.textContent('#boxTitle'),'玉兰小羊');
    await page.waitForTimeout(280);
    await capture('lamb-detail');
    await page.tap('#boxSell');
    assert.equal(await page.textContent('#blindCoins'),'1050');
    await page.tap('#boxBack');
    await page.tap('#blindMarket');
    await page.waitForSelector('#enterStall');
    await page.waitForTimeout(650);
    await capture('blind-market');
    assert.match(await page.textContent('#enterLabel'),/开盲盒/);
    await page.tap('#enterStall');
    await page.waitForSelector('#boxShelf');
    if(width===390 || width===1280) {
      const {toys}=require('../Source/js/blind.js');
      let threshold=0;
      for (const toy of toys.slice(0,5)) {
        await page.evaluate(roll=>{window.testRoll=roll}, (threshold+toy.chance/2)/100);
        threshold+=toy.chance;
        await page.tap('#boxAction');
        await page.tap('#openGift');
        assert(await page.isVisible('.unboxed .'+toy.art));
        assert((await page.textContent('#boxStatus')).includes(toy.name));
        const item='#boxGallery .owned .'+toy.art;
        await page.tap('#boxBrowse');
        await page.tap(item);
        assert.equal(await page.textContent('#boxTitle'),toy.name);
        const size=await page.locator('#boxDetail .figurine').evaluate(async el=>{
          const image=new Image();
          image.src=getComputedStyle(el).backgroundImage.slice(5,-2);
          await image.decode();
          return image.naturalWidth;
        });
        assert(size>=500);
        await page.tap('#boxClose');
        await page.tap('#boxBack');
        if(toy.id!==4) await page.tap('#boxAction');
      }
      assert.equal(await page.textContent('#boxCount'),'6 / 6');
      await page.tap('#boxBrowse');
      await capture('plush-collection');
      await page.reload();
      await page.waitForSelector('#boxShelf');
      assert.equal(await page.textContent('#boxCount'),'6 / 6');
      if(width===1280) {
        await page.tap('#boxBrowse');
        // A review sheet using the same unlocked gallery, labels and embedded art.
        await page.addStyleTag({content:`
          #blind .blind-stage { inset:0; padding:0; }
          #blind .stall-header, .blind-display, .album-title, #boxGallery b {display:none!important}
          .blind-album {padding:18px; width:930px}
          #boxGallery {margin:0; grid-template-columns:repeat(3,1fr);gap:12px}
          #boxGallery button {font-size:21px; padding:14px; border-radius:16px;}
          #boxGallery .figurine {width:236px; margin-bottom:10px}
        `});
        await page.locator('.blind-album').screenshot({path:'verification/plush-lineup.png'});
      }
    }
    assert.deepEqual(errors,[]);
    console.log(width,'ok');
    await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
