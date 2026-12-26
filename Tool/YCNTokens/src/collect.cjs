'use strict';
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {createHash}=require('node:crypto');
const readers=require('./readers.cjs');
const {antigravity}=require('./antigravity.cjs');
const {codexQuota}=require('./quota.cjs');
const hash=s=>createHash('sha256').update(String(s)).digest('hex').slice(0,32);
const local=path.join(__dirname,'..','.local');
function day(time) {
  const d=new Date(typeof time==='number' && time<1e11?time*1000:time);
  if (!(d.getFullYear()>=2020 && d.getFullYear()<2100)) return null;
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
function* walk(dir,re) {
  if (!fs.existsSync(dir)) return;
  for (const d of fs.readdirSync(dir,{withFileTypes:true})) {
    const p=path.join(dir,d.name);
    if (d.isDirectory()) yield* walk(p,re);
    else if (d.isFile() && re.test(d.name)) yield p;
  }
}
function sources(home,env) {
  const h=p=>path.join(home,p);
  const codex=env.CODEX_HOME||h('.codex');
  const paths=(...files)=>files.filter(p=>fs.existsSync(p));
  return [
    ['Codex',readers.codex,()=>['sessions','archived_sessions'].flatMap(p=>[...walk(path.join(codex,p),/\.jsonl(?:\.zst)?$/)])],
    ['Claude Code',readers.claude,()=>walk(path.join(env.CLAUDE_CONFIG_DIR||h('.claude'),'projects'),/\.jsonl$/)],
    ['Antigravity',antigravity,()=>['antigravity','antigravity-cli'].flatMap(p=>[...walk(h('.gemini/'+p+'/conversations'),/\.db$/)])],
    ['DeepSeek Harness',readers.harness,()=>walk(path.join(env.DSH_HOME||h('.dsh'),'sessions'),/\.jsonl(?:\.zstd?)?$/)],
    ['OpenCode',readers.opencode,()=>paths(env.OPENCODE_DB||path.join(env.XDG_DATA_HOME||h('.local/share'),'opencode/opencode.db'))],
    ['WorkBuddy',readers.workbuddy,()=>walk(h('.workbuddy/projects'),/\.jsonl$/)]
  ];
}
function atomic(file,s) {
  const tmp=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,s);
  fs.renameSync(tmp,file);
}
function collect({home=os.homedir(),env=process.env,dir=local,verbose=false}={}) {
  const cache=path.join(dir,'cache');
  fs.mkdirSync(cache,{recursive:true});
  const rows=[], status=[], models=new Set(), quotas={codex:null,usage:{}};
  const version='4-'+Intl.DateTimeFormat().resolvedOptions().timeZone;
  for (const [tool,read,locate] of sources(home,env)) {
    const stats={tool,files:0,errors:0,skipped:0,tokens:0,last:null};
    const events=new Map();
    let files=[];
    try { files=[...new Set(locate())]; } catch { stats.errors++; }
    stats.files=files.length;
    for (const file of files) {
      const id=hash(file), cp=path.join(cache,id+'.json');
      const timed=tool==='Codex'||tool==='Antigravity';
      const signature=()=>[timed?version+'-quota-v1':version,file,file+'-wal'].map((p,i)=>{
        if (!i) return p;
        const stat=fs.statSync(p,{throwIfNoEntry:false});
        return stat?stat.size+'-'+stat.mtimeMs:'';
      }).join('/');
      try {
        const sig=signature();
        let cached;
        try { cached=JSON.parse(fs.readFileSync(cp,'utf8')); } catch {}
        if (cached?.sig!==sig) {
          const list=[];
          let skipped=0,restores=0,restoredTokens=0;
          let quota=null;
          const warn=()=>skipped++;
          function emit(time,model,input=0,output=0,read=0,write=0,key,extra={}) {
            const date=day(time), counts=[input,output,read,write].map(v=>Number(v||0));
            if (!counts.some(Boolean)) return;
            if (!date||counts.some(n=>!Number.isSafeInteger(n)||n<0)) return warn();
            model=typeof model==='string'&&model.trim()?model.trim().slice(0,120):'未知模型';
            const event={date,model,input:counts[0],output:counts[1],read:counts[2],write:counts[3],
              count:extra.count>0?extra.count:1,credits:Number(extra.credits)||0};
            if (timed) event.at=typeof time==='number'&&time<1e11?time*1000:new Date(time).getTime();
            if (extra.actual!=null && Number.isFinite(extra.actual)) event.actual=extra.actual;
            else if (extra.reported>0 || (extra.reported===0 && /-free$/i.test(model))) event.reported=extra.reported;
            list.push([key?hash(key):id+'-'+list.length,event]);
          }
          read(file,emit,warn,tokens=>{ restores++; restoredTokens+=tokens; },(time,limits)=>{
            const sample=codexQuota(time,limits);
            if(sample&&(!quota||sample.at>=quota.at))quota=sample;
          });
          cached={sig,list,skipped,restores,restoredTokens,quota};
          // A competing refresh can lock the cache. Keep the successfully parsed data.
          if (sig===signature()) try {atomic(cp,JSON.stringify(cached));} catch {stats.cacheErrors=(stats.cacheErrors||0)+1}
        }
        if(tool==='Codex'&&cached.quota&&(!quotas.codex||cached.quota.at>quotas.codex.at))quotas.codex=cached.quota;
        stats.skipped+=cached.skipped;
        if (cached.restores) {
          stats.restores=(stats.restores||0)+cached.restores;
          stats.restoredTokens=(stats.restoredTokens||0)+cached.restoredTokens;
        }
        for (const [key,e] of cached.list) {
          const prev=events.get(key);
          if (!prev || e.output>=prev.output) events.set(key,e);
        }
      } catch (e) {
        stats.errors++;
        if (verbose) console.error(tool,id,e.code||e.name,e.message.slice(0,60));
      }
    }
    const grouped=new Map();
    for (const e of events.values()) {
      const {model,date}=e, long=e.input+e.read+e.write>272000 && /^gpt-(6|5\.6)/i.test(model);
      if(e.at>=Date.now()-7*86400000 && e.at<=Date.now()){
        (quotas.usage[tool]??=[]).push([e.at,model,e.input,e.output,e.read,e.write,long]);
      }
      const kind=e.actual!=null?'actual':e.reported!=null?'reported':'rate';
      const k=JSON.stringify([model,date,kind,long]);
      if (!grouped.has(k)) grouped.set(k,{tool,model,date,kind,long,input:0,output:0,read:0,write:0,count:0,credits:0,usd:0});
      const r=grouped.get(k);
      for (const key of ['input','output','read','write','count','credits']) r[key]+=e[key];
      r.usd+=e.actual??e.reported??0;
      stats.tokens+=e.input+e.output+e.read+e.write;
      if (!stats.last||stats.last<date) stats.last=date;
      models.add(model);
    }
    status.push(stats);
    rows.push(...grouped.values());
    if (verbose) console.log(tool,stats.files,events.size,stats.tokens,stats.errors,stats.skipped);
  }
  const rates=require('./rates.cjs').catalog(home,models);
  const checks={};
  const wbFile=path.join(home,'.workbuddy','workbuddy.db');
  const ocFile=env.OPENCODE_DB||path.join(env.XDG_DATA_HOME||path.join(home,'.local/share'),'opencode/opencode.db');
  if(fs.existsSync(wbFile))try {
    checks.wb=readers.database(wbFile,d=>d.prepare('SELECT SUM(value) n FROM session_usage,json_each(credit_json)').get().n);
  } catch {}
  if(fs.existsSync(ocFile))try {
    checks.oc=readers.database(ocFile,d=>{
      const tables=d.prepare("SELECT name FROM sqlite_master WHERE name IN ('session','session_v2')").all();
      return tables.reduce((n,{name})=>n+(d.prepare('SELECT SUM(tokens_input+tokens_output+tokens_reasoning+tokens_cache_read+tokens_cache_write) n FROM '+name).get().n||0),0);
    });
  } catch {}
  return {updated:new Date().toISOString(),today:day(Date.now()),status,rows,rates,checks,quotas};
}
module.exports={collect,local,atomic,day};
if (require.main===module) {
  const data=collect({verbose:true});
  console.log(Array.from(new Set(data.rows.map(r=>r.model))));
}
