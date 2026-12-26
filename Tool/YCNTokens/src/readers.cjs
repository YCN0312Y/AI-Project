'use strict';
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { pathToFileURL } = require('node:url');
const { zstdDecompressSync } = require('node:zlib');

function database(file, visit) {
  // Read inactive WAL databases without creating -shm files beside them.
  const wal = fs.statSync(file + '-wal', {throwIfNoEntry:false});
  const url = wal?.size ? file : pathToFileURL(file).href + '?immutable=1';
  const db = new DatabaseSync(url, {readOnly:true, timeout:1000});
  try { return visit(db); } finally { db.close(); }
}

function* records(file, accept, warn) {
  let buf = fs.readFileSync(file);
  const compressed = /\.zs(td|t)$/.test(file);
  let tail = Buffer.alloc(0);
  while (buf.length) {
    let block = buf;
    if (compressed) {
      const result = zstdDecompressSync(buf,{info:true,maxOutputLength:1024**3});
      const used = result.engine.bytesWritten;
      if (!used) throw Error('Bad zstd frame');
      buf = buf.subarray(used);
      block = result.buffer;
    } else buf = Buffer.alloc(0);
    if (tail.length) block = Buffer.concat([tail,block]);
    let pos=0, end;
    while (pos < block.length) {
      end = block.indexOf(10,pos);
      if (end < 0 && buf.length) break;
      if (end < 0) end = block.length;
      const start=pos;
      pos=end+1;
      if (end===start || !accept(block.toString('utf8',start,Math.min(start+320,end)))) continue;
      let obj;
      try { obj=JSON.parse(block.toString('utf8',start,end)); }
      catch { warn(); continue; }
      yield obj;
    }
    tail = block.subarray(pos);
  }
}

// Readers emit non-overlapping input, output (including reasoning), cache reads and writes.
function codex(file, emit, warn, onRestore=()=>{}, onLimits=()=>{}) {
  let model, previous=0, pending=0, session, fork=false;
  let started=false, restoring=false;
  for (const x of records(file,s=>/"(turn_context|session_meta|token_usage_record|token_count|task_started|compacted)"/.test(s)
      || (restoring && /"response_item"/.test(s)),warn)) {
    const p=x.payload;
    if (x.type==='session_meta') { session=p.id; fork=!!(p.forked_from_id || p.forked_from); continue; }
    if (x.type==='turn_context') { model=p.model; continue; }
    if (x.type==='compacted' && !started) { restoring=true; continue; }
    if ((x.type==='event_msg' && p?.type==='task_started') ||
        (x.type==='response_item' && (p.role==='assistant'||p.type==='function_call'))) {
      started=true; restoring=false; continue;
    }
    const direct=x.type==='token_usage_record';
    if (!direct && !(x.type==='event_msg' && p?.type==='token_count')) continue;
    if (!direct && p.rate_limits) onLimits(x.timestamp,p.rate_limits);
    const u=direct ? p.usage : p.info?.last_token_usage;
    const total=(direct?p.thread_token_usage:p.info?.total_token_usage)?.total_tokens;
    if (!u) continue;
    if (direct && fork && p.thread_id && session!==p.thread_id) continue;
    // A resumed rollout can start with compacted -> turn_context -> token_count.
    // That snapshot belongs to the preceding rollout. Keep only the baseline.
    if (!direct && restoring) {
      if (total!==previous) onRestore(u.total_tokens||0);
      previous=total??previous;
      restoring=false;
      continue;
    }
    started=true; restoring=false;
    if (!direct && (pending || (total && total===previous))) {
      pending=0; previous=total??previous; continue;
    }
    pending=direct?1:0;
    previous=total??previous;
    const read=u.cached_input_tokens||0, write=u.cache_write_input_tokens||0;
    emit(x.timestamp,p.model||model,(u.input_tokens||0)-read-write,u.output_tokens,read,write,
      direct && p.response_id ? p.response_id : [session,x.timestamp,total,u.input_tokens,u.output_tokens].join('/'));
  }
}
function claude(file,emit,warn) {
  for (const x of records(file,s=>s.includes('"assistant"')||s.includes('"message"'),warn)) {
    const m=x.message, u=m?.usage;
    if (x.type!=='assistant'||!u||m.model==='<synthetic>') continue;
    emit(x.timestamp,m.model,u.input_tokens,u.output_tokens,u.cache_read_input_tokens,u.cache_creation_input_tokens,
      m.id ? m.id+'|'+(x.requestId||'') : x.uuid);
  }
}
function workbuddy(file,emit,warn) {
  for (const x of records(file,()=>true,warn)) {
    const d=x.providerData, u=d?.rawUsage, v=d?.usage;
    if (!u && !v) continue;
    const read=u?.prompt_cache_hit_tokens??u?.prompt_tokens_details?.cached_tokens??v?.inputTokensDetails?.[0]?.cached_tokens??0;
    const write=u?.prompt_cache_write_tokens||0;
    emit(x.timestamp,d.model||d.requestModelId,(u?.prompt_tokens??v?.inputTokens??0)-read-write,
      u?.completion_tokens??v?.outputTokens,read,write,d.messageId||x.id,{credits:u?.credit});
  }
}
function harness(file,emit,warn) {
  let model,session;
  for (const x of records(file,s=>/"(session|request\/context|assistant\/message)"/.test(s),warn)) {
    if (x.type==='session') session=x.id;
    if (x.type==='request/context') model=x.data.model;
    const u=x.data?.usage;
    if (x.type!=='assistant/message'||!u) continue;
    emit(x.time,x.data.model||model,u.inputTokens,u.outputTokens,u.cacheReadTokens,u.cacheWriteTokens,
      session && x.seq!=null ? session+'/'+x.seq : undefined);
  }
}
function opencode(file,emit,warn) {
  database(file,db=>{
    for (const table of ['session_message','message']) {
      if (!db.prepare('SELECT 1 FROM sqlite_master WHERE name=?').get(table)) continue;
      for (const row of db.prepare('SELECT id,time_created,data FROM '+table).iterate()) {
        let x;
        try { x=JSON.parse(row.data); } catch { warn(); continue; }
        const t=x.tokens;
        if (!t) continue;
        const model=x.model?.id||x.modelID||x.model;
        emit(x.time?.completed||x.time?.created||row.time_created,model,t.input,(t.output||0)+(t.reasoning||0),
          t.cache?.read,t.cache?.write,row.id,{reported:x.cost});
      }
    }
  });
}
module.exports={codex,claude,workbuddy,harness,opencode,database};
