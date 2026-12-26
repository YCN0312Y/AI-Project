'use strict';
const {database}=require('./readers.cjs');

// Read only the wire fields needed for usage. Leave nested blobs opaque.
function variable(b,p) {
  let n=0, m=1;
  for (let i=0;i<10&&p.i<b.length;i++) {
    const byte=b[p.i++];
    n+=(byte&127)*m;
    if (byte<128) return n;
    m*=128;
  }
  throw Error('Invalid varint');
}
function fields(bytes, repeated) {
  const b=bytes||[], p={i:0}, values={};
  while (p.i<b.length) {
    const tag=variable(b,p), id=tag>>>3, kind=tag&7;
    if (!id) throw Error('Invalid tag');
    let v;
    if (kind===0) v=variable(b,p);
    else if (kind===2) {
      const len=variable(b,p);
      v=b.subarray(p.i,p.i+len); p.i+=len;
    } else if (kind===1||kind===5) p.i+=kind===1?8:4;
    else throw Error('Unknown wire type');
    if (p.i>b.length) throw Error('Incomplete field');
    if (id===17 && repeated) repeated.push(v);
    values[id]=v;
  }
  return values;
}
const str=b=>b?.length?Buffer.from(b).toString('utf8'):undefined;
const seconds=b=>fields(b)[1];
function antigravity(file,emit,warn) {
  database(file,db=>{
    const steps=new Map(), names=new Map(), compactions=[];
    for (const row of db.prepare('SELECT idx, step_type, metadata FROM steps').iterate()) {
      try {
        const m=fields(row.metadata), time=seconds(m[1])||seconds(m[8]);
        steps.set(row.idx,time);
        if (row.step_type===23 && m[9]) compactions.push([fields(m[9]),time]);
      } catch { warn(); }
    }
    function send(u,time,name) {
      if (!(u[2]||u[3]||u[4]||u[5])) return;
      emit(time,name||names.get(u[1])||'Antigravity #'+u[1],u[2],u[3]||((u[9]||0)+(u[10]||0)),u[5],u[4],str(u[11])||str(u[7]));
    }
    for (const {data} of db.prepare('SELECT data FROM gen_metadata ORDER BY idx').iterate()) {
      try {
        const gen=fields(data), attempts=[], chat=fields(gen[1],attempts), u=fields(chat[4]);
        const name=str(chat[21])||str(chat[19]);
        if (name) names.set(u[1]||chat[3],name);
        let time=seconds(fields(chat[9])[4]);
        const indices=gen[2], p={i:0};
        while (!time && p.i<indices?.length) time=steps.get(variable(indices,p));
        send(u,time,name);
        for (const raw of attempts) {
          const a=fields(raw);
          if (a[3]) send(fields(a[2]),time,name);
        }
      } catch { warn(); }
    }
    for (const [u,time] of compactions) send(u,time);
  });
}
module.exports={antigravity,fields};
