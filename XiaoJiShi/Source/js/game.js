(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const board = el('game'), canvas = el('play'), panel = el('panel');
  const storage = {
    read(key) {
      try {
        return localStorage.getItem('xiaojishi.'+key) ?? localStorage.getItem('taodae.'+key);
      } catch { return null; }
    },
    save(key,value) { try { localStorage.setItem('xiaojishi.'+key,String(value)); } catch {} }
  };
  const game = new Toss.Round(board.clientWidth || window.innerWidth, board.clientHeight || window.innerHeight);
  const {Flick,canGrab}=ThrowInput;
  const {RINGS,NORMAL,GRAY,ROYAL,THROW_COUNTS,PACKS,cost}=Toss;
  const wallet=new StreetFair.Wallet({
    getItem:key=>localStorage.getItem(key),
    setItem:(key,value)=>localStorage.setItem(key,value)
  });
  const pack=wallet.stalls.goose;
  if (pack && Toss.validTotal(pack.total??RINGS) && Number.isInteger(pack.remaining) &&
      pack.remaining>=0 && pack.remaining<=(pack.total??RINGS)) game.reset(pack);
  const sounds = new Sounds(storage.read('sound') !== 'off');
  const keeper = new Keeper(el('speech'),sounds);
  const effects = new Effects(el('fx'),game);
  let stage = null;
  let rafId = 0;
  function ensureStage() {
    if (stage) return true;
    try {
      stage = new Stage(canvas,game);
      return true;
    } catch (error) {
      console.error(error);
      el('heading').textContent = '无法启动 3D 画面';
      el('desc').textContent = '请用支持 WebGL 2 的浏览器打开游戏，并在浏览器设置里开启图形加速。';
      el('primary').textContent='重新加载';
      el('primary').onclick=()=>location.reload();
      panel.showModal();
      return false;
    }
  }
  let active = !board.hidden;
  if (active && !ensureStage()) return;
  let mode = 'play', drag = null, charge = null, pose = null;
  let last = performance.now(), dirty = true;
  const keys = new Set();
  el('normalPrice').textContent=NORMAL;
  if (el('grayPrice')) el('grayPrice').textContent=GRAY;
  el('royalPrice').textContent=ROYAL;
  for(const n of PACKS) {
    for(const refill of [false,true]){
      const button=document.createElement('button');
      button.type='button';
      button.id=refill ? 'add'+n : n===RINGS?'buy':'buy'+n;
      button.innerHTML='<span>'+(refill?'＋':'买 ')+n+' 圈</span><small>'+cost(n)+' 元</small>';
      button.onclick=()=>refill ? addRings(n) : buy(n);
      el(refill?'refillOptions':'shop').appendChild(button);
    }
  }
  el('refill').onclick=()=>{
    if (mode!=='play' || !game.purchased || game.done || drag || charge) return;
    sounds.unlock(); sounds.play('click');
    dialog('refill');
  };
  const batchButtons=THROW_COUNTS.map(count=>{
    const button=document.createElement('button');
    button.type='button';
    button.dataset.count=count;
    button.textContent=count+'圈';
    button.setAttribute('aria-label','每次扔'+count+'个圈');
    button.onclick=()=>{
      if (mode!=='play' || drag || charge || !game.selectCount(count)) return;
      sounds.unlock(); sounds.play('click');
      savePack(); stats();
      canvas.focus({preventScroll:true});
    };
    el('batch').appendChild(button);
    return button;
  });
  function soundIcon() {
    const btn = el('audio');
    btn.querySelector('use').setAttribute('href',sounds.enabled ? '#sound-on' : '#sound-off');
    btn.setAttribute('aria-label',sounds.enabled ? '关闭音效' : '打开音效');
    btn.title = btn.getAttribute('aria-label');
  }
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  function bump(id) {
    if (reducedMotion.matches) return;
    const node=el(id);
    node.animate([{transform:'none'},{transform:'scale(1.3) rotate(-5deg)'},{transform:'none'}],
      {duration:260,easing:'ease-out'});
  }
  function stats() {
    el('coins').textContent=wallet.balance;
    el('score').textContent=game.score;
    el('left').textContent=game.remaining;
    el('shop').hidden=game.purchased;
    el('count').hidden=!game.purchased;
    el('batch').hidden=!game.purchased || game.remaining===0;
    for (const button of batchButtons) {
      const n=Number(button.dataset.count);
      button.disabled=n>game.remaining;
      button.setAttribute('aria-pressed',String(n===game.perThrow));
    }
    el('break').hidden=!game.purchased;
    el('announce').textContent='余额 '+wallet.balance+' 元，本局获得 '+game.score+' 元，剩余 '+game.remaining+' 圈，每次扔 '+game.perThrow+' 个圈';
  }
  function savePack() {
    if (game.purchased && !game.done) wallet.save('goose',game.snapshot());
  }
  function flashBuy() {
    el('shop').classList.remove('flash');
    void el('shop').offsetWidth;
    el('shop').classList.add('flash');
  }
  function cancelSwing() {
    const current=drag;
    drag=null; charge=null; pose=null; keys.clear();
    canvas.style.cursor='default';
    if (current && canvas.hasPointerCapture(current.id)) canvas.releasePointerCapture(current.id);
  }
  function enter(state) {
    game.reset(state);
    lastHit=lastMiss=-1;
    keeper.reset();
    effects.reset();
    stats();
    resume();
  }
  function buy(total) {
    if (game.purchased && !game.done) return;
    sounds.unlock(); sounds.play('click');
    const next=game.newPack(total);
    if (!wallet.buy('goose',cost(total),next)) {
      if (panel.open) panel.close();
      dialog('poor',total);
      return;
    }
    enter(next);
    bump('coins');
  }
  function addRings(n) {
    if (mode!=='refill') return;
    if (!game.refill(n,(price,state)=>wallet.refill('goose',price,state))) return;
    sounds.play('click');
    stats(); resume();
    bump('coins'); bump('left');
  }
  function resume() {
    if (panel.open) panel.close();
    mode='play';
    last=performance.now();
    canvas.focus({preventScroll:true});
    dirty=true;
  }
  function dialog(next,total=game.total) {
    cancelSwing();
    mode=next; dirty=true;
    const help=next==='help', over=next==='over', poor=next==='poor', refilling=next==='refill';
    if (!over) keeper.hush();
    panel.classList.toggle('award',over && game.caught>0);
    el('refillOptions').hidden=!refilling;
    el('primary').disabled=false;
    el('heading').textContent=refilling ? '中途补圈' :
      poor ? '余额不足' : help ? '套圈玩法' : over ? '本局结算' : '休息一下';
    if (refilling) {
      el('desc').innerHTML='还剩 <em>'+game.remaining+' 圈</em>　余额 <em>'+wallet.balance+' 元</em>'+
        (wallet.balance<cost(RINGS)?'<p>余额不足，至少需要 '+cost(RINGS)+' 元。</p>':'<p>选一份直接加入本局</p>');
      for(const n of PACKS) el('add'+n).disabled=wallet.balance<cost(n);
    } else if (poor) {
      el('desc').textContent='你还有 '+wallet.balance+' 元，购买 '+total+' 个圈需要 '+cost(total)+' 元。';
    } else if (help) {
      el('desc').innerHTML=
        '<div class="instructions"><p>'+PACKS.map(n=>n+' 圈 '+cost(n)+' 元').join('，')+'。点剩余圈数旁的「＋补圈」可以在本局继续买圈。</p>'+
        '<p>按住手里的圈，向前甩动时松手。用「一次扔」选 <em>'+THROW_COUNTS.join('、')+'</em> 圈，余圈不足时自动换回单圈。</p>'+
        '<p>轻甩投近，用力甩投远。斜甩投向两侧。停住再松手可收回圈。</p>'+
        '<p>白鹅每只 <em>'+NORMAL+' 元</em>，<strong>灰鹅每只 '+GRAY+' 元</strong>，戴皇冠的鹅王每只 <em>'+ROYAL+' 元</em>！连续套中还享 <strong>连中加奖</strong>（2连中 +1元、3连中 +2元、4连中及以上每只 +3元），瞄准灰鹅连中稳稳赚钱，奖励立即到账。</p>'+
        (matchMedia('(pointer:fine)').matches ? '<p>键盘可按住空格蓄力，用左右键调整方向，松开空格投出。Esc 取消或暂停。</p>' : '')+'</div>';
    } else {
      const net=game.score-game.spent;
      el('desc').innerHTML='<div class="result">赢得 <b>'+game.score+'</b> 元</div>'+
        '<p>大鹅 <em>'+(game.caught-game.royal)+'</em> 只　鹅王 <em>'+game.royal+'</em> 只　'+
        (over?'命中率 '+Math.round(game.caught/game.total*100)+'%':'剩余 <em>'+game.remaining+'</em> 圈')+'</p>'+
        '<p>本局共买 '+game.total+' 圈，花费 '+game.spent+' 元</p>'+
        (over ? '<p>本局收支 '+(net>=0?'+':'')+net+' 元　·　余额 <em>'+wallet.balance+'</em> 元</p>' : '');
    }
    if (over) keeper.bubble.hidden=true;
    if (over && keeper.finalLine) {
      const comment=document.createElement('p');
      comment.className='closingLine';
      comment.textContent='摊主大爷说「'+keeper.finalLine+'」';
      el('desc').appendChild(comment);
    }
    el('primary').textContent=refilling ? '暂不购买' : over ? cost(game.lastPack)+' 元再买 '+game.lastPack+' 圈' : (poor || help) ? '知道了' : '继续游戏';
    el('primary').onclick=()=>{
      if (over) return buy(game.lastPack);
      sounds.unlock(); sounds.play('click');
      if (poor) enter(null); else resume();
    };
    el('secondary').hidden=!over && next!=='pause';
    el('secondary').textContent=next==='pause' ? '返回集市' : '返回摊位';
    el('secondary').onclick=()=>{
      sounds.play('click');
      if (next==='pause') {
        if (panel.open) panel.close();
        mode='play';
        window.XiaoJiShi.returnToMarket?.('goose');
      }
      else enter(null);
    };
    panel.showModal();
    if (refilling) el('primary').focus({preventScroll:true});
  }
  let lastHit=-1, lastMiss=-1, payout=0, saveMiss=false;
  // Several hits can resolve across physics substeps of the same frame.
  function settleFrame() {
    if (payout) {
      wallet.award('goose',payout,game.snapshot());
      stats(); bump('score'); bump('coins');
    } else if (saveMiss) savePack();
    payout=0; saveMiss=false;
  }
  function event(type,shot) {
    // Avoid stacking a whole batch of simultaneous full-volume sounds.
    if (type==='hit') {
      if (game.time<lastHit || game.time-lastHit>.085) sounds.play(type);
      lastHit=game.time;
    } else if (type==='miss') {
      if ((game.time<lastMiss || game.time-lastMiss>.13) && Math.abs(game.time-lastHit)>.1) sounds.play(type);
      lastMiss=game.time;
    } else sounds.play(type);
    if (type==='done') {
      settleFrame();
      wallet.save('goose',null);
      return dialog('over');
    }
    if (type==='hit') {
      payout+=shot.reward;
      effects.hit(shot);
    } else saveMiss=true;
  }
  function toss(impulse) {
    if (!impulse || mode!=='play') return;
    const start=game.shots.length;
    if (game.launch(impulse,game.grip(pose))) {
      keeper.watch(game.shots.slice(start));
      sounds.play('throw');
      savePack();
      stats(); bump('left');
    }
  }
  function ready() {
    return mode==='play' && game.purchased && game.remaining>0 && !game.cooldown && !game.done;
  }
  function sample(e) {
    for (const point of e.getCoalescedEvents?.() || []) drag.push(point);
    drag.push(e);
    pose=drag.pose();
  }
  canvas.addEventListener('pointerdown',e=>{
    if (!active || mode!=='play' || drag || charge || e.button!==0 || !e.isPrimary) return;
    if (!game.purchased) return flashBuy();
    if (!ready() || !canGrab(game,e.clientX,e.clientY)) return;
    e.preventDefault();
    sounds.unlock();
    canvas.focus({preventScroll:true});
    drag=new Flick(game,e);
    pose=drag.pose();
    canvas.style.cursor='grabbing';
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if (drag?.id===e.pointerId) sample(e);
    else if (!drag && e.pointerType==='mouse') {
      canvas.style.cursor=ready() && canGrab(game,e.clientX,e.clientY)?'grab':'default';
    }
  });
  canvas.addEventListener('pointerup',e=>{
    if (drag?.id!==e.pointerId) return;
    sample(e);
    toss(drag.velocity());
    cancelSwing();
  });
  for (const name of ['lostpointercapture','pointercancel']) {
    canvas.addEventListener(name,e=>{ if (drag?.id===e.pointerId) cancelSwing(); });
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('keydown',e=>{
    if (!active || mode!=='play' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code==='Escape') {
      e.preventDefault();
      if (drag || charge) cancelSwing(); else if(game.purchased) dialog('pause');
      return;
    }
    if (drag || !ready() || e.target.tagName==='BUTTON') return;
    if (e.code==='ArrowLeft'||e.code==='ArrowRight') {
      e.preventDefault(); keys.add(e.code);
    }
    if (e.code==='Space') {
      e.preventDefault();
      if(e.repeat || charge) return;
      sounds.unlock();
      charge={start:e.timeStamp,slope:0};
    }
  });
  window.addEventListener('keyup',e=>{
    keys.delete(e.code);
    if (!active || e.code!=='Space' || !charge) return;
    const held=e.timeStamp-charge.start;
    if (held>=90) toss({speed:.42+Math.min(1,(held-90)/800)*3.85,slope:charge.slope});
    cancelSwing();
  });
  panel.addEventListener('cancel',e=>{
    e.preventDefault();
    if (mode==='over'||mode==='poor') enter(null); else resume();
  });
  const stalls = {};
  function registerStall(id, api) { stalls[id] = api; }
  function toggleSound() {
    sounds.enabled=!sounds.enabled;
    if (!sounds.enabled) { sounds.stopVoice(); sounds.stopBgm(); }
    sounds.unlock(); sounds.play('click'); soundIcon();
    window.XiaoJiShi?.syncMarketAudio?.();
    for (const s of Object.values(stalls)) s.syncAudio?.();
    storage.save('sound', sounds.enabled?'on':'off');
  }
  const firstGestureUnlock = () => {
    if (sounds.enabled) sounds.unlock();
    window.removeEventListener('pointerdown', firstGestureUnlock, true);
    window.removeEventListener('keydown', firstGestureUnlock, true);
  };
  window.addEventListener('pointerdown', firstGestureUnlock, { capture: true, passive: true });
  window.addEventListener('keydown', firstGestureUnlock, { capture: true, passive: true });
  el('audio').onclick=()=>{
    toggleSound();
    canvas.focus({preventScroll:true});
  };
  el('toMarket').onclick=()=>{
    window.XiaoJiShi?.returnToMarket?.('goose');
  };
  el('rules').onclick=()=>{ sounds.unlock(); sounds.play('click'); dialog('help'); };
  el('break').onclick=()=>{ sounds.unlock(); sounds.play('click'); dialog('pause'); };
  window.addEventListener('resize',()=>{
    if (!active || !board.clientWidth || !board.clientHeight) return;
    cancelSwing();
    game.resize(board.clientWidth,board.clientHeight);
    stage?.resize(); effects.resize(); dirty=true;
  });
  window.addEventListener('blur',cancelSwing);
  window.addEventListener('pagehide',savePack);
  document.addEventListener('visibilitychange',()=>{
    last=performance.now();
    sounds.setSuspended(document.hidden);
    if (active && document.hidden && mode==='play' && game.purchased && !game.done) {
      savePack();
      dialog('pause');
    }
  });
  canvas.addEventListener('webglcontextrestored',()=>{ dirty=true; });
  function startLoop() {
    if (!rafId) { last = performance.now(); rafId = requestAnimationFrame(frame); }
  }
  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }
  function openGoose() {
    board.hidden=false;
    active=true;
    if (!ensureStage()) return;
    const w=board.clientWidth || window.innerWidth, h=board.clientHeight || window.innerHeight;
    game.resize(w,h);
    stage.resize();
    effects.resize();
    stats();
    soundIcon();
    resume();
    stage.draw(pose);
    effects.draw(pose);
    startLoop();
  }
  function closeGoose() {
    savePack();
    cancelSwing();
    keeper.hush();
    if (panel.open) panel.close();
    mode='play';
    active=false;
    stopLoop();
    board.hidden=true;
  }
  registerStall('goose', {
    open: openGoose,
    close: closeGoose,
    leaveWarning() {
      const left = game.remaining + game.shots.length;
      if (!game.purchased || left <= 0) return null;
      return {
        bossName: '套大鹅摊主大爷',
        portraitClass: 'leave-boss-goose',
        message: '小伙子，你手里还有 ' + left + ' 个圈没套完呢！现在走了这些圈就不给你保留啦，直接作废清零，确定要离开吗？'
      };
    },
    warnBoss(msg) {
      const sp = el('speech');
      if (sp) {
        sp.dataset.tone = 'comfort';
        sp.textContent = msg;
        sp.hidden = false;
      }
    },
    resetSession() {
      cancelSwing();
      wallet.save('goose', null);
      enter(null);
    },
    syncAudio: soundIcon,
    syncHud: stats,
    badge() { return null; }
  });
  function syncAllHud(bumpCoins = false) {
    stats();
    for (const s of Object.values(stalls)) {
      if (s.syncHud) s.syncHud();
      else s.syncAudio?.();
    }
    window.XiaoJiShi?.syncMarketAudio?.();
    if (bumpCoins) {
      for (const id of ['marketCoins', 'coins', 'turtleCoins', 'lotteryCoins', 'clawCoins', 'blindCoins']) {
        if (el(id)) bump(id);
      }
    }
  }
  window.XiaoJiShi={wallet,sounds,stalls,registerStall,openGoose,closeGoose,toggleSound,syncAllHud};
  function frame(now) {
    rafId = 0;
    if (!active) return;
    const dt = Math.min(.08,Math.max(0,(now-last)/1000));
    last=now;
    if (mode==='play' && !document.hidden) {
      if (charge) {
        const direction=Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));
        charge.slope=Toss.clamp(charge.slope+direction*dt*2.15,-1.66,1.66);
        pose={side:charge.slope*.072,lift:.012+.057*Toss.clamp((now-charge.start)/890,0,1)};
      }
      let remaining=dt;
      while (remaining>0) {
        const t=Math.min(1/90,remaining);
        game.step(t,event);
        remaining-=t;
      }
      if (payout || saveMiss) settleFrame();
      if (mode==='play') keeper.update(game);
      dirty=true;
    }
    if (stage && dirty && !document.hidden) {
      stage.draw(pose); effects.draw(pose);
      dirty=false;
    }
    rafId = requestAnimationFrame(frame);
  }
  stats(); soundIcon(); if (active) startLoop();
})();
