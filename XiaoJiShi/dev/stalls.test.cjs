const test = require('node:test');
const assert = require('node:assert/strict');
const { Wallet, START } = require('../Source/js/wallet.js');
const { TurtleRace, TURTLES, BETS } = require('../Source/js/turtle.js');
const { LotteryBooth, TIERS, DESIGNS, PACK_COUNTS } = require('../Source/js/lottery.js');
const { ClawMachine, PACKS: C_PACKS, cost: cCost, CHUTE } = require('../Source/js/claw.js');

function seeded(seed = 20261231) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}

function memWallet() {
  const store = { data: null, getItem() { return this.data; }, setItem(k, v) { this.data = v; } };
  return { wallet: new Wallet(store), store };
}

test('turtle racing: colors have stable names and all four multipliers move each round', () => {
  assert.deepEqual(TURTLES.map(t => t.name), ['小红', '小黄', '小白', '小紫']);
  assert.equal(new Set(TURTLES.map(t => t.band)).size, 4);
  const race = new TurtleRace(seeded(221));
  const seen = TURTLES.map(() => new Set());
  const lineups = new Set();
  for (let round = 0; round < 500; round++) {
    const odds = race.racers.map(r => r.odds);
    assert.deepEqual([...odds].sort(), [2, 3, 4, 5]);
    lineups.add(odds.join());
    for (const t of TURTLES) {
      assert.equal(race.racers[t.id].name, t.name);
      seen[t.id].add(odds[t.id]);
      race.selectTurtle(t.id);
      race.selectBet(BETS[t.id]);
      assert.equal(race.payoutFor(t.id, race.betAmount), odds[t.id] * race.betAmount);
    }
    assert.deepEqual(race.createBet().oddsById, odds);
    race.reset();
    assert(race.racers.every((r, i) => r.odds !== odds[i]));
  }
  assert(seen.every(set => set.size === 4));
  assert.equal(lineups.size, 24);
});

test('turtle racing: open bets retain every price across a reload, including old saves', () => {
  const { wallet, store } = memWallet();
  const race = new TurtleRace(seeded(42));
  const bet = race.createBet(1, 10);
  assert(wallet.buy('turtle', bet.amount, bet));
  const loaded = new Wallet(store);
  const restored = new TurtleRace(seeded(11));
  restored.startRace(loaded.stalls.turtle);
  assert.deepEqual(restored.racers.map(t => t.odds), race.racers.map(t => t.odds));
  assert.deepEqual(restored.snapshot(), bet);
  assert.equal(loaded.balance, START - 10);
  assert.equal(restored.selectBet(50), false);
  assert.equal(restored.selectTurtle(2), false);
  const legacy = new TurtleRace(seeded(93));
  legacy.startRace({ turtleId: 3, amount: 10, odds: 5, targetWinnerId: 3, settled: false });
  assert.deepEqual(legacy.racers.map(t => t.odds), [2, 3, 4, 5]);
  assert.equal(legacy.snapshot().odds, 5);
});

test('turtle racing: selecting turtle & bet, winning pays exact odds to wallet, losing clears bet', () => {
  assert.deepEqual(BETS, [5, 10, 20, 50]);

  // Case 1: back the current 5x racer.
  const { wallet } = memWallet();
  const race = new TurtleRace(seeded(101));
  const favorite = race.racers.find(t => t.odds === 5).id;
  assert.equal(race.payoutFor(favorite, 20), 100);
  assert(race.selectTurtle(favorite));
  assert(race.selectBet(20));
  const winBet = { ...race.createBet(), targetWinnerId: favorite };
  assert(wallet.buy('turtle', winBet.amount, winBet));
  assert.equal(wallet.balance, START - 20);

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
  assert.equal(finished.winner.id, favorite);
  assert.equal(finished.winner.odds, 5);
  assert.equal(finished.payout, 100);
  assert.equal(wallet.balance, START + 80);
  assert.equal(wallet.stalls.turtle, null);

  // Case 2: Bet on #1, #2 wins -> 0 payout, balance deducted cleanly
  race.reset();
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
  assert.equal(wallet.balance, START + 70);
});

