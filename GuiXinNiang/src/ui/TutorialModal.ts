interface TutorialStep {
  badge: string;
  title: string;
  iconSvg: string;
  bullets: { label: string; text: string; danger?: boolean }[];
  tip: string;
}

const SEEN_KEY = 'ghostbride_tutorial_seen_v1';

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    badge: '一 / 六 · 核心目标',
    title: '入宅破妄 · 逃离沈府',
    iconSvg: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2">
      <path d="M12 52V24L32 10L52 24V52H12Z" stroke="#d9a74a"/>
      <path d="M25 52V33H39V52" stroke="#e04848"/>
      <circle cx="32" cy="23" r="4" stroke="#f0dfb8"/>
      <path d="M6 26L32 8L58 26" stroke="#d9a74a" stroke-linecap="round"/>
    </svg>`,
    bullets: [
      { label: '第一步：拾取红盖头', text: '进入沈府大门跨过红门槛后，先在左侧地板上拾取【大红盖头】，否则无法看破宅内幻境。' },
      { label: '核心任务：集齐三信物', text: '依次探索会客厅、西厢房、老灶房、东厢房与后院，集齐【沾血绣鞋】【合婚庚帖】【破煞喜印】三件阴界信物。' },
      { label: '终局破阵：撤离沈宅', text: '将三件信物提交至主长廊尽头的【拜堂喜桌】破除冥婚阵，随后冲出前院大门逃离青槐村！' },
    ],
    tip: '左上角【◆ 任务列表】会随进度逐条更新当前目标，照着一步步推进绝不会迷路。',
  },
  {
    badge: '二 / 六 · 核心道具',
    title: '红盖头双视界与同化值',
    iconSvg: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2">
      <path d="M8 32C15 19 23 14 32 14C41 14 49 19 56 32C49 45 41 50 32 50C23 50 15 45 8 32Z" stroke="#e04848"/>
      <circle cx="32" cy="32" r="9" stroke="#d9a74a"/>
      <circle cx="32" cy="32" r="3.5" fill="#e04848"/>
      <path d="M12 12L52 52" stroke="#f0dfb8" stroke-dasharray="3 3" opacity="0.55"/>
    </svg>`,
    bullets: [
      { label: '常世是假象，阴界才是真相', text: '不戴盖头看到的是整洁的假幻境；按 [F]（手机点右下角【红盖头】）披上盖头，才能窥见血字口诀、真绣鞋煞气、铜爵序数与米缸暗物。' },
      { label: '同化值危机', text: '披着红盖头会降低移速，并令左上角【同化值】持续上升；一旦达到 100% 将被同化为新鬼新娘而失败！', danger: true },
      { label: '降低同化与安神香', text: '掀开红盖头并远离鬼新娘，同化值会缓慢回落；会客厅茶几与后院檐下各有 1 柱【安神镇魂香】，按 [E] 嗅闻可立刻骤降 45% 同化值并回满屏息。' },
    ],
    tip: '看清线索后立刻掀开红盖头跑路，不要长时间戴着盖头在鬼新娘附近停留。',
  },
  {
    badge: '三 / 六 · 生死保命',
    title: '躲避鬼新娘与木柜记忆',
    iconSvg: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2">
      <rect x="13" y="10" width="38" height="44" rx="2" stroke="#d9a74a"/>
      <line x1="32" y1="10" x2="32" y2="54" stroke="#d9a74a"/>
      <circle cx="28" cy="34" r="2.2" fill="#d9a74a"/>
      <circle cx="36" cy="34" r="2.2" fill="#d9a74a"/>
      <path d="M19 16L27 28M24 15L30 26M37 16L45 28" stroke="#e04848" stroke-width="2.6" stroke-linecap="round"/>
    </svg>`,
    bullets: [
      { label: '听声辨位 · 提前躲藏', text: '阴乐骤起代表鬼新娘出巡！她的铜铃声与阴森说话声均为 3D 空间定位（强烈建议戴耳机），靠近时快躲进木衣柜、西厢床底或东厢屏风。' },
      { label: '潜行躲藏 → 必须屏息', text: '若你未被她看见就提前藏好，她停在柜外窥视时，请长按 [Shift]（手机按住【屏息】）切勿出声，熬过几秒即可脱险。' },
      { label: '被看见钻柜 → 切忌再进同柜！', text: '若逃跑时被她亲眼看见钻进某只木柜，她会暴怒抓门刻下【原木色爪痕】并记住它；下次再被追着钻进同一只带爪痕的木柜，她会直接双手拉开柜门杀掉你！', danger: true },
    ],
    tip: '全宅共有 6 只木柜与床底/屏风，看到门板上有爪痕的木柜时，逃命一定要换一只躲！',
  },
  {
    badge: '四 / 六 · 民俗解谜',
    title: '五房锁链解谜速览',
    iconSvg: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2">
      <circle cx="22" cy="24" r="9" stroke="#d9a74a"/>
      <path d="M29 30L48 49M42 43L47 38M46 47L51 42" stroke="#d9a74a" stroke-linecap="round"/>
      <path d="M44 12C44 12 49 18 49 22C49 25 46.8 27 44 27C41.2 27 39 25 39 22C39 18 44 12 44 12Z" stroke="#e04848"/>
    </svg>`,
    bullets: [
      { label: '① 会客厅 → 铜钥匙', text: '披红盖头看八仙桌、茶几、条案三处血字「一、二、三」，按顺序敬酒开启西墙暗格，取得【红绳铜钥匙】。' },
      { label: '② 西厢房 → 沾血绣鞋（1/3）', text: '用铜钥匙开西厢房门，披红盖头照梳妆铜镜或辨认冒血光的真绣鞋（拿错假鞋会引鬼！）。' },
      { label: '③ 老灶房 → 火折子与辘轳摇把', text: '土灶膛拿【引魂火折子】（铁锅巨响会引鬼！），披盖头在米缸抢出【古井辘轳摇把】。' },
      { label: '④ 东厢房 & 后院古井 → 后两件信物', text: '东厢房用火折子按墙上血字顺序点三红烛拿【合婚庚帖】并开后门；后院古井装摇把摇 4 下捞起【破煞喜印】（每次摇井都会惊动鬼新娘！）。' },
    ],
    tip: '触发铁锅响、点错烛、摇古井后，立刻就近找木柜或绕回字形走廊甩开鬼新娘。',
  },
  {
    badge: '五 / 六 · 终局逃生',
    title: '血夜撤离与破除鬼打墙',
    iconSvg: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2">
      <path d="M14 52V14H50V52" stroke="#d9a74a"/>
      <path d="M32 52C32 42 32 34 32 22" stroke="#ff3b3b" stroke-width="3" stroke-dasharray="4 3"/>
      <path d="M26 28L32 20L38 28" stroke="#ff3b3b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="32" cy="14" r="3" fill="#ffe3b0"/>
    </svg>`,
    bullets: [
      { label: '切莫回头！', text: '交齐 3 件信物进入【血夜撤离】后，鬼新娘会从你身后高速紧追，回头直视她超过 1.2 秒会被强行锁视角处决！', danger: true },
      { label: '不戴盖头 = 撞上鬼打墙', text: '撤离时不戴红盖头冲到前院大门，门外只是一堵封死的砖墙，撞上去会触发【鬼打墙】被传回长廊起点！' },
      { label: '披上红盖头 = 见门外真世界', text: '披上【大红盖头】，砖墙瞬间消散，门外浮现青槐村月夜乡道与地上发光红线——循着红线直接冲出大门即可通关！' },
    ],
    tip: '撤离期所有躲藏柜已失效，不要停留，披红盖头闷头沿红线狂奔冲出大门！',
  },
  {
    badge: '六 / 六 · 操作指南',
    title: 'PC 端与手机端操控一览',
    iconSvg: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2">
      <rect x="8" y="16" width="28" height="20" rx="3" stroke="#d9a74a"/>
      <path d="M16 42H28M22 36V42" stroke="#d9a74a"/>
      <rect x="42" y="14" width="14" height="36" rx="3" stroke="#e04848"/>
      <circle cx="49" cy="45" r="1.5" fill="#e04848"/>
    </svg>`,
    bullets: [
      { label: 'PC 键鼠操作', text: '[WASD] 移动 · [Space] 跳跃（可跳上桌凳） · [鼠标] 视角 · [E] 交互/开关门/躲藏 · [F] 披/掀红盖头 · [Shift] 屏息 · [ESC] 暂停' },
      { label: '手机横屏触控', text: '左半屏滑动虚拟摇杆移动 · 右半屏滑动旋转视角 · 右下角圆形按钮分别对应【红盖头】【交互】【屏息】【跳跃】' },
      { label: '沉浸推荐', text: '强烈建议开启声音并佩戴耳机，通过 3D 铜铃声、木门抓挠与低语方向提前判断鬼新娘的位置！' },
    ],
    tip: '游玩途中随时可在右上角点击【教程】或按 ESC 暂停重新翻阅本手札。',
  },
];

