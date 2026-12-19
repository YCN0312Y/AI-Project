import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BridePalette } from '../../textures/brideTextures';
import { abs, clamp, cos, lerp, PI, profile, sin, smoothstep, surface } from './geometry';

export const eyeY = 1.6;

const skull = [
  // Height, half width, front, nape
  [1.486, 0.001, 0.073, 0.072], [1.49, 0.02, 0.087, 0.053],
  [1.5, 0.033, 0.096, 0.017], [1.513, 0.046, 0.095, -0.017],
  [1.533, 0.059, 0.099, -0.052], [1.555, 0.068, 0.097, -0.075],
  [1.577, 0.077, 0.1, -0.087], [1.603, 0.078, 0.101, -0.094],
  [1.625, 0.079, 0.105, -0.096], [1.66, 0.081, 0.1, -0.093],
  [1.69, 0.074, 0.086, -0.084], [1.717, 0.055, 0.065, -0.059],
  [1.74, 0.001, 0.011, 0.01],
];

// Landmarks measured in one 768 x 1024 half of the expression atlas.
// Distance from the centreline, upper lid (rest / alert), lower lid.
const lids = [
  [96, 345, 345, 345], [110, 325, 319, 342], [136, 304, 297, 341],
  [164, 294, 285, 344], [190, 291, 281, 344], [212, 294, 284, 342],
  [242, 300, 296, 336], [263, 310, 306, 327], [278, 315, 315, 315],
];
// Distance from the cupid's bow, top of the teeth, bottom of the teeth.
const grin = [
  [0, 735, 765], [36, 731, 763], [80, 726, 754], [120, 719, 737],
  [148, 709, 718], [170, 699, 701], [205, 677, 677], [237, 649, 649],
];
const bell = (d: number) => Math.exp(-d * d);
const px = 1536 / 0.267, py = 1024 / 0.168;
const eyeLine = 0.307 * 1024;
const chin = eyeLine + (eyeY - 1.486) * py;
const forehead = eyeLine + (eyeY - 1.74) * py;

// Disjoint rows along the lash and lip margins let the skin slide over the
// cornea and expose a recessed tooth row and the inside of the mouth.
const enum Band { Brow, Eye, Cheek, Mouth, Jaw }
const enum Shape { Rest, Smile, Open, Blink, Brow, Smirk }
const columns = 128;

