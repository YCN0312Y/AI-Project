const test = require('node:test');
const assert = require('node:assert/strict');
const { Wallet } = require('../Source/js/wallet.js');
const mailApi = require('../Source/js/mail.js');
const { Mailbox, MAIL_KEY, decodeGiftCode, extractGiftCode } = mailApi;

// Test-only gift encoder matching the local Developer tool format (not exposed in player Source/)
function testEncodeGift({ id, amount, title = '测试礼金', body = '测试留言', sender = '小集市开发者', ts = 1798735000 }) {
  const payload = { i: id, a: amount, t: title, b: body, s: sender, ts };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const text = 'XiaoJiShi.MailGift.v1#2027|' + encoded;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i * 31) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
  }
  const sig = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  return 'XJS-' + encoded + '.' + sig;
}

function memStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    map
  };
}

test('player modules do not expose any developer mode, passcode, minting, or arbitrary balance API', () => {
  assert.equal(mailApi.DEV_PASSCODE, undefined);
  assert.equal(mailApi.verifyPasscode, undefined);
  assert.equal(mailApi.encodeGiftCode, undefined);
  assert.equal(Mailbox.prototype.sendMail, undefined);
  assert.equal(Wallet.prototype.setBalance, undefined);
});

test('wallet credit and reload preserve active stall saves', () => {
  const store = memStorage();
  const w = new Wallet(store);
  assert.equal(w.balance, 1000);
  assert(w.buy('goose', 20, { total: 20, remaining: 15, score: 0 }));
  assert.equal(w.balance, 980);

  assert.equal(w.credit(0), false);
  assert.equal(w.credit(-50), false);
  assert.equal(w.credit(12.5), false);
  assert.equal(w.credit(500), true);
  assert.equal(w.balance, 1480);
  assert.deepEqual(w.stalls.goose, { total: 20, remaining: 15, score: 0 });

  const w2 = new Wallet(store);
  assert.equal(w2.balance, 1480);
  assert(w2.credit(120));
  assert.equal(w.reload(), true);
  assert.equal(w.balance, 1600);
  assert.deepEqual(w.stalls.goose, { total: 20, remaining: 15, score: 0 });
});

test('gift code extraction, verification, tamper rejection, one-time redeem, claim, claimAll, and clearClaimed', () => {
  const c1 = testEncodeGift({
    id: 'g_pure_001',
    amount: 2000,
    title: '老板发大钱',
    body: '去刮200元大彩票吧！',
    sender: '小集市开发者'
  });
  const c2 = testEncodeGift({ id: 'g_pure_002', amount: 300, title: '春节红包' });
  const c3 = testEncodeGift({ id: 'g_pure_003', amount: 150, title: '彩蛋' });

  // Extract from plain code, query URL, percent-encoded URL, and chat text
  assert.equal(extractGiftCode(c1), c1);
  assert.equal(extractGiftCode('https://ycn0312y.github.io/AI-Project/XiaoJiShi/?gift=' + encodeURIComponent(c1)), c1);
  assert.equal(extractGiftCode('【小集市发钱啦】快领：' + c1 + ' 哈哈'), c1);

  const decoded = decodeGiftCode(c1);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.gift.amount, 2000);
  assert.equal(decoded.gift.title, '老板发大钱');
  assert.equal(decoded.gift.body, '去刮200元大彩票吧！');

  // Tamper check
  const dot = c1.lastIndexOf('.');
  const badSig = c1.slice(0, dot + 1) + (c1.endsWith('0') ? '1' : '0') + c1.slice(dot + 2);
  assert.equal(decodeGiftCode(badSig).ok, false);
  assert.equal(decodeGiftCode(badSig).reason, 'signature');

  const store = memStorage();
  const wallet = new Wallet(store);
  let now = 1798735000000;
  const box = new Mailbox(store, () => (now += 1000));

  const r1 = box.redeemCode('https://example.com/?gift=' + encodeURIComponent(c1));
  assert.equal(r1.ok, true);
  assert.equal(box.unreadCount, 1);
  assert.equal(box.unclaimedAmount, 2000);

  // Claim single mail
  const cl1 = box.claim(r1.mail.id, wallet);
  assert.equal(cl1.ok, true);
  assert.equal(wallet.balance, 3000);
  assert.equal(box.claim(r1.mail.id, wallet).ok, false);

  // Redeem two more and claimAll
  assert.equal(box.redeemCode(c2).ok, true);
  assert.equal(box.redeemCode(c3).ok, true);
  const clAll = box.claimAll(wallet);
  assert.equal(clAll.ok, true);
  assert.equal(clAll.count, 2);
  assert.equal(clAll.totalAmount, 450);
  assert.equal(wallet.balance, 3450);

  // Clear claimed, then ensure c1 STILL cannot be redeemed again!
  assert.equal(box.clearClaimed(), 3);
  assert.equal(box.mails.length, 0);
  const dup = box.redeemCode(c1);
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'duplicate');
});

test('cross-tab reload detects newly delivered mails from local developer console', () => {
  const store = memStorage();
  const box = new Mailbox(store);
  assert.equal(box.unreadCount, 0);

  // Simulate local Developer console writing a mail into shared same-origin localStorage
  store.setItem(MAIL_KEY, JSON.stringify({
    mails: [{
      id: 'm_direct_1',
      title: '本机直发测试',
      sender: '小集市开发者',
      body: '实时到账！',
      amount: 888,
      createdAt: 1798735000000,
      claimed: false,
      claimedAt: null,
      source: 'mail'
    }],
    redeemedIds: []
  }));

  const incoming = box.reload();
  assert.equal(incoming.length, 1);
  assert.equal(incoming[0].amount, 888);
  assert.equal(box.unreadCount, 1);
  assert.equal(box.reload().length, 0);
});
