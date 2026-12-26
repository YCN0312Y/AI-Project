'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {collect,atomic,local}=require('./collect.cjs');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const port=47831, host='127.0.0.1:'+port;
const icon=fs.readFileSync(path.join(__dirname,'..','Assets','Ruri-128.png')).toString('base64');
const asset=read('template.html').replace('/*RURI*/',icon).replace('/*STYLE*/',()=>read('style.css')+'\n'+read('quota.css')).replace('/*QUOTA*/',()=>read('quota.js')).replace('/*APP*/',()=>read('dashboard.js'));
function render(data,live) {
  return asset.replace('/*DATA*/',()=>JSON.stringify({...data,live}).replaceAll('<','\\u003c'));
}
let current,last=0,lastVisit=Date.now();
const desktop=process.argv.includes('--desktop');
function update() {
  if (current && Date.now()-last<4000) return current;
  current=collect();
  // Show the previous reading immediately. The native view asks for stale
  // readings after paint so that network latency never blocks opening it.
  current.quotas.ag=require('./quota.cjs').antigravityQuota(local,atomic,process.argv.includes('--json'));
  atomic(path.join(local,'用量看板.html'),render(current,false));
  last=Date.now();
  return current;
}
function serve(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  if(req.headers.host!==host || req.method!=='GET' ||
    (req.headers.origin && req.headers.origin!=='http://'+host) ||
    !['same-origin','none',undefined].includes(req.headers['sec-fetch-site'])) {
    res.writeHead(403);res.end();return;
  }
  try {
    if(req.url==='/ready') {
      lastVisit=Date.now();
      res.writeHead(204,{'X-YCNTokens':'ready'});res.end();
    } else if(req.url==='/') {
      lastVisit=Date.now();
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.end(render({...update(),desktop},true));
    } else if (req.url==='/usage') {
      lastVisit=Date.now();
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify(update()));
    } else { res.writeHead(404);res.end(); }
  } catch (e) { console.error(e.message); res.writeHead(500);res.end(); }
}
if (require.main===module) {
  if (process.argv.includes('--window')) {
    const folder=path.join(local,'window');
    fs.mkdirSync(folder,{recursive:true});
    const html=render({...update(),native:true},true).replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`);
    atomic(path.join(folder,'index.html'),html);
  } else if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify(update()));
  } else if (process.argv.includes('--snapshot')) {
    console.table(update().status);
  } else {
    const server=http.createServer(serve);
    const open=()=>require('node:child_process').spawn('rundll32.exe',['url.dll,FileProtocolHandler','http://'+host+'/'],{windowsHide:true,stdio:'ignore',detached:true}).unref();
    server.on('error',async err=>{
      if (err.code==='EADDRINUSE') {
        try {
          const r=await fetch('http://'+host+'/usage',{redirect:'error',signal:AbortSignal.timeout(8000)});
          if ((await r.json()).rows && process.argv.includes('--open')) {open();return;}
        } catch {}
      }
      console.error('无法启动本地服务',err.message); process.exitCode=1;
    });
    server.listen(port,'127.0.0.1',()=>{
      console.log('正在读取本机用量记录…');
      update();
      if(desktop) {
        lastVisit=Date.now();
        setInterval(()=>{
          if(Date.now()-lastVisit>5*60000) server.close();
        },30000).unref();
      } else console.log('http://'+host+'/   保持此窗口开启，关闭窗口即可停止刷新。');
      if (process.argv.includes('--open')) open();
    });
  }
}
module.exports={render,serve};