function sculpt(band: Band, shape: Shape) {
  const rows = [36, 7, 49, 8, 24][band];
  const smileUV: number[] = [];
  const smiling = shape === Shape.Smile;
  const opening = shape === Shape.Open;
  const geo = surface(columns, rows, (u, v) => {
    const t = (u - 0.5) * 2, a = PI * (0.55 * t + 0.45 * t ** 3);
    const c = cos(a), s = sin(a);
    const front = smoothstep(c, 0.2, 0.65);
    const ex = abs(s) * 447;
    const eye = smoothstep(ex, 94, 102) * (1 - smoothstep(ex, 272, 280)) * front;
    const closed = shape === Shape.Blink;
    const lid = profile(lids, ex, 1), lower = profile(lids, ex, 3);
    const seam = lerp(lid, lower, 0.81);
    const top = lerp(eyeLine, closed ? seam : lid, eye);
    const bottom = lerp(eyeLine, closed ? seam : lower, eye);
    const alertLid = lerp(eyeLine, profile(lids, ex, 2), eye);

    const lx = s * 324 - 6;
    const rad = abs(lx);
    const lip = front * (1 - smoothstep(rad, 130, 285));
    const pull = 88 * lip * clamp(lx / 130, -1, 1);
    const wide = abs(lx + pull);
    const seal = 745 - 4 * bell((rad - 36) / 22) + 15 * smoothstep(rad, 40, 135) * lip;
    const upper = lerp(seal, profile(grin, wide, 1), lip);
    const teeth = lip * (profile(grin, wide, 2) - profile(grin, wide, 1));
    const jaw = 89 * (1 - smoothstep(rad, 20, 138)) * front;
    const curl = shape === Shape.Smirk ? (s < 0 ? -1 : 1) * 19 * bell((rad - 114) / 53) * front : 0;
    const lipTop = (smiling ? upper : seal) + curl;
    const lipBase = lipTop + (smiling ? teeth : 0);

    // Keep the eyes, nose and chin anchored while concentrating samples at the lips.
    let p: number, textureY: number, lipWeight = 0;
    let region = 0, shade = 1;
    if (band === Band.Brow) {
      const h = 1 - v;
      const offset = h * 118 + h ** 2.6 * (eyeLine - forehead - 118);
      const mask = 1 - smoothstep(offset, 0, 100);
      p = eyeLine - offset + (top - eyeLine) * mask;
      textureY = eyeLine - offset + ((smiling ? alertLid : lerp(eyeLine, lid, eye)) - eyeLine) * mask;
      if (shape === Shape.Brow) p -= 29 * bell((p - 215) / 49) * bell((ex - 144) / 113) * front * smoothstep(offset, 0, 42);
    } else if (band === Band.Eye) {
      p = textureY = lerp(top, bottom, v);
      region = 1;
      shade = 0.8 + 0.32 * sin(PI * v);
    } else if (band === Band.Cheek) {
      const h = v * v * (3 - 2 * v);
      const y0 = lerp(eyeLine, 745, 0.32 * v + 0.68 * h);
      const lidWeight = 1 - smoothstep(y0, eyeLine, 407);
      lipWeight = smoothstep(y0, 560, 745);
      p = y0 + (bottom - eyeLine) * lidWeight + (lipTop - 745) * lipWeight;
      textureY = y0 + (lower - eyeLine) * eye * lidWeight + ((smiling ? upper : seal) - 745) * lipWeight;
    } else if (band === Band.Mouth) {
      // The upper teeth stay put as the lower lip opens. The dark wall behind
      // them gains depth and height instead of stretching the tooth texture.
      const enamel = Math.min(1, v * 2);
      p = lipTop + (smiling ? teeth * enamel : 0);
      textureY = upper + teeth * enamel;
      region = -1 - v;
      shade = v <= 0.5 ? 0.74 + 0.86 * sin(PI * enamel) : 0.64;
      lipWeight = 1;
    } else {
      lipWeight = 1 - smoothstep(v, 0, 0.77);
      const h = v * (0.5 + 0.5 * v);
      const base = lerp(745, chin, h);
      p = base + (lipBase - 745) * lipWeight;
      textureY = base + ((smiling ? upper + teeth : seal) - 745) * lipWeight;
    }

    const y = eyeY + (eyeLine - p) / py;
    const width = profile(skull, y, 1);
    const x = width * s + (smiling ? pull * 0.86 * lipWeight / px : 0);
    const d = abs(x);
    const uvX = lerp(width * s * px, lx + 6 + (smiling ? pull : 0), lipWeight * front);
    const vMap = clamp(1 - textureY / 1024 - 2.8 * Math.max(0, y - 1.636), 0.012, 0.99);
    if (smiling) smileUV.push(0.75 + clamp(uvX / 1536, -0.246, 0.246), vMap, region);

    const socket = bell((d - 0.032) / 0.022) * bell((y - eyeY) / 0.014);
    const skullFront = profile(skull, y, 2), back = profile(skull, y, 3);
    let z = lerp(back, skullFront, 0.5 + 0.5 * c);
    if (front > 0) {
      const bridge = 0.014 * bell(d / 0.011) * bell((y - 1.58) / 0.031);
      const nose = 0.014 * bell(d / 0.0125) * bell((y - 1.562) / 0.012);
      const alae = 0.007 * bell((d - 0.011) / 0.008) * bell((y - 1.554) / 0.006);
      const margin = band === Band.Cheek ? lipTop - p : band === Band.Mouth ? 0 : p - lipBase;
      const lips = 0.006 * bell((margin - 22) / 29) * bell(rad / 93);
      const cheek = (smiling ? 0.0105 : 0.008) * bell((d - 0.043) / 0.024) * bell((y - (smiling ? 1.581 : 1.577)) / 0.02);
      const cornea = 0.005 * bell((d - 0.032) / 0.015) * bell((y - eyeY) / 0.007);
      z += front * (bridge + nose + alae + lips + cheek + cornea - 0.008 * socket);
      if (band === Band.Eye && !closed) z -= 0.0005 * sin(v * PI) * eye;
      if (band === Band.Mouth) {
        z -= (smiling ? 0.0024 * teeth / 30 : opening ? 0.005 * jaw / 89 : 0) * sin(v * PI);
      }
    }
    // Rotate the chin down and back around the jaw joint.
    let drop = 0;
    if (opening && band === Band.Jaw) {
      drop = lerp(0.92 * jaw / py, 0.013 * smoothstep(z, -0.08, 0.075), smoothstep(v, 0, 0.73));
      z -= 0.007 * smoothstep(v, 0, 0.84) * smoothstep(z, -0.06, 0.06);
    }
    if (opening && band === Band.Mouth) drop = (Math.max(0, 2 * v - 1) - 0.08) * jaw / py;
    if (opening && band === Band.Cheek) drop = -0.08 * jaw * lipWeight / py;
    const light = (0.54 + 0.46 * smoothstep(c, 0.22, 0.92)) * (1 - 0.26 * socket)
      * (1 - 0.6 * smoothstep(y, 1.645, 1.696)) * (0.6 + 0.4 * smoothstep(y, 1.486, 1.504));
    return {
      p: [x, y - drop, z], shade: light * shade,
      uv: [0.25 + clamp(uvX / 1536, -0.246, 0.246), vMap],
    };
  }, true);
  if (smiling) geo.setAttribute('smileUV', new THREE.Float32BufferAttribute(smileUV, 3));
  return geo;
}

