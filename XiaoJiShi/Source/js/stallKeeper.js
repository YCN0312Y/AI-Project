// Situational cheering-boss controller for XiaoJiShi mini-games (turtle / lottery / claw / blind / pinball).
// Every line maps 1:1 to a recorded personality-matched neural Mandarin MP3 clip in Source/audio/bossVoices.js.
(function (root) {
  'use strict';

  const PROFILES = Object.freeze({
    turtle: Object.freeze({
      name: '赛龟裁判小哥',
      persona: '红发带青年裁判，发令干脆有力',
      events: Object.freeze({
        enter:  { tone: 'cheer',   sfx: 'whistleShort', priority: 1, cooldown: 1.5, clips: [['turtle_enter_0', '来，看好哪一只？']] },
        pick:   { tone: 'cheer',   sfx: null,           priority: 0, cooldown: 2.8, clips: [['turtle_pick_0', '好，就它了！']] },
        start:  { tone: 'hype',    sfx: 'whistle',      priority: 3, cooldown: 0.5, clips: [['turtle_start_0', '预备，跑！']] },
        cheer:  { tone: 'cheer',   sfx: 'gong',         priority: 1, cooldown: 2.2, clips: [['turtle_cheer_0', '加油！加油！']] },
        sprint: { tone: 'hype',    sfx: 'sprint',       priority: 2, cooldown: 2.2, clips: [['turtle_sprint_0', '冲啊！']] },
        nap:    { tone: 'comfort', sfx: 'nap',          priority: 2, cooldown: 2.4, clips: [['turtle_nap_0', '快敲锣，叫醒它！']] },
        win:    { tone: 'hype',    sfx: 'fanfare',      priority: 4, cooldown: 0,   clips: [['turtle_win_0', '漂亮！']] },
        lose:   { tone: 'comfort', sfx: 'comfort',      priority: 4, cooldown: 0,   clips: [['turtle_lose_0', '就差一点啊！']] },
        leave:  { tone: 'comfort', sfx: 'whistleShort', priority: 5, cooldown: 0,   clips: [['turtle_leave_0', '现在走就作废啦！']] }
      })
    }),
    lottery: Object.freeze({
      name: '刮刮乐小姐姐',
      persona: '江南小店女老板，话音轻柔亲切',
      events: Object.freeze({
        enter:   { tone: 'cheer',   sfx: 'luckyChime', priority: 1, cooldown: 1.5, clips: [['lottery_enter_0', '来，看看喜欢哪一张？']] },
        buy:     { tone: 'cheer',   sfx: 'paper',      priority: 2, cooldown: 1.0, clips: [['lottery_buy_0', '给，慢慢刮啊。']] },
        cellWin: { tone: 'cheer',   sfx: 'luckyChime', priority: 2, cooldown: 2.0, clips: [['lottery_cellWin_0', '哎，这儿中了！']] },
        jackpot: { tone: 'hype',    sfx: 'jackpot',    priority: 4, cooldown: 0,   clips: [['lottery_jackpot_0', '哇，这可是个大奖啊！']] },
        win:     { tone: 'cheer',   sfx: 'luckyChime', priority: 3, cooldown: 0.6, clips: [['lottery_win_0', '中了，记得结算哦。']] },
        miss:    { tone: 'comfort', sfx: 'comfort',    priority: 3, cooldown: 0.6, clips: [['lottery_miss_0', '哎呀，就差那么一点。']] },
        settle:  { tone: 'hype',    sfx: 'cash',       priority: 4, cooldown: 0,   clips: [['lottery_settle_0', '钱给你结好啦。']] },
        leave:   { tone: 'comfort', sfx: 'click',      priority: 5, cooldown: 0,   clips: [['lottery_leave_0', '哎等等！刮刮乐还没弄完呢，现在走了就不给你保留啦！']] }
      })
    }),
    claw: Object.freeze({
      name: '甜酷电玩小姐姐',
      persona: '年轻电玩店员，爽朗活泼',
      events: Object.freeze({
        enter: { tone: 'cheer',   sfx: 'coinIn',  priority: 1, cooldown: 1.5, clips: [['claw_enter_0', '来呀，你想抓哪只？']] },
        buy:   { tone: 'cheer',   sfx: 'coinIn',  priority: 2, cooldown: 0.8, clips: [['claw_buy_0', '对准了再下爪哦。']] },
        grab:  { tone: 'cheer',   sfx: 'grabYes', priority: 2, cooldown: 1.0, clips: [['claw_grab_0', '抓住啦，稳住！']] },
        miss:  { tone: 'comfort', sfx: 'comfort', priority: 2, cooldown: 1.2, clips: [['claw_miss_0', '再往旁边挪一点。']] },
        slip:  { tone: 'comfort', sfx: 'slipAww', priority: 3, cooldown: 0.8, clips: [['claw_slip_0', '哎呀，滑掉了！']] },
        catch: { tone: 'hype',    sfx: 'clawWin', priority: 4, cooldown: 0,   clips: [['claw_catch_0', '耶，拿到啦！']] },
        royal: { tone: 'hype',    sfx: 'fanfare', priority: 5, cooldown: 0,   clips: [['claw_royal_0', '哇，皇冠金鹅！']] },
        done:  { tone: 'cheer',   sfx: null,      priority: 3, cooldown: 0.5, clips: [['claw_done_0', '这轮抓完啦。']] },
        leave: { tone: 'comfort', sfx: 'click',   priority: 5, cooldown: 0,   clips: [['claw_leave_0', '等一下呀！还有抓娃娃次数没用完呢，现在离开就不给你保留啦！']] }
      })
    }),
    blind: Object.freeze({
      name: '潮玩盲盒小哥',
      persona: '年轻潮玩店主，语气放松',
      events: Object.freeze({
        enter:  { tone: 'cheer',   sfx: 'boxShake',     priority: 1, cooldown: 1.5, clips: [['blind_enter_0', '来，挑个顺眼的吧。']] },
        tier:   { tone: 'cheer',   sfx: 'boxShake',     priority: 1, cooldown: 2.0, clips: [['blind_tier_0', '这款盒子也不错。']] },
        buy:    { tone: 'cheer',   sfx: 'unbox',        priority: 2, cooldown: 0.6, clips: [['blind_buy_0', '拆开看看？']] },
        normal: { tone: 'cheer',   sfx: 'luckyChime',   priority: 3, cooldown: 0,   clips: [['blind_normal_0', '挺可爱的，收好啦。']] },
        rare:   { tone: 'hype',    sfx: 'rareReveal',   priority: 4, cooldown: 0,   clips: [['blind_rare_0', '哟，招财胖虎！']] },
        hidden: { tone: 'hype',    sfx: 'hiddenReveal', priority: 5, cooldown: 0,   clips: [['blind_hidden_0', '哇，玉兰小羊！']] },
        sell:   { tone: 'cheer',   sfx: 'cash',         priority: 3, cooldown: 0.4, clips: [['blind_sell_0', '行，钱给你了。']] },
        leave:  { tone: 'comfort', sfx: 'click',        priority: 5, cooldown: 0,   clips: [['blind_leave_0', '哎先别走！刚买的盲盒还没拆呢，现在走了就不给你保留啦！']] }
      })
    }),
    pinball: Object.freeze({
      name: '弹珠摊大叔',
      persona: '四十来岁的修机师傅，声音厚实，笑容亲切',
      events: Object.freeze({
        enter:   { tone: 'cheer',   sfx: 'pinMode', priority: 1, cooldown: 1.5, clips: [['pinball_enter_0', '来，试试手感？']] },
        buy:     { tone: 'cheer',   sfx: null,      priority: 2, cooldown: 0.8, clips: [['pinball_buy_0', '往下拉，松手！']] },
        mode:    { tone: 'cheer',   sfx: null,      priority: 1, cooldown: 2.0, clips: [['pinball_mode_0', '瞧，灯换了。']] },
        mode10:  { tone: 'hype',    sfx: null,      priority: 2, cooldown: 1.5, clips: [['pinball_mode10_0', '看准了，灯往右走。']] },
        win:     { tone: 'cheer',   sfx: null,      priority: 3, cooldown: 0.7, clips: [['pinball_win_0', '嘿，进了！']] },
        jackpot: { tone: 'hype',    sfx: null,      priority: 5, cooldown: 0,   clips: [['pinball_jackpot_0', '好家伙，大奖啊！']] },
        miss:    { tone: 'comfort', sfx: null,      priority: 2, cooldown: 1.8, clips: [['pinball_miss_0', '哎，差了一点。']] },
        leave:   { tone: 'comfort', sfx: 'click',   priority: 5, cooldown: 0,   clips: [['pinball_leave_0', '弹珠还没玩完，走了可不留啊。']] }
      })
    })
  });

  class StallKeeper {
    constructor(stallId, { wrap = null, bubble = null, sounds = null, random = Math.random, now = () => Date.now() / 1000 } = {}) {
      const profile = PROFILES[stallId];
      if (!profile) throw new RangeError('Unknown stall keeper: ' + stallId);
      this.stallId = stallId;
      this.profile = profile;
      this.wrap = wrap;
      this.bubble = bubble;
      this.sounds = sounds;
      this.random = random;
      this.now = now;
      this.lastClipId = '';
      this.lastEvent = '';
      this.lastAt = -999;
      this.lastPriority = -1;
      this.hideTimer = 0;
    }

    hush() {
      if (this.hideTimer) { clearTimeout(this.hideTimer); this.hideTimer = 0; }
      if (this.bubble) {
        this.bubble.hidden = true;
        this.bubble.textContent = '';
      }
      if (this.wrap) this.wrap.dataset.mood = 'idle';
      this.sounds?.stopVoice?.();
    }

    react(eventKey, vars = null, opts = {}) {
      const spec = this.profile.events[eventKey];
      if (!spec || !spec.clips?.length) return null;
      const t = this.now();
      const elapsed = t - this.lastAt;
      const force = Boolean(opts.force);
      if (!force) {
        if (elapsed < (spec.cooldown ?? 1.2) && spec.priority <= this.lastPriority) return null;
        if (this.lastEvent === eventKey && elapsed < Math.max(1.2, spec.cooldown ?? 1.2)) return null;
      }

      const pool = spec.clips.length > 1 ? spec.clips.filter(([id]) => id !== this.lastClipId) : spec.clips;
      const [clipId, text] = pool[Math.floor(this.random() * pool.length)] || spec.clips[0];

      this.lastClipId = clipId;
      this.lastEvent = eventKey;
      this.lastAt = t;
      this.lastPriority = spec.priority;

      if (this.bubble) {
        this.bubble.dataset.tone = spec.tone || 'cheer';
        this.bubble.textContent = text;
        this.bubble.hidden = false;
        this.bubble.style.animation = 'none';
        void this.bubble.offsetWidth;
        this.bubble.style.animation = '';
      }
      if (this.wrap) {
        this.wrap.dataset.mood = spec.tone || 'cheer';
      }
      if (this.hideTimer) clearTimeout(this.hideTimer);
      if (typeof setTimeout === 'function' && this.bubble) {
        const holdMs = opts.holdMs ?? (spec.priority >= 4 ? 5800 : 4800);
        this.hideTimer = setTimeout(() => {
          this.hideTimer = 0;
          if (this.bubble) this.bubble.hidden = true;
          if (this.wrap) this.wrap.dataset.mood = 'idle';
        }, holdMs);
      }

      if (!opts.silent) {
        if (spec.sfx && !opts.skipSfx) this.sounds?.play?.(spec.sfx);
        if (!opts.skipVoice && clipId) this.sounds?.speakBoss?.(clipId);
        else if (!clipId) this.sounds?.stopVoice?.();
      }
      return { event: eventKey, clipId, text, tone: spec.tone, sfx: spec.sfx };
    }
  }

  const api = { StallKeeper, PROFILES };
  if (typeof module !== 'undefined') module.exports = api;
  else root.StallKeeper = api;
})(globalThis);