test('turtle racing: selection weights follow multipliers across changing lanes', () => {
  const race = new TurtleRace(seeded(777));
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 5000; i++) {
    race.reset();
    counts[race.racers[race.pickWinnerId()].odds - 2]++;
  }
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
});

test('lottery: partial scratches survive leaving and do not pay or reveal hidden wins', () => {
  const { wallet, store } = memWallet();
  const booth = new LotteryBooth(seeded(46));
  assert(booth.buy(wallet, 'lucky20'));
  const cell = booth.ticket.cells.find(c => c.match);
  assert(booth.scratchCell(cell.id));
  assert.equal(booth.scratchedCount, 1);
  assert.equal(booth.scratchCell(cell.id), null);
  assert.equal(booth.pending, cell.prize);
  assert.equal(booth.settle(wallet), null);
  assert(!booth.buy(wallet, 'lucky20'));
  assert(!booth.switchTier(wallet));
  wallet.save('lottery', booth.snapshot());
  const restored = new LotteryBooth();
  const loaded = new Wallet(store);
  restored.load(loaded.stalls.lottery);
  assert.equal(restored.spent, 20);
  assert.equal(restored.pending, cell.prize);
  assert.equal(loaded.balance, START - 20);
  restored.revealAll();
  assert.equal(restored.pending, 100);
  assert.equal(loaded.balance, START - 20);
  assert.deepEqual(restored.settle(loaded), { spent:20, payout:100, net:80 });
  assert.equal(loaded.balance, START + 80);
});

test('lottery: collect once across repeat buys, changed tiers, failed buys and reloads', () => {
  const { wallet, store } = memWallet();
  const booth = new LotteryBooth(seeded(46));
  for (const [tier, spent, pending] of [['lucky20',20,100], ['lucky20',40,120], ['goose50',90,145]]) {
    assert(booth.buy(wallet, tier));
    booth.revealAll();
    wallet.save('lottery', booth.snapshot());
    assert.equal(booth.spent, spent);
    assert.equal(booth.pending, pending);
    assert.equal(wallet.balance, START - spent);
    if (spent === 40) assert(booth.switchTier(wallet));
    const saved = new Wallet(store).stalls.lottery;
    booth.load(saved);
    assert.equal(booth.pending, pending);
    assert(booth.canSettle);
  }
  wallet.balance = 10; wallet.persist();
  assert(!booth.buy(wallet, 'lucky20'));
  assert.equal(booth.pending, 145);
  assert(booth.switchTier(wallet));
  assert(!booth.ticket);
  assert.equal(booth.pending, 145);
  assert.deepEqual(booth.settle(wallet), { spent:90, payout:145, net:55 });
  assert.equal(booth.settle(wallet), null);
  assert.equal(booth.spent, 0);
  assert.equal(booth.pending, 0);
  assert.equal(new Wallet(store).balance, 155);
  assert.equal(new Wallet(store).stalls.lottery, null);
  assert(booth.buy(wallet, 'gold100'));
  assert.equal(booth.spent, 100);
  assert.equal(booth.pending, 0);
});

test('lottery: a zero-prize legacy ticket can close without another debit', () => {
  const { wallet } = memWallet();
  const booth = new LotteryBooth(seeded(0));
  const ticket = booth.generateTicket('lucky20');
  assert.equal(ticket.totalWin, 0);
  assert(wallet.buy('lottery', ticket.price, { ...ticket, settled: false }));
  booth.load(wallet.stalls.lottery);
  assert.equal(booth.spent, ticket.price);
  booth.revealAll();
  assert.deepEqual(booth.settle(wallet), { spent:20, payout:0, net:-20 });
  assert.equal(wallet.balance, START - 20);
  assert.equal(wallet.stalls.lottery, null);
});

