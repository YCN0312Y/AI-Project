// Tactile Scratch-Off Lottery stall ("刮彩票") with metallic foil canvas & flake particles.
(() => {
  'use strict';
  const el = id => document.getElementById(id);

  function initLotteryStall(app) {
    const rootEl = el('lottery');
    const tierGrid = el('lotteryTiers');
    const ticketWrap = el('lotteryTicketWrap');
    const ticketTitle = el('ticketTitle');
    const ticketLucky = el('ticketLucky');
    const ticketGrid = el('ticketGrid');
    const scratchCanvas = el('scratchCanvas');
    const scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true });
    const fxCanvas = el('lotteryFx');
    const fx = fxCanvas.getContext('2d');
    const coinCursor = el('scratchCoin');
    const revealAllBtn = el('lotteryRevealAll');
    const resultBar = el('lotteryResultBar');
    const resultText = el('lotteryResultText');
    const againBtn = el('lotteryAgain');
    const switchBtn = el('lotterySwitch');
    const panel = el('lotteryPanel');

    const booth = new LotteryGame.LotteryBooth();
    booth.load(app.wallet.stalls.lottery);

    let active = false;
    let rafId = 0;
    let fxW = 1, fxH = 1;
    let lastTierId = booth.ticket?.tierId || 'lucky20';
    let sessionWin = 0;
    let scratching = false;
    let scratchRect = null;
    let lastPt = null;
    let lastScratchSound = 0;
    let lastCheckTime = 0;
    const dirtyCells = new Set();
    let particles = [];
    let lastFrame = performance.now();

    // Build 4 ticket tier selection cards (20 / 50 / 100 / 200 元)
    const tierCards = LotteryGame.TIERS.map(tier => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'ticket-choice';
      card.id = 'lotteryBuy_' + tier.id;
      card.innerHTML =
        '<div class="tc-badge">' + tier.price + ' 元</div>' +
        '<strong>' + tier.name + '</strong>' +
        '<span>' + (tier.cols * tier.rows) + ' 格刮奖区</span>' +
        '<small>最高奖 ' + tier.maxPrize + ' 元</small>';
      card.onclick = () => buyTicket(tier.id);
      tierGrid.appendChild(card);
      return { tier, card };
    });

    function syncHud() {
      el('lotteryCoins').textContent = app.wallet.balance;
      el('lotteryScore').textContent = sessionWin;
      for (const { tier, card } of tierCards) {
        card.classList.toggle('cant-afford', app.wallet.balance < tier.price);
      }
      const btn = el('lotteryAudio');
      const on = app.sounds.enabled;
      btn.querySelector('use').setAttribute('href', on ? '#sound-on' : '#sound-off');
      btn.setAttribute('aria-label', on ? '关闭音效' : '打开音效');
    }

    function paintFoil() {
      const rect = ticketGrid.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      scratchCanvas.width = w;
      scratchCanvas.height = h;
      const c = scratchCtx;
      c.globalCompositeOperation = 'source-over';
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#e8e2ce');
      g.addColorStop(0.28, '#d4c9aa');
      g.addColorStop(0.55, '#f2ebd6');
      g.addColorStop(0.82, '#c8bc9a');
      g.addColorStop(1, '#e0d6bc');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);

      // Embossed festive diagonal shimmer & cloud dots on scratch foil
      c.strokeStyle = 'rgba(255,252,235,0.45)';
      c.lineWidth = 3;
      for (let x = -h; x < w + h; x += 26) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x + h * 0.55, h); c.stroke();
      }
      c.fillStyle = 'rgba(136, 98, 46, 0.34)';
      c.font = '900 ' + Math.max(14, Math.round(w * 0.055)) + 'px "Microsoft YaHei",sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('✦ 轻 刮 此 处 赢 好 运 ✦', w / 2, h / 2);

      // Clear any cells that were already scratched (when restoring from saved state)
      if (booth.ticket) {
        const { cols, rows, cells } = booth.ticket;
        const cw = w / cols, ch = h / rows;
        c.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < cells.length; i++) {
          if (cells[i].scratched) {
            const col = i % cols, row = Math.floor(i / cols);
            c.fillRect(col * cw, row * ch, cw + 1, ch + 1);
          }
        }
        c.globalCompositeOperation = 'source-over';
      }
    }

    function renderTicket() {
      const t = booth.ticket;
      tierGrid.hidden = Boolean(t);
      ticketWrap.hidden = !t;
      if (!t) {
        coinCursor.hidden = true;
        return;
      }
      ticketTitle.textContent = t.name + ' · ' + t.price + '元票';
      ticketLucky.innerHTML = '<span>中奖号码</span>' +
        t.luckyNumbers.map(n => '<b>' + String(n).padStart(2, '0') + '</b>').join('');
      ticketGrid.style.gridTemplateColumns = 'repeat(' + t.cols + ', 1fr)';
      ticketGrid.classList.toggle('dense', t.rows >= 4);
      ticketGrid.innerHTML = '';
      for (const cell of t.cells) {
        const d = document.createElement('div');
        d.className = 'lot-cell' + (cell.scratched ? ' revealed' : '') + (cell.scratched && cell.match ? ' win' : '');
        d.dataset.id = cell.id;
        const sym = cell.bonus === 'crown' ? '★皇冠' : cell.bonus === 'goose' ? '★金鹅' : String(cell.num).padStart(2, '0');
        d.innerHTML =
          '<span class="lot-sym' + (cell.bonus ? ' bonus' : '') + '">' + sym + '</span>' +
          '<small class="lot-prize">' + cell.prize + '元</small>';
        ticketGrid.appendChild(d);
      }
      const done = Boolean(t.settled);
      revealAllBtn.hidden = done;
      resultBar.hidden = !done;
      requestAnimationFrame(() => {
        if (booth.ticket === t) paintFoil();
      });
    }

    function buyTicket(tierId) {
      app.sounds.unlock(); app.sounds.play('click');
      const tier = LotteryGame.LotteryBooth.getTier(tierId);
      if (!tier) return;
      const ticket = booth.generateTicket(tierId);
      if (!app.wallet.buy('lottery', tier.price, ticket)) {
        showDialog('poor', tier);
        return;
      }
      lastTierId = tierId;
      booth.load(ticket);
      syncHud();
      renderTicket();
    }

    function spawnFlakes(x, y, winBurst = false) {
      const count = winBurst ? 24 : 3;
      const cols = winBurst ? ['#ffe862', '#ff642c', '#20d9cf', '#ff85b3'] : ['#dfd6be', '#f7f1dd', '#c7b892'];
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = winBurst ? 95 + Math.random() * 210 : 28 + Math.random() * 65;
        particles.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - (winBurst ? 90 : 20),
          size: winBurst ? 5 + Math.random() * 5 : 3 + Math.random() * 3,
          color: cols[i % cols.length],
          age: 0,
          life: winBurst ? 0.95 : 0.42
        });
      }
      if (active && !rafId) {
        lastFrame = performance.now();
        rafId = requestAnimationFrame(frame);
      }
    }

    function checkCellProgress(onlySet = null) {
      const t = booth.ticket;
      if (!t || t.settled) return;
      const w = scratchCanvas.width, h = scratchCanvas.height;
      if (!w || !h) return;
      const { cols, rows, cells } = t;
      const cw = w / cols, ch = h / rows;
      let changed = false;

      const indices = onlySet ? [...onlySet] : cells.map((_, idx) => idx);
      for (const i of indices) {
        if (i < 0 || i >= cells.length || cells[i].scratched) continue;
        const col = i % cols, row = Math.floor(i / cols);
        const x0 = Math.floor(col * cw), y0 = Math.floor(row * ch);
        const sw = Math.max(1, Math.floor(cw)), sh = Math.max(1, Math.floor(ch));
        const img = scratchCtx.getImageData(x0, y0, sw, sh).data;
        let cleared = 0, total = 0;
        for (let p = 3; p < img.length; p += 32) {
          total++;
          if (img[p] < 90) cleared++;
        }
        if (total > 0 && cleared / total >= 0.42) {
          const revealed = booth.scratchCell(i);
          if (revealed) {
            changed = true;
            scratchCtx.globalCompositeOperation = 'destination-out';
            scratchCtx.fillRect(x0, y0, sw + 1, sh + 1);
            scratchCtx.globalCompositeOperation = 'source-over';
            const node = ticketGrid.children[i];
            if (node) {
              node.classList.add('revealed');
              if (revealed.match) {
                node.classList.add('win');
                app.sounds.play('win');
                const nr = node.getBoundingClientRect();
                spawnFlakes(nr.left + nr.width / 2, nr.top + nr.height / 2, true);
              }
            }
          }
        }
      }
      if (changed) {
        app.wallet.save('lottery', booth.snapshot());
        if (booth.allScratched) finalizeTicket();
      }
    }

    function finalizeTicket() {
      const res = booth.settle();
      if (!res) return;
      if (res.totalWin > 0) {
        app.wallet.award('lottery', res.totalWin, null);
        sessionWin += res.totalWin;
        app.sounds.play('done');
        const tr = ticketGrid.getBoundingClientRect();
        spawnFlakes(tr.left + tr.width / 2, tr.top + tr.height / 2, true);
      } else {
        app.wallet.save('lottery', null);
        app.sounds.play('miss');
      }
      scratchCtx.clearRect(0, 0, scratchCanvas.width, scratchCanvas.height);
      revealAllBtn.hidden = true;
      resultBar.hidden = false;
      resultText.innerHTML = res.totalWin > 0
        ? '恭喜中奖 <b>+' + res.totalWin + ' 元</b>！（净收支 ' + (res.net >= 0 ? '+' : '') + res.net + ' 元）'
        : '差一点就中啦，祝下一张好运！';
      againBtn.textContent = res.price + ' 元再来一张';
      syncHud();
    }

    function markTouchedCells(x, y, radius) {
      const t = booth.ticket;
      if (!t || !scratchCanvas.width || !scratchCanvas.height) return;
      const cw = scratchCanvas.width / t.cols, ch = scratchCanvas.height / t.rows;
      const c0 = Math.max(0, Math.floor((x - radius) / cw));
      const c1 = Math.min(t.cols - 1, Math.floor((x + radius) / cw));
      const r0 = Math.max(0, Math.floor((y - radius) / ch));
      const r1 = Math.min(t.rows - 1, Math.floor((y + radius) / ch));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) dirtyCells.add(r * t.cols + c);
      }
    }

    function scratchAt(clientX, clientY) {
      if (!booth.ticket || booth.ticket.settled) return;
      const rect = scratchRect || (scratchRect = scratchCanvas.getBoundingClientRect());
      if (!rect.width || !rect.height) return;
      const x = (clientX - rect.left) * (scratchCanvas.width / rect.width);
      const y = (clientY - rect.top) * (scratchCanvas.height / rect.height);
      const radius = Math.max(18, Math.min(scratchCanvas.width, scratchCanvas.height) * 0.085);

      scratchCtx.globalCompositeOperation = 'destination-out';
      scratchCtx.lineCap = 'round';
      scratchCtx.lineJoin = 'round';
      scratchCtx.lineWidth = radius * 2;
      scratchCtx.beginPath();
      if (lastPt) {
        scratchCtx.moveTo(lastPt.x, lastPt.y);
        scratchCtx.lineTo(x, y);
        scratchCtx.stroke();
      } else {
        scratchCtx.arc(x, y, radius, 0, Math.PI * 2);
        scratchCtx.fill();
      }
      scratchCtx.globalCompositeOperation = 'source-over';
      lastPt = { x, y };
      markTouchedCells(x, y, radius);

      coinCursor.style.transform = `translate3d(${clientX}px,${clientY}px,0) translate(-50%,-50%) rotate(-15deg)`;
      coinCursor.hidden = false;
      spawnFlakes(clientX, clientY, false);

      const now = performance.now();
      if (now - lastScratchSound > 75) {
        app.sounds.play('scratch');
        lastScratchSound = now;
      }
    }

    scratchCanvas.addEventListener('pointerdown', e => {
      if (!active || !booth.ticket || booth.ticket.settled || e.button !== 0 || !e.isPrimary) return;
      e.preventDefault();
      app.sounds.unlock();
      scratching = true;
      scratchRect = scratchCanvas.getBoundingClientRect();
      lastPt = null;
      dirtyCells.clear();
      scratchCanvas.setPointerCapture(e.pointerId);
      scratchAt(e.clientX, e.clientY);
      lastCheckTime = performance.now();
      checkCellProgress(dirtyCells);
      dirtyCells.clear();
    });
    scratchCanvas.addEventListener('pointermove', e => {
      if (!active || !scratching) return;
      scratchAt(e.clientX, e.clientY);
      const now = performance.now();
      if (now - lastCheckTime >= 90 && dirtyCells.size) {
        lastCheckTime = now;
        checkCellProgress(dirtyCells);
        dirtyCells.clear();
      }
    });
    const endScratch = () => {
      if (!scratching) return;
      scratching = false;
      scratchRect = null;
      lastPt = null;
      coinCursor.hidden = true;
      if (dirtyCells.size) {
        checkCellProgress(dirtyCells);
        dirtyCells.clear();
      } else {
        checkCellProgress();
      }
    };
    scratchCanvas.addEventListener('pointerup', endScratch);
    scratchCanvas.addEventListener('pointercancel', endScratch);
    scratchCanvas.addEventListener('lostpointercapture', endScratch);

    revealAllBtn.onclick = () => {
      if (!booth.ticket || booth.ticket.settled) return;
      app.sounds.unlock(); app.sounds.play('click');
      const newly = booth.revealAll();
      for (const cell of newly) {
        const node = ticketGrid.children[cell.id];
        if (node) {
          node.classList.add('revealed');
          if (cell.match) node.classList.add('win');
        }
      }
      finalizeTicket();
    };

    againBtn.onclick = () => {
      booth.load(null);
      buyTicket(lastTierId);
    };
    switchBtn.onclick = () => {
      app.sounds.unlock(); app.sounds.play('click');
      booth.load(null);
      renderTicket();
    };

    function showDialog(kind, tier) {
      el('lotteryHeading').textContent = kind === 'poor' ? '余额不足' : '刮彩票玩法';
      el('lotteryDesc').innerHTML = kind === 'poor'
        ? '<p>你还有 <em>' + app.wallet.balance + ' 元</em>，购买「' + tier.name + '」需要 <em>' + tier.price + ' 元</em>。</p>'
        : '<div class="instructions">' +
          '<p>提供 <em>20 元</em>、<em>50 元</em>、<em>100 元</em>、<em>200 元</em> 四档刮刮乐，最高可中 10 倍头奖 <em>2000 元</em>！</p>' +
          '<p>买票后用鼠标或手指在银金涂层上涂抹刮开，也可以点「一键刮开」。</p>' +
          '<p>刮出与上方 <em>中奖号码</em> 相同的数字，或刮出 <em>★金鹅</em> / <em>★皇冠</em> 幸运标识，即可赢得该格下方全部奖金，即时到账！</p></div>';
      el('lotteryPanelClose').onclick = () => { app.sounds.play('click'); panel.close(); };
      panel.showModal();
    }

    el('lotteryToMarket').onclick = () => app.returnToMarket('lottery');
    el('lotteryAudio').onclick = () => { app.toggleSound(); syncHud(); };
    el('lotteryHelp').onclick = () => { app.sounds.unlock(); app.sounds.play('click'); showDialog('help'); };

    function resizeFx() {
      fxW = rootEl.clientWidth || window.innerWidth;
      fxH = rootEl.clientHeight || window.innerHeight;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      fxCanvas.width = fxW * dpr; fxCanvas.height = fxH * dpr;
      fx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scratchRect = null;
      if (booth.ticket && !booth.ticket.settled) paintFoil();
    }

    window.addEventListener('resize', () => { if (active) resizeFx(); });

    function frame(now) {
      rafId = 0;
      if (!active) return;
      const dt = Math.min(0.08, Math.max(0, (now - lastFrame) / 1000));
      lastFrame = now;
      fx.clearRect(0, 0, fxW, fxH);
      for (const p of particles) {
        p.age += dt;
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const k = 1 - p.age / p.life;
        fx.save();
        fx.globalAlpha = Math.max(0, k);
        fx.fillStyle = p.color;
        fx.translate(p.x, p.y);
        fx.rotate(p.age * 8);
        fx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.72);
        fx.restore();
      }
      particles = particles.filter(p => p.age < p.life);
      if (particles.length && active) {
        rafId = requestAnimationFrame(frame);
      }
    }

    app.registerStall('lottery', {
      open() {
        rootEl.hidden = false;
        active = true;
        if (panel.open) panel.close();
        booth.load(app.wallet.stalls.lottery);
        syncHud();
        renderTicket();
        resizeFx();
      },
      close() {
        scratching = false;
        scratchRect = null;
        dirtyCells.clear();
        coinCursor.hidden = true;
        particles = [];
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        fx.clearRect(0, 0, fxW, fxH);
        if (panel.open) panel.close();
        active = false;
        rootEl.hidden = true;
      },
      syncAudio: syncHud,
      badge() {
        const s = app.wallet.stalls.lottery;
        return s && !s.settled ? '未刮完彩票' : null;
      }
    });
  }

  window.initLotteryStall = initLotteryStall;
})();
