// Global audio engine (kept 套大鹅 SFX intact; upgraded all other stall SFX to realistic acoustics,
// added lazy-decoded neural boss voices, and added zero-CPU looping Cozy Jiangnan BGM with voice ducking).
(function () {
  'use strict';
  const {clamp, paints} = Toss;
  const tau = Math.PI*2;

  class Sounds {
    constructor(enabled) {
      this.enabled = enabled;
      this.clips = new Map();
      this.voiceRequest = 0;
      this.voice = null;
      this.bgmBuffer = null;
      this.bgmPromise = null;
      this.bgmSource = null;
      this.bgmGain = null;
      this.bgmBaseVol = 0.28;
      this.bgmDuckVol = 0.10;
      this.bgmTimer = 0;
      this.noiseBuf = null;
    }

    unlock() {
      if (!this.enabled) return;
      try {
        this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(()=>{});
        if (!this.bgmSource && !this.bgmTimer) {
          this.bgmTimer = setTimeout(() => {
            this.bgmTimer = 0;
            if (typeof requestIdleCallback === 'function') requestIdleCallback(() => this.startBgm(), { timeout: 600 });
            else this.startBgm();
          }, 420);
        }
      } catch { this.enabled = false; }
    }

    setSuspended(hidden) {
      if (!this.ctx) return;
      if (hidden) {
        this.stopVoice();
        if (this.ctx.state === 'running') this.ctx.suspend().catch(()=>{});
      } else if (this.enabled) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(()=>{});
        this.startBgm();
      }
    }

    ensureNoise() {
      const ac = this.ctx;
      if (!ac) return null;
      if (!this.noiseBuf) {
        const len = Math.floor(ac.sampleRate * 0.65);
        this.noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      return this.noiseBuf;
    }

    // Filtered noise burst helper (for crisp foil scratching, paper slides, wood taps, box rattles, whistles)
    noiseBurst(dur, filterType, fStart, fEnd, q, level, delay = 0) {
      const ac = this.ctx, buf = this.ensureNoise();
      if (!this.enabled || !ac || !buf) return;
      const t = ac.currentTime + delay;
      const src = ac.createBufferSource();
      src.buffer = buf;
      const flt = ac.createBiquadFilter();
      flt.type = filterType;
      flt.Q.value = q;
      flt.frequency.setValueAtTime(fStart, t);
      if (fEnd !== fStart) flt.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t + dur);
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(level, t + Math.min(0.012, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(flt).connect(gain).connect(ac.destination);
      const offset = Math.random() * Math.max(0.01, buf.duration - dur - 0.02);
      src.start(t, offset, dur + 0.01);
    }

    // Warm resonant wooden marimba / bell tone with realistic quick harmonic decay
    marimba(freq, dur, level, delay = 0, overtone = 3.98) {
      if (!this.enabled || !this.ctx) return;
      this.tone(freq, freq * 0.998, dur, level, 'sine', delay);
      this.tone(freq * overtone, freq * overtone, Math.min(0.08, dur * 0.25), level * 0.18, 'sine', delay);
    }

    // Realistic metallic coin clink (inharmonic ring pair)
    coinClink(baseFreq, level = 0.075, delay = 0) {
      if (!this.enabled || !this.ctx) return;
      this.tone(baseFreq, baseFreq * 0.997, 0.22, level, 'sine', delay);
      this.tone(baseFreq * 1.515, baseFreq * 1.512, 0.16, level * 0.55, 'sine', delay);
      this.noiseBurst(0.016, 'highpass', 3200, 3200, 0.7, level * 0.45, delay);
    }

    // Smoothly duck BGM while any stall boss is speaking so voices stay crystal clear
    duckBgm(ducking) {
      if (!this.bgmGain || !this.ctx) return;
      const t = this.ctx.currentTime;
      const target = ducking ? this.bgmDuckVol : this.bgmBaseVol;
      try {
        this.bgmGain.gain.cancelScheduledValues(t);
        this.bgmGain.gain.setTargetAtTime(target, t, ducking ? 0.06 : 0.22);
      } catch {}
    }

    async startBgm() {
      if (!this.enabled || !this.ctx || document.hidden || this.bgmSource) return;
      if (!window.CozyBgm?.renderCozyBgmBuffer) return;
      try {
        if (!this.bgmBuffer) {
          this.bgmPromise ??= window.CozyBgm.renderCozyBgmBuffer();
          this.bgmBuffer = await this.bgmPromise;
        }
        if (!this.enabled || !this.ctx || !this.bgmBuffer || document.hidden || this.bgmSource) return;
        const ac = this.ctx;
        const src = ac.createBufferSource();
        src.buffer = this.bgmBuffer;
        src.loop = true;
        const gain = ac.createGain();
        const t = ac.currentTime;
        const target = this.voice ? this.bgmDuckVol : this.bgmBaseVol;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(target, t + 1.15);
        src.connect(gain).connect(ac.destination);
        src.start(t);
        this.bgmSource = src;
        this.bgmGain = gain;
      } catch {
        // BGM failure never blocks SFX or gameplay
      }
    }

    stopBgm() {
      if (this.bgmTimer) { clearTimeout(this.bgmTimer); this.bgmTimer = 0; }
      if (this.bgmSource) {
        try { this.bgmSource.stop(); } catch {}
        try { this.bgmSource.disconnect(); } catch {}
        this.bgmSource = null;
      }
      if (this.bgmGain) {
        try { this.bgmGain.disconnect(); } catch {}
        this.bgmGain = null;
      }
    }

    stopVoice() {
      this.voiceRequest++;
      if (this.voice) {
        try { this.voice.stop(); } catch {}
        this.voice = null;
      }
      this.duckBgm(false);
    }

    async playClip(cacheKey, base64Data) {
      this.stopVoice();
      const ac = this.ctx, request = this.voiceRequest;
      if (!this.enabled || !ac || !base64Data) return;
      try {
        if (!this.clips.has(cacheKey)) {
          const bytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
          this.clips.set(cacheKey, await ac.decodeAudioData(bytes.buffer));
        }
        if (!this.enabled || request !== this.voiceRequest || document.hidden) return;
        const source = ac.createBufferSource();
        source.buffer = this.clips.get(cacheKey);
        const gain = ac.createGain();
        gain.gain.value = 0.96;
        source.connect(gain).connect(ac.destination);
        this.duckBgm(true);
        source.onended = () => {
          if (this.voice === source) {
            this.voice = null;
            this.duckBgm(false);
          }
        };
        this.voice = source;
        source.start();
      } catch {
        this.duckBgm(false);
      }
    }

    // 套大鹅 Grandpa voice bank (unchanged!)
    speak(id) {
      return this.playClip('goose_' + id, window.KeeperVoice?.[id]);
    }

    // Mandarin reactions for the other five stalls
    speakBoss(clipId) {
      return this.playClip('boss_' + clipId, window.BossVoices?.[clipId]);
    }

    tone(f1,f2,duration,level,wave='sine',delay=0) {
      if (!this.enabled || !this.ctx) return;
      const ac = this.ctx, t = ac.currentTime + delay;
      const osc = ac.createOscillator(), gain = ac.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f1,t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2),t+duration);
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.linearRampToValueAtTime(level,t+Math.min(.014, duration*.3));
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(gain).connect(ac.destination);
      osc.start(t); osc.stop(t+duration+.015);
    }

    play(name) {
      if (!this.enabled || !this.ctx) return;

      // === 套大鹅 original beloved SFX (100% preserved untouched!) ===
      if (name === 'throw') {
        const ac = this.ctx, t = ac.currentTime;
        if (!this.wind) {
          this.wind = ac.createBuffer(1,Math.floor(ac.sampleRate*.31),ac.sampleRate);
          const data = this.wind.getChannelData(0);
          for (let i=0;i<data.length;i++) data[i] = Math.random()*2-1;
        }
        const noise = this.wind;
        const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
        src.buffer = noise; filter.type='bandpass'; filter.Q.value = 1.1;
        filter.frequency.setValueAtTime(2300,t);
        filter.frequency.exponentialRampToValueAtTime(410,t+.27);
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.linearRampToValueAtTime(.28,t+.075);
        gain.gain.exponentialRampToValueAtTime(.001,t+.3);
        src.connect(filter).connect(gain).connect(ac.destination); src.start();
      } else if (name === 'hit') {
        const f = 345 + Math.random()*64;
        for (const [delay,k] of [[0,1],[.125,.85]]) {
          this.tone(f*k,f*.52,.18,.093,'triangle',delay);
          this.tone(f*k*2.02,f*1.05,.17,.044,'sawtooth',delay);
        }
        this.tone(1550,1670,.34,.12,'sine',.122);
        this.tone(2530,2600,.42,.048,'sine',.15);
      } else if (name === 'miss') {
        this.tone(262,108,.11,.074,'triangle',.152);
        this.tone(282,183,.08,.034,'triangle',.32);
      } else if (name === 'done') {
        this.tone(510,1270,.48,.15,'sine');
        this.tone(1850,2120,.63,.075,'sine',.15);

      // === Upgraded Realistic Acoustic SFX for Market & Other 4 Stalls ===
      } else if (name === 'whistle' || name === 'whistleShort') {
        // Authentic pea-whistle: dual detuned resonant pipes + 34Hz pea flutter + airy breath hiss!
        const ac = this.ctx, t = ac.currentTime;
        const dur = name === 'whistle' ? 0.38 : 0.16;
        const osc1 = ac.createOscillator(), osc2 = ac.createOscillator();
        const lfo = ac.createOscillator(), lfoFreq = ac.createGain(), lfoAmp = ac.createGain();
        const gain = ac.createGain();
        osc1.type = 'sine'; osc2.type = 'sine';
        osc1.frequency.setValueAtTime(2680, t); osc1.frequency.linearRampToValueAtTime(2860, t + dur * 0.7);
        osc2.frequency.setValueAtTime(2910, t); osc2.frequency.linearRampToValueAtTime(3090, t + dur * 0.7);
        lfo.frequency.setValueAtTime(34, t);
        lfoFreq.gain.setValueAtTime(95, t);
        lfoAmp.gain.setValueAtTime(0.022, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.072, t + 0.022);
        gain.gain.setValueAtTime(0.068, t + Math.max(0.03, dur - 0.04));
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        lfo.connect(lfoFreq);
        lfoFreq.connect(osc1.frequency); lfoFreq.connect(osc2.frequency);
        lfo.connect(lfoAmp).connect(gain.gain);
        const g2 = ac.createGain(); g2.gain.value = 0.45;
        osc1.connect(gain); osc2.connect(g2).connect(gain);
        gain.connect(ac.destination);
        osc1.start(t); osc2.start(t); lfo.start(t);
        osc1.stop(t + dur + 0.02); osc2.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
        this.noiseBurst(dur, 'bandpass', 3000, 3200, 6.5, 0.038);
      } else if (name === 'gong') {
        // Real festive Chinese brass gong: mallet thump + shimmering inharmonic brass partials!
        this.noiseBurst(0.09, 'lowpass', 520, 180, 0.8, 0.16);
        for (const [f, d, lv] of [[186, 0.82, 0.11], [278, 0.72, 0.072], [394, 0.62, 0.052], [552, 0.48, 0.034], [735, 0.36, 0.022]]) {
          this.tone(f, f * 0.985, d, lv, 'sine', 0.008);
        }
      } else if (name === 'sprint') {
        // Playful fast wooden pattering steps + sunny breeze whoosh!
        this.noiseBurst(0.18, 'bandpass', 650, 2100, 1.8, 0.065);
        for (let i = 0; i < 3; i++) {
          this.marimba(523 + i * 110, 0.12, 0.065, i * 0.055);
        }
      } else if (name === 'nap') {
        // Cute soft wooden marimba sleepy droop + tiny sigh puff
        this.marimba(440, 0.18, 0.068, 0);
        this.marimba(330, 0.28, 0.062, 0.13);
        this.noiseBurst(0.16, 'bandpass', 900, 420, 1.4, 0.03, 0.08);
      } else if (name === 'fanfare') {
        // Warm sunlit fairground marimba & bell celebration
        for (const [f, d, lv] of [[523, 0, 0.095], [659, 0.085, 0.095], [784, 0.17, 0.10], [1047, 0.26, 0.12], [1319, 0.34, 0.085]]) {
          this.marimba(f, 0.48, lv, d);
        }
        this.coinClink(2640, 0.055, 0.28);
      } else if (name === 'scratch') {
        // Authentic metallic coin scraping silver scratch-off foil (crisp granular noise, NOT a beep!)
        const fCenter = 2400 + Math.random() * 1400;
        this.noiseBurst(0.058, 'bandpass', fCenter, fCenter * 0.82, 2.2, 0.082);
        this.noiseBurst(0.025, 'highpass', 4200, 4200, 0.7, 0.028, 0.008);
      } else if (name === 'paper') {
        // Crisp thick lottery cardstock flick + soft counter tap
        this.noiseBurst(0.085, 'bandpass', 1400, 3200, 1.6, 0.095);
        this.marimba(290, 0.06, 0.055, 0.03);
      } else if (name === 'luckyChime') {
        // Warm Chinese guzheng pentatonic pluck flourish (G4-A4-C5-D5-G5)
        for (const [f, d] of [[392, 0], [440, 0.055], [523, 0.11], [587, 0.165], [784, 0.22]]) {
          this.marimba(f, 0.38, 0.075, d, 2.0);
        }
      } else if (name === 'jackpot') {
        // Warm brass gong + sparkling shower of real clinking metal coins!
        this.noiseBurst(0.08, 'lowpass', 480, 180, 0.8, 0.12);
        this.tone(220, 214, 0.65, 0.095, 'sine');
        this.tone(332, 325, 0.55, 0.055, 'sine');
        const freqs = [2200, 2680, 2450, 3120, 2890, 3480];
        freqs.forEach((f, i) => this.coinClink(f, 0.058, 0.06 + i * 0.068));
      } else if (name === 'comfort') {
        // Gentle warm felt marimba sigh
        this.marimba(392, 0.22, 0.068, 0);
        this.marimba(330, 0.30, 0.062, 0.13);
      } else if (name === 'coinIn') {
        // Real heavy arcade coin drop + tumbler bounce + warm chime!
        this.coinClink(2480, 0.075, 0);
        this.coinClink(3180, 0.065, 0.065);
        this.marimba(659, 0.16, 0.065, 0.13);
        this.marimba(988, 0.24, 0.07, 0.20);
      } else if (name === 'claw') {
        // Tactile arcade relay click + gentle mechanical pulley whir (not an electronic whistle!)
        this.noiseBurst(0.024, 'bandpass', 1900, 900, 2.5, 0.085);
        const ac = this.ctx, t = ac.currentTime;
        const osc = ac.createOscillator(), lfo = ac.createOscillator();
        const lfoG = ac.createGain(), lp = ac.createBiquadFilter(), g = ac.createGain();
        osc.type = 'triangle'; osc.frequency.setValueAtTime(128, t); osc.frequency.linearRampToValueAtTime(112, t + 0.22);
        lfo.frequency.setValueAtTime(22, t); lfoG.gain.setValueAtTime(14, t);
        lp.type = 'lowpass'; lp.frequency.value = 380;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.052, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
        lfo.connect(lfoG).connect(osc.frequency);
        osc.connect(lp).connect(g).connect(ac.destination);
        osc.start(t); lfo.start(t); osc.stop(t + 0.25); lfo.stop(t + 0.25);
      } else if (name === 'grabYes') {
        // Mechanical claw clamp click + cheerful marimba double-hop
        this.noiseBurst(0.026, 'bandpass', 1650, 720, 2.2, 0.08);
        this.marimba(523, 0.18, 0.078, 0.02);
        this.marimba(784, 0.24, 0.082, 0.09);
      } else if (name === 'slip' || name === 'slipAww') {
        // Soft plushie tumble thud + gentle playful descending marimba
        this.noiseBurst(0.07, 'lowpass', 420, 140, 0.9, 0.075);
        this.marimba(523, 0.14, 0.068, 0.02);
        this.marimba(440, 0.16, 0.065, 0.11);
        this.marimba(349, 0.24, 0.062, 0.20);
      } else if (name === 'clawWin') {
        // Acrylic prize-door clack + sparkling music-box arcade victory!
        this.noiseBurst(0.032, 'bandpass', 1400, 620, 1.8, 0.085);
        for (const [f, d] of [[523, 0.03], [659, 0.10], [784, 0.17], [1047, 0.24]]) {
          this.marimba(f, 0.36, 0.085, d, 2.0);
        }
      } else if (name === 'boxShake') {
        // Hollow cardboard blind-box gentle shake (2 hollow woody knocks + cute rattle!)
        for (const d of [0, 0.095]) {
          this.noiseBurst(0.042, 'bandpass', 580, 340, 2.8, 0.088, d);
          this.marimba(310 + d * 400, 0.06, 0.048, d);
        }
      } else if (name === 'unbox') {
        // Crisp adhesive paper seal rip + snug hollow box-lid POP!
        this.noiseBurst(0.095, 'bandpass', 2400, 3800, 2.0, 0.082);
        this.tone(190, 560, 0.055, 0.11, 'sine', 0.085);
        this.marimba(784, 0.22, 0.065, 0.13, 2.0);
      } else if (name === 'rareReveal') {
        // Shimmering guzheng + celesta cascade for Rare figurine (招财胖虎)
        for (const [f, d] of [[523, 0], [587, 0.06], [659, 0.12], [784, 0.18], [880, 0.24], [1047, 0.31]]) {
          this.marimba(f, 0.44, 0.082, d, 2.0);
        }
        this.coinClink(2960, 0.048, 0.32);
      } else if (name === 'hiddenReveal') {
        // Grand warm sunlit harp + music-box chord bloom for Hidden figurine (玉兰小羊!)
        for (const [f, d] of [[523, 0], [659, 0.055], [784, 0.11], [988, 0.165], [1047, 0.22], [1319, 0.28], [1568, 0.35], [2093, 0.43]]) {
          this.marimba(f, 0.62, 0.086, d, 2.0);
        }
        this.coinClink(2640, 0.05, 0.36);
        this.coinClink(3520, 0.045, 0.46);
      } else if (name === 'cash' || name === 'win') {
        // Crisp warm real metal coins + sunlit bell chime
        this.coinClink(2420, 0.072, 0);
        this.coinClink(3080, 0.065, 0.075);
        this.marimba(880, 0.26, 0.072, 0.04, 2.0);
        this.marimba(1175, 0.32, 0.075, 0.12, 2.0);
      } else if (name === 'pinPull') {
        // Subtle spring coil ratchet click while pulling back plunger
        this.noiseBurst(0.016, 'bandpass', 1800, 1200, 3.0, 0.042);
        this.tone(420 + Math.random() * 90, 260, 0.028, 0.028, 'triangle');
      } else if (name === 'pinLaunch') {
        // Punchy spring-release twang + glass marble zipping up chute
        this.tone(185, 520, 0.13, 0.078, 'triangle');
        this.noiseBurst(0.11, 'bandpass', 1900, 750, 1.5, 0.095);
        this.tone(680, 1180, 0.08, 0.036, 'sine', 0.02);
      } else if (name === 'pinPeg') {
        // Crisp glass-marble-on-steel nail tink!
        const f = 2250 + Math.random() * 920;
        this.tone(f, f * 0.96, 0.068, 0.056, 'sine');
        this.tone(f * 1.52, f * 1.48, 0.042, 0.024, 'triangle');
      } else if (name === 'pinBumper') {
        // Bouncy white bone rubber bumper kick
        this.tone(360, 620, 0.095, 0.082, 'triangle');
        this.marimba(740, 0.12, 0.052, 0.015, 2.0);
      } else if (name === 'pinWeak') {
        // Playful descending roll-back into right chute
        this.tone(440, 240, 0.16, 0.055, 'sine');
        this.tone(290, 190, 0.14, 0.042, 'triangle', 0.11);
      } else if (name === 'pinMode') {
        // Crisp arcade LED selector chime
        this.marimba(784, 0.11, 0.062, 0, 2.0);
        this.marimba(1047, 0.14, 0.064, 0.055, 2.0);
      } else if (name === 'pinDispense') {
        // Cascading glass marbles clattering into lower tray + cheerful chime!
        for (const [f, d] of [[659, 0], [880, 0.065], [1047, 0.13], [1319, 0.20]]) {
          this.marimba(f, 0.26, 0.072, d, 2.0);
        }
        for (const [f, d] of [[2480, 0.08], [2920, 0.16], [2640, 0.25], [3180, 0.34]]) {
          this.coinClink(f, 0.048, d);
        }
      } else if (name === 'mail') {
        // Gentle warm courtyard wind-chime notification
        this.marimba(784, 0.24, 0.075, 0, 2.0);
        this.marimba(988, 0.26, 0.075, 0.09, 2.0);
        this.marimba(1319, 0.36, 0.082, 0.18, 2.0);
      } else {
        // Warm wooden lacquer tap for UI buttons (replaces harsh 560->880 electronic beep!)
        this.noiseBurst(0.022, 'bandpass', 1450, 820, 2.2, 0.072);
        this.tone(480, 270, 0.042, 0.058, 'sine');
      }
    }
  }

  function star(c,x,y,r,alpha,color='#fffed3') {
    c.globalAlpha = alpha;
    c.fillStyle=color;
    c.beginPath();
    c.moveTo(x,y-r);
    c.quadraticCurveTo(x+.12*r,y-.13*r,x+r*.82,y);
    c.quadraticCurveTo(x+.12*r,y+.13*r,x,y+r);
    c.quadraticCurveTo(x-.12*r,y+.13*r,x-.82*r,y);
    c.quadraticCurveTo(x-.12*r,y-.13*r,x,y-r);
    c.fill(); c.globalAlpha=1;
  }
  class Effects {
    constructor(canvas,game) {
      this.g = game;
      this.canvas = canvas;
      this.c = canvas.getContext('2d');
      this.reset();
      this.resize();
      this.motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    reset() {
      this.bursts = [];
    }
    resize() {
      const {w,h} = this.g;
      const dpr = Toy.fxRatio(w,h);
      if (this.canvas.width===Math.floor(w*dpr) && this.canvas.height===Math.floor(h*dpr)) return;
      this.canvas.width = w*dpr; this.canvas.height = h*dpr;
      this.c.setTransform(dpr,0,0,dpr,0,0);
    }
    hit(shot) {
      const g = this.g;
      this.bursts.push({x:shot.target.x,y:shot.target.y,time:g.time,streak:g.streak,reward:shot.reward});
    }
    burst(b) {
      const c = this.c, {time,w,h,handRadius} = this.g;
      const t = time - b.time, x = b.x*w, y=b.y*h;
      const r = Math.max(39,handRadius);
      const k = Math.min(1,t*1.25);
      if (this.motion) for (let i=0;i<23;i++) {
        const a = i * 2.4;
        const vx = (1.14 + .42*Math.cos(i*4));
        const d = (.2 + k * (2-k)) * r * vx;
        const px = x + Math.cos(a)*d, py = y + Math.sin(a)*d - r*.6*k + r*1.5*k*k;
        if (i%3 === 0) star(c,px,py, r*.181*(1-k),1-k);
        else {
          c.save();
          c.globalAlpha=1-k;
          c.translate(px,py); c.rotate(i + k*9);
          c.fillStyle=paints[i%paints.length];
          c.fillRect(-r*.036,-r*.068,r*.072,r*.14);
          c.restore();
        }
      }
      c.save();
      c.translate(clamp(x,r*.85,w-r*.85),y - r * (.49 + .68 * Math.sqrt(t)));
      c.globalAlpha = clamp((1.08-t)*3.5,0,1);
      c.scale(1+.2*Math.sin(Math.min(1,t*5)*Math.PI),1);
      c.font = '1000 '+ (r*.665) + 'px Arial';
      c.textAlign='center'; c.textBaseline='middle';
      c.fillStyle='#fff474'; c.lineWidth=r*.105; c.lineJoin='round'; c.strokeStyle='#a3430a';
      const text='+'+b.reward+'元';
      c.strokeText(text,0,0); c.fillText(text,0,0);
      if (b.streak>1) {
        c.font='900 '+Math.max(14,r*.259)+'px "Microsoft YaHei",sans-serif';
        c.lineWidth=r*.067; c.fillStyle='#fffefa';
        const label=b.streak+' 连中';
        c.strokeText(label,0,r*.49); c.fillText(label,0,r*.49);
      }
      c.restore();
    }
    draw(pose) {
      const g = this.g, c = this.c, {w,h,time,handY,handRadius:r} = g;
      if (!this.motion && !this.bursts.length && !this.wasBusy) return;
      this.wasBusy = this.bursts.length>0;
      c.clearRect(0,0,w,h);
      if (this.motion) {
        for (let i=0;i<(g.portrait ? 9 : 17);i++) {
          const k=(time*(.043+.0012*i)+i*.382)%1;
          const x = w * ((i*.618 + k*.16 + .027*Math.sin(i+time*1.33))%1);
          const y = h*(k*.84-.015), s = h*(.0041+.0028*Math.cos(i*1.8));
          c.fillStyle = i%3 ? '#ffb9b6' : '#fff9c4';
          c.globalAlpha = .91 * clamp((1-k)*5,0,1);
          c.beginPath(); c.ellipse(x,y,s*1.48,s*(.56+.42*Math.sin(time*3+i)),time*1.53+i,0,tau); c.fill();
        }
        c.globalAlpha=1;
        if (g.crownId>=0 && g.crownTime>0) {
          const b=g.birds[g.crownId], n=g.neck(b);
          for (let i=0;i<3;i++) {
            const phase=time*2+i*2.094;
            star(c,n.x*w+Math.cos(phase)*b.size*h*.32,
              (n.y-.5*b.size+.135*b.size*Math.sin(phase))*h,
              b.size*h*(.048+.03*Math.sin(phase*2)),.96,'#fff79b');
          }
        }
        if (!pose && (g.remaining || !g.purchased) && g.cooldown<=0) {
          for (let i=0;i<3;i++) {
            const k = Math.sin(time*3.2+2.09*i)*.5+.5;
            star(c,w*.5 + [-.84,.95,-.61][i]*r,handY*h+[-.267,.137,.434][i]*r,r*.158*k,k);
          }
        }
      }

      if (this.bursts.length) this.bursts = this.bursts.filter(b=>time-b.time<1.09);
      for (const b of this.bursts) this.burst(b);
    }
  }
  window.Effects=Effects;
  window.Sounds=Sounds;
})();
