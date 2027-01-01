// 3D Pastel Arcade Claw Machine stall ("抓娃娃") renderer & interactive controls.
(() => {
  'use strict';
  const T = THREE;
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const el = id => document.getElementById(id);

  function initClawStall(app) {
    const rootEl = el('claw');
    const canvas = el('clawCanvas');
    const fxCanvas = el('clawFx');
    const fx = fxCanvas.getContext('2d');
    const shopEl = el('clawShop');
    const deckEl = el('clawDeck');
    const countEl = el('clawCount');
    const dropBtn = el('clawDrop');
    const toastEl = el('clawToast');
    const panel = el('clawPanel');

    const machine = new ClawGame.ClawMachine();
    const keeper = window.StallKeeper ? new window.StallKeeper.StallKeeper('claw', {
      wrap: el('clawKeeper'), bubble: el('clawSpeech'), sounds: app.sounds
    }) : null;
    const saved = app.wallet.stalls.claw;
    if (saved && Number.isInteger(saved.plays) && saved.plays > 0) {
      machine.reset(saved);
    }

    // Lazy-init Claw Machine WebGL context on first open (saves startup VRAM & shader compile!)
    let gl = null;
    const scene = new T.Scene();
    const TILT = 0.29, SIN = Math.sin(TILT), COS = Math.cos(TILT);
    // Use a true perspective projection matrix on the bundled camera (near-large, far-small depth!)
    const camera = new T.OrthographicCamera(-3.5, 3.5, 2.5, -2.5, 0.5, 60);
    camera.isOrthographicCamera = false;
    camera.isPerspectiveCamera = true;
    const camDist = 11.9, camLookY = 1.18;
    let camParallaxX = 0;

    const box = MarketToy.boxGeo;
    const { sculpt } = Toy;
    let gantryBeam, trolley, cable, clawHead, prongs = [], clawShadow;
    const plushMeshes = new Map();
    const plushGroup = new T.Group(), liveIds = new Set();
    let toys, controls;

    function ensureGL() {
      if (gl) return true;
      gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: false, powerPreference: 'high-performance' });
      gl.setClearColor(0x000000, 0);

      controls = ClawCabinet.install(scene);

      // 1. Pastel Teal & Sakura-Pink 3D Arcade Claw Cabinet with natural depth anchors (1 merged mesh!)
      const cabinet = sculpt('clawCabinetInterior', (o, p) => {
        // Leave a through-opening in both the subfloor and checkerboard.
        const slab = (x0,x1,z0,z1) =>
          p(box(x1-x0,.16,z1-z0),'#fff5dc',(x0+x1)/2,-.08,(z0+z1)/2,1,1,1);
        slab(-2.225,2.225,-1.575,.40);
        slab(-2.225,-2.05,.40,1.44);
        slab(-.91,2.225,.40,1.44);
        slab(-2.225,2.225,1.44,1.575);
        const tw = 4.18/6, td = 2.86/4;
        for (let r=0; r<4; r++) {
          for (let c=0; c<6; c++) {
            const x = -2.09+c*tw+.0225, z = -1.43+r*td+.0225;
            const x0 = r===3 ? Math.max(-.91,x) : x;
            const x1 = x+tw-.045;
            if (x1<=x0) continue;
            const z1 = r===2 && c<2 ? .4 : z+td-.045;
            p(box(x1-x0,.016,z1-z),(r+c)%2 ? '#fce8c8' : '#fffaf0',(x0+x1)/2,.008,(z+z1)/2,1,1,1);
          }
        }
        p(box(4.55, 3.45, 0.16), '#ffedf3', 0, 1.68, -1.62, 1, 1, 1, 0, 0, 0, 0.06);
        for (let i = -3; i <= 3; i++) {
          const tint=i%2?'#a2ece4':'#ffb4c9';
          const y=1.88+Math.abs(i)*.134;
          o(tint,i*.57,y,-1.52,.154,.154,.045);
          for(const side of [-1,1]) o(tint,i*.57+side*.117,y+.11,-1.52,.068,.066,.04);
          for(const side of [-1,1]) o('#956061',i*.57+side*.055,y,-1.478,.017,.024,.016);
          o('#fff7e2',i*.57,y-.038,-1.468,.052,.038,.018);
          o(i % 2 ? '#ffe078' : '#b7e6ff', i * 0.52, 1.25 - (i % 2) * 0.18, -1.52, 0.13, 0.13, 0.04, 0, 0, 0, 0.18);
        }
        p(box(0.24, 3.45, 3.15), '#55d2c7', -2.26, 1.68, 0, 1, 1, 1, 0, 0, 0, 0.24);
        p(box(0.24, 3.45, 3.15), '#ff92b4', 2.26, 1.68, 0, 1, 1, 1, 0, 0, 0, 0.24);
        p(box(4.66,.14,.19),'#ff83a2',0,-.09,1.55,1,1,1);
        p(box(4.59,.052,.16),'#fff2be',0,.002,1.59,1,1,1);
        p(box(4.31,.094,.106),'#f49ab1',0,.055,-1.47,1,1,1);
        for(const side of [-1,1]) {
          // Diegetic side-wall horizontal perspective guide trims + 5 evenly-spaced Z-depth ticks!
          const innerX = side * 2.13;
          p(box(0.03, 0.045, 2.98), '#fff5d2', innerX, 0.72, 0, 1, 1, 1, 0, 0, 0, 0.25);
          p(box(0.03, 0.045, 2.98), '#fff5d2', innerX, 2.02, 0, 1, 1, 1, 0, 0, 0, 0.25);
          for (let k = -2; k <= 2; k++) {
            const kz = k * 0.56;
            // Rail brackets & subtle vertical ribs matching the front/middle/back plushie rows
            p(box(0.18, 0.09, 0.08), '#ffd052', side * 2.03, 2.92, kz, 1, 1, 1, 0, 0, 0, 0.45);
            p(box(0.028, 2.86, 0.04), side < 0 ? '#7ae4d9' : '#ffaec8', innerX, 1.46, kz, 1, 1, 1, 0, 0, 0, 0.16);
          }
        }
        // A stitched edge on the soft prize bed.
        for(let i=-10;i<=10;i++)
          p(box(.115,.018,.03),'#faad8a',i*.19,.017,1.44,1,1,1);
        for (const s of [-1, 1]) {
          p(box(0.11, 0.11, 2.96), '#dce5f0', s * 1.98, 2.92, 0, 1, 1, 1, 0, 0, 0, 0.5);
        }
      });
      scene.add(cabinet);

      // Gantry beam with chunky coral-and-gold side rail carriages so front/back Z position is crystal clear!
      gantryBeam = sculpt('clawGantryBeam', (o, p) => {
        p(box(4.0, 0.11, 0.14), '#d7e1ec', 0, 0, 0, 1, 1, 1, 0, 0, 0, 0.5);
        for (const s of [-1, 1]) {
          p(box(0.24, 0.22, 0.30), '#ff6040', s * 1.98, 0, 0, 1, 1, 1, 0, 0, 0, 0.42);
          p(box(0.26, 0.07, 0.33), '#ffd552', s * 1.98, 0.08, 0, 1, 1, 1, 0, 0, 0, 0.48);
        }
      });
      gantryBeam.position.y = 2.92;
      scene.add(gantryBeam);

      trolley = sculpt('clawTrolley', (o, p) => {
        p(box(0.42, 0.20, 0.36), '#ffbe2e', 0, 0, 0, 1, 1, 1, 0, 0, 0, 0.45);
        p(new T.CylinderGeometry(0.10, 0.10, 0.22, 12), '#e34e26', 0, -0.14, 0, 1, 1, 1, 0, 0, 0, 0.4);
      });
      trolley.position.y = 2.88;
      scene.add(trolley);

      cable = sculpt('clawCable', (o, p) => {
        p(new T.CylinderGeometry(0.025, 0.025, 1.0, 8), '#c7d2df', 0, 0, 0, 1, 1, 1, 0, 0, 0, 0.5);
      });
      scene.add(cable);

      clawHead = new T.Group();
      const clawHub = sculpt('clawHub', (o, p) => {
        p(new T.CylinderGeometry(0.14, 0.18, 0.22, 14), '#ffd042', 0, 0.15, 0, 1, 1, 1, 0, 0, 0, 0.55);
        o('#ff5c38', 0, 0.05, 0, 0.16, 0.08, 0.16, 0, 0, 0, 0.45);
      });
      clawHead.add(clawHub);

      // Wide C-shaped 3-prong cradle arms so large plushies (bear/bunny/cat) are hugged cleanly outside their torso!
      prongs = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + PI / 6;
        const pivot = new T.Group();
        pivot.rotation.y = a;
        const arm = new T.Group();
        const mesh = sculpt('clawProngWide', (o, p) => {
          p(new T.CylinderGeometry(0.036, 0.034, 0.38, 8), '#dce5f0', 0.15, -0.18, 0, 1, 1, 1, 0, 0, 0.60, 0.55);
          o('#ffcf4a', 0.26, -0.34, 0, 0.045, 0.045, 0.045, 0, 0, 0, 0.52);
          p(new T.CylinderGeometry(0.032, 0.024, 0.43, 8), '#dce5f0', 0.195, -0.54, 0, 1, 1, 1, 0, 0, -0.32, 0.55);
          o('#ff6240', 0.125, -0.75, 0, 0.048, 0.048, 0.048, 0, 0, 0, 0.42);
        });
        arm.add(mesh);
        pivot.add(arm);
        clawHead.add(pivot);
        prongs.push(arm);
      }
      scene.add(clawHead);

      clawShadow = Toy.shadow();
      clawShadow.rotation.x = -PI / 2;
      toys = new Toy.Batches(scene);
      toys.rigs.add(plushGroup, clawShadow);
      return true;
    }

    // The toy and its floor shadow must have independent transforms.
    function buildPlushMesh(kind) {
      const g = new T.Group();
      if (kind === 'whiteGoose' || kind === 'grayGoose' || kind === 'crownGoose') {
        const rig = Toy.bird(kind === 'grayGoose');
        rig.tiara.visible = kind === 'crownGoose';
        rig.root.scale.setScalar(0.62);
        g.add(rig.root);
      } else if (kind === 'pinkBear') {
        const bear = sculpt('plushPinkBear', (o) => {
          o('#ffa3bc', 0, 0.26, 0, 0.27, 0.26, 0.23, 0, 0, 0, 0.1);
          o('#ffd8e3', 0, 0.25, 0.18, 0.15, 0.15, 0.08, 0, 0, 0, 0.08);
          o('#ff9bb6', 0, 0.58, 0, 0.26, 0.24, 0.24, 0, 0, 0, 0.1);
          for (const s of [-1, 1]) {
            o('#ff92b0', s * 0.20, 0.77, -0.02, 0.095, 0.095, 0.07, 0, 0, 0, 0.1);
            o('#ffc8d8', s * 0.20, 0.77, 0.03, 0.055, 0.055, 0.03, 0, 0, 0, 0.08);
            o('#2f191d', s * 0.095, 0.60, 0.21, 0.034, 0.038, 0.02, 0, 0, 0, 0.25);
            o('#ff94b0', s * 0.26, 0.30, 0.06, 0.09, 0.12, 0.09, 0.2, 0, s * 0.3, 0.1);
            o('#ff94b0', s * 0.14, 0.09, 0.14, 0.10, 0.09, 0.12, 0, 0, 0, 0.1);
          }
          o('#fff2e6', 0, 0.53, 0.22, 0.095, 0.072, 0.06, 0, 0, 0, 0.08);
          o('#5c2e24', 0, 0.55, 0.27, 0.038, 0.026, 0.02, 0, 0, 0, 0.22);
          o('#26c8c0', 0, 0.40, 0.18, 0.12, 0.055, 0.04, 0, 0, 0, 0.24);
        });
        g.add(bear);
      } else if (kind === 'creamBunny') {
        const bunny = sculpt('plushCreamBunny', (o) => {
          o('#fff9ea', 0, 0.24, 0, 0.25, 0.25, 0.22, 0, 0, 0, 0.08);
          o('#fffdf4', 0, 0.55, 0, 0.24, 0.23, 0.23, 0, 0, 0, 0.08);
          for (const s of [-1, 1]) {
            o('#fff9ea', s * 0.12, 0.88, -0.02, 0.072, 0.20, 0.055, 0, 0, -s * 0.18, 0.08);
            o('#ffb7c8', s * 0.12, 0.87, 0.02, 0.04, 0.14, 0.025, 0, 0, -s * 0.18, 0.08);
            o('#32191e', s * 0.095, 0.57, 0.20, 0.034, 0.042, 0.02, 0, 0, 0, 0.25);
            o('#ff9bb0', s * 0.16, 0.51, 0.18, 0.048, 0.032, 0.02, 0, s * 0.4, 0, 0.06);
            o('#fff9ea', s * 0.14, 0.09, 0.13, 0.095, 0.085, 0.11, 0, 0, 0, 0.08);
          }
          o('#ff7c98', 0, 0.52, 0.23, 0.032, 0.024, 0.02, 0, 0, 0, 0.18);
          o('#ff6240', 0, 0.39, 0.18, 0.11, 0.05, 0.04, 0, 0, 0, 0.24);
        });
        g.add(bunny);
      } else {
        // luckyCat (招财橘猫!)
        const cat = sculpt('plushLuckyCat', (o, p) => {
          o('#ffbe5c', 0, 0.26, 0, 0.27, 0.26, 0.24, 0, 0, 0, 0.14);
          o('#fff7e2', 0, 0.24, 0.17, 0.16, 0.16, 0.09, 0, 0, 0, 0.1);
          o('#ffb852', 0, 0.57, 0, 0.27, 0.23, 0.24, 0, 0, 0, 0.14);
          for (const s of [-1, 1]) {
            p(new T.CylinderGeometry(0.008, 0.09, 0.18, 4), '#ff9d3b', s * 0.16, 0.78, 0, 1, 1, 1, 0, 0, -s * 0.24, 0.14);
            o('#30191d', s * 0.10, 0.59, 0.21, 0.036, 0.038, 0.02, 0, 0, 0, 0.25);
            o('#ff8c7c', s * 0.17, 0.53, 0.19, 0.048, 0.03, 0.02, 0, s * 0.4, 0, 0.06);
          }
          // Red collar & shiny golden lucky bell!
          o('#ef3822', 0, 0.40, 0.16, 0.21, 0.055, 0.12, 0, 0, 0, 0.25);
          o('#ffda3f', 0, 0.36, 0.25, 0.072, 0.072, 0.06, 0, 0, 0, 0.55);
        });
        g.add(cat);
      }
      const shade = Toy.shadow();
      shade.rotation.x = -PI / 2;
      return { body:g, shade };
    }

    // Build pack buttons
    for (const n of ClawGame.PACKS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'clawBuy' + n;
      btn.innerHTML = '<span>投币 ' + n + ' 次</span><small>' + ClawGame.cost(n) + ' 元</small>';
      btn.onclick = () => buy(n);
      shopEl.appendChild(btn);
    }

    let active = false;
    let last = performance.now();
    let bursts = [];
    let toastTimer = 0;
    const keys = new Set();
    const padState = { x: 0, z: 0 };

    function toast(msg, secs = 2.0) {
      toastEl.textContent = msg;
      toastEl.hidden = false;
      toastTimer = secs;
    }

    let sceneDirty = true;
    function syncHud() {
      sceneDirty = true;
      el('clawCoins').textContent = app.wallet.balance;
      el('clawScore').textContent = machine.score;
      el('clawLeft').textContent = machine.plays;
      shopEl.hidden = machine.purchased;
      countEl.hidden = !machine.purchased;
      deckEl.hidden = !machine.purchased;
      dropBtn.disabled = machine.phase !== 'aiming' || machine.plays <= 0;
      const btn = el('clawAudio');
      const on = app.sounds.enabled;
      btn.querySelector('use').setAttribute('href', on ? '#sound-on' : '#sound-off');
      btn.setAttribute('aria-label', on ? '关闭音效' : '打开音效');
    }

    function save() {
      if (machine.purchased && !machine.done) app.wallet.save('claw', machine.snapshot());
    }

    function buy(plays) {
      if (machine.purchased && !machine.done) return;
      app.sounds.unlock(); app.sounds.play('click');
      const pack = machine.newPack(plays);
      if (!app.wallet.buy('claw', ClawGame.cost(plays), pack)) {
        showDialog('poor', plays);
        return;
      }
      machine.reset(pack);
      if (panel.open) panel.close();
      syncHud();
      toast('方向键/摇杆移动抓手，点「下爪」抓娃娃！', 2.6);
      keeper?.react('buy', { plays }, { force: true });
      canvas.focus({ preventScroll: true });
    }

    function showDialog(kind, plays = machine.lastPack) {
      keys.clear(); resetJoystick();
      const over = kind === 'over', poor = kind === 'poor', help = kind === 'help';
      panel.classList.toggle('award', over && machine.caught > 0);
      el('clawHeading').textContent = poor ? '余额不足' : help ? '抓娃娃玩法' : '本局结算';
      if (poor) {
        el('clawDesc').textContent = '你还有 ' + app.wallet.balance + ' 元，投币 ' + plays + ' 次需要 ' + ClawGame.cost(plays) + ' 元。';
      } else if (help) {
        el('clawDesc').innerHTML =
          '<div class="instructions">' +
          '<p>单次 <em>5 元</em>，5 次套餐 <em>20 元</em>。拖动左下角 <em>360° 摇杆</em>（或键盘 <em>WASD / 方向键</em>）灵活移动抓手。</p>' +
          '<p>观察底板上的<em>抓手投影</em>和两侧导轨的位置，对准中心再按 <em>空格 / 下爪</em>，对得越正越稳不易滑落！</p>' +
          '<p>小白鹅/灰鹅/草莓熊 <em>8 元</em>，奶油兔 <em>10 元</em>，招财橘猫 <em>12 元</em>，稀有 <em>皇冠金鹅 25 元（概率刷新）</em>！</p></div>';
      } else {
        const net = machine.score - machine.spent;
        const list = machine.catches.length ? '抓到：' + machine.catches.join('、') : '这次差一点就抓到啦！';
        el('clawDesc').innerHTML =
          '<div class="result">赢得 <b>' + machine.score + '</b> 元</div>' +
          '<p>' + list + '</p>' +
          '<p>本局花费 ' + machine.spent + ' 元 · 收支 ' + (net >= 0 ? '+' : '') + net + ' 元 · 余额 <em>' + app.wallet.balance + '</em> 元</p>';
      }
      el('clawPrimary').textContent = over ? ClawGame.cost(machine.lastPack) + ' 元再投 ' + machine.lastPack + ' 次' : '知道了';
      el('clawPrimary').onclick = () => {
        app.sounds.play('click');
        if (over) { machine.reset(null); buy(machine.lastPack); return; }
        panel.close();
        if (poor) { machine.reset(null); syncHud(); }
        canvas.focus({ preventScroll: true });
      };
      el('clawSecondary').hidden = !over;
      el('clawSecondary').textContent = '返回集市';
      el('clawSecondary').onclick = () => {
        panel.close();
        machine.reset(null);
        app.returnToMarket('claw');
      };
      panel.showModal();
    }

    function doDrop() {
      if (!active || panel.open) return;
      app.sounds.unlock();
      if (machine.drop(() => app.sounds.play('claw'))) {
        save();
        syncHud();
      }
    }

    function onEvent(type, info) {
      if (type === 'grab') {
        if (info.held) {
          toast('抓住了 ' + info.held.name + '！', 1.6);
          keeper?.react('grab', { name: info.held.name }, { force: true });
        } else {
          toast('抓空了，多留意爪子落影和导轨前后位置！', 1.6);
          keeper?.react('miss', null, { force: true });
        }
      } else if (type === 'slip') {
        toast('哎呀，' + info.plush.name + ' 滑掉啦！', 1.8);
        keeper?.react('slip', { name: info.plush.name }, { force: true });
      } else if (type === 'catch') {
        app.wallet.award('claw', info.plush.value, machine.snapshot());
        toast('🎉 抓到 ' + info.plush.name + ' +' + info.plush.value + '元！', 2.4);
        const isRoyal = info.plush.kind === 'crownGoose';
        keeper?.react(isRoyal ? 'royal' : 'catch', { name: info.plush.name, value: info.plush.value }, { force: true });
        bursts.push({
          text: info.plush.name + ' +' + info.plush.value + '元',
          age: 0
        });
        syncHud();
      } else if (type === 'next') {
        save();
        syncHud();
      } else if (type === 'done') {
        app.sounds.play('done');
        app.wallet.save('claw', null);
        syncHud();
        keeper?.react('done', null);
        showDialog('over');
      }
    }

    // 360° Tactile Analog Arcade Joystick (mouse/touch drag + keyboard visual mirror!)
    const joyEl = el('clawJoy');
    const joyStick = el('clawJoyStick');
    const joyKnob = el('clawJoyKnob');
    let joyPointerId = null;

    function renderJoystick(nx, nz) {
      if (!joyKnob || !joyStick) return;
      const maxR = (joyEl?.clientWidth || 144) * 0.285;
      const px = nx * maxR, py = nz * maxR;
      joyKnob.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0)`;
      const dist = Math.hypot(px, py);
      if (dist > 1) {
        const deg = Math.atan2(py, px) * (180 / PI) - 90;
        joyStick.style.height = dist.toFixed(1) + 'px';
        joyStick.style.transform = `translateX(-50%) rotate(${deg.toFixed(1)}deg)`;
      } else {
        joyStick.style.height = '0px';
      }
    }

    function resetJoystick() {
      joyPointerId = null;
      padState.x = 0;
      padState.z = 0;
      joyEl?.classList.remove('active');
      renderJoystick(0, 0);
    }

    function updateJoystickFromPoint(clientX, clientY) {
      if (!joyEl) return;
      const rect = joyEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.30;
      let dx = clientX - cx, dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      const dead = 5;
      if (dist < dead) {
        padState.x = 0; padState.z = 0;
        renderJoystick(0, 0);
      } else {
        const mag = (Math.min(dist, maxR) - dead) / (maxR - dead);
        const ux = dx / (dist || 1), uy = dy / (dist || 1);
        padState.x = ux * mag;
        padState.z = uy * mag;
        renderJoystick(padState.x, padState.z);
      }
    }

    if (joyEl) {
      joyEl.addEventListener('pointerdown', e => {
        if (!active || panel.open) return;
        e.preventDefault();
        app.sounds.unlock();
        joyPointerId = e.pointerId;
        joyEl.classList.add('active');
        joyEl.setPointerCapture?.(e.pointerId);
        updateJoystickFromPoint(e.clientX, e.clientY);
      });
      joyEl.addEventListener('pointermove', e => {
        if (e.pointerId !== joyPointerId) return;
        updateJoystickFromPoint(e.clientX, e.clientY);
      });
      const releaseJoy = e => {
        if (e.pointerId !== joyPointerId) return;
        if (joyEl.hasPointerCapture?.(e.pointerId)) {
          try { joyEl.releasePointerCapture(e.pointerId); } catch {}
        }
        resetJoystick();
      };
      joyEl.addEventListener('pointerup', releaseJoy);
      joyEl.addEventListener('pointercancel', releaseJoy);
      joyEl.addEventListener('lostpointercapture', releaseJoy);
    }
    dropBtn.onclick = doDrop;

    window.addEventListener('keydown', e => {
      if (!active || panel.open || e.ctrlKey || e.metaKey || e.altKey) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault(); keys.add(e.code); return;
      }
      if ((e.code === 'Space' || e.code === 'Enter') && e.target.tagName !== 'BUTTON') {
        e.preventDefault(); doDrop();
      }
    });
    window.addEventListener('keyup', e => { keys.delete(e.code); });

    el('clawToMarket').onclick = () => app.returnToMarket('claw');
    el('clawAudio').onclick = () => { app.toggleSound(); syncHud(); };
    el('clawHelp').onclick = () => { app.sounds.unlock(); app.sounds.play('click'); showDialog('help'); };
    panel.addEventListener('cancel', e => {
      e.preventDefault(); panel.close();
      if (machine.done) { machine.reset(null); syncHud(); }
    });

    let fxW = 1, fxH = 1, fxDirty = false, rafId = 0;

    let resolution;
    function updateCameraPose(dt = 0) {
      const targetParallax = machine.claw.x * 0.24;
      camParallaxX = dt > 0
        ? camParallaxX + (targetParallax - camParallaxX) * Math.min(1, dt * 6.5)
        : targetParallax;
      const lookX = camParallaxX * 0.28;
      const camZ = camDist * COS;
      camera.position.set(camParallaxX, camLookY + camDist * SIN, camZ);
      const yaw = Math.atan2(camParallaxX - lookX, camZ);
      camera.rotation.set(-TILT, yaw, 0, 'YXZ');
    }

    function resize() {
      if (!gl) return;
      fxW = rootEl.clientWidth || window.innerWidth;
      fxH = rootEl.clientHeight || window.innerHeight;
      const aspect = fxW / Math.max(1, fxH);
      resolution ??= new Toy.Resolution(gl);
      if (!resolution.resize(fxW,fxH)) return;

      const portrait = aspect < 0.92;
      // Fit both the face of the marquee and the front feet inside the controls.
      const slope = (y,z) => ((y-camLookY)*COS-z*SIN)/(camDist-(y-camLookY)*SIN-z*COS);
      const upper = slope(4.04, 1.81), lower = slope(-1.68, 1.46);
      const tall = portrait && aspect < .7;
      const topEdge = portrait ? .265 : .075;
      const bottomEdge = tall ? .755 : portrait ? .79 : .825;
      const span = Math.max((upper-lower)/(bottomEdge-topEdge), .565/aspect);
      const mid = (upper + lower) / 2;
      const near = .5, right = near * span * aspect / 2;
      const top = mid + span*(topEdge+bottomEdge)/2;
      camera.projectionMatrix.makePerspective(-right,right,near*top,near*(top-span),near,60);
      rootEl.style.setProperty('--wall-h', ((top-slope(-1.68,-8))*fxH/span/.867)+'px');
      const marquee = (top-slope(3.73,1.86))/span;
      rootEl.style.setProperty('--cap-y', (marquee*fxH)+'px');
      rootEl.style.setProperty('--cap-width', (.226*fxH/span)+'px');
      rootEl.style.setProperty('--feet-y', ((top-lower)*fxH/span)+'px');
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      updateCameraPose(0);

      const fxDpr = Toy.fxRatio(fxW,fxH);
      fxCanvas.width = fxW * fxDpr; fxCanvas.height = fxH * fxDpr;
      fx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
      fxDirty = true;
    }

    function sync3D(dt = 0) {
      const c = machine.claw;
      updateCameraPose(dt);
      controls.stick.rotation.set(c.swayZ * 3, 0, c.swayX * 3);
      controls.button.position.y = machine.phase === 'dropping' ? .047 : .095;
      gantryBeam.position.z = c.z;
      trolley.position.set(c.x, 2.88, c.z);

      const cableLen = Math.max(0.12, 2.82 - c.y);
      cable.position.set(c.x, c.y + cableLen / 2, c.z);
      cable.scale.set(1, cableLen, 1);

      clawHead.position.set(c.x, c.y, c.z);
      clawHead.rotation.set(c.swayZ, 0, c.swayX);
      for (const arm of prongs) {
        arm.rotation.z = 0.06 + c.jaw * 0.52;
      }

      // Project only onto the prize bed, never onto an airborne plane.
      const dropMin = ClawGame.DROP_Y || 0.80;
      const heightRatio = clamp((c.y - dropMin) / (ClawGame.CEIL_Y - dropMin), 0, 1);
      const overChute = c.x < -0.94 && c.z > 0.45;
      const floorSize = (0.34 + heightRatio * 0.18) * (1 + c.jaw * 0.14);
      clawShadow.position.set(c.x, 0.024, c.z);
      clawShadow.scale.set(floorSize, floorSize * 0.92, 1);

      clawShadow.visible = !overChute;
      clawShadow.material.uniforms.strength.value = 0.46 - heightRatio * 0.16;

      const delivered = machine.plushies.find(p => p.state === 'tray' || p.state === 'chute');
      const open = delivered ? clamp((.05-delivered.y)/1.16,0,1) : 0;
      const ease = dt ? 1-Math.exp(-dt*16) : 1;
      for (const [i,door] of controls.doors.entries()) {
        const angle = (i===0 ? -1 : 1)*open*1.32;
        door.rotation.y += (angle-door.rotation.y)*ease;
      }

      // Sync plushie meshes
      liveIds.clear();
      for (const p of machine.plushies) {
        liveIds.add(p.id);
        let m = plushMeshes.get(p.id);
        if (!m) {
          m = buildPlushMesh(p.kind);
          plushGroup.add(m.body, m.shade);
          plushMeshes.set(p.id, m);
        }
        m.body.position.set(p.x, p.y, p.z);
        m.body.rotation.set(p.tiltX, p.yaw, p.tiltZ);
        const height = Math.max(0, p.y);
        m.shade.visible = p.state !== 'chute' && p.state !== 'tray' && !(p.x < -.94 && p.z > .45);
        m.shade.position.set(p.x, .022, p.z);
        m.shade.scale.set(.40 + height*.08, .31 + height*.07, 1);
        m.shade.material.uniforms.strength.value = .38 / (1 + 3 * height);
      }
      for (const [id, m] of plushMeshes) {
        if (!liveIds.has(id)) {
          plushGroup.remove(m.body, m.shade);
          plushMeshes.delete(id);
        }
      }
      toys.sync();
    }

    function drawFx(dt) {
      if (!bursts.length && !fxDirty) return;
      const w = fxW, h = fxH;
      fx.clearRect(0, 0, w, h);
      if (!bursts.length) { fxDirty = false; return; }
      fxDirty = true;
      const colors = ['#ffb00a', '#1fd8d3', '#ff4935', '#ff68a4', '#87d745'];
      for (const b of bursts) {
        b.age += dt;
        const k = clamp(b.age / 1.35, 0, 1);
        const cx = w * 0.5, cy = h * 0.42;
        for (let i = 0; i < 24; i++) {
          const a = i * 2.399;
          const dist = (35 + k * 210) * (0.7 + 0.35 * Math.cos(i * 4));
          const px = cx + Math.cos(a) * dist;
          const py = cy + Math.sin(a) * dist + 140 * k * k;
          fx.save();
          fx.globalAlpha = 1 - k;
          fx.translate(px, py); fx.rotate(i + k * 8);
          fx.fillStyle = colors[i % colors.length];
          fx.fillRect(-5, -8, 10, 16);
          fx.restore();
        }
        fx.save();
        fx.globalAlpha = clamp((1 - k) * 3, 0, 1);
        fx.translate(cx, cy - k * 55);
        fx.font = '900 ' + Math.round(clamp(w * 0.045, 22, 38)) + 'px "Microsoft YaHei",sans-serif';
        fx.textAlign = 'center'; fx.textBaseline = 'middle';
        fx.lineWidth = 7; fx.lineJoin = 'round'; fx.strokeStyle = '#99330a';
        fx.fillStyle = '#fff574';
        fx.strokeText(b.text, 0, 0); fx.fillText(b.text, 0, 0);
        fx.restore();
      }
      bursts = bursts.filter(b => b.age < 1.35);
    }

    function startLoop() {
      sceneDirty = true;
      if (!rafId) { last = performance.now(); rafId = requestAnimationFrame(frame); }
    }
    function stopLoop() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }

    function frame(now) {
      rafId = 0;
      if (!active) return;
      const dt = Math.min(0.08, Math.max(0, (now - last) / 1000));
      last = now;
      if (!panel.open && !document.hidden && gl) {
        if (toastTimer > 0) {
          toastTimer -= dt;
          if (toastTimer <= 0) toastEl.hidden = true;
        }
        const ix = padState.x || (Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')));
        const iz = padState.z || (Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp')));
        if (joyPointerId === null) {
          const len = Math.hypot(ix, iz);
          renderJoystick(len > 1 ? ix / len : ix, len > 1 ? iz / len : iz);
        }
        const prevX = machine.claw.x, prevY = machine.claw.y, prevZ = machine.claw.z, prevPhase = machine.phase;
        machine.step(dt, { x: ix, z: iz }, onEvent);
        const c = machine.claw;
        const doorsMoving = controls.doors.some(d => Math.abs(d.rotation.y) > 0.004);
        const moving = sceneDirty || ix !== 0 || iz !== 0 || prevPhase !== machine.phase ||
          (machine.phase !== 'idle' && machine.phase !== 'aiming') ||
          Math.abs(c.x - prevX) > 1e-4 || Math.abs(c.y - prevY) > 1e-4 || Math.abs(c.z - prevZ) > 1e-4 ||
          Math.abs(c.swayX) > 5e-4 || Math.abs(c.swayZ) > 5e-4 ||
          Math.abs(camParallaxX - clamp(c.x * 0.22, -0.36, 0.36)) > 5e-4 || doorsMoving;
        if (moving) {
          sync3D(dt);
          resolution.sample();
          gl.render(scene, camera);
          sceneDirty = false;
        }
        drawFx(dt);
      }
      if (active) rafId = requestAnimationFrame(frame);
    }

    window.addEventListener('resize', () => { if (active) { sceneDirty = true; resize(); } });

    app.registerStall('claw', {
      open() {
        rootEl.hidden = false;
        active = true;
        ensureGL();
        if (panel.open) panel.close();
        resize();
        syncHud();
        sync3D();
        gl.render(scene, camera);
        startLoop();
        keeper?.react('enter', null, { force: true, skipVoice: !app.sounds.enabled });
        canvas.focus({ preventScroll: true });
      },
      close() {
        keeper?.hush();
        if (machine.plays > 0 || machine.busy) save();
        keys.clear(); resetJoystick();
        if (panel.open) panel.close();
        active = false;
        stopLoop();
        rootEl.hidden = true;
      },
      leaveWarning() {
        if (machine.plays <= 0 && !machine.busy) return null;
        const left = machine.plays + (machine.busy ? 1 : 0);
        return {
          bossName: '甜酷电玩小姐姐',
          portraitClass: 'leave-boss-claw',
          message: '等一下呀！机台里还有 ' + left + ' 次抓娃娃机会没用完呢！现在离开剩余次数直接清零不保留啦，确定要走吗？'
        };
      },
      warnBoss() {
        keeper?.react('leave', null, { force: true });
      },
      resetSession() {
        keys.clear(); resetJoystick();
        app.wallet.save('claw', null);
        machine.reset(null);
        syncHud();
      },
      syncAudio() { syncHud(); if (!app.sounds.enabled) keeper?.hush(); },
      badge() { return null; }
    });
  }

  window.initClawStall = initClawStall;
})();
