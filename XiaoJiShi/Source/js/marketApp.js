// XiaoJiShi Market Hub controller & 5-stall scene router (乌龟赛跑 / 套大鹅 / 刮刮乐 / 抓娃娃 / 开盲盒).
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const marketEl = el('market');
  const canvas = el('marketCanvas');
  const fxCanvas = el('marketFx');
  const pricePin = el('marketPricePin');
  const speech = el('marketSpeech');
  const enterPrompt = el('enterPrompt');
  const enterBtn = el('enterStall');
  const enterLabel = el('enterLabel');
  const enterHint = el('enterHint');
  const marketHint = el('marketHint');
  const joyEl = el('joystick');
  const joyKnob = joyEl.querySelector('.joy-knob');
  const marketPanel = el('marketPanel');
  const leavePanel = el('leavePanel');
  const leaveAvatar = el('leaveBossAvatar');
  const leaveBossName = el('leaveBossName');
  const leaveDesc = el('leaveDesc');
  const leaveStay = el('leaveStay');
  const leaveConfirm = el('leaveConfirm');
  const curtain = el('curtain');
  let pendingLeaveStall = null;

  const app = window.XiaoJiShi;
  if (!app) return;

  // Initialize the 5 additional interactive stalls and register them on app.stalls
  window.initTurtleStall?.(app);
  window.initLotteryStall?.(app);
  window.initClawStall?.(app);
  window.initBlindStall(app);
  window.initPinballStall?.(app);

  function anyDialogOpen() {
    return Boolean(marketPanel.open || el('mailPanel')?.open || leavePanel?.open);
  }

  const world = new Market.MarketWorld();
  // Start with one entire stall on narrow screens and both centre stalls on wide ones.
  if (window.innerWidth < window.innerHeight*.78) {
    world.cam.x=world.player.x=Market.STALLS.find(s=>s.id==='goose').x;
  }
  let stage;
  let active = false;
  let rafId = 0;
  let currentStallId = null;
  let transitioning = false;
  let last = performance.now();
  let walkedOnce = false;
  let lastNearbyId = null;
  const keys = new Set();
  const overlayCache = { price: { x: NaN, y: NaN, fs: 0, show: false }, speech: { x: NaN, y: NaN } };

  let pointer = null;
  const JOY_DEAD = 14, JOY_MAX = 46;

  const isCoarse = matchMedia('(pointer:coarse)').matches;
  marketHint.textContent = isCoarse
    ? '点击地面或拖动走动 · 走到任意摊位前进入'
    : 'WASD / 方向键 或 点击地面走动 · 走到摊位前按 E 进入';

  function syncHud() {
    el('marketCoins').textContent = app.wallet.balance;
    const btn = el('marketAudio');
    const on = app.sounds.enabled;
    btn.querySelector('use').setAttribute('href', on ? '#sound-on' : '#sound-off');
    btn.setAttribute('aria-label', on ? '关闭音效' : '打开音效');
    btn.title = btn.getAttribute('aria-label');
  }

  function updateStallPrompt() {
    const stall = world.nearbyStall;
    if ((stall?.id ?? null) === lastNearbyId) return;
    if (stall) {
      const badgeText = app.stalls[stall.id]?.badge?.();
      enterPrompt.hidden = false;
      enterLabel.textContent = badgeText
        ? '继续玩 ' + stall.name + '（' + badgeText.replace(/^继续游玩 · /, '') + '）'
        : '进入 ' + stall.name + ' 摊位';
      enterHint.textContent = isCoarse ? stall.priceText : stall.priceText + ' · 按 E / 空格进入';
      speech.textContent = badgeText ? stall.resumeGreeting : stall.greeting;
      overlayCache.speech.x = NaN;
      speech.hidden = false;
      lastNearbyId = stall.id;
    } else {
      enterPrompt.hidden = true;
      speech.hidden = true;
      lastNearbyId = null;
    }
  }

  function syncProjectedOverlays() {
    const pxPerUnit = stage.w / (stage.halfW * 2);
    const nearbyId = world.nearbyStall?.id || null;
    const pos = stage.camera.position;
    if (overlayCache.x===pos.x && overlayCache.z===pos.z && overlayCache.w===stage.w &&
        overlayCache.h===stage.h && overlayCache.near===nearbyId && (speech.hidden || !Number.isNaN(overlayCache.speech.x))) return;
    overlayCache.x=pos.x; overlayCache.z=pos.z;
    overlayCache.w=stage.w; overlayCache.h=stage.h; overlayCache.near=nearbyId;

    // Keep the price text aligned cleanly inside the vendor's wooden easel board.
    const pricePt = stage.project(-0.04, 1.03, -3.59);
    const pShow = pricePt.visible && pricePt.x > -48 && pricePt.x < stage.w + 48 && pricePt.y > 40 && pricePt.y < stage.h - 20;
    const pc = overlayCache.price;
    if (pShow !== pc.show) { pricePin.hidden = !pShow; pc.show = pShow; }
    if (pShow) {
      const px = Math.round(pricePt.x * 2) * 0.5;
      const py = Math.round(pricePt.y * 2) * 0.5;
      const fs = Math.round(Math.max(7.5, Math.min(pxPerUnit * 0.125, 12)) * 10) / 10;
      if (fs !== pc.fs) { pricePin.style.fontSize = fs + 'px'; pc.fs = fs; }
      if (px !== pc.x || py !== pc.y) {
        pricePin.style.transform = `translate3d(${px}px,${py}px,0) translate(-50%,-50%)`;
        pc.x = px; pc.y = py;
      }
    }

    // Project the greeting above the nearby stall.
    if (!speech.hidden && world.nearbyStall) {
      const st = world.nearbyStall;
      const pt = stage.project(st.speechX, st.speechY, st.speechZ);
      if (pt.visible) {
        const sx = Math.round(Math.max(96, Math.min(stage.w - 96, pt.x)) * 2) * 0.5;
        const sy = Math.round(Math.max(84, pt.y - 10) * 2) * 0.5;
        const sc = overlayCache.speech;
        if (sx !== sc.x || sy !== sc.y) {
          speech.style.transform = `translate3d(${sx}px,${sy}px,0) translate(-50%,-100%)`;
          sc.x = sx; sc.y = sy;
        }
      }
    }
  }

  function hideJoystick() {
    joyEl.hidden = true;
    joyKnob.style.transform = 'translate(-50%,-50%)';
  }

  function clearInputs() {
    keys.clear();
    if (pointer && canvas.hasPointerCapture?.(pointer.id)) {
      try { canvas.releasePointerCapture(pointer.id); } catch {}
    }
    pointer = null;
    hideJoystick();
  }

  function transitionTo(fn, instant = false) {
    if (transitioning) return;
    const reduced = instant || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { fn(); return; }
    transitioning = true;
    curtain.classList.add('show');
    setTimeout(() => {
      fn();
      requestAnimationFrame(() => {
        curtain.classList.remove('show');
        setTimeout(() => { transitioning = false; }, 190);
      });
    }, 170);
  }

  function startMarketLoop() {
    if (!rafId) { last = performance.now(); rafId = requestAnimationFrame(frame); }
  }
  function stopMarketLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  function closeAllStalls() {
    for (const s of Object.values(app.stalls)) s.close?.();
    currentStallId = null;
  }

  function enterStall(stall, opts = {}) {
    const id = typeof stall === 'string' ? stall : stall?.id;
    const handler = app.stalls[id];
    if (!handler || transitioning) return;
    if (!opts.silent) { app.sounds.unlock(); app.sounds.play('click'); }
    clearInputs();
    world.clearDestination();
    transitionTo(() => {
      closeAllStalls();
      active = false;
      stopMarketLoop();
      marketEl.hidden = true;
      currentStallId = id;
      handler.open();
      try { sessionStorage.setItem('xiaojishi.scene', id); } catch {}
    }, Boolean(opts.instant));
  }

  function showMarket(opts = {}) {
    const reveal = () => {
      closeAllStalls();
      try { sessionStorage.removeItem('xiaojishi.scene'); } catch {}
      marketEl.hidden = false;
      try {
        stage ??= new MarketStage(canvas, fxCanvas, world);
      } catch (error) {
        console.error(error);
        marketEl.hidden=true;
        app.openGoose();
        return;
      }
      active = true;
      lastNearbyId = undefined;
      clearInputs();
      if (opts.fromStall) {
        world.placeNearStall(opts.fromStall);
      }
      stage.resize(marketEl.clientWidth || window.innerWidth, marketEl.clientHeight || window.innerHeight);
      syncHud();
      updateStallPrompt();
      stage.draw();
      syncProjectedOverlays();
      startMarketLoop();
      canvas.focus({ preventScroll: true });
    };
    if (opts.instant) reveal();
    else transitionTo(reveal, false);
  }

  function finalizeLeave(fromStall) {
    const handler = app.stalls[fromStall];
    handler?.resetSession?.();
    showMarket({ fromStall });
  }

  leaveStay?.addEventListener('click', () => {
    app.sounds.unlock();
    app.sounds.play('click');
    pendingLeaveStall = null;
    if (leavePanel.open) leavePanel.close();
  });

  leaveConfirm?.addEventListener('click', () => {
    app.sounds.unlock();
    app.sounds.play('click');
    const id = pendingLeaveStall || currentStallId || 'goose';
    pendingLeaveStall = null;
    if (leavePanel.open) leavePanel.close();
    finalizeLeave(id);
  });

  leavePanel?.addEventListener('cancel', () => {
    pendingLeaveStall = null;
  });

  app.returnToMarket = (fromStall = currentStallId || 'goose', opts = {}) => {
    app.sounds.unlock();
    app.sounds.play('click');
    const id = fromStall || currentStallId || 'goose';
    const handler = app.stalls[id];
    if (!opts.force && leavePanel) {
      const warn = handler?.leaveWarning?.();
      if (warn) {
        pendingLeaveStall = id;
        if (leaveAvatar) leaveAvatar.className = 'leave-boss-avatar ' + (warn.portraitClass || '');
        if (leaveBossName) leaveBossName.textContent = (warn.bossName || '摊主') + '提醒';
        if (leaveDesc) leaveDesc.textContent = warn.message;
        handler?.warnBoss?.(warn.message);
        if (!leavePanel.open) leavePanel.showModal();
        leaveStay?.focus?.({ preventScroll: true });
        return;
      }
    }
    finalizeLeave(id);
  };
  app.syncMarketAudio = syncHud;

  enterBtn.onclick = () => {
    if (!active || transitioning || anyDialogOpen()) return;
    if (world.nearbyStall) enterStall(world.nearbyStall);
  };

  el('marketAudio').onclick = () => {
    app.toggleSound();
    syncHud();
    canvas.focus({ preventScroll: true });
  };

  el('marketHelp').onclick = () => {
    if (!active) return;
    app.sounds.unlock();
    app.sounds.play('click');
    clearInputs();
    marketPanel.showModal();
  };

  el('marketPanelClose').onclick = () => {
    app.sounds.unlock();
    app.sounds.play('click');
    marketPanel.close();
    canvas.focus({ preventScroll: true });
  };

  marketPanel.addEventListener('cancel', () => {
    canvas.focus({ preventScroll: true });
  });

  // Pointer: tap/click to walk (or enter stall) + drag for virtual joystick
  canvas.addEventListener('pointerdown', e => {
    if (!active || transitioning || anyDialogOpen() || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    app.sounds.unlock();
    canvas.focus({ preventScroll: true });
    pointer = { id: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, dragging: false };
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', e => {
    if (!pointer || pointer.id !== e.pointerId) return;
    const dx = e.clientX - pointer.startX;
    const dy = e.clientY - pointer.startY;
    const dist = Math.hypot(dx, dy);
    if (!pointer.dragging && dist >= JOY_DEAD) {
      pointer.dragging = true;
      walkedOnce = true;
      marketHint.classList.add('quiet');
      world.clearDestination();
      joyEl.style.left = pointer.startX + 'px';
      joyEl.style.top = pointer.startY + 'px';
      joyEl.hidden = false;
    }
    if (pointer.dragging) {
      const clamped = Math.min(dist, JOY_MAX);
      const scale = dist > 0 ? clamped / dist : 0;
      const kx = dx * scale, ky = dy * scale;
      pointer.dx = kx / JOY_MAX;
      pointer.dy = ky / JOY_MAX;
      joyKnob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
    }
  });

  function endPointer(e, cancelled = false) {
    if (!pointer || pointer.id !== e.pointerId) return;
    const wasDragging = pointer.dragging;
    const cx = e.clientX, cy = e.clientY;
    if (canvas.hasPointerCapture?.(pointer.id)) {
      try { canvas.releasePointerCapture(pointer.id); } catch {}
    }
    pointer = null;
    hideJoystick();
    if (cancelled || wasDragging || !active || transitioning) return;

    const hit = stage.pick(cx, cy);
    if (!hit) return;
    walkedOnce = true;
    marketHint.classList.add('quiet');
    if (hit.stall) {
      app.sounds.play('click');
      if (world.nearbyStall?.id === hit.stall.id) {
        enterStall(hit.stall, { silent: true });
      } else {
        world.walkToStall(hit.stall.id, true);
      }
    } else {
      world.setDestination(hit.x, hit.z);
    }
  }

  canvas.addEventListener('pointerup', e => endPointer(e, false));
  canvas.addEventListener('pointercancel', e => endPointer(e, true));
  canvas.addEventListener('lostpointercapture', e => endPointer(e, true));
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  window.addEventListener('keydown', e => {
    if (!active || transitioning || anyDialogOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (MOVE_KEYS.has(e.code)) {
      e.preventDefault();
      keys.add(e.code);
      if (!walkedOnce) { walkedOnce = true; marketHint.classList.add('quiet'); }
      return;
    }
    if ((e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') && e.target.tagName !== 'BUTTON') {
      if (world.nearbyStall) {
        e.preventDefault();
        enterStall(world.nearbyStall);
      }
    }
  });
  window.addEventListener('keyup', e => { keys.delete(e.code); });
  window.addEventListener('blur', clearInputs);
  window.addEventListener('resize', () => {
    if (!active) return;
    const w = marketEl.clientWidth || window.innerWidth;
    const h = marketEl.clientHeight || window.innerHeight;
    if (!w || !h) return;
    stage.resize(w, h);
    stage.draw();
    syncProjectedOverlays();
  });

  function readInput() {
    if (pointer?.dragging) return { x: pointer.dx, z: pointer.dy };
    const x = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    const z = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
    return { x, z };
  }

  function frame(now) {
    rafId = 0;
    if (!active) return;
    const dt = Math.min(0.08, Math.max(0, (now - last) / 1000));
    last = now;
    if (!anyDialogOpen() && !document.hidden) {
      const input = readInput();
      let rem = dt;
      while (rem > 0) {
        const stepDt = Math.min(1 / 60, rem);
        world.step(stepDt, input, stall => enterStall(stall));
        rem -= stepDt;
        if (!active) break;
      }
      if (active) {
        updateStallPrompt();
        stage.draw();
        syncProjectedOverlays();
      }
    }
    if (active) rafId = requestAnimationFrame(frame);
  }

  window.MarketLive = { world, get stage() { return stage; }, enterStall, showMarket };
  window.initPlayerMailbox?.(app, {
    clearInputs,
    focusMarket: () => { if (active) canvas.focus({ preventScroll: true }); }
  });

  // Boot decision: explicit #stall hash OR reload during active unfinished stall session -> resume stall; else open Market!
  const hashId = location.hash.replace(/^#/, '');
  let resumeId = app.stalls[hashId] ? hashId : null;
  if (!resumeId) {
    try {
      const savedScene = sessionStorage.getItem('xiaojishi.scene');
      if (savedScene && app.stalls[savedScene] && app.wallet.stalls[savedScene]) {
        resumeId = savedScene;
      }
    } catch {}
  }

  if (resumeId) {
    enterStall(resumeId, { instant: true, silent: true });
  } else {
    showMarket({ instant: true });
  }
})();
