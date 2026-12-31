// Mailbox & Developer Mode UI controller (instant local push, cross-tab sync, gift codes/links).
(() => {
  'use strict';

  const DEV_REMEMBER_KEY = 'xiaojishi.dev.remember.v1';
  const DEV_SESSION_KEY = 'xiaojishi.dev.unlocked.v1';
  const PAGES_FALLBACK_URL = 'https://ycn0312y.github.io/AI-Project/XiaoJiShi/';

  function initMailAndDev(app, hooks = {}) {
    if (!window.StreetMail || !app?.wallet) return;
    const {
      Mailbox, MAIL_KEY, DEFAULT_SENDER, DEFAULT_TITLE, DEFAULT_BODY,
      encodeGiftCode, extractGiftCode, verifyPasscode
    } = window.StreetMail;

    const el = id => document.getElementById(id);
    const mailBtn = el('marketMail');
    const mailBadge = el('mailBadge');
    const devBtn = el('marketDev');
    const marketTitle = el('marketTitle');

    const mailToast = el('mailToast');
    const mailToastText = el('mailToastText');

    const mailPanel = el('mailPanel');
    const mailSummary = el('mailSummary');
    const giftInput = el('giftInput');
    const giftRedeemBtn = el('giftRedeem');
    const mailNotice = el('mailNotice');
    const mailClaimAllBtn = el('mailClaimAll');
    const mailClearBtn = el('mailClear');
    const mailList = el('mailList');
    const mailPanelClose = el('mailPanelClose');

    const devPanel = el('devPanel');
    const devAuthView = el('devAuthView');
    const devPassInput = el('devPassInput');
    const devAuthErr = el('devAuthErr');
    const devAuthClose = el('devAuthClose');

    const devMainView = el('devMainView');
    const devCurCoins = el('devCurCoins');
    const devUnread = el('devUnread');
    const devLockBtn = el('devLockBtn');
    const devPresets = el('devPresets');
    const devAmount = el('devAmount');
    const devSender = el('devSender');
    const devTitle = el('devTitle');
    const devBody = el('devBody');
    const devSendLocalBtn = el('devSendLocal');
    const devGenGiftBtn = el('devGenGift');
    const devNotice = el('devNotice');
    const devNoticeText = el('devNoticeText');
    const devOpenMailQuick = el('devOpenMailQuick');
    const devGiftResult = el('devGiftResult');
    const devGiftCodeOut = el('devGiftCodeOut');
    const devGiftLinkOut = el('devGiftLinkOut');
    const devCopyCodeBtn = el('devCopyCode');
    const devCopyLinkBtn = el('devCopyLink');
    const devCopyShareBtn = el('devCopyShare');
    const devSetBalInput = el('devSetBalInput');
    const devSetBalBtn = el('devSetBalBtn');
    const devResetBalBtn = el('devResetBalBtn');
    const devRemember = el('devRemember');
    const devPanelClose = el('devPanelClose');

    const mailbox = new Mailbox({
      getItem: k => { try { return localStorage.getItem(k); } catch { return null; } },
      setItem: (k, v) => { try { localStorage.setItem(k, v); } catch {} }
    });

    let toastTimer = null;
    let lastGenerated = null;
    let devUnlocked = false;
    try {
      devUnlocked = localStorage.getItem(DEV_REMEMBER_KEY) === '1'
        || sessionStorage.getItem(DEV_SESSION_KEY) === '1';
      devRemember.checked = localStorage.getItem(DEV_REMEMBER_KEY) !== '0';
    } catch { devUnlocked = false; }

    function formatTime(ts) {
      try {
        const d = new Date(ts);
        const pad = n => String(n).padStart(2, '0');
        return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
      } catch {
        return '刚刚';
      }
    }

    function showToast(text, duration = 4800) {
      mailToastText.textContent = text;
      mailToast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { mailToast.hidden = true; }, duration);
    }

    function setMailNotice(msg, isError = false) {
      if (!msg) { mailNotice.hidden = true; return; }
      mailNotice.textContent = msg;
      mailNotice.classList.toggle('err', isError);
      mailNotice.hidden = false;
    }

    function setDevNotice(msg, isError = false, showMailJump = false) {
      if (!msg) { devNotice.hidden = true; return; }
      devNoticeText.textContent = msg;
      devNotice.classList.toggle('err', isError);
      devOpenMailQuick.hidden = !showMailJump;
      devNotice.hidden = false;
    }

    function syncBadges() {
      const unread = mailbox.unreadCount;
      if (unread > 0) {
        mailBadge.textContent = unread > 99 ? '99+' : String(unread);
        mailBadge.hidden = false;
        mailBtn.classList.add('has-mail');
      } else {
        mailBadge.hidden = true;
        mailBtn.classList.remove('has-mail');
      }
      devBtn.hidden = !devUnlocked;
      devCurCoins.textContent = String(app.wallet.balance);
      devUnread.textContent = String(unread);
    }

    function renderMailList() {
      const unread = mailbox.unreadCount;
      const pendingAmt = mailbox.unclaimedAmount;
      mailSummary.textContent = unread > 0
        ? '未领 ' + unread + ' 封 · 共 ' + pendingAmt + ' 元'
        : '暂无未领邮件';

      mailClaimAllBtn.disabled = unread === 0;
      mailClaimAllBtn.textContent = unread > 0
        ? '一键全部领取（+' + pendingAmt + '元）'
        : '一键全部领取';
      mailClearBtn.disabled = !mailbox.mails.some(m => m.claimed);

      mailList.innerHTML = '';
      if (!mailbox.mails.length) {
        const empty = document.createElement('div');
        empty.className = 'mail-empty';
        empty.textContent = '邮箱空空的，等待开发者发零花钱~\n也可以在上方粘贴发钱口令（XJS-...）立即领取！';
        mailList.appendChild(empty);
        return;
      }

      for (const m of mailbox.mails) {
        const card = document.createElement('article');
        card.className = 'mail-item' + (m.claimed ? ' claimed' : '');
        card.setAttribute('role', 'listitem');

        const top = document.createElement('div');
        top.className = 'mail-item-top';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'mail-item-title';
        if (!m.claimed) {
          const dot = document.createElement('span');
          dot.className = 'mail-dot';
          titleWrap.appendChild(dot);
        }
        const titleTxt = document.createElement('span');
        titleTxt.textContent = m.title;
        titleWrap.appendChild(titleTxt);

        const timeEl = document.createElement('span');
        timeEl.className = 'mail-time';
        timeEl.textContent = formatTime(m.createdAt);
        top.append(titleWrap, timeEl);

        const meta = document.createElement('div');
        meta.className = 'mail-item-meta';
        meta.textContent = '来自：' + m.sender + (m.source === 'gift' ? ' · 口令礼金' : ' · 开发者直发');

        const bodyEl = document.createElement('p');
        bodyEl.className = 'mail-item-body';
        bodyEl.textContent = m.body;

        const foot = document.createElement('div');
        foot.className = 'mail-item-foot';

        const amt = document.createElement('span');
        amt.className = 'mail-amount';
        amt.innerHTML = '<svg aria-hidden="true"><use href="#coin"/></svg><span>+' + m.amount + ' 元</span>';

        if (m.claimed) {
          const tag = document.createElement('span');
          tag.className = 'mail-claimed-tag';
          tag.textContent = '已领取 ✓';
          foot.append(amt, tag);
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mini-btn primary';
          btn.textContent = '立即领取';
          btn.onclick = () => claimSingle(m.id);
          foot.append(amt, btn);
        }

        card.append(top, meta, bodyEl, foot);
        mailList.appendChild(card);
      }
    }

    function claimSingle(id) {
      app.sounds.unlock();
      const res = mailbox.claim(id, app.wallet);
      if (!res.ok) {
        setMailNotice(res.error || '领取失败', true);
        return;
      }
      app.sounds.play('win');
      app.syncAllHud?.(true);
      syncBadges();
      renderMailList();
      setMailNotice('领取成功！+' + res.amount + ' 元已存入钱包（当前余额 ' + app.wallet.balance + ' 元）', false);
    }

    function openMailPanel(initialNotice = '', isError = false) {
      hooks.clearInputs?.();
      if (devPanel.open) devPanel.close();
      mailToast.hidden = true;
      mailbox.reload();
      syncBadges();
      renderMailList();
      setMailNotice(initialNotice, isError);
      if (!mailPanel.open) mailPanel.showModal();
    }

    function closeMailPanel() {
      if (mailPanel.open) mailPanel.close();
      hooks.focusMarket?.();
    }

    function syncDevView() {
      devAuthView.hidden = devUnlocked;
      devMainView.hidden = !devUnlocked;
      devAuthErr.hidden = true;
      syncBadges();
    }

    function openDevPanel() {
      hooks.clearInputs?.();
      if (mailPanel.open) mailPanel.close();
      syncDevView();
      setDevNotice('');
      if (!devPanel.open) devPanel.showModal();
      if (!devUnlocked) {
        devPassInput.value = '';
        setTimeout(() => devPassInput.focus(), 40);
      }
    }

    function closeDevPanel() {
      if (devPanel.open) devPanel.close();
      hooks.focusMarket?.();
    }

    function persistDevUnlock(unlocked) {
      devUnlocked = unlocked;
      try {
        if (unlocked) {
          sessionStorage.setItem(DEV_SESSION_KEY, '1');
          localStorage.setItem(DEV_REMEMBER_KEY, devRemember.checked ? '1' : '0');
        } else {
          sessionStorage.removeItem(DEV_SESSION_KEY);
          localStorage.setItem(DEV_REMEMBER_KEY, '0');
        }
      } catch {}
      syncDevView();
    }

    function readDevForm() {
      const amount = Number(devAmount.value);
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > window.StreetMail.MAX_AMOUNT) {
        setDevNotice('请输入 1 ~ ' + window.StreetMail.MAX_AMOUNT + ' 之间的整数金额', true);
        devAmount.focus();
        return null;
      }
      return {
        amount,
        sender: devSender.value.trim() || DEFAULT_SENDER,
        title: devTitle.value.trim() || DEFAULT_TITLE,
        body: devBody.value.trim() || DEFAULT_BODY
      };
    }

    function buildGiftUrl(code) {
      if (/^https?:$/i.test(location.protocol)) {
        const u = new URL(location.href);
        u.search = '?gift=' + encodeURIComponent(code);
        u.hash = '';
        return u.toString();
      }
      return PAGES_FALLBACK_URL + '?gift=' + encodeURIComponent(code);
    }

    async function copyText(text, label) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          setDevNotice('已复制' + label + '！直接发给朋友即可领取', false);
          return;
        }
      } catch {}
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setDevNotice('已复制' + label + '！直接发给朋友即可领取', false);
      } catch {
        setDevNotice('请长按或全选输入框手动复制' + label, true);
      } finally {
        ta.remove();
      }
    }

    function highlightPreset(val) {
      for (const btn of devPresets.querySelectorAll('.preset-chip')) {
        btn.classList.toggle('active', Number(btn.dataset.amt) === Number(val));
      }
    }

    // Prevent keystrokes inside mail/dev dialogs from triggering game shortcuts
    for (const dlg of [mailPanel, devPanel]) {
      dlg.addEventListener('keydown', e => {
        if (e.key !== 'Escape') e.stopPropagation();
      });
      dlg.addEventListener('cancel', () => hooks.focusMarket?.());
    }

    // Mailbox button & toast
    mailBtn.onclick = () => {
      app.sounds.unlock();
      app.sounds.play('click');
      openMailPanel();
    };
    mailToast.onclick = () => {
      app.sounds.unlock();
      app.sounds.play('click');
      openMailPanel();
    };
    mailPanelClose.onclick = () => {
      app.sounds.unlock();
      app.sounds.play('click');
      closeMailPanel();
    };

    giftRedeemBtn.onclick = () => {
      app.sounds.unlock();
      const raw = giftInput.value.trim();
      if (!raw) {
        setMailNotice('请先粘贴发钱口令或链接', true);
        giftInput.focus();
        return;
      }
      const res = mailbox.redeemCode(raw);
      if (!res.ok) {
        setMailNotice(res.error || '口令无效', true);
        return;
      }
      giftInput.value = '';
      app.sounds.play('mail');
      syncBadges();
      renderMailList();
      setMailNotice('口令兑换成功！新邮件「' + res.mail.title + '（+' + res.mail.amount + '元）」已送达，快点领取吧！', false);
    };
    giftInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); giftRedeemBtn.click(); }
    });

    mailClaimAllBtn.onclick = () => {
      app.sounds.unlock();
      const res = mailbox.claimAll(app.wallet);
      if (!res.ok) return;
      app.sounds.play('win');
      app.syncAllHud?.(true);
      syncBadges();
      renderMailList();
      setMailNotice('已全部领取 ' + res.count + ' 封邮件，共 +' + res.totalAmount + ' 元到账！', false);
    };

    mailClearBtn.onclick = () => {
      app.sounds.unlock();
      const n = mailbox.clearClaimed();
      if (n > 0) {
        app.sounds.play('click');
        renderMailList();
        setMailNotice('已清理 ' + n + ' 封已领取邮件', false);
      }
    };

    // Secret 5-tap trigger on 小集市 title signboard + Ctrl+Shift+D shortcut
    let tapCount = 0;
    let tapResetTimer = null;
    let hintRestoreText = null;
    let hintRestoreTimer = null;
    const marketHintEl = el('marketHint');
    function restoreMarketHint() {
      if (marketHintEl && hintRestoreText !== null) {
        marketHintEl.textContent = hintRestoreText;
        hintRestoreText = null;
      }
    }
    if (marketTitle) {
      marketTitle.addEventListener('click', () => {
        tapCount++;
        clearTimeout(tapResetTimer);
        tapResetTimer = setTimeout(() => { tapCount = 0; }, 2200);
        if (tapCount >= 3 && tapCount < 5 && !devUnlocked && marketHintEl) {
          if (hintRestoreText === null) hintRestoreText = marketHintEl.textContent;
          marketHintEl.textContent = '再点 ' + (5 - tapCount) + ' 次「小集市」招牌进入开发者模式';
          marketHintEl.classList.remove('quiet');
          clearTimeout(hintRestoreTimer);
          hintRestoreTimer = setTimeout(restoreMarketHint, 2000);
        } else if (tapCount >= 5) {
          tapCount = 0;
          clearTimeout(hintRestoreTimer);
          restoreMarketHint();
          app.sounds.unlock();
          app.sounds.play('click');
          openDevPanel();
        }
      });
    }

    devBtn.onclick = () => {
      app.sounds.unlock();
      app.sounds.play('click');
      openDevPanel();
    };

    window.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyD') {
        e.preventDefault();
        app.sounds.unlock();
        app.sounds.play('click');
        openDevPanel();
      }
    });

    // Dev unlock form
    devAuthView.addEventListener('submit', e => {
      e.preventDefault();
      app.sounds.unlock();
      if (verifyPasscode(devPassInput.value)) {
        app.sounds.play('win');
        persistDevUnlock(true);
        setDevNotice('开发者模式已解锁！现在可以直接发钱到邮箱或生成发钱口令。', false);
      } else {
        devAuthErr.textContent = '口令不对，默认口令是 8888';
        devAuthErr.hidden = false;
        devPassInput.select();
      }
    });
    devAuthClose.onclick = () => { app.sounds.play('click'); closeDevPanel(); };
    devPanelClose.onclick = () => { app.sounds.play('click'); closeDevPanel(); };
    devLockBtn.onclick = () => {
      app.sounds.unlock();
      app.sounds.play('click');
      persistDevUnlock(false);
      closeDevPanel();
    };
    devRemember.onchange = () => {
      try { localStorage.setItem(DEV_REMEMBER_KEY, devRemember.checked ? '1' : '0'); } catch {}
    };

    // Preset chips
    devPresets.addEventListener('click', e => {
      const btn = e.target.closest('.preset-chip');
      if (!btn) return;
      app.sounds.unlock();
      app.sounds.play('click');
      devAmount.value = btn.dataset.amt;
      highlightPreset(btn.dataset.amt);
    });
    devAmount.addEventListener('input', () => highlightPreset(devAmount.value));
    highlightPreset(devAmount.value);

    // Core action 1: Instant local mailbox push!
    devSendLocalBtn.onclick = () => {
      app.sounds.unlock();
      const form = readDevForm();
      if (!form) return;
      const res = mailbox.sendMail({ ...form, source: 'dev' });
      if (!res.ok) {
        setDevNotice(res.error || '发送失败', true);
        return;
      }
      app.sounds.play('mail');
      syncBadges();
      setDevNotice('已发送「' + res.mail.title + '（+' + res.mail.amount + '元）」到本机邮箱，立马就能领！', false, true);
      showToast('收到新邮件：' + res.mail.title + '（+' + res.mail.amount + '元）');
    };

    devOpenMailQuick.onclick = () => {
      app.sounds.unlock();
      app.sounds.play('click');
      openMailPanel();
    };

    // Core action 2: Generate anti-tamper one-time gift code + link for friends!
    devGenGiftBtn.onclick = () => {
      app.sounds.unlock();
      const form = readDevForm();
      if (!form) return;
      const code = encodeGiftCode(form);
      if (!code) {
        setDevNotice('生成口令失败，请检查金额', true);
        return;
      }
      const link = buildGiftUrl(code);
      lastGenerated = { ...form, code, link };
      devGiftCodeOut.value = code;
      devGiftLinkOut.value = link;
      devGiftResult.hidden = false;
      app.sounds.play('click');
      setDevNotice('已生成 +' + form.amount + ' 元专属发钱口令与链接（每人每码仅限领一次）', false);
    };

    devCopyCodeBtn.onclick = () => lastGenerated && copyText(lastGenerated.code, '发钱口令');
    devCopyLinkBtn.onclick = () => lastGenerated && copyText(lastGenerated.link, '专属发钱链接');
    devCopyShareBtn.onclick = () => {
      if (!lastGenerated) return;
      const msg = '【小集市发钱啦】' + lastGenerated.title + '（+' + lastGenerated.amount + '元）\n'
        + lastGenerated.body + '\n'
        + '点击链接直接进邮箱领取：' + lastGenerated.link + '\n'
        + '或复制口令到游戏邮箱兑领：' + lastGenerated.code;
      copyText(msg, '发钱分享文案');
    };

    // Convenience balance adjusters
    devSetBalBtn.onclick = () => {
      app.sounds.unlock();
      const v = Number(devSetBalInput.value);
      if (!Number.isSafeInteger(v) || v < 0 || v > window.StreetMail.MAX_AMOUNT) {
        setDevNotice('请输入 0 ~ ' + window.StreetMail.MAX_AMOUNT + ' 之间的整数余额', true);
        return;
      }
      app.wallet.setBalance(v);
      app.sounds.play('win');
      app.syncAllHud?.(true);
      syncBadges();
      devSetBalInput.value = '';
      setDevNotice('当前钱包余额已直接调整为 ' + v + ' 元', false);
    };

    devResetBalBtn.onclick = () => {
      app.sounds.unlock();
      app.wallet.setBalance(StreetFair.START);
      app.sounds.play('click');
      app.syncAllHud?.(true);
      syncBadges();
      setDevNotice('余额已重置为初始 ' + StreetFair.START + ' 元', false);
    };

    // Real-time cross-tab sync: sending mail in Tab A pops immediately in Tab B!
    window.addEventListener('storage', e => {
      if (e.key === MAIL_KEY) {
        const incoming = mailbox.reload();
        syncBadges();
        if (mailPanel.open) renderMailList();
        if (incoming.length) {
          app.sounds.play('mail');
          const newest = incoming[0];
          const extra = incoming.length > 1 ? ' 等 ' + incoming.length + ' 封' : '';
          showToast('收到新邮件：' + newest.title + '（+' + newest.amount + '元）' + extra);
        }
      } else if (e.key === StreetFair.KEY) {
        app.wallet.reload();
        app.syncAllHud?.(true);
        syncBadges();
      }
    });

    // Boot: auto-redeem ?gift=... or #gift=... and handle ?dev=1 / #dev
    function checkUrlParams() {
      let giftParam = null;
      let wantDev = false;
      try {
        const qs = new URLSearchParams(location.search);
        if (qs.has('gift')) giftParam = qs.get('gift');
        if (qs.get('dev') === '1' || qs.get('dev') === 'true') wantDev = true;
      } catch {}

      const rawHash = location.hash || '';
      if (!giftParam && /gift=/i.test(rawHash)) {
        giftParam = extractGiftCode(rawHash);
      }
      if (/^#dev$/i.test(rawHash)) wantDev = true;

      if (giftParam) {
        const res = mailbox.redeemCode(giftParam);
        try {
          const clean = new URL(location.href);
          clean.searchParams.delete('gift');
          if (/gift=/i.test(clean.hash)) clean.hash = '';
          history.replaceState(null, '', clean.toString());
        } catch {}
        syncBadges();
        if (res.ok) {
          showToast('收到专属发钱邮件：' + res.mail.title + '（+' + res.mail.amount + '元）', 6500);
        } else if (res.reason === 'duplicate') {
          showToast('该发钱链接已领过，可打开邮箱查看记录', 3600);
        } else {
          showToast('发钱链接无效或已损坏，请向开发者索取新链接', 4200);
        }
      }

      if (wantDev) {
        try {
          const clean = new URL(location.href);
          clean.searchParams.delete('dev');
          if (/^#dev$/i.test(clean.hash)) clean.hash = '';
          history.replaceState(null, '', clean.toString());
        } catch {}
        setTimeout(() => openDevPanel(), 120);
      }
    }

    syncBadges();
    checkUrlParams();

    // Expose cleanly for debugging & automated browser verification
    app.mailbox = mailbox;
    app.openMail = openMailPanel;
    app.openDev = openDevPanel;
  }

  window.initMailAndDev = initMailAndDev;
})();
