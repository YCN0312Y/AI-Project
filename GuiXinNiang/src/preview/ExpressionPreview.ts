import * as THREE from 'three';
import { voiceEnergy } from '../audio/HorrorAudio';
import type { GhostBrideAI } from '../entities/GhostBrideAI';

const { smoothstep } = THREE.MathUtils;

// A short performance with the in-game mesh and the same voice envelope.
// The preview opens silently. Only the sound button creates a live audio context.
export function expressionPreview(bride: GhostBrideAI, scene: THREE.Scene, renderer: THREE.WebGLRenderer,
  key: THREE.DirectionalLight, rim: THREE.DirectionalLight, fill: THREE.DirectionalLight) {
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.05, 12);
  const control = document.querySelector<HTMLButtonElement>('#voice-preview')!;
  const caption = document.querySelector<HTMLElement>('#expression-caption')!;
  const backdrop = document.createElement('canvas');
  backdrop.width = 512;
  backdrop.height = 384;
  const ctx = backdrop.getContext('2d')!;
  const glow = ctx.createRadialGradient(260, 213, 70, 252, 174, 298);
  glow.addColorStop(0, '#612121');
  glow.addColorStop(0.58, '#2a0b12');
  glow.addColorStop(1, '#0e080b');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 384);
  const background = new THREE.CanvasTexture(backdrop);
  background.colorSpace = THREE.SRGBColorSpace;
  let laugh: AudioBuffer | undefined;
  let audio: AudioContext | undefined;
  let source: AudioBufferSourceNode | undefined;
  let audible = false;
  let frame = 0, last = 0, time = 0;
  const soundAt = 4.8;

  async function loadVoice() {
    try {
      const res = await fetch(new URL('../audio/bride-laugh.mp3', import.meta.url));
      if (!res.ok) throw new Error(res.statusText);
      const decoder = new OfflineAudioContext(1, 1, 44100);
      laugh = await decoder.decodeAudioData(await res.arrayBuffer());
      control.disabled = false;
    } catch {
      control.textContent = '笑声加载失败';
    }
  }

  function play() {
    source?.stop();
    source = undefined;
    if (!audible || !audio || !laugh || time >= soundAt + laugh.duration) return;
    source = audio.createBufferSource();
    source.buffer = laugh;
    const gain = audio.createGain();
    gain.gain.value = 0.45;
    source.connect(gain).connect(audio.destination);
    source.start(audio.currentTime + Math.max(0, soundAt - time), Math.max(0, time - soundAt));
  }

  control.onclick = () => {
    audio ??= new AudioContext();
    void audio.resume();
    audible = !audible;
    control.textContent = audible ? '关闭笑声' : '开启笑声';
    play();
  };

  function draw(t: number, dt: number) {
    const listen = smoothstep(t, 2, 2.8) - smoothstep(t, 3.65, 4.23);
    const chase = smoothstep(t, 3.75, 5.35);
    const attack = smoothstep(t, 9.08, 9.43);
    const mood = t < 2 ? 'idle' : t < 3.72 ? 'listen' : t < 4.7 ? 'hunt' : t < 9.08 ? 'chase' : 'caught';
    const label = { idle: '巡游', listen: '倾听', hunt: '锁定', chase: '追逐', caught: '扑近' }[mood];
    if (caption.textContent !== label) caption.textContent = label;
    const voice = laugh && t >= soundAt ? voiceEnergy(laugh, t - soundAt) : 0;
    const yaw = (0.23 * Math.cos(t * 0.92) - 0.17 * listen) * (1 - chase);
    const tilt = 0.041 * Math.sin(t * 1.71) - 0.16 * listen + 0.105 * chase + 0.085 * attack;
    bride.headGroup.rotation.set(0.025 + 0.092 * listen - 0.057 * chase - 0.052 * voice, yaw, tilt);
    bride.expression.update(dt, mood, -yaw * 45, 5 * listen, voice, t - 9.08);
    bride.animateSilk(t, dt);
    camera.position.set(0, 1.6, 0.936 - 0.149 * smoothstep(t, 0, 8.4) - 0.111 * attack);
    camera.lookAt(0, 1.6 - 0.012 * attack, 0.08);
    renderer.render(scene, camera);
  }

  function tick(now: number) {
    const dt = Math.max(0, (now - last) * 0.001);
    last = now;
    time += dt;
    if (time >= 10) {
      time = 0;
      bride.expression.still(false);
      play();
    }
    draw(time, Math.min(0.08, dt));
    frame = requestAnimationFrame(tick);
  }

  function start() {
    if (!laugh) void loadVoice();
    scene.background = background;
    key.position.set(-2, 3, 3.5);
    rim.position.set(3.5, 1.2, -2.9);
    fill.position.set(2.2, 0.6, 2.8);
    key.color.setHex(0xffe0cf);
    rim.color.setHex(0xff4931);
    rim.intensity = 4.8;
    renderer.toneMappingExposure = 0.78;
    renderer.setScissorTest(false);
    renderer.setSize(1152, 864, false);
    renderer.setViewport(0, 0, 1152, 864);
    bride.expression.still(false);
    time = 0;
    last = performance.now();
    play();
    tick(last);
  }

  function stop() {
    cancelAnimationFrame(frame);
    source?.stop();
    source = undefined;
    scene.background = null;
    key.color.setHex(0xffefda);
    rim.color.setHex(0xffdfba);
    rim.intensity = 2.28;
    renderer.toneMappingExposure = 1.05;
    bride.headGroup.rotation.set(0, 0, 0);
  }
  return { start, stop };
}