test('lottery: bulk buy 5 and 10 tickets supports one-by-one opening, reload persistence, and reveal-all', () => {
  assert.deepEqual(PACK_COUNTS, [1, 5, 10]);
  const { wallet, store } = memWallet();
  wallet.credit(1000); // balance = 2000

  const booth = new LotteryBooth(seeded(20270101));
  // Invalid count rejected
  assert.equal(booth.buy(wallet, 'lucky20', 3), false);

  // Buy 5 tickets of 20元 (100元 total) -> balance 1900
  assert.equal(booth.buy(wallet, 'lucky20', 5), true);
  assert.equal(wallet.balance, 1900);
  assert.equal(booth.totalCount, 5);
  assert.equal(booth.unopenedCount, 5);
  assert.equal(booth.inProgress, true);
  assert.equal(booth.canSettle, false);
  assert.equal(booth.spent, 100);

  // Open ticket #1 one-by-one
  booth.revealAll();
  assert.equal(booth.allScratched, true);
  assert.equal(booth.unopenedCount, 4);
  assert.equal(booth.inProgress, true);
  assert.equal(booth.canSettle, false);
  const t0Win = booth.revealedWin;

  // Move to ticket #2 and persist across reload
  assert.equal(booth.nextUnopened(), 1);
  assert.equal(booth.index, 1);
  assert.equal(booth.allScratched, false);
  wallet.save('lottery', booth.snapshot());

  const reloaded = new LotteryBooth();
  const loadedWallet = new Wallet(store);
  reloaded.load(loadedWallet.stalls.lottery);
  assert.equal(reloaded.totalCount, 5);
  assert.equal(reloaded.index, 1);
  assert.equal(reloaded.unopenedCount, 4);
  assert.equal(reloaded.pending, t0Win);

  // Reveal all remaining 4 tickets at once
  const sum5 = reloaded.revealBatch();
  assert.equal(sum5.totalTickets, 5);
  assert.equal(sum5.openedCount, 4);
  assert.equal(sum5.unopened, 0);
  assert.equal(reloaded.inProgress, false);
  assert.equal(reloaded.canSettle, true);
  const expected5Win = reloaded.tickets.reduce((acc, t) => acc + t.totalWin, 0);
  assert.equal(sum5.totalWin, expected5Win);
  assert.equal(reloaded.pending, expected5Win);
  if (sum5.bestIndex >= 0) assert.equal(reloaded.index, sum5.bestIndex);

  // Now buy 10 tickets of 50元 (500元 total) BEFORE settling, then reveal all 10 at once & settle!
  assert.equal(reloaded.buy(loadedWallet, 'goose50', 10), true);
  assert.equal(loadedWallet.balance, 1400);
  assert.equal(reloaded.totalCount, 10);
  assert.equal(reloaded.spent, 600);
  assert.equal(reloaded.previousWin, expected5Win);

  const sum10 = reloaded.revealBatch();
  assert.equal(sum10.totalTickets, 10);
  assert.equal(sum10.openedCount, 10);
  const expected10Win = reloaded.tickets.reduce((acc, t) => acc + t.totalWin, 0);
  assert.equal(reloaded.pending, expected5Win + expected10Win);

  const receipt = reloaded.settle(loadedWallet);
  assert.deepEqual(receipt, {
    spent: 600,
    payout: expected5Win + expected10Win,
    net: expected5Win + expected10Win - 600
  });
  assert.equal(loadedWallet.balance, 1400 + expected5Win + expected10Win);
  assert.equal(loadedWallet.stalls.lottery, null);
});

test('claw machine: full drop -> grab -> lift -> carry to chute -> payout cycle works cleanly', () => {
  const { wallet } = memWallet();
  const m = new ClawMachine(() => 0.15);
  assert.deepEqual(C_PACKS, [1, 5]);
  assert.equal(cCost(1), 5);
  assert.equal(cCost(5), 20);

  const pack = m.newPack(1);
  assert(wallet.buy('claw', cCost(1), pack));
  assert.equal(wallet.balance, START - 5);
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
  assert.equal(target.state, 'tray');
  assert(target.y < -1 && target.z > CHUTE.z);
  assert.equal(m.score, 25);
  assert.equal(wallet.balance, START + 20);
  assert.equal(wallet.stalls.claw, null);
});

