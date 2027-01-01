// Tactile Scratch-Off Lottery stall ("刮刮乐") supporting 1 / 5 / 10 ticket packs,
// one-by-one scratching, or instant reveal-all.
(() => {
  'use strict';
  const el = id => document.getElementById(id);

  function initLotteryStall(app) {
    const rootEl = el('lottery');
    const qtyBar = el('lotteryQtyBar');
    const tierGrid = el('lotteryTiers');
    const ticketWrap = el('lotteryTicketWrap');
    const stackBar = el('lotteryStackBar');
    const stackProgress = el('stackProgress');
    const stackStats = el('stackStats');
    const stackPills = el('stackPills');
    const banner = ticketWrap.querySelector('.print-banner');
    const ticketLucky = el('ticketLucky');
    const ticketGrid = el('ticketGrid');
    const scratchCanvas = el('scratchCanvas');
    const scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true });
    const fxCanvas = el('lotteryFx');
    const fx = fxCanvas.getContext('2d');
    const coinCursor = el('scratchCoin');
    const scratchBtns = el('lotteryScratchBtns');
    const revealAllBtn = el('lotteryRevealAll');
    const revealStackBtn = el('lotteryRevealStack');
    const resultBar = el('lotteryResultBar');
    const resultText = el('lotteryResultText');
    const nextBtn = el('lotteryNext');
    const revealStackMoreBtn = el('lotteryRevealStackMore');
    const againBtn = el('lotteryAgain');
    const switchBtn = el('lotterySwitch');
    const settleBtn = el('lotterySettle');
    const panel = el('lotteryPanel');

    const booth = new LotteryGame.LotteryBooth();
    booth.load(app.wallet.stalls.lottery);
    const keeper = window.StallKeeper ? new window.StallKeeper.StallKeeper('lottery', {
      wrap: el('lotteryKeeper'), bubble: el('lotterySpeech'), sounds: app.sounds
    }) : null;

    let active = false;
    let selectedQty = booth.totalCount > 1 && LotteryGame.PACK_COUNTS.includes(booth.totalCount) ? booth.totalCount : 1;
    let rafId = 0;
    let fxW = 1, fxH = 1;
    let scratching = false;
    let scratchRect = null;
    let lastPt = null;
    let lastScratchSound = 0;
    let lastCheckTime = 0;
    const dirtyCells = new Set();
    let particles = [];
    let lastFrame = performance.now();

    const canScratchCurrent = () => Boolean(booth.ticket && !booth.allScratched);

    // Quantity selector chips (1 / 5 / 10 张)
    const qtyChips = LotteryGame.PACK_COUNTS.map(qty => {
      const btn = el('lotteryQty_' + qty);
      if (btn) {
        btn.onclick = () => {
          app.sounds.unlock();
          app.sounds.play('click');
          selectedQty = qty;
          syncHud();
        };
      }
      return { qty, btn };
    });

    function applyPrint(node, tier) {
      node.style.setProperty('--ticket-x', (tier.art % 4) * 100/3 + '%');
      node.style.setProperty('--ticket-y', tier.art < 4 ? '0%' : '100%');
      node.style.setProperty('--ticket-color', tier.tint);
      node.style.setProperty('--ticket-ink', tier.ink);
    }

    function printHeader(tier,full=false) {
      return '<i class="ticket-art"></i><span class="face-price">' + tier.price + '元</span>' +
        '<strong'+(full?' id="ticketTitle"':'')+'>' + tier.name + '</strong>' +
        '<span class="face-prize"'+(full?' id="ticketMax"':'')+'>最高奖 <span><b>' + tier.maxPrize + '</b> 元</span></span>';
    }

    const tierCards = LotteryGame.DESIGNS.map(tier => {
      if (tier.art % 4 === 0) {
        const shelf = document.createElement('div');
        shelf.className = 'ticket-shelf';
        tierGrid.appendChild(shelf);
      }
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'ticket-choice';
      card.id = 'lotteryBuy_' + tier.id;
      applyPrint(card,tier);
      card.innerHTML = '<span class="paper-face">' +
        printHeader(tier) +
        '<span class="mini-foil" aria-hidden="true" style="--cols:'+tier.cols+'">' +
        '<i></i>'.repeat(tier.cols*tier.rows) + '</span><i class="ticket-perf"></i></span>' +
        '<span class="rack-price"></span>';
      card.onclick = () => buyTicket(tier.id, selectedQty);
      tierGrid.lastElementChild.appendChild(card);
      return { tier, card, badge:card.querySelector('.rack-price') };
    });

    const signed = value => value > 0 ? '+' + value : String(value);

    function syncHud() {
      el('lotteryCoins').textContent = app.wallet.balance;
      const pending = booth.pending;
      el('lotterySpent').textContent = booth.spent;
      el('lotteryScore').textContent = pending;
      el('lotteryNet').textContent = signed(pending - booth.spent);
      settleBtn.disabled = !booth.canSettle;
      el('lotteryClaim').textContent = booth.inProgress
        ? (booth.totalCount > 1 ? '剩 ' + booth.unopenedCount + ' 张未开' : '刮完可结算')
        : (pending ? '领 ' + pending + ' 元' : '');

      for (const { qty, btn } of qtyChips) {
        btn?.setAttribute('aria-pressed', String(qty === selectedQty));
      }
      for (const { tier, card, badge } of tierCards) {
        const totalCost = tier.price * selectedQty;
        badge.textContent = selectedQty + '张 ' + totalCost + '元';
        card.setAttribute('aria-label', tier.name + '，单张最高奖' + tier.maxPrize + '元，购买' + badge.textContent);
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

      c.strokeStyle = 'rgba(255,252,235,0.45)';
      c.lineWidth = 3;
      for (let x = -h; x < w + h; x += 26) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x + h * 0.55, h); c.stroke();
      }
      if (booth.ticket) {
        const { cols, rows, cells } = booth.ticket;
        const cw = w / cols, ch = h / rows;
        for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
          const x=col*cw, y=row*ch;
          const shine=c.createLinearGradient(x,y,x+cw,y+ch);
          ['#b77a32','#ffe7a3','#fff8da','#e7ba68','#ffeab6'].forEach((v,i)=>shine.addColorStop(i/4,v));
          c.fillStyle=shine;
          c.beginPath();
          c.roundRect(x+4,y+4,cw-8,ch-8,Math.min(ch*.4,17));
          c.fill(); c.stroke();
          c.fillStyle='#935b236e';
          c.font='bold '+Math.min(22,ch*.43)+'px "Microsoft YaHei"';
          c.textAlign='center'; c.textBaseline='middle';
          c.fillText('刮',x+cw/2,y+ch/2);
        }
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

    function renderStackBar() {
      const n = booth.totalCount;
      stackBar.hidden = n <= 1;
      if (n <= 1) return;
      const s = booth.stackSummary;
      stackProgress.textContent = '第 ' + (booth.index + 1) + ' / ' + n + ' 张';
      stackStats.textContent = s.unopened > 0
        ? ('未开 ' + s.unopened + ' 张 · 本沓已中 ' + s.totalWin + ' 元')
        : ('全部已开 · 中奖 ' + s.winTickets + ' 张 · 共 ' + s.totalWin + ' 元');

      stackPills.innerHTML = '';
      for (const item of s.items) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.role = 'tab';
        pill.className = 'stack-pill'
          + (item.opened ? (item.win > 0 ? ' won' : ' opened') : '')
          + (item.index === booth.index ? ' current' : '');
        pill.setAttribute('aria-selected', String(item.index === booth.index));
        pill.textContent = item.opened
          ? (item.win > 0 ? ('#' + (item.index + 1) + ' +' + item.win) : ('#' + (item.index + 1) + ' 未中'))
          : ('#' + (item.index + 1));
        pill.onclick = () => {
          if (item.index === booth.index) return;
          app.sounds.unlock();
          app.sounds.play('click');
          scratching = false;
          scratchRect = null;
          dirtyCells.clear();
          coinCursor.hidden = true;
          booth.selectTicket(item.index);
          app.wallet.save('lottery', booth.snapshot());
          renderTicket();
        };
        stackPills.appendChild(pill);
      }
    }

    function renderTicket() {
      const t = booth.ticket;
      const hasTickets = Boolean(t);
      qtyBar.hidden = hasTickets;
      tierGrid.hidden = hasTickets;
      ticketWrap.parentNode.scrollTop=0;
      ticketWrap.hidden = !hasTickets;
      if (!t) {
        stackBar.hidden = true;
        coinCursor.hidden = true;
        return;
      }

      renderStackBar();

      const design = LotteryGame.LotteryBooth.getTier(t.tierId);
      applyPrint(ticketWrap, design);
      banner.innerHTML = printHeader(design,true);
      const mode = t.mode || 'lucky20';
      ticketWrap.dataset.mode=mode;
      ticketWrap.querySelector('.ticket-rule').textContent = LotteryGame.RULES[mode]
        .replace('{king}',t.king)
        .replace('{treasure}',t.treasure);
      ticketLucky.parentNode.hidden = mode!=='lucky20';
      if (mode==='lucky20') ticketLucky.innerHTML = '<span>中奖号码</span>' +
        t.luckyNumbers.map(n => '<b>' + String(n).padStart(2, '0') + '</b>').join('');
      ticketGrid.style.gridTemplateColumns = 'repeat(' + t.cols + ', 1fr)';
      ticketGrid.classList.toggle('dense', t.rows >= 4);
      ticketGrid.innerHTML = '';
      for (const cell of t.cells) {
        const d = document.createElement('div');
        d.className = 'lot-cell' + (cell.scratched ? ' revealed' : '') + (LotteryGame.isWinner(t,cell) ? ' win' : '');
        d.dataset.id = cell.id;
        if(cell.symbol) d.dataset.symbol=cell.symbol;
        const sym = cell.symbol ?? (cell.bonus === 'crown' ? '★皇冠' : cell.bonus === 'goose' ? '★金鹅' : String(cell.num).padStart(2, '0'));
        const label = document.createElement('span');
        label.className='lot-sym'+(cell.bonus ? ' bonus' : '');
        label.textContent=sym;
        d.appendChild(label);
        if(cell.caption!=='') {
          const amount = document.createElement('small');
          amount.className='lot-prize';
          amount.textContent=cell.caption ?? cell.prize+'元';
          d.appendChild(amount);
        }
        ticketGrid.appendChild(d);
      }

      if (booth.allScratched) {
        showTicketResult();
      } else {
        scratchCanvas.hidden = false;
        scratchBtns.hidden = false;
        resultBar.hidden = true;
        if (booth.totalCount > 1) {
          revealAllBtn.textContent = '刮开本张';
          revealStackBtn.hidden = false;
          revealStackBtn.textContent = '全部一次开完（剩 ' + booth.unopenedCount + ' 张）';
        } else {
          revealAllBtn.textContent = '一键刮开';
          revealStackBtn.hidden = true;
        }
        paintFoil();
      }
    }

    function buyTicket(tierId, count = 1) {
      app.sounds.unlock(); app.sounds.play('click');
      const tier = LotteryGame.LotteryBooth.getTier(tierId);
      if (!tier || booth.inProgress) return;
      if (!booth.buy(app.wallet, tierId, count)) {
        showDialog('poor', { tier, count });
        return;
      }
      selectedQty = count;
      syncHud();
      renderTicket();
      keeper?.react('buy', { name: tier.name, count }, { force: true });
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
      if (!canScratchCurrent()) return;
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
              if (LotteryGame.isWinner(t,revealed)) {
                for(const id of revealed.group || [i]) ticketGrid.children[id].classList.add('win');
                const nr = node.getBoundingClientRect();
                spawnFlakes(nr.left + nr.width / 2, nr.top + nr.height / 2, true);
                if (!keeper?.react('cellWin', { prize: revealed.prize })) app.sounds.play('win');
              }
            }
          }
        }
      }
      if (changed) saveProgress();
    }

    function saveProgress() {
      app.wallet.save('lottery', booth.snapshot());
      syncHud();
      renderStackBar();
      if (!booth.allScratched) return;
      scratching = false;
      coinCursor.hidden = true;
      showTicketResult();
      if (booth.revealedWin > 0) {
        const tr = ticketGrid.getBoundingClientRect();
        spawnFlakes(tr.left + tr.width / 2, tr.top + tr.height / 2, true);
        const big = booth.revealedWin >= (booth.ticket?.price || 20) * 2;
        keeper?.react(big ? 'jackpot' : 'win', { win: booth.revealedWin }, { force: true });
      } else {
        keeper?.react('miss', null, { force: true });
      }
    }

    function showTicketResult() {
      scratchCanvas.hidden = true;
      scratchBtns.hidden = true;
      resultBar.hidden = false;

      const t = booth.ticket;
      const prize = booth.revealedWin;
      const remaining = booth.unopenedCount;

      if (booth.totalCount > 1 && remaining > 0) {
        resultText.innerHTML = prize
          ? ('第 ' + (booth.index + 1) + '/' + booth.totalCount + ' 张刮回 <b>' + prize + ' 元</b>，还剩 ' + remaining + ' 张未开')
          : ('第 ' + (booth.index + 1) + '/' + booth.totalCount + ' 张未中奖，还剩 ' + remaining + ' 张未开');
        nextBtn.hidden = false;
        nextBtn.textContent = '下一张（剩 ' + remaining + ' 张）';
        revealStackMoreBtn.hidden = false;
        revealStackMoreBtn.textContent = '剩余 ' + remaining + ' 张一次全开';
        againBtn.hidden = true;
        switchBtn.hidden = true;
        return;
      }

      nextBtn.hidden = true;
      revealStackMoreBtn.hidden = true;
      againBtn.hidden = false;
      switchBtn.hidden = false;

      if (booth.totalCount > 1) {
        const s = booth.stackSummary;
        resultText.innerHTML = s.totalWin > 0
          ? (s.totalTickets + ' 张全开完毕！中奖 ' + s.winTickets + ' 张，本沓刮回 <b>' + s.totalWin + ' 元</b>（点「结算」领取）')
          : (s.totalTickets + ' 张全开完毕，本沓未中奖' + (booth.pending ? '，之前的奖金仍可结算' : '，祝下一沓好运！'));
        againBtn.textContent = (t.price * s.totalTickets) + ' 元再来 ' + s.totalTickets + ' 张';
      } else {
        resultText.innerHTML = prize
          ? '本张刮回 <b>' + prize + ' 元</b>，点击「结算」领取'
          : '本张未中奖' + (booth.pending ? '，之前的奖金仍可结算' : '，祝下一张好运！');
        againBtn.textContent = t.price + ' 元再来一张';
      }
    }

    function revealWholeStack() {
      if (!booth.inProgress) return;
      app.sounds.unlock();
      const summary = booth.revealBatch();
      if (!summary) return;
      scratching = false;
      scratchRect = null;
      dirtyCells.clear();
      coinCursor.hidden = true;
      app.wallet.save('lottery', booth.snapshot());
      syncHud();
      renderTicket();
      if (summary.totalWin > 0) {
        const tr = ticketGrid.getBoundingClientRect();
        spawnFlakes(tr.left + tr.width / 2, tr.top + tr.height / 2, true);
        const batchCost = (booth.ticket?.price || 20) * summary.totalTickets;
        keeper?.react(summary.totalWin >= batchCost * 1.5 ? 'jackpot' : 'win', { win: summary.totalWin }, { force: true });
      } else {
        keeper?.react('miss', null, { force: true });
      }
    }

    function markTouchedCells(x, y, radius) {
      const t = booth.ticket;
      if (!t || !scratchCanvas.width || !scratchCanvas.height) return;
      const cw = scratchCanvas.width / t.cols, ch = scratchCanvas.height / t.rows;
      const xPrev = lastPt?.x ?? x, yPrev = lastPt?.y ?? y;
      const c0 = Math.max(0, Math.floor((Math.min(x, xPrev) - radius) / cw));
      const c1 = Math.min(t.cols - 1, Math.floor((Math.max(x, xPrev) + radius) / cw));
      const r0 = Math.max(0, Math.floor((Math.min(y, yPrev) - radius) / ch));
      const r1 = Math.min(t.rows - 1, Math.floor((Math.max(y, yPrev) + radius) / ch));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) dirtyCells.add(r * t.cols + c);
      }
    }

    function scratchAt(clientX, clientY) {
      if (!canScratchCurrent()) return;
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
      markTouchedCells(x, y, radius);
      lastPt = { x, y };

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
      if (!active || !canScratchCurrent() || e.button !== 0 || !e.isPrimary) return;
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
      }
    };
    scratchCanvas.addEventListener('pointerup', endScratch);
    scratchCanvas.addEventListener('pointercancel', endScratch);
    scratchCanvas.addEventListener('lostpointercapture', endScratch);

    revealAllBtn.onclick = () => {
      if (!canScratchCurrent()) return;
      app.sounds.unlock(); app.sounds.play('click');
      booth.revealAll();
      for (const cell of booth.ticket.cells) {
        const node = ticketGrid.children[cell.id];
        if (node) {
          node.classList.add('revealed');
          if (LotteryGame.isWinner(booth.ticket,cell)) node.classList.add('win');
        }
      }
      saveProgress();
    };

    revealStackBtn.onclick = revealWholeStack;
    revealStackMoreBtn.onclick = revealWholeStack;

    nextBtn.onclick = () => {
      if (!booth.inProgress) return;
      app.sounds.unlock(); app.sounds.play('click');
      if (booth.nextUnopened() >= 0) {
        app.wallet.save('lottery', booth.snapshot());
        renderTicket();
      }
    };

    againBtn.onclick = () => {
      if (!booth.inProgress && booth.ticket) {
        buyTicket(booth.ticket.tierId, booth.totalCount || 1);
      }
    };
    switchBtn.onclick = () => {
      app.sounds.unlock(); app.sounds.play('click');
      if (!booth.switchTier(app.wallet)) return;
      syncHud();
      renderTicket();
    };

    settleBtn.onclick = () => {
      if (!active || panel.open) return;
      const receipt = booth.settle(app.wallet);
      if (!receipt) return;
      app.sounds.unlock();
      renderTicket();
      syncHud();
      if (receipt.payout > 0) keeper?.react('settle', { payout: receipt.payout }, { force: true });
      else app.sounds.play('click');
      showDialog('receipt', receipt);
    };

    function showDialog(kind, data) {
      const receipt = kind === 'receipt';
      const desc = el('lotteryDesc');
      el('lotteryHeading').textContent = receipt ? '结算完成' : kind === 'poor' ? '余额不足' : '刮刮乐玩法';
      if (receipt) {
        desc.innerHTML = '<div class="result">到账 <b>' + data.payout + '</b> 元</div>' +
          '<p>本次花费 ' + data.spent + ' 元　净收支 ' + signed(data.net) + ' 元</p>' +
          '<p>钱包余额 <em>' + app.wallet.balance + ' 元</em></p>';
      } else if (kind === 'poor') {
        const tier = data.tier || data;
        const count = data.count || 1;
        const need = tier.price * count;
        desc.innerHTML = '<p>余额 ' + app.wallet.balance + ' 元，购买 ' + count + ' 张「' + tier.name + '」需要 <em>' + need + ' 元</em>。</p>' +
          (booth.pending ? '<p>还有 <em>' + booth.pending + ' 元</em> 奖金待领，点「结算」即可转入钱包。</p>' : '');
      } else {
        desc.innerHTML = '<div class="instructions">' +
          '<p>提供 <em>20 / 50 / 100 / 200 元</em> 四档刮刮乐，支持一次买 <em>1 张、5 张、10 张</em>！</p>' +
          '<p>批量购买后可以<em>一张一张慢慢刮</em>（手刮或点「刮开本张」→「下一张」），也可以点<em>「全部一次开完」</em>瞬间开出整沓刮刮乐。</p>' +
          '<p>每款票玩法不同，请看票面的规则。连星、宝石和龙珠要刮齐组合才计奖。全部刮完后点<em>「结算」</em>即可将累计奖金转入钱包。</p></div>';
      }
      el('lotteryPanelClose').textContent = receipt ? '继续选票' : '知道了';
      el('lotteryPanelMarket').hidden = !receipt;
      panel.showModal();
    }

    el('lotteryPanelClose').onclick = () => { app.sounds.play('click'); panel.close(); };
    el('lotteryPanelMarket').onclick = () => { panel.close(); app.returnToMarket('lottery'); };
    el('lotteryToMarket').onclick = () => app.returnToMarket('lottery');
    el('lotteryAudio').onclick = () => { app.toggleSound(); syncHud(); };
    el('lotteryHelp').onclick = () => { app.sounds.unlock(); app.sounds.play('click'); showDialog('help'); };

    function resizeFx(repaint = true) {
      fxW = rootEl.clientWidth || window.innerWidth;
      fxH = rootEl.clientHeight || window.innerHeight;
      const dpr = Toy.fxRatio(fxW, fxH);
      fxCanvas.width = fxW * dpr; fxCanvas.height = fxH * dpr;
      fx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scratchRect = null;
      if (repaint && canScratchCurrent()) paintFoil();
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
        if (booth.totalCount > 1 && LotteryGame.PACK_COUNTS.includes(booth.totalCount)) {
          selectedQty = booth.totalCount;
        }
        syncHud();
        renderTicket();
        resizeFx(false);
        keeper?.react('enter', null, { force: true, skipVoice: !app.sounds.enabled });
      },
      close() {
        keeper?.hush();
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
      leaveWarning() {
        if (!booth.inProgress && booth.pending <= 0) return null;
        const unopened = booth.unopenedCount;
        const pending = booth.pending;
        let message;
        if (booth.inProgress && pending > 0) {
          message = '哎等等！你还有 ' + unopened + ' 张刮刮乐没刮完，而且还有 ' + pending + ' 元奖金没点结算呢！现在走了这些都不给你保留啦，确定要离开吗？';
        } else if (booth.inProgress) {
          message = '哎等等！你还有 ' + unopened + ' 张刮刮乐没刮完呢！现在走了这些彩票直接作废不保留啦，确定要离开吗？';
        } else {
          message = '哎等等！你刚刮中的 ' + pending + ' 元奖金还没点「结算」领走呢！现在走了奖金就不给你保留啦，确定要离开吗？';
        }
        return {
          bossName: '刮刮乐小姐姐',
          portraitClass: 'leave-boss-lottery',
          message
        };
      },
      warnBoss() {
        keeper?.react('leave', null, { force: true });
      },
      resetSession() {
        scratching = false;
        scratchRect = null;
        dirtyCells.clear();
        coinCursor.hidden = true;
        app.wallet.save('lottery', null);
        selectedQty=1;
        booth.load(null);
        renderTicket();
        syncHud();
      },
      syncAudio() { syncHud(); if (!app.sounds.enabled) keeper?.hush(); },
      syncHud() {
        const current = booth.ticket;
        booth.load(app.wallet.stalls.lottery);
        if (active && current !== booth.ticket) {
          dirtyCells.clear();
          endScratch();
          renderTicket();
        }
        syncHud();
      },
      badge() { return null; }
    });
  }

  window.initLotteryStall = initLotteryStall;
})();
