// The sealed box(es), collection and wallet are written together at each transition.
// Packaging is cosmetic. Every sealed draw costs 10元 (supports 1 / 5 / 10 draws).
// 16 handmade plush dolls: 5 small (1元, 稀有值 90%), 5 medium (5元, 稀有值 40%),
// plus 6 signature Jiangnan dolls (10 / 20 / 30 / 50 / 100 / 200元, 稀有值 15% ~ 0.5%).
(function(root) {
  'use strict';
  const price = 10;
  const BATCH_COUNTS = Object.freeze([1, 5, 10]);

  // Slot IDs 0..5 are kept stable for backward-compatible saves; new small/medium dolls occupy 6..15.
  const RAW_TOYS = [
    // [id, name, category, tierLabel, value, chance(稀有值=中奖概率%), drawWeight, art, note]
    [0,  '歪嘴大鹅', 'special', '特色款',  10,  15,   15,  'crooked-goose', '本鹅今天心情好，勉强让你抱一下。'],
    [1,  '发呆青蛙', 'special', '特色款',  20,  10,   10,  'dazed-frog',    '刚刚想到哪儿了？呱。'],
    [2,  '打工小猪', 'special', '特色款',  30,  5,    5,   'office-pig',    '公文包里，装着一份下班计划。'],
    [3,  '咸鱼猫',   'special', '特色款',  50,  3,    3,   'sleepy-cat',    '有鱼当枕头，今天就睡个好觉。'],
    [4,  '招财胖虎', 'rare',    '稀有款',  100, 1,    1,   'lucky-tiger',   '元宝抱紧了，福气也一起带回家。'],
    [5,  '玉兰小羊', 'hidden',  '隐藏款',  200, 0.5,  0.5, 'magnolia-lamb', '玉兰簪在角边，云肩绣着江南的春天。'],
    [6,  '小鸡仔',   'small',   '小娃娃',  1,   90,   18,  'mini-chick',    '圆滚滚的鹅黄小鸡，攥在手里软乎乎的。'],
    [7,  '小蘑菇',   'small',   '小娃娃',  1,   90,   18,  'mini-mushroom', '顶着红白波点小伞，笑眯眯蹲在桌角。'],
    [8,  '小饭团',   'small',   '小娃娃',  1,   90,   18,  'mini-onigiri',  '毛绒绒的小白饭团，系着墨绿小海苔。'],
    [9,  '小萝卜',   'small',   '小娃娃',  1,   90,   18,  'mini-radish',   '头顶两片嫩绿叶芽，脸蛋水灵灵的粉。'],
    [10, '小蜜蜂',   'small',   '小娃娃',  1,   90,   18,  'mini-bee',      '胖嘟嘟的条纹小蜜蜂，小翅膀一抖一抖。'],
    [11, '团子兔',   'medium',  '中等娃娃', 5,  40,   8,   'med-bunny',     '垂耳糯白小兔，紧紧抱着一根小胡萝卜。'],
    [12, '呆萌柴',   'medium',  '中等娃娃', 5,  40,   8,   'med-shiba',     '系着红领巾的小柴犬，乖乖坐好等你撸。'],
    [13, '糯米熊',   'medium',  '中等娃娃', 5,  40,   8,   'med-bear',      '奶茶色软绵小熊，天蓝小领结超温柔。'],
    [14, '波波鸭',   'medium',  '中等娃娃', 5,  40,   8,   'med-duck',      '头顶小荷叶帽的鹅黄鸭，摇摇摆摆出门玩。'],
    [15, '软糖狐',   'medium',  '中等娃娃', 5,  40,   8,   'med-fox',       '拖着蓬松大尾巴的蜜桃小狐，灵动又软萌。']
  ];

  const toys = Object.freeze(RAW_TOYS.map(([id, name, category, rarity, value, chance, weight, art, note]) => Object.freeze({
    id, name, category, rarity, value, chance, rarityValue: chance, weight, art, note
  })));

  // Draw order: common small -> medium -> signature special -> rare -> hidden
  const DRAW_ORDER = Object.freeze([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5].map(id => toys[id]));
  const TOTAL_WEIGHT = DRAW_ORDER.reduce((sum, t) => sum + t.weight, 0);

  const RECYCLE_GROUPS = Object.freeze([
    Object.freeze({ id: 'small',   label: '小娃娃',   sub: '1元',      categories: ['small'] }),
    Object.freeze({ id: 'medium',  label: '中等娃娃', sub: '5元',      categories: ['medium'] }),
    Object.freeze({ id: 'special', label: '特色款',   sub: '10~50元',  categories: ['special'] }),
    Object.freeze({ id: 'top',     label: '稀有/隐藏', sub: '100~200元', categories: ['rare', 'hidden'] })
  ]);

  const CATALOG_SECTIONS = Object.freeze([
    Object.freeze({ id: 'small',  title: '小娃娃（5款）',    meta: '价值 1 元 · 稀有值 90%',          ids: [6, 7, 8, 9, 10] }),
    Object.freeze({ id: 'medium', title: '中等娃娃（5款）',  meta: '价值 5 元 · 稀有值 40%',          ids: [11, 12, 13, 14, 15] }),
    Object.freeze({ id: 'hero',   title: '江南珍藏款（6款）', meta: '价值 10~200 元 · 稀有值 15%~0.5%', ids: [0, 1, 2, 3, 4, 5] })
  ]);

  const designs = ['暖阳小铺', '糖果派对', '复古乐园', '春日花园'];
  const slots = 12;

  function normalizeState(raw) {
    const counts = toys.map((_, i) => {
      const n = raw?.counts?.[i];
      return Number.isInteger(n) && n > 0 ? n : 0;
    });
    const seen = toys.map((_, i) => Boolean(raw?.seen?.[i]) || counts[i] > 0);
    let sealed = null;
    if (raw?.sealed && Number.isInteger(raw.sealed.slot) && raw.sealed.slot >= 0 && raw.sealed.slot < slots) {
      if (Array.isArray(raw.sealed.ids) && raw.sealed.ids.length > 0 && raw.sealed.ids.every(id => Number.isInteger(id) && toys[id])) {
        const ids = raw.sealed.ids.slice();
        sealed = ids.length === 1 ? { slot: raw.sealed.slot, id: ids[0], ids } : { slot: raw.sealed.slot, id: ids[0], ids };
      } else if (Number.isInteger(raw.sealed.id) && toys[raw.sealed.id]) {
        sealed = { slot: raw.sealed.slot, id: raw.sealed.id, ids: [raw.sealed.id] };
      }
    }
    return { counts, seen, sealed };
  }

  class Collection {
    constructor(wallet, random = Math.random) {
      this.wallet = wallet;
      this.random = random;
    }
    get state() {
      return normalizeState(this.wallet.stalls.blind);
    }
    rollOne() {
      let roll = this.random() * TOTAL_WEIGHT;
      return DRAW_ORDER.find(t => (roll -= t.weight) < 0) || DRAW_ORDER.at(-1);
    }
    buy(slot) {
      return this.buyMany(1, slot);
    }
    buyMany(count, startSlot = 0) {
      const state = this.state;
      if (!BATCH_COUNTS.includes(count)) return false;
      const totalCost = price * count;
      if (state.sealed || this.wallet.balance < totalCost || !Number.isInteger(startSlot) || startSlot < 0 || startSlot >= slots) return false;
      const ids = Array.from({ length: count }, () => this.rollOne().id);
      const sealed = count === 1 ? { slot: startSlot, id: ids[0] } : { slot: startSlot, ids };
      return this.wallet.debit('blind', totalCost, { ...state, sealed });
    }
    unwrapAll() {
      const state = this.state;
      if (!state.sealed) return null;
      const ids = state.sealed.ids || [state.sealed.id];
      const counts = state.counts.slice();
      const seen = state.seen.slice();
      const pulled = [];
      for (const id of ids) {
        counts[id]++;
        seen[id] = true;
        pulled.push(toys[id]);
      }
      this.wallet.save('blind', { counts, seen, sealed: null });
      return pulled;
    }
    unwrap() {
      const pulled = this.unwrapAll();
      return pulled ? pulled[0] : null;
    }
    sell(id, qty = 1) {
      if (!Number.isInteger(id) || !toys[id] || !Number.isInteger(qty) || qty < 1) return false;
      const res = this.sellMany([{ id, qty }]);
      return Boolean(res && res.soldCount === qty);
    }
    sellMany(entries) {
      if (!Array.isArray(entries) || !entries.length) return null;
      const state = this.state;
      const counts = state.counts.slice();
      let soldCount = 0;
      let totalValue = 0;
      const seenIds = new Set();
      for (const entry of entries) {
        const id = typeof entry === 'number' ? entry : entry?.id;
        if (!Number.isInteger(id) || !toys[id] || seenIds.has(id)) continue;
        seenIds.add(id);
        const have = counts[id];
        if (have <= 0) continue;
        const want = typeof entry === 'number'
          ? have
          : (Number.isInteger(entry.qty) ? Math.min(have, Math.max(0, entry.qty)) : have);
        if (want <= 0) continue;
        counts[id] -= want;
        soldCount += want;
        totalValue += want * toys[id].value;
      }
      if (soldCount <= 0) return null;
      const ok = this.wallet.award('blind', totalValue, { ...state, counts });
      return ok ? { soldCount, totalValue } : null;
    }
    ownedTotal() {
      return this.state.counts.reduce((sum, n) => sum + n, 0);
    }
  }

  if (typeof module !== 'undefined') {
    module.exports = { Collection, toys, price, designs, slots, BATCH_COUNTS, TOTAL_WEIGHT, RECYCLE_GROUPS, CATALOG_SECTIONS };
    return;
  }

  root.initBlindStall = app => {
    const el = id => document.getElementById(id);
    const game = new Collection(app.wallet);
    const shelf = el('boxShelf');
    const focus = el('boxFocus');
    const panel = el('boxPanel');
    const action = el('boxAction');
    const batch5Btn = el('boxBatch5');
    const batch10Btn = el('boxBatch10');
    const status = el('boxStatus');

    const ownedDialog = el('boxOwned');
    const ownedBtn = el('boxOwnedBtn');
    const ownedCountPill = el('boxOwnedCount');
    const ownedSummary = el('ownedSummary');
    const ownedTypesEl = el('ownedTypes');
    const ownedListEl = el('ownedList');
    const ownedSelectedInfo = el('ownedSelectedInfo');
    const ownedSellBtn = el('ownedSellBtn');
    const ownedNotice = el('ownedNotice');

    const catalogDialog = el('boxCatalog');
    const catalogBtn = el('boxCatalogBtn');
    const catalogBody = el('boxCatalogBody');

    const keeper = root.StallKeeper ? new root.StallKeeper.StallKeeper('blind', {
      wrap: el('blindKeeper'), bubble: el('blindSpeech'), sounds: app.sounds
    }) : null;

    const design = i => i % 4;
    const gift = i => '<span class="carton print-' + design(i) + '"></span>';
    const figure = i => '<i class="figurine ' + toys[i].art + '" aria-hidden="true"></i>';
    const fmtChance = c => (Number.isInteger(c) ? String(c) : c.toFixed(1)) + '%';

    let selected = 0;
    let results = null; // null | Array<Toy>
    let detail = null;
    const selectedOwned = new Set();

    function sound(key = 'click') { app.sounds.unlock(); app.sounds.play(key); }

    function hud() {
      el('blindCoins').textContent = app.wallet.balance;
      el('blindAudio').querySelector('use').setAttribute('href', app.sounds.enabled ? '#sound-on' : '#sound-off');
      el('blindAudio').setAttribute('aria-label', app.sounds.enabled ? '关闭音效' : '打开音效');
    }

    function pruneSelection(counts) {
      for (const id of [...selectedOwned]) {
        if (!counts[id]) selectedOwned.delete(id);
      }
    }

    function renderOwnedModal() {
      const { counts } = game.state;
      pruneSelection(counts);

      const ownedList = DRAW_ORDER.filter(t => counts[t.id] > 0);
      const totalOwned = ownedList.reduce((s, t) => s + counts[t.id], 0);
      const totalWorth = ownedList.reduce((s, t) => s + counts[t.id] * t.value, 0);
      ownedSummary.textContent = totalOwned ? `共 ${totalOwned} 个 · 总值 ${totalWorth} 元` : '暂未拥有手办';

      el('ownedSelectAll').disabled = ownedList.length === 0 || selectedOwned.size === ownedList.length;
      el('ownedSelectNone').disabled = selectedOwned.size === 0;

      ownedTypesEl.innerHTML = '';
      for (const grp of RECYCLE_GROUPS) {
        const members = ownedList.filter(t => grp.categories.includes(t.category));
        const grpCount = members.reduce((s, t) => s + counts[t.id], 0);
        const allPicked = members.length > 0 && members.every(t => selectedOwned.has(t.id));
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'owned-type-chip';
        chip.disabled = members.length === 0;
        chip.setAttribute('aria-pressed', String(allPicked));
        chip.innerHTML = `<span>${grp.label}</span><small>${grp.sub}${grpCount ? ' · ' + grpCount + '个' : ''}</small>`;
        chip.onclick = () => {
          sound();
          if (allPicked) {
            for (const t of members) selectedOwned.delete(t.id);
          } else {
            for (const t of members) selectedOwned.add(t.id);
          }
          ownedNotice.hidden = true;
          renderOwnedModal();
        };
        ownedTypesEl.appendChild(chip);
      }

      ownedListEl.innerHTML = '';
      if (!ownedList.length) {
        const empty = document.createElement('div');
        empty.className = 'owned-empty';
        empty.textContent = '目前还没有手办，快去桌上挑个 10 元盲盒拆吧！';
        ownedListEl.appendChild(empty);
      } else {
        for (const t of ownedList) {
          const cnt = counts[t.id];
          const checked = selectedOwned.has(t.id);
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'owned-card' + (checked ? ' selected' : '');
          card.setAttribute('aria-pressed', String(checked));
          card.innerHTML =
            `<span class="owned-check" aria-hidden="true">${checked ? '✓' : ''}</span>` +
            `<b class="owned-qty">×${cnt}</b>` +
            figure(t.id) +
            `<strong>${t.name}</strong>` +
            `<span class="owned-tag tag-${t.category}">${t.rarity}</span>` +
            `<small class="owned-val">${t.value}元/个 · 共${cnt * t.value}元</small>`;
          card.onclick = () => {
            sound();
            if (selectedOwned.has(t.id)) selectedOwned.delete(t.id);
            else selectedOwned.add(t.id);
            ownedNotice.hidden = true;
            renderOwnedModal();
          };
          ownedListEl.appendChild(card);
        }
      }

      let selQty = 0, selVal = 0;
      for (const id of selectedOwned) {
        const c = counts[id] || 0;
        selQty += c;
        selVal += c * toys[id].value;
      }
      ownedSelectedInfo.textContent = selQty > 0
        ? `已选 ${selQty} 个手办 · 可回收 ${selVal} 元`
        : '点击手办或上方类型勾选需要回收的娃娃';
      ownedSellBtn.disabled = selQty <= 0;
      ownedSellBtn.textContent = selQty > 0 ? `一键回收 (+${selVal} 元)` : '一键回收';
    }

    function renderCatalogModal() {
      const { counts } = game.state;
      catalogBody.innerHTML = '';
      for (const sec of CATALOG_SECTIONS) {
        const wrap = document.createElement('section');
        wrap.className = 'catalog-section';
        wrap.innerHTML = `<div class="catalog-sec-head"><h3>${sec.title}</h3><span>${sec.meta}</span></div>`;
        const grid = document.createElement('div');
        grid.className = 'catalog-grid';
        for (const id of sec.ids) {
          const t = toys[id];
          const cnt = counts[id] || 0;
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'catalog-card cat-' + t.category;
          card.innerHTML =
            (cnt > 0 ? `<b class="cat-owned">持有×${cnt}</b>` : '') +
            figure(id) +
            `<strong>${t.name}</strong>` +
            `<div class="cat-stats">` +
              `<span class="cat-price">价值 ${t.value}元</span>` +
              `<span class="cat-rarity">稀有值 ${fmtChance(t.chance)}</span>` +
            `</div>`;
          card.onclick = () => show(t);
          grid.appendChild(card);
        }
        wrap.appendChild(grid);
        catalogBody.appendChild(wrap);
      }
    }

    function reactForPulls(pulled) {
      const hasHidden = pulled.find(t => t.id === 5);
      const hasRare = pulled.find(t => t.id === 4);
      const best = hasHidden || hasRare || pulled.reduce((a, b) => (b.value > a.value ? b : a), pulled[0]);
      const eventKey = hasHidden ? 'hidden' : hasRare ? 'rare' : 'normal';
      keeper?.react(eventKey, { name: best.name }, { force: true });
    }

    function draw() {
      hud();
      const { sealed, counts } = game.state;
      const totalOwned = counts.reduce((s, n) => s + n, 0);
      ownedCountPill.textContent = String(totalOwned);
      ownedCountPill.hidden = totalOwned <= 0;

      const showFocus = !!(sealed || results);
      shelf.hidden = showFocus;
      focus.hidden = !showFocus;
      focus.classList.toggle('is-multi', Boolean(results && results.length > 1));
      focus.innerHTML = '';

      if (sealed) {
        const cnt = sealed.ids.length;
        if (cnt > 1) {
          const preview = Array.from({ length: Math.min(cnt, 5) }, (_, k) => gift((sealed.slot + k) % slots)).join('');
          focus.innerHTML = `<button id="openGift" class="open-bundle" aria-label="拆开全部 ${cnt} 盒盲盒"><span class="bundle-row">${preview}</span><b class="bundle-count">×${cnt} 盒</b></button>`;
          status.textContent = `已买下 ${cnt} 盒盲盒（${cnt * price} 元），点击盲盒或下方按钮全部拆封！`;
          action.textContent = `一键全拆 (${cnt}盒)`;
        } else {
          focus.innerHTML = '<button id="openGift" aria-label="拆开盲盒">' + gift(sealed.slot) + '</button>';
          status.textContent = '已买下 ' + (sealed.slot + 1) + ' 号 · ' + designs[design(sealed.slot)];
          action.textContent = '拆开盲盒';
        }
        el('openGift').onclick = () => action.click();
        batch5Btn.hidden = true;
        batch10Btn.hidden = true;
      } else if (results) {
        if (results.length === 1) {
          const r = results[0];
          focus.innerHTML = '<div class="opening">' + gift(selected) + '</div><div class="unboxed">' + figure(r.id) + '</div>';
          status.textContent = r.rarity + ' · ' + r.name + '（价值 ' + r.value + ' 元 · 稀有值 ' + fmtChance(r.chance) + '）';
        } else {
          const totalVal = results.reduce((s, t) => s + t.value, 0);
          const specials = results.filter(t => t.value >= 10).length;
          const grid = document.createElement('div');
          grid.className = 'multi-unboxed count-' + results.length;
          results.forEach((t, idx) => {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'multi-card cat-' + t.category;
            card.style.animationDelay = (idx * 0.04) + 's';
            card.innerHTML = figure(t.id) + `<strong>${t.name}</strong><small>${t.value}元</small>`;
            card.onclick = () => show(t);
            grid.appendChild(card);
          });
          focus.appendChild(grid);
          status.textContent = `拆完 ${results.length} 盒！合计价值 ${totalVal} 元` + (specials ? `（含 ${specials} 个珍藏款！）` : '，已全部收入「我的手办」');
        }
        action.textContent = '再挑一盒';
        batch5Btn.hidden = false;
        batch5Btn.textContent = '再挑五盒';
        batch5Btn.title = '花费 50 元直接再开 5 盒';
        batch5Btn.disabled = app.wallet.balance < price * 5;
        batch10Btn.hidden = false;
        batch10Btn.textContent = '再挑十盒';
        batch10Btn.title = '花费 100 元直接再开 10 盒';
        batch10Btn.disabled = app.wallet.balance < price * 10;
      } else {
        for (const [i, b] of [...shelf.children].entries()) b.setAttribute('aria-pressed', i === selected);
        status.textContent = '已选 ' + (selected + 1) + ' 号 · ' + designs[design(selected)];
        action.textContent = '10 元买一盒';
        batch5Btn.hidden = false;
        batch5Btn.textContent = '50 元买五盒';
        batch5Btn.title = '一次购买 5 盒盲盒';
        batch5Btn.disabled = app.wallet.balance < price * 5;
        batch10Btn.hidden = false;
        batch10Btn.textContent = '100 元买十盒';
        batch10Btn.title = '一次购买 10 盒盲盒';
        batch10Btn.disabled = app.wallet.balance < price * 10;
      }
      if (ownedDialog.open) renderOwnedModal();
      if (catalogDialog.open) renderCatalogModal();
    }

    function show(t) {
      sound();
      detail = t;
      const { counts } = game.state;
      el('boxTitle').textContent = t ? t.name : '开盲盒玩法';
      el('boxDetail').innerHTML = t
        ? figure(t.id) +
          `<p class="toy-note">${t.note}</p>` +
          `<p><strong>${t.rarity}</strong> · 价值 <em>${t.value} 元</em> · 稀有值（中奖概率）<em>${fmtChance(t.chance)}</em></p>` +
          `<p>当前持有 <strong>${counts[t.id]}</strong> 个，可在「我的手办」批量回收</p>`
        : '<p>每盒 <strong>10 元</strong>，支持单盒、五盒（50 元）或十盒（100 元）连拆。四种包装的中奖概率完全相同。</p>' +
          '<p>全套共 <strong>16 款手作毛绒娃娃</strong>（稀有值 = 中奖概率，按稀有值权重随机抽取）：</p>' +
          '<div class="blind-rule-grid">' +
            '<div>小娃娃（5款）　价值 <b>1元</b> · 稀有值 <b>90%</b></div>' +
            '<div>中等娃娃（5款）　价值 <b>5元</b> · 稀有值 <b>40%</b></div>' +
            '<div>歪嘴大鹅　价值 <b>10元</b> · 稀有值 <b>15%</b></div>' +
            '<div>发呆青蛙　价值 <b>20元</b> · 稀有值 <b>10%</b></div>' +
            '<div>打工小猪　价值 <b>30元</b> · 稀有值 <b>5%</b></div>' +
            '<div>咸鱼猫　价值 <b>50元</b> · 稀有值 <b>3%</b></div>' +
            '<div>招财胖虎　价值 <b>100元</b> · 稀有值 <b>1%</b></div>' +
            '<div>玉兰小羊　价值 <b>200元</b> · 稀有值 <b>0.5%</b></div>' +
          '</div>' +
          '<p>点下方「我的手办」可全选、全不选或按娃娃类型批量回收换钱！</p>';
      el('boxSell').hidden = !t || !counts[t.id];
      if (t) el('boxSell').textContent = '回收一个　+' + t.value + ' 元';
      panel.showModal();
    }

    function triggerBatch(count) {
      app.sounds.unlock();
      if (game.state.sealed) return;
      const needed = price * count;
      if (app.wallet.balance < needed) {
        sound('comfort');
        status.textContent = `余额不足 ${needed} 元，可在「我的手办」回收娃娃`;
        return;
      }
      const fromResults = Boolean(results);
      if (!game.buyMany(count, selected)) return;
      if (fromResults) {
        // From result screen ("再挑五盒" / "再挑十盒"): buy & unwrap smoothly in one click!
        results = game.unwrapAll();
        reactForPulls(results);
      } else {
        // From shelf ("50 元买五盒" / "100 元买十盒"): stage sealed bundle on table
        results = null;
        keeper?.react('buy', null, { force: true });
      }
      draw();
    }

    Array.from({ length: slots }).forEach((_, i) => {
      const b = document.createElement('button');
      b.innerHTML = gift(i);
      b.setAttribute('aria-label', (i + 1) + ' 号 · ' + designs[design(i)] + ' · 10 元');
      b.onclick = () => { selected = i; sound(); draw(); keeper?.react('tier'); };
      shelf.appendChild(b);
    });

    action.onclick = () => {
      app.sounds.unlock();
      if (game.state.sealed) {
        selected = game.state.sealed.slot;
        results = game.unwrapAll();
        reactForPulls(results);
      } else if (results) {
        results = null;
        sound();
      } else {
        if (!game.buy(selected)) {
          sound('comfort');
          status.textContent = '余额不足 10 元，可在「我的手办」回收娃娃';
          return;
        }
        keeper?.react('buy', null, { force: true });
      }
      draw();
    };

    batch5Btn.onclick = () => triggerBatch(5);
    batch10Btn.onclick = () => triggerBatch(10);

    el('boxSell').onclick = () => {
      if (detail && game.sell(detail.id)) {
        const sold = detail;
        panel.close();
        draw();
        status.textContent = '已回收 ' + sold.name + '，到账 ' + sold.value + ' 元';
        keeper?.react('sell', { name: sold.name, value: sold.value }, { force: true });
        detail = null;
      }
    };
    el('boxClose').onclick = () => panel.close();

    ownedBtn.onclick = () => {
      sound();
      ownedNotice.hidden = true;
      renderOwnedModal();
      ownedDialog.showModal();
    };
    el('ownedBack').onclick = () => ownedDialog.close();
    el('ownedSelectAll').onclick = () => {
      sound();
      const { counts } = game.state;
      for (const t of toys) if (counts[t.id] > 0) selectedOwned.add(t.id);
      ownedNotice.hidden = true;
      renderOwnedModal();
    };
    el('ownedSelectNone').onclick = () => {
      sound();
      selectedOwned.clear();
      ownedNotice.hidden = true;
      renderOwnedModal();
    };
    ownedSellBtn.onclick = () => {
      if (!selectedOwned.size) return;
      app.sounds.unlock();
      const ids = [...selectedOwned];
      const res = game.sellMany(ids);
      if (!res) return;
      selectedOwned.clear();
      ownedNotice.textContent = `已成功回收 ${res.soldCount} 个手办，到账 +${res.totalValue} 元！`;
      ownedNotice.hidden = false;
      status.textContent = `批量回收 ${res.soldCount} 个手办，到账 ${res.totalValue} 元`;
      keeper?.react('sell', { value: res.totalValue }, { force: true });
      draw();
    };

    catalogBtn.onclick = () => {
      sound();
      renderCatalogModal();
      catalogDialog.showModal();
    };
    el('catalogBack').onclick = () => catalogDialog.close();

    el('blindHelp').onclick = () => show(null);
    el('blindAudio').onclick = () => app.toggleSound();
    el('blindMarket').onclick = () => app.returnToMarket('blind');

    app.registerStall('blind', {
      open() {
        el('blind').hidden = false;
        draw();
        keeper?.react('enter', null, { force: true, skipVoice: !app.sounds.enabled });
      },
      close() {
        keeper?.hush();
        ownedDialog.close();
        catalogDialog.close();
        panel.close();
        results = null;
        el('blind').hidden = true;
      },
      leaveWarning() {
        const s = game.state.sealed;
        if (!s) return null;
        const cnt = s.ids.length;
        return {
          bossName: '潮玩盲盒小哥',
          portraitClass: 'leave-boss-blind',
          message: cnt > 1
            ? `哎先别走！你刚买下的 ${cnt} 个盲盒还没拆封呢！现在离开这些盲盒就不给你保留啦，确定要走吗？`
            : '哎先别走！你刚买下的「' + designs[design(s.slot)] + '」还没拆封呢！现在离开这个盲盒就不给你保留啦，确定要走吗？'
        };
      },
      warnBoss() {
        keeper?.react('leave', null, { force: true });
      },
      resetSession() {
        const st = game.state;
        if (st.sealed) {
          app.wallet.save('blind', { counts: st.counts.slice(), seen: st.seen.slice(), sealed: null });
        }
        results = null;
        selected = 0;
        draw();
      },
      syncAudio() { hud(); if (!app.sounds.enabled) keeper?.hush(); },
      syncHud() { if (!el('blind').hidden) draw(); },
      badge() { return null; }
    });
  };
})(globalThis);
