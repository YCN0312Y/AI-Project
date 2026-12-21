import './style.css';
import * as THREE from 'three';
import { MansionScene } from './scene/MansionScene';
import { FirstPersonController } from './controls/FirstPersonController';
import { VeilSystem } from './mechanics/VeilSystem';
import { CaughtSequence } from './mechanics/CaughtSequence';
import { EvacuationSystem } from './mechanics/EvacuationSystem';
import { HorrorAudio } from './audio/HorrorAudio';
import { UIManager } from './ui/UIManager';
import { GhostBrideAI } from './entities/GhostBrideAI';
import { CandleSlot, GameOverReason, GamePhase, Interactable, ParlorCupSlot, RelicId } from './types';

class GhostBrideGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly mansion: MansionScene;
  private readonly bride: GhostBrideAI;
  private readonly controller: FirstPersonController;
  private readonly veil: VeilSystem;
  private readonly evacuation: EvacuationSystem;
  private readonly audio: HorrorAudio;
  private readonly ui: UIManager;

  private phase: GamePhase = 'title';
  private phaseBeforePause: 'playing' | 'EVACUATION' = 'playing';
  private currentTarget: Interactable | null = null;
  private lastTime = performance.now();
  private elapsed = 0;
  private runElapsed = 0;

  // Brief spine-chilling close-up stare sequence & auto-restart countdown when caught by 沈红绫
  private readonly capture = new CaughtSequence();
  private autoRestartRemaining = 0;

  // V2.0 Five-Room Interlocked Folklore Chain State
  private hasRedVeil = false;
  private parlorLitCups: ParlorCupSlot[] = [];
  private parlorSolved = false;
  private hasBrassKey = false;
  private hasTinder = false;
  private hasCrank = false;
  private wellCrankInstalled = false;
  private wellProgress = 0;
  private westUnlocked = false;
  private readonly collectedRelics = new Set<RelicId>();
  private litCandles: CandleSlot[] = [];
  private candlePuzzleSolved = false;
  private ritualBroken = false;
  private barrierWarnCooldown = 0;
  private exploreMode = false;
  private readonly tempCamForward = new THREE.Vector3();

  private readonly maxPixelRatio: number;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

    const isMobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches);
    // Cap DPR to 1.5 desktop / 1.35 mobile (slashes fragment fillrate by ~45% on HiDPI screens with crisp visuals)
    this.maxPixelRatio = isMobile ? 1.35 : 1.5;

    // Performance-optimized WebGLRenderer: zero 6-pass cubemap shadow maps, no MSAA overhead on mobile
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.camera = new THREE.PerspectiveCamera(
      66,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.08,
      120
    );

    // Core subsystems
    this.mansion = new MansionScene();
    this.audio = new HorrorAudio();
    this.evacuation = new EvacuationSystem();

    this.veil = new VeilSystem(this.camera, () => {
      if (this.phase === 'EVACUATION' && this.evacuation.lookBackTimer >= 0.35 &&
          this.bride.hasClearSight(this.camera.position)) {
        this.triggerForcedLookBackLunge();
      } else {
        this.handleGameOver('assimilation');
      }
    });

    this.bride = new GhostBrideAI(this.mansion.scene, {
      onWarningStart: () => {
        this.audio.playSuonaWarning();
      },
      onBrideStepChime: (vol) => {
        this.audio.playBrideStepChime(vol);
      },
      onSpotPlayer: () => {
        this.audio.playSpotSting();
      },
      onWardrobeSlam: (mode) => {
        this.audio.playWardrobeSlam(mode);
      },
      onWardrobeRoar: () => {
        return this.audio.playWardrobeRoar();
      },
      onWardrobeThreat: () => {
        const { text, duration } = this.audio.playWardrobeThreat();
        this.ui.showMessage(text, Math.ceil(duration * 1000) + 400);
        return duration;
      },
      onWardrobeGrab: () => {
        this.audio.playCaughtScreech();
      },
      isVoicePlaying: () => this.audio.isBrideSpeaking(),
    }, this.mansion.getBrideObstacles());

    this.controller = new FirstPersonController(this.camera, this.canvas, {
      onToggleVeil: () => this.handleToggleVeil(),
      onInteract: () => this.handleInteract(),
      onFootstep: (onStone) => this.audio.playFootstep(onStone),
      onPointerLockChange: (locked, wasLocked) => this.handlePointerLockChange(locked, wasLocked),
      onTouchModeDetected: () => this.ui.enableTouchMode(),
      onPauseToggle: () => this.togglePause(),
      onDebugEvacuation: () => this.triggerDebugEvacuation(),
      onToggleExploreMode: () => this.toggleExploreMode(),
      onToggleInspectLight: () => this.toggleInspectLight(),
    });

    this.ui = new UIManager(this.controller.isTouchDevice, {
      onStart: () => this.startGame(),
      onStartExplore: () => this.toggleExploreMode(true),
      onResume: () => this.resumeGame(),
      onRestart: () => this.restartGame(),
      onQuit: () => this.quitToTitle(),
      onOpenTutorial: (fromTitle) => this.openTutorial(fromTitle),
      onTutorialClosed: () => this.handleTutorialClosed(),
      onOpenSettings: () => this.openSettings(),
      onSettingsClosed: (resumeNow) => this.handleSettingsClosed(resumeNow),
      onToggleVeil: () => this.handleToggleVeil(),
      onInteract: () => this.handleInteract(),
      onJump: () => this.controller.triggerJump(),
      onHoldBreathChange: (holding) => this.controller.setTouchHoldBreath(holding),
      onToggleMute: () => {
        const next = !this.audio.getMuted();
        this.audio.setMuted(next);
        return next;
      },
      onSetVolume: (vol) => {
        this.audio.setVolume(vol);
        return { muted: this.audio.getMuted(), volume: this.audio.getVolume() };
      },
      onDebugEvacuation: () => this.triggerDebugEvacuation(),
      onToggleExploreMode: () => this.toggleExploreMode(),
      onToggleInspectLight: () => this.toggleInspectLight(),
    });

    this.controller.bindJoystickElements(this.ui.joystickBase, this.ui.joystickKnob);
    this.syncObjectives();

    this.canvas.addEventListener('click', () => {
      if (
        !this.capture.active &&
        (this.phase === 'playing' || this.phase === 'EVACUATION') &&
        !this.evacuation.isSequenceLocked() &&
        !this.controller.isTouchDevice &&
        !this.controller.isLocked
      ) {
        this.controller.requestPointerLock();
      }
    });

    const onViewportResize = () => {
      this.handleResize();
      window.setTimeout(() => this.handleResize(), 150);
      window.setTimeout(() => this.handleResize(), 400);
    };
    window.addEventListener('resize', onViewportResize);
    window.addEventListener('orientationchange', onViewportResize);
    window.visualViewport?.addEventListener('resize', onViewportResize);

    this.ui.setPhase('title');
    // Pre-warm one 3D frame so shaders compile immediately; pause 3D rendering while on the dedicated Title Screen
    this.renderer.render(this.mansion.scene, this.camera);
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('explore') === '1') {
      this.toggleExploreMode(true);
    }
    this.animate(performance.now());
  }

  private toggleInspectLight(): void {
    if (!import.meta.env.DEV || this.capture.active) return;
    this.mansion.inspectLightMode = !this.mansion.inspectLightMode;
    this.ui.setExploreModeState(this.exploreMode, this.mansion.inspectLightMode);
    this.ui.showMessage(
      this.mansion.inspectLightMode
        ? '已开启【巡检补光】（按 L 可随时关闭查看真实暗黑光照）'
        : '已关闭【巡检补光】，恢复真实阴森光照氛围。',
      2600
    );
  }

  private toggleExploreMode(forceEnable?: boolean): void {
    if (!import.meta.env.DEV || this.capture.active) return;
    this.audio.unlock();
    const enable = forceEnable !== undefined ? forceEnable : !this.exploreMode;

    if (!enable) {
      this.exploreMode = false;
      this.mansion.inspectLightMode = false;
      this.ui.setExploreModeState(false, false);
      this.restartGame();
      return;
    }

    this.exploreMode = true;
    this.autoRestartRemaining = 0;
    this.ui.setGameOverCountdown(null);
    this.audio.stopBrideWarningMusic();
    this.audio.stopEvacuationLoop();
    this.bride.reset();
    this.mansion.spirits.reset();
    this.audio.resetVoices();
    this.evacuation.reset();
    this.veil.reset();
    this.controller.setVisualShake(0, 0);
    this.ui.setLookBackVisuals(0, false);
    this.ui.setFadeAlpha(0);

    // Unlock all rooms & reveal altar scroll so the user can freely inspect every room and prop!
    this.mansion.unlockAllForExplore();
    this.hasRedVeil = true;
    const veilPickup = this.mansion.interactables.find((i) => i.type === 'veil-item');
    if (veilPickup) {
      veilPickup.collected = true;
      veilPickup.disabled = true;
      if (veilPickup.object) veilPickup.object.visible = false;
    }
    this.mansion.inspectLightMode = true;
    this.ui.setExploreModeState(true, true);

    this.phase = 'playing';
    this.phaseBeforePause = 'playing';
    this.controller.active = true;
    this.ui.setPhase('playing');
    this.ui.setWarningBanner('浏览地图模式（无鬼 · 全门解锁 · 按 L 切换补光 · F 仍可看红盖头视界）', false);
    this.ui.showMessage(
      '已进入【无鬼浏览地图模式】！鬼新娘已停机，全宅房门已敞开，按 L 可随时开关巡检补光，按 F 可随时切换红盖头查看阴界物件。',
      5500
    );

    if (!this.controller.isTouchDevice) {
      this.controller.requestPointerLock();
    }
  }

  private syncObjectives(): void {
    this.ui.updateObjectives({
      hasRedVeil: this.hasRedVeil,
      parlorSolved: this.parlorSolved,
      hasKey: this.hasBrassKey,
      hasTinder: this.hasTinder,
      hasCrank: this.hasCrank,
      westUnlocked: this.westUnlocked,
      wellProgress: this.wellProgress,
      collected: this.collectedRelics,
      ritualBroken: this.ritualBroken,
      isEvac: this.phase === 'EVACUATION',
      ghostWallSeen: this.evacuation.ghostWallCount > 0,
    });
  }

  private startGame(): void {
    this.audio.unlock();
    this.audio.playBrideStepChime(0.36);

    this.runElapsed = 0;
    this.phase = 'playing';
    this.phaseBeforePause = 'playing';
    this.controller.active = true;
    this.ui.setPhase('playing');
    this.syncObjectives();

    if (!this.controller.isTouchDevice) {
      this.controller.requestPointerLock();
      this.ui.showMessage(
        '跨过红门槛进入大宅，左侧地板上遗落着一方【大红盖头】——先按 [E] 拾取，再窥破宅内真相！',
        6500
      );
    } else {
      this.ui.showMessage(
        '跨过红门槛进入大宅，左侧地板上落着一方【大红盖头】——先走近点【交互】拾取！',
        6500
      );
    }
  }

  private resumeGame(): void {
    this.audio.unlock();
    this.phase = this.phaseBeforePause;
    this.controller.active = !this.evacuation.isSequenceLocked();
    this.ui.setPhase(this.phase);
    if (!this.controller.isTouchDevice) {
      this.controller.requestPointerLock();
    }
  }

  private restartGame(): void {
    this.audio.unlock();
    this.audio.stopBrideWarningMusic();
    this.audio.stopEvacuationLoop();

    this.capture.stop(this.bride);
    this.audio.resetVoices();
    this.mansion.resetRelics();
    this.bride.reset();
    this.veil.reset();
    this.evacuation.reset();
    this.controller.setVisualShake(0, 0);
    this.controller.resetPosition();

    this.exploreMode = false;
    this.mansion.inspectLightMode = false;
    this.ui.setExploreModeState(false, false);
    this.hasRedVeil = false;
    this.parlorLitCups = [];
    this.parlorSolved = false;
    this.hasBrassKey = false;
    this.hasTinder = false;
    this.hasCrank = false;
    this.wellCrankInstalled = false;
    this.wellProgress = 0;
    this.westUnlocked = false;
    this.collectedRelics.clear();
    this.litCandles = [];
    this.candlePuzzleSolved = false;
    this.ritualBroken = false;
    this.runElapsed = 0;
    this.autoRestartRemaining = 0;
    this.ui.setGameOverCountdown(null);

    this.ui.clearMessage();
    this.ui.setWarningBanner(null);
    this.ui.setLookBackVisuals(0, false);
    this.ui.setFadeAlpha(0);
    this.syncObjectives();

    this.phase = 'playing';
    this.phaseBeforePause = 'playing';
    this.controller.active = true;
    this.ui.setPhase('playing');

    if (!this.controller.isTouchDevice) {
      this.controller.requestPointerLock();
    }
    this.ui.showMessage('你重新回到了沈府前院……先跨入大门在左侧地板拾取【大红盖头】吧！', 4200);
  }

  private quitToTitle(): void {
    this.capture.stop(this.bride);
    this.audio.stopBrideWarningMusic();
    this.audio.stopEvacuationLoop();
    this.audio.resetVoices();
    this.mansion.resetRelics();
    this.bride.reset();
    this.veil.reset();
    this.evacuation.reset();
    this.controller.setVisualShake(0, 0);
    this.controller.resetPosition();
    this.controller.active = false;
    this.controller.exitPointerLock();

    this.exploreMode = false;
    this.mansion.inspectLightMode = false;
    this.ui.setExploreModeState(false, false);
    this.hasRedVeil = false;
    this.parlorLitCups = [];
    this.parlorSolved = false;
    this.hasBrassKey = false;
    this.hasTinder = false;
    this.hasCrank = false;
    this.wellCrankInstalled = false;
    this.wellProgress = 0;
    this.westUnlocked = false;
    this.collectedRelics.clear();
    this.litCandles = [];
    this.candlePuzzleSolved = false;
    this.ritualBroken = false;
    this.runElapsed = 0;
    this.autoRestartRemaining = 0;
    this.ui.setGameOverCountdown(null);
    this.ui.clearMessage();
    this.ui.setWarningBanner(null);
    this.ui.setLookBackVisuals(0, false);
    this.ui.setFadeAlpha(0);
    this.syncObjectives();

    this.phase = 'title';
    this.phaseBeforePause = 'playing';
    this.ui.setPhase('title');
  }

  /**
   * V1.2 Enters EVACUATION blood-night climax phase (on 3/3 submission or F8/[测试撤离]).
   */
  private enterEvacuation(): void {
    this.ritualBroken = true;
    this.phase = 'EVACUATION';
    this.phaseBeforePause = 'EVACUATION';

    const activeSpot = this.mansion.getActiveHidingSpot();
    if (activeSpot) {
      this.controller.exitHidingSpot(activeSpot);
    }

    // Automatically dissolves Red Threshold barrier & opens outer exit gate!
    this.mansion.setEvacuationMode(true);
    this.evacuation.start();

    const altar = this.mansion.interactables.find((i) => i.id === 'bridal-door');
    if (altar) altar.label = '冥婚阵已破（冲出前院大门！）';
    const outerGate = this.mansion.interactables.find((i) => i.id === 'outer-gate');
    if (outerGate) outerGate.label = '冲出院外大门逃离';

    this.bride.enterEvacuationChase(
      this.camera.position,
      12.0,
      this.mansion.anchors.brideMinZ
    );

    this.audio.playRitualBreak();
    this.audio.startEvacuationLoop();

    this.controller.active = true;
    this.ui.setPhase('EVACUATION');
    this.syncObjectives();
    this.ui.setWarningBanner('幻境已碎，阴宅现形——吉时已到，切莫回头', true);
    this.ui.showMessage('三件信物破阵，幻境彻底崩塌！洁净喜宅全是虚妄——红门槛结界已散，快冲向大门，切莫回头！', 5200);
  }

  /**
   * V1.2 Quick Debug Shortcut (F8 or corner [测试撤离] button) — dissolves V1.3 barrier & jumps straight to EVACUATION!
   */
  private triggerDebugEvacuation(): void {
    if (!import.meta.env.DEV || this.capture.active) return;
    this.audio.unlock();
    this.audio.stopBrideWarningMusic();
    this.audio.stopEvacuationLoop();

    this.hasRedVeil = true;
    this.parlorSolved = true;
    this.hasBrassKey = true;
    this.hasTinder = true;
    this.hasCrank = true;
    this.wellCrankInstalled = true;
    this.wellProgress = 4;
    this.autoRestartRemaining = 0;
    this.ui.setGameOverCountdown(null);
    this.westUnlocked = true;
    this.candlePuzzleSolved = true;
    const allRelics: RelicId[] = ['shoe', 'scroll', 'seal'];
    for (const r of allRelics) {
      this.collectedRelics.add(r);
    }
    for (const item of this.mansion.interactables) {
      if (item.type === 'relic' || item.type === 'key-item' || item.type === 'shoe-puzzle' || item.type === 'veil-item') {
        item.collected = true;
        item.disabled = true;
        if (item.object) item.object.visible = false;
      }
    }

    this.veil.reset();
    this.evacuation.reset();
    this.controller.setVisualShake(0, 0);
    this.ui.setLookBackVisuals(0, false);
    this.ui.setFadeAlpha(0);

    // Ensure player starts in main corridor facing +Z toward exit if currently outside or in wings
    if (
      this.phase === 'title' ||
      this.phase === 'gameover' ||
      this.phase === 'victory' ||
      this.camera.position.z > 2.0 ||
      Math.abs(this.camera.position.x) > 1.7
    ) {
      this.controller.setPose(
        this.mansion.anchors.loopResetX,
        1.62,
        this.mansion.anchors.loopResetZ,
        Math.PI,
        -0.02
      );
    }

    this.enterEvacuation();
    if (!this.controller.isTouchDevice) {
      this.controller.requestPointerLock();
    }
  }

  private handlePointerLockChange(locked: boolean, wasLocked: boolean): void {
    if (this.controller.isTouchDevice) return;
    if (
      !locked &&
      wasLocked &&
      !this.capture.active &&
      (this.phase === 'playing' || this.phase === 'EVACUATION') &&
      !this.evacuation.isSequenceLocked()
    ) {
      this.phaseBeforePause = this.phase;
      this.phase = 'paused';
      this.controller.active = false;
      this.ui.setPhase('paused');
    }
  }

  private openTutorial(fromTitle: boolean): void {
    if (this.capture.active) return;
    if (!fromTitle && (this.phase === 'playing' || this.phase === 'EVACUATION')) {
      this.phaseBeforePause = this.phase;
      this.phase = 'paused';
      this.controller.active = false;
      this.controller.exitPointerLock();
      this.ui.setPhase('paused');
    }
    this.ui.tutorial.open(fromTitle, 0);
  }

  private handleTutorialClosed(): void {
    // If opened from Settings modal, stay right in the Settings screen!
    if (this.ui.isSettingsOpen) return;
    // On mobile (no ESC pause needed), closing mid-game tutorial can resume immediately;
    // on PC, staying on pause screen lets player click "继续探索" to re-lock pointer cleanly.
    if (this.phase === 'paused' && this.controller.isTouchDevice) {
      this.resumeGame();
    }
  }

  private openSettings(): void {
    if (this.capture.active) return;
    if (this.phase === 'playing' || this.phase === 'EVACUATION') {
      this.phaseBeforePause = this.phase;
      this.phase = 'paused';
      this.controller.active = false;
      this.controller.exitPointerLock();
      this.ui.setPhase('paused');
    }
    this.ui.openSettings(this.audio.getMuted(), this.audio.getVolume());
  }

  private handleSettingsClosed(resumeImmediately: boolean): void {
    if (this.phase === 'paused' && resumeImmediately) {
      this.resumeGame();
    }
  }

  private togglePause(): void {
    if (this.capture.active || this.ui.tutorial.visible || this.ui.isSettingsOpen) return;
    if (
      (this.phase === 'playing' || this.phase === 'EVACUATION') &&
      !this.evacuation.isSequenceLocked()
    ) {
      this.phaseBeforePause = this.phase;
      this.phase = 'paused';
      this.controller.active = false;
      this.ui.setPhase('paused');
    } else if (this.phase === 'paused') {
      this.resumeGame();
    }
  }

  private handleToggleVeil(): void {
    if (this.capture.active ||
      (this.phase !== 'playing' && this.phase !== 'EVACUATION') ||
      this.evacuation.isSequenceLocked()
    ) {
      return;
    }
    if (!this.hasRedVeil) {
      this.ui.showMessage('你还没有红盖头！请先跨过红门槛，在左侧地板上拾取【大红盖头】。', 3000);
      return;
    }
    const wearing = this.veil.toggle();
    this.audio.playVeilToggle(wearing);

    if (this.phase === 'EVACUATION') {
      if (wearing) {
        this.ui.showMessage('红盖头遮目——地上浮现出一条发光的暗红丝线与血脚印，循它冲出大门！', 3400);
      } else {
        this.ui.showMessage('你掀开了红盖头，移速恢复，但阴界红线隐去了……', 2400);
      }
      return;
    }

    if (wearing) {
      this.ui.showMessage('披上红盖头——墙上血字、真鞋煞气与阴界器物浮现了（注意同化值）', 3200);
    } else {
      this.ui.showMessage('掀开红盖头，和她拉开距离，同化值就会慢慢回落。', 2400);
    }
  }

  private handleInteract(): void {
    if (this.capture.active ||
      (this.phase !== 'playing' && this.phase !== 'EVACUATION') ||
      this.evacuation.isSequenceLocked()
    ) {
      return;
    }
    const target = this.currentTarget;
    if (!target) {
      this.ui.showMessage('附近没有可交互的物件。', 1800);
      return;
    }

    // 1. Wardrobes and other hiding spots
    if (target.type === 'hide' && target.hideSpotId) {
      if (this.phase === 'EVACUATION') {
        this.ui.showMessage('血夜降临，躲藏处已挡不住她——不要停留，冲向大门！', 2800);
        return;
      }
      const spot = this.mansion.getHidingSpot(target.hideSpotId);
      if (!spot) return;

      this.audio.playWoodCreak();
      if (spot.isInside) {
        if (this.bride.isBreachingWardrobe) return;
        this.controller.exitHidingSpot(spot);
        this.ui.showMessage(`你小心翼翼地离开了${spot.name}。`, 2200);
      } else {
        // Test if Ghost Bride was chasing or saw the player enter THIS wooden wardrobe BEFORE moving camera inside!
        const hideReaction = this.exploreMode
          ? 'none'
          : this.bride.onPlayerEnteredHidingSpot(
              spot,
              this.camera.position,
              this.mansion.wallOccluders
            );
        this.controller.enterHidingSpot(spot);
        // For angry_mark / breaching, let the 3D slamming animation, rattling doors & blood handprint speak — NO text spoilers!
        if (hideReaction === 'none') {
          this.ui.showMessage(spot.peekHint, 4000);
        } else {
          this.ui.clearMessage();
        }
      }
      return;
    }

    // 2. Wing Doors (West Wing Door, East Wing Door, West/East Backyard Doors)
    if (target.type === 'wing-door' && target.doorId) {
      const door = this.mansion.wingDoors.get(target.doorId);
      if (!door) return;

      if (door.isLocked) {
        if (door.id === 'west-door' && this.hasBrassKey) {
          this.mansion.unlockAndOpenWingDoor('west-door');
          this.westUnlocked = true;
          this.audio.playDoorUnlock();
          this.syncObjectives();
          this.ui.showMessage(
            '用【红绳铜钥匙】打开了西厢房木门！室内摆着三双红绣鞋，记得披红盖头辨真假。',
            4600
          );
        } else {
          this.audio.playBarrierHum();
          this.ui.showMessage(door.lockedHint, 4000);
        }
      } else {
        this.mansion.toggleWingDoor(door.id);
        this.audio.playWoodCreak();
        if (!this.exploreMode) {
          this.bride.hearNoise(this.camera.position, 10.5);
        }
      }
      return;
    }

    // 2.5 Entrance Red Bridal Veil pickup (must pick up before player can use Red Veil!)
    if (target.type === 'veil-item' && !target.collected) {
      target.collected = true;
      target.disabled = true;
      if (target.object) target.object.visible = false;
      this.hasRedVeil = true;
      this.audio.playRelicPickup();
      this.audio.playVeilToggle(false);
      this.syncObjectives();
      this.ui.showMessage(
        '拾取了【大红盖头】！按 [F]（或点【红盖头】）窥破会客厅三处铜爵上的血字「一、二、三」，按序敬酒开暗格！',
        5600
      );
      return;
    }

    // 2.6 Calming Sandalwood Incense Burner (1-time -45% assimilation + full breath!)
    if (target.type === 'calming-incense' && !target.collected) {
      target.collected = true;
      target.disabled = true;
      if (target.object) target.object.visible = false;
      this.veil.assimilation = Math.max(0, this.veil.assimilation - 45);
      this.veil.breathStamina = 100;
      this.audio.playCalmingIncense();
      this.ui.showMessage('清冽檀香入鼻——同化值骤降 45%，呼吸彻底平复！', 3800);
      return;
    }

    // 2.7 Guest Parlor Dual-World 3-Goblet Ritual (一 → 二 → 三 -> unlocks Brass Key!)
    if (target.type === 'parlor-cup' && target.parlorCupSlot) {
      if (this.parlorSolved) {
        this.ui.showMessage('会客厅三处铜爵已依血序敬毕，西墙条案暗格已经打开。', 2600);
        return;
      }
      const slot = target.parlorCupSlot;
      if (this.parlorLitCups.includes(slot)) {
        this.ui.showMessage('这尊铜爵已经敬过了。', 1800);
        return;
      }
      const expected = this.mansion.v20Front.parlorSequence[this.parlorLitCups.length];
      if (slot === expected) {
        this.parlorLitCups.push(slot);
        this.mansion.setParlorCupLit(slot, true);
        this.audio.playCandleLight();
        if (this.parlorLitCups.length >= 3) {
          this.parlorSolved = true;
          this.mansion.revealParlorBrassKey();
          this.audio.playRelicPickup();
          this.audio.playDoorUnlock();
          this.syncObjectives();
          this.ui.showMessage(
            '三处铜爵依「一、二、三」血序敬毕！西墙条案暗格弹开，露出【红绳铜钥匙】！',
            5200
          );
        } else {
          this.ui.showMessage(`铜爵燃起幽火（已敬 ${this.parlorLitCups.length}/3 处）……`, 2200);
        }
      } else {
        this.parlorLitCups = [];
        this.mansion.resetAllParlorCups();
        this.audio.playPorcelainBreak();
        this.veil.addAssimilation(12);
        if (!this.exploreMode) {
          this.bride.alertToRoom('parlor');
        }
        this.ui.showMessage(
          '敬酒顺序错了！铜爵震裂发出脆响（同化值 +12），鬼新娘正朝会客厅飘来——披红盖头看清「一、二、三」再敬！',
          4800
        );
      }
      return;
    }

    // 2.8 Old Kitchen Tool #1: 【引魂火折子】 from Stove Firebox (loud iron clang alerts Bride!)
    if (target.type === 'kitchen-tinder' && !target.collected) {
      target.collected = true;
      target.disabled = true;
      if (target.object) target.object.visible = false;
      this.hasTinder = true;
      this.audio.playIronClang();
      this.audio.playRelicPickup();
      if (!this.exploreMode) {
        this.bride.alertToRoom('kitchen');
      }
      this.syncObjectives();
      this.ui.showMessage(
        '从灶膛取出【引魂火折子】（可点燃东厢房红烛）！铁锅碰撞巨响惊动了沈红绫——快躲进灶房木柜！',
        5400
      );
      return;
    }

    // 2.9 Old Kitchen Tool #2: 【古井辘轳摇把】 from Rice Vat (Red Veil only!)
    if (target.type === 'kitchen-crank' && !target.collected) {
      target.collected = true;
      target.disabled = true;
      if (target.object) target.object.visible = false;
      this.hasCrank = true;
      this.veil.addAssimilation(10);
      this.audio.playRelicPickup();
      if (!this.exploreMode) {
        this.bride.hearNoise(this.camera.position, 14);
      }
      this.syncObjectives();
      this.ui.showMessage(
        '从米缸惨白鬼手中硬抢出了【古井辘轳摇把】（同化值 +10）！可拿去后院古井打捞沉在井底的喜印！',
        5200
      );
      return;
    }

    // 2.10 Backyard Ancient Well 4-Stage Loud Winch (install crank + crank 4 times, each crank attracts Bride!)
    if (target.type === 'well-winch') {
      if (!this.hasCrank) {
        this.audio.playBarrierHum();
        this.ui.showMessage(
          '古井辘轳缺了铁摇把，井底似乎沉着发光的喜印……先去【老灶房】披红盖头搜搜大米缸吧！',
          4600
        );
        return;
      }
      if (!this.wellCrankInstalled) {
        this.wellCrankInstalled = true;
        this.mansion.setWellCrankInstalled(true);
        this.audio.playDoorUnlock();
        this.ui.showMessage(
          '已装上【古井辘轳摇把】！再次交互摇动辘轳打捞喜印——注意：每次摇动都会发出巨响引来鬼新娘！',
          5000
        );
        return;
      }
      if (this.wellProgress < 4) {
        this.wellProgress += 1;
        this.mansion.setWellBucketStage(this.wellProgress);
        this.audio.playWellWindlassCreak();
        if (!this.exploreMode) {
          this.bride.alertToRoom('backyard');
        }
        this.syncObjectives();
        if (this.wellProgress >= 4) {
          this.audio.playRelicPickup();
          this.ui.showMessage(
            '木桶终于摇上井口（4/4）！【破煞喜印】已浮现石台——披红盖头快抢走，鬼新娘正扑向后院！',
            5400
          );
        } else {
          this.ui.showMessage(
            `嘎吱——木桶缓缓升起（${this.wellProgress}/4）！辘轳巨响已惊动沈红绫冲向后院，快先躲进衣柜避风头！`,
            4800
          );
        }
      }
      return;
    }

    // 3. Functional Key Item: 红绳铜钥匙 (seals Red Threshold barrier immediately!)
    if (target.type === 'key-item' && !target.collected) {
      target.collected = true;
      target.disabled = true;
      if (target.object) target.object.visible = false;
      this.hasRedVeil = true;
      this.hasBrassKey = true;

      const dowryClue = this.mansion.interactables.find((i) => i.id === 'dowry-shoes');
      if (dowryClue) {
        dowryClue.message = '你已在会客厅暗格取得【红绳铜钥匙】，快去开启主廊左侧的西厢房木门！';
      }

      // Raise Red Threshold seal barrier to block retreating to courtyard!
      this.mansion.setThresholdSealed(true);
      this.audio.playRelicPickup();
      this.audio.playBarrierHum();
      this.syncObjectives();
      this.ui.showMessage(target.message ?? '获得【红绳铜钥匙】！红色门槛已升起暗红结界！', 5200);
      return;
    }

    // 4. West Wing True/Fake Bridal Shoes Puzzle (信物 1/3: 沾血红绣鞋)
    if (target.type === 'shoe-puzzle' && target.shoeIndex !== undefined) {
      const idx = target.shoeIndex;
      const isTrue = idx === this.mansion.v13.trueShoeIndex;

      if (this.veil.isWearing && isTrue) {
        this.mansion.collectTrueShoe();
        this.collectedRelics.add('shoe');
        this.audio.playRelicPickup();
        this.syncObjectives();
        this.checkAllRelicsCollected();
        this.ui.showMessage(
          `获得信物 (${this.collectedRelics.size}/3)【沾血红绣鞋】！下一步进【老灶房】取【引魂火折子】与【辘轳摇把】，再去东厢房敬烛！`,
          5400
        );
      } else {
        // Fake shoe OR grabbed unveiled -> shrill laugh + +14 assimilation + alert Ghost Bride rushing to West Wing!
        this.audio.playFakeShoeLaugh();
        this.veil.addAssimilation(14);
        if (!this.exploreMode) {
          this.bride.alertToRoom('west');
        }
        if (!isTrue) {
          this.mansion.vanishFakeShoe(idx);
          this.ui.showMessage(
            '假绣鞋化作黑烟消散（同化值 +14）！尖笑惊动了鬼新娘——快躲进床底或衣柜，披盖头照梳妆镜可辨真鞋方位！',
            5000
          );
        } else {
          this.ui.showMessage(
            '未披红盖头触碰阴物，煞气反噬（同化值 +14）惊动了鬼新娘！快躲避，稍后披红盖头再取沾血真鞋！',
            4800
          );
        }
      }
      return;
    }

    // 5. East Wing 3-Candle Order Puzzle (requires Kitchen Tinderbox! -> 信物 2/3: 合婚庚帖)
    if (target.type === 'candle' && target.candleSlot) {
      if (this.candlePuzzleSolved) {
        this.ui.showMessage('三盏红烛已依序燃亮，供案暗格与后院后门均已开启。', 2600);
        return;
      }
      if (!this.hasTinder) {
        this.audio.playBarrierHum();
        this.ui.showMessage(
          '红烛冰冷潮湿，徒手点不着！先去【老灶房】大土灶膛取【引魂火折子】借阴火！',
          4600
        );
        return;
      }

      const slot = target.candleSlot;
      if (this.litCandles.includes(slot)) {
        this.ui.showMessage('这盏红烛已经点亮了。', 1800);
        return;
      }

      const expected = this.mansion.v13.candleSequence[this.litCandles.length];
      if (slot === expected) {
        this.litCandles.push(slot);
        this.mansion.setCandleLit(slot, true);
        this.audio.playCandleLight();

        if (this.litCandles.length >= 3) {
          this.candlePuzzleSolved = true;
          this.mansion.revealEastScroll();
          this.mansion.unlockAndOpenWingDoor('east-back-door');
          this.audio.playRelicPickup();
          this.audio.playDoorUnlock();
          this.ui.showMessage(
            '三烛依序点亮！供案暗格亮起显现【合婚庚帖】，通往后院暗廊的后门也已敞开！',
            5200
          );
        } else {
          this.ui.showMessage(`红烛燃起（已敬 ${this.litCandles.length}/3 盏）……`, 2000);
        }
      } else {
        // Wrong order: extinguish all 3, +15 assimilation, gong crash, alert Ghost Bride to East Wing!
        this.litCandles = [];
        this.mansion.resetAllCandles();
        this.veil.addAssimilation(15);
        this.audio.playGhostWallLoop();
        if (!this.exploreMode) {
          this.bride.alertToRoom('east');
        }
        this.ui.showMessage(
          '敬烛顺序有误！三烛齐灭、同化值 +15，铜锣惊动了鬼新娘！快躲进东厢房木衣柜，披红盖头看清东墙血字口诀！',
          5200
        );
      }
      return;
    }

    // 6. Spirit Relics: 合婚庚帖 (East Wing) & 破煞喜印 (Backyard Dry Well)
    if (target.type === 'relic' && target.relicId && !target.collected) {
      target.collected = true;
      target.disabled = true;
      if (target.object) target.object.visible = false;
      if (target.relicId === 'scroll') {
        this.mansion.v13.eastAltarGlow.visible = false;
      }
      this.collectedRelics.add(target.relicId);
      this.audio.playRelicPickup();

      // Collecting Relic 3 (破煞喜印) in Backyard opens West Wing back side-door for full loop!
      if (target.relicId === 'seal') {
        this.mansion.unlockAndOpenWingDoor('west-back-door');
        this.audio.playDoorUnlock();
      }

      this.syncObjectives();
      this.checkAllRelicsCollected();
      this.ui.showMessage(
        `${target.message ?? '已获得阴界信物！'}（当前信物 ${this.collectedRelics.size}/3）`,
        5000
      );
      return;
    }

    // 7. Far-end Bridal Altar Submission -> Automatically enters V1.2 EVACUATION when 3/3!
    if (target.id === 'bridal-door') {
      if (this.phase === 'EVACUATION' || this.ritualBroken) {
        this.ui.showMessage('吉时已到！切莫回头，快冲出前院大门！', 3000);
      } else if (this.collectedRelics.size >= 3) {
        this.enterEvacuation();
      } else {
        this.ui.showMessage(
          `拜堂喜桌被冥婚阴气封锁，还需在西厢房、东厢房与后院集齐剩余 ${3 - this.collectedRelics.size} 件信物方可提交破阵。`,
          4600
        );
      }
      return;
    }

    // 8. Outer Courtyard Gate
    if (target.id === 'outer-gate') {
      if (this.phase === 'EVACUATION') {
        this.ui.showMessage('大门已敞开，直接跨过门槛冲出去！', 2400);
      } else {
        this.ui.showMessage(
          '院门被冥婚铁锁死死扣住。先入沈府大宅集齐 3 件信物，回到尽头拜堂喜桌提交破阵！',
          4600
        );
      }
      return;
    }

    if (target.message) {
      this.ui.showMessage(target.message, 4400);
    }
  }

  private checkAllRelicsCollected(): void {
    if (this.collectedRelics.size >= 3) {
      const altar = this.mansion.interactables.find((i) => i.id === 'bridal-door');
      if (altar) {
        altar.label = '提交三信物 · 破除冥婚阵';
      }
    }
  }

  private triggerForcedLookBackLunge(): void {
    if (this.evacuation.isSequenceLocked()) return;
    this.controller.active = false;
    this.controller.exitPointerLock();
    this.controller.setVisualShake(0, 0);
    this.evacuation.triggerForcedTurn(this.camera, this.bride);
    this.ui.showBrideCloseUp();
    this.ui.triggerGlitchFlash();
    this.ui.setLookBackVisuals(1, true);
    this.audio.playCaughtScreech();
  }

  private startCaughtSequence(): void {
    if (
      this.capture.active ||
      (this.phase !== 'playing' && this.phase !== 'EVACUATION') ||
      this.evacuation.isSequenceLocked()
    ) {
      return;
    }

    const activeSpot = this.mansion.getActiveHidingSpot();
    if (activeSpot) {
      activeSpot.isInside = false;
      activeSpot.doorOpenAmount = 1.0;
    }

    this.capture.start(this.bride);
    this.controller.active = false;
    this.controller.exitPointerLock();
    this.currentTarget = null;
    this.audio.beginCapture();
    this.ui.beginCapture();
    this.ui.setFadeAlpha(1);
  }

  private handleGameOver(reason: GameOverReason): void {
    if (this.phase === 'gameover' || this.phase === 'victory') return;
    this.capture.stop(this.bride);
    if (reason !== 'caught') this.audio.resetVoices();
    this.phase = 'gameover';
    this.controller.active = false;
    this.controller.setVisualShake(0, 0);
    this.controller.exitPointerLock();
    this.audio.stopBrideWarningMusic();
    this.audio.stopEvacuationLoop();
    if (reason !== 'caught') this.audio.playGameOver();
    this.ui.clearMessage();
    this.ui.setLookBackVisuals(0, false);
    this.ui.setGameOverReason(reason);
    // Never auto-restart on death — let her final whisper finish and let the player choose Restart or Quit!
    this.autoRestartRemaining = 0;
    this.ui.setGameOverCountdown(null);
    this.ui.setPhase('gameover');
  }

  private handleVictory(): void {
    if (this.phase === 'victory') return;
    this.autoRestartRemaining = 0;
    this.ui.setGameOverCountdown(null);
    this.audio.resetVoices();
    this.phase = 'victory';
    this.controller.active = false;
    this.controller.setVisualShake(0, 0);
    this.controller.exitPointerLock();
    this.veil.setWearing(false);
    this.audio.stopBrideWarningMusic();
    this.audio.stopEvacuationLoop();
    this.ui.clearMessage();
    this.ui.setWarningBanner(null);
    this.ui.setLookBackVisuals(0, false);
    this.ui.setFadeAlpha(0);
    this.ui.setVictoryStats(this.runElapsed);
    this.ui.setPhase('victory');
  }

  private handleResize(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio));
    this.renderer.setSize(w, h, false);
  }

  private animate = (now: number): void => {
    requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.capture.active) {
      const shot = this.capture.render(dt, this.camera.aspect, this.bride, this.renderer);
      this.ui.setFadeAlpha(shot.black);
      if (shot.scream) this.audio.playCaughtScreech();
      if (shot.whisper) this.audio.whisperAfterCapture();
      if (shot.done) this.handleGameOver('caught');
      return;
    }

    if (this.barrierWarnCooldown > 0) this.barrierWarnCooldown -= dt;

    let lanternTurbulence = 0;
    let evacElapsed = -1;
    let chaseDistance: number | null = null;

    if (this.phase === 'gameover' && this.autoRestartRemaining > 0) {
      this.autoRestartRemaining -= dt;
      if (this.autoRestartRemaining <= 0) {
        this.restartGame();
      } else {
        this.ui.setGameOverCountdown(Math.ceil(this.autoRestartRemaining));
      }
    } else if (this.phase === 'EVACUATION') {
      this.runElapsed += dt;

      const evacStatus = this.evacuation.update(
        dt,
        this.elapsed,
        this.camera,
        this.bride,
        this.mansion.anchors,
        this.mansion.wallOccluders,
        this.veil.isWearing
      );
      evacElapsed = evacStatus.evacElapsed;

      if (evacStatus.victoryFadeStarted) {
        this.controller.active = false;
        this.controller.setVisualShake(0, 0);
        this.audio.stopEvacuationLoop();
        this.audio.playVictory();
        this.ui.setLookBackVisuals(0, false);
      this.ui.setEvacVeilAlert(false);
        this.ui.setWarningBanner(null);
      }

      if (evacStatus.victoryFadeProgress > 0) {
        this.ui.setFadeAlpha(evacStatus.victoryFadeProgress);
      }

      if (evacStatus.victoryFinished) {
        this.handleVictory();
      } else if (evacStatus.forcedLookBackStarted) {
        this.ui.showBrideCloseUp();
        this.controller.active = false;
        this.controller.exitPointerLock();
        this.controller.setVisualShake(0, 0);
        this.ui.triggerGlitchFlash();
        this.ui.setLookBackVisuals(1, true);
        this.audio.playCaughtScreech();
      } else if (evacStatus.forcedLookBackFinished) {
        this.handleGameOver('lookback');
      } else if (!this.evacuation.isSequenceLocked()) {
        if (evacStatus.ghostWallTriggered) {
          this.ui.triggerGlitchFlash();
          this.audio.playGhostWallLoop();
          this.controller.applyLoopShift(this.mansion.anchors.loopResetZ, 1.15);
          this.bride.enterEvacuationChase(
            this.camera.position,
            12.0,
            this.mansion.anchors.brideMinZ
          );
          this.syncObjectives();
          if (evacStatus.isFirstGhostWall) {
            this.ui.showMessage('阴雾遮眼，凡胎难出——披红盖头，循红线而行', 5600);
          } else {
            this.ui.showMessage('鬼打墙！未披红盖头无法冲出大门——披上红盖头循红线走！', 3800);
          }
        }

        this.veil.updateBreathAndBlend(dt, this.controller.isHoldingBreath);

        this.controller.setVisualShake(evacStatus.shakeIntensity, this.elapsed);
        const speedMult = this.veil.getMoveSpeedMultiplier();
        this.controller.update(dt, this.mansion.colliders, null, speedMult);

        const brideStatus = this.bride.update(
          dt,
          this.elapsed,
          this.camera.position,
          null,
          this.veil.isActuallyHoldingBreath,
          this.veil.isWearing,
          3,
          evacStatus.brideSpeedMultiplier,
          this.mansion.wallOccluders,
          this.controller.getMoveSpeedRatio()
        );
        lanternTurbulence = brideStatus.lanternTurbulence;

        if (brideStatus.caughtPlayer) {
          this.startCaughtSequence();
          return;
        } else {
          this.veil.updateAssimilation(dt, brideStatus.pursuitDistance, evacStatus.assimilationDelta);
          if (this.phase === 'EVACUATION' && brideStatus.state === 'CHASE_EVACUATION' &&
              !this.evacuation.isSequenceLocked()) {
            chaseDistance = brideStatus.distanceToPlayer;
          }
        }

        this.currentTarget = this.controller.findTargetedInteractable(
          this.mansion.interactables,
          this.veil.isWearing,
          null
        );

        this.ui.setLookBackVisuals(evacStatus.lookBackRatio, evacStatus.showDontLookBack);
        // Prominent center reminder whenever Ghost-Wall has been hit and player is NOT wearing Red Veil!
        this.ui.setEvacVeilAlert(
          this.evacuation.ghostWallCount > 0 && !this.veil.isWearing && !evacStatus.showDontLookBack
        );

        const brideFear =
          brideStatus.distanceToPlayer < 10
            ? Math.max(0, (1 - brideStatus.distanceToPlayer / 10) * 95)
            : 45;
        this.audio.update(
          dt,
          true,
          Math.max(this.veil.assimilation, brideFear),
          this.veil.isActuallyHoldingBreath
        );

        this.ui.updateHUD({
          hasRedVeil: this.hasRedVeil,
          isWearingVeil: this.veil.isWearing,
          assimilation: this.veil.assimilation,
          breathStamina: this.veil.breathStamina,
          isHoldingBreath: this.veil.isActuallyHoldingBreath,
          hidingSpotName: null,
          target: this.currentTarget,
        });
      }
    } else if (this.phase === 'playing') {
      this.runElapsed += dt;
      this.controller.setVisualShake(0, 0);
      this.veil.updateBreathAndBlend(dt, this.controller.isHoldingBreath);

      const activeHidingSpot = this.mansion.getActiveHidingSpot();
      const speedMult = this.veil.getMoveSpeedMultiplier();
      this.controller.update(dt, this.mansion.colliders, activeHidingSpot, speedMult);

      // Gentle feedback when player bumps against the active Red Threshold seal barrier
      if (
        this.mansion.isThresholdSealed() &&
        this.barrierWarnCooldown <= 0 &&
        Math.abs(this.camera.position.x) < 1.25 &&
        this.camera.position.z > 3.1 &&
        this.camera.position.z < 3.65
      ) {
        this.barrierWarnCooldown = 3.2;
        this.audio.playBarrierHum();
        this.ui.showMessage('阴风锁门，破阵前不得出宅！', 2800);
      }

    if (this.exploreMode) {
      this.veil.assimilation = 0;
      this.bride.group.visible = false;

      this.currentTarget = this.controller.findTargetedInteractable(
        this.mansion.interactables,
        this.veil.isWearing,
        activeHidingSpot
      );

      this.audio.update(dt, false, 0, false);
      this.ui.updateHUD({
        hasRedVeil: this.hasRedVeil,
        isWearingVeil: this.veil.isWearing,
        assimilation: 0,
        breathStamina: 100,
        isHoldingBreath: this.veil.isActuallyHoldingBreath,
        hidingSpotName: activeHidingSpot ? activeHidingSpot.name : null,
        target: this.currentTarget,
      });
    } else {
      const brideStatus = this.bride.update(
        dt,
        this.elapsed,
        this.camera.position,
        activeHidingSpot,
        this.veil.isActuallyHoldingBreath,
        this.veil.isWearing,
        this.collectedRelics.size,
        1.0,
        this.mansion.wallOccluders,
        this.controller.getMoveSpeedRatio()
      );
      lanternTurbulence = brideStatus.lanternTurbulence;
      this.ui.setWarningBanner(brideStatus.warningText, false);
      if (brideStatus.cameraShake > 0.01) {
        const s = brideStatus.cameraShake;
        this.controller.setVisualShake(
          Math.sin(this.elapsed * 55) * 0.045 * s,
          Math.cos(this.elapsed * 47) * 0.038 * s
        );
      }

      if (brideStatus.caughtPlayer) {
        this.startCaughtSequence();
        return;
      } else {
        this.veil.updateAssimilation(dt, brideStatus.pursuitDistance);
      }

      // During fatal wardrobe breach, lock gaze straight onto the opening doors & hide exit prompt
      if (this.bride.isBreachingWardrobe && activeHidingSpot) {
        this.controller.focusTowards(activeHidingSpot.lookYaw, 0.04, dt, 9.5);
        this.currentTarget = null;
      } else {
        this.currentTarget = this.controller.findTargetedInteractable(
          this.mansion.interactables,
          this.veil.isWearing,
          activeHidingSpot
        );
      }

      const brideProximityFear =
        brideStatus.distanceToPlayer < 8
          ? Math.max(0, (1 - brideStatus.distanceToPlayer / 8) * 85)
          : 0;
      const effectiveHeartIntensity = Math.max(
        this.veil.assimilation,
        brideProximityFear,
        brideStatus.suspicion * 100
      );

      const isMuffled = this.veil.isActuallyHoldingBreath || Boolean(activeHidingSpot);
      this.audio.update(
        dt,
        this.veil.isWearing || brideProximityFear > 18,
        effectiveHeartIntensity,
        isMuffled
      );

      this.ui.updateHUD({
        hasRedVeil: this.hasRedVeil,
        isWearingVeil: this.veil.isWearing,
        assimilation: Math.max(this.veil.assimilation, brideStatus.suspicion * 95),
        breathStamina: this.veil.breathStamina,
        isHoldingBreath: this.veil.isActuallyHoldingBreath,
        hidingSpotName: activeHidingSpot ? activeHidingSpot.name : null,
        target: this.currentTarget,
      });
    }
    } else if (this.phase === 'title') {
      // Dedicated full-screen Start Game Menu is opaque; keep 3D scene dormant until the player enters
      return;
    } else if (this.phase === 'gameover' || this.phase === 'victory') {
      this.audio.update(dt, false, 0, true);
    }

    const playing = this.phase === 'playing' || this.phase === 'EVACUATION';
    const omen = this.phase === 'playing' && !this.exploreMode ? this.bride.omen : 0;
    const active = playing && !this.evacuation.isSequenceLocked() && this.bride.group.visible;
    if (playing) {
      this.mansion.spirits.update(dt, this.veil.isWearing, this.camera.position, this.phase === 'EVACUATION');
      this.audio.updateBrideVoice(active ? this.bride.voiceMood : 'silent', omen, this.veil.isActuallyHoldingBreath);
    } else if (this.phase === 'paused') {
      this.audio.pauseVoices();
    }
    this.camera.getWorldDirection(this.tempCamForward);
    this.audio.updateSpatialAudio(
      this.camera.position,
      this.tempCamForward,
      this.camera.up,
      this.bride.group.position,
      active || omen >= 8
    );
    this.audio.updateChaseLaugh(chaseDistance);
    this.mansion.update(this.elapsed, dt, this.veil.veilBlend, lanternTurbulence, evacElapsed, omen);

    this.bride.animateSilk(this.elapsed, dt);
    if (this.phase === 'playing' || this.phase === 'EVACUATION') {
      this.bride.animateExpression(dt, this.camera.position, this.audio.getVoiceLevel());
    }
    this.renderer.render(this.mansion.scene, this.camera);
  };
}

if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('preview') === 'bride') {
  void import('./preview/BrideTurnaround').then((m) => m.mountBrideTurnaroundPreview());
} else {
  new GhostBrideGame();
}
