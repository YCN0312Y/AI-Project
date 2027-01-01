const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const url=require('node:url').pathToFileURL(require('node:path').resolve('小集市.html')).href;
(async()=>{
 fs.mkdirSync('verification',{recursive:true});
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 const errors=[];
 try{
 for(const [width,height] of [[1440,850],[390,844],[320,568],[844,390]]){
 const p=await b.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,150))});
 p.setDefaultTimeout(5000);
 await p.goto(url+'#blind');
 const shot=k=>p.screenshot({path:'verification/booth-'+k+'-'+width+'.png'});
 for(const name of ['blind','lottery','claw','turtle','pinball','goose']){
 if(name!=='blind')await p.evaluate(k=>MarketLive.enterStall(k,{instant:true,silent:true}),name);
 await p.waitForTimeout(430);
 await shot(name);
 console.log(name,width);
 }
 await p.close();
 }
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
