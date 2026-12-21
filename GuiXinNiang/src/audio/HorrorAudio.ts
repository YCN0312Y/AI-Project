// Offsets and lengths in seconds in the gapless, mono dialogue bank (unified ethereal + demonic ghost bride voice).
const lines = {
  veil: [0, 7.784], // 我的盖头……是谁掀开的？
  marry: [7.894, 6.0192], // 说好了……今晚来娶我的……
  night: [14.0232, 8.3203], // 天都黑了……你怎么，还不出来呀？
  heard: [22.4535, 5.6425], // 嘘……我听见了……
  found: [28.206, 6.221], // 呵呵……找到你了！
  run: [34.537, 7.865], // 这次……你可跑不掉了……
  here: [42.512, 6.8745], // 原来……你躲在这里呀……
  breath: [49.4965, 6.5247], // 你为什么……不敢呼吸了？
  inside: [56.1312, 10.9899], // 把门打开……让我也进去……好不好？
  hear: [67.2311, 7.285], // 呵呵……我听见，你呼吸了。
  leave: [74.6261, 10.5971], // 想逃走吗？你以为……你逃得掉吗？
  stay: [85.3332, 7.1679], // 不许走！留下来……陪我吧！
  wedding: [92.6111, 7.2438], // 呵呵……我们……还没有拜堂呢！
  finally: [99.9648, 4.9732], // 终于……抓到你了……
} as const;
const wardrobeThreatLines = {
  roar: [0, 5.0471],
  threat1: [5.1571, 9.1598],
  threat2: [14.4268, 10.7143],
  threat3: [25.2512, 8.739],
} as const;
type WardrobeThreatKey = keyof typeof wardrobeThreatLines;

const wardrobeFoleyClips = {
  claw1: [0, 0.6115],
  claw2: [0.6915, 0.5915],
  claw3: [1.3631, 0.5315],
  claw4: [1.9746, 0.5115],
  claw5: [2.5661, 0.5515],
  rattle: [3.1977, 0.6915],
  rip: [3.9692, 0.9115],
} as const;
type WardrobeFoleyKey = keyof typeof wardrobeFoleyClips;

export const WARDROBE_THREAT_TEXTS: Record<Exclude<WardrobeThreatKey, 'roar'>, string> = {
  threat1: '“躲在里面……就能活命吗？这口柜子……我记住了……”',
  threat2: '“呵呵……下次你再敢钻进来……我连门带人，一起撕碎……”',
  threat3: '“乖乖在里面发抖吧……下回，我亲手把你拖出来……”',
};
type Line = keyof typeof lines;
type Mood = 'silent' | 'patrol' | 'listen' | 'found' | 'search' | 'escape';
type PlayingVoice = { offset?: number; source: AudioBufferSourceNode; gain: GainNode; startedAt: number };

// Follow the voice clip itself, before room attenuation, bells and heartbeat.
// A small look-ahead compensates for the time it takes the jaw to open.
export function voiceEnergy(buffer: AudioBuffer, seconds: number): number {
  const samples = buffer.getChannelData(0);
  const from = Math.floor((seconds + 0.012) * buffer.sampleRate);
  if (from < 0 || from >= samples.length) return 0;
  const end = Math.min(samples.length, from + Math.round(buffer.sampleRate * 0.046));
  let power = 0;
  for (let i = from; i < end; i += 8) power += samples[i] ** 2;
  return Math.min(1, Math.sqrt(power * 8 / (end - from)) * 3.6);
}

/**
 * Procedural Web Audio API synthesizer for GhostBride (鬼新娘).
 * - Designed for iOS Safari compatibility: call unlock() synchronously inside
 *   the "开始游戏" user gesture handler.
 * - Synthesizes continuous eerie low wind, accelerating heartbeat under the veil,
 *   silk rustle, footsteps, wardrobe wood creak, and game-over ominous drone.
 */
