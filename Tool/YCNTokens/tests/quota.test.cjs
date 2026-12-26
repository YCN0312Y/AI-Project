'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {codexQuota,parseAgy}=require('../src/quota.cjs');
const {collect}=require('../src/collect.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const now=Date.now(),time=new Date(now).toISOString();
const limits={limit_id:'codex',plan_type:'plus',credits:{balance:'PRIVATE'},
  primary:{used_percent:15,window_minutes:300,resets_at:Math.floor(now/1000)+5000},
  secondary:{used_percent:65,window_minutes:10080,resets_at:Math.floor(now/1000)+75000}};
test('Codex windows use durations, not position; omit unrelated limits and private fields',()=>{
  const sample=codexQuota(time,{...limits,primary:limits.secondary,secondary:limits.primary});
  assert.equal(sample.windows[300].remaining,85);
  assert.equal(sample.windows[10080].remaining,35);
  assert.equal(sample.windows[10080].reset,limits.secondary.resets_at*1000);
  assert.equal(codexQuota(time,{...limits,limit_id:'another'}),null);
  assert.equal(codexQuota(time,{}),null);
  assert.ok(!JSON.stringify(sample).includes('PRIVATE'));
});
test('Read separate quota-only events, keep timestamped spend and latest sample through cache',t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'ycntokens-quota-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const folder=path.join(home,'.codex','sessions');
  fs.mkdirSync(folder,{recursive:true});
  function write(name,timestamp,rate_limits){
    fs.writeFileSync(path.join(folder,name+'.jsonl'),JSON.stringify({timestamp,type:'event_msg',payload:{type:'token_count',rate_limits}})+'\n');
  }
  write('a',time,limits);
  write('b',new Date(now-60000).toISOString(),{...limits,plan_type:'previous'});
  write('z',time,{...limits,limit_id:'other'});
  fs.appendFileSync(path.join(folder,'a.jsonl'),JSON.stringify({timestamp:time,type:'token_usage_record',payload:{model:'gpt-6.3-astra',response_id:'a',usage:{input_tokens:100,output_tokens:15,cached_input_tokens:60}}}));
  const read=()=>collect({home,env:{},dir:path.join(home,'report')});
  const result=read();
  assert.equal(result.quotas.codex.plan,'plus');
  assert.deepEqual(result.quotas.usage.Codex,[[now,'gpt-6.3-astra',40,15,60,0,false]]);
  assert.deepEqual(result.quotas,read().quotas);
  assert.equal(result.rows.length,1);
});
test('Antigravity CLI groups, fractional and exhausted limits, optional reset times',()=>{
  const ag=parseAgy({command:{data:{groups:[
    {name:'Gemini Models',buckets:[{window:'weekly',remaining_fraction:0.501354,reset_time:time},{window:'5h',remaining_fraction:0}]},
    {name:'Claude and GPT models',buckets:[{window:'5h',remaining_fraction:1},{window:'weekly',remaining_fraction:null}]}
  ]}}},now);
  assert.equal(ag.groups.length,2);
  assert.equal(ag.groups[0].windows[10080].reset,now);
  assert.equal(ag.groups[0].windows[10080].remaining.toFixed(2),'50.14');
  assert.deepEqual(ag.groups[0].windows[300],{remaining:0,reset:null});
  assert.deepEqual(ag.groups[1].windows[300],{remaining:100,reset:null});
  assert.equal(ag.groups[1].windows[10080],undefined);
  assert.equal(parseAgy({status:'ERROR'}),null);
});