export class TutorialModal {
  private readonly overlay: HTMLElement;
  private readonly badgeEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly iconEl: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly tipEl: HTMLElement;
  private readonly dotsEl: HTMLElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly startBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly newBadgeEl: HTMLElement | null;

  private stepIdx = 0;
  private isOpen = false;
  private openedFromTitle = true;
  private onCloseCb: (() => void) | null = null;
  private onStartGameCb: (() => void) | null = null;

  constructor(callbacks: { onStartFromTutorial: () => void; onClosed: () => void }) {
    this.onStartGameCb = callbacks.onStartFromTutorial;
    this.onCloseCb = callbacks.onClosed;

    this.overlay = document.getElementById('tutorial-screen')!;
    this.badgeEl = document.getElementById('tut-badge')!;
    this.titleEl = document.getElementById('tut-title')!;
    this.iconEl = document.getElementById('tut-icon')!;
    this.listEl = document.getElementById('tut-bullets')!;
    this.tipEl = document.getElementById('tut-tip')!;
    this.dotsEl = document.getElementById('tut-dots')!;
    this.prevBtn = document.getElementById('btn-tut-prev') as HTMLButtonElement;
    this.nextBtn = document.getElementById('btn-tut-next') as HTMLButtonElement;
    this.startBtn = document.getElementById('btn-tut-start') as HTMLButtonElement;
    this.closeBtn = document.getElementById('btn-tut-close') as HTMLButtonElement;
    this.newBadgeEl = document.getElementById('tut-new-badge');

    // Hide the "新手必看" badge if player has already viewed the tutorial before
    try {
      if (window.localStorage.getItem(SEEN_KEY) === '1' && this.newBadgeEl) {
        this.newBadgeEl.classList.add('hidden');
      }
    } catch {
      // Ignore private browsing storage restriction
    }

    // Build clickable chapter indicator dots
    this.dotsEl.innerHTML = '';
    TUTORIAL_STEPS.forEach((_, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'tut-dot';
      dot.setAttribute('aria-label', `第 ${idx + 1} 页`);
      dot.addEventListener('click', () => {
        this.stepIdx = idx;
        this.render();
      });
      this.dotsEl.appendChild(dot);
    });

    this.prevBtn.addEventListener('click', () => {
      if (this.stepIdx > 0) {
        this.stepIdx -= 1;
        this.render();
      }
    });
    this.nextBtn.addEventListener('click', () => {
      if (this.stepIdx < TUTORIAL_STEPS.length - 1) {
        this.stepIdx += 1;
        this.render();
      }
    });
    this.closeBtn.addEventListener('click', () => this.close());
    this.startBtn.addEventListener('click', () => {
      this.isOpen = false;
      this.overlay.classList.add('hidden');
      if (this.openedFromTitle) {
        this.onStartGameCb?.();
      } else {
        this.onCloseCb?.();
      }
    });

    // Keyboard navigation while tutorial is open (Left / Right / Escape)
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        if (this.stepIdx < TUTORIAL_STEPS.length - 1) {
          this.stepIdx += 1;
          this.render();
        }
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        if (this.stepIdx > 0) {
          this.stepIdx -= 1;
          this.render();
        }
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        this.close();
      }
    });

    // Touch swipe left/right inside tutorial card on mobile
    let swipeStartX = 0;
    this.overlay.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) swipeStartX = e.touches[0].clientX;
      },
      { passive: true }
    );
    this.overlay.addEventListener(
      'touchend',
      (e) => {
        if (!this.isOpen || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - swipeStartX;
        if (dx < -48 && this.stepIdx < TUTORIAL_STEPS.length - 1) {
          this.stepIdx += 1;
          this.render();
        } else if (dx > 48 && this.stepIdx > 0) {
          this.stepIdx -= 1;
          this.render();
        }
      },
      { passive: true }
    );
  }

  public get visible(): boolean {
    return this.isOpen;
  }

  public open(fromTitle: boolean, startPage = 0): void {
    this.openedFromTitle = fromTitle;
    this.stepIdx = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, startPage));
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    if (this.newBadgeEl) this.newBadgeEl.classList.add('hidden');
    try {
      window.localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Ignore storage error
    }
    this.render();
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    this.onCloseCb?.();
  }

  private render(): void {
    const step = TUTORIAL_STEPS[this.stepIdx];
    const isFirst = this.stepIdx === 0;
    const isLast = this.stepIdx === TUTORIAL_STEPS.length - 1;

    this.badgeEl.textContent = step.badge;
    this.titleEl.textContent = step.title;
    this.iconEl.innerHTML = step.iconSvg;
    this.tipEl.textContent = `贴士：${step.tip}`;

    this.listEl.innerHTML = '';
    for (const b of step.bullets) {
      const li = document.createElement('li');
      li.className = b.danger ? 'tut-item tut-danger' : 'tut-item';
      const strong = document.createElement('strong');
      strong.textContent = `${b.label}：`;
      const span = document.createElement('span');
      span.textContent = b.text;
      li.appendChild(strong);
      li.appendChild(span);
      this.listEl.appendChild(li);
    }

    const dots = this.dotsEl.querySelectorAll('.tut-dot');
    dots.forEach((d, idx) => d.classList.toggle('active', idx === this.stepIdx));

    this.prevBtn.disabled = isFirst;
    this.nextBtn.classList.toggle('hidden', isLast);
    this.startBtn.classList.toggle('hidden', !isLast);
    this.startBtn.textContent = this.openedFromTitle ? '我学会了 · 开始游戏' : '我学会了 · 返回探索';
  }
}
