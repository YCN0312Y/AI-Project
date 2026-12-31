// Each entry has a matching recording at the same index in the local voice bank.
(function (root) {
  'use strict';
  const {ROYAL}=typeof module!=='undefined'?require('./round.js'):root.Toss;
  const lines = [
    '别急，慢慢来。','没事儿，再来一圈！','这鹅机灵着呢！','稳住，下回准行！',
    '嚯，真准！','好手法，漂亮！','哎哟，套着啦！','嘿，这手真稳！',
    '一把套好几只！','鹅王都让你套着啦！'
  ];
  class Keeper {
    constructor(bubble, sounds, random = Math.random) {
      this.bubble=bubble;
      this.sounds=sounds;
      this.random=random;
      this.reset();
    }
    reset() {
      this.hush();
      this.batches=[];
      this.next=0;
      this.quiet=0;
    }
    hush() {
      this.until=0;
      this.finalLine='';
      this.bubble.hidden=true;
      this.bubble.textContent='';
      this.sounds.stopVoice();
    }
    watch(shots) {
      if (shots.length) this.batches.push(shots);
    }
    pick(first) {
      const choices=[first,first+1,first+2,first+3].filter(i=>i!==this.previous);
      return choices[Math.floor(this.random()*choices.length)];
    }
    update(game) {
      if (this.until && game.time>=this.until) this.hush();
      while (this.batches.length) {
        const shots=this.batches[0];
        // Misses are known at neck height. Wait until they actually touch down.
        if (shots.some(s=>!s.resolved || (!s.hit && s.age<s.groundTime))) break;
        this.batches.shift();
        if (game.time<this.next) continue;
        const hits=shots.filter(s=>s.hit);
        const royal=hits.some(s=>s.reward===ROYAL);
        const last=!game.remaining && !this.batches.length;
        if (!last && !royal && this.quiet<2 && this.random()>(hits.length ? .72 : .43)) {
          this.quiet++;
          continue;
        }
        let id=royal ? 9 : hits.length>1 ? 8 : this.pick(hits.length ? 4 : 0);
        if (this.previous===id && id===8) id=this.pick(4);
        this.quiet=0;
        this.previous=id;
        this.bubble.dataset.tone=hits.length?'cheer':'comfort';
        this.bubble.textContent=lines[id];
        if (last) this.finalLine=lines[id];
        this.bubble.hidden=false;
        this.until=game.time+2.85;
        this.next=game.time+3.35;
        this.sounds.speak(id);
      }
    }
  }
  if (typeof module!=='undefined') module.exports={Keeper,lines};
  else root.Keeper=Keeper;
})(globalThis);
