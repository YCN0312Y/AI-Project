// Pure simulation for the XiaoJiShi Scratch-Off Lottery stall ("刮彩票").
(function (root) {
  'use strict';

  const TIERS = Object.freeze([
    Object.freeze({ id: 'lucky20', name: '好运连连', price: 20, cols: 3, rows: 2, luckyCount: 2, maxPrize: 200 }),
    Object.freeze({ id: 'goose50', name: '招财大鹅', price: 50, cols: 3, rows: 3, luckyCount: 3, maxPrize: 500 }),
    Object.freeze({ id: 'gold100', name: '金玉满堂', price: 100, cols: 4, rows: 3, luckyCount: 3, maxPrize: 1000 }),
    Object.freeze({ id: 'grand200', name: '鸿运当头', price: 200, cols: 4, rows: 4, luckyCount: 4, maxPrize: 2000 })
  ]);

  const TIER_MAP = Object.fromEntries(TIERS.map(t => [t.id, t]));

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
      this.ticket = null;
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

      return {
        tierId: tier.id,
        name: tier.name,
        price: tier.price,
        cols: tier.cols,
        rows: tier.rows,
        luckyNumbers,
        cells,
        totalWin,
        settled: false
      };
    }

    load(saved) {
      if (saved && TIER_MAP[saved.tierId] && Array.isArray(saved.cells) && saved.cells.length > 0 && !saved.settled) {
        this.ticket = saved;
      } else {
        this.ticket = null;
      }
    }

    snapshot() {
      return this.ticket && !this.ticket.settled ? this.ticket : null;
    }

    scratchCell(id) {
      if (!this.ticket || this.ticket.settled) return null;
      const cell = this.ticket.cells[id];
      if (!cell || cell.scratched) return null;
      cell.scratched = true;
      return cell;
    }

    revealAll() {
      if (!this.ticket || this.ticket.settled) return [];
      const newly = [];
      for (const cell of this.ticket.cells) {
        if (!cell.scratched) {
          cell.scratched = true;
          newly.push(cell);
        }
      }
      return newly;
    }

    get scratchedCount() {
      return this.ticket ? this.ticket.cells.filter(c => c.scratched).length : 0;
    }

    get allScratched() {
      return Boolean(this.ticket && this.ticket.cells.every(c => c.scratched));
    }

    get revealedWin() {
      if (!this.ticket) return 0;
      return this.ticket.cells.reduce((sum, c) => sum + (c.scratched && c.match ? c.prize : 0), 0);
    }

    settle() {
      if (!this.ticket || this.ticket.settled) return null;
      for (const c of this.ticket.cells) c.scratched = true;
      this.ticket.settled = true;
      return {
        tierId: this.ticket.tierId,
        name: this.ticket.name,
        price: this.ticket.price,
        totalWin: this.ticket.totalWin,
        net: this.ticket.totalWin - this.ticket.price
      };
    }
  }

  const api = { LotteryBooth, TIERS };
  if (typeof module !== 'undefined') module.exports = api;
  else root.LotteryGame = api;
})(globalThis);
