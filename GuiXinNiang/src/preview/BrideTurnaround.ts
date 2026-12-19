import * as THREE from 'three';
import { GhostBrideAI } from '../entities/GhostBrideAI';
import { expressionPreview } from './ExpressionPreview';
import './bridePreview.css';

/** Orthographic inspection of the same animated model and textures as the mansion. */
export async function mountBrideTurnaroundPreview(): Promise<void> {
  document.body.className = 'bride-preview';
  document.body.innerHTML = `
    <main class="bride-sheet">
      <header>
        <h1>《鬼新娘》<span>沈红绫</span></h1>
        <nav><button data-mode="views">角色六视图</button><button data-mode="faces">面部特写</button><button data-mode="motion">动态表情</button></nav>
      </header>
      <section>
        <div class="guides"></div>
        <canvas id="turnaround-canvas"></canvas>
        <div class="angles"></div>
        <div class="motion-bar"><span id="expression-caption"></span><button id="voice-preview" disabled>开启笑声</button></div>
      </section>
      <footer>正在加载嫁衣与妆容…</footer>
    </main>`;
  const canvas = document.querySelector<HTMLCanvasElement>('#turnaround-canvas')!;
  const buttons = document.querySelectorAll<HTMLButtonElement>('.bride-sheet nav button');
  const footer = document.querySelector('.bride-sheet footer')!;
  const angles = document.querySelector<HTMLElement>('.bride-sheet .angles')!;
  const section = document.querySelector('.bride-sheet section')!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  const narrow = window.matchMedia('(max-width: 680px)');
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight(0xffefda, 2.04);
  const rim = new THREE.DirectionalLight(0xffdfba, 2.28);
  const fill = new THREE.DirectionalLight(0xd8e1ff, 0.86);
  scene.add(new THREE.HemisphereLight(0xfffaff, 0xceaaa3, 1.22), key, rim, fill);

  const noop = () => {};
  const bride = new GhostBrideAI(scene, {
    onWarningStart: noop, onBrideStepChime: noop, onSpotPlayer: noop,
  });
  bride.group.visible = true;
  bride.group.position.set(0, 0, 0);
  // Use studio lighting in the sheet. In-game point lights are balanced for the unlit corridor.
  bride.group.traverse(o => { if (o instanceof THREE.Light) o.visible = false; });
  if (!await bride.texturesReady) {
    footer.textContent = '角色贴图加载失败，请刷新页面重试。';
    return;
  }
  const axis = new THREE.Vector3(0, 1, 0);
  const motion = expressionPreview(bride, scene, renderer, key, rim, fill);
  const render = (faces: boolean) => {
    const labels = faces ? ['常态', '侧面', '追逐 · 邪笑'] : ['正面', '前侧 3/4', '左侧', '右侧', '后侧 3/4', '背面'];
    const rotations = faces ? [0, 49, 0] : [0, -38, 90, -90, 142, 180];
    const rows = narrow.matches ? 3 : 1;
    const columns = labels.length / rows;
    const width = faces ? 720 : 360, height = 920;
    renderer.setSize(width * columns, height * rows, false);
    angles.style.gridTemplateColumns = 'repeat(' + columns + ', 1fr)';
    const h = faces ? 0.31 : 1.025, w = h * width / height;
    const camera = new THREE.OrthographicCamera(-w, w, h, -h, 0.05, 20);
    const center = faces ? 1.59 : 0.932;
    footer.textContent = '';
    angles.replaceChildren();
    section.classList.toggle('portraits', faces);
    renderer.setScissorTest(true);
    rotations.forEach((degrees, i) => {
      const a = THREE.MathUtils.degToRad(degrees);
      bride.expression.still(faces && i === 2);
      bride.headGroup.rotation.z = faces && i === 2 ? 0.16 : 0;
      bride.animateSilk(0);
      camera.position.set(0, center, 3).applyAxisAngle(axis, a);
      camera.lookAt(0, center, 0);
      key.position.set(-2.7, 3.1, 4).applyAxisAngle(axis, a);
      rim.position.set(3.5, 2.5, -3.3).applyAxisAngle(axis, a);
      fill.position.set(2, 0.6, 3).applyAxisAngle(axis, a);
      const x = width * (i % columns), y = height * (rows - Math.floor(i / columns) - 1);
      renderer.setViewport(x, y, width, height);
      renderer.setScissor(x, y, width, height);
      renderer.render(scene, camera);
      const label = document.createElement('span');
      label.textContent = '0' + (i + 1) + '  ' + labels[i];
      angles.appendChild(label);
    });
  };
  const url = new URL(window.location.href);
  const redraw = () => {
    const value = url.searchParams.get('view');
    const mode = value === 'motion' || value === 'faces' ? value : 'views';
    const playing = mode === 'motion';
    motion.stop();
    section.classList.toggle('motion', playing);
    footer.textContent = '';
    if (playing) motion.start();
    else render(mode === 'faces');
    for (const btn of buttons) btn.setAttribute('aria-pressed', String(mode === btn.dataset.mode));
    canvas.dataset.ready = 'true';
  };
  for (const btn of buttons) {
    btn.onclick = () => {
      const mode = btn.dataset.mode!;
      if (mode === 'views') url.searchParams.delete('view');
      else url.searchParams.set('view', mode);
      history.replaceState(null, '', url);
      redraw();
    };
  }
  narrow.addEventListener('change', redraw);
  redraw();
}
