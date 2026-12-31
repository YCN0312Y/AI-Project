// Player-only mailbox & gift-code redemption engine for XiaoJiShi.
// Contains no developer mode or gift-code minting UI/API.
(function (root) {
  'use strict';

  const MAIL_KEY = 'xiaojishi.mail.v1';
  const MAX_AMOUNT = 99999999;
  const MAX_MAILS = 60;
  const MAX_REDEEMED = 400;
  const CODE_PREFIX = 'XJS-';
  const SIG_SALT = 'XiaoJiShi.MailGift.v1#2027';
  const DEFAULT_SENDER = '小集市';
  const DEFAULT_TITLE = '集市礼金邮件';
  const DEFAULT_BODY = '送上集市零花钱，祝你玩得开心！';

  function cleanText(raw, fallback, maxLen) {
    const s = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (!s) return fallback;
    return s.slice(0, maxLen);
  }

  function validAmount(v) {
    return Number.isSafeInteger(v) && v >= 1 && v <= MAX_AMOUNT;
  }

  function base64UrlToUtf8(b64url) {
    if (!/^[A-Za-z0-9_-]+$/.test(b64url)) return null;
    const pad = b64url.length % 4 ? '='.repeat(4 - (b64url.length % 4)) : '';
    const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + pad;
    try {
      let bytes;
      if (typeof atob === 'function') {
        const bin = atob(b64);
        bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      } else {
        bytes = Uint8Array.from(Buffer.from(b64, 'base64'));
      }
      if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      }
      return Buffer.from(bytes).toString('utf8');
    } catch {
      return null;
    }
  }

  function verifySignature(encoded, sig) {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    const text = SIG_SALT + '|' + encoded;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (c + i * 31) & 0xff;
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
      h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
    }
    const expected = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
    return expected === String(sig ?? '').toLowerCase();
  }

  function extractGiftCode(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return null;
    const direct = text.match(/XJS-[A-Za-z0-9_-]+\.[0-9a-fA-F]{8}/);
    if (direct) return direct[0];
    try {
      const decoded = decodeURIComponent(text);
      const match = decoded.match(/XJS-[A-Za-z0-9_-]+\.[0-9a-fA-F]{8}/);
      if (match) return match[0];
    } catch { /* ignore invalid percent encoding */ }
    return null;
  }

  function decodeGiftCode(raw) {
    const token = extractGiftCode(raw);
    if (!token) return { ok: false, reason: 'format', error: '口令格式不对，请粘贴完整的 XJS- 开头口令或链接' };
    const body = token.slice(CODE_PREFIX.length);
    const dot = body.lastIndexOf('.');
    if (dot <= 0) return { ok: false, reason: 'format', error: '口令格式无效' };
    const encoded = body.slice(0, dot);
    const sig = body.slice(dot + 1);
    if (!verifySignature(encoded, sig)) {
      return { ok: false, reason: 'signature', error: '口令校验未通过，请确认没有漏字或被修改' };
    }
    const json = base64UrlToUtf8(encoded);
    if (!json) return { ok: false, reason: 'corrupt', error: '口令解码失败' };
    let data;
    try { data = JSON.parse(json); } catch { return { ok: false, reason: 'corrupt', error: '口令数据损坏' }; }
    const amount = Number(data?.a);
    const id = cleanText(data?.i, '', 36);
    if (!id || !validAmount(amount)) {
      return { ok: false, reason: 'invalid', error: '口令金额或编号无效' };
    }
    return {
      ok: true,
      token,
      gift: {
        id,
        amount,
        title: cleanText(data.t, DEFAULT_TITLE, 24),
        body: cleanText(data.b, DEFAULT_BODY, 120),
        sender: cleanText(data.s, DEFAULT_SENDER, 16),
        createdAt: Number.isFinite(data.ts) ? data.ts * 1000 : Date.now()
      }
    };
  }

  function normalizeMail(m) {
    if (!m || typeof m !== 'object') return null;
    const id = cleanText(m.id, '', 48);
    const amount = Number(m.amount);
    if (!id || !validAmount(amount)) return null;
    return {
      id,
      title: cleanText(m.title, DEFAULT_TITLE, 24),
      sender: cleanText(m.sender, DEFAULT_SENDER, 16),
      body: cleanText(m.body, DEFAULT_BODY, 120),
      amount,
      createdAt: Number.isFinite(m.createdAt) ? m.createdAt : Date.now(),
      claimed: Boolean(m.claimed),
      claimedAt: m.claimed && Number.isFinite(m.claimedAt) ? m.claimedAt : null,
      source: m.source === 'gift' ? 'gift' : 'mail'
    };
  }

  class Mailbox {
    constructor(storage, clock = () => Date.now()) {
      this.storage = storage;
      this.clock = clock;
      this.mails = [];
      this.redeemedIds = [];
      this.reload();
    }

    reload() {
      const prevIds = new Set(this.mails.map(m => m.id));
      let loadedMails = [];
      let loadedRedeemed = [];
      try {
        const raw = this.storage?.getItem?.(MAIL_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed?.mails)) {
            const seen = new Set();
            for (const item of parsed.mails) {
              const nm = normalizeMail(item);
              if (nm && !seen.has(nm.id)) {
                seen.add(nm.id);
                loadedMails.push(nm);
              }
            }
          }
          if (Array.isArray(parsed?.redeemedIds)) {
            loadedRedeemed = [...new Set(parsed.redeemedIds.filter(x => typeof x === 'string' && x.length > 0))]
              .slice(-MAX_REDEEMED);
          }
        }
      } catch { /* Private browsing falls back cleanly. */ }
      this.mails = loadedMails;
      this.redeemedIds = loadedRedeemed;
      return this.mails.filter(m => !prevIds.has(m.id) && !m.claimed);
    }

    persist() {
      try {
        this.storage?.setItem?.(MAIL_KEY, JSON.stringify({
          mails: this.mails,
          redeemedIds: this.redeemedIds
        }));
      } catch { /* Storage unavailable */ }
    }

    get unreadCount() {
      let n = 0;
      for (const m of this.mails) if (!m.claimed) n++;
      return n;
    }

    get unclaimedAmount() {
      let sum = 0;
      for (const m of this.mails) if (!m.claimed) sum += m.amount;
      return sum;
    }

    pruneHistory() {
      while (this.mails.length > MAX_MAILS) {
        let dropIdx = -1;
        for (let i = this.mails.length - 1; i >= 0; i--) {
          if (this.mails[i].claimed) { dropIdx = i; break; }
        }
        if (dropIdx < 0) break;
        this.mails.splice(dropIdx, 1);
      }
    }

    redeemCode(rawInput) {
      const parsed = decodeGiftCode(rawInput);
      if (!parsed.ok) return parsed;
      const { gift } = parsed;
      if (this.redeemedIds.includes(gift.id) || this.mails.some(m => m.id === gift.id)) {
        return { ok: false, reason: 'duplicate', error: '这个礼金口令已经领过啦，不能重复领取哦' };
      }
      const mail = {
        id: gift.id,
        title: gift.title,
        sender: gift.sender,
        body: gift.body,
        amount: gift.amount,
        createdAt: this.clock(),
        claimed: false,
        claimedAt: null,
        source: 'gift'
      };
      this.mails.unshift(mail);
      this.redeemedIds.push(gift.id);
      if (this.redeemedIds.length > MAX_REDEEMED) {
        this.redeemedIds = this.redeemedIds.slice(-MAX_REDEEMED);
      }
      this.pruneHistory();
      this.persist();
      return { ok: true, mail };
    }

    claim(mailId, wallet) {
      const mail = this.mails.find(m => m.id === mailId);
      if (!mail) return { ok: false, reason: 'missing', error: '未找到这封邮件' };
      if (mail.claimed) return { ok: false, reason: 'claimed', error: '这封邮件已经领过啦' };
      if (!wallet?.credit?.(mail.amount)) {
        return { ok: false, reason: 'wallet', error: '钱包入账失败' };
      }
      mail.claimed = true;
      mail.claimedAt = this.clock();
      this.persist();
      return { ok: true, amount: mail.amount, mail };
    }

    claimAll(wallet) {
      const pending = this.mails.filter(m => !m.claimed);
      if (!pending.length) return { ok: false, count: 0, totalAmount: 0 };
      const totalAmount = pending.reduce((sum, m) => sum + m.amount, 0);
      if (!wallet?.credit?.(totalAmount)) {
        return { ok: false, count: 0, totalAmount: 0, error: '钱包入账失败' };
      }
      const now = this.clock();
      for (const m of pending) {
        m.claimed = true;
        m.claimedAt = now;
      }
      this.persist();
      return { ok: true, count: pending.length, totalAmount };
    }

    clearClaimed() {
      const before = this.mails.length;
      this.mails = this.mails.filter(m => !m.claimed);
      const removed = before - this.mails.length;
      if (removed > 0) this.persist();
      return removed;
    }
  }

  const api = {
    Mailbox,
    MAIL_KEY,
    MAX_AMOUNT,
    decodeGiftCode,
    extractGiftCode
  };

  if (typeof module !== 'undefined') module.exports = api;
  else root.StreetMail = api;
})(globalThis);
