// Replay a fixed walk and equal flight frames on each renderer, paced by the browser.
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const tag = process.argv[2] || 'profile';
const packed = process.argv.includes('--packed');
const url = pathToFileURL(path.join(__dirname, packed ? '../小集市.html' : '../index.html')).href;
async function run() {
  const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768}});
    const errors = [];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',msg=>{ if (msg.type()==='error') errors.push(msg.text()); });
    await page.addInitScript(()=>{
      let seed = 4937;
      Math.random = ()=> (seed = seed*16807%2147483647)/2147483647;
      const raf = window.requestAnimationFrame;
      let time = 0;
      window.requestAnimationFrame = fn => {
        if (fn.name!=='frame') return raf(fn);
        if (!time) time=performance.now();
        return raf(()=>fn(time+=1000/60));
      };
      window.probe = async function(stage,n) {
        const times=[], js=[], triangles=[], calls=[];
        const draw=stage.draw;
        stage.draw=function(...args) {
          const t=performance.now();
          draw.apply(stage,args);
          js.push(performance.now()-t);
          triangles.push(stage.gl.info.render.triangles);
          calls.push(stage.gl.info.render.calls);
        };
        let last = performance.now();
        for (let i=0;i<n;i++) {
          await new Promise(r=>requestAnimationFrame(r));
          const t=performance.now();
          if (i) times.push(t-last);
          last=t;
        }
        stage.draw=draw;
        const pct=(a,p=.5)=>+a.sort((x,y)=>x-y)[Math.floor(a.length*p)]?.toFixed(2);
        return {medianMs:pct(times),p95Ms:pct(times,.95),meanMs:+(times.reduce((a,b)=>a+b)/times.length).toFixed(2),
          jsMs:pct(js),calls:pct(calls),triangles:pct(triangles),buffer:[stage.canvas.width,stage.canvas.height]};
      };
    });
    const snap=id=>page.screenshot({path:'verification/'+tag+'-'+id+'.png'});
    await page.goto(url);
    await page.waitForFunction(()=>window.MarketLive);
    console.log(await page.evaluate(()=>{
      const stage=MarketLive.stage, gl=stage.gl.getContext();
      const renderer=gl.getExtension('WEBGL_debug_renderer_info');
      const draw=Stage.prototype.draw;
      Stage.prototype.draw=function(...args){window.gooseStage=this;return draw.apply(this,args);};
      return renderer && gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL);
    }));
    await snap('market');
    await page.keyboard.down('KeyD');
    console.log('street',await page.evaluate(()=>probe(MarketLive.stage,60)));
    await page.keyboard.up('KeyD');
    await page.evaluate(()=>MarketLive.enterStall('goose',{instant:true,silent:true}));
    await snap('goose');
    await page.evaluate(()=>document.getElementById('buy100').click());
    await page.waitForTimeout(250);
    console.log('geese',await page.evaluate(()=>probe(gooseStage,60)));
    await snap('playing');
    console.log('bulk',await page.evaluate(()=>{
      const g=gooseStage.round;
      if(!g.selectCount(100)||!g.launch({speed:1.8,slope:0})) throw new Error('launch');
      return probe(gooseStage,53);
    }));
    if (process.argv.includes('--repeat')) {
      await page.addInitScript(()=>localStorage.removeItem('streetFair.save.v1'));
      await page.goto(url+'#goose');
      await page.reload();
      await page.evaluate(()=>{
        const draw=Stage.prototype.draw;
        Stage.prototype.draw=function(...args){window.gooseStage=this;return draw.apply(this,args);};
        document.getElementById('buy100').click();
        document.querySelector('#batch [data-count="20"]').click();
      });
      await page.waitForFunction(()=>window.gooseStage);
      console.log('rapid',await page.evaluate(async()=>{
        const stage=gooseStage, g=stage.round;
        let sent=0, peak=0;
        const draw=stage.draw;
        stage.draw=function(...args){
          draw.apply(this,args);
          let visible=0;
          for (const mesh of this.actors.output.children) {
            if(!mesh.visible || mesh.material.transparent) continue;
            const tint=mesh.geometry.attributes.tint;
            if(tint.getW(0)<0) visible+=mesh.geometry.instanceCount;
          }
          if (visible<g.shots.length) throw new Error('missing hoops: '+visible+' of '+g.shots.length);
          peak=Math.max(peak,g.shots.length);
          if (g.remaining>0 && !g.cooldown && g.launch({speed:1.7,slope:sent%2?.3:-.3})) sent++;
        };
        const data=await probe(stage,135);
        stage.draw=draw;
        if (sent!==5 || peak<85 || g.remaining!==0) throw new Error(JSON.stringify({sent,peak,left:g.remaining}));
        return {...data,sent,peak};
      }));
      await snap('rapid');
      await page.evaluate(()=>MarketLive.showMarket({instant:true,fromStall:'goose'}));
      await page.waitForSelector('#marketCanvas');
      if(!await page.evaluate(()=>!!MarketLive.stage?.gl.info.render.calls)) throw Error('street failed to load');
    }
    if(errors.length) throw new Error(errors.join('\n'));
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