test('claw machine: populates 18 plushies, spawns crown goose probabilistically, lowers hold rate, and uses anti-clipping hangDrop', () => {
  // 18 plushies & NO guaranteed crown goose when RNG >= CROWN_SPAWN_CHANCE
  const mNoCrown = new ClawMachine(() => 0.60);
  assert.equal(mNoCrown.plushies.length, 18);
  assert.equal(mNoCrown.plushies.some(p => p.kind === 'crownGoose'), false);

  // Probabilistic crown spawn across 200 resets (neither 0% nor 100%!)
  const rng = seeded(20270909);
  const mProb = new ClawMachine(rng);
  let crownRounds = 0;
  for (let i = 0; i < 200; i++) {
    mProb.reset(mProb.newPack(1));
    assert.equal(mProb.plushies.length, 18);
    if (mProb.plushies.some(p => p.kind === 'crownGoose')) crownRounds++;
  }
  assert(crownRounds > 20 && crownRounds < 90, 'expected ~25% crown spawn rate, got ' + crownRounds + '/200');

  // Verify anti-clipping cradle clearance on big pinkBear during lift/carry
  const mBear = new ClawMachine(() => 0.10);
  mBear.reset(mBear.newPack(1));
  const bear = mBear.plushies.find(p => p.kind === 'pinkBear');
  assert(bear && bear.hangDrop >= 0.90 && bear.gripJaw >= 0.40);
  mBear.claw.x = bear.x; mBear.claw.z = bear.z;
  assert(mBear.drop());
  for (let i = 0; i < 220 && mBear.phase !== 'carrying'; i++) mBear.step(0.02);
  assert.equal(mBear.phase, 'carrying');
  assert.equal(mBear.held, bear);
  assert(mBear.claw.y - bear.y >= 0.90, 'bear must hang cleanly below claw hub (no clipping)');
  assert(mBear.claw.jaw >= 0.40, 'claw jaws must wrap outside bear torso');

  // Verify lowered hold rate yields realistic mix of catches and mid-air slips
  let catches = 0, slips = 0;
  const mRate = new ClawMachine(seeded(123456));
  for (let k = 0; k < 80; k++) {
    mRate.reset(mRate.newPack(1));
    const p = mRate.plushies[0];
    mRate.claw.x = p.x + 0.08; mRate.claw.z = p.z;
    mRate.drop();
    for (let i = 0; i < 420 && !mRate.done; i++) {
      mRate.step(0.02, null, t => { if (t === 'catch') catches++; if (t === 'slip') slips++; });
    }
  }
  assert(catches > 10 && slips > 20, 'expected lowered catch rate with realistic slips, got catches=' + catches + ' slips=' + slips);
});

test('all eight scratch card designs can pay the printed top prize and reload', () => {
  assert.equal(new Set(DESIGNS.map(d => d.id)).size,8);
  for (const design of DESIGNS) {
    const booth = new LotteryBooth(seeded(792));
    const tickets = Array.from({length:10},()=>booth.generateTicket(design.id));
    booth.load({tickets,index:4});
    const saved = booth.snapshot();
    const next = new LotteryBooth(seeded(48));
    next.load(saved);
    assert.equal(next.ticket.tierId,design.id);
    assert.equal(next.spent,design.price*10);
    let high = 0;
    for (let i=0; i<2400; i++) {
      const t = booth.generateTicket(design.id);
      const winnings = t.cells.reduce((n,c)=>n+(c.match ? c.prize : 0),0);
      assert.equal(winnings,t.totalWin);
      high = Math.max(high,winnings);
    }
    assert.equal(high,design.maxPrize);
  }
});

