import { GameOverReason, GamePhase, Interactable, RelicId } from '../types';
import { TutorialModal } from './TutorialModal';

export interface UICallbacks {
  onStart: () => void;
  onStartExplore: () => void;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onOpenTutorial: (fromTitle: boolean) => void;
  onTutorialClosed: () => void;
  onOpenSettings: () => void;
  onSettingsClosed: (resumeImmediately: boolean) => void;
  onToggleVeil: () => void;
  onInteract: () => void;
  onJump: () => void;
  onHoldBreathChange: (holding: boolean) => void;
  onToggleMute: () => boolean;
  onSetVolume: (vol: number) => { muted: boolean; volume: number };
  onDebugEvacuation: () => void;
  onToggleExploreMode: () => void;
  onToggleInspectLight: () => void;
}

export class UIManager {
  public readonly joystickBase: HTMLElement;
  public readonly joystickKnob: HTMLElement;
  public readonly tutorial: TutorialModal;

  private isTouchDevice: boolean;
  private readonly redVeilOverlay: HTMLElement;
  private readonly assimilationVignette: HTMLElement;
  private readonly hud: HTMLElement;
  private readonly mobileControls: HTMLElement;
  private readonly pcHint: HTMLElement;

  private readonly startScreen: HTMLElement;
  private readonly pauseScreen: HTMLElement;
  private readonly settingsScreen: HTMLElement;
  private readonly gameoverScreen: HTMLElement;
  private readonly victoryScreen: HTMLElement;
  private readonly rotatePrompt: HTMLElement;

  private readonly gameoverSeal: HTMLElement;
  private readonly gameoverTitle: HTMLElement;
  private readonly gameoverDesc: HTMLElement;
  private readonly gameoverCountdown: HTMLElement;
  private readonly victoryStats: HTMLElement;

  private readonly objectivePanel: HTMLElement;
  private readonly objectiveText: HTMLElement;
  private lastObjectiveText = '';
  private readonly warningBanner: HTMLElement;
  private readonly evacVeilAlert: HTMLElement;
  private readonly evacVeilSub: HTMLElement;
  private readonly lookbackWarning: HTMLElement;
  private readonly glitchFlash: HTMLElement;
  private readonly relicPillsWrap: HTMLElement;
  private readonly pillKeyItem: HTMLElement;
  private readonly pillTinder: HTMLElement;
  private readonly pillCrank: HTMLElement;
  private readonly pillShoe: HTMLElement;
  private readonly pillScroll: HTMLElement;
  private readonly pillSeal: HTMLElement;

  private readonly visionBadge: HTMLElement;
  private readonly assimilationValue: HTMLElement;
  private readonly assimilationBar: HTMLElement;
  private readonly breathValue: HTMLElement;
  private readonly breathBar: HTMLElement;
  private readonly breathMeterBlock: HTMLElement;

  private readonly crosshair: HTMLElement;
  private readonly interactPrompt: HTMLElement;
  private readonly messageToast: HTMLElement;
  private readonly titleMuteBtn: HTMLButtonElement | null;
  private readonly settingsMuteBtn: HTMLButtonElement | null;
  private readonly settingsMuteText: HTMLElement | null;
  private readonly settingsVolSlider: HTMLInputElement | null;
  private readonly settingsVolValue: HTMLElement | null;
  private readonly debugExploreBtn: HTMLButtonElement | null;
  private readonly debugLightBtn: HTMLButtonElement | null;
  private startFadeTimer: number | null = null;
  private _settingsOpen = false;

  private readonly touchVeilBtn: HTMLButtonElement;
  private readonly touchInteractBtn: HTMLButtonElement;
  private readonly touchBreathBtn: HTMLButtonElement;
  private readonly touchJumpBtn: HTMLButtonElement;

  private toastTimer: number | null = null;
  private rotateDismissed = false;

