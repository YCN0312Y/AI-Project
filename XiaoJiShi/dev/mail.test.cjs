const test = require('node:test');
const assert = require('node:assert/strict');
const { Wallet } = require('../Source/js/wallet.js');
const {
  Mailbox,
  DEV_PASSCODE,
  encodeGiftCode,
  decodeGiftCode,
  extractGiftCode,
  verifyPasscode
} = require('../Source/js/mail.js');

function memStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    map
  };
}

test('wallet credit, setBalance, and reload preserve active stall saves', () => {
  const store = memStorage();
  const w = new Wallet(store);
  assert.equal(w.balance, 100);
  assert(w.buy('goose', 20, { total: 20, remaining: 15, score: 0 }));
  assert.equal(w.balance, 80);

  assert.equal(w.credit(0), false);
  assert.equal(w.credit(-50), false);
  assert.equal(w.credit(12.5), false);
  assert.equal(w.credit(500), true);
  assert.equal(w.balance, 580);
  assert.deepEqual(w.stalls.goose, { total: 20, remaining: 15, score: 0 });

  const w2 = new Wallet(store);
  assert.equal(w2.balance, 580);
  assert.equal(w2.setBalance(999), true);
  assert.equal(w2.setBalance(-1), false);
  assert.equal(w.reload(), true);
  assert.equal(w.balance, 999);
  assert.deepEqual(w.stalls.goose, { total: 20, remaining: 15, score: 0 });
});

test('mailbox send, single claim, claimAll, clearClaimed, and anti-double-claim', () => {
  const store = memStorage();
  const wallet = new Wallet(store);
  let now = 1798735000000;
  const box = new Mailbox(store, () => (now += 1000), () => 0.25);

  assert.equal(box.unreadCount, 0);
  assert.equal(box.sendMail({ amount: 0 }).ok, false);
  assert.equal(box.sendMail({ amount: -10 }).ok, false);

  const r1 = box.sendMail({ amount: 300, title: '春节红包', body: '祝发财！', sender: '大老板' });
  assert.equal(r1.ok, true);
  assert.equal(box.unreadCount, 1);
  assert.equal(box.unclaimedAmount, 300);

  const r2 = box.sendMail({ amount: 700, title: '测试补贴' });
  assert.equal(r2.ok, true);
  assert.equal(box.unreadCount, 2);
  assert.equal(box.unclaimedAmount, 1000);

  // Claim single mail
  const c1 = box.claim(r1.mail.id, wallet);
  assert.equal(c1.ok, true);
  assert.equal(c1.amount, 300);
  assert.equal(wallet.balance, 400);
  assert.equal(box.unreadCount, 1);

  // Double-claim blocked
  const c1Again = box.claim(r1.mail.id, wallet);
  assert.equal(c1Again.ok, false);
  assert.equal(wallet.balance, 400);

  // Send one more and claimAll
  box.sendMail({ amount: 150, title: '彩蛋' });
  const cAll = box.claimAll(wallet);
  assert.equal(cAll.ok, true);
  assert.equal(cAll.count, 2);
  assert.equal(cAll.totalAmount, 850);
  assert.equal(wallet.balance, 1250);
  assert.equal(box.unreadCount, 0);

  // Clear claimed leaves unclaimed intact
  box.sendMail({ amount: 50, title: '留存未领' });
  const removed = box.clearClaimed();
  assert.equal(removed, 3);
  assert.equal(box.mails.length, 1);
  assert.equal(box.mails[0].claimed, false);
  assert.equal(box.mails[0].amount, 50);
});

test('gift code encoding, extraction from URL/chat text, tamper detection, and one-time redeem', () => {
  const code = encodeGiftCode({
    id: 'g_test_001',
    amount: 2000,
    title: '老板发大钱',
    body: '去刮200元大彩票吧！',
    sender: '集市总管'
  }, 1798735000000);
  assert(code && code.startsWith('XJS-'));

  // Extract from plain code, query URL, percent-encoded URL, and chat message
  assert.equal(extractGiftCode(code), code);
  assert.equal(extractGiftCode('https://ycn0312y.github.io/AI-Project/XiaoJiShi/?gift=' + encodeURIComponent(code)), code);
  assert.equal(extractGiftCode('快领钱啦：' + code + ' 哈哈'), code);

  const decoded = decodeGiftCode(code);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.gift.id, 'g_test_001');
  assert.equal(decoded.gift.amount, 2000);
  assert.equal(decoded.gift.title, '老板发大钱');
  assert.equal(decoded.gift.body, '去刮200元大彩票吧！');
  assert.equal(decoded.gift.sender, '集市总管');

  // Tampering with payload or signature fails verification
  const dot = code.lastIndexOf('.');
  const badSig = code.slice(0, dot + 1) + (code.endsWith('0') ? '1' : '0') + code.slice(dot + 2);
  assert.equal(decodeGiftCode(badSig).ok, false);
  assert.equal(decodeGiftCode(badSig).reason, 'signature');

  const tamperedBody = 'XJS-' + (code[4] === 'A' ? 'B' : 'A') + code.slice(5);
  assert.equal(decodeGiftCode(tamperedBody).ok, false);

  // Redeem once -> arrives in mailbox -> claim -> clear -> re-redeem still blocked!
  const store = memStorage();
  const wallet = new Wallet(store);
  const box = new Mailbox(store);

  const rd1 = box.redeemCode('发给你链接 https://example.com/?gift=' + encodeURIComponent(code));
  assert.equal(rd1.ok, true);
  assert.equal(rd1.mail.amount, 2000);
  assert.equal(rd1.mail.source, 'gift');

  const cl = box.claim(rd1.mail.id, wallet);
  assert.equal(cl.ok, true);
  assert.equal(wallet.balance, 2100);
  box.clearClaimed();
  assert.equal(box.mails.length, 0);

  const rd2 = box.redeemCode(code);
  assert.equal(rd2.ok, false);
  assert.equal(rd2.reason, 'duplicate');
});

test('cross-tab reload detects newly arrived mails and passcode check works', () => {
  const store = memStorage();
  const tabA = new Mailbox(store, () => 1000, () => 0.11);
  const tabB = new Mailbox(store, () => 2000, () => 0.22);

  tabA.sendMail({ amount: 666, title: '跨标签秒到' });
  const incoming = tabB.reload();
  assert.equal(incoming.length, 1);
  assert.equal(incoming[0].amount, 666);
  assert.equal(tabB.unreadCount, 1);

  // Second reload with no changes yields 0 newly arrived mails
  assert.equal(tabB.reload().length, 0);

  assert.equal(verifyPasscode(DEV_PASSCODE), true);
  assert.equal(verifyPasscode(' ' + DEV_PASSCODE + ' '), true);
  assert.equal(verifyPasscode('0000'), false);
});
