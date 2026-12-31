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
    // 1. Sunlit Jiangnan stone flagstones with warm bevels & dappled tree light
    const flagstone = new T.ShaderMaterial({
      vertexShader: STD_VERT,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vWorld;
        ${TOY_LIT_FN}
        void main() {
          vec2 p = vWorld.xz * vec2(0.88, 1.15);
          float row = floor(p.y);
          p.x += mod(row, 2.0) * 0.48;
          vec2 cell = floor(p);
          vec2 f = fract(p);
          float h = hash21(cell);
          // Rounded stone slab interior mask
          vec2 e = min(f, 1.0 - f);
          float edge = min(e.x, e.y);
          float slab = smoothstep(0.032, 0.075, edge);
          // Warm Jiangnan stone tones
          vec3 stoneA = vec3(0.875, 0.815, 0.725);
          vec3 stoneB = vec3(0.810, 0.745, 0.650);
          vec3 stoneC = vec3(0.905, 0.855, 0.765);
          vec3 stone = mix(stoneA, stoneB, h);
          stone = mix(stone, stoneC, smoothstep(0.65, 1.0, hash21(cell + 17.3)));
          // Warm upper-left bevel highlight & subtle lower-right shadow inside each flagstone
          float bevelHi = smoothstep(0.14, 0.05, f.x) + smoothstep(0.14, 0.05, f.y);
          float bevelLo = smoothstep(0.86, 0.96, f.x) + smoothstep(0.86, 0.96, f.y);
          stone += vec3(0.055, 0.048, 0.032) * clamp(bevelHi, 0., 1.) * slab;
          stone -= vec3(0.055, 0.045, 0.035) * clamp(bevelLo, 0., 1.) * slab;
          // Painterly micro-speckle
          float speck = hash21(floor(vWorld.xz * 14.0));
          stone += (speck - 0.5) * 0.028;
          vec3 mortar = vec3(0.635, 0.562, 0.478);
          vec3 base = mix(mortar, stone, slab);
          // Gentle warm morning sun pools across the plaza
          float dapple = 0.5 + 0.5 * sin(vWorld.x * 0.45 + vWorld.z * 0.35) * cos(vWorld.x * 0.25 - vWorld.z * 0.52);
          base += vec3(0.042, 0.032, 0.012) * smoothstep(0.35, 0.85, dapple);
          // Subtle warm sidewalk highlight near the northern kerb
          float curbGlow = smoothstep(-1.4, -2.25, vWorld.z);
          base = mix(base, base * vec3(1.03, 1.02, 0.98), curbGlow);
          gl_FragColor = vec4(toyShade(base, normalize(vNormal), 0.04), 1.0);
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
    function makeAwningMat(colA1, colA2, colB1, colB2, trim) {
      return new T.ShaderMaterial({
        side: T.DoubleSide,
        vertexShader: STD_VERT,
        fragmentShader: `
          varying vec2 vUv;
          varying vec3 vNormal;
          ${TOY_LIT_FN}
          void main() {
            float s = floor(vUv.x * 12.0);
            float isA = 1.0 - mod(s, 2.0);
            vec3 aCol = mix(vec3(${colA1}), vec3(${colA2}), vUv.y);
            vec3 bCol = mix(vec3(${colB1}), vec3(${colB2}), vUv.y);
            vec3 base = mix(bCol, aCol, isA);
            float edge = abs(fract(vUv.x * 12.0) - 0.5);
            base *= 1.0 - 0.08 * smoothstep(0.45, 0.5, edge);
            if (vUv.y < 0.06) base = vec3(${trim});
            gl_FragColor = vec4(toyShade(base, normalize(vNormal), 0.12), 1.0);
          }
        `
      });
    }
    const awning = makeAwningMat('0.84, 0.20, 0.09', '0.98, 0.34, 0.16', '0.95, 0.88, 0.70', '1.0, 0.98, 0.90', '0.98, 0.76, 0.26');
    const turtleAwning = makeAwningMat('0.18, 0.62, 0.36', '0.32, 0.78, 0.44', '0.96, 0.92, 0.75', '1.0, 0.99, 0.90', '1.0, 0.78, 0.26');
    const lotteryAwning = makeAwningMat('0.76, 0.11, 0.10', '0.94, 0.22, 0.15', '0.95, 0.72, 0.20', '1.0, 0.89, 0.42', '1.0, 0.85, 0.32');
    const clawAwning = makeAwningMat('0.95, 0.72, 0.16', '1.0, 0.86, 0.34', '0.97, 0.95, 0.86', '1.0, 0.99, 0.94', '0.98, 0.56, 0.66');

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

    // 5. Jiangnan watercolor cultural mural painted on warm ivory plaster wall (echoing mural.png!)
    const mural = new T.ShaderMaterial({
      vertexShader: STD_VERT,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        ${TOY_LIT_FN}
        void main() {
          vec2 uv = vUv;
          // Warm sunlit ivory plaster stucco
          vec3 col = mix(vec3(0.96, 0.91, 0.79), vec3(1.0, 0.97, 0.87), uv.y);

          // Warm apricot sun in upper right-center
          vec2 sunP = (uv - vec2(0.64, 0.74)) * vec2(5.6, 1.0);
          float sunD = length(sunP);
          col = mix(col, vec3(0.99, 0.76, 0.35), smoothstep(0.24, 0.08, sunD) * 0.45);
          col = mix(col, vec3(0.97, 0.62, 0.25), smoothstep(0.115, 0.095, sunD));

          // Distant misty turquoise Jiangnan mountains
          float h1 = 0.50 + 0.18 * sin(uv.x * 14.0 + 0.5) + 0.09 * sin(uv.x * 27.0 + 1.8) + 0.05 * cos(uv.x * 41.0);
          float m1 = smoothstep(h1 + 0.012, h1 - 0.012, uv.y);
          vec3 hill1 = mix(vec3(0.65, 0.90, 0.78), vec3(0.28, 0.74, 0.66), clamp((uv.y - 0.28) * 1.9, 0., 1.));
          col = mix(col, hill1, m1);

          // Closer lush jade hills
          float h2 = 0.40 + 0.13 * sin(uv.x * 18.0 + 2.4) + 0.06 * cos(uv.x * 35.0);
          float m2 = smoothstep(h2 + 0.01, h2 - 0.01, uv.y);
          vec3 hill2 = mix(vec3(0.45, 0.83, 0.66), vec3(0.18, 0.64, 0.56), clamp((uv.y - 0.24) * 2.2, 0., 1.));
          col = mix(col, hill2, m2);

          // Soft cream cloud ribbon drifting across hills
          float cy = 0.58 + 0.035 * sin(uv.x * 16.0);
          float cloud = smoothstep(0.045, 0.012, abs(uv.y - cy)) * smoothstep(0.05, 0.25, sin(uv.x * 9.0 + 0.4) * 0.5 + 0.5);
          col = mix(col, vec3(1.0, 0.97, 0.89), cloud * 0.68);

          // Rippling jade Jiangnan stream along lower wall
          float riverMask = smoothstep(0.37, 0.35, uv.y) * smoothstep(0.12, 0.14, uv.y);
          vec3 river = mix(vec3(0.22, 0.68, 0.60), vec3(0.42, 0.86, 0.76), (uv.y - 0.13) * 4.2);
          float ripple = smoothstep(0.75, 0.95, sin(uv.x * 95.0 + uv.y * 28.0) * cos(uv.y * 120.0));
          river += vec3(0.25, 0.26, 0.18) * ripple * 0.55;
          col = mix(col, river, riverMask);

          // Little arched grey stone bridge near x = 0.63
          vec2 bp = (uv - vec2(0.63, 0.31)) * vec2(5.4, 1.0);
          float arch = 0.13 - bp.x * bp.x * 0.72;
          float bridge = step(abs(bp.x), 0.38) * smoothstep(arch + 0.045, arch + 0.032, bp.y) * smoothstep(arch - 0.015, arch, bp.y);
          col = mix(col, vec3(0.86, 0.79, 0.68), bridge);

          // Whitewashed Jiangnan houses with dark blue-grey curved eaves along left & right banks
          for (int h = 0; h < 4; h++) {
            float hx = h == 0 ? 0.19 : h == 1 ? 0.30 : h == 2 ? 0.79 : 0.88;
            float hw = h == 1 ? 0.042 : 0.034;
            float hh = h == 1 ? 0.14 : 0.115;
            float hy = 0.37;
            float wallM = step(abs(uv.x - hx), hw) * step(hy, uv.y) * step(uv.y, hy + hh);
            float rx = (uv.x - hx) / (hw * 1.32);
            float roofY = hy + hh + 0.032 - rx * rx * 0.022;
            float roofM = step(abs(uv.x - hx), hw * 1.28) * step(hy + hh - 0.008, uv.y) * step(uv.y, roofY);
            vec3 houseCol = uv.x > hx + hw * 0.35 ? vec3(0.86, 0.83, 0.76) : vec3(0.99, 0.97, 0.92);
            col = mix(col, houseCol, wallM);
            col = mix(col, vec3(0.22, 0.31, 0.41), roofM);
          }

          // Charming pink peach blossom puffs & green lotus accents along the bank
          for (int i = 0; i < 5; i++) {
            float fx = 0.10 + float(i) * 0.20;
            float fy = 0.39 + mod(float(i), 2.0) * 0.05;
            vec2 dp = (uv - vec2(fx, fy)) * vec2(5.5, 1.0);
            float bl = smoothstep(0.11, 0.04, length(dp));
            col = mix(col, vec3(1.0, 0.69, 0.77), bl * 0.88);
          }
          // Pink lotus blossoms near far left & right edges
          for (int s = 0; s < 2; s++) {
            float lx = s == 0 ? 0.07 : 0.93;
            vec2 lp = (uv - vec2(lx, 0.23)) * vec2(5.6, 1.0);
            float leaf = smoothstep(0.20, 0.12, length(lp * vec2(0.75, 1.35) + vec2(0., 0.05)));
            float petal = smoothstep(0.095, 0.04, length(lp - vec2(0., 0.03)));
            col = mix(col, vec3(0.38, 0.76, 0.38), leaf * 0.92);
            col = mix(col, vec3(1.0, 0.62, 0.74), petal);
          }

          // Fired grey brick plinth across lowest 13%
          if (uv.y < 0.13) {
            vec2 bp2 = uv * vec2(78.0, 24.0);
            bp2.x += mod(floor(bp2.y), 2.0) * 0.5;
            vec2 bf = fract(bp2);
            float bEdge = smoothstep(0.06, 0.12, min(min(bf.x, 1.-bf.x), min(bf.y, 1.-bf.y)));
            col = mix(vec3(0.74, 0.70, 0.65), vec3(0.55, 0.52, 0.50), bEdge);
          }

          // Soft sunlit dappled tree-leaf shadow near top edge
          float shadowBand = smoothstep(0.82, 0.99, uv.y) * (0.5 + 0.5 * sin(uv.x * 46.0 + uv.y * 12.0));
          col -= vec3(0.055, 0.045, 0.025) * shadowBand;

          gl_FragColor = vec4(mix(toyShade(col, normalize(vNormal), 0.03), col, 0.24), 1.0);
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
            float angle = atan(p.y, p.x);
            float dash = step(0.0, sin(angle * 16.0 - uTime * (1.8 + uNear * 2.8)));
            float ringInner = (1.0 - smoothstep(0.0, 0.032, abs(d + 0.13))) * dash;

            float chev = 0.0;
            for (int i = 0; i < 2; i++) {
              float cy = -0.14 + float(i) * 0.32;
              float ay = (p.y - cy) + abs(p.x) * 0.85;
              float cMask = step(abs(p.x), 0.22) * (1.0 - smoothstep(0.02, 0.055, abs(ay)));
              float pulse = 0.55 + 0.45 * sin(uTime * 4.2 - float(i) * 1.4);
              chev = max(chev, cMask * pulse);
            }

            vec3 fillCol = mix(vec3(1.0, 0.84, 0.34), vec3(1.0, 0.94, 0.55), uNear);
            vec3 col = fillCol;
            col = mix(col, vec3(1.0, 0.98, 0.82), clamp(ringOuter + chev, 0., 1.));
            col = mix(col, vec3(0.95, 0.42, 0.10), ringInner * 0.85);

            float baseA = inside * (0.28 + 0.18 * uNear);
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

    // 9. Soft sunlit speckled meadow grass for the southern street verge
    const meadow = new T.ShaderMaterial({
      vertexShader: STD_VERT,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vWorld;
        ${TOY_LIT_FN}
        void main() {
          vec2 p = vWorld.xz;
          float g1 = hash21(floor(p * 14.0));
          float g2 = hash21(floor(p * 4.5));
          float wave = 0.5 + 0.5 * sin(p.x * 0.55 + p.y * 0.35) * cos(p.x * 0.32 - p.y * 0.48);
          vec3 base = mix(vec3(0.47, 0.76, 0.28), vec3(0.60, 0.85, 0.34), g2 * 0.55 + wave * 0.45);
          base += (g1 - 0.5) * 0.048;
          // Delicate scattered wild daisies & clover flecks
          vec2 cell = floor(p * 2.2);
          vec2 cf = fract(p * 2.2) - 0.5;
          float fh = hash21(cell + 9.1);
          if (fh > 0.82 && length(cf) < 0.09) {
            base = fh > 0.91 ? vec3(1.0, 0.98, 0.82) : vec3(1.0, 0.78, 0.82);
          }
          // Subtle soft vignette darkening far toward bottom edge
          float edgeFade = smoothstep(4.8, 12.5, p.y);
          base *= mix(1.0, 0.90, edgeFade);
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
      flagstone, turf, wood, awning, turtleAwning, lotteryAwning, clawAwning, glass,
      mural, roofTile, welcomeMat, makeWelcomeMat, ripple, meadow, makeDustMat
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
        o('#2f191d', s * 0.118, 0.285, 0.275, 0.044, 0.056, 0.025, 0, s * 0.24, 0, 0.24);
        o('#ffffff', s * 0.118 - 0.014, 0.306, 0.296, 0.015, 0.018, 0.01, 0, 0, 0, 0.3);
        o('#ffe4ca', s * 0.118 + 0.014, 0.268, 0.294, 0.008, 0.008, 0.008, 0, 0, 0, 0.1);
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
      o('#1c8496', -0.10, 0.24, -0.01, 0.19, 0.28, 0.21, 0, 0.1, 0.03, 0.07);
      o('#1c8496', 0.10, 0.24, -0.01, 0.19, 0.28, 0.21, 0, -0.1, -0.03, 0.07);
      o('#166f7f', 0, 0.24, -0.08, 0.24, 0.27, 0.18, 0, 0, 0, 0.06);
      for (let i = 0; i < 4; i++) {
        o('#fff1cf', 0, 0.39 - i * 0.105, 0.21, 0.075, 0.018, 0.018, 0, 0, 0, 0.12);
      }
      o('#fff9ec', -0.20, 0.36, 0.05, 0.075, 0.18, 0.11, 0.1, 0.1, 0.2, 0.05);
      o('#b2cde0', -0.205, 0.25, 0.12, 0.068, 0.018, 0.04, 0, 0, 0.15, 0.05);
      p(new T.CylinderGeometry(0.085, 0.075, 0.24, 12), '#1c8496', -0.29, 0.30, 0, 1, 1, 1, 0, 0, 0.55, 0.07);
      o('#f2b890', -0.34, 0.16, 0.03, 0.068, 0.068, 0.068, 0, 0, 0, 0.06);
    });

    const thumbMesh = sculpt('marketVendorThumbArm', (o, p) => {
      p(new T.CylinderGeometry(0.085, 0.075, 0.22, 12), '#1c8496', 0.05, -0.04, 0.02, 1, 1, 1, 0.3, 0, -0.52, 0.07);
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
        o(col, x, y, z, rx, ry, rz, 0, 0, 0, 0.08, v => 0.86 + 0.18 * Math.max(-0.5, v.y));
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
        const h = z > 0 ? 2.95 : 3.42;
        p(new T.CylinderGeometry(0.11, 0.13, h, 12), '#c43e1b', x, h / 2, z, 1, 1, 1, 0, 0, 0, 0.24);
        p(new T.CylinderGeometry(0.15, 0.15, 0.11, 12), '#ffc544', x, 0.16, z, 1, 1, 1, 0, 0, 0, 0.38);
        p(new T.CylinderGeometry(0.145, 0.145, 0.10, 12), '#ffc544', x, h - 0.11, z, 1, 1, 1, 0, 0, 0, 0.38);
      }
      p(boxGeo(6.3, 0.16, 0.22), '#9c3114', 0, 2.92, 2.15, 1, 1, 1, 0, 0, 0, 0.2);
      p(boxGeo(6.3, 0.16, 0.22), '#9c3114', 0, 3.38, -2.25, 1, 1, 1, 0, 0, 0, 0.2);
      const flaps = 12, span = 6.4;
      for (let i = 0; i < flaps; i++) {
        const fx = -span / 2 + (i + 0.5) * (span / flaps);
        o(i % 2 === 0 ? '#ef4320' : '#fff4d4', fx, 2.80, 2.38, span / flaps * 0.52, 0.23, 0.085, 0, 0, 0, 0.14);
        if (i % 2 === 0) o('#fff7b0', fx, 2.68, 2.26, 0.068, 0.068, 0.068, 0, 0, 0, 0.55);
      }
      for (const s of [-1, 1]) {
        o('#ffbe32', s * 3.26, 2.92, 2.22, 0.14, 0.14, 0.14, 0, 0, 0, 0.42);
      }
    });
    root.add(frame);

    const awningRoof = new T.Mesh(boxGeo(6.48, 0.12, 3.35), mats.awning);
    awningRoof.position.set(0, 3.16, 0.78);
    awningRoof.rotation.x = 0.20;
    root.add(awningRoof);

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
      p(new T.CylinderGeometry(0.04, 0.045, 1.24, 8), '#8a4319', -0.44, 0.58, 0.05, 1, 1, 1, -0.14, 0, 0.06, 0.16);
      p(new T.CylinderGeometry(0.04, 0.045, 1.24, 8), '#8a4319', 0.44, 0.58, 0.05, 1, 1, 1, -0.14, 0, -0.06, 0.16);
      p(new T.CylinderGeometry(0.036, 0.04, 1.18, 8), '#733412', 0, 0.55, -0.26, 1, 1, 1, 0.34, 0, 0, 0.14);
      p(boxGeo(1.18, 0.90, 0.08), '#a85b27', 0, 0.88, 0.04, 1, 1, 1, -0.14, 0, 0, 0.18);
      p(boxGeo(1.02, 0.74, 0.09), '#fff8d4', 0, 0.88, 0.05, 1, 1, 1, -0.14, 0, 0, 0.08);
    });
    easel.position.set(4.38, 0, 1.12);
    easel.rotation.y = -0.18;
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
    const trackMesh = new T.Mesh(boxGeo(5.1, 0.14, 2.85), mats.turf);
    trackMesh.position.set(0, 0.12, -0.25);
    root.add(trackMesh);

    const body = sculpt('marketTurtleBooth', (o, p) => {
      // Four varnished emerald-gold canopy pillars
      for (const [x, z] of [[-2.62, 2.05], [2.62, 2.05], [-2.62, -2.15], [2.62, -2.15]]) {
        const h = z > 0 ? 2.95 : 3.38;
        p(new T.CylinderGeometry(0.11, 0.13, h, 12), '#2b8a4e', x, h / 2, z, 1, 1, 1, 0, 0, 0, 0.24);
        p(new T.CylinderGeometry(0.15, 0.15, 0.11, 12), '#ffd048', x, 0.16, z, 1, 1, 1, 0, 0, 0, 0.4);
        p(new T.CylinderGeometry(0.145, 0.145, 0.10, 12), '#ffd048', x, h - 0.12, z, 1, 1, 1, 0, 0, 0, 0.4);
      }
      // White chalk lane lines & checkered finish strip on miniature turf track!
      for (const lz of [-0.95, -0.25, 0.45]) {
        p(boxGeo(4.75, 0.03, 0.06), '#fff9de', 0, 0.20, lz, 1, 1, 1, 0, 0, 0, 0.1);
      }
      // Miniature checkered finish gate on the right end of the track
      for (let i = 0; i < 6; i++) {
        p(boxGeo(0.18, 0.04, 0.42), i % 2 === 0 ? '#fffbe8' : '#2a242c', 2.02, 0.205, -1.30 + i * 0.42, 1, 1, 1, 0, 0, 0, 0.15);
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
        p(boxGeo(1.28, 0.54, 0.08), '#ffcb46', cx, 0.46, 2.26, 1, 1, 1, 0, 0, 0, 0.35);
        p(boxGeo(1.12, 0.40, 0.09), '#3b9c5c', cx, 0.46, 2.27, 1, 1, 1, 0, 0, 0, 0.18);
      }
      // Shiny brass race-start bell & little betting slips on the counter!
      p(new T.CylinderGeometry(0.18, 0.22, 0.05, 14), '#8a4618', 1.75, 1.05, 1.85, 1, 1, 1, 0, 0, 0, 0.2);
      o('#ffd43e', 1.75, 1.15, 1.85, 0.15, 0.12, 0.15, 0, 0, 0, 0.55);
      o('#ff5228', 1.75, 1.27, 1.85, 0.045, 0.045, 0.045, 0, 0, 0, 0.45);
      // Four colored bet plaques along the counter edge (matching 1~4号 turtles!)
      const bCols = ['#44b84a', '#22a8c4', '#e65232', '#f0b61e'];
      for (let i = 0; i < 4; i++) {
        p(boxGeo(0.42, 0.06, 0.36), bCols[i], -1.65 + i * 0.65, 1.05, 1.90, 1, 1, 1, 0, 0, 0, 0.3);
      }
      // Scalloped emerald & cream valance + glowing bulbs
      const flaps = 10, span = 5.6;
      for (let i = 0; i < flaps; i++) {
        const fx = -span / 2 + (i + 0.5) * (span / flaps);
        o(i % 2 === 0 ? '#2f9653' : '#fff6d8', fx, 2.82, 2.28, span / flaps * 0.52, 0.22, 0.085, 0, 0, 0, 0.18);
        if (i % 2 === 0) o('#fff8b0', fx, 2.68, 2.15, 0.068, 0.068, 0.068, 0, 0, 0, 0.6);
      }
    });
    root.add(body);

    const counterTop = new T.Mesh(boxGeo(5.38, 0.13, 0.96), mats.wood);
    counterTop.position.set(0, 0.96, 1.85);
    root.add(counterTop);

    const awningRoof = new T.Mesh(boxGeo(5.7, 0.12, 3.35), mats.turtleAwning);
    awningRoof.position.set(0, 3.16, 0.72);
    awningRoof.rotation.x = 0.20;
    root.add(awningRoof);

    // Four adorable miniature 3D turtles waddling along the booth's miniature lanes!
    const miniTurtles = [];
    const miniSpecs = [
      { id: 'm0', shell: '#44b84a', band: '#f03b24', z: -1.25 },
      { id: 'm1', shell: '#22a8c4', band: '#ffc928', z: -0.60 },
      { id: 'm2', shell: '#e65232', band: '#fff8e2', z: 0.05 },
      { id: 'm3', shell: '#f0b61e', band: '#735ce8', z: 0.70 }
    ];
    for (let i = 0; i < miniSpecs.length; i++) {
      const ms = miniSpecs[i];
      const tMesh = sculpt('marketMiniTurtle_' + ms.id, (o) => {
        o(ms.shell, 0, 0.22, 0, 0.34, 0.22, 0.27, 0, 0, 0, 0.38);
        o('#86d96c', 0.36, 0.22, 0, 0.14, 0.12, 0.12, 0, 0, 0, 0.14);
        o(ms.band, 0.35, 0.28, 0, 0.13, 0.04, 0.13, 0, 0, 0, 0.25);
        for (const [lx, lz] of [[0.18, 0.22], [0.18, -0.22], [-0.18, 0.22], [-0.18, -0.22]]) {
          o('#86d96c', lx, 0.09, lz, 0.09, 0.07, 0.08, 0, 0, 0, 0.12);
        }
      });
      tMesh.position.set(-1.5 + i * 0.5, 0.19, ms.z);
      tMesh.scale.setScalar(0.82);
      root.add(tMesh);
      miniTurtles.push({ mesh: tMesh, phase: i * 1.65, z: ms.z });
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

    return { root, miniTurtles, welcomeMat, welcomeMatMat };
  }

  // Stall 3: 「刮彩票」 Lucky Scratch-Off Lottery Booth!
  function lotteryStall(mats) {
    const root = new T.Group();
    const body = sculpt('marketLotteryBooth', (o, p) => {
      // Crimson-lacquer & gold lucky pavilion pillars and back display board
      for (const [x, z] of [[-2.55, 2.05], [2.55, 2.05], [-2.55, -2.15], [2.55, -2.15]]) {
        const h = z > 0 ? 2.95 : 3.38;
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
        p(boxGeo(1.28, 0.56, 0.08), '#ffbe38', cx, 0.46, 2.26, 1, 1, 1, 0, 0, 0, 0.36);
        p(boxGeo(1.12, 0.42, 0.09), '#c72b1e', cx, 0.46, 2.27, 1, 1, 1, 0, 0, 0, 0.18);
      }
      // Fanned neat stacks of red-and-gold scratch cards across the counter!
      for (let i = 0; i < 6; i++) {
        const tx = -1.75 + i * 0.58;
        p(boxGeo(0.42, 0.06, 0.58), i % 2 === 0 ? '#ef3b22' : '#ffba26', tx, 1.04, 1.88, 1, 1, 1, 0, (i - 2.5) * 0.06, 0, 0.26);
        p(boxGeo(0.30, 0.07, 0.30), '#d9dde6', tx, 1.045, 1.92, 1, 1, 1, 0, (i - 2.5) * 0.06, 0, 0.42);
      }
      // Cute 3D Golden Lucky Cat figurine waving on the right corner of the counter!
      o('#fff7df', 1.95, 1.24, 1.82, 0.22, 0.24, 0.20, 0, -0.25, 0, 0.28);
      o('#fff7df', 1.95, 1.54, 1.82, 0.23, 0.20, 0.20, 0, -0.25, 0, 0.28);
      o('#ff4b2c', 1.95, 1.38, 1.94, 0.21, 0.05, 0.18, 0, 0, 0, 0.22);
      o('#ffd232', 1.95, 1.34, 2.02, 0.07, 0.07, 0.06, 0, 0, 0, 0.48);
      for (const s of [-1, 1]) {
        p(new T.CylinderGeometry(0.01, 0.08, 0.16, 4), '#ff7c7c', 1.95 + s * 0.14, 1.74, 1.82, 1, 1, 1, 0, 0, -s * 0.25, 0.2);
      }
      // Scalloped crimson & gold valance + bulbs
      const flaps = 10, span = 5.6;
      for (let i = 0; i < flaps; i++) {
        const fx = -span / 2 + (i + 0.5) * (span / flaps);
        o(i % 2 === 0 ? '#cc2419' : '#ffcf48', fx, 2.82, 2.28, span / flaps * 0.52, 0.22, 0.085, 0, 0, 0, 0.22);
        if (i % 2 === 0) o('#fff8b5', fx, 2.68, 2.15, 0.068, 0.068, 0.068, 0, 0, 0, 0.6);
      }
    });
    root.add(body);

    const counterTop = new T.Mesh(boxGeo(5.36, 0.13, 0.96), mats.wood);
    counterTop.position.set(0, 0.96, 1.85);
    root.add(counterTop);

    const awningRoof = new T.Mesh(boxGeo(5.7, 0.12, 3.65), mats.lotteryAwning);
    awningRoof.position.set(0, 3.16, 0.55);
    awningRoof.rotation.x = 0.19;
    root.add(awningRoof);

    // Two swaying mini red lanterns under the eaves!
    const lanterns = [];
    for (const lx of [-2.25, 2.25]) {
      const l = lantern();
      l.root.position.set(lx, 2.84, 2.22);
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

    return { root, lanterns, welcomeMat, welcomeMatMat };
  }

  // Stall 4: 「抓娃娃」 Pastel Teal & Sakura-Pink Twin Arcade Claw Machines (matching right side of street.png!)
  function clawStall(mats) {
    const root = new T.Group();
    const body = sculpt('marketClawBooth', (o, p) => {
      // Back sunlit shopframe & canopy supports
      for (const [x, z] of [[-2.75, 2.0], [2.75, 2.0], [-2.75, -2.1], [2.75, -2.1]]) {
        const h = z > 0 ? 3.12 : 3.55;
        p(new T.CylinderGeometry(0.10, 0.12, h, 10), '#e5922b', x, h / 2, z, 1, 1, 1, 0, 0, 0, 0.24);
      }
      // Two adorable side-by-side pastel arcade claw machines (Left: Mint Teal, Right: Sakura Pink!)
      const machines = [
        { cx: -1.18, main: '#57d4c8', dark: '#2ca99e', accent: '#c9faf4' },
        { cx: 1.18, main: '#ff8fb1', dark: '#e2628b', accent: '#ffe1ec' }
      ];
      for (const m of machines) {
        // Lower cabinet base & prize dispenser door
        p(boxGeo(1.92, 1.15, 1.72), m.main, m.cx, 0.575, 0.85, 1, 1, 1, 0, 0, 0, 0.26);
        p(boxGeo(0.72, 0.56, 0.12), m.dark, m.cx - 0.35, 0.45, 1.70, 1, 1, 1, 0, 0, 0, 0.18);
        // Arcade control deck with joystick + glowing red drop button!
        p(boxGeo(1.88, 0.16, 0.42), m.accent, m.cx, 1.16, 1.82, 1, 1, 1, 0.18, 0, 0, 0.22);
        p(new T.CylinderGeometry(0.03, 0.03, 0.22, 8), '#e0e6ec', m.cx - 0.32, 1.30, 1.86, 1, 1, 1, 0, 0, 0, 0.4);
        o('#ff4834', m.cx - 0.32, 1.41, 1.86, 0.085, 0.085, 0.085, 0, 0, 0, 0.45);
        p(new T.CylinderGeometry(0.11, 0.12, 0.08, 12), '#ffca2c', m.cx + 0.32, 1.25, 1.86, 1, 1, 1, 0, 0, 0, 0.42);
        // Four slim showcase corner pillars + cream interior floor & back panel
        p(boxGeo(1.78, 1.42, 0.14), '#fff9ec', m.cx, 1.86, 0.04, 1, 1, 1, 0, 0, 0, 0.1);
        p(boxGeo(1.82, 0.08, 1.62), '#fff5dc', m.cx, 1.18, 0.85, 1, 1, 1, 0, 0, 0, 0.1);
        for (const [px, pz] of [[-0.88, 1.64], [0.88, 1.64], [-0.88, 0.06], [0.88, 0.06]]) {
          p(boxGeo(0.15, 1.46, 0.15), m.main, m.cx + px, 1.88, pz, 1, 1, 1, 0, 0, 0, 0.28);
        }
        // Rounded pastel cabinet crown / marquee top!
        p(boxGeo(1.96, 0.34, 1.78), m.main, m.cx, 2.74, 0.85, 1, 1, 1, 0, 0, 0, 0.3);
        p(boxGeo(1.52, 0.18, 0.10), '#fff9cc', m.cx, 2.74, 1.72, 1, 1, 1, 0, 0, 0, 0.45);
        // Tiny chrome-gold claw hanging inside the showcase
        p(new T.CylinderGeometry(0.02, 0.02, 0.45, 8), '#c8d0dc', m.cx + 0.1, 2.38, 0.92, 1, 1, 1, 0, 0, 0, 0.45);
        o('#ffd042', m.cx + 0.1, 2.12, 0.92, 0.12, 0.10, 0.12, 0, 0, 0, 0.48);
        // Cute colorful miniature plushie pile visible behind the glass!
        const plushSpecs = [
          [-0.45, 1.38, 1.05, '#fffdf5'], [0.05, 1.42, 0.92, '#ffb2c6'],
          [0.52, 1.38, 1.08, '#ffd478'], [-0.22, 1.44, 0.55, '#c7c5d0'],
          [0.32, 1.46, 0.58, '#fff2b0']
        ];
        for (const [ox, oy, oz, col] of plushSpecs) {
          o(col, m.cx + ox, oy, oz, 0.22, 0.22, 0.20, 0, 0, 0, 0.12);
          o('#301a1e', m.cx + ox - 0.06, oy + 0.04, oz + 0.18, 0.03, 0.035, 0.02, 0, 0, 0, 0.2);
          o('#301a1e', m.cx + ox + 0.06, oy + 0.04, oz + 0.18, 0.03, 0.035, 0.02, 0, 0, 0, 0.2);
        }
      }
      // Sunny yellow & cream scalloped valance along awning front
      const flaps = 10, span = 5.8;
      for (let i = 0; i < flaps; i++) {
        const fx = -span / 2 + (i + 0.5) * (span / flaps);
        o(i % 2 === 0 ? '#ffc42e' : '#fff9e6', fx, 2.98, 2.25, span / flaps * 0.52, 0.22, 0.085, 0, 0, 0, 0.18);
        if (i % 2 === 0) o('#fffce0', fx, 2.84, 2.12, 0.068, 0.068, 0.068, 0, 0, 0, 0.6);
      }
    });
    root.add(body);

    // Glossy translucent front glass panes on both claw machines
    for (const cx of [-1.18, 1.18]) {
      const glassPane = new T.Mesh(new T.PlaneGeometry(1.66, 1.38), mats.glass);
      glassPane.position.set(cx, 1.88, 1.66);
      root.add(glassPane);
    }

    const awningRoof = new T.Mesh(boxGeo(5.9, 0.12, 3.6), mats.clawAwning);
    awningRoof.position.set(0, 3.32, 0.55);
    awningRoof.rotation.x = 0.19;
    root.add(awningRoof);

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

    return { root, welcomeMat, welcomeMatMat };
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
    lotteryStall,
    clawStall,
    emptyBay
  };
})(THREE, Toy);
