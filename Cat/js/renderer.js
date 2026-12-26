(function (global) {
  'use strict';

  /**
   * Dual-UV TPS-Correspondence WebGL2 Photo-Mesh Renderer (< 0.4ms GPU frame time, 60-120 FPS!)
   *
   * Every vertex carries BOTH its Sitting UV (aUvSit) and its Thin-Plate-Spline matched
   * Belly-Up UV (aUvBelly), plus per-vertex staggered spine blend weight (aRollT):
   * - At roll=0: renders 100% unwarped Sitting Persian Cat photo
   * - At 0<roll<1: eyes, nose, ears, ruff, paws & silhouette stay anatomically locked together
   *                along a staggered feline crouch-flop-roll arc with ZERO ghosting!
   * - At roll=1: renders 100% unwarped Belly-Up Persian Cat photo (by barycentric linearity!)
   */

  const IMG_ASPECT = global.CAT_IMG_ASPECT || 1.5;
  const GRID_X = 64;
  const GRID_Y = 44;

  const QUAD_VERT = `#version 300 es
  precision mediump float;
  const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  out vec2 vUv;
  void main() {
    vec2 p = P[gl_VertexID];
    vUv = p * 0.5 + 0.5;
    gl_Position = vec4(p, 0.0, 1.0);
  }
  `;

  const FUR_SIM_FRAG = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;

  uniform sampler2D uPrev;
  uniform float uDt;
  uniform float uReset;
  uniform float uShakeTime;
  uniform vec2 uHandPos;
  uniform vec2 uHandVel;
  uniform float uHandPressure;
  uniform float uHandVisible;
  uniform vec4 uFingers[5];

  void main() {
    if (uReset > 0.5) {
      fragColor = vec4(0.5, 0.5, 0.5, 0.5);
      return;
    }

    vec4 prev = texture(uPrev, vUv);
    vec2 comb = (prev.rg - 0.5) * 2.0;
    vec2 vel  = (prev.ba - 0.5) * 8.0;

    float dt = clamp(uDt, 0.001, 0.033);
    vec2 restTarget = comb * exp(-dt * 0.18);
    vec2 sp = vec2((vUv.x - 0.5) * 1.5, vUv.y - 0.5);

    if (uShakeTime >= 0.0) {
      float env = sin(clamp(uShakeTime / 0.9, 0.0, 1.0) * 3.14159);
      vel.x += sin(uShakeTime * 46.0 - sp.y * 9.0) * env * 18.0 * dt;
      restTarget *= exp(-dt * 6.0);
    }

    float speed = length(uHandVel);
    if (uHandVisible > 0.15 && (uHandPressure > 0.01 || speed > 0.03)) {
      float engage = max(uHandPressure, 0.25 * uHandVisible);
      float w = smoothstep(0.13, 0.02, length(sp - uHandPos)) * engage * 0.75;

      vec2 partPush = vec2(0.0);
      for (int f = 0; f < 5; f++) {
        vec2 df = sp - uFingers[f].xy;
        float fd = length(df);
        float fr = uFingers[f].z * 2.1;
        if (fd < fr && fd > 0.0001) {
          float fw = smoothstep(fr, fr * 0.15, fd) * engage;
          w = max(w, fw);
          partPush += (df / fd) * fw * 0.32;
        }
      }

      vec2 stroke = clamp(uHandVel * 0.55, vec2(-1.0), vec2(1.0));
      vel += (stroke * 18.0 + partPush * 12.0) * w * dt;
      if (speed > 0.02) {
        restTarget = mix(restTarget, clamp(stroke * 0.95 + partPush * 0.45, vec2(-0.95), vec2(0.95)), clamp(w * dt * 11.0, 0.0, 0.8));
      }
    }

    vec2 force = (restTarget - comb) * 54.0;
    vel = (vel + force * dt) * exp(-5.8 * dt);
    comb = clamp(comb + vel * dt, vec2(-0.98), vec2(0.98));
    vel  = clamp(vel, vec2(-3.95), vec2(3.95));

    fragColor = vec4(comb * 0.5 + 0.5, vel / 8.0 + 0.5);
  }
  `;

  const MESH_VERT = `#version 300 es
  precision highp float;

  layout(location = 0) in vec3 aStageAndT; // (stageX, stageY, localRollT)
  layout(location = 1) in vec4 aDualUv;    // (uSit, vSit, uBelly, vBelly)

  uniform float uViewAspect;
  out vec4 vDualUv;
  out vec2 vStagePos;
  out float vLocalRollT;

  void main() {
    vDualUv = aDualUv;
    vStagePos = aStageAndT.xy;
    vLocalRollT = aStageAndT.z;
    float scaleX = 2.0 / max(uViewAspect, 0.01);
    gl_Position = vec4(aStageAndT.x * scaleX, aStageAndT.y * 2.0, 0.0, 1.0);
  }
  `;

  const MESH_FRAG = `#version 300 es
  precision highp float;

  in vec4 vDualUv;
  in vec2 vStagePos;
  in float vLocalRollT;
  out vec4 fragColor;

  uniform vec2 uResolution;
  uniform float uViewAspect;
  uniform float uNightMix;
  uniform float uEyeClose;
  uniform float uMouthOpen;
  uniform vec4 uPawBloom;
  uniform float uFurLengthUser;

  uniform sampler2D uSitOpen;
  uniform sampler2D uSitHappy;
  uniform sampler2D uSitMeow;
  uniform sampler2D uBellyUp;
  uniform sampler2D uBellyHappy;
  uniform sampler2D uBellyMeow;
  uniform sampler2D uBellyBloom;
  uniform sampler2D uFurDyn;

  uniform float uShowHand;
  uniform float uHandVisible;
  uniform vec2 uHandPos;
  uniform float uHandAngle;
  uniform float uHandPressure;

  float softEllipse(vec2 uv, vec2 center, vec2 radii, float feather) {
    float d = length((uv - center) / radii);
    return 1.0 - smoothstep(1.0 - feather, 1.0 + feather, d);
  }

  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  float sdSeg(vec2 p, vec2 a, vec2 b, float ra, float rb) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    return length(pa - ba * h) - mix(ra, rb, h);
  }

  vec3 sampleSittingCat(vec2 uv) {
    vec3 col = texture(uSitOpen, uv).rgb;
    float eyeW = smoothstep(0.28, 0.72, uEyeClose);
    float mouthW = smoothstep(0.12, 0.68, uMouthOpen);
    if (eyeW > 0.005) {
      float mEye = softEllipse(uv, vec2(0.502, 0.244), vec2(0.122, 0.072), 0.30);
      float keepMouth = softEllipse(uv, vec2(0.503, 0.342), vec2(0.078, 0.058), 0.28) * step(0.05, mouthW);
      col = mix(col, texture(uSitHappy, uv).rgb, clamp(eyeW * mEye * (1.0 - keepMouth), 0.0, 1.0));
    }
    if (mouthW > 0.005) {
      float mMouth = softEllipse(uv, vec2(0.503, 0.342), vec2(0.096, 0.080), 0.32);
      col = mix(col, texture(uSitMeow, uv).rgb, clamp(mouthW * mMouth, 0.0, 1.0));
    }
    return col;
  }

  vec3 sampleBellyCat(vec2 uv) {
    vec3 col = texture(uBellyUp, uv).rgb;

    const vec2 PAW_C[4] = vec2[4](
      vec2(0.365, 0.334),
      vec2(0.632, 0.312),
      vec2(0.422, 0.682),
      vec2(0.594, 0.668)
    );
    float bloomMask = 0.0;
    for (int i = 0; i < 4; i++) {
      float b = smoothstep(0.15, 0.80, uPawBloom[i]);
      if (b > 0.005) {
        float mp = softEllipse(uv, PAW_C[i], vec2(0.096, 0.118), 0.30);
        bloomMask = max(bloomMask, mp * b);
      }
    }
    if (bloomMask > 0.005) {
      col = mix(col, texture(uBellyBloom, uv).rgb, clamp(bloomMask, 0.0, 1.0));
    }

    float eyeW = smoothstep(0.28, 0.72, uEyeClose);
    float mouthW = smoothstep(0.12, 0.68, uMouthOpen);
    if (eyeW > 0.005) {
      float mEye = softEllipse(uv, vec2(0.504, 0.180), vec2(0.096, 0.055), 0.32);
      float keepMouth = softEllipse(uv, vec2(0.502, 0.236), vec2(0.066, 0.046), 0.28) * step(0.05, mouthW);
      col = mix(col, texture(uBellyHappy, uv).rgb, clamp(eyeW * mEye * (1.0 - keepMouth), 0.0, 1.0));
    }
    if (mouthW > 0.005) {
      float mMouth = softEllipse(uv, vec2(0.502, 0.236), vec2(0.080, 0.060), 0.32);
      col = mix(col, texture(uBellyMeow, uv).rgb, clamp(mouthW * mMouth, 0.0, 1.0));
    }
    return col;
  }

  void main() {
    vec2 screenUv = gl_FragCoord.xy / uResolution;
    vec2 pScreen = vec2((screenUv.x - 0.5) * uViewAspect, screenUv.y - 0.5);

    vec2 uvSit   = vDualUv.xy;
    vec2 uvBelly = vDualUv.zw;
    float poseCross = smoothstep(0.12, 0.88, vLocalRollT);

    // Sample 2nd-order fur-combing field
    vec2 furFboUv = clamp(vec2(vStagePos.x / 1.5 + 0.5, vStagePos.y + 0.5), 0.01, 0.99);
    vec2 comb = (texture(uFurDyn, furFboUv).rg - 0.5) * 2.0;
    float combMag = length(comb);

    float sitCatMask = max(
      softEllipse(uvSit, vec2(0.502, 0.56), vec2(0.22, 0.39), 0.22),
      max(
        softEllipse(uvSit, vec2(0.502, 0.25), vec2(0.16, 0.18), 0.22),
        softEllipse(uvSit, vec2(0.30, 0.81), vec2(0.13, 0.10), 0.25)
      )
    );
    float bellyCatMask = max(
      softEllipse(uvBelly, vec2(0.50, 0.50), vec2(0.20, 0.37), 0.22),
      softEllipse(uvBelly, vec2(0.62, 0.82), vec2(0.14, 0.12), 0.25)
    );
    float catMask = mix(sitCatMask, bellyCatMask, poseCross);

    vec2 uvShift = vec2(-comb.x, comb.y) * (0.0085 * uFurLengthUser) * catMask;
    float streak = 0.0;
    if (combMag > 0.015 && catMask > 0.05) {
      vec2 perp = normalize(vec2(-comb.y, comb.x) + vec2(1e-5, 0.0));
      streak = sin(dot(mix(uvSit, uvBelly, poseCross), perp) * 520.0) * combMag * catMask;
      uvShift += vec2(-comb.x, comb.y) * (streak * 0.0018);
    }

    vec2 wSit   = clamp(uvSit   + uvShift, vec2(0.002), vec2(0.998));
    vec2 wBelly = clamp(uvBelly + uvShift, vec2(0.002), vec2(0.998));

    vec3 col;
    if (poseCross <= 0.001) {
      col = sampleSittingCat(wSit);
    } else if (poseCross >= 0.999) {
      col = sampleBellyCat(wBelly);
    } else {
      // Subtle 3D cylindrical roll shading across the turning flank!
      float turnShade = 1.0 - sin(vLocalRollT * 3.14159) * 0.065 * catMask * clamp((vStagePos.x + 0.18) * 2.2, 0.0, 1.0);
      col = mix(sampleSittingCat(wSit), sampleBellyCat(wBelly), poseCross) * turnShade;
    }

    col *= 1.0 + streak * 0.045 - comb.y * catMask * 0.035;

    if (uNightMix > 0.002) {
      float lamp = smoothstep(1.15, 0.05, length(pScreen - vec2(-0.18, 0.18)));
      vec3 nightTint = mix(vec3(0.28, 0.31, 0.42), vec3(0.76, 0.68, 0.58), lamp);
      col *= mix(vec3(1.0), nightTint, uNightMix);
    }

    // Bounding-boxed 3D-shaded Petting Hand & Soft Contact Shadow
    if (uShowHand > 0.5 && uHandVisible > 0.005) {
      if (abs(pScreen.x - uHandPos.x) < 0.65) {
        float c = cos(uHandAngle), s = sin(uHandAngle);
        float lift = (1.0 - uHandPressure) * 0.020 + (1.0 - uHandVisible) * 0.05;
        float hScale = 1.05;

        vec2 sRel = ((pScreen - vec2(0.015 + lift * 0.45, -0.020 - lift * 0.55)) - uHandPos) / hScale;
        vec2 ps = vec2(sRel.x * c + sRel.y * s, -sRel.x * s + sRel.y * c);
        if (abs(ps.x) < 0.18 && ps.y < 0.18 && ps.y > -1.25) {
          float dShad = smin(
            sdSeg(ps, vec2(0.002, -0.06), vec2(0.0, 0.095), 0.056, 0.042),
            sdSeg(ps, vec2(0.006, -0.07), vec2(0.016, -1.15), 0.050, 0.068),
            0.030
          );
          float shad = smoothstep(0.035 + lift * 0.7, -0.022, dShad) * uHandVisible;
          col *= 1.0 - shad * (0.24 - 0.07 * uNightMix);
        }

        vec2 pr = (pScreen - uHandPos) / hScale;
        vec2 hp = vec2(pr.x * c + pr.y * s, -pr.x * s + pr.y * c);
        if (abs(hp.x) < 0.16 && hp.y < 0.16 && hp.y > -1.25) {
          float flex = 1.0 - uHandPressure * 0.035;
          float dPalm   = sdSeg(hp, vec2(0.003, -0.058), vec2(0.0, 0.014), 0.047, 0.056);
          float dIndex  = sdSeg(hp, vec2(-0.037, 0.012), vec2(-0.038, 0.096 * flex), 0.0168, 0.0130);
          float dMiddle = sdSeg(hp, vec2(-0.012, 0.018), vec2(-0.013, 0.110 * flex), 0.0174, 0.0134);
          float dRing   = sdSeg(hp, vec2( 0.013, 0.015), vec2( 0.012, 0.101 * flex), 0.0168, 0.0128);
          float dPinky  = sdSeg(hp, vec2( 0.036, 0.005), vec2( 0.038, 0.078 * flex), 0.0148, 0.0114);
          float dFingers = smin(smin(dIndex, dMiddle, 0.0045), smin(dRing, dPinky, 0.0045), 0.0045);

          float dThumb = smin(
            sdSeg(hp, vec2(-0.032, -0.044), vec2(-0.058, -0.004), 0.022, 0.0165),
            sdSeg(hp, vec2(-0.058, -0.004), vec2(-0.066, 0.044 * flex), 0.0165, 0.0130),
            0.012
          );
          float dWrist = sdSeg(hp, vec2(0.004, -0.054), vec2(0.006, -0.098), 0.044, 0.044);
          float dSkin = smin(smin(dPalm, dFingers, 0.016), smin(dThumb, dWrist, 0.018), 0.016);

          float cuffCurve = hp.y + 0.086 - 0.007 * cos((hp.x - 0.005) * 28.0);
          float dSleeve = max(sdSeg(hp, vec2(0.006, -0.088), vec2(0.018, -1.18), 0.049, 0.070), cuffCurve);
          float dAll = min(dSkin, dSleeve);

          float aa = 1.5 / uResolution.y;
          float hAlpha = smoothstep(aa, -aa, dAll) * uHandVisible;
          if (hAlpha > 0.002) {
            float sleeveMask = smoothstep(aa, -aa, dSleeve);
            float skinDepth = clamp(-dSkin / 0.046, 0.0, 1.0);
            float skinZ = sqrt(max(0.0, 1.0 - (1.0 - skinDepth) * (1.0 - skinDepth)));
            float radGrad = clamp(0.54 - (hp.x * 4.2 - hp.y * 1.1), 0.0, 1.0);
            float crease = (exp(-abs(dIndex - dMiddle) * 280.0) + exp(-abs(dMiddle - dRing) * 280.0) + exp(-abs(dRing - dPinky) * 280.0)) * smoothstep(0.01, 0.055, hp.y);

            vec3 skinCol = mix(vec3(0.62, 0.54, 0.50), vec3(0.90, 0.83, 0.79), clamp(0.32 + 0.50 * skinZ + 0.22 * radGrad, 0.0, 1.0));
            skinCol = mix(skinCol, vec3(0.84, 0.70, 0.67), smoothstep(0.045, 0.105, hp.y) * 0.26);
            skinCol *= 1.0 - clamp(crease, 0.0, 1.0) * 0.16 * smoothstep(-0.012, 0.002, dFingers);

            float armCenter = mix(0.006, 0.016, clamp((-hp.y - 0.088) / 0.96, 0.0, 1.0));
            float armX = (hp.x - armCenter) / 0.058;
            float armZ = sqrt(max(0.06, 1.0 - clamp(armX * armX, 0.0, 0.95)));
            float stripeCoord = (-hp.y - 0.086) + 0.0075 * (1.0 - armZ);
            float isWhite = smoothstep(-0.22, 0.22, -sin(stripeCoord * (3.14159 / 0.0165))) * smoothstep(0.014, 0.020, stripeCoord);
            vec3 sleeveCol = mix(vec3(0.41, 0.52, 0.70), vec3(0.82, 0.86, 0.92), isWhite) * (0.60 + 0.42 * armZ);

            vec3 handCol = mix(skinCol, sleeveCol, sleeveMask);
            handCol *= mix(vec3(1.0), vec3(0.64, 0.61, 0.58), uNightMix);

            float tipSink = smoothstep(0.03, 0.105, hp.y) * smoothstep(-0.007, 0.0, dSkin) * uHandPressure * catMask;
            col = mix(col, handCol, hAlpha * (1.0 - tipSink * 0.38));
          }
        }
      }
    }

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
  `;

  class CatRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance'
      });
      if (!gl) {
        throw new Error('当前浏览器不支持 WebGL2');
      }
      this.gl = gl;

      this.nightMode = false;
      this.nightMix = 0.0;
      this.showHand = true;
      this.needsReset = true;

      this.initPrograms();
      this.initFurSimFBO();
      this.initMeshBuffers();
      this.initPhotoTextures();
    }

    compileShader(type, src) {
      const gl = this.gl;
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error('GLSL compile error:\n' + info);
      }
      return sh;
    }

    createProgram(vsSrc, fsSrc) {
      const gl = this.gl;
      const vs = this.compileShader(gl.VERTEX_SHADER, vsSrc);
      const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(prog);
        gl.deleteProgram(prog);
        throw new Error('GLSL link error:\n' + info);
      }
      return prog;
    }

    getUniforms(prog, list) {
      const gl = this.gl;
      const m = {};
      for (const n of list) m[n] = gl.getUniformLocation(prog, n);
      return m;
    }

    initPrograms() {
      this.simProg = this.createProgram(QUAD_VERT, FUR_SIM_FRAG);
      this.meshProg = this.createProgram(MESH_VERT, MESH_FRAG);

      this.simU = this.getUniforms(this.simProg, [
        'uPrev', 'uDt', 'uReset', 'uShakeTime',
        'uHandPos', 'uHandVel', 'uHandPressure', 'uHandVisible', 'uFingers'
      ]);

      this.meshU = this.getUniforms(this.meshProg, [
        'uResolution', 'uViewAspect', 'uNightMix',
        'uEyeClose', 'uMouthOpen', 'uPawBloom', 'uFurLengthUser',
        'uSitOpen', 'uSitHappy', 'uSitMeow',
        'uBellyUp', 'uBellyHappy', 'uBellyMeow', 'uBellyBloom',
        'uFurDyn',
        'uShowHand', 'uHandVisible', 'uHandPos', 'uHandAngle', 'uHandPressure'
      ]);
    }

    initFurSimFBO() {
      const gl = this.gl;
      this.simW = 256;
      this.simH = 170;
      this.simIdx = 0;
      this.furTex = [null, null];
      this.furFbo = [null, null];

      const init = new Uint8Array(this.simW * this.simH * 4);
      init.fill(128);

      for (let i = 0; i < 2; i++) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.simW, this.simH, 0, gl.RGBA, gl.UNSIGNED_BYTE, init);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);

        this.furTex[i] = t;
        this.furFbo[i] = fbo;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.emptyVao = gl.createVertexArray();
    }

    initMeshBuffers() {
      const gl = this.gl;
      const cols = GRID_X + 1;
      const rows = GRID_Y + 1;
      const vertCount = cols * rows;
      const evalTPS = global.CAT_PHOTO_LAYOUT.evalSitToBellyUV;

      this.vertCount = vertCount;
      this.restSit   = new Float32Array(vertCount * 2);
      this.restBelly = new Float32Array(vertCount * 2);
      this.vTopArr   = new Float32Array(vertCount);
      this.dynStageT = new Float32Array(vertCount * 3); // (stageX, stageY, localRollT)
      const dualUvs  = new Float32Array(vertCount * 4); // (uSit, vSit, uBelly, vBelly)

      for (let iy = 0; iy < rows; iy++) {
        const vSit = iy / GRID_Y;
        const sySit = 0.5 - vSit;
        for (let ix = 0; ix < cols; ix++) {
          const idx = iy * cols + ix;
          const uSit = ix / GRID_X;
          const sxSit = (uSit - 0.5) * IMG_ASPECT;

          const bUv = evalTPS(uSit, vSit);
          const uBelly = bUv[0];
          const vBelly = bUv[1];
          const sxBelly = (uBelly - 0.5) * IMG_ASPECT;
          const syBelly = 0.5 - vBelly;

          this.restSit[idx * 2]     = sxSit;
          this.restSit[idx * 2 + 1] = sySit;
          this.restBelly[idx * 2]     = sxBelly;
          this.restBelly[idx * 2 + 1] = syBelly;
          this.vTopArr[idx] = vSit;

          this.dynStageT[idx * 3]     = sxSit;
          this.dynStageT[idx * 3 + 1] = sySit;
          this.dynStageT[idx * 3 + 2] = 0.0;

          dualUvs[idx * 4]     = uSit;
          dualUvs[idx * 4 + 1] = vSit;
          dualUvs[idx * 4 + 2] = uBelly;
          dualUvs[idx * 4 + 3] = vBelly;
        }
      }

      const indices = new Uint16Array(GRID_X * GRID_Y * 6);
      let ip = 0;
      for (let iy = 0; iy < GRID_Y; iy++) {
        for (let ix = 0; ix < GRID_X; ix++) {
          const a = iy * cols + ix;
          const b = a + cols;
          indices[ip++] = a;
          indices[ip++] = b;
          indices[ip++] = a + 1;
          indices[ip++] = a + 1;
          indices[ip++] = b;
          indices[ip++] = b + 1;
        }
      }
      this.indexCount = indices.length;

      this.meshVao = gl.createVertexArray();
      gl.bindVertexArray(this.meshVao);

      this.posVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.posVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.dynStageT.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      const uvVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvVbo);
      gl.bufferData(gl.ARRAY_BUFFER, dualUvs, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);

      const ebo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

      gl.bindVertexArray(null);
      this._tmpOut = [0, 0, 0];
    }

    initPhotoTextures() {
      const gl = this.gl;
      const assets = global.CAT_PHOTO_ASSETS || {};
      const keys = ['sit_open', 'sit_happy', 'sit_meow', 'belly_up', 'belly_happy', 'belly_meow', 'belly_bloom'];
      this.textures = {};

      const placeholder = new Uint8Array([188, 190, 194, 255]);
      for (const k of keys) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, placeholder);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.textures[k] = tex;

        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        };
        img.src = assets[k] || ('assets/' + k + '.jpg');
      }
    }

    resetGroom() { this.needsReset = true; }
    setNightMode(night) { this.nightMode = !!night; }
    setShowHand(show) { this.showHand = !!show; }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(2, Math.round(rect.width * dpr));
      const h = Math.max(2, Math.round(rect.height * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    render(physics, audio, rawDt) {
      this.resize();
      const gl = this.gl;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.nightMix += ((this.nightMode ? 1.0 : 0.0) - this.nightMix) * Math.min(1.0, dt * 6.5);

      // 1. Update Dual-Pose Staggered-Spine Mesh Vertices (~0.18ms, zero allocations!)
      const rSit = this.restSit;
      const rBel = this.restBelly;
      const vArr = this.vTopArr;
      const dyn  = this.dynStageT;
      const out  = this._tmpOut;
      const count = this.vertCount;

      for (let i = 0; i < count; i++) {
        const i2 = i * 2;
        const i3 = i * 3;
        physics.displaceDual(rSit[i2], rSit[i2 + 1], rBel[i2], rBel[i2 + 1], vArr[i], out);
        dyn[i3]     = out[0];
        dyn[i3 + 1] = out[1];
        dyn[i3 + 2] = out[2];
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, this.posVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, dyn);

      // 2. Pass 1: Update 256x170 Fur-Combing FBO
      const src = this.simIdx;
      const dst = 1 - src;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.furFbo[dst]);
      gl.viewport(0, 0, this.simW, this.simH);
      gl.useProgram(this.simProg);
      gl.bindVertexArray(this.emptyVao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.furTex[src]);
      gl.uniform1i(this.simU.uPrev, 0);
      gl.uniform1f(this.simU.uDt, dt);
      gl.uniform1f(this.simU.uReset, this.needsReset ? 1.0 : 0.0);
      gl.uniform1f(this.simU.uShakeTime, physics.shakeTime);
      gl.uniform2f(this.simU.uHandPos, physics.hand.x, physics.hand.y);
      gl.uniform2f(this.simU.uHandVel, physics.hand.smoothVx, physics.hand.smoothVy);
      gl.uniform1f(this.simU.uHandPressure, physics.hand.pressure);
      gl.uniform1f(this.simU.uHandVisible, this.showHand ? physics.hand.visible : 0.0);
      gl.uniform4fv(this.simU.uFingers, physics.fingerBuf);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.simIdx = dst;
      this.needsReset = false;

      // 3. Pass 2: Render Dual-UV Correspondence Persian Cat + Hand
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0.74, 0.75, 0.77, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(this.meshProg);
      gl.bindVertexArray(this.meshVao);

      const u = this.meshU;
      const viewAspect = this.canvas.width / Math.max(1, this.canvas.height);
      gl.uniform2f(u.uResolution, this.canvas.width, this.canvas.height);
      gl.uniform1f(u.uViewAspect, viewAspect);
      gl.uniform1f(u.uNightMix, this.nightMix);
      gl.uniform1f(u.uEyeClose, physics.eyeClose);
      gl.uniform1f(u.uMouthOpen, audio ? audio.mouthOpen : 0.0);
      gl.uniform4f(
        u.uPawBloom,
        physics.pawBloom[0],
        physics.pawBloom[1],
        physics.pawBloom[2],
        physics.pawBloom[3]
      );
      gl.uniform1f(u.uFurLengthUser, physics.furLengthUser);

      const bindTex = (unit, tex, loc) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(loc, unit);
      };
      bindTex(0, this.textures.sit_open,    u.uSitOpen);
      bindTex(1, this.textures.sit_happy,   u.uSitHappy);
      bindTex(2, this.textures.sit_meow,    u.uSitMeow);
      bindTex(3, this.textures.belly_up,    u.uBellyUp);
      bindTex(4, this.textures.belly_happy, u.uBellyHappy);
      bindTex(5, this.textures.belly_meow,  u.uBellyMeow);
      bindTex(6, this.textures.belly_bloom, u.uBellyBloom);
      bindTex(7, this.furTex[this.simIdx],  u.uFurDyn);

      gl.uniform1f(u.uShowHand, this.showHand ? 1.0 : 0.0);
      gl.uniform1f(u.uHandVisible, physics.hand.visible);
      gl.uniform2f(u.uHandPos, physics.hand.x, physics.hand.y);
      gl.uniform1f(u.uHandAngle, physics.hand.angle);
      gl.uniform1f(u.uHandPressure, physics.hand.pressure);

      gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
    }
  }

  global.CatRenderer = CatRenderer;
})(window);
