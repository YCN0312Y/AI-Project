'use strict';
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');

function codexQuota(time,r) {
  const at=Date.parse(time);
  if(!Number.isFinite(at)||at>Date.now()+60000||!r||r.limit_id && r.limit_id!=='codex')return null;
  const plan=typeof r.plan_type==='string'&&/^[a-z0-9_-]{1,32}$/i.test(r.plan_type)?r.plan_type:'';
  const result={at,plan,windows:{}};
  for(const w of [r.primary,r.secondary]){
    if(![300,10080].includes(w?.window_minutes)||!Number.isFinite(w.used_percent)||w.used_percent<0)continue;
    const reset=Number.isFinite(w.resets_at)&&w.resets_at>0?w.resets_at*1000:null;
    result.windows[w.window_minutes]={remaining:Math.max(0,100-w.used_percent),reset};
  }
  return Object.keys(result.windows).length?result:null;
}

// agy usage --json returns model groups. Retain only display names and quota fields.
function parseAgy(payload,at=Date.now()){
  const list=payload?.command?.data?.groups;
  if(!Array.isArray(list))return null;
  const groups=[];
  for(const raw of list){
    if(typeof raw?.name!=='string'||!Array.isArray(raw.buckets))continue;
    const name=raw.name.trim().slice(0,80),windows={};
    if(!name)continue;
    for(const b of raw.buckets){
      const mins=b?.window==='weekly'?10080:b?.window==='5h'?300:0;
      const f=b?.remaining_fraction;
      if(!mins||!Number.isFinite(f)||f<0||f>1)continue;
      const ms=Date.parse(b.reset_time);
      windows[mins]={remaining:f*100,reset:Number.isFinite(ms)?ms:null};
    }
    if(Object.keys(windows).length)groups.push({name,windows});
  }
  return groups.length?{at,groups}:null;
}
function antigravityQuota(local,atomic,query=true){
  const file=path.join(local,'antigravity-quota.json');
  const exe=path.join(local,'antigravity-cli','agy.exe');
  let saved;
  try {saved=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
  const now=Date.now(), last=saved?.checked||0;
  const expired=saved?.groups?.some(g=>Object.values(g.windows).some(w=>w.reset&&w.reset>last&&w.reset<=now));
  if(!query||(!expired&&last<=now&&now-last<(saved?.error?60000:180000)))return saved||null;
  let data,error;
  if(!fs.existsSync(exe))error='未找到 Antigravity CLI，支持手动录入';
  else{
    try{
      const r=spawnSync(exe,['usage','--json'],{cwd:path.dirname(exe),input:'',encoding:'utf8',timeout:15000,windowsHide:true,maxBuffer:512*1024});
      if(r.status===0)data=parseAgy(JSON.parse(r.stdout));
      if(!data)error=r.status===0?'账号未返回可用的模型额度':r.error?.code==='ETIMEDOUT'?'官方额度查询超时':'额度同步失败，请检查网络和 agy 登录';
    }catch{error='无法解析官方额度数据'}
  }
  const result={...(data||saved||{}),checked:Date.now(),error};
  try{atomic(file,JSON.stringify(result))}catch{}
  return result;
}
module.exports={codexQuota,parseAgy,antigravityQuota};