export class HorrorAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private veilDroneGain: GainNode | null = null;
  private veilRingGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isUnlocked = false;
  private isMuted = false;
  private masterVolume = 1.0;
  private heartbeatTimer = 0.2;

  // 3D HRTF spatial audio chain attached to the Ghost Bride's live world position
  private brideBellPanner: PannerNode | null = null;
  private brideBellFilter: BiquadFilterNode | null = null;
  private softBell: AudioBuffer | null = null;
  private swingBell: AudioBuffer | null = null;
  private readonly ringingBells = new Map<AudioBufferSourceNode, GainNode>();
  private patrolPanner: PannerNode | null = null;
  private patrolFilter: BiquadFilterNode | null = null;
  private patrolBuffer: AudioBuffer | null = null;
  private patrolVoice: PlayingVoice | null = null;
  private nextPatrolAt = 0;
  private dialogue: AudioBuffer | null = null;
  private wardrobeThreats: AudioBuffer | null = null;
  private wardrobeFoley: AudioBuffer | null = null;
  private threatIndex = 0;
  private clawFoleyIndex = 0;
  private mood: Mood = 'silent';
  private lastLine: Line | null = null;
  private nextThreat = 0;
  private nextCall = 0;
  private nextSearch = 0;
  private patrolIndex = 0;
  private omenTime = 0;
  private ambience: GainNode | null = null;
  private atmosphere = 1;

  // External Ghost Bride arrival audio (GuiLai.mp3)
  private guiLaiBuffer: AudioBuffer | null = null;
  private guiLaiSource: AudioBufferSourceNode | null = null;
  private guiLaiGain: GainNode | null = null;
  private guiLaiFallbackEl: HTMLAudioElement | null = null;
  private guiLaiLoading = false;

  // V1.2 Evacuation sustained suona loop (/audio/suona_evac.mp3 or Web Audio detuned drone fallback)
  private evacLoopActive = false;
  private evacAudioBuffer: AudioBuffer | null = null;
  private evacAudioChecked = false;
  private evacBufferSource: AudioBufferSourceNode | null = null;
  private evacSynthNodes: AudioNode[] = [];
  private evacSynthOscs: OscillatorNode[] = [];
  private evacGainNode: GainNode | null = null;
  private laughBuffer: AudioBuffer | null = null;
  private laugh: PlayingVoice | null = null;
  private nextLaughAt = 0;

  /**
   * Must be invoked synchronously inside a click/touchend handler to unlock
   * AudioContext on iOS Safari & mobile browsers.
   */
  public unlock(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : this.masterVolume;

      // Soft master limiter so boosted eerie ghost voices stay loud & clear without clipping
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -4;
      limiter.knee.value = 6;
      limiter.ratio.value = 10;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.12;
      this.masterGain.connect(limiter);
      limiter.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 4.0);
      this.setupBrideSpatialAudio(this.ctx);
      void this.loadBrideClip(this.ctx, new URL('./bride-bell-soft.mp3', import.meta.url), 'softBell');
      void this.loadBrideClip(this.ctx, new URL('./bride-bell-swing.mp3', import.meta.url), 'swingBell');
      void this.loadBrideClip(this.ctx, new URL('./bride-patrol.mp3', import.meta.url), 'patrolBuffer');
      void this.loadBrideClip(this.ctx, new URL('./bride-laugh.mp3', import.meta.url), 'laughBuffer');
      void this.loadBrideClip(this.ctx, new URL('./bride-lines.mp3', import.meta.url), 'dialogue');
      void this.loadBrideClip(this.ctx, new URL('./bride-wardrobe-threats.mp3', import.meta.url), 'wardrobeThreats');
      void this.loadBrideClip(this.ctx, new URL('./wardrobe-foley.mp3', import.meta.url), 'wardrobeFoley');
      this.startAmbientWind(this.ctx);
      void this.preloadGuiLai();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignore
      });
    }

    // Play a 1-sample silent buffer to guarantee unlock on iOS Safari
    if (!this.isUnlocked) {
      try {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {
        // Ignore
      }
      this.isUnlocked = true;
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted && this.ctx) {
      this.fadeBells(this.ctx.currentTime);
      this.stopPatrolVoice();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.08);
    }
    if (this.guiLaiFallbackEl) {
      this.guiLaiFallbackEl.muted = muted;
      this.guiLaiFallbackEl.volume = this.masterVolume;
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public setVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterVolume > 0 && this.isMuted) {
      this.isMuted = false;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.masterVolume, this.ctx.currentTime, 0.05);
    }
    if (this.guiLaiFallbackEl) {
      this.guiLaiFallbackEl.muted = this.isMuted;
      this.guiLaiFallbackEl.volume = this.masterVolume;
    }
  }

  public getVolume(): number {
    return this.masterVolume;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Pink-ish / brown-ish smoothed noise for deep eerie atmosphere
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 1.6;
    }
    return buffer;
  }

  private startAmbientWind(ctx: AudioContext): void {
    if (!this.noiseBuffer || !this.masterGain) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 185;
    filter.Q.value = 1.6;

    // Slow LFO modulating wind filter cutoff for howling corridor drafts
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.13;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 75;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    // Secondary deep sub-rumble layer
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 46;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.045;
    subOsc.connect(subGain);
    this.ambience = ctx.createGain();
    this.ambience.connect(this.masterGain);
    subGain.connect(this.ambience);
    subOsc.start();

    const windGain = ctx.createGain();
    windGain.gain.value = 0.2;

    src.connect(filter);
    filter.connect(windGain);
    windGain.connect(this.ambience);
    src.start();

    this.windFilter = filter;
    this.windGain = windGain;

    // Underworld Red Veil Drone: beating deep sub-bass (41Hz + 43.4Hz) + distant hollow spectral ringing
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    const droneLp = ctx.createBiquadFilter();
    droneLp.type = 'lowpass';
    droneLp.frequency.value = 145;
    droneLp.connect(droneGain);
    droneGain.connect(this.ambience);

    for (const [f, type] of [
      [41.0, 'sawtooth'],
      [43.4, 'sine'],
      [82.5, 'triangle'],
    ] as [number, OscillatorType][]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(droneLp);
      o.start();
    }
    this.veilDroneGain = droneGain;

    // Subtle eerie hollow spirit-world resonance (beating dissonant phantom overtone)
    const ringGain = ctx.createGain();
    ringGain.gain.value = 0;
    const ringBp = ctx.createBiquadFilter();
    ringBp.type = 'bandpass';
    ringBp.frequency.value = 930;
    ringBp.Q.value = 8;
    ringBp.connect(ringGain);
    ringGain.connect(this.ambience);

    for (const rf of [922, 947]) {
      const ro = ctx.createOscillator();
      ro.type = 'sine';
      ro.frequency.value = rf;
      ro.connect(ringBp);
      ro.start();
    }
    this.veilRingGain = ringGain;
  }

  private setupBrideSpatialAudio(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.65;
    panner.maxDistance = 18;
    panner.rolloffFactor = 1.85;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;
    panner.coneOuterGain = 1;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 6400;
    filter.Q.value = 0.7;

    filter.connect(panner);
    panner.connect(this.masterGain);

    this.brideBellFilter = filter;
    this.brideBellPanner = panner;

    // Realistic 3D HRTF voice chain: crisp & loud up close, naturally muffled & directional across rooms!
    this.patrolPanner = ctx.createPanner();
    this.patrolPanner.panningModel = 'HRTF';
    this.patrolPanner.distanceModel = 'inverse';
    this.patrolPanner.refDistance = 2.2;
    this.patrolPanner.maxDistance = 22;
    this.patrolPanner.rolloffFactor = 1.35;
    this.patrolPanner.coneInnerAngle = 360;
    this.patrolPanner.coneOuterAngle = 360;
    this.patrolPanner.coneOuterGain = 1;

    this.patrolFilter = ctx.createBiquadFilter();
    this.patrolFilter.type = 'lowpass';
    this.patrolFilter.frequency.value = 7800;
    this.patrolFilter.Q.value = 0.65;

    this.patrolFilter.connect(this.patrolPanner);
    this.patrolPanner.connect(this.masterGain);
  }

  private positionSound(panner: PannerNode, x: number, y: number, z: number, now: number): void {
    if (panner.positionX) {
      panner.positionX.setTargetAtTime(x, now, 0.03);
      panner.positionY.setTargetAtTime(y, now, 0.03);
      panner.positionZ.setTargetAtTime(z, now, 0.03);
    } else {
      panner.setPosition(x, y, z);
    }
  }

  public updateSpatialAudio(
    listenerPos: { x: number; y: number; z: number },
    listenerForward: { x: number; y: number; z: number },
    listenerUp: { x: number; y: number; z: number },
    bridePos: { x: number; y: number; z: number },
    brideActive: boolean
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const listener = this.ctx.listener;

    if (listener.positionX) {
      listener.positionX.setTargetAtTime(listenerPos.x, now, 0.02);
      listener.positionY.setTargetAtTime(listenerPos.y, now, 0.02);
      listener.positionZ.setTargetAtTime(listenerPos.z, now, 0.02);
      listener.forwardX.setTargetAtTime(listenerForward.x, now, 0.02);
      listener.forwardY.setTargetAtTime(listenerForward.y, now, 0.02);
      listener.forwardZ.setTargetAtTime(listenerForward.z, now, 0.02);
      listener.upX.setTargetAtTime(listenerUp.x, now, 0.02);
      listener.upY.setTargetAtTime(listenerUp.y, now, 0.02);
      listener.upZ.setTargetAtTime(listenerUp.z, now, 0.02);
    } else {
      // Legacy WebKit / Safari fallback
      listener.setPosition(listenerPos.x, listenerPos.y, listenerPos.z);
      listener.setOrientation(
        listenerForward.x,
        listenerForward.y,
        listenerForward.z,
        listenerUp.x,
        listenerUp.y,
        listenerUp.z
      );
    }

    if (!brideActive) {
      if (this.ringingBells.size) this.fadeBells(now);
      return;
    }
    const bx = bridePos.x;
    const bz = bridePos.z;
    const voiceY = bridePos.y + 1.72;
    const dist = Math.hypot(bx - listenerPos.x, voiceY - listenerPos.y, bz - listenerPos.z);

    // Always track Ghost Bride's live 3D head position for ALL voices & laughs (zero stale-position pop!)
    if (this.patrolPanner && this.patrolFilter) {
      this.positionSound(this.patrolPanner, bx, voiceY, bz, now);
      // Distance air/wall absorption: crisp up close (<= 2.5m), eerie & muffled down distant hallways
      const voiceCutoff = Math.max(1150, Math.min(8200, 8600 - Math.max(0, dist - 2.2) * 560));
      this.patrolFilter.frequency.setTargetAtTime(voiceCutoff, now, 0.06);
    }
    if (this.brideBellPanner && this.brideBellFilter) {
      const by = bridePos.y + 1.45; // Bell source height at her phoenix crown / waist tassels
      this.positionSound(this.brideBellPanner, bx, by, bz, now);

      // Distance-based air/fog absorption: crisp bright metal up close, muffled eerie bell far away
      const cutoff = Math.max(1250, 7400 - dist * 420);
      this.brideBellFilter.frequency.setTargetAtTime(cutoff, now, 0.06);
    }
  }

  /**
   * Call every frame to drive dynamic heartbeat tempo & muffled wind state.
   */
  public update(
    dt: number,
    isWearingVeil: boolean,
    assimilation: number,
    isMuffled: boolean
  ): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;

    // Adjust ambient wind color based on red veil & hiding/holding-breath muffle
    if (this.windFilter && this.windGain) {
      const targetFreq = isMuffled ? 115 : isWearingVeil ? 275 + assimilation * 1.4 : 185;
      const targetVol = isMuffled ? 0.14 : isWearingVeil ? 0.34 : 0.2;
      this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.22);
      this.windGain.gain.setTargetAtTime(targetVol, now, 0.22);
    }

    // Swell oppressive underworld drone & hollow spectral resonance whenever wearing the Red Veil!
    const veilIntensity = Math.min(1, assimilation / 100);
    if (this.veilDroneGain) {
      const targetDrone = isWearingVeil ? 0.16 + veilIntensity * 0.15 : 0;
      this.veilDroneGain.gain.setTargetAtTime(targetDrone, now, isWearingVeil ? 0.35 : 0.12);
    }
    if (this.veilRingGain) {
      const targetRing = isWearingVeil ? 0.015 + veilIntensity * 0.024 : 0;
      this.veilRingGain.gain.setTargetAtTime(targetRing, now, isWearingVeil ? 0.45 : 0.1);
    }

    // Dynamic heartbeat: active whenever wearing the red veil OR assimilation > 12%
    const shouldBeat = isWearingVeil || assimilation > 12;
    if (!shouldBeat) {
      this.heartbeatTimer = 0.15;
      return;
    }

    // BPM scales smoothly from ~64 BPM to ~160 BPM as assimilation rises 0 -> 100
    const intensity = Math.max(isWearingVeil ? 0.22 : 0, assimilation / 100);
    const bpm = 64 + intensity * 96;
    const beatInterval = 60 / bpm;

    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer <= 0) {
      this.heartbeatTimer = beatInterval;
      const vol = 0.24 + intensity * 0.62;
      this.triggerHeartbeat(vol, beatInterval);
    }
  }

  private triggerHeartbeat(volume: number, beatInterval: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const secondDelay = Math.min(0.19, beatInterval * 0.28);

    // "Lub" (primary ventricular beat)
    this.playThump(now, 88, 34, 0.14, volume);
    // "Dub" (secondary valve beat)
    this.playThump(now + secondDelay, 72, 30, 0.11, volume * 0.72);
  }

  private playThump(
    startTime: number,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);

    filter.type = 'lowpass';
    filter.frequency.value = 140;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  /**
   * Silk cloth rustle when putting on or lifting the Red Bridal Veil.
   */
  public playVeilToggle(wearing: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(wearing ? 950 : 620, now);
    filter.frequency.exponentialRampToValueAtTime(wearing ? 420 : 1250, now + 0.28);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now, Math.random() * 2.0, 0.36);

    // Chilling underworld pressure drop + hollow spectral bell shiver when lowering the Red Veil!
    if (wearing) {
      const dropOsc = this.ctx.createOscillator();
      const dropGain = this.ctx.createGain();
      dropOsc.type = 'sine';
      dropOsc.frequency.setValueAtTime(165, now);
      dropOsc.frequency.exponentialRampToValueAtTime(48, now + 0.65);
      dropGain.gain.setValueAtTime(0.001, now);
      dropGain.gain.linearRampToValueAtTime(0.26, now + 0.05);
      dropGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      dropOsc.connect(dropGain).connect(this.masterGain);
      dropOsc.start(now);
      dropOsc.stop(now + 0.75);

      const chime = this.ctx.createOscillator();
      const chimeGain = this.ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(612, now + 0.04);
      chime.frequency.exponentialRampToValueAtTime(558, now + 0.95);
      chimeGain.gain.setValueAtTime(0.0001, now + 0.04);
      chimeGain.gain.linearRampToValueAtTime(0.065, now + 0.12);
      chimeGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
      chime.connect(chimeGain).connect(this.masterGain);
      chime.start(now + 0.04);
      chime.stop(now + 1.1);
    }
  }

  /**
   * Soft footsteps on courtyard bluestone or corridor floorboards.
   */
  public playFootstep(onStone: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    const baseFreq = onStone ? 135 : 95;
    osc.frequency.setValueAtTime(baseFreq + Math.random() * 18, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(onStone ? 0.14 : 0.18, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.11);
  }

  /**
   * Creaking wooden wardrobe doors.
   */
  public playWoodCreak(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.linearRampToValueAtTime(210, now + 0.16);
    osc.frequency.linearRampToValueAtTime(118, now + 0.42);

    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 5.5;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.48);
  }

  /**
   * Plays realistic physical-modeling Foley for wardrobe interactions:
   * - 'claw': 5 distinct variations of hollow wooden-door slap + sharp fingernails ripping wood grain
   * - 'rattle': frustrated twin-hand wooden door pry & brass-ring rattle
   * - 'rip': brass latch snap + rusty wooden hinge groan + double doors slamming wide open
   */
  public playWardrobeSlam(mode: boolean | 'claw' | 'rattle' | 'rip'): void {
    if (!this.ctx || !this.masterGain || this.isMuted) return;
    const now = this.ctx.currentTime;
    const resolved: 'claw' | 'rattle' | 'rip' =
      mode === true ? 'rip' : mode === false ? 'claw' : mode;

    if (this.wardrobeFoley && this.ctx.state === 'running') {
      let clipKey: WardrobeFoleyKey;
      if (resolved === 'claw') {
        const clawKeys: WardrobeFoleyKey[] = ['claw1', 'claw2', 'claw3', 'claw4', 'claw5'];
        clipKey = clawKeys[this.clawFoleyIndex % clawKeys.length];
        this.clawFoleyIndex += 1;
      } else {
        clipKey = resolved;
      }
      const [offset, length] = wardrobeFoleyClips[clipKey];
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = this.wardrobeFoley;
      src.playbackRate.value =
        resolved === 'claw' ? 0.96 + Math.random() * 0.08 : 0.98 + Math.random() * 0.04;
      gain.gain.value = resolved === 'rip' ? 1.38 : resolved === 'rattle' ? 1.24 : 1.3;
      src.connect(gain).connect(this.masterGain);
      src.onended = () => {
        src.disconnect();
        gain.disconnect();
      };
      src.start(now, offset, length);
      return;
    }

    // Fallback synthesis if MP3 is still decoding
    const breaching = resolved === 'rip';
    this.playThump(now, breaching ? 155 : 118, 32, breaching ? 0.36 : 0.22, breaching ? 1.08 : 0.78);
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(breaching ? 680 : 480, now);
      bp.frequency.exponentialRampToValueAtTime(breaching ? 240 : 190, now + 0.22);
      bp.Q.value = 1.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(breaching ? 0.68 : 0.34, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, now + (breaching ? 0.36 : 0.22));
      src.connect(bp).connect(g).connect(this.masterGain);
      src.start(now, Math.random() * 1.5, 0.4);
    }
  }

  /**
   * Loud echoing wooden windlass crank screech when hauling the Backyard Well bucket (attracts Ghost Bride!).
   */
  public playWellWindlassCreak(): void {
    if (!this.ctx || !this.masterGain || this.isMuted) return;
    const now = this.ctx.currentTime;
    for (const [offset, f0, f1, dur] of [
      [0.0, 195, 290, 0.34],
      [0.32, 260, 168, 0.42],
      [0.72, 210, 315, 0.38],
    ]) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, now + offset);
      osc.frequency.linearRampToValueAtTime(f1, now + offset + dur);
      filter.type = 'bandpass';
      filter.frequency.value = 540;
      filter.Q.value = 6.2;
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.24, now + offset + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
      osc.connect(filter).connect(gain).connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.04);
    }
  }

  /**
   * Sharp metallic cast-iron wok lid clang in the Kitchen (alerts Ghost Bride!).
   */
  public playIronClang(): void {
    if (!this.ctx || !this.masterGain || this.isMuted) return;
    const now = this.ctx.currentTime;
    for (const [f, g, d] of [
      [420, 0.28, 0.55],
      [718, 0.22, 0.42],
      [1190, 0.16, 0.32],
    ]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + d);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(g, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + d);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + d + 0.03);
    }
  }

  /**
   * Crisp porcelain cup shatter when messing up the Guest Parlor 3-Goblet order!
   */
  public playPorcelainBreak(): void {
    if (!this.ctx || !this.masterGain || this.isMuted) return;
    const now = this.ctx.currentTime;
    for (const [t, f] of [
      [0.0, 2150],
      [0.04, 2860],
      [0.09, 1790],
      [0.14, 3320],
    ]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + t + 0.12);
      gain.gain.setValueAtTime(0.001, now + t);
      gain.gain.linearRampToValueAtTime(0.18, now + t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.14);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now + t);
      osc.stop(now + t + 0.16);
    }
  }

  /**
   * Soothing jade sandalwood chime when sniffing Calming Incense (-45% assimilation!).
   */
  public playCalmingIncense(): void {
    if (!this.ctx || !this.masterGain || this.isMuted) return;
    const now = this.ctx.currentTime;
    for (const [idx, f] of [392, 523.25, 659.25].entries()) {
      const t = now + idx * 0.11;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.2);
    }
  }

  private async preloadGuiLai(): Promise<void> {
    if (!this.ctx || this.guiLaiBuffer || this.guiLaiLoading) return;
    this.guiLaiLoading = true;
    try {
      const res = await fetch('./audio/GuiLai.mp3');
      if (!res.ok) return;
      const arrayBuf = await res.arrayBuffer();
      this.guiLaiBuffer = await this.ctx.decodeAudioData(arrayBuf);
    } catch {
      // Fallback HTMLAudioElement will be used if Web Audio fetch/decode fails
    } finally {
      this.guiLaiLoading = false;
    }
  }

  public stopBrideWarningMusic(): void {
    if (this.guiLaiSource) {
      try {
        this.guiLaiSource.stop();
        this.guiLaiSource.disconnect();
      } catch {
        // Already ended
      }
      this.guiLaiSource = null;
      this.guiLaiGain = null;
    }
    if (this.guiLaiFallbackEl) {
      try {
        this.guiLaiFallbackEl.pause();
        this.guiLaiFallbackEl.currentTime = 0;
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Plays GuiLai.mp3 when the Ghost Bride approaches (replaces synthesized suona).
   */
  public playSuonaWarning(): void {
    this.stopBrideWarningMusic();
    this.nextPatrolAt = (this.ctx?.currentTime ?? 0) + 0.85;

    if (this.ctx && this.masterGain && this.guiLaiBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.guiLaiBuffer;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.9;
      src.connect(gain);
      gain.connect(this.masterGain);
      src.onended = () => {
        gain.disconnect();
        if (this.guiLaiSource === src) {
          this.guiLaiSource = null;
          this.guiLaiGain = null;
        }
      };
      src.start(0);
      this.guiLaiSource = src;
      this.guiLaiGain = gain;
      return;
    }

    // Fallback: HTMLAudioElement if AudioBuffer is still decoding
    if (!this.guiLaiFallbackEl) {
      this.guiLaiFallbackEl = new Audio('./audio/GuiLai.mp3');
      this.guiLaiFallbackEl.preload = 'auto';
    }
    this.guiLaiFallbackEl.muted = this.isMuted;
    this.guiLaiFallbackEl.volume = 0.85;
    this.guiLaiFallbackEl.currentTime = 0;
    this.guiLaiFallbackEl.play().catch(() => {
      // Ignore autoplay block
    });
  }

  // The last few seconds of the arrival cue overlap the start of a patrol.
  private duckWarning(speaking: boolean): void {
    if (this.guiLaiGain && this.ctx) {
      this.guiLaiGain.gain.setTargetAtTime(speaking ? 0.08 : 0.85, this.ctx.currentTime, speaking ? 0.07 : 0.35);
    }
    if (this.guiLaiFallbackEl) this.guiLaiFallbackEl.volume = speaking ? 0.08 : 0.8;
  }

  private async loadBrideClip(
    ctx: AudioContext,
    url: URL,
    key: 'dialogue' | 'wardrobeThreats' | 'wardrobeFoley' | 'patrolBuffer' | 'laughBuffer' | 'softBell' | 'swingBell'
  ): Promise<void> {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      this[key] = await ctx.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      console.warn('鬼新娘音效加载失败', url.pathname, error);
    }
  }

  /** Returns true while Ghost Bride is actively speaking any voice line or chase laugh. */
  public isBrideSpeaking(): boolean {
    return this.patrolVoice !== null || this.laugh !== null;
  }

  private playLine(key: Line, volume: number, spatial = true, force = false): void {
    const ctx = this.ctx;
    const target = spatial ? (this.patrolFilter ?? this.patrolPanner) : this.masterGain;
    if (!ctx || !target || !this.dialogue || ctx.state !== 'running' || this.isMuted) return;
    if (!force && this.isBrideSpeaking()) return;
    if (force) {
      this.stopPatrolVoice();
      this.stopChaseLaugh();
    }
    const [offset, length] = lines[key];
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = this.dialogue;
    source.playbackRate.value = 0.985 + Math.random() * 0.03;
    gain.gain.value = volume;
    source.connect(gain).connect(target);
    this.patrolVoice = {source, gain, startedAt:ctx.currentTime, offset};
    this.duckWarning(true);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (this.patrolVoice?.source === source) {
        this.patrolVoice = null;
        this.duckWarning(false);
      }
    };
    source.start(ctx.currentTime, offset, length);
  }

  public resetVoices(): void {
    this.stopPatrolVoice();
    this.stopChaseLaugh();
    this.mood = 'silent';
    this.omenTime = this.nextPatrolAt = this.nextCall = this.nextSearch = 0;
    this.setAtmosphere(1);
  }

  public pauseVoices(): void {
    this.stopPatrolVoice();
    this.stopChaseLaugh();
    this.setAtmosphere(1);
  }

  private setAtmosphere(level: number): void {
    if (this.ambience && this.ctx && this.atmosphere !== level) {
      this.atmosphere = level;
      this.ambience.gain.setTargetAtTime(level, this.ctx.currentTime, level === 0 ? 0.035 : 0.28);
    }
  }

  public beginCapture(): void {
    this.stopBrideWarningMusic();
    this.stopEvacuationLoop();
    this.resetVoices();
    this.setAtmosphere(0);
    if (this.ctx) this.fadeBells(this.ctx.currentTime);
  }

  /**
   * Plays Ghost Bride's furious banshee roar outside a closed wardrobe she couldn't pry open,
   * returning the exact clip duration in seconds so her roar finishes completely before threats begin!
   */
  public playWardrobeRoar(): number {
    const ctx = this.ctx;
    const [, length] = wardrobeThreatLines.roar;
    if (!ctx || !this.masterGain || this.isMuted) return 2.4;
    const now = ctx.currentTime;
    // Low sonic shockwave thump behind the roar
    this.playThump(now, 96, 28, 0.52, 0.72);

    if (this.wardrobeThreats && ctx.state === 'running') {
      this.stopPatrolVoice();
      this.stopChaseLaugh();
      const [offset] = wardrobeThreatLines.roar;
      const rate = 0.99 + Math.random() * 0.02;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = this.wardrobeThreats;
      source.playbackRate.value = rate;
      gain.gain.value = 1.68;
      source.connect(gain).connect(this.patrolFilter ?? this.patrolPanner ?? this.masterGain);
      this.patrolVoice = { source, gain, startedAt: now, offset };
      this.duckWarning(true);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (this.patrolVoice?.source === source) {
          this.patrolVoice = null;
          this.duckWarning(false);
        }
      };
      source.start(now, offset, length);
      return length / rate;
    }

    this.playCaughtScreech();
    return 1.8;
  }

  /**
   * Plays one of Ghost Bride's chilling whispered threatening voice lines right outside the slats
   * and returns both the subtitle quote and exact playback duration so she NEVER leaves before finishing!
   */
  public playWardrobeThreat(): { text: string; duration: number } {
    const keys: Exclude<WardrobeThreatKey, 'roar'>[] = ['threat1', 'threat2', 'threat3'];
    const chosen = keys[this.threatIndex % keys.length];
    this.threatIndex += 1;
    const [offset, length] = wardrobeThreatLines[chosen];
    let duration: number = length;

    const ctx = this.ctx;
    if (ctx && this.masterGain && !this.isMuted && ctx.state === 'running') {
      if (this.wardrobeThreats) {
        this.stopPatrolVoice();
        this.stopChaseLaugh();
        const rate = 0.99 + Math.random() * 0.02;
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = this.wardrobeThreats;
        source.playbackRate.value = rate;
        gain.gain.value = 1.62;
        source.connect(gain).connect(this.patrolFilter ?? this.patrolPanner ?? this.masterGain);
        this.patrolVoice = { source, gain, startedAt: ctx.currentTime, offset };
        this.duckWarning(true);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          if (this.patrolVoice?.source === source) {
            this.patrolVoice = null;
            this.duckWarning(false);
          }
        };
        source.start(ctx.currentTime, offset, length);
        duration = length / rate;
      } else {
        this.playLine('inside', 1.5, false);
        duration = 6.5;
      }
    }
    return { text: WARDROBE_THREAT_TEXTS[chosen], duration };
  }

  public whisperAfterCapture(): void {
    this.playLine('finally', 1.45, false, true);
  }

  public updateBrideVoice(mood: Mood, omen: number, holding: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const previous = this.mood;
    this.mood = mood;
    // Only dim ambient wind after warning music actually begins (no pre-music voice!)
    this.setAtmosphere(omen >= 5 && omen < 10 ? 0.055 : 1);
    if (omen >= 8 && omen < 10 && this.omenTime < 8) this.playBrideStepChime(0.83, 0, true);
    this.omenTime = omen;
    if (this.isMuted) return;

    // NEVER cut off an ongoing voice line when mood changes! Wait until she finishes speaking.
    if (previous !== mood) {
      this.nextPatrolAt = Math.max(this.nextPatrolAt, now + 0.85);
      if (mood === 'escape') {
        this.nextThreat = now + 0.28;
      } else if (!this.isBrideSpeaking()) {
        if (mood === 'listen') {
          this.playLine(holding ? 'breath' : this.choose(['hear', 'inside']), 1.35);
        } else if (mood === 'found' && now >= this.nextCall) {
          this.nextCall = now + 6;
          this.playLine(this.choose(['found', 'here', 'run']), 1.55);
        } else if (mood === 'search' && now >= this.nextSearch) {
          this.nextSearch = now + 14;
          this.playLine('heard', 1.35);
        }
      }
    }
    if (mood === 'escape' && !this.isBrideSpeaking() && now >= this.nextThreat) {
      this.nextThreat = now + 10;
      this.playLine(this.choose(['leave', 'stay', 'wedding']), 1.65, true);
    }
    if (mood !== 'patrol' || this.isBrideSpeaking() || now < this.nextPatrolAt) return;
    if (this.dialogue && this.patrolIndex++ % 4 !== 0) {
      this.playLine(this.choose(['veil', 'marry', 'night']), 1.35);
      this.nextPatrolAt = now + 17 + Math.random() * 6;
      return;
    }
    this.playOriginalPatrol();
  }

  private choose(options: Line[]): Line {
    const chosen = options[Math.floor(Math.random() * options.length)];
    const last = this.lastLine;
    this.lastLine = chosen === last ? options[(options.indexOf(chosen) + 1) % options.length] : chosen;
    return this.lastLine;
  }

  private playOriginalPatrol(): void {
    const ctx = this.ctx;
    const target = this.patrolFilter ?? this.patrolPanner;
    if (!ctx || !this.patrolBuffer || !target || this.isBrideSpeaking()) return;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.patrolBuffer;
    source.playbackRate.value = 0.985 + Math.random() * 0.03;
    const gain = ctx.createGain();
    gain.gain.value = 1.45;
    source.connect(gain).connect(target);
    this.patrolVoice = { source, gain, startedAt: now };
    this.duckWarning(true);
    this.nextPatrolAt = now + 19 + Math.random() * 5;
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (this.patrolVoice?.source === source) {
        this.patrolVoice = null;
        this.duckWarning(false);
      }
    };
    source.start(now);
  }

  private stopPatrolVoice(): void {
    if (!this.patrolVoice || !this.ctx) return;
    const { source, gain } = this.patrolVoice;
    const now = this.ctx.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.03);
    source.stop(now + 0.15);
    this.patrolVoice = null;
    this.duckWarning(false);
  }

  // Only a live chase can start a voice. Decoding may finish after a pause or restart.
  public updateChaseLaugh(distance: number | null): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.laughBuffer || !this.evacLoopActive) return;
    if (distance === null || this.isMuted) {
      this.stopChaseLaugh();
      return;
    }
    const now = ctx.currentTime;
    const proximity = Math.min(1, Math.max(0, (12 - distance) / 10));
    const volume = 1.0 + 0.45 * proximity;
    if (this.laugh) {
      this.laugh.gain.gain.setTargetAtTime(volume, now, 0.12);
      return;
    }
    if (this.patrolVoice || now < this.nextLaughAt || ctx.state !== 'running') return;

    const source = ctx.createBufferSource();
    source.buffer = this.laughBuffer;
    source.playbackRate.value = 0.98 + Math.random() * 0.04;
    const gain = ctx.createGain();
    gain.gain.value = 1.55;
    source.connect(gain).connect(this.patrolFilter ?? this.patrolPanner ?? this.masterGain);
    this.laugh = { source, gain, startedAt: now };
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (this.laugh?.source === source) {
        this.laugh = null;
        this.nextLaughAt = ctx.currentTime + 0.45 + Math.random() * 1.15;
      }
    };
    source.start(now);
  }

  public getVoiceLevel(): number {
    const voice = this.laugh ?? this.patrolVoice;
    if (!voice || !this.ctx || this.ctx.state !== 'running' || this.isMuted) return 0;
    const { source, startedAt } = voice;
    const time = (voice.offset ?? 0) + (this.ctx.currentTime - startedAt) * source.playbackRate.value;
    return source.buffer ? voiceEnergy(source.buffer, time) : 0;
  }

  private stopChaseLaugh(): void {
    if (!this.laugh || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.laugh.gain.gain.setTargetAtTime(0, now, 0.015);
    this.laugh.source.stop(now + 0.08);
    this.laugh = null;
    this.nextLaughAt = now + 0.35;
  }

  /**
   * V1.2 Evacuation loop: tries loading /audio/suona_evac.mp3 first; if unavailable,
   * smoothly falls back to Web Audio API piercing detuned sustained suona drone + low heartbeat pulse.
   */
  public startEvacuationLoop(): void {
    this.stopPatrolVoice();
    this.stopBrideWarningMusic();
    this.stopEvacuationLoop();
    this.evacLoopActive = true;

    if (!this.ctx || !this.masterGain) return;
    this.nextLaughAt = this.ctx.currentTime + 0.35;

    if (this.evacAudioBuffer) {
      this.playEvacBufferLoop(this.evacAudioBuffer);
      return;
    }

    if (this.evacAudioChecked) {
      this.startEvacSynthFallback();
      return;
    }

    // Attempt to fetch /audio/suona_evac.mp3 (relative ./audio/suona_evac.mp3 works on GitHub Pages too)
    this.evacAudioChecked = true;
    void (async () => {
      try {
        const res = await fetch('./audio/suona_evac.mp3');
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || ct.includes('text/html')) {
          throw new Error('suona_evac.mp3 not found');
        }
        const buf = await res.arrayBuffer();
        if (!this.ctx) return;
        const decoded = await this.ctx.decodeAudioData(buf);
        this.evacAudioBuffer = decoded;
        if (this.evacLoopActive) {
          this.playEvacBufferLoop(decoded);
        }
      } catch {
        if (this.evacLoopActive) {
          this.startEvacSynthFallback();
        }
      }
    })();
  }

  private playEvacBufferLoop(buffer: AudioBuffer): void {
    if (!this.ctx || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.75, this.ctx.currentTime + 1.2);

    src.connect(gain);
    gain.connect(this.masterGain);
    src.start(0);

    this.evacBufferSource = src;
    this.evacGainNode = gain;
  }

  private startEvacSynthFallback(): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(0.24, now + 1.4);
    bus.connect(this.masterGain);
    this.evacGainNode = bus;

    // Piercing detuned dual-reed sustained drone (slightly out-of-tune eerie suona long hold)
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1180;
    filter.Q.value = 3.2;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.4;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain);

    // Slow eerie pitch drift LFO for off-key dragging suona dread
    const driftLfo = ctx.createOscillator();
    driftLfo.type = 'sine';
    driftLfo.frequency.value = 0.22;
    const driftGain = ctx.createGain();
    driftGain.gain.value = 22;
    driftLfo.connect(driftGain);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 587.3; // D5
    const osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.value = 602.0; // Intentionally sharp dissonant detune!

    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);
    driftGain.connect(osc2.frequency);

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.38;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(droneGain);
    droneGain.connect(bus);

    // Deep continuous ominous heartbeat sub-drone (55 Hz pulsed by 1.35 Hz LFO)
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 52;
    const subPulseLfo = ctx.createOscillator();
    subPulseLfo.type = 'sine';
    subPulseLfo.frequency.value = 1.35;
    const subPulseDepth = ctx.createGain();
    subPulseDepth.gain.value = 0.28;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.34;
    subPulseLfo.connect(subPulseDepth);
    subPulseDepth.connect(subGain.gain);
    subOsc.connect(subGain);
    subGain.connect(bus);

    const oscs = [osc1, osc2, lfo, driftLfo, subOsc, subPulseLfo];
    for (const o of oscs) o.start(now);

    this.evacSynthOscs = oscs;
    this.evacSynthNodes = [bus, filter, lfoGain, driftGain, droneGain, subPulseDepth, subGain];
  }

  public stopEvacuationLoop(): void {
    this.evacLoopActive = false;
    this.stopChaseLaugh();
    if (this.evacBufferSource) {
      try {
        this.evacBufferSource.stop();
        this.evacBufferSource.disconnect();
      } catch {
        // Ignore
      }
      this.evacBufferSource = null;
    }
    for (const o of this.evacSynthOscs) {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // Ignore
      }
    }
    this.evacSynthOscs = [];
    for (const n of this.evacSynthNodes) {
      try {
        n.disconnect();
      } catch {
        // Ignore
      }
    }
    this.evacSynthNodes = [];
    if (this.evacGainNode) {
      try {
        this.evacGainNode.disconnect();
      } catch {
        // Ignore
      }
      this.evacGainNode = null;
    }
  }

  /**
   * Ghost-Wall spatial loop trigger SFX: eerie Chinese bronze gong crash + sinister ghostly chuckle.
   */
  public playGhostWallLoop(): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Heavy ominous downward-gliding bronze gong
    for (const [f0, f1, g] of [
      [320, 265, 0.34],
      [485, 412, 0.22],
      [760, 680, 0.14],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 1.2);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(g, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.3);
    }

    // Play real crying-laughing female voice burst on Ghost-Wall trigger (fallback to filtered noise if not yet decoded)
    if (this.laughBuffer && !this.isMuted) {
      const src = ctx.createBufferSource();
      src.buffer = this.laughBuffer;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + 0.08);
      g.gain.linearRampToValueAtTime(1.35, now + 0.18);
      g.gain.setValueAtTime(1.35, now + 2.5);
      g.gain.exponentialRampToValueAtTime(0.001, now + 3.2);
      src.connect(g).connect(this.masterGain);
      src.start(now + 0.08, 0, Math.min(3.3, this.laughBuffer.duration));
    } else if (this.noiseBuffer) {
      const syllables = [0.12, 0.3, 0.48, 0.68];
      syllables.forEach((offset, idx) => {
        const t = now + offset;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer!;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1050 - idx * 85, t);
        bp.Q.value = 6.5;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.28, t + 0.035);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain!);
        src.start(t, Math.random() * 2, 0.16);
      });
    }
  }

  /**
   * Shrill eerie female ghost laugh when grabbing a fake bridal shoe in the West Wing.
   */
  public playFakeShoeLaugh(): void {
    if (!this.ctx || !this.masterGain || this.isMuted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Prefer our real Gemini 3.8 crying-laughing Ghost Bride audio instead of robotic synth!
    if (this.laughBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.laughBuffer;
      src.playbackRate.value = 1.0 + Math.random() * 0.03;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(1.4, now + 0.08);
      g.gain.setValueAtTime(1.4, now + 2.8);
      g.gain.exponentialRampToValueAtTime(0.001, now + 3.6);
      src.connect(g).connect(this.masterGain);
      src.start(now, 0, Math.min(3.7, this.laughBuffer.duration));
      return;
    }

    const syllables = [
      { t: 0.0, f0: 980, f1: 720, d: 0.16 },
      { t: 0.17, f0: 1120, f1: 780, d: 0.16 },
      { t: 0.34, f0: 1240, f1: 820, d: 0.18 },
      { t: 0.54, f0: 1080, f1: 580, d: 0.32 },
    ];
    for (const s of syllables) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(s.f0, now + s.t);
      osc.frequency.exponentialRampToValueAtTime(s.f1, now + s.t + s.d);

      filter.type = 'bandpass';
      filter.frequency.value = 1450;
      filter.Q.value = 4.2;

      gain.gain.setValueAtTime(0.0001, now + s.t);
      gain.gain.linearRampToValueAtTime(0.14, now + s.t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + s.t + s.d);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + s.t);
      osc.stop(now + s.t + s.d + 0.03);
    }
  }

  /**
   * Subtle flame whoosh when lighting one of the East Wing red candles.
   */
  public playCandleLight(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.22);
    bp.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 2, 0.28);
  }

  /**
   * Metallic lock click + wooden door creak when unlocking a wing door.
   */
  public playDoorUnlock(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);

    this.playWoodCreak();
  }

  /**
   * Low ominous seal thrum when the Red Threshold barrier activates or blocks exit.
   */
  public playBarrierHum(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playThump(now, 96, 36, 0.45, 0.55);
  }

  // Each recording contains one whole movement of the clapper, including its rebound.
  public playBrideStepChime(intensity = 0.7, delaySec = 0, omen = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.brideBellFilter || this.isMuted) return;
    const strong = intensity > 0.5 && Math.random() < (intensity > 0.8 ? 0.65 : 0.34);
    const buffer = strong ? this.swingBell ?? this.softBell : this.softBell ?? this.swingBell;
    if (!buffer) return;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.982 + Math.random() * 0.036;
    const gain = ctx.createGain();
    gain.gain.value = intensity * (0.61 + Math.random() * 0.1) * (this.patrolVoice ? 0.58 : 1);
    source.connect(gain).connect(omen ? this.masterGain : this.brideBellFilter);
    this.ringingBells.set(source, gain);
    source.onended = () => {
      this.ringingBells.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(ctx.currentTime + delaySec);
  }

  private fadeBells(now: number): void {
    for (const [source, gain] of this.ringingBells) {
      gain.gain.setTargetAtTime(0, now, 0.025);
      source.stop(now + 0.14);
    }
    this.ringingBells.clear();
  }

  /**
   * Mystical jade/brass chime when collecting a Spirit Wedding Relic.
   */
  public playRelicPickup(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99, 1046.5];

    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  /**
   * Resonant gong + curse-breaking shimmer when breaking the wedding ritual at the altar.
   */
  public playRitualBreak(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freqs = [110, 220, 329.6, 440, 659.25];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.09, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 2.3);
    });
  }

  /**
   * Relieved dawn bell chord when escaping Shen Mansion.
   */
  public playVictory(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.9);
    });
  }

  /**
   * Sharp dissonant horror string sting when Shen Hongling locks eyes on the player.
   */
  public playSpotSting(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (const f of [830, 880, 1245]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + 0.55);

      filter.type = 'bandpass';
      filter.frequency.value = 1600;
      filter.Q.value = 3.2;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.78);
    }
  }

  /**
   * High-impact ghostly screech + sub-bass boom when caught by Shen Hongling.
   */
  public playCaughtScreech(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Sub-bass impact slam
    this.playThump(now, 120, 26, 0.55, 0.95);

    // Dissonant metallic screech cluster
    for (const [f0, f1] of [
      [740, 1180],
      [790, 1255],
      [1480, 920],
    ]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.7);

      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 2.0;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.9);
    }
  }

  /**
   * Eerie low funeral gong / dissonant chord on assimilation Game Over.
   */
  public playGameOver(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const freqs = [55, 58.5, 112, 163];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = f < 70 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, now + 2.4);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 2.6);
    }
  }
}
