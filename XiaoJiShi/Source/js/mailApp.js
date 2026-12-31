// Pure player-facing Mailbox UI controller (receives gift links/codes & live local mail sync).
// Zero developer buttons, zero secret triggers, zero minting logic.
(() => {
  'use strict';

  function initPlayerMailbox(app, hooks = {}) {
    if (!window.StreetMail || !app?.wallet) return;
    const { Mailbox, MAIL_KEY, extractGiftCode } = window.StreetMail;

    const el = id => document.getElementById(id);
    const mailBtn = el('marketMail');
    const mailBadge = el('mailBadge');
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

    const mailbox = new Mailbox({
      getItem: k => { try { return localStorage.getItem(k); } catch { return null; } },
      setItem: (k, v) => { try { localStorage.setItem(k, v); } catch {} }
    });

    let toastTimer = null;

    function formatTime(ts) {
      try {
        const d = new Date(ts);
        const pad = n => String(n).padStart(2, '0');
        return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
      } catch {
        return '刚刚';
      }
    }

    function showToast(text, duration = 5200) {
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
        empty.textContent = '邮箱空空的~\n收到礼金口令（XJS-...）后可粘贴到上方立即领取！';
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
        meta.textContent = '来自：' + m.sender;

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

    mailPanel.addEventListener('keydown', e => {
      if (e.key !== 'Escape') e.stopPropagation();
    });
    mailPanel.addEventListener('cancel', () => hooks.focusMarket?.());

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
        setMailNotice('请先粘贴礼金口令或链接', true);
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

    // Instant live sync when local developer tool delivers a mail on the same origin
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

    // Auto-receive gift link (?gift=... or #gift=...)
    function checkGiftUrl() {
      let giftParam = null;
      try {
        const qs = new URLSearchParams(location.search);
        if (qs.has('gift')) giftParam = qs.get('gift');
      } catch {}
      const rawHash = location.hash || '';
      if (!giftParam && /gift=/i.test(rawHash)) {
        giftParam = extractGiftCode(rawHash);
      }
      if (!giftParam) return;

      const res = mailbox.redeemCode(giftParam);
      try {
        const clean = new URL(location.href);
        clean.searchParams.delete('gift');
        if (/gift=/i.test(clean.hash)) clean.hash = '';
        history.replaceState(null, '', clean.toString());
      } catch {}
      syncBadges();
      if (res.ok) {
        showToast('收到礼金邮件：' + res.mail.title + '（+' + res.mail.amount + '元）', 6500);
      } else if (res.reason === 'duplicate') {
        showToast('该礼金链接已领过，可打开邮箱查看记录', 3600);
      } else {
        showToast('礼金链接无效或已损坏', 4000);
      }
    }

    syncBadges();
    checkGiftUrl();
  }

  window.initPlayerMailbox = initPlayerMailbox;
})();
