const test = require('node:test');
const assert = require('node:assert/strict');
const { Wallet } = require('../Source/js/wallet.js');
const { TurtleRace, TURTLES, BETS } = require('../Source/js/turtle.js');
const { LotteryBooth, TIERS } = require('../Source/js/lottery.js');
const { ClawMachine, PACKS: C_PACKS, cost: cCost, CHUTE } = require('../Source/js/claw.js');

function seeded(seed = 20261231) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}

function memWallet() {
  const store = { data: null, getItem() { return this.data; }, setItem(k, v) { this.data = v; } };
  return { wallet: new Wallet(store), store };
}

test('turtle racing: selecting turtle & bet, winning pays exact odds to wallet, losing clears bet', () => {
  assert.equal(TURTLES.length, 4);
  assert.deepEqual(BETS, [5, 10, 20, 50]);
  assert.equal(TurtleRace.payout(3, 20), 100); // 4号 皇冠金龟 5倍 * 20 = 100元

  // Case 1: Bet on #4 Crown Gold Turtle (5x) and force it as targetWinnerId -> wins 100元!
  const { wallet } = memWallet();
  const race = new TurtleRace(seeded(101));
  assert(race.selectTurtle(3));
  assert(race.selectBet(20));
  const winBet = { ...race.createBet(3, 20), targetWinnerId: 3 };
  assert(wallet.buy('turtle', winBet.amount, winBet));
  assert.equal(wallet.balance, 80);

  race.startRace(winBet);
  assert.equal(race.phase, 'racing');
  let finished = null;
  for (let i = 0; i < 1200; i++) {
    race.step(0.02, (type, info) => {
      if (type === 'finish') {
        finished = info;
        if (info.won) wallet.award('turtle', info.payout, null);
        else wallet.save('turtle', null);
      }
    });
    if (finished) break;
  }
  assert(finished, 'race must finish cleanly');
  assert.equal(finished.won, true);
  assert.equal(finished.winner.id, 3);
  assert.equal(finished.payout, 100);
  assert.equal(wallet.balance, 180);
  assert.equal(wallet.stalls.turtle, null);

  // Case 2: Bet on #1 (2x), #2 wins -> 0 payout, balance deducted cleanly
  const loseBet = { ...race.createBet(0, 10), targetWinnerId: 1 };
  assert(wallet.buy('turtle', loseBet.amount, loseBet));
  race.startRace(loseBet);
  let loseRes = null;
  for (let i = 0; i < 1200; i++) {
    race.step(0.02, (type, info) => {
      if (type === 'finish') {
        loseRes = info;
        wallet.save('turtle', null);
      }
    });
    if (loseRes) break;
  }
  assert(loseRes);
  assert.equal(loseRes.won, false);
  assert.equal(loseRes.winner.id, 1);
  assert.equal(loseRes.payout, 0);
  assert.equal(wallet.balance, 170);
});

test('turtle racing: weighted odds select all 4 turtles over many races with expected ranking', () => {
  const race = new TurtleRace(seeded(777));
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 1000; i++) counts[race.pickWinnerId()]++;
  assert(counts.every(c => c > 50), 'every turtle should be able to win');
  assert(counts[0] > counts[1] && counts[1] > counts[2] && counts[2] > counts[3]);
});

test('lottery stall: all 4 tiers (20/50/100/200) generate valid integer payouts with low win rate', () => {
  assert.deepEqual(TIERS.map(t => t.price), [20, 50, 100, 200]);
  for (const tier of TIERS) {
    const booth = new LotteryBooth(seeded(tier.price * 777));
    let wins = 0;
    const sampleSize = 500;
    for (let k = 0; k < sampleSize; k++) {
      const t = booth.generateTicket(tier.id);
      assert.equal(t.cells.length, tier.cols * tier.rows);
      assert.equal(t.luckyNumbers.length, tier.luckyCount);
      assert(Number.isSafeInteger(t.totalWin) && t.totalWin >= 0 && t.totalWin <= tier.maxPrize);
      const sum = t.cells.reduce((acc, c) => acc + (c.match ? c.prize : 0), 0);
      assert.equal(sum, t.totalWin);
      if (t.totalWin > 0) wins++;
    }
    const rate = wins / sampleSize;
    assert(rate >= 0.25 && rate <= 0.42, 'expected lower win rate around 33%, got ' + rate);
  }

  const { wallet } = memWallet();
  const booth = new LotteryBooth(seeded(42));
  const ticket = booth.generateTicket('goose50');
  assert(wallet.buy('lottery', ticket.price, ticket));
  assert.equal(wallet.balance, 50);
  booth.load(ticket);

  booth.scratchCell(0);
  assert.equal(booth.scratchedCount, 1);
  assert.equal(booth.scratchCell(0), null);

  booth.revealAll();
  assert(booth.allScratched);
  const res = booth.settle();
  assert(res);
  assert.equal(booth.settle(), null);
  if (res.totalWin > 0) wallet.award('lottery', res.totalWin, null);
  else wallet.save('lottery', null);
  assert.equal(wallet.balance, 50 + res.totalWin);
  assert.equal(wallet.stalls.lottery, null);
});

test('claw machine: full drop -> grab -> lift -> carry to chute -> payout cycle works cleanly', () => {
  const { wallet } = memWallet();
  const m = new ClawMachine(() => 0.15);
  assert.deepEqual(C_PACKS, [1, 5]);
  assert.equal(cCost(1), 5);
  assert.equal(cCost(5), 20);

  const pack = m.newPack(1);
  assert(wallet.buy('claw', cCost(1), pack));
  assert.equal(wallet.balance, 95);
  m.reset(pack);
  assert.equal(m.phase, 'aiming');

  const target = m.plushies.find(p => p.kind === 'crownGoose');
  assert(target);
  m.claw.x = target.x;
  m.claw.z = target.z;

  const events = [];
  assert(m.drop(() => events.push('drop')));
  assert.equal(m.plays, 0);
  assert.equal(m.phase, 'dropping');

  for (let i = 0; i < 420; i++) {
    m.step(0.02, null, (type, info) => {
      events.push(type);
      if (type === 'catch') wallet.award('claw', info.plush.value, m.snapshot());
      if (type === 'done') wallet.save('claw', null);
    });
    if (m.done) break;
  }

  assert(events.includes('grab'));
  assert(events.includes('catch'));
  assert(events.includes('done'));
  assert.equal(m.claw.x, CHUTE.x);
  assert.equal(m.claw.z, CHUTE.z);
  assert.equal(m.caught, 1);
  assert.equal(m.score, 25);
  assert.equal(wallet.balance, 120);
  assert.equal(wallet.stalls.claw, null);
});
