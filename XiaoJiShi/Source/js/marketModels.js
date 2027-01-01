// Stylized 3D diorama models and resolution-independent GLSL toy materials for XiaoJiShi.
// Uses ONLY the 18 classes bundled in Source/vendor/three.min.js, sharing Toy.material's
// warm-key / sky-fill / rim lighting so the market and Goose stall look like one seamless world.
(function (T, Toy) {
  'use strict';
  const PI = Math.PI, TAU = PI * 2;
  const { sculpt, material, rgb } = Toy;

  // Indexed box geometry with clean face normals & UVs (three.min.js omits BoxGeometry).
  function boxGeo(w, h, d) {
    const x = w / 2, y = h / 2, z = d / 2;
    const faces = [
      [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], [1, 0, 0]],
      [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], [-1, 0, 0]],
      [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], [0, 1, 0]],
      [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [0, -1, 0]],
      [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], [0, 0, 1]],
      [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], [0, 0, -1]]
    ];
    const pos = [], norm = [], uv = [], idx = [];
    faces.forEach(([a, b, c, dd, n], f) => {
      const base = f * 4;
      for (const v of [a, b, c, dd]) { pos.push(...v); norm.push(...n); }
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }

  // Shared GLSL lighting snippet matching Toy.material in models.js
  const TOY_LIT_FN = `
    vec3 toyShade(vec3 base, vec3 n, float gloss) {
      vec3 sun = normalize(vec3(-.55, .79, .47));
      vec3 halfV = normalize(sun + vec3(0., 0., 1.));
      float d = dot(n, sun);
      float l = smoothstep(-.94, .86, d);
      float rim = pow(1. - max(0., abs(n.z)), 3.);
      float spec = pow(max(0., dot(halfV, n)), 38.);
      vec3 shade = mix(vec3(.68, .64, .68), vec3(1.03, 1.0, .955), l);
      vec3 col = base * shade;
      col += vec3(.11, .06, .006) * max(-n.y, 0.);
      col += vec3(.11, .085, .035) * rim * smoothstep(-.7, .5, n.y);
      col += vec3(1., .98, .85) * spec * gloss;
      return col;
    }
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
  `;

  const STD_VERT = `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorld;
    void main() {
      vUv = uv;
      vNormal = normalize(normalMatrix * normal);
      vec4 wp = modelMatrix * vec4(position, 1.);
      vWorld = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  function createMaterials() {
    // 1. Sunlit Jiangnan stone flagstones with warm bevels & dappled tree light (ALU-optimized)
    const flagstone = new T.ShaderMaterial({
      vertexShader: STD_VERT,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vWorld;
        ${TOY_LIT_FN}
        void main() {
          vec2 p = vWorld.xz * vec2(.69,1.06);
          p.x += mod(floor(p.y),2.)*.50;
          vec2 cell=floor(p), f=fract(p);
          vec2 e=min(f,1.-f)*vec2(1.54,1.);
          float d=min(e.x,e.y);
          float slab=smoothstep(.002,.037,d);
          vec3 stone=mix(vec3(.74,.684,.633),vec3(.90,.838,.745),hash21(cell)*.57+.29);
          float bevel = (1.-smoothstep(.028,.082,d)) * (e.x<e.y ? sign(.5-f.x) : sign(.5-f.y));
          stone += bevel*.058;
          vec3 base=mix(vec3(.66,.589,.537),stone,slab);
          float x=vWorld.x,z=vWorld.z;
          float localX=mod(x-.38,8.8)-4.4;
          float shade = (1.-smoothstep(2.5,3.65,abs(localX))) * (1.-smoothstep(-1.95,-.61,z));
          float dz1 = (z+1.99)*3.2, dz2 = (z-4.53)*2.8;
          float band = 1./(1.+dz1*dz1) + .6/(1.+dz2*dz2);
          float dap = sin(x*1.7+z*.91)*cos(x*.59-z*1.4);
          float light=smoothstep(-.48,.75,dap);
          base *= mix(vec3(1.045,1.02,.98),vec3(.69,.724,.797), shade*.91);
          base += (light-.5)*vec3(.08,.063,.042) - band*.13;
          gl_FragColor=vec4(base,1.);
        }
      `
    });

    // 2. Sunlit jade-pistachio speckled artificial turf with stitched pale-gold border
    const turf = new T.ShaderMaterial({
      vertexShader: STD_VERT,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vWorld;
        ${TOY_LIT_FN}
        void main() {
          vec3 n = normalize(vNormal);
          float g1 = hash21(floor(vUv * vec2(150., 110.)));
          float g2 = hash21(floor(vUv * vec2(52., 40.)));
          vec3 base = mix(vec3(0.46, 0.77, 0.27), vec3(0.57, 0.85, 0.33), g2 * 0.7 + (1.0 - vUv.y) * 0.3);
          base += (g1 - 0.5) * 0.065;
          // Stitched pale-gold carpet binding trim along outer 3.5% of top surface
          if (n.y > 0.5) {
            vec2 e = min(vUv, 1.0 - vUv);
            float border = 1.0 - smoothstep(0.022, 0.034, min(e.x, e.y));
            base = mix(base, vec3(0.95, 0.82, 0.42), border);
          } else {
            base = vec3(0.68, 0.52, 0.24);
          }
          gl_FragColor = vec4(toyShade(base, n, 0.05), 1.0);
        }
      `
    });

    // 3. Honey-caramel oak counter planks (matching counter.png)
    const wood = new T.ShaderMaterial({
      vertexShader: STD_VERT,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        ${TOY_LIT_FN}
        void main() {
          float plank = fract(vUv.y * 3.0);
          float seam = smoothstep(0.0, 0.045, plank) * smoothstep(0.0, 0.045, 1.0 - plank);
          float grain = sin(vUv.y * 42.0 + sin(vUv.x * 11.0 + floor(vUv.y * 3.0) * 2.1) * 2.4) * 0.5 + 0.5;
          vec3 base = mix(vec3(0.65, 0.31, 0.09), vec3(0.86, 0.50, 0.16), grain * 0.72 + 0.28);
          base *= mix(0.62, 1.0, seam);
          // Warm golden bevel glow near the front lip
          float bevel = smoothstep(0.14, 0.0, vUv.y);
          base = mix(base, vec3(1.0, 0.82, 0.42), bevel * 0.48);
          gl_FragColor = vec4(toyShade(base, normalize(vNormal), 0.26), 1.0);
        }
      `
    });

    // 4. Festive striped stall awnings (Red-cream for Goose/Balloon, Crimson-gold for Lottery, Yellow-cream for Claw)
    function makeAwningMat(colA1, colA2, colB1, colB2, trim, stripes=10) {
      return new T.ShaderMaterial({
        side: T.DoubleSide,
        vertexShader: STD_VERT,
        fragmentShader: `
          varying vec2 vUv;
          varying vec3 vNormal;
          ${TOY_LIT_FN}
          void main() {
            float stripes = ${stripes}.0;
            float u = vUv.x * stripes, v=vUv.y;
            float a = 1. - mod(floor(u), 2.);
            vec3 base = mix(mix(vec3(${colB1}),vec3(${colB2}),v),mix(vec3(${colA1}),vec3(${colA2}),v),a);
            float edge = abs(fract(u) - .5)*2.;
            float rib = smoothstep(.80,1.,edge);
            float fold = sin(6.283*(u-.16))*.033;
            float sewn = step(.953,edge) * step(.48,fract(v*29.));
            float d = min(v,1.-v);
            vec3 gilt = vec3(${trim});
            base = mix(base, gilt, .68*(1.-smoothstep(.004,.012,abs(d-.053))));
            base = mix(base, gilt, 1.-smoothstep(.008,.026,d));
            base *= .93 + .11*sin(v*3.14) - .16*rib + fold;
            base += vec3(.1,.075,.04)*sewn + vec3(.054,.048,.03)*(1.-vUv.x);
            gl_FragColor = vec4(base,1.);
          }
        `
      });
    }
    const awning = makeAwningMat('0.84, 0.20, 0.09', '0.98, 0.34, 0.16', '0.95, 0.88, 0.70', '1.0, 0.98, 0.90', '0.98, 0.76, 0.26', 12);
    const turtleAwning = makeAwningMat('0.18, 0.62, 0.36', '0.32, 0.78, 0.44', '0.96, 0.92, 0.75', '1.0, 0.99, 0.90', '1.0, 0.78, 0.26');
    const lotteryAwning = makeAwningMat('0.71, 0.105, 0.136', '0.95, 0.27, 0.18', '0.99, 0.68, 0.21', '1.0, 0.86, 0.44', '1.0, 0.85, 0.32');
    const blindAwning = makeAwningMat('0.82, 0.44, 0.22', '0.94, 0.58, 0.32', '0.97, 0.92, 0.81', '1.0, 0.97, 0.90', '0.96, 0.78, 0.36');
    const clawAwning = makeAwningMat('0.95, 0.42, 0.60', '1.0, 0.58, 0.72', '0.72, 0.95, 0.92', '0.94, 0.99, 0.98', '1.0, 0.80, 0.30');
    const pinballAwning = makeAwningMat('0.96, 0.66, 0.08', '1.0, 0.84, 0.24', '0.99, 0.96, 0.84', '1.0, 0.99, 0.94', '0.92, 0.28, 0.14');

    // Translucent glossy arcade showcase glass
    const glass = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: STD_VERT,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          float streak1 = smoothstep(0.06, 0.0, abs(vUv.x + vUv.y * 0.65 - 0.58));
          float streak2 = smoothstep(0.03, 0.0, abs(vUv.x + vUv.y * 0.65 - 0.72));
          float edge = 1.0 - smoothstep(0.02, 0.08, min(min(vUv.x, 1.-vUv.x), min(vUv.y, 1.-vUv.y)));
          vec3 col = vec3(0.88, 0.98, 1.0);
          float alpha = clamp(0.16 + streak1 * 0.26 + streak2 * 0.14 + edge * 0.16, 0.0, 0.65);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });

    // 6. Blue-grey Chinese ceramic roof tiles
    const roofTile = new T.ShaderMaterial({
      vertexShader: STD_VERT,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        ${TOY_LIT_FN}
        void main() {
          float colRib = sin(vUv.x * 68.0) * 0.5 + 0.5;
          float rowStep = smoothstep(0.05, 0.15, fract(vUv.y * 7.0));
          vec3 base = mix(vec3(0.22, 0.30, 0.39), vec3(0.41, 0.50, 0.60), colRib * 0.75 + 0.25);
          base *= mix(0.72, 1.0, rowStep);
          gl_FragColor = vec4(toyShade(base, normalize(vNormal), 0.20), 1.0);
        }
      `
    });

    // 7. Interactive sunlit golden welcome mat factory (each stall gets its own independent highlight uniform!)
    function makeWelcomeMat() {
      return new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uNear: { value: 0 }
        },
        vertexShader: STD_VERT,
        fragmentShader: `
          uniform float uTime, uNear;
          varying vec2 vUv;
          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            vec2 q = abs(p) - vec2(0.58, 0.42);
            float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.32;
            float inside = 1.0 - smoothstep(-0.02, 0.04, d);
            float ringOuter = (1.0 - smoothstep(0.0, 0.048, abs(d + 0.03)));
            float seam = 1.-smoothstep(.012,.038,abs(d+.12));
            float dash = step(.15, cos(p.x*36.)*cos(p.y*13.));
            float ringInner=seam*(.36+.64*dash);
            float chev = 0.0;
            for (int i = 0; i < 2; i++) {
              float cy = -0.14 + float(i) * 0.32;
              float ay = (p.y - cy) + abs(p.x) * 0.85;
              float cMask = step(abs(p.x), 0.22) * (1.0 - smoothstep(0.02, 0.055, abs(ay)));
              float pulse = 0.55 + 0.45 * sin(uTime * 4.2 - float(i) * 1.4);
              chev = max(chev, cMask * pulse);
            }

            vec3 fillCol = mix(vec3(.70,.23,.095), vec3(.97,.42,.13), uNear);
            vec3 col = fillCol;
            col = mix(col, vec3(1.0, 0.98, 0.82), clamp(ringOuter + chev, 0., 1.));
            col = mix(col, vec3(1., .79, .34), ringInner * 0.99);

            float baseA = inside * (0.74 + 0.17 * uNear);
            float alpha = clamp(baseA + ringOuter * 0.85 + ringInner * 0.72 + chev * 0.85, 0., 0.96);
            if (alpha < 0.01) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });
    }
    const welcomeMat = makeWelcomeMat();

    // 8. Click-to-walk expanding golden ground ripple
    const ripple = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uProgress: { value: 0 } },
      vertexShader: STD_VERT,
      fragmentShader: `
        uniform float uProgress;
        varying vec2 vUv;
        void main() {
          float r = length(vUv * 2.0 - 1.0);
          float ring1 = 1.0 - smoothstep(0.02, 0.09, abs(r - (0.25 + uProgress * 0.65)));
          float ring2 = 1.0 - smoothstep(0.02, 0.08, abs(r - (0.10 + uProgress * 0.45)));
          float a = (ring1 * 0.95 + ring2 * 0.6) * (1.0 - uProgress);
          if (a < 0.01) discard;
          vec3 col = mix(vec3(1.0, 0.58, 0.14), vec3(1.0, 0.97, 0.72), ring1);
          gl_FragColor = vec4(col, a);
        }
      `
    });

    // 9. Soft sunlit speckled meadow grass for the southern street verge (ALU-optimized, zero atan/exp!)
    const meadow = new T.ShaderMaterial({
      vertexShader: STD_VERT,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vWorld;
        ${TOY_LIT_FN}
        void main() {
          vec2 p = vWorld.xz;
          float wave = 0.5 + 0.5 * sin(p.x * 0.55 + p.y * 0.35) * cos(p.x * 0.32 - p.y * 0.48);
          vec3 base = mix(vec3(.295,.665,.327), vec3(.71,.856,.335), wave * 0.80);
          base += (hash21(floor(p * 10.0)) - 0.5) * 0.045;
          vec2 cell = floor(p * 1.64);
          vec2 cf = fract(p * 1.64) - 0.5;
          float fh = hash21(cell + 9.1);
          if (fh > .72) {
            cf += vec2(fract(fh*17.3), fract(fh*31.7))*.44 - .22;
            float r2 = dot(cf, cf);
            if (r2 < .024) {
              vec3 bloom = fh > .832 ? vec3(1.,.99,.865) : vec3(1.,.70,.64);
              base = r2 < .0042 ? vec3(1.,.67,.10) : bloom;
            }
          }
          float edgeFade = smoothstep(4.8, 12.5, p.y);
          float dc = (p.y - 4.85) * 3.6;
          base *= mix(.97, .78, edgeFade) - .23 / (1. + dc * dc);
          gl_FragColor = vec4(toyShade(base, normalize(vNormal), 0.03), 1.0);
        }
      `
    });

    // 10. Soft translucent dust puff shader (three.min.js omits MeshBasicMaterial)
    function makeDustMat() {
      return new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uOpacity: { value: 0.5 } },
        vertexShader: STD_VERT,
        fragmentShader: `
          uniform float uOpacity;
          varying vec3 vNormal;
          void main() {
            float rim = smoothstep(0.0, 0.85, abs(normalize(vNormal).z));
            gl_FragColor = vec4(1.0, 0.96, 0.85, uOpacity * rim);
          }
        `
      });
    }

    return {
      flagstone, turf, wood, awning, turtleAwning, lotteryAwning, clawAwning, blindAwning, pinballAwning, glass,
      roofTile, welcomeMat, makeWelcomeMat, ripple, meadow, makeDustMat
    };
  }

  // Articulated 3D chibi player wearing the sea-green cardigan with cream cuffs (matching hand.js!)
  function player() {
    const root = new T.Group();
    const body = new T.Group();
    const head = new T.Group();

    const torsoMesh = sculpt('marketPlayerTorso', (o, p) => {
      // Cream inner tee
      o('#fff7e2', 0, 0.25, 0.04, 0.21, 0.25, 0.17, 0, 0, 0, 0.05);
      // Sea-green cardigan jacket (matches hand.js cuff colors!)
      o('#179893', -0.09, 0.24, -0.01, 0.17, 0.26, 0.19, 0, 0.12, 0.04, 0.08,
        v => 1 - 0.14 * Math.max(0, -v.y));
      o('#179893', 0.09, 0.24, -0.01, 0.17, 0.26, 0.19, 0, -0.12, -0.04, 0.08,
        v => 1 - 0.14 * Math.max(0, -v.y));
      o('#148480', 0, 0.24, -0.07, 0.22, 0.25, 0.16, 0, 0, 0, 0.07);
      // Warm cream collar trim
      p(new T.TorusGeometry(0.145, 0.036, 10, 22), '#fff0ca', 0, 0.44, 0.01, 1.05, 0.72, 1.0, PI / 2, 0, 0, 0.08);
      // Cute golden crossbody coin pouch on right hip
      o('#ffb624', 0.22, 0.07, 0.08, 0.085, 0.09, 0.055, 0, 0.35, -0.18, 0.28);
      o('#ffda66', 0.225, 0.105, 0.105, 0.045, 0.032, 0.028, 0, 0.35, 0, 0.35);
      p(new T.TorusGeometry(0.245, 0.018, 8, 24), '#c86c22', 0.02, 0.24, 0.01, 0.92, 1.12, 0.78, 0, 0.25, -0.68, 0.14);
      // Deep indigo shorts/waist
      o('#314169', 0, 0.02, 0, 0.22, 0.12, 0.175, 0, 0, 0, 0.06);
    });

    const headMesh = sculpt('marketPlayerHead', (o) => {
      o('#ffcfb0', 0, 0.30, 0, 0.32, 0.305, 0.30, 0, 0, 0, 0.06, v => 1 - Math.max(0, -v.y) * 0.06);
      for (const s of [-1, 1]) {
        o('#f8bd9a', s * 0.31, 0.28, -0.02, 0.06, 0.075, 0.045, 0, 0, s * 0.12, 0.05);
        o('#ff9684', s * 0.19, 0.21, 0.23, 0.065, 0.042, 0.022, 0.1, s * 0.55, 0, 0.04);
      }
      o('#c4583c', 0, 0.17, 0.285, 0.058, 0.026, 0.02, 0.15, 0, 0, 0.08);
      o('#f6b48e', 0, 0.24, 0.30, 0.032, 0.026, 0.024, 0, 0, 0, 0.08);
      // Glossy chestnut hair + swoopy bangs + bouncy top tuft + festive ribbon clip
      o('#563424', 0, 0.37, -0.04, 0.345, 0.295, 0.325, -0.1, 0, 0, 0.16);
      o('#68402c', -0.12, 0.49, 0.16, 0.15, 0.10, 0.12, 0.2, 0.2, 0.3, 0.18);
      o('#68402c', 0.13, 0.49, 0.15, 0.145, 0.095, 0.115, 0.2, -0.2, -0.35, 0.18);
      o('#5e3826', 0.01, 0.53, 0.20, 0.11, 0.075, 0.09, 0.35, 0, 0.08, 0.18);
      for (const s of [-1, 1]) {
        o('#563424', s * 0.285, 0.34, 0.08, 0.085, 0.15, 0.11, 0.1, 0, s * 0.15, 0.14);
      }
      o('#6c422d', 0.02, 0.68, 0.02, 0.065, 0.095, 0.06, -0.35, 0, -0.32, 0.2);
      o('#774a34', -0.05, 0.66, 0.05, 0.052, 0.078, 0.05, -0.25, 0, 0.42, 0.2);
      o('#ff5c38', 0.22, 0.53, 0.12, 0.065, 0.048, 0.048, 0, 0.4, -0.4, 0.28);
      o('#ffd95c', 0.22, 0.53, 0.15, 0.026, 0.026, 0.024, 0, 0, 0, 0.4);
    });

    const lids = sculpt('marketPlayerEyes', (o) => {
      for (const s of [-1, 1]) {
        o('#2f191d', s * 0.118, 0.285, 0.282, 0.051, 0.063, 0.028, 0, s * 0.24, 0, 0.24);
        o('#ffffff', s * 0.118 - 0.014, 0.307, 0.306, 0.018, 0.021, 0.01, 0, 0, 0, 0.3);
        o('#ffe4ca', s * 0.118 + 0.014, 0.268, 0.307, 0.008, 0.008, 0.008, 0, 0, 0, 0.1);
      }
    });

    function makeArm(side) {
      const g = new T.Group();
      const mesh = sculpt('marketPlayerArm' + side, (o, p) => {
        p(new T.CylinderGeometry(0.068, 0.078, 0.22, 12), '#1da39d', 0, -0.10, 0, 1, 1, 1, 0, 0, side * 0.12, 0.08);
        p(new T.CylinderGeometry(0.084, 0.084, 0.048, 12), '#fff2cf', side * 0.015, -0.21, 0, 1, 1, 1, 0, 0, side * 0.12, 0.1);
        o('#ffcfb0', side * 0.02, -0.27, 0.01, 0.068, 0.068, 0.068, 0, 0, 0, 0.06);
      });
      g.add(mesh);
      g.position.set(side * 0.275, 0.39, 0);
      return g;
    }

    function makeLeg(side) {
      const g = new T.Group();
      const mesh = sculpt('marketPlayerLeg' + side, (o, p) => {
        p(new T.CylinderGeometry(0.078, 0.068, 0.22, 12), '#314169', 0, -0.10, 0, 1, 1, 1, 0, 0, 0, 0.06);
        p(new T.CylinderGeometry(0.064, 0.064, 0.05, 12), '#fff8ea', 0, -0.22, 0, 1, 1, 1, 0, 0, 0, 0.06);
        o('#f2522e', 0, -0.285, 0.04, 0.084, 0.066, 0.128, 0, 0, 0, 0.18);
        o('#fff6de', 0, -0.325, 0.04, 0.09, 0.028, 0.136, 0, 0, 0, 0.12);
      });
      g.add(mesh);
      g.position.set(side * 0.115, 0.35, 0);
      return g;
    }

    head.add(headMesh, lids);
    head.position.set(0, 0.45, 0);
    const leftArm = makeArm(-1), rightArm = makeArm(1);
    body.add(torsoMesh, head, leftArm, rightArm);
    body.position.set(0, 0.34, 0);
    const leftLeg = makeLeg(-1), rightLeg = makeLeg(1);
    root.add(body, leftLeg, rightLeg);

    const ground = Toy.shadow(), contact = Toy.shadow();
    ground.rotation.x = contact.rotation.x = -PI / 2;
    return { root, body, head, lids, leftArm, rightArm, leftLeg, rightLeg, ground, contact };
  }

  // Sculpted 3D Grandpa Stall Keeper matching Source/art/vendor.png!
  function vendor() {
    const root = new T.Group();
    const body = new T.Group();
    const head = new T.Group();
    const thumbArm = new T.Group();

    const lowerMesh = sculpt('marketVendorLower', (o, p) => {
      for (const s of [-1, 1]) {
        p(new T.CylinderGeometry(0.115, 0.095, 0.34, 14), '#2c3556', s * 0.12, 0.22, 0, 1, 1, 1, 0, 0, 0, 0.05);
        o('#242630', s * 0.125, 0.065, 0.045, 0.092, 0.062, 0.145, 0, s * 0.14, 0, 0.12);
        o('#f7ebd2', s * 0.125, 0.022, 0.045, 0.098, 0.024, 0.152, 0, s * 0.14, 0, 0.08);
      }
      o('#2c3556', 0, 0.38, 0, 0.25, 0.13, 0.19, 0, 0, 0, 0.05);
    });

    const torsoMesh = sculpt('marketVendorTorso', (o, p) => {
      o('#fffaf0', 0, 0.26, 0.05, 0.22, 0.26, 0.18, 0, 0, 0, 0.04);
      o('#588582', -0.10, 0.24, -0.01, 0.19, 0.28, 0.21, 0, 0.1, 0.03, 0.07);
      o('#588582', 0.10, 0.24, -0.01, 0.19, 0.28, 0.21, 0, -0.1, -0.03, 0.07);
      o('#476e6b', 0, 0.24, -0.08, 0.24, 0.27, 0.18, 0, 0, 0, 0.06);
      for (let i = 0; i < 4; i++) {
        o('#e2bd82', 0, 0.39 - i * 0.105, 0.21, 0.075, 0.018, 0.018, 0, 0, 0, 0.12);
      }
      o('#fff9ec', -0.20, 0.36, 0.05, 0.075, 0.18, 0.11, 0.1, 0.1, 0.2, 0.05);
      o('#9ebdb9', -0.205, 0.25, 0.12, 0.068, 0.018, 0.04, 0, 0, 0.15, 0.05);
      p(new T.CylinderGeometry(0.085, 0.075, 0.24, 12), '#588582', -0.29, 0.30, 0, 1, 1, 1, 0, 0, 0.55, 0.07);
      o('#f2b890', -0.34, 0.16, 0.03, 0.068, 0.068, 0.068, 0, 0, 0, 0.06);
    });

    const thumbMesh = sculpt('marketVendorThumbArm', (o, p) => {
      p(new T.CylinderGeometry(0.085, 0.075, 0.22, 12), '#588582', 0.05, -0.04, 0.02, 1, 1, 1, 0.3, 0, -0.52, 0.07);
      p(new T.CylinderGeometry(0.065, 0.062, 0.18, 12), '#f2b890', 0.15, 0.04, 0.10, 1, 1, 1, -0.4, 0, -0.22, 0.06);
      o('#f6bf97', 0.18, 0.13, 0.14, 0.072, 0.072, 0.068, 0, 0, 0, 0.06);
      o('#f6bf97', 0.16, 0.22, 0.14, 0.032, 0.068, 0.032, 0, 0, 0.14, 0.08);
    });
    thumbArm.add(thumbMesh);
    thumbArm.position.set(0.24, 0.36, 0.02);

    const headMesh = sculpt('marketVendorHead', (o) => {
      o('#f3ba92', 0, 0.31, 0, 0.33, 0.315, 0.305, 0, 0, 0, 0.06);
      for (const s of [-1, 1]) {
        o('#eaa97f', s * 0.32, 0.29, -0.02, 0.068, 0.088, 0.05, 0, 0, s * 0.1, 0.05);
        o('#f28b79', s * 0.18, 0.23, 0.24, 0.076, 0.048, 0.028, 0.1, s * 0.5, 0, 0.04);
        o('#f2f4f7', s * 0.125, 0.405, 0.265, 0.078, 0.032, 0.032, 0, s * 0.2, -s * 0.16, 0.06);
        o('#381d18', s * 0.12, 0.33, 0.285, 0.048, 0.026, 0.02, 0, s * 0.22, 0, 0.2);
      }
      o('#e99e75', 0, 0.26, 0.31, 0.068, 0.05, 0.048, 0, 0, 0, 0.08);
      o('#a62f26', 0, 0.155, 0.275, 0.095, 0.055, 0.035, 0.1, 0, 0, 0.08);
      o('#fffdf8', 0, 0.175, 0.292, 0.08, 0.022, 0.022, 0, 0, 0, 0.12);
      o('#eef1f6', -0.06, 0.215, 0.295, 0.078, 0.034, 0.032, 0, 0.15, 0.25, 0.08);
      o('#eef1f6', 0.06, 0.215, 0.295, 0.078, 0.034, 0.032, 0, -0.15, -0.25, 0.08);
      o('#e8ecf2', 0, 0.06, 0.265, 0.045, 0.048, 0.032, 0.2, 0, 0, 0.08);
      o('#ced4df', 0, 0.44, -0.06, 0.355, 0.255, 0.31, -0.12, 0, 0, 0.12);
      for (const s of [-1, 1]) {
        o('#dbe0e9', s * 0.31, 0.41, 0.03, 0.10, 0.12, 0.13, 0, 0, s * 0.25, 0.12);
      }
      o('#e4e8f0', 0, 0.56, 0.06, 0.24, 0.11, 0.18, 0.15, 0, 0, 0.14);
    });
    head.add(headMesh);
    head.position.set(0, 0.45, 0);

    body.add(torsoMesh, thumbArm, head);
    body.position.set(0, 0.37, 0);
    root.add(lowerMesh, body);

    const ground = Toy.shadow(), contact = Toy.shadow();
    ground.rotation.x = contact.rotation.x = -PI / 2;
    return { root, body, head, thumbArm, ground, contact };
  }

  // Stall 1 Boss: 「乌龟赛跑」 Energetic Young Referee (red headband, red-and-white tracksuit jacket, silver whistle, checkered flag!)
  function turtleBoss() {
    const root = new T.Group();
    const body = new T.Group();
    const head = new T.Group();
    const waveArm = new T.Group();

    const lowerMesh = sculpt('marketTurtleBossLower', (o, p) => {
      for (const s of [-1, 1]) {
        p(new T.CylinderGeometry(0.11, 0.095, 0.34, 12), '#262b38', s * 0.12, 0.22, 0, 1, 1, 1, 0, 0, 0, 0.06);
        p(boxGeo(0.024, 0.28, 0.04), '#fff9ee', s * 0.22, 0.22, 0.01, 1, 1, 1, 0, 0, 0, 0.1);
        o('#dc2f26', s * 0.125, 0.068, 0.045, 0.094, 0.064, 0.148, 0, s * 0.14, 0, 0.18);
        o('#fff9ee', s * 0.125, 0.024, 0.045, 0.10, 0.025, 0.154, 0, s * 0.14, 0, 0.12);
      }
      o('#262b38', 0, 0.38, 0, 0.25, 0.13, 0.19, 0, 0, 0, 0.06);
    });

    const torsoMesh = sculpt('marketTurtleBossTorso', (o, p) => {
      // Crisp white tee under bright red-and-white athletic zip tracksuit jacket + silver whistle on black lanyard!
      o('#fffdf8', 0, 0.26, 0.06, 0.20, 0.25, 0.18, 0, 0, 0, 0.05);
      o('#d82b24', -0.115, 0.24, -0.01, 0.185, 0.28, 0.21, 0, 0.12, 0.03, 0.12);
      o('#d82b24', 0.115, 0.24, -0.01, 0.185, 0.28, 0.21, 0, -0.12, -0.03, 0.12);
      o('#b8221c', 0, 0.24, -0.08, 0.24, 0.27, 0.18, 0, 0, 0, 0.10);
      // Standing white-trimmed tracksuit collar + zipper edge lines
      p(new T.TorusGeometry(0.15, 0.032, 8, 20), '#d82b24', 0, 0.44, -0.01, 1.05, 0.85, 1.0, PI / 2, 0, 0, 0.12);
      for (const s of [-1, 1]) {
        p(boxGeo(0.032, 0.34, 0.03), '#fffaf2', s * 0.085, 0.25, 0.195, 1, 1, 1, 0, 0, 0, 0.14);
        // White athletic shoulder stripes
        p(boxGeo(0.11, 0.035, 0.09), '#fffaf2', s * 0.21, 0.43, 0.02, 1, 1, 1, 0, 0, -s * 0.26, 0.14);
      }
      // Black lanyard + gleaming silver referee whistle on chest
      p(new T.CylinderGeometry(0.012, 0.012, 0.25, 6), '#24242a', -0.045, 0.34, 0.20, 1, 1, 1, 0.15, 0, -0.28, 0.16);
      p(new T.CylinderGeometry(0.012, 0.012, 0.25, 6), '#24242a', 0.045, 0.34, 0.20, 1, 1, 1, 0.15, 0, 0.28, 0.16);
      o('#d8e2ec', 0, 0.21, 0.235, 0.044, 0.034, 0.068, 0, 0, 0, 0.58);
      // Right tracksuit sleeve with white stripe
      p(new T.CylinderGeometry(0.084, 0.074, 0.24, 10), '#d82b24', 0.28, 0.30, 0.01, 1, 1, 1, 0, 0, -0.56, 0.12);
      p(new T.CylinderGeometry(0.078, 0.078, 0.04, 10), '#fffaf2', 0.32, 0.21, 0.03, 1, 1, 1, 0, 0, -0.56, 0.14);
      o('#f4bd95', 0.34, 0.16, 0.05, 0.068, 0.068, 0.068, 0, 0, 0, 0.06);
    });

    const waveMesh = sculpt('marketTurtleBossArm', (o, p) => {
      p(new T.CylinderGeometry(0.082, 0.072, 0.22, 10), '#d82b24', -0.05, -0.03, 0.02, 1, 1, 1, 0.25, 0, 0.55, 0.12);
      p(new T.CylinderGeometry(0.076, 0.076, 0.04, 10), '#fffaf2', -0.11, 0.02, 0.06, 1, 1, 1, 0.25, 0, 0.55, 0.14);
      p(new T.CylinderGeometry(0.064, 0.06, 0.18, 10), '#f4bd95', -0.15, 0.06, 0.09, 1, 1, 1, -0.35, 0, 0.22, 0.06);
      o('#f6c29b', -0.18, 0.15, 0.13, 0.07, 0.07, 0.066, 0, 0, 0, 0.06);
      // Checkered racing starter flag held outward in his left hand!
      p(new T.CylinderGeometry(0.018, 0.02, 0.72, 8), '#c76e24', -0.21, 0.38, 0.15, 1, 1, 1, 0, 0, 0.14, 0.24);
      o('#ffd448', -0.26, 0.74, 0.15, 0.04, 0.04, 0.04, 0, 0, 0, 0.5);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          p(boxGeo(0.13, 0.125, 0.03), (r + c) % 2 === 0 ? '#fffcf0' : '#26222c',
            -0.31 - c * 0.125, 0.63 - r * 0.12 - c * 0.018, 0.15, 1, 1, 1, 0, 0, 0.14, 0.22);
        }
      }
    });
    waveArm.add(waveMesh);
    waveArm.position.set(-0.24, 0.36, 0.02);

    const headMesh = sculpt('marketTurtleBossHead', (o, p) => {
      o('#f5be96', 0, 0.31, 0, 0.32, 0.305, 0.30, 0, 0, 0, 0.06);
      for (const s of [-1, 1]) {
        o('#ebb086', s * 0.31, 0.29, -0.02, 0.062, 0.08, 0.045, 0, 0, s * 0.1, 0.05);
        o('#ff917e', s * 0.18, 0.22, 0.24, 0.07, 0.042, 0.024, 0.1, s * 0.5, 0, 0.04);
        o('#2b1d17', s * 0.12, 0.38, 0.265, 0.072, 0.026, 0.024, 0, s * 0.2, -s * 0.14, 0.08);
        o('#261513', s * 0.115, 0.31, 0.285, 0.042, 0.042, 0.024, 0, s * 0.22, 0, 0.24);
        o('#ffffff', s * 0.115 - 0.012, 0.326, 0.302, 0.014, 0.015, 0.01, 0, 0, 0, 0.32);
      }
      o('#eba078', 0, 0.255, 0.305, 0.052, 0.038, 0.038, 0, 0, 0, 0.08);
      o('#b83424', 0, 0.155, 0.275, 0.092, 0.052, 0.032, 0.1, 0, 0, 0.08);
      o('#fffdf8', 0, 0.175, 0.292, 0.08, 0.024, 0.022, 0, 0, 0, 0.12);
      // Spiky dark hair + bright red athletic headband with trailing tie tails!
      o('#261e1b', 0, 0.42, -0.05, 0.34, 0.27, 0.315, -0.1, 0, 0, 0.14);
      o('#352a26', -0.12, 0.57, 0.08, 0.14, 0.11, 0.12, 0.1, 0.2, 0.35, 0.16);
      o('#352a26', 0.12, 0.58, 0.07, 0.14, 0.12, 0.12, 0.1, -0.2, -0.35, 0.16);
      o('#2c221f', 0.0, 0.61, 0.12, 0.13, 0.11, 0.11, 0.2, 0, 0.08, 0.16);
      p(new T.TorusGeometry(0.312, 0.054, 10, 26), '#e02b24', 0, 0.455, 0.015, 1.0, 0.96, 1.0, PI / 2 + 0.14, 0, 0, 0.18);
      // Fluttering red headband tie tails behind right ear
      o('#e02b24', 0.34, 0.43, -0.08, 0.11, 0.036, 0.034, 0, -0.25, -0.45, 0.18);
      o('#c8221c', 0.32, 0.36, -0.12, 0.10, 0.034, 0.032, 0, -0.3, -0.82, 0.18);
    });
    head.add(headMesh);
    head.position.set(0, 0.45, 0);

    body.add(torsoMesh, waveArm, head);
    body.position.set(0, 0.37, 0);
    root.add(lowerMesh, body);

    const ground = Toy.shadow();
    ground.rotation.x = -PI / 2;
    return { root, body, head, thumbArm: waveArm, ground };
  }

  // Stall 3 Boss: 「刮刮乐」 Warm Jiangnan Shopkeeper (cream floral blouse, terracotta pinafore apron, flower-bun hair!)
  function lotteryBoss() {
    const root = new T.Group();
    const body = new T.Group();
    const head = new T.Group();
    const waveArm = new T.Group();

    const lowerMesh = sculpt('marketLotteryBossLower', (o, p) => {
      // Terracotta apron skirt over cream trousers + warm chestnut shoes
      p(new T.CylinderGeometry(0.22, 0.30, 0.28, 14), '#b45034', 0, 0.30, 0, 1, 1, 1, 0, 0, 0, 0.10);
      for (const s of [-1, 1]) {
        p(new T.CylinderGeometry(0.08, 0.072, 0.18, 10), '#efe2cc', s * 0.11, 0.13, 0, 1, 1, 1, 0, 0, 0, 0.06);
        o('#8a5234', s * 0.115, 0.052, 0.04, 0.086, 0.05, 0.132, 0, s * 0.12, 0, 0.14);
      }
    });

    const torsoMesh = sculpt('marketLotteryBossTorso', (o, p) => {
      // Cream floral blouse under warm terracotta/rust-brown pinafore apron with straps & front pocket!
      o('#f6e7cf', 0, 0.25, 0, 0.23, 0.26, 0.185, 0, 0, 0, 0.06);
      // Terracotta apron bib, straps & stitched pocket
      p(boxGeo(0.32, 0.38, 0.12), '#b85336', 0, 0.21, 0.13, 1, 1, 1, 0, 0, 0, 0.12);
      p(boxGeo(0.20, 0.13, 0.04), '#9e4128', 0, 0.13, 0.20, 1, 1, 1, 0, 0, 0, 0.12);
      for (const s of [-1, 1]) {
        p(boxGeo(0.055, 0.24, 0.18), '#b85336', s * 0.13, 0.39, 0.04, 1, 1, 1, 0.1, 0, -s * 0.08, 0.12);
        o('#f2d6a2', s * 0.125, 0.34, 0.195, 0.022, 0.022, 0.018, 0, 0, 0, 0.3);
      }
      // Cream puff-sleeve left arm with subtle coral blossom dots
      o('#f6e7cf', -0.25, 0.34, 0.01, 0.11, 0.11, 0.10, 0, 0, 0, 0.08);
      o('#eba39a', -0.32, 0.34, 0.06, 0.026, 0.026, 0.022, 0, 0, 0, 0.1);
      p(new T.CylinderGeometry(0.06, 0.056, 0.19, 10), '#ffd2b4', -0.30, 0.20, 0.04, 1, 1, 1, 0.1, 0, 0.36, 0.06);
    });

    const waveMesh = sculpt('marketLotteryBossArm', (o, p) => {
      o('#f6e7cf', 0.03, 0.0, 0.01, 0.105, 0.105, 0.095, 0, 0, 0, 0.08);
      p(new T.CylinderGeometry(0.06, 0.056, 0.19, 10), '#ffd2b4', 0.12, 0.05, 0.08, 1, 1, 1, -0.35, 0, -0.45, 0.06);
      o('#ffd2b4', 0.17, 0.13, 0.12, 0.066, 0.066, 0.064, 0, 0, 0, 0.06);
      // Fanned trio of red-and-gold scratch-off tickets layered cleanly in depth (zero z-clipping!)
      for (const [rz, dx, dy, dz, col] of [
        [0.30, -0.075, -0.01, 0.125, '#e6331e'],
        [0.03, 0.005, 0.015, 0.152, '#ffbe28'],
        [-0.24, 0.085, -0.005, 0.179, '#cf2018']
      ]) {
        p(boxGeo(0.165, 0.245, 0.015), col, 0.21 + dx, 0.29 + dy, dz, 1, 1, 1, -0.08, 0, rz, 0.3);
        p(boxGeo(0.105, 0.095, 0.006), '#e6ebf2', 0.21 + dx, 0.275 + dy, dz + 0.010, 1, 1, 1, -0.08, 0, rz, 0.45);
      }
    });
    waveArm.add(waveMesh);
    waveArm.position.set(0.24, 0.35, 0.02);

    const headMesh = sculpt('marketLotteryBossHead', (o) => {
      o('#ffd1b2', 0, 0.31, 0, 0.315, 0.30, 0.295, 0, 0, 0, 0.06);
      for (const s of [-1, 1]) {
        o('#f7bd9a', s * 0.305, 0.285, -0.02, 0.058, 0.072, 0.042, 0, 0, s * 0.1, 0.05);
        o('#ff948e', s * 0.18, 0.22, 0.235, 0.068, 0.04, 0.022, 0.1, s * 0.5, 0, 0.04);
        o('#321916', s * 0.112, 0.315, 0.28, 0.042, 0.048, 0.024, 0, s * 0.22, 0, 0.24);
        o('#ffffff', s * 0.112 - 0.012, 0.332, 0.297, 0.014, 0.016, 0.01, 0, 0, 0, 0.32);
      }
      o('#e25a4e', 0, 0.165, 0.278, 0.062, 0.032, 0.022, 0.1, 0, 0, 0.14);
      // Dark hair gathered into a warm romantic updo bun + pink peach-blossom flower pin!
      o('#35221a', 0, 0.39, -0.05, 0.345, 0.28, 0.325, -0.1, 0, 0, 0.14);
      o('#422a20', -0.11, 0.49, 0.16, 0.145, 0.095, 0.12, 0.18, 0.2, 0.28, 0.14);
      o('#422a20', 0.11, 0.49, 0.16, 0.145, 0.095, 0.12, 0.18, -0.2, -0.28, 0.14);
      o('#35221a', 0.04, 0.65, -0.06, 0.18, 0.14, 0.17, -0.1, 0, -0.12, 0.14);
      for (const s of [-1, 1]) {
        o('#3c261d', s * 0.285, 0.27, 0.06, 0.06, 0.14, 0.07, 0.08, 0, s * 0.16, 0.14);
      }
      // Pink peach-blossom ornament on left side of updo bun
      o('#ff9ab4', -0.22, 0.56, 0.11, 0.068, 0.068, 0.045, 0, 0.35, 0.25, 0.24);
      o('#ffb8cc', -0.27, 0.50, 0.14, 0.052, 0.052, 0.04, 0, 0.4, 0.15, 0.24);
      o('#ffe066', -0.22, 0.56, 0.145, 0.028, 0.028, 0.024, 0, 0, 0, 0.38);
      o('#6ba85e', -0.17, 0.60, 0.11, 0.044, 0.024, 0.022, 0, 0, 0.5, 0.16);
    });
    head.add(headMesh);
    head.position.set(0, 0.45, 0);

    body.add(torsoMesh, waveArm, head);
    body.position.set(0, 0.37, 0);
    root.add(lowerMesh, body);

    const ground = Toy.shadow();
    ground.rotation.x = -PI / 2;
    return { root, body, head, thumbArm: waveArm, ground };
  }

  // Stall 4 Boss: 「抓娃娃」 Bubbly Sporty Arcade Girl (pink star visor, pink-and-white zip jacket, high ponytail, mini pink bear!)
  function clawBoss() {
    const root = new T.Group();
    const body = new T.Group();
    const head = new T.Group();
    const waveArm = new T.Group();

    const lowerMesh = sculpt('marketClawBossLower', (o, p) => {
      // Crisp white pleated tennis skirt + white socks + pink sporty sneakers
      p(new T.CylinderGeometry(0.21, 0.31, 0.26, 14), '#f2f5f9', 0, 0.29, 0, 1, 1, 1, 0, 0, 0, 0.12);
      p(new T.CylinderGeometry(0.315, 0.32, 0.032, 14), '#ff78a0', 0, 0.17, 0, 1, 1, 1, 0, 0, 0, 0.16);
      for (const s of [-1, 1]) {
        p(new T.CylinderGeometry(0.064, 0.058, 0.18, 10), '#fffaf2', s * 0.11, 0.12, 0, 1, 1, 1, 0, 0, 0, 0.08);
        o('#ff6e98', s * 0.115, 0.052, 0.04, 0.084, 0.052, 0.132, 0, s * 0.12, 0, 0.22);
        o('#fffaf2', s * 0.115, 0.02, 0.04, 0.09, 0.022, 0.138, 0, s * 0.12, 0, 0.12);
      }
    });

    const torsoMesh = sculpt('marketClawBossTorso', (o, p) => {
      // Pink-and-white sporty zip jacket (white center chest panel, pink side panels & sleeves, yellow star patch!)
      o('#fffaf2', 0, 0.25, 0.04, 0.20, 0.26, 0.18, 0, 0, 0, 0.08);
      o('#ff739b', -0.115, 0.24, -0.01, 0.18, 0.27, 0.20, 0, 0.12, 0.03, 0.14);
      o('#ff739b', 0.115, 0.24, -0.01, 0.18, 0.27, 0.20, 0, -0.12, -0.03, 0.14);
      o('#ef5d88', 0, 0.24, -0.08, 0.23, 0.27, 0.18, 0, 0, 0, 0.12);
      p(new T.TorusGeometry(0.145, 0.034, 8, 20), '#ff739b', 0, 0.44, -0.01, 1.05, 0.85, 1.0, PI / 2, 0, 0, 0.14);
      p(boxGeo(0.022, 0.34, 0.025), '#f3b7c8', 0, 0.24, 0.215, 1, 1, 1, 0, 0, 0, 0.2);
      // Yellow star patch on left chest
      o('#ffd844', 0.125, 0.28, 0.195, 0.056, 0.056, 0.024, 0, -0.18, 0.15, 0.4);
      // Left sporty pink sleeve with white cuff
      p(new T.CylinderGeometry(0.082, 0.072, 0.24, 10), '#ff739b', -0.27, 0.30, 0.01, 1, 1, 1, 0, 0, 0.52, 0.14);
      p(new T.CylinderGeometry(0.076, 0.076, 0.04, 10), '#fffaf2', -0.32, 0.21, 0.02, 1, 1, 1, 0, 0, 0.52, 0.12);
      o('#ffd2b5', -0.34, 0.16, 0.04, 0.064, 0.064, 0.064, 0, 0, 0, 0.06);
    });

    const waveMesh = sculpt('marketClawBossArm', (o, p) => {
      p(new T.CylinderGeometry(0.08, 0.072, 0.21, 10), '#ff739b', 0.05, -0.02, 0.02, 1, 1, 1, 0.25, 0, -0.52, 0.14);
      p(new T.CylinderGeometry(0.075, 0.075, 0.04, 10), '#fffaf2', 0.12, 0.04, 0.07, 1, 1, 1, -0.25, 0, -0.38, 0.12);
      o('#ffd2b5', 0.17, 0.12, 0.12, 0.066, 0.066, 0.064, 0, 0, 0, 0.06);
      // Cute mini strawberry-pink plush bear held up in her hand!
      o('#ffa1bb', 0.20, 0.20, 0.16, 0.12, 0.12, 0.105, 0, 0, -0.1, 0.12);
      o('#ffa1bb', 0.21, 0.34, 0.16, 0.115, 0.105, 0.105, 0, 0, -0.1, 0.12);
      o('#ffdbe5', 0.20, 0.20, 0.24, 0.065, 0.065, 0.04, 0, 0, 0, 0.08);
      for (const s of [-1, 1]) {
        o('#ff8eb0', 0.21 + s * 0.085, 0.43, 0.15, 0.044, 0.044, 0.036, 0, 0, 0, 0.12);
        o('#2f191d', 0.21 + s * 0.042, 0.35, 0.255, 0.016, 0.02, 0.012, 0, 0, 0, 0.24);
      }
      o('#26c8c0', 0.21, 0.26, 0.24, 0.055, 0.025, 0.024, 0, 0, 0, 0.24);
    });
    waveArm.add(waveMesh);
    waveArm.position.set(0.24, 0.35, 0.02);

    const headMesh = sculpt('marketClawBossHead', (o, p) => {
      o('#ffd4b8', 0, 0.31, 0, 0.315, 0.295, 0.29, 0, 0, 0, 0.06);
      for (const s of [-1, 1]) {
        o('#ff99aa', s * 0.18, 0.22, 0.23, 0.072, 0.042, 0.022, 0.1, s * 0.5, 0, 0.04);
        o('#321922', s * 0.115, 0.31, 0.275, 0.046, 0.054, 0.024, 0, s * 0.22, 0, 0.26);
        o('#ffffff', s * 0.115 - 0.014, 0.33, 0.295, 0.016, 0.018, 0.01, 0, 0, 0, 0.34);
      }
      o('#e55c6e', 0, 0.165, 0.272, 0.056, 0.03, 0.022, 0.1, 0, 0, 0.14);
      // Warm wavy brown hair + high fluffy ponytail + bright pink star sun visor!
      o('#6c422c', 0, 0.39, -0.04, 0.34, 0.27, 0.315, -0.1, 0, 0, 0.16);
      o('#7d4e34', -0.11, 0.48, 0.16, 0.14, 0.085, 0.11, 0.2, 0.2, 0.28, 0.16);
      o('#7d4e34', 0.11, 0.48, 0.16, 0.14, 0.085, 0.11, 0.2, -0.2, -0.28, 0.16);
      // High bouncy wavy ponytail cascading down back-left
      o('#6c422c', -0.24, 0.54, -0.16, 0.14, 0.19, 0.14, -0.22, 0, 0.38, 0.16);
      o('#7a4b32', -0.30, 0.35, -0.15, 0.12, 0.17, 0.12, -0.1, 0, 0.22, 0.16);
      // Bright pink sun visor band + visor brim + yellow star badge!
      p(new T.TorusGeometry(0.32, 0.058, 10, 26), '#ff6c96', 0, 0.47, 0.02, 1.0, 0.96, 1.0, PI / 2 + 0.16, 0, 0, 0.22);
      p(boxGeo(0.46, 0.048, 0.26), '#ff6c96', 0, 0.44, 0.28, 1, 1, 1, 0.14, 0, 0, 0.26);
      o('#ffd844', -0.10, 0.51, 0.31, 0.045, 0.045, 0.024, 0, 0.22, 0.15, 0.45);
    });
    head.add(headMesh);
    head.position.set(0, 0.45, 0);

    body.add(torsoMesh, waveArm, head);
    body.position.set(0, 0.37, 0);
    root.add(lowerMesh, body);

    const ground = Toy.shadow();
    ground.rotation.x = -PI / 2;
    return { root, body, head, thumbArm: waveArm, ground };
  }

  // Stall 5 Boss: 「开盲盒」 Relaxed Designer-Toy Curator (olive-cream striped tee, dark denim overalls, wavy hair & round glasses!)
  function blindBoss() {
    const root = new T.Group();
    const body = new T.Group();
    const head = new T.Group();
    const waveArm = new T.Group();

    const lowerMesh = sculpt('marketBlindBossLower', (o, p) => {
      for (const s of [-1, 1]) {
        p(new T.CylinderGeometry(0.11, 0.095, 0.34, 12), '#33425c', s * 0.12, 0.22, 0, 1, 1, 1, 0, 0, 0, 0.08);
        o('#f7f2e6', s * 0.125, 0.064, 0.045, 0.092, 0.060, 0.144, 0, s * 0.14, 0, 0.18);
        o('#dcd3bf', s * 0.125, 0.022, 0.045, 0.098, 0.024, 0.150, 0, s * 0.14, 0, 0.10);
      }
      o('#33425c', 0, 0.38, 0, 0.25, 0.13, 0.19, 0, 0, 0, 0.08);
    });

    const torsoMesh = sculpt('marketBlindBossTorso', (o, p) => {
      // Olive-green & cream horizontal striped tee under dark indigo denim overalls!
      o('#f0ead8', 0, 0.25, 0, 0.235, 0.265, 0.19, 0, 0, 0, 0.06);
      for (const sy of [0.16, 0.27, 0.38]) {
        p(new T.CylinderGeometry(0.225, 0.225, 0.055, 16), '#667452', 0, sy, 0, 1.05, 1, 0.85, 0, 0, 0, 0.07);
      }
      // Dark indigo denim overalls bib, shoulder straps, brass buttons & chest pocket
      p(boxGeo(0.32, 0.34, 0.12), '#364662', 0, 0.19, 0.135, 1, 1, 1, 0, 0, 0, 0.10);
      p(boxGeo(0.18, 0.11, 0.04), '#2a374e', 0, 0.21, 0.20, 1, 1, 1, 0, 0, 0, 0.12);
      for (const s of [-1, 1]) {
        p(boxGeo(0.056, 0.24, 0.18), '#364662', s * 0.13, 0.38, 0.04, 1, 1, 1, 0.1, 0, -s * 0.06, 0.10);
        o('#e5b954', s * 0.125, 0.32, 0.20, 0.024, 0.024, 0.018, 0, 0, 0, 0.45);
      }
      // Left striped short sleeve + warm forearm
      p(new T.CylinderGeometry(0.084, 0.078, 0.15, 10), '#667452', -0.26, 0.34, 0.01, 1, 1, 1, 0, 0, 0.54, 0.08);
      p(new T.CylinderGeometry(0.082, 0.080, 0.045, 10), '#f0ead8', -0.29, 0.29, 0.01, 1, 1, 1, 0, 0, 0.54, 0.06);
      p(new T.CylinderGeometry(0.062, 0.058, 0.14, 10), '#ffcfb0', -0.34, 0.20, 0.03, 1, 1, 1, 0, 0, 0.38, 0.06);
    });

    const waveMesh = sculpt('marketBlindBossArm', (o, p) => {
      p(new T.CylinderGeometry(0.082, 0.076, 0.15, 10), '#667452', 0.04, -0.02, 0.02, 1, 1, 1, 0.25, 0, -0.55, 0.08);
      p(new T.CylinderGeometry(0.080, 0.078, 0.042, 10), '#f0ead8', 0.08, 0.01, 0.04, 1, 1, 1, 0.25, 0, -0.55, 0.06);
      p(new T.CylinderGeometry(0.062, 0.058, 0.15, 10), '#ffcfb0', 0.14, 0.07, 0.09, 1, 1, 1, -0.3, 0, -0.3, 0.06);
      o('#ffcfb0', 0.17, 0.14, 0.12, 0.066, 0.066, 0.064, 0, 0, 0, 0.06);
      // Illustrated sunny-yellow animal blind-box carton (matching cartons.png!) held up!
      p(boxGeo(0.22, 0.31, 0.16), '#f4d168', 0.22, 0.32, 0.15, 1, 1, 1, 0.06, 0.24, -0.12, 0.22);
      p(boxGeo(0.23, 0.075, 0.17), '#d9482e', 0.22, 0.45, 0.15, 1, 1, 1, 0.06, 0.24, -0.12, 0.24);
      p(boxGeo(0.16, 0.16, 0.02), '#fff7df', 0.24, 0.31, 0.23, 1, 1, 1, 0.06, 0.24, -0.12, 0.14);
      o('#ff8b38', 0.24, 0.31, 0.245, 0.048, 0.048, 0.018, 0, 0.24, 0, 0.24);
    });
    waveArm.add(waveMesh);
    waveArm.position.set(0.24, 0.36, 0.02);

    const headMesh = sculpt('marketBlindBossHead', (o, p) => {
      o('#ffcfb0', 0, 0.31, 0, 0.315, 0.30, 0.295, 0, 0, 0, 0.06);
      for (const s of [-1, 1]) {
        o('#f4b994', s * 0.305, 0.29, -0.02, 0.06, 0.075, 0.044, 0, 0, s * 0.1, 0.05);
        o('#ff9484', s * 0.18, 0.22, 0.23, 0.066, 0.038, 0.022, 0.1, s * 0.5, 0, 0.04);
        o('#2b1a2e', s * 0.115, 0.31, 0.278, 0.042, 0.048, 0.024, 0, s * 0.22, 0, 0.24);
        o('#ffffff', s * 0.115 - 0.012, 0.328, 0.296, 0.014, 0.016, 0.01, 0, 0, 0, 0.32);
        // Thin round dark-metal frames matching blindBoss.png!
        p(new T.TorusGeometry(0.088, 0.012, 8, 18), '#3e3842', s * 0.115, 0.31, 0.292, 1, 1, 0.7, 0, s * 0.18, 0, 0.45);
      }
      p(boxGeo(0.06, 0.016, 0.016), '#3e3842', 0, 0.315, 0.305, 1, 1, 1, 0, 0, 0, 0.45);
      o('#c84c38', 0, 0.165, 0.275, 0.062, 0.03, 0.022, 0.1, 0, 0, 0.1);
      // Fluffy wavy dark hair with soft volume & curly bangs
      o('#262028', 0, 0.40, -0.04, 0.36, 0.29, 0.33, -0.1, 0, 0, 0.14);
      o('#342c36', -0.13, 0.51, 0.16, 0.16, 0.105, 0.13, 0.2, 0.2, 0.32, 0.14);
      o('#342c36', 0.14, 0.51, 0.15, 0.155, 0.105, 0.125, 0.2, -0.2, -0.32, 0.14);
      o('#2d2630', 0.01, 0.64, 0.02, 0.28, 0.12, 0.26, -0.05, 0, 0.08, 0.14);
    });
    head.add(headMesh);
    head.position.set(0, 0.45, 0);

    body.add(torsoMesh, waveArm, head);
    body.position.set(0, 0.37, 0);
    root.add(lowerMesh, body);

    const ground = Toy.shadow();
    ground.rotation.x = -PI / 2;
    return { root, body, head, thumbArm: waveArm, ground };
  }

  function tree(kind = 'peach') {
    const isPeach = kind === 'peach';
    return sculpt('marketTree_' + kind, (o, p) => {
      p(new T.CylinderGeometry(0.22, 0.34, 1.9, 12), '#7e4825', 0, 0.92, 0, 1, 1, 1, 0.04, 0, -0.05, 0.08);
      p(new T.CylinderGeometry(0.14, 0.22, 1.2, 10), '#8b512a', -0.35, 1.95, 0.1, 1, 1, 1, 0.1, 0, 0.48, 0.08);
      p(new T.CylinderGeometry(0.13, 0.20, 1.15, 10), '#8b512a', 0.38, 1.9, -0.08, 1, 1, 1, -0.1, 0, -0.52, 0.08);
      o('#6d3c1e', 0, 0.12, 0, 0.44, 0.16, 0.42, 0, 0, 0, 0.06);

      const puffs = isPeach
        ? [
            [0, 3.0, 0, 0.78, 0.64, 0.76, '#ffa8be'],
            [-0.78, 2.74, 0.22, 0.64, 0.54, 0.62, '#ff92ae'],
            [0.80, 2.72, 0.18, 0.66, 0.54, 0.64, '#ffb6ca'],
            [-0.42, 3.36, 0.30, 0.60, 0.48, 0.56, '#ffc8d7'],
            [0.46, 3.34, -0.18, 0.62, 0.50, 0.58, '#ff9eb7'],
            [0.04, 2.66, 0.68, 0.58, 0.46, 0.54, '#ffbfd1'],
            [-0.18, 2.74, -0.66, 0.62, 0.48, 0.58, '#f07c9b'],
            [-1.02, 2.38, -0.18, 0.52, 0.42, 0.50, '#f48aa6'],
            [0.98, 2.36, -0.15, 0.52, 0.42, 0.50, '#ff9cb5'],
            [-0.65, 3.12, -0.35, 0.50, 0.42, 0.48, '#ffb2c6'],
            [0.68, 3.10, 0.42, 0.48, 0.40, 0.46, '#ffd2df'],
            [-0.08, 3.55, 0.04, 0.48, 0.38, 0.46, '#ffd7e2'],
            [-0.50, 2.24, 0.46, 0.34, 0.24, 0.32, '#6bc047'],
            [0.54, 2.22, 0.44, 0.34, 0.24, 0.32, '#7ad04f']
          ]
        : [
            [0, 3.08, 0, 0.84, 0.66, 0.80, '#79cf48'],
            [-0.82, 2.76, 0.20, 0.68, 0.56, 0.66, '#62b83e'],
            [0.82, 2.76, 0.16, 0.70, 0.56, 0.68, '#86db4e'],
            [-0.44, 3.44, 0.28, 0.62, 0.50, 0.58, '#a4e55c'],
            [0.48, 3.40, -0.18, 0.64, 0.50, 0.60, '#75cb45'],
            [0.06, 2.68, 0.70, 0.60, 0.48, 0.56, '#8ad952'],
            [-0.15, 2.74, -0.68, 0.64, 0.50, 0.62, '#50a236'],
            [-1.02, 2.38, -0.20, 0.54, 0.44, 0.52, '#53a537'],
            [0.98, 2.36, -0.18, 0.54, 0.44, 0.52, '#6cc142'],
            [-0.64, 3.16, -0.32, 0.52, 0.42, 0.50, '#88da51'],
            [0.66, 3.14, 0.38, 0.50, 0.42, 0.48, '#a8e862'],
            [-0.04, 3.62, 0.04, 0.50, 0.40, 0.48, '#b5ee6d']
          ];
      for (const [x, y, z, rx, ry, rz, col] of puffs) {
        o(col, x, y, z, rx, ry, rz, 0, 0, 0, 0.08, v => 0.82 + 0.22 * Math.max(-0.5, v.y));
      }
      // Small sprays break up the round silhouette of the flowering canopy.
      for(let i=0;i<43;i++) {
        const a=i*2.39996, t=Math.sqrt((i+.45)/43);
        const x=1.42*Math.cos(a)*t, y=3.09+.71*Math.sin(a)*t;
        const z=1.11-.65*t*t;
        const color=isPeach ? (i%3?'#ffd6ce':'#fff2dc') : (i%3?'#c4e75f':'#9adb61');
        o(color,x,y,z,.092,.053,.078,-.42,0,Math.sin(a)*.85,.10);
        if (isPeach && i%2===0) o('#ffcf47',x,y+.032,z+.049,.04,.04,.04);
      }
    });
  }

  function lantern() {
    const root = new T.Group();
    const swing = sculpt('marketLantern', (o, p) => {
      p(new T.CylinderGeometry(0.016, 0.016, 0.24, 8), '#ffd04c', 0, -0.12, 0, 1, 1, 1, 0, 0, 0, 0.4);
      p(new T.CylinderGeometry(0.11, 0.12, 0.06, 14), '#ffba2e', 0, -0.24, 0, 1, 1, 1, 0, 0, 0, 0.42);
      o('#ef321a', 0, -0.44, 0, 0.25, 0.21, 0.25, 0, 0, 0, 0.32, v => 1.04 - 0.16 * Math.abs(v.y));
      o('#ff7c2c', 0, -0.44, 0.15, 0.14, 0.13, 0.12, 0, 0, 0, 0.28);
      p(new T.CylinderGeometry(0.105, 0.095, 0.055, 14), '#ffba2e', 0, -0.64, 0, 1, 1, 1, 0, 0, 0, 0.42);
      o('#ffd44e', 0, -0.71, 0, 0.045, 0.045, 0.045, 0, 0, 0, 0.45);
      p(new T.CylinderGeometry(0.032, 0.068, 0.20, 10), '#d92214', 0, -0.84, 0, 1, 1, 1, 0, 0, 0, 0.12);
    });
    root.add(swing);
    return { root, swing };
  }

  function lanternPost(side = 1) {
    const group = new T.Group();
    const post = sculpt('marketLanternPost_' + side, (o, p) => {
      p(new T.CylinderGeometry(0.24, 0.28, 0.26, 12), '#9c8f83', 0, 0.13, 0, 1, 1, 1, 0, 0, 0, 0.08);
      p(new T.CylinderGeometry(0.10, 0.125, 3.05, 12), '#9b4b1c', 0, 1.72, 0, 1, 1, 1, 0, 0, 0, 0.2);
      p(new T.CylinderGeometry(0.135, 0.135, 0.09, 12), '#ffb842', 0, 0.34, 0, 1, 1, 1, 0, 0, 0, 0.38);
      p(new T.CylinderGeometry(0.13, 0.13, 0.09, 12), '#ffb842', 0, 3.16, 0, 1, 1, 1, 0, 0, 0, 0.38);
      o('#e8842c', 0, 3.30, 0, 0.145, 0.09, 0.145, 0, 0, 0, 0.26);
      o('#ffd45a', 0, 3.41, 0, 0.07, 0.07, 0.07, 0, 0, 0, 0.42);
      p(new T.CylinderGeometry(0.05, 0.055, 0.85, 10), '#b55c22', side * 0.42, 3.02, 0, 1, 1, 1, 0, 0, PI / 2, 0.2);
      o('#ffca4a', side * 0.82, 3.02, 0, 0.068, 0.068, 0.068, 0, 0, 0, 0.4);
    });
    const l = lantern();
    l.root.position.set(side * 0.72, 3.0, 0);
    group.add(post, l.root);
    return { root: group, lantern: l.swing };
  }

  function flowerPot(kind = 'marigold') {
    const isMarigold = kind === 'marigold';
    return sculpt('marketFlowerPot_' + kind, (o, p) => {
      p(new T.CylinderGeometry(0.32, 0.22, 0.42, 14), '#cc6634', 0, 0.21, 0, 1, 1, 1, 0, 0, 0, 0.14);
      p(new T.CylinderGeometry(0.36, 0.34, 0.09, 14), '#df7944', 0, 0.42, 0, 1, 1, 1, 0, 0, 0, 0.18);
      o('#5e3b24', 0, 0.44, 0, 0.29, 0.04, 0.29, 0, 0, 0, 0.04);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        o(i % 2 ? '#5cb844' : '#76cd4f', Math.cos(a) * 0.2, 0.56, Math.sin(a) * 0.2, 0.2, 0.16, 0.19, 0, 0, 0, 0.08);
      }
      const palette = isMarigold ? ['#ff9814', '#ffc72c', '#ff6e1e'] : ['#7bc4f2', '#ff9db8', '#a8d8ff'];
      for (let i = 0; i < 7; i++) {
        const a = i * 2.399;
        const r = i === 0 ? 0 : 0.18;
        o(palette[i % palette.length], Math.cos(a) * r, i === 0 ? 0.78 : 0.69, Math.sin(a) * r,
          0.115, 0.105, 0.115, 0, 0, 0, 0.16);
        o('#fff29e',Math.cos(a)*r,(i===0?.78:.69)+.084,Math.sin(a)*r+.058,.044,.033,.043);
        o(i%2?'#398454':'#93d148',Math.cos(a)*.297,.55,Math.sin(a)*.297,.075,.042,.156,
          .37,PI/2-a,.18,.05);
      }
    });
  }

  function scooter() {
    return sculpt('marketScooter', (o, p) => {
      for (const x of [-0.52, 0.52]) {
        p(new T.TorusGeometry(0.22, 0.085, 10, 20), '#353844', x, 0.29, 0, 1, 1, 1, 0, 0, 0, 0.12);
        p(new T.CylinderGeometry(0.14, 0.14, 0.12, 12), '#e8dec8', x, 0.29, 0, 1, 1, 1, PI / 2, 0, 0, 0.25);
      }
      o('#fff0c9', -0.35, 0.56, 0, 0.44, 0.25, 0.28, 0, 0, 0.1, 0.3);
      o('#f2d79c', 0.06, 0.34, 0, 0.42, 0.09, 0.24, 0, 0, 0, 0.2);
      o('#fff3d3', 0.44, 0.72, 0, 0.15, 0.40, 0.26, 0, 0, -0.22, 0.32);
      o('#a65220', -0.32, 0.80, 0, 0.36, 0.11, 0.22, 0, 0, 0.06, 0.18);
      p(new T.CylinderGeometry(0.055, 0.065, 0.42, 10), '#e5c683', 0.38, 1.08, 0, 1, 1, 1, 0, 0, -0.22, 0.28);
      p(new T.CylinderGeometry(0.032, 0.032, 0.66, 10), '#f5ead2', 0.35, 1.24, 0, 1, 1, 1, PI / 2, 0, 0, 0.35);
      o('#ffda6b', 0.51, 1.18, 0, 0.11, 0.11, 0.11, 0, 0, 0, 0.45);
      o('#fffce2', 0.58, 1.18, 0, 0.055, 0.085, 0.085, 0, 0, 0, 0.55);
      o('#ef3e22', -0.76, 0.62, 0, 0.06, 0.07, 0.07, 0, 0, 0, 0.4);
    });
  }

  function bench() {
    return sculpt('marketBench', (o, p) => {
      for (const s of [-1, 1]) {
        p(boxGeo(0.11, 0.44, 0.56), '#5a3622', s * 0.72, 0.22, 0, 1, 1, 1, 0, 0, 0, 0.15);
        p(boxGeo(0.10, 0.58, 0.10), '#5a3622', s * 0.72, 0.66, -0.25, 1, 1, 1, -0.18, 0, 0, 0.15);
      }
      for (const z of [-0.14, 0.02, 0.18]) {
        p(boxGeo(1.78, 0.075, 0.14), '#d88430', 0, 0.46, z, 1, 1, 1, 0, 0, 0, 0.2);
      }
      for (const [y, z] of [[0.72, -0.24], [0.90, -0.28]]) {
        p(boxGeo(1.78, 0.13, 0.065), '#e4973c', 0, y, z, 1, 1, 1, -0.18, 0, 0, 0.2);
      }
    });
  }

  function shophouse(variant, mats) {
    const group = new T.Group();
    const isWarm = variant === 0;
    const body = sculpt('marketShophouse_' + variant, (o, p) => {
      p(boxGeo(4.6, 0.55, 3.6), '#8d857d', 0, 0.275, 0, 1, 1, 1, 0, 0, 0, 0.06);
      p(boxGeo(4.45, 5.2, 3.45), isWarm ? '#fff5e0' : '#fdf2dc', 0, 3.15, 0, 1, 1, 1, 0, 0, 0, 0.04);
      for (const x of [-1.95, 1.95]) {
        p(boxGeo(0.24, 5.2, 0.24), '#8f4c24', x, 3.15, 1.72, 1, 1, 1, 0, 0, 0, 0.14);
      }
      p(boxGeo(2.5, 2.2, 0.16), '#9e5324', 0, 1.65, 1.73, 1, 1, 1, 0, 0, 0, 0.15);
      p(boxGeo(2.1, 1.6, 0.18), '#ffdf8c', 0, 1.72, 1.75, 1, 1, 1, 0, 0, 0, 0.25);
      p(boxGeo(2.15, 0.08, 0.21), '#82401a', 0, 1.72, 1.76, 1, 1, 1, 0, 0, 0, 0.12);
      for (const x of [-0.52, 0, 0.52]) {
        p(boxGeo(0.08, 1.62, 0.21), '#82401a', x, 1.72, 1.76, 1, 1, 1, 0, 0, 0, 0.12);
      }
      p(boxGeo(1.9, 1.15, 0.18), '#3b7f7c', 0, 4.18, 1.73, 1, 1, 1, 0, 0, 0, 0.15);
      p(boxGeo(1.56, 0.85, 0.2), '#ffeeb0', 0, 4.18, 1.75, 1, 1, 1, 0, 0, 0, 0.22);
      p(boxGeo(2.05, 0.22, 0.34), '#b6612a', 0, 3.52, 1.84, 1, 1, 1, 0, 0, 0, 0.14);
      for (let i = -3; i <= 3; i++) {
        o(i % 2 ? '#ff8ba8' : '#76cc4f', i * 0.27, 3.70, 1.88, 0.15, 0.13, 0.14, 0, 0, 0, 0.08);
      }
      p(boxGeo(5.2, 0.22, 4.2), '#3e5368', 0, 5.75, 0.1, 1, 1, 1, 0, 0, 0, 0.16);
      p(boxGeo(5.4, 0.26, 0.38), '#5a738a', 0, 6.72, -0.1, 1, 1, 1, 0, 0, 0, 0.22);
      p(boxGeo(3.4, 0.16, 1.05), isWarm ? '#ffbb2e' : '#ef532c', 0, 2.95, 2.18, 1, 1, 1, 0.28, 0, 0, 0.16);
    });
    group.add(body);

    const frontRoof = new T.Mesh(new T.PlaneGeometry(5.25, 2.35), mats.roofTile);
    frontRoof.position.set(0, 6.26, 1.0);
    frontRoof.rotation.set(-1.12, 0, 0);
    group.add(frontRoof);

    const l = lantern();
    l.root.position.set(isWarm ? 1.8 : -1.8, 3.05, 2.45);
    l.root.scale.setScalar(0.85);
    group.add(l.root);
    return { root: group, lantern: l.swing };
  }

  // Festive overhead pennant & fairy-bulb bunting baked into ONE merged mesh per span (saves ~150 draw calls!)
  let buntingSeq = 0;
  function buntingSpan(a, b, sag = 0.65) {
    const count = 13;
    const colors = ['#f0442a', '#ffd53d', '#1fd0c9'];
    const up = new T.Vector3(0, 1, 0);
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const p = new T.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * PI) * sag;
      pts.push(p);
    }
    const dir = new T.Vector3().subVectors(b, a);
    const yaw = Math.atan2(dir.x, dir.z);
    const key = 'marketBunting_' + (buntingSeq++);
    const q = new T.Quaternion(), eul = new T.Euler();
    const flagGeo = new T.CylinderGeometry(0.16, 0.001, 0.34, 3);
    const bulbGeo = new T.SphereGeometry(0.065, 6, 6);
    const ropeGeo = new T.CylinderGeometry(0.018, 0.018, 1, 5);

    return sculpt(key, (o, p) => {
      for (let i = 0; i < count; i++) {
        const d = pts[i + 1].clone().sub(pts[i]);
        const len = d.length();
        const mid = new T.Vector3().lerpVectors(pts[i], pts[i + 1], 0.5);
        q.setFromUnitVectors(up, d.normalize());
        eul.setFromQuaternion(q);
        p(ropeGeo, '#6b3e22', mid.x, mid.y, mid.z, 1, len, 1, eul.x, eul.y, eul.z, 0.1);
      }
      for (let i = 1; i < count; i++) {
        const pt = pts[i];
        p(flagGeo, colors[i % colors.length], pt.x, pt.y - 0.16, pt.z, 1, 1, 1, 0, yaw + PI / 2, 0, 0.2);
        if (i % 2 === 0) {
          p(bulbGeo, '#fff7b5', pt.x, pt.y + 0.04, pt.z, 1, 1, 1, 0, 0, 0, 0.6);
        }
      }
    });
  }

  // The cloth arches between its supports and rolls down over a scalloped hem.
  function canopy(width, strips, material, lift=0) {
    const columns=strips*8;
    const cloth=new T.PlaneGeometry(width,1,columns,9);
    const {position,uv}=cloth.attributes;
    for(let i=0;i<position.count;i++) {
      const row=Math.floor(i/(columns+1));
      const u=uv.getX(i), side=Math.pow(Math.abs(u*2-1),6);
      const fold=.5-.5*Math.cos(TAU*u*strips);
      const t=Math.min(row/7,1);
      const fabric=.055*fold+.095*side;
      const y=3.69-.025*t+.062*Math.sin(PI*t)+fabric+lift;
      const hem=row===8?.082:row===9?.25+.135*fold:0;
      position.setXYZ(i,position.getX(i),y-hem,-2.49+t*4.92+(row>7?.043:0));
      uv.setY(i,row===9 ? 0 : row===8 ? .039 : 1-.92*t);
    }
    return new T.Mesh(cloth,material);
  }

  function medallion(p,x,z) {
    const coin = new T.CylinderGeometry(.155,.155,.046,16);
    p(coin,'#f3aa3b',x,.46,z,1,1,1,PI/2);
    p(boxGeo(.124,.124,.061),'#9d411c',x,.46,z,1,1,1,0,0,PI/4);
    for(const side of [-1,1]) {
      p(boxGeo(.25,.026,.026),'#efa642',x+side*.35,.46,z,1,1,1);
      p(boxGeo(.058,.058,.03),'#ffd36c',x+side*.48,.46,z,1,1,1,0,0,PI/4);
    }
  }

  function trim(p,o,width,n,y,wood) {
    p(boxGeo(width,.085,.13),wood,0,y+.14,2.34,1,1,1);
    for(let i=0;i<n;i++) {
      const x=width*((i+.5)/n-.5);
      o('#bd611d',x,y,2.47,.066,.066,.057);
      o('#fff8aa',x,y+.006,2.508,.046,.05,.041,0,0,0,.62);
    }
  }

  // Hero active stall: 「套大鹅」 Ring Toss Stall!
  function gooseStall(mats) {
    const root = new T.Group();

    // 1. Lush sunlit green turf paddock
    const turfMesh = new T.Mesh(boxGeo(5.8, 0.12, 3.85), mats.turf);
    turfMesh.position.set(0, 0.06, -0.35);
    root.add(turfMesh);

    // 2. Wooden paddock fence baked into ONE single mesh (saves 30 draw calls!)
    const paddockFence = sculpt('marketGoosePaddockFence', (o, p) => {
      const postGeo = new T.CylinderGeometry(0.088, 0.098, 0.72, 10);
      const capGeo = new T.CylinderGeometry(0.11, 0.10, 0.075, 10);
      const railGeo = new T.CylinderGeometry(0.045, 0.045, 1, 8);
      const up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), eul = new T.Euler();
      const drawPost = (x, z) => {
        p(postGeo, '#a95620', x, 0.44, z, 1, 1, 1, 0, 0, 0, 0.24);
        p(capGeo, '#ffba49', x, 0.78, z, 1, 1, 1, 0, 0, 0, 0.36);
        return new T.Vector3(x, 0.08, z);
      };
      const connect = (a, b) => {
        for (const h of [0.26, 0.56]) {
          const p1 = a.clone(); p1.y += h;
          const p2 = b.clone(); p2.y += h;
          const d = p2.clone().sub(p1);
          const len = d.length();
          const mid = new T.Vector3().lerpVectors(p1, p2, 0.5);
          q.setFromUnitVectors(up, d.normalize());
          eul.setFromQuaternion(q);
          p(railGeo, '#c5742b', mid.x, mid.y, mid.z, 1, len, 1, eul.x, eul.y, eul.z, 0.18);
        }
      };
      const backPts = [-2.75, -1.38, 0, 1.38, 2.75].map(x => drawPost(x, -2.18));
      for (let i = 0; i < backPts.length - 1; i++) connect(backPts[i], backPts[i + 1]);
      const leftPts = [backPts[0], drawPost(-2.75, -0.75), drawPost(-2.75, 0.65), drawPost(-2.75, 1.55)];
      const rightPts = [backPts.at(-1), drawPost(2.75, -0.75), drawPost(2.75, 0.65), drawPost(2.75, 1.55)];
      for (let i = 0; i < leftPts.length - 1; i++) connect(leftPts[i], leftPts[i + 1]);
      for (let i = 0; i < rightPts.length - 1; i++) connect(rightPts[i], rightPts[i + 1]);
    });
    root.add(paddockFence);

    // 3. Honey-oak front stall counter
    const counterTop = new T.Mesh(boxGeo(6.15, 0.14, 0.96), mats.wood);
    counterTop.position.set(0, 0.92, 1.92);
    root.add(counterTop);

    const counterBody = sculpt('marketGooseCounterBody', (o, p) => {
      p(boxGeo(5.88, 0.88, 0.82), '#a54f1c', 0, 0.44, 1.92, 1, 1, 1, 0, 0, 0, 0.14);
      for (const x of [-1.85, 0, 1.85]) {
        medallion(p,x,2.39);
        p(boxGeo(1.52, 0.56, 0.08), '#cf7528', x, 0.46, 2.32, 1, 1, 1, 0, 0, 0, 0.18);
        p(boxGeo(1.36, 0.42, 0.09), '#8c3d15', x, 0.46, 2.33, 1, 1, 1, 0, 0, 0, 0.1);
      }
      p(boxGeo(6.16, 0.08, 0.98), '#ffbf48', 0, 0.85, 1.92, 1, 1, 1, 0, 0, 0, 0.34);
      p(boxGeo(6.0, 0.12, 0.88), '#6b2f12', 0, 0.06, 1.92, 1, 1, 1, 0, 0, 0, 0.1);
      // Scarlet-gold brocade corner runner on right end of counter (matching counter.png!)
      p(boxGeo(0.85, 0.16, 0.99), '#db2a1d', 2.48, 0.93, 1.92, 1, 1, 1, 0, 0, 0, 0.16);
      p(boxGeo(0.90, 0.17, 0.12), '#ffcb42', 2.48, 0.93, 2.36, 1, 1, 1, 0, 0, 0, 0.32);
    });
    root.add(counterBody);

    // 4. Stacked colorful Toy.hoop() rings sitting on the counter
    const ringColors = ['#ffb00a', '#1fd8d3', '#ff4935', '#6987ff', '#ff68a4', '#87d745'];
    for (let i = 0; i < 8; i++) {
      const hoop = Toy.hoop(ringColors[i % ringColors.length], true);
      hoop.scale.setScalar(0.29);
      hoop.rotation.set(PI / 2 + 0.02 * Math.sin(i * 1.9), 0, i * 0.55);
      hoop.position.set(1.55 + Math.sin(i * 2.1) * 0.015, 1.025 + i * 0.048, 1.92);
      root.add(hoop);
    }
    for (const [hx, hz, col, tilt] of [[-0.45, 1.92, '#ffb00a', 0], [-1.35, 1.94, '#1fd8d3', 0.12]]) {
      const hoop = Toy.hoop(col, true);
      hoop.scale.setScalar(0.31);
      hoop.rotation.set(PI / 2 - tilt, 0, 0.4);
      hoop.position.set(hx, 1.03, hz);
      root.add(hoop);
    }

    // 5. Four lacquer canopy pillars + sleeker scalloped red-and-cream striped awning
    const frame = sculpt('marketGooseAwningFrame', (o, p) => {
      for (const [x, z] of [[-2.95, 2.15], [2.95, 2.15], [-2.95, -2.25], [2.95, -2.25]]) {
        const h = 3.57;
        p(new T.CylinderGeometry(0.11, 0.13, h, 12), '#c43e1b', x, h / 2, z, 1, 1, 1, 0, 0, 0, 0.24);
        p(new T.CylinderGeometry(0.15, 0.15, 0.11, 12), '#ffc544', x, 0.16, z, 1, 1, 1, 0, 0, 0, 0.38);
        p(new T.CylinderGeometry(0.145, 0.145, 0.10, 12), '#ffc544', x, h - 0.11, z, 1, 1, 1, 0, 0, 0, 0.38);
      }
      p(boxGeo(6.3, 0.16, 0.22), '#9c3114', 0, 3.55, 2.15, 1, 1, 1, 0, 0, 0, 0.2);
      p(boxGeo(6.3, 0.16, 0.22), '#9c3114', 0, 3.58, -2.25, 1, 1, 1, 0, 0, 0, 0.2);
      trim(p,o,6.48,12,3.455,'#ac3d20');
      for (const s of [-1, 1]) {
        o('#ffbe32', s * 3.24, 3.69, 2.42, 0.14, 0.14, 0.14, 0, 0, 0, 0.42);
      }
    });
    root.add(frame);

    root.add(canopy(6.48,12,mats.awning));

    // 6. Sculpted 3D Grandpa Vendor standing clearly visible beside the right corner of the counter!
    const keeper = vendor();
    keeper.root.position.set(3.48, 0, 1.88);
    keeper.root.rotation.y = -0.32;
    keeper.root.scale.setScalar(1.16);
    root.add(keeper.root);
    keeper.ground.position.set(3.52, 0.02, 1.92);
    keeper.ground.scale.set(0.68, 0.44, 1);
    keeper.ground.material.uniforms.strength.value = 0.44;
    root.add(keeper.ground);

    // 7. Sculpted 3D Wooden A-frame Price Easel tucked neatly beside Grandpa
    const easel = sculpt('marketPriceEasel3D', (o, p) => {
      p(new T.CylinderGeometry(0.04, 0.045, 1.44, 8), '#8a4319', -0.48, 0.68, 0.05, 1, 1, 1, -0.12, 0, 0.06, 0.16);
      p(new T.CylinderGeometry(0.04, 0.045, 1.44, 8), '#8a4319', 0.48, 0.68, 0.05, 1, 1, 1, -0.12, 0, -0.06, 0.16);
      p(new T.CylinderGeometry(0.036, 0.04, 1.38, 8), '#733412', 0, 0.65, -0.28, 1, 1, 1, 0.32, 0, 0, 0.14);
      p(boxGeo(1.32, 1.04, 0.08), '#a85b27', 0, 1.02, 0.04, 1, 1, 1, -0.12, 0, 0, 0.18);
      p(boxGeo(1.16, 0.88, 0.09), '#fff8d4', 0, 1.02, 0.05, 1, 1, 1, -0.12, 0, 0, 0.08);
    });
    easel.position.set(4.36, 0, 0.96);
    easel.rotation.y = 0;
    root.add(easel);

    // 8. Glowing interactive golden welcome mat in front of the counter
    const welcomeMatMat = mats.makeWelcomeMat();
    const welcomeMat = new T.Mesh(new T.PlaneGeometry(4.5, 2.2), welcomeMatMat);
    welcomeMat.rotation.x = -PI / 2;
    welcomeMat.position.set(0, 0.025, 3.45);
    root.add(welcomeMat);

    const counterShade = Toy.shadow();
    counterShade.rotation.x = -PI / 2;
    counterShade.position.set(0.18, 0.015, 2.08);
    counterShade.scale.set(3.55, 0.95, 1);
    counterShade.material.uniforms.strength.value = 0.45;
    root.add(counterShade);

    return { root, keeper, welcomeMat, welcomeMatMat };
  }

  // Stall 1: 「乌龟赛跑」 Turtle Racing Betting Booth!
  function turtleStall(mats) {
    const root = new T.Group();

    // Raised lush miniature 4-lane grass race track inside the booth
    const trackY = 0.56;
    const trackMesh = new T.Mesh(boxGeo(5.1, trackY, 2.85), mats.turf);
    trackMesh.position.set(0, trackY / 2, -0.25);
    root.add(trackMesh);

    const body = sculpt('marketTurtleBooth', (o, p) => {
      // Four varnished emerald-gold canopy pillars
      for (const [x, z] of [[-2.62, 2.05], [2.62, 2.05], [-2.62, -2.15], [2.62, -2.15]]) {
        const h = 3.57;
        p(new T.CylinderGeometry(0.11, 0.13, h, 12), '#2b8a4e', x, h / 2, z, 1, 1, 1, 0, 0, 0, 0.24);
        p(new T.CylinderGeometry(0.15, 0.15, 0.11, 12), '#ffd048', x, 0.16, z, 1, 1, 1, 0, 0, 0, 0.4);
        p(new T.CylinderGeometry(0.145, 0.145, 0.10, 12), '#ffd048', x, h - 0.12, z, 1, 1, 1, 0, 0, 0, 0.4);
      }
      // Alternating grass lane shading, white chalk dividers, start & dashed midline (matching turtleApp!)
      for (let i = 0; i < 4; i++) {
        p(boxGeo(4.82, 0.016, 0.60), i % 2 === 0 ? '#57b54c' : '#7ccb52', 0, trackY + 0.006, -1.25 + i * 0.62, 1, 1, 1, 0, 0, 0, 0.06);
      }
      for (const lz of [-0.94, -0.32, 0.30]) {
        p(boxGeo(4.78, 0.022, 0.055), '#fff9de', 0, trackY + 0.016, lz, 1, 1, 1, 0, 0, 0, 0.1);
      }
      p(boxGeo(0.08, 0.022, 2.48), '#fff9de', -1.88, trackY + 0.016, -0.32, 1, 1, 1, 0, 0, 0, 0.1);
      for (let d = 0; d < 5; d++) {
        p(boxGeo(0.06, 0.022, 0.26), '#fff6cc', 0.05, trackY + 0.016, -1.32 + d * 0.52, 1, 1, 1, 0, 0, 0, 0.1);
      }
      // Honey-oak rear arena fence along back of track (matching turtleApp interior!)
      for (let i = 0; i <= 5; i++) {
        const fx = -2.30 + i * 0.92;
        p(new T.CylinderGeometry(0.058, 0.066, 0.52, 8), '#a95620', fx, trackY + 0.26, -1.62, 1, 1, 1, 0, 0, 0, 0.22);
        p(new T.CylinderGeometry(0.075, 0.068, 0.055, 8), '#ffba49', fx, trackY + 0.52, -1.62, 1, 1, 1, 0, 0, 0, 0.36);
      }
      for (const rh of [0.18, 0.38]) {
        p(boxGeo(4.65, 0.055, 0.055), '#c5742b', 0, trackY + rh, -1.62, 1, 1, 1, 0, 0, 0, 0.18);
      }
      // Miniature checkered finish gate on the right end of the track
      for (let i = 0; i < 6; i++) {
        p(boxGeo(0.18, 0.032, 0.42), i % 2 === 0 ? '#fffbe8' : '#2a242c', 2.02, trackY + 0.02, -1.30 + i * 0.42, 1, 1, 1, 0, 0, 0, 0.15);
      }
      for (const fz of [-1.42, 0.92]) {
        p(new T.CylinderGeometry(0.05, 0.06, 1.35, 8), '#e6421e', 2.02, 0.85, fz, 1, 1, 1, 0, 0, 0, 0.28);
        o('#ffd648', 2.02, 1.56, fz, 0.09, 0.09, 0.09, 0, 0, 0, 0.48);
      }
      for (let i = 0; i < 6; i++) {
        p(boxGeo(0.12, 0.22, 0.39), i % 2 === 0 ? '#fffbe8' : '#2a242c', 2.02, 1.44, -1.24 + i * 0.39, 1, 1, 1, 0, 0, 0, 0.2);
      }
      // Green & honey wooden betting counter apron
      p(boxGeo(5.22, 0.88, 0.84), '#287a46', 0, 0.44, 1.85, 1, 1, 1, 0, 0, 0, 0.18);
      for (const cx of [-1.58, 0, 1.58]) {
        medallion(p,cx,2.33);
        p(boxGeo(1.28, 0.54, 0.08), '#ffcb46', cx, 0.46, 2.26, 1, 1, 1, 0, 0, 0, 0.35);
        p(boxGeo(1.12, 0.40, 0.09), '#3b9c5c', cx, 0.46, 2.27, 1, 1, 1, 0, 0, 0, 0.18);
      }
      // Shiny brass race-start bell & little betting slips on the counter!
      p(new T.CylinderGeometry(0.18, 0.22, 0.05, 14), '#8a4618', 1.75, 1.05, 1.85, 1, 1, 1, 0, 0, 0, 0.2);
      o('#ffd43e', 1.75, 1.15, 1.85, 0.15, 0.12, 0.15, 0, 0, 0, 0.55);
      o('#ff5228', 1.75, 1.27, 1.85, 0.045, 0.045, 0.045, 0, 0, 0, 0.45);
      // Four colored bet plaques along the counter edge (matching 1~4号 turtles!)
      for (const { id: i, band } of TurtleGame.TURTLES) {
        p(boxGeo(0.42, 0.06, 0.36), band, -1.65 + i * 0.65, 1.05, 1.90, 1, 1, 1, 0, 0, 0, 0.3);
      }
      // Scalloped emerald & cream valance + glowing bulbs
      trim(p,o,5.7,10,3.455,'#287946');
    });
    root.add(body);

    const counterTop = new T.Mesh(boxGeo(5.38, 0.13, 0.96), mats.wood);
    counterTop.position.set(0, 0.96, 1.85);
    root.add(counterTop);

    root.add(canopy(5.7,10,mats.turtleAwning));

    // Four adorable miniature 3D turtles waddling along the booth's miniature lanes!
    const miniTurtles = [];
    for (const ms of TurtleGame.TURTLES) {
      const i = ms.id, z = -1.25 + i * 0.62;
      const tMesh = sculpt('marketMiniTurtle_' + ms.id, (o) => {
        o(ms.shell, 0, 0.22, 0, 0.34, 0.22, 0.27, 0, 0, 0, 0.38);
        o(ms.rim, 0, 0.15, 0, 0.36, 0.082, 0.29, 0, 0, 0, 0.18);
        o(ms.skin, 0.40, 0.22, 0, 0.16, 0.145, 0.14, 0, 0, 0, 0.14);
        o(ms.band, 0.40, 0.30, 0, 0.172, 0.052, 0.15, 0, 0, 0, 0.15);
        o(ms.band, 0.245, 0.355, 0.065, 0.115, 0.036, 0.044, 0, 0.35, -0.55, 0.15);
        o('#30201b', 0.48, 0.235, 0.109, 0.024, 0.032, 0.026);
        for (const [lx, lz] of [[0.18, 0.22], [0.18, -0.22], [-0.18, 0.22], [-0.18, -0.22]]) {
          o(ms.skin, lx, 0.09, lz, 0.09, 0.07, 0.08, 0, 0, 0, 0.12);
        }
      });
      tMesh.position.set(-1.5 + i * 0.5, trackY, z);
      tMesh.scale.setScalar(0.82);
      root.add(tMesh);
      miniTurtles.push({ mesh: tMesh, phase: i * 1.65, trackY });
    }

    const welcomeMatMat = mats.makeWelcomeMat();
    const welcomeMat = new T.Mesh(new T.PlaneGeometry(4.2, 2.1), welcomeMatMat);
    welcomeMat.rotation.x = -PI / 2;
    welcomeMat.position.set(0, 0.025, 3.45);
    root.add(welcomeMat);

    const shade = Toy.shadow();
    shade.rotation.x = -PI / 2;
    shade.position.set(0.16, 0.015, 2.02);
    shade.scale.set(3.2, 0.9, 1);
    shade.material.uniforms.strength.value = 0.44;
    root.add(shade);

    // Sculpted 3D Race Referee Uncle standing beside the west counter corner!
    const keeper = turtleBoss();
    keeper.root.position.set(-3.12, 0, 1.82);
    keeper.root.rotation.y = 0.34;
    keeper.root.scale.setScalar(1.14);
    root.add(keeper.root);
    keeper.ground.position.set(-3.08, 0.02, 1.86);
    keeper.ground.scale.set(0.68, 0.44, 1);
    keeper.ground.material.uniforms.strength.value = 0.44;
    root.add(keeper.ground);

    return { root, keeper, miniTurtles, welcomeMat, welcomeMatMat };
  }

  // Stall 5: 「开盲盒」 Sunlit Linen-Table Blind Box Booth (ONLY the 4 illustrated blind-box cartons on the table, matching #blind interior!)
  function blindStall(mats) {
    const root = new T.Group();
    root.add(canopy(5.7, 10, mats.blindAwning));
    root.add(sculpt('blindStall', (o, p) => {
      const box = (color, x, y, z, w, h, d, g = 0.22) => p(boxGeo(w, h, d), color, x, y, z, 1, 1, 1, 0, 0, 0, g);
      const gold = '#f5c24e', cream = '#fff5d8', woodCol = '#a65824', linen = '#be9258', linenDark = '#99703c';
      // 4 illustrated carton themes matching Source/art/cartons.png (暖阳小铺 / 糖果派对 / 复古乐园 / 春日花园)
      const cartonStyles = [
        { body: '#f4d168', cap: '#d9482e', panel: '#fff6dc', dot: '#f08232' },
        { body: '#eab4d6', cap: '#c95490', panel: '#fff3fa', dot: '#87b8e8' },
        { body: '#cf3b2b', cap: '#f5c246', panel: '#ffefc8', dot: '#e85b34' },
        { body: '#8ec77b', cap: '#f2889b', panel: '#f6ffe8', dot: '#ffd14c' }
      ];
      function carton(x, y, z, idx, scale = 1, yaw = 0) {
        const st = cartonStyles[idx % 4];
        const w = 0.44 * scale, h = 0.62 * scale, d = 0.28 * scale;
        p(boxGeo(w, h, d), st.body, x, y + h * 0.5, z, 1, 1, 1, 0, yaw, 0, 0.20);
        p(boxGeo(w * 1.02, h * 0.22, d * 1.02), st.cap, x, y + h * 0.90, z, 1, 1, 1, 0, yaw, 0, 0.24);
        p(boxGeo(w * 0.78, h * 0.54, 0.025), st.panel, x, y + h * 0.46, z + d * 0.505, 1, 1, 1, 0, yaw, 0, 0.14);
        o(st.dot, x, y + h * 0.46, z + d * 0.53, w * 0.21, w * 0.21, 0.028, 0, yaw, 0, 0.24);
      }
      // Four warm cedar-wood pillars with brass rings & string bulbs
      for (const [x, z] of [[-2.55, 2.05], [2.55, 2.05], [-2.55, -2.12], [2.55, -2.12]]) {
        p(new T.CylinderGeometry(0.11, 0.13, 3.56, 12), woodCol, x, 1.78, z, 1, 1, 1, 0, 0, 0, 0.22);
        p(new T.CylinderGeometry(0.15, 0.15, 0.11, 12), gold, x, 0.16, z, 1, 1, 1, 0, 0, 0, 0.40);
        p(new T.CylinderGeometry(0.145, 0.145, 0.10, 12), gold, x, 3.44, z, 1, 1, 1, 0, 0, 0, 0.40);
      }
      // Sunlit fairground wooden rear display shelves holding extra stocked cartons (clean warm craft-fair backdrop!)
      box('#7d431d', 0, 1.48, -1.68, 4.72, 2.52, 0.16, 0.16);
      box('#f4e6c8', 0, 1.54, -1.58, 4.44, 2.26, 0.06, 0.06);
      box(gold, 0, 2.74, -1.54, 4.78, 0.10, 0.24, 0.38);
      for (const sy of [1.32, 2.02]) {
        box('#a85d28', 0, sy, -1.36, 4.46, 0.10, 0.46, 0.20);
        for (let c = 0; c < 6; c++) {
          carton(-1.82 + c * 0.728, sy + 0.05, -1.32, c + (sy > 1.8 ? 2 : 0), 0.86);
        }
      }
      // Warm draped honey-linen tablecloth counter (matching #blind linen cloth!)
      box(linen, 0, 0.45, 1.65, 5.26, 0.90, 1.28, 0.10);
      // Soft vertical cloth pleats + golden-cream brocade hem along front of tablecloth
      for (let i = -4; i <= 4; i++) {
        box(i % 2 === 0 ? linenDark : '#cc9f62', i * 0.56, 0.45, 2.30, 0.22, 0.86, 0.04, 0.08);
      }
      box('#ebd294', 0, 0.08, 2.31, 5.28, 0.10, 0.06, 0.28);
      box('#cfaa72', 0, 0.94, 1.65, 5.38, 0.10, 1.38, 0.12);
      // ONLY 12 neatly arranged illustrated blind-box cartons on the table (2 rows x 6 cols, ZERO figurines!)
      for (let row = 0; row < 2; row++) {
        const cz = row === 0 ? 1.34 : 1.88;
        const scale = row === 0 ? 0.96 : 1.0;
        for (let col = 0; col < 6; col++) {
          const idx = row * 6 + col;
          carton(-1.95 + col * 0.78, 0.99, cz, idx, scale, (col - 2.5) * 0.02);
        }
      }
      trim(p, o, 5.7, 10, 3.455, '#b65f2a');
    }));
    const welcomeMatMat = mats.makeWelcomeMat();
    const mat = new T.Mesh(new T.PlaneGeometry(4.2, 2.1), welcomeMatMat);
    mat.rotation.x = -PI / 2;
    mat.position.set(0, 0.025, 3.45);
    const shade = Toy.shadow();
    shade.rotation.x = -PI / 2;
    shade.position.set(0.16, 0.015, 2.02);
    shade.scale.set(3.2, 0.9, 1);
    root.add(mat, shade);

    // Sculpted 3D Blind-Box Curator standing beside the east counter corner!
    const keeper = blindBoss();
    keeper.root.position.set(3.08, 0, 1.86);
    keeper.root.rotation.y = -0.34;
    keeper.root.scale.setScalar(1.14);
    keeper.ground.position.set(3.12, 0.02, 1.90);
    keeper.ground.scale.set(0.68, 0.44, 1);
    keeper.ground.material.uniforms.strength.value = 0.44;
    root.add(keeper.root, keeper.ground);

    return { root, keeper, welcomeMatMat };
  }

  function lotteryStall(mats) {
    const root = new T.Group();
    const body = sculpt('marketLotteryBooth', (o, p) => {
      // Crimson-lacquer & gold lucky pavilion pillars and back display board
      for (const [x, z] of [[-2.55, 2.05], [2.55, 2.05], [-2.55, -2.15], [2.55, -2.15]]) {
        const h = 3.57;
        p(new T.CylinderGeometry(0.11, 0.13, h, 12), '#b82419', x, h / 2, z, 1, 1, 1, 0, 0, 0, 0.26);
        p(new T.CylinderGeometry(0.15, 0.15, 0.11, 12), '#ffd048', x, 0.16, z, 1, 1, 1, 0, 0, 0, 0.42);
        p(new T.CylinderGeometry(0.145, 0.145, 0.10, 12), '#ffd048', x, h - 0.12, z, 1, 1, 1, 0, 0, 0, 0.42);
      }
      // Festive crimson backdrop panel with golden lucky medallions
      p(boxGeo(5.1, 2.45, 0.22), '#b5241a', 0, 1.48, -2.05, 1, 1, 1, 0, 0, 0, 0.16);
      p(boxGeo(4.6, 1.95, 0.25), '#d43622', 0, 1.52, -2.02, 1, 1, 1, 0, 0, 0, 0.18);
      for (const mx of [-1.45, 0, 1.45]) {
        p(new T.CylinderGeometry(0.42, 0.42, 0.08, 18), '#ffcf42', mx, 1.65, -1.86, 1, 1, 1, PI / 2, 0, 0, 0.42);
        p(boxGeo(0.22, 0.22, 0.10), '#d43622', mx, 1.65, -1.84, 1, 1, 1, 0, 0, 0, 0.2);
      }
      // Crimson & gold counter apron
      p(boxGeo(5.15, 0.88, 0.84), '#9e2118', 0, 0.44, 1.85, 1, 1, 1, 0, 0, 0, 0.18);
      for (const cx of [-1.55, 0, 1.55]) {
        medallion(p,cx,2.33);
        p(boxGeo(1.28, 0.56, 0.08), '#ffbe38', cx, 0.46, 2.26, 1, 1, 1, 0, 0, 0, 0.36);
        p(boxGeo(1.12, 0.42, 0.09), '#c72b1e', cx, 0.46, 2.27, 1, 1, 1, 0, 0, 0, 0.18);
      }
      // Neatly angled scratch-card stacks + shiny golden scratch coin on the honey-oak counter!
      const counterTickets = ['#bf151d', '#007976', '#c6800b', '#1b4094', '#8130ac'];
      for (let i = 0; i < 5; i++) {
        const tx = -1.78 + i * 0.68;
        p(boxGeo(0.46, 0.06, 0.62), counterTickets[i], tx, 1.04, 1.86, 1, 1, 1, 0, (i - 2) * 0.07, 0, 0.24);
        p(boxGeo(0.34, 0.07, 0.24), '#ffe9a8', tx, 1.045, 1.97, 1, 1, 1, 0, (i - 2) * 0.07, 0, 0.36);
        p(boxGeo(0.34, 0.068, 0.14), '#ffbe26', tx, 1.045, 1.72, 1, 1, 1, 0, (i - 2) * 0.07, 0, 0.38);
      }
      p(new T.CylinderGeometry(0.14, 0.14, 0.045, 16), '#ffd238', 1.38, 1.05, 1.92, 1, 1, 1, 0, 0, 0, 0.56);
      // Cute 3D Golden Lucky Cat figurine waving on the right corner of the counter!
      o('#fff7df', 1.98, 1.24, 1.82, 0.22, 0.24, 0.20, 0, -0.25, 0, 0.28);
      o('#fff7df', 1.98, 1.54, 1.82, 0.23, 0.20, 0.20, 0, -0.25, 0, 0.28);
      o('#ff4b2c', 1.98, 1.38, 1.94, 0.21, 0.05, 0.18, 0, 0, 0, 0.22);
      o('#ffd232', 1.98, 1.34, 2.02, 0.07, 0.07, 0.06, 0, 0, 0, 0.48);
      for (const s of [-1, 1]) {
        p(new T.CylinderGeometry(0.01, 0.08, 0.16, 4), '#ff7c7c', 1.98 + s * 0.14, 1.74, 1.82, 1, 1, 1, 0, 0, -s * 0.25, 0.2);
      }
      for (const s of [-1,1]) {
        o('#49252b',1.98+.092*s,1.60,1.994,.022,.036,.022);
        o('#ff927c',1.98+.119*s,1.55,1.986,.034,.018,.015);
      }
      o('#ac4228',1.98,1.555,2.017,.023,.016,.018);
      o('#fff7df',2.21,1.39,1.92,.075,.16,.075,0,0,-.45);
      o('#fff7df',2.27,1.53,1.92,.08,.087,.07);
      // Exact 2-row x 4-col lacquered wood & gold ticket rack matching the 8 LotteryGame.DESIGNS inside!
      const shelfColors = [
        ['#1b4094', '#e34c12', '#8130ac', '#046486'], // lower shelf: 星光闪耀, 福猫送宝, 紫钻奇缘, 金龙腾飞
        ['#bf151d', '#007976', '#c6800b', '#ae2217']  // upper shelf: 好运连连, 招财大鹅, 金玉满堂, 鸿运当头
      ];
      p(boxGeo(4.78, 2.38, 0.26), '#521d0c', 0, 1.82, -0.42, 1, 1, 1, 0, 0, 0, 0.18);
      p(boxGeo(4.86, 0.10, 0.34), '#ffca58', 0, 3.00, -0.36, 1, 1, 1, 0, 0, 0, 0.42);
      for (const sx of [-2.39, 2.39]) p(boxGeo(0.12, 2.44, 0.34), '#8a3916', sx, 1.82, -0.36, 1, 1, 1, 0, 0, 0, 0.22);
      for (let j = 0; j < 2; j++) {
        const z = 0.56 - j * 0.52, yBase = 1.06 + j * 0.88;
        p(boxGeo(4.66, 0.14, 0.54), '#8e3d16', 0, yBase, z, 1, 1, 1, 0, 0, 0, 0.22);
        p(boxGeo(4.70, 0.05, 0.08), '#ffd573', 0, yBase + 0.07, z + 0.25, 1, 1, 1, 0, 0, 0, 0.42);
        for (let i = 0; i < 4; i++) {
          const x = -1.62 + i * 1.08;
          const color = shelfColors[j][i];
          // Standing paper ticket card with golden prize stripe, corner price tag & silver/gold foil grid
          p(boxGeo(0.78, 0.92, 0.05), color, x, yBase + 0.50, z - 0.02, 1, 1, 1, -0.22, 0, 0, 0.26);
          p(boxGeo(0.76, 0.13, 0.06), '#ffd654', x, yBase + 0.54, z + 0.01, 1, 1, 1, -0.22, 0, 0, 0.44);
          p(boxGeo(0.22, 0.14, 0.06), '#ffefbe', x + 0.27, yBase + 0.86, z - 0.06, 1, 1, 1, -0.22, 0, 0, 0.34);
          p(boxGeo(0.62, 0.32, 0.06), '#f3dfb0', x, yBase + 0.28, z + 0.07, 1, 1, 1, -0.22, 0, 0, 0.45);
          // Cream rack price label along shelf front rail
          p(boxGeo(0.46, 0.12, 0.05), '#fff2ce', x, yBase + 0.01, z + 0.28, 1, 1, 1, 0, 0, 0, 0.22);
        }
      }
      // Scalloped crimson & gold valance + bulbs
      trim(p,o,5.7,10,3.455,'#9f2b21');
    });
    root.add(body);

    const counterTop = new T.Mesh(boxGeo(5.36, 0.13, 0.96), mats.wood);
    counterTop.position.set(0, 0.96, 1.85);
    root.add(counterTop);

    root.add(canopy(5.7,10,mats.lotteryAwning));

    // Two swaying mini red lanterns under the eaves!
    const lanterns = [];
    for (const lx of [-2.25, 2.25]) {
      const l = lantern();
      l.root.position.set(lx, 3.45, 2.22);
      l.root.scale.setScalar(0.75);
      root.add(l.root);
      lanterns.push(l.swing);
    }

    const welcomeMatMat = mats.makeWelcomeMat();
    const welcomeMat = new T.Mesh(new T.PlaneGeometry(4.2, 2.1), welcomeMatMat);
    welcomeMat.rotation.x = -PI / 2;
    welcomeMat.position.set(0, 0.025, 3.45);
    root.add(welcomeMat);

    const shade = Toy.shadow();
    shade.rotation.x = -PI / 2;
    shade.position.set(0.16, 0.015, 2.02);
    shade.scale.set(3.2, 0.9, 1);
    shade.material.uniforms.strength.value = 0.44;
    root.add(shade);

    // Sculpted 3D Lucky-Shop Auntie fanning scratch-off tickets beside the right counter corner!
    const keeper = lotteryBoss();
    keeper.root.position.set(3.04, 0, 1.88);
    keeper.root.rotation.y = -0.34;
    keeper.root.scale.setScalar(1.13);
    keeper.ground.position.set(3.08, 0.02, 1.92);
    keeper.ground.scale.set(0.68, 0.44, 1);
    keeper.ground.material.uniforms.strength.value = 0.44;
    root.add(keeper.root, keeper.ground);

    return { root, keeper, lanterns, welcomeMat, welcomeMatMat };
  }

  // Stall 4: 「抓娃娃」 Hero Mint-Teal & Sakura-Pink Dual-Tone Arcade Claw Machine (1:1 match with clawCabinet.js!)
  function clawStall(mats) {
    const root = new T.Group();
    const body = sculpt('marketClawBooth', (o, p) => {
      const pink = '#ff729c', rose = '#d84770', mint = '#35cabe', cream = '#fff3d1', gold = '#ffbd39', dark = '#49354c';
      // Mint-teal & sakura-pink canopy supports matching the dual-tone machine!
      for (const [x, z] of [[-2.75, 2.0], [2.75, 2.0], [-2.75, -2.1], [2.75, -2.1]]) {
        const h = 3.72;
        p(new T.CylinderGeometry(0.10, 0.12, h, 10), x < 0 ? mint : pink, x, h / 2, z, 1, 1, 1, 0, 0, 0, 0.28);
        p(new T.CylinderGeometry(0.145, 0.145, 0.10, 10), gold, x, 0.16, z, 1, 1, 1, 0, 0, 0, 0.44);
      }

      // Single hero dual-tone Mint-Teal & Sakura-Pink Claw Machine matching clawCabinet.js inside!
      // Lower mint cabinet base + dark-teal plinth
      p(boxGeo(3.68, 1.02, 2.18), mint, 0, 0.56, 0.72, 1, 1, 1, 0.0, 0, 0, 0.30);
      p(boxGeo(3.76, 0.14, 2.24), '#1f938e', 0, 0.08, 0.72, 1, 1, 1, 0, 0, 0, 0.24);
      // Recessed lower-left acrylic prize chute with cream frame & gold handles
      p(boxGeo(1.16, 0.68, 0.16), '#1e293e', -1.06, 0.48, 1.78, 1, 1, 1, 0, 0, 0, 0.22);
      p(boxGeo(1.28, 0.09, 0.18), cream, -1.06, 0.82, 1.82, 1, 1, 1, 0, 0, 0, 0.28);
      p(boxGeo(1.28, 0.09, 0.18), cream, -1.06, 0.14, 1.82, 1, 1, 1, 0, 0, 0, 0.28);
      for (const s of [-1, 1]) {
        p(boxGeo(0.10, 0.74, 0.18), cream, -1.06 + s * 0.59, 0.48, 1.82, 1, 1, 1, 0, 0, 0, 0.28);
        p(boxGeo(0.05, 0.22, 0.06), gold, -1.06 + s * 0.08, 0.48, 1.90, 1, 1, 1, 0, 0, 0, 0.48);
      }
      // Lower-right coin acceptor panel with shiny gold disc & speaker slats
      p(boxGeo(0.84, 0.62, 0.14), cream, 1.12, 0.48, 1.82, 1, 1, 1, 0, 0, 0, 0.26);
      p(boxGeo(0.70, 0.48, 0.16), '#314458', 1.12, 0.48, 1.84, 1, 1, 1, 0, 0, 0, 0.24);
      p(new T.CylinderGeometry(0.14, 0.14, 0.05, 16), gold, 1.00, 0.49, 1.92, 1, 1, 1, PI / 2, 0, 0, 0.52);
      o('#f45b43', 1.28, 0.49, 1.92, 0.06, 0.06, 0.04, 0, 0, 0, 0.4);
      for (let i = -2; i <= 2; i++) {
        p(boxGeo(0.05, 0.30 - Math.abs(i) * 0.04, 0.06), '#187979', 0.14 + i * 0.11, 0.48, 1.82, 1, 1, 1, 0, 0, 0, 0.24);
      }

      // Projecting sakura-pink & cream control deck with red ball joystick & push button!
      p(boxGeo(3.84, 0.22, 0.56), pink, 0, 1.08, 1.92, 1, 1, 1, 0, 0, 0, 0.30);
      p(boxGeo(3.72, 0.06, 0.48), cream, 0, 1.20, 1.92, 1, 1, 1, 0, 0, 0, 0.24);
      p(new T.CylinderGeometry(0.13, 0.15, 0.06, 14), dark, -0.62, 1.25, 2.02, 1, 1, 1, 0, 0, 0, 0.45);
      p(new T.CylinderGeometry(0.032, 0.032, 0.22, 8), '#e6e9f5', -0.62, 1.36, 2.02, 1, 1, 1, 0, 0, 0, 0.48);
      o('#fd4337', -0.62, 1.48, 2.02, 0.105, 0.105, 0.105, 0, 0, 0, 0.65);
      p(new T.CylinderGeometry(0.13, 0.15, 0.06, 14), dark, 0.66, 1.25, 2.02, 1, 1, 1, 0, 0, 0, 0.45);
      o('#ff5a33', 0.66, 1.31, 2.02, 0.11, 0.065, 0.11, 0, 0, 0, 0.55);

      // Pastel showcase interior: cream/peach checkered floor + blush back wall with bear motifs!
      p(boxGeo(3.48, 1.82, 0.14), '#ffedf3', 0, 2.06, -0.32, 1, 1, 1, 0, 0, 0, 0.08);
      for (let i = -2; i <= 2; i++) {
        o(i % 2 ? '#a2ece4' : '#ffb4c9', i * 0.62, 2.26, -0.23, 0.16, 0.16, 0.04, 0, 0, 0, 0.12);
      }
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6; c++) {
          p(boxGeo(0.55, 0.05, 0.62), (r + c) % 2 ? '#fce8c8' : '#fffaf0',
            -1.38 + c * 0.55, 1.15, -0.05 + r * 0.64, 1, 1, 1, 0, 0, 0, 0.1);
        }
      }
      // Dual-tone vertical enamel showcase pillars (Left Mint, Right Pink, with glowing bulbs!)
      for (const s of [-1, 1]) {
        const col = s < 0 ? mint : pink;
        p(boxGeo(0.24, 1.86, 0.24), col, s * 1.76, 2.08, 1.66, 1, 1, 1, 0, 0, 0, 0.34);
        p(boxGeo(0.24, 1.86, 0.24), col, s * 1.76, 2.08, -0.30, 1, 1, 1, 0, 0, 0, 0.30);
        p(boxGeo(0.18, 1.86, 1.88), col, s * 1.79, 2.08, 0.68, 1, 1, 1, 0, 0, 0, 0.26);
        for (let b = 0; b < 5; b++) o('#fff8d2', s * 1.76, 1.38 + b * 0.34, 1.79, 0.045, 0.045, 0.025, 0, 0, 0, 0.45);
      }

      // Rounded sakura-pink lighted marquee crown with glowing marquee bulbs!
      p(boxGeo(3.92, 0.48, 2.30), rose, 0, 3.18, 0.72, 1, 1, 1, 0, 0, 0, 0.32);
      p(boxGeo(3.86, 0.38, 2.28), pink, 0, 3.22, 0.74, 1, 1, 1, 0, 0, 0, 0.36);
      p(boxGeo(3.60, 0.24, 0.10), '#ffb6c6', 0, 3.22, 1.88, 1, 1, 1, 0, 0, 0, 0.32);
      for (let j = -5; j <= 5; j++) {
        o('#fff7b3', j * 0.32, 3.22, 1.94, 0.065, 0.065, 0.045, 0, 0, 0, 0.62);
      }

      // Chrome gantry bar + coral-gold side carriages + yellow trolley + 3-prong chrome-gold claw!
      p(boxGeo(3.36, 0.09, 0.11), '#dce5f0', 0, 2.86, 0.88, 1, 1, 1, 0, 0, 0, 0.5);
      for (const s of [-1, 1]) p(boxGeo(0.20, 0.16, 0.22), '#ff6040', s * 1.60, 2.86, 0.88, 1, 1, 1, 0, 0, 0, 0.42);
      p(boxGeo(0.34, 0.16, 0.28), '#ffbe2e', 0.22, 2.82, 0.88, 1, 1, 1, 0, 0, 0, 0.48);
      p(new T.CylinderGeometry(0.022, 0.022, 0.44, 8), '#c7d2df', 0.22, 2.54, 0.88, 1, 1, 1, 0, 0, 0, 0.5);
      o('#ffd042', 0.22, 2.28, 0.88, 0.14, 0.11, 0.14, 0, 0, 0, 0.54);
      for (const s of [-1, 0, 1]) {
        p(new T.CylinderGeometry(0.025, 0.02, 0.30, 8), '#dce5f0', 0.22 + s * 0.11, 2.08, 0.88 + (s === 0 ? 0.1 : -0.05), 1, 1, 1, 0, 0, -s * 0.32, 0.55);
      }

      // Recognizable interior plushies inside the showcase (Crown Goose, Pink Bear, Cream Bunny, Orange Cat, White Goose!)
      // 1. Crowned Golden Goose (center-right hero prize!)
      o('#fffef6', 0.35, 1.38, 0.92, 0.26, 0.22, 0.22, 0, 0, 0, 0.1);
      o('#fffef6', 0.35, 1.66, 0.98, 0.18, 0.17, 0.17, 0, 0, 0, 0.1);
      o('#ff8c2c', 0.35, 1.62, 1.14, 0.09, 0.05, 0.07, 0, 0, 0, 0.2);
      o('#ffd438', 0.35, 1.86, 0.98, 0.11, 0.08, 0.11, 0, 0, 0, 0.58);
      // 2. Strawberry Pink Bear (left-center)
      o('#ffa3bc', -0.45, 1.36, 1.05, 0.24, 0.22, 0.20, 0, 0, 0, 0.12);
      o('#ff9bb6', -0.45, 1.64, 1.05, 0.22, 0.20, 0.20, 0, 0, 0, 0.12);
      for (const s of [-1, 1]) o('#ff88aa', -0.45 + s * 0.17, 1.80, 1.04, 0.08, 0.08, 0.06, 0, 0, 0, 0.12);
      // 3. Cream Bunny with tall pink-lined ears (right)
      o('#fff9ea', 1.12, 1.36, 1.02, 0.22, 0.22, 0.20, 0, 0, 0, 0.1);
      o('#fffdf4', 1.12, 1.62, 1.02, 0.20, 0.19, 0.19, 0, 0, 0, 0.1);
      for (const s of [-1, 1]) o('#fff9ea', 1.12 + s * 0.10, 1.90, 1.01, 0.065, 0.18, 0.05, 0, 0, -s * 0.16, 0.1);
      // 4. Orange Lucky Cat with gold bell (back-left)
      o('#ffbe5c', -0.92, 1.38, 0.42, 0.23, 0.22, 0.20, 0, 0, 0, 0.14);
      o('#ffb852', -0.92, 1.64, 0.42, 0.22, 0.19, 0.20, 0, 0, 0, 0.14);
      o('#ef3822', -0.92, 1.50, 0.56, 0.17, 0.05, 0.09, 0, 0, 0, 0.25);
      o('#ffda3f', -0.92, 1.47, 0.62, 0.06, 0.06, 0.05, 0, 0, 0, 0.55);
      // 5. Gray Goose (back-right)
      o('#c5cad6', 0.85, 1.38, 0.40, 0.24, 0.20, 0.20, 0, 0, 0, 0.1);
      o('#c5cad6', 0.85, 1.63, 0.46, 0.16, 0.15, 0.15, 0, 0, 0, 0.1);

      // Sakura-pink & gold scalloped valance matching the pink/mint awning!
      trim(p,o,5.9,10,3.605,'#d84c76');
    });
    root.add(body);

    // Glossy translucent front glass pane across the single hero claw machine!
    const glassPane = new T.Mesh(new T.PlaneGeometry(3.36, 1.80), mats.glass);
    glassPane.position.set(0, 2.08, 1.72);
    root.add(glassPane);

    root.add(canopy(5.9,10,mats.clawAwning,.15));

    const welcomeMatMat = mats.makeWelcomeMat();
    const welcomeMat = new T.Mesh(new T.PlaneGeometry(4.4, 2.1), welcomeMatMat);
    welcomeMat.rotation.x = -PI / 2;
    welcomeMat.position.set(0, 0.025, 3.45);
    root.add(welcomeMat);

    const shade = Toy.shadow();
    shade.rotation.x = -PI / 2;
    shade.position.set(0.16, 0.015, 1.45);
    shade.scale.set(3.2, 1.05, 1);
    shade.material.uniforms.strength.value = 0.42;
    root.add(shade);

    // Sculpted 3D Pastel Arcade Attendant holding a mini pink bear beside the right machine!
    const keeper = clawBoss();
    keeper.root.position.set(3.22, 0, 1.85);
    keeper.root.rotation.y = -0.36;
    keeper.root.scale.setScalar(1.13);
    keeper.ground.position.set(3.26, 0.02, 1.89);
    keeper.ground.scale.set(0.68, 0.44, 1);
    keeper.ground.material.uniforms.strength.value = 0.44;
    root.add(keeper.root, keeper.ground);

    return { root, keeper, welcomeMat, welcomeMatMat };
  }

  // Stall 6 Boss: 「弹弹珠」 Warm 40yo Mustachioed Mechanic Uncle (mustard rolled-sleeve shirt, dark denim overalls, NO glasses, marble jar!)
  function pinballBoss() {
    const root = new T.Group();
    const body = new T.Group();
    const head = new T.Group();
    const waveArm = new T.Group();

    const lowerMesh = sculpt('marketPinballBossLower', (o, p) => {
      for (const s of [-1, 1]) {
        p(new T.CylinderGeometry(0.115, 0.098, 0.34, 12), '#384558', s * 0.125, 0.22, 0, 1, 1, 1, 0, 0, 0, 0.08);
        o('#543826', s * 0.13, 0.068, 0.045, 0.098, 0.066, 0.15, 0, s * 0.14, 0, 0.16);
        o('#3a2518', s * 0.13, 0.022, 0.045, 0.104, 0.025, 0.156, 0, s * 0.14, 0, 0.10);
      }
      o('#384558', 0, 0.38, 0, 0.26, 0.135, 0.195, 0, 0, 0, 0.08);
    });

    const torsoMesh = sculpt('marketPinballBossTorso', (o, p) => {
      // Warm mustard-ochre work shirt + dark charcoal-blue denim overalls with brass buttons & tool pocket!
      o('#d8a034', 0, 0.25, 0, 0.245, 0.27, 0.20, 0, 0, 0, 0.09);
      p(new T.TorusGeometry(0.155, 0.036, 8, 20), '#c58c24', 0, 0.44, 0.0, 1.05, 0.85, 1.0, PI / 2, 0, 0, 0.10);
      // Dark charcoal-blue denim overalls bib, straps & brass buttons
      p(boxGeo(0.34, 0.35, 0.13), '#3b495e', 0, 0.19, 0.14, 1, 1, 1, 0, 0, 0, 0.10);
      p(boxGeo(0.19, 0.12, 0.04), '#2d384a', 0, 0.21, 0.21, 1, 1, 1, 0, 0, 0, 0.12);
      for (const s of [-1, 1]) {
        p(boxGeo(0.06, 0.24, 0.19), '#3b495e', s * 0.135, 0.38, 0.04, 1, 1, 1, 0.1, 0, -s * 0.06, 0.10);
        o('#e4b64c', s * 0.13, 0.32, 0.21, 0.025, 0.025, 0.018, 0, 0, 0, 0.46);
      }
      // Left rolled-up mustard sleeve + sturdy tanned forearm
      p(new T.CylinderGeometry(0.092, 0.086, 0.15, 10), '#d8a034', -0.27, 0.34, 0.01, 1, 1, 1, 0, 0, 0.54, 0.10);
      p(new T.CylinderGeometry(0.090, 0.090, 0.04, 10), '#c08724', -0.30, 0.28, 0.02, 1, 1, 1, 0, 0, 0.54, 0.10);
      p(new T.CylinderGeometry(0.068, 0.064, 0.15, 10), '#eab086', -0.35, 0.19, 0.04, 1, 1, 1, 0, 0, 0.38, 0.06);
    });

    const waveMesh = sculpt('marketPinballBossArm', (o, p) => {
      p(new T.CylinderGeometry(0.090, 0.084, 0.15, 10), '#d8a034', 0.04, -0.02, 0.02, 1, 1, 1, 0.25, 0, -0.55, 0.10);
      p(new T.CylinderGeometry(0.068, 0.064, 0.15, 10), '#eab086', 0.14, 0.06, 0.09, 1, 1, 1, -0.3, 0, -0.32, 0.06);
      o('#eab086', 0.17, 0.13, 0.12, 0.070, 0.070, 0.066, 0, 0, 0, 0.06);
      // Clear jar filled with colorful gleaming cat's-eye glass marbles held up!
      p(new T.CylinderGeometry(0.115, 0.115, 0.22, 14), '#d8f4ff', 0.21, 0.29, 0.15, 1, 1, 1, 0.08, 0, -0.12, 0.55);
      p(new T.CylinderGeometry(0.092, 0.092, 0.055, 12), '#d18e44', 0.21, 0.42, 0.15, 1, 1, 1, 0.08, 0, -0.12, 0.18);
      for (const [dx, dy, dz, col] of [
        [-0.04, 0.25, 0.05, '#ff3b5c'], [0.05, 0.25, 0.04, '#1e90ff'],
        [0.0, 0.31, 0.06, '#21b86c'], [-0.04, 0.33, -0.03, '#ffcb38'],
        [0.04, 0.32, -0.03, '#9a5bff']
      ]) {
        o(col, 0.21 + dx, dy, 0.15 + dz, 0.046, 0.046, 0.046, 0, 0, 0, 0.65);
      }
    });
    waveArm.add(waveMesh);
    waveArm.position.set(0.24, 0.36, 0.02);

    const headMesh = sculpt('marketPinballBossHead', (o) => {
      o('#eab086', 0, 0.31, 0, 0.325, 0.31, 0.30, 0, 0, 0, 0.06);
      for (const s of [-1, 1]) {
        o('#de9e74', s * 0.315, 0.29, -0.02, 0.064, 0.082, 0.046, 0, 0, s * 0.1, 0.05);
        o('#ea8773', s * 0.18, 0.22, 0.235, 0.072, 0.044, 0.024, 0.1, s * 0.5, 0, 0.04);
        // Thick friendly dark eyebrows + squinting smiling eyes (NO glasses!)
        o('#2b201c', s * 0.12, 0.39, 0.27, 0.076, 0.028, 0.026, 0, s * 0.2, -s * 0.12, 0.08);
        o('#2b1a16', s * 0.118, 0.32, 0.285, 0.046, 0.026, 0.02, 0, s * 0.22, 0, 0.2);
      }
      o('#df9568', 0, 0.26, 0.31, 0.062, 0.046, 0.044, 0, 0, 0, 0.08);
      // Warm mustache + hearty smiling mouth
      o('#2b201c', -0.055, 0.205, 0.296, 0.074, 0.032, 0.030, 0, 0.14, 0.22, 0.08);
      o('#2b201c', 0.055, 0.205, 0.296, 0.074, 0.032, 0.030, 0, -0.14, -0.22, 0.08);
      o('#a62f26', 0, 0.148, 0.276, 0.088, 0.046, 0.03, 0.1, 0, 0, 0.08);
      o('#fffdf8', 0, 0.164, 0.292, 0.076, 0.020, 0.02, 0, 0, 0, 0.12);
      // Short neat dark hair
      o('#29211e', 0, 0.42, -0.04, 0.345, 0.25, 0.315, -0.1, 0, 0, 0.12);
      o('#342a26', 0, 0.56, 0.05, 0.24, 0.10, 0.18, 0.12, 0, 0, 0.12);
    });
    head.add(headMesh);
    head.position.set(0, 0.45, 0);

    body.add(torsoMesh, waveArm, head);
    body.position.set(0, 0.37, 0);
    root.add(lowerMesh, body);

    const ground = Toy.shadow();
    ground.rotation.x = -PI / 2;
    return { root, body, head, thumbArm: waveArm, ground };
  }

  // Stall 6: 「弹弹珠」 Nostalgic Street-Fair Marble Pinball Stall (two sunny-yellow inclined pinball cabinets!)
  function pinballStall(mats) {
    const root = new T.Group();
    const body = sculpt('marketPinballStall', (o, p) => {
      // Warm timber frame posts supporting the sunny golden-yellow & cream awning
      for (const x of [-2.68, 2.68]) {
        for (const z of [-2.35, 1.98]) {
          p(new T.CylinderGeometry(0.11, 0.12, 3.65, 10), '#a8521c', x, 1.82, z, 1, 1, 1, 0, 0, 0, 0.22);
        }
      }
      // Low honey-wood display platform counter
      p(boxGeo(5.42, 0.82, 2.72), '#b86022', 0, 0.41, 0.35, 1, 1, 1, 0, 0, 0, 0.16);
      p(boxGeo(5.60, 0.14, 2.86), '#dc8834', 0, 0.88, 0.35, 1, 1, 1, 0, 0, 0, 0.24);
      // Decorative front lacquer panels
      for (const x of [-1.72, 0, 1.72]) {
        p(boxGeo(1.42, 0.56, 0.08), '#7a3512', x, 0.42, 1.72, 1, 1, 1, 0, 0, 0, 0.14);
        p(boxGeo(1.26, 0.42, 0.09), '#ffcf48', x, 0.42, 1.73, 1, 1, 1, 0, 0, 0, 0.36);
        p(boxGeo(1.16, 0.32, 0.10), '#b84214', x, 0.42, 1.74, 1, 1, 1, 0, 0, 0, 0.22);
      }

      // Two iconic bright sunny-yellow inclined glass marble pinball cabinets matching the video 1:1!
      const ledColors = ['#ff3b5c', '#ffd93d', '#3bf56c', '#38d9ff', '#ff7ae5'];
      for (const mx of [-1.22, 1.22]) {
        // Yellow molded base & upright back marquee
        p(boxGeo(1.82, 1.98, 1.48), '#f8c622', mx, 1.92, 0.36, 1, 1, 1, 0, 0, 0, 0.28);
        p(boxGeo(1.90, 0.38, 1.54), '#ffe24d', mx, 2.94, 0.36, 1, 1, 1, 0, 0, 0, 0.34);
        // Dark red 7-segment display + chrome coin slot on top header
        p(boxGeo(0.46, 0.24, 0.08), '#23130d', mx - 0.16, 2.94, 1.13, 1, 1, 1, 0, 0, 0, 0.18);
        p(boxGeo(0.32, 0.12, 0.09), '#ff3434', mx - 0.16, 2.94, 1.15, 1, 1, 1, 0, 0, 0, 0.65);
        p(boxGeo(0.24, 0.30, 0.08), '#c7d2df', mx + 0.52, 2.92, 1.13, 1, 1, 1, 0, 0, 0, 0.48);

        // Cream inclined pinball playfield panel inside yellow frame
        p(boxGeo(1.52, 1.38, 0.12), '#f2e8ba', mx, 2.04, 1.06, 1, 1, 1, -0.26, 0, 0, 0.12);
        // Center white bone bumper + colorful glowing peg dots + red bottom target LEDs!
        o('#ffffff', mx - 0.04, 2.12, 1.14, 0.22, 0.09, 0.06, -0.26, 0, 0.32, 0.45);
        for (let r = 0; r < 3; r++) {
          for (let c = -2; c <= 2; c++) {
            const col = ledColors[(r * 3 + c + 6) % ledColors.length];
            o(col, mx + c * 0.24, 2.48 - r * 0.34, 1.04 + r * 0.09, 0.052, 0.052, 0.045, 0, 0, 0, 0.62);
          }
        }
        // Bottom row of lit red LED holes
        for (let h = 0; h < 10; h++) {
          const lit = h < 3;
          o(lit ? '#ff2d2d' : '#6b4928', mx + (h-4.5) * 0.136, 1.54, 1.24, 0.055, 0.055, 0.045, 0, 0, 0, lit ? 0.68 : 0.15);
        }

        // Front lower yellow control lip with green arcade button, dispense tray, and red pull plunger knob!
        p(boxGeo(1.86, 0.44, 0.54), '#fac924', mx, 1.16, 1.26, 1, 1, 1, 0, 0, 0, 0.30);
        p(boxGeo(0.76, 0.20, 0.12), '#592e10', mx - 0.34, 1.14, 1.52, 1, 1, 1, 0, 0, 0, 0.14);
        o('#20d658', mx + 0.32, 1.24, 1.54, 0.11, 0.11, 0.065, 0, 0, 0, 0.58);
        p(new T.CylinderGeometry(0.032, 0.032, 0.22, 8), '#dce4ee', mx + 0.72, 1.06, 1.52, 1, 1, 1, PI / 2, 0, 0, 0.45);
        o('#ee2c1e', mx + 0.72, 1.06, 1.64, 0.095, 0.095, 0.095, 0, 0, 0, 0.62);
      }

      // Sunny-orange scalloped awning valance trim
      trim(p, o, 5.8, 10, 3.605, '#d97214');
    });
    root.add(body);

    // Translucent inclined glass panes over both pinball playfields
    for (const mx of [-1.22, 1.22]) {
      const glassPane = new T.Mesh(new T.PlaneGeometry(1.52, 1.38), mats.glass);
      glassPane.position.set(mx, 2.08, 1.17);
      glassPane.rotation.x = -0.26;
      root.add(glassPane);
    }

    root.add(canopy(5.8, 10, mats.pinballAwning, 0.15));

    const welcomeMatMat = mats.makeWelcomeMat();
    const welcomeMat = new T.Mesh(new T.PlaneGeometry(4.4, 2.1), welcomeMatMat);
    welcomeMat.rotation.x = -PI / 2;
    welcomeMat.position.set(0, 0.025, 3.45);
    root.add(welcomeMat);

    const shade = Toy.shadow();
    shade.rotation.x = -PI / 2;
    shade.position.set(0.16, 0.015, 1.45);
    shade.scale.set(3.15, 1.02, 1);
    shade.material.uniforms.strength.value = 0.42;
    root.add(shade);

    const keeper = pinballBoss();
    keeper.root.position.set(3.10, 0, 1.86);
    keeper.root.rotation.y = -0.34;
    keeper.root.scale.setScalar(1.13);
    keeper.ground.position.set(3.14, 0.02, 1.90);
    keeper.ground.scale.set(0.68, 0.44, 1);
    keeper.ground.material.uniforms.strength.value = 0.44;
    root.add(keeper.root, keeper.ground);

    return { root, keeper, welcomeMat, welcomeMatMat };
  }

  // Scenic reserved empty bay for future stalls (strictly decorative)
  function emptyBay() {
    const root = new T.Group();
    const posts = [[-1.85, -1.7], [1.85, -1.7], [-1.85, 1.55], [1.85, 1.55]];
    const up = new T.Vector3(0, 1, 0);
    const vecs = posts.map(([x, z]) => {
      const post = Toy.fencePost();
      post.position.set(x, 0, z);
      post.scale.set(0.42, 0.68, 0.42);
      root.add(post);
      return new T.Vector3(x, 0.46, z);
    });
    for (const [i, j] of [[0, 1], [0, 2], [1, 3]]) {
      const d = vecs[j].clone().sub(vecs[i]);
      const rail = Toy.fenceRail();
      rail.position.lerpVectors(vecs[i], vecs[j], 0.5);
      rail.scale.set(0.042, d.length(), 0.042);
      rail.quaternion.setFromUnitVectors(up, d.normalize());
      root.add(rail);
    }
    const stand = sculpt('marketBayStand', (o, p) => {
      p(new T.CylinderGeometry(0.045, 0.055, 0.85, 8), '#8a461c', 0, 0.42, 0, 1, 1, 1, 0, 0, 0, 0.16);
      p(boxGeo(1.48, 0.92, 0.09), '#9c5424', 0, 0.98, 0.04, 1, 1, 1, -0.15, 0, 0, 0.18);
      p(boxGeo(1.30, 0.74, 0.10), '#fff4d0', 0, 0.98, 0.05, 1, 1, 1, -0.15, 0, 0, 0.08);
      // Decorative warm wooden accent bars
      p(boxGeo(0.92, 0.09, 0.11), '#c67332', 0, 1.07, 0.07, 1, 1, 1, -0.15, 0, 0, 0.12);
      p(boxGeo(0.62, 0.07, 0.11), '#de984c', 0, 0.86, 0.04, 1, 1, 1, -0.15, 0, 0, 0.12);
    });
    root.add(stand);

    const potL = flowerPot('marigold');
    potL.position.set(-1.6, 0, 1.85);
    const potR = flowerPot('hydrangea');
    potR.position.set(1.6, 0, 1.85);
    root.add(potL, potR);
    return root;
  }

  window.MarketToy = {
    boxGeo,
    createMaterials,
    player,
    vendor,
    turtleBoss,
    lotteryBoss,
    clawBoss,
    blindBoss,
    pinballBoss,
    tree,
    lantern,
    lanternPost,
    flowerPot,
    scooter,
    bench,
    shophouse,
    buntingSpan,
    gooseStall,
    turtleStall,
    lotteryStall, blindStall,
    clawStall,
    pinballStall,
    emptyBay
  };
})(THREE, Toy);