test('blind boxes: 16 plushies with exact value/rarity, legacy save migration, and batch recycle',()=>{
  const {Collection,toys,TOTAL_WEIGHT}=require('../Source/js/blind.js');
  const {wallet,store}=memWallet();
  assert.equal(toys.length, 16);
  assert.equal(toys.filter(t => t.category === 'small').length, 5);
  assert.equal(toys.filter(t => t.category === 'medium').length, 5);
  assert(Math.abs(TOTAL_WEIGHT - 164.5) < 1e-6);

  // Verify exact user-specified values & rarity/chance percentages
  for (const t of toys.filter(x => x.category === 'small')) {
    assert.equal(t.value, 1); assert.equal(t.chance, 90); assert.equal(t.rarityValue, 90);
  }
  for (const t of toys.filter(x => x.category === 'medium')) {
    assert.equal(t.value, 5); assert.equal(t.chance, 40); assert.equal(t.rarityValue, 40);
  }
  const byName = Object.fromEntries(toys.map(t => [t.name, [t.value, t.chance]]));
  assert.deepEqual(byName['歪嘴大鹅'], [10, 15]);
  assert.deepEqual(byName['发呆青蛙'], [20, 10]);
  assert.deepEqual(byName['打工小猪'], [30, 5]);
  assert.deepEqual(byName['咸鱼猫'],   [50, 3]);
  assert.deepEqual(byName['招财胖虎'], [100, 1]);
  assert.deepEqual(byName['玉兰小羊'], [200, 0.5]);

  // Draw hidden 玉兰小羊 (200元) at high roll, verify persistence & single sell
  const shop=new Collection(wallet,()=>.999);
  assert(!shop.buy(-1));
  assert(shop.buy(3));
  assert(!shop.buy(2));
  assert.equal(wallet.balance,START-10);
  const resumed=new Collection(new Wallet(store),()=>0);
  assert.equal(resumed.state.sealed.slot,3);
  const hidden=resumed.unwrap();
  assert.equal(hidden.id,5);
  assert.equal(hidden.name,'玉兰小羊');
  assert.equal(hidden.value,200);
  assert.equal(hidden.chance,0.5);
  assert.equal(resumed.unwrap(),null);
  assert(!resumed.sell(0));
  assert(resumed.sell(5));
  assert(!resumed.sell(5));
  assert.equal(resumed.wallet.balance,START-10+200);
  assert.equal(new Wallet(store).stalls.blind.seen[5],true);

  // Batch recycle by category (small vs medium) & select-all
  const { wallet: w2 } = memWallet();
  // Seed legacy 6-slot save and verify automatic 16-slot normalization
  w2.save('blind', { counts: [1, 0, 1, 0, 0, 0], seen: [true, false, true, false, false, false], sealed: null });
  const batchShop = new Collection(w2, () => 0); // rolls id 6 (小鸡仔, small, 1元)
  assert.equal(batchShop.state.counts.length, 16);
  assert.equal(batchShop.state.counts[0], 1);
  assert.equal(batchShop.state.counts[2], 1);
  // Add 2 small dolls + 1 medium doll
  assert(batchShop.buy(0)); batchShop.unwrap();
  assert(batchShop.buy(1)); batchShop.unwrap();
  batchShop.random = () => 92 / TOTAL_WEIGHT; // hits first medium doll (团子兔, id 11, 5元)
  assert(batchShop.buy(2));
  const med = batchShop.unwrap();
  assert.equal(med.category, 'medium');
  assert.equal(med.value, 5);
  assert.equal(batchShop.ownedTotal(), 5); // goose(10) + pig(30) + 2*chick(2) + bunny(5)

  // Recycle only small dolls -> +2元, 3 left
  const balBeforeSmall = w2.balance;
  const smallIds = toys.filter(t => t.category === 'small').map(t => t.id);
  assert.deepEqual(batchShop.sellMany(smallIds), { soldCount: 2, totalValue: 2 });
  assert.equal(w2.balance, balBeforeSmall + 2);
  assert.equal(batchShop.ownedTotal(), 3);
  assert.equal(batchShop.sellMany(smallIds), null);

  // Recycle ALL remaining (goose 10 + pig 30 + bunny 5 = 45元)
  const balBeforeAll = w2.balance;
  assert.deepEqual(batchShop.sellMany(toys.map(t => t.id)), { soldCount: 3, totalValue: 45 });
  assert.equal(w2.balance, balBeforeAll + 45);
  assert.equal(batchShop.ownedTotal(), 0);

  resumed.wallet.balance=9;
  assert(!resumed.buy(1));
});

