// 3D Turtle Racing betting stall ("乌龟赛跑") renderer, sculpted 3D turtles & controller.
(() => {
  'use strict';
  const T = THREE;
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const mix = (a, b, t) => a + (b - a) * t;
  const el = id => document.getElementById(id);

  // Reusable articulated 3D sculpted racing turtle (used both in the 3D race arena AND on the market street!)
  function makeTurtle(spec) {
    const root = new T.Group();
    const shellRig = new T.Group();
    const headRig = new T.Group();
    const { sculpt } = Toy;

    const shellMesh = sculpt('turtleShell_' + spec.id, (o, p) => {
      // Cream plastron underside
      o('#fff3cf', 0, 0.14, 0, 0.42, 0.11, 0.34, 0, 0, 0, 0.08);
      // Rim skirt around shell edge
      p(new T.TorusGeometry(0.37, 0.068, 10, 22), spec.rim, 0, 0.19, 0, 1.15, 0.94, 0.85, PI / 2, 0, 0, 0.28);
      // Glossy domed shell body
      o(spec.shell, 0, 0.29, 0, 0.43, 0.26, 0.34, 0, 0, 0, spec.crown ? 0.56 : 0.36,
        v => 0.88 + 0.16 * Math.max(-0.4, v.y));
      // Raised hexagonal scute plates across top of shell
      o(spec.shellDark, 0, 0.49, 0, 0.18, 0.085, 0.15, 0, 0, 0, 0.32);
      o(spec.shellDark, -0.22, 0.40, 0, 0.13, 0.08, 0.13, 0, 0, 0.45, 0.3);
      o(spec.shellDark, 0.22, 0.40, 0, 0.13, 0.08, 0.13, 0, 0, -0.45, 0.3);
      o(spec.shellDark, 0, 0.39, 0.19, 0.14, 0.075, 0.10, 0.45, 0, 0, 0.3);
      o(spec.shellDark, 0, 0.39, -0.19, 0.14, 0.075, 0.10, -0.45, 0, 0, 0.3);
      // Cute wiggling little tail at back (-X)
      o(spec.skin, -0.45, 0.16, 0, 0.11, 0.055, 0.06, 0, 0, -0.22, 0.1);
    });
    shellRig.add(shellMesh);

    const headMesh = sculpt('turtleHead_' + spec.id, (o, p) => {
      // Neck + plump smiling head facing +X (race direction!)
      p(new T.CylinderGeometry(0.085, 0.105, 0.22, 10), spec.skin, 0.05, 0.03, 0, 1, 1, 1, 0, 0, -0.85, 0.12);
      o(spec.skin, 0.22, 0.14, 0, 0.175, 0.155, 0.155, 0, 0, 0, 0.14);
      // Rosy cheeks & happy smiling mouth
      for (const s of [-1, 1]) {
        o('#ff9684', 0.27, 0.10, s * 0.125, 0.045, 0.03, 0.02, 0, s * 0.4, 0, 0.06);
      }
      o('#b8442a', 0.36, 0.08, 0, 0.045, 0.024, 0.065, 0, 0, 0, 0.1);
      // Signature colorful racing headband + twin fluttering tails!
      p(new T.TorusGeometry(0.148, 0.034, 8, 20), spec.band, 0.20, 0.21, 0, 1.05, 1.0, 1.02, PI / 2, 0.15, 0, 0.22);
      o(spec.band, 0.02, 0.24, 0.05, 0.09, 0.03, 0.035, 0, 0.3, 0.25, 0.2);
      o(spec.band, 0.01, 0.21, -0.05, 0.09, 0.03, 0.035, 0, -0.3, -0.2, 0.2);
      // Golden racing crown for #4 Crown Gold Turtle!
      if (spec.crown) {
        p(new T.CylinderGeometry(0.09, 0.068, 0.075, 14), '#ffbe14', 0.22, 0.33, 0, 1, 1, 1, 0, 0, -0.1, 0.52);
        o('#ff3b22', 0.29, 0.33, 0, 0.026, 0.028, 0.028, 0, 0, 0, 0.65);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU;
          o('#ffe358', 0.22 + Math.cos(a) * 0.075, 0.38, Math.sin(a) * 0.075, 0.022, 0.028, 0.022, 0, 0, 0, 0.55);
        }
      }
    });

    const lids = sculpt('turtleEyes', (o) => {
      for (const s of [-1, 1]) {
        o('#2b171b', 0.31, 0.175, s * 0.105, 0.035, 0.044, 0.028, 0, s * 0.35, 0, 0.26);
        o('#ffffff', 0.33, 0.192, s * 0.115, 0.013, 0.015, 0.012, 0, 0, 0, 0.35);
      }
    });
    headRig.add(headMesh, lids);
    headRig.position.set(0.32, 0.18, 0);
    shellRig.add(headRig);

    const legs = [];
    const legSpecs = [
      [0.24, 0.12, 0.26, 1], [0.24, 0.12, -0.26, -1],
      [-0.24, 0.12, 0.25, -1], [-0.24, 0.12, -0.25, 1]
    ];
    for (const [lx, ly, lz, phaseSign] of legSpecs) {
      const leg = new T.Group();
      const mesh = sculpt('turtleLeg_' + spec.id, (o) => {
        o(spec.skin, 0, -0.05, 0, 0.11, 0.085, 0.095, 0, 0, 0, 0.12);
        o('#ffe699', 0.05, -0.10, 0, 0.075, 0.035, 0.07, 0, 0, 0, 0.15);
      });
      leg.add(mesh);
      leg.position.set(lx, ly, lz);
      shellRig.add(leg);
      legs.push({ leg, phaseSign, bx: lx, bz: lz });
    }

    root.add(shellRig);
    const ground = Toy.shadow();
    ground.rotation.x = -PI / 2;
    return { root, shellRig, headRig, lids, legs, ground };
  }

  window.TurtleToy = { makeTurtle };

  function initTurtleStall(app) {
    const rootEl = el('turtle');
    const canvas = el('turtleCanvas');
    const fxCanvas = el('turtleFx');
    const fx = fxCanvas.getContext('2d');
    const pickerEl = el('turtlePicker');
    const betBarEl = el('turtleBets');
    const betPanelEl = el('turtleBetPanel');
    const startBtn = el('turtleStart');
    const cheerBarEl = el('turtleCheerBar');
    const cheerBtn = el('turtleCheer');
    const panel = el('turtlePanel');

    const race = new TurtleGame.TurtleRace();
    const saved = app.wallet.stalls.turtle;

    // Lazy-init 3D Racing Arena WebGL context on first open (saves startup VRAM & shader compile!)
    let gl = null;
    const scene = new T.Scene();
    const TILT = 0.56, SIN = Math.sin(TILT), COS = Math.cos(TILT);
    const camera = new T.OrthographicCamera(-6, 6, 3.8, -3.8, 0.2, 100);
    camera.position.set(0, 0.35 + 28 * SIN, 0.35 + 28 * COS);
    camera.rotation.x = -TILT;

    const box = MarketToy.boxGeo;
    const { sculpt } = Toy;
    const START_X = -4.15, FINISH_X = 3.85;
    const LANE_Z = [-1.56, -0.52, 0.52, 1.56];
    let turtleRigs = null;

    function ensureGL() {
      if (gl) return true;
      gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
      gl.setClearColor(0x000000, 0);

      // 1. Custom GLSL 4-lane lush fairground race track with chalk dividers & checkered finish tape!
      const trackMat = new T.ShaderMaterial({
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorld;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.);
            vWorld = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          varying vec3 vWorld;
          float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
          void main() {
            float gx = vWorld.x, gz = vWorld.z;
            float g1 = h21(floor(vWorld.xz * 18.0));
            float laneIdx = floor((gz + 2.08) / 1.04);
            float alt = mod(laneIdx, 2.0);
            vec3 col = mix(vec3(0.47, 0.78, 0.27), vec3(0.55, 0.84, 0.32), alt);
            col += (g1 - 0.5) * 0.045;
            float localZ = fract((gz + 2.08) / 1.04);
            float laneLine = 1.0 - smoothstep(0.015, 0.036, min(localZ, 1.0 - localZ));
            if (abs(gz) < 2.15 && gx > -4.55 && gx < 4.35) {
              col = mix(col, vec3(0.98, 0.96, 0.84), laneLine * 0.78);
            }
            float startLine = 1.0 - smoothstep(0.04, 0.08, abs(gx - (-4.15)));
            if (abs(gz) < 2.08) col = mix(col, vec3(1.0, 0.97, 0.84), startLine * 0.92);
            float midLine = (1.0 - smoothstep(0.025, 0.055, abs(gx - (-0.15)))) * step(0.0, sin(gz * 16.0));
            if (abs(gz) < 2.08) col = mix(col, vec3(1.0, 0.96, 0.80), midLine * 0.55);
            if (abs(gx - 3.85) < 0.24 && abs(gz) < 2.08) {
              vec2 ck = floor(vec2((gx - 3.61) / 0.16, (gz + 2.08) / 0.16));
              float isWhite = mod(ck.x + ck.y, 2.0);
              col = mix(vec3(0.18, 0.16, 0.20), vec3(1.0, 0.98, 0.92), isWhite);
            }
            if (abs(gz) > 2.25) {
              col = mix(vec3(0.84, 0.76, 0.62), vec3(0.77, 0.69, 0.55), h21(floor(vWorld.xz * 7.0)));
            }
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
      const trackMesh = new T.Mesh(new T.PlaneGeometry(16, 10), trackMat);
      trackMesh.rotation.x = -PI / 2;
      scene.add(trackMesh);

      // 2. Wooden fence baked into ONE merged mesh (saves 49 draw calls!)
      const arenaFence = sculpt('turtleArenaFenceMerged', (o, p) => {
        const postGeo = new T.CylinderGeometry(0.072, 0.082, 0.58, 10);
        const capGeo = new T.CylinderGeometry(0.092, 0.084, 0.065, 10);
        const railGeo = new T.CylinderGeometry(0.04, 0.04, 1, 8);
        const up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), eul = new T.Euler();
        for (const fz of [-2.32, 2.32]) {
          let prev = null;
          for (let i = 0; i <= 8; i++) {
            const fx = -4.8 + i * 1.22;
            p(postGeo, '#a95620', fx, 0.29, fz, 1, 1, 1, 0, 0, 0, 0.24);
            p(capGeo, '#ffba49', fx, 0.58, fz, 1, 1, 1, 0, 0, 0, 0.36);
            const cur = new T.Vector3(fx, 0, fz);
            if (prev) {
              for (const h of [0.20, 0.44]) {
                const a = prev.clone(); a.y += h;
                const b = cur.clone(); b.y += h;
                const d = b.clone().sub(a);
                const len = d.length();
                const mid = new T.Vector3().lerpVectors(a, b, 0.5);
                q.setFromUnitVectors(up, d.normalize());
                eul.setFromQuaternion(q);
                p(railGeo, '#c5742b', mid.x, mid.y, mid.z, 1, len, 1, eul.x, eul.y, eul.z, 0.18);
              }
            }
            prev = cur;
          }
        }
      });
      scene.add(arenaFence);

      // 3. Festive Checkered Finish-Line Flagposts straddling the finish tape at x = 3.85!
      const finishArch = sculpt('turtleFinishArch', (o, p) => {
        for (const s of [-1, 1]) {
          const z = s * 2.34;
          p(new T.CylinderGeometry(0.08, 0.10, 1.85, 10), '#e3421e', 0, 0.92, z, 1, 1, 1, 0, 0, 0, 0.28);
          p(new T.CylinderGeometry(0.13, 0.13, 0.10, 10), '#ffd042', 0, 0.12, z, 1, 1, 1, 0, 0, 0, 0.42);
          o('#ffd648', 0, 1.90, z, 0.13, 0.13, 0.13, 0, 0, 0, 0.48);
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
              p(box(0.24, 0.22, 0.05), (r + c) % 2 === 0 ? '#fffbe8' : '#2a242c',
                0.20 + c * 0.24, 1.66 - r * 0.22, z, 1, 1, 1, 0, 0, 0, 0.2);
            }
          }
        }
      });
      finishArch.position.set(FINISH_X, 0, 0);
      scene.add(finishArch);

      for (const [kind, px] of [['marigold', -4.2], ['hydrangea', -1.8], ['marigold', 0.8], ['hydrangea', 2.8]]) {
        const pot = MarketToy.flowerPot(kind);
        pot.position.set(px, 0, -2.95);
        pot.scale.setScalar(0.82);
        scene.add(pot);
      }

      turtleRigs = TurtleGame.TURTLES.map((spec, i) => {
        const rig = makeTurtle(spec);
        rig.root.scale.setScalar(1.08);
        rig.root.position.set(START_X, 0, LANE_Z[i]);
        rig.ground.scale.set(0.62, 0.44, 1);
        rig.ground.material.uniforms.strength.value = 0.42;
        scene.add(rig.root, rig.ground);
        return rig;
      });
      return true;
    }

    // Build Turtle Picker Cards & Bet Amount Chips
    const turtleCards = TurtleGame.TURTLES.map(t => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'turtle-card';
      btn.id = 'pickTurtle' + t.id;
      btn.style.setProperty('--tc', t.shell);
      btn.style.setProperty('--tb', t.band);
      btn.innerHTML =
        '<span class="t-num">' + t.num + '号</span>' +
        '<strong>' + t.name + '</strong>' +
        '<small>' + t.trait + ' · <b>' + t.odds + '倍</b></small>';
      btn.onclick = () => {
        if (!race.selectTurtle(t.id)) return;
        app.sounds.unlock(); app.sounds.play('click');
        syncHud();
      };
      pickerEl.appendChild(btn);
      return btn;
    });

    const betButtons = TurtleGame.BETS.map(amt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bet-chip';
      btn.id = 'turtleBet' + amt;
      btn.textContent = amt + ' 元';
      btn.onclick = () => {
        if (!race.selectBet(amt)) return;
        app.sounds.unlock(); app.sounds.play('click');
        syncHud();
      };
      betBarEl.appendChild(btn);
      return btn;
    });

    let active = false;
    let rafId = 0;
    let last = performance.now();
    let w = 1, h = 1;
    let fxParticles = [];
    let callouts = []; // { racerId, text, color, age, life }
    const tmpVec = new T.Vector3();

    function project(x, y, z) {
      tmpVec.set(x, y, z).project(camera);
      return { x: (tmpVec.x * 0.5 + 0.5) * w, y: (-tmpVec.y * 0.5 + 0.5) * h };
    }

    function syncHud() {
      el('turtleCoins').textContent = app.wallet.balance;
      el('turtleScore').textContent = race.sessionWin;
      const betting = race.phase === 'betting';
      betPanelEl.hidden = !betting;
      cheerBarEl.hidden = race.phase !== 'racing';

      const chosen = TurtleGame.TURTLES[race.selectedId];
      turtleCards.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === race.selectedId)));
      betButtons.forEach((btn, i) => {
        const amt = TurtleGame.BETS[i];
        btn.setAttribute('aria-pressed', String(amt === race.betAmount));
        btn.disabled = app.wallet.balance < amt;
      });
      const pot = TurtleGame.TurtleRace.payout(race.selectedId, race.betAmount);
      startBtn.innerHTML = '<span>押 ' + chosen.num + '号 ' + chosen.name + ' · ' + race.betAmount + ' 元开赛</span>' +
        '<small>猜中冠军可赢 ' + pot + ' 元（' + chosen.odds + '倍）</small>';
      startBtn.disabled = app.wallet.balance < race.betAmount;

      const btn = el('turtleAudio');
      const on = app.sounds.enabled;
      btn.querySelector('use').setAttribute('href', on ? '#sound-on' : '#sound-off');
      btn.setAttribute('aria-label', on ? '关闭音效' : '打开音效');
    }

    function spawnConfetti(x, y, count = 26) {
      const cols = ['#ffe45c', '#ff5432', '#22d8ce', '#ff7fb0', '#7ee04a'];
      for (let i = 0; i < count; i++) {
        const a = Math.random() * TAU;
        const sp = 80 + Math.random() * 210;
        fxParticles.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 110,
          size: 5 + Math.random() * 6, color: cols[i % cols.length],
          age: 0, life: 0.95 + Math.random() * 0.4
        });
      }
    }

    function startRace() {
      if (race.phase !== 'betting') return;
      app.sounds.unlock();
      const bet = race.createBet(race.selectedId, race.betAmount);
      if (!app.wallet.buy('turtle', bet.amount, bet)) {
        showDialog('poor');
        return;
      }
      app.sounds.play('win');
      race.startRace(bet);
      callouts = [{ racerId: bet.turtleId, text: '冲呀！', color: '#ff5c1c', age: 0, life: 1.2 }];
      syncHud();
    }

    function doCheer() {
      if (race.phase !== 'racing') return;
      app.sounds.unlock();
      app.sounds.play('click');
      race.cheer();
      const r = race.racers[race.bet.turtleId];
      const rx = mix(START_X, FINISH_X, r.progress);
      const pt = project(rx, 0.85, LANE_Z[r.id]);
      spawnConfetti(pt.x, pt.y, 12);
      callouts.push({ racerId: r.id, text: '加油冲刺！', color: '#e83e14', age: 0, life: 0.9 });
    }

    function showDialog(kind, result = null) {
      const over = kind === 'over', poor = kind === 'poor', help = kind === 'help';
      panel.classList.toggle('award', over && result?.won);
      el('turtleHeading').textContent = poor ? '余额不足' : help ? '乌龟赛跑玩法' :
        result?.won ? '押中冠军啦！' : '遗憾擦肩而过';
      if (poor) {
        el('turtleDesc').textContent = '你还有 ' + app.wallet.balance + ' 元，无法押注 ' + race.betAmount + ' 元，试试换一档小面额吧。';
      } else if (help) {
        el('turtleDesc').innerHTML =
          '<div class="instructions">' +
          '<p>赛场共有 4 只乌龟同台竞速，每只赔率不同：<em>1号 2倍</em>、<em>2号 3倍</em>、<em>3号 4倍</em>、<em>4号皇冠金龟 5倍</em>！</p>' +
          '<p>选择看好的冠军乌龟和押注金额（<em>5 / 10 / 20 / 50 元</em>），点击开赛！途中乌龟可能会突然 <em>冲刺加速</em> 或 <em>原地打盹</em>，悬念十足。</p>' +
          '<p>押中率先冲线的冠军龟，立即按赔率派发奖金到集市钱包！</p></div>';
      } else if (result) {
        const picked = TurtleGame.TURTLES[race.bet.turtleId];
        el('turtleDesc').innerHTML =
          (result.won
            ? '<div class="result">赢得 <b>' + result.payout + '</b> 元</div>'
            : '<div class="result">冠军：<b>' + result.winner.num + '号</b></div>') +
          '<p>冠军是 <em>' + result.winner.num + '号 ' + result.winner.name + '</em>（' + result.winner.odds + '倍）</p>' +
          '<p>你押了 ' + picked.num + '号 ' + picked.name + ' · 花费 ' + result.spent + ' 元 · 净收支 ' +
          (result.net >= 0 ? '+' : '') + result.net + ' 元 · 余额 <em>' + app.wallet.balance + '</em> 元</p>';
      }
      el('turtlePrimary').textContent = over ? '再来一局' : '知道了';
      el('turtlePrimary').onclick = () => {
        app.sounds.play('click');
        panel.close();
        if (over) { race.reset(); syncHud(); }
      };
      el('turtleSecondary').hidden = !over;
      el('turtleSecondary').textContent = '返回集市';
      el('turtleSecondary').onclick = () => {
        panel.close();
        race.reset();
        app.returnToMarket('turtle');
      };
      panel.showModal();
    }

    function onRaceEvent(type, info) {
      if (type === 'state') {
        callouts.push({
          racerId: info.racer.id,
          text: info.state === 'sprint' ? '冲刺!!' : '打盹 Zzz',
          color: info.state === 'sprint' ? '#ff6214' : '#3a7ca5',
          age: 0,
          life: 1.05
        });
      } else if (type === 'finish') {
        if (info.won) {
          app.wallet.award('turtle', info.payout, null);
          app.sounds.play('done');
          const pt = project(FINISH_X, 0.8, LANE_Z[info.winner.id]);
          spawnConfetti(pt.x, pt.y, 44);
        } else {
          app.wallet.save('turtle', null);
          app.sounds.play('miss');
        }
        syncHud();
        setTimeout(() => { if (active && race.phase === 'finished') showDialog('over', info); }, 650);
      }
    }

    startBtn.onclick = startRace;
    cheerBtn.onclick = doCheer;
    el('turtleToMarket').onclick = () => app.returnToMarket('turtle');
    el('turtleAudio').onclick = () => { app.toggleSound(); syncHud(); };
    el('turtleHelp').onclick = () => { app.sounds.unlock(); app.sounds.play('click'); showDialog('help'); };
    panel.addEventListener('cancel', e => {
      e.preventDefault(); panel.close();
      if (race.phase === 'finished') { race.reset(); syncHud(); }
    });

    window.addEventListener('keydown', e => {
      if (!active || panel.open || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        if (race.phase === 'racing') doCheer();
        else if (race.phase === 'betting' && !startBtn.disabled) startRace();
      }
    });

    function resize() {
      if (!gl) return;
      w = rootEl.clientWidth || window.innerWidth;
      h = rootEl.clientHeight || window.innerHeight;
      const aspect = w / Math.max(1, h);
      const dpr = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(1800000 / Math.max(1, w * h)));
      gl.setPixelRatio(dpr);
      gl.setSize(w, h, false);

      const halfH = Math.max(3.65, 5.4 / aspect);
      const halfW = halfH * aspect;
      Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
      camera.updateProjectionMatrix();

      const fxDpr = Math.min(1.5, window.devicePixelRatio || 1);
      fxCanvas.width = w * fxDpr; fxCanvas.height = h * fxDpr;
      fx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
    }

    function sync3D() {
      const t = race.time;
      for (const r of race.racers) {
        const rig = turtleRigs[r.id];
        const rx = mix(START_X, FINISH_X + 0.25, r.progress);
        const rz = LANE_Z[r.id];
        const isNap = r.state === 'nap';
        const isSprint = r.state === 'sprint';
        const isWin = r.state === 'win';
        const stride = Math.sin(r.step);
        const hop = isWin ? Math.abs(Math.sin(t * 9)) * 0.28 : 0;

        rig.root.position.set(rx, hop, rz);
        rig.shellRig.position.y = isNap ? 0 : Math.abs(stride) * (isSprint ? 0.065 : 0.032);
        rig.shellRig.rotation.z = isSprint ? -0.10 : stride * 0.04;
        rig.shellRig.rotation.x = isNap ? 0 : stride * 0.045;

        // Tuck head adorably inside shell when taking a nap, stretch forward when sprinting!
        rig.headRig.position.x = isNap ? 0.14 : isSprint ? 0.40 : 0.32;
        rig.headRig.position.y = isNap ? 0.14 : 0.18 + Math.sin(t * 3 + r.id) * 0.015;

        const blink = isNap ? 0 : (t + r.id * 1.3) % 3.6;
        rig.lids.scale.y = isNap ? 0.12 : blink < 0.13 ? Math.max(0.08, Math.abs(1 - blink / 0.065)) : 1;
        rig.lids.position.y = 0.175 * (1 - rig.lids.scale.y);

        for (const { leg, phaseSign, bx, bz } of rig.legs) {
          const swing = isNap ? 0 : Math.sin(r.step) * phaseSign * (isSprint ? 0.85 : 0.55);
          leg.position.set(isNap ? bx * 0.72 : bx, 0.12, isNap ? bz * 0.75 : bz);
          leg.rotation.z = swing;
        }

        rig.ground.position.set(rx + 0.08, 0.015, rz + 0.04);
      }
    }

    function drawFx(dt) {
      fx.clearRect(0, 0, w, h);

      // 1. Lane number badges at start gate & glowing "我押" marker pointing directly to selected turtle!
      const badgeR = clamp(w * 0.024, 10, 15);
      for (const r of race.racers) {
        const startPt = project(START_X - 0.78, 0.10, LANE_Z[r.id]);
        fx.save();
        fx.fillStyle = r.shell;
        fx.strokeStyle = '#fff8dc';
        fx.lineWidth = 2.5;
        fx.beginPath(); fx.arc(startPt.x, startPt.y, badgeR, 0, TAU); fx.fill(); fx.stroke();
        fx.fillStyle = '#fff';
        fx.font = '900 ' + Math.round(badgeR * 1.05) + 'px Arial,sans-serif';
        fx.textAlign = 'center'; fx.textBaseline = 'middle';
        fx.fillText(String(r.num), startPt.x, startPt.y + 1);
        fx.restore();

        const isPicked = (race.bet ? race.bet.turtleId : race.selectedId) === r.id;
        if (isPicked) {
          const rx = mix(START_X, FINISH_X + 0.25, r.progress);
          const bob = Math.sin(race.time * 6) * 3.5;
          const pt = project(rx + 0.1, 0.56, LANE_Z[r.id]);
          const compact = w < 520;
          const bw = compact ? 42 : 54, bh = compact ? 19 : 23;
          fx.save();
          fx.translate(pt.x, pt.y - 10 + bob);
          fx.fillStyle = '#ff5c18';
          fx.strokeStyle = '#fff4a4';
          fx.lineWidth = 2.2;
          fx.beginPath(); fx.roundRect(-bw / 2, -bh, bw, bh, bh / 2); fx.fill(); fx.stroke();
          // Tiny downward pointer triangle onto the turtle's shell
          fx.beginPath(); fx.moveTo(-5, 0); fx.lineTo(5, 0); fx.lineTo(0, 6); fx.closePath(); fx.fill();
          fx.fillStyle = '#fffce6';
          fx.font = '900 ' + (compact ? 10 : 12) + 'px "Microsoft YaHei",sans-serif';
          fx.textAlign = 'center'; fx.textBaseline = 'middle';
          fx.fillText(compact ? '已押' : '我押这只', 0, -bh / 2 + 0.5);
          fx.restore();
        }
      }

      // 2. Dynamic race status callouts ("冲刺!!", "打盹 Zzz", "加油冲刺！")
      for (const c of callouts) {
        c.age += dt;
        const r = race.racers[c.racerId];
        const rx = mix(START_X, FINISH_X + 0.25, r.progress);
        const pt = project(rx, 1.05, LANE_Z[r.id]);
        const k = clamp(c.age / c.life, 0, 1);
        fx.save();
        fx.globalAlpha = clamp((1 - k) * 3, 0, 1);
        fx.translate(pt.x, pt.y - 26 - k * 28);
        fx.font = '900 16px "Microsoft YaHei",sans-serif';
        fx.textAlign = 'center'; fx.textBaseline = 'middle';
        fx.lineWidth = 5; fx.lineJoin = 'round'; fx.strokeStyle = '#fffef0';
        fx.fillStyle = c.color;
        fx.strokeText(c.text, 0, 0); fx.fillText(c.text, 0, 0);
        fx.restore();
      }
      callouts = callouts.filter(c => c.age < c.life);

      // 3. Cheer & Victory confetti particles
      for (const p of fxParticles) {
        p.age += dt;
        p.vy += 380 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        fx.save();
        fx.globalAlpha = Math.max(0, 1 - p.age / p.life);
        fx.translate(p.x, p.y); fx.rotate(p.age * 9);
        fx.fillStyle = p.color;
        fx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.72);
        fx.restore();
      }
      fxParticles = fxParticles.filter(p => p.age < p.life);
    }

    function startLoop() {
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
        race.step(dt, onRaceEvent);
        sync3D();
        gl.render(scene, camera);
        drawFx(dt);
      }
      if (active) rafId = requestAnimationFrame(frame);
    }

    window.addEventListener('resize', () => { if (active) resize(); });

    app.registerStall('turtle', {
      open() {
        rootEl.hidden = false;
        active = true;
        ensureGL();
        if (panel.open) panel.close();
        const savedBet = app.wallet.stalls.turtle;
        if (savedBet && !savedBet.settled && race.phase === 'betting') {
          race.startRace(savedBet);
        }
        resize();
        syncHud();
        sync3D();
        gl.render(scene, camera);
        drawFx(0);
        startLoop();
        canvas.focus({ preventScroll: true });
      },
      close() {
        if (panel.open) panel.close();
        active = false;
        stopLoop();
        rootEl.hidden = true;
      },
      syncAudio: syncHud,
      badge() {
        const s = app.wallet.stalls.turtle;
        return s && !s.settled ? '赛龟进行中' : null;
      }
    });

    // If an unfinished bet exists on load, it resumes automatically on open()
    if (saved && !saved.settled) race.selectTurtle(saved.turtleId);
  }

  window.initTurtleStall = initTurtleStall;
})();