function expressionMesh() {
  const layers = [Band.Brow, Band.Eye, Band.Cheek, Band.Mouth, Band.Jaw];
  function build(shape: Shape) {
    const strips = layers.map(layer => sculpt(layer, shape));
    // The split edges still share normals across the bridge and the temples.
    const n = new THREE.Vector3(), other = new THREE.Vector3();
    for (const gap of [Band.Eye, Band.Mouth]) {
      const above = strips[gap - 1].attributes, below = strips[gap + 1].attributes;
      for (let i = 0; i <= columns; i++) {
        const j = above.position.count - columns - 1 + i;
        const d = abs(above.position.getX(j));
        const moving = gap === Band.Eye ? d > 0.015 && d < 0.05 : d < 0.044;
        if (moving && above.position.getZ(j) > 0) continue;
        n.fromBufferAttribute(above.normal, j).add(other.fromBufferAttribute(below.normal, i)).normalize();
        above.normal.setXYZ(j, n.x, n.y, n.z);
        below.normal.setXYZ(i, n.x, n.y, n.z);
      }
    }
    return mergeGeometries(strips);
  }
  const base = build(Shape.Rest);
  base.morphTargetsRelative = true;
  base.morphAttributes.position = [];
  base.morphAttributes.normal = [];
  for (const shape of [Shape.Smile, Shape.Open, Shape.Blink, Shape.Brow, Shape.Smirk]) {
    const pose = build(shape);
    if (shape === Shape.Smile) base.setAttribute('smileUV', pose.getAttribute('smileUV'));
    for (const k of ['position', 'normal'] as const) {
      const from = base.attributes[k].array, target = pose.attributes[k];
      for (let i = 0; i < from.length; i++) target.array[i] -= from[i];
      base.morphAttributes[k].push(target);
    }
  }
  return base;
}

export function buildFace(parent: THREE.Group, m: BridePalette) {
  const mesh = new THREE.Mesh(expressionMesh(), m.face);
  parent.add(mesh);
  const makeup = { value: 0 };
  const gaze = { value: new THREE.Vector2() };
  // Both sets of UVs meet on the same lid / lip contours. Blending only
  // their colours keeps a single sharp lip line throughout the expression.
  m.face.onBeforeCompile = shader => {
    shader.uniforms.makeup = makeup;
    shader.uniforms.gaze = gaze;
    shader.vertexShader = `
      attribute vec3 smileUV;
      varying vec3 vPaint;
      varying vec2 vCornea;
    ` + shader.vertexShader.replace('#include <project_vertex>', `
      vPaint = smileUV;
      vCornea = vec2(transformed.x * ${px.toFixed(4)}, ${eyeLine} + (1.6 - transformed.y) * ${py.toFixed(4)});
      #include <project_vertex>
    `);
    shader.fragmentShader = `
      uniform float makeup;
      uniform vec2 gaze;
      varying vec3 vPaint;
      varying vec2 vCornea;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 pigment;
      if (vPaint.z > 0.5) {
        // Sample only the exposed part of the curved eyeball under the lids.
        vec2 iris = vCornea;
        float centre = 1.0 - smoothstep(42., 82., abs(abs(iris.x) - 190.));
        iris -= gaze * centre;
        vec2 coords = vec2(0.75 + iris.x / 1536., 1. - iris.y / 1024.);
        pigment = texture2D(map, coords).rgb;
        vec2 glint = vec2(abs(iris.x - 4.) - 190., iris.y - 311.);
        pigment.r *= mix(0.56, 1., makeup);
        pigment += vec3(0.65, 0.014, 0.008) * makeup * exp(-dot(glint, glint) / 15.);
      } else if (vPaint.z < -0.5) {
        vec3 enamel = texture2D(map, vPaint.xy).rgb;
        float floorLight = smoothstep(1.69, 1.93, -vPaint.z) * (1. - smoothstep(0., 140., abs(vCornea.x)));
        vec3 inside = vec3(0.012, 0.001, 0.002) + floorLight * vec3(0.065, 0.005, 0.008);
        pigment = mix(enamel, inside, smoothstep(1.48, 1.56, -vPaint.z));
      } else {
        pigment = mix(texture2D(map, vMapUv).rgb, texture2D(map, vPaint.xy).rgb, makeup);
      }
      diffuseColor.rgb *= pigment;
    `).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= pigment;');
  };

  function pose(smile: number, jaw: number, blink: number, brow: number, smirk: number, x: number, y: number) {
    const weights = mesh.morphTargetInfluences!;
    weights[Shape.Smile - 1] = smile;
    weights[Shape.Open - 1] = jaw;
    weights[Shape.Blink - 1] = blink;
    weights[Shape.Brow - 1] = brow;
    weights[Shape.Smirk - 1] = smirk;
    makeup.value = smile;
    gaze.value.set(x, y);
  }
  return { pose };
}