test('all twelve cartons share a ten yuan price and the same sixteen draws (1/5/10 batches)',()=>{
  const {Collection,designs,slots,price,BATCH_COUNTS}=require('../Source/js/blind.js');
  assert.equal(designs.length,4);
  assert.equal(price,10);
  assert.equal(slots,12);
  assert.deepEqual(BATCH_COUNTS,[1,5,10]);
  for(let i=0;i<slots;i++){
    const {wallet}=memWallet();
    const g=new Collection(wallet,()=>.999);
    assert(g.buy(i));
    assert.equal(wallet.balance,START-10);
    assert.equal(g.state.sealed.slot,i);
    assert.equal(g.unwrap().id,5);
    assert(!g.buy(slots));
  }
  // 5-box & 10-box batch draws debit exact 50/100元 and unwrap atomically
  const {wallet:w5,store:s5}=memWallet();
  const g5=new Collection(w5,seeded(777));
  assert(!g5.buyMany(3,0));
  assert(g5.buyMany(5,2));
  assert.equal(w5.balance,START-50);
  assert.equal(g5.state.sealed.ids.length,5);
  const w5Loaded = new Wallet(s5);
  const g5Loaded = new Collection(w5Loaded, seeded(778));
  const res5 = g5Loaded.unwrapAll();
  assert.equal(res5.length, 5);
  assert.equal(g5Loaded.ownedTotal(), 5);
  assert(g5Loaded.buyMany(10, 4));
  assert.equal(w5Loaded.balance, START - 150);
  const res10 = g5Loaded.unwrapAll();
  assert.equal(res10.length, 10);
  assert.equal(g5Loaded.ownedTotal(), 15);
});

test('all eight printed games pay exactly what is on the revealed face',()=>{
  const booth=new LotteryBooth(seeded(1839));
  for(const {id} of DESIGNS) for(let n=0;n<180;n++) {
    const t=booth.generateTicket(id);
    const cells=t.cells;
    const sum=fn=>cells.reduce((total,c)=>total+(fn(c)?c.prize:0),0);
    const onFace={
      lucky20:()=>sum(c=>c.bonus||t.luckyNumbers.includes(c.num)),
      goose50:()=>sum(c=>c.symbol==='金鹅'),
      gold100:()=>sum(c=>new Set(c.symbol).size===1),
      grand200:()=>sum(c=>parseInt(c.symbol)>t.king),
      star20:()=>[0,3].reduce((a,i)=>a+(cells.slice(i,i+3).every(c=>c.symbol==='★')?parseInt(cells[i+2].caption):0),0),
      cat50:()=>cells.reduce((a,c)=>a+(parseInt(c.symbol.split('×')[1])||0)*parseInt(c.caption),0),
      gem100:()=>cells.reduce((a,c,i)=>a+(cells.slice(0,i).some(d=>d.symbol===c.symbol)?parseInt(c.caption):0),0),
      dragon200:()=>cells.filter(c=>c.symbol==='龙珠').length===3?t.treasure:0
    }[id]();
    assert.equal(onFace,t.totalWin,id);
    booth.load({ticket:t});
    for(const c of cells) if(c.group && c.match) booth.scratchCell(c.id);
    assert.equal(booth.pending,0);
    const restored=new LotteryBooth();
    restored.load(JSON.parse(JSON.stringify(booth.snapshot())));
    assert.equal(restored.revealBatch().newlyWon,onFace);
    assert.equal(restored.pending,onFace);
    assert.equal(restored.revealBatch().newlyWon,0);
  }
});

const pins = require('../Source/js/pinball.js');