  constructor(isTouchDevice: boolean, callbacks: UICallbacks) {
    this.isTouchDevice = isTouchDevice;

    this.joystickBase = document.getElementById('joystick-base')!;
    this.joystickKnob = document.getElementById('joystick-knob')!;
    this.redVeilOverlay = document.getElementById('red-veil-overlay')!;
    this.assimilationVignette = document.getElementById('assimilation-vignette')!;
    this.hud = document.getElementById('hud')!;
    this.mobileControls = document.getElementById('mobile-controls')!;
    this.pcHint = document.getElementById('pc-hint')!;

    this.startScreen = document.getElementById('start-screen')!;
    this.pauseScreen = document.getElementById('pause-screen')!;
    this.settingsScreen = document.getElementById('settings-screen')!;
    this.gameoverScreen = document.getElementById('gameover-screen')!;
    this.victoryScreen = document.getElementById('victory-screen')!;
    this.rotatePrompt = document.getElementById('rotate-prompt')!;

    this.gameoverSeal = document.getElementById('gameover-seal')!;
    this.gameoverTitle = document.getElementById('gameover-title')!;
    this.gameoverDesc = document.getElementById('gameover-desc')!;
    this.gameoverCountdown = document.getElementById('gameover-countdown')!;
    this.victoryStats = document.getElementById('victory-stats')!;

    this.objectivePanel = document.getElementById('objective-panel')!;
    this.objectiveText = document.getElementById('objective-text')!;
    this.warningBanner = document.getElementById('warning-banner')!;
    this.evacVeilAlert = document.getElementById('evac-veil-alert')!;
    this.evacVeilSub = document.getElementById('evac-veil-sub')!;
    this.lookbackWarning = document.getElementById('lookback-warning')!;
    this.glitchFlash = document.getElementById('glitch-flash')!;
    this.relicPillsWrap = document.querySelector('.relic-pills') as HTMLElement;
    this.pillKeyItem = document.getElementById('pill-key-item')!;
    this.pillTinder = document.getElementById('pill-tinder')!;
    this.pillCrank = document.getElementById('pill-crank')!;
    this.pillShoe = document.getElementById('pill-shoe')!;
    this.pillScroll = document.getElementById('pill-scroll')!;
    this.pillSeal = document.getElementById('pill-seal')!;

    this.visionBadge = document.getElementById('vision-badge')!;
    this.assimilationValue = document.getElementById('assimilation-value')!;
    this.assimilationBar = document.getElementById('assimilation-bar')!;
    this.breathValue = document.getElementById('breath-value')!;
    this.breathBar = document.getElementById('breath-bar')!;
    this.breathMeterBlock = document.getElementById('breath-meter-block')!;

    this.crosshair = document.getElementById('crosshair')!;
    this.interactPrompt = document.getElementById('interact-prompt')!;
    this.messageToast = document.getElementById('message-toast')!;
    this.titleMuteBtn = document.getElementById('btn-title-mute') as HTMLButtonElement | null;
    this.settingsMuteBtn = document.getElementById('btn-settings-mute') as HTMLButtonElement | null;
    this.settingsMuteText = document.getElementById('settings-mute-text');
    this.settingsVolSlider = document.getElementById('settings-vol-slider') as HTMLInputElement | null;
    this.settingsVolValue = document.getElementById('settings-vol-value');
    this.debugExploreBtn = document.getElementById('btn-debug-explore') as HTMLButtonElement | null;
    this.debugLightBtn = document.getElementById('btn-debug-light') as HTMLButtonElement | null;

    this.touchVeilBtn = document.getElementById('btn-touch-veil') as HTMLButtonElement;
    this.touchInteractBtn = document.getElementById('btn-touch-interact') as HTMLButtonElement;
    this.touchBreathBtn = document.getElementById('btn-touch-breath') as HTMLButtonElement;
    this.touchJumpBtn = document.getElementById('btn-touch-jump') as HTMLButtonElement;

    if (this.isTouchDevice) {
      document.body.classList.add('touch-mode');
      this.pcHint.classList.add('hidden');
      this.evacVeilSub.textContent = '点击右下角【红盖头】披上盖头，循地上红线冲出大门！';
    }

    this.populateVeilTassels();
    this.tutorial = new TutorialModal({
      onStartFromTutorial: () => callbacks.onStart(),
      onClosed: () => callbacks.onTutorialClosed(),
    });
    this.bindButtons(callbacks);
    this.setupWeChatHint();
    this.checkOrientation();

    const recheckOrientation = () => {
      this.checkOrientation();
      window.setTimeout(() => this.checkOrientation(), 150);
      window.setTimeout(() => this.checkOrientation(), 400);
    };
    window.addEventListener('resize', recheckOrientation);
    window.addEventListener('orientationchange', recheckOrientation);
    window.screen?.orientation?.addEventListener?.('change', recheckOrientation);
    window.visualViewport?.addEventListener('resize', recheckOrientation);
    const landscapeMql = window.matchMedia('(orientation: landscape)');
    landscapeMql.addEventListener?.('change', recheckOrientation);
  }

