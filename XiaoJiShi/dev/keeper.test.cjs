const test=require('node:test');
const assert=require('node:assert/strict');
const {Keeper,lines}=require('../Source/js/keeper.js');
const {NORMAL,ROYAL}=require('../Source/js/round.js');
function fixture(random=()=>0){
  const spoken=[], bubble={dataset:{}};
  const host=new Keeper(bubble,{speak:i=>spoken.push(i),stopVoice(){}},random);
  const game={time:0,remaining:10};
  const play=(...shots)=>{host.watch(shots);host.update(game);};
  return {host,game,spoken,bubble,play};
}
const miss=()=>({resolved:true,age:1,groundTime:.75,hit:null});
const hit=(reward=NORMAL)=>({resolved:true,hit:{},reward});
test('a miss must reach the grass before comfort starts',()=>{
  const {host,game,spoken,bubble,play}=fixture();
  const s=miss();
  s.age=.7;
  play(s);
  assert(bubble.hidden);
  s.age=.8;
  host.update(game);
  assert.deepEqual(spoken,[0]);
  assert.equal(bubble.dataset.tone,'comfort');
  assert.equal(bubble.textContent,lines[0]);
  game.time+=3;
  host.update(game);
  assert(bubble.hidden);
});
test('an entire batch is scored before speaking, including a late hit',()=>{
  for(const count of [5,10,20]){
    const {host,game,spoken,bubble,play}=fixture();
    const shots=Array.from({length:count},miss);
    const last=shots.at(-1);
    last.resolved=false;
    play(...shots);
    assert(!spoken.length);
    Object.assign(last,hit());
    host.update(game);
    host.update(game);
    assert.deepEqual(spoken,[4]);
    assert.equal(bubble.dataset.tone,'cheer');
  }
});
test('several catches and a crowned goose have their own lines',()=>{
  const {game,spoken,play}=fixture();
  play(hit(),hit(),miss());
  game.time+=4;
  play(hit(),hit(ROYAL),hit());
  assert.deepEqual(spoken,[8,9]);
});
test('quick repeats do not stack voices or repeat the same line',()=>{
  const {game,spoken,play}=fixture();
  play(hit());
  game.time+=.5;
  play(miss());
  assert.deepEqual(spoken,[4]);
  game.time+=3.1;
  play(hit());
  assert.deepEqual(spoken,[4,5]);
});
test('some throws are quiet and the last batch is acknowledged',()=>{
  const {game,host,spoken,play}=fixture(()=>.95);
  play(miss());
  assert.equal(spoken.length,0);
  game.remaining=0;
  play(hit(),miss());
  assert.equal(host.finalLine,lines[7]);
  assert.deepEqual(spoken,[7]);
  host.reset();
  assert.equal(host.finalLine,'');
});
test('starting a round clears pending feedback and stale result text',()=>{
  const {game,host,bubble,spoken,play}=fixture();
  play(hit());
  const shot={resolved:false};
  play(shot);
  host.reset();
  Object.assign(shot,miss());
  game.time=6;
  host.update(game);
  assert(bubble.hidden);
  assert.equal(host.finalLine,'');
  assert.equal(spoken.length,1);
});
