// XiaoJiShi Market Hub controller & 4-stall scene router (乌龟赛跑 / 套大鹅 / 刮彩票 / 抓娃娃).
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
  const stallBar = el('stallBar');
  const joyEl = el('joystick');
  const joyKnob = joyEl.querySelector('.joy-knob');
  const marketPanel = el('marketPanel');
  const curtain = el('curtain');

  const app = window.XiaoJiShi;
  if (!app) return;

  // Initialize the 3 additional interactive stalls and register them on app.stalls
  window.initTurtleStall?.(app);
  window.initLotteryStall?.(app);
  window.initClawStall?.(app);

  function anyDialogOpen() {
    return Boolean(marketPanel.open || el('mailPanel')?.open || el('devPanel')?.open);
  }

  const world = new Market.MarketWorld();
  let stage;
  try {
    stage = new MarketStage(canvas, fxCanvas, world);
  } catch (error) {
    console.error(error);
    marketEl.hidden = true;
    app.openGoose();
    return;
  }

  let active = false;
  let currentStallId = null;
  let transitioning = false;
  let last = performance.now();
  let walkedOnce = false;
  let lastNearbyId = null;
  const keys = new Set();

  let pointer = null;
  const JOY_DEAD = 14, JOY_MAX = 46;

  const isCoarse = matchMedia('(pointer:coarse)').matches;
  marketHint.textContent = isCoarse
    ? '点击地面或拖动走动 · 走到任意摊位前进入'
    : 'WASD / 方向键 或 点击地面走动 · 走到摊位前按 E 进入';

  // Map each stall id to its floating 3D-tracked signboard pin & badge
  const pins = {};
  const navButtons = {};
  for (const s of Market.STALLS) {
    const pin = el('pin_' + s.id);
    const badge = el('badge_' + s.id);
    pins[s.id] = { pin, badge, stall: s };
    if (pin) {
      pin.onclick = () => {
        if (!active || transitioning || anyDialogOpen()) return;
        app.sounds.unlock();
        app.sounds.play('click');
        walkedOnce = true;
        marketHint.classList.add('quiet');
        if (world.nearbyStall?.id === s.id) enterStall(s);
        else world.walkToStall(s.id, true);
      };
    }
    const navBtn = document.createElement('button');
    navBtn.type = 'button';
    navBtn.className = 'stall-chip';
    navBtn.dataset.stall = s.id;
    navBtn.textContent = s.name;
    navBtn.onclick = () => {
      if (!active || transitioning || anyDialogOpen()) return;
      app.sounds.unlock();
      app.sounds.play('click');
      walkedOnce = true;
      marketHint.classList.add('quiet');
      if (world.nearbyStall?.id === s.id) enterStall(s);
      else world.walkToStall(s.id, false);
      canvas.focus({ preventScroll: true });
    };
    stallBar.appendChild(navBtn);
    navButtons[s.id] = navBtn;
  }

  function syncHud() {
    el('marketCoins').textContent = app.wallet.balance;
    const btn = el('marketAudio');
    const on = app.sounds.enabled;
    btn.querySelector('use').setAttribute('href', on ? '#sound-on' : '#sound-off');
    btn.setAttribute('aria-label', on ? '关闭音效' : '打开音效');
    btn.title = btn.getAttribute('aria-label');

    for (const s of Market.STALLS) {
      const text = app.stalls[s.id]?.badge?.();
      const { badge } = pins[s.id];
      if (badge) {
        if (text) { badge.textContent = text; badge.hidden = false; }
        else badge.hidden = true;
      }
      if (navButtons[s.id]) {
        navButtons[s.id].classList.toggle('has-save', Boolean(text));
      }
    }
  }

  function updateStallPrompt() {
    const stall = world.nearbyStall;
    for (const s of Market.STALLS) {
      navButtons[s.id]?.classList.toggle('here', stall?.id === s.id);
    }
    if (stall) {
      const badgeText = app.stalls[stall.id]?.badge?.();
      enterPrompt.hidden = false;
      enterLabel.textContent = badgeText
        ? '继续玩 ' + stall.name + '（' + badgeText.replace(/^继续游玩 · /, '') + '）'
        : '进入 ' + stall.name + ' 摊位';
      enterHint.textContent = isCoarse ? stall.priceText : stall.priceText + ' · 按 E / 空格进入';
      if (lastNearbyId !== stall.id) {
        speech.textContent = badgeText ? stall.resumeGreeting : stall.greeting;
        speech.hidden = false;
        lastNearbyId = stall.id;
      }
    } else {
      enterPrompt.hidden = true;
      speech.hidden = true;
      lastNearbyId = null;
    }
  }

  function syncProjectedOverlays() {
    const pxPerUnit = stage.w / (stage.halfW * 2);
    const nearbyId = world.nearbyStall?.id || null;

    // 1. Project all 4 stall signboards cleanly onto their 3D awning fronts
    for (const s of Market.STALLS) {
      const { pin } = pins[s.id];
      if (!pin) continue;
      const pt = stage.project(s.x, s.signY, s.signZ);
      const stallPxWidth = pxPerUnit * (s.id === 'goose' ? 5.9 : 5.5);
      const signW = Math.max(108, Math.min(stallPxWidth * 0.64, stage.w * (stage.portrait ? 0.48 : 0.25)));
      if (pt.visible && pt.x > -signW * 0.65 && pt.x < stage.w + signW * 0.65) {
        pin.style.width = signW + 'px';
        pin.style.left = pt.x + 'px';
        pin.style.top = pt.y + 'px';
        pin.classList.toggle('near', nearbyId === s.id);
        pin.hidden = false;
      } else {
        pin.hidden = true;
      }
    }

    // 2. Project crisp price text onto Grandpa's easel at the Goose stall (-4.4 + 4.38 = -0.02)
    const pricePt = stage.project(-0.02, 0.90, -3.44);
    if (pricePt.visible && pricePt.x > -48 && pricePt.x < stage.w + 48 && pricePt.y > 40 && pricePt.y < stage.h - 20) {
      pricePin.style.left = pricePt.x + 'px';
      pricePin.style.top = pricePt.y + 'px';
      pricePin.style.fontSize = Math.max(9, Math.min(pxPerUnit * 0.20, 17)) + 'px';
      pricePin.hidden = false;
    } else {
      pricePin.hidden = true;
    }

    // 3. Project greeting speech bubble cleanly above the active nearby stall
    if (!speech.hidden && world.nearbyStall) {
      const st = world.nearbyStall;
      const pt = stage.project(st.speechX, st.speechY, st.speechZ);
      if (pt.visible) {
        speech.style.left = Math.max(96, Math.min(stage.w - 96, pt.x)) + 'px';
        speech.style.top = Math.max(84, pt.y - 10) + 'px';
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

  function closeAllStalls() {
    for (const s of Object.values(app.stalls)) s.close?.();
    currentStallId = null;
  }

  function enterStall(stall, opts = {}) {
    const id = typeof stall === 'string' ? stall : stall?.id;
    const handler = app.stalls[id];
    if (!handler || transitioning) return;
    app.sounds.unlock();
    if (!opts.silent) app.sounds.play('click');
    clearInputs();
    world.clearDestination();
    transitionTo(() => {
      closeAllStalls();
      active = false;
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
      active = true;
      lastNearbyId = null;
      clearInputs();
      if (opts.fromStall) {
        world.placeNearStall(opts.fromStall);
      }
      stage.resize(marketEl.clientWidth || window.innerWidth, marketEl.clientHeight || window.innerHeight);
      syncHud();
      updateStallPrompt();
      stage.draw();
      syncProjectedOverlays();
      last = performance.now();
      canvas.focus({ preventScroll: true });
    };
    if (opts.instant) reveal();
    else transitionTo(reveal, false);
  }

  app.returnToMarket = (fromStall = currentStallId || 'goose') => {
    app.sounds.unlock();
    app.sounds.play('click');
    showMarket({ fromStall });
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
    const dt = Math.min(0.08, Math.max(0, (now - last) / 1000));
    last = now;
    if (active && !anyDialogOpen()) {
      let rem = dt;
      while (rem > 0) {
        const stepDt = Math.min(1 / 60, rem);
        world.step(stepDt, readInput(), stall => enterStall(stall));
        rem -= stepDt;
        if (!active) break;
      }
      if (active) {
        updateStallPrompt();
        stage.draw();
        syncProjectedOverlays();
      }
    }
    requestAnimationFrame(frame);
  }

  window.MarketLive = { world, stage, enterStall, showMarket };
  window.initMailAndDev?.(app, {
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
  requestAnimationFrame(frame);
})();