  private setupWeChatHint(): void {
    const isInApp = /MicroMessenger|QQ\/|Weibo|DingTalk/i.test(navigator.userAgent);
    const descEl = document.getElementById('rotate-desc');
    const forceBtn = document.getElementById('btn-force-landscape');
    if (isInApp && descEl) {
      descEl.innerHTML =
        '检测到<strong>微信 / 应用内浏览器</strong>默认锁定竖屏，旋转手机不会自动横屏。<br />请点右上角 <strong>···</strong> 选择「在浏览器打开」，或直接点下方继续竖屏游玩。';
      if (forceBtn) forceBtn.classList.add('hidden');
    }
  }

  private populateVeilTassels(): void {
    const container = document.getElementById('veil-tassels');
    if (!container) return;
    container.innerHTML = '';
    const count = 24;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'veil-tassel';
      el.style.setProperty('--sway-dur', `${(2.3 + (i % 5) * 0.28).toFixed(2)}s`);
      el.style.setProperty('--sway-delay', `${(-(i % 7) * 0.35).toFixed(2)}s`);
      container.appendChild(el);
    }
  }

  private bindButtons(callbacks: UICallbacks): void {
    const btnStart = document.getElementById('btn-start')!;
    const btnStartExplore = document.getElementById('btn-start-explore');
    const btnResume = document.getElementById('btn-resume')!;
    const btnPauseRestart = document.getElementById('btn-pause-restart')!;
    const btnRestart = document.getElementById('btn-restart')!;
    const btnVictoryRestart = document.getElementById('btn-victory-restart')!;
    const btnDismissRotate = document.getElementById('btn-dismiss-rotate')!;
    const btnForceLandscape = document.getElementById('btn-force-landscape');
    const btnDebugEvac = document.getElementById('btn-debug-evac');

    btnStart.addEventListener('click', () => callbacks.onStart());
    btnStartExplore?.addEventListener('click', () => callbacks.onStartExplore());
    btnResume.addEventListener('click', () => callbacks.onResume());
    btnPauseRestart.addEventListener('click', () => callbacks.onRestart());
    btnRestart.addEventListener('click', () => callbacks.onRestart());
    document.getElementById('btn-quit')?.addEventListener('click', () => callbacks.onQuit());
    document.getElementById('btn-pause-title')?.addEventListener('click', () => callbacks.onQuit());
    document.getElementById('btn-victory-title')?.addEventListener('click', () => callbacks.onQuit());
    document.getElementById('btn-tutorial')?.addEventListener('click', () => callbacks.onOpenTutorial(true));
    document.getElementById('btn-pause-tutorial')?.addEventListener('click', () => callbacks.onOpenTutorial(false));
    document.getElementById('btn-pause-settings')?.addEventListener('click', () => callbacks.onOpenSettings());
    const btnHudTut = document.getElementById('btn-hud-tutorial');
    btnHudTut?.addEventListener('touchstart', (e) => e.stopPropagation());
    btnHudTut?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenTutorial(false);
    });
    const btnHudSettings = document.getElementById('btn-hud-settings');
    btnHudSettings?.addEventListener('touchstart', (e) => e.stopPropagation());
    btnHudSettings?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenSettings();
    });

    // Settings modal close / resume / return to title
    document.getElementById('btn-settings-close')?.addEventListener('click', () => {
      this.closeSettings();
      callbacks.onSettingsClosed(this.isTouchDevice);
    });
    document.getElementById('btn-settings-resume')?.addEventListener('click', () => {
      this.closeSettings();
      callbacks.onSettingsClosed(true);
    });
    document.getElementById('btn-settings-title')?.addEventListener('click', () => {
      this.closeSettings();
      callbacks.onQuit();
    });
    this.settingsScreen.addEventListener('click', (e) => {
      if (e.target === this.settingsScreen) {
        this.closeSettings();
        callbacks.onSettingsClosed(this.isTouchDevice);
      }
    });
    window.addEventListener('keydown', (e) => {
      if (this._settingsOpen && e.code === 'Escape') {
        e.preventDefault();
        this.closeSettings();
        callbacks.onSettingsClosed(false);
      }
    });

    btnVictoryRestart.addEventListener('click', () => callbacks.onRestart());

    btnDebugEvac?.addEventListener('touchstart', (e) => {
      e.stopPropagation();
    });
    btnDebugEvac?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onDebugEvacuation();
    });

    this.debugExploreBtn?.addEventListener('touchstart', (e) => e.stopPropagation());
    this.debugExploreBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleExploreMode();
    });

    this.debugLightBtn?.addEventListener('touchstart', (e) => e.stopPropagation());
    this.debugLightBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleInspectLight();
    });

    btnDismissRotate.addEventListener('click', () => {
      this.rotateDismissed = true;
      this.rotatePrompt.classList.add('hidden');
    });

    btnForceLandscape?.addEventListener('click', async () => {
      try {
        const docEl = document.documentElement as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void>;
        };
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
        }
        const orient = window.screen?.orientation as ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        };
        if (orient?.lock) {
          await orient.lock('landscape');
        }
      } catch {
        // Fallback: dismiss overlay cleanly if browser blocks orientation lock
      }
      this.rotateDismissed = true;
      this.rotatePrompt.classList.add('hidden');
    });

    const syncAudioUI = (muted: boolean, volPercent?: number) => {
      if (this.titleMuteBtn) {
        this.titleMuteBtn.textContent = muted ? '音效：关' : '音效：开';
      }
      if (this.settingsMuteBtn) {
        this.settingsMuteBtn.classList.toggle('on', !muted);
        this.settingsMuteBtn.setAttribute('aria-checked', String(!muted));
      }
      if (this.settingsMuteText) {
        this.settingsMuteText.textContent = muted ? '静音' : '开启';
      }
      if (typeof volPercent === 'number') {
        if (this.settingsVolSlider) this.settingsVolSlider.value = String(volPercent);
        if (this.settingsVolValue) this.settingsVolValue.textContent = muted ? '已静音' : `${volPercent}%`;
      } else if (this.settingsVolValue && this.settingsVolSlider) {
        this.settingsVolValue.textContent = muted ? '已静音' : `${this.settingsVolSlider.value}%`;
      }
    };

    const toggleMute = (e: Event) => {
      e.stopPropagation();
      const muted = callbacks.onToggleMute();
      syncAudioUI(muted);
    };
    this.titleMuteBtn?.addEventListener('click', toggleMute);
    this.settingsMuteBtn?.addEventListener('click', toggleMute);
    this.settingsVolSlider?.addEventListener('input', () => {
      const pct = Number(this.settingsVolSlider?.value ?? 100);
      const res = callbacks.onSetVolume(pct / 100);
      syncAudioUI(res.muted, Math.round(res.volume * 100));
    });

    // Unified Fullscreen toggle synced across Start Screen, HUD, and Settings Modal
    const fsBtns = [
      document.getElementById('btn-fullscreen') as HTMLButtonElement | null,
      document.getElementById('btn-title-fullscreen') as HTMLButtonElement | null,
      document.getElementById('btn-settings-fullscreen') as HTMLButtonElement | null,
    ].filter((b): b is HTMLButtonElement => Boolean(b));
    const settingsFsRow = document.getElementById('settings-fullscreen-row');

    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void>;
      webkitFullscreenElement?: Element | null;
    };
    const canFullscreen = Boolean(docEl.requestFullscreen || docEl.webkitRequestFullscreen);
    if (!canFullscreen) {
      fsBtns.forEach((b) => b.classList.add('hidden'));
      settingsFsRow?.classList.add('hidden');
    } else {
      const syncFsLabel = () => {
        const isFs = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
        const label = isFs ? '退出全屏' : '全屏';
        fsBtns.forEach((b) => {
          b.textContent = label;
        });
      };
      document.addEventListener('fullscreenchange', syncFsLabel);
      document.addEventListener('webkitfullscreenchange', syncFsLabel);
      const onFsClick = async (e: Event) => {
        e.stopPropagation();
        try {
          const isFs = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
          if (isFs) {
            if (document.exitFullscreen) await document.exitFullscreen();
            else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
          } else {
            if (docEl.requestFullscreen) await docEl.requestFullscreen();
            else if (docEl.webkitRequestFullscreen) await docEl.webkitRequestFullscreen();
          }
        } catch {
          // Ignore browser fullscreen denial
        }
        syncFsLabel();
      };
      fsBtns.forEach((b) => {
        b.addEventListener('touchstart', (e) => e.stopPropagation());
        b.addEventListener('click', onFsClick);
      });
    }

    // Touch action buttons (prevent canvas touch look/joystick interference)
    const stopAndRun = (el: HTMLElement, fn: () => void) => {
      el.addEventListener(
        'touchstart',
        (e) => {
          e.stopPropagation();
          e.preventDefault();
          el.classList.add('pressed');
          fn();
        },
        { passive: false }
      );
      el.addEventListener('touchend', (e) => {
        e.stopPropagation();
        el.classList.remove('pressed');
      });
      el.addEventListener('touchcancel', () => el.classList.remove('pressed'));
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!this.isTouchDevice) fn();
      });
    };

    stopAndRun(this.touchVeilBtn, () => callbacks.onToggleVeil());
    stopAndRun(this.touchInteractBtn, () => callbacks.onInteract());
    stopAndRun(this.touchJumpBtn, () => callbacks.onJump());

    // Hold Breath button (press & hold)
    const startHold = (e: Event) => {
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
      this.touchBreathBtn.classList.add('pressed', 'active');
      callbacks.onHoldBreathChange(true);
    };
    const endHold = (e: Event) => {
      e.stopPropagation();
      this.touchBreathBtn.classList.remove('pressed', 'active');
      callbacks.onHoldBreathChange(false);
    };

    this.touchBreathBtn.addEventListener('touchstart', startHold, { passive: false });
    this.touchBreathBtn.addEventListener('touchend', endHold);
    this.touchBreathBtn.addEventListener('touchcancel', endHold);
    this.touchBreathBtn.addEventListener('mousedown', startHold);
    window.addEventListener('mouseup', () => {
      if (this.touchBreathBtn.classList.contains('pressed')) {
        this.touchBreathBtn.classList.remove('pressed', 'active');
        callbacks.onHoldBreathChange(false);
      }
    });
  }

  private checkOrientation(): void {
    if (!this.isTouchDevice || this.rotateDismissed) {
      this.rotatePrompt.classList.add('hidden');
      return;
    }
    const screenOrientType = window.screen?.orientation?.type ?? '';
    const legacyAngle = (window as Window & { orientation?: number }).orientation;
    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const isLandscape =
      vw >= vh ||
      screenOrientType.startsWith('landscape') ||
      window.matchMedia('(orientation: landscape)').matches ||
      (typeof legacyAngle === 'number' && Math.abs(legacyAngle) === 90);
    this.rotatePrompt.classList.toggle('hidden', isLandscape);
  }

  public setExploreModeState(explore: boolean, brightLight: boolean): void {
    if (this.debugExploreBtn) {
      this.debugExploreBtn.textContent = explore ? '[退出浏览]' : '[浏览地图]';
    }
    if (this.debugLightBtn) {
      this.debugLightBtn.textContent = brightLight ? '[补光:开]' : '[补光:关]';
    }
  }

  public enableTouchMode(): void {
    if (this.isTouchDevice) return;
    this.isTouchDevice = true;
    document.body.classList.add('touch-mode');
    this.pcHint.classList.add('hidden');
    this.mobileControls.classList.remove('hidden');
    this.checkOrientation();
  }

  public get isSettingsOpen(): boolean {
    return this._settingsOpen;
  }

  public openSettings(muted: boolean, volume: number): void {
    this._settingsOpen = true;
    const pct = Math.round(volume * 100);
    if (this.settingsMuteBtn) {
      this.settingsMuteBtn.classList.toggle('on', !muted);
      this.settingsMuteBtn.setAttribute('aria-checked', String(!muted));
    }
    if (this.settingsMuteText) {
      this.settingsMuteText.textContent = muted ? '静音' : '开启';
    }
    if (this.settingsVolSlider) {
      this.settingsVolSlider.value = String(pct);
    }
    if (this.settingsVolValue) {
      this.settingsVolValue.textContent = muted ? '已静音' : `${pct}%`;
    }
    this.settingsScreen.classList.remove('hidden');
  }

  public closeSettings(): void {
    this._settingsOpen = false;
    this.settingsScreen.classList.add('hidden');
  }

  public setPhase(phase: GamePhase): void {
    this.closeSettings();
    this.hud.classList.remove('bride-closeup');
    if (phase !== 'EVACUATION') {
      this.evacVeilAlert.classList.add('hidden');
    }

    const isTitle = phase === 'title';
    document.body.classList.toggle('on-title', isTitle);
    if (this.startFadeTimer !== null) {
      window.clearTimeout(this.startFadeTimer);
      this.startFadeTimer = null;
    }
    if (isTitle) {
      this.startScreen.classList.remove('hidden', 'entering');
    } else if (!this.startScreen.classList.contains('hidden')) {
      this.startScreen.classList.add('entering');
      this.startFadeTimer = window.setTimeout(() => {
        this.startScreen.classList.add('hidden');
        this.startScreen.classList.remove('entering');
        this.startFadeTimer = null;
      }, 540);
    }

    this.pauseScreen.classList.toggle('hidden', phase !== 'paused');
    this.gameoverScreen.classList.toggle('hidden', phase !== 'gameover');
    this.victoryScreen.classList.toggle('hidden', phase !== 'victory');

    const isActivePlay = phase === 'playing' || phase === 'EVACUATION';
    const showHud = isActivePlay || phase === 'paused';
    this.hud.classList.toggle('hidden', !showHud);

    const showTouch = this.isTouchDevice && isActivePlay;
    this.mobileControls.classList.toggle('hidden', !showTouch);

    if (!isActivePlay) {
      this.warningBanner.classList.add('hidden');
      this.lookbackWarning.classList.add('hidden');
      document.documentElement.style.setProperty('--lookback-fx', '0');
    }
    if (phase !== 'EVACUATION') {
      document.documentElement.style.setProperty('--fade-alpha', '0');
    }
  }

  public setGameOverReason(reason: GameOverReason): void {
    if (reason === 'lookback') {
      this.gameoverSeal.textContent = '犯忌回头';
      this.gameoverTitle.textContent = '莫 望 鬼 轿';
      this.gameoverDesc.innerHTML =
        '你终究还是回过了头，撞进沈红绫渗血的双目之中。<br />血夜生门彻底合拢，再无出路……';
    } else if (reason === 'caught') {
      this.gameoverSeal.textContent = '被鬼抓住';
      this.gameoverTitle.textContent = '游 戏 失 败';
      this.gameoverDesc.innerHTML =
        '你被鬼新娘沈红绫抓住了，冥婚已成！<br />即将为你自动重置沈宅，重新开始游戏……';
    } else {
      this.gameoverSeal.textContent = '同化 100%';
      this.gameoverTitle.textContent = '红 盖 已 落';
      this.gameoverDesc.innerHTML =
        '阴寒丝绸贴紧眉眼，心跳声与老宅长廊彻底融为一体。<br />你已被沈宅同化，沦为新的鬼新娘……';
    }
  }

  public setGameOverCountdown(secondsRemaining: number | null): void {
    if (secondsRemaining === null || secondsRemaining <= 0) {
      this.gameoverCountdown.classList.add('hidden');
      return;
    }
    this.gameoverCountdown.textContent = `${secondsRemaining} 秒后自动重新开始游戏……`;
    this.gameoverCountdown.classList.remove('hidden');
  }

  public setVictoryStats(elapsedSeconds: number): void {
    const mins = Math.floor(elapsedSeconds / 60)
      .toString()
      .padStart(2, '0');
    const secs = Math.floor(elapsedSeconds % 60)
      .toString()
      .padStart(2, '0');
    this.victoryStats.textContent = `逃离青槐村耗时：${mins}:${secs}`;
  }

  public updateObjectives(params: {
    hasRedVeil: boolean;
    parlorSolved: boolean;
    hasKey: boolean;
    hasTinder: boolean;
    hasCrank: boolean;
    westUnlocked: boolean;
    wellProgress: number;
    collected: Set<RelicId>;
    ritualBroken: boolean;
    isEvac: boolean;
    ghostWallSeen: boolean;
  }): void {
    const {
      hasRedVeil,
      parlorSolved,
      hasKey,
      hasTinder,
      hasCrank,
      westUnlocked,
      wellProgress,
      collected,
      ritualBroken,
      isEvac,
      ghostWallSeen,
    } = params;
    // Progressive single-step task pill: show ONLY the current active step's item, never stack all 6 at once!
    const allPills = [
      this.pillKeyItem,
      this.pillTinder,
      this.pillCrank,
      this.pillShoe,
      this.pillScroll,
      this.pillSeal,
    ];
    for (const pill of allPills) {
      pill.classList.add('hidden');
      pill.classList.remove('collected');
    }

    let activePill: HTMLElement | null = null;
    if (isEvac || ritualBroken) {
      this.objectiveText.textContent = ghostWallSeen
        ? '破除鬼打墙：披红盖头循地上红线冲出大门！'
        : '幻境已碎 · 血夜撤离：冲出前院大门（切莫回头）';
    } else if (collected.size >= 3) {
      this.objectiveText.textContent = '返回主廊尽头拜堂喜桌提交三信物 (3/3)';
    } else if (!hasRedVeil) {
      this.objectiveText.textContent = '跨过红门槛在左侧地板拾取【大红盖头】';
    } else if (!parlorSolved) {
      this.objectiveText.textContent = '会客厅披红盖头查「一二三」序敬三杯，开暗格取铜钥匙';
      activePill = this.pillKeyItem;
    } else if (!hasKey) {
      this.objectiveText.textContent = '在会客厅西墙条案暗格拾取【红绳铜钥匙】';
      activePill = this.pillKeyItem;
    } else if (!westUnlocked) {
      this.objectiveText.textContent = '用铜钥匙开启主廊左侧【西厢房】木门';
      activePill = this.pillKeyItem;
      this.pillKeyItem.classList.add('collected');
    } else if (!collected.has('shoe')) {
      this.objectiveText.textContent = `西厢房披盖头辨认沾血真绣鞋 · 信物 (${collected.size}/3)`;
      activePill = this.pillShoe;
    } else if (!hasTinder && !collected.has('scroll')) {
      this.objectiveText.textContent = '进【老灶房】土灶膛取【引魂火折子】';
      activePill = this.pillTinder;
    } else if (!collected.has('scroll')) {
      this.objectiveText.textContent = `东厢房用火折子按血字敬三红烛 · 信物 (${collected.size}/3)`;
      activePill = this.pillScroll;
    } else if (!hasCrank) {
      this.objectiveText.textContent = '进【老灶房】披红盖头从米缸抢出【古井辘轳摇把】';
      activePill = this.pillCrank;
    } else if (wellProgress < 4) {
      this.objectiveText.textContent = `后院古井装摇把摇动辘轳捞印 (${wellProgress}/4，摇动会引鬼！)`;
      activePill = this.pillSeal;
    } else {
      this.objectiveText.textContent = `后院井口木桶拾取【破煞喜印】 · 信物 (${collected.size}/3)`;
      activePill = this.pillSeal;
    }

    if (activePill) {
      activePill.classList.remove('hidden');
      this.relicPillsWrap.classList.remove('hidden');
    } else {
      this.relicPillsWrap.classList.add('hidden');
    }

    const nextText = this.objectiveText.textContent ?? '';
    this.objectivePanel.classList.toggle('urgent', isEvac || ritualBroken);
    if (nextText !== this.lastObjectiveText) {
      this.lastObjectiveText = nextText;
      this.objectivePanel.classList.remove('pulse');
      void this.objectivePanel.offsetWidth;
      this.objectivePanel.classList.add('pulse');
    }
  }

  public setWarningBanner(text: string | null, bloodMode = false): void {
    this.warningBanner.classList.toggle('blood-mode', bloodMode);
    if (text) {
      this.warningBanner.textContent = text;
      this.warningBanner.classList.remove('hidden');
    } else {
      this.warningBanner.classList.add('hidden');
    }
  }

  public setEvacVeilAlert(visible: boolean): void {
    this.evacVeilAlert.classList.toggle('hidden', !visible);
  }

  public beginCapture(): void {
    this.hud.classList.add('hidden');
    this.mobileControls.classList.add('hidden');
    this.evacVeilAlert.classList.add('hidden');
    this.redVeilOverlay.classList.remove('wearing');
    this.setLookBackVisuals(0, false);
    document.documentElement.style.setProperty('--assimilation', '0');
    document.documentElement.style.setProperty('--breath-fx', '0');
    this.clearMessage();
  }

  public showBrideCloseUp(): void {
    this.hud.classList.add('bride-closeup');
  }

  public setLookBackVisuals(ratio: number, showText: boolean): void {
    document.documentElement.style.setProperty('--lookback-fx', ratio.toFixed(3));
    this.lookbackWarning.classList.toggle('hidden', !showText);
  }

  public triggerGlitchFlash(): void {
    this.glitchFlash.classList.remove('active');
    // Force reflow so rapid consecutive triggers replay the 0.25s glitch cleanly
    void this.glitchFlash.offsetWidth;
    this.glitchFlash.classList.add('active');
  }

  public setFadeAlpha(alpha: number): void {
    document.documentElement.style.setProperty('--fade-alpha', alpha.toFixed(3));
  }

  public updateHUD(params: {
    hasRedVeil: boolean;
    isWearingVeil: boolean;
    assimilation: number;
    breathStamina: number;
    isHoldingBreath: boolean;
    hidingSpotName: string | null;
    target: Interactable | null;
  }): void {
    const {
      hasRedVeil,
      isWearingVeil,
      assimilation,
      breathStamina,
      isHoldingBreath,
      hidingSpotName,
      target,
    } = params;

    // Red Veil Silk & Tassel CSS overlay + lock/unlock state on mobile button
    this.redVeilOverlay.classList.toggle('wearing', isWearingVeil);
    this.touchVeilBtn.classList.toggle('active', isWearingVeil);
    this.touchVeilBtn.style.opacity = hasRedVeil ? '1' : '0.38';

    // Assimilation meter & creeping crimson vignette
    const pct = Math.round(assimilation);
    this.assimilationValue.textContent = `${pct}%`;
    this.assimilationBar.style.width = `${assimilation.toFixed(1)}%`;

    const norm = assimilation / 100;
    document.documentElement.style.setProperty('--assimilation', norm.toFixed(3));
    this.assimilationVignette.classList.toggle('danger', assimilation >= 68);

    // Breath meter & subtle focus vignette
    this.breathValue.textContent = `${Math.round(breathStamina)}%`;
    this.breathBar.style.width = `${breathStamina.toFixed(1)}%`;
    this.breathMeterBlock.style.opacity = isHoldingBreath || breathStamina < 99 ? '1' : '0.45';
    document.documentElement.style.setProperty('--breath-fx', isHoldingBreath ? '1' : '0');

    // Vision / Hiding status badge
    const isHiding = Boolean(hidingSpotName);
    this.visionBadge.classList.toggle('veil-on', isWearingVeil);
    this.visionBadge.classList.toggle('hiding', isHiding && !isWearingVeil);
    if (isHiding && isWearingVeil) {
      this.visionBadge.textContent = `${hidingSpotName}躲藏 · 阴界视界`;
    } else if (isHiding) {
      this.visionBadge.textContent = `${hidingSpotName}躲藏中`;
    } else if (isWearingVeil) {
      this.visionBadge.textContent = '红盖头 · 阴界视界';
    } else {
      this.visionBadge.textContent = '常世视界';
    }

    // Crosshair & interaction prompt
    const hasTarget = Boolean(target);
    this.crosshair.classList.toggle('targeted', hasTarget);
    this.touchInteractBtn.classList.toggle('highlight', hasTarget);

    if (target) {
      this.interactPrompt.classList.remove('hidden');
      this.interactPrompt.textContent = this.isTouchDevice
        ? `点击【交互】${target.label}`
        : `[E] ${target.label}`;
    } else {
      this.interactPrompt.classList.add('hidden');
    }
  }

  public showMessage(text: string, durationMs = 4200): void {
    this.messageToast.textContent = text;
    this.messageToast.classList.remove('hidden');

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.messageToast.classList.add('hidden');
      this.toastTimer = null;
    }, durationMs);
  }

  public clearMessage(): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.messageToast.classList.add('hidden');
  }
}
