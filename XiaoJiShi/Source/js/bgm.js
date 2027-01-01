// Warm, cozy Jiangnan street-fair global BGM rendered ONCE asynchronously via OfflineAudioContext
// into a seamless cyclic-wrapped stereo AudioBuffer (~0.01% runtime CPU, zero JS timers!).
(function (root) {
  'use strict';

  const SAMPLE_RATE = 22050;
  const BPM = 96;
  const BEAT = 60 / BPM;       // 0.625 s
  const BAR = BEAT * 4;        // 2.500 s
  const BARS = 16;
  const LOOP_SEC = BAR * BARS; // 40.000 s seamless loop
  const TAIL_SEC = 3.0;        // reverb & ring-out folded back into bar 1

  const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

  // Deterministic PRNG so the subtle acoustic humanization is clean and repeatable
  function makeRand(seed = 20270518) {
    let s = seed >>> 0;
    return () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296);
  }

  // Physical-modeling Karplus-Strong nylon acoustic guitar / guzheng pluck buffer
  function makePluckBuffer(ctx, freq, dur, brightness = 0.56, rand = Math.random) {
    const sr = ctx.sampleRate;
    const len = Math.max(64, Math.floor(sr * dur));
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);
    const period = Math.max(2, Math.round(sr / freq));
    const ring = new Float32Array(period);
    // Warm soft-finger excitation (low-passed noise burst)
    let lp = 0;
    for (let i = 0; i < period; i++) {
      lp = lp * 0.62 + (rand() * 2 - 1) * 0.38;
      ring[i] = lp;
    }
    const damp = 0.9925 - (1 - brightness) * 0.006;
    const blend = 0.50 + brightness * 0.22;
    let idx = 0, prev = ring[period - 1];
    for (let i = 0; i < len; i++) {
      const cur = ring[idx];
      const next = (cur * blend + prev * (1 - blend)) * damp;
      ring[idx] = next;
      prev = cur;
      idx = (idx + 1) % period;
      // Gentle attack & end fade to avoid any sample clicks
      const env = i < 48 ? i / 48 : i > len - 480 ? (len - i) / 480 : 1;
      out[i] = cur * env;
    }
    return buf;
  }

  // Warm wooden courtyard hall impulse response (0.36s smooth damped stereo room — fast convolution!)
  function makeRoomIR(ctx, rand) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 0.36);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.5) * Math.min(1, i / (sr * 0.012));
        lp = lp * 0.78 + (rand() * 2 - 1) * 0.22;
        d[i] = lp * env * 0.44;
      }
    }
    return buf;
  }

  function schedulePluck(ctx, dest, pluckCache, midi, time, dur, vol, panVal, brightness, rand) {
    let buffer = pluckCache.get(midi);
    if (!buffer) {
      buffer = makePluckBuffer(ctx, midiHz(midi), dur, brightness, rand);
      pluckCache.set(midi, buffer);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = panVal;
      src.connect(g).connect(p).connect(dest);
    } else {
      src.connect(g).connect(dest);
    }
    src.start(time);
  }

  // Warm wooden felt marimba / kalimba voice
  function scheduleMarimba(ctx, dest, midi, time, dur, vol, panVal) {
    const f = midiHz(midi);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    const g1 = ctx.createGain(), g2 = ctx.createGain();
    o1.type = 'sine'; o1.frequency.setValueAtTime(f, time);
    o2.type = 'sine'; o2.frequency.setValueAtTime(f * 3.98, time);
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(vol, time + 0.010);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(vol * 0.14, time + 0.005);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.11, dur * 0.28));

    const out = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (out) {
      out.pan.value = panVal;
      o1.connect(g1).connect(out);
      o2.connect(g2).connect(out);
      out.connect(dest);
    } else {
      o1.connect(g1).connect(dest);
      o2.connect(g2).connect(dest);
    }
    o1.start(time); o2.start(time);
    o1.stop(time + dur + 0.03); o2.stop(time + dur + 0.03);
  }

  // Tender warm Jiangnan bamboo flute / ocarina phrase voice (gentle vibrato, silky breath envelope)
  function scheduleFlute(ctx, dest, midi, time, dur, vol, panVal) {
    const f = midiHz(midi);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    const vib = ctx.createOscillator(), vibG = ctx.createGain();
    const lp = ctx.createBiquadFilter(), g = ctx.createGain();

    o1.type = 'sine'; o1.frequency.setValueAtTime(f * 0.992, time);
    o1.frequency.exponentialRampToValueAtTime(f, time + 0.075);
    o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2, time);
    const g2 = ctx.createGain(); g2.gain.value = 0.08;

    vib.frequency.setValueAtTime(4.8, time);
    vibG.gain.setValueAtTime(0, time);
    vibG.gain.linearRampToValueAtTime(f * 0.0065, time + Math.min(0.45, dur * 0.55));
    vib.connect(vibG).connect(o1.frequency);

    lp.type = 'lowpass'; lp.frequency.value = 2100;
    const atk = Math.min(0.14, dur * 0.28);
    const rel = Math.min(0.24, dur * 0.35);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + atk);
    g.gain.setValueAtTime(vol * 0.88, Math.max(time + atk, time + dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    o1.connect(lp); o2.connect(g2).connect(lp);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = panVal;
      lp.connect(g).connect(p).connect(dest);
    } else {
      lp.connect(g).connect(dest);
    }
    o1.start(time); o2.start(time); vib.start(time);
    o1.stop(time + dur + 0.04); o2.stop(time + dur + 0.04); vib.stop(time + dur + 0.04);
  }

  // Soft warm upright acoustic bass
  function scheduleBass(ctx, dest, midi, time, dur, vol) {
    const f = midiHz(midi);
    const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, time);
    lp.type = 'lowpass'; lp.frequency.value = 340;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.025);
    g.gain.exponentialRampToValueAtTime(vol * 0.42, time + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    o.connect(lp).connect(g).connect(dest);
    o.start(time); o.stop(time + dur + 0.04);
  }

  // Soft sunlight celesta bell sparkle at phrase endings
  function scheduleBell(ctx, dest, midi, time, vol, panVal) {
    const f = midiHz(midi);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    const g1 = ctx.createGain(), g2 = ctx.createGain();
    o1.type = 'sine'; o1.frequency.value = f;
    o2.type = 'sine'; o2.frequency.value = f * 2;
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(vol, time + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + 1.5);
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(vol * 0.22, time + 0.01);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + 0.65);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = panVal;
      o1.connect(g1).connect(p); o2.connect(g2).connect(p); p.connect(dest);
    } else {
      o1.connect(g1).connect(dest); o2.connect(g2).connect(dest);
    }
    o1.start(time); o2.start(time);
    o1.stop(time + 1.55); o2.stop(time + 0.7);
  }

  // 16-bar sunlit cozy Jiangnan chord progression in F major pentatonic
  // Each bar: [bassMidi, [guitarChordMidi...]]
  const PROGRESSION = [
    // A: Sunlit courtyard morning
    [41, [53, 57, 60, 64]], // Fmaj7
    [38, [50, 57, 60, 65]], // Dm7
    [46, [53, 58, 62, 65]], // Bbmaj7
    [48, [55, 60, 64, 67]], // C6
    // A': Gentle breeze over lotus pond
    [41, [53, 57, 60, 64]], // Fmaj7
    [45, [52, 57, 60, 64]], // Am7
    [43, [53, 58, 62, 65]], // Gm7
    [48, [55, 58, 62, 65]], // C9sus4
    // B: Warm afternoon stroll between stalls
    [46, [53, 58, 62, 65]], // Bbmaj7
    [48, [55, 60, 64, 69]], // C6
    [45, [52, 57, 60, 64]], // Am7
    [38, [50, 57, 60, 65]], // Dm7
    // A'': Cozy sunset homecoming
    [43, [53, 58, 62, 65]], // Gm7
    [48, [55, 60, 64, 67]], // C6
    [41, [53, 57, 60, 65]], // Fadd9
    [41, [53, 57, 60, 64]]  // Fmaj7 warm cadence
  ];

  // Expressive singing pentatonic melody: [barIndex, beatOffset, midi, durationBeats, voice]
  // voice: 'm' = marimba/kalimba, 'f' = bamboo flute/ocarina
  const MELODY = [
    // Bars 0-3 (A)
    [0, 0.0, 69, 1.5, 'm'], [0, 1.5, 72, 1.0, 'm'], [0, 2.5, 74, 1.5, 'm'],
    [1, 0.0, 72, 1.5, 'm'], [1, 1.5, 69, 1.0, 'm'], [1, 2.5, 67, 1.5, 'm'],
    [2, 0.0, 65, 1.0, 'm'], [2, 1.0, 67, 1.0, 'm'], [2, 2.0, 69, 1.5, 'm'], [2, 3.5, 72, 0.5, 'm'],
    [3, 0.0, 67, 3.0, 'm'],

    // Bars 4-7 (A' — bamboo flute softly answers!)
    [4, 0.0, 69, 1.5, 'm'], [4, 1.5, 72, 1.0, 'm'], [4, 2.5, 77, 1.5, 'f'],
    [5, 0.0, 76, 1.5, 'f'], [5, 1.5, 72, 1.0, 'f'], [5, 2.5, 69, 1.5, 'f'],
    [6, 0.0, 74, 1.5, 'm'], [6, 1.5, 72, 1.0, 'm'], [6, 2.5, 69, 1.0, 'm'], [6, 3.5, 67, 0.5, 'm'],
    [7, 0.0, 67, 2.5, 'f'], [7, 3.0, 69, 1.0, 'm'],

    // Bars 8-11 (B — heartwarming sunny lift)
    [8, 0.0, 74, 1.5, 'f'], [8, 1.5, 77, 1.0, 'f'], [8, 2.5, 74, 1.5, 'f'],
    [9, 0.0, 72, 1.5, 'f'], [9, 1.5, 69, 1.0, 'm'], [9, 2.5, 72, 1.5, 'm'],
    [10, 0.0, 76, 1.5, 'f'], [10, 1.5, 72, 1.0, 'f'], [10, 2.5, 69, 1.5, 'f'],
    [11, 0.0, 72, 1.5, 'm'], [11, 1.5, 69, 1.0, 'm'], [11, 2.5, 65, 1.5, 'm'],

    // Bars 12-15 (A'' — tender smile returning home)
    [12, 0.0, 67, 1.0, 'm'], [12, 1.0, 69, 1.0, 'm'], [12, 2.0, 74, 1.5, 'm'], [12, 3.5, 72, 0.5, 'm'],
    [13, 0.0, 72, 1.5, 'f'], [13, 1.5, 69, 1.0, 'f'], [13, 2.5, 67, 1.5, 'f'],
    [14, 0.0, 65, 2.0, 'f'], [14, 2.0, 69, 1.0, 'm'], [14, 3.0, 72, 1.0, 'm'],
    [15, 0.0, 69, 2.8, 'f']
  ];

  // Sparkle bell accents on phrase landmarks
  const BELLS = [
    [0, 0.0, 81], [3, 0.0, 79], [4, 0.0, 84], [8, 0.0, 86],
    [12, 0.0, 81], [14, 0.0, 84], [15, 2.0, 81]
  ];

  async function renderCozyBgmBuffer() {
    const OfflineCtx = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    if (!OfflineCtx) return null;
    const totalFrames = Math.ceil((LOOP_SEC + TAIL_SEC) * SAMPLE_RATE);
    const ctx = new OfflineCtx(2, totalFrames, SAMPLE_RATE);
    const rand = makeRand(20270518);

    // Master cozy warmth bus: gentle high-shelf rolloff + soft courtyard reverb send
    const master = ctx.createGain();
    master.gain.value = 0.86;
    const warmFilter = ctx.createBiquadFilter();
    warmFilter.type = 'lowpass';
    warmFilter.frequency.value = 5600;
    warmFilter.Q.value = 0.5;

    const dry = ctx.createGain(); dry.gain.value = 0.82;
    const wet = ctx.createGain(); wet.gain.value = 0.24;
    const rev = ctx.createConvolver();
    rev.buffer = makeRoomIR(ctx, rand);

    master.connect(warmFilter);
    warmFilter.connect(dry).connect(ctx.destination);
    warmFilter.connect(rev).connect(wet).connect(ctx.destination);

    // 1. Acoustic nylon guitar / guzheng fingerpicking + warm upright bass (cached by MIDI pitch!)
    const pluckCache = new Map();
    const pickPattern = [0, 1, 2, 3, 2, 1, 3, 2]; // 8 eighth-notes per bar
    for (let bar = 0; bar < BARS; bar++) {
      const t0 = bar * BAR;
      const [bassMidi, chord] = PROGRESSION[bar];
      // Bass on beat 1 and gentle pickup on beat 3
      scheduleBass(ctx, master, bassMidi, t0, BEAT * 2.1, 0.22);
      scheduleBass(ctx, master, bassMidi + 7, t0 + BEAT * 2.5, BEAT * 1.45, 0.14);

      // Gentle strummed/arpeggiated acoustic strings with subtle human micro-timing
      for (let step = 0; step < 8; step++) {
        // Leave subtle breathing space on final bar beat 4
        if (bar === BARS - 1 && step >= 6) continue;
        const note = chord[pickPattern[step]];
        const jitter = (rand() - 0.5) * 0.012;
        const when = Math.max(0, t0 + step * (BEAT * 0.5) + jitter);
        const accent = step === 0 ? 0.135 : step === 4 ? 0.11 : 0.085;
        const pan = (step % 2 === 0 ? -0.28 : 0.28) + (rand() - 0.5) * 0.12;
        schedulePluck(ctx, master, pluckCache, note, when, BEAT * 2.35, accent, pan, 0.52, rand);
      }
    }

    // 2. Tender Jiangnan pentatonic melody (marimba + soft bamboo flute)
    for (const [bar, beat, midi, durBeats, voice] of MELODY) {
      const when = bar * BAR + beat * BEAT;
      const dur = durBeats * BEAT;
      if (voice === 'f') {
        scheduleFlute(ctx, master, midi, when, dur * 1.08, 0.115, 0.18);
        // Subtle marimba doubling on strong downbeats for clarity
        if (beat === 0) scheduleMarimba(ctx, master, midi, when, Math.min(1.1, dur), 0.075, -0.14);
      } else {
        scheduleMarimba(ctx, master, midi, when, Math.max(0.75, dur * 1.15), 0.165, -0.12);
      }
    }

    // 3. Delicate sunlit celesta sparkles at phrase landmarks
    for (const [bar, beat, midi] of BELLS) {
      scheduleBell(ctx, master, midi, bar * BAR + beat * BEAT, 0.052, 0.34);
    }

    const rendered = await ctx.startRendering();
    // Fold trailing reverb/release [LOOP_SEC .. LOOP_SEC+TAIL_SEC] onto [0 .. TAIL_SEC] and gently normalize to 0.76 peak
    const loopFrames = Math.round(LOOP_SEC * SAMPLE_RATE);
    const tailFrames = rendered.length - loopFrames;
    const out = ctx.createBuffer(2, loopFrames, SAMPLE_RATE);
    const wrapLen = Math.min(tailFrames, loopFrames);
    let peak = 0;
    for (let ch = 0; ch < 2; ch++) {
      const srcData = rendered.getChannelData(ch);
      const dstData = out.getChannelData(ch);
      dstData.set(srcData.subarray(0, loopFrames));
      for (let i = 0; i < wrapLen; i++) dstData[i] += srcData[loopFrames + i];
      for (let i = 0; i < loopFrames; i++) {
        const a = Math.abs(dstData[i]);
        if (a > peak) peak = a;
      }
    }
    const norm = peak > 0.01 ? 0.76 / peak : 1;
    for (let ch = 0; ch < 2; ch++) {
      const d = out.getChannelData(ch);
      for (let i = 0; i < loopFrames; i++) d[i] = Math.max(-0.98, Math.min(0.98, d[i] * norm));
    }
    return out;
  }

  const api = { renderCozyBgmBuffer, LOOP_SEC, SAMPLE_RATE, BARS, BPM };
  if (typeof module !== 'undefined') module.exports = api;
  else root.CozyBgm = api;
})(globalThis);
