const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {zstdCompressSync}=require('node:zlib');
const {collect,day}=require('../src/collect.cjs');
const {render}=require('../src/server.cjs');
const {fields}=require('../src/antigravity.cjs');
const t1=new Date(2026,8,10,23,59).getTime(),t2=t1+120000;

test('all adapters, archive frames, date changes, caching and privacy',t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'tokenmeter-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const run=()=>collect({home,env:{},dir:path.join(home,'report')});
  function dest(p) {
    const file=path.join(home,p);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    return file;
  }
  function write(p,items) {
    const z=p.endsWith('.zst')||p.endsWith('.zstd');
    fs.writeFileSync(dest(p),Buffer.concat(items.map(x=>{
      const raw=Buffer.from(JSON.stringify(x)+'\n');
      return z?zstdCompressSync(raw):raw;
    })));
  }
  function db(p,query) {
    const d=new DatabaseSync(dest(p));d.exec(query);d.close();
  }
  const u={input_tokens:150,cached_input_tokens:100,output_tokens:10,reasoning_output_tokens:3,total_tokens:160};
  const count={timestamp:t1,type:'event_msg',payload:{type:'token_count',info:{last_token_usage:u,total_token_usage:u}}};
  write('.codex/sessions/test.jsonl.zst',[
    {timestamp:t1,type:'turn_context',payload:{model:'gpt-6.2-sol'}},count,count,
    {timestamp:t2,type:'token_usage_record',payload:{response_id:'a',model:'gpt-6.3-astra',usage:u,thread_token_usage:{total_tokens:320}}},
    {...count,timestamp:t2,payload:{...count.payload,info:{last_token_usage:u,total_token_usage:{total_tokens:320}}}}
  ]);
  const msg=n=>({type:'assistant',timestamp:t2,message:{id:'a',model:'claude',content:'SECRET_TEST_STRING',usage:{input_tokens:5,cache_read_input_tokens:15,cache_creation_input_tokens:4,output_tokens:n}}});
  write('.claude/projects/test.jsonl',[msg(1),msg(2)]);
  write('.dsh/sessions/session.v4.jsonl.zstd',[
    {type:'session',id:'ds'},{type:'request/context',data:{model:'deepseek-flash'}},
    {type:'assistant/message',seq:3,time:t2,data:{usage:{inputTokens:2,cacheReadTokens:10,outputTokens:1}}}
  ]);
  write('.workbuddy/projects/wb.jsonl',[{timestamp:t2,providerData:{model:'my-model',messageId:'a',rawUsage:{prompt_tokens:50,prompt_cache_hit_tokens:40,completion_tokens:3,credit:2.1}}}]);
  db('.local/share/opencode/opencode.db',"CREATE TABLE session_message(id,time_created,data);INSERT INTO session_message VALUES ('a',"+t1+",'{\"tokens\":{\"input\":10,\"reasoning\":3,\"output\":1,\"cache\":{\"read\":10}},\"model\":{\"id\":\"test-free\"},\"cost\":0}')");
  const vint=n=>n<128?[n]:[128+n%128,...vint(Math.floor(n/128))];
  const field=(k,v)=>[...vint(k*8+2),...vint(v.length),...v];
  const model=field(19,Buffer.from('gemini-4-neon'));
  const gen=[...field(1,[...field(4,[16,11,24,7,40,9,72,3,80,4]),...model]),...field(2,[1])];
  const meta=field(1,[8,...vint(t2/1000)]);
  const hex=a=>"x'"+Buffer.from(a).toString('hex')+"'";
  db('.gemini/antigravity/conversations/test.db','CREATE TABLE steps(idx,step_type,metadata); INSERT INTO steps VALUES (1,15,'+hex(meta)+'); CREATE TABLE gen_metadata(idx,data); INSERT INTO gen_metadata VALUES (1,'+hex(gen)+')');
  const result=run();
  assert.deepEqual(result.status.map(s=>s.tokens),[320,26,27,13,24,53]);
  assert.deepEqual(result.status.map(s=>s.errors),[0,0,0,0,0,0]);
  assert.equal(result.rows[0].date,'2026-09-10');
  assert.equal(result.rows[1].date,'2026-09-11');
  assert.equal(result.rows[0].input,50);
  assert.equal(result.rows[1].model,'gpt-6.3-astra');
  assert.deepEqual(result.status.map(s=>s.tool),['Codex','Claude Code','Antigravity','DeepSeek Harness','OpenCode','WorkBuddy']);
  assert.equal(result.rows.find(r=>r.tool==='WorkBuddy').credits,2.1);
  assert.deepEqual(run().rows,result.rows);
  // The inherited counter on day two must not re-bill day one's response.
  const resumed=[
    {type:'session_meta',payload:{id:'child',parent_thread_id:'parent'}},
    {type:'compacted',payload:{}},
    {type:'world_state',payload:{}},
    {type:'turn_context',payload:{model:'codex-auto-review'}},
    {...count,timestamp:t2}
  ];
  write('.codex/sessions/resumed.jsonl',resumed);
  const replay=run();
  assert.equal(replay.status[0].restores,1);
  assert.equal(replay.status[0].restoredTokens,160);
  assert.deepEqual(replay.rows,result.rows);
  assert.equal(run().status[0].restoredTokens,160);
  const fresh={timestamp:t2,type:'token_usage_record',payload:{response_id:'other',usage:u,thread_token_usage:{total_tokens:320}}};
  write('.codex/sessions/resumed.jsonl',[...resumed,fresh]);
  assert.equal(run().status[0].tokens,480);
  write('.codex/sessions/resumed.jsonl',[...resumed.slice(0,-1),{type:'event_msg',payload:{type:'task_started'}},count]);
  assert.equal(run().status[0].tokens,480);
  assert.ok(!render(result,false).includes('SECRET_TEST_STRING'));
  for(const file of fs.readdirSync(path.join(home,'report/cache'))) assert.ok(!fs.readFileSync(path.join(home,'report/cache',file),'utf8').includes('SECRET_TEST_STRING'));
  write('.claude/projects/test.jsonl',[msg(20)]);
  assert.equal(run().status[1].tokens,44);
});
test('reject corrupt wire fields and invalid dates',()=>{
  assert.throws(()=>fields(Buffer.from([10,8,1])));
  assert.equal(day('invalid'),null);
});
