// 3D Turtle Racing betting stall ("乌龟赛跑") renderer, sculpted 3D turtles & controller.
(() => {
  'use strict';
  const T = THREE;
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const mix = (a, b, t) => a + (b - a) * t;
  const el = id => document.getElementById(id);

  // All four racers share the same articulated body. Only the ribbon carries a lane color.
  function makeTurtle(spec) {
    const root = new T.Group();
    const shellRig = new T.Group();
    const headRig = new T.Group();
    const { sculpt } = Toy;

    const shellMesh = sculpt('turtleShell', (o, p) => {
      // Cream plastron underside
      o('#fff3cf', 0, 0.14, 0, 0.42, 0.11, 0.34, 0, 0, 0, 0.08);
      // Rim skirt around shell edge
      p(new T.TorusGeometry(0.37, 0.068, 10, 22), spec.rim, 0, 0.19, 0, 1.15, 0.94, 0.85, PI / 2, 0, 0, 0.28);
      // Emerald dome, tiled with softly raised shell plates.
      o(spec.shellDark, 0, 0.29, 0, 0.43, 0.26, 0.34, 0, 0, 0, 0.23,
        v => 0.9 + 0.12 * Math.max(-0.4, v.y));
      o('#72cc57', 0, 0.507, 0, 0.162, 0.062, 0.13, 0, 0, 0, 0.24);
      for (const s of [-1, 1]) {
        o(spec.shell, 0.267*s, 0.451, 0, 0.138, 0.064, 0.131, 0, 0, -0.48*s, 0.25);
        o(spec.shell, 0, 0.437, 0.219*s, 0.16, 0.066, 0.121, 0.63*s, 0, 0, 0.26);
        for (const side of [-1, 1]) {
          o(spec.shell, 0.229*side, 0.371, 0.193*s, 0.124, 0.075, 0.104, 0.72*s, 0, -0.58*side, 0.22);
        }
      }
      // Cute wiggling little tail at back (-X)
      o(spec.skin, -0.45, 0.16, 0, 0.11, 0.055, 0.06, 0, 0, -0.22, 0.1);
    });
    shellRig.add(shellMesh);

    const headMesh = sculpt('turtleHead', (o, p) => {
      // Neck + plump smiling head facing +X (race direction!)
      p(new T.CylinderGeometry(0.085, 0.105, 0.22, 10), spec.skin, 0.05, 0.03, 0, 1, 1, 1, 0, 0, -0.85, 0.12);
      o(spec.skin, 0.22, 0.14, 0, 0.175, 0.155, 0.155, 0, 0, 0, 0.14);
      // Rosy cheeks & happy smiling mouth
      for (const s of [-1, 1]) {
        o('#ff9684', 0.27, 0.10, s * 0.125, 0.045, 0.03, 0.02, 0, s * 0.4, 0, 0.06);
      }
      o('#b8442a', 0.36, 0.08, 0, 0.045, 0.024, 0.065, 0, 0, 0, 0.1);
    });

    const ribbon = sculpt('turtleRibbon_' + spec.band, (o, p) => {
      p(new T.TorusGeometry(0.131, 0.04, 8, 24), spec.band, 0.214, 0.25, 0, 1.08, 1, 1.02, PI / 2, 0.075, 0, 0.12);
      o(spec.band, 0.08, 0.25, 0.065, 0.057, 0.054, 0.054, 0, 0, 0, 0.17);
      o(spec.band, -0.003, 0.33, 0.076, 0.112, 0.034, 0.045, 0, 0.14, -0.73, 0.14);
      o(spec.band, -0.018, 0.266, 0.129, 0.115, 0.031, 0.044, 0, 0.57, -0.05, 0.14);
    });

    const lids = sculpt('turtleEyes', (o) => {
      for (const s of [-1, 1]) {
        o('#2b171b', 0.324, 0.175, s * 0.11, 0.035, 0.045, 0.028, 0, s * 0.35, 0, 0.26);
        o('#ffffff', 0.344, 0.192, s * 0.129, 0.013, 0.015, 0.012, 0, 0, 0, 0.35);
      }
    });
    headRig.add(headMesh, lids, ribbon);
    headRig.scale.setScalar(1.16);
    headRig.rotation.set(0, -0.18, 0.19);
    headRig.position.set(0.32, 0.18, 0);
    shellRig.add(headRig);

    const legs = [];
    const legSpecs = [
      [0.24, 0.12, 0.26, 1], [0.24, 0.12, -0.26, -1],
      [-0.24, 0.12, 0.25, -1], [-0.24, 0.12, -0.25, 1]
    ];
    for (const [lx, ly, lz, phaseSign] of legSpecs) {
      const leg = new T.Group();
      const mesh = sculpt('turtleLeg', (o) => {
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
    const keeper = window.StallKeeper ? new window.StallKeeper.StallKeeper('turtle', {
      wrap: el('turtleKeeper'), bubble: el('turtleSpeech'), sounds: app.sounds
    }) : null;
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
    let turtleRigs = null, racers;

    function ensureGL() {
      if (gl) return true;
      gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: false, powerPreference: 'high-performance' });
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
            vec3 col = mix(vec3(.345,.718,.30),vec3(.496,.793,.32), alt);
            col += (g1 - .5) * .042;
            col += vec3(.078,.055,.014)*(.5+.5*sin(gx*1.5+gz)*cos(gz*.87));
            col *= 1.-.19*smoothstep(1.93,2.31,abs(gz));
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
              vec2 f=fract(vWorld.xz*vec2(.92,1.8));
              vec2 e=min(f,1.-f);
              col=mix(vec3(.62,.49,.36),vec3(.904,.798,.657),smoothstep(.01,.05,min(e.x,e.y)));
              col+=(g1-.5)*.045 - .21*exp(-abs(gz-sign(gz)*2.4)*5.);
              if(abs(gz)>3.2) col=vec3(.65,.38,.17);
            }
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
      const trackMesh = new T.Mesh(new T.PlaneGeometry(10.42, 6.6), trackMat);
      trackMesh.rotation.x = -PI / 2;
      scene.add(trackMesh);

      // 2. Leave a clear view of the fourth racer's face between the front posts.
      const arenaFence = sculpt('turtleArenaFenceMerged', (o, p) => {
        const postGeo = new T.CylinderGeometry(0.072, 0.082, 0.58, 10);
        const capGeo = new T.CylinderGeometry(0.092, 0.084, 0.065, 10);
        const railGeo = new T.CylinderGeometry(0.04, 0.04, 1, 8);
        const up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), eul = new T.Euler();
        for (const fz of [-2.32, 2.32]) {
          let prev = null;
          const spans = fz > 0 ? 6 : 8;
          for (let i = 0; i <= spans; i++) {
            const fx = -4.8 + i * 9.76 / spans;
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
        const shade = Toy.shadow();
        shade.rotation.x=-PI/2;
        shade.position.set(px+.095,.01,-2.89);
        shade.scale.set(.42,.26,1);
        shade.material.uniforms.strength.value=.56;
        scene.add(shade);
      }

      racers = new Toy.Batches(scene);
      turtleRigs = TurtleGame.TURTLES.map((spec, i) => {
        const rig = makeTurtle(spec);
        rig.root.scale.setScalar(.94);
        rig.root.position.set(START_X, 0, LANE_Z[i]);
        rig.ground.scale.set(0.62, 0.44, 1);
        rig.ground.material.uniforms.strength.value = 0.42;
        racers.rigs.add(rig.root, rig.ground);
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
      btn.style.setProperty('--ink', t.ink);
      btn.style.setProperty('--tb', t.band);
      btn.innerHTML =
        '<span class="t-num">' + t.num + '号</span>' +
        '<strong>' + t.name + '</strong>' +
        '<b></b>';
      btn.onclick = () => {
        if (!race.selectTurtle(t.id)) return;
        app.sounds.unlock(); app.sounds.play('click');
        syncHud();
        const r = race.racers[t.id];
        keeper?.react('pick', { name: r.name, odds: r.odds });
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

      const chosen = race.racers[race.selectedId];
      turtleCards.forEach((btn, i) => {
        btn.setAttribute('aria-pressed', String(i === race.selectedId));
        btn.querySelector('b').textContent = race.racers[i].odds + '倍';
      });
      betButtons.forEach((btn, i) => {
        const amt = TurtleGame.BETS[i];
        btn.setAttribute('aria-pressed', String(amt === race.betAmount));
        btn.disabled = app.wallet.balance < amt;
      });
      const pot = race.payoutFor(race.selectedId, race.betAmount);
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
      race.startRace(bet);
      callouts = [{ racerId: bet.turtleId, text: '冲呀！', color: '#ff5c1c', age: 0, life: 1.2 }];
      keeper?.react('start', { name: race.racers[bet.turtleId].name }, { force: true });
      syncHud();
    }

    function doCheer() {
      if (race.phase !== 'racing') return;
      app.sounds.unlock();
      race.cheer();
      const r = race.racers[race.bet.turtleId];
      const rx = mix(START_X, FINISH_X, r.progress);
      const pt = project(rx, 0.85, LANE_Z[r.id]);
      spawnConfetti(pt.x, pt.y, 12);
      callouts.push({ racerId: r.id, text: '加油冲刺！', color: '#e83e14', age: 0, life: 0.9 });
      if (!keeper?.react('cheer', { name: r.name })) app.sounds.play('gong');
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
          '<p>看头绳认选手，红、黄、白、紫分别是 <em>小红、小黄、小白、小紫</em>。</p>' +
          '<p>每局重新分配 <em>2、3、4、5 倍</em>，每只都和上一局不同。开赛后倍率锁定。</p>' +
          '<p>选择看好的冠军乌龟和押注金额（<em>5 / 10 / 20 / 50 元</em>），点击开赛！途中乌龟可能会突然 <em>冲刺加速</em> 或 <em>原地打盹</em>，悬念十足。</p>' +
          '<p>押中率先冲线的冠军龟，立即按赔率派发奖金到集市钱包！</p></div>';
      } else if (result) {
        const picked = race.racers[race.bet.turtleId];
        el('turtleDesc').innerHTML =
          (result.won
            ? '<div class="result">赢得 <b>' + result.payout + '</b> 元</div>'
            : '<div class="result">冠军：<b>' + result.winner.num + '号</b></div>') +
          '<p>冠军是 <em>' + result.winner.num + '号 ' + result.winner.name + '</em>（' + result.winner.odds + '倍）</p>' +
          '<p>你押了 ' + picked.num + '号 ' + picked.name + '（' + race.bet.odds + '倍） · 花费 ' + result.spent + ' 元 · 净收支 ' +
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
        if (race.bet && info.racer.id === race.bet.turtleId) {
          keeper?.react(info.state === 'sprint' ? 'sprint' : 'nap', { name: info.racer.name });
        }
      } else if (type === 'finish') {
        if (info.won) {
          app.wallet.award('turtle', info.payout, null);
          const pt = project(FINISH_X, 0.8, LANE_Z[info.winner.id]);
          spawnConfetti(pt.x, pt.y, 44);
          keeper?.react('win', { name: info.winner.name, payout: info.payout }, { force: true });
        } else {
          app.wallet.save('turtle', null);
          keeper?.react('lose', { winner: info.winner.name }, { force: true });
        }
        syncHud();
        setTimeout(() => { if (active && race.phase === 'finished') showDialog('over', info); }, 850);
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

    let resolution;
    function resize() {
      if (!gl) return;
      w = rootEl.clientWidth || window.innerWidth;
      h = rootEl.clientHeight || window.innerHeight;
      const aspect = w / Math.max(1, h);
      resolution ??= new Toy.Resolution(gl);
      if (!resolution.resize(w,h)) return;

      const halfH = Math.max(h<520?5.25:4.45,5.45/aspect);
      const halfW = halfH * aspect;
      const offset = halfH*(aspect<.92?.085:h<520?-.07:.062);
      Object.assign(camera, { left: -halfW, right: halfW, top: halfH+offset, bottom: -halfH+offset });
      camera.updateProjectionMatrix();

      camera.updateMatrixWorld();
      rootEl.style.setProperty('--track-top',Math.ceil(project(0,0,-3.3).y)+1+'px');
      rootEl.style.setProperty('--track-bottom',Math.floor(project(0,0,3.3).y)-1+'px');
      const fxDpr = Toy.fxRatio(w,h);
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
        rig.root.rotation.y = -.23;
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
      racers.sync();
    }

    function drawFx(dt) {
      fx.clearRect(0, 0, w, h);

      // 1. Match the gate badges to the ribbons and keep the name tag clear of adjacent lanes.
      const badgeR = clamp(w * 0.024, 10, 15);
      for (const r of race.racers) {
        const startPt = project(START_X - 0.78, 0.10, LANE_Z[r.id]);
        fx.save();
        fx.fillStyle = r.band;
        fx.strokeStyle = '#fff8dc';
        fx.lineWidth = 2.5;
        fx.beginPath(); fx.arc(startPt.x, startPt.y, badgeR, 0, TAU); fx.fill(); fx.stroke();
        fx.fillStyle = r.ink;
        fx.font = '900 ' + Math.round(badgeR * 1.05) + 'px Arial,sans-serif';
        fx.textAlign = 'center'; fx.textBaseline = 'middle';
        fx.fillText(String(r.num), startPt.x, startPt.y + 1);
        fx.restore();

        const isPicked = (race.bet ? race.bet.turtleId : race.selectedId) === r.id;
        if (isPicked) {
          const rx = mix(START_X, FINISH_X + 0.25, r.progress);
          const bob = Math.sin(race.time * 6) * 3.5;
          const beside = race.phase === 'betting' || (h < 380 && r.progress < 0.75);
          const pt = beside ? project(rx + 1.02, 0.25, LANE_Z[r.id]) : project(rx + 0.1, 0.56, LANE_Z[r.id]);
          const compact = w < 520 || h < 410;
          const bw = compact ? 50 : 62, bh = compact ? 19 : 23;
          fx.save();
          if (beside) fx.translate(pt.x + bw / 2, pt.y + bh / 2 + bob * .4);
          else fx.translate(pt.x, pt.y - 10 + bob);
          fx.fillStyle = '#ff5c18';
          fx.strokeStyle = '#fff4a4';
          fx.lineWidth = 2.2;
          fx.beginPath(); fx.roundRect(-bw / 2, -bh, bw, bh, bh / 2); fx.fill(); fx.stroke();
          fx.beginPath();
          if (beside) {
            fx.moveTo(-bw / 2 + 3, -bh / 2 - 5);
            fx.lineTo(-bw / 2 - 6, -bh / 2);
            fx.lineTo(-bw / 2 + 3, -bh / 2 + 5);
          } else {
            fx.moveTo(-5, 0); fx.lineTo(5, 0); fx.lineTo(0, 6);
          }
          fx.closePath(); fx.fill();
          fx.fillStyle = '#fffce6';
          fx.font = '900 ' + (compact ? 10 : 12) + 'px "Microsoft YaHei",sans-serif';
          fx.textAlign = 'center'; fx.textBaseline = 'middle';
          fx.fillText(race.bet ? r.name + '加油' : '已选' + r.name, 0, -bh / 2 + 0.5);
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

    let lastIdleDraw = 0;
    let lastSelectedId = -1;
    function startLoop() {
      lastIdleDraw = 0;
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
        const idleBetting = race.phase === 'betting' && !callouts.length && !fxParticles.length && lastSelectedId === race.selectedId;
        if (!idleBetting || (now - lastIdleDraw >= 42)) {
          lastIdleDraw = now;
          lastSelectedId = race.selectedId;
          sync3D();
          if (!idleBetting) resolution.sample();
          gl.render(scene, camera);
          drawFx(dt);
        }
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
        keeper?.react('enter', null, { force: true, skipVoice: !app.sounds.enabled });
        canvas.focus({ preventScroll: true });
      },
      close() {
        keeper?.hush();
        if (panel.open) panel.close();
        if (race.phase === 'finished') race.reset();
        active = false;
        stopLoop();
        rootEl.hidden = true;
      },
      leaveWarning() {
        const activeBet = race.bet || (app.wallet.stalls.turtle && !app.wallet.stalls.turtle.settled ? app.wallet.stalls.turtle : null);
        if (race.phase !== 'racing' && !activeBet) return null;
        const amt = activeBet?.amount || 0;
        return {
          bossName: '赛龟裁判小哥',
          portraitClass: 'leave-boss-turtle',
          message: amt > 0
            ? '嘿等等！这局赛龟你押的 ' + amt + ' 元还在跑呢！现在离开本局押注直接作废不保留啦，确定要走吗？'
            : '嘿等等！这局乌龟赛跑还没跑完呢！现在离开将直接重置本局不保留，确定要走吗？'
        };
      },
      warnBoss() {
        keeper?.react('leave', null, { force: true });
      },
      resetSession() {
        app.wallet.save('turtle', null);
        race.sessionWin=0;
        race.reset();
        fxParticles.length = 0;
        callouts.length = 0;
        syncHud();
      },
      syncAudio() { syncHud(); if (!app.sounds.enabled) keeper?.hush(); },
      badge() { return null; }
    });

    // If an unfinished bet exists on load, it resumes automatically on open()
    if (saved && !saved.settled) race.selectTurtle(saved.turtleId);
  }

  window.initTurtleStall = initTurtleStall;
})();