test('pinball: exact 5元/shot pricing, 4 multiplier tiers (1x/2x/5x/10x), and 10x sequential 1->10 single light', () => {
  assert.equal(pins.SHOT_PRICE, 5);
  assert.deepEqual(pins.PACKS, [1, 5, 10, 20]);
  assert.equal(pins.packCost(1), 5);
  assert.equal(pins.packCost(5), 25);
  assert.equal(pins.packCost(10), 50);
  assert.equal(pins.packCost(20), 100);
  assert.equal(pins.SLOTS, 10);
  assert.deepEqual(
    pins.MODES.map(m => [m.mult, m.litCount, m.prize, m.sequential]),
    [
      [1, 5, 5, false],
      [2, 3, 20, false],
      [5, 1, 50, false],
      [10, 1, 100, true]
    ]
  );

  const g = new pins.PinballGame(seeded(20270505));
  // 1x: 5 distinct random lit slots
  g.selectMode(0);
  assert.equal(g.litSlots.size, 5);
  // 2x: 3 distinct random lit slots
  g.selectMode(1);
  assert.equal(g.litSlots.size, 3);
  // 5x: 1 random lit slot
  g.selectMode(2);
  assert.equal(g.litSlots.size, 1);
  // 10x: strictly ONE light stepping sequentially left-to-right (0 -> 1 -> ... -> 9 -> 0)
  g.selectMode(3);
  assert.equal(g.litSlots.size, 1);
  assert.equal(g.seqIndex, 0);
  assert.equal(g.isSlotLit(0), true);
  for (let expectSlot = 1; expectSlot <= pins.SLOTS; expectSlot++) {
    for (let k = 0; k < 4; k++) g.step(pins.SEQ_INTERVAL / 4);
    const wrapped = expectSlot % pins.SLOTS;
    assert.equal(g.seqIndex, wrapped, 'expected sequential single light at slot ' + wrapped);
    assert.equal(g.litSlots.size, 1);
    for (let s = 0; s < pins.SLOTS; s++) {
      assert.equal(g.isSlotLit(s), s === wrapped);
    }
  }
});

test('pinball: every pull lands cleanly in 1..10, pays exact cash reward (5/20/50/100元), and resetAll clears remaining marbles on leave', () => {
  const g = new pins.PinballGame(seeded(20270808));
  assert.throws(() => g.addPack(3), RangeError);
  g.addPack(20); // 20 marbles = 100元
  assert.equal(g.marbles, 20);
  assert.equal(g.cost, 100);

  let totalWon = 0, hits = 0, misses = 0;
  for (let shot = 0; shot < 18; shot++) {
    const modeIdx = shot % pins.MODES.length;
    g.selectMode(modeIdx);
    const beforeMarbles = g.marbles;
    const expectedPrize = pins.MODES[modeIdx].prize;
    const power = 0.08 + (shot % 9) * 0.11; // includes gentle 0.08 pull -> NO rollback!
    assert(g.launch(power));
    let landed = null;
    for (let f = 0; f < 600 && g.phase === 'flying'; f++) {
      g.step(1 / 60, (t, info) => { if (t === 'land') landed = info; });
    }
    assert.equal(g.phase, 'idle');
    assert(landed, 'shot ' + shot + ' must land cleanly');
    assert(landed.slot >= 0 && landed.slot < pins.SLOTS);
    assert.equal(g.marbles, beforeMarbles - 1, 'every shot consumes 1 marble');
    if (landed.lit) {
      hits++;
      assert.equal(landed.prize, expectedPrize);
      totalWon += expectedPrize;
    } else {
      misses++;
      assert.equal(landed.prize, 0);
    }
    assert.equal(g.won, totalWon);
  }
  assert(hits > 0 && misses > 0);
  assert(g.marbles > 0);

  // Leaving the stall resets immediately without keeping leftover marbles
  const { wallet } = memWallet();
  wallet.save('pinball', g.serialize());
  assert(wallet.stalls.pinball.marbles > 0);
  wallet.save('pinball', null);
  g.resetAll();
  assert.equal(g.marbles, 0);
  assert.equal(g.serialize(), null);
  assert.equal(wallet.stalls.pinball, null);
});
