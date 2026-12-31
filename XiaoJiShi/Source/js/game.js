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
  const {RINGS,NORMAL,ROYAL,THROW_COUNTS,PACKS,cost}=Toss;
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
  const custom=document.createElement('button');
  custom.id='custom';
  custom.setAttribute('aria-haspopup','dialog');
  custom.onclick=()=>{
    if (mode!=='play' || drag || charge || !game.remaining) return;
    sounds.unlock(); sounds.play('click');
    dialog('custom');
  };
  el('batch').appendChild(custom);
  const amount=el('amount'), slider=el('slider');
  function updateAmount(n) {
    if (n!==undefined) amount.value=Toss.clamp(n,1,game.maxThrow);
    const value=amount.valueAsNumber;
    const ok=Number.isInteger(value) && value>=1 && value<=game.maxThrow;
    amount.setAttribute('aria-invalid',String(!ok));
    el('primary').disabled=!ok;
    el('less').disabled=ok && value===1;
    el('more').disabled=ok && value===game.maxThrow;
    if (ok) slider.value=value;
    el('amountHint').textContent=ok ? '这一把扔 '+value+' 圈，扔完还剩 '+(game.remaining-value)+' 圈' :
      '请输入 1 到 '+game.maxThrow+' 之间的整数';
  }
  amount.oninput=()=>updateAmount();
  amount.onfocus=()=>amount.select();
  amount.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el('primary').click();}};
  slider.oninput=()=>updateAmount(slider.valueAsNumber);
  el('less').onclick=()=>updateAmount(slider.valueAsNumber-1);
  el('more').onclick=()=>updateAmount(slider.valueAsNumber+1);
  el('allRings').onclick=()=>updateAmount(game.maxThrow);
  function soundIcon() {
    const btn = el('audio');
    btn.querySelector('use').setAttribute('href',sounds.enabled ? '#sound-on' : '#sound-off');
    btn.setAttribute('aria-label',sounds.enabled ? '关闭音效' : '打开音效');
    btn.title = btn.getAttribute('aria-label');
  }
  function bump(id) {
    const item = el(id);
    item.classList.remove('bump');
    void item.offsetWidth;
    item.classList.add('bump');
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
    const chosen=!THROW_COUNTS.includes(game.perThrow);
    custom.textContent=chosen ? game.perThrow+'圈' : '自定义';
    custom.setAttribute('aria-pressed',String(chosen));
    custom.setAttribute('aria-label','自定义扔圈数量，当前每次 '+game.perThrow+' 圈');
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
    lastHit=lastMiss=lastMissSave=-1;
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
    const help=next==='help', over=next==='over', poor=next==='poor', editing=next==='custom', refilling=next==='refill';
    if (!over) keeper.hush();
    panel.classList.toggle('award',over && game.caught>0);
    el('quantity').hidden=!editing;
    el('refillOptions').hidden=!refilling;
    el('primary').disabled=false;
    el('heading').textContent=refilling ? '中途补圈' : editing ? '一次扔几个圈？' :
      poor ? '余额不足' : help ? '套圈玩法' : over ? '本局结算' : '休息一下';
    if (refilling) {
      el('desc').innerHTML='还剩 <em>'+game.remaining+' 圈</em>　余额 <em>'+wallet.balance+' 元</em>'+
        (wallet.balance<cost(RINGS)?'<p>余额不足，至少需要 '+cost(RINGS)+' 元。</p>':'<p>选一份直接加入本局</p>');
      for(const n of PACKS) el('add'+n).disabled=wallet.balance<cost(n);
    } else if (editing) {
      el('desc').textContent='本局还剩 '+game.remaining+' 个圈';
      amount.max=slider.max=game.maxThrow;
      el('allRings').textContent=(game.remaining>game.maxThrow?'最多 ':'全选 ')+game.maxThrow+' 圈';
      updateAmount(game.perThrow);
    } else if (poor) {
      el('desc').textContent='你还有 '+wallet.balance+' 元，购买 '+total+' 个圈需要 '+cost(total)+' 元。';
    } else if (help) {
      el('desc').innerHTML=
        '<div class="instructions"><p>'+PACKS.map(n=>n+' 圈 '+cost(n)+' 元').join('，')+'。点剩余圈数旁的「＋补圈」可以在本局继续买圈。</p>'+
        '<p>按住手里的圈，向前甩动时松手。用「一次扔」选 <em>'+THROW_COUNTS.join('、')+'</em> 圈，也可自定义，每次最多 '+Toss.MAX_RINGS+' 圈。余圈不足时自动换回单圈。</p>'+
        '<p>轻甩投近，用力甩投远。斜甩投向两侧。停住再松手可收回圈。</p>'+
        '<p>白鹅和灰鹅每只 <em>'+NORMAL+' 元</em>，戴皇冠的鹅王每只 <em>'+ROYAL+' 元</em>。奖励立即到账。</p>'+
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
    el('primary').textContent=refilling ? '暂不购买' : editing ? '确定' : over ? cost(game.lastPack)+' 元再买 '+game.lastPack+' 圈' : (poor || help) ? '知道了' : '继续游戏';
    el('primary').onclick=()=>{
      if (over) return buy(game.lastPack);
      if (editing) {
        if (!game.selectCount(amount.valueAsNumber)) return;
        savePack(); stats();
      }
      sounds.unlock(); sounds.play('click');
      if (poor) enter(null); else resume();
    };
    el('secondary').hidden=!over && !editing && next!=='pause';
    el('secondary').textContent=editing ? '取消' : next==='pause' ? '返回集市' : '返回摊位';
    el('secondary').onclick=()=>{
      sounds.play('click');
      if (editing) resume();
      else if (next==='pause') window.XiaoJiShi.returnToMarket?.('goose');
      else enter(null);
    };
    panel.showModal();
    if (refilling) el('primary').focus({preventScroll:true});
  }
  let lastHit=-1, lastMiss=-1, lastMissSave=-1;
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
      wallet.save('goose',null);
      return dialog('over');
    }
    if (type==='hit') {
      wallet.award('goose',shot.reward,game.snapshot());
      effects.hit(shot);
      stats(); bump('score'); bump('coins');
    } else if (game.time!==lastMissSave) {
      lastMissSave=game.time;
      savePack();
    }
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
    if (!sounds.enabled) sounds.stopVoice();
    sounds.unlock(); sounds.play('click'); soundIcon();
    window.XiaoJiShi?.syncMarketAudio?.();
    for (const s of Object.values(stalls)) s.syncAudio?.();
    storage.save('sound', sounds.enabled?'on':'off');
  }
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
    if (document.hidden) sounds.stopVoice();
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
    syncAudio: soundIcon,
    syncHud: stats,
    badge() {
      const s = wallet.stalls.goose;
      return s && s.remaining > 0 ? '继续游玩 · 剩 ' + s.remaining + ' 圈' : null;
    }
  });
  function syncAllHud(bumpCoins = false) {
    stats();
    for (const s of Object.values(stalls)) {
      if (s.syncHud) s.syncHud();
      else s.syncAudio?.();
    }
    window.XiaoJiShi?.syncMarketAudio?.();
    if (bumpCoins) {
      for (const id of ['marketCoins', 'coins', 'turtleCoins', 'lotteryCoins', 'clawCoins']) {
        const node = el(id);
        if (node) {
          node.classList.remove('bump');
          void node.offsetWidth;
          node.classList.add('bump');
        }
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
