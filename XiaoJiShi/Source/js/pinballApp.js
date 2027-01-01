// Interactive 「弹弹珠」 (Street-Fair Marble Pinball) controller & 3D cabinet.
// 5元/次 · 1倍(随机5灯奖5元) / 2倍(随机3灯奖20元) / 5倍(随机1灯奖50元) / 10倍(1->10顺序单灯奖100元).
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const PI = Math.PI, TAU = PI * 2;



  window.initPinballStall = function initPinballStall(app) {
    const rootEl = el('pinball');
    if (!rootEl || !window.PinballGame) return;

    const PG = window.PinballGame;
    const game = new PG.PinballGame();

    const canvas = el('pinballCanvas');
    let stage;
    const effects=el('pinFx'),ctx=effects.getContext('2d');
    const ledDigits = el('pinballLed');
    const coinsEl = el('pinballCoins');
    const wonEl = el('pinballWon');
    const modeLabelEl = el('pinballModeText');
    const modeBtn = el('pinballGreenBtn');
    const shiftBtn = el('pinballShiftBtn');
    const modesEl = el('pinballModes');
    const shopEl = el('pinballShop');
    const plungerTrack = el('pinballPlunger');
    const plungerKnob = el('pinballKnob');
    const plungerFill = el('pinballPowerFill');
    const toastEl = el('pinballToast');
    const panel = el('pinballPanel');
    const headingEl = el('pinballHeading');
    const descEl = el('pinballDesc');
    const primaryBtn = el('pinballPrimary');
    const secondaryBtn = el('pinballSecondary');

    const keeper = window.StallKeeper ? new window.StallKeeper.StallKeeper('pinball', {
      wrap: el('pinballKeeper'),
      bubble: el('pinballSpeech'),
      sounds: app.sounds
    }) : null;

    let active = false;
    let rafId = 0;
    let lastTs = 0;
    let viewW = 400, viewH = 472, dpr = 1;
    let sparks = [];
    let floaters = [];
    let fxDirty = false;
    let toastTimer = 0;
    let ledFlashText = '';
    let ledFlashTimer = 0;
    let pegSoundCooldown = 0;

    let dragPointerId = null;
    let dragStartY = 0;
    let keyCharging = false;
    let keyDir = 1;
    let lastTickStep = 0;

    const saved = app.wallet.stalls.pinball;
    if (saved) game.restore(saved);

    // Build 4 multiplier selector buttons (1倍 / 2倍 / 5倍 / 10倍)
    const modeBtns = PG.MODES.map((m, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pin-mode-chip';
      btn.dataset.mode = m.id;
      btn.innerHTML = `<b>${m.label}</b><small>${m.sequential ? '顺序1灯' : '随机' + m.litCount + '灯'}·奖${m.prize}元</small>`;
      btn.addEventListener('click', () => chooseMode(idx));
      modesEl.appendChild(btn);
      return { idx, btn };
    });

    // Build coin-in pack buttons (1颗5元 / 5颗25元 / 10颗50元 / 20颗100元)
    const shopBtns = PG.PACKS.map(count => {
      const cost = PG.packCost(count);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pin-coin-btn';
      btn.innerHTML = `<strong>${count}颗</strong><small>${cost}元</small>`;
      btn.addEventListener('click', () => buyPack(count));
      shopEl.appendChild(btn);
      return { count, cost, btn };
    });

    function showToast(text, tone = 'info', ms = 2200) {
      toastEl.textContent = text;
      toastEl.dataset.tone = tone;
      toastEl.hidden = false;
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.hidden = true; toastTimer = 0; }, ms);
    }

    function flashLed(text, sec = 1.3) {
      ledFlashText = text;
      ledFlashTimer = sec;
    }

    function persist() {
      app.wallet.save('pinball', game.serialize());
    }

    function syncAudioIcon() {
      const btn = el('pinballAudio');
      const on = app.sounds.enabled;
      btn.querySelector('use').setAttribute('href', on ? '#sound-on' : '#sound-off');
      btn.setAttribute('aria-label', on ? '关闭音效' : '打开音效');
      btn.title = btn.getAttribute('aria-label');
    }

    function syncPlungerUi() {
      const p = game.pull;
      plungerKnob.style.transform = `translateY(${Math.round(p * Math.max(18,plungerTrack.clientHeight-45))}px)`;
      plungerFill.style.height = `${Math.round(p * 100)}%`;
      plungerFill.dataset.zone = p < 0.35 ? 'low' : p < 0.72 ? 'sweet' : 'max';
      plungerTrack.classList.toggle('pulling', p > 0.02);
      plungerTrack.classList.toggle('ready', game.marbles > 0 && game.phase !== 'flying');
    }

    function syncHud() {
      coinsEl.textContent = app.wallet.balance;
      wonEl.textContent = game.won;

      if (ledFlashTimer > 0 && ledFlashText) {
        ledDigits.textContent = ledFlashText;
      } else {
        ledDigits.textContent = String(game.marbles).padStart(2, '0');
      }

      const m = game.mode;
      modeLabelEl.innerHTML = `<b>${m.label}</b><span>奖${m.prize}元</span>`;
      const busy = game.phase === 'flying';
      modeBtn.disabled = busy;
      shiftBtn.disabled = busy || m.sequential;
      shiftBtn.textContent = m.sequential ? '顺序走灯中' : '换灯位';

      for (const { idx, btn } of modeBtns) {
        btn.disabled = busy;
        btn.setAttribute('aria-pressed', String(idx === game.modeIndex));
      }
      for (const { cost, btn } of shopBtns) {
        btn.disabled = busy || app.wallet.balance < cost;
      }
      syncPlungerUi();
      syncAudioIcon();
      app.syncBadges?.();
    }

    function chooseMode(idx) {
      if (game.phase === 'flying') return;
      app.sounds.unlock();
      game.selectMode(idx);
      app.sounds.play('pinMode');
      if (game.marbles > 0) persist();
      const m = game.mode;
      flashLed(m.mult + 'x', 0.9);
      showToast(
        m.sequential
          ? `10倍顺序走灯！1→10号从左往右只亮1个灯，进亮灯洞直接奖 100 元！`
          : `${m.label}（随机 ${m.litCount} 个亮灯）：命中亮灯洞奖励 ${m.prize} 元！`,
        'info',
        2400
      );
      keeper?.react(m.sequential ? 'mode10' : 'mode');
      syncHud();
    }

    function buyPack(count) {
      if (game.phase === 'flying') return;
      app.sounds.unlock();
      const cost = PG.packCost(count);
      if (app.wallet.balance < cost) {
        showDialog('broke', cost);
        return;
      }
      const nextState = {
        marbles: game.marbles + count,
        cost: game.cost + cost,
        won: game.won,
        shots: game.shots,
        modeIndex: game.modeIndex,
        litArray: game.litArray.slice(),
        seqIndex: game.seqIndex
      };
      const ok = app.wallet.stalls.pinball
        ? app.wallet.refill('pinball', cost, nextState)
        : app.wallet.buy('pinball', cost, nextState);
      if (!ok) {
        showDialog('broke', cost);
        return;
      }
      game.addPack(count);
      app.sounds.play('coinIn');
      flashLed('+' + count, 0.9);
      showToast(`已购 ${count} 颗弹珠（${cost}元），下拉红拉杆开弹！`, 'good', 2000);
      keeper?.react('buy');
      syncHud();
    }

    function spawnSparks(bx, by, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * TAU;
        const sp = 14 + Math.random() * 34;
        sparks.push({
          x: bx, y: by,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 8,
          r: 1.1 + Math.random() * 1.4,
          color,
          life: 0.28 + Math.random() * 0.24,
          age: 0
        });
      }
      if (sparks.length > 72) sparks.splice(0, sparks.length - 72);
    }

    function spawnFloater(bx, by, text, color) {
      floaters.push({ x: bx, y: by, text, color, age: 0, life: 1.35 });
    }

    function onPhysicsEvent(type, info) {
      if (type === 'peg') {
        if (pegSoundCooldown <= 0 && info.impact > 7) {
          app.sounds.play('pinPeg');
          pegSoundCooldown = 0.045;
        }
        spawnSparks(info.x, info.y, info.color || '#ffe066', 3);
      } else if (type === 'bumper') {
        app.sounds.play('pinBumper');
        spawnSparks(info.x, info.y, '#ffffff', 7);
      } else if (type === 'land') {
        const nextSnap = game.serialize();
        if (info.lit && info.prize > 0) {
          if (app.wallet.stalls.pinball) app.wallet.award('pinball', info.prize, nextSnap);
          else { app.wallet.credit(info.prize); app.wallet.save('pinball', nextSnap); }
          app.sounds.play(info.prize >= 50 ? 'jackpot' : 'pinDispense');
          flashLed(info.prize >= 100 ? '100' : '+' + info.prize, 1.8);
          const sx = PG.slotCenterX(info.slot);
          spawnSparks(sx, PG.SLOT_SETTLE_Y - 3, '#ffd93d', info.prize >= 50 ? 28 : 16);
          spawnFloater(sx, PG.SLOT_TOP_Y - 4, `+${info.prize}元!`, info.prize >= 50 ? '#ff1e56' : '#ff7b00');
          showToast(`命中 ${info.slotNumber} 号亮灯洞！直接奖励 ${info.prize} 元到钱包！`, 'win', 2600);
          keeper?.react(info.prize >= 50 ? 'jackpot' : 'win', null, { force: info.prize >= 50 });
        } else {
          app.wallet.save('pinball', nextSnap);
          app.sounds.play('miss');
          showToast(`落入 ${info.slotNumber} 号未亮灯洞${info.marbles > 0 ? '，再接再厉！' : '，可继续买珠挑战！'}`, 'info', 1900);
          keeper?.react('miss');
        }
        syncHud();
      }
    }

    function releaseLaunch() {
      if (game.phase !== 'charging' && game.pull <= 0.02) return;
      const shot = game.launch(game.pull);
      if (shot) {
        app.sounds.play('pinLaunch');
        syncHud();
      } else {
        syncPlungerUi();
      }
    }

    // --- Plunger Drag Interaction ---
    plungerTrack.addEventListener('pointerdown', e => {
      if (!active || game.phase === 'flying') return;
      app.sounds.unlock();
      if (game.marbles <= 0) {
        showToast('请先购买弹珠（5元/颗）再拉杆发射！', 'info', 2000);
        return;
      }
      e.preventDefault();
      dragPointerId = e.pointerId;
      dragStartY = e.clientY;
      lastTickStep = 0;
      plungerTrack.setPointerCapture?.(e.pointerId);
      game.setPull(0.16);
      syncPlungerUi();
    });

    plungerTrack.addEventListener('pointermove', e => {
      if (e.pointerId !== dragPointerId) return;
      const dy = Math.max(0, e.clientY - dragStartY);
      const p = clamp(0.12 + dy / 90, 0.08, 1);
      game.setPull(p);
      const step = Math.floor(p * 6);
      if (step !== lastTickStep) {
        lastTickStep = step;
        app.sounds.play('pinPull');
      }
      syncPlungerUi();
    });

    function endDrag(e) {
      if (e.pointerId !== dragPointerId) return;
      dragPointerId = null;
      if (plungerTrack.hasPointerCapture?.(e.pointerId)) {
        try { plungerTrack.releasePointerCapture(e.pointerId); } catch {}
      }
      releaseLaunch();
    }
    plungerTrack.addEventListener('pointerup', endDrag);
    plungerTrack.addEventListener('pointercancel', e => {
      if (e.pointerId !== dragPointerId) return;
      dragPointerId = null;
      game.setPull(0);
      syncPlungerUi();
    });

    // Green arcade button cycles 1倍 -> 2倍 -> 5倍 -> 10倍
    modeBtn.addEventListener('click', () => chooseMode(game.modeIndex + 1));

    shiftBtn.addEventListener('click', () => {
      if (game.phase === 'flying' || game.mode.sequential) return;
      app.sounds.unlock();
      game.shuffleLights();
      app.sounds.play('pinMode');
      if (game.marbles > 0) persist();
      syncHud();
    });

    function onKeyDown(e) {
      if (!active || panel.open || el('leavePanel')?.open) return;
      if ((e.code === 'Space' || e.code === 'ArrowDown') && !e.repeat) {
        if (game.phase === 'flying') return;
        e.preventDefault();
        app.sounds.unlock();
        if (game.marbles <= 0) {
          showToast('请先购买弹珠（5元/颗）！', 'info', 1800);
          return;
        }
        keyCharging = true;
        keyDir = 1;
        game.setPull(0.14);
        syncPlungerUi();
      } else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && game.phase !== 'flying') {
        e.preventDefault();
        chooseMode(game.modeIndex + (e.code === 'ArrowRight' ? 1 : -1));
      }
    }

    function onKeyUp(e) {
      if (!active) return;
      if ((e.code === 'Space' || e.code === 'ArrowDown') && keyCharging) {
        e.preventDefault();
        keyCharging = false;
        releaseLaunch();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    function showDialog(kind, needed = 5) {
      secondaryBtn.hidden = true;
      if (kind === 'rules') {
        headingEl.textContent = '弹弹珠玩法说明';
        descEl.innerHTML =
          '<div class="instructions">' +
          '<p>经典投币弹弹珠机，<strong>每弹一次 5 元</strong>，进亮灯球洞立即发放现金奖励到钱包！</p>' +
          '<p><strong>四档倍率与奖励：</strong><br>' +
          '· <em>1 倍</em>：10 个洞口中随机亮 <strong>5 个灯</strong>，进洞奖 <strong>5 元</strong>；<br>' +
          '· <em>2 倍</em>：随机亮 <strong>3 个灯</strong>，进洞奖 <strong>20 元</strong>；<br>' +
          '· <em>5 倍</em>：随机亮 <strong>1 个灯</strong>，进洞奖 <strong>50 元</strong>；<br>' +
          '· <em>10 倍</em>：从左往右 <strong>1号→2号→…→10号顺序单灯循环亮</strong>（每次只亮 1 个灯，难度最高），进当前亮灯洞口直奖 <strong>100 元</strong>！</p>' +
          '<p><strong>操作方式：</strong>下拉右下角红拉杆（或按住空格键松手）控制发力大小，调整弹珠落区。</p>' +
          '<p><strong>离摊提醒：</strong>离开摊位时未弹完的弹珠将直接重置不保留，请弹完再走哦！</p>' +
          '</div>';
        primaryBtn.textContent = '我知道了';
        primaryBtn.onclick = () => panel.close();
      } else {
        headingEl.textContent = '余额不足';
        descEl.innerHTML = `<p>当前余额 <em>${app.wallet.balance} 元</em>，购买这档弹珠需要 <em>${needed} 元</em>。可以去邮箱领礼金，或换其他摊位赢点钱回来继续挑战！</p>`;
        primaryBtn.textContent = '返回集市';
        primaryBtn.onclick = () => { panel.close(); app.returnToMarket('pinball'); };
        secondaryBtn.textContent = '留在这里';
        secondaryBtn.hidden = false;
        secondaryBtn.onclick = () => panel.close();
      }
      if (!panel.open) panel.showModal();
    }

    el('pinballToMarket').addEventListener('click', () => {
      app.sounds.unlock();
      app.returnToMarket('pinball');
    });
    el('pinballAudio').addEventListener('click', () => {
      app.toggleSound();
      syncAudioIcon();
    });
    el('pinballHelp').addEventListener('click', () => {
      app.sounds.unlock();
      showDialog('rules');
    });

    function resize() {
      stage??=new PinballStage(canvas, el('pinLabels'), game);
      stage.resize();
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      viewW = rect.width;
      viewH = rect.height;
      dpr = window.Toy?.fxRatio ? window.Toy.fxRatio(viewW, viewH) : Math.min(1.5, devicePixelRatio || 1);
      const pw = Math.max(1, Math.round(viewW * dpr));
      const ph = Math.max(1, Math.round(viewH * dpr));
      if (effects.width !== pw || effects.height !== ph) {
        effects.width = pw;
        effects.height = ph;
      }
    }

    function render() {
      if(!stage)return;
      stage.draw(game);
      if(!sparks.length&&!floaters.length){
        if(fxDirty){ ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,viewW,viewH); fxDirty=false; }
        return;
      }
      fxDirty=true;
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.clearRect(0,0,viewW,viewH);
      ctx.save();
      ctx.scale(viewW/PG.BOARD_W,viewH/PG.BOARD_H);
      // Hit sparks & floating cash win numbers
      for (const sp of sparks) {
        const alpha = 1 - sp.age / sp.life;
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.beginPath();
        const point=stage.project(sp.x,sp.y);
        ctx.arc(point.x,point.y, sp.r * alpha, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (floaters.length) {
        ctx.font = '900 7.4px "Microsoft YaHei", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const f of floaters) {
          const t = f.age / f.life;
          ctx.globalAlpha = clamp(1 - t * t, 0, 1);
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = '#ffffff';
          const pos=stage.project(f.x,f.y);
          ctx.strokeText(f.text, pos.x, pos.y - t * 14);
          ctx.fillStyle = f.color;
          ctx.fillText(f.text, pos.x, pos.y - t * 14);
        }
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    function frame(ts) {
      if (!active) { rafId = 0; return; }
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      if (pegSoundCooldown > 0) pegSoundCooldown -= dt;
      if (ledFlashTimer > 0) {
        ledFlashTimer -= dt;
        if (ledFlashTimer <= 0) { ledFlashText = ''; syncHud(); }
      }

      if (keyCharging && game.phase !== 'flying' && game.marbles > 0) {
        let next = game.pull + keyDir * dt * 1.15;
        if (next >= 1) { next = 1; keyDir = -1; }
        else if (next <= 0.14) { next = 0.14; keyDir = 1; }
        game.setPull(next);
        syncPlungerUi();
      }

      game.step(dt, onPhysicsEvent);

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.age += dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 45 * dt;
        if (sp.age >= sp.life) sparks.splice(i, 1);
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        floaters[i].age += dt;
        if (floaters[i].age >= floaters[i].life) floaters.splice(i, 1);
      }

      if (!document.hidden && !panel.open) render();
      rafId = requestAnimationFrame(frame);
    }

    function startLoop() {
      if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(frame); }
    }
    function stopLoop() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }

    function resetSession() {
      keyCharging = false;
      dragPointerId = null;
      game.resetAll();
      sparks = [];
      floaters = [];
      ledFlashText = '';
      ledFlashTimer = 0;
      toastEl.hidden = true;
      app.wallet.save('pinball', null);
    }

    window.addEventListener('resize', () => { if (active) resize(); });

    app.registerStall('pinball', {
      open() {
        active = true;
        rootEl.hidden = false;
        const fresh = app.wallet.stalls.pinball;
        if (fresh && game.marbles === 0 && game.phase === 'idle') game.restore(fresh);
        requestAnimationFrame(() => {
          if(!active)return;
          resize();
          syncHud();
          render();
          startLoop();
        });
        keeper?.react('enter', null, { force: true, skipVoice: !app.sounds.enabled });
      },
      close() {
        active = false;
        keyCharging = false;
        dragPointerId = null;
        if (game.phase === 'charging') game.setPull(0);
        stopLoop();
        keeper?.hush();
        if (panel.open) panel.close();
        rootEl.hidden = true;
      },
      leaveWarning() {
        const rem = game.marbles;
        if (rem <= 0 && game.phase !== 'flying') return null;
        return {
          bossName: '弹珠摊大叔',
          portraitClass: 'leave-boss-pinball',
          message: rem > 0
            ? `嘿等等！你还有 ${rem} 颗弹珠没弹完呢！现在走了剩下的弹珠就不给你保留啦，直接清零重置，确定要离开吗？`
            : '嘿等等！这颗弹珠还在盘面上滚着呢！现在离开本颗弹珠就不算数也不保留啦，确定要离开吗？'
        };
      },
      warnBoss() {
        keeper?.react('leave', null, { force: true });
      },
      resetSession,
      syncAudio() { syncAudioIcon(); if (!app.sounds.enabled) keeper?.hush(); },
      syncHud() { if (active) syncHud(); },
      syncWallet() { if (active) syncHud(); },
      badge() { return null; }
    });
  };
})();
