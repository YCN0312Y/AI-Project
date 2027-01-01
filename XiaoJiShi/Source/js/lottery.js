// Ticket generation and the unpaid visit at the scratch-off stall (supports 1 / 5 / 10 ticket packs).
(function (root) {
  'use strict';

  const TIERS = Object.freeze([
    Object.freeze({ id: 'lucky20', name: '好运连连', price: 20, cols: 3, rows: 2, luckyCount: 2, maxPrize: 200 }),
    Object.freeze({ id: 'goose50', name: '招财大鹅', price: 50, cols: 3, rows: 3, luckyCount: 3, maxPrize: 500 }),
    Object.freeze({ id: 'gold100', name: '金玉满堂', price: 100, cols: 4, rows: 3, luckyCount: 3, maxPrize: 1000 }),
    Object.freeze({ id: 'grand200', name: '鸿运当头', price: 200, cols: 4, rows: 4, luckyCount: 4, maxPrize: 2000 })
  ]);

  const PACK_COUNTS = Object.freeze([1, 5, 10]);
  // Two print runs per price. The design id travels with the ticket through saves and reorders.
  const DESIGNS = Object.freeze([
    ['lucky20', '好运连连', '#bf151d', '#65080e'],
    ['goose50', '招财大鹅', '#007976', '#003437'],
    ['gold100', '金玉满堂', '#c6800b', '#713300'],
    ['grand200', '鸿运当头', '#ae2217', '#4f0712'],
    ['star20', '星光闪耀', '#1b4094', '#0d153c'],
    ['cat50', '福猫送宝', '#e34c12', '#840918'],
    ['gem100', '紫钻奇缘', '#8130ac', '#340852'],
    ['dragon200', '金龙腾飞', '#046486', '#052337']
  ].map(([id,name,tint,ink], art) => Object.freeze({
    ...TIERS[art % TIERS.length], id, name, tint, ink, art
  })));
  const TIER_MAP = Object.fromEntries(DESIGNS.map(t => [t.id, t]));

  const RULES = {
    lucky20: '对中上方任一号码，或刮出金鹅、皇冠即中奖',
    goose50: '找金鹅 · 每只金鹅都能赢得下方奖金',
    gold100: '三连宝 · 同一格内三个图案相同就中奖',
    grand200: '赛锦鲤 · 超过鱼王 {king} 斤即赢该格奖金',
    star20: '连星阵 · 横排三个★连成一线，赢该排奖金',
    cat50: '摇钱袋 · 金额乘以猫爪倍率，空袋无奖',
    gem100: '寻宝石 · 找出两颗同名宝石，每对兑奖一次',
    dragon200: '集龙珠 · 全票集齐三颗龙珠，赢 {treasure} 元'
  };

  // Deal the printed clues from a separate stream so layouts never change the payout draw.
  function printGame(ticket,seed) {
    const {tierId:id, cells,cols,totalWin} = ticket;
    ticket.mode = id;
    if (id === 'lucky20') return ticket;
    const next = n => {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      return Math.floor(seed/4294967296*n);
    };
    const pick = a => a[next(a.length)];
    const shuffle = a => {
      for(let i=a.length-1;i>0;i--) {
        const j=next(i+1);
        [a[i],a[j]]=[a[j],a[i]];
      }
      return a;
    };
    const awards = cells.filter(c=>c.match).map(c=>c.prize);
    const ids = shuffle(cells.map(c=>c.id));
    const group = (indices,amount) => {
      for(const i of indices) cells[i].group=indices;
      Object.assign(cells[indices[0]],{match:true,prize:amount});
    };
    if(id==='grand200') ticket.king = 5+next(6);
    for (const c of cells) {
      delete c.bonus;
      delete c.num;
      if(id==='goose50') c.symbol = c.match ? '金鹅' : pick(['荷叶','白鹅','小鱼','莲花']);
      if(id==='gold100') {
        const gems = shuffle(['◆','✿','♛','☀','♠']);
        c.symbol = c.match ? gems[0].repeat(3) : shuffle([gems[0],gems[1],pick(gems)]).join('');
      }
      if(id==='grand200') c.symbol = (c.match ? ticket.king+1+next(7) : 1+next(ticket.king))+'斤';
      if(id==='cat50') {
        const k = c.match ? pick([1,2,3,5].filter(k=>c.prize%k===0)) : 0;
        c.symbol = k ? '爪 ×'+k : '空袋';
        c.caption = (k ? c.prize/k : c.prize)+'元';
      }
      if(['star20','gem100','dragon200'].includes(id)) {
        c.match=false;
        c.prize=0;
        c.caption='';
      }
    }
    if(id==='star20') {
      const rows=shuffle([0,1]);
      while(awards.length>rows.length) awards[0]+=awards.pop();
      for (const row of rows) {
        const indexes=[0,1,2].map(i=>row*cols+i);
        const amount=awards.pop();
        const miss=amount ? -1 : pick(indexes);
        for(const i of indexes) cells[i].symbol = i===miss ? '☾' : '★';
        cells[indexes[2]].caption = (amount || pick([10,20,40,100,200]))+'元';
        if(amount) group(indexes,amount);
      }
    }
    if(id==='gem100') {
      const gems=shuffle(['紫晶','蓝宝','翡翠','碧玺','金珀','珍珠','玛瑙','月石','红玉','琥珀','猫眼','白钻']);
      for (const amount of awards) {
        const pair=[ids.pop(),ids.pop()], gem=gems.pop();
        group(pair,amount);
        for(const i of pair) Object.assign(cells[i],{symbol:gem,caption:amount+'元'});
      }
      for(const i of ids) Object.assign(cells[i],{symbol:gems.pop(),caption:pick([50,100,200,500,1000])+'元'});
    }
    if(id==='dragon200') {
      const pearls=ids.slice(0,totalWin ? 3 : 1+next(2));
      ticket.treasure=totalWin || pick([100,200,400,1000,2000]);
      for(const c of cells) c.symbol=pearls.includes(c.id) ? '龙珠' : pick(['浪','云','雨','风','雷']);
      if(totalWin) group(pearls,totalWin);
    }
    return ticket;
  }

  function isWinner(ticket,cell) {
    if (!cell.scratched) return false;
    return cell.group ? cell.group.every(id=>ticket.cells[id].scratched) : cell.match;
  }

  function validTicket(t) {
    return Boolean(t && !t.settled && TIER_MAP[t.tierId] && Array.isArray(t.cells) && t.cells.length > 0);
  }

  function isTicketScratched(t) {
    return Boolean(t && t.cells.every(c => c.scratched));
  }

  function ticketRevealedWin(t) {
    if (!t) return 0;
    let sum = 0;
    for (const c of t.cells) if (c.match && isWinner(t,c)) sum += c.prize;
    return sum;
  }

  // Realistic low-win-rate scratch-off distribution (~33% any prize, ~11% profit, 0.5% 10x jackpot).
  function rollOutcome(tier, rand) {
    const r = rand();
    const p = tier.price;
    if (r < 0.67) return 0;                  // 67.0% 谢谢惠顾
    if (r < 0.78) return Math.round(p * 0.5);// 11.0% 半价安慰奖 (10 / 25 / 50 / 100)
    if (r < 0.89) return p;                  // 11.0% 回本奖 (20 / 50 / 100 / 200)
    if (r < 0.955) return p * 2;             //  6.5% 2倍奖 (40 / 100 / 200 / 400)
    if (r < 0.982) return p * 3;             //  2.7% 3倍奖 (60 / 150 / 300 / 600)
    if (r < 0.995) return p * 5;             //  1.3% 5倍大奖 (100 / 250 / 500 / 1000)
    return tier.maxPrize;                    //  0.5% 10倍头奖 (200 / 500 / 1000 / 2000)
  }

  function splitPrize(total, count, unit, rand) {
    const parts = Array(count).fill(unit);
    let rem = total - unit * count;
    while (rem >= unit) {
      const i = Math.floor(rand() * count);
      parts[i] += unit;
      rem -= unit;
    }
    if (rem > 0) parts[0] += rem;
    return parts;
  }

  class LotteryBooth {
    constructor(random = Math.random) {
      this.random = random;
      this.load(null);
    }

    static getTier(id) {
      return TIER_MAP[id] || null;
    }

    generateTicket(tierId = 'lucky20') {
      const tier = TIER_MAP[tierId];
      if (!tier) throw new RangeError('Invalid lottery tier: ' + tierId);
      const rand = this.random;
      const cellCount = tier.cols * tier.rows;

      const pool = Array.from({ length: 38 }, (_, i) => i + 1);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const luckyNumbers = pool.slice(0, tier.luckyCount).sort((a, b) => a - b);
      const misses = pool.slice(tier.luckyCount);

      const totalWin = rollOutcome(tier, rand);
      const winIndices = new Set();
      let winPrizes = [];
      if (totalWin > 0) {
        const minUnit = tier.price >= 200 ? 20 : tier.price >= 100 ? 10 : 5;
        const maxCells = Math.min(cellCount - 1, Math.max(1, Math.floor(totalWin / minUnit)), 3);
        const winCount = totalWin === tier.maxPrize ? Math.min(3, maxCells) : 1 + Math.floor(rand() * maxCells);
        while (winIndices.size < winCount) {
          winIndices.add(Math.floor(rand() * cellCount));
        }
        winPrizes = splitPrize(totalWin, winCount, minUnit, rand);
      }

      const p = tier.price;
      const decoyPrizes = [Math.round(p * 0.5), p, p * 2, p * 5, tier.maxPrize];

      let wCursor = 0, mCursor = 0;
      const cells = Array.from({ length: cellCount }, (_, id) => {
        if (winIndices.has(id)) {
          const prize = winPrizes[wCursor++];
          const isSpecial = prize >= p * 2 && rand() < 0.45;
          const bonus = isSpecial ? (prize >= p * 5 ? 'crown' : 'goose') : null;
          const num = bonus ? null : luckyNumbers[Math.floor(rand() * luckyNumbers.length)];
          return { id, num, bonus, prize, match: true, scratched: false };
        }
        return {
          id,
          num: misses[mCursor++ % misses.length],
          bonus: null,
          prize: decoyPrizes[Math.floor(rand() * decoyPrizes.length)],
          match: false,
          scratched: false
        };
      });

      return printGame({
        tierId: tier.id,
        name: tier.name,
        price: tier.price,
        cols: tier.cols,
        rows: tier.rows,
        luckyNumbers,
        cells,
        totalWin
      }, pool.reduce((hash,n)=>Math.imul(hash,31)+n,7));
    }

    load(saved) {
      // Supports new multi-ticket stacks ({ tickets, index }), single-ticket visits ({ ticket }),
      // and legacy saves containing a single top-level ticket object.
      let tickets = [];
      if (Array.isArray(saved?.tickets)) {
        tickets = saved.tickets.filter(validTicket);
      } else {
        const single = saved?.tierId ? saved : saved?.ticket;
        if (validTicket(single)) tickets = [single];
      }
      this.tickets = tickets;
      const rawIdx = Number.isInteger(saved?.index) ? saved.index : 0;
      this.index = tickets.length ? Math.max(0, Math.min(rawIdx, tickets.length - 1)) : 0;
      const stackCost = tickets.reduce((sum, t) => sum + t.price, 0);
      this.spent = saved?.spent ?? stackCost;
      this.previousWin = saved?.previousWin ?? 0;
    }

    snapshot() {
      if (!this.spent) return null;
      return {
        spent: this.spent,
        previousWin: this.previousWin,
        ticket: this.ticket,
        tickets: this.tickets,
        index: this.index
      };
    }

    get ticket() {
      return this.tickets[this.index] || null;
    }

    get totalCount() {
      return this.tickets.length;
    }

    get unopenedCount() {
      let n = 0;
      for (const t of this.tickets) if (!isTicketScratched(t)) n++;
      return n;
    }

    get inProgress() {
      return this.unopenedCount > 0;
    }

    get stackWin() {
      let sum = 0;
      for (const t of this.tickets) sum += ticketRevealedWin(t);
      return sum;
    }

    // Keep the current stack separate so revisiting any ticket can never count a prize twice.
    get pending() {
      return this.previousWin + this.stackWin;
    }

    get canSettle() {
      return this.spent > 0 && !this.inProgress;
    }

    get stackSummary() {
      let winTickets = 0, totalWin = 0, bestIndex = -1, bestWin = 0;
      const items = this.tickets.map((t, i) => {
        const opened = isTicketScratched(t);
        const win = ticketRevealedWin(t);
        if (opened && win > 0) {
          winTickets++;
          if (win > bestWin) { bestWin = win; bestIndex = i; }
        }
        totalWin += win;
        return { index: i, opened, win, price: t.price };
      });
      return { totalTickets: this.tickets.length, unopened: this.unopenedCount, winTickets, totalWin, bestIndex, bestWin, items };
    }

    buy(wallet, tierId, count = 1) {
      const tier = TIER_MAP[tierId];
      if (!tier || !PACK_COUNTS.includes(count) || this.inProgress) return false;
      const totalCost = tier.price * count;
      if (wallet.balance < totalCost) return false;
      const tickets = Array.from({ length: count }, () => this.generateTicket(tierId));
      const next = {
        spent: this.spent + totalCost,
        previousWin: this.pending,
        ticket: tickets[0],
        tickets,
        index: 0
      };
      if (!wallet.debit('lottery', totalCost, next)) return false;
      this.load(next);
      return true;
    }

    selectTicket(idx) {
      if (!Number.isInteger(idx) || idx < 0 || idx >= this.tickets.length) return false;
      this.index = idx;
      return true;
    }

    nextUnopened() {
      const n = this.tickets.length;
      if (!n) return -1;
      for (let step = 1; step <= n; step++) {
        const i = (this.index + step) % n;
        if (!isTicketScratched(this.tickets[i])) {
          this.index = i;
          return i;
        }
      }
      return -1;
    }

    switchTier(wallet) {
      if (!this.tickets.length || this.inProgress) return false;
      this.previousWin = this.pending;
      this.tickets = [];
      this.index = 0;
      wallet.save('lottery', this.snapshot());
      return true;
    }

    scratchCell(id) {
      const t = this.ticket;
      if (!t) return null;
      const cell = t.cells[id];
      if (!cell || cell.scratched) return null;
      cell.scratched = true;
      return cell;
    }

    // Reveal all cells on the currently displayed ticket (single-ticket open)
    revealAll() {
      const t = this.ticket;
      if (!t) return [];
      const newly = [];
      for (const cell of t.cells) {
        if (!cell.scratched) {
          cell.scratched = true;
          newly.push(cell);
        }
      }
      return newly;
    }

    // Reveal EVERY remaining unopened ticket in the current stack at once!
    revealBatch() {
      if (!this.tickets.length) return null;
      let openedCount = 0;
      const before = this.stackWin;
      for (const t of this.tickets) {
        const wasOpened = isTicketScratched(t);
        if (!wasOpened) openedCount++;
        for (const cell of t.cells) {
          if (!cell.scratched) {
            cell.scratched = true;
          }
        }
      }
      const summary = this.stackSummary;
      // Focus the highest-winning ticket (if any) so the player immediately sees their best hit!
      if (summary.bestIndex >= 0) this.index = summary.bestIndex;
      return { ...summary, openedCount, newlyWon:summary.totalWin-before };
    }

    get scratchedCount() {
      return this.ticket ? this.ticket.cells.filter(c => c.scratched).length : 0;
    }

    get allScratched() {
      return isTicketScratched(this.ticket);
    }

    get revealedWin() {
      return ticketRevealedWin(this.ticket);
    }

    settle(wallet) {
      if (!this.canSettle) return null;
      const spent = this.spent, payout = this.pending;
      // Credit the gross prize and clear the visit in a single wallet write, including zero wins.
      if (!wallet.award('lottery', payout, null)) return null;
      this.load(null);
      return { spent, payout, net: payout - spent };
    }
  }

  const api = { LotteryBooth, TIERS, DESIGNS, PACK_COUNTS, RULES, isWinner };
  if (typeof module !== 'undefined') module.exports = api;
  else root.LotteryGame = api;
})(globalThis);
